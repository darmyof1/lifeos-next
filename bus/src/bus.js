// The bus core: publish, read, finish. "from" is always the caller the host named; the request ID comes from the host when it can.
import fs from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { validatePublish, isTest } from "./validate.js";
import { createWriters, parseColumns, columnsFit, splitColumns, columnsKnown, matchColumn, parseCsvLine } from "./writers.js";
import { createDispatcher } from "./dispatcher.js";
import { planCalendar, readJournal, hideTests, currentEntries, inRange } from "./calendar.js";
import { LIMITS, AGENTS, RECORD_FILE } from "./config.js";
import { norm, closest, nearly } from "./names.js";
import { loadReactions, isQuiet, astDay, fill } from "./reactions.js";
import { approvalIn, orderIn, namedEntries, namesIt, titleOf } from "./ceo.js";
import { sayFor, describe } from "./say.js";
import { compareLog, countsLine } from "./logcheck.js";
import { dayName, addDays, dayOf, writtenDay, isVague, isDate, wordsIn, dayMisfit, dayShort, sayDay } from "./when.js";
import { unitsNamed, DIMS, KINDS, unitOf, dimOf, convert, saidBy, asHeSaid, fieldUnit, quantities, kindOf, unitAfter } from "./units.js";
import { createTakeBack, looseId } from "./takeback.js";
import { MANY, ASKS_PAST } from "./ceo.js";
import { currencyOf } from "./currency.js";
import { sleepHours, series, periodOf, daysBetween, round } from "./numbers.js";
import { loadDef as loadDefFile, saveDef, checkValues, toColumns, columnsFor, said, squash, cleanFields, numbersIn } from "./topicdef.js";

const brief = (ev) => (ev.type.startsWith("imported.") ? { event_id: ev.id, type: ev.type, item: ev.item, status: ev.status, date: dayOf(ev), amount: ev.fields.amount, currency: ev.fields.currency, owner: ev.fields.owner, line: ev.fields.sources?.[0]?.text?.slice(0, 300) } : { event_id: ev.id, type: ev.type, from: ev.from_agent, to: ev.to_agent, item: ev.item, status: ev.status, state: ev.state, request_id: ev.request_id, follows: ev.follows, fields: ev.fields, result: ev.result, time: new Date(ev.ts).toISOString() });
const PLAIN_FILE = /^[a-z0-9][a-z0-9-]*\.md$/;
const CSV_FILE = /^[a-z0-9][a-z0-9-]*\.csv$/;   // 58 step 1: a topic kept in a .csv file: the header line of the FILE gives the columns
// "lost 4 pounds" is no weight (handover 65)
const LOST = /\b(?:los[st]\w*|loss|gain\w*|change\w*|dropped|less|more|down|up)\b/i, WEIGHS = /\bweigh[a-z]*\b([^\d;,|]{0,16}?)(\d+(?:\.\d+)?)/i;
const WRITABLE = (f) => PLAIN_FILE.test(f) || CSV_FILE.test(f);
export const TROUBLE_TEXT = "LifeOS: records cannot be written to disk. Nothing is saved until this is repaired.";
export const DIFF_TEXT = "LifeOS: the log and the database are not the same, or a log line cannot be read";
export const ALERT_TEXT = "LifeOS: a record needs checking";   // generic on purpose: no item, amount or ID

