import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { SAVES, prepare, copy, open, dump, rebuilt, killAll, count } from "./crash/cases.mjs";
import { scanLog, readLog } from "../src/dailylog.js";

// Handover 61, part B: the log is the main record.
const ctx = { sessionKey: "agent:coo:explicit:x" }, buy = (item, amount) => ({ type: "purchase.recorded", item, status: "paid", amount, currency: "DOP", owner: "clo" });
const world = async () => { const dir = copy(await prepare()), alerts = []; return { dir, alerts, log: path.join(dir, "log"), ...open(dir, { alert: async (t) => alerts.push(t) }) }; };
const logFile = (w) => path.join(w.log, fs.readdirSync(w.log).sort().at(-1));
const REBUILD = new URL("../rebuild-from-log.mjs", import.meta.url).pathname;

for (const name of Object.keys(SAVES)) test(`61-B1 killed at every step of a save, then started again: ${name}`, { timeout: 180000 }, async () => {
  const o = (await killAll({ names: [name], reps: 1, workers: 2 }))[name];
  assert.ok(o.kills > 60); assert.ok(o.saved_after > 0 && o.not_saved_after > 0); assert.deepEqual(o.wrong, []);
});
test("61-B2 the log line is on disk before the database commits, and Saved comes after both", async () => {
  const w = await world(), seen = []; const f = fs.fsyncSync, x = w.store.db.exec.bind(w.store.db);
  fs.fsyncSync = (fd) => { seen.push("flush"); return f(fd); }; w.store.db.exec = (q) => { if (q === "commit") seen.push("commit"); return x(q); };
  try { const r = await w.bus.publish("coo", buy("test-a", 5), ctx); assert.equal(r.say.saved, true); } finally { fs.fsyncSync = f; }
  assert.equal(seen[0], "flush"); assert.equal(seen.at(-1), "commit");
});
for (const [name, breakIt, mend] of [
  ["the folder has no write rights", (w) => { fs.chmodSync(logFile(w), 0o400); fs.chmodSync(w.log, 0o500); }, (w) => { fs.chmodSync(w.log, 0o700); fs.chmodSync(logFile(w), 0o600); }],
  ["the folder is gone", (w) => fs.renameSync(w.log, w.log + "-away"), (w) => fs.renameSync(w.log + "-away", w.log)],
  ["the disk is full (every write to a file fails)", () => { full = true; }, () => { full = false; }],
  ["the disk is full in the middle of a line", () => { full = "half"; }, () => { full = false; }],
]) test(`61-B3 the log cannot be written: ${name}`, async () => {
  const w = await world(), before = JSON.stringify(dump(w.store)), files = () => ["clo/state/lifestyle.md", "cfo/state/budget.md"].map((p) => fs.readFileSync(path.join(w.dir, "ws", p), "utf8")).join(), b = files(), text = fs.readFileSync(logFile(w), "utf8");
  breakIt(w);
  try {
    for (let i = 0; i < 3; i++) { const r = await w.bus.publish("coo", buy("test-hose", 40 + i), ctx); assert.equal(r.ok, false); assert.equal(r.say.saved, false); assert.match(r.say.text, /^Not saved: test-hose: it could not be written\. Send it again later$/); }
    await w.bus.recover(); await w.bus.verify();
    assert.equal(JSON.stringify(dump(w.store)), before, "nothing in the database"); assert.equal(files(), b, "nothing in the files"); assert.equal(w.alerts.length, 1, JSON.stringify(w.alerts)); assert.doesNotMatch(w.alerts[0], /hose|40/);
  } finally { mend(w); }
  assert.equal(fs.readFileSync(logFile(w), "utf8"), text, "no half line is left in the log");
  const r = await w.bus.publish("coo", buy("test-hose", 50), ctx); assert.equal(r.say.saved, true); assert.equal((await w.bus.compare()).ok, true);
  breakIt(w); try { await w.bus.publish("coo", buy("test-hose", 60), ctx); } finally { mend(w); } assert.equal(w.alerts.length, 2, "a new trouble after it worked again alerts again");
});
let full = false; const realWrite = fs.writeSync; fs.writeSync = (fd, b, ...a) => { if (full && fd > 2) { if (full === "half") realWrite(fd, b, 0, 20); throw Object.assign(new Error("no space"), { code: "ENOSPC" }); } return realWrite(fd, b, ...a); };
test("61-B3 a topic file that cannot be written: not told Saved, one alert, finished by itself later, once", async () => {
  const w = await world(), p = path.join(w.dir, "ws", "clo", "state", "lifestyle.md"); fs.chmodSync(p, 0o400);
  const r = await w.bus.publish("coo", buy("test-hose", 77), ctx); assert.equal(r.say.saved, false); assert.match(r.say.text, /^Not saved yet: test-hose/); assert.match(r.say.text, /do not send it again$/);
  await w.bus.recover(); await w.bus.recover(); assert.equal(w.alerts.length, 1); assert.equal((await w.bus.compare()).same, true);
  fs.chmodSync(p, 0o600); await w.bus.recover(); assert.equal(count(w.dir, ["clo", "lifestyle.md"], "77 DOP"), 1); assert.equal(count(w.dir, ["cfo", "budget.md"], "DOP 77"), 1); assert.equal(w.store.unfinished().length, 0);
});
test("61-B4 a half line at the end harms no other line; it is counted, alerted once and left as it is", async () => {
  const w = await world(); fs.appendFileSync(logFile(w), "- 10:00:00 event bus-half purch"); const r = await w.bus.publish("coo", buy("test-b", 6), ctx); assert.equal(r.ok, true);
  const s = scanLog(w.log); assert.equal(s.damaged.length, 1); assert.ok(s.entries.some((e) => e.kind === "event" && e.obj.item === "test-b")); assert.equal(readLog(w.log).damaged, 1);
  const c = await w.bus.compare(); await w.bus.compare(); assert.equal(c.same, true); assert.equal(c.damaged, 1); assert.equal(w.alerts.length, 1); assert.match(fs.readFileSync(logFile(w), "utf8"), /- 10:00:00 event bus-half purch\n- /);
  assert.deepEqual(rebuilt(w.dir).d, dump(w.store));
});
test("61-B4 a damaged line in the middle, a changed number and a removed line are each found; the rebuild ends with an error and keeps the rest", async () => {
  for (const [what, change] of [["damaged", (l) => l.slice(0, 40) + "#" + l.slice(60)], ["changed", (l) => l.replace(/"amount":\d+/, '"amount":1')], ["removed", () => null]]) {
    const w = await world(); await w.bus.publish("coo", buy("test-c", 8), ctx); await w.bus.publish("coo", buy("test-d", 9), ctx);
    const f = logFile(w), ls = fs.readFileSync(f, "utf8").split("\n"), i = ls.findIndex((l) => / event .*test-c/.test(l)), to = change(ls[i]); to === null ? ls.splice(i, 1) : (ls[i] = to); fs.writeFileSync(f, ls.join("\n"));
    const lines = []; const c = await w.bus.compare((l) => lines.push(l)); await w.bus.compare(); assert.equal(c.same, false, what); assert.equal(c.only_in_database, 1); assert.equal(c.damaged + c.lost, 1, what); assert.equal(w.alerts.length, 1, what);
    assert.match(lines[0], /^log check: DIFFERENT: events \d/); assert.doesNotMatch(lines[0], /test-|bus-\d/); assert.ok(w.store.search({ item: "test-c", named: true }).length === 1, "nothing is repaired");
    const out = path.join(w.dir, "new.sqlite"), r = spawnSync(process.execPath, [REBUILD, w.log, out], { encoding: "utf8" }); assert.equal(r.status, 1, what); const j = JSON.parse(r.stdout); assert.equal(j.unreadable_lines + j.lost_lines, 1); assert.equal(j.events, 4);
  }
});
test("61-B5 a row changed or removed in the database is found, and a log that stands beside an empty database is not written to", async () => {
  const w = await world(); await w.bus.publish("coo", buy("test-e", 10), ctx); assert.equal((await w.bus.compare()).ok, true); assert.equal(w.alerts.length, 0);
  w.store.db.exec("update events set state = 'failed' where item = 'test-e'"); const c = await w.bus.compare(); assert.equal(c.states, 1); assert.equal(w.alerts.length, 1);
  w.store.db.exec("delete from writes where tag = '.cfo' and event_id = (select id from events where item = 'test-e')"); assert.equal((await w.bus.compare()).lines, 1); assert.equal(w.alerts.length, 2, "another difference is news");
  w.store.close(); for (const x of ["", "-wal", "-shm"]) fs.rmSync(path.join(w.dir, "bus.sqlite" + x), { force: true });
  const n = open(w.dir, { alert: async (t) => w.alerts.push(t) }), size = fs.statSync(logFile(w)).size; const r = await n.bus.publish("coo", buy("test-f", 11), { ...ctx }); assert.equal(r.say.saved, false); assert.equal(fs.statSync(logFile(w)).size, size); assert.equal((await n.bus.compare()).same, false);
});
test("61-B6 rebuilt from the log alone the store is the same, table by table, and takes the place of the old one", async () => {
  const w = await world(); for (const [k, S] of Object.entries(SAVES)) assert.equal((await w.bus.publish("coo", { ...S.params(w.store), request_id: "r" + k }, S.ctx?.(w.store) ?? {})).say.saved, true, k);
  await w.bus.publish("coo", { type: "budget.set", item: "snack budget", amount: 20, period: "month", request_id: "b" }); const over = await w.bus.publish("coo", { ...buy("snack", 50), request_id: "s" }); assert.ok(over.reaction, "an alert with its proposal");
  await w.bus.publish("coo", { type: "ceo.asked", question: "which?", request_id: "q" }); w.bus.read("coo", { view: "open" }); w.store.addNotice("x#1", "a notice");
  const want = dump(w.store); assert.deepEqual(rebuilt(w.dir).d, want); assert.equal((await w.bus.compare()).ok, true); w.store.close();
  const out = path.join(w.dir, "new.sqlite"); execFileSync(process.execPath, [REBUILD, w.log, out]); for (const x of ["", "-wal", "-shm"]) fs.rmSync(path.join(w.dir, "bus.sqlite" + x), { force: true }); fs.renameSync(out, path.join(w.dir, "bus.sqlite"));
  const n = open(w.dir); assert.deepEqual(dump(n.store), want); assert.equal((await n.bus.publish("coo", { ...buy("test-g", 12), request_id: "g" })).say.saved, true); assert.equal((await n.bus.compare()).ok, true); assert.deepEqual(rebuilt(w.dir).d, dump(n.store));
});
test("61-B7 a store and a log from before this handover go on working; old lines stay as they are; an old difference is counted and not repaired", async () => {
  const w = await world(), f = logFile(w), old = fs.readFileSync(f, "utf8").replace(/,"log":\[[\d,]+\],"sum":"[0-9a-f]{12}"\}/g, "}"); fs.writeFileSync(f, old); w.store.db.exec("drop table meta"); w.store.close();
  const n = open(w.dir, { alert: async (t) => w.alerts.push(t) }); assert.equal((await n.bus.compare()).ok, true); assert.equal((await n.bus.publish("coo", buy("test-h", 13), ctx)).say.saved, true); assert.ok(fs.readFileSync(f, "utf8").startsWith(old)); assert.equal((await n.bus.compare()).ok, true); assert.deepEqual(rebuilt(w.dir).d, dump(n.store)); n.store.close();
  fs.writeFileSync(f, fs.readFileSync(f, "utf8").split("\n").filter((l) => !/ written /.test(l) || /"log"/.test(l)).join("\n")); const m = open(w.dir, { alert: async (t) => w.alerts.push(t) }), c = await m.bus.compare(); assert.ok(c.lines > 0); assert.equal(w.alerts.length, 1); await m.bus.compare(); assert.equal(w.alerts.length, 1);
});
test("61-B two processes at once: nothing lost or doubled, the log in order", { timeout: 60000 }, async () => {
  const w = await world(); w.store.close(); const code = (k) => `import { open } from ${JSON.stringify(new URL("./crash/cases.mjs", import.meta.url).href)}; const { bus } = open(${JSON.stringify(w.dir)}); for (let i = 0; i < 25; i++) { await bus.recover(); const r = await bus.publish("coo", { type: "purchase.recorded", item: "test-${k}-" + i, status: "paid", amount: i + 1, currency: "USD", owner: "clo", request_id: "${k}" + i }); if (!r.say.saved) { console.error(JSON.stringify(r)); process.exit(1); } }`;
  const rs = await Promise.all(["p", "q", "r"].map((k) => new Promise((res) => { const p = spawn(process.execPath, ["--input-type=module", "-e", code(k)], { stdio: ["ignore", "ignore", "pipe"] }); let e = ""; p.stderr.on("data", (d) => (e += d)); p.on("close", (c) => res([c, e])); }))); assert.deepEqual(rs, [[0, ""], [0, ""], [0, ""]]);
  const n = open(w.dir), c = await n.bus.compare(); assert.equal(c.ok, true); assert.equal(c.log_events, 78); assert.equal(fs.readFileSync(path.join(w.dir, "ws/clo/state/lifestyle.md"), "utf8").split("\n").filter((l) => /test-/.test(l)).length, 75); assert.deepEqual(rebuilt(w.dir).d, dump(n.store));
});
test("61-B a save that reached the log and not the database is taken over at the next start, half of a save is marked as never confirmed", async () => {
  const w = await world(); const x = w.store.db.exec.bind(w.store.db); w.store.close(); void x;
  const f = logFile(w), before = fs.readFileSync(f, "utf8"), n = open(w.dir); await n.bus.publish("coo", buy("test-i", 14), ctx); n.store.close(); const added = fs.readFileSync(f, "utf8").slice(before.length).split("\n").filter(Boolean), two = added.filter((l) => / line /.test(l)); assert.equal(two.length, 2);
  const m = copy(await prepare()), mf = path.join(m, "log", fs.readdirSync(path.join(m, "log"))[0]); fs.appendFileSync(mf, added[0] + "\n" + two[0] + "\n");
  const o = open(m); await o.bus.recover(); assert.equal(o.store.search({ item: "test-i", named: true })[0].state, "done"); assert.equal(count(m, ["clo", "lifestyle.md"], "14 DOP"), 1); assert.equal(count(m, ["cfo", "budget.md"], "DOP 14"), 1); assert.match(fs.readFileSync(mf, "utf8"), / void \d+ to \d+: /); assert.equal((await o.bus.compare()).ok, true); assert.deepEqual(rebuilt(m).d, dump(o.store));
});
test("61-B done again after a stop in other words: a budget and a calendar entry stay one, and he is told Saved", async () => {
  const w = await world(), again = () => ({ ...ctx, redo: { before: w.store.search({ limit: 1 })[0].seq, used: new Set() } });
  await w.bus.publish("coo", { type: "budget.set", item: "coffee", amount: 800, period: "month" }, ctx); await w.bus.publish("coo", { type: "calendar.requested", title: "Dentist", start: "2027-01-05 15:00" }, ctx); const n = w.store.counts().events;
  const a = await w.bus.publish("coo", { type: "budget.set", item: "monthly coffee budget", amount: 800, period: "month" }, again()), b = await w.bus.publish("coo", { type: "calendar.requested", title: "Dentist appointment", start: "2027-01-05 15:00" }, again());
  assert.match(a.say.text, /^Saved: budget coffee/); assert.match(b.say.text, /^Saved: calendar: Dentist, /); assert.equal(w.store.counts().events, n);
});
