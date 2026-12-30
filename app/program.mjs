// What the PROGRAM does itself, with no model in between (handover 59, the fixes after the CEO's Slack test): the delete question and its answers,
// "change 900 to 950", and the cleaning of the model's own text. Whether something gets deleted is decided here and in the bus, never by the model.
import { readJournal, currentEntries } from "../bus/src/calendar.js";
import { approvalIn, namedEntries, titleOf } from "../bus/src/ceo.js";

export const waitingDeletes = (root) => { const rows = readJournal(root); return currentEntries(rows).filter((e) => rows.some((r) => r.event === e.event && r.status === "delete-pending-approval")); };
const question = (e, yes) => `Delete ${titleOf(e.name)}, ${e.start}? Reply ${yes ? "yes, or " : ""}approve ${e.event}`;
// a plain yes: "yes", "yes please", "yes, delete it" and nothing else
export const PLAIN_YES = /^\s*(yes|yeah|yep)(\s*,?\s*(please|do it|go ahead|(please\s+)?(delete|remove|cancel) (it|that)))*\s*[.!]*\s*$/i;
const CHANGE_YES = /^\s*(yes|yeah|yep)(\s*,?\s*(please|do it|go ahead|(please\s+)?(change|move|refund|correct) (it|that)))*\s*[.!]*\s*$/i;
const PLAIN_NO = /^\s*(no|nope|no thanks|no, thanks|don'?t)\s*[.!]*\s*$/i;
const NOTHING_WAITING = "Nothing is waiting for a yes.";
const ONLY_APPROVE = /^(?:(?:yes|ok|okay|sure|please|i|and)\b[\s,:!-]*)*approve\s+[\w-]+[\s.!]*$/i;
const CHANGE = /^\s*(?:please\s+)?(?:change|correct|update|fix)\s+(?:the\s+)?(?:(?:amount|price)\s+)?(?:from\s+)?(?:(?:rd|us)?\$\s*)?(\d[\d,]*(?:\.\d+)?)\s*(?:dop|usd|pesos)?\s+(?:to|->|→)\s+(?:(?:rd|us)?\$\s*)?(\d[\d,]*(?:\.\d+)?)\s*(?:dop|usd|pesos)?(?:\s+please)?[\s.!]*$/i;
const RECENT_DAYS = 30;
const day = (ts) => new Date(ts - 4 * 3600000).toISOString().slice(0, 10);

// Returns null (the model takes the message), { reply, says, ask } (done, no model) or { says, note, ids } (partly done; the model does the rest).
export async function beforeModel({ bus, root, scope, sessionKey, messageId, text, marker, lastAnswer, pending }) {
  const says = [];
  const publish = async (params, extra = {}) => { const { say, ...r } = await bus.publish("coo", params, { sessionKey, ceoMessage: text, ceoWords: [text], ...extra }); if (say) says.push(say); return r; };
  const done = (more = []) => { const y = offerYes({ says, own: "", root, other: false }); return { reply: [...y.says.map((s) => s.text), ...more].join("\n"), says: y.says, ask: y.ask }; };
  const rows = readJournal(root), current = currentEntries(rows);

  // done again after a stop: this message already deleted something
  const before = messageId ? rows.filter((r) => r.status === "deleted" && r.run === "msg:" + messageId) : [];
  if (before.length) return { reply: before.map((r) => `Deleted from the calendar: ${r.name}`).join("\n"), says: before.map((r) => ({ saved: true, del: true, text: `Deleted from the calendar: ${r.name}` })), ask: null };

  // "approve <exact ID>" (fix 3)
  const mentioned = [...new Set([...rows.map((r) => r.event), ...(text.match(/\bbus-\d+-\d+\b/g) ?? [])])].filter((id) => approvalIn(text, id));
  if (mentioned.length) {
    for (const id of mentioned) {
      if (current.some((e) => e.event === id)) { await publish({ type: "calendar.requested", delete_of: id, ceo_words: text.slice(0, 300) }); continue; }
      const gone = rows.find((r) => r.event === id && r.status === "deleted");
      says.push({ saved: false, del: true, key: "approve|" + id, text: gone ? `Already deleted: ${gone.name}` : `Nothing deleted: there is no calendar entry with ID ${id}` });
    }
    const only = text.split(/[\n;]+|(?<=[.!])\s+/).map((s) => s.trim()).filter(Boolean).every((s) => ONLY_APPROVE.test(s));
    return only ? done() : { says, ids: new Set(mentioned), note: `The program already handled his approval: ${says.map((s) => s.text).join("; ")}. Do not publish that delete; do the rest of his message.` };
  }

  // "no" to the question just asked about a change
  if (PLAIN_NO.test(text) && marker?.kind === "change") return { reply: "Nothing was changed.", says: [], ask: null, drop: true };

  // a yes: acts only as his very next message after the program's question, same conversation, one thing waiting, nothing else asked
  const yesDelete = PLAIN_YES.test(text), yesChange = CHANGE_YES.test(text);
  if (yesDelete || yesChange) {
    const waiting = waitingDeletes(root), next = marker?.scope === scope && marker.alone;
    if (yesChange && next && marker.kind === "change" && pending) { await publish(pending.params, { confirmed: true }); return { ...done(), drop: true }; }
    if (yesDelete && next && marker.kind === "delete" && waiting.length === 1 && waiting[0].event === marker.id) {
      await publish({ type: "calendar.requested", delete_of: marker.id, ceo_words: text.slice(0, 300) }, { yes: marker.id });
      return done();
    }
    const about = /^(Delete|Change|Refund|Move) .+\? /m.test(lastAnswer ?? "");
    const open = bus.store.search({ type: "ceo.asked", includeTests: true, limit: 50 }).some((e) => e.state === "open" && Date.now() - e.ts < 15 * 60000);
    if (!about && (marker?.kind === "other" || (!marker && (open || /\?/.test(lastAnswer ?? ""))))) return null;   // the yes answers something else; the model can delete or change nothing with it
    const dels = yesDelete ? waiting : [], change = yesChange ? pending : null;
    if (!dels.length && !change) return { reply: NOTHING_WAITING, says: [], ask: null };
    if (dels.length === 1 && !change) return { reply: `Nothing deleted yet.\n${question(dels[0], true)}`, says: [], ask: { kind: "delete", id: dels[0].event, alone: true } };
    if (!dels.length) return { reply: `Nothing changed yet.\n${change.text} Reply yes`, says: [], ask: { kind: "change", alone: true, params: change.params, text: change.text } };
    const head = change ? "Nothing deleted or changed: more than one thing is waiting." : "Nothing deleted: more than one delete is waiting.";
    return { reply: [head, ...dels.map((e) => question(e, false)), ...(change ? [`${change.text} Say it with its name to confirm`] : [])].join("\n"), says: [], ask: { kind: "delete", id: dels[0].event, alone: false } };
  }

  // "change 900 to 950" (fix 7): one recent purchase with that amount is corrected; more than one is asked
  const m = CHANGE.exec(text);
  if (m) {
    const [from, to] = [m[1], m[2]].map((x) => Number(x.replace(/,/g, "")));
    const all = bus.store.search({ type: "purchase.recorded", includeTests: true, limit: 500 }).filter((e) => e.state === "done").sort((a, b) => a.seq - b.seq);
    const amount = new Map(); for (const e of all) { if (e.status === "paid") amount.set(e.id, e.fields.amount); else if (e.status === "corrected" && amount.has(e.follows)) amount.set(e.follows, e.fields.amount); }
    const fit = all.filter((e) => e.status === "paid" && amount.get(e.id) === from && Date.now() - e.ts < RECENT_DAYS * 86400000);
    if (fit.length > 1) return { reply: `Which one should I change to ${to}: ${fit.map((e) => `${e.item}, ${from} ${e.fields.currency} (${day(e.ts)} ${new Date(e.ts - 4 * 3600000).toISOString().slice(11, 16)})`).join(" or ")}?`, says: [], ask: null };
    if (fit.length === 1) {
      const r = await publish({ type: "purchase.recorded", item: fit[0].item, status: "corrected", amount: to, currency: fit[0].fields.currency, follows: fit[0].id });
      return done(r.reaction?.proposal ? [r.reaction.proposal] : []);
    }
  }
  return null;
}

// ---- the model's own text (fixes 1 and 8)
const OWN_LINES = /^\s*[-*]?\s*\**(saved|not saved|already saved|not deleted|deleted from|not on the calendar)\b.*:/i;
const LABEL = /^\W*(what|used for|why now|risk if approved|risk if not|recommendation|reply)\s*\**\s*:/i;
const ASKS_APPROVAL = /\bapprove\b.{0,30}\bbus-\d|\breply:?\s+["']?(approve|yes)\b|\b(want me to|should i|shall i|do you want (me )?to|(please )?confirm)\b[^?]{0,80}\b(delet|remov|cancel)/i;
const REPEATS = /\b(i(['’]ve| have)? (also )?(saved|recorded|logged|added|noted|scheduled|created|updated|corrected|booked)|(is|are|has been|have been|was|were) (now )?(saved|recorded|logged|added|scheduled|created|updated|corrected|booked))\b|^(saved|recorded|logged|added|noted|scheduled|created|updated|corrected)\b/i;
// what only restates a Saved line: the time of a calendar entry just saved, the fields of a topic just made. A clash or a proposal is news and stays.
const RESTATES = [[/^(Already saved|Saved): calendar:/, /\b\d{1,2}(:\d\d)?\s*[ap]\.?m\b|\b\d{1,2}:\d\d\b|\bappointment\b|\bon (your|the) calendar\b|^\W*(one|1) hour\W*$/i], [/^Saved: new topic/, /./]];   // the line of a new topic says it all
const NEWS = /\b(overlaps?|clash(es)?|conflicts?|proposal|propose|heads[- ]up)\b/i;
export function cleanOwn(text, says, message, file = false) {
  const lines = String(text ?? "").split("\n").filter((l) => !OWN_LINES.test(l));
  const block = lines.filter((l) => LABEL.test(l)).length >= 3;
  const changeAsked = says.some((s) => s.confirm || s.which), deleting = says.some((s) => s.del), saved = says.some((s) => s.saved) && !String(message ?? "").trim().endsWith("?");
  let approval = false;
  const own = lines.map((line) => {
    if (block && LABEL.test(line)) { approval = true; return ""; }
    return line.split(/(?<=[.!?])\s+(?![a-z])/).filter((s) => {
      const which = /^\W*which\b/i.test(s);
      if (ASKS_APPROVAL.test(s) && !which) { approval = true; return false; }
      if (/\bthe (CEO|program)\b/i.test(s)) return false;
      if (file && /\b(picture|photo|image|file|upload\w*|attach\w*)\b/i.test(s)) return false;   // the program says itself what happened to a picture
      if (changeAsked && !which && !NEWS.test(s)) return false;   // the program asks him; nothing of the model's stands beside that question
      if (says.some((x) => x.ask) && !which && !NEWS.test(s) && /\b(confirm\w*|reply)\b/i.test(s)) return false;
      if (deleting && !which && /\b(delet|remov|cancel|approv)/i.test(s)) return false;
      if (!saved || s.endsWith("?") || NEWS.test(s)) return true;
      return !(REPEATS.test(s) || RESTATES.some(([line_, words]) => says.some((x) => x.saved && line_.test(x.text)) && words.test(s)));
    }).join(" ");
  }).join("\n").replace(/\bhealth[- ]plan\b/gi, "health").replace(/\n{3,}/g, "\n\n").trim();
  return { own, approval };
}
// The model wrote an approval text and nothing is stored: the program stores the request itself, or says that nothing was requested.
export async function requestInstead({ bus, root, sessionKey, message, modelText, ceoWords }) {
  const current = currentEntries(readJournal(root)), byId = current.filter((e) => new RegExp(`(?<![\\w-])${e.event}(?![\\w-])`).test(modelText));
  const fit = byId.length === 1 && namedEntries(message, current).every((e) => e.event === byId[0].event) ? byId : namedEntries(message, current);
  if (fit.length === 1) { const { say } = await bus.publish("coo", { type: "calendar.requested", delete_of: fit[0].event, ceo_words: message.slice(0, 300) }, { sessionKey, ceoMessage: message, ceoWords }); if (say) return say; }
  return { saved: false, del: true, key: "no-request", text: "Nothing was requested: name the calendar entry to delete." };
}
// "Reply yes" is offered only when a yes can work: one question, one thing waiting, and the answer asks him nothing else.
export function offerYes({ says, own, root, other }) {
  const asks = says.filter((s) => s.ask || s.confirm);
  if (!asks.length) return { says, ask: null };
  const one = asks[0];
  const alone = asks.length === 1 && (!one.ask || waitingDeletes(root).length === 1) && !other && !says.some((s) => !s.saved && s !== one) && !/\?|\b(which|please|let me know|tell me|reply|proposal)\b/i.test(own);
  const shown = alone ? says : says.map((s) => (s.ask ? { ...s, text: s.text.replace("Reply yes, or approve", "Reply approve") } : s.confirm ? { ...s, text: s.text.replace(/ Reply yes$/, " Say it with its name to confirm") } : s));
  return { says: shown, ask: one.ask ? { kind: "delete", id: one.ask, alone } : { kind: "change", alone, params: one.confirm.params, text: one.confirm.text } };
}
