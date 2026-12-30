#!/usr/bin/env bash
# watch.sh : the check OUTSIDE the program (run every minute by a systemd timer). One phone alert when the service is down or its 15-second check has not run
# for 5 minutes; after it is well again, a new fault alerts again. The variables are for the tests.
HOME_DIR="${LIFEOS_HOME:-$HOME/lifeos-next-service/data}"; ALERT="${LIFEOS_ALERT:-$HOME/bin/notify-ceo.sh}"
ACTIVE="${LIFEOS_ACTIVE_CMD:-systemctl --user is-active --quiet lifeos-next.service}"
mark="$HOME_DIR/watch.alerted"; why=""
$ACTIVE || why="the service is down"
if [ -z "$why" ]; then
  age=$(( $(date +%s) - $(stat -c %Y "$HOME_DIR/heartbeat" 2>/dev/null || echo 0) ))
  [ "$age" -gt 300 ] && why="its 15-second check has not run for 5 minutes"
fi
if [ -z "$why" ]; then rm -f "$mark"; elif [ ! -e "$mark" ]; then "$ALERT" "LifeOS Next" "The test service: $why."; : > "$mark"; fi
# the daily backup (once it is turned on): the newest one that was really SENT must not be older than 26 hours; so a dead timer is seen too
NODE="${LIFEOS_NODE:-$(command -v node || echo /usr/bin/node)}"; HERE="$(cd "$(dirname "$0")" && pwd)"; bmark="$HOME_DIR/backup.alerted"
bwhy="$(LIFEOS_HOME="$HOME_DIR" "$NODE" --no-warnings "$HERE/backup.mjs" --watch 2>/dev/null)" || bwhy="the check of the backup does not run"
if [ -z "$bwhy" ]; then rm -f "$bmark"; elif [ ! -e "$bmark" ]; then "$ALERT" "LifeOS Next" "Backup: $bwhy."; : > "$bmark"; fi
exit 0
