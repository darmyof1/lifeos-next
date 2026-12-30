// The check of rule 7 (handover 61): the log is read into an empty store in memory and compared with the database: same events, same order, same states, same
// written lines. It returns counts and a mark that is the same for the same difference; it never changes a record and never returns one.
import { createHash } from "node:crypto";
import { openStore } from "./store.js";
import { scanLog, applyEntries } from "./dailylog.js";

export function compareLog(store, dir) {
  return store.tx(() => {   // under the write lock: no save can come in between
    const s = scanLog(dir), mem = openStore(":memory:"), bad = []; mem.tx(() => applyEntries(mem, s.entries));
    const rows = (st) => new Map(st.db.prepare("select seq, id, type, item, status, follows, fields_json, state, from_agent, to_agent, request_id, ts from events order by seq").all().map((r) => [r.id, r]));
    const writes = (st) => new Map(st.db.prepare("select event_id, tag, agent, file, line, done from writes").all().map((w) => [w.event_id + "|" + w.tag, w]));
    const L = rows(mem), D = rows(store), LW = writes(mem), DW = writes(store); mem.close();
    const c = { log_events: L.size, database_events: D.size, only_in_log: 0, only_in_database: 0, order: 0, states: 0, contents: 0, lines: 0, damaged: s.damaged.length, lost: s.lost };
    const hit = (k, id) => { c[k] += 1; bad.push(k + id); };
    for (const [id, l] of L) { const d = D.get(id); if (!d) hit("only_in_log", id); else { if (l.seq !== d.seq) hit("order", id); if (l.state !== d.state) hit("states", id); if (["type", "item", "status", "follows", "fields_json", "from_agent", "to_agent", "request_id", "ts"].some((k) => l[k] !== d[k])) hit("contents", id); } }
    for (const id of D.keys()) if (!L.has(id)) hit("only_in_database", id);
    for (const k of new Set([...LW.keys(), ...DW.keys()])) { const l = LW.get(k), d = DW.get(k); if (!l || !d || ["agent", "file", "line", "done"].some((x) => l[x] !== d[x])) hit("lines", k); }
    const mark = createHash("sha256").update(bad.sort().join("\n")).digest("hex").slice(0, 16);
    return { ...c, same: !bad.length, ok: !bad.length && !s.damaged.length && !s.lost, mark: bad.length ? mark : "", damaged_marks: s.damaged.map((d) => d.hash) };
  });
}
export const countsLine = (c) => `log check: ${c.ok ? "the same" : "DIFFERENT"}: events ${c.log_events} in the log, ${c.database_events} in the database; only in the log ${c.only_in_log}, only in the database ${c.only_in_database}, order ${c.order}, states ${c.states}, contents ${c.contents}, written lines ${c.lines}; unreadable log lines ${c.damaged}, lost log lines ${c.lost}`;
