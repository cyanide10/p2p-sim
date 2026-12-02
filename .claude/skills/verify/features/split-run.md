# Split one network across the nodes

Each node simulates one region of the same network in lock-step windows. The coordinator then runs the whole network on itself (the baseline) and checks that the merged result is identical.

## Sub-features

- Preview the split. The plan shows windows, window length, links between nodes and routers per node.
- Run the split, with or without **Also run it on one node** (the baseline).
- Networks too big for one node. Only **Split one copy** is enabled, with the reason shown.
- The multi-region generator (**Generate a multi-region network**).
- The run's **Live** tab. Lock-step tracks, then the "Checking on node-N alone" progress line while `phase` is `baseline`.
- The run's **Results** tab. Speedup, identical-results verdict and partition map.

## How to get to it (user POV)

Open **New run**, then **Network**. Pick a sample from **Samples…** (the "Large multi-region backbone (split runs)" sample needs a split) or generate one. Choose **Split one copy**, click **Preview the split**, then **Run the split**. The page opens the run's **Live** tab.

## Driving it with drive.mjs and the API

- GUI, big network: `drive.mjs "http://127.0.0.1:8090/#/new/network?sample=backbone" "$E/split.png" --click "Replace it" --full`. With an empty canvas there is no confirm dialog; drop the `--click` if it reports a missing target.
- Run it: `run-request.mjs backbone pdes node-1 3 2026`, POST it to `/api/runs`, then poll status (see `../SKILL.md`).
- During the baseline, screenshot `#/runs/<run_id>?tab=live` and check that status JSON has `"phase":"baseline"` and a rising `baseline_time`.
- Proof: the report has `"state":"complete"`, `"results_identical":true`, a `speedup`, and `baseline_wall_seconds`. Measured on 2026-11-29 for `backbone` with 3 parts: one node 97 to 103 s, split 48 to 50 s, 2.0 to 2.1x.

## Gotchas

- A backbone run takes about 2.5 minutes with the baseline. Poll; do not sleep blindly.
- `"results_identical": false` is a correctness bug, never a flaky test. Keep `first_difference` from the report.
- Small samples such as `isp` are slower when split. That is expected; see `splitOutlook` in `web/src/lib/pdes.ts`.
- At 390 px the mode tabs overflow and hide **Split one copy** (known, cosmetic).
