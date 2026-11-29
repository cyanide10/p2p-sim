# Heavy Split-Run Network Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a split run take on a network that needs minutes on one node, with a working one-node baseline, GUI limits that allow it, a multi-region generator and a ready-made sample.

**Architecture:** The engine (`sim/netsim.py`) already accepts partitioned scenarios up to 2,000 nodes and 2,000,000 packets. The work is: (1) the node stops reaping a partition worker that is busy in a long step, and runs the baseline in slices so it can report progress; (2) the GUI gets split-run limits, a region generator, a sample, a baseline progress line and decluttered drawing for big networks.

**Tech Stack:** Go 1.x (`node/`), Python 3.11 + SimPy (`sim/`), React + TypeScript + Vite + Vitest (`web/`), Docker Compose for the 3-node pool.

**Spec:** `docs/superpowers/specs/2026-11-29-heavy-split-network-design.md`

## Global Constraints

- Split and one-node results must stay **identical** (the "merge reproduces serial" check must not weaken).
- No artificial slowness; one-node time comes from real simulation work.
- Watch live and Replicate keep today's limits: 60 nodes, 120 links, 40 flows, 60 events, 150,000 packets.
- Split-run limits mirror `sim/netsim.py` `validate(partitioned=True)`: 2,000 nodes, 6,000 links, 400 flows, 200 events, 2,000,000 packets, duration ≤ 3,600 s.
- Measured throughput for estimates: **18,000 packets/s** on one node (2026-11-29, Docker container).
- Sample target: one node about 2 to 3 minutes; ≥ 2× speedup on 3 nodes; results identical.
- UI copy: sentence case, plain words (see `docs/2026-11-29-signal-box-ui-handoff.md`). Use existing components (`Notice`, `SectionTitle`, `ProgressBar`, `Fact(s)`); no new colours outside the tokens.
- Node.js: use `/usr/bin/node` / npm from mise; the project's `bin/node` can shadow it on PATH.

## Review Focus

1. **A partition step that runs longer than the idle timeout** (60 s) must survive and the run must finish; today the reaper closes it right after. (Task 1 test.)
2. **A scenario between the two limit sets opened in the editor** (e.g. 240 nodes): Split works; Watch live and Replicate are disabled with a reason, never sent to a node that would reject it. (Task 3 test.)
3. **Baseline sliced at boundaries that land exactly on a failure event or flow schedule point** must give identical metrics to one step. (Task 2 Python test uses DIAMOND with failures and slice boundaries on event times.)
4. **The generator at its extremes** (2 regions, 12 regions, inputs that would exceed split limits) must either build a valid scenario or throw a `RangeError` with a readable message. (Task 4 tests.)
5. **Loading the big sample on a phone-width screen** must not hang the page or draw unreadable label soup. (Task 6 screenshot check at 390 px.)

---

### Task 1: Do not reap a partition worker that is busy stepping

**Files:**
- Modify: `node/internal/pdes/host.go` (`hostSession`, `Step`, reaper loop near lines 196-216)
- Test: `node/internal/pdes/host_test.go`

**Interfaces:**
- Produces: unchanged public API. `hostSession` gains `busy bool` (guarded by `Host.mu`).

- [ ] **Step 1: Write the failing test** `TestHostKeepsWorkerBusyLongerThanIdleTimeout` in `host_test.go`: a `fakeWorker` variant whose `Step` sleeps 150 ms; `NewHost(..., 40*time.Millisecond)`; `Open`, then `Step` (must return nil error), then `Finish` must return nil error and the worker's `closedCh` must not be closed before `Finish`.
- [ ] **Step 2: Run it, expect FAIL**
  Run: `cd node && go test ./internal/pdes -run TestHostKeepsWorkerBusy -v`
  Expected: FAIL (Finish reports the run is missing, or worker closed).
- [ ] **Step 3: Implement.** In `Host.Step` (and `Finish`), set `session.busy = true` under `h.mu` before calling the worker and clear it (and refresh `lastActive`) after, success or error. In the reaper, skip sessions with `busy`, and after taking `session.mu` re-check under `h.mu` that the session is still idle (`now.Sub(lastActive) >= idleTimeout && !busy`) before closing.
- [ ] **Step 4: Run all pdes tests, expect PASS** (including the existing `TestHostReapsIdleWorkers`)
  Run: `cd node && go test ./internal/pdes -v`
- [ ] **Step 5: Commit** `fix(pdes): keep a partition worker alive while it is stepping`

### Task 2: Baseline in slices, with progress in the status

