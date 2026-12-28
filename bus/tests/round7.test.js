// Handover 57, Part 1, B10: calendar deletes on the bus keep today's approval path. Each test failed on the earlier code first
// (output in ~/handover/h57/tests-before-fix-57-delete.txt).
import test from "node:test";
import assert from "node:assert/strict";
import { setup, lines } from "./helpers.js";

async function withEntry() {
  const t = setup();
  const a = await t.bus.publish("coo", { type: "calendar.requested", title: "Workout", domain: "cho", start: "2027-06-01 07:00", end: "2027-06-01 08:00", request_id: "d0" });
  return { t, id: a.event_id };
}
const journal = (t) => t.read("cos", "calendar-journal.md");
test("B10 delete: a request writes ONLY delete-pending-approval (same event ID as the entry) and the entry stays current", async () => {
  const { t, id } = await withEntry();
  const r = await t.bus.publish("coo", { type: "calendar.requested", delete_of: id, ceo_words: "Can you remove the workout?", request_id: "d1" });
  assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(r.needs_approval, true); assert.equal(r.journal_event_id, id);
  const l = lines(journal(t), "delete-pending-approval"); assert.equal(l.length, 1); assert.ok(l[0].includes(id)); assert.equal(lines(journal(t), "| deleted |").length, 0);
});
test("B10 delete: approve with his words writes deleted with the same event ID; asking again after that is refused", async () => {
  const { t, id } = await withEntry();
  await t.bus.publish("coo", { type: "calendar.requested", delete_of: id, ceo_words: "Should we drop the workout?", request_id: "d1" });
  const r = await t.bus.publish("coo", { type: "calendar.requested", delete_of: id, approved: true, ceo_words: "approve " + id, request_id: "d2" }, { ceoMessage: "approve " + id });
  assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(lines(journal(t), "| deleted |").length, 1); assert.ok(lines(journal(t), "| deleted |")[0].includes(id));
  const again = await t.bus.publish("coo", { type: "calendar.requested", delete_of: id, ceo_words: "remove it", request_id: "d3" });
  assert.equal(again.ok, false); assert.match(again.error, /already deleted|no current/i);
});
test("B10 delete: approved without a pending line only asks him, unless his words ORDER the delete; an order writes both lines at once", async () => {
  const { t, id } = await withEntry();
  const no = await t.bus.publish("coo", { type: "calendar.requested", delete_of: id, approved: true, ceo_words: "approve", request_id: "d1" }, { ceoMessage: "approve" });
  assert.equal(no.ok, true); assert.equal(no.needs_approval, true); assert.equal(lines(journal(t), "| deleted |").length, 0);
  const ord = await t.bus.publish("coo", { type: "calendar.requested", delete_of: id, order: true, ceo_words: "Delete the workout on 2027-06-01", request_id: "d2" }, { ceoMessage: "Delete the workout on 2027-06-01" });
  assert.equal(ord.ok, true, JSON.stringify(ord)); assert.equal(lines(journal(t), "delete-pending-approval").length, 1); assert.equal(lines(journal(t), "| deleted |").length, 1);
});
test("B10 delete: only the COO may publish a delete, ceo_words is needed, an unknown event ID is refused with a clear text, the deleted entry no longer blocks time", async () => {
  const { t, id } = await withEntry();
  const x = await t.bus.publish("cho", { type: "calendar.requested", delete_of: id, approved: true, ceo_words: "remove", request_id: "d1" }); assert.equal(x.ok, false); assert.match(x.error, /COO/);
  const y = await t.bus.publish("coo", { type: "calendar.requested", delete_of: id, request_id: "d2" }); assert.equal(y.ok, false); assert.match(y.error, /ceo_words/);
  const z = await t.bus.publish("coo", { type: "calendar.requested", delete_of: "nope-1", ceo_words: "remove", request_id: "d3" }); assert.equal(z.ok, false); assert.match(z.error, /nope-1/);
  await t.bus.publish("coo", { type: "calendar.requested", delete_of: id, order: true, ceo_words: "Delete the workout", request_id: "d4" }, { ceoMessage: "Delete the workout" });
  const n = await t.bus.publish("coo", { type: "calendar.requested", title: "Busy block", start: "2027-06-01 07:00", end: "2027-06-01 08:00", block: "busy", ceo_words: "block it", request_id: "d5" });
  assert.equal(n.ok, true); assert.equal(n.conflict, undefined);
});
test("B10 delete: the same request twice writes one line (no doubles)", async () => {
  const { t, id } = await withEntry();
  const q = { type: "calendar.requested", delete_of: id, ceo_words: "remove the workout?", request_id: "d1" };
  await t.bus.publish("coo", q); await t.bus.publish("coo", q);
  assert.equal(lines(journal(t), "delete-pending-approval").length, 1);
});

