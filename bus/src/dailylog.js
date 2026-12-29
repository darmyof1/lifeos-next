// B13: the readable log. Every event, every state change, every planned and written line and every notice is also ONE plain line in an append-only
// Markdown file per day (AST), written by code. After " :: " each line holds the same facts as JSON, so the store can be rebuilt from these files alone.
import fs from "node:fs";
import path from "node:path";

const AST = 4 * 3600 * 1000;
const dayOf = (t) => new Date(t - AST).toISOString().slice(0, 10);
const timeOf = (t) => new Date(t - AST).toISOString().slice(11, 19);
const oneLine = (s) => String(s ?? "").replace(/\s+/g, " ").slice(0, 80);

export function createDailyLog(dir, now = () => Date.now()) {
  const put = (words, kind, obj) => {
    const t = now(), file = path.join(dir, dayOf(t) + ".md");
    fs.mkdirSync(dir, { recursive: true });
    const head = fs.existsSync(file) ? "" : `# Bus log ${dayOf(t)} (written by code, append only; the bus store can be rebuilt from these files)\n`;
    fs.appendFileSync(file, `${head}- ${timeOf(t)} ${kind} ${words} :: ${JSON.stringify(obj)}\n`);
  };
  return {
    event: (r) => put(`${r.id} ${r.type}${r.status ? " " + r.status : ""}${r.item ? ` "${oneLine(r.item)}"` : ""} from ${r.from_agent}${r.to_agent ? " to " + r.to_agent : ""}`, "event", r),
    state: (id, o) => put(`${id} ${o.state}`, "state", { id, ...o }),
    status: (id, status) => put(`${id} ${status}`, "status", { id, status }),
    line: (w) => put(`${w.event_id}${w.tag} ${w.agent}/${w.file}`, "line", w),
    written: (event_id, tag) => put(`${event_id}${tag}`, "written", { event_id, tag }),
    notice: (event_id, text, ts) => put(`${event_id}`, "notice", { event_id, text, ts }),
  };
}

// All entries of the log in the order they were written: [{ kind, t, obj }]
export function readLog(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const f of fs.readdirSync(dir).filter((x) => /^\d{4}-\d{2}-\d{2}\.md$/.test(x)).sort()) {
    for (const l of fs.readFileSync(path.join(dir, f), "utf8").split("\n")) {
      const m = /^- (\d\d:\d\d:\d\d) ([a-z]+) .*? :: (\{.*\})$/.exec(l);
      if (m) { try { out.push({ kind: m[2], t: m[1], obj: JSON.parse(m[3]) }); } catch { /* a damaged line is skipped and counted by the caller */ } }
    }
  }
  return out;
}

// Rebuilds an EMPTY store from the log: events (with their numbers), history, planned and written lines, notices. Returns counts.
export function rebuildStore(dir, store) {
  const r = { events: 0, states: 0, lines: 0, written: 0, notices: 0 };
  for (const { kind, obj } of readLog(dir)) {
    if (kind === "event") { store.restoreEvent(obj); r.events++; }
    else if (kind === "state") { store.restoreState(obj); r.states++; }
    else if (kind === "status") { store.restoreStatus(obj); r.states++; }
    else if (kind === "line") { store.addWrite(obj.event_id, obj.tag, obj.agent, obj.file, obj.line, { quiet: true }); r.lines++; }
    else if (kind === "written") { store.markWrite(obj.event_id, obj.tag, { quiet: true }); r.written++; }
    else if (kind === "notice") { store.restoreNotice(obj); r.notices++; }
  }
  return r;
}
