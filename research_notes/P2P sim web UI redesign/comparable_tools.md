# Comparable tools: web UI patterns for launching, monitoring and comparing simulation / experiment / job runs

Scope note: research done 2026-11-28 over about 17 search and fetch calls. Many official doc pages that the fetch tool returned were thin (MLflow tracking overview, Argo server page, Locust quickstart, the GitHub Actions history page), and some were blocked (the AnyLogic compare page returned 403, and the OMNeT++ manual anchor returned 404). Where a statement depends on the general product knowledge of the researcher rather than on a fetched source, it is placed under Inferences or Gaps and marked "unverified".

## Q1. How do experiment-tracking and job dashboards structure navigation (overview, new run, runs list/history, run detail, compare)?

### Takeaway
Every mature tool has the same spine: a **project/experiment scope**, then a **runs table**, then a **run detail page** with tabs, and **compare** is built from multi-selecting rows in the table (not a separate tool). Cluster/infra tools (Ray) add **Overview / Jobs / Cluster / Logs / Events** top-level tabs. p2p-sim's current tool-organised nav (Cluster, Network, Attack, Traffic, Launch) lacks the runs-table and run-detail layers that all of these products are built on.

### Cited Findings
- W&B: runs are logged to a **project**. Runs are viewed in the project's **Workspace** or **Runs** tab, and each run's **Overview** tab shows a "State" field. Every run has a unique ID and a human-readable name that is editable and not unique. — [W&B run states (CoreWeave docs)](https://docs.coreweave.com/guides/runs/run-states); [W&B runs](https://docs.coreweave.com/guides/runs/)
- W&B Runs table: users "compare runs, sort runs by specific columns, and organize runs into groups". A **Group** button above the table groups rows by a column value, and code can set a group with `wandb.init(group=...)`. — [W&B: View runs in a project](https://docs.wandb.ai/models/runs/customize-run-display); [W&B: Organize runs](https://docs.wandb.ai/models/runs/grouping)
- W&B Run Comparer panel: shows config and metrics for "the first 10 visible runs", one column per run. To change which runs it compares, you search, filter, group or sort the run list on the left, and the comparer updates automatically. In other words, **the comparison is driven by the table's filter state**. — [W&B: Compare run metrics](https://docs.wandb.ai/models/app/features/panels/run-comparer)
- W&B parallel coordinates: each axis is one hyperparameter or metric, and each line is one run. A community report says grouping averages the runs inside a group, which hides individual seeds. This is a known weakness. — [W&B Community thread](https://community.wandb.ai/t/grouping-with-multiple-fields-for-parallel-coordinates-run-comparer-not-working/5851)
- MLflow: the home page lists **Experiments**. Inside an experiment, runs appear in a **table**, and clicking a run opens a detail page with metrics, hyperparameters and tags, plus Model and Artifacts sections. Runs can be searched by param or metric value and compared within an experiment or across experiments. A `mlflow.note.content` tag shows as **Notes** on the run page. — [MLflow quickstart](https://mlflow.org/docs/latest/ml/getting-started/quickstart/); [MLflow Tracking](https://mlflow.org/docs/latest/ml/tracking/)
- Ray Dashboard top-level views: **Overview** (cluster utilisation, autoscaler status, recent Jobs, Events), **Jobs** (active, finished and failed jobs, tasks and actors broken down by state, Task Timeline), **Cluster** (nodes, then worker processes, with a CPU/GPU/mem/disk/net snapshot and node detail pages and logs), **Actors**, **Metrics** (time series, which needs Prometheus and Grafana), **Logs** (by node and file, searchable) and **Events** (a chronological list of Job and Autoscaler events). — [Ray Dashboard docs](https://docs.ray.io/en/latest/ray-observability/getting-started.html)
- GitHub Actions: the **Actions** tab has a left sidebar of workflows. Selecting one gives its run list, and a run opens a **workflow run summary** with per-job and per-step status and logs. — [GitHub Docs: view run history](https://docs.github.com/en/actions/how-tos/monitor-workflows/view-workflow-run-history)
- GitHub Actions re-run: a "Re-run jobs" dropdown at the top right of the run summary offers "Re-run failed jobs", and on a completed run each job in the sidebar shows a re-run icon on hover. Dependent jobs re-run too, and new attempts appear alongside the earlier ones. Limits: 30 days, 50 re-runs. — [GitHub Docs: re-run workflows and jobs](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/re-run-workflows-and-jobs); [GitHub Blog: partial re-runs](https://github.blog/news-insights/product-news/save-time-partial-re-runs-github-actions/)
- Argo Workflows UI: the workflow detail page draws a **DAG** whose nodes are coloured by status (green success, red failed, blue running, grey pending), and clicking a node shows its details. This comes from a secondary, likely auto-generated source. — [DeepWiki: Argo Web UI](https://deepwiki.com/argoproj/argo-workflows/3.3-workflow-templates)
- Argo weakness: the graph only renders nodes that already exist in status, so future tasks are invisible while a run is in progress. — [argo-workflows issue #15351](https://github.com/argoproj/argo-workflows/issues/15351)
- Argo Server supplies a **workflow archive**, which is history kept after completion. — [Argo Server docs](https://argo-workflows.readthedocs.io/en/latest/argo-server/)
- AnyLogic Cloud keeps "the inputs and outputs of every experiment ever run on each model version". History is a built-in, permanent record. — [AnyLogic Cloud help (search summary of anylogic.help/cloud/experiment pages)](https://www.anylogic.help/cloud/experiment/about.html)

### Inferences
- The recommended information architecture for p2p-sim is **Home (overview) / New run (chooser of run kinds and presets) / Runs (history table, filter by kind and status) / Run detail (tabs per kind) / Compare (multi-select from Runs) / Cluster (workers)**. The existing tool pages become the "New run" forms and the "live" tab of run detail, rather than top-level destinations.
- Driving compare from table selection and filter state (W&B, AnyLogic checkboxes) is cheaper to build than a separate compare builder. It needs only checkboxes plus a `/compare?ids=a,b` route.
- A Ray-style **Events** feed (worker joined or left, run started or finished) is a cheap, high-value addition to an overview page for demos.

### Gaps
- The exact current MLflow 3.x compare UI (chart view, parallel coordinates, scatter and contour plots) was not confirmed from fetched docs. It is unverified, though widely known to exist.
- Kubeflow Pipelines UI was not researched within the budget.
- Ray job status enum values (PENDING, RUNNING, STOPPED, SUCCEEDED, FAILED) are unverified, because the fetched page names only active, finished and failed.

## Q2. How do simulation tools present model setup and results to non-experts?

### Takeaway
Simulation tools for non-experts put **inputs on the left or top, the live animation or view in the centre, and outputs as charts or monitors**. They grey out or blur outputs until a run exists, and they give **play / step / speed** transport controls. Educational tools (PhET, NetLogo) minimise text and give immediate feedback.

### Cited Findings
- AnyLogic Cloud experiment dashboard: an **Inputs** section with editable model parameters, and an **Outputs** section that stays blurred until the experiment has run. **Run** executes without animation and **Play** runs with animation. After a run, the Run button becomes inactive and shows done. Save and discard of input changes are separate toolbar icons. Users can rearrange inputs and charts in an edit mode. The model is treated as a black box: set inputs, run, observe outputs. Documentation spans Cloud 2.5.2 to 2.8.1. — [AnyLogic Cloud: experiment dashboard](https://anylogic.help/cloud/experiment/dashboard.html); [Inputs](https://anylogic.help/cloud/experiment/dashboard/inputs.html); [Configure](https://anylogic.help/cloud/experiment/dashboard/configure.html)
- AnyLogic Cloud compare: tick checkboxes beside experiment names to open a side-by-side view of inputs and outputs. **Input values that match across compared experiments are shown in grey**, which highlights the differences. The outputs shown come from the first experiment added. (Search summary only, because the page returned 403 to the fetch.) — [AnyLogic Cloud: compare](https://anylogic.help/cloud/experiment/compare.html); [AnyLogic 9 compare](https://anylogic.help/9/cloud/experiment/compare.html)
- NetLogo Interface tab: **buttons** come in "once" and "forever" variants (a forever button repeats until clicked again). **Sliders**, **switches** and **choosers** set global parameters without code. **Monitors** show any reporter's value and "automatically update several times per second". **Plots** have pens and show hover coordinates. The **view** is a 2D world, and a toolbar **speed slider** (non-linear) and a tick counter sit above it. — [NetLogo Interface Tab guide](https://docs.netlogo.org/interfacetab.html)
- PhET: sims are "designed with minimal text". Interactivity, animation and dynamic feedback are its key features. The design principles come from student think-aloud interviews (typically 4 to 6 per sim), and the research is titled "Guiding without feeling guided: implicit scaffolding through interactive simulation design" (Paul, Podolefsky & Perkins, 2013). — [PhET research page](https://phet.colorado.edu/en/research)
- Cisco Packet Tracer: separate **Realtime** and **Simulation** mode tabs (stopwatch icon) at the bottom right. Simulation mode has **Auto Capture / Play**, **Capture / Forward** (single step) and a **Play Speed slider**. An **Event List** records every hop of a PDU, with a Time field and filters by event type. Some sources describe the older 5.x version. — [Packet Tracer official tutorial: Simulation Mode](https://tutorials.ptnetacad.net/help/default/mode_simulation.htm); [NetAcad "Learn to Use Packet Tracer" PDF](https://contenthub.netacad.com/legacy/NetEss/1.0/en/course/files/3.5.2.4%20Packet%20Tracer%20-%20Learn%20to%20Use%20Packet%20Tracer.pdf)
- containerlab: `containerlab graph` serves the topology as a web page, on port 50080 by default, using NeXt UI with themes, zoom and pan. It can also export DOT, Mermaid or draw.io, and can render a subset of nodes. Third-party topoViewer uses Cytoscape.js. — [containerlab graph docs](https://containerlab.dev/cmd/graph/); [Linkletter v0.73 review, 2026](https://brianlinkletter.com/2026/03/containerlab-network-emulator-v0-73-review/); [topoViewer](https://deepwiki.com/asadarafat/topoViewer)

### Inferences
- For p2p-sim's packet-network canvas, borrow Packet Tracer's **Realtime vs Simulation toggle plus an Event List** (a per-packet hop log filtered by type). It maps directly onto discrete-event output and helps examiners follow the run.
- For the queueing batches, borrow AnyLogic's **blurred outputs until run** and its **grey-out-matching-inputs in compare**, both of which are cheap CSS tricks.
- NetLogo-style **monitors** (big numbers that update a few times per second) beside the canvas are the cheapest form of live progress.
- PhET's "minimal text" argues for labels and tooltips over paragraphs on the demo-facing pages.

### Gaps
- OMNeT++ Qtenv run modes (Step, Run, Fast, Express, Run Until) and ns-3 NetAnim were not fetched (404 or skipped). The Qtenv modes are known to the researcher but unverified here, and both are desktop UIs, not web.
- Simul8 and GNS3 web UI were not researched within the budget.

## Q3. Patterns for run status, live progress, presets / quick start, wizard vs single form, verdict-first results, comparing runs, cluster health

### Takeaway
Use a small fixed **status vocabulary with colour and icon** (pending, running, succeeded, failed, plus crashed or killed), **pass/fail checkmarks as the headline verdict** (k6 thresholds), **compare via baseline or starred run** (k6), **re-run or clone from a past run** (GitHub Actions), and a **node list with a resource snapshot** for cluster health (Ray, BOINC).

### Cited Findings
- Status vocabulary (W&B): **Pending** (scheduled, not started), **Running** (recent heartbeat), **Finished**, **Failed** (non-zero exit), **Crashed** (heartbeats stopped, for example the machine died) and **Killed** (forcibly stopped). The split between "Crashed" and "Failed" is useful for a distributed pool where a worker can disappear. — [W&B run states](https://docs.coreweave.com/guides/runs/run-states)
- Colour-coded node status in a DAG view (Argo): green, red, blue and grey. — [DeepWiki: Argo Web UI](https://deepwiki.com/argoproj/argo-workflows/3.3-workflow-templates)
- Verdict first (k6): the end-of-test summary lists thresholds with a **checkmark or cross**, and Grafana Cloud k6 has a **Thresholds tab** with green and red markers. **Cloud Insights** produces scores and recommendations, in categories such as best practice, reliability and system performance. — [k6 end-of-test summary](https://grafana.com/docs/k6/latest/results-output/end-of-test/); [Analyze results in Grafana Cloud](https://grafana.com/docs/learning-paths/run-first-k6-test/analyze-results/); [Cloud Insights reference](https://grafana.com/docs/grafana-cloud/testing/k6/analyze-results/get-cloud-insights/reference)
- Compare (k6): three modes, which are run vs **starred (baseline) run**, two selected runs, and all runs of a script as a **performance-trending chart**. The Thresholds comparison shows previous and current values with pass/fail. — [Grafana Cloud k6: Compare tests](https://grafana.com/docs/grafana-cloud/observe-and-act/testing/k6/analyze-results/test-comparison/)
- Shareable static report (k6 web dashboard): a **Report** button exports a self-contained HTML file, and `K6_WEB_DASHBOARD_EXPORT` exports it automatically at the end of a run. Live updates come every 10 s by default. Graphs appear only if the test runs longer than three aggregation periods. — [k6 web dashboard](https://grafana.com/docs/k6/latest/results-output/web-dashboard/)
- Live charts (Locust): the Charts tab plots RPS, response times and the number of users. The docs teach users to read saturation from the charts ("response times climb steeply while RPS stops increasing"). — [Locust quickstart](https://docs.locust.io/en/stable/quickstart.html)
- Locust distributed mode: the web UI runs only in the master, and the master tracks a worker count. A dedicated workers tab was not confirmed. — [Locust event hooks docs](https://docs.locust.io/en/stable/extending-locust.html); [locust web.py](https://github.com/locustio/locust/blob/master/locust/web.py)
- Re-run as a first-class action (GitHub Actions): "Re-run failed jobs", per-job re-run, and attempts kept side by side. — [GitHub Docs](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/re-run-workflows-and-jobs)
- Cluster health (Ray): Cluster view of node, then workers, with a CPU/GPU/mem/disk/net snapshot. Autoscaler status shows pending, active and failed nodes, and a panel lists resource demands that cannot be scheduled, which explains why a job is stuck. — [Ray Dashboard docs](https://docs.ray.io/en/latest/ray-observability/getting-started.html)
- Volunteer computing (BOINC Manager): new installs open in a **Simple view**, and an **Advanced view** exposes "all information and all control elements". Per-project controls are Update, Suspend/Resume, No new tasks and Reset project. — [BOINC wiki: Simple view](https://github.com/BOINC/boinc/wiki/Simple-view); [BOINC wiki: BOINC Manager](https://github.com/BOINC/boinc/wiki/BOINC-Manager); [PureOS package description](https://software.pureos.net/sw/boinc-manager.desktop)
- Templates (Argo): WorkflowTemplates can be submitted with parameter forms. This is confirmed only for the third-party argowt TUI, not for the official UI. — [argowt](https://github.com/JeronimoMendes/argowt)

### Inferences
- **Status**: adopt W&B's six states. For p2p-sim, "Crashed" fits a worker dropping out mid-replication. Show each state as an icon and colour chip in the runs table, the run header and the overview.
- **Verdict first**: for queueing replications, lead with a k6-style checklist, for example "Mean wait 4.02 s, theory 4.00 s, inside 95% CI: pass", then the CI chart, then the raw table. For attack campaigns, lead with a one-line outcome, then the timeline.
- **Baseline / starred run**: let users star a run as the reference and show deltas against it. This costs less than general N-way compare and suits demos ("this run vs the textbook baseline").
- **Clone / re-run** from run detail: pre-fill the launch form from the stored config. This also delivers "presets" for free, because a preset is just a saved config.
- **Simple vs Advanced** (BOINC) maps onto the two audiences. Examiners get a simple demo view, and developers get advanced controls.
- **Wizard vs single form**: none of the researched products uses a multi-step wizard for launching runs. AnyLogic, NetLogo, Locust and k6 all use a single panel of inputs with a run button. This suggests **a chooser of run kind and preset, followed by one form** rather than a wizard. This is an inference from the absence of wizards, not a sourced claim.
- **Static HTML report export** (k6) is a good fit for handing examiners a result after a demo.

### Gaps
- No primary source was found for "quick start / sample scenario" galleries specifically. NetLogo's Models Library and AnyLogic Cloud's public model gallery are known examples but were not verified in this session.
- A primary-source UX case study on wizard vs single-form launch for job systems was not found.

## Q4. Which patterns fit a small student project vs only large products?

### Takeaway
Most of the high-value patterns are cheap because they are **table + route + stored JSON config** work: a runs history table, status chips, run detail tabs, clone/re-run, baseline compare, verdict-first summaries, an event feed, and HTML export. The expensive patterns, which large products only build because they have many users and metrics, are customisable dashboards, parallel coordinates across many runs, Prometheus/Grafana-backed metrics and DAG graph renderers.

### Cited Findings
- Ray's Metrics view requires Prometheus and Grafana, an external dependency that shows its cost. — [Ray Dashboard docs](https://docs.ray.io/en/latest/ray-observability/getting-started.html)
- The k6 web dashboard is a built-in, zero-infrastructure dashboard on localhost:5665 with HTML export, showing that a small, self-contained live dashboard is viable. — [k6 web dashboard](https://grafana.com/docs/k6/latest/results-output/web-dashboard/)
- AnyLogic's customisable dashboard layout needs a separate "edit mode". — [AnyLogic Cloud: configure dashboard](https://anylogic.help/cloud/experiment/dashboard/configure.html)
- W&B grouping combined with parallel coordinates has confusing aggregation behaviour even in a large product. — [W&B Community](https://community.wandb.ai/t/grouping-with-multiple-fields-for-parallel-coordinates-run-comparer-not-working/5851)

### Inferences (cost estimate is the researcher's judgement)
| Pattern | Source product | Cost for p2p-sim | Fit |
|---|---|---|---|
| Runs history table (kind, status, start, duration, workers, headline metric) with filters | W&B, MLflow, GitHub Actions | Low: persist run records and add one list page | Must-have |
| Status chips (pending, running, finished, failed, crashed, killed) | W&B, Argo | Very low | Must-have |
| Run detail page with tabs (Summary/verdict, Live, Results, Config, Logs/Events) | MLflow, W&B, GitHub Actions | Low to medium: reuse existing tool views as tabs | Must-have |
| Verdict-first summary (checklist vs theory or CI) | k6 thresholds | Low | Must-have, and strong for examiners |
| Clone / re-run from config, and presets as saved configs | GitHub Actions | Low | Must-have |
| Baseline (starred) run compare with deltas | k6 | Low to medium | High |
| Side-by-side compare with matching inputs greyed out | AnyLogic Cloud | Medium: a 2 to 4 column table plus overlaid charts | High |
| Cluster view (worker list with CPU/mem, state, current task) and an events feed | Ray, BOINC | Low to medium: data already exists in the gateway | High |
| Outputs blurred or placeholder until the run produces data | AnyLogic | Very low | Nice |
| Transport controls (play, step, speed) and a packet event list | Packet Tracer, NetLogo | Medium | High for the network and attack visualisations |
| Simple vs Advanced view toggle | BOINC | Low | Nice for demos |
| Static HTML report export | k6 | Medium | Nice |
| Customisable drag-and-drop dashboards | AnyLogic, W&B | High | Skip |
| Parallel coordinates and N-run sweeps | W&B, MLflow | High | Skip unless parameter sweeps arrive |
| External metrics stack (Prometheus/Grafana) | Ray | High (operations) | Skip |
| Live DAG renderer of tasks | Argo, GitHub Actions | Medium to high | Optional: PDES partitions could use a simple static graph instead |

### Gaps
- No published implementation-cost data exists for these patterns. The table above is the researcher's estimate.
