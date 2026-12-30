import { titleOf } from "./ceo.js";
import { hisWords, needWords } from "./hiswords.js";

// The line the CEO reads about one publish (handover 59 point 4). Made by code from the stored event and the read-back result, never by the model.
// Returns { saved, text, key } or null (nothing to tell: a question, an alert, a repeat of what this message already holds). No event ID unless he needs it.
const base = (file) => String(file ?? "").replace(/\.(md|csv)$/, "").replace(/^health-plan$/, "health");
const money = (f) => `${f.amount} ${f.currency ?? "DOP"}`;
export const keyFor = (p) => [p.type, p.owner ?? "", String(p.topic || p.item || p.title || p.name || p.delete_of || "").toLowerCase()].join("|");
export const RECORD_FILES = { cho: "health-plan.md", clo: "lifestyle.md", cfo: "investments.md" };

export function describe(ev) {   // what a stored event holds, in words
  const f = ev.fields;
  if (ev.type === "purchase.recorded") return `${ev.item}, ${money(f)}, ${ev.status} (${f.topic ? f.topic : base({ clo: "lifestyle.md", cho: "health-plan.md" }[f.owner])} and budget)`;
  if (ev.type === "budget.set") return `budget ${ev.item}, ${money(f)} per ${f.period ?? "week"}`;
  if (ev.type === "owner.changed") return `${ev.item} moved to ${String(f.to_owner).toUpperCase()}`;
  if (ev.type === "topic.created") return `new topic ${f.name} with ${f.def ? f.def.fields.map((x) => x.name).join(", ") + (f.required?.length ? ` (required: ${f.required.join(", ")})` : "") : "columns " + f.columns}`;
  if (ev.type === "topic.field_added") return `new field ${f.field.name} in ${f.name}`;
  if (ev.type === "record.logged") {
    if (f.said) return `${f.topic}: ${f.said}`;
    if (f.values) return `${f.topic}: ${Object.values(f.values).join(", ")}`;
    return `${f.topic ? f.topic : base(f.file ?? RECORD_FILES[f.owner])}: ${ev.item}${f.note && f.note.trim().toLowerCase() !== String(ev.item).trim().toLowerCase() ? ", " + f.note : ""}`;
  }
  return ev.item ?? ev.type;
}
export function sayFor(params, r, ev) {
  const s = lineFor(params, r, ev);
  const change = params.type === "owner.changed" || !!params.moves || ["corrected", "refunded"].includes(params.status);
  if (s && !s.saved) { s.thing = thingOf(params); if (r?.missing) s.missing = r.missing; } else if (s) s.thing = thingOf(params);
  return s && params.delete_of ? { ...s, del: true } : s && change && s.saved ? { ...s, changed: true } : s;
}
// what a try is about: its own words and numbers, so a later try of the same thing is known, also with another owner, topic or type
const PLAIN = new Set(["the", "and", "for", "with", "paid", "planned", "dop", "usd", "today", "true", "false", "add", "went"]);
const thingOf = (p) => ({ family: ["purchase.recorded", "record.logged"].includes(p.type) ? "record" : p.type, words: [...new Set([p.item, p.title, p.name, p.amount, p.note, ...(p.values && typeof p.values === "object" ? Object.values(p.values) : [])].filter((x) => x !== undefined && x !== null).join(" ").toLowerCase().match(/[\p{L}\d.]{2,}|\d/gu) ?? [])].filter((w) => !PLAIN.has(w)) });
export const sameThing = (a, b) => { if (!a || !b || a.family !== b.family) return false; const n = Math.min(a.words.length, b.words.length); return n > 0 && a.words.filter((w) => b.words.includes(w)).length / n >= 0.6; };
function lineFor(params, r, ev) {
  const key = keyFor(params), what = params.item || params.title || params.name || params.topic || "that";
  if (params.type === "alert.raised" || params.type === "ceo.asked" || params.type === "question.asked") return null;
  if (r.confirm) return { saved: false, key, confirm: r.confirm, text: `${r.confirm.text} Reply yes` };
  if (r.ask_which) return { saved: false, key, which: true, text: r.ask_which };
  const later = `Not saved yet: ${what}: it could not be written completely. I finish it by myself: do not send it again`;
  if (r.covered) return null;   // told in the chief's own words, or held by another line
  if (!r.ok) {
    if (r.unfinished) return { saved: false, key, text: later };
    if (r.which && !r.not_deleted) return { saved: false, key, which: true, text: `Which ${what}? ${r.which.map((e) => `${e.amount} ${e.currency ?? "DOP"}${e.date ? " (" + e.date + ")" : ""}${e.owner ? ", " + e.owner.toUpperCase() : ""}`).join(" or ")}. Nothing was changed.` };
    if (r.not_deleted) return { saved: false, key, text: r.which.length ? `Not deleted: which one? ${r.which.map((e) => `${e.name}, ${e.start} (reply: delete ${e.event_id})`).join("; ")}` : "Not deleted: which one? Name the appointment" };
    if (r.missing) return { saved: false, key, text: `Not saved yet: ${params.topic || what}. I still need ${needWords(r.missing)}` };
    return { saved: false, key, text: `Not saved: ${params.delete_of && !params.item ? "the delete" : what}: ${hisWords(r.error, params, r)}` };
  }
  if (r.same_amount) return { saved: false, key, same: true, text: `${r.same_amount.item} is already ${r.same_amount.amount} ${r.same_amount.currency}. Nothing was changed.` };
  if (r.stored === false) return { saved: false, key, text: `Not saved again: ${what}: same numbers as ${ev.item} in this message` };
  if (!ev) return null;
  if (ev.type === "calendar.requested") {
    const f = ev.fields;
    if (r.needs_approval) return { saved: true, key, ask: r.journal_event_id, text: `Delete ${titleOf(r.entry)}, ${r.start}? Reply yes, or approve ${r.journal_event_id}` };
    if (r.deleted) return { saved: true, key, text: `Deleted from the calendar: ${r.deleted}` };
    if (f.delete_of) return { saved: true, key, text: `Delete request already stored: ${f.delete_of}` };
    if (r.conflict) return { saved: false, key, text: `Not on the calendar: ${f.title} ${f.start} overlaps ${r.conflict} (noted as a conflict)` };
    if (r.state !== "done") return { saved: false, key, text: later };
    const when = f.all_day ? `${f.all_day.first_day}${f.all_day.days === 1 ? "" : " to " + f.all_day.last_day} (all day)` : `${f.start} to ${f.end.slice(0, 10) === f.start.slice(0, 10) ? f.end.slice(11) : f.end}`;
    return { saved: true, key, text: `${r.duplicate ? "Already saved" : "Saved"}: calendar: ${f.title}, ${when}${f.moves ? " (moved)" : ""}` };
  }
  if (r.state !== "done") return { saved: false, key, text: later };
  return { saved: true, key, text: `${r.duplicate ? "Already saved" : "Saved"}: ${describe(ev)}` };
}
