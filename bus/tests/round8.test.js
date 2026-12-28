// Handover 57: the same CEO message delivered again (another session) is one record / budget / calendar entry even when the agent words it differently the second time.
// Found by the hard cases of the first night run. Each test failed on the earlier code first (output in ~/handover/h57/tests-before-fix-57-dupes.txt).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { setup, lines } from "./helpers.js";

function env() {
  const t = setup();
  fs.writeFileSync(t.root + "/cho/state/topics.md", "# topics\n- workouts | state/workout-tracker.md | date, what, minutes, run ID, event ID | 2026-11-02\n- body measurements | state/body-measurements.md | date, time of day, measurement details, notes/comments, run ID, event ID | 2026-11-02\n");
  const as = (agent, session, msg) => { const sk = `agent:${agent}:explicit:${session}`; t.store.recordInbound(sk, msg); return (p) => t.bus.publish(agent, p, { sessionKey: sk }); };
  return { t, as };
}
test("dup 1 the same message in another session: a record with other item and column wording but the same numbers is the same record", async () => {
  const { t, as } = env();
  const a = await as("coo", "s1", "m1")({ type: "record.logged", owner: "cho", item: "squat session", topic: "workouts", values: { date: "2026-12-26", what: "squat", minutes: "20" } });
  assert.equal(a.ok, true, JSON.stringify(a));
  const b = await as("coo", "s2", "m1")({ type: "record.logged", owner: "cho", item: "leg day", topic: "workouts", values: { what: "squats", minutes: "20 min" } });
  assert.equal(b.duplicate, true, JSON.stringify(b)); assert.equal(b.event_id, a.event_id);
  assert.equal(lines(t.read("cho", "workout-tracker.md"), "squat").length, 1);
});
test("dup 2 in the same session two records with the same numbers are two records when the agent says the second is new (59 point 2); another message with the same numbers is another record", async () => {
  const { t, as } = env(); const pub = as("coo", "s1", "m1");
  const a = await pub({ type: "record.logged", owner: "cho", item: "yoga", topic: "workouts", values: { what: "yoga", minutes: "30" } });
  const b = await pub({ type: "record.logged", owner: "cho", item: "stretching", topic: "workouts", values: { what: "stretching", minutes: "30" }, new: true });
  assert.notEqual(b.duplicate, true); assert.notEqual(a.event_id, b.event_id);
  const c = await as("coo", "s3", "m2")({ type: "record.logged", owner: "cho", item: "yoga", topic: "workouts", values: { what: "yoga", minutes: "30" } });
  assert.notEqual(c.duplicate, true);
  assert.equal(lines(t.read("cho", "workout-tracker.md"), "30").length, 3);
});
test("dup 3 a budget told twice (other session) with other wording is one budget; two budgets of the same amount in one message stay two", async () => {
  const { t, as } = env();
  const a = await as("coo", "s1", "m1")({ type: "budget.set", item: "monthly clock budget", amount: 101, currency: "DOP", period: "month" });
  const b = await as("coo", "s2", "m1")({ type: "budget.set", item: "clock budget", amount: 101, currency: "DOP", period: "month" });
  assert.equal(b.duplicate, true, JSON.stringify(b)); assert.equal(b.event_id, a.event_id);
  const p = as("coo", "s5", "m3");
  const c = await p({ type: "budget.set", item: "coffee budget", amount: 300, currency: "DOP", period: "month" });
  const d = await p({ type: "budget.set", item: "snack budget", amount: 300, currency: "DOP", period: "month" });
  assert.notEqual(d.duplicate, true); assert.notEqual(c.event_id, d.event_id);
  const e = await as("coo", "s6", "m3")({ type: "budget.set", item: "snack budget", amount: 300, currency: "DOP", period: "month" });
  assert.equal(e.duplicate, true, JSON.stringify(e)); assert.equal(e.event_id, d.event_id);
  assert.equal(lines(t.read("cfo", "budget.md"), "clock").length, 1);
});
test("dup 4 a calendar entry told twice (other session) with other wording but the same time is one entry", async () => {
  const { t, as } = env();
  const a = await as("coo", "s1", "m1")({ type: "calendar.requested", title: "Team lunch", start: "2027-06-03 12:30", end: "2027-06-03 13:30" });
  const b = await as("coo", "s2", "m1")({ type: "calendar.requested", title: "Lunch with the team", start: "2027-06-03 12:30", end: "2027-06-03 13:30" });
  assert.equal(b.duplicate, true, JSON.stringify(b)); assert.equal(b.event_id, a.event_id);
  assert.equal(lines(t.read("cos", "calendar-journal.md"), "2027-06-03 12:30").length, 1);
  const c = await as("coo", "s3", "m2")({ type: "calendar.requested", title: "Dentist", start: "2027-06-03 12:30", end: "2027-06-03 13:30" });
  assert.notEqual(c.duplicate, true);   // another message: another entry (the overlap rules decide, not the duplicate check)
});
test("dup 5 a run ID the agent put among the values (different the second time) does not make the same message another record", async () => {
  const { t, as } = env();
  const a = await as("coo", "s1", "m1")({ type: "record.logged", owner: "cho", item: "body measurements", topic: "body measurements", values: { date: "2026-12-27", "time of day": "morning", "notes/comments": "Weight: 81.6 kg", "run ID": "coo-20261227-0021" } });
  assert.equal(a.ok, true, JSON.stringify(a));
  const b = await as("coo", "s2", "m1")({ type: "record.logged", owner: "cho", item: "weight", topic: "body measurements", values: { date: "2026-12-27", "time of day": "morning", "notes/comments": "Weight: 81.6 kg" } });
  assert.equal(b.duplicate, true, JSON.stringify(b)); assert.equal(b.event_id, a.event_id);
  assert.equal(lines(t.read("cho", "body-measurements.md"), "81.6").length, 1);
});
test("budget a chief was told: the CLO may publish a budget the CEO told it (no agent-to-agent message exists after step 2); the CoS may not", async () => {
  const { t, as } = env();
  const a = await as("clo", "s1", "m1")({ type: "budget.set", item: "monthly pharmacy budget", amount: 400, currency: "DOP", period: "month" });
  assert.equal(a.ok, true, JSON.stringify(a)); assert.equal(lines(t.read("cfo", "budget.md"), "pharmacy").length, 1);
  const b = await t.bus.publish("cos", { type: "budget.set", item: "x", amount: 5 }); assert.equal(b.ok, false); assert.match(b.error, /CoS/);
});
test("owner of a new purchase: left out by the COO or the CFO, code uses the owner of the same item bought before; an unknown item says to ask the CEO and writes nothing", async () => {
  const { t, as } = env();
  const a = await t.bus.publish("cho", { type: "purchase.recorded", item: "foam roller", status: "paid", amount: 100, currency: "DOP", request_id: "q1" });
  assert.equal(a.ok, true, JSON.stringify(a));
  const b = await t.bus.publish("coo", { type: "purchase.recorded", item: "foam roller", status: "paid", amount: 35, currency: "USD", request_id: "q2" });
  assert.equal(b.ok, true, JSON.stringify(b)); assert.equal(lines(t.read("cfo", "budget.md"), "foam roller").filter((l) => /cho/i.test(l) && /(?<![0-9])35(?![0-9])/.test(l)).length, 1); assert.equal(fs.existsSync(path.join(t.root, "clo", "state", "lifestyle.md")), false);
  const c = await t.bus.publish("cfo", { type: "purchase.recorded", item: "patio umbrella", status: "paid", amount: 1800, currency: "DOP", request_id: "q3" });
  assert.equal(c.ok, false); assert.match(c.error, /ceo\.asked|ask the CEO/); assert.equal(lines(t.read("cfo", "budget.md"), "umbrella").length, 0);
  const d = await t.bus.publish("coo", { type: "purchase.recorded", item: "patio umbrella", status: "paid", amount: 1800, currency: "DOP", owner: "clo", request_id: "q4" });
  assert.equal(d.ok, true, JSON.stringify(d));
});
test("dup 6 the first wording keeps the run ID and the date in a note, the second holds the weight in a column: still the same message", async () => {
  const { t, as } = env();
  const a = await as("coo", "s1", "m1")({ type: "record.logged", owner: "cho", item: "body weight", topic: "body measurements", note: "I weighed 81.6 kg this morning. Date: 2026-12-27. Time of day: morning. Run ID: coo-20261227-1003." });
  assert.equal(a.ok, true, JSON.stringify(a));
  const b = await as("coo", "s2", "m1")({ type: "record.logged", owner: "cho", item: "body measurements", topic: "body measurements", values: { date: "2026-12-27", "time of day": "morning", "notes/comments": "Weight: 81.6 kg", "run ID": "coo-20261227-1004" } });
  assert.equal(b.duplicate, true, JSON.stringify(b)); assert.equal(b.event_id, a.event_id);
});
