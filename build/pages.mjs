// The page server (handover 71, part D). Part of Records. It listens only on 127.0.0.1, only reads, and gives only what the list names: no folder, no path, no file name from outside.
// Every address begins with a long secret word, so that another user of this machine (also the Builder) cannot open a page.
import fs from "node:fs";
import http from "node:http";
import { timingSafeEqual } from "node:crypto";
import { CSP } from "./facts.mjs";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const HEAD = { "content-type": "text/html; charset=utf-8", "content-security-policy": CSP, "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "cache-control": "no-store", "x-frame-options": "DENY", "cross-origin-resource-policy": "same-origin" };
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };
const CSS = fs.readFileSync(new URL("./style/style.css", import.meta.url), "utf8").trim();
// the newest page first; the house style and a few lines for the links
export function startPage(list, drafts = []) {
  const lines = (l) => `<ul class="list">${l.map((p) => `<li><a href="${esc(p.slug)}">${esc(p.title)}</a><span class="soft">made from your records at ${esc(p.made)}${p.doing ? ". " + esc(p.doing) : ""}</span></li>`).join("")}</ul>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>My pages</title><style>${CSS}</style><style>a{display:block;padding:10px 0;color:var(--main);font-size:1.15rem;font-weight:650;text-decoration:none;overflow-wrap:break-word}</style></head><body><main><h1>My pages</h1><section class="card">${list.length ? lines(list) : `<p>${drafts.length ? "No page is kept yet." : "No pages yet. Ask the CIO for one."}</p>`}</section>${drafts.length ? `<section class="card"><h2>Drafts, not kept yet</h2>${lines(drafts)}</section>` : ""}</main></body></html>`;
}
// when a kept page was made: written by code at the top of the page, never by the CIO
export function madeLine(html, when) { const line = `<p class="soft">Made from your records at ${esc(when)}</p>`, at = /<main\b[^>]*>/i.exec(html) ?? /<body\b[^>]*>/i.exec(html); return at ? html.slice(0, at.index + at[0].length) + line + html.slice(at.index + at[0].length) : html; }
// pages: { kept: () => [{ slug, title, made }], html: (slug) => text or null }. secret: the first word of every address
// host: the one more host of his setting, exactly as a browser sends it (with its port when it is not the normal one)
export function servePages({ port, secret, pages, host = null, log = () => {} }) {
  const srv = http.createServer((req, res) => {
    const end = (code, text = "Not found", h = {}) => { res.writeHead(code, { ...HEAD, ...(code === 200 ? {} : { "content-type": "text/plain; charset=utf-8" }), ...h }); res.end(req.method === "HEAD" ? undefined : text); };
    try {
      if (!["GET", "HEAD"].includes(req.method)) return end(405, "Only reading", { allow: "GET, HEAD" });
      if (!/^(?:localhost|127\.0\.0\.1)(?::\d+)?$/i.test(req.headers.host ?? "") && !(host && String(req.headers.host ?? "").toLowerCase() === host)) return end(403, "Not here");   // another name that leads to this machine
      const m = /^\/([A-Za-z0-9_-]{20,64})(?:\/([a-z0-9-]{0,80}))?$/.exec(req.url); if (!m || !same(m[1], secret)) return end(404);
      if (m[2] === undefined) return end(301, "", { location: `/${secret}/` }); const html = m[2] ? pages.html(m[2]) : startPage(pages.kept(), pages.drafts?.() ?? []); return html === null || html === undefined ? end(404) : end(200, html);
    } catch { log("a page could not be served"); return end(500, "Not now"); }
  });
  srv.requestTimeout = 10000; srv.maxConnections = 50;
  srv.on("error", (e) => log(`the page server cannot listen (${e?.code ?? "error"}); the rest goes on`)); srv.listen(port, "127.0.0.1"); return srv;
}
