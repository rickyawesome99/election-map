#!/usr/bin/env python3
"""Illinois 2012 general election by precinct → 2012/IL.official.parquet (president, U.S. House; Cook County's legislature lines).

  python3 scripts/precincts/illinois_2012.py

The State Board of Elections has no 2012 precinct file ("There are no jurisdiction files for this election").
  Cook County (2 of every 5 votes): the two election offices' own files.
      il/2012/chicago/{contest}.xls   Chicago Board of Elections, elections/results/19/download?contest=N
      il/2012/cook/Precinct Canvass 1.xls   Cook County Clerk, "Precinct Canvasses", 11.06.12
      The clerk prints precincts as 7-digit codes: Harvard's names go on them where the whole vote line is the same.
  The other 101 counties: Harvard's file, each precinct checked against the county's canvass where one is held (`trace`). The counties
      without a document stay third-party, and the two cells say so (SRC_CELL in build_results_medsl.py).
"""
import collections
import glob
import io
import os
import re
import subprocess

import pandas as pd
import xlrd

import new_york_2012_2014 as N
from doc_rows import rows
from split_official import COLS, county_fips

RAW = "data-entry/precincts/raw/"
O = f"{RAW}official/il/2012/"
BY = f"{RAW}medsl/2012/by_state/"
FIPS = {re.sub(r"[^a-z]", "", k.lower()): v for k, v in county_fips("IL").items()}


def office(t):
    t = re.sub(r"\s+", " ", t)
    d = re.search(r"(\d+)(?:st|nd|rd|th) District", t)
    for k, o in (("President &", "PRES"), ("U.S. Representative", "USH"), ("State Senator", "SLDU"), ("State Representative", "SLDL")):
        if k in t:
            return o, "" if o == "PRES" else d[1]
    return None


def num(x):
    s = str(x).replace(",", "").strip()
    return int(float(s)) if re.fullmatch(r"\d+(\.0)?", s) else None


def chicago():
    out = []
    page = open(f"{O}chicago/19.html").read()
    title = {k: re.sub(r"&amp;", "&", v) for k, v in re.findall(r'<option value="(\d+)"[^>]*>([^<]*)', page)}
    for f in glob.glob(f"{O}chicago/*.xls"):
        o = office(title[os.path.basename(f)[:-4]])
        s = xlrd.open_workbook(f, logfile=io.StringIO(), ignore_workbook_corruption=True).sheet_by_index(0)
        ward, names, tot = None, None, collections.Counter()
        first = [num(x) for x in s.row_values(1)[1::2]]
        for i in range(2, s.nrows):
            r = s.row_values(i)
            if str(r[0]).startswith("Ward"):
                ward = int(str(r[0]).split()[1])
            elif r[0] == "Precinct":
                names = r[2::2]
            elif num(r[0]) is not None:
                for n, v in zip(names, r[2::2]):
                    if n:
                        out.append((f"Ward {ward} Precinct {num(r[0])}", *o, n.strip(), num(v) or 0))
                        tot[n] += num(v) or 0
        want = first[:len(tot)]
        if [tot[n] for n in names if n] != want:
            print("Chicago", o, "rows", dict(tot), "printed", want)
    return out


def suburbs():
    out, seen = [], set()
    b = xlrd.open_workbook(f"{O}cook/Precinct Canvass 1.xls", logfile=io.StringIO(), on_demand=True)
    for k in range(1, b.nsheets):
        s = b.sheet_by_index(k)
        h = next((i for i in range(12) if "Registered" in s.row_values(i)), None)
        if h is None:
            continue
        o = office(" ".join(str(x) for x in s.row_values(h - 2)))
        if not o:
            continue
        cols = [(j, str(n).strip()) for j, n in enumerate(s.row_values(h)) if n and not re.match(r"Registered|Ballots|Turnout|Over V|Under V|Blank", str(n))]
        tot, last = collections.Counter(), None
        if o in seen:  # the canvass prints the contest a second time
            continue
        seen.add(o)
        for i in range(h + 1, s.nrows):
            r = s.row_values(i)
            m = str(r[0]) if re.fullmatch(r"\d{7}(\.0)?", str(r[0])) else None  # first column only: the total's registration has 7 digits too
            if m:
                for j, n in cols:
                    out.append((m[:7], *o, n, num(r[j]) or 0))
                    tot[n] += num(r[j]) or 0
            elif any("Contest Total" in str(x) for x in r):
                last = {n: num(r[j]) or 0 for j, n in cols}
        if last != dict(tot):
            print("suburbs", o, "rows", dict(tot), "printed", last)
    return out


