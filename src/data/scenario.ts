import type {
  Community,
  Depot,
  Needs,
  Route,
  ScenarioStage,
  Supplier,
  Vehicle,
} from '../types';

/**
 * Fictional setting: the Marrow Creek valley, hit by a river flood.
 * All weather, vehicle, and inventory feeds are SIMULATED seed data.
 */
export const LOCATION_NAME = 'Marrow Creek Valley';

export const SUPPLIERS: Supplier[] = [
  { id: 'sup-water', name: 'Clearbrook Water Co.', kind: 'Water', x: 14, y: 22 },
  { id: 'sup-food', name: 'Harvest Table Foods', kind: 'Food', x: 86, y: 18 },
  { id: 'sup-med', name: 'MediCore Relief', kind: 'Medical & shelter', x: 50, y: 8 },
];

export const COMMUNITIES: Community[] = [
  {
    id: 'c-alder',
    name: 'Alder Grove',
    population: 1400,
    x: 22,
    y: 68,
    needs: { water: 120, food: 90, medical: 30, blankets: 60 },
    urgency: 'critical',
    note: 'Riverside homes flooded; clinic on generator.',
  },
  {
    id: 'c-bracken',
    name: 'Bracken Falls',
    population: 850,
    x: 48,
    y: 55,
    needs: { water: 80, food: 60, medical: 20, blankets: 40 },
    urgency: 'urgent',
    note: 'Bridge approach washed out; shelter at school gym.',
  },
  {
    id: 'c-cedar',
    name: 'Cedar Hollow',
    population: 1100,
    x: 66,
    y: 72,
    needs: { water: 100, food: 70, medical: 25, blankets: 50 },
    urgency: 'urgent',
    note: 'Roads impassable; farm cooperative taking shelter.',
  },
  {
    id: 'c-dune',
    name: 'Dune Crossing',
    population: 500,
    x: 84,
    y: 58,
    needs: { water: 50, food: 40, medical: 10, blankets: 20 },
    urgency: 'routine',
    note: 'Low-lying subdivision partially evacuated.',
  },
];

export const DEPOTS: Depot[] = [
  {
    id: 'd-north',
    name: 'North Depot',
    x: 30,
    y: 12,
    supplierId: 'sup-water',
    inventory: { water: 260, food: 200, medical: 60, blankets: 120 },
  },
  {
    id: 'd-south',
    name: 'South Depot',
    x: 78,
    y: 30,
    supplierId: 'sup-food',
    inventory: { water: 140, food: 220, medical: 50, blankets: 90 },
  },
  {
    id: 'd-river',
    name: 'Riverside Depot',
    x: 52,
    y: 82,
    supplierId: 'sup-med',
    inventory: { water: 110, food: 90, medical: 80, blankets: 140 },
  },
];

export const VEHICLES: Vehicle[] = [
  {
    id: 'v-7',
    name: 'Unit 7 – 4x4 truck',
    depotId: 'd-north',
    capacityKg: 800,
    status: 'available',
  },
  {
    id: 'v-9',
    name: 'Unit 9 – cargo van',
    depotId: 'd-north',
    capacityKg: 400,
    status: 'available',
  },
  {
    id: 'v-12',
    name: 'Unit 12 – ATV pair',
    depotId: 'd-south',
    capacityKg: 250,
    status: 'available',
  },
  {
    id: 'v-3',
    name: 'Unit 3 – amphibious truck',
    depotId: 'd-river',
    capacityKg: 1200,
    status: 'available',
  },
  {
    id: 'v-15',
    name: 'Unit 15 – flatbed',
    depotId: 'd-south',
    capacityKg: 600,
    status: 'available',
  },
];

