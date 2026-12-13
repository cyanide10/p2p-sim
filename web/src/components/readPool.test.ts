import { afterEach, describe, expect, it, vi } from "vitest";
import type { ApiClient } from "../api/client";
import type { ClusterNode } from "../api/types";
import { readPool } from "./usePool";

const node = (id: string, healthy: boolean) => ({ id, healthy, sharing: true }) as unknown as ClusterNode;

function fakeApi(answers: ClusterNode[][]): ApiClient & { calls: number } {
  const api = {
    calls: 0,
    getConfig: () => Promise.resolve({ peers: [{ id: "node-1", url: "" }], defaults: {}, gateway_version: "t" }),
    getCluster: () => {
      const nodes = answers[Math.min(api.calls, answers.length - 1)];
      api.calls += 1;
      return Promise.resolve({ nodes, updated_at: "" });
    },
  };
  return api as unknown as ApiClient & { calls: number };
}

afterEach(() => { vi.useRealTimers(); });

describe("readPool", () => {
  it("reads again while no node is usable, then stops", async () => {
    vi.useFakeTimers();
    const api = fakeApi([[node("node-1", false)], [node("node-1", true)]]);
    const seen: boolean[] = [];
    const stop = readPool(api, (_, cluster) => seen.push(cluster.nodes[0].healthy), undefined, 1000);
    await vi.advanceTimersByTimeAsync(0);
    expect(seen).toEqual([false]);
    await vi.advanceTimersByTimeAsync(1000);
    expect(seen).toEqual([false, true]);
    await vi.advanceTimersByTimeAsync(5000);
    expect(api.calls).toBe(2);
    stop();
  });

  it("stops reading when stopped", async () => {
    vi.useFakeTimers();
    const api = fakeApi([[node("node-1", false)]]);
    const stop = readPool(api, () => undefined, undefined, 1000);
    await vi.advanceTimersByTimeAsync(0);
    stop();
    await vi.advanceTimersByTimeAsync(5000);
    expect(api.calls).toBe(1);
  });
});
