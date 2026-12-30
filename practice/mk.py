#!/usr/bin/env python3
"""mk.py : builds the scratch copy ~/scratch66 (or ~/scratch66-N). SCRATCH ONLY; reads nothing from the live system.
The state files are the synthetic seed of handover 57 (~/scratch57-m1/seed, only copied from), plus richer csv headers, plus the topic definitions of app/topics
(each gets its file and its line in the owner's topic index when the seed does not have it). Reactions: quiet hours off, the one agent writes every proposal."""
import json, os, shutil, sys
from pathlib import Path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
BASE = H + "/scratch57-m1/seed"; S = SCRATCH; L = S + "/home/loop1"
assert os.path.isdir(BASE) and S.startswith(H + "/scratch66")
if os.path.exists(S): shutil.rmtree(S)
os.makedirs(L + "/bus"); os.makedirs(S + "/home/bin")
shutil.copytree(BASE, S + "/seed")
for f, h in (("vehicle-parts.csv", "date,part,vehicle,cost,note,event ID"), ("vehicle-maintenance.csv", "date,work,vehicle,cost,note,event ID")):
    Path(S + "/seed/clo/" + f).write_text(h + "\n", encoding="utf-8")
subprocess.run(["node", REPO + "/app/seed-topics.mjs", S + "/seed"], check=True)
# the invented data of the old requests is in kg: his standard here too (handover 66; the units themselves are tested in back.mjs units, with pounds)
Path(S + "/seed/coo/settings.md").write_text("# settings\n" + "".join("2026-12-01 | unit | %s | %s | seed\n" % x for x in (("body weight", "kg"), ("gym weight", "kg"), ("distance", "km"), ("body length", "cm"))), encoding="utf-8")
rec = Path(S + "/home/bin/notify-recorder.sh"); rec.write_text('#!/bin/sh\nprintf \'%%s | %%s\\n\' "$1" "$2" >> "%s/alerts-recorded.txt"\n' % S, encoding="utf-8"); rec.chmod(0o700)
rx = json.loads(Path(REPO + "/bus/reactions.default.json").read_text(encoding="utf-8")); rx["quiet"] = ["00:00", "00:00"]
for k in rx["alerts"]: rx["alerts"][k]["wake"] = "coo"
Path(L + "/bus/reactions.json").write_text(json.dumps(rx, indent=2) + "\n", encoding="utf-8")
Scratch().reset()
print("built", S)
