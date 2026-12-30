import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { setup, lines } from "./helpers.js";

// Corrections A to C from the review of Part 1
const cal = (name, id, day = "2027-04-08") => `${name} | ${day} 14:00 | ${day} 15:00 | written | seed-run | ${id} | CEO\n`;
const mk = (...rows) => { const t = setup(); fs.appendFileSync(path.join(t.root, "cos", "state", "calendar-journal.md"), rows.join("")); return t; };
const order = (t, id, message, words) => t.bus.publish("coo", { type: "calendar.requested", delete_of: id, order: true, ceo_words: words, request_id: "o1" }, { ceoMessage: message });
const journal = (t) => t.read("cos", "calendar-journal.md");
const untouched = (t, r) => { assert.equal(r.ok, false, JSON.stringify(r)); assert.equal(lines(journal(t), "| deleted |").length + lines(journal(t), "delete-pending-approval").length, 0); assert.match(r.error, /which one/); };
const DENT = "CHO - Dentist - 01052027-0001", BANK = "CFO - Bank visit - 01062027-0001", GYM = "CHO - Gym session - 01072027-0001";

test("A1 'delete the dentist' with the bank visit picked: nothing is deleted", async () => {
  const t = mk(cal(DENT, "ev-d"), cal(BANK, "ev-b")); untouched(t, await order(t, "ev-b", "delete the dentist", "delete the dentist"));
});
test("A2 'remove the tent from my shopping list' with the gym picked: nothing is deleted", async () => {
  const t = mk(cal(GYM, "ev-g")); untouched(t, await order(t, "ev-g", "remove the tent from my shopping list", "remove the tent from my shopping list"));
});
test("A3 two dentist entries: nothing is deleted and both are offered", async () => {
  const t = mk(cal(DENT, "ev-d1"), cal("CHO - Dentist - 02052027-0001", "ev-d2", "2027-05-08"));
  const r = await order(t, "ev-d1", "delete the dentist", "delete the dentist"); untouched(t, r);
  assert.deepEqual(r.which.map((x) => x.event_id), ["ev-d1", "ev-d2"]); assert.match(r.say.text, /^Which one should I delete: Dentist, 2027-04-08 14:00 or Dentist, 2027-05-08 14:00\?$/);
});
test("A4 the right entry, named by a title word or by its ID, is deleted", async () => {
  const t = mk(cal(DENT, "ev-d"), cal(BANK, "ev-b")); await order(t, "ev-d", "delete the dentist", "delete the dentist"); assert.equal(lines(journal(t), "| deleted |").length, 1);
  const u = mk(cal(DENT, "ev-d1"), cal(DENT.replace("0001", "0002"), "ev-d2")); await order(u, "ev-d2", "delete ev-d2", "delete ev-d2"); assert.equal(lines(journal(u), "| deleted |").length, 1);
});
test("A5 'tax appointment' is not ambiguous because another entry is an appointment too", async () => {
  const t = mk(cal("Tax appointment", "ev-t"), cal("Vet appointment", "ev-v", "2027-05-08")); await order(t, "ev-t", "delete the tax appointment", "delete the tax appointment"); assert.equal(lines(journal(t), "| deleted |").length, 1);
});

const tvSetup = () => { const t = setup(); fs.mkdirSync(path.join(t.root, "coo", "state"), { recursive: true }); fs.writeFileSync(path.join(t.root, "coo", "state", "settings.md"), "2026-12-01 | unit | body weight | kg | seed\n"); fs.writeFileSync(path.join(t.root, "clo", "state", "topics.md"), "# t\n"); fs.writeFileSync(path.join(t.root, "cho", "state", "topics.md"), "# t\n"); fs.mkdirSync(path.join(t.root, "cfo", "state"), { recursive: true }); fs.writeFileSync(path.join(t.root, "cfo", "state", "topics.md"), "# t\n");
  execFileSync("node", [new URL("../../app/seed-topics.mjs", import.meta.url).pathname, t.root], { stdio: "pipe" }); return t; };
const tv = (t, values, ceoWords, rq = "a") => t.bus.publish("coo", { type: "record.logged", owner: "clo", topic: "tv shows", item: values.show, values, request_id: rq }, { ceoWords, ceoMessage: ceoWords.at(-1) });

