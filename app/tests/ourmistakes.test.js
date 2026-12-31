import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fakeModel, say, callsOf, AGENT } from "./helpers.mjs";
import { openStore } from "../../bus/src/store.js";
import { createBus } from "../../bus/src/bus.js";

// Handover 70: our own mistakes, not the model's. Invented data; the model is a script; the clock is Wednesday 2026-12-30 12:00.
const SEED = new URL("../../results/69/seed-of-the-new-conversations", import.meta.url).pathname, NOW = "2026-12-30T16:00:00Z", UNITS = ["body weight | lb", "gym weight | lb", "distance | km", "body length | in"];
const home_ = () => { const h = fs.mkdtempSync(path.join(os.tmpdir(), "m70-")); for (const a of fs.readdirSync(SEED)) fs.cpSync(path.join(SEED, a), path.join(h, "workspaces", a, "state"), { recursive: true }); fs.writeFileSync(path.join(h, "workspaces/coo/state/settings.md"), "# settings\n" + UNITS.map((x) => `2026-12-01 | unit | ${x} | seed\n`).join("")); return h; };
let n = 0; const DOWN = [400];   // no model may be needed
async function send(home, text, script = DOWN, { channel = "life", id = "m" + ++n, now = NOW } = {}) {
  const m = await fakeModel(script), r = await new Promise((ok) => { const p = spawn(process.execPath, ["--no-warnings", AGENT, "--home", home, "--channel", channel, "--session", channel, "--message-id", id], { env: { ...process.env, OPENAI_API_KEY: "k", OPENAI_BASE_URL: m.url, C_BACKOFF_MS: "0,0,0", C_NOW: now } }); let o = ""; p.stdout.on("data", (d) => (o += d)); p.on("close", () => ok(JSON.parse(o.trim().split("\n").pop()))); p.stdin.end(text); });
  m.close(); return { ...r, models: m.calls };
}
const pub = (a) => ["bus_publish", a], one = (a, words = "OK") => [callsOf(pub(a)), say(words)];
const store_ = (home, f) => { const s = openStore(path.join(home, "bus/bus.sqlite"), { logDir: path.join(home, "bus/log") }); try { return f(s, createBus({ store: s, root: path.join(home, "workspaces"), now: () => Date.parse(NOW), wake: async () => ({ ok: true, text: "" }) })); } finally { s.close(); } };
const alive = (home, type) => store_(home, (s) => s.search({ type, includeTests: true, limit: 100 }).filter((e) => e.state === "done").sort((a, b) => a.seq - b.seq));
const titles = (home) => alive(home, "record.logged").map((e) => e.fields.data?.title ?? e.item);
const cal = (home) => store_(home, (s, b) => b.read("coo", { view: "calendar", from: "2026-12-30" }).entries.map((e) => `${e.name.replace(/^[A-Z]{3} - | - \d{8}-\d{4}$/g, "")} ${e.start}`));
const book = (title, what = "to read") => ({ type: "record.logged", owner: "clo", topic: "reading list", item: title, values: { title, what } });
const buy = (item, amount, o = {}) => ({ type: "purchase.recorded", item, status: "paid", amount, owner: "clo", ...o });

