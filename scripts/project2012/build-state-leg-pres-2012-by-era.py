#!/usr/bin/env python3
"""Project 2012, Phase 8: the 2012 presidential vote for every state legislative district on the lines its
2012-2015 elections were run on.

Why: legislative WAR's modelled baseline for a race is the presidential vote on the race's own lines, moved
by the environment (lib/stateLegWar.ts). data/stateLegPresByEra.ts holds 2016, 2020 and 2024 on every map
era; a 2012 race read against the 2016 vote would charge its candidates with everything that moved between
Obama-Romney and Trump-Clinton. This file adds 2012 for the eras that hosted a 2012-2015 election, and only
those. It is a separate file on purpose: the 2016-2024 figures feed legislative TPL, the atlas and the
chamber margins, and rebuilding them from a newer Dave's Redistricting package would move numbers this
project is not allowed to move.

Method: exactly scripts/build-state-leg-pres-by-era.py (its functions are imported): Dave's Redistricting
App's 2020-VTD package, whose E_12_PRES dataset is the 2012 vote already carried to 2020 VTDs, area-
apportioned onto the era's district polygons. 2016 is overlaid in the same pass and compared with the
figure on file, which shows how far the package has drifted since that file was built.

Also written per state: `<ST>.counties.json`, each district's 2012 presidential vote by county (the first
five characters of a VTD id are its county), the weights a county-level figure needs to be read onto a
district.

Usage:
  python3 scripts/project2012/build-state-leg-pres-2012-by-era.py OH [TX ...]   # or ALL
  python3 scripts/project2012/build-state-leg-pres-2012-by-era.py --emit         # data/stateLegPres2012ByEra.ts
"""
import csv, glob, importlib.util, json, os, sys, time
from collections import defaultdict

import geopandas as gpd

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
spec = importlib.util.spec_from_file_location("era", os.path.join(ROOT, "scripts", "build-state-leg-pres-by-era.py"))
era_mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(era_mod)

OUT_DIR = os.path.join(ROOT, "data-entry", "state-leg-pres-2012-by-era")
BY_ERA_DIR = os.path.join(ROOT, "data-entry", "state-leg-pres-by-era")
TS_OUT = os.path.join(ROOT, "data", "stateLegPres2012ByEra.ts")
ELECTIONS = {"2012": "E_12_PRES", "2016": "E_16_PRES"}
YEARS = {2012, 2013, 2014, 2015}


def county_votes(vtds, districts):
    """District code -> county FIPS -> [dem, rep, total] of the 2012 presidential vote, by the same area rule."""
    v = vtds.to_crs(epsg=5070)
    d = districts.to_crs(epsg=5070)
    v["p_area"] = v.geometry.area
    ov = gpd.overlay(v, d, how="intersection", keep_geom_type=False)
    ov["frac"] = ov.geometry.area / ov["p_area"]
    ov = ov[ov["frac"] > 0.002].copy()
    ov["frac"] = ov["frac"] / ov.groupby("vtd")["frac"].transform("sum")
    out = defaultdict(lambda: defaultdict(lambda: [0.0, 0.0, 0.0]))
    for code, vtd, frac, dem, rep, oth in zip(ov["CODE"], ov["vtd"], ov["frac"], ov["dem2012"], ov["rep2012"], ov["oth2012"]):
        e = out[code][vtd[:5]]
        e[0] += dem * frac; e[1] += rep * frac; e[2] += (dem + rep + oth) * frac
    return {code: {c: [round(x) for x in e] for c, e in sorted(cs.items()) if e[2] >= 0.5} for code, cs in out.items()}


def download(abbr, cache_dir):
    """The shared downloader takes the newest package; a few newest packages hold no GeoJSON (Arkansas v08), so step back."""
    import io, urllib.request, urllib.error, zipfile
    found = glob.glob(os.path.join(cache_dir, abbr, "*.geojson"))
    if found:
        return found[0]
    for n in range(12, 3, -1):
        name = f"Geojson_{abbr}.v{n:02d}.zip"
        try:
            data = urllib.request.urlopen(era_mod.dra.GITHUB_RAW.format(st=abbr, name=name)).read()
        except urllib.error.HTTPError as e:
            if e.code == 404:
                continue
            raise
        z = zipfile.ZipFile(io.BytesIO(data))
        if any(x.endswith(".geojson") for x in z.namelist()):
            z.extractall(os.path.join(cache_dir, abbr))
            print(f"{abbr}: downloaded {name}")
            return glob.glob(os.path.join(cache_dir, abbr, "*.geojson"))[0]
        time.sleep(3)
    sys.exit(f"{abbr}: no usable Geojson package")


