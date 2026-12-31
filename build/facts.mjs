// The second way of counting (handover 71): every number of facts.json that has a name in the data guide is worked out again here, from the files alone.
// Used by both halves: the Builder on its invented samples, Records on the real copy. No packages.
import { pathToFileURL } from "node:url";
import fs from "node:fs";
import path from "node:path";

export function parseCsv(text) {   // [{column: text}]
  const rows = []; let row = [], cell = "", q = false; const s = String(text ?? "").replace(/\r\n/g, "\n");
  for (let i = 0; i < s.length; i++) { const c = s[i]; if (q) { if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; } else if (c === '"') q = true; else if (c === ",") { row.push(cell); cell = ""; } else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; } else cell += c; }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head = [], ...rest] = rows.filter((r) => r.some((x) => x !== "")); return Object.assign(rest.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""]))), { head });
}
const low = (x) => String(x ?? "").trim().toLowerCase(), sum = (l) => l.reduce((a, x) => a + x, 0), avg = (l) => (l.length ? sum(l) / l.length : null), r2 = (x) => (x === null ? null : Math.round((x + Number.EPSILON) * 100) / 100);
const CORE = new Set(["purchases.csv", "planned.csv", "budgets.csv", "nights.csv", "calendar.csv", "open-items.csv", "notes.csv", "units.csv"]);

