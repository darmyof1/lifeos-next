// Units (handover 66, part A). Code finds the unit next to a number in HIS words; the model can not choose or change one. A number is kept as he said it;
// only for comparisons, averages and the week everything is converted to one unit: his unit for that topic.
import { squash } from "./topicdef.js";
export const DIMS = { mass: { kg: 1, lb: 0.45359237 }, length: { cm: 1, in: 2.54, ft: 30.48, m: 100 }, distance: { km: 1, mi: 1.609344, yd: 0.0009144, m: 0.001 }, time: { min: 1, h: 60 } };
export const PLAIN = { kg: "kg", lb: "pounds", cm: "cm", in: "inches", ft: "feet", km: "km", mi: "miles", yd: "yards", m: "meters", min: "minutes", h: "hours" };
export const KINDS = { "body weight": ["lb", "kg"], "gym weight": ["lb", "kg"], distance: ["km", "mi"], "body length": ["in", "cm"] };   // what he has a standard for, and the units he can choose
const WORD = { kg: "kgs?|kilos?|kilogram(?:me)?s?|kilogramos?", lb: "lbs?|pounds?|libras?", cm: "cms?|centimet(?:er|re)s?|cent[ií]metros?", in: "inch(?:es)?|pulgadas?|\"|”|''|in(?=\\s*(?:$|[.,;)!?]|today|now|and\\b|y\\b))", ft: "ft|feet|foot|pies?", km: "kms?|k|kilomet(?:er|re)s?|kil[oó]metros?", mi: "mi|miles?|millas?", yd: "yds?|yards?|yardas?", m: "met(?:er|re)s?|metros?|mts?|m", min: "mins?|minutes?|minutos?|m", h: "h|hrs?|hours?|horas?" };
const END = "(?![\\p{L}\\d])(?!\\/\\s*\\p{L})";
const ONES = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciséis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20, veintiuno: 21, veintidós: 22, veintitrés: 23, veinticuatro: 24, veinticinco: 25, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90, cien: 100, ciento: 100, doscientos: 200, doscientas: 200, trescientos: 300, trescientas: 300 };
const NW = Object.keys(ONES).concat("hundred").sort((a, b) => b.length - a.length).join("|"), WORDS = `(?:(?:${NW})(?:[\\s-]+(?:and\\s+|y\\s+)?(?:${NW}))*)(?!\\p{L})`, DIGITS = "\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?(?!\\d)|\\d+(?:[.,]\\d+)?", NUM = `(?<![\\p{L}\\d.,/:$])(${DIGITS}|${WORDS})`;
const worth = (s) => { if (/^\d/.test(s)) return Number(/^\d{1,3}(,\d{3})+/.test(s) ? s.replace(/,/g, "") : s.replace(",", ".")); let sum = 0; for (const w of s.split(/[\s-]+/)) { if (w === "hundred") sum = Math.max(1, sum) * 100; else if (ONES[w] !== undefined) sum += ONES[w]; } return sum; };
const RE = Object.fromEntries(Object.entries(DIMS).map(([d, us]) => [d, new RegExp(`${NUM}(\\s+and a half|\\s+y medi[oa])?\\s*-?\\s*(?:(?:in|en|de)\\s+)?(${Object.keys(us).map((u) => WORD[u]).join("|")})${END}(\\s+and a half|\\s+y medi[oa])?`, "giu")]));
const FEET = /(?<![\p{L}\d.,])(\d{1,2})\s*(?:'|’|ft\.?|feet|foot|pies?)\s*(?:and\s+|y\s+|con\s+)?(\d{1,2}(?:\.\d+)?)\s*(?:"|”|''|in(?:ch(?:es)?)?|pulgadas?)?(?![\p{L}\d])/giu, HOURS = /(?<![\p{L}\d.,])(\d+|an?|one|una)\s*(?:h|hrs?|hours?|horas?)\s*(?:and\s+|y\s+|,\s*)?(\d{1,2})\s*(?:m|mins?|minutes?|minutos?)?(?![\p{L}\d:.])/giu;
export const unitOf = (word, dim = null) => { const w = String(word ?? "").trim().toLowerCase().replace(/\.$/, ""); for (const [d, us] of Object.entries(DIMS)) if (!dim || d === dim) for (const u of Object.keys(us)) if (w === u || new RegExp(`^(?:${WORD[u]})$`, "iu").test(w)) return u; return null; };
export const dimOf = (unit) => Object.keys(DIMS).find((d) => DIMS[d][unit] !== undefined && unit !== "m") ?? null;
export const convert = (v, from, to) => { if (from === to) return v; const d = Object.values(DIMS).find((x) => x[from] !== undefined && x[to] !== undefined); return Math.round(v * d[from] / d[to] * 100) / 100; };
const LOST = /\b(?:los[st]\w*|gain\w*|dropped|baj[eé]|sub[ií]|perd[ií]|down|up)\s+(?:about |like |around |some |by |unos |unas )?$/i;
// every number with a unit of this kind in a text: { value, unit, start, end, lost }
export function quantities(text, dim) {
  const s = String(text ?? "").toLowerCase(), out = [], add = (value, unit, start, end) => { if (Number.isFinite(value) && !out.some((q) => start < q.end && end > q.start)) out.push({ value, unit, start, end, lost: LOST.test(s.slice(0, start)) }); };
  if (dim === "length") for (const m of s.matchAll(FEET)) add(Number(m[1]) * 12 + Number(m[2]), "in", m.index, m.index + m[0].length);
  if (dim === "time") { for (const m of s.matchAll(/\b(?:half an hour|media hora)\b/g)) add(30, "min", m.index, m.index + m[0].length); for (const m of s.matchAll(HOURS)) add((/^\d/.test(m[1]) ? Number(m[1]) : 1) * 60 + Number(m[2]), "min", m.index, m.index + m[0].length); for (const m of s.matchAll(/\b(?:an|a) hour( and a half)?\b/g)) add(m[1] ? 1.5 : 1, "h", m.index, m.index + m[0].length); }
  for (const m of s.matchAll(RE[dim])) {
    const u = unitOf(m[3], dim), half = m[2] || m[4] ? 0.5 : 0; add(worth(m[1]) + half, u, m.index, m.index + m[0].length);
    const b = new RegExp(`${NUM}\\s*(?:to|-|–|and|or|a|y|o|hasta|through)\\s*$`, "iu").exec(s.slice(0, m.index)); if (b) add(worth(b[1]), u, b.index, b.index + b[1].length);   // "from 180 to 176 pounds"
  }
  return out.sort((a, b) => a.start - b.start);
}
const plainly = (text, v) => [...String(text ?? "").toLowerCase().matchAll(new RegExp(NUM, "giu"))].some((m) => worth(m[1]) === v);
// What he said of this number. texts: his messages, the newest first; v and raw: the number and the unit of the model. { value, unit }, unit null: he named none. null: the number is not his.
export function saidBy(texts, dim, v, raw, others = []) {
  for (const t of texts) {
    const all = quantities(t, dim), qs = [...all.filter((q) => !q.lost), ...all.filter((q) => q.lost)], same = qs.filter((q) => q.value === v); if (same.length) return { value: v, unit: (same.find((q) => q.unit === raw) ?? same[0]).unit };
    if (plainly(t, v)) return { value: v, unit: null };
    for (const q of qs) for (const u of [raw, ...others].filter(Boolean)) if (DIMS[dim][u] !== undefined && u !== q.unit && Math.abs(q.value * DIMS[dim][q.unit] / DIMS[dim][u] - v) <= Math.max(0.06, Math.abs(v) * 0.015)) return { value: q.value, unit: q.unit };   // the model converted it: his number back
  }
  return null;
}
// a free text of the model (a note): a unit beside one of his numbers is the one he said, or his standard
export function asHeSaid(text, texts, std) {
  let s = String(text ?? "");
  for (const dim of ["mass", "length", "distance"]) for (const q of quantities(s, dim).reverse()) {
    if (!quantities(texts[0], dim).length && unitsNamed(texts[0], dim).includes(q.unit)) continue;   // "no, pounds": he corrects only the unit
    const own = std(dim, s), h = saidBy(texts, dim, q.value, q.unit, [own]); if (!h) continue; const unit = h.unit ?? own ?? q.unit; if (unit === q.unit && h.value === q.value) continue; if (/^\d+\s*k$/i.test(s.slice(q.start, q.end))) continue;
    s = s.slice(0, q.start) + `${h.value} ${unit}` + s.slice(q.end);
  }
  return s;
}
// the unit of a field of a list; which standard of his belongs to it
export function fieldUnit(f) { if (f.type !== "number" && f.type !== "integer") return null; const n = squash(f.name), u = f.unit ? unitOf(f.unit) : ["km", "kms", "miles", "kg", "lbs", "pounds", "minutes", "hours"].includes(n) ? unitOf(n) : unitOf(/\(([a-z]+)\)\s*$|\b(minutes|hours|mins|hrs)\s*$/i.exec(f.name)?.slice(1).find(Boolean)); return u; }
export function kindOf(def, f) {
  const d = f.unit ? dimOf(unitOf(f.unit)) : null; if (!d || d === "time") return null; if (d === "distance") return "distance"; if (def.owner !== "cho") return null;
  return d === "length" ? "body length" : /workout|gym|exercise|training|lift/i.test(def.name) || def.fields.some((x) => /^exercise$/i.test(x.name)) ? "gym weight" : "body weight";
}
// the unit that stands right after a number in an old or new line; null when there is none
export function unitAfter(rest, dim) { const us = Object.keys(DIMS[dim]), m = new RegExp(`^\\s*(?:${us.map((u) => `(${WORD[u]})`).join("|")})${END}`, "iu").exec(rest); return m ? us[m.slice(1).findIndex((x) => x !== undefined)] : null; }
// "pounds", "kg, sorry", "the second in cm": the units he names in a short answer, by kind
export function unitsNamed(text, dim) { const s = String(text ?? "").toLowerCase(); return Object.keys(DIMS[dim]).filter((u) => u !== "m" && new RegExp(`(?<!\\p{L})(?:${WORD[u]})${END}`, "iu").test(s)); }
export const shown = (v, unit) => `${v}${unit ? " " + unit : ""}`;
