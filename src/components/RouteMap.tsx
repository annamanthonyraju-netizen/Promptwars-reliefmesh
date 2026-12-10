import { useMemo } from 'react';
import type { Community, Depot, Needs, Route, Supplier, Vehicle } from '../types';
import { SUPPLY_LABELS, SUPPLY_TYPES } from '../types';
import type { ProposedDelivery, RouteEvaluation } from '../agents/types';

interface Props {
  communities: Community[];
  depots: (Depot & { inventory: Needs })[];
  suppliers: Supplier[];
  routes: Route[];
  routeEvaluations: RouteEvaluation[];
  vehicles: Vehicle[];
  deliveries: ProposedDelivery[];
}

const W = 1000;
const H = 850;
const SX = 10;
const SY = 10;

const RISK_COLOR: Record<string, string> = {
  low: '#34d399',
  moderate: '#fbbf24',
  high: '#f87171',
};

export default function RouteMap({
  communities,
  depots,
  suppliers,
  routes,
  routeEvaluations,
  vehicles,
  deliveries,
}: Props) {
  const evalById = useMemo(
    () => new Map(routeEvaluations.map((e) => [e.routeId, e])),
    [routeEvaluations],
  );
  const usedRouteIds = useMemo(
    () => new Set(deliveries.map((d) => d.routeId)),
    [deliveries],
  );

  const nodePos = useMemo(() => {
    const m = new Map<string, { x: number; y: number }>();
    for (const c of communities) m.set(c.id, { x: c.x * SX, y: c.y * SY });
    for (const d of depots) m.set(d.id, { x: d.x * SX, y: d.y * SY });
    return m;
  }, [communities, depots]);

  const supplierPos = useMemo(() => {
    const m = new Map(suppliers.map((s) => [s.id, { x: s.x * SX, y: s.y * SY }]));
    return m;
  }, [suppliers]);

  const vehiclesByDepot = useMemo(() => {
    const m = new Map<string, Vehicle[]>();
    for (const v of vehicles) {
      const list = m.get(v.depotId) ?? [];
      list.push(v);
      m.set(v.depotId, list);
    }
    return m;
  }, [vehicles]);

  const summary = useMemo(() => {
    const closed = routes.filter((r) => evalById.get(r.id)?.closed).length;
    const high = routes.filter((r) => evalById.get(r.id)?.risk === 'high' && !evalById.get(r.id)?.closed).length;
    return `${communities.length} communities, ${depots.length} depots, ${routes.length} routes (${closed} closed, ${high} high risk), ${vehicles.length} vehicles.`;
  }, [communities, depots, routes, vehicles, evalById]);

  return (
    <svg
      className="route-map"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`Simulated route network map. ${summary}`}
    >
      <title>Simulated flood route network for {summary}</title>

      {/* supplier → depot supply lines (simulated) */}
      {depots.map((d) => {
        const s = suppliers.find((x) => x.id === d.supplierId);
        const sp = s ? supplierPos.get(s.id) : undefined;
        const dp = nodePos.get(d.id);
        if (!sp || !dp) return null;
        return (
          <line
            key={`sup-${d.id}`}
            x1={sp.x}
            y1={sp.y}
            x2={dp.x}
            y2={dp.y}
            className="map-supply-line"
          />
        );
      })}

      {/* routes */}
      {routes.map((r) => {
        const a = nodePos.get(r.fromId);
        const b = nodePos.get(r.toId);
        if (!a || !b) return null;
        const ev = evalById.get(r.id);
        const used = usedRouteIds.has(r.id);
        const closed = ev?.closed ?? false;
        const stroke = closed ? '#ef4444' : (RISK_COLOR[ev?.risk ?? r.risk] ?? '#94a3b8');
        return (
          <g key={r.id}>
            <line
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              className={used ? 'map-route used' : 'map-route'}
              stroke={stroke}
              strokeDasharray={closed ? '6 6' : undefined}
            />
            {closed && (
              <text
                x={(a.x + b.x) / 2}
                y={(a.y + b.y) / 2 - 6}
                className="map-route-flag"
                textAnchor="middle"
              >
                CLOSED
              </text>
            )}
          </g>
        );
      })}

      {/* suppliers */}
      {suppliers.map((s) => {
        const p = supplierPos.get(s.id);
        if (!p) return null;
        return (
          <g key={s.id} className="map-supplier">
            <title>{`${s.name} (${s.kind}) — simulated supplier`}</title>
            <rect x={p.x - 7} y={p.y - 7} width={14} height={14} transform={`rotate(45 ${p.x} ${p.y})`} />
            <text x={p.x} y={p.y + 24} textAnchor="middle" className="map-label small">
              {s.name}
            </text>
          </g>
        );
      })}

      {/* depots */}
      {depots.map((d) => {
        const p = nodePos.get(d.id);
        if (!p) return null;
        const inv = SUPPLY_TYPES.map((s) => `${SUPPLY_LABELS[s]} ${d.inventory[s]}`).join(', ');
        const vs = vehiclesByDepot.get(d.id) ?? [];
        return (
          <g key={d.id} className="map-depot">
            <title>{`${d.name} — simulated depot. Stock: ${inv}. Vehicles: ${vs.map((v) => `${v.name} (${v.capacityKg} kg, ${v.status})`).join('; ') || 'none'}`}</title>
            <rect x={p.x - 11} y={p.y - 11} width={22} height={22} />
            <text x={p.x} y={p.y + 26} textAnchor="middle" className="map-label">
              {d.name}
            </text>
            <text x={p.x} y={p.y + 40} textAnchor="middle" className="map-label small">
              {vs.filter((v) => v.status === 'available').length}/{vs.length} vehicles
            </text>
            {vs.map((v, i) => {
              const ang = (i / Math.max(vs.length, 1)) * Math.PI * 2;
              const vx = p.x + Math.cos(ang) * 20;
              const vy = p.y + Math.sin(ang) * 20;
              return (
                <circle
                  key={v.id}
                  cx={vx}
                  cy={vy}
                  r={4}
                  className={v.status === 'available' ? 'map-vehicle ok' : 'map-vehicle bad'}
                />
              );
            })}
          </g>
        );
      })}

      {/* communities */}
      {communities.map((c) => {
        const p = nodePos.get(c.id);
        if (!p) return null;
        const urgent = c.urgency !== 'routine';
        return (
          <g key={c.id} className="map-community">
            <title>{`${c.name} — population ${c.population}, urgency ${c.urgency}`}</title>
            <circle
              cx={p.x}
              cy={p.y}
              r={urgent ? 14 : 11}
              className={urgent ? 'community-dot urgent' : 'community-dot'}
            />
            <text x={p.x} y={p.y - 20} textAnchor="middle" className="map-label">
              {c.name}
            </text>
            <text x={p.x} y={p.y + 30} textAnchor="middle" className="map-label small">
              {c.population.toLocaleString()} people · {c.urgency}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
