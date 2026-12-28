#!/usr/bin/env python3
"""report58.py [tag] : tables of handover 58 from the result files ~/handover/h58/runs/<tag><version>-scored-r<N>.json and <tag>hard-<version>-c<case>-r<run>.json. Prints markdown.
Per version: right of 120 and of the first run of 40, per repeat, hard cases, seconds (middle, slowest), USD per request, model calls, and every failed request with its reason text."""
import glob, json, os, statistics, sys
from pathlib import Path
R = os.path.expanduser("~/handover/h58/runs"); TAG = sys.argv[1] if len(sys.argv) > 1 else ""
V = {"a": "A five agents", "b": "B one agent (OpenClaw)", "c": "C own program"}
load = lambda p: json.loads(Path(p).read_text(encoding="utf-8"))
sc = {v: {} for v in V}
for v in V:
    for p in sorted(glob.glob("%s/%s%s-scored-r*.json" % (R, TAG, v))): sc[v][load(p)["repeat"]] = load(p)["results"]
print("| version | right of 120 | first run of 40 | repeat 2 | repeat 3 | seconds middle / slowest | USD per request | model calls per request |\n|---|---|---|---|---|---|---|---|")
for v, name in V.items():
    reps = sc[v]; allr = [x for r in reps.values() for x in r]
    if not allr: print("| %s | (none) |||||||" % name); continue
    ok = lambda r: sum(1 for x in r if x["verdict"] == "pass")
    secs = [x["secs"] for x in allr]; cost = [x["cost"] for x in allr]; calls = [x.get("calls", 0) for x in allr]
    print("| %s | %d of %d | %s | %s | %s | %.1f / %.1f | %.4f | %.1f |" % (name, ok(allr), len(allr), *("%d of %d" % (ok(reps[k]), len(reps[k])) if k in reps else "-" for k in (1, 2, 3)), statistics.median(secs), max(secs), statistics.mean(cost), statistics.mean(calls)))
print("\n| hard case | " + " | ".join(V.values()) + " |\n|---|---|---|---|")
names = {1: "crash in the middle", 2: "same message twice", 3: "two processes", 4: "an older line changed", 5: "restart", 6: "rebuild from the readable log"}
hard = {v: {} for v in V}
for p in glob.glob("%s/%shard-*-c*-r*.json" % (R, TAG)):
    d = load(p); hard[d["version"]].setdefault(d["case"], []).append(d)
for c, n in names.items():
    print("| %d %s | " % (c, n) + " | ".join(("%d of %d" % (sum(1 for d in hard[v].get(c, []) if d["verdict"] == "pass"), len(hard[v].get(c, [])))) for v in V) + " |")
print("\nFailed requests:")
for v, name in V.items():
    for k, r in sorted(sc[v].items()):
        for x in r:
            if x["verdict"] != "pass": print("- %s repeat %d request %d (%s): %s" % (name, k, x["n"], x["agent"], "; ".join(x["why"])[:200]))
print("\nFailed hard cases:")
for v in V:
    for c, ds in sorted(hard[v].items()):
        for d in ds:
            if d["verdict"] != "pass": print("- %s case %d run %d: %s" % (V[v], c, d["run"], "; ".join(d["why"])[:200]))
