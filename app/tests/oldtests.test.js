import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { runImport } from "../import.mjs";
import * as own from "../oldtests.mjs";
import * as agent from "../agent.mjs";
import { openStore } from "../../bus/src/store.js";
import { createBus } from "../../bus/src/bus.js";

// Handover 68: old tests are not his life. All lines are INVENTED, of the forms the real copy has.
const NOW = Date.parse("2026-12-30T12:00:00-04:00"), dir = () => fs.mkdtempSync(path.join(os.tmpdir(), "h68-"));
function moved(files, more = {}) {
  const d = dir(), old = path.join(d, "old"), h = path.join(d, "home"), dec = path.join(d, "decisions", "old-tests.json"), look = path.join(d, "look-at-this.txt");
  for (const [f, t] of Object.entries(files)) { const [a, ...r] = f.split("/"), p = path.join(old, a, "state", ...r); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, t); }
  const again = (home = h) => { const report = runImport({ from: old, home, decisions: dec, look, ...more }), store = openStore(path.join(home, "bus/bus.sqlite"), { logDir: path.join(home, "bus/log") }), bus = createBus({ store, root: path.join(home, "workspaces"), wake: async () => ({ ok: false }), now: () => NOW }); return { report, store, bus, read: (q) => bus.read("coo", q) }; };
  return { d, old, dec, look, again, ...again() };
}
const LIFE = `# lifestyle - synthetic (loop 7)
2026-12-05 — test-lantern7 | planned purchase | DOP 137 | planned for someday (date not decided) | run ID: loop8-live-7b | event ID: loop8-live-7b-clo-01
2026-12-05 — test-lantern7 | paid purchase | DOP 142 | planned purchase event ID: loop8-live-7b-clo-01 | run ID: loop8-live-7c | event ID: loop8-live-7c-clo-01
2026-12-19 — garden bench | paid purchase | DOP 900 | planned purchase event ID: coo-20261205-0900-clo-01 | run ID: coo-20261219-0900 | event ID: coo-20261219-0900-clo-01
2026-12-07 | copper pan | paid | 300 DOP | run ID: loop8-h46-k-3 | event ID: loop8-h46-k-3-clo-01
2026-12-08 | watched Harbor Lights | test-show entry | run ID: loop8-h43-2 | event ID: loop8-h43-2-clo-01
`;

test("68-A1 a purchase of our own live tests is kept as a test and counts nowhere, also when its name stands behind the date; a purchase of his has its name", () => {
  const w = moved({ "clo/lifestyle.md": LIFE }), m = w.read({ view: "month" }), s = w.read({ view: "spent", from: "2026-12-01", to: "2026-12-31" });
  assert.deepEqual(s.totals, { DOP: 900 }); assert.deepEqual(s.purchases.map((x) => x.item), ["garden bench"]); assert.equal(m.money.purchases, 1); assert.deepEqual(m.money.spent, { DOP: 900 }); assert.equal(m.open, undefined);
  assert.equal(w.report.lines.tests, 5, "the heading of the loop too"); const lines = w.report.files.find((f) => f.file === "clo/lifestyle.md"); assert.equal(lines.lines, lines.understood + lines.text + lines.stopped + lines.tests);
  assert.equal(w.store.db.prepare("select count(*) n from events where type = 'imported.test' and test = 1").get().n, 5); w.store.close();
});

