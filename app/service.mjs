// The Slack connector of the test channel (handover 59 part 2). Invented data only, its own folder, nothing of the five agents.
// His message goes to an inbox table BEFORE Slack gets its confirmation; messages are done one at a time, in order; the first sign ("Working on it") is one
// message that is later changed into the answer, so there is one answer per message, also after a restart. The log never holds a message, a token or an ID.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { SocketModeClient, LogLevel } from "@slack/socket-mode";
import { WebClient } from "@slack/web-api";
import { handle, check, openHistory, closeQuestions, smallCall } from "./agent.mjs";
import { createDesk } from "../build/records.mjs";
import { servePages } from "../build/pages.mjs";
import { readAddress } from "../build/address.mjs";
import { CHIEFS } from "./voice.mjs";
import { check as filter, stoppedAnswer } from "./filter.mjs";

const H = os.homedir(), HOME = process.env.LIFEOS_HOME || path.join(H, "lifeos-next-service", "data");
const SECRETS = process.env.LIFEOS_SECRETS || path.join(H, ".config", "lifeos-next", "slack.env"), KEY_FILE = process.env.LIFEOS_KEY_FILE || path.join(H, "loop1", "openai.env");
const ALERT = process.env.LIFEOS_ALERT || path.join(H, "bin", "notify-ceo.sh"), CHECK_MS = Number(process.env.LIFEOS_CHECK_MS || 15000), DAY_CAP = Number(process.env.LIFEOS_DAY_CAP || 1);
const NAMES = { "next-inbox": "inbox", "next-health": "health", "next-life": "life", "next-money": "money", "next-calendar": "calendar", "next-build": "build" }, LOOK_MS = Number(process.env.LIFEOS_LOOK_MS || 60000), FIRST_SIGN = "Working on it…", THREAD_DAYS = 7, MARGIN = 120;
const log = (...x) => console.log(...x);
// a crash is one line with the name of the error: never its text, which can hold a part of a message
for (const e of ["uncaughtException", "unhandledRejection"]) process.on(e, (x) => { console.error("the program stopped: " + (/^[A-Z][A-Za-z0-9_]+$/.test(x?.code ?? x?.name ?? "") ? x?.code ?? x.name : "error")); process.exit(1); });
const die = (what) => { console.error("cannot start: " + what); process.exit(1); };
const alert = (title, text) => { try { execFile(ALERT, [title, text], { timeout: 15000 }, () => {}); } catch { /* an alert never blocks */ } };

