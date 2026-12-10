# p2p-sim

@.claude/pstack-models.md

## Process

Work in pstack's poteto-mode (`/pstack:poteto-mode`). The pstack session hook starts it automatically. Follow its playbooks, and verify changes on the real app with the project skill in `.claude/skills/`.

## Layout

- `node/` is the Go peer node. It coordinates runs, hosts partition workers, and runs the Python simulators as subprocesses.
- `gateway/` is the Go gateway. It serves the GUI and stores run history in SQLite.
- `sim/` holds the Python SimPy simulators: `simulate.py` (M/M/1), `netsim.py` (networks and split runs), and `attacksim.py`.
- `web/` is the React and TypeScript GUI.
- `docs/architecture.md` describes the whole system. `docs/2026-11-29-signal-box-ui-handoff.md` is the current GUI guide.

## Checks

- Go: `cd node && go test ./...` and `cd gateway && go test ./...`.
- Web: `cd web && npm run typecheck && npm test`.
- Python: the node containers are read-only and have no pytest. Run the tests in a throwaway container:
	`docker run --rm -v "$PWD/sim:/sim:ro" -w /sim python:3.11-slim sh -c 'pip install -q -r requirements-dev.txt && python -m pytest -q -p no:cacheprovider'`
- Full stack: `docker compose -f docker-compose.yml -f docker-compose.web.yml up --build -d` serves the GUI at http://127.0.0.1:8090 with 3 nodes.

## Gotchas

- Building the node natively (`go build -o ../bin/node`) creates `bin/node`, which can shadow Node.js on `PATH`. Use `/usr/bin/node` or the mise Node.js for `node` and `npx`.
- Split runs must stay identical to the one-node baseline. Never weaken the "results identical" check.
- The GUI's controls are shadcn/ui components in `web/src/components/ui/`, restyled for the signal box. The old stylesheet lives in `web/src/styles/signal-box.css` inside a CSS layer below Tailwind utilities, so give new controls utility classes instead of new legacy rules.
- The GUI's `LIMITS`, `SPLIT_LIMITS`, and `VALUE_LIMITS` in `web/src/lib/network.ts` copy `validate()` in `sim/netsim.py`. Change both together.
