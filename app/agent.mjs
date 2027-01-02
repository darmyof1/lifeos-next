// The LifeOS assistant: ONE agent in our own program on the event bus (version C of handover 58, chosen by the CEO). Scratch only.
// A message comes in with its channel and session; the program calls the model API, runs the tool calls (several per message work) against the bus code
// in this process, and returns ONE answer as JSON on stdout. The instruction text is app/INSTRUCTIONS.md.
// File reading is limited to <home>/workspaces/<owner>/state/<file>; nothing can be written except through the bus. The model key is read from the
// environment (OPENAI_API_KEY) and is never printed or stored.
// usage: echo "message" | node agent.mjs --home <loop1 folder> --channel health --session s1 --message-id m1 [--model gpt-6-luna]
import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { openStore } from "../bus/src/store.js";
import { createBus } from "../bus/src/bus.js";
import { TOOL_SPECS } from "../bus/src/toolspec.js";
import { makeChecker } from "../bus/src/checker.js";
import { check as filter, stoppedAnswer, KIND_WORDS, flat } from "./filter.mjs";
import { sameThing, thingOf } from "../bus/src/say.js";
import { OWN_FAULT, askWords } from "../bus/src/hiswords.js";
import { dayName, addDays, wordsIn } from "../bus/src/when.js";
import { parts as partsOf, withVoice, roleText, allowed, onlyKnownNumbers, oneNewSentence } from "./voice.mjs";
import { requestIds, lastSaves, lastIds } from "./back.mjs";
import { worthNote, currencyWord } from "../bus/src/currency.js";
import { lostNumbers, notSavedYet, tellLost, CANNOT_REMIND, nameOf } from "./mind.mjs";
import { ideaFor, DOCTOR } from "./ideas.mjs";
import { beforeModel, cleanOwn, requestInstead, offerYes } from "./program.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const AGENT = "coo";                       // the bus knows the one agent as the COO: it may publish for every owner
const TYPES = ["record.logged", "purchase.recorded", "budget.set", "calendar.requested", "question.asked", "owner.changed", "ceo.asked", "topic.created", "topic.field_added", "record.takenback", "setting.changed"];   // an alert is raised by code only (ideas.mjs)
const PRICES = {   // USD per million tokens, from OpenAI's price page, 2026-12-30
  "gpt-6-luna": { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 }, "gpt-6.1-terra": { input: 1, output: 5, cacheRead: 0.05, cacheWrite: 1.25 }, "gpt-6.2-sol": { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 } };
const HISTORY = 12, ROUNDS = 12, TRIES = 3, BACKOFF = (process.env.C_BACKOFF_MS ?? "0,2000,5000").split(",").map(Number);   // C_BACKOFF_MS is for the tests

const arg = (n, d = null) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : d; };
const model = arg("model", process.env.C_MODEL || "gpt-6-luna"), effort = process.env.C_EFFORT || null, PRICE = PRICES[model], baseUrl = process.env.OPENAI_BASE_URL || "https://api.openai.com/v1";
if (!PRICE) throw new Error(`no price is known for the model ${model}: the daily limit would count wrong`);

// ---- the instruction text (one file)
// a total for a time that does not hold everything: the program says it when the answer gives money and does not say it (handover 68)
const SMALL = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split(" ");
export function notCountedLine(results, reply) {
  const t = results.flatMap((r) => (r && typeof r === "object" ? [r.tell_ceo && r.not_counted ? r : null, r.money?.not_counted ? r.money : null, ...(r.budgets ?? []).map((b) => (b.not_counted ? b : null))] : [])).filter(Boolean).at(-1); if (!t || !/\b(?:DOP|USD|EUR|pesos|dollars|spent|purchases?)\b|\$/i.test(reply)) return "";
  return Object.entries(t.not_counted).every(([k, n]) => new RegExp(`\\b(?:${n}|${SMALL[n] ?? n})\\b`, "i").test(reply) && (k === "without_a_date" ? /\bdate/i : /\bcurrency/i).test(reply)) ? "" : t.tell_ceo;
}
export const asksForTests = (message) => /\btest(?:s|ing)\b|\btest-|\btest (?:records?|items?|entr(?:y|ies)|lines?|purchases?|data|runs?)\b/i.test(message ?? "");
export const instructions = () => fs.readFileSync(path.join(HERE, "INSTRUCTIONS.md"), "utf8");

// ---- the tools: the three bus tools (one shared definition) and a read tool limited to the state folders
const READ_SPEC = { name: "read", description: "Read one file under the state folder, for example clo/state/lifestyle.md. Of a long file it shows only the first and the newest lines; use bus_read search for the rest. Nothing else can be read or written.", parameters: { type: "object", properties: { path: { type: "string", description: "owner/state/file" } }, required: ["path"], additionalProperties: false } };
export const toolDefs = () => [TOOL_SPECS.bus_publish, TOOL_SPECS.bus_read, TOOL_SPECS.bus_finish, READ_SPEC].map((t) => ({ type: "function", name: t.name, description: t.description, parameters: t.parameters }));
// A long file: its first lines and its newest ones, whole lines only, and it is said that the middle is not there.
function shown(buf, max = 20000, head = 1500) {
  if (buf.includes(0)) return { ok: false, error: "this file is no text" }; const s = buf.toString("utf8"); if (s.length <= max) return { ok: true, text: s };
  const a = s.slice(0, s.lastIndexOf("\n", head) + 1), from = s.length - (max - head), b = s.slice(from), nl = b.indexOf("\n"), tail = nl >= 0 && nl < b.length - 1 ? b.slice(nl + 1) : b, gone = s.slice(a.length, s.length - tail.length).split("\n").length - 1;
  return { ok: true, cut: `long file: only the first and the newest lines are shown, ${gone} lines between them are not; find those with bus_read search`, text: `${a}[... ${gone} lines not shown ...]\n${tail}` };
}
export function readState(rootDir, p) {
  const rel = path.normalize(String(p ?? "")).replace(/^\.?\/+/, "");
  if (!/^(coo|cos|cho|cfo|clo)\/state\/[A-Za-z0-9._-]+$/.test(rel)) return { ok: false, error: "only files under <owner>/state/ can be read" };
  const full = path.join(rootDir, rel);
  try { const real = fs.realpathSync(full); if (!real.startsWith(fs.realpathSync(rootDir) + path.sep)) return { ok: false, error: "outside the state folder" }; return shown(fs.readFileSync(real)); }
  catch { return { ok: false, error: "no such file" }; }
}

