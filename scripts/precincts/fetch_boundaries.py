#!/usr/bin/env python3
"""Precinct boundary files for 2012, 2014 and 2022 (the years VEST and the Redistricting Data Hub's 2024 files do not cover).

Found by the 2026-12-31 survey. Saved under data-entry/precincts/raw/boundaries/{year}/{ST}/ (gitignored like the rest
of raw/), one folder per source, with a SOURCE.txt naming the URL, publisher and the lines the file holds. Nothing reads
these files yet: they are inputs for the converted layer once each one's fields and vintage have been checked.

Kinds:
  file    one direct download (zip or similar)
  arcgis  an ArcGIS FeatureServer/MapServer layer, paged to GeoJSON (WGS84)
  github  every file under a folder of a GitHub repository (raw.githubusercontent.com)
  wayback Virginia's October 2022 locality files, kept only by the Internet Archive (slow, one request every few seconds)

  python3 scripts/precincts/fetch_boundaries.py               # fetch what is missing
  python3 scripts/precincts/fetch_boundaries.py --only 2022 NJ  # one year and/or state
  python3 scripts/precincts/fetch_boundaries.py --list
"""
from __future__ import annotations

import json
import re
import subprocess
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data-entry/precincts/raw/boundaries"
UA = "Mozilla/5.0 (precinct-boundary-fetch)"

NK = "nvkelso/election-geodata"
AS = "aaron-strauss/precinct-shapefiles"

