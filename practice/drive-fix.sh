#!/usr/bin/env bash
# drive-fix.sh : after the fix round (frozen again): repeats 8-10 = purchases then scored40, then the 7 hard cases x5. Daytime only for reactions (starts after 07:00 AST). Scratch only.
H="$(cd "$(dirname "$0")" && pwd)"; export SCR=m1 PORT=19571 RUN_TAG=
R=~/handover/h57/runs; L=$R/fix.log
chk() { bash $H/freeze57.sh check m1 >> $L 2>&1 || { echo "FREEZE CHECK FAILED $1" >> $L; exit 1; }; }
for r in 8 9 10; do
  chk r$r; echo "$(date -u +%H:%M) purchases $r" >> $L; python3 $H/run57.py purchases $r > $R/purchases-$r.log 2>&1; echo "exit $?" >> $L
  chk r$r; echo "$(date -u +%H:%M) scored40 $r" >> $L; python3 $H/run57.py scored40 $r > $R/scored40-$r.log 2>&1; echo "exit $?" >> $L
done
for run in 1 2 3 4 5; do for c in 1 2 3 4 5 6 7; do
  chk hard; python3 $H/hard57.py $c $run >> $R/hard.log 2>&1; [ $? -ne 0 ] && echo "hard $c $run: script error" >> $L
done; done
echo finished >> $L
