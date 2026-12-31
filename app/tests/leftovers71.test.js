import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fakeModel, say, callsOf, AGENT } from "./helpers.mjs";
import { compose } from "../agent.mjs";

// Handover 71, part 0: what was left of handover 70. Invented data; the clock is Wednesday 2026-12-30 12:00 (or as given).
const SEED = new URL("../../results/69/seed-of-the-new-conversations", import.meta.url).pathname, NOON = "2026-12-30T16:00:00Z", EARLY = "2026-12-30T09:50:00Z";
const home_ = () => { const h = fs.mkdtempSync(path.join(os.tmpdir(), "m71-")); for (const a of fs.readdirSync(SEED)) fs.cpSync(path.join(SEED, a), path.join(h, "workspaces", a, "state"), { recursive: true }); return h; };
let n = 0;
async function send(home, text, script, { channel = "life", now = NOON } = {}) {
  const m = await fakeModel(script), r = await new Promise((ok) => { const p = spawn(process.execPath, ["--no-warnings", AGENT, "--home", home, "--channel", channel, "--session", channel, "--message-id", "m" + ++n], { env: { ...process.env, OPENAI_API_KEY: "k", OPENAI_BASE_URL: m.url, C_BACKOFF_MS: "0,0,0", C_NOW: now } }); let o = ""; p.stdout.on("data", (d) => (o += d)); p.on("close", () => ok(JSON.parse(o.trim().split("\n").pop()))); p.stdin.end(text); });
  m.close(); return { ...r, sent: m.calls.map((c) => JSON.stringify(c.input)) };
}
const pub = (a) => ["bus_publish", a], TIRES = "rotated the tires at 61,200 miles, cost 1,500";
const buy = pub({ type: "purchase.recorded", item: "tire rotation", status: "paid", amount: 1500, owner: "clo" }), work = pub({ type: "record.logged", owner: "clo", topic: "vehicle maintenance", item: "tire rotation", values: { work: "rotated the tires", note: "61,200 miles" } });

test("71-1 what is not saved yet is said, with the question", async () => {
  let r = await send(home_(), TIRES, [callsOf(buy, work), say("Which vehicle was this for?")]); assert.match(r.reply, /Saved: tire rotation, 1500 DOP, paid/); assert.match(r.reply, /^Not saved yet: 61,200 miles\. Which vehicle\?$/m);
  r = await send(home_(), TIRES, [callsOf(buy), say("OK"), say("Which vehicle was it?")]); assert.match(r.reply, /^Not saved yet: 61,200 miles\. Which vehicle was it\?$/m);
  // nothing is said when every number is saved, or when a number is no value
  r = await send(home_(), "paid 1500 for the tire rotation", [callsOf(buy), say("Which vehicle was it?")]); assert.doesNotMatch(r.reply, /Not saved yet/);
  assert.equal(compose("Which one?", [{ saved: true, text: "Saved: coffee, 300 DOP, paid" }], "2 coffees for 300"), "Which one?\nSaved: coffee, 300 DOP, paid");
});
const meet = (start) => pub({ type: "calendar.requested", title: "Meeting with boss", domain: "CCO", start }), BOSS = "schedule a meeting with boss at 10:30 am";
test("71-2 a time without a day: today when it is still to come, else tomorrow; the model may not ask", async () => {
  let r = await send(home_(), BOSS, [say("Which day is the meeting?"), callsOf(meet("2026-12-30 10:30")), say("OK")], { channel: "calendar", now: EARLY }); assert.match(r.reply, /Saved: calendar: Meeting with boss, 2026-12-30 10:30/); assert.match(r.sent[0], /2026-12-30/); assert.doesNotMatch(r.reply, /Which day/);
  r = await send(home_(), BOSS, [callsOf(meet("2026-12-30 10:30")), callsOf(meet("2026-12-31 10:30")), say("OK")], { channel: "calendar", now: NOON }); assert.match(r.reply, /2026-12-31 10:30/); assert.match(r.sent[1], /Thursday 2026-12-31/);
  r = await send(home_(), BOSS, [callsOf(meet("2027-01-05 10:30")), callsOf(meet("2026-12-30 10:30")), say("OK")], { channel: "calendar", now: EARLY }); assert.match(r.reply, /2026-12-30 10:30/);
  // a day that he named, a move and a plain remark are not touched
  for (const t of ["schedule a meeting with boss on friday at 10:30 am", "move the meeting to 10:30 am", "the bus came at 10:30 am"]) { r = await send(home_(), t, [say("OK")], { channel: "calendar", now: EARLY }); assert.doesNotMatch(r.sent[0], /A time without a day/, t); }
});
test("71-3 the doctor and the pity come once", async () => {
  const pain = pub({ type: "record.logged", owner: "cho", item: "back pain", note: "My back hurts since Monday." }), Q = "my back hurts since monday, should I train legs today?", count = (s, re) => (s.match(re) ?? []).length, KIND = "I'm sorry your back has been hurting since Monday; that sounds rough.";
  let r = await send(home_(), Q, [callsOf(pain), say("Skip leg training today; see a doctor if it persists."), say(KIND)], { channel: "health" }); assert.equal(count(r.reply, /doctor/gi), 1, r.reply); assert.equal(count(r.reply, /sorry/gi), 1, r.reply); assert.match(r.reply, /Skip leg training/);
  r = await send(home_(), Q, [callsOf(pain), say("I'm sorry about your back. Skip leg training today."), say(KIND)], { channel: "health" }); assert.equal(count(r.reply, /doctor/gi), 1, r.reply); assert.equal(count(r.reply, /sorry/gi), 1, r.reply); assert.match(r.reply, /Skip leg training/);
  r = await send(home_(), "my back hurts since monday", [callsOf(pain), say("OK"), say(KIND)], { channel: "health" }); assert.equal(count(r.reply, /doctor/gi), 1, r.reply); assert.equal(count(r.reply, /sorry/gi), 1);
});
test("71-1b his answer to the question does not save the price a second time", async () => {
  const h = home_(); await send(h, TIRES, [callsOf(buy, work), say("Which vehicle was this for?")]); const full = pub({ type: "record.logged", owner: "clo", topic: "vehicle maintenance", item: "tire rotation", values: { work: "rotated the tires", vehicle: "Honda", note: "61,200 miles" } });
  const r = await send(h, "the Honda", [callsOf(buy, full), say("OK")]); const f = fs.readFileSync(path.join(h, "workspaces/clo/state/lifestyle.md"), "utf8"); assert.equal(f.split("\n").filter((l) => /tire rotation/.test(l)).length, 1, f + r.reply); assert.match(r.reply, /vehicle maintenance/); assert.doesNotMatch(r.reply, /Saved: tire rotation, 1500/);
});