# (year, state, name, kind, url-or-path, publisher, lines)
SOURCES = [
    # ---------------- 2022 ----------------
    (2022, "NJ", "ogis_election_districts", "arcgis",
     "https://services2.arcgis.com/XVOqAjTOJ5P6ngMu/ArcGIS/rest/services/Election_Districts_for_New_Jersey/FeatureServer/0",
     "NJ Office of GIS / Division of Elections", "statewide election districts, last edited 2021-11 (nearest to 2022)"),
    (2022, "NC", "sbe_20220831", "file", "https://s3.amazonaws.com/dl.ncsbe.gov/PrecinctMaps/SBE_PRECINCTS_20220831.zip",
     "NC State Board of Elections", "precincts as of 2022-08-31"),
    (2022, "MI", "voting_precincts_2022", "arcgis",
     "https://gisagocss.state.mi.us/arcgis/rest/services/OpenData/boundaries/MapServer/7",
     "Michigan DTMB / Bureau of Elections", "2022 election cycle"),
    (2022, "AK", "precincts_2022_interim", "file",
     "https://www.elections.alaska.gov/doc/info/AK_Election_Precincts_2022Interim.zip",
     "Alaska Division of Elections", "2022 interim plan (Nov 2022)"),
    (2022, "LA", "precincts_20221225", "file",
     "https://redist.legis.la.gov/2022_GeoUpdates/2022_Louisiana_Precincts_(12-25-2022).zip",
     "Louisiana Legislature", "precincts with changes to 2022-12-25"),
    (2022, "GA", "precincts2022", "file",
     "https://www.legis.ga.gov/api/document/docs/default-source/reapportionment-document-library/ga-precincts2022-shape.zip?sfvrsn=7844a3b6_2",
     "Georgia Reapportionment Office", "statewide voting precincts 2022"),
    (2022, "WA", "precincts_2022general", "file",
     "https://www.sos.wa.gov/sites/default/files/2023-05/statewide_precincts_2022general.zip",
     "Washington Secretary of State", "2022 general"),
    (2022, "WA", "precincts_2022general_ok_consol", "file",
     "https://www.sos.wa.gov/sites/default/files/2023-05/statewide_precincts_2022general_ok_consol.zip",
     "Washington Secretary of State", "2022 general, consolidated as results were reported"),
    (2022, "WV", "precinct_2022_103122", "file",
     "https://data.wvgis.wvu.edu/pub/Clearinghouse/Boundaries/WV_Voting_Districts_Precincts/Archive/WV_Precinct_2022_103122_UTM83.zip",
     "WV GIS Technical Center", "precincts as of 2022-10-31"),
    (2022, "MD", "precincts_2022", "arcgis",
     "https://mdgeodata.md.gov/archive/rest/services/Boundaries/MD_ArchivedElectionBoundaries/MapServer/4",
     "Maryland Department of Planning (archive)", "2022 precincts"),
    (2022, "IA", "lsa_2022_precincts", "arcgis",
     "https://services2.arcgis.com/KhKjlwEBlPJd6v51/arcgis/rest/services/IaPrecincts/FeatureServer/0",
     "Iowa Legislative Services Agency", "2022 precincts (edited 2022-08-30)"),
    (2022, "TN", "comptroller_aug2022", "arcgis",
     "https://services2.arcgis.com/63Ka7QbNqm4NLbeo/arcgis/rest/services/Tennessee_Historical_Voting_Precincts/FeatureServer/17",
     "Tennessee Comptroller", "precincts of the 2022-08-04 election (no November layer)"),
    (2022, "OK", "csa_2020_precincts", "arcgis",
     "https://services.arcgis.com/3xOwF6p0r7IHIjfn/arcgis/rest/services/State_Wide_2020_Precincts/FeatureServer/0",
     "OU Center for Spatial Analysis / State Election Board", "post-2020 precincts, updated 2022-06-07 (probably 2022)"),
    (2022, "TX", "tlc_vtds_22g", "file",
     "https://data.capitol.texas.gov/dataset/4d8298d0-d176-4c19-b174-42837027b73e/resource/037e1de6-a862-49de-ae31-ae609e214972/download/vtds_22g.zip",
     "Texas Legislative Council", "2022 general VTDs"),
    (2022, "MN", "lcc_vtd2022general", "file", "https://gis.lcc.mn.gov/data/shape/vtd2022general.zip",
     "Minnesota Legislative Coordinating Commission GIS", "2022 general voting districts"),
    (2022, "MA", "wardsprecincts2022", "file",
     "https://s3.us-east-1.amazonaws.com/download.massgis.digital.mass.gov/shapefiles/state/wardsprecincts2022_poly.zip",
     "MassGIS / Secretary of the Commonwealth", "2022 wards and precincts"),
    (2022, "RI", "voting_precincts_2022", "arcgis",
     "https://services2.arcgis.com/S8zZg9pg23JUEexQ/arcgis/rest/services/BND_Voting_Precincts_2022/FeatureServer/0",
     "RIGIS", "2022 voting precincts"),
    (2022, "DE", "election_districts_2022", "arcgis",
     "https://services1.arcgis.com/bFDgLqS5IyUBQLAd/arcgis/rest/services/BND_Election_Districts_2022/FeatureServer/0",
     "Delaware FirstMap", "2022 election districts"),
    (2022, "NH", "voting_wards_2022", "arcgis",
     "https://nhgeodata.unh.edu/hosting/rest/services/Hosted/APB_ElectoralDistricts/FeatureServer/11",
     "NH GRANIT", "2022 voting wards"),
    (2022, "KS", "klrd_voting_districts", "arcgis",
     "https://services1.arcgis.com/q2CglofYX6ACNEeu/arcgis/rest/services/Voting_Districts/FeatureServer/0",
     "Kansas Legislative Research Department", "2022 post-redistricting voting districts"),
    (2022, "NY", "rosenblatt_2022ge_ed", "file",
     "https://irp.cdn-website.com/fa110e79/files/uploaded/NY_2022GE_ED_Updated040324.zip",
     "Benjamin Rosenblatt (compiled from county boards)", "2022 general election districts (updated 2024-04-03)"),
    (2022, "IN", "gio_2023_nearest", "arcgis",
     "https://gisdata.in.gov/server/rest/services/Hosted/Voting_District_Boundaries_2023/FeatureServer/1",
     "Indiana GIO / General Assembly", "2023 precincts (no 2022 file exists; nearest)"),
    (2022, "KY", "lojic_jefferson_2022", "arcgis",
     "https://gis.lojic.org/maps/rest/services/LojicSolutions/OpenDataHistoricPrecincts/MapServer/11",
     "LOJIC (Jefferson County)", "Jefferson County precincts 2022 only"),
    (2022, "AR", "gis_office_current", "arcgis",
     "https://gis.arkansas.gov/arcgis/rest/services/FEATURESERVICES/Boundaries/FeatureServer/11",
     "Arkansas GIS Office", "current precincts with edit_date (rows unedited since 2022 usable)"),
    (2022, "VA", "doe_gis100322", "wayback",
     "https://www.elections.virginia.gov/media/redistricting/gis/gis100322/",
     "Virginia Department of Elections (Internet Archive copies)", "locality files posted 2022-10-03"),

    # ---------------- 2012 ----------------
    (2012, "NC", "sbe_20120901", "file", "https://s3.amazonaws.com/dl.ncsbe.gov/ShapeFiles/Precinct/SBE_PRECINCTS_20120901.zip",
     "NC State Board of Elections", "precincts as of 2012-08-31"),
    (2012, "LA", "house_2012", "file",
     "https://house.louisiana.gov/H_Redistricting2011/Shapefiles/2012%20Louisiana%20Precinct%20Shapefile.zip",
     "Louisiana House", "end-of-2012 precincts"),
    (2012, "GA", "vtd2012", "github", f"{NK}:data/13-georgia/statewide/2012",
     "Georgia Reapportionment Office (GitHub copy)", "VTD2012"),
    (2012, "MS", "maris_2012", "file", "https://maris.mississippi.edu/MARISdata/Political/MS_VotingPrecincts_2012.zip",
     "MARIS", "precincts 2012-03-30"),
    (2012, "IA", "sos_2012", "github", f"{AS}:ia/2012_ia_precincts.zip",
     "Iowa Secretary of State (GitHub copy)", "precincts effective 2012-01-15"),
    (2012, "UT", "agrc_2012", "github", f"{AS}:ut/2012_ut_precincts.zip", "Utah AGRC (GitHub copy)", "2012 ballot areas"),
    (2012, "AR", "sos_2012", "github", f"{AS}:ar/2012_ar_precincts.zip", "Arkansas SOS / GeoStor (GitHub copy)", "2012 precincts"),
    (2012, "AK", "amended_2012", "github", f"{NK}:data/02-alaska/statewide/2012",
     "Alaska Division of Elections (GitHub copy, origin unrecorded)", "2012 amended plan precincts"),
    (2012, "VT", "votetab2012", "github", f"{NK}:data/50-vermont/statewide/2012/Voting_Tabulation_Areas_2012.zip",
     "VCGI (GitHub copy)", "voting tabulation areas 2012-2020"),
    (2012, "ME", "mggg_towns", "github", "mggg-states/ME-shapefiles:Maine.zip", "MGGG (Maine GeoLibrary towns/wards)", "towns and wards"),
    (2012, "WA", "sos_2012", "file", "https://www.sos.wa.gov/sites/default/files/2022-05/2012.zip",
     "Washington Secretary of State", "2012"),
    (2012, "NM", "rgis_2012_2020", "file",
     "https://gstore.edacnm.org/apps/rgis/datasets/d26c4391-d6cb-4019-b5b3-3eaa8906ca4e/precincts_2012.original.zip",
     "NM RGIS / Secretary of State", "precincts 2012-2020"),
    (2012, "MA", "wardsprecincts_2012", "file",
     "https://s3.us-east-1.amazonaws.com/download.massgis.digital.mass.gov/shapefiles/state/wardsprecincts_poly.zip",
     "MassGIS", "2012-2021 wards and precincts (Boston areas revised 2016)"),
    (2012, "NH", "granit_politdists", "file",
     "https://ftp.granit.unh.edu/GRANIT_Data/Vector_Data/Administrative_and_Political_Boundaries/d-nhpolitdists/NHPolitDists.zip",
     "NH GRANIT", "towns and wards 2012-09 to 2017-10"),
    (2012, "OK", "csa_2010_precincts", "arcgis",
     "https://services.arcgis.com/3xOwF6p0r7IHIjfn/arcgis/rest/services/Voter_Precints/FeatureServer/0",
     "OU Center for Spatial Analysis", "decade precincts from 2010 (2019 version)"),
    (2012, "HI", "precincts_2012", "github", f"{NK}:data/15-hawaii/statewide/2012", "Hawaii Office of Elections (GitHub copy)", "2012"),
    (2012, "DC", "voting_precinct_2012", "arcgis",
     "https://maps2.dcgis.dc.gov/dcgis/rest/services/DCGIS_DATA/Administrative_Other_Boundaries_WebMercator/MapServer/45",
     "DC GIS / Board of Elections", "2012 voting precincts"),
    (2012, "MD", "planning_2010", "file", "https://planning.maryland.gov/Redistricting/Documents/2010zip/precinct2010.zip",
     "Maryland Department of Planning", "2010 precincts (stable through 2016)"),
    (2012, "PA", "lrc_2011", "github", f"{NK}:data/42-pennsylvania/statewide/2011",
     "PA Legislative Reapportionment Commission (GitHub copy)", "2011 voting districts"),
    (2012, "OR", "rancik_2012", "github", f"{NK}:data/41-oregon/statewide/2012",
     "Kevin Rancik compilation (GitHub copy; not official)", "2012"),
    (2012, "NY", "county_eds_2012", "github", f"{NK}:data/36-new-york/*/2012",
     "NY county boards via State Board FOIL (GitHub copy)", "2012 election districts, 30 counties, no NYC"),

    # ---------------- 2014 ----------------
    (2014, "NC", "sbe_20141016", "file", "https://s3.amazonaws.com/dl.ncsbe.gov/ShapeFiles/Precinct/SBE_PRECINCTS_20141016.zip",
     "NC State Board of Elections", "precincts as of 2014-10-16"),
    (2014, "LA", "house_2014", "file",
     "https://house.louisiana.gov/H_Redistricting2011/Shapefiles/2014_LouisianaPrecinctShapefile.ZIP",
     "Louisiana House", "end-of-2014 precincts"),
    (2014, "GA", "vtd2014", "file",
     "https://www.legis.ga.gov/api/document/docs/default-source/reapportionment-document-library/vtd2014-shape.zip",
     "Georgia Reapportionment Office", "VTD2014"),
    (2014, "IA", "sos_20140417", "github", f"{AS}:ia/pcts_04172014_0908am.zip",
     "Iowa Secretary of State (GitHub copy)", "precincts 2014-04-17"),
    (2014, "AK", "mggg_precincts", "github", "mggg-states/AK-shapefiles:AK_precincts.zip",
     "MGGG (Alaska Division of Elections)", "2013-plan precincts (2014-2020)"),
    (2014, "WA", "sos_2014", "file", "https://www.sos.wa.gov/sites/default/files/2022-05/Statewide_Prec_2014.zip",
     "Washington Secretary of State", "2014"),
    (2014, "MI", "voting_precincts_2014", "arcgis",
     "https://gisagocss.state.mi.us/arcgis/rest/services/OpenData/boundaries/MapServer/0",
     "Michigan DTMB / Bureau of Elections", "2014 voting precincts"),
    (2014, "SC", "rfa_2013", "github", f"{NK}:data/45-south-carolina/statewide/2013",
     "SC Office of Research & Statistics (GitHub copy)", "2013 precincts (nearest to 2014)"),
    (2014, "VA", "vpap_2013", "github", f"{NK}:data/51-virginia/statewide/2013",
     "VPAP compilation (GitHub copy)", "precincts as of Nov 2013 (nearest to 2014)"),
    (2014, "KY", "sbe_2016_nearest", "github", f"{NK}:data/21-kentucky/statewide/2016",
     "Kentucky State Board of Elections (GitHub copy)", "April 2016 precincts (after the 2013 redraw; nearest to 2014)"),
    (2014, "HI", "precincts_2014", "github", f"{NK}:data/15-hawaii/statewide/2014", "Hawaii Office of Elections (GitHub copy)", "2014"),
    (2014, "NY", "county_eds_2014", "github", f"{NK}:data/36-new-york/*/2014",
     "NY county boards via State Board FOIL (GitHub copy)", "2014 election districts, 17 counties incl. NYC"),
]