**Files:**
- Modify: `node/internal/pdes/coordinator.go` (`runBaseline` ~616, `Run` struct ~158, `Status` struct ~62, status builder)
- Test: `node/internal/pdes/coordinator_test.go`, `sim/test_netsim.py`
- Modify: `web/src/api/types.ts` (`PDESStatus`)

**Interfaces:**
- Produces: `Status.BaselineTime float64 \`json:"baseline_time,omitempty"\`` — simulated seconds the baseline has reached while `phase == "baseline"`. TypeScript: `PDESStatus.baseline_time?: number`.
- Produces: `func baselineSlices(duration float64, offeredPackets float64) []float64` in `coordinator.go` — ascending `Until` values ending exactly at `duration`.

- [ ] **Step 1: Python identity test** `test_single_partition_worker_sliced_steps_match_one_step` in `sim/test_netsim.py`: with the DIAMOND scenario that has failure events (as used by `test_partitioned_metrics_match_single_process_with_failures`), step one worker to `duration` in one call and another in slices whose boundaries include every event time and `duration/7` multiples; assert `finish()["metrics"]` are equal.
- [ ] **Step 2: Run it** — `cd sim && python -m pytest test_netsim.py -k sliced -v` (inside a node container or a venv with `requirements-dev.txt`). Expected: PASS already (it pins behaviour the Go change relies on). If it FAILS, stop and report: slicing is unsafe and the design must change.
- [ ] **Step 3: Go tests** in `coordinator_test.go`:
  - `TestBaselineSlices`: `baselineSlices(300, 1_800_000)` returns strictly increasing values, last `== 300`, and `len >= 30` (about 50,000 packets per slice); `baselineSlices(300, 10_000)` returns `[300]`; `baselineSlices(300, 0)` returns `[300]`.
  - `TestBaselineStepsInSlicesAndReportsProgress`: run a PDES with `Baseline: true` and a fake worker that records each baseline `StepRequest.Until`; assert more than one baseline step, the last `Until == duration`, and that a `Status()` taken during the baseline (block the fake worker on a channel mid-baseline) has `Phase == "baseline"` and `0 < BaselineTime < duration`.
