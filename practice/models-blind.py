#!/usr/bin/env python3
"""models-blind.py : handover 69, marking without knowing the model.
  hide <folder>   mixes the conversations, gives each a code; blind.json (no model, no cost, no seconds) and key.json (not to be opened before all is marked)
  show <folder> <case> [first last]   prints the hidden conversations of one case, with what code sees
  count <folder>  after marking: puts marks.json and key.json together, prints the table"""
import json, random, re, sys, statistics as st
from pathlib import Path
what, O = sys.argv[1], Path(sys.argv[2])
load = lambda n: json.loads((O / n).read_text(encoding="utf-8")); raw = lambda: [json.loads(l) for l in (O / "raw.jsonl").read_text(encoding="utf-8").splitlines() if l]
save = lambda n, v: (O / n).write_text(json.dumps(v, ensure_ascii=False, indent=1), encoding="utf-8")
def seen(m):   # what code can see: the saved records, their amount, currency, unit, date; doubled; a "Saved" line without a record
    e = [x for x in m["events"] if x["type"] != "alert.raised"]; out = []
    for x in e:
        f = {k: v for k, v in x["fields"].items() if v not in (None, False, "") and not k.startswith("_") and k not in ("owner_given", "said", "file", "columns", "data")}
        out.append("%s [%s] %s%s %s" % (x["type"], x["item"], x["status"] or "", "" if x["state"] == "done" else " STATE=" + x["state"], json.dumps(f, ensure_ascii=False)))
    out += ["LINE " + l for l in m["added"] if re.search(r"taken back|deleted|moved|corrected|cancel|pending", l, re.I)]
    k = [(x["type"], x["item"].lower() if x["item"] else "", json.dumps(x["fields"].get("amount"))) for x in e if x["state"] == "done"]; flags = []
    if len(k) != len(set(k)): flags.append("DOUBLED?")
    if any(l.startswith("Saved") for l in m["saved"]) and not k: flags.append("SAVED LINE WITHOUT A RECORD")
    if k and not m["saved"]: flags.append("RECORD WITHOUT A LINE")
    if re.search(r"\bbus-\d|seed-|\b(?:CCO|CLO|CHO|COO|CFO) - ", m["reply"]): flags.append("CODE NAME IN THE ANSWER")
    if m["error"]: flags.append("ERROR " + str(m["error"]))
    return out, flags
if what == "hide":
    r = raw(); random.SystemRandom().shuffle(r); blind, key = [], {}
    for i, x in enumerate(r):
        c = "c%03d" % (i + 1); key[c] = {k: x[k] for k in ("set", "id", "run", "arm")}
        blind.append({"code": c, "case": x["id"], "messages": [dict(zip(("n", "channel", "text", "reply", "records", "flags"), (m["n"], m["channel"], m["text"], m["reply"], *seen(m)))) for m in x["messages"]]})
    save("blind.json", blind); save("key.json", key); print(len(blind), "conversations hidden")
if what == "show":
    lo, hi = (int(sys.argv[4]), int(sys.argv[5])) if len(sys.argv) > 5 else (1, 99); first, groups = True, {}
    for b in load("blind.json"):
        if b["case"] != sys.argv[3]: continue
        ms = [m for m in b["messages"] if lo <= m["n"] <= hi]
        if first: print("#### %s: %s" % (b["case"], " / ".join(m["text"] for m in ms))); first = False
        t = "\n".join(" %d> %s%s%s" % (m["n"], m["reply"].replace("\n", " // "), "".join("\n     = " + x for x in m["records"]), "  !! " + ", ".join(m["flags"]) if m["flags"] else "") for m in ms); t = re.sub(r"(run: msg:q\d+ \| )?event: bus-\d+-\d+", "", t); groups.setdefault(t, []).append(b["code"])
    for t, c in groups.items(): print("--", " ".join(c)); print(t)
if what == "count":
    key, marks = load("key.json"), load("marks.json"); by = {}
    codes = {(v["set"], v["id"], v["run"], v["arm"]): c for c, v in key.items()}
    for x in raw():
        a = by.setdefault(x["arm"], {"n": 0, "secs": [], "cost": 0, "SERIOUS": 0, "ANNOYING": 0, "STYLE": 0, "set": {}})
        for m in x["messages"]:
            a["n"] += 1; a["secs"].append(m["secs"]); a["cost"] += m["cost"]; s = a["set"].setdefault(x["set"], [0, 0, 0, 0]); s[0] += 1
            k = marks.get("%s.%d" % (codes[(x["set"], x["id"], x["run"], x["arm"])], m["n"]))
            if k: a[k[0]] += 1; s[1 + ("SERIOUS", "ANNOYING", "STYLE").index(k[0])] += 1
    for arm, a in sorted(by.items()):
        n = a["n"]; print("%-3s %d messages; serious %d, annoying %d, style %d; serious+annoying per 100: %.1f; middle %.1f s, slowest %.1f s; per message %.5f USD, month (1500) %.2f USD; by set (n, serious, annoying, style) %s" % (arm, n, a["SERIOUS"], a["ANNOYING"], a["STYLE"], 100 * (a["SERIOUS"] + a["ANNOYING"]) / n, st.median(a["secs"]), max(a["secs"]), a["cost"] / n, 1500 * a["cost"] / n, a["set"]))
