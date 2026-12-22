#!/usr/bin/env python3
"""New York president and U.S. Senate 2012, governor 2014, by election district → {year}/NY.official.parquet (those offices replaced).

  python3 scripts/precincts/new_york_2012_2014.py 2012|2014

Sources: the county boards' own canvass documents (raw/official/ny/{year}/county/, the copies in OpenElections' source archive; scans read
with ocr_pdf.swift into ny/ocr/) and the New York City Board of Elections' election-district files (2012 workbook, 2014 citywide CSV).
An election district is only used when its party-line votes stand together in the county's document (`trace`), or when a reader takes them
straight out of the document (Suffolk, Wayne, Ulster, New York City). OpenElections' transcription supplies the district names, so they match
the later years; it never supplies a number the document does not show. What is left of each county's certified total goes on a COUNTY
FLOATING line, so counties without a district document (listed on the run's last line) are official at the county level only.
"""
import bisect
import collections
import csv
import glob
import json
import os
import re
import subprocess
import sys

import pandas as pd

import build_results_medsl as B
from canvass_table import solve
from doc_rows import rows
from split_official import COLS, county_fips

Y = int(sys.argv[1]) if __name__ == "__main__" else 2012  # the readers are shared with oregon_2012_2014.py
RAW = "data-entry/precincts/raw/"
D = f"{RAW}official/ny/{Y}/county/"
OFF = {"PRES": ("Barack Obama", "Mitt Romney"), "USS": ("Kirsten E. Gillibrand", "Wendy Long")} if Y == 2012 else {"GOV": ("Andrew M. Cuomo", "Rob Astorino")}
KEYS = {"PRES": ("OBAMA", "ROMNEY"), "USS": ("GILLI", "LONG"), "GOV": ("CUOMO", "ASTOR|ASTRO")}
NAMES = "OBAMA|ROMNEY|GILLIBRAND|LONG|CUOMO|ASTORINO|STEIN|HAWKINS"
FIPS = {re.sub("[^a-z]", "", k.lower()): v for k, v in county_fips("NY").items()}
NYC = {"Bronx": "36005", "Kings": "36047", "New York": "36061", "Queens": "36081", "Richmond": "36085"}


# Handwritten sheets compared with the transcription by eye, every row (2026-12-21); corrections where the sheet differs
READ = {(2014, "GOV", "36121"): {("Gainesville 1", 1): -1}}  # Wyoming: Astorino's Republican line is 118, not 119


def side(o, n):
    n = str(n).upper()
    return 0 if re.search(KEYS[o][0], n) else 1 if re.search(r"\b(" + KEYS[o][1] + ")", n) else 2


def ocr_rows(path):
    """an OCR page's words → text rows with the numbers on each"""
    out = []
    for pg, line in enumerate(open(path)):
        W = sorted((w for w in json.loads(line)["words"]), key=lambda w: w[2] + w[4] / 2)
        cur, y = [], None
        def flush():
            if not cur:
                return
            c = sorted(cur, key=lambda w: w[1])
            n = []
            for w in c:
                s = re.sub(r"[,.|]", "", str(w[0])).replace("O", "0").replace("o", "0").replace("l", "1").replace("I", "1")
                if re.fullmatch(r"\d{1,6}", s):
                    n.append((w[1], int(s), w[1]))
            out.append((pg, " ".join(str(w[0]) for w in c), n))
        for w in W:
            yc = w[2] + w[4] / 2
            if y is not None and abs(yc - y) > .55 * max(w[4], 20):
                flush()
                cur, y = [], None
            cur.append(w)
            y = yc if y is None else (y * (len(cur) - 1) + yc) / len(cur)
        flush()
    return out


def documents():
    out = collections.defaultdict(list)
    fs = [(f, os.path.basename(f)) for f in sorted(glob.glob(D + "*"))] + [(f, os.path.basename(f)[5:]) for f in sorted(glob.glob(f"{RAW}official/ny/ocr/{Y}_*.jsonl"))]
    for f, b in fs:
        if "transcribed" in b:  # Chenango 2012 president: a volunteer's typing of the county's sheet, not the sheet itself
            continue
        k = re.sub("[^a-z]", "", b.lower())
        c = next((v for n, v in sorted(FIPS.items(), key=lambda z: -len(z[0])) if n != "newyork" and n in k[: len(n) + 24]), None)
        if c:
            out[c].append((b, ocr_rows(f) if f.endswith("jsonl") else rows(f)))
    return out


