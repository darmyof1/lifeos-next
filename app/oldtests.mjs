// oldtests.mjs : which lines of the old system are our own live tests? (handover 68, part A). Code only, no AI. Used by import.mjs.
//   node app/oldtests.mjs --answer "3, 5 to 9 are tests, the rest is real" --look <look-at-this.txt> [--decisions <file>]
// A test is certain (kept as a test, counted nowhere), or real, or not certain: then nothing is decided and it goes on ONE private list for him.
// He answers with the numbers of the list. What is kept of his answer is a checksum of each line and the word test or real, never the line; the real import uses it again.
// Prints counts only, never a line or a name.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { check as filter } from "./filter.mjs";
import { titleOf } from "../bus/src/ceo.js";

export const DECISIONS = path.join(os.homedir(), ".lifeos-decisions", "old-tests.json");   // beside the rehearsal, not in it: it outlives "delete"
export const keyOf = (file, text) => createHash("sha256").update(file + "\n" + text).digest("hex");
const words = (s) => (String(s ?? "").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).join(" "), FIRST_REAL = "20261114";   // the log of real requests in the public repo begins on 14 November 2026; before that day only invented data was allowed
const ID = /[a-z0-9][\w.]*(?:-[\w.]+)*-\d{8}-\d{3,}[\w-]*|\b\d{10}\.\d{6}\b|\bseed-[\w-]+/gi;
const OURS = /(?:^|[^\w-])(?:(?:loop|slack-h|handover-?|batch-?|scenario-?|rehearsal-?)\d+\w*-[\w-]+)/i, OURS_ID = /^(?:loop|slack-h|handover-?|batch-?|scenario-?|rehearsal-?|h(?=\d\d))\d+\w*-/i;
const MEDICAL = /\b(?:blood|eye|eyes|lab|urine|medical|drug|driving|allergy|hearing|pregnancy|covid|stress|water|road|emissions?|language|entrance|school)[ -]tests?\b/i;

