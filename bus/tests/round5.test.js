// Handover 57, Part 1, section B (records by column name, new topics, budget period). Each test failed on the handover-56 code first.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { setup, lines } from "./helpers.js";

// the live topic layouts (names and columns only), written into the owners' index files
const BODY = "date, time of day, measurement details (weight, height, body fat, BMI, circumferences, DOP), notes/comments, run ID, event ID";
const WORK = "date, exercise, muscle group/specific, category/type, equipment, sets, reps, weight, tempo, rest, RPE/intensity, duration, distance, workout focus, limitation, progress/notes, run ID, event ID";
const DENTAL = "date of procedure, procedure type, supplied clinical/admin details, follow-up required, next check-up date, run ID, event ID";
function live(t) {
  const w = (a, f, x) => fs.writeFileSync(path.join(t.root, a, "state", f), x);
  w("cho", "topics.md", `# topics\nhealth-plan | state/health-plan.md | columns not read | 2026-11-01\nbody-measurements | state/body-measurements.md | ${BODY} | 2026-11-02\nworkout-tracker | state/workout-tracker.md | ${WORK} | 2026-11-03\ndental-care | state/dental-care.md | ${DENTAL} | 2026-11-04\nvehicle | state/vehicle.csv | part, date | 2026-11-05\n`);
  w("cho", "body-measurements.md", "# body\n"); w("cho", "workout-tracker.md", "# workouts\n"); w("cho", "dental-care.md", "# dental\n"); w("cho", "vehicle.csv", "part,date\n");
}
const rec = (o = {}) => ({ type: "record.logged", owner: "cho", ...o });

// B8. record.logged takes values by column name.
test("B8 body measurements: the value goes under its column, run ID and event ID are filled, a dash where nothing was said", async () => {
  const t = setup(); live(t);
  const r = await t.bus.publish("cho", rec({ item: "weigh-in", topic: "body-measurements", values: { "time of day": "morning", "measurement details": "weight 80.9 kg, waist 90 cm, body fat 19%" }, request_id: "r1" }));
  assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(r.state, "done");
  const l = lines(t.read("cho", "body-measurements.md"), "80.9"); assert.equal(l.length, 1);
  const c = l[0].split("|").map((x) => x.trim()); assert.equal(c.length, 6);
  assert.match(c[0], /^\d{4}-\d{2}-\d{2}$/); assert.equal(c[1], "morning"); assert.match(c[2], /80\.9.*90.*19/); assert.equal(c[3], "—"); assert.equal(c[4], "run: r1".replace("run: ", "")); assert.equal(c[5], r.event_id);
});
test("B8 a workout with seven values keeps every value in its column and a dash in the rest", async () => {
  const t = setup(); live(t);
  const r = await t.bus.publish("cho", rec({ item: "deadlift", topic: "workout-tracker", values: { exercise: "deadlift", sets: 3, reps: 5, weight: "100 kg", "RPE/intensity": 8, duration: "20 min" }, request_id: "r2" }));
  assert.equal(r.ok, true, JSON.stringify(r));
  const c = lines(t.read("cho", "workout-tracker.md"), "deadlift")[0].split("|").map((x) => x.trim()); assert.equal(c.length, 18);
  assert.equal(c[1], "deadlift"); assert.equal(c[5], "3"); assert.equal(c[6], "5"); assert.equal(c[7], "100 kg"); assert.equal(c[10], "8"); assert.equal(c[11], "20 min"); assert.equal(c[2], "—"); assert.equal(c[17], r.event_id);
});
test("B8 a date the CEO gave replaces today; a column named by its first words ('date') matches 'date of procedure'", async () => {
  const t = setup(); live(t);
  const r = await t.bus.publish("cho", rec({ item: "cleaning", topic: "dental-care", values: { date: "2026-12-20", "procedure type": "cleaning", "next check-up date": "2027-06-15" }, request_id: "r3" }));
  assert.equal(r.ok, true, JSON.stringify(r));
  const c = lines(t.read("cho", "dental-care.md"), "cleaning")[0].split("|").map((x) => x.trim()); assert.equal(c[0], "2026-12-20"); assert.equal(c[4], "2027-06-15");
});
test("B8 an unknown column is refused with the list of the topic's columns, and nothing is written", async () => {
  const t = setup(); live(t);
  const r = await t.bus.publish("cho", rec({ item: "x", topic: "workout-tracker", values: { exercise: "squat", tempo2: "fast" }, request_id: "r4" }));
  assert.equal(r.ok, false); assert.ok(Array.isArray(r.columns) && r.columns.includes("exercise") && r.columns.includes("RPE/intensity")); assert.match(r.error, /tempo2/);
  assert.equal(lines(t.read("cho", "workout-tracker.md"), "squat").length, 0);
});
test("B8 a topic whose columns are not read, or a csv file, refuses values and says to use a note; the old note record still works", async () => {
  const t = setup(); live(t);
  const a = await t.bus.publish("cho", rec({ item: "x", topic: "health-plan", values: { a: 1 }, request_id: "r5" })); assert.equal(a.ok, false); assert.match(a.error, /columns/);
  const b = await t.bus.publish("cho", rec({ item: "x", topic: "vehicle", values: { colour: "p" }, request_id: "r6" })); assert.equal(b.ok, false);   // 58: a csv topic takes values by the file's header names; a name that is not in the header is refused
  const c = await t.bus.publish("cho", rec({ item: "knee brace", note: "wore it for the run", request_id: "r7" })); assert.equal(c.ok, true); assert.equal(lines(t.read("cho", "health-plan.md"), "knee brace").length, 1);
});
test("B8 view topics gives each topic's columns, so the agent knows the names", () => {
  const t = setup(); live(t);
  const v = t.bus.read("cho", { view: "topics", agent: "cho" });
  const w = v.topics.find((x) => x.topic === "workout-tracker"); assert.ok(w.columns.includes("RPE/intensity")); assert.equal(w.columns.length, 18);
  assert.equal(v.topics.find((x) => x.topic === "body-measurements").columns[2], "measurement details (weight, height, body fat, BMI, circumferences, DOP)");
});

