import type { TimelineEntry } from '../agents/types';

const AGENT_COLORS: Record<TimelineEntry['agent'], string> = {
  'incident-monitor': '#60a5fa',
  'supply-matcher': '#34d399',
  'route-safety': '#fbbf24',
  'dispatch-coordinator': '#f472b6',
};

interface Props {
  entries: TimelineEntry[];
}

export default function AgentTimeline({ entries }: Props) {
  const sorted = [...entries].sort((a, b) => a.stageIndex - b.stageIndex || a.seq - b.seq);
  return (
    <section aria-labelledby="timeline-heading" className="panel">
      <h2 id="timeline-heading">Agent activity timeline</h2>
      <p className="panel-note">
        Four cooperating agents pass structured results down the chain. All data is simulated.
      </p>
      {sorted.length === 0 && <p className="empty-state">No agent activity yet.</p>}
      <ol className="timeline">
        {sorted.map((e) => (
          <li key={`${e.stageIndex}-${e.id}`} className="timeline-item">
            <span
              className="timeline-dot"
              style={{ background: AGENT_COLORS[e.agent] }}
              aria-hidden="true"
            />
            <div>
              <div className="timeline-meta">
                <strong>{e.agentLabel}</strong>
                <span className="chip">{e.action}</span>
                <span className="timeline-stage">stage {e.stageIndex + 1}</span>
              </div>
              <p>{e.detail}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
