import type { PipelineResult } from '../agents/pipeline';
import type { TimelineEntry } from '../agents/types';
import {
  COMMUNITIES,
  DEPOTS,
  ROUTES,
  STAGES,
  SUPPLIERS,
  effectiveInventory,
  effectiveVehicles,
} from '../data/scenario';
import { SUPPLY_LABELS, SUPPLY_TYPES } from '../types';
import type { Needs } from '../types';
import RouteMap from './RouteMap';
import DeliveryBoard from './DeliveryBoard';
import AgentTimeline from './AgentTimeline';

interface Props {
  result: PipelineResult;
  stageIndex: number;
  onAdvance: () => void;
  approved: Set<string>;
  dismissed: Set<string>;
  onApprove: (id: string) => void;
  onDismiss: (id: string) => void;
  timeline: TimelineEntry[];
  aiState: 'idle' | 'loading' | 'ok' | 'error';
  aiText: string | null;
  onRequestAi: () => void;
}

function Stat({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className={`stat${warn ? ' stat-warn' : ''}`}>
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value}</span>
    </div>
  );
}

export default function Dashboard({
  result,
  stageIndex,
  onAdvance,
  approved,
  dismissed,
  onApprove,
  onDismiss,
  timeline,
  aiState,
  aiText,
  onRequestAi,
}: Props) {
  const { incident, dispatch, safety } = result;
  const isLast = stageIndex >= STAGES.length - 1;
  const rejectedRoutes = safety.evaluations.filter((e) => e.decision === 'rejected').length;

  return (
    <div className="dashboard">
      <header className="app-header">
        <div>
          <h1>RelayAid</h1>
          <p className="tagline">Emergency supply coordination — Marrow Creek Valley (fictional)</p>
        </div>
        <div className="header-badges">
          <span className="chip chip-sim">SIMULATED DATA</span>
          <span className="chip">{approved.size} approved</span>
        </div>
      </header>

      <section className="stage-bar" aria-label="Scenario controls">
        <div>
          <strong>{result.stage.title}</strong>
          <p>{result.stage.description}</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={onAdvance}>
          {isLast ? 'Restart scenario' : 'Advance scenario'}
        </button>
      </section>

      {incident.warnings.map((w) => (
        <p key={w} className="alert" role="alert">
          {w}
        </p>
      ))}
      {incident.staleFeed && (
        <p className="alert alert-warn" role="status">
          Simulated sensor feed is stale ({incident.feedAgeMinutes} min). Conditions may have changed.
        </p>
      )}

      <section className="stats-grid" aria-label="Incident overview">
        <Stat label="Severity" value={incident.severity} warn={incident.severity === 'severe'} />
        <Stat label="Weather (simulated)" value={incident.weather} />
        <Stat label="Water level" value={incident.waterLevel} />
        <Stat label="Affected areas" value={incident.affectedAreas.join(', ')} />
        <Stat label="Urgent need lines" value={String(incident.urgentNeeds.length)} />
        <Stat
          label="Proposed deliveries"
          value={`${dispatch.deliveries.length} (${approved.size} approved)`}
        />
        <Stat label="Routes rejected" value={String(rejectedRoutes)} warn={rejectedRoutes > 0} />
        <Stat
          label="Feed age (simulated)"
          value={`${incident.feedAgeMinutes} min`}
          warn={incident.staleFeed}
        />
      </section>

      <div className="main-grid">
        <section className="panel map-panel" aria-labelledby="map-heading">
          <h2 id="map-heading">Route network (simulated)</h2>
          <ScenarioMap result={result} />
          <div className="legend">
            <span><i className="dot low" /> low risk</span>
            <span><i className="dot moderate" /> moderate</span>
            <span><i className="dot high" /> high / closed</span>
            <span><i className="dot used" /> used by proposal</span>
          </div>
        </section>

        <div className="side-column">
          <DeliveryBoard
            deliveries={dispatch.deliveries}
            unmet={result.unmetNeeds}
            approved={approved}
            dismissed={dismissed}
            onApprove={onApprove}
            onDismiss={onDismiss}
          />

          <section className="panel" aria-labelledby="supplies-heading">
            <h2 id="supplies-heading">Regional supplies (simulated)</h2>
            <table className="stock-table">
              <thead>
                <tr>
                  <th scope="col">Depot</th>
                  {SUPPLY_TYPES.map((s) => (
                    <th key={s} scope="col">{SUPPLY_LABELS[s]}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {stockRows(result).map((row) => (
                  <tr key={row.depot}>
                    <th scope="row">{row.depot}</th>
                    {SUPPLY_TYPES.map((s) => (
                      <td key={s}>{row[s]}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="panel-note">Stock remaining after agent allocations.</p>
          </section>
        </div>
      </div>

      <AgentTimeline entries={timeline} />

      <section className="panel ai-panel" aria-labelledby="ai-heading">
        <h2 id="ai-heading">Optional AI explanation</h2>
        <p className="panel-note">
          Requires the local helper server (<code>npm run explain</code>) and a server-side{' '}
          <code>GEMINI_API_KEY</code>. AI text never overrides validated route or allocation results.
        </p>
        <button
          type="button"
          className="btn"
          onClick={onRequestAi}
          disabled={aiState === 'loading'}
        >
          {aiState === 'loading' ? 'Requesting…' : 'Request AI summary'}
        </button>
        {aiState === 'ok' && aiText && <p className="ai-text">{aiText}</p>}
        {aiState === 'error' && (
          <p className="alert" role="status">
            AI explanation unavailable — the rule-based rationale above remains authoritative.
          </p>
        )}
      </section>
    </div>
  );
}

function stockRows(result: PipelineResult) {
  const base: Record<string, Needs> = {};
  for (const d of DEPOTS) {
    base[d.name] = { water: 0, food: 0, medical: 0, blankets: 0 };
  }
  for (const r of result.suppliesRemaining) {
    const row = base[r.depotName];
    if (row) row[r.supply as keyof Needs] = r.qty;
  }
  return Object.entries(base).map(([depot, vals]) => ({ depot, ...vals }));
}

function ScenarioMap({ result }: { result: PipelineResult }) {
  const inv = effectiveInventory(result.stage);
  const depots = DEPOTS.map((d) => ({ ...d, inventory: inv[d.id] as Needs }));
  const vehicles = effectiveVehicles(result.stage);
  const routes = ROUTES.map((r) => ({
    ...r,
    risk: result.stage.riskOverrides?.[r.id] ?? r.risk,
  }));
  return (
    <RouteMap
      communities={COMMUNITIES}
      depots={depots}
      suppliers={SUPPLIERS}
      routes={routes}
      routeEvaluations={result.safety.evaluations}
      vehicles={vehicles}
      deliveries={result.dispatch.deliveries}
    />
  );
}
