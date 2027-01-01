#!/usr/bin/env bash
# rehearsal.sh copy | import | compare | start | pause | tests "<his answer>" | stop | delete : the rehearsal with a private copy of his real data (handover 67, stage 4).
# The copy lives only in ~/lifeos-rehearsal (mode 700). The live folders are only read. The folder of the test service is not touched while the rehearsal runs.
# Every step prints counts, file names, line numbers and yes or no; never a line, a name or a sum. Every step can be repeated, also after it was killed.
# Again with new code or a new copy: pause, copy, import, compare, start. The test service stays off, and what he asked before is not answered again: the new store reads only from its start on.
# tests "3, 5 to 9 are tests, the rest is real": his answer about the list look-at-this.txt; kept as checksums in ~/.lifeos-decisions, which delete leaves there for the real import. Then again.
set -uo pipefail
: "${HOME:?}"
HERE="$(cd "$(dirname "$0")" && pwd)"; REPO="$(cd "$HERE/.." && pwd)"; R="${HOME:?}/lifeos-rehearsal"; LIVE="${HOME:?}/loop1"; SVC="${HOME:?}/lifeos-next-service"; UNITS="${HOME:?}/.config/systemd/user"; HOOK="${REPO:?}/.git/hooks/pre-push"
UNIT="lifeos-rehearsal.service"; REMIND="lifeos-rehearsal-remind"; umask 077
say() { echo "$*"; }
die() { echo "STOP: $*"; echo "$STEP: no"; exit 1; }
done_() { echo "$STEP: yes"; exit 0; }
mark() { [ -e "$R/marks/$1" ]; }
put() { date +%s > "$R/marks/.tmp" && mv "$R/marks/.tmp" "$R/marks/$1"; }
ctl() { systemctl --user "$@" 2>/dev/null 9>&-; }
DECIDED="${HOME:?}/.lifeos-decisions/old-tests.json"; KNOWN="${HOME:?}/lifeos-ro"; STEP="${1:-}"; case "$STEP" in copy|import|compare|start|pause|tests|stop|delete) ;; *) echo "usage: rehearsal.sh copy | import | compare | start | pause | tests \"<his answer>\" | stop | delete"; exit 2 ;; esac
[ "$STEP" = copy ] || [ "$STEP" = delete ] || [ -e "$R/.lifeos-rehearsal" ] || die "there is no copy. First: rehearsal.sh copy"
if [ -e "$R/.lifeos-rehearsal" ]; then mkdir -p "$R/tmp" "$R/marks" "$R/reports"; export TMPDIR="$R/tmp"; fi
exec 9> "${HOME:?}/.lifeos-rehearsal.lock"; flock -n 9 || die "another step is running"
sums() { (cd "$SVC" && find . -type f -print0 | LC_ALL=C sort -z | xargs -0 sha256sum); }
readies() { journalctl --user -u "$1" -o cat --no-pager 2>/dev/null 9>&- | grep -cx ready; }
wait_ready() { local i; for i in $(seq 1 120); do [ "$(readies "$1")" -gt "$2" ] && return 0; sleep 0.5; done; return 1; }

if [ "$STEP" = copy ]; then
  mark started && ! mark paused && die "the rehearsal is running or not yet deleted. First: rehearsal.sh delete, or rehearsal.sh pause to make it new"
  [ ! -e "$R" ] || [ -e "$R/.lifeos-rehearsal" ] || die "the folder lifeos-rehearsal is there and is not mine"
  mkdir -p "$R"; chmod 700 "$R"; : > "$R/.lifeos-rehearsal"; mkdir -p "$R/tmp" "$R/marks" "$R/reports"; export TMPDIR="$R/tmp"
  rm -rf "${R:?}/marks/copied" "${R:?}/marks/imported" "${R:?}/marks/compared" "${R:?}/home"
  # from now on no push without the check (rule 7)
  if [ -e "$HOOK" ] && ! grep -q "private_words.py" "$HOOK"; then die "there is another pre-push hook in this repo"; fi
  mkdir -p "$(dirname "$HOOK")"; printf '#!/bin/sh\n# made by ops/rehearsal.sh copy, taken away by delete: nothing of the private copy may be pushed\nexec python3 -B "%s/private_words.py" hook "%s" "%s"\n' "$HERE" "$R" "$REPO" > "$HOOK"; chmod 755 "$HOOK"
  node --no-warnings "$HERE/rehearsal-copy.mjs" "$LIVE" "$R/old" "$R/sums.json" 2> "$R/tmp/err" || { grep '^STOP: ' "$R/tmp/err"; echo "copy: no"; exit 1; }
  put copied; say "every push is checked against the copy from now on: yes"; done_
