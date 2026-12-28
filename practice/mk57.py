#!/usr/bin/env python3
"""mk57.py <name> <port> : builds the scratch copy of the LIVE layout ~/scratch57-<name> (handover 57, scratch only): live agent files, live config structure
(tokens replaced, Slack and bindings removed, every live path pointed into the scratch folder), the live plugins ceo-ledger, send-log and gate-plugin (code only),
synthetic state files with the live FILE NAMES and topic COLUMNS (never a live line), placeholder IDENTITY, SOUL and USER files. Nothing is written outside the
scratch folder. Live files are read, never printed. The scratch gateway has its own port and its own HOME, so the live plugins write into the scratch folder.
The bus is NOT installed here: bus-step1-install.sh does that (see inst57.sh)."""
from pathlib import Path   # files are read and written with Path (closed at once)
import json, os, re, shutil, subprocess, sys
def _append(p, t):
    with open(p, "a", encoding="utf-8") as f: f.write(t)
NAME, PORT = sys.argv[1], int(sys.argv[2]); H = os.path.expanduser("~"); S = H + "/scratch57-" + NAME
HM = S + "/home"; L = HM + "/loop1"; STATE = L + "/state"; W = L + "/workspaces"; LIVE = H + "/loop1"
AG = ["coo", "cos", "cho", "cfo", "clo"]
shutil.rmtree(S, ignore_errors=True); os.makedirs(STATE + "/extensions"); os.makedirs(L + "/bus"); os.makedirs(L + "/backups"); os.makedirs(HM + "/bin")
c = json.loads(Path(LIVE + "/state/openclaw.json").read_text(encoding="utf-8"))   # read only, never printed
c.pop("channels", None); c.pop("bindings", None)
c["gateway"]["port"] = PORT; c["gateway"]["auth"]["token"] = "scratch57-" + os.urandom(6).hex()
c["plugins"]["entries"].pop("slack", None)
def repath(o):
    if isinstance(o, dict): return {k: repath(v) for k, v in o.items()}
    if isinstance(o, list): return [repath(v) for v in o]
    if isinstance(o, str): return o.replace(LIVE, L)
    return o
c = repath(c)
for k, v in c["agents"]["entries"].items():
    v["workspace"] = W + "/" + k
    if "agentDir" in v: v["agentDir"] = STATE + "/agents/" + k + "/agent"; os.makedirs(v["agentDir"], exist_ok=True)
    if k not in AG:   # other agents of the live config (the config refers to them): empty synthetic workspace, no state
        os.makedirs(W + "/" + k, exist_ok=True); Path(W + "/" + k + "/AGENTS.md").write_text("# AGENTS.md - unused in this scratch\n", encoding="utf-8")
Path(STATE + "/openclaw.json").write_text(json.dumps(c, indent=2), encoding="utf-8"); _append(STATE + "/openclaw.json", "\n")
left = [p for p in re.findall(r'"[^"]*(/home/ubuntu[^"]*)"', Path(STATE + "/openclaw.json").read_text(encoding="utf-8")) if not p.startswith(L)]
print("config strings that still name a /home/ubuntu path outside the scratch folder:", len(left))
for p in ("ceo-ledger", "send-log", "gate-plugin"): shutil.copytree(LIVE + "/state/extensions/" + p, STATE + "/extensions/" + p, symlinks=True)
# the live plugins use os.homedir() and the state folder: both are inside the scratch folder now
for a in AG:
    w = W + "/" + a; os.makedirs(w + "/state"); os.makedirs(w + "/memory", exist_ok=True)
    shutil.copy(LIVE + "/workspaces/" + a + "/AGENTS.md", w + "/AGENTS.md")
    Path(w + "/IDENTITY.md").write_text("# IDENTITY\nSynthetic scratch agent %s of LifeOS (handover 57 test).\n" % a, encoding="utf-8")
    Path(w + "/SOUL.md").write_text("# SOUL\nPlain, short, honest answers. Synthetic scratch.\n", encoding="utf-8")
    Path(w + "/USER.md").write_text("# USER\nThe CEO (synthetic test persona). Timezone AST.\n", encoding="utf-8")
    subprocess.run(["git", "init", "-q", w], check=True); subprocess.run(["git", "-C", w, "add", "-A"], check=True)
    subprocess.run(["git", "-C", w, "-c", "user.name=scratch", "-c", "user.email=scratch@localhost", "commit", "-q", "-m", "scratch start"], check=True)