// B9. A new topic: one event makes the file and the index line, with the columns the agent proposes (run ID and event ID are added by code).
const newTopic = (o = {}) => ({ type: "topic.created", owner: "clo", name: "tea tasting notes", columns: ["date", "tea", "origin", "rating out of 10"], ...o });
test("B9 a new topic makes the file (header + columns) and the index line; the first record then fits its columns", async () => {
  const t = setup(); live(t);
  fs.writeFileSync(path.join(t.root, "clo", "state", "topics.md"), "# topic index\n- lifestyle | state/lifestyle.md | columns not read | seeded 2026-11-22\n");
  const r = await t.bus.publish("clo", newTopic({ request_id: "t1" })); assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(r.state, "done"); assert.equal(r.file, "tea-tasting-notes.md");
  const idx = lines(t.read("clo", "topics.md"), "tea tasting notes"); assert.equal(idx.length, 1);
  assert.match(idx[0], /^- tea tasting notes \| state\/tea-tasting-notes\.md \| date, tea, origin, rating out of 10, run ID, event ID \| \d{4}-\d{2}-\d{2}/);
  assert.match(t.read("clo", "tea-tasting-notes.md"), /^date \| tea \| origin \| rating out of 10 \| run ID \| event ID$/m, "the header row of the live topic files");
  const rr = await t.bus.publish("clo", { type: "record.logged", owner: "clo", item: "Da Hong Pao", topic: "tea tasting notes", values: { tea: "Da Hong Pao", origin: "Wuyi", "rating out of 10": 9 }, request_id: "t2" });
  assert.equal(rr.ok, true, JSON.stringify(rr)); const c = lines(t.read("clo", "tea-tasting-notes.md"), "Da Hong Pao")[0].split("|").map((x) => x.trim()); assert.equal(c[2], "Wuyi"); assert.equal(c[3], "9");
});
test("B9 an existing topic name, an unusable name or too few columns is refused; the same event twice is one topic; nothing is written on a refusal", async () => {
  const t = setup(); live(t);
  fs.writeFileSync(path.join(t.root, "clo", "state", "topics.md"), "# topic index\n- pet care | state/pet-care.md | date, what, dog, details, run ID, event ID | 2026-11-01\n");
  const before = t.read("clo", "topics.md");
  assert.equal((await t.bus.publish("clo", newTopic({ name: "Pet  Care", request_id: "u1" }))).ok, false);
  assert.equal((await t.bus.publish("clo", newTopic({ name: "../etc", request_id: "u2" }))).ok, false);
  assert.equal((await t.bus.publish("clo", newTopic({ columns: ["date"], request_id: "u3" }))).ok, false);
  assert.equal((await t.bus.publish("clo", newTopic({ owner: "coo", request_id: "u4" }))).ok, false);
  assert.equal(t.read("clo", "topics.md"), before);
  const a = await t.bus.publish("clo", newTopic({ request_id: "u5" })), b = await t.bus.publish("clo", newTopic({ request_id: "u5" }));
  assert.equal(a.ok, true); assert.equal(b.duplicate, true); assert.equal(lines(t.read("clo", "topics.md"), "tea tasting notes").length, 1);
});
test("B9 the COO may make a topic for an owner on the CEO's words; a crash between the index line and the header is completed without a double line", async () => {
  const t = setup(); live(t);
  fs.writeFileSync(path.join(t.root, "cho", "state", "topics.md"), "# topics\n");
  const ev = await t.bus.publish("coo", { type: "topic.created", owner: "cho", name: "blood pressure", columns: ["date", "time", "top number", "bottom number", "pulse"], request_id: "v1" });
  assert.equal(ev.ok, true, JSON.stringify(ev));
  const t2 = setup(); fs.writeFileSync(path.join(t2.root, "cho", "state", "topics.md"), "# topics\n");
  const stored = t2.store.publish({ type: "topic.created", from: "cho", to: "cho", request_id: "w1", item: "blood pressure", status: "created", follows: null, fields: { owner: "cho", name: "blood pressure", file: "blood-pressure.md", columns: "date, time, run ID, event ID" }, new: false, test: 0, host_msg: false, woken: false }, { deadlineMs: 1000 }).event;
  t2.bus.writers.plan(stored); assert.throws(() => t2.bus.writers.run(stored, { crashAfter: 1 }), /simulated crash/);
  await t2.bus.recover(); assert.equal(lines(t2.read("cho", "topics.md"), "blood pressure").length, 1); assert.match(t2.read("cho", "blood-pressure.md"), /^date \| time \| run ID \| event ID$/m);
});

