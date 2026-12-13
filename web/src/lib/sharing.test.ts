import { describe, expect, it } from "vitest";
import { isUsable, keepOrPrefer, preferredNode } from "./sharing";

describe("isUsable", () => {
  it("skips other machines that are not sharing, but never this machine's node", () => {
    expect(isUsable({ healthy: true, sharing: true, local: false })).toBe(true);
    expect(isUsable({ healthy: true, sharing: null })).toBe(true);
    expect(isUsable({ healthy: true, sharing: false, local: false })).toBe(false);
    expect(isUsable({ healthy: true, sharing: false, local: true })).toBe(true);
    expect(isUsable({ healthy: false, sharing: true, local: true })).toBe(false);
  });
});

describe("preferredNode", () => {
  const list = [{ id: "node-1", healthy: true }, { id: "node-2", healthy: true }, { id: "node-3", healthy: false }];
  it("prefers this machine's node", () => {
    expect(preferredNode(list, ["node-2"])).toBe("node-2");
  });
  it("falls back to the first usable node", () => {
    expect(preferredNode(list, ["node-3"])).toBe("node-1");
    expect(preferredNode(list, undefined)).toBe("node-1");
    expect(preferredNode([], [])).toBe("");
  });
});

describe("preferredNode with sharing", () => {
  it("skips another machine that is not sharing", () => {
    const list = [
      { id: "node-1", healthy: true, sharing: false, local: false },
      { id: "node-2", healthy: true, sharing: true, local: false },
    ];
    expect(preferredNode(list, [])).toBe("node-2");
  });
  it("keeps this machine's node even when it is not sharing", () => {
    const list = [
      { id: "node-1", healthy: true, sharing: true, local: false },
      { id: "node-2", healthy: true, sharing: false, local: true },
    ];
    expect(preferredNode(list, undefined)).toBe("node-2");
  });
});

describe("keepOrPrefer", () => {
  const list = [
    { id: "node-1", healthy: true, local: true },
    { id: "node-2", healthy: false },
    { id: "node-3", healthy: true, sharing: true },
  ];
  it("keeps a usable choice", () => {
    expect(keepOrPrefer(list, "node-3", ["node-1"])).toBe("node-3");
  });
  it("replaces a node that went down, or no choice yet, with the preferred one", () => {
    expect(keepOrPrefer(list, "node-2", ["node-1"])).toBe("node-1");
    expect(keepOrPrefer(list, "", ["node-1"])).toBe("node-1");
  });
});
