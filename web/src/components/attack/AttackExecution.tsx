import { LoaderCircle } from "lucide-react";
import { useEffect, useState, type KeyboardEvent } from "react";
import type { PartitionPlan } from "../../api/types";
import { StateBadge, type BadgeTone } from "../RunBits";
import { NodePicker } from "../Signals";
import type { ExecutionMode, PoolNode, RemoteCampaign } from "./types";
import { runHref } from "../../lib/routes";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Checkbox } from "@/components/ui/checkbox";

const EXECUTION_MODES: Array<{ id: ExecutionMode; label: string; hint: string }> = [
  { id: "worker", label: "One node", hint: "One node computes the campaign. Kept in Runs." },
  { id: "pdes", label: "Split across nodes", hint: "The estate is divided between the nodes that are up and sharing, which advance in lock-step. Kept in Runs." },
  { id: "local", label: "This browser", hint: "Instant, and works without the nodes. Not kept." },
];

interface Props {
  mode: ExecutionMode;
  pool: PoolNode[];
  coordinator: string;
  parts: number;
  baseline: boolean;
  plan: PartitionPlan | null;
  planning: boolean;
  submitting: boolean;
  remote: RemoteCampaign | null;
  effectiveParts: number;
  healthyCount: number;
  maxParts: number;
  onMode: (mode: ExecutionMode) => void;
  onCoordinator: (id: string) => void;
  onParts: (value: number) => void;
  onBaseline: (value: boolean) => void;
  onPreview: () => void;
  onRun: () => void;
}

