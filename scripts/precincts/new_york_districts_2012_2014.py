#!/usr/bin/env python3
"""New York U.S. House, state Senate and Assembly by election district, 2012 and 2014 → {year}/NY.official.parquet (those offices replaced).

  python3 scripts/precincts/new_york_districts_2012_2014.py 2012|2014

Sources: the State Board's canvass gives every county's votes in every district (split_official.new_york_by_county): the certified totals and
the names, districts and parties used here. New York City comes from the Board of Elections' election-district files (the 2012 workbook;
2014, a CSV per contest from vote.nyc). Elsewhere OpenElections' transcription supplies the district names, and an election district is used
only when the county board's own document shows its votes together (new_york_2012_2014.trace), or when the transcription adds up to the
certified county total exactly and at least three quarters of its figures stand on that contest's pages. The rest of each certified total
goes on a COUNTY FLOATING line.
"""
import bisect
import collections
import csv
import difflib
import glob
import itertools
import os
import re
import sys

import pandas as pd

import new_york_2012_2014 as N
from split_official import COLS, county_fips, new_york_by_county

Y = int(sys.argv[1]) if __name__ == "__main__" else 2012
RAW = "data-entry/precincts/raw/"
OFFICES = ("USH", "SLDU", "SLDL")
CONTROL = "--control" in sys.argv  # test the test: the other year's documents, nothing written
N.Y = 4026 - Y if CONTROL else Y
N.D = f"{RAW}official/ny/{N.Y}/county/"
NYC = N.NYC
WI = ("WRITE-IN", "")


def surname(n):
    n = str(n).upper()
    if "," in n and not re.search(r",\s*(JR|SR|II|III|IV)\b", n):
        n = n.split(",")[0]
    w = [x for x in re.sub(r"[^A-Z\- ]", "", re.sub(r"\(.*?\)", "", n.replace("'", ""))).split() if x not in ("JR", "SR", "II", "III", "IV")]
    return w[-1] if w else ""


def close(a, b):
    return a == b or (min(len(a), len(b)) >= 4 and difflib.SequenceMatcher(None, a, b).ratio() >= .8)


def match(name, keys):
    """the certified candidate a printed name means"""
    s = surname(name)
    hit = [k for k in keys if surname(k[0]) == s] or [k for k in keys if close(surname(k[0]), s)]
    if not hit:  # "Haskell-Thompson", "La Valle"
        t = re.sub("[^A-Z]", "", str(name).upper().split(",")[0]) if "," in str(name) else s.split("-")[-1]
        hit = [k for k in keys if t and re.sub("[^A-Z]", "", re.sub(r"\b(JR|SR|II|III|IV)\b", "", str(k[0]).upper())).endswith(t) and len(t) >= 5]
    if not hit:
        w = re.sub(r"[^A-Z\- ]", " ", str(name).upper().replace("'", "")).split()
        hit = [k for k in keys if surname(k[0]) in w or all(x in w for x in surname(k[0]).split("-"))]
    return hit[0] if len(hit) == 1 else None


def number(x):
    try:
        return int(float(str(x).replace(",", "")))
    except ValueError:
        return 0


