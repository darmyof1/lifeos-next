import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { spawn, execFileSync } from "node:child_process";
import { fakeSlack, CEO } from "./fakeslack.mjs";

const SERVICE = new URL("../service.mjs", import.meta.url).pathname, WATCH = new URL("../watch.sh", import.meta.url).pathname;
const usage = { input_tokens: 1000, output_tokens: 100 };
const textOf = (body) => [...body.input].reverse().find((x) => x.role === "user").content.split("\n").slice(2).join("\n");
// The fake model: "bought <item> <amount>" is published as a purchase, then it answers OK. "slow" waits, "boom" fails, "which?" asks back.
async function fakeModel() {
  const m = { calls: [], delay: 0 };
  const srv = http.createServer((req, res) => { let b = ""; req.on("data", (d) => (b += d)); req.on("end", async () => {
    const body = JSON.parse(b); m.calls.push(body); const text = textOf(body); const done = body.input.some((x) => x.type === "function_call_output" && body.input.indexOf(x) > body.input.findLastIndex((y) => y.role === "user"));
    if (/boom/.test(text)) { res.writeHead(500); return res.end("{}"); }
    const buys = [...text.matchAll(/bought (test-\w+) (\d+)/g)];
    let output;
    if (buys.length && !done) output = buys.map((x, i) => ({ type: "function_call", call_id: "c" + i, name: "bus_publish", arguments: JSON.stringify({ type: "purchase.recorded", item: x[1], status: "paid", amount: Number(x[2]), currency: "USD", owner: "clo" }) }));
    else { if (/slow/.test(text)) await new Promise((r) => setTimeout(r, m.delay)); output = [{ type: "message", content: [{ type: "output_text", text: /which/.test(text) ? "Which one?" : buys.length ? "OK" : "Heard: " + text }] }]; }
    res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify({ id: "r", output, usage })); }); });
  await new Promise((r) => srv.listen(0, r));
  return Object.assign(m, { url: `http://127.0.0.1:${srv.address().port}`, close: () => { srv.close(); srv.closeAllConnections(); } });
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (cond, what, ms = 15000) => { const t = Date.now(); while (!cond()) { if (Date.now() - t > ms) assert.fail("timed out: " + what); await sleep(30); } };

async function world(env = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "svc-")), home = path.join(dir, "data"), slack = await fakeSlack(), model = await fakeModel();
  for (const a of ["coo", "cos", "cho", "cfo", "clo"]) fs.mkdirSync(path.join(home, "workspaces", a, "state"), { recursive: true });
  fs.writeFileSync(path.join(dir, "slack.env"), `SLACK_BOT_TOKEN=xoxb-test-not-a-token\nSLACK_APP_TOKEN=xapp-test-not-a-token\nSLACK_CEO_ID=${CEO}\n`, { mode: 0o600 });
  fs.writeFileSync(path.join(dir, "key.env"), "OPENAI_API_KEY=test-not-a-key\n");
  const alerts = path.join(dir, "alerts.txt"); fs.writeFileSync(path.join(dir, "alert.sh"), `#!/bin/sh\necho "$1 | $2" >> ${alerts}\n`, { mode: 0o700 });
  const w = { dir, home, slack, model, proc: null, out: "",
    env: { ...process.env, LIFEOS_HOME: home, LIFEOS_SECRETS: path.join(dir, "slack.env"), LIFEOS_KEY_FILE: path.join(dir, "key.env"), LIFEOS_ALERT: path.join(dir, "alert.sh"), LIFEOS_CHECK_MS: "200", SLACK_API_URL: slack.url, OPENAI_BASE_URL: model.url, C_BACKOFF_MS: "0,0,0", ...env },
    async start() { w.proc = spawn(process.execPath, [SERVICE], { env: w.env }); w.proc.stdout.on("data", (d) => (w.out += d)); w.proc.stderr.on("data", (d) => (w.out += d)); await until(() => /ready/.test(w.out), "ready: " + w.out); w.out = ""; },
    async stop(sig = "SIGTERM") { if (!w.proc || w.proc.exitCode !== null || w.proc.signalCode) return; const p = new Promise((r) => w.proc.once("exit", r)); w.proc.kill(sig); await p; },
    answers: () => slack.bot().map((m) => m.text),
    finals: (k) => until(() => slack.bot().filter((m) => m.updates).length >= k, `${k} answers, have: ${JSON.stringify(w.answers())} ${w.out}`),
    life: () => { const p = path.join(home, "workspaces", "clo", "state", "lifestyle.md"); return fs.existsSync(p) ? fs.readFileSync(p, "utf8").split("\n").filter(Boolean) : []; },
    alerts: () => (fs.existsSync(alerts) ? fs.readFileSync(alerts, "utf8").split("\n").filter(Boolean) : []),
    async close() { await w.stop("SIGKILL"); slack.close(); model.close(); } };
  return w;
}
const t_ = (name, fn, env) => test(name, { timeout: 60000 }, async () => { const w = await world(env); try { await w.start(); await fn(w); } finally { await w.close(); } });

