# Usability audit of the current p2p-sim web UI (main, 2026-11-28)

Method: heuristic audit against Nielsen's 10 heuristics, using the source code (`web/src/**`, cited as `file:line`) and the running app at http://localhost:8090 (gateway, 3 healthy nodes, 41 stored runs). Screenshots are in this folder. The original set (`cluster`, `network`, `attack`, `traffic`, `launch`, `report`.png, 1440px wide) was extended with: `mobile-{cluster,network,launch,attack,traffic}.png` (390px), `launch-unstable.png`, `live-mm1-running.png`, `live-mm1-finished.png`, `live-mm1-lost.png`, `live-network-complete.png`, `live-pdes-complete.png`, `report-network.png`, `report-pdes-ok.png`, `report-pdes.png` (blank, crash), `report-attack-failed.png`, `traffic-running.png`, `network-watch-live.png`, `attack-analyze.png`, `notfound.png`. Puppeteer scripts: `/home/pythagoras/.claude/jobs/cf523189/tmp/audit{,2,3}.mjs`. Side effect: auditing started two small M/M/1 batches (60 replications each, on node-1). No source files were changed.

"Source" links below point to repo-relative paths. Severity uses Nielsen's 0–4 scale (4 = usability catastrophe).

---

## 1. Information architecture and navigation

### Takeaway
The sidebar lists five sibling items: one monitoring page (Cluster), three run kinds that are each a "lab" with its own launcher (Network, Attack, Traffic) and one generic-sounding launcher that only handles M/M/1 (Launch run). Past runs and reports have no entry point at all: you can reach them only from the URL you land on right after starting a run. The gateway already lists 41 runs through `GET /api/runs`, and the UI never calls it. There is no "home" that explains what the platform does or where to begin.

### Cited Findings
- **Top-level destinations.** The sidebar holds exactly five links under the caption "SIMULATION CONTROL": Cluster, Network, Attack, Traffic, Launch run — [App.tsx:249-256](web/src/App.tsx). The default route is `#/cluster` — [App.tsx:22](web/src/App.tsx). The brand link also goes to Cluster — [App.tsx:248](web/src/App.tsx).
- **Hidden routes.** `#/live/<id>` and `#/report/<id>` exist but appear nowhere in the nav — [App.tsx:266-267](web/src/App.tsx). Anything else falls through to a bare "Page not found" with one link back to Cluster — [App.tsx:268](web/src/App.tsx), `notfound.png`.
- **No run history.** The API client defines `listRuns(limit, offset)` — [api/client.ts:26, 96-99](web/src/api/client.ts) — and the gateway serves `GET /api/runs` — [gateway/internal/server/server.go:79](gateway/internal/server/server.go). `grep listRuns` over `web/src/**/*.tsx` finds no caller. The live gateway returned 41 runs (M/M/1, network, PDES, attack; complete, failed, coordinator_lost), none of which a user can find from the UI.
- **History was removed on purpose.** The declutter plan dropped the disabled "History · SOON" nav item: "Keep the route absent; `#/history` already falls through to the not-found state" — [docs/superpowers/plans/2026-11-04-ui-declutter.md:59](docs/superpowers/plans/2026-11-04-ui-declutter.md). It also says: "Non-goal (deliberate): the History page itself … belongs to a later gateway task" — same file, line 197. The gateway side now exists (see above).
- **"Launch run" is M/M/1 only, but its label is generic.** The page's lede says "Configure an independent replication batch", and section 02 is "M/M/1 input rates" — [LaunchPage.tsx:212, 246](web/src/pages/LaunchPage.tsx). Network, PDES and attack runs start from their own pages. The same route also re-submits network/PDES runs when it gets `?resubmit=` — [LaunchPage.tsx:143-144, 228-239](web/src/pages/LaunchPage.tsx).
- **Two different M/M/1 entry points with different vocabulary.** Traffic (a live single-queue stream: "Arrival rate λ", "Service rate μ", "Speed (time units/s)") — [TrafficPage.tsx:328-331](web/src/pages/TrafficPage.tsx). Launch run (a replication batch: "Arrival rate (λ)", "Simulation time", "Warmup time") — [LaunchPage.tsx:22-25](web/src/pages/LaunchPage.tsx). Neither page mentions the other.
- **Network page splits run controls across its length.** "Watch live" and "Run 30 copies on all nodes" sit in the run bar at the top — [NetworkPage.tsx:246-276](web/src/pages/NetworkPage.tsx). The PDES launcher ("1. Preview split", "2. Run partitioned") is a separate panel rendered after the editor and the full Flows and Failures lists — [NetworkPage.tsx:402-424](web/src/pages/NetworkPage.tsx), [NetworkPdesPanel.tsx:468-520](web/src/components/NetworkPdesPanel.tsx). At 1440px its heading sits at about y≈1,630px and its Run button at about y≈1,800px on a 1,990px page (`network.png`). On mobile it is at about 2,400px of 2,836px (`mobile-network.png`).
- **The PDES seed is hidden in a grid-generator disclosure.** The only seed input on the Network page is inside "Need a bigger network? Generate a grid" — [NetworkPdesPanel.tsx:502-516](web/src/components/NetworkPdesPanel.tsx). The same `seed` also drives "Run N copies" and PDES runs — [NetworkPage.tsx:152, 193](web/src/pages/NetworkPage.tsx).
- **Attack does not follow the run → live → report pattern.** M/M/1, network and PDES navigate to `#/live/<id>` after submit — [App.tsx:241-243](web/src/App.tsx), [NetworkPage.tsx:153, 194](web/src/pages/NetworkPage.tsx). The Attack page instead polls in place and swaps its own player data — [AttackPage.tsx:90-121, 170-196](web/src/pages/AttackPage.tsx). It never shows a link to the stored run or report, although `#/report/<attack id>` exists (`report-attack-failed.png`).
- **Report pages use different names for the same actions.** M/M/1 report: "Live view" and "Copy as JSON" — [ReportPage.tsx:144-145](web/src/pages/ReportPage.tsx). Network report: "Edit network", "Progress", "Copy as JSON" (`report-network.png`). PDES report: "Network lab", "Progress", "Copy as JSON" — [PDESReport.tsx:38-40](web/src/pages/PDESReport.tsx). Attack report: "Threat lab", "Progress", "Copy JSON" (`report-attack-failed.png`). The nav item is called "Attack", not "Threat lab".
- **The top bar carries no navigation.** It shows a static caption ("Node pool simulator harness") and "GATEWAY" — [App.tsx:260](web/src/App.tsx). Live and report pages have no breadcrumb, and no nav item is highlighted while you are on them (`live-mm1-running.png`: none of the five items is active).

