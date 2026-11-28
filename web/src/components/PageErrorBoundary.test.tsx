import { describe, expect, it, vi } from "vitest";
import { renderToString } from "react-dom/server";
import { PageErrorBoundary } from "./PageErrorBoundary";

describe("PageErrorBoundary", () => {
  it("derives an error state from a thrown error", () => {
    const state = PageErrorBoundary.getDerivedStateFromError(new Error("Cannot read properties of undefined (reading 'type')"));
    expect(state.error?.message).toContain("reading 'type'");
  });

  it("renders its children when nothing has failed", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(renderToString(<PageErrorBoundary><p>page body</p></PageErrorBoundary>)).toContain("page body");
  });
});
