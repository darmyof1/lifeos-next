#!/usr/bin/env bash
# freeze58.sh write|check : the hash of every file a version uses (step 4 of handover 58): the bus code, the instruction files, version C's program, the tool settings of the three scratch copies
# (only the agents and tools part of the config, never a token), the runner and scorer, the hard-case script and the request lists. 'check' says which hash changed. Works with sha256sum or shasum.
H="$(cd "$(dirname "$0")/.." && pwd)"; OUT=${FREEZE_OUT:-$HOME/handover/h58/FROZEN-hash.txt}
hash_of() { if command -v sha256sum >/dev/null; then sha256sum "$1" | cut -d' ' -f1; else shasum -a 256 "$1" | cut -d' ' -f1; fi; }
list() {
  ( cd "$H" && find bus/index.js bus/openclaw.plugin.json bus/package.json bus/reactions.default.json bus/src -type f | sort
    ls versions/INSTRUCTIONS-ONE.md versions/a/AGENTS.*.md versions/c/agent.mjs
    ls practice/runner58.py practice/common58.py practice/verify58.mjs practice/hard58.py practice/mk58.py practice/gw58.sh practice/peek57.mjs practice/stage57.mjs practice/rec57.mjs practice/purchases-15.json practice/practice.json practice/practice2.json )
}
rows() {
  list | while read -r f; do echo "$(hash_of "$H/$f")  $f"; done
  for v in a b c; do S=$HOME/scratch58-$v/home/loop1
    for a in coo cos cho cfo clo; do [ -f $S/workspaces/$a/AGENTS.md ] && echo "$(hash_of $S/workspaces/$a/AGENTS.md)  scratch-$v/$a/AGENTS.md"; done
    [ -f $S/workspaces/AGENTS.md ] && echo "$(hash_of $S/workspaces/AGENTS.md)  scratch-$v/AGENTS.md"
    [ -f $S/bus/reactions.json ] && echo "$(hash_of $S/bus/reactions.json)  scratch-$v/bus/reactions.json"
    [ -d $S/state/extensions/event-bus/src ] && ( cd $S/state/extensions/event-bus && find index.js src -type f | sort | while read -r f; do echo "$(hash_of $f)  scratch-$v/plugin/$f"; done )
    python3 - "$S/state/openclaw.json" "$v" <<'PY'
import hashlib, json, sys
c = json.load(open(sys.argv[1], encoding="utf-8")) if False else json.loads(open(sys.argv[1], encoding="utf-8").read())
part = {"agents": c.get("agents"), "tools": c.get("tools"), "event-bus": c.get("plugins", {}).get("entries", {}).get("event-bus", {}).get("config", {})}
for k, x in part.items():
    t = json.dumps(x, sort_keys=True).replace(sys.argv[1].split("/home/loop1")[0], "<scratch>")
    print(hashlib.sha256(t.encode()).hexdigest(), " scratch-%s/config:%s" % (sys.argv[2], k))
PY
  done
}
case "$1" in
  write) rows > "$OUT"; echo "frozen: $(wc -l < "$OUT") hashes written";;
  check) T=$(mktemp); rows > "$T"; if diff -q "$OUT" "$T" >/dev/null; then echo "FROZEN: nothing changed"; rm -f "$T"; else echo "CHANGED since the freeze:"; diff "$OUT" "$T" | grep '^[<>]' | awk '{print $3}' | sort -u; rm -f "$T"; exit 1; fi;;
  *) echo "usage: freeze58.sh write|check"; exit 2;;
esac
