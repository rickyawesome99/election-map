#!/usr/bin/env python3
"""For every 2024 anchor precinct, the share of its 2020 population in each congressional district,
on each set of lines the Census Bureau publishes by block:

  116  the 116th Congress (elected 2018). Also the lines of 2016 everywhere but Pennsylvania, and of
       2020 everywhere but North Carolina.            source: 2020 Block Assignment Files
  118  the 118th Congress (elected 2022)              source: cd118 block equivalency file
  119  the 119th Congress (elected 2024)              source: cd119 (only AL GA LA NY NC differ from 118)
  2026 the lines redrawn for 2026, for the redrawn states that elect a tracked office that year:
       TX  Texas Legislative Council PLANC2333 block file
       FL  Office of Economic and Demographic Research EOGPCRP2026 block file
       CA  Statewide Database AB 604 (Proposition 50) block file
       AL OH TN LA UT  no block file found: each block goes to the district of public/congressional-districts-2026.json
              holding its interior point (a simplified drawing, so blocks on a line can land on the wrong side)
       NC  the same, but only for blocks in or out of NC-01 and NC-03 (the only districts the 2025 redraw moved)

Each 2020 block sits in one district (the Census file) and one precinct (raw/crosswalk/{ST}_block_pid.parquet,
row-aligned with raw/locale/{ST}.parquet, which carries the block ids and populations). A precinct's share
in a district is that district's part of the precinct's block population; a precinct with no population
falls back to block count.

Writes data-entry/statewide/raw/cd-shares/{ST}-{era}.json:
  {"st", "era", "first_pid", "n", "shares": {"<pid - first_pid>": [["<district, 2 digits>", share], ...]}}

  python3 scripts/statewide/build_cd_shares.py            # every state with a tracked race and 2+ districts
  python3 scripts/statewide/build_cd_shares.py PA NC
"""
from __future__ import annotations

import csv
import io
import json
import sys
import urllib.request
import zipfile
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
PRE = ROOT / "data-entry" / "precincts"
RAW = ROOT / "data-entry" / "statewide" / "raw"
BAF = RAW / "baf"
OUT = RAW / "cd-shares"
FIPS = {
    "AL": "01", "AK": "02", "AZ": "04", "AR": "05", "CA": "06", "CO": "08", "CT": "09", "DE": "10", "DC": "11",
    "FL": "12", "GA": "13", "HI": "15", "ID": "16", "IL": "17", "IN": "18", "IA": "19", "KS": "20", "KY": "21",
    "LA": "22", "ME": "23", "MD": "24", "MA": "25", "MI": "26", "MN": "27", "MS": "28", "MO": "29", "MT": "30",
    "NE": "31", "NV": "32", "NH": "33", "NJ": "34", "NM": "35", "NY": "36", "NC": "37", "ND": "38", "OH": "39",
    "OK": "40", "OR": "41", "PA": "42", "RI": "44", "SC": "45", "SD": "46", "TN": "47", "TX": "48", "UT": "49",
    "VT": "50", "VA": "51", "WA": "53", "WV": "54", "WI": "55", "WY": "56",
}
URL_118 = "https://www2.census.gov/programs-surveys/decennial/rdo/mapping-files/2023/118-congressional-district-bef/cd118.zip"
URL_119 = "https://www2.census.gov/programs-surveys/decennial/rdo/mapping-files/2025/119-congressional-district-befs/cd119.zip"
URL_116 = "https://www2.census.gov/geo/docs/maps-data/data/baf2020/BlockAssign_ST{fips}_{st}.zip"


def fetch(url: str, dest: Path) -> Path:
    if not dest.exists():
        dest.parent.mkdir(parents=True, exist_ok=True)
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        dest.write_bytes(urllib.request.urlopen(req, timeout=300).read())
    return dest


def member(z: zipfile.ZipFile, prefix: str) -> str | None:
    return next((n for n in z.namelist() if n.startswith(prefix)), None)


STATE_2026 = {
    "TX": ("https://data.capitol.texas.gov/dataset/748c952b-e926-4f44-8d01-a738884b3ec8/resource/bc1ad997-3d59-40f7-8d7f-72a74bb4a5e4/download/planc2333_blk.zip", "tx_planc2333_blk.zip"),
    "FL": ("https://edr.state.fl.us/Content/redistricting/2026redistricting/EOGPCRP2026.txt", "fl_EOGPCRP2026.txt"),
    "CA": ("https://statewidedatabase.org/pub/data/d25/AB604.zip", "ca_ab604.zip"),
}
DRAWN_2026 = ("AL", "OH", "TN", "LA", "NC", "UT")
# NC's 2025 redraw moved only NC-01 and NC-03: every other block keeps its exact cd119 district, so the
# simplified drawing decides only blocks on either side of those two.
DRAWN_CHANGED_ONLY = {"NC": {"01", "03"}}


