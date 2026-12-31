import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { desk_, give } from "./desk.mjs";
import { GOOD } from "./fake.mjs";

// Handover 72: a change reaches the right page (A), one style for every page (B)
const MIN = 60000, HOUR = 60 * MIN, asOrder = async () => '{"kind":"order"}', asOther = async () => '{"kind":"other"}', asChange = async () => '{"kind":"change","page":0}', page = (t) => GOOD.replace("<title>Spending", `<title>${t}`), IMP = () => import("../facts.mjs"), CSS = () => fs.readFileSync(new URL("../style/style.css", import.meta.url), "utf8");
const run = (name, fn, o) => test(name, async () => { const x = await desk_(o); try { await fn(x); } finally { x.end(); } });
// a page that he has: made by hand, as if the Builder gave it
async function have(x, sentence, title, { yes = false } = {}) { await x.say(sentence); const p = x.desk.all().at(-1), id = `p${String(p.id).padStart(4, "0")}-01`; await x.desk.round(); give(x, id, { state: "done", version: 1, summary: "It shows it." }, page(title)); await x.desk.round(); await x.desk.round(); assert.equal(x.desk.all().at(-1).state, "draft", JSON.stringify(x.posts)); if (yes) await x.say("yes", p.root); return p.root; }
const kinds = (x) => x.orders().map((o) => o.kind + ":" + o.id.slice(0, 5));

