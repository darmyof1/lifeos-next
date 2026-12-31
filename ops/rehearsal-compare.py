#!/usr/bin/env python3
"""rehearsal-compare.py <rehearsal folder> <repo> [<public repo of the old system> [<file with his decisions>]] : is everything of the old files in the new system? (handover 67). Own code: nothing of the import program is used here.
It reads the old files and the old store again, line by line, works out the totals a second time, and holds both against the new store. Prints counts, file names, line numbers, yes or no
and forms (letters as a, digits as 9, at most 40 characters). Never a line, a name of an item or a sum."""
import collections, csv, io, json, os, re, sqlite3, subprocess, sys
from decimal import Decimal
R, REPO = sys.argv[1:3]; KNOWN = sys.argv[3] if len(sys.argv) > 3 and os.path.isdir(sys.argv[3]) else None; DECIDED = {}; OLD, HOME = os.path.join(R, "old"), os.path.join(R, "home"); AGENTS = ["coo", "cos", "cho", "cfo", "clo"]; bad = 0
def yes(what, ok, more=""):
    global bad
    print("%s: %s%s" % (what, "yes" if ok else "NO", " (%s)" % more if more else "")); bad += not ok
def form(s): return "".join("a" if c.isalpha() else "9" if c.isdigit() else c if c.isascii() else "?" for c in s.replace("\n", " "))[:40]
def decode(b):
    if b[:2] in (b"\xff\xfe", b"\xfe\xff"): return b.decode("utf-16")
    if b"\0" in b: return None
    try: return b.decode("utf-8-sig")
    except UnicodeDecodeError: return b.decode("cp1252", "replace")
def read(p):
    with open(p, "rb") as f: return f.read()
def norm(s): return " ".join(re.sub(r"\s*\([^)]*\)\s*$", "", (s or "").lower()).split())

# ---- the old files
files = []
for a in AGENTS:
    st = os.path.join(OLD, a, "state")
    for d, ds, fs in os.walk(st):
        for f in sorted(fs): p = os.path.join(d, f); files.append((a, a + "/" + os.path.relpath(p, st), p, False))
    if os.path.exists(os.path.join(OLD, a, "topics.md")): files.append((a, a + "/topics.md", os.path.join(OLD, a, "topics.md"), True))
if len(sys.argv) > 4 and os.path.exists(sys.argv[4]): DECIDED = json.loads(read(sys.argv[4]))
sums = json.loads(read(os.path.join(R, "sums.json")))
import hashlib
sha = lambda p: hashlib.sha256(read(p)).hexdigest()
yes("the copy of the old files is unchanged", all(sha(os.path.join(OLD, k)) == v for k, v in sums["files"].items()) and len(sums["files"]) == len(files) and sha(os.path.join(OLD, "bus", "bus.sqlite")) == sums["store"], "%d files" % len(files))

# ---- the new store
new = sqlite3.connect("file:%s?mode=ro" % os.path.join(HOME, "bus", "bus.sqlite"), uri=True); new.row_factory = sqlite3.Row
imported = [dict(r, f=json.loads(r["fields_json"])) for r in new.execute("select seq, id, type, item, status, follows, fields_json from events where type like 'imported.%' order by seq")]
there, stopped_at, kind = collections.Counter(), collections.Counter(), collections.defaultdict(list)
for e in imported:
    for s in e["f"].get("sources") or []:
        kind[(s["file"], s["line"])].append((e["type"][9:], s, e["f"]))
        if e["type"] == "imported.stopped": stopped_at[(s["file"], s["line"])] += 1; continue
        if s["file"] == "bus/bus.sqlite": there[(s["file"], s["line"], None)] += 1; continue
        for k, l in enumerate((s.get("text") or "").split("\n")):
            if l.strip(): there[(s["file"], s["line"] + k, l.rstrip("\r"))] += 1
stop_lines = {}
for e in imported:
    if e["type"] == "imported.stopped":
        for s in e["f"]["sources"]: stop_lines[(s["file"], s["line"])] = s.get("lines") or 1

