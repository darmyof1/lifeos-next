import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { make } from "../../practice/oldfolder.mjs";
import { runImport, makePlan } from "../import.mjs";
import { goBack, sinceOf } from "../goback.mjs";
import { openStore } from "../../bus/src/store.js";
import { createBus } from "../../bus/src/bus.js";

// Handover 62, part D: the whole circle, invented data. Old folder -> import -> 40 saves of all kinds in the new system, while the old folder gets 3 lines of its own -> back.
const REPO = new URL("../..", import.meta.url).pathname, tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "back-")), SWITCH = Date.parse("2027-01-31T08:00:00-04:00");
const files = (d, r = "") => fs.readdirSync(path.join(d, r), { withFileTypes: true }).flatMap((x) => (x.isDirectory() ? files(d, path.join(r, x.name)) : [path.join(r, x.name)])).sort();
const snap = (d) => files(d).filter((f) => !/sqlite-(wal|shm)$/.test(f)).map((f) => f + "\n" + fs.readFileSync(path.join(d, f), "latin1")).join("\n");
async function circle() {
  const d = tmp(), old = path.join(d, "old"), home = path.join(d, "new"), truth = await make(old); runImport({ from: old, home });
  let t = SWITCH + 60000; const store = openStore(path.join(home, "bus/bus.sqlite"), { logDir: path.join(home, "bus/log"), now: () => t }), bus = createBus({ store, root: path.join(home, "workspaces"), now: () => t, wake: async () => ({ ok: true, text: "ok" }) }), T = { DOP: truth.totals.DOP.spent, USD: truth.totals.USD.spent };
  let n = 0; const p = async (x, ctx) => { t += 600000; const r = await bus.publish("coo", { request_id: "msg:new-" + ++n, ...x }, ctx); assert.equal(r.ok, true, JSON.stringify([x, r.error])); return r; }, buy = (item, amount, o = {}) => p({ type: "purchase.recorded", item, status: "paid", amount, owner: "clo", ...o });
  for (let i = 0; i < 12; i++) { await buy("new thing " + i, 100 + i); T.DOP += 100 + i; } await buy("tea", 70); await buy("tea", 70); T.DOP += 140; await buy("charger", 15.5, { currency: "USD" }); T.USD += 15.5; await buy("foam roller", 1200, { owner: "cho" }); T.DOP += 1200;
  await p({ type: "purchase.recorded", item: "sofa", status: "planned", amount: 30000, owner: "clo" }); await buy("sofa", 28000); T.DOP += 28000; await p({ type: "purchase.recorded", item: "sofa", status: "corrected", amount: 27500 }); T.DOP -= 500;
  await p({ type: "purchase.recorded", item: "patio umbrella", status: "corrected", amount: 2900 }); T.DOP -= 100; await p({ type: "purchase.recorded", item: "board game", status: "refunded", amount: 1900 }); T.DOP -= 1900; await p({ type: "purchase.recorded", item: "new thing 3", status: "refunded", amount: 103 }); T.DOP -= 103; await p({ type: "owner.changed", item: "foam roller", to_owner: "clo" }); await buy("case", 9, { currency: "USD", topic: "ecommerce purchases" }); T.USD += 9;
  await p({ type: "budget.set", item: "grocery", amount: 5000, period: "week" }); for (const [o, item, note] of [["cho", "sleep", "6 hours"], ["cho", "left knee pain", "back again"], ["clo", "guitar", "new strings"], ["clo", "garden", "planted basil"], ["cfo", "Fund Aurora", "checked"]]) await p({ type: "record.logged", owner: o, item, note });
  await p({ type: "record.logged", owner: "clo", topic: "tv shows", item: "x", values: { show: "Dark", season: "1", episode: "1" } }); for (let i = 0; i < 2; i++) await p({ type: "record.logged", owner: "clo", topic: "vehicle parts", item: "fuse", values: { part: "fuse", vehicle: "Honda", cost: "50" }, new: i > 0 });
  await p({ type: "topic.created", owner: "clo", name: "plants", fields: [{ name: "plant", type: "text", required: true }, { name: "done", type: "text" }] }); await p({ type: "record.logged", owner: "clo", topic: "plants", item: "fern", values: { plant: "fern", done: "watered" } }); await p({ type: "topic.field_added", owner: "clo", name: "plants", fields: [{ name: "place", type: "text" }] });
  const c = await p({ type: "calendar.requested", title: "Tax visit", domain: "CFO", start: "2027-02-10 09:00" }); await p({ type: "calendar.requested", title: "Tax visit", domain: "CFO", start: "2027-02-11 09:00", moves: c.event_id }); await p({ type: "calendar.requested", delete_of: "cos-20261102-0900-cos-01", ceo_words: "delete the boat trip", order: true }, { ceoMessage: "delete the boat trip" });
  await p({ type: "ceo.asked", question: "CHO or CLO?", options: ["CHO", "CLO"] }); assert.ok(n >= 40, String(n)); store.close();
  // meanwhile the old system wrote 3 lines of its own
  const own = [["cho/state/health-plan.md", "2027-02-01 | sleep | 8 hours | cho-20270201-0700 | cho-20270201-0700-cho-01"], ["clo/state/lifestyle.md", "2027-02-01 | umbrella stand | paid | 400 DOP | clo-20270201-0800 | clo-20270201-0800-clo-01"], ["cfo/state/budget.md", "2027-02-01 | umbrella stand | paid | 400 DOP | CLO | clo-20270201-0800 | clo-20270201-0800-clo-01"]]; T.DOP += 400;
  for (const [f, l] of own) { const x = path.join(old, f), s = fs.readFileSync(x); fs.appendFileSync(x, (s.at(-1) === 10 ? "" : "\n") + l + "\n"); }
  for (const k of Object.keys(T)) T[k] = Math.round(T[k] * 100) / 100; return { d, old, home, truth, T, own, n };
}
const count = (s, l) => s.split(/\r?\n/).filter((x) => x === l).length;

