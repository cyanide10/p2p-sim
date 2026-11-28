import type { NodeStatus, RunStatus } from "../api/types";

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
