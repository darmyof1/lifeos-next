// back.mjs : what the program does itself with his very next message after a save (handover 65): undo it, put it back, correct it. And: what was saved of his last messages. No model.
import { readJournal, currentEntries } from "../bus/src/calendar.js";
import { titleOf } from "../bus/src/ceo.js";
import { whenOf } from "../bus/src/say.js";
import { unitOf as unitWord, dimOf } from "../bus/src/units.js";
import { KEEPS, match, pick } from "../bus/src/takeback.js";
import { currencyWord } from "../bus/src/currency.js";
import { changedName, whenIn } from "./mind.mjs";

const POLITE = "(?:(?:no|oops|sorry|wait|ok|okay|please|hey|oh)[\\s,.!]*)*", END = "(?:\\s+again)?(?:\\s*,?\\s*(?:please|sorry|thanks))*\\s*[.!]*\\s*$";
const UNDO = new RegExp(`^\\s*${POLITE}(?:undo(?: (?:that|it|this|them|the last(?: (?:one|message|entry|record))?))?|(?:that|this|it) was (?:a mistake|an error|wrong|by accident)|scratch (?:that|it)|forget (?:that|it|the last(?: (?:one|entry|record))?)|take (?:that|it|them|this) back|take back (?:that|it|the last(?: (?:one|entry|record))?)|(?:remove|delete|cancel|erase) (?:that|it|them|this|the last(?: (?:one|entry|record))?))${END}`, "i");
const AGAIN = new RegExp(`^\\s*${POLITE}(?:(?:put|bring) (?:it|that|them|this|everything) back|restore (?:it|that|them)|undo the (?:undo|delete))${END}`, "i");
const LAST_ONE = /\bthe last\b/i, SOFT = /\b(?:forget|cancel|delete|remove) (?:it|that|them|this)\b/i;
export const requestIds = (store, messageId) => (messageId ? store.db.prepare(`select * from events where request_id = ? and state = 'done' and type in (${KEEPS.map(() => "?").join(",")}) order by seq`).all("msg:" + messageId, ...KEEPS) : []);

// How one stored event is turned round. Returns the line for him, or null when there is nothing to turn round.
async function turn(id, { bus, root, send }) {
  const e = bus.store.get(id); if (!e) return null; const f = e.fields;
  if (e.type === "record.takenback") return send({ type: "record.takenback", status: e.status === "put back" ? "taken back" : "put back", follows: e.follows }, { confirmed: true });
  if (e.type !== "calendar.requested") return send({ type: "record.takenback", follows: id }, { confirmed: true });
  const rows = readJournal(root), again = (r, more = {}) => { const day = whenOf(r).length === 10; return { type: "calendar.requested", title: titleOf(r.name), domain: r.name.slice(0, 3), start: day ? r.start.slice(0, 10) : r.start, end: r.end, ...(day ? { all_day: true } : {}), ...(/privacy=high/.test(r.detail) ? { private: true } : {}), ...(/block=busy/.test(r.detail) ? { block: "busy", ceo_words: "as it was before" } : {}), ...more }; };
  if (e.status === "deleted") { const old = rows.filter((r) => r.event === f.delete_of && ["written", "pushed"].includes(r.status)).pop(); if (!old) return null; const s = await send(again(old), { confirmed: true }); if (s?.saved) s.text = `Put back: ${titleOf(old.name)}, ${whenOf(old)}`; return s; }
  if (e.status === "moved") { const old = rows.filter((r) => r.event === f.moves && ["written", "pushed"].includes(r.status)).pop(); if (!old || !currentEntries(rows).some((r) => r.event === id)) return null; const s = await send(again(old, { moves: id }), { confirmed: true }); if (s?.saved) s.text = `Back as it was: ${titleOf(old.name)}, ${whenOf(old)}`; return s; }
  return e.status === "written" ? send({ type: "calendar.requested", delete_of: id, ceo_words: "undo" }, { yes: id }) : null;
}
const showing = (e, bus, root) => { if (e.type === "calendar.requested") { const r = readJournal(root).filter((x) => x.event === e.id || x.event === e.fields.delete_of).pop(); return r ? `${titleOf(r.name)}, ${whenOf(r)}` : e.item; } return e.type === "record.takenback" ? e.fields.what : bus.take.whatOf(e); };

