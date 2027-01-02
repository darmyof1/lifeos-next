// import.mjs : brings the records of the old system into the new one (handover 62, part C). Code only: no AI, no network, nothing is sent anywhere.
//   node app/import.mjs --from <old folder> --home <home of the new system> [--known <public repo of the old system>] [--decisions <file>] [--look <list>] [--dry-run] [--json]
// The old folder has <coo|cos|cho|cfo|clo>/state/* and <agent>/topics.md, and maybe bus/bus.sqlite. It is only read, never changed.
// Every line that is not empty becomes one record: understood (purchase, budget, move, calendar, record) or text, always with the line word for word, its file and its number.
// A purchase with a line in its owner's file, a line with the CFO and an event in the old store is ONE record with all its places. The files themselves are copied byte for byte.
// Our own old live tests are kept as tests (type imported.test) and count nowhere; what is not certain goes on a private list for him (oldtests.mjs, handover 68).
// Stopped and started again it goes on where it was; a second run adds nothing. The report has counts and totals only, never a line or a name of an item.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { check as filter, flat } from "./filter.mjs";
import { openStore } from "../bus/src/store.js";
import { createBus } from "../bus/src/bus.js";
import { compareLog } from "../bus/src/logcheck.js";
import { splitColumns } from "../bus/src/writers.js";
import { norm } from "../bus/src/names.js";
import { isDate } from "../bus/src/when.js";
import { judge, numbersOf, knownFrom, readDecisions, writeList, keyOf } from "./oldtests.mjs";

const AGENTS = ["coo", "cos", "cho", "cfo", "clo"], BATCH = 250;
const sha = (s) => createHash("sha256").update(s).digest("hex");
class Stop extends Error {}

// ---- reading the old folder
function filesOf(from) {
  const files = [], out = { files, links: 0, others: 0 };
  const walk = (agent, dir, rel) => { for (const d of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const p = path.join(dir, d.name), r = rel + d.name;
    if (d.isSymbolicLink()) out.links += 1; else if (d.isDirectory()) walk(agent, p, r + "/"); else if (d.isFile()) files.push({ agent, rel: r, name: `${agent}/${r}`, path: p }); } };
  for (const a of AGENTS) {
    const root = path.join(from, a), st = path.join(root, "state"); if (fs.existsSync(st)) walk(a, st, "");
    if (fs.existsSync(path.join(root, "topics.md"))) files.push({ agent: a, rel: "topics.md", name: `${a}/topics.md (beside state)`, path: path.join(root, "topics.md"), beside: true, onlyIndex: !fs.existsSync(path.join(st, "topics.md")) });
    if (fs.existsSync(root)) out.others += fs.readdirSync(root).filter((x) => !["state", "topics.md"].includes(x)).length;
  }
  if (!files.length) throw new Stop("there is no <agent>/state folder with files in the old folder");
  for (const f of files) { f.buf = fs.readFileSync(f.path); f.sendlog = /^send-log/i.test(path.basename(f.rel)); Object.assign(f, decode(f.buf)); }
  return out;
}
function decode(b) {   // text in UTF-8, UTF-16 with its mark, or the old Windows letters; anything with a zero byte is no text
  if (b[0] === 0xff && b[1] === 0xfe) return { text: new TextDecoder("utf-16le").decode(b) };
  if (b[0] === 0xfe && b[1] === 0xff) return { text: new TextDecoder("utf-16be").decode(b) };
  if (b.includes(0)) return { text: null };
  try { return { text: new TextDecoder("utf-8", { fatal: true }).decode(b) }; } catch { /* another alphabet */ }
  let odd = 0; for (const x of b) if (x < 9 || (x > 13 && x < 32) || x === 127) odd += 1;
  return odd > b.length / 100 ? { text: null } : { text: new TextDecoder("windows-1252").decode(b), old_letters: true };
}
// the lines of a file as records: [{ n, text, count }]; in a csv file a record can go over several lines (a line break inside quotes)
function linesOf(f) {
  const ls = f.text.split("\n"), eol = (l) => l.replace(/\r$/, ""), out = [];
  if (!/\.csv$/i.test(f.rel)) { ls.forEach((l, i) => { if (l.trim()) out.push({ n: i + 1, text: eol(l), count: 1 }); }); return out; }
  for (let i = 0; i < ls.length; i++) {
    if (!ls[i].trim()) continue;
    let j = i, open = openQuote(ls[i], false); while (open && j + 1 < ls.length && j - i < 200) { j += 1; open = openQuote(ls[j], true); }
    if (open) j = i;   // the quote is never closed: this line stands alone, the next ones are read as usual
    out.push({ n: i + 1, text: eol(ls.slice(i, j + 1).join("\n")), count: ls.slice(i, j + 1).filter((l) => l.trim()).length }); i = j;
  }
  return out;
}
function openQuote(line, inside) {
  let q = inside, start = !inside;
  for (let i = 0; i < line.length; i++) { const c = line[i]; if (q) { if (c === '"') { if (line[i + 1] === '"') i += 1; else q = false; } } else if (c === '"' && start) { q = true; start = false; } else if (c === ",") start = true; else if (c !== " ") start = false; }
  return q;
}
function csvCells(text) {
  const out = []; let cur = "", q = false, quoted = false;
  for (let i = 0; i < text.length; i++) { const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cur += '"'; i += 1; } else if (c === '"') q = false; else cur += c; }
    else if (c === '"' && !cur.trim() && !quoted) { q = true; quoted = true; cur = ""; } else if (c === ",") { out.push(cur.trim()); cur = ""; quoted = false; } else cur += c; }
  out.push(cur.trim()); return out;
}