- [ ] **Step 4: Run, expect FAIL** — `cd node && go test ./internal/pdes -run 'Baseline' -v`
- [ ] **Step 5: Implement.** `baselineSlices`: slice count `ceil(offered / 50_000)`, at least 1, at most 1,000; equal slices of duration, last exactly `duration`. Offered packets: read from the plan if it carries it, else compute peak-rate × duration from the scenario JSON (flows' `rate`, schedule max point). `runBaseline` loops over slices calling `m.step`, storing `run.baselineTime` under `run.mu` after each; `Status()` copies it to `BaselineTime` while `phase == "baseline"`. Do not change wall-time measurement (start before first slice, stop after finish).
- [ ] **Step 6: Run all node tests, expect PASS** — `cd node && go test ./...`
- [ ] **Step 7: Add `baseline_time?: number` to `PDESStatus`** in `web/src/api/types.ts`; `cd web && npm run typecheck`.
- [ ] **Step 8: Commit** `feat(pdes): run the baseline in slices and report its progress`

### Task 3: Split-run limits in the GUI

**Files:**
- Modify: `web/src/lib/network.ts` (`LIMITS` line 66, `checkScenario` ~239)
- Modify: `web/src/pages/NetworkPage.tsx` (errors ~155, handlers ~233-277), `web/src/components/NetworkRunPanel.tsx`
- Test: `web/src/lib/network.test.ts`

**Interfaces:**
- Produces: `export const SPLIT_LIMITS = { nodes: 2_000, links: 6_000, flows: 400, events: 200, duration: 3600, offered: 2_000_000 }` with a comment "Mirrors netsim.py validate(partitioned=True)".
- Produces: `export function checkScenario(sc: Scenario, limits: "single" | "split" = "single"): string[]`
- Produces: `export function needsSplit(sc: Scenario): boolean` — true when `checkScenario(sc, "split")` is empty but `checkScenario(sc, "single")` is not.
- Produces: `NetworkRunPanel` prop `splitOnly: boolean`.

- [ ] **Step 1: Tests** in `network.test.ts`:
  - a generated 240-node scenario (build inline with a loop, or use Task 4's generator once it exists; inline here): `checkScenario(sc)` contains "At most 60 hosts and routers."; `checkScenario(sc, "split")` is `[]`; `needsSplit(sc)` is `true`.
  - a 2,001-node scenario: `checkScenario(sc, "split")` contains "At most 2,000 hosts and routers.".
  - the Three-site WAN sample: `needsSplit` is `false`.
  - offered 1,900,000 packets: single errors mention "limit 150,000"; split is clean; 2,100,000 split errors mention "limit 2,000,000".
- [ ] **Step 2: Run, expect FAIL** — `cd web && npx vitest run src/lib/network.test.ts`
- [ ] **Step 3: Implement** `checkScenario` picking the limit set by `limits`; number formatting via `toLocaleString()` as today. Leave `LIMITS` values unchanged.
- [ ] **Step 4: Wire the page.** In `NetworkPage`, compute `splitOnly = needsSplit(sc)`; the blocking error list is `checkScenario(sc, splitOnly ? "split" : "single")`. When `splitOnly`: force the run panel's mode to `"split"`, disable the Watch and Replicate mode buttons, and show beside them: "This network is too big to run on one node at once. Split it across the pool." Guard `onStartWatch`/`onRunReplicate` handlers to return early when `splitOnly`.
- [ ] **Step 5: Run** `cd web && npm run typecheck && npm test` — PASS.
- [ ] **Step 6: Commit** `feat(web): allow split runs up to the engine's partitioned limits`

### Task 4: Multi-region generator

**Files:**
- Modify: `web/src/lib/network.ts` (next to `generateGridScenario`)
- Modify: `web/src/pages/NetworkPage.tsx` (generator UI next to the grid generator, state ~118, handler ~256)
- Test: `web/src/lib/network.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface RegionOptions {
    regions: number;            // 2..12
    accessPerRegion: number;    // 1..8 access routers per region
    hostsPerAccess: number;     // 1..8
    flowsPerRegion: number;     // ≥1
    flowRate: number;           // packets/s per flow
    crossShare: number;         // 0..0.5, share of flows that leave their region
    wanDelay: number;           // seconds, default 0.1
    duration: number;           // seconds
    seed: number;
  }
  export function generateRegionsScenario(options: RegionOptions): Scenario;
  export const ONE_NODE_PACKETS_PER_SECOND = 18_000;
  export function estimateOneNodeSeconds(sc: Scenario): number; // offeredPackets(sc) / ONE_NODE_PACKETS_PER_SECOND
  ```
- Consumes: `SPLIT_LIMITS`, `checkScenario` from Task 3.

- [ ] **Step 1: Tests:**
  - determinism: same options → `JSON.stringify` equal; different `seed` → different flows.
  - shape for `{regions: 6, accessPerRegion: 4, hostsPerAccess: 6, ...}`: node count `== 6 * (2 + 4 + 24)`; every region has two core routers `r<i>-c1`, `r<i>-c2`; every long-haul link has `delay === wanDelay`; `checkScenario(sc, "split")` is `[]`.
  - `crossShare: 0` → no flow's src and dst prefixes differ; `crossShare: 0.2` → between 10 % and 30 % of flows cross.
  - `partition_plan` friendliness: the only links with `delay >= wanDelay` join core routers of different regions.
  - `regions: 1` and `regions: 13` throw `RangeError`; options exceeding `SPLIT_LIMITS` (nodes or offered) throw `RangeError` naming the limit.
  - `estimateOneNodeSeconds` of a scenario with 1,800,000 offered packets is `100`.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.** Layout per region like `threeSiteWan()` in `network.ts` (core pair, access routers dual-homed, hosts under access routers), regions placed on a circle or grid so the drawing does not overlap; core links 1000/s 0.0005 s, access 1000/s, host 500/s; router service rate high enough (≥ 2× the peak load the flows put on it) that the sample is not dominated by drops. Long-haul: each region's cores to the next region's cores (ring) plus one chord across, 200/s, `wanDelay`. Flows: seeded RNG (`seed`), host pairs inside the region, `crossShare` of them to a host in another region; mix constant / on-off / schedule patterns as `threeSiteWan` does. Ids: `r<i>-c1`, `r<i>-a<j>`, `r<i>-h<k>`, flows `r<i>-f<n>`.
- [ ] **Step 4: UI.** A "Generate a multi-region network" disclosure beside the grid generator with fields for the options (sane defaults equal to the sample's), an estimate line: "{nodes} hosts and routers, {links} links, about {packets} packets — about {m} min on one node", and Replace (with the existing confirm-on-replace).
- [ ] **Step 5: Run** `npm run typecheck && npm test` — PASS.
- [ ] **Step 6: Commit** `feat(web): generate multi-region networks for split runs`

### Task 5: "Large multi-region backbone" sample, tuned on the pool

**Files:**
- Modify: `web/src/lib/network.ts` (`SAMPLES` ~359)
- Test: `web/src/lib/network.test.ts`

**Interfaces:**
- Consumes: `generateRegionsScenario`, `estimateOneNodeSeconds`.
- Produces: sample id `"backbone"`, label `"Large multi-region backbone (split runs)"`.

- [ ] **Step 1: Test:** the sample exists; `needsSplit` is `true`; `checkScenario(sc, "split")` is `[]`; `estimateOneNodeSeconds` between 90 and 200.
- [ ] **Step 2: Add the sample** with `generateRegionsScenario({ regions: 6, accessPerRegion: 4, hostsPerAccess: 6, ..., duration: 300, seed: 2026 })`, flow rate set so offered ≈ 1.8 M.
- [ ] **Step 3: Tune on the pool.** `docker compose -f docker-compose.yml -f docker-compose.web.yml up --build -d`; export the sample with `/usr/bin/node -e "import('./src/lib/network.ts')..."` (see handoff); `POST /api/pdes/plan` with `parts: 3` (expect each node to own two regions and windows ≈ duration / wanDelay); `POST /api/runs` `{"kind":"pdes","coordinator":"node-1","scenario":…,"parts":3,"base_seed":2026,"baseline":true}`; poll status until `complete`. Required: `results_identical: true`, `baseline_wall_seconds` 90–200, `speedup ≥ 2`. Adjust flow rate / regions and repeat if not. Record the final numbers for Task 7.
- [ ] **Step 4: Commit** `feat(web): add a large multi-region sample for split runs`

### Task 6: Live view and drawing at a few hundred routers

**Files:**
- Modify: `web/src/pages/LivePage.tsx` (PDES section ~296-330)
- Modify: `web/src/components/TopologyCanvas.tsx` (labels ~129, ~163), and the partition map component it shares with (`PartitionMap.tsx`) if labels are drawn there
- Test: `web/src/lib/` pure helper test if a helper is extracted (e.g. `labelMode(nodeCount)`)

**Interfaces:**
- Consumes: `PDESStatus.baseline_time` (Task 2).
- Produces: `export function labelMode(nodeCount: number): "all" | "routers" | "none"` in `web/src/lib/network.ts` — `"all"` ≤ 60, `"routers"` ≤ 300, else `"none"`.

- [ ] **Step 1: Test `labelMode`** at 60, 61, 300, 301.
- [ ] **Step 2: Implement `labelMode`** and use it in `TopologyCanvas`: hide host labels in `"routers"`, all node labels in `"none"`; draw hosts at a smaller radius above 60 nodes. Selected/hovered node keeps its label.
- [ ] **Step 3: Baseline progress.** In `LivePage`, when `pdesStatus?.phase === "baseline"`, show under the lock-step tracks a `ProgressBar`-style line: "Checking on {coordinator} alone: {baseline_time} of {duration} s simulated", so a multi-minute baseline is visibly progressing.
- [ ] **Step 4: Run** `npm run typecheck && npm test`; rebuild the gateway (`docker compose … up --build -d gateway`); screenshot the Network page with the backbone sample and a running split run's Live tab at 1440 px and 390 px with headless Chromium (command in the handoff). Look at them: labels readable, no overlap soup, baseline line visible during the baseline phase.
- [ ] **Step 5: Commit** `feat(web): readable big networks and baseline progress on split runs`

### Task 7: Docs and end-to-end record

**Files:**
- Modify: `docs/architecture.md` (§7 GUI, known issue 1 in §12), `docs/2026-11-29-signal-box-ui-handoff.md` (change log, state), `docs/gateway-api.md` (PDES status `baseline_time`)

- [ ] **Step 1:** architecture.md: GUI has split-run limits (`SPLIT_LIMITS`), region generator, backbone sample; known issue 1 ("GUI generator capped at 60 nodes") marked resolved with the date; correct the earlier "2,000" note to point at `validate(partitioned=True)`.
- [ ] **Step 2:** gateway-api.md: document `baseline_time` on PDES status.
- [ ] **Step 3:** handoff: dated change-log entry with the Task 5 numbers (one-node wall time, split wall time, speedup, results identical) and the reaper fix.
- [ ] **Step 4:** Final checks: `cd node && go test ./...`; `cd web && npm run typecheck && npm test`; Python tests in a node container. All PASS.
- [ ] **Step 5: Commit** `docs: record heavy split-run support and its measured speedup`