fi

if [ "$STEP" = import ]; then
  mark copied || die "the copy is not complete. First: rehearsal.sh copy"; mark started && ! mark paused && die "the rehearsal runs already"
  rm -rf "${R:?}/marks/imported" "${R:?}/marks/compared" "${R:?}/home"; mkdir -p "$R/home/bus"
  OLDREPO=(); [ -d "$KNOWN/.git" ] && OLDREPO=(--known "$KNOWN")
  node --no-warnings "$REPO/app/import.mjs" --from "$R/old" --home "$R/home" --decisions "$DECIDED" --look "$R/look-at-this.txt" "${OLDREPO[@]}" --json > "$R/reports/import.json" 2> "$R/tmp/err" || { grep -E '^IMPORT STOPPED: ' "$R/tmp/err"; die "the import did not finish"; }
  python3 -B - "$R" <<'PY' || die "the report of the import cannot be read"
import json, sys
R = sys.argv[1]
with open(R + "/reports/import.json") as f: r = json.load(f)
with open(R + "/reports/stopped.json", "w") as f: json.dump([[x.rsplit(":", 1)[0], int(x.rsplit(":", 1)[1])] for x in r["stopped_lines"]], f)
for k in ("lines", "records", "purchases"): print(k + ": " + ", ".join("%s %s" % (a.replace("_", " "), b) for a, b in r[k].items()))
if r.get("old_store"): print("old store: %d events, %d purchases" % (r["old_store"]["events"], r["old_store"]["purchases"]))
for k in ("dates_that_do_not_exist", "purchases_without_a_currency", "currency_from_a_column_note_or_heading", "lines_with_money_that_are_no_purchase", "places_with_another_amount", "same_event_twice_in_one_place", "corrections_or_returns_without_their_purchase", "numbers_without_a_unit"):
    if r.get(k): print("to look at: %s: %s" % (k.replace("_", " "), r[k]))
print("the list for him: %d lines that are not certain, %d that are tests" % (r["look"]["unsure"], r["look"]["certain"]))
x = r["result"]; print("records added %d; not found when reading back %d; log and store the same: %s" % (x["added"], x["missing_after_reading_back"], "yes" if x["log_and_store_the_same"] else "NO"))
PY
  { node --no-warnings "$REPO/app/seed-topics.mjs" "$R/home/workspaces" --missing && node --no-warnings "$REPO/app/settings.mjs" --home "$R/home" --set "body weight=lb" --set "gym weight=lb" --set "distance=km" --set "body length=in"; } > "$R/tmp/out" 2> "$R/tmp/err" || die "the lists and units of the new system could not be added"
  [ ! -e "$SVC/data/bus/reactions.json" ] || cp "$SVC/data/bus/reactions.json" "$R/home/bus/reactions.json"
  put imported; done_
fi

if [ "$STEP" = compare ]; then
  mark imported || die "the import is not complete. First: rehearsal.sh import"
  rm -f "${R:?}/marks/compared"; python3 -B "$HERE/rehearsal-compare.py" "$R" "$REPO" "$KNOWN" "$DECIDED" 2> "$R/tmp/err"; RC=$?
  if [ $RC = 0 ]; then put compared; done_; fi
  [ -s "$R/tmp/err" ] && die "the comparison did not finish ($(tail -1 "$R/tmp/err" | grep -oE '^[A-Za-z.]+(Error|Exception)' || echo error), line $(grep -oE 'line [0-9]+' "$R/tmp/err" | tail -1 | tr -dc 0-9))"
  echo "compare: no"; exit 1
fi

