#!/usr/bin/env bash
# drive-prep6.sh <tag> : rebuild the scratch copy, install step 2, start the gateway, run the second practice list (1-7) three times (rehearsal, not scored). Scratch only.
H="$(cd "$(dirname "$0")" && pwd)"; export SCR=m1 PORT=19571 RUN_TAG=$1
bash $H/gw57.sh m1 19571 stop; python3 $H/mk57.py m1 19571 | tail -1; bash $H/inst57.sh m1 step2 | tail -1; bash $H/gw57.sh m1 19571 start
for r in 1 2 3; do python3 $H/run57.py practice2 $r 1 7 > ~/handover/h57/runs/${RUN_TAG}practice2-$r.log 2>&1; done
echo finished >> ~/handover/h57/runs/${RUN_TAG}practice2-3.log
