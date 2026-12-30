#!/usr/bin/env bash
# next-restore.sh <archive.tar.gpg> <empty folder> : opens a backup of the new system (lifeos-next-backup-...) in an empty folder and checks it.
# Every file is checked; the store is built again from the log alone and compared with the store in the archive. Prints counts only, never a record.
# Works on a Mac and on Linux. Needs: gpg with your SECRET backup key (it asks for the passphrase itself) and Node 24 or newer.
# The last line is RESTORE OK (exit code 0) or it says what is wrong (exit code 1). It starts nothing and changes no running system.
set -uo pipefail
[ $# -eq 2 ] || { echo "usage: $0 <archive.tar.gpg> <empty folder>"; exit 2; }
ARCH="$1"; TARGET="$2"; HERE="$(cd "$(dirname "$0")" && pwd)"
die() { echo "STOP: $*"; exit 1; }
[ -f "$ARCH" ] || die "there is no such archive."
command -v gpg >/dev/null || die "gpg is not installed (Mac: brew install gnupg)."
command -v node >/dev/null || die "node is not installed (Mac: brew install node)."
[ "$(node -p 'Number(process.versions.node.split(".")[0]) >= 24')" = true ] || die "Node 24 or newer is needed."
if command -v sha256sum >/dev/null; then hash_of() { sha256sum < "$1" | awk '{print $1}'; }; else hash_of() { shasum -a 256 < "$1" | awk '{print $1}'; }; fi
if [ -e "$TARGET" ]; then [ -d "$TARGET" ] || die "the target is not a folder."; [ -z "$(ls -A "$TARGET")" ] || die "the target folder is not empty."; fi
if [ -f "$ARCH.sha256" ]; then
  [ "$(awk '{print $1; exit}' "$ARCH.sha256")" = "$(hash_of "$ARCH")" ] || die "the archive is damaged (it does not match its .sha256 file). Nothing was restored."
  echo "archive: matches its checksum"
else echo "archive: no .sha256 file beside it (gpg checks it too)"; fi
umask 077; mkdir -p "$TARGET" || die "the target folder cannot be made."
TARGET="$(cd "$TARGET" && pwd)"
gpg --quiet --decrypt "$ARCH" 2>/dev/null | tar xf - -C "$TARGET" 2>/dev/null
RC=("${PIPESTATUS[@]}")
if [ "${RC[0]}" != 0 ] || [ "${RC[1]}" != 0 ]; then echo "STOP: it could not be opened (wrong key or passphrase, damaged archive, or no space). The target folder may hold a part: delete it."; exit 1; fi
[ -f "$TARGET/FILES.sha256" ] || die "the archive has no list of files."
N=0; BAD=0
while IFS= read -r line; do
  [ -n "$line" ] || continue
  h="${line%%  *}"; p="${line#*  }"; N=$((N+1))
  if [ ! -f "$TARGET/$p" ]; then BAD=$((BAD+1)); elif [ "$(hash_of "$TARGET/$p")" != "$h" ]; then BAD=$((BAD+1)); fi
done < "$TARGET/FILES.sha256"
HAVE="$(find "$TARGET" -type f ! -name FILES.sha256 | wc -l | tr -d ' ')"
echo "files: $N checked, $BAD wrong or missing, $((HAVE-N+BAD)) not in the list"
[ "$N" -gt 0 ] && [ "$BAD" = 0 ] && [ "$HAVE" = "$N" ] || die "the files are not whole."
CODE="$HERE/.."; [ -f "$CODE/bus/compare-log.mjs" ] || CODE="$TARGET/code"
echo "when the backup was made: $(node -p 'const i=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")),c=i.log_check; i.made+", events "+c.database_events+", log and store "+(c.ok?"the same":"DIFFERENT already in the running system")' "$TARGET/INFO.json")"
node --no-warnings "$CODE/bus/compare-log.mjs" "$TARGET/data/bus/log" "$TARGET/data/bus/bus.sqlite"; RC=$?
[ -f "$TARGET/RESTORE.md" ] && echo "how to go on: RESTORE.md in the target folder"
[ "$RC" = 0 ] || die "the files are whole, but the store and the log are not the same (see the counts above; the log is the main record)."
echo "RESTORE OK"