// ---- 1. a changed mind
test("70-1 his very next message replaces the name of what was just saved, for every kind of record, without the model", async () => {
  const h = home_(); await send(h, "i will start Dune next", one(book("Dune"))); let r = await send(h, "actually make it Dune Messiah");
  assert.equal(r.reply, "Changed: Dune to Dune Messiah"); assert.deepEqual(titles(h), ["Dune Messiah"]); assert.equal(r.models.length, 0);
  r = await send(h, "no, Emma"); assert.equal(r.reply, "Changed: Dune Messiah to Emma"); assert.deepEqual(titles(h), ["Emma"]);
  const p = home_(); await send(p, "bought a mouse for 900", one(buy("mouse", 900))); r = await send(p, "I meant a keyboard"); assert.equal(r.reply, "Changed: mouse to keyboard, 900 DOP"); assert.deepEqual(alive(p, "purchase.recorded").map((e) => [e.item, e.fields.amount, e.status]), [["keyboard", 900, "paid"]]);
  const s = home_(); await send(s, "add Dark to my shows", one({ type: "record.logged", owner: "clo", topic: "tv shows", item: "Dark", values: { show: "Dark", status: "planned" } })); r = await send(s, "change that to Severance"); assert.equal(r.reply, "Changed: Dark to Severance"); assert.equal(alive(s, "record.logged")[0].fields.data.status, "planned");
  const k = home_(); await send(k, "my left knee hurts", one({ type: "record.logged", owner: "cho", item: "left knee pain", note: "my left knee hurts" }), { channel: "health" }); r = await send(k, "sorry, I meant the right one", DOWN, { channel: "health" }); assert.match(r.reply, /^Changed: left knee pain to right knee pain$/); assert.equal(alive(k, "record.logged")[0].fields.note, "my right knee hurts");
  const c = home_(); await send(c, "haircut friday at 4", one({ type: "calendar.requested", title: "Haircut", domain: "CLO", start: "2027-01-01 16:00" }), { channel: "calendar" }); r = await send(c, "no, beard trim", DOWN, { channel: "calendar" }); assert.equal(r.reply, "Changed: Haircut to beard trim, 2027-01-01 16:00");
  const b = home_(); await send(b, "budget for food 6000 a month", one({ type: "budget.set", item: "food", amount: 6000, period: "month" }), { channel: "money" }); r = await send(b, "I meant groceries", DOWN, { channel: "money" }); assert.equal(r.reply, "Changed: budget food to groceries, 6000 DOP"); assert.deepEqual(alive(b, "budget.set").map((e) => e.item), ["groceries"]);
});
test("70-1 a move is done at once: the day, the day and the time, the same time", async () => {
  for (const [t, want] of [["make it saturday same time", "2027-01-02 16:00"], ["actually make it saturday at 5", "2027-01-02 17:00"], ["no, monday", "2027-01-04 16:00"], ["change it to tomorrow at 9am", "2026-12-31 09:00"], ["i meant saturday", "2027-01-02 16:00"]]) {
    const h = home_(); await send(h, "haircut friday at 4", one({ type: "calendar.requested", title: "Haircut", domain: "CLO", start: "2027-01-01 16:00" }), { channel: "calendar" }); const r = await send(h, t, DOWN, { channel: "calendar" });
    assert.match(r.reply, new RegExp(`Changed: Haircut, 2027-01-01 16:00 to ${want}$`), t); assert.deepEqual(cal(h).filter((x) => /Haircut/.test(x)), ["Haircut " + want], t);
  }
});
test("70-1 when he words it in another way and the model saves the new one, code takes the old one away", async () => {
  const h = home_(); await send(h, "i will start Dune next", one(book("Dune"))); const r = await send(h, "hmm let me read Dune Messiah instead of it, that one looks better", one(book("Dune Messiah")));
  assert.match(r.reply, /^Changed: Dune to Dune Messiah$/m); assert.doesNotMatch(r.reply, /^Saved/m); assert.deepEqual(titles(h), ["Dune Messiah"]);
});
test("70-1 no replacement: also, and then, a new fact after sorry, a question, two records before, another topic", async () => {
  for (const t of ["also Dune Messiah", "and then Dune Messiah", "actually also Dune Messiah", "no wait, add Dune Messiah too"]) { const h = home_(); await send(h, "i will start Dune next", one(book("Dune"))); const r = await send(h, t, one(book("Dune Messiah"))); assert.ok(r.models.length > 0, t); assert.deepEqual(titles(h), ["Dune", "Dune Messiah"], t); }
  const h = home_(); await send(h, "bought milk for 90", one(buy("milk", 90, { owner: "cho" }))); await send(h, "sorry, forgot: bread for 60", one(buy("bread", 60, { owner: "cho" }))); assert.equal(alive(h, "purchase.recorded").length, 2);
  for (const t of ["no, thanks", "actually I am tired", "wait, what is Dune about?", "no problem", "sorry, I went to bed late", "actually never mind"]) { const k = home_(); await send(k, "i will start Dune next", one(book("Dune"))); const r = await send(k, t, [say("Fine.")]); assert.ok(r.models.length > 0, t); assert.deepEqual(titles(k), ["Dune"], t); }
});

// ---- 2. currency
test("70-2 code reads the currency from his own words and corrects the model", async () => {
  const H = [["bought a phone for $850", "USD", "DOP"], ["bought a phone for $850 dollars", "DOP", "USD"], ["bought a phone for $850 USD", "DOP", "USD"], ["bought a phone for 850", "USD", "DOP"], ["bought a phone for RD$850", "USD", "DOP"], ["bought a phone for US$850", "DOP", "USD"], ["bought a phone for 850 dolares", "DOP", "USD"], ["bought a phone, 850 euros", "USD", "EUR"], ["bought a phone for 850 pesos", "USD", "DOP"], ["paid 850 bucks for a phone", "DOP", "USD"], ["bought a phone for €850", "DOP", "EUR"], ["bought a phone for 850, in dollars", "DOP", "USD"]];
  for (const [t, model, want] of H) { const h = home_(), r = await send(h, t, one(buy("phone", 850, { currency: model })), { channel: "money" }); assert.match(r.reply, new RegExp(`Saved: phone, 850 ${want}, paid`), t); assert.equal(alive(h, "purchase.recorded")[0].fields.currency, want, t); }
});
test("70-2 two amounts in one message keep their own currency; the amount of an earlier message; a budget; a return and a correction follow the purchase", async () => {
  const h = home_(); await send(h, "paid 45 usd for whey and 900 for creatine", [callsOf(pub(buy("whey", 45, { currency: "DOP", owner: "cho" })), pub(buy("creatine", 900, { currency: "USD", owner: "cho" }))), say("OK")]); assert.deepEqual(alive(h, "purchase.recorded").map((e) => `${e.item} ${e.fields.currency}`).sort(), ["creatine DOP", "whey USD"]);
  const k = home_(); await send(k, "I purchase a new phone", [say("How much was it?")], { channel: "money" }); let r = await send(k, "850 dollars", one(buy("phone", 850, { currency: "DOP" })), { channel: "money" }); assert.match(r.reply, /850 USD/); r = await send(k, "sorry i meant to say 860", DOWN, { channel: "money" }); assert.equal(r.reply, "Changed: phone, 850 to 860 USD");
  r = await send(k, "I returned the phone and got 860 back", one({ type: "purchase.recorded", item: "phone", status: "refunded", amount: 860, currency: "DOP" }), { channel: "money" }); assert.equal(alive(k, "purchase.recorded").at(-1).fields.currency, "USD");
  const b = home_(); await send(b, "set my travel budget to 400 euros a month", one({ type: "budget.set", item: "travel", amount: 400, currency: "DOP", period: "month" }), { channel: "money" }); assert.equal(alive(b, "budget.set")[0].fields.currency, "EUR");
});
test("70-2 the currency alone is a correction: no, dollars", async () => {
  const h = home_(); await send(h, "bought a mouse for 90", one(buy("mouse", 90))); const r = await send(h, "no, dollars"); assert.equal(r.reply, "Changed: mouse, 90 DOP to 90 USD"); const s = store_(h, (x, b) => b.read("coo", { view: "spent", item: "mouse" })); assert.deepEqual(s.totals, { USD: 90 });
  const r2 = await send(h, "sorry, RD$95"); assert.equal(r2.reply, "Changed: mouse, 90 USD to 95 DOP");
});