# state: the live file names (not test-*, not send logs), header-only synthetic contents; topic indexes with the live file names and column layouts
counts = {}
for a in AG:
    names = [n for n in sorted(os.listdir(LIVE + "/workspaces/%s/state" % a)) if not n.startswith("test-") and not n.startswith("send-log-") and n != "topics.md"]
    for n in names:
        Path("%s/%s/state/%s" % (W, a, n)).write_text("part,date\n" if n.endswith(".csv") else "# %s (synthetic seed)\n" % n[:-3], encoding="utf-8")
    counts[a] = len(names)
    tp = LIVE + "/workspaces/%s/state/topics.md" % a
    if os.path.exists(tp):
        out = ["# topics (synthetic copy of the live layout)"]
        for l in Path(tp).read_text(encoding="utf-8").splitlines(True):
            f = [x.strip() for x in l.split("|")]
            if len(f) >= 3 and f[1].startswith("state/") and not os.path.basename(f[1]).startswith("test-"):
                out.append("%s | %s | %s | 2026-11-01" % (os.path.basename(f[1]).rsplit(".", 1)[0].replace("-", " "), f[1], f[2]))
        Path("%s/%s/state/topics.md" % (W, a)).write_text("\n".join(out) + "\n", encoding="utf-8")
ec = W + "/clo/state/ecommerce-purchases.md"
if os.path.exists(ec):   # the live file keeps its column row; the scratch one gets the same row (layout only)
    cols = [x.strip() for x in re.findall(r"ecommerce purchases \| state/ecommerce-purchases.md \| ([^|]*) \|", Path(W + "/clo/state/topics.md").read_text(encoding="utf-8"))]
    if cols: Path(ec).write_text("# Ecommerce purchases (synthetic seed)\nColumns: " + " | ".join(x.strip() for x in cols[0].split(",")) + "\n", encoding="utf-8")
hdr = [l for l in Path(LIVE + "/workspaces/cos/state/calendar-journal.md").read_text(encoding="utf-8").splitlines(True) if l.startswith("#") or l.startswith("name |")][:2]
Path(W + "/cos/state/calendar-journal.md").write_text("".join(hdr) + "SEED - Review - 12012026-0001 | 2026-12-01 09:00 | 2026-12-01 10:00 | written | seed-run | seed-evt-01 | CEO\n", encoding="utf-8")
Path(W + "/cfo/state/budget.md").write_text("# budget (synthetic seed)\n2026-10-22 | weekly grocery budget | standing | 150 DOP | run: seed-run | event: seed-evt-02\n", encoding="utf-8")
Path(W + "/clo/state/lifestyle.md").write_text("# lifestyle (synthetic seed)\n2026-10-14 | Bird Feeder | paid purchase | 220 DOP | run: seed-run | event: seed-evt-03\n", encoding="utf-8")
# handover 57: the seed lines (OLD-format lines written before the bus), from seed57.json (synthetic)
SEED = json.loads(Path(os.path.dirname(os.path.abspath(__file__)) + "/seed57.json").read_text(encoding="utf-8"))
for rel, lines in SEED.items():
    if rel == "note": continue
    p = W + "/" + rel
    if not os.path.exists(p): Path(p).write_text("# %s (synthetic seed)\n" % os.path.basename(rel)[:-3], encoding="utf-8")
    with open(p, "a") as f: f.write("\n".join(lines) + "\n")
# the live layout already has step 1 installed: the bus entry (its alert command becomes the recorder: the real phone alert is never called) and the step-1 plugin from the repo's last commit
if "event-bus" in c["plugins"]["entries"]:
    cfgp = STATE + "/openclaw.json"; c2 = json.loads(Path(cfgp).read_text(encoding="utf-8")); ec2 = c2["plugins"]["entries"]["event-bus"]["config"]
    if "alertCommand" in ec2: ec2["alertCommand"] = HM + "/bin/notify-recorder.sh"
    Path(cfgp).write_text(json.dumps(c2, indent=2), encoding="utf-8"); _append(cfgp, "\n")
    X = STATE + "/extensions/event-bus"; os.makedirs(X + "/node_modules")
    REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "..", ".."))
    tar = subprocess.run(["git", "-C", REPO, "archive", "HEAD", "deploy/loop8/bus-plugin"], capture_output=True, check=True).stdout
    subprocess.run(["tar", "x", "-C", S, "--strip-components=3"], input=tar, check=True)   # lands in S/index.js etc.
    for f in ("index.js", "openclaw.plugin.json", "package.json"): shutil.move(S + "/" + f, X + "/" + f)
    shutil.move(S + "/src", X + "/src")
    for junk in ("agent-files", "tests", "eval", "build_bus_files.py"): shutil.rmtree(S + "/" + junk, ignore_errors=True) if os.path.isdir(S + "/" + junk) else (os.path.exists(S + "/" + junk) and os.remove(S + "/" + junk))
    os.symlink(os.path.dirname(os.path.dirname(os.path.realpath(shutil.which("openclaw")))), X + "/node_modules/openclaw")
# the phone alert in scratch is a recorder (the real alert script is never called by a test)
Path(HM + "/bin/notify-recorder.sh").write_text('#!/bin/bash\necho "$(date +%s)|$1|$2" >> "' + S + '/alerts-recorded.txt"\n', encoding="utf-8"); os.chmod(HM + "/bin/notify-recorder.sh", 0o755)
os.symlink(H + "/work57", HM + "/lifeos-ro")
shutil.rmtree(S + "/seed", ignore_errors=True)
for a in AG: shutil.copytree(W + "/" + a + "/state", S + "/seed/" + a)
print("built", NAME, PORT, "state file counts", counts)