// ---- secrets: the three Slack values from his own file, and ONLY the key line of the model key file; neither is ever printed or copied
function lines(file) { return fs.readFileSync(file, "utf8").split("\n").map((l) => l.trim().replace(/^export\s+/, "")); }
function value(list, name) { const l = list.find((x) => x.startsWith(name + "=")); return l ? l.slice(name.length + 1).replace(/^["']|["']$/g, "") : null; }
if (!fs.existsSync(SECRETS)) die("the token file is missing (run tokens.py)");
if (fs.statSync(SECRETS).mode & 0o077) die("the token file can be read by others than your user");
const secrets = lines(SECRETS), BOT = value(secrets, "SLACK_BOT_TOKEN"), APP = value(secrets, "SLACK_APP_TOKEN"), CEO = value(secrets, "SLACK_CEO_ID");
if (!BOT || !APP || !CEO) die("the token file lacks a value (run tokens.py)");
process.env.OPENAI_API_KEY = value(lines(KEY_FILE), "OPENAI_API_KEY") || die("no model key");

// ---- the inbox
fs.mkdirSync(HOME, { recursive: true, mode: 0o700 });
const db = new DatabaseSync(path.join(HOME, "inbox.sqlite"));
db.exec(`pragma busy_timeout = 15000; pragma journal_mode = wal; pragma secure_delete = on; create table if not exists msgs (id integer primary key autoincrement, channel text not null, ts text not null, thread_ts text, text text not null,
  state text not null default 'new', ack_ts text, answer text, attempts integer not null default 0, unique(channel, ts));
  create table if not exists kv (k text primary key, v text not null)`);
try { db.exec("alter table msgs add column file integer not null default 0"); } catch { /* the column is there */ }   // 1: a picture or file came with the message
try { db.exec("alter table msgs add column stopped text"); } catch { /* the column is there */ }   // the kind of private value the filter found; the text itself is never written
const get = (k) => db.prepare("select v from kv where k = ?").get(k)?.v ?? null;
const set = (k, v) => db.prepare("insert into kv (k, v) values (?,?) on conflict(k) do update set v = excluded.v").run(k, String(v));
const update = (id, o) => db.prepare(`update msgs set ${Object.keys(o).map((k) => k + " = ?").join(", ")} where id = ?`).run(...Object.values(o), id);
if (!get("first_start")) { set("first_start", (Date.now() / 1000).toFixed(6)); set("seen_until", get("first_start")); }

// ---- the daily limit (AST day), kept on disk, counted after every model call
const day = () => new Date(Date.now() - 4 * 3600000).toISOString().slice(0, 10);
const spent = () => Number(get("usd:" + day()) ?? 0);
const budget = { ok: () => spent() < DAY_CAP, add: (c) => set("usd:" + day(), spent() + c) };
function limitAlert() { if (get("limit_alert") === day()) return; set("limit_alert", day()); alert("LifeOS Next", "Daily limit of the test service reached: nothing more is saved today."); }

// ---- Slack
const slackApiUrl = process.env.SLACK_API_URL, clientOptions = slackApiUrl ? { slackApiUrl } : {};
const quiet = { debug() {}, info() {}, warn() {}, error: () => log("slack library error"), setLevel() {}, getLevel: () => LogLevel.ERROR, setName() {} };   // the library's own lines can hold addresses with tickets
const web = new WebClient(BOT, { ...clientOptions, logger: quiet });
const unescape = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&"), escape = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const channels = new Map();   // id -> area
// The name and the picture of the chief of the channel. They need chat:write.customize; without it everything goes out under the app's own name, and it is tried again after an hour.
let plainUntil = 0;
async function post(channel, args) {
  const c = CHIEFS[channels.get(channel)];
  if (c && Date.now() > plainUntil) {
    try { return await web.chat.postMessage({ channel, ...args, username: c.name, icon_emoji: c.icon }); }
    catch (e) { if (!["missing_scope", "not_allowed_token_type", "invalid_arguments", "no_permission", "access_denied"].includes(e?.data?.error)) throw e; plainUntil = Date.now() + 3600000; log("the names of the chiefs need the right chat:write.customize; posting under the app's name"); }
  }
  return web.chat.postMessage({ channel, ...args });
}
// The channels by their names. One that is not there yet is no error: it is looked for again every minute, and what he wrote there meanwhile is fetched.
let missing = null, looking = false;
async function findChannels() {
  const list = []; let cursor; do { const r = await web.conversations.list({ types: "private_channel", limit: 200, exclude_archived: true, ...(cursor ? { cursor } : {}) }); list.push(...(r.channels ?? [])); cursor = r.response_metadata?.next_cursor; } while (cursor);
  const fresh = [], gone = [];
  for (const [name, area] of Object.entries(NAMES)) { const c = list.find((x) => x.name === name); if (!c) { if (![...channels.values()].includes(area)) gone.push(name); } else if (!channels.has(c.id)) { for (const [id, a] of channels) if (a === area) channels.delete(id); channels.set(c.id, area); fresh.push(name); } }
  if (gone.join() !== missing && (gone.length || missing)) log(gone.length ? `channels not there yet: ${gone.join(", ")} (make them private and invite the app; I find them without a restart)` : "all channels are there");
  missing = gone.join(); return fresh;
}
async function lookAgain() {
  if (looking || !connected) return; looking = true;
  try { const fresh = await findChannels(); if (fresh.length) { log(`channel found: ${fresh.join(", ")}`); await catchUp(); kick(); } } catch { log("looking for the channels failed"); } finally { looking = false; }
}

// ---- his message comes in: store it (at once, synchronously), then show that it arrived
const signs = new Map();      // row id -> the promise of the first sign
let signChain = Promise.resolve();
let lastLook = 0;
function receive(m) {
  if (m.type === "message" && m.user === CEO && !m.bot_id && !channels.has(m.channel) && missing && Date.now() - lastLook > Math.min(5000, LOOK_MS)) { lastLook = Date.now(); lookAgain(); }   // perhaps a channel that was just made
  if (m.type !== "message" || !channels.has(m.channel) || m.user !== CEO || m.bot_id) return;
  if (m.subtype && !["thread_broadcast", "file_share"].includes(m.subtype)) return;   // edits, deletions, joins
  const text = unescape(String(m.text ?? "")).trim();
  if ((!text && !m.files?.length && m.subtype !== "file_share") || Number(m.ts) <= Number(get("first_start"))) return;   // a picture or file alone is answered too
  const thread = m.thread_ts && m.thread_ts !== m.ts ? m.thread_ts : null;
  const seen = filter(text); let r;   // BEFORE anything is written: of a stopped message only its place, time and kind are kept
  try { r = db.prepare("insert or ignore into msgs (channel, ts, thread_ts, text, file, stopped) values (?,?,?,?,?,?)").run(m.channel, m.ts, thread, seen.ok ? text : "", m.files?.length || m.subtype === "file_share" ? 1 : 0, seen.ok ? null : seen.kind); }
  catch { return cannotStore(m.channel, m.ts, thread, seen.ok ? CANNOT : stoppedAnswer(seen.kind)); }
  if (!r.changes) return;
  const id = Number(r.lastInsertRowid);
  signChain = signChain.then(() => firstSign(id)).catch(() => log("could not show the first sign"));
  signs.set(id, signChain);
  kick();
}
// The disk is full or gone: he reads it at once, from memory; this message is not done later either (it is closed as soon as the disk works again).
const CANNOT = "Not saved: I cannot write to my disk. Send it again when this is repaired.", refused = new Map();
function cannotStore(channel, ts, thread_ts, answer) {
  const k = channel + "|" + ts; if (refused.has(k)) return; refused.set(k, { channel, ts, thread_ts, answer });
  diskAlert(); post(channel, { text: answer, ...(thread_ts ? { thread_ts } : {}), metadata: { event_type: "lifeos_answer", event_payload: { for: ts } } }).catch(() => log("could not answer"));
}
let diskAlerted = false;
function diskAlert() { if (diskAlerted) return; diskAlerted = true; if (!fs.existsSync(path.join(HOME, "bus", "alerted-log"))) alert("LifeOS", "LifeOS: records cannot be written to disk. Nothing is saved until this is repaired."); }
function closeRefused() {
  for (const [k, m] of refused) { try { db.prepare("insert or ignore into msgs (channel, ts, thread_ts, text, state, answer) values (?,?,?,'','done',?)").run(m.channel, m.ts, m.thread_ts, m.answer); refused.delete(k); } catch { return; } }
  diskAlerted = false;
}
const row = (id) => db.prepare("select * from msgs where id = ?").get(id);
async function firstSign(id) {
  const m = row(id); if (m.ack_ts) return;
  const r = await post(m.channel, { text: FIRST_SIGN, ...(m.thread_ts ? { thread_ts: m.thread_ts } : {}), metadata: { event_type: "lifeos_answer", event_payload: { for: m.ts } } });
  update(id, { ack_ts: r.ts });
}
// after a stop between posting and remembering: find our own message for this one, so there is never a second
async function findSign(m) {
  const a = { channel: m.channel, oldest: m.ts, limit: 100, include_all_metadata: true };
  const r = m.thread_ts ? await web.conversations.replies({ ...a, ts: m.thread_ts }) : await web.conversations.history(a);
  return r.messages?.find((x) => x.metadata?.event_type === "lifeos_answer" && x.metadata.event_payload?.for === m.ts)?.ts ?? null;
}
async function deliver(id) {
  await signs.get(id);
  let m = row(id);
  if (!m.ack_ts) { const found = await findSign(m); if (found) update(id, { ack_ts: found }); else await firstSign(id); m = row(id); }
  await web.chat.update({ channel: m.channel, ts: m.ack_ts, text: escape(m.answer) });
  update(id, { state: "done" }); signs.delete(id); if (desk && m.ack_ts) try { desk.ack(m.channel, m.ts, m.ack_ts); } catch { /* only for a thread under the answer */ }
}

// ---- the CIO's desk (handover 71): it takes the orders of next-build, shows drafts and makes the kept pages again. A fault in it never stops the records.
const address = readAddress({ log });   // his own address for the links, when he has set one
const desk = (() => { try { return createDesk({ home: HOME, address, log, word: (sys, text) => smallCall(sys, text, budget),
  post: ({ channel, thread_ts, text, wide, key }) => post(channel, { text: escape(text), thread_ts, unfurl_links: false, unfurl_media: false, ...(wide ? { reply_broadcast: true } : {}), metadata: { event_type: "lifeos_build", event_payload: { key } } }),
  findPost: async (p, key) => (await web.conversations.replies({ channel: p.channel, ts: p.root, limit: 200, include_all_metadata: true })).messages?.some((x) => x.metadata?.event_type === "lifeos_build" && x.metadata.event_payload?.key === key) }); } catch { log("the build desk cannot start; the rest goes on"); return null; } })();
const BUILD_MS = Number(process.env.LIFEOS_BUILD_ROUND_MS || 3000);
function startDesk() { if (!desk) return; servePages({ port: desk.port, secret: desk.secret, pages: desk.pages, host: address?.host ?? null, log }); let on = false; setInterval(async () => { if (on || !connected) return; on = true; try { await desk.round(); } catch { log("the build desk failed; trying again"); } finally { on = false; } }, BUILD_MS); }
async function atDesk(m, area) { if (!desk || area !== "build") return null; return desk.message({ channel: m.channel, ts: m.ts, thread: m.thread_ts, text: m.text, ack: m.ack_ts ?? row(m.id).ack_ts }); }

// ---- one message at a time, in order; the 15-second check takes its turn between messages
let chain = Promise.resolve(), queued = false;
function kick() { if (!queued) { queued = true; chain = chain.then(drain); } }
async function drain() {
  queued = false;
  for (;;) {
    const m = db.prepare("select * from msgs where state != 'done' order by cast(ts as real) limit 1").get();
    if (!m) return;
    try {
      if (m.state !== "answered") await turn(m);
      await deliver(m.id);
    } catch {
      log("a message could not be finished; trying again in 5 s");
      setTimeout(kick, 5000).unref(); return;
    }
  }
}
async function turn(m) {
  const area = channels.get(m.channel), redo = m.state === "working";
  if (!m.stopped && m.text) { const seen = filter(m.text); if (!seen.ok) { m.stopped = seen.kind; update(m.id, { text: "", stopped: seen.kind }); } }   // written before there was a filter
  if (m.stopped) { const answer = stoppedAnswer(m.stopped); closeQuestions(HOME, m.thread_ts ? `${area}:${m.thread_ts}` : area, answer); return update(m.id, { state: "answered", answer }); }
  if (m.attempts >= 3) return update(m.id, { state: "answered", answer: "Not finished: this message stopped the program three times. Ask what was saved before you send it again." });
  if (!m.text) { closeQuestions(HOME, area); return update(m.id, { state: "answered", answer: "I can only read text for now. Nothing was saved." }); }
  update(m.id, { state: "working", attempts: m.attempts + 1 });
  if (!budget.ok()) { limitAlert(); return update(m.id, { state: "answered", answer: "Daily limit reached, not saved." }); }
  const session = m.thread_ts ? `${area}:${m.thread_ts}` : area;
  if (m.thread_ts) seedThread(m, session);
  let answer;
  try {
    const built = await atDesk(m, area);   // an order, a change, a yes or a no for a page; a fact beside it is still saved below
    if (built && !built.fact) return update(m.id, { state: "answered", answer: built.answer });
    const r = await handle({ home: HOME, channel: area, session, messageId: `${area}-${m.ts}`, text: built?.fact ?? m.text, wrote: Number(m.ts) * 1000, file: !!m.file, budget, redo: redo ? {} : null, alertCommand: ALERT, log });
    answer = r.reply || "OK";
    if (r.error === "daily limit") limitAlert();
    else if (r.error && !["filter", "records cannot be opened"].includes(r.error) && !r.says.some((s) => s.saved)) answer = "Not saved: the model did not answer. Send it again later.";
    if (built) answer = `${built.answer}\n${answer}`;
    if (m.thread_ts && /\?|Not saved/.test(answer)) mirror(area, m.text, answer);   // an open question can be answered in the channel too
  } catch {
    log("a turn failed");
    answer = "Not finished: something went wrong. Ask what was saved before you send it again.";
  }
  update(m.id, { state: "answered", answer });
}
function mirror(area, text, answer) { const h = openHistory(HOME); h.add(area, "user", `Channel: ${area}\n${text}`); h.add(area, "assistant", answer); h.close(); }
// a thread is its own conversation; it starts with the message it hangs under and the answer to it
function seedThread(m, session) {
  const h = openHistory(HOME);
  if (!h.last(session).length) {
    const p = db.prepare("select * from msgs where channel = ? and (ts = ? or ack_ts = ?) and state = 'done'").get(m.channel, m.thread_ts, m.thread_ts);
    if (p) { h.add(session, "user", `Channel: ${channels.get(m.channel)}\n${p.text}`); h.add(session, "assistant", p.answer); }
  }
  h.close();
}

// ---- after a start or a reconnect: fetch what was missed, threads too
let caughtUp = false, connected = false;
async function pages(method, args) { const out = []; let cursor; do { const r = await web.conversations[method]({ ...args, ...(cursor ? { cursor } : {}) }); out.push(...(r.messages ?? [])); cursor = r.response_metadata?.next_cursor; } while (cursor); return out; }
async function catchUp() {
  caughtUp = false;
  const since = Math.max(Number(get("first_start")), Number(get("seen_until")) - MARGIN);
  try {
    const found = [];
    for (const channel of channels.keys()) {
      const top = await pages("history", { channel, oldest: String(Math.min(since, Date.now() / 1000 - THREAD_DAYS * 86400)), limit: 200 });
      for (const p of top) {
        if (Number(p.ts) > since) found.push({ ...p, channel });
        if (p.reply_count && Number(p.latest_reply) > since) for (const x of await pages("replies", { channel, ts: p.ts, oldest: String(since), limit: 200 })) if (x.ts !== p.ts && Number(x.ts) > since) found.push({ ...x, channel });
      }
    }
    for (const m of found.sort((a, b) => Number(a.ts) - Number(b.ts))) receive(m);
    caughtUp = true;
  } catch { log("catching up failed; trying again in 10 s"); setTimeout(catchUp, 10000).unref(); }
}

// ---- the 15-second check; the outside check (watch.sh) looks at the age of the heartbeat file
const beat = () => fs.writeFileSync(path.join(HOME, "heartbeat"), new Date().toISOString() + "\n");
function tick() {
  chain = chain.then(async () => {
    try { if (fs.existsSync(path.join(HOME, "bus", "bus.sqlite"))) await check(HOME, ALERT, log); beat(); if (refused.size || diskAlerted) closeRefused(); if (connected && caughtUp) set("seen_until", (Date.now() / 1000).toFixed(6)); }
    catch { log("the 15-second check failed"); }
    if (db.prepare("select 1 from msgs where state != 'done' limit 1").get()) kick();
  });
}

// The rehearsal with a private copy (handover 67) says once in next-inbox what it is.
async function banner() {
  const c = [...channels].find(([, a]) => a === "inbox")?.[0]; if (process.env.LIFEOS_REHEARSAL !== "1" || !c || get("banner")) return;
  try { await post(c, { text: "REHEARSAL with a copy of your real data. What you save here goes only into the copy, and the copy is deleted at the end." }); set("banner", 1); } catch { log("the line about the rehearsal could not be posted"); }
}
async function main() {
  await findChannels();
  const socket = new SocketModeClient({ appToken: APP, logger: quiet, clientOptions });
  socket.on("message", async ({ event, ack }) => { receive(event); await ack(); });   // stored first, confirmed after
  socket.on("connected", async () => { connected = true; await catchUp(); await banner(); kick(); log("ready"); });
  for (const e of ["reconnecting", "disconnected", "close"]) socket.on(e, () => { connected = false; });
  beat();
  tick();   // the start check, before his first message
  startDesk();
  await socket.start();
  setInterval(tick, CHECK_MS); setInterval(() => { if (missing) lookAgain(); }, LOOK_MS);
  kick();
}
for (const s of ["SIGTERM", "SIGINT"]) process.on(s, () => process.exit(0));   // every step is on disk: stopping at any moment is safe
main().catch(() => die("Slack did not accept the connection (check the tokens and that the app is installed)"));
