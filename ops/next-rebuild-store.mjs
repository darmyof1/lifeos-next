// next-rebuild-store.mjs <data folder of a STOPPED service> : builds the store again from the log (the log wins, manifest rule 7) and puts it in the place of the old one.
// What is no record and stands in no log is carried over: which messages were seen, the calls, the missing marks. The old store stays beside it (bus.sqlite.before-<time>).
// It changes nothing when the log is not whole, or when the new store does not hold the same events and lines. Prints counts only.
import fs from "node:fs";
import path from "node:path";
import { openStore } from "../bus/src/store.js";
import { rebuildStore } from "../bus/src/dailylog.js";
import { compareLog, countsLine } from "../bus/src/logcheck.js";
const dir = path.join(process.argv[2] ?? "", "bus"), old = path.join(dir, "bus.sqlite"), fresh = path.join(dir, "bus.sqlite.new"), stop = (w) => { console.error("STOP: " + w + ". Nothing was changed."); process.exit(1); };
if (!process.argv[2] || !fs.existsSync(old)) stop("there is no store in this folder"); if (fs.existsSync(fresh)) stop("a new store is there already");
const a = openStore(old), before = compareLog(a, path.join(dir, "log")); console.log("before: " + countsLine(before));
const b = openStore(fresh), r = rebuildStore(path.join(dir, "log"), b), give = (w) => { a.close(); b.close(); for (const x of ["", "-wal", "-shm"]) fs.rmSync(fresh + x, { force: true }); stop(w); };
if (r.damaged || r.lost) give("the log is not whole"); if (before.only_in_database || before.only_in_log || before.order || before.lines || before.states) give("the store and the log do not hold the same events and lines");
for (const t of ["inbound", "calls", "missing"]) { const rows = a.db.prepare(`select * from ${t}`).all(); b.tx(() => { for (const x of rows) b.db.prepare(`insert or ignore into ${t} (${Object.keys(x).join(",")}) values (${Object.keys(x).map(() => "?").join(",")})`).run(...Object.values(x)); }); }
const after = compareLog(b, path.join(dir, "log")); if (!after.ok) give("the new store is not the same as the log"); for (const s of [a, b]) { s.db.exec("pragma wal_checkpoint(truncate)"); s.close(); }
const kept = `${old}.before-${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}`; fs.renameSync(old, kept); for (const x of ["-wal", "-shm"]) fs.rmSync(old + x, { force: true }); fs.renameSync(fresh, old); fs.chmodSync(old, 0o600); for (const x of ["-wal", "-shm"]) fs.rmSync(fresh + x, { force: true });
console.log("after:  " + countsLine(after)); console.log("the old store stays as " + path.basename(kept));
