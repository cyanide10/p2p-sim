# Queue batch

Independent M/M/1 replications spread over the nodes, with an optional serial check run on the coordinator alone.

## Sub-features

- Presets and the numbered form, and the ρ gauge.
- Coordinator picker. A busy coordinator returns 409 and the form retries another node.
- Live progress, then a report with confidence intervals and a PASS or FAIL verdict.

## How to get to it (user POV)

Open **New run**, choose **Queue batch** (`#/new/queue`), fill the form, and click **Start the batch**.

## Driving it with drive.mjs and the API

- GUI: `drive.mjs "http://127.0.0.1:8090/#/new/queue" "$E/queue.png" --click "Start the batch" --wait 4000 --eval 'location.hash'`. Proof: the hash moves to `#/runs/<run_id>`.
- API: `curl -s -X POST http://127.0.0.1:8090/api/runs -H 'Content-Type: application/json' -d '{"coordinator":"node-2","replications":100,"lambda":0.8,"mu":1,"sim_time":10000,"warmup_time":1000,"tolerance_pct":5,"base_seed":2026,"serial_baseline":true}'`.
- Proof: the report verdict is `PASS` and the serial results are identical.

## Gotchas

- A `FAIL` verdict is a statistical result, not an execution failure. Read `docs/gateway-api.md` before calling it a bug.
