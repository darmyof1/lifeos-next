import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { world, until, sleep } from "./world.mjs";
import { putFolder, ids, readJson } from "../../build/exchange.mjs";
import { GOOD } from "../../build/tests/fake.mjs";

// Handover 71: the channel next-build in the real service (fake Slack, fake model, the Builder played by hand).
const ORDER = "build me a page of my spending";
test("71-S1 next-build: an order, a draft in the thread, yes keeps it; a fact is still saved; a private value is stopped; a restart says nothing twice", async () => {
  const w = await world({ LIFEOS_BUILD_PORT: "18471" }), x = path.join(w.dir, "exchange"), O = path.join(x, "orders"), R = path.join(x, "results"); fs.mkdirSync(O, { recursive: true }); fs.mkdirSync(R); fs.writeFileSync(path.join(R, "alive"), "1");
  try {
    await w.start(); w.slack.say("next-life", "bought test-lamp 5"); await w.finals(1); w.slack.say("next-build", "bought test-kite 7"); await w.finals(2); assert.match(w.answers()[1], /Saved: test-kite, 7 DOP, paid/);
    const m = w.slack.say("next-build", ORDER); await w.finals(3); assert.equal(w.answers()[2], "I'm on it."); assert.equal(w.slack.bot()[2].username, "CIO"); await until(() => ids(O).length === 1, "the order"); assert.equal(readJson(path.join(O, "p0001-01/order.json")).text, ORDER);
    putFolder(R, "p0001-01", { "result.json": JSON.stringify({ state: "done", version: 1, summary: "It shows it." }), "make.py": GOOD }); const draft = () => w.slack.bot().filter((b) => /-draft/.test(b.text)); await until(() => draft().length === 1, "the draft " + w.out); assert.equal(draft()[0].thread_ts, m.ts); assert.equal(String(draft()[0].reply_broadcast ?? "true"), "true");
    const url = /http:\/\/localhost:(\d+)(\S+)/.exec(draft()[0].text), page = await new Promise((r) => http.get({ host: "127.0.0.1", port: url[1], path: url[2] }, (s) => { let b = ""; s.on("data", (d) => (b += d)); s.on("end", () => r([s.statusCode, b])); })); assert.equal(page[0], 200); assert.match(page[1], /what you spent/);
    await w.stop("SIGKILL"); await w.start(); await sleep(900); assert.equal(draft().length, 1); w.slack.say("next-build", "yes", { thread_ts: m.ts }); await until(() => w.answers().some((a) => /^Kept: Spending/.test(a)), "kept");
    w.slack.say("next-build", "add my card 4111 1111 1111 1111", { thread_ts: m.ts }); await until(() => w.answers().some((a) => /looks like a card number/.test(a)), "stopped"); await sleep(600); assert.equal(ids(O).length, 1); assert.ok(!w.model.calls.some((c) => JSON.stringify(c).includes("4111"))); assert.doesNotMatch(w.out, /spending|kite/);
  } finally { await w.close(); }
});
test("71-S2 a broken build folder never stops the records", async () => {
  const w = await world(); try { fs.mkdirSync(w.home, { recursive: true }); fs.writeFileSync(path.join(w.home, "build"), "no folder"); await w.start(); w.slack.say("next-life", "bought test-lamp 5"); await w.finals(1); assert.match(w.answers()[0], /Saved: test-lamp/); } finally { await w.close(); }
});
