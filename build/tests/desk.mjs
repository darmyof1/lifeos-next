// The world of the desk tests: a home with invented records, a desk, and the real Builder service with a stand-in for Claude.
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { world } from "./fake.mjs";
import { createDesk } from "../records.mjs";
import { putFolder, readJson, ids } from "../exchange.mjs";
import { openStore } from "../../bus/src/store.js";
import { createBus } from "../../bus/src/bus.js";

const HERE = path.dirname(fileURLToPath(import.meta.url)), SEED = path.join(HERE, "../../results/69/seed-of-the-new-conversations"), T0 = Date.parse("2026-12-30T18:05:00Z");
const word = async (sys, text) => (/^THROW/.test(text) ? null : JSON.stringify(/lunch|slept/.test(text) && !/page|graph/.test(text) ? { kind: "other" } : /and paid 300 for lunch/.test(text) ? { kind: "order", fact: "paid 300 for lunch" } : /Remove the spending/i.test(text) ? { kind: "away", page: 1 } : { kind: /"order": he asks for a second/.test(sys) ? "change" : "order" }));
// a home with invented records, a desk, and the Builder service with a stand-in for Claude
export async function desk_(o = {}) {
  const w = world(), home = path.join(w.root, "home"); for (const a of fs.readdirSync(SEED)) fs.cpSync(path.join(SEED, a), path.join(home, "workspaces", a, "state"), { recursive: true }); fs.mkdirSync(path.join(home, "bus"));
  const x = { w, home, o, t: T0, posts: [], lines: [], fail: false }; x.act = async (fn) => { const store = openStore(path.join(home, "bus/bus.sqlite"), { logDir: path.join(home, "bus/log"), now: () => x.t }), bus = createBus({ store, root: path.join(home, "workspaces"), now: () => x.t, wake: async () => ({ ok: false }) }); try { return await fn(bus, store); } finally { store.close(); } };
  let n = 0; x.buy = (item, amount, more = {}) => x.act((bus) => bus.publish("coo", { type: "purchase.recorded", item, status: "paid", amount, currency: "DOP", owner: "clo", ...more }, { sessionKey: "s" + ++n, requestId: "r" + n, ceoMessage: `paid ${amount} for ${item}` }));
  x.open = () => (x.desk = createDesk({ home, exchange: path.join(w.root, "x"), word: x.o.word ?? word, log: (l) => x.lines.push(l), now: () => x.t, port: 8471, limitFile: path.join(w.root, "build-limit"), post: async (p) => { if (x.fail) throw new Error("down"); x.posts.push(p); if (x.lost) { x.lost = false; throw new Error("no answer"); } }, findPost: async (p, key) => x.posts.some((q) => q.key === key), ...(o.desk ?? {}) }));
  let ts = 1000; x.say = (text, thread = null) => x.desk.message({ channel: "C1", ts: String(++ts), thread, text }); x.build = (env = {}) => new Promise((r) => { const p = spawn(process.execPath, ["--no-warnings", path.join(HERE, "../builder.mjs"), "--once"], { env: { ...process.env, ...w.env, ...env } }); p.on("close", r); });
  x.go = async () => { await x.desk.round(); await x.build(); x.t += 60000; await x.desk.round(); await x.desk.round(); }; x.db = (fn) => { const d = new DatabaseSync(path.join(home, "build/build.sqlite")); try { return fn(d); } finally { d.close(); } }; x.page = (s) => x.desk.pages.html(s)?.replace(/<style>\.lm[\s\S]*?<\/nav>/, "") ?? null; x.last = () => x.posts.at(-1)?.text; x.orders = () => ids(w.orders).map((id) => readJson(path.join(w.orders, id, "order.json"))); x.root = () => x.desk.all().at(-1).root; x.end = () => { x.desk.close(); w.end(); };
  await x.buy("tea", 300); await x.buy("kite", 1200); x.open(); return x;
}
export const give = (x, id, r, code) => putFolder(x.w.results, id, { "result.json": JSON.stringify({ id, ...r }), ...(code ? { "make.py": code } : {}) });
