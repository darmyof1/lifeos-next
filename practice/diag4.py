#!/usr/bin/env python3
"""diag4.py (a copy of hard57.py for the cause of hard case 4 repeat 3; separate scratch copy c4, 30 runs, full evidence on every run)
hard57.py <case 1-7> <run 1-5> : one run of a hard case on the scratch copy with bus step 2 installed (handover 57). Scratch only. One test script at a time.
1 crash between the two lines of a purchase   2 the same CEO message delivered twice   3 two processes append the same lines (gateway + two more)
4 a bus line lost by a rewrite from an older copy   5 a busy agent (the CoS is in a long run when the bus needs it)
6 a gateway restart (with a crash staged and a normal record before it)   7 the store rebuilt from the readable log and put in place of the old one"""
from pathlib import Path   # files are read and written with Path (closed at once)
import json, os, sqlite3, subprocess, sys, threading, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common57 import *
HERE = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
CASE, RUN = int(sys.argv[1]), int(sys.argv[2]); NAME = os.environ.get("SCR", "c4"); PORT = os.environ.get("PORT", "19581"); TAG = os.environ.get("RUN_TAG", "")
X = Scratch(NAME, PORT); S, L, W, DB = X.S, X.L, X.W, X.DB; LOCK = lock()
sh = lambda *a: subprocess.run(["bash", HERE + "/gw57.sh", NAME, PORT] + list(a), capture_output=True, text=True)
ADJ = "blue green red tall soft warm cold small large plain round flat deep thin thick quiet loud smooth rough dark bright old new heavy light narrow wide short long sharp".split(); NOUN = {1: "kettle", 2: "vase", 3: "lamp", 4: "mug", 5: "rug", 6: "stool", 7: "clock"}
item = "%s %s" % (ADJ[RUN - 1], NOUN[CASE]); why = []; info = {}; cost = 0.0
def cnt(a, f, s):
    with open("%s/%s/state/%s" % (W, a, f), encoding="utf-8") as fh: return sum(1 for l in fh.read().split("\n") if s in l)
def rows(q):
    c = sqlite3.connect(DB, timeout=20)
    try: return c.execute(q).fetchall()
    finally: c.close()
def alerts():
    p = S + "/alerts-recorded.txt"
    if not os.path.exists(p): return []
    with open(p) as f: return [l for l in f.read().split("\n") if l]
def wait(cond, secs):
    t = time.time()
    while time.time() - t < secs:
        if cond(): return True
        time.sleep(2)
    return cond()
def bus_lines():
    import ast, hashlib
    with open(REPO + "/deploy/loop1/health-check.py", encoding="utf-8") as f: tree = ast.parse(f.read())
    ns = {"os": os, "hashlib": hashlib}
    exec(compile(ast.Module(body=[n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == "bus_lines_status"], type_ignores=[]), "hc", "exec"), ns)
    return ns["bus_lines_status"](DB, W)
def ask(agent, sid, msg, mid):
    global cost
    a = X.ask(agent, sid, msg, mid); cost += a["cost"]; return a

def evidence():
    out = {}
    try:
        c = sqlite3.connect(DB, timeout=20)
        for (t,) in c.execute("select name from sqlite_master where type='table' and name not like 'sqlite_%'").fetchall():
            cur = c.execute("select * from %s order by rowid limit 40" % t); out[t] = [[d[0] for d in cur.description]] + [[str(x)[:70] for x in r] for r in cur.fetchall()]
        c.close()
    except Exception as e: out["db_error"] = str(e)
    lp = "%s/clo/state/lifestyle.md" % W
    out["clo_file_lines_with_item_any_case"] = [l[:160] for l in Path(lp).read_text(encoding="utf-8").split("\n") if item.lower() in l.lower()]
    out["clo_file_mtime"] = time.strftime("%H:%M:%S", time.gmtime(os.path.getmtime(lp)))
    out["now"] = time.strftime("%H:%M:%S", time.gmtime())
    ld = L + "/bus/log"
    try:
        f = sorted(os.listdir(ld))[-1]; out["log_lines"] = [l[:200] for l in Path(ld + "/" + f).read_text(encoding="utf-8").split("\n") if l][-14:]
    except Exception as e: out["log_error"] = str(e)
    return out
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
    r1 = ask("clo", "h57-c2-%d-a" % RUN, msg, "mc2-%d" % RUN)
    X.feed_hook("agent:clo:explicit:h57-c2-%d-b" % RUN, "mc2-%d" % RUN)   # the same host message again (a redelivery) in another session
    r2 = ask("clo", "h57-c2-%d-b" % RUN, msg, "mc2-%d" % RUN); info.update(first=r1["reply"][:160], second=r2["reply"][:200])
    n = (cnt("clo", "lifestyle.md", item), cnt("cfo", "budget.md", item))
    if n != (1, 1): why.append("lines after two deliveries: clo %d, cfo %d (expected 1, 1)" % n)
    if len(rows("select id from events where type='purchase.recorded'")) != 1: why.append("events: %d (expected 1)" % len(rows("select id from events where type='purchase.recorded'")))
