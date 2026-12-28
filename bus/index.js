// Event bus plugin entry (scratch only, APR-0158). Registers three tools; the caller's agent id comes from the host, never from the model.
import { makeChecker } from "./src/checker.js";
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
      name: "bus_publish",
      description: "Send ONE event to the bus. Code checks it, stores it once, writes the lines or wakes the agent, and says whether it landed. Never say something is recorded unless this returns ok true and state done.",
      parameters: obj({
        type: S("record.logged, purchase.recorded, budget.set, calendar.requested, question.asked, owner.changed (a purchase belongs to another owner), topic.created (a new tracking topic), ceo.asked (leave a question for the CEO open) or alert.raised (poor sleep: kind sleep.low, detail hours)"),
        request_id: S("one id per CEO message; every event from that message uses the same one"),
        item: S("the thing: a name such as test-cushion9"), status: S("planned or paid (purchases)"), amount: { type: "number" }, currency: S("DOP unless said"),
        owner: S("clo or cho for purchases; cho, clo or cfo for records"), note: S("short text"), reason: S("budget reason"), to: S("target agent for a question"), question: S("the question"),
        title: S("calendar title (the plain title; code makes the entry name <DOMAIN> - <Title> - <MMDDYYYY>-<NNNN>)"), domain: S("calendar domain code: CHO health, CLO lifestyle, CFO finance, CFA family, CSO social, CCO career, CSP spirituality, CDO development; COO when there is none"), start: S("YYYY-MM-DD HH:MM"), end: S("YYYY-MM-DD HH:MM, optional for an appointment (code uses one hour and says so)"), moves: S("event ID of the calendar entry this one replaces"),
        block: S("busy only when the CEO's own words say so"), all_day: { type: "boolean", description: "true for whole days. start is the first day (YYYY-MM-DD). end is the LAST day as a plain YYYY-MM-DD (20 to 22 = three days), or midnight after the last day as YYYY-MM-DD 00:00 (2027-05-20 to 2027-05-21 00:00 = one day). No end = one day. The answer returns days, first_day and last_day: tell the CEO them." }, topic: S("the owner's topic from its topics list: for record.logged, and for a purchase that fits a topic file (for example an online purchase)"), ceo_words: S("the CEO's exact words when block is busy"), private: { type: "boolean" }, new: { type: "boolean", description: "true only for a second real purchase of the same item" },
        values: { type: "object", description: "record.logged: the CEO's values by column name of the topic (bus_read view topics lists the names); every value he gave must be in it", additionalProperties: { type: ["string", "number"] } },
        columns: { type: "array", items: { type: "string" }, description: "topic.created: the column names the CEO asked for (run ID and event ID are added by code)" }, name: S("topic.created: the topic's name"),
        to_owner: S("owner.changed: the new owner, cho or clo"), follows: S("an event ID: the purchase a refund, correction or move is about, when the item has more than one"), period: S("budget.set: week (default), month or year"),
        options: { type: "array", items: { type: "string" }, description: "ceo.asked: the answers offered" }, pending: { type: "object", description: "ceo.asked: the request to finish once the CEO answers (its fields)", additionalProperties: true },
        kind: S("alert.raised: sleep.low"), detail: { type: "object", description: "alert.raised: facts such as hours", additionalProperties: true }, summary: S("alert.raised: one plain line"),
      }, ["type"]),
      async execute(_id, params) { return result(await bus.publish(as(ctx), params, { sessionKey: ctx.sessionKey })); },
    }), { name: "bus_publish" });
    api.registerTool((ctx) => ({
      name: "bus_read",
      description: "Read the bus. view events (default), spent (sum of paid purchases for one item, planned not counted), calendar (current entries only), topics (an owner's topics with their column names), open (questions asked of the CEO that nobody closed, and proposals), search (old records from before the bus) or told. Test items (test- names) are left out unless you name one or set include_tests.",
      parameters: obj({ view: S("events, spent (one total per currency), budget (the current budget per item, old lines and bus events together: use it, never an old line from search), calendar, search, told (what the CEO last told an agent) or topics (agent = the owner)"), q: S("words to look for (view search: old records from before the bus)"), agent: S("only events from or to this agent"), item: S("an item name"), status: S("planned or paid"), type: S("event type"), since_hours: { type: "number" }, include_tests: { type: "boolean" }, from: S("calendar from YYYY-MM-DD"), to: S("calendar to YYYY-MM-DD"), title: S("calendar entry name"), limit: { type: "number" } }),
      async execute(_id, params) { return result(bus.read(as(ctx), params)); },
    }), { name: "bus_read" });
    api.registerTool((ctx) => ({
      name: "bus_finish",
      description: "Close an event that was sent to you, with a short result. Only the agent the event is for can close it. An open question for the CEO (view open) can be closed by any agent with the CEO's answer, wherever he gave it.",
      parameters: obj({ event_id: S("the event ID"), result: S("short result in plain words") }, ["event_id", "result"]),
      async execute(_id, params) { return result(bus.finish(as(ctx), params)); },
    }), { name: "bus_finish" });
  },
});
