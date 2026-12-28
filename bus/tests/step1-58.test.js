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