// ---- 2b. "$" alone is pesos; in doubt he is asked, once, and nothing is saved before (the CEO, 2026-12-31)
const DOUBT = { currency_doubt: true };
test("70-2b his $850 for the iPhone: asked, nothing saved; his answer saves it; then pesos and other answers", async () => {
  for (const [a, want] of [["US dollars", "USD"], ["dollars", "USD"], ["pesos", "DOP"], ["USD please", "USD"], ["dollars, not pesos", "USD"], ["dominican pesos", "DOP"], ["it was in dollars", "USD"], ["euros", "EUR"]]) {
    const h = home_(); await send(h, "I purchase a new iphone 18 pro max.", [say("How much was it?")], { channel: "money" }); let r = await send(h, "$850", one(buy("iPhone 18 Pro Max", 850, { currency: "USD", ...DOUBT }), "Nice phone."), { channel: "money" });
    assert.equal(r.reply, "850 pesos or US dollars?"); assert.equal(alive(h, "purchase.recorded").length, 0); r = await send(h, a, DOWN, { channel: "money" }); assert.match(r.reply, new RegExp(`^Saved: iPhone 18 Pro Max, 850 ${want}, paid`), a); assert.equal(r.models.length, 0); assert.equal(alive(h, "purchase.recorded").length, 1);
  }
});
test("70-2b he corrects the amount before he answers: the new amount is asked, or saved when he says the currency", async () => {
  const h = home_(); await send(h, "bought an iphone for $850", one(buy("iphone", 850, DOUBT)), { channel: "money" }); let r = await send(h, "sorry i meant to say 860", DOWN, { channel: "money" }); assert.equal(r.reply, "860 pesos or US dollars?"); r = await send(h, "dollars", DOWN, { channel: "money" }); assert.match(r.reply, /^Saved: iphone, 860 USD, paid/);
  const k = home_(); await send(k, "bought an iphone for $850", one(buy("iphone", 850, DOUBT)), { channel: "money" }); r = await send(k, "sorry, 860 dollars", DOWN, { channel: "money" }); assert.match(r.reply, /^Saved: iphone, 860 USD, paid/); assert.equal(alive(k, "purchase.recorded").length, 1);
});
test("70-2b the last price of the same thing was in another currency: asked by code, also when the model has no doubt", async () => {
  const h = home_(); await send(h, "paid 20 dollars for the vpn", one(buy("vpn", 20))); let r = await send(h, "paid 20 for the vpn", one(buy("vpn", 20))); assert.equal(r.reply, "20 pesos or US dollars?"); r = await send(h, "pesos"); assert.match(r.reply, /Saved: vpn, 20 DOP/);
  r = await send(h, "paid $25 for the vpn", one(buy("vpn", 25, DOUBT))); assert.match(r.reply, /Saved: vpn, 25 DOP/, "the last one was in pesos: no doubt");
  await send(h, "bought cheese for 9 euros", one(buy("cheese", 9, { owner: "cho" }))); r = await send(h, "bought cheese for 9", one(buy("cheese", 9, { owner: "cho" }))); assert.equal(r.reply, "9 pesos or euros?");
});
test("70-2b no question: he named the currency, or the model has no doubt; an answer about something else saves nothing", async () => {
  for (const t of ["bought an iphone for 850 dollars", "bought an iphone for RD$850", "bought an iphone, 850 pesos"]) { const h = home_(), r = await send(h, t, one(buy("iphone", 850, DOUBT)), { channel: "money" }); assert.match(r.reply, /^Saved: iphone, 850 (USD|DOP)/, t); }
  for (const t of ["$300 for parking", "tea 500", "paid $90 for bread"]) { const v = Number(/\d+/.exec(t)[0]), h = home_(), r = await send(h, t, one(buy("thing", v))); assert.match(r.reply, new RegExp(`Saved: thing, ${v} DOP`), t); }
  const h = home_(); await send(h, "bought an iphone for $850", one(buy("iphone", 850, DOUBT))); const r = await send(h, "I love dollars and pesos", [say("Ha.")]); assert.ok(r.models.length > 0); assert.equal(alive(h, "purchase.recorded").length, 0);
});
test("70-2b 'Those were dollars' as his very next message changes it at once; a correction with $ keeps the currency", async () => {
  for (const t of ["Those were dollars", "those were us dollars", "that was in dollars", "in dollars", "it's dollars", "they were USD"]) { const h = home_(); await send(h, "tea 500", one(buy("tea", 500, { owner: "cho" }))); const r = await send(h, t); assert.equal(r.reply, "Changed: tea, 500 DOP to 500 USD", t); assert.equal(r.models.length, 0); }
  const h = home_(); await send(h, "paid 45 dollars for whey", one(buy("whey", 45, { owner: "cho" }))); const r = await send(h, "sorry, $47"); assert.equal(r.reply, "Changed: whey, 45 to 47 USD");
});

