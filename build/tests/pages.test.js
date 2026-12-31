import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import { servePages } from "../pages.mjs";
const SECRET = "abcdefghijklmnopqrstuvwx", pages = { kept: () => [{ slug: "spending", title: "Spending <b>", made: "14:05" }], html: (s) => (s === "spending" ? "<!doctype html><p>1,200</p>" : null) };
const get = (port, p, { method = "GET", host = "localhost", address = "127.0.0.1" } = {}) => new Promise((ok, no) => { const r = http.request({ host: address, port, path: p, method, headers: { host } }, (s) => { let b = ""; s.on("data", (d) => (b += d)); s.on("end", () => ok({ code: s.statusCode, body: b, h: s.headers })); }); r.on("error", no); r.end(); });
test("71-D1 the server: only finished pages, only reading, only with the secret word, only on 127.0.0.1", async () => {
  const srv = servePages({ port: 0, secret: SECRET, pages }); await new Promise((r) => srv.once("listening", r)); const port = srv.address().port; assert.equal(srv.address().address, "127.0.0.1");
  const start = await get(port, `/${SECRET}/`); assert.equal(start.code, 200); assert.match(start.body, /made from your records at 14:05/); assert.match(start.body, /Spending &lt;b&gt;/); assert.match(start.h["content-security-policy"], /default-src 'none'/); assert.doesNotMatch(start.h["content-security-policy"], /script-src|https?:/);
  const p = await get(port, `/${SECRET}/spending`); assert.equal(p.code, 200); assert.match(p.body, /1,200/); assert.equal(p.h["cache-control"], "no-store");
  for (const x of ["/", "/spending", "/wrongwrongwrongwrongwrong/", `/${SECRET}/other`, `/${SECRET}/../../etc/passwd`, `/${SECRET}/..%2f..%2fetc%2fpasswd`, `/${SECRET}/spending/`, `/${SECRET}/spending?x=1`, `/${SECRET}//`, `/${SECRET}x/`]) { const r = await get(port, x); assert.equal(r.code, 404, x); assert.doesNotMatch(r.body, /1,200|Spending/); }
  for (const m of ["POST", "PUT", "DELETE"]) assert.equal((await get(port, `/${SECRET}/spending`, { method: m })).code, 405); assert.equal((await get(port, `/${SECRET}/spending`, { host: "evil.example" })).code, 403);
  const other = Object.values(os.networkInterfaces()).flat().find((i) => i.family === "IPv4" && !i.internal)?.address; if (other) await assert.rejects(new Promise((ok, no) => { const c = net.connect(port, other, ok); c.on("error", no); }));
  srv.close(); srv.closeAllConnections();
});
