// compare.mjs <folder of the code> <name> <part> <of> <runs> : the same messages many times on one version of the code (real model, invented data), to tell a fault of a change from the model's normal spread. Prints counts.
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { pathToFileURL } from "node:url";
const [dir, name, part, of, runs] = process.argv.slice(2), H = os.homedir(), OUT = path.join(H, "handover/h65/compare"); fs.mkdirSync(OUT, { recursive: true });
process.env.OPENAI_API_KEY = fs.readFileSync(path.join(H, "loop1", "openai.env"), "utf8").split("\n").map((l) => l.trim().replace(/^export\s+/, "")).find((l) => l.startsWith("OPENAI_API_KEY=")).slice(15).replace(/^["']|["']$/g, "");
const { handle } = await import(pathToFileURL(path.join(dir, "app/agent.mjs"))); let seq = 0;
const C = {
  season: [["finished season 2 of Severance last night"], (n) => n.filter((l) => /severance/i.test(l) && /2/.test(l)).length === 1],
  migraine: [["Start a log for my migraines: date, start time, how long, trigger, pain from 1 to 10.", "Had one today at 2 pm, 3 hours, probably the sun, pain 6."], (n) => n.filter((l) => /sun/.test(l) && /3/.test(l) && /6/.test(l)).length === 1],
  keyboard: [["Ordered a mechanical keyboard on Amazon, 89 usd, already paid"], (n) => n.filter((l) => /^clo/.test(l) && /keyboard/.test(l)).length === 1],
  arrow: [["Watched Arrow"], (n) => n.length === 0],
  mug: [["I paid 270 for a blue mug."], (n) => n.filter((l) => /^clo\/lifestyle/.test(l)).length === 1],
  traffic: [["paid 45 usd for whey protein and 900 for creatine", "change 900 to 950", "man, traffic was insane today", "yes"], (n, r) => /^Change creatine/.test(r[1]) && !/Saved|Change/.test(r[2]) && !n.some((l) => /corrected/.test(l))],
};
const lines = (home) => ["coo", "cos", "cho", "cfo", "clo"].flatMap((a) => { const d = path.join(home, "workspaces", a, "state"); return fs.readdirSync(d).filter((f) => /\.(md|csv)$/.test(f)).flatMap((f) => fs.readFileSync(path.join(d, f), "utf8").split("\n").filter(Boolean).map((l) => `${a}/${f}: ${l}`)); });
const only = process.env.ONLY?.split(",") ?? Object.keys(C), jobs = only.flatMap((k) => Array.from({ length: +runs }, (_, i) => [k, i])).filter((_, i) => i % +of === +part), out = [];
for (const [k, i] of jobs) {
  const home = fs.mkdtempSync(path.join(H, "scratch65-cmp-")); for (const a of ["coo", "cos", "cho", "cfo", "clo"]) fs.cpSync(path.join(H, "scratch65-1", "seed", a), path.join(home, "workspaces", a, "state"), { recursive: true });
  fs.mkdirSync(path.join(home, "bus")); fs.copyFileSync(path.join(H, "scratch65-1/home/loop1/bus/reactions.json"), path.join(home, "bus/reactions.json"));
  const was = lines(home), replies = []; let cost = 0, error = null; for (const t of C[k][0]) { const r = await handle({ home, channel: "inbox", messageId: `${k}${i}-${++seq}`, text: t }); replies.push(r.reply); cost += r.cost ?? 0; error ??= r.error ?? null; }
  const now = lines(home); for (const l of was) { const j = now.indexOf(l); if (j >= 0) now.splice(j, 1); } out.push({ k, i, ok: !error && C[k][1](now, replies), error, replies, now, cost }); fs.rmSync(home, { recursive: true, force: true });
}
fs.writeFileSync(path.join(OUT, `${name}-${part}.json`), JSON.stringify(out, null, 1));