// files: { name: text }. Returns value(measure, period, group): a number, or null when it is not a name of the guide or has no value
export function counter(files) {
  const t = Object.fromEntries(Object.entries(files).filter(([n]) => n.endsWith(".csv")).map(([n, x]) => [n, parseCsv(x)])), buys = t["purchases.csv"] ?? [], budgets = t["budgets.csv"] ?? [], nights = t["nights.csv"] ?? [], work = t["workout-tracker.csv"] ?? [];
  const inP = (p) => (d) => p === "all" || (d && d.startsWith(p)), okP = (p) => p === "all" || /^\d{4}(-\d{2}(-\d{2})?)?$/.test(p), currencies = new Set(buys.map((b) => low(b.currency)).filter(Boolean)), trained = new Set(work.map((w) => w.date));
  const money = (p, g, kinds) => { const [cur, ...b] = g.split("/"), name = b.join("/"); if (!currencies.has(cur) || (name && name !== "no budget" && !budgets.some((x) => low(x.budget) === name) && !buys.some((x) => low(x.budget) === name))) return null; return buys.filter((x) => low(x.currency) === cur && inP(p)(x.date) && (!name || low(x.budget) === (name === "no budget" ? "" : name)) && kinds.includes(x.kind)); };
  const budget = (p, g) => { const b = budgets.find((x) => low(x.budget) === g); if (!b || !(p === "now" || (b.period === "month" && /^\d{4}-\d{2}$/.test(p)))) return null; const spent = sum(buys.filter((x) => x.currency === b.currency && low(x.budget) === g && (p === "now" ? x.date >= b.period_from && x.date <= b.period_to : x.date.startsWith(p))).map((x) => Number(x.amount))); return { amount: Number(b.amount), spent }; };
  const after = (p, short) => { const l = nights.filter((n) => inP(p)(n.date) && (Number(n.hours) < 6) === short); return l.length ? 100 * l.filter((n) => trained.has(n.date)).length / l.length : null; };
  const list = (g) => { const [f, ...rest] = g.split("/"), n = f + ".csv"; return t[n] && !CORE.has(n) ? { rows: t[n], what: rest.join("/") } : null; };
  const column = (p, g) => { const l = list(g), c = l?.rows.head.find((h) => low(h) === l.what); return c ? l.rows.filter((r) => inP(p)(r.date) && r[c] !== "" && Number.isFinite(Number(r[c]))).map((r) => Number(r[c])) : null; };
  const M = {
    spent: (p, g) => { const l = money(p, g, ["purchase", "return"]); return l && sum(l.map((x) => Number(x.amount))); }, purchases: (p, g) => money(p, g, ["purchase"])?.length ?? null,
    budget: (p, g) => budget(p, g)?.amount ?? null, budget_spent: (p, g) => budget(p, g)?.spent ?? null, over_budget: (p, g) => { const b = budget(p, g); return b && Math.max(0, b.spent - b.amount); },
    hours_slept: (p) => avg(nights.filter((n) => inP(p)(n.date)).map((n) => Number(n.hours))), nights: (p) => nights.filter((n) => inP(p)(n.date)).length, short_nights: (p) => nights.filter((n) => inP(p)(n.date) && Number(n.hours) < 6).length,
    workouts: (p) => work.filter((w) => inP(p)(w.date)).length, training_days: (p) => new Set(work.filter((w) => inP(p)(w.date)).map((w) => w.date)).size, trained_after_short_night: (p) => after(p, true), trained_after_other_night: (p) => after(p, false),
    records: (p, g) => { const l = list(g); return l && !l.what ? l.rows.filter((r) => inP(p)(r.date)).length : null; }, appointments: (p) => (t["calendar.csv"] ?? []).filter((e) => inP(p)(e.start)).length,
    in_state: (p, g) => { const l = list(g); return l && l.rows.head.includes("state") && p === "all" ? l.rows.filter((r) => r.newest === "yes" && low(r.state) === l.what).length : null; },
    total: (p, g) => { const c = column(p, g); return c && sum(c); }, average: (p, g) => { const c = column(p, g); return c && avg(c); }, lowest: (p, g) => { const c = column(p, g); return c?.length ? Math.min(...c) : null; }, highest: (p, g) => { const c = column(p, g); return c?.length ? Math.max(...c) : null; }, last: (p, g) => column(p, g)?.at(-1) ?? null,
  }, ALONE = new Set(["hours_slept", "nights", "short_nights", "workouts", "training_days", "trained_after_short_night", "trained_after_other_night", "appointments"]);
  return (measure, period, group) => { const m = low(measure), p = low(period), g = low(group), f = Object.hasOwn(M, m) ? M[m] : null; if (!f || (ALONE.has(m) && g !== "all") || !(okP(p) || (p === "now" && /^(?:budget|over_budget)/.test(m)))) return null; const v = f(p, g); return v === null || v === undefined || !Number.isFinite(v) ? null : r2(v); };
}
const near = (m, a, b) => Math.abs(a - b) <= (/^trained_/.test(m) ? 0.6 : /^(?:hours_slept|average)$/.test(m) ? 0.06 : 0.011);
// facts: what the program wrote. Returns { checked, own, wrong: [{ measure, by: "month"|"all"|..., value, right }], problems: [] }
export function compare(facts, files) {
  const out = { checked: 0, own: 0, wrong: [], problems: [] }; if (!Array.isArray(facts)) return { ...out, problems: ["facts.json is not a list"] }; const value = counter(files);
  for (const f of facts) {
    if (!f || typeof f !== "object" || typeof f.measure !== "string" || typeof f.value !== "number" || !Number.isFinite(f.value)) { if (!out.problems.length) out.problems.push("a line of facts.json has the wrong form"); continue; }
    const right = value(f.measure, f.period ?? "all", f.group ?? "all"); if (right === null) { out.own += 1; continue; }
    out.checked += 1; if (!near(low(f.measure), f.value, right)) out.wrong.push({ measure: low(f.measure), period: String(f.period), group: String(f.group), value: f.value, right });
  }
  return out;
}
export function readFolder(dir) { return Object.fromEntries(fs.readdirSync(dir).filter((n) => /\.(csv|txt)$/.test(n)).map((n) => [n, fs.readFileSync(path.join(dir, n), "utf8")])); }

