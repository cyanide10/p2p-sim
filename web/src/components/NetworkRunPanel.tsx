import { LoaderCircle } from "lucide-react";
import type { ReactNode } from "react";
import { NodePicker } from "./Signals";
import type { GridOptions, RegionOptions } from "../lib/network";
import { RegionGenerator } from "./RegionGenerator";
import { splitOutlook } from "../lib/pdes";

interface Props {
  /** Which mode is active: watch one copy, replicate across nodes, or split across nodes. */
  mode: "watch" | "replicate" | "split";
  onMode: (mode: "watch" | "replicate" | "split") => void;
  /** The network fits only a split run: the other modes are disabled. */
  splitOnly: boolean;
  copies: number;
  onCopies: (value: number) => void;
  seed: number;
  onSeed: (value: number) => void;
  node: string;
  onNode: (value: string) => void;
  pool: Array<{ id: string; healthy: boolean }>;
  parts: number;
  onParts: (value: number) => void;
  baseline: boolean;
  onBaseline: (value: boolean) => void;
  coordinator: string;
  onCoordinator: (value: string) => void;
  maxParts: number;
  healthyCount: number;
  partitionPlan: import("../api/types").PartitionPlan | null;
  planning: boolean;
  submitting: boolean;
  hasErrors: boolean;
  offeredPackets: number;
  /** A message raised by this panel's actions, shown beside them. */
  notice?: ReactNode;
  onStartWatch: () => void;
  onRunReplicate: () => void;
  onPreviewSplit: () => void;
  onRunSplit: () => void;
  onGenerate: () => void;
  grid: Omit<GridOptions, "seed">;
  regions: Omit<RegionOptions, "seed">;
  onRegions: (value: Omit<RegionOptions, "seed">) => void;
  onGenerateRegions: () => void;
  onGrid: (value: Omit<GridOptions, "seed">) => void;
  advancedOpen: boolean;
  onAdvancedOpen: (open: boolean) => void;
  viewLocked: boolean;
  scenarioDuration: number;
}

const MODES: Array<{ id: "watch" | "replicate" | "split"; label: string; hint: string }> = [
  { id: "watch", label: "Watch live", hint: "One node simulates one copy in real time and streams every packet here. Not stored." },
  { id: "replicate", label: "Average many copies", hint: "Independent copies, each with its own seed, spread over every node and combined with 95% ranges." },
  { id: "split", label: "Split one copy", hint: "Each node simulates one region of the same copy, in lock-step. The result must equal one node's exactly." },
];

