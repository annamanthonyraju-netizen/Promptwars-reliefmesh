import { SUPPLY_TYPES, SUPPLY_LABELS } from '../types';
import type { ScenarioContext } from './types';
import type { IncidentReport, UrgentNeed, TimelineEntry } from './types';

const STALE_THRESHOLD_MINUTES = 15;

/**
 * Incident Monitor: inspects the (simulated) scenario feeds and reports
 * current conditions, affected areas, and the urgent needs it detects.
 * Pure function — deterministic given the context.
 */
export function runIncidentMonitor(
  ctx: ScenarioContext,
  timeline: TimelineEntry[],
  seqStart: number,
): { report: IncidentReport; timeline: TimelineEntry[] } {
  const warnings: string[] = [];
  const staleFeed = ctx.feedAgeMinutes > STALE_THRESHOLD_MINUTES;

  if (staleFeed) {
    warnings.push(
      `Simulated weather/vehicle feed is stale (${ctx.feedAgeMinutes} min old). Treat conditions as uncertain.`,
    );
  }

  // Validate inputs: negative or non-finite needs are clamped and flagged.
  for (const c of ctx.communities) {
    for (const s of SUPPLY_TYPES) {
      const v = ctx.needs[c.id]?.[s];
      if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) {
        warnings.push(`Invalid need value for ${c.name}/${SUPPLY_LABELS[s]}; clamped to 0.`);
      }
    }
  }

  const urgencyRank = { critical: 0, urgent: 1, routine: 2 } as const;
  const ordered = [...ctx.communities].sort(
    (a, b) => urgencyRank[a.urgency] - urgencyRank[b.urgency] || b.population - a.population,
  );

  const urgentNeeds: UrgentNeed[] = [];
  for (const c of ordered) {
    if (c.urgency === 'routine') continue;
    for (const s of SUPPLY_TYPES) {
      const qty = Math.max(0, ctx.needs[c.id]?.[s] ?? 0);
      if (qty > 0) {
        urgentNeeds.push({
          communityId: c.id,
          communityName: c.name,
          supplyType: s,
          qty,
          urgency: c.urgency,
        });
      }
    }
  }

  const affectedAreas = ctx.communities.map((c) => c.name);

  const report: IncidentReport = {
    stageIndex: ctx.stageIndex,
    stageTitle: ctx.stageTitle,
    weather: ctx.weather,
    waterLevel: ctx.waterLevel,
    severity: ctx.severity,
    feedAgeMinutes: ctx.feedAgeMinutes,
    staleFeed,
    affectedAreas,
    urgentNeeds,
    warnings,
  };

  const entries: TimelineEntry[] = [
    {
      id: `t-${seqStart}-monitor-1`,
      agent: 'incident-monitor',
      agentLabel: 'Incident Monitor',
      action: 'Scan complete',
      detail: `${ctx.stageTitle}: ${ctx.weather}; water level ${ctx.waterLevel}; severity ${ctx.severity}. ${urgentNeeds.length} urgent need lines across ${affectedAreas.length} communities.`,
      stageIndex: ctx.stageIndex,
      seq: seqStart,
    },
  ];
  if (staleFeed) {
    entries.push({
      id: `t-${seqStart}-monitor-2`,
      agent: 'incident-monitor',
      agentLabel: 'Incident Monitor',
      action: 'Stale feed warning',
      detail: warnings[0],
      stageIndex: ctx.stageIndex,
      seq: seqStart + 0.1,
    });
  }

  return { report, timeline: [...timeline, ...entries] };
}
