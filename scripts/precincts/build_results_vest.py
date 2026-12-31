#!/usr/bin/env python3
"""Fit a past election (2016, 2018, 2020) onto the 2024 precincts, from VEST precinct shapefiles.

VEST files carry that year's precinct lines with the statewide contests (president, U.S. Senate,
governor). Each old precinct's votes are moved to the 2024 precincts through 2020 Census blocks:

  1. every block (its interior point, with its 2020 population) is assigned to the old precinct and to
     the 2024 precinct that contain it (nearest precinct for the few blocks that fall in a gap);
  2. an old precinct's votes are split among 2024 precincts in proportion to the population of the
     blocks they share - never by area; a precinct with no population falls back to block counts, and
     one with no block at all goes to the 2024 precinct under its interior point;
  3. sums are rounded by largest remainder so statewide totals are exactly the source's.

Where the lines did not change this is the identity; where a precinct was split or merged the result
is an estimate, and the share of each 2024 precinct's vote that arrived through a split is recorded
("est", 0-100) so the page can mark it.

Output: public/precincts/results/{ST}/{year}.json (same shape as the 2024 file) and the coverage grid.

  python3 scripts/precincts/build_results_vest.py 2020 GA
  python3 scripts/precincts/build_results_vest.py 2020            # every state with inputs on disk
"""
from __future__ import annotations

import json
import re
import sys
import zipfile
from collections import defaultdict
from pathlib import Path

import geopandas as gpd
import numpy as np
import pandas as pd
import pyogrio
from shapely import make_valid

sys.path.insert(0, str(Path(__file__).parent))
import site_files as SF  # noqa: E402
import build_results_2024 as B  # noqa: E402
from coverage import update_cells  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
PRE = ROOT / "data-entry" / "precincts"
RAW = PRE / "raw"
XW = RAW / "crosswalk"
OFFICE_CODE = {"PRE": "PRES", "USS": "USS", "GOV": "GOV"}
CRS = 5070


def blocks_for(st: str) -> gpd.GeoDataFrame | None:
    """2020 blocks as points with population, in the working CRS (attributes only; no block geometry)."""
    z = RAW / "blocks" / f"tl_2020_{B_FIPS[st]}_tabblock20.zip"
    if not z.exists():
        return None
    df = pyogrio.read_dataframe(f"/vsizip/{z}", read_geometry=False, columns=["GEOID20", "INTPTLAT20", "INTPTLON20", "POP20"])
    pts = gpd.GeoDataFrame({"geoid": df["GEOID20"], "pop": pd.to_numeric(df["POP20"], errors="coerce").fillna(0).astype(int)},
                           geometry=gpd.points_from_xy(df["INTPTLON20"].astype(float), df["INTPTLAT20"].astype(float)), crs=4269)
    return pts.to_crs(CRS)


def assign(points: gpd.GeoDataFrame, polys: gpd.GeoDataFrame, key: str) -> pd.Series:
    """Index of the polygon containing each point; the nearest one for points in a gap."""
    j = gpd.sjoin(points[["geometry"]], polys[[key, "geometry"]], how="left", predicate="within")
    j = j[~j.index.duplicated()]
    out = j[key].reindex(points.index)
    miss = out.isna()
    if miss.any():
        n = gpd.sjoin_nearest(points.loc[miss, ["geometry"]], polys[[key, "geometry"]], how="left")
        out.loc[miss] = n[~n.index.duplicated()][key].reindex(out.index[miss])
    return out


def anchor_blocks(st: str, pts: gpd.GeoDataFrame) -> pd.Series:
    """block → 2024 pid, cached (it is the same for every year)."""
    XW.mkdir(parents=True, exist_ok=True)
    cache = XW / f"{st}_block_pid.parquet"
    src = PRE / "anchor" / f"{st}.geojsonl"
    if cache.exists() and cache.stat().st_mtime > src.stat().st_mtime:
        return pd.read_parquet(cache)["pid"]
    anchor = gpd.read_file(src, engine="pyogrio")[["pid", "geometry"]].to_crs(CRS)
    pid = assign(pts, anchor, "pid").astype("int64")
    pd.DataFrame({"pid": pid}).to_parquet(cache)
    return pid


# The precinct shapes of 2012 and 2014 where VEST has none (2026-12-20): the MGGG state files. Only the shapes, the
# precinct names and the top-of-ticket counts (to match and to weight) are used; the votes placed are the state's own.
# These three states redrew and renumbered precincts in 2022, so placing 2012 votes on the 2024 precinct of the same
# name put them in the wrong place (Delaware: correlation with the 2016 president 0.83 by name, 0.96 by shape).
MGGG_SHAPES = {("DE", 2012): "DE_precincts.zip", ("DE", 2014): "DE_precincts.zip", ("MN", 2012): "MN12.zip", ("MN", 2014): "MN14.zip",
               ("WI", 2012): "WI_2011_wards.zip", ("WI", 2014): "WI_2011_wards.zip"}