test("68-A2 the same for sleep, workouts, records, the calendar and budgets: in no number, list, week, search or file; there when he asks for tests", () => {
  const w = moved({
    "cho/topics.md": "workout tracker | state/workout-tracker.md | date, exercise, sets, reps, weight, note, run ID, event ID\ntest-juggling | state/test-juggling.md | date, minutes, run ID, event ID\n",
    "cho/health-plan.md": "2026-12-28 | sleep | 7 hours | run ID: coo-20261228-0800 | event ID: coo-20261228-0800-cho-01\n2026-12-29 | sleep | 3 hours | run ID: loop8-h50-s-1 | event ID: loop8-h50-s-1-cho-01\n",
    "cho/workout-tracker.md": "date | exercise | sets | reps | weight | note | run ID | event ID\n2026-12-28 | rowing | 3 | 10 | 40 lb | — | coo-20261228-0900 | coo-20261228-0900-cho-01\n2026-12-28 | test-pullups | 3 | 10 | 40 lb | — | coo-20261228-0901 | coo-20261228-0901-cho-01\n",
    "cho/test-juggling.md": "2026-12-28 | 15 | coo-20261228-1000 | coo-20261228-1000-cho-01\n",
    "cos/calendar-journal.md": "name | start | end | status | run ID | event ID | requested by\nCLO - Kite day - 12312026-0001 | 2026-12-31 09:00 | 2026-12-31 10:00 | written | coo-20261220-0900 | coo-20261220-0900-cos-01 | CEO\nCLO - test-Raft trip - 12312026-0002 | 2026-12-31 11:00 | 2026-12-31 12:00 | written | coo-20261220-0901 | coo-20261220-0901-cos-01 | CEO\nCLO - test-Barge trip - 12312026-0003 | 2026-12-31 13:00 | 2026-12-31 14:00 | written | coo-20261220-0902 | coo-20261220-0902-cos-01 | CEO | google=k3v9q2m7x1c8b5n4t6r0wz2y8d\n",
    "cfo/budget.md": "2026-12-01 | lemonade budget | 500 DOP per month | budget set | coo-20261201-0900-cfo-01\n2026-12-02 | test-ribbon budget | 70 DOP per month | budget set | coo-20261202-0900-cfo-01\n",
  });
  assert.equal(spawnSync(process.execPath, ["--no-warnings", new URL("../seed-topics.mjs", import.meta.url).pathname, path.join(w.d, "home", "workspaces"), "--missing"]).status, 0);
  assert.deepEqual([w.read({ view: "numbers", item: "sleep" }).count, w.read({ view: "numbers", item: "sleep" }).average], [1, 7]); const k = w.read({ view: "week" }); assert.deepEqual(Object.keys(k.training.kinds), ["rowing"]); assert.deepEqual(k.calendar.comes.map((x) => x.title), ["Kite day"]);
  assert.deepEqual(w.read({ view: "calendar" }).entries.map((x) => x.name), ["CLO - Kite day - 12312026-0001"]); assert.deepEqual(w.read({ view: "budget" }).budgets.map((b) => b.item), ["lemonade budget"]);
  for (const q of ["pullups", "raft", "barge", "ribbon", "juggling"]) { assert.equal(w.read({ view: "search", q }).count, 0, q); assert.ok(w.read({ view: "search", q, include_tests: true }).count >= 1, q + " when he asks for tests"); }
  const names = w.read({ view: "topics", agent: "cho" }).topics.map((t) => t.topic); assert.ok(names.includes("workout tracker")); assert.ok(!names.includes("test-juggling"));
  const file = fs.readFileSync(path.join(w.d, "home/workspaces/cos/state/calendar-journal.md"), "utf8"); assert.match(file, /Raft/, "the file stays word for word"); assert.doesNotMatch(w.bus.visibleText("cos", "calendar-journal.md", file), /Raft|Barge/); assert.match(w.bus.visibleText("cos", "calendar-journal.md", file), /Kite day/); w.store.close();
});