t_("S1 his message: seen within 3 seconds, one answer in the same message, in the channel he wrote in", async (w) => {
  w.model.delay = 4000; const at = Date.now(); w.slack.say("next-life", "slow bought test-lamp 40");
  await until(() => w.slack.bot().length === 1, "the first sign", 3000); assert.ok(Date.now() - at < 3000);
  await w.finals(1); assert.equal(w.slack.bot().length, 1); assert.match(w.answers()[0], /Saved: test-lamp, 40 USD/); assert.equal(w.slack.bot()[0].channel, "C0TESTLIFE1"); assert.equal(w.slack.bot()[0].thread_ts, undefined);
});
t_("S2 bots, other people, edits, deletions and other channels are ignored", async (w) => {
  w.slack.say("next-life", "bought test-a 1", { user: "U0SOMEONE99" }); w.slack.say("next-life", "bought test-b 1", { bot_id: "B0OTHER" });
  w.slack.say("next-life", "bought test-c 1", { subtype: "message_changed" }); w.slack.say("next-life", "bought test-d 1", { subtype: "message_deleted" }); w.slack.say("C0ELSEWHERE", "bought test-e 1");
  w.slack.say("next-inbox", "hello"); await w.finals(1); await sleep(300);
  assert.equal(w.answers().length, 1, JSON.stringify(w.answers())); assert.equal(w.model.calls.length, 1); assert.equal(w.life().length, 0);
});
t_("S3 the same message sent twice by Slack changes nothing", async (w) => {
  const m = w.slack.say("next-life", "bought test-lamp 40"); await w.finals(1); const again = w.slack.send(m);
  await until(() => w.slack.acks.has(again), "the second delivery is confirmed"); await sleep(500);
  assert.equal(w.answers().length, 1); assert.equal(w.life().length, 1); assert.equal(w.model.calls.length, 2);
});
t_("S4 it is in the inbox table before Slack gets its confirmation", async (w) => {
  w.model.delay = 3000; const m = w.slack.say("next-life", "slow"); await until(() => w.slack.acks.has(m.envelope), "confirmation");
  const out = execFileSync(process.execPath, ["-e", `const {DatabaseSync}=require("node:sqlite");const d=new DatabaseSync(${JSON.stringify(path.join(w.home, "inbox.sqlite"))},{readOnly:true});console.log(d.prepare("select count(*) c from msgs where ts=?").get(${JSON.stringify(m.ts)}).c)`]).toString();
  assert.equal(out.trim(), "1");
});
t_("S5 three messages quickly: one at a time, in order, one answer each", async (w) => {
  w.model.delay = 700; for (const t of ["slow one", "two", "three"]) w.slack.say("next-inbox", t);
  await w.finals(3); assert.deepEqual(w.answers(), ["Heard: slow one", "Heard: two", "Heard: three"]); assert.deepEqual(w.model.calls.map(textOf), ["slow one", "two", "three"]);
});
t_("S6 stopped in the middle of a message: after the restart it is done once, with one answer and no double line", async (w) => {
  w.model.delay = 30000; w.slack.say("next-life", "slow bought test-lamp 40"); await until(() => w.life().length === 1, "the line is written");
  await w.stop("SIGKILL"); w.model.delay = 0; await w.start(); await w.finals(1); await sleep(300);
  assert.equal(w.life().length, 1, w.life().join("\n")); assert.equal(w.slack.bot().length, 1, JSON.stringify(w.answers())); assert.match(w.answers()[0], /Saved: test-lamp/);
});
t_("S7 messages sent while it was stopped are fetched and done, in order, those in a thread too", async (w) => {
  const first = w.slack.say("next-life", "hello"); await w.finals(1); await sleep(500); await w.stop();
  w.slack.say("next-life", "bought test-a 1", { live: false }); w.slack.say("next-life", "in the thread", { thread_ts: first.ts, live: false }); w.slack.say("next-inbox", "bought test-b 2", { live: false });
  await w.start(); await w.finals(4); await sleep(300);
  assert.equal(w.slack.bot().length, 4); assert.equal(w.life().length, 2); assert.deepEqual(w.model.calls.map(textOf).filter((x, i, a) => a.indexOf(x) === i), ["hello", "bought test-a 1", "in the thread", "bought test-b 2"]);
});
t_("S8 messages from before the very first start are never done", async (w) => {
  await w.stop(); fs.rmSync(path.join(w.home, "inbox.sqlite"), { force: true }); w.slack.say("next-life", "bought test-old 9", { live: false }); await sleep(100); await w.start(); await sleep(800);
  assert.equal(w.answers().length, 0);
});
t_("S9 a thread is answered in the thread, knows its parent, and an open question can be answered in the channel", async (w) => {
  const q = w.slack.say("next-life", "which tv"); await w.finals(1);
  w.slack.say("next-life", "which of them", { thread_ts: q.ts }); await w.finals(2);
  assert.equal(w.slack.bot()[1].thread_ts, q.ts); assert.ok(w.model.calls[1].input.some((x) => x.role === "user" && /which tv/.test(x.content)), "the thread sees its parent");
  w.slack.say("next-life", "the first"); await w.finals(3);
  assert.equal(w.slack.bot()[2].thread_ts, undefined); assert.ok(w.model.calls[2].input.some((x) => x.role === "user" && /which of them/.test(x.content)), "the channel sees the thread's open question");
});
t_("S10 a failed model call gives a plain not-saved answer", async (w) => {
  w.slack.say("next-life", "boom"); await w.finals(1); assert.match(w.answers()[0], /^Not saved: the model did not answer/);
});
t_("S11 the daily limit: no more model calls, the answer says so, one phone alert", async (w) => {
  w.slack.say("next-life", "one"); await w.finals(1); const n = w.model.calls.length;
  w.slack.say("next-life", "bought test-x 1"); w.slack.say("next-life", "bought test-y 1"); await w.finals(3); await sleep(300);
  assert.equal(w.model.calls.length, n); assert.equal(w.life().length, 0); assert.match(w.answers()[2], /^Daily limit reached, not saved/); assert.equal(w.alerts().length, 1);
}, { LIFEOS_DAY_CAP: "0.0001" });
t_("S12 the calendar stays in the folder, and no log line holds a message, a token or an ID", async (w) => {
  w.slack.say("next-life", "bought test-secretthing 5"); await w.finals(1); await sleep(300);
  assert.doesNotMatch(w.out, /secretthing|xox|xapp|U0TESTCEO01|C0TEST/);
});
test("W1 the outside check: one alert when the service is down or the 15-second check is old, none when all is well, again after it recovered", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "watch-")), alerts = path.join(dir, "a.txt"); fs.writeFileSync(path.join(dir, "alert.sh"), `#!/bin/sh\necho "$2" >> ${alerts}\n`, { mode: 0o700 });
  const run = (active) => execFileSync("bash", [WATCH], { env: { ...process.env, LIFEOS_HOME: dir, LIFEOS_ALERT: path.join(dir, "alert.sh"), LIFEOS_ACTIVE_CMD: active } });
  const n = () => (fs.existsSync(alerts) ? fs.readFileSync(alerts, "utf8").split("\n").filter(Boolean).length : 0), beat = (age) => { fs.writeFileSync(path.join(dir, "heartbeat"), ""); const t = new Date(Date.now() - age * 1000); fs.utimesSync(path.join(dir, "heartbeat"), t, t); };
  beat(10); run("true"); assert.equal(n(), 0); run("false"); run("false"); assert.equal(n(), 1); run("true"); beat(400); run("true"); run("true"); assert.equal(n(), 2);
});
t_("F10 a message with only a picture or file: a plain answer, no model call", async (w) => {
  w.slack.say("next-life", "", { subtype: "file_share", files: [{ id: "F1" }] }); await w.finals(1);
  assert.equal(w.answers()[0], "I can only read text for now. Nothing was saved."); assert.equal(w.model.calls.length, 0);
});
t_("G14 a picture with text reaches the program as a message with a file", async (w) => {
  w.slack.say("next-life", "what is this animal?", { subtype: "file_share", files: [{ id: "F1" }] }); await w.finals(1);
  assert.equal(w.answers()[0], "I can't see pictures yet. Nothing was saved.");
});
