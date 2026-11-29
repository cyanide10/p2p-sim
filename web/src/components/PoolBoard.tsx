import type { ClusterNode } from "../api/types";

/*
 * The pool as a mimic diagram: every node is an equal station on a ring, and
 * every pair is joined by a line whose state comes from what the two nodes
 * report about each other. Nothing here is decorative motion: a lamp pulses
 * only while that node is running simulations.
 */

type EdgeState = "up" | "down" | "split" | "unknown";

const SIZE = 400;
const CENTER = SIZE / 2;

function ringPositions(count: number, radius: number) {
  if (count === 1) return [{ x: CENTER, y: CENTER }];
  // Start at the top and go clockwise, so node-1 is always at twelve o'clock.
  return Array.from({ length: count }, (_, index) => {
    const angle = -Math.PI / 2 + (index / count) * Math.PI * 2;
    return { x: CENTER + radius * Math.cos(angle), y: CENTER + radius * Math.sin(angle) };
  });
}

/** What the link between two nodes looks like, from both nodes' own reports. */
export function edgeState(a: ClusterNode, b: ClusterNode): EdgeState {
  if (!a.healthy || !b.healthy) return "down";
  const ab = a.peers_seen[b.id];
  const ba = b.peers_seen[a.id];
  if (ab === true && ba === true) return "up";
  if (ab === false && ba === false) return "down";
  if (ab === undefined || ab === null || ba === undefined || ba === null) return "unknown";
  return "split";
}

const EDGE_TITLE: Record<EdgeState, string> = {
  up: "Each sees the other as healthy",
  down: "At least one side is down",
  split: "They disagree about each other: a possible network partition",
  unknown: "Not reported yet",
};