// Budget period: the line says per week, per month or per year as the CEO said.
test("B10 a budget carries its period: week, month or year; without one it is refused", async () => {
  const t = setup();
  const m = await t.bus.publish("cfo", { type: "budget.set", item: "coffee budget", amount: 800, currency: "DOP", period: "month", request_id: "x1" }); assert.equal(m.ok, true, JSON.stringify(m));
  const y = await t.bus.publish("cfo", { type: "budget.set", item: "travel budget", amount: 60000, currency: "USD", period: "year", request_id: "x2" }); assert.equal(y.ok, true);
  const w = await t.bus.publish("coo", { type: "budget.set", item: "snack budget", amount: 90, period: "week", request_id: "x3" }); assert.equal(w.ok, true); assert.match((await t.bus.publish("coo", { type: "budget.set", item: "tea budget", amount: 90, request_id: "x5" })).error, /period is missing/);
  const b = t.read("cfo", "budget.md");
  assert.match(lines(b, "coffee budget")[0], /DOP 800 per month/); assert.match(lines(b, "travel budget")[0], /USD 60000 per year/); assert.match(lines(b, "snack budget")[0], /DOP 90 per week/);
  assert.equal((await t.bus.publish("cfo", { type: "budget.set", item: "x budget", amount: 5, period: "fortnight", request_id: "x4" })).ok, false);
});