if [ "$STEP" = start ]; then
  mark compared || die "the comparison did not say yes. First: rehearsal.sh compare"; mark stopping && die "the rehearsal is being ended. First: rehearsal.sh stop"
  if ! mark started; then
    OPEN="$(node --no-warnings -e 'const {DatabaseSync:D}=require("node:sqlite");const f=process.argv[1];console.log(require("node:fs").existsSync(f)?new D(f,{readOnly:true}).prepare("select count(*) n from msgs where state != ?").get("done").n:0)' "$SVC/data/inbox.sqlite" 2>/dev/null)"; [ "${OPEN:-x}" = 0 ] || die "the test service still works on a message. Try again in a minute"
    ctl stop lifeos-next-watch.timer lifeos-next-backup.timer lifeos-next-watch.service lifeos-next-backup.service lifeos-next.service; ctl disable lifeos-next.service lifeos-next-watch.timer lifeos-next-backup.timer
    for u in lifeos-next.service lifeos-next-backup.service lifeos-next-backup.timer; do ctl is-active --quiet $u && die "the test service or its backup did not stop"; done
    sums > "$R/marks/.sums" && mv "$R/marks/.sums" "$R/marks/sums"; put started
  fi
  [ "$(sums | cksum)" = "$(cksum < "$R/marks/sums")" ] || die "the folder of the test service changed"
  ctl stop $UNIT; rm -rf "${R:?}/code"; mkdir -p "$R/code"; (cd "$REPO" && tar cf - --exclude=tests app bus build) | (cd "$R/code" && tar xf -); git -C "$REPO" rev-parse HEAD > "$R/code/VERSION"
  mkdir -p "$UNITS"; cat > "$UNITS/$UNIT" <<UNITFILE
[Unit]
Description=LifeOS rehearsal with a private copy, only until rehearsal.sh delete
Conflicts=lifeos-next.service
[Service]
ExecStart=$(command -v node) --no-warnings %h/lifeos-rehearsal/code/app/service.mjs
Environment=LIFEOS_HOME=%h/lifeos-rehearsal/home TMPDIR=%h/lifeos-rehearsal/tmp LIFEOS_REHEARSAL=1 LIFEOS_BUILD_EXCHANGE=%h/lifeos-rehearsal/no-builder LIFEOS_BUILD_PORT=0 LIFEOS_BUILD_ENV=%h/lifeos-rehearsal/no-address LIFEOS_BUILD_LIMIT_FILE=%h/lifeos-rehearsal/build-limit
Restart=always
RestartSec=10
UMask=0077
LimitCORE=0
[Install]
WantedBy=default.target
UNITFILE
  printf '[Unit]\nDescription=LifeOS rehearsal: seven days are over\n[Service]\nType=oneshot\nExecStart=%%h/bin/notify-ceo.sh "LifeOS" "The rehearsal with your data runs for seven days. Say: delete the rehearsal."\n' > "$UNITS/$REMIND.service"
  printf '[Unit]\nDescription=LifeOS rehearsal: reminder after seven days\n[Timer]\nOnCalendar=%s\nPersistent=true\n[Install]\nWantedBy=timers.target\n' "$(TZ=UTC date -d "@$(( $(cat "$R/marks/started") + 7 * 86400 ))" '+%Y-%m-%d %H:%M:%S UTC')" > "$UNITS/$REMIND.timer"
  N="$(readies $UNIT)"; ctl daemon-reload; ctl enable $UNIT $REMIND.timer; ctl start $REMIND.timer; ctl start $UNIT; wait_ready $UNIT "$N" || die "the rehearsal did not get ready"
  rm -f "${R:?}/marks/paused"
  say "the test service and its backup are off: $(if ctl is-active --quiet lifeos-next.service || ctl is-active --quiet lifeos-next-backup.timer; then echo NO; else echo yes; fi)"; say "the rehearsal is ready in the channels: yes"; done_
fi

if [ "$STEP" = pause ]; then
  mark started || die "the rehearsal was not started"; mark stopping && die "the rehearsal is being ended"
  ctl stop $UNIT; ctl is-active --quiet $UNIT && die "the rehearsal did not stop"; put paused
  say "records made in the rehearsal, gone after the next import: $(node --no-warnings -e 'const {DatabaseSync:D}=require("node:sqlite");console.log(new D(process.argv[1],{readOnly:true}).prepare("select count(*) n from events where type not like ? and type != ?").get("imported.%","setting.changed").n)' "$R/home/bus/bus.sqlite" 2>/dev/null || echo unknown)"; done_
