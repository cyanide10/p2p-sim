import { ArrowRight, ChevronRight, Network, Play, RadioTower, Share2, ShieldAlert, SplitSquareHorizontal, Waypoints } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { createApiClient } from "../api/client";
import type { MockScenario, RunRecord } from "../api/types";
import { Notice, SectionTitle } from "../components/PagePrimitives";
import { StateBadge } from "../components/RunBits";
import { startPolling } from "../lib/poll";
import { NEW_RUN_HREF, runHref } from "../lib/routes";
import { runHeadline, runSummary, runTitle } from "../lib/runs";

/** Ready-made starting points: one click to a filled-in form. */
export const SAMPLES = [
  {
    href: NEW_RUN_HREF.queue,
    icon: <Waypoints size={20} />,
    title: "A queue at 80% load",
    text: "100 runs of a single-server queue spread over the nodes, checked against the formula.",
  },
  {
    href: NEW_RUN_HREF.network,
    icon: <Share2 size={20} />,
    title: "A regional ISP network",
    text: "23 routers and hosts with changing traffic and link failures. Watch it live or average many runs.",
  },
  {
    href: `${NEW_RUN_HREF.network}?focus=split`,
    icon: <SplitSquareHorizontal size={20} />,
    title: "One network split across nodes",
    text: "Each node simulates one region of the same network; the result must match a single node exactly.",
  },
  {
    href: NEW_RUN_HREF.liveQueue,
    icon: <RadioTower size={20} />,
    title: "Watch packets queue up",
    text: "One router simulated in real time on a node. Best for showing the idea in a minute.",
  },
] as const;

export function HomePage({ scenario }: { scenario: MockScenario }) {
  const api = useMemo(() => createApiClient(scenario), [scenario]);
  const [runs, setRuns] = useState<RunRecord[] | null>(null);
  const [healthy, setHealthy] = useState<{ up: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const stop = startPolling(async () => {
      try {
        const [list, cluster] = await Promise.all([api.listRuns(8, 0), api.getCluster()]);
        if (!active) return;
        setRuns(list.runs);
        setHealthy({ up: cluster.nodes.filter((node) => node.healthy).length, total: cluster.nodes.length });
        setError(null);
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Could not reach the gateway.");
      }
    }, 4000);
    return () => { active = false; stop(); };
  }, [api]);

  const running = (runs ?? []).filter((run) => run.state === "running");
  const recent = (runs ?? []).filter((run) => run.state !== "running").slice(0, 5);

  return (
    <section className="page-content home" aria-labelledby="home-heading">
      <div className="home-hero">
        <div>
          <h1 id="home-heading">Run simulations across a pool of machines</h1>
          <p className="lede">
            p2p-sim spreads discrete-event simulations over several worker nodes, shows them as they run, and checks
            the results against theory or against a single machine.
          </p>
        </div>
        <a className="primary-button home-cta" href="#/new"><Play size={16} fill="currentColor" />Start a run</a>
      </div>

      {error && <Notice kind="error">{error}</Notice>}

      <SectionTitle title="Try an example" note="Each opens a ready-to-run form" />
      <div className="sample-grid">
        {SAMPLES.map((sample) => (
          <a key={sample.title} className="sample-card" href={sample.href}>
            <span className="sample-icon" aria-hidden="true">{sample.icon}</span>
            <strong>{sample.title}</strong>
            <span>{sample.text}</span>
            <span className="sample-go">Open<ArrowRight size={14} /></span>
          </a>
        ))}
      </div>

      {running.length > 0 && (
        <>
          <SectionTitle title="Running now" />
          <RunList runs={running} />
        </>
      )}

      <SectionTitle title="Recent runs" action={<a className="section-link" href="#/runs">All runs<ChevronRight size={14} /></a>} />
      {runs === null ? <p className="muted">Loading…</p>
        : recent.length === 0 ? <p className="home-empty">No finished runs yet. Pick an example above to make the first one.</p>
          : <RunList runs={recent} />}

      <a className="cluster-strip" href="#/cluster">
        <Network size={18} />
        {healthy ? <span><strong>{healthy.up} of {healthy.total}</strong> nodes healthy</span> : <span>Checking the nodes…</span>}
        <span className="section-link">Cluster<ChevronRight size={14} /></span>
      </a>
    </section>
  );
}

function RunList({ runs }: { runs: RunRecord[] }) {
  return (
    <ul className="run-list">
      {runs.map((run) => (
        <li key={run.run_id}>
          <a className="run-row" href={runHref(run.run_id)}>
            <span className="run-row-main"><strong>{runTitle(run)}</strong><span>{runSummary(run)}</span></span>
            <span className="run-row-result">{runHeadline(run.report) ?? (run.state === "running" ? "In progress" : "")}</span>
            <StateBadge state={run.state} />
            <ChevronRight size={18} aria-hidden="true" className="run-row-chevron" />
          </a>
        </li>
      ))}
    </ul>
  );
}

/** The New run chooser: what each kind of run shows and whether it uses the nodes. */
export function NewRunPage() {
  const kinds = [
    { href: NEW_RUN_HREF.queue, icon: <Waypoints size={22} />, title: "Queue batch", shows: "Many runs of a single-server (M/M/1) queue, averaged and compared with the formula.", cluster: "Uses all nodes" },
    { href: NEW_RUN_HREF.network, icon: <Share2 size={22} />, title: "Network", shows: "Draw a packet network with traffic and failures. Watch one run live, average many, or split one across nodes.", cluster: "Uses all nodes" },
    { href: NEW_RUN_HREF.attack, icon: <ShieldAlert size={22} />, title: "Attack campaign", shows: "A cyber-attack against a model organisation, from first foothold to recovery.", cluster: "In the browser or on the nodes" },
    { href: NEW_RUN_HREF.liveQueue, icon: <RadioTower size={22} />, title: "Live queue", shows: "One router simulated in real time on a node, packet by packet. Not stored as a run.", cluster: "Uses one node" },
  ];
  return (
    <section className="page-content" aria-labelledby="new-heading">
      <div className="page-heading">
        <div>
          <p className="eyebrow">NEW RUN</p>
          <h1 id="new-heading">What do you want to simulate?</h1>
          <p className="lede">Each choice opens a form with sensible values already filled in.</p>
        </div>
      </div>
      <div className="chooser-grid">
        {kinds.map((kind) => (
          <a key={kind.title} className="chooser-card" href={kind.href}>
            <span className="sample-icon" aria-hidden="true">{kind.icon}</span>
            <strong>{kind.title}</strong>
            <span>{kind.shows}</span>
            <span className="chooser-tag">{kind.cluster}</span>
          </a>
        ))}
      </div>
    </section>
  );
}
