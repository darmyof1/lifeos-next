// voice.mjs : the five chiefs (handover 63, B). The channel decides which ONE role file is loaded; the rules for recording stay the same for all.
// Here too: the check of every number in a chief's sentence, and the rule that a plain fact gets at most one sentence, only with something new from his records.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const CHIEFS = { inbox: { role: "coo", name: "COO", icon: ":clipboard:" }, health: { role: "cho", name: "CHO", icon: ":muscle:" }, life: { role: "clo", name: "CLO", icon: ":palm_tree:" }, money: { role: "cfo", name: "CFO", icon: ":bar_chart:" }, calendar: { role: "cos", name: "CoS", icon: ":calendar:" }, build: { role: "cio", name: "CIO", icon: ":hammer_and_wrench:" } };
export const roleText = (channel) => { if (process.env.C_NO_VOICE) return ""; try { return fs.readFileSync(path.join(HERE, "roles", (CHIEFS[channel] ?? CHIEFS.inbox).role + ".md"), "utf8").trim(); } catch { return ""; } };   // C_NO_VOICE is for the comparison in the check round
const FRAME = "# Your voice in this channel\nThis is only about the words you write yourself. It changes nothing in the rules above: not what is recorded, asked or refused, not which tools you call, and not that the answer is short (a plain fact: OK, or one sentence).\n";
export const withVoice = (system, channel) => { const r = roleText(channel); return r ? `${system.trimEnd()}\n\n${FRAME}${r}\n` : system; };