// ---- the date: made by code on every turn, in AST (America/Santo_Domingo), never taken from the machine's own zone (UTC on the VM)
const clock = () => (process.env.C_NOW ? Date.parse(process.env.C_NOW) : Date.now());   // C_NOW fixes the clock in the tests
export function nowLine(ms) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/Santo_Domingo", weekday: "long", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  const day = `${p.year}-${p.month}-${p.day}`, week = (first, step) => Array.from({ length: 7 }, (_, i) => addDays(day, first + i * step)).map((d) => `${dayName(d).slice(0, 3)} ${d}`).join(", "), coming = week(1, 1), past = week(-1, -1), monday = -((new Date(day + "T12:00:00Z").getUTCDay() + 6) % 7);
  return `Now: ${p.weekday} ${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute} AST (America/Santo_Domingo). Coming: tomorrow ${coming}. Past: yesterday ${past}. Last week: ${week(monday - 7, 1)}.`;
}

// ---- history: the last messages of a thread (or of the channel when there is no thread), kept in SQLite
export function openHistory(home) {
  const db = new DatabaseSync(path.join(home, "c-history.sqlite"));
  db.exec("pragma busy_timeout = 15000");   // the backup holds a lock for a moment
  db.exec("create table if not exists msgs (id integer primary key autoincrement, scope text not null, role text not null, content text not null, ts integer not null)");
  // his very next message after a delete question (and only that one, also when it is done again) sees the question
  db.exec("create table if not exists asked (k integer primary key, v text not null)");
  const setAsked = (v) => (v ? db.prepare("insert into asked (k, v) values (1,?) on conflict(k) do update set v = excluded.v").run(JSON.stringify(v)) : db.prepare("delete from asked where k = 1").run());
  const pending = () => { const r = db.prepare("select v from asked where k = 2").get(), v = r ? JSON.parse(r.v) : null; return v && Date.now() - v.ts < 86400000 ? v : null; };   // a change he was asked about and has not answered
  const setPending = (v) => (v ? db.prepare("insert into asked (k, v) values (2,?) on conflict(k) do update set v = excluded.v").run(JSON.stringify({ ...v, ts: Date.now() })) : db.prepare("delete from asked where k = 2").run());
  const asked = (messageId) => { const r = db.prepare("select v from asked where k = 1").get(); if (!r) return null; const v = JSON.parse(r.v); if (v.seen && v.seen !== messageId) { setAsked(null); return null; } setAsked({ ...v, seen: messageId ?? "-" }); return v; };
  // a record he began and that still lacks something ("Watched Arrow"): what he said of it, for one hour, in the same conversation
  const draft = (scope) => { const r = db.prepare("select v from asked where k = 3").get(), v = r ? JSON.parse(r.v) : null; return v && v.scope === scope && Date.now() - v.ts < 3600000 ? v : null; };
  const setDraft = (v) => (v ? db.prepare("insert into asked (k, v) values (3,?) on conflict(k) do update set v = excluded.v").run(JSON.stringify({ ...v, ts: Date.now() })) : db.prepare("delete from asked where k = 3").run());
  // his last messages of a conversation and what was saved from each (IDs only), for a short time: "undo that", "sorry, I meant 860", "was that saved?" (handover 65)
  db.exec("create table if not exists kept (id integer primary key autoincrement, scope text not null, message text, content text not null, ids text not null, ts integer not null)");
  const keep = (scope, message, content, ids, ts) => { db.prepare("delete from kept where scope = ? and message = ?").run(scope, message); db.prepare("insert into kept (scope, message, content, ids, ts) values (?,?,?,?,?)").run(scope, message, filter(content).ok ? content.slice(0, 400) : "", JSON.stringify(ids), ts); db.prepare("delete from kept where ts < ? or (scope = ? and id not in (select id from kept where scope = ? order by id desc limit 12))").run(ts - 7 * 86400000, scope, scope); };
  const recent = (scope, message) => db.prepare("select * from kept where scope = ? and message is not ? order by id desc limit 12").all(scope, message).map((r) => ({ text: r.content, ids: JSON.parse(r.ids), ts: r.ts }));
  return { keep, recent, draft, setDraft, asked, setAsked, pending, setPending, last: (scope) => db.prepare("select role, content from (select id, role, content from msgs where scope = ? order by id desc limit ?) order by id").all(scope, HISTORY),
           add: (scope, role, content) => filter(content).ok && db.prepare("insert into msgs (scope, role, content, ts) values (?,?,?,?)").run(scope, role, content, Date.now()), close: () => db.close() };
}

