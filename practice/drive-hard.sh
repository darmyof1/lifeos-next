#!/usr/bin/env bash
# drive-hard.sh <tag> "<runs>" "<versions>" : the six hard cases for each version and run, one script at a time. Logs: ~/handover/h58/runs/<tag>hard.log
H="$(cd "$(dirname "$0")" && pwd)"; TAG=$1
for run in $2; do for v in $3; do for c in 1 2 3 4 5 6; do RUN_TAG=$TAG python3 $H/hard58.py $v $c $run >> ~/handover/h58/runs/${TAG}hard.log 2>&1; done; done; done
echo "$(date -u +%H:%M) finished hard $TAG" >> ~/handover/h58/runs/drive.log
