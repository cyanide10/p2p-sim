import { Projector } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { createApiClient } from "./api/client";
import { MOCK_SCENARIOS, type MockScenario, type RunCreated } from "./api/types";
import { PageErrorBoundary } from "./components/PageErrorBoundary";
import { EmptyState, LoadingState } from "./components/PagePrimitives";
import { Lamp } from "./components/Signals";
import { CONNECTION_LABEL, nextConnection, type ConnectionState } from "./lib/connection";
import { parseHash } from "./lib/format";
import { startPolling } from "./lib/poll";
import { navSection, redirectFor, runHref, type NavSection } from "./lib/routes";
import { AttackPage } from "./pages/AttackPage";
import { ComparePage } from "./pages/ComparePage";
import { HelpPage } from "./pages/HelpPage";
import { HomePage, NewRunPage } from "./pages/HomePage";
import { LaunchPage } from "./pages/LaunchPage";
import { NetworkPage } from "./pages/NetworkPage";
import { NodesPage } from "./pages/NodesPage";
import { RunDetailPage } from "./pages/RunDetailPage";
import { RunsPage } from "./pages/RunsPage";
import { TrafficPage } from "./pages/TrafficPage";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Hint } from "./components/Hint";

const subscribeToHash = (callback: () => void) => {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
};

const getCurrentHash = () => window.location.hash || "#/";

const NAV: Array<{ section: NavSection; href: string; label: string }> = [
  { section: "home", href: "#/", label: "Overview" },
  { section: "new", href: "#/new", label: "New run" },
  { section: "runs", href: "#/runs", label: "Runs" },
  { section: "cluster", href: "#/cluster", label: "Nodes" },
  { section: "help", href: "#/help", label: "Guide" },
];

/** Three equal stations on a ring: the pool, with no permanent coordinator. */
function BrandMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="11" className="brand-ring" />
      <circle cx="16" cy="5" r="4.2" className="brand-node" />
      <circle cx="25.5" cy="21.5" r="4.2" className="brand-node" />
      <circle cx="6.5" cy="21.5" r="4.2" className="brand-node" />
    </svg>
  );
}

function App() {
  const hash = useSyncExternalStore(subscribeToHash, getCurrentHash, () => "#/");
  const mockEnabled = import.meta.env.VITE_USE_MOCK !== "false";
  const [scenario, setScenario] = useState<MockScenario>("happy-path");
  const [connection, setConnection] = useState<ConnectionState>("connecting");

  // Projector mode enlarges type and chart strokes. Remembered per browser;
  // storage can be unavailable (private mode), so every access is guarded.
  const [presentation, setPresentation] = useState(() => {
    try { return localStorage.getItem("p2p-presentation") === "1"; } catch { return false; }
  });
  useEffect(() => {
    document.documentElement.classList.toggle("presentation", presentation);
    try { localStorage.setItem("p2p-presentation", presentation ? "1" : "0"); } catch { /* not persisted */ }
  }, [presentation]);

  // The connection lamp reflects real health checks, not the build mode.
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

  // "2 running" answers "is my run still going?" from any page.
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

  // The tab title follows the page, so several open tabs stay tellable apart.
  useEffect(() => {
    const names: Record<string, string> = { home: "Overview", new: "New run", runs: "Runs", cluster: "Nodes", help: "Guide" };
    document.title = `${section ? names[section] : "p2p-sim"} · p2p-sim`;
  }, [section]);

  const handleRunStarted = (run: RunCreated) => {
    window.location.hash = runHref(run.run_id, "live");
  };

  const connectionTone = mockEnabled ? "clear" : connection === "connected" ? "clear" : connection === "unreachable" ? "danger" : "caution";

  return (
    <TooltipProvider delayDuration={250}>
    <div className="app-shell">
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="topbar">
        <a className="brand" href="#/" aria-label="p2p-sim overview"><BrandMark /><span translate="no">p2p-sim</span></a>
        <nav className="primary-nav" aria-label="Primary">
          {NAV.map((item) => (
            <a key={item.section} href={item.href} className={section === item.section ? "is-active" : ""}
              aria-current={section === item.section ? "page" : undefined}>{item.label}</a>
          ))}
        </nav>
        <div className="topbar-status">
          {runningCount > 0 && (
            <a className="running-link" href="#/runs?state=running">
              <Lamp tone="active" pulse />{runningCount} running
            </a>
          )}
          <span className="connection" role="status">
            <Lamp tone={connectionTone} />
            {mockEnabled ? "Mock data" : CONNECTION_LABEL[connection]}
          </span>
          <Hint label="Larger text and heavier chart lines for a projector">
            <button className={`projector-toggle${presentation ? " is-on" : ""}`} type="button" aria-pressed={presentation}
              onClick={() => setPresentation((on) => !on)}>
              <Projector size={16} aria-hidden="true" /><span>Projector</span>
            </button>
          </Hint>
        </div>
      </header>
      <main className="main-area" id="main" tabIndex={-1}>
        <PageErrorBoundary key={`${activeRoute}/${routeId ?? ""}`}>
          {redirect ? <section className="page-content"><LoadingState>Opening</LoadingState></section>
            : activeRoute === "home" ? <HomePage scenario={scenario} />
            : activeRoute === "new" && !routeId ? <NewRunPage />
            : activeRoute === "new" && routeId === "queue" ? <LaunchPage key={query.toString() || "new"} scenario={scenario} onStarted={handleRunStarted} resubmitRunId={query.get("resubmit")} query={query} />
            : activeRoute === "new" && routeId === "network" ? <NetworkPage key={query.toString()} scenario={scenario} focus={query.get("focus")} sample={query.get("sample")} initialSeed={query.get("seed")} />
            : activeRoute === "new" && routeId === "attack" ? <AttackPage scenario={scenario} />
            : activeRoute === "sandbox" && routeId === "queue" ? <TrafficPage key={query.toString()} scenario={scenario} mockEnabled={mockEnabled} query={query} />
            : activeRoute === "runs" && !routeId ? <RunsPage scenario={scenario} filterState={query.get("state")} />
            : activeRoute === "runs" && routeId ? <RunDetailPage runId={routeId} tab={query.get("tab") === "live" ? "live" : query.get("tab") === "results" ? "results" : null} scenario={scenario} mockEnabled={mockEnabled} />
            : activeRoute === "cluster" ? <NodesPage scenario={scenario} mockEnabled={mockEnabled} />
            : activeRoute === "help" ? <HelpPage />
            : activeRoute === "compare" ? <ComparePage scenario={scenario} ids={query.get("ids")?.split(",").filter(Boolean) ?? []} />
            : <section className="page-content"><EmptyState title="There is no page at this address"><span>It may be from an older version of the app.</span><a href="#/">Go to the overview</a><a href="#/runs">See all runs</a></EmptyState></section>}
        </PageErrorBoundary>
      </main>
    </div>
    </TooltipProvider>
  );
}

export { App };
