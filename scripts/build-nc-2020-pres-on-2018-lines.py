#!/usr/bin/env python3
"""North Carolina, president 2020 on the congressional map of 2016 and 2018: the 13 rows of
data-entry/pres_on_old_lines_precinct.csv (state NC, boundary_year 2018, pres_year 2020).

The rows were first built (build-pres-on-old-lines-from-precincts.py) from the State Board of Elections' results_pct
file, in which 42% of the 2020 presidential vote sits in early-vote and absentee pools of no precinct: 57% of the vote was
joined to a district and the pools were estimated. This build uses the precinct-sorted count instead, in which every vote
is in its precinct:

  president 2020 by precinct   VEST's 2020 North Carolina precinct file (the State Board's precinct-sorted results on
                               the Board's precinct shapes); its statewide sum equals the certified count exactly
  the precinct's district      the U.S. House contest on that precinct's ballot in 2018 (our 2018 North Carolina
                               precinct table, from the State Board's results), joined by county and precinct code

A precinct of 2020 that had one House contest in 2018 is in that district (about 97% of the vote). One with two contests
is divided by its 2018 House votes. One the 2018 table does not hold (renamed, split or merged since) is placed by its
shape on the 2018 district lines (public/congressional-districts-2018.json): whole where 98% of its area is in one
district, else by area (one that touches none, the nearest). Compared with The Downballot's published figures the 13 districts differ by 0.05 point on
average (2026-12-26).

  python3 scripts/build-nc-2020-pres-on-2018-lines.py            # report
  python3 scripts/build-nc-2020-pres-on-2018-lines.py --write    # rewrite the 13 rows
"""
import collections
import csv
import os
import sys

import geopandas as gpd
import pandas as pd

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
OUT = os.path.join(ROOT, "data-entry/pres_on_old_lines_precinct.csv")
VEST = "/vsizip/" + os.path.join(ROOT, "data-entry/precincts/raw/vest/2020/nc_2020.zip") + "/nc_2020.shp"
HOUSE_2018 = os.path.join(ROOT, "data-entry/precincts/raw/medsl/2018/by_state/NC.parquet")
LINES = os.path.join(ROOT, "public/congressional-districts-2018.json")
CERTIFIED = (2684292, 2758775)  # Biden, Trump: the race on file
SOURCE = "NC SBE precinct-sorted results (VEST 2020 precinct file): 2020 US PRESIDENT by precinct, each precinct in the district of its 2018 US HOUSE contest"


