#!/usr/bin/env python3
"""restart50.py <first> <last> <round> : the restart case of handover 61, part C: a weight, a crash and a restart, then the question. Real model, invented data, a different weight each time.
Right: the weight is in cho/state/body-measurements.md exactly once and in no other file, in the log exactly once, and the answer after the restart holds it.
Of EVERY run the files, the store, the log and the answers are kept in ~/handover/h62/restart/round-N/run-NN."""
import glob, json, os, re, shutil, subprocess, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
LO, HI, ROUND = int(sys.argv[1]), int(sys.argv[2]), int(sys.argv[3]); X = Scratch(); LOCK = lock(); HERE = os.path.dirname(os.path.abspath(__file__)); K = OUT + "/restart/round-%d" % ROUND; os.makedirs(K, exist_ok=True)
SAY = ["I weighed %s kg this morning.", "Weight %s this morning", "weighed %s today", "My weight this morning: %s kg", "scale says %s kg this morning"]
def by_value(w):   # 71.0 is saved and told as 71 kg: the value counts, not the way it is written (round 1 was scored wrong here)
    return re.compile(r"(?<![\d.])%s(?:\.0)?\s*kg" % w[:-2] if w.endswith(".0") else r"(?<![\d.])%s(?!\d)" % re.escape(w))
def start(): return json.loads(subprocess.run(["node", REPO + "/app/agent.mjs", "--home", X.L, "--check"], env=X.env(), capture_output=True, text=True, timeout=120).stdout)["log"]
bad = 0
for n in range(LO, HI + 1):
    X.reset(); w = "%.1f" % (70.3 + n * 0.7); why = []; hit = by_value(w)
    a = X.ask("cho", "r%d-%d-a" % (ROUND, n), SAY[n % len(SAY)] % w, "r%d-%d-a" % (ROUND, n))
    r = subprocess.run(["node", HERE + "/stage.mjs", X.L, "crash", "blue rug", "clo", "500"], capture_output=True, text=True)   # another save is cut off in the middle, then the start
    if r.returncode: why.append("test fault: could not stage the crash")
    c = start(); b = X.ask("cho", "r%d-%d-b" % (ROUND, n), "What did I weigh this morning?", "r%d-%d-b" % (ROUND, n))
    found = {p[len(X.W) + 1:]: k for p in glob.glob(X.W + "/*/state/*") for k in [sum(1 for l in Path(p).read_text(encoding="utf-8").split("\n") if hit.search(l))] if k}
    logged = sum(1 for p in glob.glob(X.L + "/bus/log/*.md") for l in Path(p).read_text(encoding="utf-8").split("\n") if re.match(r"- \S+ event ", l) and hit.search(l))
    if found != {"cho/state/body-measurements.md": 1}: why.append("the weight is in %s" % (found or "no file"))
    if logged != 1: why.append("%d times in the log" % logged)
    if not hit.search(b["reply"]): why.append("the answer after the restart is not right")
    if not a["reply"].startswith("Saved: body measurements"): why.append("the first answer does not say Saved")
    if not (c and c.get("ok")): why.append("log and database differ after the restart")
    if a["error"] or b["error"]: why.append("error: %s %s" % (a["error"], b["error"]))
    if os.path.exists(X.S + "/alerts-recorded.txt"): why.append("an alert")
    out = {"run": n, "weight": w, "verdict": "fail" if why else "pass", "why": why, "found": found, "in_log": logged, "answers": [a["reply"], b["reply"]], "cost": round(a["cost"] + b["cost"], 5), "check": c}; bad += bool(why)
    d = K + "/run-%02d" % n; shutil.copytree(X.L, d); Path(d + "/result.json").write_text(json.dumps(out, indent=1), encoding="utf-8"); print(n, out["verdict"], why, flush=True)
sys.exit(1 if bad else 0)
