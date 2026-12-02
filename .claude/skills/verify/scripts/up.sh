#!/usr/bin/env bash
# Builds and starts the 3-node stack plus gateway from the working tree, then
# waits until the GUI answers and all 3 nodes are healthy.
set -euo pipefail
root=$(git -C "$(dirname "$0")" rev-parse --show-toplevel)
cd "$root"
skill=.claude/skills/verify
mkdir -p tmp/verify
if [ ! -d "$skill/.deps/node_modules/puppeteer-core" ]; then
	npm install --silent --no-audit --no-fund --prefix "$skill/.deps" puppeteer-core@23.11.1 >/dev/null
fi
if ! docker inspect -f '{{.State.Running}}' p2p-sim-gateway 2>/dev/null | grep -q true; then
	touch tmp/verify/.started-by-verify
fi
docker compose -f docker-compose.yml -f docker-compose.web.yml up --build -d >tmp/verify/compose-up.log 2>&1 \
	|| { tail -20 tmp/verify/compose-up.log; exit 1; }
for _ in $(seq 1 100); do
	healthy=$(curl -s http://127.0.0.1:8090/api/cluster | grep -o '"healthy":true' | wc -l || true)
	if [ "$healthy" = 3 ]; then echo "ready: http://127.0.0.1:8090 (3 healthy nodes)"; exit 0; fi
	sleep 3
done
echo "not ready after 300 s; healthy nodes: ${healthy:-0}" >&2
exit 1
