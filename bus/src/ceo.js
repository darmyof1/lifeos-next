// What the CEO's OWN message of this turn allows (handover 59, point 1). Code decides: a flag set by the model counts for nothing by itself.
// When in doubt the answer is no, and a delete then stays a pending request he can approve.
import { daysSaid } from "./when.js";
const norm = (s) => String(s ?? "").toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, " ").trim();
const unquoted = (s) => String(s ?? "").split("\n").filter((l) => !/^\s*>/.test(l)).join("\n").replace(/"[^"]*"|“[^”]*”|«[^»]*»|(?<=^|\s)'[^']*'(?=\s|$|[.,!?])/g, " ");
const sentences = (s) => String(s ?? "").split(/(?<=[.!?;])\s+|\n+/).map((x) => x.trim()).filter(Boolean);
const NEGATION = /\b(not|don'?t|never|won'?t|wouldn'?t)\b/i;
const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// "approve <ID>": a sentence that STARTS with approve (yes/ok/please/I may come before it), holds that exact ID, is no question, no refusal and has no condition.
export function approvalIn(message, id) {
  if (!id) return false;
  const exact = new RegExp(`(?<![\\w-])${esc(id)}(?![\\w-])`, "i");
  return sentences(unquoted(message)).some((s) => /^(?:(?:yes|ok|okay|sure|please|i)\b[\s,:!-]*)*approve\b/i.test(s) && exact.test(s) && !s.endsWith("?") && !NEGATION.test(s) && !/\b(if|when|unless|later|maybe|but)\b/i.test(s));
}
// An order: the quoted words stand word for word in his message, and a sentence with a delete word is an order (no question, wish, "maybe" or refusal).
const DELETE_WORD = /\b(delete|remove|cancel|erase|drop|clear)\b/i;
export const ASKS_PAST = /\b(past|old|older|previous|expired|over already|history|from last (?:week|month|year)|including the past|pasad[oa]s)\b/i;
export const MANY = /\b(all|every|everything|each|both|entire|whole|any|todos?|todas?)\b(?![- ]day)/i;   // many at once is never an order for one entry: each is asked first (handover 63)
export function orderIn(message, words) {
  const w = norm(words);
  if (!w || !norm(message).includes(w)) return false;
  return sentences(unquoted(message)).some((s) => DELETE_WORD.test(s) && !MANY.test(s) && !s.endsWith("?") && !NEGATION.test(s) && !/\b(can|could|would|should|shall|may|might|maybe|if|wish|thinking|wonder)\b/i.test(s));
}

// Which calendar entry does his order name? (correction A) Its event ID, or words of its title in a sentence that orders a delete. Most title words wins;
// none, or more than one, means the caller deletes nothing and asks.
const FILLER = new Set(["the", "and", "for", "with", "from", "delete", "remove", "cancel", "erase", "drop", "clear", "calendar", "entry", "event", "please", "list"]);
export const titleOf = (name) => String(name).replace(/^[A-Z]{3} - /, "").replace(/ - \d{8}-\d{4}$/, "");
export function namedEntries(message, entries, nowMs = Date.now()) {
  const byId = entries.filter((e) => new RegExp(`(?<![\\w-])${esc(e.event)}(?![\\w-])`, "i").test(message));
  if (byId.length) return byId;
  const words = (s) => norm(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const said = new Set(sentences(unquoted(message)).filter((s) => DELETE_WORD.test(s)).flatMap(words));
  const scored = entries.map((e) => [e, new Set(words(titleOf(e.name)).filter((w) => w.length > 2 && !FILLER.has(w) && (said.has(w) || said.has(w + "s")))).size]);
  const best = Math.max(0, ...scored.map((x) => x[1]));
  const fit = best ? scored.filter((x) => x[1] === best).map((x) => x[0]) : []; if (fit.length < 2) return fit;
  const d = daysSaid(message, new Date(nowMs - 4 * 3600000).toISOString().slice(0, 10)), day = d.named ? fit.filter((e) => d.days.has(e.start.slice(0, 10))) : []; return day.length ? day : fit;   // "the dentist on January 5": the day tells two of the same name apart
}

// Do his words name THIS thing? At least one word of its name stands in his message, and no other thing's name fits his words as well.
const NOT_A_NAME = new Set(["the", "and", "for", "with", "new", "one", "was", "item", "seed", "review"]);
const nameWords = (s) => new Set(norm(s).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2 && !/^\d+$/.test(w) && !NOT_A_NAME.has(w)));
export function namesIt(message, name, others = []) {
  const said = new Set(norm(message).split(/[^\p{L}\p{N}]+/u));
  const score = (n) => [...nameWords(n)].filter((w) => said.has(w) || said.has(w + "s") || said.has(w + "es") || said.has(w.replace(/s$/, ""))).length;
  const mine = score(name);
  return mine > 0 && others.every((o) => norm(o) === norm(name) || score(o) < mine);
}
