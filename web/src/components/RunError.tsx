import { explainRunError } from "../lib/errors";

/** A failure explained in plain words, with the raw backend message tucked under "Technical detail". */
export function RunError({ title, raw, fallback }: { title: string; raw?: string | null; fallback?: string }) {
  return (
    <span className="run-error">
      <strong>{title}</strong> {raw ? explainRunError(raw) : fallback ?? explainRunError(raw)}
      {raw && <details className="verdict-detail"><summary>Technical detail</summary><code>{raw}</code></details>}
    </span>
  );
}
