// The copy, the guide and the invented samples (handover 71, part A). Records only.
//   exportSet(bus)  -> { files }: what counts now, as files, plus today.txt. Goes ONLY to a finished program on this machine.
//   guide(bus)      -> the text that explains the files: made from the topic definitions. No record stands in it.
//   sampleSet(bus, seed) -> { files }: the same files, all invented.
import { squash } from "../bus/src/topicdef.js";
import { check as filter } from "../app/filter.mjs";

export const slug = (name) => String(name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""), col = (name) => String(name).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
const cell = (v) => { const s = v === null || v === undefined ? "" : String(v).replace(/\s+/g, " ").trim(); return /[",]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }, csv = (head, rows) => [head, ...rows.map((r) => head.map((h) => r[h]))].map((r) => r.map(cell).join(",")).join("\n") + "\n";
const HEADS = { "purchases.csv": ["date", "kind", "item", "area", "budget", "amount", "currency", "corrected"], "planned.csv": ["date", "item", "amount", "currency"], "budgets.csv": ["budget", "amount", "currency", "period", "period_from", "period_to"], "nights.csv": ["date", "hours"], "calendar.csv": ["start", "end", "title", "all_day"], "open-items.csv": ["since", "item"], "notes.csv": ["date", "area", "what", "note"] };
const isNumber = (f) => f.type === "number" || f.type === "integer", stateField = (def) => def.fields.find((f) => squash(f.name) === "status") ?? (squash(def.name) === "readinglist" ? def.fields.find((f) => f.name === "what") : null), mainField = (def) => def.fields.find((f) => f.required && f.type === "text");
const stateOf = (s) => { const x = String(s ?? "").toLowerCase(); return !x ? "" : /finish|\bdone\b|complet|\bended\b/.test(x) ? "finished" : /drop|gave up|stopp/.test(x) ? "dropped" : /to read|to watch|plan|want|next|later/.test(x) ? "planned" : /reading|watching|begun|start|going/.test(x) ? "ongoing" : "other"; };
const ownDate = (def) => def.fields.find((f) => f.type === "date" && squash(f.column ?? f.name).startsWith("date"));
// a list of his: its columns. A list with a state gets three more: state, newest, and stars for books
function shape(def) { const st = stateField(def), main = mainField(def), fields = def.fields.filter((f) => f !== ownDate(def)); return { st, main, fields, head: ["date", ...fields.map((f) => col(f.name)), ...(st && main ? ["state", "newest", ...(squash(def.name) === "readinglist" ? ["stars"] : [])] : [])] }; }
function listFile(l) {
  const { st, main, fields, head } = shape(l.def), last = new Map(); if (st && main) l.rows.forEach((r, i) => last.set(String(r[main.name] ?? "").toLowerCase(), i));
  return csv(head, l.rows.map((r, i) => ({ date: r.date, ...Object.fromEntries(fields.map((f) => [col(f.name), r[f.name]])), ...(st && main ? { state: stateOf(r[st.name]), newest: last.get(String(r[main.name] ?? "").toLowerCase()) === i ? "yes" : "no", stars: /(\d(?:\.\d)?)\s*(?:\/\s*\d+\s*)?stars?\b/i.exec(Object.values(r).join(" "))?.[1] } : {}) })));
}
function filesOf(d) {
  const f = { "today.txt": d.today + "\n", "purchases.csv": csv(HEADS["purchases.csv"], d.purchases), "planned.csv": csv(HEADS["planned.csv"], d.planned), "budgets.csv": csv(HEADS["budgets.csv"], d.budgets), "nights.csv": csv(HEADS["nights.csv"], d.nights.map((n) => ({ date: n.date, hours: n.value }))), "calendar.csv": csv(HEADS["calendar.csv"], d.calendar), "open-items.csv": csv(HEADS["open-items.csv"], d.open), "notes.csv": csv(HEADS["notes.csv"], d.notes) };
  for (const l of d.lists) f[slug(l.name) + ".csv"] = listFile(l);
  f["units.csv"] = csv(["file", "column", "unit"], d.lists.flatMap((l) => l.def.fields.filter((x) => isNumber(x) && x.unit).map((x) => ({ file: slug(l.name) + ".csv", column: col(x.name), unit: x.unit }))));
  return f;
}
export const exportSet = (bus) => ({ files: filesOf(bus.forPages()) });

// ---- the guide
export function guide(bus) {
  const d = bus.forPages(), clean = (s) => (filter(String(s)).ok ? String(s) : "(name left out)"), lists = d.lists.map((l) => { const s = shape(l.def); return { l, s, file: slug(l.name) + ".csv" }; });
  const say = (f) => `${col(f.name)}${isNumber(f) ? ` (${f.type === "integer" ? "whole number" : "number"}${f.unit ? ", " + f.unit : ""})` : f.type === "choice" ? ` (${f.choices.map(clean).join(", ")})` : f.type === "date" ? " (day)" : ""}`;
  return `# Guide to the data
The files you see are invented. The finished program runs later on files of the same form with other content: other months, names and budgets, more or fewer lines, and some files with only their first line.
These files say how his data looks. Their content says nothing about what he has: which years, months, names or how many. So never tell him that a period or a thing is missing, and never repeat a date or number of these files to him. When he asks for a period (last year), build it for every period that the data of the day holds; the page itself says when nothing is recorded in it. Something cannot be answered only when no file and no column could ever hold it.
Days are YYYY-MM-DD, months YYYY-MM. An empty cell means: not recorded. Never guess it.

- \`today.txt\`: the day to treat as today. Never use the clock of the computer. The current week, month and year are not finished: say so when you compare them.
- \`purchases.csv\`: ${HEADS["purchases.csv"].join(", ")}. What counts now, one line each. date is the day it happened, also when he told it later.
  - A correction is already in the amount (corrected: yes). The wrong amount is not in the file.
  - \`return\`: money that came back on that day, as a negative amount. Adding all lines gives what was spent. It counts in the month of the return.
  - A purchase that was taken back is not in the file at all. The same goes for every other file.
  - currency is DOP, USD or another code. There is no exchange rate: never add two currencies. Give each its own total. DOP is the normal one.
  - budget is the budget it belongs to, or empty. area is health or home. date can be empty: such a line is in the total of all time, in no month; say so on the page.
- \`planned.csv\`: ${HEADS["planned.csv"].join(", ")}. Things to buy later. Not spent.
- \`budgets.csv\`: ${HEADS["budgets.csv"].join(", ")}. The budget as it is today; for a budget per month use the same amount for the months before and say so. period_from and period_to: the days that count now. On the page a budget that is not passed says how much is left, never "over by 0"; "over by" stands only at one that is passed. Leave the over_budget of such a budget out of facts.json.
- \`nights.csv\`: date, hours. date is the day he woke up. A missing day was not recorded. A short night has less than 6 hours.
- \`calendar.csv\`: ${HEADS["calendar.csv"].join(", ")}. Times are YYYY-MM-DD HH:MM.
- \`open-items.csv\`: since, item. To do, without a day.
- \`notes.csv\`: ${HEADS["notes.csv"].join(", ")}. Short remarks, such as a pain.
- \`units.csv\`: file, column, unit. The unit of every number column. Read it, do not type a unit into the program.

His lists, one file each. Every line has a date, the day it happened. An empty date: he named no day ("months ago"); such a line counts in all time and in no month:
${lists.map(({ l, s, file }) => `- \`${file}\` (${clean(l.name)}): ${s.fields.map(say).map(clean).join(", ")}${s.st && s.main ? `, state (planned, ongoing, finished, dropped, other), newest (yes, no)${s.head.includes("stars") ? ", stars (number)" : ""}` : ""}`).join("\n")}
In a list with \`state\`, one thing can have several lines, one for each step. The line with newest = yes says how it is now.
Text is as he wrote it: \`bench\` and \`bench press\` can be the same.

## Names for facts.json
period is a month (2026-05), a day, a year or \`all\`. group is written as here, in small letters.
| measure | meaning | period | group |
|---|---|---|---|
| spent | purchases less returns | day, month, year, all | \`dop\`, or \`dop/<budget>\`, or \`dop/no budget\` (the same with \`usd\`) |
| purchases | how many purchases, without returns | the same | the same |
| budget, budget_spent, over_budget | the budget, what is spent of it, how much it is passed (0 when it is not) | \`now\`; for a budget per month also a month | the budget |
| hours_slept | average hours of the recorded nights | month, year, all | all |
| nights, short_nights | how many nights are recorded, how many had less than 6 hours | month, year, all | all |
| workouts, training_days | lines in workout-tracker.csv, days with at least one | month, year, all | all |
| trained_after_short_night, trained_after_other_night | percent of these nights with a workout on that same date | month, year, all | all |
| appointments | lines in calendar.csv, by start | day, month, year, all | all |
| records | lines in one of his lists | month, year, all | the file without .csv, as \`reading-list\` |
| in_state | things whose newest line has this state | all | \`reading-list/finished\` |
| total, average, lowest, highest, last | of a number column, only lines that have it; last is the value of the last line that has one | month, year, all | \`body-measurements/weight\` |

You may show other numbers and give them your own names.
`;
}

