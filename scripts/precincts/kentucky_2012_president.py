#!/usr/bin/env python3
"""Kentucky 2012 president by precinct → 2012/KY.official.parquet (president rows replaced).

  python3 scripts/precincts/kentucky_2012_president.py

Source: the county clerks' recapitulation sheets, as filed with the State Board of Elections (raw/official/ky/2012/recaps, 116 scans, read
with ocr_pdf.swift into ky/2012/ocr). Four ways a county is accepted:
  - ky_2012_scans.json: read by eye from the sheet; every county adds up to the certified total exactly.
  - EYE: Harvard's transcription (KY.heda.parquet) supplies names and figures, and each was compared with the sheet by eye. FIX holds what
    the sheet prints differently.
  - Jefferson: the columns of the clerk's printed table, set side by side and read again (Jefferson.columns).
  - the rest: Harvard's transcription, when its county sum is within 3 votes of the certified one and the clerk's document shows both of a
    precinct's numbers together for at least 80% of precincts (most are at 90-100%; a page the reader lost is the usual gap). Fayette's
    long table is found together for 66%, and every number but one stands somewhere in it.
NONE: no sheet on file, or one without precincts. Votes counted for the whole county (absentee) and whatever is left of the certified total
(ky/2012.txt) go on a COUNTY FLOATING line.
"""
import collections
import glob
import json
import math
import os
import re
import statistics
from pathlib import Path

import pandas as pd

import build_results_medsl as B
import new_york_2012_2014 as N
from split_official import COLS, county_fips

RAW = "data-entry/precincts/raw/"
D = f"{RAW}official/ky/2012/ocr/"
NAME = {"muhlenburg": "muhlenberg"}


EYE = set("adair barren bath breathitt breckinridge butler calloway carlisle carroll clark clay crittenden elliott estill fleming fulton gallatin grant hancock harlan hart henry hickman jackson jessamine knott larue leslie letcher logan magoffin martin mccreary mclean metcalfe montgomery ohio owen pendleton perry pulaski rockcastle russell scott spencer taylor todd trimble washington wayne woodford".split())
FIX = {("harlan", "A111"): [13, 156], ("union", "C102"): [80, 203]}
NONE = {"ballard", "franklin", "trigg", "whitley", "graves", "green", "lincoln"}
FAR = .7
MOVED = "PLACE ON THE MAP NOT KNOWN"  # matches no precinct: the builder spreads it over the county's unfilled precincts
ABSENT = re.compile(r"^(AB|ABS.*)$")


def seen(files, g, near=4):
    """share of precincts whose two numbers stand within a few lines of each other in one of the document's readings"""
    ok = set()
    for f in files:
        at = collections.defaultdict(set)
        for i, r in enumerate(N.ocr_rows(f)):
            for x in r[2]:
                at[x[1]].add(i)
        ok |= {p for p, (d, v) in g.items() if any(j in at[v] for i in at[d] for j in range(i - near, i + near + 1))}
    return len(ok) / max(1, len(g))