# 2012-2015 contests placed on the 2016 precinct shapes (2026-12-20): no shapes of the year itself, but 2016 is the same
# redistricting decade, so the precinct names still mean the same ground; the 2024 layer's often do not.
# Not here, tested and left by name on the 2024 layer: Vermont (a little worse), North Dakota 2014 (worse), DC (no difference).
_ON_2016 = {
    2012: "AK AL AR AZ CO CT GA HI IA ID IL IN KY LA MA MD ME MI MO MS MT NC ND NE NH NJ NM NV NY OH OK OR PA RI SC SD TN UT VA WA WV WY",
    2013: "NJ VA",
    2014: "AK AL AR AZ CO CT FL GA HI IA ID IL IN KS KY LA MA MD ME MI MO MS MT NC NE NH NJ NM NV NY OH OK OR PA RI SC SD TN UT VA WA WV WY",
    2015: "KY LA MS NJ VA",
}
SHAPES_2016: set[tuple[str, int]] = {(s_, y_) for y_, sts_ in _ON_2016.items() for s_ in sts_.split()}
# Offices of an adopted state-year that still go by name onto the 2024 layer, because the 2016 shapes scored worse.
NOT_ON_2016: dict[tuple[str, int], set[str]] = {("ND", 2012): {"SLDU", "SLDL"}}


