// compare-log.mjs <log folder> <store file> : builds a store from the log alone (in a temporary folder) and compares it with a copy of the store, table by table. Counts only.
// Exit code 0: the same. Not compared: inbound, calls, missing and meta (the newest message ID, tool statistics, what was alerted: no records).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { openStore } from "./src/store.js";
import { rebuildStore } from "./src/dailylog.js";
const [dir, file] = process.argv.slice(2); if (!dir || !file || !fs.existsSync(file)) { console.error("usage: node compare-log.mjs <log folder> <store file>"); process.exit(2); }
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "compare-log-")); let bad = 0;
try {
  for (const x of ["", "-wal"]) if (fs.existsSync(file + x)) fs.copyFileSync(file + x, path.join(tmp, "s.sqlite" + x));
  const a = openStore(path.join(tmp, "s.sqlite")), b = openStore(path.join(tmp, "l.sqlite")), r = rebuildStore(dir, b), ok = a.db.prepare("pragma integrity_check").get().integrity_check === "ok";
  console.log(`store file: ${ok ? "ok" : "DAMAGED"}`); if (!ok) bad += 1;
  for (const [t, order] of [["events", "seq"], ["history", "hid"], ["writes", "event_id, tag"], ["notices", "nid"], ["filestate", "agent, file"]]) {
    const q = `select * from ${t} order by ${order}`, A = a.db.prepare(q).all().map((x) => JSON.stringify(t === "notices" ? { ...x, shown: 0 } : x)), B = b.db.prepare(q).all().map((x) => JSON.stringify(t === "notices" ? { ...x, shown: 0 } : x)), sb = new Set(B), sa = new Set(A), d = A.filter((x) => !sb.has(x)).length, e = B.filter((x) => !sa.has(x)).length;
    console.log(`${t}: ${A.length} in the store, ${B.length} from the log, ${d + e ? `${d} only in the store, ${e} only from the log` : "the same"}`); if (d || e || A.length !== B.length) bad += 1;
  }
  console.log(`log: ${r.days} days, ${r.damaged} unreadable lines, ${r.lost} lost lines, ${r.unfinished} of a save that was cut off`); if (r.damaged || r.lost) bad += 1;
  a.close(); b.close();
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
process.exit(bad ? 1 : 0);
