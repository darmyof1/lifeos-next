// B14: reactions that only PROPOSE. A list (a config file) says which agent is woken for which alert kind; limits: at most 3 reaction messages a day,
// none between 22:00 and 07:00 (AST; kept for the morning), no reaction to a reaction. Nothing here changes a record, a budget or the calendar.
import fs from "node:fs";

export const DEFAULTS = {
  max_per_day: 3, quiet: ["22:00", "07:00"],
  alerts: {
    "sleep.low": { wake: "cos", task: "The CEO slept only {hours} hours. Propose ONE lighter day, and begin your answer with the words \"A lighter day:\" then what to move, shorten or drop today or tomorrow, from the calendar you hold (when nothing is booked, say so and suggest keeping the day light). Change nothing: answer with the proposal in at most three sentences." },
    "budget.passed": { wake: "cfo", task: "The CEO's budget \"{budget}\" ({amount} {currency} per {period}) is passed: {spent} {currency} is spent so far. Tell the CEO in at most two sentences, in plain words, what he should know. Change nothing." },
    "calendar.conflict": { wake: "cos", task: "A calendar conflict: {summary}. Propose the nearest free times in at most two sentences. Change nothing." },
  },
};
export function loadReactions(file) {
  try { if (file && fs.existsSync(file)) { const j = JSON.parse(fs.readFileSync(file, "utf8")); return { ...DEFAULTS, ...j, alerts: { ...(j.alerts ?? {}) } }; } } catch { /* a damaged file means the safe defaults */ }
  return DEFAULTS;
}
const AST = 4 * 3600 * 1000;
export const astDay = (t) => new Date(t - AST).toISOString().slice(0, 10);
const minutes = (hhmm) => { const [h, m] = String(hhmm).split(":").map(Number); return h * 60 + (m || 0); };
export function isQuiet(t, quiet) { const d = new Date(t - AST), m = d.getUTCHours() * 60 + d.getUTCMinutes(), a = minutes(quiet[0]), b = minutes(quiet[1]); return a > b ? m >= a || m < b : m >= a && m < b; }
export const fill = (task, vars) => String(task).replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? String(vars[k]) : "?"));
