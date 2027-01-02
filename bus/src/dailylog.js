// The readable log, and since handover 61 the MAIN record: every event, state change, planned and written line and notice is ONE plain line in an append-only
// Markdown file per day (AST), written by code. After " :: " each line holds the same facts as JSON, so the store can be rebuilt from these files alone.
// How it stays true: the store writes the lines of one save here and flushes them to disk BEFORE its own commit. "log": [number, place, size of the save] shows which
// lines belong together and whether one is missing; "sum" shows a changed line. A save cut off by a crash is either complete here (the store takes it over) or gets a
// "void" line (it was never confirmed). Nothing that was confirmed is ever changed or removed. Lines from before handover 61 have no number and no sum and still count.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { logDay } from "./when.js";

const AST = 4 * 3600 * 1000;
const dayOf = (t) => new Date(t - AST).toISOString().slice(0, 10);
const timeOf = (t) => new Date(t - AST).toISOString().slice(11, 19);
const oneLine = (s) => String(s ?? "").replace(/\s+/g, " ").replace(/::/g, ":").slice(0, 80);
const sha = (s) => createHash("sha256").update(s).digest("hex").slice(0, 12);
const FILE = /^\d{4}-\d{2}-\d{2}\.md$/, SUM = /,"sum":"([0-9a-f]{12})"\}$/;
const KINDS = new Set(["event", "state", "status", "fields", "deadline", "line", "written", "notice", "void"]);

// Its text is always the same few words: never a path, a value or a part of a message.
export class LogError extends Error { constructor(what = "the log could not be written") { super(what); this.name = "LogError"; this.code = "ELOG"; } }

// ---- the entries: { kind, words, obj }
export const entry = {
  event: (r) => ({ kind: "event", words: `${r.id} ${r.type}${r.status ? " " + r.status : ""}${r.item ? ` "${oneLine(r.item)}"` : ""}${logDay(r)} from ${r.from_agent}${r.to_agent ? " to " + r.to_agent : ""}`, obj: r }),
  state: (id, o) => ({ kind: "state", words: `${id} ${o.state}`, obj: { id, ...o } }),
  status: (id, status) => ({ kind: "status", words: `${id} ${status}`, obj: { id, status } }),
  fields: (id, fields, to_agent) => ({ kind: "fields", words: `${id}`, obj: { id, fields, to_agent } }),
  deadline: (id, deadline) => ({ kind: "deadline", words: `${id}`, obj: { id, deadline } }),
  line: (w) => ({ kind: "line", words: `${w.event_id}${w.tag} ${w.agent}/${w.file}`, obj: w }),
  written: (w) => ({ kind: "written", words: `${w.event_id}${w.tag}`, obj: w }),
  notice: (event_id, text, ts) => ({ kind: "notice", words: `${event_id}`, obj: { event_id, text, ts } }),
  void: (from, to) => ({ kind: "void", words: `${from} to ${to}: a save that was cut off and never confirmed`, obj: { from, to } }),
};
const textOf = (e, t, log) => { const body = `- ${timeOf(t)} ${e.kind} ${e.words} :: ${JSON.stringify({ ...e.obj, log }).replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029")}`; return `${body.slice(0, -1)},"sum":"${sha(body)}"}`; };
function parse(l) {   // one line -> { kind, t, obj, log } or null when it cannot be read or was changed
  const m = /^- (\d\d:\d\d:\d\d) ([a-z]+) .*? :: (\{.*\})$/.exec(l);
  if (!m || !KINDS.has(m[2])) return null;
  const s = SUM.exec(l); if (s && sha(l.slice(0, s.index) + "}") !== s[1]) return null;
  try { const { log, sum, ...obj } = JSON.parse(m[3]); return (log || sum) && !(s && Array.isArray(log)) ? null : { kind: m[2], t: m[1], obj, log: log ?? null }; } catch { return null; }
}

// ---- writing. Called by the store only, inside its write lock, so one save at a time.
export function flushFile(fd, text) {   // append, flush to disk, read back
  const buf = Buffer.from(text), at = fs.fstatSync(fd).size;
  for (let n = 0; n < buf.length;) n += fs.writeSync(fd, buf, n, buf.length - n);
  fs.fsyncSync(fd);
  const back = Buffer.alloc(buf.length); let got = 0; while (got < buf.length) { const n = fs.readSync(fd, back, got, buf.length - got, at + got); if (!n) break; got += n; }
  if (got !== buf.length || !back.equals(buf)) throw new Error("read-back failed");
}
export const syncDir = (dir) => { const d = fs.openSync(dir, "r"); try { fs.fsyncSync(d); } finally { fs.closeSync(d); } };
// Appends text to a file as whole lines. A write that fails half-way is taken back by the same call (nobody has read or confirmed it), so a full disk leaves no half line.
export function appendDurable(file, text, header = "") {
  const isNew = !fs.existsSync(file), fd = fs.openSync(file, "a+"); let size = null;
  try {
    size = fs.fstatSync(fd).size; let lead = "";
    if (size === 0) lead = header; else { const b = Buffer.alloc(1); fs.readSync(fd, b, 0, 1, size - 1); if (b[0] !== 10) lead = "\n"; }   // a half line keeps its own line
    flushFile(fd, lead + text); if (isNew) syncDir(path.dirname(file));
    return { before: size, after: fs.fstatSync(fd).size };
  } catch (e) { try { if (size !== null) { fs.ftruncateSync(fd, size); fs.fsyncSync(fd); } } catch { /* what is left is found at the next start */ } throw e; }
  finally { fs.closeSync(fd); }
}
export function createDailyLog(dir, now = () => Date.now()) {
  const files = () => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((x) => FILE.test(x)).sort() : null);
  return {
    dir,
    end() { const f = files(), last = f?.at(-1); return f ? { file: last ?? null, size: last ? fs.statSync(path.join(dir, last)).size : 0 } : null; },   // null: the folder is not there
    // pos: { n, file, size } of the store. Returns the new pos and a function that takes this write back (used when the store cannot commit).
    append(list, pos) {
      try {
        if (!fs.existsSync(dir)) { if (pos.file) throw new Error("gone"); fs.mkdirSync(dir, { recursive: true }); }
        const t = now(), today = dayOf(t) + ".md", name = pos.file && pos.file > today ? pos.file : today, file = path.join(dir, name);   // never back to an older day
        const text = list.map((e, i) => textOf(e, t, [pos.n + 1 + i, i, list.length]) + "\n").join("");
        const { before, after } = appendDurable(file, text, `# Bus log ${name.slice(0, 10)} (written by code, append only; the main record: the bus store can be rebuilt from these files)\n`);
        return { pos: { n: pos.n + list.length, file: name, size: after }, undo: () => { fs.truncateSync(file, before); const fd = fs.openSync(file, "r"); try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); } } };
      } catch { throw new LogError(); }
    },
  };
}

