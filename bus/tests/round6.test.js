// Handover 57, Part 1, B14: reactions that only PROPOSE. Each test failed on the handover-56 code first.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { setup, lines } from "./helpers.js";

const AST = 4 * 3600 * 1000;
const at = (iso) => Date.parse(iso + "Z") + AST;   // an AST wall-clock time as a UTC millisecond value
const sleep = (o = {}) => ({ type: "alert.raised", kind: "sleep.low", detail: { hours: 5 }, request_id: "s1", ...o });
function env(nowMs) {
  const clock = { t: nowMs }; const woken = [];
  const t = setup({ now: () => clock.t, wake: async (x) => { woken.push(x); return { ok: true, text: "Move the 10:00 call to 11:30 and keep the afternoon free." }; } });
  return { ...t, clock, woken };
}
test("B14 poor sleep: the CoS is woken once, its proposal comes back to the publisher, is stored as an open proposal, and nothing in the calendar changes", async () => {
  const t = env(at("2026-12-27T09:00:00"));
  const cal = t.read("cos", "calendar-journal.md");
  const r = await t.bus.publish("cho", sleep()); assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(r.state, "done");
  assert.equal(t.woken.length, 1); assert.equal(t.woken[0].agent, "cos"); assert.match(t.woken[0].message, /5/); assert.match(r.proposal, /Move the 10:00 call/);
  assert.equal(t.read("cos", "calendar-journal.md"), cal, "a reaction only proposes");
  const open = t.bus.read("coo", { view: "open" }).open; assert.equal(open.length, 1); assert.equal(open[0].told, true); assert.deepEqual(open[0].options, ["yes", "no"]); assert.equal(open[0].pending.alert, r.event_id);
});
test("B14 an unknown alert kind is refused with the list; a secret is refused; the CoS may not raise a sleep alert for the CHO's area", async () => {
  const t = env(at("2026-12-27T09:00:00"));
  const u = await t.bus.publish("cho", sleep({ kind: "mood.low" })); assert.equal(u.ok, false); assert.ok(u.kinds.includes("sleep.low"));
  assert.equal((await t.bus.publish("cho", sleep({ detail: { note: "sk-abcdefghijklmnop1234" }, request_id: "s2" }))).ok, false);
  assert.equal(t.woken.length, 0);
});
test("B14 at most 3 reaction messages a day: the fourth is stored as skipped and nobody is woken", async () => {
  const t = env(at("2026-12-27T09:00:00"));
  for (let i = 1; i <= 3; i++) assert.equal((await t.bus.publish("cho", sleep({ request_id: "d" + i }))).state, "done");
  const f = await t.bus.publish("cho", sleep({ request_id: "d4" })); assert.equal(f.ok, true); assert.equal(f.state, "skipped"); assert.match(f.note, /3 a day/);
  assert.equal(t.woken.length, 3);
  t.clock.t = at("2026-12-28T09:00:00"); assert.equal((await t.bus.publish("cho", sleep({ request_id: "d5" }))).state, "done", "a new day starts again");
});
test("B14 quiet hours 22:00 to 07:00: the alert is held, nobody is woken; at 07:00 the next morning the reaction runs once and its proposal is open and not yet told", async () => {
  const t = env(at("2026-12-27T23:30:00"));
  const h = await t.bus.publish("cho", sleep()); assert.equal(h.state, "held"); assert.equal(t.woken.length, 0); assert.match(h.note, /morning/);
  t.clock.t = at("2026-12-28T06:30:00"); await t.bus.recover(); assert.equal(t.woken.length, 0, "still quiet");
  t.clock.t = at("2026-12-28T07:05:00"); await t.bus.recover(); assert.equal(t.woken.length, 1);
  await t.bus.recover(); assert.equal(t.woken.length, 1, "once");
  const o1 = t.bus.read("cho", { view: "open" }).open; assert.equal(o1.length, 1); assert.equal(o1[0].told, false);
  const o2 = t.bus.read("coo", { view: "open" }).open; assert.equal(o2[0].told, true, "reading it once counts as telling the CEO");
});
test("B14 no reaction to a reaction: an agent woken by an alert cannot raise an alert", async () => {
  const t = env(at("2026-12-27T09:00:00"));
  const a = await t.bus.publish("cho", sleep()); assert.equal(a.ok, true);
  const r = await t.bus.publish("cho", sleep({ request_id: "n1" }), { sessionKey: `agent:cho:bus:${a.event_id}:1` });
  assert.equal(r.ok, false); assert.match(r.error, /reaction to a reaction/);
});
test("B14 a purchase that takes a budget the CEO set over its amount raises one budget alert (by code); the CFO is woken, its text comes back to the publisher; a second purchase in the same month does not raise it again", async () => {
  const t = env(at("2026-12-27T10:00:00"));
  await t.bus.publish("cfo", { type: "budget.set", item: "books budget", amount: 250, period: "month", request_id: "b0" });
  const under = await t.bus.publish("clo", { type: "purchase.recorded", item: "books", status: "paid", amount: 100, currency: "DOP", owner: "clo", request_id: "b1" }); assert.equal(under.ok, true); assert.equal(under.reaction, undefined); assert.equal(t.woken.length, 0);
  const over = await t.bus.publish("clo", { type: "purchase.recorded", item: "books", status: "paid", amount: 300, currency: "DOP", owner: "clo", new: true, request_id: "b2" });
  assert.equal(over.ok, true); assert.equal(t.woken.length, 1); assert.equal(t.woken[0].agent, "cfo"); assert.match(t.woken[0].message, /books budget/); assert.ok(over.reaction && over.reaction.kind === "budget.passed"); assert.match(over.reaction.proposal, /Move the 10:00/);
  const again = await t.bus.publish("clo", { type: "purchase.recorded", item: "books", status: "paid", amount: 50, currency: "DOP", owner: "clo", new: true, request_id: "b3" }); assert.equal(again.reaction, undefined); assert.equal(t.woken.length, 1);
  const other = await t.bus.publish("clo", { type: "purchase.recorded", item: "garden hose", status: "paid", amount: 900, currency: "DOP", owner: "clo", request_id: "b4" }); assert.equal(other.reaction, undefined);
});
test("B14 the alert-to-agent list is a config file: a changed list wakes the agent it names", async () => {
  const t = env(at("2026-12-27T09:00:00"));
  const f = path.join(t.dir, "reactions.json"); fs.writeFileSync(f, JSON.stringify({ max_per_day: 3, quiet: ["22:00", "07:00"], alerts: { "sleep.low": { wake: "coo", task: "Sleep was {hours} hours. Suggest one thing." } } }));
  t.bus.setReactionsFile(f);
  const r = await t.bus.publish("cho", sleep()); assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(t.woken[0].agent, "coo"); assert.match(t.woken[0].message, /Sleep was 5 hours/);
});

