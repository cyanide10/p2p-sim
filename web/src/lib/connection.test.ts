import { describe, expect, it } from "vitest";
import { nextConnection } from "./connection";

describe("nextConnection", () => {
  it("is connected after a good check and forgets earlier failures", () => {
    expect(nextConnection(2, true)).toEqual({ state: "connected", failures: 0 });
  });
  it("reconnects through a blip and only reports unreachable after three failures", () => {
    let s = nextConnection(0, false);
    expect(s.state).toBe("reconnecting");
    s = nextConnection(s.failures, false);
    expect(s.state).toBe("reconnecting");
    expect(nextConnection(s.failures, false).state).toBe("unreachable");
  });
});