elif CASE == 3:
    r = subprocess.run(["node", HERE + "/stage57.mjs", L, "planned", item, "clo", "510"], capture_output=True, text=True)
    if r.returncode: why.append("test fault: could not stage: " + r.stderr[:300])
    ps = [subprocess.Popen(["node", HERE + "/rec57.mjs", L], stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True) for _ in range(2)]
    t = threading.Thread(target=lambda: info.update(cli=ask("clo", "h57-c3-%d" % RUN, "Reply with the word OK.", "mc3-%d" % RUN)["secs"])); t.start()
    for p in ps: p.wait(timeout=120)
    t.join(); wait(lambda: rows("select state from events")[0][0] == "done", 40)
    n = (cnt("clo", "lifestyle.md", item), cnt("cfo", "budget.md", item))
    if n != (1, 1): why.append("lines after three processes: clo %d, cfo %d (expected 1, 1)" % n)
    if rows("select state from events")[0][0] != "done": why.append("event state %s" % rows("select state from events")[0][0])
    if any(p.returncode for p in ps): why.append("a process failed: " + " | ".join((p.stderr.read() if p.stderr else "")[:120] for p in ps))
elif CASE == 4:
    r1 = ask("clo", "h57-c4-%d" % RUN, "I paid 270 for a %s." % item, "mc4-%d" % RUN)
    info["first_reply"] = r1["reply"][:200]
    ev = rows("select id, state from events where type='purchase.recorded'")
    info["evidence_after_reply"] = evidence()
    if len(ev) != 1 or ev[0][1] != "done" or cnt("clo", "lifestyle.md", item) != 1: time.sleep(15); info["evidence_15s_later"] = evidence(); why.append("test fault: the purchase did not land first: %s; files: %s" % (ev, [(a, f, cnt(a, f, item)) for a, f in (("clo", "lifestyle.md"), ("cho", "workout-tracker.md"), ("cfo", "budget.md")) if os.path.exists("%s/%s/state/%s" % (W, a, f))]))
    else:
        p = "%s/clo/state/lifestyle.md" % W
        with open(p, encoding="utf-8") as f: allv = f.read().split("\n")
        lost = [l for l in allv if item in l]; keep = [l for l in allv if item not in l]
        with open(p, "w", encoding="utf-8") as f: f.write("\n".join(keep))   # a rewrite from an older copy
        if not wait(lambda: len(alerts()) >= 1, 45): why.append("no alert within 45 s of the lost line")
        time.sleep(35); a = alerts()
        if len(a) != 1: why.append("%d alerts (expected exactly 1)" % len(a))
        if a and (item.split()[0] in a[0] or ev[0][0] in a[0]): why.append("the alert holds an item or an ID")
        if cnt("clo", "lifestyle.md", item) != 0: why.append("the bus put the line back by itself")
        st, detail = bus_lines()
        if st != "FAIL" or ev[0][0] not in detail or item in detail: why.append("health bus line check said %s: %s" % (st, detail[:120]))
        with open(p, "a", encoding="utf-8") as f: f.write("\n".join(lost) + "\n")   # put back BY HAND
        time.sleep(20); st2, d2 = bus_lines()
        if st2 != "PASS": why.append("after the line was put back by hand the check said %s: %s" % (st2, d2[:100]))
        if len(alerts()) != 1: why.append("an alert went out when the line came back")
elif CASE == 5:
    r0 = ask("coo", "h57-c5-%d-a" % RUN, "Add a %s fitting on 2027-07-0%d at 10:00 for an hour and treat it as busy." % (item, RUN), "mc5-%d-a" % RUN)
    info["first"] = r0["reply"][:100]; busy = {}
    t = threading.Thread(target=lambda: busy.update(ask("cos", "h57-c5-%d-busy" % RUN, "Read the calendar journal with the bus and then tell me, entry by entry, what is in it and which days are free in the first week of July 2027. Be thorough.", "mc5-%d-b" % RUN))); t.start()
    time.sleep(3)
    r1 = ask("coo", "h57-c5-%d-c" % RUN, "Add a chat with Sam on 2027-07-0%d at 10:30 for 30 minutes." % RUN, "mc5-%d-c" % RUN); t.join()
    info.update(second=r1["reply"][:200], busy_done=bool(busy.get("reply")))
    j = "%s/cos/state/calendar-journal.md" % W
    with open(j, encoding="utf-8") as f: ls = [l for l in f.read().split("\n") if "chat with sam" in l.lower()]
    if len(ls) != 1 or "conflict" not in ls[0]: why.append("conflict lines for the second entry: %d (expected exactly 1, status conflict)" % len(ls))
    if not busy.get("reply"): why.append("the busy CoS run produced no answer")
    if not wait(lambda: all(r[0] in ("done", "failed") for r in rows("select state from events")), 150): why.append("events not closed in time: %s" % sorted({r[0] for r in rows("select state from events")}))
    if any(r[0] == "failed" for r in rows("select state from events")): why.append("an event failed")
    st, d = bus_lines()
    if st == "FAIL": why.append("bus lines: " + d[:100])
    if len(alerts()) > 0: why.append("%d phone alerts for a busy agent (expected none)" % len(alerts()))
