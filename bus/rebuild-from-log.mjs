// rebuild-from-log.mjs <log folder> <new store file> : rebuilds a bus store from the readable daily log (handover 57, B13) and prints the counts (never a record).
// It ends with an error (exit code 1) when a line of the log could not be read or is missing: the new store then lacks that line, and the count says how many.
// Used by the restore test (scripts/ops/restore-bus-check.sh) and by the hard case "rebuild from the readable log". Writes only the new store file.
import path from "node:path";
import fs from "node:fs";
import { openStore } from "./src/store.js";
import { rebuildStore } from "./src/dailylog.js";
const [dir, out] = process.argv.slice(2);
if (!dir || !out) { console.error("usage: node rebuild-from-log.mjs <log folder> <new store file>"); process.exit(2); }
if (fs.existsSync(out)) { console.error("the store file exists already: give a new file name"); process.exit(2); }
const store = openStore(path.resolve(out), {});
const r = rebuildStore(dir, store);
const q = (sql) => store.db.prepare(sql).get();
console.log(JSON.stringify({ events: q("select count(*) n from events").n, failed: q("select count(*) n from events where state='failed'").n, writes: q("select count(*) n from writes").n, notices: q("select count(*) n from notices").n, days: r.days, unreadable_lines: r.damaged, lost_lines: r.lost, cut_off_lines: r.unfinished }));
store.close();
if (r.damaged || r.lost) { console.error(`the log is not whole: ${r.damaged} lines could not be read, ${r.lost} are missing`); process.exit(1); }
