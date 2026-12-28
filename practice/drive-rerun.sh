#!/usr/bin/env bash
# drive-rerun.sh <tag> <case>... : rebuild the scratch copy, install step 2, start the gateway and run the given hard cases once (scratch only)
H="$(cd "$(dirname "$0")" && pwd)"; export SCR=m1 PORT=19571 RUN_TAG=$1; shift
bash $H/gw57.sh m1 19571 stop; python3 $H/mk57.py m1 19571 | tail -1; bash $H/inst57.sh m1 step2 | tail -1; bash $H/gw57.sh m1 19571 start
for c in "$@"; do python3 $H/hard57.py $c 1 >> ~/handover/h57/runs/${RUN_TAG}hard.log 2>&1; done
echo finished >> ~/handover/h57/runs/${RUN_TAG}hard.log
