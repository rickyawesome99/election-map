#!/usr/bin/env python3
"""Oregon president and U.S. House 2012, governor and U.S. Senate 2014, by precinct → {year}/OR.official.parquet (those offices replaced).

  python3 scripts/precincts/oregon_2012_2014.py 2012|2014

Sources: "2012/2014 General Election Precinct Level Results by County", the 36 county clerks' certified abstracts held by the State Archives
(records 5993047 and 5993052; raw/official/or/archive/, scans read with ocr_pdf.swift into or/ocr2012, or/ocr2014) and the clerks' own files
in raw/official/or/county/. President: read straight from each county's document (`table`, `listing`, `grid`; or_2012_scans.json holds the
sheets read by eye). The other contests: a precinct of OpenElections' transcription is used only when the clerk's document shows its votes
together (`trace`). The rest of each county's certified total goes on a COUNTY FLOATING line.
"""
import collections
import glob
import json
import os
import re
import sys
from pathlib import Path

import pandas as pd

import build_results_medsl as B
import new_york_2012_2014 as N
from canvass_table import free, solve
from doc_rows import rows
from split_official import COLS, county_fips

Y = int(sys.argv[1])
RAW = "data-entry/precincts/raw/"
O = f"{RAW}official/or/"
FIPS = {k.replace(" ", "").lower(): v for k, v in county_fips("OR").items()}
DOC12 = dict(zip("baker benton clackamas clatsop columbia coos crook curry deschutes douglas gilliam grant harney hoodriver jackson jefferson josephine klamath lake lane lincoln linn malheur marion morrow multnomah polk sherman tillamook umatilla union wallowa wasco washington wheeler yamhill".split(),
                 (12, 14, 15, 17, 18, 19, 21, 22, 23, 24, 25, 27, 28, 30, 31, 37, 38, 39, 40, 42, 43, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 57, 58, 59, 60)))
LAST = {"tillamook", "harney", "grant", "gilliam", "sherman", "wheeler", "morrow"}  # the precinct's number ends its name
SCANS = json.loads((Path(__file__).parent / "or_2012_scans.json").read_text())


# sheets compared with the transcription by eye, precinct by precinct (Clackamas: 401-520 of each contest); where a figure differs the sheet's stands
EYE = {(2012, "USH"): {"coos", "wheeler", "yamhill"}, (2014, "GOV"): {"clackamas", "clatsop", "wheeler", "klamath", "lane", "union", "polk"}, (2014, "USS"): {"clackamas", "clatsop", "polk", "wheeler", "lake", "jackson", "yamhill"}}
SHEET = {(2014, "GOV", "klamath", "DEM"): {43: 160}, (2014, "USS", "jackson", "DEM"): {115: 342}, (2014, "USS", "jackson", "REP"): {115: 285},
         # Yamhill: the transcription adds Jason Conger's and Gordon Smith's write-ins to Monica Wehby
         (2014, "USS", "yamhill", "REP"): dict(zip((1, 2, 3, 4, 7, 9, 10, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 26, 27, 28),
                                                   (880, 1081, 1378, 978, 542, 1149, 723, 1003, 1055, 583, 575, 461, 572, 1169, 632, 741, 722, 679, 536, 136, 341)))}


def number(c, name):
    n = re.findall(r"\d+", name)
    return int(n[-1 if c in LAST else 0]) if n else None


def read(f, ocr):
    j = f"{O}{ocr}/{os.path.basename(f)}.jsonl"
    if os.path.exists(j):
        R = N.ocr_rows(j)
        for d in ("200", "420", "tiles"):  # the same pages read at other resolutions, or enlarged in parts: cells one read loses, another often has
            if os.path.exists(j[:-5] + d):
                R += [("again", "", [])] + [(f"{d} {r[0]}", *r[1:]) for r in N.ocr_rows(j[:-5] + d)]
        return R, True
    if f.lower().endswith("docx"):
        return [], False
    return rows(f), False


