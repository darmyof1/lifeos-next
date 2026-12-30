import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { setup as base, lines } from "./helpers.js";
const setup = () => { const t = base(); fs.writeFileSync(path.join(t.root, "cho", "state", "topics.md"), "# topics\nworkouts | workout-tracker.md | date, what, minutes, run ID, event ID | 2026-11-02\n"); return t; };

// handover 59 point 2: the same fact twice in one message
const buy = (o = {}) => ({ type: "purchase.recorded", item: "mechanical keyboard", status: "paid", amount: 89, currency: "USD", owner: "clo", request_id: "m1", ...o });
const rec = (o = {}) => ({ type: "record.logged", owner: "clo", item: "mechanical keyboard", note: "ordered on Amazon", request_id: "m1", ...o });
const life = (t, s) => lines(t.read("clo", "lifestyle.md"), s).length;

test("59-2a purchase, then a record without a topic of the same item and owner: only the purchase is stored, and the result says so", async () => {
  const t = setup(); await t.bus.publish("coo", buy()); const r = await t.bus.publish("coo", rec());
  assert.equal(r.stored, false, JSON.stringify(r)); assert.match(r.tell_agent, /purchase/); assert.equal(life(t, "keyboard"), 1);
});
test("59-2b the item may be named shorter in one of the two", async () => {
  const t = setup(); await t.bus.publish("coo", buy()); const r = await t.bus.publish("coo", rec({ item: "keyboard" })); assert.equal(r.stored, false, JSON.stringify(r)); assert.equal(life(t, "keyboard"), 1);
});
test("59-2c a record that reads as a purchase and comes FIRST is refused, so only the purchase can be stored", async () => {
  const t = setup(); const r = await t.bus.publish("coo", rec({ note: "Ordered on Amazon, 89 usd, already paid" }));
  assert.equal(r.ok, false); assert.match(r.error, /purchase\.recorded/);
  await t.bus.publish("coo", buy()); assert.equal(life(t, "keyboard"), 1);
});
test("59-2d the agent can say it is no purchase: new true stores the record", async () => {
  const t = setup(); const r = await t.bus.publish("coo", rec({ item: "loan", note: "Ana paid me back 500", new: true })); assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(life(t, "loan"), 1);
});
test("59-2e a record in a topic with its own fields stays allowed beside the purchase", async () => {
  const t = setup(); await t.bus.publish("coo", { type: "purchase.recorded", item: "oil change", status: "paid", amount: 3200, owner: "cho", request_id: "m1" });
  const r = await t.bus.publish("coo", { type: "record.logged", owner: "cho", item: "oil change", topic: "workouts", values: { what: "oil change" }, request_id: "m1" });
  assert.equal(r.ok, true, JSON.stringify(r)); assert.notEqual(r.stored, false); assert.equal(lines(t.read("cho", "workout-tracker.md"), "oil change").length, 1);
});
const walk = (o = {}) => ({ type: "record.logged", owner: "cho", item: "walk", topic: "workouts", values: { what: "walk", minutes: "30" }, request_id: "m2", ...o });
const walks = (t) => lines(t.read("cho", "workout-tracker.md"), "walk").length;
test("59-2f same owner, topic and numbers in one message: the second is a duplicate and the agent is told how to add a real second one", async () => {
  const t = setup(); await t.bus.publish("coo", walk()); const r = await t.bus.publish("coo", walk({ values: { what: "walking", minutes: "30" } }));
  assert.equal(r.stored, false, JSON.stringify(r)); assert.match(r.tell_agent, /new true/); assert.equal(walks(t), 1);
});
test("59-2g 30 minutes in the morning and 30 in the evening give two when the agent says new true", async () => {
  const t = setup(); await t.bus.publish("coo", walk({ values: { what: "walk morning", minutes: "30" } })); const r = await t.bus.publish("coo", walk({ values: { what: "walk evening", minutes: "30" }, new: true }));
  assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(walks(t), 2);
});
test("59-2h another message with the same numbers is stored", async () => {
  const t = setup(); await t.bus.publish("coo", walk()); await t.bus.publish("coo", walk({ request_id: "m3" })); assert.equal(walks(t), 2);
});
test("59-2i field names match without capitals, spaces, hyphens and underscores", async () => {
  const t = setup();
  fs.appendFileSync(path.join(t.root, "cho", "state", "topics.md"), "body | body.md | date, measurement details (weight, waist), next check-up date, run ID, event ID | 2026-11-01\n");
  const r = await t.bus.publish("coo", { type: "record.logged", owner: "cho", item: "w", topic: "body", values: { "Measurement-Details": "81 kg", "next_checkup date": "2027-01-01" }, request_id: "f1" });
  assert.equal(r.ok, true, JSON.stringify(r)); assert.match(t.read("cho", "body.md"), /81 kg \| 2027-01-01/);
});
test("62-E3 the purchase and a record of the same thing in the same topic from one message: only the purchase is stored; another thing is stored", async () => {
  const t = setup(), dir = path.join(t.root, "clo", "state"); fs.appendFileSync(path.join(dir, "topics.md"), "ecommerce purchases | ecommerce-purchases.md | date, site, item, amount, status, note, run ID, event ID | 2026-11-02\n");
  const v = (item) => ({ type: "record.logged", owner: "clo", topic: "ecommerce purchases", item, note: "Ordered on Amazon; already paid", values: { site: "Amazon", item, amount: "89", status: "paid" }, request_id: "m1" }); const p = await t.bus.publish("coo", buy({ topic: "ecommerce purchases" })); assert.equal(p.ok, true, p.error);
  for (const x of [v("mechanical keyboard"), { ...v("keyboard"), new: true }]) { const r = await t.bus.publish("coo", x); assert.equal(r.stored, false, JSON.stringify(r)); } assert.equal(lines(t.read("clo", "ecommerce-purchases.md"), "keyboard").length, 1);
  assert.notEqual((await t.bus.publish("coo", v("desk lamp"))).covered, true);
});
