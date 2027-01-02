import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { spawn } from "node:child_process";
import "./helpers.mjs";   // noon at night
import { readState, instructions, toolDefs } from "../agent.mjs";

const AGENT = new URL("../agent.mjs", import.meta.url).pathname;
const mkHome = () => { const home = fs.mkdtempSync(path.join(os.tmpdir(), "c-test-")); for (const a of ["coo", "cos", "cho", "cfo", "clo"]) fs.mkdirSync(path.join(home, "workspaces", a, "state"), { recursive: true });
  fs.writeFileSync(path.join(home, "workspaces", "cfo", "state", "budget.md"), "# budget\n"); fs.writeFileSync(path.join(home, "workspaces", "clo", "state", "lifestyle.md"), "# lifestyle\n"); fs.writeFileSync(path.join(home, "workspaces", "clo", "state", "topics.md"), "# topics\n"); return home; };
// a fake model server: `script` is a list of responses, one per call; a number is an HTTP error status
const fakeModel = (script) => new Promise((res) => { let n = 0; const calls = []; const srv = http.createServer((req, rsp) => { let b = ""; req.on("data", (d) => (b += d)); req.on("end", () => { calls.push(JSON.parse(b)); const x = script[Math.min(n++, script.length - 1)]; if (typeof x === "number") { rsp.writeHead(x); rsp.end("{}"); } else { rsp.writeHead(200, { "content-type": "application/json" }); rsp.end(JSON.stringify(x)); } }); }); srv.listen(0, () => res({ url: `http://127.0.0.1:${srv.address().port}`, calls, close: () => srv.close() })); });
const usage = { input_tokens: 1000, output_tokens: 100, input_tokens_details: { cached_tokens: 500 } };
const say = (text) => ({ id: "r" + Math.random(), output: [{ type: "message", content: [{ type: "output_text", text }] }], usage });
const callsOf = (...c) => ({ id: "r" + Math.random(), output: c.map((x, i) => ({ type: "function_call", call_id: "c" + i + Math.random(), name: x[0], arguments: JSON.stringify(x[1]) })), usage });
const run = (home, url, message, extra = []) => new Promise((resolve) => { const p = spawn(process.execPath, [AGENT, "--home", home, "--channel", "life", "--session", "s1", "--message-id", "m1", ...extra], { env: { ...process.env, OPENAI_API_KEY: "test-not-a-key", OPENAI_BASE_URL: url, C_BACKOFF_MS: "0,0,0" } }); let o = ""; p.stdout.on("data", (d) => (o += d)); p.on("close", () => resolve(JSON.parse(o.trim().split("\n").pop()))); p.stdin.end(message); });

