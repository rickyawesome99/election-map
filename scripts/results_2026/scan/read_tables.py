"""read_tables.py pieces.tsv cells.tsv County [out.csv] : rebuild a scanned Michigan statement of votes from what
recognise.py and cells.py read off its pages, and keep the lines whose precinct sum equals the state's county figure
(data-entry/results-2026/counties.csv). Nothing is taken on trust from the recognition: a line is written only when
its precincts add up to the certified county figure for that candidate.

Three layouts are read: a row per precinct (Tuscola, Dickinson); the statement of votes cast with a turnout block
beside the candidates' block (Mackinac, Ontonagon, Schoolcraft); and the same with each precinct given as Election
Day, absentee, early and Total rows (Mecosta, Montmorency, Keweenaw). Tables end at their county total row; precinct
names are settled by the order every table lists them in; a table that ends in a Total Votes column is checked by
row and by column and a single misread cell is put right from the printed totals.

The written file has the columns precinct, contest, candidate, votes; mi_precincts.py reads it."""
import sys, re, csv, collections, difflib, itertools, os
from pathlib import Path
REPO = Path(__file__).resolve().parents[3]
KEY = {"electionday": "ED", "earlyvoting": "EV", "avcountingboards": "AV", "avcountingboard": "AV", "absentee": "AV", "total": "T"}
def num2(t):
    t = t.strip()
    t = re.sub(r"^[^\dOo]+", "", t); t = re.sub(r"[^\dOo]+$", "", t) if re.search(r"\d[^\d,.]*$", t) or True else t
    t = t.replace("O", "0").replace("o", "0")
    if re.fullmatch(r"\d{1,3}([.,]\d{3})+|\d+", t): return int(re.sub(r"[.,]", "", t))
    return None
def keyword(t):
    k = re.sub(r"[^a-z]", "", t.lower())
    if k in KEY: return KEY[k]
    for w, g in (("electionday", "ED"), ("earlyvoting", "EV"), ("avcountingboards", "AV"), ("total", "T")):
        if len(k) >= len(w) - 1 and difflib.SequenceMatcher(None, k, w).ratio() >= 0.8: return g
