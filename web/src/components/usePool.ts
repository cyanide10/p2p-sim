import { useEffect, useState } from "react";
import type { ApiClient } from "../api/client";
import type { ClusterNode } from "../api/types";
import { startPolling } from "../lib/poll";

/**
 * The pool's current state, polled while `live` is true and read once
 * otherwise. Null until the first answer; failures keep the last answer.
 */
export function usePool(api: ApiClient, live: boolean, intervalMs = 3000): ClusterNode[] | null {
  const [nodes, setNodes] = useState<ClusterNode[] | null>(null);
  useEffect(() => {
    let active = true;
    const read = async () => {
      try {
        const snapshot = await api.getCluster();
        if (active) setNodes(snapshot.nodes);
      } catch { /* keep the last snapshot */ }
    };
    if (!live) {
      void read();
      return () => { active = false; };
    }
    const stop = startPolling(read, intervalMs);
    return () => { active = false; stop(); };
  }, [api, live, intervalMs]);
  return nodes;
}
