#!/usr/bin/env bash
# drive.sh : the one check round of handover 63 (part E): the 40 requests of handover 58, 15 purchases, the hard cases 6 x 5, the cases of handover 59 5 times each, and the fixes after
# the CEO's Slack test. The parts go side by side, each on its own scratch copy (~/scratch66-N). Logs in ~/handover/h66/runs.
H="$(cd "$(dirname "$0")" && pwd)"; R=~/handover/h66/runs${ROUND:-}; mkdir -p $R
[ -e $R/drive.log ] && { echo "a round was already run: keep it, do not write over it"; exit 1; }
python3 ~/handover/h58/requests-58.py > $R/spec-40.json || exit 1
# handover 65: a delete question ends with "Reply yes" (no codes), and a correction adds a line "taken back" below the old one
python3 - $R/spec-40.json <<'PY' || exit 1
import json, sys
p = sys.argv[1]; d = json.load(open(p)); r = {x["n"]: x for x in d["requests"]}
r[34]["reply"]["all"] = ["reply yes"]; r[39]["adds"]["cho/*"] = [3, 3]; r[39]["followup_checks"].append({"file": "cho/*", "has": ["taken back"], "count": 1}); json.dump(d, open(p, "w"))
PY
for n in 1 2 3 4 5 6 7 8 9; do SCRATCH_N=$n python3 $H/mk.py > /dev/null || exit 1; done
log() { echo "$(date -u +%H:%M) $*" >> $R/drive.log; }
hard() { for c in $2; do for r in 1 2; do RUN_TAG=${ROUND:-} SCRATCH_N=$1 python3 $H/hard.py $c $r; done; done > $R/hard-$1.log 2>&1; log "hard $2 done"; }
cases() { n=$1; shift; for c in "$@"; do RUN_TAG="$c-" SCRATCH_N=$n python3 $H/cases.py $c; done > $R/cases-$n.log 2>&1; log "cases $n done"; }
log start
(RUN_TAG=${ROUND:-} SCRATCH_N=1 SPEC=$R/spec-40.json python3 $H/runner.py scored 1 > $R/scored.log 2>&1; log "scored exit $?") &
(ALL_INBOX=1 RUN_TAG=inbox$ROUND- SCRATCH_N=8 SPEC=$R/spec-40.json python3 $H/runner.py scored 1 > $R/scored-inbox.log 2>&1; log "scored in inbox exit $?") &
[ -n "$NOVOICE" ] && (C_NO_VOICE=1 RUN_TAG=novoice$ROUND- SCRATCH_N=9 SPEC=$R/spec-40.json python3 $H/runner.py scored 1 > $R/scored-novoice.log 2>&1; log "scored without voices exit $?") &
(RUN_TAG=${ROUND:-} SCRATCH_N=2 python3 $H/runner.py purchases 1 > $R/purchases.log 2>&1; log "purchases exit $?"; hard 2 "1 2") &
hard 3 "3 5" & hard 4 "4" & hard 5 "6" &
cases 6 delete-question approve-with-id false-approval order-dentist order-tent order-two-dentists &
cases 7 yoga-stretching keyboard oil-with-price weight-corrected arrow-complete arrow-incomplete arrow-dropped new-topic &
wait
node $H/livefix.mjs > $R/livefix.log 2>&1; log "livefix exit $?"
log FINISHED
