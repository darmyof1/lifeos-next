import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { spawn } from "node:child_process";

// Between midnight and 04:00 the Saved line names the day (handover 77). The tests read the lines of the day, so at night the program they start gets noon as its clock.
if (!process.env.C_NOW && new Date(Date.now() - 4 * 3600000).getUTCHours() < 4) process.env.C_NOW = new Date(Date.now() - 4 * 3600000).toISOString().slice(0, 10) + "T16:00:00Z";
export const AGENT = new URL("../agent.mjs", import.meta.url).pathname;
export const mkHome = () => { const home = fs.mkdtempSync(path.join(os.tmpdir(), "c-test-")); for (const a of ["coo", "cos", "cho", "cfo", "clo"]) fs.mkdirSync(path.join(home, "workspaces", a, "state"), { recursive: true });
  fs.writeFileSync(path.join(home, "workspaces", "cfo", "state", "budget.md"), "# budget\n"); fs.writeFileSync(path.join(home, "workspaces", "clo", "state", "lifestyle.md"), "# lifestyle\n"); fs.writeFileSync(path.join(home, "workspaces", "clo", "state", "topics.md"), "# topics\n"); fs.writeFileSync(path.join(home, "workspaces", "coo", "state", "settings.md"), "# settings\n" + ["body weight | kg", "gym weight | kg", "distance | km", "body length | cm"].map((x) => `2026-12-01 | unit | ${x} | seed\n`).join("")); return home; };
// a fake model server: `script` is a list of responses, one per call; a number is an HTTP error status
export const fakeModel = (script) => new Promise((res) => { let n = 0; const calls = []; const srv = http.createServer((req, rsp) => { let b = ""; req.on("data", (d) => (b += d)); req.on("end", () => { calls.push(JSON.parse(b)); const x = script[Math.min(n++, script.length - 1)]; if (typeof x === "number") { rsp.writeHead(x); rsp.end("{}"); } else { rsp.writeHead(200, { "content-type": "application/json" }); rsp.end(JSON.stringify(x)); } }); }); srv.listen(0, () => res({ url: `http://127.0.0.1:${srv.address().port}`, calls, close: () => srv.close() })); });
export const usage = { input_tokens: 1000, output_tokens: 100, input_tokens_details: { cached_tokens: 500 } };
export const say = (text) => ({ id: "r" + Math.random(), output: [{ type: "message", content: [{ type: "output_text", text }] }], usage });
export const callsOf = (...c) => ({ id: "r" + Math.random(), output: c.map((x, i) => ({ type: "function_call", call_id: "c" + i + "-" + Math.random().toString().slice(2).replace(/\d/g, (d) => "abcdefghij"[d]), name: x[0], arguments: JSON.stringify(x[1]) })), usage });
export const run = (home, url, message, extra = []) => new Promise((resolve) => { const p = spawn(process.execPath, [AGENT, "--home", home, "--channel", "life", "--session", "s1", "--message-id", "m1", ...extra], { env: { ...process.env, OPENAI_API_KEY: "test-not-a-key", OPENAI_BASE_URL: url, C_BACKOFF_MS: "0,0,0" } }); let o = ""; p.stdout.on("data", (d) => (o += d)); p.on("close", () => resolve(JSON.parse(o.trim().split("\n").pop()))); p.stdin.end(message); });