// ---- what a cell is
const DAY = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::\d{2})?)?/, NONE = /^(?:[—–-]+|n\/a|none|)$/i;
export function dateOf(cell) {   // { date, ts, wrong }: a date that does not exist is said to be wrong and is not repaired
  const m = DAY.exec(cell ?? ""); if (!m) return null;
  const ts = Date.parse(`${m[1]}-${m[2]}-${m[3]}T${m[4] ?? "12"}:${m[5] ?? "00"}:00-04:00`), real = Number.isFinite(ts) && new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).toISOString().slice(0, 10) === m[0].slice(0, 10) && +m[1] >= 1950 && +m[1] <= 2100;
  return real ? { date: m[0].slice(0, 10), ts, rest: cell.slice(m[0].length) } : { date: null, ts: null, wrong: true, rest: cell.slice(m[0].length) };
}
const CUR = { DOP: "DOP", RD$: "DOP", PESOS: "DOP", PESO: "DOP", USD: "USD", US$: "USD", DOLLARS: "USD", DOLLAR: "USD", "DÓLARES": "USD", DOLARES: "USD", EUR: "EUR", "€": "EUR", EURO: "EUR", EUROS: "EUR" };
const MONEY = new RegExp(`^(DOP|USD|EUR|RD\\$|US\\$|€)?\\s*(\\d[\\d,.]*)\\s*(DOP|USD|EUR|RD\\$|US\\$|€|pesos?|dollars?|d[oó]lares|euros?)?$`, "i"), HAS_MONEY = /(?:\b(?:DOP|USD|EUR)|RD\$|US\$|\$|€)\s*\d|\d\s*(?:DOP|USD|EUR|pesos|d[oó]lares|dollars|euros|€)(?![a-z])/i;
export function moneyOf(cell) {   // { amount, currency (null when it is not written) } or null when it is no clear amount
  const m = MONEY.exec(String(cell ?? "").trim()); if (!m) return null; const [, a, num, b] = m;
  if (!/^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?$/.test(num)) return null;
  const x = a && CUR[a.toUpperCase()], y = b && CUR[b.toUpperCase()]; if (x && y && x !== y) return null;
  return { amount: Number(num.replace(/,/g, "")), currency: x ?? y ?? null };
}
const STATUS = { planned: "planned", paid: "paid", bought: "paid", purchased: "paid", corrected: "corrected", correction: "corrected", refunded: "refunded", refund: "refunded", returned: "refunded" };
const statusOf = (cell) => { const m = /^(planned|paid|bought|purchased|corrected|correction|refunded|refund|returned)(?:\s+purchase)?$/i.exec((cell ?? "").trim()); return m ? STATUS[m[1].toLowerCase()] : null; };
const OLD_ID = "(?:bus-\\d{14}-\\d{4,}|seed-evt-\\d+|[A-Za-z0-9][\\w.]*(?:-[\\w.]+)*-(?:coo|cos|cho|cfo|clo|cio|csto)-\\d{1,4})", IS_ID = new RegExp(`^${OLD_ID}$`, "i");
const trimId = (s) => { const x = String(s ?? "").trim().replace(/\.(?:new|cfo|h|\d)$/, ""); return NONE.test(x) ? null : x.slice(0, 120); };
const FOLLOWS = new RegExp(`(?:\\bfollows|\\bpaid update of planned event|\\bplanned(?: line| event| purchase)?|\\bcorrects(?: line| event)?|\\brefund of|\\breturn of)\\s*:?\\s*(?:event\\s*(?:id)?\\s*:?\\s*)?(${OLD_ID})`, "i");
const C = { date: /^date\b/, item: /^(item|what|item name|purchase|product)\b/, amount: /^(amount|price|paid amount|total)$/, total: /^total(?: cost| price| amount)?$/, status: /^status$/, owner: /^owner$/, note: /^(note|notes|comment|comments|detail)\b/, run: /^run\b/, event: /^event\b/, currency: /^currency$/, delivery: /^(courier|shipper|tracking)\b/ };
// the currency in the name of a column ("price (USD)") and the name without it
const inName = (c) => { const m = /^(.*?)[\s([]*(DOP|USD|EUR|RD\$|US\$|\u20ac|pesos?|dollars?|euros?)[)\]]?$/i.exec(c.trim()); return m && m[1].trim() ? { name: m[1].trim(), currency: CUR[m[2].toUpperCase()] } : { name: c, currency: null }; };
const oneOf = (t) => { const l = new Set((t.match(/\b(?:DOP|USD|EUR|pesos|dollars|euros)\b|RD\$|US\$|\u20ac/gi) ?? []).map((x) => CUR[x.toUpperCase()])); return l.size === 1 ? [...l][0] : null; };
function headingCurrency(lines) { const l = new Set(); for (const { text } of lines) if (!text.includes("|") && !/^\s*columns:/i.test(text) && !/\d{4}-\d\d-\d\d/.test(text) && /\b(?:amounts?|prices?|costs?|currency|money|all)\b/i.test(text) && !/\d\s*(?:DOP|USD|EUR)/i.test(text)) { const c = oneOf(text); if (c) l.add(c); } return l.size === 1 ? [...l][0] : null; }
const RULE = /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?$/;