# A state's own precinct shapes for a year with no VEST file (added 2026-12-27): Texas 2026 is the Legislative Council's
# Precincts26G, which carries no votes. Its precincts are named as the county files name them: county and code, "085-0001".
OWN_SHAPES: dict[tuple[str, int], str] = {("TX", 2026): "tlc/2026/precincts26g.zip"}
# 2022 precinct shapes from the states' own files (fetch_boundaries.py, 2026-12-31), each tested against the by-name route
# before it is listed here. A path is a zip (its .shp, or "zip::member.shp" where it holds several) or a .geojson.
OWN_SHAPES_2022: dict[str, str] = {
    # dry trials 2026-12-31, share of votes placed by a real precinct match, by name onto 2024 → on the state's 2022 file
    "WA": "precincts_2022general_ok_consol/statewide_precincts_2022general_ok_consol.zip",  # .546 → .997 (Secretary of State, consolidated as reported)
    "TX": "tlc_vtds_22g/vtds_22g.zip",  # .994 → .999 (Legislative Council VTDs 22G)
    "NC": "sbe_20220831/SBE_PRECINCTS_20220831.zip",  # .713 → .736 (State Board, 2022-08-31)
    "MA": "wardsprecincts2022/wardsprecincts2022_poly.zip",  # .969 → .976 with own_shape_names.ma_2022
    "OK": "csa_2020_precincts/csa_2020_precincts.geojson",  # .935 → .935
    "LA": "precincts_20221225/2022_Louisiana_Precincts_(12-25-2022).zip",  # .608 → .605 (early votes by parish cap both)
    # Added 2026-12-31 after name columns (own_shape_names.py); district sums against certified, by name → own file:
    "MI": "voting_precincts_2022/voting_precincts_2022.geojson",  # .72 → .80; USH gap 32.7k → 17.7k, SLDL 68.9k → 20.2k
    "GA": "precincts2022/ga-precincts2022-shape.zip",  # .86 → 1.00 (USS .93 → .92); SLDL gap 138.8k → 113.8k
    "WV": "precinct_2022_103122/WV_Precinct_2022_103122_UTM83.zip",  # .95 → .97; SLDL gap 1,930 → 124
    # Redistricting Data Hub 2022 precinct files (no-splits layer, 2022 votes on each shape, so the fingerprint match works),
    # added 2026-12-31 on the user's choice; matched share by name → on the file; D+R district gaps against certified:
    "AL": "rdh_2022/al_gen_22_no_splits_prec.zip",  # .87 → .97; state Senate 18.9k → 16.9k, House 35.4k → 32.0k
    "AZ": "rdh_2022/az_2022_gen_prec.zip",  # .92 → 1.00; state Senate 4,439 → 3,919, House 4,519 → 1,182
    "FL": "rdh_2022/fl_gen_22_no_splits_prec.zip",  # .89 → 1.00; state Senate 12.6k → 11.6k, House 22.2k → 17.4k
    "KS": "rdh_2022/ks_2022_gen_no_splits_prec.zip",  # .91 → 1.00; U.S. House 17 → 53, state House by district 125/125, gap 462
    "MT": "rdh_2022/mt_22_no_splits_prec.zip",  # .60 → 1.00; U.S. House 402 → 6, state Senate 10.4k → 2.1k, House 35.0k → 19.4k
    "OH": "rdh_2022/oh_2022_gen_prec_no_splits.zip",  # .99 → 1.00; U.S. House 4,228 → 2,996, state House 8,324 → 6,172
}
# Also tried on Redistricting Data Hub files 2026-12-31 and left by name: NV (.96 → 1.00 but district gaps unchanged and
# statewide votes in the wrong county 11 → 178), HI (1.00 both, no change).
# Maryland (.942 → .991) and Indiana (.369 → .402, 2023 file) taken back out 2026-12-31: their 2022 district sums by precinct
# came out worse (votes moved across district lines through the blocks); to retry once spreading keeps each district's votes inside it.
# Alaska is left out: its offices come from build_alaska_rcv.py (final round, ballot by ballot), .624 → .625.
# Tried and left by name onto 2024: MN .995 → .740, DE 1.0 → .998, NH 1.0 → .999, RI .995 → .989 (no gain); NY .772 → .612,
# MI .720 → .652, TN .971 → .410, IA .945 → .538, KS .908 → .429, AR .927 → .633, WV .950 → .905, GA .934 → .923 (names differ).
OWN_SHAPES.update({(s_, 2022): f"boundaries/2022/{s_}/{p_}" for s_, p_ in OWN_SHAPES_2022.items()})
# 2012 and 2014 on the year's own precinct file instead of the 2016 shapes (2026-12-31; user's choice of the clear gains).
# Trials, the state's own results file each way (--variant official): share matched by a real precinct, 2016 shapes → own file;
# district sums by precinct against the certified totals (D+R gap) fell in each, and votes placed in the wrong county did not grow.
OWN_SHAPES_1214: dict[tuple[str, int], str] = {
    ("GA", 2012): "vtd2012/ga-VTD2012.zip::VTD2012.shp",  # .86 → 1.00; state House gap 198.6k → 156.5k (Reapportionment Office VTD2012)
    ("ME", 2012): "mggg_towns/Maine.zip",  # .77 → .99 (towns)
    ("VT", 2012): "votetab2012/Voting_Tabulation_Areas_2012.zip",  # by name .65 → .99; state Senate gap 8,841 → 27
    ("HI", 2012): "precincts_2012/2012_hi_precincts.zip",  # 1.00 both; U.S. House gap 3,464 → 14, state House 20.7k → 3.3k
    ("AK", 2012): "amended_2012/SW_Amended_Precinct_shape_files.zip",  # .60 → .57; state House gap 17.4k → 4.6k
    ("OK", 2012): "csa_2010_precincts/csa_2010_precincts.geojson",  # .96 both; U.S. House gap 2,254 → 602
    ("NM", 2012): "rgis_2012_2020/precincts_2012.original.zip",  # .93 → .92; state House gap 3,208 → 1,276
    ("WA", 2012): "sos_2012/2012.zip",  # .98 → .95; state Senate gap 2,702 → 68, House 15.4k → 4.8k
    ("HI", 2014): "precincts_2014/Election_Precincts_Polygon.zip",  # 1.00 both; state House gap 27.3k → 5.3k
    ("AK", 2014): "mggg_precincts/AK_precincts.zip",  # .69 both; state Senate gap 14.1k → 3.2k
    # Added 2026-12-31 (second round, with name columns from own_shape_names.py; a path from boundaries/ is another year's file):
    ("MA", 2012): "wardsprecincts_2012/wardsprecincts_poly.zip",  # .98 → .97; state Senate gap 18,347 → 87, House 30,604 → 6,250
    ("WA", 2014): "sos_2014/wa_2014_valid.geojson",  # 1.00 → .99 (three shapes repaired, merge_boundaries.py); state House gap 9,118 → 2,190
    ("MI", 2014): "voting_precincts_2014/voting_precincts_2014.geojson",  # .95 both; state House gap 11,428 → 5,194
    ("MA", 2014): "boundaries/2012/MA/wardsprecincts_2012/wardsprecincts_poly.zip",  # state Senate gap 12,414 → 432, House 23,450 → 3,434
    ("OK", 2014): "boundaries/2012/OK/csa_2010_precincts/csa_2010_precincts.geojson",  # state House gap 3,074 → 282
    ("VT", 2014): "boundaries/2012/VT/votetab2012/Voting_Tabulation_Areas_2012.zip",  # by name .67 → .99; state Senate gap 6,011 → 22
    ("NM", 2014): "boundaries/2012/NM/rgis_2012_2020/precincts_2012.original.zip",  # state House gap 2,373 → 1,751
    ("ME", 2014): "boundaries/2012/ME/mggg_towns/Maine.zip",  # .78 → .99 (statewide and U.S. House)
}
# Tried and left on the 2016 shapes (worse or mixed): AR, IA, LA, MD, MS, NC, NH, OR, UT 2012; GA, IA, LA, NC, SC, VA 2014.
# PA 2012 tried again with name columns: worse (.88 → .70). KS 2022 on the state's own file (.91 → .44; .755 after name columns, U.S. House gap 17 → 491), IA, TN and upstate NY 2022:
# names not fixable. Kansas 2022 is on its Redistricting Data Hub file instead (OWN_SHAPES_2022).
OWN_SHAPES.update({k: p_ if p_.startswith("boundaries/") else f"boundaries/{k[1]}/{k[0]}/{p_}" for k, p_ in OWN_SHAPES_1214.items()})
SHAPES_2016 -= set(OWN_SHAPES_1214)
# The last crosswalk's block sums by (old precinct, 2024 precinct), kept for carrying 2024 weights back to the old shapes.
PAIRS: dict[str, pd.DataFrame] = {}


