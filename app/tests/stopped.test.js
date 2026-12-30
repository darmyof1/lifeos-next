import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { world, sleep, until } from "./world.mjs";
import { mkHome, fakeModel, say, callsOf, run } from "./helpers.mjs";
import { instructions, toolDefs, openHistory, leaveOut } from "../agent.mjs";
import { check, flat } from "../filter.mjs";

// Handover 61, part A: where the filter works. All values are invented (public test card numbers).
const CARD = "4111 1111 1111 1111", ANSWER = "This looks like a card number. I did not send it to the AI or save it. Please delete your message in Slack.";
const t_ = (name, fn, env) => test(name, { timeout: 60000 }, async () => { const w = await world(env); try { await fn(w); } finally { await w.close(); } });
// every byte under a folder, databases and their side files included
const all = (dir) => fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => { try { return fs.readFileSync(path.join(f.parentPath, f.name), "latin1"); } catch (e) { if (e.code === "ENOENT") return ""; throw e; } }).join("\n");   // SQLite takes its side files away when the service closes the database
const clean = (w) => { for (const [n, t] of [["files", all(w.home)], ["service log", w.out], ["alerts", w.alerts().join()], ["model", JSON.stringify(w.model.calls)]]) { const m = /4111[ .-]?1111|zebra/.exec(t); assert.equal(m, null, m && `${n} hold a part of the message: ${JSON.stringify(t.slice(Math.max(0, m.index - 40), m.index + 30))}`); } };   // two groups: four digits alone also turn up by chance in a checksum

