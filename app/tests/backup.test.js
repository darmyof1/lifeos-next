import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { world as newWorld, sleep, until } from "./world.mjs";
import { openStore } from "../../bus/src/store.js";
import { createBus } from "../../bus/src/bus.js";

// Handover 62, part B. A throw-away key pair, a bare git repository on this disk instead of the private one, invented data.
const REPO = new URL("../..", import.meta.url).pathname, BACKUP = path.join(REPO, "app/backup.mjs"), RESTORE = path.join(REPO, "ops/next-restore.sh");
const sh = (cmd, args, env = {}, o = {}) => { const r = spawnSync(cmd, args, { encoding: "utf8", env: { ...process.env, ...env }, ...o }); return { code: r.status, out: (r.stdout ?? "") + (r.stderr ?? "") }; };
const keys = fs.mkdtempSync(path.join(os.tmpdir(), "bk-k-")); fs.chmodSync(keys, 0o700);   // the secret key ring: only the restore uses it
assert.equal(sh("gpg", ["--homedir", keys, "--batch", "--passphrase", "", "--quick-gen-key", "throwaway-test", "rsa2048", "encr", "never"]).code, 0);
const FPR = /fpr:+([0-9A-F]{40})/.exec(sh("gpg", ["--homedir", keys, "--batch", "--with-colons", "--list-keys"]).out)[1], PUB = sh("gpg", ["--homedir", keys, "--batch", "--armor", "--export", FPR]).out;
test.after(() => { sh("gpgconf", ["--homedir", keys, "--kill", "all"]); fs.rmSync(keys, { recursive: true, force: true }); });

const worlds = []; const world = async () => { const w = await newWorld(); worlds.push(w); return w; };
test.afterEach(async () => { for (const w of worlds.splice(0)) { await w.stop("SIGKILL"); w.slack.close(); w.model.close(); } });   // also after a failure
function place(w) {   // the settings folder, the "private repository" and the alert file of one test
  const set = path.join(w.dir, "settings"), ring = path.join(w.dir, "ring"), remote = path.join(w.dir, "remote.git"); fs.mkdirSync(set); fs.mkdirSync(ring, { mode: 0o700 });
  fs.writeFileSync(path.join(set, "backup-key-fingerprint"), FPR + "\n"); fs.writeFileSync(path.join(set, "backup-public-key.asc"), PUB); fs.writeFileSync(path.join(set, "backup.env"), `BACKUP_REPO_URL=${remote}\nBACKUP_BRANCH=main\n`, { mode: 0o600 });
  sh("git", ["init", "-q", "--bare", "-b", "main", remote]);   // the weekly backup lives on main there
  const work = path.join(w.dir, "weekly"); sh("git", ["clone", "-q", remote, work]); fs.writeFileSync(path.join(work, "lifeos-backup-20261227-0615.tar.gpg"), "old weekly"); sh("git", ["-C", work, "add", "."]); sh("git", ["-C", work, "-c", "user.name=x", "-c", "user.email=x@localhost", "commit", "-qm", "weekly"]); sh("git", ["-C", work, "push", "-q", "origin", "HEAD:main"]);
  w.env = { ...w.env, LIFEOS_BACKUP_SETTINGS: set, LIFEOS_BACKUPS: path.join(w.dir, "backups"), GNUPGHOME: ring };
  const alerts = () => (fs.existsSync(path.join(w.dir, "alerts.txt")) ? fs.readFileSync(path.join(w.dir, "alerts.txt"), "utf8").trim().split("\n").filter(Boolean) : []);
  return { set, remote, alerts, out: w.env.LIFEOS_BACKUPS, main: () => sh("git", ["-C", remote, "rev-parse", "main"]).out.trim(), there: () => sh("git", ["-C", remote, "ls-tree", "--name-only", "lifeos-next"]).out.trim().split("\n").filter((x) => /gpg$/.test(x)),
    run: (more = {}) => sh(process.execPath, ["--no-warnings", BACKUP, "--execute"], { ...w.env, ...more }), last: () => path.join(w.env.LIFEOS_BACKUPS, fs.readdirSync(w.env.LIFEOS_BACKUPS).filter((f) => /gpg$/.test(f)).sort().at(-1)) };
}
const restore = (arch, to) => sh("bash", [RESTORE, arch, to], { GNUPGHOME: keys });
function filled(w, n = 5) {   // a store with some saves, without a running service
  fs.mkdirSync(path.join(w.home, "bus"), { recursive: true }); const store = openStore(path.join(w.home, "bus", "bus.sqlite"), { logDir: path.join(w.home, "bus", "log") }), bus = createBus({ store, root: path.join(w.home, "workspaces"), wake: async () => ({ ok: false }) });
  return { store, bus, save: async (i) => assert.equal((await bus.publish("coo", { type: "purchase.recorded", item: "green ladder " + i, status: "paid", amount: 100 + i, owner: "clo", request_id: "r" + i })).ok, true), fill: async function () { for (let i = 0; i < n; i++) await this.save(i); } };
}

