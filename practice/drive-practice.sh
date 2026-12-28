#!/usr/bin/env bash
# drive-practice.sh: rebuild the scratch copy, install step 2 with the real script, start its gateway, then the practice repeat and one run of each hard case (RUN_TAG pr2-). Scratch only.
H="$(cd "$(dirname "$0")" && pwd)"; export SCR=m1 PORT=19571 RUN_TAG=${1:-pr3-}
bash $H/gw57.sh m1 19571 stop; python3 $H/mk57.py m1 19571 | tail -1; bash $H/inst57.sh m1 step2 | tail -1; bash $H/gw57.sh m1 19571 start
python3 $H/run57.py practice 1 > ~/handover/h57/runs/${1:-pr3-}practice-1.log 2>&1
for c in 1 2 3 4 5 6 7; do python3 $H/hard57.py $c 1 >> ~/handover/h57/runs/${1:-pr3-}hard.log 2>&1; done
echo finished >> ~/handover/h57/runs/${1:-pr3-}hard.log
