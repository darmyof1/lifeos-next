import test from "node:test";
import assert from "node:assert/strict";
import { setup } from "./helpers.js";

// Handover 61, found in the check round: the model sends empty fields ("from": ""). Reading the calendar then failed, and since no error text goes to the model any more it gave up.
const EMPTY = { q: "", agent: "", item: "", status: "", type: "", since_hours: 0, include_tests: false, from: "", to: "", title: "", limit: 50 };
test("61-R1 an empty field counts as not given, in every view", async () => {
  const t = setup(); await t.bus.publish("coo", { type: "calendar.requested", title: "Tax appointment", start: "2027-04-08 14:00", request_id: "a" });
  assert.equal(t.bus.read("coo", { ...EMPTY, view: "calendar" }).entries.length, 1); assert.equal(t.bus.read("coo", { ...EMPTY, view: "calendar", title: "tax" }).entries.length, 1); assert.equal(t.bus.read("coo", { ...EMPTY, view: "calendar", from: "2027-04-01" }).entries.length, 1);
  for (const view of ["open", "events", "budget"]) assert.equal(t.bus.read("coo", { ...EMPTY, view }).ok, true, view);
});
test("61-R2 a date that is no date gets an answer that says what to correct", () => {
  const r = setup().bus.read("coo", { view: "calendar", from: "April" }); assert.equal(r.ok, false); assert.match(r.error, /YYYY-MM-DD/);
});
import fs from "node:fs";
import path from "node:path";
import { cleanOwn } from "../../app/program.mjs";
test("61-R3 a watched show without its topic is not stored as a loose note (it lost the season and the episode)", async () => {
  const t = setup(), dir = path.join(t.root, "clo", "state"), rec = { type: "record.logged", owner: "clo", item: "Arrow", note: "Watched Arrow" }; fs.copyFileSync(new URL("../../app/topics/clo/tv-shows.yaml", import.meta.url), path.join(dir, "tv-shows.topic.yaml"));
  const r = await t.bus.publish("coo", { ...rec, request_id: "a" }); assert.equal(r.ok, false); assert.match(r.error, /topic tv shows/); assert.equal(t.store.counts().events, 0);
  assert.equal((await t.bus.publish("coo", { ...rec, item: "sunset", note: "watched the sunset", new: true, request_id: "b" })).ok, true);
});
test("61-R4 a loose (one hour) above the Saved line of a calendar entry is dropped, a clash stays", () => {
  const says = [{ saved: true, text: "Saved: calendar: Dentist, 2027-01-05 15:00 to 16:00" }];
  assert.equal(cleanOwn("(one hour).", says, "dentist at 3pm").own, ""); assert.match(cleanOwn("It overlaps the gym for one hour.", says, "dentist at 3pm").own, /overlaps/);
});
test("62-E2 a watched show with the general topic lifestyle is not stored as a loose note either", async () => {
  const t = setup(), dir = path.join(t.root, "clo", "state"); fs.copyFileSync(new URL("../../app/topics/clo/tv-shows.yaml", import.meta.url), path.join(dir, "tv-shows.topic.yaml")); fs.appendFileSync(path.join(dir, "topics.md"), "lifestyle | state/lifestyle.md | columns not read | 2026-11-01\n");
  const r = await t.bus.publish("coo", { type: "record.logged", owner: "clo", item: "Arrow", note: "Watched Arrow", topic: "lifestyle", request_id: "a" }); assert.equal(r.ok, false, JSON.stringify(r)); assert.match(r.error, /topic tv shows/); assert.equal(t.store.counts().events, 0);
});
