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
  const lines = (l) => `<ul class="list">${l.map((p) => `<li><a href="${esc(p.slug)}">${esc(p.title)}</a><span class="soft">${p.word ? `version ${esc(p.word)}, ` : ""}made from your records at ${esc(p.made)}${p.doing ? ". " + esc(p.doing) : ""}</span></li>`).join("")}</ul>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>My pages</title><style>${CSS}</style><style>a{display:block;padding:10px 0;color:var(--main);font-size:1.15rem;font-weight:650;text-decoration:none;overflow-wrap:break-word}</style></head><body><main><h1>My pages</h1><section class="card">${list.length ? lines(list) : `<p>${drafts.length ? "No page is kept yet." : "No pages yet. Ask the CIO for one."}</p>`}</section>${drafts.length ? `<section class="card"><h2>Drafts, not kept yet</h2>${lines(drafts)}</section>` : ""}</main></body></html>`;
}
// Our part at the top of every page (handover 74): the closed menu, the version, when it was made. Code puts it there when it serves the page, so it is always up to date, also on
// old pages; the program of the CIO knows nothing of it. Its links are short ones, so they keep the address he came by.
// x: { pages, drafts, versions: [{ slug, word, at, asked, here }], here: slug, word, made, draft, old, note }
const MENU = `<style>.lm{max-width:1040px;margin:0 auto 14px;font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;text-align:left}.lm>details{background:var(--card,#fff);border:1px solid var(--line,#dde2de);border-radius:12px;padding:0 14px}.lm summary{padding:12px 0;color:var(--main,#24775a);font-weight:600;cursor:pointer}.lm h3{font-size:1rem;margin:14px 0 4px}.lm a,.lm b{display:block;padding:11px 0;border-top:1px solid var(--line,#dde2de);color:var(--main,#24775a);font-weight:600;text-decoration:none;overflow-wrap:break-word}.lm b{color:var(--ink,#1d2521)}.lm small{display:block;color:var(--soft,#56615b);font-size:.875rem;font-weight:400}.lm p{margin:10px 2px 0;color:var(--soft,#56615b);font-size:.875rem}.lm p.old{background:var(--light,#e3efe9);color:var(--ink,#1d2521);border-radius:8px;padding:12px 14px;font-size:1rem}</style>`;
const entry = (slug, title, small, here) => (here ? `<b aria-current="page">${esc(title)}<small>You are here${small ? ". " + esc(small) : ""}</small></b>` : `<a href="${esc(slug)}">${esc(title)}${small ? `<small>${esc(small)}</small>` : ""}</a>`);
export function dress(html, x) {
  const v = [...x.versions].reverse().map((y) => entry(y.slug, y.word, [y.at, y.asked && `"${y.asked}"`].filter(Boolean).join(": "), y.here)), list = [...x.pages.map((p) => entry(p.slug, p.title, "", p.slug === x.here)), ...x.drafts.map((p) => entry(p.slug, p.title, "a draft", p.slug === x.here)), entry("./", "All pages", "")];
  const menu = `<details><summary>My pages</summary>${list.join("")}${v.length ? `<h3>Versions of this page</h3>${v.slice(0, 8).join("")}${v.length > 8 ? `<details><summary>Older versions</summary>${v.slice(8).join("")}</details>` : ""}` : ""}</details>`;
  const line = [x.word ? `Version ${x.word}${x.draft ? ", a draft" : ""}` : x.draft ? "A draft" : "", x.made ? `Made from your records at ${x.made}` : ""].filter(Boolean).join(". "), at = /<main\b[^>]*>/i.exec(html), to = at ?? /<body\b[^>]*>/i.exec(html); if (!to) return html;
  const top = `${MENU}<nav class="lm"${at ? "" : ' style="padding:12px 16px 0"'}>${menu}${x.old ? `<p class="old">You look at an old version. To use it again, write in Slack: go back to ${esc(x.word)}.</p>` : ""}${x.note ? `<p class="old">${esc(x.note)}</p>` : ""}${line ? `<p>${esc(line)}</p>` : ""}</nav>`, i = to.index + to[0].length; return html.slice(0, i) + top + html.slice(i);
}
export const notePage = (title, text) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>${CSS}</style></head><body><main><h1>${esc(title)}</h1><section class="card"><p>${esc(text)}</p></section></main></body></html>`;
// pages: { kept: () => [{ slug, title, made }], html: (slug) => text or null, or a promise of it }. secret: the first word of every address
// host: the one more host of his setting, exactly as a browser sends it (with its port when it is not the normal one)
export function servePages({ port, secret, pages, host = null, log = () => {} }) {
  const srv = http.createServer(async (req, res) => {
    const end = (code, text = "Not found", h = {}) => { res.writeHead(code, { ...HEAD, ...(code === 200 ? {} : { "content-type": "text/plain; charset=utf-8" }), ...h }); res.end(req.method === "HEAD" ? undefined : text); };
    try {
      if (!["GET", "HEAD"].includes(req.method)) return end(405, "Only reading", { allow: "GET, HEAD" });
      if (!/^(?:localhost|127\.0\.0\.1)(?::\d+)?$/i.test(req.headers.host ?? "") && !(host && String(req.headers.host ?? "").toLowerCase() === host)) return end(403, "Not here");   // another name that leads to this machine
      const m = /^\/([A-Za-z0-9_-]{20,64})(?:\/([a-z0-9-]{0,80}))?$/.exec(req.url); if (!m || !same(m[1], secret)) return end(404);
      if (m[2] === undefined) return end(301, "", { location: `/${secret}/` }); const html = m[2] ? await pages.html(m[2]) : startPage(pages.kept(), pages.drafts?.() ?? []); return html === null || html === undefined ? end(404) : end(200, html);
    } catch { log("a page could not be served"); return end(500, "Not now"); }
  });
  srv.requestTimeout = 10000; srv.maxConnections = 50;
  srv.on("error", (e) => log(`the page server cannot listen (${e?.code ?? "error"}); the rest goes on`)); srv.listen(port, "127.0.0.1"); return srv;
}