# Census 2010 VTDs: the 2012 fallback where no year-specific file exists (none for RI or KY; MT partial).
CENSUS_FIPS = {"NJ": 34, "ND": 38, "MO": 29, "SD": 46, "AL": "01", "MT": 30, "ID": 16, "NE": 31, "OH": 39, "TN": 47,
               "AZ": "04", "WV": 54, "NV": 32, "WY": 56, "SC": 45, "VA": 51, "MI": 26, "IN": 18, "CT": "09", "CO": "08",
               "IL": 17, "KS": 20}
for st, f in CENSUS_FIPS.items():
    SOURCES.append((2012, st, "census_vtd10", "file",
                    f"https://www2.census.gov/geo/tiger/TIGER2012/VTD/tl_2012_{int(f):02d}_vtd10.zip",
                    "US Census Bureau TIGER", "2010 voting districts (fallback)"))


def get(url: str, dest: Path, tries: int = 3) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(dest.suffix + ".part")
    for i in range(tries):
        r = subprocess.run(["curl", "-sSL", "--fail", "-A", UA, "--max-time", "900", "-o", str(tmp), url])
        if r.returncode == 0 and tmp.exists() and tmp.stat().st_size > 0:
            tmp.rename(dest)
            return
        time.sleep(5 * (i + 1))
    raise RuntimeError(f"download failed: {url}")


