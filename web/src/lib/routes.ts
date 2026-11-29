/*
 * The app is organised around runs: Home, New run, Runs, Cluster. Each run
 * kind's form lives under #/new/<kind>; every run has one page, #/runs/<id>,
 * with Live and Results tabs. Older addresses redirect here so bookmarks and
 * links from earlier versions keep working.
 */

export type RunTab = "live" | "results";
export type NavSection = "home" | "new" | "runs" | "cluster" | "help";

export const runHref = (runId: string, tab?: RunTab) =>
  `#/runs/${encodeURIComponent(runId)}${tab ? `?tab=${tab}` : ""}`;

export const NEW_RUN_HREF = {
  queue: "#/new/queue",
  network: "#/new/network",
  attack: "#/new/attack",
  liveQueue: "#/sandbox/queue",
} as const;

/** Where an old-style address now lives, or null when it is current. */
export function redirectFor(route: string, id: string | null, query: URLSearchParams): string | null {
  const keep = query.toString();
  const withQuery = (base: string) => (keep ? `${base}?${keep}` : base);
  switch (route) {
    case "live":
      return id ? runHref(id, "live") : "#/runs";
    case "report":
      return id ? runHref(id, "results") : "#/runs";
    case "launch":
      return withQuery(NEW_RUN_HREF.queue);
    case "network":
      return withQuery(NEW_RUN_HREF.network);
    case "attack":
      return withQuery(NEW_RUN_HREF.attack);
    case "traffic":
      return withQuery(NEW_RUN_HREF.liveQueue);
    default:
      return null;
  }
}

/** Which navigation item is highlighted for a route. */
export function navSection(route: string): NavSection | null {
  switch (route) {
    case "home":
      return "home";
    case "new":
    case "sandbox":
      return "new";
    case "runs":
    case "compare":
      return "runs";
    case "cluster":
      return "cluster";
    case "help":
      return "help";
    default:
      return null;
  }
}
