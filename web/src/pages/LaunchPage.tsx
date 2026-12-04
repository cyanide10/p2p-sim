import { Dices, LoaderCircle } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { ApiError, createApiClient } from "../api/client";
import type { ClusterNode, GatewayConfig, MockScenario, Peer, RunCreated, RunParameters, RunRecord } from "../api/types";
import { LoadingState, Notice, PageHeading, Disclosure } from "../components/PagePrimitives";
import { Lamp, NodePicker, SeedPlate } from "../components/Signals";
import { startRun } from "../lib/resubmit";
import { pickerNodes, preferredNode, usableIds } from "../lib/sharing";
import { randomSeed, validateRun, type RunField } from "../lib/validation";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Hint } from "../components/Hint";

type NumericField = Exclude<keyof RunParameters, "serial_baseline" | "baseline" | "parts" | "kind" | "scenario">;
type Draft = Record<NumericField, string> & { serial_baseline: boolean };
type NumericFieldConfig = {
  name: NumericField;
  label: string;
  description: string;
  min?: number;
  max?: number;
  step: string;
};

const fieldsBySection: Record<"queue" | "sampling" | "advanced", NumericFieldConfig[]> = {
  queue: [
    { name: "lambda", label: "Arrival rate λ", description: "Jobs arriving per unit of simulated time", min: 0, step: "any" },
    { name: "mu", label: "Service rate μ", description: "Jobs the server finishes per unit of time", min: 0, step: "any" },
    { name: "sim_time", label: "Simulated time", description: "How long each replication runs", min: 0, step: "any" },
    { name: "warmup_time", label: "Warm-up", description: "Simulated time discarded before measuring", min: 0, step: "any" },
  ],
  sampling: [
    { name: "replications", label: "Replications", description: "Independent runs, each with its own seed", min: 2, max: 100000, step: "1" },
  ],
  advanced: [
    { name: "tolerance_pct", label: "Error allowed, %", description: "How far from the formula still counts as a match", min: 0, step: "any" },
  ],
};

const PRESETS = [
  { label: "Light", lambda: 0.5, mu: 1, replications: 30, seed: 1001, rho: 0.5 },
  { label: "Busy", lambda: 0.8, mu: 1, replications: 30, seed: 1002, rho: 0.8 },
  { label: "Overloaded", lambda: 1.2, mu: 1, replications: 30, seed: 1003, rho: 1.2 },
] as const;

function NumberField({
  field, value, error, onChange,
}: {
  field: NumericFieldConfig;
  value: string;
  error?: string;
  onChange: (name: NumericField, value: string) => void;
}) {
  const id = field.name;
  return (
    <label className="number-field" htmlFor={id}>
      <span className="field-label">{field.label}</span>
      <Input
        id={id}
        name={id}
        autoComplete="off"
        type="number"
        inputMode={field.name === "replications" ? "numeric" : "decimal"}
        min={field.min}
        max={field.max}
        step={field.step}
        value={value}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : `${id}-help`}
        onChange={(event) => onChange(field.name, event.target.value)}
      />
      <span className="field-help" id={error ? `${id}-error` : `${id}-help`}>{error ?? field.description}</span>
    </label>
  );
}

function toDraft(params: RunParameters): Draft {
  return {
    replications: String(params.replications),
    lambda: String(params.lambda),
    mu: String(params.mu),
    sim_time: String(params.sim_time),
    warmup_time: String(params.warmup_time),
    tolerance_pct: String(params.tolerance_pct),
    base_seed: String(params.base_seed),
    serial_baseline: params.serial_baseline,
  };
}

function toParams(draft: Draft): RunParameters {
  const numberValue = (value: string) => value.trim() === "" ? Number.NaN : Number(value);
  return {
    replications: numberValue(draft.replications),
    lambda: numberValue(draft.lambda),
    mu: numberValue(draft.mu),
    sim_time: numberValue(draft.sim_time),
    warmup_time: numberValue(draft.warmup_time),
    tolerance_pct: numberValue(draft.tolerance_pct),
    base_seed: numberValue(draft.base_seed),
    serial_baseline: draft.serial_baseline,
  };
}