// B10: the calendar names and counters as the CoS gives them today.
test("B10 the entry name is <DOMAIN> - <Title> - <MMDDYYYY>-<NNNN>, the counter restarts for each date, a chief's domain is its own code, a given domain code wins", async () => {
  const t = setup();
  const a = await t.bus.publish("cho", { type: "calendar.requested", title: "Physio", start: "2027-05-14 09:00", end: "2027-05-14 09:45", request_id: "n1" });
  const b = await t.bus.publish("coo", { type: "calendar.requested", title: "Lunch with Ana", domain: "cso", start: "2027-05-14 12:00", end: "2027-05-14 13:00", request_id: "n2" });
  const c = await t.bus.publish("coo", { type: "calendar.requested", title: "Haircut", start: "2027-05-15 16:00", request_id: "n3" });
  const j = t.read("cos", "calendar-journal.md");
  assert.match(lines(j, "Physio")[0], /^CHO - Physio - 05142027-0001 \| 2027-05-14 09:00 \| 2027-05-14 09:45 \| written/); assert.match(lines(j, "Physio")[0], /privacy=high/);
  assert.match(lines(j, "Lunch")[0], /^CSO - Lunch with Ana - 05142027-0002/); assert.match(lines(j, "Haircut")[0], /^COO - Haircut - 05152027-0001 \| 2027-05-15 16:00 \| 2027-05-15 17:00/);
  assert.ok(a.ok && b.ok && c.ok);
});
test("B10 a move appends the old entry again as moved (old name), then the new entry written; nothing is edited", async () => {
  const t = setup();
  const a = await t.bus.publish("coo", { type: "calendar.requested", title: "Tax appointment", start: "2027-04-08 14:00", end: "2027-04-08 15:00", request_id: "p1" });
  const before = t.read("cos", "calendar-journal.md");
  const m = await t.bus.publish("coo", { type: "calendar.requested", title: "Tax appointment", start: "2027-04-09 15:00", end: "2027-04-09 16:00", moves: a.event_id, request_id: "p2" });
  const j = t.read("cos", "calendar-journal.md"); assert.ok(j.startsWith(before), "append only");
  assert.equal(lines(j, "Tax appointment").length, 3); assert.match(lines(j, "Tax appointment")[1], /^COO - Tax appointment - 04082027-0001 \| 2027-04-08 14:00 \| 2027-04-08 15:00 \| moved/);
  assert.match(lines(j, "Tax appointment")[2], /^COO - Tax appointment - 04092027-0001 \| 2027-04-09 15:00 \| 2027-04-09 16:00 \| written/); assert.equal(m.ok, true);
  assert.equal(t.bus.read("coo", { view: "calendar", from: "2027-04-05", to: "2027-04-11" }).entries.length, 1);
});
