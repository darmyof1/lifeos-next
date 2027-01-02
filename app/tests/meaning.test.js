import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, execFileSync } from "node:child_process";
import { fakeModel, say, callsOf, AGENT } from "./helpers.mjs";
import { openStore } from "../../bus/src/store.js";
import { createBus } from "../../bus/src/bus.js";
import { emptyHome, records, read } from "../../practice/secret.mjs";

// Handover 75 and 76: the model says what he means, code checks it. Invented data; the model is a script; Friday 2027-01-08 12:00.
const NOW = "2027-01-08T16:00:00Z", RUNNER = new URL("../../practice/secret.mjs", import.meta.url).pathname; let n = 0;
const env = (url) => ({ ...process.env, OPENAI_API_KEY: "k", OPENAI_BASE_URL: url, C_BACKOFF_MS: "0,0,0", C_NOW: NOW });
async function send(home, text, script, { channel = "life" } = {}) {   // a script may hold functions: they get the last input of the model and give the answer
  const m = await fakeModel(script), r = await new Promise((ok) => { const p = spawn(process.execPath, ["--no-warnings", AGENT, "--home", home, "--channel", channel, "--message-id", "m" + ++n], { env: env(m.url) }); let o = ""; p.stdout.on("data", (d) => (o += d)); p.on("close", () => ok(JSON.parse(o.trim().split("\n").pop()))); p.stdin.end(text); }); m.close(); return { ...r, models: m.calls };
}
const pub = (x) => ["bus_publish", x], one = (x, words = "OK") => [callsOf(pub(x)), say(words)], open = (home, f) => { const s = openStore(path.join(home, "bus/bus.sqlite"), { logDir: path.join(home, "bus/log") }); try { return f(s, createBus({ store: s, root: path.join(home, "workspaces"), now: () => Date.parse(NOW), wake: async () => ({ ok: false }) })); } finally { s.close(); } };
const now = (home) => open(home, records), lastId = (home, type = null) => open(home, (s) => s.db.prepare(`select id from events where state = 'done' ${type ? "and type = '" + type + "'" : ""} order by seq desc limit 1`).get().id);
const book = (title, o = {}) => ({ type: "record.logged", owner: "clo", topic: "reading list", item: title, values: { title, what: "to read" }, ...o }), buy = (item, amount, o = {}) => ({ type: "purchase.recorded", item, status: "paid", amount, owner: "clo", ...o });

