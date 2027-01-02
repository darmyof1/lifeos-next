import test from "node:test";
import { leftAsked } from "./helpers.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { execFileSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { mkHome, say, callsOf } from "./helpers.mjs";
import { openStore } from "../../bus/src/store.js";
import { createBus } from "../../bus/src/bus.js";

// Handover 66, part A: a number never gets the wrong unit. Invented data; the model is a script.
process.env.C_BACKOFF_MS = "0,0,0"; process.env.OPENAI_API_KEY = "test-not-a-key";
const APP = new URL("..", import.meta.url).pathname, ast = (days = 0) => new Date(Date.now() - 4 * 3600000 + days * 86400000).toISOString().slice(0, 10);
let script = [], got = []; const srv = http.createServer((req, res) => { let b = ""; req.on("data", (d) => (b += d)); req.on("end", () => { const q_ = JSON.parse(b); if (got.length && leftAsked(q_)) { res.writeHead(200, { "content-type": "application/json" }); return res.end(JSON.stringify(script[Math.min(got.length, script.length) - 1])); } got.push(q_); const x = script[Math.min(got.length, script.length) - 1]; res.writeHead(x ? 200 : 500, { "content-type": "application/json" }); res.end(JSON.stringify(x ?? {})); }); });
await new Promise((r) => srv.listen(0, r)); process.env.OPENAI_BASE_URL = `http://127.0.0.1:${srv.address().port}`; test.after(() => { srv.close(); srv.closeAllConnections(); });
const { handle } = await import("../agent.mjs"); let n = 0;
const HIS = { "body weight": "lb", "gym weight": "lb", distance: "km", "body length": "in" };
function home(units = HIS) { const h = mkHome(); for (const o of ["cho", "cfo"]) fs.writeFileSync(path.join(h, "workspaces", o, "state", "topics.md"), "# topics\n"); execFileSync(process.execPath, [APP + "seed-topics.mjs", path.join(h, "workspaces")]);
  fs.rmSync(path.join(h, "workspaces/coo/state/settings.md"), { force: true }); if (units) fs.writeFileSync(path.join(h, "workspaces/coo/state/settings.md"), "# settings\n" + Object.entries(units).map(([k, u]) => `2026-12-01 | unit | ${k} | ${u} | seed\n`).join("")); return h; }
async function send(h, text, answers = [], o = {}) { script = answers; got = []; const r = await handle({ home: h, channel: o.channel ?? "health", messageId: o.id ?? "m" + ++n, text }); return { ...r, models: got }; }
const pub = (a) => ["bus_publish", a], body = (values, o = {}) => callsOf(pub({ type: "record.logged", owner: "cho", topic: "body measurements", item: "weight", values, ...o })), gym = (values) => callsOf(pub({ type: "record.logged", owner: "cho", topic: "workout tracker", item: values.exercise, values })), ok = say("OK");
const file = (h, f) => fs.readFileSync(path.join(h, "workspaces", f), "utf8"), BM = "cho/state/body-measurements.md", WT = "cho/state/workout-tracker.md", old = (h, f, l) => fs.appendFileSync(path.join(h, "workspaces", f), l + "\n");
async function look(h, view) { const store = openStore(path.join(h, "bus/bus.sqlite"), { logDir: path.join(h, "bus/log") }), bus = createBus({ store, root: path.join(h, "workspaces"), wake: async () => ({ ok: false }) }); try { return typeof view === "function" ? view(store) : bus.read("coo", view); } finally { store.close(); } }
const rows = (h, q) => { const d = new DatabaseSync(path.join(h, "bus/bus.sqlite")); try { return d.prepare(q).all(); } finally { d.close(); } };