test("62-B1 a backup while messages are being saved: whole, all parts from one moment, and the service starts on the restored copy", { timeout: 120000 }, async () => {
  const w = await world(), p = place(w); fs.mkdirSync(path.join(w.home, "bus")); await w.start();
  // his messages come in all the time, and a second program saves as fast as it can
  const hammer = spawn(process.execPath, ["--no-warnings", "-e", `import("${REPO}bus/src/store.js").then(async ({ openStore }) => { const { createBus } = await import("${REPO}bus/src/bus.js"); const s = openStore(process.argv[1] + "/bus/bus.sqlite", { logDir: process.argv[1] + "/bus/log" }), b = createBus({ store: s, root: process.argv[1] + "/workspaces", wake: async () => ({ ok: false }) }); for (let i = 0; ; i++) { const r = await b.publish("coo", { type: "purchase.recorded", item: "blue bucket " + i, status: "paid", amount: 10 + i, owner: "clo", request_id: "h" + i }); if (!r.ok) { console.error("not saved"); process.exit(1); } } })`, w.home]);
  let bad = ""; hammer.stderr.on("data", (d) => (bad += d)); hammer.on("exit", (c) => { if (c) bad += "exit " + c; });
  let sent = 0; const talk = setInterval(() => w.slack.say("next-life", `bought test-lamp${++sent} ${sent}`), 150);
  try {
    await sleep(1200);
    for (let k = 1; k <= 3; k++) {
      const env = { ...w.env }, r = await new Promise((res) => { const c = spawn(process.execPath, ["--no-warnings", BACKUP, "--execute"], { env }); let o = ""; c.stdout.on("data", (d) => (o += d)); c.stderr.on("data", (d) => (o += d)); c.on("exit", (code) => res({ code, out: o })); });
      assert.equal(r.code, 0, r.out); assert.match(r.out, /log and store the same/); assert.doesNotMatch(r.out, /remote|weekly|settings/);
      const to = path.join(w.dir, "back" + k), x = restore(p.last(), to); assert.equal(x.code, 0, x.out); assert.match(x.out, /RESTORE OK\n$/); assert.doesNotMatch(x.out, /bucket|lamp/);
      await sleep(1100);
    }
  } finally { clearInterval(talk); hammer.kill("SIGKILL"); }
  assert.equal(bad, ""); await until(() => w.slack.bot().filter((m) => m.updates).length >= sent, "all answered", 60000); assert.equal(w.answers().filter((a) => !/Saved: test-lamp/.test(a)).length, 0, "no message was lost by the backup");
  await w.stop(); assert.deepEqual(p.alerts(), []); assert.equal(p.there().length, 3);
  // start the program on the restored copy: it finishes what was open at that moment, the counts agree, and it saves something new
  const w2 = await world(), data = path.join(w.dir, "back3", "data"), n = (h) => { const d = new DatabaseSync(path.join(h, "bus", "bus.sqlite")); const c = d.prepare("select count(*) n from events").get().n; d.close(); return c; }, had = n(data);
  fs.rmSync(w2.home, { recursive: true }); fs.cpSync(data, w2.home, { recursive: true }); { const d = new DatabaseSync(path.join(w2.home, "inbox.sqlite")); d.exec("update msgs set state = 'done'"); d.close(); }   // the fake Slack of this world does not know the old messages
  await w2.start(); w2.slack.say("next-life", "bought test-rope 7"); await w2.finals(1); assert.match(w2.answers()[0], /Saved: test-rope, 7/); await w2.stop();
  assert.equal(n(w2.home), had + 1); assert.equal(JSON.parse(sh(process.execPath, ["--no-warnings", path.join(REPO, "app/agent.mjs"), "--home", w2.home, "--check"]).out).log.ok, true);
  assert.ok(fs.existsSync(path.join(w.dir, "back3", "code/app/service.mjs")) && fs.existsSync(path.join(w.dir, "back3", "RESTORE.md")));
  const all = sh("grep", ["-rl", "-e", "xoxb-test", "-e", "test-not-a-key", path.join(w.dir, "back3")]).out; assert.equal(all, "");
  w.close?.(); w2.close?.();
});