export function NetworkRunPanel({
  mode, onMode, splitOnly, copies, onCopies, seed, onSeed, node, onNode, pool,
  parts, onParts, baseline, onBaseline, coordinator, onCoordinator, maxParts, healthyCount,
  partitionPlan, planning, submitting, hasErrors, offeredPackets, notice,
  onStartWatch, onRunReplicate, onPreviewSplit, onRunSplit, onGenerate, grid, onGrid, regions, onRegions, onGenerateRegions,
  advancedOpen, onAdvancedOpen, viewLocked, scenarioDuration,
}: Props) {
  const outlook = partitionPlan ? splitOutlook(offeredPackets, partitionPlan.windows) : null;
  const updateGrid = (patch: Partial<Omit<GridOptions, "seed">>) => onGrid({ ...grid, ...patch });
  const active = MODES.find((item) => item.id === mode)!;

  return (
    <section className="run-panel" id="net-run-panel" aria-label="Run the network">
      <div className="run-panel-modes" role="tablist" aria-label="How to run it">
        {MODES.map((item) => (
          <button key={item.id} type="button" role="tab" aria-selected={mode === item.id}
            className={mode === item.id ? "is-active" : ""}
            onClick={() => !viewLocked && onMode(item.id)} disabled={(viewLocked || splitOnly) && mode !== item.id}>
            {item.label}
          </button>
        ))}
      </div>

      <div className="run-panel-body" role="tabpanel">
        <p className="run-panel-hint">{active.hint}</p>
        {splitOnly && <p className="run-panel-hint">This network is too big to run on one node at once. Split it across the pool.</p>}
        <div className="run-panel-controls">
          {mode === "watch"
            ? <NodePicker name="net-live-node" label="Simulated on" pool={pool} value={node} onChange={onNode} disabled={viewLocked} />
            : <NodePicker name="net-coordinator" label="Coordinator" pool={pool} value={coordinator} onChange={onCoordinator} disabled={viewLocked} />}
          <label className="number-field number-field--short"><span className="field-label">Seed</span>
            <input type="number" value={seed} onChange={(e) => onSeed(Number(e.target.value))} disabled={viewLocked} min={0} step="1" /></label>
          {mode === "replicate" && <label className="number-field number-field--short"><span className="field-label">Copies</span>
            <input type="number" value={copies} onChange={(e) => onCopies(Math.max(1, Math.round(Number(e.target.value) || 1)))} min={2} step="1" disabled={viewLocked} /></label>}
          {mode === "split" && <label className="number-field number-field--short"><span className="field-label">Regions</span>
            <select value={parts} onChange={(e) => onParts(Number(e.target.value))} disabled={viewLocked || planning}>
              {Array.from({ length: Math.max(1, maxParts) }, (_, i) => i + 1).map((v) => <option key={v} value={v}>{v}</option>)}
            </select></label>}
          <div className="run-panel-go">
            {mode === "watch" && (
              <button type="button" className="button button--primary" onClick={onStartWatch} disabled={viewLocked || hasErrors || !node}>Watch it live</button>
            )}
            {mode === "replicate" && (
              <button type="button" className="button button--primary" onClick={onRunReplicate} disabled={viewLocked || submitting || hasErrors || !coordinator}>
                {submitting && <LoaderCircle size={15} className="spin" aria-hidden="true" />}
                {submitting ? "Starting…" : `Run ${copies} copies`}
              </button>
            )}
            {mode === "split" && (
              <>
                <button type="button" className="button button--quiet" onClick={onPreviewSplit} disabled={viewLocked || planning || hasErrors || !coordinator || maxParts < 1 || parts > maxParts}>
                  {planning && <LoaderCircle size={15} className="spin" aria-hidden="true" />}Preview the split
                </button>
                <button type="button" className="button button--primary" onClick={onRunSplit} disabled={viewLocked || !partitionPlan || submitting || hasErrors || !coordinator}
                  title={partitionPlan ? undefined : "Preview the split first"}>
                  {submitting && <LoaderCircle size={15} className="spin" aria-hidden="true" />}
                  {submitting ? "Starting…" : "Run the split"}
                </button>
              </>
            )}
          </div>
        </div>
        {mode === "split" && (
          <label className="check-row">
            <input type="checkbox" checked={baseline} onChange={(e) => onBaseline(e.target.checked)} disabled={viewLocked} />
            <span><strong>Also run it on one node</strong><small>Checks the merged result is identical, and measures the speedup.</small></span>
          </label>
        )}
        <p className="run-panel-facts">{scenarioDuration} s of simulated time, {healthyCount} healthy {healthyCount === 1 ? "node" : "nodes"}, about {Math.round(offeredPackets).toLocaleString()} packets offered</p>
      </div>

      {notice && <div className="run-panel-notice" aria-live="polite">{notice}</div>}

      {partitionPlan && mode === "split" && (
        <div className="split-forecast" role="status">
          <dl className="split-forecast-facts">
            <div><dt>Lock-step windows</dt><dd>{partitionPlan.windows.toLocaleString()}</dd></div>
            <div><dt>Window length</dt><dd>{(partitionPlan.lookahead * 1000).toPrecision(3)} ms</dd></div>
            <div><dt>Links between nodes</dt><dd>{partitionPlan.cut_links.length ? partitionPlan.cut_links.join(", ") : "none"}</dd></div>
            <div><dt>Routers per node</dt><dd>{partitionPlan.load.join(", ")}</dd></div>
          </dl>
          {outlook && <p className={`split-outlook split-outlook--${outlook.kind}`}>
            {outlook.kind === "slower" && <>Likely slower than one node. Each window holds only about {outlook.perWindow.toFixed(1)} packets, so the nodes will spend most of their time waiting for each other. Try fewer regions, or a network joined by slower links.</>}
            {outlook.kind === "even" && <>Likely about as fast as one node: about {outlook.perWindow.toFixed(0)} packets per window.</>}
            {outlook.kind === "faster" && <>Likely faster than one node: about {outlook.perWindow.toFixed(0)} packets per window is enough work to outweigh the waiting.</>}
          </p>}
          <p className="split-forecast-note">The outlines on the canvas show which node simulates which region; dashed links carry packets between nodes.</p>
        </div>
      )}

      <details className="disclosure-block" open={advancedOpen}>
        <summary onClick={(event) => { event.preventDefault(); onAdvancedOpen(!advancedOpen); }}>
          Generate a network <span>A grid or torus of routers with seeded random flows</span>
        </summary>
        <p className="net-help">This replaces the network on the canvas; Undo brings it back. The same seed always generates the same traffic.</p>
        <div className="form-grid form-grid--dense">
          <label className="number-field"><span className="field-label">Layout</span>
            <select value={grid.topology} onChange={(e) => updateGrid({ topology: e.target.value as GridOptions["topology"] })}>
              <option value="grid">Grid</option><option value="torus">Torus</option>
            </select></label>
          <GridNumberField label="Router rows" value={grid.rows} onChange={(v) => updateGrid({ rows: Math.round(v) })} min={2} step="1" />
          <GridNumberField label="Router columns" value={grid.columns} onChange={(v) => updateGrid({ columns: Math.round(v) })} min={2} step="1" />
          <GridNumberField label="Hosts per router" value={grid.hostsPerRouter} onChange={(v) => updateGrid({ hostsPerRouter: Math.round(v) })} min={1} step="1" />
          <GridNumberField label="Flows" value={grid.flowCount} onChange={(v) => updateGrid({ flowCount: Math.round(v) })} min={1} step="1" />
          <GridNumberField label="Flow rate, pkt/s" value={grid.flowRate} onChange={(v) => updateGrid({ flowRate: v })} min={0.01} />
          <GridNumberField label="Bandwidth, pkt/s" value={grid.bandwidth} onChange={(v) => updateGrid({ bandwidth: v })} min={0.01} />
          <GridNumberField label="Link delay, ms" value={Math.round(grid.delay * 10000) / 10} onChange={(v) => updateGrid({ delay: v / 1000 })} min={0} />
          <GridNumberField label="Router service rate" value={grid.serviceRate} onChange={(v) => updateGrid({ serviceRate: v })} min={0.01} />
          <GridNumberField label="Router buffer" value={grid.buffer} onChange={(v) => updateGrid({ buffer: Math.round(v) })} min={1} step="1" />
          <GridNumberField label="Duration, s" value={grid.duration} onChange={(v) => updateGrid({ duration: v })} min={1} />
        </div>
        <button className="button button--quiet" type="button" onClick={onGenerate}>Generate and replace the canvas</button>
      </details>
      <RegionGenerator options={regions} onOptions={onRegions} seed={seed} onGenerate={onGenerateRegions} />
    </section>
  );
}

function GridNumberField({ label, value, onChange, min, step }: { label: string; value: number; onChange: (v: number) => void; min?: number; step?: string }) {
  return (
    <label className="number-field">
      <span className="field-label">{label}</span>
      <input type="number" value={value} onChange={(e) => onChange(Number(e.target.value))} min={min} step={step} />
    </label>
  );
}
