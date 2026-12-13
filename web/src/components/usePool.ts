import { useEffect, useState } from "react";
import type { ApiClient } from "../api/client";
import type { ClusterNode, ClusterSnapshot, GatewayConfig } from "../api/types";
import { usableIds } from "../lib/sharing";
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

/**
 * Reads the gateway config and the pool, then reads again every intervalMs
 * while no node is usable: right after the gateway starts it may not have
 * heard from any node yet, and a page that read only once would offer
 * nothing to run on. A failed read is retried the same way. Returns a
 * function that stops reading.
 */
export function readPool(
  api: ApiClient,
  onRead: (config: GatewayConfig, cluster: ClusterSnapshot) => void,
  onError?: (cause: unknown) => void,
  intervalMs = 3000,
): () => void {
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const again = () => { if (!stopped) timer = setTimeout(tick, intervalMs); };
  const tick = () => {
    Promise.all([api.getConfig(), api.getCluster()]).then(([config, cluster]) => {
      if (stopped) return;
      onRead(config, cluster);
      if (usableIds(cluster.nodes).size === 0) again();
    }, (cause: unknown) => {
      if (stopped) return;
      onError?.(cause);
      again();
    });
  };
  tick();
  return () => { stopped = true; clearTimeout(timer); };
}
