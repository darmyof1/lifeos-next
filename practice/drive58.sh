#!/usr/bin/env bash
# drive58.sh <tag> <repeat> <version:list>... : runs the runner for each version:list in turn (one script at a time), logs in ~/handover/h58/runs/<tag><version>-<list>-<repeat>.log. Scratch only.
H="$(cd "$(dirname "$0")" && pwd)"; TAG=$1; REP=$2; shift 2
for vl in "$@"; do v=${vl%%:*}; l=${vl##*:}; RUN_TAG=$TAG python3 $H/runner58.py $v $l $REP > ~/handover/h58/runs/$TAG$v-$l-$REP.log 2>&1; echo "$(date -u +%H:%M) $v $l $REP exit $?" >> ~/handover/h58/runs/drive.log; done
echo "$(date -u +%H:%M) finished $TAG" >> ~/handover/h58/runs/drive.log