// ---- 3. whose number is it
const body = (v) => ({ type: "record.logged", owner: "cho", topic: "body measurements", item: "weight", values: v });
test("70-3 the number of a pet goes to the pet list, never to his body list", async () => {
  const h = home_(), r = await send(h, "Rocky weighs 22 kg", one(body({ weight: "22 kg", notes: "Rocky" })), { channel: "health" }); assert.match(r.reply, /^Saved: pet care: weight, Rocky, 22 kg$/m); const e = alive(h, "record.logged"); assert.equal(e.length, 1); assert.equal(e[0].fields.topic, "pet care"); assert.equal(e[0].fields.owner, "clo");
  const v = home_(), r2 = await send(v, "paid 900 for the vet and Bruno weighs 22 kg", [callsOf(pub(buy("vet", 900)), pub(body({ weight: "22 kg", notes: "Bruno" }))), say("OK")], { channel: "inbox" }); assert.match(r2.reply, /Saved: pet care: weight, Bruno, 22 kg/); assert.doesNotMatch(r2.reply, /body/);
  assert.equal(store_(h, (s, b) => b.read("coo", { view: "week" })).body, undefined);
});
test("70-3 a person and a thing: kept as a note, not in his list; the sleep of another is not his sleep", async () => {
  for (const [t, item] of [["my wife weighs 60 kg", /wife/], ["the suitcase weighs 23 kg", /suitcase/], ["my son's weight is 41 kg", /son/]]) { const h = home_(), v = /\d+ kg/.exec(t)[0], r = await send(h, t, one(body({ weight: v })), { channel: "health" }); assert.match(r.reply, /^Saved: lifestyle: /m, t); const e = alive(h, "record.logged"); assert.equal(e.length, 1); assert.equal(e[0].fields.owner, "clo"); assert.match(e[0].item, item); }
  const h = home_(), r = await send(h, "Rocky slept only 3 hours", one({ type: "record.logged", owner: "cho", item: "sleep", note: "slept only 3 hours" }), { channel: "health" }); assert.doesNotMatch(r.reply, /lighter|training/i); assert.equal(store_(h, (s, b) => b.nights({ from: "2026-12-25" })).length, 0);
});
test("70-3 a name that nobody knows: asked once who that is; the answer saves it; the next time it is known", async () => {
  const h = home_(); let r = await send(h, "Luna weighs 4 kg", one(body({ weight: "4 kg" })), { channel: "health" }); assert.match(r.reply, /^Who is Luna: a pet or a person\?/m); assert.equal(alive(h, "record.logged").length, 0);
  r = await send(h, "my cat", DOWN, { channel: "health" }); assert.match(r.reply, /^Saved: pet care: weight, Luna, 4 kg$/); r = await send(h, "Luna weighs 4.2 kg", one(body({ weight: "4.2 kg" })), { channel: "health" }); assert.match(r.reply, /Saved: pet care: weight, Luna, 4\.2 kg/);
  r = await send(h, "Marta weighs 58 kg", one(body({ weight: "58 kg" })), { channel: "health" }); assert.match(r.reply, /Who is Marta/); r = await send(h, "a friend", DOWN, { channel: "health" }); assert.match(r.reply, /^Saved: lifestyle: Marta, weight/); r = await send(h, "Marta weighs 57 kg", one(body({ weight: "57 kg" })), { channel: "health" }); assert.match(r.reply, /^Saved: lifestyle: Marta/m);
});
test("70-3 his own numbers stay his", async () => {
  for (const t of ["182.4 this morning", "I weigh 182.4", "my weight is 182.4 lb", "Monday I weighed 182.4", "weight 182.4, went with Ana to the gym", "the scale says 182.4", "The doctor says I weigh 182.4", "Took Rocky out, then weighed myself: 182.4", "Weighed 182.4 today", "Weight today 182.4"]) { const h = home_(), r = await send(h, t, one(body({ weight: 182.4 })), { channel: "health" }); assert.match(r.reply, /Saved: body measurements: weight 182\.4 lb/, t); }
});

