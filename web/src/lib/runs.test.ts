import { describe, expect, it } from "vitest";
import type { RunRecord, RunReport } from "../api/types";
import { runHeadline, runKind, runSummary, runTitle } from "./runs";

const record = (params: Partial<RunRecord["params"]>) =>
  ({ params: { replications: 60, lambda: 0.8, mu: 1, ...params }, created_at: "2026-11-28T13:01:00Z" }) as RunRecord;

describe("runs", () => {
  it("names runs by kind and start time", () => {
    expect(runKind(record({}))).toBe("queue");
    expect(runKind(record({ kind: "pdes" }))).toBe("pdes");
    expect(runTitle(record({ kind: "network" }))).toMatch(/^Network batch · /);
  });

  it("summarises what was run", () => {
    expect(runSummary(record({}))).toBe("60 runs · arrivals 0.8, service 1");
    expect(runSummary(record({ kind: "pdes", parts: 3 }))).toBe("1 network split 3 ways");
  });

  it("gives a one-line result", () => {
    expect(runHeadline({ verdict: "PASS" } as RunReport)).toBe("Matches theory");
    expect(runHeadline({ verdict: "FAIL" } as RunReport)).toBe("Does not match theory");
    expect(runHeadline({ kind: "pdes", state: "complete", results_identical: true, speedup: 1.84 } as RunReport)).toBe("Identical to one node · 1.84× speed");
    expect(runHeadline({ kind: "attack", state: "failed" } as RunReport)).toBe("Failed");
    expect(runHeadline(null)).toBeNull();
  });
});
