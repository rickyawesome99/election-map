#!/usr/bin/env python3
"""Project 2012, Phase 3: the 2012 presidential vote in every (county, congressional district) piece, 2012-2014 lines.

Two things are known exactly: each county's 2012 presidential vote (data/county_presidential_results_2008_2024.csv)
and each district's (The Downballot, data-entry/pres_by_cd_downballot/pres_by_cd_2012_lines.csv). A county that sits
in one district is its own piece. A county divided between districts is not published anywhere without precincts, so
its pieces are fitted: start from the 2012 U.S. House vote in each piece (data-entry/
house_district_county_results_2012_2014.csv), then scale rows and columns in turn until every county's pieces add up to
the county and every district's pieces add up to the district (iterative proportional fitting), separately for the
Democratic vote, the Republican vote and the total.

The fitted pieces are the reference for dividing a split county's Senate or governor vote between districts
(scripts/project2012/build-statewide-by-cd.py).

Output: data-entry/statewide_by_cd_2012_2015/pres_2012_pieces.csv
        state,county_fips,district,dem,rep,total,kind   (kind: whole | fitted)
Alaska has no county rows and one district; it is left out.

Usage: python3 scripts/project2012/build-pres-2012-county-pieces.py
"""
import collections, csv, os

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DE = os.path.join(REPO, "data-entry")
OUT = os.path.join(DE, "statewide_by_cd_2012_2015")
STATE_FIPS = {
    "AL": "01", "AK": "02", "AZ": "04", "AR": "05", "CA": "06", "CO": "08", "CT": "09", "DE": "10", "FL": "12", "GA": "13",
    "HI": "15", "ID": "16", "IL": "17", "IN": "18", "IA": "19", "KS": "20", "KY": "21", "LA": "22", "ME": "23", "MD": "24",
    "MA": "25", "MI": "26", "MN": "27", "MS": "28", "MO": "29", "MT": "30", "NE": "31", "NV": "32", "NH": "33", "NJ": "34",
    "NM": "35", "NY": "36", "NC": "37", "ND": "38", "OH": "39", "OK": "40", "OR": "41", "PA": "42", "RI": "44", "SC": "45",
    "SD": "46", "TN": "47", "TX": "48", "UT": "49", "VT": "50", "VA": "51", "WA": "53", "WV": "54", "WI": "55", "WY": "56",
}
AT_LARGE = {"AK", "DE", "MT", "ND", "SD", "VT", "WY"}
REMAP = {"46113": "46102", "51515": "51019"}
# Pieces the Census list has but where nobody lives or votes are lumped elsewhere.
DROP = {"15005"}


def membership():
    """(state, district) -> counties and county -> districts on the 2012-2014 lines."""
    by_fips = {v: k for k, v in STATE_FIPS.items()}
    pairs = set()
    for line in open(os.path.join(DE, "county_sg_2012_2015", "census_cd113_counties.txt"), encoding="latin-1").read().split("\n")[2:]:
        p = line.strip().split(",")
        if len(p) == 3 and p[0] in by_fips:
            fips = REMAP.get(p[0] + p[1], p[0] + p[1])
            if fips not in DROP:
                pairs.add((by_fips[p[0]], fips, max(1, int(p[2]))))
    return pairs