// ---- the model call: retried; after the last try the caller says that nothing (more) was recorded
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// the last gate (handover 61): every text of the call goes through the filter; one hit and the call is not made. Not looked at: the model's own encrypted reasoning.
const asText = (s) => { try { const v = JSON.parse(s); return v && typeof v === "object" ? flat(v) : String(s); } catch { return String(s ?? ""); } };
const textsOf = (body) => [body.instructions ?? "", flat(body.tools ?? []), ...(body.input ?? []).flatMap((x) => [x.arguments, x.output, ...(Array.isArray(x.content) ? x.content.map((c) => c.text) : [x.content]), ...(x.summary ?? []).map((c) => c.text)]).filter((t) => t !== undefined && t !== null).map(asText)];
// an old record that holds such a value is left out of what the model sees, the others stay. Returns { value, left }.
export function leaveOut(v) {
  if (filter(typeof v === "string" ? asText(v) : v).ok) return { value: v, left: 0 };
  if (typeof v === "string") { const ls = v.split("\n"), keep = ls.filter((l) => filter(l).ok), text = keep.join("\n"); if (ls.length > 1 && filter(text).ok) return { value: text, left: ls.length - keep.length };
    const good = []; for (const l of keep) if (filter([...good.slice(-6), l].join("\n")).ok) good.push(l);   // a value that goes over two lines: only the line that completes it is taken away, not the whole file
    return good.length > 1 && filter(good.join("\n")).ok ? { value: good.join("\n"), left: ls.length - good.length } : { value: "", left: Math.max(1, ls.length - keep.length) }; }
  if (Array.isArray(v)) { const keep = v.filter((x) => filter(x).ok); if (filter(keep).ok) return { value: keep, left: v.length - keep.length };
    // only all together they look like something private: the longest start that passes, without the entry that breaks it, and so on (handover 67). When that needs more than 20 steps, nothing goes out.
    let good = keep; for (let n = 0; n < 20 && !filter(good).ok; n++) { let lo = 0, hi = good.length; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (filter(good.slice(0, m)).ok) lo = m; else hi = m; } good = good.filter((_, i) => i !== hi - 1); }
    return filter(good).ok ? { value: good, left: v.length - good.length } : { value: [], left: v.length }; }
  let left = 0; const out = {};
  for (const [k, x] of Object.entries(v)) { if (x && typeof x === "object" || (typeof x === "string" && x.includes("\n"))) { const r = leaveOut(x); out[k] = r.value; left += r.left; } else out[k] = x; }
  return filter(out).ok ? { value: out, left } : { value: { ok: true }, left: left + 1 };
}
const leftLine = (n) => (n === 1 ? "One record was left out: it looks like it holds a private number, password or key." : `${n} records were left out: they look like they hold a private number, password or key.`);
async function callModel(body) {
  let last = "";
  if (textsOf(body).some((t) => !filter(t).ok)) return { ok: false, error: "filter", stopped: true };
  for (let i = 0; i < TRIES; i++) {
    if (BACKOFF[i]) await sleep(BACKOFF[i]);
    try {
      const res = await fetch(baseUrl + "/responses", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + process.env.OPENAI_API_KEY }, body: JSON.stringify({ model, ...(effort ? { reasoning: { effort } } : {}), ...body }), signal: AbortSignal.timeout(120000) });
      if (res.ok) return { ok: true, body: await res.json() };
      last = "http " + res.status; if (res.status < 429 && res.status !== 408) break;   // a 4xx other than 408/429 will not get better
    } catch (e) { last = String(e.name || "error"); }
  }
  return { ok: false, error: last };
}
// one small question to the model without tools: his words are data in it (the desk of the CIO sorts his message with it, handover 71)
export async function smallCall(system, text, budget = null) { if (budget && !budget.ok()) return null; const c = await callModel({ instructions: system, input: [{ role: "user", content: text }], store: false }); if (!c.ok) return null; budget?.add(costOf(c.body.usage)); return (c.body.output ?? []).filter((x) => x.type === "message").flatMap((x) => x.content ?? []).map((x) => x.text ?? "").join(""); }
const costOf = (u) => { const c = u?.input_tokens_details?.cached_tokens ?? 0, w = u?.input_tokens_details?.cache_write_tokens ?? 0, i = Math.max(0, (u?.input_tokens ?? 0) - c - w), o = u?.output_tokens ?? 0;
  return (i * PRICE.input + o * PRICE.output + c * PRICE.cacheRead + w * PRICE.cacheWrite) / 1e6; };

