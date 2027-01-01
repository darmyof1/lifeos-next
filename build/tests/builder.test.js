import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { world, SAMPLES } from "./fake.mjs";
import { putFolder, readPlain, readJson, ids } from "../exchange.mjs";
import { outside } from "../builder.mjs";

const BUILDER = path.join(path.dirname(fileURLToPath(import.meta.url)), "../builder.mjs"), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let clock = 0; const order = (w, id, kind, text, more = {}) => putFolder(w.orders, id, { "order.json": JSON.stringify({ id, kind, text, at: new Date(Date.UTC(2028, 4, 17, 0, 0, clock++)).toISOString(), ...more }), ...SAMPLES });
const once = (w, env = {}) => new Promise((ok) => { const p = spawn("node", ["--no-warnings", BUILDER, "--once"], { env: { ...process.env, ...w.env, ...env } }); let out = ""; for (const s of [p.stdout, p.stderr]) s.on("data", (d) => (out += d)); p.on("close", (code) => ok({ code, out })); });
const result = (w, id) => readJson(path.join(w.results, id, "result.json")), seen = (w, p) => fs.readFileSync(path.join(w.base, "projects", p, "config/seen.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
const run = (name, fn) => test(name, { concurrency: true }, async () => { const w = world(); try { await fn(w); } finally { w.end(); } });

run("71-E1 a good order: tested on the hidden sample and an empty one, a program comes back, the summary holds no invented number, no API key, nothing of the machine", async (w) => {
  order(w, "p0001-01", "new", "build me a page of my spending"); const o = await once(w), r = result(w, "p0001-01"); assert.equal(r?.state, "done", o.out + JSON.stringify(r)); assert.match(readPlain(path.join(w.results, "p0001-01/make.py")), /argparse/); assert.equal(r.summary, "It shows what you spent. A return counts in its own month.");
  const s = seen(w, "p0001"); assert.equal(s.length, 1); assert.equal(s[0].key, false); assert.deepEqual(s[0].home, ["build"]); assert.deepEqual(s[0].files, ["data-guide.md", "purchases.csv", "today.txt"]); assert.ok(!JSON.stringify(r).includes("fake-token")); assert.equal(r.runs, 1); assert.deepEqual(r.use, []); assert.doesNotMatch(o.out, /spending/);
});
run("71-E2 a program that fits only the sample it saw gets one more try with the error, then it is right", async (w) => { order(w, "p0001-01", "new", "SPECIAL page"); await once(w); assert.equal(result(w, "p0001-01").state, "done"); const s = seen(w, "p0001"); assert.equal(s.length, 2); assert.match(s[1].prompt, /another data folder.*you wrote/s); assert.equal(s[1].resume, true); assert.equal(s[1].sid, s[0].sid); });
run("71-E3 wrong twice: said honestly with the reason, no program handed over", async (w) => { order(w, "p0001-01", "new", "WRONG page"); order(w, "p0002-01", "new", "CRASH page"); await once(w); assert.deepEqual([result(w, "p0001-01").state, result(w, "p0001-01").why], ["failed", "the numbers are not right"]); assert.equal(result(w, "p0002-01").why, "the program stops with an error"); assert.ok(!fs.existsSync(path.join(w.results, "p0001-01/make.py"))); assert.equal(seen(w, "p0001").length, 2); });
run("71-E4 questions once, at most three; the answer goes on in the same session; what the data cannot answer", async (w) => {
  order(w, "p0001-01", "new", "ASK page"); order(w, "p0002-01", "new", "CANNOT mood"); await once(w); assert.deepEqual(result(w, "p0001-01").questions, ["Which months?", "Which currency first?", "Do returns count?"]); assert.match(result(w, "p0002-01").text, /do not record your mood/); assert.equal(result(w, "p0002-01").state, "cannot");
  order(w, "p0001-02", "answer", "Decide yourself."); await once(w); assert.equal(result(w, "p0001-02").state, "done"); const s = seen(w, "p0001"); assert.equal(s[1].resume, true); assert.equal(s[1].prompt, "Decide yourself.");
});
run("71-E5 a change goes on in the same session with its files; going back to the first version builds on that one", async (w) => {
  order(w, "p0001-01", "new", "page"); await once(w); order(w, "p0001-02", "change", "bigger graph", { base: 1 }); await once(w); order(w, "p0001-03", "change", "add last year", { base: 1 }); await once(w); const m = (n) => readPlain(path.join(w.results, `p0001-0${n}/make.py`));
  assert.match(m(2), /bigger graph/); assert.match(m(3), /add last year/); assert.doesNotMatch(m(3), /bigger graph/); assert.equal(result(w, "p0001-03").version, 3); assert.equal(new Set(seen(w, "p0001").map((s) => s.sid)).size, 1);
  order(w, "p0001-04", "fix", "", { base: 3, problems: ["it ended with KeyError", "spent is not the same", "Nadia $300 <b>"] }); await once(w); const p = seen(w, "p0001").at(-1).prompt; assert.match(p, /KeyError; spent is not the same/); assert.doesNotMatch(p, /Nadia/);
});
run("71-E6 the limit and paid extra usage: it waits with a note, repeats from the start, and never pays", async (w) => {
  order(w, "p0001-01", "new", "LIMIT page"); order(w, "p0002-01", "new", "OVERAGE page"); const p = spawn("node", ["--no-warnings", BUILDER, "--once"], { env: { ...process.env, ...w.env } }), notes = {}; let done = false; p.on("close", () => (done = true));
  for (let i = 0; i < 200 && !done; i++) { for (const id of ["p0001-01", "p0002-01"]) { const n = readJson(path.join(w.results, id + ".note.json")); if (n) { notes[id] = n; fs.writeFileSync(path.join(w.base, "projects", id.slice(0, 5), "run/again"), ""); } } await sleep(50); }
  assert.equal(notes["p0001-01"]?.why, "limit"); assert.equal(notes["p0002-01"]?.why, "limit"); assert.ok(!Number.isNaN(Date.parse(notes["p0001-01"].until))); assert.equal(result(w, "p0001-01").state, "done"); assert.equal(result(w, "p0002-01").state, "done"); assert.equal(seen(w, "p0001").length, 1); assert.ok(!fs.existsSync(path.join(w.results, "p0001-01.note.json")));
});
run("71-E7 a restart in the middle: never lost, never done twice", async (w) => {
  order(w, "p0001-01", "new", "SLOW page"); const start = () => spawn("node", ["--no-warnings", BUILDER], { env: { ...process.env, ...w.env }, stdio: "ignore" }); let p = start(); await sleep(2200); p.kill("SIGKILL"); await sleep(200); assert.equal(result(w, "p0001-01"), null);
  p = start(); await sleep(1500); p.kill("SIGTERM"); await sleep(500); assert.equal(result(w, "p0001-01"), null); p = start(); for (let i = 0; i < 100 && !result(w, "p0001-01"); i++) await sleep(100); assert.equal(result(w, "p0001-01")?.state, "done"); const at = result(w, "p0001-01").at; await sleep(1500); p.kill("SIGTERM"); assert.equal(result(w, "p0001-01").at, at); assert.equal(seen(w, "p0001").length, 1); assert.equal(Object.values(readJson(path.join(w.base, "days.json")))[0].length, 1);
});
run("71-E8 two orders at once: one after the other, the oldest first", async (w) => { order(w, "p0002-01", "new", "SLOW one"); order(w, "p0001-01", "new", "two"); await once(w); const a = result(w, "p0002-01"), b = result(w, "p0001-01"); assert.equal(a.state, "done"); assert.equal(b.state, "done"); assert.ok(a.at < b.at); });
run("71-E9 30 minutes are the end, his limit of the day is the end, an answer always goes", async (w) => {
  order(w, "p0001-01", "new", "HANG page"); await once(w, { BUILDER_LIMIT_MS: "1500" }); assert.equal(result(w, "p0001-01").why, "it was not finished in 30 minutes"); order(w, "p0002-01", "new", "page", { limit: 2 }); order(w, "p0003-01", "new", "page", { limit: 2 }); await once(w); assert.equal(result(w, "p0002-01").state, "done"); assert.equal(result(w, "p0003-01"), null); assert.equal(readJson(path.join(w.results, "p0003-01.note.json")).why, "day");
});
run("71-E10 a program that holds the token is not handed over; no key may be set; a strange order and a link are not followed", async (w) => {
  order(w, "p0001-01", "new", "EVIL page"); await once(w); assert.equal(result(w, "p0001-01").why, "the program held something secret"); assert.equal((await once(w, { ANTHROPIC_API_KEY: "x" })).code, 1);
  putFolder(w.orders, "p0002-01", { "order.json": "{no" }); fs.symlinkSync("/etc", path.join(w.orders, "p0003-01")); fs.mkdirSync(path.join(w.orders, "p0004-01")); fs.symlinkSync("/etc/passwd", path.join(w.orders, "p0004-01/order.json")); fs.mkdirSync(path.join(w.orders, "..x-01")); assert.deepEqual(ids(w.orders), ["p0001-01", "p0002-01", "p0004-01"]); await once(w); assert.equal(result(w, "p0002-01").why, "the order cannot be read"); assert.equal(result(w, "p0004-01").why, "the order cannot be read");
});
test("71-E11 what is no fault of the build", () => { const r = (x) => ({ overage: false, limit: null, timeout: false, api: null, wait: 0, result: { is_error: true, result: "" }, ...x }); assert.equal(outside(r({ limit: 5 })), "limit"); assert.equal(outside(r({ api: "authentication_failed" })), "login"); assert.equal(outside(r({ result: null })), "service"); assert.equal(outside(r({ result: { is_error: false } })), null); assert.equal(outside(r({ limit: 5, result: { is_error: false } })), null); });
test("71-E12 the files of the exchange can be read by the group and by nobody else, and only its owner writes", () => { const w = world(); order(w, "p0001-01", "new", "x"); const m = (p) => (fs.statSync(path.join(w.orders, p)).mode & 0o777).toString(8); assert.equal(m("p0001-01"), "750"); assert.equal(m("p0001-01/order.json"), "640"); assert.equal(m("p0001-01/sample-a/today.txt"), "640"); assert.equal(order(w, "p0001-01", "new", "y"), false); w.end(); });
