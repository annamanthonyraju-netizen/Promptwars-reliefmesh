import { useCallback, useMemo, useState } from 'react';
import Dashboard from './components/Dashboard';
import { runPipeline } from './agents/pipeline';
import { STAGES } from './data/scenario';
import type { TimelineEntry } from './agents/types';
import './App.css';

export default function App() {
  const [stageIndex, setStageIndex] = useState(0);
  const [approved, setApproved] = useState<Set<string>>(new Set());
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [visited, setVisited] = useState<Set<number>>(() => new Set([0]));
  const [aiState, setAiState] = useState<'idle' | 'loading' | 'ok' | 'error'>('idle');
  const [aiText, setAiText] = useState<string | null>(null);

  const result = useMemo(() => runPipeline(stageIndex), [stageIndex]);

  // Accumulated agent timeline across every visited stage.
  const timeline = useMemo<TimelineEntry[]>(
    () =>
      [...visited]
        .sort((a, b) => a - b)
        .flatMap((i) =>
          runPipeline(i).timeline.map((e) => ({ ...e, id: `s${i}-${e.id}` })),
        ),
    [visited],
  );

  const advance = useCallback(() => {
    const next = stageIndex >= STAGES.length - 1 ? 0 : stageIndex + 1;
    setStageIndex(next);
    setVisited((v) => new Set(v).add(next));
  }, [stageIndex]);

  const approve = useCallback((id: string) => {
    setApproved((prev) => new Set(prev).add(id));
  }, []);

  const dismiss = useCallback((id: string) => {
    setDismissed((prev) => new Set(prev).add(id));
  }, []);

  const requestAi = useCallback(async () => {
    setAiState('loading');
    setAiText(null);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch('/api/explain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stage: result.stage.title,
          weather: result.incident.weather,
          deliveries: result.dispatch.deliveries.map((d) => d.explanation),
          unmet: result.unmetNeeds,
        }),
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { text?: string | null };
      if (data.text) {
        setAiText(data.text);
        setAiState('ok');
      } else {
        setAiState('error');
      }
    } catch {
      setAiState('error');
    } finally {
      clearTimeout(timer);
    }
  }, [result]);

  return (
    <main className="app">
      <Dashboard
        result={result}
        stageIndex={stageIndex}
        onAdvance={advance}
        approved={approved}
        dismissed={dismissed}
        onApprove={approve}
        onDismiss={dismiss}
        timeline={timeline}
        aiState={aiState}
        aiText={aiText}
        onRequestAi={requestAi}
      />
    </main>
  );
}
