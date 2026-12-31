// mistakes70.mjs : handover 70. Real model, invented messages, only the model of today (L).
//   node practice/mistakes70.mjs run <folder> <limit in USD> <sets: new,his,own> [name of a repair, or a list of case numbers]   goes on where it was; 5 at a time
//   node practice/mistakes70.mjs check <folder>     what code can see of my own wordings (want / not)
// The conversations of 69 (22 new x 3, his 15 x 5) and my own wordings (x 2). One conversation is run by "models.mjs one".
import fs from "node:fs"; import path from "node:path"; import { spawn } from "node:child_process"; import { fileURLToPath } from "node:url"; import { HIS } from "./models.mjs";
const HERE = path.dirname(fileURLToPath(import.meta.url)), [what, OUT, LIMIT, SETS = "new,his,own", ONLY = ""] = process.argv.slice(2), file = path.join(OUT, "raw.jsonl"), UNITS = ["body weight | lb", "gym weight | lb", "distance | km", "body length | in"];
const load = () => (fs.existsSync(file) ? fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map(JSON.parse) : []), OWN = JSON.parse(fs.readFileSync(path.join(HERE, "own-wordings-70.json"), "utf8")).cases, idOf = (c, i) => `${c[0]}${c[1] ? "+" : "-"}${String(i).padStart(3, "0")}`;
export function state(messages) {   // the last answer, and the records that count at the end
  const all = messages.flatMap((m) => m.events), gone = new Set(); for (const e of all) if (e.type === "record.takenback") e.status === "put back" ? gone.delete(e.follows) : gone.add(e.follows); const moved = new Set(all.map((e) => e.fields?.moves).filter(Boolean)), line = messages.flatMap((m) => m.added), idIn = (e) => line.find((l) => l.includes(`${e.id}`));
  const last = messages.at(-1), show = (e) => { const f = e.fields; if (e.type === "calendar.requested") return `calendar ${f.title} ${f.start} ${e.status}`; if (/purchase|budget/.test(e.type)) return `${e.type} ${e.item} ${e.status} ${f.amount} ${f.currency} budget:${f.budget ?? "-"}`; return `${e.type} ${f.owner} ${f.topic ?? ""} ${e.item} ${JSON.stringify(f.data ?? "")} ${f.note ?? ""}`; };
  return { answer: "A:" + last.reply.replace(/\n/g, " // "), records: all.filter((e) => e.state === "done" && !["alert.raised", "record.takenback", "setting.changed"].includes(e.type) && !gone.has(e.id) && !moved.has(e.id)).map((e) => "R:" + show(e)) };
}
if (what === "check") {
  let bad = 0, n = 0; const by = {}; for (const x of load().filter((y) => y.set === "own")) { const c = OWN[Number(x.id.slice(-3))], s = state(x.messages), l = [s.answer, ...s.records], b = by[c[0] + (c[1] ? " +" : " -")] ??= [0, 0]; b[0] += 1; n += 1;
    const miss = c[4].filter((p) => !l.some((t) => new RegExp(p).test(t))), wrong = c[5].filter((p) => l.some((t) => new RegExp(p).test(t))); if (!miss.length && !wrong.length) continue; bad += 1; b[1] += 1; console.log(`\n## ${x.id} run ${x.run} ${JSON.stringify(c[3])}\n  missing: ${miss.join(" ; ")}  wrong: ${wrong.join(" ; ")}\n  ${x.messages.map((m) => m.reply.replace(/\n/g, " // ")).join("\n  ")}\n  ${s.records.join("\n  ")}`); }
  console.log("\n", n, "conversations, not as wanted:", bad, JSON.stringify(by));
}
if (what === "run") {
  fs.mkdirSync(OUT, { recursive: true }); const done = load(), key = (j) => [j.set, j.id, j.run].join("|"), have = new Set(done.map(key)), spent = () => done.reduce((a, x) => a + x.messages.reduce((b, m) => b + m.cost, 0), 0), N = JSON.parse(fs.readFileSync(path.join(HERE, "new-messages-69.json"), "utf8")).cases, jobs = [], base = { arm: "L", now: "2026-12-30T16:00:00Z", units: UNITS, seed: path.join(OUT, "seed-new") }, sets = SETS.split(","), nums = ONLY.split(",").filter((x) => /^\d+$/.test(x)).map(Number);
  const LAST = Number(process.env.RUNS || 5); for (let run = 1; run <= LAST; run++) { if (sets.includes("new") && run <= 3) for (const c of N) jobs.push({ ...base, set: "new", id: c.id, run, messages: c.messages.map((m) => [c.channel, m]) }); if (sets.includes("his")) jobs.push({ set: "his", id: "HIS", run, arm: "L", seed: path.join(OUT, "seed"), now: "2026-12-30T09:50:00Z", messages: HIS });
    if (sets.includes("own") && run <= 2) OWN.forEach((c, i) => { if (!ONLY || c[0] === ONLY || nums.includes(i)) jobs.push({ ...base, set: "own", id: idOf(c, i), run, messages: c[3].map((m) => [c[2], m]) }); }); }
  const todo = jobs.filter((j) => !have.has(key(j))).sort((a, b) => b.messages.length - a.messages.length); let skipped = 0;
  await Promise.all(Array.from({ length: 5 }, async () => { while (todo.length) { const j = todo.shift(); if (spent() + 0.01 > Number(LIMIT)) { skipped += 1; continue; }
    const p = spawn(process.execPath, ["--no-warnings", path.join(HERE, "models.mjs"), "one"], { stdio: ["pipe", "pipe", "inherit"] }); let o = ""; p.stdout.on("data", (d) => (o += d)); p.stdin.end(JSON.stringify(j)); const code = await new Promise((r) => p.on("close", r)); if (code) { console.log("failed", key(j)); continue; }
    const x = { set: j.set, id: j.id, run: j.run, arm: "L", at: new Date().toISOString(), messages: JSON.parse(o.trim().split("\n").pop()) }; done.push(x); fs.appendFileSync(file, JSON.stringify(x) + "\n"); } }));
  const m = done.flatMap((x) => x.messages), s = m.map((x) => x.secs).sort((a, b) => a - b); console.log(done.length, "conversations,", m.length, "messages, middle", s[s.length >> 1]?.toFixed(1), "s, errors", m.filter((x) => x.error).length, "spent", spent().toFixed(4), "skipped", skipped);
}
