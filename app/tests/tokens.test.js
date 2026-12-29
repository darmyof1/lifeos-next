import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

// Part 2 point 2: the command that takes the tokens and the member ID. Made-up values; the shapes only.
const CMD = new URL("../tokens.py", import.meta.url).pathname;
const GOOD = ["xoxb-" + "1".repeat(12) + "-abcdefgh", "xapp-1-" + "A".repeat(11) + "-abcdefgh", "U0TESTTEST1"];
// types the answers into a real terminal and returns everything the terminal showed
const DRIVER = `
import os, pty, sys, json
answers = json.loads(sys.argv[1]); pid, fd = pty.fork()
if pid == 0: os.execvp("python3", ["python3", sys.argv[2]])
seen = b""; n = 0
while True:
    try: b = os.read(fd, 1000)
    except OSError: break
    if not b: break
    seen += b
    if seen.count(b": ") > n and n < len(answers): os.write(fd, (answers[n] + "\\n").encode()); n += 1
_, st = os.waitpid(pid, 0)
print(json.dumps({"rc": os.waitstatus_to_exitcode(st), "seen": seen.decode(errors="replace")}))
`;
const run = (answers) => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tok-")), file = path.join(dir, "cfg", "slack.env"); return { file, ...JSON.parse(execFileSync("python3", ["-c", DRIVER, JSON.stringify(answers), CMD], { env: { ...process.env, LIFEOS_NEXT_ENV: file }, timeout: 20000 }).toString()) }; };

test("T1 good values: the file is mode 600 in a 700 folder, the answer is ok, nothing typed is shown", () => {
  const r = run(GOOD);
  assert.equal(r.rc, 0, r.seen); assert.match(r.seen, /\nok\s*$/);
  for (const v of GOOD) assert.ok(!r.seen.includes(v), "a typed value was shown");
  assert.equal(fs.statSync(r.file).mode & 0o777, 0o600); assert.equal(fs.statSync(path.dirname(r.file)).mode & 0o777, 0o700);
  assert.equal(fs.readFileSync(r.file, "utf8"), `SLACK_BOT_TOKEN=${GOOD[0]}\nSLACK_APP_TOKEN=${GOOD[1]}\nSLACK_CEO_ID=${GOOD[2]}\n`);
});
for (const [name, answers, what] of [["swapped tokens", [GOOD[1], GOOD[0], GOOD[2]], /bot token/], ["a short app token", [GOOD[0], "xapp-", GOOD[2]], /app token/], ["a name instead of the member ID", [GOOD[0], GOOD[1], "@boss"], /member ID/]])
  test(`T2 ${name}: says what is wrong, shows no value, writes nothing`, () => {
    const r = run(answers); assert.equal(r.rc, 1, r.seen); assert.match(r.seen, what); assert.ok(!fs.existsSync(r.file));
    for (const v of answers) if (v.length > 8) assert.ok(!r.seen.includes(v));
  });
