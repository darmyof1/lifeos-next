// The bus store: one event table (only the state column ever changes), a history table with every state change,
// pending writes (so a crash between two lines can be completed without a duplicate), and notices for the CEO.
import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createDailyLog, scanLog, applyEntries, entry, LogError } from "./dailylog.js";

// Handover 61: the log is the main record. Every change goes through tx(): the log lines of the change are written and flushed first, then the database commits.
// Killed in between: the next tx() (every start has one) finds the lines and takes them over. The log cannot be written: nothing is changed anywhere and LogError is thrown.
export function openStore(file, { now = () => Date.now(), logDir = null } = {}) {
  const db = new DatabaseSync(file);
  const dlog = logDir ? createDailyLog(logDir, now) : null;
  let depth = 0, buffer = [], broken = null, trouble = null;
  const L = (e) => { if (dlog) buffer.push(e); };
  db.exec(`pragma busy_timeout = 15000; pragma journal_mode = wal; pragma synchronous = full;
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
    create table if not exists meta (k text primary key, v text not null);
    create table if not exists notices (nid integer primary key autoincrement, event_id text unique not null, ts integer not null, text text not null, shown integer not null default 0);`);
  const meta = (k) => { const r = db.prepare("select v from meta where k = ?").get(k); return r ? JSON.parse(r.v) : null; };
  const setMeta = (k, v) => db.prepare("insert into meta (k, v) values (?,?) on conflict(k) do update set v = excluded.v").run(k, JSON.stringify(v));
  // Where the store stands in the log: { n: the last number it holds, file, size }. The same as the end of the log: nothing to do. Otherwise a save was cut off.
  function catchUp() {
    broken = null; const end = dlog.end(), pos = meta("log");
    if (!pos) {   // the first time with this code
      const old = end?.file ? scanLog(dlog.dir) : null;
      if (old?.entries.length && !db.prepare("select 1 from events limit 1").get()) { broken = new LogError("the database is empty and the log is not: rebuild it first"); return; }
      return void setMeta("log", { n: old?.n ?? 0, file: end?.file ?? null, size: end?.size ?? 0 });
    }
    if (!end || (end.file === pos.file && end.size === pos.size)) return;   // no folder: the next write says so
    const s = scanLog(dlog.dir, { from: pos.file }), fresh = s.entries.filter((e) => e.log && e.log[0] > pos.n), groups = new Map();
    for (const e of fresh) { const g = e.log[0] - e.log[1]; groups.set(g, [...(groups.get(g) ?? []), e]); }
    for (const [g, es] of groups) if (es.length === es[0].log[2]) applyEntries(api, es); else L(entry.void(g, g + es[0].log[2] - 1));
    if (s.cut && s.cut[0] > pos.n) L(entry.void(...s.cut));   // half of a save: it was never confirmed
    setMeta("log", { n: Math.max(pos.n, s.n, ...buffer.map((e) => e.obj.to)), file: end.file, size: end.size });
  }
  const tx = (fn) => {
    if (depth) return fn();   // part of a bigger change
    db.exec("begin immediate"); depth = 1; buffer = []; let undo = null;
    try {
      if (dlog) { try { catchUp(); } catch { broken = new LogError("the log could not be read"); } }
      const r = fn();
      if (buffer.length) { if (broken) throw broken; const w = dlog.append(buffer, meta("log")); undo = w.undo; setMeta("log", w.pos); }
      db.exec("commit"); undo = null; if (buffer.length) api.troubleOver("log"); return r;
    } catch (e) {
      if (undo) { try { undo(); } catch { /* the next start finishes this save, and says so */ } }
      try { db.exec("rollback"); } catch { /* already rolled back */ }
      if (dlog && (e instanceof LogError || /^ERR_SQLITE/.test(e?.code ?? "")) && trouble) trouble(e);
      throw e;
    } finally { depth = 0; buffer = []; }
  };
  const row = (r) => (r ? { ...r, fields: JSON.parse(r.fields_json), result: r.result_json ? JSON.parse(r.result_json) : null } : null);
  const ymd = (t) => new Date(t - 4 * 3600 * 1000).toISOString().replace(/[-:T]/g, "").slice(0, 14);
  const norm = (s) => String(s ?? "").toLowerCase().replace(/\s*\([^)]*\)\s*$/, "").trim().replace(/\s+/g, " ");   // "tea set (second one)" is the item "tea set"
  const keyOf = (ev) => createHash("sha256").update([ev.request_id, ev.type, ev.type === "record.logged" && ev.fields?.values && Object.values(ev.fields.values).some((v) => !/\d/.test(v)) ? "" : norm(ev.item), ev.status ?? "", ev.fields?.owner ?? "", ev.fields?.amount ?? "", ev.fields?.currency ?? "", ev.type === "question.asked" ? ev.fields.question : ev.type === "calendar.requested" ? ev.fields.start + "|" + ev.fields.end : ev.type === "record.logged" ? (ev.fields.values ? "values|" + ev.fields.topic + "|" + JSON.stringify(Object.entries(ev.fields.values).map(([k, x]) => [k.toLowerCase().trim(), String(x).toLowerCase().trim()]).sort()) : ev.fields.note + "|" + (ev.fields.file ?? "")) : ev.type === "record.takenback" ? ev.follows : ""].join("|") + (["purchase.recorded", "record.logged"].includes(ev.type) && ev.fields?.day_words ? "|day:" + ev.fields.day : "")).digest("hex");   // the same thing on two days is two (handover 77)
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
      if (ev.type === "record.logged") return !ev.new && f.owner === ev.fields.owner && norm(f.topic ?? "") === norm(ev.fields.topic ?? "") && nums(f) !== "" && nums(f) === nums(ev.fields) && (f.day === ev.fields.day || !(f.day_words || ev.fields.day_words)) && (redelivered || sameThing(thing(o.item, f), thing(ev.item, ev.fields)));
      if (!ev.host_msg || !f._sess || !ev.fields._sess || f._sess === ev.fields._sess) return false;
      if (ev.type === "budget.set") return f.amount === ev.fields.amount && (f.currency ?? "") === (ev.fields.currency ?? "") && (f.period ?? "") === (ev.fields.period ?? "") && share(o.item, ev.item);
      return f.start === ev.fields.start && f.end === ev.fields.end && share(f.title ?? o.item, ev.fields.title ?? ev.item);
    }) ?? null;
  }
  const SAME_AS = { "purchase.recorded": "imported.purchase", "owner.changed": "imported.move" };   // an old purchase counts, can be corrected and returned like a new one
  const hist = (id, state, note, ts) => db.prepare("insert into history (event_id, ts, state, note) values (?,?,?,?)").run(id, ts, state, note ?? null);
  // What is taken back (handover 65): the last word about a record counts. A correction, a return or a move of a purchase goes with it. Read again only when the database changed.
  let goneCache = { key: "", own: new Map(), all: new Set() }; const total = db.prepare("select total_changes() n"), version = db.prepare("pragma data_version");
  function goneNow() {
    const key = `${version.get().data_version}|${total.get().n}`; if (goneCache.key === key) return goneCache; const own = new Map();
    for (const r of db.prepare("select * from events where type = 'record.takenback' and state = 'done' order by seq").all()) r.status === "put back" ? own.delete(r.follows) : own.set(r.follows, row(r));
    const all = new Set(own.keys()); if (own.size) for (const r of db.prepare("select id, follows from events where follows is not null and (type in ('owner.changed', 'imported.move') or (type in ('purchase.recorded', 'imported.purchase') and status in ('corrected', 'refunded')))").all()) if (own.has(r.follows)) all.add(r.id);
    return (goneCache = { key, own, all });
  }
  const troubleSpots = (kind) => [path.join(path.dirname(path.resolve(file)), `alerted-${kind}`), path.join(os.tmpdir(), `lifeos-${createHash("sha256").update(path.resolve(file)).digest("hex").slice(0, 16)}-${kind}`)];
  const api = {
    db, tx, meta, setMeta, logDir,
    onTrouble: (fn) => { trouble = fn; },   // called when a save could not be written
    setLogPosition: (end, n) => setMeta("log", { n, file: end?.file ?? null, size: end?.size ?? 0 }),
    // One alert for one trouble: remembered beside the database, or in the temporary folder when that cannot be written.
    troubleOnce(kind) {
      const spots = troubleSpots(kind); if (spots.some((p) => fs.existsSync(p))) return false;
      for (const p of spots) { try { fs.writeFileSync(p, ""); if (fs.existsSync(p)) break; } catch { /* the next place */ } }
      return true;
    },
    troubleOver(kind) { for (const p of troubleSpots(kind)) { try { fs.rmSync(p, { force: true }); } catch { /* stays */ } } },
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
        hist(id, "accepted", null, t);
        const made = db.prepare("select * from events where id = ?").get(id);
        L(entry.event({ ...made, fields: JSON.parse(made.fields_json), fields_json: undefined }));
        return { event: row(made), duplicate: false };
      });
    },
    // A record from the old system (handover 62): stored finished, at once, with its old date as its time. key makes a second import of the same line do nothing.
    addImported({ key, type, item = null, status = null, follows = null, ts = null, fields, test = false }) {
      return tx(() => {
        const dedupe = "import:" + key, old = db.prepare("select * from events where dedupe_key = ?").get(dedupe); if (old) return { event: row(old), duplicate: true };
        const t = now(), n = db.prepare("select coalesce(max(seq),0) + 1 as n from events").get().n, id = `bus-${ymd(t)}-${String(n).padStart(4, "0")}`;
        db.prepare("insert into events (id, request_id, ts, from_agent, to_agent, type, item, status, follows, fields_json, state, test, dedupe_key, base_key, item_norm) values (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
          .run(id, "import", ts ?? t, "coo", null, type, item, status, follows, JSON.stringify(fields), "done", test ? 1 : 0, dedupe, dedupe, norm(item));
        const made = db.prepare("select * from events where id = ?").get(id); hist(id, "done", null, made.ts);
        L(entry.event({ ...made, fields: JSON.parse(made.fields_json), fields_json: undefined }));
        return { event: row(made), duplicate: false };
      });
    },
    byImportKey: (key) => row(db.prepare("select * from events where dedupe_key = ?").get("import:" + key)),
    gone: () => goneNow().all, takenBack: () => goneNow().own,   // the IDs that do not count; what he took back himself, with the event that says so
    imported: (type = null) => db.prepare(`select * from events where type ${type ? "= ?" : "like 'imported.%'"} order by seq`).all(...(type ? [type] : [])).map(row),
    get: (id) => row(db.prepare("select * from events where id = ?").get(id)),
    // The only edit an event ever gets: its state (and reason/result with it). Every change is also written to history.
    setState(id, state, { reason = null, result = null, attempts = null, deadline = null } = {}) {
      return tx(() => {
        const t = now(); if (state === "done" && db.prepare("select state from events where id = ?").get(id)?.state === "done") return;   // another process finished it: one entry is enough
        db.prepare("update events set state = ?, reason = coalesce(?, reason), result_json = coalesce(?, result_json), attempts = coalesce(?, attempts), deadline = coalesce(?, deadline) where id = ?")
          .run(state, reason, result === null ? null : JSON.stringify(result), attempts, deadline, id);
        hist(id, state, reason, t);
        const e = db.prepare("select state, reason, result_json, attempts, deadline from events where id = ?").get(id);
        L(entry.state(id, { state: e.state, reason: e.reason, result: e.result_json ? JSON.parse(e.result_json) : null, attempts: e.attempts, deadline: e.deadline, note: reason, ts: t }));
      });
    },
    setStatus: (id, status) => tx(() => { db.prepare("update events set status = ? where id = ?").run(status, id); L(entry.status(id, status)); }),
    setFields: (id, fields, to_agent) => tx(() => { db.prepare("update events set fields_json = ?, to_agent = ? where id = ?").run(JSON.stringify(fields), to_agent, id); L(entry.fields(id, fields, to_agent)); }),
    // A wrong status is put right by a NEW entry; the old one is not edited.
    correctStatus(id, status, why) {
      const o = this.get(id), made = this.publish({ type: "status.corrected", from: "coo", to: null, request_id: "fix:" + id, item: o.item, status, follows: id, fields: { was: o.status, why }, new: false, test: 0, host_msg: false, woken: false }).event;
      this.setState(made.id, "done"); return made.id;
    },
    restoreStatus(o) { db.prepare("update events set status = ? where id = ?").run(o.status, o.id); },
    // Atomic claim: only one process can take an event whose limit has passed (the plugin may be loaded in more than one process).
    claim: (id, oldDeadline, newDeadline) => tx(() => { const ok = db.prepare("update events set deadline = ? where id = ? and deadline = ? and state in ('accepted','delivered')").run(newDeadline, id, oldDeadline).changes === 1; if (ok) L(entry.deadline(id, newDeadline)); return ok; }),
    logCall: (from_agent, tool, outcome, event_id = null, detail = null) => db.prepare("insert into calls (ts, from_agent, tool, outcome, event_id, detail) values (?,?,?,?,?,?)").run(now(), String(from_agent), tool, outcome, event_id, detail ? String(detail).slice(0, 160) : null),
    history: (id) => db.prepare("select ts, state, note from history where event_id = ? order by hid").all(id),
    unfinished: () => db.prepare("select * from events where state in ('accepted','delivered') order by seq").all().map(row),
    recentSame({ type, item, status, owner, amount, sinceMs, excludeRequest }) {
      const rows = db.prepare("select * from events where type = ? and item_norm = ? and status = ? and ts >= ? and request_id != ? and state != 'failed' order by seq").all(type, norm(item), status, now() - sinceMs, excludeRequest);
      return rows.map(row).find((r) => !goneNow().all.has(r.id) && r.fields.owner === owner && r.fields.amount === amount) ?? null;
    },
    search({ agent, item, status, type, since, includeTests = false, named = false, limit = 50, withTakenBack = false } = {}) {
      let q = "select * from events where 1=1"; const a = [];
      if (agent) { q += " and (from_agent = ? or to_agent = ?)"; a.push(agent, agent); }
      if (item) { q += " and item_norm = ?"; a.push(norm(item)); }
      if (status) { q += " and status = ?"; a.push(status); }
      if (type) { const as = SAME_AS[type]; q += as ? " and type in (?, ?)" : " and type = ?"; a.push(type, ...(as ? [as] : [])); } else if (!item) q += " and type not like 'imported.%'";
      if (since) { q += " and ts >= ?"; a.push(since); }
      if (!includeTests && !(named && /^test-/i.test(norm(item)))) q += " and test = 0";   // a test is found only when he asks for tests or names it with test- (handover 68)
      const out = withTakenBack ? null : goneNow().all; if (out?.size) { q += " and id not in (select value from json_each(?))"; a.push(JSON.stringify([...out])); }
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
    addWrite: (event_id, tag, agent, file, line, { quiet = false } = {}) => tx(() => { const c = db.prepare("insert or ignore into writes (event_id, tag, agent, file, line) values (?,?,?,?,?)").run(event_id, tag, agent, file, line); if (!quiet && c.changes) L(entry.line({ event_id, tag, agent, file, line })); return c; }),
    writesOf: (event_id) => db.prepare("select * from writes where event_id = ? order by rowid").all(event_id),
    pendingWrites: () => db.prepare("select * from writes where done = 0 order by rowid").all(),
    // snap: the file as it was after this line (number of lines and their hash), so the check of older lines can be rebuilt from the log too
    markWrite: (event_id, tag, { quiet = false, snap = null } = {}) => tx(() => {
      const c = db.prepare("update writes set done = 1 where event_id = ? and tag = ?").run(event_id, tag);
      if (snap?.hash) api.setFileState(snap.agent, snap.file, snap.lines, snap.hash);
      if (!quiet) L(entry.written({ event_id, tag, ...(snap ? { agent: snap.agent, file: snap.file, lines: snap.lines, hash: snap.hash } : {}) })); return c;
    }),
    // One notice per event: returns true only the first time.
    addNotice: (event_id, text) => tx(() => { const ts = now(); const ok = db.prepare("insert or ignore into notices (event_id, ts, text) values (?,?,?)").run(event_id, ts, text).changes === 1; if (ok) L(entry.notice(event_id, text, ts)); return ok; }),
    // Used only to rebuild an empty store from the readable log (see dailylog.js): the rows come back exactly as they were.
    restoreEvent(o) {
      const f = JSON.stringify(o.fields);
      db.prepare("insert or ignore into events (seq, id, request_id, ts, from_agent, to_agent, type, item, status, follows, fields_json, state, reason, result_json, test, dedupe_key, base_key, item_norm, host_msg, woken, attempts, deadline) values (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
        .run(o.seq, o.id, o.request_id, o.ts, o.from_agent, o.to_agent, o.type, o.item, o.status, o.follows, f, o.state, o.reason, o.result_json, o.test, o.dedupe_key, o.base_key, o.item_norm, o.host_msg, o.woken, o.attempts, o.deadline);
      db.prepare("insert into history (event_id, ts, state, note) values (?,?,?,?)").run(o.id, o.ts, o.state, null);
    },
    restoreState(o) {
      db.prepare("update events set state = ?, reason = ?, result_json = ?, attempts = ?, deadline = ? where id = ?").run(o.state, o.reason ?? null, o.result === null || o.result === undefined ? null : JSON.stringify(o.result), o.attempts ?? 0, o.deadline ?? null, o.id);
      db.prepare("insert into history (event_id, ts, state, note) values (?,?,?,?)").run(o.id, o.ts ?? now(), o.state, (o.note !== undefined ? o.note : o.reason) ?? null);
    },
    restoreFields(o) { db.prepare("update events set fields_json = ?, to_agent = ? where id = ?").run(JSON.stringify(o.fields), o.to_agent ?? null, o.id); },
    restoreDeadline(o) { db.prepare("update events set deadline = ? where id = ?").run(o.deadline, o.id); },
    restoreNotice(o) { db.prepare("insert or ignore into notices (event_id, ts, text) values (?,?,?)").run(o.event_id, o.ts ?? now(), o.text); },
    recordInbound: (session_key, message_id) => db.prepare("insert into inbound (session_key, message_id, ts) values (?,?,?) on conflict(session_key) do update set message_id = excluded.message_id, ts = excluded.ts").run(session_key, String(message_id), now()),
    latestInbound: (session_key) => db.prepare("select message_id from inbound where session_key = ?").get(session_key)?.message_id ?? null,
    norm,
    itemNames: () => db.prepare("select item, max(seq) s from events where item is not null and type in ('purchase.recorded','record.logged','budget.set','imported.purchase') and id not in (select value from json_each(?)) group by item_norm order by s desc").all(JSON.stringify([...goneNow().all])).map((r) => r.item),
    notices: (onlyUnshown = false) => db.prepare(`select * from notices ${onlyUnshown ? "where shown = 0" : ""} order by nid`).all(),
    counts: () => ({ events: db.prepare("select count(*) c from events").get().c, unfinished: db.prepare("select count(*) c from events where state in ('accepted','delivered')").get().c, failed: db.prepare("select count(*) c from events where state = 'failed'").get().c, notices: db.prepare("select count(*) c from notices").get().c }),
    close: () => db.close(),
  };
  if (dlog && !meta("log")) tx(() => {});   // the starting point in the log is set before the first save
  return api;
}
