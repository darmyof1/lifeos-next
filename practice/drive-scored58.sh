#!/usr/bin/env bash
# drive-scored58.sh : step 5 of handover 58, once. The 40 requests three times per version in turn (A, B, C, then again), then the hard cases 5 times per version.
# Before EVERY run: the hashes are checked and a new spec is made (some dates depend on today); a run is not started when it could cross midnight AST (a run of 40 takes up to 30 minutes).
# Nothing is changed after the first request. Scratch only.
H="$(cd "$(dirname "$0")" && pwd)"; R=~/handover/h58/runs; SP=~/handover/h58/specs; mkdir -p $SP; L=$R/scored.log
stop() { echo "$(date -u +%H:%M) STOP: $1" >> $L; ~/bin/notify-ceo.sh "58 scored round stopped" "The scored round stopped: $1. Look at ~/handover/h58/runs/scored.log." ; exit 1; }
gate() {   # $1 = what; the hashes and the clock
  bash $H/freeze58.sh check >> $L 2>&1 || stop "a frozen file changed before $1"
  m=$(( 10#$(date -u +%H) * 60 + 10#$(date -u +%M) )); [ $m -ge 210 ] && [ $m -lt 250 ] && stop "too near midnight AST before $1"   # 03:30 to 04:10 UTC
  return 0; }
for r in 1 2 3; do for v in a b c; do
  gate "scored $v $r"; python3 ~/handover/h58/requests-58.py > $SP/spec-$v-r$r.json || stop "the spec did not load ($v $r)"
  echo "$(date -u +%H:%M) scored $v repeat $r start" >> $L
  SPEC=$SP/spec-$v-r$r.json python3 $H/runner58.py $v scored $r > $R/$v-scored-$r.log 2>&1; rc=$?; echo "$(date -u +%H:%M) scored $v repeat $r exit $rc: $(grep -h '^score' $R/$v-scored-$r.log)" >> $L
  [ $rc -ne 0 ] && stop "scored $v $r exit $rc"
done; done
for run in 1 2 3 4 5; do for v in a b c; do for c in 1 2 3 4 5 6; do
  gate "hard $v $c $run"; python3 $H/hard58.py $v $c $run >> $R/hard.log 2>&1
done; done; done
echo "$(date -u +%H:%M) FINISHED step 5" >> $L
