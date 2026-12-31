// Field checks. Every error is short and says what to correct. Refuses card-like and token-like values.
import { KINDS } from "./units.js";
import { AGENTS, TYPES, ITEM_STATUS, OWNER_FILE, mayRequest } from "./config.js";
import { check } from "../../app/filter.mjs";
import { cleanFields, columnsFor, squash } from "./topicdef.js";

// The second lock: the same rules as the filter in front of the AI (app/filter.mjs). The names of the fields are looked at too.
export const secretLike = (value) => !check(value).ok;
const isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s);
const addMinutes = (s, m) => { const d = new Date(s.replace(" ", "T") + ":00Z"); d.setUTCMinutes(d.getUTCMinutes() + m); return d.toISOString().slice(0, 16).replace("T", " "); };
const addDays = (s, n) => { const d = new Date(s + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const isTime = (s) => /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(s);
export const isTest = (item) => typeof item === "string" && item.toLowerCase().startsWith("test-");

// from = the caller the HOST named (never a model field). Returns { ok:true, ev } or { ok:false, error }.
export function validatePublish(from, p) {
  const bad = (error) => ({ ok: false, error });
  if (!AGENTS.includes(from)) return bad("unknown sender: the host did not name one of the five agents");
  if (!p || typeof p !== "object") return bad("send an object with type and the fields for that type");
  const ids = Object.fromEntries(["moves", "follows", "delete_of"].filter((k) => /^(?:bus-\d+-\d+|line-[0-9a-f]{12})$/.test(p[k] ?? "")).map((k) => [k, "id"]));   // an event ID is made by code: its digits are no card number
  if (secretLike({ ...p, ...ids })) return bad("refused: the event looks like it holds a card number, password or token; leave it out");   // first, so no other error text can repeat a part of it
  if (!TYPES.includes(p.type)) return bad(`unknown type "${String(p.type).slice(0, 40)}": use one of ${TYPES.join(", ")}`);
  if (p.to !== undefined && !AGENTS.includes(p.to)) return bad(`unknown agent "${String(p.to).slice(0, 20)}": use one of ${AGENTS.join(", ")}`);
  const ev = { type: p.type, from, to: p.to ?? null, request_id: p.request_id ? String(p.request_id).slice(0, 60) : null, item: p.item ? String(p.item).trim().replace(/\s+/g, " ").slice(0, 120) : null, status: p.status ?? null, follows: p.follows ?? null, fields: {}, new: p.new === true };
  const need = (k) => (p[k] === undefined || p[k] === null || p[k] === "" ? `missing ${k}` : null);
  let e;
  switch (p.type) {
    case "purchase.recorded": {
      const follow = p.status === "corrected" || p.status === "refunded";   // a correction or a refund belongs to the owner of the purchase it follows (handover 57, A1): code finds it
      const ownerGiven = !!p.owner;
      if (!p.owner && !follow && (from === "clo" || from === "cho")) p = { ...p, owner: from }; // a chief told directly owns a NEW purchase unless it says otherwise
      const askOwner = !p.owner && !follow && (from === "coo" || from === "cfo");   // the owner may be left out: code takes the owner of the same item bought before, else says to ask the CEO
      e = need("item") || need("status") || need("amount") || (follow || askOwner ? null : need("owner"));
      if (e) return bad(e + " (purchase.recorded needs item, status planned or paid, amount, currency, owner clo or cho)");
      if (!ITEM_STATUS.includes(p.status)) return bad("status must be planned, paid, corrected (a corrected amount for an item already paid) or refunded (money back)");
      if (p.owner && !["clo", "cho"].includes(p.owner)) return bad("owner must be clo or cho (the chief that owns the item)");
      if (!(Number(p.amount) > 0)) return bad("amount must be a number above 0");
      ev.to = "cfo"; ev.fields = { amount: Number(p.amount), currency: String(p.currency || "DOP").toUpperCase().slice(0, 4), owner: p.owner ?? null, owner_given: ownerGiven, owner_unknown: askOwner, ...(p.budget ? { budget: String(p.budget).slice(0, 60) } : {}), note: p.note ? String(p.note).slice(0, 200) : null, topic: p.topic ? String(p.topic).slice(0, 60) : null };
      const o = mayRequest(from, p.type, p.owner ?? from); if (o) return bad(o);
      break;
    }
    case "topic.created": {
      e = need("owner") || need("name");
      if (e) return bad(e + " (topic.created needs owner cho, clo or cfo, name and columns: the columns the CEO asked for; run ID and event ID are added by code)");
      const name = String(p.name).trim().replace(/\s+/g, " ");
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
      if (!/^[A-Za-z0-9][A-Za-z0-9 -]{0,58}$/.test(name) || !slug) return bad("the topic name may hold letters, digits, spaces and hyphens only");
      let def = null;
      if (Array.isArray(p.fields) && p.fields.length) { const c = cleanFields(p.fields); if (!c.ok) return bad(c.error); c.fields.sort((x, y) => (squash(y.name) === "date") - (squash(x.name) === "date")); /* the date is the first column of every file */ def = { name, owner: p.owner, fields: c.fields }; }
      const cols = (def ? columnsFor(def).filter((c) => !/^(run id|event id)$/i.test(c)) : Array.isArray(p.columns) ? p.columns : []).map((c) => String(c).trim().replace(/\s+/g, " ")).filter(Boolean);
      if (cols.length < 2 || cols.length > 30 || cols.some((c) => c.length > 60 || /[|\n]/.test(c))) return bad("give 2 to 30 column names (no | in a name); run ID and event ID are added by code");
      const all = [...cols.filter((c) => !/^(run id|event id)$/i.test(c)), "run ID", "event ID"];
      const o = mayRequest(from, p.type, p.owner); if (o) return bad(o);
      if (!def) {   // only column names given: text fields, the first one that is not the date is required
        const c = cleanFields(cols.filter((x) => !["runid", "eventid"].includes(squash(x))).map((x) => ({ name: x.slice(0, 40).replace(/,/g, " "), type: "text" })));
        if (c.ok) { const first = c.fields.find((f) => !squash(f.name).startsWith("date")); if (first) first.required = true; def = { name, owner: p.owner, fields: c.fields }; }
      }
      ev.to = p.owner; ev.item = name; ev.status = "created"; ev.fields = { owner: p.owner, name, file: slug + ".md", columns: all.join(", "), def, required: def ? def.fields.filter((f) => f.required).map((f) => f.name) : [] };
      break;
    }
    case "topic.field_added": {
      e = need("owner") || need("name") || need("fields");
      if (e) return bad(e + " (topic.field_added needs owner, name of the topic and fields with the one new field)");
      const c = cleanFields([].concat(p.fields).slice(0, 1)); if (!c.ok) return bad(c.error);
      const o = mayRequest(from, "topic.created", p.owner); if (o) return bad(o);
      const { required, ...field } = c.fields[0];   // a field added later is always optional
      ev.to = p.owner; ev.item = String(p.name).trim().slice(0, 60); ev.status = "changed"; ev.fields = { owner: p.owner, name: ev.item, field };
      break;
    }
    case "record.takenback": {
      const o = mayRequest(from, p.type); if (o) return bad(o); if (!p.follows) return bad("missing follows (record.takenback needs the record he means)");
      ev.status = p.status === "put back" ? "put back" : "taken back"; ev.fields = {};
      break;
    }
    case "setting.changed": {   // his standard unit for one kind of number (handover 66): only the program publishes it
      const o = mayRequest(from, p.type); if (o) return bad(o); if (!KINDS[p.item]?.includes(p.unit)) return bad("a setting needs a kind of number and one of its units");
      ev.item = p.item; ev.status = p.unit; ev.fields = { unit: p.unit };
      break;
    }
    case "alert.raised": {
      e = need("kind");
      if (e) return bad(e + " (alert.raised needs kind, for example sleep.low with detail hours)");
      const o = mayRequest(from, p.type); if (o) return bad(o);
      ev.to = null; ev.item = String(p.kind).slice(0, 60); ev.status = "raised";
      ev.fields = { kind: String(p.kind).slice(0, 60), detail: p.detail && typeof p.detail === "object" ? JSON.parse(JSON.stringify(p.detail).slice(0, 600)) : {}, summary: p.summary ? String(p.summary).slice(0, 300) : null };
      break;
    }
    case "ceo.asked": {
      e = need("question");
      if (e) return bad(e + " (ceo.asked needs the question; pending holds the request to finish once the CEO answers)");
      ev.to = null; ev.item = ev.item ?? null;
      ev.fields = { question: String(p.question).slice(0, 500), options: Array.isArray(p.options) ? p.options.slice(0, 6).map((x) => String(x).slice(0, 60)) : [], pending: p.pending && typeof p.pending === "object" ? JSON.parse(JSON.stringify(p.pending).slice(0, 1500)) : null };
      break;
    }
    case "owner.changed": {
      e = need("item") || need("to_owner");
      if (e) return bad(e + " (owner.changed needs item and to_owner, cho or clo: the owner the CEO named)");
      if (!["clo", "cho"].includes(p.to_owner)) return bad("to_owner must be clo or cho");
      const o = mayRequest(from, p.type); if (o) return bad(o);
      ev.to = p.to_owner; ev.status = "moved"; ev.fields = { to_owner: p.to_owner, from_owner: null, amount: null, currency: null };
      break;
    }
    case "budget.set": {
      e = need("item") || need("amount");
      if (e) return bad(e + " (budget.set needs item, amount, currency, reason)");
      if (!(Number(p.amount) > 0)) return bad("amount must be a number above 0");
      if (p.period !== undefined && !["week", "month", "year"].includes(p.period)) return bad("period must be week, month or year");
      ev.to = "cfo"; ev.status = "set"; ev.fields = { amount: Number(p.amount), currency: String(p.currency || "DOP").toUpperCase().slice(0, 4), period: p.period ?? "week", reason: p.reason ? String(p.reason).slice(0, 200) : "" };
      const o = mayRequest(from, p.type); if (o) return bad(o);
      break;
    }
    case "record.logged": {
      if (p.owner === "cos" && p.item) {   // an open item without a date (handover 70): open until it is done
        const o = mayRequest(from, p.type, p.owner); if (o) return bad(o); ev.to = "cos"; ev.status = p.status === "done" ? "done" : "open"; ev.fields = { owner: "cos", topic: null, values: null, note: ev.status, amount: null, currency: null };
        break;
      }
      e = need("owner") || need("item");
      if (e) return bad(e + " (record.logged needs owner cho, clo or cfo, item, and a note)");
      if (!OWNER_FILE[p.owner]) return bad("owner must be cho, clo or cfo");
      const o = mayRequest(from, p.type, p.owner); if (o) return bad(o);
      const values = p.values && typeof p.values === "object" && !Array.isArray(p.values) ? Object.fromEntries(Object.entries(p.values).slice(0, 30).map(([k, v]) => [String(k).slice(0, 60), String(v).slice(0, 300)])) : null;
      if ((!values || !Object.keys(values).length) && !(p.note && String(p.note).trim().length >= 1)) return bad("nothing to record: give the values the CEO said by column name (values, with topic) or a note that holds his words (note); a record with neither would lose what he said");
      if (values && !p.topic) return bad("values go under the columns of a topic: set topic (bus_read view topics lists them), or log a note without values");
      ev.to = p.owner; ev.fields = { owner: p.owner, topic: p.topic ? String(p.topic).slice(0, 60) : null, values, note: p.note ? String(p.note).slice(0, 300) : "", amount: p.amount ?? null, currency: p.currency ?? null };
      break;
    }
    case "calendar.requested": {
      if (p.delete_of) {   // a delete keeps today's approval path (handover 57, B10): request -> delete-pending-approval -> approve -> deleted, all with the journal event ID
        const wants = p.approved === true || p.order === true;
        if (wants && from !== "coo") return bad("only the COO may approve or order a delete, and only on the CEO's own words (ceo_words)");
        if (from === "coo" && !p.ceo_words) return bad("missing ceo_words: quote the CEO's words exactly (ceo_words)");
        if (from !== "coo" && !p.reason) return bad("missing reason: say why the delete is asked for (a chief's request waits for the CEO's approval)");
        ev.to = "cos"; ev.item = ev.item ?? "delete " + String(p.delete_of).slice(0, 60); ev.status = "delete-requested";
        ev.fields = { delete_of: String(p.delete_of).slice(0, 80), ceo_words: p.ceo_words ? String(p.ceo_words).slice(0, 300) : null, reason: p.reason ? String(p.reason).slice(0, 300) : null, approved: p.approved === true, order: p.order === true, title: "delete " + String(p.delete_of).slice(0, 60) };
        break;
      }
      e = need("title") || need("start");
      if (e) return bad(e + " (calendar.requested needs title and start as YYYY-MM-DD HH:MM; end is optional for an appointment, all_day true for whole days)");
      if (p.delete === true || /^delete/i.test(String(p.action || ""))) return bad("refused: deletes need the CEO's approval and are not done on the bus");
      let start = String(p.start), end = p.end ? String(p.end) : null, note = null; let allDay = null;
      if (p.all_day === true) {
        if (!isDay(start.slice(0, 10)) || (end && !isDay(end.slice(0, 10)))) return bad("all_day entries need start (and end) as YYYY-MM-DD");
        // 58 step 1: an end WITH a time (YYYY-MM-DD 00:00) is the exclusive end (midnight after the last day); an end that is a plain day is the last day itself.
        const first = start.slice(0, 10), midnightEnd = !!end && /^\d{4}-\d{2}-\d{2}[ T]00:00(:00)?$/.test(end.trim());
        let last = end ? end.slice(0, 10) : first; if (midnightEnd && last > first) last = addDays(last, -1);
        if (last < first) return bad("end must not be before start");
        end = addDays(last, 1) + " 00:00"; start = first + " 00:00"; // stored: start 00:00, end 00:00 of the day after the last day
        allDay = { days: Math.round((Date.parse(last) - Date.parse(first)) / 864e5) + 1, last_day: last, first_day: first };
      } else {
        if (!isTime(start)) return bad("start must look like 2027-01-19 14:00 (add all_day true for a whole day)");
        if (!end) { end = addMinutes(start, 60); note = `no end time was given, so one hour was used (${start.slice(11)} to ${end.slice(11)}); tell the CEO that`; }
        else if (!isTime(end)) return bad("end must look like 2027-01-19 15:00");
        if (end <= start) return bad("end must be after start");
      }
      if (p.block === "busy" && from !== "coo") return bad("only the COO may block time, and only on the CEO's own words: a chief's entry never blocks (block busy)");
      if (p.block === "busy" && !String(p.ceo_words ?? "").trim()) return bad("block busy needs ceo_words: quote the CEO's own words that made it busy; without them leave block out");
      ev.to = "cos"; ev.item = ev.item ?? String(p.title).trim().slice(0, 120); ev.status = p.moves ? "move-requested" : "requested";
      ev.fields = { title: String(p.title).slice(0, 120), domain: ["CHO", "CSP", "CDO", "CFO", "CFA", "CLO", "CSO", "CCO", "COO", "COS"].includes(String(p.domain ?? "").toUpperCase()) ? String(p.domain).toUpperCase() : (["cho", "cfo", "clo"].includes(from) ? from.toUpperCase() : "COO"), start, end, all_day: allDay, moves: p.moves ?? null, block: p.block === "busy" ? "busy" : null, private: p.private === true, ceo_words: p.ceo_words ? String(p.ceo_words).slice(0, 200) : null, note };
      break;
    }
    case "question.asked": {
      e = need("to") || need("question");
      if (e) return bad(e + " (question.asked needs to, and the question)");
      ev.fields = { question: String(p.question).slice(0, 500) };
      ev.item = ev.item ?? null;
      break;
    }
  }
  ev.test = isTest(ev.item) || isTest(ev.fields?.title) ? 1 : 0;
  return { ok: true, ev };
}
