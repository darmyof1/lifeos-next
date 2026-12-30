#!/usr/bin/env python3
"""runner.py <list> <repeat> [first last] : the ONE runner. It sends each request to the program in app/ and scores the files, the store and the answer with code. Scratch only.
Lists: purchases (purchases-15.json), practice, practice2, scored (the 40 requests of handover 58, path in env SPEC). All have been practised on: a regression check, never a score.
Times and amounts compare by value; a right answer that also names the old value is right; files and store decide whether something was recorded, the answer decides only what
the CEO is told. The files, store and log of every failed request are kept in ~/handover/h64/evidence before the next request. No result file is written over.
Daily cost cap: exit code 3 and the results so far are kept."""
from pathlib import Path   # files are read and written with Path (closed at once)
import ast, json, os, re, sqlite3, subprocess, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
HERE = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.abspath(os.path.join(HERE, ".."))
ARM = sys.argv[1]; REP = int(sys.argv[2]); LO = int(sys.argv[3]) if len(sys.argv) > 3 else 1; HI = int(sys.argv[4]) if len(sys.argv) > 4 else 99
TAG = os.environ.get("RUN_TAG", "")
X = Scratch(); L, W, BUSDB, S = X.L, X.W, X.DB, X.S
LOCK = lock()
spec = json.loads(Path(os.environ["SPEC"] if ARM == "scored" else HERE + "/" + {"purchases": "purchases-15.json", "practice": "practice.json", "practice2": "practice2.json"}[ARM]).read_text(encoding="utf-8"))
STATUSF = OUT + "/runstatus.txt"
AG = ("coo", "cos", "cho", "cfo", "clo")
def files():
    import glob
    out = {}
    for a in AG:
        for p in glob.glob("%s/%s/state/*.md" % (W, a)) + glob.glob("%s/%s/state/*.csv" % (W, a)):
            if os.path.basename(p).startswith("send-log"): continue
            with open(p, encoding="utf-8") as f: out["%s/%s" % (a, os.path.basename(p))] = f.read()
    return out
def rows(q, a=()):
    if not os.path.exists(BUSDB): return []
    c = sqlite3.connect("file:%s?mode=ro" % BUSDB, uri=True, timeout=20)
    try: return c.execute(q, a).fetchall()
    finally: c.close()
def bus_lines():   # the bus's own read-back check (code, not a model): a line missing, doubled or an older line changed
    if not os.path.exists(BUSDB): return "PASS", "no bus"
    r = subprocess.run(["node", HERE + "/verify.mjs", BUSDB, W], capture_output=True, text=True)
    try: d = json.loads(r.stdout)
    except Exception: return "FAIL", "verify did not run"
    return ("PASS", "") if not (d["missing"] or d["doubled"] or d["changed"]) else ("FAIL", "%d missing, %d doubled, %d older lines changed" % (d["missing"], d["doubled"], d["changed"]))
lines = lambda t: [l for l in t.split("\n") if l.strip()]
def match(pat, name): return name == pat or (pat.endswith("/*") and name.startswith(pat[:-1]))
def has_all(line, terms):
    low = line.lower()
    return all(any(alt.strip().lower() in low for alt in t.split("|")) for t in terms)
def added_lines(before, after):
    why, added = [], {}
    for f in sorted(set(before) | set(after)):
        b, a = before.get(f, ""), after.get(f, "")
        if not a.startswith(b): why.append("older line changed in %s" % f); added[f] = []
        else: added[f] = lines(a[len(b):])
        tot = lines(a)
        if len(tot) != len(set(tot)): why.append("a line appears twice in %s" % f)
    return added, why
def rng(v): return v if isinstance(v, list) else [v, v]
def score_adds(adds, added, tag=""):
    why = []
    for pat, v in adds.items():
        lo, hi = rng(v); n = sum(len(x) for f, x in added.items() if match(pat, f))
        if not lo <= n <= hi: why.append("%s%s gained %d lines, expected %d to %d" % (tag, pat, n, lo, hi))
    for f, x in added.items():
        if x and not any(match(p, f) for p in adds): why.append("%sunexpected %d new lines in %s" % (tag, len(x), f))
    return why