# ---- what a line is, in this program's own words
DATE = re.compile(r"^(\d{4})-(\d\d)-(\d\d)(?:[ T]\d\d:\d\d(?::\d\d)?)?(?=$|[\s:;,\u2013\u2014-])"); ST = {"planned": "planned", "paid": "paid", "bought": "paid", "purchased": "paid", "corrected": "corrected", "correction": "corrected", "refunded": "refunded", "refund": "refunded", "returned": "refunded"}
CURS = {"dop": "DOP", "rd$": "DOP", "peso": "DOP", "pesos": "DOP", "usd": "USD", "us$": "USD", "dollar": "USD", "dollars": "USD", "dólares": "USD", "dolares": "USD", "eur": "EUR", "€": "EUR", "euro": "EUR", "euros": "EUR"}
def status(c): w = re.sub(r"\s+purchase$", "", c.strip().lower()); return ST.get(w)
def money(c):
    c = c.strip(); m = re.match(r"^(?:(DOP|USD|EUR|RD\$|US\$|€)\s*)?(\d{1,3}(?:,\d{3})+|\d+)(\.\d{1,2})?(?:\s*(DOP|USD|EUR|RD\$|US\$|€|pesos?|dollars?|d[oó]lares|euros?))?$", c, re.I)
    if not m: return None
    x, y = (CURS.get((g or "").lower()) for g in (m[1], m[4]))
    return None if x and y and x != y else (Decimal(m[2].replace(",", "") + (m[3] or "")), x or y)
def real_date(m):
    import datetime
    try: datetime.date(int(m[1]), int(m[2]), int(m[3])); return 1950 <= int(m[1]) <= 2100
    except ValueError: return False
ID = r"(?:bus-\d{14}-\d{4,}|seed-evt-\d+|[A-Za-z0-9][\w.]*(?:-[\w.]+)*-(?:coo|cos|cho|cfo|clo|cio|csto)-\d{1,4})"
LINK = re.compile(r"(?:\bfollows|\bpaid update of planned event|\bplanned(?: line| event| purchase)?|\bcorrects(?: line| event)?|\brefund of|\breturn of)\s*:?\s*(?:event\s*(?:id)?\s*:?\s*)?(" + ID + ")", re.I)
empty = lambda c: re.match(r"^(?:[\u2014\u2013-]+|n/a|none|)$", c, re.I) is not None
clean = lambda s: None if not s or empty(s.strip()) else re.sub(r"\.(?:new|cfo|h|\d)$", "", s.strip())
def cells_of(t, is_csv):
    if is_csv: return [c.strip() for c in next(csv.reader(io.StringIO(t), skipinitialspace=True))]
    t = t.strip()
    if len(t) > 1 and t[0] == "|" == t[-1]: t = t[1:-1]
    return [c.strip() for c in re.sub(r"^(?:[-*]|\d+[.)])\s+", "", t).split("|")]
index = {}
for a, name, p, beside in files:
    if name.endswith("/topics.md"):
        for l in (decode(read(p)) or "").splitlines():
            c = [x.strip() for x in re.sub(r"^\s*-\s*", "", l).split("|")]
            if len(c) >= 3 and re.search(r"\.(md|csv)$", c[1]) and "not read" not in c[2].lower(): index[a + "/" + re.sub(r"^state/", "", c[1])] = [re.sub(r"\s*\(.*?\)", "", x).strip().lower() for x in re.split(r",(?![^(]*\))", c[2])]
def header(name, rows, is_csv):
    if is_csv:
        h = [x for x in cells_of(rows[0][1], True)] if rows else []
        while h and not h[-1]: h.pop()
        return [x.lower() for x in h] if len(h) > 1 and all(h) and not any(DATE.match(x) or money(x) for x in h) else index.get(name)
    for i, (_, t) in enumerate(rows):
        t = t.strip()
        if re.match(r"^columns:", t, re.I): v = t.split(":", 1)[1]; return [x.strip().lower() for x in (v.split("|") if "|" in v else v.split(","))]
        if "|" in t and re.match(r"^\|?\s*date\b", t, re.I) and not re.search(r"\d{4}", t): return [x.strip().lower() for x in t.strip("|").split("|")]
        if i and re.match(r"^[|\s:-]+$", t) and "--" in t and "|" in t and "|" in rows[i - 1][1]: return [x.strip().lower() for x in rows[i - 1][1].strip().strip("|").split("|")]
    h = index.get(name); return h if h and len(h) > 2 else None