function nextHealthyPeer(peers: Peer[], selected: string, healthyIds: Set<string>): Peer | undefined {
  const healthy = peers.filter((peer) => healthyIds.has(peer.id));
  if (healthy.length < 2) return undefined;
  const currentIndex = healthy.findIndex((peer) => peer.id === selected);
  return healthy[(currentIndex + 1 + healthy.length) % healthy.length];
}

export function LaunchPage({
  scenario,
  onStarted,
  resubmitRunId = null,
  query = new URLSearchParams(),
}: {
  scenario: MockScenario;
  onStarted: (run: RunCreated) => void;
  /** Prefill from this run (same parameters and base seed) on a different coordinator. */
  resubmitRunId?: string | null;
  /** ?lambda=&mu= from the Live queue, or a Home example's full preset (?preset=). */
  query?: URLSearchParams;
}) {
  const api = useMemo(() => createApiClient(scenario), [scenario]);
  const [config, setConfig] = useState<GatewayConfig | null>(null);
  const [healthyIds, setHealthyIds] = useState<Set<string>>(new Set());
  const [clusterNodes, setClusterNodes] = useState<ClusterNode[]>([]);
  const [coordinator, setCoordinator] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [busyConflict, setBusyConflict] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [resubmitOf, setResubmitOf] = useState<RunRecord | null>(null);
  const [prefilled, setPrefilled] = useState(false);

  // ?lambda=&mu=[&replications=&seed=] prefills the form: the Live queue sends
  // its rates, and Home examples send a full preset with a fixed seed so a demo
  // reproduces exactly. from= says which, for the notice.
  const prefillKey = ["lambda", "mu", "replications", "seed", "from"].map((k) => query.get(k) ?? "").join("|");

  useEffect(() => {
    let active = true;
    const previous = resubmitRunId ? api.getRun(resubmitRunId) : Promise.resolve(null);
    Promise.all([api.getConfig(), api.getCluster(), previous]).then(([nextConfig, cluster, previousRun]) => {
      if (!active) return;
      setConfig(nextConfig);
      setResubmitOf(previousRun);
      // Nodes this GUI may use: up, and sharing or on this machine.
      const nextHealthyIds = usableIds(cluster.nodes);
      setHealthyIds(nextHealthyIds);
      setClusterNodes(cluster.nodes);
      // A resubmission avoids the original coordinator, which is presumed lost.
      // Otherwise this machine's own node coordinates by default.
      const all = cluster.nodes.map((node) => ({ id: node.id, healthy: nextHealthyIds.has(node.id) }));
      const candidates = all.filter((node) => node.healthy && node.id !== previousRun?.coordinator);
      const initialCoordinator = preferredNode(candidates, nextConfig.local_nodes)
        || preferredNode(all, nextConfig.local_nodes)
        || nextConfig.peers[0]?.id
        || "";
      setCoordinator(initialCoordinator);
      const params: RunParameters = previousRun ? { ...previousRun.params } : {
        ...nextConfig.defaults,
        base_seed: nextConfig.defaults.base_seed ?? randomSeed(nextConfig.defaults.replications),
      };
      const d = toDraft(params);
      if (!previousRun) {
        const [lambda, mu, replications, seed] = prefillKey.split("|");
        if (lambda) d.lambda = lambda;
        if (mu) d.mu = mu;
        if (replications) d.replications = replications;
        if (seed) d.base_seed = seed;
        setPrefilled(Boolean(lambda || mu || replications || seed));
      }
      setDraft(d);
    }).catch((cause: unknown) => {
      if (active) setLoadError(cause instanceof Error ? cause.message : "Unable to load launch settings.");
    });
    return () => { active = false; };
  }, [api, resubmitRunId, prefillKey]);

  // Network and partitioned runs are resubmitted as recorded; the M/M/1 form does not apply.
  const recorded = resubmitOf?.params.kind === "network" || resubmitOf?.params.kind === "pdes" ? resubmitOf.params : null;
  const params = useMemo(() => draft ? toParams(draft) : null, [draft]);
  const validation = useMemo(() => params ? validateRun(params) : null, [params]);
  const healthyPeer = healthyIds.has(coordinator);
  const alternatePeer = config ? nextHealthyPeer(config.peers, coordinator, healthyIds) : undefined;

  const setNumber = (name: NumericField, value: string) => {
    setDraft((current) => current ? { ...current, [name]: value } : current);
    setSubmitError(null);
  };

  const applyPreset = (p: typeof PRESETS[number]) => {
    setDraft((c) => c ? {
      ...c,
      lambda: String(p.lambda),
      mu: String(p.mu),
      replications: String(p.replications),
      base_seed: String(p.seed),
    } : c);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const submitted = recorded ?? params;
    if (!submitted || !validation || !config) return;
    setSubmitError(null);
    setBusyConflict(false);
    if (!recorded && Object.keys(validation.errors).length > 0) return;
    if (!healthyPeer) {
      setSubmitError("Select a healthy coordinator before starting the run.");
      return;
    }
    setSubmitting(true);
    try {
      const result = await startRun(api, coordinator, submitted);
      onStarted(result);
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 409) {
        setBusyConflict(true);
        setSubmitError(cause.message);
      } else {
        setSubmitError(cause instanceof Error ? cause.message : "Unable to start the run.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loadError) {
    return <section className="page-content"><Notice kind="error"><span>{loadError} <a href="#/cluster">Check the nodes</a>.</span></Notice></section>;
  }
  if (!config || !draft || !params || !validation) {
    return <section className="page-content"><LoadingState>Loading run settings</LoadingState></section>;
  }

  const theoretical = validation.theoretical;
  const pool = pickerNodes(config.peers, clusterNodes);
  const coordinatorPicker = (
    <section className="form-section">
      <h2>Who coordinates</h2>
      <p className="form-section-note">The node in charge keeps the batch's state and hands replications to every node that is up and sharing, itself included. {healthyIds.size} of {config.peers.length} are available.</p>
      <NodePicker name="coordinator" label="Coordinator" pool={pool} value={coordinator} onChange={setCoordinator} />
    </section>
  );
  const submitButton = (disabled: boolean) => (
    <Button size="lg" block type="submit" disabled={submitting || disabled || !healthyPeer}>
      {submitting && <LoaderCircle size={17} className="spin" aria-hidden="true" />}
      {submitting ? "Starting the batch" : "Start the batch"}
    </Button>
  );
  const pageHeading = (
    <PageHeading
      id="launch-heading"
      back={{ href: "#/new", label: "New run" }}
      title="Queue batch"
      lede="Run one single-server queue many times across the nodes, then compare the averages with what M/M/1 theory predicts."
    />
  );
  const notices = <>
    {prefilled && (
      <Notice kind="info">
        {query.get("from") === "live"
          ? <>Carried over from the live queue: λ {draft.lambda}, μ {draft.mu}. Change anything below, or start as it is.</>
          : <>Example settings, including seed {draft.base_seed}, so this batch reproduces exactly. Change anything below, or start as it is.</>}
      </Notice>
    )}
    {resubmitOf && (
      <Notice kind="info">
        Running batch {resubmitOf.batch_id} from {resubmitOf.coordinator} again, with the same {recorded ? "scenario" : "settings"} and seed {resubmitOf.params.base_seed}. The same seed reproduces the same numbers.
      </Notice>
    )}
    {submitError && <Notice kind={busyConflict ? "warning" : "error"}>{submitError}</Notice>}
    {busyConflict && alternatePeer && (
      <div className="signal-banner signal-banner--caution">
        <strong>{coordinator} is already coordinating a batch.</strong>
        <p>Each node coordinates one batch at a time. {alternatePeer.id} is healthy and free to take this one.</p>
        <div className="banner-actions">
          <Button type="button" onClick={() => { setCoordinator(alternatePeer.id); setBusyConflict(false); setSubmitError(null); }}>Use {alternatePeer.id}</Button>
        </div>
      </div>
    )}
  </>;

  if (recorded) {
    return (
      <section className="page-content" aria-labelledby="launch-heading">
        {pageHeading}
        {notices}
        <form className="launch-form" onSubmit={handleSubmit} noValidate>
          <div className="form-main">{coordinatorPicker}</div>
          <aside className="launch-aside" aria-label="Run summary">
            <div className="board launch-board">
              <p className="board-title">{recorded.kind === "pdes" ? "Split network run" : "Network batch"}</p>
              <dl className="board-figures">
                {recorded.kind === "pdes"
                  ? <div><dt>Parts</dt><dd>{recorded.parts ?? "--"}</dd></div>
                  : <div><dt>Copies</dt><dd>{recorded.replications}</dd></div>}
                <div><dt>Seed</dt><dd>{recorded.base_seed}</dd></div>
              </dl>
            </div>
            {submitButton(false)}
          </aside>
        </form>
      </section>
    );
  }

  const rho = validation.rho;
  const unstable = rho !== null && rho >= 1;
  const hasErrors = Object.keys(validation.errors).length > 0;
  const presetActive = (p: typeof PRESETS[number]) => Number(draft.lambda) === p.lambda && Number(draft.mu) === p.mu;
  const field = (name: NumericField) => {
    const fieldConfig = [...fieldsBySection.queue, ...fieldsBySection.sampling, ...fieldsBySection.advanced].find((item) => item.name === name)!;
    return <NumberField key={name} field={fieldConfig} value={draft[name]} error={validation.errors[name as RunField]} onChange={setNumber} />;
  };

  return (
    <section className="page-content" aria-labelledby="launch-heading">
      {pageHeading}
      {notices}
      <form className="launch-form" onSubmit={handleSubmit} noValidate>
        <div className="form-main route">
          <section className="form-section">
            <h2>The queue</h2>
            <p className="form-section-note">Jobs arrive at random and wait their turn for a single server. Pick a load, or set the two rates yourself.</p>
            <ToggleGroup type="single" variant="outline" spacing={0} aria-label="Load presets"
              value={PRESETS.find(presetActive)?.label ?? ""}
              onValueChange={(label) => { const p = PRESETS.find((x) => x.label === label); if (p) applyPreset(p); }}>
              {PRESETS.map((p) => (
                <ToggleGroupItem key={p.label} value={p.label}>
                  {p.label}<small className="ml-1.5 font-semibold opacity-70">ρ {p.rho.toFixed(1)}</small>
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <div className="form-grid">{field("lambda")}{field("mu")}</div>
          </section>

          <section className="form-section">
            <h2>Each replication</h2>
            <div className="form-grid">{field("sim_time")}{field("warmup_time")}{field("replications")}</div>
            {validation.warnings.map((warning) => <p className="inline-warning" key={warning}><Lamp tone="caution" />{warning}</p>)}
          </section>

          {coordinatorPicker}

          <Disclosure title="More settings" note="Error allowed, seed, and the one-node check">
            <div className="form-grid">
              {field("tolerance_pct")}
              <label className="number-field" htmlFor="base_seed">
                <span className="field-label">Base seed</span>
                <span className="seed-input">
                  <Input id="base_seed" type="number" inputMode="numeric" min={0} step={1} value={draft.base_seed} aria-invalid={Boolean(validation.errors.base_seed)} aria-describedby="base_seed-help" onChange={(event) => setNumber("base_seed", event.target.value)} />
                  <Hint label="Pick a random seed"><Button type="button" variant="outline" size="icon" aria-label="Pick a random seed" onClick={() => setNumber("base_seed", String(randomSeed(params.replications)))}><Dices size={16} aria-hidden="true" /></Button></Hint>
                </span>
                <span className="field-help" id="base_seed-help">{validation.errors.base_seed ?? "Replication k uses this seed plus k."}</span>
              </label>
            </div>
            <label className="check-row">
              <Checkbox checked={draft.serial_baseline} onCheckedChange={(checked) => setDraft({ ...draft, serial_baseline: checked === true })} />
              <span><strong>Also run every seed on the coordinator alone</strong><small>Checks the results match replication for replication, and measures the speedup.</small></span>
            </label>
          </Disclosure>
        </div>

        <aside className="launch-aside" aria-label="What theory predicts">
          <div className="board launch-board">
            <p className="board-title">What theory predicts</p>
            <RhoGauge rho={rho} />
            {theoretical ? (
              <dl className="board-figures">
                <div><dt>Time in system, W</dt><dd>{theoretical.W.toFixed(3)}</dd></div>
                <div><dt>Number in system, L</dt><dd>{theoretical.L.toFixed(3)}</dd></div>
              </dl>
            ) : (
              <p className="board-warning"><Lamp tone="danger" />{unstable ? "With arrivals as fast as service or faster, the queue grows forever and has no average to check. Lower λ or raise μ." : "Enter both rates to see the prediction."}</p>
            )}
            <p className="board-foot">Seeds start at <SeedPlate seed={draft.base_seed} label="" /></p>
          </div>
          {submitButton(hasErrors)}
          <p className="aside-note">If the coordinator goes down mid-batch, start it again with the same seed on another node; the results will be identical.</p>
          {theoretical && <a className="text-link" href={`#/sandbox/queue?lambda=${encodeURIComponent(draft.lambda)}&mu=${encodeURIComponent(draft.mu)}`}>Watch one copy of this queue live</a>}
        </aside>
      </form>
    </section>
  );
}

/** Load as a needle on a track from idle to overloaded; past 1.0 the queue has no steady state. */
function RhoGauge({ rho }: { rho: number | null }) {
  const max = 1.5;
  const at = rho === null ? 0 : Math.max(0, Math.min(max, rho));
  const x = (value: number) => 12 + (value / max) * 276;
  const unstable = rho !== null && rho >= 1;
  return (
    <figure className="rho-gauge">
      <figcaption>
        <span>Load ρ = λ / μ</span>
        <strong className={unstable ? "is-bad" : ""}>{rho === null ? "--" : `${(rho * 100).toFixed(0)}%`}</strong>
      </figcaption>
      <svg viewBox="0 0 300 46" role="img" aria-label={rho === null ? "Load unknown" : `Load ${(rho * 100).toFixed(0)} percent${unstable ? ", unstable" : ""}`}>
        <line className="rho-track" x1={x(0)} x2={x(1)} y1={18} y2={18} />
        <line className="rho-track rho-track--unstable" x1={x(1)} x2={x(max)} y1={18} y2={18} />
        {rho !== null && <line className={`rho-fill${unstable ? " is-bad" : ""}`} x1={x(0)} x2={x(at)} y1={18} y2={18} />}
        {[0, 0.5, 1, 1.5].map((tick) => (
          <g key={tick}>
            <line className="rho-tick" x1={x(tick)} x2={x(tick)} y1={26} y2={31} />
            <text className="rho-label" x={x(tick)} y={43} textAnchor="middle">{tick === 1 ? "1.0 full" : tick.toFixed(1)}</text>
          </g>
        ))}
        {rho !== null && <circle className={`rho-needle${unstable ? " is-bad" : ""}`} cx={x(at)} cy={18} r={7} />}
      </svg>
    </figure>
  );
}
