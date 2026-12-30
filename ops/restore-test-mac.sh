#!/usr/bin/env bash
# restore-test-mac.sh : the restore test of the new system on your Mac (handover 66). One command, your passphrase once.
#   bash ops/restore-test-mac.sh [new folder]
# It gets the newest backup from your private backup repository (branch lifeos-next), opens it in a new private folder with YOUR key, checks every file,
# starts the program there without Slack, without OpenAI and without alerts, and builds everything a second time from the log alone.
# It prints counts and yes or no, never a record, never the address. It installs nothing, copies no key, writes no passphrase and changes nothing outside its folder.
# The end: RESTORE OK (exit code 0), or STOP and one sentence (exit code 1). Works with bash 3.2 and the tools of a Mac, and on Linux.
set -uo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; REPO="$(cd "$HERE/.." && pwd)"; BRANCH="lifeos-next"; W=""
left() { if [ -n "$W" ] && [ -d "$W" ]; then echo ""; echo "The opened test copy is in: $W"; echo "Delete it with this command:"; printf "  rm -rf '%s'\n" "$W"; fi; }
die() { echo "STOP: $*"; left; exit 1; }
trap 'echo; die "you stopped it."' INT TERM

# ---- 1. what is needed
command -v git >/dev/null 2>&1 || die "git is missing. Install it with: xcode-select --install"
command -v gpg >/dev/null 2>&1 || die "gpg is missing. Install it with: brew install gnupg"
command -v node >/dev/null 2>&1 || die "node is missing. Install it with: brew install node"
[ "$(node -p 'Number(process.versions.node.split(".")[0]) >= 24' 2>/dev/null)" = true ] || die "node is too old (24 or newer is needed). Update it with: brew upgrade node"
[ -d "$REPO/bus/node_modules/yaml" ] || die "one small library is missing. Get it with: npm ci --ignore-scripts --prefix '$REPO/bus'"
gpg --batch --with-colons --list-secret-keys 2>/dev/null | grep '^sec' >/dev/null || die "your secret backup key is not on this Mac (gpg finds no secret key)."
echo "tools and key ring: yes"

