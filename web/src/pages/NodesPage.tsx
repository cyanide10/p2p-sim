import { ChevronDown, RefreshCw } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { createApiClient } from "../api/client";
import { MOCK_SCENARIOS, type ClusterSnapshot, type GatewayConfig, type MockScenario } from "../api/types";
import { NodeResources } from "../components/NodeResources";
import { EmptyState, LoadingState, Notice, PageHeading, SectionTitle } from "../components/PagePrimitives";
import { PoolBoard, PoolLegend } from "../components/PoolBoard";
import { SharingPanel } from "../components/SharingPanel";
import { Fact, Facts, Lamp, Readout } from "../components/Signals";
import { startPolling } from "../lib/poll";
import { poolUsage, pushHistory, type CpuSeries } from "../lib/resources";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";

/** The pool: who is up, who sees whom, and how busy each node is. */
export function NodesPage({ scenario, mockEnabled }: { scenario: MockScenario; mockEnabled: boolean }) {
  const [snapshot, setSnapshot] = useState<ClusterSnapshot | null>(null);
  const [config, setConfig] = useState<GatewayConfig | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [manualState, setManualState] = useState<"idle" | "checking" | "done">("idle");
  const [matrixOpen, setMatrixOpen] = useState(false);
  const manualRefresh = useRef(false);
  // Recent CPU readings per node, for the sparklines. Browser-only; lost on reload.
  const [cpuHistory, setCpuHistory] = useState<Record<string, CpuSeries>>({});
  const client = useMemo(() => createApiClient(scenario), [scenario]);
  useEffect(() => setCpuHistory({}), [client]);

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      const manual = manualRefresh.current;
      try {
        const [nextConfig, nextSnapshot] = await Promise.all([client.getConfig(), client.getCluster()]);
        if (!active) return;
        setConfig(nextConfig);
        setSnapshot(nextSnapshot);
        setCpuHistory((history) => pushHistory(history, nextSnapshot.nodes));
        setError(null);
        if (manual) {
          manualRefresh.current = false;
          setManualState("done");
        }
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Could not load the pool.");
        if (manual) {
          manualRefresh.current = false;
          setManualState("idle");
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    const stop = startPolling(refresh, 3000);
    return () => {
      active = false;
      stop();
    };
  }, [client, refreshKey]);

  useEffect(() => {
    if (manualState !== "done") return;
    const timer = window.setTimeout(() => setManualState("idle"), 4000);
    return () => window.clearTimeout(timer);
  }, [manualState]);

  const nodes = snapshot?.nodes ?? [];
  const disagreement = nodes.some((observer) =>
    nodes.some((observed) => {
      const seen = observer.peers_seen[observed.id];
      return seen !== null && seen !== undefined && seen !== observed.healthy;
    }),
  );
  const localNodes = nodes.filter((node) => node.local);
  const notSharing = nodes.filter((node) => node.healthy && node.sharing === false).length;
  const healthyCount = nodes.filter((node) => node.healthy).length;
  const pool = poolUsage(nodes);

  // A disagreement is the one case where the matrix should not stay hidden.
  useEffect(() => {
    if (disagreement) setMatrixOpen(true);
  }, [disagreement]);

  const refreshLabel = manualState === "checking" ? "Checking now" : manualState === "done" ? "Just checked" : loading ? "Connecting" : "Checks every 3 seconds";

  return (
    <section className="page-content" aria-labelledby="nodes-heading">
      <PageHeading
        id="nodes-heading"
        title="Nodes"
        lede="Every node runs the same program and reads the same peer list. Whichever node receives a run coordinates it; every node that is sharing, itself included, does the work."
        actions={<>
          {mockEnabled && import.meta.env.DEV && (
            <label className="inline-select">
              <span>Mock scenario</span>
              <NativeSelect size="sm" value={scenario} onChange={(event) => window.dispatchEvent(new CustomEvent("mock-scenario", { detail: event.target.value }))}>
                {MOCK_SCENARIOS.map((item) => <NativeSelectOption key={item.id} value={item.id}>{item.label}</NativeSelectOption>)}
              </NativeSelect>
            </label>
          )}
          <Button variant="outline" type="button" onClick={() => {
            manualRefresh.current = true;
            setManualState("checking");
            setRefreshKey((value) => value + 1);
          }}>
            <RefreshCw size={15} className={manualState === "checking" ? "spin" : ""} aria-hidden="true" />Check now
          </Button>
        </>}
      />

      {error && <Notice kind="error">{error}</Notice>}
      {disagreement && <Notice kind="warning">Nodes disagree about each other's health. One of them may be cut off from the rest; the matrix below shows who sees whom.</Notice>}

      {loading && !snapshot ? (
        <LoadingState>Connecting to the pool</LoadingState>
      ) : !snapshot ? (
        <EmptyState title="The pool did not answer"><span>Check that the gateway is running and can reach the nodes, then check again.</span></EmptyState>
      ) : (
        <>
          <div className="nodes-overview">
            <div className="nodes-board">
              <PoolBoard nodes={nodes} />
              <PoolLegend />
            </div>
            <div className="nodes-summary">
              <dl className="board instrument-panel" aria-live="polite">
                <Readout label="Nodes healthy" value={`${healthyCount}/${nodes.length}`} tone={healthyCount === nodes.length ? "clear" : healthyCount === 0 ? "danger" : "caution"} />
                {pool.reporting > 0 && <Readout label="Simulation slots busy" value={`${pool.slotsInUse}/${pool.slotsTotal}`} tone={pool.slotsInUse > 0 ? "active" : undefined} />}
                {notSharing > 0 && <Readout label="Not sharing" value={`${notSharing}`} unit={notSharing === 1 ? "node keeps its compute" : "nodes keep their compute"} tone="caution" />}
                {pool.reporting > 0 && pool.cpuPercent !== null && <Readout label="Pool CPU" value={pool.cpuPercent.toFixed(0)} unit={`%, ${pool.coresUsed.toFixed(1)} of ${Math.round(pool.cores)} cores`} />}
              </dl>
              <Facts>
                <Fact label="Peer list">{config?.peers.length ?? nodes.length} configured</Fact>
                <Fact label="Last check">{new Date(snapshot.updated_at).toLocaleTimeString()}</Fact>
              </Facts>
              <p className={`refresh-note${manualState === "done" ? " is-done" : ""}`}>{refreshLabel}</p>
            </div>
          </div>

          <SharingPanel api={client} nodes={localNodes} controllable={config?.features?.sharing_control === true} onChanged={() => setRefreshKey((value) => value + 1)} />

          <SectionTitle title="Each node" note="As the gateway sees it right now" />
          <ul className="node-ledger">
            {nodes.map((node) => (
              <li className={`node-entry${node.healthy ? "" : " is-down"}`} key={node.id}>
                <div className="node-entry-head">
                  <Lamp tone={node.healthy ? "clear" : "danger"} />
                  <strong>{node.id}</strong>
                  {node.local && <span className="node-tag">This machine</span>}
                  {node.healthy && node.sharing === false && <span className="node-tag node-tag--caution">Not sharing</span>}
                  <span className="node-entry-url">{node.url}</span>
                  <span className="node-entry-latency">{node.healthy ? (node.latency_ms === null ? "" : `${node.latency_ms} ms`) : "Unreachable"}</span>
                </div>
                {node.observer_id && node.observer_id !== node.id && (
                  <p className="node-entry-warn">This address answered as {node.observer_id}. Check that its entry in peers.yaml matches its NODE_ID.</p>
                )}
                {node.healthy && node.resources && <NodeResources usage={node.resources} cpuHistory={cpuHistory[node.id]?.values ?? []} />}
                {node.error && <p className="node-entry-error">{node.error}</p>}
              </li>
            ))}
          </ul>

          <SectionTitle
            title="Who sees whom"
            note="Rows report; columns are reported on"
            action={
              <button className="disclosure" type="button" aria-expanded={matrixOpen} aria-controls="peer-health-matrix"
                onClick={() => setMatrixOpen((open) => !open)}>
                {matrixOpen ? "Hide" : "Show"}<ChevronDown size={14} className={matrixOpen ? "is-open" : ""} aria-hidden="true" />
              </button>
            }
          />
          <div className="table-frame" id="peer-health-matrix" hidden={!matrixOpen}>
            <Table className="data-table peer-matrix">
              <caption className="sr-only">Peer health as reported by each node</caption>
              <TableHeader><TableRow><TableHead scope="col">Reported by</TableHead>{nodes.map((node) => <TableHead scope="col" key={node.id}>{node.id}</TableHead>)}</TableRow></TableHeader>
              <TableBody>{nodes.map((observer) => (
                <TableRow key={observer.id}>
                  <TableHead scope="row">{observer.id}</TableHead>
                  {nodes.map((observed) => {
                    const seen = observer.peers_seen[observed.id];
                    const state = seen === true ? "up" : seen === false ? "down" : "unknown";
                    return <TableCell key={observed.id}><span className="matrix-state"><Lamp tone={state === "up" ? "clear" : state === "down" ? "danger" : "off"} />{state === "up" ? "Up" : state === "down" ? "Down" : "Not reported"}</span></TableCell>;
                  })}
                </TableRow>
              ))}</TableBody>
            </Table>
          </div>
        </>
      )}
    </section>
  );
}
