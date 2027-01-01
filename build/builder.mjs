// The Builder service (handover 71, part B): runs as the user "builder". It takes the oldest order from the exchange folder, lets the CIO build in the closed box, tests the program
// on two samples (the CIO sees only the first) and an almost empty one, and hands back a program. It never sees a record. His Claude subscription only: no API key, no paid extra usage.
//   node builder.mjs          the service (systemd --user, see lifeos-builder.service)
//   node builder.mjs --once   one round, for the tests
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildBox, kill, tryProgram } from "./box.mjs";
import { openDoor } from "./door.mjs";
import { EXCHANGE, ids, putFile, putFolder, readJson, readPlain } from "./exchange.mjs";
import { notOnPage } from "./facts.mjs";
import { limitOf } from "./limits.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url)), H = os.homedir(), E = process.env, num = (n, d) => Number(E[n] || d);
const BASE = E.BUILDER_BASE || path.join(H, "lifeos-build"), TOOLS_DIR = path.join(H, ".local/share/builder-claude"), CLAUDE = E.BUILDER_CLAUDE || path.join(TOOLS_DIR, "claude-2.1.358"), SOCAT = E.BUILDER_SOCAT || path.join(TOOLS_DIR, "socat"), TOKEN = E.BUILDER_TOKEN || path.join(H, ".config/builder/claude-token");
const ORDERS = path.join(EXCHANGE, "orders"), RESULTS = path.join(EXCHANGE, "results"), MODEL = "claude-opus-5-6", EFFORT = "medium", LIMIT = num("BUILDER_LIMIT_MS", 30 * 60000), POLL = num("BUILDER_POLL_MS", 3000), PAUSE = num("BUILDER_PAUSE_MS", 120000), TRIES = 3, SERVICE_TRIES = 8;
const TOOLS = ["Bash", "Read", "Write", "Edit", "Glob", "Grep"], KINDS = ["new", "answer", "change", "fix"];
const now = () => Date.now(), day = (t = now()) => new Date(t - 4 * 3600000).toISOString().slice(0, 10), log = (...x) => console.log(...x), read = (...p) => fs.readFileSync(path.join(...p), "utf8"), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const save = (f, x) => putFile(f, JSON.stringify(x, null, 1)), cut = (s, n) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);

