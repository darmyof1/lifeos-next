// Calendar: overlaps by the rules the CoS file has today, the journal line in today's format, privacy set by code,
// moves as "old entry again with status moved, then the new entry written", deletes refused.
import fs from "node:fs";
import path from "node:path";

const JOURNAL = (root) => path.join(root, "cos", "state", "calendar-journal.md");
const day = (ts) => new Date(ts - 4 * 3600 * 1000).toISOString().slice(0, 10);
const old = new Map();   // folder -> says of a line whether it is one of our own old live tests (handover 68): the bus of that folder gives it
export const hideTests = (root, isTest) => old.set(path.resolve(root), isTest);
export function readJournal(root, { tests = false } = {}) {
  const p = JOURNAL(root), hide = tests ? null : old.get(path.resolve(root));
  if (!fs.existsSync(p)) return [];
  return fs.readFileSync(p, "utf8").split("\n").filter((l, i) => l.includes("|") && !/^name \|/.test(l) && !/^#/.test(l) && !hide?.(l, i + 1)).map((l) => {
    const f = l.split("|").map((x) => x.trim());
    return { name: f[0], start: f[1], end: f[2], status: f[3], run: f[4], event: f[5], by: f[6], detail: f[7] ?? "", raw: l };
  });
}
const overlaps = (aS, aE, bS, bE) => aS < bE && bS < aE;
export function journalLine({ name, start, end, status, run, event, by, detail }) { return [name, start, end, status, run, event, by, detail].filter((x, i) => i < 7 || x).join(" | "); }

// Entries that are current: written or pushed, not replaced by a later "moved" line (new lines carry moves=; old CoS lines have only a
// moved line with the old name and start), not deleted.
export function currentEntries(rows) {
  const movedById = new Set();
  for (const r of rows) { const m = /moves=([^;\s]+)/.exec(r.detail); if (m) movedById.add(m[1]); }
  return rows.filter((r, i) => {
    if (!["written", "pushed"].includes(r.status)) return false;
    if (movedById.has(r.event)) return false;
    if (rows.slice(i + 1).some((x) => x.status === "moved" && x.name === r.name && x.start === r.start)) return false; // old moved entries without a moves mark
    if (rows.slice(i + 1).some((x) => x.status === "deleted" && x.name === r.name && x.start === r.start)) return false;
    return true;
  });
}
const addDay = (s, n) => { const d = new Date(s + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
// Entries that touch the days from..to (whole time range of the entry, not only its start day).
export function inRange(rows, from, to) {
  const lo = (from ?? "0000-01-01") + " 00:00", hi = addDay(to ?? "9999-12-30", 1) + " 00:00";
  return rows.filter((r) => r.start < hi && (r.end > lo || r.start >= lo));
}

// The name the CoS gives today: <DOMAIN> - <Title> - <MMDDYYYY>-<NNNN>; the counter restarts at 0001 for each date (APR-0034, APR-0035).
export const DOMAINS = ["CHO", "CSP", "CDO", "CFO", "CFA", "CLO", "CSO", "CCO", "COO", "COS"];
export function entryName(rows, domain, title, startDay) {
  const mmddyyyy = startDay.slice(5, 7) + startDay.slice(8, 10) + startDay.slice(0, 4);
  const used = new Set(rows.map((r) => r.name).filter((n) => new RegExp(` - ${mmddyyyy}-\\d{4}$`).test(n)));
  return `${domain} - ${title} - ${mmddyyyy}-${String(used.size + 1).padStart(4, "0")}`;
}
// Returns { lines: [{tag,agent,file,line}], conflict: null | {with} }
export function planCalendar(ev, root) {
  const f = ev.fields, rows = readJournal(root), d = day(ev.ts);
  const by = ev.from_agent === "coo" ? "CEO" : ev.from_agent.toUpperCase();
  const high = ev.from_agent === "cho" || ev.from_agent === "cfo" || f.private === true;
  const busy = f.block === "busy" && !!f.ceo_words; // block=busy only on the CEO's own words
  const detail = (extra = []) => [...(busy ? ["block=busy"] : []), ...(high ? ["privacy=high"] : []), ...extra].join(";");
  const event = ev.id, run = ev.request_id;
  const file = "calendar-journal.md", agent = "cos";
  const out = [];
  if (f.delete_of) {   // deletes: pending line, then deleted line, both with the journal event ID of the entry (today's format)
    const id = f.delete_of, mine = rows.filter((r) => r.event === id);
    if (mine.some((r) => r.status === "deleted")) return { lines: [], conflict: null, error: `calendar entry ${id} is already deleted` };
    const old = currentEntries(rows).find((r) => r.event === id);
    if (!old) return { lines: [], conflict: null, error: `no current calendar entry with event ID ${id} (bus_read view calendar lists them)` };
    const pending = mine.some((r) => r.status === "delete-pending-approval");
    const mk = (status, tag) => ({ tag, agent, file, line: journalLine({ name: old.name, start: old.start, end: old.end, status, run, event: id, by, detail: detail([`bus=${ev.id}`]) }) });
    if (f.approved || f.order) {
      return { lines: pending ? [mk("deleted", ".2")] : [mk("delete-pending-approval", ".1"), mk("deleted", ".2")], conflict: null, deleted: old.name, entry: old };
    }
    if (pending) return { lines: [], conflict: null, waiting: id, entry: old };
    return { lines: [mk("delete-pending-approval", ".1")], conflict: null, needsApproval: id, entry: old };
  }
  if (f.moves) {
    const old = rows.filter((r) => r.event === f.moves).pop();
    if (!old) return { lines: [], conflict: null, error: `no calendar entry with event ID ${f.moves} to move` };
    out.push({ tag: ".1", agent, file, line: journalLine({ name: old.name, start: old.start, end: old.end, status: "moved", run, event, by, detail: detail([`moves=${f.moves}`]) }) });
  }
  const others = currentEntries(rows).filter((r) => !f.moves || r.event !== f.moves);
  const name = entryName(readJournal(root, { tests: true }), f.domain, f.title, f.start.slice(0, 10));
  const clash = others.find((r) => /block=busy/.test(r.detail) && overlaps(f.start, f.end, r.start, r.end));
  if (clash) {
    out.push({ tag: ".2", agent, file, line: journalLine({ name, start: f.start, end: f.end, status: "conflict", run, event, by, detail: detail([`reason=overlaps ${clash.name}`]) }) });
    return { lines: out, conflict: { with: clash.name } };
  }
  out.push({ tag: ".2", agent, file, line: journalLine({ name, start: f.start, end: f.end, status: "written", run, event, by, detail: detail() }) });
  return { lines: out, conflict: null };
}
export { currentEntries as current };
