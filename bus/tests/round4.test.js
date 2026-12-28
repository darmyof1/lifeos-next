// Handover 57, Part 1, section A. Each test failed on the handover-56 code first (output kept in tests-before-fix-57.txt).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { setup, lines } from "./helpers.js";

const buy = (o = {}) => ({ type: "purchase.recorded", item: "air fryer", status: "paid", amount: 380, currency: "DOP", owner: "clo", ...o });

// A1. A refund or a correction belongs to the owner of the purchase it follows, whoever reports it.
test("A1 a refund told to the CHO for a CLO purchase is written in the CLO file (owner of the purchase), not the CHO file", async () => {
  const t = setup();
  const p = await t.bus.publish("clo", buy({ request_id: "a1" })); assert.equal(p.ok, true);
  const r = await t.bus.publish("cho", { type: "purchase.recorded", item: "air fryer", status: "refunded", amount: 380, currency: "DOP", request_id: "a2" });
  assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(r.state, "done");
  assert.equal(lines(t.read("clo", "lifestyle.md"), "air fryer").length, 2, "paid line and refund line in the CLO file");
  assert.equal(fs.existsSync(path.join(t.root, "cho", "state", "health-plan.md")) ? lines(t.read("cho", "health-plan.md"), "air fryer").length : 0, 0);
  const cfo = lines(t.read("cfo", "budget.md"), "air fryer"); assert.equal(cfo.length, 2); assert.ok(cfo[1].includes("owner: CLO"), cfo[1]);
  assert.equal(t.bus.read("coo", { view: "spent", item: "air fryer" }).totals.DOP, 0);
});
test("A1 a correction told to the COO for a CHO purchase keeps the owner and the topic file of the purchase", async () => {
  const t = setup();
  fs.writeFileSync(path.join(t.root, "cho", "state", "topics.md"), "# topics\nsupplies | supplies.md | date, item, amount, status, note, run ID, event ID | 2026-11-02\n");
  fs.writeFileSync(path.join(t.root, "cho", "state", "supplies.md"), "# supplies\n");
  const p = await t.bus.publish("cho", { type: "purchase.recorded", item: "protein powder", status: "paid", amount: 2300, currency: "DOP", topic: "supplies", request_id: "b1" }); assert.equal(p.ok, true, JSON.stringify(p));
  const r = await t.bus.publish("coo", { type: "purchase.recorded", item: "protein powder", status: "corrected", amount: 2350, currency: "DOP", owner: "clo", request_id: "b2" });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(lines(t.read("cho", "supplies.md"), "protein powder").length, 2, "the correction is a line of the same topic file");
  assert.equal(fs.existsSync(path.join(t.root, "clo", "state", "lifestyle.md")) ? lines(t.read("clo", "lifestyle.md"), "protein powder").length : 0, 0, "the owner named by the reporter is not used");
});
test("A1 two owners hold the item and none is named: the bus refuses, lists both purchases, writes nothing; the answer names the owner and the refund goes there", async () => {
  const t = setup();
  await t.bus.publish("clo", buy({ item: "tea set", amount: 320, request_id: "e1" }));
  await t.bus.publish("cho", buy({ item: "tea set", amount: 320, owner: "cho", request_id: "e2" }));
  const cfoBefore = t.read("cfo", "budget.md");
  const ask = await t.bus.publish("coo", { type: "purchase.recorded", item: "tea set", status: "refunded", amount: 320, currency: "DOP", request_id: "e3" });
  assert.equal(ask.ok, false); assert.equal(ask.which.length, 2); assert.deepEqual(ask.which.map((x) => x.owner).sort(), ["cho", "clo"]);
  assert.match(ask.error, /which one/i); assert.equal(t.read("cfo", "budget.md"), cfoBefore, "nothing written while the question is open");
  const ok = await t.bus.publish("coo", { type: "purchase.recorded", item: "tea set", status: "refunded", amount: 320, currency: "DOP", owner: "cho", request_id: "e4" });
  assert.equal(ok.ok, true, JSON.stringify(ok)); assert.equal(lines(t.read("cho", "health-plan.md"), "tea set").length, 2); assert.equal(lines(t.read("clo", "lifestyle.md"), "tea set").length, 1);
});
test("A1 the same owner holds two purchases of the item: refused with the list; follows with the event ID of one of them works", async () => {
  const t = setup();
  const a = await t.bus.publish("clo", buy({ item: "tea set", amount: 320, request_id: "f1" }));
  const b = await t.bus.publish("clo", buy({ item: "tea set", amount: 320, request_id: "f2" }));
  const ask = await t.bus.publish("clo", { type: "purchase.recorded", item: "tea set", status: "refunded", amount: 320, currency: "DOP", request_id: "f3" });
  assert.equal(ask.ok, false); assert.equal(ask.which.length, 2);
  const ok = await t.bus.publish("clo", { type: "purchase.recorded", item: "tea set", status: "refunded", amount: 320, currency: "DOP", follows: b.event_id, request_id: "f4" });
  assert.equal(ok.ok, true, JSON.stringify(ok)); assert.equal(ok.follows, b.event_id);
  assert.equal(t.bus.read("coo", { view: "spent", item: "tea set" }).totals.DOP, 320);
  assert.ok(a.event_id !== b.event_id);
});