# ---- which lines are our own old live tests (handover 68)? Worked out here a second time, in this program's own words
import hashlib as _h
wd = lambda s: " ".join(re.findall(r"[^\W_]+", (s or "").lower())); RID = re.compile(r"[a-z0-9][\w.]*(?:-[\w.]+)*-\d{8}-\d{3,}[\w-]*|\b\d{10}\.\d{6}\b|\bseed-[\w-]+", re.I); PUB, PUBLINES = set(), set()
if KNOWN:
    asked = set()
    for d, ds, fs in os.walk(KNOWN):
        ds[:] = [x for x in ds if x not in (".git", "node_modules")]
        for f in fs:
            p = os.path.join(d, f)
            if os.path.islink(p): continue
            b = read(p)
            if b"\0" in b: continue
            t = b.decode("utf-8", "replace"); (asked if "real-request" in f.lower() else PUB).update(x.lower() for x in RID.findall(t))
            for l in t.split("\n"):
                w = wd(l)
                if len(w) > 14 and w.count(" ") > 2: PUBLINES.add(w)
    PUB -= asked
RUN = r"(?:loop|slack-h|handover-?|batch-?|scenario-?|rehearsal-?)\d+\w*-"
def bare_name(c): c = re.sub(r'^(?:[-*]\s+)?"?', "", c.strip()); c = re.sub(r"^\d{4}-\d\d-\d\d(?:[ T]\d\d:\d\d(?::\d\d)?)?\s*[\u2013\u2014:;,-]*\s*", "", c); return re.sub(r"^purchase\s*:\s*", "", re.sub(r"^[A-Z]{3} - ", "", c), flags=re.I)
def sure_test(name, text, ids, head, kept_text):
    if os.path.basename(name).lower().startswith("test-") or any(re.match(r"test-\w", bare_name(c), re.I) for c in re.split(r"[|,\t]", text)): return True
    if any(re.match(RUN + r"|^h\d{2,}\w*-", i, re.I) for i in ids) or re.search(r"(?:^|[^\w-])" + RUN + r"[\w-]", text, re.I): return True
    if head: return bool(re.search(r"\bsynthetic\b", text, re.I))
    if name.endswith("topics.md") or "schema" in name.lower() or not KNOWN: return False
    w = wd(text); mine = [i.lower() for i in ids + RID.findall(text)]
    return (len(w) > 14 and w in PUBLINES and not kept_text) or (any(i in PUB for i in mine) and any(i.startswith("seed-") for i in mine))
CURCOL = re.compile(r"^(.*?)[\s(\[]*(DOP|USD|EUR|RD\$|US\$|€|pesos?|dollars?|euros?)[)\]]?$", re.I)
def only_currency(t): l = {CURS[x.lower()] for x in re.findall(r"\b(?:DOP|USD|EUR|pesos|dollars|euros)\b|RD\$|US\$|€", t, re.I)}; return l.pop() if len(l) == 1 else None
def heading_currency(rows): l = {only_currency(t) for _, t in rows if "|" not in t and not re.match(r"\s*columns:", t, re.I) and not re.search(r"\d{4}-\d\d-\d\d|\d\s*(?:DOP|USD|EUR)", t, re.I) and re.search(r"\b(?:amounts?|prices?|costs?|currency|money|all)\b", t, re.I)} - {None}; return l.pop() if len(l) == 1 else None

# ---- line by line
expect, tests, purchases, tab, texts, sendlog = collections.Counter(), 0, [], [], collections.Counter(), 0; missing = doubled = 0; nodata = 0; wrong_side = []; test_buy = not_sure_buy = 0
def col(cols, cells, rx):
    if not cols: return None
    for i, c in enumerate(cols):
        if re.search(rx, c): return cells[i] if i < len(cells) else None
    return None