// last: his message before this one in this conversation { ids, ts, text }, recent: the ones before, newest first
export async function undoOrPutBack({ bus, root, text, recent, marker, send }) {
  const undo = UNDO.test(text), again = !undo && AGAIN.test(text); if (!undo && !again) return null; const last = recent[0], get = (ids) => ids.map((i) => bus.store.get(i)).filter(Boolean);
  if (undo && SOFT.test(text) && (marker?.kind === "delete" || (marker && !last?.ids.length))) return null;   // "delete it" answers a question of the model
  let evs = get(last?.ids ?? []), direct = evs.length > 0; const isBack = (e) => (e.type === "record.takenback" && e.status === "taken back") || e.status === "deleted";
  if (again) { const m = recent.find((x) => get(x.ids).some(isBack)); if (!m) return { reply: "Nothing was taken back in this conversation, so there is nothing to put back." }; evs = get(m.ids).filter(isBack); direct = true; }
  if (!evs.length) { const m = recent.find((x) => x.ids.length); if (!m) return { reply: "Nothing was saved in this conversation, so there is nothing to take back." }; evs = get(m.ids); }
  if (undo && LAST_ONE.test(text) && !/message/i.test(text) && evs.length > 1) evs = evs.filter((e) => e.type !== "record.takenback").slice(-5);
  const records = evs.filter((e) => !["record.takenback", "calendar.requested"].includes(e.type));
  if (undo && evs.length > 1 && (LAST_ONE.test(text) || !direct) && records.length === evs.length) return { reply: `Which one should I take back: ${evs.map((e) => showing(e, bus, root)).join(" or ")}?`, ask: { kind: "pick", ids: evs.map((e) => e.id), act: "taken back" } };
  if (!direct) {   // not right after it was saved: he sees it and says yes
    const e = evs[0]; if (evs.length > 1 || !records.length) return { reply: `The last I saved here: ${evs.map((x) => showing(x, bus, root)).join("; ")}. Write what to take back, by its name.` }; if (bus.store.gone().has(e.id)) return { reply: `${showing(e, bus, root)} is already taken back. Nothing was changed.` };
    const what = `Take back ${showing(e, bus, root)}?`; return { reply: `${what} Reply yes`, ask: { kind: "change", alone: true, params: { type: "record.takenback", follows: e.id }, text: what } };
  }
  const says = []; for (const e of [...evs].reverse()) { const s = await turn(e.id, { bus, root, send }); if (s) says.push(s); }
  return says.length ? { says } : { reply: "There is nothing to take back. Nothing was changed." };
}

// The few he was just shown: "the second", "January 5", "the 700 one"
export function options(ids, { bus, root }) {
  const cur = currentEntries(readJournal(root)); return ids.map((id) => { const c = cur.find((e) => e.event === id); if (c) { const text = `${titleOf(c.name)}, ${whenOf(c)}`; return { id, text, date: c.start.slice(0, 10), words: match.words(text) }; } const t = bus.take.describeTarget(id); return t ? { id, text: t.what, date: t.date, words: match.words(t.what) } : null; }).filter(Boolean);
}
export const pickOf = (text, ids, ctx, today) => pick(text, options(ids, ctx), today);

