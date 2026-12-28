import test from "node:test";
import assert from "node:assert/strict";
import { mkHome, fakeModel, say, callsOf, run } from "./helpers.mjs";

// handover 59 point 5: the provider is told to store nothing; the program sends the turn's items itself
test("59-5 store is false, there is no previous_response_id, and the next call of the turn carries the items back, reasoning included", async () => {
  const first = callsOf(["bus_read", { view: "open" }]); first.output.unshift({ type: "reasoning", id: "rs_1", encrypted_content: "opaque", summary: [] });
  const m = await fakeModel([first, say("fine")]); await run(mkHome(), m.url, "hello"); m.close();
  assert.equal(m.calls.length, 2);
  for (const c of m.calls) { assert.equal(c.store, false); assert.equal(c.previous_response_id, undefined); }
  const types = m.calls[1].input.map((x) => x.type ?? x.role);
  assert.deepEqual(types, ["user", "reasoning", "function_call", "function_call_output"]);
  assert.equal(m.calls[1].input[1].encrypted_content, "opaque");
});
