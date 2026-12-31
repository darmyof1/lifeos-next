// The page server (handover 71, part D). Part of Records. It listens only on 127.0.0.1, only reads, and gives only what the list names: no folder, no path, no file name from outside.
// Every address begins with a long secret word, so that another user of this machine (also the Builder) cannot open a page.
import http from "node:http";
import { timingSafeEqual } from "node:crypto";
import { CSP } from "./facts.mjs";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const HEAD = { "content-type": "text/html; charset=utf-8", "content-security-policy": CSP, "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "cache-control": "no-store", "x-frame-options": "DENY", "cross-origin-resource-policy": "same-origin" };
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };
export function startPage(list) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>My pages</title><style>body{font:17px/1.5 system-ui,sans-serif;max-width:640px;margin:2rem auto;padding:0 1rem;color:#1b1f24;background:#fff}a{color:#0b57d0;text-decoration:none;font-weight:600}li{list-style:none;padding:.9rem 0;border-top:1px solid #ddd}ul{padding:0}small{color:#5a6370;display:block}@media(prefers-color-scheme:dark){body{background:#14171a;color:#e8eaed}a{color:#8ab4f8}li{border-color:#333}small{color:#a3acb8}}</style></head><body><h1>My pages</h1>${list.length ? `<ul>${list.map((p) => `<li><a href="${esc(p.slug)}">${esc(p.title)}</a><small>made from your records at ${esc(p.made)}</small></li>`).join("")}</ul>` : "<p>No pages yet. Ask the CIO for one.</p>"}</body></html>`;
}
// pages: { kept: () => [{ slug, title, made }], html: (slug) => text or null }. secret: the first word of every address
export function servePages({ port, secret, pages, log = () => {} }) {
  const srv = http.createServer((req, res) => {
    const end = (code, text = "Not found", h = {}) => { res.writeHead(code, { ...HEAD, ...(code === 200 ? {} : { "content-type": "text/plain; charset=utf-8" }), ...h }); res.end(req.method === "HEAD" ? undefined : text); };
    try {
      if (!["GET", "HEAD"].includes(req.method)) return end(405, "Only reading", { allow: "GET, HEAD" });
      if (!/^(?:localhost|127\.0\.0\.1)(?::\d+)?$/i.test(req.headers.host ?? "")) return end(403, "Not here");   // another name that leads to this machine
      const m = /^\/([A-Za-z0-9_-]{20,64})(?:\/([a-z0-9-]{0,80}))?$/.exec(req.url); if (!m || !same(m[1], secret)) return end(404);
      if (m[2] === undefined) return end(301, "", { location: `/${secret}/` }); const html = m[2] ? pages.html(m[2]) : startPage(pages.kept()); return html === null || html === undefined ? end(404) : end(200, html);
    } catch { log("a page could not be served"); return end(500, "Not now"); }
  });
  srv.requestTimeout = 10000; srv.maxConnections = 50;
  srv.on("error", (e) => log(`the page server cannot listen (${e?.code ?? "error"}); the rest goes on`)); srv.listen(port, "127.0.0.1"); return srv;
}