// ---- the correction (part 5, with the CEO's yes of 2026-12-30): his very next message, same conversation, within 10 minutes, one record saved, one value that can be meant
const NUM = "(?:us|rd)?\\$?\\s*(\\d[\\d,]*(?:\\.\\d+)?)(?!\\s*:|\\d)\\s*(dop|usd|eur|euros?|pesos?|dollars?|bucks|hours?|hrs?|h|kgs?|kilos?|lbs?|pounds?|libras?|kms?|mi|miles?|millas?|cm|in|inch(?:es)?|pulgadas?|ft|feet|min(?:ute)?s?|%)?", TIME = "(?:at\\s+)?(\\d{1,2})(?::(\\d\\d))?\\s*([ap])\\.?m\\.?|(?:at\\s+)?(\\d{1,2}):(\\d\\d)";
const LEAD = "(?:(?:oh|oops|ups|ah|wait|no|nope|sorry|my bad|my mistake|actually|correction|typo|perd[oó]n)\\b[\\s,.:;!-]*)", MEANT = "(?:i\\s+(?:meant|mean)(?:\\s+to\\s+(?:say|write|type|put))?|it(?:'s|\\s+is|\\s+was)|that(?:'s|\\s+is|\\s+was)|make\\s+(?:it|that)|(?:it\\s+)?should\\s+(?:be|have been))";
const FRONT = `^\\s*(?:${LEAD}+(?:${MEANT}\\b[\\s,:]*)?|i\\s+meant(?:\\s+to\\s+(?:say|write|type|put))?\\b[\\s,:]*)`, TAIL = "(?:\\s*,?\\s*(?:sorry|please|thanks|instead))*\\s*[.!]*\\s*$";
const reNum = new RegExp(`${FRONT}(?:not\\s+[\\d.,]+\\s*,?\\s*(?:but\\s+)?)?${NUM}(?:\\s*,?\\s*not\\s+\\$?[\\d.,]*\\d)?${TAIL}`, "i"), reTime = new RegExp(`${FRONT}(?:${TIME})${TAIL}`, "i"), CUR = { dop: "DOP", peso: "DOP", pesos: "DOP", usd: "USD", dollar: "USD", dollars: "USD", bucks: "USD", eur: "EUR", euro: "EUR", euros: "EUR" };
const reUnit = new RegExp(`${FRONT}(?:in\\s+)?(kgs?|kilos?|lbs?|pounds?|libras?|km|kms|kil[oó]metros?|kilomet(?:er|re)s?|miles?|millas?|mi|cm|cent[ií]metros?|inch(?:es)?|pulgadas?|minutes?|minutos?|min|hours?|horas?)${TAIL}`, "i");
const withUnits = (f, more) => Object.fromEntries(Object.entries(f.data).map(([k, v]) => [k, more[k] ?? (f.units?.[k] ? `${v} ${f.units[k]}` : String(v))]));   // the values of a record as text, each number with its unit
const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"], unitOf = (u) => String(u ?? "").toLowerCase().replace(/^(?:hours?|hrs?)$/, "h").replace(/^kilos?$/, "kg").replace(/^(?:lbs?|pounds?)$/, "lb").replace(/^min.*$/, "min");
// "sorry, 860" or "sorry, 860 dollars" before he answered which currency
export function amountIn(text) { const m = reNum.exec(String(text).replace(/[’]/g, "'")); if (!m) return null; const cur = CUR[String(m[2] ?? "").toLowerCase()] ?? (/us\$/i.test(m[0]) ? "USD" : /rd\$/i.test(m[0]) ? "DOP" : null), v = Number(m[1].replace(/,/g, "")); return v > 0 && (!m[2] || cur) ? { amount: v, currency: cur } : null; }
const reCur = new RegExp(`(?:${FRONT}|^\\s*(?:(?:those|these|they|that|this|it)(?:'s|\\s+(?:is|are|was|were))\\s+|(?=in\\s)|(?=(?:us\\s+)?(?:dollars|d[oó]lares|bucks|usd|dop|pesos|euros|eur)[\\s.!]*$)))(?:all\\s+)?(?:in\\s+)?((?:us\\s+)?dollars?|d[oó]lares|bucks|usd|dop|pesos?|euros?|eur)${TAIL}`, "i");
export async function correction(ctx) {   // a number, a time, a unit or a currency; then another day or another name (handover 70)
  const { bus, recent, now, text, send, lastAnswer } = ctx, fix = await numberFix(ctx); if (fix) return fix; const last = recent[0]; if (!last || now - last.ts > 600000) return null;
  const evs = last.ids.map((i) => bus.store.get(i)).filter((e) => e && e.type !== "record.takenback"); if (evs.length !== 1 || bus.store.gone().has(evs[0].id)) return null; const e = evs[0], f = e.fields;
  if (e.type === "calendar.requested" && ["written", "moved"].includes(e.status)) {
    const w = whenIn(text, f.start, now); if (w && !(f.all_day && w.timed)) {
      if (w.start === f.start) return { reply: `${f.title} is already at ${f.start}. Nothing was changed.` }; const ms = (x) => Date.parse(x.replace(" ", "T") + ":00Z"), end = new Date(ms(w.start) + ms(f.end) - ms(f.start)).toISOString().slice(0, 16).replace("T", " "), show = (x) => (f.all_day ? x.slice(0, 10) : x);
      const r = await send({ type: "calendar.requested", title: f.title, domain: f.domain, start: show(w.start), end, ...(f.all_day ? { all_day: true } : {}), moves: e.id, ...(f.private ? { private: true } : {}), ...(f.block ? { block: f.block, ceo_words: f.ceo_words } : {}) }, { confirmed: true }); return r && { says: [r.saved ? { ...r, changed: true, text: `Changed: ${f.title}, ${show(f.start)} to ${show(w.start)}` } : r] };
    }
  }
  return changedName({ bus, e, last, text, send, asked: /\?/.test(lastAnswer ?? "") });
}
async function numberFix({ bus, root, text, recent, now, send, messageId }) {
  const last = recent[0]; if (!last || now - last.ts > 600000) return null; const evs = last.ids.map((i) => bus.store.get(i)).filter((e) => e && e.type !== "record.takenback"); if (evs.length !== 1) return null; let e = evs[0]; const s = String(text).replace(/[’]/g, "'"), t = reTime.exec(s), m = t ? null : reNum.exec(s);
  const uo = !t && !m ? reUnit.exec(s) : null; if (uo && e.type === "record.logged" && e.fields.data && e.fields.units) {   // "no, pounds": the same number with the unit he names
    const u = unitWord(uo[1]), hit = Object.entries(e.fields.units).filter(([, x]) => u && dimOf(x) === dimOf(u)); if (hit.length !== 1) return null; const [n, was] = hit[0], d = e.fields.data; if (was === u) return { reply: `It is already ${d[n]} ${u}. Nothing was changed.` };
    const r = await send({ type: e.type, owner: e.fields.owner, topic: e.fields.topic, item: e.item, values: withUnits(e.fields, { [n]: `${d[n]} ${u}` }) }, { confirmed: true, ceoMessage: `${d[n]} ${u}`, ceoWords: [`${d[n]} ${u}`] }); if (!r?.saved) return r ? { says: [r] } : null; await send({ type: "record.takenback", follows: e.id }, { confirmed: true }); return { says: [{ ...r, changed: true, text: `Changed: ${n}, ${d[n]} ${was} to ${d[n]} ${u}` }] };
  }
  const co = !t && !m ? reCur.exec(s) : null; if (co && ["purchase.recorded", "budget.set"].includes(e.type) && e.status !== "refunded") {   // "no, dollars": the same amount in the currency he names
    const cur = currencyWord(co[1]), f = e.fields, ref = e.status === "corrected" ? bus.store.get(e.follows) : e, item = ref?.item; if (!cur || !ref) return null; if (cur === f.currency) return { reply: `${item} is already ${f.amount} ${cur}. Nothing was changed.` }; const line = `Changed: ${item}, ${f.amount} ${f.currency} to ${f.amount} ${cur}`, ok = (r, l) => (r ? { says: [r.saved ? { ...r, changed: true, text: l } : r] } : null);
    if (e.type === "budget.set") return ok(await send({ type: "budget.set", item, amount: f.amount, currency: cur, period: f.period, reason: "corrected" }, { confirmed: true }), line.replace("Changed: ", "Changed: budget "));
    if (e.status !== "planned") return ok(await send({ type: "purchase.recorded", item, status: "corrected", amount: f.amount, currency: cur, follows: ref.id }, { confirmed: true }), line);
    const r = await send({ type: "purchase.recorded", item, status: "planned", amount: f.amount, currency: cur, owner: f.owner }, { confirmed: true }); if (r?.saved) await send({ type: "record.takenback", follows: e.id }, { confirmed: true }); return ok(r, line);
  }
  if (!t && !m) return null;
  const changed = (r, line) => (r?.saved ? { ...r, changed: true, text: line } : r);
  if (e.type === "calendar.requested") {
    if (!t || !["written", "moved"].includes(e.status) || e.fields.all_day) return null; const f = e.fields, h = t[1] !== undefined ? (Number(t[1]) % 12) + (t[3].toLowerCase() === "p" ? 12 : 0) : Number(t[4]), mi = Number(t[2] ?? t[5] ?? 0); if (h > 23 || mi > 59) return null;
    const start = `${f.start.slice(0, 10)} ${String(h).padStart(2, "0")}:${String(mi).padStart(2, "0")}`, ms = (x) => Date.parse(x.replace(" ", "T") + ":00Z"); if (ms(start) < now - 4 * 3600000) return null; if (start === f.start) return { reply: `${f.title} is already at ${f.start}. Nothing was changed.` };
    const end = new Date(ms(start) + ms(f.end) - ms(f.start)).toISOString().slice(0, 16).replace("T", " "), r = await send({ type: "calendar.requested", title: f.title, domain: f.domain, start, end, moves: e.id, ...(f.private ? { private: true } : {}), ...(f.block ? { block: f.block, ceo_words: f.ceo_words } : {}) }, { confirmed: true }); return r && { says: [changed(r, `Changed: ${f.title}, ${f.start} to ${start}`)] };
  }
  if (!m) return null; const v = Number(m[1].replace(/,/g, "")), unit = m[2], cur = CUR[String(unit ?? "").toLowerCase()] ?? (/us\$/i.test(m[0]) ? "USD" : /rd\$/i.test(m[0]) ? "DOP" : null); if (!(v >= 0)) return null;
  if (e.type === "purchase.recorded" || e.type === "budget.set") {
    if ((unit && !cur) || !(v > 0) || e.status === "refunded") return null; let old = e.fields.amount, ref = null, item = e.item; const was = e.fields.currency, to = cur ?? was, both = (a) => (was === to ? a : `${a} ${was}`);
    if (e.status === "corrected") { ref = bus.store.get(e.follows); if (!ref) return null; item = ref.item; } else if (e.status === "paid") ref = e; if (old === v && was === to) return { reply: `${item} is already ${v} ${to}. Nothing was changed.` }; const line = `Changed: ${item}, ${both(old)} to ${v} ${to}`;
    if (e.type === "budget.set") return { says: [changed(await send({ type: "budget.set", item, amount: v, currency: to, period: e.fields.period, reason: "corrected" }, { confirmed: true }), line.replace("Changed: ", "Changed: budget "))] };
    if (ref) return { says: [changed(await send({ type: "purchase.recorded", item, status: "corrected", amount: v, currency: to, follows: ref.id }, { confirmed: true }), line)] };
    const r = await send({ type: "purchase.recorded", item, status: "planned", amount: v, currency: to, owner: e.fields.owner }, { confirmed: true }); if (r?.saved) await send({ type: "record.takenback", follows: e.id }, { confirmed: true }); return { says: [changed(r, line)] };
  }
  if (e.type !== "record.logged" || cur) return null;
  const f = e.fields, data = f.data ?? null, newUnit = (n) => (unit && unitWord(unit)) || f.units?.[n]; let old, params, name, after = "";
  if (data) {   // exactly one number among everything he gave
    const hit = Object.entries(data).filter(([, x]) => /\d/.test(String(x))); if (!m && hit.length > 1) return null; if (hit.length !== 1 || !/^\s*-?[\d.,]+\s*$/.test(String(hit[0][1]))) return null; [name, old] = [hit[0][0], Number(String(hit[0][1]).replace(/,/g, ""))]; params = { type: e.type, owner: f.owner, topic: f.topic, item: e.item, values: withUnits(f, { [name]: `${v}${newUnit(name) ? " " + newUnit(name) : ""}` }) }; if (unit && f.units?.[name] && dimOf(unitWord(unit) ?? "") !== dimOf(f.units[name])) return null; after = newUnit(name) ?? ""; if (f.note && !/\d/.test(f.note)) params.note = f.note;
  } else {
    const all = `${e.item} ${f.note ?? ""}`, digits = [...new Set(all.match(/\d+(?:\.\d+)?/g) ?? [])], words = [...new Set((all.toLowerCase().match(/[a-z]+/g) ?? []).filter((w) => WORDS.includes(w)))]; if (digits.length + words.length !== 1 || f.values || f.columns) return null; const word = digits[0] ?? words[0]; old = digits.length ? Number(word) : WORDS.indexOf(word);
    const put = (x) => String(x ?? "").replace(new RegExp(`(?<![\\w.])${word.replace(".", "\\.")}(?![\\d]|\\.\\d)`, "gi"), String(v)); after = new RegExp(`(?<![\\w.])${word.replace(".", "\\.")}\\s*([a-z%]+)`, "i").exec(all)?.[1] ?? ""; if (unit && after && unitOf(unit) !== unitOf(after)) return null; if (!/^(?:hours?|hrs?|h|kg|kilos?|lbs?|pounds?|km|cm|min(?:ute)?s?|%)$/i.test(after)) after = ""; name = put(e.item); params = { type: e.type, owner: f.owner, ...(f.topic ? { topic: f.topic } : {}), item: put(e.item), note: put(f.note) };
  }
  if (old === v) return { reply: `It is already ${v}. Nothing was changed.` }; const r = await send(params, { confirmed: true }); if (!r?.saved) return r ? { says: [r] } : null;
  await send({ type: "record.takenback", follows: e.id }, { confirmed: true }); return { says: [changed(r, `Changed: ${name}, ${old} to ${v}${after ? " " + after : unit ? " " + unit : ""}`)] };   // the new record first, then the old one is taken back: a stop in between loses nothing
}