# How Ohio's two big abbreviating counties write their towns: the 2012 files and VEST's 2016 names disagree on which.
_FRANKLIN_OH = {"COLS": "COLUMBUS", "DUB": "DUBLIN", "GAH": "GAHANNA", "HILL": "HILLIARD", "UA": "UPPER ARLINGTON", "WORTH": "WORTHINGTON"}
_MONTGOMERY_OH = {"BROOKVILLE": "BRK", "BUTLER": "BT", "CLAYTON": "CTN", "CLAY": "CLA", "CENTERVILLE": "CV", "DAYTON": "DAY", "ENGLEWOOD": "ENG",
                  "FARMERSVILLE": "FA", "GERMANTOWN": "GTN", "GERMAN": "GER", "HARRISON": "HAR", "HUBER HEIGHTS": "HUB", "JACKSON": "JAK", "JEFFERSON": "JEF",
                  "KETTERING": "KT", "MIAMISBURG": "MBG", "MIAMI": "MIA", "MORAINE": "MOR", "OAKWOOD": "OAK", "PERRY": "PER", "PHILLIPSBURG": "PH",
                  "RIVERSIDE": "RV", "TROTWOOD": "TR", "UNION": "UN", "VANDALIA": "VD", "W CARROLLTON": "WCR", "WEST CARROLLTON": "WCR", "WASHINGTON": "WS"}


def _ohio_2012(county: str, name: str) -> str:
    m = re.fullmatch(r"(.+?)(?: TWP)?[ -]+(?:(\d+)-?)?([A-Z]{1,2})", str(name).upper().strip())
    if not m or county not in ("049", "113"):
        return ""
    town, ward, part = m.groups()
    if county == "049":
        return f"{_FRANKLIN_OH.get(town, town)} {ward.zfill(2)}-{part}" if ward else f"{town}-{part}"
    return f"{_MONTGOMERY_OH.get(town, town)} {ward}-{part}" if ward else f"{_MONTGOMERY_OH.get(town, town)}-{part}"


def names_2016(old: gpd.GeoDataFrame, st: str) -> gpd.GeoDataFrame:
    """An extra name column in the wording the state's own 2012-2015 files use, where VEST's differs."""
    num = lambda x: re.sub(r"^0+(?=.)", "", str(x))  # noqa: E731
    if st == "RI":
        old["OFFNAME"] = old["VTDST20"].astype(str).str[-4:]  # municipality + precinct, "1501"
    elif st == "MI":
        old["OFFNAME"] = [f"{m} Ward {num(w)}, Precinct {num(p).zfill(3)}" if num(w) != "0" else f"{m} Precinct {num(p).zfill(3)}" for m, w, p in zip(old["MCD"], old["WARD"], old["PRECINCT"])]
    elif st == "AR":  # Washington County's own file: "FAY 27", "SPR 23"
        old["OFFNAME"] = old["PRECINCT"].astype(str).str.replace("Fayetteville", "FAY").str.replace("Springdale", "SPR")
    elif st == "MA":  # "DENNIS" + "PCT 4", "WARD 4 PCT 5"
        old["OFFNAME"] = [f"{t} {f'WARD {w} ' if w else ''}PCT {p}" for t, w, p in zip(old["TOWN"], old["WARD"], old["PRECINCT"])]
    elif st == "OH":
        old["OFFNAME"] = [_ohio_2012(c, n) for c, n in zip(old["COUNTYFP"], old["NAME"])]
    elif st == "AZ":
        old["OFFNAME"] = [f"{num(re.sub(r'[^0-9]', '', str(n)) or '0')} {p}" for n, p in zip(old["PCTNUM"], old["PRECINCTNA"])]
    return old


