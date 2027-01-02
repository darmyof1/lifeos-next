// back.mjs : what his last messages saved, for the model (with event IDs), and his answer to a short question of the program. No model.
import { readJournal, currentEntries } from "../bus/src/calendar.js";
import { titleOf } from "../bus/src/ceo.js";
import { whenOf } from "../bus/src/say.js";
import { KEEPS, match, pick } from "../bus/src/takeback.js";

export const requestIds = (store, messageId) => (messageId ? store.db.prepare(`select * from events where request_id = ? and state = 'done' and type in (${KEEPS.map(() => "?").join(",")}) order by seq`).all("msg:" + messageId, ...KEEPS) : []);

const showing = (e, bus, root) => { if (e.type === "calendar.requested") { const r = readJournal(root).filter((x) => x.event === e.id || x.event === e.fields.delete_of).pop(); return r ? `${titleOf(r.name)}, ${whenOf(r)}` : e.item; } return e.type === "record.takenback" ? e.fields.what : bus.take.whatOf(e); };

// The few he was just shown: "the second", "January 5", "the 700 one"
export function options(ids, { bus, root }) {
  const cur = currentEntries(readJournal(root)); return ids.map((id) => { const c = cur.find((e) => e.event === id); if (c) { const text = `${titleOf(c.name)}, ${whenOf(c)}`; return { id, text, date: c.start.slice(0, 10), words: match.words(text) }; } const t = bus.take.describeTarget(id); return t ? { id, text: t.what, date: t.date, words: match.words(t.what) } : null; }).filter(Boolean);
}
export const pickOf = (text, ids, ctx, today) => pick(text, options(ids, ctx), today);

// ---- another amount as his answer to "pesos or US dollars?"
const NUM = "(?:us|rd)?\\$?\\s*(\\d[\\d,]*(?:\\.\\d+)?)(?!\\s*:|\\d)\\s*(dop|usd|eur|euros?|pesos?|dollars?|bucks|hours?|hrs?|h|kgs?|kilos?|lbs?|pounds?|libras?|kms?|mi|miles?|millas?|cm|in|inch(?:es)?|pulgadas?|ft|feet|min(?:ute)?s?|%)?";
const LEAD = "(?:(?:oh|oops|ups|ah|wait|no|nope|sorry|my bad|my mistake|actually|correction|typo|perd[oó]n)\\b[\\s,.:;!-]*)", MEANT = "(?:i\\s+(?:meant|mean)(?:\\s+to\\s+(?:say|write|type|put))?|it(?:'s|\\s+is|\\s+was)|that(?:'s|\\s+is|\\s+was)|make\\s+(?:it|that)|(?:it\\s+)?should\\s+(?:be|have been))";
const FRONT = `^\\s*(?:${LEAD}+(?:${MEANT}\\b[\\s,:]*)?|i\\s+meant(?:\\s+to\\s+(?:say|write|type|put))?\\b[\\s,:]*)`, TAIL = "(?:\\s*,?\\s*(?:sorry|please|thanks|instead))*\\s*[.!]*\\s*$";
const reNum = new RegExp(`${FRONT}(?:not\\s+[\\d.,]+\\s*,?\\s*(?:but\\s+)?)?${NUM}(?:\\s*,?\\s*not\\s+\\$?[\\d.,]*\\d)?${TAIL}`, "i"), CUR = { dop: "DOP", peso: "DOP", pesos: "DOP", usd: "USD", dollar: "USD", dollars: "USD", bucks: "USD", eur: "EUR", euro: "EUR", euros: "EUR" };
// "sorry, 860" or "sorry, 860 dollars" before he answered which currency
export function amountIn(text) { const m = reNum.exec(String(text).replace(/[’]/g, "'")); if (!m) return null; const cur = CUR[String(m[2] ?? "").toLowerCase()] ?? (/us\$/i.test(m[0]) ? "USD" : /rd\$/i.test(m[0]) ? "DOP" : null), v = Number(m[1].replace(/,/g, "")); return v > 0 && (!m[2] || cur) ? { amount: v, currency: cur } : null; }
// The model gets the last saves with their event IDs under every message, and says itself what he means
export function lastSaves({ bus, root, recent }) {
  const one = (i) => { const e = bus.store.get(i); return e ? `[${i}] ${showing(e, bus, root)}${e.type === "record.takenback" ? " (" + e.status + ")" : bus.store.gone().has(i) ? " (taken back since)" : ""}` : null; }, l = recent.slice(0, 4).reverse().filter((x) => x.text).map((x) => `"${x.text.slice(0, 200)}" -> ${x.ids.map(one).filter(Boolean).join("; ") || "nothing was saved"}`), pets = bus.names().pets;
  return [l.length ? `The program: his last messages here, the newest last, and what was saved from each: ${l.join(" | ")}.` : "", pets.length ? `His pets: ${pets.join(", ")}.` : ""].filter(Boolean).join(" ") || null;
}
export const lastIds = (bus, recent, now) => { const last = recent[0]; if (!last || now - last.ts > 600000) return new Set(); return new Set(last.ids.flatMap((i) => { const e = bus.store.get(i); return e ? [i, e.follows].filter(Boolean) : []; })); };   // what his message before this one saved or changed: a correction of it is done at once (the CEO, 2026-12-30)
