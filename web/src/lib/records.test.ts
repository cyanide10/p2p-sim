import { describe, expect, it } from "vitest";
import type { RunRecord, RunReport } from "../api/types";
import { playbackSpeeds } from "./network";
import { normalizeRecord, normalizeReport } from "./records";

// A PDES run submitted straight to the API: valid for the simulator, which
// defaults missing patterns to constant traffic, but missing the GUI fields.
const wire = {
  run_id: "r", batch_id: "pdes-node-1-x", coordinator: "node-1", created_at: "2026-11-24T17:48:06Z",
  state: "complete", status: null, report: null,
  params: {
    kind: "pdes", parts: 3, base_seed: 12345,
    scenario: {
      duration: 100,
      nodes: [{ id: "h1", kind: "host" }, { id: "r1", kind: "router" }, { id: "h2", kind: "host" }],
      links: [{ id: "a", a: "h1", b: "r1" }, { id: "b", a: "r1", b: "h2" }],
      flows: [{ id: "f", src: "h1", dst: "h2", rate: 20 }],
    },
  },
} as unknown as RunRecord;

describe("normalizeRecord", () => {
  it("fills in the defaults a stored network scenario may omit", () => {
    const record = normalizeRecord(wire);
    const scenario = record.params.scenario as { flows: { pattern: { type: string } }[]; nodes: { x: number; y: number }[]; events: unknown[] };
    expect(scenario.flows[0].pattern).toEqual({ type: "constant" });
    expect(scenario.nodes.every((n) => Number.isFinite(n.x) && Number.isFinite(n.y))).toBe(true);
    expect(scenario.events).toEqual([]);
    // What crashed the report page before.
    expect(() => playbackSpeeds(record.params.scenario as never)).not.toThrow();
  });

  it("leaves M/M/1 and attack records alone", () => {
    const mm1 = { ...wire, params: { lambda: 0.8, mu: 1, replications: 10 } } as unknown as RunRecord;
    expect(normalizeRecord(mm1)).toBe(mm1);
    const attack = { ...wire, params: { kind: "attack", scenario: { kind: "ddos", duration: 300 } } } as unknown as RunRecord;
    expect(normalizeRecord(attack).params.scenario).toEqual({ kind: "ddos", duration: 300 });
  });

  it("drops a network scenario it cannot read instead of passing it on", () => {
    const broken = { ...wire, params: { ...wire.params, scenario: { flows: "nope" } } } as unknown as RunRecord;
    expect(normalizeRecord(broken).params.scenario).toBeUndefined();
  });
});

describe("normalizeReport", () => {
  it("fills in defaults in the scenario a network or PDES report echoes back", () => {
    const report = { kind: "pdes", scenario: (wire.params as { scenario: unknown }).scenario } as unknown as RunReport;
    const scenario = (normalizeReport(report) as { scenario: { flows: { pattern: unknown }[] } }).scenario;
    expect(scenario.flows[0].pattern).toEqual({ type: "constant" });
    expect(() => playbackSpeeds(scenario as never)).not.toThrow();
  });

  it("applies to the report stored on a record, and leaves other reports alone", () => {
    const record = normalizeRecord({ ...wire, report: { kind: "pdes", scenario: (wire.params as { scenario: unknown }).scenario } } as unknown as RunRecord);
    expect((record.report as unknown as { scenario: { nodes: { x: number }[] } }).scenario.nodes[0].x).toBeTypeOf("number");
    const mm1 = { verdict: "PASS" } as unknown as RunReport;
    expect(normalizeReport(mm1)).toBe(mm1);
  });
});
