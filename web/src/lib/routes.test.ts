import { describe, expect, it } from "vitest";
import { navSection, redirectFor, runHref } from "./routes";

const q = (s = "") => new URLSearchParams(s);

describe("redirectFor", () => {
  it("sends old live and report pages to the run's single page", () => {
    expect(redirectFor("live", "abc=", q())).toBe("#/runs/abc%3D?tab=live");
    expect(redirectFor("report", "abc", q())).toBe("#/runs/abc?tab=results");
    expect(redirectFor("live", null, q())).toBe("#/runs");
  });

  it("moves the old tool pages under New run, keeping their query", () => {
    expect(redirectFor("launch", null, q("resubmit=r1"))).toBe("#/new/queue?resubmit=r1");
    expect(redirectFor("network", null, q())).toBe("#/new/network");
    expect(redirectFor("attack", null, q())).toBe("#/new/attack");
    expect(redirectFor("traffic", null, q())).toBe("#/sandbox/queue");
  });

  it("leaves current routes alone", () => {
    for (const route of ["home", "new", "runs", "cluster", "sandbox"]) expect(redirectFor(route, null, q())).toBeNull();
  });
});

describe("navSection", () => {
  it("highlights New run for every run form and the live queue", () => {
    expect(navSection("new")).toBe("new");
    expect(navSection("sandbox")).toBe("new");
    expect(navSection("runs")).toBe("runs");
    expect(navSection("nowhere")).toBeNull();
  });
  it("builds run links", () => {
    expect(runHref("x y")).toBe("#/runs/x%20y");
  });
});
