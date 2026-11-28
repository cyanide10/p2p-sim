import { describe, expect, it } from "vitest";
import type { MetricComparison } from "../api/types";
import { verdictSentence } from "./verdict";

const metric = (mean: number, theoretical: number, ok = true): MetricComparison => ({
  n: 60, mean, stddev: 0.1, ci95_low: mean - 0.1, ci95_high: mean + 0.1, ci95_half_width: 0.1, theoretical,
  rel_error_pct: Math.abs(mean - theoretical) / theoretical * 100, tolerance_pct: 10, within_tolerance: ok, theoretical_in_ci: ok,
});

describe("verdictSentence", () => {
  it("says a passing run matches theory, with the numbers, and no raw booleans", () => {
    const text = verdictSentence({ verdict: "PASS", mean_wait_time: metric(5.165, 5), mean_queue_length: metric(4.15, 4) });
    expect(text).toBe("Matches queueing theory. Time in system averaged 5.17 against a predicted 5.00 (3.3% off); Number in system averaged 4.15 against a predicted 4.00 (3.8% off), all within the 10% allowed.");
    expect(text).not.toMatch(/true|false|CI/);
  });

  it("names only the metric that missed when a run fails", () => {
    const text = verdictSentence({ verdict: "FAIL", mean_wait_time: metric(6, 5, false), mean_queue_length: metric(4.1, 4) });
    expect(text).toContain("Does not match queueing theory. Time in system averaged 6.00 against a predicted 5.00 (20.0% off)");
    expect(text).not.toContain("Number in system");
  });

  it("handles a pending report", () => {
    expect(verdictSentence({ verdict: "PENDING", mean_wait_time: null, mean_queue_length: null })).toBe("Results are still coming in.");
  });
});