fi
if [ "$STEP" = tests ]; then
  [ -n "${2:-}" ] || die 'say his answer: rehearsal.sh tests "3, 5 to 9 are tests, the rest is real"'; mark imported || die "the import is not complete. First: rehearsal.sh import"
  node --no-warnings "$REPO/app/oldtests.mjs" --answer "$2" --look "$R/look-at-this.txt" --decisions "$DECIDED" 2>&1 || die "his answer was not used"
  say "now: pause, import, compare, start"; done_
fi

stop_() {
  local u N
  mark started || { ctl stop $UNIT $REMIND.timer; for u in lifeos-next.service lifeos-next-watch.timer lifeos-next-backup.timer; do if [ -e "$UNITS/$u" ]; then ctl enable $u; ctl start $u; fi; done; say "the rehearsal was not started"; return 0; }
  mark stopped && { say "the rehearsal is stopped already"; return 0; }
  put stopping; ctl stop $UNIT $REMIND.timer; ctl disable $UNIT $REMIND.timer
  rm -f "${UNITS:?}/lifeos-rehearsal.service" "${UNITS:?}/lifeos-rehearsal-remind.service" "${UNITS:?}/lifeos-rehearsal-remind.timer"
  ctl daemon-reload; ctl is-active --quiet $UNIT && die "the rehearsal did not stop"
  if ! mark same; then [ "$(sums | cksum)" = "$(cksum < "$R/marks/sums")" ] || die "the folder of the test service is not as before; it stays off"; put same; fi
  say "the folder of the test service is as before (checksums): yes"
  # What he wrote during the rehearsal is about his real data. The test service must not fetch it from Slack: it reads only what comes from now on.
  node --no-warnings -e 'const {DatabaseSync:D}=require("node:sqlite");const d=new D(process.argv[1]);const s=d.prepare("update kv set v = ? where k in (?, ?)").run((Date.now()/1000).toFixed(6),"first_start","seen_until");d.close();process.exit(s.changes===2?0:1)' "$SVC/data/inbox.sqlite" 2>/dev/null || die "the test service could not be told to pass over the messages of the rehearsal; it stays off"
  N="$(readies lifeos-next.service)"; ctl enable lifeos-next.service lifeos-next-watch.timer lifeos-next-backup.timer; ctl start lifeos-next.service; wait_ready lifeos-next.service "$N" || die "the test service did not get ready"
  ctl start lifeos-next-backup.timer lifeos-next-watch.timer; ctl is-active --quiet lifeos-next-backup.timer || die "the backup of the test service is not on"
  put stopped; say "the test service runs again and passes over the messages of the rehearsal: yes"; say "its daily backup is on: yes"
}
if [ "$STEP" = stop ]; then stop_; done_; fi

# ---- delete
G="${HOME:?}/.lifeos-rehearsal.deleting"
if [ -e "$R" ]; then
  [ -e "$R/.lifeos-rehearsal" ] || die "the folder lifeos-rehearsal is not mine"
  stop_
  if mark copied; then
    J="$(journalctl --user -u $UNIT -u lifeos-next.service -u lifeos-next-watch.service -u lifeos-next-backup.service -u $REMIND.service --since "@$(( $(cat "$R/marks/copied") - 60 ))" -o cat --no-pager 2>/dev/null | python3 -B "$HERE/private_words.py" text "$R" "$REPO")"; RC=$?
    say "the journal of the service: $J"; [ $RC = 0 ] || die "the journal holds something of the copy, or it could not be checked. Nothing is deleted yet"
  fi
  mv "$R" "$G" || die "the folder could not be deleted"
fi
rm -rf "${HOME:?}/.lifeos-rehearsal.deleting" || die "the folder could not be deleted"
if [ -e "$HOOK" ] && grep -q "private_words.py" "$HOOK"; then rm -f "${REPO:?}/.git/hooks/pre-push"; fi
if [ -e "$R" ] || [ -e "$G" ] || [ -e "$UNITS/$UNIT" ]; then die "something is left"; fi
rm -f "${HOME:?}/.lifeos-rehearsal.lock"; [ ! -e "$DECIDED" ] || say "what he said about old tests is kept (checksums only), for the real import: yes"
say "the copy, its temporary files and its logs are gone: yes"; done_
