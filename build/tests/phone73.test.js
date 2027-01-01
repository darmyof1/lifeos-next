import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { parseAddress, readAddress } from "../address.mjs";
import { servePages, startPage, dress } from "../pages.mjs";
import { styleProblems } from "../facts.mjs";
import { createHash } from "node:crypto";
import { exportSet } from "../data.mjs";
import { withBus } from "../open.mjs";
import { desk_, give } from "./desk.mjs";
import { GOOD } from "./fake.mjs";

// Handover 73: his pages on the phone. Invented addresses only.
const DIR = path.dirname(fileURLToPath(import.meta.url)), S = "abcdefghijklmnopqrstuvwx", CSS = fs.readFileSync(path.join(DIR, "../style/style.css"), "utf8"), HOUR = 3600000;
const code = (port, host, p = `/${S}/`) => new Promise((ok, no) => http.request({ host: "127.0.0.1", port, path: p, headers: { host } }, (s) => { s.resume(); ok(s.statusCode); }).on("error", no).end());
const withServer = async (host, fn) => { const srv = servePages({ port: 0, secret: S, host, pages: { kept: () => [], html: () => null } }); await new Promise((r) => srv.once("listening", r)); try { await fn(srv.address().port); } finally { srv.close(); srv.closeAllConnections(); } };
const tmp = (t, mode = 0o600) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), "addr-")), f = path.join(d, "build.env"); if (t !== null) fs.writeFileSync(f, t, { mode }); return f; };

