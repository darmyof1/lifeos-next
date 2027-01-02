import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fakeModel, say, callsOf, AGENT } from "./helpers.mjs";
import { openStore } from "../../bus/src/store.js";
import { createBus } from "../../bus/src/bus.js";
import { records } from "../../practice/secret.mjs";
import { emptyHome } from "../../practice/secret.mjs";
import { dayMisfit } from "../../bus/src/when.js";

// Handover 78: the five faults of the second secret test and the smaller ones. Invented data; the model is a script; the clock is Friday 2027-01-08 12:00 unless a test says another.
const NOON = "2027-01-08T16:00:00Z"; let n = 0;
async function send(home, text, script, { channel = "life", now = NOON } = {}) {
  const m = await fakeModel(script, { left: true }), r = await new Promise((ok) => { const p = spawn(process.execPath, ["--no-warnings", AGENT, "--home", home, "--channel", channel, "--message-id", "w" + ++n], { env: { ...process.env, OPENAI_API_KEY: "k", OPENAI_BASE_URL: m.url, C_BACKOFF_MS: "0,0,0", C_NOW: now } }); let o = ""; p.stdout.on("data", (d) => (o += d)); p.on("close", () => ok(JSON.parse(o.trim().split("\n").pop()))); p.stdin.end(text); }); m.close(); return { ...r, models: m.calls };
}
const one = (x, words = "OK") => [callsOf(["bus_publish", { asks: "none", ...x }]), say(words)], open = (home, f, now = NOON) => { const s = openStore(path.join(home, "bus/bus.sqlite"), { logDir: path.join(home, "bus/log") }); try { return f(s, createBus({ store: s, root: path.join(home, "workspaces"), now: () => Date.parse(now), wake: async () => ({ ok: false }) })); } finally { s.close(); } };
const lastId = (home, type = null) => open(home, (s) => s.db.prepare(`select id from events where state = 'done' ${type ? "and type = '" + type + "'" : ""} order by seq desc limit 1`).get().id);
const buy = (item, amount, o = {}) => ({ type: "purchase.recorded", item, status: "paid", amount, owner: "clo", day: "today", ...o }), rec = (owner, topic, item, values, o = {}) => ({ type: "record.logged", owner, topic, item, values, day: "today", ...o }), sleep = (note, o = {}) => ({ type: "record.logged", owner: "cho", item: "sleep", note, day: "today", ...o });
const all = (h) => open(h, (s) => { const gone = s.gone(); return s.db.prepare("select id from events where state = 'done' and type != 'record.takenback' order by seq").all().map((r) => s.get(r.id)).filter((e) => !gone.has(e.id)); }), data = (h) => all(h).map((e) => e.fields.data ?? { item: e.item, note: e.fields.note });
const openList = (h) => open(h, (s, b) => b.openItems().map((x) => x.item)), item = (x) => ({ type: "record.logged", owner: "cos", item: x, day: "none" }), finish = (x) => [callsOf(["bus_finish", x]), say("OK")], Y = { day: "2027-01-07", day_words: "yesterday" };

