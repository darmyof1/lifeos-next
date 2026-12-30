// rehearsal-copy.mjs <live folder> <new folder> <file for the checksums> : the copy for the rehearsal (handover 67). The live folder is only read.
// State files, topic lists and the bus store (with SQLite's own backup, opened read only). Checksums before and after; when something changed in between: again, three times at most.
// Prints counts only.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { DatabaseSync, backup } from "node:sqlite";
const [live, to, sumsFile] = process.argv.slice(2), AGENTS = ["coo", "cos", "cho", "cfo", "clo"], stop = (w) => { console.error("STOP: " + w); process.exit(1); };
if (!sumsFile) stop("usage: node rehearsal-copy.mjs <live folder> <new folder> <checksums>");
const quiet = () => { const d = new Date((process.env.REHEARSAL_NOW ? Date.parse(process.env.REHEARSAL_NOW) : Date.now()) - 4 * 3600000).toISOString().slice(11, 16); return (d >= "03:55" && d <= "04:10") || (d >= "05:20" && d <= "05:45"); };
const sha = (b) => createHash("sha256").update(b).digest("hex");
let links = 0;
function files() {
  const out = []; links = 0;
  const walk = (dir, rel) => { for (const d of fs.readdirSync(dir, { withFileTypes: true })) { if (d.isSymbolicLink()) links += 1; else if (d.isDirectory()) walk(path.join(dir, d.name), `${rel}/${d.name}`); else if (d.isFile()) out.push([path.join(dir, d.name), `${rel}/${d.name}`]); } };
  for (const a of AGENTS) { const w = path.join(live, "workspaces", a); if (fs.existsSync(path.join(w, "state"))) walk(path.join(w, "state"), `${a}/state`); const t = path.join(w, "topics.md"); if (fs.existsSync(t) && fs.lstatSync(t).isFile()) out.push([t, `${a}/topics.md`]); }
  return out.sort((x, y) => (x[1] < y[1] ? -1 : 1));
}
const sums = () => Object.fromEntries(files().map(([p, r]) => [r, sha(fs.readFileSync(p))]));
function digest(file) {   // everything that a table holds, in order
  const db = new DatabaseSync(file, { readOnly: true }), h = createHash("sha256"); try { db.exec("pragma busy_timeout = 15000; begin"); const names = db.prepare("select name from sqlite_master where type = 'table' and name not like 'sqlite_%' order by name").all().map((x) => x.name);
    for (const n of names) for (const r of db.prepare(`select * from "${n}"`).iterate()) h.update(n + JSON.stringify(r)); db.exec("commit"); return h.digest("hex"); } finally { db.close(); }
}
const store = path.join(live, "bus", "bus.sqlite"); if (!files().length) stop("there are no state files in the live folder"); if (!fs.existsSync(store)) stop("the bus store is not there");
for (let i = 1; i <= 3; i++) {
  if (quiet()) stop("not between 03:55 and 04:10 and not between 05:20 and 05:45. Try again later");
  fs.rmSync(to, { recursive: true, force: true }); fs.mkdirSync(path.join(to, "bus"), { recursive: true, mode: 0o700 });
  const before = sums(), b0 = digest(store), copied = {};
  for (const [p, r] of files()) { const t = path.join(to, r); fs.mkdirSync(path.dirname(t), { recursive: true, mode: 0o700 }); const b = fs.readFileSync(p); fs.writeFileSync(t, b, { mode: 0o600 }); copied[r] = sha(fs.readFileSync(t)); }
  const db = new DatabaseSync(store, { readOnly: true }), copy = path.join(to, "bus", "bus.sqlite"); try { await backup(db, copy); } finally { db.close(); }
  { const c = new DatabaseSync(copy); const ok = c.prepare("pragma integrity_check").get().integrity_check === "ok"; c.exec("pragma journal_mode = delete"); c.close(); fs.chmodSync(copy, 0o600); if (!ok) stop("the copy of the store is damaged"); }
  if (process.env.REHEARSAL_TEST_HOOK) (await import(process.env.REHEARSAL_TEST_HOOK)).default(i, live);   // tests: somebody writes just now
  const after = sums(), b1 = digest(store), b2 = digest(copy), same = JSON.stringify(before) === JSON.stringify(after) && JSON.stringify(before) === JSON.stringify(copied) && b0 === b1 && b0 === b2;
  if (same) { fs.writeFileSync(sumsFile, JSON.stringify({ files: copied, store: sha(fs.readFileSync(copy)) }), { mode: 0o600 }); console.log(`copied: ${Object.keys(copied).length} files and the store; try ${i}; links not followed: ${links}`); console.log("checksums before, after and of the copy are the same: yes"); process.exit(0); }
  console.log(`try ${i}: something changed in between`);
}
fs.rmSync(to, { recursive: true, force: true }); stop("the live files changed during all three tries. Nothing is kept. Try again later");
