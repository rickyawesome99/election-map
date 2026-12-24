#!/usr/bin/env python3
"""Blank precincts in the 2012-2015 results: places with voters that show no votes for a contest held there.

A statewide total can reconcile while a county's votes sit in too few of its precincts (Kansas 2012 U.S. House: Wichita
blank, its votes squeezed into the rest of Sedgwick County, found 2026-12-20). For every cell this compares each precinct
with its vote for president in the reference year (2016, else 2020, else 2024) and lists the counties where precincts holding at
least --min votes are blank although the county has votes in that contest. For district offices a blank precinct counts
only when its own district has votes elsewhere in the county; one with no district label is listed apart ("no label").

  python3 scripts/precincts/check_blanks.py [ST ...] [--min 1000] [--counties]
"""
from __future__ import annotations

import json
import sys
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import site_files as SF  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
P = ROOT / "public" / "precincts"


def load(st: str, year: int) -> dict:
    p = SF.current(st, year)  # a builder's new file first, then the site's
    return json.loads(p.read_text()) if p.exists() else {}


def main() -> None:
    a = sys.argv[1:]
    floor = 1000
    if "--min" in a:
        i = a.index("--min")
        floor = int(a[i + 1])
        del a[i:i + 2]
    show = "--counties" in a
    cov = json.loads((ROOT / "data" / "precincts" / "coverage.json").read_text())["states"]
    sts = [x.upper() for x in a if len(x) == 2] or sorted(cov)
    rows = []
    for st in sts:
        ref = next((o["PRES"] for y in (2016, 2020, 2024) if (o := load(st, y).get("offices", {})).get("PRES")), None)
        idx = json.loads((P / "index" / f"{st}.json").read_text())
        cty = [idx["counties"][c] for c in idx["county"]]
        if ref is None or len(cty) != len(ref):
            print(st, "no reference")
            continue
        w = [sum(r) for r in ref]
        for year in (2012, 2013, 2014, 2015):
            doc = load(st, year)
            for office, votes in doc.get("offices", {}).items():
                dist = doc.get("districts", {}).get(office)
                alive: set = set()   # (county, district) pairs with votes
                for i, v in enumerate(votes):
                    if sum(v) > 0:
                        alive.add((cty[i][0], dist[i] if dist else ""))
                counties = {c for c, _ in alive}
                blank, nolabel, tot, own = defaultdict(int), defaultdict(int), defaultdict(int), 0
                for i, v in enumerate(votes):
                    c = cty[i][0]
                    own += w[i]
                    tot[c] += w[i]
                    if sum(v) == 0 and w[i] > 0 and c in counties:
                        d = dist[i] if dist else ""
                        if dist and not d:
                            nolabel[c] += w[i]
                        elif (c, d) in alive:
                            blank[c] += w[i]
                b, n = sum(blank.values()), sum(nolabel.values())
                src = cov[st]["years"][str(year)].get(office, {}).get("src", "")
                name = {c[0]: c[1] for c in idx["counties"]}
                big = sorted(((x, c) for c, x in blank.items() if x >= floor), reverse=True)
                rows.append((b / own, st, year, office, b, n / own, src, [(name[c], x, round(x / tot[c], 2)) for x, c in big]))
    rows.sort(reverse=True)
    for share, st, year, office, b, n, src, big in rows:
        if big or show:
            print(f"{st} {year} {office:4} blank {share:6.1%} ({b:,})  no label {n:5.1%}  {src}  {big[:5]}{' +' + str(len(big) - 5) if len(big) > 5 else ''}")
    print(len(rows), "cells;", sum(1 for r in rows if r[7]), "with a county over the floor")


if __name__ == "__main__":
    main()