### Inferences
- A non-expert has no starting point. Cluster is an ops dashboard, not a welcome page, and the nav doesn't say which item "runs a simulation".
- Without a runs list, any refresh, closed tab or later visit loses access to results. For a demo this means re-running everything, or copying base64 run IDs into the URL. This is the largest IA gap.
- Natural top-level groupings would be (a) Run / New simulation, with a run-kind chooser; (b) Runs / Results, as a history list; (c) Cluster. Network/Attack/Traffic would become run-kind workspaces.

### Gaps
- I could not tell whether the gateway's run list survives a gateway restart (it was populated here) or how many runs it keeps.

---

## 2. Task flows: "run my first simulation and read the result"

### Takeaway
Every flow except Traffic needs at least one non-obvious step: choosing a "coordinator", previewing a partition plan, clicking "View report" after completion, or knowing that Attack defaults to a browser-only model. Two flows have real defects. Network batches show "0 / 30" progress even when complete. One stored PDES report crashes the whole app to a blank page.

### Cited Findings
**A. M/M/1 batch (Launch run).**
1. Click "Launch run".
2. Accept or change the coordinator, λ, μ, simulation time, warm-up and replications. Defaults are pre-filled from `/api/config` — [LaunchPage.tsx:119-141](web/src/pages/LaunchPage.tsx).
3. Click "Start simulation". This auto-navigates to `#/live/<id>` — [App.tsx:241-243](web/src/App.tsx).
4. Watch the progress bar and the Complete / In flight / Pending / Failed counts (`live-mm1-running.png`).
5. On completion a green "Batch complete" banner appears with a "View report" button. There is no auto-advance — [LivePage.tsx:468-473](web/src/pages/LivePage.tsx), `live-mm1-finished.png`.
6. Read the report: verdict PASS, three dot-whisker cards, timing, parameters (`report.png`).

Minimum 3 clicks. The flow is clean. Jargon needed: coordinator, λ, μ, warm-up, replications, ρ, W, L, CI.
- The ρ ≥ 1 validation is good. There is an inline field error ("Lambda must be less than mu; the node rejects unstable queues"), ρ turns red, and Start is disabled (`launch-unstable.png`, [LaunchPage.tsx:294-297](web/src/pages/LaunchPage.tsx)). But the message uses "Lambda"/"mu" in words while the label uses the symbols.
- On mobile the "Start simulation" card appears *above* the form, before any input (`mobile-launch.png`).

**B. Network replication batch.**
1. Click "Network". The canvas loads the last-saved or sample network — [NetworkPage.tsx:22, 49-51](web/src/pages/NetworkPage.tsx).
2. Click "Run 30 copies on all nodes" — [NetworkPage.tsx:267-270](web/src/pages/NetworkPage.tsx).
3. The live page shows *"Distributed replications 0 / 30 · 0%", Complete 0, Pending 30, Elapsed "--"* even after the run is complete. The header badge says "Complete" at the same time (`live-network-complete.png`). Cause: [LivePage.tsx:428-430](web/src/pages/LivePage.tsx) treats any status with a `kind` field as non-legacy and falls back to `{pending: total, complete: 0}`. The gateway returns `{"kind":"network","complete":30,"pending":0,…}` for network runs (verified via `/api/runs`). So the progress bar never moves for network batches, while running or after.
4. Click "View report". You get a long report (3,186px): status, replay player, combined results with ± CI, charts with failure markers, Flows/Links/Routers tables (`report-network.png`).

