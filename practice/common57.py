"""common57.py: what every scratch test script of handover 57 shares: the scratch environment, one agent request through the CLI route (scratch gateway only),
the cost ledger (per day, ~/handover/h57/progress.json; cap 2 USD a day, 10 USD in all; one request over 0.05 USD stops the script), the one-script-at-a-time lock."""
from pathlib import Path   # files are read and written with Path (closed at once)
import atexit, fcntl, json, os, sqlite3, subprocess, sys, time
H = os.path.expanduser("~"); OUT = H + "/handover/h57"; os.makedirs(OUT + "/runs", exist_ok=True)
DAY_CAP, TOTAL_CAP, REQ_CAP = 5.0, 10.0, 0.05   # daily cap raised from 2 to 5 USD by the CEO on 2026-12-27 (total 10 USD unchanged)
def today(): return time.strftime("%Y-%m-%d", time.gmtime(time.time() - 4 * 3600))   # AST day
def lock():
    f = open(OUT + "/run.lock", "w"); atexit.register(f.close)   # held for the whole run, closed at exit
    try: fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError: sys.exit("another test script is running; only one at a time")
    return f
def ledger():
    p = OUT + "/progress.json"
    return json.loads(Path(p).read_text(encoding="utf-8")) if os.path.exists(p) else {"days": {}, "total_usd": 0.0}
def spend(x):
    d = ledger(); k = today(); d["days"][k] = round(d["days"].get(k, 0) + x, 5); d["total_usd"] = round(d.get("total_usd", 0) + x, 5)
    Path(OUT + "/progress.json").write_text(json.dumps(d, indent=1), encoding="utf-8"); return d
def allowed():
    d = ledger(); k = today()
    if d["days"].get(k, 0) >= DAY_CAP: return False, "daily cost limit of %.2f USD reached" % DAY_CAP
    if d.get("total_usd", 0) >= TOTAL_CAP: return False, "total cost limit of %.2f USD reached" % TOTAL_CAP
    return True, ""
class Scratch:
    def __init__(self, name, port):
        self.name, self.port = name, str(port); self.S = H + "/scratch57-" + name; self.L = self.S + "/home/loop1"; self.W = self.L + "/workspaces"; self.DB = self.L + "/bus/bus.sqlite"
    def env(self):
        e = dict(os.environ)
        for p in (H + "/loop1/env.sh", H + "/loop1/openai.env"):
            for l in Path(p).read_text(encoding="utf-8").splitlines(True):
                l = l.strip()
                if l.startswith("export "): l = l[7:]
                if "=" in l and not l.startswith("#"): k, v = l.split("=", 1); e[k] = v.strip('"').strip("'")
        for k in ("BUS_DB", "BUS_WORKSPACES", "BUS_TYPES", "BUS_NOTIFY_RECORD", "BUS_WAKE_MS"): e.pop(k, None)
        e.update(OPENCLAW_STATE_DIR=self.L + "/state", OPENCLAW_CONFIG_PATH=self.L + "/state/openclaw.json", OPENCLAW_GATEWAY_PORT=self.port, HOME=self.S + "/home")
        return e
    def feed_hook(self, sk, mid):   # the fake message_received: a made-up host message ID per CEO message (the CLI route has no message_received)
        if not os.path.exists(self.DB): return
        c = sqlite3.connect(self.DB, timeout=20)
        c.execute("insert into inbound (session_key, message_id, ts) values (?,?,?) on conflict(session_key) do update set message_id=excluded.message_id, ts=excluded.ts", (sk, mid, int(time.time() * 1000))); c.commit(); c.close()
    def ask(self, agent, sid, msg, mid):
        ok, why = allowed()
        if not ok: return {"reply": "", "cost": 0.0, "secs": 0, "tools": [], "error": "COST-STOP: " + why}
        self.feed_hook("agent:%s:explicit:%s" % (agent, sid), mid); t0 = time.time()
        try: r = subprocess.run(["openclaw", "agent", "--agent", agent, "--session-id", sid, "--timeout", "240", "-m", msg, "--json"], env=self.env(), capture_output=True, text=True, timeout=270)
        except subprocess.TimeoutExpired: return {"reply": "", "cost": 0.0, "secs": round(time.time() - t0, 1), "tools": [], "error": "timeout"}
        try: d = json.loads(r.stdout[r.stdout.index("{"):])
        except Exception: return {"reply": "", "cost": 0.0, "secs": round(time.time() - t0, 1), "tools": [], "error": "unparsed rc=%s" % r.returncode}
        a = find(d, "terminalReply") or {}; u = (find(d, "agentMeta") or {}).get("agentMeta", {}).get("usage", {}); cost = float((u.get("cost", {}) or {}).get("total") or 0); spend(cost)
        return {"reply": a.get("terminalReply", {}).get("text", ""), "cost": cost, "secs": round(time.time() - t0, 1), "tools": a.get("toolSummary", {}).get("tools", []), "error": None}
def find(o, k):
    if isinstance(o, dict):
        if k in o: return o
        o = list(o.values())
    if isinstance(o, list):
        for v in o:
            x = find(v, k)
            if x: return x
