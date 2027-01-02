import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { make } from "../../practice/oldfolder.mjs";
import { runImport, makePlan, moneyOf, dateOf } from "../import.mjs";
import { check as serviceCheck, handle } from "../agent.mjs";
import { check as filter } from "../filter.mjs";
import { openStore } from "../../bus/src/store.js";
import { createBus } from "../../bus/src/bus.js";
import { fakeModel } from "./world.mjs";

// Handover 62, part C. Invented data only.
const REPO = new URL("../..", import.meta.url).pathname, tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "imp-")), IMPORT = path.join(REPO, "app/import.mjs");
const under = (d, r = "") => fs.readdirSync(path.join(d, r), { withFileTypes: true }).flatMap((x) => (x.isDirectory() ? under(d, path.join(r, x.name)) : [path.join(r, x.name)])).sort();
const sums = (d) => under(d).map((f) => f + " " + createHash("sha256").update(fs.readFileSync(path.join(d, f))).digest("hex") + " " + fs.statSync(path.join(d, f)).mtimeMs).join("\n");
const open = (home) => { const store = openStore(path.join(home, "bus/bus.sqlite"), { logDir: path.join(home, "bus/log") }); const woken = []; return { store, woken, bus: createBus({ store, root: path.join(home, "workspaces"), wake: async (x) => { woken.push(x); return { ok: true, text: "ok" }; } }) }; };
const same = (home) => spawnSync(process.execPath, ["--no-warnings", path.join(REPO, "bus/compare-log.mjs"), path.join(home, "bus/log"), path.join(home, "bus/bus.sqlite")], { encoding: "utf8" });
// what a store holds, without the things that are new in every run (IDs made from the clock)
const picture = (home) => { const { store } = open(home), ids = new Map(store.imported().map((e) => [e.id, e.dedupe_key])); const r = store.imported().map((e) => [e.seq, e.dedupe_key, e.type, e.item, e.status, ids.get(e.follows) ?? null, e.fields_json, e.state].join("|")); store.close(); return r.join("\n") + "\n" + under(path.join(home, "workspaces")).map((f) => f + createHash("sha256").update(fs.readFileSync(path.join(home, "workspaces", f))).digest("hex")).join("\n"); };
const pubOk = async (bus, p) => { const r = await bus.publish("coo", p); assert.equal(r.ok, true, r.error); return r; };

