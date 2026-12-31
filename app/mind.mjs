// mind.mjs : what code decides about his own words after a save (handover 70): he changed his mind (another name, another day), "remind me", a choice that nobody saved. No model.
import { daysSaid } from "../bus/src/when.js";
import { currencyWord } from "../bus/src/currency.js";
import { PET, PERSON } from "../bus/src/whose.js";

const norm = (s) => String(s ?? "").toLowerCase().replace(/[’]/g, "'").replace(/[^\p{L}\p{N}']+/gu, " ").trim();
const LEAD = "(?:(?:oh|oops|ups|ah|hmm+|wait|no|nope|sorry|my bad|my mistake|actually|correction|typo|perd[oó]n|on second thought|i changed my mind|changed my mind)\\b[\\s,.:;!-]*)";
const STRONG = new RegExp(`^\\s*${LEAD}*(?:(?:please|can you|could you|can we|let'?s)\\s+)*(?:i\\s+(?:meant|mean)(?:\\s+to\\s+(?:say|write|type|put))?|(?:make|switch)\\s+(?:it|that|this)(?:\\s+to)?|(?:change|correct|move|swap|switch|rename)\\s+(?:it|that|this)\\s+(?:to|for|into)|(?:it|that)\\s+should\\s+(?:be|have been)|(?:it|that)(?:'s|\\s+is|\\s+was))\\b[\\s,:]*(.+)$`, "is"), WEAK = new RegExp(`^\\s*(${LEAD}+)(.+)$`, "is"), FROM = /^\s*(?:please\s+)?(?:change|switch|correct)\s+(.+?)\s+(?:to|for)\s+(.+)$/is;
const TAIL = /(?:\s*,?\s*(?:sorry|please|thanks|thank you|instead|actually|not that(?: one)?))*\s*[.!]*\s*$/i;
const MORE = /\b(?:also|too|as well|and then|and also|another|plus|both|add|forgot|as well as|besides|on top|tambi[eé]n)\b/i;
// words that no name of a thing begins with, and words that say another kind of change
const NO_NAME = /^(?:i|i'm|i'll|i've|we|you|he|she|they|it|it's|that|that's|this|there|what|when|where|who|why|how|is|are|was|were|do|does|did|can|could|would|should|will|not|don't|never|nothing|no|yes|yeah|ok|okay|fine|sure|good|great|nice|cool|bad|just|so|but|and|or|if|because|for|with|at|on|in|to|from|by|like|later|maybe|thanks|thank|problem|worries|way|need|idea|more|less|please|let|stop|leave|keep|forget|cancel|delete|remove|undo|wrong|right now|kidding|sorry|wait|hold|same|earlier|sooner|today|tomorrow|tonight|yesterday|next|last|every|all|any|some(?:thing|one)?|still|already|very|too|really|quick|short\w*|long\w*|private|public|busy|free|daily|weekly|monthly|yearly|paid|planned|done|finished|watched|read|reading|started|a (?:great|good|nice|better|bad|habit|goal|rule|lot|bit|few|while|mistake|joke)|per|un)\b/i;
const NUMBERS = /\b(?:one|two|three|four|five|six|seven|eight|nine|ten|twelve|twenty|thirty|fifty|hundred|thousand)\b/i;
const clean = (s) => String(s).replace(TAIL, "").replace(/^["'\u201c]|["'\u201d]$/g, "").trim();
// what he puts in the place of the last one: { to, from, strong } or null
export function replacementIn(text) {
  const s = String(text).replace(/[’]/g, "'").trim(); if (/\?/.test(s) || /\n/.test(s) || MORE.test(s) || s.length > 140) return null;
  let m = STRONG.exec(s), strong = !!m, to = m?.[1], from = null; if (!m && (m = FROM.exec(s))) { strong = true; from = clean(m[1]); to = m[2]; } if (!m && (m = WEAK.exec(s))) { if (!/[,.:;!-]\s*$/.test(m[1]) && !/^\p{Lu}/u.test(m[2])) return null; to = m[2]; } if (!to) return null;
  const not = /^not\s+(.+?)\s*,?\s+but\s+(.+)$/i.exec(to) ?? /^not\s+([^,]+),\s*(.+)$/i.exec(to), after = !not && /^(.+?),?\s+not\s+(?:the\s+)?(.+)$/i.exec(to); if (not) [from, to] = [clean(not[1]), not[2]]; else if (after) { [to, from] = [after[1], clean(after[2])]; }
  to = clean(to); const words = to.split(/\s+/).length; if (!to || words > (strong ? 9 : 5) || NO_NAME.test(to) || /[;\n|,]/.test(to)) return null; if (!strong && (/\b(?:is|are|was|were|for|went|had|have|has|am|paid|bought|did|will|because)\b/i.test(to) || /\d/.test(to))) return null;
  return { to, from, strong };
}

// ---- another day, or the same time on another day
const TIME = /\b(?:at\s+)?(\d{1,2})(?::(\d\d))?\s*([ap])\.?m\b\.?|\b(?:at\s+)?(\d{1,2}):(\d\d)\b|\bat\s+(\d{1,2})\b(?!\s*(?:st|nd|rd|th))/i, FILLER = /\b(?:same (?:time|hour)|(?:at )?the same (?:time|hour)|on|at|the|this|next|of|please|instead|for|to|and|week|it|then|a las?|sorry|not)\b/gi;
const DAYWORDS = /\b(?:mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?|sun)(?:day)?\b|\b(?:today|tonight|tomorrow|day after tomorrow|lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo|mañana|hoy)\b|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:st|nd|rd|th)?\b|\b\d{1,2}(?:st|nd|rd|th)?\s+(?:of\s+)?(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b|\b\d{1,2}(?:st|nd|rd|th)\b|\b\d{4}-\d\d-\d\d\b/gi;
export function whenIn(text, start, now) {   // the new start, or null when more than a day and a time is said, or the day can be two
  const s = String(text).replace(/[’]/g, "'").trim(); if (MORE.test(s)) return null; let m = STRONG.exec(s), rest = m?.[1]; if (!m && (m = WEAK.exec(s))) rest = m[2]; if (!rest) return null; rest = rest.replace(/[?.!]+\s*$/, "").replace(/,?\s*not\s+.+$/i, "");
  const today = new Date(now - 4 * 3600000).toISOString().slice(0, 10), t = TIME.exec(rest), left = rest.replace(TIME, " ").replace(DAYWORDS, " ").replace(FILLER, " ").replace(/[\s,.!-]+/g, ""); if (left) return null;
  const said = daysSaid(rest, today), ahead = [...said.days].filter((d) => d >= today).sort(); let day = start.slice(0, 10); if (said.named) { if (!ahead.length || (ahead.length > 1 && !(ahead.length === 2 && ahead[0] === today))) return null; day = ahead.length > 1 ? ahead[1] : ahead[0]; } else if (!t) return null;
  let time = start.slice(11); if (t) { let h = Number(t[1] ?? t[4] ?? t[6]), mi = Number(t[2] ?? t[5] ?? 0); if (t[3]) h = (h % 12) + (/p/i.test(t[3]) ? 12 : 0); else if (h < 12 && !/^0/.test(t[4] ?? "")) { const both = [h, h + 12], ok = both.filter((x) => x >= 7 && x <= 21), half = Number(start.slice(11, 13)) >= 12; h = ok.length === 1 ? ok[0] : h + (half ? 12 : 0); } if (h > 23 || mi > 59) return null; time = `${String(h).padStart(2, "0")}:${String(mi).padStart(2, "0")}`; }
  const at = `${day} ${time}`; return at < new Date(now - 4 * 3600000).toISOString().slice(0, 16).replace("T", " ") ? null : { start: at, timed: !!t };
}

// ---- the new name in the place of the old one
const PART = "(?:knee|back|head|shoulder|neck|hip|ankle|foot|wrist|elbow|hand|arm|leg|chest|stomach|tooth|throat|ear|eye|hamstring|calf|heel)", SIDE = new RegExp(`^(?:the\\s+|my\\s+)?(left|right)(?:\\s+(?:one|side))?$`, "i"), BODY = new RegExp(`^(?:the\\s+|my\\s+)?((?:left|right|upper|lower)\\s+)?(${PART})$`, "i");
const NOUN = /^(?:the\s+)?(?:book|novel|show|series|movie|film)\s+(?!of\b)/i, LITTLE = /^(?:a|an|my|some|the)\s+/i, swap = (s, a, b) => String(s ?? "").replace(new RegExp(`(?<![\\p{L}\\p{N}])${a.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "giu"), b);
export async function changedName({ bus, e, last, text, send, asked }) {
  const r = replacementIn(text); if (!r || (!r.strong && asked)) return null; const f = e.fields, again = (name) => ({ reply: `It is already ${name}. Nothing was changed.` }), line = (s, t) => ({ says: [s?.saved ? { ...s, changed: true, text: t } : s].filter(Boolean) });
  const swapped = async (params, t, words = last.text) => { const s = await send(params, { confirmed: true, ceoMessage: words, ceoWords: [words] }); if (s?.saved) await send({ type: "record.takenback", follows: e.id }, { confirmed: true }); return s ? line(s, t) : null; };   // the new one first, then the old one is taken back: a stop in between loses nothing
  if (currencyWord(r.to)) return null; const fits = (name) => !r.from || norm(name).includes(norm(r.from)) || norm(r.from).includes(norm(name)); let to = r.to.replace(NOUN, "");
  if (e.type === "purchase.recorded" && ["paid", "planned"].includes(e.status)) {
    const b = e.status === "paid" && bus.currentBudgets().find((x) => bus.budgetKey(x.item) === bus.budgetKey(to.replace(LITTLE, ""))); if (b) { const was = f.budget && f.budget !== "none" ? f.budget : "none"; if (norm(was) === norm(b.item)) return again(`in the budget ${b.item}`); const s = await send({ type: "purchase.recorded", item: e.item, status: "corrected", amount: f.amount, currency: f.currency, follows: e.id, budget: b.item }, { confirmed: true }); return s ? line(s, `Changed: ${e.item}, budget ${was} to ${b.item}`) : null; }
    to = to.replace(LITTLE, ""); if (/\d/.test(to) || NUMBERS.test(to) || !fits(e.item)) return null; if (norm(to) === norm(e.item)) return again(e.item);
    return swapped({ type: e.type, item: to, status: e.status, amount: f.amount, currency: f.currency, owner: f.owner, ...(f.topic ? { topic: f.topic } : {}), ...(f.note ? { note: f.note } : {}), new: true }, `Changed: ${e.item} to ${to}, ${f.amount} ${f.currency}`);
  }
  if (e.type === "budget.set") { to = to.replace(LITTLE, "").replace(/\s*budget$/i, ""); if (/\d/.test(to) || /\b(?:week|month|year)\b/i.test(to) || !fits(e.item)) return null; if (norm(to) === norm(e.item)) return again(e.item); return swapped({ type: e.type, item: to, amount: f.amount, currency: f.currency, period: f.period, reason: "corrected" }, `Changed: budget ${e.item} to ${to}, ${f.amount} ${f.currency}`); }
  if (e.type === "calendar.requested") {
    to = to.replace(LITTLE, ""); if (!["written", "moved"].includes(e.status) || /\d/.test(to) || NUMBERS.test(to) || to.replace(DAYWORDS, "") !== to || /\b(?:hours?|minutes?|morning|afternoon|evening|noon|all day)\b/i.test(to) || !fits(f.title)) return null; if (norm(to) === norm(f.title)) return again(f.title);
    const s = await send({ type: e.type, title: to, domain: f.domain, start: f.all_day ? f.all_day.first_day : f.start, end: f.all_day ? f.all_day.last_day : f.end, ...(f.all_day ? { all_day: true } : {}), moves: e.id, ...(f.private ? { private: true } : {}), ...(f.block ? { block: f.block, ceo_words: f.ceo_words } : {}) }, { confirmed: true }); return s ? line(s, `Changed: ${f.title} to ${to}, ${f.all_day ? f.all_day.first_day : f.start}`) : null;
  }
  if (e.type !== "record.logged") return null; const base = { type: e.type, owner: f.owner, ...(f.topic ? { topic: f.topic } : {}) };
  if (f.owner === "cos") { if (!fits(e.item)) return null; return swapped({ ...base, item: to }, `Changed: ${e.item} to ${to}`); }
  if (f.data) {
    const def = bus.read("coo", { view: "topics", agent: f.owner }).topics.find((t) => t.topic === f.topic)?.fields ?? [], choice = def.find((x) => x.type === "choice" && x.choices?.some((c) => norm(c) === norm(to))), given = Object.fromEntries(Object.entries(f.data).map(([k, v]) => [k, f.units?.[k] ? `${v} ${f.units[k]}` : String(v)]));
    const pet = def.find((x) => /^(?:dog|pet)$/i.test(x.name)), tail = (x) => norm(x).split(" ").at(-1), twin = !choice && def.find((x) => x.type === "text" && x !== pet && f.data[x.name] !== undefined && / /.test(norm(f.data[x.name])) && / /.test(norm(to)) && tail(f.data[x.name]) === tail(to)), field = choice ?? twin ?? (pet && bus.names().pets.some((p) => norm(p) === norm(to)) ? pet : def.find((x) => x.required && x.type === "text" && f.data[x.name] !== undefined)); if (!field || (field === pet ? false : NUMBERS.test(to) && !r.strong)) return null; const old = String(f.data[field.name] ?? ""); if (!old || !fits(old)) return null; if (norm(old) === norm(to)) return again(old);
    if (twin) to = to.replace(LITTLE, "");
    const kind = !choice && !twin && def.find((x) => x.type === "text" && x !== pet && norm(f.data[x.name]) === tail(to) && / /.test(norm(to.replace(LITTLE, "")))), detail = kind && def.find((x) => x.type === "text" && x !== pet && x !== kind && f.data[x.name] !== undefined);   // "vaccine", "rabies": "the flu vaccine" changes only the detail
    if (detail) { const was = String(f.data[detail.name]), now = to.replace(LITTLE, "").replace(/\s+\S+$/, ""); return swapped({ ...base, item: swap(e.item, was, now), values: { ...given, [detail.name]: now } }, `Changed: ${was} to ${now}`); }
    if (!choice && !twin && field !== pet && !/^(?:title|show|movie|name|exercise|plant|item|what|thing|trip|place)\b/i.test(field.name)) return null; const by = /^(.+?)\s+by\s+(\p{Lu}.+)$/u.exec(to), author = def.find((x) => /^author$/i.test(x.name)); let name = choice ? choice.choices.find((c) => norm(c) === norm(to)) : author && by ? by[1] : /^exercise$|^item$|^plant$/i.test(field.name) ? to.replace(LITTLE, "") : to; const values = { ...given, [field.name]: name }; if (author && !choice) { delete values[author.name]; if (by) values[author.name] = by[2]; }   // the author belongs to the old book
    return swapped({ ...base, item: swap(e.item, old, name), values }, choice ? `Changed: ${Object.values(f.data)[0]}, ${old} to ${name}` : `Changed: ${old} to ${name}`, choice ? text : last.text);
  }
  const side = SIDE.exec(to), body = BODY.exec(to), all = `${e.item} ${f.note ?? ""}`; let put = null;   // "left knee pain": the side, or the part
  if (side) { const other = side[1].toLowerCase() === "left" ? "right" : "left"; if (!new RegExp(`\\b${other}\\b`, "i").test(all)) return null; put = (s) => swap(s, other, side[1].toLowerCase()); }
  else if (body) { const old = new RegExp(`\\b(?:(?:left|right|upper|lower)\\s+)?${PART}\\b`, "i").exec(all)?.[0]; if (!old) return null; put = (s) => swap(s, old, `${body[1] ?? ""}${body[2]}`.toLowerCase()); }
  else { if (/^sleep$|pain|ache|, (?:weight|sleep)$/i.test(e.item) || /\d/.test(to) || e.item.split(/\s+/).length > 4 || !fits(e.item) || !norm(last.text).includes(norm(e.item))) return null; to = to.replace(LITTLE, ""); put = (s) => swap(s, e.item, to); }
  const item = put(e.item); if (norm(item) === norm(e.item)) return null; return swapped({ ...base, item, note: put(f.note) || item }, `Changed: ${e.item} to ${item}`);
}
// He worded it in another way, and the model saved the new one: the old one of his last message no longer counts.
const INSTEAD = (old) => new RegExp(`\\binstead\\b(?!\\s+of\\s+(?!it\\b|that\\b|this\\b${old ? "|(?:the\\s+)?" + old.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") : ""}))|\\bi (?:meant|mean)\\b|\\b(?:make|change|switch|swap) (?:it|that|this)\\b|\\bchanged my mind\\b|\\bgo(?:ing)? with\\b.*\\b(?:rather|after all)\\b|\\b(?:no|actually|wait),? i(?:'ll| will) go with\\b`, "i");
export const nameOf = (e) => (e.fields.data ? String(e.fields.data.title ?? e.fields.data.show ?? Object.values(e.fields.data)[0]) : e.item);
export function takesPlaceOf({ bus, recent, ids, text, now }) {   // the event that must go, or null
  const last = recent[0], evs = (l) => l.map((i) => bus.store.get(i)).filter((e) => e && e.type !== "record.takenback"); if (!last || now - last.ts > 600000) return null; const [a, ...x] = evs(last.ids), [b, ...y] = evs(ids); if (!a || !b || x.length || y.length) return null; const t = String(text).replace(/[’]/g, "'");
  if (a.type !== b.type || !["record.logged", "purchase.recorded", "budget.set"].includes(a.type) || a.fields.owner !== b.fields.owner || norm(a.fields.topic) !== norm(b.fields.topic) || a.status !== b.status || bus.store.gone().has(a.id) || norm(nameOf(a)) === norm(nameOf(b)) || MORE.test(t) || !INSTEAD(nameOf(a)).test(t)) return null; if (a.type === "budget.set" && a.item === b.item) return null; return { old: a, now: b };
}

// ---- "who is Luna?" and his answer
export const whoIs = (text) => { const t = String(text).trim(); if (/\?|\b(?:never mind|forget|nobody|no one|don't)\b/i.test(t) || t.split(/\s+/).length > 7) return null; return PET.test(t) ? "pet" : PERSON.test(t) ? "other" : /^(?:it'?s\s+)?(?:me|mine|myself)\b/i.test(t) ? "me" : null; };

// ---- "remind me to call the bank": it cannot; the thing goes on the open list
export const CANNOT_REMIND = "I cannot remind you at a time, so it is on your open list.";
const REMIND = /^\s*(?:(?:hey|ok|okay|please|and|also)[\s,]+)*(?:(?:can|could|would|will)\s+you\s+)?(?:please\s+)?(?:remind me|don'?t let me forget|help me remember|recu[eé]rdame)\s+(?:(?:to|that i (?:have|need) to|about|de)\s+)?(.+?)(?:\s*,?\s*please)?\s*[.!?]*\s*$/i;
export const asksReminder = (t) => /\b(?:remind me|don'?t let me forget|recu[eé]rdame)\b(?!\s+(?:who|what|when|where|why|how|which|if|whether|the|quien|qu[eé])\b)/i.test(String(t).replace(/[’]/g, "'"));
export function reminder(text) {   // the thing, or null when a day, a time or something else stands in it: the model takes it then
  const s = String(text).replace(/[’]/g, "'"), m = REMIND.exec(s); if (!m || !asksReminder(s) || /\n|[.;?!]\s+\S/.test(s)) return null; const what = m[1].trim();
  if (what.length < 3 || what.length > 100 || /^(?:who|what|when|where|why|how|which|if|whether|the)\b/i.test(what) || what.replace(DAYWORDS, "") !== what || /\d|\b(?:morning|afternoon|evening|noon|night|week|month|year|hour|minutes?|later|every|daily)\b/i.test(what)) return null; return what.replace(/^to\s+/i, "");
}

// ---- a choice is a fact (part 4)
export const NOT_SAVED = "Not saved. Say 'save it' and I will.";
const SURE = /\bi(?:'ll| will| am going to|'m going to|'m gonna| gonna|(?:'ve| have)? (?:decided|picked|chosen)| choose| chose| pick)\b|\bgoing with\b|\blet'?s (?:go with|watch|read)\b|\b(?:my )?next (?:book|show|movie|series|trip) (?:is|will be)\b|\bvoy a\b/i, THINKS = /\b(?:th\w{0,4}king (?:of|on|about)|considering|tempted to|(?:want|like|planning|plan) to|might|leaning|maybe i(?: should|'ll)|(?:should|could) (?:try|start))\b/i;
const THING = /\b(?:read|reading|watch|watching|pick|picking|choose|buy|buying|order|visit|visiting|travel to|fly to|trip to|vacation (?:in|to)|book|novel|movie|film|show|series|next is|will be|go(?:ing)? with|leer|ver|comprar)\b\s+((?:(?:the|a|an|some|new)\s+)?(?:(?:book|novel|movie|film|show|series)\s+)?.+?)(?=\s*(?:[,.;!?\n]|$)|\s+(?:next|tonight|tomorrow|soon|remind|now|today|this|after|because|then|so)\b)/i;
const NO_THING = /^(?:it|that|this|them|more|less|something|anything|nothing|a bit|my|your|the news|you|if|how|what|to|in|on|at|over|out|for|up)\b|^\S{1,2}$|\b(?:sleep|bed|break|rest|nap)\b/i;
export function choiceIn(text) {   // { thing, sure } or null
  const s = String(text).replace(/[’]/g, "'"), sure = SURE.test(s); if (!sure && !THINKS.test(s)) return null; const at = (sure ? SURE : THINKS).exec(s).index; let thing = THING.exec(s.slice(at))?.[1]?.trim(); if (!thing) return null; thing = thing.replace(NOUN, "").replace(/^(?:a|an|some|new)\s+/i, "").trim(); return NO_THING.test(thing) || /\bdon'?t|won'?t|not going\b/i.test(s) ? null : { thing: thing.slice(0, 80), sure };
}
export const inAList = (bus, thing) => { const r = bus.read("coo", { view: "search", q: thing.replace(/["']/g, "") }); return !!r.count && !/no line holds all/.test(r.note ?? ""); };
// numbers he wrote that stand in no record of this message ("5 stars", "61,200 miles"): the model is told once
export function lostNumbers(message, his, events) {
  const have = new Set(); for (const e of events) { const f = { ...e.fields, _sess: null, columns: null, file: null, follows_old: null, moves: null, delete_of: null }; for (const m of `${e.item} ${e.status} ${JSON.stringify(f)}`.replace(/(?<=\d),(?=\d{3})/g, "").matchAll(/\d+(?:\.\d+)?/g)) have.add(Number(m[0])); if (f.start) for (const t of [f.start, f.end ?? f.start]) { const h = Number(t.slice(11, 13)); have.add(h % 12 || 12); } }
  const digits = new Set([...String(message).replace(/(?<=\d),(?=\d{3})/g, "").matchAll(/\d+(?:\.\d+)?/g)].map((m) => Number(m[0]))); return [...new Set(his)].filter((n) => digits.has(n) && !have.has(n) && ![n * 60, n / 60, n * 1000].some((x) => have.has(x)));
}
// "61,200 miles": what he said with a unit and what stands in no saved line, in his own words (handover 71)
const VALUE = /(?<![\d.,:$])(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)\s*(miles?|mi|km|kms|kilomet\w+|kgs?|kilos?|lbs?|pounds?|hours?|hrs?|minutes?|mins?|liters?|litres?|gallons?|stars?|pages?|steps?|reps?|sets?|cm|inch(?:es)?|%|percent|calories|kcal|bpm)(?![\p{L}])/giu;
export function notSavedYet(message, texts) { const num = (x) => Number(x.replace(/,/g, "")), have = new Set(texts.flatMap((t) => [...t.matchAll(/\d[\d,]*(?:\.\d+)?/g)].map((m) => num(m[0])))); const l = [...String(message ?? "").matchAll(VALUE)].filter((m) => { const v = num(m[1]); return ![v, v * 60, v / 60].some((x) => have.has(x)); }).map((m) => m[0]); return l.length ? `Not saved yet: ${l.join(" and ")}.` : ""; }
export const tellLost = (l) => `(The program, not him: ${l.join(" and ")} from his message stands in no record of this message. If it is worth keeping, publish the record that holds it: the same record again with everything he said (it takes the place of the first), or the other record it belongs to (the miles of a car: vehicle maintenance). If it is there in another form, only answer OK.)`;
export const mentions = (own, thing) => { const w = norm(thing).split(" ").filter((x) => x.length > 3), have = norm(own); return !w.length ? have.includes(norm(thing)) : w.some((x) => have.includes(x)); };
export const TELL_CHOICE = "(The program, not him: he states a choice or a plan for one of his lists and you published nothing. Save it now: a book \"to read\" in the reading list, a show \"planned\" in tv shows, a trip in vacation planning, a thing to buy as a planned purchase, or without a price as an open item (owner cos). Then answer. If it is no choice, only give your answer again.)";
export const tellDay = (d, name) => `(The program: A time without a day is ${name} ${d}: today when it is still to come, else tomorrow. Do not ask him for the day.)`;
export const SAVE_IT = /^\s*(?:(?:yes|yeah|yep|ok|okay|sure|please)[\s,.!]*)*(?:(?:save|add|keep|note|record|put) (?:it|that|this|them)(?:\s+(?:down|please|then|to \w+(?: \w+){0,3}|on \w+(?: \w+){0,3}))*)?\s*[.!]*\s*$/i;
export function saveItNote({ text, recent, lastAnswer }) { const last = recent[0]; return last?.text && !last.ids.length && String(lastAnswer ?? "").includes(NOT_SAVED) && text.trim() && SAVE_IT.test(text) ? `The program: he means his message before this one: "${last.text.slice(0, 300).replace(/"/g, "'")}". Save now what he chose or plans there, in the right list.` : null; }
