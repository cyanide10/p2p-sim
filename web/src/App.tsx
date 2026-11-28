import { Activity, ChevronDown, CircleHelp, CircleX, Clock3, House, ListChecks, Network, Plus, RefreshCw, Server } from "lucide-react";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createApiClient } from "./api/client";
import { MOCK_SCENARIOS, type ClusterSnapshot, type GatewayConfig, type MockScenario, type RunCreated } from "./api/types";
import { NodeResources } from "./components/NodeResources";
import { PageErrorBoundary } from "./components/PageErrorBoundary";
import { EmptyState, LoadingState, Notice, PageHeading, SectionTitle, StatStrip } from "./components/PagePrimitives";
import { parseHash } from "./lib/format";
import { CONNECTION_LABEL, nextConnection, type ConnectionState } from "./lib/connection";
import { startPolling } from "./lib/poll";
import { navSection, redirectFor, runHref } from "./lib/routes";
import { poolUsage, pushHistory, type CpuSeries } from "./lib/resources";
import { AttackPage } from "./pages/AttackPage";
import { LaunchPage } from "./pages/LaunchPage";
import { HomePage, NewRunPage } from "./pages/HomePage";
import { NetworkPage } from "./pages/NetworkPage";
import { RunDetailPage } from "./pages/RunDetailPage";
import { RunsPage } from "./pages/RunsPage";
import { TrafficPage } from "./pages/TrafficPage";

const subscribeToHash = (callback: () => void) => {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
};

const getCurrentHash = () => window.location.hash || "#/";

