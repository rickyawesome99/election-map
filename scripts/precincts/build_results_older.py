#!/usr/bin/env python3
"""2012-2015 results onto the 2024 precincts, from the sources that publish them already joined to shapes.

No national precinct file with boundaries exists before 2016 (VEST starts there; its 2012 set is Florida and
Kansas only, read by build_results_vest.py, and California comes from build_results_swdb.py). This builder
reads the other ready-made sources. Every one is a layer of polygons carrying vote columns; the votes move to
the 2024 precincts through 2020 Census blocks exactly as in build_results_vest.py (population-weighted,
largest-remainder rounding, "est" = share of a precinct's vote that arrived through a real split).

  dra    The 2012 presidential vote on 2020 voting districts, from Dave's Redistricting's vtd_data packages
         (dataset E_12_PRES; its source is the Ryne Rohla / Decision Desk HQ national precinct collection).
         Two-party figures that someone else already moved from 2012 precincts to 2020 voting districts, so
         every value is an estimate: "est" is written as 100 for every precinct. Each county's Democratic and
         Republican votes are scaled to the county's certified figures, and the county's certified votes for
         other candidates are spread over its voting districts in proportion to the two-party vote, so margins
         are shares of every vote cast like the other years. A county whose package total is more than
         RAKE_MAX away from certified is left as published. Licence: CC BY-SA 4.0 and "you agree not to sell
         any of this data".

  tlc    Texas 2012 and 2014, every office, from the Texas Legislative Council's election data by voting
         district and the voting-district layer of the same election (data.capitol.texas.gov, "2010s Archived
         Election Data" and "2010s Archived VTD & Precinct Geography", CC BY). The Council's figures are its own
         compilation and can sit a few hundred votes from the certified count.

  mggg   Precinct (Vermont: town) shapefiles with results already joined, from the Metric Geometry and
         Gerrymandering Group's state repositories (github.com/mggg-states, Open Database License). Delaware,
         Minnesota and Wisconsin, with the legislature. (The Vermont town file was tried and dropped: it holds
         about 60% of the state's 2012 Democratic vote.) A file with no column for other candidates gets the state's certified
         presidential other vote spread in proportion to the two-party vote.

  python3 scripts/precincts/build_results_older.py tlc 2012 2014
  python3 scripts/precincts/build_results_older.py mggg           # DE MN WI
  python3 scripts/precincts/build_results_older.py dra            # every state with a package on disk
  python3 scripts/precincts/build_results_older.py dra OH PA
  python3 scripts/precincts/build_results_older.py prune          # drop 2012-2015 by-name contests more than PRUNE_TOL from certified
  python3 scripts/precincts/build_results_older.py seed           # coverage cells for 2012-2015 ("missing"/"na")
"""
from __future__ import annotations

import csv
import glob
import json
import re
import sys
import zipfile
from collections import defaultdict
from pathlib import Path

import geopandas as gpd
import numpy as np
import pandas as pd
from shapely import make_valid
from shapely.geometry import shape

sys.path.insert(0, str(Path(__file__).parent))
import site_files as SF  # noqa: E402
import build_results_2024 as B  # noqa: E402
import build_results_vest as V  # noqa: E402
from coverage import COVERAGE, update_cells  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
DRA_CACHE = Path("/private/tmp/claude-501/-Users-rickyjia-election-map/dra-cache")
YEARS = (2012, 2013, 2014, 2015)
RAKE_MAX = 0.15
# States whose 2012 presidential vote comes from a source with that year's own precinct lines.
BETTER_2012_PRES = {"CA": "swdb-2012", "FL": "vest-2012", "KS": "vest-2012", "TX": "tlc-2012", "MN": "mggg-2012", "WI": "mggg-2012", "PA": "openelections-2012", "MA": "heda-2012"}


def clean(gdf: gpd.GeoDataFrame) -> gpd.GeoDataFrame:
    gdf = gdf[~gdf.geometry.isna() & ~gdf.geometry.is_empty].reset_index(drop=True)
    bad = ~gdf.geometry.is_valid
    if bad.any():
        gdf.loc[bad, "geometry"] = gdf.loc[bad, "geometry"].apply(make_valid)
    gdf = gdf.to_crs(V.CRS)
    gdf["oid"] = np.arange(len(gdf))
    return gdf


