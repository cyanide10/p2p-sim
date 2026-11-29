import { CircleHelp } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import type { PartitionTiming, RunState, TaskCounts, TaskDetail } from "../api/types";
import { Lamp, type LampTone } from "./Signals";

const stateLabels: Record<RunState, string> = {
  running: "Running",
  complete: "Finished",
  failed: "Failed",
  coordinator_lost: "Lost contact",
  unknown: "Unknown",
};

const stateTone: Record<RunState, LampTone> = {
  running: "active",
  complete: "clear",
  failed: "danger",
  coordinator_lost: "danger",
  unknown: "off",
};

export type BadgeTone = "active" | "good" | "warn" | "bad" | "neutral";

const badgeLamp: Record<BadgeTone, LampTone> = {
  active: "active",
  good: "clear",
  warn: "caution",
  bad: "danger",
  neutral: "off",
};

/**
 * A lamp and a word. Pass a RunState for run semantics, or a label plus tone
 * for page-local states (live streams, the player, remote campaigns).
 */
export function StateBadge({ state, label, tone = "neutral", busy, className }: {
  state?: RunState;
  label?: string;
  tone?: BadgeTone;
  busy?: boolean;
  className?: string;
}) {
  const lamp = state ? stateTone[state] : badgeLamp[tone];
  return (
    <span className={`state-badge state-badge--${lamp}${className ? ` ${className}` : ""}`}>
      <Lamp tone={lamp} pulse={state === "running" || busy} hollow={state === "coordinator_lost"} />
      {label ?? (state ? stateLabels[state] : "")}
    </span>
  );
}

/**
 * A plain progress rule with the count beside it. Batches pass task `counts`
 * (complete, in-flight and failed segments); window-based runs pass `done`.
 */
export function ProgressBar({ counts, total, label, done: doneCount, detail, percentageDigits = 0 }: {
  counts?: TaskCounts;
  total: number;
  label: string;
  done?: number;
  detail?: ReactNode;
  percentageDigits?: number;
}) {
  const complete = doneCount ?? counts?.complete ?? 0;
  const pct = (value: number) => (total > 0 ? Math.min(100, (value / total) * 100) : 0);
  const done = pct(complete);
  return (
    <div className="progress-block">
      <div className="progress-head">
        <span>{label}</span>
        <span className="progress-count">
          <strong>{complete.toLocaleString(undefined, { maximumFractionDigits: 2 })}</strong> of {total.toLocaleString(undefined, { maximumFractionDigits: 2 })}
          <span className="progress-pct">{done.toFixed(percentageDigits)}%</span>
          {detail !== undefined && <span className="progress-detail">{detail}</span>}
        </span>
      </div>
      <div className="progress-track" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={total} aria-valuenow={complete}>
        <span className="progress-complete" style={{ width: `${done}%` }} />
        {counts && <>
          <span className="progress-assigned" style={{ width: `${pct(counts.assigned)}%` }} />
          <span className="progress-failed" style={{ width: `${pct(counts.failed)}%` }} />
        </>}
      </div>
    </div>
  );
}

const MAX_CELLS = 200;

/**
 * Every replication as one cell, filled as results come back: finished,
 * failed, in flight on a node, or still waiting. Large batches fold several
 * replications into each cell, and the caption says how many.
 */
export function ReplicationTrack({ counts, total }: { counts: TaskCounts; total: number }) {
  const per = Math.max(1, Math.ceil(total / MAX_CELLS));
  const cells = Math.max(1, Math.ceil(total / per));
  const scale = (value: number) => Math.round(value / per);
  const complete = scale(counts.complete);
  const failed = scale(counts.failed);
  const assigned = scale(counts.assigned);
  const states = Array.from({ length: cells }, (_, index) =>
    index < complete ? "complete" : index < complete + failed ? "failed" : index < complete + failed + assigned ? "assigned" : "pending");
  return (
    <div className="replication-track">
      <div className="replication-cells" role="img"
        aria-label={`${counts.complete} of ${total} replications finished, ${counts.assigned} in flight, ${counts.failed} failed`}>
        {states.map((state, index) => <span key={index} className={`rep-cell rep-cell--${state}`} />)}
      </div>
      <ul className="replication-legend">
        <li><i className="rep-cell rep-cell--complete" />Finished <strong>{counts.complete.toLocaleString()}</strong></li>
        <li><i className="rep-cell rep-cell--assigned" />On a node now <strong>{counts.assigned.toLocaleString()}</strong></li>
        <li><i className="rep-cell rep-cell--pending" />Waiting <strong>{counts.pending.toLocaleString()}</strong></li>
        <li className={counts.failed ? "is-bad" : ""}><i className="rep-cell rep-cell--failed" />Failed <strong>{counts.failed.toLocaleString()}</strong></li>
        <li className={counts.failed_attempts ? "is-warn" : ""}>Retried elsewhere <strong>{counts.failed_attempts.toLocaleString()}</strong></li>
        {per > 1 && <li className="replication-scale">Each cell is {per} replications</li>}
      </ul>
    </div>
  );
}

const MAX_BLOCKS = 48;

/**
 * Conservative synchronization, drawn as block signalling: one track per
 * node, the simulated time cut into windows, and a barrier that no node may
 * pass until every node has finished the current window. All tracks always
 * stand at the same block; what differs is how long each node waited there.
 */