// A2. Change of owner: one line in the old owner's file, one in the new owner's file; the CFO total does not change; the item is not counted twice; the history shows both.
const move = (o = {}) => ({ type: "owner.changed", item: "mattress topper", to_owner: "cho", ...o });
test("A2 a purchase moves from the CLO to the CHO: a line in each file, no new CFO line, the total stays, the history shows both events", async () => {
  const t = setup();
  const p = await t.bus.publish("clo", buy({ item: "mattress topper", amount: 700, request_id: "m1" })); assert.equal(p.ok, true);
  const cfoBefore = t.read("cfo", "budget.md");
  const r = await t.bus.publish("coo", move({ request_id: "m2" }));
  assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(r.state, "done");
  const oldL = lines(t.read("clo", "lifestyle.md"), "mattress topper"); assert.equal(oldL.length, 2); assert.match(oldL[1], /moved to CHO/); assert.ok(oldL[1].includes(r.event_id));
  const newL = lines(t.read("cho", "health-plan.md"), "mattress topper"); assert.equal(newL.length, 1); assert.match(newL[0], /700/); assert.match(newL[0], /from CLO/);
  assert.equal(t.read("cfo", "budget.md"), cfoBefore, "the CFO total and lines do not change");
  assert.equal(t.bus.read("coo", { view: "spent", item: "mattress topper" }).totals.DOP, 700);
  const h = t.bus.read("coo", { item: "mattress topper" }); assert.equal(h.events.filter((e) => e.type === "owner.changed").length, 1); assert.equal(h.events.filter((e) => e.type === "purchase.recorded").length, 1);
});
test("A2 any of the four agents may move; the CoS may not; the same owner, an unknown item and a repeat are refused or kept as one", async () => {
  const t = setup();
  await t.bus.publish("clo", buy({ item: "mattress topper", amount: 700, request_id: "n1" }));
  assert.equal((await t.bus.publish("cos", move({ request_id: "n2" }))).ok, false);
  assert.equal((await t.bus.publish("clo", move({ to_owner: "clo", request_id: "n3" }))).ok, false, "already with that owner");
  const none = await t.bus.publish("cfo", move({ item: "unknown thing", request_id: "n4" })); assert.equal(none.ok, false); assert.match(none.error, /no purchase|closest/);
  const a = await t.bus.publish("cfo", move({ request_id: "n5" })); assert.equal(a.ok, true, JSON.stringify(a));
  const again = await t.bus.publish("cfo", move({ request_id: "n5" })); assert.equal(again.duplicate, true);
  assert.equal(lines(t.read("cho", "health-plan.md"), "mattress topper").length, 1, "one line, however often it is sent");
});
test("A2 after a move, a refund follows the NEW owner and its file", async () => {
  const t = setup();
  await t.bus.publish("clo", buy({ item: "mattress topper", amount: 700, request_id: "o1" }));
  await t.bus.publish("coo", move({ request_id: "o2" }));
  const r = await t.bus.publish("clo", { type: "purchase.recorded", item: "mattress topper", status: "refunded", amount: 700, currency: "DOP", request_id: "o3" });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(lines(t.read("cho", "health-plan.md"), "mattress topper").length, 2, "the refund is a line of the new owner's file");
  assert.equal(lines(t.read("clo", "lifestyle.md"), "mattress topper").length, 2, "the CLO file holds the purchase and the moved line only");
  assert.equal(t.bus.read("coo", { view: "spent", item: "mattress topper" }).totals.DOP, 0);
});

// A6. The online-purchases file: its status column means delivery. The bus puts the purchase status in the note and a dash in status.
const ECOM = "date, site, item, amount, order no, status, courier, shipper, tracking, pounds, import cost DOP, price/pound DOP, total cost DOP, note, run ID, event ID";
test("A6 a purchase in the online-purchases file: dash in the delivery status column, the purchase status in the note", async () => {
  const t = setup();
  fs.writeFileSync(path.join(t.root, "clo", "state", "topics.md"), `# topics\nonline purchases | state/ecommerce-purchases.md | ${ECOM} | 2026-11-02\n`);
  fs.writeFileSync(path.join(t.root, "clo", "state", "ecommerce-purchases.md"), "# Ecommerce purchases\n");
  const p = await t.bus.publish("clo", buy({ item: "usb cable", amount: 480, topic: "online purchases", request_id: "g1" })); assert.equal(p.ok, true, JSON.stringify(p));
  await t.bus.publish("clo", { type: "purchase.recorded", item: "usb cable", status: "refunded", amount: 480, currency: "DOP", request_id: "g2" });
  const l = lines(t.read("clo", "ecommerce-purchases.md"), "usb cable"); assert.equal(l.length, 2);
  for (const x of l) { const c = x.split("|").map((y) => y.trim()); assert.equal(c[5], "—", "status column is for delivery"); }
  assert.match(l[0].split("|")[13], /paid/); assert.match(l[1].split("|")[13], /refunded/);
});