def place(st: str, year: int, old: gpd.GeoDataFrame, contests: dict[str, dict], src: str, truth: dict, est_all: bool = False, notes: dict | None = None, drop_src: str | None = None, explained: dict | None = None) -> str:
    """contests: office -> {"comp": (n_old, 3) array of D, R, other; "basis": "slot" | "party";
    "dist": optional array of district labels per old row}. Writes the year file and the coverage cells."""
    xw = V.crosswalk(st, old)
    if xw is None:
        return f"{st}: missing inputs"
    rows, cols_idx, w, split, first, n = xw
    path, had = SF.built(st, year), SF.current(st, year)
    doc = json.loads(had.read_text()) if had.exists() else {"year": year, "st": st, "n": n, "first_pid": first, "offices": {}, "districts": {}, "basis": {}, "est": {}, "src": []}
    import crosswalk_log  # the record of how the votes are moved (crosswalk_log.py): read-only, changes no figure
    xlog = crosswalk_log.Log(st, year, "build_results_older")
    # The callers hand over votes already on these shapes (read from the shape file, or placed on it by name):
    # the record starts there. How a reported precinct reached its shape is not in it.
    xlog.lines(rows, cols_idx, w, split, first, n, len(old), identity=False, shape_source="the shapes the votes were handed over on", starts_at="votes per shape")
    sums, log = {}, []
    for office, c in contests.items():
        comp = np.asarray(c["comp"], dtype=float)
        if comp.sum() == 0:
            continue
        parts = []
        for k in range(3):
            acc = np.zeros(n)
            np.add.at(acc, cols_idx, comp[rows, k] * w)
            parts.append(V.largest_remainder(acc, int(round(comp[:, k].sum()))))
        tot_old = comp.sum(axis=1)
        allv, splitv = np.zeros(n), np.zeros(n)
        np.add.at(allv, cols_idx, tot_old[rows] * w)
        est_rows = np.asarray(c["est_rows"], dtype=bool)[rows] if c.get("est_rows") is not None else np.zeros(len(rows), dtype=bool)
        np.add.at(splitv, cols_idx, np.where(split | est_rows, tot_old[rows] * w, 0))
        doc["offices"][office] = [[int(a), int(b), int(c_)] for a, b, c_ in zip(*parts)]
        doc.setdefault("est", {})[office] = [100 if a > 0 else 0 for a in allv] if est_all else [int(round(100 * s / a)) if a > 0 else 0 for s, a in zip(splitv, allv)]
        doc.setdefault("basis", {})[office] = c.get("basis", "slot")
        if c.get("dist") is not None:
            dist = np.asarray(c["dist"], dtype=object)
            g = pd.DataFrame({"pid": cols_idx, "d": dist[rows], "v": tot_old[rows] * w + 1e-9})
            g = g[g["d"] != ""].groupby(["pid", "d"], as_index=False)["v"].sum().sort_values("v").drop_duplicates("pid", keep="last")
            lab = [""] * n
            width = 2 if office in ("USH", "SLDU") else 3
            for p, d in zip(g["pid"], g["d"]):
                lab[int(p)] = d.zfill(width) if str(d).isdigit() else str(d)
            doc.setdefault("districts", {})[office] = lab
        est = 1.0 if est_all else round(float(splitv.sum() / allv.sum()), 4) if allv.sum() else 0.0
        sums[office] = {"d": int(parts[0].sum()), "r": int(parts[1].sum()), "o": int(parts[2].sum()), "precincts_with_votes": int(((parts[0] + parts[1] + parts[2]) > 0).sum()),
                        "src": src, "basis": c.get("basis", "slot"), "est": est}
        log.append(f"{office} est {est:.0%}")
        xlog.begin(office)
        xlog.shape_votes([comp[:, 0], comp[:, 1], comp[:, 2]], {"all": "the caller's D, R and other per shape"})
        xlog.save(office, parts, src, basis=c.get("basis", "slot"))
    doc["src"] = sorted((set(doc.get("src", [])) | {src}) - {drop_src})
    path.write_text(json.dumps(doc, separators=(",", ":")) + "\n")
    line = update_cells(st, year, n, sums, truth, explained=explained, remarks=notes)
    return f"{st} {n:6d}  old {len(old):5d}  {line}   [{', '.join(log)}]"


