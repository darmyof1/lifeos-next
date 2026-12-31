"""common.py: what every scratch test script shares: the scratch copy (~/scratch66, or ~/scratch66-N with
SCRATCH_N=N so that independent runs can go side by side), one request to the program, the cost ledger (~/handover/h66/progress.json; cap 0.45 USD in all; one request over
0.05 USD stops the script), the one-script-per-scratch-copy lock, and keeping the files of a failed run."""
from pathlib import Path   # files are read and written with Path (closed at once)
import atexit, fcntl, json, os, shutil, subprocess, sys, time
H = os.path.expanduser("~"); OUT = os.environ.get("RUN_OUT", H + "/handover/h66"); os.makedirs(OUT + "/runs", exist_ok=True); os.makedirs(OUT + "/evidence", exist_ok=True)
DAY_CAP = TOTAL_CAP = float(os.environ.get("RUN_CAP", "0.45")); REQ_CAP = float(os.environ.get("RUN_REQ_CAP", "0.05"))
REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
N = os.environ.get("SCRATCH_N", ""); assert N == "" or N.isdigit()
SCRATCH = H + "/scratch66" + ("-" + N if N else "")
def today(): return time.strftime("%Y-%m-%d", time.gmtime(time.time() - 4 * 3600))   # AST day
def lock():
    f = open(OUT + "/run%s.lock" % N, "w"); atexit.register(f.close)   # held for the whole run, closed at exit
    try: fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError: sys.exit("another test script is running; only one at a time")
    return f
def ledger():
    p = OUT + "/progress.json"
    return json.loads(Path(p).read_text(encoding="utf-8")) if os.path.exists(p) else {"days": {}, "total_usd": 0.0}
def spend(x):
    with open(OUT + "/ledger.lock", "w") as g:   # several runs side by side count into one ledger
        fcntl.flock(g, fcntl.LOCK_EX); d = ledger(); k = today(); d["days"][k] = round(d["days"].get(k, 0) + x, 5); d["total_usd"] = round(d.get("total_usd", 0) + x, 5)
        Path(OUT + "/progress.json.new").write_text(json.dumps(d, indent=1), encoding="utf-8"); os.replace(OUT + "/progress.json.new", OUT + "/progress.json"); return d
def allowed():
    d = ledger(); k = today()
    if d["days"].get(k, 0) >= DAY_CAP: return False, "daily cost limit of %.2f USD reached" % DAY_CAP
    if d.get("total_usd", 0) >= TOTAL_CAP: return False, "total cost limit of %.2f USD reached" % TOTAL_CAP
    return True, ""
CHANNEL = {"coo": "inbox", "cos": "calendar", "cho": "health", "cfo": "money", "clo": "life"}   # a request names an area; the program gets the matching channel
def fresh(path):   # a result is never written over
    p = Path(path); n = 2
    while p.exists(): p = Path(path).with_name("%s-%d%s" % (Path(path).stem, n, Path(path).suffix)); n += 1
    return str(p)
class Scratch:
    def __init__(self):
        self.S = SCRATCH; self.L = self.S + "/home/loop1"; self.W = self.L + "/workspaces"; self.DB = self.L + "/bus/bus.sqlite"
    def env(self):
        e = dict(os.environ)
        for l in Path(H + "/loop1/openai.env").read_text(encoding="utf-8").splitlines():   # the model key, from where it is; nothing else is taken from there and it is never printed
            l = l.strip()
            if l.startswith("export "): l = l[7:]
            if l.startswith("OPENAI_API_KEY="): e["OPENAI_API_KEY"] = l.split("=", 1)[1].strip('"').strip("'")
        for k in ("BUS_DB", "BUS_WORKSPACES", "BUS_TYPES", "BUS_NOTIFY_RECORD", "BUS_WAKE_MS", "OPENAI_BASE_URL"): e.pop(k, None)
        e.update(HOME=self.S + "/home", BUS_ALERT_COMMAND=self.S + "/home/bin/notify-recorder.sh")
        return e
    def reset(self):
        for a in ("coo", "cos", "cho", "cfo", "clo"):
            shutil.rmtree(self.W + "/%s/state" % a, ignore_errors=True); shutil.copytree(self.S + "/seed/" + a, self.W + "/%s/state" % a)
        shutil.rmtree(self.L + "/bus/log", ignore_errors=True)
        for f in ("bus.sqlite", "bus.sqlite-wal", "bus.sqlite-shm", "notices.jsonl"):
            if os.path.exists(self.L + "/bus/" + f): os.remove(self.L + "/bus/" + f)
        for f in (self.L + "/c-history.sqlite", self.S + "/alerts-recorded.txt"):
            if os.path.exists(f): os.remove(f)
    def keep(self, name, extra):   # the files, the store and the log of a failed run, copied before anything is reset
        d = fresh(OUT + "/evidence/" + name); shutil.copytree(self.L, d)
        Path(d + "/failure.json").write_text(json.dumps(extra, indent=1), encoding="utf-8"); return d
    def ask(self, agent, sid, msg, mid):
        ok, why = allowed()
        if not ok: return {"reply": "", "cost": 0.0, "secs": 0, "tools": [], "calls": 0, "tokens": 0, "error": "COST-STOP: " + why}
        t0 = time.time(); ch = "inbox" if os.environ.get("ALL_INBOX") else CHANNEL.get(agent, "inbox")   # ALL_INBOX: he writes everything in one channel
        try: r = subprocess.run(["node", REPO + "/app/agent.mjs", "--home", self.L, "--channel", ch, "--session", sid, "--message-id", mid], input=msg, env=self.env(), capture_output=True, text=True, timeout=270)
        except subprocess.TimeoutExpired: return {"reply": "", "cost": 0.0, "secs": round(time.time() - t0, 1), "tools": [], "calls": 0, "tokens": 0, "error": "timeout"}
        try: d = json.loads(r.stdout.strip().splitlines()[-1])
        except Exception: return {"reply": "", "cost": 0.0, "secs": round(time.time() - t0, 1), "tools": [], "calls": 0, "tokens": 0, "error": "unparsed rc=%s" % r.returncode}
        spend(d.get("cost", 0)); tk = d.get("tokens") or {}
        return {"reply": d.get("reply", ""), "idea": d.get("idea"), "idea_by": d.get("idea_by"), "idea_rejected": d.get("idea_rejected"), "cost": d.get("cost", 0), "secs": round(time.time() - t0, 1), "tools": d.get("tools", []), "calls": d.get("calls", 0), "tokens": tk.get("input", 0) + tk.get("output", 0), "error": d.get("error")}