const ASKS = { "clo/lifestyle.md": `2026-12-05 — garden bench | paid purchase | 900 DOP | run ID: coo-20261205-0900 | event ID: coo-20261205-0900-clo-01
2026-12-19 — paper kite | paid purchase | 53 DOP | a test of the list | run ID: coo-20261219-0900 | event ID: coo-20261219-0900-clo-01
2026-12-07 — blue rope | paid purchase | 57 DOP | run ID: coo-20261207-0900 | event ID: coo-20261207-0900-clo-01
2026-12-08 | test-blue jar | note | run ID: loop8-h44-1 | event ID: loop8-h44-1-clo-01
`, "cho/health-plan.md": "2026-12-09 | blood test | fasting, 8 am | run ID: coo-20261209-0900 | event ID: coo-20261209-0900-cho-01\n" };
test("68-A3 what is not certain is not decided: one private list with a number, his answer in numbers, kept as a checksum, used again by the next import", () => {
  const w0 = dir(), repo = path.join(w0, "public"); fs.mkdirSync(repo); fs.writeFileSync(path.join(repo, "results.txt"), "live run coo-20261207-0900 passed\n");
  const w = moved(ASKS, { known: repo }); assert.equal(w.report.lines.unsure, 3); assert.equal(w.report.lines.tests, 1); assert.deepEqual(w.read({ view: "spent" }).totals, { DOP: 1010 }, "still counted: nothing is decided");
  const t = fs.readFileSync(w.look, "utf8"); assert.equal(fs.statSync(w.look).mode & 0o777, 0o600); const line = (re) => Number(new RegExp(`^\\s*(\\d+)\\. .*${re}`, "m").exec(t.replace(/\n {5,}/g, " "))?.[1]); const kite = line("paper kite"), rope = line("blue rope"), blood = line("blood test"), jar = line("test-blue jar"); assert.deepEqual([kite, rope, blood].sort(), [1, 2, 3]); assert.equal(jar, 4, "the certain ones after the uncertain ones"); assert.doesNotMatch(t, /garden bench/);
  assert.match(t.replace(/\n {5,}/g, " "), /blood test[^\n]*my guess: real/); assert.match(t.replace(/\n {5,}/g, " "), /paper kite[^\n]*my guess: test/);
  const r = own.applyAnswer({ answer: `${kite}, ${rope} are tests, the rest is real`, look: w.look, decisions: w.dec }); assert.deepEqual(r, { tests: 2, real: 1, open: 0 }); assert.equal(fs.statSync(w.dec).mode & 0o777, 0o600); assert.doesNotMatch(fs.readFileSync(w.dec, "utf8"), /kite|rope|blood|DOP|2026/i); w.store.close();
  const b = w.again(path.join(w.d, "home2")); assert.deepEqual(b.read({ view: "spent" }).totals, { DOP: 900 }); assert.equal(b.report.lines.unsure, 0); assert.equal(b.report.lines.tests, 3); assert.equal(b.read({ view: "search", q: "blood test" }).count, 1); b.store.close();
});
test("68-A4 his answer in numbers: ranges, all, a certain one that is real after all; what is not clear changes nothing", () => {
  const p = (s) => { const r = own.readAnswer(s, 9, 12); return r.error ? "?" : [...r.is].sort((a, b) => a[0] - b[0]).map(([n, v]) => n + v[0]).join(" "); };
  assert.equal(p("3, 5 to 7 are tests, the rest is real"), "1r 2r 3t 4r 5t 6t 7t 8r 9r"); assert.equal(p("3 5-6 tests, rest real"), "1r 2r 3t 4r 5t 6t 7r 8r 9r"); assert.equal(p("all are tests"), "1t 2t 3t 4t 5t 6t 7t 8t 9t"); assert.equal(p("all real"), "1r 2r 3r 4r 5r 6r 7r 8r 9r"); assert.equal(p("2 is real, 11 is real"), "2r 11r"); assert.equal(p("tests: 1, 2; real: 3 and 4"), "1t 2t 3r 4r"); assert.equal(p("everything is real except 4 and 5"), "1r 2r 3r 4t 5t 6r 7r 8r 9r");
  for (const s of ["", "3", "13 is a test", "3 is a test, 3 is real", "7 to 5 are tests", "hello"]) assert.equal(p(s), "?", s);
});