def last(n):
    n = re.sub(r"\b(JR|SR|II|III|IV)\b\.?|\(.*?\)|[\"',.]", " ", n.split("&")[0].upper()).split()
    return n[-1] if n else ""


def macon():
    """Macon County's president pages: Harvard's Romney column slips a row from Decatur 20 on"""
    f = glob.glob(f"{O}county/*Macon*.pdf")[0]
    out, on = {}, False
    for l in subprocess.run(["pdftotext", "-layout", f, "-"], capture_output=True, text=True).stdout.split("\n"):
        on = True if "OBAMA/BIDEN" in l else False if re.search(r"^\s*Total |STEIN/HAWKINS|Statement of Votes", l) else on
        m = re.match(r"\s*(\S.*?)\s{3,}\d+\s+\d+\s+\d+\s+(\d+)\s+[\d.]+%\s+(\d+)\s+[\d.]+%", l) if on else None
        if m and not m[1].startswith("PRESIDENTIAL"):
            out[m[1].upper()] = (int(m[2]), int(m[3]))
    return out


# read in the county's own canvass (Democratic, Republican); Harvard's figure for the precinct differs
READ = {("17019", "PRES"): {"Hensley": (240, 296), "Somer": (167, 289), "Ogden 1": (151, 371)},
        ("17019", "USH"): {"Champaign 2": (437, 718), "City of Champaign 8": (301, 171), "Cunnigham 17": (385, 261), "Hensley": (204, 306)},
        ("17091", "PRES"): {"Manteo 4": (255, 386), "St. Anne 2": (102, 283), "Bourbonnais 25": (368, 347)}, ("17091", "USH"): {"Momence 1": (73, 234)},
        ("17045", "USH"): {"Paris 6": (69, 92), "Young America 1": (80, 132)},
        ("17011", "USH"): {"Hall 10": (138, 174)}}


