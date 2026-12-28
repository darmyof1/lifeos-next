import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { mkHome, fakeModel, say, callsOf, run } from "./helpers.mjs";

// handover 59 point 4: the answer cannot claim more than what happened; the program adds one line per stored or refused event
const buy = ["bus_publish", { type: "purchase.recorded", item: "test-lamp", status: "paid", amount: 40, currency: "USD", owner: "clo" }];
const go = async (script, message = "I bought a test-lamp for 40 USD, paid.", home = mkHome(), extra = []) => { const m = await fakeModel(script); const r = await run(home, m.url, message, extra); m.close(); return { r, m, home }; };

test("59-4a one Saved line per stored event, from the program, with no event ID", async () => {
  const { r } = await go([callsOf(buy), say("")]);
  assert.equal(r.reply, "Saved: test-lamp, 40 USD, paid (lifestyle and budget)");
});
test("59-4b the model's text stays above; lines it wrote itself are dropped", async () => {
  const { r } = await go([callsOf(buy), say("Saved: a car\nAnything else?")]);
  assert.equal(r.reply, "Anything else?\nSaved: test-lamp, 40 USD, paid (lifestyle and budget)");
});
test("59-4c a refused event is a Not saved line with the reason", async () => {
  const { r } = await go([callsOf(["bus_publish", { type: "record.logged", owner: "clo", item: "plant", topic: "nothing here", values: { a: "1" } }]), say("Sorry.")]);
  assert.match(r.reply, /\nNot saved: plant: unknown topic/);
});
test("59-4d a refusal that the agent then corrects leaves only the Saved line", async () => {
  const { r } = await go([callsOf(["bus_publish", { ...buy[1], status: "bought" }]), callsOf(buy), say("")]);
  assert.equal(r.reply, "Saved: test-lamp, 40 USD, paid (lifestyle and budget)");
});
test("59-4e the model claims a save and nothing was stored: the answer says so", async () => {
  const { r } = await go([say("Recorded your lamp.")], "I bought a lamp for 40");
  assert.match(r.reply, /Nothing new was saved from this message\.$/);
});
test("59-4f the same purchase sent twice in one turn gives one line", async () => {
  const { r } = await go([callsOf(buy, buy), say("")]);
  assert.equal(r.reply.split("\n").length, 1, r.reply);
});
test("59-4g a delete question: the line says nothing is deleted and what to reply", async () => {
  const home = mkHome(); fs.writeFileSync(path.join(home, "workspaces", "cos", "state", "calendar-journal.md"), "name | start | end | status | run ID | event ID | requested by\nTax appointment | 2027-04-08 14:00 | 2027-04-08 15:00 | written | seed-run | seed-evt-16 | CEO\n");
  const { r } = await go([callsOf(["bus_publish", { type: "calendar.requested", delete_of: "seed-evt-16", ceo_words: "remove the tax appointment" }]), say("")], "Can you remove the tax appointment?", home);
  assert.equal(r.reply, "Not deleted yet: Tax appointment, 2027-04-08 14:00. To delete it, reply: approve seed-evt-16");
});
test("59-4h a calendar entry and a record in a note", async () => {
  const { r } = await go([callsOf(["bus_publish", { type: "calendar.requested", title: "dentist", start: "2027-01-05 15:00" }], ["bus_publish", { type: "record.logged", owner: "clo", item: "Rocky", note: "got a bath" }]), say("")], "dentist on Jan 5 at 3pm; Rocky got a bath");
  assert.equal(r.reply, "Saved: calendar: dentist, 2027-01-05 15:00 to 16:00\nSaved: lifestyle: Rocky, got a bath");
});
test("59-4i two refusals of the same thing give one line, the last one", async () => {
  const rec = (o) => ["bus_publish", { type: "record.logged", owner: "clo", topic: "nothing here", values: { a: "1" }, ...o }];
  const { r } = await go([callsOf(rec({})), callsOf(rec({ item: "plant" })), say("Sorry.")]);
  assert.equal(r.reply.split("\n").filter((l) => l.startsWith("Not saved")).length, 1, r.reply); assert.match(r.reply, /unknown topic/);
});
