#!/usr/bin/env bash
# drive.sh : the one check round of handover 59 (point 6): 40 requests, 15 purchases, the hard cases 5 times each, the new cases 5 times each. Logs in ~/handover/h59/runs.
H="$(cd "$(dirname "$0")" && pwd)"; R=~/handover/h59/runs; mkdir -p $R
[ -e $R/drive.log ] && { echo "a round was already run: keep it, do not write over it"; exit 1; }
python3 ~/handover/h58/requests-58.py > $R/spec-40.json || exit 1
step() { echo "$(date -u +%H:%M) $1 start" >> $R/drive.log; }
done_() { echo "$(date -u +%H:%M) $1 exit $2" >> $R/drive.log; }
step scored; SPEC=$R/spec-40.json python3 $H/runner.py scored 1 > $R/scored.log 2>&1; done_ scored $?
step purchases; python3 $H/runner.py purchases 1 > $R/purchases.log 2>&1; done_ purchases $?
step hard; for run in 1 2 3 4 5; do for c in 1 2 3 4 5 6; do python3 $H/hard.py $c $run >> $R/hard.log 2>&1; done; done; done_ hard $?
step cases; python3 $H/cases.py > $R/cases.log 2>&1; done_ cases $?
echo "$(date -u +%H:%M) FINISHED" >> $R/drive.log
