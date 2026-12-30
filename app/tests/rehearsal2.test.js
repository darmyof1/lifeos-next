import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { runImport } from "../import.mjs";
import { leaveOut } from "../agent.mjs";
import { check as filter } from "../filter.mjs";
import { openStore } from "../../bus/src/store.js";
import { createBus } from "../../bus/src/bus.js";

// Handover 67, part B: what the real copy showed, each as an INVENTED line of the same form.
const REPO = new URL("../..", import.meta.url).pathname, seed = (h) => { const r = spawnSync(process.execPath, ["--no-warnings", path.join(REPO, "app/seed-topics.mjs"), path.join(h, "workspaces"), "--missing"], { encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); };
function moved(files) { const d = fs.mkdtempSync(path.join(os.tmpdir(), "reh2-")), old = path.join(d, "old"), h = path.join(d, "home"); for (const [f, t] of Object.entries(files)) { const [a, ...r] = f.split("/"), p = path.join(old, a, "state", ...r); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, t); } const report = runImport({ from: old, home: h }); const store = openStore(path.join(h, "bus/bus.sqlite"), { logDir: path.join(h, "bus/log") }); return { h, old, report, store, bus: createBus({ store, root: path.join(h, "workspaces"), wake: async () => ({ ok: false }) }), text: (a, f) => fs.readFileSync(path.join(h, "workspaces", a, "state", f), "utf8") }; }

