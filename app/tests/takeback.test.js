import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { execFileSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { mkHome, say, callsOf } from "./helpers.mjs";
import { openStore } from "../../bus/src/store.js";
import { createBus } from "../../bus/src/bus.js";
import { rebuilt, dump } from "../../bus/tests/crash/cases.mjs";

// Handover 65. Invented data; the model is a script. No answers given: the program does it alone.
process.env.C_BACKOFF_MS = "0,0,0"; process.env.OPENAI_API_KEY = "test-not-a-key";
const APP = new URL("..", import.meta.url).pathname, ast = (days = 0) => new Date(Date.now() - 4 * 3600000 + days * 86400000).toISOString().slice(0, 10);
let script = [], got = []; const srv = http.createServer((req, res) => { let b = ""; req.on("data", (d) => (b += d)); req.on("end", () => { got.push(JSON.parse(b)); const x = script[Math.min(got.length, script.length) - 1]; res.writeHead(x ? 200 : 500, { "content-type": "application/json" }); res.end(JSON.stringify(x ?? {})); }); });
await new Promise((r) => srv.listen(0, r)); process.env.OPENAI_BASE_URL = `http://127.0.0.1:${srv.address().port}`; test.after(() => { srv.close(); srv.closeAllConnections(); });
const { handle } = await import("../agent.mjs"); let n = 0;
const home = () => { const h = mkHome(); for (const o of ["cho", "cfo"]) fs.writeFileSync(path.join(h, "workspaces", o, "state", "topics.md"), "# topics\n"); execFileSync(process.execPath, [APP + "seed-topics.mjs", path.join(h, "workspaces")]); return h; };
const pub = (a) => ["bus_publish", a], read = (a) => callsOf(["bus_read", a]);
async function send(h, text, answers = [], o = {}) { script = answers; got = []; const r = await handle({ home: h, channel: o.channel ?? "health", session: o.session ?? null, messageId: o.id ?? "m" + ++n, text, redo: o.redo ?? null }); return { ...r, models: got }; }
const buy = (item, amount, o = {}) => pub({ type: "purchase.recorded", item, status: "paid", amount, owner: "clo", ...o }), rec = (item, note, o = {}) => pub({ type: "record.logged", owner: "cho", item, note, ...o });
const cal = (title, start) => pub({ type: "calendar.requested", title, domain: "CCO", start }), back = (o = {}) => callsOf(pub({ type: "record.takenback", ...o }));
const db = (h, q, ...a) => { const d = new DatabaseSync(path.join(h, "bus/bus.sqlite")); try { return d.prepare(q).all(...a); } finally { d.close(); } }, taken = (h) => db(h, "select * from events where type = 'record.takenback' and state = 'done' order by seq");
async function look(h, view) { const store = openStore(path.join(h, "bus/bus.sqlite"), { logDir: path.join(h, "bus/log") }), bus = createBus({ store, root: path.join(h, "workspaces"), wake: async () => ({ ok: false }) }); try { return typeof view === "function" ? await view(bus, store) : bus.read("coo", view); } finally { store.close(); } }
const file = (h, f) => fs.readFileSync(path.join(h, "workspaces", f), "utf8"), CODE = /\bbus-\d|seed-|\d{8}-\d{4}|\b(?:CCO|CLO|CHO) - /;

test("65-2a 'undo that' right after a Saved line takes back all that message saved, at once; it counts nowhere; the old lines stay", async () => {
  const h = home(); await send(h, "slept 7 hours", [callsOf(rec("sleep", "Slept 7 hours")), say("OK")]); await send(h, "bad night, 3 hours; paid 500 for tea", [callsOf(rec("knee pain", "hurts"), buy("tea", 500)), say("OK")]); const was = file(h, "clo/state/lifestyle.md");
  const r = await send(h, "undo that"); assert.equal(r.calls, 0); assert.equal(r.reply.split("\n").filter((l) => /^Taken back: /.test(l)).length, 2, r.reply); assert.doesNotMatch(r.reply, CODE); assert.equal(taken(h).length, 2);
  assert.ok(file(h, "clo/state/lifestyle.md").startsWith(was)); assert.match(file(h, "clo/state/lifestyle.md"), /tea \| taken back/); assert.match(file(h, "cfo/state/budget.md"), /tea \| taken back/);
  assert.equal((await look(h, { view: "spent" })).totals.DOP ?? 0, 0); assert.equal((await look(h, { view: "search", q: "tea" })).count, 0); assert.equal((await look(h, { view: "search", q: "knee" })).count, 0); assert.equal((await look(h, { view: "numbers", item: "sleep" })).count, 1);
  assert.equal((await look(h, { view: "week" })).money, undefined); assert.equal((await look(h, { view: "taken_back" })).records.length, 2);
  const p = await send(h, "put it back"); assert.equal(p.reply.split("\n").filter((l) => /^Put back: /.test(l)).length, 2, p.reply); assert.equal((await look(h, { view: "spent" })).totals.DOP, 500); assert.equal((await look(h, { view: "search", q: "knee" })).count, 1);
  await look(h, async (bus) => { const c = await bus.compare(); assert.equal(c.same, true); const v = await bus.verify(); assert.equal(v.missing.length + v.doubled.length + v.changed.length, 0); });
});
for (const t of ["that was a mistake", "forget the last one", "take that back", "Undo it, please", "scratch that"]) test(`65-2b '${t}' right after`, async () => { const h = home(); await send(h, "bad night", [callsOf(rec("sleep", "bad night")), say("OK")]); const r = await send(h, t); assert.match(r.reply, /^Taken back: .*bad night/); assert.equal(taken(h).length, 1); });
test("65-2c not right after: he is shown it and asked; his yes does it; a no does not", async () => {
  const h = home(); await send(h, "bad night", [callsOf(rec("sleep", "bad night")), say("OK")]); await send(h, "what a day", [say("Sounds long.")]); const r = await send(h, "undo that"); assert.match(r.reply, /^Take back .*bad night.*\? Reply yes$/); assert.equal(taken(h).length, 0); await send(h, "no"); assert.equal(taken(h).length, 0);
  await send(h, "undo that"); assert.match((await send(h, "yes")).reply, /^Taken back: /); assert.equal(taken(h).length, 1); assert.match((await send(home(), "undo that")).reply, /nothing/i);
});
test("65-2d named and one fits: at once, whatever the model picks; twice does nothing; a guess is asked", async () => {
  const h = home(); await send(h, "bad night", [callsOf(rec("sleep", "bad night")), say("OK")]); await send(h, "tea 500", [callsOf(buy("tea", 500)), say("OK")]); const tea = db(h, "select id from events where item = 'tea'")[0].id;
  const r = await send(h, "remove the bad night entry", [back({ follows: tea }), say("OK")]); assert.match(r.reply, /^Taken back: .*bad night/); assert.equal((await look(h, { view: "spent" })).totals.DOP, 500);
  const two = await send(h, "remove the bad night entry", [back({ item: "bad night" }), say("OK")]); assert.match(two.reply, /already taken back/i); assert.equal(taken(h).length, 1);
  const g = await send(h, "take back the thing I drank", [back({ follows: tea }), say("OK")]); assert.match(g.reply, /^Take back tea, 500 DOP.*\? Reply yes$/); assert.equal(taken(h).length, 1); await send(h, "yes"); assert.equal(taken(h).length, 2);
  const no = await send(h, "I like tea", [back({ follows: tea, status: "put back" }), say("Nice.")]); assert.equal(taken(h).length, 2, no.reply);
});
test("65-2e more than one fits: which one, with the days; his pick does it", async () => {
  const h = home(); await send(h, "tea 500", [callsOf(buy("tea", 500)), say("OK")]); await send(h, "tea 700", [callsOf(buy("tea", 700)), say("OK")]); await send(h, "hm", [say("Yes, two teas.")]);
  const r = await send(h, "remove the tea", [back({ item: "tea" }), say("OK")]); assert.match(r.reply, /^Which one should I take back: tea, 500 DOP .* or tea, 700 DOP/); assert.doesNotMatch(r.reply, CODE); assert.equal(taken(h).length, 0);
  const s = await send(h, "the 700 one"); assert.match(s.reply, /^Taken back: tea, 700 DOP/); assert.equal((await look(h, { view: "spent" })).totals.DOP, 500); assert.match((await send(h, "take back the 500 tea", [back({ item: "tea" }), say("OK")])).reply, /^Taken back: tea, 500/);
});
test("65-2f 'all my weight records': one list and approve all, old lines in the files too, only as the next message", async () => {
  const h = home(); fs.appendFileSync(path.join(h, "workspaces/cho/state/body-measurements.md"), `${ast(-9)} | weight 81.2 kg | | seed-w-1\n`); const w = (x) => callsOf(pub({ type: "record.logged", owner: "cho", topic: "body measurements", item: "weight", values: { weight: x } })); await send(h, "weight 80", [w("80"), say("OK")]); await send(h, "tea 500", [callsOf(buy("tea", 500)), say("OK")]);
  const r = await send(h, "Delete all my old weight records", [back({ item: "weight" }), say("OK")]); assert.equal(r.reply.split("\n").filter((l) => /^- .*weight/.test(l)).length, 2, r.reply); assert.match(r.reply, /"approve all"/); assert.doesNotMatch(r.reply, CODE); assert.equal(taken(h).length, 0);
  const d = await send(h, "approve all"); assert.equal(d.reply.split("\n").filter((l) => /^Taken back/.test(l)).length, 2, d.reply); assert.equal((await look(h, { view: "numbers", item: "weight" })).count, 0); assert.equal((await look(h, { view: "spent" })).totals.DOP, 500); assert.match((await send(h, "approve all")).reply, /Nothing is waiting/);
});
test("65-2g a purchase goes with its correction; a correction alone gives the first amount back; undo after a budget brings the older one", async () => {
  const h = home(); await send(h, "tea 500", [callsOf(buy("tea", 500)), say("OK")]); await send(h, "the tea was 600", [callsOf(buy("tea", 600, { status: "corrected" })), say("OK")]); assert.equal((await look(h, { view: "spent" })).totals.DOP, 600); await send(h, "undo that"); assert.equal((await look(h, { view: "spent" })).totals.DOP, 500);
  await send(h, "the tea was 650", [callsOf(buy("tea", 650, { status: "corrected" })), say("OK")]); await send(h, "remove the tea", [back({ item: "tea" }), say("OK")]); assert.equal((await look(h, { view: "spent" })).totals.DOP ?? 0, 0);
  const b = (amount) => callsOf(pub({ type: "budget.set", item: "coffee", amount, period: "month" })); await send(h, "coffee 1000 a month", [b(1000), say("OK")]); await send(h, "coffee 2000 a month", [b(2000), say("OK")]); await send(h, "undo that"); assert.equal((await look(h, { view: "budget", item: "coffee" })).budgets[0].amount, 1000);
});
test("65-2h undo of an appointment, of a delete, of a new list and of a new field", async () => {
  const h = home(), C = { channel: "calendar" }, cur = () => look(h, { view: "calendar" }).then((r) => r.entries.map((e) => `${e.name.split(" - ")[1]} ${e.start}`)); await send(h, "dentist", [callsOf(cal("Dentist", ast(4) + " 10:00")), say("OK")], C); const r = await send(h, "undo that", [], C); assert.equal(r.reply, `Deleted: Dentist, ${ast(4)} 10:00`); assert.deepEqual(await cur(), []);
  const p = await send(h, "put it back", [], C); assert.match(p.reply, /^Put back: Dentist, /); assert.deepEqual(await cur(), [`Dentist ${ast(4)} 10:00`]);
  await send(h, "track my plants", [callsOf(pub({ type: "topic.created", owner: "clo", name: "plants", fields: [{ name: "plant", type: "text", required: true }] })), say("OK")]); await send(h, "undo that"); assert.ok(!(await look(h, { view: "topics", agent: "clo" })).topics.some((t) => t.topic === "plants")); await send(h, "put it back"); assert.ok((await look(h, { view: "topics", agent: "clo" })).topics.some((t) => t.topic === "plants"));
});
test("65-2i rebuilt from the log it is the same; done again after a stop in the middle: once", async () => {
  const h = home(); await send(h, "bad night and tea", [callsOf(rec("sleep", "bad night"), buy("tea", 500)), say("OK")]); await send(h, "undo that", [], { id: "u1" }); const again = await send(h, "undo that", [], { id: "u1", redo: {} }); assert.equal(taken(h).length, 2); assert.match(again.reply, /^Taken back: /);
  await look(h, (_, store) => { const a = JSON.stringify(dump(store)), b = JSON.stringify(rebuilt(path.join(h, "bus")).d); assert.equal(a, b); });
});

test("65-1a the instructions say how it works, and code tells the model what was saved of his last messages", async () => {
  const h = home(); await send(h, "thinking of reading The Trial, remind me the author", [say("Franz Kafka.")]); const r = await send(h, "I meant to send this to the clo, will that channel have the info? or should I post there?", [say("Nothing was saved. Shall I add it to your reading list?")]);
  assert.match(r.models[0].instructions, /one memory/i); assert.match(r.models[0].instructions, /pictures/i); const last = JSON.stringify(r.models[0].input.at(-1)); assert.match(last, /The Trial/); assert.match(last, /nothing was saved/i);
  await send(h, "tea 500", [callsOf(buy("tea", 500)), say("OK")]); const q = await send(h, "did you save that?", [say("Yes, the tea.")]); assert.match(JSON.stringify(q.models[0].input.at(-1)), /saved: tea, 500 DOP/i); const o = await send(h, "did you save the tea?", [say("Yes.")], { channel: "life" }); assert.match(JSON.stringify(o.models[0].input.at(-1)), /tea, 500 DOP/);
});

test("65-3 a short night: only what can be lighter; a dentist never; a question is answered first and is the idea", async () => {
  const { fits, plain, sleepFacts } = await import("../ideas.mjs"), night = [callsOf(rec("sleep", "Slept 3 hours")), say("OK")], h = home(); await send(h, "dentist", [callsOf(cal("Dentist", ast(1) + " 10:00")), say("OK")]);
  const bad = await send(h, "slept 3 hours", [...night, say("Keep the Dentist appointment easy and make today a recovery day.")]); assert.doesNotMatch(bad.reply, /dentist[^.,]*\b(easy|light|short|move)/i); assert.match(bad.reply, /^Saved: /m); assert.equal(bad.idea.by, "code");
  const ok = await send(home(), "slept 3 hours, should I skip the gym today?", [...night, say("Yes, skip it today and rest.")]); assert.match(ok.reply, /^Yes, skip it today and rest\.\nSaved: /); const code = await send(home(), "i slept only three hours, wondering if i should skip the gym today", [...night, say("The gym is important.")]); assert.match(code.reply, /^Yes, skip it today/);
  const other = await send(home(), "slept 3 hours. what is the capital of Peru?", [callsOf(rec("sleep", "Slept 3 hours")), say("Lima."), say("x")]); assert.match(other.reply, /^Lima\.\nSaved/); assert.equal(other.idea, null);
});

test("65-4 no codes in a line; a list of kinds of things saves nothing and he is asked", async () => {
  const h = home(), C = { channel: "calendar" }; await send(h, "meeting", [callsOf(cal("Meeting with boss", ast(2) + " 10:30")), say("OK")], C); const id = db(h, "select id from events")[0].id, del = (o) => callsOf(pub({ type: "calendar.requested", delete_of: id, ...o }));
  const q = await send(h, "can you remove the meeting?", [del({ ceo_words: "can you remove the meeting?" }), say("OK")], C); assert.equal(q.reply, `Delete Meeting with boss, ${ast(2)} 10:30? Reply yes`); const d = await send(h, "delete boss meeting", [del({ ceo_words: "delete boss meeting", order: true }), say("OK")], C); assert.equal(d.reply, `Deleted: Meeting with boss, ${ast(2)} 10:30`);
  for (const t of ["a bad night, a workout, your weight, a pain", 'a purchase, a budget, "how much did I spend on...?", a correction', 'a show or book, something for a pet or the car, "what\'s next?"']) { const r = await send(h, t, [callsOf(rec("sleep", "bad night")), say("OK")]); assert.doesNotMatch(r.reply, /Saved:/, t); assert.match(r.reply, /\?$/); } assert.equal(db(h, "select count(*) c from events where type = 'record.logged'")[0].c, 0);
  assert.match((await send(h, "bad night, gym at 6", [callsOf(rec("sleep", "bad night")), say("OK")])).reply, /Saved/);
});

test("65-5 a correction in his very next message is done at once, for one record and one value; else as before", async () => {
  const h = home(), phone = () => send(h, "850 dollars", [callsOf(buy("iPhone 18 Pro Max", 850, { currency: "USD" })), say("OK")], { channel: "money" }), M = { channel: "money" };
  await phone(); const r = await send(h, "sorry i meant to say 860", [], M); assert.equal(r.reply, "Changed: iPhone 18 Pro Max, 850 to 860 USD"); assert.equal((await look(h, { view: "spent" })).totals.USD, 860); assert.equal((await send(h, "no, 870", [], M)).reply, "Changed: iPhone 18 Pro Max, 860 to 870 USD"); await send(h, "undo that", [], M); assert.equal((await look(h, { view: "spent" })).totals.USD, 860);
  const k = home(); await send(k, "slept 3 hours", [callsOf(rec("sleep", "Slept 3 hours")), say("OK"), say("")]); assert.match((await send(k, "sorry, I meant 4")).reply, /^Changed: sleep, 3 to 4/); const s = await look(k, { view: "numbers", item: "sleep" }); assert.equal(s.count, 1); assert.equal(s.newest.value, 4);
  await send(k, "dentist", [callsOf(cal("Dentist", ast(4) + " 10:00")), say("OK")]); assert.equal((await send(k, "sorry, 11 am")).reply, `Changed: Dentist, ${ast(4)} 10:00 to ${ast(4)} 11:00`);
  const none = async (first, second, o = {}) => { const g = home(); await send(g, "x", [callsOf(...first), say("OK")]); if (o.between) await send(g, "what a day", [say("Long.")]); if (o.late) db(g, "select 1"); const a = await send(g, second, [say("Which one?")], o.where ?? {}); assert.doesNotMatch(a.reply, /^Changed/, second); };
  await none([buy("tea", 500), buy("rice", 80)], "sorry, 90"); await none([buy("tea", 500)], "sorry, 90", { between: true }); await none([buy("tea", 500)], "sorry, 90", { where: { channel: "life" } }); await none([buy("tea", 500)], "sorry, I meant 90 or 95"); await none([buy("tea", 500)], "sorry, I paid 90 for rice"); await none([pub({ type: "record.logged", owner: "cho", topic: "workout tracker", item: "bench", values: { exercise: "bench", sets: "4", reps: "8" } })], "no, 5");
});

test("65-2k he asks to remove a record and the model only says it could not: the program asks him itself", async () => {
  const h = home(); await send(h, "my left knee hurts", [callsOf(rec("left knee pain", "hurts")), say("ok")], { channel: "health" });
  const r = await send(h, "remove the knee pain", [say("I couldn't remove it; the system didn't accept the request."), say("OK")], { channel: "health" }); assert.match(r.reply, /^Taken back: .*left knee pain/m); assert.equal(taken(h).length, 1);
});

test("65-3b what he lost is not what he weighs: '4 pounds lost' is no weight in the week or in the numbers, and the model cannot save it as his weight", async () => {
  const h = home(), body = (values, o = {}) => callsOf(pub({ type: "record.logged", owner: "cho", topic: "body measurements", item: "weight", values, ...o }));
  await send(h, "also i lost 4 pounds recently", [body({ weight: "4" }), body({ other: "weight loss 4 pounds" }), say("OK")]); const lines = file(h, "cho/state/body-measurements.md"); assert.doesNotMatch(lines, /weight 4 /); assert.match(lines, /weight loss 4 pounds/);
  let w = await look(h, { view: "week" }), n = await look(h, { view: "numbers", item: "weight" }); assert.equal(w.body?.weight, undefined, JSON.stringify(w.body)); assert.ok(![n.lowest, n.last, n.latest].some((x) => (x?.value ?? x) === 4), JSON.stringify(n));
  await send(h, "weighed 80.2 this morning, lost 4 pounds", [body({ weight: "80.2", other: "lost 4 pounds" }), say("OK")]); w = await look(h, { view: "week" }); assert.equal(w.body.weight, 80.2);
});

test("65-2l the same with 'forget the tea purchase, it never happened' and 'the tea was a mistake'; when no record fits, the model's own answer stays", async () => {
  for (const t of ["forget the tea purchase, it never happened", "the tea purchase was a mistake"]) { const h = home(); await send(h, "paid 500 for tea", [callsOf(buy("tea", 500)), say("ok")], { channel: "money" }); await send(h, "hello", [say("Hello.")], { channel: "money" });
    const r = await send(h, t, [say("I couldn’t remove the tea purchase from the record."), say("OK")], { channel: "money" }); assert.match(r.reply, /^Taken back: tea, 500 DOP/m, t); assert.doesNotMatch(r.reply, /couldn/); assert.equal(taken(h).length, 1); }
  const h = home(), r = await send(h, "the waiter made a mistake with my order", [say("I can't fix that, but I hope it still tasted good."), say("OK")], { channel: "life" }); assert.match(r.reply, /tasted good/); assert.doesNotMatch(r.reply, /Which appointment|Nothing was/);
});

test("65-2m the model says 'understood' and does nothing: when his words name exactly one record the program takes it back; when they do not, nothing is touched and nothing is asked", async () => {
  const h = home(); await send(h, "my left knee hurts", [callsOf(rec("left knee pain", "hurts")), say("ok")]); await send(h, "paid 500 for tea", [callsOf(buy("tea", 500)), say("ok")]);
  for (const t of ["don't forget the tea", "I drank the wrong tea today", "was the tea purchase a mistake?", "delete my doubts about the knee"]) { const r = await send(h, t, [say("I hear you."), say("OK")]); assert.equal(taken(h).length, 0, t); assert.doesNotMatch(r.reply, /Reply yes|Taken back|Nothing was/, t); }
  const r = await send(h, "the knee pain record was a mistake", [say("Understood—I’ll treat that knee-pain entry as a mistake."), say("OK")]); assert.match(r.reply, /^Taken back: .*left knee pain/m); assert.doesNotMatch(r.reply, /Understood/); assert.equal(taken(h).length, 1);
});

test("65-2n no record fits his words and the model only says it could not: he is asked which one, in place of a dead end", async () => {
  const h = home(); await send(h, "my left knee hurts", [callsOf(rec("left knee pain", "hurts")), say("ok")]); const r = await send(h, "remove the thing about my leg", [say("I couldn’t complete that removal."), say("OK")]);
  assert.equal(r.reply, "I do not find that record. Which one do you mean? Say its name or its day."); assert.equal(taken(h).length, 0);
});
