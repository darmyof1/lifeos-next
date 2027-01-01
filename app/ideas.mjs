// ideas.mjs : ideas started by CODE (handover 63, C). After a message is done, code looks at what that message saved. A short night, a budget that is passed, an overlap in the calendar:
// code finds the facts, the model only words them in the voice of the chief, and code checks the words. When the model fails or says something else, code's own sentence goes out.
// At most one idea in an answer: overlap, then budget, then the short night (a third short night within seven days is told in that same idea). An idea changes nothing.
import { readJournal, currentEntries, inRange } from "../bus/src/calendar.js";
import { titleOf } from "../bus/src/ceo.js";
import { sleepHours, series, periodOf } from "../bus/src/numbers.js";
import { allowed, unknownNumbers } from "./voice.mjs";

const SHORT = 6, ast = (ms) => new Date(ms - 4 * 3600000).toISOString(), addDays = (d, n) => new Date(Date.parse(d + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const TRAIN = /\b(gym|train\w*|workout|run|running|squats?|lift\w*|bench|deadlifts?|crossfit|swim\w*|cycling|bike|ride|yoga|pilates|padel|tennis|soccer|football|basketball|hike|boxing|leg day|cardio)\b/i;
const min = (s) => Date.parse(s.replace(" ", "T") + ":00Z") / 60000, back = (m) => new Date(m * 60000).toISOString().slice(0, 16).replace("T", " ");
const wholeDay = (r) => r.start.endsWith("00:00") && min(r.end) - min(r.start) >= 1440;
const say = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))(?<!\.\d*)/g, ",");

// What can be made lighter on a tired day: training, free or long work alone, errands. A dentist, a flight, a meeting with others stays as it is (handover 65, part 3).
const FIXED = /\b(dentist|doctor|dr|clinic|hospital|surgery|therap\w*|exam|flight|airport|bus|train to|interview|meeting|call|appointment|visit|court|visa|bank|wedding|funeral|party|birthday|lunch|dinner|breakfast|church|mass|class|school|with|vet)\b/i;
const LIGHT = /\b(errands?|shopping|groceries|clean\w*|laundry|deep work|focus|writing|study\w*|project|work block|garden\w*|chores|paint\w*|repairs?|tidy|cooking|wash|reading|admin)\b/i;
const lighter = (title) => TRAIN.test(title) && !/\b(?:exam|train to|meeting)\b/i.test(title) ? true : !FIXED.test(title) && LIGHT.test(title);
const EASY = /\b(eas(?:y|ier)|light\w*|short\w*|gentle|skip\w*|move\w*|cancel\w*|postpone\w*|low[- ]key|recover\w*|reschedul\w*|drop\w*)\b/i;
// he asks something in the same message; about the day itself (gym, rest) the answer is the idea
export const asksToo = (m) => /\?/.test(m) || /\b(wondering (?:if|whether)|should i|not sure (?:if|whether)|do you think)\b/i.test(m); const ABOUT_DAY = /\b(should i|wondering|not sure|do you think|can i|is it ok\w*)\b[^?.]*\b(gym|train\w*|work ?out|run|lift|exercise|swim|yoga|padel|rest|skip|sleep|nap|easy|bed|go)\b/i, SKIPS = /\b(skip|rest|stay home|take it easy|nap|cancel)\b/i;

