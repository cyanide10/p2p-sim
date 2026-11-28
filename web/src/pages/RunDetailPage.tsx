import { Activity, ChartColumn, ChevronLeft } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { createApiClient } from "../api/client";
import type { MockScenario, RunRecord } from "../api/types";
import { Notice } from "../components/PagePrimitives";
import { startPolling } from "../lib/poll";
import { runHref, type RunTab } from "../lib/routes";
import { runTitle } from "../lib/runs";
import { LivePage } from "./LivePage";
import { ReportPage } from "./ReportPage";

/**
 * One page per run, with a Live tab (progress, while it runs) and a Results
 * tab (the report). Without a tab in the address it opens on Live for a
 * running run and on Results otherwise, and it moves from Live to Results by
 * itself when the run finishes.
 */
export function RunDetailPage({ runId, tab, scenario, mockEnabled }: {
  runId: string;
  tab: RunTab | null;
  scenario: MockScenario;
  mockEnabled: boolean;
}) {
  const api = useMemo(() => createApiClient(scenario), [scenario]);
  const [record, setRecord] = useState<RunRecord | null>(null);
  const [justFinished, setJustFinished] = useState(false);
  const lastState = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    const stop = startPolling(async () => {
      const next = await api.getRun(runId);
      if (!active) return;
      setRecord(next);
      // Seen running, now done: show the results.
      if (lastState.current === "running" && next.state !== "running" && (tab ?? "live") === "live") {
        setJustFinished(true);
        window.location.replace(runHref(runId, "results"));
      }
      lastState.current = next.state;
    }, 2000);
    return () => { active = false; stop(); };
  }, [api, runId, tab]);

  const current: RunTab = tab ?? (record ? (record.state === "running" ? "live" : "results") : "live");

  return (
    <div className="run-detail">
      <nav className="run-detail-bar" aria-label="Run">
        <a className="run-back" href="#/runs"><ChevronLeft size={16} />Runs</a>
        <span className="run-detail-title">{record ? runTitle(record) : "Run"}</span>
        <div className="run-tabs" role="tablist" aria-label="Run views">
          <a role="tab" aria-selected={current === "live"} className={current === "live" ? "active" : ""} href={runHref(runId, "live")}>
            <Activity size={15} />Live
          </a>
          <a role="tab" aria-selected={current === "results"} className={current === "results" ? "active" : ""} href={runHref(runId, "results")}>
            <ChartColumn size={15} />Results
          </a>
        </div>
      </nav>
      {justFinished && current === "results" && (
        <div className="run-detail-notice"><Notice kind="info">The run finished; showing its results.</Notice></div>
      )}
      <div role="tabpanel">
        {current === "live"
          ? <LivePage key={`live-${runId}`} runId={runId} scenario={scenario} mockEnabled={mockEnabled} />
          : <ReportPage key={`results-${runId}`} runId={runId} scenario={scenario} />}
      </div>
    </div>
  );
}
