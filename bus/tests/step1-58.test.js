import test from "node:test";
import assert from "node:assert/strict";
import { setup, lines } from "./helpers.js";

const cal = (o = {}) => ({ type: "calendar.requested", title: "conference", all_day: true, ...o });
const entry = (t, name) => lines(t.read("cos", "calendar-journal.md"), name)[0] ?? "";

// 58 step 1, point 1: all-day entries
test("58-1a all day: start day and end at midnight of the next day is ONE day", async () => {
  const t = setup(); const r = await t.bus.publish("coo", cal({ start: "2027-05-20", end: "2027-05-21 00:00", request_id: "a1" }));
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.match(entry(t, "conference"), /2027-05-20 00:00 \| 2027-05-21 00:00/); assert.equal(r.days, 1); assert.equal(r.last_day, "2027-05-20");
});
test("58-1b all day: a start day alone is one day", async () => {
  const t = setup(); const r = await t.bus.publish("coo", cal({ start: "2027-05-20", request_id: "a2" }));
  assert.match(entry(t, "conference"), /2027-05-20 00:00 \| 2027-05-21 00:00/); assert.equal(r.days, 1);
});
test("58-1c all day: start and end given as plain days, 20 to 22, are three days", async () => {
  const t = setup(); const r = await t.bus.publish("coo", cal({ start: "2027-05-20", end: "2027-05-22", request_id: "a3" }));
  assert.match(entry(t, "conference"), /2027-05-20 00:00 \| 2027-05-23 00:00/); assert.equal(r.days, 3); assert.equal(r.last_day, "2027-05-22");
});
test("58-1d all day: end at midnight three days later is three days, and the answer says the days", async () => {
  const t = setup(); const r = await t.bus.publish("coo", cal({ start: "2027-05-20 00:00", end: "2027-05-23 00:00", request_id: "a4" }));
  assert.match(entry(t, "conference"), /2027-05-20 00:00 \| 2027-05-23 00:00/); assert.equal(r.days, 3); assert.match(r.tell_days, /3 days.*20.*22/);
});
test("58-1e all day: an end before the start is refused and writes nothing", async () => {
  const t = setup(); const r = await t.bus.publish("coo", cal({ start: "2027-05-20", end: "2027-05-19", request_id: "a5" }));
  assert.equal(r.ok, false); assert.equal(entry(t, "conference"), "");
});

