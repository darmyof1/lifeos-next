"""common58.py: what every scratch test script of handover 58 shares: the scratch environment of version A, B or C, one request to the version, the cost ledger
(per day, ~/handover/h58/progress.json; cap 5 USD a day, 6 USD in all for this handover; one request over 0.05 USD stops the script), the one-script-at-a-time lock."""
from pathlib import Path   # files are read and written with Path (closed at once)
import atexit, fcntl, json, os, sqlite3, subprocess, sys, time
H = os.path.expanduser("~"); OUT = H + "/handover/h58"; os.makedirs(OUT + "/runs", exist_ok=True)
DAY_CAP, TOTAL_CAP, REQ_CAP = 5.0, 6.0, 0.05   # handover 58: 5 USD a day, 6 USD in total, 0.05 USD a request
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
CHANNEL = {"coo": "inbox", "cos": "calendar", "cho": "health", "cfo": "money", "clo": "life"}   # version A names the agent, B and C get the matching channel
REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
class Scratch58:
    def __init__(self, ver, port):
        self.ver, self.port = ver, str(port); self.S = H + "/scratch58-" + ver; self.L = self.S + "/home/loop1"; self.W = self.L + "/workspaces"; self.DB = self.L + "/bus/bus.sqlite"
    def env(self):
        e = dict(os.environ)
        for p in (H + "/loop1/env.sh", H + "/loop1/openai.env"):
            for l in Path(p).read_text(encoding="utf-8").splitlines(True):
                l = l.strip()
                if l.startswith("export "): l = l[7:]
                if "=" in l and not l.startswith("#"): k, v = l.split("=", 1); e[k] = v.strip('"').strip("'")
        for k in ("BUS_DB", "BUS_WORKSPACES", "BUS_TYPES", "BUS_NOTIFY_RECORD", "BUS_WAKE_MS"): e.pop(k, None)
        e.update(OPENCLAW_STATE_DIR=self.L + "/state", OPENCLAW_CONFIG_PATH=self.L + "/state/openclaw.json", OPENCLAW_GATEWAY_PORT=self.port, HOME=self.S + "/home", BUS_ALERT_COMMAND=self.S + "/home/bin/notify-recorder.sh")
        return e
    def feed_hook(self, sk, mid):   # the fake message_received of the CLI route: a made-up host message ID per CEO message (version C records it itself)
        if not os.path.exists(self.DB): return
        c = sqlite3.connect(self.DB, timeout=20)
        c.execute("insert into inbound (session_key, message_id, ts) values (?,?,?) on conflict(session_key) do update set message_id=excluded.message_id, ts=excluded.ts", (sk, mid, int(time.time() * 1000))); c.commit(); c.close()
    def sk(self, agent, sid): return "agent:%s:explicit:%s" % (agent if self.ver == "a" else "coo", sid)
    def reset(self):
        if self.ver != "c": subprocess.run(["bash", REPO + "/practice/gw58.sh", self.ver, self.port, "reset"], check=True, stdout=subprocess.DEVNULL); return
        import shutil
        for a in ("coo", "cos", "cho", "cfo", "clo"):
            shutil.rmtree(self.W + "/%s/state" % a, ignore_errors=True); shutil.copytree(self.S + "/seed/" + a, self.W + "/%s/state" % a)
        shutil.rmtree(self.L + "/bus/log", ignore_errors=True)
        for f in ("bus.sqlite", "bus.sqlite-wal", "bus.sqlite-shm", "notices.jsonl"):
            if os.path.exists(self.L + "/bus/" + f): os.remove(self.L + "/bus/" + f)
        for f in (self.L + "/c-history.sqlite", self.S + "/alerts-recorded.txt"):
            if os.path.exists(f): os.remove(f)
    def ask(self, agent, sid, msg, mid):
        ok, why = allowed()
        if not ok: return {"reply": "", "cost": 0.0, "secs": 0, "tools": [], "calls": 0, "tokens": 0, "error": "COST-STOP: " + why}
        t0 = time.time(); ch = CHANNEL.get(agent, "inbox")
        if self.ver == "c":
            try: r = subprocess.run(["node", REPO + "/versions/c/agent.mjs", "--home", self.L, "--channel", ch, "--session", sid, "--message-id", mid], input=msg, env=self.env(), capture_output=True, text=True, timeout=270)
            except subprocess.TimeoutExpired: return {"reply": "", "cost": 0.0, "secs": round(time.time() - t0, 1), "tools": [], "calls": 0, "tokens": 0, "error": "timeout"}
            try: d = json.loads(r.stdout.strip().splitlines()[-1])
            except Exception: return {"reply": "", "cost": 0.0, "secs": round(time.time() - t0, 1), "tools": [], "calls": 0, "tokens": 0, "error": "unparsed rc=%s" % r.returncode}
            spend(d.get("cost", 0)); tk = d.get("tokens") or {}
            return {"reply": d.get("reply", ""), "cost": d.get("cost", 0), "secs": round(time.time() - t0, 1), "tools": d.get("tools", []), "calls": d.get("calls", 0), "tokens": tk.get("input", 0) + tk.get("output", 0), "error": d.get("error")}
        name = agent if self.ver == "a" else "coo"; text = msg if self.ver == "a" else "Channel: %s\n%s" % (ch, msg)
        self.feed_hook("agent:%s:explicit:%s" % (name, sid), mid)
        try: r = subprocess.run(["openclaw", "agent", "--agent", name, "--session-id", sid, "--timeout", "240", "-m", text, "--json"], env=self.env(), capture_output=True, text=True, timeout=270)
        except subprocess.TimeoutExpired: return {"reply": "", "cost": 0.0, "secs": round(time.time() - t0, 1), "tools": [], "calls": 0, "tokens": 0, "error": "timeout"}
        try: d = json.loads(r.stdout[r.stdout.index("{"):])
        except Exception: return {"reply": "", "cost": 0.0, "secs": round(time.time() - t0, 1), "tools": [], "calls": 0, "tokens": 0, "error": "unparsed rc=%s" % r.returncode}
        a = find(d, "terminalReply") or {}; u = (find(d, "agentMeta") or {}).get("agentMeta", {}).get("usage", {}); cost = float((u.get("cost", {}) or {}).get("total") or 0); spend(cost)
        ts = a.get("toolSummary", {})
        return {"reply": a.get("terminalReply", {}).get("text", ""), "cost": cost, "secs": round(time.time() - t0, 1), "tools": ts.get("tools", []), "calls": ts.get("calls", 0), "tokens": u.get("total", 0), "error": None}
def find(o, k):
    if isinstance(o, dict):
        if k in o: return o
        o = list(o.values())
    if isinstance(o, list):
        for v in o:
            x = find(v, k)
            if x: return x