for a, name, p, beside in files:
    t = decode(read(p))
    if t is None: nodata += 1; continue
    is_csv = p.lower().endswith(".csv"); raw = t.split("\n"); rows = []
    if os.path.basename(p).lower().startswith("send-log"): sendlog += sum(1 for l in raw if l.strip()); continue
    if is_csv:   # one record can go over several lines: read until the quotes are closed
        i = 0
        while i < len(raw):
            if raw[i].strip():
                j = i
                while "\n".join(raw[i:j + 1]).count('"') % 2 and j + 1 < len(raw) and j - i < 200: j += 1
                if "\n".join(raw[i:j + 1]).count('"') % 2: j = i
                rows.append((i + 1, "\n".join(raw[i:j + 1]).rstrip("\r"))); i = j
            i += 1
    else: rows = [(i + 1, l.rstrip("\r")) for i, l in enumerate(raw) if l.strip()]
    names = header(name, rows, is_csv) or []; cols = [(CURCOL.match(c)[1].strip() if CURCOL.match(c) and CURCOL.match(c)[1].strip() else c) for c in names] or None; n = arrived = st = astext = heads = tst = want = got = uns = 0; hc = heading_currency(rows); fits = lambda c: cols if cols and len(cols) >= 2 and len(cols) - 1 <= len(c) <= len(cols) + 1 else None
    for ln, text in rows:
        parts = [(ln + k, l.rstrip("\r")) for k, l in enumerate(text.split("\n")) if l.strip()]; n += len(parts); cells = cells_of(text, is_csv)
        if (name, ln) in stopped_at: st += len(parts); arrived += len(parts); continue
        ks = [x[0] for x in kind[(name, ln)] if (x[1].get("text") or "").split("\n")[0].rstrip("\r") == parts[0][1]]; tx = bool(ks) and ks[0] == "text"; was = [x[2] for x in kind[(name, ln)]]
        head = bool(re.match(r"^\s*(#|columns:)", text, re.I) or re.match(r"^[|\s:-]+$", text) and "--" in text or names and [c.lower() for c in cells] == names)
        ids_ = [clean(re.sub(r"^(?:run|event)(?:\s*id)?\s*:\s*", "", c, flags=re.I)) or "" for c in cells if re.match(r"^(?:run|event)(?:\s*id)?\s*:\s*\S+$", c, re.I) or re.match("^" + ID + "$", c, re.I)] + [clean(x) or "" for x in ((col(fits(cells), cells, r"^run\b"), col(fits(cells), cells, r"^event\b")) if cols and fits(cells) else ())]
        told = DECIDED.get(_h.sha256((name + "\n" + text).encode()).hexdigest()); is_test = told == "test" if told else sure_test(name, text, ids_, head, tx or was and was[0].get("was") in ("text",))
        for k, l in parts:
            expect[(name, k, l)] += 1
            if there.get((name, k, l)): arrived += 1
        here_test = bool(ks) and ks[0] == "test"
        if is_test != here_test: wrong_side.append((name, ln))
        if is_test or here_test: tests += len(parts); tst += len(parts); test_buy += bool(was and was[0].get("was") == "purchase"); continue
        if was and was[0].get("unsure"): uns += len(parts); not_sure_buy += ks[0] == "purchase"
        h = fits(cells)
        if tx: astext += len(parts); heads += len(parts) * head
        if tx and not head: texts[(form(text), len(cells))] += 1
        got += bool(ks) and not tx
        # a purchase? (own rules, see the top)
        d = col(h, cells, r"^date\b") if h else None; d = d if d and DATE.match(d) else cells[0]; dm = DATE.match(d); good = bool(dm and real_date(dm))
        full = [c for c in cells if not empty(c)]; if_id = next((re.sub(r"^event(?:\s*id)?\s*:\s*", "", c, flags=re.I) for c in cells if re.match(r"^event(?:\s*id)?\s*:\s*\S+$", c, re.I)), None) or clean(col(h, cells, r"^event\b")) or next((c for c in reversed(cells[1:]) if re.match("^" + ID + "$", c, re.I)), None)
        if not if_id: m = re.search(r"\bevent(?:\s*id)?\s*:?\s*(" + ID + ")", text, re.I); if_id = m and m[1]
        plain = [c for c in cells if not empty(c) and c is not d and c != if_id and not re.match(r"^(run|event)(\s*id)?\s*:", c, re.I) and not re.match("^" + ID + "$", c, re.I) and not LINK.match(c) and not re.match(r"^(owner\s*:.*|clo|cho|cfo)$", c, re.I)]
        item = col(h, cells, r"^(item|what|item name|purchase|product)\b") if h else None; behind = re.sub(r"^[\s:;,\u2013\u2014-]+", "", d[dm.end():]).strip() if dm and not h else ""; item = item or (behind if behind and not status(behind) and not money(behind) and not empty(behind) and not LINK.match(behind) else None) or next((c for c in plain if not status(c) and not money(c) and not DATE.match(c)), None); item = re.sub(r"^purchase\s*:\s*", "", item, flags=re.I) if item else None
        shop = bool(h and any(re.match(r"^(item|what|item name|purchase|product)\b", c) for c in h) and any(re.match(r"^(amount|price|paid amount|total)$", c) for c in h) and (any(re.match(r"^(courier|shipper|tracking)\b", c) for c in h) or re.search(r"purchase|order|compra", name, re.I)))
        s = col(h, cells, r"^status$") if h else None; note = (col(h, cells, r"^(note|notes|comment|comments|detail)\b") if h else None) or ""; w = status(s) if s else None; nm = re.match(r"^(planned|paid|corrected|refunded|returned)\b", note, re.I)
        w = w or (ST[nm[1].lower()] if nm else None) or (None if s is not None and not shop else next((status(c) for c in plain if status(c)), None)) or ("paid" if shop and not re.search(r"cancel|pending|wish|quote", "%s %s" % (s or "", note), re.I) else None)
        am = col(h, cells, r"^(amount|price|paid amount|total)$") if h else None; m = money(re.sub(r"^\$\s*(?=\d)", "", am)) if am is not None else next((money(c) for c in plain if money(c)), None)
        if not m:
            for c in plain:
                j = re.match(r"^(planned|paid|corrected|refunded|returned)(?: purchase)?[:,]?\s+(.+)$", c, re.I)
                if j and money(j[2]): w, m = ST[j[1].lower()], money(j[2]); break
        budget = a == "cfo" and item and (re.search("budget", item, re.I) or any(re.match(r"^budget( set)?$", c, re.I) for c in plain)) and not any(status(c) for c in plain); moved = any(re.match(r"^moved (to|here from) (clo|cho)$", c, re.I) for c in cells)
        ispay = len(cells) > 1 and not head and not budget and not moved and a != "cos" and item and w and m and m[0] > 0
        if ispay:
            cc = m[1] or (CURS.get((col(h, cells, r"^currency$") or "").lower()) if h else None); n_ = m[0]; raw_ = lambda rx: next((k for k, c in enumerate(h) if re.search(rx, c)), None) if h else None
            if not cc and h:
                ai, wi = raw_(r"^(amount|price|paid amount|total)$"), raw_(r"^total(?: cost| price| amount)?$"); inn = lambda k: only_currency(names[k]) if k is not None and k < len(names) and CURCOL.match(names[k]) and CURCOL.match(names[k])[1].strip() else None; whole = money(re.sub(r"^\$\s*(?=\d)", "", cells[wi])) if wi is not None and wi < len(cells) else None
                if inn(ai): cc = inn(ai)
                elif inn(wi) and whole and whole[0] > 0: n_, cc = whole[0], inn(wi)
                elif re.match(r"^(?:paid |prices? |amounts? )?(?:in )?(?:DOP|USD|EUR|pesos|dollars|euros|RD\$|US\$|€)$", note.strip(), re.I): cc = only_currency(note)
            cc = cc or hc; f = LINK.search(text); purchases.append(dict(place="cfo" if a == "cfo" else "owner", id=clean(if_id), st=w, date=dm[0][:10] if good else None, item=norm(item), n=n_, cur=cc, link=f and f[1]))
        hand = a == "cfo" and "budget" in name and len(cells) == 1 and re.search(r"\b(week|month|year|annual)", text, re.I) and re.search(r"^[-*\s]*(?:(?:week|month|year|annual)(?:ly)?\b|[^:]*\bbudget\b)[^:]*:\s*(?:(?:DOP|USD|EUR)\s*\d[\d,.]*|\d[\d,.]*\s*(?:DOP|USD|EUR))\b", text, re.I)   # a budget written by hand
        want += bool(not head and (hand or ispay or moved and item or good and len(cells) > 1 and plain or good and len(cells) == 1 and len(text.strip()) > 11 or (a == "cos" and "calendar-journal" in name and len(cells) >= 6 and DATE.match(cells[1]))))
    tab.append((name + (" (beside state)" if beside else ""), n, arrived, astext - heads, heads, st, tst, want, got, uns))
    target = os.path.join(HOME, "workspaces", a, "topics.md") if beside else os.path.join(HOME, "workspaces", a, "state", os.path.relpath(p, os.path.join(OLD, a, "state")))
    if not os.path.exists(target) or not read(target).startswith(read(p)): yes("the file itself stands in the new place (%s)" % name, False)