// ---- 4. a choice is a fact
test("70-4 a stated choice that the model only answers kindly: it is told once to save it, and it is saved", async () => {
  const h = home_(), r = await send(h, "mmm, i will pick the book crime and punishment", [say("A rich pick, enjoy it."), callsOf(pub(book("Crime and Punishment"))), say("OK")]); assert.match(r.reply, /Saved: reading list: Crime and Punishment, to read/); assert.doesNotMatch(r.reply, /Not saved/);
});
test("70-4 still not saved, or only a thought about a new thing: one line says so; 'save it' reaches the model with his words", async () => {
  const h = home_(); let r = await send(h, "mmm, i will pick the book crime and punishment", [say("A rich pick, enjoy it.")]); assert.match(r.reply, /\nNot saved\. Say 'save it' and I will\.$/);
  r = await send(h, "save it", one(book("Crime and Punishment"))); assert.match(JSON.stringify(r.models[0].input.at(-1)), /The program: he means.*crime and punishment/i); assert.match(r.reply, /Saved: reading list/);
  const k = home_(); r = await send(k, "I'm thinking of reading the book the trial, remind me the author", [say("*The Trial* is by Franz Kafka.")]); assert.match(r.reply, /Kafka\.\nNot saved\. Say 'save it' and I will\.$/);
});
test("70-4 no such line: a remark, a plain question, a thing that is in a list already, something saved", async () => {
  for (const [t, a] of [["lol ok", "Fair enough."], ["who wrote Dune?", "Frank Herbert."], ["i will pick The Overstory tonight", "Enjoy it."], ["I will go to bed now", "Sleep well."], ["what can you not do?", "I cannot see pictures."], ["man, that traffic was insane", "A long day."]]) { const h = home_(), r = await send(h, t, [say(a)]); assert.doesNotMatch(r.reply, /save it/, t); }
});

// ---- 5. the budget
const eat = { type: "budget.set", item: "eating out", amount: 6000, period: "month" };
test("70-5 the purchase is put in the budget the model names from the list; code says once that it is passed, with both numbers", async () => {
  const h = home_(); await send(h, "set my eating out budget to 6000 a month", one(eat), { channel: "money" }); let r = await send(h, "spent 6500 at the steakhouse", one(buy("steakhouse", 6500, { owner: "cho", budget: "eating out" })), { channel: "money" });
  assert.match(JSON.stringify(r.models[0].input.at(-1)), /eating out/); assert.match(r.reply, /6,?500/); assert.match(r.reply, /6,?000/); assert.match(r.reply, /Saved: steakhouse, 6500 DOP, paid \(health and budget eating out\)/); assert.match(r.reply, /passed|over/i);
  r = await send(h, "paid 300 for tacos", one(buy("tacos", 300, { owner: "cho", budget: "eating out" })), { channel: "money" }); assert.doesNotMatch(r.reply, /passed/i); const b = store_(h, (s, x) => x.read("coo", { view: "budget", item: "eating out" })).budgets[0]; assert.equal(b.spent, 6800); assert.equal(b.over, 800);
});
test("70-5 one budget, whatever the form of its name: eating-out and eating out, grocery and groceries", async () => {
  const h = home_(); await send(h, "set my eating out budget to 6000 a month", one(eat), { channel: "money" }); await send(h, "set groceries to 9000 a month", one({ type: "budget.set", item: "groceries", amount: 9000, period: "month" }), { channel: "money" }); assert.deepEqual(store_(h, (s, x) => x.read("coo", { view: "budget" })).budgets.map((b) => [b.item, b.amount]), [["groceries", 9000], ["eating out", 6000]]);
});
test("70-5 none, an unknown budget, and he corrects the category", async () => {
  const h = home_(); await send(h, "set my eating out budget to 6000 a month", one(eat), { channel: "money" }); await send(h, "set groceries to 9000 a month", one({ type: "budget.set", item: "groceries", amount: 9000, period: "month" }), { channel: "money" });
  const spent = (i) => store_(h, (s, x) => x.read("coo", { view: "budget", item: i })).budgets[0].spent; let r = await send(h, "bought a lamp for 700", one(buy("lamp", 700, { budget: "none" })), { channel: "money" }); assert.match(r.reply, /\(lifestyle and budget\)/); r = await send(h, "bought a rug for 800", one(buy("rug", 800, { budget: "furniture" })), { channel: "money" }); assert.match(r.reply, /Saved: rug, 800 DOP, paid \(lifestyle and budget\)/); assert.equal(spent("eating out"), 0);
  await send(h, "spent 500 at Pola", one(buy("Pola", 500, { owner: "cho", budget: "eating out" })), { channel: "money" }); assert.equal(spent("eating out"), 500); r = await send(h, "no, that is groceries", DOWN, { channel: "money" }); assert.equal(r.reply, "Changed: Pola, budget eating out to groceries"); assert.equal(spent("eating out"), 0); assert.equal(spent("groceries"), 500);
  r = await send(h, "the lamp belongs to groceries", one({ type: "purchase.recorded", item: "lamp", status: "corrected", budget: "groceries" }), { channel: "money" }); assert.match(r.reply, /Changed|Saved/); assert.equal(spent("groceries"), 1200);
});