export function createBus({ store, root, wake, now = () => Date.now(), limits = LIMITS, notify = null, allowedTypes = null, alert = null, reactionsFile = null, ideas = false }) {   // ideas: the program words them itself after a save (app/ideas.mjs), so the bus wakes nobody for a budget or an overlap
  // a field that was taken back is not there any more; the definition file stays as it is
  const loadDef = (root_, owner, name) => {   // with HIS unit in every field he has a standard for (handover 66); kind: which standard; chosen: he has named it
    const d = visibleDef(root_, owner, name); if (!d) return d; const std = standards(); return { ...d, fields: d.fields.map((f) => { const k = kindOf(d, f); return k ? { ...f, unit: std[k] ?? f.unit, kind: k, chosen: !!std[k] } : f; }) };
  };
  // his standard units: one small file, coo/state/settings.md, written by events; the last line of a kind counts
  function standards() { const p = path.join(root, "coo", "state", "settings.md"), out = {}; if (!fs.existsSync(p)) return out; for (const l of fs.readFileSync(p, "utf8").split("\n")) { const c = l.split("|").map((x) => x.trim()); if (c[1] === "unit" && KINDS[c[2]]?.includes(c[3])) out[c[2]] = c[3]; } return out; }
  const visibleDef = (root_, owner, name) => { const d = loadDefFile(root_, owner, name); if (!d || !store.gone().size) return d; const by = new Map(); for (const e of store.search({ type: "topic.field_added", includeTests: true, withTakenBack: true, limit: 1000 })) if (e.fields.owner === owner && norm(e.fields.name) === norm(name)) { const k = squash(e.fields.field.name); by.set(k, (by.get(k) ?? true) && store.gone().has(e.id)); } return { ...d, fields: d.fields.filter((f) => !by.get(squash(f.name))) }; };
  let rxFile = reactionsFile; const setReactionsFile = (f) => { rxFile = f; };
  const writers = createWriters({ store, root });
  let alertFn = alert;   // the phone alert: ONE generic text, sent once per failed event or missing line; a failing alert never blocks anything
  const setAlert = (fn) => { alertFn = fn; };
  // The log, the database or a file cannot be written: ONE generic alert until it works again (handover 61, B3).
  const trouble = (kind) => { if (store.troubleOnce(kind) && alertFn) { try { Promise.resolve(alertFn(TROUBLE_TEXT)).catch(() => {}); } catch { /* a failed alert never blocks */ } } };
  store.onTrouble(() => trouble("log"));
  const notifyAll = async (n) => {
    if (notify) { try { await notify(n); } catch { /* the notice row stays */ } }
    if (alertFn) { try { await alertFn(ALERT_TEXT); } catch { /* a failed alert never blocks */ } }
  };
  const dispatcher = createDispatcher({ store, wake, limits, now, notify: notifyAll });

  // Topic files: the owner's own index (state/topics.md, "topic | file | columns | date") decides the file; a path is never made from the agent's words.
  function csvHeader(owner, file) {   // the header line of a csv topic file: the column names, as written in the file
    const p = path.join(root, owner, "state", file); if (!fs.existsSync(p)) return "";
    const first = fs.readFileSync(p, "utf8").split("\n").find((l) => l.trim() !== ""); return first ? parseCsvLine(first).filter(Boolean).join(", ") : "";
  }
  const plainName = (s) => norm(s).replace(/[-_\s]+/g, " "), sameName = (a, b) => plainName(a) === plainName(b);   // workout-tracker and workout tracker are one list (handover 67)
  function topics(owner) {
    const p = path.join(root, owner, "state", "topics.md");
    if (!fs.existsSync(p)) return [];
    return fs.readFileSync(p, "utf8").split("\n").filter((l) => l.includes("|") && !l.startsWith("#") && !oldTest(owner, "topics.md", l) && !store.gone().has(/\((bus-\d{14}-\d{4,})\)\s*$/.exec(l)?.[1])).map((l) => l.split("|").map((x) => x.trim())).map((f) => [f[0].replace(/^-\s*/, ""), ...f.slice(1)]).filter((f) => f[0] && f[1]).map((f) => ({ topic: f[0], file: f[1].replace(/^state\//, ""), columns: f[2] ?? "" })).map((t) => { if (CSV_FILE.test(t.file)) return { ...t, csv: true, columns: csvHeader(owner, t.file) }; if (columnsKnown(t.columns)) return t; const d = loadDef(root, owner, t.topic); return d && !d.free ? { ...t, columns: columnsFor(d).join(", ") } : t; });   // the live index writes state/<file>; for a csv file the header line of the file is the columns
  }
  // kind "purchase": the topic's columns must hold an item, an amount and an event ID, or the purchase would not fit the file.
  function topicFile(owner, topic, kind = "record") {
    const list = topics(owner);
    const names = kind === "purchase" ? list.filter((t) => WRITABLE(t.file) && columnsFit(parseColumns(t.columns), t.csv)).map((t) => t.topic) : list.map((t) => t.topic);
    const hit = list.find((t) => sameName(t.topic, topic));
    if (!hit) return { error: `unknown topic "${String(topic).slice(0, 40)}" for ${owner}`, topics: names };
    if (!WRITABLE(hit.file)) return { error: `the index of ${owner} names a file the bus cannot write (only plain .md and .csv files); leave the topic out`, topics: names };
    if (hit.csv && !hit.columns) return { error: `the csv file of topic "${hit.topic}" has no header line; the bus needs the column names in its first line. Nothing was written.`, topics: names };
    if (kind === "purchase" && !columnsFit(parseColumns(hit.columns), hit.csv)) return { error: `the columns of topic "${hit.topic}" do not fit a purchase (it needs item, amount and event ID columns); leave the topic out`, topics: names };
    return { file: hit.file, columns: hit.columns, csv: !!hit.csv };
  }

  // The request ID: a woken agent inherits the event's; otherwise the host's newest message ID for this session; otherwise the agent's own.
  function resolveRequest(params, ctx) {
    const sk = ctx?.sessionKey;
    if (sk) {
      const m = /^agent:[a-z]+:bus:(bus-\d+-\d+):/.exec(sk);
      if (m) { const o = store.get(m[1]); if (o) return { request_id: o.request_id, host: o.host_msg === 1, woken: true }; }
      const id = store.latestInbound(sk);
      if (id) return { request_id: "msg:" + id, host: true };
    }
    return { request_id: params?.request_id ?? null, host: false, woken: !!(sk && /^agent:[a-z]+:bus:/.test(sk)) };
  }

  async function publish(from, params, ctx = {}) {
    let r; try { r = await publish0(from, params, ctx); } catch (e) { r = { ok: false, stored: false, error: e?.code === "ELOG" ? "the log could not be written" : "it could not be written" }; }   // nothing was stored: the log comes first
    if (r.ok && r.event_id && params?.type === "purchase.recorded") { const e = store.get(r.event_id); if (e?.type === "purchase.recorded" && e.status === "planned" && e.state === "done") await closeOpen(e.item, e.request_id, ctx); }   // the same name on his list of things to do: it is a planned purchase now (handover 77, B2)
    if (!r.ok && r.event_id && store.get(r.event_id)?.state === "accepted") { r.unfinished = true; trouble("file"); }
    try { const say = sayFor(params ?? {}, r, r.event_id ? store.get(r.event_id) : null); if (say) r.say = { ...say, id: r.event_id ?? null }; if (r.say?.saved && r.instead_of) { r.say.changed = true; r.say.text = r.instead_of; } } catch { /* the line never blocks a publish */ }
    try { store.logCall(from, "bus_publish", r.ok ? (r.duplicate ? "duplicate" : "ok") : "refused", r.event_id ?? null, r.ok ? null : r.error); } catch { /* logging never blocks a publish */ }
    return r;
  }
  // B14: a reaction. Limits first (3 a day, quiet hours), then the agent the list names is woken once; its answer is a PROPOSAL, stored as an open question for the CEO.
  async function react(ev, vars, { fromHeld = false } = {}) {
    const cfg = loadReactions(rxFile), rule = cfg.alerts[ev.fields.kind];
    if (!rule) { store.setState(ev.id, "skipped", { reason: "no reaction listed" }); return { state: "skipped", note: "no reaction is listed for this alert kind" }; }
    const today = astDay(now());
    const used = store.search({ type: "alert.raised", includeTests: true, limit: 200 }).filter((e) => e.id !== ev.id && astDay(e.ts) === today && e.fields.reacted === true).length;
    if (used >= cfg.max_per_day) { store.setState(ev.id, "skipped", { reason: `limit: ${cfg.max_per_day} reaction messages a day` }); return { state: "skipped", note: `no reaction: ${cfg.max_per_day} a day are used up` }; }
    if (isQuiet(now(), cfg.quiet)) { store.setState(ev.id, "held", { reason: "quiet hours" }); return { state: "held", note: "kept for the morning (quiet hours 22:00 to 07:00); do not mention it now" }; }
    const task = fill(rule.task, { ...(ev.fields.detail ?? {}), ...vars, summary: ev.fields.summary ?? ev.item });
    const target = { ...ev, to_agent: rule.wake, fields: { ...ev.fields, reacted: true } };
    store.setFields(ev.id, target.fields, rule.wake);
    const r = await dispatcher.deliver(store.get(ev.id), task);
    if (!r.ok) return { state: "failed", note: r.error };
    const q = store.publish({ type: "ceo.asked", from: rule.wake, to: null, request_id: ev.request_id + "#proposal", item: ev.item, status: null, follows: ev.id, fields: { question: r.answer, options: ["yes", "no"], pending: { alert: ev.id, kind: ev.fields.kind }, told: !fromHeld }, new: false, test: 0, host_msg: false, woken: true }).event;
    store.setState(q.id, "open");
    return { state: "done", proposal: r.answer, proposal_id: q.id };
  }
  // the day a purchase counts on (handover 77): the day he said last, else the one it was saved with. A correction or its day belongs to the paid purchase; a return has its own.
  const purchaseDay = (e) => { const paid = e.status === "corrected" ? store.get(e.follows) ?? e : e; return (paid.status === "paid" ? store.search({ item: paid.item, type: "purchase.recorded", status: "corrected", named: true, limit: 1000 }).filter((x) => x.state === "done" && x.follows === paid.id && x.fields.day).sort((a, b) => a.seq - b.seq).pop()?.fields.day : null) ?? dayOf(paid); };
  const budgetPassed = (ev) => {   // code looks at the budgets the CEO set; one alert per budget and period
    if (ev.type !== "purchase.recorded" || !["paid", "corrected", "refunded"].includes(ev.status)) return null;
    const stem = (s) => norm(s).replace(/\b(weekly|monthly|yearly|annual|budget)\b/g, " ").replace(/\s+/g, " ").trim();
    const month = purchaseDay(ev).slice(0, 7), year = month.slice(0, 4), weekAgo = astDay(now() - 7 * 86400000);
    const budgets = store.search({ type: "budget.set", includeTests: true, limit: 100 }).filter((b) => b.state === "done");
    const latest = new Map(); for (const b of [...budgets].sort((a, c) => a.seq - c.seq)) latest.set(stem(b.item), b);
    for (const [st, b] of latest) {
      if (!st || !(norm(ev.item) === st || norm(ev.item).split(" ").includes(st) || (st.split(" ").every((w) => norm(ev.item).includes(w))))) continue;
      if (b.fields.currency !== ev.fields.currency) continue;
      const inWindow = (e) => { const d = purchaseDay(e) ?? ""; return b.fields.period === "year" ? d.startsWith(year) : b.fields.period === "month" ? d.startsWith(month) : d > weekAgo; };
      const rows = store.search({ type: "purchase.recorded", includeTests: true, limit: 1e5 }).filter((e) => e.state === "done" && e.fields.currency === b.fields.currency && inWindow(e) && (stem(e.item) === st || norm(e.item) === st || st.split(" ").every((w) => norm(e.item).includes(w))));
      const paid = new Map(); let refunds = 0; for (const e of [...rows].sort((a, c) => a.seq - c.seq)) { if (e.status === "paid") paid.set(e.id, e.fields.amount); else if (e.status === "corrected" && paid.has(e.follows)) paid.set(e.follows, e.fields.amount); else if (e.status === "refunded") refunds += e.fields.amount; }
      const spent = [...paid.values()].reduce((a, c) => a + c, 0) - refunds;
      const windowKey = b.fields.period === "year" ? year : b.fields.period === "month" ? month : astDay(ev.ts);
      if (spent > b.fields.amount && !store.search({ type: "alert.raised", item: "budget.passed", includeTests: true, limit: 200 }).some((a) => a.fields.detail?.budget_event === b.id && a.fields.detail?.window === windowKey)) return { budget: b.item, amount: b.fields.amount, currency: b.fields.currency, period: b.fields.period ?? "week", spent, budget_event: b.id, window: windowKey };
    }
    return null;
  };
  // The owner of a purchase today: the owner it was recorded with, or the last owner.changed for it.
  const effOwner = (e) => { const mv = store.search({ item: e.item, type: "owner.changed", named: true, limit: 50 }).filter((m) => m.state === "done" && m.follows === e.id).sort((a, b) => a.seq - b.seq).pop(); return mv ? mv.fields.to_owner : e.fields.owner; };
  let movesCache = { n: -1, map: new Map() };
  function effOwnerOf(e) {   // the same for many purchases at once
    const n = store.counts().events; if (movesCache.n !== n) movesCache = { n, map: new Map(store.search({ type: "owner.changed", includeTests: true, limit: 1e6 }).filter((m) => m.state === "done").reverse().map((m) => [m.follows, m.fields.to_owner])) };
    return movesCache.map.get(e.id) ?? e.fields.owner;
  }
  // The paid purchase a correction or refund follows. follows (an event ID) names it; else the owner named; else the item alone. More than one fit: refused with the list.
  function findPurchase(ev) {
    const word = ev.status === "corrected" ? "correct" : "refund";
    const all = store.search({ item: ev.item, status: "paid", type: "purchase.recorded", named: true, limit: 100 }).filter((e) => e.state === "done" && (ev.fields.currency ? true : true));
    const refunded = new Set(store.search({ item: ev.item, status: "refunded", type: "purchase.recorded", named: true, limit: 100 }).filter((e) => e.state === "done" && e.follows).map((e) => e.follows));
    let fit = all.filter((e) => ev.status === "corrected" || !refunded.has(e.id)).map((e) => ({ ...e, fields: { ...e.fields, owner: effOwner(e) } }));
    if (ev.follows) { const one = all.find((e) => e.id === ev.follows); if (!one) return { ok: false, error: `${ev.follows} is not a recorded paid purchase of "${ev.item}"` }; return { ok: true, paid: one }; }
    if (ev.fields.owner_given) { const named = fit.filter((e) => e.fields.owner === ev.fields.owner); if (named.length || fit.length !== 1) fit = named; }   // a wrong owner is ignored when only one purchase fits
    if (fit.length === 0) return { ok: false, error: `no paid purchase of "${ev.item}" to ${word}${ev.fields.owner_given ? " for " + ev.fields.owner : ""}; closest: ${closest(ev.item, store.itemNames()).join(", ") || "none"}` };
    if (fit.length > 1) {
      const which = fit.map((e) => ({ event_id: e.id, owner: e.fields.owner, amount: e.fields.amount, currency: e.fields.currency, date: purchaseDay(e) }));
      return { ok: false, which, error: `more than one purchase of "${ev.item}" fits: ask the CEO which one, then publish again with owner set (or follows set to the event ID if the owner holds two). Nothing was written.` };
    }
    return { ok: true, paid: fit[0] };
  }
  // A message done again after a stop (Part 2): what the first attempt stored is not stored again, even when the agent words it differently the second time.
  // redo = { before: the newest event when the message was taken up again, used: the events already matched }. Each stored event answers one new publish.
  function alreadyStored(ev, redo) {
    if (!["purchase.recorded", "record.logged", "budget.set", "calendar.requested"].includes(ev.type) || !ev.request_id) return null;
    const words = (s) => norm(s).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2);
    const near = (a, b) => words(a).some((w) => words(b).some((v) => v.startsWith(w) || w.startsWith(v)));
    const numbers = (f) => [...new Set(JSON.stringify([f.values ?? null, f.note ?? ""]).match(/\d+(?:\.\d+)?/g) ?? [])].sort().join("|");
    const hit = store.db.prepare("select * from events where request_id = ? and type = ? and seq <= ? and state != 'failed' order by seq").all(ev.request_id, ev.type, redo.before).find((o) => {
      if (redo.used.has(o.id)) return false; const f = JSON.parse(o.fields_json); if (f.day && ev.fields.day && f.day !== ev.fields.day && (f.day_words || ev.fields.day_words)) return false;   // the same thing on another day
      if (ev.type === "budget.set") return f.amount === ev.fields.amount && f.currency === ev.fields.currency && f.period === ev.fields.period;
      if (ev.type === "calendar.requested") return (f.delete_of ?? null) === (ev.fields.delete_of ?? null) && (f.moves ?? null) === (ev.fields.moves ?? null) && f.start === ev.fields.start && f.end === ev.fields.end;
      if (ev.type === "purchase.recorded") return f.amount === ev.fields.amount && f.currency === ev.fields.currency && o.status === ev.status;
      return f.owner === ev.fields.owner && norm(f.topic ?? "") === norm(ev.fields.topic ?? "") && numbers(f) === numbers(ev.fields) && (numbers(f) !== "" || near(`${o.item} ${f.note}`, `${ev.item} ${ev.fields.note}`));
    });
    if (hit) redo.used.add(hit.id);
    return hit ?? null;
  }
  // NAMED OR CONFIRMED (the CEO, after the second Slack test): a change to an existing record happens at once only when his message names the thing,
  // also when the model picked the record. Otherwise nothing is stored and he is shown the one record and asked. No exception for a recent one.
  function namedOrConfirmed(ev, params, message) {
    const changing = ev.type === "purchase.recorded" && ["corrected", "refunded"].includes(ev.status), owner = ev.type === "owner.changed", move = ev.type === "calendar.requested" && !!ev.fields.moves;
    if (!changing && !owner && !move) return null;
    const when = (e) => { const d = purchaseDay(e); return d && d !== writtenDay(e) ? d : new Date(e.ts - 4 * 3600000).toISOString().slice(0, 16).replace("T", " "); };
    const tell = "Nothing was changed. He is asked automatically: publish nothing else for this and answer OK.";
    const confirm = (text, more) => ({ ok: false, confirm: { text, params: { ...params, ...(ev.fields.currency && !owner ? { currency: ev.fields.currency } : {}), ...more } }, error: tell, tell_agent: tell });
    const which = (text) => ({ ok: false, ask_which: text, error: tell, tell_agent: tell });
    if (move) {
      const current = currentEntries(readJournal(root)), old = current.find((e) => e.event === ev.fields.moves); if (!old) return null;
      const title = titleOf(old.name), twins = current.filter((e) => norm(titleOf(e.name)) === norm(title));
      const text = `Move ${title}, ${old.start} to ${ev.fields.start}?`;
      if (!namesIt(message, title, current.map((e) => titleOf(e.name)))) return confirm(text);
      const at = (e) => { const d = Number(e.start.slice(8, 10)), h = Number(e.start.slice(11, 13)); return new RegExp(`\\b(${d}(st|nd|rd|th)|${e.start.slice(0, 10)}|${e.start.slice(11)}|${h % 12 || 12}\\s*${h < 12 ? "am" : "pm"})\\b`, "i").test(message); };
      return twins.length > 1 && !(at(old) && twins.filter(at).length === 1) ? which(`Which ${title}? ${twins.map((e) => e.start).join(" or ")}. Nothing was changed.`) : null;
    }
    const target = store.get(ev.follows); if (!target) return null;
    const bought = store.search({ type: "purchase.recorded", status: "paid", includeTests: true, limit: 1e5 }).filter((e) => e.state === "done");
    const amountOf = (e) => store.search({ item: e.item, type: "purchase.recorded", status: "corrected", named: true, limit: 100 }).filter((x) => x.state === "done" && x.follows === e.id).sort((a, b) => a.seq - b.seq).pop()?.fields.amount ?? e.fields.amount;
    const what = `${target.item}, ${amountOf(target)} ${target.fields.currency} (${when(target)})`;
    const text = owner ? `Move ${what} from ${String(ev.fields.from_owner).toUpperCase()} to ${String(ev.fields.to_owner).toUpperCase()}?`
      : ev.status === "refunded" ? `Refund ${target.item}, ${ev.fields.amount} ${ev.fields.currency} (${when(target)})?` : ev.fields.amount === amountOf(target) && ev.fields.day_words && ev.fields.day !== purchaseDay(target) ? `Put ${what} on ${dayShort(ev.fields.day, astDay(now()))}?` : params.budget && ev.fields.amount === amountOf(target)  && ev.fields.currency === target.fields.currency && ev.fields.budget !== "none" ? `Put ${what} in the budget ${ev.fields.budget}?` : `Change ${what} to ${ev.fields.amount} ${ev.fields.currency}?`;
    if (!namesIt(message, target.item, bought.map((e) => e.item))) return confirm(text, { item: target.item, follows: target.id });
    const twins = bought.filter((e) => norm(e.item) === norm(target.item));
    const said = (e) => new RegExp(`(?<![\\d.])${amountOf(e)}(?![\\d.])`).test(message.replace(/(?<=\d),(?=\d{3})/g, ""));
    if (twins.length > 1 && !(said(target) && twins.filter(said).length === 1)) return which(`Which ${target.item}? ${twins.map((e) => `${amountOf(e)} ${e.fields.currency} (${when(e)})`).join(" or ")}. Nothing was changed.`);
    return null;
  }
  // ---- what he means (handover 75 and 76): the model says it in fields, code looks only whether it is possible, refuses or asks. No pattern here guesses his meaning
  async function meant(from, p, params, ctx) {
    const his = ctx?.ceoMessage != null && !ctx.confirmed, no = (error, more = {}) => ({ done: { ok: false, error, ...more } }), old = p.replaces ? store.get(String(p.replaces)) : null, words = ctx?.ceoMessage ?? "";
    if (p.type === "record.takenback" && his) {
      const back = p.status === "put back", many = Array.isArray(p.all_of) ? [...new Set(p.all_of.map(String))] : [], tell = "Nothing was changed. He is asked automatically: publish nothing else for this and answer OK.";
      if (many.length > 1) { const l = many.map((id) => ({ id, text: take.describeTarget(id)?.what })); if (l.length > 40 || l.some((x) => !x.text)) return no("an event ID in all_of is no record, or there are more than 40: take them from bus_read search", { covered: true }); return no(tell, { takeall: l, tell_agent: tell }); }
      const id = p.follows ?? many[0] ?? p.replaces;
      if (!id && p.item && !back) { const q = String(p.item).trim().slice(0, 60), hit = searchAll(q); return hit.count && !hit.some ? no(`nothing was taken back: ${hit.count} records hold "${q}". Take the event ID from bus_read search and publish with follows; a calendar entry goes with calendar.requested and delete_of. None of them is what he means: tell him`, { covered: true }) : no("He is told automatically that it is not there: answer OK.", { not_there: q }); }   // handover 77, B1
      if (!id) return no("nothing was taken back: give follows, the event ID from the note under his message or from bus_read search. More than one can be meant: ask him which one", { covered: true });
      const e = store.get(String(id)); if (e?.type === "calendar.requested") return no("this is a calendar entry: publish calendar.requested with delete_of", { covered: true });
      const done = store.db.prepare("select count(*) n from events where type = 'record.takenback' and request_id = ?").get(p.request_id ?? "").n; if (done >= 6) return no("that is many: give the rest as all_of in one call, he is asked once", { covered: true });
      p.follows = e?.type === "record.takenback" ? e.follows : id; const was = store.db.prepare("select request_id r, status s from events where type = 'record.takenback' and follows = ? order by seq desc limit 1").get(String(p.follows)), again = was?.r === p.request_id && was.s === (back ? "put back" : "taken back");   // done again after a stop: the same answer as the first time
      if (!again && take.describeTarget(String(p.follows)) && store.takenBack().has(p.follows) !== back) return no(back ? "this record was never taken back, it counts. To take it back, publish it again without status" : "this record is taken back already. If he means another one, give its event ID; else tell him", { covered: true });
      p.status = back ? "put back" : undefined; return { p, params: { ...params, follows: p.follows } };
    }
    if (p.type === "record.logged" && his && p.whose && !/^(?:me|my|his|himself|self|own|ceo|none|no)$/i.test(String(p.whose).trim())) {   // not his own: it goes to the pet list or to a note. The model says what it is; every other field stays as it came (handover 78, A1)
      const name = String(p.whose).trim().slice(0, 40), f = petField(), def = f && loadDef(root, "clo", "pet care"), care = !!f && (p.pet === true || names().pets.some((x) => norm(x) === norm(name))), vals = Object.entries(p.values ?? {}).filter(([, x]) => String(x).trim()), nums = vals.filter(([, x]) => /\d/.test(String(x)));
      const there = care && sameName(norm(p.topic ?? ""), "pet care"); if (nums.length > 1 && !there) return no(`not saved: publish the number of ${name} alone, and his own numbers as another record`);
      const { whose, pet, ...rest } = p; if (there) p = { ...rest, owner: "clo", values: { ...p.values, ...(vals.some(([k]) => squash(k) === squash(f)) ? {} : { [f]: name }) } };
      else if (care || p.owner !== "clo" || p.topic || p.values) {
        const bare = (x) => String(x ?? "").trim().replace(new RegExp(`^(?:(?:my|the)\\s+)?(?:(?:dog|cat|pet)\\s+)?${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:['\u2019]s)?(?![\\p{L}\\d])[\\s,:-]*`, "iu"), "").trim(), what = nums.length === 1 ? nums[0][0] : bare(p.item);
        if (!what) return no(`not saved: say what it is about ${name}, in his words (weight, cough, threw up, flea pill)${care ? ": owner clo, topic pet care, with values " + def.fields.map((x) => x.name).join(", ") : ": owner clo, no topic, item \"" + name + ", <what it is>\" and a note"}. Keep the day`);
        const unit = (v) => { const u = /^\d+(?:\.\d+)?$/.test(String(v).trim()) ? Object.keys(DIMS).map((d) => saidBy([words], d, Number(v), null)?.unit).find(Boolean) : null; return `${v}${u ? " " + u : ""}`; }, details = [...vals.filter(([k, x]) => k === what || norm(x) !== norm(name)).map(([, x]) => unit(x)), p.note].filter((x) => String(x ?? "").trim()).join("; "), col = care && def.fields.find((x) => x.required && x.name !== f)?.name, more = care && def.fields.find((x) => !x.required && x.type === "text" && x.name !== f)?.name;
        p = { ...rest, owner: "clo", item: `${name}, ${what}`, ...(col && more ? { topic: "pet care", values: { [col]: what, [f]: name, ...(details ? { [more]: details } : {}) }, note: undefined } : { topic: undefined, values: undefined, note: details || what }) };
      }
      params = { ...p };
    }
    if (p.type === "purchase.recorded" && ["corrected", "refunded"].includes(p.status)) {
      const t = store.get(String(p.follows ?? p.replaces ?? "")), first = t?.status === "corrected" ? store.get(t.follows) : t; delete p.replaces;
      if (first?.type === "purchase.recorded" && first.status === "paid") { if (p.status === "corrected" && !nearly(p.item ?? first.item, first.item)) { p = { ...p, status: "paid", replaces: first.id }; delete p.follows; } else p = { ...p, item: first.item, follows: first.id }; }
      else if (first?.type === "purchase.recorded" && first.status === "planned" && p.status === "corrected") { p = { ...p, status: "planned", item: p.item ?? first.item, replaces: first.id }; delete p.follows; }
    }
    if (p.type === "calendar.requested" && !p.delete_of) {
      if (p.replaces) { p.moves ??= p.replaces; delete p.replaces; }
      const s = String(p.start ?? ""), day = s.slice(0, 10), at = (ms) => new Date(ms - 4 * 3600000).toISOString().slice(0, 16).replace("T", " "), t = at(ctx?.redo ? now() - 2 * 3600000 : now());
      if (his && /^\d{4}-\d\d-\d\d/.test(s)) {
        if (p.past !== true && (p.all_day === true ? (/^\d{4}-\d\d-\d\d[ T]00:00/.test(String(p.end ?? "")) ? addDays(String(p.end).slice(0, 10), -1) : String(p.end || day).slice(0, 10)) < t.slice(0, 10) : s < t)) return no(`nothing was saved: ${s} is in the past. Now it is ${dayName(t.slice(0, 10))} ${t}. Publish it again with the day he means, or ask him.`, { wrong_day: true });
        if (p.weekday && dayName(day).slice(0, 3).toLowerCase() !== String(p.weekday).trim().slice(0, 3).toLowerCase()) return no(`nothing was saved: ${day} is a ${dayName(day)}, that is not the day he said (${p.weekday}). Take the day from the Coming list.`, { wrong_day: true });
      }
    }
    if (p.type === "budget.set" && his && !ctx.old) {   // the period is his: the words the model copied must stand in a message of his; else the budget keeps the period it has, or he is asked (handover 76)
      const said = norm(p.period_words ?? ""), is = said && [words, ...[].concat(ctx.ceoWords ?? [])].some((t) => norm(t).includes(said)), was = old?.fields.period ?? currentBudgets().find((b) => b.key === budgetKey(p.item ?? ""))?.period;
      if (p.period && !p.period_words && !was) return no("Nothing was saved: copy his words that say the period into period_words. He said none? Then leave period out, he is asked", { covered: true });
      if (!is || !p.period) { if (!was) return no("Nothing was saved: he said no period. He is asked automatically: answer OK. Was it an amount for one thing he wants to buy? Then publish a planned purchase instead.", { ask_period: `${p.item}: per week or per month?` }); p = { ...p, period: was }; }
    }
    if (p.replaces) {
      const id = String(p.replaces); delete p.replaces;
      if (p.type === "purchase.recorded" && ["paid", "planned"].includes(p.status) && old?.type === "record.logged" && old.fields.owner === "cos") {   // something to buy got its price: the purchase takes the place of the open item (handover 77, B2)
        const r = await publish0(from, p, ctx); if (!r.ok || r.state !== "done" || r.covered || r.stored === false || !r.event_id) return { done: r }; await closeOpen(old.item, p.request_id, ctx); const n = store.get(r.event_id); return { done: { ...r, instead_of: `Changed: ${old.item} to ${n.item}, ${n.fields.amount} ${n.fields.currency}, ${n.status}${sayDay(n)}` } };
      }
      if (!["purchase.recorded", "record.logged", "budget.set"].includes(p.type)) return { p, params: { ...p } };
      const was = store.db.prepare("select request_id r, status s from events where type = 'record.takenback' and follows = ? order by seq desc limit 1").get(id), again = ctx?.redo && was?.r === p.request_id && was.s === "taken back";   // done again after a stop: the first try took it back already
      if (!store.get(id) || store.get(id).type !== p.type || store.get(id).state !== "done" || (store.gone().has(id) && !again)) return no("nothing was saved: replaces names no record of this kind that counts today. Take the event ID from the note under his message or from bus_read search, or publish it without replaces when it is a new record");
      const o = store.get(id), f = o.fields, said_ = p.amount && currencyOf(Number(p.amount), [words]), cur = said_?.said ? said_.currency : f.currency, same = norm(o.item) === norm(p.item), what = take.whatOf(o), name = (e) => (e.fields.data ? String(e.fields.data.title ?? e.fields.data.show ?? e.fields.said ?? Object.values(e.fields.data).join(", ")) : e.item), def = p.type === "record.logged" && f.data && p.values && sameName(norm(p.topic ?? f.topic ?? ""), norm(f.topic ?? "")) ? loadDef(root, f.owner, f.topic) : null, given = (x) => Object.entries(p.values ?? {}).find(([k]) => [x.name, x.column].some((n) => n && squash(k) === squash(n)))?.[1];
      let adds = false; if (def) {   // the same thing: what he did not correct stays. Begun, then finished: that is no correction, it happened today
        const main = def.fields.find((x) => x.required && x.type === "text"), state = def.fields.find((x) => squash(x.name) === (norm(f.topic) === "reading list" ? "what" : "status")), same_ = main && (given(main) === undefined || norm(given(main)) === norm(f.data[main.name] ?? "")), next = state && given(state), stays = same_ && !(next !== undefined && norm(next) !== norm(f.data[state.name] ?? ""));
        adds = stays && def.fields.every((x) => f.data[x.name] === undefined || given(x) === undefined || norm(given(x)) === norm(f.data[x.name])) && now() - o.ts < 3600000;   // only a detail more: nothing that stands there changes
        if (stays) { const keep = Object.fromEntries(def.fields.filter((x) => x.type !== "date" && f.data[x.name] !== undefined && given(x) === undefined).map((x) => [x.name, f.data[x.name]])); if (Object.keys(keep).length) p = { ...p, values: { ...p.values, ...keep } }; }
        p = { ...p, values: withUnits(def, p.values, words, f) };
      }
      if (his && p.type === "record.logged" && !f.data && f.note && String(p.note ?? "").trim() && f.owner !== "cos" && !asked_.has(`${p.request_id}|${id}`)) {   // the old note says more: the model names what is no longer true, the rest stays (B6)
        const ws = (x) => (norm(x).match(/\p{L}{4,}/gu) ?? []).map((w) => w.slice(0, 4)), have = new Set(ws(`${p.item} ${p.note} ${p.drops ?? ""}`)), lost = [...new Set(ws(f.note))].filter((w) => !have.has(w)); if (lost.length > 1) { asked_.add(`${p.request_id}|${id}`); return no(`nothing was changed yet: the old record also says "${f.note}". Publish it again with replaces and a note that keeps all of it that he did not correct, and what he says now. What is no longer true: copy it into drops`); }
      }
      delete p.drops;
      if (p.type === "purchase.recorded" && o.status === "paid" && same) return { p: { ...p, status: "corrected", follows: id, amount: p.amount ?? f.amount }, params: { ...params, status: "corrected", follows: id, replaces: undefined } };
      if (his && (params.sure === false || !(adds || ctx.last?.has(id) || namesIt(words, o.item) || take.named(words, id)))) return no("Nothing was changed. He is asked automatically: publish nothing else for this and answer OK.", { confirm: { text: `Change ${what} to ${def ? [given(def.fields.find((x) => x.required && x.type === "text") ?? {}) ?? name(o), ...def.fields.filter((x) => ["number", "integer"].includes(x.type) && given(x) !== undefined).map((x) => `${x.name} ${given(x)}`)].join(", ") : name({ item: p.item, fields: { data: p.values } })}${p.amount ? `, ${p.amount} ${cur ?? ""}`.trimEnd() : ""}?`, params: { ...p, ...(p.amount ? { currency: cur } : {}), replaces: id } }, tell_agent: "He is asked automatically." });
      if (p.type !== "record.logged") p = { amount: f.amount, ...p, ...(p.type === "budget.set" ? { period: p.period ?? f.period, reason: p.reason ?? "corrected" } : { owner: p.owner ?? f.owner, status: p.status ?? o.status, note: p.note ?? f.note ?? undefined }) };
      if (p.type === "record.logged" && f.data && p.values && sameName(norm(p.topic ?? ""), norm(f.topic ?? ""))) for (const c of loadDef(root, f.owner, f.topic)?.fields.filter((x) => x.type === "choice" && f.data[x.name] !== undefined) ?? []) if (!Object.keys(p.values).some((k) => squash(k) === squash(c.name))) p = { ...p, values: { ...p.values, [c.name]: f.data[c.name] } };   // another show on the list, and no word about its status: planned, as the one before
      if (p.type === "record.logged" && !p.values && !String(p.note ?? "").trim()) p = { ...p, owner: f.owner, item: o.item, ...(f.data ? { topic: f.topic, values: f.data } : { topic: f.topic ?? undefined, note: f.note }) };   // only its day changes: the rest stays as it was
      const key = norm(f.topic ?? "") === "reading list" ? "what" : "status", next = p.values && Object.entries(p.values).find(([k]) => squash(k) === key)?.[1], moved = !!f.data && next !== undefined && norm(next) !== norm(f.data[key] ?? "");   // begun, then finished: it happened today
      const r = await publish0(from, { ...p, new: true }, { ...ctx, old: { event: o, currency: f.currency, units: f.units, data: f.data, ...(moved || p.type === "budget.set" ? {} : { day: isVague(o) ? "unclear" : dayOf(o), day_words: f.day_words }) } }); if (!r.ok || r.state !== "done" || r.covered || r.stored === false || !r.event_id || r.event_id === id) return { done: r };
      if (!(p.type === "budget.set" && budgetKey(o.item) === budgetKey(p.item))) await publish0(from, { type: "record.takenback", follows: id, request_id: p.request_id }, { ...ctx, confirmed: true });
      const n = store.get(r.event_id), short = norm(name(o)) !== norm(name(n)) && (!!o.fields.data || !!n.fields.data || norm(o.fields.note ?? "") === norm(n.fields.note ?? "")), per = p.type === "budget.set" && o.fields.period !== n.fields.period, say = (e) => (/purchase|budget/.test(e.type) ? `${e.item}, ${e.fields.amount} ${e.fields.currency}${per ? " per " + e.fields.period : ""}` : e.fields.owner === "cos" ? e.item : short ? name(e) : e.fields.said || (e.fields.note ? `${e.item}, ${e.fields.note}` : e.item));
      const other = p.type !== "budget.set" && (dayOf(o) !== dayOf(n) || isVague(o) !== isVague(n)); return { done: { ...r, instead_of: other && say(o) === say(n) ? `Changed: ${say(n)}, ${isVague(n) ? n.fields.day_words : "to " + dayShort(dayOf(n), writtenDay(n))}` : say(o) === say(n) ? `Changed: ${say(n)}${norm(o.fields.topic ?? "") !== norm(n.fields.topic ?? "") ? `, from ${o.fields.topic ?? "your notes"} to ${n.fields.topic ?? "your notes"}` : `: now ${describe(n, { day: false })}`}${sayDay(n)}` : `Changed: ${say(o)} to ${say(n)}${p.type === "budget.set" ? "" : sayDay(n)}` } };
    }
    return { p, params: { ...params, replaces: undefined, ...(p.follows ? { follows: p.follows } : {}), ...(p.item ? { item: p.item } : {}), ...(p.status ? { status: p.status } : {}), ...(p.moves ? { moves: p.moves } : {}) } };
  }
  // ---- the day it happened (handover 77). The model gives the day and copies his words for it. Code looks whether it can be: his words, a real day, not to come, the weekday. Else he is asked
  function theDay(p, ctx, { sleep = false, old = ctx?.old } = {}) {   // { day, words, named } or { error }
    const t = ctx?.wrote ?? now(), today = astDay(t), early = new Date(t - 4 * 3600000).getUTCHours() < 4, words = String(p.day_words ?? "").trim().replace(/\s+/g, " ").slice(0, 60), his = ctx?.ceoMessage != null && !ctx.confirmed && !ctx.kept_day, said = words !== "" && (!his || wordsIn(words, [ctx.ceoMessage, ...[].concat(ctx.ceoWords ?? [])]));
    const d = String(p.day ?? "").trim().toLowerCase(), day = d === "today" ? today : ["", "none"].includes(d) ? null : d, kept = old?.day ? { day: old.day, words: old.day_words } : { day: today }, no = (why) => ({ error: `nothing was saved: ${why}. Today is ${dayName(today)} ${today}. Publish it again with the day it happened (day) and his own words for it (day_words); he named none: day today` });
    if (day === "unclear") return said ? { day, words, named: true } : no("day_words must be copied from his message, as he wrote them");
    if (!day) return words ? no("his words for the day are there, and the day is not") : kept;
    if (!isDate(day)) return no(`${d.slice(0, 20)} is no day`); if (day > today) return no(`${day} is still to come, and he tells of something that happened: take the last such day before today`);
    if (!said) return day === today || day === old?.day ? kept : !his ? { day, named: true } : no(words ? "day_words must be copied from his message, as he wrote them" : `${day} is not today: copy his words for it into day_words`);
    const bad = dayMisfit(day, words, today, { early, sleep }); return bad ? no(`he wrote "${words}", and ${bad}`) : { day, words, named: true };
  }
  const SLEEP = /\bsle(?:ep|pt)\b/i, NAP = /\bnap(?:ped|s)?\b|\bsiesta\b/i, NEEDS_DAY = (ev) => ev.type === "purchase.recorded" || (ev.fields.owner === "cho" && (ev.fields.topic ? /^(?:body measurements|workout[- ]tracker)$/.test(norm(ev.fields.topic)) : SLEEP.test(ev.item) || (TRAINS.test(ev.item) && !/pain|hurt|ache|sore|goal|plan\b/i.test(ev.item))));
  const askDay = (ev, error) => ({ ok: false, ask_day: `${ev.item}${ev.type === "purchase.recorded" ? `, ${ev.fields.amount} ${ev.fields.currency}` : ev.fields.note && norm(ev.fields.note) !== norm(ev.item) ? ", " + ev.fields.note : ""}`, error });
  async function closeOpen(item, request_id, ctx) { if (openItems().some((x) => norm(x.item) === norm(item))) await publish0("coo", { type: "record.logged", owner: "cos", item, status: "done", request_id }, { ...ctx, confirmed: true, old: undefined }); }
  // the number in a field gets the unit that he wrote beside it, so that a later yes still knows it
  function withUnits(def, values, text, f) { const out = { ...values }; for (const [k, v] of Object.entries(out)) { const x = def.fields.find((y) => squash(y.name) === squash(k)), own = x && fieldUnit(x), dim = own && dimOf(own); if (!dim || !/^\d+(?:\.\d+)?$/.test(String(v).trim())) continue; const u = saidBy([text], dim, Number(v), null)?.unit ?? (f.units?.[x.name] !== own ? f.units?.[x.name] : null); if (u && (quantities(text, dim).length || !unitsNamed(text, dim).length)) out[k] = `${v} ${u}`; } return out; }
  // the same record again: what he would read twice as "before" and "after"
  const sameAs = (ev, o) => { const k = (e) => JSON.stringify([e.type, e.fields.data ? null : norm(e.item), e.status ?? null, e.fields.owner ?? null, norm(e.fields.topic ?? ""), e.fields.data ? Object.entries(e.fields.data).filter(([x]) => squash(x) !== "date").sort() : e.fields.note ?? "", Object.entries(e.fields.units ?? {}).sort(), e.fields.amount ?? null, e.fields.currency ?? null, e.fields.period ?? null, e.fields.budget ?? "none", isVague(e) ? "unclear" : e.fields.day ?? (e.ts ? writtenDay(e) : null)]); return k(ev) === k({ ...o, fields: { ...o.fields, day: o.fields.owner === "cos" || o.type === "budget.set" ? undefined : o.fields.day ?? (isDate(ev.fields.day) ? writtenDay(o) : undefined) }, ts: o.fields.owner === "cos" || o.type === "budget.set" ? undefined : o.ts }); };
  const asked_ = new Set(), ONLY_SLEPT = /^(?:i|slept|sleep|asleep|night|last|today|yesterday|this|morning|the|a|on|my|had|did|(?:mon|tues|wednes|thurs|fri|satur|sun)day|dormi|anoche)$/, RESTS = /^(?:rest(?:ed|ing)?(?: day)?|day off|off|none|no (?:run|gym|workout|training|exercise)|descanso)$/i;
  // an open item is done only when his message is about it: the model copies his words for it, code looks whether they stand there and name it (handover 78, A4)
  function notDone(p, ctx) {
    const w = String(p.his_words ?? "").trim(), stay = (error) => ({ ok: false, covered: true, error: `it stays open: ${error}` }), stem = (x) => (norm(x).match(/[\p{L}\d]{3,}/gu) ?? []).filter((y) => !/^(?:the|and|for|with|need|have|buy|bought|get|got|some|later|done|did|finished?|that|this)$/.test(y)).map((y) => y.slice(0, 4));
    if (!w || !wordsIn(w, [ctx.ceoMessage])) return stay("copy the words of his message that say this item is done into his_words. His message says nothing about it? Then leave it open and say nothing about it");
    const it = stem(p.item); if (stem(w).some((x) => it.includes(x))) return null;
    if (p.sure !== true) return stay(`"${w}" does not name "${p.item}". Is his message about something else? Then leave it open and say nothing about it. Only when he surely means this item ("did it", right after it): again with sure true`);
    const e = store.search({ item: p.item, type: "record.logged", named: true, limit: 20 }).filter((x) => x.fields.owner === "cos").sort((a, b) => a.seq - b.seq).pop(); if (e && ctx.last?.has(e.id)) return null;
    return { ok: false, confirm: { text: `Is "${p.item}" done?`, params: { type: p.type, owner: "cos", item: p.item, status: "done" } }, error: "It is still open. He is asked automatically: answer OK.", tell_agent: "He is asked automatically." };
  }
  async function publish0(from, params, ctx) {
    const rq = resolveRequest(params, ctx);
    if (["purchase.recorded", "record.logged"].includes(params?.type) && /^today$/i.test(String(params.day ?? "").trim())) params = { ...params, day: astDay(ctx?.wrote ?? now()) };   // a yes after midnight is still about that day
    let p = { ...(params ?? {}), request_id: rq.request_id };
    if (from === "coo") { const r = await meant(from, p, params, ctx); if (r.done) return r.done; p = r.p; params = r.params; }
    if (p.type === "calendar.requested" && p.delete_of && from === "coo") {   // 59 point 1: approved and order come from the CEO's message of this turn, never from the model's flags alone
      const msg = ctx?.ceoMessage ?? "";
      p = { ...p, approved: approvalIn(msg, p.delete_of) || ctx?.yes === p.delete_of, order: p.order === true && orderIn(msg, p.ceo_words) };
      if (!p.ceo_words && msg) p.ceo_words = msg.slice(0, 300);
      const open = currentEntries(readJournal(root)), gone = open.find((e) => e.event === p.delete_of);
      if (gone && gone.end < new Date(now() - 4 * 3600000).toISOString().slice(0, 16).replace("T", " ") && MANY.test(msg) && !ASKS_PAST.test(msg) && !p.approved) return { ok: false, covered: true, error: "not offered: this entry is in the past and he did not ask for past ones. Go on with the coming entries; say nothing about this one." };
      if (p.order && !p.approved && open.some((e) => e.event === p.delete_of)) {   // an order counts only for the ONE entry his message names
        const fit = namedEntries(msg, open, now());
        if (ctx?.last?.has(p.delete_of) && !(fit.length === 1 && fit[0].event === p.delete_of)) p.order = false;   // "undo that" about the entry just saved: he is asked, a yes deletes it
        else if (fit.length !== 1 || fit[0].event !== p.delete_of) return { ok: false, not_deleted: true, which: fit.map((e) => ({ event_id: e.event, name: e.name, start: e.start })), error: `nothing deleted: ${fit.length ? "his words fit " + fit.map((e) => e.name + " (" + e.start + ", " + e.event + ")").join(" and ") : "his message names no calendar entry"}. Ask him which one; do not pick for him.` };
      }
    }
    if (p.type === "setting.changed" && ctx?.ceoMessage != null && !ctx.confirmed) return { ok: false, covered: true, error: "only the program keeps his settings" };
    if (p.type === "record.takenback") {   // handover 65: the record he means (meant() looked at it); a second time does nothing
      const back = p.status === "put back", tell = "Nothing was changed. He is asked automatically: publish nothing else for this and answer OK."; p.status = back ? "put back" : "taken back"; delete p.item;
      const t = p.follows ? take.describeTarget(String(p.follows)) : null; if (!t) return { ok: false, error: "no record fits his words" };
      const own = store.takenBack(), last = store.db.prepare("select * from events where type = 'record.takenback' and follows = ? order by seq desc limit 1").get(String(p.follows)); if (last?.request_id === rq.request_id && last.status === p.status && last.state === "done") return { ok: true, duplicate: true, event_id: last.id, state: "done" };
      if (own.has(p.follows) !== back) return { ok: true, stored: false, already: t.what, tell_agent: "Nothing was changed. He is told so automatically." };
      if (ctx?.ceoMessage != null && !ctx.confirmed && (params.sure === false || !(ctx.last?.has(p.follows) || take.named(ctx.ceoMessage, p.follows)))) return { ok: false, confirm: { text: `${back ? "Put" : "Take"} back ${t.what}?`, params: { type: p.type, status: p.status, follows: p.follows } }, error: tell, tell_agent: tell };
      const v = validatePublish(from, p); if (!v.ok) return { ok: false, error: v.error }; const ev = { ...v.ev, item: t.item, test: 0, host_msg: rq.host, woken: false, fields: { what: t.what, date: t.date, where: t.where, ...(t.old ? { follows_old: t.old } : {}) } };
      const stored = store.publish(ev, { deadlineMs: 30000 }).event; try { return finishWrites(stored); } catch { return { ok: false, event_id: stored.id, state: "accepted", error: "not recorded: it could not be written completely" }; }
    }
    if (p.type === "purchase.recorded" && p.owner === "cfo" && ctx?.ceoMessage != null) p.owner = "clo";   // a fee, a bill: what is not health is his life at home
    if (p.type === "purchase.recorded" && p.status === "corrected" && (p.budget || p.day_words) && !(Number(p.amount) > 0)) {   // only its budget or its day is corrected: the amount stays
      const e = store.search({ item: p.item, type: "purchase.recorded", status: "paid", named: true, limit: 100 }).filter((x) => x.state === "done" && (!p.follows || x.id === p.follows)).sort((a, b) => a.seq - b.seq).pop(); if (e) p = { ...p, amount: nowOf(e).amount, currency: nowOf(e).currency, follows: e.id };
    }
    if (p.type === "purchase.recorded" && ["paid", "planned"].includes(p.status) && Number(p.amount) > 0 && ctx?.ceoMessage != null && new RegExp(`(?<![\\d.,])${Number(p.amount)}\\s+\\p{L}`, "u").test(String(p.item ?? ""))) {   // "iphone 18 pro max": the number in the name is no price
      const l = [ctx.ceoMessage, ...[].concat(ctx.ceoWords ?? [])].flatMap((t) => [...String(t ?? "").matchAll(/(?<![\d.,])\d[\d,]*(?:\.\d+)?(?:\s*(?:k|mil)\b)?/gi)].map((m) => ({ v: Number(m[0].replace(/[^\d.]/g, "")) * (/[a-z]/i.test(m[0]) ? 1000 : 1), name: new RegExp(`^${m[0]}\\s+\\p{L}+`, "u").exec(String(t).slice(m.index))?.[0].toLowerCase() }))).filter((x) => x.v === Number(p.amount));
      if (l.length && l.every((x) => x.name && String(p.item).toLowerCase().includes(x.name))) { return { ok: false, error: `missing amount: ${p.amount} is part of the name of the thing, not its price. He did not say the price. Ask him in one short question what it cost, and say nothing else` }; }
    }
    const his_ = from === "coo" && ctx?.ceoMessage != null && !ctx.confirmed;
    if (his_ && p.type === "record.logged" && p.owner === "cos" && p.status === "done") { const x = notDone(p, ctx); if (x) return x; }
    if (his_ && p.type === "record.logged" && p.owner === "cfo" && (!p.topic || (sameName(norm(p.topic), "investments") && !Object.keys(p.values ?? {}).some((k) => squash(k) === "action")))) return { ok: false, covered: true, error: "not saved: only an investment goes here (topic investments, with what, action and amount). Money that he got, such as pay, is kept nowhere: answer him exactly \"I do not record income yet.\" and nothing else about it" };
    const v = validatePublish(from, p);
    if (!v.ok) return { ok: false, error: v.error };
    const ev = v.ev; ev.host_msg = rq.host; ev.woken = rq.woken === true;
    let named_ = false, doubt = null; if (ctx?.currency && ev.type === "purchase.recorded") ev.fields.currency = ctx.currency; else if (["purchase.recorded", "budget.set"].includes(ev.type) && ctx?.ceoMessage != null && !ctx.confirmed) {   // the currency: from his words, never the model's (handover 70)
      const c = currencyOf(ev.fields.amount, [ctx.ceoMessage, ...[].concat(ctx.ceoWords ?? []).slice().reverse()]), plan = !c?.said && ev.status === "paid" && ev.type === "purchase.recorded" ? store.search({ item: ev.item, type: "purchase.recorded", status: "planned", named: true, limit: 1 })[0] : null;
      named_ = !!c?.said; if (!named_ && ctx.old?.currency) ev.fields.currency = ctx.old.currency; else if (c) ev.fields.currency = c.currency; else if (plan?.fields.amount === ev.fields.amount) ev.fields.currency = plan.fields.currency;
      if (!named_ && !ctx.old && ev.type === "purchase.recorded" && ["paid", "planned"].includes(ev.status) && (c || !plan)) {   // in doubt he is asked, once: the last price of the same thing was in another currency, or the model says that pesos make no sense
        const last = store.search({ item: ev.item, type: "purchase.recorded", named: true, limit: 100 }).filter((e) => e.state === "done" && ["paid", "planned"].includes(e.status) && e.request_id !== ev.request_id).sort((a, b) => a.ts - b.ts || a.seq - b.seq).pop(), was = last && nowOf(last).currency;
        if (was ? was !== "DOP" : p.currency_doubt === true) doubt = { amount: ev.fields.amount, options: ["DOP", was ?? "USD"] };
      }
    }
    const dated = (ev.type === "purchase.recorded" && ev.status !== "planned") || (ev.type === "record.logged" && ev.fields.owner !== "cos"); let D = null;
    if (ev.type === "purchase.recorded" && ev.status === "planned" && isDate(p.day) && p.day_words && p.day < astDay(ctx?.wrote ?? now())) return askDay(ev, `nothing was saved: he named a day that is over (${p.day_words}), so he bought it: status paid, with day and day_words. Did he only mean a plan for later? Then day none`);
    if (dated && ev.status !== "corrected") {
      const given = Object.entries(ev.fields.values ?? {}).find(([k, v]) => squash(k) === "date" && isDate(String(v).trim())), own = given && String(given[1]).trim() <= astDay(ctx?.wrote ?? now());   // a list with its own date: the same day, said once
      const sleep = ev.type === "record.logged" && SLEEP.test(`${ev.item} ${ev.fields.note ?? ""}`); D = theDay(own && !p.day_words ? { ...p, day: String(given[1]).trim() } : p, ctx, { sleep }); if (D.error) return askDay(ev, D.error);
      if (sleep && his_ && ev.fields.owner === "cho" && !ev.fields.topic && SLEEP.test(ev.item) && (norm(`${ev.item} ${ev.fields.note}`).match(/[\p{L}\d]+/gu) ?? []).every((w) => ONLY_SLEPT.test(w))) return { ok: false, missing: ["how many hours you slept"], error: "not saved: he says only that he slept. Ask him how many hours" };
      const d = ctx?.draft; const turn = (v) => norm(Object.entries(v ?? {}).find(([k]) => /^(?:status|what)$/.test(squash(k)))?.[1] ?? "");
      if (!D.named && d?.day && d.owner === ev.fields.owner && norm(d.topic ?? "") === norm(ev.fields.topic ?? "") && turn(ev.fields.values) === turn(d.values)) D = { day: d.day, words: d.day_words, named: true };   // he said the day with the first half of it
      if (D.day === "unclear" && NEEDS_DAY(ev)) return askDay(ev, `Nothing was saved: "${D.words}" is no single day. He is asked automatically which day it was: answer OK. He does not know it: ask him whether to save it on today.`);
      if (own) { if (D.day === "unclear") delete ev.fields.values[given[0]]; else ev.fields.values[given[0]] = D.day; }
      ev.fields.day = D.day; if (D.words) ev.fields.day_words = D.words;
      if (ev.type === "record.logged" && ev.fields.owner === "cho" && !ev.fields.topic && !ev.new && SLEEP.test(ev.item) && !NAP.test(`${ev.item} ${ev.fields.note}`) && ctx?.ceoMessage != null && !ctx.confirmed) {   // one night, one record (B3)
        const was = store.search({ type: "record.logged", limit: 1e5 }).find((e) => e.state === "done" && e.fields.owner === "cho" && e.request_id !== ev.request_id && !e.fields.topic && SLEEP.test(e.item) && !NAP.test(`${e.item} ${e.fields.note}`) && dayOf(e) === D.day);
        if (was) return { ok: false, error: `nothing was saved: this night has a record already (${was.id}: ${was.fields.note || was.item}). Does he tell of this same night? Then one record: replaces ${was.id}, with everything he said of it in note. Another night ("next day", "the night before") is a record of its own with its own day; day unclear when his words do not tell which. Only for a second sleep of that day: new true` };
      }
    }
    if (ev.type === "purchase.recorded" && ev.status === "paid" && !ev.new && ctx?.ceoMessage != null && !ctx.confirmed && !numbersIn([ctx.ceoMessage]).has(ev.fields.amount) && !/\b(?:again|another|one more|also|same|two|twice|otra|otro)\b/i.test(ctx.ceoMessage)) {   // "the Honda", after "rotated the tires, cost 1,500": he names no price, so it is the purchase that stands there already (handover 71)
      const was = store.search({ item: ev.item, type: "purchase.recorded", status: "paid", named: true, limit: 20 }).find((e) => e.state === "done" && !e.type.startsWith("imported.") && e.request_id !== ev.request_id && now() - e.ts < 3600000 && nowOf(e).amount === ev.fields.amount && !store.gone().has(e.id));
      if (was && D.named && D.day !== purchaseDay(was)) return { ok: false, error: `nothing was saved: this purchase is there already (${was.id}). Is only its day another one? Publish status corrected with follows ${was.id}, day and day_words. A second real purchase: new true` };
      if (was) return { ok: true, covered: true, event_id: was.id, state: "done", note: "this purchase is saved already, from his message before; nothing was added" };
    }
    if (ev.type === "purchase.recorded") {   // the budget it belongs to: the one the model names, when he has it; else the one whose words are in the name
      const all = currentBudgets(), b = ev.fields.budget && all.find((x) => x.key === budgetKey(ev.fields.budget)), none = /^(?:none|no budget)$/i.test(ev.fields.budget ?? ""), fits = ["paid", "planned"].includes(ev.status) ? all.find((x) => fitsBudget(x, ev.item)) : null;
      if (b) ev.fields.budget = b.item; else if (none && ev.status === "corrected") ev.fields.budget = "none"; else if (fits) ev.fields.budget = fits.item; else { if (ev.fields.budget && !none && ev.status === "corrected") return { ok: false, error: `no budget "${ev.fields.budget}" is set; his budgets: ${all.map((x) => x.item).join(", ") || "none"}` }; delete ev.fields.budget; }
    }
    if (allowedTypes && !allowedTypes.includes(ev.type)) return { ok: false, error: `${ev.type} is not on the bus yet (allowed now: ${allowedTypes.join(", ")}); do it the old way` };
    if (ev.type === "topic.created" && ev.fields.def && ctx?.ceoMessage != null) {   // fix 6: sensible required fields; the date is never one, code fills it
      for (const f of ev.fields.def.fields) if (f.type === "date" || squash(f.name) === "date") delete f.required;
      ev.fields.required = ev.fields.def.fields.filter((f) => f.required).map((f) => f.name);
      if (!ev.fields.required.length && !/\b(nothing|none|no fields?)\b.{0,20}\brequired/i.test(ctx.ceoMessage)) return { ok: false, error: "not saved: mark as required the fields a line would mean nothing without (never the date), then publish again" };
    }
    if (ev.type === "topic.created" && ctx?.ceoMessage != null && params.asked !== true) return { ok: false, covered: true, error: "not made: he did not ask for a new list. If he asked for something you cannot do (move money, order, call, send), say that and record nothing; a plain fact goes to a topic that is there or is a note without a topic." };
    if (ev.type === "topic.created") {   // B9: refused when the name or the file exists; the same request is kept as one
      const same = store.search({ item: ev.item, type: "topic.created", named: true, limit: 20 }).find((e) => e.request_id && e.request_id === ev.request_id);
      if (same) return { ok: true, duplicate: true, event_id: same.id, state: same.state, file: same.fields.file, tell_ceo: "This topic was already made from this message; the first result stands.", note: "the same event was already stored" };
      const have = topics(ev.fields.owner);
      if (have.some((x) => sameName(x.topic, ev.item) || x.file === ev.fields.file) || fs.existsSync(path.join(root, ev.fields.owner, "state", ev.fields.file))) return { ok: false, error: `a topic or file with that name already exists for ${ev.fields.owner}; use it (bus_read view topics, agent ${ev.fields.owner})`, topics: have.map((x) => x.topic) };
    }
    if (ev.type === "topic.field_added") {   // 59 point 3: a definition can get a new OPTIONAL field later; old lines stay as they are
      const def = loadDef(root, ev.fields.owner, ev.item);
      if (!def) return { ok: false, error: `no topic definition "${ev.item}" for ${ev.fields.owner} (bus_read view topics lists them)` };
      if (def.fields.some((f) => squash(f.name) === squash(ev.fields.field.name))) return { ok: false, error: `${def.name} already has the field "${ev.fields.field.name}"` };
    }
    if (ev.type === "owner.changed") {
      // A2: change of owner. The purchase is found by code (follows names it when the item has more than one); its lines stay, a "moved" line goes to each owner's file.
      const same = ev.request_id ? store.search({ item: ev.item, type: "owner.changed", named: true, limit: 20 }).find((e) => e.request_id === ev.request_id && e.fields.to_owner === ev.fields.to_owner) : null;
      if (same) return { ok: true, duplicate: true, event_id: same.id, state: same.state, tell_ceo: "This exact move was already stored from this message, so nothing new was written; the first result stands.", note: "the same event was already stored; this is the first result" };
      const all = store.search({ item: ev.item, status: "paid", type: "purchase.recorded", named: true, limit: 100 }).filter((e) => e.state === "done");
      if (!all.length) return { ok: false, error: `no purchase of "${ev.item}" to move; closest: ${closest(ev.item, store.itemNames()).join(", ") || "none"}` };
      let fit = ev.follows ? all.filter((e) => e.id === ev.follows) : all;
      fit = fit.filter((e) => effOwner(e) !== ev.fields.to_owner);
      if (!fit.length) return { ok: false, error: `"${ev.item}" is already with ${ev.fields.to_owner.toUpperCase()}; nothing to move` };
      if (fit.length > 1) return { ok: false, which: fit.map((e) => ({ event_id: e.id, owner: effOwner(e), amount: e.fields.amount, currency: e.fields.currency })), error: `more than one purchase of "${ev.item}" could move: ask the CEO which one, then publish again with follows set to its event ID. Nothing was written.` };
      const p0 = fit[0]; ev.follows = p0.id; ev.fields.from_owner = effOwner(p0); ev.fields.amount = p0.fields.amount; ev.fields.currency = p0.fields.currency;
    }
    if (ev.type === "purchase.recorded" && ev.fields.owner_unknown) {   // new purchase, owner left out: the owner of the same item bought before, else the agent must ask the CEO
      const before = store.search({ item: ev.item, type: "purchase.recorded", named: true, limit: 100 }).filter((e) => e.state === "done" && ["planned", "paid"].includes(e.status)).sort((a, b) => a.seq - b.seq).pop();
      if (!before) return { ok: false, error: `no owner given and "${ev.item}" was never bought before: decide by the Whose file guidance, or ask the CEO 'CHO or CLO?' with ceo.asked, then publish again with owner (clo or cho). Nothing was written.` };
      ev.fields.owner = effOwner(before); ev.fields.owner_from_history = true;
    }
    if (ev.type === "purchase.recorded" && ["corrected", "refunded"].includes(ev.status)) {
      // A1: a correction or a refund belongs to the owner of the purchase it follows, in the same file, whoever reports it. Code finds that purchase.
      const found = findPurchase(ev); if (!found.ok) return found;
      if (!named_ && ctx?.ceoMessage != null && !ctx.confirmed) ev.fields.currency = nowOf(found.paid).currency ?? ev.fields.currency; const paid = found.paid, now_ = effOwner(paid) ?? ev.fields.owner ?? "clo"; ev.follows = paid.id; ev.fields.owner = now_; ev.fields.topic = now_ === paid.fields.owner && (paid.fields.file || !paid.fields.imported) ? (paid.fields.topic ?? null) : null;
      if (now_ === paid.fields.owner) { if (paid.fields.file) ev.fields.file = paid.fields.file; if (paid.fields.columns) ev.fields.columns = paid.fields.columns; }
      if (ev.status === "corrected") {   // the day stays, unless he says another one
        D = theDay(p, ctx, { old: { day: purchaseDay(paid) } }); if (D.error || D.day === "unclear") return askDay(ev, D.error ?? "Nothing was changed: that is no single day. He is asked automatically: answer OK.");
        if (D.named || purchaseDay(paid)) ev.fields.day = D.day; if (D.words) ev.fields.day_words = D.words;
      }
    }
    // a topic of free notes (lifestyle, health plan) is the owner's ordinary file: the thing and a note, no fields
    if ((ev.type === "record.logged" || ev.type === "purchase.recorded") && ev.fields.topic && !ev.fields.file && loadDef(root, ev.fields.owner, ev.fields.topic)?.free) {
      if (ev.type === "record.logged" && ev.fields.values) { ev.fields.note = [ev.fields.note, ...Object.entries(ev.fields.values).filter(([k, v]) => String(v).trim() && !["item", "what", "date"].includes(squash(k)) && !String(ev.fields.note ?? "").includes(String(v))).map(([, v]) => v)].filter(Boolean).join("; "); ev.fields.values = null; }
      ev.fields.topic = null;
    }
    if ((ev.type === "record.logged" || ev.type === "purchase.recorded") && ev.fields.topic && !ev.fields.file) {
      const t = topicFile(ev.fields.owner, ev.fields.topic, ev.type === "purchase.recorded" ? "purchase" : "record");
      if (t.error) return { ok: false, error: t.error, topics: t.topics };
      const def = ev.type === "record.logged" ? loadDef(root, ev.fields.owner, ev.fields.topic) : null;
      if (def && ev.fields.owner === "clo" && /^vehicle/.test(norm(def.name)) && def.fields.some((x) => x.name === "vehicle")) {   // "the car" (handover 77, B4): the one vehicle that is recorded; none or more than one: he is asked, once
        const v = ev.fields.values ?? {}, k = Object.keys(v).find((x) => squash(x) === "vehicle"), plain = !String(v[k] ?? "").trim() || BARE_CAR.test(String(v[k]).trim()), known = plain ? vehicles() : [], asked = ctx?.draft && norm(ctx.draft.topic ?? "") === norm(def.name) && ctx.draft.owner === "clo" && ctx.draft.vehicle;
        if (plain && (known.length === 1 || (asked && !known.length))) ev.fields.values = { ...v, [k ?? "vehicle"]: known[0] ?? (String(v[k] ?? "").trim() || "car") };
        else if (plain && ctx?.ceoMessage != null && !ctx.confirmed && (k || def.fields.some((x) => x.name === "vehicle" && x.required))) return { ok: false, missing: ["vehicle"], ask_vehicle: true, given: Object.fromEntries(Object.entries(v).filter(([x]) => x !== k)), ...(D.named ? { given_day: { day: D.day, day_words: D.words } } : {}), error: `not saved: ${def.name} needs the vehicle${known.length ? ` (he has ${known.join(", ")})` : ", and none is recorded yet"}: ask him which one, then publish again with ALL values` };
      }
      if (def) {   // 59 point 3: required fields, types and choices are checked BEFORE anything is stored
        const look = (values) => checkValues(def, values, ev.fields.note, ctx?.ceoMessage ?? null, ctx?.ceoWords ? [].concat(ctx.ceoWords, ctx.old?.data ? [Object.values(ctx.old.data).join(" ; ")] : []) : null, D.day === "unclear" ? null : D.day);
        let c = look(ev.fields.values); const d = ctx?.draft;
        if (!c.ok && c.missing.length && !c.errors.length && d && d.owner === ev.fields.owner && norm(d.topic) === norm(def.name)) {   // his message before this one said a part of it: code adds what is still missing, when the two do not speak of different things
          const other = Object.entries(d.values).some(([k, v]) => c.given[k] !== undefined && squash(c.given[k]) !== squash(v)), add = Object.fromEntries(Object.entries(d.values).filter(([k]) => c.given[k] === undefined));
          if (!other && Object.keys(add).length) { const c2 = look({ ...add, ...c.given }); if (c2.ok) c = c2; }
        }
        if (!c.ok) return { ok: false, missing: c.missing.length ? c.missing : undefined, given: c.given, ...(D.named ? { given_day: { day: D.day, day_words: D.words } } : {}), fields: def.fields, error: `not saved: ${[c.missing.length ? `${def.name} needs ${c.missing.join(" and ")}: ask him for exactly these, then publish again with ALL values, the ones he gave before too` : "", ...c.errors].filter(Boolean).join("; ")}` };
        const cols = splitColumns(t.columns);
        const u = unitsFor(def, c, ctx); if (u.ask.length) return { ok: false, ask_unit: u.ask, day: D.day, error: "Nothing was saved: he is asked for the unit automatically. Answer OK and write nothing about it.", tell_agent: "He is asked automatically." };
        ev.fields.data = c.data; if (Object.keys(u.units).length) ev.fields.units = u.units; ev.fields.said = said(def, c.data, u.units); ev.fields.values = toColumns(def, cols, c.data, u.units); ev.fields.note = ""; ev.fields.topic = def.name;
      }
      ev.fields.file = t.file; if (t.csv) ev.fields.csv = true; if (ev.type === "purchase.recorded") ev.fields.columns = t.columns;
      if (t.csv && ev.type === "record.logged" && !ev.fields.values && ev.fields.note) { const nc = splitColumns(t.columns).find((c) => /^(note|notes)\b/i.test(c)); if (!nc) return { ok: false, error: `the csv file of topic "${ev.fields.topic}" has no note column: log values by column name`, columns: splitColumns(t.columns) }; ev.fields.values = { [nc]: ev.fields.note }; }
      if (ev.type === "record.logged" && ev.fields.values) {   // B8: values by column name, checked against the topic's columns
        if (!(t.csv ? splitColumns(t.columns).length >= 2 : columnsKnown(t.columns))) return { ok: false, error: `the columns of topic "${ev.fields.topic}" are not known to the bus; log a note without values instead`, topics: topics(ev.fields.owner).map((x) => x.topic) };
        const cols = splitColumns(t.columns), unknown = Object.keys(ev.fields.values).filter((k) => matchColumn(cols, k) < 0);
        if (unknown.length) return { ok: false, error: `unknown column ${unknown.map((u) => `"${u}"`).join(", ")} for topic "${ev.fields.topic}"; use the names in columns. Nothing was written.`, columns: cols };
        ev.fields.columns = t.columns;
      }
    }
    // Another agent already published the same purchase (same price, owner, item) a moment ago. When both come from different CEO messages
    // the host's message IDs say so and nothing is held back; when code cannot tell, it is treated as a repeat and the agent must say so.
    if (ev.type === "purchase.recorded" && !ev.new) {
      const same = store.recentSame({ type: ev.type, item: ev.item, status: ev.status, owner: ev.fields.owner, amount: ev.fields.amount, sinceMs: 10 * 60 * 1000, excludeRequest: ev.request_id ?? "" });
      if (same && same.from_agent !== from && !(ev.host_msg && same.host_msg === 1)) {
        return { ok: true, duplicate: true, event_id: same.id, state: same.state, tell_ceo: `This purchase was already recorded by ${same.from_agent} a moment ago (${same.id}), so nothing new was written. Tell the CEO that it counted as the same purchase; if it was a second real purchase, publish again with new true.`, note: "already recorded; nothing more to do" };
      }
    }
    if (ev.type === "purchase.recorded" && ev.status === "paid" && !ev.follows) {
      const planned = store.search({ item: ev.item, status: "planned", type: "purchase.recorded", named: true, limit: 1 })[0];
      if (planned && planned.fields.owner === ev.fields.owner && planned.state === "done") ev.follows = planned.id; // code, not the model, links a payment to its plan
    }
    if (ev.type === "record.logged" && ctx?.ceoMessage != null && !ctx.confirmed) {   // a unit in a free text is his too
      const texts = [ctx.ceoMessage, ...[].concat(ctx.ceoWords ?? []).slice().reverse()].map(String), std = standards(), own = (dim, s) => (dim === "mass" ? std[/\bweigh/i.test(s) ? "body weight" : "gym weight"] : dim === "distance" ? std.distance : std["body length"]) ?? null;
      if (!ev.fields.data) { ev.item = ev.item && asHeSaid(ev.item, texts, own); if (ev.fields.note) ev.fields.note = asHeSaid(ev.fields.note, texts, own); }
    }
    if (his_ && ev.type === "record.logged" && !ev.fields.topic && ev.fields.owner === "cho" && !ev.new && loadDef(root, "cho", "workout tracker") && TRAINS.test(ev.item) && !/pain|hurt|ache|sore|stiff|injur|goal|plan\b|rest|\bno\b|skip/i.test(`${ev.item} ${ev.fields.note}`)) return { ok: false, error: "not saved: exercise of any kind goes under topic workout tracker with its fields in values (exercise, duration, distance). Only if it is no exercise, publish this record again with new true" };
    if (his_ && ev.type === "record.logged" && ev.fields.owner === "cho" && ev.fields.data?.exercise && RESTS.test(String(ev.fields.data.exercise).trim())) return { ok: false, error: "not saved: a rest day is no workout: publish it as owner cho, item rest day, with a note and no topic" };
    if (ev.type === "record.logged" && !ev.fields.topic && ev.fields.owner === "cho" && !ev.new && loadDef(root, "cho", "body measurements") && /\b(weigh\w*|weight|waist|body fat)\b\D{0,20}\d/i.test(`${ev.item} ${ev.fields.note}`)) return { ok: false, error: "not saved: this is a body measurement: publish it with topic body measurements and its number fields in values" };
    if (ev.type === "record.logged" && (!ev.fields.topic || norm(ev.fields.topic) === "lifestyle") && ev.fields.owner === "clo" && !ev.new && loadDef(root, "clo", "tv shows") && /\bwatch(ed|ing)\b/i.test(`${ev.item} ${ev.fields.note}`)) return { ok: false, error: "not saved: a show he watched goes under topic tv shows with its fields in values; if a required field is missing, ask him. Only if it is no show, publish this record again with new true" };
    if (ev.type === "record.logged" && !ev.fields.topic && ev.fields.owner === "clo" && !ev.new && ctx?.ceoMessage != null && !ctx.confirmed && loadDef(root, "clo", "reading list") && /\b(?:books?|novels?|read|reading)\b/i.test(`${ev.item} ${ev.fields.note}`)) return { ok: false, error: "not saved: a book goes under topic reading list with title and what (to read, reading, finished) in values. Only if it is no book, publish this record again with new true" };
    if (ev.type === "record.logged" && ["cho", "clo"].includes(ev.fields.owner)) {   // 59 point 2: the same thing as a purchase AND as a record without a topic: only the purchase
      const words = (s) => norm(s).split(/[^a-z0-9]+/).filter(Boolean), mine = words(ev.item);
      const within = (a, b) => a.length > 0 && a.every((w) => b.includes(w));
      const bought = ev.request_id && store.search({ type: "purchase.recorded", includeTests: true, limit: 50 }).find((e) => e.request_id === ev.request_id && e.state === "done" && e.fields.owner === ev.fields.owner && (!ev.fields.topic || norm(e.fields.topic ?? "") === norm(ev.fields.topic)) && (within(words(e.item), mine) || within(mine, words(e.item))));
      if (bought) return { ok: true, duplicate: true, stored: false, covered: true, event_id: bought.id, state: "done", tell_agent: `NOT stored as a record: the purchase of "${bought.item}" from this message already holds it. Nothing more to do.` };
      if (!ev.fields.topic && !ev.new && /\b(bought|paid|ordered|purchased)\b/i.test(`${ev.item} ${ev.fields.note}`) && /\d/.test(ev.fields.note)) return { ok: false, stored: false, error: "not stored: this reads as a purchase. Publish purchase.recorded (item, status, amount, currency, owner) and no record. Only if it is not a purchase, publish this record again with new true." };
    }
    if (ev.type === "alert.raised") {   // B14: the kind must be on the list; an agent woken by an alert may not raise one
      const cfg = loadReactions(rxFile);
      if (!cfg.alerts[ev.fields.kind]) return { ok: false, error: `unknown alert kind "${ev.fields.kind}": use one of ${Object.keys(cfg.alerts).join(", ")}`, kinds: Object.keys(cfg.alerts) };
      const m = /^agent:[a-z]+:bus:(bus-\d+-\d+):/.exec(ctx?.sessionKey ?? ""); const src = m ? store.get(m[1]) : null;
      if (src && (src.type === "alert.raised" || (src.type === "ceo.asked" && src.fields.pending?.alert))) return { ok: false, error: "no reaction to a reaction: an agent woken by an alert does not raise another" };
    }
    let onlyDay = null; if (ev.type === "purchase.recorded" && ev.status === "corrected" && ev.follows) {   // it is that amount already: he is told, and there is no new line
      const paid = store.get(ev.follows), last = store.search({ item: paid.item, type: "purchase.recorded", status: "corrected", named: true, limit: 100 }).filter((x) => x.state === "done" && x.follows === paid.id && x.request_id !== ev.request_id).sort((a, b) => a.seq - b.seq).pop(), f = (last ?? paid).fields, was = purchaseDay(paid);
      const sum = f.amount === ev.fields.amount && f.currency === ev.fields.currency && (!p.budget || (ev.fields.budget ?? "none") === (f.budget ?? "none")); if (sum && ev.fields.day && ev.fields.day !== was) onlyDay = `Changed: ${paid.item}, ${f.amount} ${f.currency}, to ${dayShort(ev.fields.day, astDay(now()))}`;
      const mine = store.search({ item: paid.item, type: "purchase.recorded", status: "corrected", named: true, limit: 100 }).some((x) => x.follows === paid.id && x.request_id === ev.request_id);
      if (!mine && (!p.budget || (ev.fields.budget ?? "none") === (f.budget ?? "none")) && f.amount === ev.fields.amount && f.currency === ev.fields.currency && (ev.fields.day ?? null) === (was ?? null)) return { ok: true, stored: false, same_amount: { item: paid.item, amount: f.amount, currency: f.currency }, tell_agent: "Nothing was changed: it is that amount already, and he is told so automatically. Did he mean that he did not pay it or buy it? Then publish record.takenback with follows." };
    }
    if (ev.follows && store.get(ev.follows)?.fields.old_id) ev.fields.follows_old = store.get(ev.follows).fields.old_id;
    if (from === "coo" && ctx?.ceoMessage != null && !ctx.confirmed) { const last = (ctx.last?.has(ev.follows) || ctx.last?.has(ev.fields.moves)), ask = last && params.sure !== false ? null : namedOrConfirmed(ev, params, params.sure === false ? "" : ctx.ceoMessage); if (ask) return ask; }
    if (ctx?.old?.event && sameAs(ev, ctx.old.event)) return { ok: true, stored: false, unchanged: take.whatOf(ctx.old.event).replace(/ \(\d{4}-\d\d-\d\d\)$/, ""), event_id: ctx.old.event.id, state: "done", tell_agent: "Nothing was changed: the record already says exactly this, and he is told so. Did he correct something that is not in it yet (a unit, a word, a day)? Then publish it again with that" };
    if (doubt) return { ok: false, ask_currency: doubt, day: ev.fields.day, error: "Nothing was saved: he is asked for the currency automatically. Answer OK and write nothing about it.", tell_agent: "He is asked automatically." };
    if (ctx?.redo) { const had = alreadyStored(ev, ctx.redo); if (had) return { ...(had.type === "calendar.requested" && had.state === "done" ? calendarResult(had.id) : { ok: true, event_id: had.id, state: had.state }), restored: true }; }
    if (ev.host_msg && ctx?.sessionKey) ev.fields = { ...ev.fields, _sess: createHash("sha1").update(ctx.sessionKey).digest("hex").slice(0, 10) };   // which session made it: the same CEO message in ANOTHER session is a redelivery
    const pub = store.publish(ev, { deadlineMs: limits.wakeMs * (limits.retries + 1) + 30000 });
    const stored = pub.event;
    if (pub.duplicate && ev.type === "record.logged") return { ok: true, duplicate: true, stored: false, event_id: stored.id, state: stored.state, tell_agent: `NOT stored again: a record with the same owner, topic and numbers from this message is already stored (${stored.id}, ${stored.item}). If it is a second real one (another time of day, another thing), publish it again with new true.` };
    if (pub.duplicate && ev.type === "calendar.requested" && stored.state === "done" && store.writesOf(stored.id).length) return { ...calendarResult(stored.id), duplicate: true, tell_ceo: "This exact event was already stored from this message, so nothing new was written; the first result stands." };
    if (pub.duplicate) return { ok: true, duplicate: true, event_id: stored.id, state: stored.state, result: stored.result, tell_ceo: "This exact event was already stored from this message, so nothing new was written; the first result stands.", note: "the same event was already stored; this is the first result" };
    try {
      if (ev.type === "setting.changed") return finishWrites(stored);
      if (ev.type === "alert.raised") { const x = await react(stored, {}); return { ok: true, event_id: stored.id, state: x.state, proposal: x.proposal, note: x.note, proposal_id: x.proposal_id }; }
      if (ev.type === "ceo.asked") { store.setState(stored.id, "open"); return { ok: true, event_id: stored.id, state: "open", note: "stored as open: any session of any agent sees it with bus_read view open and closes it with bus_finish when the CEO answers, in any channel" }; }
      if (["purchase.recorded", "budget.set", "record.logged", "owner.changed", "topic.created", "topic.field_added"].includes(ev.type)) {
        const r = finishWrites(stored); if (onlyDay) r.instead_of = onlyDay;
        if (ev.type === "topic.created") return { ...r, file: ev.fields.file, required: ev.fields.required, tell_ceo: `Made. Required fields: ${ev.fields.required.join(", ") || "none"}. Tell him which fields you took as required.` };
        if (ev.type === "topic.field_added") return r;
        if (ideas) { try { const l = lastTime(store.get(stored.id)); if (l) r.last_time = l; } catch { /* only an extra */ } return r; }
        const bp = r.ok ? budgetPassed(store.get(stored.id)) : null;
        if (bp) try {   // the alert is made by code; the reaction runs now; its text comes back to the agent that told us, who tells the CEO
          const a = store.publish({ type: "alert.raised", from: "coo", to: null, request_id: ev.request_id + "#budget", item: "budget.passed", status: "raised", follows: stored.id, fields: { kind: "budget.passed", detail: bp, summary: null }, new: false, test: 0, host_msg: false, woken: true }).event;
          const x = await react(a, bp); r.reaction = { kind: "budget.passed", state: x.state, proposal: x.proposal, note: x.note };
        } catch { /* the purchase itself is saved; only the alert about the budget is not */ }
        return r;
      }
      if (ev.type === "calendar.requested") return await calendar(stored);
      if (ev.type === "question.asked") { const r = await dispatcher.deliver(stored); return r.ok ? { ok: true, event_id: stored.id, state: "done", answer: r.answer } : { ok: false, event_id: stored.id, error: r.error, state: "failed" }; }
    } catch (e) {
      return { ok: false, event_id: stored.id, state: store.get(stored.id).state, error: "not recorded: it could not be written completely. The program finishes it by itself: do not publish it again and do not say it is recorded." };
    }
    return { ok: false, error: "unhandled type" };
  }

  // what a paid purchase is today, after its corrections
  const nowOf = (e) => store.search({ item: e.item, type: "purchase.recorded", status: "corrected", named: true, limit: 100 }).filter((x) => x.state === "done" && x.follows === e.id).sort((a, b) => a.seq - b.seq).pop()?.fields ?? e.fields;
  // ---- whose number is it? (handover 70, part 3) His pets stand in the pet list; others were kept as "<name>, weight" in his notes.
  const petField = () => loadDef(root, "clo", "pet care")?.fields.find((f) => /^(?:dog|pet|cat|animal|name)\b/i.test(f.name))?.name ?? null;
  function names() { const f = petField(); return { pets: f ? [...new Set(topicRows("clo", "pet care").map((r) => r[f]).filter(Boolean))] : [] }; }
  const BARE_CAR = /^(?:(?:the|my|our|his|el|mi)\s+)?(?:car|vehicle|auto|carro|coche)$/i;   // no name of a vehicle
  function vehicles() { const by = new Map(); for (const t of ["vehicle maintenance", "vehicle parts"]) for (const r of topicRows("clo", t)) { const v = String(r.vehicle ?? "").trim(); if (v && !BARE_CAR.test(v)) by.set(norm(v), v); } return [...by.values()]; }
  // what is open and has no date: the last word about each thing counts
  function openItems() { const by = new Map(); for (const e of store.search({ type: "record.logged", includeTests: true, limit: 1e5 }).filter((x) => x.state === "done" && x.fields.owner === "cos").sort((a, b) => a.seq - b.seq)) by.set(norm(e.item), e); return [...by.values()].filter((e) => e.status === "open").map((e) => ({ event_id: e.id, item: e.item, since: astDay(e.ts) })); }

  const take = createTakeBack({ store, root, topics, allRows, writable: (f) => WRITABLE(f), now });
  // a file as it counts today: without the lines that were taken back and the lines that say so (for the model; the file itself is never changed)
  function visibleText(agent, file, text) {
    if (oldTests().files.has(`${agent}/${file}`)) text = text.split("\n").filter((l, i) => !oldTest(agent, file, l, i + 1)).join("\n");
    const gone = store.gone(), hide = new Set(), all = store.db.prepare("select w.line from writes w join events e on e.id = w.event_id where w.agent = ? and w.file = ? and e.type = 'record.takenback'").all(agent, file); if (!gone.size && !all.length) return text; for (const w of all) hide.add(w.line);
    for (const id of gone) { for (const w of store.writesOf(id)) if (w.agent === agent && w.file === file) hide.add(w.line); for (const s of store.get(id)?.fields.sources ?? []) if (s.file === `${agent}/${file}`) for (const l of (s.text ?? "").split(/\r?\n/)) hide.add(l); }
    return text.split("\n").filter((l) => { const x = l.replace(/\r$/, ""); return !hide.has(x) && !gone.has(looseId(agent, file, x)); }).join("\n");
  }
  // the unit of every number of a record that has one: what he said, else his standard; else he is asked (handover 66)
  function unitsFor(def, c, ctx) {
    const units = {}, ask = [], texts = ctx?.ceoMessage != null ? [ctx.ceoMessage, ...[].concat(ctx.ceoWords ?? []).slice().reverse()].map(String) : null;
    for (const f of def.fields) {
      const v = c.data[f.name], own = fieldUnit(f), dim = own && dimOf(own); if (typeof v !== "number" || !dim) continue; const raw = c.units?.[f.name] ?? null;
      if (ctx?.units?.[f.name]) { units[f.name] = ctx.units[f.name]; continue; }   // his answer to the question
      if (!texts || ctx.confirmed) { units[f.name] = raw ?? ctx?.old?.units?.[f.name] ?? own; continue; }
      { const named = ctx.old?.units ? unitsNamed(texts[0], dim) : [], was = ctx.old?.units?.[f.name], wv = ctx.old?.data?.[f.name], other = named.filter((u) => u !== was), u = named.includes(raw) && raw !== was ? raw : other.length === 1 ? other[0] : null;   // "no, I meant lbs": only the unit is corrected, the number stays his (handover 78, A2)
        if (u && was && typeof wv === "number" && !quantities(texts[0], dim).length && (v === wv || Math.abs(convert(wv, was, u) - v) <= Math.max(0.06, v * 0.015))) { units[f.name] = u; c.data[f.name] = wv; continue; } }
      const h = saidBy(texts, dim, v, raw, [own, ...Object.keys(DIMS[dim])]); if (h) c.data[f.name] = h.value; if (h?.unit) { units[f.name] = h.unit; continue; }
      if (h && raw && texts && unitsNamed(texts[0], dim).includes(raw)) { units[f.name] = raw; continue; }   // "no, cm": the unit alone, for the number he said before
      if (ctx.old?.units?.[f.name]) { units[f.name] = ctx.old.units[f.name]; continue; }   // "sorry, 83" after "82 kg"
      units[f.name] = own; if (!f.kind || !h) continue;
      const pair = KINDS[f.kind], other = pair.find((x) => x !== own), q = def.fields.find((x) => x.required && x.type === "text"), last = fieldValues(def.owner, def, f, { q: q ? c.data[q.name] : undefined }).at(-1)?.value, off = (u) => Math.abs(convert(h.value, u, own) - last) / last;
      if (!f.chosen || (last > 0 && off(own) > 0.2 && (["body weight", "body length"].includes(f.kind) || off(other) <= 0.2))) ask.push({ field: f.name, value: h.value, options: f.chosen ? [own, other] : pair, kind: f.kind, remember: !f.chosen });
    }
    return { units, ask };
  }
  function writeDef(ev) {   // the definition file is made from the stored event, so a restart can finish it
    const f = ev.fields;
    if (ev.type === "topic.created" && f.def && !loadDefFile(root, f.owner, f.name)) saveDef(root, f.def);
    if (ev.type === "topic.field_added") { const d = loadDefFile(root, f.owner, f.name); if (d && !d.fields.some((x) => squash(x.name) === squash(f.field.name))) saveDef(root, { ...d, fields: [...d.fields, f.field] }); }
  }
  function finishWrites(ev) {
    writeDef(ev);
    writers.plan(ev);
    const all = writers.run(ev);
    if (!all) throw new Error("a line is missing");
    store.setState(ev.id, "done", { result: { landed: store.writesOf(ev.id).map((w) => `${w.agent}/${w.file}`) } });
    return { ok: true, event_id: ev.id, state: "done", landed: store.writesOf(ev.id).map((w) => `${w.agent}/${w.file}`), follows: ev.follows ?? undefined };
  }

  // fix 2: the status says what really happened to the journal, never what was asked
  const outcomeOf = (ev, plan) => (plan.conflict ? "conflict" : plan.deleted ? "deleted" : plan.needsApproval || plan.waiting ? "delete-pending-approval" : ev.fields.moves ? "moved" : "written");
  // the lines and the status of a calendar event are stored as ONE change, so a stop leaves either no plan or the whole plan
  const planEntry = (ev) => store.tx(() => {
    if (store.writesOf(ev.id).length) return null;
    const plan = planCalendar(ev, root);
    if (plan.error) { store.setStatus(ev.id, "refused"); store.setState(ev.id, "failed", { reason: plan.error }); return plan; }
    for (const l of plan.lines) store.addWrite(ev.id, l.tag, l.agent, l.file, l.line);
    store.setStatus(ev.id, outcomeOf(ev, plan)); return plan;
  });
  const resultOf = (e) => (e.status === "deleted" ? { deleted: true } : e.status === "delete-pending-approval" ? { pending_approval: true } : e.status === "conflict" ? { conflict: true } : { written: true });
  // what he is told about an entry that is already there (done again after a stop, or finished by another process): read from its stored lines
  function calendarResult(id) {
    const e = store.get(id), [name, start, end, , , jid, , detail] = (store.writesOf(id).at(-1)?.line ?? "").split("|").map((x) => x.trim()), base = { ok: true, event_id: id, state: e.state };
    if (e.status === "deleted") return { ...base, deleted: name, start, end, journal_event_id: jid };
    if (e.status === "delete-pending-approval") return { ...base, needs_approval: true, journal_event_id: jid, entry: name, start, end };
    if (e.status === "conflict") return { ...base, conflict: /reason=overlaps ([^;]*)/.exec(detail ?? "")?.[1] ?? "another entry", proposal: null };
    return { ...base, landed: ["cos/calendar-journal.md"], start: e.fields.start, end: e.fields.end };
  }
  async function calendar(ev) {
    const plan = planEntry(ev);
    if (!plan) { writers.run(ev); store.setState(ev.id, "done", { result: resultOf(store.get(ev.id)) }); return calendarResult(ev.id); }   // another process has planned it
    if (plan.error) return { ok: false, event_id: ev.id, error: plan.error };
    writers.run(ev);
    const note = ev.fields.note ?? undefined;
    if (plan.conflict && ideas) { store.setState(ev.id, "done", { result: { conflict: true } }); return { ok: true, event_id: ev.id, state: "done", conflict: plan.conflict.with, proposal: null, note }; }
    if (plan.conflict) {
      const r = await dispatcher.deliver(store.get(ev.id), `A calendar conflict: ${ev.fields.title} ${ev.fields.start} to ${ev.fields.end} overlaps ${plan.conflict.with}. The conflict line is already written. Propose the nearest free slot of the same length.`);
      return { ok: true, event_id: ev.id, state: store.get(ev.id).state, conflict: plan.conflict.with, proposal: r.answer ?? null, note };
    }
    if (plan.waiting) { store.setState(ev.id, "done", { result: { pending_approval: true, already: true } }); return { ok: true, event_id: ev.id, state: "done", needs_approval: true, already_waiting: true, journal_event_id: plan.waiting, entry: plan.entry.name, start: plan.entry.start, end: plan.entry.end, tell_ceo: `Nothing is deleted. He is asked automatically (approve ${plan.waiting}): write nothing about it, answer OK.` }; }
    if (plan.needsApproval) { store.setState(ev.id, "done", { result: { pending_approval: true } }); return { ok: true, event_id: ev.id, state: "done", needs_approval: true, journal_event_id: plan.needsApproval, entry: plan.entry.name, start: plan.entry.start, end: plan.entry.end, tell_ceo: `Nothing is deleted yet. He is asked automatically (approve ${plan.needsApproval}): write nothing about it, answer OK.` }; }
    if (plan.deleted) { store.setState(ev.id, "done", { result: { deleted: true } }); return { ok: true, event_id: ev.id, state: "done", deleted: plan.deleted, start: plan.entry.start, end: plan.entry.end, journal_event_id: ev.fields.delete_of, landed: ["cos/calendar-journal.md"] }; }
    store.setState(ev.id, "done", { result: { written: true } });
    const ad = ev.fields.all_day, days = ad ? { days: ad.days, first_day: ad.first_day, last_day: ad.last_day, tell_days: `All-day entry: ${ad.days} day${ad.days === 1 ? "" : "s"}, ${ad.first_day}${ad.days === 1 ? "" : " to " + ad.last_day} (stored as ${ev.fields.start} to ${ev.fields.end}). Tell the CEO the days.` } : {};
    return { ok: true, event_id: ev.id, state: "done", landed: ["cos/calendar-journal.md"], note, start: ev.fields.start, end: ev.fields.end, ...days };
  }

  // Read-only search over the old state files (lines written before the bus). Bus lines (they carry "event: bus-") are found through the store instead.
  // 58 step 1, point 3: every budget record, old lines of the CFO's budget file and bus events together, oldest first. The newest per item is the current budget.
  const BSTOP = new Set(["the", "a", "an", "my", "of", "for", "and", "budget", "monthly", "weekly", "yearly", "annual", "month", "week", "year", "standing", "per", "set", "new"]);
  const oneOf = (w) => w.replace(/(?:ies|y)$/i, "").replace(/(?:es|s)$/, "") || w, budgetName = (item) => norm(item).replace(/-/g, " ").split(" ").filter((w) => w && !BSTOP.has(w)).sort();
  const budgetKey = (item) => budgetName(item).map(oneOf).join(" ") || norm(item);   // "eating-out" and "eating out", "grocery" and "groceries" are one budget (handover 70)
  const AMT = /(?:\b(DOP|USD|EUR)\s*(\d[\d,]*(?:\.\d+)?))|(?:(\d[\d,]*(?:\.\d+)?)\s*(DOP|USD|EUR)\b)/i;
  function budgetRecords() {
    const recs = store.imported("imported.budget").filter((e) => !store.gone().has(e.id)).map((e, i) => ({ key: budgetKey(e.item), item: e.item, amount: e.fields.amount, currency: e.fields.currency, period: e.fields.period ?? null, date: e.fields.date ?? "0000-00-00", order: i, source: "before the bus", line: e.fields.sources[0].text }));
    const p = path.join(root, "cfo", "state", "budget.md"), known = importedLines().get("cfo/budget.md");
    if (fs.existsSync(p)) fs.readFileSync(p, "utf8").split("\n").forEach((l, i) => {
      if (!l.trim() || l.startsWith("#") || /bus-\d{14}-\d{4}/.test(l) || known?.has(l.replace(/\r$/, "")) || (store.gone().size && store.gone().has(looseId("cfo", "budget.md", l.replace(/\r$/, ""))))) return;
      const f = l.split("|").map((x) => x.trim()); if (f.length < 3 || !/^\d{4}-\d{2}-\d{2}/.test(f[0]) || !/budget/i.test(f[1])) return;
      const m = AMT.exec(f.slice(2).join(" | ")); if (!m) return;
      const per = /\b(week|month|year)/i.exec(f.slice(1).join(" "));
      recs.push({ key: budgetKey(f[1]), item: f[1], amount: Number((m[2] ?? m[3]).replace(/,/g, "")), currency: (m[1] ?? m[4]).toUpperCase(), period: per ? per[1].toLowerCase() : null, date: f[0].slice(0, 10), order: 1e5 + i, source: "before the bus", line: l });
    });
    for (const e of store.search({ type: "budget.set", limit: 500 }).filter((x) => x.state === "done")) recs.push({ key: budgetKey(e.item), item: e.item, amount: e.fields.amount, currency: e.fields.currency, period: e.fields.period ?? null, date: new Date(e.ts - 4 * 3600 * 1000).toISOString().slice(0, 10), order: 1e6 + e.seq, source: "bus", event_id: e.id });
    return recs.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.order - b.order));
  }
  const newerThan = (recs, r) => recs.some((x) => x.key === r.key && (x.date > r.date || (x.date === r.date && x.order > r.order)));
  // What came from the old system: file -> the lines that are records here (so the same line in its file is not found twice).
  let importedCache = { n: -1, map: new Map() };
  function importedLines() {
    const n = store.db.prepare("select count(*) c from events where type like 'imported.%'").get().c;
    if (importedCache.n !== n) { const map = new Map(); for (const e of store.imported()) for (const s of e.fields.sources ?? []) { if (!map.has(s.file)) map.set(s.file, new Set()); for (const l of (s.text ?? "").split(/\r?\n/)) map.get(s.file).add(l); } importedCache = { n, map }; }
    return importedCache.map;
  }
  // Our own old live tests (handover 68): kept in the store as imported.test and in their files, and never in a number, a list, the week or an answer. Only a search that asks for tests finds them.
  let testCache = { n: -1, files: new Map() };
  function oldTests() {
    let n; try { n = store.db.prepare("select count(*) c from events where type in ('imported.test', 'imported.stopped')").get().c; } catch (e) { if (store.db.isOpen === false) return testCache; throw e; }   // closed: what was known last
    if (testCache.n !== n) { const files = new Map(); for (const e of [...store.imported("imported.test"), ...store.imported("imported.stopped").filter((x) => x.fields.was_test)]) for (const s of e.fields.sources ?? []) { if (!files.has(s.file)) files.set(s.file, new Set()); if (s.text === undefined) files.get(s.file).add(s.line); else for (const l of s.text.split(/\r?\n/)) files.get(s.file).add(l); } testCache = { n, files }; }
    return testCache;
  }
  function oldTest(agent, file, line, n = null) { const t = oldTests().files.get(`${agent}/${file}`); return !!t && (t.has(String(line).replace(/\r$/, "")) || (n !== null && t.has(n))); }
  hideTests(root, (l, n) => oldTest("cos", "calendar-journal.md", l, n));
  const fold = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const clip = (text, words) => {   // a very long line: its start, the part with the words, its end
    if (text.length <= 600) return text; const at = Math.min(...words.map((w) => fold(text).indexOf(w)).filter((x) => x >= 0), text.length), end = text.length - 160; if (at < 160 || at > end - 100) return text.slice(0, 300) + " ... " + text.slice(-260);
    const from = Math.max(160, at - 60); return text.slice(0, 160) + (from > 160 ? " ... " : "") + text.slice(from, Math.min(end, from + 220)) + " ... " + text.slice(end); };
  // Every line, old and new: the imported records, the lines the bus wrote, and what stands in a file without being either. A purchase is one match, not one per file.
  function allRows({ tests = false } = {}) {
    const rows = [], known = importedLines(), mine = new Map(), day = (ts) => astDay(ts);
    const gone = store.gone(), loose = [...gone].some((x) => x.startsWith("line-"));
    for (const e of store.imported()) { const f = e.fields; if (!f.sources || gone.has(e.id) || (e.type === "imported.test" && !tests)) continue; rows.push({ event_id: e.id, agent: f.sources[0].file.split("/")[0], file: f.sources[0].file.split("/").slice(1).join("/"), date: f.date ?? null, line: f.sources[0].text, all: f.sources.map((s) => s.text).join("\n"), source: "before the bus" }); }
    for (const w of store.db.prepare("select w.*, e.type, e.ts, e.status, json_extract(e.fields_json, '$.day') happened, json_extract(e.fields_json, '$.day_words') said_day from writes w join events e on e.id = w.event_id where w.done = 1 order by w.rowid").all()) {
      const k = `${w.agent}/${w.file}`; if (!mine.has(k)) mine.set(k, new Set()); mine.get(k).add(w.line);
      if ([".cfo", ".h", ".new"].includes(w.tag) || w.type === "topic.created" || w.type === "record.takenback" || w.agent === "cos" || gone.has(w.event_id)) continue;
      rows.push({ agent: w.agent, file: w.file, date: (w.status === "corrected" && isDate(w.happened) ? w.happened : null) ?? /^"?(\d{4}-\d{2}-\d{2})/.exec(w.line)?.[1] ?? (isDate(w.happened) ? w.happened : day(w.ts)), ...(w.happened === "unclear" ? { vague: w.said_day } : {}), line: w.line, all: w.line, source: "bus", event_id: w.event_id });   // vague: he named no day, the date is only when he told it
    }
    for (const a of AGENTS) {
      const dir = path.join(root, a, "state"); if (!fs.existsSync(dir)) continue;
      for (const f of fs.readdirSync(dir).filter((x) => /\.(md|csv|txt)$/.test(x) && !x.startsWith("send-log"))) {
        const had = known.get(`${a}/${f}`), wrote = mine.get(`${a}/${f}`);
        for (const [i, raw] of fs.readFileSync(path.join(dir, f), "utf8").split("\n").entries()) { const l = raw.replace(/\r$/, ""); if (!l.trim() || (!tests && oldTest(a, f, l, i + 1)) || l.startsWith("#") || had?.has(l) || wrote?.has(l) || (/bus-\d{14}-\d{4}/.test(l) && a !== "cos")) continue; const event_id = looseId(a, f, l); if (loose && gone.has(event_id)) continue; rows.push({ event_id, loose: true, agent: a, file: f, date: /\b(\d{4}-\d{2}-\d{2})\b/.exec(l)?.[1] ?? null, line: l, all: l, source: a === "cos" && /bus-\d{14}/.test(l) ? "bus" : "before the bus" }); }
      }
    }
    return rows;
  }
  // The number that Google gives a calendar entry is of no use to the AI and looks like a key: it is never sent. The rest of the line goes through the filter as before (handover 67).
  const noGoogle = (r) => (r.agent === "cos" && /\bgoogle=/.test(r.all) ? { ...r, line: cutGoogle(r.line), all: cutGoogle(r.all) } : r), cutGoogle = (s) => s.replace(/;\s*google=[\w-]+|\bgoogle=[\w-]+(?:;\s*)?/g, "").replace(/[ |]+$/, "");
  // A line of a table with tabs says little alone: the names of its columns are put before the values, from the header above it in its file (handover 67).
  function named() {
    const heads = new Map(); return (r) => { const c = (r.line ?? "").split("\t"); if (c.length < 3) return r; const k = `${r.agent}/${r.file}#${c.length}`;
      if (!heads.has(k)) { const p = path.join(root, r.agent, "state", r.file), h = fs.existsSync(p) ? fs.readFileSync(p, "utf8").split("\n").map((l) => l.replace(/\r$/, "")).find((l) => l.split("\t").length === c.length) : null; heads.set(k, h ?? null); }
      const h = heads.get(k); if (!h || h === r.line) return r; const line = h.split("\t").map((n, i) => (c[i].trim() ? `${n.trim() || "column " + (i + 1)}: ${c[i].trim()}` : "")).filter(Boolean).join("; "); return { ...r, line, all: line }; };
  }
  function searchAll(q, { agent, from, to, tests } = {}) {
    const words = fold(q).split(/[\s,;]+/).filter(Boolean); if (!words.length) return { matches: [], count: 0 };
    const rows = allRows({ tests }).map(noGoogle).map(named()), budgets = budgetRecords();
    const fit = rows.filter((r) => (!agent || r.agent === agent || fold(r.all).includes("owner: " + agent)) && (!from || (r.date && !r.vague && r.date >= from)) && (!to || (r.date && !r.vague && r.date <= to))).map((r) => { const t = fold(r.all); return { ...r, hits: words.filter((w) => t.includes(w)).length }; });
    let hit = fit.filter((r) => r.hits === words.length), some = false;
    if (!hit.length && words.length > 1) { const best = Math.max(0, ...fit.map((r) => r.hits)); hit = best ? fit.filter((r) => r.hits === best) : []; some = hit.length > 0; }
    hit = hit.map((r, i) => ({ ...r, i })).sort((x, y) => (x.date === y.date ? y.i - x.i : (y.date ?? "") > (x.date ?? "") ? 1 : -1));   // newest first, lines without a date last
    const dates = hit.map((r) => r.date).filter(Boolean);
    return { count: hit.length, some, newest: dates[0], oldest: dates.at(-1), matches: hit.slice(0, 20).map(({ all, hits, i, loose, ...r }) => {
      const m = { ...r, line: clip(all.includes("\n") && !words.every((w) => fold(r.line).includes(w)) ? all : r.line, words) }; if (!m.date || m.vague) delete m.date;
      const br = r.agent === "cfo" && r.file === "budget.md" ? budgets.find((x) => x.line === r.line) : null;
      if (br && newerThan(budgets, br)) { m.newer_exists = true; m.note = "a newer record of this budget exists: this line is OUT OF DATE; use view budget"; } return m;
    }) };
  }

  // ---- numbers worked out by code (handover 63)
  // the nights he told: one value per day, the last one said for that day counts
  function nights({ from, to } = {}) {
    const by = new Map();
    for (const e of store.search({ type: "record.logged", includeTests: true, limit: 1e6 }).filter((x) => x.state === "done" && x.fields.owner === "cho").reverse()) { const said = `${e.item} ${e.fields.note ?? ""} ${e.fields.said ?? ""}`; if (!/\b(sleep|slept|night)\b/i.test(said)) continue; const h = sleepHours(said); if (h === null || isVague(e)) continue; by.set(!e.fields.day && /\byesterday\b/i.test(e.fields.note ?? "") ? astDay(e.ts - 86400000) : dayOf(e), h); }   // an old record has no day of its own: as before
    for (const r of allRows()) { if (r.source === "bus" || r.agent !== "cho" || !r.date || by.has(r.date) || !/\b(sleep|slept)\b/i.test(r.line)) continue; const h = sleepHours(r.line.replace(/\d{4}-\d{2}-\d{2}/g, " ").replace(/\S*-\d{3,}\S*/g, " ")); if (h !== null) by.set(r.date, h); }
    return [...by].map(([date, value]) => ({ date, value })).filter((x) => (!from || x.date >= from) && (!to || x.date <= to)).sort((a, b) => (a.date < b.date ? -1 : 1));
  }
  // one number field of a topic, line by line from its file, so old and new lines count alike
  function fieldValues(owner, def, f, { from, to, q, but, rows } = {}) {
    const t = topics(owner).find((x) => sameName(x.topic, def.name)); if (!t) return [];
    const cols = splitColumns(t.columns), i = matchColumn(cols, f.column ?? f.name), shared = i < 0 || def.fields.filter((x) => squash(x.column ?? x.name) === squash(f.column ?? f.name)).length > 1, words = fold(q ?? "").split(/\s+/).filter(Boolean), out = [], own = fieldUnit(f), dim = own && dimOf(own); out.without = 0;
    for (const r of allRows().sort((a, b) => (a.source === "bus") - (b.source === "bus"))) {   // the old lines first, then those of the bus in their order
      if (but && r.event_id === but) continue;
      if (r.agent !== owner || r.file !== t.file || !r.date || ((from || to) && r.vague) || (from && r.date < from) || (to && r.date > to) || !words.every((w) => fold(r.line).includes(w))) continue;
      const cells = t.csv ? parseCsvLine(r.line) : r.line.replace(/^\s*\|/, "").replace(/\|\s*$/, "").split("|").map((x) => x.trim()), text = shared ? cells.slice(1).join(" ; ") : cells[i] ?? "";
      const isWeight = shared && /^weight$/i.test(f.name), m = (isWeight ? WEIGHS : shared ? new RegExp(`\\b${f.name.replace(/[^\w ]/g, ".")}\\b([^\\d;,]{0,6})(-?\\d[\\d,]*(?:\\.\\d+)?)`, "i") : /()(-?\d[\d,]*(?:\.\d+)?)/).exec(text); if (!m || (isWeight && LOST.test(m[1]))) continue;
      let value = Number(m[2].replace(/,/g, "")), said; if (dim) { const u = unitAfter(text.slice(m.index + m[0].length), dim) ?? (f.unit ? null : own); if (!u) { out.without += 1; continue; } said = u; value = convert(value, u, own); if (u !== own) value = Math.round(value * 10) / 10; }   // a number without a unit is not guessed: it is not used, and it is counted
      out.push({ date: r.vague ? null : r.date, value, ...(rows ? { key: r.line } : {}), ...(said && said !== own ? { said } : {}), ...(but ? { line: r.line.split("|").map((x) => x.trim()).filter((x) => x && !/^[—-]$|^(?:run|event|msg|bus|seed)[-:]/.test(x)).join(" | ") } : {}) });
    }
    out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)); return out;
  }
  const isNumber = (f) => f.type === "number" || f.type === "integer";
  function numbers(q) {
    const want = String(q.item ?? q.q ?? "").trim(); if (!want) return { ok: false, error: "give item: sleep, or the name of a number field such as weight" };
    if (/^(hours of )?(sleep|slept|nights?)( hours)?$/i.test(want)) return { ok: true, view: "numbers", item: "sleep", unit: "hours", under_6_hours: nights(q).filter((x) => x.value < 6).length, ...series(nights(q)) };
    const all = []; for (const o of ["cho", "clo", "cfo"]) if (!q.agent || q.agent === o) for (const t of topics(o)) { const d = loadDef(root, o, t.topic); for (const f of d?.fields.filter(isNumber) ?? []) all.push({ o, d, f }); }
    const hit = all.filter((x) => squash(x.f.name) === squash(want) && (!q.topic || sameName(q.topic, x.d.name)));
    if (!hit.length) return { ok: false, error: `no number field "${want.slice(0, 40)}"`, fields: all.map((x) => `${x.f.name} (${x.d.name})`) };
    const many = hit.map((x) => { const l = fieldValues(x.o, x.d, x.f, q); return { topic: x.d.name, field: x.f.name, unit: x.f.unit, ...series(l), ...(l.without ? { lines_without_a_unit: l.without, note_unit: "these old lines have a number without a unit: they are not used" } : {}) }; }).filter((x, i, a) => x.count || a.every((y) => !y.count) && i === 0);
    return { ok: true, view: "numbers", ...(many.length === 1 ? many[0] : { series: many }) };
  }
  // the last time before this one, for a chief who wants to say something new: the same purchase, or the same number
  function lastTime(ev) {
    const today = ev.type === "purchase.recorded" ? purchaseDay(ev) : dayOf(ev), ago = (d) => (d ? daysBetween(d, today) : null); if (isVague(ev)) return null;
    if (ev.type === "purchase.recorded" && ev.status === "paid") { const b = store.search({ item: ev.item, type: "purchase.recorded", status: "paid", named: true, limit: 50 }).filter((e) => e.state === "done" && e.id !== ev.id && e.ts <= ev.ts && e.request_id !== ev.request_id).map((e) => ({ ...e, on: purchaseDay(e) ?? "" })).filter((e) => e.on <= today).sort((x, y) => (x.on < y.on ? -1 : x.on > y.on ? 1 : x.ts - y.ts || x.seq - y.seq)).pop(); if (!b) return null; const d = b.on || null; return { date: d, days_ago: ago(d), amount: b.fields.amount, currency: b.fields.currency, ...(b.fields.currency === ev.fields.currency ? { difference: round(ev.fields.amount - b.fields.amount) } : {}) }; }
    if (ev.type !== "record.logged" || !ev.fields.data) return null;
    const def = loadDef(root, ev.fields.owner, ev.fields.topic); let out = {}; const same = def?.fields.find((f) => f.required && f.type === "text"), q = same ? ev.fields.data[same.name] : undefined;
    for (const f of def?.fields.filter(isNumber) ?? []) { const v = ev.fields.data[f.name]; if (v === undefined) continue; const l = fieldValues(ev.fields.owner, def, f, { q, but: ev.id }).filter((x) => x.date && x.date <= today); const p = l.at(-1), own = fieldUnit(f), u = ev.fields.units?.[f.name], mine = own && u ? convert(v, u, own) : v; if (p) out[f.name] = { date: p.date, days_ago: ago(p.date), value: p.value, difference: Math.round((mine - p.value) * 10) / 10, ...(own && dimOf(own) ? { unit: own } : {}), line: p.line }; }
    // one line for all; a time over another distance is no comparison
    if (out.duration && out.distance?.difference !== 0) for (const k of ["duration", "distance"]) if (out[k]) delete out[k].difference;
    const line = Object.values(out)[0]?.line; for (const x of Object.values(out)) delete x.line; if (line && def.fields.length > 3 && same) out.line = line;
    return Object.keys(out).length ? out : null;
  }
  // ---- the whole life at a glance (handover 64, part 3): one short block per area, worked out by code
  const TRAINS = /\b(gym|train\w*|workout|run|ran|running|squats?|bench\w*|deadlifts?|press|crossfit|swim\w*|cycling|bike|ride|yoga|pilates|padel|tennis|soccer|football|basketball|hike|hiking|boxing|cardio|walk\w*|stretch\w*)\b/i;
  const cellsOf = (r, csv) => (csv ? parseCsvLine(r.line) : r.line.replace(/^\s*\|/, "").replace(/\|\s*$/, "").split("|")).map((x) => x.trim());
  const plainCell = (x) => (x && !/^(?:[—-]|(?:run|event|msg|bus|seed)[-:].*)$/.test(x) ? x : null);
  // the lines of one topic, old and new, with their cells by field name; the old lines first
  function topicRows(owner, name) {
    const t = topics(owner).find((x) => sameName(x.topic, name)), def = loadDef(root, owner, name); if (!t || !def) return []; const cols = splitColumns(t.columns);
    return allRows().filter((r) => r.agent === owner && r.file === t.file && r.date).sort((a, b) => (a.source === "bus") - (b.source === "bus")).map((r, i) => { const c = cellsOf(r, t.csv); return { i, date: r.date, ...(r.vague ? { vague: r.vague } : {}), event_id: r.event_id, line: r.line, ...Object.fromEntries(def.fields.map((f) => [f.name, plainCell(c[matchColumn(cols, f.column ?? f.name)] ?? "")])) }; }).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.i - b.i));
  }
  function glance(q, view) {
    const today = astDay(now()), at = new Date(now() - 4 * 3600000).toISOString().slice(0, 16).replace("T", " "), day = (d, n) => new Date(Date.parse(d + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);
    const from = q.from ?? (view === "month" ? today.slice(0, 8) + "01" : day(today, -6)), to = q.to ?? today, within = (d) => d && d >= from && d <= to, here = (r) => !r.vague && within(r.date), out = { ok: true, view, from, to, today };
    const n = nights({ from, to }), s = series(n); out.sleep = n.length ? { nights: s.count, average_hours: s.average, short_nights_under_6: n.filter((x) => x.value < 6).length, shortest: s.lowest } : "nothing recorded";
    const loose = allRows().filter((r) => r.agent === "cho" && r.file === "health-plan.md" && here(r) && TRAINS.test(r.line.split("|")[1] ?? "") && !/pain|hurt|ache|sore|goal|plan\b/i.test(r.line.split("|").slice(1, 3).join(" "))).map((r) => ({ date: r.date, exercise: r.line.split("|")[1].trim() }));
    const tr = [...topicRows("cho", "workout tracker").filter(here), ...loose], kinds = {}; for (const r of tr) { const k = String(r.exercise ?? "training").toLowerCase(); kinds[k] = (kinds[k] ?? 0) + 1; }
    out.training = tr.length ? { days: new Set(tr.map((r) => r.date)).size, entries: tr.length, kinds, last: tr.map((r) => r.date).sort().at(-1) } : "nothing recorded";
    if (n.length && tr.length) { const short = n.filter((x) => x.value < 6).map((x) => x.date), days = new Set(tr.map((r) => r.date)); out.sleep_and_training = { training_days_after_a_short_night: short.filter((d) => days.has(d)).length, training_days_after_a_longer_night: n.filter((x) => x.value >= 6 && days.has(x.date)).length, short_nights_without_training: short.filter((d) => !days.has(d)).length }; }
    const bd = loadDef(root, "cho", "body measurements"), bf = bd?.fields.find((f) => f.name === "weight"), w = bf ? fieldValues("cho", bd, bf, { from, to }).map(({ date, value }) => ({ date, value })) : []; if (w.length === 1) out.body = { weight: w[0].value, date: w[0].date, unit: bf.unit }; else if (w.length) out.body = { first_weight: w[0], last_weight: w.at(-1), change: Math.round((w.at(-1).value - w[0].value) * 10) / 10, unit: bf.unit };
    const all_ = read("cfo", { view: "purchases" }), bought = all_.filter((x) => within(x.date) && x.currency), sums = {}, off = notCounted(all_.filter((x) => !x.date || within(x.date)), true); for (const x of bought) sums[x.currency] = round((sums[x.currency] ?? 0) + x.amount);
    const over = currentBudgets().map((b) => ({ budget: b.item, amount: b.amount, currency: b.currency, per: b.period, ...budgetState(b) })).filter((b) => b.over).map(({ budget, amount, currency, per, spent, over: o }) => ({ budget, amount, currency, per, spent, over: o }));
    if (bought.length || over.length || off.tell_ceo) out.money = { spent: sums, purchases: bought.length, biggest: [...bought].sort((a, b) => b.amount - a.amount).slice(0, 3).map((x) => ({ item: x.item, amount: x.amount, currency: x.currency })), ...(over.length ? { budgets_passed: over } : {}), ...off };
    const cur = currentEntries(readJournal(root)), show = (r) => ({ title: titleOf(r.name), day: r.start.slice(0, 10), weekday: dayName(r.start.slice(0, 10)), ...(r.start.endsWith("00:00") && r.end.endsWith("00:00") ? { all_day: true } : { start: r.start.slice(11) }) }), by = (a, b) => (a.start < b.start ? -1 : 1), end = view === "month" ? 30 : 7;
    const was = cur.filter((r) => r.start.slice(0, 10) >= from && r.start.slice(0, 10) <= to && r.start <= at).sort(by), comes = to >= today ? cur.filter((r) => r.start > at && r.start.slice(0, 10) <= day(today, end)).sort(by) : []; if (was.length || comes.length) out.calendar = { was: was.slice(-8).map(show), comes: comes.slice(0, 8).map(show), comes_until: day(today, end) };
    const fin = topics("clo").flatMap((t) => { const d = loadDef(root, "clo", t.topic); if (!d || d.free) return []; const first = d.fields.find((f) => f.required)?.name; return topicRows("clo", t.topic).filter((r) => here(r) && d.fields.some((f) => /^(finished|completed|done)\b/i.test(r[f.name] ?? ""))).map((r) => ({ what: r[first], list: t.topic, day: r.date })); }); if (fin.length) out.finished = fin.slice(-6);
    const paid = store.search({ type: "purchase.recorded", status: "paid", includeTests: true, limit: 1e5 }).filter((e) => e.state === "done"), planned = store.search({ type: "purchase.recorded", status: "planned", includeTests: true, limit: 1e5 }).filter((e) => e.state === "done" && !paid.some((p) => p.follows === e.id || (norm(p.item) === norm(e.item) && p.ts >= e.ts))).sort((a, b) => a.ts - b.ts);
    const asked = store.search({ type: "ceo.asked", includeTests: true, limit: 50 }).filter((e) => e.state === "open"); const todo = openItems(); if (planned.length || asked.length || todo.length) out.open = { ...(todo.length ? { open_items: todo.slice(-8).map((x) => x.item) } : {}), planned_purchases: planned.slice(0, 4).map((e) => ({ item: e.item, amount: e.fields.amount, currency: e.fields.currency })), questions_to_him: asked.slice(0, 3).map((e) => e.fields.question) };
    return out;
  }
  // ---- everything that counts now, for the pages of the CIO (handover 71): corrections done, nothing that was taken back, no test entries. Only read, only for code.
  function forPages() {
    const today = astDay(now()), real = (x) => !isTest(x), json = (r) => r.line;
    const paidAll = store.search({ type: "purchase.recorded", status: "paid", includeTests: true, limit: 1e6 }).filter((e) => e.state === "done"), fixed = new Set(store.search({ type: "purchase.recorded", status: "corrected", includeTests: true, limit: 1e6 }).filter((e) => e.state === "done").map((e) => e.follows));
    const budgets = currentBudgets(), budgetOf = (x) => budgets.find((b) => inBudget(b, x))?.item ?? "", owner = new Map(paidAll.map((e) => [e.id, effOwnerOf(e)]));
    const purchases = read("cfo", { view: "purchases", with_ids: true }).filter((x) => real(x.item)).map((x) => ({ date: x.date, kind: x.amount < 0 ? "return" : "purchase", item: x.item, area: owner.get(x.id) === "cho" ? "health" : owner.has(x.id) ? "home" : "", budget: budgetOf(x), amount: x.amount, currency: x.currency, corrected: fixed.has(x.id) ? "yes" : "no" }));
    const planned = store.search({ type: "purchase.recorded", status: "planned", includeTests: true, limit: 1e5 }).filter((e) => e.state === "done" && real(e.item) && !paidAll.some((p) => p.follows === e.id || (norm(p.item) === norm(e.item) && p.ts >= e.ts))).map((e) => ({ date: astDay(e.ts), item: e.item, amount: e.fields.amount, currency: e.fields.currency }));
    const set = budgets.filter((b) => real(b.item)).map((b) => { const s = budgetState(b); return { budget: b.item, amount: b.amount, currency: b.currency, period: b.period, period_from: s?.period_from, period_to: s?.period_to }; });
    const calendar = read("coo", { view: "calendar" }).entries.map((e) => ({ start: e.start, end: e.end, title: titleOf(e.name), all_day: /00:00$/.test(e.start) && /00:00$/.test(e.end) ? "yes" : "no" }));
    const lists = [], notes = [];
    for (const o of ["cho", "clo", "cfo"]) for (const t of topics(o)) {
      const def = loadDef(root, o, t.topic); if (!def) continue;
      if (def.free) { for (const r of allRows().filter((x) => x.agent === o && x.file === t.file && x.date)) { const c = cellsOf(r, t.csv).slice(1).map(plainCell).filter(Boolean); if (!c.length || !real(c[0]) || /\b(?:planned|paid|corrected|refunded)\b/i.test(c[1] ?? "") || /\bpurchase\b/i.test(c[1] ?? "") || /\b(?:sleep|slept)\b/i.test(c.slice(0, 2).join(" "))) continue; notes.push({ date: r.vague ? "" : r.date, area: o === "cho" ? "health" : "home", what: c.length > 1 ? c[0] : "", note: c.slice(1).join("; ") || c[0] }); } continue; }
      const nums = Object.fromEntries(def.fields.filter(isNumber).map((f) => [f.name, new Map(fieldValues(o, def, f, { rows: true }).map((x) => [x.key, x.value]))])), shares = (f) => def.fields.filter((x) => squash(x.column ?? x.name) === squash(f.column ?? f.name)).length > 1;
      const own = def.fields.find((f) => f.type === "date" && squash(f.column ?? f.name).startsWith("date"));
      lists.push({ name: def.name, owner: o, def, rows: topicRows(o, t.topic).map((r) => ({ date: r.vague ? "" : r.date, ...Object.fromEntries(def.fields.filter((f) => f !== own).map((f) => [f.name, isNumber(f) ? nums[f.name].get(json(r)) ?? null : shares(f) ? null : r[f.name]])) })).filter((r) => !Object.values(r).some((v) => typeof v === "string" && isTest(v))) });
    }
    return { today, purchases, planned, budgets: set, nights: nights(), calendar, open: openItems().filter((x) => real(x.item)).map((x) => ({ since: x.since, item: x.item })), lists, notes };
  }
  // what waits next in the same area, after something was finished, bought or done (part 4). null when nothing waits.
  function waitingNext(ev) {
    const today = astDay(ev.ts), ago = (d) => daysBetween(d, today), f = ev.fields, topic = norm(f.topic ?? ""), said = `${ev.item} ${f.note ?? ""} ${f.said ?? ""} ${Object.values(f.data ?? {}).join(" ")}`;
    const lastOf = (rows, key) => { const m = new Map(); for (const r of rows) if (r[key]) { const k = norm(r[key]); m.set(k, { ...(m.get(k) ?? {}), ...r, since: m.get(k)?.since ?? r.date }); } return [...m.values()]; }, mine = (r) => r.event_id === ev.id, wordsOf = (x) => norm(x).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2), stem = (w) => w.replace(/(?:ing|ed|es|s)$/, ""), did = new Set(wordsOf(said).map(stem)), same = (t) => wordsOf(t).every((w) => did.has(stem(w)));   // what he just did is never what waits next (handover 70)
    if (ev.type === "record.logged" && topic === "reading list" && /\b(finished|done|completed|read it)\b/i.test(said)) {
      const l = lastOf(topicRows("clo", "reading list"), "title").filter((r) => !mine(r) && !same(r.title)), b = l.find((r) => /^(to read|planned|want|next)/i.test(r.what ?? "")) ?? l.find((r) => /^reading|^started/i.test(r.what ?? "") || /\| reading \|/i.test(r.line)); return b ? { key: "book|" + norm(b.title), title: b.title, facts: { waits: "the next book on his list", title: b.title, ...(b.author ? { author: b.author } : {}), state: /to read|planned|want|next/i.test(b.what ?? "") ? "to read" : "begun", on_the_list_since: b.since } } : null;
    }
    if (ev.type === "record.logged" && topic === "tv shows" && /\bfinished\b/i.test(said)) {
      const l = lastOf(topicRows("clo", "tv shows"), "show").filter((r) => !mine(r) && !same(r.show)), s = l.find((r) => r.status === "planned") ?? l.find((r) => r.status === "watching"); return s ? { key: "show|" + norm(s.show), title: s.show, facts: { waits: "the next show on his list", show: s.show, state: s.status, ...(s.season ? { season: Number(s.season) } : {}) } } : null;
    }
    if (/plant/.test(topic)) {
      const d = loadDef(root, f.owner, f.topic), k = d?.fields.find((x) => x.required && x.type === "text")?.name; if (!k) return null; const l = lastOf(topicRows(f.owner, d.name), k).filter((r) => !mine(r) && ago(r.date) >= 5 && !/\b(died|dead)\b/i.test(r.line)).sort((a, b) => (a.date < b.date ? -1 : 1))[0]; return l ? { key: "plant|" + norm(l[k]), title: l[k], facts: { waits: "the plant that has waited longest", plant: l[k], last_time: l.date, days_ago: ago(l.date) } } : null;
    }
    if (/vehicle/.test(topic) || /\b(tires?|tyres?|oil change|brakes?|car|honda|jeep|toyota|motorcycle|mechanic)\b/i.test(said)) {
      const cal = currentEntries(readJournal(root)).filter((r) => r.start.slice(0, 10) > today && !same(titleOf(r.name)) && /\b(car|vehicle|mechanic|oil|tires?|inspection|honda|jeep|service)\b/i.test(titleOf(r.name))).sort((a, b) => (a.start < b.start ? -1 : 1))[0]; if (cal) return { key: "car|" + norm(titleOf(cal.name)), title: titleOf(cal.name), facts: { waits: "the next date for the car", title: titleOf(cal.name), day: cal.start.slice(0, 10) } };
      const l = lastOf(topicRows("clo", "vehicle maintenance").filter((r) => /oil|service|filter|inspection|brake/i.test(r.work ?? "")).map((r) => ({ ...r, k: `${r.vehicle}` })), "k").filter((r) => !mine(r) && !same(r.work) && ago(r.date) >= 90).sort((a, b) => (a.date < b.date ? -1 : 1))[0]; return l ? { key: "service|" + norm(l.k), title: l.work, facts: { waits: "the service of the car: the last one is a while ago", last_service: l.work, vehicle: l.vehicle, day: l.date, days_ago: ago(l.date), ...(l.km ? { km: Number(l.km) } : {}) } } : null;
    }
    if (ev.type === "purchase.recorded" && ev.status === "paid") {
      const paid = store.search({ type: "purchase.recorded", status: "paid", includeTests: true, limit: 1e5 }).filter((e) => e.state === "done"), p = store.search({ type: "purchase.recorded", status: "planned", includeTests: true, limit: 1e5 }).filter((e) => e.state === "done" && e.fields.owner === f.owner && ev.ts - e.ts < 180 * 86400000 && !same(e.item) && !paid.some((x) => x.follows === e.id || (norm(x.item) === norm(e.item) && x.ts >= e.ts))).sort((a, b) => a.ts - b.ts)[0];
      return p ? { key: "plan|" + p.id, title: p.item, facts: { waits: "the oldest thing he planned to buy and has not bought", item: p.item, amount: p.fields.amount, currency: p.fields.currency, planned_on: astDay(p.ts) } } : null;
    }
    return null;
  }
  // records of the same pain before this one
  function painBefore(part, id) { const today = astDay(now()); return allRows().filter((r) => r.agent === "cho" && r.event_id !== id && r.date && !r.vague && daysBetween(r.date, today) <= 60 && new RegExp(`\\b${part}`, "i").test(r.line) && /\b(pain\w*|hurt\w*|ache\w*|aching|sore\w*|migraine\w*)\b/i.test(r.line)).length; }
  // the newest budget of every kind with what is spent in its period, by code
  const budgetWords = (item) => { const l = budgetName(item); return l.length ? l : norm(item).split(" "); };
  const currentBudgets = () => { const by = new Map(); for (const r of budgetRecords()) by.set(r.key, { ...r, older_records: (by.get(r.key)?.older_records ?? -1) + 1 }); return [...by.values()]; };
  const fitsBudget = (b, item) => { const have = norm(item).replace(/-/g, " ").split(" "); return budgetWords(b.item).every((w) => have.some((h) => oneOf(h) === oneOf(w))); };
  const inBudget = (b, x) => (x.budget ? budgetKey(x.budget) === (b.key ?? budgetKey(b.item)) : fitsBudget(b, x.item));   // the budget kept with the purchase, else the words of its name
  function budgetState(b) {
    const p = periodOf(b.period, astDay(now())); if (!p) return null;
    const all = read("cfo", { view: "purchases" }), sum = (from, to) => round(all.filter((x) => x.currency === b.currency && x.date && x.date >= from && x.date <= to && inBudget(b, x)).reduce((a, x) => a + x.amount, 0));
    const spent = sum(p.from, p.to), pace = b.period !== "week" && p.done >= 5 && p.days_left > 0 ? Math.round((spent / p.done) * p.days) : null;
    return { period_from: p.from, period_to: p.to, days_left: p.days_left, spent, ...(spent > b.amount ? { over: round(spent - b.amount) } : { left: round(b.amount - spent) }), ...(pace !== null ? { at_this_pace: pace, at_this_pace_over_or_left: Math.round(Math.abs(pace - b.amount)) } : {}), spent_period_before: sum(p.before.from, p.before.to), window: p.window, ...notCounted(all.filter((x) => inBudget(b, x) && (!x.date || (x.date >= p.from && x.date <= p.to && !x.currency))), true) };
  }
  // a status corrected later (a new entry, the old one stays as it was) is shown as corrected
  const shown = (e) => { const c = store.search({ type: "status.corrected", includeTests: true, limit: 100 }).find((x) => x.follows === e.id); return c ? { ...brief(e), status: c.status, corrected_by: c.id } : brief(e); };
  // a name that is nowhere: names that are nearly the same are offered, else nothing is recorded and nothing is asked back
  const unknown = (item, note) => { const c = closest(item, store.itemNames()).filter((n) => nearly(item, n)); return c.length ? { closest: c, ...(note ? { note } : {}) } : { closest: [], note: nothing(item) }; };
  const nothing = (what) => `Nothing recorded about ${String(what).slice(0, 60)}. Look with other words once if you have not; else tell him exactly that, and ask nothing back`;
  // purchases that are in no total for a time or in no currency, said in one sentence (handover 68). null when there are none
  function notCounted(rows, timed) {
    const d = timed ? rows.filter((x) => !x.date) : [], c = rows.filter((x) => !x.currency && !d.includes(x)); if (!d.length && !c.length) return {};
    const l = [...d, ...c], kind = l.every((x) => /ecommerce|online/i.test(x.topic ?? "")) ? "online " : "", say = (n, w) => `${n} ${kind}purchase${n === 1 ? " has" : "s have"} no ${w}`;
    return { not_counted: { ...(d.length ? { without_a_date: d.length } : {}), ...(c.length ? { without_a_currency: c.length } : {}) }, tell_ceo: `${[d.length && say(d.length, "date"), c.length && say(c.length, "currency recorded")].filter(Boolean).join(", and ")} and ${l.length === 1 ? "is" : "are"} not in this.` };
  }
  function read(caller, q = {}) {
    if (!AGENTS.includes(caller)) return { ok: false, error: "unknown caller" };
    q = Object.fromEntries(Object.entries(q ?? {}).filter(([, v]) => v !== "" && v !== null));   // the model sends the fields it does not use as empty text
    for (const k of ["from", "to"]) if (q[k] !== undefined && (!/^\d{4}-\d{2}-\d{2}$/.test(q[k]) || Number.isNaN(Date.parse(q[k])))) return { ok: false, error: `${k} must be a date YYYY-MM-DD; leave it out for all dates` };
    const includeTests = q.include_tests === true;
    if (q.view === "topics") {   // the owner's topic files a purchase can go to (columns fit) and all its topics
      if (!["cho", "clo", "cfo"].includes(q.agent)) return { ok: false, error: "set agent to the owner (cho, clo or cfo)" };
      const all = topics(q.agent);
      const fieldsOf = (x) => { const d = loadDef(root, q.agent, x.topic); const st = Object.entries(d?.required_when ?? {}), free = (f) => (f.required ? st.filter(([, need]) => !need.includes(f.name)).map(([k]) => k).join(", ") : ""); return d ? { fields: d.fields.map((f) => (free(f) ? { ...f, not_needed_when: free(f) } : f)), required_when: d.required_when, at_least_one: d.at_least_one } : {}; };
      return { ok: true, view: "topics", owner: q.agent, topics: all.map((x) => ({ topic: x.topic, file: x.file, ...fieldsOf(x), columns: (x.csv ? splitColumns(x.columns).length >= 2 : columnsKnown(x.columns)) ? splitColumns(x.columns) : null })), purchase_topics: all.filter((t) => WRITABLE(t.file) && columnsFit(parseColumns(t.columns), t.csv)).map((t) => t.topic), other_topics: all.filter((t) => !(WRITABLE(t.file) && columnsFit(parseColumns(t.columns), t.csv))).map((t) => t.topic) };
    }
    if (q.view === "open") {   // questions asked of the CEO that no one has closed yet; every agent sees all of them
      const rows = store.search({ item: q.item, type: "ceo.asked", named: !!q.item, includeTests: true, limit: 50 }).filter((e) => e.state === "open");
      const out = rows.map((e) => ({ event_id: e.id, asked_by: e.from_agent, item: e.item, question: e.fields.question, options: e.fields.options, pending: e.fields.pending, told: e.fields.told !== false, asked_at: new Date(e.ts).toISOString() }));
      for (const e of rows.filter((x) => x.fields.told === false)) { try { store.setFields(e.id, { ...e.fields, told: true }, e.to_agent); } catch { /* told again next time */ } }   // reading a proposal counts as telling the CEO: once
      const todo = openItems(); return { ok: true, view: "open", open: out, ...(todo.length ? { open_items: todo } : {}) };
    }
    if (q.view === "search") {
      if (!q.q) return { ok: false, error: "give q, the words to look for" };
      const r = searchAll(q.q, { agent: q.agent, from: q.from, to: q.to, tests: includeTests }), stale = r.matches.some((m) => m.newer_exists);
      const notes = [!r.count ? nothing(q.q) : "", stale ? "at least one match is an old budget line that a newer record replaced: use view budget for the current budget" : "", r.some ? "no line holds all the words: these hold some of them" : "", r.count > r.matches.length ? `${r.count} lines match, the newest ${r.matches.length} are shown: narrow it with more words, from and to` : ""].filter(Boolean).join("; ");
      return { ok: true, view: "search", count: r.count, newest: r.newest, oldest: r.oldest, matches: r.matches, ...(notes ? { note: notes } : {}) };
    }
    if (q.view === "told") {   // what the CEO told an agent: events made in that agent's own CEO session, and what the COO took for that agent's area
      if (!AGENTS.includes(q.agent)) return { ok: false, error: "name the agent (coo, cos, cho, cfo or clo)" };
      const rows = store.search({ item: q.item, includeTests, named: !!q.item, limit: 200 }).filter((e) => !["question.asked", "record.takenback"].includes(e.type) && !e.type.startsWith("imported.") && !e.woken && (e.from_agent === q.agent || (e.from_agent === "coo" && (e.fields.owner === q.agent || e.to_agent === q.agent))));
      return { ok: true, view: "told", agent: q.agent, count: rows.length, told: rows.slice(0, 5).map((e) => ({ ...shown(e), told_via: e.from_agent === q.agent ? "the CEO told " + q.agent + " directly" : "the CEO told the COO, for " + q.agent })) };
    }
    if (q.view === "calendar") {
      let rows = inRange(currentEntries(readJournal(root, { tests: includeTests })), q.from, q.to);
      if (!includeTests && !q.title) rows = rows.filter((r) => !isTest(titleOf(r.name)));
      if (q.title) rows = rows.filter((r) => norm(r.name) === norm(q.title) || norm(r.name).includes(norm(q.title)));
      const mins = (r) => Math.round((Date.parse(r.end.replace(" ", "T") + "Z") - Date.parse(r.start.replace(" ", "T") + "Z")) / 60000);
      return { ok: true, view: "calendar", count: rows.length, entries: rows.map((r) => ({ name: r.name, start: r.start, end: r.end, ...(Number.isFinite(mins(r)) ? { minutes: mins(r), in_days: daysBetween(astDay(now()), r.start.slice(0, 10)) } : {}), status: r.status, event_id: r.event })) };
    }
    if (q.view === "budget") {   // the newest budget per item, old lines and bus events together
      let list = currentBudgets(); const items = list.map((x) => x.item);
      if (q.item) { const w = norm(q.item).split(" ").filter(Boolean); const all = list; list = list.filter((x) => w.every((t) => norm(x.item).includes(t))); if (!list.length) { list = all.filter((x) => fitsBudget({ item: q.item }, x.item)); } }   // any form of the name
      return { ok: true, view: "budget", budgets: list.map(({ key, order, line, ...x }) => { const { window, ...s } = budgetState({ key, ...x }) ?? {}; return { ...x, ...s }; }), items, note: "newest record per item; older_records counts the records it replaced; spent, left, over and the pace count the purchases of this budget" };
    }
    if (q.view === "taken_back") { const l = take.things(true); return { ok: true, view: "taken_back", count: l.length, records: l.slice(-40).map((x) => ({ record: x.text, id: x.id })), note: "these were taken back and count nowhere; put back: record.takenback with status put back" }; }
    if (q.view === "numbers") return numbers(q);
    if (q.view === "week" || q.view === "month") return glance(q, q.view);
    if (q.view === "purchases") {   // with_ids too: only for code: every paid purchase with its amount of today, refunds as negative amounts
      const all = store.search({ type: "purchase.recorded", includeTests: true, limit: 1e6 }).filter((e) => e.state === "done").sort((a, b) => a.seq - b.seq), out = new Map(), d = dayOf;
      for (const e of all) { if (e.status === "paid") out.set(e.id, { item: e.item, topic: e.fields.topic, amount: e.fields.amount, currency: e.fields.currency, budget: e.fields.budget, date: d(e) }); else if (e.status === "corrected" && out.has(e.follows)) Object.assign(out.get(e.follows), { amount: e.fields.amount, currency: e.fields.currency, ...(e.fields.budget ? { budget: e.fields.budget } : {}), ...(e.fields.day ? { date: e.fields.day } : {}) }); else if (e.status === "refunded") out.set(e.id, { item: e.item, budget: out.get(e.follows)?.budget, amount: -e.fields.amount, currency: e.fields.currency, date: d(e) }); }
      return q.with_ids ? [...out].map(([id, x]) => ({ id, ...x })) : [...out.values()];
    }
    if (q.view === "spent") {
      // paid adds; a correction replaces the amount of the paid event it follows; a refund takes its amount off. Planned is never spent.
      // One total per currency: DOP and USD are never added together. Old and new purchases together; from and to look at the date of the purchase.
      if (q.item && !store.search({ item: q.item, type: "purchase.recorded", named: true, limit: 1 }).length) {   // "café mugs" is the "café mug", when only one thing fits
        const plain = (s) => fold(norm(s)).split(" ").map((w) => w.replace(/(?<=\w{3})(?:es|s)$/, "").replace(/e$/, "")).join(" "), fit = [...new Set(store.itemNames().filter((n) => plain(n) === plain(q.item)).map(norm))]; if (fit.length === 1) q.item = fit[0];
      }
      const all = store.search({ item: q.item, type: "purchase.recorded", named: !!q.item, includeTests, limit: 1e6 }).filter((e) => e.state === "done" && (!q.agent || !["clo", "cho"].includes(q.agent) || effOwnerOf(e) === q.agent)).sort((a, b) => a.seq - b.seq);
      if (q.item && !all.length) return { ok: true, view: "spent", item: q.item, found: false, ...unknown(q.item, "no purchase of that name; ask the CEO which one, never add different items together") };
      const dateOf = dayOf, inside = (d) => (!q.from && !q.to) || (d !== null && (!q.from || d >= q.from) && (!q.to || d <= q.to));
      const paidNow = new Map(), totals = {}, timed = !!(q.from || q.to);
      for (const e of all) { if (e.status === "paid") paidNow.set(e.id, { date: dateOf(e), item: e.item, amount: e.fields.amount, currency: e.fields.currency, topic: e.fields.topic }); else if (e.status === "corrected" && paidNow.has(e.follows)) Object.assign(paidNow.get(e.follows), { amount: e.fields.amount, currency: e.fields.currency, corrected: true, ...(e.fields.day ? { date: e.fields.day } : {}) }); }
      const round = (n) => Math.round(n * 100) / 100, add = (c, n) => { if (c) totals[c] = round((totals[c] ?? 0) + n); }, paid = [...paidNow.values()].filter((v) => inside(v.date)), back = all.filter((e) => e.status === "refunded" && inside(dateOf(e))), planned = all.filter((e) => e.status === "planned" && inside(dateOf(e)));
      for (const v of paid) add(v.currency, v.amount); for (const e of back) add(e.fields.currency, -e.fields.amount);
      const cur = Object.keys(totals), newest = [...paid].sort((a, b) => ((b.date ?? "") > (a.date ?? "") ? 1 : -1)).slice(0, 40).map(({ topic, ...v }) => ({ ...v, currency: v.currency ?? "not recorded" }));
      return { ok: true, view: "spent", item: q.item ? all[0].item : "everything", ...(q.from || q.to ? { from: q.from, to: q.to } : {}), found: true, totals, spent: cur.length === 1 ? totals[cur[0]] : cur.length ? null : 0, currency: cur.length === 1 ? cur[0] : null, note: [cur.length > 1 ? "more than one currency: give one total per currency, never add them" : "", paid.length > newest.length ? `${paid.length} purchases, the newest ${newest.length} are shown: say so when you list them` : ""].filter(Boolean).join("; ") || undefined, paid_events: paid.length, purchases: newest, refunds: back.length ? back.map((e) => ({ date: dateOf(e), item: e.item, amount: e.fields.amount, currency: e.fields.currency })).slice(-15) : undefined, planned_not_counted: planned.map((e) => e.fields.amount).slice(-30), ...notCounted([...paidNow.values()].filter((v) => v.date === null || inside(v.date)), timed) };
    }
    const since = q.since_hours ? now() - q.since_hours * 3600 * 1000 : undefined;
    const rows = store.search({ agent: q.agent, item: q.item, status: q.status, type: q.type, since, includeTests, named: !!q.item, limit: Math.min(q.limit ?? 20, 100) }).filter((e) => q.type || e.type !== "record.takenback");
    const out = { ok: true, view: "events", count: rows.length, events: rows.map(shown), notices: store.notices(true).length };
    if (q.item && !rows.length) { out.found = false; Object.assign(out, unknown(q.item)); }
    return out;
  }

  function finish(caller, params) {
    const ev = store.get(params?.event_id);
    if (!ev) return { ok: false, error: "no such event" };
    if (ev.type === "ceo.asked") {   // any agent may close an open question with the CEO's answer
      if (ev.state !== "open") return { ok: true, state: ev.state, note: "already closed" };
      const answer = String(params.result ?? "").slice(0, 500); if (!answer.trim()) return { ok: false, error: "give the CEO's answer as the result" };
      store.setState(ev.id, "done", { result: { answer, closed_by: caller } });
      return { ok: true, state: "done", event_id: ev.id, answer, pending: ev.fields.pending, asked_by: ev.from_agent, note: "now finish the pending request with the answer" };
    }
    if (ev.to_agent !== caller) return { ok: false, error: `this event is for ${ev.to_agent}, not you` };
    if (!["accepted", "delivered"].includes(ev.state)) return { ok: true, state: ev.state, note: "already closed" };
    const result = String(params.result ?? "").slice(0, 1500);
    if (!result.trim()) return { ok: false, error: "give a short result" };
    store.setState(ev.id, "done", { result: { answer: result, via: "bus_finish" } });
    return { ok: true, state: "done", event_id: ev.id };
  }

  // At start: finish unfinished writes without duplicates, close calendar events whose line is already written (no wake of the CoS),
  // then re-wake or fail what was left in flight.
  async function recover() {
    try { store.tx(() => {}); } catch { return { writes_completed: 0, redelivered: 0, failed: 0 }; }   // a save that reached the log and not the database is taken over here
    const w = writers.recover(), fixed = w.fixed; let failed = w.failed;
    // An unfinished event is finished at once, whoever started it: every step is one change under the write lock, so two processes cannot do it twice.
    for (const ev of store.unfinished()) {
      try {
        if (ev.type === "ceo.asked") { store.setState(ev.id, "open"); continue; }
        if (ev.type === "status.corrected") { store.setState(ev.id, "done"); continue; }
        if (ev.type === "calendar.requested") {
          if (planEntry(ev)?.error) continue;
          writers.run(ev);
          if (store.writesOf(ev.id).every((x) => x.done)) store.setState(ev.id, "done", { result: { ...resultOf(store.get(ev.id)), closed: "at start" } });
          continue;
        }
        if (!["purchase.recorded", "budget.set", "record.logged", "owner.changed", "topic.created", "topic.field_added", "record.takenback", "setting.changed"].includes(ev.type)) continue;
        writeDef(ev); writers.plan(ev); writers.run(ev);
        if (store.writesOf(ev.id).every((x) => x.done)) store.setState(ev.id, "done", { result: { landed: "completed at start" } });
      } catch { failed += 1; }
    }
    if (failed) trouble("file"); else store.troubleOver("file");
    for (const ev of store.search({ type: "alert.raised", includeTests: true, limit: 50 }).filter((e) => e.state === "held")) await react(ev, {}, { fromHeld: true });   // held for the morning
    const swept = await dispatcher.sweep();
    return { writes_completed: fixed, ...swept };
  }
  // The 15-second check: every line the bus wrote must still be in its file exactly once. A missing or doubled line is reported once (a notice row,
  // the notice recorder and one generic phone alert). The bus never puts a lost line back by itself: someone must look at why it was lost.
  async function verify() {
    const r = writers.verify(), now_ = new Set();
    for (const [kind, list] of [["missing", r.missing], ["doubled", r.doubled]]) {
      for (const x of list) {
        now_.add(`${x.event_id}|${x.tag}|${kind}`);
        if (store.markProblem(x.event_id, x.tag, kind)) {
          const text = `A bus line is ${kind}: event ${x.event_id}, ${x.agent}/${x.file}. The event says done; an agent may have rewritten the file from an older copy. Nothing was put back.`;
          store.addNotice(`${x.event_id}#${kind}${x.tag}`, text); await notifyAll({ event_id: x.event_id, text });
        }
      }
    }
    const lostFiles = new Set([...r.missing, ...r.doubled].map((x) => `${x.agent}/${x.file}`));   // a file with a missing or doubled bus line is already reported: one cause, one alert
    for (const x of (r.changed ?? []).filter((c) => !lostFiles.has(`${c.agent}/${c.file}`))) {
      const id = `file:${x.agent}/${x.file}`; now_.add(`${id}||changed`);
      if (store.markProblem(id, "", "changed")) {
        const text = `An older line of ${x.agent}/${x.file} was changed after the bus wrote to it. The bus does not undo it; someone must look at why.`;
        store.addNotice(`${id}#changed`, text); await notifyAll({ event_id: id, text });
      }
    }
    for (const p of store.problems()) if (!now_.has(`${p.event_id}|${p.tag}|${p.kind}`)) store.clearProblem(p.event_id, p.tag, p.kind);
    return r;
  }
  // Rule 7: the log against the database, at every start and once a day. It repairs nothing; a new difference or a new unreadable line gives ONE alert.
  async function compare(log = () => {}) {
    if (!store.logDir) return null;
    if (!fs.existsSync(store.logDir) && store.meta("log")?.file) { trouble("log"); log("log check: the log folder is not there"); return { ok: false, gone: true }; }
    const c = compareLog(store, store.logDir), known = store.meta("log_alerted") ?? { mark: "", damaged: [], lost: 0 };
    const news = (c.mark && c.mark !== known.mark) || c.damaged_marks.some((m) => !known.damaged.includes(m)) || c.lost > known.lost;
    if (news || c.mark !== known.mark) store.setMeta("log_alerted", { mark: c.mark, damaged: [...new Set([...known.damaged, ...c.damaged_marks])], lost: Math.max(known.lost, c.lost) });
    log(countsLine(c));
    if (news && alertFn) { try { await alertFn(DIFF_TEXT); } catch { /* a failed alert never blocks */ } }
    return c;
  }
  // the line about something that is stored already: for a message done again after a stop, when the agent does not name it a second time
  function told(id) {
    const e = store.get(id); if (!e || e.state !== "done") return null;
    const s = sayFor({ type: e.type, item: e.item, status: e.status, delete_of: e.fields.delete_of, moves: e.fields.moves }, e.type === "calendar.requested" ? calendarResult(id) : { ok: true, event_id: id, state: e.state }, e);
    return s && { ...s, id };
  }
  // numbers of old lines that have no unit, by list: they are kept word for word and not used in an average (handover 66)
  function withoutUnit() { const out = {}; for (const o of ["cho", "clo", "cfo"]) for (const t of topics(o)) { const d = loadDef(root, o, t.topic); for (const f of d?.fields ?? []) if (isNumber(f) && fieldUnit(f)) { const n = fieldValues(o, d, f).without; if (n) out[`${d.name}: ${f.name}`] = n; } } return out; }
  return { forPages, take, standards, withoutUnit, visibleText, waitingNext, painBefore, nights, currentBudgets, budgetState, budgetKey, fitsBudget, inBudget, nowOf, names, openItems, told, compare, publish, read, finish, recover, verify, setAlert, setReactionsFile, topics, store, writers, dispatcher };
}