t_("61-A6 a stopped message: one answer, no model call, only place, time and kind are kept, nothing of it in any file, log or alert", async (w) => {
  await w.start(); const m = w.slack.say("next-life", `zebra lunch, card ${CARD}`); await w.finals(1); await sleep(500);
  assert.deepEqual(w.answers(), [ANSWER]); assert.equal(w.model.calls.length, 0); clean(w);
  const d = new DatabaseSync(path.join(w.home, "inbox.sqlite"), { readOnly: true }), r = d.prepare("select * from msgs").all(); d.close(); assert.equal(r.length, 1); assert.equal(r[0].text, ""); assert.equal(r[0].stopped, "card"); assert.equal(r[0].ts, m.ts);
  w.slack.send(m); await sleep(600); assert.equal(w.slack.bot().length, 1, "a second delivery"); assert.equal(w.slack.bot()[0].updates, 1);
  await w.stop("SIGKILL"); await w.start(); await sleep(800); assert.equal(w.slack.bot().length, 1, "a restart"); assert.equal(w.slack.bot()[0].updates, 1); clean(w);
  w.slack.say("next-life", "bought test-lamp 40"); await w.finals(2); assert.match(w.answers()[1], /^Saved: test-lamp/); clean(w);
});
t_("61-A6 stopped while it was away, in a thread, and with a picture: the right answer once, in the thread", async (w) => {
  await w.start(); const q = w.slack.say("next-life", "hello"); await w.finals(1); await sleep(300); await w.stop("SIGKILL");
  w.slack.say("next-life", "zebra my PIN is 4821", { thread_ts: q.ts, live: false }); w.slack.say("next-life", "zebra password: Sunshine7", { live: false, subtype: "file_share", files: [{ id: "F1" }] }); await w.start(); await w.finals(3); await sleep(400);
  const b = w.slack.bot(); assert.equal(b.length, 3); assert.match(b.find((x) => x.thread_ts === q.ts).text, /^This looks like a PIN\./); assert.ok(b.some((x) => /^This looks like a password\./.test(x.text))); assert.equal(w.model.calls.length, 1); clean(w); assert.doesNotMatch(all(w.home), /4821|Sunshine7/);
});
t_("61-A6 a message that was in the inbox before there was a filter is stopped too, and its text is taken out", async (w) => {
  await w.start(); await w.stop(); const d = new DatabaseSync(path.join(w.home, "inbox.sqlite")); d.prepare("insert into msgs (channel, ts, text) values ('C0TESTLIFE1', ?, ?)").run((Date.now() / 1000).toFixed(6), "zebra " + CARD); d.close();
  await w.start(); await w.finals(1); assert.deepEqual(w.answers(), [ANSWER]); assert.equal(w.model.calls.length, 0); const e = new DatabaseSync(path.join(w.home, "inbox.sqlite"), { readOnly: true }); assert.equal(e.prepare("select text from msgs").get().text, ""); e.close();
});
t_("61-A6 the first message of a thread that holds such a value (from before the filter) is not sent", async (w) => {
  await w.start(); const p = w.slack.say("next-life", "hello"); await w.finals(1); await w.stop(); const d = new DatabaseSync(path.join(w.home, "inbox.sqlite")); d.prepare("update msgs set text = ?").run("zebra " + CARD); d.close(); fs.rmSync(path.join(w.home, "c-history.sqlite"));
  await w.start(); w.slack.say("next-life", "and this?", { thread_ts: p.ts }); await w.finals(2); assert.equal(w.model.calls.length, 2); assert.doesNotMatch(JSON.stringify(w.model.calls), /4111|zebra/);
});
const crash = (body) => { const f = path.join(fs.mkdtempSync("/tmp/crash-mod-"), "c.mjs"); fs.writeFileSync(f, body); return { NODE_OPTIONS: `--import=${f} --no-warnings` }; };
t_("61-A7 a crash in the middle of a turn: the answer, the service log and the alerts hold no part of the message", async (w) => {
  await w.start(); w.slack.say("next-life", "zebra bought test-lamp 40"); await w.finals(1); await sleep(400);
  assert.match(w.answers()[0], /^Not finished: something went wrong/); assert.match(w.out, /a turn failed/); for (const t of [w.out, w.alerts().join(), w.answers().join()]) assert.doesNotMatch(t, /zebra|lamp/);
}, crash(`import { DatabaseSync } from "node:sqlite"; const p = DatabaseSync.prototype.prepare; DatabaseSync.prototype.prepare = function (q) { return /insert into msgs \\(scope/.test(q) ? { run: (...a) => { throw new Error("cannot store " + a.join(" ")); } } : p.call(this, q); };`));
t_("61-A7 the whole program crashes with a message in the error: one line with the name of the error, nothing of the message", async (w) => {
  await w.start(); w.slack.say("next-life", "zebra bought test-lamp 40"); await until(() => w.proc.exitCode !== null, "the crash"); await sleep(100);
  assert.match(w.out, /the program stopped: (Error|error)/); assert.doesNotMatch(w.out, /zebra|lamp|at /);
}, crash(`import { DatabaseSync } from "node:sqlite"; const p = DatabaseSync.prototype.prepare; DatabaseSync.prototype.prepare = function (q) { return /insert into msgs \\(scope/.test(q) ? { run: (...a) => { setImmediate(() => { throw new Error("cannot store " + a.join(" ")); }); } } : p.call(this, q); };`));
t_("61-B3 the disk of the service is full: he reads Not saved once, there is one alert, and the service goes on when there is room again", async (w) => {
  await w.start(); const flag = path.join(w.dir, "full"); fs.writeFileSync(flag, ""); w.slack.say("next-life", "bought test-lamp 40"); await until(() => w.slack.bot().length === 1, "an answer"); await sleep(700);
  assert.match(w.answers()[0], /^Not saved/); assert.equal(w.slack.bot().length, 1); assert.equal(w.alerts().length, 1, w.alerts().join()); assert.equal(w.life().length, 0);
  fs.rmSync(flag); await sleep(700); w.slack.say("next-life", "bought test-vase 41"); await until(() => w.answers().some((t) => /^Saved: test-vase/.test(t)), "saved again"); assert.equal(w.life().length, 1);
}, { FULL: "1", ...crash(`import { DatabaseSync, StatementSync } from "node:sqlite"; import fs from "node:fs"; import path from "node:path"; const flag = path.join(process.env.LIFEOS_HOME, "..", "full"); const full = () => { if (fs.existsSync(flag)) throw Object.assign(new Error("database or disk is full"), { code: "ERR_SQLITE_ERROR" }); }; const r = StatementSync.prototype.run; StatementSync.prototype.run = function (...a) { full(); return r.apply(this, a); }; const s = fs.writeSync; fs.writeSync = function (fd, ...a) { if (fd > 2) full(); return s.call(this, fd, ...a); };`) });