def mggg_as_vest(old: gpd.GeoDataFrame, st: str, year: int) -> gpd.GeoDataFrame:
    """The MGGG file with only its names and that year's top-of-ticket columns, under VEST's column names."""
    yy = f"{year % 100:02d}"
    out = old[["geometry"]].copy()
    if st == "DE":  # "ED-RD"; the official file is read as RD-ED
        out["NAME"] = ["-".join(reversed(str(x).split("-"))) for x in old["EDRD_2012"]]
    elif st == "MN":
        out["NAME"] = old["PCTNAME"].astype(str)
    else:  # "ROCK CREEK - T 1", "Franklin - C 15 A"
        part = old["NAME"].astype(str).str.extract(r"^(.*?) - ([CTV]) (\d+)\s*([A-Z]?)")
        out["CNTY_FIPS"], out["MCD_NAME"], out["CTV"] = old["GEOID10"].str[:5], part[0], part[1]
        out["WARDID"] = part[2] + part[3]
    for off, code, wi in (("PRES", "PRE", "PRE"), ("SEN", "USS", "USS"), ("GOV", "GOV", "GOV")):
        for letter, tag, wtag in (("D", "DDEM", "DEM"), ("R", "RREP", "REP")):
            src = f"{wi}{wtag}{yy}" if st == "WI" else f"{off}{yy}{letter}"
            if src in old.columns and (st, year, code) != ("WI", 2014, "USS"):  # Wisconsin's 2014 "USS" is the state Senate
                out[f"G{yy}{code}{tag}"] = old[src]
    return out


def vest_layer(st: str, year: int) -> str | None:
    # KY and NJ 2020 report on coarse units (county groups, municipalities); VEST also publishes its own
    # estimates on 2020 VTDs for them, which are a far finer starting point.
    est = RAW / "vest" / str(year) / f"{st.lower()}_{year}_vtd_estimates.zip"
    if (st, year) in OWN_SHAPES:
        spec = OWN_SHAPES[(st, year)]
        member = spec.split("::", 1)[1] if "::" in spec else None
        est = RAW / spec.split("::", 1)[0]
        if not est.exists():
            return None
        if est.suffix.lower() in (".geojson", ".json"):
            return str(est)
        if member:
            return f"/vsizip/{est}/{member}"
    z = est if est.exists() else RAW / "vest" / str(year) / f"{st.lower()}_{year}.zip"
    if not z.exists():
        z = RAW / "vest" / str(year) / f"{st.lower()}.zip"  # some 2016 files carry no year in the name
    if not z.exists() and (st, year) in MGGG_SHAPES:
        z = RAW / "mggg" / MGGG_SHAPES[(st, year)]
    if not z.exists():
        return None
    with zipfile.ZipFile(z) as zf:
        shp = [n for n in zf.namelist() if n.lower().endswith(".shp")]
    return f"/vsizip/{z}/{shp[0]}" if shp else None


def contests(cols: list[str], yy: str) -> dict[str, dict[str, list[tuple[str, str]]]]:
    """office → 'general' | 'runoff' → [(column, party letter)]. A U.S. Senate special held the same day
    (S..USS, e.g. MN 2018, GA 2020) is office USSS; other specials and primaries are left out."""
    out: dict[str, dict[str, list[tuple[str, str]]]] = defaultdict(lambda: defaultdict(list))
    runoffs: dict[str, list[tuple[str, str]]] = defaultdict(list)
    for c in cols:
        m = re.match(rf"^([GRS])(\d\d)(PRE|USS|GOV)([A-Z])([A-Z0-9]{{2,3}})$", c.upper())
        if not m:
            continue
        stage, cyy, off, party, tag = m.groups()
        if stage == "G" and cyy == yy:
            out[OFFICE_CODE[off]]["general"].append((c, party))
        elif stage == "S" and cyy == yy and off == "USS":
            out["USSS"]["general"].append((c, party))
        elif stage == "R":  # a runoff that decided one of these (held weeks later, sometimes next January)
            runoffs[OFFICE_CODE[off]].append((c, party))
    for office, st in out.items():
        # Each contest takes the runoff columns whose candidates also appear in its own general columns
        # (GA 2021: Perdue/Ossoff decided the regular race, Loeffler/Warnock the special).
        tags = {c[-3:].upper() for c, _ in st.get("general", [])}
        st["runoff"] = [(c, p) for c, p in runoffs.get("USS" if office == "USSS" else office, []) if c[-3:].upper() in tags]
    return out