# ---- 2. a new private folder, not one that a cloud service copies
WANT="${1:-$HOME/lifeos-restore-test-$(date +%Y%m%d-%H%M%S)}"
case "$WANT" in /*) ;; *) WANT="$(pwd)/$WANT" ;; esac
[ ! -e "$WANT" ] || die "the folder is there already. Give a new name, or no name."
PARENT="$(cd "$(dirname "$WANT")" 2>/dev/null && pwd -P)" || die "the folder above it does not exist."
FULL="$PARENT/$(basename "$WANT")"; LOW="$(printf '%s' "$FULL/" | tr '[:upper:]' '[:lower:]')"; CLOUD=""
case "$LOW" in
  *"/library/mobile documents/"*|*icloud*) CLOUD="iCloud" ;;
  *dropbox*) CLOUD="Dropbox" ;;
  *"google drive"*|*googledrive*|*"/my drive/"*) CLOUD="Google Drive" ;;
  *onedrive*) CLOUD="OneDrive" ;;
  *"/library/cloudstorage/"*) CLOUD="a cloud service" ;;
esac
HOMEP="$(cd "$HOME" && pwd -P)"; DOCS="$HOMEP/Library/Mobile Documents/com~apple~CloudDocs"
if [ -z "$CLOUD" ]; then case "$FULL/" in "$HOMEP/Desktop/"*) [ -e "$DOCS/Desktop" ] && CLOUD="iCloud" ;; "$HOMEP/Documents/"*) [ -e "$DOCS/Documents" ] && CLOUD="iCloud" ;; esac; fi
[ -z "$CLOUD" ] || die "this folder is copied by $CLOUD. Opened data must not go there. Run it without a folder name."
umask 077; mkdir "$FULL" || die "the folder cannot be made."
W="$FULL"; mkdir "${W:?}/tmp" "${W:?}/get" || die "the folder cannot be written."
export TMPDIR="${W:?}/tmp"   # nothing opened stays anywhere else

# ---- 3. the newest archive. The address comes from settings that are there already, or he is asked; it is never printed and not kept.
getv() { sed -n "s/^BACKUP_REPO_URL=//p" "$1" 2>/dev/null | head -1 | tr -d "\"'\r"; }
URL="${LIFEOS_BACKUP_REPO:-}"
for f in "$HOME/loop1/backup.env" "$HOME/.config/lifeos-next/backup.env"; do if [ -z "$URL" ] && [ -f "$f" ]; then URL="$(getv "$f")"; fi; done
if [ -z "$URL" ]; then
  printf 'Address of your private backup repository, or the folder of your copy of it: '
  IFS= read -r URL || true; echo ""; URL="$(printf '%s' "$URL" | sed "s/^[[:space:]'\"]*//; s/[[:space:]'\"]*\$//")"
fi
[ -n "$URL" ] || die "I need the address of the private backup repository."
case "$URL" in "~/"*) URL="$HOME/${URL#\~/}" ;; esac
if [ -d "$URL" ]; then O="$(git -C "$URL" config --get remote.origin.url 2>/dev/null)"; [ -z "$O" ] || URL="$O"; fi
G="${W:?}/get/repo"
{ git init -q "$G" >/dev/null 2>&1 && git -C "$G" remote add origin "$URL" 2>/dev/null; } || die "git does not work here."
FOUND="$(git -C "$G" ls-remote --heads origin "refs/heads/$BRANCH" 2>/dev/null)" || die "the private backup repository could not be reached. Check the address, the internet and your access."
[ -n "$FOUND" ] || die "the private repository has no branch $BRANCH."
git -C "$G" fetch -q --depth 1 --filter=blob:none origin "refs/heads/$BRANCH" >/dev/null 2>&1 || git -C "$G" fetch -q --depth 1 origin "refs/heads/$BRANCH" >/dev/null 2>&1 || die "the backups could not be loaded."
NAME="$(git -C "$G" ls-tree --name-only FETCH_HEAD 2>/dev/null | grep -E '^lifeos-next-backup-[0-9]{8}-[0-9]{6}\.tar\.gpg$' | LC_ALL=C sort | tail -1)"
[ -n "$NAME" ] || die "there is no backup on the branch $BRANCH."
A="${W:?}/get/$NAME"
{ git -C "$G" cat-file blob "FETCH_HEAD:$NAME" > "$A" 2>/dev/null && git -C "$G" cat-file blob "FETCH_HEAD:$NAME.sha256" > "$A.sha256" 2>/dev/null; } || die "the newest backup could not be loaded."
rm -rf "${W:?}/get/repo"   # it holds the address
echo "newest backup: $NAME"

# ---- 4. is it locked to a key of this Mac? Then open it: gpg asks for the passphrase itself, once.
IDS="$(gpg --batch --status-fd 1 --list-only --decrypt "$A" 2>/dev/null | awk '$2 == "ENC_TO" { print $3 }')"
HAVE="$(gpg --batch --with-colons --list-secret-keys 2>/dev/null | awk -F: '$1 == "sec" || $1 == "ssb" { print $5 }')"; HIT=no
[ -n "$IDS" ] || die "the newest backup is not a locked archive."
for i in $IDS; do for h in $HAVE; do if [ "$i" = "$h" ]; then HIT=yes; fi; done; done
[ "$HIT" = yes ] || die "the backup is locked to another key than the ones on this Mac."
if GPG_TTY="$(tty 2>/dev/null)"; then export GPG_TTY; else unset GPG_TTY; fi
echo "your key fits: yes. Now gpg asks for your passphrase."
bash "$HERE/next-restore.sh" "$A" "${W:?}/first" > "${W:?}/tmp/restore.txt" 2>&1; RC=$?
sed -e '/^how to go on/d' -e '/^RESTORE OK/d' -e '/^STOP/d' "${W:?}/tmp/restore.txt"
[ "$RC" = 0 ] || die "$(sed -n 's/^STOP: //p' "${W:?}/tmp/restore.txt" | tail -1)"

# ---- 5. a working system, and the same again from the log alone
env -u OPENAI_API_KEY -u BUS_ALERT_COMMAND -u SLACK_BOT_TOKEN -u SLACK_APP_TOKEN node --no-warnings "$HERE/restore-prove.mjs" "${W:?}/first/data" "${W:?}/from-the-log" "$REPO" 2>/dev/null; RC=$?
[ "$RC" = 0 ] || die "the backup is whole, but the test of the program did not pass (see the line with NO above)."
rm -rf "${W:?}/tmp" "${W:?}/get"
left; echo ""; echo "RESTORE OK"