test("67-B1 a list that is there already is never written over when the new lists are added, also when the old index calls it workout-tracker and not workout tracker; it is found under both names", async () => {
  const file = "# Workout tracker\n2026-11-02 | rowing machine | 20 min | x-1 | cho-20261102-0700-cho-01\n", index = "- workout-tracker | state/workout-tracker.md | columns not read | 2026-10-20\n", w = moved({ "cho/topics.md": index, "cho/workout-tracker.md": file, "clo/topics.md": "# topics\n", "clo/pet-care.md": "the cat likes the blue bowl\n" }); seed(w.h);
  assert.equal(w.text("cho", "workout-tracker.md"), file); assert.equal(w.text("clo", "pet-care.md"), "the cat likes the blue bowl\n"); assert.equal(w.text("cho", "topics.md").split("\n").filter((l) => /workout.tracker\.md/.test(l)).length, 1); assert.ok(w.text("cho", "topics.md").startsWith(index)); assert.match(w.text("clo", "topics.md"), /^pet care \| state\/pet-care\.md/m);
  const r = await w.bus.publish("coo", { type: "record.logged", owner: "cho", topic: "workout tracker", item: "rowing machine", values: { exercise: "rowing machine", duration: "25 min" }, request_id: "r1" }, { ceoMessage: "rowing machine 25 min" }); assert.equal(r.ok, true, JSON.stringify(r)); assert.ok(w.text("cho", "workout-tracker.md").startsWith(file)); assert.match(w.text("cho", "workout-tracker.md").slice(file.length), /rowing machine/); w.store.close();
});
const G = "k3v9q2m7x1c8b5n4t6r0wz2y8d", CAL = `name | start | end | status | run ID | event ID | requested by\nCLO - Kite day - 11212026-0001 | 2026-11-21 09:00 | 2026-11-21 10:00 | written | cos-1 | cos-20261101-0900-cos-01 | CEO | google=${G}\nCHO - Eye test - 11222026-0001 | 2026-11-22 09:00 | 2026-11-22 10:00 | written | cos-2 | cos-20261102-0900-cos-01 | CHO | privacy=high; google=${G}\nCLO - Canoe - 11232026-0001 | 2026-11-23 09:00 | 2026-11-23 10:00 | written | cos-3 | cos-20261103-0900-cos-01 | CEO | google=${G}; block=busy\n`;
test("67-B2 the number that Google gives a calendar entry never goes to the AI, and the entry itself is not lost for it; a real secret in the same place is still left out", () => {
  assert.equal(filter("google=" + G).ok, false, "the filter is as it was"); const w = moved({ "cos/calendar-journal.md": CAL + "CLO - Router - 11242026-0001 | 2026-11-24 09:00 | 2026-11-24 10:00 | written | cos-4 | cos-20261104-0900-cos-01 | CEO | password: Mango77x\n" }), b = w.bus; assert.equal(w.report.records.stopped, 4);
  for (const q of [{ view: "calendar", from: "2026-11-01", to: "2026-11-30" }, { view: "search", q: "canoe" }, { view: "search", q: "eye test" }, { view: "search", q: "kite" }]) { const r = b.read("coo", q); assert.ok(!JSON.stringify(r).includes(G), JSON.stringify(q)); const s = leaveOut(r); assert.match(JSON.stringify(s.value), q.q === "canoe" ? /Canoe.*busy/ : q.q === "eye test" ? /Eye test.*privacy=high/ : /Kite day/); assert.doesNotMatch(JSON.stringify(s.value), /Mango77x/); if (q.q) assert.equal(s.left, 0); }
  assert.match(JSON.stringify(leaveOut(b.read("coo", { view: "calendar", from: "2026-11-01", to: "2026-11-30" })).value), /Kite day.*Eye test.*Canoe/); assert.equal(w.text("cos", "calendar-journal.md").startsWith(CAL), true, "the file stays word for word"); w.store.close();
});
test("67-B3 a budget written by hand, without a date and columns, is a budget with its period; an ordinary line with an amount is not", () => {
  const w = moved({ "cfo/budget.md": "# Budget\n- weekly lemonade: 750 DOP\n- monthly boat repairs budget: 2,500 DOP\n- lemonade stand: 40 DOP\n" }), r = w.bus.read("cfo", { view: "budget" }); assert.equal(w.report.records.budgets, 2); assert.deepEqual(r.budgets.map((b) => [b.item, b.amount, b.currency, b.period]).sort(), [["monthly boat repairs budget", 2500, "DOP", "month"], ["weekly lemonade", 750, "DOP", "week"]]); w.store.close();
});
test("67-B4 a table with tabs: a found line says the names of its columns, and is found by them", () => {
  const w = moved({ "cho/nutrition-catalog.md": "# Food\n```tsv\nname\tgroup\tprotein (g)\tnote\nlentils\tbeans\t9\t\nkefir\tdairy\t4\tplain\n```\n" }); let r = w.bus.read("coo", { view: "search", q: "lentils" }); assert.equal(r.count, 1); assert.match(r.matches[0].line, /name: lentils; group: beans; protein \(g\): 9$/); r = w.bus.read("coo", { view: "search", q: "kefir protein" }); assert.equal(r.count, 1); assert.match(r.matches[0].line, /protein \(g\): 4; note: plain/); w.store.close();
});
test("67-B5 many entries that look like a card only all together: the one that completes it is left out and counted, not the whole list", () => {
  const e = [...Array(40)].map((_, i) => ({ name: `CLO - Walk ${"abcdefghij"[i % 10]} - 1121${2026}-00${String(i + 10)}`, start: "2026-11-21 09:00", end: "2026-11-21 10:00", event_id: "cos-20261101-0900-cos-01" })); e[3].name = "CLO - Visa papers - 11052026-0001"; let k = 0; while (filter([e[3], { name: `CLO - Bay ${k} - 11212026-0002` }]).ok && k < 99) k += 1; e[30].name = `CLO - Bay ${k} - 11212026-0002`;
  assert.ok(e.every((x) => filter(x).ok)); assert.equal(filter(e).ok, false); const r = leaveOut({ ok: true, view: "calendar", count: 40, entries: e }); assert.equal(r.left, 1); assert.equal(r.value.entries.length, 39); assert.equal(filter(r.value).ok, true); assert.ok(r.value.entries.some((x) => /Visa/.test(x.name)));
});
