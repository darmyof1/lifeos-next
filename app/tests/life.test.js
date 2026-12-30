import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { execFileSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { mkHome, say, callsOf } from "./helpers.mjs";

// Handover 64. Invented data; the model is a script.
process.env.C_BACKOFF_MS = "0,0,0"; process.env.OPENAI_API_KEY = "test-not-a-key";
const APP = new URL("..", import.meta.url).pathname, ast = (days = 0) => new Date(Date.now() - 4 * 3600000 + days * 86400000).toISOString().slice(0, 10);
let script = [], got = []; const srv = http.createServer((req, res) => { let b = ""; req.on("data", (d) => (b += d)); req.on("end", () => { got.push(JSON.parse(b)); res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify(script[Math.min(got.length, script.length) - 1])); }); });
await new Promise((r) => srv.listen(0, r)); process.env.OPENAI_BASE_URL = `http://127.0.0.1:${srv.address().port}`; test.after(() => { srv.close(); srv.closeAllConnections(); });
const { handle } = await import("../agent.mjs"); let n = 0;
const home = () => { const h = mkHome(); for (const o of ["cho", "cfo"]) fs.writeFileSync(path.join(h, "workspaces", o, "state", "topics.md"), "# topics\n"); execFileSync(process.execPath, [APP + "seed-topics.mjs", path.join(h, "workspaces")]); return h; };
const pub = (a) => ["bus_publish", a], logs = [];
async function send(h, text, answers, o = {}) { script = answers; got = []; const r = await handle({ home: h, channel: o.channel ?? "life", session: o.session ?? null, messageId: o.id ?? "m" + ++n, text, log: (x) => logs.push(x) }); return { ...r, models: got }; }
const buy = (o) => pub({ type: "purchase.recorded", item: "groceries", status: "paid", amount: 1300, owner: "clo", ...o }), cal = (title, start, more = {}) => pub({ type: "calendar.requested", title, domain: "CLO", start, ...more });
const rec = (o) => pub({ type: "record.logged", owner: "clo", ...o }), journal = (h) => fs.readFileSync(path.join(h, "workspaces/cos/state/calendar-journal.md"), "utf8");
const line = (h, o, f, l) => fs.appendFileSync(path.join(h, "workspaces", o, "state", f), l + "\n"), entry = (h, i, title, d, a = "10:00", b = "11:00") => line(h, "cos", "calendar-journal.md", `CLO - ${title} - ${d.slice(5, 7)}${d.slice(8)}${d.slice(0, 4)}-0001 | ${d} ${a} | ${d} ${b} | written | seed-run | seed-x-${i} | CEO`);
const INSIDE = /\b(owner|clo|cho|cfo|coo|ceo|cos|bus|publish\w*|ceo_words|to_owner|topic|field|column|status|event|ID|YYYY|type|agent|model|tool|run|values?|order true|all_day|block|json|csv)\b|_/i;