def largest_remainder(x: np.ndarray, total: int) -> np.ndarray:
    f = np.floor(x).astype(np.int64)
    short = int(total - f.sum())
    if short > 0:
        f[np.argsort(-(x - f))[:short]] += 1
    return f


def load_old(st: str, year: int) -> gpd.GeoDataFrame | None:
    """That year's precincts (VEST), cleaned, in the working CRS, with a running id "oid"."""
    from_2016 = (st, year) in SHAPES_2016
    layer = vest_layer(st, 2016 if from_2016 else year)
    if not layer:
        return None
    old = gpd.read_file(layer, engine="pyogrio")
    if from_2016:
        old = names_2016(old, st)
    if "/mggg/" in layer:
        old = mggg_as_vest(old, st, year)
    if (st, year) in OWN_SHAPES and (st, year) != ("TX", 2026):  # name columns written as the state's results write them
        from own_shape_names import add_names
        old = add_names(old, st, year)
    if (st, year) == ("TX", 2026):
        old = gpd.GeoDataFrame({"NAME": [f"{int(c):03d}-{p}" for c, p in zip(old["CNTY"], old["PREC"])]}, geometry=old.geometry, crs=old.crs)
    old = old[~old.geometry.isna() & ~old.geometry.is_empty].reset_index(drop=True)
    bad = ~old.geometry.is_valid
    if bad.any():
        old.loc[bad, "geometry"] = old.loc[bad, "geometry"].apply(make_valid)
    old = old.to_crs(CRS)
    old["oid"] = np.arange(len(old))
    return old


def crosswalk(st: str, old: gpd.GeoDataFrame) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray, int, int] | None:
    """Old precinct → 2024 precinct weights: (old row, 2024 row, weight, is-a-real-split, first pid, n)."""
    meta_path = PRE / "anchors" / f"{st}.json"
    pts = blocks_for(st) if meta_path.exists() else None
    if pts is None:
        return None
    pids = sorted(int(p) for p in json.loads(meta_path.read_text())["precincts"])
    first, n = pids[0], len(pids)
    new_pid = anchor_blocks(st, pts)
    old_id = assign(pts, old, "oid").astype("int64")
    xw = pd.DataFrame({"oid": old_id.values, "pid": new_pid.values, "pop": pts["pop"].values, "one": 1})
    g = xw.groupby(["oid", "pid"], as_index=False)[["pop", "one"]].sum()
    PAIRS[st] = g[["oid", "pid", "pop", "one"]].copy()
    tot = g.groupby("oid")[["pop", "one"]].transform("sum")
    g["w"] = np.where(tot["pop"] > 0, g["pop"] / tot["pop"].replace(0, np.nan), g["one"] / tot["one"])
    # Old precincts holding no block at all: the 2024 precinct under their interior point.
    lone = old.loc[~old["oid"].isin(g["oid"])]
    if len(lone):
        anchor = gpd.read_file(PRE / "anchor" / f"{st}.geojsonl", engine="pyogrio")[["pid", "geometry"]].to_crs(CRS)
        rp = gpd.GeoDataFrame({"oid": lone["oid"].values}, geometry=lone.geometry.representative_point().values, crs=CRS)
        g = pd.concat([g, pd.DataFrame({"oid": rp["oid"].values, "pid": assign(rp, anchor, "pid").astype("int64").values, "pop": 0, "one": 0, "w": 1.0})], ignore_index=True)
    g = g[g["w"] > 0]
    w = g["w"].to_numpy()
    # A real division; slivers from line misalignment (main piece >= 95%) do not count.
    return g["oid"].to_numpy(), (g["pid"] - first).to_numpy(), w, w < 0.95, first, n