**C. PDES (partitioned) run.**
1. Click "Network".
2. Scroll about 1,500px past the editor, Flows and Failures to the PDES panel (`network.png`).
3. Choose partitions.
4. Click "1. Preview split" (required, because "2. Run partitioned" is disabled until a plan exists — [NetworkPdesPanel.tsx:481-487](web/src/components/NetworkPdesPanel.tsx)). The canvas, now scrolled out of view, is coloured by partition. A summary of "Lookahead / Windows / Cut links / Routers per node" appears — [NetworkPdesPanel.tsx:490-495](web/src/components/NetworkPdesPanel.tsx).
5. Click "2. Run partitioned". This navigates to "PDES progress".
6. Click "View report".

Minimum 4 clicks plus a long scroll. The preview result shows on a canvas that is out of view on any screen under about 1,700px tall.
- Errors from PDES preview or run are set into the page-level notice at the very top of the page — [NetworkPage.tsx:182, 196, 244](web/src/pages/NetworkPage.tsx). When you click at y≈1,800 the error appears about 1,500px above, off screen. The same applies to "Generate and replace canvas" feedback — [NetworkPage.tsx:168-170](web/src/pages/NetworkPage.tsx).
- **Crash.** Opening `#/report/<most recent PDES run>` produced a blank white page (`report-pdes.png`). Console: `PAGEERROR Cannot read properties of undefined (reading 'type')`, preceded by SVG `NaN` viewBox errors. That run's scenario has flows without `pattern` and nodes without x/y (it was probably submitted via the API or a script). Because there is no React error boundary, the whole SPA unmounts, including the sidebar. In my first puppeteer pass every later hash navigation in the same tab also stayed blank until a full reload. The same run's live page renders, but its "Live network" map collapses every node into the top-left corner (`live-pdes-complete.png`). A well-formed PDES report renders fine (`report-pdes-ok.png`).

**D. Attack campaign.**
1. Click "Attack". The campaign *auto-plays immediately* in "Local model" mode, computed in the browser — [AttackPage.tsx:27, 31](web/src/pages/AttackPage.tsx), `attack.png`. So the default experience does not use the distributed cluster at all.
2. To use the cluster, pick "Node worker" or "PDES pool" in Execute. Optionally click "Preview placement", then "Run on N partitions" — [AttackExecution.tsx:7-10, 113-119](web/src/components/attack/AttackExecution.tsx).
3. Status shows as a small badge inside the Execute panel, and the player swaps to remote data when done — [AttackPage.tsx:116-121](web/src/pages/AttackPage.tsx).
4. Results are in "Analyze", which is collapsed by default — [AttackPage.tsx:306](web/src/pages/AttackPage.tsx). There is no link to the stored report.

Every stored attack run on this gateway is `failed`. The failed report shows the raw Go error "merge partition metrics: read simulation output: bufio.Scanner: token too long" and six "--" tiles (`report-attack-failed.png`).
- Changing any slider silently discards the remote run and reverts to the local model — [AttackPage.tsx:85-88](web/src/pages/AttackPage.tsx).

**E. Live M/M/1 traffic stream (Traffic).**
1. Click "Traffic".
2. Optionally choose a preset ("Light · ρ 0.5", "Busy · ρ 0.9", "Overloaded · ρ 1.2").
3. Click "Start traffic". The button turns into a red "Stop", the badge reads "Streaming", and the queue animates with live theory lines on the charts (`traffic-running.png`).

1–2 clicks. This is the most demo-friendly flow. The stream is not stored as a run, so it has no report.

**F. Live network stream.**
1. Click "Network".
2. Click "Watch live". The editor is replaced by a player with "← Editor" — [NetworkPage.tsx:278-280](web/src/pages/NetworkPage.tsx), `network-watch-live.png`.

2 clicks, and good. However, while in live view the PDES panel and "Run 30 copies" stay visible and enabled underneath (`network-watch-live.png`), which mixes modes.

**Destructive actions without confirmation or undo.** "New" empties the canvas — [NetworkPage.tsx:294](web/src/pages/NetworkPage.tsx). Picking a sample replaces the canvas — [NetworkPage.tsx:290](web/src/pages/NetworkPage.tsx). "Generate and replace canvas" — [NetworkPdesPanel.tsx:518](web/src/components/NetworkPdesPanel.tsx). Deleting a router cascades to its links, flows and failures — [NetworkPage.tsx:98-112](web/src/pages/NetworkPage.tsx). None has undo. Autosave to localStorage ([NetworkPage.tsx:49-51](web/src/pages/NetworkPage.tsx)) makes the loss permanent.