test("62-D1 the whole circle: every line of both sides is there exactly once, the old files are only longer, the totals are right", async () => {
  const { d, old, home, T, own } = await circle(), copy = path.join(d, "copy"); fs.cpSync(old, copy, { recursive: true }); const mine = snap(home);
  const dry = goBack({ home, since: SWITCH, to: copy, dry: true }); assert.equal(snap(copy), snap(old)); const r = goBack({ home, since: "2027-01-31 08:00", to: copy }); assert.deepEqual(dry.per_file, r.per_file); assert.equal(r.old_lines_unchanged, true); assert.equal(snap(home), mine, "the new system was only read");
  for (const f of files(old)) { const a = fs.readFileSync(path.join(old, f)), b = fs.readFileSync(path.join(copy, f)); assert.ok(b.subarray(0, a.length).equals(a), f); }
  // the new lines: what stands below the imported part of the files of the new system
  let k = 0; for (const f of files(path.join(home, "workspaces")).filter((x) => /state\/.*\.(md|csv)$/.test(x))) {
    const now = fs.readFileSync(path.join(home, "workspaces", f), "utf8").split("\n"), was = fs.existsSync(path.join(old, f)) ? fs.readFileSync(path.join(old, f), "utf8").split("\n") : [], back = fs.readFileSync(path.join(copy, fs.existsSync(path.join(copy, f)) ? f : f.replace("state/", "")), "utf8").split("\n");
    const mineNow = own.filter(([x]) => x === f).map(([, l]) => l), oldLines = was.filter((l) => l && !mineNow.includes(l.replace(/\r$/, ""))), fresh = [...now.filter(Boolean)]; for (const l of oldLines) { const i = fresh.indexOf(l); if (i >= 0) fresh.splice(i, 1); }
    k += fresh.length; const want = [...was.filter(Boolean), ...fresh].sort(); if (!/topics\.md$/.test(f)) assert.deepEqual(back.filter(Boolean).sort(), want, f); else for (const l of fresh) assert.equal(back.filter((x) => x === l).length, 1, l);
  }
  assert.ok(k > 60, String(k)); for (const [f, l] of own) assert.equal(count(fs.readFileSync(path.join(copy, f), "utf8"), l), 1);
  assert.ok(r.no_place >= 3); assert.equal(fs.readFileSync(path.join(copy, "from-the-new-system.md"), "utf8").trimEnd().split("\n").length, r.no_place + 1);
  // the totals, counted from the files of the copy alone (the old store does not know the new ones)
  fs.rmSync(path.join(copy, "goback-done.jsonl")); const t = makePlan(copy).report.totals; assert.deepEqual({ DOP: t.DOP.spent, USD: t.USD.spent }, T); assert.ok(Object.keys(r.cannot).length >= 4);
});

test("62-D2 a second run adds nothing; killed in the middle and started again: each line once", { timeout: 120000 }, async () => {
  const { d, old, home } = await circle(), whole = path.join(d, "whole"); fs.cpSync(old, whole, { recursive: true }); goBack({ home, since: SWITCH, to: whole }); const want = snap(whole); const again = goBack({ home, since: SWITCH, to: whole }); assert.equal(again.added, 0); assert.equal(snap(whole), want);
  const clean = (s) => s.replace(/goback-done\.jsonl\n[^]*?(?=\nclo\/|\ncfo\/|\ncho\/|$)/, ""); let killed = 0;
  await Promise.all([0, 1, 2].map(async (w) => { for (let k = 0; k < 10; k++) { const c = path.join(d, `c${w}-${k}`); fs.cpSync(old, c, { recursive: true });
    for (let j = 0; j < 3; j++) await new Promise((r) => { const x = spawn(process.execPath, ["--no-warnings", path.join(REPO, "app/goback.mjs"), "--home", home, "--since", "2027-01-31 08:00", "--to", c]), t = setTimeout(() => x.kill("SIGKILL"), 60 + ((k * 3 + w) * 7) + j * 25); x.on("exit", (_, s) => { clearTimeout(t); if (s) killed += 1; r(); }); });
    goBack({ home, since: SWITCH, to: c }); for (const f of files(whole).filter((x) => x !== "goback-done.jsonl")) assert.equal(fs.readFileSync(path.join(c, f), "utf8"), fs.readFileSync(path.join(whole, f), "utf8"), f); fs.rmSync(c, { recursive: true }); } }));
  assert.ok(killed > 30, "killed " + killed);
});

