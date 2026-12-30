// Numbers worked out by code, never by the model (handover 63, B5 and C): the hours of a night, a series with its average, the state of a budget.
const WORD = { half: 0.5, one: 1, an: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8 };
const NUM = `\\d+(?:[.,]\\d+)?|${Object.keys(WORD).join("|")}`, val = (x) => WORD[x] ?? Number(x.replace(",", "."));
export const round = (n, d = 2) => Math.round((n + Number.EPSILON) * 10 ** d) / 10 ** d;
// "4.5 hours", "4h30", "four and a half hours", "5 hours 20 minutes", "from 1 to 5:30", "bed at 2, up at 6", "slept 5", "did not sleep". null when it is not about a night or has no length.
export function sleepHours(text) {
  const s = String(text ?? "").toLowerCase().replace(/[’]/g, "'"); if (!/\b(sle(?:pt|ep\w*)|night|bed|dorm\w*|woke|awake)\b/.test(s) || /\bnap(?:ped|s)?\b|\bsiesta\b/.test(s)) return null;
  if (/\b(did ?n[o']?t|did not|could ?n[o']?t|could not|never|no) (sleep|slept)\b(?! (well|enough|good|great|much|more|until|till))|\ball[- ]nighter\b/.test(s) && !/\d/.test(s)) return 0;
  const m = new RegExp(`(?<![\\w.])(${NUM})(\\s+and a half|\\s*½|\\s+y media)?\\s*-?\\s*(?:h|hrs?|hours?|horas?)(?![a-z])(\\s+(?:and a half|y media))?(?:\\s*(?:and|y|,)?\\s*(\\d{1,2})(?:\\s*(?:m|mins?|minutes?|minutos?))?(?![\\w:.]|\\s*(?:am|pm|h|times?)))?`).exec(s);
  if (m) { const h = val(m[1]) + (m[2] || m[3] ? 0.5 : 0) + (m[4] ? Number(m[4]) / 60 : 0); return h <= 24 ? round(h) : null; }
  const T = "(\\d{1,2})(?::(\\d\\d))?\\s*(am|pm)?", r = new RegExp(`(?:from|between|bed at|asleep at|slept at|sleep at)\\s+${T}[^\\d]{1,40}?${T}(?!\\s*(?:kg|km|min))`).exec(s);
  if (r) { const at = (h, mi, ap) => (Number(h) % 12 + (ap === "pm" ? 12 : 0)) * 60 + Number(mi ?? 0), noAp = !r[3] && !r[6]; let a = at(r[1], r[2], r[3]), b = at(r[4], r[5], r[6]); if (noAp && Number(r[1]) >= 8 && Number(r[1]) !== 12) a += 720; if (b <= a) b += 1440; const h = (b - a) / 60; return h <= 16 ? round(h) : null; }
  const n = new RegExp(`\\b(?:slept|sleep)\\b(?:\\s+(?:only|just|about|around|barely|like|maybe|for|was|a|bad|badly))*\\s*:?,?\\s*(${NUM})(\\s+and a half)?(?![\\w:/-])(?!\\s*(?:times|am|pm|out|of|/))`).exec(s); if (n) { const h = val(n[1]) + (n[2] ? 0.5 : 0); return h <= 14 ? round(h) : null; }
  return null;
}
// a series of { date, value }: everything he may be told about it
export function series(list) {
  const v = list.filter((x) => Number.isFinite(x.value)); if (!v.length) return { count: 0 };
  const s = [...v].sort((a, b) => ((a.date ?? "") < (b.date ?? "") ? -1 : (a.date ?? "") > (b.date ?? "") ? 1 : 0)), by = [...s].sort((a, b) => a.value - b.value), total = s.reduce((a, x) => a + x.value, 0);
  return { count: s.length, average: round(total / s.length, 1), total: round(total), lowest: by[0], highest: by.at(-1), first: s[0], newest: s.at(-1), change_first_to_newest: round(s.at(-1).value - s[0].value), values: s.slice(-15) };
}
const addDays = (d, n) => new Date(Date.parse(d + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);
export const daysBetween = (a, b) => Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 86400000);
// the days a budget looks at: a week is the last seven days, a month and a year are those of the calendar
export function periodOf(period, today) {
  if (period === "week") return { from: addDays(today, -6), to: today, days_left: 0, days: 7, done: 7, before: { from: addDays(today, -13), to: addDays(today, -7) }, window: null };
  if (period === "month") { const y = +today.slice(0, 4), m = +today.slice(5, 7), last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10), pl = new Date(Date.UTC(y, m - 1, 0)).toISOString().slice(0, 10); return { from: today.slice(0, 8) + "01", to: last, days: +last.slice(8), done: +today.slice(8), days_left: daysBetween(today, last), before: { from: pl.slice(0, 8) + "01", to: pl }, window: today.slice(0, 7) }; }
  if (period === "year") { const y = today.slice(0, 4), from = y + "-01-01", to = y + "-12-31"; return { from, to, days: daysBetween(from, to) + 1, done: daysBetween(from, today) + 1, days_left: daysBetween(today, to), before: { from: +y - 1 + "-01-01", to: +y - 1 + "-12-31" }, window: y }; }
  return null;
}
