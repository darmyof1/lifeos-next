// mind.mjs : a number he wrote must stand in a record, else he is told (handover 70 and 71). No model.

export const nameOf = (e) => (e.fields.data ? String(e.fields.data.title ?? e.fields.data.show ?? Object.values(e.fields.data)[0]) : e.item);
export const CANNOT_REMIND = "I cannot remind you at a time, so it is on your open list.";
// numbers he wrote that stand in no record of this message ("5 stars", "61,200 miles"): the model is told once
export function lostNumbers(message, his, events) {
  const have = new Set(); for (const e of events) { const f = { ...e.fields, _sess: null, columns: null, file: null, follows_old: null, moves: null, delete_of: null }; for (const m of `${e.item} ${e.status} ${JSON.stringify(f)}`.replace(/(?<=\d),(?=\d{3})/g, "").matchAll(/\d+(?:\.\d+)?/g)) have.add(Number(m[0])); if (f.start) for (const t of [f.start, f.end ?? f.start]) { const h = Number(t.slice(11, 13)); have.add(h % 12 || 12); } }
  const digits = new Set([...String(message).replace(/(?<=\d),(?=\d{3})/g, "").matchAll(/\d+(?:\.\d+)?/g)].map((m) => Number(m[0]))); return [...new Set(his)].filter((n) => digits.has(n) && !have.has(n) && ![n * 60, n / 60, n * 1000].some((x) => have.has(x)));
}
// "61,200 miles": what he said with a unit and what stands in no saved line, in his own words (handover 71)
const VALUE = /(?<![\d.,:$])(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)\s*(miles?|mi|km|kms|kilomet\w+|kgs?|kilos?|lbs?|pounds?|hours?|hrs?|minutes?|mins?|liters?|litres?|gallons?|stars?|pages?|steps?|reps?|sets?|cm|inch(?:es)?|%|percent|calories|kcal|bpm)(?![\p{L}])/giu;
export function notSavedYet(message, texts) { const num = (x) => Number(x.replace(/,/g, "")), have = new Set(texts.flatMap((t) => [...t.matchAll(/\d[\d,]*(?:\.\d+)?/g)].map((m) => num(m[0])))); const l = [...String(message ?? "").matchAll(VALUE)].filter((m) => { const v = num(m[1]); return ![v, v * 60, v / 60].some((x) => have.has(x)); }).map((m) => m[0]); return l.length ? `Not saved yet: ${l.join(" and ")}.` : ""; }
export const tellLost = (l) => `(The program, not him: ${l.join(" and ")} from his message stands in no record of this message. If it is worth keeping, publish the record that holds it: the same record again with everything he said (it takes the place of the first), or the other record it belongs to (the miles of a car: vehicle maintenance). If it is there in another form, only answer OK.)`;
