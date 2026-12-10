export type SupplyType = 'water' | 'food' | 'medical' | 'blankets';
export type RiskLevel = 'low' | 'moderate' | 'high';
export type Urgency = 'routine' | 'urgent' | 'critical';

export const SUPPLY_TYPES: SupplyType[] = ['water', 'food', 'medical', 'blankets'];

export const SUPPLY_LABELS: Record<SupplyType, string> = {
  water: 'Water',
  food: 'Food',
  medical: 'Medical',
  blankets: 'Blankets',
};

/** Weight in kg of one unit of each supply type. */
export const SUPPLY_WEIGHT_KG: Record<SupplyType, number> = {
  water: 2,
  food: 3,
  medical: 1,
  blankets: 4,
};

export interface Needs {
  water: number;
  food: number;
  medical: number;
  blankets: number;
}

export interface Community {
  id: string;
  name: string;
  population: number;
  x: number; // 0-100 map coordinates
  y: number;
  needs: Needs;
  urgency: Urgency;
  note: string;
}

export interface Depot {
  id: string;
  name: string;
  x: number;
  y: number;
  supplierId: string;
  inventory: Needs;
}

export interface Supplier {
  id: string;
  name: string;
  kind: string;
  x: number;
  y: number;
}

export type VehicleStatus = 'available' | 'unavailable';

export interface Vehicle {
  id: string;
  name: string;
  depotId: string;
  capacityKg: number;
  status: VehicleStatus;
  unavailableReason?: string;
}

export interface Route {
  id: string;
  fromId: string; // depot id
  toId: string; // community id
  distanceKm: number;
  risk: RiskLevel;
  label: string;
}

export interface ScenarioStage {
  index: number;
  title: string;
  description: string;
  weather: string;
  waterLevel: 'low' | 'rising' | 'high' | 'severe';
  severity: 'moderate' | 'high' | 'severe';
  closedRouteIds: string[];
  riskOverrides?: Record<string, RiskLevel>;
  unavailableVehicleIds?: string[];
  /** Additive adjustments to depot inventory for this stage. */
  inventoryDelta?: Record<string, Partial<Needs>>;
  /** Per-community need overrides (absolute values). */
  needOverrides?: Record<string, Partial<Needs>>;
  urgencyOverrides?: Record<string, Urgency>;
  /** Simulated feed age in minutes; >15 is treated as stale. */
  feedAgeMinutes: number;
}
