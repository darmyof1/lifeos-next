"""Runs inside the box: starts the finished program, then gives its two files back on the only way out, the standard output.
What the program itself prints is not passed on, only the end of its error text (Records keeps nothing of that but the kind)."""
import json, os, subprocess, sys
OUT, MAX = "/tmp/out", 4_000_000
os.makedirs(OUT, exist_ok=True)
with open("/tmp/err", "wb") as err:
    code = subprocess.run([sys.executable, "-I", "-B", "/work/make.py", "--data", "/work/data", "--out", OUT], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=err).returncode
def get(p):
    try:
        if os.path.islink(p) or not os.path.isfile(p): return None
        with open(p, "rb") as f: b = f.read(MAX + 1)
        return None if len(b) > MAX else b.decode("utf-8", "replace")
    except OSError: return None
err = (get("/tmp/err") or "")[-3000:]
json.dump({"code": code, "err": err, "index": get(OUT + "/index.html"), "facts": get(OUT + "/facts.json")}, sys.stdout)
