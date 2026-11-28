/** What the sidebar says about the gateway, derived from health checks. */
export type ConnectionState = "connecting" | "connected" | "reconnecting" | "unreachable";

/**
 * Next state after one health check. A single failed check after being
 * connected reads as "reconnecting"; three in a row as "unreachable", so a
 * brief blip does not alarm anyone watching a demo.
 */
export function nextConnection(failures: number, ok: boolean): { state: ConnectionState; failures: number } {
  if (ok) return { state: "connected", failures: 0 };
  const count = failures + 1;
  return { state: count >= 3 ? "unreachable" : "reconnecting", failures: count };
}

export const CONNECTION_LABEL: Record<ConnectionState, string> = {
  connecting: "Connecting…",
  connected: "Connected",
  reconnecting: "Reconnecting…",
  unreachable: "Gateway unreachable",
};