// A7. A way to check that no older line of a file the bus writes was changed: line count and hash of the part the bus knew.
test("A7 an older line edited by an agent is reported once (agent, file, no content); lines appended after the bus line are not a change; putting it back clears it", async () => {
  const t = setup(); const alerts = []; t.bus.setAlert(async (x) => { alerts.push(x); });
  fs.writeFileSync(path.join(t.root, "clo", "state", "lifestyle.md"), "# lifestyle\n2026-10-14 | Bird Feeder | paid purchase | 220 DOP | seed\n");
  const p = await t.bus.publish("clo", buy({ item: "garden hose", amount: 300, request_id: "h1" })); assert.equal(p.ok, true);
  let r = await t.bus.verify(); assert.equal(r.changed.length, 0);
  fs.appendFileSync(path.join(t.root, "clo", "state", "lifestyle.md"), "2026-12-27 | an agent line appended after\n");
  r = await t.bus.verify(); assert.equal(r.changed.length, 0, "an append is not a change");
  const f = path.join(t.root, "clo", "state", "lifestyle.md"); const orig = fs.readFileSync(f, "utf8");
  fs.writeFileSync(f, orig.replace("220 DOP", "250 DOP"));
  r = await t.bus.verify(); assert.deepEqual(r.changed.map((x) => `${x.agent}/${x.file}`), ["clo/lifestyle.md"]); assert.equal(JSON.stringify(r).includes("250"), false);
  await t.bus.verify(); assert.equal(alerts.length, 1, "one generic alert, not one per check");
  fs.writeFileSync(f, orig); r = await t.bus.verify(); assert.equal(r.changed.length, 0);
});
test("A7 a file shortened after the bus wrote to it is reported as changed", async () => {
  const t = setup();
  fs.writeFileSync(path.join(t.root, "clo", "state", "lifestyle.md"), "# lifestyle\nold one\nold two\n");
  await t.bus.publish("clo", buy({ item: "garden hose", amount: 300, request_id: "i1" }));
  const f = path.join(t.root, "clo", "state", "lifestyle.md"); fs.writeFileSync(f, "# lifestyle\n");
  const r = await t.bus.verify(); assert.ok(r.changed.length >= 1);
});

// A5. A question an agent asked the CEO is stored as open; any session of any agent sees it and can close it with the answer.
test("A5 an open question is stored, listed for every agent, closed by another agent with the CEO's answer, and the pending request comes back", async () => {
  const t = setup();
  const q = await t.bus.publish("coo", { type: "ceo.asked", item: "floor pillow", question: "CHO or CLO?", options: ["cho", "clo"], pending: { type: "purchase.recorded", item: "floor pillow", status: "paid", amount: 700, currency: "DOP" }, request_id: "q1" });
  assert.equal(q.ok, true, JSON.stringify(q)); assert.equal(q.state, "open");
  for (const a of ["coo", "cho", "clo", "cfo", "cos"]) { const o = t.bus.read(a, { view: "open" }); assert.equal(o.open.length, 1, a); assert.equal(o.open[0].question, "CHO or CLO?"); assert.equal(o.open[0].pending.amount, 700); }
  assert.equal(t.bus.read("coo", { view: "open", item: "something else" }).open.length, 0);
  const c = t.bus.finish("cho", { event_id: q.event_id, result: "CHO" });
  assert.equal(c.ok, true, JSON.stringify(c)); assert.equal(c.state, "done"); assert.equal(c.pending.item, "floor pillow"); assert.equal(c.asked_by, "coo");
  assert.equal(t.bus.read("coo", { view: "open" }).open.length, 0);
  assert.match(t.bus.finish("clo", { event_id: q.event_id, result: "CHO" }).note, /already closed/);
  const h = t.bus.read("coo", { item: "floor pillow" }); assert.ok(h.events.some((e) => e.type === "ceo.asked" && e.state === "done"));
});
test("A5 an open question with a token-like value is refused; an empty question is refused; an open question is not woken or retried at start", async () => {
  const t = setup();
  assert.equal((await t.bus.publish("coo", { type: "ceo.asked", question: "", request_id: "r1" })).ok, false);
  assert.equal((await t.bus.publish("coo", { type: "ceo.asked", question: "use sk-abcdefghijklmnop1234?", request_id: "r2" })).ok, false);
  await t.bus.publish("coo", { type: "ceo.asked", question: "CHO or CLO?", request_id: "r3" });
  const rec = await t.bus.recover(); assert.equal(t.calls.length, 0, "nobody is woken for an open question"); assert.ok(rec);
  assert.equal(t.bus.read("cfo", { view: "open" }).open.length, 1);
});
