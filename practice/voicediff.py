#!/usr/bin/env python3
"""voicediff.py <round tag> : the 40 requests with the voices (each in its channel), all in inbox, and without voices: score, speed, cost, ideas, and which saved lines differ (IDs and clock times cut)."""
import json, os, re, statistics as st, sys
from pathlib import Path
O = os.path.expanduser("~/handover/h63/runs/"); t = sys.argv[1]
def norm(l): return re.sub(r"\s+", " ", re.sub(r"\b(bus|run|seed)[-:]\S+|\bmsg:\S+|\b\d\d:\d\d\b|-\d{8}-\d{4}", "#", l)).lower().strip()
def loose(l): return re.sub(r"[^a-z0-9|]+", "", l)
R = {}
for k in ("", "inbox", "novoice"):
    f = O + "%s%s%sscored-r1.json" % (k, t, "-" if k else "")
    if not os.path.exists(f): continue
    r = json.loads(Path(f).read_text(encoding="utf-8"))["results"]; R[k or "channels"] = {x["n"]: x for x in r}; s = sorted(x["secs"] for x in r)
    print("%-9s %d of %d | seconds: middle %.1f, highest %.1f | USD per request: mean %.5f, middle %.5f | ideas %s" % (k or "channels", sum(x["verdict"] == "pass" for x in r), len(r), st.median(s), s[-1], st.mean(x["cost"] for x in r), st.median(x["cost"] for x in r), [(x["n"], x["idea"][0], x["idea"][1]) for x in r if x["idea"][0]]))
if "novoice" in R:
    for a in ("channels", "inbox"):
        same = 0
        for n, x in R[a].items():
            u, v = [sorted((f, norm(l)) for f, ls in z["added"].items() for l in ls) for z in (x, R["novoice"][n])]
            if u == v: same += 1
            else: print(" %s %d: %s\n   with    %s\n   without %s" % (a, n, x["message"][:80], [z for z in u if z not in v], [z for z in v if z not in u]))
        print(a, "same saved lines as without voices:", same, "of", len(R[a]))
