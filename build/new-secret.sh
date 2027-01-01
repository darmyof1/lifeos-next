#!/usr/bin/env bash
# A new secret word in the addresses of his pages (handover 74).   bash new-secret.sh
# Every old link stops working at once; "which pages do I have?" in next-build gives the new ones. It restarts only the test service and never prints the word.
set -euo pipefail
DB="${LIFEOS_HOME:-$HOME/lifeos-next-service/data}/build/build.sqlite"; UNIT=lifeos-next.service
[ -f "$DB" ] || { echo "STOP: there is no list of pages yet. Nothing was changed."; exit 1; }
systemctl --user stop "$UNIT"
OK=1; node --no-warnings - "$DB" <<'JS' || OK=0
const { DatabaseSync } = require("node:sqlite"), { randomBytes } = require("node:crypto"), db = new DatabaseSync(process.argv[2]);
db.exec("pragma busy_timeout = 15000; pragma secure_delete = on; begin immediate");
const old = db.prepare("select v from kv where k = 'secret'").get()?.v, word = randomBytes(24).toString("base64url"); if (!old) { db.exec("rollback"); process.exit(1); }
db.prepare("update kv set v = ? where k = 'secret'").run(word);
// lines that were written with the old word, sent or not, get the new one: no old word stays in the database
db.prepare("update out set text = replace(text, ?, ?)").run(old, word); db.prepare("update heard set answer = replace(answer, ?, ?) where answer is not null").run(old, word);
db.exec("commit; pragma wal_checkpoint(truncate)"); db.close();
JS
systemctl --user start "$UNIT"; sleep 3
[ "$(systemctl --user is-active "$UNIT")" = active ] || { echo "STOP: the test service does not run. Send this line to Claude Code."; exit 1; }
[ "$OK" = 1 ] || { echo "STOP: the word could not be changed. The old links still work."; exit 1; }
echo 'DONE. The old links no longer work. Write "which pages do I have?" in next-build to get the new ones.'