lost = expect - collections.Counter({k: v for k, v in there.items() if k[0] != "bus/bus.sqlite"}); twice = collections.Counter({k: v for k, v in there.items() if k[0] != "bus/bus.sqlite"}) - expect
print("\nthere  arrived  as text  headings  stopped  tests  not certain  real  records  file"); [print("%5d  %7d  %7d  %8d  %7d  %5d  %11d  %4d  %7d  %s" % (r[1], r[2], r[3], r[4], r[5], r[6], r[9], r[1] - r[5] - r[6] - r[9], r[8], r[0])) for r in tab]; print("")
total = lambda i: sum(r[i] for r in tab); print("lines: %d; arrived %d; kept as text %d and %d headings; stopped by the filter %d; kept as tests %d, not certain %d; left out on purpose: send-log lines %d; files that are no text %d" % (total(1), total(2), total(3), total(4), total(5), total(6), total(9), sendlog, nodata))
yes("every line of every file is there, word for word", not lost and total(1) == total(2), "missing %d" % sum(lost.values())); yes("no line is there twice", not twice, "doubled %d" % sum(twice.values()))
yes("the same lines are tests, worked out twice", not wrong_side, "%d lines%s" % (total(6), "; other in: " + ", ".join("%s:%d" % x for x in wrong_side[:20]) if wrong_side else ""))
off = [r[0] for r in tab if r[7] != r[8]]; yes("the number of records is the same for every list", not off, "%d records%s" % (total(8), "; other in: " + ", ".join(off) if off else ""))