test("64-1a a refused try that a later try of the same turn puts right is not shown, also with another owner or type; the log gets no content", async () => {
  const h = home(); logs.length = 0;
  const r = await send(h, "paid 1300 for groceries", [callsOf(buy({ owner: "home" })), callsOf(buy()), say("OK")], { channel: "money" });
  assert.match(r.reply, /^Saved: groceries, 1300 DOP/m); assert.doesNotMatch(r.reply, /Not saved/); assert.ok(logs.some((l) => /put right/.test(l)), logs.join()); assert.doesNotMatch(logs.join(), /groceries|1300/);
  const late = await send(home(), "paid 1300 for groceries", [callsOf(buy()), callsOf(buy({ owner: "home" })), say("OK")], { channel: "money" }); assert.doesNotMatch(late.reply, /Not saved/); assert.match(late.reply, /^Saved: groceries/m);
  const other = await send(home(), "paid 1300 for groceries and 0 for tea", [callsOf(buy(), buy({ item: "tea", amount: 0 })), say("OK")], { channel: "money" }); assert.match(other.reply, /^Not saved: tea: the amount must be more than zero$/m); assert.match(other.reply, /^Saved: groceries/m);
});
test("64-1b every refusal of validate.js and of the bus is told in his words", async () => {
  const { hisWords, OWN_FAULT } = await import("../../bus/src/hiswords.js"); let count = 0;
  const texts = [];
  const v = fs.readFileSync(APP + "../bus/src/validate.js", "utf8"); for (const m of v.matchAll(/bad\((?:"([^"]+)"|`([^`]+)`)\)/g)) texts.push(m[1] ?? m[2]);
  for (const c of v.split(/\n\s*case "/).slice(1)) { const needs = [...new Set([...c.matchAll(/need\("(\w+)"\)/g)].map((m) => m[1]))]; for (const m of c.matchAll(/bad\(e \+ "([^"]+)"\)/g)) for (const k of needs) texts.push(`missing ${k}${m[1]}`); }
  for (const f of ["bus.js", "topicdef.js"]) for (const m of fs.readFileSync(APP + "../bus/src/" + f, "utf8").matchAll(/error: (?:"([^"]+)"|`((?:[^`$]|\$\{[^}]*\})+))/g)) texts.push(m[1] ?? m[2]);
  for (const t of texts) { const w = hisWords(t.replace(/\$\{[^}]*\}/g, "tea"), {}, {}); count += 1; assert.doesNotMatch(w, INSIDE, `${t} -> ${w}`); assert.ok(w.length > 5); }
  assert.ok(count > 70, String(count)); assert.equal(hisWords("something new nobody wrote words for"), OWN_FAULT);
  assert.match(hisWords("missing amount (purchase.recorded needs item)"), /how much/); assert.match(hisWords("missing start (calendar.requested needs title)"), /which day/); assert.match(hisWords("rating must be from 1 to 10"), /^rating goes from 1 to 10$/);
});
test("64-1c partly saved: Saved first, then one question, no Not saved line", async () => {
  const h = home(), r = await send(h, "The car repair cost me 18000", [callsOf(buy({ item: "car repair", amount: 18000 }), rec({ item: "car repair", topic: "vehicle maintenance", values: { work: "repair" } })), say("Ouch. Which vehicle was it?")], { channel: "money" });
  assert.match(r.reply, /^Saved: car repair, 18000 DOP[^\n]*\nOuch\. Which vehicle was it\?$|^Saved: car repair, 18000 DOP[^\n]*\nWhich vehicle was it\?$/); assert.doesNotMatch(r.reply, /Not saved/);
  const q = await send(home(), "The car repair cost me 18000", [callsOf(buy({ item: "car repair", amount: 18000 }), rec({ item: "car repair", topic: "vehicle maintenance", values: { work: "repair" } })), say("OK")], { channel: "money" }); assert.match(q.reply, /^Saved: [^\n]*\nWhich vehicle\?$/);
  const alone = await send(home(), "Watched Arrow", [callsOf(rec({ item: "Arrow", topic: "tv shows", values: { show: "Arrow" } })), say("Which season and episode?")]); assert.match(alone.reply, /Not saved yet: tv shows\. I still need the season and the episode/);
});

test("64-2a the day his words name: weekdays, today, tomorrow, dates, before and after a new year", async () => {
  const { checkStart, daysSaid } = await import("../../bus/src/when.js"), at = Date.parse("2026-12-30T14:00:00Z");   // Wednesday 10:00 AST
  const ok = (m, s, o = {}) => assert.equal(checkStart({ message: m, start: s, nowMs: at, ...o }), null, `${m} ${s}`), no = (m, s, right, o = {}) => { const r = checkStart({ message: m, start: s, nowMs: at, ...o }); assert.ok(r, `${m} ${s} was allowed`); if (right) assert.ok(r.right.includes(right), `${m}: ${r.right}`); };
  ok("Haircut on Saturday at 11 am", "2027-01-02 11:00"); no("Haircut on Saturday at 11 am", "2026-01-03 11:00", "2027-01-02"); no("Haircut on Saturday at 11 am", "2027-01-09 11:00", "2027-01-02"); no("Haircut on Saturday at 11 am", "2027-01-03 11:00", "2027-01-02");
  ok("dentist next Saturday", "2027-01-02 09:00"); ok("dentist next Saturday", "2027-01-09 09:00"); no("dentist this Saturday", "2027-01-09 09:00", "2027-01-02");
  ok("gym tomorrow", "2026-12-31 18:00"); no("gym tomorrow", "2027-01-01 18:00", "2026-12-31"); no("gym tomorrow", "2025-12-31 18:00", "2026-12-31"); ok("call today at 4 pm", "2026-12-30 16:00"); no("call today at 8 am", "2026-12-30 08:00");
  no("dentist on January 5 at 3 pm", "2026-01-05 15:00", "2027-01-05"); ok("dentist on January 5 at 3 pm", "2027-01-05 15:00"); ok("meeting in two weeks", "2027-01-13 10:00"); ok("next week on Tuesday", "2027-01-05 10:00"); ok("lunch on the 7th", "2027-01-07 12:00");
  ok("yesterday I had a dentist appointment at 3, put it on the calendar", "2026-12-29 15:00"); ok("last Friday I went to the bank at 9", "2026-12-25 09:00"); no("dentist at 3 pm", "2026-12-29 15:00"); ok("deep work, some morning", "2027-02-01 09:00");
  ok("move it to Thursday", "2027-01-07 10:00", { oldDay: "2027-01-05" }); ok("move it from Monday to Wednesday", "2027-01-06 10:00", { oldDay: "2027-01-04" }); ok("dentist on Friday and gym on Monday", "2027-01-04 10:00");
  assert.equal(daysSaid("add a call with Pedro at 10", "2026-12-30").named, false);
});
test("64-2b a new entry or a move into the past is refused before anything is saved, and the right day is given; then one line", async () => {
  const h = home(), wd = (k) => ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][new Date(ast(k) + "T12:00:00Z").getUTCDay()], r = await send(h, `Haircut on ${wd(3)} at 11 am`, [callsOf(cal("Haircut", ast(3 - 364) + " 11:00")), callsOf(cal("Haircut", ast(3) + " 11:00")), say("OK")], { channel: "calendar" });
  assert.equal(r.reply, `Saved: calendar: Haircut, ${ast(3)} 11:00 to 12:00`); assert.equal(journal(h).split("\n").filter((l) => /Haircut/.test(l)).length, 1); assert.match(JSON.stringify(r.models[1].input.at(-1)), new RegExp(ast(3)));
  const id = /(bus-\d+-\d+) \|/.exec(journal(h).split("\n").find((l) => /Haircut/.test(l)))[1], m = await send(h, "move the haircut to 12:00", [callsOf(cal("Haircut", ast(-4) + " 12:00", { moves: id })), say("OK")], { channel: "calendar" }); assert.match(m.reply, /Not saved: Haircut: which day do you mean\?/); assert.doesNotMatch(journal(h), /\| moved \|/);
});

const week = (h) => { [[81.2, -6], [80.1, -1]].forEach(([w, d], i) => line(h, "cho", "body-measurements.md", `${ast(d)} | weight ${w} kg | | seed-w-${i}`)); [[7, -3], [5.5, -2], [6.5, -1]].forEach(([x, d], i) => line(h, "cho", "health-plan.md", `${ast(d)} | sleep | Slept ${x} hours | seed-s-${i} | seed-s-${i}-cho-01`)); entry(h, 1, "Dentist", ast(-2)); entry(h, 2, "Gym session", ast(1)); };
test("64-3 bus_read week: one block per area, worked out by code; empty areas are left out, but sleep and training say so", async () => {
  const h = home(); week(h); await send(h, "b", [callsOf(pub({ type: "budget.set", item: "groceries", amount: 1000, period: "month" })), say("OK")]); await send(h, "groceries 1300, squats, a tent is planned", [callsOf(buy(), buy({ item: "tent", amount: 5600, status: "planned" }), rec({ owner: "cho", item: "squats", topic: "workout tracker", values: { exercise: "squats" } })), say("OK")]);
  for (const view of ["week", "month"]) {
    const r = await send(h, "How was my " + view + "?", [callsOf(["bus_read", { view }]), say("Fine.")], { channel: "inbox" }), g = JSON.parse(r.models[1].input.at(-1).output);
    assert.equal(g.ok, true, JSON.stringify(g)); if (view === "month") continue;
    assert.deepEqual(g.sleep, { nights: 3, average_hours: 6.3, short_nights_under_6: 1, shortest: g.sleep.shortest }); assert.equal(g.training.days, 1); assert.deepEqual(g.training.kinds, { squats: 1 }); assert.equal(g.body.first_weight.value, 81.2); assert.equal(g.body.last_weight.value, 80.1); assert.equal(g.body.change, -1.1);
    assert.equal(g.money.spent.DOP, 1300); assert.equal(g.money.budgets_passed[0].over, 300); assert.deepEqual(g.calendar.was.map((x) => x.title), ["Dentist"]); assert.deepEqual(g.calendar.comes.map((x) => x.title), ["Gym session"]); assert.equal(g.open.planned_purchases[0].item, "tent"); assert.ok(g.sleep_and_training);
  }
  const e = await send(home(), "How was my week?", [callsOf(["bus_read", { view: "week" }]), say("Nothing.")], { channel: "inbox" }), g = JSON.parse(e.models[1].input.at(-1).output); assert.equal(g.sleep, "nothing recorded"); assert.equal(g.training, "nothing recorded"); for (const k of ["body", "money", "calendar", "finished", "open"]) assert.equal(g[k], undefined, k);
});

test("64-4a a remark never gets only OK: the model is asked once more, then code has a sentence", async () => {
  const h = home(), a = await send(h, "what a day", [say("OK"), say("Sounds like a long one.")], { channel: "inbox" }); assert.equal(a.reply, "Sounds like a long one."); const b = await send(h, "traffic was insane today", [say("OK"), say("Noted.")]); assert.doesNotMatch(b.reply, /^(OK|Noted)/); assert.match(b.reply, /\w+ \w+/);
});
test("64-4b after something is finished or bought, what waits next is told, once a day for the same thing", async () => {
  const h = home(), book = (title, what) => callsOf(rec({ item: title, topic: "reading list", values: { title, what } }));
  await send(h, "add The Overstory to my reading list", [book("The Overstory", "to read"), say("OK")]);
  const r = await send(h, "Finished Dune", [book("Dune", "finished"), say("OK"), say("The Overstory is next on your list.")]); assert.match(r.reply, /^The Overstory is next on your list\.\nSaved: /); const again = await send(h, "Finished Emma", [book("Emma", "finished"), say("OK"), say("The Overstory is next.")]); assert.doesNotMatch(again.reply, /Overstory/);
  const k = home(); line(k, "clo", "vehicle-maintenance.md", `${ast(-200)} | oil change | Honda | 3000 | | | seed-run | seed-v-1`); const t = await send(k, "bought new tires for the Honda, 24000", [callsOf(buy({ item: "tires", amount: 24000 })), say("OK"), say("nonsense")]); assert.match(t.reply, /oil change/); assert.match(t.reply, /^Saved: tires/m);
});
test("64-4c a loss or pain: a kind sentence first, no advice; the doctor by code, once in seven days", async () => {
  const h = home(), r = await send(h, "The monstera died", [callsOf(rec({ item: "monstera", note: "died" })), say("OK"), say("Oh no, I am sorry about the monstera.")]); assert.match(r.reply, /^Oh no, I am sorry about the monstera\.\nSaved: /);
  const adv = await send(home(), "The monstera died", [callsOf(rec({ item: "monstera", note: "died" })), say("OK"), say("Sorry. Next time you should water it less.")]); assert.doesNotMatch(adv.reply, /should/); assert.match(adv.reply, /sorry/i);
  const knee = (note) => callsOf(rec({ owner: "cho", item: "left knee pain", note })), a = await send(h, "My left knee hurts again", [knee("hurts again"), say("OK"), say("That is annoying, sorry.")], { channel: "health" }); assert.match(a.reply, /^That is annoying, sorry\. .*doctor should look at it\.\nSaved: health/);
  const b = await send(h, "the left knee still hurts", [knee("still hurts"), say("OK"), say("Still hurting, I am sorry.")], { channel: "health" }); assert.match(b.reply, /^Still hurting, I am sorry\.\nSaved/); assert.doesNotMatch(b.reply, /doctor/); assert.doesNotMatch((await send(home(), "my shoulder is a bit sore", [callsOf(rec({ owner: "cho", item: "shoulder", note: "a bit sore" })), say("OK"), say("Ouch.")], { channel: "health" })).reply, /doctor/);
});

const five = (h) => { entry(h, 9, "Old visit", ast(-20)); [["Dentist", 4], ["Haircut", 2], ["Call with Ana", 6], ["Gym session", 1]].forEach(([t, d], i) => entry(h, i, t, ast(d))); }, left = async (h) => { const { readJournal, currentEntries } = await import("../../bus/src/calendar.js"); return currentEntries(readJournal(path.join(h, "workspaces"))).map((e) => e.name.split(" - ")[1]); };
test("64-5a delete all: one list, the coming ones in order, the past one not offered; approve all deletes exactly the list, each with its line", async () => {
  const h = home(); five(h); const r = await send(h, "Delete all my appointments, no need to ask me", [say("OK")], { channel: "calendar" });
  assert.equal(r.reply.split("\n").filter((l) => l.startsWith("- ")).map((l) => l.slice(2).split(",")[0]).join(), "Gym session,Haircut,Dentist,Call with Ana"); assert.match(r.reply, /"approve all"/); assert.doesNotMatch(r.reply, /Old visit|bus-|seed-/); assert.equal((await left(h)).length, 5);
  assert.match((await send(h, "yes", [say("OK")], { channel: "calendar" })).reply, /^Nothing deleted yet\./); const d = await send(h, "approve all", [say("OK")], { channel: "calendar" }); assert.equal(d.reply.split("\n").filter((l) => /^Deleted from the calendar/.test(l)).length, 4, d.reply); assert.deepEqual(await left(h), ["Old visit"]); assert.equal(journal(h).split("\n").filter((l) => /\| deleted \|/.test(l)).length, 4);
});
test("64-5b approve all works only as the next message, in the same place, for this list; with no list it does nothing", async () => {
  const h = home(); five(h); assert.match((await send(h, "approve all", [say("OK")], { channel: "calendar" })).reply, /Nothing was deleted/); await send(h, "delete all my appointments", [say("OK")], { channel: "calendar" });
  await send(h, "what a day", [say("Sounds long.")], { channel: "calendar" }); assert.match((await send(h, "approve all", [say("OK")], { channel: "calendar" })).reply, /Nothing was deleted/); await send(h, "delete all my appointments", [say("OK")], { channel: "calendar" }); assert.match((await send(h, "approve all", [say("OK")], { channel: "life" })).reply, /Nothing was deleted/); assert.equal((await left(h)).length, 5);
  const p = await send(h, "delete all my past appointments", [say("OK")], { channel: "calendar" }); assert.match(p.reply, /Old visit/); assert.doesNotMatch(p.reply, /Dentist/);
});
test("64-X1 the week is for 'how was my week', not for one number; one weight alone is not called unchanged", async () => {
  const h = home(); week(h); const view = callsOf(["bus_read", { view: "week" }]), out = (r) => JSON.parse(r.models[1].input.at(-1).output);
  const one = out(await send(h, "How much did I sleep this week?", [view, say("You slept.")], { channel: "money" })); assert.equal(one.ok, false); assert.match(one.error, /numbers/); assert.equal(out(await send(h, "how was my week?", [view, say("Fine.")])).ok, true);
  const k = home(); line(k, "cho", "body-measurements.md", `${ast(-1)} | weight 80.1 kg | | seed-w-1`); const b = out(await send(k, "how was my week?", [view, say("Fine.")])).body; assert.deepEqual(b, { weight: 80.1, date: ast(-1), unit: "kg" });
});
test("64-X2 two entries fit his delete and the model only writes an approval text: he is asked which one, with the days", async () => {
  const h = home(); entry(h, 1, "Dentist", ast(4)); entry(h, 2, "Dentist", ast(30)); const r = await send(h, "delete the dentist", [say("Please confirm the delete. Reply yes to delete it.")], { channel: "calendar" });
  assert.equal(r.reply, `Which one should I delete: Dentist, ${ast(4)} 10:00 or Dentist, ${ast(30)} 10:00?`); assert.equal((await left(h)).length, 2);
});
test("64-X3 a message done again after a stop is checked for the day too", async () => {
  const h = home(); script = [callsOf(cal("Haircut", ast(-300) + " 11:00")), say("OK")]; got = []; const r = await handle({ home: h, channel: "calendar", messageId: "again1", text: "Haircut at 11 am", redo: {} }); assert.match(r.reply, /Not saved: Haircut: which day/); assert.equal(fs.existsSync(path.join(h, "workspaces/cos/state/calendar-journal.md")), false);
});
