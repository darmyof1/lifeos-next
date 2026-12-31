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
export function daysSaid(message, today, oldDay = null) {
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
    if (oldDay) for (let i = -6; i <= 6; i++) if (weekday(addDays(oldDay, i)) === w) add(addDays(oldDay, i));   // a move "to Thursday" may mean the week the entry stands in
  });
  if (oldDay && days.size > 1) days.delete(oldDay);   // "move it from Monday to Wednesday"
  return { days, named: named && days.size > 0 };
}
// "a meeting with boss at 10:30 am": a time and no day (handover 71). Today when it is still to come, else tomorrow. null for a move, a day, the past or no order
const CLOCK = /\b(?:at\s+)?(\d{1,2})(?::(\d\d))?\s*([ap])\.?m\b|\b(?:at\s+)?(\d{1,2}):(\d\d)\b/gi, WANTS = /\b(?:schedule|book|add|set up|put|plan|create|agenda|reserve)\b/i, NO_ORDER = /\b(?:move|change|make it|push|reschedule|instead|postpone|every|each|daily|weekly|delete|cancel|remove)\b|\?\s*$/i;
export function timeOnly(message, nowMs) {
  const s = String(message ?? ""), now = new Date(nowMs - 4 * 3600000).toISOString().slice(0, 16), today = now.slice(0, 10), l = [...s.matchAll(CLOCK)]; if (!l.length || l.length > 2 || !WANTS.test(s) || NO_ORDER.test(s) || SAYS_PAST.test(s) || daysSaid(s, today).named) return null;
  const m = l[0], h = m[3] ? (+m[1] % 12) + (/p/i.test(m[3]) ? 12 : 0) : +m[4], t = `${String(h).padStart(2, "0")}:${m[2] ?? m[5] ?? "00"}`; if (h > 23) return null;
  return { time: t, day: t > now.slice(11) ? today : addDays(today, 1) };
}
// null when the start is fine, else { error for the model, right: the day(s) it should be }
export function checkStart({ message, start, end = null, allDay = false, nowMs, oldDay = null }) {
  const now = new Date(nowMs - 4 * 3600000).toISOString().slice(0, 16).replace("T", " "), today = now.slice(0, 10), day = start.slice(0, 10), { days, named } = daysSaid(message, today, oldDay);
  const only = !oldDay && !allDay && timeOnly(message, nowMs); if (only) return day === only.day ? null : { passed: false, right: [only.day], error: `nothing was saved: he gave a time and no day, so it is ${dayName(only.day)} ${only.day}. Publish it again with that day.` };
  const fits = !named || days.has(day), before = allDay ? day < today : start < now, past = SAYS_PAST.test(message) && (!named || fits);
  const running = allDay && end && end.slice(0, 10) > today && named && fits;   // a trip that has begun and is not over
  const explicit = new RegExp(`\\b${day}\\b|\\b${day.slice(0, 4)}\\b`).test(String(message ?? "")) && fits;   // he gave the year himself
  if (fits && (!before || past || running || explicit)) return null;
  const coming = [...days].filter((d) => d >= today).sort(), right = named ? (coming.length ? coming : [...days].sort()).filter((d) => d !== day || !before) : [];
  if (!right.length && before && !named) for (const y of [0, 1]) { const x = `${+today.slice(0, 4) + y}${day.slice(4)}`; if (x >= today) { right.push(x); break; } }
  const passed = before && fits && day === today;
  return { passed, right: right.slice(0, 2), error: `nothing was saved: ${before ? `${start} is in the past` : `${day} is a ${dayName(day)}, that is not the day he said`}. Now it is ${dayName(today)} ${now}.${passed ? " Ask him which day he means." : right.length ? ` The day he means: ${right.slice(0, 2).map((d) => `${dayName(d)} ${d}`).join(" or ")}. Publish it again with that day.` : " Ask him which day he means."}` };
}
