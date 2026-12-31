// A fake Slack for the tests: the Web API methods the service uses, and a Socket Mode WebSocket written by hand (no extra package). Made-up IDs only.
import http from "node:http";
import { createHash } from "node:crypto";

export const CEO = "U0TESTCEO01", CHANNELS = { "next-inbox": "C0TESTINBOX", "next-life": "C0TESTLIFE1", "next-health": "C0TESTHEALT", "next-money": "C0TESTMONEY", "next-calendar": "C0TESTCALEN", "next-build": "C0TESTBUILD" };
const frame = (op, data) => { const b = Buffer.from(data), n = b.length; const head = n < 126 ? Buffer.from([0x80 | op, n]) : n < 65536 ? Buffer.from([0x80 | op, 126, n >> 8, n & 255]) : null; return Buffer.concat([head, b]); };

export async function fakeSlack({ hidden = [], customize = true } = {}) {   // hidden: channels that are not there yet; customize: the app may post under other names
  const messages = [];   // everything in the channels, the bot's posts included
  const acks = new Map(), socks = new Set(), log = [];
  const fake = { customize }; let n = 0, clock = Date.now() / 1000;
  const nextTs = () => { clock = Math.max(clock + 0.001, Date.now() / 1000); return clock.toFixed(6); };
  const api = {
    "apps.connections.open": () => ({ url: `ws://127.0.0.1:${srv.address().port}/socket` }),
    "conversations.list": () => ({ channels: Object.entries(CHANNELS).filter(([name]) => !hidden.includes(name)).map(([name, id]) => ({ id, name, is_member: true })) }),
    "chat.postMessage": (a) => { if ((a.username || a.icon_emoji) && !fake.customize) { log.push(["refused"]); return { ok: false, error: "missing_scope" }; } const m = { type: "message", channel: a.channel, ts: nextTs(), thread_ts: a.thread_ts, text: a.text, bot_id: "B0TEST", ...(a.username ? { subtype: "bot_message", username: a.username, icon: a.icon_emoji } : {}), metadata: a.metadata ? JSON.parse(a.metadata) : undefined }; messages.push(m); log.push(["post", m.ts, a.text]); return { ts: m.ts, channel: a.channel }; },
    "chat.update": (a) => { const m = messages.find((x) => x.channel === a.channel && x.ts === a.ts); if (!m) return { ok: false, error: "message_not_found" }; m.text = a.text; m.updates = (m.updates ?? 0) + 1; log.push(["update", a.ts, a.text]); return { ts: a.ts }; },
    "conversations.history": (a) => ({ messages: messages.filter((m) => m.channel === a.channel && (!m.thread_ts || m.thread_ts === m.ts) && Number(m.ts) > Number(a.oldest ?? 0)).map((m) => { const r = messages.filter((x) => x.thread_ts === m.ts && x.channel === m.channel); return r.length ? { ...m, reply_count: r.length, latest_reply: r.at(-1).ts } : m; }).reverse() }),
    "conversations.replies": (a) => ({ messages: messages.filter((m) => m.channel === a.channel && (m.ts === a.ts || (m.thread_ts === a.ts && Number(m.ts) > Number(a.oldest ?? 0)))) }),
  };
  const srv = http.createServer((req, res) => { let b = ""; req.on("data", (d) => (b += d)); req.on("end", () => {
    const name = req.url.replace(/^\/api\//, "").split("?")[0]; const args = Object.fromEntries(new URLSearchParams(b || req.url.split("?")[1]));
    const out = api[name] ? api[name](args) : { ok: false, error: "unknown_method" };
    res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify({ ok: true, ...out })); }); });
  srv.on("upgrade", (req, sock) => {
    sock.write("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + createHash("sha1").update(req.headers["sec-websocket-key"] + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64") + "\r\n\r\n");
    socks.add(sock); let buf = Buffer.alloc(0);
    sock.on("data", (d) => { buf = Buffer.concat([buf, d]);
      while (buf.length >= 2) {
        const op = buf[0] & 15; let len = buf[1] & 127, at = 2; if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); at = 4; }
        if (buf.length < at + 4 + len) return;
        const mask = buf.subarray(at, at + 4), data = Buffer.from(buf.subarray(at + 4, at + 4 + len)).map((x, i) => x ^ mask[i % 4]); buf = buf.subarray(at + 4 + len);
        if (op === 9) sock.write(frame(10, data));
        else if (op === 8) sock.end();
        else if (op === 1) { const j = JSON.parse(Buffer.from(data).toString()); if (j.envelope_id) acks.set(j.envelope_id, Date.now()); }
      } });
    sock.on("close", () => socks.delete(sock)); sock.on("error", () => socks.delete(sock));
    sock.write(frame(1, JSON.stringify({ type: "hello" })));
  });
  const ping = setInterval(() => { for (const s of socks) s.write(frame(9, "p")); }, 3000);
  await new Promise((r) => srv.listen(0, r));
  const send = (event) => { const id = "env-" + ++n; for (const s of socks) s.write(frame(1, JSON.stringify({ type: "events_api", envelope_id: id, payload: { type: "event_callback", event } }))); return id; };
  return {
    url: `http://127.0.0.1:${srv.address().port}/api/`, messages, acks, log, send, fake, show: (name) => hidden.splice(hidden.indexOf(name), 1), connected: () => socks.size > 0,
    // a message in a channel; delivered now unless the service is away (live: false)
    say(channelName, text, { user = CEO, thread_ts, live = true, ...extra } = {}) { const m = { type: "message", channel: CHANNELS[channelName] ?? channelName, user, ts: nextTs(), text, ...(thread_ts ? { thread_ts } : {}), ...extra }; messages.push(m); if (live) m.envelope = send(m); return m; },
    bot: () => messages.filter((m) => m.bot_id === "B0TEST"),
    close: () => { clearInterval(ping); for (const s of socks) s.destroy(); srv.close(); srv.closeAllConnections?.(); },
  };
}