// 58 step 1, point 2: topics kept in a .csv file
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
const csvSetup = (header = 'part,date,vehicle,cost,note,event ID') => {
  const t = setup();
  fs.writeFileSync(path.join(t.root, "clo", "state", "topics.md"), `# topics\nvehicle parts | state/vehicle-parts.csv | columns not read | 2026-11-01\nvehicle maintenance | state/vehicle-maintenance.csv | columns not read | 2026-11-01\n`);
  fs.writeFileSync(path.join(t.root, "clo", "state", "vehicle-parts.csv"), header + "\n");
  fs.writeFileSync(path.join(t.root, "clo", "state", "vehicle-maintenance.csv"), "date,vehicle,work,cost\n2026-10-01,\"test car\",\"oil, filter\",\"90\"\n");
  return t;
};
const rec = (o = {}) => ({ type: "record.logged", owner: "clo", topic: "vehicle parts", request_id: "c1", ...o });
test("58-2a csv topic: the bus reads the header, appends ONE quoted row, the event ID goes in its own column", async () => {
  const t = csvSetup(); const r = await t.bus.publish("clo", rec({ item: "wiper blades", values: { part: "wiper blades", vehicle: "test car", cost: "18, tax incl", note: 'says "sale"' } }));
  assert.equal(r.ok, true, JSON.stringify(r));
  const rows = t.read("clo", "vehicle-parts.csv").split("\n").filter(Boolean);
  assert.equal(rows.length, 2); assert.equal(rows[0], "part,date,vehicle,cost,note,event ID");
  assert.match(rows[1], /^"wiper blades","\d{4}-\d{2}-\d{2}","test car","18, tax incl","says ""sale""","bus-\d{14}-\d{4}"$/);
});
test("58-2b csv topic: a column name the header does not have is refused and nothing is written; the answer lists the header", async () => {
  const t = csvSetup(); const r = await t.bus.publish("clo", rec({ item: "x", values: { part: "x", colour: "red" } }));
  assert.equal(r.ok, false); assert.match(r.error, /unknown column "colour"/); assert.deepEqual(r.columns, ["part", "date", "vehicle", "cost", "note", "event ID"]);
  assert.equal(t.read("clo", "vehicle-parts.csv").split("\n").filter(Boolean).length, 1);
});
test("58-2c csv topic without an event ID column: the row has no ID, only the store has it; two equal rows from two requests are both kept, one request twice is one row", async () => {
  const t = csvSetup("part,date,cost");
  const a = await t.bus.publish("clo", rec({ item: "fuse", values: { part: "fuse", date: "2027-01-05", cost: "5" }, request_id: "r1" }));
  const b = await t.bus.publish("clo", rec({ item: "fuse", values: { part: "fuse", date: "2027-01-05", cost: "5" }, request_id: "r2" }));
  const c = await t.bus.publish("clo", rec({ item: "fuse", values: { part: "fuse", date: "2027-01-05", cost: "5" }, request_id: "r1" }));
  assert.equal(a.ok && b.ok && c.ok, true, JSON.stringify([a, b, c]));
  const rows = t.read("clo", "vehicle-parts.csv").split("\n").filter(Boolean);
  assert.equal(rows.length, 3, rows.join("|")); assert.equal(rows.filter((x) => x === '"fuse","2027-01-05","5"').length, 2);
  { const v = await t.bus.verify(); assert.equal(v.missing.length + v.doubled.length, 0); }
});
test("58-2d csv topic: the read-back check catches a row that was removed or doubled", async () => {
  const t = csvSetup("part,date,cost"); await t.bus.publish("clo", rec({ item: "fuse", values: { part: "fuse", cost: "5" }, request_id: "r1" }));
  const p = path.join(t.root, "clo", "state", "vehicle-parts.csv"); const txt = fs.readFileSync(p, "utf8");
  fs.writeFileSync(p, txt + txt.split("\n")[1] + "\n"); assert.equal((await t.bus.verify()).doubled.length, 1);
  fs.writeFileSync(p, "part,date,cost\n"); assert.equal((await t.bus.verify()).missing.length >= 1, true);
});
test("58-2e csv topic: a crash between two lines of a purchase and a restart do not double the row", async () => {
  const t = csvSetup("part,date,item,amount,note,event ID"); fs.writeFileSync(path.join(t.root, "clo", "state", "vehicle-parts.csv"), "part,date,item,amount,note,event ID\n");
  const r = await t.bus.publish("clo", { type: "purchase.recorded", item: "wiper blades", status: "paid", amount: 18, currency: "USD", owner: "clo", topic: "vehicle parts", request_id: "p1" });
  assert.equal(r.ok, true, JSON.stringify(r)); const b2 = t.reopen(); await b2.recover();
  assert.equal(t.read("clo", "vehicle-parts.csv").split("\n").filter(Boolean).length, 2);
  assert.match(t.read("clo", "vehicle-parts.csv"), /"wiper blades"/);
});
test("58-2f the topics view shows the header columns of a csv topic", async () => {
  const t = csvSetup(); const v = t.bus.read("clo", { view: "topics", agent: "clo" });
  const x = v.topics.find((y) => y.topic === "vehicle parts"); assert.deepEqual(x.columns, ["part", "date", "vehicle", "cost", "note", "event ID"]);
});