// What the public repo of the old system knows: the IDs, the lines and the words of its files. It holds no real data; only its log of real requests names requests of his.
export function knownFrom(repo) {
  const out = { ids: new Set(), lines: new Set(), text: " " }, real = new Set(), parts = [];
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.name === ".git" || e.name === "node_modules" || e.isSymbolicLink()) continue; if (e.isDirectory()) { walk(p); continue; } if (!e.isFile()) continue;
    const b = fs.readFileSync(p); if (b.includes(0)) continue; const t = b.toString("utf8"), ids = (t.match(ID) ?? []).map((x) => x.toLowerCase()), to = /real-request/i.test(e.name) ? real : out.ids; for (const x of ids) to.add(x);
    for (const l of t.split(/\r?\n/)) { const w = words(l); if (w.length > 14 && w.split(" ").length > 3) out.lines.add(w); } parts.push(words(t)); } };
  walk(repo); for (const x of real) out.ids.delete(x); out.text += parts.join(" ") + " "; return out;
}
const day = (id) => { const s = /\d{10}(?=\.\d{6})/.exec(id); return s ? new Date(Number(s[0]) * 1000 - 4 * 3600000).toISOString().slice(0, 10).replaceAll("-", "") : /(?:^|-)(20\d{6})(?=-)/.exec(id)?.[1] ?? null; };
// the start of a cell without what stands before a name: a bullet, a date, "CLO - ", "purchase:"
const nameOf = (c) => String(c).trim().replace(/^[-*]\s+/, "").replace(/^"/, "").replace(/^\d{4}-\d\d-\d\d(?:[ T]\d\d:\d\d(?::\d\d)?)?\s*[\u2013\u2014:;,-]*\s*/, "").replace(/^[A-Z]{3} - /, "").replace(/^purchase\s*:\s*/i, "");
export const isTestFile = (rel) => /^test-/i.test(path.basename(rel));

// { is: "test" | "real" | "ask", guess, why }. rec: { file, text, heading, kind, item, old_id, run, follows }; ids: event and run IDs of tests that are certain
export function judge(rec, known = null, ids = null) {
  const t = rec.text, cells = t.split(/[|,\t]/), own = [rec.run, rec.old_id].filter(Boolean).map(String), ask = [], real = { is: "real" };
  if (isTestFile(rec.file)) return { is: "test", why: "its file is a test" };
  if (cells.some((c) => /^test-\w/i.test(nameOf(c)))) return { is: "test", why: "its name begins with test-" };
  if (own.some((x) => OURS_ID.test(x)) || OURS.test(t)) return { is: "test", why: "it has the number of one of our test runs" };
  if (rec.heading) return /\bsynthetic\b/i.test(t) ? { is: "test", why: "a heading over invented data" } : real;
  if (/(^|\/)topics\.md$|schema/i.test(rec.file)) return real;   // lists of lists, no records
  const mine = [...new Set([...own, ...(t.match(ID) ?? [])].map((x) => x.toLowerCase()))], open = known && mine.some((x) => known.ids.has(x)), w = words(t);
  if (known && w.length > 14 && known.lines.has(w) && rec.kind !== "text") return { is: "test", why: "the same line stands in our public test files" };
  if (open && mine.some((x) => x.startsWith("seed-"))) return { is: "test", why: "an invented first entry" };
  if (known && known.lines.has(w) && w.split(" ").length > 3) ask.push("the same line stands in our public files");
  if (open) ask.push("its number stands in the results of our tests");
  if (mine.some((x) => x.startsWith("seed-"))) ask.push("it was there from the start");
  if (ids && [...own, rec.follows].some((x) => x && ids.has(String(x).toLowerCase()))) ask.push("it belongs to a line that is a test");
  if (/\btest-\w/i.test(t)) ask.push("it speaks of a test- name");
  if (own.some((x) => { const d = day(x); return d && d < FIRST_REAL; })) ask.push("it was written before your first real request");
  const strong = ask.length; if (/\btest(?:s|ing|ed)?\b(?!-)/i.test(t) || /\bsynthetic\b/i.test(t)) ask.push("the word test");
  const n = words(titleOf(rec.item ?? "")); if (known && !ask.length && n.split(" ").length > 1 && known.text.includes(` ${n} `)) ask.push("its name is used in our public files");
  if (!ask.length) return real;
  return { is: "ask", guess: strong || (ask[0] === "the word test" && !MEDICAL.test(t)) ? "test" : "real", signs: ask.length, why: ask.join("; ") };
}
export const numbersOf = (rec) => [rec.run, rec.old_id].filter(Boolean).map((x) => String(x).toLowerCase());

// ---- the list for him
const write = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 }); const tmp = file + ".tmp"; fs.rmSync(tmp, { force: true }); fs.writeFileSync(tmp, text, { mode: 0o600 }); fs.renameSync(tmp, file); };
export function writeList(file, unsure, certain) {   // each: { file, text, date, guess, why }; the same line twice is one number
  const once = (l) => [...new Map(l.map((x) => [keyOf(x.file, x.text), x])).values()], a = once(unsure).sort((x, y) => (x.signs ?? 0) - (y.signs ?? 0) || (x.file < y.file ? -1 : x.file > y.file ? 1 : (x.date ?? "") < (y.date ?? "") ? -1 : 1)), b = once(certain), o = []; let n = 0;
  const show = (t) => { const s = t.replace(/;?\s*google=[\w-]+/g, ""); return filter(s).ok ? s.replace(/\s*\n\s*/g, " / ") : "(a private value stands in this line: look at it in the file)"; };
  const row = (x, guess) => { n += 1; o.push(`${String(n).padStart(4)}. ${x.date ?? "no date"}, ${x.file}`, `       ${show(x.text)}`, `       my guess: ${guess} (${x.why})`, ""); };
  o.push("OLD LINES THAT MAY BE TESTS. Only you read this list.", "", `Part 1: I am NOT certain about these ${a.length}. Say which are tests, for example:`, '       "3, 5 to 9 are tests, the rest is real"', "Say only numbers, no names.", ""); a.forEach((x) => row(x, x.guess));
  o.push(`Part 2: I take these ${b.length} for tests. Say nothing when that is right. If one is real, say its number:`, '       "' + (a.length + 1) + ' is real"', ""); b.forEach((x) => row(x, "test, certain"));
  write(file, o.join("\n") + "\n"); write(file + ".json", JSON.stringify({ unsure: a.length, keys: [...a, ...b].map((x) => keyOf(x.file, x.text)) })); return { unsure: a.length, certain: b.length };
}
export const readDecisions = (file) => { if (!file || !fs.existsSync(file)) return {}; const j = JSON.parse(fs.readFileSync(file, "utf8")); if (Object.entries(j).some(([k, v]) => !/^[0-9a-f]{64}$/.test(k) || !["test", "real"].includes(v))) throw new Error("the file with his decisions is damaged"); return j; };