// ---- "was that saved?", "will that channel know?" (part 1): code looks it up, the model only words it
const ASKS = /\bdid(?:n'?t)? you (?:already )?(?:save|record|note|write|log|get|store|keep)\b|\b(?:was|is|are|were|has|have) (?:it|that|this|they|the [\w ]{2,30}?|my [\w ]{2,30}?) (?:been )?(?:saved|recorded|noted|stored|logged|there|known|written)\b|\b(?:will|does|do|can|would) (?:that|the|this|your|other|another|he|she|they|all|my|every|it)\b[^?.]{0,40}\b(?:know|have|see|remember|info|get)\b|\bdo you (?:still |already )?(?:remember|have|know)\b|\bshould i (?:post|send|write|tell|repeat|say|put)\b|\bdo i (?:have|need) to (?:post|send|write|tell|repeat|say)\b|\b(?:other|another|wrong|right|that|which|each|every) (?:channel|chief|chat)s?\b|\bmeant to send\b|\b(?:cho|clo|cfo|cos|coo)\b[^?.]{0,40}\b(?:know|have|see|info)\b/i;
export function savedNote({ bus, root, text, recent, now }) {
  if (!ASKS.test(String(text).replace(/[’]/g, "'"))) return null; const say = (ids) => { const l = ids.map((i) => bus.store.get(i)).filter(Boolean).map((e) => showing(e, bus, root) + (bus.store.gone().has(e.id) ? " (taken back since)" : "")); return l.length ? "saved: " + l.join("; ") : "nothing was saved from it"; };
  const mine = recent.slice(0, 4).reverse().filter((x) => x.text).map((x) => `"${x.text.slice(0, 200)}" -> ${say(x.ids)}`), things = bus.take.things(), m = match(text.replace(/\b(?:channels?|chiefs?|chats?|cho|clo|cfo|cos|coo|info|information|know|known|remember|meant|send|post|tell|told|accept|answer|did|store|stored|here|there|also|other|another|which|still|already|have|has|hey|if|so|will|should|see|write|right|get)\b/gi, " "), things, new Date(now - 4 * 3600000).toISOString().slice(0, 10)), found = m.words.length ? m.best.slice(-5).map((x) => x.text) : [];
  return `The program looked it up. His last messages in this conversation, the newest last: ${mine.join(" | ") || "none"}. ${found.length ? `Records, known in every channel, with words of this question: ${found.join("; ")}.` : "No other record has words of this question."} Answer from this and guess nothing. When something he wants kept was not saved, say so and offer to save it now, and where (for example the reading list).`;
}

// without the rules (handover 75): the model gets the last saves with their event IDs under every message, and says itself what he means
export function lastSaves({ bus, root, recent }) {
  const one = (i) => { const e = bus.store.get(i); return e ? `[${i}] ${showing(e, bus, root)}${e.type === "record.takenback" ? " (" + e.status + ")" : bus.store.gone().has(i) ? " (taken back since)" : ""}` : null; }, l = recent.slice(0, 4).reverse().filter((x) => x.text).map((x) => `"${x.text.slice(0, 200)}" -> ${x.ids.map(one).filter(Boolean).join("; ") || "nothing was saved"}`), pets = bus.names().pets;
  return [l.length ? `The program: his last messages here, the newest last, and what was saved from each: ${l.join(" | ")}.` : "", pets.length ? `His pets: ${pets.join(", ")}.` : ""].filter(Boolean).join(" ") || null;
}
export const lastIds = (bus, recent, now) => { const last = recent[0]; if (!last || now - last.ts > 600000) return new Set(); return new Set(last.ids.flatMap((i) => { const e = bus.store.get(i); return e ? [i, e.follows].filter(Boolean) : []; })); };   // what his message before this one saved or changed: a correction of it is done at once (the CEO, 2026-12-30)

// ---- a sentence that only lists kinds of things tells no fact (part 4)
const KIND = "(?:night|sleep|workout|training|weight|pain|purchase|budget|correction|show|movie|series|book|pet|car|plant|appointment|meeting|event|delete|refund|question|trip|recipe|meal|habit|goal|symptom|note|record|expense|payment)s?", PIECE = new RegExp(`^(?:and |or |maybe )?(?:(?:a|an|the|your|my|some|any)\\s+(?:bad |good |short |new )?${KIND}|something (?:for|about|with|on) (?:a|the|your|my) ${KIND})$`, "i");
export function onlyKinds(text) { const q = String(text ?? "").replace(/"[^"]*"|\u201c[^\u201d]*\u201d/g, " ; ").replace(/[.!]+\s*$/, ""), l = q.split(/[,;\n]|\band\b|\bor\b/i).map((x) => x.trim()).filter(Boolean).map((x) => (new RegExp(`^${KIND}$`, "i").test(x) ? "a " + x : /^(?:the|a|your|my) /i.test(x) || /^something /i.test(x) ? x : x)); return l.length >= 2 && /\b(?:a|an|the|your|some|something)\b/i.test(q) && l.every((x) => PIECE.test(x)); }
export const KINDS_ANSWER = "That names kinds of things, not something that happened, so I saved nothing. Which one do you want to tell me, and what happened?";
