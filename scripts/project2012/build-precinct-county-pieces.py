#!/usr/bin/env python3
"""Project 2012: each statewide contest's vote by county x congressional district, from precinct returns.

The Harvard Election Data Archive precinct files (2012: doi:10.7910/DVN/YN4TLR, CC BY; 2014:
doi:10.7910/DVN/B51MPX, CC0; downloaded to data-entry/precincts/raw/heda/) carry, for every precinct, its county
and the congressional district it voted in, with a Democratic, Republican and total column per office. Summed,
they say how a county divided between districts split ITS OWN vote in that contest, which is what the by-district
builders otherwise have to guess from the 2012 presidential vote.

Output: data-entry/statewide_by_cd_2012_2015/precinct_pieces.csv
  year, state, office (the archive's code: USP, USS, GOV, ATG, SOS, TRE, AUD, LTG ...), county_fips, district,
  dem, rep, total, known (share of the county's votes in that contest whose precinct names one district)

The figures are used as SHARES of certified county results, never as counts: the archive leaves out early and
absentee votes in some states (Maryland) and totals differ by a percent or two elsewhere. A precinct listed in
two districts is divided between them in proportion to its U.S. House vote in each (equally where the file has
none); a precinct with no district is left out and lowers `known`.
The builders use a county's precinct split only when `known` is at least 0.9.

A second file, precinct_county_totals.csv (year, state, office, county_fips, dem, rep, total), holds each
contest's county sums for every state in the archive, one-district states included. The down-ballot builder
(build-statewide-2012-2015.py) reads it as a county source, under its usual count test.

Usage: python3 scripts/project2012/build-precinct-county-pieces.py [--write]
"""
import re
import sys
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts" / "precincts"))
import split_heda as H  # noqa: E402

RAW = ROOT / "data-entry" / "precincts" / "raw" / "heda"
OUT = ROOT / "data-entry" / "statewide_by_cd_2012_2015" / "precinct_pieces.csv"
SKIP_OFFICES = re.compile(r"^(USH|STS|STH|STHp\d|ASM|BALL|REG|VOTE|DEL|SHAD.|CCA.*|CVA.*|SC.*|SBOE.*|PSC\d|RR\d|ADJ)$")  # district or non-partisan contests
ONE_DISTRICT = {"AK", "DE", "MT", "ND", "SD", "VT", "WY", "DC"}
# Hawaii's file has no county: the state House district (2012 plan) gives it.
HI_COUNTY = lambda ld: "15001" if ld <= 7 else "15009" if ld <= 13 else "15007" if ld <= 16 else "15003"  # noqa: E731


TOTALS: list[list] = []


def state_year(st: str, year: int) -> pd.DataFrame | None:
    d = pd.read_csv(RAW / str(year) / f"{st}_{year}.tab", sep="\t", dtype=str, na_filter=False)
    d = d.rename(columns={"ed": "elec_district"})
    cds = [c for c in d.columns if re.fullmatch(r"cd\d?", c)]
    if st == "RI" and "locality" not in d.columns:
        d["locality"] = d["precinct"]
    if "precinct" not in d.columns:
        for alt in ("precinct_name", "vtd", "town"):
            if alt in d.columns:
                d["precinct"] = d[alt]
                break
    if "precinct" in d.columns:
        d = d[~d["precinct"].str.strip().str.fullmatch(r"(?i)(county )?totals?:?")].reset_index(drop=True)
    if (st, year) == ("IA", 2014):
        d = H.unmultiply(d, year)
    if st == "HI":
        county = pd.to_numeric(d["ld"] if "ld" in d.columns else d["county"], errors="coerce").map(lambda x: HI_COUNTY(int(x)) if x == x else "")
    else:
        county = H.counties(st, d, year)
    # Per row: (district, weight) for each district it names. The weight is the row's U.S. House vote there
    # (the file has one House vote column per district column); equal parts where it has none.
    house = {c: pd.to_numeric(d[f"g{year}_USH_tv{c[2:]}"], errors="coerce").fillna(0) if f"g{year}_USH_tv{c[2:]}" in d.columns else pd.Series(0.0, index=d.index) for c in cds}
    lists = []
    for i, r in d[cds].iterrows():
        ds: dict[int, float] = {}
        for c in cds:
            v = str(r[c]).strip()
            if v.isdigit():
                ds[int(v)] = ds.get(int(v), 0.0) + float(house[c][i]) / H.SUMMED_CONTESTS.get((st, year, "USH", str(int(v))), 1)
        tot = sum(ds.values())
        lists.append([(k, w / tot if tot > 0 else 1 / len(ds)) for k, w in ds.items()])
    rows = []
    for col in [c for c in d.columns if re.fullmatch(rf"g{year}_[A-Za-z0-9]+_tv", c)]:
        code = col.split("_")[1]
        if SKIP_OFFICES.match(code):
            continue
        tv = pd.to_numeric(d[col], errors="coerce").fillna(0)
        dv = pd.to_numeric(d.get(f"g{year}_{code}_dv", 0), errors="coerce").fillna(0) if f"g{year}_{code}_dv" in d.columns else 0 * tv
        rv = pd.to_numeric(d.get(f"g{year}_{code}_rv", 0), errors="coerce").fillna(0) if f"g{year}_{code}_rv" in d.columns else 0 * tv
        ct = pd.DataFrame({"c": county, "d": dv, "r": rv, "t": tv})
        ct = ct[ct["c"] != ""].groupby("c").sum()
        TOTALS.extend([year, st, code, c, int(x.d), int(x.r), int(x.t)] for c, x in ct.iterrows() if x.t > 0)
        if not cds or st in ONE_DISTRICT:
            continue
        acc: dict[tuple[str, int], list[float]] = {}
        allv: dict[str, float] = {}
        for c, ds, a, b, t in zip(county, lists, dv, rv, tv):
            if not c or t <= 0:
                continue
            allv[c] = allv.get(c, 0) + t
            for dist, w in ds:
                x = acc.setdefault((c, dist), [0.0, 0.0, 0.0])
                x[0] += a * w; x[1] += b * w; x[2] += t * w
        for (c, dist), x in acc.items():
            known = sum(v[2] for (cc, _), v in acc.items() if cc == c) / allv[c]
            rows.append([year, st, code, c, dist, round(x[0]), round(x[1]), round(x[2]), round(known, 3)])
    return pd.DataFrame(rows, columns=["year", "state", "office", "county_fips", "district", "dem", "rep", "total", "known"])


def main() -> None:
    frames = []
    for year in (2012, 2014):
        for p in sorted((RAW / str(year)).glob("*.tab")):
            st = p.name[:2]
            if st == "WA":  # Washington's county codes are not resolved
                continue
            try:
                f = state_year(st, year)
            except Exception as e:
                print(f"{st} {year}: FAILED {type(e).__name__}: {e}")
                continue
            if f is not None and len(f):
                frames.append(f)
                print(st, year, sorted(set(f["office"])), "counties", f["county_fips"].nunique(), "min known", f["known"].min())
    out = pd.concat(frames, ignore_index=True).sort_values(["year", "state", "office", "county_fips", "district"])
    print(len(out), "rows")
    if "--write" in sys.argv:
        out.to_csv(OUT, index=False)
        tot = pd.DataFrame(TOTALS, columns=["year", "state", "office", "county_fips", "dem", "rep", "total"]).sort_values(["year", "state", "office", "county_fips"])
        tot.to_csv(OUT.with_name("precinct_county_totals.csv"), index=False)
        print(len(tot), "county total rows")


if __name__ == "__main__":
    main()
