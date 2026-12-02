#!/usr/bin/env bash
# Read-only: is the running stack up, healthy, and built from the current code?
root=$(git -C "$(dirname "$0")" rev-parse --show-toplevel)
cd "$root"
status=0
for c in node-1 node-2 node-3 p2p-sim-gateway; do
	state=$(docker inspect -f '{{.State.Status}} {{if .State.Health}}{{.State.Health.Status}}{{end}}' "$c" 2>/dev/null || echo missing)
	echo "$c: $state"
	case "$state" in running*) ;; *) status=1 ;; esac
done
healthy=$(curl -s --max-time 5 http://127.0.0.1:8090/api/cluster | grep -o '"healthy":true' | wc -l)
echo "gateway /api/cluster: $healthy of 3 nodes healthy"
[ "$healthy" = 3 ] || status=1
created=$(docker inspect -f '{{.Created}}' p2p-sim-gateway 2>/dev/null | xargs -I{} date -d {} +%s 2>/dev/null || echo 0)
last=$(git log -1 --format=%ct -- web gateway node sim)
if [ "$created" -lt "$last" ]; then
	echo "STALE: the gateway container is older than the last commit to web/, gateway/, node/ or sim/. Run up.sh."
	status=1
fi
if [ -n "$(git status --porcelain -- web gateway node sim)" ]; then
	echo "NOTE: uncommitted changes in web/, gateway/, node/ or sim/. The stack shows them only if up.sh ran after the last edit."
fi
exit $status
