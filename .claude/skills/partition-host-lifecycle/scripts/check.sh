#!/usr/bin/env bash
# Model-checks PartitionHost.tla with TLC. Exit 0 means the main property holds
# and every mutant is caught.
#
#   check.sh            all configurations
#   check.sh main       one configuration (main, mutant-no-recheck, mutant-no-end-refresh, mutant-no-open-busy)
set -uo pipefail
dir=$(cd "$(dirname "$0")/.." && pwd)
jar="$dir/.tools/tla2tools.jar"
if [ ! -f "$jar" ]; then
	echo "missing $jar. Fetch TLC v1.7.4 (see SKILL.md, Setup)." >&2
	exit 3
fi
out="$dir/.runs"; mkdir -p "$out"
run() { # cfg -> 0 when TLC finds no violation
	java -XX:+UseParallelGC -cp "$jar" tlc2.TLC -deadlock -workers auto \
		-metadir "$out/$1.states" -config "$dir/$1.cfg" "$dir/PartitionHost.tla" >"$out/$1.log" 2>&1
	grep -q "Model checking completed. No error has been found." "$out/$1.log"
}
status=0
for cfg in ${1:-main mutant-no-recheck mutant-no-end-refresh mutant-no-open-busy}; do
	if run "$cfg"; then result=pass; else result=fail; fi
	violated=$(grep -o 'Invariant [A-Za-z]* is violated' "$out/$cfg.log" | head -1)
	case "$cfg:$result" in
		main:pass)      echo "main: PASS ($(grep -o '[0-9]* distinct states found' "$out/$cfg.log"))" ;;
		main:fail)      echo "main: FAIL ${violated:-(TLC error)}. Trace: $out/$cfg.log"; status=1 ;;
		mutant-*:fail)  echo "$cfg: caught (${violated:-TLC error})" ;;
		mutant-*:pass)  echo "$cfg: NOT caught; the check can no longer fail"; status=1 ;;
	esac
done
exit $status