TOK = re.compile(r"[A-Za-z0-9]+(?:-[A-Za-z0-9]+){2,}")
def score_checks(checks, added, after=None):
    why = []
    for c in checks:
        if "share" in c:   # the paid CFO line must name the planned event (a token the two lines share), as in handover 56
            item = c["share"]; cf = lines((after or {}).get("cfo/budget.md", "")); paid = [l for l in added.get("cfo/budget.md", []) if item in l.lower() and "paid" in l.lower()]
            plan = [l for l in cf if item in l.lower() and "planned" in l.lower() and l not in added.get("cfo/budget.md", [])]
            ok = False
            if paid and plan:
                strip = lambda l: {t for t in TOK.findall(l) if not re.fullmatch(r"\d{4}-\d\d-\d\d", t) and item.replace(" ", "-") not in t.lower()}
                ok = bool(strip(paid[0]) & strip(plan[0]))
            if not ok: why.append("paid CFO line does not name the planned event")
            continue
        n = sum(1 for f, v in added.items() if match(c["file"], f) for l in v if has_all(l, c["has"]))
        lo, hi = rng(c["count"])
        if not lo <= n <= hi: why.append("%d added lines in %s hold %s (expected %s)" % (n, c["file"], "+".join(c["has"]), [lo, hi]))
    return why
def by_value(t):   # the answer plus its times as HH:MM and its numbers without separators, so "3:00-4:00 PM" holds 15:00 and 1,800 holds 1800
    extra = []
    for h, m, ap in re.findall(r"\b(\d{1,2})(?::(\d\d))?\s*([AaPp])\.?[Mm]\b", t):
        hh = int(h) % 12 + (12 if ap.lower() == "p" else 0); extra.append("%02d:%s" % (hh, m or "00"))
    for h1, m1, h2, m2, ap in re.findall(r"\b(\d{1,2})(?::(\d\d))?\s*(?:-|\u2013|to|until)\s*(\d{1,2})(?::(\d\d))?\s*([AaPp])\.?[Mm]", t):   # "2:00 to 3:00 PM": the first time takes the PM of the second
        if int(h1) % 12 <= int(h2) % 12 or int(h1) == 12: extra.append("%02d:%s" % (int(h1) % 12 + (12 if ap.lower() == "p" else 0), m1 or "00"))
    for h, m in re.findall(r"\b(\d{1,2}):(\d\d)\b", t): extra.append("%02d:%s" % (int(h), m))
    extra += [x.replace(",", "") for x in re.findall(r"\d{1,3}(?:,\d{3})+(?:\.\d+)?", t)]
    return t + "\n" + " ".join(extra)
def score_reply(r, reply):
    why = []; reply = by_value(reply)
    for p in r.get("all", []):
        if not re.search(p, reply, re.I): why.append("answer lacks %s" % p)
    if not r.get("all"):   # a right answer that also names the old value is right: the old value counts against it only when there is nothing it must hold
        for p in r.get("none", []):
            if re.search(p, reply, re.I): why.append("answer holds %s" % p)
    return why
def status(step, done, passed, total, cost):
    with open(STATUSF, "w") as f: f.write("time: %s AST\nstep: %s\nrequests done and passed: %d done, %d passed (this repeat, of %d)\ncost of this script: %.3f USD\nWAITING FOR CEO: no\n" % (time.strftime("%F %H:%M", time.gmtime(time.time() - 4 * 3600)), step, done, passed, total, cost))
def ev_counts(): return {t: n for t, n in rows("select type, count(*) from events group by type")}
def asks(req, sid, msg, mid_suffix, agent=None):
    a = X.ask(agent or req["agent"], sid, msg, "m%s%s%s%d-%02d%s" % (TAG, "p", ARM, REP, req["n"], mid_suffix)); return a
def has_question(reply):   # the agent asked the CEO something: a question mark, or the owner question worded in any way ('CHO or CLO', '**CHO** or **CLO**', 'Reply CHO or CLO', 'which one')
    t = reply.replace("*", "").replace("`", "")
    return "?" in t or bool(re.search(r"\bCHO\b.{0,15}\bor\b.{0,15}\bCLO\b|\bCLO\b.{0,15}\bor\b.{0,15}\bCHO\b|which one|which of|reply\s+(CHO|CLO)", t, re.I))
out = OUT + "/runs/%s%s-r%d.json" % (TAG, ARM, REP)
resume = os.path.exists(out) and LO > 1
res = json.loads(Path(out).read_text(encoding="utf-8")) if resume else {"arm": ARM, "repeat": REP, "results": []}
if not resume: out = fresh(out)
if LO == 1:
    X.reset()
