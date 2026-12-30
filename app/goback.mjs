// goback.mjs : the way back (handover 62, part D). Adds what the new system recorded since the switch to a COPY of the old folder, in the form the old agents read.
//   node app/goback.mjs --home <home of the new system> --since <time of the switch, YYYY-MM-DD HH:MM, Santo Domingo time> --to <copy of the old folder> [--dry-run] [--really]
// Every new line goes below the old ones, once; nothing in an old file is changed or taken away; a second run adds nothing, also after a stop in the middle.
// What has no place in an old file goes to <to>/from-the-new-system.md. The real old folder is refused unless --really is given (only with the CEO's yes).
// It never writes to the new system, and prints counts only.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { appendDurable } from "../bus/src/dailylog.js";

const AGENTS = ["coo", "cos", "cho", "cfo", "clo"], EXTRA = "from-the-new-system.md", LEDGER = "goback-done.jsonl";
class Stop extends Error {}
const LIVE = () => process.env.LIFEOS_OLD_LIVE || path.join(os.homedir(), "loop1");
const stamp = (ts) => new Date(ts - 4 * 3600000).toISOString().slice(0, 16).replace("T", " ");
const one = (v) => JSON.stringify(v).replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
export function sinceOf(s) {
  const m = /^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2})(?::\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?$/.exec(String(s ?? "").trim()), t = m ? Date.parse(/Z$|[+-]\d{2}:\d{2}$/.test(s.trim().slice(10)) ? s.trim().replace(" ", "T") : `${m[1]}T${s.trim().slice(11) || "00:00"}-04:00`) : NaN;
  if (!Number.isFinite(t)) throw new Stop("--since must look like 2027-01-31 08:00"); return t;
}
function guard(to, home, really) {
  if (!fs.existsSync(to) || !AGENTS.some((a) => fs.existsSync(path.join(to, a, "state")))) throw new Stop("--to is not a copy of the old folder (<agent>/state is missing)");
  const inside = (a, b) => a === b || a.startsWith(b + path.sep), real = fs.realpathSync(to), h = fs.realpathSync(home); if (inside(real, h) || inside(h, real)) throw new Stop("--to and the new system must be two separate folders");
  let live = null; try { live = fs.realpathSync(LIVE()); } catch { /* there is none here */ }
  const nodes = (d) => new Set(AGENTS.flatMap((a) => [path.join(d, a), path.join(d, a, "state")]).filter((p) => fs.existsSync(p)).map((p) => { const s = fs.statSync(p); return `${s.dev}:${s.ino}`; }));   // also when a link leads there
  const links = AGENTS.some((a) => [path.join(real, a), path.join(real, a, "state")].some((p) => fs.existsSync(p) && live && inside(fs.realpathSync(p), live))), mine = nodes(real), theirs = live ? nodes(path.join(live, "workspaces")) : new Set();
  if (!really && live && (inside(real, live) || inside(live, real) || links || [...mine].some((x) => theirs.has(x)))) throw new Stop("this is the real old folder. I work only on a copy (--really is needed for the real one, with the CEO's yes)");
}
export function goBack({ home, since, to, dry = false, really = false }) {
  const from = typeof since === "number" ? since : sinceOf(since), src = path.join(home, "bus", "bus.sqlite"); if (!fs.existsSync(src)) throw new Stop("there is no store in the new home"); guard(to, home, really);
  // the store is read from one moment, and is never written
  const db = new DatabaseSync(src, { readOnly: true }); db.exec("pragma busy_timeout = 15000; begin"); let events, writes, before;
  try { events = db.prepare("select * from events where ts >= ? and type not like 'imported.%' order by seq").all(from).map((e) => ({ ...e, fields: JSON.parse(e.fields_json), result: e.result_json ? JSON.parse(e.result_json) : null })); writes = db.prepare("select w.* from writes w join events e on e.id = w.event_id where e.ts >= ? order by e.seq, w.rowid").all(from); before = new Map(db.prepare("select * from events where type like 'imported.%' or ts < ?").all(from).map((e) => [e.id, { type: e.type, fields: JSON.parse(e.fields_json) }])); } finally { db.close(); }
  const r = { events: events.length, lines: 0, added: 0, already_there: 0, per_file: {}, no_place: 0, not_finished: 0, kinds: {}, cannot: {} }, of = new Map(); for (const w of writes) of.set(w.event_id, [...(of.get(w.event_id) ?? []), w]);
  const todo = [], extra = (key, text) => { r.no_place += 1; todo.push({ key, file: EXTRA, line: text }); }, cannot = (k) => { r.cannot[k] = (r.cannot[k] ?? 0) + 1; }, paid = new Set(events.filter((e) => e.type === "purchase.recorded").map((e) => e.id));
  for (const e of events) {
    r.kinds[e.type] = (r.kinds[e.type] ?? 0) + 1; const ws = of.get(e.id) ?? [];
    if (e.state !== "done" && !ws.length) { if (e.state === "accepted" || e.state === "delivered") r.not_finished += 1; extra(e.id + "#", `${stamp(e.ts)} | ${e.type} | ${e.state} | ${one({ item: e.item, status: e.status, ...e.fields, _sess: undefined, columns: undefined })} | event: ${e.id}`); continue; }
    if (e.state !== "done") r.not_finished += 1;   // its lines are planned: they are the record, also when the program was stopped before it wrote them
    for (const w of ws) { const beside = w.file === "topics.md" && !fs.existsSync(path.join(to, w.agent, "state", "topics.md")) && fs.existsSync(path.join(to, w.agent, "topics.md")); todo.push({ key: `${e.id}#${w.tag}`, file: beside ? `${w.agent}/topics.md` : `${w.agent}/state/${w.file}`, line: w.line }); }
    if (!ws.length) extra(e.id + "#", `${stamp(e.ts)} | ${e.type} | ${one({ item: e.item, status: e.status, ...e.fields, _sess: undefined, ...(e.result ? { result: e.result } : {}) })} | event: ${e.id}`);
    else if (e.type === "topic.created" && e.fields.def) extra(e.id + "#def", `${stamp(e.ts)} | the fields of the topic ${one({ topic: e.fields.name, owner: e.fields.owner, fields: e.fields.def.fields })} | event: ${e.id}`);
    // what the old system cannot do with it
    if (e.type === "purchase.recorded") { cannot("purchases the old store does not know: the old agents read them in the files, but the old bus does not count them and cannot correct or return them"); const t = e.follows && !paid.has(e.follows) ? before.get(e.follows) : null; if (["corrected", "refunded"].includes(e.status)) { cannot("corrections and returns: the old store keeps its own first amount"); if (t && !t.fields.old_id && t.type.startsWith("imported.")) cannot("lines that follow an old purchase without an event ID: they name an ID of the new system"); } }
    if (e.type === "owner.changed") cannot("moves to another owner: the old bus still has the first owner"); if (e.type === "budget.set") cannot("budgets: the old bus finds them only in the file"); if (e.type === "calendar.requested") cannot("calendar lines: the calendar job of the old system will bring them to its calendar at its next run");
    if (e.type === "record.takenback") cannot("records taken back or put back: the old system reads the new line, but still counts the old one");
    if (e.type === "topic.field_added") cannot("a field added to a topic: the old agents know only the columns of the index");
  }
  // the ledger says what was already added, so a line that stands twice for real is added twice, and a run that was stopped goes on where it was
  const L = path.join(to, LEDGER), done = new Map(); if (fs.existsSync(L)) for (const l of fs.readFileSync(L, "utf8").split("\n")) { try { const x = JSON.parse(l); done.set(x.key, x); } catch { /* the end of a stopped write */ } }
  const lines = (f) => { const p = path.join(to, f); return fs.existsSync(p) ? fs.readFileSync(p, "utf8").split("\n") : []; }, count = (f, line) => lines(f).filter((x) => x === line).length, head = new Map();
  for (const f of new Set(todo.map((x) => x.file))) { const p = path.join(to, f); head.set(f, fs.existsSync(p) ? { size: fs.statSync(p).size, sum: createHash("sha256").update(fs.readFileSync(p)).digest("hex") } : { size: 0, sum: null }); }
  for (const x of todo) {
    r.lines += 1; const had = done.get(x.key), n = count(x.file, x.line);
    if (had?.ok || (had && n > had.had) || (!had && n > 0 && /bus-\d{14}-\d{4,}/.test(x.line))) { r.already_there += 1; if (!had?.ok && !dry) appendDurable(L, JSON.stringify({ key: x.key, ok: true }) + "\n"); continue; }   // a line with our event ID is ours
    r.added += 1; r.per_file[x.file] = (r.per_file[x.file] ?? 0) + 1; if (dry) continue; const p = path.join(to, x.file); fs.mkdirSync(path.dirname(p), { recursive: true });
    if (!had) appendDurable(L, JSON.stringify({ key: x.key, had: n }) + "\n");
    else if (fs.existsSync(p)) { const b = fs.readFileSync(p), at = b.lastIndexOf(10) + 1, piece = b.subarray(at), full = Buffer.from(x.line); if (piece.length && piece.length < full.length && full.subarray(0, piece.length).equals(piece)) { fs.truncateSync(p, at); } }   // our own half line of a stopped run
    appendDurable(p, x.line + "\n", x.file === EXTRA ? "# What the new system recorded and the old files have no place for (one line each)\n" : ""); if (count(x.file, x.line) !== n + 1) throw new Stop("a line could not be read back"); appendDurable(L, JSON.stringify({ key: x.key, ok: true }) + "\n");
  }
  // nothing that stood there was changed
  r.old_lines_unchanged = [...head].every(([f, h]) => { if (!h.size) return true; const fd = fs.openSync(path.join(to, f), "r"), b = Buffer.alloc(h.size); try { fs.readSync(fd, b, 0, h.size, 0); } finally { fs.closeSync(fd); } return createHash("sha256").update(b).digest("hex") === h.sum; }); if (dry) r.dry_run = true; return r;
}
export function readable(r) {
  const o = [r.dry_run ? "DRY RUN: nothing was written" : "GOING BACK", `records since the switch: ${r.events}; lines ${r.lines}: added ${r.added}, already there ${r.already_there}`, `of these without a place in the old files (in ${EXTRA}): ${r.no_place}`]; if (r.not_finished) o.push(`not finished in the new system: ${r.not_finished}`);
  if (Object.keys(r.per_file).length) o.push("added per file:", ...Object.entries(r.per_file).map(([k, v]) => `  ${String(v).padStart(5)}  ${k}`)); if (Object.keys(r.cannot).length) o.push("what the old system cannot do with them:", ...Object.entries(r.cannot).map(([k, v]) => `  ${String(v).padStart(5)}  ${k}`));
  o.push(`the old lines are unchanged: ${r.old_lines_unchanged ? "yes" : "NO"}`); return o.join("\n");
}
if (process.argv[1] && fileURLToPath(import.meta.url) === fs.realpathSync(process.argv[1])) {
  const arg = (n) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : null; }, home = arg("home"), since = arg("since"), to = arg("to");
  if (!home || !since || !to) { console.error("usage: node app/goback.mjs --home <home> --since <YYYY-MM-DD HH:MM> --to <copy of the old folder> [--dry-run] [--json] [--really]"); process.exit(2); }
  try { const r = goBack({ home, since, to, dry: process.argv.includes("--dry-run"), really: process.argv.includes("--really") }); console.log(process.argv.includes("--json") ? JSON.stringify(r, null, 1) : readable(r)); if (!r.old_lines_unchanged) process.exitCode = 1; }
  catch (e) { console.error("STOPPED: " + (e instanceof Stop ? e.message : "error " + (e?.code ?? e?.name ?? ""))); process.exit(1); }
}
