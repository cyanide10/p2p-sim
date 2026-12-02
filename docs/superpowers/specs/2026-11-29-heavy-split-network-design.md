# Heavy network for split runs: design

Date: 2026-11-29. Status: awaiting approval.

## Intent

The user wants **one simulation that is hard for a single node to complete**,
which the system then splits across the pool so it finishes much sooner. Today
nothing in the app is heavy enough: the biggest sample (Three-site WAN, 33
hosts and routers, about 113,000 packets) takes about 6 s on one node, and
split three ways it runs only 1.57× faster.

Success: from the GUI, a user picks a large sample (or generates one), starts a
split run on 3 nodes, and the report shows the one-node run taking minutes,
the split run taking a fraction of that, and **identical results**.

## Findings that shape the design

- **The engine already allows big split runs.** `sim/netsim.py` validates
  partitioned scenarios against 2,000 hosts and routers, 6,000 links, 400 flows,
  200 events and 2,000,000 offered packets (`validate(partitioned=True)`,
  lines 141 and 252). Normal runs keep 60 / 120 / 40 / 60 / 150,000.
- **The GUI enforces only the small limits.** `web/src/lib/network.ts`
  `LIMITS` (60 nodes, 150,000 packets) gates every action, split included, and
  the grid generator.
- **The one-node baseline cannot run past 60 s.** (Corrected 2026-11-29
  while planning; the first draft blamed the 30 s request timeout, but the
  baseline steps the coordinator's own worker under the run's 1 h context.)
  `runBaseline` (`node/internal/pdes/coordinator.go:616`) steps the whole
  simulation in one call. The worker reaper (`node/internal/pdes/host.go:203`)
  closes any session whose `lastActive` is 60 s old, and `lastActive` is only
  refreshed after a step returns, so a step over 60 s has its worker closed as
  soon as it finishes and the run fails. The fix is in the reaper (skip busy
  sessions); slicing the baseline is kept for progress reporting.
- **Throughput measured on 2026-11-29** inside a node container: about 18,000
  packets/s (113k packets, 4 to 5 hops, 6.3 s, 44 MB peak RSS). So 2 million
  packets is roughly 2 to 3 minutes on one node, well within 768 MB.
- **Splitting pays off with plenty of packets per sync window** (under ~20 per
  window is slower, over ~40 faster; `lib/pdes.ts` `splitOutlook`). Windows are
  set by the delay of links that cross between parts, so regions should be
  joined by slow long-haul links.

## Goals

1. A split run of a network that takes **about 2 to 3 minutes on one node**
   completes on the 3-node Docker pool, with the baseline, and reports
   identical results and a clear speedup (target ≥ 2× on 3 nodes).
2. The GUI lets you build and run such a network: split-run limits apply when
   you split; a generator builds multi-region networks; a ready-made sample.
3. The split-run report and live view stay readable at a few hundred routers.

## Non-goals

- Raising the engine's limits (2,000 / 2,000,000 are enough).
- Making Watch live or Replicate work on big networks; they keep today's caps.
- New simulation features (protocols, TCP, etc.).

## Anti-goals

- Split and one-node results that differ. The "merge reproduces serial" check
  must stay exact.
- Faking difficulty (artificial sleeps, a staged failure). The one-node run
  must be slow because of real work.

## Approaches considered

- **A. New sample within today's caps.** Cheap, but one node still finishes in
  seconds; does not meet the intent.
- **B. Split-only limits in the GUI, a multi-region generator, a large sample,
  and a baseline that can run for minutes. (Chosen by the user.)**
- **C. B plus a network one node cannot finish at all.** Needs a staged
  failure; B makes the point honestly.

## Design

### 1. Baseline that can run for minutes (node, Go)

