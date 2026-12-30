#!/usr/bin/env python3
"""private_words.py : does a text hold something of the private copy? (handover 67, rule 7). Prints a count, never a word.
  private_words.py push  <rehearsal folder> <repo> [ref]    everything that a push of ref (default HEAD) would send: contents, messages, names of files and of the ref
  private_words.py hook  <rehearsal folder> <repo>          the same, called by git before a push (reads the refs from stdin)
  private_words.py text  <rehearsal folder> <repo>          a text from stdin (the journal of the service)
What counts: every value of the copy (a cell, a field of the store, a message), long ones in pieces of five words; every name with a capital letter; every word of a line that the
filter stopped; an item together with its amount in one line. Words that stand in the public main branch already are no secret and do not count. Case, accents, signs do not matter.
Exit code 0 only when the count is zero. Anything that cannot be read: exit code 1, so no push."""
import json, os, re, sqlite3, subprocess, sys, unicodedata

TOK, N = re.compile(r"[^\W_]+"), 5
def fold(s): return "".join(c for c in unicodedata.normalize("NFKD", s) if not unicodedata.combining(c)).lower()
def toks(s): return tuple(TOK.findall(fold(s)))
def read(p):
    with open(p, "rb") as f: return f.read()
def text_of(b):
    if b[:2] in (b"\xff\xfe", b"\xfe\xff"): return b.decode("utf-16", "replace")
    try: return b.decode("utf-8-sig")
    except UnicodeDecodeError: return b.decode("latin-1")
def strings(x):
    if isinstance(x, str):
        yield x
        if x[:1] in "{[":
            try: y = json.loads(x)
            except ValueError: return
            yield from strings(y)
    elif isinstance(x, dict):
        for v in x.values(): yield from strings(v)
    elif isinstance(x, list):
        for v in x: yield from strings(v)
MONEY = re.compile(r"\d[\d,.]*\d|\d")

# columns that hold only words of the program itself (a type, a state, the name of a setting), never a word of his
OWN = {("events", "type"), ("events", "state"), ("events", "from_agent"), ("events", "to_agent"), ("history", "state"), ("calls", "tool"), ("calls", "outcome"), ("calls", "from_agent"), ("kv", "k"), ("meta", "k"), ("missing", "kind"), ("msgs", "state"), ("msgs", "role")}
class Private:
    def __init__(self, folder):
        self.needles, self.pairs, self.lines = set(), {}, 0; old = os.path.join(folder, "old")
        if not os.path.isdir(old): raise RuntimeError("no copy")
        for base in (old, os.path.join(folder, "home")):
            for d, _, fs in os.walk(base):
                for f in fs:
                    p = os.path.join(d, f)
                    if f.endswith((".sqlite-wal", ".sqlite-shm")): continue
                    if f.endswith(".sqlite"): self.store(p)
                    elif not f.endswith((".topic.yaml",)) and f not in ("reactions.json", "heartbeat"):
                        for line in text_of(read(p)).splitlines(): self.line(line)
        stopped = os.path.join(folder, "reports", "stopped.json")
        if os.path.exists(stopped):
            for name, n in json.loads(read(stopped)):
                if name.startswith("bus/"): continue
                a, rel = name.split("/", 1); beside = rel.endswith(" (beside state)"); p = os.path.join(old, a, rel.replace(" (beside state)", "")) if beside else os.path.join(old, a, "state", rel)
                for t in toks(text_of(read(p)).split("\n")[n - 1]):
                    if len(t) >= 4: self.needles.add((t,))
        if not self.lines: raise RuntimeError("the copy is empty")
    def store(self, p):
        db = sqlite3.connect("file:%s?mode=ro" % p, uri=True)
        try:
            for (t,) in db.execute("select name from sqlite_master where type='table' and name not like 'sqlite_%'").fetchall():
                q = db.execute('select * from "%s"' % t); names = [c[0] for c in q.description]
                for r in q:
                    for k, x in zip(names, r):
                        if isinstance(x, str) and (t, k) not in OWN:
                            for s in strings(x):
                                for l in s.splitlines(): self.line(l)
            cols = [c[1] for c in db.execute("pragma table_info(events)")]
            if "fields_json" in cols:
                for item, f in db.execute("select item, fields_json from events where item is not null"):
                    a = json.loads(f).get("amount")
                    if a is not None: self.pair(item, "{:g}".format(a) if isinstance(a, float) else str(a)); self.pair(item, "{:,}".format(a))
        finally: db.close()
    def pair(self, item, amount):
        i, a = toks(item), tuple(TOK.findall(amount))
        if i and a and len(i) <= N: self.pairs.setdefault(i, set()).add(a)
    def line(self, line):
        if not line.strip(): return
        self.lines += 1; self.value(line); cells = [c.strip() for c in re.split(r"[|\t]|\",\"", line)]; items = [c for c in cells if c and not re.match(r"^[\d(]", c)]
        for c in cells:
            self.value(c)
            for m in re.finditer(r"[^\W\d_]{3,}", c):
                if m.group()[0].isupper(): self.needles.add(toks(m.group()))
        for c in cells:
            if re.search(r"\d", c) and len(toks(c)) <= 4 and not re.match(r"^\d{4}-\d\d-\d\d", c):
                for m in MONEY.finditer(c):
                    for i in items[:3]: self.pair(i, m.group())
    def value(self, s):
        t = toks(s)
        if not t: return
        if len(t) > N:
            for i in range(len(t) - N + 1): self.add(t[i:i + N])
        else: self.add(t)
    def add(self, t):
        if all(x.isdigit() for x in t):
            j = "".join(t)
            if len(j) < 6 or re.match(r"^(19|20)\d\d[01]\d[0-3]\d", j): return
        elif len(t) == 1 and len(t[0]) < 4: return
        self.needles.add(t)
    def found(self, texts):
        """the needles and pairs that stand in the texts"""
        out, first = set(), {}
        by = {}
        for n in self.needles: by.setdefault(len(n), set()).add(n)
        items = {}
        for i in self.pairs: items.setdefault(len(i), set()).add(i)
        for text in texts:
            t = toks(text)
            for n, s in by.items():
                for i in range(len(t) - n + 1):
                    w = t[i:i + n]
                    if w in s: out.add(w)
            for line in text.split("\n"):
                l = toks(line[:4000])
                for n, s in items.items():
                    for i in range(len(l) - n + 1):
                        w = l[i:i + n]
                        if w in s:
                            rest = l[:i] + ("",) + l[i + n:]
                            for a in self.pairs[w]:
                                if any(rest[k:k + len(a)] == a for k in range(len(rest) - len(a) + 1)): out.add(("pair", w, a))
        return out