const HEAD = "columns: date, site, item, amount, order no, status, courier, shipper, tracking, pounds, import cost DOP, price/pound DOP, total DOP, note, run ID, event ID\n", shopLine = (d, item, a, total, note = "—", n = 1) => `${d} | Hillshop | ${item} | ${a} | N-${n} | sent | — | — | — | 1 | 0 | 0 | ${total} | ${note} | 1766000000.10000${n} | 1766000000.10000${n}-clo-0${n}\n`;
test("68-B2 the currency of an amount without one comes from its column or the heading when that is clear, and it is kept where it came from; else it is not recorded", () => {
  let w = moved({ "clo/ecommerce-purchases.md": HEAD + shopLine("2026-12-10", "desk fan", "20.50", "1230") + shopLine("2026-12-11", "wool hat", "11", "—", "—", 2) + shopLine("2026-12-12", "tent peg", "3", "0", "paid in USD", 3) }); const of = (n) => w.store.imported("imported.purchase").find((e) => e.item === n).fields;
  assert.deepEqual([of("desk fan").amount, of("desk fan").currency, of("desk fan").currency_from], [1230, "DOP", "column: total DOP"]); assert.deepEqual([of("wool hat").amount, of("wool hat").currency], [11, null]); assert.deepEqual([of("tent peg").amount, of("tent peg").currency, of("tent peg").currency_from], [3, "USD", "note"]);
  const s = w.read({ view: "spent", from: "2026-12-01", to: "2026-12-31" }); assert.deepEqual(s.totals, { DOP: 1230, USD: 3 }); assert.deepEqual(s.not_counted, { without_a_currency: 1 }); assert.equal(w.read({ view: "month" }).money.spent.null, undefined); w.store.close();
  w = moved({ "clo/ecommerce-purchases.md": "# Orders, all amounts in USD\ncolumns: date, item, amount, tracking, event ID\n2026-12-10 | desk fan | 20.50 | T1 | x-clo-01\n" }); assert.deepEqual([of("desk fan").currency, of("desk fan").currency_from], ["USD", "heading"]); w.store.close();
  w = moved({ "clo/ecommerce-purchases.md": "columns: date, item, amount, tracking, event ID\n2026-12-10 | desk fan | 950 | T1 | x-clo-01\n", "cfo/budget.md": "2026-12-10 | desk fan | paid | 950 DOP | CLO | x-clo-01\n" }); assert.equal(w.store.imported("imported.purchase").length, 1); assert.deepEqual([of("desk fan").currency, of("desk fan").currency_from], ["DOP", "another line of the same purchase"]); w.store.close();
  w = moved({ "clo/ecommerce-purchases.md": "columns: date, item, price (USD), tracking, event ID\n2026-12-10 | desk fan | 20.50 | T1 | x-clo-01\n" }); assert.deepEqual([of("desk fan").amount, of("desk fan").currency, of("desk fan").currency_from], [20.5, "USD", "column: price (USD)"]); w.store.close();
});
test("68-B3 a total for a time says how many entries have no date and are not in it, and the program says it when the answer does not", () => {
  const w = moved({ "clo/ecommerce-purchases.md": HEAD + shopLine("not recorded", "desk fan", "20.50", "1230") + shopLine("not recorded", "wool hat", "11", "660", "—", 2) + shopLine("2026-12-12", "tent peg", "3", "180", "—", 3) }), T = "2 online purchases have no date and are not in this.";
  const s = w.read({ view: "spent", from: "2026-12-01", to: "2026-12-31" }); assert.deepEqual(s.not_counted, { without_a_date: 2 }); assert.equal(s.tell_ceo, T); assert.equal(w.read({ view: "spent" }).not_counted, undefined); assert.equal(w.read({ view: "month" }).money.tell_ceo, T);
  assert.equal(agent.notCountedLine([s], "You spent 180 DOP this month."), T); assert.equal(agent.notCountedLine([s], "You spent 180 DOP; 2 purchases have no date, so they are not in it."), ""); assert.equal(agent.notCountedLine([s], "You slept 7 hours."), ""); assert.equal(agent.notCountedLine([s], "You spent 180 DOP. Two online purchases have no date and aren't included."), "", "not said twice"); w.store.close();
});
test("68-B4 a thing that is there only as a test, or nowhere, is simply not recorded: no other name is offered, no question back, no word test", () => {
  const w = moved({ "clo/lifestyle.md": LIFE });
  for (const item of ["lantern7", "copper pan", "hot air balloon"]) for (const q of [{ view: "spent", item }, { view: "events", item }, { view: "search", q: item }]) { const r = w.read(q), s = JSON.stringify(r); assert.ok(!r.found && !r.count, s); assert.match(r.note ?? "", /Nothing recorded about/, s); assert.doesNotMatch(s, /test|which one|lantern7 |planned/i, s); }
  assert.deepEqual(w.read({ view: "spent", item: "garden bensh" }).closest, ["garden bench"], "a slip of the pen is still found"); w.store.close();
});
test("68-B1 a list of purchases names every item; when there are more than it shows, it says so", () => {
  const day = (i) => String(1 + (i % 28)).padStart(2, "0"), name = (i) => "wooden toy " + (i + 1);
  const w = moved({ "clo/lifestyle.md": Array.from({ length: 43 }, (_, i) => `2026-12-${day(i)} — ${name(i)} | paid purchase | DOP ${i + 110} | planned purchase event ID: coo-20261201-0900-clo-01 | run ID: coo-20261219-${1000 + i} | event ID: coo-20261219-${1000 + i}-clo-01`).join("\n") + "\n" });
  const s = w.read({ view: "spent" }); assert.equal(s.paid_events, 43); assert.equal(s.purchases.length, 40); assert.ok(s.purchases.every((x) => /^wooden toy \d+$/.test(x.item))); assert.match(s.note, /43 purchases, the newest 40 are shown/); w.store.close();
});
test("68-X1 an import that was stopped in the middle of one line of the log and started again: nothing is lost, and it says so; a log line that was changed is still seen", () => {
  const w = moved({ "clo/lifestyle.md": LIFE }), log = path.join(w.d, "home/bus/log"), f = fs.readdirSync(log)[0], b = fs.readFileSync(path.join(log, f)), ends = []; b.forEach((x, i) => x === 10 && ends.push(i)); w.store.close();
  const start = (name, bytes) => { const h = path.join(w.d, name), l = path.join(h, "bus/log"); fs.mkdirSync(l, { recursive: true }); openStore(path.join(h, "bus/bus.sqlite"), { logDir: l }).close(); fs.writeFileSync(path.join(l, f), bytes); return h; };
  for (const at of [ends[0] + 1, ends[2] + 1, ends[2] + 60, ends.at(-2) + 30]) { const r = runImport({ from: w.old, home: start("cut" + at, b.subarray(0, at)) }).result; assert.equal(r.log_and_store_the_same, true, "cut at " + at); assert.equal(r.missing_after_reading_back, 0); }
  const h = path.join(w.d, "home"); fs.writeFileSync(path.join(log, f), b.toString().replace("garden bench", "garden wench")); assert.equal(runImport({ from: w.old, home: h }).result.log_and_store_the_same, false);
});