test("62-C1 the totals, the counts, the old folder untouched, the files byte for byte, the log alone gives the same", async () => {
  const d = tmp(), old = path.join(d, "old"), home = path.join(d, "new"), truth = await make(old), before = sums(old);
  const dry = runImport({ from: old, home, dry: true }); assert.ok(!fs.existsSync(home)); assert.deepEqual(dry.totals, truth.totals);
  const r = runImport({ from: old, home }); assert.equal(sums(old), before, "the old folder is as it was");
  assert.deepEqual(r.totals, truth.totals); assert.equal(r.records.purchases, truth.purchases); assert.deepEqual(r.stopped_lines, truth.stopped); assert.equal(r.result.missing_after_reading_back, 0); assert.equal(r.result.log_and_store_the_same, true);
  assert.equal(r.lines.all, r.lines.understood + r.lines.text + r.lines.stopped + r.lines.tests); assert.equal(r.send_log_lines, 2); assert.deepEqual(r.not_text, ["clo/photo.jpg"]);
  for (const f of under(old).filter((x) => /state\//.test(x) && !/send-log/.test(x))) assert.ok(fs.readFileSync(path.join(old, f)).equals(fs.readFileSync(path.join(home, "workspaces", f))), f);
  assert.ok(!under(home).some((f) => /send-log/.test(f))); const c = same(home); assert.equal(c.status, 0, c.stdout);
  assert.equal(fs.readFileSync(path.join(home, "workspaces/cfo/state/topics.md"), "utf8"), fs.readFileSync(path.join(old, "cfo/topics.md"), "utf8"));   // the index that stood beside state
  // a second run adds nothing
  const one = picture(home), again = runImport({ from: old, home }); assert.equal(again.result.added, 0); assert.equal(again.files_copied, 0); assert.equal(picture(home), one);
  // the text of the stopped line is in no record and no log
  assert.ok(!fs.readdirSync(path.join(home, "bus/log")).some((f) => fs.readFileSync(path.join(home, "bus/log", f), "utf8").includes("Mango77"))); assert.ok(!JSON.stringify(r).includes("kettle") && !JSON.stringify(r).includes("Mango"));
});

test("62-C2 every line can be found by a question, word for word", async () => {
  const d = tmp(), old = path.join(d, "old"), home = path.join(d, "new"); await make(old); runImport({ from: old, home }); const { store, bus } = open(home); let n = 0;
  for (const f of under(old).filter((x) => /state\/.*\.(md|csv|txt)$/.test(x) && !/send-log/.test(x))) for (const l of new TextDecoder(/ideas/.test(f) ? "windows-1252" : "utf-8").decode(fs.readFileSync(path.join(old, f))).split(/\r?\n/)) {
    if (!l.trim() || /test-/.test(l) || !filter(l).ok) continue; n += 1;
    const [a, , file] = f.split("/"), hit = store.imported().find((e) => e.fields.sources.some((s) => s.file === `${a}/${file}` && s.text?.split(/\r?\n/).includes(l))); assert.ok(hit, f + ": " + l.slice(0, 60));
    const q = l.replace(/[|,;]/g, " ").slice(0, 200), r = bus.read("coo", { view: "search", q }); assert.ok(r.count >= 1 && !/some of them/.test(r.note ?? ""), "not found: " + l.slice(0, 80));
  }
  assert.ok(n > 90, String(n)); const find = (q, o = {}) => bus.read("coo", { view: "search", q, ...o });
  assert.match(find("graphite").matches[0].line, /not oil/); assert.match(find("Jarabacoa cabana Dona Ines").matches[0].line, /blue cabin/); assert.match(find("lighthouse").matches[0].line, /lighthouse/); assert.ok(find("lighthouse").matches[0].line.length < 700);
  assert.equal(find("left knee").newest, "2026-11-09"); assert.equal(find("The Bear", { from: "2026-11-15", to: "2026-11-15" }).count, 2); assert.equal(find("green ladder").count, 3); store.close();
});

test("62-C3 old purchases count like new ones: totals, a new payment of an old plan, a correction, a return, another owner", async () => {
  const d = tmp(), old = path.join(d, "old"), home = path.join(d, "new"), truth = await make(old); runImport({ from: old, home }); const { store, bus, woken } = open(home), spent = (o) => bus.read("coo", { view: "spent", ...o });
  assert.deepEqual(spent({}).totals, { DOP: truth.totals.DOP.spent, USD: truth.totals.USD.spent }); assert.equal(spent({ item: "green ladder" }).spent, 4650); assert.equal(spent({ item: "patio umbrella" }).spent, 3000); assert.equal(spent({ item: "café mug" }).spent, 500); assert.equal(spent({ item: "protein powder" }).spent, 2300); assert.equal(spent({ item: "yoga block" }).spent, 0); assert.equal(spent({ item: "desk fan" }).spent, 0); assert.equal(spent({ item: "lost parcel" }).found, false);
  assert.equal(spent({ from: "2026-11-20", to: "2026-11-20" }).spent, 18); assert.deepEqual(spent({ from: "2026-10-27", to: "2026-10-29" }).totals, { DOP: 2400, USD: 35.5 });
  let r = await bus.publish("coo", { type: "purchase.recorded", item: "patio umbrella", status: "corrected", amount: 2900, request_id: "n1" }, { ceoMessage: "the patio umbrella was 2900" }); assert.equal(r.ok, true, r.error); assert.equal(spent({ item: "patio umbrella" }).spent, 2900);
  assert.match(fs.readFileSync(path.join(home, "workspaces/clo/state/lifestyle.md"), "utf8").trimEnd().split("\n").at(-1), /corrected purchase \| 2900 DOP \| follows: loop-20261026-clo-02 \|/);   // the old line's own ID
  await pubOk(bus, { type: "purchase.recorded", item: "board game", status: "refunded", amount: 1900, request_id: "n2" }); assert.equal(spent({ item: "board game" }).spent, 0);
  await pubOk(bus, { type: "owner.changed", item: "usb hub", to_owner: "cho", request_id: "n3" }); await pubOk(bus, { type: "purchase.recorded", item: "accountant visit", status: "corrected", amount: 2700, request_id: "n4" });
  assert.equal(spent({ item: "usb hub", agent: "cho" }).spent, 950); assert.equal(spent({ item: "travel pillow", agent: "cho" }).spent, 22);
  const b = bus.read("coo", { view: "budget", item: "grocery" }).budgets[0]; assert.equal(b.amount, 4500); assert.equal(bus.read("coo", { view: "budget", item: "eating out" }).budgets[0].amount, 6000);
  assert.equal(bus.read("coo", { view: "calendar", title: "Dentist" }).entries.length, 1); assert.equal(bus.read("coo", { view: "calendar", title: "Piano" }).entries.length, 1); assert.equal(woken.length, 0); store.close(); assert.equal(same(home).status, 0);
});

test("77 A9 an old line keeps its own date, whatever its ID or the day of the import says; an event of the old bus keeps the day it happened", async () => {
  const d = tmp(), old = path.join(d, "old"), home = path.join(d, "new"); await make(old); fs.appendFileSync(path.join(old, "clo/state/lifestyle.md"), "2026-09-03 | copper funnel | paid | 510 DOP | run: loop-20261105 | event: loop-20261105-clo-09\n");
  const t = Date.parse("2026-12-05T16:00:00Z"), s0 = openStore(path.join(old, "bus/bus.sqlite"), { now: () => t }), b0 = createBus({ store: s0, root: old, now: () => t, wake: async () => ({ ok: true, text: "ok" }) }); await pubOk(b0, { type: "purchase.recorded", item: "silver whistle", status: "paid", amount: 620, currency: "DOP", owner: "clo", day: "2026-11-30", day_words: "on Monday", request_id: "w1" }); s0.close();
  runImport({ from: old, home }); const { store, bus } = open(home), spent = (o) => bus.read("coo", { view: "spent", ...o }).spent; assert.equal(spent({ item: "copper funnel", from: "2026-09-03", to: "2026-09-03" }), 510); assert.equal(spent({ item: "copper funnel", from: "2026-11-05", to: "2026-12-31" }), 0); assert.equal(spent({ item: "silver whistle", from: "2026-11-30", to: "2026-11-30" }), 620); store.close();
});

test("62-C4 old data starts nothing: no alert, no notice, no open question, no model call, no write to a file", async () => {
  const d = tmp(), old = path.join(d, "old"), home = path.join(d, "new"); await make(old); runImport({ from: old, home }); const files = sums(path.join(home, "workspaces")), alerts = path.join(d, "alerts"), cmd = path.join(d, "a.sh"); fs.writeFileSync(cmd, `#!/bin/sh\necho x >> ${alerts}\n`, { mode: 0o700 });
  const model = await fakeModel(); for (let i = 0; i < 3; i++) await serviceCheck(home, cmd); await new Promise((r) => setTimeout(r, 300));
  const { store, bus } = open(home); assert.equal(fs.existsSync(alerts), false); assert.equal(store.notices().length, 0); assert.deepEqual(bus.read("coo", { view: "open" }).open, []); assert.equal(store.unfinished().length, 0); assert.equal(model.calls.length, 0); assert.equal(sums(path.join(home, "workspaces")), files); store.close(); model.close();
});

test("62-C5 killed at any moment and started again: the same end as a run without a stop", { timeout: 120000 }, async () => {
  const d = tmp(), old = path.join(d, "old"); await make(old, { extra: 1500 }); const whole = path.join(d, "whole"), t0 = Date.now(); assert.equal(spawnSync(process.execPath, ["--no-warnings", IMPORT, "--from", old, "--home", whole]).status, 0); const ms = Date.now() - t0, want = picture(whole); let half = 0;
  await Promise.all([0, 1, 2].map(async (w) => { for (let k = 0; k < 8; k++) {
    const home = path.join(d, `k${w}-${k}`);
    for (const part of [0.15 + ((k * 3 + w) / 24) * 0.8, 0.5]) { const c = spawn(process.execPath, ["--no-warnings", IMPORT, "--from", old, "--home", home]); const t = setTimeout(() => c.kill("SIGKILL"), ms * part); await new Promise((r) => c.on("exit", (_, s) => { clearTimeout(t); if (s) half += 1; r(); })); }
    const r = runImport({ from: old, home }); assert.equal(r.result.log_and_store_the_same, true); assert.equal(picture(home), want, `run ${w}-${k}`); assert.equal(same(home).status, 0); fs.rmSync(home, { recursive: true });
  } })); assert.ok(half >= 20, "killed " + half);
});

test("62-C6 forms of a cell; wrong dates and unclear amounts are never repaired", () => {
  for (const [c, a, u] of [["1,250.50 DOP", 1250.5, "DOP"], ["RD$ 900", 900, "DOP"], ["USD 40", 40, "USD"], ["US$40", 40, "USD"], ["350", 350, null], ["12 euros", 12, "EUR"], ["1500 pesos", 1500, "DOP"]]) assert.deepEqual(moneyOf(c), { amount: a, currency: u }, c);
  for (const c of ["1.250 DOP", "1,25 DOP", "$40", "about 900", "900-950 DOP", "-300 DOP", "DOP", "900 kg", "1.250,50 EUR", "USD 40 DOP"]) assert.equal(moneyOf(c), null, c);
  assert.equal(dateOf("2026-02-31").wrong, true); assert.equal(dateOf("2026-13-01").date, null); assert.equal(dateOf("2028-02-29").date, "2028-02-29"); assert.equal(dateOf("31/12/2026"), null);
});

test("62-C7 pairs: one purchase or two", () => {
  const mk = (clo, cfo, csv = null) => { const d = tmp(); for (const a of ["clo", "cfo"]) fs.mkdirSync(path.join(d, a, "state"), { recursive: true }); fs.writeFileSync(path.join(d, "clo/state/lifestyle.md"), clo.join("\n")); fs.writeFileSync(path.join(d, "cfo/state/budget.md"), cfo.join("\n")); if (csv) fs.writeFileSync(path.join(d, "clo/state/orders.csv"), csv); return makePlan(d).report; };
  const L = "2026-11-01 | tea | paid | 100 DOP", F = L + " | CLO", spent = (r) => r.totals.DOP.spent;
  assert.equal(spent(mk([L], [F])), 100); assert.equal(spent(mk([L, L], [F, F])), 200); assert.equal(spent(mk([L, L], [F])), 200); assert.equal(spent(mk([L], [])), 100); assert.equal(spent(mk([], [F])), 100);
  assert.equal(spent(mk([L + " | r-1 | r-1-clo-01"], [F + " | r-1 | r-1-cfo-01"])), 100, "each agent made its own ID"); assert.equal(spent(mk([L + " | r-1 | r-1-clo-01", L + " | r-1 | r-1-clo-02"], [F + " | r-1 | r-1-clo-01", F + " | r-1 | r-1-clo-02"])), 200);
  assert.equal(spent(mk([L + " | r-1 | r-1-clo-01", "2026-11-01 | milk | paid | 50 DOP | r-1 | r-1-clo-01"], [])), 150, "one ID used for two things"); assert.equal(spent(mk([L], ["2026-11-01 | tea | paid | 100 DOP | CHO"])), 200, "another owner");
  assert.equal(spent(mk(["2026-11-01 | tea | planned | 100 DOP | r | r-1-clo-01", "2026-11-03 | tea | paid | 90 DOP | r | r-1-clo-01"], ["2026-11-01 | tea | planned | 100 DOP | CLO | r | r-1-clo-01", "2026-11-03 | tea | paid | 90 DOP | CLO | r | r-1-clo-01"])), 90, "one ID, planned then paid");
  assert.equal(spent(mk([], [F], 'date,item,amount,note\n2026-11-01,tea,100,paid\n')), 100, "a csv file and the CFO"); const w = mk([L + " | r | r-1-clo-01"], ["2026-11-01 | tea | paid | 110 DOP | CLO | r | r-1-clo-01"]); assert.equal(spent(w), 100); assert.equal(w.places_with_another_amount, 1);
});

test("62-C8 a place that is taken by another file, a missing folder, the same folder: it stops before it writes", async () => {
  const d = tmp(), old = path.join(d, "old"), home = path.join(d, "new"); await make(old); fs.mkdirSync(path.join(home, "workspaces/clo/state"), { recursive: true }); fs.writeFileSync(path.join(home, "workspaces/clo/state/lifestyle.md"), "something else\n");
  assert.throws(() => runImport({ from: old, home }), /another file in this place/); assert.deepEqual(under(home), ["workspaces/clo/state/lifestyle.md"]); assert.throws(() => runImport({ from: path.join(d, "no"), home }), /no <agent>/); assert.throws(() => runImport({ from: old, home: path.join(old, "x") }), /two separate/);
});

test("62-C9 the model never sees the stopped line, and gets the rest of the file", async () => {
  const d = tmp(), old = path.join(d, "old"), home = path.join(d, "new"); await make(old, { extra: 300 }); runImport({ from: old, home }); const { leaveOut, readState } = await import("../agent.mjs"), { store, bus } = open(home);
  const s = leaveOut(bus.read("coo", { view: "search", q: "wifi" })); assert.ok(!JSON.stringify(s.value).includes("Mango77")); assert.equal(s.left, 1);
  const f = leaveOut(readState(path.join(home, "workspaces"), "clo/state/lifestyle.md")); assert.ok(!f.value.text.includes("Mango77")); assert.match(f.value.text, /graphite/); assert.equal(f.left, 1);
  const g = leaveOut(readState(path.join(home, "workspaces"), "cfo/state/budget.md")); assert.equal(g.left, 0, "an ordinary file is not left out"); store.close();
});

test("62-C10 one thing with another ending or accent is that thing; two that fit are asked about", async () => {
  const d = tmp(), old = path.join(d, "old"), home = path.join(d, "new"); await make(old); runImport({ from: old, home }); const { store, bus } = open(home), spent = (item) => bus.read("coo", { view: "spent", item });
  for (const x of ["café mugs", "cafe mug", "Cafe Mugs"]) assert.equal(spent(x).spent, 500, x); assert.equal(spent("yoga blocks").spent, 0); assert.equal(spent("mug").found, false);
  for (const i of ["cafe mug", "café mugs"]) await pubOk(bus, { type: "purchase.recorded", item: i, status: "paid", amount: 10, owner: "clo", request_id: i }); assert.equal(spent("cafe mugs").found, false); assert.equal(spent("cafe mugs").closest.length >= 2, true); store.close();
});

test("62-C11 a long file shows its newest lines and says that it was cut; a long line shows its start, the words and its end; a picture is not read as text", async () => {
  const d = tmp(), old = path.join(d, "old"), home = path.join(d, "new"); await make(old, { extra: 3000 }); runImport({ from: old, home }); const { readState } = await import("../agent.mjs"), W = path.join(home, "workspaces"), { store, bus } = open(home);
  const all = fs.readFileSync(path.join(W, "clo/state/lifestyle.md"), "utf8"), r = readState(W, "clo/state/lifestyle.md"); assert.ok(all.length > 40000 && r.text.length < 21000); assert.ok(r.text.endsWith(all.slice(-5000)), "the newest lines"); assert.ok(r.text.startsWith("# Lifestyle"), "the head"); assert.match(r.cut ?? "", /search/);
  for (const l of r.text.split("\n")) if (l && !/^\[/.test(l)) assert.ok(all.split("\n").includes(l), "only whole lines: " + l.slice(0, 50));
  const s = readState(W, "cho/state/health-plan.md"); assert.equal(s.text, fs.readFileSync(path.join(W, "cho/state/health-plan.md"), "utf8")); assert.equal(s.cut, undefined); assert.equal(readState(W, "clo/state/photo.jpg").ok, false);
  const m = bus.read("coo", { view: "search", q: "evening walk" }).matches[0].line; assert.match(m, /^2026-11-04 \| a very long/); assert.match(m, /lighthouse/); assert.ok(m.length < 700, String(m.length)); store.close();
});
