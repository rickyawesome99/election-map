"""read_blocks.py pieces.tsv County [out.csv] : a scanned statement of votes cast that runs a block per precinct down
many pages (Lapeer: Election Day, AV Counting Boards, Early Voting and Total rows under each precinct's name, a
percentage beside every figure, the candidates' names above the columns of every page). pieces.tsv is what
recognise.py read, after prepare_blocks.py has turned the upside-down pages and dropped the percentages.

A page belongs to the contest whose certified candidates are named above its columns. A precinct's figure is its
Total row, checked against the three rows above it; a column is a candidate's when its sum over the precincts
equals the state's certified county figure, and only such lines are written (the rule of read_tables.py)."""
import sys, re, csv, collections, difflib, itertools, os
from pathlib import Path
from read_tables import load, keyword, cluster, clean, certified, contest, align, sim, fixes

def pages(pieces, cells=None):
    empty = Path(pieces).with_suffix(".none"); empty.write_text("")
    P = load(pieces, cells or str(empty)); empty.unlink()
    return [d for f, d in P]

def blocks(d):
    """-> heading labels, [(name, {kind: {column x: value}})] for one page, top to bottom"""
    keys = sorted((l[0], l[1], l[2], keyword(l[3])) for l in d["lab"] if keyword(l[3]))
    if not keys: return [], []
    rows = []                                  # (y, kind, x of the right block's label end)
    for y, x0, x1, k in keys:
        if rows and abs(rows[-1][0] - y) < 9 and rows[-1][1] == k: rows[-1] = (rows[-1][0], k, max(rows[-1][2], x1))
        else: rows.append((y, k, x1))
    edge = sorted(r[2] for r in rows)[len(rows) // 2]
    rows = [r for r in rows if abs(r[2] - edge) < 200]
    if len(rows) < 2: return [], []
    pitch = sorted(b[0] - a[0] for a, b in zip(rows, rows[1:]))[len(rows) // 3] or 25
    tol = max(7, min(14, pitch * 0.45))
    cells = [n for n in d["num"] if n[1] > edge - 10]
    out = []; top = rows[0][0]; order = ["ED", "AV", "EV", "T"]; last = None
    for y, k, _ in rows:
        vals = sorted((n[1], n[2], n[3]) for n in cells if abs(n[0] - y) <= tol)
        if not out or k in out[-1][1] or last == "T" or order.index(k) < order.index(last):
            y0 = y - order.index(k) * pitch          # where the block's first row stands, read or not
            names, seen = [], []
            for l in sorted(d["lab"], key=lambda l: (round(l[0] / 10), l[1])):
                if keyword(l[3]) or not (y0 - 2.6 * pitch < l[0] < y0 - 0.4 * pitch and l[2] > edge - 420 and l[1] < edge + 60): continue
                if not re.search(r"(?i)twp|township|city|precinct|village|ward|county|cumulative", l[3]): continue
                if any(abs(l[0] - m[0]) < 9 and l[1] < m[2] and l[2] > m[1] for m in seen): continue   # the same words read twice
                seen.append(l); names.append(l[3])
            name = re.sub(r"^\W*Precinct\s+(?=\S+.*Precinct)", "", clean(" ".join(names)))
            name = re.sub(r"^[^A-Za-z]+", "", re.sub(r"(?i)^.*?County,?\s+Michigan(?=.*(Township|City))", "", name))   # the county's heading stands over the first precinct
            stray = [n for n in d["num"] if n[3] < 30 and y0 - 1.4 * pitch < n[0] < y0 - 0.4 * pitch and edge - 420 < n[1] < edge + 40]
            if name and not re.search(r"\d\W*$", name) and stray: name += " %d" % stray[0][3]
            out.append([name, {}, y])
        out[-1][1].setdefault(k, vals); last = k
    tot = [l for l in d["lab"] if re.search(r"(?i)county\s+michigan", l[3]) and l[0] > top + pitch]
    if tot:                                    # "Lapeer County Michigan - Total": the precincts added up, printed
        y = max(l[0] for l in tot)
        out.append(["@total", {"T": sorted((n[1], n[2], n[3]) for n in cells if abs(n[0] - y) <= tol)}, y])
        out.sort(key=lambda b: b[2])
    head = [l for l in d["lab"] if l[0] < top - pitch and l[1] > edge - 40 and not keyword(l[3])]
    return head, [(n, {k: [(x0 - edge, x1 - edge, v) for x0, x1, v in vals] for k, vals in rr.items()}, y) for n, rr, y in out]

def surname(c):
    w = [x for x in re.sub(r"[^A-Za-z' -]", "", c).split() if x.lower() not in ("jr", "sr", "ii", "iii")]
    return w[-1].lower().replace("-", "")

def which(head, cert):
    """the contest whose candidates' surnames stand above the columns; -> (contest, the candidates named), {candidate: x}"""
    words = [(w.lower().replace("-", ""), (l[1] + l[2]) / 2) for l in head for w in re.findall(r"[A-Za-z'-]{3,}", l[3])]
    best = None
    for key, cands in cert.items():
        if not sum(cands.values()): continue
        found = {}
        for c in cands:
            m = [x for w, x in words if difflib.SequenceMatcher(None, w, surname(c)).ratio() >= 0.8]
            first = re.findall(r"[A-Za-z']{3,}", c)[0].lower()
            if m and any(difflib.SequenceMatcher(None, w, first).ratio() >= 0.8 for w, x in words): found[c] = m[0]
        if found and (best is None or len(found) > len(best[1])): best = (key, found)
    if not best: return None, {}
    return (best[0], tuple(sorted(best[1]))), best[1]

def alts(v):
    """a figure as read and as it may have stood: (value, changes made)"""
    out = [(v, 0)]; t = str(v)
    if len(t) >= 2 and t[-1] == "1": out.append((int(t[:-1]), 2))
    if len(t) >= 2 and t[0] == "1" and t[1] != "0": out.append((int(t[1:]), 2))
    return out

def figures(blk, cols):
    """one precinct block -> {column index: (Total, sum of the three rows or None)}"""
    def cell(kind, i):
        m = [v for x0, x1, v in blk.get(kind, []) if abs((x0 + x1) / 2 - cols[i]) < 60 or x0 - 15 < cols[i] < x1 + 15]
        return m[0] if m else None
    out = {}
    for i in range(len(cols)):
        t = cell("T", i); parts = [cell(k, i) for k in ("ED", "AV", "EV")]
        if t is not None:
            # the Total and its three rows must agree. An unread row may be a 0; a colon or a rule read as a 1 at
            # either end of a figure is dropped. The reading with the fewest such changes that agrees is taken.
            fits = []
            for tv in alts(t):
                for pv in itertools.product(*[alts(x) if x is not None else [(0, 1)] for x in parts]):
                    if sum(v for v, c in pv) == tv[0]: fits.append((tv[1] + sum(c for v, c in pv), tv[0], [v for v, c in pv]))
            fits.sort(key=lambda f: f[0])
            if fits and (len(fits) == 1 or fits[0][0] < fits[1][0] or fits[0][1] == fits[1][1]): t, parts = fits[0][1], fits[0][2]
        if t is None and None in parts and any(x is not None for x in parts): t = sum(x or 0 for x in parts)   # no Total read: the rows read, an unread row as 0 (unproved)
        out[i] = (t, sum(parts) if None not in parts else None, parts)
    return out

def read(pieces, cert, cells=None):
    runs = collections.OrderedDict()             # (contest, candidates on the page) -> [(name, block, columns of its page)]
    for pg, d in enumerate(pages(pieces, cells)):
        head, bl = blocks(d)
        key, found = which(head, cert) if bl else (None, {})
        if not key: continue
        for j, b in enumerate(bl): runs.setdefault(key, []).append(((pg, j), [b[0], b[1], None, pg + 1]))
    merged = collections.OrderedDict()           # a page with one heading unread still belongs with its fellows
    for (key, named), bl in sorted(runs.items(), key=lambda kv: -len(kv[0][1])):
        home = next((k for k in merged if k[0] == key and set(k[1]) & set(named)), None)
        if home: merged[home] += [(pg, b) for pg, b in bl]
        else: merged[(key, named)] = list(bl)
    runs = collections.OrderedDict((k, [b for pg, b in sorted(v, key=lambda x: x[0])]) for k, v in merged.items())
    global closing; closing = {}
    for key, bl in runs.items():                 # every contest closes with the precincts' total and a "Cumulative" block: ballots of no precinct
        cut = next((i for i, b in enumerate(bl) if b[0] == "@total" or re.search(r"(?i)cumulative", b[0])), len(bl))
        closing[key] = {("cum" if "@" not in b[0] else "tot"): b for b in bl[cut:] if b[0] == "@total" or re.search(r"(?i)cumulative", b[0])}
        del bl[cut:]
        while bl and not re.search(r"(?i)twp|township|city of|village|precinct", bl[-1][0]): bl.pop()
    for key, bl in runs.items():                 # columns: where the figures of all the contest's pages stand, measured from the row labels
        cols = cluster([(x0 + x1) / 2 for b in bl for vals in b[1].values() for x0, x1, v in vals], 60)
        for b in bl + list(closing[key].values()): b[2] = cols
    return runs

def canon_names(runs):
    """the county's precincts in the order every contest lists them, each name voted on by the contests that list them all"""
    wide = [bl for (key, _), bl in runs.items() if key[0] in ("governor", "senate")]
    N = collections.Counter(len(b) for b in wide).most_common(1)[0][0]
    full = [b for b in wide if len(b) == N]
    canon = []
    for i in range(N):
        votes = collections.Counter(re.sub(r"\W+$", "", re.sub(r"(?i)precinct\s*(\d)", r"Precinct \1", b[i][0])) for b in full if b[i][0])
        canon.append(votes.most_common(1)[0][0] if votes else "")
    place = lambda n: re.sub(r"[^a-z]", "", re.sub(r"(?i),?\s*precinct.*$", "", n).lower())
    for i, n in enumerate(canon):                # "Burlington Township, Precinct" with its number on the next line, unread
        if not re.search(r"\d$", n):
            k = 1 + sum(1 for m in canon[:i] if place(m) == place(n))
            canon[i] = re.sub(r"(?i),?\s*precinct\W*$", "", n) + ", Precinct %d" % k
    return canon

def one(i, cells, want, table, used, key, cand, canon, idx):
    """column i as the candidate's line if its cells add up to want; -> (i, values) or None"""
    if i in used or len(cells) != len([x for x in idx if x is not None]): return None
    base = [t if t is not None else s for ci, t, s in cells]
    open_ = [j for j, (ci, t, s) in enumerate(cells) if t is None or s is None or t != s]
    if len(open_) == 1 and want and sum(base[j] or 0 for j in range(len(base)) if j != open_[0]) <= want:
        # every other precinct proved by its own rows: this one is what is left of the total. Taken only where it is
        # one of the readings of the cell, or the cell was not read at all
        j = open_[0]; rest = want - sum(base[k] for k in range(len(base)) if k != j)
        ci, t, s = cells[j]
        seen = {v for x in (t, s) if x is not None for v, c in alts(x)}
        if rest in seen or not seen or (t is None and rest < want / 4):
            if base[j] != rest: inferred.append((key, cand, canon[ci], rest, "read as %s, rows %s" % (t, s)))
            base[j] = rest
    if None in base: return None
    if sum(base) == want: return (i, base)
    doubt = [j for j, (ci, t, s) in enumerate(cells) if t is not None and s is not None and t != s]
    for r in (1, 2):                 # a misread Total put right from the three rows above it
        for sw in itertools.combinations(doubt, r):
            alt = list(base)
            for j in sw: alt[j] = cells[j][2]
            if sum(alt) == want: return (i, alt)

def settle(runs, canon, cert):
    out, rep = [], []
    hits, miss = {}, {}
    global inferred; inferred = []
    for (key, named), bl in runs.items():
        idx = list(range(len(bl))) if len(bl) == len(canon) else align([b[0] for b in bl], canon)
        ncol = collections.Counter(len(b[2]) for b in bl).most_common(1)[0][0]
        table = {}                               # column -> [(precinct index, Total, parts sum)]
        for b, ci in zip(bl, idx):
            if ci is None or len(b[2]) != ncol: continue
            for i, (t, s, parts) in figures(b[1], b[2]).items(): table.setdefault(i, []).append((ci, t, s))
        used = set()
        for cand, want in sorted(cert[key].items(), key=lambda kv: -kv[1]):
            if cand not in named or (key, cand) in hits: continue
            hit = None
            for i, cells in table.items():
                # the precincts add up to the certified figure less the ballots of no precinct (the Cumulative block), or to
                # the printed total of the precincts where that is within five of the certified figure
                wants = []
                cl = closing.get((key, named), {})
                if "cum" in cl:
                    t, sm, parts = figures(cl["cum"][1], cl["cum"][2])[i]
                    if (t if t is not None else sm) is not None: wants.append(want - (t if t is not None else sm))
                if "tot" in cl:
                    t = figures(cl["tot"][1], cl["tot"][2])[i][0]
                    if t is not None and 0 <= want - t <= 5: wants.append(t)
                if not wants: wants = [want]
                for want_p in dict.fromkeys(wants):
                    hit = one(i, cells, want_p, table, used, key, cand, canon, idx)
                    if hit: break
                if hit: break
            if hit and want:
                used.add(hit[0])
                for (ci, t, s), v in zip(table[hit[0]], hit[1]): out.append((canon[ci], key[0], key[1], cand, v))
            got = None
            if not hit:
                near = [(abs(sum(x for x in [t if t is not None else s for ci, t, s in c] if x is not None) - want), i) for i, c in table.items() if i not in used]
                if near: got = "nearest column off by %d of %d cells %d" % (min(near)[0], len(table[min(near)[1]]), sum(1 for ci, t, s in table[min(near)[1]] if t is None and s is None))
            if hit: hits[key, cand] = True
            else: miss[key, cand] = got or "%d precincts" % len(bl)
    for key, cands in cert.items():
        for cand, want in cands.items():
            if sum(cands.values()): rep.append((key[0], key[1], cand, want, want if (key, cand) in hits or not want else None, miss.get((key, cand), "not found")))
    return out, rep

if __name__ == "__main__":
    county = sys.argv[2]
    cert = certified(county)
    runs = read(sys.argv[1], cert)
    canon = canon_names(runs)
    print(len(canon), "precincts:", "; ".join(canon))
    for k, b in runs.items(): print(k[0], len(k[1]), "named;", len(b), "blocks")
    out, rep = settle(runs, canon, cert)
    notes = list(inferred)
    if os.environ.get("CELLS"):                  # a second reading with the single figures cells.py read: a line it proves and the first did not is added
        out2, rep2 = settle(read(sys.argv[1], cert, os.environ["CELLS"]), canon, cert)
        have = {(r[0], r[1], r[2]) for r in rep if r[3] == r[4]}
        add = {(r[0], r[1], r[2]) for r in rep2 if r[3] == r[4]} - have
        out += [r for r in out2 if (r[1], r[2], r[3]) in add]
        rep = [r2 if (r2[0], r2[1], r2[2]) in add else r for r, r2 in zip(rep, rep2)]
        notes += [n for n in inferred if (n[0][0], n[0][1], n[1]) in add]
    for r in rep:
        if r[3] != r[4]: print("NOT EQUAL", r)
    for r in notes: print("one cell taken as the printed total less the other precincts:", r)
    print("lines equal to certified:", sum(r[3] == r[4] for r in rep), "of", len(rep), "votes", sum(r[3] for r in rep if r[3] == r[4]), "of", sum(c for k in cert for c in cert[k].values()))
    if len(sys.argv) > 3:
        fx = fixes()
        got = {(r[0], r[1], r[2]) for r in rep if r[3] == r[4]}
        whole = {(o, s) for (o, s), cands in cert.items() if sum(cands.values())
                 and all((o, s, c) in got for c, v in cands.items() if v * 100 >= sum(cands.values()))}
        out = [r for r in out if (r[1], r[2]) in whole]
        print("contests written:", ", ".join(sorted(contest(o, s) for o, s in whole)) or "none")
        with open(sys.argv[3], "w", newline="") as fh:
            w = csv.writer(fh, lineterminator="\n"); w.writerow(["precinct", "contest", "candidate", "votes"])
            for p, o, s, cand, v in out: w.writerow([fx.get((county, p), p), contest(o, s), cand, v])
