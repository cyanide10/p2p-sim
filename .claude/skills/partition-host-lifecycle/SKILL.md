---
name: partition-host-lifecycle
description: TLA+ model of how a node's partition Host (node/internal/pdes/host.go) opens, steps, finishes and idle-reaps partition workers. Use before and after any change to host.go, to the reaper, to idle timeouts, or to how the coordinator calls Open, Step and Finish, to check that the reaper never kills a worker a split run is still using.
---

# Partition host lifecycle

## The promise

The idle reaper closes a partition worker only when the run has really gone quiet: never while `Open`, `Step` or `Finish` runs, and never sooner than the idle timeout after the last call returned.

If this breaks, a split run fails after minutes of simulation work with "partition run is not open", and its node slot may stay taken. A Step longer than 60 s used to break it this way (fixed in `fce85c8`).

## Setup

The check needs Java 11 or newer and TLC v1.7.4. Fetch TLC once into the git-ignored `.tools/` folder, then check its SHA-256 is `936a262061c914694dfd669a543be24573c45d5aa0ff20a8b96b23d01e050e88`:

```bash
mkdir -p .claude/skills/partition-host-lifecycle/.tools
curl -sSL -o .claude/skills/partition-host-lifecycle/.tools/tla2tools.jar \
	https://github.com/tlaplus/tlaplus/releases/download/v1.7.4/tla2tools.jar
sha256sum .claude/skills/partition-host-lifecycle/.tools/tla2tools.jar
```

## Run the check

```bash
.claude/skills/partition-host-lifecycle/scripts/check.sh
```

It runs four configurations and writes each TLC log to `.runs/<config>.log`:

| Config | Checks | Expected |
|---|---|---|
| `main.cfg` | `TypeOK`, `StepSafe`, `OpenSafe`, `NoOrphanWorker` | pass (3,454 states) |
| `mutant-no-recheck.cfg` | `StepSafe` without the `stillIdle` re-check in `reap` | caught |
| `mutant-no-end-refresh.cfg` | `StepSafe` with `setBusy(false)` not refreshing `lastActive` | caught |
| `mutant-no-open-busy.cfg` | `OpenSafe` without `setBusy` around `worker.Open` | caught |

The whole run takes about 3 seconds.

Exit 0 means the promise holds for Step and Finish and both mutants are caught. A mutant that passes means the model can no longer fail, so fix the model before trusting a pass.

Read every violation with the `/statechart` skill. It turns TLC's counterexample into the shortest sequence of steps in plain words. When the main check passes, `/statechart` can also draw the session's states.

## What the model covers

`PartitionHost.tla` models one run on one Host, the coordinator's calls into it, and the reaper. Each action names the Go code it stands for.

| Model action | Code (`node/internal/pdes/host.go`) |
|---|---|
| `OpenCreate`, `OpenLock`, `OpenEnd` | `Host.Open` (session created under `h.mu`; `session.mu` held and `setBusy` set during `worker.Open`) |
| `StepGet`, `FinGet` | `Host.get` (refreshes `lastActive`) |
| `StepLock`, `StepEnd`, `FinLock`, `FinEnd` | `Host.Step`, `Host.Finish`, `Host.setBusy`, `Host.closeSession`, `Host.remove` |
| `Idle` | `Host.idleLocked` |
| `RScan`, `RLock`, `RClose`, `RRemove` | `Host.reap` (scan under `h.mu`, lock, `stillIdle` re-check, close, remove) |
| `Tick` | time passing; any worker call may span many ticks |
| `Instant` | where time cannot pass: between back-to-back Go statements (`Open` creating then locking the session, since `slots.Acquire` never blocks; `get` then `session.mu.Lock`; the reaper's re-check, close and remove) |

The two guards the Step promise rests on are the `stillIdle` re-check and `setBusy(false)` refreshing `lastActive`. The `busy` flag is not needed for it: without `busy` the reaper only waits behind a long Step and then finds the session fresh. A mutant that drops `busy` therefore passes, and is not used.

Bounds: idle timeout `T = 2` ticks, time up to 7 ticks, 2 Steps per run. The reaper runs at any moment rather than on its ticker, which covers every ticker phase.

Not modeled: `Host.Delete`, `Host.Close`, more than one run per Host, slot exhaustion (`ErrBusy`), worker call errors, and the HTTP handler and peer client around Host. The coordinator's window protocol and the "results identical" check are outside this model.

## Findings

None open. The check found one bug, now fixed:

- `OpenSafe` failed. `Open` did not mark the session busy or refresh `lastActive` when `worker.Open` returned, so `lastActive` stayed at the session's creation time. When `worker.Open` took longer than the idle timeout (60 s in `node/cmd/node/main.go`), the next reaper tick closed the worker before the coordinator's first Step, which then failed with "partition run is not open". `/statechart` gave the path: the coordinator opens the partition; opening takes as long as the idle timeout; `Open` returns; the reaper sees the session idle and closes the worker. A Go replay failed 5 of 5 runs. `Open` now wraps `worker.Open` in `setBusy(true)` and `setBusy(false)`, and `TestHostKeepsWorkerAfterOpenLongerThanIdleTimeout` in `node/internal/pdes/host_test.go` guards it.

## When code changes

- **Does a change touch this?** It does if it edits any function in the table above, `idleTimeout`, or the order of `get`, `session.mu.Lock` and `setBusy` in a caller.
- **Real bug or model error?** Run `/statechart` on the trace and check each step against the code table. If every step is possible in the Go code, it is a real bug: report it and do not weaken the invariant. If a step is impossible in the code, the model is wrong: fix the action and point it at the code.
- **Intended change.** Update the matching action, rerun `check.sh`, and add a mutant if the change adds a guard.
- **Sync commit.** The model was last confirmed to describe the code at commit `8732c10` (`host.go` last changed in `c9227cf`). Move this commit forward only after you confirm the model describes `host.go` at the new commit. If `git log 8732c10..HEAD -- node/internal/pdes/host.go` shows commits, the model needs another look.
