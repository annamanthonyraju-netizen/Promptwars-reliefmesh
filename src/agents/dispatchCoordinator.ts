import { SUPPLY_LABELS, SUPPLY_WEIGHT_KG } from '../types';
import type { Needs, RiskLevel, SupplyType } from '../types';
import { allocateNeeds } from './supplyMatcher';
import type { ScenarioContext } from './types';
import type {
  Allocation,
  DispatchResult,
  DispatchUnmet,
  MatchResult,
  ProposedDelivery,
  RouteEvaluation,
  SafetyResult,
  TimelineEntry,
} from './types';

const urgencyRank = { critical: 0, urgent: 1, routine: 2 } as const;
const riskRank: Record<RiskLevel, number> = { low: 0, moderate: 1, high: 2 };

interface LegItem {
  supplyType: SupplyType;
  qtyLeft: number;
}

/**
 * Dispatch Coordinator: combines Incident Monitor needs, Supply Matcher
 * allocations, and Route Safety evaluations into proposed deliveries.
 *
 * Rules (inspectable):
 *  - Only routes approved by Route Safety are used; closed and high-risk
 *    routes are never recommended.
 *  - Loads never exceed vehicle capacity or available depot stock.
 *  - A vehicle is used at most once per run.
 *  - If an allocation's depot has no safe route to the community, the
 *    stock is released and the Matcher is re-run restricted to depots
 *    with an approved route (one retry).
 *  - Leftover demand that cannot be loaded is reported as unmet.
 */