def get_json(url: str) -> dict:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=300) as r:
        return json.loads(r.read().decode("utf-8"))


def arcgis(url: str, dest: Path) -> int:
    meta = get_json(url + "?f=json")
    page = min(int(meta.get("maxRecordCount") or 1000), 2000)
    ids = get_json(url + "/query?" + urllib.parse.urlencode({"where": "1=1", "returnIdsOnly": "true", "f": "json"}))
    oids = sorted(ids.get("objectIds") or [])
    oidf = ids.get("objectIdFieldName") or "OBJECTID"
    feats = []
    for i in range(0, len(oids), page):
        chunk = oids[i:i + page]
        q = {"where": f"{oidf}>={chunk[0]} AND {oidf}<={chunk[-1]}", "outFields": "*", "outSR": "4326",
             "f": "geojson", "returnGeometry": "true"}
        d = get_json(url + "/query?" + urllib.parse.urlencode(q))
        if "features" not in d:
            raise RuntimeError(f"no features from {url}: {str(d)[:300]}")
        feats += d["features"]
        time.sleep(0.5)
    if len(feats) != len(oids):
        raise RuntimeError(f"{url}: {len(feats)} features for {len(oids)} ids")
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_text(json.dumps({"type": "FeatureCollection", "features": feats}))
    (dest.parent / "layer.json").write_text(json.dumps(meta, indent=1))
    return len(feats)


