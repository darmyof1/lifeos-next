#!/usr/bin/env python3
"""counts58.py : words and rules of the instruction text of each version, lines of code of version C (without the bus and the tests). Prints markdown."""
import os, re, sys
from pathlib import Path
R = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
words = lambda t: len(re.findall(r"\S+", t))
rules = lambda t: sum(1 for l in t.split("\n") if l.startswith("- ") or re.match(r"^\d+\. ", l))
a = [Path(R + "/versions/a/AGENTS.%s.md" % x).read_text(encoding="utf-8") for x in ("coo", "cos", "cho", "cfo", "clo")]
one = Path(R + "/versions/INSTRUCTIONS-ONE.md").read_text(encoding="utf-8"); c = "\n".join(l for l in one.split("\n") if "OpenClaw only" not in l)
code = Path(R + "/versions/c/agent.mjs").read_text(encoding="utf-8").split("\n"); loc = sum(1 for l in code if l.strip() and not l.strip().startswith("//"))
print("| version | instruction files | words | rules |\n|---|---|---|---|")
print("| A five agents | 5 | %d | %d |" % (sum(words(x) for x in a), sum(rules(x) for x in a)))
print("| B one agent | 1 | %d | %d |" % (words(one), rules(one)))
print("| C own program | 1 (B's file without OpenClaw lines) | %d | %d |" % (words(c), rules(c)))
print("\nLines of code to maintain, version C: %d (file lines %d; limit 700 without the bus and the tests)" % (loc, len(code)))