# ---- Dave's Redistricting: 2012 president on 2020 voting districts -------------------------------------------

def county_pres_2012() -> dict[str, tuple[int, int, int]]:
    out = {}
    with open(ROOT / "data" / "county_presidential_results_2008_2024.csv", newline="") as f:
        for r in csv.DictReader(f):
            if r.get("total_2012"):
                out[r["county_id"].zfill(5)] = (B._num(r["dem_2012"]), B._num(r["gop_2012"]), B._num(r["oth_2012"]))
    return out


def dra(st: str, truth: dict, cert: dict) -> str:
    found = glob.glob(str(DRA_CACHE / st / "*.geojson"))
    if not found:
        return f"{st}: no package on disk"
    fc = json.load(open(found[0]))
    ids, dem, rep, geoms = [], [], [], []
    for f in fc["features"]:
        e = (f["properties"].get("datasets") or {}).get("E_12_PRES")
        if not f.get("geometry") or e is None:
            continue
        ids.append(f["properties"]["id"]); dem.append(float(e.get("Dem", 0) or 0)); rep.append(float(e.get("Rep", 0) or 0))
        geoms.append(shape(f["geometry"]))
    if not ids or sum(dem) + sum(rep) == 0:
        return f"{st}: the package has no 2012 presidential vote"
    old = clean(gpd.GeoDataFrame({"vtd": ids, "d": dem, "r": rep}, geometry=geoms, crs=4326))
    comp = np.zeros((len(old), 3))
    comp[:, 0], comp[:, 1] = old["d"], old["r"]
    cty = old["vtd"].str[:5].to_numpy()
    left, raked, off = [], 0, []
    for c in sorted(set(cty)):
        m = cty == c
        have = comp[m, :2].sum(axis=0)
        want = cert.get(c)
        if not want or have.min() <= 0 or abs(have.sum() - (want[0] + want[1])) > RAKE_MAX * (want[0] + want[1]):
            left.append(c)
            continue
        off.append(abs(have.sum() - (want[0] + want[1])) / (want[0] + want[1]))
        two = comp[m, 0] + comp[m, 1]
        comp[m, 0] = V.largest_remainder(comp[m, 0] * want[0] / have[0], want[0])
        comp[m, 1] = V.largest_remainder(comp[m, 1] * want[1] / have[1], want[1])
        comp[m, 2] = V.largest_remainder(two * want[2] / two.sum(), want[2])
        raked += 1
    note = "2012 president: Decision Desk HQ precinct figures as carried on 2020 voting districts by Dave's Redistricting, scaled to each county's certified vote; an estimate in every precinct."
    if left:
        note += f" {len(left)} count{'y' if len(left) == 1 else 'ies'} left as published (package total more than {RAKE_MAX:.0%} from certified, or no certified row)."
    line = place(st, 2012, old, {"PRES": {"comp": comp, "basis": "slot"}}, "dra-2012", truth, est_all=True, notes={(st, "PRES"): note})
    off = np.array(off or [0.0])
    return f"{line}  counties scaled {raked} (before scaling: median {np.median(off):.2%} off, {int((off > 0.02).sum())} over 2%), left {len(left)}{' ' + ','.join(left[:8]) if left else ''}"


# ---- Texas Legislative Council: every office on the voting districts of that election ------------------------

TLC = ROOT / "data-entry" / "precincts" / "raw" / "tlc"
TLC_OFFICE = [(r"President", "PRES"), (r"U\.S\. Sen", "USS"), (r"Governor", "GOV"), (r"U\.S\. Rep (\d+)", "USH"), (r"State Sen (\d+)", "SLDU"), (r"State Rep (\d+)", "SLDL")]