def repair(he, certified):
    """Harvard's slips outside Cook, found against the State Board's county totals → the corrected lines and the precincts whose vote is estimated"""
    v = collections.defaultdict(dict)
    for r in he[he.party.isin(["DEMOCRAT", "REPUBLICAN"])].itertuples():
        k = (r.county, r.jurisdiction, r.precinct)
        v[k][r.office, r.party] = v[k].get((r.office, r.party), 0) + int(r.votes)
    dist = {}
    for r in he[he.office == "USH"].itertuples():
        dist[r.county, r.jurisdiction, r.precinct] = str(r.district)
    for k in [k for k in v if k[0] == "17163" and k[1] == "ST. CLAIR" and k[2].startswith("St. Louis Precinct")]:  # East St. Louis, entered twice
        if ("17163", "EAST ST. LOUIS", k[2].replace("St. Louis Precinct", "Precicnt")) in v:
            del v[k]
    D, R = "DEMOCRAT", "REPUBLICAN"
    v["17097", "LAKE", "Cuba 66"]["USH", D] = 277  # printed 2770; the county is 3,930 over
    for k, z in v.items():
        if k[0] == "17057":  # Fulton: "Democratic" sums to the certified Republican vote exactly, and "Republican" is both candidates together
            z["USH", R], z["USH", D] = z["USH", D], z["USH", R] - z["USH", D]
        if k[0] in ("17033", "17035"):  # Crawford and Cumberland: the House lines stand on the wrong precincts; estimated from the president below
            z.pop(("USH", D), None), z.pop(("USH", R), None)
    book = {("17115", "PRES"): macon(), **READ}
    note, done = [], collections.Counter()
    for (c, o), t in book.items():
        for k in v:
            w = t.get(k[2]) or t.get(k[2].upper() + " 1") or t.get(k[2].upper()) or t.get(re.sub("^HICKORY", "HICKORY PT.", re.sub("MT ", "MT. ", k[2].upper()))) if k[0] == c else None
            if w:
                done[c, o] += (v[k].get((o, D)), v[k].get((o, R))) != w
                v[k][o, D], v[k][o, R] = w
            elif k[0] == c and c == "17115":
                note.append(k[2])
    print("figures replaced from county canvasses", dict(done), "| Macon not found:", note)
    est = []
    by = collections.defaultdict(list)
    for k in v:
        by[k[0]].append(k)
    for c, ks in by.items():
        if not c:
            continue
        for o, x in (("PRES", "USH"), ("USH", "PRES")):
            for p in (D, R):
                want = certified.get((c, o, p), 0)
                other = sum(v[k].get((x, p), 0) for k in ks)
                if not want or not other:
                    continue
                rate = want / other
                e = {k: rate * v[k][x, p] for k in ks if (x, p) in v[k]}
                gap = sum(v[k].get((o, p), 0) for k in ks) - want
                lost = [k for k in ks if (o, p) not in v[k] and e.get(k, 0) > 3]
                # one figure whose correction makes the county exact and lands on what the other contest shows
                if abs(gap) >= 25 and not lost:
                    fit = [k for k in ks if k in e and v[k][o, p] - gap >= 0 and abs(v[k][o, p] - gap - e[k]) <= max(15, .15 * e[k])
                           and abs(v[k][o, p] - e[k]) > .75 * abs(gap)]
                    if len(fit) == 1:
                        k = fit[0]
                        print(f"  one figure: {inv[c]} {k[2]} {o} {p[:3]} {v[k][o, p]} → {v[k][o, p] - gap} (the other contest: {e[k]:.0f})")
                        v[k][o, p] -= gap
                        continue
                # figures that cannot stand: ten-fold slips, St. Clair's Romney column that repeats Obama's
                for k in ks:
                    n = v[k].get((o, p))
                    if n is not None and k in e and abs(n - e[k]) > max(250, .6 * max(n, e[k])) and abs(gap) >= 200 and (n > e[k]) == (gap > 0):
                        lost.append(k)
                    elif c == "17163" and o == "PRES" and p == R and n == v[k].get((o, D)) and k in e and n > 40 and abs(n - e[k]) > .1 * n:
                        lost.append(k)
                if lost:
                    left = want - sum(v[k].get((o, p), 0) for k in ks if k not in lost)
                    s = sum(e[k] for k in lost)
                    f = left / s if .6 <= left / s <= 1.6 else 1
                    for k in lost:
                        est.append((inv[c], k[2], o, p[:3], v[k].get((o, p)), round(e[k] * f)))
                        v[k][o, p] = round(e[k] * f)
    print("estimated from the other contest:", len(est), est)
    new = []
    for k, z in v.items():
        for (o, p), n in z.items():
            if n > 0:
                new.append((k[0], k[1], k[2], o, dist.get(k, "") if o == "USH" else "", p, p, False, "TOTAL", n))
    out = pd.concat([pd.DataFrame(new, columns=COLS), he[~he.party.isin([D, R])][COLS]], ignore_index=True)
    for (c, o, p), w in certified.items():
        g = int(out[(out.county == c) & (out.office == o) & (out.party == p)].votes.sum()) - w
        if abs(g) > max(150, .02 * w):
            print(f"  still off: {inv[c]} {o} {p[:3]} {g:+} of {w}")
    return out


def pairs(o, g, docs, nm):
    """precincts whose Democratic and Republican votes stand on one row of the county's canvass, or on two candidates' lines close together"""
    row, near = set(), set()
    for _, R in docs:
        cand = []
        for i, r in enumerate(R):
            n = [x[1] for x in r[2]]
            for a in range(len(n)):
                for b in range(max(0, a - 12), min(len(n), a + 13)):
                    row.add((n[a], n[b]))
            if n and re.search(rf"\b(?:{nm})\b", r[1].upper()):
                cand = [c for c in cand if i - c[0] < 9]
                for _, m in cand:
                    near |= {(x, y) for x in m for y in n} | {(y, x) for x in m for y in n}
                cand.append((i, n))
    ok = set()
    for p, h in g.groupby("precinct"):
        d, r = (int(h[h.party.str.startswith(k)].votes.sum()) for k in ("DEM", "REP"))
        if (d, r) in near or (d + r > 60 and (d, r) in row) or d + r == 0:
            ok.add(p)
    return ok


inv = {v: k for k, v in FIPS.items()}