/** Execution-mode picker and the collapsible placement/remote-job detail. */
export function AttackExecution({
  mode, pool, coordinator, parts, baseline, plan, planning, submitting, remote,
  effectiveParts, healthyCount, maxParts, onMode, onCoordinator, onParts, onBaseline, onPreview, onRun,
}: Props) {
  const report = remote?.report ?? null;
  const state = remote?.status?.state ?? null;
  const remoteActive = Boolean(remote && !report);
  const [detailOpen, setDetailOpen] = useState(true);

  useEffect(() => {
    if (remoteActive) setDetailOpen(false);
  }, [remoteActive]);

  const remoteTone: BadgeTone = state === "failed" ? "bad" : report ? "good" : "warn";
  const moveMode = (event: KeyboardEvent<HTMLButtonElement>, current: ExecutionMode) => {
    const index = EXECUTION_MODES.findIndex((item) => item.id === current);
    const nextIndex = event.key === "ArrowRight" || event.key === "ArrowDown"
      ? (index + 1) % EXECUTION_MODES.length
      : event.key === "ArrowLeft" || event.key === "ArrowUp"
        ? (index - 1 + EXECUTION_MODES.length) % EXECUTION_MODES.length
        : event.key === "Home" ? 0
          : event.key === "End" ? EXECUTION_MODES.length - 1 : -1;
    if (nextIndex < 0) return;
    event.preventDefault();
    const next = EXECUTION_MODES[nextIndex].id;
    event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[nextIndex]?.focus();
    onMode(next);
  };
  const total = report?.plan.windows ?? remote?.status?.windows_total ?? 0;
  const done = report ? total : remote?.status?.windows_done ?? 0;
  const simulated = report ? report.partitioned_wall_seconds : remote?.status?.simulated_time ?? 0;

  return (
    <section className="attack-exec" aria-labelledby="attack-exec-heading">
      <div className="attack-exec-head">
        <h2 id="attack-exec-heading">Where it runs</h2>
        <p>Every choice computes the same campaign from the same seed; only where the work happens changes.</p>
      </div>

      <div className="attack-exec-modes" role="radiogroup" aria-label="Execution mode">
        {EXECUTION_MODES.map((item) => (
          <button key={item.id} type="button" role="radio" aria-checked={mode === item.id}
            tabIndex={mode === item.id ? 0 : -1}
            className={`attack-exec-mode ${mode === item.id ? "is-active" : ""}`}
            onClick={() => onMode(item.id)}
            onKeyDown={(event) => moveMode(event, item.id)}>
            <span><strong>{item.label}</strong><small>{item.hint}</small></span>
          </button>
        ))}
      </div>

      {mode !== "local" && (
        <div className="attack-exec-pool">
          <NodePicker name="attack-coordinator" label={mode === "worker" ? "Computed on" : "Coordinator"} pool={pool} value={coordinator} onChange={onCoordinator} />
          {mode === "pdes" && (
            <label className="number-field number-field--short"><span className="field-label">Parts</span>
              <NativeSelect className="w-full" value={Math.min(parts, maxParts)} onChange={(event) => onParts(Number(event.target.value))}>
                {Array.from({ length: maxParts }, (_, index) => index + 1).map((value) => <NativeSelectOption key={value} value={value}>{value}</NativeSelectOption>)}
              </NativeSelect>
            </label>
          )}
          {mode === "worker" && <span className="attack-exec-note">{healthyCount} healthy {healthyCount === 1 ? "node" : "nodes"} available</span>}
          {mode === "pdes" && (
            <label className="check-row check-row--inline">
              <Checkbox checked={baseline} onCheckedChange={(checked) => onBaseline(checked === true)} />
              <span><strong>Also run on one node</strong></span>
            </label>
          )}
          {mode === "pdes" && (
            <Button type="button" variant="outline" onClick={onPreview} disabled={planning || !coordinator || maxParts < 1}>
              {planning && <LoaderCircle size={14} className="spin" aria-hidden="true" />}Preview the placement
            </Button>
          )}
          <Button type="button" onClick={onRun} disabled={submitting || !coordinator}>
            {submitting && <LoaderCircle size={14} className="spin" aria-hidden="true" />}
            {mode === "worker" ? `Run on ${coordinator || "a node"}` : `Run split ${effectiveParts} ways`}
          </Button>
          {remote && <a className="text-link" href={runHref(remote.runId)}>Open the stored run</a>}
        </div>
      )}

      {(plan || remote) && (
        <details className="attack-exec-detail" open={detailOpen} onToggle={(event) => setDetailOpen(event.currentTarget.open)}>
          <summary>
            <span>On the nodes</span>
            <span className="attack-exec-detail-hint">
              {remote ? (
                <>
                  <StateBadge className="attack-status" tone={remoteTone} label={state === "failed" ? "failed" : report ? "complete" : state ?? "queued"} />
                  {`${done} of ${total || "?"} windows, ${simulated.toFixed(1)} s`}
                </>
              ) : plan ? `${plan.parts} parts · ${plan.windows} windows` : ""}
            </span>
          </summary>

          {plan && (
            <div className="attack-exec-plan">
              <span><strong>{plan.parts}</strong> parts</span>
              <span><strong>{plan.windows}</strong> lock-step windows</span>
              <span><strong>{plan.lookahead.toFixed(1)} s</strong> per window</span>
              <span>Assets per part: {plan.load.join(", ")}</span>
            </div>
          )}

          {remote && (
            <div className={`attack-exec-status ${report ? "is-done" : ""}`} role="status">
              <div className="attack-exec-status-head">
                <StateBadge
                  className="attack-status"
                  tone={remoteTone}
                  label={state === "failed" ? "failed" : report ? "complete" : state ?? "queued"}
                />
                <code>{remote.runId.slice(0, 12)}…</code>
                <span>{effectiveParts === 1 ? "1 worker" : `${effectiveParts} partitions`}</span>
              </div>
              <div className="attack-exec-progress">
                <i><b style={{ width: `${total ? Math.min(100, (done / total) * 100) : 4}%` }} /></i>
                <span>{done} of {total || "?"} windows, {simulated.toFixed(1)} s</span>
              </div>
              <div className="attack-exec-workers">
                {Object.entries(report?.partitions ?? remote.status?.partitions ?? {}).map(([node, timing]) => (
                  <div key={node}>
                    <strong>{node}</strong>
                    <span>{timing.messages} messages, {timing.compute_s.toFixed(2)} s computing, {timing.wait_s.toFixed(2)} s waiting</span>
                  </div>
                ))}
              </div>
              {report && (
                <p className="attack-exec-result">
                  Merged {report.metrics?.samples.length ?? 0} campaign samples.
                  {report.results_identical !== undefined && ` ${report.results_identical ? "Identical to the one-node run." : "Differs from the one-node run."}`}
                  {report.speedup !== undefined && ` ${report.speedup.toFixed(2)}× the speed of one node.`}
                  {report.failed_node && ` Failed on ${report.failed_node}.`}
                </p>
              )}
            </div>
          )}
        </details>
      )}
    </section>
  );
}
