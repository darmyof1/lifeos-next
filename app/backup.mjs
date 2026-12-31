// backup.mjs : the daily backup of the new system (handover 62, part B). Run by lifeos-next-backup.timer at 02:40 AST.
//   node app/backup.mjs            what it would do; changes nothing
//   node app/backup.mjs --execute  one archive, encrypted to the PUBLIC key, kept here (the last 14) and sent to the private backup repository, branch lifeos-next
//   node app/backup.mjs --watch    for the outside check (watch.sh): one line when the newest backup that was really sent is older than 26 hours, else nothing
// It prints names, counts and sizes only: never a record, an address or a key. It never touches the weekly backup: other names, other branch, its own clone.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { DatabaseSync, backup } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { openStore } from "../bus/src/store.js";
import { compareLog } from "../bus/src/logcheck.js";

const E = process.env, H = os.homedir(), CODE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const HOME = E.LIFEOS_HOME || path.join(H, "lifeos-next-service", "data"), OUT = E.LIFEOS_BACKUPS || path.join(path.dirname(HOME), "backups");
const L = E.LIFEOS_BACKUP_SETTINGS || path.join(H, "loop1");   // the CEO's existing public key, its fingerprint and the settings of the private repository: only read
const ALERT = E.LIFEOS_ALERT || path.join(H, "bin", "notify-ceo.sh"), SECRETS = [E.LIFEOS_SECRETS || path.join(H, ".config", "lifeos-next", "slack.env"), E.LIFEOS_KEY_FILE || path.join(H, "loop1", "openai.env")];
export const BRANCH = "lifeos-next", KEEP = 14, OLD_HOURS = 26, NAME = /^lifeos-next-backup-\d{8}-\d{6}\.tar\.gpg$/;
const say = (...x) => console.log(...x);
class Stop extends Error {}
const stop = (what) => { throw new Stop(what); };
const sha = (f) => { const h = createHash("sha256"), fd = fs.openSync(f, "r"), b = Buffer.alloc(1 << 20); try { for (let n; (n = fs.readSync(fd, b, 0, b.length, null)); ) h.update(b.subarray(0, n)); } finally { fs.closeSync(fd); } return h.digest("hex"); };
const run = (cmd, args, o = {}) => { const r = spawnSync(cmd, args, { encoding: "utf8", timeout: 300000, maxBuffer: 1 << 28, ...o }); return { ok: r.status === 0, out: r.stdout ?? "", err: r.stderr ?? "" }; };
const under = (dir, rel = "") => fs.readdirSync(path.join(dir, rel), { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? under(dir, path.join(rel, d.name)) : d.isFile() ? [path.join(rel, d.name)] : []));
const stamp = (t) => new Date(t - 4 * 3600000).toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15);

// ---- the key: public only
function key() {
  const fpFile = path.join(L, "backup-key-fingerprint"), asc = path.join(L, "backup-public-key.asc");
  if (!fs.existsSync(fpFile) || !fs.existsSync(asc)) stop("the public backup key or its fingerprint is not there");
  const fpr = fs.readFileSync(fpFile, "utf8").replace(/\s/g, "").toUpperCase(); if (!/^[0-9A-F]{40}$/.test(fpr)) stop("the fingerprint file does not hold a fingerprint");
  if (/PRIVATE KEY/.test(fs.readFileSync(asc, "utf8"))) stop("the key file holds a SECRET key: it must not be on this machine");
  if (run("gpg", ["--batch", "--list-secret-keys", fpr]).ok) stop("the SECRET key is on this machine: it must not be here");
  return { fpr, asc };
}

