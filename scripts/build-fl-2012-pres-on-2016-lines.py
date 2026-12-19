#!/usr/bin/env python3
"""2012 president on Florida's 2016 congressional lines, counted from precincts.

The Downballot's 2016-lines workbook leaves 2012 blank for Florida's 27 districts (the court map
arrived in December 2015 and the publisher never recalculated). This fills the cell that
scripts/build-redraw-pres-margins.ts needs for Florida's 2016 redraw.

Method (the same block route as scripts/precincts/build_results_vest.py):
  1. VEST's 2012 Florida precinct file gives each precinct's shape and presidential votes.
  2. Every 2020 Census block (interior point, population) is assigned to the precinct and to the
     congressional district that contain it; nearest one for the few points that fall in a gap.
  3. A precinct's votes are split among districts in proportion to the population of the blocks
     they share (block counts if the precinct has no population; the district nearest the
     precinct's interior point if it has no block at all).

Checks, printed on every run (the script exits 1 if the first one fails):
  - the same method on the 2012 lines against the published 2012-lines figures (all 27);
  - the six 2012 figures on the 2016 lines that Daily Kos Elections printed from the state's own
    numbers (story 1621463, 2017-01-17);
  - the statewide total against the precinct file.

Inputs (data-entry/precincts/raw/, not in git):
  vest/2012/fl_2012.zip                VEST 2012 Florida precincts
  blocks/tl_2020_12_tabblock20.zip     2020 Census blocks
  cd/tl_2016_us_cd115.zip              Census TIGER, 115th Congress districts (the 2016 map)
  cd/tl_2014_us_cd114.zip              Census TIGER, 114th Congress districts (the 2012-14 map)
    https://www2.census.gov/geo/tiger/TIGER2016/CD/  and  .../TIGER2014/CD/

Output: data-entry/pres_2012_fl_2016_lines.csv, in the columns of
data-entry/pres_by_cd_downballot/*.csv (percent of total vote, margin R-positive).

  python3 scripts/build-fl-2012-pres-on-2016-lines.py
"""
from __future__ import annotations

import csv
import sys
import zipfile
from pathlib import Path

import geopandas as gpd
import numpy as np
import pandas as pd
import pyogrio

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data-entry" / "precincts" / "raw"
OUT = ROOT / "data-entry" / "pres_2012_fl_2016_lines.csv"
PUBLISHED_2012_LINES = ROOT / "data-entry" / "pres_by_cd_downballot" / "pres_by_cd_2012_lines.csv"
CRS = 5070
CONTROL_LIMIT = 1.0  # worst allowed margin error, in points, on the 2012-lines control

# Daily Kos Elections, 2017-01-17, 2012 on the 2016 lines "from the state": (Obama %, Romney %).
PRINTED = {7: (49.41, 49.37), 13: (55, 44), 18: (48, 51), 25: (45, 55), 26: (55, 44), 27: (53, 46)}


def first_shp(z: Path) -> str:
    with zipfile.ZipFile(z) as zf:
        return f"/vsizip/{z}/{next(n for n in zf.namelist() if n.lower().endswith('.shp'))}"


def assign(points: gpd.GeoDataFrame, polys: gpd.GeoDataFrame, key: str) -> pd.Series:
    """The polygon containing each point; the nearest polygon for points that fall in none."""
    hit = gpd.sjoin(points, polys[[key, "geometry"]], how="left", predicate="within")
    hit = hit[~hit.index.duplicated(keep="first")][key]
    miss = hit.index[hit.isna()]
    if len(miss):
        near = gpd.sjoin_nearest(points.loc[miss], polys[[key, "geometry"]], how="left")
        hit.loc[miss] = near[~near.index.duplicated(keep="first")][key]
    return hit


def districts(z: Path, col: str) -> gpd.GeoDataFrame:
    g = gpd.read_file(first_shp(z), engine="pyogrio")
    g = g[(g["STATEFP"] == "12") & (g[col] != "ZZ")].copy()
    g["cd"] = g[col].astype(int)
    return g[["cd", "geometry"]].to_crs(CRS)