// ---- A1: a pet is not a weight
test("78 A1 something about a pet: the model says what it is, his words and the day stay, no word is filled in", async () => {
  const pet = { whose: "Max", pet: true }, H = { type: "record.logged", owner: "cho" };
  for (const [text, x, what, details] of [
    ["my dog Max threw up twice yesterday", { ...H, item: "threw up", note: "threw up twice", ...pet, ...Y }, "threw up", "threw up twice"],
    ["my dog Max has a cough since yesterday", { ...H, item: "Max cough", note: "has a cough", ...pet, ...Y }, "cough", "has a cough"],
    ["gave my dog Max his pill yesterday", { ...H, owner: "clo", item: "Max's pill", note: "gave his pill", ...pet, ...Y }, "pill", "gave his pill"],
    ["my dog Max weighed 20 kg yesterday", { ...H, topic: "body measurements", item: "weight", values: { weight: "20 kg" }, ...pet, ...Y }, "weight", "20 kg"]]) {
    const h = emptyHome(), r = await send(h, text, one(x)), e = all(h); assert.equal(e.length, 1, text + ": " + r.reply); assert.deepEqual([e[0].fields.topic, e[0].fields.owner], ["pet care", "clo"]); assert.deepEqual(e[0].fields.data, { what, dog: "Max", details }, text); assert.equal(e[0].fields.day, "2027-01-07"); assert.equal(e[0].fields.day_words, "yesterday"); assert.match(r.reply, /on Thu 7 January/); if (what !== "weight") assert.doesNotMatch(r.reply, /weight/);
  }
});
test("78 A1 when the model does not say what it is, nothing is saved under a made-up name; the second try is", async () => {
  const h = emptyHome(), r = await send(h, "my cat Luna is a bit off since yesterday", [callsOf(["bus_publish", { asks: "none", type: "record.logged", owner: "cho", item: "Luna", note: "a bit off", whose: "Luna", pet: true, ...Y }]), callsOf(["bus_publish", { asks: "none", ...rec("clo", "pet care", "Luna", { what: "a bit off", dog: "Luna" }, Y) }]), say("OK")]);
  assert.deepEqual(data(h), [{ what: "a bit off", dog: "Luna" }]); assert.doesNotMatch(r.reply, /weight|Not saved/); assert.match(JSON.stringify(r.models[1].input.at(-1)), /what it is/);
});
test("78 A1 a person: the words, the day and the order of a correction stay", async () => {
  const h = emptyHome(); await send(h, "my wife had a fever yesterday", one({ type: "record.logged", owner: "cho", item: "fever", note: "had a fever", whose: "wife", ...Y })); let e = all(h); assert.deepEqual([e[0].item, e[0].fields.note, e[0].fields.day, e[0].fields.owner], ["wife, fever", "had a fever", "2027-01-07", "clo"]);
  await send(h, "her fever was 39 at night", one({ type: "record.logged", owner: "cho", item: "fever", note: "had a fever, 39 at night", whose: "wife", replaces: e[0].id })); e = all(h); assert.equal(e.length, 1); assert.deepEqual([e[0].item, e[0].fields.note, e[0].fields.day], ["wife, fever", "had a fever, 39 at night", "2027-01-07"]);
});