test("62-B2 its own branch, never the weekly one; the last 14 stay; a day that was not sent goes with the next", { timeout: 60000 }, async () => {
  const w = await world(), p = place(w), f = filled(w); await f.fill(); const main = p.main();
  const r = p.run(); assert.equal(r.code, 0, r.out); assert.equal(p.there().length, 1); assert.equal(p.main(), main);
  const one = p.last(); for (let i = 1; i <= 16; i++) { const n = `lifeos-next-backup-202611${String(i).padStart(2, "0")}-024000.tar.gpg`; fs.copyFileSync(one, path.join(p.out, n)); fs.writeFileSync(path.join(p.out, n + ".sha256"), fs.readFileSync(one + ".sha256", "utf8").replace(/lifeos.*/, n)); }
  fs.writeFileSync(path.join(p.out, "keep-me.txt"), "x"); await sleep(1100);
  // no network: made, not sent, one alert
  const env = fs.readFileSync(path.join(p.set, "backup.env"), "utf8"); fs.writeFileSync(path.join(p.set, "backup.env"), env.replace(p.remote, "/nowhere/at/all.git"));
  const no = p.run(); assert.equal(no.code, 1); assert.match(no.out, /backup made/); assert.match(no.out, /FAILED \(sending\)/); assert.doesNotMatch(no.out, /nowhere/); assert.deepEqual(p.alerts(), ["LifeOS Next | The daily backup was made but could not be sent."]);
  assert.equal(fs.readdirSync(p.out).filter((x) => /gpg$/.test(x)).length, 14); assert.ok(fs.existsSync(path.join(p.out, "keep-me.txt")));
  fs.writeFileSync(path.join(p.set, "backup.env"), env); await sleep(1100); const again = p.run(); assert.equal(again.code, 0, again.out); assert.match(again.out, /sent: 13 archive/); assert.equal(p.there().length, 14); assert.equal(p.main(), main);
  assert.equal(fs.readdirSync(p.out).filter((x) => x.startsWith(".tmp")).length, 0); f.store.close();
});

test("62-B3 a refused push: nothing is forced, one alert, the branch stays; and the next run is fine", { timeout: 60000 }, async () => {
  const w = await world(), p = place(w), f = filled(w); await f.fill(); assert.equal(p.run().code, 0); const hook = path.join(p.remote, "hooks", "pre-receive"), head = () => sh("git", ["-C", p.remote, "rev-parse", "lifeos-next"]).out, before = head(), sent = fs.readFileSync(path.join(p.out, "last-sent"), "utf8");
  fs.writeFileSync(hook, "#!/bin/sh\nexit 1\n", { mode: 0o755 }); await sleep(1100); const r = p.run(); assert.equal(r.code, 1); assert.match(r.out, /refused/); assert.equal(head(), before); assert.equal(fs.readFileSync(path.join(p.out, "last-sent"), "utf8"), sent); assert.equal(p.alerts().length, 1);
  fs.rmSync(hook); await sleep(1100); assert.equal(p.run().code, 0); assert.equal(p.there().length, 3); assert.equal(sh("git", ["-C", p.remote, "merge-base", "--is-ancestor", before.trim(), "lifeos-next"]).code, 0); f.store.close();
});

