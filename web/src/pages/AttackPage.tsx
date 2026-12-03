import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { ApiError, createApiClient } from "../api/client";
import type { AttackReport, AttackStatus, MockScenario, PartitionPlan, RunCreated } from "../api/types";
import { Notice, PageHeading, SectionTitle } from "../components/PagePrimitives";
import { SeedPlate } from "../components/Signals";
import { AttackCharts } from "../components/attack/AttackCharts";
import { AttackConfigure } from "../components/attack/AttackConfigure";
import { AttackExecution } from "../components/attack/AttackExecution";
import { AttackRuntime } from "../components/attack/AttackRuntime";
import type { ExecutionMode, PoolNode, RemoteCampaign } from "../components/attack/types";
import {
  ATTACK_SCENARIOS, DEFAULT_DURATION, attackRunFromMetrics, buildAttackRun,
  buildAttackScenario, getScenario, normalizeConfig,
  type AttackKind, type AttackRun,
} from "../lib/attack";
import { startPolling } from "../lib/poll";
import { isUsable, pickerNodes, preferredNode, usableIds } from "../lib/sharing";

export function AttackPage({ scenario: mockScenario }: { scenario: MockScenario }) {
  const api = useMemo(() => createApiClient(mockScenario), [mockScenario]);
  const [kind, setKind] = useState<AttackKind>("ddos");
  const scenario = getScenario(kind);
  const [seed, setSeed] = useState(2026);
  const [scale, setScale] = useState(scenario.defaultScale);
  const [intensity, setIntensity] = useState(scenario.defaultIntensity);
  const [capacity, setCapacity] = useState(scenario.defaultCapacity);
  const [defense, setDefense] = useState(60);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(4);
  const [clock, setClock] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // The cluster is the point of the project, so a healthy pool becomes the
  // default as soon as it is seen; the browser model stays as a preview and a
  // fallback. A mode the user picks is never overridden.
  const [mode, setMode] = useState<ExecutionMode>("local");
  const modeChosen = useRef(false);
  const [pool, setPool] = useState<PoolNode[]>([]);
  const [coordinator, setCoordinator] = useState("");
  const [parts, setParts] = useState(1);
  const [baseline, setBaseline] = useState(true);
  const [plan, setPlan] = useState<PartitionPlan | null>(null);
  const [planning, setPlanning] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [remote, setRemote] = useState<RemoteCampaign | null>(null);
  const [remoteRun, setRemoteRun] = useState<AttackRun | null>(null);
  const [notice, setNotice] = useState<{ kind: "error" | "info"; text: string } | null>(null);

  const localRun = useMemo(
    () => buildAttackRun({ kind, seed, duration: DEFAULT_DURATION, scale, intensity, capacity, defense }),
    [kind, seed, scale, intensity, capacity, defense],
  );
  const run = remoteRun ?? localRun;
  const effectiveParts = mode === "worker" ? 1 : parts;
  const healthyCount = pool.filter(isUsable).length;
  const maxParts = Math.max(1, healthyCount);
  // What the theatre shows once a pool result arrives, and (in the heading) where the next run goes.
  const executionLabel = mode === "local" ? "Local preview" : mode === "worker" ? `Computed on ${coordinator || "one node"}` : `Split across ${effectiveParts} nodes`;
  const nextRunLabel = mode === "local" ? "Computed in this browser" : mode === "worker" ? `Runs on ${coordinator || "one node"}` : `Runs split across ${effectiveParts} nodes`;
  const remoteRunId = remote?.runId ?? null;
  const remoteState = remote?.status?.state ?? null;
  const remoteReport = remote?.report ?? null;
  const remoteConfig = remote?.config ?? null;

  useEffect(() => {
    let active = true;
    Promise.all([api.getConfig(), api.getCluster()]).then(([config, cluster]) => {
      if (!active) return;
      // Usable: up, and sharing or on this machine.
      const healthy = usableIds(cluster.nodes);
      const list = pickerNodes(config.peers, cluster.nodes);
      setPool(list);
      setCoordinator((current) => current || preferredNode(list, config.local_nodes));
      if (healthy.size > 0 && !modeChosen.current) setMode("worker");
      setParts((current) => Math.max(1, Math.min(current, Math.max(1, healthy.size))));
    }).catch((cause: unknown) => {
      if (active) {
        setNotice({
          kind: "info",
          text: `Node pool unavailable; the local campaign remains available. ${cause instanceof Error ? cause.message : ""}`.trim(),
        });
      }
    });
    return () => { active = false; };
  }, [api]);

  useEffect(() => {
    setParts((current) => Math.max(1, Math.min(current, maxParts)));
  }, [maxParts]);

  useEffect(() => {
    setPlan(null);
  }, [kind, seed, scale, intensity, capacity, defense, parts, coordinator, mode]);

  // A pool result only describes the settings it ran with. When a setting
  // changes it is set aside, and the user is told so instead of seeing the
  // view quietly fall back to the local model.
  const hadRemote = useRef(false);
  hadRemote.current = remote !== null;
  useEffect(() => {
    if (hadRemote.current) {
      setNotice({
        kind: "info",
        text: "Settings changed, so the pool result was set aside and the view now shows the local model. Run it on the pool again for a fresh result; the earlier run stays in its report.",
      });
    }
    setRemote(null);
    setRemoteRun(null);
  }, [kind, seed, scale, intensity, capacity, defense]);

  useEffect(() => {
    if (!remoteRunId || remoteReport || remoteState === "failed") return;
    let active = true;
    const poll = async () => {
      try {
        const status = (await api.getStatus(remoteRunId)) as AttackStatus;
        if (!active) return;
        setRemote((current) => current && current.runId === remoteRunId ? { ...current, status } : current);
        if (status.state === "failed") {
          setNotice({ kind: "error", text: `Pool campaign failed: ${status.error ?? "unknown error"}. Showing the local model.` });
          return;
        }
        if (status.state === "complete") {
          const report = (await api.getReport(remoteRunId)) as AttackReport;
          if (!active) return;
          setRemote((current) => current && current.runId === remoteRunId ? { ...current, report } : current);
        }
      } catch (cause) {
        if (!active) return;
        setNotice({ kind: "error", text: `Lost the pool campaign: ${cause instanceof Error ? cause.message : "unknown error"}. Showing the local model.` });
      }
    };
    const stop = startPolling(poll, 1200);
    return () => { active = false; stop(); };
  }, [api, remoteRunId, remoteReport, remoteState]);

  useEffect(() => {
    if (!remoteReport?.metrics || !remoteConfig) return;
    setRemoteRun(attackRunFromMetrics(remoteConfig, remoteReport.metrics));
    setClock(0);
    setPlaying(true);
  }, [remoteReport, remoteConfig]);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      setClock((current) => Math.min(run.config.duration, current + 0.05 * speed));
    }, 50);
    return () => window.clearInterval(timer);
  }, [playing, speed, run.config.duration]);

  useEffect(() => {
    if (playing && clock >= run.config.duration) setPlaying(false);
  }, [clock, playing, run.config.duration]);

  const chooseKind = (next: AttackKind) => {
    const definition = ATTACK_SCENARIOS[next];
    setKind(next);
    setScale(definition.defaultScale);
    setIntensity(definition.defaultIntensity);
    setCapacity(definition.defaultCapacity);
    setDefense(60);
    setClock(0);
    setPlaying(true);
    setSelectedId(null);
  };

  const chooseMode = (next: ExecutionMode) => {
    modeChosen.current = true;
    setMode(next);
    setRemote(null);
    setRemoteRun(null);
    setPlan(null);
    setNotice(null);
  };

  const currentConfig = () => normalizeConfig({ kind, seed, duration: DEFAULT_DURATION, scale, intensity, capacity, defense });

  const previewPlan = async () => {
    if (!coordinator) return;
    setPlanning(true);
    setNotice(null);
    try {
      setPlan(await api.planAttack(coordinator, buildAttackScenario(currentConfig()), effectiveParts));
    } catch (cause) {
      setNotice({ kind: "error", text: cause instanceof Error ? cause.message : "Could not plan the attack partitions." });
    } finally {
      setPlanning(false);
    }
  };

  const runOnPool = async () => {
    if (!coordinator) {
      setNotice({ kind: "error", text: "Pick a healthy coordinator before starting a pool campaign." });
      return;
    }
    const config = currentConfig();
    setSubmitting(true);
    setNotice(null);
    try {
      const created: RunCreated = await api.createAttackRun(
        coordinator, buildAttackScenario(config), effectiveParts, config.seed, mode === "pdes" ? baseline : false,
      );
      setRemote({ runId: created.run_id, config, status: null, report: null });
      setRemoteRun(null);
      setNotice({
        kind: "info",
        text: `Started ${effectiveParts ===  1 ? "a single-worker campaign" : `a ${effectiveParts}-partition PDES campaign`} on ${coordinator}. The local model keeps playing until it completes.`,
      });
    } catch (cause) {
      const message = cause instanceof ApiError || cause instanceof Error ? cause.message : "Could not start the campaign.";
      setNotice({ kind: "error", text: `${/[.!?]$/.test(message) ? message : `${message}.`} Showing the local preview instead.` });
      setMode("local");
      setRemote(null);
    } finally {
      setSubmitting(false);
    }
  };

  const seek = (time: number) => {
    setClock(Math.max(0, Math.min(run.config.duration, time)));
    setPlaying(false);
  };

  const togglePlay = () => {
    if (clock >= run.config.duration) {
      setClock(0);
      setPlaying(true);
      return;
    }
    setPlaying((value) => !value);
  };

  const restart = () => {
    setClock(0);
    setPlaying(true);
  };

  const resetTuning = () => {
    setScale(scenario.defaultScale);
    setIntensity(scenario.defaultIntensity);
    setCapacity(scenario.defaultCapacity);
    setDefense(60);
    setClock(0);
    setPlaying(true);
  };

  return (
    <section className="page-content attack-content" aria-labelledby="attack-heading">
      <PageHeading
        id="attack-heading"
        back={{ href: "#/new", label: "New run" }}
        title="Attack campaign"
        lede="Run a large-scale cyber-attack against a model organisation, then scrub through it from first foothold to recovery. The campaign is deterministic: its seed replays it exactly, wherever it is computed."
        meta={<div className="attack-head-tags"><span className="attack-head-tag">{nextRunLabel}</span><SeedPlate seed={seed} /></div>}
      />

      <section className="attack-zone" aria-label="The campaign">
        <SectionTitle title="The campaign" note="Pick an attack, then tune its size and the defences" />
        <AttackConfigure
          kind={kind}
          scenario={scenario}
          scale={scale}
          intensity={intensity}
          capacity={capacity}
          defense={defense}
          seed={seed}
          onKind={chooseKind}
          onScale={setScale}
          onIntensity={setIntensity}
          onCapacity={setCapacity}
          onDefense={setDefense}
          onSeed={setSeed}
          onReset={resetTuning}
        />
      </section>

      <section className="attack-zone" aria-label="Where it runs">
        <AttackExecution
          mode={mode}
          pool={pool}
          coordinator={coordinator}
          parts={parts}
          baseline={baseline}
          plan={plan}
          planning={planning}
          submitting={submitting}
          remote={remote}
          effectiveParts={effectiveParts}
          healthyCount={healthyCount}
          maxParts={maxParts}
          onMode={chooseMode}
          onCoordinator={setCoordinator}
          onParts={setParts}
          onBaseline={setBaseline}
          onPreview={() => void previewPlan()}
          onRun={() => void runOnPool()}
        />
      </section>

      {notice && <Notice kind={notice.kind}>{notice.text}</Notice>}

      <section className="attack-zone" aria-label="Watch it unfold">
        <SectionTitle title="Watch it unfold" note="Select any asset on the map to inspect it; select an event or a phase to jump there" />
        <div className="attack-console" style={{ "--attack-accent": scenario.accent } as CSSProperties}>
          <AttackRuntime
            run={run}
            clock={clock}
            playing={playing}
            speed={speed}
            selectedId={selectedId}
            executionLabel={executionLabel}
            remoteRun={Boolean(remoteRun)}
            onSelect={setSelectedId}
            onSeek={seek}
            onTogglePlay={togglePlay}
            onRestart={restart}
            onSpeed={setSpeed}
          />
        </div>
      </section>

      <section className="attack-zone" aria-label="The impact">
        <SectionTitle title="The impact" note="Select a point on either chart to move the campaign there" />
        <AttackCharts run={run} clock={clock} onSeek={seek} />
      </section>
    </section>
  );
}