// ---- numbers: what may stand in a sentence
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], MON = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?";
const WORDS = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100, thousand: 1000, twice: 2, double: 2, dozen: 12 };
const ORD = { second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10 };
const md = (m, d) => `${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`, mon = (s) => MONTHS.indexOf(s.toLowerCase().slice(0, 3)) + 1, hm = (h, m) => `${String(h).padStart(2, "0")}:${m ?? "00"}`;
// takes a text apart: dates, times, plain numbers. What is found is cut out, so nothing counts twice.
export function parts(text) {
  const out = { dates: [], years: [], times: [], nums: [], ordinals: [] }; let s = String(text ?? "").replace(/\bbus-\d+-\d+\b|\b(?:msg|run):\S+/g, " ").replace(/ - \d{8}-\d{4}\b/g, " ");
  const cut = (re, fn) => { s = s.replace(re, (...a) => { fn(a); return " ; "; }); };
  cut(/\b(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)[^\s"]*Z/g, ([, y, m, d, h, mi]) => { const t = new Date(Date.UTC(+y, m - 1, +d, +h - 4, +mi)).toISOString(); out.dates.push(t.slice(5, 10)); out.years.push(+t.slice(0, 4)); out.times.push(t.slice(11, 16)); });
  cut(/\b(\d{4})-(\d\d)-(\d\d)\b/g, ([, y, m, d]) => { out.dates.push(md(+m, +d)); out.years.push(+y); });
  cut(new RegExp(`\\b${MON}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:\\s*(?:to|-|\u2013|and)\\s*([12]?\\d|3[01])(?:st|nd|rd|th)?(?![\\d:]|[.,]\\d|\\s*(?:%|\\$|[ap]m\\b|kg|km|cm|g|lbs?|min|minutes?|hours?|h|reps?|sets?|bpm|dop|usd|eur|entries|readings|nights|days|times)(?![a-z])))?(?!\\d|:)(?:,?\\s+(\\d{4}))?`, "gi"), ([, m, d, d2, y]) => { out.dates.push(md(mon(m), +d)); if (d2) out.dates.push(md(mon(m), +d2)); if (y) out.years.push(+y); });
  cut(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MON}(?![a-z])(?:,?\\s+(\\d{4}))?`, "gi"), ([, d, m, y]) => { out.dates.push(md(mon(m), +d)); if (y) out.years.push(+y); });
  cut(new RegExp(`\\b${MON}\\s+(\\d{4})\\b`, "gi"), ([, , y]) => out.years.push(+y));
  cut(/\b(\d{1,2})(?::(\d\d))?\s*(?:-|\u2013|to|until)\s*(\d{1,2})(?::(\d\d))?\s*([ap])\.?m\b/gi, ([, h1, m1, h2, m2, ap]) => { const pm = ap.toLowerCase() === "p" ? 12 : 0, b = (+h2 % 12) + pm, a = (+h1 % 12) + pm; out.times.push([hm(a > b ? a - 12 : a, m1), hm(a, m1), hm(+h1 % 12, m1)], hm(b, m2)); });
  cut(/\b(\d{1,2})(?::(\d\d))?\s*([ap])\.?m\b/gi, ([, h, m, ap]) => out.times.push(hm((+h % 12) + (ap.toLowerCase() === "p" ? 12 : 0), m)));
  cut(/\b(\d{1,2}):(\d\d)\b/g, ([, h, m]) => out.times.push(+h < 12 && +h > 0 ? [hm(+h, m), hm(+h + 12, m)] : hm(+h, m)));
  cut(/\b(\d{1,2})(?:st|nd|rd|th)\b/gi, ([, d]) => out.ordinals.push(+d));
  for (const m of s.matchAll(/\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?/g)) out.nums.push(Number(m[0].replace(/,/g, "")));
  for (const m of s.toLowerCase().matchAll(/[a-z]+/g)) { if (WORDS[m[0]]) out.nums.push(WORDS[m[0]]); else if (ORD[m[0]]) out.ordinals.push(ORD[m[0]]); }
  if (/\bhalf\b/i.test(s)) out.nums.push(...(/half (?:an )?hour/i.test(s) ? [30, 0.5] : []));
  return out;
}
const lists = (v, out = []) => { if (Array.isArray(v)) { out.push(v.length); v.forEach((x) => lists(x, out)); } else if (v && typeof v === "object") Object.values(v).forEach((x) => lists(x, out)); return out; };
// what is allowed: everything in the results of this turn, his own words, and the date and time of now (today, yesterday, tomorrow)
export function allowed(results, words, nowMs) {
  const a = { dates: new Set(), years: new Set(), times: new Set(), nums: new Set(), counts: new Set() };
  const add = (p) => { p.dates.forEach((x) => a.dates.add(x)); p.years.forEach((x) => a.years.add(x)); p.times.flat().forEach((x) => a.times.add(x)); [...p.nums, ...p.ordinals].forEach((x) => a.nums.add(Math.abs(x))); };
  for (const r of results) { add(parts(typeof r === "string" ? r : JSON.stringify(r))); lists(r).forEach((n) => a.counts.add(n)); }
  for (const w of words) add(parts(w));
  for (const n of [-1, 0, 1]) { const d = new Date(nowMs - 4 * 3600000 + n * 86400000).toISOString(); a.dates.add(d.slice(5, 10)); a.years.add(+d.slice(0, 4)); }
  a.times.add(new Date(nowMs - 4 * 3600000).toISOString().slice(11, 16));
  return a;
}
const near = (x, set) => set.has(x) || [...set].some((v) => { if (typeof v !== "number") return false; const dec = (String(x).split(".")[1] ?? "").length; return (dec > 0 || v >= 5) && v !== x && Math.abs(Number(v.toFixed(dec)) - x) < 1e-9; });   // 5.13 may be said as 5.1
// the numbers of a sentence that stand nowhere; empty = the sentence may go out
export function unknownNumbers(sentence, a) {
  const p = parts(String(sentence).replace(/^\s*(?:\d+[.)]|[-*])\s+/gm, "")), days = new Set([...a.dates].map((d) => +d.slice(3)));
  return [...p.dates.filter((d) => !a.dates.has(d)), ...p.years.filter((y) => !a.years.has(y) && !a.nums.has(y)), ...p.times.filter((t) => ![].concat(t).some((x) => a.times.has(x))).map((t) => [].concat(t)[0]), ...p.ordinals.filter((n) => !days.has(n) && !a.nums.has(n) && !a.counts.has(n)), ...p.nums.filter((n) => !near(n, a.nums) && !a.counts.has(n) && !(Number.isInteger(n) && n > 1900 && n < 2100 && a.years.has(n)))];
}
const sentences = (line) => line.split(/(?<=[.!?])\s+(?![a-z])/);
// drops every sentence that holds an unknown number. Returns { text, bad: the numbers }
export function onlyKnownNumbers(text, a) {
  const bad = [], keep = String(text ?? "").split("\n").map((l) => sentences(l).filter((s) => { const u = unknownNumbers(s, a); bad.push(...u); return !u.length; }).join(" ")).join("\n").replace(/\n{3,}/g, "\n\n").trim();
  return { text: keep, bad: [...new Set(bad)] };
}

// ---- after a plain fact: at most one sentence, only when it holds something from his records that he did not just say
export const isQuestion = (m) => /\?/.test(m ?? "") || /^\s*(?:hey|hi|ok|and|so|please|chief|coach)?[\s,]*(?:what|whats|when|where|who|which|why|how|is|are|do|does|did|can|could|should|would|will|have i|has|tell me|show me|give me|list|remind me)\b/i.test(m ?? "") || /\b(tell me|show me|let me know|what do you think|any ideas?|remind me (?:the|who|what|when|where|which|why|how|of))\b/i.test(m ?? "");
const DULL = new Set("this that with from have been your yours were what when then than them they just also very more most some into over only will would should could today tomorrow yesterday paid saved recorded record purchase date time note item amount currency event status owner done".split(" "));
const texts = (v, out = []) => { if (Array.isArray(v)) v.forEach((x) => texts(x, out)); else if (v && typeof v === "object") Object.values(v).forEach((x) => texts(x, out)); else if (v !== null && v !== undefined) out.push(String(v)); return out; };
const wordsOf = (s) => (String(s).toLowerCase().match(/[\p{L}]{4,}/gu) ?? []).filter((w) => !DULL.has(w));
export function oneNewSentence(own, message, news) {   // news: what was read from his records in this turn, without lists of topics and open questions
  if (!news.length) return ""; const said = new Set(wordsOf(message)), mine = parts(message), pool = texts(news).join(" ; "), fresh = new Set(wordsOf(pool).filter((w) => !said.has(w))), np = parts(pool), nums = new Set([...np.nums.map(Math.abs), ...np.times.flat(), ...np.dates].filter((x) => !mine.nums.includes(x) && !mine.times.flat().includes(x) && !mine.dates.includes(x)));
  return own.split("\n").flatMap(sentences).map((s) => s.trim()).filter(Boolean).find((s) => { const p = parts(s); return [...p.nums, ...p.times.flat(), ...p.dates].some((x) => nums.has(x) || (typeof x === "number" && near(x, nums))) || wordsOf(s).filter((w) => fresh.has(w)).length >= 2; }) ?? "";
}