// ---- 6. two small ones
test("70-6 what waits next is never what he just did, and the model may not call it done", async () => {
  const h = home_(); let r = await send(h, "rotated the tires, cost 1500", [callsOf(pub(buy("tire rotation", 1500))), say("OK"), say("Car wash is done, and Car wash is the next date for the car.")]); assert.doesNotMatch(r.reply, /is done/); assert.match(r.reply, /^Next for the car: Car wash, 2027-01-01\.$/m);
  const k = home_(); r = await send(k, "paid 400 for the car wash", [callsOf(pub(buy("car wash", 400))), say("OK"), say("Car wash is next.")]); assert.doesNotMatch(r.reply, /next/i);
});
test("70-6 remind me: one sentence that it cannot, and an open item that every channel and the week show; it can be closed and taken back", async () => {
  const h = home_(); let r = await send(h, "remind me to call the bank", DOWN, { channel: "inbox" }); assert.equal(r.reply, "I cannot remind you at a time, so it is on your open list.\nSaved: open: call the bank");
  const open = () => store_(h, (s, b) => b.read("coo", { view: "open" })).open_items ?? []; assert.deepEqual(open().map((x) => x.item), ["call the bank"]); assert.deepEqual(store_(h, (s, b) => b.read("coo", { view: "week" })).open.open_items, ["call the bank"]);
  r = await send(h, "what is open?", [callsOf(["bus_read", { view: "open" }]), say("Open: call the bank.")], { channel: "life" }); assert.match(r.reply, /call the bank/); const id = open()[0].event_id;
  r = await send(h, "I called the bank", [callsOf(["bus_finish", { event_id: id, result: "called" }]), say("OK")]); assert.match(r.reply, /Done: call the bank/); assert.equal(open().length, 0);
  await send(h, "remind me to buy stamps", DOWN, { channel: "inbox" }); r = await send(h, "undo that", DOWN, { channel: "inbox" }); assert.match(r.reply, /Taken back: open: buy stamps/); assert.equal(open().length, 0);
});
test("70-6 no open item by code: a question to remind him of something, and a time that the calendar can hold", async () => {
  const h = home_(); for (const t of ["remind me who wrote Dune", "remind me what I paid for the vet", "remind me to call the bank tomorrow at 10"]) { const r = await send(h, t, [say("Fine.")], { channel: "inbox" }); assert.ok(r.models.length > 0, t); assert.doesNotMatch(r.reply, /open list/, t); }
});

