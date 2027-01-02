// The world of the service tests: a fake Slack, a fake model, the real service in its own process, an invented home folder.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { spawn } from "node:child_process";
import { fakeSlack, CEO } from "./fakeslack.mjs";
import { leftAsked } from "./helpers.mjs";

const SERVICE = new URL("../service.mjs", import.meta.url).pathname;
const usage = { input_tokens: 1000, output_tokens: 100 };
export const textOf = (body) => [...body.input].reverse().find((x) => x.role === "user" && !x.content.startsWith("(The program, not him")).content.split("\n").slice(2).join("\n").split("\n(The program: ")[0];   // his words, without the note about his last messages
// The fake model: "bought <item> <amount>" is published as a purchase, then it answers OK. "slow" waits, "boom" fails, "which?" asks back.
export async function fakeModel() {
  const m = { calls: [], delay: 0 };
  const srv = http.createServer((req, res) => { let b = ""; req.on("data", (d) => (b += d)); req.on("end", async () => {
    const body = JSON.parse(b), left = leftAsked(body); if (left) body.input.pop(); else m.calls.push(body); const text = textOf(body); const done = body.input.some((x) => x.type === "function_call_output" && body.input.indexOf(x) > body.input.findLastIndex((y) => y.role === "user"));
    if (/boom/.test(text)) { res.writeHead(500); return res.end("{}"); }
    const buys = [...text.matchAll(/bought (test-\w+) (\d+)/g)];
    let output;
    if (buys.length && !done) output = buys.map((x, i) => ({ type: "function_call", call_id: "c" + i, name: "bus_publish", arguments: JSON.stringify({ type: "purchase.recorded", item: x[1], status: "paid", amount: Number(x[2]), currency: "USD", owner: "clo" }) }));
    else { if (/slow/.test(text)) await new Promise((r) => setTimeout(r, m.delay)); output = [{ type: "message", content: [{ type: "output_text", text: /which/.test(text) ? "Which one?" : buys.length ? "OK" : "Heard: " + text }] }]; }
    res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify({ id: "r", output, usage })); }); });
  await new Promise((r) => srv.listen(0, r));
  return Object.assign(m, { url: `http://127.0.0.1:${srv.address().port}`, close: () => { srv.close(); srv.closeAllConnections(); } });
}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const until = async (cond, what, ms = 15000) => { const t = Date.now(); while (!cond()) { if (Date.now() - t > ms) assert.fail("timed out: " + what); await sleep(30); } };

export async function world(env = {}, slackOptions = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "svc-")), home = path.join(dir, "data"), slack = await fakeSlack(slackOptions), model = await fakeModel();
  for (const a of ["coo", "cos", "cho", "cfo", "clo"]) fs.mkdirSync(path.join(home, "workspaces", a, "state"), { recursive: true });
  fs.writeFileSync(path.join(dir, "slack.env"), `SLACK_BOT_TOKEN=xoxb-test-not-a-token\nSLACK_APP_TOKEN=xapp-test-not-a-token\nSLACK_CEO_ID=${CEO}\n`, { mode: 0o600 });
  fs.writeFileSync(path.join(dir, "key.env"), "OPENAI_API_KEY=test-not-a-key\n");
  const alerts = path.join(dir, "alerts.txt"); fs.writeFileSync(path.join(dir, "alert.sh"), `#!/bin/sh\necho "$1 | $2" >> ${alerts}\n`, { mode: 0o700 });
  const w = { dir, home, slack, model, proc: null, out: "",
    env: { ...process.env, LIFEOS_HOME: home, LIFEOS_SECRETS: path.join(dir, "slack.env"), LIFEOS_KEY_FILE: path.join(dir, "key.env"), LIFEOS_ALERT: path.join(dir, "alert.sh"), LIFEOS_CHECK_MS: "200", LIFEOS_BUILD_PORT: "0", LIFEOS_BUILD_ENV: path.join(dir, "build.env"), LIFEOS_BUILD_LIMIT_FILE: path.join(dir, "build-limit"), LIFEOS_BUILD_EXCHANGE: path.join(dir, "exchange"), LIFEOS_BUILD_ROUND_MS: "200", SLACK_API_URL: slack.url, OPENAI_BASE_URL: model.url, C_BACKOFF_MS: "0,0,0", ...env },
    async start() { w.proc = spawn(process.execPath, [SERVICE], { env: w.env }); w.proc.stdout.on("data", (d) => (w.out += d)); w.proc.stderr.on("data", (d) => (w.out += d)); await until(() => /ready/.test(w.out), "ready: " + w.out); w.out = ""; },
    async stop(sig = "SIGTERM") { if (!w.proc || w.proc.exitCode !== null || w.proc.signalCode) return; const p = new Promise((r) => w.proc.once("exit", r)); w.proc.kill(sig); await p; },
    answers: () => slack.bot().map((m) => m.text),
    finals: (k) => until(() => slack.bot().filter((m) => m.updates).length >= k, `${k} answers, have: ${JSON.stringify(w.answers())} ${w.out}`),
    life: () => { const p = path.join(home, "workspaces", "clo", "state", "lifestyle.md"); return fs.existsSync(p) ? fs.readFileSync(p, "utf8").split("\n").filter(Boolean) : []; },
    alerts: () => (fs.existsSync(alerts) ? fs.readFileSync(alerts, "utf8").split("\n").filter(Boolean) : []),
    async close() { await w.stop("SIGKILL"); slack.close(); model.close(); } };
  return w;
}
