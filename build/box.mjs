// The closed box (bubblewrap), from the runner of the pilot (lifeos-builder, handover 60). Two uses:
//   runProgram: a finished program. No network, nothing of this machine but the system programs, the data only to read, no place to write but memory. Both halves use it.
//   buildBox:   Claude Code at work (Builder only). Its one door leads to api.anthropic.com, see door.mjs.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { compare, fillStyle, pageProblems, styleProblems } from "./facts.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FALSE_ENV = { PATH: "/usr/bin:/bin", HOME: "/tmp", LANG: "C.UTF-8", TZ: "UTC", PYTHONDONTWRITEBYTECODE: "1" };
export const TIME = 60000, MEMORY = "700M", DISK = 32 * 1024 * 1024;

// system programs only: no home folder, no real /etc, no /usr/local, no network
export function base(etc, uid = os.userInfo().uid, gid = os.userInfo().gid) {
  fs.mkdirSync(etc, { recursive: true }); fs.writeFileSync(path.join(etc, "passwd"), `build:x:${uid}:${gid}::/home/build:/bin/bash\n`); fs.writeFileSync(path.join(etc, "group"), `build:x:${gid}:\n`); fs.writeFileSync(path.join(etc, "hosts"), "127.0.0.1 localhost\n");
  const a = ["bwrap", "--unshare-all", "--die-with-parent", "--new-session", "--hostname", "build", "--cap-drop", "ALL", "--ro-bind", "/usr", "/usr", "--tmpfs", "/usr/local", "--symlink", "usr/bin", "/bin", "--symlink", "usr/lib", "/lib", "--symlink", "usr/sbin", "/sbin"];
  if (fs.existsSync("/usr/lib64")) a.push("--symlink", "usr/lib64", "/lib64");
  for (const p of ["/etc/ssl/certs", "/etc/ld.so.cache", "/etc/alternatives", "/etc/python3.12"]) if (fs.existsSync(p)) a.push("--ro-bind", p, p);
  for (const f of ["passwd", "group", "hosts"]) a.push("--ro-bind", path.join(etc, f), "/etc/" + f);
  return [...a, "--proc", "/proc", "--dev", "/dev"];
}
// memory and number of processes are limited by systemd (the user's own manager); a limit for each process stands beside it
let scope = null;
function limited(cmd, memory, tasks) {
  if (scope === null) scope = spawnSync("systemd-run", ["--user", "--scope", "--quiet", "-p", "MemoryMax=100M", "true"], { stdio: "ignore", timeout: 10000 }).status === 0;
  if (!scope) throw Object.assign(new Error("no memory limit"), { code: "NOLIMIT" });   // without the limit no strange code runs
  return ["systemd-run", "--user", "--scope", "--quiet", "-p", `MemoryMax=${memory}`, "-p", "MemorySwapMax=0", "-p", `TasksMax=${tasks}`, "--", ...cmd];
}
export const kill = (p) => { try { process.kill(-p.pid, "SIGKILL"); } catch { /* it is gone */ } };

const KINDS = /^(?:\w+\.)*(ArithmeticError|AssertionError|AttributeError|EOFError|FileNotFoundError|ImportError|IndexError|IsADirectoryError|KeyError|MemoryError|ModuleNotFoundError|NameError|NotImplementedError|OSError|OverflowError|PermissionError|RecursionError|RuntimeError|StopIteration|SyntaxError|IndentationError|TimeoutError|TypeError|UnboundLocalError|UnicodeDecodeError|UnicodeEncodeError|UnicodeError|ValueError|ZeroDivisionError|JSONDecodeError|StatisticsError|InvalidOperation)\b/;
export const kindOfError = (err) => String(err ?? "").trim().split("\n").reverse().map((l) => KINDS.exec(l)?.[1]).find(Boolean) ?? "error";

