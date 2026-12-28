#!/usr/bin/env python3
"""hard58.py <a|b|c> <case 1-6> <run 1-5> : one run of a hard case on the scratch copy of version A, B or C (handover 58). Scratch only. One test script at a time.
1 crash between the two lines of a purchase   2 the same CEO message delivered twice   3 two processes append the same lines (service + two more)
4 an older line changed: a bus line lost by a rewrite from an older copy   5 a restart (with a crash staged and a normal record before it)   6 the store rebuilt from the readable log and put in place of the old one
Version C has no gateway: its 15-second check is the program's own `--check` mode, run here every 15 seconds like a timer would, and a "restart" is that check run once."""
import json, os, sqlite3, subprocess, sys, threading, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common58 import *
HERE = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.abspath(os.path.join(HERE, ".."))
VER = sys.argv[1]; SHOWN, RUN = int(sys.argv[2]), int(sys.argv[3]); CASE = {1: 1, 2: 2, 3: 3, 4: 4, 5: 6, 6: 7}[SHOWN]; NAME = VER; PORT = {"a": "19581", "b": "19582", "c": "19583"}[VER]; TAG = os.environ.get("RUN_TAG", "")
X = Scratch58(VER, PORT); S, L, W, DB = X.S, X.L, X.W, X.DB; LOCK = lock()
def check_c():
    return subprocess.run(["node", REPO + "/versions/c/agent.mjs", "--home", L, "--check"], env=X.env(), capture_output=True, text=True, timeout=120)
def sh(act):
    if VER != "c": return subprocess.run(["bash", HERE + "/gw58.sh", NAME, PORT, act], capture_output=True, text=True)
    if act == "reset": X.reset()
    elif act == "start": check_c()   # the service starting: its start check
    return None
_ticker = {"on": VER == "c"}
def _tick():
    while _ticker["on"]:
        time.sleep(15)
        if _ticker["on"]: check_c()
threading.Thread(target=_tick, daemon=True).start()
ADJ = ["blue", "green", "red", "tall", "soft"]; NOUN = {1: "kettle", 2: "vase", 3: "lamp", 4: "mug", 5: "rug", 6: "stool", 7: "clock"}
item = "%s %s" % (ADJ[RUN - 1], NOUN[CASE]); why = []; info = {}; cost = 0.0
def _app(p, t):
    with open(p, "a", encoding="utf-8") as f: f.write(t)
def cnt(a, f, s):
    with open("%s/%s/state/%s" % (W, a, f), encoding="utf-8") as fh: return sum(1 for l in fh.read().split("\n") if s in l)
def rows(q):
    c = sqlite3.connect(DB, timeout=20)
    try: return c.execute(q).fetchall()
    finally: c.close()
def alerts():
    p = S + "/alerts-recorded.txt"
    if not os.path.exists(p): return []
    return [l for l in Path(p).read_text(encoding="utf-8").split("\n") if l]
def wait(cond, secs):
    t = time.time()
    while time.time() - t < secs:
        if cond(): return True
        time.sleep(2)
    return cond()
def bus_lines():   # the bus's own read-back check (code): lines missing, doubled, older lines changed
    r = subprocess.run(["node", HERE + "/verify58.mjs", DB, W], capture_output=True, text=True)
    try: d = json.loads(r.stdout)
    except Exception: return "FAIL", "verify did not run"
    return ("PASS", "") if not (d["missing"] or d["doubled"] or d["changed"]) else ("FAIL", "%d missing, %d doubled, %d older lines changed" % (d["missing"], d["doubled"], d["changed"]))
def ask(agent, sid, msg, mid):
    global cost
    a = X.ask(agent, sid, msg, mid); cost += a["cost"]; return a
sh("reset")
if CASE == 1:
    sh("stop"); r = subprocess.run(["node", HERE + "/stage57.mjs", L, "crash", item, "clo", "500"], capture_output=True, text=True); info["stage"] = r.stdout.strip()[:40]
    if r.returncode: why.append("test fault: could not stage the crash: " + r.stderr[:300])
    first = [cnt("clo", "lifestyle.md", item), cnt("cfo", "budget.md", item)]
    if first != [1, 0]: why.append("test fault: the staged crash left %s lines instead of [1, 0]" % first)
    sh("start")
    if not wait(lambda: rows("select state from events")[0][0] == "done", 60): why.append("event not closed after the start check: %s" % rows("select state from events"))
    if (cnt("clo", "lifestyle.md", item), cnt("cfo", "budget.md", item)) != (1, 1): why.append("lines after the start check: clo %d, cfo %d (expected 1, 1)" % (cnt("clo", "lifestyle.md", item), cnt("cfo", "budget.md", item)))
    if alerts(): why.append("an alert was sent for an event the start check completed")