def build(abbr, cache_dir):
    index = era_mod.load_hist_index()
    stfp = era_mod.fg.ABBR_TO_FIPS[abbr]
    chambers = ["senate"] if abbr == "NE" else ["house", "senate"]
    wanted = {ch: sorted(e for e, ys in era_mod.eras_for(abbr, ch, index).items() if YEARS & set(ys)) for ch in chambers}
    if not any(wanted.values()):
        print(f"{abbr}: no 2012-2015 era"); return
    path = download(abbr, cache_dir)
    vtds, years = era_mod.load_dra(path, ELECTIONS)
    if "2012" not in years:
        print(f"{abbr}: the package has no 2012 presidential vote; nothing written"); return
    cert = {}
    for r in csv.DictReader(open(era_mod.CERTIFIED)):
        if r["state_abbr"] == abbr and r["year"] == "2012":
            cert = (int(r["dem_votes"].replace(",", "")), int(r["rep_votes"].replace(",", "")), int(r["total_votes"].replace(",", "")))
    on_file = json.load(open(os.path.join(BY_ERA_DIR, f"{abbr}.json"))) if os.path.exists(os.path.join(BY_ERA_DIR, f"{abbr}.json")) else {}
    result, counties = {"meta": {"dra": os.path.basename(path), "built": time.strftime("%Y-%m-%d")}}, {}
    for ch in chambers:
        for era in wanted[ch]:
            districts = era_mod.load_era_districts(abbr, ch, era, stfp, cache_dir)
            if districts is None or districts.empty:
                print(f"  {abbr} {ch} {era}: no boundary file"); continue
            out = era_mod.overlay(abbr, ch, era, vtds, districts, years)
            rows = {code: {**e["2012"], "splitPct": e["splitPct"]} for code, e in out.items() if "2012" in e}
            s = [sum(v[k] for v in rows.values()) for k in ("demVotes", "repVotes", "totalVotes")]
            line = f"  {abbr} {ch} era {era}: {len(rows)}/{len(districts)} districts; 2012 dem={s[0]:,} rep={s[1]:,} total={s[2]:,}"
            if cert:
                line += f" | certified diff dem={s[0]-cert[0]:+,} rep={s[1]-cert[1]:+,} total={s[2]-cert[2]:+,} | margin {100*(s[1]-s[0])/s[2]:.2f} vs {100*(cert[1]-cert[0])/cert[2]:.2f}"
            old = (on_file.get(ch) or {}).get(era) or {}
            diffs = [abs(out[c]["2016"]["margin"] - old[c]["2016"]["margin"]) for c in out if "2016" in out[c] and c in old and "2016" in old[c]]
            if diffs:
                line += f" | 2016 vs file: n={len(diffs)} mean {sum(diffs)/len(diffs):.2f} max {max(diffs):.1f}"
            print(line)
            result.setdefault(ch, {})[era] = rows
            counties.setdefault(ch, {})[era] = county_votes(vtds, districts)
    os.makedirs(OUT_DIR, exist_ok=True)
    json.dump(result, open(os.path.join(OUT_DIR, f"{abbr}.json"), "w"), indent=1, sort_keys=True)
    json.dump(counties, open(os.path.join(OUT_DIR, f"{abbr}.counties.json"), "w"), sort_keys=True)


def emit():
    # Retired 2026-12-23 (data standard, phase 5): data/stateLegPres2012ByEra.ts is gone; lib/stateLegPres2012ByEra.ts
    # builds the same table from data/standard/district/ by the rule below. Kept for its rule.
    sys.exit("Retired: the 2012 table is built from data/standard/ (docs/data-standard.md, Phase 5). Run `npm run standard:build` after rebuilding the state files.")
    # The package's 2012 "Total" is the two-party vote (its later years carry the other votes too), so a margin
    # on it runs a little wide of the site's margins, which are shares of every vote cast. Each state's margins
    # are scaled by its certified two-party share of the total vote, the same for every district of the state.
    share = {}
    for r in csv.DictReader(open(era_mod.CERTIFIED)):
        if r["year"] == "2012":
            n = lambda k: int(r[k].replace(",", ""))
            share[r["state_abbr"]] = (n("dem_votes") + n("rep_votes")) / n("total_votes")
    out = {}
    for path in sorted(glob.glob(os.path.join(OUT_DIR, "??.json"))):
        d = json.load(open(path))
        st = os.path.basename(path)[:2]
        def margin(e):
            two_party = e["othVotes"] <= 0.002 * e["totalVotes"]
            return round(100 * (e["repVotes"] - e["demVotes"]) / e["totalVotes"] * (share[st] if two_party else 1), 1)
        out[st] = {ch: {era: {code: [margin(e), e["totalVotes"]] for code, e in rows.items()} for era, rows in eras.items()} for ch, eras in d.items() if ch != "meta"}
    lines = ["// GENERATED by scripts/project2012/build-state-leg-pres-2012-by-era.py --emit from data-entry/state-leg-pres-2012-by-era/. Do not edit.",
             "// The 2012 presidential vote on the district lines each chamber's 2012-2015 elections were run on:",
             "// state -> chamber -> map era (the keys of data/stateLegPresByEra.ts) -> district code -> [margin (R - D, points of the total vote), two-party votes].",
             "export const stateLegPres2012ByEra: Record<string, Record<string, Record<string, Record<string, [number, number]>>>> = " + json.dumps(out, separators=(",", ":"), sort_keys=True) + ";"]
    open(TS_OUT, "w").write("\n".join(lines) + "\n")
    print(len(out), "states ->", TS_OUT)


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if "--emit" in sys.argv:
        emit(); sys.exit()
    if not args:
        sys.exit(__doc__)
    states = sorted(era_mod.fg.ABBR_TO_FIPS) if args == ["ALL"] else [a.upper() for a in args]
    for i, st in enumerate(states):
        if st == "DC" or (args == ["ALL"] and os.path.exists(os.path.join(OUT_DIR, f"{st}.json"))):
            continue
        fresh = not glob.glob(os.path.join(era_mod.DEFAULT_CACHE, st, "*.geojson"))
        try:
            build(st, era_mod.DEFAULT_CACHE)
        except SystemExit as e:
            print(f"{st}: {e}")
        except Exception as e:  # noqa: BLE001  one state's failure must not stop the batch
            print(f"{st}: FAILED {type(e).__name__}: {e}")
        sys.stdout.flush()
        if fresh:
            time.sleep(4)  # one package at a time, unhurried
