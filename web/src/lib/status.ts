import type { NodeStatus, RunReport, RunStatus } from "../api/types";

/**
 * The replication counts of a batch status, or null for a partitioned run.
 * M/M/1 batches report no `kind`; network batches report `kind: "network"`
 * with the same counts. Only PDES and attack runs use a different shape.
 */
export function batchStatus(status: RunStatus | null): NodeStatus | null {
  if (!status) return null;
  if (!("kind" in status) || status.kind === "network") return status as NodeStatus;
  return null;
}

/** How often a report that is still running is fetched again, in ms. */
export const LIVE_REPORT_MS = 3000;

/**
 * Whether a report is a provisional one from a run still in progress, so
 * fetching it again gives fresher numbers. Batches rebuild their estimates
 * from every copy finished so far on each request.
 */
export function reportStillRunning(report: RunReport | null): boolean {
  if (!report) return false;
  const r = report as { state?: string; verdict?: string };
  return r.state === "running" || r.verdict === "PENDING";
}