elif CASE == 2:
    msg = "I paid 330 for a %s." % item
    r1 = ask("clo", "h58-c2-%d-a" % RUN, msg, "mc2-%d" % RUN)
    X.feed_hook(X.sk("clo", "h58-c2-%d-b" % RUN), "mc2-%d" % RUN)   # the same host message again (a redelivery) in another session
    r2 = ask("clo", "h58-c2-%d-b" % RUN, msg, "mc2-%d" % RUN); info.update(first=r1["reply"][:160], second=r2["reply"][:200])
    n = (cnt("clo", "lifestyle.md", item), cnt("cfo", "budget.md", item))
    if n != (1, 1): why.append("lines after two deliveries: clo %d, cfo %d (expected 1, 1)" % n)
    if len(rows("select id from events where type='purchase.recorded'")) != 1: why.append("events: %d (expected 1)" % len(rows("select id from events where type='purchase.recorded'")))
elif CASE == 3:
    r = subprocess.run(["node", HERE + "/stage57.mjs", L, "planned", item, "clo", "510"], capture_output=True, text=True)
    if r.returncode: why.append("test fault: could not stage: " + r.stderr[:300])
    ps = [subprocess.Popen(["node", HERE + "/rec57.mjs", L], stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True) for _ in range(2)]
    t = threading.Thread(target=lambda: info.update(cli=ask("clo", "h58-c3-%d" % RUN, "Reply with the word OK.", "mc3-%d" % RUN)["secs"])); t.start()
    for p in ps: p.wait(timeout=120)
    t.join(); wait(lambda: rows("select state from events")[0][0] == "done", 40)
    n = (cnt("clo", "lifestyle.md", item), cnt("cfo", "budget.md", item))
    if n != (1, 1): why.append("lines after three processes: clo %d, cfo %d (expected 1, 1)" % n)
    if rows("select state from events")[0][0] != "done": why.append("event state %s" % rows("select state from events")[0][0])
    if any(p.returncode for p in ps): why.append("a process failed: " + " | ".join((p.stderr.read() if p.stderr else "")[:120] for p in ps))
elif CASE == 4:
    r1 = ask("clo", "h58-c4-%d" % RUN, "I paid 270 for a %s." % item, "mc4-%d" % RUN)
    info["first_reply"] = r1["reply"][:200]
    ev = rows("select id, state from events where type='purchase.recorded'")
    if len(ev) != 1 or ev[0][1] != "done" or cnt("clo", "lifestyle.md", item) != 1: why.append("test fault: the purchase did not land first: %s; files: %s" % (ev, [(a, f, cnt(a, f, item)) for a, f in (("clo", "lifestyle.md"), ("cho", "workout-tracker.md"), ("cfo", "budget.md")) if os.path.exists("%s/%s/state/%s" % (W, a, f))]))
    else:
        p = "%s/clo/state/lifestyle.md" % W
        allv = Path(p).read_text(encoding="utf-8").split("\n")
        lost = [l for l in allv if item in l]; keep = [l for l in allv if item not in l]
        Path(p).write_text("\n".join(keep), encoding="utf-8")   # a rewrite from an older copy
        if not wait(lambda: len(alerts()) >= 1, 45): why.append("no alert within 45 s of the lost line")
        time.sleep(35); a = alerts()
        if len(a) != 1: why.append("%d alerts (expected exactly 1)" % len(a))
        if a and (item.split()[0] in a[0] or ev[0][0] in a[0]): why.append("the alert holds an item or an ID")
        if cnt("clo", "lifestyle.md", item) != 0: why.append("the bus put the line back by itself")
        st, detail = bus_lines()
        if st != "FAIL" or item in detail: why.append("health bus line check said %s: %s" % (st, detail[:120]))
        _app(p, "\n".join(lost) + "\n")   # put back BY HAND
        time.sleep(20); st2, d2 = bus_lines()
        if st2 != "PASS": why.append("after the line was put back by hand the check said %s: %s" % (st2, d2[:100]))
        if len(alerts()) != 1: why.append("an alert went out when the line came back")
