import type { ReactNode } from "react";

/** Bars for how many replications each node finished. */
export function WorkPerNode({ counts, note }: { counts: Record<string, number>; note?: ReactNode }) {
  const entries = Object.entries(counts).sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }));
  const max = Math.max(1, ...entries.map(([, count]) => count));
  const sum = entries.reduce((total, [, count]) => total + count, 0);
  if (entries.length === 0) return <p className="quiet-line">No finished results yet.</p>;
  return (
    <>
      <ul className="work-bars">
        {entries.map(([peer, count], index) => (
          <li key={peer}>
            <span className="work-name">{peer}</span>
            <span className="work-bar"><i className={`peer-${index % 6}`} style={{ width: `${(count / max) * 100}%` }} /></span>
            <span className="work-count"><strong>{count.toLocaleString()}</strong> {sum > 0 && <small>{((count / sum) * 100).toFixed(0)}%</small>}</span>
          </li>
        ))}
      </ul>
      {note && <p className="panel-note">{note}</p>}
    </>
  );
}
