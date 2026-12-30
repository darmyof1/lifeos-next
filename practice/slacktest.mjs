// slacktest.mjs : the four tests of handover 59 part 2 step 7, with the REAL program and the REAL model against the fake Slack, in scratch. Invented data only.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawn, execFileSync } from "node:child_process";
import { fakeSlack, CEO } from "../app/tests/fakeslack.mjs";

const H = os.homedir(), OUT = path.join(H, "handover", "h62", "runs"), dir = fs.mkdtempSync(path.join(H, "scratch62-slack-")), home = path.join(dir, "data"), slack = await fakeSlack();
execFileSync("python3", [new URL("mk.py", import.meta.url).pathname], { stdio: "ignore" });
for (const a of ["coo", "cos", "cho", "cfo", "clo"]) fs.cpSync(path.join(H, "scratch62", "seed", a), path.join(home, "workspaces", a, "state"), { recursive: true });
fs.writeFileSync(path.join(dir, "slack.env"), `SLACK_BOT_TOKEN=xoxb-fake\nSLACK_APP_TOKEN=xapp-fake\nSLACK_CEO_ID=${CEO}\n`, { mode: 0o600 });
fs.writeFileSync(path.join(dir, "alert.sh"), `#!/bin/sh\necho "$2" >> ${dir}/alerts.txt\n`, { mode: 0o700 });
const env = { ...process.env, LIFEOS_HOME: home, LIFEOS_SECRETS: path.join(dir, "slack.env"), LIFEOS_ALERT: path.join(dir, "alert.sh"), SLACK_API_URL: slack.url };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let proc, log = "";
const start = async () => { log = ""; proc = spawn(process.execPath, [new URL("../app/service.mjs", import.meta.url).pathname], { env }); proc.stdout.on("data", (d) => (log += d)); proc.stderr.on("data", (d) => (log += d)); for (let i = 0; i < 300 && !/ready/.test(log); i++) await sleep(50); };
const stop = async (sig) => { const p = new Promise((r) => proc.once("exit", r)); proc.kill(sig); await p; };
const final = () => slack.bot().filter((m) => m.updates);
const wait = async (k) => { for (let i = 0; i < 1200 && final().length < k; i++) await sleep(100); };
const lines = (needle) => fs.readdirSync(path.join(home, "workspaces", "clo", "state")).filter((f) => f.endsWith(".md")).flatMap((f) => fs.readFileSync(path.join(home, "workspaces", "clo", "state", f), "utf8").split("\n")).filter((l) => l.includes(needle)).length;
const results = [];
const report = (name, ok, extra) => { results.push({ name, ok, ...extra }); console.log(name, ok ? "pass" : "FAIL", JSON.stringify(extra)); };
await start();

// 1 stopped in the middle of a message: killed the moment the first line is on disk, before the answer is out
slack.say("next-life", "I paid 310 for a blue hammock and 95 for a red bucket.");
for (let i = 0; i < 600 && !lines("hammock"); i++) await sleep(10);
const hadAnswer = final().length; await stop("SIGKILL"); await start(); await wait(1); await sleep(2000);
report("stopped-mid-message", !hadAnswer && slack.bot().length === 1 && final().length === 1 && lines("hammock") === 1 && lines("bucket") === 1, { killedBeforeAnswer: !hadAnswer, posts: slack.bot().length, hammock: lines("hammock"), bucket: lines("bucket"), answer: final()[0]?.text });
// 2 the same message twice
let n = final().length; const m = slack.say("next-life", "I paid 120 for a green ladder."); await wait(n + 1); slack.send(m); await sleep(4000);
report("same-message-twice", final().length === n + 1 && lines("ladder") === 1, { answers: final().length - n, lines: lines("ladder"), answer: final().at(-1)?.text });
// 3 three messages quickly
n = final().length; for (const t of ["I paid 40 for a tall candle.", "I paid 50 for a soft towel.", "How much did the soft towel cost?"]) slack.say("next-life", t);
await wait(n + 3); await sleep(1000); const three = final().slice(n).map((x) => x.text);
report("three-quickly", three.length === 3 && /candle/.test(three[0]) && /towel/.test(three[1]) && /\b50\b/.test(three[2]) && lines("candle") === 1 && lines("towel") === 1, { answers: three });
// 4 stopped for 2 minutes, messages in between, one of them in a thread
n = final().length; await stop("SIGTERM");
const a = slack.say("next-life", "I paid 60 for a red kite.", { live: false }); slack.say("next-inbox", "Weighed 81.4 this morning", { live: false }); slack.say("next-life", "how much was that?", { thread_ts: a.ts, live: false });
await sleep(120000); await start(); await wait(n + 3); await sleep(2000); const late = final().slice(n).map((x) => x.text);
report("stopped-2-minutes", late.length === 3 && lines("kite") === 1 && /81\.4/.test(late[1]) && /\b60\b/.test(late[2]) && slack.bot().slice(-3)[2]?.thread_ts === a.ts, { answers: late });
await stop("SIGTERM"); slack.close();
const out = path.join(OUT, `slacktest-${Date.now()}.json`); fs.writeFileSync(out, JSON.stringify(results, null, 1), { flag: "wx" });
console.log("passed", results.filter((r) => r.ok).length, "of", results.length, results.every((r) => r.ok) ? "" : "(kept: " + dir + ")");
if (results.every((r) => r.ok)) fs.rmSync(dir, { recursive: true, force: true });
