#!/bin/bash
# service-back.sh : the test service goes back to the version before (code.before); the same command again goes forward. Data and log stay.
set -eu; S=${1:-$HOME/lifeos-next-service}; [ -d "$S/code" ] && [ -d "$S/code.before" ] || { echo "there is no version before"; exit 1; }
systemctl --user stop lifeos-next.service
mv "$S/code" "$S/code.swap"; mv "$S/code.before" "$S/code"; mv "$S/code.swap" "$S/code.before"; systemctl --user start lifeos-next.service
P=$(systemctl --user show lifeos-next.service -p MainPID --value)   # only the lines of this start count
for _ in $(seq 30); do journalctl --user _PID="$P" --no-pager -o cat | grep "^ready" > /dev/null && { echo "ready, version $(cut -c1-12 "$S/code/VERSION")"; exit 0; }; sleep 1; done
echo "NOT ready after 30 seconds"; exit 1
