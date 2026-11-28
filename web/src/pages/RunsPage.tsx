import { ChevronRight, ListChecks, Plus } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { createApiClient } from "../api/client";
import type { MockScenario, RunRecord, RunState } from "../api/types";
import { EmptyState, LoadingState, Notice, PageHeading } from "../components/PagePrimitives";
import { StateBadge } from "../components/RunBits";
import { startPolling } from "../lib/poll";
import { NEW_RUN_HREF, runHref } from "../lib/routes";
import { KIND_LABEL, runHeadline, runKind, runSummary, runTitle, type RunKind } from "../lib/runs";

const PAGE = 25;

/** One row per stored run, newest first; the way back to any earlier result. */
export function RunsPage({ scenario, filterState }: { scenario: MockScenario; filterState: string | null }) {
  const api = useMemo(() => createApiClient(scenario), [scenario]);
  const [runs, setRuns] = useState<RunRecord[] | null>(null);
  const [total, setTotal] = useState(0);
  const [limit, setLimit] = useState(PAGE);
  const [error, setError] = useState<string | null>(null);
  const [kind, setKind] = useState<RunKind | "all">("all");
  const [state, setState] = useState<RunState | "all">(
    filterState === "running" || filterState === "complete" || filterState === "failed" ? filterState : "all",
  );

  // Refresh while the page is open, so running rows move to finished on their own.
  useEffect(() => {
    let active = true;
    const stop = startPolling(async () => {
      try {
        const list = await api.listRuns(limit, 0);
        if (!active) return;
        setRuns(list.runs);
        setTotal(list.total);
        setError(null);
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Could not load runs.");
      }
    }, 4000);
    return () => { active = false; stop(); };
  }, [api, limit]);

  const shown = (runs ?? []).filter((run) => (kind === "all" || runKind(run) === kind) && (state === "all" || run.state === state));

  return (
    <section className="page-content" aria-labelledby="runs-heading">
      <PageHeading
        id="runs-heading"
        eyebrow="HISTORY"
        title="Runs"
        lede="Every simulation started on this gateway, newest first. Open one to watch it or read its results."
        actions={<a className="primary-button heading-cta" href="#/new"><Plus size={16} />New run</a>}
      />
      {error && <Notice kind="error">{error}</Notice>}

      <div className="runs-filters" role="group" aria-label="Filter runs">
        <label className="filter-field"><span>Kind</span>
          <select value={kind} onChange={(event) => setKind(event.target.value as RunKind | "all")}>
            <option value="all">All kinds</option>
            {(Object.keys(KIND_LABEL) as RunKind[]).map((value) => <option key={value} value={value}>{KIND_LABEL[value]}</option>)}
          </select>
        </label>
        <label className="filter-field"><span>Status</span>
          <select value={state} onChange={(event) => setState(event.target.value as RunState | "all")}>
            <option value="all">Any status</option>
            <option value="running">Running</option>
            <option value="complete">Finished</option>
            <option value="failed">Failed</option>
            <option value="coordinator_lost">Lost contact</option>
          </select>
        </label>
        <span className="runs-count">{runs ? `${shown.length} shown · ${total} stored` : ""}</span>
      </div>

      {runs === null && !error ? (
        <LoadingState>Loading runs</LoadingState>
      ) : runs !== null && runs.length === 0 ? (
        <EmptyState icon={<ListChecks size={22} />} title="No runs yet">
          <span>Start one from New run, or try a ready-made example on the Home page.</span>
          <a href={NEW_RUN_HREF.queue}>Start a queue batch</a>
        </EmptyState>
      ) : (
        <ul className="run-list">
          {shown.map((run) => {
            const headline = runHeadline(run.report);
            return (
              <li key={run.run_id}>
                <a className="run-row" href={runHref(run.run_id)}>
                  <span className="run-row-main">
                    <strong>{runTitle(run)}</strong>
                    <span>{runSummary(run)} · node in charge: {run.coordinator}</span>
                  </span>
                  <span className="run-row-result">{headline ?? (run.state === "running" ? "In progress" : "")}</span>
                  <StateBadge state={run.state} />
                  <ChevronRight size={18} aria-hidden="true" className="run-row-chevron" />
                </a>
              </li>
            );
          })}
          {shown.length === 0 && <li className="run-list-empty">No runs match these filters.</li>}
        </ul>
      )}
      {runs !== null && runs.length < total && (
        <button type="button" className="ghost-button runs-more" onClick={() => setLimit((value) => value + PAGE)}>Show older runs</button>
      )}
    </section>
  );
}