def git(repo, *a): return subprocess.run(["git", "-C", repo, *a], check=True, capture_output=True).stdout
def blobs(repo, ids):
    p = subprocess.run(["git", "-C", repo, "cat-file", "--batch"], input="\n".join(ids).encode() + b"\n", check=True, capture_output=True).stdout; i = 0; out = []
    while i < len(p):
        e = p.index(b"\n", i); h = p[i:e].split()
        if len(h) != 3: raise RuntimeError("an object is missing")
        n = int(h[2]); out.append(text_of(p[e + 1:e + 1 + n])); i = e + 2 + n
    return out
def public(repo):
    rows = [l.split(b"\t", 1) for l in git(repo, "ls-tree", "-r", "-z", "origin/main").split(b"\0") if l]
    return blobs(repo, [r[0].split()[2].decode() for r in rows if r[0].split()[1] == b"blob"]) + ["\n".join(r[1].decode("utf-8", "replace") for r in rows)]
def outgoing(repo, tip, name):
    out, ids, results = [name], set(), 0
    for c in git(repo, "rev-list", tip, "--not", "--remotes=origin").decode().split():
        out.append(git(repo, "show", "-s", "--format=%an%n%ae%n%cn%n%B", c).decode("utf-8", "replace"))
        raw = git(repo, "diff-tree", "-r", "-m", "--root", "--no-commit-id", "-z", c).split(b"\0"); i = 0
        while i + 1 < len(raw):
            h = raw[i].split(); f = raw[i + 1].decode("utf-8", "replace"); i += 2; out.append(f)
            if f.startswith("results/"): results += 1
            if h[1] != b"160000" and set(h[3]) != {48}: ids.add(h[3].decode())
    if git(repo, "cat-file", "-t", tip).strip() == b"tag": out.append(git(repo, "cat-file", "-p", tip).decode("utf-8", "replace"))
    return out + (blobs(repo, sorted(ids)) if ids else []), results

def main():
    mode, folder, repo = sys.argv[1:4]; p = Private(folder); results = 0
    if mode == "text": texts = [text_of(sys.stdin.buffer.read())]
    elif mode == "push":
        ref = sys.argv[4] if len(sys.argv) > 4 else "HEAD"; texts, results = outgoing(repo, git(repo, "rev-parse", "--verify", ref).decode().strip(), git(repo, "rev-parse", "--abbrev-ref", ref).decode().strip())
    elif mode == "hook":
        texts = []
        for l in sys.stdin.read().splitlines():
            r = l.split()
            if len(r) == 4 and set(r[1]) != {"0"}: t, n = outgoing(repo, r[1], r[0] + "\n" + r[2]); texts += t; results += n
    else: raise RuntimeError("mode")
    hits = p.found(texts); n = len(hits - p.found(public(repo))) if hits else 0
    print("private values found: %d%s" % (n, "; files under results: %d" % results if results else "")); sys.exit(1 if n or results else 0)
if __name__ == "__main__":
    try: main()
    except SystemExit: raise
    except BaseException as e: print("the check could not run (%s)" % type(e).__name__); sys.exit(1)