# ---- the old bus store
old = sqlite3.connect("file:%s?mode=ro" % os.path.join(OLD, "bus", "bus.sqlite"), uri=True); old.row_factory = sqlite3.Row; ev = [dict(r, f=json.loads(r["fields_json"] or "{}")) for r in old.execute("select * from events order by seq")]
kept = {s["line"]: e["type"] for e in imported for s in e["f"].get("sources") or [] if s["file"] == "bus/bus.sqlite"}; skip = [e for e in ev if e["test"] or any(str(x or "").strip().lower().startswith("test-") for x in (e["item"], e["f"].get("title"))) or sure_test("bus/bus.sqlite", str(e["item"]), [e["id"], e["request_id"] or ""], False, True) or kept.get(e["seq"]) == "imported.test"]; live = [e for e in ev if e not in skip]; B = "bus/bus.sqlite"; n_of = lambda e: there.get((B, e["seq"], None), 0) + stopped_at.get((B, e["seq"]), 0)
yes("every event of the old store is there once", all(n_of(e) == 1 for e in ev) and all(kept.get(e["seq"]) == "imported.test" for e in skip) and sum(v for k, v in there.items() if k[0] == B) + sum(v for k, v in stopped_at.items() if k[0] == B) == len(ev), "%d events, %d more are tests, missing %d, doubled %d" % (len(live), len(skip), sum(n_of(e) == 0 for e in live), sum(n_of(e) > 1 for e in live)))
byseq = {s["line"]: e for e in imported for s in e["f"].get("sources") or [] if s["file"] == B}; pays = [e for e in live if e["type"] == "purchase.recorded" and e["state"] == "done"]; D = lambda x: Decimal(str(x)).normalize()
ok = [e for e in pays if e["seq"] in byseq and (byseq[e["seq"]]["type"] == "imported.stopped" or (byseq[e["seq"]]["type"], byseq[e["seq"]]["status"], byseq[e["seq"]]["f"].get("currency")) == ("imported.purchase", e["status"], e["f"].get("currency") or "DOP") and norm(byseq[e["seq"]]["item"]) == norm(e["item"]) and D(byseq[e["seq"]]["f"]["amount"]) == D(e["f"]["amount"]))]
yes("every purchase of the old store is the same in the new one", len(ok) == len(pays) and len({byseq[e["seq"]]["id"] for e in ok}) == len(pays), "%d purchases" % len(pays))