// 58 step 1, point 3: the current budget
const withOld = (t) => fs.appendFileSync(path.join(t.root, "cfo", "state", "budget.md"), "2026-11-05 | monthly pharmacy budget | standing | 400 DOP | synthetic seed\n2026-12-01 | monthly pharmacy budget | changed | DOP 450 per month | synthetic seed\n2026-11-20 | travel budget | standing | 900 USD per year | synthetic seed\n");
test("58-3a view budget: the newest budget per item, from old lines and bus events together", async () => {
  const t = setup(); withOld(t);
  const b = await t.bus.publish("coo", { type: "budget.set", item: "weekly grocery budget", amount: 120, currency: "USD", period: "week", request_id: "g1" }); assert.equal(b.ok, true, JSON.stringify(b));
  const v = t.bus.read("coo", { view: "budget" }); assert.equal(v.ok, true, JSON.stringify(v));
  const by = Object.fromEntries(v.budgets.map((x) => [x.item, x]));
  assert.equal(by["weekly grocery budget"].amount, 120); assert.equal(by["weekly grocery budget"].source, "bus"); assert.equal(by["weekly grocery budget"].older_records, 1);
  assert.equal(by["monthly pharmacy budget"].amount, 450); assert.equal(by["monthly pharmacy budget"].source, "before the bus"); assert.equal(by["monthly pharmacy budget"].older_records, 1);
  assert.equal(by["travel budget"].amount, 900); assert.equal(by["travel budget"].period, "year"); assert.equal(v.budgets.length, 3);
});
test("58-3b view budget with item: only that item; unknown item says so and lists the names", async () => {
  const t = setup(); withOld(t);
  const v = t.bus.read("coo", { view: "budget", item: "pharmacy" }); assert.equal(v.budgets.length, 1); assert.equal(v.budgets[0].amount, 450);
  const w = t.bus.read("coo", { view: "budget", item: "boat" }); assert.equal(w.ok, true); assert.equal(w.budgets.length, 0); assert.ok(w.items.includes("travel budget"));
});
test("58-3c search of old lines says when a newer budget record exists", async () => {
  const t = setup(); withOld(t);
  await t.bus.publish("coo", { type: "budget.set", item: "weekly grocery budget", amount: 120, currency: "USD", period: "week", request_id: "g1" });
  const s = t.bus.read("coo", { view: "search", q: "grocery", agent: "cfo" });
  const old = s.matches.find((m) => m.line.includes("150 USD")); assert.ok(old, JSON.stringify(s)); assert.equal(old.newer_exists, true); assert.match(old.note, /newer/); assert.match(s.note, /view budget/);
  const p = t.bus.read("coo", { view: "search", q: "pharmacy 400", agent: "cfo" }); assert.equal(p.matches[0].newer_exists, true);
});
test("58-3d a budget that has only one record is not marked as replaced", async () => {
  const t = setup(); withOld(t);
  const s = t.bus.read("coo", { view: "search", q: "travel", agent: "cfo" }); assert.equal(s.matches.length, 1); assert.equal(s.matches[0].newer_exists, undefined);
});

// 58 step 1, point 4: the wording of the reactions lives in one place
import { DEFAULTS, driftOf } from "../src/reactions.js";
test("58-4a the defaults in code are the file reactions.default.json (one place for the wording)", () => {
  const f = JSON.parse(fs.readFileSync(new URL("../reactions.default.json", import.meta.url), "utf8"));
  assert.deepEqual(DEFAULTS, f); assert.match(DEFAULTS.alerts["sleep.low"].task, /A lighter day:/);
});
test("58-4b an installed reactions.json that differs from the defaults is reported by name; a copy of the defaults is not", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rx-")), f = path.join(dir, "reactions.json");
  fs.copyFileSync(new URL("../reactions.default.json", import.meta.url), f); assert.deepEqual(driftOf(f), []);
  const j = JSON.parse(fs.readFileSync(f, "utf8")); j.alerts["sleep.low"].task = "old wording"; fs.writeFileSync(f, JSON.stringify(j)); assert.deepEqual(driftOf(f), ["sleep.low"]);
  assert.deepEqual(driftOf(path.join(dir, "missing.json")), []);   // no installed file: the defaults are used, nothing can differ
});