test("73-A1 the setting: a plain address is taken, everything else is ignored with one line that does not hold it", () => {
  assert.deepEqual(parseAddress("http://pages:8471"), { base: "http://pages:8471", host: "pages:8471" }); assert.deepEqual(parseAddress("HTTP://Pages:8471/"), { base: "http://pages:8471", host: "pages:8471" }); assert.deepEqual(parseAddress("https://pages.example.net:443"), { base: "https://pages.example.net", host: "pages.example.net" }); assert.equal(parseAddress("http://pages:80").host, "pages"); assert.equal(parseAddress("https://pages:9443").host, "pages:9443");
  for (const x of ["pages:8471", "ftp://pages", "http://pages/x", "http://me@pages", "http://me:pw@pages", "http://pa ges", " http://pages", "http://pages?x", "http://pages#x", "http://pages:0", "http://pages:99999", "http://", "http://-a", "http://a..b", "http://pages\\x", "http://pages/../", "javascript:1"]) { assert.equal(parseAddress(x), null, x); const l = []; assert.equal(readAddress({ file: tmp(`LIFEOS_BUILD_ADDRESS=${x}\n`), log: (t) => l.push(t) }), null, x); assert.equal(l.length, 1, x); assert.ok(!l[0].includes(x), x); }
  const l = [], log = (t) => l.push(t); assert.equal(readAddress({ file: tmp(null), log }), null); assert.equal(readAddress({ file: tmp("OTHER=1\n"), log }), null); assert.equal(l.length, 0); assert.equal(readAddress({ file: tmp('LIFEOS_BUILD_ADDRESS="http://pages:8471"\n'), log }).host, "pages:8471"); const open = tmp("LIFEOS_BUILD_ADDRESS=http://pages:8471\n"); fs.chmodSync(open, 0o644); assert.equal(readAddress({ file: open, log }), null); assert.match(l[0], /read by others/);
});
test("73-A2 the server takes exactly this host beside localhost; others, another port and the word of the address stay as they are", async () => {
  await withServer("pages:8471", async (p) => { for (const h of ["pages:8471", "PAGES:8471", "localhost", `localhost:${p}`, "127.0.0.1:8471"]) assert.equal(await code(p, h), 200, h); for (const h of ["pages", "pages:8472", "pages:84711", "xpages:8471", "pages:8471.evil", "pages.evil:8471", "evil", "localhost.evil"]) assert.equal(await code(p, h), 403, h); assert.equal(await code(p, "pages:8471", "/"), 404); assert.equal(await code(p, "pages:8471", "/wrongwrongwrongwrongwrong/"), 404); });
  await withServer(null, async (p) => { assert.equal(await code(p, "pages:8471"), 403); assert.equal(await code(p, "null"), 403); assert.equal(await code(p, "localhost:8471"), 200); });
});
test("73-A3 every link of the CIO uses the setting; without it all is as before", async () => {
  for (const [address, root] of [[parseAddress("https://pages.example.net:9443"), /https:\/\/pages\.example\.net:9443\/[\w-]{32}\//], [null, /http:\/\/localhost:8471\/[\w-]{32}\//]]) { const x = await desk_({ desk: { address } }); try {
    await x.say("build me a page"); await x.desk.round(); give(x, "p0001-01", { state: "done", version: 1, summary: "x" }, GOOD); await x.desk.round(); await x.desk.round(); const all = [x.last(), (await x.say("which pages do I have?")).answer, (await x.say("yes", x.root())).answer, (await x.say("which pages do I have?")).answer, (await x.say("yes", x.root())).answer]; for (const t of all) { const l = t.match(/https?:\/\/\S+/g); assert.ok(l?.length, t); for (const u of l) assert.match(u, root); } assert.match(all[3], /^All your pages: https?:\/\/\S+\/$/m);
  } finally { x.end(); } }
});
test("73-A4 the two commands: set and take back, only the test service restarts, a wrong address changes nothing", () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "addr-")), f = path.join(d, "c/build.env"); fs.writeFileSync(path.join(d, "systemctl"), `#!/bin/bash\necho "$*" >> ${d}/calls\n[[ "$*" == *is-active* ]] && echo active\nexit 0\n`, { mode: 0o755 }); fs.writeFileSync(path.join(d, "sleep"), "#!/bin/bash\n", { mode: 0o755 });
  const run = (...a) => { const r = spawnSync("bash", [path.join(DIR, "../address.sh"), ...a], { encoding: "utf8", env: { ...process.env, PATH: d + ":" + process.env.PATH, LIFEOS_BUILD_ENV: f } }); return { code: r.status, out: r.stdout + r.stderr }; }, calls = () => fs.readFileSync(path.join(d, "calls"), "utf8");
  let r = run("http://pages:8471"); assert.equal(r.code, 0, r.out); assert.match(r.out, /^DONE/); assert.equal(readAddress({ file: f }).base, "http://pages:8471"); assert.equal(fs.statSync(f).mode & 0o777, 0o600); assert.ok(calls().split("\n").filter(Boolean).every((l) => l.endsWith(" lifeos-next.service"))); const before = calls(); r = run("http://pages/x"); assert.equal(r.code, 1); assert.equal(readAddress({ file: f }).base, "http://pages:8471"); assert.equal(run().code, 1); assert.equal(calls(), before); r = run("--remove"); assert.equal(r.code, 0); assert.ok(!fs.existsSync(f)); assert.equal(run("--remove").code, 0);
});
test("73-B1 the start page: the house style, the newest page first, the time; nothing from elsewhere", () => {
  const h = startPage([{ slug: "b", title: "My <books>", made: "14:05" }, { slug: "a", title: "Spending", made: "14:05" }]); assert.deepEqual(styleProblems(h, CSS), []); assert.ok(h.indexOf("My &lt;books&gt;") < h.indexOf("Spending")); assert.match(h, /made from your records at 14:05/); assert.doesNotMatch(h, /<script|https?:/); assert.match(startPage([]), /No pages yet/);
});
test("73-B2 a kept page says when it was made, by code, at the top, and again after the next making; the newest page is the first", async () => {
  const x = await desk_(); try {
    await x.say("build me a page"); await x.desk.round(); give(x, "p0001-01", { state: "done", version: 1, summary: "x" }, GOOD); await x.desk.round(); await x.desk.round(); assert.doesNotMatch(x.desk.pages.html("spending-draft"), /Made from your records/); await x.say("yes", x.root()); const h = x.desk.pages.html("spending"); assert.match(h, /<p>Version [a-z]+\. Made from your records at 14:05 on 30 December<\/p>/); assert.equal(h.match(/Made from your records/g).length, 1);
    x.t = Date.parse("2027-01-01T04:30:00Z"); await new Promise((r) => setTimeout(r, 2100)); await x.desk.round(); assert.match(x.desk.pages.html("spending"), /Made from your records at 00:30 on 1 January</);
    await x.say("build me a second page"); await x.desk.round(); give(x, "p0002-01", { state: "done", version: 1, summary: "x" }, GOOD.replace("<title>Spending", "<title>Books")); await x.desk.round(); await x.desk.round(); await x.say("yes", x.root()); assert.deepEqual(x.desk.pages.kept().map((p) => p.title), ["Books", "Spending"]);
  } finally { x.end(); }
  const N = { pages: [], drafts: [], versions: [], here: "x", made: "1" }; assert.ok(dress('<html><body class="a"><main id="x"><h1>a</h1>', N).startsWith('<html><body class="a"><main id="x"><style>.lm')); assert.equal(dress("nothing", N), "nothing");
});
test("73-C1 a kept page gets a changed house style at once after a restart, without a save", async () => {
  const x = await desk_(); try { await x.say("build me a page"); await x.desk.round(); give(x, "p0001-01", { state: "done", version: 1, summary: "x" }, GOOD); await x.desk.round(); await x.desk.round(); await x.say("yes", x.root()); x.t += 5000; await x.desk.round(); const f = path.join(x.home, "build/p0001/page.html"); fs.writeFileSync(f, "old look"); x.desk.close(); x.open(); x.t += 5000; await x.desk.round(); assert.equal(fs.readFileSync(f, "utf8"), "old look"); const mark = x.db((d) => d.prepare("select v from kv where k = 'mark'").get().v), data = JSON.stringify(withBus(x.home, exportSet).files), sha = (t) => createHash("sha256").update(t).digest("hex"); assert.equal(mark, sha(data + CSS)); x.desk.close(); x.db((d) => d.prepare("update kv set v = ? where k = 'mark'").run(sha(data + CSS + "a style of before"))); x.open(); x.t += 5000; await x.desk.round(); assert.ok(fs.readFileSync(f, "utf8").includes(CSS.trim())); } finally { x.end(); }
});
test("73-C2 the rules that go with every order: short pages, one line for what is empty, no graph of one bar, a total stays when the year changes", () => {
  const r = fs.readFileSync(path.join(DIR, "../roles/house-rules.md"), "utf8"); for (const x of [/at most six cards/, /one line for all of them/, /at least two bars/, /A total never goes away/]) assert.match(r, x);
});