test("62-B4 the disk is full, while copying and while the archive is written: no half archive, one alert, nothing of the store is harmed", { timeout: 60000 }, async () => {
  for (const kb of [40, 400]) {   // a limit on the size of a file stands for the full disk (a real small disk cannot be made here)
    const w = await world(), p = place(w), f = filled(w, 40); await f.fill(); f.store.close(); fs.mkdirSync(p.out);
    for (let i = 0; i < 4; i++) fs.writeFileSync(path.join(w.home, `workspaces/clo/state/r${i}.md`), Buffer.from(Array.from({ length: 200000 }, () => 33 + Math.floor(Math.random() * 90))));
    const r = sh("bash", ["-c", `ulimit -f ${kb}; "$0" --no-warnings "$1" --execute`, process.execPath, BACKUP], w.env);
    assert.equal(r.code, 1, r.out); assert.match(r.out, /FAILED \(backup\)/); assert.match(r.out, kb === 40 ? /./ : /encrypted or written/); assert.deepEqual(fs.readdirSync(p.out), []); assert.deepEqual(p.alerts(), ["LifeOS Next | The daily backup failed. Nothing is lost, but there is no new copy."]);
    const s = openStore(path.join(w.home, "bus", "bus.sqlite"), { logDir: path.join(w.home, "bus", "log") }); assert.equal(s.counts().events, 40); s.close();
  }
});

test("62-B5 a secret key on this machine, a wrong key, or a token in the data: it stops", { timeout: 60000 }, async () => {
  const w = await world(), p = place(w), f = filled(w); await f.fill();
  assert.match(p.run({ GNUPGHOME: keys }).out, /SECRET key is on this machine/);
  fs.writeFileSync(path.join(p.set, "backup-key-fingerprint"), "A".repeat(40)); assert.match(p.run().out, /not the key of the fingerprint/); fs.writeFileSync(path.join(p.set, "backup-key-fingerprint"), FPR);
  fs.writeFileSync(path.join(w.home, "workspaces/clo/state/odd.md"), "x xoxb-test-not-a-token x\n"); assert.match(p.run().out, /holds a token or a key/); assert.equal(fs.readdirSync(p.out).filter((x) => /gpg/.test(x)).length, 0); assert.equal(p.alerts().length, 3); f.store.close();
});

test("62-B6 a damaged archive, a changed file, a folder that is not empty: the restore says so", { timeout: 60000 }, async () => {
  const w = await world(), p = place(w), f = filled(w); await f.fill(); assert.equal(p.run().code, 0); const a = p.last(), b = fs.readFileSync(a);
  const cut = path.join(w.dir, "x.tar.gpg"), flip = Buffer.from(b); flip[flip.length >> 1] ^= 255;
  fs.writeFileSync(cut, flip); let r = restore(cut, path.join(w.dir, "r1")); assert.equal(r.code, 1); assert.match(r.out, /STOP/); assert.doesNotMatch(r.out, /RESTORE OK/);
  fs.copyFileSync(a + ".sha256", cut + ".sha256"); r = restore(cut, path.join(w.dir, "r2")); assert.match(r.out, /damaged/); assert.ok(!fs.existsSync(path.join(w.dir, "r2")));
  fs.rmSync(cut + ".sha256"); fs.writeFileSync(cut, b.subarray(0, b.length - 500)); assert.equal(restore(cut, path.join(w.dir, "r3")).code, 1);
  fs.mkdirSync(path.join(w.dir, "r4")); fs.writeFileSync(path.join(w.dir, "r4/x"), "x"); assert.match(restore(a, path.join(w.dir, "r4")).out, /not empty/); assert.match(restore(a, path.join(w.dir, "r5")).out, /RESTORE OK/); f.store.close();
});

test("62-B7 the outside check: older than 26 hours gives one alert, also when the timer never ran; before it is turned on there is none", { timeout: 60000 }, async () => {
  const w = await world(), p = place(w), f = filled(w); await f.fill(); f.store.close(); fs.writeFileSync(path.join(w.home, "heartbeat"), "x");
  const watch = (hours = 0) => { fs.writeFileSync(path.join(w.home, "heartbeat"), "x"); return sh("bash", [path.join(REPO, "app/watch.sh")], { ...w.env, LIFEOS_ACTIVE_CMD: "true", LIFEOS_NODE: process.execPath, LIFEOS_NOW_MS: String(Date.now() + hours * 3600000) }); };
  watch(100); assert.deepEqual(p.alerts(), []); fs.mkdirSync(p.out); fs.writeFileSync(path.join(p.out, "on"), "x");
  watch(25); assert.deepEqual(p.alerts(), []); watch(27); watch(28); assert.deepEqual(p.alerts(), ["LifeOS Next | Backup: the newest backup that was sent is older than 26 hours."]);
  assert.equal(p.run().code, 0); watch(1); watch(25); assert.equal(p.alerts().length, 1); watch(27); assert.equal(p.alerts().length, 2);
});