First, the reaper must skip a session that is busy in a step. Then `runBaseline` steps the single-partition worker in **slices of simulated time**
instead of one request to the end, so no request approaches the 30 s timeout.
Each slice is an ordinary step request (`StepRequest{Until: t}`), the same
operation split runs already use per window. Slice sizing is the builder's
call; a simple rule is enough, for example: slice count from offered packets
(about 50,000 packets per slice), or adaptive (halve the slice if the last one
took over ~10 s). Keep `PDEStepTimeout` / `RequestTimeout` unchanged.

Must hold: chunked baseline metrics are **byte-identical** to the one-request
baseline (add a test on a small scenario comparing both), and the worker's
60 s idle timeout is never hit between slices. The run status should keep
saying phase `baseline`; showing baseline progress (simulated time reached)
in the status is desirable if cheap.

Checked on 2026-11-29: `SimTimeout` (25 s) applies only to batch subprocesses
(`node/cmd/node/main.go:96`), not partition workers. The worker reaper
(`node/internal/pdes/host.go:203`) drops a session idle for 60 s measured from
`lastActive`; short slices keep every gap well under that, but the builder
should confirm `lastActive` is refreshed per step and that a reaper tick
during a long step cannot kill it. `PhaseTimeout` is 1 h, which bounds the
whole run and is ample.

### 2. Split-run limits in the GUI (`web/src/lib/network.ts`)

Add `SPLIT_LIMITS` mirroring the engine's partitioned limits (2,000 nodes,
6,000 links, 400 flows, 200 events, 2,000,000 packets). `checkScenario` gains
a mode, or returns which actions a scenario allows:

- within `LIMITS`: all actions as today;
- within `SPLIT_LIMITS` only: Split is enabled; Watch live and Replicate are
  disabled with a plain reason ("Too big to run on one node at once; use
  Split.").
- beyond `SPLIT_LIMITS`: errors as today, quoting the split limits.

Keep the two limit sets in one place and add a test that they match the Python
constants (or a comment pointing at both, if a cross-language test is awkward).

### 3. Multi-region generator

A new generator next to `generateGridScenario`: **N regions** (2 to 12), each a
campus like the Three-site WAN sites (two core routers, access routers, hosts),
joined by long-haul links (default 100 ms, so sync windows are ~0.1 s). Inputs:
regions, access routers per region, hosts per access router, traffic level
(packets/s per flow), share of traffic that crosses regions (default ~10 %),
duration. Deterministic for the same inputs. Validates against
`SPLIT_LIMITS`. Exposed in the Network page where the grid generator is, with
an estimate line: nodes, links, offered packets, and "about X min on one
node" from the measured ~18,000 packets/s.

### 4. Ready-made sample: "Large multi-region backbone"

Built by the generator: about **6 regions, ~240 hosts and routers, ~1.8 million
offered packets, 300 s**, sized so one node takes about 2 to 3 minutes and the
planner gives each of 3 nodes two regions. Exact numbers are tuned by running
it on the Docker pool; target ≥ 2× speedup and identical results. Added to
`SAMPLES` with a label that says it is for split runs.

### 5. Readability at a few hundred routers

The topology canvas, partition map and live split view must stay legible at
~240 nodes: hide host labels (or all labels) above a node-count threshold,
draw hosts smaller, and let region colour carry the structure. Editing such a
network by hand is not a goal; viewing and running it is. Check at 1440 px and
390 px.

### 6. Docs

Update `docs/architecture.md` (split-run limits, the GUI-limit note in "known
issues" is resolved), `docs/2026-11-29-signal-box-ui-handoff.md` (change log),
and `docs/assumptions.md` if the baseline change touches a stated assumption.

## Verification

- Go tests for chunked baseline (identical results, no timeout).
- Vitest for `SPLIT_LIMITS` gating and the generator (determinism, sizes).
- Python tests unchanged, plus one that a generated large scenario validates
  with `partitioned=True`.
- On the Docker pool: the large sample split on 3 nodes with baseline;
  record one-node wall time, split wall time, speedup and "results identical"
  in the handoff.

## Left to the builder

Slice sizing rule; exact generator layout and defaults; label-hiding
threshold; whether baseline progress shows in the UI.
