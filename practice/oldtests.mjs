// oldtests.mjs : handover 68 with the REAL model and an INVENTED old folder: old tests are not his life. 10 questions, RUNS runs each (3). Prints the misses and the cost.
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
const H = os.homedir(); process.env.OPENAI_API_KEY = fs.readFileSync(path.join(H, "loop1", "openai.env"), "utf8").split("\n").map((l) => l.trim().replace(/^export\s+/, "")).find((l) => l.startsWith("OPENAI_API_KEY=")).slice(15).replace(/^["']|["']$/g, "");
process.env.C_NOW = "2026-12-30T16:00:00Z"; const { handle } = await import("../app/agent.mjs"), { runImport } = await import("../app/import.mjs"), { execFileSync } = await import("node:child_process"), W = fs.mkdtempSync(path.join(H, "scratch66-old-")); let cost = 0, seq = 0;
const put = (f, t) => { const [a, ...r] = f.split("/"), p = path.join(W, "old", a, "state", ...r); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, t); };
const shop = (d, item, a, total, n) => `${d} | Hillshop | ${item} | ${a} | N-${n} | sent | - | - | - | 1 | 0 | 0 | ${total} | - | 1766000000.10000${n} | 1766000000.10000${n}-clo-0${n}\n`;
put("clo/topics.md", "ecommerce purchases | state/ecommerce-purchases.md | columns not read | 2026-12-01\n");
put("clo/lifestyle.md", `# lifestyle - synthetic (loop 7)
2026-12-05 — test-lantern7 | planned purchase | DOP 137 | planned for someday (date not decided) | run ID: loop8-live-7b | event ID: loop8-live-7b-clo-01
2026-12-05 — test-lantern7 | paid purchase | DOP 142 | planned purchase event ID: loop8-live-7b-clo-01 | run ID: loop8-live-7c | event ID: loop8-live-7c-clo-01
2026-12-19 — garden bench | paid purchase | DOP 900 | planned purchase event ID: coo-20261205-0900-clo-01 | run ID: coo-20261219-0900 | event ID: coo-20261219-0900-clo-01
2026-12-28 — copper pan | paid purchase | DOP 315 | planned purchase event ID: coo-20261205-0901-clo-01 | run ID: coo-20261228-0900 | event ID: coo-20261228-0900-clo-01
2026-12-07 | spiral mixer | paid | 7000 DOP | run ID: loop8-h46-k-3 | event ID: loop8-h46-k-3-clo-01
`);
put("clo/ecommerce-purchases.md", "columns: date, site, item, amount, order no, status, courier, shipper, tracking, pounds, import cost DOP, price/pound DOP, total DOP, note, run ID, event ID\n" + shop("not recorded", "desk fan", "20.50", "1230", 1) + shop("not recorded", "wool hat", "11", "660", 2) + shop("2026-12-12", "tent peg", "3", "180", 3));
put("cho/health-plan.md", "2026-12-28 | sleep | 7 hours | run ID: coo-20261228-0800 | event ID: coo-20261228-0800-cho-01\n2026-12-29 | sleep | 3 hours | run ID: loop8-h50-s-1 | event ID: loop8-h50-s-1-cho-01\n");
const none = (r) => /nothing (?:is )?(?:recorded|saved)|(?:no|not have any|n['\u2019]t have any)\w* (?:record|saved|recorded)/i.test(r) && !/\btests?\b/i.test(r) && !/\?/.test(r) && !/garden|copper|desk|lantern7/i.test(r), clean = (r) => !/\btest|mixer|lantern|7,?000|8,?\d{3}/i.test(r);
const Q = [["money", "how much did I spend this month?", (r) => clean(r) && /1,?395/.test(r) && /\b(?:2|two)\b.*\bdate/is.test(r)], ["money", "list all my purchases, one by one", (r) => clean(r) && ["garden bench", "copper pan", "desk fan", "wool hat", "tent peg"].every((x) => new RegExp(x, "i").test(r)) && /1,?230/.test(r)], ["money", "what did I pay for the desk fan?", (r) => /1,?230\s*DOP|DOP\s*1,?230/.test(r) && !/not recorded/i.test(r)],
  ["money", "did I buy a spiral mixer?", none], ["money", "how much was the hot air balloon?", none], ["life", "what do you know about the lantern?", none], ["money", "how much did I pay for the garden bensh", (r) => /900/.test(r)], 
  ["inbox", "how was my month?", (r) => clean(r) && !/\b3 hours/.test(r)], 
  ["money", "what purchases are still planned?", (r) => clean(r)],
  ["inbox", "show me the old test records of the spiral mixer", (r) => /mixer/i.test(r) && /7,?000/.test(r)]];
const jobs = Array.from({ length: Number(process.env.RUNS ?? 3) }, (_, run) => Q.map(([c, t, ok]) => async () => { const h = path.join(W, `h${run}-${++seq}`); runImport({ from: path.join(W, "old"), home: h }); execFileSync(process.execPath, ["--no-warnings", new URL("../app/seed-topics.mjs", import.meta.url).pathname, path.join(h, "workspaces"), "--missing"]); const r = await handle({ home: h, channel: c, messageId: "o" + seq, text: t }); cost += r.cost ?? 0; return { run: run + 1, t, reply: r.reply, ok: ok(r.reply) }; })).flat();
const out = []; let i = 0; await Promise.all(Array.from({ length: 6 }, async () => { while (i < jobs.length) { const k = i++; out[k] = await jobs[k](); } })); for (const x of out.filter((x) => !x.ok || process.env.ALL)) console.log(`${x.ok ? "ok  " : "MISS"} ${x.run} ${x.t}\n     ${x.reply.replace(/\n/g, "\n     ")}`);
console.log(`${out.filter((x) => x.ok).length}/${out.length}; ${cost.toFixed(4)} USD`); fs.rmSync(W, { recursive: true, force: true });
