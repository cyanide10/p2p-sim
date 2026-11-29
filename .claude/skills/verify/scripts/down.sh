#!/usr/bin/env bash
# Stops the stack only if up.sh started it. Keeps the gateway-data volume
# (run history) and the evidence under tmp/verify/.
root=$(git -C "$(dirname "$0")" rev-parse --show-toplevel)
cd "$root"
if [ -f tmp/verify/.started-by-verify ]; then
	docker compose -f docker-compose.yml -f docker-compose.web.yml down
	rm -f tmp/verify/.started-by-verify
else
	echo "the stack was running before verify started it; leaving it up"
fi
