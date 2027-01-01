// Opens the records of a home folder for reading (Records only; the Builder has no use for it).
import fs from "node:fs";
import path from "node:path";
import { openStore } from "../bus/src/store.js";
import { createBus } from "../bus/src/bus.js";
const clock = () => (process.env.C_NOW ? Date.parse(process.env.C_NOW) : Date.now());
export function withBus(home, fn) {
  fs.mkdirSync(path.join(home, "bus"), { recursive: true });   // an order can be the very first message of a new home (handover 73)
  const store = openStore(path.join(home, "bus", "bus.sqlite"), { logDir: path.join(home, "bus", "log") });
  try { return fn(createBus({ store, root: path.join(home, "workspaces"), now: clock, wake: async () => ({ ok: false }) }), store); } finally { store.close(); }
}
