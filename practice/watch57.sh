#!/usr/bin/env bash
# watch57.sh <scratch name> <port>: stops every test script of handover 57 at once on the first billing or login error in the scratch gateway log, and alerts the CEO (this needs them to act).
S=$HOME/scratch57-$1; H=$(cd "$(dirname "$0")" && pwd)
while pgrep -f 'run57.py|hard57.py|drive57.sh' >/dev/null; do
  if sed 's/\x1b\[[0-9;]*m//g' $S/gw.log 2>/dev/null | grep -aq 'billing error\|project_spend_limit_exceeded\|insufficient_quota\|authentication_error'; then
    pkill -f drive57.sh; pkill -f run57.py; pkill -f hard57.py; sleep 2; bash $H/gw57.sh "$1" "$2" stop
    printf 'time: %s AST\nstep: STOPPED: a model call returned a billing or login error\nWAITING FOR CEO: yes\n' "$(TZ=America/Halifax date '+%F %H:%M')" > ~/handover/h57/runstatus.txt
    ~/bin/notify-ceo.sh "LifeOS handover 57" "STOPPED: billing or login error in the scratch tests. Needs you: check the model account."; echo stop > ~/handover/h57/runs/BILLING-STOP.txt; exit 0
  fi
  sleep 5
done
