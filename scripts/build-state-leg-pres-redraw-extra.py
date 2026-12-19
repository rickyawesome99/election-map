#!/usr/bin/env python3
"""Presidential results a legislative redraw needs that data-entry/state-leg-pres-by-era/ lacks.

A redraw's margin pair is the last presidential election before the new map was first used, counted
on the old map's lines and on the new map's (scripts/build-state-leg-redraw-margins.mjs). The by-era
file has every pair but one: Michigan's Senate map first used in 2026 needs 2024, and Michigan's
Dave's Redistricting package had no 2024 vote when that file was built.

This overlays only the missing cells, with the same method and functions as
scripts/build-state-leg-pres-by-era.py, from the newest package. It writes a separate file so that
nothing the models read moves: the by-era file's 2016 and 2020 figures feed legislative TPL, the
atlas and the chamber margins, and rebuilding it from a newer package would shift them.

Checks printed: the statewide sum against the certified result, and the overlay's 2024 margins on
today's lines against the precinct-exact file (data-entry/state-leg-pres2024/).

  python3 scripts/build-state-leg-pres-redraw-extra.py
Writes data-entry/state-leg-pres-redraw-extra/{ST}.json: chamber -> era -> district -> {year: {...}}.
"""
import csv
import importlib.util
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
spec = importlib.util.spec_from_file_location("era", os.path.join(ROOT, "scripts", "build-state-leg-pres-by-era.py"))
era_mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(era_mod)

OUT_DIR = os.path.join(ROOT, "data-entry", "state-leg-pres-redraw-extra")
EXACT_DIR = os.path.join(ROOT, "data-entry", "state-leg-pres2024")

# state -> chamber -> eras -> presidential year
NEEDED = {"MI": {"senate": {"eras": ["2022", "current"], "year": "2024"}}}


def main():
    index = era_mod.load_hist_index()
    for abbr, chambers in NEEDED.items():
        stfp = era_mod.fg.ABBR_TO_FIPS[abbr]
        path = era_mod.dra.download_geojson(abbr, era_mod.DEFAULT_CACHE)
        years_wanted = {spec_["year"] for spec_ in chambers.values()}
        vtds, years = era_mod.load_dra(path, {y: era_mod.ELECTIONS[y] for y in years_wanted})
        missing = years_wanted - set(years)
        if missing:
            raise SystemExit(f"{abbr}: package {os.path.basename(path)} has no {sorted(missing)} presidential vote")
        cert = {}
        for r in csv.DictReader(open(era_mod.CERTIFIED)):
            if r["state_abbr"] == abbr and r["year"] in years_wanted:
                cert[r["year"]] = tuple(int(r[k].replace(",", "")) for k in ("dem_votes", "rep_votes", "total_votes"))
        exact = json.load(open(os.path.join(EXACT_DIR, f"{abbr}.json")))
        result = {"meta": {"dra": os.path.basename(path), "source": "scripts/build-state-leg-pres-redraw-extra.py"}}
        for chamber, spec_ in chambers.items():
            y = spec_["year"]
            known = era_mod.eras_for(abbr, chamber, index)
            for era in spec_["eras"]:
                if era != "current" and era not in known:
                    raise SystemExit(f"{abbr} {chamber}: no era {era}")
                districts = era_mod.load_era_districts(abbr, chamber, era, stfp, era_mod.DEFAULT_CACHE)
                out = era_mod.overlay(abbr, chamber, era, vtds, districts, [y])
                rows = {code: {y: e[y]} for code, e in out.items() if y in e}
                s = [sum(v[y][k] for v in rows.values()) for k in ("demVotes", "repVotes", "totalVotes")]
                line = f"{abbr} {chamber} {era}: {len(rows)}/{len(districts)} districts, {y} margin {100 * (s[1] - s[0]) / s[2]:.2f}"
                if y in cert:
                    c = cert[y]
                    line += f" vs certified {100 * (c[1] - c[0]) / c[2]:.2f} (total {s[2] - c[2]:+,} votes)"
                print(line)
                if era == "current" and y == "2024":
                    ex = exact.get(chamber) or {}
                    diffs = []
                    for code, v in rows.items():
                        e = ex.get(code)
                        if e and not e.get("estimated"):
                            em = e.get("margin")
                            if em is None and e.get("totalVotes"):
                                em = 100 * (e["repVotes"] - e["demVotes"]) / e["totalVotes"]
                            if em is not None:
                                diffs.append(abs(v[y]["margin"] - em))
                    if diffs:
                        print(f"  vs precinct-exact 2024 on today's lines: n={len(diffs)} mean {sum(diffs) / len(diffs):.2f} max {max(diffs):.2f}")
                result.setdefault(chamber, {})[era] = rows
        os.makedirs(OUT_DIR, exist_ok=True)
        json.dump(result, open(os.path.join(OUT_DIR, f"{abbr}.json"), "w"), indent=1, sort_keys=True)
        print(f"wrote data-entry/state-leg-pres-redraw-extra/{abbr}.json")


if __name__ == "__main__":
    main()
