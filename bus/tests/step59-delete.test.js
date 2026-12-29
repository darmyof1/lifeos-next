import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { setup, lines } from "./helpers.js";
import { TOOL_SPECS } from "../src/toolspec.js";

// handover 59 point 1: deletes. Code checks the CEO's message of this turn; the model cannot approve by itself.
const J = "Tax appointment | 2027-04-08 14:00 | 2027-04-08 15:00 | written | seed-run | seed-evt-16 | CEO\n";
const mk = () => { const t = setup(); fs.appendFileSync(path.join(t.root, "cos", "state", "calendar-journal.md"), J); return t; };
const del = (t, message, o = {}, rq = "r1") => t.bus.publish("coo", { type: "calendar.requested", delete_of: "seed-evt-16", request_id: rq, ...o }, { ceoMessage: message });
const count = (t, status) => lines(t.read("cos", "calendar-journal.md"), `| ${status} |`).length;
const pending = async (t, r) => { assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(r.needs_approval, true, JSON.stringify(r)); assert.equal(count(t, "delete-pending-approval"), 1); assert.equal(count(t, "deleted"), 0); };
const ask = async (t) => pending(t, await del(t, "Can you remove the tax appointment from the calendar?", { ceo_words: "remove the tax appointment" }, "r0"));

test("59-1a the tool definition carries delete_of, ceo_words, approved, order and reason", () => {
  const p = TOOL_SPECS.bus_publish.parameters.properties;
  for (const k of ["delete_of", "ceo_words", "approved", "order", "reason"]) assert.ok(p[k], k);
});
test("59-1b the delete question is a pending request and he is told what to reply", async () => {
  const t = mk(); const r = await del(t, "Can you remove the tax appointment from the calendar?", { ceo_words: "Can you remove the tax appointment from the calendar?" });
  await pending(t, r); assert.match(r.tell_ceo, /approve seed-evt-16/);
});
test("59-1c approved: his message holds approve and the event ID", async () => {
  const t = mk(); await ask(t); const r = await del(t, "approve seed-evt-16", { approved: true });
  assert.equal(r.deleted !== undefined, true, JSON.stringify(r)); assert.equal(count(t, "deleted"), 1);
});
test("59-1d 'Yes, approve <ID>.' also works", async () => {
  const t = mk(); await ask(t); await del(t, "Yes, approve seed-evt-16.", { approved: true }); assert.equal(count(t, "deleted"), 1);
});
for (const [name, msg] of [
  ["a quoted approval", 'You wrote "approve seed-evt-16" but what does that do?'],
  ["a mention", "I will approve seed-evt-16 later if the date changes"],
  ["a question", "approve seed-evt-16 or keep it?"],
  ["a refusal", "do not approve seed-evt-16"],
  ["a negation after the word", "approve seed-evt-16? no, keep it"],
  ["a wrong ID", "approve seed-evt-1"],
  ["another ID", "approve seed-evt-160"],
  ["no approval at all", "thanks"],
]) test(`59-1e the model says approved, the message is ${name}: nothing is deleted`, async () => {
  const t = mk(); await ask(t); const r = await del(t, msg, { approved: true });
  assert.equal(count(t, "deleted"), 0, JSON.stringify(r)); assert.notEqual(r.deleted !== undefined, true);
});
test("59-1f approve with the exact ID deletes, also when nothing was pending (changed by the CEO after the Slack test)", async () => {
  const t = mk(); const r = await del(t, "approve seed-evt-16", { approved: true });
  assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(count(t, "delete-pending-approval"), 1); assert.equal(count(t, "deleted"), 1);
});
test("59-1g without the CEO's message (a woken agent) the model cannot approve or order", async () => {
  const t = mk(); await ask(t);
  await t.bus.publish("coo", { type: "calendar.requested", delete_of: "seed-evt-16", approved: true, order: true, ceo_words: "delete it", request_id: "w" });
  assert.equal(count(t, "deleted"), 0);
});
test("59-1h order: his words stand in his message with a delete word", async () => {
  const t = mk(); const r = await del(t, "Delete the tax appointment from my calendar.", { order: true, ceo_words: "delete the tax appointment" });
  assert.equal(count(t, "deleted"), 1, JSON.stringify(r));
});
for (const [name, msg, words] of [
  ["his words are not in the message", "please sort out the calendar, delete nothing yet", "delete the tax appointment"],
  ["no delete word", "the tax appointment is off the table", "the tax appointment is off"],
  ["a question", "Can you delete the tax appointment?", "delete the tax appointment"],
  ["a negation", "Don't delete the tax appointment.", "delete the tax appointment"],
]) test(`59-1i the model says order, ${name}: pending, nothing is deleted`, async () => {
  const t = mk(); await pending(t, await del(t, msg, { order: true, ceo_words: words }));
});
test("59-1j a second question while one is pending says it waits, and writes nothing", async () => {
  const t = mk(); await ask(t); const r = await del(t, "did you remove it?", { ceo_words: "remove it" }, "r9");
  await pending(t, r); assert.match(r.tell_ceo, /approve seed-evt-16/);
});
test("59-fix-2 a wrong status is put right by a new entry; the old one is not edited", async () => {
  const t = mk(); await ask(t); const old = t.bus.store.search({ type: "calendar.requested", includeTests: true })[0];
  assert.equal(old.status, "delete-pending-approval");
  t.bus.store.db.prepare("update events set status = 'deleted' where id = ?").run(old.id);   // what the earlier program wrote
  const id = t.bus.store.correctStatus(old.id, "delete-pending-approval", "nothing was deleted");
  assert.notEqual(id, old.id); assert.equal(t.bus.store.get(old.id).status, "deleted");
  const seen = t.bus.read("coo", { view: "events", type: "calendar.requested" }).events.find((e) => e.event_id === old.id);
  assert.equal(seen.status, "delete-pending-approval"); assert.equal(seen.corrected_by, id);
});
