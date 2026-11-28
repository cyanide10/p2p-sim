/**
 * A plain explanation of a backend failure message, with a next step. The
 * raw message stays available as technical detail.
 */
export function explainRunError(raw: string | undefined | null): string {
  const text = (raw ?? "").toLowerCase();
  if (text.includes("token too long") || text.includes("exceeds") && text.includes("bytes")) {
    return "A node produced more output than the merge step can read. Try fewer partitions or a shorter run.";
  }
  if (text.includes("timed out") || text.includes("deadline exceeded") || text.includes("timeout")) {
    return "A node took too long to answer. It may be overloaded or the network between nodes is slow; try again, or use fewer nodes.";
  }
  if (text.includes("connection refused") || text.includes("unreachable") || text.includes("no such host") || text.includes("eof")) {
    return "A node stopped answering during the run. Check the Cluster page, then run it again on the healthy nodes.";
  }
  if (text.includes("401") || text.includes("pool token")) {
    return "A node refused the request because the pool token does not match. Set the same POOL_TOKEN on every node and the gateway.";
  }
  if (text.includes("busy") || text.includes("503")) {
    return "The nodes were busy with other work. Wait for it to finish, or run on another node.";
  }
  return "A node reported an error while running its part of the job. The technical detail below says what it was.";
}