// 58 step 1, point 5: the 15-second check alerts once when it throws or hangs
import { makeChecker } from "../src/checker.js";
test("58-5a a check that throws: one phone alert, not one every 15 seconds; the next failure after a good run alerts again", async () => {
  const sent = [], logs = []; let mode = "throw", t0 = 0;
  const c = makeChecker({ run: async () => { if (mode === "throw") throw new Error("disk full in /secret/path"); }, alert: async (x) => sent.push(x), log: (x) => logs.push(x), now: () => t0 });
  await c.tick(); await c.tick(); await c.tick(); assert.equal(sent.length, 1); assert.doesNotMatch(sent[0], /secret|disk/); assert.equal(logs.length, 3);
  mode = "ok"; await c.tick(); mode = "throw"; await c.tick(); assert.equal(sent.length, 2);
});
test("58-5b a check that has not finished for 5 minutes: one phone alert; none before; none again while it hangs", async () => {
  const sent = []; let t0 = 0; const c = makeChecker({ run: () => new Promise(() => {}), alert: async (x) => sent.push(x), now: () => t0, stuckMs: 300000 });
  c.tick(); t0 = 15000; await c.tick(); t0 = 299000; await c.tick(); assert.equal(sent.length, 0);
  t0 = 300000; await c.tick(); assert.equal(sent.length, 1); t0 = 900000; await c.tick(); assert.equal(sent.length, 1); assert.match(sent[0], /5 minutes/);
});
test("58-5c a failing alert command never breaks the check", async () => {
  let t0 = 0; const c = makeChecker({ run: async () => { throw new Error("x"); }, alert: async () => { throw new Error("no phone"); }, now: () => t0 });
  await c.tick(); await c.tick();   // must not throw
});
test("58-5d a good check sends nothing and never runs twice at once", async () => {
  const sent = []; let running = 0, max = 0, release; const gate = new Promise((r) => { release = r; });
  const c = makeChecker({ run: async () => { running++; max = Math.max(max, running); await gate; running--; }, alert: async (x) => sent.push(x), now: () => 0 });
  const a = c.tick(); const b = c.tick(); release(); await a; await b; assert.equal(max, 1); assert.equal(sent.length, 0);
});