// Runs the program on the files. { ok, html, facts, problem: a kind (never a word of the data), err: the error text, only for the invented samples }
export async function runProgram(code, files, { time = TIME, memory = MEMORY } = {}) {
  const tmp = fs.mkdtempSync(path.join(process.env.LIFEOS_BUILD_TMP || os.tmpdir(), "make-")); fs.chmodSync(tmp, 0o700);
  try {
    fs.writeFileSync(path.join(tmp, "make.py"), code); fs.mkdirSync(path.join(tmp, "data")); for (const [n, t] of Object.entries(files)) if (/^[a-z0-9][\w.-]*$/.test(n)) fs.writeFileSync(path.join(tmp, "data", n), t);
    const box = [...base(path.join(tmp, "etc")), "--size", String(DISK), "--tmpfs", "/tmp", "--ro-bind", path.join(tmp, "make.py"), "/work/make.py", "--ro-bind", path.join(tmp, "data"), "/work/data", "--ro-bind", path.join(HERE, "runmake.py"), "/work/runmake.py", "--remount-ro", "/", "--chdir", "/tmp", "/usr/bin/python3", "-I", "-B", "/work/runmake.py"];
    const cmd = limited(["nice", "-n", "15", "prlimit", `--cpu=${Math.ceil(time / 1000)}`, "--fsize=16000000", "--core=0", "--nofile=256", "--", ...box], memory, 64);
    const p = spawn(cmd[0], cmd.slice(1), { stdio: ["ignore", "pipe", "ignore"], detached: true, env: { ...FALSE_ENV, XDG_RUNTIME_DIR: process.env.XDG_RUNTIME_DIR ?? `/run/user/${os.userInfo().uid}`, DBUS_SESSION_BUS_ADDRESS: process.env.DBUS_SESSION_BUS_ADDRESS ?? `unix:path=/run/user/${os.userInfo().uid}/bus` } });
    let out = [], size = 0, late = false, big = false; p.stdout.on("data", (d) => { size += d.length; if (size > 12e6) { big = true; kill(p); } else out.push(d); });
    const timer = setTimeout(() => { late = true; kill(p); }, time), exit = await new Promise((r) => { p.on("error", () => r(-1)); p.on("close", (c) => r(c)); }); clearTimeout(timer);
    if (late) return { ok: false, problem: "it did not end in 60 seconds" }; if (big) return { ok: false, problem: "it wrote too much" };
    let j; try { j = JSON.parse(Buffer.concat(out).toString("utf8")); } catch { return { ok: false, problem: exit !== 0 ? "it used too much memory or was stopped" : "it gave nothing back" }; }
    if (j.code) return { ok: false, problem: j.code < 0 ? "it used too much memory or was stopped" : `it ended with ${kindOfError(j.err)}`, err: j.err };
    if (!j.index) return { ok: false, problem: "it wrote no index.html" }; let facts; try { facts = JSON.parse(j.facts ?? ""); } catch { return { ok: false, problem: "it wrote no readable facts.json" }; }
    return { ok: true, html: j.index, facts };
  } catch (e) { return { ok: false, problem: "the closed box could not start", own: true, code: e?.code }; } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
// Runs it, looks at the page and at every number. problems: kinds and names of facts only
export async function tryProgram(code, files, o) {
  const r = await runProgram(code, files, o); if (!r.ok) return { ...r, problems: [r.problem], wrong: [], checked: 0 }; r.html = fillStyle(r.html, o?.css);
  const c = compare(r.facts, files), look = [...pageProblems(r.html), ...(o?.styled === false ? [] : styleProblems(r.html, o?.css, o?.free))]; return { ...r, ok: !c.wrong.length && !c.problems.length && !look.length, problems: [...look, ...c.problems], wrong: c.wrong, checked: c.checked, not_checked: c.own };
}

// ---- Claude Code at work: work/ and config/ are its only places to write; run/ holds the door and the role
export const buildBox = ({ dir, claude, socat, args, memory = "3G" }) => limited(["nice", "-n", "15", "ionice", "-c", "3", ...base(path.join(dir, "etc")), "--tmpfs", "/tmp", "--dir", "/home/build", "--bind", path.join(dir, "work"), "/home/build/work", "--bind", path.join(dir, "config"), "/home/build/config", "--ro-bind", path.join(dir, "run"), "/run/build", "--ro-bind", claude, "/opt/claude", "--ro-bind", socat, "/usr/local/bin/socat", "--ro-bind", path.join(HERE, "inner.py"), "/opt/inner.py", "--chdir", "/home/build/work", "/usr/bin/python3", "-I", "/opt/inner.py", ...args], memory, 400);
