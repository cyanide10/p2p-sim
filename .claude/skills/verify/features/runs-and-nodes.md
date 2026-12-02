# Runs, compare and nodes

The run history, side-by-side comparison, and the live view of the node pool.

## Sub-features

- `#/runs`. The ledger, the kind filter, ticking rows to compare, and the ★ baseline.
- `#/compare?ids=a,b`. A table where agreeing rows are greyed.
- `#/cluster` (labelled **Nodes**). The pool board and per-node readouts.
- `#/` (**Overview**). The pool board, readouts and recent runs.

## How to get to it (user POV)

Use the top navigation: **Overview**, **Runs** and **Nodes**.

## Driving it with drive.mjs and the API

- `drive.mjs "http://127.0.0.1:8090/#/runs" "$E/runs.png" --eval 'document.querySelectorAll("a[href^=\"#/runs/\"]").length'`. Proof: the count matches the rows that `GET /api/runs` returns on its first page.
- `drive.mjs "http://127.0.0.1:8090/#/cluster" "$E/nodes.png"`. Proof: three nodes with green lamps and `"healthy":true` for each in `GET /api/cluster`.

## Gotchas

- The top bar shows "N running" while any run is in progress. Wait for it to clear before screenshots meant to show an idle pool.
