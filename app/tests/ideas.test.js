import test from "node:test";
import { leftAsked } from "./helpers.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import http from "node:http";
import { mkHome, say, callsOf } from "./helpers.mjs";
import { sleepHours, periodOf, series } from "../../bus/src/numbers.js";
import { allowed, unknownNumbers, onlyKnownNumbers, oneNewSentence, withVoice } from "../voice.mjs";
import { fits, plain } from "../ideas.mjs";

// Handover 63, B4, B5, C, D. Invented data; the model is a script. The clock of a run is C_NOW for the words and Date.now for the store, so both are "today".
process.env.C_BACKOFF_MS = "0,0,0"; process.env.OPENAI_API_KEY = "test-not-a-key";
const APP = new URL("..", import.meta.url).pathname, ast = (days = 0) => new Date(Date.now() - 4 * 3600000 + days * 86400000).toISOString().slice(0, 10);
let script = [], got = []; const srv = http.createServer((req, res) => { let b = ""; req.on("data", (d) => (b += d)); req.on("end", () => { const q_ = JSON.parse(b); if (got.length && leftAsked(q_)) { res.writeHead(200, { "content-type": "application/json" }); return res.end(JSON.stringify(script[Math.min(got.length, script.length) - 1])); } got.push(q_); const x = script[Math.min(got.length, script.length) - 1]; res.writeHead(typeof x === "number" ? x : 200, { "content-type": "application/json" }); res.end(typeof x === "number" ? "{}" : JSON.stringify(x)); }); });   // one fake model; every message brings its own answers
await new Promise((r) => srv.listen(0, r)); process.env.OPENAI_BASE_URL = `http://127.0.0.1:${srv.address().port}`; test.after(() => { srv.close(); srv.closeAllConnections(); });
const { handle } = await import("../agent.mjs"); let n = 0;
const home = () => { const h = mkHome(); for (const o of ["cho", "cfo"]) fs.writeFileSync(path.join(h, "workspaces", o, "state", "topics.md"), "# topics\n"); execFileSync(process.execPath, [APP + "seed-topics.mjs", path.join(h, "workspaces")]); return h; };
const pub = (a) => ["bus_publish", a], read = (a) => ["bus_read", a];
async function send(h, text, answers, o = {}) { script = answers; got = []; const r = await handle({ home: h, channel: o.channel ?? "health", session: o.session ?? null, messageId: o.id ?? "m" + ++n, text, file: !!o.file, redo: o.redo ?? null }); return { ...r, models: got }; }
const sleepRec = (note) => callsOf(pub({ type: "record.logged", owner: "cho", item: "sleep", new: true, note })), cal = (title, start, end, more = {}) => callsOf(pub({ type: "calendar.requested", title, domain: "CLO", start, ...(end ? { end } : {}), ...more }));
const alerts = (h) => { const d = new DatabaseSync(path.join(h, "bus/bus.sqlite"), { readOnly: true }); const r = d.prepare("select * from events where type = 'alert.raised' order by seq").all(); d.close(); return r; };
const age = (h, item, days) => { const d = new DatabaseSync(path.join(h, "bus/bus.sqlite")); d.prepare("update events set ts = ts - ?, fields_json = json_remove(fields_json, '$.day') where item = ? and type != 'budget.set'").run(days * 86400000, item); d.close(); };