// B13. A readable log: every event also goes, as one plain line, into an append-only Markdown file per day, written by code; the store can be rebuilt from the files.
import os from "node:os";
import { openStore } from "../src/store.js";
import { createBus } from "../src/bus.js";
import { rebuildStore, readLog } from "../src/dailylog.js";
function logged() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bus-log-")), logDir = path.join(dir, "log");
  const root = path.join(dir, "ws"); for (const a of ["coo", "cos", "cho", "cfo", "clo"]) fs.mkdirSync(path.join(root, a, "state"), { recursive: true });
  fs.writeFileSync(path.join(root, "cfo", "state", "budget.md"), "# budget\n"); fs.writeFileSync(path.join(root, "cos", "state", "calendar-journal.md"), "name | start | end | status | run ID | event ID | requested by\n");
  const store = openStore(path.join(dir, "bus.sqlite"), { logDir });
  const bus = createBus({ store, root, wake: async () => ({ ok: true, text: "ok" }), limits: { retries: 1, wakeMs: 200 }, notify: async () => ({ ok: true }) });
  return { dir, logDir, root, store, bus };
}
const dump = (store) => ({
  events: store.db.prepare("select seq, id, request_id, ts, from_agent, to_agent, type, item, status, follows, fields_json, state, reason, result_json, test, dedupe_key, base_key, item_norm, host_msg, woken, attempts, deadline from events order by seq").all(),
  writes: store.db.prepare("select event_id, tag, agent, file, line, done from writes order by event_id, tag").all(),
  notices: store.db.prepare("select event_id, ts, text from notices order by nid").all(),
  history: store.db.prepare("select event_id, ts, state, note from history order by hid").all().length,
});
test("B13 every event is one plain line in the day's Markdown file, appended by code; the lines read as sentences and carry the event ID", async () => {
  const t = logged();
  await t.bus.publish("clo", buy({ item: "air fryer", request_id: "l1" }));
  const files = fs.readdirSync(t.logDir); assert.equal(files.length, 1); assert.match(files[0], /^\d{4}-\d{2}-\d{2}\.md$/);
  const txt = fs.readFileSync(path.join(t.logDir, files[0]), "utf8"); assert.match(txt, /^# Bus log \d{4}-\d{2}-\d{2}/);
  const ls = txt.split("\n").filter((l) => l.startsWith("- ")); assert.ok(ls.length >= 3, "event, lines, state"); assert.ok(ls.every((l) => /^- \d\d:\d\d:\d\d [a-z]+ /.test(l)));
  assert.ok(ls.some((l) => /event .*purchase\.recorded paid "air fryer"/.test(l)));
  const before = txt; await t.bus.publish("clo", buy({ item: "garden hose", request_id: "l2" })); assert.ok(fs.readFileSync(path.join(t.logDir, files[0]), "utf8").startsWith(before), "append only: the first part is unchanged");
});
test("B13 the store is rebuilt from the log files alone: events, lines, states, results and notices equal the original (a mix of every event type)", async () => {
  const t = logged();
  fs.writeFileSync(path.join(t.root, "clo", "state", "topics.md"), "# topic index\n");
  await t.bus.publish("clo", buy({ item: "air fryer", request_id: "m1" }));
  await t.bus.publish("coo", { type: "purchase.recorded", item: "air fryer", status: "refunded", amount: 380, currency: "DOP", request_id: "m2" });
  await t.bus.publish("clo", buy({ item: "mattress topper", amount: 700, request_id: "m3" }));
  await t.bus.publish("coo", { type: "owner.changed", item: "mattress topper", to_owner: "cho", request_id: "m4" });
  await t.bus.publish("cfo", { type: "budget.set", item: "coffee budget", amount: 800, period: "month", request_id: "m5" });
  await t.bus.publish("clo", { type: "topic.created", owner: "clo", name: "tea notes", columns: ["date", "tea", "rating"], request_id: "m6" });
  await t.bus.publish("cho", { type: "calendar.requested", title: "Physio", start: "2027-05-14 09:00", end: "2027-05-14 09:45", request_id: "m7" });
  await t.bus.publish("coo", { type: "ceo.asked", question: "CHO or CLO?", request_id: "m8" });
  const q = await t.bus.publish("coo", { type: "ceo.asked", question: "second?", request_id: "m9" }); t.bus.finish("cho", { event_id: q.event_id, result: "yes" });
  t.store.addNotice("bus-x#test", "a notice");
  const want = dump(t.store);
  const fresh = openStore(path.join(t.dir, "rebuilt.sqlite")); const r = rebuildStore(t.logDir, fresh);
  assert.ok(r.events >= 9); assert.deepEqual(dump(fresh), want);
  // the rebuilt store behaves like the original: the same request is kept as one, and the next event gets the next number
  const bus2 = createBus({ store: fresh, root: t.root, wake: async () => ({ ok: true, text: "ok" }), limits: { retries: 1, wakeMs: 200 }, notify: async () => ({ ok: true }) });
  const again = await bus2.publish("clo", buy({ item: "air fryer", request_id: "m1" })); assert.equal(again.duplicate, true);
  const next = await bus2.publish("clo", buy({ item: "hose", request_id: "m10" })); assert.match(next.event_id, /-0010$/);
  assert.equal(readLog(t.logDir).length > 20, true);
});
test("B13 a crash between the lines of an event: the rebuilt store knows which lines were written, and recover completes the rest once", async () => {
  const t = logged();
  const ev = t.store.publish({ type: "purchase.recorded", from: "clo", to: "cfo", request_id: "k1", item: "garden hose", status: "paid", follows: null, fields: { amount: 300, currency: "DOP", owner: "clo" }, new: false, test: 0, host_msg: false, woken: false }, { deadlineMs: 1 }).event;
  t.bus.writers.plan(ev); assert.throws(() => t.bus.writers.run(ev, { crashAfter: 1 }), /simulated crash/);
  const fresh = openStore(path.join(t.dir, "rebuilt2.sqlite")); rebuildStore(t.logDir, fresh);
  assert.deepEqual(dump(fresh).writes, dump(t.store).writes);
  const bus2 = createBus({ store: fresh, root: t.root, wake: async () => ({ ok: true, text: "ok" }), limits: { retries: 1, wakeMs: 200 }, notify: async () => ({ ok: true }) });
  await bus2.recover(); assert.equal(lines(fs.readFileSync(path.join(t.root, "clo", "state", "lifestyle.md"), "utf8"), "garden hose").length, 1);
  assert.equal(lines(fs.readFileSync(path.join(t.root, "cfo", "state", "budget.md"), "utf8"), "garden hose").length, 1);
});
const buy = (o = {}) => ({ type: "purchase.recorded", item: "air fryer", status: "paid", amount: 380, currency: "DOP", owner: "clo", ...o });