export const ROUTES: Route[] = [
  { id: 'r-n-alder', fromId: 'd-north', toId: 'c-alder', distanceKm: 12, risk: 'low', label: 'North Ridge Rd' },
  { id: 'r-n-bracken', fromId: 'd-north', toId: 'c-bracken', distanceKm: 18, risk: 'moderate', label: 'North Pike' },
  { id: 'r-n-cedar', fromId: 'd-north', toId: 'c-cedar', distanceKm: 22, risk: 'moderate', label: 'Ridgeline Hwy' },
  { id: 'r-s-bracken', fromId: 'd-south', toId: 'c-bracken', distanceKm: 9, risk: 'low', label: 'Mill Lane' },
  { id: 'r-s-cedar', fromId: 'd-south', toId: 'c-cedar', distanceKm: 14, risk: 'moderate', label: 'Cedar Bridge Rd' },
  { id: 'r-s-dune', fromId: 'd-south', toId: 'c-dune', distanceKm: 16, risk: 'moderate', label: 'Dune Spur' },
  { id: 'r-r-cedar', fromId: 'd-river', toId: 'c-cedar', distanceKm: 6, risk: 'high', label: 'Floodplain Track' },
  { id: 'r-r-dune', fromId: 'd-river', toId: 'c-dune', distanceKm: 8, risk: 'high', label: 'Riverbank Path' },
];

export const STAGES: ScenarioStage[] = [
  {
    index: 0,
    title: 'Stage 1 – Initial flooding',
    description:
      'River is rising after heavy rain. All routes open; Riverside Depot still operational.',
    weather: 'Steady rain, river rising',
    waterLevel: 'rising',
    severity: 'high',
    closedRouteIds: [],
    feedAgeMinutes: 2,
  },
  {
    index: 1,
    title: 'Stage 2 – River surge',
    description:
      'Water peaks and Riverside Depot floods; floodplain routes become high risk. Vehicles there are grounded.',
    weather: 'Heavy rain, river at flood stage',
    waterLevel: 'high',
    severity: 'severe',
    closedRouteIds: [],
    riskOverrides: { 'r-r-cedar': 'high', 'r-r-dune': 'high' },
    unavailableVehicleIds: ['v-3'],
    inventoryDelta: { 'd-river': { water: -60, food: -40 } },
    feedAgeMinutes: 4,
  },
  {
    index: 2,
    title: 'Stage 3 – Cedar Bridge closure',
    description:
      'Cedar Bridge Rd is closed after scour damage. Dune Crossing reports its pump station failed, increasing water demand.',
    weather: 'Rain easing, roads damaged',
    waterLevel: 'severe',
    severity: 'severe',
    closedRouteIds: ['r-s-cedar'],
    riskOverrides: { 'r-n-bracken': 'high' },
    unavailableVehicleIds: ['v-3', 'v-15'],
    needOverrides: { 'c-dune': { water: 90 } },
    urgencyOverrides: { 'c-dune': 'urgent' },
    inventoryDelta: { 'd-south': { water: -30, food: -20 } },
    feedAgeMinutes: 22,
  },
];

/** Apply a stage to produce effective needs and inventories. */
export function effectiveNeeds(stage: ScenarioStage): Record<string, Needs> {
  const out: Record<string, Needs> = {};
  for (const c of COMMUNITIES) {
    const override = stage.needOverrides?.[c.id] ?? {};
    out[c.id] = { ...c.needs, ...override };
  }
  return out;
}

export function effectiveInventory(stage: ScenarioStage): Record<string, Needs> {
  const out: Record<string, Needs> = {};
  for (const d of DEPOTS) {
    const delta = stage.inventoryDelta?.[d.id] ?? {};
    const inv: Needs = { ...d.inventory };
    for (const k of Object.keys(delta) as (keyof Needs)[]) {
      inv[k] = Math.max(0, inv[k] + (delta[k] ?? 0));
    }
    out[d.id] = inv;
  }
  return out;
}

export function effectiveRoutes(stage: ScenarioStage): Map<string, Route> {
  const m = new Map<string, Route>();
  for (const r of ROUTES) {
    m.set(r.id, { ...r, risk: stage.riskOverrides?.[r.id] ?? r.risk });
  }
  return m;
}

export function effectiveVehicles(stage: ScenarioStage): Vehicle[] {
  const blocked = new Set(stage.unavailableVehicleIds ?? []);
  return VEHICLES.map((v) => {
    if (blocked.has(v.id)) {
      return {
        ...v,
        status: 'unavailable' as const,
        unavailableReason:
          v.depotId === 'd-river'
            ? 'Depot flooded in simulated conditions'
            : 'Out of service in simulated conditions',
      };
    }
    return { ...v, status: v.status };
  });
}

export function effectiveUrgency(stage: ScenarioStage, communityId: string) {
  const c = COMMUNITIES.find((x) => x.id === communityId);
  return stage.urgencyOverrides?.[communityId] ?? c?.urgency ?? 'routine';
}