// ---- one line understood. Returns { kind, ... }; kind text means: kept as it is, not understood
function understand(l, f, cols, topic, headCur = null) {
  const csv = /\.csv$/i.test(f.rel), base = { kind: "text", topic, agent: f.agent }; let t = l.text.trim();
  if (/^#/.test(t) || /^columns:/i.test(t) || RULE.test(t)) return { ...base, heading: true };
  let cells; if (csv) cells = csvCells(l.text); else { if (/^\|.*\|$/.test(t)) t = t.slice(1, -1); t = t.replace(/^(?:[-*]|\d+[.)])\s+/, ""); cells = t.split("|").map((x) => x.trim()); }
  if (cols && cells.length === cols.length && cells.every((x, i) => x.toLowerCase() === cols[i].toLowerCase())) return { ...base, heading: true };
  const known = cols && cells.length >= cols.length - 1 && cells.length <= cols.length + 1 && cols.length >= 2 ? cols.map((c) => inName(c.toLowerCase().trim()).name.toLowerCase()) : null, at = (re) => { const i = known ? known.findIndex((c) => re.test(c)) : -1; return i < 0 ? null : cells[i] ?? null; };
  // the IDs and what this line follows
  const mark = (re) => cells.map((c) => re.exec(c)?.[1]).find(Boolean); let old_id = trimId(mark(/^event(?:\s*id)?\s*:\s*(\S+)$/i) ?? at(C.event)), run = trimId(mark(/^run(?:\s*id)?\s*:\s*(\S+)$/i) ?? at(C.run));
  if (!old_id) { const i = cells.findLastIndex((c) => IS_ID.test(c)); if (i > 0) { old_id = trimId(cells[i]); if (!run && i > 1 && /^[\w.:-]+$/.test(cells[i - 1]) && /\d/.test(cells[i - 1]) && !dateOf(cells[i - 1]) && !moneyOf(cells[i - 1])) run = cells[i - 1]; } }
  if (!old_id) old_id = new RegExp(`\\bevent(?:\\s*id)?\\s*:?\\s*(${OLD_ID})`, "i").exec(l.text)?.[1] ?? null;
  const follows = FOLLOWS.exec(l.text)?.[1] ?? null;
  if (f.agent === "cos" && /calendar-journal/.test(f.rel) && cells.length >= 6 && dateOf(cells[1])) { const d = dateOf(cells[1]); return { ...base, kind: "calendar", item: cells[0], status: cells[3], ...d, old_id: trimId(cells[5]), run: trimId(cells[4]) }; }
  const dc = known && known.findIndex((c) => C.date.test(c)) >= 0 && dateOf(at(C.date)) ? known.findIndex((c) => C.date.test(c)) : 0, d = dateOf(cells[dc]), dated = d && !(d.rest && !/^[\s:;,–—-]/.test(d.rest));
  const meta = (c) => /^(?:run|event)(?:\s*id)?\s*:/i.test(c) || c === run || IS_ID.test(c) || new RegExp(`^${FOLLOWS.source}`, "i").test(c) || /^owner\s*:/i.test(c) || /^(CLO|CHO|CFO)$/.test(c);
  const content = cells.map((c, i) => ({ c, i })).filter(({ c, i }) => !(dated && i === dc) && !NONE.test(c) && !meta(c));
  const behind = !known && dated && d.rest ? d.rest.replace(/^[\s:;,\u2013\u2014-]+/, "").trim() : "", named = behind && !statusOf(behind) && !moneyOf(behind) && !NONE.test(behind) && !meta(behind) ? behind : null;   // "2026-12-05 - garden bench | paid purchase | 900 DOP": the name stands behind the date (handover 68)
  const item0 = (known ? at(C.item) : null) || named || content.find(({ c }) => !statusOf(c) && !moneyOf(c) && !dateOf(c))?.c || null, item = item0 ? item0.replace(/^purchase\s*:\s*/i, "").replace(/\s+/g, " ").trim() : null;
  const ids = { old_id, run, follows }, when = d ? { date: d.date, ts: d.ts, ...(d.wrong ? { wrong_date: true } : {}) } : { date: null, ts: null }, owner = (mark(/^owner\s*:\s*(clo|cho|cfo)$/i) ?? at(C.owner) ?? cells.find((c) => /^(CLO|CHO)$/.test(c)) ?? (["clo", "cho"].includes(f.agent) ? f.agent : "")).toLowerCase() || null;
  // a budget written by hand in the CFO's budget file, without a date: "- weekly groceries: 500 DOP" (handover 67)
  if (cells.length < 2 && f.agent === "cfo" && /budget/i.test(f.rel)) { const h = /^((?:(week|month|year|annual)(?:ly)?\b[^:]*|[^:]*\bbudget\b[^:]*)):\s*(.+)$/i.exec(t), m = h && moneyOf(h[3].replace(/\s*(?:per|a|\/)\s*(?:week|month|year)$/i, "")), per = h && /\b(week|month|year|annual)/i.exec(t); if (m?.currency && m.amount > 0 && per) return { ...base, kind: "budget", item: h[1].trim(), date: null, ts: null, ...ids, ...m, period: per[1].toLowerCase().replace("annual", "year") }; }
  if (cells.length < 2) return dated && d.date && t.length > 11 ? { ...base, kind: "record", item: null, ...when, ...ids } : base;
  const moved = cells.map((c) => /^moved (to|here from) (clo|cho)$/i.exec(c)).find(Boolean);
  if (moved && item) return { ...base, kind: "move", item, ...when, ...ids, to_owner: moved[1].toLowerCase() === "to" ? moved[2].toLowerCase() : f.agent };
  // a budget of the CFO: budget in the name, an amount, no purchase
  const money = content.map(({ c }) => moneyOf(c)).find((m) => m) ?? null, st = content.map(({ c }) => statusOf(c)).find(Boolean) ?? null;
  if (f.agent === "cfo" && item && (/budget/i.test(item) || content.some(({ c }) => /^budget( set)?$/i.test(c))) && !st) { const m = content.map(({ c }) => moneyOf(c.replace(/\s*(?:per|a|\/)\s*(?:week|month|year)$/i, ""))).find((x) => x?.currency); if (m && d) return { ...base, kind: "budget", item, ...when, ...ids, ...m, period: /\b(week|month|year)|\b(annual)/i.exec(content.map((x) => x.c).join(" "))?.[0].toLowerCase().replace("annual", "year") ?? null }; }
  // a purchase: planned, paid, corrected or returned, and an amount. In a file with columns the names of the columns decide.
  const shop = known && known.some((c) => C.item.test(c)) && known.some((c) => C.amount.test(c)) && (known.some((c) => C.delivery.test(c)) || /purchase|order|compra/i.test(f.rel));
  const note = at(C.note) ?? "", noted = /^(planned|paid|corrected|refunded|returned)\b/i.exec(note)?.[1], own = known ? statusOf(at(C.status)) : null, status = own ?? (noted ? STATUS[noted.toLowerCase()] : null) ?? (known && at(C.status) !== null && !shop ? null : st) ?? (shop && !/cancel|pending|wish|quote/i.test(`${at(C.status) ?? ""} ${note}`) ? "paid" : null);
  const col = (re) => { const i = known ? known.findIndex((c) => re.test(c)) : -1; return i < 0 ? null : { name: cols[i].trim(), currency: inName(cols[i]).currency, money: moneyOf((cells[i] ?? "").replace(/^\$\s*(?=\d)/, "")) }; }, ac = col(C.amount), cash = ac ? ac.money : money, joined = !cash && content.map(({ c }) => /^(planned|paid|corrected|refunded|returned)(?: purchase)?[:,]?\s+(.+)$/i.exec(c)).find((m) => m && moneyOf(m[2]));
  const ok = joined ? { status: STATUS[joined[1].toLowerCase()], ...moneyOf(joined[2]) } : status && cash ? { status, ...cash } : null;
  if (ok && item && ok.amount > 0 && !["cos"].includes(f.agent)) {
    // no currency beside the amount: the currency column, the name of its column, a column with the whole cost in a named currency, the note, the heading of the list. Else it is not recorded, and not guessed (handover 68)
    let from = null; const whole = col(C.total), cc = known ? CUR[(at(C.currency) ?? "").toUpperCase()] : null;
    if (!ok.currency) { if (cc) [ok.currency, from] = [cc, "currency column"]; else if (ac?.currency) [ok.currency, from] = [ac.currency, `column: ${ac.name}`]; else if (whole?.currency && whole.money?.amount > 0) { from = `column: ${whole.name}`; ok.written = ok.amount; ok.currency = whole.currency; ok.amount = whole.money.amount; } else if (/^(?:paid |prices? |amounts? )?(?:in )?(?:DOP|USD|EUR|pesos|dollars|euros|RD\$|US\$|\u20ac)$/i.test(note.trim())) [ok.currency, from] = [oneOf(note), "note"]; else if (headCur) [ok.currency, from] = [headCur, "heading"]; }
    return { ...base, kind: "purchase", item, ...when, ...ids, owner, status: ok.status, amount: ok.amount, currency: ok.currency ?? null, ...(from ? { currency_from: from } : {}), ...(ok.written !== undefined ? { amount_written: ok.written } : {}), ...(known && cols && topic && f.agent !== "cfo" ? { columns: cols.join(", ") } : {}) }; }
  if (dated && d.date && content.length) return { ...base, kind: "record", item, ...when, ...ids, ...(money ? { money: true } : {}) };
  return HAS_MONEY.test(l.text) ? { ...base, money: true } : base;
}

