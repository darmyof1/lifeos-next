// Event bus plugin entry (scratch only, APR-0158). Registers three tools; the caller's agent id comes from the host, never from the model.
import { makeChecker } from "./src/checker.js";
import { TOOL_SPECS } from "./src/toolspec.js";
import { definePluginEntry } from "openclaw/plugin-sdk/plugin-entry";
import { openStore } from "./src/store.js";
import { createBus } from "./src/bus.js";
import { createInboundHandler } from "./src/inbound.js";
import fs from "node:fs";
import { execFile } from "node:child_process";
import path from "node:path";

const obj = (properties, required = []) => ({ type: "object", properties, required, additionalProperties: false });
const S = (description) => ({ type: "string", description });
const result = (d) => ({ content: [{ type: "text", text: JSON.stringify(d) }], details: d });

export default definePluginEntry({
  id: "event-bus", name: "General event bus", description: "Scratch-only event bus",
  register(api) {
    const cfg = api.pluginConfig ?? {}; // plugin config (dbPath, workspaces, types, notifyFile, wakeMs) wins over the environment, so no service file needs an edit
    const dbPath = cfg.dbPath || process.env.BUS_DB, root = cfg.workspaces || process.env.BUS_WORKSPACES;
    const allowedTypes = Array.isArray(cfg.types) && cfg.types.length ? cfg.types : (process.env.BUS_TYPES ? process.env.BUS_TYPES.split(",") : null);
    if (!dbPath || !root) { api.logger?.warn?.("event-bus: BUS_DB and BUS_WORKSPACES are not set; tools not registered"); return; }
    const busDir = path.dirname(dbPath);
    const store = openStore(dbPath, { logDir: cfg.logDir || path.join(busDir, "log") });   // B13: the readable log, one Markdown file per day, written by code
    let n = 0;
    const wake = async ({ agent, sessionKey, message, timeoutMs }) => {
      n += 1;
      try {
        const { runId } = await api.runtime.subagent.run({ sessionKey, message, idempotencyKey: `${sessionKey}:${n}` });
        const w = await api.runtime.subagent.waitForRun({ runId, timeoutMs });
        if (w?.status && w.status !== "ok") return { ok: false, error: `run ${w.status}` };
        const m = await api.runtime.subagent.getSessionMessages({ sessionKey, limit: 30 });
        const last = [...(m.messages ?? [])].reverse().find((x) => x.role === "assistant" && (Array.isArray(x.content) ? x.content.some((c) => c.text) : x.content));
        const text = Array.isArray(last?.content) ? last.content.map((c) => c.text ?? "").join("") : String(last?.content ?? "");
        return { ok: true, text };
      } catch (e) { return { ok: false, error: String(e.message).slice(0, 120) }; }
    };
    // The CEO notice: in scratch a recorder writes one line per notice to BUS_NOTIFY_RECORD (no Slack message). A live sender is a later, separate step.
    const notify = async (n) => { const rec = cfg.notifyFile || process.env.BUS_NOTIFY_RECORD; if (rec) fs.appendFileSync(rec, JSON.stringify({ time: new Date().toISOString(), event_id: n.event_id, text: n.text }) + "\n"); return { ok: true }; };
    // The phone alert: a command from the plugin config (alertCommand, for example ~/bin/notify-ceo.sh) is run with a title and ONE generic text.
    // Nothing from the event goes into it. It never waits for the phone and never throws.
    const alert = cfg.alertCommand ? async (text) => { try { execFile(String(cfg.alertCommand), ["LifeOS", text], { timeout: 15000 }, () => {}).unref?.(); } catch { /* a failed alert never blocks */ } } : null;
    const bus = createBus({ store, notify, alert, root, wake, limits: { retries: 2, wakeMs: Number(cfg.wakeMs || process.env.BUS_WAKE_MS) || 120000 }, allowedTypes, reactionsFile: cfg.reactionsFile || path.join(busDir, "reactions.json") });
    bus.recover().then((r) => api.logger?.info?.(`event-bus: start check done (${JSON.stringify(r)})`)).catch((e) => api.logger?.warn?.(`event-bus: start check failed: ${e.message}`));
    api.on("message_received", createInboundHandler(store));
    const checker = makeChecker({ run: async () => { await bus.recover(); await bus.verify(); }, alert, log: (m) => api.logger?.warn?.(m) });
    const timer = setInterval(() => { checker.tick(); }, 15000); timer.unref?.();
    const as = (ctx) => ctx.agentId ?? null;
    api.registerTool((ctx) => ({
      ...TOOL_SPECS.bus_publish,
      async execute(_id, params) { return result(await bus.publish(as(ctx), params, { sessionKey: ctx.sessionKey })); },
    }), { name: "bus_publish" });
    api.registerTool((ctx) => ({
      ...TOOL_SPECS.bus_read,
      async execute(_id, params) { return result(bus.read(as(ctx), params)); },
    }), { name: "bus_read" });
    api.registerTool((ctx) => ({
      ...TOOL_SPECS.bus_finish,
      async execute(_id, params) { return result(bus.finish(as(ctx), params)); },
    }), { name: "bus_finish" });
  },
});
