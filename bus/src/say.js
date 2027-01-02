import { PLAIN as PLAIN_UNIT } from "./units.js";
import { titleOf } from "./ceo.js";
import { PLAIN_CURRENCY } from "./currency.js";
import { hisWords, needWords } from "./hiswords.js";
import { sayDay } from "./when.js";

// The line the CEO reads about one publish (handover 59 point 4). Made by code from the stored event and the read-back result, never by the model.
// Returns { saved, text, key } or null (nothing to tell: a question, an alert, a repeat of what this message already holds). No event ID unless he needs it.
const base = (file) => String(file ?? "").replace(/\.(md|csv)$/, "").replace(/^health-plan$/, "health");
const money = (f) => `${f.amount} ${f.currency ?? "DOP"}`;
export const keyFor = (p) => [p.type, p.owner ?? "", String(p.topic || p.item || p.title || p.name || p.delete_of || "").toLowerCase()].join("|");
export const whenOf = (r) => (/ 00:00$/.test(r.start) && / 00:00$/.test(r.end ?? "") ? r.start.slice(0, 10) : r.start);
export const RECORD_FILES = { cho: "health-plan.md", clo: "lifestyle.md", cfo: "investments.md" };

const within = (a, b) => { const w = (s) => String(s).toLowerCase().split(/[^\p{L}\p{N}]+/u), have = w(b); return w(a).every((x) => have.includes(x)); };   // the budget "tea" of the purchase "tea" is not said twice
export function describe(ev, { day = true } = {}) {   // what a stored event holds, in words, and the day it happened when it is not today (handover 77)
  const f = ev.fields, on = day ? sayDay(ev) : "";
  if (ev.type === "purchase.recorded") return `${ev.item}, ${money(f)}, ${ev.status}${on} (${f.topic ? f.topic : base({ clo: "lifestyle.md", cho: "health-plan.md" }[f.owner])} and budget${f.budget && f.budget !== "none" && !within(f.budget, ev.item) ? " " + f.budget : ""})`;
  if (ev.type === "budget.set") return `budget ${ev.item}, ${money(f)} per ${f.period ?? "week"}`;
  if (ev.type === "owner.changed") return `${ev.item} moved to ${String(f.to_owner).toUpperCase()}`;
  if (ev.type === "topic.created") return `new topic ${f.name} with ${f.def ? f.def.fields.map((x) => x.name).join(", ") + (f.required?.length ? ` (required: ${f.required.join(", ")})` : "") : "columns " + f.columns}`;
  if (ev.type === "topic.field_added") return `new field ${f.field.name} in ${f.name}`;
  if (ev.type === "record.logged") {
    if (f.owner === "cos") return `open: ${ev.item}`;
    if (f.said) return `${f.topic}: ${f.said}${on}`;
    if (f.values) return `${f.topic}: ${Object.values(f.values).join(", ")}${on}`;
    return `${f.topic ? f.topic : base(f.file ?? RECORD_FILES[f.owner])}: ${ev.item}${f.note && f.note.trim().toLowerCase() !== String(ev.item).trim().toLowerCase() ? ", " + f.note : ""}${on}`;
  }
  return ev.item ?? ev.type;
}
export function sayFor(params, r, ev) {
  const s = lineFor(params, r, ev);
  const change = params.type === "owner.changed" || !!params.moves || ["corrected", "refunded"].includes(params.status);
  if (s && !s.saved) { s.thing = thingOf(params); if (r?.missing) { s.missing = r.missing; s.about = String(params.item ?? params.topic ?? "").trim().slice(0, 60) || null; } } else if (s) s.thing = thingOf(params);
  return s && params.delete_of ? { ...s, del: true } : s && change && s.saved ? { ...s, changed: true } : s;
}
// what a try is about: its own words and numbers, so a later try of the same thing is known, also with another owner, topic or type
const PLAIN = new Set(["the", "and", "for", "with", "paid", "planned", "dop", "usd", "today", "true", "false", "add", "went"]);
export const thingOf = (p) => ({ paid: p.type === "purchase.recorded" && p.status === "paid", planned: p.type === "purchase.recorded" && p.status === "planned", name: (String(p.title ?? p.name ?? p.item ?? "").toLowerCase().match(/[\p{L}\d]{3,}/gu) ?? []).filter((w) => !/^(?:the|and|read|reading|start|book|watch|new)$/.test(w)), family: ["purchase.recorded", "record.logged"].includes(p.type) ? "record" : p.type, words: [...new Set([p.item, p.title, p.name, p.amount, p.note, ...(p.values && typeof p.values === "object" ? Object.values(p.values) : [])].filter((x) => x !== undefined && x !== null).join(" ").toLowerCase().match(/[\p{L}\d.]{2,}|\d/gu) ?? [])].filter((w) => !PLAIN.has(w)) });
export const sameThing = (a, b) => { if (!a || !b || a.family !== b.family) return false; const n = Math.min(a.words.length, b.words.length); return n > 0 && a.words.filter((w) => b.words.includes(w)).length / n >= 0.6; };
function lineFor(params, r, ev) {
  const key = keyFor(params), what = params.item || params.title || params.name || params.topic || "that";
  if (params.type === "alert.raised" || params.type === "ceo.asked" || params.type === "question.asked") return null;
  if (r.confirm) return { saved: false, key, confirm: r.confirm, text: `${r.confirm.text} Reply yes` };
  if (params.type === "record.takenback") {   // handover 65: his own words for it, never a code
    if (r.takeall) return { saved: false, key: "take", del: true, which: true, takeall: { ids: r.takeall.map((x) => x.id), act: params.status === "put back" ? "put back" : "taken back" }, text: `${params.status === "put back" ? "Put" : "Take"} back all of these ${r.takeall.length}?\n${r.takeall.map((x) => "- " + x.text).join("\n")}\nFor all of this list, reply "approve all" as your next message. For only one of them, write its name and day.` };
    if (r.already) return { saved: false, key: "take", same: true, del: true, text: `${r.already} is already ${params.status === "put back" ? "there" : "taken back"}. Nothing was changed.` };
    if (r.not_there) return { saved: false, key: "take|" + r.not_there, text: `Nothing recorded about ${r.not_there}, so nothing was removed` };   // handover 77, B1
    if (r.covered) return null; if (!r.ok) return { saved: false, key: "take", del: true, text: r.unfinished ? `Not taken back yet: it could not be written completely. I finish it by myself` : `Nothing was ${params.status === "put back" ? "put" : "taken"} back: ${hisWords(r.error, params, r)}` };
    return ev ? { saved: true, key: "take|" + ev.follows, del: true, text: `${ev.status === "put back" ? "Put back" : "Taken back"}: ${ev.fields.what}` } : null;
  }
  if (r.ask_currency) return { saved: false, key: `${key}|${params.item}`, which: true, currency: r.ask_currency, text: `Not saved yet: ${r.ask_currency.amount} ${r.ask_currency.options.map((c) => PLAIN_CURRENCY[c] ?? c).join(" or ")}?` };   // the CEO, 2026-12-31
  if (ev?.type === "record.logged" && ev.fields.owner === "cos" && ev.status === "done" && r.ok) return { saved: true, key, text: `Done: ${ev.item}` };
  if (r.ask_unit) return { saved: false, key, which: true, unit: r.ask_unit, text: "Not saved yet: " + r.ask_unit.map((a) => `${a.value} ${PLAIN_UNIT[a.options[0]]} or ${PLAIN_UNIT[a.options[1]]}?`).join(" And ") };   // handover 66
  if (params.type === "setting.changed") return r.ok && ev ? { saved: true, key, text: `Remembered: ${ev.item} in ${PLAIN_UNIT[ev.fields.unit]} when you name no unit` } : null;
  if (r.ask_period) return { saved: false, key, which: true, period: true, text: `Not saved yet: ${r.ask_period}` };   // handover 76
  if (r.ask_day) return { saved: false, key, which: true, day: true, text: `Not saved yet: ${r.ask_day}. Which day was it?` };   // handover 77
  if (r.ask_which) return { saved: false, key, which: true, text: r.ask_which };
  const later = `Not saved yet: ${what}: it could not be written completely. I finish it by myself: do not send it again`;
  if (r.covered) return null;   // told in the chief's own words, or held by another line
  if (!r.ok) {
    if (r.unfinished) return { saved: false, key, text: later };
    if (r.which && !r.not_deleted) return { saved: false, key, which: true, text: `Which ${what}? ${r.which.map((e) => `${e.amount} ${e.currency ?? "DOP"}${e.date ? " (" + e.date + ")" : ""}${e.owner ? ", " + e.owner.toUpperCase() : ""}`).join(" or ")}. Nothing was changed.` };
    if (r.not_deleted) return { saved: false, key, ...(r.which.length ? { which: true, pick: { ids: r.which.map((e) => e.event_id), act: "delete" } } : {}), text: r.which.length ? `Which one should I delete: ${r.which.map((e) => `${titleOf(e.name)}, ${e.start}`).join(" or ")}?` : "Not deleted: which one? Name the appointment" };
    if (r.missing) return { saved: false, key, text: `Not saved yet: ${params.topic || what}. I still need ${needWords(r.missing)}` };
    return { saved: false, key, text: `Not saved: ${params.delete_of && !params.item ? "the delete" : what}: ${hisWords(r.error, params, r)}` };
  }
  if (r.same_amount) return { saved: false, key, same: true, text: `${r.same_amount.item} is already ${r.same_amount.amount} ${r.same_amount.currency}. Nothing was changed.` };
  if (r.unchanged) return { saved: false, key, same: true, text: `Nothing was changed: ${r.unchanged} stands there already` };   // handover 78, A2
  if (r.stored === false) return { saved: false, key, text: `Not saved again: ${what}: same numbers as ${ev.item} in this message` };
  if (!ev) return null;
  if (ev.type === "calendar.requested") {
    const f = ev.fields;
    if (r.needs_approval) return { saved: true, key, ask: r.journal_event_id, text: `Delete ${titleOf(r.entry)}, ${whenOf(r)}? Reply yes` };
    if (r.deleted) return { saved: true, key, text: `Deleted: ${titleOf(r.deleted)}, ${whenOf(r)}` };
    if (f.delete_of) return { saved: true, key, text: "This delete was asked for already" };
    if (r.conflict) return { saved: false, key, text: `Not on the calendar: ${f.title} ${f.start} overlaps ${titleOf(r.conflict)} (noted as a conflict)` };
    if (r.state !== "done") return { saved: false, key, text: later };
    const when = f.all_day ? `${f.all_day.first_day}${f.all_day.days === 1 ? "" : " to " + f.all_day.last_day} (all day)` : `${f.start} to ${f.end.slice(0, 10) === f.start.slice(0, 10) ? f.end.slice(11) : f.end}`;
    return { saved: true, key, text: `${r.duplicate ? "Already saved" : "Saved"}: calendar: ${f.title}, ${when}${f.moves ? " (moved)" : ""}` };
  }
  if (r.state !== "done") return { saved: false, key, text: later };
  return { saved: true, key, text: `${r.duplicate ? "Already saved" : "Saved"}: ${describe(ev)}` };
}
