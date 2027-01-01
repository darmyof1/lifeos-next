import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

// The setup script in a closed copy of the machine: root only inside the box, an invented repo and home folders; programs that need the real root are played.
const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), "../setup-build.sh");
function machine() {
  const w = fs.mkdtempSync(path.join(os.homedir(), ".setup-test-")), p = (...x) => path.join(w, ...x), put = (f, t, mode = 0o644) => { fs.mkdirSync(path.dirname(p(f)), { recursive: true }); fs.writeFileSync(p(f), t, { mode }); };
  for (const d of ["srv", "local", "linger", "home/me/repo/build"]) fs.mkdirSync(p(d), { recursive: true });
  put("home/builder/.local/share/builder-claude/claude-2.1.358", "", 0o755); put("home/builder/.local/share/builder-claude/socat", "", 0o755); put("home/builder/.config/builder/claude-token", "t"); put("run/1003/x", ""); put("home/builder/.config/systemd/user/lifeos-builder.service.d/limit.conf", "[Service]\nEnvironment=BUILDER_PER_DAY=30\n");
  execFileSync("python3", ["-c", "import socket,os,sys; os.chdir(sys.argv[1]); socket.socket(socket.AF_UNIX).bind('bus')", p("run/1003")]);
  put("home/me/repo/build/builder.mjs", "1"); put("home/me/repo/build/lifeos-builder.service", "u"); fs.copyFileSync(SCRIPT, p("home/me/repo/build/setup-build.sh"));
  const git = (...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t", "-C", p("home/me/repo"), ...a], { encoding: "utf8" }).trim(); git("init", "-q"); git("add", "."); git("commit", "-qm", "x"); const id = git("rev-parse", "HEAD");
  put("stub/sudo", `#!/bin/bash\nu=$2; shift 2; [ "$1" = -H ] && shift; [ "$u" = builder ] && [ "$1" = env ] && shift 3\nif [ "$u" = builder ]; then case "$*" in "test -r /home/me"|"test -x /home/me") exit 1;; *is-active*) echo active; exit;; bwrap*|systemd-run*) exit 0;; esac; fi\nexport GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=safe.directory GIT_CONFIG_VALUE_0='*'; exec "$@"\n`, 0o755);
  put("stub/id", '#!/bin/bash\ncase "$*" in -u) echo 0;; "-u builder") echo 1003;; "-gn me"|"-nG me") echo me;; *builder) echo builder;; *) exit 1;; esac\n', 0o755); put("stub/getent", '#!/bin/bash\necho "$2:x:1:1::/home/$2:/bin/bash"\n', 0o755);
  put("stub/systemctl", "#!/bin/bash\n[[ \"$*\" == *restart* ]] && touch /srv/lifeos-build/results/alive\nexit 0\n", 0o755); put("stub/loginctl", '#!/bin/bash\n[ "$1" = enable-linger ] && touch /var/lib/systemd/linger/$2\nexit 0\n', 0o755); put("stub/chown", "#!/bin/bash\nexit 0\n", 0o755);
  const run = (cwd, file, ...a) => { const r = spawnSync("bwrap", ["--unshare-user", "--uid", "0", "--gid", "0", "--ro-bind", "/", "/", "--bind", p("home"), "/home", "--bind", p("srv"), "/srv", "--bind", p("local"), "/usr/local", "--bind", p("linger"), "/var/lib/systemd/linger", "--bind", p("run"), "/run/user", "--bind", p("stub"), "/opt", "--dev", "/dev", "--setenv", "PATH", "/opt:/usr/bin:/bin", "--setenv", "SUDO_USER", "me", "--chdir", cwd, "bash", file, ...a], { encoding: "utf8" }); return { code: r.status, out: r.stdout + r.stderr }; };
  return { p, id, run, end: () => fs.rmSync(w, { recursive: true, force: true }) };
}
test("71-F1 the setup works from the folder of the repo with the short path, from build/, and with the full path; again; and --remove", () => {
  const m = machine(); try {
    for (const [cwd, file, ...more] of [["/home/me/repo", "build/setup-build.sh", "--commit", m.id.slice(0, 12)], ["/home/me/repo/build", "setup-build.sh"], ["/home/me", "./repo/build/setup-build.sh"], ["/", "/home/me/repo/build/setup-build.sh"]]) { const r = m.run(cwd, file, ...more); assert.equal(r.code, 0, `${cwd} ${file}: ${r.out}`); assert.match(r.out, /SETUP DONE\n$/); assert.ok(r.out.includes(m.id.slice(0, 12))); }
    assert.equal(fs.readlinkSync(m.p("local/lib/lifeos-build/current")), `/usr/local/lib/lifeos-build/${m.id}`); assert.ok(fs.existsSync(m.p("local/lib/lifeos-build", m.id, "builder.mjs"))); assert.equal((fs.statSync(m.p("srv/lifeos-build/orders")).mode & 0o7777).toString(8), "2750");
    assert.ok(!fs.existsSync(m.p("home/builder/.config/systemd/user/lifeos-builder.service.d")), "74: the old place of the limit is gone"); assert.doesNotMatch(fs.readFileSync(path.join(path.dirname(SCRIPT), "lifeos-builder.service"), "utf8") + fs.readFileSync(path.join(path.dirname(SCRIPT), "builder.mjs"), "utf8"), /PER_DAY/);
    const bad = m.run("/home/me/repo", "build/setup-build.sh", "--commit", "0123456789ab"); assert.equal(bad.code, 1); assert.match(bad.out, /STOP: this commit is not there/);
    const r = m.run("/home/me/repo", "build/setup-build.sh", "--remove"); assert.equal(r.code, 0, r.out); assert.ok(!fs.existsSync(m.p("srv/lifeos-build"))); assert.ok(!fs.existsSync(m.p("local/lib/lifeos-build"))); assert.ok(fs.existsSync(m.p("home/builder/.config/builder/claude-token")));
  } finally { m.end(); }
});
