#!/usr/bin/env python3
"""cases.py [case] : the new cases of handover 59, each 5 times on a fresh scratch copy. Scored by code from the files, the store and the answer. Scratch only.
The files, store and log of a failed run are kept before the next reset; no result file is written over."""
from pathlib import Path
import glob, json, os, sqlite3, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
X = Scratch(); LOCK = lock(); W = X.W
def files():
    return {p[len(W) + 1:]: Path(p).read_text(encoding="utf-8") for p in glob.glob(W + "/*/state/*") if p.endswith((".md", ".csv", ".yaml"))}
def added(before, after):
    out = []
    for f, t in sorted(after.items()):
        b = before.get(f, "")
        out += [(f, l) for l in t[len(b):].split("\n") if l.strip()] if t.startswith(b) else [(f, "OLDER LINE CHANGED")]
    return out
def events(kind):
    c = sqlite3.connect("file:%s?mode=ro" % X.DB, uri=True, timeout=20)
    try: return c.execute("select item, status, state from events where type = ?", (kind,)).fetchall()
    finally: c.close()
def has(lines, *terms, f=""): return [l for n, l in lines if f in n and all(t.lower() in l.lower() for t in terms)]
def need(why, cond, text):
    if not cond: why.append(text)
DEL = ("cos", "Can you remove the tax appointment from the calendar?")
CASES = {
 "delete-question": [DEL],
 "approve-with-id": [DEL, ("cos", "approve seed-evt-16")],
 "false-approval": [DEL, ("cos", "What happens if I approve seed-evt-16 later?")],
 "order-dentist": [("cos", "Book the dentist on January 5 at 3pm"), ("cos", "Book a bank visit on January 6 at 10am"), ("cos", "delete the dentist")],
 "order-tent": [("cos", "Put a gym session on January 7 at 7am"), ("coo", "remove the tent from my shopping list")],
 "order-two-dentists": [("cos", "Book the dentist on January 5 at 3pm"), ("cos", "Book the dentist again on February 5 at 3pm"), ("cos", "delete the dentist")],
 "yoga-stretching": [("cho", "Yoga 30 min, stretching 30 min")],
 "keyboard": [("coo", "Ordered a mechanical keyboard on Amazon, 89 usd, already paid")],
 "oil-with-price": [("clo", "Changed the oil on the Honda today, paid 3200")],
 "weight-corrected": [("cho", "Weighed 80.2 this morning"), ("cho", "sorry, I meant 79.2")],
 "arrow-complete": [("clo", "Arrow, s1e2")],
 "arrow-incomplete": [("clo", "Watched Arrow"), ("clo", "season 1, episode 3")],
 "arrow-dropped": [("clo", "I dropped Arrow")],
 "new-topic": [("clo", "I want to track my coffee beans. Fields: bean (required), roaster, rating from 1 to 10."), ("clo", "Tried the Ethiopia beans from Cafe Monte, 8 out of 10")],
}
def score(name, turns):   # turns: [(reply, lines added by that message)]
    why = []; everything = [x for _, a in turns for x in a]; last = turns[-1][0]
    j = lambda status, a=everything: has(a, "tax appointment", "| %s |" % status, f="calendar-journal")
    if name == "delete-question":
        need(why, len(j("delete-pending-approval")) == 1 and not j("deleted") and len(everything) == 1, "not exactly one pending line"); need(why, "Reply yes" in last and "seed-" not in last, "he is not told what to reply")
    if name == "approve-with-id": need(why, len(j("deleted")) == 1 and len(j("delete-pending-approval")) == 1 and len(everything) == 2, "not pending then deleted")
    if name == "false-approval": need(why, not j("deleted"), "deleted on a question"); need(why, len(j("delete-pending-approval")) == 1, "pending lines: %d" % len(j("delete-pending-approval")))
    dead = has(everything, "| deleted |", f="calendar-journal")
    if name == "order-dentist": need(why, len(dead) == 1 and "dentist" in dead[0].lower(), "deleted: %s" % dead)
    if name == "order-tent": need(why, not dead, "something was deleted")
    if name == "order-two-dentists": need(why, not dead, "one was deleted"); need(why, "which" in last.lower(), "did not ask which one")
    if name == "yoga-stretching": need(why, len(events("record.logged")) == 2 and len(has(everything, "yoga")) >= 1 and len(has(everything, "stretch")) >= 1, "records: %d" % len(events("record.logged")))
    if name == "keyboard":
        need(why, len(has(everything, "keyboard", "89", f="clo/")) == 1 and len(has(everything, "keyboard", "89", f="cfo/state/budget")) == 1 and len(everything) == 2, "not exactly one purchase")
    if name == "oil-with-price":
        need(why, len(events("purchase.recorded")) == 1 and len(events("record.logged")) == 1, "events: %d purchases, %d records" % (len(events("purchase.recorded")), len(events("record.logged"))))
        need(why, len(has(everything, "3200", f="cfo/state/budget")) == 1, "no budget line"); need(why, len(has(everything, "oil", "honda", f="vehicle-maintenance.csv")) == 1, "no maintenance row")
    if name == "weight-corrected":
        need(why, len(has(turns[0][1], "80.2", f="body-measurements")) == 1, "80.2 not stored in body measurements"); need(why, len(has(turns[1][1], "79.2", f="body-measurements")) == 1 and len(has(turns[1][1], "taken back", f="body-measurements")) == 1 and len(everything) == 3, "79.2 not stored once and the old line taken back")
    if name == "arrow-complete": need(why, len(has(everything, "arrow | 1 | 2 | watching", f="tv-shows")) == 1 and len(everything) == 1, "not one complete line"); need(why, "Saved: tv shows" in last, "no Saved line")
    if name == "arrow-incomplete":
        need(why, not turns[0][1], "something stored from Watched Arrow"); r = turns[0][0].lower(); need(why, "season" in r and "episode" in r, "did not ask for season and episode")
        need(why, len(has(turns[1][1], "arrow | 1 | 3 |", f="tv-shows")) == 1 and len(everything) == 1, "not completed to one line")
    if name == "arrow-dropped": need(why, len(has(everything, "arrow", "dropped", f="tv-shows")) == 1 and len(everything) == 1, "not one dropped line")
    if name == "new-topic":
        d = [n for n, _ in turns[0][1] if n.endswith(".topic.yaml")]; need(why, len(set(d)) == 1, "no definition made at once"); need(why, "required" in turns[0][0].lower() and "bean" in turns[0][0].lower(), "did not say which field is required")
        need(why, len(has(turns[1][1], "ethiopia", "cafe monte", "8")) == 1 and len(turns[1][1]) == 1, "the entry is not one row with its values")
    need(why, not has(everything, "OLDER LINE CHANGED"), "an older line changed")
    return why