function columnsOf(f, lines, index) {   // the header of the file itself wins over the owner's index
  if (/\.csv$/i.test(f.rel)) { const h = lines[0] && csvCells(lines[0].text).filter((x, i, a) => x || i < a.length - 1); if (h?.length > 1 && !h.some((x) => dateOf(x) || moneyOf(x) || !x)) return h; }
  else {
    for (let i = 0; i < lines.length; i++) { const t = lines[i].text.trim(), m = /^columns:\s*(.+)$/i.exec(t); if (m) return m[1].includes("|") ? m[1].split("|").map((x) => x.trim()) : splitColumns(m[1]);
      if (/\|/.test(t) && !RULE.test(t) && /^\|?\s*date\b/i.test(t) && !/\d{4}/.test(t)) return t.replace(/^\||\|$/g, "").split("|").map((x) => x.trim());
      if (RULE.test(t) && t.includes("|") && i > 0 && lines[i - 1].text.includes("|")) return lines[i - 1].text.trim().replace(/^\||\|$/g, "").split("|").map((x) => x.trim()); }
  }
  const c = index && !/not read/i.test(index.columns) ? splitColumns(index.columns) : null; return c && c.length > 2 ? c : null;
}

// ---- the old bus store, read from a copy (opening it here would make files beside it)
function busEvents(from) {
  const src = path.join(from, "bus", "bus.sqlite"); if (!fs.existsSync(src)) return null;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "import-bus-"));
  try {
    for (const x of ["", "-wal"]) if (fs.existsSync(src + x)) fs.copyFileSync(src + x, path.join(tmp, "b.sqlite" + x));
    let db; try { db = new DatabaseSync(path.join(tmp, "b.sqlite")); return db.prepare("select * from events order by seq").all().map((r) => ({ ...r, fields: JSON.parse(r.fields_json || "{}") })); }
    catch { throw new Stop("the old bus store cannot be read"); } finally { db?.close(); }
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
const day = (ts) => new Date(ts - 4 * 3600000).toISOString().slice(0, 10);

// ---- the whole plan: every record in the order it will be stored. The same folder gives the same plan.
export function makePlan(from, { known: repo = null, decisions = null } = {}) {
  const src = filesOf(from), report = { files: [], tests: 0, send_log_lines: 0, not_text: [], links: src.links, other_files_of_agents: src.others }, recs = [], stopped = [], known = repo ? knownFrom(repo) : null, said = readDecisions(decisions), testIds = new Set(), lines_ = [], unsure = [], certain = [];
  const index = new Map(); for (const f of src.files.filter((x) => path.basename(x.rel) === "topics.md" && x.text)) for (const l of f.text.split(/\r?\n/)) { const c = l.replace(/^\s*-\s*/, "").split("|").map((x) => x.trim()); if (c.length >= 2 && /\.(md|csv)$/.test(c[1])) index.set(`${f.agent}/${c[1].replace(/^state\//, "")}`, { name: c[0], columns: c[2] ?? "" }); }
  for (const f of src.files) {
    const r = { file: f.name, lines: 0, understood: 0, text: 0, stopped: 0, tests: 0, unsure: 0 };
    if (f.text === null) { report.not_text.push(f.name); continue; }
    const lines = linesOf(f); if (f.sendlog) { report.send_log_lines += lines.length; for (const l of lines) if (judge({ file: f.name, text: l.text, kind: "record" }).is === "test") for (const x of l.text.match(/\b(?:coo|cos|cho|cfo|clo)-\d{8}-\d{4}[\w-]*/gi) ?? []) testIds.add(x.toLowerCase()); continue; }
    const idx = index.get(f.name), cols = columnsOf(f, lines, idx), topic = idx?.name ?? path.basename(f.rel).replace(/\.\w+$/, "").replace(/-/g, " "), headCur = headingCurrency(lines), free = (l) => !/\.csv$/i.test(f.rel) && !l.text.includes("|");
    const bad = new Map(); lines.forEach((l, i) => { const s = filter(l.text); if (!s.ok) bad.set(i, s.kind); });
    lines.forEach((l, i) => { const p = lines[i - 1]; if (p && free(l) && free(p) && !bad.has(i) && !bad.has(i - 1)) { const s = filter(p.text + "\n" + l.text); if (!s.ok) { bad.set(i - 1, s.kind); bad.set(i, s.kind); } } });   // a value on the next line
    lines.forEach((l, i) => {
      r.lines += l.count; const place = { file: f.name.replace(" (beside state)", ""), line: l.n, ...(l.count > 1 ? { lines: l.count } : {}) }, key = sha(["line", f.name, l.n, sha(l.text)].join("|"));
      const u = understand(l, f, cols, topic, headCur), file = place.file, rec = { ...u, file, text: l.text }, v = judge(rec, known); if (v.is === "test") for (const x of numbersOf(rec)) testIds.add(x);
      lines_.push({ l, r, u, rec, key, place, name: f.name, bad: bad.get(i) ?? null });
    });
    report.files.push(r);
  }
  // a second look, now that the numbers of all certain tests are known; his own decision stands above everything
  const verdict = (rec) => { const v = judge(rec, known, testIds), k = said[keyOf(rec.file, rec.text)], list = { file: rec.file, text: rec.text, date: rec.date ?? null, guess: v.guess, signs: v.signs, why: v.why }; if (k) return k; if (v.is === "test") certain.push(list); else if (v.is === "ask") unsure.push(list); return v.is; };
  for (const { l, r, u, rec, key, place, name, bad } of lines_) {
    const is = verdict(rec);
    if (bad) { r.stopped += l.count; stopped.push(`${name}:${l.n}`); recs.push({ key, kind: "stopped", stop: bad, ...(is === "test" ? { was_test: true } : {}), places: [place] }); continue; }   // the line itself is kept nowhere but in its file
    if (is === "test") { r.tests += l.count; report.tests += l.count; recs.push({ key, ...u, kind: "test", was: u.kind, file: name, places: [{ ...place, text: l.text }] }); continue; }
    if (u.kind === "text") r.text += l.count; else r.understood += l.count; if (u.heading) r.headings = (r.headings ?? 0) + l.count; if (is === "ask") r.unsure += l.count;
    recs.push({ key, ...u, ...(is === "ask" ? { unsure: true } : {}), file: name, places: [{ ...place, text: l.text }] });
  }
  // the events of the old store
  const bus = busEvents(from), P = [], other = [];
  for (const e of bus ?? []) {
    const f = e.fields, own = isDate(f.day) ? f.day : isDate(f.data?.date) ? f.data.date : day(e.ts), words = [own, e.type, e.item, e.status, flat({ ...f, _sess: undefined, columns: undefined, def: undefined }).split("\n").filter((x) => !/: (null|undefined|)$/.test(x) && x).join("; ")].filter(Boolean).join(" | "), place = { file: "bus/bus.sqlite", line: e.seq }, key = sha("bus|" + e.id);
    const seen = filter(words); if (!seen.ok) { stopped.push(`bus/bus.sqlite:${e.seq}`); recs.push({ key, kind: "stopped", stop: seen.kind, places: [place] }); continue; }
    const is = e.test ? "test" : verdict({ file: "bus/bus.sqlite", text: [e.item, f.title, words].filter(Boolean).join(" | "), kind: "event", item: e.item, old_id: e.id, run: e.request_id, follows: e.follows, date: own }); if (is === "test") { report.tests_in_store = (report.tests_in_store ?? 0) + 1; recs.push({ key, kind: "test", was: "event", item: e.item, date: own, ts: e.ts, old_id: e.id, places: [{ ...place, text: words }] }); continue; }
    const rec = { key, item: e.item, date: own, ts: e.ts, old_id: e.id, run: e.request_id, follows: e.follows, owner: f.owner ?? null, topic: f.topic ?? null, state: e.state, places: [{ ...place, text: words }] };
    if (e.type === "purchase.recorded" && e.state === "done") P.push({ ...rec, kind: "purchase", status: e.status, amount: f.amount, currency: f.currency ?? "DOP", ...(f.file && f.columns ? { file_: f.file, columns: f.columns } : {}) }); else other.push({ ...rec, old_type: e.type, kind: "event" });
  }
  report.old_store = bus ? { events: bus.length, purchases: P.length } : null;
  const byId = new Map(); for (const r of recs) if (r.old_id && r.kind !== "purchase" && r.kind !== "test") byId.set(r.old_id, [...(byId.get(r.old_id) ?? []), r]);
  const extra = []; for (const e of other) { const r = byId.get(e.old_id)?.[0]; if (r) { r.places.push(e.places[0]); if (r.kind === "move" || r.kind === "budget") r.follows ??= e.follows; } else extra.push(e); }
  const purchases = merge(P, recs.filter((r) => r.kind === "purchase"), report);
  // two lines of one move of a purchase to another owner
  const moves = new Map(), rest = []; for (const r of recs) { if (r.kind === "purchase") continue; if (r.kind === "move" && r.old_id) { const m = moves.get(r.old_id); if (m) { m.places.push(...r.places); continue; } moves.set(r.old_id, r); } rest.push(r); }
  link(purchases, rest.filter((r) => r.kind === "move"), report);
  const rank = { planned: 0, paid: 1, corrected: 2, refunded: 3 }; purchases.forEach((p, i) => (p.i = i)); purchases.sort((a, b) => rank[a.status] - rank[b.status] || (a.ts ?? 0) - (b.ts ?? 0) || a.i - b.i);
  const plan = [...rest.filter((r) => r.kind !== "move"), ...extra, ...purchases, ...rest.filter((r) => r.kind === "move")];
  report.stopped_lines = stopped; summary(report, plan); return { src, plan, report, unsure, certain };
}

// One purchase from its places: the old store, the owner's file, the CFO's file. First by event ID and status, then by the same day, thing, amount and status, one to one.
function merge(bus, lines, report) {
  const all = bus.map((p) => ({ ...p, has: new Set(["bus"]) })), ids = new Map(), same = new Map(), idKey = (p) => p.old_id && `${p.old_id}|${p.status}`, sameKey = (p) => [p.date, norm(p.item), p.status, p.amount, p.currency].join("|");
  const put = (m, k, p) => { if (k) m.set(k, [...(m.get(k) ?? []), p]); }, enter = (p) => { put(ids, idKey(p), p); put(same, sameKey(p), p); }; all.forEach(enter);
  const cur = (a, b) => a === b || !a || !b; let differ = 0, twice = 0;   // a line without a currency can be the same purchase as one with it
  const join = (p, l, where) => {
    if (p.has.has(where)) twice += 1; p.has.add(where); p.places.push(...l.places); p.owner ??= l.owner; p.follows ??= l.follows; p.run ??= l.run; p.date ??= l.date; p.ts ??= l.ts;
    if (where === "owner") { p.topic = l.topic ?? p.topic; if (l.columns && !p.columns) { p.columns = l.columns; p.file_ = l.file.split("/").slice(1).join("/"); } }
    if (!p.currency && l.currency) { p.currency = l.currency; p.currency_from = "another line of the same purchase"; }
    if (l.amount !== p.amount || !cur(l.currency, p.currency)) differ += 1; if (!p.old_id && l.old_id) { p.old_id = l.old_id; put(ids, idKey(p), p); } else if (l.old_id && l.old_id !== p.old_id) p.other_ids = [...(p.other_ids ?? []), l.old_id];
  };
  for (const where of ["owner", "cfo"]) {
    let todo = lines.filter((l) => (l.agent === "cfo") === (where === "cfo"));
    const step = (find) => { todo = todo.filter((l) => { const p = find(l); if (!p) return true; join(p, l, where); return false; }); };
    const fresh = (l) => { const p = { ...l, has: new Set([where]), ...(l.columns ? { file_: l.file.split("/").slice(1).join("/") } : {}) }; all.push(p); enter(p); };
    const exact = (l) => (ids.get(idKey(l)) ?? []).find((p) => norm(p.item) === norm(l.item) && p.amount === l.amount && cur(p.currency, l.currency));
    step(exact); step((l) => (ids.get(idKey(l)) ?? []).find((p) => !p.has.has(where) && p.amount === l.amount && cur(p.currency, l.currency)));
    const count = new Map(); for (const l of todo) if (l.old_id) count.set(idKey(l), (count.get(idKey(l)) ?? 0) + 1);
    step((l) => { const c = (ids.get(idKey(l)) ?? []).filter((p) => !p.has.has(where)); return c.length === 1 && count.get(idKey(l)) === 1 ? c[0] : null; });
    step((l) => (same.get(sameKey(l)) ?? []).find((p) => !p.has.has(where) && !(p.has.has("bus") && l.old_id) && !(l.owner && p.owner && l.owner !== p.owner)));
    for (const l of todo) { const p = exact(l); if (p) join(p, l, where); else fresh(l); }   // the same event ID twice in one place is one event
  }
  if (differ) report.places_with_another_amount = differ; if (twice) report.same_event_twice_in_one_place = twice;
  return all;
}
function link(purchases, moves, report) {   // what a payment, a correction, a return or a move belongs to
  const by = new Map(); for (const p of purchases) for (const id of [p.old_id, ...(p.other_ids ?? [])].filter(Boolean)) by.set(id, [...(by.get(id) ?? []), p]);
  const root = (p, seen = new Set()) => { let x = p; while (x && x.status !== "paid" && x.before && !seen.has(x)) { seen.add(x); x = x.before; } return x; }; let lost = 0;
  const paid = new Map(); for (const p of purchases) if (p.status === "paid") paid.set(norm(p.item), [...(paid.get(norm(p.item)) ?? []), p]);
  for (const p of [...purchases].sort((a, b) => (a.ts ?? 0) - (b.ts ?? 0))) {
    if (p.status === "planned") continue; const want = p.status === "paid" ? ["planned"] : ["paid", "corrected"];
    const pick = (id) => want.map((s) => (by.get(id) ?? []).find((x) => x.status === s && x !== p)).find(Boolean);
    p.before = (p.follows && pick(p.follows)) || (p.old_id && pick(p.old_id)) || null;
    if (!p.before && p.status !== "paid") { const c = (paid.get(norm(p.item)) ?? []).filter((x) => !p.date || !x.date || x.date <= p.date), o = c.filter((x) => !p.owner || !x.owner || x.owner === p.owner), l = o.length ? o : c; if (l.length === 1 || (l.length && p.status === "refunded" && l.filter((x) => x.amount === p.amount).length === 1)) p.before = l.length === 1 ? l[0] : l.find((x) => x.amount === p.amount); }
  }
  for (const p of purchases) if (["corrected", "refunded"].includes(p.status)) { const r = p.before ? root(p.before) : null; p.before = r?.status === "paid" ? r : null; if (!p.before) { lost += 1; if (p.status === "corrected") p.loose = true; } }
  for (const m of moves) m.before = (m.follows && (by.get(m.follows) ?? []).find((x) => x.status === "paid")) || null;
  if (lost) report.corrections_or_returns_without_their_purchase = lost;
}
function summary(report, plan) {
  const t = {}, topics = {}, now = new Map(), round = (n) => Math.round(n * 100) / 100, add = (c, k, n) => { (t[c] ??= { planned: 0, paid: 0, corrected: 0, returned: 0, spent: 0 })[k] = round(t[c][k] + n); };
  for (const r of plan) {
    if (r.kind === "stopped" || r.kind === "test") continue; const k = r.kind === "event" ? "events only in the old store" : r.kind === "calendar" ? "calendar" : r.topic ?? "other"; if (r.kind !== "text") topics[k] = (topics[k] ?? 0) + 1;
    if (r.kind !== "purchase" || !r.currency) continue; add(r.currency, r.status === "refunded" ? "returned" : r.status, r.amount);
    if (r.status === "paid") now.set(r, r); else if (r.status === "corrected" && r.before) now.set(r.before, r); else if (r.status === "refunded") add(r.currency, "spent", -r.amount);
  }
  for (const p of now.values()) add(p.currency, "spent", p.amount);
  const n = (f) => plan.filter(f).length, F = report.files, sum = (k) => F.reduce((a, f) => a + (f[k] ?? 0), 0);
  report.lines = { all: sum("lines"), understood: sum("understood"), text: sum("text"), of_these_headings: sum("headings"), stopped: sum("stopped"), tests: sum("tests"), unsure: sum("unsure") };
  report.records = { all: plan.length, purchases: n((r) => r.kind === "purchase"), budgets: n((r) => r.kind === "budget"), moves: n((r) => r.kind === "move"), calendar: n((r) => r.kind === "calendar"), other_records: n((r) => r.kind === "record"), events_only_in_the_old_store: n((r) => r.kind === "event"), text: n((r) => r.kind === "text"), stopped: n((r) => r.kind === "stopped"), tests: n((r) => r.kind === "test") };
  report.purchases = { real: n((r) => r.kind === "purchase" && !r.unsure), tests: n((r) => r.kind === "test" && r.was === "purchase"), not_certain: n((r) => r.kind === "purchase" && r.unsure) };
  report.topics = topics; report.totals = t; report.dates_that_do_not_exist = n((r) => r.wrong_date); report.purchases_without_a_currency = n((r) => r.kind === "purchase" && !r.currency); report.currency_from_a_column_note_or_heading = n((r) => r.currency_from); report.lines_with_money_that_are_no_purchase = n((r) => r.money && r.kind !== "test");
}

// ---- writing
function copyFiles(src, home) {   // byte for byte; what the new system wrote below stays. A file that is not the old one plus new lines stops the import before anything is written
  const W = path.join(home, "workspaces"), todo = [], clash = [];
  for (const f of src.files) { if (f.sendlog) continue; const targets = f.beside ? [path.join(W, f.agent, "topics.md"), ...(f.onlyIndex ? [path.join(W, f.agent, "state", "topics.md")] : [])] : [path.join(W, f.agent, "state", f.rel)];
    for (const to of targets) { if (!fs.existsSync(to)) todo.push([f, to]); else { const b = fs.readFileSync(to); if (!b.subarray(0, f.buf.length).equals(f.buf)) clash.push(f.name); } } }
  if (clash.length) throw new Stop(`the new system already has another file in this place, nothing was imported: ${clash.join(", ")}`);
  for (const [f, to] of todo) { fs.mkdirSync(path.dirname(to), { recursive: true }); const tmp = path.join(path.dirname(to), ".import.tmp"), fd = fs.openSync(tmp, "w", 0o600); try { for (let n = 0; n < f.buf.length; ) n += fs.writeSync(fd, f.buf, n); fs.fsyncSync(fd); } finally { fs.closeSync(fd); } fs.renameSync(tmp, to); if (!fs.readFileSync(to).equals(f.buf)) throw new Stop("a file could not be copied"); }
  return todo.length;
}
export function store_(home, plan) {
  fs.mkdirSync(path.join(home, "bus"), { recursive: true, mode: 0o700 }); const store = openStore(path.join(home, "bus", "bus.sqlite"), { logDir: path.join(home, "bus", "log") }); let added = 0, there = 0;
  try {
    for (let i = 0; i < plan.length; i += BATCH) store.tx(() => { for (const r of plan.slice(i, i + BATCH)) {
      const before = r.before ? store.byImportKey(r.before.key)?.id ?? null : null;
      const fields = Object.fromEntries(Object.entries({ imported: true, date: r.date ?? null, wrong_date: r.wrong_date, owner: r.owner, topic: r.topic, amount: r.kind === "purchase" || r.kind === "budget" ? r.amount : undefined, currency: r.kind === "purchase" || r.kind === "budget" ? r.currency : undefined, period: r.period, to_owner: r.to_owner, old_id: r.old_id ?? undefined, other_ids: r.other_ids, old_follows: r.follows ?? undefined, run: r.run ?? undefined, old_type: r.old_type, old_state: r.state && r.state !== "done" ? r.state : undefined, file: r.kind === "purchase" && r.file_ ? r.file_ : undefined, columns: r.kind === "purchase" ? r.columns : undefined, csv: r.kind === "purchase" && /\.csv$/i.test(r.file_ ?? "") ? true : undefined, stopped: r.stop, sources: r.places }).filter(([, v]) => v !== undefined));
      for (const [k, v] of Object.entries({ currency_from: r.currency_from, amount_written: r.amount_written, was: r.was, was_test: r.was_test, unsure: r.unsure })) if (v !== undefined) fields[k] = v;
      if (r.kind === "test" && r.was === "purchase") Object.assign(fields, { amount: r.amount, currency: r.currency, status: r.status });
      const x = store.addImported({ key: r.key, test: r.kind === "test", type: "imported." + r.kind, item: r.item ? String(r.item).replace(/[\s\u0000]+/g, " ").trim().slice(0, 120) : null, status: r.kind === "purchase" || r.kind === "calendar" ? r.status : null, follows: before, ts: r.ts ?? null, fields }); if (x.duplicate) there += 1; else added += 1;
    } });
    // read back: every line of the old files is in the store word for word, and the log alone gives the same
    let missing = 0; for (const r of plan) { const e = store.byImportKey(r.key); if (!e || r.places.some((p, k) => e.fields.sources[k]?.text !== p.text || e.fields.sources[k]?.line !== p.line)) missing += 1; }
    const c = compareLog(store, path.join(home, "bus", "log")); return { added, already_there: there, missing_after_reading_back: missing, log_and_store_the_same: c.same && !c.lost, ...(c.damaged ? { half_lines_in_the_log: c.damaged } : {}) };   // a half line of a stopped import is no fault: what it began was written again (handover 68)
  } finally { store.close(); }
}
export function runImport({ from, home, dry = false, known = null, decisions = null, look = null }) {
  const real = (p) => { try { return fs.realpathSync(p); } catch { return path.resolve(p); } }, a = real(from), b = real(home); if (a === b || (b + path.sep).startsWith(a + path.sep) || (a + path.sep).startsWith(b + path.sep)) throw new Stop("the old folder and the new home must be two separate folders");
  const { src, plan, report, unsure, certain } = makePlan(from, { known, decisions }); if (look) report.look = writeList(look, unsure, certain); if (dry) return { dry_run: true, ...report };
  report.files_copied = copyFiles(src, home); report.result = store_(home, plan); { const n = noUnits(home); if (n.total) { report.numbers_without_a_unit = n.total; report.numbers_without_a_unit_per_list = n.by; } } return report;
}
// old numbers without a unit (a weight of 81: pounds or kg?): kept word for word, not guessed, not used in an average; only counted (handover 66)
function noUnits(home) { const store = openStore(path.join(home, "bus", "bus.sqlite"), { logDir: path.join(home, "bus", "log") }); try { const by = createBus({ store, root: path.join(home, "workspaces"), wake: async () => ({ ok: false }) }).withoutUnit(); return { by, total: Object.values(by).reduce((a, b) => a + b, 0) }; } finally { store.close(); } }
export function readable(r) {
  const o = [], L = (s) => o.push(s), pad = (s, n) => String(s).padStart(n);
  L(r.dry_run ? "DRY RUN: nothing was written" : "IMPORT"); L(`lines: ${r.lines.all}; understood ${r.lines.understood}, kept as text ${r.lines.text} (headings ${r.lines.of_these_headings}), stopped by the filter ${r.lines.stopped}, kept as tests ${r.lines.tests}, not certain ${r.lines.unsure}, send-log lines not imported ${r.send_log_lines}`);
  L("\nlines  understood  text  stopped  tests  not certain  file"); for (const f of r.files) L(`${pad(f.lines, 5)}  ${pad(f.understood, 10)}  ${pad(f.text, 4)}  ${pad(f.stopped, 7)}  ${pad(f.tests, 5)}  ${pad(f.unsure, 11)}  ${f.file}`);
  for (const f of r.not_text) L(`    -  no text, only copied       ${f}`);
  L("\nrecords: " + Object.entries(r.records).map(([k, v]) => `${k.replace(/_/g, " ")} ${v}`).join(", ")); L("records per topic:"); for (const [k, v] of Object.entries(r.topics).sort()) L(`${pad(v, 5)}  ${k}`);
  L("\ntotals per currency (spent = paid, with corrections, minus returns; planned is never spent):"); for (const [c, t] of Object.entries(r.totals)) L(`  ${c}: ${Object.entries(t).map(([k, v]) => `${k} ${v}`).join(", ")}`);
  if (r.old_store) L(`\nold store: ${r.old_store.events} events, ${r.old_store.purchases} purchases${r.tests_in_store ? `, ${r.tests_in_store} of them tests` : ""}`);
  L("\nto look at:"); for (const k of ["dates_that_do_not_exist", "purchases_without_a_currency", "currency_from_a_column_note_or_heading", "lines_with_money_that_are_no_purchase", "places_with_another_amount", "same_event_twice_in_one_place", "corrections_or_returns_without_their_purchase", "numbers_without_a_unit", "links", "other_files_of_agents"]) if (r[k]) L(`  ${k.replace(/_/g, " ")}: ${r[k]}`);
  if (r.stopped_lines.length) { L(`  lines with a private value (never given to the AI; you decide later):`); for (const s of r.stopped_lines) L(`    ${s}`); }
  if (r.result) L(`\nfiles copied: ${r.files_copied}; records added ${r.result.added}, already there ${r.result.already_there}; not found when reading back ${r.result.missing_after_reading_back}; log and store ${r.result.log_and_store_the_same ? "the same" : "DIFFERENT"}`);
  return o.join("\n");
}
if (process.argv[1] && fileURLToPath(import.meta.url) === fs.realpathSync(process.argv[1])) {
  const arg = (n) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : null; }, from = arg("from"), home = arg("home");
  if (!from || !home) { console.error("usage: node app/import.mjs --from <old folder> --home <home of the new system> [--dry-run] [--json]"); process.exit(2); }
  try { const r = runImport({ from, home, dry: process.argv.includes("--dry-run"), known: arg("known"), decisions: arg("decisions"), look: arg("look") }); console.log(process.argv.includes("--json") ? JSON.stringify(r, null, 1) : readable(r)); if (r.result && (r.result.missing_after_reading_back || !r.result.log_and_store_the_same)) process.exitCode = 1; }
  catch (e) { console.error("IMPORT STOPPED: " + (e instanceof Stop ? e.message : e?.code === "ELOG" ? "the log could not be written" : "error " + (e?.code ?? e?.name ?? ""))); process.exit(1); }
}
