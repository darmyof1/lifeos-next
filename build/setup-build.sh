#!/usr/bin/env bash
# Run once on the VM, from your normal user:   sudo bash build/setup-build.sh
# It makes the exchange folder and starts the Builder service of the user "builder". It opens no port and touches none of the five agents.
# Safe to run again (also to give the Builder newer code).   --commit <id>: this commit and no other.   --remove: takes all of it away.
set -euo pipefail
REPO="$(cd "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")/.." && pwd)"   # before cd /: the path he typed can be a short one
cd /
B=builder; EX=/srv/lifeos-build; LIB=/usr/local/lib/lifeos-build; UNIT=lifeos-builder.service; MARK=$LIB/linger-by-setup
stop() { echo "   STOP: $1"; exit 1; }
[ "$(id -u)" = 0 ] || { echo "Run it with sudo."; exit 1; }
ME="${SUDO_USER:-}"; [ -n "$ME" ] && [ "$ME" != root ] && [ "$ME" != "$B" ] || { echo "Run it with sudo from your normal user, not as root."; exit 1; }
REMOVE=0; COMMIT=HEAD
while [ $# -gt 0 ]; do case "$1" in --remove) REMOVE=1;; --commit) COMMIT="${2:?a commit id is missing}"; shift;; *) echo "Unknown word: $1"; exit 1;; esac; shift; done
id "$B" >/dev/null 2>&1 || stop "there is no user $B. The setup of the pilot must run first."
BU="$(id -u "$B")"; BH="$(getent passwd "$B" | cut -d: -f6)"; BG="$(id -gn "$B")"; MG="$(id -gn "$ME")"
me() { sudo -u "$ME" -H "$@"; }
as() { sudo -u "$B" -H env XDG_RUNTIME_DIR="/run/user/$BU" DBUS_SESSION_BUS_ADDRESS="unix:path=/run/user/$BU/bus" "$@"; }

if [ "$REMOVE" = 1 ]; then
  as systemctl --user disable --now "$UNIT" >/dev/null 2>&1 || true
  as rm -f "$BH/.config/systemd/user/$UNIT" "$BH/.config/systemd/user/$UNIT.d/limit.conf"; as rmdir "$BH/.config/systemd/user/$UNIT.d" 2>/dev/null || true; as systemctl --user daemon-reload >/dev/null 2>&1 || true
  echo "1. The Builder service is stopped and removed."
  if [ -e "$MARK" ]; then loginctl disable-linger "$B"; echo "2. $B no longer runs without a login."; else echo "2. Linger of $B was there before; it stays."; fi
  rm -rf "$LIB"; echo "3. Its copy of the code is removed."
  rm -rf "$EX"; echo "4. The exchange folder is removed (orders and programs; none of your records were in it)."
  as rm -rf "$BH/lifeos-build"; echo "5. Its working folder is removed (invented data only)."
  echo "Your kept pages, your records, the user $B and its Claude login stay. Removed."; exit 0
fi

echo "1. What must be there"
[ -x /usr/bin/node ] || stop "Node is missing."; [ "$(/usr/bin/node -p 'Number(process.versions.node.split(".")[0]) >= 22')" = true ] || stop "Node is too old."
command -v bwrap >/dev/null || stop "bubblewrap is missing."
if id -nG "$B" | tr ' ' '\n' | grep -qxE "sudo|admin|docker|lxd|adm|$MG"; then stop "$B has too many rights."; fi
MH="$(getent passwd "$ME" | cut -d: -f6)"; if as test -r "$MH" || as test -x "$MH"; then stop "$B could look into your home folder."; fi
T="$BH/.local/share/builder-claude"
as test -x "$T/claude-2.1.358" || stop "the Claude of the pilot is missing."
as test -r "$T/socat" || stop "a helper program of the pilot (socat) is missing."
as test -s "$BH/.config/builder/claude-token" || stop "the Claude login of the pilot is missing (run save-token.sh of lifeos-builder again)."
as bwrap --unshare-all --ro-bind /usr /usr --symlink usr/lib /lib --symlink usr/lib64 /lib64 --proc /proc --dev /dev /usr/bin/true 2>/dev/null || stop "the closed box does not start."
echo "   ok"

echo "2. Exchange folder $EX"
for p in "$EX" "$EX/orders" "$EX/results"; do [ ! -L "$p" ] || stop "$p is a link."; done
mkdir -p "$EX"; chown root:root "$EX"; chmod 755 "$EX"
mkdir -p "$EX/orders" "$EX/results"
chown "$ME:$BG" "$EX/orders"; chmod 2750 "$EX/orders"; chown "$B:$MG" "$EX/results"; chmod 2750 "$EX/results"
echo "   orders: only $ME writes, $B reads. results: only $B writes, $ME reads. Nobody else."

echo "3. The code for $B"
ID="$(me git -C "$REPO" rev-parse --verify "$COMMIT^{commit}")" || stop "this commit is not there."
NEW="$LIB/$ID"; mkdir -p "$LIB"; chmod 755 "$LIB"; rm -rf "$NEW.tmp"; mkdir "$NEW.tmp"
me git -C "$REPO" archive "$ID" build | tar -x -C "$NEW.tmp" --strip-components=1 --no-same-owner --exclude=build/tests
[ -f "$NEW.tmp/builder.mjs" ] || stop "this commit has no Builder."
chown -R root:root "$NEW.tmp"; chmod -R u=rwX,go=rX "$NEW.tmp"; rm -rf "$NEW"; mv "$NEW.tmp" "$NEW"
ln -sfn "$NEW" "$LIB/current.tmp"; mv -T "$LIB/current.tmp" "$LIB/current"
for d in "$LIB"/*/; do d="${d%/}"; case "$d" in "$LIB/current"|"$NEW") ;; *) rm -rf "$d";; esac; done
echo "   commit ${ID:0:12}. $B can read it, not change it."

echo "4. The service of $B"
if [ ! -e "/var/lib/systemd/linger/$B" ]; then loginctl enable-linger "$B"; touch "$MARK"; fi
for _ in $(seq 50); do [ -S "/run/user/$BU/bus" ] && break; sleep 0.2; done; [ -S "/run/user/$BU/bus" ] || stop "the services of $B do not start. Run this script again."
as mkdir -p "$BH/.config/systemd/user"; as cp "$LIB/current/$UNIT" "$BH/.config/systemd/user/$UNIT"
as rm -f "$BH/.config/systemd/user/$UNIT.d/limit.conf"; as rmdir "$BH/.config/systemd/user/$UNIT.d" 2>/dev/null || true   # the daily limit stands in one place now (handover 74)
as rm -f "$EX/results/alive"; as systemctl --user daemon-reload; as systemctl --user enable --quiet "$UNIT"; as systemctl --user restart "$UNIT"
as systemd-run --user --scope --quiet -p MemoryMax=100M -p TasksMax=50 true 2>/dev/null || stop "the memory limit does not work for $B."
sleep 4; [ "$(as systemctl --user is-active "$UNIT")" = active ] && [ -f "$EX/results/alive" ] || stop "the Builder does not run. Send this line to the planning chat."
echo "   it runs, and starts again after a restart of the machine"
echo
echo "SETUP DONE"
