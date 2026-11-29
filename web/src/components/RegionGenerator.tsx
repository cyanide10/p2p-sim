import { useMemo } from "react";
import { estimateOneNodeSeconds, generateRegionsScenario, offeredPackets, type RegionOptions } from "../lib/network";

interface Props {
  options: Omit<RegionOptions, "seed">;
  onOptions: (value: Omit<RegionOptions, "seed">) => void;
  seed: number;
  onGenerate: () => void;
}

/** Builds a large multi-region network for split runs, with a size and time estimate. */
export function RegionGenerator({ options, onOptions, seed, onGenerate }: Props) {
  const update = (patch: Partial<Omit<RegionOptions, "seed">>) => onOptions({ ...options, ...patch });
  const preview = useMemo(() => {
    try {
      const sc = generateRegionsScenario({ ...options, seed });
      const minutes = estimateOneNodeSeconds(sc) / 60;
      return {
        text: `${sc.nodes.length.toLocaleString()} hosts and routers, ${sc.links.length.toLocaleString()} links, about ${Math.round(offeredPackets(sc)).toLocaleString()} packets: `
          + (minutes < 1 ? "under a minute on one node." : `about ${Math.round(minutes)} min on one node.`),
        error: null,
      };
    } catch (cause) {
      return { text: null, error: cause instanceof Error ? cause.message : "These settings cannot build a network." };
    }
  }, [options, seed]);

  return (
    <details className="disclosure-block">
      <summary>
        Generate a multi-region network <span>Campus regions joined by slow long-haul links, for split runs</span>
      </summary>
      <p className="net-help">Too big to run on one node at once by design: split it across the pool. This replaces the canvas; Undo brings it back.</p>
      <div className="form-grid form-grid--dense">
        <Field label="Regions" value={options.regions} onChange={(v) => update({ regions: Math.round(v) })} min={2} max={12} step="1" />
        <Field label="Access routers per region" value={options.accessPerRegion} onChange={(v) => update({ accessPerRegion: Math.round(v) })} min={1} max={8} step="1" />
        <Field label="Hosts per access router" value={options.hostsPerAccess} onChange={(v) => update({ hostsPerAccess: Math.round(v) })} min={1} max={8} step="1" />
        <Field label="Flows per region" value={options.flowsPerRegion} onChange={(v) => update({ flowsPerRegion: Math.round(v) })} min={1} step="1" />
        <Field label="Flow rate, pkt/s" value={options.flowRate} onChange={(v) => update({ flowRate: v })} min={0.01} />
        <Field label="Flows between regions, %" value={Math.round(options.crossShare * 100)} onChange={(v) => update({ crossShare: v / 100 })} min={0} max={50} step="1" />
        <Field label="Long-haul delay, ms" value={Math.round(options.wanDelay * 1000)} onChange={(v) => update({ wanDelay: v / 1000 })} min={6} max={1000} step="1" />
        <Field label="Duration, s" value={options.duration} onChange={(v) => update({ duration: v })} min={1} />
      </div>
      <p className={preview.error ? "net-help net-help--error" : "net-help"} role="status">{preview.error ?? preview.text}</p>
      <button className="button button--quiet" type="button" onClick={onGenerate} disabled={Boolean(preview.error)}>Generate and replace the canvas</button>
    </details>
  );
}

function Field({ label, value, onChange, min, max, step }: { label: string; value: number; onChange: (v: number) => void; min?: number; max?: number; step?: string }) {
  return (
    <label className="number-field">
      <span className="field-label">{label}</span>
      <input type="number" value={value} onChange={(e) => onChange(Number(e.target.value))} min={min} max={max} step={step} />
    </label>
  );
}
