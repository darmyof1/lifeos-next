#!/usr/bin/env bash
# drive-after-midnight.sh : waits for 04:05 UTC (00:05 AST, new cost day), then the rehearsal of fix 2/3 (practice2 1-8, practice, purchases, hard 6 and 7 once). Scratch only. I review it, refreeze, then drive-fix.sh runs repeats 8-10 and the hard cases.
H="$(cd "$(dirname "$0")" && pwd)"; export SCR=m1 PORT=19571 RUN_TAG=pr15-
R=~/handover/h57/runs
bash $H/gw57.sh m1 19571 stop; python3 $H/mk57.py m1 19571 | tail -1; bash $H/inst57.sh m1 step2 | tail -1; bash $H/gw57.sh m1 19571 start
python3 $H/run57.py practice2 1 1 8 > $R/pr15-practice2-1.log 2>&1
python3 $H/run57.py practice 1 > $R/pr15-practice-1.log 2>&1
python3 $H/run57.py purchases 1 > $R/pr15-purchases-1.log 2>&1
for c in 6 7; do python3 $H/hard57.py $c 1 >> $R/pr15-hard.log 2>&1; done
echo finished >> $R/pr15-hard.log