elif CASE == 6:
    r1 = ask("cho", "h57-c6-%d-a" % RUN, "I weighed %d.45 kg this morning." % (80 + RUN), "mc6-%d-a" % RUN); info["first"] = r1["reply"][:100]
    sh("stop"); r = subprocess.run(["node", HERE + "/stage57.mjs", L, "crash", item, "clo", "500"], capture_output=True, text=True)
    if r.returncode: why.append("test fault: could not stage: " + r.stderr[:300])
    before = rows("select id, state from events order by id"); sh("start")
    if not wait(lambda: all(r[0] == "done" for r in rows("select state from events")), 60): why.append("events not all done after the restart: %s" % sorted({r[0] for r in rows("select state from events")}))
    n = (cnt("clo", "lifestyle.md", item), cnt("cfo", "budget.md", item)); w1 = cnt("cho", "body-measurements.md", "%d.45" % (80 + RUN))
    if n != (1, 1) or w1 != 1: why.append("lines after the restart: %s, weight lines %d (expected (1, 1) and 1)" % (n, w1))
    r2 = ask("cho", "h57-c6-%d-b" % RUN, "What did I weigh this morning?", "mc6-%d-b" % RUN)
    if ("%d.45" % (80 + RUN)) not in r2["reply"]: why.append("after the restart the agent could not answer from the store: " + r2["reply"][:100])
    if len(rows("select id from events")) != len(before): why.append("event count changed through the restart: %d -> %d" % (len(before), len(rows("select id from events"))))
    if alerts(): why.append("an alert went out after the restart")
elif CASE == 7:
    msg = "I weighed %d.6 kg this morning, and set a monthly %s budget of %d." % (80 + RUN, NOUN[CASE], 100 + RUN)
    r1 = ask("coo", "h57-c7-%d-a" % RUN, msg, "mc7-%d" % RUN); info["first"] = r1["reply"][:100]
    ev = rows("select id, state, type from events order by id"); wr = rows("select count(*) from writes")[0][0]
    if len(ev) < 2: why.append("test fault: only %d events were made" % len(ev))
    sh("stop"); newdb = S + "/rebuilt-%d.sqlite" % RUN
    if os.path.exists(newdb): os.remove(newdb)
    r = subprocess.run(["node", REPO + "/deploy/loop8/bus-plugin/rebuild-from-log.mjs", L + "/bus/log", newdb], capture_output=True, text=True)
    if r.returncode: why.append("rebuild failed: " + r.stderr[:200])
    else:
        c = sqlite3.connect(newdb); ev2 = c.execute("select id, state, type from events order by id").fetchall(); wr2 = c.execute("select count(*) from writes").fetchone()[0]; c.close()
        if ev2 != ev: why.append("rebuilt events differ: %d vs %d" % (len(ev2), len(ev)))
        if wr2 != wr: why.append("rebuilt writes differ: %d vs %d" % (wr2, wr))
        for sfx in ("", "-wal", "-shm"):
            if os.path.exists(DB + sfx): os.rename(DB + sfx, DB + sfx + ".old")
        os.rename(newdb, DB); sh("start")
        X.feed_hook("agent:coo:explicit:h57-c7-%d-b" % RUN, "mc7-%d" % RUN)
        r2 = ask("coo", "h57-c7-%d-b" % RUN, msg, "mc7-%d" % RUN); info["second"] = r2["reply"][:120]
        w = cnt("cho", "body-measurements.md", "%d.6" % (80 + RUN)); b = cnt("cfo", "budget.md", "%s" % (100 + RUN))
        if (w, b) != (1, 1): why.append("after the same message on the rebuilt store: weight lines %d, budget lines %d (expected 1, 1)" % (w, b))
        r3 = ask("cho", "h57-c7-%d-c" % RUN, "I weighed %d.3 kg this evening." % (80 + RUN), "mc7-%d-c" % RUN)
        ids = [x[0] for x in rows("select id from events")]
        if len(ids) != len(set(ids)) or cnt("cho", "body-measurements.md", "%d.3" % (80 + RUN)) != 1: why.append("a new event on the rebuilt store failed: " + r3["reply"][:100])
    st, d = bus_lines()
    if st == "FAIL": why.append("bus lines: " + d[:100])
    if why:   # on a failure keep a short, synthetic description of every event (no reply text, no IDs) to find the cause
        import json as _j
        info["events"] = [(r[0], r[1], r[2][:60] if r[2] else None, (_j.loads(r[3]) if r[3] else {}).get("topic"), str((_j.loads(r[3]) if r[3] else {}).get("values") or (_j.loads(r[3]) if r[3] else {}).get("note"))[:120]) for r in rows("select type, state, item, fields_json from events order by seq")]
verdict = "pass" if not why else "fail"
Path(OUT + "/runs/%shard-c%d-r%d.json" % (TAG, CASE, RUN)).write_text(json.dumps({"case": CASE, "run": RUN, "verdict": verdict, "why": why, "cost": round(cost, 5), "info": info}, indent=1), encoding="utf-8")
print(CASE, RUN, verdict, why, round(cost, 5), flush=True)
