#!/usr/bin/env python3
"""Project 2012: each Senate and governor race's vote by county x congressional district, from the precinct layer.

build-precinct-county-pieces.py takes the same pieces from the Harvard archive, which names each precinct's
district. In Nebraska and Oklahoma 2014 the archive leaves the district blank on many rows, and Oregon 2014 is not in
it, so those races were split by the 2012 presidential vote. Their returns are on the site's precinct layer instead
(public/precincts/results/{ST}/{year}.json: each 2014 return placed on a 2024 precinct), with the U.S. House race of
the same ballot. A precinct's Senate or governor vote goes to the districts it voted in for the House, in proportion
to its House vote there (the file's split parts where a precinct was in two districts); a precinct with no House
vote goes to the district its location falls in on the 2012 map (public/congressional-districts-2012.json).

Output: data-entry/statewide_by_cd_2012_2015/precinct_layer_pieces.csv, same columns as precinct_pieces.csv
  year, state, office (USS, GOV, USS_S for a Senate special), county_fips, district, dem, rep, total, known
`known` is the share of the county's vote placed by a House label rather than by location (0 in Nebraska, which goes
by location throughout). As with the archive's
pieces, the figures are used as SHARES of certified county results. build-statewide-by-cd.py reads this file only
for a county the archive does not cover (or covers with under 90% of its vote).

  python3 scripts/project2012/build-precinct-layer-pieces.py [--write]
"""
import csv
import json
import sys
from collections import defaultdict
from pathlib import Path

import geopandas as gpd

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data-entry" / "statewide_by_cd_2012_2015" / "precinct_layer_pieces.csv"
JOBS = [("NE", 2014), ("OK", 2014), ("OR", 2014)]
# Nebraska's House labels on the layer came from rows the archive left without a district, spread inside the county:
# they put all of Sarpy County in the 2nd district (certified: 38% of its House vote in the 1st). Its precincts go by
# location instead, which reads Sarpy at 34 / 66 against the certified 38 / 62. Oklahoma and Oregon labels match the
# certified House split by county within 0.3 points; location is up to 3 points off in Oregon.
BY_LOCATION = {"NE"}
CODE = {"USS": "USS", "GOV": "GOV", "USSS": "USS_S"}
STATE_FIPS = {"NE": "31", "OK": "40", "OR": "41"}


def map_district(st: str, n: int) -> list[str]:
    """Each precinct's district on the 2012 map, by the location of its anchor point."""
    a = gpd.read_file(ROOT / "data-entry" / "precincts" / "anchor" / f"{st}.geojsonl", engine="pyogrio")[["pid", "geometry"]].sort_values("pid")
    pts = a.set_crs(4326, allow_override=True).to_crs(5070).geometry.make_valid().representative_point().reset_index(drop=True)
    cd = gpd.read_file(ROOT / "public" / "congressional-districts-2012.json")
    cd = cd[cd["STATEFP"] == STATE_FIPS[st]].set_crs(4326, allow_override=True).to_crs(5070)
    col = next(c for c in cd.columns if c.startswith("CD") and c.endswith("FP"))
    j = gpd.sjoin_nearest(gpd.GeoDataFrame(geometry=pts.values, crs=5070), cd[[col, "geometry"]], how="left")
    j = j[~j.index.duplicated()]
    out = [str(int(x)) if str(x).isdigit() else "" for x in j[col].reindex(range(n))]
    return out


def pieces(st: str, year: int) -> list[list]:
    doc = json.loads((ROOT / "public" / "precincts" / "results" / st / f"{year}.json").read_text())
    idx = json.loads((ROOT / "public" / "precincts" / "index" / f"{st}.json").read_text())
    n = doc["n"]
    county = [idx["counties"][c][0] for c in idx["county"]]
    label = [str(int(x)) if x else "" for x in doc["districts"]["USH"]]
    house = doc["offices"]["USH"]
    parts = defaultdict(dict)  # precinct -> {district: House votes}
    for i, d, *v in doc.get("split", {}).get("USH", []):
        parts[i][str(int(d))] = parts[i].get(str(int(d)), 0) + sum(v)
    geo = map_district(st, n)
    weights, by_label = [], []
    for i in range(n):
        if st in BY_LOCATION and geo[i]:
            weights.append({geo[i]: 1.0})
            by_label.append(False)
        elif parts.get(i) and sum(parts[i].values()) > 0:
            t = sum(parts[i].values())
            weights.append({d: v / t for d, v in parts[i].items()})
            by_label.append(True)
        elif label[i] and sum(house[i]) > 0:
            weights.append({label[i]: 1.0})
            by_label.append(True)
        else:
            weights.append({geo[i] or label[i]: 1.0})
            by_label.append(False)
    rows = []
    for office, code in CODE.items():
        votes = doc["offices"].get(office)
        if not votes:
            continue
        acc = defaultdict(lambda: [0.0, 0.0, 0.0])
        placed, alltot = defaultdict(float), defaultdict(float)
        for i in range(n):
            dv, rv, ov = votes[i]
            t = dv + rv + ov
            if t <= 0:
                continue
            alltot[county[i]] += t
            if by_label[i]:
                placed[county[i]] += t
            for d, w in weights[i].items():
                x = acc[(county[i], d)]
                x[0] += dv * w; x[1] += rv * w; x[2] += t * w
        for (c, d), x in sorted(acc.items()):
            if d:
                rows.append([year, st, code, c, int(d), round(x[0]), round(x[1]), round(x[2]), round(placed[c] / alltot[c], 3)])
    return rows


def main() -> None:
    out = []
    for st, year in JOBS:
        r = pieces(st, year)
        split = defaultdict(set)
        for row in r:
            split[(row[2], row[3])].add(row[4])
        print(st, year, len(r), "rows;", sum(1 for v in split.values() if len(v) > 1), "county-offices in more than one district")
        out += r
    if "--write" in sys.argv:
        with open(OUT, "w", newline="") as f:
            w = csv.writer(f)
            w.writerow(["year", "state", "office", "county_fips", "district", "dem", "rep", "total", "known"])
            w.writerows(out)
        print("wrote", OUT.name, len(out))


if __name__ == "__main__":
    main()