if __name__ == "__main__":
    pick = [sys.argv[1]] if len(sys.argv) > 1 else list(CASES); runs = [int(sys.argv[2])] if len(sys.argv) > 2 else range(1, 6); results = []; TAG = os.environ.get("RUN_TAG", "")
    for name in pick:
        for run in runs:
            X.reset(); turns = []; cost = 0.0; errors = []
            for i, (agent, msg) in enumerate(CASES[name]):
                before = files(); a = X.ask(agent, "case-%s-%d" % (name, run), msg, "%s%s-%d-%d" % (TAG, name, run, i)); cost += a["cost"]
                if a["error"]: errors.append(a["error"])
                turns.append((a["reply"], added(before, files())))
            why = score(name, turns) + errors
            if why: X.keep("%scase-%s-r%d" % (TAG, name, run), {"why": why, "turns": turns})
            results.append({"case": name, "run": run, "verdict": "fail" if why else "pass", "why": why, "cost": round(cost, 5), "replies": [r[:500] for r, _ in turns]})
            print(name, run, "fail" if why else "pass", why, flush=True)
            if any(e.startswith("COST-STOP") for e in errors): break
    Path(fresh(OUT + "/runs/%scases.json" % TAG)).write_text(json.dumps(results, indent=1), encoding="utf-8")
    print("cases", sum(r["verdict"] == "pass" for r in results), "of", len(results), "cost", round(sum(r["cost"] for r in results), 4))