test("62-D3 only on a copy: the real folder is refused, also through a link, and allowed with --really; the time must be a time", async () => {
  const { d, old, home } = await circle(), live = path.join(d, "live"), run = (to, ...more) => spawnSync(process.execPath, ["--no-warnings", path.join(REPO, "app/goback.mjs"), "--home", home, "--since", "2027-01-31 08:00", "--to", to, ...more], { encoding: "utf8", env: { ...process.env, LIFEOS_OLD_LIVE: live } });
  fs.mkdirSync(live); fs.cpSync(old, path.join(live, "workspaces"), { recursive: true }); fs.symlinkSync(path.join(live, "workspaces"), path.join(d, "link")); const was = snap(live);
  fs.mkdirSync(path.join(d, "half")); for (const a of ["clo", "cho"]) fs.symlinkSync(path.join(live, "workspaces", a), path.join(d, "half", a));
  for (const x of [path.join(live, "workspaces"), path.join(d, "link"), path.join(d, "half")]) { const r = run(x); assert.equal(r.status, 1); assert.match(r.stderr, /real old folder/); } assert.equal(snap(live), was); assert.equal(run(path.join(live, "workspaces"), "--really").status, 0); assert.notEqual(snap(live), was);
  assert.equal(run(path.join(d, "nowhere")).status, 1); assert.throws(() => sinceOf("yesterday"), /must look like/); assert.equal(sinceOf("2027-01-31"), sinceOf("2027-01-31 00:00")); assert.equal(sinceOf("2027-01-31T12:00:00Z"), SWITCH); assert.throws(() => goBack({ home, since: SWITCH, to: home }), /old folder|separate/);
});

test("65-2j an imported record and an imported purchase are taken back and put back; the way back gets one new line each, nothing removed; no import runs over it", async () => {
  const { d, old, home } = await circle(), at = SWITCH + 90 * 86400000, w = () => { const store = openStore(path.join(home, "bus/bus.sqlite"), { logDir: path.join(home, "bus/log"), now: () => at }); return { store, bus: createBus({ store, root: path.join(home, "workspaces"), now: () => at, wake: async () => ({ ok: false }) }) }; };
  let { store, bus } = w(); const total = () => bus.read("cfo", { view: "spent" }).totals.DOP, before = total(), umbrella = bus.read("cfo", { view: "spent", item: "patio umbrella" }).spent; assert.ok(umbrella > 0); const id = store.imported().find((e) => e.type === "imported.purchase" && e.item === "patio umbrella").id; let n = 0; const p = (text, o = {}) => bus.publish("coo", { type: "record.takenback", follows: id, request_id: "tb" + ++n, ...o }, { ceoMessage: text });
  const r = await p("remove the patio umbrella purchase"); assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(Math.round((before - total()) * 100) / 100, umbrella, "with its correction"); assert.match((await p("remove the patio umbrella purchase")).error, /taken back already/); assert.equal((await p("put the patio umbrella purchase back", { status: "put back" })).ok, true); assert.equal(total(), before);
  await p("remove the patio umbrella purchase"); const rec = store.imported().find((e) => /^imported\.(record|event|text)$/.test(e.type) && /^clo\/.*\d*/.test(e.fields.sources?.[0]?.file ?? "") && /^\d{4}-/.test(e.fields.sources[0].text) && e.fields.sources?.length === 1 && /\.md$/.test(e.fields.sources[0].file)), line = rec.fields.sources[0].text; const t = await bus.publish("coo", { type: "record.takenback", request_id: "tb9", follows: rec.id }, { ceoMessage: "yes", confirmed: true }); assert.equal(t.ok, true, JSON.stringify(t)); assert.match(t.say.text, /^Taken back: /); assert.doesNotMatch(t.say.text, /bus-\d|seed-|clo-\d/);
  const hits = bus.read("coo", { view: "search", q: line.split("|")[1].trim() }).matches ?? []; assert.ok(!hits.some((m) => m.event_id === rec.id)); const c = await bus.compare(); assert.equal(c.same, true); store.close();
  const copy = path.join(d, "copy2"); fs.cpSync(old, copy, { recursive: true }); const g = goBack({ home, since: SWITCH, to: copy }); assert.equal(g.old_lines_unchanged, true); assert.equal(g.kinds["record.takenback"], 4); assert.ok(Object.keys(g.cannot).some((k) => /taken back/.test(k))); const all = files(copy).filter((f) => /\.(md|csv)$/.test(f)).map((f) => fs.readFileSync(path.join(copy, f), "utf8")).join("\n"); assert.ok((all.match(/taken back/g) ?? []).length >= 3); assert.equal(goBack({ home, since: SWITCH, to: copy }).added, 0); makePlan(copy);
  const again = path.join(d, "again"); fs.cpSync(home, again, { recursive: true }); const was = snap(again); assert.throws(() => runImport({ from: old, home: again }), /nothing was imported/); assert.equal(snap(again), was);   // as before: no import over a system that is in use
});