# ---- the totals a second time, from the old files and the old store
al = [dict(place="bus", has={"bus"}, id=e["id"], st=e["status"], date=__import__("datetime").datetime.fromtimestamp(e["ts"] / 1000 - 4 * 3600, __import__("datetime").timezone.utc).strftime("%Y-%m-%d"), item=norm(e["item"]), n=D(e["f"]["amount"]), cur=e["f"].get("currency") or "DOP", link=e["follows"]) for e in pays if (B, e["seq"]) not in stopped_at]
for where in ("owner", "cfo"):
    todo = [dict(x, n=x["n"].normalize()) for x in purchases if x["place"] == where]; ids = lambda x, y: x["id"] and x["id"] in (y["id"], *y.get("ids", ())) and x["st"] == y["st"]; money_same = lambda x, y: x["n"] == y["n"] and (x["cur"] == y["cur"] or not x["cur"] or not y["cur"])
    def step(rule):
        global todo
        rest = []
        for x in todo:
            y = rule(x)
            if y: y["has"].add(where); y["cur"] = y["cur"] or x["cur"]; y["link"] = y["link"] or x["link"]; y["date"] = y["date"] or x["date"]; (y.setdefault("ids", []).append(x["id"]) if x["id"] and y["id"] and x["id"] != y["id"] else None); y["id"] = y["id"] or x["id"]
            else: rest.append(x)
        todo = rest
    step(lambda x: next((y for y in al if ids(x, y) and x["item"] == y["item"] and money_same(x, y)), None)); step(lambda x: next((y for y in al if ids(x, y) and where not in y["has"] and money_same(x, y)), None)); many = collections.Counter((x["id"], x["st"]) for x in todo)
    def one(x): c = [y for y in al if ids(x, y) and where not in y["has"]]; return c[0] if len(c) == 1 and many[(x["id"], x["st"])] == 1 else None
    step(one); step(lambda x: next((y for y in al if where not in y["has"] and (x["date"], x["item"], x["st"], x["cur"]) == (y["date"], y["item"], y["st"], y["cur"]) and money_same(x, y) and not ("bus" in y["has"] and x["id"])), None)); seen = {}
    for x in todo:
        k = (x["id"], x["st"], x["item"], x["n"], x["cur"])
        if x["id"] and k in seen: continue
        seen[k] = 1; al.append(dict(x, has={where}))
def tally():
    al = [x for x in ALL if x["cur"]]; T = collections.defaultdict(Decimal); worth = {}; rank = {"planned": 0, "paid": 1, "corrected": 2, "refunded": 3}
    for i, x in enumerate(al): T[(x["cur"], x["st"])] += x["n"]
    paid = [x for x in al if x["st"] == "paid"]; 
    for x in paid: worth[id(x)] = (x["cur"], x["n"])
    chain = {}
    for x in sorted((x for x in al if x["st"] == "corrected"), key=lambda x: x["date"] or ""):
        has = lambda y, i: i and i in (y["id"], *y.get("ids", ())); y = next((y for y in paid if has(y, x["link"]) or has(y, x["id"])), None) or next((chain[c] for c in list(chain) if x["link"] and c == x["link"]), None)
        if not y: c = [y for y in paid if y["item"] == x["item"] and (not x["date"] or not y["date"] or y["date"] <= x["date"])]; y = c[0] if len(c) == 1 else None
        if y: worth[id(y)] = (x["cur"], x["n"]); chain[x["id"]] = y
    for c, n in worth.values(): T[(c, "spent")] += n
    for x in al:
        if x["st"] == "refunded": T[(x["cur"], "spent")] -= x["n"]
    return T