_trees: dict[str, list] = {}


def github(spec: str, folder: Path) -> int:
    repo, path = spec.split(":", 1)
    if repo not in _trees:
        for br in ("master", "main"):
            try:
                t = get_json(f"https://api.github.com/repos/{repo}/git/trees/{br}?recursive=1")
                _trees[repo] = [(e["path"], br) for e in t["tree"] if e["type"] == "blob"]
                break
            except Exception:
                continue
    pat = re.compile("^" + re.escape(path).replace(r"\*", "[^/]+") + "(/|$)")
    n = 0
    for p, br in _trees[repo]:
        if pat.match(p):
            parts, sp = p.split("/"), path.split("/")
            if "*" in path:  # keep the folder the * stood for (a county), then the rest
                rel = parts[sp.index("*")] + "/" + "/".join(parts[len(sp):])
            else:
                rel = Path(p).name if p == path else p[len(path) + 1:]
            dest = folder / rel
            if not dest.exists():
                get(f"https://raw.githubusercontent.com/{repo}/{br}/{urllib.parse.quote(p)}", dest)
            n += 1
    if not n:
        raise RuntimeError(f"nothing under {spec}")
    return n


def wayback_va(base: str, folder: Path) -> int:
    """Every capture of the folder the Internet Archive holds (its CDX index), each at its own timestamp."""
    host = base.split("://", 1)[1]
    cdx = get_json("https://web.archive.org/cdx/search/cdx?" + urllib.parse.urlencode(
        {"url": host + "*", "output": "json", "fl": "original,timestamp,statuscode", "collapse": "urlkey",
         "filter": "statuscode:200"}))
    rows = [r for r in cdx[1:] if r[0].lower().endswith(".zip")]
    if not rows:
        raise RuntimeError("the archive holds no captures of " + base)
    (folder).mkdir(parents=True, exist_ok=True)
    (folder / "captures.json").write_text(json.dumps(rows, indent=0))
    n = 0
    for orig, ts, _ in rows:
        dest = folder / urllib.parse.unquote(orig.rsplit("/", 1)[1])
        if not dest.exists():
            get(f"https://web.archive.org/web/{ts}id_/{orig}", dest, tries=4)
            time.sleep(float(__import__("os").environ.get("WAYBACK_DELAY", "6")))
        n += 1
    return n


def main() -> None:
    args = sys.argv[1:]
    if "--list" in args:
        for s in SOURCES:
            print(s[0], s[1], s[2], s[3], s[6])
        return
    only = [a for a in args if not a.startswith("--")]
    years = {a for a in only if a.isdigit()}
    states = {a.upper() for a in only if not a.isdigit()}
    fails = []
    for year, st, name, kind, url, pub, lines in SOURCES:
        if (years and str(year) not in years) or (states and st not in states):
            continue
        folder = OUT / str(year) / st / name
        done = folder / "SOURCE.txt"
        if done.exists():
            continue
        try:
            if kind == "file":
                fn = urllib.parse.unquote(Path(urllib.parse.urlparse(url).path).name) or "download.zip"
                get(url, folder / fn)
                info = fn
            elif kind == "arcgis":
                info = f"{arcgis(url, folder / (name + '.geojson'))} features"
            elif kind == "github":
                info = f"{github(url, folder)} files"
            else:
                info = f"{wayback_va(url, folder)} files"
            done.write_text(f"source: {url}\npublisher: {pub}\nlines: {lines}\nkind: {kind}\n"
                            f"fetched: {time.strftime('%Y-%m-%d')}\nresult: {info}\n")
            print(f"ok   {year} {st} {name}: {info}", flush=True)
        except Exception as e:  # keep going; report at the end
            fails.append((year, st, name, str(e)[:200]))
            print(f"FAIL {year} {st} {name}: {e}", flush=True)
    if fails:
        print(f"\n{len(fails)} failed:")
        for f in fails:
            print(" ", *f)


if __name__ == "__main__":
    main()