// ---- the facts
export function sleepFacts({ bus, root, event, message, now, meaning = null }) {
  if (event.type !== "record.logged" || event.fields.owner !== "cho") return null; const f = event.fields, said = `${event.item} ${f.note ?? ""} ${f.said ?? ""}`;
  if (!/\b(sle(?:pt|ep\w*)|night)\b/i.test(said) || /\bnap(?:ped|s)?\b/i.test(said)) return null; const hours = sleepHours(`slept ${f.note ?? ""} ${f.said ?? ""}`) ?? sleepHours(said) ?? (meaning ? null : sleepHours(message)); if (hours === null || hours >= SHORT) return null;
  const today = ast(now).slice(0, 10), at = ast(now).slice(0, 16).replace("T", " "), next = addDays(today, 1);
  const booked = inRange(currentEntries(readJournal(root)), today, next).filter((r) => r.end > at).sort((a, b) => (a.start < b.start ? -1 : 1)).map((r) => ({ day: r.start.slice(0, 10) <= today ? "today" : "tomorrow", title: titleOf(r.name), ...(wholeDay(r) ? { all_day: true } : { start: r.start.slice(11), end: r.end.slice(11) }), ...(TRAIN.test(titleOf(r.name)) && lighter(titleOf(r.name)) ? { training: true } : {}), can_be_lighter: lighter(titleOf(r.name)) }));
  const week = bus.nights({ from: addDays(today, -6), to: today }).filter((x) => x.value < SHORT), told = bus.store.search({ type: "alert.raised", item: "sleep.low", includeTests: true, limit: 200 }).some((a) => a.fields.detail?.three && a.follows !== event.id && now - a.ts < 7 * 86400000);
  const three = week.length >= 3 && !told ? { short_nights: week.length, within_days: 7, average_hours: series(week).average } : null;
  return { kind: "sleep.low", follows: event.id, facts: { what: "a short night", hours_slept: hours, weekday: new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "UTC" }).format(new Date(today + "T12:00:00Z")), booked_today_and_tomorrow: booked.filter((b) => b.can_be_lighter), stays_as_it_is: booked.filter((b) => !b.can_be_lighter), nothing_booked: booked.length === 0, ...((meaning ? ["train", "rest"].includes(meaning.asks) : ABOUT_DAY.test(message)) ? { his_question: message.slice(0, 300), ...(meaning ? { he_asks_whether_to: meaning.asks } : {}) } : {}), ...(three ? { third_short_night: three } : {}) }, detail: { hours, three: !!three } };
}
export function budgetFacts({ bus, event, now }) {
  if (event.type !== "purchase.recorded" || !["paid", "corrected"].includes(event.status)) return null;
  for (const b of bus.currentBudgets()) {
    if (!b.period || b.currency !== event.fields.currency || !bus.inBudget(b, { item: event.item, budget: event.fields.budget ?? (event.follows ? bus.store.get(event.follows)?.fields.budget : null) })) continue; const s = bus.budgetState(b); if (!s?.over) continue;
    const window = periodOf(b.period, ast(now).slice(0, 10)).window;   // a week is the last seven days: not said again within seven days
    if (bus.store.search({ type: "alert.raised", item: "budget.passed", includeTests: true, limit: 1000 }).some((a) => a.follows !== event.id && a.fields.detail?.key === b.key && a.fields.detail?.amount === b.amount && (window ? a.fields.detail.window === window : now - a.ts < 7 * 86400000))) continue;
    return { kind: "budget.passed", follows: event.id, facts: { what: "a budget is passed", budget: b.item, amount: b.amount, currency: b.currency, per: b.period, spent: s.spent, over: s.over, ...(window ? { days_left_in_period: s.days_left } : {}), last_purchase: event.item }, detail: { key: b.key, amount: b.amount, window, spent: s.spent } };
  }
  return null;
}
export function overlapFacts({ root, event }) {
  if (event.type !== "calendar.requested" || event.fields.delete_of || !["written", "moved", "conflict"].includes(event.status)) return null;
  const rows = currentEntries(readJournal(root)), f = event.fields; if (f.all_day) return null; const mine = { title: f.title, start: f.start, end: f.end }, others = rows.filter((r) => r.event !== event.id && r.event !== f.moves), timed = others.filter((r) => !wholeDay(r) || /block=busy/.test(r.detail));
  const hit = timed.filter((r) => mine.start < r.end && r.start < mine.end).sort((a, b) => (a.start < b.start ? -1 : 1))[0]; if (!hit) return null;
  const busy = timed.map((r) => [min(r.start), min(r.end)]), free = (len, from, skip) => {   // the nearest free time of the same length, 07:00 to 21:00, the same day first
    const taken = [...busy, [min(mine.start), min(mine.end)]].filter(([a, b]) => !(a === skip[0] && b === skip[1])), out = [];
    for (let d = 0; d <= 1 && !out.length; d++) { const day = back(from).slice(0, 10), lo = min(addDays(day, d) + " 07:00"), hi = min(addDays(day, d) + " 21:00"); for (let t = lo; t + len <= hi; t += 15) if (!taken.some(([a, b]) => t < b && a < t + len)) out.push(t); }
    const best = out.sort((a, b) => Math.abs(a - from) - Math.abs(b - from))[0]; return best === undefined ? null : back(best); };
  const m = [min(mine.start), min(mine.end)], o = [min(hit.start), min(hit.end)], show = (t, base) => (t === null ? null : t.slice(0, 10) === base.slice(0, 10) ? t.slice(11) : t);
  return { kind: "calendar.overlap", follows: event.id, facts: { what: "an overlap in the calendar", new_entry: { ...mine, on_the_calendar: event.status !== "conflict" }, overlaps: { title: titleOf(hit.name), start: hit.start, end: hit.end }, overlap_minutes: Math.min(m[1], o[1]) - Math.max(m[0], o[0]), new_entry_could_start: show(free(m[1] - m[0], m[0], m), mine.start), other_entry_could_start: o[1] - o[0] > 600 ? null : show(free(o[1] - o[0], o[0], o), hit.start) }, detail: { with: hit.event } };
}