// ---- A2: only the unit is corrected
test("78 A2 only the unit is corrected: the number stays, the unit changes, one record, at once", async () => {
  for (const v of ["80 lb", "80", 80, "176.37 lb"]) { const h = emptyHome(); await send(h, "did 80 kg bench press", one(rec("cho", "workout tracker", "bench press", { exercise: "bench press", weight: "80 kg" }))); const r = await send(h, "wait no i meant lbs", one(rec("cho", "workout tracker", "bench press", { exercise: "bench press", weight: v }, { replaces: lastId(h, "record.logged") })));
    const e = all(h); assert.equal(e.length, 1); assert.deepEqual([e[0].fields.data.weight, e[0].fields.units.weight], [80, "lb"], String(v)); assert.match(r.reply, /Changed: bench press, weight 80 kg to bench press, weight 80 lb/); assert.doesNotMatch(r.reply, /Reply yes/); }
  const h = emptyHome(); await send(h, "the suitcase weighs 20 kg", one({ type: "record.logged", owner: "clo", item: "suitcase", note: "weighs 20 kg" })); await send(h, "no, pounds", one({ type: "record.logged", owner: "clo", item: "suitcase", note: "weighs 20 lb", replaces: lastId(h, "record.logged") })); assert.equal(all(h)[0].fields.note, "weighs 20 lb"); const q = await send(h, "pounds, the suitcase", one({ type: "record.logged", owner: "clo", item: "red suitcase", note: "weighs 22 lb", replaces: lastId(h, "record.logged") })); assert.match(q.reply, /^Changed: suitcase, weighs 20 lb to red suitcase, weighs 22 lb$/m);   // the line shows all that is new
});
test("78 A2 yards too: 'sorry yards' changes the unit of a swim, not its note", async () => {
  const h = emptyHome(); await send(h, "swam 900 m", one(rec("cho", "workout tracker", "swimming", { exercise: "swimming", distance: "900 m" }))); const r = await send(h, "sorry yards", one(rec("cho", "workout tracker", "swimming", { exercise: "swimming", distance: "900 yards" }, { replaces: lastId(h, "record.logged") }))); assert.match(r.reply, /^Changed: swimming, distance 900 m to swimming, distance 900 yd$/m); const e = all(h); assert.equal(e.length, 1); assert.deepEqual([e[0].fields.data.distance, e[0].fields.units.distance], [900, "yd"]);
});
test("78 A2 a change that changes nothing says so, and never 'Changed'", async () => {
  const h = emptyHome(); await send(h, "throat hurts a bit", one({ type: "record.logged", owner: "cho", item: "throat pain", note: "hurts a bit" })); const id = lastId(h, "record.logged"), r = await send(h, "typo throat", one({ type: "record.logged", owner: "cho", item: "throat pain", note: "hurts a bit", replaces: id })); assert.doesNotMatch(r.reply, /Changed/); assert.match(r.reply, /^Nothing was changed: health: throat pain, hurts a bit/m); assert.deepEqual(all(h).map((e) => e.id), [id]);
  await send(h, "need to buy milk", one(item("buy milk"))); const r2 = await send(h, "buy milk i said", one({ ...item("buy milk"), replaces: lastId(h, "record.logged") })); assert.doesNotMatch(r2.reply, /Changed/); assert.deepEqual(openList(h), ["buy milk"]);
  const k = emptyHome(); await send(k, "finished The Long Hall", one(rec("clo", "tv shows", "The Long Hall", { show: "The Long Hall", status: "finished" }))); const r3 = await send(k, "the book", one(rec("clo", "reading list", "The Long Hall", { title: "The Long Hall", what: "finished" }, { replaces: lastId(k, "record.logged") }))); assert.match(r3.reply, /^Changed: The Long Hall, finished, from tv shows to reading list/m); assert.equal(all(k).length, 1);
});

// ---- A3: nothing is left out in silence
test("78 A3 a fact that is not saved is told, also beside a question or a friendly word; the words must be his", async () => {
  const h = emptyHome(); let r = await send(h, "walked 4.5 km with Max", [callsOf(["bus_finish", { not_saved: ["walked 4.5 km with Max"] }]), say("Is Max a person or a pet?")]); assert.equal(r.reply, "Is Max a person or a pet?\nNot saved: walked 4.5 km with Max"); assert.equal(all(h).length, 0);
  r = await send(h, "felt great after yoga", [say("Glad yoga left you feeling great."), callsOf(["bus_finish", { not_saved: ["felt great after yoga"] }]), say("Glad yoga left you feeling great.")]); assert.match(r.reply, /^Not saved: felt great after yoga$/m); assert.match(JSON.stringify(r.models[1].input.at(-1)), /not_saved/);   // the program asks the model once
  r = await send(h, "felt great after yoga", [callsOf(["bus_finish", { not_saved: ["a long swim"] }]), say("Nice.")]); assert.doesNotMatch(r.reply, /swim/); assert.match(JSON.stringify(r.models[1].input.at(-1)), /copied from his message/);
});
test("78 A3 what was saved after all is not called lost; a remark and a question get no such line, and the program asks the model only once", async () => {
  const h = emptyHome(); let r = await send(h, "walked 4.5 km with Max", [callsOf(["bus_finish", { not_saved: ["walked 4.5 km with Max"] }]), callsOf(["bus_publish", { asks: "none", ...rec("cho", "workout tracker", "walked", { exercise: "walked", distance: "4.5 km", notes: "with Max" }) }]), say("OK")]); assert.match(r.reply, /^Saved: workout tracker/m); assert.doesNotMatch(r.reply, /Not saved/);
  r = await send(h, "what a day", [say("One of those days."), callsOf(["bus_finish", { not_saved: [] }]), say("One of those days.")]); assert.equal(r.reply, "One of those days."); r = await send(h, "what a day", [callsOf(["bus_finish", { not_saved: [] }]), say("One of those days.")]); assert.equal(r.reply, "One of those days."); assert.equal(r.calls, 2);
  r = await send(h, "is it late?", [say("It is noon.")]); assert.equal(r.reply, "It is noon."); assert.equal(r.calls, 2);
});

