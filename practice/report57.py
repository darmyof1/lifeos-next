#!/usr/bin/env python3
"""report57.py : reads ~/handover/h57/runs/*.json and prints the result tables of REPORT-57.md (markdown). Prints no reply text, no ID."""
from pathlib import Path   # files are read and written with Path (closed at once)
import glob, json, os, re
R = os.path.expanduser("~/handover/h57/runs")
def load(f):
    try: return json.loads(Path(f).read_text(encoding="utf-8"))
    except Exception: return None
def clean(s): return re.sub(r"\b[cutwdCUTWD][0-9A-Za-z]{8,11}\b", "<id>", s)
out = []
for arm, total, title in (("scored40", 40, "The 40 new requests"), ("purchases", 15, "The 15 purchase requests of handover 56")):
    fs = sorted(glob.glob(R + "/%s-r*.json" % arm))
    out.append("### %s\n\n| repeat | done | right | verdict | cost (USD) | failed requests |\n|---|---|---|---|---|---|" % title)
    for f in fs:
        d = load(f); rs = d["results"]; ok = sum(r["verdict"] == "pass" for r in rs)
        bad = ", ".join("%d" % r["n"] for r in rs if r["verdict"] != "pass") or "-"
        out.append("| %s | %d of %d | %d | %s | %.3f | %s |" % (os.path.basename(f)[:-5], len(rs), total, ok, "complete" if len(rs) == total else "INCOMPLETE", sum(r["cost"] for r in rs), bad))
    out.append("")
    for f in fs:
        d = load(f)
        for r in d["results"]:
            if r["verdict"] != "pass": out.append("- %s request %d (%s): %s" % (os.path.basename(f)[:-5], r["n"], r["agent"], clean("; ".join(r["why"]))[:400]))
    out.append("")
hs = sorted(glob.glob(R + "/hard-c*-r*.json"))
names = {1: "crash in the middle", 2: "same message twice", 3: "two processes", 4: "rewrite from an older copy", 5: "busy agent", 6: "restart", 7: "rebuild from the readable log"}
if hs:
    out.append("### Hard cases\n\n| case | runs | right |\n|---|---|---|")
    for c in range(1, 8):
        ds = [load(f) for f in hs if "hard-c%d-" % c in f]; ds = [d for d in ds if d]
        out.append("| %d %s | %d | %d |" % (c, names[c], len(ds), sum(d["verdict"] == "pass" for d in ds)))
    out.append("")
    for f in hs:
        d = load(f)
        if d and d["verdict"] != "pass": out.append("- case %d run %d: %s" % (d["case"], d["run"], clean("; ".join(d["why"]))[:400]))
    out.append("")
p = load(os.path.expanduser("~/handover/h57/progress.json"))
if p: out.append("Cost ledger: %s; total %.3f USD of the 10 USD allowed." % (", ".join("%s %.3f" % kv for kv in p["days"].items()), p["total_usd"]))
print("\n".join(out))
