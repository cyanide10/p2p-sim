import { useState } from "react";
import type { ApiClient } from "../api/client";
import type { ClusterNode } from "../api/types";
import { Notice } from "./PagePrimitives";
import { Lamp } from "./Signals";

/**
 * The switch for this machine's own node(s): share its compute with the pool,
 * or keep it for runs started here. Runs started here use the pool either way.
 */
export function SharingPanel({ api, nodes, controllable, onChanged }: {
  api: ApiClient;
  /** This machine's nodes, as the cluster view reports them. */
  nodes: ClusterNode[];
  /** The gateway holds the nodes' admin token and can switch them. */
  controllable: boolean;
  onChanged: () => void;
}) {
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Shown until the next cluster check confirms the change.
  const [optimistic, setOptimistic] = useState<Record<string, boolean>>({});

  if (nodes.length === 0) return null;

  const toggle = async (node: ClusterNode, sharing: boolean) => {
    setPending(node.id);
    setError(null);
    setOptimistic((current) => ({ ...current, [node.id]: sharing }));
    try {
      await api.setSharing(node.id, sharing);
      onChanged();
    } catch (cause) {
      setOptimistic((current) => {
        const next = { ...current };
        delete next[node.id];
        return next;
      });
      setError(cause instanceof Error ? cause.message : "Could not change sharing.");
    } finally {
      setPending(null);
    }
  };

  return (
    <section className="sharing-panel" aria-labelledby="sharing-heading">
      <h2 id="sharing-heading" className="sharing-title">This machine</h2>
      {error && <Notice kind="error">{error}</Notice>}
      {!controllable && (
        <Notice kind="warning">Sharing can't be switched from this GUI: set the same NODE_ADMIN_TOKEN for this machine's node and gateway, then restart them.</Notice>
      )}
      <ul className="sharing-list">
        {nodes.map((node) => {
          const reported = node.sharing !== false;
          const sharing = optimistic[node.id] ?? reported;
          const busy = pending === node.id;
          return (
            <li key={node.id} className="sharing-row">
              <label className="check-row sharing-switch">
                <input
                  type="checkbox"
                  role="switch"
                  checked={sharing}
                  aria-checked={sharing}
                  disabled={!controllable || !node.healthy || busy}
                  onChange={(event) => void toggle(node, event.target.checked)}
                />
                <span>
                  <strong>Share <span translate="no">{node.id}</span>'s compute with the pool</strong>
                  <small>
                    {!node.healthy
                      ? "This machine's node is not answering."
                      : sharing
                        ? "On: other machines can run work here."
                        : "Off: other machines can't send work here. Runs you start on this machine still spread over every machine that is sharing."}
                  </small>
                </span>
              </label>
              <span className={`state-badge state-badge--${!node.healthy ? "danger" : sharing ? "clear" : "caution"}`}>
                <Lamp tone={!node.healthy ? "danger" : sharing ? "clear" : "caution"} />
                {busy ? "Saving" : !node.healthy ? "Down" : sharing ? "Sharing" : "Not sharing"}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="aside-note">The setting is saved on the node, so it stays the same after a restart or when this page is closed. Work already running when you switch sharing off finishes.</p>
    </section>
  );
}
