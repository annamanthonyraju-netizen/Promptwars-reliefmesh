# RelayAid

**Vertical:** Multi-Agent Collaboration

RelayAid is an emergency supply coordination dashboard for flood response in the fictional **Marrow Creek Valley**. It demonstrates four cooperating agents that turn simulated incident data into reviewed, human-approved delivery proposals.

> **All weather, vehicle, inventory, and map data is simulated seed data.**
> Nothing connects to real orders, dispatch systems, or live feeds.

## The four agents

| Agent | Module | Role |
| --- | --- | --- |
| Incident Monitor | `src/agents/incidentMonitor.ts` | Scans simulated conditions each stage: weather, water level, severity, stale-feed detection, and the urgent needs it detects. |
| Supply Matcher | `src/agents/supplyMatcher.ts` | Allocates depot inventory to community needs in urgency order. Never exceeds a destination's need or a depot's stock. |
| Route Safety | `src/agents/routeSafety.ts` | Evaluates every depot→community leg. Closed and high-risk routes are always rejected. |
| Dispatch Coordinator | `src/agents/dispatchCoordinator.ts` | Combines the results into proposed deliveries. Respects vehicle capacity/availability, releases stranded stock and rematches once, and reports unmet demand. |

Decision logic is deterministic and inspectable — every proposal carries a plain-language explanation generated from the same validated numbers.

## Running the app

```bash
npm install
npm run dev
```

## Checks

```bash
npm test
npm run lint
npm run build
npm run preview
```

## Demo flow

1. Open the dashboard — Stage 1 shows the initial flood with all routes open.
2. Review proposed deliveries.
3. Click **Approve delivery** to approve a proposal locally.
4. Click **Advance scenario** to progress through the simulated flood stages.
5. Watch routes, allocations, the agent timeline, and unmet demand update.
6. **Restart scenario** returns to Stage 1.

## Optional Gemini explanations

A local helper can narrate validated results with Gemini. It is strictly optional.

```bash
cp .env.example .env
npm run explain
```

The Gemini key is read by the Node server from its environment and is never embedded in the browser.

## Assumptions & limitations

- Single-day, single-valley fictional scenario.
- Vehicles make at most one trip per stage.
- Deliveries are proposals only.
- The SVG map is schematic, not geographic.
- Gemini narration is cosmetic; all numbers come from deterministic agents.

## Security

- `.env` and `.env.*` are git-ignored; only `.env.example` is committed.
- The helper server binds to localhost and performs read-only narration requests.