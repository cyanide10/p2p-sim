import { isNetworkScenario, type RunList, type RunRecord, type RunReport } from "../api/types";
import { parseScenario } from "./network";

/*
 * The gateway stores a network/PDES scenario as it was submitted, and the
 * node echoes it back in network and PDES reports. The node accepts
 * scenarios without node positions, flow patterns or events (the simulator
 * defaults them), so a run started from the API rather than the GUI can lack
 * fields the pages read. These helpers fill in the same defaults used for
 * imported files (parseScenario) at the point data enters the GUI.
 */

/** Normalizes the scenario a network or PDES report carries; other reports pass through. */
export function normalizeReport(report: RunReport): RunReport {
  if (!report || !("scenario" in report) || !isNetworkScenario(report.scenario as never)) return report;
  const scenario = parseScenario(report.scenario);
  return scenario ? ({ ...report, scenario } as RunReport) : report;
}

/**
 * Normalizes a run record's scenario and stored report. A network scenario
 * that cannot be read is dropped; the pages then show the run without its
 * network view.
 */
export function normalizeRecord(record: RunRecord): RunRecord {
  let next = record;
  const scenario = record.params?.scenario;
  if (scenario !== undefined && isNetworkScenario(scenario)) {
    next = { ...next, params: { ...next.params, scenario: parseScenario(scenario) ?? undefined } };
  }
  if (record.report) {
    const report = normalizeReport(record.report);
    if (report !== record.report) next = { ...next, report };
  }
  return next;
}

export function normalizeRunList(list: RunList): RunList {
  return { ...list, runs: list.runs.map(normalizeRecord) };
}
