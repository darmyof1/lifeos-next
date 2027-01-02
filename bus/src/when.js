// Which days do his own words mean? (handover 64, part 2) Code checks the start of a new entry or a move against them, before anything is saved.
const DAYS = [["sunday", "sun", "domingo"], ["monday", "mon", "lunes"], ["tuesday", "tues", "tue", "martes"], ["wednesday", "wed", "miercoles", "miércoles"], ["thursday", "thurs", "thur", "thu", "jueves"], ["friday", "fri", "viernes"], ["saturday", "sat", "sabado", "sábado"]];
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], MON = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?";
const NAMES = DAYS.flat().sort((a, b) => b.length - a.length).join("|"), NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, ten: 10 };
export const addDays = (d, n) => new Date(Date.parse(d + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);
export const weekday = (d) => new Date(d + "T12:00:00Z").getUTCDay();
export const dayName = (d) => DAYS[weekday(d)][0].replace(/^./, (c) => c.toUpperCase());
// his own words say that it is over
export const SAYS_PAST = /\b(yesterday|last (?:night|week|month|year|sun|mon|tues?|wed|thurs?|fri|sat)\w*|ago|earlier today|this morning i|was|were|had|went|took place|already happened|in the past|ayer|pasad[oa])\b/i;
// Returns { days: Set of days his words allow, named: he named a day at all }
export function daysSaid(message, today) {
  let s = " " + String(message ?? "").toLowerCase().replace(/[’]/g, "'") + " "; const days = new Set(), add = (...d) => d.forEach((x) => x && days.add(x)); let named = false;
  const cut = (re, fn) => { s = s.replace(re, (...a) => { named = true; fn(a); return " ; "; }); };
  const near = (m, d) => { const y = +today.slice(0, 4), f = (yy) => `${yy}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`; return [f(y - 1), f(y), f(y + 1)]; };
  const dated = (list) => { const next = list.find((d) => d >= today); add(next); if (SAYS_PAST.test(message)) add(list.filter((d) => d < today).at(-1)); };
  const W = `(?:(?:on\\s+)?(?:${NAMES}),?\\s+(?:the\\s+)?)?`;   // "Friday the 15th of January": the date says it, the weekday beside it adds nothing
  cut(/\b(\d{4})-(\d\d)-(\d\d)\b/g, ([d]) => add(d));
  cut(new RegExp(`\\b${W}${MON}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?!\\d|:)(?:,?\\s+(\\d{4}))?(?:\\s*(?:to|-|\u2013|until)\\s*(\\d{1,2})(?:st|nd|rd|th)?(?![\\d:]|\\s*[ap]m))?`, "g"), ([, m, d, y]) => (y ? add(near(MONTHS.indexOf(m.slice(0, 3)) + 1, +d)[0].replace(/^\d{4}/, y)) : dated(near(MONTHS.indexOf(m.slice(0, 3)) + 1, +d))));
  cut(new RegExp(`\\b${W}(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MON}(?![a-z])(?:,?\\s+(\\d{4}))?`, "g"), ([, d, m, y]) => (y ? add(near(MONTHS.indexOf(m.slice(0, 3)) + 1, +d)[0].replace(/^\d{4}/, y)) : dated(near(MONTHS.indexOf(m.slice(0, 3)) + 1, +d))));
  cut(new RegExp(`\\b${W}(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)\\b`, "g"), ([, d]) => { for (let i = -31; i <= 62; i++) { const x = addDays(today, i); if (+x.slice(8) === +d && (i >= 0 || SAYS_PAST.test(message))) add(x); } });
  cut(/\b(?:the\s+)?day after tomorrow\b|\bpasado mañana\b/g, () => add(addDays(today, 2)));
  cut(/\bday before yesterday\b/g, () => add(addDays(today, -2)));
  const weeks = (n) => (/^\d+$/.test(n) ? +n : NUM[n] ?? 0);
  cut(new RegExp(`\\b(?:a|one) week (?:from|after) (${NAMES})\\b|\\b(${NAMES}) week\\b`, "g"), ([, a, b]) => { const w = DAYS.findIndex((x) => x.includes(a ?? b)); for (let i = 7; i <= 14; i++) if (weekday(addDays(today, i)) === w) add(addDays(today, i)); });
  cut(/\b(?:in\s+(\d+|a|an|one|two|three|four|five|six|seven|ten)\s+(days?|weeks?|months?)|(\d+|a|one|two|three)\s+(days?|weeks?)\s+from (?:now|today))\b/g, ([, n, u, n2, u2]) => { const k = weeks(n ?? n2), unit = u ?? u2; if (/^month/.test(unit)) for (let i = 27 * k; i <= 32 * k; i++) add(addDays(today, i)); else add(addDays(today, k * (/^week/.test(unit) ? 7 : 1))); });
  cut(/\byesterday\b|\bayer\b|\blast night\b/g, () => add(addDays(today, -1)));
  cut(/\btomorrow\b|(?<!(?:la|de|por la) )\bmañana\b/g, () => add(addDays(today, 1)));
  cut(/\b(?:today|tonight|this (?:morning|afternoon|evening)|hoy)\b/g, () => add(today));
  const next = /\bnext week\b|\bpr[oó]xima semana\b/.test(s), every = /\b(every|each|cada)\b/.test(s);
  cut(new RegExp(`\\b(next |this |last |past |pr[oó]ximo )?(${NAMES})s?\\b`, "g"), ([, how, n]) => {
    const w = DAYS.findIndex((x) => x.includes(n)), ahead = (weekday(today) === w ? 0 : (w - weekday(today) + 7) % 7), first = addDays(today, ahead), h = (how ?? "").trim();
    if (/^(last|past)$/.test(h) || (!h && SAYS_PAST.test(message))) add(addDays(first, -7)); if (/^(last|past)$/.test(h)) return;
    if (next && !h) { const monday = addDays(today, 7 - ((weekday(today) + 6) % 7)); add(addDays(monday, (w + 6) % 7)); return; }   // "next week on Tuesday": the week that begins next Monday
    add(first); if (ahead === 0 || /^(next|pr)/.test(h) || every) add(addDays(first, 7)); if (every) for (let i = 2; i < 60; i++) add(addDays(first, 7 * i));
  });
  return { days, named: named && days.size > 0 };
}

// ---- the day it happened (handover 77). Every purchase and record keeps it in fields.day, beside the time he wrote it; the words he used for it stand in fields.day_words.
// A record from before has no day: then it is the day it was written. "unclear": he named no day ("months ago"), only his words are kept.
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"], AST_MS = 4 * 3600000;
export const isDate = (d) => /^\d{4}-\d\d-\d\d$/.test(d ?? "") && !Number.isNaN(Date.parse(d + "T12:00:00Z")) && new Date(d + "T12:00:00Z").toISOString().slice(0, 10) === d;
export const writtenDay = (e) => new Date(e.ts - AST_MS).toISOString().slice(0, 10), isVague = (e) => e.fields?.day === "unclear";
export const dayOf = (e) => (String(e.type).startsWith("imported.") ? e.fields.date ?? null : isDate(e.fields?.day) ? e.fields.day : writtenDay(e));
export const dayShort = (day, today) => `${dayName(day).slice(0, 3)} ${+day.slice(8)} ${MONTH_NAMES[+day.slice(5, 7) - 1]}${addDays(day, 60) < today ? " " + day.slice(0, 4) : ""}`;
// the end of a Saved line: named when it is not the day he wrote it, and always between midnight and 04:00
export const sayDay = (e) => (!e.fields?.day ? "" : isVague(e) ? `, ${e.fields.day_words}` : dayOf(e) !== writtenDay(e) || new Date(e.ts - AST_MS).getUTCHours() < 4 ? `, on ${dayShort(dayOf(e), writtenDay(e))}` : "");
// in clear words for the log
export const logDay = (e) => { const d = e.fields?.day, w = e.fields?.day_words ? ` ("${String(e.fields.day_words).replace(/\s+/g, " ").replace(/::/g, ":").slice(0, 60)}")` : ""; return !d ? "" : isVague(e) ? ` on a day not named${w}` : isDate(d) ? ` on ${dayName(d)} ${d}${w}` : ""; };
const flatWords = (s) => ` ${String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
export const wordsIn = (words, texts) => flatWords(words).trim() !== "" && texts.some((t) => flatWords(t).includes(flatWords(words)));
// The model read the day out of his words; code looks only whether the two fit. Returns what does not fit, or null. early: it is between midnight and 04:00; sleep: the night before counts too.
export function dayMisfit(day, words, today, { early = false, sleep = false } = {}) {
  const w = flatWords(words), ok = (f) => f(day) || (sleep && f(addDays(day, -1))), named = DAYS.map((l, i) => (l.some((n) => w.includes(` ${flatWords(n).trim()} `)) ? i : -1)).filter((i) => i >= 0);
  if (named.length && !ok((d) => named.includes(weekday(d)))) return `${day} is a ${dayName(day)}`;
  if (/ (?:yesterday|ayer) /.test(w) && !/ (?:before yesterday|antes de ayer) /.test(w) && !ok((d) => d === addDays(today, -1)) && !(early && day === addDays(today, -2))) return `yesterday was ${dayName(addDays(today, -1))} ${addDays(today, -1)}`;
  if (/ (?:last night|anoche) /.test(w) && !sleep && day !== addDays(today, -1) && !(early && (day === today || day === addDays(today, -2)))) return `last night was ${dayName(addDays(today, -1))} ${addDays(today, -1)}`;   // only a sleep belongs to the morning after
  if (sleep) {   // a sleep belongs to the day he woke up
    if (/ (?:last night|anoche) /.test(w) && day !== today && !(early && day === addDays(today, -1))) return `a sleep of last night belongs to today, ${today}`;
    if (named.length && / night /.test(w) && !/ (?:last night) /.test(w) && !named.includes(weekday(addDays(day, -1)))) return `a sleep belongs to the day he woke up, the day after that night: ${addDays(day, 1)}`;
  }
  const nth = / (\d{1,2})(?:st|nd|rd|th) /.exec(w), month = new RegExp(` (?:(\\d{1,2}) (?:of )?)?${MON}(?: (\\d{1,2})(?!\\d))? `).exec(w), num = nth?.[1] ?? month?.[1] ?? month?.[3];
  if (num && !ok((d) => +d.slice(8) === +num)) return `${day} is not the ${num}`; if (month && !ok((d) => MONTHS[+d.slice(5, 7) - 1] === month[2].slice(0, 3))) return `${day} is not in that month`;
  return null;
}
