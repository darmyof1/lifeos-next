// secret.mjs : handover 75, the runner of the secret test. Real models. Every conversation starts with an empty memory (only the lists and his units), on Friday 2027-01-08 12:00 (Santo Domingo).
//   node practice/secret.mjs run <file with conversations> <folder> <limit in USD> [A2,B2,C1]   goes on where it was; 4 at a time, in a mixed order. Prints no result of an arm.
//   node practice/secret.mjs blind <file with conversations> <folder> <blind.json> <key.json>   the answers mixed, the key beside them
//   node practice/secret.mjs one                                                                one conversation (job on stdin), started by run
// The file: { "conversations": [ { "id", "channel", "messages": ["..."] } ] }. A message may also be { "text", "channel" }. Other fields of the file are never read.
// <folder>/raw.jsonl holds a code instead of the arm; <folder>/codes.json says which arm a code is. Seconds and cost would show the arm, so they stand in raw.jsonl and key.json, not in blind.json.
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { randomBytes } from "node:crypto"; import { spawn, execFileSync } from "node:child_process"; import { fileURLToPath } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(HERE, ".."), [what, ...a] = process.argv.slice(2), ME = fileURLToPath(import.meta.url), MAIN = process.argv[1] && fs.realpathSync(process.argv[1]) === ME;
export const ARMS = { A: { model: "gpt-6-luna", off: false }, B: { model: "gpt-6-luna", off: true }, C: { model: "gpt-6.1-terra", off: true } };   // the same effort for all: the one of the program
export const NOW = "2027-01-08T16:00:00Z", UNITS = ["body weight | lb", "gym weight | lb", "distance | km", "body length | in"];
const shuffle = (l) => l.map((x) => [randomBytes(6).readUIntBE(0, 6), x]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
export function read(file) { const d = JSON.parse(fs.readFileSync(file, "utf8")), l = Array.isArray(d) ? d : d.conversations; if (!Array.isArray(l) || !l.length) throw new Error("the file has no list conversations"); const ids = new Set();
  return l.map((c, i) => { const m = (c.messages ?? []).map((x) => (typeof x === "string" ? { text: x } : { text: x.text, channel: x.channel })); if (c.id === undefined || ids.has(String(c.id)) || !m.length || m.some((x) => typeof x.text !== "string" || !x.text.trim())) throw new Error(`conversation ${i + 1}: no id, the same id twice, or an empty message`); ids.add(String(c.id)); return { id: String(c.id), messages: m.map((x) => [x.channel ?? c.channel ?? "inbox", x.text]) }; }); }
export function emptyHome(now = NOW) {
  const h = fs.mkdtempSync(path.join(os.tmpdir(), "secret75-")); for (const o of ["coo", "cos", "cho", "cfo", "clo"]) fs.mkdirSync(path.join(h, "workspaces", o, "state"), { recursive: true });
  const put = (f, t) => fs.writeFileSync(path.join(h, "workspaces", f), t); for (const [f, t] of [["cfo/state/budget.md", "# budget\n"], ["clo/state/lifestyle.md", "# lifestyle\n"], ["clo/state/topics.md", "# topics\n"], ["cho/state/topics.md", "# topics\n"], ["cfo/state/topics.md", "# topics\n"], ["coo/state/settings.md", "# settings\n" + UNITS.map((x) => `2026-12-01 | unit | ${x} | seed\n`).join("")]]) put(f, t);
  execFileSync(process.execPath, ["--no-warnings", path.join(ROOT, "app/seed-topics.mjs"), path.join(h, "workspaces")]); return h;
}
// every record that counts now, in words, made by code from the store: for the one who marks
export function records(store, bus) {
  const gone = store.gone(), all = store.db.prepare("select id from events where state = 'done' order by seq").all().map((r) => store.get(r.id)), paid = new Set(all.filter((e) => e.status === "paid" && !gone.has(e.id)).map((e) => e.follows).filter(Boolean)), back = new Set(all.filter((e) => e.status === "refunded" && !gone.has(e.id)).map((e) => e.follows)), out = [];
  for (const e of all) { if (gone.has(e.id)) continue; const f = e.fields;
    if (e.type === "purchase.recorded" && e.status === "paid") { const n = bus.nowOf(e); out.push(`purchase: ${e.item}, ${n.amount} ${n.currency}, paid${back.has(e.id) ? ", money returned" : ""}${n.budget && n.budget !== "none" ? `, budget ${n.budget}` : ""}${f.note ? `, ${f.note}` : ""}`); }
    else if (e.type === "purchase.recorded" && e.status === "planned" && !paid.has(e.id)) out.push(`purchase planned: ${e.item}, ${f.amount} ${f.currency}`);
    else if (e.type === "record.logged" && f.owner !== "cos") out.push(`record, ${f.topic ?? { cho: "health", clo: "life", cfo: "money" }[f.owner]}: ${f.data ? Object.entries(f.data).map(([k, v]) => `${k} ${v}${f.units?.[k] ? " " + f.units[k] : ""}`).join(", ") : [e.item, f.values ? Object.entries(f.values).map(([k, v]) => `${k} ${v}`).join(", ") : "", f.note].filter(Boolean).join(", ")}`);
    else if (e.type === "topic.created") out.push(`new list: ${f.name} (${f.def?.fields.map((x) => x.name).join(", ") ?? f.columns})`);
    else if (e.type === "topic.field_added") out.push(`new field: ${f.field.name} in ${f.name}`); }
  for (const b of bus.currentBudgets()) out.push(`budget: ${b.item}, ${b.amount} ${b.currency} per ${b.period}`);
  for (const r of bus.read("coo", { view: "calendar", from: "2000-01-01", to: "2100-01-01", limit: 500 }).entries ?? []) out.push(`calendar: ${r.name.replace(/^[A-Z]{3} - | - \d{8}-\d{4}$/g, "")}, ${r.start} to ${r.end}`);
  for (const o of bus.openItems()) out.push(`open: ${o.item}`);
  return out;
}
if (MAIN && what === "one") {
  const job = JSON.parse(fs.readFileSync(0, "utf8")), arm = ARMS[job.arm]; process.env.C_NOW = NOW; process.env.C_MODEL = arm.model; delete process.env.C_EFFORT; if (arm.off) process.env.C_UNDERSTAND = "off"; else delete process.env.C_UNDERSTAND;
  process.env.OPENAI_API_KEY ??= fs.readFileSync(path.join(os.homedir(), "loop1", "openai.env"), "utf8").split("\n").map((l) => l.trim().replace(/^export\s+/, "")).find((l) => l.startsWith("OPENAI_API_KEY=")).slice(15).replace(/^["']|["']$/g, "");
  const { handle } = await import("../app/agent.mjs"), { openStore } = await import("../bus/src/store.js"), { createBus } = await import("../bus/src/bus.js"), h = emptyHome(), out = [];
  const now = () => { if (!fs.existsSync(path.join(h, "bus", "bus.sqlite"))) return []; const s = openStore(path.join(h, "bus", "bus.sqlite"), { logDir: path.join(h, "bus", "log") }); try { return records(s, createBus({ store: s, root: path.join(h, "workspaces"), now: () => Date.parse(NOW), wake: async () => ({ ok: false }) })); } finally { s.close(); } };
  let before = []; for (const [i, [channel, text]] of job.messages.entries()) { const t = Date.now(), r = await handle({ home: h, channel, messageId: `q${i + 1}`, text }), secs = Math.round((Date.now() - t) / 100) / 10, after = now(); out.push({ n: i + 1, channel, message: text, answer: r.reply, before, after, secs, cost: r.cost ?? 0, error: r.error ?? null }); before = after; }
  console.log("\n" + JSON.stringify(out)); fs.rmSync(h, { recursive: true, force: true });
}
if (MAIN && what === "run") {
  const [file, OUT, LIMIT, PLAN = "A2,B2,C1"] = a, conv = read(file); fs.mkdirSync(OUT, { recursive: true }); const raw = path.join(OUT, "raw.jsonl"), codesFile = path.join(OUT, "codes.json");
  const load = () => (fs.existsSync(raw) ? fs.readFileSync(raw, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []), done = load(), codes = fs.existsSync(codesFile) ? JSON.parse(fs.readFileSync(codesFile, "utf8")) : [];
  for (const p of PLAN.split(",")) { const arm = p[0]; if (!ARMS[arm]) throw new Error("no such arm " + arm); for (let run = 1; run <= Number(p.slice(1) || 1); run++) for (const c of conv) if (!codes.some((x) => x.id === c.id && x.arm === arm && x.run === run)) codes.push({ code: randomBytes(5).toString("hex"), id: c.id, arm, run }); } fs.writeFileSync(codesFile, JSON.stringify(codes));
  const have = new Set(done.map((x) => x.code)), spent = () => done.reduce((s, x) => s + x.messages.reduce((b, m) => b + m.cost, 0), lost), todo = shuffle(codes.filter((x) => !have.has(x.code) && conv.some((c) => c.id === x.id))), tries = new Map(); let lost = 0, stopped = 0, busy = 0; const all = todo.length;
  await Promise.all(Array.from({ length: 4 }, async () => { while (todo.length) { const j = todo.shift(), c = conv.find((x) => x.id === j.id); if (spent() + (busy + 1) * 0.02 > Number(LIMIT)) { stopped += 1; continue; } busy += 1;
    const p = spawn(process.execPath, ["--no-warnings", ME, "one"], { stdio: ["pipe", "pipe", "inherit"] }); let o = ""; p.stdout.on("data", (d) => (o += d)); p.stdin.end(JSON.stringify({ arm: j.arm, code: j.code, messages: c.messages })); const end = await new Promise((r) => p.on("close", r)); busy -= 1;
    let m = null; try { m = end ? null : JSON.parse(o.trim().split("\n").pop()); } catch { /* no result */ } const n = (tries.get(j.code) ?? 0) + 1; tries.set(j.code, n);
    if (!m || m.some((x) => /^model call failed/.test(x.error ?? ""))) { lost += (m ?? []).reduce((b, x) => b + x.cost, 0); if (n < 3) { todo.push(j); continue; } console.log("no result after 3 tries:", j.code); if (!m) continue; }   // the line to the model failed: the whole conversation again, for every arm in the same way
    const x = { code: j.code, id: j.id, messages: m }; done.push(x); fs.appendFileSync(raw, JSON.stringify(x) + "\n"); if (done.length % 50 === 0) console.log(done.length, "conversations done,", spent().toFixed(3), "USD"); } }));
  console.log(`${all} conversations to do, now ${done.length} of ${codes.length} done, stopped by the limit: ${stopped}, done again after a failed call: ${[...tries.values()].filter((x) => x > 1).length}, spent ${spent().toFixed(4)} USD`);
}
if (MAIN && what === "blind") {
  const [file, OUT, BLIND, KEY] = a, conv = read(file), done = fs.readFileSync(path.join(OUT, "raw.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)), codes = new Map(JSON.parse(fs.readFileSync(path.join(OUT, "codes.json"), "utf8")).map((x) => [x.code, x]));
  const blind = shuffle(conv).map((c) => ({ id: c.id, answers: shuffle(done.filter((x) => x.id === c.id)).map((x) => ({ code: x.code, messages: x.messages.map(({ n, channel, message, answer, before, after }) => ({ n, channel, message, answer, records_before: before, records_after: after })) })) }));
  fs.writeFileSync(BLIND, JSON.stringify({ about: "Handover 75. Each conversation with all its answers, mixed. The code says nothing about the arm. Clock of every message: Friday 2027-01-08 12:00. Records: every record that counts, before and after the message.", conversations: blind }, null, 1) + "\n");
  fs.writeFileSync(KEY, JSON.stringify({ about: "Open this only after the marks. code -> arm (A as today, B without the rules of the group UNDERSTAND, C like B with gpt-6.1-terra), run, seconds and cost of each message.", arms: ARMS, codes: done.map((x) => ({ ...codes.get(x.code), secs: x.messages.map((m) => m.secs), cost: x.messages.map((m) => m.cost), errors: x.messages.map((m) => m.error) })) }, null, 1) + "\n"); console.log(blind.length, "conversations,", done.length, "answers");
}