def table(c, R, ocr, t, nums):
    """one row a precinct: its number first; the two columns whose sums come closest to the certified votes"""
    start = [i for i, r in enumerate(R) if re.search(r"OBAMA|ROMNEY|BARACK|PRESIDENT", r[1].upper())]
    best = None
    for i0 in start[:12]:
        got, pts = {}, []
        for i in range(i0, min(len(R), i0 + 420)):
            m = re.match(r"\s*(?:PRE|PREC|PRECINCT)?\s*0*(\d+)\b", re.sub(r"[|]", " ", R[i][1]), re.I)
            k = int(m[1]) if m else None
            if k in nums and k not in got and len(R[i][2]) >= 3 and "=" not in R[i][1]:
                got[k] = R[i][2]
                for x in R[i][2]:
                    e = x[2] + (len(str(x[1])) * (22 if ocr else 1) + (0 if x[1] < 1000 else 8 if ocr else 1)) * (.5 if ocr else 1)
                    pts.append((e, k, x[1]))
            if len(got) == len(nums):
                break
        if len(got) < .5 * len(nums):
            continue
        gap = 45 if ocr else 2
        pts.sort()
        cl = []
        for p in pts:
            if cl and p[0] - cl[-1][-1][0] <= gap / (1 if not ocr else 1):
                cl[-1].append(p)
            else:
                cl.append([p])
        S = [({}, 0)] * 0
        for g in cl:
            d = {}
            for _, k, v in g:
                d[k] = v
            S.append((d, sum(d.values())))
        pick = [min(range(len(S)), key=lambda j: abs(S[j][1] - z)) for z in t[:2]]
        err = sum(abs(S[p][1] - z) for p, z in zip(pick, t[:2]))
        if best is None or err < best[0]:
            best = (err, {k: [S[pick[0]][0][k], S[pick[1]][0][k], 0] for k in got if k in S[pick[0]][0] and k in S[pick[1]][0]})
        if err == 0:
            break
    return best[1] if best else {}


def exact(c, R, t, nums):
    """a text report: the run of rows that adds up to the certified votes exactly (canvass_table)"""
    z = None
    for i, r in enumerate(R):
        n = [x[1] for x in r[2]]
        if t[0] in n and t[1] in n:
            z = solve(R, i, list(t[:2]), minrows=3)
            if z and len(z[0]) >= .6 * len(nums):
                break
            z = None
    z = z or free(R, list(t[:2]))
    if not z or len(z[0]) < .6 * len(nums):
        return {}
    got, order = {}, sorted(nums)
    for j, (k, v) in enumerate(z[0]):
        m = re.match(r"\s*(?:PRE|PREC|PRECINCT)?\s*0*(\d+)\b", R[k][1], re.I)
        p = int(m[1]) if m and int(m[1]) in nums and int(m[1]) not in got else order[j] if len(z[0]) == len(order) else 90000 + j
        got[p] = [v[0], v[1], 0]
    return got


def value(s):
    """the first count after a candidate's name; scans print 1,954 as "1.954" or "1, 954\""""
    s = re.sub(r"^.*?(OBAMA|ROMNEY)[^0-9\n]*?(?=[\d]|$)", "", s, flags=re.I)
    m = re.match(r"\s*(\d{1,3}[,.] ?\d{3}|\d+)(?![\d]*[.,-]\s?\d\d?\b)", s)
    return int(re.sub(r"\D", "", m[1])) if m else None


def listing(c, R, ocr, t, nums):
    """a page a precinct, a line a candidate; precincts come in the order of their numbers"""
    got, d, k = {}, None, None
    for r in R:
        l = r[1]
        m = re.match(r"\s*(?:\*\s*)?(\d{4})\s+\S", l)
        if m and int(m[1]) in range(0, 400):
            q = [int(x) for x in re.findall(r"\d+", l)[:2]]
            k = q[0] if c not in ("linn",) else q[1] if len(q) > 1 else None
            d = None
        if re.search(r"Barac?k Obama", l, re.I):
            d = value(l)
        elif re.search(r"Mi[tb]+t Rom", l, re.I) and k is not None:
            v = value(l)
            if d is not None and v is not None and k not in got:
                got[k] = [d, v, 0]
            k = None
    return got


def grid(R, t):
    """candidates down, precincts across, the county's total last"""
    d = next(([x[1] for x in r[2]] for r in R if re.search("OBAMA", r[1].upper()) and len(r[2]) > 2), [])
    v = next(([x[1] for x in r[2]] for r in R if re.search("ROMN?EY", r[1].upper()) and len(r[2]) > 2), [])
    for n in range(2, len(d)):
        if sum(d[:n]) == t[0] and sum(v[:n]) == t[1]:
            return {i + 1: [a, b, 0] for i, (a, b) in enumerate(zip(d[:n], v[:n]))}
    return {}


def whole(o, f, g, site):
    for (off, dist, c), t in site.items():
        if off == o and c == f:
            h = g[g.district.astype(str) == str(dist)] if o == "USH" else g
            if [int(h[h.party.str.upper().str.startswith(k)].votes.sum()) for k in ("DEM", "REP")] != list(t[:2]):
                return False
    return any(off == o and c == f for off, _, c in site)