// Found by the first practice run (handover 57): a record without any value was stored as "body measurements | logged": the CEO's number was lost.
test("B8 a record with neither values nor a note is refused, so no value is ever lost silently", async () => {
  const t = setup();
  const a = await t.bus.publish("coo", { type: "record.logged", owner: "cho", item: "body measurements", request_id: "e1" });
  assert.equal(a.ok, false); assert.match(a.error, /values|note/);
  const b = await t.bus.publish("coo", { type: "record.logged", owner: "cho", item: "body measurements", topic: "sleep", request_id: "e2" });
  assert.equal(b.ok, false);
  const c = await t.bus.publish("coo", { type: "record.logged", owner: "cho", item: "body measurements", note: "weight 81.9 kg", request_id: "e3" });
  assert.equal(c.ok, true, JSON.stringify(c));
  assert.equal(lines(t.read("cho", "health-plan.md"), "81.9").length, 1);
});

// Found by the first hard-case practice run (handover 57): block busy without the CEO's words was silently dropped, yet the agent said "marked busy".
test("B10 block busy without the CEO's words is refused (never silently ignored); with his words it blocks", async () => {
  const t = setup();
  const a = await t.bus.publish("coo", { type: "calendar.requested", title: "Fitting", start: "2027-07-01 10:00", end: "2027-07-01 11:00", block: "busy", request_id: "b1" });
  assert.equal(a.ok, false); assert.match(a.error, /ceo_words/);
  const b = await t.bus.publish("cho", { type: "calendar.requested", title: "Fitting", start: "2027-07-01 10:00", end: "2027-07-01 11:00", block: "busy", ceo_words: "block it", request_id: "b2" });
  assert.equal(b.ok, false); assert.match(b.error, /COO|CEO/);
  const c = await t.bus.publish("coo", { type: "calendar.requested", title: "Fitting", start: "2027-07-01 10:00", end: "2027-07-01 11:00", block: "busy", ceo_words: "treat it as busy", request_id: "b3" });
  assert.equal(c.ok, true, JSON.stringify(c)); assert.equal(lines(t.read("cos", "calendar-journal.md"), "block=busy").length, 1);
  const d = await t.bus.publish("coo", { type: "calendar.requested", title: "Chat", start: "2027-07-01 10:30", end: "2027-07-01 11:00", request_id: "b4" });
  assert.ok(d.conflict, JSON.stringify(d));
});

