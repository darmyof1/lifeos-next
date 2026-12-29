// The bus store: one event table (only the state column ever changes), a history table with every state change,
// pending writes (so a crash between two lines can be completed without a duplicate), and notices for the CEO.
import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import { createDailyLog } from "./dailylog.js";

export function openStore(path, { now = () => Date.now(), logDir = null } = {}) {
  const db = new DatabaseSync(path);
  const dlog = logDir ? createDailyLog(logDir, now) : null;
  const L = (fn) => { if (dlog) { try { fn(dlog); } catch { /* the readable log never blocks a write */ } } };
  db.exec(`pragma journal_mode = wal; pragma busy_timeout = 15000;
    create table if not exists events (
      seq integer primary key autoincrement, id text unique not null, request_id text not null, ts integer not null,
      from_agent text not null, to_agent text, type text not null, item text, status text, follows text,
      fields_json text not null, state text not null, reason text, result_json text, test integer not null default 0,
      dedupe_key text unique not null, base_key text not null default '', item_norm text, host_msg integer not null default 0, woken integer not null default 0, attempts integer not null default 0, deadline integer);
    create table if not exists inbound (session_key text primary key, message_id text not null, ts integer not null);
    create table if not exists history (hid integer primary key autoincrement, event_id text not null, ts integer not null, state text not null, note text);
    create table if not exists writes (event_id text not null, tag text not null default '', agent text not null, file text not null, line text not null, done integer not null default 0, primary key (event_id, tag));
    create table if not exists calls (cid integer primary key autoincrement, ts integer not null, from_agent text not null, tool text not null, outcome text not null, event_id text, detail text);
    create table if not exists missing (event_id text not null, tag text not null default '', kind text not null, ts integer not null, primary key (event_id, tag, kind));
    create table if not exists filestate (agent text not null, file text not null, lines integer not null, hash text not null, primary key (agent, file));
    create table if not exists notices (nid integer primary key autoincrement, event_id text unique not null, ts integer not null, text text not null, shown integer not null default 0);`);
  const tx = (fn) => { db.exec("begin immediate"); try { const r = fn(); db.exec("commit"); return r; } catch (e) { db.exec("rollback"); throw e; } };
  const row = (r) => (r ? { ...r, fields: JSON.parse(r.fields_json), result: r.result_json ? JSON.parse(r.result_json) : null } : null);
  const ymd = (t) => new Date(t - 4 * 3600 * 1000).toISOString().replace(/[-:T]/g, "").slice(0, 14);
  const norm = (s) => String(s ?? "").toLowerCase().replace(/\s*\([^)]*\)\s*$/, "").trim().replace(/\s+/g, " ");   // "tea set (second one)" is the item "tea set"
  const keyOf = (ev) => createHash("sha256").update([ev.request_id, ev.type, ev.type === "record.logged" && ev.fields?.values && Object.values(ev.fields.values).some((v) => !/\d/.test(v)) ? "" : norm(ev.item), ev.status ?? "", ev.fields?.owner ?? "", ev.fields?.amount ?? "", ev.fields?.currency ?? "", ev.type === "question.asked" ? ev.fields.question : ev.type === "calendar.requested" ? ev.fields.start + "|" + ev.fields.end : ev.type === "record.logged" ? (ev.fields.values ? "values|" + ev.fields.topic + "|" + JSON.stringify(Object.entries(ev.fields.values).map(([k, x]) => [k.toLowerCase().trim(), String(x).toLowerCase().trim()]).sort()) : ev.fields.note + "|" + (ev.fields.file ?? "")) : ""].join("|")).digest("hex");
  // The same CEO message reaching another session again (a redelivery) makes the agent call the bus a second time, maybe with other words. Same request, same type, the other session,
  // and the same substance (record: owner, topic and every number; budget: amount, currency, period and a shared word; calendar: start, end and a shared word) = the same event.
  const STOP = new Set(["the", "a", "an", "my", "of", "with", "for", "and", "to", "budget", "monthly", "weekly", "yearly", "month", "week", "year", "new", "set"]);
  const words = (t) => new Set(String(t ?? "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)));
  const share = (a, b) => { const x = words(a), y = words(b); for (const w of x) { if (y.has(w) || [...y].some((v) => v.startsWith(w) || w.startsWith(v))) return true; } return false; };
  const thing = (item, f) => Object.entries(f.values ?? {}).filter(([k, v]) => !/date|time|day|run|event|\bid\b|note|comment/i.test(k) && !/\d/.test(v)).map(([, v]) => v).join(" ") || item;
  const within = (a, b) => [...a].every((w) => [...b].some((v) => v.startsWith(w) || w.startsWith(v)));
  const sameThing = (a, b) => { const x = words(a), y = words(b); return !x.size || !y.size || within(x, y) || within(y, x); };
  const nums = (f) => (JSON.stringify([f.values ? Object.entries(f.values).filter(([k]) => !/date|time|day|run|event|\bid\b/i.test(k)).map(([, v]) => v) : [], f.note ?? ""]).replace(/\d{4}-\d{2}-\d{2}/g, " ").replace(/\b[a-z]+-\d{8}-\d{4}\b/gi, " ").match(/\d+(?:[.,]\d+)?/g) ?? []).map((n) => n.replace(",", ".")).filter((n, i, a) => a.indexOf(n) === i).sort().join("|");   // each number once: a value that is also in the note is one number
  function sameMessageAgain(ev, requestId) {
    if (!["record.logged", "budget.set", "calendar.requested"].includes(ev.type) || ev.fields.delete_of || ev.fields.moves) return null;
    const rows = db.prepare("select * from events where request_id = ? and type = ? and state != 'failed' order by seq").all(requestId, ev.type);
    return rows.find((o) => {
      const f = JSON.parse(o.fields_json);
      // 59 point 2: in ONE message, the same owner, topic and numbers is the same record, in whatever words (the agent says new true for a real second one)
      // correction C: in one session it must also be the same thing; a redelivery in another session words it differently, so there the numbers decide
      const redelivered = ev.host_msg && f._sess && ev.fields._sess && f._sess !== ev.fields._sess;
      if (ev.type === "record.logged") return !ev.new && f.owner === ev.fields.owner && norm(f.topic ?? "") === norm(ev.fields.topic ?? "") && nums(f) !== "" && nums(f) === nums(ev.fields) && (redelivered || sameThing(thing(o.item, f), thing(ev.item, ev.fields)));
      if (!ev.host_msg || !f._sess || !ev.fields._sess || f._sess === ev.fields._sess) return false;
      if (ev.type === "budget.set") return f.amount === ev.fields.amount && (f.currency ?? "") === (ev.fields.currency ?? "") && (f.period ?? "") === (ev.fields.period ?? "") && share(o.item, ev.item);
      return f.start === ev.fields.start && f.end === ev.fields.end && share(f.title ?? o.item, ev.fields.title ?? ev.item);
    }) ?? null;
  }
  const hist = (id, state, note) => db.prepare("insert into history (event_id, ts, state, note) values (?,?,?,?)").run(id, now(), state, note ?? null);
  const api = {
    db, tx,
    // Stores an event once. The same request ID, type, item and status returns the first event (duplicate:true).
    publish(ev, { deadlineMs = 120000 } = {}) {
      return tx(() => {
        const t = now();
        const requestId = ev.request_id ?? `auto-${t}-${Math.floor(Math.random() * 1e6)}`;
        const probe = { ...ev, request_id: requestId };
        const base = keyOf(probe);
        // new:true is a second real event: it adds the number of earlier events of the same kind to the key
        const key = ev.new ? base + "|new:" + (db.prepare("select count(*) c from events where base_key = ?").get(base).c) : base;
        const old = db.prepare("select * from events where dedupe_key = ?").get(key);
        if (old) return { event: row(old), duplicate: true };
        const twin = ev.request_id ? sameMessageAgain(ev, requestId) : null;   // the same fact again in one message, or the same CEO message delivered again, worded differently by the agent
        if (twin) return { event: row(twin), duplicate: true };
        const n = (db.prepare("select coalesce(max(seq),0) + 1 as n from events").get().n);
        const id = `bus-${ymd(t)}-${String(n).padStart(4, "0")}`;
        db.prepare("insert into events (id, request_id, ts, from_agent, to_agent, type, item, status, follows, fields_json, state, test, dedupe_key, base_key, item_norm, host_msg, woken, deadline) values (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
          .run(id, requestId, t, ev.from, ev.to, ev.type, ev.item, ev.status, ev.follows, JSON.stringify(ev.fields), "accepted", ev.test, key, base, norm(ev.item), ev.host_msg ? 1 : 0, ev.woken ? 1 : 0, t + deadlineMs);
        hist(id, "accepted", null);
        const made = db.prepare("select * from events where id = ?").get(id);
        L((d) => d.event({ ...made, fields: JSON.parse(made.fields_json), fields_json: undefined }));
        return { event: row(made), duplicate: false };
      });
    },
    get: (id) => row(db.prepare("select * from events where id = ?").get(id)),
    // The only edit an event ever gets: its state (and reason/result with it). Every change is also written to history.
    setState(id, state, { reason = null, result = null, attempts = null, deadline = null } = {}) {
      return tx(() => {
        db.prepare("update events set state = ?, reason = coalesce(?, reason), result_json = coalesce(?, result_json), attempts = coalesce(?, attempts), deadline = coalesce(?, deadline) where id = ?")
          .run(state, reason, result === null ? null : JSON.stringify(result), attempts, deadline, id);
        hist(id, state, reason);
        const e = db.prepare("select state, reason, result_json, attempts, deadline from events where id = ?").get(id);
        L((d) => d.state(id, { state: e.state, reason: e.reason, result: e.result_json ? JSON.parse(e.result_json) : null, attempts: e.attempts, deadline: e.deadline, ts: now() }));
      });
    },
    setStatus(id, status) { db.prepare("update events set status = ? where id = ?").run(status, id); L((d) => d.status(id, status)); },
    // A wrong status is put right by a NEW entry; the old one is not edited.
    correctStatus(id, status, why) {
      const o = this.get(id), made = this.publish({ type: "status.corrected", from: "coo", to: null, request_id: "fix:" + id, item: o.item, status, follows: id, fields: { was: o.status, why }, new: false, test: 0, host_msg: false, woken: false }).event;
      this.setState(made.id, "done"); return made.id;
    },
    restoreStatus(o) { db.prepare("update events set status = ? where id = ?").run(o.status, o.id); },
    // Atomic claim: only one process can take an event whose limit has passed (the plugin may be loaded in more than one process).
    claim(id, oldDeadline, newDeadline) { return db.prepare("update events set deadline = ? where id = ? and deadline = ? and state in ('accepted','delivered')").run(newDeadline, id, oldDeadline).changes === 1; },
    logCall: (from_agent, tool, outcome, event_id = null, detail = null) => db.prepare("insert into calls (ts, from_agent, tool, outcome, event_id, detail) values (?,?,?,?,?,?)").run(now(), String(from_agent), tool, outcome, event_id, detail ? String(detail).slice(0, 160) : null),
    history: (id) => db.prepare("select ts, state, note from history where event_id = ? order by hid").all(id),
    unfinished: () => db.prepare("select * from events where state in ('accepted','delivered') order by seq").all().map(row),
    recentSame({ type, item, status, owner, amount, sinceMs, excludeRequest }) {
      const rows = db.prepare("select * from events where type = ? and item_norm = ? and status = ? and ts >= ? and request_id != ? and state != 'failed' order by seq").all(type, norm(item), status, now() - sinceMs, excludeRequest);
      return rows.map(row).find((r) => r.fields.owner === owner && r.fields.amount === amount) ?? null;
    },
    search({ agent, item, status, type, since, includeTests = false, named = false, limit = 50 } = {}) {
      let q = "select * from events where 1=1"; const a = [];
      if (agent) { q += " and (from_agent = ? or to_agent = ?)"; a.push(agent, agent); }
      if (item) { q += " and item_norm = ?"; a.push(norm(item)); }
      if (status) { q += " and status = ?"; a.push(status); }
      if (type) { q += " and type = ?"; a.push(type); }
      if (since) { q += " and ts >= ?"; a.push(since); }
      if (!includeTests && !named) q += " and test = 0";
      q += " order by seq desc limit ?"; a.push(limit);
      return db.prepare(q).all(...a).map(row);
    },
    // every line the bus wrote (done = 1) so the check can compare it with its file
    doneWrites: () => db.prepare("select w.* from writes w join events e on e.id = w.event_id where w.done = 1 and e.state = 'done' order by w.rowid").all(),
    // a problem line is remembered once, so it alerts once; when it is fine again the memory is cleared and a new loss alerts again
    setFileState: (agent, file, lines, hash) => db.prepare("insert into filestate (agent, file, lines, hash) values (?,?,?,?) on conflict(agent, file) do update set lines = excluded.lines, hash = excluded.hash").run(agent, file, lines, hash),
    fileStates: () => db.prepare("select * from filestate order by agent, file").all(),
    markProblem: (event_id, tag, kind) => db.prepare("insert or ignore into missing (event_id, tag, kind, ts) values (?,?,?,?)").run(event_id, tag, kind, now()).changes === 1,
    problems: () => db.prepare("select event_id, tag, kind from missing").all(),
    clearProblem: (event_id, tag, kind) => db.prepare("delete from missing where event_id = ? and tag = ? and kind = ?").run(event_id, tag, kind),
    addWrite: (event_id, tag, agent, file, line, { quiet = false } = {}) => { const c = db.prepare("insert or ignore into writes (event_id, tag, agent, file, line) values (?,?,?,?,?)").run(event_id, tag, agent, file, line); if (!quiet && c.changes) L((d) => d.line({ event_id, tag, agent, file, line })); return c; },
    writesOf: (event_id) => db.prepare("select * from writes where event_id = ? order by rowid").all(event_id),
    pendingWrites: () => db.prepare("select * from writes where done = 0 order by rowid").all(),
    markWrite: (event_id, tag, { quiet = false } = {}) => { const c = db.prepare("update writes set done = 1 where event_id = ? and tag = ?").run(event_id, tag); if (!quiet) L((d) => d.written(event_id, tag)); return c; },
    // One notice per event: returns true only the first time.
    addNotice: (event_id, text) => { const ts = now(); const ok = db.prepare("insert or ignore into notices (event_id, ts, text) values (?,?,?)").run(event_id, ts, text).changes === 1; if (ok) L((d) => d.notice(event_id, text, ts)); return ok; },
    // Used only to rebuild an empty store from the readable log (see dailylog.js): the rows come back exactly as they were.
    restoreEvent(o) {
      const f = JSON.stringify(o.fields);
      db.prepare("insert or ignore into events (seq, id, request_id, ts, from_agent, to_agent, type, item, status, follows, fields_json, state, reason, result_json, test, dedupe_key, base_key, item_norm, host_msg, woken, attempts, deadline) values (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
        .run(o.seq, o.id, o.request_id, o.ts, o.from_agent, o.to_agent, o.type, o.item, o.status, o.follows, f, o.state, o.reason, o.result_json, o.test, o.dedupe_key, o.base_key, o.item_norm, o.host_msg, o.woken, o.attempts, o.deadline);
      db.prepare("insert into history (event_id, ts, state, note) values (?,?,?,?)").run(o.id, o.ts, "accepted", null);
    },
    restoreState(o) {
      db.prepare("update events set state = ?, reason = ?, result_json = ?, attempts = ?, deadline = ? where id = ?").run(o.state, o.reason ?? null, o.result === null || o.result === undefined ? null : JSON.stringify(o.result), o.attempts ?? 0, o.deadline ?? null, o.id);
      db.prepare("insert into history (event_id, ts, state, note) values (?,?,?,?)").run(o.id, o.ts ?? now(), o.state, o.reason ?? null);
    },
    restoreNotice(o) { db.prepare("insert or ignore into notices (event_id, ts, text) values (?,?,?)").run(o.event_id, o.ts ?? now(), o.text); },
    recordInbound: (session_key, message_id) => db.prepare("insert into inbound (session_key, message_id, ts) values (?,?,?) on conflict(session_key) do update set message_id = excluded.message_id, ts = excluded.ts").run(session_key, String(message_id), now()),
    latestInbound: (session_key) => db.prepare("select message_id from inbound where session_key = ?").get(session_key)?.message_id ?? null,
    norm,
    itemNames: () => db.prepare("select item, max(seq) s from events where item is not null and type in ('purchase.recorded','record.logged','budget.set') group by item_norm order by s desc").all().map((r) => r.item),
    notices: (onlyUnshown = false) => db.prepare(`select * from notices ${onlyUnshown ? "where shown = 0" : ""} order by nid`).all(),
    counts: () => ({ events: db.prepare("select count(*) c from events").get().c, unfinished: db.prepare("select count(*) c from events where state in ('accepted','delivered')").get().c, failed: db.prepare("select count(*) c from events where state = 'failed'").get().c, notices: db.prepare("select count(*) c from notices").get().c }),
    close: () => db.close(),
  };
  return api;
}