def build_state(st: str, year: int, truth: dict) -> str:
    old = load_old(st, year)
    xw = crosswalk(st, old) if old is not None else None
    if xw is None:
        return f"{st}: missing inputs"
    rows, cols_idx, w, split, first, n = xw
    import crosswalk_log  # the record of how the votes are moved: read-only
    xlog = crosswalk_log.Log(st, year, "build_results_vest")
    xlog.lines(rows, cols_idx, w, split, first, n, len(old), identity=False, shape_source=str(vest_layer(st, 2016 if (st, year) in SHAPES_2016 else year)).split("/raw/")[-1])

    yy = f"{year % 100:02d}"
    cs = contests([c for c in old.columns if c not in ("geometry", "oid")], yy)
    offices: dict[str, list[list[int]]] = {}
    est: dict[str, list[int]] = {}
    sums: dict[str, dict] = {}
    notes = []
    for office in ("PRES", "USS", "USSS", "GOV"):
        if st == "DC" and office != "PRES":
            continue  # DC's "U.S. Senator" is the shadow senator, not a Senate seat
        stage = "runoff" if cs.get(office, {}).get("runoff") else "general"
        cols = cs.get(office, {}).get(stage, [])
        if not cols:
            continue
        v = old[[c for c, _ in cols]].apply(pd.to_numeric, errors="coerce").fillna(0)
        dcol, rcol = B.slot_columns([(c, p, int(v[c].sum())) for c, p in cols])
        d_old = v[dcol].to_numpy() if dcol else np.zeros(len(old))
        r_old = v[rcol].to_numpy() if rcol else np.zeros(len(old))
        o_old = v.sum(axis=1).to_numpy() - d_old - r_old
        parts = []
        for comp in (d_old, r_old, o_old):
            acc = np.zeros(n)
            np.add.at(acc, cols_idx, comp[rows] * w)
            parts.append(largest_remainder(acc, int(round(comp.sum()))))
        tot_old = d_old + r_old + o_old
        allv, splitv = np.zeros(n), np.zeros(n)
        np.add.at(allv, cols_idx, tot_old[rows] * w)
        np.add.at(splitv, cols_idx, np.where(split, tot_old[rows] * w, 0))
        offices[office] = [[int(a), int(b), int(c)] for a, b, c in zip(*parts)]
        est[office] = [int(round(100 * s / a)) if a > 0 else 0 for s, a in zip(splitv, allv)]
        xlog.begin(office)
        xlog.shape_votes([d_old, r_old, o_old], {"d": dcol, "r": rcol, "all": [c for c, _ in cols], "stage": stage})
        xlog.save(office, parts, f"vest-{year}", basis="slot")
        sums[office] = {"d": int(parts[0].sum()), "r": int(parts[1].sum()), "o": int(parts[2].sum()), "precincts_with_votes": int(((parts[0] + parts[1] + parts[2]) > 0).sum()),
                        "src": f"vest-{year}", "basis": "slot", "est": round(float(splitv.sum() / allv.sum()), 4) if allv.sum() else 0.0, **({"stage": "runoff"} if stage == "runoff" else {})}
        notes.append(f"{office}{'(runoff)' if stage == 'runoff' else ''} est {sums[office]['est']:.0%}")

    path, had = SF.built(st, year), SF.current(st, year)
    doc = json.loads(had.read_text()) if had.exists() else {"year": year, "st": st, "n": n, "first_pid": first, "offices": {}, "districts": {}, "basis": {}, "est": {}, "src": []}
    doc["offices"].update(offices)
    doc.setdefault("est", {}).update(est)
    doc.setdefault("basis", {}).update({o: "slot" for o in offices})
    doc["src"] = sorted(set(doc.get("src", [])) | {f"vest-{year}"})
    path.write_text(json.dumps(doc, separators=(",", ":")) + "\n")
    line = update_cells(st, year, n, sums, truth)
    return f"{st} {n:6d}  old {len(old):5d}  {line}   [{', '.join(notes)}]"


