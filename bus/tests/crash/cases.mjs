// The five saves of the crash tests, on a small invented state. prepare() makes the folder one save starts from.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { openStore } from "../../src/store.js";
import { createBus } from "../../src/bus.js";
import { rebuildStore, scanLog } from "../../src/dailylog.js";
import { spawn } from "node:child_process";

export function open(dir, extra = {}) {
  const store = openStore(path.join(dir, "bus.sqlite"), { logDir: path.join(dir, "log"), ...(extra.now ? { now: extra.now } : {}) });
  const bus = createBus({ store, root: path.join(dir, "ws"), wake: async () => ({ ok: true, text: "a proposal" }), limits: { retries: 0, wakeMs: 1000 }, notify: async () => ({ ok: true }), alert: extra.alert ?? null });
  return { store, bus };
}
const buy = (o) => ({ type: "purchase.recorded", item: "creatine", status: "paid", amount: 900, currency: "DOP", owner: "cho", ...o });
const dayBefore = (n) => new Date(Date.now() - 4 * 3600000 - n * 86400000).toISOString().slice(0, 10), nameOf = (d) => new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "UTC" }).format(new Date(d + "T12:00:00Z"));   // a change of the day (handover 77)
const entryOf = (store) => store.search({ type: "calendar.requested", limit: 5 }).find((e) => e.item === "Haircut").id;
export const SAVES = {
  purchase: { params: () => buy({ item: "garden hose", amount: 731, owner: "clo" }), mark: "731", files: [["clo", "lifestyle.md", 1], ["cfo", "budget.md", 1]] },
  record: { params: () => ({ type: "record.logged", owner: "clo", item: "Rocky", note: "got a bath, 47 minutes" }), mark: "47 minutes", files: [["clo", "lifestyle.md", 1]] },
  correction: { params: () => buy({ status: "corrected", amount: 957 }), mark: "957", files: [["cho", "health-plan.md", 1], ["cfo", "budget.md", 1]] },
  calendar: { params: () => ({ type: "calendar.requested", title: "Dentist", start: "2027-01-05 15:00" }), mark: "Dentist", files: [["cos", "calendar-journal.md", 1]] },
  day: { params: (st) => ({ type: "purchase.recorded", status: "corrected", item: "creatine", follows: st.search({ item: "creatine", type: "purchase.recorded", status: "paid", limit: 9 })[0].id, day: dayBefore(2), day_words: "on " + nameOf(dayBefore(2)) }), ctx: (st) => ({ ceoMessage: "the creatine was on " + nameOf(dayBefore(2)) }), mark: "day: " + dayBefore(2), files: [["cho", "health-plan.md", 1], ["cfo", "budget.md", 1]], after: (st, bus) => bus.read("cfo", { view: "purchases" }).map((x) => x.date).join() === dayBefore(2) || "the day is not the new one" },
  dayrecord: { params: (st) => ({ type: "record.logged", replaces: st.search({ type: "record.logged", limit: 9, withTakenBack: true }).filter((e) => e.item === "left knee").pop().id, day: dayBefore(2), day_words: "on " + nameOf(dayBefore(2)) }), ctx: () => ({ ceoMessage: "the knee was on " + nameOf(dayBefore(2)) }), mark: dayBefore(2) + " | left knee", files: [["cho", "health-plan.md", 1]], after: (st) => st.search({ type: "record.logged", limit: 9 }).filter((e) => e.item === "left knee").map((e) => e.fields.day).join() === dayBefore(2) || "the day is not the new one" },
  replaces: { params: (st) => buy({ item: "whey", amount: 957, replaces: st.search({ type: "purchase.recorded", limit: 9, withTakenBack: true }).find((e) => e.item === "creatine").id }), ctx: () => ({ ceoMessage: "not the creatine, it was whey for 957" }), mark: "957", files: [["cho", "health-plan.md", 1], ["cfo", "budget.md", 1]], after: (st) => st.gone().size === 1 || "the old record still counts" },
  takenback: { params: (st) => ({ type: "record.takenback", item: "creatine", follows: st.search({ type: "purchase.recorded", limit: 1, withTakenBack: true })[0].id }), ctx: () => ({ ceoMessage: "remove the creatine purchase" }), mark: "taken back", files: [["cho", "health-plan.md", 1], ["cfo", "budget.md", 1]] },
  setting: { params: () => ({ type: "setting.changed", item: "body weight", unit: "lb" }), ctx: () => ({ ceoMessage: "pounds", confirmed: true }), mark: "body weight", files: [["coo", "settings.md", 1]] },
  delete: { params: (st) => ({ type: "calendar.requested", delete_of: entryOf(st), ceo_words: "delete the haircut", order: true }), ctx: () => ({ ceoMessage: "delete the haircut" }), mark: "| deleted |", files: [["cos", "calendar-journal.md", 1]] },
};
export async function prepare() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "crash-seed-"));
  for (const a of ["coo", "cos", "cho", "cfo", "clo"]) fs.mkdirSync(path.join(dir, "ws", a, "state"), { recursive: true });
  fs.writeFileSync(path.join(dir, "ws", "cfo", "state", "budget.md"), "# budget\n"); fs.writeFileSync(path.join(dir, "ws", "clo", "state", "lifestyle.md"), "# lifestyle\n"); fs.writeFileSync(path.join(dir, "ws", "cho", "state", "health-plan.md"), "# health\n");
  fs.writeFileSync(path.join(dir, "ws", "cos", "state", "calendar-journal.md"), "name | start | end | status | run ID | event ID | requested by\n");
  const { store, bus } = open(dir); store.recordInbound("agent:coo:explicit:old", "m0");
  const first = [await bus.publish("coo", buy({}), { sessionKey: "agent:coo:explicit:old" }), await bus.publish("coo", { type: "calendar.requested", title: "Haircut", start: "2027-02-01 10:00" }, { sessionKey: "agent:coo:explicit:old" }), await bus.publish("coo", { type: "record.logged", owner: "cho", item: "left knee", note: "hurts a little" }, { sessionKey: "agent:coo:explicit:old" })];
  if (!first.every((r) => r.ok)) throw new Error("prepare: " + JSON.stringify(first));
  store.recordInbound("agent:coo:explicit:x", "m1"); store.db.exec("pragma wal_checkpoint(truncate)"); store.close(); return dir;
}
export const copy = (seed) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), "crash-")); fs.cpSync(seed, d, { recursive: true }); return d; };
// every table that is a record, with every column; see REPORT-61.md for the three that do not count
export const dump = (st) => ({
  events: st.db.prepare("select * from events order by seq").all(), history: st.db.prepare("select * from history order by hid").all(), writes: st.db.prepare("select rowid, * from writes order by rowid").all(),
  notices: st.db.prepare("select * from notices order by nid").all(), filestate: st.db.prepare("select * from filestate order by agent, file").all() });