test("B1 'Watched Arrow' with season 1 and episode 1 made up by the model: both count as missing", async () => {
  const t = tvSetup(); const r = await tv(t, { show: "Arrow", season: 1, episode: 1 }, ["Watched Arrow"]); assert.equal(r.ok, false, JSON.stringify(r)); assert.deepEqual(r.missing, ["season", "episode"]);
});
for (const [name, words] of [["s1e2", ["Arrow, s1e2"]], ["digits", ["Arrow season 1 episode 2"]], ["number words", ["Arrow, season one, second episode"]], ["an earlier message", ["Arrow season 1", "the episode was 2"]]]) test(`B2 his numbers count: ${name}`, async () => {
  const t = tvSetup(); const r = await tv(t, { show: "Arrow", season: 1, episode: 2 }, words); assert.equal(r.ok, true, JSON.stringify(r));
});
test("B3 a made-up weight is refused, his weight is stored", async () => {
  const t = tvSetup(); const m = (values, w) => t.bus.publish("coo", { type: "record.logged", owner: "cho", topic: "body measurements", item: "w", values, request_id: w }, { ceoWords: [w], ceoMessage: w });
  assert.equal((await m({ weight: 80 }, "I weighed myself")).ok, false); assert.equal((await m({ weight: 79.8 }, "weight 79,8 today")).ok, true);
});

const workouts = () => { const t = setup(); fs.writeFileSync(path.join(t.root, "cho", "state", "topics.md"), "# t\nworkouts | workout-tracker.md | date, what, minutes, run ID, event ID | 2026-11-02\n"); return t; };
const rec = (t, item, values, o = {}) => t.bus.publish("coo", { type: "record.logged", owner: "cho", item, ...(values ? { topic: "workouts", values } : {}), request_id: "m", ...o });
test("C1 yoga 30 and stretching 30 are two records without new", async () => {
  const t = workouts(); await rec(t, "yoga", { what: "yoga", minutes: "30" }); const r = await rec(t, "stretching", { what: "stretching", minutes: "30" });
  assert.notEqual(r.stored, false, JSON.stringify(r)); assert.equal(lines(t.read("cho", "workout-tracker.md"), "30").length, 2);
});
test("C2 the same when only the item names the thing, and without a topic", async () => {
  const t = workouts(); await rec(t, "yoga", { minutes: "30" }); await rec(t, "stretching", { minutes: "30" }); assert.equal(lines(t.read("cho", "workout-tracker.md"), "30").length, 2);
  await rec(t, "left knee pain", null, { note: "5 of 10" }); const r = await rec(t, "right knee pain", null, { note: "5 of 10" }); assert.notEqual(r.stored, false, JSON.stringify(r));
});
test("C3 the same thing with the same numbers is still one", async () => {
  const t = workouts(); await rec(t, "walk", { what: "walk", minutes: "30" }); const r = await rec(t, "walking", { what: "walking", minutes: "30" }); assert.equal(r.stored, false, JSON.stringify(r));
});

// Part 2: a message that was being worked on when the service stopped is done again, once
test("R1 done again after a stop: what was already stored is not stored twice, in other words either", async () => {
  const t = workouts(); const ctx = (redo) => ({ redo });
  await t.bus.publish("coo", { type: "purchase.recorded", item: "lamp", status: "paid", amount: 40, owner: "clo", request_id: "m" });
  await t.bus.publish("coo", { type: "record.logged", owner: "clo", item: "bad night", note: "slept badly", request_id: "m" });
  const redo = { before: 2, used: new Set() };
  await t.bus.publish("coo", { type: "purchase.recorded", item: "desk lamp", status: "paid", amount: 40, owner: "clo", request_id: "m" }, ctx(redo));
  await t.bus.publish("coo", { type: "record.logged", owner: "clo", item: "night", note: "a bad night of sleep", request_id: "m" }, ctx(redo));
  await t.bus.publish("coo", { type: "record.logged", owner: "clo", item: "ran", note: "ran a little", request_id: "m" }, ctx(redo));
  assert.deepEqual(t.store.search({ limit: 20 }).length, 3, "only the run is new");
});
test("62-E5 a length he said in hours counts when the field is in minutes, and the other way round; a made-up length still counts as missing", async () => {
  const { checkValues } = await import("../src/topicdef.js"), def = (unit) => ({ fields: [{ name: "how long", type: "number", unit, required: true }] }), go = (unit, v, said) => checkValues(def(unit), { "how long": v }, "", said, [said]);
  for (const [u, v, s] of [["minutes", 180, "Had one today at 2 pm, 3 hours, pain 6"], ["min", 90, "it took 1.5 hours"], ["minutes", 90, "1h 30m"], ["minutes", 90, "an hour and a half"], ["minutes", 75, "1 hour and 15 minutes"], ["hours", 1.5, "90 minutes"], ["hours", 1.5, "1 hour 30 minutes"], ["minutes", 30, "half an hour"], ["minutes", 120, "duró 2 horas"], ["minutes", 60, "an hour"]]) assert.equal(go(u, v, s).ok, true, `${s} -> ${v} ${u}`);
  for (const [u, v, s] of [["minutes", 180, "had a migraine at 2 pm, pain 6"], ["minutes", 120, "3 hours"], ["kg", 180, "3 hours"], ["minutes", 360, "at 2 pm, pain 6"]]) assert.equal(go(u, v, s).ok, false, `${s} -> ${v} ${u}`);
});