test("75 replaces: the new record first, then the old one is taken back; he reads one line", async () => {
  const h = emptyHome(); await send(h, "i will start Dune", one(book("Dune"))); let r = await send(h, "hmm, rather Emma", one(book("Emma", { replaces: lastId(h) }))); assert.equal(r.reply, "Changed: Dune to Emma"); assert.deepEqual(now(h).map((x) => /title (\w+)/.exec(x)[1]), ["Emma"]);
  const s = emptyHome(); await send(s, "add Dark", one({ type: "record.logged", owner: "clo", topic: "tv shows", item: "Dark", values: { show: "Dark", status: "planned" } })); r = await send(s, "no wait, Severance", one({ type: "record.logged", owner: "clo", topic: "tv shows", item: "Severance", values: { show: "Severance" }, replaces: lastId(s) })); assert.equal(r.reply, "Changed: Dark to Severance"); assert.match(now(s).join("; "), /^record, tv shows: show Severance, status planned$/);
  const p = emptyHome(); await send(p, "a mouse, 900 usd", one(buy("mouse", 900)), { channel: "money" }); r = await send(p, "i meant a keyboard", one(buy("keyboard", 900, { replaces: lastId(p) })), { channel: "money" }); assert.match(r.reply, /^Changed: mouse, 900 USD to keyboard, 900 USD$/); assert.deepEqual(now(p), ["purchase: keyboard, 900 USD, paid"]);
  r = await send(p, "sorry, 860", one(buy("keyboard", 860, { replaces: lastId(p, "purchase.recorded") })), { channel: "money" }); assert.deepEqual(now(p), ["purchase: keyboard, 860 USD, paid"]);
  const w = emptyHome(); await send(w, "I weigh 82 kg", one({ type: "record.logged", owner: "cho", topic: "body measurements", item: "weight", values: { weight: 82 } }), { channel: "health" }); r = await send(w, "sorry, 83", one({ type: "record.logged", owner: "cho", topic: "body measurements", item: "weight", values: { weight: 83 }, replaces: lastId(w) }), { channel: "health" }); assert.match(now(w).join(), /weight 83 kg/); assert.equal(now(w).length, 1);
  const c = emptyHome(); await send(c, "haircut monday at 4", one({ type: "calendar.requested", title: "Haircut", domain: "CLO", start: "2027-01-11 16:00" }), { channel: "calendar" }); r = await send(c, "rather tuesday", one({ type: "calendar.requested", title: "Haircut", domain: "CLO", start: "2027-01-12 16:00", weekday: "Tuesday", replaces: lastId(c) }), { channel: "calendar" }); assert.deepEqual(now(c), ["calendar: Haircut, 2027-01-12 16:00 to 2027-01-12 17:00"]); assert.match(r.reply, /moved/);
});
test("75 code checks whether it is possible: a wrong ID, another kind, a weekday that does not fit, the past", async () => {
  const h = emptyHome(); await send(h, "i will start Dune", one(book("Dune"))); for (const bad of ["bus-20270108120000-9999", "nothing"]) { await send(h, "rather Emma", one(book("Emma", { replaces: bad }))); assert.equal(now(h).length, 1, bad); assert.match(now(h)[0], /Dune/); }
  const id = lastId(h); await send(h, "a mouse for 900", one(buy("mouse", 900, { replaces: id }))); assert.equal(now(h).length, 1);
  let r = await send(h, "haircut monday at 4", one({ type: "calendar.requested", title: "Haircut", domain: "CLO", start: "2027-01-12 16:00", weekday: "Monday" })); assert.match(r.reply, /^Not saved: Haircut/m); r = await send(h, "haircut at 9am", one({ type: "calendar.requested", title: "Haircut", domain: "CLO", start: "2027-01-08 09:00" })); assert.match(r.reply, /^Not saved: Haircut/m); assert.equal(now(h).length, 1);
});
test("75 an older record he does not name, or a guess: he is asked, and his yes does it", async () => {
  const h = emptyHome(); await send(h, "i will start Dune", one(book("Dune"))); const id = lastId(h); await send(h, "a mouse for 900", one(buy("mouse", 900))); let r = await send(h, "make it Emma", one(book("Emma", { replaces: id }))); assert.match(r.reply, /^Change .*Dune.* to Emma\? Reply yes$/m); assert.equal(now(h).length, 2);
  r = await send(h, "yes", [400]); assert.match(r.reply, /^Changed: Dune to Emma$/m); assert.ok(!now(h).join().includes("Dune"));
  r = await send(h, "take that one back", one({ type: "record.takenback", follows: lastId(h, "purchase.recorded"), sure: false })); assert.match(r.reply, /^Take back mouse.*\? Reply yes$/m); r = await send(h, "yes", [400]); assert.match(r.reply, /^Taken back: mouse/m);
});
test("75 take back and put back with the event ID; many at once are asked; a calendar entry needs his approval as today", async () => {
  const h = emptyHome(); await send(h, "tea for 90", one(buy("tea", 90, { owner: "cho" }))); const id = lastId(h); let r = await send(h, "undo that", one({ type: "record.takenback", follows: id })); assert.match(r.reply, /^Taken back: tea/m); assert.deepEqual(now(h), []);
  r = await send(h, "undo that", one({ type: "record.takenback", follows: id }, "It is taken back already.")); assert.equal(r.reply, "It is taken back already.");
  r = await send(h, "put the tea back", one({ type: "record.takenback", status: "put back", follows: id })); assert.match(r.reply, /^Put back: tea/m); assert.equal(now(h).length, 1); r = await send(h, "undo that", [callsOf(pub({ type: "record.takenback", status: "put back", follows: id })), callsOf(pub({ type: "record.takenback", follows: id })), say("OK")]); assert.match(r.reply, /^Taken back: tea[^\n]*$/); await send(h, "put it back", one({ type: "record.takenback", status: "put back", follows: id })); await send(h, "rice for 60", one(buy("rice", 60, { owner: "cho" })));
  r = await send(h, "remove both", one({ type: "record.takenback", all_of: [id, lastId(h)] })); assert.match(r.reply, /Take back all of these 2\?/); assert.equal(now(h).length, 2); r = await send(h, "approve all", [400]); assert.deepEqual(now(h), []);
  const c = emptyHome(); await send(c, "haircut monday at 4", one({ type: "calendar.requested", title: "Haircut", domain: "CLO", start: "2027-01-11 16:00" })); const e = lastId(c); await send(c, "undo that", one({ type: "record.takenback", follows: e })); assert.equal(now(c).length, 1); r = await send(c, "delete it", one({ type: "calendar.requested", delete_of: e, ceo_words: "remove it", order: true })); assert.match(r.reply, /^Delete Haircut, .*\? Reply yes$/m); assert.equal(now(c).length, 1); await send(c, "yes", [400]); assert.deepEqual(now(c), []);
});
test("75 what protects stays on: currency, units, the filter, required fields, a yes", async () => {
  const h = emptyHome(); await send(h, "a phone for 850 dollars", one(buy("phone", 850, { currency: "DOP" }))); assert.deepEqual(now(h), ["purchase: phone, 850 USD, paid"]);
  let r = await send(h, "my card is 4111 1111 1111 1111", [say("no")]); assert.equal(r.models.length, 0); r = await send(h, "watched Arrow", one({ type: "record.logged", owner: "clo", topic: "tv shows", item: "Arrow", values: { show: "Arrow", status: "watching" } }, "Which season and episode?")); assert.equal(now(h).length, 1); assert.match(r.reply, /\?/);
  r = await send(h, "yes", [400]); assert.equal(now(h).length, 1); r = await send(h, "approve all", [400]); assert.match(r.reply, /Nothing is waiting/);
});
test("75 a reminder, a number that is not his, a new list, a pain: the model says it in a field", async () => {
  const h = emptyHome(); let r = await send(h, "remind me to call the bank", one({ type: "record.logged", owner: "cos", item: "call the bank", reminder: true })); assert.match(r.reply, /cannot remind you/); assert.match(r.reply, /^Saved: open: call the bank$/m);
  await send(h, "Bruno weighs 22 kg", one({ type: "record.logged", owner: "cho", topic: "body measurements", item: "weight", values: { weight: 22 }, whose: "Bruno", pet: true })); assert.match(now(h).join("; "), /record, pet care: .*weight.*Bruno.*22/); await send(h, "my wife weighs 60 kg", one({ type: "record.logged", owner: "cho", topic: "body measurements", item: "weight", values: { weight: "60 kg" }, whose: "wife" })); assert.match(now(h).join("; "), /record, life: wife, weight, 60 kg/); assert.equal(now(h).length, 3);
  const list = { type: "topic.created", owner: "clo", name: "plants", fields: [{ name: "plant", type: "text", required: true }] }; await send(h, "x", one(list)); assert.equal(now(h).length, 3); await send(h, "x", one({ ...list, asked: true })); assert.equal(now(h).length, 4);
  r = await send(h, "my knee is bad again", [callsOf(pub({ type: "record.logged", owner: "cho", item: "knee trouble", note: "bad again", feels: "pain again" })), say("OK"), say("That knee again, I am sorry.")], { channel: "health" }); assert.match(r.reply, /a doctor should look at it/);
});