// everything the program in the box can see. No API key. The token is kept out of shell commands by the scrub of Claude Code.
const environment = () => ({ PATH: "/usr/local/bin:/usr/bin:/bin", HOME: "/home/build", USER: "build", SHELL: "/bin/bash", LANG: "C.UTF-8", TZ: "UTC", TERM: "dumb", XDG_RUNTIME_DIR: E.XDG_RUNTIME_DIR ?? `/run/user/${os.userInfo().uid}`, DBUS_SESSION_BUS_ADDRESS: E.DBUS_SESSION_BUS_ADDRESS ?? `unix:path=/run/user/${os.userInfo().uid}/bus`,
  CLAUDE_CODE_OAUTH_TOKEN: read(TOKEN).trim(), CLAUDE_CONFIG_DIR: "/home/build/config", CLAUDE_CODE_SUBPROCESS_ENV_SCRUB: "1", HTTPS_PROXY: "http://127.0.0.1:3128", HTTP_PROXY: "http://127.0.0.1:3128", DISABLE_UPDATES: "1", DISABLE_AUTOUPDATER: "1", CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1", ENABLE_CLAUDEAI_MCP_SERVERS: "false",
  CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1", CLAUDE_CODE_DISABLE_BUNDLED_SKILLS: "1", CLAUDE_CODE_DISABLE_BACKGROUND_TASKS: "1", CLAUDE_CODE_DISABLE_MODEL_ACCESS_FALLBACK: "1", CLAUDE_CODE_DISABLE_REFUSAL_FALLBACK: "1", PYTHONDONTWRITEBYTECODE: "1" });
const claudeArgs = (prompt, session, resume) => ["/opt/claude", "-p", prompt, "--model", MODEL, "--effort", EFFORT, "--output-format", "stream-json", "--verbose", "--append-system-prompt-file", "/run/build/system.md", "--tools", TOOLS.join(","), "--allowedTools", TOOLS.join(","), "--disallowedTools", "WebSearch,WebFetch,mcp__*,Read(//proc/**)", "--permission-mode", "dontAsk", "--permission-prompts", "none", "--setting-sources", "user", "--strict-mcp-config", "--disable-slash-commands", ...(resume ? ["--resume", session] : ["--session-id", session])];

// one run of Claude Code in the box. Every line of its output is kept in the folder of the project (invented data only)
let running = null;
async function session(dir, prompt, sid, resume, ms, file) {
  const r = { timeout: false, overage: false, limit: null, wait: 0, api: null, result: null, use: [], tokens: null }, cmd = buildBox({ dir, claude: CLAUDE, socat: SOCAT, args: claudeArgs(prompt, sid, resume) }), out = fs.createWriteStream(file, { flags: "a", mode: 0o600 });
  const ef = fs.openSync(path.join(dir, "stderr.txt"), "a", 0o600), p = spawn(cmd[0], cmd.slice(1), { stdio: ["ignore", "pipe", ef], detached: true, env: environment() }); fs.closeSync(ef); running = p; const timer = setTimeout(() => { r.timeout = true; kill(p); }, Math.max(ms, 1000)); let rest = "";
  p.stdout.setEncoding("utf8"); p.stdout.on("data", (d) => { rest += d; let at; while ((at = rest.indexOf("\n")) >= 0) { const l = rest.slice(0, at); rest = rest.slice(at + 1); out.write(l + "\n"); let e; try { e = JSON.parse(l); } catch { continue; }
    if (e.type === "rate_limit_event") { const i = e.rate_limit_info ?? {}; r.use.push({ type: i.rateLimitType, status: i.status, utilization: i.utilization, resets: i.resetsAt }); if (i.status === "rejected") r.limit = i.resetsAt || 0; if (i.isUsingOverage) { r.overage = true; r.limit = i.resetsAt || 0; kill(p); } }
    else if (e.type === "system" && e.subtype === "api_retry") r.wait += (e.retry_delay_ms ?? 0) / 1000; else if (e.type === "assistant" && e.error && !e.parent_tool_use_id) r.api = String(e.error); else if (e.type === "result") { r.result = e; const u = e.usage ?? {}; r.tokens = { in: u.input_tokens ?? 0, made: u.cache_creation_input_tokens ?? 0, again: u.cache_read_input_tokens ?? 0, out: u.output_tokens ?? 0, usd: e.total_cost_usd ?? 0 }; } } });
  await new Promise((ok) => { p.on("error", ok); p.on("close", ok); }); clearTimeout(timer); running = null; await new Promise((ok) => out.end(ok)); return r;
}
// why it must be repeated and is no fault of the build: "limit", "login", "service". null: its end counts (from the pilot)
export function outside(s) {
  if (s.overage) return "limit"; const res = s.result ?? {}, failed = !s.result || res.is_error, text = String(res.result ?? "");
  if (failed && !s.timeout) {
    if (s.limit !== null || ["rate_limit", "billing_error"].includes(s.api) || /hit your .*limit/.test(text)) return "limit"; if (["authentication_failed", "oauth_org_not_allowed", "account_on_hold"].includes(s.api) || [401, 403].includes(res.api_error_status)) return "login";
    if (["overloaded", "server_error", "model_not_found", "unknown"].includes(s.api) || [408, 429, 500, 502, 503, 504, 529].includes(res.api_error_status) || /connection error|unable to connect|ECONN|ETIMEDOUT|socket hang up/i.test(text) || !s.result) return "service";
  }
  return s.timeout && s.wait > 180 ? "service" : null;
}

// ---- one order
const counted = () => readJson(path.join(BASE, "days.json")) ?? {};
// where an order counts (handover 74): the day on which Records let it go, so both count the same; the orders of a check have a count of their own, over all its days
const CHECK = /^[a-z0-9-]{1,20}$/, spanOf = (o) => (CHECK.test(o?.check ?? "") ? `check ${o.check}` : [day(), day(now() - 86400000)].includes(o?.day) ? o.day : day());
const count = (id, o) => { const c = counted(), d = spanOf(o); if (!["new", "change"].includes(o?.kind) || (c[d] ?? []).includes(id)) return; c[d] = [...(c[d] ?? []), id]; const first = day(now() - 86400000); save(path.join(BASE, "days.json"), Object.fromEntries(Object.entries(c).filter(([k]) => k.startsWith("check ") || k >= first))); };
const readSample = (id, s) => { const dir = path.join(ORDERS, id, "sample-" + s), out = {}; try { for (const n of fs.readdirSync(dir)) if (/^[a-z0-9][a-z0-9-]*\.(csv|txt)$/.test(n)) { const t = readPlain(path.join(dir, n)); if (t !== null) out[n] = t; } } catch { /* not there */ } return out; };
const kit = (id, name) => readPlain(path.join(ORDERS, id, "kit", name), 60000);   // role, rules, style and example travel with the order (handover 72)
const notice = (id, x) => putFile(path.join(RESULTS, id + ".note.json"), JSON.stringify({ id, at: new Date().toISOString(), ...x }));
const finish = (id, x, code = null) => { putFolder(RESULTS, id, { "result.json": JSON.stringify({ id, at: new Date().toISOString(), ...x }, null, 1), ...(code ? { "make.py": code } : {}) }); fs.rmSync(path.join(RESULTS, id + ".note.json"), { force: true }); log(`${id}: ${x.state}`); };
const FACTS_NOTE = "These numbers of facts.json are not the ones of the data, after the rules of the guide:";
async function test(code, id, look) {   // what is wrong with the program, in words for the CIO; the samples are invented, so everything may be said about the first one
  const bad = []; for (const s of ["a", "b", "c"]) {
    const files = readSample(id, s); if (!files["today.txt"]) continue; const r = await tryProgram(code, files, look), where = s === "a" ? "On the data in data/" : s === "b" ? "On another data folder of the same form" : "On a data folder where most files have only their first line"; if (r.own) throw Object.assign(new Error("box"), { code: "BOX" });
    if (r.err) bad.push(`${where}: make.py stopped: ${r.err.split("\n").slice(-6).join("\n").slice(-900)}`); else if (r.problems.length) bad.push(`${where}: ${r.problems.join("; ")}.`);
    if (r.wrong.length) bad.push(`${where}: ${FACTS_NOTE} ${r.wrong.slice(0, 12).map((w) => `${w.measure} ${w.period} ${w.group}: you wrote ${w.value}, it is ${w.right}`).join("; ")}.`);
    if (r.html && s === "a") { const n = notOnPage(r.facts, r.html); if (n.length) bad.push(`${where}: numbers of facts.json that cannot be read as text on the page: ${n.slice(0, 8).map((f) => `${f.measure} ${f.period} ${f.group}`).join("; ")}.`); }
  }
  return bad;
}
const words = (f, max) => { const t = readPlain(f, 20000); return t && t.trim() ? t.trim().slice(0, max) : null; };
const questionsIn = (t) => { const l = t.split("\n").map((x) => x.replace(/^\s*(?:[-*]|\d+[.)])\s*/, "").trim()).filter((x) => /\?/.test(x)); return (l.length ? l : [cut(t, 300)]).slice(0, 3).map((x) => cut(x, 300)); };
// no number in what he reads from the CIO: it has seen only invented ones
const plainSummary = (t, n = 2) => (t ? t.replace(/\s+/g, " ").split(/(?<=[.!?])\s+/).filter((s) => !/\d/.test(s)).slice(0, n).join(" ").slice(0, 400) : "");
const FIX = /^[a-z0-9_ ().,:'-]{1,120}$/i;

export async function work(id) {
  const o = readJson(path.join(ORDERS, id, "order.json"), 100000); if (!o || o.id !== id || !KINDS.includes(o.kind) || typeof o.text !== "string") return finish(id, { state: "failed", why: "the order cannot be read" });
  const dir = path.join(BASE, "projects", id.split("-")[0]), sf = path.join(dir, "state.json"), W = path.join(dir, "work"), before = path.join(dir, "before-" + id), tries = path.join(dir, `tries-${id}.json`);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); const n = (readJson(tries)?.n ?? 0) + 1; if (n > TRIES) return finish(id, { state: "failed", why: "it stopped the builder three times" }); save(tries, { n });
  if (o.kind !== "new" && !fs.existsSync(sf)) return finish(id, { state: "failed", why: "the earlier work is not there" });
  // the state before this order is kept whole, so a stop in the middle or the usage limit begins it again from there
  const parts = ["work", "config", "state.json"]; const copy = (from, to) => { for (const p of parts) { fs.rmSync(path.join(to, p), { recursive: true, force: true }); if (fs.existsSync(path.join(from, p))) fs.cpSync(path.join(from, p), path.join(to, p), { recursive: true, verbatimSymlinks: true }); } };
  if (!fs.existsSync(before)) { const tmp = before + ".tmp"; fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp); copy(dir, tmp); fs.renameSync(tmp, before); }
  let t0 = now(), used = 0, runs = 0; const use = [], tokens = { in: 0, made: 0, again: 0, out: 0, usd: 0 };
  for (let again = 0; ; ) {
    copy(before, dir); const st = readJson(sf) ?? { session: randomUUID(), versions: 0, asked: false, begun: false };
    for (const d of ["work/data", "work/result", "config", "run"]) fs.mkdirSync(path.join(dir, d), { recursive: true });
    fs.rmSync(path.join(W, "data"), { recursive: true, force: true }); fs.mkdirSync(path.join(W, "data")); for (const [f, t] of Object.entries(readSample(id, "a"))) fs.writeFileSync(path.join(W, "data", f), t); fs.writeFileSync(path.join(W, "data/data-guide.md"), readPlain(path.join(ORDERS, id, "data-guide.md")) ?? ""); fs.writeFileSync(path.join(W, "house-rules.md"), kit(id, "house-rules.md") ?? read(HERE, "roles/house-rules.md")); fs.writeFileSync(path.join(dir, "run/system.md"), kit(id, "cio.md") ?? read(HERE, "roles/cio.md")); for (const f of ["style.css", "example.html"]) { const t = kit(id, f); if (t) fs.writeFileSync(path.join(W, f), t); }
    for (const f of ["questions.md", "cannot.md", "result/summary.txt"]) fs.rmSync(path.join(W, f), { recursive: true, force: true });
    const make = path.join(W, "result/make.py"); if (Number.isInteger(o.base) && fs.existsSync(path.join(dir, `v${o.base}.py`))) fs.copyFileSync(path.join(dir, `v${o.base}.py`), make);
    const door = await openDoor(path.join(dir, "run/proxy.sock")), file = path.join(dir, `transcript-${id}.jsonl`); let why = null, limit = null, late = false;
    const run = async (prompt) => { const a = now(), s = await session(dir, prompt, st.session, st.begun, LIMIT - used, file); used += now() - a; runs += 1; use.push(...s.use); for (const k of Object.keys(tokens)) tokens[k] += Number(s.tokens?.[k]) || 0; st.begun = st.begun || !!s.result; why = outside(s); limit = s.limit; late = s.timeout; save(sf, st); return !why && !late; };
    const P = { new: () => o.text, answer: () => (o.auto ? "He did not answer. Decide yourself and build it now. Say on the page and in summary.txt what you assumed." : o.text), change: () => `${o.text}${Number.isInteger(o.base) && o.base !== st.versions ? `\n\n(result/make.py is version ${o.base} again. Go on from there.)` : ""}${kit(id, "change.md") ? "\n\n" + kit(id, "change.md").trim() : ""}`,
      fix: () => `The program ran on his real data, which you cannot see. It is not right yet: ${(o.problems ?? []).filter((x) => FIX.test(x)).slice(0, 12).join("; ")}. Look at the guide again, find out which form of data your program treats wrongly (empty files, returns, two currencies, a line without a date, names with commas or accents), repair it, and test it with data of your own.` };
    let end = null;
    try {
      let ok = await run(P[o.kind]()); const q = () => words(path.join(W, "questions.md"), 1500), no = () => words(path.join(W, "cannot.md"), 600);
      if (ok && o.kind === "new" && !fs.existsSync(make) && q()) { st.asked = true; save(sf, st); end = { state: "questions", questions: questionsIn(q()) }; }
      if (ok && !end && !fs.existsSync(make) && q()) { fs.rmSync(path.join(W, "questions.md")); ok = await run("No more questions. Decide yourself and build it now."); }
      if (ok && !end && no()) end = { state: "cannot", text: plainSummary(no(), 4) || "Your records do not hold what this needs." };
      if (ok && !end) {
        const src = () => readPlain(make, 1e6); const look = { css: kit(id, "style.css"), free: o.free === true }; let bad = src() ? await test(src(), id, look) : ["There is no result/make.py."];
        if (bad.length) { ok = await run(`I tested result/make.py and it is not right yet.\n${bad.join("\n")}\nRepair it and test everything again.`); if (ok) bad = src() ? await test(src(), id, look) : ["There is no result/make.py."]; }
        if (ok && bad.length) end = { state: "failed", why: /stopped:|it ended|did not end|too much/.test(bad.join()) ? "the program stops with an error" : /not the ones/.test(bad.join()) ? "the numbers are not right" : "the page is not right" };
        if (ok && !bad.length) { const code = src(); if (code.includes(read(TOKEN).trim())) end = { state: "failed", why: "the program held something secret" }; else { st.versions += 1; fs.writeFileSync(path.join(dir, `v${st.versions}.py`), code); save(sf, st); end = { state: "done", version: st.versions, summary: plainSummary(words(path.join(W, "result/summary.txt"), 1000)), code }; } }
      }
      if (!end && late && !why) end = { state: "failed", why: "it was not finished in 30 minutes" };
      if (stopping) { save(tries, { n: n - 1 }); throw Object.assign(new Error("stop"), { code: "STOP" }); }
    } catch (e) { if (!["BOX", "NOLIMIT"].includes(e?.code)) throw e; why = "service"; log(`${id}: the closed box does not start`); } finally { door.close(); }
    if (end) { const { code, ...x } = end; save(path.join(dir, `record-${id}.json`), { id, kind: o.kind, state: x.state, minutes: Math.round(used / 6000) / 10, runs, tokens, tries: n, repeated: again, use, door: door.log }); finish(id, { ...x, minutes: Math.round(used / 6000) / 10, runs, tokens, use: use.filter((u) => typeof u.utilization === "number").slice(-2) }, code); fs.rmSync(before, { recursive: true, force: true }); fs.rmSync(tries, { force: true }); return; }
    // not its fault: wait, then begin this order again from the state before it
    again += 1; if (why === "service" && again >= SERVICE_TRIES) { finish(id, { state: "failed", why: "Claude could not be reached" }); fs.rmSync(before, { recursive: true, force: true }); return; }
    const until = why === "limit" ? (limit ? limit * 1000 + 90000 : now() + 1800000) : why === "login" ? now() + 1800000 : now() + PAUSE * again; log(`${id}: ${why}; again later`); if (why !== "service") notice(id, { why, until: new Date(until).toISOString() }); used = 0; try { await wait(until - now()); } catch (e) { save(tries, { n: n - 1 }); throw e; }
  }
}
let stopping = false; async function wait(ms) { const end = now() + ms; while (now() < end && !stopping) await sleep(Math.min(1000, Math.max(5, end - now()))); if (stopping) throw Object.assign(new Error("stop"), { code: "STOP" }); }
// the orders that have no result: his own first, then those of a check; the oldest first
export function queue() { return ids(ORDERS).filter((id) => !fs.existsSync(path.join(RESULTS, id))).map((id) => ({ id, o: readJson(path.join(ORDERS, id, "order.json"), 100000) })).sort((a, b) => Number(CHECK.test(a.o?.check ?? "")) - Number(CHECK.test(b.o?.check ?? "")) || String(a.o?.at ?? "").localeCompare(String(b.o?.at ?? "")) || a.id.localeCompare(b.id)); }
export async function round() {
  for (const { id, o } of queue()) {   // one that meets its limit waits and does not stop the others. Records holds his orders back itself; this is the second lock
    const c = counted()[spanOf(o)] ?? []; if (["new", "change"].includes(o?.kind) && !c.includes(id) && c.length >= limitOf(o.limit)) { if (!fs.existsSync(path.join(RESULTS, id + ".note.json"))) notice(id, { why: "day", until: `${day(now() + 86400000)}T04:01:00.000Z` }); continue; }
    count(id, o); await work(id); return true;
  }
  return false;
}
async function main() {
  if (E.ANTHROPIC_API_KEY || E.ANTHROPIC_AUTH_TOKEN) { console.error("an API key is set: stopped. Only the subscription may be used."); process.exit(1); }
  for (const [f, what] of [[CLAUDE, "Claude Code"], [SOCAT, "socat"], [TOKEN, "the token"], [ORDERS, "the exchange folder"]]) if (!fs.existsSync(f)) { console.error(`cannot start: ${what} is missing`); process.exit(1); }
  fs.mkdirSync(BASE, { recursive: true, mode: 0o700 }); for (const s of ["SIGTERM", "SIGINT"]) process.on(s, () => { stopping = true; if (running) kill(running); setTimeout(() => process.exit(0), 200); });
  if (process.argv.includes("--once")) { while (await round()) { /* until nothing is left */ } return; }
  const beat = () => { try { putFile(path.join(RESULTS, "alive"), "1\n"); } catch { /* Records will say it */ } }; beat(); setInterval(beat, 60000).unref(); log("ready"); while (!stopping) { let did = false; try { did = await round(); } catch (e) { if (e?.code !== "STOP") log(`an order could not be finished (${e?.code ?? e?.name ?? "error"}); trying again`); await sleep(POLL); } if (!did) await sleep(POLL); }
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) main();