test("78 A3 he gets the question too, not only 'not saved', and one thing is told once", async () => {
  const h = emptyHome(); let r = await send(h, "tightened the bolts yesterday", [callsOf(["bus_finish", { not_saved: ["tightened the bolts yesterday"] }]), say("OK"), say("On which bike?")]); assert.equal(r.reply, "On which bike?\nNot saved: tightened the bolts yesterday");
  r = await send(h, "bought towels", [callsOf(["bus_publish", { asks: "none", ...buy("towels", undefined, { day: "today" }) }], ["bus_finish", { not_saved: ["bought towels"] }]), say("How much were the towels?")]); assert.equal((r.reply.match(/Not saved/g) ?? []).length, 1, r.reply);
});

test("78 A3 also beside something that was saved: the program asks what is left, once, and saves nothing twice", async () => {
  const swim = callsOf(["bus_publish", { asks: "none", ...rec("cho", "workout tracker", "swim", { exercise: "swim", distance: "800 m" }) }]); let h = emptyHome(), r = await send(h, "swam 800 m and my shoulder is fine", [swim, say("OK"), callsOf(["bus_finish", { not_saved: ["my shoulder is fine"] }]), say("OK")]); assert.match(r.reply, /^Saved: workout tracker: swim, distance 800 m\nNot saved: my shoulder is fine$/m);
  h = emptyHome(); r = await send(h, "swam 800 m", [swim, say("OK"), swim, say("OK")]); assert.equal(r.reply, "Saved: workout tracker: swim, distance 800 m"); assert.equal(all(h).length, 1);
});
test("78 A3 a question alone is not enough: he also reads that it is not saved yet", async () => {
  let h = emptyHome(), r = await send(h, "vet on thursday", [callsOf(["bus_finish", { not_saved: [] }]), say("What time?"), callsOf(["bus_finish", { not_saved: ["vet on thursday"] }]), say("What time?")]); assert.equal(r.reply, "What time?\nNot saved: vet on thursday");
  r = await send(h, "ep 1 of Tin Moon and soap 90", [callsOf(["bus_publish", { asks: "none", ...buy("soap", 90) }], ["bus_publish", { asks: "none", ...rec("clo", "tv shows", "Tin Moon", { show: "Tin Moon", episode: 1 }) }]), say("Which season of Tin Moon?")]); assert.match(r.reply, /^Saved: soap[^]*\nNot saved yet: .*(Tin Moon|ep 1)/); assert.match(r.reply, /season[^]*\?$/);
  h = emptyHome(); r = await send(h, "budget for garden stuff is 9000", one({ type: "budget.set", item: "garden stuff", amount: 9000, currency: "DOP" })); assert.match(r.reply, /^Not saved yet: garden stuff: per week or per month\?$/m);
});
test("78 A3 the extra question of the program leaves the door open to save it after all", async () => {
  const h = emptyHome(), r = await send(h, "task: sweep the roof", [say("OK"), callsOf(["bus_finish", { not_saved: [] }]), say("OK"), callsOf(["bus_publish", { asks: "none", ...item("sweep the roof") }]), say("OK")]); assert.match(r.reply, /^Saved: open: sweep the roof$/m); assert.deepEqual(openList(h), ["sweep the roof"]);
});