export function runDispatchCoordinator(
  ctx: ScenarioContext,
  match: MatchResult,
  safety: SafetyResult,
  timeline: TimelineEntry[],
  seqStart: number,
): { result: DispatchResult; timeline: TimelineEntry[] } {
  const notes: string[] = [];
  const entries: TimelineEntry[] = [];
  let seq = seqStart;

  // --- Route lookup -------------------------------------------------------
  const approvedByLeg = new Map<string, RouteEvaluation>();
  for (const e of safety.evaluations) {
    if (e.decision !== 'approved') continue;
    for (const [a, b] of [
      [e.fromId, e.toId],
      [e.toId, e.fromId],
    ] as const) {
      const key = `${a}->${b}`;
      const prev = approvedByLeg.get(key);
      if (!prev || riskRank[e.risk] < riskRank[prev.risk] ||
          (riskRank[e.risk] === riskRank[prev.risk] && e.distanceKm < prev.distanceKm)) {
        approvedByLeg.set(key, e);
      }
    }
  }

  const bestRoute = (depotId: string, communityId: string): RouteEvaluation | undefined =>
    approvedByLeg.get(`${depotId}->${communityId}`);

  // --- Rematch pass for stranded allocations ------------------------------
  const dispatchUnmet: DispatchUnmet[] = [];
  let allocations = [...match.allocations];
  let stock: Record<string, Needs> = {};
  for (const d of ctx.depots) stock[d.id] = { ...ctx.inventory[d.id] };

  const stranded = allocations.filter((a) => !bestRoute(a.fromDepotId, a.communityId));
  if (stranded.length > 0) {
    const strandedKeys = new Set(stranded.map((a) => `${a.communityId}|${a.fromDepotId}`));
    // Release stranded stock back.
    for (const a of stranded) {
      stock[a.fromDepotId][a.supplyType] += a.qty;
    }
    allocations = allocations.filter(
      (a) => !strandedKeys.has(`${a.communityId}|${a.fromDepotId}`),
    );
    // Rebuild remaining needs per affected community.
    const affected = new Set(stranded.map((a) => a.communityId));
    const remainingNeeds: Record<string, Needs> = {};
    for (const cid of affected) {
      const base = ctx.needs[cid];
      const still: Needs = { water: 0, food: 0, medical: 0, blankets: 0 };
      for (const a of allocations.filter((x) => x.communityId === cid)) {
        still[a.supplyType] += a.qty;
      }
      remainingNeeds[cid] = {
        water: Math.max(0, (base?.water ?? 0) - still.water),
        food: Math.max(0, (base?.food ?? 0) - still.food),
        medical: Math.max(0, (base?.medical ?? 0) - still.medical),
        blankets: Math.max(0, (base?.blankets ?? 0) - still.blankets),
      };
    }
    // Depots allowed per community: those with an approved route.
    const allowedFor = (cid: string) => {
      const s = new Set<string>();
      for (const d of ctx.depots) if (bestRoute(d.id, cid)) s.add(d.id);
      return s;
    };
    const rematchCommunities = ctx.communities.filter((c) => affected.has(c.id));
    const rematch = allocateNeeds({
      communities: rematchCommunities,
      needs: remainingNeeds,
      stock,
      depots: ctx.depots,
      allowedDepotsFor: allowedFor,
    });
    allocations.push(...rematch.allocations);
    for (const u of rematch.unmet) {
      dispatchUnmet.push({
        communityId: u.communityId,
        communityName: u.communityName,
        reason: 'insufficient regional stock',
        detail: `${u.allocated}/${u.requested}× ${SUPPLY_LABELS[u.supplyType]} could not be matched after rematch.`,
      });
    }
    notes.push(
      `Rematched ${rematch.allocations.length} lines after releasing ${stranded.length} stranded at unreachable depots.`,
    );
    entries.push({
      id: `t-${seq}-dispatch-rematch`,
      agent: 'dispatch-coordinator',
      agentLabel: 'Dispatch Coordinator',
      action: 'Rematch requested',
      detail: `${stranded.length} allocation lines had no safe route from their depot; stock released and Supply Matcher re-run restricted to reachable depots.`,
      stageIndex: ctx.stageIndex,
      seq,
    });
    seq += 0.1;
  }

  // --- Pack loads and propose deliveries ----------------------------------
  const usedVehicles = new Set<string>();
  const deliveries: ProposedDelivery[] = [];

  const communities = [...ctx.communities].sort(
    (a, b) => urgencyRank[a.urgency] - urgencyRank[b.urgency] || b.population - a.population,
  );

  for (const c of communities) {
    const communityAllocs = allocations.filter((a) => a.communityId === c.id);
    if (communityAllocs.length === 0) continue;

    const byDepot = new Map<string, Allocation[]>();
    for (const a of communityAllocs) {
      const list = byDepot.get(a.fromDepotId) ?? [];
      list.push(a);
      byDepot.set(a.fromDepotId, list);
    }

    for (const [depotId, allocs] of byDepot) {
      const depot = ctx.depots.find((d) => d.id === depotId);
      const depotName = depot?.name ?? depotId;
      const route = bestRoute(depotId, c.id);

      if (!route) {
        for (const a of allocs) {
          dispatchUnmet.push({
            communityId: c.id,
            communityName: c.name,
            reason: 'no safe route',
            detail: `${a.qty}× ${SUPPLY_LABELS[a.supplyType]} from ${depotName}: all routes closed or high risk.`,
          });
        }
        continue;
      }

      // Items as divisible unit lines.
      const items: LegItem[] = allocs.map((a) => ({
        supplyType: a.supplyType,
        qtyLeft: a.qty,
      }));

      const vehicles = ctx.vehicles
        .filter((v) => v.depotId === depotId && v.status === 'available' && !usedVehicles.has(v.id))
        .sort((a, b) => b.capacityKg - a.capacityKg);

      if (vehicles.length === 0) {
        for (const a of allocs) {
          dispatchUnmet.push({
            communityId: c.id,
            communityName: c.name,
            reason: 'no available vehicles',
            detail: `${a.qty}× ${SUPPLY_LABELS[a.supplyType]} staged at ${depotName}: no available vehicles at this depot.`,
          });
        }
        continue;
      }

      for (const v of vehicles) {
        if (items.every((i) => i.qtyLeft <= 0)) break;
        let capLeft = v.capacityKg;
        const load: { supplyType: SupplyType; qty: number; weightKg: number }[] = [];
        for (const item of items) {
          if (item.qtyLeft <= 0 || capLeft <= 0) continue;
          const perUnit = SUPPLY_WEIGHT_KG[item.supplyType];
          const maxUnits = Math.min(item.qtyLeft, Math.floor(capLeft / perUnit));
          if (maxUnits <= 0) continue;
          const kg = maxUnits * perUnit;
          load.push({ supplyType: item.supplyType, qty: maxUnits, weightKg: kg });
          item.qtyLeft -= maxUnits;
          capLeft -= kg;
        }
        if (load.length === 0) continue;
        usedVehicles.add(v.id);

        const totalWeight = load.reduce((n, l) => n + l.weightKg, 0);
        const itemText = load.map((l) => `${l.qty}× ${SUPPLY_LABELS[l.supplyType]}`).join(', ');
        const explanation =
          `${c.name} (${c.urgency}) receives ${itemText} from ${depotName} ` +
          `aboard ${v.name} (${Math.round(totalWeight)}/${v.capacityKg} kg). ` +
          `Route "${route.label}" is ${route.risk} risk, ${route.distanceKm} km, approved by Route Safety.`;

        deliveries.push({
          id: `dlv-${ctx.stageIndex}-${c.id}-${depotId}-${v.id}`,
          communityId: c.id,
          communityName: c.name,
          depotId,
          depotName,
          vehicleId: v.id,
          vehicleName: v.name,
          routeId: route.routeId,
          routeLabel: route.label,
          distanceKm: route.distanceKm,
          risk: route.risk,
          items: load,
          totalWeightKg: totalWeight,
          capacityKg: v.capacityKg,
          explanation,
        });
      }

      const leftover = items.filter((i) => i.qtyLeft > 0);
      for (const l of leftover) {
        dispatchUnmet.push({
          communityId: c.id,
          communityName: c.name,
          reason: 'insufficient vehicle capacity',
          detail: `${l.qtyLeft}× ${SUPPLY_LABELS[l.supplyType]} staged at ${depotName} could not be loaded within vehicle capacity.`,
        });
      }
    }
  }

  notes.push(
    `Proposed ${deliveries.length} deliveries; ${dispatchUnmet.length} unmet items after vehicle/route constraints.`,
  );

  for (const d of deliveries) {
    entries.push({
      id: `t-${seq}-dispatch-${d.id}`,
      agent: 'dispatch-coordinator',
      agentLabel: 'Dispatch Coordinator',
      action: 'Delivery proposed',
      detail: d.explanation,
      stageIndex: ctx.stageIndex,
      seq,
    });
    seq += 0.1;
  }
  if (dispatchUnmet.length > 0) {
    entries.push({
      id: `t-${seq}-dispatch-unmet`,
      agent: 'dispatch-coordinator',
      agentLabel: 'Dispatch Coordinator',
      action: 'Unmet demand reported',
      detail: `${dispatchUnmet.length} items undeliverable. ${dispatchUnmet
        .slice(0, 2)
        .map((u) => `${u.communityName}: ${u.reason}`)
        .join('; ')}. Awaiting human decision — no dispatch executed.`,
      stageIndex: ctx.stageIndex,
      seq,
    });
  }

  return {
    result: { deliveries, unmet: dispatchUnmet, notes },
    timeline: [...timeline, ...entries],
  };
}