def main():
    he = pd.read_parquet(BY + "IL.heda.parquet")
    he = he[~he.precinct.str.contains(r"(?i)\btotals?\b")]
    party, certified, county = {}, collections.Counter(), collections.Counter()  # the State Board's county file: each candidate's party and Cook County votes
    st = pd.read_csv(f"{RAW}official/il/GE2012Cty.txt", sep="\t", dtype=str, encoding="latin-1").fillna("")
    for r in st.itertuples():
        m = re.match(r"(\d+)(?:ST|ND|RD|TH) (CONGRESS|SENATE|REPRESENTATIVE)$", r.OfficeName)
        o = ("PRES", "") if r.OfficeName.startswith("PRESIDENT") else ({"C": "USH", "S": "SLDU", "R": "SLDL"}[m[2][0]], m[1]) if m else None
        if o:
            p = {"DEM": "DEMOCRAT", "REP": "REPUBLICAN", "GRN": "GREEN", "LIB": "LIBERTARIAN", "IND": "INDEPENDENT"}.get(r.PartyAbbrev, r.PartyAbbrev)
            if p in ("DEMOCRAT", "REPUBLICAN") and o[0] in ("PRES", "USH") and r.County != "COOK":
                county[FIPS[re.sub(r"[^a-z]", "", r.County.lower())], o[0], p] += int(r.Votes)
            if r.County != "COOK":
                continue
            if p:
                party[(*o, last(r.CanLastName))] = p
            certified[(*o, p)] += int(r.Votes)
    chi, sub = pd.DataFrame(chicago(), columns=["p", "o", "d", "n", "v"]), pd.DataFrame(suburbs(), columns=["p", "o", "d", "n", "v"])

    # Harvard's name for each of the clerk's codes: the same Obama and Romney votes and the same House line
    cook = he[he.county == "17031"]
    print("Cook in Harvard", cook.groupby(["jurisdiction", "office"]).votes.sum().to_dict())
    sub["party"] = [party.get((o, d, last(n)), "") for o, d, n in zip(sub.o, sub.d, sub.n)]

    def line(d, p, o, v):
        z = collections.Counter()
        for a, b, c, x in zip(d[p], d[o], d.party, d[v]):
            if b in ("PRES", "USH") and c in ("DEMOCRAT", "REPUBLICAN") and x:
                z[a, b[0], c] += int(x)
        out = collections.defaultdict(list)
        for (a, b, c), x in z.items():
            out[a].append(("P" if b == "P" else "H", c, x))
        return {k: tuple(sorted(w)) for k, w in out.items()}
    mine = line(sub, "p", "o", "v")
    theirs = line(cook[~cook.precinct.str.startswith("Ward")], "precinct", "office", "votes")
    pres = lambda w: tuple(x for x in w if x[0] == "P")
    name = {}
    for key in (lambda w: w, pres):
        a, b = collections.defaultdict(list), collections.defaultdict(list)
        for k, w in mine.items():
            if k not in name:
                a[key(w)].append(k)
        for k, w in theirs.items():
            if k not in name.values():
                b[key(w)].append(k)
        for w in a:
            if len(a[w]) == 1 and len(b.get(w, [])) == 1:
                name[a[w][0]] = b[w][0]
    print("suburban precincts", len(mine), "named from the whole line", len(name))
    # the code is township + precinct number: what those pairs show fills in the rest
    town = collections.defaultdict(collections.Counter)
    for k, n in name.items():
        m = re.match(r"(.*?) (\d+)$", n)
        if m and int(m[2]) == int(k[2:]):
            town[k[:2]][m[1]] += 1
    odd = [(k, n) for k, n in name.items() if n != f"{town[k[:2]].most_common(1)[0][0]} {int(k[2:])}"] if all(town[k[:2]] for k in name) else "?"
    print("townships", {k: v.most_common(2) for k, v in town.items()}, "pairs that break the rule", odd[:10], len(odd))
    for k in mine:
        if town[k[:2]]:
            name[k] = f"{town[k[:2]].most_common(1)[0][0]} {int(k[2:])}"
    wards = {k: re.match(r"(.*?)(\d+)(\D+)(\d+)$", n) for k, n in name.items() if not town[k[:2]]}  # Berwyn, Evanston: city, ward, precinct
    print("cities", {k: name[k] for k in list(wards)[::9]})
    for k in mine:
        w = [m for j, m in wards.items() if m and j[:2] == k[:2]]
        if k not in name and w:
            name[k] = f"{w[0][1]}{int(k[2:4])}{w[0][3]}{int(k[4:])}"
            print("named by its ward", k, name[k], "| free in Harvard:", [n for n in theirs if n not in name.values()][:6])
    print("still a bare code", [k for k in mine if k not in name][:10])
    out = []
    for juris, d in (("CHICAGO", chi), ("COOK", sub)):
        for r in d.itertuples():
            if not r.v:
                continue
            wi = "WRITE" in r.n.upper()
            p = name.get(r.p, r.p)
            out.append(("17031", juris, p, r.o, r.d, "WRITE-IN" if wi else r.n.split(" & ")[0].upper(), "" if wi else party.get((r.o, r.d, last(r.n)), ""), wi, "TOTAL", r.v))
    c = pd.DataFrame(out, columns=COLS)
    got = c[c.party != ""].groupby(["office", "district", "party"]).votes.sum().to_dict()
    print("Cook contests", len(got), "not equal to the State Board's county total", {k: (v, certified.get(k)) for k, v in got.items() if v != certified.get(k)})
    print("Cook", c.groupby("office").votes.sum().to_dict())
    print("no party", c[(c.party == "") & ~c.writein].groupby(["office", "district", "candidate"]).votes.sum().to_dict())

    # the other counties
    docs = collections.defaultdict(list)
    for f in sorted(glob.glob(f"{O}county/*")):
        b = os.path.basename(f)
        if re.search(r"(?i)mar|primary|0320|1989|TIF|Cook_|summary", b) or b.startswith("2012_Kendall"):
            continue
        k = re.sub("[^a-z]", "", b.lower())
        cty = max((c for c in FIPS if c in k), key=len, default="kane" if "aurora" in k else None)
        if cty:
            try:
                docs[FIPS[cty]].append((b, rows(f)))
            except Exception as e:
                print("cannot read", b, e)
    he.loc[(he.county == "") & (he.jurisdiction == "AUROA"), "county"] = "17089"
    rest = repair(he[he.county != "17031"], county)
    rest["cand"] = rest.candidate
    nm = ("OBAMA|ROMNEY|ENYART|PLUMMER|BRADLEY|DAVIS|GILL|HARTMAN|HULTGREN|ANDERSON|SHIMKUS|MICHAEL|KINZINGER|ROHL|BUSTOS|SCHILLING|SCHOCK|WATERWORTH|"
          "JACKSON|WOODWORTH|FOSTER|BIGGERT|ROSKAM|COOLIDGE|DUCKWORTH|WALSH|SCHNEIDER|DOLD")
    a = b = 0
    for f, dd in docs.items():
        for o in ("PRES", "USH"):
            g = rest[(rest.county == f) & (rest.office == o)]
            ok = pairs(o, g, dd, nm)
            v = int(g[g.precinct.isin(ok)].votes.sum())
            a += v; b += int(g.votes.sum())
            print(f"  {inv[f]:12} {o:4} confirmed {len(ok):4} of {g.precinct.nunique():4}  {v / max(1, g.votes.sum()):.0%} of the votes")
    print(f"counties with a document: {a / b:.1%} confirmed; they hold {b / rest.votes.sum():.1%} of the vote outside Cook")
    names = {("PRES", "", "DEMOCRAT"): "BARACK OBAMA", ("PRES", "", "REPUBLICAN"): "MITT ROMNEY"}  # one name per nominee across the state
    st["o"] = st.OfficeName.str.extract(r"^(\d+)(?:ST|ND|RD|TH) CONGRESS$")[0]
    for (dist, ab, full), _ in st[st.o.notna() & st.PartyAbbrev.isin(["DEM", "REP"])].groupby(["o", "PartyAbbrev", st.CanFirstName + " " + st.CanLastName]):
        names["USH", dist, "DEMOCRAT" if ab == "DEM" else "REPUBLICAN"] = full.strip()
    for t in (c, rest):
        t["candidate"] = [names.get((o, str(d), p), n) for o, d, p, n in zip(t.office, t.district, t.party, t.candidate)]
    print("House lines without a district or a name", rest[(rest.office == "USH") & rest.candidate.isin(["DEMOCRAT", "REPUBLICAN"])].groupby(["county", "district"]).votes.sum().to_dict())
    P = BY + "IL.official.parquet"
    d = pd.read_parquet(P)
    d = d[d.office.isin(["SLDU", "SLDL"]) & (d.county != "17031")]
    have = pd.read_parquet(P)
    have = have[have.office.isin(["SLDU", "SLDL"]) & (have.county == "17031")]
    print("Cook legislature before", have.groupby("office").votes.sum().to_dict())
    new = pd.concat([d, c, rest[COLS]], ignore_index=True)[COLS]
    new["votes"] = new.votes.astype(int)
    new.to_parquet(P)


if __name__ == "__main__":
    main()