// ---- A4: an open item is closed only when his message is about it
test("78 A4 an open item stays open when his message is not about it, and is closed when it is", async () => {
  const h = emptyHome(); await send(h, "need to buy a hdmi cable later", one(item("buy a hdmi cable"))); const id = lastId(h, "record.logged");
  for (const x of [{}, { his_words: "got the cable" }, { his_words: "finished ep 4 of Severance" }]) { const r = await send(h, "also finished ep 4 of Severance", finish({ event_id: id, result: "done", ...x })); assert.doesNotMatch(r.reply, /Done/); assert.deepEqual(openList(h), ["buy a hdmi cable"], JSON.stringify(x)); }
  let r = await send(h, "also finished ep 4 of Severance", one({ ...item("buy a hdmi cable"), status: "done" })); assert.deepEqual(openList(h), ["buy a hdmi cable"]);   // the other way round is shut too
  r = await send(h, "got the cable", finish({ event_id: id, result: "done", his_words: "got the cable" })); assert.match(r.reply, /^Done: buy a hdmi cable$/m); assert.deepEqual(openList(h), []);
});
test("78 A4 'did it': the model is sure and he named nothing: right after the save at once, else he is asked", async () => {
  const h = emptyHome(); await send(h, "need to call the plumber", one(item("call the plumber"))); let r = await send(h, "did it", finish({ event_id: lastId(h, "record.logged"), result: "done", his_words: "did it", sure: true })); assert.match(r.reply, /^Done: call the plumber$/m);
  await send(h, "need to buy stamps", one(item("buy stamps"))); const id = lastId(h, "record.logged"); await send(h, "coffee 200", one(buy("coffee", 200))); r = await send(h, "did it", finish({ event_id: id, result: "done", his_words: "did it", sure: true })); assert.match(r.reply, /^Is "buy stamps" done\? Reply yes$/m); assert.deepEqual(openList(h), ["buy stamps"]); r = await send(h, "yes", [say("x")]); assert.match(r.reply, /^Done: buy stamps$/m); assert.deepEqual(openList(h), []);
});

// ---- A5: last night and a sleep
test("78 A5 'last night' and a sleep is today, 'Sunday night' is Monday; another day is refused and the second try is saved", async () => {
  const T = "2027-01-12", bad = (d, w, o = {}) => dayMisfit(d, w, T, { sleep: true, ...o }) !== null; assert.ok(bad("2027-01-11", "last night")); assert.ok(!bad(T, "last night")); assert.ok(bad("2027-01-10", "Sunday night")); assert.ok(!bad("2027-01-11", "Sunday night")); assert.ok(!bad("2027-01-11", "on Monday")); assert.ok(bad("2027-01-11", "anoche")); assert.ok(!bad("2027-01-11", "last night", { early: true })); assert.ok(dayMisfit(T, "last night", T) !== null);
  const h = emptyHome(), r = await send(h, "slept 8h last night", [callsOf(["bus_publish", { asks: "none", ...sleep("slept 8h", { day: "2027-01-07", day_words: "last night" }) }]), callsOf(["bus_publish", { asks: "none", ...sleep("slept 8h", { day: "today", day_words: "last night" }) }]), say("OK")]); assert.doesNotMatch(r.reply, /Not saved|January/); assert.equal(all(h)[0].fields.day, "2027-01-08");
});

test("78 a plan for the whole day is never put on a day that is over, also when its end is written as today 00:00", async () => {
  const cal = (d, e) => callsOf(["bus_publish", { asks: "none", type: "calendar.requested", title: "Haircut", domain: "CLO", all_day: true, start: d, end: e }]);
  for (const e of ["2027-01-08 00:00", "2027-01-07"]) { const h = emptyHome(), r = await send(h, "haircut on thursday", [cal("2027-01-07", e), cal("2027-01-14", "2027-01-14"), say("OK")]); assert.match(r.reply, /^Saved: calendar: Haircut, 2027-01-14 \(all day\)$/m); assert.doesNotMatch(r.reply, /2027-01-07|Not saved/); }
});
test("78 A3 a question of his is never told as 'not saved'", async () => {
  const h = emptyHome(), r = await send(h, "is 900 a lot for a haircut?", [callsOf(["bus_finish", { not_saved: ["is 900 a lot for a haircut?"] }]), say("It depends on the place.")]); assert.equal(r.reply, "It depends on the place."); const q = await send(h, "walked 3 km, is that a lot?", [callsOf(["bus_finish", { not_saved: ["walked 3 km"] }]), say("It is fine.")]); assert.equal(q.reply, "It is fine.\nNot saved: walked 3 km");
});

