// B14: reactions that only PROPOSE. A list (a config file) says which agent is woken for which alert kind; limits: at most 3 reaction messages a day,
// none between 22:00 and 07:00 (AST; kept for the morning), no reaction to a reaction. Nothing here changes a record, a budget or the calendar.
import fs from "node:fs";

// The wording lives in ONE place: reactions.default.json next to src/. The code reads it; the installer copies it to reactions.json; driftOf() names every alert whose installed text differs.
export const DEFAULTS = JSON.parse(fs.readFileSync(new URL("../reactions.default.json", import.meta.url), "utf8"));
export function driftOf(file) {
  try { if (!file || !fs.existsSync(file)) return []; const j = JSON.parse(fs.readFileSync(file, "utf8")); return Object.keys(DEFAULTS.alerts).filter((k) => JSON.stringify(j.alerts?.[k] ?? null) !== JSON.stringify(DEFAULTS.alerts[k])); }
  catch { return ["unreadable"]; }
}
export function loadReactions(file) {
  try { if (file && fs.existsSync(file)) { const j = JSON.parse(fs.readFileSync(file, "utf8")); return { ...DEFAULTS, ...j, alerts: { ...(j.alerts ?? {}) } }; } } catch { /* a damaged file means the safe defaults */ }
  return DEFAULTS;
}
const AST = 4 * 3600 * 1000;
export const astDay = (t) => new Date(t - AST).toISOString().slice(0, 10);
const minutes = (hhmm) => { const [h, m] = String(hhmm).split(":").map(Number); return h * 60 + (m || 0); };
export function isQuiet(t, quiet) { const d = new Date(t - AST), m = d.getUTCHours() * 60 + d.getUTCMinutes(), a = minutes(quiet[0]), b = minutes(quiet[1]); return a > b ? m >= a || m < b : m >= a && m < b; }
export const fill = (task, vars) => String(task).replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? String(vars[k]) : "?"));
