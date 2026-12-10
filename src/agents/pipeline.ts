import {
  COMMUNITIES,
  DEPOTS,
  STAGES,
  effectiveInventory,
  effectiveNeeds,
  effectiveRoutes,
  effectiveUrgency,
  effectiveVehicles,
} from '../data/scenario';
import { SUPPLY_TYPES } from '../types';
import type { Needs, ScenarioStage } from '../types';
import { runDispatchCoordinator } from './dispatchCoordinator';
import { runIncidentMonitor } from './incidentMonitor';
import { runRouteSafety } from './routeSafety';
import { runSupplyMatcher } from './supplyMatcher';
import type { ScenarioContext, TimelineEntry } from './types';
import type { DispatchResult, IncidentReport, MatchResult, SafetyResult } from './types';

export interface PipelineResult {
  stage: ScenarioStage;
  incident: IncidentReport;
  match: MatchResult;
  safety: SafetyResult;
  dispatch: DispatchResult;
  timeline: TimelineEntry[];
  /** All unmet demand: stock shortages + dispatch failures. */
  unmetNeeds: {
    communityName: string;
    supplyType: string;
    detail: string;
  }[];
  suppliesRemaining: { depotName: string; supply: string; qty: number }[];
}

export function buildContext(stage: ScenarioStage): ScenarioContext {
  const needs = effectiveNeeds(stage);
  const inventory = effectiveInventory(stage);
  const routes = [...effectiveRoutes(stage).values()];
  const vehicles = effectiveVehicles(stage);

  const communities = COMMUNITIES.map((c) => ({
    id: c.id,
    name: c.name,
    population: c.population,
    urgency: effectiveUrgency(stage, c.id),
  }));

  // Clamp invalid need values defensively.
  const cleanNeeds: Record<string, Needs> = {};
  for (const [cid, n] of Object.entries(needs)) {
    cleanNeeds[cid] = {} as Needs;
    for (const s of SUPPLY_TYPES) {
      const v = n[s];
      cleanNeeds[cid][s] = typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0;
    }
  }

  return {
    stageIndex: stage.index,
    stageTitle: stage.title,
    communities,
    needs: cleanNeeds,
    inventory,
    depots: DEPOTS.map((d) => ({ id: d.id, name: d.name, supplierId: d.supplierId })),
    vehicles: vehicles.map((v) => ({
      id: v.id,
      name: v.name,
      depotId: v.depotId,
      capacityKg: v.capacityKg,
      status: v.status,
      unavailableReason: v.unavailableReason,
    })),
    routes: routes.map((r) => ({
      id: r.id,
      fromId: r.fromId,
      toId: r.toId,
      distanceKm: r.distanceKm,
      risk: r.risk,
      label: r.label,
    })),
    closedRouteIds: stage.closedRouteIds,
    weather: stage.weather,
    waterLevel: stage.waterLevel,
    severity: stage.severity,
    feedAgeMinutes: stage.feedAgeMinutes,
  };
}

export function runPipeline(stageIndex: number): PipelineResult {
  const stage = STAGES[Math.min(Math.max(stageIndex, 0), STAGES.length - 1)];
  const ctx = buildContext(stage);

  let timeline: TimelineEntry[] = [];
  let seq = 1;

  const mon = runIncidentMonitor(ctx, timeline, seq);
  timeline = mon.timeline;
  seq += 1;

  const mat = runSupplyMatcher(ctx, timeline, seq);
  timeline = mat.timeline;
  seq += 1;

  const saf = runRouteSafety(ctx, timeline, seq);
  timeline = saf.timeline;
  seq += 1;

  const dis = runDispatchCoordinator(ctx, mat.result, saf.result, timeline, seq);
  timeline = dis.timeline;

  // Remaining stock after allocations (approximation: inventory minus matched).
  const stock: Record<string, Needs> = {};
  for (const d of DEPOTS) stock[d.id] = { ...effectiveInventory(stage)[d.id] };
  for (const a of mat.result.allocations) stock[a.fromDepotId][a.supplyType] -= a.qty;

  const suppliesRemaining = DEPOTS.flatMap((d) =>
    SUPPLY_TYPES.map((s) => ({
      depotName: d.name,
      supply: s,
      qty: Math.max(0, stock[d.id][s]),
    })),
  );

  const unmetNeeds = [
    ...mat.result.unmet.map((u) => ({
      communityName: u.communityName,
      supplyType: u.supplyType,
      detail: `${u.allocated}/${u.requested} matched — ${u.reason}`,
    })),
    ...dis.result.unmet.map((u) => ({
      communityName: u.communityName,
      supplyType: 'mixed',
      detail: `${u.reason}: ${u.detail}`,
    })),
  ];

  return {
    stage,
    incident: mon.report,
    match: mat.result,
    safety: saf.result,
    dispatch: dis.result,
    timeline,
    unmetNeeds,
    suppliesRemaining,
  };
}