def tlc(year: int, truth: dict) -> str:
    yy = f"{year % 100:02d}"
    z = TLC / f"vtd{yy}g.zip"
    with zipfile.ZipFile(z) as zf:
        shp = next(n for n in zf.namelist() if n.lower().endswith(".shp"))
    old = clean(gpd.read_file(f"/vsizip/{z}/{shp}", engine="pyogrio")[["CNTYVTD", "geometry"]])
    oid = dict(zip(old["CNTYVTD"].astype(str), old["oid"]))
    with zipfile.ZipFile(TLC / f"ftp_election_data_{yy}g.zip") as zf:
        name = next(n for n in zf.namelist() if n.endswith(f"{year}_General_Election_Returns.csv"))
        data = pd.read_csv(zf.open(name), dtype=str, na_filter=False)
    data["v"] = pd.to_numeric(data["Votes"], errors="coerce").fillna(0)
    data["oid"] = [oid.get(k, -1) for k in data["cntyvtd"]]
    lost = data.loc[data["oid"] < 0, "v"].sum()
    data = data[data["oid"] >= 0]
    contests: dict[str, dict] = {}
    explained = {}
    notes_tx: dict = {}
    leg = json.loads((ROOT / "data-entry" / "state-leg-results" / f"TX-{year}.json").read_text())
    held = {"USH": sum(1 for (y, st, _d) in B.house_certified() if y == year and st == "TX"), "SLDU": len(leg["senate"]["districts"]), "SLDL": len(leg["house"]["districts"])}
    for pat, office in TLC_OFFICE:
        hit = data["Office"].str.fullmatch(pat)
        sub = data[hit].copy()
        if sub.empty or "TX" not in truth.get(year, {}).get(office, {}):
            continue
        sub["dist"] = sub["Office"].str.extract(r"(\d+)$")[0] if "(" in pat else ""
        comp = np.zeros((len(old), 3))
        dist = np.full(len(old), "", dtype=object)
        top = np.zeros(len(old))
        for d, g in sub.groupby("dist"):
            if office in ("SLDU", "SLDL"):
                slot = {"D": 0, "R": 1}
                side = g["Party"].map(lambda p: slot.get(p, 2)).to_numpy()
            else:
                tot = g.groupby(["Name", "Party"])["v"].sum()
                dc, rc = B.slot_columns([(n, p, int(t)) for (n, p), t in tot.items()])
                side = np.array([0 if n == dc else 1 if n == rc else 2 for n in g["Name"]])
            np.add.at(comp, (g["oid"].to_numpy(), side), g["v"].to_numpy())
            if d != "":
                per = g.groupby("oid")["v"].sum()
                better = per.to_numpy() > top[per.index.to_numpy()]
                dist[per.index.to_numpy()[better]] = d
                top[per.index.to_numpy()[better]] = per.to_numpy()[better]
        est_rows = np.zeros(len(old), dtype=bool)
        filled = 0
        if office in ("USH", "SLDU", "SLDL"):
            filled = tlc_fill(year, office, old, data, set(sub["dist"]), comp, dist, est_rows)
        contests[office] = {"comp": comp, "basis": "party" if office in ("SLDU", "SLDL") else "slot", "dist": dist if office in ("USH", "SLDU", "SLDL") else None, "est_rows": est_rows}
        absent = held.get(office, 0) - sub["dist"].nunique() - filled
        if filled:
            notes_tx[("TX", office)] = (f"The Texas Legislative Council's file leaves out races without both a Democrat and a Republican: {filled} of {held[office]} districts "
                                        "come from the Secretary of State's county figures, spread over each county's part of the district by the party's "
                                        f"{'president' if year == 2012 else 'governor'} vote (estimates). The other districts are the Council's precinct counts.")
        if absent > 0:
            explained[("TX", office)] = f"The Texas Legislative Council's file leaves out races with one major-party candidate: {absent} of {held[office]} districts have no precinct votes here. Every district in the file matches the certified count."
    line = place("TX", year, old, contests, f"tlc-{year}", truth, drop_src="dra-2012", explained=explained, notes=notes_tx)
    return f"{line}  votes on no shape {int(lost)}"