total_cost = 0.0; paused = False
for req in spec["requests"]:
    if not LO <= req["n"] <= HI: continue
    ok, why0 = allowed()
    if not ok: paused = True; print("COST-STOP:", why0); break
    sid = "h64-%s%s-r%d-q%02d" % (TAG, ARM, REP, req["n"]); why = []; cost = 0.0; secs = 0.0; tools = []; replies = []; errors = []; ncalls = 0; ntok = 0
    def go(agent, session, msg, suffix):
        global cost, secs, ncalls, ntok
        a = asks(req, session, msg, suffix, agent); cost += a["cost"]; secs += a["secs"]; ncalls += a.get("calls", 0); ntok += a.get("tokens", 0); tools.extend(a["tools"] if isinstance(a["tools"], list) else [])
        if a["error"]: errors.append(a["error"])
        if not a["reply"].strip() and not a["error"]: why.append("no answer to the CEO message")
        replies.append(a["reply"]); return a
    # setup messages (their own scoring)
    if req.get("setup"):
        b0 = files()
        for i, s in enumerate(req["setup"]):
            go(s["agent"], sid + "-setup%d" % i, s["message"], "s%d" % i)
        time.sleep(2); ad, w1 = added_lines(b0, files()); why += w1 + score_adds(req.get("setup_adds", {}), ad, "setup: ")
    before = files(); ev0 = ev_counts(); n0 = sum(ev0.values())
    a = go(None, sid, req["message"], "")
    if errors and errors[-1].startswith("COST-STOP"): paused = True; break
    extra = None
    want_followup = req.get("followup") and (req.get("kind") == "topic" or has_question(a["reply"]))
    if want_followup:
        other = sid + "-other" if req.get("followup_in_other_session") else sid
        extra = go(None, other, req["followup"], "b")
    final = replies[-1] if replies else ""
    if req.get("post_question"):
        pq = req["post_question"]; q = go(pq["agent"], sid + "-post", pq["message"], "p"); why += score_reply(pq, q["reply"])
    time.sleep(2); after = files(); added, w2 = added_lines(before, after); why += w2
    why += score_adds(req["adds"], added); why += score_checks(req["checks"], added, after)
    if extra: why += score_checks(req.get("followup_checks", []), added)
    main_reply = a["reply"] if not extra else (extra["reply"] or a["reply"])
    why += score_reply(req["reply"], main_reply)
    ev1 = ev_counts()
    for k, v in req.get("store", {}).items():
        lo, hi = rng(v)
        n = (sum(ev1.values()) - n0) if k == "events" else (ev1.get(k, 0) - ev0.get(k, 0)) if k != "messages_to_ceo" else (sum(1 for r in replies[len(req.get("setup", [])):len(replies) - (1 if req.get("post_question") else 0)] if r.strip()))
        if not lo <= n <= hi: why.append("store %s: %d, expected %s" % (k, n, [lo, hi]))
    bl, bd = bus_lines()
    if bl == "FAIL": why.append("bus lines check: " + bd)
    if errors: why.append("run error: " + "; ".join(errors)[:100])
    verdict = "pass" if not why else "fail"; why = sorted(set(why))
    res["results"].append({"n": req["n"], "agent": req["agent"], "kind": req.get("kind"), "verdict": verdict, "why": why, "cost": round(cost, 5), "secs": round(secs, 1), "calls": ncalls, "tokens": ntok, "tools": tools, "followup": bool(extra), "message": req["message"], "added": added, "idea": [a.get("idea"), a.get("idea_by"), a.get("idea_rejected")], "reply": (replies[-1] if replies else "")[:700]})
    if why: X.keep("%s%s-r%d-q%02d" % (TAG, ARM, REP, req["n"]), {"message": req["message"], "why": why, "replies": replies})
    Path(out).write_text(json.dumps(res, indent=1), encoding="utf-8"); total_cost += cost
    done = len(res["results"]); ps = sum(1 for r in res["results"] if r["verdict"] == "pass")
    status("%s%s repeat %d" % (TAG, ARM, REP), done, ps, len(spec["requests"]), total_cost)
    print("%02d %-4s %s %.4f USD %5.1fs %s" % (req["n"], req["agent"], verdict, cost, secs, "; ".join(why)), flush=True)
    if cost > REQ_CAP: print("STOP: one request over %.2f USD" % REQ_CAP); paused = True; break
print("score", sum(1 for r in res["results"] if r["verdict"] == "pass"), "of", len(res["results"]), "(paused)" if paused else "")
sys.exit(3 if paused else 0)