def trace(o, g, docs, NAMES=NAMES, side=side):
    """the precincts of one county's transcription whose vote lines the county's document shows together"""
    idx, n_sets, win, scan = collections.defaultdict(set), 0, [], []
    for b, R in docs:
        pos = collections.defaultdict(list)
        cols = collections.defaultdict(set)
        if b.endswith("jsonl"):
            scan += [collections.Counter(x[1] for x in r[2]) for r in R if len(r[2]) >= 2]
        for i, r in enumerate(R):
            n = {x[1] for x in r[2]}
            if len(n) >= 3:
                for z in n:
                    idx[z].add(n_sets)
                n_sets += 1
            if b.lower().endswith(("xls", "xlsx", "csv", "htm", "html")):
                for x in r[2]:
                    cols[r[0], x[0], i // 25].add(x[1])
                    cols[r[0], x[0], (i + 12) // 25 + .5].add(x[1])
            for k in set(re.findall(rf"\b(?:{NAMES})", r[1].upper())):
                for z in n | ({x[1] for x in R[i + 1][2]} if not n and i + 1 < len(R) else set()):
                    pos[k, z].append(i)
        for s in cols.values():
            if 4 <= len(s) <= 25:
                for z in s:
                    idx[z].add(n_sets)
                n_sets += 1
        win.append(pos)
    good = {}
    for p, h in g.groupby("precinct"):
        L = {(k, q, j): int(z) for j, (k, q, z) in enumerate(zip(h.cand, h.party, h.votes)) if z > 0}
        C = {k: int(z) for k, z in h.groupby("cand").votes.sum().items() if z > 0}
        v, vc = sorted(L.values(), reverse=True), sorted(C.values(), reverse=True)
        hit = not v
        for vec in (v[:6], v[:4] if len(v) > 3 and v[3] >= 3 and v[1] >= 15 else [], vc[:4]):
            if vec and not hit and (len(vec) >= 3 or sum(vec) < 40):
                hit = bool(set.intersection(*[idx.get(z, set()) for z in vec]))
        if not hit and scan and v:  # a scan's row loses a few cells: its largest line plus the district's total votes, or most lines of 5 votes and up
            big = [z for z in v if z >= 5]
            t = sum(v)
            hit = any((t in n and v[0] in n and t > 25) or (len(big) >= 3 and v[0] in n and sum(z in n for z in big) >= max(3, .7 * len(big))) for n in scan)
        if not hit:
            sur = lambda n: next(iter(re.findall(NAMES, n.upper())), None)
            for need in ([(sur(k[0]), z) for k, z in L.items() if sur(k[0])], [(sur(k), z) for k, z in C.items() if sur(k)]):
                if len(need) >= 2 and not hit:
                    for pos in win:
                        A = [pos.get(k, []) for k in need]
                        if all(A) and any(all((j := bisect.bisect_left(a, i - 45)) < len(a) and a[j] <= i + 45 for a in A) for i in A[0]):
                            hit = True
                            break
        if hit:
            t = [0, 0, 0]
            for k, z in C.items():
                t[side(o, k)] += z
            good[p] = t
    return good


def canvass_lines():
    """the State Board's canvass (state/*.pdf): eight party lines for every county"""
    out = {}
    for o, f, dn, rn in (("PRES", "President", (0, 3), (1, 2)), ("USS", "USSenator", (0, 3, 4), (1, 2))):
        t = subprocess.run(["pdftotext", "-layout", f"{RAW}official/ny/2012/state/{f}_07292013.pdf", "-"], capture_output=True, text=True).stdout
        for l in t.split("\n"):
            m = re.match(r"\s*([A-Z][A-Za-z. ]+?)\s*\*?\s{2,}([\d, ]+)$", l)
            c = m and FIPS.get(re.sub("[^a-z]", "", m[1].lower()))
            v = [int(x.replace(",", "")) for x in m[2].split()] if m else []
            if c and len(v) == 8 and (o, c) not in out:
                out[o, c] = (v, dn, rn)
    return out


def solved(o, c, docs, lines):
    """no transcription to trace: the contest's own table, found by its certified total row (canvass_table.solve)"""
    if (o, c) not in lines:
        return {}
    v, dn, rn = lines[o, c]
    best, town = {}, ""
    for b, R in docs:
        for i, r in enumerate(R):
            n = {x[1] for x in r[2]}
            if v[0] in n and v[1] in n:
                z = solve(R, i, v, grid=b.lower().endswith(("xls", "xlsx", "htm", "html", "csv")))
                if z and len(z[0]) > len(best):
                    best = {}
                    for k, w in z[0]:
                        l = R[k][1]
                        if "|" in l:  # Onondaga: the town stands on its first district's line only
                            q = [x.strip() for x in l.split("|")]
                            town = q[1] or town
                            p = f"{town} {q[2]}"
                        else:
                            p = re.split(r"\s{3,}", l.strip())[0]
                            m = re.match(r"\s*([A-Z]{2})\s+(\d\d)\s", l)
                            p = f"{m[1]} {m[2]}" if m else p
                        t = [sum(w[j] for j in dn), sum(w[j] for j in rn), sum(w) - sum(w[j] for j in dn + rn)]
                        while p in best:
                            p += "*"
                        best[p] = t
    return best


def chemung():
    """2012 recanvass report: a page a ward, "TOWN - Section 1", "Ward: 015", a row a district"""
    out = {o: {} for o in OFF}
    if Y == 2014:
        return out
    o = town = ward = None
    for l in text("Chemung NY GE12 RECANVASS"):
        m = re.match(r"\s*(\S.*?) - Section", l)
        if m:
            town = m[1]
        if re.search(r"State Wide|County Wide|District", l) and " - " in l:
            o = "PRES" if "PRESIDENT" in l else "USS" if re.search("UNITED STATES SENATOR|U.?S.? SENATOR", l.upper()) else None
        m = re.search(r"Ward: (\d+)", l)
        if m:
            ward = m[1]
        if re.search("Whole Number", l):
            o = "PRES" if "Obama" in l else "USS" if "Gillibrand" in l else None
        m = re.match(r"\s{2,8}(\d{3})\s+\d[\d,]*\s+([\d,]+)\s+([\d,]+)\s+(.*)", l)
        if m and o:
            k = [int(x.replace(",", "")) for x in m.groups()[1:3]]
            out[o][f"{town} {ward} {m[1]}"] = [*k, 0]
    return out


def washington():
    """a heading per district, then a line per party line"""
    out = {o: {} for o in OFF}
    if Y == 2014:
        return out
    o = p = None
    for l in text("Washington NY GE12ByDist"):
        m = re.match(r"\s{3,10}([A-Z][A-Za-z. ]+? \d+)\s*$", l)
        if m:
            p = m[1]
        elif re.search(r"\(Vote For", l):
            o = "PRES" if l.strip().startswith("President of") else "USS" if re.match(r"(?i)u\.?s\.? senat|united states senat", l.strip()) else None
        m = re.match(r"\s{8,}(\S.*?)\s{2,}\S.*?\s+([\d,]+)\s*$", l)
        if m and p and "rite" not in l:
            k = "PRES" if re.search("OBAMA|ROMNEY|STEIN|LINDSAY|GARY JOHNSON|GOODE", m[1].upper()) else "USS" if re.search(r"GILLIBRAND|WENDY.* LONG|CLARK|EDES|MANGELLI", m[1].upper()) else None
            if k:
                out[k].setdefault(p, [0, 0, 0])[side(k, m[1])] += int(m[2].replace(",", ""))
    return out


def orleans(names):
    """districts across, party lines down, one block of columns after another"""
    out = {o: {} for o in OFF}
    if Y == 2014:
        return out
    n = collections.Counter()
    for l in text("Orleans NY GE12 Official Results Cert"):
        m = re.match(r"\s*(\S.*?\([A-Z]{3}\))\s+1[A-I]\s+([\d,\s]+)$", l)
        if m and re.search("Obama|Romney|Stein|Lindsay|Johnson|Goode", m[1]):
            v = [int(x.replace(",", "")) for x in m[2].split()]
            for j, z in enumerate(v):
                if n[m[1]] + j >= len(names):  # the last column is the county
                    break
                out["PRES"].setdefault(names[n[m[1]] + j], [0, 0, 0])[side("PRES", m[1])] += z
            n[m[1]] += len(v)
    return out


def text(prefix):
    f = next(f for f in glob.glob(D + "*") if os.path.basename(f).startswith(prefix))
    if f.lower().endswith("pdf"):
        return subprocess.run(["pdftotext", "-layout", f, "-"], capture_output=True).stdout.decode("utf8", "replace").split("\n")
    return open(f, encoding="latin-1").read().split("\n")


def suffolk():
    """fixed width: contest line, a line per party line, then "0084E0001P0629…" with four digits per party line"""
    out = {o: {} for o in OFF}
    o, order = None, []
    for l in text("Suffolk NY 12GE_cer" if Y == 2012 else "Suffolk NY 14GE_cer"):
        if re.match(r"\d{4}R", l):
            h = l[:42]
            o = "PRES" if "President" in h else "USS" if "United States Senator" in h else "GOV" if h[5:].startswith("Governor") else None
            o, order = (o if o in OFF else None), []
        elif o and l[4:5] == "C":
            order.append(l[5:32])
        elif o and l[4:5] == "E":
            s = l.rstrip()
            t = [0, 0, 0]
            for i, n in enumerate(order):
                t[side(o, n)] += int(s[len(s) - 4 * (len(order) - i):][:4])
            out[o]["ED " + l[5:9]] = t
    return out


def wayne():
    out = {o: {} for o in OFF}
    if Y == 2014:
        o = None
        for r in csv.reader(open(glob.glob(D + "Wayne Co GE14*.csv")[0], encoding="latin-1")):
            if "* * *" in r[3]:
                o = "GOV" if r[3].upper().startswith("GOVERNOR") else None
            elif o and r[7] and r[8].isdigit():
                out[o].setdefault(f"{r[7]} {int(r[8])}", [0, 0, 0])[side(o, r[4])] += int(r[9] or 0) + int(r[10] or 0) + int(r[11] or 0)
        return out
    o, buf = None, []
    for l in text("Wayne NY GE12"):
        m = re.search(r"Pos \w+\s+(.*?)\s*\* \*", l)
        if m:
            o, buf = "PRES" if m[1].startswith("PRESIDENT") else "USS" if re.search("U.?S.? SENAT|UNITED STATES SEN", m[1].upper()) else None, []
        m = re.match(r"\s*(\S.*?)\s{2,}([A-Z]{3,6})\s+(\d\d)\s+(\d\d)\s+([\d,]+)\s+([\d,]+)\s+([\d,]+)(.*)", l)
        if m and o:
            buf.append((m[1], m[4], sum(int(x.replace(",", "")) for x in m.group(5, 6, 7))))
        else:
            m = re.match(r"\s{20,}([A-Z][a-z][A-Za-z ]+?)\s{3,}[\d,]+\s+[\d,]+", l)
            if m and buf:
                for n, d, v in buf:
                    out[o].setdefault(f"{m[1]} {int(d)}", [0, 0, 0])[side(o, n)] += v
                buf = []
    return out


def ulster():
    """candidate totals come before their lines; an "Abs/Aff" row follows each district"""
    out = {o: {} for o in OFF}
    if Y == 2014:
        return out
    o = p = None
    pend = []
    for l in text("Ulster"):
        if re.search(r"\bED\s+(Obama|Gillibrand)", l):
            o = "PRES" if "Obama" in l else "USS"
        elif re.search(r"\bED\s+[A-Z]", l):
            o = None
        m = re.match(r"\s*([A-Z][A-Za-z./ ]+?(?: \d+)?)\s{2,}(\d[\d,\s]+)$", l)
        if not (m and o):
            continue
        n = [int(x.replace(",", "")) for x in m[2].split()]
        if m[1].startswith("Abs"):
            if not p:
                continue
        else:
            p = m[1] if re.search(r"\d$", m[1]) else None
        lines = 2 if o == "PRES" else 3
        if p and len(n) > lines + 3 and n[0] == sum(n[1:1 + lines]) and n[1 + lines] == sum(n[2 + lines:4 + lines]):
            t = out[o].setdefault(p, [0, 0, 0])
            for j, z in enumerate((n[0], n[1 + lines], sum(n[4 + lines:4 + lines + (4 if o == "PRES" else 3)]))):
                t[j] += z
    return out


def city():
    out = {(o, c): {} for o in OFF for c in NYC.values()}
    if Y == 2012:
        d = pd.read_excel(D + "New York NY 2012nyc.xls", sheet_name="Pres and Senate", header=1)
        d = d[d["AD-ED"].notna()]
        LINES = {"PRES": (("Obama D", "Obama WF"), ("Romney R", "Romney C"), ("Stein", "Lindsay", "Johnson", "Goode", "Scattered")),
                 "USS": (("Gillibrand D", "Gillibrand WF", "Gillibrand I"), ("Long R", "Long C"), ("Clark", "Edes", "Mangelli", "Scattered.1"))}
        for r in d.to_dict("records"):
            for o, L in LINES.items():
                out[o, NYC[r["Borough"]]][str(int(r["AD-ED"]))] = [int(sum(float(r[k]) for k in s if str(r[k]).replace(".", "").isdigit())) for s in L]
        return out
    d = pd.read_csv(glob.glob(f"{RAW}official/ny/2014/nyc/*Governor*EDLevel.csv")[0])
    d = d[~d["Unit Name"].isin(["Public Counter", "Emergency", "Absentee/Military", "Federal", "Affidavit"])]
    for r in d.to_dict("records"):
        t = out["GOV", NYC[r["County"]]].setdefault(f"{int(r['AD'])}{int(r['ED']):03d}", [0, 0, 0])
        t[side("GOV", r["Unit Name"])] += int(str(r["Tally"]).replace(",", ""))
    return out


def rename(got, names):
    """a document's own district label → the transcription's name when exactly one district there has the same votes"""
    by = collections.defaultdict(list)
    for p, t in names.items():
        by[tuple(t[:2])].append(p)
    cnt = collections.Counter(tuple(t[:2]) for t in got.values())
    return {(by[tuple(t[:2])][0] if len(by[tuple(t[:2])]) == 1 and cnt[tuple(t[:2])] == 1 else p): t for p, t in got.items()}


def main():
    oe = pd.read_parquet(f"{RAW}medsl/{Y}/by_state/NY.parquet")
    oe = oe[oe.office.isin(OFF)].copy()
    oe["cand"] = oe.candidate
    oe = oe[~oe.party.str.upper().isin(["TOTAL"]) & ~oe.cand.str.upper().str.contains(r"VOID|BLANK|BVS|\bTOTAL|UNDER|OVER ?VOTE|ABSENTEE")]
    oe = oe[~oe.precinct.str.contains(r"(?i)\btotals?\b|\bNY$|^total")]
    rep = oe.groupby(["office", "county", "precinct", "cand", "party"]).cumcount()  # two districts under one name (Oneida)
    twice = (rep > 0) & (oe.party.fillna("") != "")
    oe.loc[twice, "precinct"] += " #" + (rep[twice] + 1).astype(str)
    site, docs, nyc = B.site_by_county("NY", Y), documents(), city()
    direct = {"36103": suffolk(), "36117": wayne(), "36111": ulster(), "36015": chemung(), "36115": washington(), "36073": orleans(list(oe[(oe.office == "USS") & (oe.county == "36073")].precinct.unique()))}
    lines = canvass_lines() if Y == 2012 else {}
    out, report, floating = [], [], []
    county = {v: k for k, v in county_fips("NY").items()}
    for o in OFF:
        tot, plc = [0, 0], [0, 0]
        for c in sorted(FIPS.values()):
            cert = site.get((o, "", c))
            g = oe[(oe.office == o) & (oe.county == c)]
            full = {}
            for p, h in g.groupby("precinct"):
                t = [0, 0, 0]
                for k, z in h.groupby("cand").votes.sum().items():
                    t[side(o, k)] += int(z)
                full[p] = t
            got = nyc.get((o, c)) or rename(direct.get(c, {}).get(o, {}), full) or trace(o, g, docs.get(c, []))
            if sum(t[0] + t[1] for t in got.values()) < .5 * sum(cert[:2]):
                if not any(b.endswith("jsonl") for b, _ in docs.get(c, [])):
                    got = {}  # a handful of chance matches is not a document (Montgomery 2014 has no governor's table)
                got = rename(solved(o, c, docs.get(c, []), lines), full) or got
            if (Y, o, c) in READ:
                got = {p: list(t) for p, t in full.items()}
                for (p, j), z in READ[Y, o, c].items():
                    got[p][j] += z
            s = [sum(t[j] for t in got.values()) for j in (0, 1)]
            left = [cert[j] - s[j] for j in (0, 1)]
            for j in (0, 1):
                tot[j] += cert[j]
                plc[j] += min(s[j], cert[j])
            flag = "" if left == [0, 0] else " over" if min(left) < 0 else ""
            report.append(f"{o} {county[c]:13} {len(got):5} of {len(full):5} districts  left {left}{flag}")
            if sum(s) < .5 * sum(cert[:2]):
                floating.append(f"{o} {county[c]}")
            for p, t in list(got.items()) + [("COUNTY FLOATING", [max(0, x) for x in left] + [0])]:
                for j, n in enumerate((*OFF[o], "Other")):
                    if t[j]:
                        out.append(dict(county=c, jurisdiction=county[c].upper(), precinct=p, office=o, district="", candidate=n, party=("DEMOCRAT", "REPUBLICAN", "OTHER")[j], writein=False, mode="TOTAL", votes=t[j]))
        print(o, "certified", tot, "placed", plc, f"{sum(plc) / sum(tot):.1%}")
    print("\n".join(report))
    print("county level only:", "; ".join(floating))
    P = f"{RAW}medsl/{Y}/by_state/NY.official.parquet"
    d = pd.read_parquet(P) if os.path.exists(P) else pd.DataFrame(columns=COLS)
    d = pd.concat([d[~d.office.isin(OFF)], pd.DataFrame(out)[COLS]], ignore_index=True)
    d["votes"] = d.votes.astype(int)
    d.to_parquet(P)


if __name__ == "__main__":
    main()