// ---- the invented samples
const rnd = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const add = (d, n) => new Date(Date.parse(d + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const SETS = [
  { today: "2028-05-17", days: 510, buys: 210, budgets: [["snacks", 1100, "DOP", "month"], ["taxi rides", 1300, "DOP", "month"], ["garden", 60, "USD", "month"], ["bread", 700, "DOP", "week"]], items: ["popcorn", "taxi to the lake", "seeds", "rye bread", "paint brush", "radio", "umbrella", "crackers", "taxi home", "garden hose", "board game", "candles"], nights: 0.75, train: 0.45, fill: 1, seedName: 0 },
  { today: "2031-02-09", days: 75, buys: 34, budgets: [["cinema", 900, "DOP", "month"], ["gifts, big and small", 12000, "DOP", "year"]], items: ["cinema ticket", "scarf for Nadia", "gift box", "lamp oil", "kite", "\u00f1ame"], nights: 0.4, train: 0.25, fill: 0.5, seedName: 3 },
  { today: "2029-01-01", days: 1, buys: 1, budgets: [], items: ["string"], nights: 0, train: 0, fill: 0, seedName: 1 }];
const WORDS = { exercise: ["rope jumping", "rowing", "squat", "bench press", "climbing"], title: ["The Paper Boat", "Night Trains", "A Field of Clocks", "Salt Roads", "The Ninth Lamp", "Glass Harbor"], show: ["Tin Moon", "Harbor Nine", "The Quiet Row", "Double Tide"], author: ["Ines Calder", "Tomas Reyl", "Mara Venn"], dog: ["Pixel", "Tofu"], plant: ["basil", "ivy", "aloe"], vehicle: ["blue van", "scooter"], work: ["oil change", "new tires", "brake check"], brand: ["Norrvik", "Palma"], what: ["to read", "reading", "finished", "finished, 4 stars"], "muscle group": ["legs", "back", "chest"] };
const RANGE = { weight: [40, 95], waist: [80, 95], duration: [15, 80], distance: [2, 14], sets: [2, 5], reps: [5, 15], rpe: [5, 9], pulse: [52, 75], "body fat": [14, 24], cost: [300, 6000], km: [41000, 48000], season: [1, 4], episode: [1, 12], rating: [5, 10], amount: [400, 9000], height: [165, 185], bmi: [21, 27] };
const kg = (unit) => (unit === "lb" ? 2.2 : unit === "in" ? 0.39 : unit === "mi" ? 0.62 : 1);
export function sampleSet(bus, which = 0) {
  const S = SETS[which], r = rnd(7100 + which), pick = (l) => l[Math.floor(r() * l.length)], defs = bus.forPages().lists.map((l) => ({ name: l.name, owner: l.owner, def: l.def })), day = () => add(S.today, -Math.floor(r() * S.days));
  const purchases = Array.from({ length: S.buys }, () => { const item = pick(S.items), usd = S.buys > 40 && r() < 0.2, b = S.budgets.find(([n]) => item.split(" ").some((w) => n.split(/\W+/).includes(w)) || (n === "snacks" && /popcorn|crackers/.test(item)) || (n === "garden" && /seeds|garden/.test(item)) || (/^gifts/.test(n) && /gift|scarf/.test(item))), cur = b ? b[2] : usd ? "USD" : "DOP", amount = Math.round((cur === "USD" ? 4 + r() * 60 : 90 + r() * 1400) * 100) / 100; return { date: S.buys > 40 && r() < 0.02 ? "" : day(), kind: "purchase", item, area: r() < 0.2 ? "health" : "home", budget: b?.[0] ?? "", amount, currency: cur, corrected: r() < 0.1 ? "yes" : "no" }; }).sort((a, b) => (a.date < b.date ? -1 : 1));
  for (const p of purchases.filter((x, i) => i % 17 === 5 && x.date)) { const back = add(p.date, 6); if (back <= S.today) purchases.push({ ...p, date: back, kind: "return", amount: -p.amount, corrected: "no" }); }
  purchases.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const m = S.today.slice(0, 8), last = new Date(Date.UTC(+S.today.slice(0, 4), +S.today.slice(5, 7), 0)).toISOString().slice(0, 10), P = { week: [add(S.today, -6), S.today], month: [m + "01", last], year: [S.today.slice(0, 5) + "01-01", S.today.slice(0, 5) + "12-31"] };
  const days = Array.from({ length: S.days }, (_, i) => add(S.today, i - S.days + 1)), nights = days.filter(() => r() < S.nights).map((date) => ({ date, value: Math.round((3.5 + r() * 5.5) * 4) / 4 }));
  const lists = defs.map(({ name, owner, def }, k) => {
    const isWork = squash(name) === "workouttracker", n = !S.fill || (S.fill < 1 && k % 2 && !isWork) ? 0 : isWork ? 0 : S.fill === 1 ? 20 + Math.floor(r() * 16) : 3 + Math.floor(r() * 5), at = isWork ? days.filter(() => r() < S.train).flatMap((d) => (r() < 0.15 ? [d, d] : [d])) : Array.from({ length: n }, day).sort(), main = mainField(def);
    const rows = at.map((date) => ({ date, ...Object.fromEntries(def.fields.filter((f) => f !== ownDate(def)).map((f) => { if (!f.required && f.default === undefined && r() < 0.35) return [f.name, null]; if (isNumber(f)) { const [a, b] = RANGE[f.name.toLowerCase()] ?? [1, 50], v = (a + r() * (b - a)) * kg(f.unit); return [f.name, f.type === "integer" ? Math.round(v) : Math.round(v * 10) / 10]; } if (f.type === "choice") return [f.name, pick(f.choices)]; if (f.type === "date") return [f.name, add(date, 90)]; const w = f.name === "what" && squash(name) !== "readinglist" ? null : WORDS[f.name]; return [f.name, w ? pick(w) : f === main ? pick(["alpha", "beta", "gamma", "delta"]) + " " + f.name.split(" ")[0] : `${pick(["blue", "round", "slow", "new"])} ${pick(["one", "part", "note, short"])}`]; })) }));
    if (S.fill === 1 && rows.length && stateField(def)) rows[0].date = "";   // he read it "months ago"
    return { name, owner, def, rows };
  });
  const calendar = S.fill ? Array.from({ length: S.fill === 1 ? 24 : 6 }, () => { const d = add(S.today, Math.floor(r() * 50) - 25), h = 8 + Math.floor(r() * 10), all = r() < 0.15; return { start: `${d} ${all ? "00:00" : String(h).padStart(2, "0") + ":00"}`, end: all ? `${add(d, 1)} 00:00` : `${d} ${String(h + 1).padStart(2, "0")}:00`, title: pick(["Choir", "Eye test", "Lunch with Nadia", "Team call", "Kite club", "Bank"]), all_day: all ? "yes" : "no" }; }).sort((a, b) => (a.start < b.start ? -1 : 1)) : [];
  return { files: filesOf({ today: S.today, purchases, planned: S.fill ? [{ date: day(), item: "tent pegs", amount: 450, currency: "DOP" }, { date: day(), item: "small drum", amount: 80, currency: "USD" }] : [], budgets: S.budgets.map(([budget, amount, currency, period]) => ({ budget, amount, currency, period, period_from: P[period][0], period_to: P[period][1] })), nights, calendar, open: S.fill ? [{ since: day(), item: "call the plumber" }, { since: day(), item: "renew the library card" }] : [], lists, notes: S.fill ? Array.from({ length: S.fill === 1 ? 9 : 2 }, () => ({ date: day(), area: r() < 0.7 ? "health" : "home", what: pick(["left ankle pain", "headache", "new curtains"]), note: pick(["hurts a little", "since the morning", "looks good"]) })).sort((a, b) => (a.date < b.date ? -1 : 1)) : [] }) };
}
