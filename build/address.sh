#!/usr/bin/env bash
# The address of his pages (handover 73).   bash address.sh http://pages:8471   sets it.   bash address.sh --remove   takes it back.
# It writes one small file that only his user can read, and restarts only the test service. No sudo, no port, no network.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; F="${LIFEOS_BUILD_ENV:-$HOME/.config/lifeos-next/build.env}"; UNIT=lifeos-next.service
case "${1:-}" in
  "") echo "Write the address after the command, for example: http://pages:8471   (or --remove)"; exit 1;;
  --remove) rm -f "$F"; WHAT="The links use http://localhost:8471 again.";;
  *) node "$HERE/address.mjs" "$1" || { echo "STOP: this is not a plain address such as http://pages:8471. Nothing was changed."; exit 1; }
     mkdir -p "$(dirname "$F")"; (umask 077; printf 'LIFEOS_BUILD_ADDRESS=%s\n' "$1" > "$F.tmp"); mv "$F.tmp" "$F"; WHAT="The links use your address now.";;
esac
systemctl --user restart "$UNIT"; sleep 3
[ "$(systemctl --user is-active "$UNIT")" = active ] || { echo "STOP: the test service does not run. Send this line to Claude Code."; exit 1; }
echo "DONE. $WHAT"