# Races the Council's file leaves out (no Democrat or no Republican on the ballot), filled 2026-12-20 from the Secretary
# of State's county figures (fetch_texas_sos.py → raw/official/tx/{year}_county_races.csv). Each county's figure for a
# district goes to that county's voting districts inside the district: the Council's own district where it has one,
# else the district map the voting district's interior point falls in (the maps agree with the Council's assignment on
# 99.3–99.7% of voting districts). Within a county piece, a Democrat's votes follow the voting district's Democratic
# vote for president (2012) or governor (2014), a Republican's the Republican vote, anyone else's the total.
TLC_MAPS = {("SLDL", 2012): ("public/state-leg-districts-historical/house/TX-2012.json", "DISTRICT"),
            ("SLDL", 2014): ("public/state-leg-districts-historical/house/TX-2020.json", "DISTRICT"),
            ("SLDU", 2012): ("public/state-leg-districts-historical/senate/TX-2020.json", "DISTRICT"),
            ("SLDU", 2014): ("public/state-leg-districts-historical/senate/TX-2020.json", "DISTRICT"),
            ("USH", 2012): ("public/congressional-districts-2012.json", "CD114FP"),
            ("USH", 2014): ("public/congressional-districts-2012.json", "CD114FP")}


def tlc_fill(year: int, office: str, old: gpd.GeoDataFrame, data: pd.DataFrame, have: set, comp: np.ndarray, dist: np.ndarray, est_rows: np.ndarray) -> int:
    src = ROOT / "data-entry" / "precincts" / "raw" / "official" / "tx" / f"{year}_county_races.csv"
    if not src.exists():
        return 0
    sos = pd.read_csv(src, dtype={"district": str})
    sos = sos[(sos["office"] == office) & ~sos["district"].isin(have) & (sos["party"] != "W-I")]
    if sos.empty:
        return 0
    path, col = TLC_MAPS[(office, year)]
    maps = gpd.read_file(ROOT / path)
    maps = (maps if maps.crs else maps.set_crs(4326))
    if "STATEFP" in maps.columns:
        maps = maps[maps["STATEFP"].astype(str) == "48"]
    pts = gpd.GeoDataFrame(geometry=old.geometry.to_crs(3083).representative_point(), crs=3083).to_crs(maps.crs)
    j = gpd.sjoin(pts, maps[[col, "geometry"]], how="left", predicate="within")
    geo = j[~j.index.duplicated()][col].reindex(range(len(old))).fillna("").astype(str).str.lstrip("0").to_numpy()
    top = "President" if year == 2012 else "Governor"
    t = data[data["Office"] == top]
    wd, wr, wt = (np.zeros(len(old)) for _ in range(3))
    np.add.at(wd, t.loc[t["Party"] == "D", "oid"].to_numpy(), t.loc[t["Party"] == "D", "v"].to_numpy())
    np.add.at(wr, t.loc[t["Party"] == "R", "oid"].to_numpy(), t.loc[t["Party"] == "R", "v"].to_numpy())
    np.add.at(wt, t["oid"].to_numpy(), t["v"].to_numpy())
    cfips = {re.sub(r"[^A-Z]", "", c.upper()): int(f) for c, f in zip(data["County"], data["FIPS"])}
    vcounty = np.full(len(old), -1)
    vcounty[data["oid"].to_numpy()] = data["FIPS"].astype(int).to_numpy()  # every voting district has a president / governor row
    known = dist != ""
    unplaced = 0
    for (d, county), g in sos.groupby(["district", "county"]):
        f = cfips.get(re.sub(r"[^A-Z]", "", county.upper()))
        inc = (vcounty == f) if f is not None else np.zeros(len(old), dtype=bool)
        m = inc & (((dist == d)) | (~known & (geo == d)))
        if not m.any():
            m = inc & (geo == d)
        if not m.any():
            unplaced += int(g["votes"].sum())
            m = inc
        if not m.any():
            continue
        for party, v in zip(g["party"], g["votes"]):
            k, wv = (0, wd) if party == "DEM" else (1, wr) if party == "REP" else (2, wt)
            ww = wv[m] if wv[m].sum() > 0 else (wt[m] if wt[m].sum() > 0 else np.ones(m.sum()))
            comp[np.flatnonzero(m), k] += v * ww / ww.sum()
        est_rows[m] = True
        dist[m & ~known] = d
    if unplaced:
        print(f"  TX {year} {office}: {unplaced} votes in county pieces with no voting district inside the district map (spread over the county)")
    return sos["district"].nunique()


