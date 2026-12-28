#!/usr/bin/env bash
# restore-bus-check.sh <backup.tar> [bus.sqlite] - restore test of the bus store from a backup archive (APR-0162, handover 56).
# <backup.tar> is the DECRYPTED weekly backup (backup-weekly.sh makes it with the public key only, so the private key opens it OFF this machine; the test on the VM
# uses a throw-away key pair). The script takes ./bus/bus.sqlite out of the archive into a temp folder, checks its sha256 against the archive's own FILES.sha256,
# runs the SQLite integrity check, prints the counts (events, failed events, writes, notices) and, when a store is given, says whether its counts are equal.
# Prints counts only. Writes nothing but its own temp folder. Exit 0 = integrity ok (and counts equal when a store was given), 1 otherwise.
set -uo pipefail
AR="${1:-}"; LIVE="${2:-}"
[ -f "$AR" ] || { echo "usage: $0 <backup.tar> [bus.sqlite]"; exit 2; }
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
tar -xf "$AR" -C "$T" ./bus/bus.sqlite ./FILES.sha256 2>/dev/null || { echo "the archive holds no bus store (./bus/bus.sqlite)"; exit 1; }
want="$(grep ' \./bus/bus.sqlite$' "$T/FILES.sha256" | cut -d' ' -f1)"; got="$(sha256sum "$T/bus/bus.sqlite" | cut -d' ' -f1)"
[ -n "$want" ] && [ "$want" = "$got" ] || { echo "sha256 of the restored store does not match the archive's list"; exit 1; }
counts() { python3 - "$1" <<'PY'
import sqlite3, sys
c = sqlite3.connect("file:%s?mode=ro" % sys.argv[1], uri=True)
ig = c.execute("pragma integrity_check").fetchone()[0]
q = lambda s: c.execute(s).fetchone()[0]
print("%s events=%d failed=%d writes=%d notices=%d" % (ig, q("select count(*) from events"), q("select count(*) from events where state='failed'"), q("select count(*) from writes"), q("select count(*) from notices")))
PY
}
R="$(counts "$T/bus/bus.sqlite" 2>&1)" || { echo "integrity check could not run: damaged copy"; exit 1; }
case "$R" in ok\ *) echo "integrity ok"; echo "restored: ${R#ok }" ;; *) echo "integrity check failed: damaged copy"; exit 1 ;; esac
if [ -n "$LIVE" ]; then
  L="$(counts "$LIVE" 2>&1)"; echo "store:    ${L#ok }"
  if [ "${R#ok }" = "${L#ok }" ]; then echo "counts equal"; else echo "counts differ (the store changed since the backup, or the restore is wrong)"; exit 1; fi
fi
# Step 2 (handover 57): when the archive holds the readable daily log (./bus/log), the store is rebuilt from the log alone into a new file and its counts must equal the restored store's
# (the log is what you read; the store can be rebuilt from it). Needs node and the plugin folder next to this repo copy; without the log in the archive this part is skipped.
LISTING="$(tar -tf "$AR" 2>/dev/null)"
if printf '%s\n' "$LISTING" | grep -q '^\./bus/log/'; then
  tar -xf "$AR" -C "$T" ./bus/log 2>/dev/null
  REB="$(cd "$(dirname "$0")/../.." && pwd)/deploy/loop8/bus-plugin/rebuild-from-log.mjs"
  G="$(node "$REB" "$T/bus/log" "$T/rebuilt.sqlite" 2>&1)" || { echo "rebuild from the log failed"; exit 1; }
  W="$(python3 - "$T/bus/bus.sqlite" <<'PY'
import sqlite3, sys, json
c = sqlite3.connect("file:%s?mode=ro" % sys.argv[1], uri=True); q = lambda s: c.execute(s).fetchone()[0]
print(json.dumps({"events": q("select count(*) from events"), "failed": q("select count(*) from events where state='failed'"), "writes": q("select count(*) from writes"), "notices": q("select count(*) from notices")}, sort_keys=True))
PY
)"
  G2="$(python3 -c "import json,sys; d=json.loads(sys.argv[1]); d.pop('days',None); print(json.dumps(d, sort_keys=True))" "$G")"
  echo "rebuilt from the log: $G2"
  if [ "$G2" = "$W" ]; then echo "rebuild from the log: counts equal"; else echo "rebuild from the log: counts differ (the log is incomplete or the store holds more)"; exit 1; fi
fi
exit 0