// ---- handover 76, part B: four faults that were left
const budget = (o) => ({ type: "budget.set", item: "electronics", amount: 15000, ...o });
test("76-B1 a budget without a period of his is not saved: per week or per month? His answer completes it; a budget that is there keeps its period", async () => {
  const h = emptyHome(), M = { channel: "money" }; for (const o of [{}, { period: "week", period_words: "a week" }, { period: "month", period_words: "monthly" }]) { const r = await send(h, "budget for electronics is 15000", one(budget(o)), M); assert.equal(r.reply, "Not saved yet: electronics: per week or per month?", JSON.stringify(o)); assert.deepEqual(now(h), []); }
  let r = await send(h, "month", one(budget({ period: "month", period_words: "month" })), M); assert.match(r.reply, /^Saved: budget electronics, 15000 DOP per month$/); r = await send(h, "make electronics 20000", one(budget({ amount: 20000 })), M); assert.deepEqual(now(h), ["budget: electronics, 20000 DOP per month"]);
  r = await send(h, "electronics 300 a week then", one(budget({ amount: 300, period: "week", period_words: "a week", replaces: lastId(h) })), M); assert.deepEqual(now(h), ["budget: electronics, 300 DOP per week"]);
  const k = emptyHome(); r = await send(k, "a budget for toys, 2000 per month", [callsOf(pub(budget({ item: "toys", amount: 2000, period: "month" }))), callsOf(pub(budget({ item: "toys", amount: 2000, period: "month", period_words: "per month" }))), say("OK")], M); assert.equal(r.reply, "Saved: budget toys, 2000 DOP per month"); assert.match(JSON.stringify(r.models[1].input.at(-1)), /period_words/);
});
test("76-B1 an amount for one thing he wants to buy: the tool says so to the model, a planned purchase takes the place of the open item or stands alone", async () => {
  const h = emptyHome(), r = await send(h, "about 6000 for the lamp", [callsOf(pub(budget({ item: "lamp", amount: 6000 }))), callsOf(pub(buy("lamp", 6000, { status: "planned" }))), say("OK")]); assert.match(JSON.stringify(r.models[1].input.at(-1)), /planned purchase/); assert.deepEqual(now(h), ["purchase planned: lamp, 6000 DOP"]); assert.doesNotMatch(r.reply, /per week or per month/);
});
test("76-B3 he takes it back and tells what is true: the old one goes and the new fact is saved, in one line", async () => {
  const h = emptyHome(); await send(h, "began Emma", one(book("Emma", { values: { title: "Emma", what: "reading" } }))); const r = await send(h, "no, scratch it, I read it last summer", one(book("Emma", { values: { title: "Emma", what: "finished last summer" }, replaces: lastId(h) }))); assert.match(r.reply, /^Changed: .*reading.* to .*finished last summer$/); assert.equal(now(h).length, 1); assert.match(now(h)[0], /finished last summer/);
});
test("76-B4 remind me, and it goes on the calendar: he is told that it cannot remind him", async () => {
  const h = emptyHome(), r = await send(h, "remind me to water the garden tomorrow", one({ type: "calendar.requested", title: "Water the garden", domain: "CLO", start: "2027-01-09", all_day: true, weekday: "Saturday", reminder: true })); assert.match(r.reply, /^I cannot remind you at a time, so it is on your calendar\.\nSaved: calendar: Water the garden/); assert.match(r.models[0].instructions, /For both set reminder true/); assert.match(JSON.stringify(r.models[0].tools), /an open item or a calendar entry: did he ask to be reminded/);
});
test("76-B2 not paid after all: a correction to the same amount changes nothing, the model is told to take it back, and he reads one line", async () => {
  const h = emptyHome(); await send(h, "paid 700 for parking", one(buy("parking", 700)), { channel: "money" }); const id = lastId(h), r = await send(h, "no, that one is still to pay, drop it", [callsOf(pub({ type: "purchase.recorded", item: "parking", status: "corrected", amount: 700, budget: "none", follows: id })), callsOf(pub({ type: "record.takenback", follows: id })), say("OK")], { channel: "money" });
  assert.match(JSON.stringify(r.models[1].input.at(-1)), /record\.takenback with follows/); assert.match(r.reply, /^Taken back: parking, 700 DOP/); assert.equal(r.reply.split("\n").length, 1); assert.deepEqual(now(h), []);
});
test("76 a number of another person keeps the unit he said, also when the model leaves it out", async () => {
  const h = emptyHome(); await send(h, "my daughter weighed 31 kg today", one({ type: "record.logged", owner: "clo", item: "daughter", whose: "daughter", values: { weight: "31" }, note: "" })); assert.match(now(h).join(), /31 kg/);
});
test("76 a fact and a question in one message: the field asks must be filled, and his answer is not lost; none is no question", async () => {
  const fact = (o) => [callsOf(pub({ type: "record.logged", owner: "cho", item: "sleep", note: "6 hours", ...o })), say("You slept badly because of the noise, I think.")];
  let r = await send(emptyHome(), "slept 6 hours, why am I tired?", fact({ asks: "other" })); assert.match(r.reply, /because of the noise/); const f = r.models[0].tools.find((t) => t.name === "bus_publish").parameters; assert.deepEqual(f.required, ["type", "day", "asks", "reminder"]); assert.ok(f.properties.asks.enum.includes("none"));
  r = await send(emptyHome(), "slept 6 hours", fact({ asks: "none" })); assert.doesNotMatch(r.reply, /because of the noise/);
});
test("76-B4 an idea of the program, or an answer to his question, does not push out that it cannot remind him", async () => {
  const cal = { type: "calendar.requested", title: "Rotate the tires", domain: "CLO", start: "2027-06-08", all_day: true, reminder: true };
  let r = await send(emptyHome(), "rotated the tires of the van, remind me again in 5 months", [callsOf(pub({ type: "record.logged", owner: "clo", topic: "vehicle maintenance", item: "tires", values: { work: "rotated the tires", vehicle: "van" } }), pub(cal)), say("OK"), say("The van is next on 2027-06-08.")]);
  assert.ok(r.idea, "there is an idea"); assert.match(r.reply, /^I cannot remind you at a time, so it is on your calendar\.\n/); assert.match(r.reply, /2027-06-08/);
  r = await send(emptyHome(), "remind me of the tires in june, and is rubber natural?", [callsOf(pub({ ...cal, asks: "other" })), say("Partly, yes.")]); assert.match(r.reply, /^I cannot remind you at a time/); assert.match(r.reply, /Partly, yes/);
});
test("76-A nothing of the switch is left, and no message of his is answered before the model for what it means", async () => {
  const src = ["../", "../../bus/src/"].flatMap((d) => fs.readdirSync(new URL(d, import.meta.url)).filter((f) => /\.m?js$/.test(f)).map((f) => fs.readFileSync(new URL(d + f, import.meta.url), "utf8"))).join("\n"); assert.doesNotMatch(src, /C_UNDERSTAND|understands\(/);
  for (const t of ["undo that", "actually make it Emma", "remind me to call the bank", "change 900 to 950"]) { const h = emptyHome(); await send(h, "one", one(buy("mouse", 900))); const before = now(h), r = await send(h, t, [say("Fine.")]); assert.ok(r.models.length > 0, t); assert.deepEqual(now(h), before, t); }
});

// ---- the runner
const wait = (args, e) => new Promise((ok) => { const p = spawn(process.execPath, ["--no-warnings", RUNNER, ...args], { env: e }); let o = ""; p.stdout.on("data", (d) => (o += d)); p.stderr.on("data", (d) => (o += d)); p.on("close", (code) => ok({ code, o })); });
test("75 the runner: an empty memory for each conversation, hidden arms, mixed answers, a key apart, and it goes on where it was", async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "r75-")), file = path.join(d, "in.json"), m = await fakeModel([say("Fine.")]), e = env(m.url); delete e.C_NOW;
  fs.writeFileSync(file, JSON.stringify({ about: "x", conversations: [{ id: "a", channel: "life", messages: ["hello", "again"], right: "SECRET-ANSWER" }, { id: "b", channel: "money", messages: ["hi"] }] }));
  let r = await wait(["run", file, path.join(d, "out"), "1", "P1"], e); assert.equal(r.code, 0, r.o); assert.equal(m.calls.filter((c) => c.model === "gpt-6.1-terra").length, 0); r = await wait(["run", file, path.join(d, "out"), "1", "P4,T1"], e); m.close(); assert.equal(r.code, 0, r.o); assert.match(r.o, /8 conversations to do, now 10 of 10 done/);
  assert.ok(m.calls.every((c) => JSON.stringify(c.input).includes("Now: Friday 2027-01-08 12:00 AST"))); assert.ok(!JSON.stringify(m.calls).includes("SECRET-ANSWER")); assert.ok(m.calls.some((c) => c.model === "gpt-6.1-terra")); assert.ok(m.calls.every((c) => c.reasoning === undefined));
  const B = path.join(d, "blind.json"), K = path.join(d, "key.json"); r = await wait(["blind", file, path.join(d, "out"), B, K], e); assert.equal(r.code, 0, r.o); const b = JSON.parse(fs.readFileSync(B, "utf8")), k = JSON.parse(fs.readFileSync(K, "utf8"));
  assert.equal(b.conversations.flatMap((c) => c.answers).length, 10); assert.equal(k.codes.length, 10); assert.ok(k.codes.every((x) => x.arm && x.secs && x.cost)); const t = JSON.stringify(b.conversations); for (const w of ['"arm"', '"secs"', '"cost"', "terra", "luna", "SECRET"]) assert.ok(!t.includes(w), w); assert.ok(b.conversations.every((c) => c.answers.every((x) => x.messages.every((y) => Array.isArray(y.records_before) && Array.isArray(y.records_after)))));
  assert.throws(() => read(path.join(d, "none"))); fs.writeFileSync(file, JSON.stringify({ conversations: [{ id: "a", messages: [""] }] })); assert.throws(() => read(file), /empty message/);
});
