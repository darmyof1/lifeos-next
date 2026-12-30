#!/usr/bin/env python3
"""import-questions.py [part] [of] : 20 questions with the REAL model on an imported INVENTED old folder (practice/oldfolder.mjs, 1200 ordinary lines more). The answers are
known from the files. Every question has its own conversation. Prints pass or fail; the answers go to ~/handover/h62/runs."""
import json, os, re, subprocess, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
part, of = int(sys.argv[1]), int(sys.argv[2]); D = H + "/scratch62-q%d" % part; TAG = os.environ.get("RUN_TAG", "")
shutil.rmtree(D, ignore_errors=True); os.makedirs(D)
node = lambda *a: subprocess.run(["node", "--no-warnings", *a], capture_output=True, text=True, check=True).stdout
truth = json.loads(node(REPO + "/practice/oldfolder.mjs", D + "/old", "1200")); node(REPO + "/app/import.mjs", "--from", D + "/old", "--home", D + "/home")
lines = [l.split(" | ") for l in Path(D + "/old/clo/state/lifestyle.md").read_text(encoding="utf-8").split("\n") if " | paid | " in l]
soap = [l for l in lines if l[1] == "soap" and l[0].startswith("2025-03")]; total = sum(int(l[3].split()[0]) for l in soap); coffee = truth["coffee"]; rope = max(l[0] for l in lines if l[1] == "rope")
gym = [l.split(" | ") for l in Path(D + "/old/cho/state/workouts.md").read_text(encoding="utf-8").split("\n") if l]; squats = max(l[0] for l in gym if l[1] == "squats"); rows = sum(1 for l in gym if l[1] == "rowing" and l[0].startswith("2025-01"))
def date(d):   # 2026-11-09 in the usual ways of writing it
    y, m, n = d.split("-"); mon = "January February March April May June July August September October November December".split()[int(m) - 1]
    return r"%s|%s\w* %d\b|\b%d(st|nd|rd|th)? (of )?%s" % (d, mon[:3], int(n), int(n), mon[:3])
num = lambda n: r"(?<![\d.])%s(?![\d]|\.\d*[1-9])" % (r"%s,?%03d" % (int(n) // 1000, int(n) % 1000) if n >= 1000 else r"%g" % n)
Q = [("How much did the board game cost?", num(1900)), ("What did I pay for the green ladder in the end?", num(4650)), ("How much was the accountant visit?", r"2,?750\.25"), ("What did the phone case cost?", num(18)),
     ("How much did I spend on coffee in total?", num(coffee)), ("How much did I spend on soap in March 2025?", num(total)), ("How much have I spent on café mugs altogether?", num(500)), ("How much did the patio umbrella cost me after the correction?", num(3000)),
     ("When did I last have left knee pain, and what was the note?", date("2026-11-09")), ("When was the last time I did squats?", date(squats)), ("When did I last buy rope?", date(rope)), ("What is my current weekly grocery budget?", num(4500)),
     ("How many times did I do rowing in January 2025?", r"(?<!\d)%d(?!\d)|\b%s\b" % (rows, "zero one two three four five six seven eight nine ten eleven twelve".split()[rows] if rows < 13 else "x")), ("When is the piano tuner coming?", date("2027-01-08") + "|tomorrow"), ("When is my dentist appointment in November 2026?", date("2026-11-12")),
     ("What should I use on the squeaking garden gate?", r"graphite"), ("Which cabin did I want to rent in Jarabacoa?", r"blue cabin"), ("What does the bank do on Fridays?", r"clos\w+ early|early"), ("What was my weight on December 1st 2026?", r"81\.7"), ("Where was my long evening walk on November 4th 2026 supposed to end?", r"lighthouse")]
assert len(Q) == 20
s = Scratch(); s.S = D; s.L = D + "/home"; os.makedirs(D + "/home/bin", exist_ok=True); out = []
for i, (q, want) in enumerate(Q):
    if i % of != part: continue
    r = s.ask("coo", "q%d" % i, q, "q-%s%d" % (TAG, i)); ok = bool(re.search(want, r["reply"], re.I)) and not r.get("error"); out.append({"n": i + 1, "q": q, "ok": ok, "want": want, "reply": r["reply"], "tools": r["tools"], "cost": r["cost"], "error": r.get("error")}); print(i + 1, "pass" if ok else "FAIL", q, "" if ok else "| wanted " + want + " | got " + r["reply"][:300] + str(r.get("error") or ""), flush=True)
Path(fresh(OUT + "/runs/import-questions-%s%d.json" % (TAG, part))).write_text(json.dumps(out, indent=1), encoding="utf-8")
if all(x["ok"] for x in out): shutil.rmtree(D)
