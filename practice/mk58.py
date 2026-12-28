#!/usr/bin/env python3
"""mk58.py <a|b|c> <port> : builds the scratch copy ~/scratch58-<version> for handover 58. SCRATCH ONLY; reads nothing from the live system.
It starts from the scratch copy of handover 57 (~/scratch57-m1: synthetic seed, five agents with the step 2 instruction files, plugin, model settings), and
  - copies it to its own folder with its own paths, port, bus store and notice records (nothing is shared with the live system or with another version),
  - installs the CURRENT bus code of this repo as the plugin (bus/ -> state/extensions/event-bus),
  - a: five agents (the instruction files of handover 57, from versions/a, with the one change step 1 needs: the budget view);
  - b: ONE agent (id coo) whose workspace is the folder of all state folders and whose instruction file is versions/INSTRUCTIONS-ONE.md;
  - c: the same state folders and bus without a gateway (the own program in versions/c runs against them),
  - reactions: quiet hours off in scratch; in b and c the one agent writes every proposal.
The model key is never read here: the gateway reads it where it always does (an env file in the home folder)."""
import json, os, re, shutil, sys
from pathlib import Path
VER, PORT = sys.argv[1], int(sys.argv[2])
H = os.path.expanduser("~"); BASE = H + "/scratch57-m1"; S = H + "/scratch58-" + VER; L = S + "/home/loop1"; W = L + "/workspaces"
REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
assert VER in ("a", "b", "c") and os.path.isdir(BASE) and S.startswith(H + "/scratch58-")
if os.path.exists(S): shutil.rmtree(S)
os.makedirs(S)
shutil.copytree(BASE + "/seed", S + "/seed"); shutil.copytree(BASE + "/home", S + "/home", symlinks=True)
# the seed gets richer csv headers (synthetic): names only, no rows
for f, h in (("vehicle-parts.csv", "date,part,vehicle,cost,note,event ID"), ("vehicle-maintenance.csv", "date,work,vehicle,cost,note,event ID")):
    Path(S + "/seed/clo/" + f).write_text(h + "\n", encoding="utf-8")
# own paths in every small text file (config, last-good config, recorder script)
for root_, _, files in os.walk(S + "/home"):
    for f in files:
        p = os.path.join(root_, f)
        if ".sqlite" in f or os.path.getsize(p) > 2_000_000 or "node_modules" in p: continue
        try: t = Path(p).read_text(encoding="utf-8")
        except Exception: continue
        if "scratch57-m1" in t: Path(p).write_text(t.replace("scratch57-m1", "scratch58-" + VER), encoding="utf-8")
# a clean start: no gateway log, no store, no sessions, no memory, state folders from the seed
for p in (S + "/gw.log", S + "/gw.pid", S + "/alerts-recorded.txt"):
    if os.path.exists(p): os.remove(p)
shutil.rmtree(L + "/bus", ignore_errors=True); os.makedirs(L + "/bus")
shutil.rmtree(L + "/state/agents/solo", ignore_errors=True); shutil.rmtree(W + "/solo", ignore_errors=True)
for a in ("coo", "cos", "cho", "cfo", "clo"):
    shutil.rmtree(W + "/%s/state" % a, ignore_errors=True); shutil.copytree(S + "/seed/" + a, W + "/%s/state" % a); shutil.rmtree(W + "/%s/memory" % a, ignore_errors=True); os.makedirs(W + "/%s/memory" % a)
    for q in Path(L + "/state/agents/%s/agent" % a).glob("openclaw-agent.sqlite*") if os.path.isdir(L + "/state/agents/%s/agent" % a) else []: q.unlink()
# the plugin: this repo's bus code (never the tests)
ext = L + "/state/extensions/event-bus"; keep = ext + "/node_modules"
for x in os.listdir(ext):
    if x != "node_modules":
        p = os.path.join(ext, x); shutil.rmtree(p) if os.path.isdir(p) else os.remove(p)
for x in ("index.js", "openclaw.plugin.json", "package.json", "reactions.default.json"): shutil.copy(REPO + "/bus/" + x, ext + "/" + x)
shutil.copytree(REPO + "/bus/src", ext + "/src")
# config
cp = L + "/state/openclaw.json"; c = json.loads(Path(cp).read_text(encoding="utf-8"))
c.setdefault("gateway", {})["port"] = PORT
# reactions: quiet hours off in scratch; b and c: the one agent writes every proposal
rx = json.loads(Path(REPO + "/bus/reactions.default.json").read_text(encoding="utf-8")); rx["quiet"] = ["00:00", "00:00"]
if VER != "a":
    for k in rx["alerts"]: rx["alerts"][k]["wake"] = "coo"
Path(L + "/bus/reactions.json").write_text(json.dumps(rx, indent=2) + "\n", encoding="utf-8")
if VER == "a":
    # the instruction files of handover 57 step 2, kept in versions/a with the ONE change step 1 makes necessary (see versions/a/CHANGES.md)
    for a in ("coo", "cos", "cho", "cfo", "clo"): shutil.copy(REPO + "/versions/a/AGENTS.%s.md" % a, W + "/%s/AGENTS.md" % a)
elif VER == "b":
    ag = c["agents"]["entries"]; one = ag["coo"]
    for k in [k for k in ag if k not in ("main", "coo")]: del ag[k]
    one["workspace"] = W; one["identity"] = {"name": "LifeOS", "emoji": ":house:"}
    c["tools"]["agentToAgent"] = {"enabled": False, "allow": []}
    for f in ("IDENTITY.md", "SOUL.md", "USER.md"):   # the identity files every agent workspace has, so the host does not start its first-run questions
        if os.path.exists(W + "/coo/" + f): shutil.copy(W + "/coo/" + f, W + "/" + f)
    Path(W + "/AGENTS.md").write_text(Path(REPO + "/versions/INSTRUCTIONS-ONE.md").read_text(encoding="utf-8"), encoding="utf-8")
    for a in ("cos", "cho", "cfo", "clo", "coo"):
        p = W + "/%s/AGENTS.md" % a
        if os.path.exists(p): os.remove(p)
Path(cp).write_text(json.dumps(c, indent=2) + "\n", encoding="utf-8")
shutil.copy(cp, cp + ".last-good")
print("built", S, "port", PORT, "version", VER)
