---------------------------- MODULE PartitionHost ----------------------------
(* One partition run on one node's Host (node/internal/pdes/host.go), raced  *)
(* by the idle reaper. Time is a counter that Tick advances; every worker    *)
(* call (Open, Step, Finish) may span any number of ticks.                   *)
EXTENDS Integers

CONSTANTS
    T,          \* idle timeout in ticks (NewHost idleTimeout, 60 s in main.go)
    MaxTime,    \* bound on Tick
    MaxSteps,   \* Step calls the client makes before Finish
    BusyGuard,  \* TRUE: idleLocked skips busy sessions (host.go idleLocked)
    Recheck,    \* TRUE: reap re-checks idleness after locking (host.go stillIdle)
    EndRefresh, \* TRUE: setBusy(false) refreshes lastActive when a call returns
    OpenBusy    \* TRUE: Open wraps worker.Open in setBusy(true) / setBusy(false)

VARIABLES
    now,        \* current time
    cpc,        \* client position: where the coordinator's calls into Host are
    rpc,        \* reaper position inside one tick of Host.reap
    smu,        \* hostSession.mu holder: "free", "client" or "reaper"
    inMap,      \* h.sessions[run] == session
    worker,     \* session.worker: "none", "live" or "closed"
    slot,       \* session.release: "none", "held" or "freed"
    lastActive, \* session.lastActive
    busy,       \* session.busy
    steps,      \* Step calls that returned
    opEnd,      \* time the client's last Open or Step returned
    lastOp,     \* "none", "open" or "step": which call opEnd belongs to
    reaped,     \* the reaper closed this session
    reapCpc,    \* cpc at the moment the reaper closed it
    reapGap,    \* now - opEnd at that moment
    reapLastOp  \* lastOp at that moment

vars == <<now, cpc, rpc, smu, inMap, worker, slot, lastActive, busy, steps,
          opEnd, lastOp, reaped, reapCpc, reapGap, reapLastOp>>

ClientStates == {"start", "open_lock", "opening", "ready", "step_lock",
                 "stepping", "fin_lock", "finishing", "done", "failed"}

\* host.go idleLocked.
Idle(t) == (~BusyGuard \/ ~busy) /\ t - lastActive >= T

Init ==
    /\ now = 0
    /\ cpc = "start"
    /\ rpc = "scan"
    /\ smu = "free"
    /\ inMap = FALSE
    /\ worker = "none"
    /\ slot = "none"
    /\ lastActive = 0
    /\ busy = FALSE
    /\ steps = 0
    /\ opEnd = 0
    /\ lastOp = "none"
    /\ reaped = FALSE
    /\ reapCpc = "start"
    /\ reapGap = 0
    /\ reapLastOp = "none"

(* Back-to-back Go statements take microseconds, so time cannot pass inside   *)
(* them: between Open creating the session and locking it (slots.Acquire never *)
(* blocks), between get and session.mu.Lock, and between the reaper's re-check *)
(* and remove. Time passes during worker calls, between calls, and while the   *)
(* reaper waits for a session.mu that a long call holds.                       *)
Instant == cpc \in {"open_lock", "step_lock", "fin_lock"} \/ rpc \in {"recheck", "remove"}

Tick == now < MaxTime /\ ~Instant /\ now' = now + 1
        /\ UNCHANGED <<cpc, rpc, smu, inMap, worker, slot, lastActive, busy, steps,
                       opEnd, lastOp, reaped, reapCpc, reapGap, reapLastOp>>

Fail == cpc' = "failed" /\ UNCHANGED <<now, rpc, smu, inMap, worker, slot, lastActive, busy,
                                        steps, opEnd, lastOp, reaped, reapCpc, reapGap, reapLastOp>>

\* Open: create the session under h.mu with lastActive = now. Acquire the slot.
OpenCreate ==
    /\ cpc = "start"
    /\ inMap' = TRUE /\ lastActive' = now /\ cpc' = "open_lock"
    /\ UNCHANGED <<now, rpc, smu, worker, slot, busy, steps, opEnd, lastOp,
                   reaped, reapCpc, reapGap, reapLastOp>>

\* Open: session.mu.Lock; session.worker, session.release = worker, release;
\* setBusy(true).
OpenLock ==
    /\ cpc = "open_lock" /\ smu = "free"
    /\ smu' = "client" /\ worker' = "live" /\ slot' = "held" /\ cpc' = "opening"
    /\ busy' = OpenBusy /\ lastActive' = (IF OpenBusy THEN now ELSE lastActive)
    /\ UNCHANGED <<now, rpc, inMap, steps, opEnd, lastOp,
                   reaped, reapCpc, reapGap, reapLastOp>>

\* Open: worker.Open returns; setBusy(false); session.mu.Unlock.
OpenEnd ==
    /\ cpc = "opening"
    /\ smu' = "free" /\ opEnd' = now /\ lastOp' = "open" /\ cpc' = "ready"
    /\ busy' = FALSE /\ lastActive' = (IF OpenBusy THEN now ELSE lastActive)
    /\ UNCHANGED <<now, rpc, inMap, worker, slot, steps,
                   reaped, reapCpc, reapGap, reapLastOp>>

\* Step and Finish start with h.get: under h.mu, fail if the run is gone,
\* else refresh lastActive.
Get(next) ==
    IF inMap
    THEN /\ lastActive' = now /\ cpc' = next
         /\ UNCHANGED <<now, rpc, smu, inMap, worker, slot, busy, steps, opEnd, lastOp,
                        reaped, reapCpc, reapGap, reapLastOp>>
    ELSE Fail

StepGet == cpc = "ready" /\ steps < MaxSteps /\ Get("step_lock")
FinGet  == cpc = "ready" /\ Get("fin_lock")

\* session.mu.Lock; a nil worker is an error; else setBusy(true).
LockAndBusy(here, next) ==
    /\ cpc = here /\ smu = "free"
    /\ IF worker = "live"
       THEN /\ smu' = "client" /\ busy' = TRUE /\ lastActive' = now /\ cpc' = next
            /\ UNCHANGED <<now, rpc, inMap, worker, slot, steps, opEnd, lastOp,
                           reaped, reapCpc, reapGap, reapLastOp>>
       ELSE Fail

StepLock == LockAndBusy("step_lock", "stepping")
FinLock  == LockAndBusy("fin_lock", "finishing")

\* worker.Step returns; setBusy(false); session.mu.Unlock.
StepEnd ==
    /\ cpc = "stepping"
    /\ busy' = FALSE /\ lastActive' = (IF EndRefresh THEN now ELSE lastActive) /\ smu' = "free"
    /\ steps' = steps + 1 /\ opEnd' = now /\ lastOp' = "step" /\ cpc' = "ready"
    /\ UNCHANGED <<now, rpc, inMap, worker, slot, reaped, reapCpc, reapGap, reapLastOp>>

\* worker.Finish returns; setBusy(false); closeSession; remove.
FinEnd ==
    /\ cpc = "finishing"
    /\ busy' = FALSE /\ worker' = "closed" /\ slot' = "freed" /\ inMap' = FALSE
    /\ smu' = "free" /\ cpc' = "done"
    /\ UNCHANGED <<now, rpc, lastActive, steps, opEnd, lastOp,
                   reaped, reapCpc, reapGap, reapLastOp>>

\* reap: under h.mu, collect the session if it is in the map and idle.
RScan ==
    /\ rpc = "scan" /\ inMap /\ Idle(now)
    /\ rpc' = "lock"
    /\ UNCHANGED <<now, cpc, smu, inMap, worker, slot, lastActive, busy, steps,
                   opEnd, lastOp, reaped, reapCpc, reapGap, reapLastOp>>

RLock ==
    /\ rpc = "lock" /\ smu = "free"
    /\ smu' = "reaper" /\ rpc' = "recheck"
    /\ UNCHANGED <<now, cpc, inMap, worker, slot, lastActive, busy, steps,
                   opEnd, lastOp, reaped, reapCpc, reapGap, reapLastOp>>

\* stillIdle, then closeSession and session.mu.Unlock.
RClose ==
    /\ rpc = "recheck"
    /\ IF ~Recheck \/ (inMap /\ Idle(now))
       THEN /\ worker' = IF worker = "live" THEN "closed" ELSE worker
            /\ slot' = IF slot = "held" THEN "freed" ELSE slot
            /\ reaped' = TRUE /\ reapCpc' = cpc /\ reapGap' = now - opEnd /\ reapLastOp' = lastOp
            /\ rpc' = "remove"
       ELSE /\ rpc' = "scan"
            /\ UNCHANGED <<worker, slot, reaped, reapCpc, reapGap, reapLastOp>>
    /\ smu' = "free"
    /\ UNCHANGED <<now, cpc, inMap, lastActive, busy, steps, opEnd, lastOp>>

\* h.remove(entry.run, entry.session), a separate h.mu section.
RRemove ==
    /\ rpc = "remove"
    /\ inMap' = FALSE /\ rpc' = "scan"
    /\ UNCHANGED <<now, cpc, smu, worker, slot, lastActive, busy, steps,
                   opEnd, lastOp, reaped, reapCpc, reapGap, reapLastOp>>

Next ==
    \/ Tick
    \/ OpenCreate \/ OpenLock \/ OpenEnd
    \/ StepGet \/ StepLock \/ StepEnd
    \/ FinGet \/ FinLock \/ FinEnd
    \/ RScan \/ RLock \/ RClose \/ RRemove

Spec == Init /\ [][Next]_vars

TypeOK ==
    /\ cpc \in ClientStates
    /\ rpc \in {"scan", "lock", "recheck", "remove"}
    /\ smu \in {"free", "client", "reaper"}
    /\ worker \in {"none", "live", "closed"}
    /\ slot \in {"none", "held", "freed"}

(* The reaper never closes a worker while a Step or Finish is under way, and  *)
(* never sooner than T after the last Step returned.                          *)
StepSafe ==
    reaped => /\ reapCpc \notin {"step_lock", "stepping", "fin_lock", "finishing"}
              /\ (reapLastOp = "step" => reapGap >= T)

(* The same promise for Open: no close while Open runs, or sooner than T     *)
(* after it returned.                                                         *)
OpenSafe ==
    reaped => /\ reapCpc \notin {"open_lock", "opening"}
              /\ (reapLastOp = "open" => reapGap >= T)

(* A running worker is always reachable through h.sessions, so the reaper,   *)
(* Finish, Delete or Host.Close can stop it and free its slot.               *)
NoOrphanWorker == worker = "live" => inMap
=============================================================================
