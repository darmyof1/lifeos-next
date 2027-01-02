import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { setup, lines } from "./helpers.js";
import { loadDef } from "../src/topicdef.js";

// handover 59 point 3: topics with fields that code checks
const mk = () => {
  const t = setup();
  for (const [o, names] of [["cho", "health plan"], ["clo", "lifestyle"], ["cfo", "budget"]]) fs.writeFileSync(path.join(t.root, o, "state", "topics.md"), `# topics\n${names} | state/${o}.md | columns not read | 2026-11-01\n`);
  fs.appendFileSync(path.join(t.root, "cho", "state", "topics.md"), "body measurements | state/body-measurements.md | date, time of day, measurement details (weight, waist), notes/comments, run ID, event ID | 2026-11-01\n");
  fs.writeFileSync(path.join(t.root, "cho", "state", "body-measurements.md"), "# body\n");
  execFileSync("node", [new URL("../../app/seed-topics.mjs", import.meta.url).pathname, t.root.replace(/$/, "")].map(String), { stdio: "pipe" });
  return t;
};
const rec = (t, topic, values, o = {}) => t.bus.publish("coo", { type: "record.logged", owner: topic === "body measurements" ? "cho" : "clo", item: values?.show ?? topic, topic, values, request_id: o.request_id ?? "q1", ...o });
const tv = (t) => t.read("clo", "tv-shows.md").split("\n").filter(Boolean).slice(1);

test("59-3a Arrow s1e2 is complete: stored with typed values, and the line is made from them", async () => {
  const t = mk(); const r = await rec(t, "tv shows", { Show: "Arrow", SEASON: "1", episode: 2 });
  assert.equal(r.ok, true, JSON.stringify(r)); assert.match(tv(t)[0], /Arrow \| 1 \| 2 \| watching/);
  assert.deepEqual(t.store.get(r.event_id).fields.data, { show: "Arrow", season: 1, episode: 2, status: "watching" });
  assert.equal(r.say.text.replace(/, on \w+ \d+ \w+$/, ""), "Saved: tv shows: Arrow, season 1, episode 2, watching");   // at night the line names the day
});
test("59-3b Watched Arrow: nothing is stored and the result names season and episode", async () => {
  const t = mk(); const r = await rec(t, "tv shows", { show: "Arrow" });
  assert.equal(r.ok, false); assert.deepEqual(r.missing, ["season", "episode"]); assert.equal(tv(t).length, 0); assert.equal(r.say.text, "Not saved yet: tv shows. I still need the season and the episode");
});
test("59-3c I dropped Arrow is complete", async () => {
  const t = mk(); const r = await rec(t, "tv shows", { show: "Arrow", status: "Dropped" }); assert.equal(r.ok, true, JSON.stringify(r)); assert.match(tv(t)[0], /dropped/);
});
test("59-3d a wrong type, a wrong choice, a rating out of range, an unknown field: refused, nothing stored", async () => {
  const t = mk();
  for (const v of [{ season: "one" }, { status: "paused" }, { rating: 11 }, { colour: "red" }]) { const r = await rec(t, "tv shows", { show: "Arrow", season: 1, episode: 1, ...v }); assert.equal(r.ok, false, JSON.stringify(v)); }
  assert.equal(tv(t).length, 0);
});
test("59-3e body measurements: real number fields, code puts them in measurement details", async () => {
  const t = mk(); const r = await rec(t, "body measurements", { weight: "79.8 kg", Waist: 89, "body-fat": "18%" });
  assert.equal(r.ok, true, JSON.stringify(r)); assert.match(t.read("cho", "body-measurements.md"), /weight 79\.8 kg, waist 89 cm, body fat 18%/);
  assert.equal(t.store.get(r.event_id).fields.data.weight, 79.8);
});
test("59-3f no measurement at all is refused; a measurement in the note is refused", async () => {
  const t = mk(); assert.equal((await rec(t, "body measurements", { "time of day": "morning" })).ok, false);
  const r = await t.bus.publish("coo", { type: "record.logged", owner: "cho", item: "body measurements", topic: "body measurements", note: "weight 80.2", request_id: "n1" }); assert.equal(r.ok, false); assert.match(r.error, /weight/);
  const s = await t.bus.publish("coo", { type: "record.logged", owner: "cho", item: "weight", note: "weight 80.2 this morning", request_id: "n2" }); assert.equal(s.ok, false); assert.match(s.error, /body measurements/);
  assert.equal(lines(t.read("cho", "body-measurements.md"), "80.2").length, 0);
});
const plants = { type: "topic.created", owner: "clo", name: "plants", fields: [{ name: "plant", required: true }, { name: "what", required: true }, { name: "height", type: "number", unit: "cm" }], request_id: "t1" };
test("59-3g a new topic with fields: code writes the definition, and records are checked against it", async () => {
  const t = mk(); const r = await t.bus.publish("coo", plants);
  assert.equal(r.ok, true, JSON.stringify(r)); assert.deepEqual(r.required, ["plant", "what"]); assert.deepEqual(loadDef(t.root, "clo", "Plants").fields.map((f) => f.name), ["plant", "what", "height"]);
  assert.deepEqual((await rec(t, "plants", { plant: "monstera" })).missing, ["what"]);
  assert.equal((await rec(t, "plants", { plant: "monstera", what: "watered" }, { request_id: "q2" })).ok, true);
  assert.equal(t.bus.read("coo", { view: "topics", agent: "clo" }).topics.find((x) => x.topic === "plants").fields.length, 3);
});
test("59-3h a new optional field later: old lines stay, the new value is written with its name", async () => {
  const t = mk(); await t.bus.publish("coo", plants); await rec(t, "plants", { plant: "monstera", what: "watered" }, { request_id: "q2" });
  const before = t.read("clo", "plants.md");
  const r = await t.bus.publish("coo", { type: "topic.field_added", owner: "clo", name: "plants", fields: [{ name: "soil", required: true }], request_id: "t2" });
  assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(loadDef(t.root, "clo", "plants").fields[3].required, undefined);
  assert.equal((await rec(t, "plants", { plant: "fern", what: "potted", soil: "peat" }, { request_id: "q3" })).ok, true);
  assert.ok(t.read("clo", "plants.md").startsWith(before)); assert.match(t.read("clo", "plants.md"), /soil peat/);
});
test("59-3i vehicle maintenance in the csv: a field without a column is kept in the note", async () => {
  const t = mk(); fs.writeFileSync(path.join(t.root, "clo", "state", "vehicle-maintenance.md"), "");
  fs.writeFileSync(path.join(t.root, "clo", "state", "vehicle-maintenance.csv"), "date,work,vehicle,cost,note,event ID\n");
  const idx = path.join(t.root, "clo", "state", "topics.md"); fs.writeFileSync(idx, fs.readFileSync(idx, "utf8").replace(/^vehicle maintenance \|.*$/m, "vehicle maintenance | state/vehicle-maintenance.csv | columns not read | 2026-11-01"));
  const r = await rec(t, "vehicle maintenance", { work: "oil change", vehicle: "Honda", km: "84,000" });
  assert.equal(r.ok, true, JSON.stringify(r)); assert.match(t.read("clo", "vehicle-maintenance.csv"), /"oil change","Honda",[^\n]*km 84000/);
});
