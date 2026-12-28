#!/usr/bin/env bash
# drive-night.sh : on the frozen scratch copy: purchases repeat 1, then the 7 hard cases 5 times each. Stops at once when a frozen file changed.
H="$(cd "$(dirname "$0")" && pwd)"; export SCR=m1 PORT=19571 RUN_TAG=
R=~/handover/h57/runs
bash $H/freeze57.sh check m1 || { echo "frozen files changed: stop" >> $R/night.log; exit 1; }
python3 $H/run57.py purchases 1 > $R/purchases-1.log 2>&1
for run in 1 2 3 4 5; do for c in 1 2 3 4 5 6 7; do
  bash $H/freeze57.sh check m1 > /dev/null || { echo "frozen files changed: stop" >> $R/night.log; exit 1; }
  python3 $H/hard57.py $c $run >> $R/hard.log 2>&1; [ $? -ne 0 ] && echo "hard $c $run: script error" >> $R/night.log
done; done
echo finished >> $R/night.log
