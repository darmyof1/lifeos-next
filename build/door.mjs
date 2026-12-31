// The one door of the box: a CONNECT proxy on a socket file that lets through only api.anthropic.com. What was asked is counted (names of hosts only).
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
export function openDoor(file, allowed = new Set(["api.anthropic.com:443"]), connect = (h, p) => net.connect(p, h)) {
  const log = {}, count = (k) => { log[k] = (log[k] ?? 0) + 1; }, socks = new Set(); fs.rmSync(file, { force: true });
  const srv = net.createServer({ allowHalfOpen: true }, (c) => {
    socks.add(c); c.on("close", () => socks.delete(c)); c.on("error", () => c.destroy()); let head = Buffer.alloc(0);
    const first = (d) => {
      head = Buffer.concat([head, d]); const end = head.indexOf("\r\n\r\n"); if (end < 0) { if (head.length > 16384) c.destroy(); return; } c.off("data", first); c.pause();
      const [method, target = "?"] = head.subarray(0, end).toString("latin1").split("\r\n")[0].split(" "), ok = method === "CONNECT" && allowed.has(target); count(`${ok ? "allowed" : "refused"} ${target.slice(0, 100)}`);
      if (!ok) return c.end("HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\n\r\n"); const [h, p] = target.split(":"), u = connect(h, Number(p)); socks.add(u);
      u.on("close", () => { socks.delete(u); c.destroy(); }); u.on("error", () => { count("connection error"); c.destroy(); }); c.on("close", () => u.destroy());
      u.on("connect", () => { c.write("HTTP/1.1 200 OK\r\n\r\n"); const rest = head.subarray(end + 4); if (rest.length) u.write(rest); c.pipe(u); u.pipe(c); c.resume(); });
    };
    c.on("data", first);
  });
  // the path of a socket file may be at most 107 characters: listen through a short name
  const d = fs.openSync(path.dirname(file), "r"); srv.listen(`/proc/self/fd/${d}/${path.basename(file)}`);
  return new Promise((ok, no) => { srv.once("error", no); srv.once("listening", () => { fs.closeSync(d); ok({ log, close: () => { srv.close(); for (const s of socks) s.destroy(); fs.rmSync(file, { force: true }); } }); }); });
}
