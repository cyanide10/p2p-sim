import type { ClusterNode, Peer } from "../api/types";

type NodeState = Pick<ClusterNode, "healthy"> & Partial<Pick<ClusterNode, "sharing" | "local">>;

/** One entry of a node picker: the peer plus what the cluster view says of it. */
export interface PickerNode {
  id: string;
  healthy: boolean;
  sharing?: boolean | null;
  local?: boolean;
}

/**
 * Whether this GUI can send work to a node: it is up, and either it shares its
 * compute with the pool or it is on this machine (its own gateway may always
 * use it). Nodes that predate the sharing switch report no `sharing` and share.
 */
export function isUsable(node: NodeState): boolean {
  return node.healthy && (node.sharing !== false || node.local === true);
}

/** Ids of the nodes this GUI can send work to. */
export function usableIds(nodes: Array<NodeState & { id: string }>): Set<string> {
  return new Set(nodes.filter(isUsable).map((node) => node.id));
}

/** The peer list in order, each with its state from the cluster view. */
export function pickerNodes(peers: Peer[], nodes: ClusterNode[]): PickerNode[] {
  return peers.map((peer) => {
    const node = nodes.find((candidate) => candidate.id === peer.id);
    return { id: peer.id, healthy: node?.healthy ?? false, sharing: node?.sharing, local: node?.local };
  });
}

/**
 * The node to preselect: this machine's own node when it is up, else the first
 * usable one, else the first listed.
 */
export function preferredNode(list: PickerNode[], localIds: string[] | undefined): string {
  const local = new Set(localIds ?? []);
  return list.find((node) => isUsable(node) && (local.has(node.id) || node.local === true))?.id
    ?? list.find(isUsable)?.id
    ?? list[0]?.id
    ?? "";
}

/** current while it is still usable, else the node to preselect. */
export function keepOrPrefer(list: PickerNode[], current: string, localIds: string[] | undefined): string {
  const kept = list.find((node) => node.id === current);
  return kept && isUsable(kept) ? current : preferredNode(list, localIds);
}