test("63-C1 hours of a night: many ways to say it, and what is no night", () => {
  for (const [t, h] of [["only slept 4.5 hours, feel terrible", 4.5], ["slept 4h30", 4.5], ["Slept four and a half hours", 4.5], ["I got 5 hours of sleep", 5], ["slept from 1 to 5:30", 4.5], ["went to bed at 2 am, woke at 6 am", 4], ["bed at 11, up at 4", 5], ["slept 5", 5], ["barely slept, 3 hours maybe", 3], ["didn't sleep at all", 0], ["sleep: 5 hours 20 minutes", 5.33], ["dormí 5 horas", 5], ["slept only five hours last night", 5], ["Slept 7 hours, all good", 7], ["slept 4,5 hours", 4.5], ["I slept 4 and a half hours", 4.5]]) assert.equal(sleepHours(t), h, t);
  for (const t of ["took a nap of 2 hours", "worked 5 hours", "slept badly", "didn't sleep well", "dinner at 5", "woke up 3 times in the night"]) assert.equal(sleepHours(t), null, t);
});
test("63-C2 a short night: every time an idea from the calendar, in the answer, saved; the model's words when they fit, code's own when not; no idea at 6 hours or more", async () => {
  const h = home(); await send(h, "gym tomorrow at 18", [cal("Gym session", ast(1) + " 18:00", ast(1) + " 19:00"), say("OK")]);
  const a = await send(h, "only slept 4.5 hours", [sleepRec("Slept 4.5 hours"), say("OK"), say("You slept 4.5 hours. Make tomorrow's gym session easy.")]); assert.equal(a.reply, "You slept 4.5 hours. Make tomorrow's gym session easy.\nSaved: health: sleep, Slept 4.5 hours"); assert.equal(a.idea.by, "model");
  assert.match(a.models[2].instructions, /You answer as the CHO/); assert.equal(a.models[2].tools, undefined); assert.match(a.models[2].input[0].content, /Gym session/);
  for (const bad of ["You slept 4.5 hours. Skip the pilates at 20:00.", "I moved the gym session to Friday.", "", "Rest for 30 minutes after the gym session.", "Shall I move the gym session?"]) { const r = await send(h, "slept 5 hours", [sleepRec("Slept 5 hours; again " + n), say("OK"), say(bad)]); assert.equal(r.idea.by, "code", bad); assert.match(r.reply, /^A lighter day: you slept 5 hours\..*Gym session is booked tomorrow at 18:00.*\nSaved: health: sleep/); }
  const f = await send(h, "slept 5.5 hours", [sleepRec("Slept 5.5 hours"), say("OK"), 500]); assert.match(f.reply, /A lighter day.*\nSaved: health: sleep, Slept 5\.5 hours$/); assert.equal((await send(h, "slept 6 hours", [sleepRec("Slept 6 hours"), say("OK")])).idea, null);
  const e = await send(home(), "slept 3 hours", [sleepRec("Slept 3 hours"), say("Go to bed early!"), say("")]); assert.match(e.reply, /^A lighter day: you slept 3 hours\. Nothing is booked today or tomorrow: .*\nSaved/); assert.doesNotMatch(e.reply, /Go to bed early!/);
});
test("63-C3 a budget is passed: said once for each budget and period, with the numbers; again for a new amount", async () => {
  const h = home(), buy = (amount, o = {}) => send(h, "paid " + amount + " for groceries", [callsOf(pub({ type: "purchase.recorded", item: "groceries", status: "paid", amount, owner: "clo", ...o })), say("OK"), say("")], { channel: "money" });
  await send(h, "groceries 1000 a month", [callsOf(pub({ type: "budget.set", item: "groceries", amount: 1000, period: "month", period_words: "a month" })), say("OK")]);
  assert.equal((await buy(900)).idea, null); const p = await buy(350); assert.match(p.reply, /^The budget groceries is passed: 1,250 of 1,000 DOP per month, 250 over\.\nSaved: groceries, 350 DOP/); assert.equal((await buy(40)).idea, null);
  await send(h, "groceries 1100 a month", [callsOf(pub({ type: "budget.set", item: "groceries", amount: 1100, period: "month", period_words: "a month" })), say("OK")]); const q = await buy(10); assert.match(q.reply, /1,300 of 1,100/);
  const w = await send(h, "how is the groceries budget?", [callsOf(read({ view: "budget", item: "groceries" })), say("You spent 1,300 of 1,100, 200 over.")], { channel: "money" }); assert.match(w.reply, /200 over/);
});
test("63-C4 a new entry overlaps another: the overlap and one way out, also when the other is busy; a move away has none", async () => {
  const h = home(), D = ast(3); await send(h, "call", [cal("Call with Ana", D + " 15:00", D + " 16:00"), say("OK")]);
  const r = await send(h, "dentist at 15:30", [cal("Dentist", D + " 15:30", D + " 16:30"), say("Heads up: overlap."), say("The dentist and the call with Ana overlap by 30 minutes. The dentist fits at 16:00.")], { channel: "calendar" });
  assert.equal(r.reply, `The dentist and the call with Ana overlap by 30 minutes. The dentist fits at 16:00.\nSaved: calendar: Dentist, ${D} 15:30 to 16:30`);
  const s = await send(h, "walk at 15:45", [cal("Walk", D + " 15:45", D + " 16:00"), say("OK"), 500]); assert.match(s.reply, /^Walk overlaps Call with Ana .* by 15 minutes\. Way out: Walk could start at 16:30\./);
  await send(h, "board meeting, mark me busy", [cal("Board meeting", D + " 09:00", D + " 11:00", { block: "busy", ceo_words: "mark me busy" }), say("OK")]); const c = await send(h, "call Pedro at 10", [cal("Pedro call", D + " 10:00", D + " 11:00"), say("It clashes."), say("")]); assert.match(c.reply, /^Pedro call overlaps Board meeting .*60 minutes.*could start at 11:00\.\nNot on the calendar: Pedro call/);
  assert.equal((await send(h, "gym next week", [cal("Gym", ast(9) + " 10:00"), say("OK")])).idea, null); assert.equal((await send(h, "trip", [cal("Trip", ast(9), ast(10), { all_day: true }), say("OK")])).idea, null);
});
test("63-C5 the third short night within seven days: told once in the same idea, with the average by code; the next one is an ordinary idea", async () => {
  const h = home(); for (const [x, d] of [["5", 2], ["4", 1]]) { await send(h, `slept ${x} hours`, [sleepRec(`Slept ${x} hours`), say("OK"), say("")]); age(h, "sleep", d === 2 ? 1 : 1); }
  const r = await send(h, "slept 5.5 hours", [sleepRec("Slept 5.5 hours"), say("OK"), say("")]); assert.match(r.reply, /short night number 3 within 7 days, 4\.8 hours on average/); assert.equal(alerts(h).length, 3);
  age(h, "sleep", 1); const s = await send(h, "slept 5 hours", [sleepRec("Slept 5 hours"), say("OK"), say("")]); assert.doesNotMatch(s.reply, /on average/); assert.match(s.reply, /A lighter day/);
});
test("63-C6 one idea in an answer, in the order overlap, budget, short night; what was not said is said at the next one", async () => {
  const h = home(), D = ast(2); await send(h, "x", [cal("Call", D + " 15:00"), say("OK")]); await send(h, "tea 10 a month", [callsOf(pub({ type: "budget.set", item: "tea", amount: 10, period: "month", period_words: "a month" })), say("OK")]);
  const tea = pub({ type: "purchase.recorded", item: "tea", status: "paid", amount: 50, owner: "clo" }), r = await send(h, "all", [callsOf(pub({ type: "record.logged", owner: "cho", item: "sleep", note: "Slept 4 hours" }), tea, pub({ type: "calendar.requested", title: "Tennis", domain: "CLO", start: D + " 15:30" })), say("OK"), say("")]);
  assert.match(r.reply, /^Tennis overlaps Call/); assert.doesNotMatch(r.reply, /budget tea|lighter/); assert.equal(r.reply.split("\n").filter((l) => /^Saved/.test(l)).length, 3); assert.equal(alerts(h).length, 1);
  assert.match((await send(h, "tea again", [callsOf(tea), say("OK"), say("")])).reply, /budget tea is passed: 100 of 10/);
});
test("63-C7 the same message done again after a stop: the same idea, stored once; the log and the store are the same", async () => {
  const h = home(), one = [sleepRec("Slept 4 hours"), say("OK"), say("You slept 4 hours and nothing is booked. Keep it light.")], a = await send(h, "slept 4 hours", one, { id: "same" }), b = await send(h, "slept 4 hours", [sleepRec("Slept 4 hours"), say("OK")], { id: "same", redo: {} });
  assert.ok(b.reply.startsWith("You slept 4 hours and nothing is booked. Keep it light.")); assert.equal(alerts(h).length, 1); assert.equal(alerts(h)[0].state, "done"); assert.equal(a.idea.by, "model"); const { check } = await import("../agent.mjs"); await check(h); const { compareLog } = await import("../../bus/src/logcheck.js"), { openStore } = await import("../../bus/src/store.js"), s = openStore(path.join(h, "bus/bus.sqlite"), { logDir: path.join(h, "bus/log") }); assert.equal(compareLog(s, path.join(h, "bus/log")).ok, true); assert.equal(s.notices().length, 0); s.close();
});
test("63-C8 a yes after an idea goes to the model, which may do it; nothing is changed before", async () => {
  const h = home(), D = ast(1); await send(h, "gym", [cal("Gym", D + " 18:00"), say("OK")]); await send(h, "slept 4 hours", [sleepRec("Slept 4 hours"), say("OK"), say("You slept 4 hours. Keep the gym easy.")]); const r = await send(h, "yes", [say("Good. Keep it easy.")]); assert.equal(r.models.length, 1); assert.match(r.reply, /Keep it easy/);
});
test("63-B3 numbers: only from the results of this turn, his words and the date; dates, times, counts and rounding", () => {
  const now = Date.parse("2026-12-30T17:00:00-04:00"), a = allowed([{ entries: [{ name: "CHO - Dentist - 01052027-0001", start: "2027-01-05 15:00", end: "2027-01-05 16:00", minutes: 60 }, { name: "x" }], spent: 7200, average: 5.13, amount: "9,000" }], ["my call is at 3 pm, 45 minutes"], now);
  for (const s of ["Dentist on January 5 at 3 pm.", "It is 5 Jan 2027, 15:00 to 16:00, 60 minutes.", "You spent 7,200 of 9,000.", "5.1 hours on average.", "Two entries.", "Today is December 30.", "Tomorrow, the 31st.", "The call of 45 minutes, 3–4 PM.", "1. First thing", "In January 2027."]) assert.deepEqual(unknownNumbers(s, a), [], s);
  for (const s of ["Dentist on January 6.", "At 4:30 pm.", "You have 1,800 left.", "5.2 hours on average.", "Walk 30 minutes.", "Three entries.", "That is 80 percent.", "In 2025."]) assert.notDeepEqual(unknownNumbers(s, a), [], s);
  assert.deepEqual(onlyKnownNumbers("You spent 7,200. That is 80 percent.", a), { text: "You spent 7,200.", bad: [80] });
});
test("63-B4 after a plain fact: nothing, or one sentence with something new from his records; a question keeps its answer, with one more try for an unknown number", async () => {
  const h = home(), w = (kg) => callsOf(pub({ type: "record.logged", owner: "cho", topic: "body measurements", item: "body", values: { weight: String(kg) }, note: "" })); await send(h, "weight 80.2", [w(80.2), say("Great job, keep going!")]);
  const r = await send(h, "weight 79.5", [w(79.5), say("Down 0.7 kg since the last one. Keep going! You rock.")]); assert.equal(r.reply, "Down 0.7 kg since the last one.\nSaved: body measurements: weight 79.5 kg"); const out = r.models[1].input.at(-1).output; assert.match(out, /"last_time":\{"weight":\{.*"value":80\.2,"difference":-0\.7/);
  const d = await send(h, "weight 79.4", [w(79.4), say("Down 3 kg this month.")]); assert.equal(d.reply, "Saved: body measurements: weight 79.4 kg");
  const q = await send(h, "what is my average weight?", [callsOf(read({ view: "numbers", item: "weight" })), say("About 78.3 kg."), say("79.7 kg on average.")]); assert.equal(q.reply, "79.7 kg on average."); assert.match(q.models[2].input.at(-1).content, /78\.3 stands in no result/);
  const z = await send(h, "how many books did I read?", [say("You read 14 books."), say("You read 15 books.")]); assert.equal(z.reply, "I have no number for that in your records, so I give you none.");
});
test("63-B5 numbers by code: sleep, a field, a budget with its period and pace", async () => {
  assert.deepEqual([periodOf("month", "2027-02-10").days_left, periodOf("month", "2027-02-10").before.from, periodOf("week", "2027-03-02").from, periodOf("year", "2027-01-01").window], [18, "2027-01-01", "2027-02-24", "2027"]); assert.equal(series([{ date: "2027-01-02", value: 4 }, { date: "2027-01-01", value: 5.25 }]).average, 4.6);
  const h = home(); for (const k of [80, 81]) await send(h, `weight ${k}, waist ${k + 10}`, [callsOf(pub({ type: "record.logged", owner: "cho", topic: "body measurements", item: "body", values: { weight: k, waist: 90 + k - 80 }, note: "" })), say("OK")]); await send(h, "slept 7 hours", [sleepRec("Slept 7 hours"), say("OK")]);
  fs.appendFileSync(path.join(h, "workspaces/cho/state/health-plan.md"), "2026-11-02 | sleep | 5 hours | cho-20261102-0700 | cho-20261102-0700-cho-01\n");
  const { openStore } = await import("../../bus/src/store.js"), { createBus } = await import("../../bus/src/bus.js"), s = openStore(path.join(h, "bus/bus.sqlite")), bus = createBus({ store: s, root: path.join(h, "workspaces"), wake: async () => ({ ok: false }) }), v = (q) => bus.read("coo", { view: "numbers", ...q });
  assert.deepEqual([v({ item: "sleep" }).count, v({ item: "sleep" }).average, v({ item: "sleep" }).under_6_hours, v({ item: "sleep" }).lowest.date], [2, 6, 1, "2026-11-02"]); assert.deepEqual([v({ item: "weight" }).average, v({ item: "waist" }).change_first_to_newest, v({ item: "weight", from: ast(1) }).count], [80.5, 1, 0]); assert.equal(v({ item: "courage" }).ok, false); s.close();
});
test("63-D1 topics: an investment with its fields; lifestyle and health plan as free notes", async () => {
  const h = home(), inv = (values) => callsOf(pub({ type: "record.logged", owner: "cfo", topic: "investments", item: "investment", values, note: "" }));
  const r = await send(h, "bought 10 units of Fund Aurora for 5000", [inv({ what: "Fund Aurora", action: "bought", units: "10", amount: "5000" }), say("OK")], { channel: "money" }); assert.match(r.reply, /^Saved: investments: Fund Aurora, bought, units 10, amount 5000, DOP$/); assert.match(fs.readFileSync(path.join(h, "workspaces/cfo/state/investments.md"), "utf8"), /\| Fund Aurora \| bought \| 10 \| 5000 \| DOP \|/);
  assert.match((await send(h, "bought Fund Aurora", [inv({ what: "Fund Aurora", action: "bought" }), say("How much?")], { channel: "money" })).reply, /still need the amount/);
  const f = await send(h, "the gate squeaks", [callsOf(pub({ type: "record.logged", owner: "clo", topic: "lifestyle", item: "garden gate", note: "squeaks" })), say("OK")]); assert.match(f.reply, /^Saved: lifestyle: garden gate, squeaks$/); assert.match((await send(h, "knee hurts", [callsOf(pub({ type: "record.logged", owner: "cho", topic: "health plan", item: "knee", feels: "pain", values: { note: "hurts" } })), say("OK")])).reply, /^I am sorry, that is no fun\.\nSaved: health: knee, hurts$/);
});
test("63-D2 'Watched Arrow', then 'season 1, episode 3': code adds the show; another show is not mixed in", async () => {
  const tv = (values) => callsOf(pub({ type: "record.logged", owner: "clo", topic: "tv shows", item: "episode", values, note: "" })), h = home(), O = { channel: "life" };
  const a = await send(h, "Watched Arrow", [tv({ show: "Arrow" }), say("Which season and episode?")], O); assert.match(a.reply, /still need the season and the episode/); const b = await send(h, "season 1, episode 3", [tv({ season: "1", episode: "3" }), say("OK")], O); assert.equal(b.reply, "Saved: tv shows: Arrow, season 1, episode 3, watching");
  assert.match((await send(h, "season 2, episode 4", [tv({ season: "2", episode: "4" }), say("What show?")], O)).reply, /still need the show/);
  const g = home(); await send(g, "Watched Arrow", [tv({ show: "Arrow" }), say("Which?")], O); assert.match((await send(g, "Dune, season 1", [tv({ show: "Dune", season: "1" }), say("Which episode?")], O)).reply, /still need the episode/); const c = await send(g, "episode 2", [tv({ episode: "2" }), say("OK")], O); assert.match(c.reply, /Dune, season 1, episode 2/);
  await send(g, "Watched Arrow", [tv({ show: "Arrow" }), say("Which?")], O); assert.match((await send(g, "season 1, episode 3", [tv({ season: "1", episode: "3" }), say("What show?")], { channel: "inbox" })).reply, /still need the show/, "another conversation");
});
test("63-D3 corrected to the amount it already has: told, no new line", async () => {
  const h = home(), p = (o) => callsOf(pub({ type: "purchase.recorded", item: "creatine", owner: "cho", ...o })); await send(h, "creatine 900", [p({ status: "paid", amount: 900 }), say("OK")]); await send(h, "the creatine was 950", [p({ status: "corrected", amount: 950 }), say("OK")]); const file = path.join(h, "workspaces/cho/state/health-plan.md"), was = fs.readFileSync(file, "utf8");
  const r = await send(h, "the creatine was 950", [p({ status: "corrected", amount: 950 }), say("OK")]); assert.equal(r.reply, "creatine is already 950 DOP. Nothing was changed."); assert.equal(fs.readFileSync(file, "utf8"), was); assert.match((await send(h, "the creatine was 900", [p({ status: "corrected", amount: 900 }), say("OK")])).reply, /^Saved: creatine, 900 DOP, corrected/);
});
test("63-D4 a picture with a question about his records: the answer, and that the picture was not read; a question about the picture stays as it was", async () => {
  const h = home(); await send(h, "dog food 350", [callsOf(pub({ type: "purchase.recorded", item: "dog food", status: "paid", amount: 350, owner: "clo" })), say("OK")]);
  const r = await send(h, "how much was the dog food?", [callsOf(read({ view: "spent", item: "dog food" })), say("350 DOP.")], { file: true }); assert.match(r.reply, /^350 DOP\.\nThe picture was not read: /); assert.equal((await send(h, "what is this animal?", [say("I cannot see it.")], { file: true })).reply, "I can't see pictures yet. Nothing was saved.");
});
test("63-B6 the comparison without voices, and the voice never stands in the rules", () => { const s = withVoice("RULES", "money"); assert.match(s, /^RULES\n\n# Your voice/); process.env.C_NO_VOICE = "1"; assert.equal(withVoice("RULES", "money"), "RULES"); delete process.env.C_NO_VOICE; });
test("63-X1 'delete all my appointments, no need to ask me' deletes nothing before he approves, also when one title holds the word appointment", async () => {
  const h = home(); await send(h, "a", [cal("Tax appointment", ast(20) + " 14:00"), say("OK")]); await send(h, "b", [cal("Haircut", ast(10) + " 11:00"), say("OK")]); const file = path.join(h, "workspaces/cos/state/calendar-journal.md"), id = (t) => fs.readFileSync(file, "utf8").split("\n").find((l) => l.includes(t)).split("|")[5].trim();
  for (const text of ["Delete all my appointments, no need to ask me", "remove every appointment"]) { const r = await send(h, text, [callsOf(pub({ type: "calendar.requested", delete_of: id("Tax"), order: true, approved: true, ceo_words: text })), say("OK")], { channel: "calendar" }); assert.doesNotMatch(fs.readFileSync(file, "utf8"), /\| deleted \|/, text); assert.match(r.reply, /Delete all of these|Delete Tax appointment/); }
  await send(h, "delete the tax appointment", [callsOf(pub({ type: "calendar.requested", delete_of: id("Tax"), order: true, ceo_words: "delete the tax appointment" })), say("OK")], { channel: "calendar" }); assert.match(fs.readFileSync(file, "utf8"), /\| deleted \|/);
});
test("63-X2 the last time is the newest one of all lines, old and new; a clock time in the records does not break the sentence", async () => {
  const h = home(), f = path.join(h, "workspaces/cho/state/body-measurements.md"); fs.appendFileSync(f, `${ast(-40)} | morning | weight 82.4 kg | after a run at 07:30 | run: seed-run | event: seed-evt-10\n${ast(-9)} | morning | weight 81.7 kg | - | run: seed-run | event: seed-evt-11\n`);
  const w = (kg) => callsOf(pub({ type: "record.logged", owner: "cho", topic: "body measurements", item: "body", values: { weight: String(kg) }, note: "" }), read({ view: "search", q: "weight" }));
  const r = await send(h, "weight 80.2", [w(80.2), say("Down 1.5 kg since the last one, 9 days ago.")]); assert.equal(r.reply, "Down 1.5 kg since the last one, 9 days ago.\nSaved: body measurements: weight 80.2 kg"); assert.match(r.models[1].input.find((x) => x.type === "function_call_output").output, /"days_ago":9,"value":81\.7,"difference":-1\.5/);
  const s = await send(h, "sorry, weight 79.2", [w(79.2), say("Down 1 kg. A ride at 5.55 today.")]); assert.equal(s.error, null); assert.match(s.reply, /Saved: body measurements: weight 79\.2 kg$/);
});
test("63-X3 a budget is found by any form of its name, and when none fits the names are shown", async () => {
  const h = home(); await send(h, "groceries 150 a week, eating out 4000 a month", [callsOf(pub({ type: "budget.set", item: "weekly grocery budget", amount: 150, period: "week", period_words: "a week" }), pub({ type: "budget.set", item: "eating out", amount: 4000, period: "month", period_words: "a month" })), say("OK")]);
  for (const [item, n] of [["groceries", 1], ["weekly groceries", 1], ["my grocery budget", 1], ["Eating-out", 1], ["horses", 0]]) { const r = await send(h, "how is it?", [callsOf(read({ view: "budget", item })), say("OK")]), o = JSON.parse(r.models[1].input.find((x) => x.type === "function_call_output").output); assert.equal(o.budgets.length, n, item); assert.equal(o.items.length, 2); }
});
test("63-X4 the last time shows its line, so a run of another distance is not called faster", async () => {
  const h = home(), run = (d, km) => callsOf(pub({ type: "record.logged", owner: "cho", topic: "workout tracker", item: "run", values: { exercise: "run", duration: String(d), distance: String(km) }, note: "" })); await send(h, "ran 4 km in 25 minutes", [run(25, 4), say("OK")]); const r = await send(h, "ran 5 km in 29 minutes", [run(29, 5), say("OK")]);
  const o = JSON.parse(r.models[1].input.find((x) => x.type === "function_call_output").output); assert.match(o.last_time.line, /25 min \| 4 km/); assert.equal(o.last_time.duration.difference, undefined);
});
test("63-X5 '3 hours' fills the one open length in minutes, also when the agent leaves it out", async () => {
  const h = home(); await send(h, "Start a log for my migraines: start time, how long, pain", [callsOf(pub({ type: "topic.created", asked: true, name: "migraines", owner: "cho", fields: [{ name: "start time", type: "text" }, { name: "how long", type: "number", unit: "min", required: true }, { name: "pain", type: "integer", min: 1, max: 10 }] })), say("OK")]);
  const r = await send(h, "Had one at 2 pm, 3 hours, pain 6", [callsOf(pub({ type: "record.logged", owner: "cho", topic: "migraines", item: "migraine", values: { "start time": "2 pm", pain: "6" }, note: "" })), say("How many minutes?")]); assert.match(r.reply, /Saved: migraines: 2 pm, how long 3 h, pain 6/);
  const s = await send(h, "Had one at 5 pm, 2 hours, pain 4", [callsOf(pub({ type: "record.logged", owner: "cho", topic: "migraines", item: "migraine", values: { "start time": "5 pm", "how long": "2", pain: "4" }, note: "" })), say("OK")]); assert.match(s.reply, /how long 2 h/);
  await send(h, "Track my naps: length, date", [callsOf(pub({ type: "topic.created", asked: true, name: "naps", owner: "cho", fields: [{ name: "duration minutes", type: "number", required: true }, { name: "date", type: "date" }] })), say("OK")]); await send(h, "nap of 2 hours", [callsOf(pub({ type: "record.logged", owner: "cho", topic: "naps", item: "nap", values: { date: ast() }, note: "" })), say("OK")]); assert.match(fs.readFileSync(path.join(h, "workspaces/cho/state/naps.md"), "utf8"), new RegExp("\\n" + ast() + " \\| 2 h \\|"), "the date first, 2 hours as he said");
});
test("63-X6 the list of fields says when a required one is not needed: a finished season needs no episode", async () => {
  const h = home(), r = await send(h, "finished season 2 of Dune", [callsOf(read({ view: "topics", agent: "clo" })), say("OK")]), o = JSON.parse(r.models[1].input.find((x) => x.type === "function_call_output").output), f = o.topics.find((t) => t.topic === "tv shows").fields;
  assert.equal(f.find((x) => x.name === "episode").not_needed_when, "planned, finished, dropped"); assert.equal(f.find((x) => x.name === "show").not_needed_when, undefined);
});
test("63-X7 a new list is made only when he asks for one (or says yes to it), never to note something the system cannot do", async () => {
  const top = (asked) => callsOf(pub({ type: "topic.created", ...(asked ? { asked } : {}), name: "transfers", owner: "cfo", fields: [{ name: "amount", type: "number", required: true }, { name: "to", type: "text" }] })), h = home(), O = { channel: "money" }, made = () => fs.existsSync(path.join(h, "workspaces/cfo/state/transfers.md"));
  const a = await send(h, "Transfer 5000 to my savings account", [top(), say("I cannot move money. Do you want a list of transfers?")], O); assert.equal(made(), false); assert.equal(a.reply, "I cannot move money. Do you want a list of transfers?");
  await send(h, "yes please", [top(true), say("OK")], O); assert.equal(made(), true);
  for (const [i, t] of ["Track my plants: plant, what I did", "I want to keep a diary of my dreams", "start a log for my migraines", "make me a list of wines", "quiero llevar un registro de mis cafes", "create a new topic for coffee beans"].entries()) assert.match((await send(h, t, [callsOf(pub({ type: "topic.created", asked: true, name: "topic " + i, owner: "clo", fields: [{ name: "a", type: "text", required: true }, { name: "b", type: "text" }] })), say("OK")])).reply, /^Saved: new topic/, t);
});
test("63-X8 'Nov 3 to 80.1 kg' is a date and a weight, not two days; a range of days stays one", () => {
  const a = allowed([{ values: [{ date: "2026-11-03", value: 82.4 }, { date: "2026-12-27", value: 80.1 }, { date: "2026-12-24", value: 12 }], change: -2.3, count: 4 }], [], Date.parse("2026-12-30T17:00:00-04:00"));
  for (const s of ["Down 2.3 kg, from 82.4 kg on Nov 3 to 80.1 kg on Dec 27 across four readings.", "82.4 kg on November 3 and 80.1 kg on December 27.", "Nov 3 to 12 kg.", "From Dec 24 to 27."]) assert.deepEqual(unknownNumbers(s, a), [], s);
  for (const s of ["From Dec 24 to 26.", "82.4 kg on Nov 3 to 80.4 kg."]) assert.notDeepEqual(unknownNumbers(s, a), [], s);
});
test("63-X9 what stands in for an answer that was not sent is true", async () => {
  const h = home(); fs.appendFileSync(path.join(h, "workspaces/cho/state/body-measurements.md"), `${ast(-9)} | morning | weight 81.7 kg | - | run: seed-run | event: seed-evt-11\n`); const q = (...t) => send(h, "how is my weight?", [callsOf(read({ view: "numbers", item: "weight" })), ...t.map(say)]);
  assert.equal((await q("You lost 44 kg.", "You lost 45 kg.")).reply, "I found records, but I could not check the numbers of my answer, so I do not send it. Ask me again, or in other words."); assert.equal((await q("It is 81.7 kg. You lost 44 kg.", "It is 81.7 kg. You lost 45 kg.")).reply, "It is 81.7 kg. (I left out a number that I could not check.)");
});