// ---- reading
// Everything in the log, in the order it was written: { entries: the ones that count, damaged: [{ file, line, hash }], lost: numbers that are nowhere, unfinished, voided, n }.
export function scanLog(dir, { from = null } = {}) {
  const all = [], damaged = [], seen = new Set(), voids = []; let cut = false;
  for (const f of fs.existsSync(dir) ? fs.readdirSync(dir).filter((x) => FILE.test(x) && (!from || x >= from)).sort() : []) {
    const ls = fs.readFileSync(path.join(dir, f), "utf8").split("\n");
    ls.forEach((l, i) => {
      if (!l.trim() || (l.startsWith("#") && i === 0)) return;
      const e = parse(l); cut = false;
      if (!e || (e.log && seen.has(e.log[0]))) { damaged.push({ file: f, line: i + 1, hash: sha(f + "\n" + l) }); cut = i === ls.length - 1; return; }
      if (e.log) seen.add(e.log[0]);
      if (e.kind === "void") voids.push([e.obj.from, e.obj.to]);
      all.push({ ...e, file: f, line: i + 1 });
    });
  }
  const gone = (n) => voids.some(([a, b]) => n >= a && n <= b), numbered = all.filter((e) => e.log && e.kind !== "void" && !gone(e.log[0]));
  // the last save, when it was cut off: its last line is missing and nothing came after it (a half line at the very end is that missing line)
  const last = all.at(-1), open = last?.log && last.kind !== "void" && !gone(last.log[0]) && last.log[1] < last.log[2] - 1 && (cut || !damaged.some((d) => d.file > last.file || (d.file === last.file && d.line > last.line))) ? last.log[0] - last.log[1] : null;
  const isOpen = (e) => open !== null && e.log && e.log[0] >= open, n = [...seen, ...voids.map((v) => v[1])].reduce((a, b) => Math.max(a, b), 0);
  let lost = 0; if (n) { const first = [...seen, ...voids.map((v) => v[0])].reduce((a, b) => Math.min(a, b), n); for (let k = from ? first : 1; k <= n; k++) if (!seen.has(k) && !gone(k)) lost += 1; }
  lost = Math.max(0, lost - damaged.length);   // a line that cannot be read is where its number is missing: counted once
  return { entries: all.filter((e) => e.kind !== "void" && !(e.log && gone(e.log[0])) && !isOpen(e)), damaged, lost, unfinished: all.filter(isOpen).length, cut: open === null ? null : [open, open + last.log[2] - 1], voided: all.filter((e) => e.log && gone(e.log[0])).length, n };
}
// All entries of the log in the order they were written: [{ kind, t, obj }]; .damaged is the number of lines that could not be read.
export function readLog(dir) { const s = scanLog(dir); return Object.assign(s.entries.map(({ kind, t, obj }) => ({ kind, t, obj })), { damaged: s.damaged.length, lost: s.lost }); }

// Puts entries into a store without logging them again. Used for a rebuild, for the check, and to take over a save that reached the log but not the store.
export function applyEntries(store, entries) {
  const r = { events: 0, states: 0, lines: 0, written: 0, notices: 0 };
  for (const { kind, obj } of entries) {
    if (kind === "event") { store.restoreEvent(obj); r.events++; }
    else if (kind === "state") { store.restoreState(obj); r.states++; }
    else if (kind === "status") { store.restoreStatus(obj); r.states++; }
    else if (kind === "fields") store.restoreFields(obj);
    else if (kind === "deadline") store.restoreDeadline(obj);
    else if (kind === "line") { store.addWrite(obj.event_id, obj.tag, obj.agent, obj.file, obj.line, { quiet: true }); r.lines++; }
    else if (kind === "written") { store.markWrite(obj.event_id, obj.tag, { quiet: true, snap: obj }); r.written++; }
    else if (kind === "notice") { store.restoreNotice(obj); r.notices++; }
  }
  return r;
}
// Rebuilds an EMPTY store from the log: events (with their numbers), history, planned and written lines, notices. Returns counts, the unreadable lines among them.
export function rebuildStore(dir, store) {
  const s = scanLog(dir); let r;
  store.tx(() => { r = applyEntries(store, s.entries); store.setLogPosition(createDailyLog(dir).end(), s.n); });
  return { ...r, damaged: s.damaged.length, lost: s.lost, unfinished: s.unfinished, days: fs.existsSync(dir) ? fs.readdirSync(dir).filter((x) => FILE.test(x)).length : 0 };
}