def build_virginia_legislature(year: int, truth: dict) -> list[str]:
    """Virginia's odd-year legislature: VEST publishes it as separate layers with one column per party
    (G19HODDEM, G19SOVREP, ...) and the district of each precinct (HOD_DIST / SOV_DIST)."""
    st, out = "VA", []
    for suffix, office, tag, dcol in (("statehouse", "SLDL", "HOD", "HOD_DIST"), ("statesenate", "SLDU", "SOV", "SOV_DIST")):
        z = RAW / "vest" / str(year) / f"va_{year}_{suffix}.zip"
        if not z.exists() or st not in truth.get(year, {}).get(office, {}):
            continue
        with zipfile.ZipFile(z) as zf:
            shp = next(n for n in zf.namelist() if n.lower().endswith(".shp"))
        old = gpd.read_file(f"/vsizip/{z}/{shp}", engine="pyogrio")
        old = old[~old.geometry.isna() & ~old.geometry.is_empty].reset_index(drop=True)
        bad = ~old.geometry.is_valid
        if bad.any():
            old.loc[bad, "geometry"] = old.loc[bad, "geometry"].apply(make_valid)
        old = old.to_crs(CRS)
        old["oid"] = np.arange(len(old))
        rows, cols_idx, w, split, first, n = crosswalk(st, old)
        pre = f"G{year % 100:02d}{tag}"
        cols = [c for c in old.columns if c.upper().startswith(pre)]
        v = old[cols].apply(pd.to_numeric, errors="coerce").fillna(0)
        d_old = v[[c for c in cols if c.upper().endswith("DEM")]].sum(axis=1).to_numpy()
        r_old = v[[c for c in cols if c.upper().endswith("REP")]].sum(axis=1).to_numpy()
        o_old = v.sum(axis=1).to_numpy() - d_old - r_old
        parts = []
        for comp in (d_old, r_old, o_old):
            acc = np.zeros(n)
            np.add.at(acc, cols_idx, comp[rows] * w)
            parts.append(largest_remainder(acc, int(round(comp.sum()))))
        tot_old = d_old + r_old + o_old
        allv, splitv = np.zeros(n), np.zeros(n)
        np.add.at(allv, cols_idx, tot_old[rows] * w)
        np.add.at(splitv, cols_idx, np.where(split, tot_old[rows] * w, 0))
        dist = old[dcol].astype(str).str.strip().to_numpy()
        g = pd.DataFrame({"pid": cols_idx, "d": dist[rows], "v": tot_old[rows] * w + 1e-9})
        g = g.groupby(["pid", "d"], as_index=False)["v"].sum().sort_values("v").drop_duplicates("pid", keep="last")
        lab = [""] * n
        for pid_, d in zip(g["pid"], g["d"]):
            lab[int(pid_)] = d.zfill(2 if office == "SLDU" else 3) if d.isdigit() else d
        path, had = SF.built(st, year), SF.current(st, year)
        doc = json.loads(had.read_text()) if had.exists() else {"year": year, "st": st, "n": n, "first_pid": first, "offices": {}, "districts": {}, "basis": {}, "est": {}, "src": []}
        doc["offices"][office] = [[int(a), int(b), int(c)] for a, b, c in zip(*parts)]
        doc.setdefault("districts", {})[office] = lab
        doc.setdefault("est", {})[office] = [int(round(100 * s_ / a)) if a > 0 else 0 for s_, a in zip(splitv, allv)]
        doc.setdefault("basis", {})[office] = "party"
        doc["src"] = sorted(set(doc.get("src", [])) | {f"vest-{year}"})
        path.write_text(json.dumps(doc, separators=(",", ":")) + "\n")
        sums = {office: {"d": int(parts[0].sum()), "r": int(parts[1].sum()), "o": int(parts[2].sum()), "precincts_with_votes": int(((parts[0] + parts[1] + parts[2]) > 0).sum()),
                         "src": f"vest-{year}", "basis": "party", "est": round(float(splitv.sum() / allv.sum()), 4) if allv.sum() else 0.0}}
        out.append(f"VA {year} {office}  old {len(old)}  " + update_cells(st, year, n, sums, truth))
    return out


B_FIPS = {
    "AL": "01", "AK": "02", "AZ": "04", "AR": "05", "CA": "06", "CO": "08", "CT": "09", "DE": "10", "DC": "11",
    "FL": "12", "GA": "13", "HI": "15", "ID": "16", "IL": "17", "IN": "18", "IA": "19", "KS": "20", "KY": "21",
    "LA": "22", "ME": "23", "MD": "24", "MA": "25", "MI": "26", "MN": "27", "MS": "28", "MO": "29", "MT": "30",
    "NE": "31", "NV": "32", "NH": "33", "NJ": "34", "NM": "35", "NY": "36", "NC": "37", "ND": "38", "OH": "39",
    "OK": "40", "OR": "41", "PA": "42", "RI": "44", "SC": "45", "SD": "46", "TN": "47", "TX": "48", "UT": "49",
    "VT": "50", "VA": "51", "WA": "53", "WV": "54", "WI": "55", "WY": "56",
}


def main() -> None:
    year = int(sys.argv[1])
    states = [s.upper() for s in sys.argv[2:]] or B.STATES
    truth = B.load_truth()
    for st in states:
        try:
            print(build_state(st, year, truth), flush=True)
        except Exception as e:  # keep going; one state's quirk should not stop the run
            print(f"{st}: FAILED {type(e).__name__}: {str(e)[:200]}", flush=True)
        if st == "VA" and year % 2:
            for line in build_virginia_legislature(year, truth):
                print(line, flush=True)


if __name__ == "__main__":
    main()