export const rebuilt = (dir) => { const st = openStore(":memory:"), counts = rebuildStore(path.join(dir, "log"), st), d = dump(st); st.close(); return { counts, d }; };
export const child = (dir, name, step = 0, part = "before") => new Promise((res) => { const p = spawn(process.execPath, [new URL("./child.mjs", import.meta.url).pathname, dir, name, String(step), part]); let o = "", e = ""; p.stdout.on("data", (x) => (o += x)); p.stderr.on("data", (x) => (e += x)); p.on("close", (code, signal) => res({ out: o, err: e, code, signal })); });
export const count = (dir, [a, f], mark) => { const p = path.join(dir, "ws", a, "state", f); return fs.existsSync(p) ? fs.readFileSync(p, "utf8").split("\n").filter((l) => l.replace(/bus-\d+-\d+/g, "bus").includes(mark)).length : 0; };   // not the digits of an event ID: at 01:19:57 it holds 957

// One kill and one start afterwards. Returns what is wrong (empty: all right).
export async function killOnce(seed, name, step, part) {
  const dir = copy(seed), S = SAVES[name], why = [], alerts = [], r = await child(dir, name, step, part);
  if (r.signal !== "SIGKILL") why.push("it was not killed: " + r.err.slice(0, 200));
  const old = scanLog(path.join(dir, "log")).entries.length;
  let { store, bus } = open(dir, { alert: async (t) => alerts.push(t) });
  const same = (when) => { const a = JSON.stringify(dump(store)), b = JSON.stringify(rebuilt(dir).d); if (a !== b) why.push(when + ": the store built from the log is not the same"); };
  await bus.recover(); await bus.verify(); const c = await bus.compare();
  if (!c.same || c.lost) why.push("after the start log and database differ: " + JSON.stringify(c)); if (c.damaged > 1) why.push("more than one half line"); if (alerts.length !== (c.damaged ? 1 : 0)) why.push("alerts: " + alerts.length);
  same("after the start");
  const n = S.files.map((f) => count(dir, f, S.mark)), stored = n.every((x, i) => x === S.files[i][2]), none = n.every((x) => x === 0);
  if (!stored && !none) why.push("half a save in the files: " + n); if (/SAVED/.test(r.out) && !stored) why.push("he was told Saved and it is not there");
  if (store.unfinished().length) why.push("something is still unfinished"); if (none && store.search({ limit: 1 })[0].seq !== 3) why.push("an event without its lines");
  // the message is done again, as the service does after a stop: exactly once in the end, and he is told so
  store.close(); ({ store, bus } = open(dir, { alert: async (t) => alerts.push(t) }));
  if (name !== "delete" || none) { const again = await bus.publish("coo", S.params(store), { sessionKey: "agent:coo:explicit:x", redo: { before: store.search({ limit: 1 })[0].seq, used: new Set() }, ...(S.ctx?.(store) ?? {}) }); if (!again.say?.saved) why.push("done again: not saved: " + JSON.stringify(again)); const all = S.after?.(store, bus) ?? true; if (all !== true) why.push("done again: " + all); }
  if (S.files.some((f) => count(dir, f, S.mark) !== f[2])) why.push("done again: not exactly once"); if (!(await bus.compare()).same) why.push("done again: log and database differ"); same("done again");
  if (alerts.length > 1) why.push("alerted twice"); store.close();
  if (!why.length) fs.rmSync(dir, { recursive: true, force: true });
  return { why, dir, stored, halfLine: c.damaged, tail: old };
}
export async function stepsOf(seed, name) { const r = await child(copy(seed), name), l = r.out.trim().split("\n"); if (l[0] !== "SAVED") throw new Error(name + ": " + r.out.slice(0, 300) + r.err.slice(0, 500)); return JSON.parse(l[1]); }
export async function killAll({ names = Object.keys(SAVES), reps = 1, workers = 4 } = {}) {
  const seed = await prepare(), jobs = [], out = {};
  for (const name of names) { const { steps, kinds } = await stepsOf(seed, name); out[name] = { steps, kills: 0, saved_after: 0, not_saved_after: 0, half_lines: 0, wrong: [] }; for (let s = 1; s <= steps; s++) for (const part of kinds[s - 1] === "writeSync" ? ["before", "half", "after"] : ["before", "after"]) for (let i = 0; i < reps; i++) jobs.push([name, s, part, kinds[s - 1]]); }
  await Promise.all(Array.from({ length: workers }, async () => { for (let j; (j = jobs.shift());) { const [name, s, part, kind] = j, r = await killOnce(seed, name, s, part), o = out[name]; o.kills++; r.stored ? o.saved_after++ : o.not_saved_after++; o.half_lines += r.halfLine; if (r.why.length) o.wrong.push({ step: s, part, kind, why: r.why, kept: r.dir }); } }));
  return out;
}