# ---- MGGG state shapefiles ------------------------------------------------------------------------------------

MGGG_DIR = ROOT / "data-entry" / "precincts" / "raw" / "mggg"
# state -> [(zip, years, district columns by office)]
MGGG = {
    "DE": [("DE_precincts.zip", (2012, 2014), {"SLDU": "SEND", "SLDL": "HDIST"})],
    "MN": [("MN12.zip", (2012,), {"USH": "CONGDIST", "SLDU": "MNSENDIST", "SLDL": "MNLEGDIST"}), ("MN14.zip", (2014,), {"USH": "CONGDIST", "SLDU": "MNSENDIST", "SLDL": "MNLEGDIST"})],
    "WI": [("WI_2011_wards.zip", (2012, 2014), {"USH": "CON", "SLDU": "SEN", "SLDL": "ASM"})],
}
MGGG_A = {"PRES": "PRES", "SEN": "USS", "USH": "USH", "GOV": "GOV", "SSEN": "SLDU", "SH": "SLDL"}
MGGG_B = {"PRE": "PRES", "USS": "USS", "USH": "USH", "GOV": "GOV", "WSS": "SLDU", "WSA": "SLDL"}
# Wisconsin's 2014 "USS" columns are the state Senate (there was no U.S. Senate race); its 2012 "GOV" columns are the June recall.
MGGG_RENAME = {("WI", 2014, "USS"): "SLDU"}
MGGG_SKIP = {("WI", 2012, "GOV")}


def mggg_columns(cols: list[str], year: int) -> dict[str, dict]:
    """office -> {"cands": [(column, party letter)], "tot": total column or None}."""
    yy = f"{year % 100:02d}"
    out: dict[str, dict] = defaultdict(lambda: {"cands": [], "tot": None})
    for c in cols:
        a = re.fullmatch(rf"(PRES|SEN|USH|GOV|SSEN|SH){yy}([A-Z]{{1,2}})", c)
        b = re.fullmatch(rf"(PRE|USS|USH|GOV|WSS|WSA)(DEM|REP|CON|IND|SCT|TOT|AME)(\d?){yy}", c)
        if a:
            out[MGGG_A[a.group(1)]]["cands"].append((c, {"D": "D", "R": "R", "B": "I", "I": "I"}.get(a.group(2)[0], "M")))
        elif b and b.group(2) == "TOT":
            out[MGGG_B[b.group(1)]]["tot"] = c
        elif b:
            out[MGGG_B[b.group(1)]]["cands"].append((c, {"DEM": "D", "REP": "R", "IND": "I", "SCT": "W"}.get(b.group(2), "M")))
    return out


def site_legislature(st: str, year: int, office: str) -> dict[str, tuple[int, int]]:
    """District (leading zeros stripped) -> the site's (Dem, Rep) votes for that chamber and year."""
    p = ROOT / "data-entry" / "state-leg-results" / f"{st}-{year}.json"
    ds = (json.loads(p.read_text()).get("senate" if office == "SLDU" else "house") or {}).get("districts") or {} if p.exists() else {}
    return {k.lstrip("0") or "0": (B._num(v.get("demVotes")), B._num(v.get("repVotes"))) for k, v in ds.items()}