def city(cert):
    """{(office, county, district): {district label: {candidate: votes}}}"""
    out = collections.defaultdict(lambda: collections.defaultdict(collections.Counter))
    miss = collections.Counter()

    def put(o, f, d, p, name, v):
        t = cert.get((o, f, d))
        if t is None or not v:
            if v:
                miss[o, f, d, "no such district"] += v
            return
        k = WI if re.match(r"(?i)scatter|write", str(name)) or "(WRITE-IN)" in str(name).upper() else match(name, [k for k in t if k != WI])
        if k is None:
            miss[o, f, d, name] += v
        else:
            out[o, f, d][p][k] += v
    if Y == 2012:
        path = f"{RAW}official/ny/2012/county/New York NY 2012nyc.xls"
        b = pd.read_excel(path, sheet_name="Pres and Senate", header=1)
        boro = {number(r["AD-ED"]): NYC[r["Borough"]] for r in b[b["AD-ED"].notna()].to_dict("records")}
        for o, sheet, key in (("USH", "Congress", "CD"), ("SLDU", "State Senate", "SD")):
            d = pd.read_excel(path, sheet_name=sheet, header=None)
            head = list(zip(d.iloc[0].ffill(), d.iloc[1]))
            for r in d.iloc[2:].itertuples(index=False):
                e = number(r[1]) if pd.notna(r[1]) else 0
                if e not in boro:
                    continue
                own = str(number(r[0]))
                for (h, n), v in zip(head[2:], r[2:]):
                    if n == "Scattered":
                        put(o, boro[e], own, str(e), "Scattered", number(v) if pd.notna(v) else 0)
                    elif isinstance(h, str) and isinstance(n, str) and n != "Undervotes" and pd.notna(v):
                        put(o, boro[e], str(int(h.split()[1])), str(e), re.sub(r" (D|R|C|WF|I|G|L|SWP|Tax Cuts Now|School Choice)$", "", n), number(v))
        d = pd.read_excel(path, sheet_name="State Assembly")
        for r in d.to_dict("records"):
            e = number(r["AD-ED"]) if pd.notna(r["AD-ED"]) else 0
            if e in boro:
                a = str(e // 1000)
                put("SLDL", boro[e], a, str(e), "Scattered", number(r["Scattered"]) if pd.notna(r["Scattered"]) else 0)
                L = list(r.items())
                for i, (h, n) in enumerate(L):
                    if h.startswith("Cand") and isinstance(n, str) and pd.notna(L[i + 1][1]):
                        put("SLDL", boro[e], a, str(e), re.split(r"\s{2,}", n)[-1], number(L[i + 1][1]))
    else:
        for path in glob.glob(f"{RAW}official/ny/2014/nyc/*EDLevel.csv"):
            m = re.search(r"\d+(\w[\w ]*?) (Representative in Congress|State Senator|Member of the Assembly) (\d+)", os.path.basename(path))
            if not m or m[1] == "Crossover":  # the boroughs' own files hold the same districts
                continue
            o = {"R": "USH", "S": "SLDU", "M": "SLDL"}[m[2][0]]
            for r in csv.DictReader(open(path, encoding="utf-8-sig")):
                if r["Unit Name"] not in ("Public Counter", "Emergency", "Absentee/Military", "Federal", "Affidavit", "Manually Counted Emergency", "Special Presidential"):
                    put(o, NYC[r["County"]], m[3], f"{int(r['AD'])}{int(r['ED']):03d}", r["Unit Name"], number(r["Tally"]))
    for k, v in miss.most_common(25):
        print("   city, not matched:", k, v)
    return out


def suffolk(cert):
    """fixed width: a contest line, a line per party line ("0044CLa Valle, Kenneth P  REP…"), then "0068E0001…" with four digits per party line"""
    town = dict(zip("0123456789", ("Shelter Island", "Brookhaven", "Huntington", "Islip", "Babylon", "Smithtown", "Southampton", "East Hampton", "Southold", "Riverhead")))
    out, now, order = collections.defaultdict(dict), None, []
    for l in N.text("Suffolk NY 12GE_cer" if Y == 2012 else "Suffolk NY 14GE_cer"):
        if re.match(r"\d{4}R", l):
            m = re.match(r"\d{4}R(Representative in Congress|(?:New York )?State Senator|Member of Assembly), (\d+)", l)
            now, order = m and ({"R": "USH", "M": "SLDL"}.get(m[1][0], "SLDU"), m[2]), []
        elif now and l[4:5] == "C":
            order.append(match(l[5:32].strip(), [k for k in cert[now[0], "36103", now[1]] if k != WI]) or WI)
        elif now and l[4:5] == "E":
            s, t = l.rstrip(), collections.Counter()
            for i, k in enumerate(order):
                t[k] += int(s[len(s) - 4 * (len(order) - i):][:4])
            out[now][f"{town[l[5]]} #: {int(l[6:9]):02d}"] = t
    return out


def niagara(cert):
    """2012: a page per candidate, "Niagara Falls/003/001....262\""""
    out = collections.defaultdict(lambda: collections.defaultdict(collections.Counter))
    for path in glob.glob(N.D + "Niagara NY 2012*_dist.htm") if Y == 2012 else []:
        L = re.sub(r"<[^>]+>", "\n", open(path, encoding="latin-1").read()).split("\n")
        m = next((m for l in L if (m := re.search(r"FOR (REPRESENTATIVE IN CONGRESS|STATE SENATOR|MEMBER OF ASSEMBLY) (\d+)\w\w DISTRICT: (.*)", l))), None)
        if m:
            c = {"R": "USH", "S": "SLDU", "M": "SLDL"}[m[1][0]], m[2]
            k = match(m[3], [k for k in cert[c[0], "36063", c[1]] if k != WI]) or WI
            for l in L:
                if q := re.match(r"\s*([A-Z][\w .]*?)/(\d+)/(\d+)\.+(\d+)\s*$", l):
                    out[c][f"{q[1]}/{q[2]}/{q[3]}"][k] += int(q[4])
    return out


def onondaga(cert):
    """2012 recanvass: "SPAFFORD | 01| 532 | 188 | …", the town or city ward on its first district's line, columns A (whole number) to L"""
    out, on, town = collections.defaultdict(lambda: collections.defaultdict(collections.Counter)), False, ""
    c = ("USH", "24")
    who = [next((k for k in cert["USH", "36067", "24"] if surname(k[0]) == n), WI) for n in ("MAFFEI", "BUERKLE", "BUERKLE", "MAFFEI", "BUERKLE", "ROZUM", "")]
    for l in N.text("Onondaga NY GE12 RECANVASS") if Y == 2012 else []:
        if re.search(r"SUMMARY|STATE SENATOR|UNITED STATES SENATOR", l):
            on = False
        elif "REPRESENTATIVE IN CONGRESS-ONONDAGA" in l:
            on = True
        m = on and re.match(r"\s*([A-Z0-9][A-Z0-9 ]*?)?\s*\|\s*(\d\d)\|(.*)", l)
        if m:
            town = m[1] or town
            v = [int(x) for x in re.findall(r"\d+", m[3])][1:8]
            w = re.match(r"(\d+)\w\w WARD", town)
            p = f"W{int(w[1]):02d} D{m[2]}" if w else f"{town} {m[2]}"
            for k, z in zip(who, v):
                out[c][p][k] += z
    return out


def wayne(cert):
    """a line per party line and district (ward, district, machine, …, total), the town on its own total line (2012) or in its own column (2014)"""
    out, now, buf = collections.defaultdict(lambda: collections.defaultdict(collections.Counter)), None, []
    head = re.compile(r"(REP(?:RESENTATIVE)?\s+IN CONGRESS|STATE SENAT\w*|MEMBER OF (?:THE )?ASSEMBLY)\D*(\d+)")

    def contest(t):
        m = head.search(t.upper())
        c = m and ({"R": "USH", "S": "SLDU", "M": "SLDL"}[m[1][0]], m[2])
        return c if c and (c[0], "36117", c[1]) in cert else None

    def name(n):
        return match(n, [k for k in cert[now[0], "36117", now[1]] if k != WI]) or WI
    if Y == 2014:
        for r in csv.reader(open(glob.glob(N.D + "Wayne Co GE14*.csv")[0], encoding="latin-1")):
            if "* * *" in r[3]:
                now = contest(r[3])
            elif now and r[7] and r[8].isdigit() and not re.search(r"(?i)blank|void|under|over", r[4]):
                out[now][f"{r[7]} {int(r[8])}"][name(r[4])] += int(r[9] or 0) + int(r[10] or 0) + int(r[11] or 0)
        return out
    for l in N.text("Wayne NY GE12"):
        m = re.search(r"Pos \w+\s+(.*?)\s*\* \*", l)
        if m:
            now, buf = contest(m[1]), []
        m = re.match(r"\s*(\S.*?)\s{2,}([A-Z]{3,6})\s+(\d\d)\s+(\d\d)\s+([\d,]+)\s+([\d,]+)\s+([\d,]+)(.*)", l)
        if m and now:
            buf.append((m[1], m[4], sum(int(x.replace(",", "")) for x in m.group(5, 6, 7))))
        elif now and buf and (m := re.match(r"\s{20,}([A-Z][a-z][A-Za-z ]+?)\s{3,}[\d,]+\s+[\d,]+", l)):
            for n, d, v in buf:
                if re.search(r"(?i)blank|void|under|over", n):
                    continue
                out[now][f"{m[1]} {int(d)}"][name(n)] += v
            buf = []
    return out


# The county's own sheet is within 1% of the certified total but not equal to it, read by its column headings (0 = whole number)
HEADED = {(2012, "USH", "36039", "19"): {"GIBSON": (2, 3, 5), "SCHREIBMAN": (1, 6)}, (2012, "SLDL", "36015", "124"): {"FRIEND": (1,)}}


class Document:
    """one county document, its rows marked with the contests they belong to: a contest's section runs from a line that names one of its
    candidates (or its office and district) to the next line that names another contest's"""

    def __init__(self, name, R, contests):
        self.rows, self.at = R, []
        self.grid = name.lower().endswith(("xls", "xlsx", "csv", "htm", "html"))
        self.scan = name.endswith("jsonl")
        by = collections.defaultdict(set)
        for c, names in contests.items():
            for n in names:
                by[n].add(c)
        rx = re.compile(r"\b(" + "|".join(sorted(map(re.escape, by), key=len, reverse=True)) + r")\b") if by else None
        now, last = set(), -99
        whole = name.startswith("Rensselaer NY 2014")  # contests side by side down one sheet
        self.named = collections.defaultdict(lambda: collections.defaultdict(list))
        head = {"USH": r"CONGRESS", "SLDU": r"SENAT", "SLDL": r"ASSEMBL"}
        for i, (_, t, n) in enumerate(R):
            u = t.upper().replace("'", "").replace("\u2019", "")
            if self.grid and i and R[i - 1][0] != R[i][0]:  # a new sheet
                now, last = set(), -99
            m = self.grid and re.match(r"(\d+)\D{0,3}(Congress|Senate|Assembly)$", str(R[i][0]))  # Erie: a sheet per contest
            if m or whole:
                self.at.append(frozenset(contests if whole else {({"C": "USH", "S": "SLDU", "A": "SLDL"}[m[2][0]], m[1])} & set(contests)))
                continue
            f = set(rx.findall(u)) if rx else set()
            c = set().union(*(by[x] for x in f)) if f else set()
            if len(n) <= 3 and not re.search(r"UNITED STATES SEN|U\. ?S\. SEN|\bUS SEN|SUPREME|JUSTICE", u):  # a heading: "MEMBER OF ASSEMBLY 133RD DISTRICT"
                for o, w in head.items():
                    if re.search(w, u):
                        near = [q for q in contests if q[0] == o]
                        for at in (u, " ".join(r[1].upper() for r in R[max(0, i - 1):i + 3])):
                            hit = {q for q in near if re.search(rf"(?<!\d){q[1]}(?!\d)(?!,)", at)}
                            if hit:
                                break
                        c |= hit or (set(near) if len(near) == 1 else set())
            if c and not (now and len(n) > 3):  # a write-in's name beside a district's figures changes nothing
                now = (now | c) if i - last <= 14 and not (now & c) else (now & c or c) if i - last <= 14 else c
                last = i
            if f:
                if len(f) == 1:
                    for z in {x[1] for x in n} or ({x[1] for x in R[i + 1][2]} if i + 1 < len(R) else set()):
                        self.named[min(f)][z].append(i)
            elif not c and re.search(r"(?i)governor|president|comptroller|attorney general|supreme court|proposition|proposal|justice|county (?:clerk|court|judge|executive)|sheriff|coroner|surrogate", t) and not n:
                now, last = set(), i  # another office's heading
            self.at.append(frozenset(now))

    def sets(self, c):
        """the figures that stand together in the contest's section: rows, pairs of rows, and columns"""
        out, cols = [], collections.defaultdict(collections.Counter)
        for i, (pg, _, n) in enumerate(self.rows):
            if c not in self.at[i] or not n:
                continue
            out.append(collections.Counter(x[1] for x in n))
            if i + 1 < len(self.rows) and re.match(r"(?i)\s*(?:abs|affid)", self.rows[i + 1][1]):  # with the absentee line below it
                q = [x[1] for x in n]
                for x in self.rows[i + 1][2]:
                    q[min(range(len(n)), key=lambda j: abs(n[j][0] - x[0]))] += x[1]
                out.append(collections.Counter(q))
            for x in n:
                for b in ((x[0],) if self.grid else (round(x[0] / 5), round(x[0] / 5 + .5) + .5)):
                    for w in (i // 40, (i + 20) // 40 + .5):
                        cols[pg, b, w][x[1]] += 1
        return out, [s for s in cols.values() if 3 <= sum(s.values()) <= 45]


def shown(D, c, lines):
    """{precinct: lines {(surname, party, n): votes}} → the precincts whose figures the documents show together in contest c's section.
    Each way a document can be laid out is scored apart and must fit most of the contest: three or more figures together, 40% of the votes;
    fewer figures, 90%. (Against the other year's documents, --control, no layout passes.)"""
    size = {p: sum(L.values()) for p, L in lines.items()}
    total, ok = sum(size.values()) or 1, set()
    for d in D:
        R, C = d.sets(c)
        way = collections.defaultdict(set)
        for tag, S in (("row", R), ("col", C)):
            idx = collections.defaultdict(set)
            for i, s in enumerate(S):
                for z in s:
                    idx[z].add(i)
            for p, L in lines.items():
                v = [z for z in L.values() if z]
                cand = collections.Counter()
                for k, z in L.items():
                    cand[k[0]] += z
                w = [z for z in cand.values() if z]
                for kind, q in (("lines", v), ("candidates", w)):
                    if q and (len(q) >= 2 or q[0] >= 20):
                        need = collections.Counter(q)
                        if any(all(S[i][z] >= m for z, m in need.items()) for i in set.intersection(*[idx.get(z, set()) for z in q])):
                            way[tag, kind].add(p)
                if tag == "row" and d.scan and len(v) >= 3:  # a scan's row loses a cell or two
                    big = [z for z in v if z >= 5]
                    if len(big) >= 3 and any(max(v) in s and sum(z in s for z in big) >= max(3, .7 * len(big)) for s in S):
                        way["row", "lines"].add(p)
        for p, L in lines.items():  # a district's page: a line per candidate
            cand = collections.Counter()
            for k, z in L.items():
                cand[k[0]] += z
            for kind, need in (("lines", [(k[0], z) for k, z in L.items() if z and k[0]]), ("candidates", [(k, z) for k, z in cand.items() if z and k])):
                A = [d.named.get(n, {}).get(z, []) for n, z in need]
                if len(need) >= 2 and all(A) and any(all((j := bisect.bisect_left(a, i - 25)) < len(a) and a[j] <= i + 25 for a in A) for i in A[0]):
                    way["named", kind].add(p)
        for (tag, kind), P in way.items():
            n = [len([z for z in L.values() if z]) if kind == "lines" else len({k[0] for k, z in L.items() if z}) for L in lines.values() if sum(L.values())]
            strong = sorted(n)[len(n) // 2] >= 3
            if sum(size[p] for p in P) >= (.4 if strong else .9) * total:
                ok |= P
    return ok


def tables(d, c):
    """the contest's section as tables: [(labels, rows of figures)], columns lined up by index from the right or by their place on the page"""
    here = [(i, r) for i, r in enumerate(d.rows) if c in d.at[i]]
    runs = []
    for i, r in here:
        if not runs or runs[-1][-1][0] < i - 1:
            runs.append([])
        runs[-1].append((i, r))
    out = headed(d, here) + lined_up(d, here)
    for r in sorted(runs, key=len, reverse=True)[:3] if len(runs) > 1 else []:
        out += headed(d, r) + lined_up(d, r)
    alone = [(i, r) for i, r in here if d.at[i] == {c}]
    return out + (headed(d, alone) + lined_up(d, alone) if len(alone) < len(here) else [])


def lined_up(d, here):
    town, ward, seq = "", "", []
    for i, (pg, t, n) in here:
        lab = (t.split("|")[0] if d.grid else t[: int(n[0][2])] if n else t).strip(" .|")
        if d.grid and "|" in t:
            lab = " ".join(x.strip() for x in t.split("|")[:3])
        m = re.match(r"\s*Ward: (\d+)", t)
        if m:
            ward = m[1]
            continue
        if len(n) < 2:
            if re.match(r"[A-Za-z][A-Za-z.' ]{2,24}(?: ?- ?Page \d+)?$", lab) and not re.search(r"(?i)vote|elect|blank|void|write|page \d+$|scatter", lab) or re.search(r"(?i)- ?Page \d+$|- Section", lab):
                town, ward = re.sub(r"(?i)\s*- ?(Page \d+|Section.*)$", "", lab), ""
            continue
        if not d.grid and lab.isdigit():
            lab = f"{lab}"
        whole = t if d.grid else lab
        if re.search(r"(?i)total|county|percent|registr|vote for|district \d+ \(|page \d|\d:\d\d", whole):
            continue
        full = lab if re.match(r"[A-Za-z]{4}", lab) and not re.match(r"(?i)ward|dist|ED\b|W:|LD ", lab) else f"{town} {ward} {lab}"
        if seq and (re.match(r"(?i)abs|affid", lab) ):  # the absentee line under a district
            full = seq[-1][1] if seq[-1][1].startswith("+ ") else "+ " + seq[-1][1]
        lead = [x[1] for x in n[:3]]
        seq.append((pg, full, n, lead, t))
    out = []
    if len(seq) >= 2:
        w = collections.Counter(len(x[2]) for x in seq).most_common(1)[0][0]
        for k in range(max(1, w - 2), min(15, w) + 1):  # from the right
            rows = [x for x in seq if len(x[2]) >= k]
            def name(x):
                if d.grid or x[1].startswith("+ "):
                    return f"{x[1]} {' '.join(str(z[1]) for z in x[2][:-k])}".strip()
                own = x[4][: int(x[2][-k][2])].strip(" .|")
                return own if re.search(r"[A-Za-z]{2}", own) else f"{x[1]} {own}".strip()
            out.append(([name(x) for x in rows], [[z[1] for z in x[2][-k:]] for x in rows]))
        for gap in (.5,) if d.grid else (2.2, 5):
            rows, labs, bad = [], [], False  # by place
            edges = {}
            for pg in {x[0] for x in seq}:
                xs = sorted(z[0] if d.grid else z[0] + (len(str(z[1])) + (z[1] >= 1000)) / 2 for x in seq if x[0] == pg for z in x[2])
                e = [xs[0]]
                for a, b in zip(xs, xs[1:]):
                    if b - a > gap:
                        e.append(b)
                edges[pg] = e
            n = collections.Counter(len(e) for e in edges.values()).most_common(1)[0][0]
            if n <= 18:
                for x in seq:
                    e = edges[x[0]]
                    r = [0] * max(n, len(e))
                    for z in x[2]:
                        q = z[0] if d.grid else z[0] + (len(str(z[1])) + (z[1] >= 1000)) / 2
                        r[bisect.bisect_right(e, q + 1e-6) - 1] += z[1]
                    rows.append(r[:n] if len(e) >= n else r)
                    own = None if d.grid or x[1].startswith("+ ") else re.match(r"\s*(\S.*?)\s{3,}[\d,]+(?:\s|$)", x[4])
                    labs.append(own[1] if own and re.search(r"[A-Za-z]{2}", own[1]) and not re.match(r"(?i)ward|W:", own[1]) else f"{x[1]} {' '.join(str(v) for v in x[3][:2]) if d.grid else x[3][0] if x[3][0] < 100 else ''}".strip())
                out.append((labs, rows))
    return out


def headed(d, here):
    """the NTS recanvass report: "Halfmoon - Page 1", a header with "Whole Number" over the first column, "W:000 D:002" or "  001" rows with blanks left out"""
    town, ward, at, L, R = "", "", [], [], []
    for i, (pg, t, n) in here:
        if m := re.match(r"\s*(\S.*?) - (?:Page|Section) \d+", t):
            town, ward = m[1], ""
        elif m := re.match(r"\s*Ward: (\d+)", t):
            ward = f"W:{m[1]}"
        elif "Whole Number" in t:
            at = [(m.start() + m.end()) / 2 for m in re.finditer(r"\S+(?: \S+)*", t)]
        elif at and n and re.match(r"\s*(?:W:\d+ D:\d+|\d{3}\s|\d+(?:\s|$))", t):
            m = re.match(r"\s*(W:\d+ D:\d+|\d{3}(?=\s))", t)
            lab = m[1] if m and (len(m[1]) > 3 or n[0][0] < at[0] - 12) else ""
            q = [0] * len(at)
            for x, z, a in n:
                if lab and a < t.index(lab) + len(lab):
                    continue
                q[min(range(len(at)), key=lambda j: abs(at[j] - x))] += z
            L.append(f"{town} {ward} {lab or 1}")
            R.append(q)
    if not R:
        return []
    w = collections.Counter(map(len, R)).most_common(1)[0][0]
    return [(L, [(q + [0] * w)[:max(w, len(q))] for q in R])] if all(len(q) <= w for q in R) else [(L, [(q + [0] * 20)[:20] for q in R])]


def no_subtotals(L, R):
    """without the rows that repeat the sum of the rows above them (a town's or a page's total)"""
    keep, starts = [], [0]
    for l, r in zip(L, R):
        for a in reversed(starts[-4:] if starts[0] in starts[-4:] else starts[:1] + starts[-4:]):
            s = [sum(x[1][j] for x in keep[a:]) for j in range(len(r))]
            big = [j for j in range(len(r)) if s[j] or r[j]]
            if len(keep) - a >= 2 and len(big) >= 2 and sum(r) > 20 and sum(s[j] == r[j] for j in big) >= max(2, len(big) - 1):
                starts.append(len(keep))
                break
        else:
            keep.append((l, r))
    return [x[0] for x in keep], [x[1] for x in keep]


def columns(rows, t, taken=()):
    """the fewest columns that add up to the certified figure, neighbours first"""
    s = [sum(c) for c in zip(*rows)]
    for k in range(1, 9):
        for a in range(len(s) - k + 1):
            if sum(s[a:a + k]) == t and all(s[a:a + k]) and not set(range(a, a + k)) & set(taken):
                return tuple(range(a, a + k))
    use = [j for j, z in enumerate(s) if 0 < z <= t and j not in taken]
    for k in range(2, min(6, len(use)) + 1):
        for q in itertools.combinations(use, k):
            if sum(s[j] for j in q) == t:
                return q
    return None


def read_table(D, c, t):
    """the contest's own table, when its columns add up to the certified county total of every candidate"""
    want = sorted(((z, k) for k, z in t.items() if k != WI and z), key=lambda z: -z[0])
    if not want or want[0][0] < 50:
        return {}
    for d in D:
        for labs, rows in tables(d, c):
            for L, R in ((labs, rows), (labs[:-1], rows[:-1]), no_subtotals(labs, rows)):
                if len(R) < (8 if len(want) == 1 else 2) or (d.scan and len(want) == 1):
                    continue
                got, taken = {}, []
                for z, k in want:
                    q = columns(R, z, taken)
                    if q is None or (len(want) == 1 and list(q) != list(range(q[0], q[0] + len(q)))):
                        break
                    got[k] = q
                    taken += q
                if len(got) == len(want):
                    P = {}
                    p = ""
                    for l, r in zip(L, R):
                        if l.startswith("+ ") and p:
                            for k, q in got.items():
                                P[p][k] += sum(r[j] for j in q)
                            continue
                        p = re.sub(r"\s+", " ", l)
                        while p in P:
                            p += "*"
                        P[p] = {k: sum(r[j] for j in q) for k, q in got.items()}
                    if len(P) >= 2:
                        return P
    return {}


def plain(p):
    """town letters and district numbers: "Niagara Falls/003/001" = "Niagara Falls Ward 3 District 1\""""
    w = re.sub(r"\bLD \d+$", "", p.upper().replace(".", ""))
    w = [x for x in re.findall(r"[A-Z]+|\d+", w) if x not in ("WARD", "DISTRICT", "DIST", "LD", "ED", "W", "D", "E", "TOWN", "CITY", "OF", "TOTAL")]
    return "".join(x for x in w if x.isalpha()), tuple(int(x) for x in w if x.isdigit() and int(x))


def rename(P, full, names=()):
    """a document's own label → the transcription's name when exactly one district there has the same votes, or the same town and numbers"""
    sig = lambda v: tuple(sorted((k, z) for k, z in v.items() if z and k != WI))
    by, cnt = collections.defaultdict(list), collections.Counter(sig(v) for v in P.values())
    for p, v in full.items():
        by[sig(v)].append(p)
    known = {}
    for n in sorted(names, key=lambda n: (-names[n], n)) if hasattr(names, "keys") else names:  # the commonest spelling
        known.setdefault(plain(n), n)
    out = {}
    def find(p):
        """the known name, once figures left on either end of the label are taken off"""
        q = p.rstrip("*")
        for z in (q, re.sub(r"^\d+ ", "", q), re.sub(r" \d+$", "", q), re.sub(r"( \d+){2}$", "", q)):
            if plain(z) in known:
                return known[plain(z)]
        return p
    for p, v in P.items():
        n = by[sig(v)][0] if len(by[sig(v)]) == 1 and cnt[sig(v)] == 1 and sum(v.values()) else find(p)
        out[n if n not in out else p] = v
    return out


def main():
    A = new_york_by_county(Y, save=False)
    cert = {k: {(c, p): int(v) for c, p, v in zip(g.candidate, g.party, g.votes)} for k, g in A.assign(district=A.district.astype(str)).groupby(["office", "county", "district"])}
    county = {v: k for k, v in county_fips("NY").items()}
    nyc = city(cert)
    direct = {} if CONTROL else {(o, f, d): P for f, reader in (("36103", suffolk), ("36063", niagara), ("36117", wayne), ("36067", onondaga)) for (o, d), P in reader(cert).items()}
    names = collections.defaultdict(dict)
    for (o, f, d), t in cert.items():
        names[f][o, d] = {surname(k[0]) for k in t if k != WI and len(surname(k[0])) > 2}
    docs = {f: [Document(b, R, names[f]) for b, R in L] for f, L in N.documents().items()}
    oe = pd.read_parquet(f"{RAW}medsl/{Y}/by_state/NY.parquet")
    called = {f: collections.Counter(g.precinct) for f, g in oe.groupby("county")}
    oe = oe[oe.office.isin(OFFICES) & ~oe.county.isin(NYC.values())].copy()
    oe["cand"] = oe.candidate.astype(str)
    oe = oe[~oe.party.astype(str).str.upper().isin(["TOTAL"]) & ~oe.cand.str.upper().str.contains(r"VOID|BLANK|BVS|\bTOTAL|UNDER|OVER ?VOTE|ABSENTEE")]
    oe = oe[~oe.precinct.str.contains(r"(?i)\btotals?\b|\bNY$|^total")]
    oe["district"] = oe.district.astype(str).str.replace(r"\.0$", "", regex=True)
    rep = oe.groupby(["office", "county", "district", "precinct", "cand", "party"]).cumcount()
    twice = (rep > 0) & (oe.party.fillna("") != "")
    pile = oe.groupby(["office", "county", "district", "precinct"])  # two districts under one name only when every line stands there twice
    twice &= pile.cumcount() >= 0
    lines, own = pile.votes.transform("size"), oe.assign(k=oe.cand + "|" + oe.party.fillna("")).groupby(["office", "county", "district", "precinct"]).k.transform("nunique")
    twice &= lines >= 2 * own
    oe["again"] = (rep > 0) & (oe.party.fillna("") != "") & ~twice  # a party line typed twice
    oe.loc[twice, "precinct"] += " #" + (rep[twice] + 1).astype(str)
    dist, key = [], []
    for o, f, d, n in zip(oe.office, oe.county, oe.district, oe.cand):  # the certified district and name, whatever the transcription's label
        own = cert.get((o, f, d), {})
        if re.search(r"WRITE|SCATTER", n.upper()):
            dist.append(d if own else None); key.append(WI)
            continue
        k = match(n, [k for k in own if k != WI])
        if k is None:
            hit = [(D, k2) for (o2, f2, D), t in cert.items() if (o2, f2) == (o, f) and (k2 := match(n, [k for k in t if k != WI]))]
            d, k = hit[0] if len(hit) == 1 else (None, None)
        dist.append(d); key.append(k)
    oe["dist"], oe["key"] = dist, key
    lost = oe[oe.dist.isna() | oe.key.isna()]
    print("transcribed lines that match no certified candidate:", int(lost.votes.sum()))
    print(lost.groupby(["office", "county", "district", "cand"]).votes.sum().sort_values(ascending=False).head(25).to_string())
    oe = oe[oe.dist.notna() & oe.key.notna()]
    trimmed = collections.Counter()
    out, tot, plc = [], collections.Counter(), collections.Counter()
    for (o, f, d), t in sorted(cert.items()):
        P, how = {}, ""
        if (o, f, d) in nyc:
            P = nyc[o, f, d]
            how = "city file"
        elif (o, f, d) in direct:
            P = rename(direct[o, f, d], {}, called.get(f, ()))
            how = f"read directly, {len(P)} districts"
        elif f not in NYC.values():
            g = oe[(oe.office == o) & (oe.county == f) & (oe.dist == d)]
            if g.again.any():  # Erie 2014: the blank ballots under a party's heading; left out when that is what adds up
                miss = lambda h: sum(abs(z - int(h[h.key == k].votes.sum())) for k, z in t.items() if k != WI)
                g = min((g, g[~g.again]), key=miss)
            have = {k: int(g[g.key == k].votes.sum()) for k in t if k != WI}
            up, down = [k for k in have if have[k] > t[k]], [k for k in have if have[k] < t[k]]
            if len(up) == len(down) == 1 and have[up[0]] - t[up[0]] == t[down[0]] - have[down[0]]:  # a party line typed under the opponent's name
                lines = g[g.key == up[0]].groupby("party").votes.sum()
                if len(wrong := [q for q, z in lines.items() if z == have[up[0]] - t[up[0]]]) == 1:
                    g = g.copy()
                    m = (g.key == up[0]) & (g.party == wrong[0])
                    g["key"] = [down[0] if w else k for k, w in zip(g.key, m)]
                    print(f"{o:4} {d:>3} {county[f]:12} the {wrong[0]} line moved from {up[0][0]} to {down[0][0]}: both then equal the certified totals")
            full = {}
            for (p, k), v in g.groupby(["precinct", "key"]).votes.sum().items():
                full.setdefault(p, {})[k] = int(v)
            if full:
                lines = {p: {(surname(k[0]), q, n): int(z) for n, (k, q, z) in enumerate(zip(h.key, h.party, h.votes)) if k != WI} for p, h in g.groupby("precinct")}
                ok = shown(docs.get(f, []), (o, d), lines)
                ok |= {p for p, L in lines.items() if not any(L.values())}
                two = [k for k in t if k[1] in ("DEMOCRAT", "REPUBLICAN")]
                exact = all(sum(v.get(k, 0) for v in full.values()) == t[k] for k in two)
                part = sum(sum(full[p].values()) for p in ok) / max(1, sum(sum(v.values()) for v in full.values()))
                how = f"traced {len(ok)} of {len(full)} ({part:.0%}); sum {'exact' if exact else 'off'}"
                if exact and part >= .75:
                    ok = set(full)
                P = {p: v for p, v in full.items() if p in ok}
            if any(abs(sum(v.get(k, 0) for v in P.values()) - z) > .02 * z + 5 for k, z in t.items() if k != WI):
                Q = read_table(docs.get(f, []), (o, d), t)
                if (Y, o, f, d) in HEADED:
                    for D in docs.get(f, []):
                        for L, R in headed(D, [(i, r) for i, r in enumerate(D.rows) if (o, d) in D.at[i]]):
                            Q = {re.sub(r"\s+", " ", l): {k: sum(r[j] for j in HEADED[Y, o, f, d][surname(k[0])]) for k in t if k != WI} for l, r in zip(L, R)}
                if Q:
                    P, how = rename(Q, full, called.get(f, ())), f"document's own table, {len(Q)} districts; {how}"
                    print(f"{o:4} {d:>3} {county[f]:12} {how}   {list(Q)[:3]}")
        got = collections.Counter()
        for p, v in P.items():
            got.update(v)
        if any(got[k] > 1.05 * z + 20 for k, z in t.items() if k != WI):  # the certified figure does not describe these districts (Herkimer, Assembly 118, 2012)
            print(f"{o:4} {d:>3} {county[f]:12} left at the county level: the districts add up to {sum(got.values())}, the certified total is {sum(t.values())}")
            P, got = {}, collections.Counter()
        z2 = lambda q: sum(z for k, z in q.items() if k[1] in ("DEMOCRAT", "REPUBLICAN"))
        left = {k: z - got[k] for k, z in t.items()}
        over = {k[0]: z for k, z in left.items() if z < 0}
        over_k = [k for k, z in left.items() if z < 0]
        area = "city" if f in NYC.values() else "rest"
        tot[o, area] += z2(t); plc[o, area] += min(z2(t), z2(got))
        if abs(z2(left)) > .002 * z2(t) or over:
            print(f"{o:4} {d:>3} {county[f]:12} {z2(got) / max(1, z2(t)):6.1%} of {z2(t):7}  {how or 'not transcribed'}" + (f"  OVER {over}" if over else ""))
        for k in over_k:  # the certified total comes first: a file that runs over it is brought down to it, every district in proportion
            q = {p: v[k] * t[k] / got[k] for p, v in P.items() if v.get(k)}
            w = {p: int(z) for p, z in q.items()}
            for p in sorted(q, key=lambda p: w[p] - q[p])[: t[k] - sum(w.values())]:
                w[p] += 1
            P = {p: {**v, k: w.get(p, 0)} for p, v in P.items()}
            trimmed[area] += got[k] - t[k]
        for p, v in list(P.items()) + [("COUNTY FLOATING", {k: max(0, z) for k, z in left.items()})]:
            for k, z in v.items():
                if z:
                    out.append(dict(county=f, jurisdiction=county[f].upper(), precinct=p, office=o, district=d, candidate=k[0], party=k[1], writein=k == WI, mode="TOTAL", votes=int(z)))
    print("votes above the certified totals, taken off in proportion:", dict(trimmed))
    for k in sorted(tot):
        print("PLACED", *k, f"{plc[k] / tot[k]:.1%} of {tot[k]}")
    if CONTROL:
        return
    P = f"{RAW}medsl/{Y}/by_state/NY.official.parquet"
    d = pd.read_parquet(P)
    d = pd.concat([d[~d.office.isin(OFFICES)], pd.DataFrame(out)[COLS]], ignore_index=True)
    d["votes"] = d.votes.astype(int)
    d.to_parquet(P)


if __name__ == "__main__":
    main()
