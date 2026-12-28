#!/usr/bin/env bash
# drive-diag4.sh : 30 runs of hard case 4 on a separate scratch copy c4 (port 19581) with full evidence; stops at 10:45 UTC. Scratch only.
H="$(cd "$(dirname "$0")" && pwd)"; export SCR=c4 PORT=19581 RUN_TAG=d4-
python3 $H/mk57.py c4 19581 | tail -1; bash $H/inst57.sh c4 step2 | tail -1; bash $H/gw57.sh c4 19581 start
for r in $(seq 1 30); do
  [ "$(date -u +%H%M)" -ge 1045 ] && [ "$(date -u +%H%M)" -lt 1200 ] && { echo "stopped at deadline before run $r" >> ~/handover/h57/runs/diag4.log; break; }
  timeout 400 python3 $H/diag4.py 4 $r >> ~/handover/h57/runs/diag4.log 2>&1
done
bash $H/gw57.sh c4 19581 stop; echo finished >> ~/handover/h57/runs/diag4.log