ALL = al; mine = tally(); theirs = collections.defaultdict(Decimal); count = collections.Counter()
for e in imported:
    if e["type"] == "imported.purchase": theirs[(e["f"]["currency"], e["status"])] += D(e["f"]["amount"]); count[(e["f"]["currency"], e["status"])] += 1
js = 'import("%s/bus/src/store.js").then(async(s)=>{const{createBus}=await import("%s/bus/src/bus.js");const st=s.openStore(process.argv[1]+"/bus/bus.sqlite",{logDir:process.argv[1]+"/bus/log"}),b=createBus({store:st,root:process.argv[1]+"/workspaces",wake:async()=>({ok:false})});console.log(JSON.stringify(b.read("cfo",{view:"spent"}).totals??{}));st.close()})' % (REPO, REPO)
started = os.path.exists(os.path.join(R, "marks", "started")) and not os.path.exists(os.path.join(R, "marks", "paused"))
if not started:   # what the program itself would answer
    o = subprocess.run(["node", "--no-warnings", "-e", js, HOME], capture_output=True, text=True)
    try: prog = json.loads(o.stdout)
    except ValueError: prog = None
rep = json.loads(read(os.path.join(R, "reports", "import.json")))["totals"]; here = collections.Counter((x["cur"], x["st"]) for x in al); print("")
buys = [e for e in imported if e["type"] == "imported.purchase"]; unsure_buys = sum(bool(e["f"].get("unsure")) for e in buys); test_buys = sum(e["type"] == "imported.test" and e["f"].get("was") == "purchase" for e in imported)
print("purchases: real %d, tests %d, not certain %d. In no total: without a currency %d; without a date %d" % (len(buys) - unsure_buys, test_buys, unsure_buys, sum(not e["f"].get("currency") for e in buys), sum(not e["f"].get("date") for e in buys)))
print("all totals below are without the tests"); yes("the number of purchases that are no tests, worked out twice, is the same", len(al) == len(buys), "%d here, %d there" % (len(al), len(buys))); yes("the amounts without a currency are the same", here[(None, "paid")] + here[(None, "planned")] == count[(None, "paid")] + count[(None, "planned")])
for c in sorted({k[0] for k in list(mine) + list(theirs)} - {None}):
    for s in ("planned", "paid", "corrected", "refunded"):
        if here[(c, s)] or count[(c, s)]: yes("total %s %s, worked out twice, is the same" % (c, s), abs(mine[(c, s)] - theirs[(c, s)]) < Decimal("0.005") and here[(c, s)] == count[(c, s)], "%d here, %d there" % (here[(c, s)], count[(c, s)]))
    if any(k[0] == c and k[1] != "planned" for k in mine): yes("total %s spent, with corrections and returns, is the same" % c, abs(mine[(c, "spent")] - D(rep.get(c, {}).get("spent", 0))) < Decimal("0.005") and (started or prog is not None and abs(mine[(c, "spent")] - D(prog.get(c, 0))) < Decimal("0.005")), "" if started else "import, program and this check")

print("\nlines that the filter stopped (file and line only):" if stopped_at else "\nlines that the filter stopped: none"); [print("  %s:%s" % k) for k in sorted(stopped_at)]
print("\nthe ten most frequent forms of lines kept as text (letters a, digits 9; columns):" if texts else "\nno line is kept as text"); [print("%5d x  %d  %s" % (n, k[1], k[0])) for k, n in texts.most_common(10)]
print("\neverything is equal: %s" % ("no" if bad else "yes")); sys.exit(1 if bad else 0)
