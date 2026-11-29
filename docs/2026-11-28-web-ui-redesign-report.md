# Make every run findable, readable and trustworthy

> **Superseded on 2026-11-29.** Its audit findings and the run-centred structure it proposed were carried forward. The visual design described here was replaced by the "signal box" redesign (commit `e38b166`, merged in PR #6). For anything visual, read [`2026-11-29-signal-box-ui-handoff.md`](2026-11-29-signal-box-ui-handoff.md). Kept for its history and evidence only.

The p2p-sim GUI has strong visualisations wrapped in a structure that hides them. Its biggest UX failure is that **finished runs cannot be found**. The gateway stores runs and serves them at `GET /api/runs` (41 runs on the audit machine), and the client defines `listRuns`, but no page calls it. A report can be reached only from the URL you land on right after submitting ([client.ts:96-99](../web/src/api/client.ts), [server.go:79](../gateway/internal/server/server.go)). Close to that in severity are two trust-breaking bugs. Network batches show "0 / 30 · 0%" while the badge says Complete, and one malformed stored PDES run blanks the whole app because there is no error boundary. Below those sit structural and readability problems. The navigation is organised by tool (Cluster, Network, Attack, Traffic, and a "Launch run" that only handles M/M/1). **68% of font-size declarations are 11px or smaller**, down to 7px. Light-mode muted text reaches only **3.93:1** contrast, below the WCAG AA threshold of 4.5:1. The Attack page uses a third visual language of its own. The fix is mostly information architecture, tokens and copy, not a rewrite. Every mature run tool (W&B, MLflow, GitHub Actions, Ray) is built on the same spine of home, runs table, run detail and re-run, and nearly all of those parts are cheap here because the data already exists. The proposal at the end is ordered so that the first two phases, about a week of work, remove every severity-3 and severity-4 issue a demo audience would see. Later phases add the run-centred navigation, page restructuring and a presentation mode.

## Runs exist on the server but not in the interface

The sidebar offers five sibling destinations under "SIMULATION CONTROL": one monitoring page, three run kinds that each carry their own launcher, and a generic-sounding "Launch run" whose lede is "Configure an independent replication batch" and whose form is M/M/1-only ([App.tsx:249-256](../web/src/App.tsx), [LaunchPage.tsx:212, 246](../web/src/pages/LaunchPage.tsx)). The `#/live/<id>` and `#/report/<id>` routes appear nowhere in the navigation, and no nav item is highlighted while you are on them (`live-mm1-running.png`). Any other path falls through to a bare "Page not found" (`notfound.png`). History was not forgotten. It was removed on purpose in the November declutter, which said the History page "belongs to a later gateway task" ([ui-declutter plan:59, 197](../docs/superpowers/plans/2026-11-04-ui-declutter.md)). The gateway side now exists, so the stated reason no longer holds. For a demo the effect is severe. A refresh or a closed tab loses every result, and the presenter must either re-run everything or paste base64 run IDs into the address bar.

Run kinds are also scattered and inconsistent. Traffic (a live single queue with "Arrival rate λ") and Launch run (a replication batch with "Arrival rate (λ)") are two M/M/1 entry points that never mention each other ([TrafficPage.tsx:328-331](../web/src/pages/TrafficPage.tsx), [LaunchPage.tsx:22-25](../web/src/pages/LaunchPage.tsx)). On the Network page the PDES launcher sits about 1,500px below the run bar, at y≈1,630 on a 1,990px page (`network.png`). Its preview colours a canvas that is already off screen, and its only seed input is hidden inside the "Need a bigger network? Generate a grid" disclosure ([NetworkPdesPanel.tsx:468-520](../web/src/components/NetworkPdesPanel.tsx)). Attack breaks the run → live → report pattern altogether. It polls in place, never links to its stored report, and **auto-plays a browser-local model by default**, so the distributed cluster the project exists to demonstrate is not used unless the user changes mode ([AttackPage.tsx:27, 31, 90-121](../web/src/pages/AttackPage.tsx)). The report pages each name the same actions differently: "Live view" vs "Progress", "Copy as JSON" vs "Copy JSON", and "Threat lab" for a page the nav calls "Attack" ([ReportPage.tsx:144-145](../web/src/pages/ReportPage.tsx), [PDESReport.tsx:38-40](../web/src/pages/PDESReport.tsx), `report-attack-failed.png`).

Comparable tools all converge on one structure. W&B and MLflow put runs in a project-scoped **table** with sortable columns and grouping, open a **run detail page** with an Overview and State field, and build **compare** from the rows you select or filter rather than as a separate tool ([W&B runs table](https://docs.wandb.ai/models/runs/customize-run-display), [W&B run comparer](https://docs.wandb.ai/models/app/features/panels/run-comparer), [MLflow tracking](https://mlflow.org/docs/latest/ml/tracking/)). GitHub Actions makes **re-run** a first-class button on the run summary ([GitHub Docs](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/re-run-workflows-and-jobs)). Ray's dashboard keeps **Overview / Jobs / Cluster / Events** as top-level views ([Ray Dashboard](https://docs.ray.io/en/latest/ray-observability/getting-started.html)). AnyLogic Cloud keeps "the inputs and outputs of every experiment ever run" as a built-in permanent record ([AnyLogic Cloud](https://www.anylogic.help/cloud/experiment/about.html)). The navigation guidance points the same way. Users move between configure, watch, read and compare, and that cross-spoke traffic suits a persistent nav with a run-centred home better than a strict hub-and-spoke ([Pattern Playground](https://pattern-playground.onrender.com/patterns/hub-and-spoke)). NN/g warns against splitting navigation by audience, so one layered design should serve both students and examiners, with no separate "expert" and "novice" trees ([NN/g navigation](https://www.nngroup.com/topic/navigation/all/)).

## Three bugs undermine trust exactly when someone is watching

Live status is well designed on the M/M/1 path. It has a spinner badge, "updating every 0.5 s", segmented progress with an in-flight hatch, backoff warnings, and a lost-coordinator banner with one-click resubmission using the same seed (`live-mm1-running.png`, `live-mm1-lost.png`, [LivePage.tsx:440-496, 458-467](../web/src/pages/LivePage.tsx)). Three defects undercut it. First, **network batch progress never moves**. The live page computes `legacyStatus = status && !("kind" in status) ? status : null`, and the gateway's network status carries `kind:"network"` with valid counts (`complete:30, pending:0`). The page therefore falls back to `{pending: total, complete: 0}` and shows 0/30, Pending 30 and Elapsed "--" beside a Complete badge (`live-network-complete.png`, [LivePage.tsx:428-430](../web/src/pages/LivePage.tsx)). Second, **a malformed PDES record crashes the SPA**. That run's flows have no `pattern` and its nodes have no x/y. The result is SVG `NaN` viewBox errors, then `Cannot read properties of undefined (reading 'type')`, then a white page that takes the sidebar with it and stays blank on later hash navigation until a reload (`report-pdes.png`). The same run's live map piles every node into the top-left corner (`live-pdes-complete.png`). Third, the sidebar's "● Gateway connection LIVE" is rendered from the build-time `mockEnabled` flag, not from actual connectivity ([App.tsx:257](../web/src/App.tsx)).

Error presentation compounds this. The Network page renders every notice once, above the run bar. That includes errors from the PDES panel 1,500px below, from import, and from "Add flow". A click near the bottom of the page therefore produces an error the user cannot see ([NetworkPage.tsx:182, 196, 244](../web/src/pages/NetworkPage.tsx)). Backend errors pass through verbatim, for example "merge partition metrics: read simulation output: bufio.Scanner: token too long" on every stored attack run (`report-attack-failed.png`). An M/M/1 batch in the `failed` state says only "The gateway could not determine how this batch ended.", with no next step ([LivePage.tsx:474-476](../web/src/pages/LivePage.tsx)). The verdict detail prints raw booleans: "theoretical W in CI: true" (`report.png`). Changing any Attack slider silently discards the remote result ([AttackPage.tsx:85-88](../web/src/pages/AttackPage.tsx)). Four canvas operations destroy work with no confirmation or undo, and localStorage autosave makes the loss permanent: New, picking a sample, Generate-and-replace, and router deletion, which cascades to its links, flows and failures ([NetworkPage.tsx:98-112, 290, 294](../web/src/pages/NetworkPage.tsx)). NN/g's status guidance applies directly here. "A lack of information often equates to a lack of control" ([NN/g](https://www.nngroup.com/articles/visibility-system-status/)). Operations longer than 10 s need percent-done, a time estimate and a way to cancel ([NN/g response times](https://www.nngroup.com/articles/response-times-3-important-limits/)). W&B's split between **Failed** and **Crashed** (heartbeats stopped) maps cleanly onto a pool where a worker can vanish ([W&B run states](https://docs.coreweave.com/guides/runs/run-states)).

## Seven-pixel grey labels fail both the monitor and the projector

`style.css` has 234 `font-size` declarations. 159 of them (68%) are 11px or below, and 192 (82%) are 12px or below. The smallest are 7px uppercase attack-inspector labels and 8px SOC section bars and axis ticks ([style.css:951-1076](../web/src/style.css)). Every size goes through roughly 100 literal `--length-N` pixel aliases. A real scale (`--type-xs/sm/md/lg`, `--space-1..6`) is defined but used **zero times**. Established systems put their floor at 12px and their body text at 14px: Carbon's label-01 is 12/16 and body-01 is 14/20, and Atlassian's Body S at 12/16 "should be used sparingly" ([Carbon type sets](https://carbondesignsystem.com/elements/typography/type-sets/), [Atlassian typography](https://atlassian.design/foundations/typography)). Datawrapper puts chart text at ">12px, (almost) black" with two clearly different hierarchy levels ([Datawrapper](https://www.datawrapper.de/blog/text-in-data-visualizations)). Slide-legibility guidance for projection starts at 18–20pt ([Microsoft Support](https://support.microsoft.com/office/tips-for-creating-and-delivering-an-effective-presentation-f43156b0-20d2-4c51-8345-0c337cefb88b), [UF IFAS](https://edis.ifas.ufl.edu/publication/WC104/pdf)). A distance rule gives a minimum text height of about viewing distance ÷ 500 ([ProAV](https://www.proav.de/video/projectionrules.html)). No source covers live software UIs on a projector, so the 13–14px demo floor proposed below is an inference.

Contrast fails in the places that carry most labels. WCAG 1.4.3 requires 4.5:1 for normal text and is not rounded, so 4.499 fails ([W3C](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)). WCAG 1.4.11 requires 3:1 for control boundaries, focus indicators and data marks ([W3C](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)). Computed against those thresholds:

| Token (current) | Measured | Requirement | Verdict |
|---|---|---|---|
| light `--muted` #75817c | 3.93 paper / 3.66 canvas / 3.49 forest-soft | 4.5 text | fail |
| light `--coral` #c54b3d | 4.59 paper / **4.26 canvas** | 4.5 text | fails on canvas |
| amber on `--amber-soft` | 4.44 | 4.5 | fail (`.inline-warning`, `.retry-strip`) |
| coral on `--coral-soft` | 4.03 | 4.5 | fail (error notices) |
| `--line` #dfe5df light / #32413b dark | 1.24 / 1.47 | 3.0 where it is the only control boundary | fail |
| focus ring #e58a53 (light) | 2.52 paper / 2.34 canvas | 3.0 | fail (dark passes at 6.09) |
| SOC `--soc-dim` #557a6a | 4.00 bg / 3.87 panel | 4.5 | fail, used at 7–9px |
| hard-coded #5e8272 / #3f6557 | 4.49 / 2.94 on bg (4.34 / 2.83 on panel) | 4.5 | fail |
| light `--flow-2/3/4` chart marks | 2.73 / 2.10 / 2.61 | 3.0 marks | fail |

Dark-mode text tokens all pass, and so do the light `--peer-*` colours (3.66–6.26). Okabe–Ito cannot be dropped in verbatim either: five of its eight colours fall below 3:1 on near-white paper ([Okabe-Ito reference](https://siegal.bio.nyu.edu/color-palette/)). The Attack page adds a third theme on top of light and dark. It uses separate `--soc-*` colours, 14 uppercase rules, bordered "CONFIGURE / EXECUTE / WATCH / ANALYZE" bars and a beige-filled mode card, and its own report reverts to the light theme (`attack.png`, `mobile-attack.png`, [AttackPage.tsx:240-309](../web/src/pages/AttackPage.tsx)). The body font is `"Segoe UI", "Aptos", sans-serif`. Neither font exists on the Linux demo machine, so the browser's generic sans fallback renders the text ([style.css:109](../web/src/style.css)). Motion is only half handled. The reduced-motion rule covers CSS, but `NetworkPlayer.tsx` and `TrafficPage.tsx` animate with `requestAnimationFrame` and never check `matchMedia('(prefers-reduced-motion: reduce)')`. WCAG 2.2.2 requires a pause control for auto-updating content, with no five-second exception ([W3C 2.2.2](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html), [MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion)).

## Three vocabularies compete for one audience

The UI speaks three registers at once. The first is queueing notation: λ, μ, ρ, W, L, CI and M/M/1. The second is distributed-systems internals: coordinator, partitions, lookahead, windows, barrier wait, cut links, tokens and lock-step. The third is a cinematic security-ops voice: OP. FLOODGATE, estate, posture, Threat index /100, within SLO ([AttackRuntime.tsx:10-39](../web/src/components/attack/AttackRuntime.tsx), [AttackExecution.tsx:10, 141](../web/src/components/attack/AttackExecution.tsx)). One concept also carries several names. The same thing is called "Replications", "Copies", "Average many copies" and "Distributed replications". The serial check is "Serial baseline" on one page and "Also run it on one node" on another. The coordinator is "Coordinator" on Launch and "Run on" on Network. Link delay is in ms in the inspector and in s in the grid generator ([NetworkPage.tsx:249, 328](../web/src/pages/NetworkPage.tsx), [NetworkPdesPanel.tsx:480, 512](../web/src/components/NetworkPdesPanel.tsx)). The ρ ≥ 1 validation is good, but its message says "Lambda must be less than mu" beside labels that use the symbols (`launch-unstable.png`). Good plain language does exist elsewhere: the Network lede, flow summaries such as "bursts of 20 pkt/s (~6 s on, 4 s off)", and the PDES outlook "Likely slower than one node … the nodes spend their time waiting for each other" ([lib/network.ts:92-96](../web/src/lib/network.ts), [NetworkPdesPanel.tsx:497](../web/src/components/NetworkPdesPanel.tsx)).

The research supports a layered approach rather than a toggle. GOV.UK holds that specialist content is not exempt from plain English, and that a technical term should "always" be explained in plain English ([GOV.UK clear language](https://guidance.publishing.service.gov.uk/writing-to-gov-uk-standards/writing-guidelines/clear-language/)). The Home Office pattern puts the gloss beside the term ([Home Office](https://design.homeoffice.gov.uk/content-style-guide/designing-for-limited-english)). Progressive disclosure helps novices and experts alike, but more than two levels "typically have low usability" ([NN/g](https://www.nngroup.com/articles/progressive-disclosure/)). Essential information must not live in tooltips ([NN/g tooltips](https://www.nngroup.com/articles/tooltip-guidelines/)), and that rule convicts the disabled-button reasons that currently sit only in `title` attributes ([NetworkPdesPanel.tsx:485](../web/src/components/NetworkPdesPanel.tsx)). For results, the evidence favours putting the verdict first ([NN/g inverted pyramid](https://www.nngroup.com/articles/inverted-pyramid/)) and showing numeric uncertainty ranges. A study of 5,780 participants found that numeric ranges cost little trust, and that most of the trust loss came from verbal hedges ([van der Bles et al., PNAS 2020](https://pmc.ncbi.nlm.nih.gov/articles/PMC7149229)). One caveat matters for the dot-whisker cards. Readers shown 95% confidence intervals overestimate effects compared with readers shown prediction intervals ([Hofman, Goldstein & Hullman, CHI 2020](https://www.hullmanlab.northwestern.edu/paper/2020/02/01/visualizing-inferential-uncertainty.html)). Each whisker should therefore say explicitly that it is the range for the *average* over N runs, and per-replication dots help ([Wilke, ch. 16](https://clauswilke.com/dataviz/visualizing-uncertainty.html)). Onboarding should be "pull", not "push". NN/g finds that tours "don't result in better task performance", while empty states with direct links and demo data do ([NN/g onboarding](https://www.nngroup.com/articles/onboarding-tutorials/), [NN/g empty states](https://www.nngroup.com/articles/empty-state-interface-design/)).

## Redesign proposal

The design principle is **one app, organised around the run**. The existing tool pages become the "new run" forms for their kinds and the "live" view of a run, and they stop being top-level destinations. Nothing in the audit argues for rewriting the visualisations themselves. The cost estimates below are the author's judgement for one student developer who knows the codebase. None comes from a source.

### Information architecture and sitemap

```
Sidebar (desktop) / bottom tabs (mobile, 4 items)
  Home · New run · Runs · Cluster              Help (footer)    [● 2 running] chip in top bar

#/                    Home
                        what p2p-sim does (2 sentences) · [Start a run] · 4 sample scenarios
                        Running now (live progress rows) · Recent runs (5) · Cluster strip (3/3 healthy)
                        Events feed (worker joined/left, run started/finished)
#/new                 New run: chooser cards, each "what it shows" + "uses the cluster? yes/no"
  #/new/queue           Queue batch (M/M/1 replications)     ← today's Launch run
  #/new/network         Network workspace (editor + Run panel: Watch live | Replicate ×N | Split across nodes)
  #/new/attack          Attack campaign                      ← today's Attack (Configure + Execute)
  #/sandbox/queue       Live queue sandbox (not stored)      ← today's Traffic
#/runs                Runs table: name, kind, status chip, started, duration, nodes, headline result
                        filters kind/status · ★ baseline · checkbox → [Compare]
  #/runs/<id>           Run detail. Tabs: Summary | Live | Results | Config | Events
                        header actions: Re-run · Clone & edit · Copy JSON · Export HTML
#/compare?ids=a,b     Side-by-side; matching inputs greyed
#/cluster             Workers (today's Cluster, unchanged in substance)
#/help                Glossary + "how a run works" + demo script
Redirects: #/live/<id> → #/runs/<id>?tab=live · #/report/<id> → #/runs/<id> · #/launch → #/new/queue
           #/network #/attack #/traffic → their new homes · unknown → Home (with message), not a dead end
```

Four primary items stay well under the 7–9 danger point for hub destinations ([IA reference](https://cdn.jsdelivr.net/npm/@hegemonart/get-design-done@1.60.4/reference/information-architecture.md)). The run-status chip in the top bar answers "is my run still going?" from any page. It replaces the static caption "Node pool simulator harness". The nav item for the current section stays highlighted on run detail pages.

### Key screens

```
HOME                                                        RUN DETAIL · Summary tab
┌───────────────────────────────────────────────┐          ┌──────────────────────────────────────────────┐
│ p2p-sim  Run discrete-event simulations across │          │ Runs › Queue batch · 28 Nov 13:01  [Finished]│
│ a pool of machines and check them vs theory.   │          │ [Re-run] [Clone & edit] [Copy JSON] [Export] │
│                              [ Start a run ]   │          ├──────────────────────────────────────────────┤
│ Try a sample:                                  │          │ ✓ Matches theory                             │
│ [Queue at 80% load] [Packet network] [Split    │          │ Waiting time 2.01 s measured vs 2.00 s       │
│  across 3 nodes] [Attack campaign]             │          │ predicted; inside the range for the average  │
├──────────────── Running now ──────────────────┤          │ (95% CI over 60 runs).                       │
│ ● Network ×30   Replication 12 of 30 ▓▓▓░░ 2m │          ├──────────────────────────────────────────────┤
├──────────────── Recent ───────────────────────┤          │ [W card] [L card] [ρ card]  dot=mean,        │
│ ✓ Queue batch  Matches theory   13:01  ›      │          │ whisker=95% CI of the average, dashed=theory │
│ ✗ Attack       Failed: output too large  ›    │          ├──────────────────────────────────────────────┤
│ Cluster: 3 of 3 nodes healthy  ›   Events ›   │          │ Serial vs distributed: identical, 1.42× faster│
└───────────────────────────────────────────────┘          │ ▸ All numbers   ▸ Parameters                 │
                                                            └──────────────────────────────────────────────┘
NETWORK WORKSPACE (#/new/network)
┌ toolbar: [Select][Router][Host][Link][Delete] | [Undo][Redo] | File ▾ (New, Import, Export) | Samples ▾ ┐
│ canvas (sticky)                         │ Run panel (top of right column, always visible)              │
│                                         │  ( ) Watch live — one copy, animated, this browser          │
│                                         │  ( ) Replicate — [30] copies across all nodes   seed [2026] │
│                                         │  ( ) Split one copy across nodes — partitions [3]           │
│                                         │      [Preview split] → summary shown here, canvas recoloured│
│                                         │  [ Start ]   ← one primary; disabled reason written below it│
│                                         │  inline errors/notices render HERE, next to the action      │
│                                         │ ▸ Flows (11)   ▸ Failures (8)   ← collapsed, with counts    │
└─────────────────────────────────────────┴──────────────────────────────────────────────────────────────┘
```

### Page-by-page changes

| Page | Change | Why |
|---|---|---|
| Home (new) | Two-sentence purpose, one primary "Start a run", four one-click sample scenarios with fixed seeds, running/recent runs, cluster strip, events feed; the empty state teaches ("No runs yet — try a sample") | No starting point today; NN/g empty-state and demo-data guidance; a deterministic fallback if workers fail mid-demo |
| Runs (new) | Table backed by `listRuns(limit, offset)`; plain status chips (Queued, Running, Finished, Failed, Crashed, Cancelled) with icon + word; human names ("Queue batch · 28 Nov 13:01") with the batch ID secondary; ★ baseline; multi-select compare | Severity-4 gap; W&B/MLflow/GitHub spine |
| Run detail | Merge Live + Report into one route with tabs; **auto-switch to Summary on completion** with a toast; same action names for every kind; Re-run and Clone & edit prefill the form from the stored config | Removes the manual "View report" step and the four naming variants |
| Queue batch (Launch) | Rename; Start card moves **below** the form on mobile; keep the 01/02/03 structure and live ρ/W/L snapshot; presets (Light / Near saturation / Overloaded) at the primary level, exact fields under one "Advanced" | `mobile-launch.png`; two-level disclosure |
| Live queue (Traffic) | Keep as the flagship demo; add a "Run this as a stored batch →" link that carries over λ/μ; add Pause and honour reduced motion in JS | The only M/M/1 page that never mentions the other; WCAG 2.2.2 |
| Network workspace | One Run panel at the top of the right column with three modes and **one** primary button (today: two primaries + a ghost); seed moves out of the grid generator into the panel; PDES preview summary shown next to the canvas; notices render beside the control that raised them; Flows/Failures collapsed with counts; Undo/Redo plus confirm on New/Sample/Generate; Live view locks or hides the batch/PDES controls; one unit for link delay (ms) | `network.png`, `network-watch-live.png`, audit §2 C/F |
| Attack | Adopt the shared page grammar (light panels, sentence-case titles, 12px floor); keep the dark "control room" only on the map canvas or derive it from global tokens; default Execute to the cluster when nodes are healthy, and label "Local preview (this browser)" plainly; submit → run detail like every other kind; warn before a slider edit discards a remote result; move codenames and severity theatre into secondary text | Audit severity 3 inconsistency; cluster not used by default |
| Reports (all kinds) | Verdict sentence first ("Waiting time matches theory: 2.01 s vs 2.00 s"); whisker caption "range for the average over N runs (95% CI)"; per-replication dots on the CI cards; raw booleans → "inside the range: yes"; avoid drawing the topology twice in PDES reports | `report.png`, `report-pdes-ok.png`; CHI/PNAS evidence |
| Failure states | Friendly sentence + next action + raw error under "Details" (e.g. "The partitions produced more output than the merge step could read. Try fewer partitions or a shorter run." ▸ Details: `bufio.Scanner: token too long`); unknown-end M/M/1 gets "Re-run" and "Check cluster" actions | `report-attack-failed.png`, [LivePage.tsx:474-476](../web/src/pages/LivePage.tsx) |
| Cluster | Keep substance; raise labels to 12px+ and thicken bars and sparklines; keep the auto-collapsed "Who sees whom" matrix | `cluster.png` |
| Not found | Redirect old routes; unknown routes show a message plus links to Home and Runs | `notfound.png` |
| Presentation mode (new) | Top-bar toggle: root scale 125–150%, thicker chart strokes and larger axis labels, light high-contrast theme, Advanced/Config panels hidden, verdict enlarged; persisted per browser | Projector legibility guidance; BOINC simple/advanced precedent ([BOINC](https://github.com/BOINC/boinc/wiki/Simple-view)) |

### Token changes with exact values

| Token | Current | Proposed | Result |
|---|---|---|---|
| light `--muted` | #75817c (3.93 / 3.66) | **#5f6b66** (or #616d68) | 5.39 paper / 5.01 canvas (#616d68: 5.24 / 4.87) |
| SOC `--soc-dim` | #557a6a (4.00 / 3.87) | **#8b9c92** | 6.65 bg / 6.42 panel |
| hard-coded #5e8272, #3f6557 | 4.49, 2.94 | replace with `--soc-muted` #6f9585 or the new dim | 5.77 / ≥6.4 |
| new `--line-strong` (control borders only) | n/a (`--line` 1.24 / 1.47) | light **#7f8c86**, dark **#6b7c74** | 3.40 / 3.16 light; 3.58 / 3.98 dark. Keep `--line` for decorative dividers |
| focus ring | 3px #e58a53 everywhere | light: 3px **`--forest` #146b53**; dark: keep #e58a53 | 6.26 on paper; 6.09 dark |
| `.attack-node:focus-visible` | cyan drop-shadow glow, no outline | add a solid 2px ring | 1.4.11 / 2.4.13 perimeter |
| text on soft fills (amber 4.44, coral 4.03) and coral on canvas (4.26) | fail | use `--ink` for the text and keep the soft fill + icon, or darken the hue until ≥4.5 (values not yet computed) | ≥4.5 |
| light `--flow-2/3/4` | 2.73 / 2.10 / 2.61 | darken to ≥3:1, or thicken the stroke and add an outline (values not yet computed) | ≥3.0 marks |
| status set | forest/amber/coral; no "running" token | one semantic set (success, warning, danger, **info/running = sky #2f6f9f**, neutral), each with text/fill/soft variants, shared by every theme including SOC | sky 5.24 on paper |
| type scale | ~100 `--length-N` px aliases, 7–36px | `--type-12/14/16/20/28/36` as **0.75 / 0.875 / 1 / 1.25 / 1.75 / 2.25rem**; **12px hard floor**, 13–14px for anything read during a demo (stat labels, ticks, legends) | Carbon/Atlassian parity; rem honours user settings |
| spacing | `--length-N` | use the existing `--space-1..6` = 4/8/12/16/24/32 | one scale |
| uppercase eyebrows | 8px uppercase tracked | sentence case; if uppercase is kept, ≥12px at 0.04em tracking | legibility |
| prose width | unbounded | `max-width: 70ch` on `.lede`, `.attack-brief`, `.field-help` | WCAG 1.4.8 ≤80ch |
| controls | 34–45px | `min-height: 2.75rem` (44px) for buttons/selects; 24px minimum for inline/icon buttons (`.disclosure-toggle`, `.retry-strip button`) | WCAG 2.5.8 ([W3C](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)) |
| numerals | tabular-nums on some elements | default `font-variant-numeric: tabular-nums` on every numeric `dd`/`td`/axis | already good practice here |
| body font | "Segoe UI", "Aptos", sans-serif | put a font that exists on Linux first (e.g. `system-ui`) or bundle one; keep Georgia headings | fallback on the demo machine |
| disabled primary | pale teal + white text | neutral grey fill, and the reason written as visible text under the button | currently reads as "faint primary" |

### Wording changes

| Today | Proposed |
|---|---|
| "Launch run" (nav) | "New run" → chooser; the M/M/1 form becomes "Queue batch" |
| "Traffic" | "Live queue" |
| "Attack" / "Threat lab" | "Attack campaign" everywhere |
| Replications / Copies / Average many copies / Distributed replications | **"Runs"** in UI copy ("30 runs across 3 nodes"); "replications" only in the glossary |
| Serial baseline / Also run it on one node | "Also run on one node to check results match" |
| Coordinator / Run on | "Node in charge" with "(coordinator)" as a secondary tag |
| Arrival rate λ | "Arrival rate (λ) — jobs per time unit" (plain label first, symbol second) |
| Capacity in use (ρ) | "Load: 80% busy · stable" (live gloss; unstable is shown as validation, not a tooltip) |
| "Lambda must be less than mu…" | "Arrivals (λ) must be slower than service (μ), or the queue grows forever." |
| "theoretical W in CI: true" | "Waiting time inside the range for the average: yes" |
| "Dot: mean · whisker: 95% CI" | "Dot = average · whisker = 95% range for the average over N runs · dashed = theory" |
| Live view / Progress; Copy as JSON / Copy JSON | Tab "Live"; button "Copy JSON" on every report |
| Lookahead, Windows, Barrier wait, Cut links, tokens, lock-step | Keep under an "Engine details" disclosure, each with a one-line gloss in the glossary |
| OP. FLOODGATE / estate / posture / within SLO | Scenario name first in plain words ("Traffic flood on the web tier"); codename as subtitle |
| "Gateway connection LIVE" (static) | Real state: "Connected" / "Reconnecting…" / "Gateway unreachable" |
| a1c1, dc1c1, home1l | Editable friendly names, with the ID as secondary text |

### Bugs found during the audit

| # | Bug | Evidence | Fix sketch |
|---|---|---|---|
| B1 | Network batch progress stuck at 0/N, Pending N, Elapsed "--" while Complete | `live-network-complete.png`, [LivePage.tsx:428-430](../web/src/pages/LivePage.tsx) | Read counts from `kind:"network"` statuses instead of treating them as non-legacy |
| B2 | Malformed PDES record → SVG NaN viewBox → `reading 'type'` TypeError → whole SPA blank, stays blank until reload | `report-pdes.png` | App-level and per-route React error boundaries; default a missing `pattern` and missing x/y (auto-layout) |
| B3 | Same run's live map stacks all nodes top-left | `live-pdes-complete.png` | Same layout fallback as B2 |
| B4 | "Gateway connection LIVE" driven by build flag, not connectivity | [App.tsx:257](../web/src/App.tsx) | Derive from health polling |
| B5 | Network page errors render ~1,500px above the control that raised them | [NetworkPage.tsx:182, 196, 244](../web/src/pages/NetworkPage.tsx) | Local notices or toast + scroll-into-view |
| B6 | Attack slider change silently drops the remote result | [AttackPage.tsx:85-88](../web/src/pages/AttackPage.tsx) | Confirm, or keep the result and mark it "stale" |
| B7 | Network live view leaves PDES and "Run copies" active underneath | `network-watch-live.png` | Lock or hide them in live mode |
| B8 | New / Sample / Generate / cascade delete with no confirm or undo; autosave makes the loss permanent | [NetworkPage.tsx:98-112, 290, 294](../web/src/pages/NetworkPage.tsx) | Undo stack + confirm on whole-canvas replace |
| B9 | No nav item active on live/report pages | `live-mm1-running.png` | Fixed by the new IA; interim: highlight the run kind |
| B10 | Mobile Launch shows Start above the form | `mobile-launch.png` | Reorder at ≤650px |
| B11 | Link delay in ms (inspector) vs s (grid generator) | [NetworkPdesPanel.tsx:512](../web/src/components/NetworkPdesPanel.tsx) | One unit |
| B12 | Raw booleans and raw Go errors shown to users | `report.png`, `report-attack-failed.png` | Wording table + Details disclosure |
| B13 | rAF canvases ignore `prefers-reduced-motion` | `NetworkPlayer.tsx`, `TrafficPage.tsx` | `matchMedia` check: start paused or step without tweening |
| B14 | Light-mode focus ring 2.52:1 | token table | Token fix |
| B15 | All stored attack runs fail with `bufio.Scanner: token too long` in the partition-metrics merge | `report-attack-failed.png` | Backend issue outside this UI plan; the remote attack success path remains unverified |

### Implementation phases

| Phase | Contents | Rough effort |
|---|---|---|
| **0. Stop the bleeding** | B1, B2/B3 (error boundary + scenario defaults), B4, B5 (local notices), B12 wording for verdict booleans and a "Details" wrapper for raw errors, B6 confirm, B10 reorder | 1–2 days |
| **1. Tokens and copy** | Every row of the token table (muted, soc-dim, line-strong, focus ring, type scale in rem with 12px floor, spacing, 44px controls, 70ch, tabular-nums, font stack, disabled style); the wording table; B11, B14 | 2–4 days (mostly mechanical replacement of `--length-N` font sizes) |
| **2. Run-centred IA** | Runs table on `listRuns`; run detail route merging Live + Report with tabs and auto-switch on completion; top-bar running chip; consistent action names; Re-run / Clone & edit from stored config; Home with recent/running runs and empty state; redirects for old routes; B9 | 1–2 weeks |
| **3. Page restructures** | Network Run panel (one primary, seed, PDES preview beside the canvas, collapsed lists, live-mode lock), undo/redo (B7, B8); Attack into the shared grammar with cluster default and standard run flow; Queue batch presets; Live queue ↔ Queue batch links; per-replication dots and whisker captions on reports | 1–2 weeks |
| **4. Demo and comparison** | Presentation mode; four one-click sample scenarios with fixed seeds; ★ baseline + `#/compare?ids=` with matching inputs greyed ([AnyLogic](https://anylogic.help/cloud/experiment/compare.html)); events feed; Help/glossary page; B13 reduced motion with Pause; optional static HTML report export ([k6](https://grafana.com/docs/k6/latest/results-output/web-dashboard/)) | 1–2 weeks |
| Skip | Drag-and-drop dashboards, parallel coordinates, Prometheus/Grafana metrics, live DAG renderers, modal product tours | n/a |

### What to keep

Keep the large PASS verdict with dot + 95% CI whisker, dashed theory line and tolerance band, and keep the "All numbers" disclosure (`report.png`). Keep the "Serial and distributed results are identical, seed for seed" check with its speedup figure, and its PDES counterpart (`report-pdes-ok.png`). The Traffic animation with presets and theory lines is the clearest single-concept demo in the app (`traffic-running.png`). Keep the network editor's plain-language lede, flow summaries in words, failure timeline and sticky canvas, and keep the replay player in reports. Keep the PDES outlook that predicts slower or faster in words before the run. Keep the resilience flows: lost-coordinator resubmit with the same seed, the 409 "Try node-2" offer, and "Rerun on surviving nodes" ([LaunchPage.tsx:221-226](../web/src/pages/LaunchPage.tsx), [LivePage.tsx:550-581](../web/src/pages/LivePage.tsx)). Keep the live ρ/W/L snapshot and inline ρ ≥ 1 validation on Launch, the auto-collapsed "Who sees whom" matrix, the neutral load ramp that "keeps hue reserved for flows", and the existing `aria-live`, `role="status"` and `aria-expanded` groundwork. The app also has no horizontal scroll at 390px, and that should not regress.

## Conclusion

The audit changes where the effort belongs. The project's visual and analytical content is already demo-grade. What fails is the shell around it. A demo can lose its results to a refresh, report "0 of 30" on a finished run, or go white on one bad record. That inverts the usual redesign instinct: the cheapest work, roughly a week across Phases 0 and 1, carries the largest gain in examiner trust, and the larger run-centred navigation mostly wires up an API the gateway already serves. One tension remains open. The Attack page's dark console is the most theatrical screen and also the least legible and least integrated. The recommendation is to keep the drama inside the map canvas and bring everything around it into the shared grammar. The team should confirm that choice with a five-minute hallway test, and with a quick tree test of the four-item navigation on a few classmates, before committing Phase 3. These severity ratings come from a single evaluator, and Nielsen recommends pooling three to five evaluators.