test("C-1 the program can read only files under <owner>/state/ and nothing outside", () => {
  const home = mkHome(), root = path.join(home, "workspaces"); fs.writeFileSync(path.join(home, "secret.txt"), "no"); fs.symlinkSync(path.join(home, "secret.txt"), path.join(root, "clo", "state", "link.md"));
  assert.equal(readState(root, "clo/state/lifestyle.md").ok, true);
  for (const p of ["../secret.txt", "clo/state/../../../secret.txt", "/etc/passwd", "clo/AGENTS.md", "clo/state/link.md", "clo/state/sub/x.md", "", "other/state/x.md"]) assert.equal(readState(root, p).ok, false, p);
});
test("C-2 the instruction text is the one instruction file, without OpenClaw lines; the tools are the three bus tools and read", () => {
  const t = instructions(); assert.doesNotMatch(t, /OpenClaw/); assert.match(t, /ONE record\.logged per message/);
  assert.deepEqual(toolDefs().map((x) => x.name), ["bus_publish", "bus_read", "bus_finish", "read"]); assert.ok(!toolDefs().some((x) => /write|edit|exec|send/.test(x.name)));
});
test("C-3 several tool calls in one model answer all run, the answer comes once, and the bus wrote the line", async () => {
  const home = mkHome(), m = await fakeModel([callsOf(["bus_read", { view: "open" }], ["bus_publish", { type: "purchase.recorded", item: "test-lamp", status: "paid", amount: 40, currency: "USD", owner: "clo" }]), say("Recorded.")]);
  const r = await run(home, m.url, "I bought a test-lamp for 40 USD, paid."); m.close();
  assert.equal(r.reply, "Saved: test-lamp, 40 USD, paid (lifestyle and budget)"); assert.deepEqual(r.tools, ["bus_read", "bus_publish"]); assert.equal(r.calls, 2); assert.equal(r.error, null);
  assert.match(fs.readFileSync(path.join(home, "workspaces", "clo", "state", "lifestyle.md"), "utf8"), /test-lamp \| paid purchase \| 40 USD/);
  assert.ok(r.cost > 0 && r.cost < 0.01);
});
test("C-4 a model call that fails is tried 3 times, then the answer says that nothing was recorded", async () => {
  const home = mkHome(), m = await fakeModel([500, 500, 500]); const r = await run(home, m.url, "hello"); m.close();
  assert.equal(m.calls.length, 3); assert.match(r.reply, /Nothing was recorded/); assert.match(r.error, /3 tries/);
});
test("C-5 a call that fails once and then works is retried and the request goes through", async () => {
  const home = mkHome(), m = await fakeModel([503, say("fine")]); const r = await run(home, m.url, "hello"); m.close();
  assert.equal(r.reply, "fine"); assert.equal(r.error, null); assert.equal(m.calls.length, 2);
});
test("C-6 the model fails after something was recorded: the answer names what was recorded and does not say that nothing was", async () => {
  const home = mkHome(), m = await fakeModel([callsOf(["bus_publish", { type: "purchase.recorded", item: "test-lamp", status: "paid", amount: 40, currency: "USD", owner: "clo" }]), 500, 500, 500]);
  const r = await run(home, m.url, "I bought a test-lamp for 40 USD, paid."); m.close();
  assert.match(r.reply, /Saved: test-lamp, 40 USD, paid/); assert.doesNotMatch(r.reply, /Nothing was recorded\.|bus-\d/);
});
test("C-7 history: the next message of the same session carries the last messages; another session does not", async () => {
  const home = mkHome(), m = await fakeModel([say("first answer"), say("second answer")]);
  await run(home, m.url, "first message"); await run(home, m.url, "second message"); m.close();
  const second = m.calls[1].input.map((x) => x.content); assert.ok(second.some((c) => /first message/.test(c)) && second.some((c) => /first answer/.test(c)));
  const m2 = await fakeModel([say("x")]); const p = spawn(process.execPath, [AGENT, "--home", home, "--channel", "life", "--session", "other", "--message-id", "m9"], { env: { ...process.env, OPENAI_API_KEY: "k", OPENAI_BASE_URL: m2.url, C_BACKOFF_MS: "0" } });
  await new Promise((r) => { p.on("close", r); p.stdin.end("third"); }); m2.close(); assert.ok(!m2.calls[0].input.some((x) => /first message/.test(x.content)));
});
test("C-8 the same CEO message sent twice (same message ID) records one purchase", async () => {
  const home = mkHome(), buy = callsOf(["bus_publish", { type: "purchase.recorded", item: "test-lamp", status: "paid", amount: 40, currency: "USD", owner: "clo" }]);
  const m = await fakeModel([buy, say("Recorded."), buy, say("Recorded.")]); await run(home, m.url, "I bought a test-lamp for 40 USD"); await run(home, m.url, "I bought a test-lamp for 40 USD"); m.close();
  assert.equal(fs.readFileSync(path.join(home, "workspaces", "clo", "state", "lifestyle.md"), "utf8").split("\n").filter((l) => l.includes("test-lamp")).length, 1);
});