// ---- the lines under the answer (59 point 4): one per stored or refused event, from the bus's read-back result; the model's own such lines are dropped
function addSay(says, say, log = () => {}) {
  if (!say) return;
  if (say.left && says.some((s) => !s.saved && !s.left && s.thing?.name.some((w) => say.thing.words.includes(w)))) return;   // he already reads what is missing for it
  const price = (a, b) => a.saved === false && a.thing?.paid && /how much was it/.test(a.text) && !b.thing?.paid;   // he bought it and the price is missing: a record of the same thing in a list does not answer that
  const same = (x) => !price(x, say) && (x.thing?.words.length && say.thing?.words.length ? sameThing(x.thing, say.thing) : x.key === say.key);
  let hidden = 0; for (let i = says.length - 1; i >= 0; i--) if (!says[i].saved && !says[i].confirm && (!says[i].which || says[i].day) && (same(says[i]) || (!say.saved && says[i].key === say.key))) { says.splice(i, 1); hidden += 1; }   // a refusal the agent then put right, or an earlier refusal of the same thing
  if (say.saved === false && !say.confirm && !say.which && !say.missing && says.some((s) => s.saved && !s.ask && !price(say, s) && sameThing(s.thing, say.thing))) { log("a second try was refused after the first was saved"); return; }
  if (say.saved) for (let i = says.length - 1; i >= 0; i--) if (!says[i].saved && (says[i].text.includes(OWN_FAULT) || says[i].thing?.planned) && says[i].thing?.name.length && says[i].thing.name.every((w) => say.text.toLowerCase().includes(w))) { says.splice(i, 1); hidden += 1; }   // tried in a wrong way, then saved: only the last is said
  if (say.saved) for (let i = says.length - 1; i >= 0; i--) if (says[i].period && says[i].thing?.name.some((w) => say.thing?.name.includes(w))) { says.splice(i, 1); hidden += 1; }   // a budget that was a planned purchase after all: no question for its period
  if (say.saved && say.key.startsWith("take|")) for (let i = says.length - 1; i >= 0; i--) if (says[i].same) { says.splice(i, 1); hidden += 1; }   // a correction that changed nothing, then taken back
  if (hidden) log(`${hidden} refused ${hidden === 1 ? "try" : "tries"} put right in the same message`);
  if (says.some((s) => (say.id && s.id === say.id && s.saved) || s.text === say.text)) return;   // one line per event
  says.push(say);
}
export function compose(text, says, message, file = false, asks = false) {   // asks: the model said that his message also asks something
  let { own } = cleanOwn(text, says, asks, file);
  if (says.some((s) => s.missing) && says.some((s) => s.saved && !s.ask)) {   // partly saved: what is saved first, then ONE question, no "Not saved" line for the part he is asked about
    const open = says.filter((s) => s.missing), q = own.split(/(?<=[.!?])\s+|\n/).find((x) => x.endsWith("?")) ?? askWords(open[0].missing);
    const kept = says.filter((s) => !s.missing).map((s) => s.text), not = notSavedYet(message, kept), about = open[0].about && !kept.some((k) => /^Not saved/.test(k) || k.toLowerCase().includes(open[0].about.toLowerCase())) ? `Not saved yet: ${open[0].about}. ` : ""; return [...kept, not ? `${not} ${askWords(open[0].missing)}` : about + q].join("\n");
  }
  if (says.length && says.every((s) => s.saved && !s.ask) && /\?\s*$/.test(own) && !asks) { const not = notSavedYet(message, says.map((s) => s.text)); if (not) return [...says.map((s) => s.text), `${not} ${own}`].join("\n"); }   // what still waits for his answer (handover 71)
  if (says.length && /^(ok|okay|done|noted)[.!]?$/i.test(own)) own = "";
  const claims = /^(recorded|saved|logged|added|noted)\b|\bI(?:'ve| have)? (recorded|saved|logged|added)\b/i.test(own) && !says.some((s) => s.saved) && !asks;
  return [own, ...says.map((s) => s.text), ...(claims ? ["Nothing new was saved from this message."] : [])].filter(Boolean).join("\n");
}

const REMARK = { inbox: "Heard. One of those days.", health: "I hear you. Some days are like that.", life: "I hear you. That sounds like a lot.", money: "I hear you. That adds up.", calendar: "I hear you. One thing at a time." };   // only when the model gives no sentence twice
const FILE_NOTE = "A picture or file came with this message. You cannot see it. Record only what his words say. Never ask him to send or upload it.";
const NO_PICTURES = "I can't see pictures yet.";
// ---- one turn: messages in, tool calls run, ONE answer out
export async function runTurn({ log = () => {}, bus, hist, root, scope, sessionKey, text, system, notes = [], ceoMessage = null, budget = null, redo = null, pre = null, file = false, waiting = null, draft = null, scopeChannel = "inbox", known = null, last = null, wrote = null }) {
  const asks = () => !!out.asks;   // the model says itself that his message also asks something (handover 76)
  const out = { reply: "", cost: 0, calls: 0, tokens: { input: 0, output: 0, cached: 0 }, tools: [], says: [...(pre?.says ?? [])], error: null, ask: null, own: "", draft };
  const results = [], news = []; let looked = false, again_ = false, human_ = false, left_ = null, ended_ = false, q_left = false, lost_ = null;   // what the tools gave in this turn: the numbers he may be told, and what is news to him
  let other = false;   // something in this answer besides a delete question asks him
  const earlier = hist.last(scope), clean = earlier.filter((m) => filter(m.content).ok); let left = earlier.length - clean.length;
  if (known) results.push(known);
  const finish = (reply) => (left ? `${reply}\n${leftLine(left)}`.trim() : reply);
  let input = [...clean.map((m) => ({ role: m.role, content: m.content })), { role: "user", content: `${nowLine(wrote ?? clock())}\n${text}${pre?.note ? "\n(" + pre.note + ")" : ""}${[known, ...notes].filter(Boolean).map((x) => "\n(" + x + ")").join("")}${file ? "\n(" + FILE_NOTE + ")" : ""}` }];
  const tools = toolDefs();
  // his own words in this conversation, for the checks on what the agent claims he said; a woken agent (no message) has none
  const ceoWords = ceoMessage === null ? [] : [...clean.filter((m) => m.role === "user").map((m) => m.content.replace(/^Channel: \w+\n/, "")), ceoMessage];
  for (let round = 0; round < ROUNDS; round++) {
    if (budget && !budget.ok()) {   // the service's daily limit (Part 2)
      out.error = "daily limit"; out.reply = compose(out.says.some((s) => s.saved) ? "Daily limit reached. Only what is listed below was saved." : "Daily limit reached, not saved.", out.says, ceoMessage); return out;
    }
    const r = await callModel({ instructions: system, input, tools, store: false });   // 59 point 5: nothing is kept as a stored response; the turn's items are sent again by us
    if (r.stopped) {
      out.error = "filter"; const saved = out.says.some((s) => s.saved);
      out.reply = compose(`I could not answer: something that belongs to this looks private, so nothing was sent to the AI.${saved ? "" : " Nothing was saved."}`, out.says, ceoMessage); return out;
    }
    if (!r.ok) {
      out.error = "model call failed after " + TRIES + " tries (" + r.error + ")";
      out.reply = out.says.some((s) => s.saved) ? compose("I could not finish: the model did not answer. Only what is listed below was saved.", out.says, ceoMessage) : compose("I could not finish: the model did not answer. Nothing was recorded.", out.says, ceoMessage);
      return out;
    }
    out.calls += 1; const u = r.body.usage; out.cost += costOf(u); budget?.add(costOf(u)); out.tokens.input += u?.input_tokens ?? 0; out.tokens.output += u?.output_tokens ?? 0; out.tokens.cached += u?.input_tokens_details?.cached_tokens ?? 0;
    const items = r.body.output ?? [], calls = items.filter((x) => x.type === "function_call");
    if (!calls.length) {
      let said_ = items.filter((x) => x.type === "message").flatMap((x) => x.content ?? []).map((c) => c.text ?? "").join(""); if (left_?.said) { if (left_.tools === out.tools.length) said_ = left_.said; left_ = { asked: true }; }   // the program only asked what is left: his answer is the one from before
      const c = cleanOwn(said_, out.says, asks());
      if (c.approval && ceoMessage !== null && !out.says.some((s) => s.del)) addSay(out.says, await requestInstead({ bus, root, sessionKey, message: ceoMessage, modelText: said_, ceoWords }));
      const y = offerYes({ says: out.says, own: cleanOwn(said_, out.says, asks()).own, root, other, message: ceoMessage });
      let own = y.ask?.kind === "deleteall" ? "" : cleanOwn(said_, out.says, asks(), file).own;
      if (ceoMessage !== null && !file && !pre && !lost_ && !out.error && round < ROUNDS - 1 && out.says.length && out.says.every((s) => s.saved && s.id && !s.ask && !s.del) && !/\?/.test(own) && !asks()) {
        const ids = out.says.map((s) => s.id), l = lostNumbers(ceoMessage, partsOf(ceoMessage).nums, ids.map((i) => bus.store.get(i)).filter(Boolean)); if (l.length) { lost_ = ids; input.push(...items, { role: "user", content: tellLost(l) }); continue; }
      }
      if (ceoMessage !== null && !file && !pre && !lost_ && !left_ && !ended_ && round < ROUNDS - 1 && (!out.tools.some((t) => t === "bus_publish" || t === "bus_finish") || (/\?/.test(own) && !asks() && !out.says.some((s) => !s.saved)))) {   // the model says which facts it did not save; no pattern looks for them (handover 78, A3)
        left_ = { said: said_, tools: out.tools.length }; input.push(...items, { role: "user", content: "(The program, not him: you did not say what is left. Look at his message again. Does it tell a fact that no call saved (something he did, felt, paid, measured, a task, something he or a pet needs, or an appointment)? If you can save it now, do. Did he say not to save what you saved a message ago? Take it back. Else call bus_finish with not_saved: his own words for it, also when you ask him about it. No fact is left: not_saved empty. Then give your answer again. He does not see this note: never answer it.)" }); continue;
      }
      if (ceoMessage !== null && !file && !pre && !human_ && (!own || /^(ok|okay|done|noted)[.!]?$/i.test(own)) && !asks() && round < ROUNDS - 1 && out.says.length && out.says.every((s) => s.left)) { human_ = true; input.push(...items, { role: "user", content: "(The program, not him: he would read only that it is not saved. Do you need something from him to save it? Ask that one question. Else answer him with ONE short human sentence. Not OK. He does not see this note.)" }); continue; }
      if (ceoMessage !== null && !file && !pre && !q_left && !out.says.length && ended_ && /\?/.test(own) && !/\?/.test(ceoMessage) && !asks() && !out.tools.length && round < ROUNDS - 1) { q_left = true; ended_ = false; left_ = { said: said_, tools: 0 }; input.push(...items, { role: "user", content: "(The program, not him: you ask him something, but you said that nothing is left. Is your question about a fact, a task or an appointment in his message? Then it is not saved yet: bus_finish with not_saved, his own words for it. Else not_saved empty. He does not see this note.)" }); continue; }
      const nothing = ceoMessage !== null && !file && !pre && !out.says.length && !out.tools.some((t) => t === "bus_publish" || t === "bus_finish") && (!own || /^\W*(ok|okay|done|noted|got it|understood)\W*$/i.test(own));
      if (nothing && !human_ && round < ROUNDS - 1) { human_ = true; input.push(...items, { role: "user", content: "(The program, not him: nothing was saved. Is it a fact, a task or an order after all? Then do it now. Is it only a remark? Answer him with ONE short human sentence in your voice. Not OK, no advice he did not ask for.)" }); continue; }
      if (nothing) own = REMARK[scopeChannel] ?? REMARK.inbox;
      try { if (ceoMessage !== null && own && !/^(ok|okay|done|noted)[.!]?$/i.test(own)) {
        const plainFact = out.says.some((s) => s.saved && !s.ask) && out.says.every((s) => s.saved) && !other && !asks() && !own.includes("?");
        const seen = onlyKnownNumbers(own, allowed(results, [...ceoWords, ...out.says.map((s) => s.text)], clock()));   // a number that stands in no result of this turn and not in his words is not sent
        if (seen.bad.length && !plainFact && !again_ && round < ROUNDS - 1) {
          again_ = true; input.push(...items, { role: "user", content: `(The program, not him: ${seen.bad.join(", ")} stands in no result of this turn and not in his message, so your answer was not sent. Look it up with bus_read (numbers, spent, budget, calendar, search), or answer again without it. Never count, add or convert yourself.)` }); continue;
        }
        own = plainFact ? oneNewSentence(seen.text, ceoMessage, news) : seen.text;
        if (!plainFact && seen.bad.length && (asks() || !out.says.length)) own = own ? `${own} (I left out a number that I could not check.)` : out.says.length ? "" : looked ? "I found records, but I could not check the numbers of my answer, so I do not send it. Ask me again, or in other words." : "I have no number for that in your records, so I give you none.";
      } } catch (e) { log("a voice failed"); own = out.says.length ? "" : "I could not check my answer against your records, so I do not send it."; }   // a fault here never hides what was saved
      { const more = own ? notCountedLine(news, own) : ""; if (more) own = `${own} ${more}`; } out.own = own; out.found = looked; out.says = y.says; out.ask = y.ask; out.other = other; out.reply = finish(compose(own || (out.says.length ? "" : said_ && !own ? "OK" : ""), out.says, ceoMessage, file, ceoMessage === null ? undefined : asks())); return out;
    }
    input.push(...items);   // the model's own items (reasoning comes encrypted when store is false), then the results
    // among the publishes of one answer the purchases run first, so a record of the same thing is seen as that purchase; the other calls keep their place
    const later = (tc) => (/"purchase\.recorded"/.test(tc.arguments ?? "") ? 0 : 1), pubs = calls.filter((tc) => tc.name === "bus_publish").sort((a, b) => later(a) - later(b));
    for (const tc of calls.map((c) => (c.name === "bus_publish" ? pubs.shift() : c))) {
      const name = tc.name; let args = {}; let result;
      try { args = JSON.parse(tc.arguments || "{}"); } catch { result = { ok: false, error: "the tool arguments were not valid JSON" }; }
      if (!(name === "bus_finish" && !args.event_id)) out.tools.push(name);
      if (name === "bus_publish" && args.type === "ceo.asked" && args.pending?.type === "purchase.recorded" && ceoMessage !== null && Array.isArray(args.options) && args.options.length > 1 && args.options.every((o) => currencyWord(o))) args = { ...args.pending, currency_doubt: true };   // the currency is asked by code, once
      if (!result) {
        try {
          if (name === "bus_publish" && pre?.ids?.has(args.delete_of)) result = { ok: true, note: "the program already handled this" };
          else if (name === "bus_publish") { const { say, ...rest } = await bus.publish(AGENT, args, { sessionKey, ceoMessage, ceoWords, redo, draft, last, ...(wrote ? { wrote } : {}) });
            if (rest.ok || rest.covered || say) for (const k of ["asks", "feels", "reminder"]) if (args[k] && args[k] !== "none") out[k] = args[k];
            if (args.type === "record.logged") { if (rest.missing && rest.given && Object.keys(rest.given).length) out.draft = { owner: args.owner, topic: args.topic, values: { ...(out.draft && out.draft.topic === args.topic ? out.draft.values : {}), ...rest.given }, ...(rest.given_day ?? (out.draft && out.draft.topic === args.topic && out.draft.day ? { day: out.draft.day, day_words: out.draft.day_words } : {})), ...(rest.ask_vehicle ? { vehicle: true } : {}) }; else if (rest.ok && out.draft && out.draft.topic === args.topic) out.draft = null; delete rest.given; delete rest.given_day; delete rest.ask_vehicle; }
            if (lost_ && say?.saved && rest.ok && args.type === "record.logged") { const n = bus.store.get(rest.event_id), first = lost_.map((i) => bus.store.get(i)).find((e) => n && e && e.id !== n.id && e.type === n.type && e.fields.owner === n.fields.owner && (e.fields.topic ?? "") === (n.fields.topic ?? "") && String(nameOf(e)).toLowerCase() === String(nameOf(n)).toLowerCase() && !bus.store.gone().has(e.id));   // the fuller record takes the place of the first
              if (first) { await bus.publish(AGENT, { type: "record.takenback", follows: first.id }, { sessionKey, confirmed: true }); out.says = out.says.filter((s) => s.id !== first.id); } }
            if (rest.last_time) news.push(rest.last_time); addSay(out.says, say?.unit || say?.currency ? { ...say, params: { ...args, ...(rest.day ? { day: rest.day } : {}) } } : say, log); if (args.type === "ceo.asked" || rest.proposal || rest.reaction) other = true; result = rest; }
          else if (name === "bus_read") { result = args.view === "purchases" ? { ok: false, error: "unknown view" } : bus.read(AGENT, args.include_tests && !asksForTests(ceoMessage) ? { ...args, include_tests: false } : args); if (!["open", "topics"].includes(args.view)) { news.push(result); if (result.ok && (result.count || result.found || ["week", "month"].includes(args.view) || result.entries?.length || result.budgets?.length)) looked = true; } }
          else if (name === "bus_finish" && !args.event_id) { ended_ = true; const l = [].concat(args.not_saved ?? []).map((x) => String(x).trim().replace(/\s+/g, " ").slice(0, 160)).filter(Boolean), his = l.filter((x) => ceoMessage !== null && !x.endsWith("?") && wordsIn(x, [ceoMessage])); for (const x of his) addSay(out.says, { saved: false, key: "left|" + x.toLowerCase(), left: true, text: `Not saved: ${x.replace(/[.!]+$/, "")}`, thing: thingOf({ type: "record.logged", note: x }) }, log); result = his.length === l.length ? { ok: true, tell_agent: his.length ? "He reads these words automatically, do not repeat them. Do you need something from him to save it? Then your answer is that ONE question, never OK." : undefined } : { ok: false, error: "not_saved must be copied from his message, as he wrote it; a question is no fact" }; }
          else if (name === "bus_finish") { const it = bus.openItems().find((x) => x.event_id === args.event_id); if (it) { const { say, ...rest } = await bus.publish(AGENT, { type: "record.logged", owner: "cos", item: it.item, status: "done", his_words: args.his_words, sure: args.sure }, { sessionKey, ceoMessage, ceoWords, redo, last }); addSay(out.says, say, log); result = rest; } else result = bus.finish(AGENT, args); }
          else if (name === "read") { result = readState(root, args.path); if (result.ok) { const [a, , f] = path.normalize(String(args.path)).replace(/^\.?\/+/, "").split("/"); result.text = bus.visibleText(a, f, result.text); news.push(result.text); looked = true; } }
          else result = { ok: false, error: "unknown tool" };
        } catch { result = { ok: false, error: "the tool failed" }; }
      }
      const seen = leaveOut(result); if (seen.left) { left += seen.left; result = { ...seen.value, left_out: `${seen.left} left out: they hold something private. He is told so automatically.` }; }
      results.push(result);
      input.push({ type: "function_call_output", call_id: tc.call_id, output: JSON.stringify(result).slice(0, 30000) });
    }
  }
  out.error = "too many tool rounds"; out.reply = compose(out.says.some((s) => s.saved) ? "I could not finish. Only what is listed below was saved." : "I could not finish. Nothing was recorded.", out.says, ceoMessage); return out;
}

// ---- main
const alerter = (command) => (command ? async (t) => { try { execFile(command, ["LifeOS", t], { timeout: 15000 }, () => {}).unref?.(); } catch { /* an alert never blocks */ } } : null);
const compared = new Map();   // folder -> the day (AST) of the last comparison of the log with the database: at every start of the program, then once a day
async function compareDaily(home, bus, log) {
  const today = new Date(clock() - 4 * 3600000).toISOString().slice(0, 10); if (compared.get(home) === today) return null;
  const c = await bus.compare(log); compared.set(home, today); return c;
}
const storage = (e) => e?.code === "ELOG" || String(e?.code ?? "").startsWith("ERR_SQLITE");   // the disk, not the program: the bus has given its one alert
export async function check(home, alertCommand = process.env.BUS_ALERT_COMMAND, log = () => {}) {   // the service's own 15-second check (a timer or cron runs it): complete half-written events, then look for lost, doubled or changed lines
  const busDir = path.join(home, "bus"), store = openStore(path.join(busDir, "bus.sqlite"), { logDir: path.join(busDir, "log") });
  const alert = alerter(alertCommand); let counts = null;
  const checker = makeChecker({ run: async () => { try { await bus.recover(); await bus.verify(); counts = await compareDaily(home, bus, log); } catch (e) { if (!storage(e)) throw e; } }, alert, log });
  const bus = createBus({ store, root: path.join(home, "workspaces"), wake: async () => ({ ok: false }), alert, allowedTypes: TYPES, notify: async (n) => { fs.appendFileSync(process.env.BUS_NOTIFY_RECORD || path.join(busDir, "notices.jsonl"), JSON.stringify({ time: new Date().toISOString(), event_id: n.event_id, text: n.text }) + "\n"); return { ok: true }; } });
  await checker.tick(); store.close(); return counts;
}
// ---- one message of the CEO from start to end: used by the command line below and by the service
export async function handle({ home, channel = "inbox", session = null, messageId = null, text, budget = null, redo = null, file = false, wrote = null, alertCommand = process.env.BUS_ALERT_COMMAND, log = () => {} }) {
  const t_ = clock(), dayAt = (ms) => new Date(ms - 4 * 3600000).toISOString().slice(0, 10); if (!(wrote <= t_ && t_ - wrote < 7 * 86400000 && dayAt(wrote) !== dayAt(t_))) wrote = null;   // written on a day before this one: "today" is the day he wrote it (handover 77)
  const root = path.join(home, "workspaces"), busDir = path.join(home, "bus"); fs.mkdirSync(busDir, { recursive: true });
  // the filter comes first: a stopped message is written nowhere and sent nowhere; it also ends an open question, so a later yes is not about an old delete
  const seen = filter(text); if (!seen.ok) { const reply = stoppedAnswer(seen.kind); closeQuestions(home, session ?? channel, reply); return { reply, stopped: seen.kind, cost: 0, calls: 0, tokens: { input: 0, output: 0, cached: 0 }, tools: [], says: [], ask: null, error: null, secs: 0 }; }
  let store, hist;
  try { store = openStore(path.join(busDir, "bus.sqlite"), { logDir: path.join(busDir, "log"), ...(process.env.C_NOW ? { now: clock } : {}) }); hist = openHistory(home); }
  catch { store?.close(); return { reply: "Not saved: my records cannot be opened right now. Send it again later.", cost: 0, calls: 0, tokens: { input: 0, output: 0, cached: 0 }, tools: [], says: [], ask: null, error: "records cannot be opened", secs: 0 }; }
  const soft = async (fn) => { try { return await fn(); } catch (e) { if (!storage(e)) throw e; } };   // a full disk here must not hide what was saved or not
  try {
    const sessionKey = `agent:${AGENT}:explicit:${session ?? channel}`; if (messageId) await soft(() => store.recordInbound(sessionKey, String(messageId)));
    const base = instructions(), system = withVoice(base, channel);
    const notifyFile = process.env.BUS_NOTIFY_RECORD || path.join(busDir, "notices.jsonl");
    const alert = alerter(alertCommand);
    let bus;
    const total = { cost: 0, calls: 0 };
    // a reaction wakes the SAME agent: one model turn on the event's message; its answer is the proposal
    const wake = async ({ sessionKey: sk, message }) => { const r = await runTurn({ bus, hist, root, scope: sk, sessionKey: sk, text: message, system: base, budget }); total.cost += r.cost; total.calls += r.calls; return r.error ? { ok: false, error: r.error } : { ok: true, text: r.reply }; };
    bus = createBus({ store, root, wake, ...(process.env.C_NOW ? { now: clock } : {}), notify: async (n) => { fs.appendFileSync(notifyFile, JSON.stringify({ time: new Date().toISOString(), event_id: n.event_id, text: n.text }) + "\n"); return { ok: true }; }, alert, allowedTypes: TYPES, limits: { retries: 2, wakeMs: 120000 }, reactionsFile: path.join(busDir, "reactions.json"), ideas: true });
    await soft(() => bus.recover()); await soft(() => compareDaily(home, bus, log));
    if (redo) redo = { used: new Set(), ...redo, before: redo.before ?? store.db.prepare("select coalesce(max(seq), 0) n from events").get().n };   // done again: everything the first try stored is in the store by now
    const t0 = Date.now(), scope = session ?? channel, marker = await soft(() => hist.asked(messageId)) ?? null, lastAnswer = hist.last(scope).filter((m) => m.role === "assistant").pop()?.content ?? null;
    const recent = await soft(() => hist.recent(scope, String(messageId ?? "-"))) ?? [], known = lastSaves({ bus, root, recent });
    const pre = await beforeModel({ bus, root, scope, sessionKey, messageId, text, marker, lastAnswer, pending: hist.pending(), now: clock() });
    const mine = /\d/.test(text) ? bus.currentBudgets().map((b) => b.item) : [], budgetNote = mine.length ? `His budgets: ${mine.join("; ")}. A purchase that belongs to one of them gets that name in budget.` : null;
    const r = pre && pre.reply !== undefined ? { reply: pre.reply, cost: 0, calls: 0, tokens: { input: 0, output: 0, cached: 0 }, tools: [], says: pre.says, ask: pre.ask, error: null }
      : await runTurn({ log, bus, hist, root, scope, sessionKey, text: `Channel: ${channel}\n${text}`, system, ceoMessage: text, budget, redo, pre, file, waiting: hist.pending(), draft: hist.draft(scope), scopeChannel: channel, known, last: lastIds(bus, recent, clock()), wrote, notes: [budgetNote, worthNote(text, channel === "money")] }), asks = !!r.asks || !r.says.length;
    const saved = r.says.filter((s) => s.saved);
    const cannot = r.reminder && saved.some((s) => /^(?:Already saved|Saved|Changed): (?:open|calendar): /.test(s.text)) && !/\bcan(?:no|')t remind\b/i.test(r.reply); if (cannot) { r.own = [saved.some((s) => /: open: /.test(s.text)) ? CANNOT_REMIND : "I cannot remind you at a time, so it is on your calendar.", r.asks ? r.own : ""].filter(Boolean).join(" "); r.reply = [r.own, ...r.says.map((s) => s.text)].join("\n"); }
    if (redo && messageId) for (const e of store.db.prepare("select id from events where request_id = ? and seq <= ? and state = 'done' order by seq").all("msg:" + messageId, redo.before)) {   // the first try saved it: he is told, also when the model does not name it again
      if (r.says.some((s) => s.id === e.id) || pre?.reply !== undefined) continue; const s = bus.told(e.id);
      if (s?.saved && !s.ask && !r.reply.includes(s.text)) { r.says.push(s); r.reply = [/^(ok|okay|done|noted)[.!]?$/i.test(r.reply) ? "" : r.reply.replace(/\n?Nothing new was saved from this message\.$/, "").replace(/Nothing was recorded\.$/, "Only what is listed below was saved."), s.text].filter(Boolean).join("\n"); }
    }
    // code looks at what was saved and starts the one idea; it never stands in the way of the answer
    const idea = r.error ? null : await soft(async () => { try { return await ideaFor({ only: pre?.fixed ? "money and time" : null, own: r.own, asks: r.asks ?? null, feels: r.feels ?? null, bus, root, requestId: messageId ? "msg:" + messageId : store.db.prepare("select request_id r from events where ts >= ? order by seq desc limit 1").get(t0)?.r, message: text, role: roleText(channel), now: clock(), partial: r.says.some((s) => s.missing), word: async (sys, facts) => {
      if (budget && !budget.ok()) return null; const c = await callModel({ instructions: sys, input: [{ role: "user", content: facts }], store: false }); if (!c.ok) return null; const u = c.body.usage; total.cost += costOf(u); total.calls += 1; budget?.add(costOf(u));
      return (c.body.output ?? []).filter((x) => x.type === "message").flatMap((x) => x.content ?? []).map((x) => x.text ?? "").join(""); } }); } catch (e) { if (storage(e)) throw e; log("an idea failed"); return null; } });
    r.idea = idea ?? null;
    if (idea?.kind === "kind.word") {   // the pity and the doctor once (handover 71)
      const own = r.own ?? "", stays = asks || r.other || /\?\s*$/.test(own) || r.says.some((s) => !s.saved); if (stays && /\b(?:doctor|clinic|medical|physio)/i.test(own)) idea.text = idea.text.replace(DOCTOR, "").trim(); if (stays && /\bsorry\b/i.test(own)) idea.text = idea.text.includes(DOCTOR) ? DOCTOR : "";
    }
    if (idea) { const keep = (cannot || !idea.instead) && (cannot || asks || r.other || /\?\s*$/.test(r.own ?? "") || r.says.some((s) => !s.saved && !/^Not on the calendar/.test(s.text))) ? r.own ?? "" : ""; r.idea = idea; r.reply = r.says.some((s) => s.missing) && r.says.some((s) => s.saved && !s.ask) ? `${idea.text}\n${r.reply}` : ((not) => (not ? [idea.text, ...r.says.map((s) => s.text), `${not} ${keep}`] : [keep, idea.text, ...r.says.map((s) => s.text)]))(/\?\s*$/.test(keep) && !asks && r.says.every((s) => s.saved && !s.ask) ? notSavedYet(text, r.says.map((s) => s.text)) : "").filter(Boolean).join("\n"); r.other = true; }
    if (file && !r.error) r.reply = r.says.length || r.other || (asks && r.found && r.own) ? `${r.reply}\nThe picture was not read: ${NO_PICTURES}` : `${NO_PICTURES} Nothing was saved.`;
    await soft(() => { if (!r.error || r.says.some((s) => s.saved)) hist.keep(scope, String(messageId ?? "-" + t0), text, requestIds(store, messageId).map((e) => e.id), clock()); hist.setAsked(r.ask ? { scope, ...r.ask } : r.other || /\?/.test(r.reply) ? { scope, kind: "other" } : null);
    if (r.draft === null) hist.setDraft(null); else if (r.draft && r.draft !== undefined && !r.draft.ts) hist.setDraft({ ...r.draft, scope });
    if (r.ask?.kind === "change") hist.setPending({ params: r.ask.params, text: r.ask.text });
    else if (pre?.drop || r.says.some((s) => s.changed)) hist.setPending(null);
    hist.add(scope, "user", `Channel: ${channel}\n${text}`); hist.add(scope, "assistant", r.reply); });
    await soft(() => bus.verify());
    return { ...r, cost: r.cost + total.cost, calls: r.calls + total.calls, secs: Math.round((Date.now() - t0) / 100) / 10 };
  } finally { hist.close(); store.close(); }
}
// After a stopped message (and after a message of his that was only a picture) nothing waits for a yes any more.
export function closeQuestions(home, scope, answer = null) { try { const h = openHistory(home); try { h.setAsked(null); h.keep(scope, "stopped-" + Date.now(), "", [], Date.now()); if (answer) { h.setPending(null); h.add(scope, "assistant", answer); } } finally { h.close(); } } catch (e) { if (!storage(e)) throw e; } }
async function main() {
  if (process.argv.includes("--check")) { const log = await check(path.resolve(arg("home"))); if (log) delete log.damaged_marks; return console.log(JSON.stringify({ checked: true, log })); }
  const r = await handle({ home: path.resolve(arg("home")), channel: arg("channel", "inbox"), session: arg("session"), messageId: arg("message-id"), file: process.argv.includes("--file"), text: fs.readFileSync(0, "utf8").trim() });
  console.log(JSON.stringify({ reply: r.reply, cost: r.cost, calls: r.calls, tokens: r.tokens, tools: r.tools, error: r.error, secs: r.secs, idea: r.idea?.kind, idea_by: r.idea?.by, idea_rejected: r.idea?.rejected }));
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) main().catch((e) => { console.log(JSON.stringify({ reply: "I could not finish.", cost: 0, calls: 0, tools: [], error: "program error: " + (e?.code ?? e?.name ?? "error") })); process.exit(0); });
