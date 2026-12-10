import type { ScenarioContext } from './types';
import type { RouteEvaluation, SafetyResult, TimelineEntry } from './types';

/**
 * Route Safety: evaluates every depot→community leg in the scenario.
 * Rules (inspectable):
 *  - A route explicitly closed for the stage is always rejected.
 *  - High flood risk routes are rejected (never recommended).
 *  - Moderate risk routes are approved with a caution flag.
 *  - Low risk routes are approved.
 *  - Missing routes are rejected.
 */
export function runRouteSafety(
  ctx: ScenarioContext,
  timeline: TimelineEntry[],
  seqStart: number,
): { result: SafetyResult; timeline: TimelineEntry[] } {
  const closed = new Set(ctx.closedRouteIds);
  const evaluations: RouteEvaluation[] = [];
  const notes: string[] = [];

  for (const r of ctx.routes) {
    const isClosed = closed.has(r.id);
    const reasons: string[] = [];
    let decision: 'approved' | 'rejected' = 'approved';

    if (isClosed) {
      decision = 'rejected';
      reasons.push('Route closed in current scenario stage');
    } else if (r.risk === 'high') {
      decision = 'rejected';
      reasons.push('High flood risk — route not recommended');
    } else if (r.risk === 'moderate') {
      reasons.push('Moderate flood risk — proceed with caution');
    } else {
      reasons.push('Low flood risk');
    }

    evaluations.push({
      routeId: r.id,
      fromId: r.fromId,
      toId: r.toId,
      label: r.label,
      distanceKm: r.distanceKm,
      risk: r.risk,
      decision,
      reasons,
      closed: isClosed,
    });
  }

  const rejected = evaluations.filter((e) => e.decision === 'rejected');
  notes.push(
    `Evaluated ${evaluations.length} legs: ${evaluations.length - rejected.length} approved, ${rejected.length} rejected.`,
  );
  for (const e of rejected) {
    notes.push(`${e.label}: ${e.reasons.join('; ')}.`);
  }

  const entries: TimelineEntry[] = [
    {
      id: `t-${seqStart}-safety-1`,
      agent: 'route-safety',
      agentLabel: 'Route Safety',
      action: 'Route evaluation complete',
      detail: `${evaluations.length} legs checked against ${closed.size} closure(s) and flood-risk levels. ${rejected.length} rejected; closed and high-risk routes are never recommended.`,
      stageIndex: ctx.stageIndex,
      seq: seqStart,
    },
  ];

  return { result: { evaluations, notes }, timeline: [...timeline, ...entries] };
}