def tally(pre: gpd.GeoDataFrame, blocks: gpd.GeoDataFrame, cds: gpd.GeoDataFrame) -> pd.DataFrame:
    """Precinct votes split among districts by shared block population. Index: district."""
    b = pd.DataFrame({"pid": blocks["pid"], "cd": assign(blocks, cds, "cd"), "pop": blocks["pop"], "n": 1})
    cell = b.groupby(["pid", "cd"], as_index=False)[["pop", "n"]].sum()
    tot = cell.groupby("pid")[["pop", "n"]].transform("sum")
    cell["w"] = np.where(tot["pop"] > 0, cell["pop"] / tot["pop"].where(tot["pop"] > 0, 1), cell["n"] / tot["n"])
    # Precincts with no block inside them: the district at their interior point.
    lone = pre.loc[~pre["pid"].isin(cell["pid"]), ["pid", "geometry"]].copy()
    if len(lone):
        lone["geometry"] = lone.geometry.representative_point()
        cell = pd.concat([cell, pd.DataFrame({"pid": lone["pid"], "cd": assign(lone, cds, "cd"), "w": 1.0})], ignore_index=True)
    m = cell.merge(pre[["pid", "dem", "rep", "total"]], on="pid")
    for c in ("dem", "rep", "total"):
        m[c] = m[c] * m["w"]
    return m.groupby("cd")[["dem", "rep", "total"]].sum()


def main() -> None:
    pre = gpd.read_file(first_shp(RAW / "vest" / "2012" / "fl_2012.zip"), engine="pyogrio").to_crs(CRS)
    pres_cols = [c for c in pre.columns if c.startswith("G12PRE")]
    pre["pid"] = np.arange(len(pre))
    pre["dem"], pre["rep"], pre["total"] = pre["G12PREDOBA"], pre["G12PRERROM"], pre[pres_cols].sum(axis=1)
    pre["geometry"] = pre.geometry.make_valid()

    bz = RAW / "blocks" / "tl_2020_12_tabblock20.zip"
    df = pyogrio.read_dataframe(f"/vsizip/{bz}", read_geometry=False, columns=["INTPTLAT20", "INTPTLON20", "POP20"])
    blocks = gpd.GeoDataFrame({"pop": pd.to_numeric(df["POP20"], errors="coerce").fillna(0).astype(int)},
                              geometry=gpd.points_from_xy(df["INTPTLON20"].astype(float), df["INTPTLAT20"].astype(float)), crs=4269).to_crs(CRS)
    blocks["pid"] = assign(blocks, pre, "pid")

    state = pre[["dem", "rep", "total"]].sum()
    print(f"precinct file: Obama {state.dem:,.0f}  Romney {state.rep:,.0f}  total {state.total:,.0f}")

    # Control: the same method on the 2012 lines, against the published figures.
    ctl = tally(pre, blocks, districts(RAW / "cd" / "tl_2014_us_cd114.zip", "CD114FP"))
    ctl_margin = 100 * (ctl["rep"] - ctl["dem"]) / ctl["total"]
    published = {int(r["district"][3:]): float(r["margin"]) for r in csv.DictReader(open(PUBLISHED_2012_LINES))
                 if r["district"].startswith("FL-") and r["pres_year"] == "2012"}
    err = pd.Series({cd: ctl_margin[cd] - published[cd] for cd in sorted(published)})
    print(f"control, 2012 lines vs published: mean |error| {err.abs().mean():.2f}, worst {err.abs().max():.2f} (FL-{err.abs().idxmax():02d})")

    new = tally(pre, blocks, districts(RAW / "cd" / "tl_2016_us_cd115.zip", "CD115FP"))
    print(f"2016 lines: {len(new)} districts, total {new.total.sum():,.0f} (precinct file {state.total:,.0f})")
    print("printed by Daily Kos Elections (Obama-Romney) vs counted here:")
    for cd, (o, r) in PRINTED.items():
        d, p = new.loc[cd], 100 / new.loc[cd, "total"]
        print(f"  FL-{cd:02d}  printed {o}-{r}   here {d.dem * p:.2f}-{d.rep * p:.2f}")

    rows = []
    for cd, d in new.sort_index().iterrows():
        rows.append([2016, f"FL-{int(cd):02d}", 2012, round(100 * d.dem / d.total, 2), round(100 * d.rep / d.total, 2),
                     round(100 * (d.rep - d.dem) / d.total, 2), round(d.dem), round(d.rep)])
    with open(OUT, "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["map", "district", "pres_year", "dem_pct", "rep_pct", "margin", "dem_votes", "rep_votes"])
        w.writerows(rows)
    print(f"wrote {OUT.relative_to(ROOT)} ({len(rows)} rows)")

    if err.abs().max() > CONTROL_LIMIT or len(rows) != 27:
        print(f"FAILED: control error over {CONTROL_LIMIT} or wrong district count")
        sys.exit(1)


if __name__ == "__main__":
    main()
