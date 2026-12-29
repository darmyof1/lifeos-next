import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { mkHome, fakeModel, say, callsOf, AGENT } from "./helpers.mjs";

// The ten fixes after the CEO's Slack test (handover 59). One home = one test store; each message is one run of the real program against a fake model.
let n = 0;
const send = async (home, message, script = [say("OK")], { session = "s1", id = "m" + ++n } = {}) => {
  const m = await fakeModel(script);
  const r = await new Promise((resolve) => { const p = spawn(process.execPath, [AGENT, "--home", home, "--channel", "life", "--session", session, "--message-id", id], { env: { ...process.env, OPENAI_API_KEY: "test-not-a-key", OPENAI_BASE_URL: m.url, C_BACKOFF_MS: "0,0,0" } }); let o = ""; p.stdout.on("data", (d) => (o += d)); p.on("close", () => resolve(JSON.parse(o.trim().split("\n").pop()))); p.stdin.end(message); });
  m.close(); return { ...r, models: m.calls };
};
const journal = (home) => { const p = path.join(home, "workspaces", "cos", "state", "calendar-journal.md"); return fs.existsSync(p) ? fs.readFileSync(p, "utf8") : ""; };
const count = (home, status) => journal(home).split("\n").filter((l) => l.includes(`| ${status} |`)).length;
const events = (home) => { const d = new DatabaseSync(path.join(home, "bus", "bus.sqlite"), { readOnly: true }); const r = d.prepare("select * from events order by seq").all(); d.close(); return r; };
const pub = (a) => ["bus_publish", a];
const add = (title, day = "2027-01-05") => [callsOf(pub({ type: "calendar.requested", title, domain: "CHO", start: day + " 15:00" })), say("")];
const askDel = (id, extra = "") => [callsOf(pub({ type: "calendar.requested", delete_of: id, ceo_words: "remove the dentist" })), say(extra)];
// an entry and the pending question for it; returns the entry's ID
const asked = async ({ extra = "", session = "s1" } = {}) => {
  const home = mkHome(); await send(home, "dentist on Jan 5 at 3pm", add("Dentist"), { session });
  const id = events(home)[0].id; const q = await send(home, "Can you remove the dentist from the calendar?", askDel(id, extra), { session });
  return { home, id, q };
};
const QUESTION = (id) => `Delete Dentist, 2027-01-05 15:00? Reply yes, or approve ${id}`;