// ---- his answer: only numbers and a few words. { is: Map(number -> test|real) } or { error }. unsure: the numbers of part 1 (what "the rest" and "all" mean); last: the last number of the list
export function readAnswer(said, unsure, last) {
  const s = String(said ?? "").toLowerCase().replace(/(\d)\s*(?:-|\u2013|to|until|through)\s*(?=\d)/g, "$1~").replace(/every ?thing else|all (?:the )?others?|the others?|others|remaining|(?:all )?(?:the )?rest/g, " rest ").replace(/\ball\b|every ?thing/g, " all ").replace(/\bnone\b/g, " all not ").replace(/\b(?:isn't|aren't|isnt|arent)\b/g, " not ").replace(/except(?: for)?|but not|besides/g, " except ");
  const tok = s.match(/\d+~\d+|\d+|[a-z']+|:/g) ?? [], one = new Map(), wide = { rest: null, all: null }, bad = (w) => ({ error: w }), OTHER = { test: "real", real: "test" };
  let group = [], label = null, ahead = null, not = false, but = null, lastWide = null;
  const put = (ns, v) => { for (const n of ns) { if (n === "rest" || n === "all") { if (wide[n] && wide[n] !== v) return false; wide[n] = v; lastWide = v; continue; } if (one.has(n) && one.get(n) !== v) return false; one.set(n, v); } return true; };
  for (let i = 0; i < tok.length; i++) { const x = tok[i];
    if (/^\d/.test(x)) { const [a, b = a] = x.split("~").map(Number); if (a > b || a < 1 || b > last) return bad(`the list has the numbers 1 to ${last}`); const ns = Array.from({ length: b - a + 1 }, (_, k) => a + k); if (but) { if (!put(ns, but)) return bad("a number is named twice"); } else if (ahead) { if (!put(ns, ahead)) return bad("a number is named twice"); } else group.push(...ns); continue; }
    if (x === "rest" || x === "all") { ahead = null; but = null; group.push(x); continue; }
    if (x === "not") { not = true; continue; }
    if (x === "except") { if (!lastWide) return bad("I do not understand it"); but = OTHER[lastWide]; ahead = null; continue; }
    if (/^(tests?|real)$/.test(x)) { label = x === "real" ? "real" : "test"; if (not) label = OTHER[label]; not = false; if (tok[i + 1] === ":") { if (group.length) return bad("I do not understand it"); ahead = label; but = null; i += 1; continue; } if (!group.length) { if (but) continue; return bad("no number stands before " + x); } if (!put(group, label)) return bad("a number is named twice"); group = []; ahead = null; but = null; continue; }
    if (!/^(is|are|a|an|and|the|my|as|well|also|line|lines|number|numbers|no|nr|ones?|please|entries|entry|records?|too|yes)$/.test(x)) return bad("I do not understand it"); }
  if (group.length || !(one.size || lastWide)) return bad("say which numbers are tests and which are real"); const w = wide.rest ?? wide.all; if (wide.rest && wide.all) return bad("I do not understand it");
  if (w) for (let n = 1; n <= unsure; n++) if (!one.has(n)) one.set(n, w); return { is: one };
}
export function applyAnswer({ answer, look, decisions = DECISIONS }) {
  const list = JSON.parse(fs.readFileSync(look + ".json", "utf8")), r = readAnswer(answer, list.unsure, list.keys.length); if (r.error) return r;
  const d = readDecisions(decisions); for (const [n, v] of r.is) d[list.keys[n - 1]] = v; write(decisions, JSON.stringify(d, null, 1) + "\n");
  const v = [...r.is.values()]; return { tests: v.filter((x) => x === "test").length, real: v.filter((x) => x === "real").length, open: Array.from({ length: list.unsure }, (_, i) => i + 1).filter((n) => !r.is.has(n)).length };
}
if (process.argv[1] && fileURLToPath(import.meta.url) === fs.realpathSync(process.argv[1])) {
  const arg = (n) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : undefined; };
  if (!arg("answer") || !arg("look")) { console.error('usage: node app/oldtests.mjs --answer "3, 5 to 9 are tests, the rest is real" --look <list> [--decisions <file>]'); process.exit(2); }
  try { const r = applyAnswer({ answer: arg("answer"), look: arg("look"), decisions: arg("decisions") }); if (r.error) { console.error("NOTHING CHANGED: " + r.error); process.exit(1); } console.log(`kept: ${r.tests} tests, ${r.real} real; still open: ${r.open}`); } catch (e) { console.error("NOTHING CHANGED: error " + (e?.code ?? e?.name ?? "")); process.exit(1); }
}
