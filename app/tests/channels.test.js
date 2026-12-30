import test from "node:test";
import assert from "node:assert/strict";
import { world, until, sleep } from "./world.mjs";
// Handover 63, A and B6: the five channels, the names of the chiefs, a channel that comes later. Fake Slack, invented data.
let w; test.afterEach(async () => { await w?.close(); w = null; });

test("63-A1 all five channels answer in place, each under the name and picture of its chief; a thread too; another user is ignored", async () => {
  w = await world(); await w.start(); const names = { "next-inbox": "COO", "next-health": "CHO", "next-life": "CLO", "next-money": "CFO", "next-calendar": "CoS" };
  for (const c of Object.keys(names)) w.slack.say(c, "hello from " + c); await w.finals(5);
  for (const [c, n] of Object.entries(names)) { const m = w.slack.bot().find((x) => x.text === "Heard: hello from " + c); assert.equal(m.username, n); assert.match(m.icon, /^:\w+:$/); }
  const top = w.slack.messages.find((m) => m.text === "hello from next-money"); w.slack.say("next-money", "in the thread", { thread_ts: top.ts }); w.slack.say("next-money", "bought test-x 1", { user: "U0SOMEONE99" }); await w.finals(6); await sleep(300);
  assert.equal(w.slack.bot().at(-1).thread_ts, top.ts); assert.equal(w.slack.bot().at(-1).username, "CFO"); assert.equal(w.slack.bot().length, 6);
});
test("63-A2 the role file of the channel is the only one the model gets, after the same rules", async () => {
  w = await world(); await w.start(); w.slack.say("next-health", "hi"); w.slack.say("next-money", "hi there"); await w.finals(2); const [a, b] = w.model.calls.map((c) => c.instructions);
  assert.match(a, /You answer as the CHO/); assert.doesNotMatch(a, /You answer as the (CFO|CLO|COO|CoS)/); assert.match(b, /You answer as the CFO/); assert.equal(a.split("# Your voice")[0], b.split("# Your voice")[0]); assert.match(a, /# LifeOS assistant/);
});
test("63-A3 a channel that is not there is no error; it is found later without a restart, and what he wrote there is answered once", async () => {
  w = await world({ LIFEOS_LOOK_MS: "400" }, { hidden: ["next-money", "next-calendar"] }); const seen = []; const p = w.start(); await p; await sleep(100); w.slack.say("next-inbox", "hi"); await w.finals(1);
  w.slack.say("next-money", "first words"); w.slack.show("next-money"); await w.finals(2); assert.match(w.out, /channel found: next-money/); assert.match(w.out, /not there yet: next-calendar/); assert.equal(w.slack.bot().at(-1).username, "CFO");
  w.slack.say("next-money", "second words"); await w.finals(3); await sleep(900); assert.equal(w.slack.bot().length, 3); w.slack.show("next-calendar"); await until(() => /all channels are there/.test(w.out), "all found");
});
test("63-B1 without the right chat:write.customize: under the app's name, one line in the log, no error, one answer each", async () => {
  w = await world({}, { customize: false }); await w.start(); w.slack.say("next-health", "one"); await w.finals(1); w.slack.say("next-life", "two"); await w.finals(2);
  assert.deepEqual(w.answers(), ["Heard: one", "Heard: two"]); assert.ok(w.slack.bot().every((m) => !m.username)); assert.equal(w.slack.log.filter(([k]) => k === "refused").length, 1); assert.match(w.out, /chat:write\.customize/);
});
test("63-B2 stopped between the first sign and the answer: the message under the chief's name is found again and changed, never a second one", async () => {
  w = await world(); w.model.delay = 1500; await w.start(); w.slack.say("next-calendar", "slow one"); await until(() => w.slack.bot().length === 1, "first sign"); await w.stop("SIGKILL");
  const { DatabaseSync } = await import("node:sqlite"); const d = new DatabaseSync(w.home + "/inbox.sqlite"); d.prepare("update msgs set ack_ts = null").run(); d.close();
  w.slack.say("next-health", "while away", { live: false }); await w.start(); await w.finals(2); await sleep(300);
  assert.equal(w.slack.bot().length, 2); assert.deepEqual(w.slack.bot().map((m) => [m.username, m.text]).sort(), [["CHO", "Heard: while away"], ["CoS", "Heard: slow one"]]);
});
