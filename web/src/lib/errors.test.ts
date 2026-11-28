import { describe, expect, it } from "vitest";
import { explainRunError } from "./errors";

describe("explainRunError", () => {
  it("turns known backend failures into a plain sentence with a next step", () => {
    expect(explainRunError("merge: bufio.Scanner: token too long")).toMatch(/more output than the merge step/);
    expect(explainRunError("partition request to http://node-2:8000/partition/x/step failed: context deadline exceeded")).toMatch(/took too long/);
    expect(explainRunError("dial tcp 172.18.0.3:8000: connect: connection refused")).toMatch(/stopped answering/);
    expect(explainRunError("node returned 401: missing or invalid pool token")).toMatch(/POOL_TOKEN/);
  });
  it("falls back to a generic sentence that points at the detail", () => {
    expect(explainRunError(undefined)).toMatch(/technical detail/);
  });
});
