# Average many copies of a network

Independent copies of one network, each with its own seed, run across every node and are combined into means with 95% ranges.

## Sub-features

- Copies count and seed.
- The run's **Live** tab. One cell per copy, with a node picker for replay.
- The run's **Results** tab. Totals with ranges, the average-load map and charts over time.

## How to get to it (user POV)

Open **New run**, then **Network**. Load a sample, choose **Average many copies**, set **Copies**, and click **Run N copies**.

## Driving it with drive.mjs and the API

- API: `run-request.mjs wan network node-1 12 2026`, POST to `/api/runs`, poll status until `complete`.
- Proof: status has `"complete":12,"failed":0`. Screenshot `#/runs/<run_id>?tab=results` and check the "All copies combined" verdict and that the totals show ranges.

## Gotchas

- Networks over 60 hosts and routers cannot use this mode. The tab is disabled, and that is correct.
