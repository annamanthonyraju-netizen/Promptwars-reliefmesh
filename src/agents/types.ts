import type { Needs, RiskLevel, SupplyType, Urgency } from '../types';

export interface UrgentNeed {
  communityId: string;
  communityName: string;
  supplyType: SupplyType;
  qty: number;
  urgency: Urgency;
}

export interface IncidentReport {
  stageIndex: number;
  stageTitle: string;
  weather: string;
  waterLevel: string;
  severity: string;
  feedAgeMinutes: number;
  staleFeed: boolean;
  affectedAreas: string[];
  urgentNeeds: UrgentNeed[];
  warnings: string[];
}

export interface Allocation {
  id: string;
  communityId: string;
  communityName: string;
  supplyType: SupplyType;
  qty: number;
  fromDepotId: string;
  fromDepotName: string;
}

export interface UnmetNeed {
  communityId: string;
  communityName: string;
  supplyType: SupplyType;
  requested: number;
  allocated: number;
  reason: string;
}

export interface MatchResult {
  allocations: Allocation[];
  unmet: UnmetNeed[];
  notes: string[];
}

export interface RouteEvaluation {
  routeId: string;
  fromId: string;
  toId: string;
  label: string;
  distanceKm: number;
  risk: RiskLevel;
  decision: 'approved' | 'rejected';
  reasons: string[];
  closed: boolean;
}

export interface SafetyResult {
  evaluations: RouteEvaluation[];
  notes: string[];
}

export interface DeliveryItem {
  supplyType: SupplyType;
  qty: number;
  weightKg: number;
}

export type DeliveryStatus = 'proposed' | 'approved' | 'dismissed';

export interface ProposedDelivery {
  id: string;
  communityId: string;
  communityName: string;
  depotId: string;
  depotName: string;
  vehicleId: string;
  vehicleName: string;
  routeId: string;
  routeLabel: string;
  distanceKm: number;
  risk: RiskLevel;
  items: DeliveryItem[];
  totalWeightKg: number;
  capacityKg: number;
  explanation: string;
}

export interface DispatchUnmet {
  communityId: string;
  communityName: string;
  reason: string;
  detail: string;
}

export interface DispatchResult {
  deliveries: ProposedDelivery[];
  unmet: DispatchUnmet[];
  notes: string[];
}

export interface TimelineEntry {
  id: string;
  agent: 'incident-monitor' | 'supply-matcher' | 'route-safety' | 'dispatch-coordinator';
  agentLabel: string;
  action: string;
  detail: string;
  stageIndex: number;
  seq: number;
}

export interface ScenarioContext {
  stageIndex: number;
  stageTitle: string;
  communities: { id: string; name: string; population: number; urgency: Urgency }[];
  needs: Record<string, Needs>;
  inventory: Record<string, Needs>;
  depots: { id: string; name: string; supplierId: string }[];
  vehicles: {
    id: string;
    name: string;
    depotId: string;
    capacityKg: number;
    status: 'available' | 'unavailable';
    unavailableReason?: string;
  }[];
  routes: {
    id: string;
    fromId: string;
    toId: string;
    distanceKm: number;
    risk: RiskLevel;
    label: string;
  }[];
  closedRouteIds: string[];
  weather: string;
  waterLevel: string;
  severity: string;
  feedAgeMinutes: number;
}