def blocks_2026(st: str) -> dict[str, str]:
    if st in STATE_2026:
        url, name = STATE_2026[st]
        path = fetch(url, BAF / name)
        raw = zipfile.ZipFile(path).read(zipfile.ZipFile(path).namelist()[0]) if name.endswith(".zip") else path.read_bytes()
        out = {}
        for r in csv.reader(io.StringIO(raw.decode("utf-8-sig"))):
            if len(r) >= 2 and r[0].strip().isdigit():
                out[r[0].strip().zfill(15)] = str(int(float(r[1]))).zfill(2)
        return out
    import geopandas as gpd
    blocks = pd.read_parquet(PRE / "raw" / "locale" / f"{st}.parquet", columns=["geoid", "lat", "lon"])
    pts = gpd.GeoDataFrame(blocks[["geoid"]], geometry=gpd.points_from_xy(blocks["lon"], blocks["lat"]), crs=4326)
    dist = gpd.read_file(ROOT / "public" / "congressional-districts-2026.json").set_crs(4326, allow_override=True)
    dist = dist[dist["STATEFP"] == FIPS[st]].copy()
    # Some spliced-in states (UT) carry only GEOID, not CD119FP.
    dist["CD119FP"] = dist["CD119FP"].fillna(dist["GEOID"].astype(str).str[-2:])
    dist = dist[["CD119FP", "geometry"]]
    dist["geometry"] = dist.geometry.make_valid()
    j = gpd.sjoin(pts, dist, how="left", predicate="within")
    j = j[~j.index.duplicated()]
    miss = j["CD119FP"].isna()
    if miss.any():
        near = gpd.sjoin_nearest(pts[miss].to_crs(5070), dist.to_crs(5070), how="left")
        j.loc[miss, "CD119FP"] = near[~near.index.duplicated()]["CD119FP"].values
    drawn = dict(zip(j["geoid"], j["CD119FP"].astype(str).str.zfill(2)))
    changed = DRAWN_CHANGED_ONLY.get(st)
    if changed:
        exact = block_districts(st, 119)
        return {g: d if d in changed or exact.get(g) in changed else exact.get(g, d) for g, d in drawn.items()}
    return drawn


def block_districts(st: str, era: int) -> dict[str, str]:
    """{block GEOID: district} for one state on one set of lines."""
    fips = FIPS[st]
    if era == 2026:
        return blocks_2026(st)
    if era == 116:
        z = zipfile.ZipFile(fetch(URL_116.format(fips=fips, st=st), BAF / f"baf2020_{st}.zip"))
        text, sep = z.read(f"BlockAssign_ST{fips}_{st}_CD.txt").decode(), "|"
    else:
        z119 = zipfile.ZipFile(fetch(URL_119, BAF / "cd119.zip"))
        z118 = zipfile.ZipFile(fetch(URL_118, BAF / "cd118.zip"))
        name = member(z119, f"{fips}_{st}_") if era == 119 else None
        z = z119 if name else z118
        name = name or member(z118, f"{fips}_{st}_")
        text, sep = z.read(name).decode(), ","
    out = {}
    rows = csv.reader(io.StringIO(text), delimiter=sep)
    next(rows)
    for r in rows:
        if len(r) >= 2:
            out[r[0].strip()] = r[1].strip().zfill(2)
    return out


def build(st: str, era: int) -> str:
    xw = pd.read_parquet(PRE / "raw" / "crosswalk" / f"{st}_block_pid.parquet")
    blocks = pd.read_parquet(PRE / "raw" / "locale" / f"{st}.parquet", columns=["geoid", "pop"])
    assert len(xw) == len(blocks), f"{st}: crosswalk and block file differ in length"
    cd = block_districts(st, era)
    df = pd.DataFrame({"pid": xw["pid"].values, "pop": blocks["pop"].values, "cd": blocks["geoid"].map(cd).values})
    unplaced = int(df.loc[df["cd"].isna() | df["cd"].isin(["ZZ"]), "pop"].sum())
    df = df[df["pid"].notna() & df["cd"].notna() & ~df["cd"].isin(["ZZ"])].copy()
    df["pid"] = df["pid"].astype(int)
    df["n"] = 1
    meta = json.load(open(PRE / "anchors" / f"{st}.json"))
    pids = sorted(int(p) for p in meta["precincts"])
    first = pids[0]
    g = df.groupby(["pid", "cd"])[["pop", "n"]].sum().reset_index()
    shares = {}
    for pid, grp in g.groupby("pid"):
        w = grp["pop"] if grp["pop"].sum() > 0 else grp["n"]
        tot = float(w.sum())
        shares[str(pid - first)] = [[d, round(float(v) / tot, 4)] for d, v in zip(grp["cd"], w) if v > 0]
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / f"{st}-{era}.json").write_text(json.dumps({"st": st, "era": era, "first_pid": first, "n": len(pids), "shares": shares}, separators=(",", ":")))
    split = sum(1 for v in shares.values() if len(v) > 1)
    return f"{st}-{era}: {len(shares)} of {len(pids)} precincts placed, {split} split, {unplaced} people in blocks with no district"


def main():
    args = [a.upper() for a in sys.argv[1:]]
    if not args:
        states = {r["state"] for r in csv.DictReader(open(ROOT / "data-entry" / "statewide" / "statewide_races.csv"))}
        args = sorted(states)
    for st in args:
        for era in (116, 118, 119) + ((2026,) if st in STATE_2026 or st in DRAWN_2026 else ()):
            try:
                print(build(st, era), flush=True)
            except Exception as e:  # noqa: BLE001
                print(f"{st}-{era}: FAILED {type(e).__name__}: {e}", flush=True)


if __name__ == "__main__":
    main()
