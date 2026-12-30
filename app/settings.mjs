// settings.mjs --home <home> [--set "body weight=lb" ...] : his standard units, used when he names none (handover 66). They stand in one file, coo/state/settings.md.
// Without --set it only shows them. A change is an event like every other: it goes through the log, and the old line stays.
import path from "node:path";
import { openStore } from "../bus/src/store.js";
import { createBus } from "../bus/src/bus.js";
import { KINDS } from "../bus/src/units.js";
const A = process.argv, home = A[A.indexOf("--home") + 1], sets = A.flatMap((x, i) => (A[i - 1] === "--set" ? [x] : [])); if (!A.includes("--home") || !home) { console.error('usage: node app/settings.mjs --home <home> [--set "body weight=lb"]'); process.exit(2); }
const store = openStore(path.join(home, "bus", "bus.sqlite"), { logDir: path.join(home, "bus", "log") }), bus = createBus({ store, root: path.join(home, "workspaces"), wake: async () => ({ ok: false }) });
try {
  for (const s of sets) { const [item, unit] = s.split("=").map((x) => x.trim()); if (!KINDS[item]?.includes(unit)) { console.error(`not known: ${s}. Known: ${Object.entries(KINDS).map(([k, u]) => `${k} (${u.join(" or ")})`).join(", ")}`); process.exitCode = 1; continue; }
    if (bus.standards()[item] === unit) continue; const r = await bus.publish("coo", { type: "setting.changed", item, unit, request_id: `settings-${Date.now()}` }, { confirmed: true, ceoMessage: s }); if (!r.ok) { console.error("not kept: " + item); process.exitCode = 1; } }
  const now = bus.standards(); for (const k of Object.keys(KINDS)) console.log(`${k}: ${now[k] ?? "not chosen, he is asked once"}`);
} finally { store.close(); }