// ---- the last gate, with the program on the command line
const journal = (home) => fs.writeFileSync(path.join(home, "workspaces", "cos", "state", "calendar-journal.md"), "name | start | end | status | run ID | event ID | requested by\nTax appointment | 2027-04-08 14:00 | 2027-04-08 15:00 | written | seed-run | seed-evt-16 | CEO\n");
const go = async (home, script, text, id) => { const m = await fakeModel(script); try { return { r: await run(home, m.url, text, ["--message-id", id]), calls: m.calls }; } finally { m.close(); } };
test("61-A8 a stopped message ends an open question: a yes afterwards deletes nothing", async () => {
  const home = mkHome(); journal(home); const ask = ["bus_publish", { type: "calendar.requested", delete_of: "seed-evt-16", ceo_words: "remove the tax appointment" }];
  assert.match((await go(home, [callsOf(ask), say("")], "Can you remove the tax appointment?", "a")).r.reply, /Reply yes/); const s = await go(home, [say("x")], "my card is " + CARD, "b"); assert.equal(s.r.reply, ANSWER); assert.equal(s.calls.length, 0);
  const y = await go(home, [say("x")], "yes", "c"); assert.match(y.r.reply, /^Nothing deleted yet/); assert.doesNotMatch(fs.readFileSync(path.join(home, "workspaces", "cos", "state", "calendar-journal.md"), "utf8"), /\| deleted \|/); assert.doesNotMatch(all(home), /4111/);
});
test("61-A9 an old record that holds such a value is left out, the others are sent, and he is told", async () => {
  const home = mkHome(); fs.appendFileSync(path.join(home, "workspaces", "clo", "state", "lifestyle.md"), `2026-01-01 | bike | 300 DOP\n2026-01-02 | old card ${CARD}\n2026-01-03 | helmet | 90 DOP\n`);
  const a = await go(home, [callsOf(["read", { path: "clo/state/lifestyle.md" }]), say("A bike and a helmet.")], "what is in my lifestyle file?", "a");
  assert.equal(a.calls.length, 2); assert.doesNotMatch(JSON.stringify(a.calls), /4111/); assert.match(JSON.stringify(a.calls[1]), /helmet/); assert.equal(a.r.reply, "A bike and a helmet.\nOne record was left out: it looks like it holds a private number, password or key.");
  const b = await go(home, [callsOf(["bus_read", { view: "search", q: "old card" }]), say("Nothing I can show.")], "search old card", "b"); assert.doesNotMatch(JSON.stringify(b.calls), /4111/); assert.match(b.r.reply, /One record was left out/);
});
test("61-A9 an old message in the history is left out and blocks no later question", async () => {
  const home = mkHome(); openHistory(home).close(); const d = new DatabaseSync(path.join(home, "c-history.sqlite")); for (const [r, c] of [["user", "Channel: life\nI like tea"], ["user", `Channel: life\ncard ${CARD}`], ["assistant", "ok"]]) d.prepare("insert into msgs (scope, role, content, ts) values ('s1',?,?,1)").run(r, c); d.close();
  const a = await go(home, [say("Tea.")], "what do I like?", "a"); assert.equal(a.calls.length, 1); assert.doesNotMatch(JSON.stringify(a.calls), /4111/); assert.match(JSON.stringify(a.calls), /I like tea/); assert.match(a.r.reply, /^Tea\.\nOne record was left out/);
});
test("61-A9 something private in what the model wrote itself: the next call is not made and the answer is short and general", async () => {
  const a = await go(mkHome(), [callsOf(["bus_publish", { type: "record.logged", owner: "clo", item: "bike", note: "red" }], ["bus_read", { view: "search", q: CARD }]), say("never")], "log my bike, red", "a");
  assert.equal(a.calls.length, 1); assert.match(a.r.reply, /^I could not answer: something that belongs to this looks private, so nothing was sent to the AI\.\nSaved: lifestyle: bike, red$/); assert.doesNotMatch(a.r.reply, /4111/);
});
test("61-A9 the fixed texts of every call pass the filter, and what is left out is counted record by record", () => {
  assert.equal(check(instructions()).ok, true); assert.equal(check(flat(toolDefs())).ok, true);
  const r = leaveOut({ ok: true, events: [{ item: "a", fields: { note: "x" } }, { item: "b", fields: { note: CARD } }] }); assert.deepEqual(r, { value: { ok: true, events: [{ item: "a", fields: { note: "x" } }] }, left: 1 }); assert.equal(leaveOut({ ok: true, x: CARD }).left, 1);
});

