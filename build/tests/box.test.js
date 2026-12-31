import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { runProgram, tryProgram, kindOfError } from "../box.mjs";
import { pageProblems, compare, notOnPage, titleOfPage } from "../facts.mjs";

const TMP = (process.env.LIFEOS_BUILD_TMP = fs.mkdtempSync(path.join(os.tmpdir(), "box-test-"))); test.after(() => fs.rmSync(TMP, { recursive: true, force: true }));
const HEAD = "import argparse,json,os,sys\na=argparse.ArgumentParser();a.add_argument('--data');a.add_argument('--out');a=a.parse_args()\n", FILES = { "today.txt": "2028-05-17\n", "purchases.csv": "date,kind,item,area,budget,amount,currency,corrected\n2028-05-02,purchase,tea,home,,300,DOP,no\n2028-05-03,return,tea,home,,-100,DOP,no\n" };
const PAGE = "<!doctype html><html><head><title>Spending &amp; more</title></head><body>" + "x ".repeat(120) + "200.00</body></html>", OK = `open(a.out+'/index.html','w').write(${JSON.stringify(PAGE)})\njson.dump([{"measure":"spent","period":"all","group":"dop","value":200}],open(a.out+'/facts.json','w'))\n`;
test("71-B1 a good program: its page and its facts come back, checked", async () => { const r = await tryProgram(HEAD + OK, FILES); assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(r.checked, 1); assert.equal(titleOfPage(r.html), "Spending & more"); });
test("71-B2 it has no network, also not to this machine", async () => {
  const srv = http.createServer((q, s) => { srv.hit = true; s.end("x"); }); await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const r = await runProgram(HEAD + `import urllib.request,socket\nok=[]\nfor u in ('http://127.0.0.1:${srv.address().port}/','http://1.1.1.1/'):\n  try: urllib.request.urlopen(u,timeout=3); ok.append(u)\n  except Exception: pass\nprint(ok)\nassert not ok\n` + OK, FILES); srv.close(); assert.equal(r.ok, true, JSON.stringify(r)); assert.ok(!srv.hit);
});
test("71-B3 it sees no other folder, no names of users, no variables, and can change neither the data nor itself", async () => {
  const secret = fs.mkdtempSync(path.join(os.homedir(), ".box-test-")); fs.writeFileSync(path.join(secret, "s.txt"), "secret"); process.env.BOX_TEST_SECRET = "secret";
  const r = await runProgram(HEAD + `for p in (${JSON.stringify(secret + "/s.txt")},${JSON.stringify(os.homedir())},'/home','/root','/srv','/var/log','/etc/shadow','/etc/hostname','/run/user','/work/../home'):\n  assert not os.path.exists(p), p\nassert 'secret' not in str(os.environ)\nassert ${JSON.stringify(os.userInfo().username)} not in open('/etc/passwd').read()\nfor p in ('/work/data/today.txt','/work/make.py','/work/x','/x','/usr/x'):\n  try: open(p,'a').write('x'); sys.exit(7)\n  except OSError: pass\n` + OK, FILES); fs.rmSync(secret, { recursive: true }); assert.equal(r.ok, true, JSON.stringify(r));
});
test("71-B4 a program that never ends, eats memory, starts many others or fills the disk is stopped, and nothing stays", async () => {
  const t = Date.now(), [a, b, c, d] = await Promise.all([runProgram(HEAD + "while True: pass\n", FILES, { time: 3000 }), runProgram(HEAD + "x=[]\nwhile True: x.append(bytearray(10**8))\n", FILES, { time: 20000 }), runProgram(HEAD + "import subprocess\nl=[subprocess.Popen(['sleep','987654']) for i in range(500)]\n", FILES, { time: 20000 }), runProgram(HEAD + "for i in range(9): open(a.out+f'/f{i}','wb').write(b'x'*15_000_000)\n", FILES, { time: 20000 })]);
  assert.match(a.problem, /did not end/); assert.ok(Date.now() - t < 25000); for (const r of [b, c, d]) assert.equal(r.ok, false); assert.match(b.problem, /memory|MemoryError/); assert.match(d.problem, /ended with/);
  await new Promise((r) => setTimeout(r, 300)); const left = fs.readdirSync("/proc").filter((p) => /^\d+$/.test(p)).filter((p) => { try { return fs.readFileSync(`/proc/${p}/cmdline`, "utf8").includes("987654"); } catch { return false; } }); assert.deepEqual(left, []); assert.deepEqual(fs.readdirSync(TMP), []);
});
test("71-B5 an error is told by its kind only: no word of the data", async () => {
  const r = await runProgram(HEAD + "raise ValueError('tea 300 '+open(a.data+'/purchases.csv').read())\n", FILES); assert.equal(r.problem, "it ended with ValueError"); assert.equal(kindOfError("Traceback\nKeyError: 'Nadia 300'"), "KeyError"); assert.equal(kindOfError("mymod.NadiaError: 300"), "error");
  assert.match((await runProgram(HEAD + "os.symlink('/etc/passwd',a.out+'/index.html')\nopen(a.out+'/facts.json','w').write('[]')\n", FILES)).problem, /no index/);
});
test("71-B6 wrong numbers are found, by name; numbers without a name are counted apart", async () => {
  const c = compare([{ measure: "spent", period: "2028-05", group: "DOP", value: 300 }, { measure: "spent", period: "all", group: "dop", value: 200.004 }, { measure: "mood", period: "all", group: "all", value: 3 }, { measure: "constructor", period: "all", group: "all", value: 3 }], FILES); assert.equal(c.checked, 2); assert.equal(c.own, 2); assert.equal(c.wrong.length, 1); assert.equal(c.wrong[0].right, 200);
  assert.deepEqual(compare({}, FILES).problems, ["facts.json is not a list"]); assert.equal(compare([{ measure: "spent", value: "200" }], FILES).problems.length, 1); assert.equal(notOnPage([{ value: 1234.56 }, { value: 9 }], "<p>1,235 pesos</p>").length, 1);
});
test("71-B7 a page that would load, run or send something is refused", () => {
  const p = (x) => pageProblems(PAGE.replace("200.00", x)).length; for (const x of ["<script>1</script>", "<img src=//x.y/a>", '<img src="https://x.y/a">', "<a href='http://x.y'>a</a>", "<p onclick = 'x'>", "<style>@import 'x'</style>", "<div style='background:url(http://x)'>", "<iframe></iframe>", "<form action=x></form>", '<meta http-equiv="refresh" content="0;url=http://x">', "<link rel=stylesheet href=x>", "<base href=x>", "<svg><image href='http://x/y'/></svg>", "<a href='&#106;avascript:x'>a</a>"]) assert.ok(p(x) > 0, x);
  for (const x of ["<a href='#top'>top</a>", '<img src="data:image/png;base64,AA">', "<svg><path d='M0 0' fill='url(#g)'/></svg>", "<td data-label='May'>5</td>", "<p>source = the records</p>"]) assert.equal(p(x), 0, x + pageProblems(PAGE.replace("200.00", x)));
});