def main():
    county = {}
    for r in csv.DictReader(open(os.path.join(REPO, "data", "county_presidential_results_2008_2024.csv"), encoding="utf-8")):
        if r.get("total_2012") and float(r["total_2012"]) > 0:
            county[r["county_id"]] = (r["state"], [int(float(r["dem_2012"])), int(float(r["gop_2012"])), int(float(r["total_2012"]))])
    district = {}
    for r in csv.DictReader(open(os.path.join(DE, "pres_by_cd_downballot", "pres_by_cd_2012_lines.csv"), encoding="utf-8")):
        if r["pres_year"] == "2012":
            st, d = r["district"].split("-")
            dem, rep = int(r["dem_votes"]), int(r["rep_votes"])
            total = round((dem + rep) / ((float(r["dem_pct"]) + float(r["rep_pct"])) / 100))
            district[(st, int(d))] = [dem, rep, total]
    pairs = membership()
    for fips, (st, _v) in county.items():
        if st in AT_LARGE:
            pairs.add((st, fips, 1))
    house = collections.defaultdict(lambda: [0, 0, 0])
    for r in csv.DictReader(open(os.path.join(DE, "house_district_county_results_2012_2014.csv"), encoding="utf-8")):
        if r["year"] == "2012" and r["status"] != "missing":
            house[(r["county_fips"], int(r["district"]))] = [int(r["dem"]), int(r["gop"]), int(r["total"])]

    os.makedirs(OUT, exist_ok=True)
    out, report = [], []
    for st in sorted(STATE_FIPS):
        if st == "AK":
            continue
        cds = collections.defaultdict(set)
        for s, fips, d in pairs:
            if s == st and fips in county:
                cds[fips].add(d)
        # A pair with a House row but not in the Census list (a sliver with voters) still gets a piece.
        for (fips, d), v in house.items():
            if fips[:2] == STATE_FIPS[st] and fips in county and v[2] > 0:
                cds[fips].add(d)
        whole = {f: next(iter(ds)) for f, ds in cds.items() if len(ds) == 1}
        split = {f: sorted(ds) for f, ds in cds.items() if len(ds) > 1}
        for f, d in whole.items():
            out.append([st, f, d, *county[f][1], "whole"])
        if not split:
            continue
        # Targets: each split county's own vote; each district's vote less its whole counties.
        col_target = collections.defaultdict(lambda: [0, 0, 0])
        for (s, d), v in district.items():
            if s == st:
                col_target[d] = list(v)
        for f, d in whole.items():
            for i in range(3):
                col_target[d][i] -= county[f][1][i]
        cells = {}
        for f, ds in split.items():
            for d in ds:
                h = house.get((f, d), [0, 0, 0])
                # Seed: the House vote in the piece, by party where both ran, else its total.
                seed_total = max(h[2], 1)
                cells[(f, d)] = [max(h[0], 1) if h[0] and h[1] else seed_total, max(h[1], 1) if h[0] and h[1] else seed_total, seed_total]
        for i in range(3):
            for _ in range(200):
                for f, ds in split.items():
                    s_ = sum(cells[(f, d)][i] for d in ds)
                    k = county[f][1][i] / s_ if s_ else 0
                    for d in ds:
                        cells[(f, d)][i] *= k
                worst = 0
                for d in {d for ds in split.values() for d in ds}:
                    members = [f for f, ds in split.items() if d in ds]
                    s_ = sum(cells[(f, d)][i] for f in members)
                    target = max(col_target[d][i], 0)
                    if s_ > 0:
                        k = target / s_
                        worst = max(worst, abs(k - 1))
                        for f in members:
                            cells[(f, d)][i] *= k
                if worst < 1e-7:
                    break
            # Finish on the county constraint, so counties are exact and districts carry any residue.
            for f, ds in split.items():
                s_ = sum(cells[(f, d)][i] for d in ds)
                k = county[f][1][i] / s_ if s_ else 0
                for d in ds:
                    cells[(f, d)][i] *= k
        for (f, d), v in sorted(cells.items()):
            out.append([st, f, d, round(v[0]), round(v[1]), max(round(v[2]), round(v[0]) + round(v[1])), "fitted"])
        # How far the district sums end from the published figures (state totals of the two sources can differ).
        got = collections.defaultdict(lambda: [0, 0, 0])
        for row in out:
            if row[0] == st:
                for i in range(3):
                    got[row[2]][i] += row[3 + i]
        for d, v in sorted(got.items()):
            want = district.get((st, d))
            if want:
                gap = max(abs(v[0] - want[0]), abs(v[1] - want[1]))
                if gap > 0.005 * want[2]:
                    report.append(f"  {st}-{d:02d}: D {v[0]:,} vs {want[0]:,}, R {v[1]:,} vs {want[1]:,}")
    out.sort(key=lambda r: (r[0], r[1], r[2]))
    path = os.path.join(OUT, "pres_2012_pieces.csv")
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["state", "county_fips", "district", "dem", "rep", "total", "kind"])
        w.writerows(out)
    kinds = collections.Counter(r[6] for r in out)
    print(f"wrote {path}: {len(out)} pieces ({dict(kinds)})")
    print(f"districts more than 0.5% from the published figure: {len(report)}")
    print("\n".join(report))


if __name__ == "__main__":
    main()