def still_there(pre, now):
    """The precincts whose code still means the same place on the 2016 map. Several counties renumbered in between (Kenton, Madison, Warren,
    Pulaski, Clark), and a code alone would put their votes in the wrong neighbourhood. A county's codes are used when the 2012 and 2016
    margins of like-named precincts correlate at .6, or at .2 with 70% of the precincts keeping their share of the vote (within 45 log
    points). In a county that passes, a precinct more than FAR off its own size is left out."""
    both = [p for p in pre if p in now and sum(now[p]) and sum(pre[p])]
    if len(both) < 4:
        return set(pre)
    r = {p: math.log(sum(pre[p]) / sum(now[p])) for p in both}
    mid = sorted(r.values())[len(r) // 2]
    near = sum(abs(x - mid) <= .45 for x in r.values()) / len(r)
    margin = [[(v[p][1] - v[p][0]) / sum(v[p]) for p in both] for v in (pre, now)]
    c = statistics.correlation(*margin)
    if not (c >= .6 or c >= .2 and near >= .7):
        return set()
    return {p for p in pre if p not in r or abs(r[p] - mid) <= FAR}


def main():
    site = B.site_by_county("KY", 2012)
    F = {re.sub("[^a-z]", "", k.lower()): v for k, v in county_fips("KY").items()}
    S = json.loads((Path(__file__).parent / "ky_2012_scans.json").read_text())
    rows, tot, placed, kept, none, moved = [], 0, 0, 0, [], []
    h = pd.read_parquet(f"{RAW}medsl/2012/by_state/KY.heda.parquet")
    h = h[h.office == "PRES"]
    ix, r16 = (json.loads(Path(f"public/precincts/{q}.json").read_text()) for q in ("index/KY", "results/KY/2016"))
    now = collections.defaultdict(dict)
    for name, ci, v in zip(ix["names"], ix["county"], r16["offices"]["PRES"]):
        if v:
            now[ix["counties"][ci][0]][name.upper()] = v[:2]
    files = collections.defaultdict(list)
    for p in glob.glob(D + "*"):
        k = re.sub("[^a-z]", "", os.path.basename(p).split(".")[0].lower())
        if not p.endswith(".part"):
            files[NAME.get(k, k)].append(p)
    for c, f in sorted(F.items()):
        t = site["PRES", "", f][:2]
        if c in S:
            got, how = {p: list(v) for p, v in S[c].items()}, "read by eye"
        else:
            got = {p: [int(x[x.party.str.upper().str.startswith(k)].votes.sum()) for k in ("DEM", "REP")] for p, x in h[h.county == f].groupby("precinct")}
            got.update({p: v for (k, p), v in FIX.items() if k == c})
            off = [t[j] - sum(v[j] for v in got.values()) for j in (0, 1)]
            part = seen(files[c], got) if c not in EYE else 1
            how = "compared by eye" if c in EYE else "Jefferson's table" if c == "jefferson" else f"{part:.0%} found in the document"
            if c in NONE or not got or c not in EYE and c != "jefferson" and c != "fayette" and part < .8 or c != "jefferson" and max(map(abs, off)) > 3:
                got = {}
        pre = {p: v for p, v in got.items() if not ABSENT.match(p)}
        left = [t[j] - sum(v[j] for v in pre.values()) for j in (0, 1)]
        if min(left) < 0:
            print("   over the certified total:", c, left)
        print(f"{c:13} {len(pre):4} precincts  county-wide {left}  {how if got else 'county level only'}")
        tot += sum(t)
        placed += sum(map(sum, pre.values()))
        if not pre:
            none.append(c)
        fl = [max(0, x) for x in left]
        ok = still_there(pre, now[f])
        gone = [p for p in pre if p not in ok]
        got = {p: v for p, v in pre.items() if p in ok}
        if gone:
            got[MOVED] = [sum(pre[p][j] for p in gone) for j in (0, 1)]
        if not ok and pre:
            moved.append(c)
        kept += sum(map(sum, (pre[p] for p in ok)))
        for p, v in [*got.items(), ("COUNTY FLOATING", fl)]:
            for n, party, x in (("Barack Obama", "DEMOCRAT", v[0]), ("Mitt Romney", "REPUBLICAN", v[1])):
                if x:
                    rows.append((f, c.upper(), p, "PRES", "", n, party, False, "TOTAL", int(x)))
    print(f"read by precinct {placed / tot:.1%}, and still the same place in 2016 {kept / tot:.1%}; county level only ({len(none)}):", " ".join(none))
    print("renumbered before the 2016 map, spread within the county:", " ".join(moved))
    P = f"{RAW}medsl/2012/by_state/KY.official.parquet"
    d = pd.read_parquet(P)
    d = pd.concat([d[d.office != "PRES"], pd.DataFrame(rows, columns=COLS)], ignore_index=True)
    d["votes"] = d.votes.astype(int)
    d.to_parquet(P)


if __name__ == "__main__":
    main()