// 58 step 1, point 6: files are closed after reading; scripts for the CEO's Mac use nothing Linux-only
const repo = new URL("../../", import.meta.url).pathname;
export const unclosedOpens = (src) => src.split("\n").map((l, i) => [i + 1, l]).filter(([, l]) => /(^|[^\w.])open\(/.test(l) && !/\bwith\s+open\(/.test(l) && !/atexit/.test(l) && !/^\s*#/.test(l)).map(([n]) => n);
export const linuxOnly = (src) => src.split("\n").map((l, i) => [i + 1, l]).filter(([, l]) => !/^\s*#/.test(l) && /\bstat -c\b|readlink -f|\bdate -d\b|\bsed -i\b(?! ?'')|\bgrep -P\b|\bxargs -r\b|\/proc\//.test(l) && !/stat -f %L/.test(l)).map(([n]) => n);
test("58-6a the checks themselves find an unclosed open and a Linux-only command", () => {
  assert.deepEqual(unclosedOpens('x = json.load(open("a"))\nwith open("b") as f: pass\nPath("c").read_text()'), [1]);
  assert.deepEqual(linuxOnly('S=$(stat -c %s f)\nsed -i "" x\nok=1'), [1, 2]);
});
test("58-6b no Python script in the repo leaves a file open", () => {
  const bad = [];
  for (const dir of ["practice", "calendar", "ops"]) for (const f of fs.readdirSync(path.join(repo, dir)).filter((x) => x.endsWith(".py"))) {
    if (dir === "calendar" && f === "gcal_sync.py") continue;   // holds its lock file open for the life of the process on purpose
    const n = unclosedOpens(fs.readFileSync(path.join(repo, dir, f), "utf8")); if (n.length) bad.push(`${dir}/${f}:${n}`);
  }
  assert.deepEqual(bad, []);
});
test("58-6c the scripts the CEO runs on a Mac (restore-backup.sh and the calendar scripts) use nothing Linux-only", () => {
  const bad = []; for (const f of ["ops/restore-backup.sh", ...fs.readdirSync(path.join(repo, "calendar")).map((x) => "calendar/" + x)]) { const n = linuxOnly(fs.readFileSync(path.join(repo, f), "utf8")); if (n.length) bad.push(`${f}:${n}`); }
  assert.deepEqual(bad, []);
});

// 58 step 2: the three tool definitions are in one place, used by the plugin and by version C
import { TOOL_SPECS } from "../src/toolspec.js";
test("58-7 the tool definitions: three tools, each with name, description and parameters; the all-day rule and the budget view are stated in them", () => {
  assert.deepEqual(Object.keys(TOOL_SPECS), ["bus_publish", "bus_read", "bus_finish"]);
  for (const [k, v] of Object.entries(TOOL_SPECS)) { assert.equal(v.name, k); assert.ok(v.description.length > 20); assert.equal(v.parameters.type, "object"); }
  assert.match(TOOL_SPECS.bus_publish.parameters.properties.all_day.description, /LAST day/); assert.match(TOOL_SPECS.bus_read.parameters.properties.view.description, /budget/);
});

// 58 step 2 practice: version C, hard case 6. The same CEO message after a rebuild of the store from the readable log, worded differently by the agent, made a second weight line.
test("58-8 rebuild from the log, then the same host message in another session worded differently: still one record", async () => {
  const { openStore } = await import("../src/store.js"); const { rebuildStore } = await import("../src/dailylog.js"); const { createBus } = await import("../src/bus.js");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bus-rb58-")), logDir = path.join(dir, "log"), root = path.join(dir, "ws");
  for (const a of ["coo", "cos", "cho", "cfo", "clo"]) fs.mkdirSync(path.join(root, a, "state"), { recursive: true });
  fs.writeFileSync(path.join(root, "cho", "state", "topics.md"), "# topics\n- body measurements | state/body-measurements.md | date, time of day, measurement details, notes/comments, run ID, event ID | 2026-11-02\n");
  const mk = (store) => createBus({ store, root, wake: async () => ({ ok: true, text: "x" }), limits: { retries: 2, wakeMs: 500 }, notify: async () => ({ ok: true }) });
  const st1 = openStore(path.join(dir, "a.sqlite"), { logDir }), bus1 = mk(st1);
  st1.recordInbound("agent:coo:explicit:s1", "m77");
  const a = await bus1.publish("coo", { type: "record.logged", owner: "cho", item: "weight", topic: "body measurements", values: { "time of day": "this morning", "notes/comments": "81.6 kg weight" }, note: "81.6 kg this morning" }, { sessionKey: "agent:coo:explicit:s1" }); assert.equal(a.ok, true, JSON.stringify(a));
  const st2 = openStore(path.join(dir, "b.sqlite")); rebuildStore(logDir, st2); const bus2 = mk(st2);
  st2.recordInbound("agent:coo:explicit:s2", "m77");
  const b = await bus2.publish("coo", { type: "record.logged", owner: "cho", item: "weight", topic: "body measurements", values: { date: "2026-12-28", "time of day": "morning", "notes/comments": "Weight: 81.6 kg" } }, { sessionKey: "agent:coo:explicit:s2" });
  assert.equal(b.duplicate, true, JSON.stringify(b));
  assert.equal(fs.readFileSync(path.join(root, "cho", "state", "body-measurements.md"), "utf8").split("\n").filter((l) => l.includes("81.6")).length, 1);
});
