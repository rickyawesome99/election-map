#!/usr/bin/env python3
"""County check for the 2012-2015 precinct results: each county's precinct sum against the site's own county row.

Statewide totals can be right while a county's votes sit in another county (Missouri 2012: St. Louis city's lines were
filed under St. Louis County and Kansas City's under no county, found 2026-12-20). President, Senate, governor.

  python3 scripts/precincts/check_counties.py [ST ...] [--min 0.002]    share of the state's two-party vote in the wrong county
"""
from __future__ import annotations

import csv
import json
import sys
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import site_files as SF  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]


def site_rows() -> dict[tuple[str, int, str], dict[str, tuple[int, int]]]:
    out: dict = defaultdict(dict)
    with open(ROOT / "data" / "county_presidential_results_2008_2024.csv", newline="") as fh:
        for r in csv.DictReader(fh):
            if r["dem_2012"]:
                out[(r["state"], 2012, "PRES")][r["county_id"].zfill(5)] = (int(r["dem_2012"]), int(r["gop_2012"]))
    for stem, office in (("senate", "USS"), ("governor", "GOV")):
        for year in (2012, 2013, 2014, 2015):
            p = ROOT / "data-entry" / f"county_{stem}_results_{year}.csv"
            if p.exists():
                with open(p, newline="") as fh:
                    for r in csv.DictReader(fh):
                        d, g = r[f"dem_{year}"], r[f"gop_{year}"]
                        if d or g:
                            out[(r["state"], year, office)][r["county_id"].zfill(5)] = (int(float(d or 0)), int(float(g or 0)))
    return out


def main() -> None:
    a = sys.argv[1:]
    floor = 0.002
    if "--min" in a:
        i = a.index("--min")
        floor = float(a[i + 1])
        del a[i:i + 2]
    lines = []
    for (st, year, office), want in site_rows().items():
        p = SF.current(st, year)  # a builder's new file first, then the site's
        if (a and st not in a) or not p.exists():
            continue
        votes = json.loads(p.read_text())["offices"].get(office)
        if not votes:
            continue
        idx = json.loads((ROOT / "public" / "precincts" / "index" / f"{st}.json").read_text())
        got: dict = defaultdict(lambda: [0, 0])
        for v, c in zip(votes, idx["county"]):
            f = idx["counties"][c][0]
            got[f][0] += v[0]
            got[f][1] += v[1]
        name = {c[0]: c[1] for c in idx["counties"]}
        off = sorted(((abs(got[f][0] - w[0]) + abs(got[f][1] - w[1]), f) for f, w in want.items() if f in name), reverse=True)
        total = sum(w[0] + w[1] for w in want.values())
        share = sum(x for x, _ in off) / 2 / total if total else 0
        lines.append((share, st, year, office, [(name[f], want[f], tuple(got[f])) for x, f in off[:4] if x > 0.02 * max(1, sum(want[f])) and x > 200]))
    lines.sort(reverse=True)
    for share, st, year, office, worst in lines:
        if share >= floor:
            print(f"{st} {year} {office:4} {share:6.2%} of votes in the wrong county  (site, precincts) {worst}")
    print(len(lines), "cells compared")


if __name__ == "__main__":
    main()
