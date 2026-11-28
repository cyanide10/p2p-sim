import type { MetricComparison, NodeReport } from "../api/types";

const fmt = (v: number) => (Math.abs(v) >= 100 ? v.toFixed(0) : v.toPrecision(3));

function line(name: string, m: MetricComparison): string {
  return `${name} averaged ${fmt(m.mean)} against a predicted ${fmt(m.theoretical)} (${m.rel_error_pct.toFixed(1)}% off)`;
}

/**
 * A plain-language verdict for an M/M/1 report, built from the same
 * comparisons the node used. The node's own verdict_detail ("theoretical W in
 * CI: true") stays available as technical detail.
 */
export function verdictSentence(report: Pick<NodeReport, "verdict" | "mean_wait_time" | "mean_queue_length">): string {
  const metrics: [string, MetricComparison | null][] = [
    ["Time in system", report.mean_wait_time],
    ["Number in system", report.mean_queue_length],
  ];
  const present = metrics.filter((entry): entry is [string, MetricComparison] => entry[1] !== null);
  if (report.verdict === "PENDING" || present.length === 0) return "Results are still coming in.";
  const tolerance = present[0][1].tolerance_pct;
  if (report.verdict === "PASS") {
    return `Matches queueing theory. ${present.map(([name, m]) => line(name, m)).join("; ")}, all within the ${tolerance}% allowed.`;
  }
  const off = present.filter(([, m]) => !m.within_tolerance);
  const shown = off.length ? off : present;
  return `Does not match queueing theory. ${shown.map(([name, m]) => line(name, m)).join("; ")}, more than the ${tolerance}% allowed. Longer runs or more of them usually narrow the gap.`;
}