### Inferences
- The step counts are fine for M/M/1, Traffic and network live. The problems are discoverability (PDES location, attack's local-by-default) and lack of trust (network batch progress stuck at 0, blank-page crash, raw backend errors).
- Every batch-style flow ends with "View report" as a manual step. Auto-advancing, or at least showing the report inline, would remove a step during a demo.

### Gaps
- I did not reproduce a real coordinator loss or a node failure mid-run. The lost-coordinator banner was observed only on a stored run (`live-mm1-lost.png`).
- I did not run a successful pool attack campaign, since all stored ones failed and the user's notes say attack work is halted. So the success path for remote attack is unverified.

---

## 3. Language: jargon and symbols shown to users

### Takeaway
The UI mixes three registers: queueing-theory notation (λ, μ, ρ, W, L, CI), distributed-systems internals (coordinator, partitions, lookahead, windows, barrier wait, cut links, tokens, lock-step) and a cinematic security-ops voice (OP. FLOODGATE, estate, egress, posture, SLO, STEALTH). Plain-language help exists in places (Network lede, Traffic lede, flow summaries), but symbols are usually shown without a definition, and the same concept is named differently on different pages.

### Cited Findings
| Term / symbol | Where shown | Explained? |
|---|---|---|
| λ, μ | Launch field labels [LaunchPage.tsx:22-23](web/src/pages/LaunchPage.tsx); Traffic labels [TrafficPage.tsx:328-329](web/src/pages/TrafficPage.tsx); live meta "λ / μ" [LivePage.tsx:454](web/src/pages/LivePage.tsx) | Partly (Launch help text "Requests arriving per simulation time unit"); none on Traffic or Live |
| ρ "Capacity in use (ρ)", presets "ρ 0.5/0.9/1.2", "ρ ≥ 1 grows the queue" | [LaunchPage.tsx:294](web/src/pages/LaunchPage.tsx); [TrafficPage.tsx:26-28](web/src/pages/TrafficPage.tsx); `traffic.png` | Partly |
| W, L ("Expected time in system · W") | Launch aside [LaunchPage.tsx:295](web/src/pages/LaunchPage.tsx); report cards "vs theoretical W/L" [ReportPage.tsx:25, 168-170](web/src/pages/ReportPage.tsx); Traffic chart "theory L = 9.00" | Label plus symbol, OK |
| M/M/1 | Launch section 02, report title "Metrics vs M/M/1 theory" [ReportPage.tsx:166](web/src/pages/ReportPage.tsx) | No |
| CI / 95% CI, "theory in CI", "Within tolerance" | Report [ReportPage.tsx:33-35, 166](web/src/pages/ReportPage.tsx); verdict detail raw string "theoretical W in CI: true, L in CI: true" (`report.png`) | Legend only ("Dot: mean · whisker: 95% CI"); `true`/`false` booleans shown raw |
| Replications / copies | Launch "Replications"; Network "Copies"/"Average many copies"; network report "30 independent copies"; live "Distributed replications" | Same concept, two names |
| Coordinator | Launch section 01 "One node owns this batch's live state"; Attack Execute "Coordinator"; live meta | Short note only; Network page calls it "Run on" [NetworkPage.tsx:249](web/src/pages/NetworkPage.tsx) |
| Warm-up time | [LaunchPage.tsx:25](web/src/pages/LaunchPage.tsx) | "Discarded before measurement" |
| Serial baseline / "Also run it on one node" | Launch advanced [LaunchPage.tsx:288](web/src/pages/LaunchPage.tsx) vs PDES [NetworkPdesPanel.tsx:480](web/src/components/NetworkPdesPanel.tsx) | Same idea, two names |
| PDES, Partitions, Lookahead, Windows, Cut links, "Routers per node" | PDES panel [NetworkPdesPanel.tsx:471, 477, 491-494](web/src/components/NetworkPdesPanel.tsx); live "Simulation windows" [LivePage.tsx:583](web/src/pages/LivePage.tsx) | Panel title explains ("Split one copy across your nodes"); lookahead/windows not explained |
| "Per-partition timing · compute versus barrier wait" | [LivePage.tsx:638](web/src/pages/LivePage.tsx) | No |
| "Topology tokens split across healthy nodes in lock-step", "lock-step windows", "37 tokens · 0 cut links" | [AttackExecution.tsx:10, 141](web/src/components/attack/AttackExecution.tsx); `report-attack-failed.png` | No |
| OP. FLOODGATE / HANDSHAKE / RED THREAD / SILENT EGRESS, CRITICAL/HIGH/STEALTH, "estate", "Target posture", "Threat index /100", "Containment", "within SLO", "T+ 10.0s", "Offered load 0.15×" | `attack.png`, [AttackRuntime.tsx:10-39, 148-200](web/src/components/attack/AttackRuntime.tsx) | No |
| Topology identifiers "a1c1", "dc1c1", "c2", "home1l" | Failure rows, link labels (`network.png`) | Auto-generated IDs, no friendly name |
| "Slots busy", "PIDs", "Who sees whom", "Answers as …" | Cluster [App.tsx:146, 174, 188](web/src/App.tsx), `cluster.png` | "Who sees whom" has a one-line note |
| Batch ID / run IDs like `batch-node-1-20261128T130120-13259b` | Report subtitle, live meta | Not human-friendly |
| Units: "Length (s)", "Delay (ms)", "Link delay (s)", "Speed (time units/s)", "simulation time unit" | [NetworkPage.tsx:257, 328](web/src/pages/NetworkPage.tsx); [NetworkPdesPanel.tsx:512](web/src/components/NetworkPdesPanel.tsx); [TrafficPage.tsx:330](web/src/pages/TrafficPage.tsx) | Link delay is ms in the inspector and s in the grid generator |
| Raw backend errors | "bufio.Scanner: token too long" (`report-attack-failed.png`); `ApiError.message` passed straight through [LaunchPage.tsx:175](web/src/pages/LaunchPage.tsx), [NetworkPage.tsx:156](web/src/pages/NetworkPage.tsx) | No |

- **Good plain language exists.** Network lede "Draw a network, give it traffic … then watch it live or run many copies across your nodes" — [NetworkPage.tsx:241](web/src/pages/NetworkPage.tsx). Flow summaries such as "bursts of 20 pkt/s (~6 s on, 4 s off)" — [lib/network.ts:92-96](web/src/lib/network.ts). The PDES outlook text "Likely slower than one node: … the nodes spend their time waiting for each other" — [NetworkPdesPanel.tsx:497](web/src/components/NetworkPdesPanel.tsx). The coordinator-lost banner explains causes and the fix (`live-mm1-lost.png`).

### Inferences
- For examiners, the queueing symbols are acceptable *if* each one carries a hover or inline definition. The PDES internals (lookahead, windows, barrier) and the attack theatre language need a "what does this mean" layer or should be moved to an expert disclosure.
- One shared glossary (replication = copy, coordinator, partition, seed) used consistently across pages would remove most of the confusion.

### Gaps
- I have no user-testing data on which terms examiners actually stumble over. The table above is a heuristic judgement.

---

## 4. Visual design and readability

### Takeaway
The light theme is calm and consistent (forest green on off-white, Georgia headings). But the type scale is very small: 68% of font-size declarations are 11px or below, and down to 7px. Muted text fails WCAG AA contrast. The Attack page breaks the visual language with a dark "SOC" console, uppercase bordered section bars and 8px labels. Primary and secondary action hierarchy is inconsistent within the Network page.

### Cited Findings
- **Font sizes.** `style.css` has 234 `font-size` declarations: 7px ×2, 8px ×25, 9px ×26, 10px ×49, 11px ×57, 12px ×33, 13px ×15, ≥14px 27. So **159/234 (68%) are ≤11px and 192/234 (82%) are ≤12px** (counted from [style.css](web/src/style.css) with `grep -o "font-size: var(--length-N)"`). The `--length-*` tokens are literal pixel aliases (`--length-10: 10px`) — [style.css:3-82](web/src/style.css) — so there is no semantic type scale. Examples: field help and section notes at 9–11px (`launch.png`: "Requests arriving per simulation time unit"); `.submit-note` 9px — [style.css:357](web/src/style.css); `.metric-numbers dt` 9px — [style.css:530](web/src/style.css); attack inspector `dt` 7px uppercase — [style.css:996](web/src/style.css); most attack HUD labels 8px — [style.css:951-1076](web/src/style.css).
- **Contrast (WCAG 2.x relative luminance, computed).**
  - Light theme: `--muted #75817c` on `--paper #fbfcf9` is **3.93:1**, on `--canvas #f2f4ef` **3.66:1**, on `--forest-soft #e4f1eb` **3.49:1**. All fail AA 4.5:1 for normal text, and they are used for most small labels. Body ink `#1b2825` on paper is 14.8:1 (fine).
  - SOC theme: `--soc-dim #557a6a` on `#081610` is **3.87:1**, `#3f6557` (region labels) **2.83:1**, `#5e8272` **4.34:1**. All fail AA, and they are applied to 8px text — [style.css:926-936, 977-984](web/src/style.css).
  - Disabled primary buttons render as pale teal with white text ("2. Run partitioned", `network.png`; "Watch live" in `network-watch-live.png`). They look like a styled-but-faint primary rather than clearly disabled, and give no reason (the reason sits in a `title` tooltip — [NetworkPdesPanel.tsx:485](web/src/components/NetworkPdesPanel.tsx)).
- **Fonts.** The body font is `"Segoe UI", "Aptos", sans-serif` — [style.css:109](web/src/style.css). On the Linux/Docker demo machine neither exists, so the generic sans fallback is used. Headings are Georgia/Times — [style.css:226, 245](web/src/style.css).
- **Attack page inconsistency.** It is the only page with uppercase bordered "CONFIGURE / EXECUTE / WATCH / ANALYZE" `<details>` bars — [AttackPage.tsx:240-309](web/src/pages/AttackPage.tsx). It is the only page with a dark console ([style.css:926-936](web/src/style.css)), the only one with header "tags" ("Local model", "Seed 2026"), and the only one whose execution-mode cards use a beige fill. Its report reverts to the light theme with uppercase tiles (`report-attack-failed.png`). 14 `text-transform: uppercase` rules exist in the CSS, concentrated in attack styles.
- **Button hierarchy on Network.** "Watch live" is the filled primary. "Run 30 copies on all nodes" (the distributed feature the project is about) is a ghost button beside it — [NetworkPage.tsx:261, 267](web/src/pages/NetworkPage.tsx). "2. Run partitioned" is a full-width primary bar at the bottom. So the page has two primaries and one ghost for three run types. The toolbar mixes editing tools (Select/Router/Host/Link/Delete), file operations (New/Export/Import) and a sample picker in one wrapping row (`network.png`).
- **Density.** The Network page is 1,990px tall at 1440px. Eleven flow rows and eight failure rows are always expanded as summaries, so the right column (≈1,240px) is far taller than the canvas (≈650px) (`network.png`). The canvas is sticky on wide screens — [style.css:678](web/src/style.css). Network report is 3,186px and PDES report 4,216px, with the topology drawn twice (partition map plus replay) in `report-pdes-ok.png`.
- **Cluster page.** Each node row shows Slots/CPU/Memory/Network/PIDs at 10–11px in grey with very thin bars. Sparklines render as tiny marks (`cluster.png`). The "Who sees whom" matrix is collapsed unless nodes disagree — [App.tsx:101-103](web/src/App.tsx), which is a good choice.
- **Empty states.** Traffic before start shows empty axes 0–6 and "Start the traffic to see packets arrive…" (`traffic.png`), which is acceptable. Network "Events: Failures, reroutes and drops appear here." Cluster has proper Loading/Empty states — [App.tsx:159-162](web/src/App.tsx). There is no empty state for "you have no runs", because there is no runs view.
- **Mobile (390px).** There is no horizontal overflow on any page (scrollWidth = 390 for all five; audit.mjs output). A fixed bottom tab bar replaces the sidebar (`mobile-*.png`). Issues:
  - Launch puts the Start card above the form (`mobile-launch.png`).
  - The Network canvas is very small and the PDES panel is at the very bottom (`mobile-network.png`).
  - The Attack console stacks to about 2,700px, with 8px labels that are illegible at phone size (`mobile-attack.png`).
  - Note: in full-page captures the fixed tab bar appears mid-page. That is a screenshot artefact, not a layout bug.
- **Dark mode.** The light tokens have a `prefers-color-scheme: dark` override — [style.css:168-200](web/src/style.css). There is no manual toggle, and the attack console is dark in both modes.

### Inferences
- Raising the base size to 14–16px for body/help and 12px minimum for labels, plus darkening `--muted` to about `#5f6b66` (≈5.3:1 on paper, estimated), would fix most readability problems without restyling. On a projector in a demo room, 9–11px grey text will be unreadable.
- Bringing Attack into the shared page grammar (light panels, sentence-case section titles), and keeping the dark style only for the live map canvas if desired, would make the product feel like one app.

### Gaps
- I didn't run an automated a11y tool (Lighthouse/axe). The contrast numbers are hand-computed from tokens, not measured per element.

---

## 5. Feedback and status (running, finished, failed)

### Takeaway
Status feedback on the M/M/1 live page is good: a state badge, "updating every 0.5 s", segmented progress with in-flight hatch, explicit lost-coordinator recovery. It is undermined by three things. Network batch progress never updates (a bug). Errors on the long Network page appear off screen. Failures are shown as raw backend strings. There is also no global indicator of a run in progress once you navigate away, and no notification on completion.

### Cited Findings
- **Running.**
  - M/M/1 live shows a "Running" spinner badge, "Distributed replications · updating every 0.5 s", and a progress bar with in-flight hatching plus counts (`live-mm1-running.png`; [LivePage.tsx:440-496](web/src/pages/LivePage.tsx)). Polling uses exponential backoff, with a warning "Status unavailable: … Retrying with backoff" — [LivePage.tsx:361-391, 477-479](web/src/pages/LivePage.tsx).
  - Traffic shows a "Streaming" badge, the button turns into red "Stop", and simulated-time progress is shown (`traffic-running.png`).
  - Network live player shows a "Playing" pill (`network-watch-live.png`).
- **Finished.** A green banner, "Batch complete. The final report is ready. [View report]", with no auto-navigation — [LivePage.tsx:468-473, 635-637](web/src/pages/LivePage.tsx). In the Traffic flow the status becomes "Finished" — [TrafficPage.tsx:264](web/src/pages/TrafficPage.tsx).
- **Wrong progress for network batches.** It shows 0/30, Pending 30 and Elapsed "--" while the badge says Complete (`live-network-complete.png`). Root cause: [LivePage.tsx:428-430](web/src/pages/LivePage.tsx) (`legacyStatus = status && !("kind" in status) ? status : null`). The gateway's network status includes `kind:"network"` with valid counts (checked via `/api/runs`).
- **Failed.**
  - M/M/1 `failed`/`unknown` shows only "The gateway could not determine how this batch ended." — [LivePage.tsx:474-476](web/src/pages/LivePage.tsx). That is non-specific, with no next step.
  - PDES/attack failed states show the backend error text with "Rerun on surviving nodes" and "View failure report" — [LivePage.tsx:621-625](web/src/pages/LivePage.tsx), which is good. But the error text is raw, e.g. "merge partition metrics: read simulation output: bufio.Scanner: token too long" (`report-attack-failed.png`).
  - Coordinator lost shows a clear red banner with cause and a one-click "Resubmit on another node with the same base seed" (`live-mm1-lost.png`, [LivePage.tsx:458-467](web/src/pages/LivePage.tsx)). This is a strong pattern.
- **Errors off screen.** The Network page renders all notices once, above the run bar — [NetworkPage.tsx:244](web/src/pages/NetworkPage.tsx). This includes errors from the PDES panel 1,500px below, from import, and from "Add flow" ("Add at least two hosts first.", [NetworkPage.tsx:123](web/src/pages/NetworkPage.tsx)). There is no scroll-to or toast.
- **Validation.** Launch has inline field errors and blocks submit (`launch-unstable.png`). Network shows up to 5 scenario errors under the run bar — [NetworkPage.tsx:275](web/src/pages/NetworkPage.tsx) — and disables buttons; the disabled reason is otherwise only in `title` tooltips.
- **Crash handling.** There is no error boundary. A malformed stored PDES scenario blanked the whole app (`report-pdes.png`, console `Cannot read properties of undefined (reading 'type')`).
- **Global status.** The sidebar footer shows "● Gateway connection LIVE" — [App.tsx:257](web/src/App.tsx). The dot is static: it is rendered from the build-time `mockEnabled` flag, not from actual connectivity. There is no indicator of active runs on other pages.
- **Cluster.** "Auto refresh · 3 sec" and "Just checked" acknowledgement after manual refresh — [App.tsx:152-155](web/src/App.tsx). Unreachable nodes switch to a "Unreachable" label and an error row — [App.tsx:176-181](web/src/App.tsx).

### Inferences
- Fixing the network-status branch is a one-line logic change with large trust impact during a demo.
- An app-wide error boundary, plus friendly error mapping ("The partitions produced more output than the merge step can read; try fewer/smaller…") with the raw text under "Details", would cover the worst failures.
- A small "Runs" indicator in the shell (count of running runs, linking to the history list) would solve both "where is my run" and "is it still running".

### Gaps
- The "Gateway connection" indicator was not tested with the gateway actually down.

---

## 6. Strengths worth keeping

### Takeaway
The underlying content is strong and in places very good for a demo. Live queue animation with theory overlays, the PASS verdict with dot-whisker CI charts, the network replay with failure markers, the PDES "identical to one node" check, and recovery flows for a lost coordinator are all worth preserving in a redesign.

### Cited Findings
- **Report verdict design.** A large "PASS" card, three metric cards with dot + 95% CI whisker + dashed theory + tolerance band, and "All numbers" disclosure for details (`report.png`; [ReportPage.tsx:20-52, 157-171](web/src/pages/ReportPage.tsx)).
- **Serial vs distributed check.** "Serial and distributed results are identical, seed for seed." with speedup 1.42× — [ReportPage.tsx:54-61, 192](web/src/pages/ReportPage.tsx). The PDES equivalent is "Identical to running the whole network on one node" with speedup 1.21× (`report-pdes-ok.png`).
- **Traffic page.** An animated buffer and server, presets that teach ρ, live charts with "theory L/W" reference lines, and an event feed (`traffic-running.png`). It is the clearest single-concept demo.
- **Network editor.** Plain-language lede, samples, flow summaries in words, failure timeline with DOWN/UP badges, sticky canvas, keyboard Delete/Escape scoped to the canvas — [NetworkPage.tsx:114-120](web/src/pages/NetworkPage.tsx). There is a replay player in reports ("replay any computed copy · same seed, same packets").
- **PDES outlook.** It predicts slower/even/faster than one node in words before you run — [NetworkPdesPanel.tsx:496-500](web/src/components/NetworkPdesPanel.tsx).
- **Resilience UX.** Lost coordinator leads to one-click resubmit with the same seed — [LivePage.tsx:458-467](web/src/pages/LivePage.tsx). The 409 busy coordinator leads to an offer of "Try node-2" — [LaunchPage.tsx:221-226](web/src/pages/LaunchPage.tsx). PDES/attack failure leads to "Rerun on surviving nodes" — [LivePage.tsx:550-581](web/src/pages/LivePage.tsx).
- **Launch form.** A numbered 01/02/03 structure, a live ρ/W/L "Queue snapshot" side panel, and advanced options collapsed (`launch.png`).
- **Accessibility groundwork.** `aria-live` on state badges, `aria-expanded` on disclosures, `role="status"`/`"alert"` on banners, sr-only table caption — [App.tsx:194-205](web/src/App.tsx), [LivePage.tsx:446, 459, 469](web/src/pages/LivePage.tsx). A reduced-motion media query exists — [style.css:879](web/src/style.css).
- **Responsive.** No horizontal scroll at 390px. There is a mobile bottom tab bar.

### Inferences
- A redesign should be mostly IA, typography and consistency, not a rewrite of the visualisations.

### Gaps
- None noted.

---

## 7. Top 10 problems ranked by severity (Nielsen 0–4)

### Takeaway
The most severe issues are no way to find past runs, wrong or blank status (network progress stuck at 0, crash to blank page), and the scattered entry points per run kind. Next come readability (tiny low-contrast text), PDES discoverability, and inconsistency (Attack's separate visual and flow language).

### Cited Findings
1. **No run history or results list (severity 4).** 41 stored runs and `GET /api/runs` exist. `listRuns` is defined in [api/client.ts:96](web/src/api/client.ts) and never called. Reports are only reachable via the post-submit URL. History was removed in the declutter ([2026-11-04-ui-declutter.md:59, 197](docs/superpowers/plans/2026-11-04-ui-declutter.md)). Heuristics: recognition over recall, user control.
2. **Network batch progress always shows 0 / N (severity 4 for demo trust).** It shows "0 / 30 · 0%", Pending 30 and Elapsed "--" while the badge says Complete; the same happens during the run. Cause: [LivePage.tsx:428-430](web/src/pages/LivePage.tsx). Evidence: `live-network-complete.png`. Heuristic: visibility of system status.
3. **A bad record crashes the whole app to a blank page, with no error boundary (severity 3).** `report-pdes.png`; `TypeError … reading 'type'`. The SPA stays blank on later hash navigations until reload. Heuristics: error recovery, error prevention.
4. **Text too small and too low-contrast (severity 3).** 68% of font sizes are ≤11px, the smallest 7px ([style.css](web/src/style.css)). Muted grey is 3.66–3.93:1 and SOC dim text is 2.83–3.87:1, both below AA. Heuristic: aesthetic and minimalist design; accessibility.
5. **Run kinds scattered with mislabeled entry points (severity 3).** "Launch run" is M/M/1-only ([LaunchPage.tsx:212, 246](web/src/pages/LaunchPage.tsx)). Two M/M/1 pages don't reference each other. There is no "new simulation" chooser and no home page explaining the platform. Heuristic: match between system and real world; consistency.
6. **PDES launcher buried, and its feedback off screen (severity 3).** The panel sits about 1,500px below the run bar ([NetworkPage.tsx:402](web/src/pages/NetworkPage.tsx), `network.png`). The preview colours a canvas that is out of view. Errors post to the top-of-page notice ([NetworkPage.tsx:182, 196, 244](web/src/pages/NetworkPage.tsx)). The seed is hidden in the grid generator ([NetworkPdesPanel.tsx:516](web/src/components/NetworkPdesPanel.tsx)). Heuristic: visibility; recognition.
7. **Attack page diverges in look, flow and execution default (severity 3).** It has a dark SOC theme, uppercase zone bars and 8px labels ([AttackPage.tsx:240-309](web/src/pages/AttackPage.tsx), [style.css:926-1076](web/src/style.css)). It auto-plays a browser-local model by default ([AttackPage.tsx:27, 31](web/src/pages/AttackPage.tsx)), so the cluster is not used unless the user changes mode. There is no navigation to live or report, Analyze is collapsed, and editing a slider silently drops the remote result ([AttackPage.tsx:85-88](web/src/pages/AttackPage.tsx)). Heuristic: consistency and standards.
8. **Unexplained jargon and inconsistent naming (severity 2).** λ/μ/ρ/W/L/CI, coordinator, partitions, lookahead, windows, barrier wait, tokens, lock-step, OP. codenames. Replications vs copies; serial baseline vs "also run it on one node"; Live view vs Progress; Attack vs Threat lab; ms vs s for link delay (section 3 table). Heuristic: match with the real world.
9. **Raw backend errors and vague failure states (severity 2).** "bufio.Scanner: token too long" (`report-attack-failed.png`). "The gateway could not determine how this batch ended." with no action ([LivePage.tsx:474-476](web/src/pages/LivePage.tsx)). `ApiError.message` is shown verbatim ([LaunchPage.tsx:175](web/src/pages/LaunchPage.tsx)). Heuristic: help users recognise, diagnose and recover from errors.
10. **Destructive canvas actions with no confirm or undo, and mixed modes in the network live view (severity 2).** New, Samples, Generate-and-replace and cascade delete have no confirmation or undo ([NetworkPage.tsx:98-112, 290, 294](web/src/pages/NetworkPage.tsx); [NetworkPdesPanel.tsx:518](web/src/components/NetworkPdesPanel.tsx)), and localStorage autosave makes the loss stick. In live view, PDES and "Run copies" controls stay active below the player (`network-watch-live.png`). Heuristic: user control and freedom.

Honourable mentions (severity 1–2):
- No auto-advance from live to report.
- Mobile Launch puts Start above the inputs.
- The "LIVE" gateway indicator is static, not real connectivity ([App.tsx:257](web/src/App.tsx)).
- Disabled buttons explain themselves only via `title` tooltips.
- Batch IDs and base64 run IDs are the only run identifiers.
- No nav item is highlighted on live or report pages.
- Body font falls back from Segoe UI/Aptos on Linux.

### Inferences
- Fixes #2, #3 and #9 are code-level fixes. #1, #5, #6 and #7 are information-architecture redesign. #4 and #8 are design-system and copy work.

### Gaps
- The severity ratings are a single evaluator's judgement. Nielsen recommends aggregating 3–5 evaluators.