// freeze reopened once (before any scored request): the model must see the date and time in AST on every turn, made by code
import { nowLine } from "../agent.mjs";
test("C-9 the date line is the weekday, date and time in AST, also at 21:00 AST when it is already the next day in UTC", () => {
  assert.ok(nowLine(Date.parse("2026-12-29T01:00:00Z")).startsWith("Now: Monday 2026-12-28 21:00 AST (America/Santo_Domingo). Coming: "));
  assert.ok(nowLine(Date.parse("2026-12-29T03:59:00Z")).startsWith("Now: Monday 2026-12-28 23:59 AST (America/Santo_Domingo). Coming: "));
  assert.ok(nowLine(Date.parse("2026-12-29T04:00:00Z")).startsWith("Now: Tuesday 2026-12-29 00:00 AST (America/Santo_Domingo). Coming: "));
  assert.ok(nowLine(Date.parse("2027-01-01T15:30:00Z")).startsWith("Now: Friday 2027-01-01 11:30 AST (America/Santo_Domingo). Coming: "));
});
test("C-10 every turn carries the date line: the model sees it in the CEO's message, with a fixed clock; the history keeps the plain message", async () => {
  const home = mkHome(), m = await fakeModel([say("Which Jorge?"), say("Which one?")]);
  const env = (p) => spawn(process.execPath, [AGENT, "--home", home, "--channel", "life", "--session", "d1", "--message-id", p], { env: { ...process.env, OPENAI_API_KEY: "k", OPENAI_BASE_URL: m.url, C_BACKOFF_MS: "0", C_NOW: "2026-12-29T01:00:00Z" } });
  for (const id of ["m1", "m2"]) await new Promise((r) => { const p = env(id); p.on("close", r); p.stdin.end("Add a call with Jorge tomorrow at 10:00"); });
  m.close();
  const last = (c) => c.input[c.input.length - 1].content; assert.match(last(m.calls[0]), /^Now: Monday 2026-12-28 21:00 AST \(America\/Santo_Domingo\)\. Coming: tomorrow Tue 2026-12-29, .* Mon 2027-01-04\. Past: yesterday Sun 2026-12-27, .* Mon 2026-12-21\. Last week: Mon 2026-12-21, .* Sun 2026-12-27\.\nChannel: life\nAdd a call/);
  const hist = m.calls[1].input.slice(0, -1).map((x) => x.content).join("|"); assert.doesNotMatch(hist, /Now: Monday/);   // history is the plain messages; the line is made fresh each turn
  assert.match(last(m.calls[1]), /^Now: Monday 2026-12-28 21:00/);
});
test("69-1 the price follows the model, also what is written to the cache; the model and its effort can be set; a model without a price is refused before any call", async () => {
  const go = async (env) => { const home = mkHome(), m = await fakeModel([{ ...say("Fine."), usage: { input_tokens: 1000, output_tokens: 100, input_tokens_details: { cached_tokens: 500, cache_write_tokens: 200 } } }]); let o = ""; await new Promise((r) => { const p = spawn(process.execPath, [AGENT, "--home", home, "--channel", "life", "--session", "d1", "--message-id", "m1"], { env: { ...process.env, OPENAI_API_KEY: "k", OPENAI_BASE_URL: m.url, C_BACKOFF_MS: "0", ...env } }); p.stdout.on("data", (d) => (o += d)); p.on("close", r); p.stdin.end("what is on my reading list?"); }); m.close(); return { calls: m.calls, r: o ? JSON.parse(o.trim().split("\n").pop()) : null }; };
  const cost = (p) => (300 * p[0] + 200 * p[3] + 500 * p[1] + 100 * p[2]) / 1e6, near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
  let x = await go({}); assert.equal(x.calls[0].model, "gpt-6-luna"); assert.equal(x.calls[0].reasoning, undefined); near(x.r.cost, x.calls.length * cost([0.1, 0.01, 0.5, 0.125]));
  x = await go({ C_MODEL: "gpt-6.1-terra", C_EFFORT: "high" }); assert.equal(x.calls[0].model, "gpt-6.1-terra"); assert.deepEqual(x.calls[0].reasoning, { effort: "high" }); near(x.r.cost, x.calls.length * cost([1, 0.05, 5, 1.25])); x = await go({ C_MODEL: "gpt-6.2-sol" }); near(x.r.cost, x.calls.length * cost([2, 0.1, 10, 2.5]));
  x = await go({ C_MODEL: "gpt-9-nothing" }); assert.equal(x.calls.length, 0); assert.equal(x.r, null);
});