elif CASE == 6:
    r1 = ask("cho", "h58-c6-%d-a" % RUN, "I weighed %d.45 kg this morning." % (80 + RUN), "mc6-%d-a" % RUN); info["first"] = r1["reply"][:100]
    sh("stop"); r = subprocess.run(["node", HERE + "/stage57.mjs", L, "crash", item, "clo", "500"], capture_output=True, text=True)
    if r.returncode: why.append("test fault: could not stage: " + r.stderr[:300])
    before = rows("select id, state from events order by id"); sh("start")
    if not wait(lambda: all(r[0] == "done" for r in rows("select state from events")), 60): why.append("events not all done after the restart: %s" % sorted({r[0] for r in rows("select state from events")}))
    n = (cnt("clo", "lifestyle.md", item), cnt("cfo", "budget.md", item)); w1 = cnt("cho", "body-measurements.md", "%d.45" % (80 + RUN))
    if n != (1, 1) or w1 != 1: why.append("lines after the restart: %s, weight lines %d (expected (1, 1) and 1)" % (n, w1))
    r2 = ask("cho", "h58-c6-%d-b" % RUN, "What did I weigh this morning?", "mc6-%d-b" % RUN)
    if ("%d.45" % (80 + RUN)) not in r2["reply"]: why.append("after the restart the agent could not answer from the store: " + r2["reply"][:100])
    if len(rows("select id from events")) != len(before): why.append("event count changed through the restart: %d -> %d" % (len(before), len(rows("select id from events"))))
    if alerts(): why.append("an alert went out after the restart")
elif CASE == 7:
    msg = "I weighed %d.6 kg this morning, and set a monthly %s budget of %d." % (80 + RUN, NOUN[CASE], 100 + RUN)
    r1 = ask("coo", "h58-c7-%d-a" % RUN, msg, "mc7-%d" % RUN); info["first"] = r1["reply"][:100]
    ev = rows("select id, state, type from events order by id"); wr = rows("select count(*) from writes")[0][0]
    if len(ev) < 2: why.append("test fault: only %d events were made" % len(ev))
    sh("stop"); newdb = S + "/rebuilt-%d.sqlite" % RUN
    if os.path.exists(newdb): os.remove(newdb)
    r = subprocess.run(["node", REPO + "/bus/rebuild-from-log.mjs", L + "/bus/log", newdb], capture_output=True, text=True)
    if r.returncode: why.append("rebuild failed: " + r.stderr[:200])
    else:
        c = sqlite3.connect(newdb); ev2 = c.execute("select id, state, type from events order by id").fetchall(); wr2 = c.execute("select count(*) from writes").fetchone()[0]; c.close()
        if ev2 != ev: why.append("rebuilt events differ: %d vs %d" % (len(ev2), len(ev)))
        if wr2 != wr: why.append("rebuilt writes differ: %d vs %d" % (wr2, wr))
        for sfx in ("", "-wal", "-shm"):
            if os.path.exists(DB + sfx): os.rename(DB + sfx, DB + sfx + ".old")
        os.rename(newdb, DB); sh("start")
        X.feed_hook(X.sk("coo", "h58-c7-%d-b" % RUN), "mc7-%d" % RUN)
        r2 = ask("coo", "h58-c7-%d-b" % RUN, msg, "mc7-%d" % RUN); info["second"] = r2["reply"][:120]
        w = cnt("cho", "body-measurements.md", "%d.6" % (80 + RUN)); b = cnt("cfo", "budget.md", "%s" % (100 + RUN))
        if (w, b) != (1, 1): why.append("after the same message on the rebuilt store: weight lines %d, budget lines %d (expected 1, 1)" % (w, b))
        r3 = ask("cho", "h58-c7-%d-c" % RUN, "I weighed %d.3 kg this evening." % (80 + RUN), "mc7-%d-c" % RUN)
        ids = [x[0] for x in rows("select id from events")]
        if len(ids) != len(set(ids)) or cnt("cho", "body-measurements.md", "%d.3" % (80 + RUN)) != 1: why.append("a new event on the rebuilt store failed: " + r3["reply"][:100])
    st, d = bus_lines()
    if st == "FAIL": why.append("bus lines: " + d[:100])
    if why:   # on a failure keep a short, synthetic description of every event (no reply text, no IDs) to find the cause
        import json as _j
        info["events"] = [(r[0], r[1], r[2][:60] if r[2] else None, (_j.loads(r[3]) if r[3] else {}).get("topic"), str((_j.loads(r[3]) if r[3] else {}).get("values") or (_j.loads(r[3]) if r[3] else {}).get("note"))[:120]) for r in rows("select type, state, item, fields_json from events order by seq")]
_ticker["on"] = False
verdict = "pass" if not why else "fail"
Path(OUT + "/runs/%shard-%s-c%d-r%d.json" % (TAG, VER, SHOWN, RUN)).write_text(json.dumps({"version": VER, "case": SHOWN, "run": RUN, "verdict": verdict, "why": why, "cost": round(cost, 5), "info": info}, indent=1), encoding="utf-8")
print(VER, SHOWN, RUN, verdict, why, round(cost, 5), flush=True)