// ---- the page itself: it must stand alone. Returns the problems, without a word of the page
export const CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; sandbox";
export function pageProblems(html) {
  const s = String(html ?? ""), out = []; if (!/<html|<body|<!doctype/i.test(s) || s.length < 200) out.push("index.html is no page");
  if (/<script\b|\son\w+\s*=|javascript:/i.test(s)) out.push("the page has JavaScript"); if (/<(?:iframe|object|embed|form|link|base|frame|applet)\b|http-equiv\s*=\s*["']?\s*refresh/i.test(s)) out.push("the page has a part that is not allowed (link, iframe, form, refresh)");
  if (/(?:src|href|action|srcset|poster|data)\s*=\s*["']?\s*(?!#|data:|["'>\s])[^"'>\s]/i.test(s.replace(/\s(?:data-[\w-]+)\s*=/g, " x=")) || /url\(\s*["']?\s*(?!data:|#)[^)"'\s]/i.test(s) || /@import/i.test(s)) out.push("the page loads or links something from outside");
  return out;
}
// The one style (handover 72). The program writes the mark; code puts the style there, so it is always the same text. free: he asked for another look
export const STYLE_MARK = "/*STYLE*/", fillStyle = (html, css) => (css ? String(html).replace(STYLE_MARK, () => css.trim()) : html);
export function styleProblems(html, css, free = false) {
  if (!css) return []; const s = String(html).replace(/\r\n/g, "\n"), all = [...s.matchAll(/<style[^>]*>([\s\S]*?)<\/style\s*>/gi)].map((m) => m[1]).join("\n"); if (!all.includes(css.trim())) return ["the house style is not in the page unchanged"]; if (free) return [];
  const own = all.replace(css.trim(), "").replace(/\/\*[\s\S]*?\*\//g, ""), body = s.replace(/<style[\s\S]*?<\/style\s*>/gi, ""), out = [], color = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(|\b(?:color|background(?:-color)?|fill|stroke|border(?:-\w+)*)\s*[:=]\s*["']?[^;"'}]*\b(?:red|green|blue|orange|yellow|purple|pink|black|white|gr[ae]y|brown|teal|navy|gold|silver|crimson|tomato)\b/i, letters = /\bfont(?:-family)?\s*:/i;
  if (Math.max(own.split("\n").filter((l) => l.trim()).length, (own.match(/\}/g) ?? []).length) > 15) out.push("the page has more than 15 lines of its own style");
  const inline = [...body.matchAll(/\s(?:style|fill|stroke|color|bgcolor)\s*=\s*("[^"]*"|'[^']*')/gi)].map((m) => m[0]).join("\n"); if (color.test(own) || color.test(inline)) out.push("the page has colors of its own"); if (letters.test(own) || letters.test(inline)) out.push("the page has letters of its own"); if (/word-break\s*:\s*break-all|text-overflow\s*:/i.test(own + inline)) out.push("the page cuts words"); return out;
}
export const partsOf = (html) => [...String(html).matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/gi)].map((m) => m[1].replace(/<[^>]+>/g, "").trim());
export const titleOfPage = (html) => (/<title[^>]*>([^<]{1,200})/i.exec(html)?.[1] ?? "").replace(/&amp;/g, "&").replace(/&#?\w+;/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
// every number of facts.json must be readable in the page (rounded is fine)
export function notOnPage(facts, html) {
  const text = String(html).replace(/<(style|title)\b[\s\S]*?<\/\1\s*>|<!--[\s\S]*?-->/gi, " ").replace(/<[^>]*>/g, " ").replace(/&nbsp;|\u00a0|\u202f/g, " ").replace(/\u2212|&minus;/g, "-"), nums = [...text.matchAll(/\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?/g)].map((m) => { const x = m[0].replace(/,/g, ""); return [Number(x), (x.split(".")[1] ?? "").length]; });
  return (Array.isArray(facts) ? facts : []).filter((f) => typeof f?.value === "number" && !nums.some(([v, d]) => Math.abs(Math.abs(f.value) - v) <= 0.5 * 10 ** -d + 1e-9));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) { const [data, facts] = process.argv.slice(2), r = compare(JSON.parse(fs.readFileSync(facts, "utf8")), readFolder(data)); console.log(JSON.stringify(r, null, 1)); process.exit(r.wrong.length || r.problems.length ? 1 : 0); }