def fit_legislature(st: str, year: int, office: str, comp: np.ndarray, dist: np.ndarray) -> str:
    """Bring a source's legislature columns into line with the site's district results, in place:
    votes in a district that held no regular election that year (a special, a sliver) are dropped; a district
    whose two party columns are transposed is swapped; a party more than 1% of the district vote away from
    the certified figure is scaled to it. Returns a note naming what was changed, or ""."""
    site = site_legislature(st, year, office)
    if not site:
        return ""
    dropped, swapped, scaled = [], [], []
    for d in sorted(set(dist) - {""}):
        m = dist == d
        have = comp[m].sum(axis=0)
        if d not in site:
            if have.sum() > 0:
                dropped.append(d)
                comp[m] = 0
            continue
        sd, sr = site[d]
        if abs(have[0] - sr) + abs(have[1] - sd) < 0.2 * (abs(have[0] - sd) + abs(have[1] - sr)):
            comp[m, 0], comp[m, 1] = comp[m, 1].copy(), comp[m, 0].copy()
            have = comp[m].sum(axis=0)
            swapped.append(d)
        for k, want in ((0, sd), (1, sr)):
            if have[k] > 0 and abs(have[k] - want) > 0.01 * max(sd + sr, 1):
                comp[m, k] = V.largest_remainder(comp[m, k] * want / have[k], want)
                scaled.append(d)
    parts = [f"{label} {', '.join(sorted(set(x), key=lambda v: (len(v), v)))}" for label, x in (("no regular election there that year, votes dropped: district", dropped), ("party columns transposed in the source, swapped: district", swapped), ("scaled to the certified count: district", scaled)) if x]
    return ("Source differed from the certified district results; " + "; ".join(parts) + ".") if parts else ""


def mggg(st: str, truth: dict) -> list[str]:
    lines = []
    for zname, years, dcols in MGGG[st]:
        z = MGGG_DIR / zname
        with zipfile.ZipFile(z) as zf:
            shp = next(n for n in zf.namelist() if n.lower().endswith(".shp"))
        old = clean(gpd.read_file(f"/vsizip/{z}/{shp}", engine="pyogrio"))
        for year in years:
            contests, notes = {}, {}
            for office, spec in mggg_columns([c for c in old.columns if c not in ("geometry", "oid")], year).items():
                office = MGGG_RENAME.get((st, year, office), office)
                if (st, year, office) in MGGG_SKIP or st not in truth.get(year, {}).get(office, {}) or not spec["cands"]:
                    continue
                v = old[[c for c, _ in spec["cands"]]].apply(pd.to_numeric, errors="coerce").fillna(0)
                dist = old[dcols[office]].astype(str).str.strip().str.lstrip("0").to_numpy() if office in dcols else np.full(len(old), "", dtype=object)
                comp = np.zeros((len(old), 3))
                if office in ("SLDU", "SLDL"):
                    for c, letter in spec["cands"]:
                        comp[:, {"D": 0, "R": 1}.get(letter, 2)] += v[c].to_numpy()
                else:
                    for d in sorted(set(dist)):
                        m = dist == d
                        dc, rc = B.slot_columns([(c, letter, int(v.loc[m, c].sum())) for c, letter in spec["cands"]])
                        for c, _ in spec["cands"]:
                            comp[m, 0 if c == dc else 1 if c == rc else 2] += v.loc[m, c].to_numpy()
                if office in ("SLDU", "SLDL") and office in dcols:
                    fixed = fit_legislature(st, year, office, comp, dist)
                    if fixed:
                        notes[(st, office)] = fixed
                if spec["tot"] and office not in ("SLDU", "SLDL"):
                    tot = pd.to_numeric(old[spec["tot"]], errors="coerce").fillna(0).to_numpy()
                    comp[:, 2] = np.maximum(tot - comp[:, 0] - comp[:, 1], 0)
                if office == "PRES" and year == 2012 and comp[:, 2].sum() == 0:
                    other = sum(o for c, (_, _, o) in county_pres_2012().items() if c[:2] == V.B_FIPS[st])
                    two = comp[:, 0] + comp[:, 1]
                    comp[:, 2] = V.largest_remainder(two * other / two.sum(), other)
                    notes[(st, office)] = "The source has Democratic and Republican votes only; the state's certified votes for other candidates are spread over precincts in proportion to the two-party vote."
                contests[office] = {"comp": comp, "basis": "party" if office in ("SLDU", "SLDL") else "slot", "dist": dist if office in dcols else None}
            lines.append(place(st, year, old, contests, f"mggg-{year}", truth, notes=notes, drop_src="dra-2012" if "PRES" in contests else None))
    return lines


PRUNE_TOL = 0.03
PLACED_MIN = 0.40


