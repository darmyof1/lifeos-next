#!/usr/bin/env bash
# freeze57.sh write|check <scratch name> : the files a scored run depends on (plugin code, rule transform, install scripts, the request lists, the seed, the five installed agent files and the config's tool lists
# of the scratch copy) are hashed into ~/handover/h57/FROZEN-hash.txt; check says whether anything changed since (a change after the first scored run restarts the scored runs and is reported).
H="$(cd "$(dirname "$0")" && pwd)"; R="$(cd "$H/../../../.." && pwd)"; S=$HOME/scratch57-$2/home/loop1; F=$HOME/handover/h57/FROZEN-hash.txt
calc() {
  ( cd "$R/deploy/loop8/bus-plugin" && find index.js openclaw.plugin.json package.json src -type f | sort | xargs sha256sum )
  ( cd "$R/deploy/loop8/bus-step2" && sha256sum rules2.py step2.py bus-step2-install.sh bus-step2-rollback.sh reactions.default.json eval/expected-40.json eval/seed57.json eval/purchases-15.json eval/run57.py eval/hard57.py )
  for a in coo cos cho cfo clo; do ( cd "$S/workspaces/$a" && sha256sum AGENTS.md | sed "s#AGENTS.md#scratch/$a/AGENTS.md#" ); done
  python3 - "$S/state/openclaw.json" <<'PY'
import hashlib, json, sys
c = json.load(open(sys.argv[1])); e = {a: [v.get("tools", {}).get("alsoAllow"), v.get("tools", {}).get("agentToAgent")] for a, v in sorted(c["agents"]["entries"].items())}
b = c["plugins"]["entries"]["event-bus"]["config"]; b = {k: v for k, v in b.items() if k not in ("dbPath", "workspaces", "notifyFile", "alertCommand")}
print(hashlib.sha256(json.dumps([e, b], sort_keys=True).encode()).hexdigest(), "config tool lists and bus config")
PY
}
case "$1" in
  write) calc > "$F"; echo "frozen: $(wc -l < "$F") hashes written to $F" ;;
  check) calc | diff - "$F" > /dev/null && echo "FROZEN: nothing changed" || { echo "CHANGED since the freeze:"; calc | diff - "$F" | grep '^[<>]' | awk '{print $3}' | sort -u; exit 1; } ;;
esac
