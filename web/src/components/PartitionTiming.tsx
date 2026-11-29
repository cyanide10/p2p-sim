import { partitionBarWidths, type PartitionBreakdown } from "../lib/pdes";

/**
 * Stacked compute/barrier-wait bars per partition. The label column and the
 * trailing detail are shared; `messagesDetail` swaps the compact "x s / y s"
 * for the report layout with messages and KiB, `legend` adds the compute/wait
 * totals line used on the live screens.
 */
export function PartitionTimingList({
  breakdown,
  messagesDetail = false,
  legend = false,
}: {
  breakdown: PartitionBreakdown;
  messagesDetail?: boolean;
  legend?: boolean;
}) {
  return (
    <div className="partition-timing-list">
      {breakdown.rows.map((row, index) => {
        const widths = partitionBarWidths(row.compute, row.wait, breakdown.maxTotal);
        return (
          <div className="partition-timing-row" key={row.id}>
            <strong>{row.id}</strong>
            <div className="partition-time-track" aria-label={`${row.id}: ${row.compute.toFixed(3)} seconds compute, ${row.wait.toFixed(3)} seconds wait`}>
              <span className={`partition-time-compute peer-${index % 6}`} style={{ width: `${widths.compute}%` }} />
              <span className="partition-time-wait" style={{ width: `${widths.wait}%` }} />
            </div>
            <span>
              <strong>{row.compute.toFixed(2)} s</strong> computing, {row.wait.toFixed(2)} s waiting
              {messagesDetail && <><br />{row.messages.toLocaleString()} messages, {(row.bytes / 1024).toFixed(1)} KiB</>}
            </span>
          </div>
        );
      })}
      {!breakdown.rows.length && <p className="quiet-line">Each node's timing appears after the first window.</p>}
      {legend && (
        <p className="partition-legend"><i className="partition-time-compute peer-0" />Computing <i className="partition-time-wait" />Waiting at the barrier <span>{breakdown.totalCompute.toFixed(2)} s computing and {breakdown.totalWait.toFixed(2)} s waiting in all</span></p>
      )}
    </div>
  );
}