// part 4 of handover 64: what waits next in the same area, once a day for the same thing
export function waitingFacts({ bus, event, now }) {
  if (!["purchase.recorded", "record.logged"].includes(event.type) || ["planned", "corrected", "refunded"].includes(event.status)) return null; const w = bus.waitingNext(event); if (!w) return null; const today = ast(now).slice(0, 10);
  if (bus.store.search({ type: "alert.raised", item: "next.waiting", includeTests: true, limit: 200 }).some((a) => a.fields.detail?.key === w.key && ast(a.ts).slice(0, 10) === today)) return null;
  return { kind: "next.waiting", follows: event.id, title: w.title, facts: { what: "something is done; this waits next in the same area", ...w.facts }, detail: { key: w.key } };
}
// a death, a loss, pain: a kind sentence and no advice. Pain that comes back or lasts: code adds that a doctor should look at it, once in seven days for the same thing.
const LOSS = /\b(died|dead|passed away|funeral|killed|put (?:him|her|it) down|muri[oó]|lost my|broke up)\b/i, THING = /\b(battery|phone|laptop|car|pc|computer|line|call|internet|wifi)\b[^.]{0,12}\b(died|dead|killed)\b|\blost my (?:keys?|mind|way|phone)\b|\bdead (?:battery|line)/i;
const PAIN = /\b(pain\w*|hurt\w*|aches?|aching|sore|migraine\w*|duele)\b/i, PART = /\b(knee|back|head|migraine|shoulder|neck|hip|ankle|foot|feet|wrist|elbow|hand|arm|leg|chest|stomach|belly|tooth|teeth|throat|ear|eye|hamstring|calf|heel)/i, LASTS = /\b(again|still|keeps?|back again|comes? back|every (?:day|time|morning|night)|for (?:\w+ )?(?:days|weeks|months)|since|otra vez)\b/i;
export function kindFacts({ bus, event, message, now, meaning = null }) {
  const loss = meaning ? meaning.feels === "loss" : LOSS.test(message) && !THING.test(message), said = `${event.item} ${event.fields.note ?? ""} ${meaning ? "" : message}`; if (loss && event.type !== "purchase.recorded") return { kind: "kind.word", follows: event.id, facts: { what: "he lost something or someone", his_words: message.slice(0, 300) }, thing: event.item, detail: { loss: true } };
  if (event.type !== "record.logged" || event.fields.owner !== "cho" || (meaning ? !/^pain/.test(meaning.feels ?? "") : !PAIN.test(said) || /\bno (?:pain|soreness)\b|\b(?:pain|ache) (?:is )?gone\b/i.test(message))) return null; const part = (PART.exec(said)?.[1] ?? "pain").toLowerCase();
  const back = (meaning ? meaning.feels === "pain again" : LASTS.test(message)) || bus.painBefore(part, event.id) > 0, told = bus.store.search({ type: "alert.raised", item: "kind.word", includeTests: true, limit: 200 }).some((a) => a.follows !== event.id && a.fields.detail?.doctor && a.fields.detail.part === part && now - a.ts < 7 * 86400000);
  return { kind: "kind.word", follows: event.id, facts: { what: "something hurts him", his_words: message.slice(0, 300) }, thing: event.item, detail: { part, doctor: back && !told } };
}
export const DOCTOR = "It keeps coming back: a doctor should look at it.";
const ADVICE = /\b(should|try|rest|keep|avoid|make sure|consider|remember|ice|stretch\w*|take (?:it|a|care|some)|next time|you (?:can|could|need|must)|doctor|let'?s|go easy|listen to)\b/i;

const skips = (f) => (f.he_asks_whether_to ? f.he_asks_whether_to === "rest" : SKIPS.test(f.his_question));
// ---- code's own sentence, when the model gives none that can be used
export function plain({ kind, facts: f }) {
  if (kind === "calendar.overlap") { const way = f.new_entry_could_start ? `${f.new_entry.title} could start at ${f.new_entry_could_start}` : f.other_entry_could_start ? `${f.overlaps.title} could start at ${f.other_entry_could_start}` : "one of the two needs another day"; return `${f.new_entry.title} overlaps ${f.overlaps.title} (${f.overlaps.start.slice(11)} to ${f.overlaps.end.slice(11)}) by ${f.overlap_minutes} minutes. Way out: ${way}.`; }
  if (kind === "kind.word") return /lost/.test(f.what) ? "I am sorry. That is a loss." : "I am sorry, that is no fun.";
  if (kind === "next.waiting") { const t = f.title ?? f.show ?? f.plant ?? f.item ?? f.last_service; return f.plant ? `Next: ${t} has waited ${f.days_ago} days.` : f.last_service ? `The last ${t} was on ${f.day}.` : f.item ? `Still planned: ${t}, ${say(f.amount)} ${f.currency}.` : f.day ? `Next for the car: ${t}, ${f.day}.` : `Next on your list: ${t}.`; }
  if (kind === "budget.passed") return `The budget ${f.budget} is passed: ${say(f.spent)} of ${say(f.amount)} ${f.currency} per ${f.per}, ${say(f.over)} over.`;
  if (f.his_question) { const q = f.his_question, skip = skips(f), what = /\b(gym|run|yoga|padel|swim)\b/i.exec(q)?.[1]?.toLowerCase(), hard = f.hours_slept < 5; return hard ? `${skip ? "Yes, skip it today" : "No, not today"}: you slept ${f.hours_slept} hours. Rest, and train when you have slept.` : `${skip ? "No need to skip" : "Yes, but keep it short and easy"}: you slept ${f.hours_slept} hours.${skip ? ` Keep ${what === "gym" || !what ? "the training" : "the " + what} short and easy.` : ""}`; }
  const t = f.third_short_night ? ` That is short night number ${f.third_short_night.short_nights} within 7 days, ${f.third_short_night.average_hours} hours on average.` : "", b = f.booked_today_and_tomorrow, one = b.find((x) => x.training) ?? b.filter((x) => !x.all_day).at(-1) ?? b[0];
  return `A lighter day: you slept ${f.hours_slept} hours.${t} ${one ? `${one.title} is booked ${one.day}${one.start ? " at " + one.start : ""}: make it shorter or move it, and keep the rest light.` : f.nothing_booked ? "Nothing is booked today or tomorrow: keep training light and go to bed early." : `Leave more time before ${f.stays_as_it_is[0].title}${f.stays_as_it_is[0].start ? " at " + f.stays_as_it_is[0].start : ""}, and keep the rest of the day light.`}`;
}
const TASK = { "sleep.low": "Give him ONE idea for a lighter day. Something is booked: name one entry of the list by its title and say what to do with it (move, shorten or keep easy), a training first. What stands in stays_as_it_is (a dentist, a flight, a meeting) is never made easy, short or moved: at most say to leave more time before it. If booked_today_and_tomorrow is empty and something stays as it is: name one light thing for the rest of the day, and at most the extra time before it. Nothing is booked: say that nothing is booked and name one thing to keep light. If third_short_night is there, begin with it and its average.",
  "kind.word": "Write ONE short kind sentence to him about what he said, as a person who cares. No advice, no plan, no silver lining, nothing about records.",
  "next.waiting": "In ONE short sentence, name the thing that waits next, by its name, as a friendly pointer. No pushing.",
  "budget.passed": "Tell him that this budget is passed, with what is spent, the budget and how much it is over.", "calendar.overlap": "Say which two entries overlap and by how many minutes, and give ONE way out with a free time from the facts." };
const RULES = "\n\n# Now\nYou add one idea to an answer. The program found these facts and saved everything already. Write one to three short sentences to him (you), no heading, no list, no question. Talk like the chief you are, plainly; start with the idea or the fact, not with a word like propose. Use only the facts: every number, time and name must stand in them; add no number of your own, not even a length of time or a bedtime. Nothing is changed by you: it is your advice, never say that something was moved, cancelled or changed. ";
const DONE = /\b(?:I(?:['’]ve| have|['’]ll| will)?|(?:has|have|was|were|is|are) (?:now )?(?:been )?)\s*(?:moved|cancell?ed|changed|deleted|shortened|rescheduled|booked it|dropped)\b/i;
export function fits(text, idea, now) {   // the words are used only when they say what the facts say
  const t = String(text ?? "").trim(), f = idea.facts, has = (s) => String(s).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2).some((w) => t.toLowerCase().includes(w)); if (!t || t.length > 480 || t.split(/(?<=[.!?])\s+/).length > 4 || DONE.test(t) || /\?/.test(t)) return false;
  if (unknownNumbers(t, allowed([f], idea.kind === "kind.word" ? [f.his_words] : [], now)).length) return false; const num = (n) => new RegExp(`(?<![\\d.])${String(n).replace(".", "\\.")}(?![\\d]|\\.\\d)`).test(t.replace(/(?<=\d),(?=\d{3})/g, ""));
  if (idea.kind === "kind.word") return t.length < 200 && /\w+\W+\w+/.test(t) && !/^\W*(ok|okay|noted|done|saved)\b/i.test(t) && t.split(/(?<=[.!])\s+/).length <= 2 && !ADVICE.test(t);
  if (idea.kind === "next.waiting") return has(idea.title) && !/\b(?:done|finished|completed|behind you|over|passed|out of the way|taken care of)\b/i.test(t) && t.split(/(?<=[.!])\s+/).length <= 2;
  if (idea.kind === "budget.passed") return num(f.spent) && num(f.amount);
  if (idea.kind === "calendar.overlap") return has(f.new_entry.title) && has(f.overlaps.title);
  const stays = (f.stays_as_it_is ?? []).map((b) => b.title), names = (x, title) => title.toLowerCase().split(/[^\p{L}]+/u).filter((w) => w.length > 3 && !/^(?:with|appointment|session)$/.test(w)).some((w) => x.toLowerCase().includes(w));
  if (t.split(/(?<=[.!;])\s+|,\s+(?:and|but)\s+|\s+and\s+/).some((x) => EASY.test(x) && stays.some((s) => names(x, s)))) return false;   // nobody keeps a dentist easy
  if (f.his_question) return /^\W*(yes|no|skip|rest|go|don'?t|do it|not today|take|keep|leave)\b/i.test(t) && !(f.hours_slept < 5 && !skips(f) && /^\W*(yes|go|do it)\b/i.test(t)) && !(f.hours_slept < 5 && skips(f) && /^\W*(no|go|do it)\b/i.test(t));
  if (f.third_short_night && !num(f.third_short_night.average_hours)) return false;
  return f.nothing_booked ? /\b(nothing|no|not|free|empty|clear|open)\b/i.test(t) : f.booked_today_and_tomorrow.length ? f.booked_today_and_tomorrow.some((b) => has(b.title)) : stays.some((s) => names(t, s)) || /\b(train\w*|rest|light\w*|easy|bed|nap|slow\w*)\b/i.test(t);
}
// ---- the one idea for this message, or null. word(system, input) calls the model and returns its text or null; it must not throw.
export async function ideaFor({ bus, root, requestId, message, role, now, word, partial = false, only = null, own = "", meaning = null }) {
  if (!requestId) return null; const store = bus.store, mine = store.db.prepare("select id from events where request_id = ? and state = 'done' and type not like 'imported.%' order by seq").all(requestId).map((r) => store.get(r.id)); if (!mine.length) return null;
  for (const e of mine) for (const a of store.search({ type: "alert.raised", includeTests: true, limit: 200 })) if (a.follows === e.id && a.result?.answer && a.fields.by === "code") return { text: a.result.answer, kind: a.fields.kind, again: true };   // this message is done again after a stop: the same idea, he has not seen it yet
  let idea = null; for (const find of only ? [overlapFacts, budgetFacts] : [kindFacts, overlapFacts, budgetFacts, sleepFacts, ...(partial ? [] : [waitingFacts])]) { for (const event of mine) { try { idea = find({ bus, root, event, message, now, meaning }); } catch { idea = null; } if (idea) break; } if (idea) break; }
  if (!idea) return null; const asked = idea.kind === "sleep.low" && !!idea.facts.his_question;
  if (idea.kind === "sleep.low" && !asked && (meaning ? !!meaning.asks : asksToo(message)) && own && !/^\W*(?:ok|okay|noted|done)\W*$/i.test(own)) return null;   // his question has its answer; no second idea
  const words = await word(`${role}${RULES}${asked ? "He asks something in his message (his_question). Answer it first and directly (Yes or No, and what to do today), with the short night as the reason. After less than 5 hours the answer is always: no training today. That answer is the idea; add no second one. One or two sentences. What stands in stays_as_it_is is never made easy or moved." : TASK[idea.kind]}`.trim(), JSON.stringify(idea.facts)), ok = fits(words, idea, now), text = (ok ? words.trim().replace(/\s*\n+\s*/g, " ") : plain(idea)) + (idea.detail.doctor ? " " + DOCTOR : "");
  store.tx(() => { const e = store.publish({ type: "alert.raised", from: "coo", to: null, request_id: requestId + "#idea", item: idea.kind, status: "raised", follows: idea.follows, fields: { kind: idea.kind, detail: idea.detail, summary: null, by: "code", worded_by: ok ? "model" : "code" }, new: false, test: 0, host_msg: false, woken: true }).event; store.setState(e.id, "done", { result: { answer: text } }); });
  return { instead: asked, text, kind: idea.kind, by: ok ? "model" : "code", rejected: ok ? undefined : words };
}