test("66-A1a the unit he says is saved with his number, whatever the model writes (also when the model converts)", async () => {
  for (const [t, v, want] of [["176 pounds this morning", "176 kg", /weight 176 lb\b/], ["176 pounds this morning", "79.8", /weight 176 lb\b/], ["pesé 176 libras hoy", "176", /weight 176 lb\b/], ["I weigh 80 kilos", "80", /weight 80 kg\b/], ["I weigh 80 kilos", "176.4 lb", /weight 80 kg\b/], ["peso 79,8 kg", "79.8 lb", /weight 79\.8 kg\b/], ["one hundred seventy six pounds", "176", /weight 176 lb\b/], ["ochenta kilos", "80", /weight 80 kg\b/], ["176lbs", "176", /weight 176 lb\b/]]) {
    const h = home(), r = await send(h, t, [body({ weight: v }), ok]); assert.match(r.reply, want, `${t} / ${v}: ${r.reply}`); assert.match(file(h, BM), want); }
  for (const [t, vals, want] of [["waist 34 inches", { waist: "34 cm" }, /waist 34 in\b/], ["cintura 86 cm", { waist: "86" }, /waist 86 cm\b/], ["cintura 34 pulgadas", { waist: "86.4" }, /waist 34 in\b/], ["I am 5 ft 11", { height: "180 cm" }, /height 71 in\b/], ["I am 5'11\"", { height: "5'11\"" }, /height 71 in\b/]]) { const h = home(), r = await send(h, t, [body(vals), ok]); assert.match(r.reply, want, `${t}: ${r.reply}`); }
  for (const [t, vals, want] of [["ran 5 miles in 50 minutes", { exercise: "run", distance: "8.05", duration: "50" }, /50 min \| 5 mi \|/], ["corrí 5 millas", { exercise: "run", distance: "5 km" }, /\| 5 mi \|/], ["ran a 5k", { exercise: "run", distance: "5" }, /\| 5 km \|/], ["bench 4x8 at 135 lb", { exercise: "bench", sets: "4", reps: "8", weight: "61.2" }, /\| 4 \| 8 \| 135 lb \|/], ["press de banca 60 kilos", { exercise: "bench", weight: "60 lb" }, /\| 60 kg \|/], ["yoga for 2 hours", { exercise: "yoga", duration: "2" }, /\| 2 h \|/], ["biked 1 hour 25 minutes", { exercise: "bike", duration: "85" }, /\| 85 min \|/]]) {
    const h = home(), r = await send(h, t, [gym(vals), ok]); assert.match(r.reply, /^Saved: workout tracker/m, t + ": " + r.reply); assert.match(file(h, WT), want, t); }
});
test("66-A1b also in a free note, and 'in' of 'in the morning' or 'mpg' is no unit", async () => {
  const h = home(), note = (note, o = {}) => callsOf(pub({ type: "record.logged", owner: "cho", item: "outing", note, ...o })); await send(h, "walked 3 miles with Ana", [note("walked 3 km with Ana"), ok]); assert.match(file(h, "cho/state/health-plan.md"), /walked 3 mi(?:les)? with Ana/); assert.doesNotMatch(file(h, "cho/state/health-plan.md"), /3 km/);
  await send(h, "carried a 20 pound bag", [note("carried a 9.1 kg bag"), ok]); assert.match(file(h, "cho/state/health-plan.md"), /carried a 20 (?:lb|pounds?) bag/);
  const { quantities } = await import("../../bus/src/units.js"); for (const s of ["woke at 5 in the morning", "3 in a row", "it does 30 mpg", "going 10 km/h", "paid 5 kings"]) for (const d of ["mass", "length", "distance"]) assert.deepEqual(quantities(s, d), [], s);
});
test("66-A2 one unit for comparisons, averages and the week, his; a line without a unit is not used and is counted", async () => {
  const h = home(); old(h, BM, `${ast(-6)} | weight 80 kg | | seed-w-1`); old(h, BM, `${ast(-4)} | weight 176 lb | | seed-w-2`); old(h, BM, `${ast(-3)} | weight 81 | | seed-w-3`);
  const r = await send(h, "weight 175 pounds", [body({ weight: "175" }), ok]), out = JSON.parse(r.models[1].input.find((x) => x.type === "function_call_output").output); assert.equal(out.last_time.weight.value, 176); assert.equal(out.last_time.weight.difference, -1); assert.equal(out.last_time.weight.unit, "lb");
  const w = await look(h, { view: "numbers", item: "weight", topic: "body measurements" }); assert.equal(w.unit, "lb"); assert.equal(w.count, 3); assert.equal(w.average, 175.8); assert.equal(w.lines_without_a_unit, 1);
  const g = await look(h, { view: "week" }); assert.equal(g.body.unit, "lb"); assert.equal(g.body.first_weight.value, 176.4); assert.equal(g.body.last_weight.value, 175); assert.equal(g.body.change, -1.4);
  const k = await send(h, "79 kg today", [body({ weight: "79" }), ok]), o2 = JSON.parse(k.models[1].input.find((x) => x.type === "function_call_output").output); assert.equal(o2.last_time.weight.value, 175); assert.equal(o2.last_time.weight.difference, -0.8, "79 kg are 174.2 lb");
  assert.match(file(h, BM), /weight 80 kg \| \| seed-w-1\n.*weight 176 lb \| \| seed-w-2\n.*weight 81 \| \| seed-w-3\n/, "the old lines stay word for word");
  old(h, WT, `${ast(-5)} | run | | | | | | | | | | 30 min | 5 km | | | | seed-r-1`); const m = await send(h, "ran 3 miles", [gym({ exercise: "run", distance: "3" }), ok]), o3 = JSON.parse(m.models[1].input.find((x) => x.type === "function_call_output").output); assert.equal(o3.last_time.distance.unit, "km"); assert.equal(o3.last_time.distance.difference, -0.2);
});
test("66-A3 no unit said: his standard; the model cannot change it; not chosen yet: he is asked once, and it is remembered", async () => {
  const h = home(); let r = await send(h, "weight 176", [body({ weight: "176 kg" }), ok]); assert.match(r.reply, /weight 176 lb/); r = await send(h, "bench 135", [gym({ exercise: "bench", weight: "135 kg" }), ok]); assert.match(file(h, WT), /135 lb/); r = await send(h, "ran 5", [gym({ exercise: "run", distance: "5 miles" }), ok]); assert.match(file(h, WT), /\| 5 km \|/); r = await send(h, "waist 34", [body({ waist: "34" }), ok]); assert.match(r.reply, /waist 34 in/);
  r = await send(h, "hello", [callsOf(pub({ type: "setting.changed", item: "body weight", unit: "kg" })), say("Hello.")]); r = await send(h, "weight 175", [body({ weight: "175" }), ok]); assert.match(r.reply, /175 lb/);
  const k = home(null); r = await send(k, "weight 176", [body({ weight: "176" }), say("How much is that?")]); assert.equal(r.reply, "Not saved yet: 176 pounds or kg?"); assert.doesNotMatch(file(k, BM), /176/);
  r = await send(k, "pounds"); assert.equal(r.calls, 0); assert.match(r.reply, /^Saved: body measurements: weight 176 lb$/m); assert.match(file(k, "coo/state/settings.md"), /unit \| body weight \| lb/); assert.equal(rows(k, "select * from events where type = 'setting.changed' and state = 'done'").length, 1);
  r = await send(k, "weight 175", [body({ weight: "175" }), ok]); assert.match(r.reply, /weight 175 lb/);
});
test("66-A5 no unit said and his standard gives a jump of more than 20 percent: asked; with a unit it is saved as he said it", async () => {
  const h = home(); old(h, BM, `${ast(-6)} | weight 80 kg | | seed-w-1`); let r = await send(h, "weight 80", [body({ weight: "80" }), ok]); assert.equal(r.reply, "Not saved yet: 80 pounds or kg?"); assert.doesNotMatch(file(h, BM), /80 lb/);
  r = await send(h, "kg, sorry"); assert.match(r.reply, /^Saved: body measurements: weight 80 kg$/m); assert.doesNotMatch(r.reply, /Remembered/); r = await send(h, "weight 120 pounds", [body({ weight: "120" }), ok]); assert.match(r.reply, /weight 120 lb/);
  const k = home({ ...HIS, "body weight": "kg" }); old(k, BM, `${ast(-6)} | weight 80 kg | | seed-w-1`); r = await send(k, "weight 176", [body({ weight: "176" }), ok]); assert.equal(r.reply, "Not saved yet: 176 kg or pounds?"); r = await send(k, "what a day", [say("Tell me.")]); r = await send(k, "pounds", [say("What do you mean?")]); assert.doesNotMatch(file(k, BM), /176/, "only as the very next message");
  const g = home(); old(g, WT, `${ast(-5)} | run | | | | | | | | | | 30 min | 5 km | | | | seed-r-1`); r = await send(g, "ran 10 today", [gym({ exercise: "run", distance: "10" }), ok]); assert.match(file(g, WT), /\| 10 km \|/, "another distance is no wrong unit"); 
});
test("66-A6 a correction in the next message keeps the unit, or takes the one he says", async () => {
  const h = home(), fix = async (v) => [body(v, { replaces: await look(h, (s) => s.search({ type: "record.logged", limit: 1 })[0].id) }), ok]; await send(h, "weight 80 kg", [body({ weight: "80" }), ok]); let r = await send(h, "sorry, I meant 79", await fix({ weight: "79" })); assert.match(r.reply, /^Changed: weight 80 kg to weight 79 kg$/m); assert.match(file(h, BM), /weight 79 kg/);
  await send(h, "weight 176", [body({ weight: "176" }), ok]); r = await send(h, "sorry, 174 pounds", await fix({ weight: "174" })); assert.match(file(h, BM), /weight 174 lb/); await send(h, "waist 34", [body({ waist: "34" }), ok]); r = await send(h, "no, cm", await fix({ waist: "34 cm" })); assert.match(file(h, BM), /waist 34 cm/);
});
test("66-A7 a weight that the model puts in the text field is moved to the number; what he lost stays text", async () => {
  const h = home(); let r = await send(h, "peso 80,5 kg", [body({ other: "peso 80,5 kg" }), ok]); assert.match(r.reply, /^Saved: body measurements: weight 80\.5 kg$/m); r = await send(h, "I weigh 176", [body({ other: "weight 176" }), ok]); assert.match(r.reply, /weight 176 lb$/m);
  r = await send(h, "lost 4 pounds", [body({ other: "weight loss 4 pounds" }), ok]); assert.match(r.reply, /weight loss 4 (?:pounds|lb)/); assert.equal((await look(h, { view: "numbers", item: "weight", topic: "body measurements" })).count, 2);
});
