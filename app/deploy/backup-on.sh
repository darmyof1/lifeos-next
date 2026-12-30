#!/usr/bin/env bash
# backup-on.sh : turns on the daily backup of the installed service (its own timer; the weekly backup of the old system is not touched). Only with the CEO's yes.
set -euo pipefail
REPO="$(cd "$(dirname "$0")/../.." && pwd)"; DIR="$HOME/lifeos-next-service"; UNITS="$HOME/.config/systemd/user"
[ -f "$DIR/code/app/backup.mjs" ] || { echo "install the code first (install.sh)"; exit 1; }
mkdir -p "$DIR/backups"; chmod 700 "$DIR/backups"; [ -e "$DIR/backups/on" ] || date > "$DIR/backups/on"
sed "s#@NODE@#$(command -v node)#" "$REPO/app/deploy/lifeos-next-backup.service" > "$UNITS/lifeos-next-backup.service"
cp "$REPO/app/deploy/lifeos-next-backup.timer" "$UNITS/"
systemctl --user daemon-reload
systemctl --user enable --now --quiet lifeos-next-backup.timer
echo "daily backup on"
