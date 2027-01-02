// restore-prove.mjs <restored data folder> <new folder> [repo] : used by restore-test-mac.sh. It proves that a restored folder is a working system:
// the program answers there from a stub in place of the model (no Slack, no OpenAI, no alert), saves one invented record and takes it back; then the store and
// every written line are built again from the log ALONE in the new folder and compared. Prints counts and yes or no, never a record. Exit code 0: all yes.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const [data, second, repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")] = process.argv.slice(2); if (!data || !second) { console.error("usage: node restore-prove.mjs <data> <new folder> [repo]"); process.exit(2); }
let bad = 0; const line = (what, ok, more = "") => { console.log(`${what}: ${ok ? "yes" : "NO"}${more ? " (" + more + ")" : ""}`); if (!ok) bad += 1; };
// the stub: every answer comes from here; an address outside this machine is refused
const next = [], OK = { output: [{ type: "message", content: [{ type: "output_text", text: "OK" }] }] }, srv = http.createServer((q, s) => { q.resume(); q.on("end", () => { s.writeHead(200, { "content-type": "application/json" }); s.end(JSON.stringify(next.shift() ?? OK)); }); });
await new Promise((r) => srv.listen(0, "127.0.0.1", r)); const STUB = `http://127.0.0.1:${srv.address().port}`; Object.assign(process.env, { OPENAI_BASE_URL: STUB, OPENAI_API_KEY: "stub", C_BACKOFF_MS: "0,0,0", C_NO_VOICE: "1" }); delete process.env.BUS_ALERT_COMMAND; delete process.env.C_NOW;
const real = globalThis.fetch; let outside = 0; globalThis.fetch = (u, o) => { if (!String(u?.url ?? u).startsWith(STUB)) { outside += 1; throw new Error("no way out of this test"); } return real(u, o); };
const load = (f) => import(pathToFileURL(path.join(repo, f)).href);
try {
  const { openStore } = await load("bus/src/store.js"), { createBus } = await load("bus/src/bus.js"), { rebuildStore } = await load("bus/src/dailylog.js"), { compareLog } = await load("bus/src/logcheck.js"), { handle } = await load("app/agent.mjs");
  const dbOf = (d) => path.join(d, "bus", "bus.sqlite"), logOf = (d) => path.join(d, "bus", "log"), root = path.join(data, "workspaces");
  const open = () => { const store = openStore(dbOf(data), { logDir: logOf(data) }); return { store, bus: createBus({ store, root, wake: async () => ({ ok: false }) }) }; };
  const view = ({ store, bus }) => { const n = (q) => store.db.prepare(q).get().n, last = store.db.prepare("select item from events where state = 'done' and item is not null and type in ('purchase.recorded', 'record.logged', 'imported.purchase', 'imported.record') order by seq desc limit 1").get()?.item ?? null;
    return { events: n("select count(*) n from events"), purchases: n("select count(*) n from events where type like '%purchase%'"), records: n("select count(*) n from events where type like '%record.logged' or type = 'imported.record'"), lines: n("select count(*) n from writes"), found: last ? (bus.read("coo", { view: "search", q: last }).matches ?? []).length : null, total: JSON.stringify(bus.read("cfo", { view: "spent" }).totals ?? null) }; };
  let s = open(); const before = view(s); s.store.close();
  console.log(`counts: ${before.events} events, ${before.purchases} purchases, ${before.records} records, ${before.lines} written lines`);
  line("one search by code", before.found === null || before.found > 0, before.found === null ? "there is no record yet" : `${before.found} found`); line("one total by code", /^\{/.test(before.total));
  // one invented record, saved and taken back by the program itself
  const say = (id, text) => handle({ home: data, channel: "life", session: "restore-test", messageId: `restore-test-${process.pid}-${id}`, text, alertCommand: null });
  next.push({ output: [{ type: "function_call", call_id: "c1", name: "bus_publish", arguments: JSON.stringify({ type: "purchase.recorded", item: "invented restore lamp", status: "paid", amount: 123, currency: "DOP", owner: "clo" }) }] });
  const a = await say(1, "paid 123 for an invented restore lamp"); line("the program runs and saves one invented record", /^Saved: invented restore lamp, 123 DOP/m.test(a.reply ?? "")); s = open(); const mid = view(s), lamp = s.store.search({ item: "invented restore lamp", type: "purchase.recorded", includeTests: true, limit: 1 })[0]?.id; s.store.close(); line("the total counts it", mid.total !== before.total);
  next.push({ output: [{ type: "function_call", call_id: "c2", name: "bus_publish", arguments: JSON.stringify({ type: "record.takenback", follows: lamp }) }] });
  const b = await say(2, "undo that"); line("it is taken back", /^Taken back: invented restore lamp/m.test(b.reply ?? "")); s = open(); const after = view(s), c = compareLog(s.store, logOf(data));
  const same = (x, y) => { const X = JSON.parse(x) ?? {}, Y = JSON.parse(y) ?? {}; return [...new Set([...Object.keys(X), ...Object.keys(Y)])].every((k) => (X[k] ?? 0) === (Y[k] ?? 0)); };
  line("the total is as before", same(after.total, before.total)); line("log and store are the same", c.ok, `${c.log_events} events in the log, ${c.database_events} in the store`);
  // everything a second time, from the log alone
  fs.mkdirSync(path.join(second, "bus"), { recursive: true, mode: 0o700 }); fs.cpSync(logOf(data), logOf(second), { recursive: true }); const x = openStore(dbOf(second)), r = rebuildStore(logOf(second), x);
  const T = [["events", "seq"], ["history", "hid"], ["writes", "event_id, tag"], ["notices", "nid"]], rows = (st, [t, o]) => st.db.prepare(`select * from ${t} order by ${o}`).all().map((q) => JSON.stringify(t === "notices" ? { ...q, shown: 0 } : q)), diff = T.filter((t) => JSON.stringify(rows(s.store, t)) !== JSON.stringify(rows(x, t))).map((t) => t[0]);
  line("the store built from the log alone is the same", !diff.length && !r.damaged && !r.lost, `${rows(x, T[0]).length} events, ${r.days} days${diff.length ? "; different: " + diff.join(", ") : ""}`);
  // the lines of the files, from the log alone, against the restored files
  const by = new Map(); for (const w of x.db.prepare("select w.agent, w.file, w.line from writes w join events e on e.id = w.event_id where w.done = 1 order by e.seq, w.tag").all()) { const f = path.join(w.agent, "state", w.file); by.set(f, [...(by.get(f) ?? []), ...w.line.split("\n")]); }
  let lines = 0, missing = 0; for (const [f, l] of by) { const p = path.join(second, "workspaces", f), q = path.join(root, f), have = new Map(); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, l.join("\n") + "\n"); for (const y of fs.existsSync(q) ? fs.readFileSync(q, "utf8").split("\n") : []) have.set(y, (have.get(y) ?? 0) + 1); for (const y of l) { lines += 1; const n = have.get(y) ?? 0; if (n) have.set(y, n - 1); else missing += 1; } }
  line("every line of the log stands in the files", !missing, `${lines} lines in ${by.size} files${missing ? ", " + missing + " missing" : ""}`);
  s.store.close(); x.close(); line("nothing went out of this machine", outside === 0);
} catch (e) { line("the program runs on the restored folder", false, /^[A-Z][A-Za-z0-9_]+$/.test(e?.code ?? e?.name ?? "") ? e.code ?? e.name : "error"); if (process.env.RESTORE_DEBUG) console.error(e); }
srv.close(); srv.closeAllConnections(); process.exit(bad ? 1 : 0);