export function PoolBoard({ nodes, coordinator, participants, caption, size = "large" }: {
  nodes: ClusterNode[];
  /** Ring the node that coordinates the run being shown. */
  coordinator?: string;
  /** Nodes doing work for the run being shown; the others are dimmed. */
  participants?: string[];
  caption?: string;
  size?: "large" | "compact";
}) {
  const count = nodes.length;
  const radius = count <= 2 ? 110 : count <= 4 ? 128 : 140;
  const points = ringPositions(Math.max(1, count), radius);
  const nodeRadius = count > 6 ? 22 : 28;
  const working = participants ? new Set(participants) : null;
  const healthy = nodes.filter((node) => node.healthy).length;

  const edges: Array<{ key: string; a: number; b: number; state: EdgeState; title: string }> = [];
  for (let i = 0; i < count; i += 1) {
    for (let j = i + 1; j < count; j += 1) {
      const state = edgeState(nodes[i], nodes[j]);
      edges.push({ key: `${nodes[i].id}-${nodes[j].id}`, a: i, b: j, state, title: `${nodes[i].id} and ${nodes[j].id}: ${EDGE_TITLE[state]}` });
    }
  }

  // Fit the drawing to the stations and their labels, so a triangle does not
  // sit in a square of empty board.
  let top = SIZE, bottom = 0;
  points.slice(0, Math.max(1, count)).forEach((p) => {
    const outY = count <= 1 ? 1 : (p.y - CENTER) / radius;
    const labelY = p.y + outY * (nodeRadius + 26) + 5 - (outY < -0.3 ? 25 : 0);
    top = Math.min(top, p.y - nodeRadius - 14, labelY - 18);
    bottom = Math.max(bottom, p.y + nodeRadius + 14, labelY + 24);
  });
  const viewTop = top - 18;
  const viewHeight = bottom + 18 - viewTop;
  // Side labels hang outside the ring; leave room for them on both sides.
  const sideRoom = count <= 1 ? 0 : 70;

  return (
    <figure className={`board pool-board pool-board--${size}`}>
      <svg viewBox={`${-sideRoom} ${viewTop} ${SIZE + 2 * sideRoom} ${viewHeight}`} role="img"
        aria-label={`${healthy} of ${count} nodes healthy.${coordinator ? ` ${coordinator} coordinates this run.` : ""}`}>
        <circle className="pool-ring" cx={CENTER} cy={CENTER} r={radius} />
        {edges.map((edge) => (
          <line key={edge.key} className={`pool-edge pool-edge--${edge.state}`}
            x1={points[edge.a].x} y1={points[edge.a].y} x2={points[edge.b].x} y2={points[edge.b].y}>
            <title>{edge.title}</title>
          </line>
        ))}
        {nodes.map((node, index) => {
          const p = points[index];
          const slots = node.resources?.slots;
          const busy = (slots?.in_use ?? 0) > 0;
          const dimmed = working !== null && !working.has(node.id) && node.id !== coordinator;
          const cpu = node.resources?.cpu?.percent;
          // Labels sit outside the ring, so they never cross the edges.
          const out = count === 1 ? { x: 0, y: 1 } : { x: (p.x - CENTER) / radius, y: (p.y - CENTER) / radius };
          const labelX = p.x + out.x * (nodeRadius + 34);
          // Above the ring, stack the label upwards so its second line clears the station.
          const labelY = p.y + out.y * (nodeRadius + 26) + 5 - (out.y < -0.3 ? 17 + (node.id === coordinator ? 8 : 0) : 0);
          const anchor = Math.abs(out.x) < 0.3 ? "middle" : out.x > 0 ? "start" : "end";
          const slotTotal = Math.min(slots?.total ?? 0, 8);
          return (
            <g key={node.id} className={`pool-node${node.healthy ? "" : " is-down"}${dimmed ? " is-dimmed" : ""}${node.id === coordinator ? " is-coordinator" : ""}`}>
              <title>{`${node.id}: ${node.healthy ? "healthy" : "unreachable"}${node.latency_ms !== null ? `, ${node.latency_ms} ms` : ""}${slots ? `, ${slots.in_use} of ${slots.total} simulation slots busy` : ""}`}</title>
              {node.id === coordinator && <circle className="pool-coordinator-ring" cx={p.x} cy={p.y} r={nodeRadius + 10} />}
              <circle className="pool-station" cx={p.x} cy={p.y} r={nodeRadius} />
              <circle className={`pool-lamp${node.healthy ? (busy ? " is-busy" : " is-clear") : " is-danger"}`} cx={p.x} cy={p.y} r={nodeRadius * 0.38} />
              {/* One pip per simulation slot; lit pips are slots in use. */}
              {Array.from({ length: slotTotal }, (_, slot) => {
                // Pips fan out along the top of the station, centred on twelve o'clock.
                const offset = slotTotal === 1 ? 0 : (slot / (slotTotal - 1) - 0.5) * Math.min(110, slotTotal * 26);
                return <circle key={slot} className={`pool-pip${slot < (slots?.in_use ?? 0) ? " is-on" : ""}`}
                  cx={p.x} cy={p.y} r={2.6}
                  transform={`rotate(${offset} ${p.x} ${p.y}) translate(0 ${-(nodeRadius - 7)})`} />;
              })}
              <text className="pool-label" x={labelX} y={labelY} textAnchor={anchor}>{node.id}</text>
              <text className="pool-sublabel" x={labelX} y={labelY + 17} textAnchor={anchor}>
                {!node.healthy ? "unreachable" : node.id === coordinator ? "coordinating" : cpu !== undefined && cpu !== null ? `CPU ${cpu.toFixed(0)}%` : node.latency_ms !== null ? `${node.latency_ms} ms` : "healthy"}
              </text>
            </g>
          );
        })}
        {count === 0 && <text className="pool-empty" x={CENTER} y={CENTER} textAnchor="middle">No nodes reported</text>}
      </svg>
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}

export function PoolLegend() {
  return (
    <ul className="pool-legend" aria-label="How to read the pool diagram">
      <li><i className="legend-line legend-line--up" />Both see each other</li>
      <li><i className="legend-line legend-line--split" />They disagree</li>
      <li><i className="legend-line legend-line--down" />Down</li>
      <li><i className="legend-pip" />Slot in use</li>
    </ul>
  );
}
