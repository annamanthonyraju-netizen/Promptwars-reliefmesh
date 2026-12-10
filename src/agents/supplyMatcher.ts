import { SUPPLY_LABELS, SUPPLY_TYPES, SUPPLY_WEIGHT_KG } from '../types';
import type { Needs } from '../types';
import type { ScenarioContext } from './types';
import type { Allocation, MatchResult, TimelineEntry, UnmetNeed } from './types';

const urgencyRank = { critical: 0, urgent: 1, routine: 2 } as const;

export interface AllocateCommunity {
  id: string;
  name: string;
  population: number;
  urgency: 'routine' | 'urgent' | 'critical';
}

export interface AllocateParams {
  communities: AllocateCommunity[];
  needs: Record<string, Needs>;
  /** Depot stock; mutated in place as allocations are made. */
  stock: Record<string, Needs>;
  depots: { id: string; name: string }[];
  /** Optional per-community filter on which depots may serve it. */
  allowedDepotsFor?: (communityId: string) => Set<string> | null;
}

export interface AllocateOutput {
  allocations: Allocation[];
  unmet: UnmetNeed[];
}

/**
 * Core allocation routine shared by Supply Matcher and Dispatch Coordinator.
 * Rules (inspectable):
 *  - Communities are served in urgency order (critical, urgent, routine),
 *    then by population descending.
 *  - Within a community, supply types are matched in fixed order.
 *  - Each allocation takes min(remaining need, depot stock); stock and
 *    need are never exceeded. Allocation is capped at the destination's
 *    remaining need.
 */
export function allocateNeeds(params: AllocateParams): AllocateOutput {
  const { communities, needs, stock, depots } = params;
  const allocations: Allocation[] = [];
  const unmet: UnmetNeed[] = [];

  const ordered = [...communities].sort(
    (a, b) => urgencyRank[a.urgency] - urgencyRank[b.urgency] || b.population - a.population,
  );

  for (const c of ordered) {
    const allowed = params.allowedDepotsFor?.(c.id) ?? null;
    const communityNeeds = needs[c.id] ?? { water: 0, food: 0, medical: 0, blankets: 0 };
    for (const s of SUPPLY_TYPES) {
      let remaining = Math.max(0, communityNeeds[s] ?? 0);
      const requested = remaining;
      if (remaining <= 0) continue;

      const candidates = depots
        .filter((d) => !allowed || allowed.has(d.id))
        .map((d) => ({ depot: d, have: stock[d.id]?.[s] ?? 0 }))
        .filter((x) => x.have > 0)
        .sort((a, b) => b.have - a.have || a.depot.id.localeCompare(b.depot.id));

      let allocatedHere = 0;
      for (const { depot, have } of candidates) {
        if (remaining <= 0) break;
        const take = Math.min(have, remaining);
        if (take <= 0) continue;
        stock[depot.id][s] -= take;
        remaining -= take;
        allocatedHere += take;
        allocations.push({
          id: `a-${c.id}-${s}-${depot.id}`,
          communityId: c.id,
          communityName: c.name,
          supplyType: s,
          qty: take,
          fromDepotId: depot.id,
          fromDepotName: depot.name,
        });
      }

      if (remaining > 0) {
        unmet.push({
          communityId: c.id,
          communityName: c.name,
          supplyType: s,
          requested,
          allocated: allocatedHere,
          reason: 'insufficient regional stock',
        });
      }
    }
  }

  return { allocations, unmet };
}

function freshStock(ctx: ScenarioContext): Record<string, Needs> {
  const stock: Record<string, Needs> = {};
  for (const d of ctx.depots) stock[d.id] = { ...ctx.inventory[d.id] };
  return stock;
}

/**
 * Supply Matcher agent: produces the first-pass allocation of depot
 * inventory to community needs.
 */
export function runSupplyMatcher(
  ctx: ScenarioContext,
  timeline: TimelineEntry[],
  seqStart: number,
): { result: MatchResult; timeline: TimelineEntry[] } {
  const stock = freshStock(ctx);
  const { allocations, unmet } = allocateNeeds({
    communities: ctx.communities,
    needs: ctx.needs,
    stock,
    depots: ctx.depots,
  });

  const totalUnits = allocations.reduce((n, a) => n + a.qty, 0);
  const totalKg = allocations.reduce((n, a) => n + a.qty * SUPPLY_WEIGHT_KG[a.supplyType], 0);
  const notes = [
    `Matched ${allocations.length} allocation lines (${totalUnits} units, ~${Math.round(totalKg)} kg) across ${ctx.communities.length} communities.`,
  ];
  if (unmet.length > 0) {
    notes.push(`${unmet.length} need lines could not be fully covered by stock.`);
  }

  const entries: TimelineEntry[] = [
    {
      id: `t-${seqStart}-matcher-1`,
      agent: 'supply-matcher',
      agentLabel: 'Supply Matcher',
      action: 'Handoff → Route Safety',
      detail: `Served communities in urgency order; matched ${allocations.length} lines, ${totalUnits} units (~${Math.round(totalKg)} kg). Caps: never exceed need or depot stock.`,
      stageIndex: ctx.stageIndex,
      seq: seqStart,
    },
  ];
  let seq = seqStart + 0.1;

  if (unmet.length > 0) {
    const top = unmet
      .slice(0, 3)
      .map((u) => `${u.communityName} ${SUPPLY_LABELS[u.supplyType]} (${u.allocated}/${u.requested})`)
      .join('; ');
    entries.push({
      id: `t-${seq}-matcher-2`,
      agent: 'supply-matcher',
      agentLabel: 'Supply Matcher',
      action: 'Unmet demand flagged',
      detail: `${unmet.length} lines short. Examples: ${top}${unmet.length > 3 ? '…' : ''}. Reason: insufficient regional stock.`,
      stageIndex: ctx.stageIndex,
      seq,
    });
    seq += 0.1;
  }

  // Handoff note to Route Safety.
  entries.push({
    id: `t-${seq}-matcher-3`,
    agent: 'supply-matcher',
    agentLabel: 'Supply Matcher',
    action: 'Handoff → Route Safety',
    detail: `Passing ${allocations.length} allocation lines to Route Safety for leg evaluation.`,
    stageIndex: ctx.stageIndex,
    seq,
  });

  return { result: { allocations, unmet, notes }, timeline: [...timeline, ...entries] };
}