run("72-A1 a change in the channel without a name goes to the newest page of the last day, also when the model calls it an order; the answer names it", async (x) => {
  await have(x, "build me a dashboard of my spending by month", "Spending by month"); x.t += 5 * HOUR; assert.equal((await x.say("make the graph bigger")).answer, "I'm on it: Spending by month."); await x.desk.round(); assert.deepEqual(kinds(x), ["new:p0001", "change:p0001"]); assert.equal(x.orders()[1].text, "make the graph bigger");
}, { word: asOrder });
run("72-A1b the same when the model says change, and a complaint that it takes for a remark", async (x) => { await have(x, "build me a page about my sleep", "Sleep"); x.desk.close(); x.o.word = asOther; x.open(); assert.equal((await x.say("the page is too long")).answer, "I'm on it: Sleep."); assert.equal(await x.say("thanks"), null); }, { word: asOrder });
run("72-A2 two pages: the newest within 30 minutes, else he is asked, and his answer goes on with it; nothing starts before", async (x) => {
  await have(x, "build me a page about my spending", "Spending by month"); x.t += 2 * HOUR; await have(x, "build me a page about my books", "My books"); x.t += 20 * MIN; assert.equal((await x.say("add last year")).answer, "I'm on it: My books."); await x.desk.round(); give(x, "p0002-02", { state: "done", version: 2 }, page("My books")); await x.desk.round(); await x.desk.round();
  x.t += 40 * MIN; const n = x.orders().length; assert.equal((await x.say("make the graph bigger")).answer, "Which page?\n1. My books\n2. Spending by month"); await x.desk.round(); assert.equal(x.orders().length, n); assert.equal((await x.say("the spending one")).answer, "I'm on it: Spending by month."); await x.desk.round(); assert.deepEqual([x.orders()[1].id, x.orders()[1].text], ["p0001-02", "make the graph bigger"]);
}, { word: async (s, t) => (/^build/.test(t) ? '{"kind":"order"}' : '{"kind":"change","page":2}') });
run("72-A2b a name in the message wins, also over the newest; a number answers the question; never mind ends it", async (x) => {
  await have(x, "build me a page about my spending", "Spending by month"); await have(x, "build me a page about my books", "My books"); x.t += MIN; assert.equal((await x.say("make the graph of the spending page bigger")).answer, "I'm on it: Spending by month."); x.t += 2 * HOUR; await x.say("sort it by date"); assert.equal((await x.say("2")).answer, "I'm on it: My books."); x.t += 2 * HOUR; await x.say("make it shorter"); assert.match((await x.say("never mind")).answer, /change nothing/); 
}, { word: async (s, t) => (/^build/.test(t) ? '{"kind":"order"}' : '{"kind":"change","page":1}') });
run("72-A3 no page, or only an old one: no new page starts from 'the graph'; a real order always does", async (x) => {
  assert.match((await x.say("make the graph bigger")).answer, /no pages yet/); await x.desk.round(); assert.equal(x.orders().length, 0); await have(x, "build me a page about my books", "My books", { yes: true }); x.t += 30 * HOUR; assert.equal((await x.say("make the graph bigger")).answer, "Which page?\n1. My books");
  for (const t of ["build me a page of my spending", "another page, about my sleep", "a page about my plants"]) assert.match((await x.say(t)).answer, /^I'm on it\./, t); assert.equal(x.desk.all().length, 4);
}, { word: asOrder });
run("72-A4 'no' alone stops an open question that has no yes or no; else it is the answer", async (x) => {
  const ask = async (q) => { await x.say("build me a page"); await x.desk.round(); const p = x.desk.all().at(-1); give(x, `p${String(p.id).padStart(4, "0")}-01`, { state: "questions", questions: q }); await x.desk.round(); await x.desk.round(); return p.root; };
  assert.equal((await x.say("no", await ask(["Which graph?"]))).answer, "Stopped."); assert.equal((await x.say("No.", await ask(["Do returns count?", "Which months?"]))).answer, "Stopped."); assert.equal((await x.say("no", await ask(["Should it be bars or lines?"]))).answer, "Stopped."); assert.equal((await x.say("no", await ask(["Do returns count?"]))).answer, "I'm on it."); assert.equal((await x.say("no, only this year", await ask(["Which months?"]))).answer, "I'm on it.");
}, { word: asOrder });
run("72-A5 the number of a new page is above every number in orders and in results: an old result never answers", async (x) => {
  give(x, "p0011-01", { state: "done", version: 1, summary: "old" }, GOOD); fs.writeFileSync(path.join(x.w.results, "p0013-01.note.json"), "{}"); await x.say("build me a page"); await x.desk.round(); await x.desk.round(); assert.equal(x.orders()[0].id, "p0014-01"); assert.equal(x.posts.length, 0);
}, { word: asOrder });
run("72-B1 the rules, the style and the example travel with each order; the page has the style unchanged", async (x) => {
  await have(x, "build me a page", "Spending"); const kit = path.join(x.w.orders, "p0001-01/kit"); assert.deepEqual(fs.readdirSync(kit).sort(), ["change.md", "cio.md", "example.html", "house-rules.md", "style.css"]); const html = x.desk.pages.html("spending-draft"); assert.ok(html.includes(CSS().trim())); assert.doesNotMatch(html, /\/\*STYLE\*\//);
}, { word: asOrder });
run("72-B2 a page without the style goes back once, by kind; the Builder's own test finds it too", async (x) => {
  await x.say("build me a page"); await x.desk.round(); give(x, "p0001-01", { state: "done", version: 1 }, GOOD.replace("/*STYLE*/", "body{color:var(--ink)}")); await x.desk.round(); await x.desk.round(); assert.deepEqual([x.orders()[1].kind, x.orders()[1].problems], ["fix", ["the house style is not in the page unchanged"]]); assert.equal(x.posts.length, 0);
  await x.say("NOSTYLE page"); await x.desk.round(); await x.build(); const seen = fs.readFileSync(path.join(x.w.base, "projects/p0002/config/seen.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l)); assert.equal(seen.length, 2); assert.match(seen[1].prompt, /house style is not in the page/); assert.deepEqual(seen[0].top, ["config-off", "data", "example.html", "house-rules.md", "result", "style.css"].filter((f) => f !== "config-off"));
}, { word: asOrder });
test("72-B3 own lines: 15 at most, no new colors and letters, no cut words; all of it is his when he asked for another look", async () => {
  const { styleProblems, fillStyle } = await IMP(), css = CSS(), p = (extra, body = "") => fillStyle(`<html><head><style>/*STYLE*/</style><style>${extra}</style></head><body>${body}</body></html>`, css), bad = (...a) => styleProblems(p(...a), css);
  assert.deepEqual(bad(".x{display:grid;gap:4px;background:var(--light)}", '<i style="width:4%;background:var(--main)"></i>'), []); assert.match(bad(".x{color:#ff0000}").join(), /colors/); assert.match(bad("", '<p style="color:red">').join(), /colors/); assert.match(bad("", '<rect fill="#123456"/>').join(), /colors/); assert.match(bad(".x{font-family:serif}").join(), /letters/); assert.match(bad(".x{text-overflow:ellipsis}").join(), /cuts words/); assert.match(bad(Array(16).fill(".x{gap:1px}").join("\n")).join(), /15 lines/); assert.match(bad(Array(16).fill(".x{gap:1px}").join("")).join(), /15 lines/); assert.deepEqual(styleProblems(p(".x{color:#ff0000}"), css, true), []);
  assert.match(styleProblems(p("").replace("--main:#24775a", "--main:#24775b"), css).join(), /unchanged/); assert.match(styleProblems("<p>x</p>", css, true).join(), /unchanged/);
  const ex = fs.readFileSync(new URL("../style/example.html", import.meta.url), "utf8"); assert.deepEqual(styleProblems(fillStyle(ex, css), css), []); const { pageProblems } = await IMP(); assert.deepEqual(pageProblems(fillStyle(ex, css)), []);
});
run("72-B4 he asks for another look: the order says so and the page may have it; 'use the house style' ends that", async (x) => {
  const root = await have(x, "build me a page", "Spending"); await x.say("make the bars blue", root); await x.desk.round(); assert.equal(x.orders()[1].free, true); give(x, "p0001-02", { state: "done", version: 2 }, GOOD.replace("</head>", "<style>.bar i{background:#0000ff}</style></head>")); await x.desk.round(); await x.desk.round(); assert.match(x.desk.pages.html("spending-draft"), /#0000ff/); await x.say("use the house style", root); await x.desk.round(); assert.equal(x.orders()[2].free, undefined);
}, { word: asChange });
run("72-B5 a page with the old look stays as it is and is made again; he is told in one line that he can change it", async (x) => {
  await x.say("build me a page"); await x.desk.round(); const OLD = GOOD.replace("<style>/*STYLE*/</style>", "<style>body{color:#123456}</style>"); x.db((d) => d.exec("insert into version (project, v, shown) values (1, 1, 1)")); give(x, "p0001-01", { state: "done", version: 1 }, OLD); await x.desk.round(); await x.desk.round(); await x.desk.round(); assert.match(x.desk.pages.html("spending-draft"), /#123456/);
  const r = await x.say("yes", x.root()); assert.match(r.answer, /old look\. Say "use the house style" in its thread/); assert.match((await x.say("which pages do I have?")).answer, /Some pages still have the old look/); await x.buy("lamp", 700); x.t += MIN; await new Promise((q) => setTimeout(q, 2100)); await x.desk.round(); assert.match(x.desk.pages.html("spending"), /2200\.00/); assert.match((await x.say("use the house style")).answer, /^I'm on it: Spending/); await x.desk.round(); assert.equal(x.orders()[1].kind, "change");
}, { word: async (s, t) => (/^build/.test(t) ? '{"kind":"order"}' : '{"kind":"other"}') });
test("72-B6 a new page has the normal bars, so 'make it bigger' can be seen", () => { const r = (f) => fs.readFileSync(new URL("../roles/" + f, import.meta.url), "utf8"); assert.match(r("house-rules.md"), /A new page does not use it/); assert.match(r("change.md"), /`large` already/); });
