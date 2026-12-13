import { describe, expect, it } from "vitest";
import type { RunReport, RunStatus } from "../api/types";
import { batchStatus, reportStillRunning } from "./status";

const counts = { batch_id: "b", coordinator: "node-1", state: "complete", phase: "complete", replications: 30,
  pending: 0, assigned: 0, complete: 30, failed: 0, failed_attempts: 0, elapsed_seconds: 20.6 } as const;

describe("batchStatus", () => {
  it("keeps the counts of an M/M/1 batch, which has no kind", () => {
    expect(batchStatus(counts as RunStatus)?.complete).toBe(30);
  });

  it("keeps the counts of a network batch, which reports kind: network", () => {
    // Shape returned by GET /api/runs/{id}/status for a network replication batch.
    const network = { ...counts, kind: "network" } as unknown as RunStatus;
    expect(batchStatus(network)).toMatchObject({ complete: 30, pending: 0, elapsed_seconds: 20.6 });
  });

  it("returns null for partitioned runs, which have no replication counts", () => {
    const pdes = { kind: "pdes", batch_id: "p", coordinator: "node-1", state: "running", phase: "windows",
      simulated_time: 1, windows_done: 1, windows_total: 10, partitions: {} } as RunStatus;
    expect(batchStatus(pdes)).toBeNull();
    expect(batchStatus(null)).toBeNull();
  });
});

describe("reportStillRunning", () => {
  it("is true only for provisional reports", () => {
    expect(reportStillRunning(null)).toBe(false);
    expect(reportStillRunning({ kind: "network", state: "running", verdict: "PENDING" } as unknown as RunReport)).toBe(true);
    expect(reportStillRunning({ verdict: "PENDING", state: "complete" } as unknown as RunReport)).toBe(true);
    expect(reportStillRunning({ kind: "network", state: "complete", verdict: "COMPLETE" } as unknown as RunReport)).toBe(false);
    expect(reportStillRunning({ verdict: "PASS", state: "complete" } as unknown as RunReport)).toBe(false);
  });
});