// ---- all parts from one moment: nothing can be saved while the write locks are held (a save waits, it is not lost)
async function copyHome(to) {
  const files = { bus: path.join(HOME, "bus", "bus.sqlite"), history: path.join(HOME, "c-history.sqlite"), inbox: path.join(HOME, "inbox.sqlite"), build: path.join(HOME, "build", "build.sqlite") };
  if (!fs.existsSync(files.bus)) stop("there is no store in the folder of the service");
  const held = [], t0 = Date.now(); let ms;
  try {
    for (const f of Object.values(files)) { if (!fs.existsSync(f)) continue; const d = new DatabaseSync(f); held.push(d); d.exec("pragma busy_timeout = 60000; begin immediate"); }
    const t1 = Date.now(); fs.mkdirSync(path.join(to, "bus"), { recursive: true }); if (fs.existsSync(files.build)) fs.mkdirSync(path.join(to, "build"), { recursive: true });
    for (const f of Object.values(files)) { if (!fs.existsSync(f)) continue; const d = new DatabaseSync(f, { readOnly: true }); try { await backup(d, path.join(to, path.relative(HOME, f)), { rate: 1 << 20 }); } finally { d.close(); } }
    for (const part of ["bus/log", "workspaces"]) { const from = path.join(HOME, part); if (fs.existsSync(from)) for (const rel of under(from)) { const t = path.join(to, part, rel); fs.mkdirSync(path.dirname(t), { recursive: true }); fs.copyFileSync(path.join(from, rel), t, fs.constants.COPYFILE_FICLONE); } }
    { const from = path.join(HOME, "build"); if (fs.existsSync(from)) for (const rel of under(from).filter((r) => /^p\d{4,}\/(?:v\d+\.py|page\.html|draft\.html)$/.test(r))) { const t = path.join(to, "build", rel); fs.mkdirSync(path.dirname(t), { recursive: true }); fs.copyFileSync(path.join(from, rel), t); } }   // his pages and their programs (handover 71)
    for (const f of ["bus/reactions.json", "bus/notices.jsonl"]) if (fs.existsSync(path.join(HOME, f))) fs.copyFileSync(path.join(HOME, f), path.join(to, f));
    ms = { wait: t1 - t0, held: Date.now() - t1 };
  } finally { for (const d of held.reverse()) { try { d.exec("rollback"); } catch { /* it had no lock */ } d.close(); } }
  return ms;
}
export function version() {
  for (const f of [path.join(CODE, "VERSION")]) if (fs.existsSync(f)) return fs.readFileSync(f, "utf8").trim().slice(0, 80);
  const g = run("git", ["-C", CODE, "rev-parse", "HEAD"]); return g.ok ? g.out.trim() : "unknown";
}
const RESTORE = (i) => `# How to start again from this backup

Made ${i.made} (Santo Domingo time). Version of the code: ${i.version}.
Your data is in the folder data. The program is in the folder code. Tokens and keys are NOT in here.

## 1. Look if everything is right (Mac or Linux)
You need gpg, your secret backup key, Node 24 or newer, and a copy of the repo lifeos-next.
Get the newest file lifeos-next-backup-... and its .sha256 file from the private backup repository, branch lifeos-next.

    bash ops/next-restore.sh lifeos-next-backup-DATE.tar.gpg new-empty-folder

It checks every file, builds the store again from the log alone and compares. The last line must say: RESTORE OK.

## 2. Start it on a new machine
1. Copy the folder data to ~/lifeos-next-service/data (only if there is no such folder yet).
2. Get the repo lifeos-next at the version above, or use the folder code.
3. Give the Slack tokens again: python3 app/tokens.py. Put the model key back in its file.
4. Run: bash app/deploy/install.sh
5. The old machine must be off. Two running programs would answer you twice.

## If the store is damaged
The log is the main record. This makes a new store from it:

    node bus/rebuild-from-log.mjs data/bus/log new.sqlite
`;
async function make(k) {
  fs.mkdirSync(OUT, { recursive: true, mode: 0o700 }); fs.chmodSync(OUT, 0o700);
  for (const d of fs.readdirSync(OUT)) if (/^\.tmp-/.test(d) && Date.now() - fs.statSync(path.join(OUT, d)).mtimeMs > 3600000) fs.rmSync(path.join(OUT, d), { recursive: true, force: true });   // left by a run that was stopped
  const now = Date.now(), name = `lifeos-next-backup-${stamp(now)}.tar.gpg`, final = path.join(OUT, name); if (fs.existsSync(final)) stop("an archive with this name is there already");
  const tmp = fs.mkdtempSync(path.join(OUT, ".tmp-")), src = path.join(tmp, "src"); fs.chmodSync(tmp, 0o700);
  try {
    const ms = await copyHome(path.join(src, "data"));
    for (const part of ["app", "bus", "build"].filter((x) => fs.existsSync(path.join(CODE, x)))) for (const rel of under(path.join(CODE, part)).filter((r) => !/(^|\/)(node_modules|tests|__pycache__)\//.test(r))) { const t = path.join(src, "code", part, rel); fs.mkdirSync(path.dirname(t), { recursive: true }); fs.copyFileSync(path.join(CODE, part, rel), t); }
    fs.writeFileSync(path.join(src, "code", "VERSION"), version() + "\n");
    // is the copy whole? the log of the copy against the store of the copy, on a second copy so that the archive holds the first one untouched
    const probe = path.join(tmp, "probe.sqlite"); fs.copyFileSync(path.join(src, "data/bus/bus.sqlite"), probe);
    const st = openStore(probe), c = compareLog(st, path.join(src, "data/bus/log")); st.close(); delete c.mark; delete c.damaged_marks;
    const info = { made: new Date(now - 4 * 3600000).toISOString().slice(0, 16).replace("T", " "), version: version(), log_check: c };
    fs.writeFileSync(path.join(src, "INFO.json"), JSON.stringify(info, null, 1) + "\n"); fs.writeFileSync(path.join(src, "RESTORE.md"), RESTORE(info));
    // no token and no key may be in it
    const secret = SECRETS.flatMap((f) => { try { return fs.readFileSync(f, "utf8").split("\n").map((l) => /^\s*(?:export\s+)?\w*(?:TOKEN|KEY)\w*=["']?([^"'\s]{12,})/.exec(l)?.[1]).filter(Boolean); } catch { return []; } });
    const list = under(src).sort(); for (const f of list) { const b = fs.readFileSync(path.join(src, f)); if (secret.some((s) => b.includes(s))) stop("a file of the data holds a token or a key"); }
    fs.writeFileSync(path.join(src, "FILES.sha256"), list.map((f) => `${sha(path.join(src, f))}  ./${f}\n`).join(""));
    const g = path.join(tmp, "g"); fs.mkdirSync(g, { mode: 0o700 });   // a key ring of its own: only the public key, for this run
    if (!run("gpg", ["--homedir", g, "--batch", "--import", k.asc]).ok || !run("gpg", ["--homedir", g, "--batch", "--list-keys", k.fpr]).ok) stop("the public key could not be read, or it is not the key of the fingerprint");
    const part = path.join(tmp, "a.gpg"), r = run("bash", ["-c", 'set -o pipefail; tar cf - -C "$1" . | gpg --homedir "$2" --batch --trust-model always --recipient "$3" --encrypt -o "$4"', "-", src, g, k.fpr, part]);
    if (!r.ok || !/pubkey enc packet/.test(run("gpg", ["--homedir", g, "--batch", "--list-packets", part]).err + run("gpg", ["--homedir", g, "--batch", "--list-packets", part]).out)) stop("the archive could not be encrypted or written");
    fs.chmodSync(part, 0o600); const fd = fs.openSync(part, "r"); fs.fsyncSync(fd); fs.closeSync(fd);
    fs.writeFileSync(final + ".sha256", `${sha(part)}  ${name}\n`, { mode: 0o600 }); fs.renameSync(part, final);
    return { name, bytes: fs.statSync(final).size, files: list.length, ms, check: c };
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
const archives = () => (fs.existsSync(OUT) ? fs.readdirSync(OUT).filter((f) => NAME.test(f)).sort() : []);
const whole = (n) => { try { return fs.readFileSync(path.join(OUT, n + ".sha256"), "utf8").split(/\s/)[0] === sha(path.join(OUT, n)); } catch { return false; } };
function tidy() { for (const n of archives().slice(0, -KEEP)) { fs.rmSync(path.join(OUT, n), { force: true }); fs.rmSync(path.join(OUT, n + ".sha256"), { force: true }); } }

// ---- sending: a fresh small clone of only this branch, new files on top, never forced. Archives of days that could not be sent go too.
function settings() {
  const f = path.join(L, "backup.env"); if (!fs.existsSync(f)) stop("the settings of the backup repository are not there"); if (fs.statSync(f).mode & 0o077) stop("the settings file can be read by others");
  const v = (k) => new RegExp(`^${k}=(.*)$`, "m").exec(fs.readFileSync(f, "utf8"))?.[1].trim().replace(/^["']|["']$/g, "") ?? "";
  const url = v("BACKUP_REPO_URL"); if (!url) stop("the settings do not name the backup repository"); return { url, key: v("BACKUP_SSH_KEY") || path.join(L, "backup-deploy-key") };
}
function send() {
  const s = settings(), clone = fs.mkdtempSync(path.join(OUT, ".tmp-clone-")), known = path.join(OUT, "known-hosts"); if (!fs.existsSync(known) && fs.existsSync(path.join(L, "backup-known-hosts"))) fs.copyFileSync(path.join(L, "backup-known-hosts"), known);
  const env = { ...E, GIT_TERMINAL_PROMPT: "0", GIT_SSH_COMMAND: `ssh -i '${s.key}' -o IdentitiesOnly=yes -o BatchMode=yes -o ConnectTimeout=20 -o StrictHostKeyChecking=accept-new -o UserKnownHostsFile='${known}'`, GIT_AUTHOR_NAME: "lifeos-backup", GIT_COMMITTER_NAME: "lifeos-backup", GIT_AUTHOR_EMAIL: "lifeos-backup@localhost", GIT_COMMITTER_EMAIL: "lifeos-backup@localhost" };
  const git = (...a) => run("git", ["-C", clone, ...a], { env }), must = (what, ...a) => { const r = git(...a); if (!r.ok) stop(what); return r.out.trim(); };
  try {
    must("the clone could not be made", "init", "-q"); must("the clone could not be made", "remote", "add", "origin", s.url);
    const heads = must("the backup repository could not be reached", "ls-remote", "--heads", "origin", `refs/heads/${BRANCH}`), had = heads.split(/\s/)[0] || null;
    if (had) { if (!git("fetch", "-q", "--depth", "1", "--filter=blob:none", "origin", `refs/heads/${BRANCH}`).ok) must("the backup repository could not be read", "fetch", "-q", "--depth", "1", "origin", `refs/heads/${BRANCH}`); must("the backup repository could not be read", "read-tree", "FETCH_HEAD"); }
    const there = new Set(had ? must("the backup repository could not be read", "ls-tree", "--name-only", "FETCH_HEAD").split("\n") : []);
    const list = archives(), newest = list.at(-1); if (!newest) stop("there is no archive to send");
    const todo = list.filter((n) => !there.has(n)); if (todo.some((n) => !whole(n))) stop("an archive does not match its checksum: nothing was sent");
    if (todo.length) {
      for (const n of todo.flatMap((x) => [x, x + ".sha256"])) must("the clone could not be written", "update-index", "--add", "--cacheinfo", `100644,${must("the clone could not be written", "hash-object", "-w", path.join(OUT, n))},${n}`);
      const tree = must("the clone could not be written", "write-tree", "--missing-ok"), commit = must("the clone could not be written", "commit-tree", tree, ...(had ? ["-p", had] : []), "-m", `backup ${newest}`);
      if (!git("push", "-q", "origin", `${commit}:refs/heads/${BRANCH}`).ok) stop("the push was refused or did not arrive (nothing was forced)");
      if (must("the push could not be checked", "ls-remote", "--heads", "origin", `refs/heads/${BRANCH}`).split(/\s/)[0] !== commit) stop("the push did not arrive");
    }
    const made = /(\d{8})-(\d{6})/.exec(newest), at = Date.parse(`${made[1].replace(/(....)(..)(..)/, "$1-$2-$3")}T${made[2].replace(/(..)(..)(..)/, "$1:$2:$3")}-04:00`);
    const tmp = path.join(OUT, "last-sent.tmp"); fs.writeFileSync(tmp, `${Math.floor(at / 1000)} ${newest}\n`); fs.renameSync(tmp, path.join(OUT, "last-sent")); return { sent: todo.length, archives_there: new Set([...there, ...todo].filter((n) => NAME.test(n))).size };
  } finally { fs.rmSync(clone, { recursive: true, force: true }); }
}
// the age of the newest backup that was really sent; before the first one the age of the switch-on file
export function tooOld(now = Date.now()) {
  if (!fs.existsSync(path.join(OUT, "on"))) return null;
  let t; try { t = Number(fs.readFileSync(path.join(OUT, "last-sent"), "utf8").split(" ")[0]) * 1000; } catch { t = NaN; }
  if (!Number.isFinite(t) || !t) t = fs.statSync(path.join(OUT, "on")).mtimeMs;
  return now - t > OLD_HOURS * 3600000 ? `the newest backup that was sent is older than ${OLD_HOURS} hours` : null;
}
const alert = (text) => { try { execFileSync(ALERT, ["LifeOS Next", text], { timeout: 20000, stdio: "ignore" }); } catch { /* an alert never blocks */ } };
async function main() {
  if (process.argv.includes("--watch")) { const w = tooOld(Number(E.LIFEOS_NOW_MS) || Date.now()); if (w) say(w); return; }
  if (!process.argv.includes("--execute")) { const k = key(); settings(); say(`would back up the service's data, encrypt it to the public key ending ...${k.fpr.slice(-8)}, keep the last ${KEEP} here and send it to branch ${BRANCH}. Nothing was done. Run with --execute.`); return; }
  let step = "backup";
  try {
    const r = await make(key()); say(`backup made: ${r.name}, ${r.bytes} bytes, ${r.files} files, saves waited ${r.ms.held} ms; events ${r.check.database_events}, log and store ${r.check.ok ? "the same" : "DIFFERENT (as they are in the service)"}`); tidy();
    step = "sending"; const s = send(); say(`sent: ${s.sent} archive(s), ${s.archives_there} on the branch`);
  } catch (e) { say(`FAILED (${step}): ${e instanceof Stop ? e.message : e?.code ?? "error"}`); alert(step === "backup" ? "The daily backup failed. Nothing is lost, but there is no new copy." : "The daily backup was made but could not be sent."); process.exitCode = 1; }
}
if (process.argv[1] && fileURLToPath(import.meta.url) === fs.realpathSync(process.argv[1])) await main();