def load(pieces, cells):
    P = collections.defaultdict(lambda: {"lab": [], "num": []})
    for l in open(pieces):
        f, x, y, w, h, c, t = l.rstrip("\n").split("\t")
        x, y, w, h = int(x), int(y), int(w), int(h); t = t.strip()
        if num2(t) is not None and not re.search(r"[A-Za-z]{2}", t): P[f]["pn"] = P[f].get("pn", []) + [(y + h // 2, x, x + w, num2(t))]
        elif re.search(r"[A-Za-z]{2}", t): P[f]["lab"].append((y + h // 2, x, x + w, t, h))
    for l in open(cells):
        f, x0, yc, x1, v = l.rstrip("\n").split("\t")
        if v and num2(v) is None and re.search(r"[A-Za-z]{3}", v):
            if not any(abs(l[0] - int(yc)) < 12 and l[1] < int(x1) and l[2] > int(x0) for l in P[f]["lab"]): P[f]["lab"].append((int(yc), int(x0), int(x1), v, 20))
            continue
        P[f]["num"].append([int(yc), int(x0), int(x1), num2(v) if v else None])
    for f, d in P.items():       # an unread or absent cell takes the page-level reading at the same place
        pn = d.get("pn", [])
        for c in d["num"]:
            if c[3] is None:
                m = [p for p in pn if abs(p[0] - c[0]) < 12 and abs(p[2] - c[2]) < 14]
                if m: c[3] = m[0][3]
        for p in pn:
            if not any(abs(p[0] - c[0]) < 12 and p[1] < c[2] + 6 and p[2] > c[1] - 6 for c in d["num"]): d["num"].append(list(p))
        d["num"] = [tuple(c) for c in d["num"] if c[3] is not None]
        # a page scanned at a slant: the slope that packs the figures into the sharpest rows is taken out
        pts = [(c[0], c[2]) for c in d["num"]]
        if len(pts) >= 20:
            def sharp(sl):
                ys = sorted(y - sl * x for y, x in pts)
                return sum(1 for i in range(1, len(ys)) if ys[i] - ys[i - 1] < 2.5)
            sl = max((k / 1000 for k in range(-25, 26)), key=lambda k: (sharp(k), -abs(k)))
            d["slope"] = sl
            if sl:
                d["num"] = [(round(y - sl * x1), x0, x1, v) for y, x0, x1, v in d["num"]]
                d["lab"] = [(round(y - sl * (x0 + x1) / 2), x0, x1, t, h) for y, x0, x1, t, h in d["lab"]]
    return [(f, P[f]) for f in sorted(P)]
def cluster(vals, gap):
    out = []
    for v in sorted(vals):
        if out and v - out[-1][-1] < gap: out[-1].append(v)
        else: out.append([v])
    return [sum(c) / len(c) for c in out]
def clean(n):
    n = re.sub(r"\s+", " ", n).strip(" |-_.:;'")
    n = re.sub(r"[|\[\]]", "", n)
    return re.sub(r"\s*,\s*", ", ", n)
def certified(county):
    out = collections.defaultdict(dict)
    for r in csv.DictReader(open(REPO / "data-entry/results-2026/counties.csv")):
        if r["state"] == "MI" and r["county_name"] == county and r["party_simple"] != "W":
            out[(r["office"], r["seat"])][r["candidate"]] = int(r["votes"])
    return out
def office(title):
    t = title.upper()
    if t.startswith("GOVERNOR AND"): return ("governor", None)
    if re.match(r"UNITED STATES? SENAT", t): return ("senate", None)
    m = re.search(r"(\d+)", t)
    if "CONGRESS" in t: return ("house", m and m[1])
    if t.startswith("STATE SENATOR"): return ("state_senate", m and m[1])
    if re.search(r"STATE L.G.SLATURE|IN STATE LEG", t): return ("state_house", m and m[1])
VOTEFOR = r"\(\s*[VNWv][o0]\w{1,3}\s+f\w{1,2}\s*\d"
def same(a, b):
    """two readings of one precinct's name: the place (what is left without Township and Precinct) and the numbers agree"""
    f = lambda s: re.sub(r"township|precinct|charter|[^a-z]", "", s.lower())
    return re.findall(r"\d+", a) == re.findall(r"\d+", b) and len(f(a)) >= 3 and difflib.SequenceMatcher(None, f(a), f(b)).ratio() >= 0.85
def sim(a, b):
    f = lambda s: re.sub(r"[^a-z0-9]", "", s.lower())
    return difflib.SequenceMatcher(None, f(a), f(b)).ratio()
def tables(pieces, cells):
    """-> list of tables: {title, rows: [(label, {group: {x: v}})], total: {x: v}}"""
    out, cur, title = [], None, None
    name, part = [], {}          # a precinct's rows may run over a page break
    def new(t):
        nonlocal cur
        cur = {"title": t, "rows": [], "total": {}, "heads": []}; out.append(cur)
    def add(label, part):
        if label and len(label) > 8 and any(same(label, r[0]) for r in cur["rows"][:-1] if r[0]):
            t0 = cur["title"]; new(t0)                      # the precinct list starts over: the next set of columns
        elif cur["rows"]:
            have = [x for lab, pt in cur["rows"] for vs in pt.values() for x in vs]
            mine = [x for vs in part.values() for x in vs]
            if len(mine) >= 2 and sum(any(abs(x - h) < 40 for h in have) for x in mine) < 0.5 * len(mine):
                t0 = cur["title"]; new(t0)                  # other columns altogether: another part of the contest
        cur["rows"].append((label, part))
    for f, d in load(pieces, cells):
        nums = d["num"]
        titles = sorted((y, re.sub(VOTEFOR + r".*$", "", t).strip()) for y, x0, x1, t, h in d["lab"] if re.search(VOTEFOR, t))
        if not nums:
            if titles: title = titles[-1][1]; new(title)
            continue
        xc = cluster([c[2] for c in nums], 28)
        cnt = {x: sum(abs(c[2] - x) < 28 for c in nums) for x in xc}
        big = [x for x in xc if cnt[x] >= 3 and sum(c[3] >= 10 for c in nums if abs(c[2] - x) < 28) >= 2]
        if not big: continue
        left = min(c[1] for c in nums if abs(c[2] - big[0]) < 28) - 4
        # two blocks side by side (turnout on the left, the candidates on the right, each with its own names and its own
        # row heights): the right block is the table
        lo = 0
        nm = sorted(l[1] for l in d["lab"] if l[4] < (l[2] - l[1]) and re.search(r"(?i)township|precinct|city of|election day|early voting", l[3]))
        cl = [[nm[0]]] if nm else []
        for x in nm[1:]:
            if x - cl[-1][-1] < 250: cl[-1].append(x)
            else: cl.append([x])
        cl = [c for c in cl if len(c) >= 3]
        if len(cl) >= 2 and any(c[2] < cl[-1][0] + 60 for c in nums):
            lo = cl[-1][0] - 30
            nums = [c for c in nums if c[2] > cl[-1][0] + 60]
            xc = cluster([c[2] for c in nums], 28); cnt = {x: sum(abs(c[2] - x) < 28 for c in nums) for x in xc}
            big = [x for x in xc if cnt[x] >= 3 and sum(c[3] >= 10 for c in nums if abs(c[2] - x) < 28) >= 2]
            if not big: continue
            left = min(c[1] for c in nums if abs(c[2] - big[0]) < 28) - 4
        stray = [(c[0], c[1], c[2], str(c[3]), 20) for c in nums if c[1] < left and c[3] < 100]
        nums = [c for c in nums if c[1] >= left]          # a figure inside the names (the 1 of "Precinct 1") is part of the name
        labs = sorted(l for l in d["lab"] if lo <= l[1] < left and l[4] < (l[2] - l[1]) and not re.search(VOTEFOR + r"|^Page|^.?Precinct.?$|^County$|^Cumulative$", l[3]))
        if lo:        # the row kinds (Election Day, Early Voting, Total) stand at one height in both blocks: take them from either
            for l in sorted(d["lab"]):
                if l[1] < lo and l[4] < (l[2] - l[1]) and (keyword(l[3]) or re.search(r"(?i)(michigan|county|cumulative)\s*-", l[3])) \
                        and not any(abs(m[0] - l[0]) < 12 and (keyword(m[3]) or re.search(r"\s-", m[3])) for m in labs): labs.append(l)
            labs.sort()
        grouped = sum(keyword(l[3]) in ("ED", "EV") for l in labs) >= 2
        if grouped: labs = [l for l in labs if not re.search(r"County,? Mich\w+$", l[3])]
        labs = sorted(labs + [c for c in stray if not any(abs(l[0] - c[0]) < 12 and l[1] - 6 <= c[1] and c[2] <= l[2] + 6 for l in labs)])
        # rows: figures at one height; two neighbouring heights that share no column are one row whose blocks sit a little apart
        ys = sorted(set(c[0] for c in nums)); G = []
        for c in sorted(nums):
            if G and c[0] - G[-1][-1][0] < 13: G[-1].append(c)
            else: G.append([c])
        G = [g for g in G]
        i = 0
        while i + 1 < len(G):
            a, b = G[i], G[i + 1]
            ya, yb = sum(c[0] for c in a) / len(a), sum(c[0] for c in b) / len(b)
            if not grouped and yb - ya < 30 and not any(abs(p[2] - q[2]) < 28 for p in a for q in b): G[i] = a + b; del G[i + 1]
            else: i += 1
        G = [g for g in G if len(g) >= 2]
        rows = [sum(c[0] for c in g) / len(g) for g in G]
        member = dict(zip(rows, G))
        if not rows: continue
        ev = []
        if grouped:
            for y, x0, x1, t, h in labs:
                if re.search(r"(?i)cumulative\s*-", t): ev.append((y, "X", t))
                elif re.search(r"(?i)(michigan|county)\s*-", t): ev.append((y, "C", t))
                else: ev.append((y, keyword(t) or "N", t))
        else:
            bucket = collections.defaultdict(list)
            trow = set()
            for y, x0, x1, t, h in labs:
                r = min(rows, key=lambda r: abs(r - y))
                if (keyword(t) == "T" or re.search(r"(?i)-\s*total", t)) and abs(r - y) < 30: trow.add(r)
            for y, x0, x1, t, h in labs:
                tot = keyword(t) == "T" or re.search(r"(?i)-\s*total", t)
                r = min([r for r in rows if tot or r not in trow or re.search(r"(?i)county|michigan", t)] or rows, key=lambda r: abs(r - y))
                if abs(r - y) < 45: bucket[r].append((y, x0, t))
            for r in rows:
                t = clean(" ".join(t for _, _, t in sorted(bucket[r], key=lambda b: (round(b[0] / 12), b[1]))))
                if re.search(r"(?i)cumulative", t): continue
                isname = re.search(r"(?i)precinct|ward \d", t) and not re.search(r"(?i)-\s*tot", t)
                if isname: t = clean(re.sub(r"^[\d,. ]+(?=[A-Za-z])", "", clean(re.sub(r"(?i)^.*County,? Mich\w+", "", t))))
                ev.append((r, "C" if re.search(r"(?i)\btota|ichigan\s*-|count\w*\s*-|-\s*tot", t) or (not isname and re.search(r"(?i)county,? mich", t)) or keyword(t) == "T" else "R", t))
        ev.sort()
        heads = [((x0 + x1) / 2, t) for y, x0, x1, t, h in d["lab"] if h > (x1 - x0) * 1.5 and re.search(r"[A-Za-z]{3}", t)]
        ti = 0
        vals = lambda r: {x1: v for cy, x0, x1, v in member[r]}
        for y, kind, t in ev:
            while ti < len(titles) and titles[ti][0] < y:
                title = titles[ti][1]; new(title); ti += 1; name, part = [], {}
            if cur is None: continue
            r = min(rows, key=lambda r: abs(r - y))
            if not cur["heads"]: cur["heads"] = heads
            if kind == "N": name.append(t)
            elif kind == "X": name, part = [], {}
            elif kind == "C":
                name, part = [], {}
                if abs(r - y) < 30 and not cur["total"]:
                    cur["total"] = vals(r); new(title)
            elif kind == "R":
                if t or cur["rows"]: add(t, {"T": vals(r)})
            elif abs(r - y) <= 14:
                part[kind] = vals(r)
                if kind == "T":
                    nm = clean(re.sub(r"(?i)^.*County,? Mich\w+\s*", "", re.sub(r"^.*\d+ of \d+\s*", "", clean(" ".join(name)))))
                    if nm and not re.search(r"(?i)cumulative|\btotal", nm): add(nm, part)
                    name, part = [], {}
            elif kind == "T": name, part = [], {}
        while ti < len(titles): title = titles[ti][1]; new(title); ti += 1
    out = [t for t in out if t["rows"]]
    # a contest printed as: first precincts (columns 1), first precincts (columns 2), last precincts (columns 1), ...:
    # a later part with the same columns and other precincts continues the earlier one
    def xs(t): return sorted(set(round(x) for lab, part in t["rows"] for vs in part.values() for x in vs))
    def samecols(a, b):
        ca, cb = cluster(xs(a), 34), cluster(xs(b), 34)
        return len(ca) == len(cb) and all(abs(p - q) < 40 for p, q in zip(ca, cb))
    i = 0
    while i < len(out):
        j = i + 1
        while j < len(out) and j <= i + 4 and out[j]["title"] == out[i]["title"]:
            a, b = out[i], out[j]
            if not a["total"] and samecols(a, b) and not any(same(p[0], q[0]) for p in a["rows"] for q in b["rows"] if p[0] and q[0]):
                a["rows"] += b["rows"]; a["total"] = b["total"]; del out[j]; continue
            j += 1
        i += 1
    return out
def align(labels, canon):
    """monotone best assignment of labels to canon names; -> list of canon index or None"""
    n, m = len(labels), len(canon)
    S = [[sim(a, b) for b in canon] for a in labels]
    best = [[0.0] * (m + 1) for _ in range(n + 1)]; back = {}
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            opts = [(best[i - 1][j], "u"), (best[i][j - 1], "l")]
            if S[i - 1][j - 1] >= 0.55: opts.append((best[i - 1][j - 1] + S[i - 1][j - 1], "d"))
            best[i][j], back[i, j] = max(opts)
    res, i, j = [None] * n, n, m
    while i and j:
        b = back[i, j]
        if b == "d": res[i - 1] = j - 1; i -= 1; j -= 1
        elif b == "u": i -= 1
        else: j -= 1
    return res
def crosscheck(D, prt, order):
    """a table that ends in a Total Votes column checks itself twice: where one row and one column are out by the
    same amount, the cell where they meet is the misread one and is put right from the printed totals. `order` is
    the table's columns left to right, over every page the contest is spread across."""
    n = max((len(D.get(k, {})) for k in order), default=0)
    order = [k for k in order if D.get(k) and not (not prt.get(k) and len(D.get(k, {})) < 0.6 * n)]      # a stray figure is no column
    if len(order) < 3: return
    tv = cand = None
    for ti in range(len(order) - 1, 1, -1):               # the Total Votes column: the one the columns to its left add up to
        if not prt.get(order[ti]): continue
        c, acc, gap = [], 0, None
        for k in reversed(order[:ti]):
            if prt.get(k) is None:                         # one column's own total unread: what the others leave over,
                if gap is not None: break                  # taken only when the column's cells add up to exactly that
                gap = k; c.append(k); continue
            c.append(k); acc += prt[k]
            if gap is not None and sum(v.get("T", 0) for v in D.get(gap, {}).values()) == prt[order[ti]] - acc and len(c) >= 3:
                prt[gap] = prt[order[ti]] - acc; acc = prt[order[ti]]; gap = None; break
            if gap is None and acc >= prt[order[ti]]: break
        if gap is None and acc == prt[order[ti]] and len(c) >= 2: tv, cand = order[ti], c; break
    if tv is None: return
    rows = set(p for k in cand + [tv] for p in D.get(k, {}))
    get = lambda k, p: D.get(k, {}).get(p, {}).get("T")
    # a precinct given as Election Day, absentee and early rows with their Total: where a cell's Total and the sum of its
    # parts differ, the row's own Total Votes says which reading is right
    def parts(k, p):
        c = D.get(k, {}).get(p, {})
        return sum(c.get(g, 0) for g in ("ED", "AV", "EV")) if any(g in c for g in ("ED", "AV", "EV")) else None
    for p in rows:
        opts = {k: sorted(set(v for v in (get(k, p), parts(k, p)) if v is not None)) for k in cand + [tv]}
        if any(not o for o in opts.values()) or all(len(o) == 1 for o in opts.values()): continue
        open_ = [k for k in cand + [tv] if len(opts[k]) > 1]
        if len(open_) > 8: continue
        good = []
        for pick in itertools.product(*[opts[k] for k in open_]):
            v = {k: opts[k][0] for k in cand + [tv]}; v.update(zip(open_, pick))
            if sum(v[k] for k in cand) == v[tv]: good.append(v)
        if len(good) == 1:
            for k in open_: D[k][p]["T"] = good[0][k]
    for _ in range(4):
        dc = {k: sum(get(k, p) or 0 for p in rows) - prt[k] for k in cand}
        dr = {p: sum(get(k, p) or 0 for k in cand) - get(tv, p) for p in rows if get(tv, p) is not None}
        if sum(get(tv, p) or 0 for p in rows) != prt[tv]: return        # the row totals themselves are not all read
        fixed = False
        badr, badc = [p for p, e in dr.items() if e], [k for k, e in dc.items() if e]
        if len(badr) == 1 and len(badc) > 1 and sum(dc[k] for k in badc) == dr[badr[0]]:      # one row, several of its cells
            for k in badc: D.setdefault(k, {}).setdefault(badr[0], {})["T"] = (get(k, badr[0]) or 0) - dc[k]
            return
        if len(badc) == 1 and len(badr) > 1 and sum(dr[p] for p in badr) == dc[badc[0]]:      # one column, several of its cells
            for p in badr: D.setdefault(badc[0], {}).setdefault(p, {})["T"] = (get(badc[0], p) or 0) - dr[p]
            return
        for k, d in dc.items():
            if not d: continue
            hit = [p for p, e in dr.items() if e == d]
            if len(hit) == 1 and sum(1 for e in dc.values() if e == d) == 1:
                D.setdefault(k, {}).setdefault(hit[0], {})["T"] = (get(k, hit[0]) or 0) - d; fixed = True; break
            # several rows and columns out by one amount: an unread cell is the one, where each column has just one
            blank = [p for p in hit if get(k, p) is None]
            others = [k2 for k2, e in dc.items() if e == d and k2 != k]
            if len(blank) == 1 and all(get(k2, blank[0]) is not None for k2 in others):
                D.setdefault(k, {}).setdefault(blank[0], {})["T"] = -d; fixed = True; break
        if not fixed: return
def run(pieces, cells, cert=None):
    T = tables(pieces, cells)
    cnt = collections.Counter(len(t["rows"]) for t in T)
    N = max((n for n in cnt if n >= 3 or max(cnt) < 3), key=lambda n: (cnt[n], n))
    full = [t for t in T if len(t["rows"]) == N]
    canon = []
    for i in range(N):
        c = collections.Counter(t["rows"][i][0] for t in full)
        top = max(c, key=lambda k: c[k])
        good = [k for k in c if re.search(r"(Precinct|Ward) \d+[A-Z]?$", k) and sim(k, top) > 0.8] or [top]
        canon.append(max(good, key=lambda k: c[k]))
    data = collections.defaultdict(dict); printed = collections.defaultdict(dict); groups = {}; last = gk = None; headtext = collections.defaultdict(dict)
    for bi, t in enumerate(T):
        off = office(t["title"])
        if not off: continue
        if cert and off[0] not in ("governor", "senate") and off not in cert:
            seats = [k for k in cert if k[0] == off[0]]
            if len(seats) == 1: off = seats[0]
        idx = list(range(N)) if len(t["rows"]) == N else align([r[0] for r in t["rows"]], canon)
        C = []
        def col(x):
            k = next((i for i, c in enumerate(C) if abs(c - x) < 34), None)
            if k is None: C.append(x); k = len(C) - 1
            return (bi, k)
        for (lab, part), i in zip(t["rows"], idx):
            if i is None: continue
            for g, vs in part.items():
                for x, v in vs.items(): data[off].setdefault(col(x), {}).setdefault(canon[i], {})[g] = v
        for x, v in t["total"].items(): printed[off][col(x)] = v
        for xh, txt in t["heads"]:                         # a heading written up the page stands in the column that ends to its right
            right = [k for k in range(len(C)) if C[k] >= xh - 10]
            if right: k = min(right, key=lambda k: C[k]); headtext[off][(bi, k)] = headtext[off].get((bi, k), "") + " " + txt
        if last is None or last[0] != (off, t["title"]) or last[1] != bi - 1: gk = (off, t["title"], bi)
        last = ((off, t["title"]), bi)
        groups.setdefault(gk, []).extend((bi, k) for k in sorted(range(len(C)), key=lambda k: C[k]))
    for g, order in groups.items(): crosscheck(data[g[0]], printed[g[0]], order)
    return canon, data, printed, T, headtext
def settle(data, printed, cert, headtext={}):
    out, report = [], []
    for (o, s), cands in cert.items():
        off = (o, None) if o in ("governor", "senate") else (o, s)
        C, prt = data.get(off, {}), printed.get(off, {})
        def value(col):
            vals = {}
            for p, c in col.items():
                if "T" in c: vals[p] = c["T"]
                elif any(g in c for g in ("ED", "AV", "EV")): vals[p] = sum(c.get(g, 0) for g in ("ED", "AV", "EV"))
            return vals
        for cand, want in cands.items():
            keys = [k for k in C if prt.get(k) == want and want > 0]
            if len(keys) > 1:                               # two columns with one total: the heading says whose it is
                sur = [w for w in re.findall(r"[a-z]+", cand.lower()) if len(w) > 3][-1:]
                named = [k for k in keys if sur and sur[0] in re.sub(r"[^a-z]", "", headtext.get(off, {}).get(k, "").lower())]
                if len(named) == 1: keys = named
            if len(keys) != 1: keys = [k for k in C if sum(value(C[k]).values()) == want and want > 0]
            if len(keys) != 1:
                report.append((o, s, cand, want, None, f"{len(keys)} columns give {want}")); continue
            col = C[keys[0]]; vals = value(col); got = sum(vals.values())
            if got != want:
                alt = {p: sum(col[p].get(g, 0) for g in ("ED", "AV", "EV")) for p in vals if any(g in col[p] for g in ("ED", "AV", "EV"))}
                diff = [p for p in alt if alt[p] != vals[p]]
                for n in (1, 2, 3):
                    fix = next((cmb for cmb in itertools.combinations(diff, n) if got + sum(alt[p] - vals[p] for p in cmb) == want), None)
                    if fix:
                        for p in fix: vals[p] = alt[p]
                        got = want; break
            report.append((o, s, cand, want, got, f"{len(vals)} precincts"))
            if got == want: out += [(p, o, s, cand, v) for p, v in vals.items()]
    return out, report
def contest(o, s):
    return {"governor": "Governor and Lieutenant Governor", "senate": "United States Senator", "house": f"Representative in Congress {s} District",
            "state_senate": f"State Senator {s} District", "state_house": f"Representative in State Legislature {s} District"}[o]
def fixes():
    """names the recognition left damaged, put right by hand after looking at the page: county, as read -> as printed"""
    out = {}
    p = Path(__file__).with_name("name_fixes.csv")
    if p.exists():
        for r in csv.DictReader(open(p)): out[(r["county"], r["read"])] = r["printed"]
    return out
if __name__ == "__main__":
    county = sys.argv[3]
    cert = certified(county)
    canon, data, printed, T, headtext = run(sys.argv[1], sys.argv[2], cert)
    print(len(T), "tables;", len(canon), "precincts:", "; ".join(canon))
    out, rep = settle(data, printed, cert, headtext)
    for r in rep:
        if r[3] != r[4]: print("NOT EQUAL", r)
    print("lines equal to certified:", sum(r[3] == r[4] for r in rep), "of", len(rep), "votes", sum(r[3] for r in rep if r[3] == r[4]), "of", sum(r[3] for r in rep))
    if len(sys.argv) > 4:
        fx = fixes()
        # a contest is written only when every candidate with a hundredth of its votes has a line: half a contest
        # (one party's precincts without the other's) is worse than none
        got = {(r[0], r[1], r[2]) for r in rep if r[3] == r[4]}
        whole = {(o, s) for (o, s), cands in cert.items()
                 if all((o, s, c) in got for c, v in cands.items() if v * 100 >= sum(cands.values()))}
        out = [r for r in out if (r[1], r[2]) in whole]
        print("contests written:", ", ".join(sorted(contest(o, s) for o, s in whole)) or "none")
        with open(sys.argv[4], "w", newline="") as fh:
            w = csv.writer(fh, lineterminator="\n"); w.writerow(["precinct", "contest", "candidate", "votes"])
            for p, o, s, cand, v in out: w.writerow([fx.get((county, p), p), contest(o, s), cand, v])
