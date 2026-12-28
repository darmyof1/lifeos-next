// What the CEO's OWN message of this turn allows (handover 59, point 1). Code decides: a flag set by the model counts for nothing by itself.
// When in doubt the answer is no, and a delete then stays a pending request he can approve.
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
export function orderIn(message, words) {
  const w = norm(words);
  if (!w || !norm(message).includes(w)) return false;
  return sentences(unquoted(message)).some((s) => DELETE_WORD.test(s) && !s.endsWith("?") && !NEGATION.test(s) && !/\b(can|could|would|should|shall|may|might|maybe|if|wish|thinking|wonder)\b/i.test(s));
}
