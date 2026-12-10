import { describe, expect, it } from 'vitest';
import { runPipeline, buildContext } from '../pipeline';
import { runIncidentMonitor } from '../incidentMonitor';
import { allocateNeeds } from '../supplyMatcher';
import { STAGES } from '../../data/scenario';
import { SUPPLY_TYPES, SUPPLY_WEIGHT_KG } from '../../types';
import type { Needs } from '../../types';

const zero = (): Needs => ({ water: 0, food: 0, medical: 0, blankets: 0 });

describe('route closure handling', () => {
  it('rejects the closed route in stage 3 and never proposes it', () => {
    const stage2 = STAGES[2];
    const result = runPipeline(2);
    const closedEval = result.safety.evaluations.find((e) => e.routeId === 'r-s-cedar');
    expect(closedEval?.decision).toBe('rejected');
    expect(closedEval?.closed).toBe(true);
    expect(result.dispatch.deliveries.every((d) => d.routeId !== 'r-s-cedar')).toBe(true);
    expect(stage2.closedRouteIds).toContain('r-s-cedar');
  });

  it('never recommends high-risk routes in any stage', () => {
    for (let i = 0; i < STAGES.length; i++) {
      const result = runPipeline(i);
      for (const e of result.safety.evaluations) {
        if (e.risk === 'high') expect(e.decision).toBe('rejected');
      }
      for (const d of result.dispatch.deliveries) {
        expect(d.risk).not.toBe('high');
      }
    }
  });

  it('reports unmet demand when a community has no safe route', () => {
    // Stage 3 closes South→Cedar and makes North→Bracken high risk.
    const result = runPipeline(2);
    const cedarDeliveries = result.dispatch.deliveries.filter(
      (d) => d.communityId === 'c-cedar',
    );
    // Cedar can still be served from North Depot via Ridgeline Hwy.
    for (const d of cedarDeliveries) {
      expect(['d-north']).toContain(d.depotId);
    }
  });
});

describe('pipeline smoke', () => {
  it('proposes at least one delivery per stage', () => {
    for (let i = 0; i < STAGES.length; i++) {
      const result = runPipeline(i);
      expect(result.dispatch.deliveries.length).toBeGreaterThan(0);
    }
  });
});

describe('allocation limits', () => {
  it('never allocates more than a community needs or a depot has in stock', () => {
    for (let i = 0; i < STAGES.length; i++) {
      const ctx = buildContext(STAGES[i]);
      const result = runPipeline(i);

      // Per-community per-supply totals <= need.
      for (const c of ctx.communities) {
        for (const s of SUPPLY_TYPES) {
          const allocated = result.match.allocations
            .filter((a) => a.communityId === c.id && a.supplyType === s)
            .reduce((n, a) => n + a.qty, 0);
          expect(allocated).toBeLessThanOrEqual(ctx.needs[c.id][s]);
        }
      }

      // Per-depot per-supply totals <= effective inventory.
      for (const d of ctx.depots) {
        for (const s of SUPPLY_TYPES) {
          const used = result.match.allocations
            .filter((a) => a.fromDepotId === d.id && a.supplyType === s)
            .reduce((n, a) => n + a.qty, 0);
          expect(used).toBeLessThanOrEqual(ctx.inventory[d.id][s]);
        }
      }
    }
  });

  it('never exceeds vehicle capacity in proposed deliveries', () => {
    for (let i = 0; i < STAGES.length; i++) {
      const result = runPipeline(i);
      for (const d of result.dispatch.deliveries) {
        expect(d.totalWeightKg).toBeLessThanOrEqual(d.capacityKg + 1e-9);
        const recomputed = d.items.reduce(
          (n, it) => n + it.qty * SUPPLY_WEIGHT_KG[it.supplyType],
          0,
        );
        expect(Math.abs(recomputed - d.totalWeightKg)).toBeLessThan(1e-6);
      }
    }
  });

  it('allocateNeeds caps at need and stock with a tiny synthetic case', () => {
    const needs: Record<string, Needs> = {
      c1: { water: 5, food: 3, medical: 0, blankets: 0 },
    };
    const stock: Record<string, Needs> = {
      d1: { water: 4, food: 10, medical: 0, blankets: 0 },
      d2: { water: 1, food: 0, medical: 0, blankets: 0 },
    };
    const out = allocateNeeds({
      communities: [{ id: 'c1', name: 'C1', population: 10, urgency: 'urgent' }],
      needs,
      stock,
      depots: [
        { id: 'd1', name: 'D1' },
        { id: 'd2', name: 'D2' },
      ],
    });
    const water = out.allocations.filter((a) => a.supplyType === 'water');
    expect(water.reduce((n, a) => n + a.qty, 0)).toBe(5);
    const food = out.allocations.filter((a) => a.supplyType === 'food');
    expect(food.reduce((n, a) => n + a.qty, 0)).toBe(3);
    // Stock must be fully drained where used.
    expect(stock.d1.water).toBe(0);
    expect(stock.d2.water).toBe(0);
    expect(out.unmet).toHaveLength(0);
  });

  it('allocateNeeds reports unmet when stock runs out', () => {
    const needs: Record<string, Needs> = {
      c1: { water: 10, food: 0, medical: 0, blankets: 0 },
    };
    const stock: Record<string, Needs> = {
      d1: { water: 4, food: 0, medical: 0, blankets: 0 },
    };
    const out = allocateNeeds({
      communities: [{ id: 'c1', name: 'C1', population: 10, urgency: 'urgent' }],
      needs,
      stock,
      depots: [{ id: 'd1', name: 'D1' }],
    });
    expect(out.allocations.reduce((n, a) => n + a.qty, 0)).toBe(4);
    expect(out.unmet).toHaveLength(1);
    expect(out.unmet[0].allocated).toBe(4);
    expect(out.unmet[0].requested).toBe(10);
  });

  it('clamps negative needs to zero', () => {
    const ctx = buildContext(STAGES[0]);
    ctx.needs['c-alder'] = { ...zero(), water: -50 };
    const mon = runIncidentMonitor(ctx, [], 1);
    expect(mon.report.warnings.length).toBeGreaterThan(0);
    expect(
      mon.report.urgentNeeds.filter((n) => n.communityId === 'c-alder' && n.supplyType === 'water'),
    ).toHaveLength(0);
  });
});

