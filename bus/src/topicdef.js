// Topic definitions (handover 59 point 3): one small YAML file a person can read, <owner>/state/<slug>.topic.yaml. Code checks required fields, types and choices
// BEFORE anything is stored, keeps the values by field with their types, and makes the Markdown or CSV cells from them.
import fs from "node:fs";
import path from "node:path";
import YAML from "yaml";
import { unitOf, dimOf, fieldUnit, quantities, convert, DIMS } from "./units.js";
import { understands } from "./meaning.js";

export const TYPES_OF_FIELD = ["text", "integer", "number", "choice", "date"];
// Field names match without looking at capitals, spaces, hyphens and underscores.
export const squash = (s) => String(s ?? "").toLowerCase().replace(/[\s_-]+/g, "");
const slugOf = (name) => String(name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

export function parseDef(text) {
  const d = YAML.parse(text);
  if (!d?.name || !Array.isArray(d.fields)) throw new Error("a topic definition needs name and fields");
  return d;
}
const defPath = (root, owner, name) => path.join(root, owner, "state", slugOf(name) + ".topic.yaml");
export function loadDef(root, owner, topic) {
  const p = defPath(root, owner, topic);
  return fs.existsSync(p) ? parseDef(fs.readFileSync(p, "utf8")) : null;
}
export function saveDef(root, def) {
  const p = defPath(root, def.owner, def.name);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  const tmp = `${p}.${process.pid}.tmp`, fd = fs.openSync(tmp, "w");   // whole or not at all, also when stopped in between
  try { fs.writeSync(fd, YAML.stringify(def)); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  fs.renameSync(tmp, p);
}
// The fields an agent asked for, checked. Returns { ok, fields, required } or { ok:false, error }.
export function cleanFields(list) {
  const fields = [], seen = new Set();
  for (const raw of Array.isArray(list) ? list : []) {
    const f = typeof raw === "string" ? { name: raw } : raw ?? {};
    const name = String(f.name ?? "").trim().replace(/\s+/g, " "), type = f.type ?? "text";
    if (!name || name.length > 40 || /[|,\n]/.test(name)) return { ok: false, error: "a field name is 1 to 40 characters without | or comma" };
    if (["runid", "eventid"].includes(squash(name))) continue;
    if (seen.has(squash(name))) return { ok: false, error: `the field "${name}" is named twice` };
    if (!TYPES_OF_FIELD.includes(type)) return { ok: false, error: `field type must be one of ${TYPES_OF_FIELD.join(", ")}` };
    const out = { name, type };
    if (type === "choice") { const c = (Array.isArray(f.choices) ? f.choices : []).map((x) => String(x).trim()).filter(Boolean); if (c.length < 2) return { ok: false, error: `the choice field "${name}" needs at least two choices` }; out.choices = c; }
    for (const k of ["min", "max"]) if (Number.isFinite(f[k])) out[k] = f[k];
    if (f.unit) out.unit = String(f.unit).slice(0, 10);
    if (f.required === true) out.required = true;
    seen.add(squash(name)); fields.push(out);
  }
  if (!fields.length || fields.length > 28) return { ok: false, error: "give 1 to 28 fields" };
  return { ok: true, fields };
}
export const columnsFor = (def) => [...(def.fields.some((f) => squash(f.column ?? f.name).startsWith("date")) ? [] : ["date"]), ...new Set(def.fields.map((f) => f.column ?? f.name)), "run ID", "event ID"];

const unitWords = (u) => (u === "%" ? "(?:%|percent)" : u === "kg" ? "(?:kg|kgs|kilos?)" : u === "min" ? "(?:min|mins|minutes?)" : u ? u.replace(/[^a-z]/gi, "") : "(?!)");
function typed(f, raw) {
  const s = String(raw).replace(/\s+/g, " ").trim();
  if (!s) return { skip: true };
  if (f.type === "integer" || f.type === "number") {
    const own = fieldUnit(f), dim = own && dimOf(own); if (dim) {   // "176 lb" in a field that has kg: the number and its unit (handover 66)
      const q = quantities(s, dim); if (q.length === 1 && q[0].start === 0 && q[0].end === s.length && (f.type !== "integer" || Number.isInteger(q[0].value))) return { value: q[0].value, unit: q[0].unit }; }
    const n = Number(s.replace(new RegExp(`\\s*${unitWords(f.unit)}$`, "i"), "").replace(/(?<=\d),(?=\d{3}\b)/g, ""));
    if (!Number.isFinite(n) || (f.type === "integer" && !Number.isInteger(n))) return { error: `${f.name} must be ${f.type === "integer" ? "a whole number" : "a number" + (f.unit ? " in " + f.unit : "")}, not "${s.slice(0, 20)}"` };
    if ((f.min !== undefined && n < f.min) || (f.max !== undefined && n > f.max)) return { error: `${f.name} must be from ${f.min ?? "any"} to ${f.max ?? "any"}` };
    return { value: n };
  }
  if (f.type === "choice") { const hit = f.choices.find((c) => squash(c) === squash(s)); return hit ? { value: hit } : { error: `${f.name} must be one of ${f.choices.join(", ")}` }; }
  if (f.type === "date") return /^\d{4}-\d{2}-\d{2}$/.test(s) ? { value: s } : { error: `${f.name} must be a date YYYY-MM-DD` };
  return { value: s.slice(0, 300) };
}
const NOTE_FIELD = /^(notes?|comments)$/;
const DATE_SAID = /\b(yesterday|today|tomorrow|ago|last|monday|tuesday|wednesday|thursday|friday|saturday|sunday|jan(uary)?|feb(ruary)?|march|april|june|july|aug(ust)?|sep(tember)?|oct(ober)?|nov(ember)?|dec(ember)?)\b|\bmay \d|\b\d{1,2}(st|nd|rd|th)\b|\d{4}-\d\d-\d\d|\b\d{1,2}\/\d{1,2}\b/i;
const FILLER = new Set("a an the i my of for is was it at on in to and with this that s e watched watching watch did done logged recorded saved slept weighed measured today entry".split(" "));
function onlyRepeats(def, data, noteField) {
  const words = (x) => String(x).toLowerCase().match(/[a-z]+|\d+(?:\.\d+)?/g) ?? [];
  const known = words([def.name, ...def.fields.flatMap((f) => [f.name, f.unit ?? "", f === noteField ? "" : data[f.name] ?? ""])].join(" "));
  return words(data[noteField.name]).every((w) => FILLER.has(w) || known.includes(w) || (w.length >= 4 && known.some((k) => k.startsWith(w.slice(0, 4)))));
}
// Correction B: the numbers he said: digits (also 79,8 and s1e2) and number words, in any of his messages of this conversation.
const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];
const ORDINALS = ["", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth", "thirteenth", "fourteenth", "fifteenth", "sixteenth", "seventeenth", "eighteenth", "nineteenth", "twentieth"];
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
// The lengths of time he said, in minutes: "3 hours" fits a field in minutes, "90 minutes" one in hours.
const TIME_WORDS = { an: 1, a: 1, una: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, dos: 2, tres: 3 };
function minutesIn(texts) {
  const out = new Set(), HOUR = "(?:h|hrs?|hours?|horas?)", MIN = "(?:m|mins?|minutes?|minutos?)", W = Object.keys(TIME_WORDS).join("|"), val = (x) => TIME_WORDS[x] ?? Number(x.replace(",", "."));
  for (const t of texts) { const s = String(t).toLowerCase();
    if (/\b(?:half an hour|media hora)\b/.test(s)) out.add(30);
    for (const m of s.matchAll(new RegExp(`(?<![\\w.])(\\d+(?:[.,]\\d+)?|${W})(\\s+and a half)?\\s*${HOUR}(?![a-z])(\\s+(?:and a half|y media))?(?:\\s*(?:and|y|,)?\\s*(\\d+)\\s*${MIN}?(?![\\w:.]))?`, "g"))) { const h = val(m[1]) + (m[2] || m[3] ? 0.5 : 0); out.add(Math.round(h * 60)); if (m[4]) out.add(Math.round(h * 60 + Number(m[4]))); }
    for (const m of s.matchAll(new RegExp(`(?<![\\w.])(\\d+(?:[.,]\\d+)?)\\s*${MIN}(?![a-z])`, "g"))) out.add(Math.round(val(m[1])));
  }
  return out;
}
export function numbersIn(texts) {
  const out = new Set();
  for (const text of texts) {
    const s = String(text).toLowerCase();
    for (const m of s.match(/\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:[.,]\d+)?/g) ?? []) out.add(Number(/^\d{1,3}(,\d{3})+/.test(m) ? m.replace(/,/g, "") : m.replace(",", ".")));
    const w = s.split(/[^a-z]+/);
    w.forEach((x, i) => {
      if (ONES.includes(x)) out.add(ONES.indexOf(x));
      if (ORDINALS.indexOf(x) > 0) out.add(ORDINALS.indexOf(x));
      if (TENS[x]) { out.add(TENS[x]); const n = ONES.indexOf(w[i + 1]); if (n > 0 && n < 10) out.add(TENS[x] + n); }
      if (x === "hundred") out.add(100 * Math.max(1, ONES.indexOf(w[i - 1])));
    });
  }
  return out;
}
// values: what the agent sent by name; note: its free text. Returns { ok, data } (typed values by field name) or { ok:false, missing, errors }.
// "going with Fargo", "I will watch Dark next": a choice for later, nothing he has seen (handover 70)
export const saysPlan = (m) => /\b(?:going (?:with|to)|i(?:['’]ll| will)|next|this weekend|pick|decided)\b/i.test(m) && !/\b(?:watched|watching|finished|episode|season|saw|seen)\b/i.test(m);
export function checkValues(def, values, note, message = null, words = null, today = null) {
  const data = {}, errors = [], units = {};
  const find = (key) => def.fields.find((f) => [f.name, f.column, f.unit ? f.name + f.unit : null, f.unit === "%" ? f.name + "percent" : null].some((n) => n && squash(n) === squash(key)));
  for (const [key, raw] of Object.entries(values ?? {})) {
    const f = find(key);
    if (!f) { errors.push(`unknown field "${key}" (fields: ${def.fields.map((x) => x.name).join(", ")})`); continue; }
    const t = typed(f, raw);
    if (t.error) errors.push(t.error); else if (!t.skip) { data[f.name] = t.value; if (t.unit) units[f.name] = t.unit; }
  }
  if (String(note ?? "").trim()) {
    const nf = def.fields.find((f) => NOTE_FIELD.test(f.name));
    for (const f of def.fields.filter((x) => (x.type === "number" || x.type === "integer") && data[x.name] === undefined)) {
      if (new RegExp(`\\b${f.name.replace(/[^a-z ]/gi, "")}\\b\\D{0,12}\\d`, "i").test(note)) errors.push(`"${f.name}" is in the note: give it as the field ${f.name} instead`);
    }
    if (nf && data[nf.name] === undefined) data[nf.name] = String(note).trim().slice(0, 300);
  }
  // "peso 80,5 kg" in the text field other is his weight: a number that counts (handover 66)
  if (typeof data.other === "string" && data.weight === undefined && def.fields.some((f) => f.name === "weight" && f.type === "number")) {
    const m = /^\s*(?:(?:i|my)\s+)?(?:weigh(?:s|ed|t)?|peso|pes[eé])(?:\s+(?:is|was|es|era))?\s*:?\s*(\d+(?:[.,]\d+)?)\s*([a-z]+)?\s*\.?\s*$/i.exec(data.other), u = m?.[2] ? unitOf(m[2], "mass") : null; if (m && (!m[2] || u)) { data.weight = Number(m[1].replace(",", ".")); if (u) units.weight = u; delete data.other; }
  }
  // A choice that the definition ties to his own words (said) and that his message does not support was made up by the agent: it counts as not given.
  const given = () => Object.fromEntries(Object.entries(data).filter(([k]) => Object.keys(values ?? {}).some((x) => find(x)?.name === k)));
  if (message !== null && understands()) for (const f of def.fields.filter((x) => x.type === "choice")) {
    const words = def.said?.[data[f.name]];
    if (words && !(data[f.name] === "planned" && saysPlan(message)) && !words.some((w) => new RegExp(`\\b${w}`, "i").test(message))) delete data[f.name];
  }
  for (const f of def.fields) if (data[f.name] === undefined && f.default !== undefined) data[f.name] = f.default;
  // fix 6: the date is filled by code unless he gave one
  if (today && message !== null) for (const f of def.fields.filter((x) => squash(x.name) === "date")) if (understands() ? !DATE_SAID.test((words ?? [message]).join("\n")) : data[f.name] === undefined) data[f.name] = today;
  // fix 8: a note that only repeats the values says nothing
  for (const f of def.fields.filter((x) => NOTE_FIELD.test(x.name))) if (data[f.name] !== undefined && onlyRepeats(def, data, f)) delete data[f.name];
  if (words !== null) {   // a number in a required field must be one he said; otherwise the agent made it up and it counts as missing
    const his = numbersIn(words), must = new Set([...def.fields.filter((f) => f.required).map((f) => f.name), ...Object.values(def.required_when ?? {}).flat(), ...(def.at_least_one ?? [])]);
    for (const f of def.fields) if (must.has(f.name) && typeof data[f.name] === "number" && !his.has(data[f.name])) {
      const unit = /^(?:m|mins?|minutes?)$/i.test(f.unit ?? "") ? 1 : /^(?:h|hrs?|hours?)$/i.test(f.unit ?? "") ? 60 : 0, own = fieldUnit(f), dim = own && dimOf(own); if (dim && words.some((w) => quantities(w, dim).some((q) => q.value === data[f.name] || Object.keys(DIMS[dim]).some((u) => Math.abs(convert(q.value, q.unit, u) - data[f.name]) <= Math.max(0.06, data[f.name] * 0.015))))) continue; if (!unit || !minutesIn(words).has(Math.round(data[f.name] * unit))) delete data[f.name];
    }
  }
  const status = def.fields.find((f) => f.type === "choice" && def.required_when?.[data[f.name]]);
  const required = status ? def.required_when[data[status.name]] : def.fields.filter((f) => f.required).map((f) => f.name);
  if (message !== null) {   // "3 hours" in a field in minutes is 180, not 3; and when he said one length and the one required length was left out, he is not asked again
    const unitOf = (f) => f.unit ?? /\b(mins?|minutes|hrs?|hours)\)?\s*$/i.exec(f.name)?.[1] ?? "", isTime = (f) => f && /^(?:number|integer)$/.test(f.type) && /^(?:m|mins?|minutes?|h|hrs?|hours?)$/i.test(unitOf(f)), said = [...minutesIn([message])], inUnit = (f) => (/^h/i.test(unitOf(f)) ? said[0] / 60 : said[0]);
    if (said.length === 1 && said[0] >= 60) for (const f of def.fields) if (isTime(f) && !/^h/i.test(unitOf(f)) && data[f.name] === said[0] / 60) data[f.name] = said[0];
    const open = required.map(find).filter((f) => isTime(f) && data[f.name] === undefined && !Object.entries(values ?? {}).some(([k, v]) => find(k)?.name === f.name && String(v).trim()));
    if (open.length === 1 && said.length === 1) data[open[0].name] = inUnit(open[0]);
  }
  const missing = required.filter((n) => data[n] === undefined);
  if (def.at_least_one && !def.at_least_one.some((n) => data[n] !== undefined)) missing.push(`at least one of ${def.at_least_one.join(", ")}`);
  return missing.length || errors.length ? { ok: false, missing, errors, given: given() } : { ok: true, data, units, given: given() };
}
// u: the unit he said, when it is another one than that of the field
const withUnit = (f, v, u) => { const unit = u && (f.unit || u !== fieldUnit(f)) ? u : f.unit; return unit ? `${v}${unit === "%" ? "" : " "}${unit}` : String(v); };
const worded = (f, v, u) => (f.type === "integer" || f.type === "number" ? `${f.name} ${withUnit(f, v, u)}` : String(v));
// The cells by column name, made from the typed values. A field without a column of its own (several fields in one column, or a field added later) is written with its name.
export function toColumns(def, cols, data, units = {}) {
  const parts = new Map(), spare = cols.find((c) => /notes?\b|details|comments/i.test(c)) ?? cols.filter((c) => !/^(date\b.*|run id|event id)$/i.test(c)).pop();
  for (const f of def.fields) {
    if (data[f.name] === undefined) continue;
    const want = squash(f.column ?? f.name), col = cols.find((c) => squash(c) === want);
    const to = col ?? spare, shared = !col || def.fields.filter((x) => squash(x.column ?? x.name) === want).length > 1;
    const text = shared && f.name !== "other" && !(col && NOTE_FIELD.test(f.name)) ? (f.type === "integer" || f.type === "number" ? worded(f, data[f.name], units[f.name]) : `${f.name} ${data[f.name]}`) : f.type === "number" || f.type === "integer" ? withUnit(f, data[f.name], units[f.name]) : String(data[f.name]);
    parts.set(to, [...(parts.get(to) ?? []), text]);
  }
  return Object.fromEntries([...parts].map(([c, t]) => [c, t.join(", ")]));
}
export const said = (def, data, units = {}) => def.fields.filter((f) => data[f.name] !== undefined).map((f) => worded(f, data[f.name], units[f.name])).join(", ");
