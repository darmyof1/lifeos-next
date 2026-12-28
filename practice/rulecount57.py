#!/usr/bin/env python3
"""rulecount57.py : rule and word counts of the five agent files before and after step 2, and the rules that leave (by name). Reads the live agent files read-only IN MEMORY (instruction text only) and prints counts and rule NAMES only (markdown)."""
import os, re, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import rules2
from step2 import rule_name
H = os.path.expanduser("~")
rows, gone = [], {}
for a in rules2.ALL_FIVE:
    with open("%s/loop1/workspaces/%s/AGENTS.md" % (H, a), encoding="utf-8") as f: t = f.read()
    n = rules2.transform2(a, t)
    rl = lambda x: [l for l in x.split("\n") if l.startswith("- ")]
    before, after = rl(t), rl(n)
    ss = lambda x: sum("sessions_send" in l for l in x.split("\n"))
    rows.append("| %s | %d | %d | %d | %d | %d -> %d |" % (a.upper(), len(before), len(after), rules2.words(t), rules2.words(n), ss(t), ss(n)))
    kept = set(after)
    gone[a] = [rule_name(l) for l in before if l not in kept]
    gone[a + "+"] = [rule_name(l) for l in after if l not in set(before)]
print("| agent | rules before | rules after | words before | words after | rules naming sessions_send |\n|---|---|---|---|---|---|")
print("\n".join(rows)); print()
for a in rules2.ALL_FIVE:
    print("**%s leaves (%d):** %s\n" % (a.upper(), len(gone[a]), "; ".join(re.sub(r"\b[CUTWD][A-Z0-9]{8,11}\b", "<id>", x) for x in gone[a])))
    print("**%s gets (%d):** %s\n" % (a.upper(), len(gone[a + "+"]), "; ".join(gone[a + "+"])))