function ClusterPage({
  scenario,
  mockEnabled,
}: {
  scenario: MockScenario;
  mockEnabled: boolean;
}) {
  const [snapshot, setSnapshot] = useState<ClusterSnapshot | null>(null);
  const [config, setConfig] = useState<GatewayConfig | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [manualState, setManualState] = useState<"idle" | "checking" | "done">("idle");
  const [matrixOpen, setMatrixOpen] = useState(false);
  const manualRefresh = useRef(false);
  // Recent CPU readings per node, for the sparklines. Browser-only; lost on reload.
  const [cpuHistory, setCpuHistory] = useState<Record<string, CpuSeries>>({});
  const client = useMemo(() => createApiClient(scenario), [scenario]);
  // A different (mock) scenario is a different pool: start the lines afresh.
  useEffect(() => setCpuHistory({}), [client]);

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      const manual = manualRefresh.current;
      try {
        const [nextConfig, nextSnapshot] = await Promise.all([
          client.getConfig(),
          client.getCluster(),
        ]);
        if (!active) return;
        setConfig(nextConfig);
        setSnapshot(nextSnapshot);
        setCpuHistory((history) => pushHistory(history, nextSnapshot.nodes));
        setError(null);
        if (manual) {
          manualRefresh.current = false;
          setManualState("done");
        }
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to load cluster data.");
        if (manual) {
          manualRefresh.current = false;
          setManualState("idle");
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    const stop = startPolling(refresh, 3000);
    return () => {
      active = false;
      stop();
    };
  }, [client, refreshKey]);

  // "Just checked" is a short-lived acknowledgement of the manual refresh;
  // the label returns to the 3 sec auto-poll wording afterwards.
  useEffect(() => {
    if (manualState !== "done") return;
    const timer = window.setTimeout(() => setManualState("idle"), 4000);
    return () => window.clearTimeout(timer);
  }, [manualState]);

  const nodes = snapshot?.nodes ?? [];
  const disagreement = nodes.some((observer) =>
    nodes.some((observed) => {
      const seen = observer.peers_seen[observed.id];
      return seen !== null && seen !== undefined && seen !== observed.healthy;
    }),
  );
  const lastUpdated = snapshot ? new Date(snapshot.updated_at).toLocaleTimeString() : "--";
  const healthyCount = nodes.filter((node) => node.healthy).length;
  const pool = poolUsage(nodes);

  // A disagreement is the one case where the matrix should not stay hidden:
  // it is the authoritative view of who sees whom differently.
  useEffect(() => {
    if (disagreement) setMatrixOpen(true);
  }, [disagreement]);

  return (
    <section className="page-content" aria-labelledby="cluster-heading">
      <PageHeading
        id="cluster-heading"
        eyebrow="POOL OVERVIEW"
        title="Cluster"
        lede="Live health and membership as observed across the node pool."
        actions={<>
          {mockEnabled && import.meta.env.DEV && (
            <label className="scenario-control">
              <span>Scenario</span>
              <select value={scenario} onChange={(event) => window.dispatchEvent(new CustomEvent("mock-scenario", { detail: event.target.value }))}>
                {MOCK_SCENARIOS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
            </label>
          )}
          <button
            className="icon-button"
            type="button"
            title="Refresh cluster"
            aria-label="Refresh cluster"
            onClick={() => {
              manualRefresh.current = true;
              setManualState("checking");
              setRefreshKey((value) => value + 1);
            }}
          >
            <RefreshCw size={17} />
          </button>
        </>}
      />

      {error && <Notice kind="error">{error}</Notice>}
      {disagreement && <Notice kind="warning">Nodes disagree about each other&rsquo;s health — possible partition.</Notice>}

      <StatStrip
        variant="summary"
        live
        items={[
          { label: "Healthy", value: healthyCount, small: ` / ${nodes.length}` },
          ...(pool.reporting > 0 ? [
            { label: "Slots busy", value: pool.slotsInUse, small: ` / ${pool.slotsTotal}` },
            ...(pool.cpuPercent !== null ? [{ label: "Pool CPU", value: `${pool.cpuPercent.toFixed(0)}%`, small: ` · ${pool.coresUsed.toFixed(1)} of ${Math.round(pool.cores)} cores` }] : []),
          ] : []),
          { label: "Last updated", value: <><Clock3 size={15} />{lastUpdated}</>, valueClassName: "time-value" },
        ]}
        extra={
          <span className={`refresh-state ${loading || manualState === "checking" ? "is-loading" : ""} ${manualState === "done" ? "is-checked" : ""}`}>
            <i />
            {manualState === "checking" ? "Checking now" : manualState === "done" ? "Just checked" : loading ? "Connecting" : "Auto refresh · 3 sec"}
          </span>
        }
      />

      {loading && !snapshot ? (
        <LoadingState>Connecting to cluster</LoadingState>
      ) : !snapshot ? (
        <EmptyState icon={<Network size={22} />} title="Cluster data unavailable"><span>Check the gateway connection and try again.</span></EmptyState>
      ) : (
        <>
          <SectionTitle title="Nodes" note={`${config?.peers.length ?? nodes.length} configured`} />
          <div className="node-grid">
            {nodes.map((node) => (
              <article className={`node-row ${node.healthy ? "" : "node-row-down"}`} key={node.id}>
                <div className="node-identity">
                  <span className={`health-dot ${node.healthy ? "healthy" : "unhealthy"}`} aria-hidden="true" />
                  <div><strong>{node.id}</strong><span>{node.url}</span></div>
                </div>
                {/* Each node reports its own health, so only a mismatched identity is worth showing. */}
                <div className="node-observer">{node.observer_id && node.observer_id !== node.id ? <span className="muted" title="This address answered with a different node ID; check peers.yaml">Answers as {node.observer_id}</span> : null}</div>
                <div className="node-latency">{node.latency_ms === null ? "--" : `${node.latency_ms} ms`}</div>
                <div className={`health-label ${node.healthy ? "text-healthy" : "text-unhealthy"}`}>
                  {node.healthy ? <Activity size={15} /> : <CircleX size={15} />}
                  {node.healthy ? "Healthy" : "Unreachable"}
                </div>
                {node.healthy && node.resources && <NodeResources usage={node.resources} cpuHistory={cpuHistory[node.id]?.values ?? []} />}
                {node.error && <div className="node-error"><CircleHelp size={14} />{node.error}</div>}
              </article>
            ))}
          </div>

          <SectionTitle
            className="matrix-title"
            title="Who sees whom"
            note={<p>Rows are observers; columns are the observed nodes.</p>}
            action={
              <button
                className="disclosure-toggle"
                type="button"
                aria-expanded={matrixOpen}
                aria-controls="peer-health-matrix"
                onClick={() => setMatrixOpen((open) => !open)}
              >
                {matrixOpen ? "Hide matrix" : "Show matrix"}
                <ChevronDown size={14} className={matrixOpen ? "is-open" : ""} />
              </button>
            }
          />
          <div className="matrix-frame" id="peer-health-matrix" hidden={!matrixOpen}>
            <table className="peer-matrix">
              <caption className="sr-only">Peer health observations by node</caption>
              <thead><tr><th scope="col">Observer</th>{nodes.map((node) => <th scope="col" key={node.id}>{node.id}</th>)}</tr></thead>
              <tbody>{nodes.map((observer) => (
                <tr key={observer.id}>
                  <th scope="row">{observer.id}</th>
                  {nodes.map((observed) => {
                    const seen = observer.peers_seen[observed.id];
                    const state = seen === true ? "up" : seen === false ? "down" : "unknown";
                    return <td key={observed.id}><span className={`matrix-state ${state}`}><i />{state === "up" ? "Up" : state === "down" ? "Down" : "Unknown"}</span></td>;
                  })}
                </tr>
              ))}</tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

function App() {
  const hash = useSyncExternalStore(subscribeToHash, getCurrentHash, () => "#/");
  const mockEnabled = import.meta.env.VITE_USE_MOCK !== "false";
  const [scenario, setScenario] = useState<MockScenario>("happy-path");
  const [connection, setConnection] = useState<ConnectionState>("connecting");

  // The sidebar's connection line reflects real health checks, not the build mode.
  useEffect(() => {
    if (mockEnabled) return;
    const client = createApiClient("happy-path");
    let failures = 0;
    return startPolling(async () => {
      let ok = true;
      try {
        await client.getHealth();
      } catch {
        ok = false;
      }
      const next = nextConnection(failures, ok);
      failures = next.failures;
      setConnection(next.state);
    }, 5000);
  }, [mockEnabled]);

  useEffect(() => {
    const changeScenario = (event: Event) => {
      const selected = (event as CustomEvent<string>).detail;
      if (MOCK_SCENARIOS.some((item) => item.id === selected)) setScenario(selected as MockScenario);
    };
    window.addEventListener("mock-scenario", changeScenario);
    return () => window.removeEventListener("mock-scenario", changeScenario);
  }, []);

  const { route: activeRoute, id: routeId, query } = parseHash(hash);
  const section = navSection(activeRoute);

  // Old addresses (#/live, #/report, #/launch, ...) move to their new homes.
  const redirect = redirectFor(activeRoute, routeId, query);
  useEffect(() => {
    if (redirect) window.location.replace(redirect);
  }, [redirect]);

  // "2 running" in the top bar answers "is my run still going?" from any page.
  const [runningCount, setRunningCount] = useState(0);
  useEffect(() => {
    const client = createApiClient(scenario);
    return startPolling(async () => {
      try {
        const list = await client.listRuns(50, 0);
        setRunningCount(list.runs.filter((run) => run.state === "running").length);
      } catch {
        setRunningCount(0);
      }
    }, 5000);
  }, [scenario]);

  const handleRunStarted = (run: RunCreated) => {
    window.location.hash = runHref(run.run_id, "live");
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#/" aria-label="p2p-sim home"><span className="brand-mark"><Network size={19} /></span><span>p2p<span className="brand-dot">.</span>sim</span></a>
        <nav className="primary-nav" aria-label="Primary navigation">
          <a className={section === "home" ? "active" : ""} aria-current={section === "home" ? "page" : undefined} href="#/"><House size={17} /><span>Home</span></a>
          <a className={section === "new" ? "active" : ""} aria-current={section === "new" ? "page" : undefined} href="#/new"><Plus size={17} /><span>New run</span></a>
          <a className={section === "runs" ? "active" : ""} aria-current={section === "runs" ? "page" : undefined} href="#/runs"><ListChecks size={17} /><span>Runs</span></a>
          <a className={section === "cluster" ? "active" : ""} aria-current={section === "cluster" ? "page" : undefined} href="#/cluster"><Server size={17} /><span>Cluster</span></a>
        </nav>
        <div className="sidebar-footer" role="status">
          <span className={`connection-indicator is-${mockEnabled ? "connected" : connection}`} aria-hidden="true" />
          {mockEnabled ? "Mock environment" : CONNECTION_LABEL[connection]}
          {mockEnabled && <span className="version-tag">DEV</span>}
        </div>
      </aside>
      <main className="main-area">
        <header className="topbar">
          <span>Distributed simulation on a pool of nodes</span>
          {runningCount > 0
            ? <a className="running-chip" href="#/runs?state=running"><span className="running-dot" aria-hidden="true" />{runningCount} running</a>
            : <span className="topbar-right">{mockEnabled ? "LOCAL PREVIEW" : "Idle"}</span>}
        </header>
        <PageErrorBoundary key={`${activeRoute}/${routeId ?? ""}`}>
        {redirect ? <section className="page-content"><LoadingState>Opening</LoadingState></section>
          : activeRoute === "home" ? <HomePage scenario={scenario} />
          : activeRoute === "new" && !routeId ? <NewRunPage />
          : activeRoute === "new" && routeId === "queue" ? <LaunchPage key={query.get("resubmit") ?? "new"} scenario={scenario} onStarted={handleRunStarted} resubmitRunId={query.get("resubmit")} />
          : activeRoute === "new" && routeId === "network" ? <NetworkPage scenario={scenario} focus={query.get("focus")} />
          : activeRoute === "new" && routeId === "attack" ? <AttackPage scenario={scenario} />
          : activeRoute === "sandbox" && routeId === "queue" ? <TrafficPage scenario={scenario} mockEnabled={mockEnabled} />
          : activeRoute === "runs" && !routeId ? <RunsPage scenario={scenario} filterState={query.get("state")} />
          : activeRoute === "runs" && routeId ? <RunDetailPage runId={routeId} tab={query.get("tab") === "live" ? "live" : query.get("tab") === "results" ? "results" : null} scenario={scenario} mockEnabled={mockEnabled} />
          : activeRoute === "cluster" ? <ClusterPage scenario={scenario} mockEnabled={mockEnabled} />
          : <section className="page-content"><EmptyState icon={<CircleHelp size={22} />} title="There is no page at this address"><span>It may be from an older version of the app.</span><a href="#/">Go to Home</a><a href="#/runs">See all runs</a></EmptyState></section>}
        </PageErrorBoundary>
      </main>
    </div>
  );
}

export { App };