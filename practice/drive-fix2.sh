#!/usr/bin/env bash
# drive-fix2.sh : waits for the next AST day (new cost day), then drive-fix.sh (repeats 8-10, hard cases). Scratch only.
H="$(cd "$(dirname "$0")" && pwd)"
while [ "$(TZ=America/Puerto_Rico date +%F)" = "2026-12-27" ]; do sleep 60; done
bash $H/drive-fix.sh