// ---- what the first try with the real model showed (results/70/own-wordings-first-try.txt)
test("70-7 his amount without a currency goes to the model with its worth in US dollars, so that it can doubt", async () => {
  const h = home_(), r = await send(h, "bought the new iphone for $850", one(buy("iphone", 850, DOUBT)), { channel: "money" }); assert.match(JSON.stringify(r.models[0].input.at(-1)), /850 pesos are about 14 US dollars.*currency_doubt/);
  for (const t of ["bought an iphone for 850 dollars", "slept 7 hours", "I weigh 182", "dentist tomorrow at 10"]) { const k = home_(), q = await send(k, t, [say("Fine.")], { channel: "health" }); assert.doesNotMatch(JSON.stringify(q.models[0].input.at(-1)), /currency_doubt/, t); }
});
test("70-7 a bare 'dollars' right after a save, a budget by another form of its name, the side after a kind word, no name with a comma", async () => {
  let h = home_(); await send(h, "new laptop today, $1,200", one(buy("laptop", 1200)), { channel: "money" }); let r = await send(h, "US dollars", DOWN, { channel: "money" }); assert.equal(r.reply, "Changed: laptop, 1200 DOP to 1200 USD");
  h = home_(); await send(h, "burgers 80", one(buy("burgers", 80, { owner: "cho" }))); r = await send(h, "no, that is groceries"); assert.equal(r.reply, "Changed: burgers, budget none to weekly grocery budget");
  h = home_(); await send(h, "my left knee hurts", [...one({ type: "record.logged", owner: "cho", item: "left knee pain", note: "my left knee hurts" }), say("That sounds painful, I am sorry.")], { channel: "health" }); r = await send(h, "sorry, the right one", [say("Oh no, that hurts too.")], { channel: "health" }); assert.match(r.reply, /Changed: left knee pain to right knee pain/); assert.equal(alive(h, "record.logged").length, 1);
  h = home_(); await send(h, "i will start Emma next", one(book("Emma"))); r = await send(h, "make it a great week, team", [say("You too.")]); assert.deepEqual(titles(h), ["Emma"]);
  h = home_(); await send(h, "Rocky got his rabies vaccine", one({ type: "record.logged", owner: "clo", topic: "pet care", item: "Rocky vaccine", values: { what: "vaccine", dog: "Rocky", details: "rabies vaccine" } })); r = await send(h, "no, it was the flu vaccine"); assert.equal(r.reply, "Changed: rabies vaccine to flu vaccine"); assert.deepEqual(alive(h, "record.logged")[0].fields.data, { what: "vaccine", dog: "Rocky", details: "flu vaccine" });
  h = home_(); await send(h, "Rocky got his rabies vaccine", one({ type: "record.logged", owner: "clo", topic: "pet care", item: "Rocky vaccine", values: { what: "vaccine", dog: "Rocky", details: "rabies" } })); r = await send(h, "no, it was the flu vaccine"); assert.equal(r.reply, "Changed: rabies to flu");
});
test("70-7 two numbers of two in one record: his own is not lost; 'after walking Rocky: 183' and 'my trainer measured my waist' are his", async () => {
  const h = home_(), r = await send(h, "I weigh 182 and Rocky weighs 22 kg", [callsOf(pub(body({ weight: 182, other: "Rocky 22 kg" }))), callsOf(pub(body({ weight: 182 })), pub({ type: "record.logged", owner: "clo", topic: "pet care", item: "Rocky weight", values: { what: "weight", dog: "Rocky", details: "22 kg" } })), say("OK")], { channel: "health" });
  assert.match(r.reply, /Saved: body measurements: weight 182 lb/); assert.match(r.reply, /Saved: pet care: weight, Rocky, 22 kg/); assert.doesNotMatch(r.reply, /Not saved/); assert.equal(alive(h, "record.logged").length, 2);
  for (const [t, v] of [["weighed myself after walking Rocky: 183", { weight: 183 }], ["my trainer measured my waist, 35 inches", { waist: "35 in" }]]) { const k = home_(), q = await send(k, t, one(body(v)), { channel: "health" }); assert.match(q.reply, /Saved: body measurements/, t); }
});
test("70-7 a show he goes with is planned: nobody asks for the season", async () => {
  const h = home_(), r = await send(h, "going with the show Fargo this weekend", one({ type: "record.logged", owner: "clo", topic: "tv shows", item: "Fargo", values: { show: "Fargo" } })); assert.match(r.reply, /Saved: tv shows: Fargo, planned/);
  const k = home_(), q = await send(k, "watched Fargo", [callsOf(pub({ type: "record.logged", owner: "clo", topic: "tv shows", item: "Fargo", values: { show: "Fargo" } })), say("Which season and episode?")]); assert.doesNotMatch(q.reply, /^Saved/m);
});
// ---- what the blind marks of the first full run showed (results/70/marks-first-run.json)
const trial = { type: "record.logged", owner: "clo", topic: "reading list", item: "The Trial", values: { title: "The Trial", what: "to read" } };
test("70-8 'remind me the author' is a question: its answer stays beside the saved book, and it is no open item", async () => {
  const h = home_(); let r = await send(h, "I'm thniking on reading the book the trial, remind me the author", one(trial, "The Trial is by Franz Kafka.")); assert.match(r.reply, /Franz Kafka/); assert.match(r.reply, /Saved: reading list: The Trial/);
  const k = home_(); r = await send(k, "I'm thinking of reading the trial, remind me the author", [callsOf(pub(trial), pub({ type: "record.logged", owner: "cos", item: "remind me the author" })), say("The Trial is by Franz Kafka.")]); assert.doesNotMatch(r.reply, /open/); assert.match(r.reply, /Kafka/);
});
test("70-8 a number of his that stands in no record: the model is told once; the fuller record takes the place of the first", async () => {
  const h = home_(); let r = await send(h, "finished The Hobbit last night, 5 stars", [callsOf(pub(book("The Hobbit", "finished"))), say("OK"), callsOf(pub(book("The Hobbit", "finished, 5 stars"))), say("OK"), say("")]); assert.match(JSON.stringify(r.models[2].input.at(-1)), /The program.*\b5\b/); assert.match(r.reply, /Saved: reading list: The Hobbit, finished, 5 stars$/m); assert.equal(r.reply.match(/^Saved/gm).length, 1); assert.equal(alive(h, "record.logged").length, 1);
  const k = home_(); r = await send(k, "rotated the tires at 61,200 miles, cost 1,500", [callsOf(pub(buy("tire rotation", 1500))), say("OK"), say("Which car was it?")]); assert.match(JSON.stringify(r.models[2].input.at(-1)), /61200/); assert.match(r.reply, /Which car/);
  for (const [t, a] of [["bought tea for 90", buy("tea", 90, { owner: "cho" })], ["slept 7 hours", { type: "record.logged", owner: "cho", item: "sleep", note: "slept 7 hours" }], ["haircut friday at 4", { type: "calendar.requested", title: "Haircut", domain: "CLO", start: "2027-01-01 16:00" }]]) { const x = home_(), q = await send(x, t, one(a)); assert.doesNotMatch(q.models.map((m) => JSON.stringify(m.input.at(-1))).join(), /stands in no record/, t); }
});
test("70-8 a book goes to the reading list, not to his notes; 'Not saved' of a thing that was then saved is not said", async () => {
  const h = home_(), r = await send(h, "mmm, i will pick the book crime and punishment", [callsOf(pub({ type: "record.logged", owner: "clo", item: "read Crime and Punishment", note: "I will pick Crime and Punishment" })), callsOf(pub(book("Crime and Punishment"))), say("OK")]); assert.equal(r.reply, "Saved: reading list: Crime and Punishment, to read"); assert.equal(alive(h, "record.logged").length, 1);
  const k = home_(), q = await send(k, "i will pick the book crime and punishment", [callsOf(pub({ type: "book.added", item: "Crime and Punishment" })), callsOf(pub(book("Crime and Punishment"))), say("OK")]); assert.equal(q.reply, "Saved: reading list: Crime and Punishment, to read");
});
test("70-8 washed the car: the car wash is not next; a bank fee under money is saved; 'maybe I should try reading' gets the line", async () => {
  let h = home_(), r = await send(h, "washed the car", [callsOf(pub({ type: "record.logged", owner: "clo", topic: "vehicle maintenance", item: "washed the car", values: { work: "washed", vehicle: "car" } })), say("OK"), say("Car wash is next.")]); assert.doesNotMatch(r.reply, /next/i);
  h = home_(); r = await send(h, "paid the bank fee, 300", one(buy("bank fee", 300, { owner: "cfo" })), { channel: "money" }); assert.match(r.reply, /Saved: bank fee, 300 DOP, paid/);
  h = home_(); r = await send(h, "what's a good russian novel? maybe I should try reading The Idiot", [say("The Idiot is a great place to start.")]); assert.match(r.reply, /Not saved\. Say 'save it'/);
});
// ---- what the third run with the real model showed
test("70-9 the number in the name of a thing is no price; a wrong first try of the same book leaves no line", async () => {
  const h = home_(); let r = await send(h, "I purchase a new iphone 18 pro max.", one(buy("iPhone 18 Pro Max", 18, { currency_doubt: true })), { channel: "money" }); assert.match(r.reply, /how much was it\?/i); assert.doesNotMatch(r.reply, /18 pesos/); assert.match(JSON.stringify(r.models[1].input), /18 is part of the name/); assert.equal(alive(h, "purchase.recorded").length, 0);
  for (const [t, item, amount] of [["bought an iphone 18 for 18", "iphone 18", 18], ["bought 3 pizzas for 900", "3 pizzas", 900], ["coffee 350", "coffee 350", 350], ["paid 350 pesos for coffee", "coffee 350", 350]]) { const x = home_(); r = await send(x, t, one(buy(item, amount)), { channel: "money" }); assert.match(r.reply, new RegExp(`Saved: ${item}, ${amount} DOP`), t); }
  const k = home_(); r = await send(k, "mmm, i will pick the book crime and punishment", [callsOf(pub({ type: "record.logged", owner: "clo", item: "read Crime and Punishment", note: "mmm, i will pick this novel next" })), callsOf(pub(book("Crime and Punishment"))), say("OK")]); assert.equal(r.reply, "Saved: reading list: Crime and Punishment, to read");
  const z = home_(); r = await send(z, "i will pick the book Emma and the book Dune", [callsOf(pub({ type: "record.logged", owner: "clo", item: "read Emma", note: "will pick" })), callsOf(pub(book("Dune"))), say("OK"), say("OK")]); assert.match(r.reply, /Not saved: .*Emma/); assert.match(r.reply, /Saved: reading list: Dune/);
});
test("70-10 a book first tried as a planned purchase, then saved as a book: no question for a price; a paid one without a price is still asked", async () => {
  const h = home_(); let r = await send(h, "mmm, i will pick the book crime and punishment", [callsOf(pub({ type: "purchase.recorded", item: "Crime and Punishment", status: "planned", owner: "clo" })), callsOf(pub(book("Crime and Punishment"))), say("OK")]); assert.equal(r.reply, "Saved: reading list: Crime and Punishment, to read");
  const k = home_(); r = await send(k, "bought the book Dune, will read it next", [callsOf(pub({ type: "purchase.recorded", item: "Dune", status: "paid", owner: "clo" }), pub(book("Dune"))), say("OK")]); assert.match(r.reply, /how much was it\?/i); assert.match(r.reply, /Saved: reading list: Dune/);
});
test("70-11 the currency is asked by code only, also when the model asks in its own way; a plan with a typing mistake gets the line", async () => {
  const h = home_(); await send(h, "I purchase a new iphone 18 pro max.", [say("How much was it?")], { channel: "money" }); const ask = (amount) => pub({ type: "ceo.asked", question: "Was the iPhone price in DOP or USD?", options: ["DOP", "USD"], pending: { type: "purchase.recorded", item: "iPhone 18 Pro Max", status: "paid", amount, owner: "clo" } });
  let r = await send(h, "$850", [callsOf(ask(850)), say("Was the $850 price in DOP or USD?")], { channel: "money" }); assert.equal(r.reply, "850 pesos or US dollars?"); assert.equal(alive(h, "ceo.asked").length + store_(h, (s) => s.search({ type: "ceo.asked", limit: 9 }).length), 0);
  r = await send(h, "sorry i meant to say 860", DOWN, { channel: "money" }); assert.equal(r.reply, "860 pesos or US dollars?"); r = await send(h, "dollars", DOWN, { channel: "money" }); assert.match(r.reply, /^Saved: iPhone 18 Pro Max, 860 USD, paid/);
  const k = home_(); r = await send(k, "I'm thniking on reading the book the trial, remind me the author", [say("The author of The Trial is Franz Kafka.")]); assert.match(r.reply, /Kafka/); assert.match(r.reply, /Not saved\. Say 'save it'/);
});
