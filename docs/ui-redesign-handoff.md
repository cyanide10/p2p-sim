# Web UI redesign — handoff for the next agent

> **Superseded on 2026-11-29.** Its bug fixes, routes and `web/src/lib/` logic still hold. The visual design described here was replaced by the "signal box" redesign (commit `e38b166`, merged in PR #6). For anything visual, read [`2026-11-29-signal-box-ui-handoff.md`](2026-11-29-signal-box-ui-handoff.md). Kept for its history and evidence only.

Read this before continuing the GUI redesign. The design and its evidence are
in [`2026-11-28-web-ui-redesign-report.md`](2026-11-28-web-ui-redesign-report.md)
(the "report"). The report cites screenshots by filename; those lived in a
local research folder that is not in the repo, so retake any you need (see
"How to check your work").

Status as of 2026-11-29: phases 0–4 of the report's plan are done, apart from
the items under "Still open" below. B15 (remote attack runs always failing) is
fixed in the node.

## What is done

| Phase | Done | Where |
|---|---|---|
| Bugs B1–B3 | Network batch progress reads `kind: "network"` statuses; stored scenarios are normalized when they enter the GUI (missing flow patterns, node positions, events); a per-page error boundary stops one crash from blanking the app | `web/src/lib/status.ts`, `web/src/lib/records.ts` (called from `api/client.ts` `getRun`/`listRuns`/`getReport`), `web/src/components/PageErrorBoundary.tsx` |
| 0 | Real gateway connection state (B4); PDES notices beside the PDES panel (B5); notice when an Attack setting change sets aside a pool result (B6); Start after inputs on mobile Launch (B10); plain verdict sentence and "Technical detail" for raw errors (B12) | `lib/connection.ts`, `NetworkPage.tsx` (`notice.at`), `AttackPage.tsx`, `lib/verdict.ts`, `lib/errors.ts`, `components/RunError.tsx` |
| 1 | rem type scale with a 12px floor (`--type-xs/sm/md/lg`); WCAG-AA colours (`--muted` #5f6b66, `--soc-dim` #8b9c92, new `--line-strong`, `--focus`, darker `--flow-2/3/4`, `--amber`, `--coral`, `--sky`); 44px buttons / 40px fields; tabular numerals; 70ch prose; disabled primary style; link delay in ms everywhere (B11, B14) | `web/src/style.css` (tokens at the top; phase-1 block near the end) |
| 2 | Run-centred navigation: Home, New run, Runs, Cluster; one page per run with Live/Results tabs and auto-switch on completion; "N running" chip; redirects from old routes; renamed titles (Queue batch, Live queue, Attack campaign); plainer state labels (Finished, Lost contact) | `lib/routes.ts`, `lib/runs.ts`, `pages/HomePage.tsx` (also `NewRunPage`), `pages/RunsPage.tsx`, `pages/RunDetailPage.tsx`, `App.tsx` |

| 3 | Network: one Run panel (Watch live / Replicate / Split, one primary, seed, PDES summary and notices inside it); undo/redo over every edit (Ctrl+Z / Ctrl+Shift+Z, not inside form fields) with confirm on whole-canvas replace (B7, B8); Flows/Failures collapsed behind counts. Attack: shared light look with the dark styling kept only on the map, sentence-case steps, plain names before codenames, cluster mode by default when nodes are healthy, "Local preview (this browser)", link to the stored run. Queue batch presets; Live queue ↔ Queue batch links carry λ/μ; PDES replay collapsed so the topology is not drawn twice | `pages/NetworkPage.tsx`, `components/NetworkRunPanel.tsx`, `pages/AttackPage.tsx`, `components/attack/*`, `pages/LaunchPage.tsx`, `pages/TrafficPage.tsx`, `pages/PDESReport.tsx`, attack block at the end of `style.css` |
| 4 | Presentation mode (top-bar toggle, remembered per browser); Home examples prefill exact values with seed 2026; Runs: tick rows → Compare, ★ baseline (`lib/baseline.ts`); `#/compare?ids=` table with agreeing rows greyed; `#/help` glossary and demo script; reduced motion in `NetworkPlayer` (`lib/motion.ts`) | `App.tsx`, `pages/HomePage.tsx`, `pages/RunsPage.tsx`, `pages/ComparePage.tsx`, `pages/HelpPage.tsx` |
| B15 | The partition merger read its metrics line through the 1 MiB stream-line limit; `pipeLines` now takes a per-call limit and the merge uses 64 MiB | `node/internal/sim/stream.go`, `network.go`, test in `network_plan_test.go` |

### Still open

- **Per-replication dots on the CI cards.** Reports carry only mean/CI, not
  each replication's value; this needs the node's M/M/1 report to include the
  per-task means first.
- Optional static HTML export of a report.
- The Cluster "Who sees whom" matrix still uses small cells.

### Routes now

```
#/                 Home               #/runs            Runs list
#/new              New run chooser    #/runs/<id>       Run page (?tab=live|results)
#/new/queue        Queue batch form   #/cluster         Cluster
#/new/network      Network workspace  (?focus=split scrolls to the split panel)
#/new/attack       Attack campaign
#/sandbox/queue    Live queue (not stored as a run)          #/compare?ids=a,b Compare runs
#/help             Glossary, how a run works, demo script
Old: #/live/<id> #/report/<id> #/launch #/network #/attack #/traffic -> redirect (lib/routes.ts redirectFor)
```

Use `runHref(id, tab?)` and `NEW_RUN_HREF` from `lib/routes.ts` for links;
never hand-write `#/live/...` or `#/report/...`.

## Earlier plan (kept for reference; see "What is done")

Work in this order. Each item names the report section it comes from.

### Phase 3 — page restructures (report: "Page-by-page changes")

1. **Network workspace Run panel.** Replace the top run bar and the bottom
   PDES panel with one panel at the top of the right column: three modes
   (Watch live / Replicate ×N / Split across nodes), one primary Start button,
   the seed field (move it out of the grid generator), the PDES preview summary,
   and notices rendered inside it. Collapse Flows and Failures with counts.
   Lock or hide batch/split controls while Watch live is running (B7).
   Files: `pages/NetworkPage.tsx`, `components/NetworkPdesPanel.tsx`.
2. **Undo/redo and confirmations on the canvas (B8).** New, Samples, Generate
   and cascading router delete replace work that autosave then makes permanent.
   Add an undo stack over scenario edits and a confirm on whole-canvas replace.
3. **Attack page into the shared look.** Light panels and sentence-case titles
   around the map; keep the dark "control room" only inside the map canvas.
   Default Execute to the cluster when nodes are healthy, label the browser
   mode "Local preview (this browser)", and send a submitted campaign to its run
   page like every other kind. Codenames become secondary text.
   Files: `pages/AttackPage.tsx`, `components/attack/*`, SOC rules in `style.css`.
   Note: every stored remote attack run fails with `bufio.Scanner: token too long`
   in the partition-metrics merge (report B15). That is a backend bug in
   `node/internal/pdes` / `node/internal/sim` (line-buffer size when reading
   partition output) and should be fixed before the cluster becomes the default.
4. **Queue batch presets.** Light / Near saturation / Overloaded at the top of
   `pages/LaunchPage.tsx`; exact fields under one "Advanced".
5. **Live queue ↔ Queue batch.** A "Run this as a stored batch →" link on the
   Live queue that carries λ and μ to `#/new/queue` (add query support to
   `LaunchPage`), and the reverse link.
6. **Reports.** Per-replication dots on the CI cards, and avoid drawing the
   topology twice in PDES reports (`pages/ReportPage.tsx`, `pages/PDESReport.tsx`).

### Phase 4 — demo and comparison (report: "Implementation phases")

1. Presentation mode: top-bar toggle, root font scale 125–150%, thicker chart
   strokes, Advanced/Config hidden; remember per browser (localStorage, wrapped
   in try/catch).
2. Home examples with fixed seeds (today they open default forms; make each
   sample prefill exact values and a seed so a demo is reproducible).
3. Compare: ★ baseline and `#/compare?ids=a,b` with matching inputs greyed;
   select rows on the Runs page.
4. Help/glossary page (`#/help`): λ, μ, ρ, W, L, CI, partitions, lookahead.
5. Reduced motion (B13): `NetworkPlayer.tsx` and `TrafficPage.tsx` animate with
   `requestAnimationFrame` and ignore `prefers-reduced-motion`; add a check and
   a Pause control (WCAG 2.2.2).
6. Optional: static HTML export of a report.

### Small leftovers

- Wording table rows not yet applied: "Replications"/"Copies" → "runs" in form
  labels; "Coordinator" → "Node in charge" on the Live page stat strip and the
  Launch form; ρ shown as "Load: 80% busy".
- The top bar shows "Idle" when nothing runs; it could show the gateway
  version instead.
- Cluster page labels are readable now but the "Who sees whom" matrix still
  uses small cells.

## Rules to keep

- **No text under 12px.** Use `--type-xs` (12px) or larger; never add a
  `font-size: var(--length-N)` with N < 12. Sizes are rem.
- **Colours from tokens only.** Check new text colours reach 4.5:1 and control
  borders / chart marks 3:1 against `--paper` and `--canvas` (light) and the
  dark values. `--line` is for decorative dividers; borders that identify a
  control use `--line-strong`.
- **Plain language first, symbol second:** "Arrival rate (λ)". Raw backend
  messages go under "Technical detail" (`RunError`, `explainRunError`).
- **Data entering the GUI goes through `lib/records.ts`.** The gateway stores
  scenarios exactly as submitted; the API accepts scenarios without GUI fields.
- **Keep:** the PASS verdict with dot + 95% whisker, the "identical, seed for
  seed" checks, the Live queue animation, the PDES "likely slower/faster"
  outlook, lost-coordinator resubmit, and no horizontal scroll at 390px.

## How to check your work

```sh
cd web && npm run typecheck && npm test && npm run build
docker compose -f docker-compose.yml -f docker-compose.web.yml up --build -d   # GUI at :8090
```

For fast iteration, run the dev server against the running gateway:
`GATEWAY_URL=http://127.0.0.1:8090 npx vite --mode gateway --port 8091`.

Browser checks: there is no Chrome; drive `/usr/bin/chromium` with
`puppeteer-core` (installed outside the repo; `npm i puppeteer-core` in a
scratch directory). Screenshot each page you touch at 1440px and 390px, in
light and dark (`emulateMediaFeatures([{ name: "prefers-color-scheme", value: "dark" }])`),
and listen for `pageerror`. On this machine `node` may resolve to the
project's Go binary if `bin/node` exists; use `/usr/bin/node`.

The gateway and nodes reject requests with unknown `Host` names, cross-site
browser headers, and (on the gateway) non-JSON POST bodies; `curl` tests must
send `Content-Type: application/json`. If `POOL_TOKEN` is set on the nodes,
the gateway needs the same value.
