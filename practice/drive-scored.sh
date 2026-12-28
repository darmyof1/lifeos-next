#!/usr/bin/env bash
# drive-scored.sh : waits until 11:00 UTC (07:00 AST), rebuilds the scratch copy, installs step 2, then scored40 repeat 1 (first-ever), then purchases + scored40 for repeats 2-4 on frozen files. Scratch only.
H="$(cd "$(dirname "$0")" && pwd)"; export SCR=m1 PORT=19571 RUN_TAG=
L=~/handover/h57/runs/scored.log
while [ "$(date -u +%H%M)" -lt 1100 ] || [ "$(date -u +%H%M)" -ge 2200 ]; do sleep 30; done
bash $H/gw57.sh m1 19571 stop; python3 $H/mk57.py m1 19571 | tail -1; bash $H/inst57.sh m1 step2 | tail -1; bash $H/gw57.sh m1 19571 start
bash $H/freeze57.sh check m1 >> $L 2>&1 || { echo "FREEZE CHECK FAILED" >> $L; exit 1; }
echo "$(date -u +%H:%M) scored40 repeat 1" >> $L
python3 $H/run57.py scored40 1 > ~/handover/h57/runs/scored40-1.log 2>&1; echo "exit $?" >> $L
for r in 2 3 4; do
  bash $H/gw57.sh m1 19571 reset >> $L 2>&1
  bash $H/freeze57.sh check m1 >> $L 2>&1 || { echo "FREEZE CHECK FAILED r$r" >> $L; exit 1; }
  echo "$(date -u +%H:%M) purchases repeat $r" >> $L
  python3 $H/run57.py purchases $r > ~/handover/h57/runs/purchases-$r.log 2>&1; echo "exit $?" >> $L
  bash $H/gw57.sh m1 19571 reset >> $L 2>&1
  echo "$(date -u +%H:%M) scored40 repeat $r" >> $L
  python3 $H/run57.py scored40 $r > ~/handover/h57/runs/scored40-$r.log 2>&1; echo "exit $?" >> $L
done
echo finished >> $L