export function LockstepTracks({ participants, partitions, done, total, simulated, duration, running }: {
  /** participants[i] simulates partition i. Falls back to the timing keys. */
  participants?: string[];
  partitions: Record<string, PartitionTiming>;
  done: number;
  total: number;
  simulated: number;
  duration: number;
  running: boolean;
}) {
  const names = participants?.length ? participants : Object.keys(partitions);
  const blocks = Math.max(1, Math.min(MAX_BLOCKS, total || MAX_BLOCKS));
  const cleared = total > 0 ? Math.min(blocks, Math.floor((done / total) * blocks)) : 0;
  const finished = total > 0 && done >= total;
  // The barrier stands at the far end of the block being worked on: no node passes it yet.
  const barrier = finished ? 1 : Math.min(1, (cleared + (running ? 1 : 0)) / blocks);
  return (
    <figure className="board lockstep">
      <div className="lockstep-head">
        <span>Simulated time</span>
        <strong>{simulated.toFixed(simulated < 10 ? 2 : 1)} of {duration} s</strong>
        <span>Window <strong>{done.toLocaleString()}</strong> of {total ? total.toLocaleString() : "?"}</span>
      </div>
      <div className="lockstep-rails" style={{ "--blocks": blocks } as CSSProperties}>
        {names.length === 0 && <p className="lockstep-empty">The nodes appear here once the coordinator has opened the partitions.</p>}
        {names.map((name, index) => {
          const timing = partitions[name];
          const spent = (timing?.compute_s ?? 0) + (timing?.wait_s ?? 0);
          const waitShare = spent > 0 ? (timing!.wait_s / spent) * 100 : 0;
          return (
            <div className="lockstep-rail" key={`${name}-${index}`}>
              <span className="lockstep-name">
                <i className={`partition-swatch partition-${index % 6}`} aria-hidden="true" />
                <strong>{name}</strong>
                <small>part {index + 1}</small>
              </span>
              <span className="lockstep-blocks" aria-hidden="true">
                {Array.from({ length: blocks }, (_, block) => (
                  <i key={block} className={block < cleared ? "is-cleared" : block === cleared && running && !finished ? "is-occupied" : ""} />
                ))}
              </span>
              <span className="lockstep-wait" title="Share of this node's time spent waiting at the barrier for slower nodes">
                {timing ? <>waited <strong>{waitShare.toFixed(0)}%</strong></> : "opening"}
              </span>
            </div>
          );
        })}
        {names.length > 0 && <span className="lockstep-barrier" style={{ "--at": barrier } as CSSProperties} aria-hidden="true" />}
      </div>
      <figcaption>
        Each window is a block. No node may start the next block until every node has finished this one,
        so the tracks advance together; packets that cross between nodes are handed over at the barrier.
      </figcaption>
    </figure>
  );
}

const MAX_GRID_CELLS = 2000;

/** Per-task detail, where the API supplies it (the mock does; real nodes do not yet). */
export function TaskGrid({
  tasks,
  enabled,
  peers,
  mock,
}: {
  tasks: TaskDetail[] | undefined;
  enabled: boolean;
  peers: string[];
  mock: boolean;
}) {
  if (!enabled) return null;
  if (!tasks) {
    return (
      <div className="grid-placeholder">
        <CircleHelp size={18} />
        <div>
          <strong>Per-replication detail needs node support</strong>
          <span>Nodes report counts only, so which node ran which replication is not available yet.</span>
        </div>
      </div>
    );
  }
  if (tasks.length > MAX_GRID_CELLS) {
    return <div className="grid-placeholder"><CircleHelp size={18} /><div><strong>Too many replications to draw</strong><span>The task grid is drawn for batches of up to {MAX_GRID_CELLS.toLocaleString()} replications.</span></div></div>;
  }
  const peerIndex = new Map(peers.map((peer, index) => [peer, index]));
  const retried = tasks.filter((task) => task.attempts > 1).length;
  return (
    <div className="task-grid-wrap">
      <ul className="task-legend" aria-label="Task grid legend">
        {peers.map((peer, index) => <li key={peer}><i className={`peer-swatch peer-${index % 6}`} />{peer}</li>)}
        <li><i className="peer-swatch swatch-assigned" />In flight</li>
        <li><i className="peer-swatch swatch-pending" />Waiting</li>
        <li><i className="peer-swatch swatch-failed" />Failed</li>
        <li><i className="peer-swatch swatch-retried" />Retried{retried > 0 ? ` (${retried})` : ""}</li>
      </ul>
      <div className="task-grid" role="img" aria-label={`${tasks.filter((task) => task.state === "complete").length} of ${tasks.length} replications complete`}>
        {tasks.map((task) => {
          const peerClass = task.peer_id !== undefined && peerIndex.has(task.peer_id) ? `peer-${peerIndex.get(task.peer_id)! % 6}` : "";
          const title = `${task.task_id}: ${task.state}${task.peer_id ? ` on ${task.peer_id}` : ""}${task.attempts > 1 ? `, ${task.attempts} attempts` : ""}`;
          return <span key={task.task_id} title={title} className={`task-cell task-${task.state} ${task.state === "complete" ? peerClass : ""} ${task.attempts > 1 ? "task-retried" : ""}`} />;
        })}
      </div>
      {mock && <p className="grid-note">Per-task detail comes from the mock API. Real nodes do not supply it yet.</p>}
    </div>
  );
}
