import { PageHeading, SectionTitle } from "../components/PagePrimitives";
import { KindGlyph } from "../components/RunLedger";

export function HelpPage() {
  return (
    <section className="page-content guide" aria-labelledby="help-heading">
      <PageHeading
        id="help-heading"
        title="How p2p-sim works"
        lede="A pool of identical nodes shares out discrete-event simulations, shows them as they run, and checks that the combined result is correct."
      />

      <div className="guide-columns">
        <section aria-label="The pool">
          <SectionTitle title="The pool" />
          <p>Every node runs the same program and reads the same peer list, and none of them is permanently in charge. Whichever node receives a run <em>coordinates</em> it: it hands the work to every healthy node, itself included, collects the results and writes the report.</p>
          <p>A coordinator keeps its run's state in memory only. If it goes down, the run is lost, but nothing else is: every result is fixed by its seed, so the same run started on another node gives exactly the same numbers.</p>
        </section>
        <section aria-label="Seeds">
          <SectionTitle title="Seeds" />
          <p>Each run has a base seed, shown on a plate like this one: <span className="seed-plate"><span className="seed-plate-label">Seed</span><span className="seed-plate-value">2026</span></span>. Replication <em>k</em> uses the base seed plus <em>k</em>, so it does not matter which node runs which replication, or how many nodes there are.</p>
          <p>Because a seed fixes every random draw, the player can replay any copy of a network run packet for packet.</p>
        </section>
      </div>

      <SectionTitle title="Two ways to share the work" />
      <div className="guide-columns">
        <section className="guide-mode" aria-label="Independent copies">
          <KindGlyph kind="network" />
          <h3>Independent copies</h3>
          <p>Queue batches and network batches run many copies of one model, each with its own seed. Copies never talk to each other, so a node that fails costs one copy, which is retried on another node. The report averages the copies and gives each figure a 95% range.</p>
          <p className="guide-check"><strong>The check:</strong> a queue batch compares its averages with the M/M/1 formulas, W = 1 / (μ − λ) and L = ρ / (1 − ρ).</p>
        </section>
        <section className="guide-mode" aria-label="One copy, split">
          <KindGlyph kind="pdes" />
          <h3>One copy, split between nodes</h3>
          <p>A split run divides one network into regions, one per node. Simulated time is cut into windows no longer than the fastest link between regions, so a packet sent in one window can only arrive in a later one. Every node finishes a window before any starts the next: they advance in lock-step, and hand over crossing packets at each barrier.</p>
          <p className="guide-check"><strong>The check:</strong> the merged result must equal the same network run on one node, value for value.</p>
        </section>
      </div>

      <SectionTitle title="A five-minute demonstration" />
      <ol className="guide-steps">
        <li>Open the <a href="#/">overview</a>. The board shows the pool live: each node, its lamp, and a line to every other node it can see.</li>
        <li>Choose <a href="#/new/queue">New run, then Queue batch</a>, pick the <strong>Busy</strong> load and start the batch. The run page fills one cell per replication as results come back.</li>
        <li>When it finishes, the page moves to Results. Read the verdict, then the dot for each measure against the formula's line.</li>
        <li>Open <a href="#/new/network?sample=isp&amp;seed=2026">the regional ISP network</a> and choose <strong>Watch it live</strong>. Packets move in their flow's colour, links brighten with load, and failures reroute traffic.</li>
        <li>Switch to <strong>Split one copy</strong>, preview the split, and run it. On the Live tab the nodes' tracks advance block by block, together.</li>
      </ol>

      <SectionTitle title="Words used here" />
      <dl className="glossary">
        <div><dt>λ, arrival rate</dt><dd>Jobs arriving per unit of simulated time.</dd></div>
        <div><dt>μ, service rate</dt><dd>Jobs the server can finish per unit of time.</dd></div>
        <div><dt>ρ, load</dt><dd>The share of time the server is busy, λ / μ. At 1 or more the queue grows without end.</dd></div>
        <div><dt>W, time in system</dt><dd>How long a job spends waiting and being served, on average.</dd></div>
        <div><dt>L, number in system</dt><dd>How many jobs are present, waiting or in service, on average.</dd></div>
        <div><dt>95% range</dt><dd>The confidence interval for an average over independent copies. It is reliable from about 30 copies.</dd></div>
        <div><dt>Coordinator</dt><dd>The node that holds a run's state, hands out its work and writes its report.</dd></div>
        <div><dt>Window</dt><dd>One step of a split run. Its length, the lookahead, is the shortest time a packet takes to cross between regions.</dd></div>
        <div><dt>Barrier</dt><dd>The end of a window, where every node waits for the slowest before any continues.</dd></div>
      </dl>
    </section>
  );
}
