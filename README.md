# RelayAid

**Vertical:** Multi-Agent Collaboration

RelayAid is an emergency supply coordination dashboard for flood response in the
fictional **Marrow Creek Valley**. It demonstrates four cooperating agents that
turn simulated incident data into reviewed, human-approved delivery proposals.

> **All weather, vehicle, inventory, and map data is simulated seed data.**
> Nothing connects to real orders, dispatch systems, or live feeds.

## The four agents

| Agent | Module | Role |
| --- | --- | --- |
| Incident Monitor | `src/agents/incidentMonitor.ts` | Scans simulated conditions each stage: weather, water level, severity, stale-feed detection, and the urgent needs it detects. |
| Supply Matcher | `src/agents/supplyMatcher.ts` | Allocates depot inventory to community needs in urgency order. Never exceeds a destination's need or a depot's stock. |
| Route Safety | `src/agents/routeSafety.ts` | Evaluates every depot→community leg. Closed and high-risk routes are always rejected. |
| Dispatch Coordinator | `src/agents/dispatchCoordinator.ts` | Combines the results into proposed deliveries. Respects vehicle capacity/availability, releases stranded stock and rematches once, and reports unmet demand. |

Decision logic is deterministic and inspectable — every proposal carries a
plain-language explanation generated from the same validated numbers.

## Running the app

```bash
npm install
npm run dev        # http://localhost:5173
```

## Checks

```bash
npm test           # vitest: route-closure and allocation-limit checks
npm run lint       # oxlint
npm run build      # typecheck + production build
npm run preview    # serve the production build
```

## Demo flow

1. Open the dashboard — Stage 1 shows the initial flood with all routes open.
2. Review **Proposed deliveries**: each card explains route, vehicle, load, and risk.
3. Click **Approve delivery** on any proposal — nothing is marked approved
   automatically, and nothing is dispatched.
4. Click **Advance scenario** to move to Stage 2 (river surge: Riverside Depot
   floods, floodplain routes become high risk) and then Stage 3 (Cedar Bridge
   closes, Dune Crossing demand rises, a feed goes stale).
5. Watch routes, allocations, the agent timeline, and unmet demand update.
6. **Restart scenario** returns to Stage 1. The agent timeline accumulates
   across stages.

## Optional Gemini explanations

A small local helper can narrate the validated results with Gemini. It is
strictly optional — the demo works fully without it.

```bash
cp .env.example .env   # then put a real key in GEMINI_API_KEY
npm run explain        # helper on http://localhost:8787
npm run dev            # in another terminal
```

In the dashboard, click **Request AI summary**. The key is read only by the
Node server from its environment; it is never sent to or embedded in the
browser. If the key is missing or Gemini is unavailable, the UI shows a clear
fallback and the rule-based explanations remain authoritative — generated text
never overrides validated route or allocation results.

## Assumptions & limitations

- Single-day, single-valley fictional scenario; needs and stock are static
  seed data mutated only by scenario stages.
- Vehicles make at most one trip per stage; there is no routing optimization
  beyond "approved route with lowest risk, then shortest distance".
- Deliveries are proposals only — approval is local UI state, not a dispatch.
- The SVG map is schematic, not geographic; no external map services are used.
- Gemini narration is cosmetic; all numbers come from the deterministic agents.

## Security

- `.env` and `.env.*` are git-ignored; only `.env.example` (placeholder names)
  is committed. No secrets are in the repo.
- The helper server binds to localhost and only proxies a read-only narration
  request; it performs no actions.