// 1
const OWN = "What: Remove the dentist\nUsed for: Your calendar\nWhy now: You asked\nRisk if approved: gone\nRisk if not: stays\nRecommendation: Approve\nReply: approve bus-20270101000000-0009, explain more, or keep";
test("F1 the model writes its own approval text and stores nothing: the text is dropped and the program stores the request", async () => {
  const home = mkHome(); await send(home, "dentist on Jan 5 at 3pm", add("Dentist")); const id = events(home)[0].id;
  const r = await send(home, "Can you remove the dentist from the calendar?", [say(OWN)]);
  assert.equal(r.reply, QUESTION(id)); assert.equal(count(home, "delete-pending-approval"), 1); assert.equal(count(home, "deleted"), 0);
});
test("F1b own approval text and the entry cannot be told: it says nothing was requested", async () => {
  const home = mkHome(); const r = await send(home, "get rid of that thing", [say("Do you want me to delete it? Reply yes to confirm.")]);
  assert.match(r.reply, /^Nothing was requested/); assert.doesNotMatch(r.reply, /Reply yes/);
});
// 2
test("F2 the status in the store and the daily log is the outcome", async () => {
  const { home, id } = await asked();
  assert.deepEqual(events(home).map((e) => e.status), ["written", "delete-pending-approval"]);
  await send(home, "approve " + id);
  assert.equal(events(home).at(-1).status, "deleted");
  const log = fs.readdirSync(path.join(home, "bus", "log")).map((f) => fs.readFileSync(path.join(home, "bus", "log", f), "utf8")).join("");
  assert.doesNotMatch(log.split("\n").filter((l) => l.includes("delete-pending") && l.includes(" event ")).join(""), /calendar\.requested deleted/);
});
// 3
test("F3 approve <ID> of an existing entry deletes it, also when nothing was pending, without the model", async () => {
  const home = mkHome(); await send(home, "dentist on Jan 5 at 3pm", add("Dentist")); const id = events(home)[0].id;
  const r = await send(home, "approve " + id, [500]);
  assert.match(r.reply, /^Deleted from the calendar: .*Dentist/); assert.equal(count(home, "deleted"), 1); assert.equal(r.models.length, 0);
});
test("F3b approve of a wrong ID deletes nothing", async () => {
  const { home } = await asked(); const r = await send(home, "approve bus-20000101000000-0001");
  assert.match(r.reply, /Nothing deleted/); assert.equal(count(home, "deleted"), 0);
});
// 4
test("F4 the delete question is one line", async () => { const { q, id } = await asked({ extra: "I have asked to remove the dentist appointment. Should I delete it?" }); assert.equal(q.reply, QUESTION(id)); });
for (const yes of ["yes", "Yes please", "yes, delete it"]) test(`F4a "${yes}" as the very next message deletes it`, async () => {
  const { home } = await asked(); const r = await send(home, yes, [500]);
  assert.match(r.reply, /^Deleted from the calendar: .*Dentist/, r.reply); assert.equal(count(home, "deleted"), 1); assert.equal(r.models.length, 0);
});
const nothing = async (home, r) => { assert.equal(count(home, "deleted"), 0, r.reply); assert.match(r.reply, /Nothing deleted/, r.reply); assert.match(r.reply, /Delete Dentist/); };
test("F4b not the very next message: nothing is deleted and he is asked", async () => {
  const { home } = await asked(); await send(home, "traffic was bad"); await nothing(home, await send(home, "yes"));
});
test("F4c another conversation: nothing is deleted and he is asked; a yes to THAT question deletes", async () => {
  const { home } = await asked(); await nothing(home, await send(home, "yes", [say("OK")], { session: "s1:thread" }));
  await send(home, "yes", [say("OK")], { session: "s1:thread" }); assert.equal(count(home, "deleted"), 1);
});
test("F4d two deletes waiting: nothing is deleted and he is asked", async () => {
  const { home } = await asked(); await send(home, "gym on Jan 7 at 3pm", add("Gym", "2027-01-07"));
  const gym = events(home).at(-1).id; const q = await send(home, "Can you remove the gym?", askDel(gym));
  assert.doesNotMatch(q.reply, /Reply yes/, q.reply);
  const r = await send(home, "yes"); await nothing(home, r); assert.match(r.reply, /Delete Gym/);
});
test("F4e the answer asked him something else too: nothing is deleted and he is asked", async () => {
  const { home, q } = await asked({ extra: "Which season of Arrow did you watch?" }); assert.doesNotMatch(q.reply, /Reply yes/, q.reply);
  await nothing(home, await send(home, "yes"));
});
test("F4f 'yes but not now' is not a plain yes", async () => { const { home } = await asked(); await send(home, "yes but not now"); assert.equal(count(home, "deleted"), 0); });
test("F4g a yes with no delete waiting goes to the model", async () => { const r = await send(mkHome(), "yes", [say("Yes to what?")]); assert.equal(r.reply, "Yes to what?"); });
// 6
const plants = (req) => pub({ type: "topic.created", owner: "clo", name: "plants", fields: [{ name: "date", type: "date", required: req }, { name: "plant", type: "text", required: req }, { name: "what I did", type: "text", required: req }, { name: "how it looks", type: "text" }] });
test("F6 a new topic needs required fields, says which, never requires the date, and code fills the date", async () => {
  const home = mkHome(); const r = await send(home, "Track my plants: date, plant, what I did, how it looks", [callsOf(plants(false)), callsOf(plants(true)), say("")]);
  assert.equal(r.reply, "Saved: new topic plants with date, plant, what I did, how it looks (required: plant, what I did)");
  await send(home, "Watered the monstera", [callsOf(pub({ type: "record.logged", owner: "clo", item: "monstera", topic: "plants", values: { date: "2020-01-01", plant: "monstera", "what I did": "watered" } })), say("")]);
  const line = fs.readFileSync(path.join(home, "workspaces", "clo", "state", "plants.md"), "utf8").trim().split("\n").at(-1);
  assert.match(line, new RegExp("^" + new Date(Date.now() - 4 * 3600000).toISOString().slice(0, 10) + " \\| monstera \\| watered"));
});
// 7
const buy = (item, amount) => [callsOf(pub({ type: "purchase.recorded", item, status: "paid", amount, currency: "DOP", owner: "cho" })), say("")];
test("F7 'change 900 to 950': one purchase with that amount is corrected by code and shown", async () => {
  const home = mkHome(); await send(home, "900 for creatine", buy("creatine", 900));
  const r = await send(home, "change 900 to 950", [500]);
  assert.equal(r.reply, "Saved: creatine, 950 DOP, corrected (health and budget)"); assert.equal(r.models.length, 0);
});
test("F7b two purchases with that amount: it asks which", async () => {
  const home = mkHome(); await send(home, "900 for creatine", buy("creatine", 900)); await send(home, "900 for a scale", buy("scale", 900));
  const r = await send(home, "change 900 to 950", [500]); assert.match(r.reply, /^Which one.*creatine.*scale.*\?/); assert.equal(events(home).length, 2);
});
// 8
test("F8a a note that only repeats the values is not stored; a note that adds something is", async () => {
  const home = mkHome(); const tv = (note, ep) => callsOf(pub({ type: "record.logged", owner: "clo", item: "Arrow", topic: "tv shows", values: { show: "Arrow", season: "1", episode: ep, status: "watching", notes: note } }));
  fs.copyFileSync(new URL("../topics/clo/tv-shows.yaml", import.meta.url), path.join(home, "workspaces", "clo", "state", "tv-shows.topic.yaml"));
  fs.writeFileSync(path.join(home, "workspaces", "clo", "state", "topics.md"), "# topics\ntv shows | tv-shows.md | date, show, season, episode, status, notes, run ID, event ID\n");
  const a = await send(home, "Arrow s1e2", [tv("Season 1, episode 2", "2"), say("")]);
  assert.equal(a.reply, "Saved: tv shows: show Arrow, season 1, episode 2, status watching".replace("show Arrow", "Arrow").replace("status watching", "watching"));
  const b = await send(home, "Arrow s1e3, loved the ending", [tv("loved the ending", "3"), say("")]);
  assert.match(b.reply, /loved the ending/);
});
test("F8b no sentence that repeats the Saved line, never 'the CEO', health not health-plan", async () => {
  const home = mkHome(); const r = await send(home, "Slept 7 hours", [callsOf(pub({ type: "record.logged", owner: "cho", item: "sleep", note: "Slept 7 hours" })), say("I recorded your sleep. The CEO must be rested. Sleep well tonight.")]);
  assert.equal(r.reply, "Sleep well tonight.\nSaved: health: sleep, Slept 7 hours");
  const d = await send(mkHome(), "dentist on Jan 5 at 3pm", [callsOf(pub({ type: "calendar.requested", title: "Dentist", start: "2027-01-05 15:00" })), say("Your dentist appointment is scheduled for Tuesday, January 5.")]);
  assert.equal(d.reply, "Saved: calendar: Dentist, 2027-01-05 15:00 to 16:00");
});
// 9
test("F9 event IDs use the AST date and time", async () => {
  const home = mkHome(); await send(home, "900 for creatine", buy("creatine", 900)); const e = events(home)[0];
  assert.equal(e.id.slice(4, 18), new Date(e.ts - 4 * 3600000).toISOString().replace(/[-:T]/g, "").slice(0, 14));
});
// the sentences the real model wrote in the check: they only restate the Saved line
test("F8c a restated calendar entry or new topic is dropped; a warning about a clash stays", async () => {
  for (const s of ["OK. The dentist appointment is set for 3:00–4:00 p.m. tomorrow.", "It’s set for tomorrow, 3:00–4:00 PM."]) {
    const r = await send(mkHome(), "dentist on Jan 5 at 3pm", [callsOf(pub({ type: "calendar.requested", title: "Dentist", start: "2027-01-05 15:00" })), say(s)]);
    assert.equal(r.reply, "Saved: calendar: Dentist, 2027-01-05 15:00 to 16:00", s);
  }
  for (const s of ["I set up plant tracking. The required fields are **plant** and **what I did**; date and how it looks are optional.", "Made the plants tracker. Plant and what you did are required.", "Plants are set up with date, plant, what I did, and how it looks.", "Made."]) {
    const r = await send(mkHome(), "Track my plants: date, plant, what I did, how it looks", [callsOf(plants(true)), say(s)]);
    assert.match(r.reply, /^Saved: new topic plants .*\(required: plant, what I did\)$/, s);
  }
  const w = await send(mkHome(), "dentist on Jan 5 at 3pm", [callsOf(pub({ type: "calendar.requested", title: "Dentist", start: "2027-01-05 15:00" })), say("Heads up: this overlaps your 3:30 PM call.")]);
  assert.match(w.reply, /^Heads up/);
});
test("F5b nothing of the model stands above the delete question about confirming or the program", async () => {
  const { q, id } = await asked({ extra: "The program asks you to confirm." }); assert.equal(q.reply, QUESTION(id));
});
