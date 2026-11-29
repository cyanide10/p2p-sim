/*
 * The ★ baseline is the one run the user compares others against. It lives in
 * this browser only (localStorage), like presentation mode; storage can be
 * unavailable, so every access is guarded.
 */
const KEY = "p2p-baseline-run";

export function getBaseline(): string | null {
  try { return localStorage.getItem(KEY); } catch { return null; }
}

export function setBaseline(runId: string | null): void {
  try {
    if (runId) localStorage.setItem(KEY, runId);
    else localStorage.removeItem(KEY);
  } catch { /* not persisted */ }
}

/** Compare link for the given runs, with the baseline (if among them) first. */
export function compareHref(ids: string[], baseline: string | null = getBaseline()): string {
  const ordered = baseline && ids.includes(baseline) ? [baseline, ...ids.filter((id) => id !== baseline)] : ids;
  return `#/compare?ids=${ordered.map(encodeURIComponent).join(",")}`;
}
