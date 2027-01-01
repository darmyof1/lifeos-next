// What the PROGRAM does itself, with no model in between (handover 59, the fixes after the CEO's Slack test): the delete question and its answers,
// "change 900 to 950", and the cleaning of the model's own text. Whether something gets deleted is decided here and in the bus, never by the model.
import { readJournal, currentEntries } from "../bus/src/calendar.js";
import { whenOf } from "../bus/src/say.js";
import { unitsNamed, dimOf } from "../bus/src/units.js";
import { currencyAnswer, PLAIN_CURRENCY } from "../bus/src/currency.js";
import { undoOrPutBack, correction, amountIn, pickOf, onlyKinds, KINDS_ANSWER } from "./back.mjs";
import { reminder, whoIs, CANNOT_REMIND, NOT_SAVED, SAVE_IT } from "./mind.mjs";
import { ASKS_PAST, approvalIn, namedEntries, titleOf } from "../bus/src/ceo.js";
import { understands } from "../bus/src/meaning.js";

export const waitingDeletes = (root) => { const rows = readJournal(root); return currentEntries(rows).filter((e) => rows.some((r) => r.event === e.event && r.status === "delete-pending-approval")); };
const question = (e, yes) => `Delete ${titleOf(e.name)}, ${whenOf(e)}? ${yes ? "Reply yes" : "Say it with its name to confirm"}`;
// a plain yes: "yes", "yes please", "yes, delete it" and nothing else
export const PLAIN_YES = /^\s*(yes|yeah|yep)(\s*,?\s*(please|do it|go ahead|(please\s+)?(delete|remove|cancel) (it|that)))*\s*[.!]*\s*$/i;
const CHANGE_YES = /^\s*(yes|yeah|yep)(\s*,?\s*(please|do it|go ahead|(please\s+)?(change|move|refund|correct|remove|delete|undo|take back|take|put) (it|that)( back)?))*\s*[.!]*\s*$/i;
const PLAIN_NO = /^\s*(no|nope|no thanks|no, thanks|don'?t)\s*[.!]*\s*$/i;
const NOTHING_WAITING = "Nothing is waiting for a yes.";
const ONLY_APPROVE = /^(?:(?:yes|ok|okay|sure|please|i|and)\b[\s,:!-]*)*approve\s+[\w-]+[\s.!]*$/i;
const CHANGE = /^\s*(?:please\s+)?(?:change|correct|update|fix)\s+(?:the\s+)?(?:(?:amount|price)\s+)?(?:from\s+)?(?:(?:rd|us)?\$\s*)?(\d[\d,]*(?:\.\d+)?)\s*(?:dop|usd|pesos)?\s+(?:to|->|→)\s+(?:(?:rd|us)?\$\s*)?(\d[\d,]*(?:\.\d+)?)\s*(?:dop|usd|pesos)?(?:\s+please)?[\s.!]*$/i;
const RECENT_DAYS = 30;
const day = (ts) => new Date(ts - 4 * 3600000).toISOString().slice(0, 10);

// Deletes of many entries (handover 64, part 5): one list, the coming ones first, and "approve all" for exactly this list, only as his next message.
const LIST_FROM = 2, APPROVE_ALL = /^\s*(?:(?:yes|ok|okay|sure|please|i)\b[\s,:!-]*)*approve\s+(?:them\s+)?all(?:\s+of\s+(?:them|these|this(?:\s+list)?))?(?:\s+please)?\s*[.!]*\s*$/i;
const WHOLE = /^\s*(?:please\s+)?(?:can you\s+|could you\s+)?(?:delete|remove|cancel|clear|erase|drop)\s+(?:(?:all|everything|every)\s*(?:of\s+)?(?:(?:my|the)\s+)?(?:(?:old|past|coming|upcoming)\s+)?(?:calendar\s+)?(?:appointments?|entries|entry|events?|meetings?|dates?|calendar)?|(?:my|the)\s+(?:whole|entire|full)?\s*calendar)(?:\s+(?:on|from|in|of)\s+(?:my|the)\s+calendar)?\s*(?:,?\s*(?:please|now|no need to ask(?: me)?|don'?t ask(?: me)?|without asking|including (?:the )?(?:past|old)(?: ones)?))*\s*[.!?]*\s*$/i;
const CAL = /\b(appointments?|entries|entry|events?|meetings?|calendar)\b/i;
export const listText = (l) => `Delete all of these ${l.length}?\n${l.map((e) => `- ${titleOf(e.name)}, ${whenOf(e)}`).join("\n")}\nTo delete all of this list, reply "approve all" as your next message. For only some of them, write their names.`;
const atNow = (ms) => new Date(ms - 4 * 3600000).toISOString().slice(0, 16).replace("T", " "), order = (now) => (a, b) => (a.end < now) - (b.end < now) || (a.start < b.start ? -1 : 1);
// Returns null (the model takes the message), { reply, says, ask } (done, no model) or { says, note, ids } (partly done; the model does the rest).
export async function beforeModel({ bus, root, scope, sessionKey, messageId, text, marker, lastAnswer, pending, recent = [], now = Date.now() }) {
  const says = [];
  const publish = async (params, extra = {}) => { const { say, ...r } = await bus.publish("coo", params, { sessionKey, ceoMessage: text, ceoWords: [text], ...extra }); if (say) says.push(say); return r; };
  const done = (more = []) => { const y = offerYes({ says, own: "", root, other: false }); return { reply: [...y.says.map((s) => s.text), ...more].join("\n"), says: y.says, ask: y.ask }; };
  const rows = readJournal(root), current = currentEntries(rows), goneText = (r) => `Deleted: ${titleOf(r.name)}, ${whenOf(r)}`;
  const sendOne = async (params, extra) => { const { say } = await bus.publish("coo", params, { sessionKey, ceoMessage: text, ceoWords: [text], ...extra }); return say ?? null; }, finished = (r) => ({ reply: r.reply ?? [...new Set(r.says.map((s) => s.text))].join("\n"), says: r.says ?? [], ask: r.ask ?? null, drop: !!r.says });
  const U = understands();   // false only in a test run without the rules that read his words (handover 75)
  if (U && onlyKinds(text)) return { reply: KINDS_ANSWER, says: [], ask: null };
  if (U) { const un = await undoOrPutBack({ bus, root, text, recent, marker, send: sendOne }); if (un) return finished(un); }
  if (U) { const fix = await correction({ bus, root, text, recent, now, send: sendOne, messageId, lastAnswer }); if (fix) return { ...finished(fix), fixed: true }; }
  const open = U ? reminder(text) : null; if (open) { const s = await sendOne({ type: "record.logged", owner: "cos", item: open }); if (s) { const l = finished({ says: [s] }); return s.saved ? { ...l, reply: `${CANNOT_REMIND}\n${l.reply}` } : l; } }
  if (marker?.kind === "currency" && marker.scope === scope) {   // "850 pesos or US dollars?": his answer, or another amount, as his very next message
    const fixed = marker.list.length === 1 ? amountIn(text) : null, c = fixed ? fixed.currency : currencyAnswer(text), list = fixed ? [{ ...marker.list[0], params: { ...marker.list[0].params, amount: fixed.amount }, options: marker.list[0].options }] : marker.list;
    if (c) { const l = []; for (const x of list) { const s = await sendOne(x.params, { ceoMessage: marker.words, ceoWords: [marker.words, text], currency: c }); if (s) l.push(s); } return { ...finished({ says: l }), fixed: true }; }
    if (fixed) return { reply: `${fixed.amount} ${list[0].options.map((x) => PLAIN_CURRENCY[x] ?? x).join(" or ")}?`, says: [], ask: { kind: "currency", list, words: marker.words } };
  }
  if (U && marker?.kind === "who" && marker.scope === scope) {   // "Who is Luna?": his answer, as his very next message (handover 70)
    const k = whoIs(text), s = k === "me" ? await sendOne(marker.params, { ceoMessage: marker.words, ceoWords: [marker.words, text], who: true }) : k ? await sendOne(bus.theirs({ ...marker.who, kind: k }), { confirmed: true }) : null; if (s) return finished({ says: [s] });
  }
  if (U && String(lastAnswer ?? "").includes(NOT_SAVED) && SAVE_IT.test(text)) return null;   // the model saves what he chose
  if (marker?.kind === "unit" && marker.scope === scope && text.trim().split(/\s+/).length <= 9) {   // "176 pounds or kg?": his answer, as his very next message (handover 66)
    const units = {}; for (const a of marker.asks) { const n = unitsNamed(text, dimOf(a.options[0])).filter((u) => a.options.includes(u)); if (n.length === 1) units[a.field] = n[0]; }
    if (marker.asks.every((a) => units[a.field])) { const l = [], s = await sendOne(marker.params, { ceoMessage: marker.words, ceoWords: [marker.words, text], units }); if (s) l.push(s); if (s?.saved) for (const a of marker.asks) if (a.remember) { const k = await sendOne({ type: "setting.changed", item: a.kind, unit: units[a.field] }, { confirmed: true }); if (k) l.push(k); } return finished({ says: l }); }
  }
  if (marker?.kind === "pick" && marker.scope === scope && (U || marker.act === "delete")) {   // one of the few he was just shown
    const hit = pickOf(text, marker.ids, { bus, root }, new Date(now - 4 * 3600000).toISOString().slice(0, 10)); if (hit) { const l = []; for (const o of hit) { const s = await sendOne(marker.act === "delete" ? { type: "calendar.requested", delete_of: o.id, ceo_words: text.slice(0, 300) } : { type: "record.takenback", status: marker.act, follows: o.id }, marker.act === "delete" ? { yes: o.id } : { confirmed: true }); if (s) l.push(s); } return finished({ says: l }); }
  }

  // "approve all": exactly the list he was just shown
  if (APPROVE_ALL.test(text)) {
    if (marker?.kind === "takeall" && marker.scope === scope) { const l = []; for (const id of marker.ids) { const s = await sendOne({ type: "record.takenback", status: marker.act, follows: id }, { confirmed: true }); if (s) l.push(s); } return finished({ says: l }); }
    if (marker?.kind !== "deleteall" || marker.scope !== scope) return { reply: "Nothing is waiting for \"approve all\". Nothing was deleted.", says: [], ask: null };
    for (const id of marker.ids) {
      if (current.some((e) => e.event === id)) { await publish({ type: "calendar.requested", delete_of: id, ceo_words: text.slice(0, 300) }, { yes: id }); continue; }
      const gone = rows.find((r) => r.event === id && r.status === "deleted"); says.push({ saved: !!gone && gone.run === "msg:" + messageId, del: true, key: "approve|" + id, text: gone ? `${gone.run === "msg:" + messageId ? "Deleted" : "Already deleted"}: ${titleOf(gone.name)}, ${whenOf(gone)}` : "One entry was moved since the list, so it was not deleted" });
    }
    return done();
  }
  // "delete all my appointments": the program makes the list itself, so none is left out and none is picked by the model
  if (WHOLE.test(text) && CAL.test(text)) {
    const at = atNow(now), list = current.filter((e) => ASKS_PAST.test(text) || e.end >= at).sort(order(at)).filter((e) => !(ASKS_PAST.test(text) && !/includ/i.test(text) && e.end >= at)); if (!list.length) return { reply: ASKS_PAST.test(text) ? "There are no past entries on your calendar." : "There is no coming entry on your calendar, so there is nothing to delete.", says: [], ask: null };
    for (const e of list) await publish({ type: "calendar.requested", delete_of: e.event, ceo_words: text.slice(0, 300) });
    return done();
  }

  // done again after a stop: this message already deleted something
  const before = messageId ? rows.filter((r) => r.status === "deleted" && r.run === "msg:" + messageId) : [];
  if (before.length) return { reply: before.map(goneText).join("\n"), says: before.map((r) => ({ saved: true, del: true, text: goneText(r) })), ask: null };

  // "approve <exact ID>" (fix 3)
  const mentioned = [...new Set([...rows.map((r) => r.event), ...(text.match(/\bbus-\d+-\d+\b/g) ?? [])])].filter((id) => approvalIn(text, id));
  if (mentioned.length) {
    for (const id of mentioned) {
      if (current.some((e) => e.event === id)) { await publish({ type: "calendar.requested", delete_of: id, ceo_words: text.slice(0, 300) }); continue; }
      const gone = rows.find((r) => r.event === id && r.status === "deleted");
      says.push({ saved: false, del: true, key: "approve|" + id, text: gone ? `Already deleted: ${titleOf(gone.name)}, ${whenOf(gone)}` : "Nothing deleted: I do not find that entry in the calendar" });
    }
    const only = text.split(/[\n;]+|(?<=[.!])\s+/).map((s) => s.trim()).filter(Boolean).every((s) => ONLY_APPROVE.test(s));
    return only ? done() : { says, ids: new Set(mentioned), note: `The program already handled his approval: ${says.map((s) => s.text).join("; ")}. Do not publish that delete; do the rest of his message.` };
  }

  // "no" to the question just asked about a change
  if (PLAIN_NO.test(text) && marker?.kind === "change") return { reply: "Nothing was changed.", says: [], ask: null, drop: true };

  // a yes: acts only as his very next message after the program's question, same conversation, one thing waiting, nothing else asked
  const yesDelete = PLAIN_YES.test(text), yesChange = CHANGE_YES.test(text);
  if (yesDelete || yesChange) {
    if (yesDelete && marker?.kind === "deleteall" && marker.scope === scope) { const l = marker.ids.map((id) => current.find((e) => e.event === id)).filter(Boolean); if (l.length) return { reply: `Nothing deleted yet.\n${listText(l)}`, says: [], ask: { kind: "deleteall", ids: l.map((e) => e.event), alone: false } }; }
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
  const m = U ? CHANGE.exec(text) : null;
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
const OWN_LINES = /^\s*[-*]?\s*\**(saved|not saved|already saved|not deleted|deleted from|not on the calendar|taken back|put back|deleted|changed)\b.*:/i;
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
export async function requestInstead({ bus, root, sessionKey, message, modelText, ceoWords, back = false, sure = false }) {
  if (understands() && !namedEntries(message, currentEntries(readJournal(root))).length) { const { say } = await bus.publish("coo", { type: "record.takenback", ...(back ? { status: "put back" } : {}) }, { sessionKey, ceoMessage: message, ceoWords }); if (say && !/^Nothing was/.test(say.text) && (!sure || say.saved)) return say; }   if (sure) return null;   // it is about a record, not about the calendar
  const current = currentEntries(readJournal(root)), byId = current.filter((e) => new RegExp(`(?<![\\w-])${e.event}(?![\\w-])`).test(modelText));
  const fit = byId.length === 1 && namedEntries(message, current).every((e) => e.event === byId[0].event) ? byId : namedEntries(message, current);
  const many_ = fit.length > 1 && fit.length < 6;
  if (fit.length === 1) { const { say } = await bus.publish("coo", { type: "calendar.requested", delete_of: fit[0].event, ceo_words: message.slice(0, 300) }, { sessionKey, ceoMessage: message, ceoWords }); if (say) return say; }
  return { saved: false, del: true, key: "no-request", ...(many_ ? { which: true, pick: { ids: fit.map((e) => e.event), act: "delete" } } : {}), text: many_ ? `Which one should I delete: ${fit.map((e) => `${titleOf(e.name)}, ${whenOf(e)}`).join(" or ")}?` : "Nothing was deleted. Which appointment do you mean?" };
}
// "Reply yes" is offered only when a yes can work: one question, one thing waiting, and the answer asks him nothing else.
export function offerYes({ says, own, root, other, message = "" }) {
  const asks = says.filter((s) => s.ask || s.confirm);
  const cur_ = says.filter((s) => s.currency); if (cur_.length && !asks.length) return { says, ask: { kind: "currency", list: cur_.map((s) => ({ params: s.params, options: s.currency.options })), words: message } };
  const who_ = says.find((s) => s.who); if (who_ && !asks.length) return { says, ask: { kind: "who", who: who_.who, params: who_.params, words: message } };
  const u_ = says.find((s) => s.unit); if (u_ && !asks.length) return { says, ask: { kind: "unit", asks: u_.unit, params: u_.params, words: message } };
  const shown_ = says.find((s) => s.pick || s.takeall); if (shown_ && !asks.length) return { says, ask: shown_.pick ? { kind: "pick", ...shown_.pick } : { kind: "takeall", ...shown_.takeall } };
  if (!asks.length) return { says, ask: null };
  const many = [...new Set(asks.filter((s) => s.ask).map((s) => s.ask))];
  if (many.length >= LIST_FROM) {
    const cur = currentEntries(readJournal(root)), l = many.map((id) => cur.find((e) => e.event === id)).filter(Boolean).sort(order(atNow(Date.now())));
    return { says: [...says.filter((s) => !s.ask), { saved: true, del: true, ask: many[0], key: "deleteall", text: listText(l) }], ask: { kind: "deleteall", ids: l.map((e) => e.event), alone: false } };
  }
  const one = asks[0];
  const alone = asks.length === 1 && (!one.ask || waitingDeletes(root).length === 1) && !other && !says.some((s) => !s.saved && s !== one) && !/\?|\b(which|please|let me know|tell me|reply|proposal)\b/i.test(own);
  const shown = alone ? says : says.map((s) => (s.ask ? { ...s, text: s.text.replace(/ Reply yes$/, " Say it with its name to confirm") } : s.confirm ? { ...s, text: s.text.replace(/ Reply yes$/, " Say it with its name to confirm") } : s));
  return { says: shown, ask: one.ask ? { kind: "delete", id: one.ask, alone } : { kind: "change", alone, params: one.confirm.params, text: one.confirm.text } };
}
