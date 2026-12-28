#!/usr/bin/env bash
# drive-prep5.sh <tag> : rebuild the scratch copy, install step 2, start the gateway, run the practice list, the second practice list (1-7) and purchases once (rehearsal, not scored). Scratch only.
H="$(cd "$(dirname "$0")" && pwd)"; export SCR=m1 PORT=19571 RUN_TAG=$1
bash $H/gw57.sh m1 19571 stop; python3 $H/mk57.py m1 19571 | tail -1; bash $H/inst57.sh m1 step2 | tail -1; bash $H/gw57.sh m1 19571 start
python3 $H/run57.py practice 1 > ~/handover/h57/runs/${RUN_TAG}practice-1.log 2>&1
python3 $H/run57.py practice2 1 1 7 > ~/handover/h57/runs/${RUN_TAG}practice2-1.log 2>&1
python3 $H/run57.py purchases 1 > ~/handover/h57/runs/${RUN_TAG}purchases-1.log 2>&1
echo finished >> ~/handover/h57/runs/${RUN_TAG}purchases-1.log
