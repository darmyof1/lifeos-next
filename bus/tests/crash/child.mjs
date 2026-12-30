// child.mjs <folder> <case> <step> <part> : does ONE save and kills itself with SIGKILL at a step. Steps are every write, flush, open, rename and truncate of a file and every
// database statement and commit, from opening the store to the end of the save. part: before | half (only a write: half of its bytes) | after. Step 0: no kill; prints the number of steps and kinds.
import fs from "node:fs";
import { DatabaseSync, StatementSync } from "node:sqlite";
import { open, SAVES } from "./cases.mjs";
const [dir, name, step, part] = process.argv.slice(2), at = Number(step), kinds = [];
const die = () => { process.kill(process.pid, "SIGKILL"); for (;;) { /* never reached */ } };
let n = 0;
const wrap = (o, k, label = () => k) => { const real = o[k]; o[k] = function (...a) {
  const me = ++n; kinds.push(label(a)); if (me === at && part === "before") die();
  if (me === at && part === "half") { if (k === "writeSync") { const b = Buffer.isBuffer(a[1]) ? a[1] : Buffer.from(a[1]); real.call(this, a[0], b, 0, Math.max(1, b.length >> 1)); } die(); }
  const r = real.apply(this, a); if (me === at && part === "after") die(); return r; }; };
for (const k of ["writeSync", "fsyncSync", "openSync", "renameSync", "ftruncateSync", "truncateSync", "mkdirSync"]) wrap(fs, k);
wrap(DatabaseSync.prototype, "exec", (a) => (/^(begin|commit|rollback)/.exec(a[0])?.[0] ?? "exec")); wrap(StatementSync.prototype, "run");
const { bus, store } = open(dir);
await bus.recover();
const r = await bus.publish("coo", SAVES[name].params(store), { sessionKey: "agent:coo:explicit:x", ...(SAVES[name].ctx?.(store) ?? {}) });
fs.writeSync(1, (r.say?.saved ? "SAVED" : "NOT " + JSON.stringify(r)) + "\n");
if (!at) fs.writeSync(1, JSON.stringify({ steps: n - 1, kinds }) + "\n");