def main():
    oe = pd.read_parquet(f"{RAW}medsl/{Y}/by_state/OR.parquet")
    site = B.site_by_county("OR", Y)
    county = {v: k for k, v in FIPS.items()}
    from_oe = oe[oe.office == ("USH" if Y == 2012 else "GOV")]
    out, short = [], []

    def add(c, o, dist, p, vals):
        for n, party, v in vals:
            if v:
                out.append(dict(county=c, jurisdiction=county[c].upper(), precinct=p, office=o, district=dist, candidate=n, party=party, writein=False, mode="TOTAL", votes=int(v)))

    docs = collections.defaultdict(list)
    if Y == 2012:
        for c, n in DOC12.items():
            for k in ([n] + ([56] if c == "wasco" else [])):
                f = glob.glob(f"{O}archive/5993047/2012G/doc/doc37520{k}.*")[0]
                docs[c].append((f, *read(f, "ocr2012")))
    else:
        for f in sorted(glob.glob(f"{O}archive/5993052/**/*", recursive=True)):
            b = os.path.basename(f)
            c = re.sub(r"^malhuer", "malheur", re.sub("[^a-z]", "", re.split(r" PL| Abs| Amended", b)[0].lower()))
            if c in FIPS and re.search(r"PL|Amended", b) and "opy" not in b:
                docs[c].append((f, *read(f, "ocr2014")))
    for f in sorted(glob.glob(f"{O}county/{Y}_*")):
        c = next((c for c in FIPS if c in re.sub("[^a-z]", "", os.path.basename(f).lower())), None)
        if c and not re.search(r"May|0515|05_15|P5|0520|05_20|0408|2000|2008", f):
            docs[c].append((f, rows(f), False))
    if Y == 2012:
        tot = [0, 0]
        for c, f in FIPS.items():
            t = site["PRES", "", f]
            g = from_oe[from_oe.county == f]
            names = {number(c, p): p for p in g.precinct.unique()}
            got = {}
            if c in SCANS and c[0] != "_":
                got = {int(p): list(v) for p, v in SCANS[c].items()}
            else:
                for path, R, ocr in docs[c]:
                    for z in ({} if ocr else exact(c, R, t, set(names)), table(c, R, ocr, t, set(names)), listing(c, R, ocr, t, set(names)), grid(R, t)):
                        s = [sum(v[j] for v in z.values()) for j in (0, 1)]
                        fit = (s == list(t[:2]), len(z) == len(names), len(z))
                        if .6 * len(names) <= len(z) <= len(names) and all(s[j] <= t[j] * 1.0005 + 1 for j in (0, 1)) and (not got or fit > keep):
                            got, keep = z, fit
                if c in ("crook", "hoodriver", "morrow", "gilliam", "harney") and got and set(got) != set(names):  # columns in the order of the names
                    got = dict(zip(sorted(names), got.values()))
            s = [sum(v[j] for v in got.values()) for j in (0, 1)]
            if len(names) - len(got) == 1 and s != list(t[:2]) and set(got) < set(names):  # the one row not read is what is left
                got[next(iter(set(names) - set(got)))] = [t[0] - s[0], t[1] - s[1], 0]
                s = list(t[:2])
            left = [t[j] - s[j] for j in (0, 1)]
            tot[0] += sum(t[:2]); tot[1] += sum(s)
            print(f"PRES {c:11} {len(got):4} of {len(names):4} precincts  left {left}")
            if left != [0, 0]:
                short.append(c)
            for k, v in got.items():
                add(f, "PRES", "", names.get(k, str(k)), (("Barack Obama", "DEMOCRAT", v[0]), ("Mitt Romney", "REPUBLICAN", v[1])))
            add(f, "PRES", "", "COUNTY FLOATING", (("Barack Obama", "DEMOCRAT", max(0, left[0])), ("Mitt Romney", "REPUBLICAN", max(0, left[1]))))
        print("PRES placed", f"{tot[1] / tot[0]:.2%}", "not exact:", short)
    for o in ("USH",) if Y == 2012 else ("GOV", "USS"):
        q = oe[(oe.office == o) & ~oe.precinct.str.contains(r"(?i)\btotals?\b")].copy()
        q["cand"] = q.candidate
        nm = "|".join(sorted({re.sub(r"[^A-Z\- ]", "", re.sub(r"\b(JR|SR|II|III)\.?$", "", re.sub(r"\(.*?\)", "", n).strip().upper())).split()[-1] for n in q.cand.unique() if re.search("[A-Za-z]{3}", str(n)) and "WRITE" not in n.upper()}))
        a = b = 0
        for c, f in FIPS.items():
            g = q[q.county == f].copy()
            for party in ("DEM", "REP"):
                for n, v in SHEET.get((Y, o, c, party), {}).items():
                    m = g.party.str.upper().str.startswith(party) & (g.precinct.map(lambda x: number(c, x)) == n)
                    if m.any():
                        i = g[m].votes.idxmax()
                        g.loc[m, "votes"] = 0
                        g.loc[i, "votes"] = v
                    else:
                        a0 = g[g.party.str.upper().str.startswith(party)].iloc[0].copy()
                        a0["precinct"], a0["votes"] = str(n), v
                        g = pd.concat([g, a0.to_frame().T], ignore_index=True)
            g["votes"] = g.votes.astype(int)
            ok = set(N.trace(o, g, [(os.path.basename(p) + (".jsonl" if ocr else ""), R) for p, R, ocr in docs[c]], NAMES=nm, side=lambda *_: 2))
            if c in EYE.get((Y, o), ()):
                ok = set(g.precinct)
            if len(ok) < g.precinct.nunique() and any(ocr for _, _, ocr in docs[c]) and whole(o, f, g, site):
                # a scan whose reader lost cells: the transcription adds up to the certified county totals exactly, and nearly every
                # precinct's two larger numbers stand on that contest's pages
                # on the contest's own pages
                seen = set()
                for _, R, _ in docs[c]:
                    pages = {r[0] for r in R if re.search(rf"\b(?:{nm})\b", r[1].upper())}
                    seen |= {x[1] for r in R if r[0] in pages for x in r[2]}
                big = g.groupby("precinct").votes.nlargest(2).droplevel(1)
                big = big[big >= 20]
                part = big.isin(seen).mean() if len(big) else 0
                print(f"   {o} {c}: exact county sum, {part:.0%} of the two larger numbers on the contest pages" + (" → accepted" if part >= .75 else ""))
                if part >= .75:
                    ok = set(g.precinct)
            h = g[g.precinct.isin(ok)]
            a += int(g.votes.sum()); b += int(h.votes.sum())
            if h.votes.sum() < .999 * g.votes.sum():
                print(f"{o} {c:11} traced {len(ok):4} of {g.precinct.nunique():4}  votes {h.votes.sum() / max(1, g.votes.sum()):.1%}")
            for r in h.itertuples():
                add(f, o, r.district, r.precinct, ((r.candidate, r.party, r.votes),))
            for (dist, n, party), v in (g.groupby(["district", "candidate", "party"]).votes.sum() - h.groupby(["district", "candidate", "party"]).votes.sum().reindex(g.groupby(["district", "candidate", "party"]).votes.sum().index, fill_value=0)).items():
                if v and o == "USH":
                    left_ush.append((c, dist, n, party, int(v), f))
        print(o, "traced", f"{b / a:.2%}")
    if left_ush or Y == 2014:
        d = pd.DataFrame(out)
        for o in ("USH",) if Y == 2012 else ("GOV", "USS"):
            for (off, dist, f), t in site.items():
                if off != o:
                    continue
                h = d[(d.office == o) & (d.county == f) & ((d.district.astype(str) == str(dist)) if o == "USH" else True)]
                for party, n, j in (("DEMOCRAT", "Democratic votes not placed", 0), ("REPUBLICAN", "Republican votes not placed", 1)):
                    z = t[j] - int(h[h.party.str.upper().str.startswith(party[:3])].votes.sum())
                    if z:
                        print(f"{o}{dist} {county[f]} {party[:3]} left {z}")
                    q = oe[(oe.office == o) & oe.party.str.upper().str.startswith(party[:3]) & ((oe.district.astype(str) == str(dist)) if o == "USH" else True)]
                    if len(q):  # under the nominee's own name: the builder reads a line that names no candidate as "other"
                        n = q.groupby("candidate").votes.sum().idxmax()
                    add(f, o, dist, "COUNTY FLOATING", ((n, party, max(0, z)),))
    P = f"{RAW}medsl/{Y}/by_state/OR.official.parquet"
    new = pd.DataFrame(out)[COLS]
    for (o, dist, party), g in new[new.party.isin(["DEMOCRAT", "REPUBLICAN"])].groupby(["office", "district", "party"]):  # one spelling per nominee ("MONICE WEBHY")
        new.loc[g.index, "candidate"] = g.groupby("candidate").votes.sum().idxmax()
    d = pd.read_parquet(P) if os.path.exists(P) else pd.DataFrame(columns=COLS)
    d = pd.concat([d[~d.office.isin(new.office.unique())], new], ignore_index=True)
    d["votes"] = d.votes.astype(int)
    d.to_parquet(P)


left_ush = []
if __name__ == "__main__":
    main()
