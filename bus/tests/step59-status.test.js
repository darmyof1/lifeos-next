import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { checkValues, parseDef } from "../src/topicdef.js";

// found by the check round of handover 59: "Watched Arrow" was stored with status finished, a word he never said, so season and episode were not asked for
const tv = parseDef(fs.readFileSync(new URL("../../app/topics/clo/tv-shows.yaml", import.meta.url), "utf8"));
const go = (status, message) => checkValues(tv, { show: "Arrow", status }, "", message);

test("59-3j a status his words do not support counts for nothing: season and episode are asked for", () => {
  for (const s of ["finished", "dropped", "planned"]) assert.deepEqual(go(s, "Watched Arrow").missing, ["season", "episode"], s);
});
test("59-3k with his word for it the status stands", () => {
  for (const [s, m] of [["finished", "I finished Arrow"], ["finished", "done with the last episode of Arrow, I completed it"], ["dropped", "I dropped Arrow"], ["dropped", "I stopped watching Arrow"], ["planned", "I want to watch Arrow"]]) {
    const r = go(s, m); assert.equal(r.ok, true, m + " " + JSON.stringify(r)); assert.equal(r.data.status, s);
  }
});