// Found by hard case 7 in the practice round (handover 57): the same CEO message delivered again after a rebuild made a second weight line, because the agent named the record differently.
test("A the same CEO message with the same values is one record, whatever the agent calls the item the second time", async () => {
  const t = setup(); (await import("node:fs")).writeFileSync(t.root + "/cho/state/topics.md", "# topics\n- workouts | state/workout-tracker.md | date, what, minutes, run ID, event ID | 2026-11-02\n");
  const q = (item) => ({ type: "record.logged", owner: "cho", item, topic: "workouts", values: { date: "2026-12-26", what: "squat", minutes: "20" }, request_id: "msg:m9" });
  const a = await t.bus.publish("coo", q("squat session")); assert.equal(a.ok, true, JSON.stringify(a));
  const b = await t.bus.publish("coo", q("leg workout")); assert.equal(b.duplicate, true, JSON.stringify(b)); assert.equal(b.event_id, a.event_id);
  assert.equal(lines(t.read("cho", "workout-tracker.md"), "squat").length, 1);
  const c = await t.bus.publish("coo", { ...q("squat session"), values: { date: "2026-12-26", what: "squat", minutes: "30" } }); assert.notEqual(c.duplicate, true); // other values are another record
});
test("A the same message twice stays one record after the store was rebuilt from the readable log", async () => {
  const fs = await import("node:fs"), os = await import("node:os"), path = await import("node:path");
  const { openStore } = await import("../src/store.js"); const { rebuildStore } = await import("../src/dailylog.js"); const { createBus } = await import("../src/bus.js");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bus-rb-")), logDir = path.join(dir, "log"), root = path.join(dir, "ws");
  for (const a of ["coo", "cos", "cho", "cfo", "clo"]) fs.mkdirSync(path.join(root, a, "state"), { recursive: true });
  fs.writeFileSync(path.join(root, "cho", "state", "topics.md"), "# topics\n- workouts | state/workout-tracker.md | date, what, minutes, run ID, event ID | 2026-11-02\n");
  const mk = (db, ld) => createBus({ store: openStore(path.join(dir, db), ld ? { logDir: ld } : {}), root, wake: async () => ({ ok: true, text: "x" }), limits: { retries: 2, wakeMs: 500 }, notify: async () => ({ ok: true }) });
  const q = { type: "record.logged", owner: "cho", item: "squat session", topic: "workouts", values: { date: "2026-12-26", what: "squat", minutes: "20" }, request_id: "msg:m10" };
  const bus1 = mk("a.sqlite", logDir); const a = await bus1.publish("coo", q); assert.equal(a.ok, true, JSON.stringify(a));
  const store2 = openStore(path.join(dir, "b.sqlite")); rebuildStore(logDir, store2);
  const bus2 = createBus({ store: store2, root, wake: async () => ({ ok: true, text: "x" }), limits: { retries: 2, wakeMs: 500 }, notify: async () => ({ ok: true }) });
  const b = await bus2.publish("coo", { ...q, item: "leg workout" }); assert.equal(b.duplicate, true, JSON.stringify(b));
  assert.equal(fs.readFileSync(path.join(root, "cho", "state", "workout-tracker.md"), "utf8").split("\n").filter((l) => l.includes("squat")).length, 1);
});

// Found by a flaky delete test (handover 57): an event ID can hold a digit run that looks like a card number; IDs made by code must not be scanned (as moves and follows already are not).
test("B10 an event ID in delete_of is never taken for a card number", async () => {
  const t = setup();
  const r = await t.bus.publish("coo", { type: "calendar.requested", delete_of: "bus-4111111111111111-0001", ceo_words: "remove it", request_id: "x1" });
  assert.equal(r.ok, false); assert.match(r.error, /no current calendar entry/);
});
test("B10 the CEO's approve words may hold a bus event ID whatever its digits are (code-made IDs are not card numbers)", async () => {
  const { secretLike } = await import("../src/validate.js");
  const luhn = (d) => { let s = 0, dbl = false; for (let i = d.length - 1; i >= 0; i--) { let n = +d[i]; if (dbl) { n *= 2; if (n > 9) n -= 9; } s += n; dbl = !dbl; } return s % 10 === 0; };
  let id = null; for (let s = 0; s < 3000 && !id; s++) { const cand = `bus-202612270217${String(s % 100).padStart(2, "0")}-${String(1 + Math.floor(s / 100)).padStart(4, "0")}`; if (luhn(cand.replace(/\D/g, ""))) id = cand; }
  assert.ok(id, "found an ID whose digits pass the card test");
  assert.equal(secretLike("approve " + id), false);
  assert.equal(secretLike("my card is 4111 1111 1111 1111"), true);   // a real card number is still refused
});
