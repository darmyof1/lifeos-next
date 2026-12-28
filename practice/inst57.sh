#!/usr/bin/env bash
# inst57.sh <name> step1|step2 [--dry-run] : runs the REAL install script of bus step 1 or 2 against the scratch copy ~/scratch57-<name> (handover 57). The scratch gateway must be stopped.
S=$HOME/scratch57-$1; L=$S/home/loop1; STEP=$2; shift; shift
LOOP1_STATE=$L/state LOOP1_WORKSPACES=$L/workspaces LOOP1_BUS_DIR=$L/bus LOOP1_BACKUPS=$L/backups/bus-$STEP BUS_INSTALL_SCRATCH=1 LOOP1_ALERT_COMMAND=$S/home/bin/notify-recorder.sh \
  bash $HOME/work57/deploy/loop8/bus-$STEP/bus-$STEP-install.sh "$@"
