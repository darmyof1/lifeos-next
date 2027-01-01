// Taking a record back and putting it back (handover 65, part 2). A new line ("taken back") that names the old one; the old line stays. What is taken back counts nowhere:
// the store leaves it out of every search (store.gone), so totals, averages, the week, ideas and answers need no rule of their own.
// Named and exactly one fits: at once. A guess, or more than one: he is asked. Code decides this from HIS words; what the model picked is only a hint.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { daysSaid } from "./when.js";
import { MANY } from "./ceo.js";
import { describe } from "./say.js";
import { splitColumns } from "./writers.js";

export const KEEPS = ["record.logged", "purchase.recorded", "budget.set", "owner.changed", "topic.created", "topic.field_added", "calendar.requested", "record.takenback"];   // what a message of his can save
const NAMED = ["record.logged", "purchase.recorded", "budget.set", "imported.purchase", "imported.budget", "imported.record", "imported.text"];
export const looseId = (agent, file, line) => "line-" + createHash("sha256").update(`${agent}/${file}\n${line}`).digest("hex").slice(0, 12);   // a line that stood in a file before the new system and was not imported
const fold = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const one = (w) => (w.length > 3 && !/\d/.test(w) ? w.replace(/(?:ies|y)$/, "i").replace(/(?<=\w{3})(?:es|s)$/, "") : w);
const tokens = (s) => (fold(s).replace(/(?<=\d),(?=\d{3})/g, "").match(/\d+(?:\.\d+)?|[\p{L}]+/gu) ?? []).map(one);
const FILL = new Set(tokens("a an the my mine your our this that these those it its is was were be been am are of from for to in on at with about and or but no not dont do does did didnt doesnt isnt wasnt never please hey ok okay sorry oops i me you he we they can could would will want need just all every everything each any entry entries record records recording line lines item items thing things stuff one ones old older last latest newest recent most remove delete erase undo forget cancel clear drop scratch take taken back put bring restore again mistake wrong error false true happen happened save saved said wrote write noted note notes list lists logged log purchases history days day date time s t ve re m ll"));
export const ORDER = /\b(remove|delete|erase|undo|forget|cancel|clear|drop|scratch|take\b.{0,40}\bback|mistake|wrong|never happened|did(?:n'?t| not) happen|not true|is(?:n'?t| not) true|by accident|quita|borra|elimina)\b/i, BACK = /\b(put|bring|take)\b.{0,60}\bback\b|\b(restore|undo|bring back|put back)\b/i;
const HESITATES = /\b(should i|what happens|how (?:do|can) i|if i|maybe|don'?t (?:remove|delete|erase|forget|take)|do not (?:remove|delete|erase|forget|take))\b/i;
const cells = (l) => l.replace(/^\s*[-|]\s*/, "").split("|").map((x) => x.trim()).filter((x) => x && !/^[—-]$|^(?:run|event|msg|bus|seed|follows|reason)[-:]|\bseed-|^[a-z]+-\d{8}-/i.test(x));
const HOURS = 4 * 3600000, astDay = (ts) => new Date(ts - HOURS).toISOString().slice(0, 10);

// Which of these options do his words mean? Every word of his that is no filler must fit; the days he names count too.
export function match(message, options, today) {
  const said = daysSaid(`${message} (was)`, today), named = said.named && !/\b(last|next) (?:night|one|entry)\b/i.test(message);
  let s = fold(message); if (said.named) s = s.replace(/\d{4}-\d\d-\d\d/g, " ").replace(/\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:st|nd|rd|th)?\b|\b\d{1,2}(?:st|nd|rd|th)?\s+(?:of\s+)?(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*|\b\d{1,2}(?:st|nd|rd|th)\b|\b(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*day\b|\b(?:today|yesterday|tomorrow|tonight|this morning|ago|last week)\b/g, " ");
  const words = [...new Set(tokens(s.replace(/\b(?:first|second|third)\b/g, " ")))].filter((w) => !FILL.has(w)); let pool = options; if (named) { const p = options.filter((o) => said.days.has(o.date)); if (p.length) pool = p; else return { words, fits: [], best: [], days: true }; }
  const scored = pool.map((o) => [o, words.filter((w) => o.words.has(w)).length]), top = Math.max(0, ...scored.map((x) => x[1]));
  return { words, days: named, fits: words.length || named ? scored.filter((x) => x[1] === words.length).map((x) => x[0]) : [], best: top ? scored.filter((x) => x[1] === top).map((x) => x[0]) : [] };
}
match.words = (...t) => new Set(t.flatMap(tokens));
// "the second", "the 700 one", "January 5", "both": one of the few he was just shown. Returns the options he means, or null.
export function pick(message, options, today) {
  const t = fold(message).trim(); if (!t || t.endsWith("?") || t.split(/\s+/).length > 7) return null; if (/^(?:both|all(?: of (?:them|these))?|all (?:two|three|four|five))(?: please)?[.!]*$/.test(t)) return options;
  const nth = [/\b(?:the )?(?:first|1st)\b/, /\b(?:the )?(?:second|2nd)\b/, /\b(?:the )?(?:third|3rd)\b/].findIndex((re) => re.test(t)); if (nth >= 0 && options[nth] && !/\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/.test(t)) return [options[nth]]; if (/\b(?:last|latest|newest)(?: one)?\b/.test(t)) return [options.at(-1)];
  const m = match(message, options, today); return m.fits.length === 1 && (m.words.length || m.days) ? m.fits : null;
}

export function createTakeBack({ store, root, topics, allRows, writable, now }) {
  const kept = (e) => e.state === "done", row = (r) => ({ ...r, fields: JSON.parse(r.fields_json) });
  const amountNow = (e) => store.search({ item: e.item, type: "purchase.recorded", status: "corrected", named: true, limit: 1000 }).filter((x) => kept(x) && x.follows === e.id).sort((a, b) => a.seq - b.seq).pop()?.fields ?? e.fields;
  const dateOf = (e) => (e.type.startsWith("imported.") ? e.fields.date ?? null : astDay(e.ts)), dated = (text, d) => (d && !text.includes(d) ? `${text} (${d})` : text);
  // a record in his words, without codes
  function whatOf(e) {
    if (/purchase/.test(e.type)) { const f = e.status === "paid" ? amountNow(e) : e.fields; return dated(`${e.item}, ${f.amount} ${f.currency ?? "(currency not recorded)"}${e.status === "paid" ? "" : ", " + e.status}`, dateOf(e)); }
    if (e.type.startsWith("imported.")) return dated(cells(e.fields.sources?.[0]?.text ?? e.item ?? "").slice(0, 5).filter((x) => x !== e.fields.date).join(", ").slice(0, 160) || String(e.item), e.fields.date);
    return dated(describe(e).replace(/^new topic (.*?) with .*$/s, "the list $1").replace(/^new field (.*?) in /, "the field $1 in "), dateOf(e));
  }
  const looseText = (r) => dated((r.file.endsWith(".csv") ? r.line.split(",").map((x) => x.replace(/^"|"$/g, "").trim()).filter((x) => x && !/seed-|bus-/.test(x)) : cells(r.line)).filter((x) => x !== r.date).slice(0, 5).join(", ").slice(0, 160), r.date);
  const wordsFor = (...t) => new Set(t.flatMap(tokens)), kindWords = (e, text) => [/purchase/.test(e.type) ? "purchase" : "", /budget/.test(e.type) ? "budget" : "", /\b(sleep|slept|night)\b/i.test(text) ? "sleep slept night hours" : "", e.fields?.topic ?? ""];
  // everything he can name: visible records, or (back) those that were taken back
  function things(back = false, mine = new Set()) {   // mine: what this same message did already, before it was stopped
    const gone = store.gone(), own = store.takenBack(), out = [];
    const all = store.db.prepare(`select * from events where state = 'done' and type in (${NAMED.map(() => "?").join(",")}) order by ts, seq`).all(...NAMED).map(row), followed = new Set(all.filter((e) => e.status === "paid" && !gone.has(e.id)).map((e) => e.follows));
    for (const e of all) {
      if (!mine.has(e.id) && (back ? !own.has(e.id) : gone.has(e.id))) continue; if (/purchase/.test(e.type) && (!["paid", "planned"].includes(e.status) || (e.status === "planned" && followed.has(e.id)))) continue;
      const text = whatOf(e); out.push({ id: e.id, date: dateOf(e), text, words: wordsFor(text, e.item, e.fields.note, JSON.stringify(e.fields.data ?? ""), ...kindWords(e, `${e.item} ${text}`)) });
    }
    if (!back) for (const r of allRows()) { if (!r.loose || r.agent === "cos" || r.agent === "coo" || r.file === "topics.md" || !/\d{4}-\d\d-\d\d/.test(r.line)) continue; const text = looseText(r); out.push({ id: r.event_id, date: r.date, text, words: wordsFor(text, r.file.replace(/[-.]|md$|csv$/g, " "), ...kindWords({ type: "" }, text)) }); }
    else for (const [id, e] of own) if (id.startsWith("line-")) out.push({ id, date: e.fields.date ?? null, text: e.fields.what, words: wordsFor(e.fields.what) });
    for (const id of mine) if (id.startsWith("line-")) { const t = describeTarget(id); if (t) out.push({ id, date: t.date, text: t.what, words: wordsFor(t.what) }); }
    const seen = new Set(); return out.filter((x) => !seen.has(x.id) && seen.add(x.id)).sort((a, b) => ((a.date ?? "") < (b.date ?? "") ? -1 : (a.date ?? "") > (b.date ?? "") ? 1 : 0));
  }
  // what the new line needs: the words for him, and the files where the old line stands
  function describeTarget(id) {
    const at = (agent, file) => { const t = topics(agent).find((x) => x.file === file); return { agent, file, ...(t?.columns ? { columns: t.columns, csv: !!t.csv } : {}) }; };
    if (id.startsWith("line-")) { const was = store.takenBack().get(id); if (was) return { item: was.item, what: was.fields.what, date: was.fields.date, where: was.fields.where }; const r = allRows().find((x) => x.event_id === id); return r ? { item: looseText(r).split(",")[0].replace(/ \(.*$/, "").slice(0, 80), what: looseText(r), date: r.date, where: [at(r.agent, r.file)] } : null; }
    const e = store.get(id); if (!e || e.state !== "done" || e.type === "calendar.requested" || e.type === "imported.calendar" || e.type === "record.takenback") return null; const f = e.fields; let where;
    if (e.type.startsWith("imported.")) where = (f.sources ?? []).map((s) => [s.file.split("/")[0], s.file.split("/").slice(1).join("/")]).filter(([a, b]) => writable(b) && fs.existsSync(path.join(root, a, "state", b))).map(([a, b]) => at(a, b));
    else where = store.writesOf(id).filter((w) => w.tag !== ".h" && w.agent !== "cos").map((w) => (w.tag === "" && f.file === w.file && f.columns && e.type !== "topic.created" ? { agent: w.agent, file: w.file, columns: f.columns, csv: !!f.csv } : { agent: w.agent, file: w.file }));
    where = where.filter((w, i, a) => a.findIndex((x) => x.agent === w.agent && x.file === w.file) === i); if (!where.length) where = [{ agent: f.owner && f.owner !== "cfo" ? f.owner : "clo", file: f.owner === "cho" ? "health-plan.md" : "lifestyle.md" }];
    return { item: e.item ?? "record", what: whatOf(e), date: dateOf(e), where, old: f.old_id };
  }
  const line = (l) => l.map((x) => x.text).join(" or ");
  // His words decide. Returns { ids } (do it), { confirm: id }, { which: [options] }, { all: [options] }, { already: what } or { error }.
  function decide(message, { follows, item, request }, back) {
    const text = String(message ?? "").replace(/[’]/g, "'"), today = astDay(now()); if (!(back ? BACK : ORDER).test(text)) return { error: "he did not ask to take anything back: publish nothing for this and answer his message", quiet: true };
    const mine = new Set(request ? store.db.prepare("select follows from events where type = 'record.takenback' and request_id = ? and status = ?").all(request, back ? "put back" : "taken back").map((r) => r.follows) : []), pool = things(back, mine), hint = pool.find((x) => x.id === follows) ?? null, itemWords = tokens(item ?? "").filter((w) => !FILL.has(w)), hinted = (x) => (hint ? x.id === hint.id : itemWords.length > 0 && itemWords.every((w) => x.words.has(w)));
    const wait = HESITATES.test(text), whole = match(text, pool, today), many = MANY.test(text) && !/\b(?:at|after) all\b/i.test(text);
    if (many) { const l = whole.fits.length ? whole.fits : whole.words.length ? whole.best : []; if (!l.length) return whole.words.length || whole.days ? { error: "no record fits his words" } : { error: "say which kind of records" }; if (l.length > 40) return { error: `${l.length} records fit: say which days` }; return l.length === 1 && !wait ? { ids: [l[0].id] } : { all: l }; }
    let fits = whole.fits; if (fits.length > 1 && /\b(last|latest|newest|most recent)\b/i.test(text)) fits = [fits.at(-1)];
    if (fits.length !== 1) { const parts = text.split(/[,;.!\n]+|\band\b/i).map((c) => match(c, pool, today)).filter((m) => m.words.length && m.fits.length === 1).map((m) => m.fits[0]), mine = parts.filter(hinted); if (parts.length > 1 && mine.length === 1) fits = mine; }   // "remove the tea and the rice": one call for each
    if (fits.length === 1) return wait ? { confirm: fits[0] } : { ids: [fits[0].id] };
    if (fits.length > 1) return { which: fits.slice(-5) };
    const other = match(text, things(!back), today); if (other.fits.length && other.words.length) return { already: other.fits.at(-1).text };
    const byItem = hint ? [hint] : pool.filter(hinted); if (byItem.length === 1) return { confirm: byItem[0] }; if (byItem.length > 1 && byItem.length <= 5) return { which: byItem }; if (whole.best.length === 1) return { confirm: whole.best[0] }; if (whole.best.length > 1 && whole.best.length <= 5) return { which: whole.best }; return { error: "no record fits his words" };
  }
  // without the rules (handover 75): the model names the record; code looks only whether his message holds a word of it
  const named = (message, id) => { const x = [...things(false), ...things(true)].find((y) => y.id === id); return !!x && tokens(message).some((w) => !FILL.has(w) && x.words.has(w)); };
  return { things, describeTarget, decide, line, whatOf, named };
}