test("62-A5 a private value over two lines takes away its last line, not the whole file", async () => {
  const { leaveOut } = await import("../agent.mjs"), lines = Array.from({ length: 40 }, (_, i) => `2026-11-02 | walked ${i} km`), text = [...lines.slice(0, 20), "4111 1111", "1111 1111", ...lines.slice(20)].join("\n"), r = leaveOut(text);
  assert.equal(r.left, 1); assert.equal(r.value.split("\n").length, 41); assert.ok(r.value.includes("walked 39 km"));
});

test("62-E1 a plain purchase does not go to the online orders; an online one does", async () => {
  const fs = await import("node:fs"), path = await import("node:path"), os = await import("node:os"), { openStore } = await import("../../bus/src/store.js"), { createBus } = await import("../../bus/src/bus.js");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "shop-")); for (const a of ["clo", "cfo", "cho"]) fs.mkdirSync(path.join(root, a, "state"), { recursive: true });
  fs.writeFileSync(path.join(root, "clo/state/topics.md"), "ecommerce purchases | state/ecommerce-purchases.md | date, site, item, amount, order no, status, note, run ID, event ID | 2026-11-01\n");
  const store = openStore(path.join(root, "b.sqlite")), bus = createBus({ store, root, wake: async () => ({ ok: true, text: "ok" }) }); let n = 0;
  const file = async (msg, words) => { const r = await bus.publish("coo", { type: "purchase.recorded", item: "blue mug " + ++n, status: "paid", amount: 270 + n, owner: "clo", topic: "ecommerce purchases", request_id: "m" + n }, { ceoMessage: msg, ...(words ? { ceoWords: words } : {}) }); assert.equal(r.ok, true, r.error); return store.get(r.event_id).fields.file ?? "lifestyle.md"; };
  for (const m of ["I paid 271 for a blue mug 1.", "bought a blue mug 2 for 272", "paid 273 for a blue mug 3, my second one"]) assert.equal(await file(m), "lifestyle.md", m);
  for (const m of ["I ordered a blue mug 4 online and paid 274.", "blue mug 5 on Amazon, 275, paid", "paid 276 for a blue mug 6 from Zappos", "paid 277 for blue mug 7, tracking 5512", "pedí un blue mug 8 por internet, 278"]) assert.equal(await file(m), "ecommerce-purchases.md", m);
  assert.equal(await file("yes, 279 for blue mug 9", "I got something on ebay\nyes, 279 for blue mug 9"), "ecommerce-purchases.md"); store.close();
});