// ---- B: the smaller ones
test("78 B1 'sorry 4k' after 'ran' and another message: a detail is added, at once, with its unit", async () => {
  for (const v of ["4", "4 km"]) { const h = emptyHome(); await send(h, "ran", one(rec("cho", "workout tracker", "ran", { exercise: "ran" }))); const id = lastId(h, "record.logged"); await send(h, "slept 6h", one(sleep("slept 6h"))); const r = await send(h, "sorry 4k", one(rec("cho", "workout tracker", "ran", { exercise: "ran", distance: v }, { replaces: id }))); assert.match(r.reply, /^Changed: ran to ran, distance 4 km$/m); assert.doesNotMatch(r.reply, /Reply yes/); assert.equal(all(h).length, 2); }
  const h = emptyHome(); await send(h, "ran 5 miles", one(rec("cho", "workout tracker", "ran", { exercise: "ran", distance: "5 miles" }))); const id = lastId(h, "record.logged"); await send(h, "slept 6h", one(sleep("slept 6h"))); let r = await send(h, "sorry 4", one(rec("cho", "workout tracker", "ran", { exercise: "ran", distance: "4" }, { replaces: id }))); assert.match(r.reply, /to ran, distance 4 mi\? Reply yes/); r = await send(h, "yes", [say("x")]); assert.equal(all(h).find((e) => e.fields.data).fields.units.distance, "mi");   // what stood there is another number: he is asked, and the unit stays his
});
test("78 B3 stretching goes to the workouts, a rest day is a note and no workout", async () => {
  const h = emptyHome(); let r = await send(h, "did 20 min stretching", [callsOf(["bus_publish", { asks: "none", type: "record.logged", owner: "cho", item: "stretching", note: "20 min", day: "today" }]), callsOf(["bus_publish", { asks: "none", ...rec("cho", "workout tracker", "stretching", { exercise: "stretching", duration: 20 }) }]), say("OK")]); assert.match(r.reply, /^Saved: workout tracker: stretching, duration 20 min$/m); assert.doesNotMatch(r.reply, /Not saved/);
  r = await send(h, "no run today, just rest", [callsOf(["bus_publish", { asks: "none", ...rec("cho", "workout tracker", "rest", { exercise: "rest", notes: "no run" }) }]), callsOf(["bus_publish", { asks: "none", type: "record.logged", owner: "cho", item: "rest day", note: "no run, just rest", day: "today" }]), say("OK")]); assert.match(r.reply, /^Saved: health: rest day/m); assert.equal(open(h, (s, b) => b.read("coo", { view: "week" })).training.sessions ?? 1, 1); assert.equal(all(h).filter((e) => e.fields.topic === "workout tracker").length, 1);
});
test("78 B4 income is not kept under investments", async () => {
  const h = emptyHome(), no = "I do not record income yet."; for (const x of [{ type: "record.logged", owner: "cfo", item: "pay", note: "got paid 45000", day: "today" }, { type: "record.logged", owner: "cfo", topic: "investments", item: "pay", note: "got paid 45000", day: "today" }]) { const r = await send(h, "got paid 45000", one(x, no)); assert.equal(r.reply, no); } assert.equal(all(h).length, 0);
  const r = await send(h, "bought 5 shares of Acme for 9000", one(rec("cfo", "investments", "Acme", { what: "Acme", action: "bought", amount: 9000 }))); assert.match(r.reply, /^Saved: investments/m);
});
test("78 B5 'slept' alone: the hours are asked and nothing is saved", async () => {
  for (const [t, note] of [["slept", "slept"], ["I slept last night", "slept last night"]]) { const h = emptyHome(), r = await send(h, t, one(sleep(note), "How many hours did you sleep?")); assert.equal(all(h).length, 0); assert.match(r.reply, /how many hours/i); } const h = emptyHome(); await send(h, "slept badly", one(sleep("slept badly"))); assert.equal(all(h).length, 1);
});
test("78 B6 a correction keeps the details that he did not correct", async () => {
  const h = emptyHome(); await send(h, "headache since last night, took some pills", one({ type: "record.logged", owner: "cho", item: "headache", note: "since last night, took some pills", day: "today" })); const id = lastId(h, "record.logged"), gone = { type: "record.logged", owner: "cho", item: "headache", note: "mostly gone", day: "today", replaces: id };
  const r = await send(h, "headache is mostly gone", [callsOf(["bus_publish", { asks: "none", ...gone }]), callsOf(["bus_publish", { asks: "none", ...gone, note: "since last night, took some pills; mostly gone" }]), say("OK")]); assert.deepEqual(data(h), [{ item: "headache", note: "since last night, took some pills; mostly gone" }]); assert.doesNotMatch(r.reply, /Not saved/); assert.match(JSON.stringify(r.models[1].input.at(-1)), /took some pills/);
  await send(h, "slept badly, woke up twice, strange dreams", one(sleep("slept badly, woke up twice, strange dreams"))); await send(h, "no dreams, mixed that up", one(sleep("slept badly, woke up twice", { replaces: lastId(h, "record.logged"), drops: "strange dreams" }))); assert.equal(data(h).at(-1).note, "slept badly, woke up twice");
  const k = emptyHome(); await send(k, "Severance s2e2, pretty tense", one(rec("clo", "tv shows", "Severance", { show: "Severance", season: 2, episode: 2, notes: "pretty tense" }))); await send(k, "no, episode 1", one(rec("clo", "tv shows", "Severance", { show: "Severance", episode: 1 }, { replaces: lastId(k, "record.logged") }))); const d = data(k); assert.equal(d.length, 1); assert.deepEqual([d[0].season, d[0].episode, d[0].notes], [2, 1, "pretty tense"]);
});
test("78 B7 the shop stays in the note of a purchase, also when the thing is corrected", async () => {
  const h = emptyHome(); await send(h, "groceries 1850 at Super Pola", one(buy("groceries", 1850, { owner: "cho", note: "at Super Pola" }))); await send(h, "no, that was cleaning stuff", one(buy("cleaning stuff", undefined, { owner: undefined, status: "paid", replaces: lastId(h, "purchase.recorded") }))); const e = all(h); assert.equal(e.length, 1); assert.deepEqual([e[0].item, e[0].fields.amount, e[0].fields.note], ["cleaning stuff", 1850, "at Super Pola"]); assert.match(open(h, (s, b) => records(s, b)).join(), /at Super Pola/);
});
test("78 C2 a note that the list has no place for is not dropped in silence", async () => {
  const h = emptyHome(); await send(h, "bathed my dog Milo, he hated it", one({ ...rec("clo", "pet care", "Milo", { what: "bath", dog: "Milo" }), note: "he hated it" })); assert.deepEqual(data(h), [{ what: "bath", dog: "Milo", details: "he hated it" }]);
});
test("78 C2 the reading list: no state is filled in that he did not say, and no note is dropped in silence", async () => {
  const B = (v, o = {}) => callsOf(["bus_publish", { asks: "none", ...rec("clo", "reading list", v.title, v, o) }]); let h = emptyHome(), r = await send(h, "got Glass River from Rosa, half through", [B({ title: "Glass River" }, { note: "from Rosa, half through" }), B({ title: "Glass River", what: "reading, half through; from Rosa" }), say("OK")]); assert.deepEqual(data(h), [{ title: "Glass River", what: "reading, half through; from Rosa" }]); assert.doesNotMatch(r.reply, /to read|Not saved/);
  h = emptyHome(); r = await send(h, "add Glass River to my books", [B({ title: "Glass River" }), B({ title: "Glass River", what: "to read" }), say("OK")]); assert.match(JSON.stringify(r.models[1].input.at(-1)), /to read.*only adds it/); assert.match(r.reply, /^Saved: reading list: Glass River, to read$/m);
  h = emptyHome(); await send(h, "swam 400 m with Rosa, water was cold", one(rec("cho", "workout tracker", "swim", { exercise: "swim", distance: "400 m", notes: "with Rosa" }, { note: "water was cold" }))); assert.match(data(h)[0].notes, /with Rosa; water was cold/);
});