def prune() -> None:
    """A 2012-2015 contest placed by name (OpenElections, Harvard archive) whose statewide sum is more than
    PRUNE_TOL of the two-party vote from the certified count is an incomplete file, and one with less than
    PLACED_MIN of its votes placed by precinct or town name is a county total spread over precincts. Neither is
    a precinct map: it is taken out of the year file and its cell goes back to "missing" with what was found."""
    cov = json.loads(COVERAGE.read_text())
    for st, entry in sorted(cov["states"].items()):
        for y in YEARS:
            ycell = entry.get("years", {}).get(str(y), {})
            had = SF.current(st, y)
            doc = json.loads(had.read_text()) if had.exists() else None
            gone = []
            for office, cell in ycell.items():
                if cell.get("status") not in ("loaded", "reconciled", "explained") or not str(cell.get("src", "")).startswith(("openelections", "heda", "medsl")):
                    continue
                placed = cell.get("matched", 1.0) + cell.get("local", 0.0)
                # An "explained" cell (a documented reason for a difference) is kept unless it is far off as well.
                close = "diffD" in cell and max(abs(cell["diffD"]), abs(cell["diffR"])) <= (0.10 if cell["status"] == "explained" else PRUNE_TOL)
                if close and placed >= PLACED_MIN:
                    continue
                gone.append(office)
                if not close:
                    found = f"{cell.get('diffD', 0) * 100:+.1f} / {cell.get('diffR', 0) * 100:+.1f} points of the two-party vote (D / R)" if "diffD" in cell else "no certified figure to compare"
                    why = f"its statewide sum is off the certified count by {found}"
                else:
                    why = f"only {placed:.0%} of its votes could be placed on a 2024 precinct or its town by name (the rest would be a county total spread over precincts)"
                ycell[office] = {"status": "missing", "note": f"A precinct file exists ({cell.get('src')}) but {why}; not shown."}
                if doc:
                    for k in ("offices", "est", "basis", "districts"):
                        doc.get(k, {}).pop(office, None)
            if gone:
                print(st, y, "dropped", gone)
                if doc and doc["offices"]:
                    SF.built(st, y).write_text(json.dumps(doc, separators=(",", ":")) + "\n")
                elif doc:
                    # The file would be left with no office. The standard build takes files in, it does not take a
                    # state-year out (2026-12-23): that needs its tables removed in a build change of its own.
                    raise SystemExit(f"{st} {y}: every office would be dropped; a state-year cannot be removed through the builders' folder")
    COVERAGE.write_text(json.dumps(cov, separators=(",", ":"), sort_keys=True) + "\n")


def seed(truth: dict) -> None:
    """A "missing" or "na" cell for every state x 2012-2015 x office not yet loaded, and the years in the grid."""
    cov = json.loads(COVERAGE.read_text())
    for st, entry in cov["states"].items():
        for y in YEARS:
            ycell = entry.setdefault("years", {}).setdefault(str(y), {})
            for office in B.OFFICES:
                if office not in ycell or ycell[office]["status"] in ("na", "missing"):
                    ycell[office] = {"status": "missing" if truth.get(y, {}).get(office, {}).get(st) else "na"}
    cov["years"] = B.YEARS
    COVERAGE.write_text(json.dumps(cov, separators=(",", ":"), sort_keys=True) + "\n")


def main() -> None:
    what, args = sys.argv[1], [a.upper() for a in sys.argv[2:]]
    truth = B.load_truth()
    if what == "seed":
        seed(truth)
    elif what == "prune":
        prune()
    elif what == "tlc":
        for y in args or ["2012", "2014"]:
            print(tlc(int(y), truth), flush=True)
    elif what == "mggg":
        for st in args or list(MGGG):
            for line in mggg(st, truth):
                print(line, flush=True)
    elif what == "dra":
        cert = county_pres_2012()
        for st in args or [s for s in B.STATES if s not in BETTER_2012_PRES]:
            try:
                print(dra(st, truth, cert), flush=True)
            except Exception as e:  # one state's quirk should not stop the run
                import traceback
                print(f"{st}: FAILED {type(e).__name__}: {str(e)[:200]} @ {traceback.extract_tb(e.__traceback__)[-1].lineno}", flush=True)
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main()