def main() -> None:
    v = gpd.read_file(VEST).to_crs(32119)
    other = [c for c in v.columns if c.startswith("G20PRE") and c not in ("G20PREDBID", "G20PRERTRU")]
    v["O"] = v[other].sum(axis=1)
    v["k"] = v.COUNTY_NAM.astype(str).str.upper().str.strip() + "|" + v.PREC_ID.astype(str).str.upper().str.strip()
    v["pid"] = range(len(v))
    if (int(v.G20PREDBID.sum()), int(v.G20PRERTRU.sum())) != CERTIFIED:
        sys.exit(f"the precinct file's sum {int(v.G20PREDBID.sum()):,} / {int(v.G20PRERTRU.sum()):,} is not the certified count")
    cd = gpd.read_file(LINES)
    cd = cd[cd.STATEFP == "37"].copy()
    if cd.crs is None:
        cd = cd.set_crs(4326)
    cd["dist"] = cd.CD116FP.astype(int)
    lines = cd.to_crs(32119)[["dist", "geometry"]].reset_index(drop=True)
    ov = gpd.overlay(v[["pid", "geometry"]], lines, how="intersection", keep_geom_type=True)
    ov["a"] = ov.geometry.area
    shape: dict[int, dict[int, float]] = collections.defaultdict(dict)
    for p, d, a in zip(ov.pid, ov.dist, ov.a):
        shape[p][d] = shape[p].get(d, 0) + a
    m = pd.read_parquet(HOUSE_2018)
    m = m[m.office == "USH"]
    m["k"] = m.jurisdiction.astype(str).str.upper().str.strip() + "|" + m.precinct.astype(str).str.upper().str.strip()
    house = m.groupby(["k", "district"]).votes.sum().unstack(fill_value=0)

    tot = collections.defaultdict(lambda: [0.0, 0.0, 0.0])
    how: collections.Counter = collections.Counter()
    for p, k, d, r, o in zip(v.pid, v.k, v.G20PREDBID, v.G20PRERTRU, v.O):
        row = house.loc[k] if k in house.index else None
        if row is not None:
            row = row[row > 0]
        g = shape.get(p, {})
        if row is not None and len(row) == 1:
            w, kind = {int(row.index[0]): 1.0}, "one House contest in 2018"
        elif row is not None and len(row) > 1:
            w, kind = {int(a): b / row.sum() for a, b in row.items()}, "two House contests in 2018, divided by House votes"
        elif g:
            main_ = max(g, key=g.get)
            whole = g[main_] / sum(g.values()) >= 0.98
            w = {main_: 1.0} if whole else {a: b / sum(g.values()) for a, b in g.items()}
            kind = "not in the 2018 table, placed by shape" if whole else "not in the 2018 table, divided by area"
        else:  # its shape touches no district of the simplified lines (a barrier island): the nearest district
            geom = v.geometry.iloc[p]
            w, kind = {int(lines.dist.iloc[lines.distance(geom).values.argmin()]): 1.0}, "not in the 2018 table, nearest district"
        how[kind] += d + r
        for dist, f in w.items():
            t = tot[dist]
            t[0] += d * f
            t[1] += r * f
            t[2] += o * f
    two = sum(how.values())
    for kind, n in how.most_common():
        print(f"  {kind}: {int(n):,} votes ({100 * n / two:.2f}%)")
    exact = how["one House contest in 2018"] / two
    rows = []
    for dist in sorted(tot):
        d, r, o = (int(round(x)) for x in tot[dist])
        rows.append({"state": "NC", "boundary_year": "2018", "pres_year": "2020", "district_name": f"NC-{dist:02d}", "dem_votes": d, "rep_votes": r,
                     "total_votes": d + r + o, "margin": f"{100 * (r - d) / (d + r + o):.2f}", "joined_share": f"{exact:.4f}", "source": SOURCE})
        print(f"  NC-{dist:02d}  {d:>8,} {r:>8,}  total {d + r + o:>8,}  {rows[-1]['margin']:>7}")
    print(f"  sum {sum(x['dem_votes'] for x in rows):,} / {sum(x['rep_votes'] for x in rows):,}; certified {CERTIFIED[0]:,} / {CERTIFIED[1]:,}")
    if len(rows) != 13:
        sys.exit("not 13 districts; nothing written")
    if "--write" in sys.argv:
        with open(OUT, newline="") as f:
            rd = csv.DictReader(f)
            fields = rd.fieldnames
            old = list(rd)
        keep = [x for x in old if not (x["state"] == "NC" and x["boundary_year"] == "2018" and x["pres_year"] == "2020")]
        if len(old) - len(keep) != 13:
            sys.exit(f"the file holds {len(old) - len(keep)} rows for North Carolina 2020 on the 2018 lines, expected 13; nothing written")
        first = next(i for i, x in enumerate(old) if x["state"] == "NC" and x["boundary_year"] == "2018" and x["pres_year"] == "2020")
        out = keep[:first] + rows + keep[first:]
        with open(OUT, "w", newline="") as f:
            w = csv.DictWriter(f, fieldnames=fields, lineterminator="\r\n")  # the file's own line ends
            w.writeheader()
            w.writerows(out)
        print(f"wrote 13 rows of {os.path.relpath(OUT, ROOT)}")


if __name__ == "__main__":
    main()
