// tools57.mjs <agent sqlite> ... : for every tool call in the agent transcripts: tool name -> number of calls, and for "exec" the first 80 characters of the result text with IDs removed.
// Scratch only. Prints counts and short result starts.
import { DatabaseSync } from "node:sqlite"; import zlib from "node:zlib";
const calls = {}, execRes = [];
for (const f of process.argv.slice(2)) {
  let db; try { db = new DatabaseSync(f, { readOnly: true }); } catch { continue; }
  for (const r of db.prepare("select event_json, event_zstd from transcript_events").all()) {
    let t = r.event_json; if (!t && r.event_zstd) { try { t = zlib.zstdDecompressSync(Buffer.from(r.event_zstd)).toString("utf8"); } catch { t = ""; } }
    if (!t) continue;
    let j; try { j = JSON.parse(t); } catch { continue; }
    const m = j.message ?? j;
    for (const c of Array.isArray(m.content) ? m.content : []) {
      if (c.type === "toolCall" || c.type === "tool_use") calls[c.name] = (calls[c.name] ?? 0) + 1;
    }
    if ((m.role === "toolResult" || m.role === "tool") && /exec/.test(String(m.toolName ?? ""))) execRes.push(JSON.stringify(m.content).replace(/\b[cutwdCUTWD][0-9A-Za-z]{8,11}\b/g, "<id>").slice(0, 160));
  }
  db.close();
}
console.log(JSON.stringify({ calls, exec_results: execRes.slice(0, 6) }, null, 1));
