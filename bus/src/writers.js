// Writers: code appends the lines. Append only; read back before reporting done; a crash between two lines is completed
// by recover() without a duplicate (each line carries its event ID, and a line is appended only when that marker is absent).
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { OWNER_FILE, RECORD_FILE } from "./config.js";
import { appendDurable } from "./dailylog.js";
import { dayOf, isVague } from "./when.js";

const day = (ts) => new Date(ts - 4 * 3600 * 1000).toISOString().slice(0, 10); // AST, same as the agents' dates
const marker = (id, tag = "") => `event: ${id}${tag}`;

// A topic file has its own columns (the owner's index lists them). The purchase line is built column by column from those names;
// a column the bus knows nothing about holds a dash. Used only when the owner's topic fits (see columnsFit).
const COL = { date: /^date( added)?$/, item: /^(item|what|item name)$/, amount: /^amount$/, status: /^status$/, note: /^(note|notes)$/, run: /^run id$/, event: /^event id$/ };
// Column names are split at commas that are NOT inside brackets: "measurement details (weight, height, ...)" is one column.
export const splitColumns = (s) => { const out = []; let depth = 0, cur = ""; for (const ch of String(s ?? "")) { if (ch === "(") depth++; if (ch === ")") depth = Math.max(0, depth - 1); if (ch === "," && depth === 0) { out.push(cur.trim()); cur = ""; } else cur += ch; } out.push(cur.trim()); return out.filter(Boolean); };
export const parseColumns = (s) => splitColumns(s).map((x) => x.toLowerCase());
export const columnsKnown = (s) => { const c = splitColumns(s); return c.length >= 3 && !/not read/i.test(String(s)) && c.some((x) => COL.event.test(x.toLowerCase())); };
const colKey = (c) => c.toLowerCase().replace(/\([^)]*\)/g, "").replace(/\s+/g, " ").trim();
// A value key names a column when it is the whole name, the name without its bracket, or its first words ("date" for "date of procedure").
// 59: capitals, spaces, hyphens and underscores do not count.
export const squash = (s) => String(s).toLowerCase().replace(/[\s_-]+/g, "");
export const matchColumn = (cols, key) => {
  const k = String(key).toLowerCase().replace(/[\s_-]+/g, " ").trim(), exact = cols.findIndex((c) => squash(c) === squash(k) || squash(colKey(c)) === squash(k));
  return exact >= 0 ? exact : cols.findIndex((c) => colKey(c).replace(/[_-]+/g, " ").startsWith(k + " "));
};
// B8: the row of a topic file built from values by column name: run ID and event ID by code, today's date unless the CEO gave one, a dash where nothing was said.
const csvCell = (v) => '"' + String(v).replace(/[\r\n]+/g, " ").replace(/"/g, '""') + '"';
export const csvLine = (cells) => cells.map(csvCell).join(",");
export function parseCsvLine(line) {   // one CSV line (quoted or not) into cells
  const out = []; let cur = "", q = false;
  for (let i = 0; i < line.length; i++) { const ch = line[i];
    if (q) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
    else if (ch === '"') q = true; else if (ch === ",") { out.push(cur); cur = ""; } else cur += ch; }
  out.push(cur); return out.map((x) => x.trim());
}
export function recordRow(cols, ev, d, values, csv = false) {
  const cells = cols.map((c) => (COL.run.test(c.toLowerCase()) ? ev.request_id ?? "—" : COL.event.test(c.toLowerCase()) ? ev.id : /^date\b/.test(c.toLowerCase()) ? d : "—"));
  for (const [k, v] of Object.entries(values ?? {})) { const i = matchColumn(cols, k); if (i >= 0 && !COL.run.test(cols[i].toLowerCase()) && !COL.event.test(cols[i].toLowerCase())) cells[i] = String(v).replace(/\s*\|\s*/g, "/").replace(/\s+/g, " ").trim() || "—"; }
  return csv ? csvLine(cells) : cells.join(" | ");
}
// what a line names as the one before it: a purchase of the old system is named by its old event ID, the one that stands in the old lines
// a correction is written below the old line, on the day he made it; the day of the purchase stands in it when that is another one
const correctedDay = (ev) => (ev.status === "corrected" && ev.fields.day && ev.fields.day !== day(ev.ts) ? "day: " + ev.fields.day : "");
const refOf = (ev) => ev.fields.follows_old ?? ev.follows;
export const columnsFit = (cols, csv = false) => cols.some((c) => COL.item.test(c)) && cols.some((c) => COL.amount.test(c)) && (csv || cols.some((c) => COL.event.test(c)));
export function topicLine(cols, ev, d, csv = false) {
  const f = ev.fields, amount = `${f.amount}${f.currency && f.currency !== "DOP" ? " " + f.currency : ""}`;
  const delivery = cols.some((c) => /^(courier|shipper|tracking)$/.test(c));   // A6: in a file with delivery columns the status column means delivery: a dash there, the purchase status in the note
  const ref = refOf(ev), on = correctedDay(ev) ? "; " + correctedDay(ev) : "", note = (delivery ? ev.status + (ref ? "; follows " + ref : "") : ref ? "follows " + ref : "—") + on;
  const cells = cols.map((c) => (COL.date.test(c) ? d : COL.item.test(c) ? ev.item : COL.amount.test(c) ? amount : COL.status.test(c) ? (delivery ? "—" : ev.status) : COL.note.test(c) ? note : COL.run.test(c) ? ev.request_id : COL.event.test(c) ? ev.id : "—"));
  return csv ? csvLine(cells) : cells.join(" | ");
}

// One line per record: a line break inside a text would make the line impossible to find again.
export const buildLines = (ev, extra = null) => linesOf(ev, extra).map((l) => ({ ...l, line: l.line.replace(/\s*[\r\n]+\s*/g, " ") }));
function linesOf(ev, extra) {
  if (ev.type === "calendar.requested") return extra ?? [];
  const f = ev.fields, d = isVague(ev) ? `before ${day(ev.ts)} (${String(f.day_words).replace(/\s*\|\s*/g, "/")})` : ev.status !== "corrected" && ["purchase.recorded", "record.logged"].includes(ev.type) ? dayOf(ev) : day(ev.ts), m = marker(ev.id), run = `run: ${ev.request_id}`;
  if (ev.type === "purchase.recorded") {
    const owner = f.owner;
    const on = correctedDay(ev), follows = (ev.follows ? ` | follows: ${refOf(ev)}` : "") + (on ? " | " + on : "");
    return [
      { tag: "", agent: owner, file: f.file ?? OWNER_FILE[owner], line: f.file && f.columns ? topicLine(parseColumns(f.columns), ev, d, !!f.csv) : `${d} | ${ev.item} | ${ev.status} purchase | ${f.amount} ${f.currency}${follows} | ${run} | ${m}` },
      { tag: ".cfo", agent: "cfo", file: OWNER_FILE.cfo, line: `${d} | Purchase: ${ev.item} | ${ev.status} | ${f.currency} ${f.amount} | owner: ${owner.toUpperCase()}${follows ? " | paid update of planned event: " + refOf(ev) + (on ? " | " + on : "") : ""} | ${run} | ${m}` },
    ];
  }
  if (ev.type === "record.takenback") {   // one line below the old one in every file where the old one stands
    return f.where.map((w, i) => { const tag = i ? "." + i : "", ref = refOf(ev);
      if (w.file === "topics.md") return { tag, agent: w.agent, file: w.file, line: `# ${ev.status}: ${ev.item}; ${d}; follows: ${ref}; ${m}` };
      if (w.columns) { const cols = splitColumns(w.columns), first = cols.find((c) => !/^date\b|^run id$|^event id$/i.test(c)), note = cols.find((c) => /^notes?\b/i.test(c) && c !== first), has = cols.some((c) => COL.event.test(c.toLowerCase())), say = `${ev.status}; follows: ${ref}${has ? "" : "; " + ev.id}`; return { tag, agent: w.agent, file: w.file, line: recordRow(cols, ev, d, note ? { [first]: ev.item, [note]: say } : { [first]: `${ev.item} (${say})` }, !!w.csv) }; }
      return { tag, agent: w.agent, file: w.file, line: `${d} | ${ev.item} | ${ev.status} | follows: ${ref} | ${run} | ${m}` }; });
  }
  if (ev.type === "topic.created") {   // the index line (live style: "- name | state/file | columns | date") and the header row of the new file
    return [
      { tag: "", agent: f.owner, file: "topics.md", line: `- ${f.name} | state/${f.file} | ${f.columns} | ${d} (${ev.id})` },
      { tag: ".h", agent: f.owner, file: f.file, line: splitColumns(f.columns).join(" | ") },
    ];
  }
  if (ev.type === "owner.changed") {   // one line per owner; the CFO has no line: the total does not change
    const from = f.from_owner, to = f.to_owner, amt = `${f.amount} ${f.currency}`;
    return [
      { tag: "", agent: from, file: OWNER_FILE[from], line: `${d} | ${ev.item} | moved to ${to.toUpperCase()} | follows: ${refOf(ev)} | ${run} | ${m}` },
      { tag: ".new", agent: to, file: OWNER_FILE[to], line: `${d} | ${ev.item} | moved here from ${from.toUpperCase()} | ${amt} | follows: ${refOf(ev)} | ${run} | ${m}.new` },
    ];
  }
  if (ev.type === "setting.changed") return [{ tag: "", agent: "coo", file: "settings.md", line: `${d} | unit | ${ev.item} | ${f.unit} | ${run} | ${m}` }];
  if (ev.type === "budget.set") return [{ tag: "", agent: "cfo", file: OWNER_FILE.cfo, line: `${d} | ${ev.item} | budget set | ${f.currency} ${f.amount} per ${f.period ?? "week"} | reason: ${f.reason || "-"} | ${run} | ${m}` }];
  if (ev.type === "record.logged" && f.values && f.columns) return [{ tag: "", agent: f.owner, file: f.file, line: recordRow(splitColumns(f.columns), ev, d, f.values, !!f.csv) }];
  if (ev.type === "record.logged") return [{ tag: "", agent: f.owner, file: f.file ?? RECORD_FILE[f.owner], line: `${d} | ${ev.item} | ${f.note || "logged"}${f.amount ? " | " + f.amount + " " + (f.currency || "DOP") : ""} | ${run} | ${m}` }];
  return [];
}

export function createWriters({ store, root }) {
  const filePath = (agent, file) => path.join(root, agent, "state", file);
  // A line is present when an identical line exists in the file; every line carries its event ID, so this is exact.
  const countOf = (agent, file, line) => {
    const p = filePath(agent, file);
    if (!fs.existsSync(p)) return 0;
    return fs.readFileSync(p, "utf8").split("\n").filter((l) => l === line).length;
  };
  // A7: after every bus append the file's line count and the hash of those lines are stored. A later check re-hashes the same number of lines from the top:
  // agents may add lines below, but any change in the part the bus knew is reported (the old lines are never compared by content, only by hash).
  const fileLines = (txt) => { const a = txt.split("\n"); if (a[a.length - 1] === "") a.pop(); return a; };
  const hashOf = (arr) => crypto.createHash("sha256").update(arr.join("\n")).digest("hex");
  const snapshot = (agent, file) => { const p = filePath(agent, file); const arr = fs.existsSync(p) ? fileLines(fs.readFileSync(p, "utf8")) : []; return { agent, file, lines: arr.length, hash: hashOf(arr) }; };
  // Stopped in the middle of this very line: the piece at the end of the file is the start of the line that is written now. A topic file is a copy of the log, so the
  // piece is taken away (in the log itself nothing ever is). Anything else at the end of the file stays and keeps its own line.
  function dropOwnFragment(p, line) {
    if (!fs.existsSync(p)) return;
    const b = fs.readFileSync(p), start = b.lastIndexOf(10) + 1, piece = b.subarray(start), full = Buffer.from(line);
    if (piece.length && piece.length < full.length && full.subarray(0, piece.length).equals(piece)) fs.truncateSync(p, start);
  }
  // The check and the append are ONE step under the store's write lock, so the gateway and a CLI run (two processes) cannot both append the same line.
  const applyOne = (w) => store.tx(() => {
    if (store.writesOf(w.event_id).find((x) => x.tag === w.tag)?.done) return;   // another process finished this line while this one waited for the lock
    const p = filePath(w.agent, w.file);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    // The line must be in the file exactly as often as the bus has written it (done writes of the same line) plus this one. Lines with an event ID are unique, so that is once;
    // a csv row without an event ID can be the same as an older row of another request: both are kept, and a crash after the append does not append it again.
    const want = store.doneWrites().filter((x) => x.agent === w.agent && x.file === w.file && x.line === w.line).length + 1;
    dropOwnFragment(p, w.line);
    if (countOf(w.agent, w.file, w.line) < want) appendDurable(p, w.line + "\n");   // flushed to disk; a half line in the file keeps its own line
    if (countOf(w.agent, w.file, w.line) !== want) throw new Error(`read-back failed for ${w.agent}/${w.file}`); // never report done on a line that is not there as often as written
    store.markWrite(w.event_id, w.tag, { snap: snapshot(w.agent, w.file) });
  });
  return {
    // Register all lines of an event in the store first (one transaction), then write them. Both land or the event stays unfinished.
    plan(ev) { store.tx(() => { if (store.writesOf(ev.id).length) return; for (const l of buildLines(ev)) store.addWrite(ev.id, l.tag, l.agent, l.file, l.line); }); },
    run(ev, { crashAfter = null } = {}) {
      const ws = store.writesOf(ev.id);
      let n = 0;
      for (const w of ws) { if (!w.done) applyOne(w); n += 1; if (crashAfter !== null && n >= crashAfter) throw new Error("simulated crash"); }
      return store.writesOf(ev.id).every((w) => w.done);
    },
    recover() { let fixed = 0, failed = 0; for (const w of store.pendingWrites()) { try { applyOne(w); fixed += 1; } catch { failed += 1; } } return { fixed, failed }; },   // one line that cannot be written stops no other
    countOf,
    // Compares every line the bus wrote with its file. Returns where a line is missing or doubled (event, agent, file: never the line). Never writes.
    verify() {
      const cache = new Map(), out = { checked: 0, missing: [], doubled: [] };
      const dw = store.doneWrites(), expect = new Map();
      for (const w of dw) { const k = `${w.agent}/${w.file}\n${w.line}`; expect.set(k, (expect.get(k) ?? 0) + 1); }
      for (const w of dw) {
        const key = `${w.agent}/${w.file}`;
        if (!cache.has(key)) { const p = filePath(w.agent, w.file); cache.set(key, fs.existsSync(p) ? fs.readFileSync(p, "utf8").split("\n") : []); }
        const n = cache.get(key).filter((l) => l === w.line).length, e = expect.get(`${key}\n${w.line}`); out.checked += 1;
        const item = { event_id: w.event_id, tag: w.tag, agent: w.agent, file: w.file };
        if (n < e) out.missing.push(item); else if (n > e) out.doubled.push(item);
      }
      out.changed = [];
      for (const s of store.fileStates()) {
        const p = filePath(s.agent, s.file); const arr = fs.existsSync(p) ? fileLines(fs.readFileSync(p, "utf8")) : [];
        if (arr.length < s.lines || hashOf(arr.slice(0, s.lines)) !== s.hash) out.changed.push({ agent: s.agent, file: s.file });
      }
      return out;
    },
    appendRaw(agent, file, line) { const p = filePath(agent, file); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.appendFileSync(p, line + "\n"); },
    filePath,
  };
}
