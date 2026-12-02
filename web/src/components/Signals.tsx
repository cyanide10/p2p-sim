import type { ReactNode } from "react";

/*
 * Signal-box primitives. A lamp is the only way the interface shows state with
 * colour: clear (green) is healthy or finished, active (blue) is work in
 * progress, caution (amber) is busy or degraded, danger (red) is down or
 * failed, off (grey) is unknown or idle. Text always says the same thing, so
 * colour is never the only signal.
 */
export type LampTone = "clear" | "active" | "caution" | "danger" | "off";

export function Lamp({ tone, pulse = false, hollow = false, className }: {
  tone: LampTone;
  /** A slow pulse for work that is under way. Stilled by reduced motion. */
  pulse?: boolean;
  /** An unlit ring: lost contact rather than a reported failure. */
  hollow?: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={`lamp lamp--${tone}${pulse ? " lamp--pulse" : ""}${hollow ? " lamp--hollow" : ""}${className ? ` ${className}` : ""}`}
    />
  );
}

/**
 * The seed is the run's reproducibility key: the same seed and settings give
 * the same result on any node. It is drawn as a strip of departure-board
 * flaps wherever a run is named, so it reads as the run's identity.
 */
export function SeedPlate({ seed, label = "Seed" }: { seed: number | string; label?: string }) {
  const text = String(seed);
  return (
    <span className="seed-plate" translate="no" title="Running again with this seed and the same settings reproduces the result exactly">
      {label && <span className="seed-plate-label">{label}</span>}
      <span className="seed-flaps" aria-hidden="true">
        {text.split("").map((char, index) => <span className="flap" key={index}>{char}</span>)}
      </span>
      <span className="sr-only">{label ? `${label} ${text}` : text}</span>
    </span>
  );
}

export type LineKind = "queue" | "network" | "pdes" | "attack" | "live";

const LINE_LETTER: Record<LineKind, string> = { queue: "Q", network: "N", pdes: "S", attack: "A", live: "L" };

/**
 * Each kind of run is a line, as on a transit map: a colour and a lettered
 * bullet. The kind's name is always written next to it, so colour is never
 * the only cue.
 */
export function LineBullet({ kind, size = "normal" }: { kind: LineKind; size?: "normal" | "large" }) {
  return <span className={`line-bullet line-bullet--${kind}${size === "large" ? " line-bullet--large" : ""}`} aria-hidden="true">{LINE_LETTER[kind]}</span>;
}

export type Aspect = "clear" | "caution" | "danger";

/**
 * A three-lens colour-light signal, used for a report's verdict: green when
 * the result checked out, amber when it is unchecked or still coming in, red
 * when the check failed. The verdict is always written beside it.
 */
export function SignalHead({ aspect, flashing = false, label }: { aspect: Aspect; flashing?: boolean; label: string }) {
  const lenses: Array<{ aspect: Aspect; y: number }> = [
    { aspect: "danger", y: 26 },
    { aspect: "caution", y: 64 },
    { aspect: "clear", y: 102 },
  ];
  return (
    <svg className="signal-head" viewBox="0 0 64 136" role="img" aria-label={label}>
      <rect className="signal-housing" x="8" y="4" width="48" height="124" rx="24" />
      {lenses.map((lens) => (
        <g key={lens.aspect} className={`signal-lens signal-lens--${lens.aspect}${lens.aspect === aspect ? " is-lit" : ""}${lens.aspect === aspect && flashing ? " is-flashing" : ""}`}>
          {lens.aspect === aspect && <circle className="signal-glow" cx="32" cy={lens.y} r="19" />}
          <circle className="signal-glass" cx="32" cy={lens.y} r="13" />
          <path className="signal-hood" d={`M 15 ${lens.y - 6} A 17 17 0 0 1 49 ${lens.y - 6}`} />
        </g>
      ))}
    </svg>
  );
}

/** Which signal aspect shows a lamp tone: anything not checked or not done is caution. */
export function aspectFor(tone: LampTone): Aspect {
  return tone === "clear" ? "clear" : tone === "danger" ? "danger" : "caution";
}

export const ASPECT_WORD: Record<Aspect, string> = { clear: "green, checked", caution: "amber, not checked yet", danger: "red, check failed" };

/**
 * An instrument readout: the value lit over unlit "8" segments, like an LED
 * display. Ghost digits match the value's length so nothing shifts as it counts.
 */
export function Readout({ label, value, unit, tone }: { label: string; value: string; unit?: string; tone?: LampTone }) {
  const ghost = value.replace(/[0-9]/g, "8").replace(/[^8.,:/ ]/g, "8");
  return (
    <div className={`readout${tone ? ` readout--${tone}` : ""}`}>
      <dt>{label}</dt>
      <dd>
        <span className="readout-digits">
          <span className="readout-ghost" aria-hidden="true">{ghost}</span>
          <span className="readout-value">{value}</span>
        </span>
        {unit && <span className="readout-unit">{unit}</span>}
      </dd>
    </div>
  );
}

/** A label and value pair for the fact rows under headings. */
export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="fact">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

export function Facts({ children, className }: { children: ReactNode; className?: string }) {
  return <dl className={`facts${className ? ` ${className}` : ""}`}>{children}</dl>;
}

/**
 * Choose a node from the pool. Each node shows its lamp, and nodes that are
 * down cannot be picked. Arrow keys move between nodes, as in a radio group.
 */
export function NodePicker({ pool, value, onChange, label, disabled = false, name }: {
  /** `sharing: false` on a node of another machine makes it unavailable. */
  pool: Array<{ id: string; healthy: boolean; sharing?: boolean | null; local?: boolean }>;
  value: string;
  onChange: (id: string) => void;
  label: string;
  disabled?: boolean;
  name: string;
}) {
  if (pool.length === 0) {
    return (
      <div className="node-picker">
        <span className="field-label">{label}</span>
        <p className="node-picker-empty">No nodes found. Check the gateway's peer list.</p>
      </div>
    );
  }
  return (
    <fieldset className="node-picker" disabled={disabled}>
      <legend className="field-label">{label}</legend>
      <div className="node-picker-options">
        {pool.map((node) => {
          const closed = node.healthy && node.sharing === false && !node.local;
          const usable = node.healthy && !closed;
          return (
            <label key={node.id} className={`node-chip${value === node.id ? " is-selected" : ""}${usable ? "" : " is-down"}`}
              title={closed ? "Its owner switched sharing off" : undefined}>
              <input
                type="radio"
                name={name}
                value={node.id}
                checked={value === node.id}
                disabled={!usable}
                onChange={() => onChange(node.id)}
              />
              <Lamp tone={!node.healthy ? "danger" : closed ? "caution" : "clear"} />
              <span className="node-chip-id" translate="no">{node.id}</span>
              {node.local && <span className="node-chip-note">this machine</span>}
              {!node.healthy && <span className="node-chip-note">down</span>}
              {closed && <span className="node-chip-note">not sharing</span>}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
