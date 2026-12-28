#!/usr/bin/env bash
# drive-prep9.sh <tag> : rebuild m1, install step 2, start, run practice request 1 and hard cases 6 and 7 once (rehearsal, not scored). Scratch only.
H="$(cd "$(dirname "$0")" && pwd)"; export SCR=m1 PORT=19571 RUN_TAG=$1
bash $H/gw57.sh m1 19571 stop; python3 $H/mk57.py m1 19571 | tail -1; bash $H/inst57.sh m1 step2 | tail -1; bash $H/gw57.sh m1 19571 start
python3 $H/run57.py practice 1 1 1 > ~/handover/h57/runs/${RUN_TAG}practice-1.log 2>&1
for c in 6 7; do python3 $H/hard57.py $c 1 >> ~/handover/h57/runs/${RUN_TAG}hard.log 2>&1; done
echo finished >> ~/handover/h57/runs/${RUN_TAG}hard.log
