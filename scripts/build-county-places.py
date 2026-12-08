#!/usr/bin/env python3
"""Where each county is and which cities it holds, for the description at the top of every county
page (lib/countyDescription.ts writes the sentence; the vote figures in it are read live).

Built on the 2020 Census blocks the precinct pipeline already keeps (raw/locale/*.parquet:
population and an internal point per block). Added here, in raw/places/:

  BlockAssign_ST{fips}_{ST}.zip   Census 2020 Block Assignment Files: block -> place, and in the
                                  states where towns are the local government, block -> town
  2020_Gaz_place_national.txt     place names (2020 Gazetteer)
  2020_Gaz_cousubs_national.txt   town names
  cbsa.xlsx                       OMB metropolitan areas, July 2023 (Census "list1_2023.xlsx")

  www2.census.gov/geo/docs/maps-data/data/baf2020/
  www2.census.gov/geo/docs/maps-data/data/gazetteer/2020_Gazetteer/
  www2.census.gov/programs-surveys/metro-micro/geographies/reference-files/2023/delineation-files/

For each county:
  places   up to three of its largest cities, by the residents living in this county's part
  metro    the metropolitan area's main city, when the county is in one but that city is elsewhere
  dir      which way the county lies from that city (its residents' centre from the city's)
  region   which part of the state it is in ("northwestern"), by thirds of the state's extent
  self     the county and its one city are the same thing (Denver, a Virginia independent city)

Output: data/countyPlaces.json

  npm run county-places
"""
import io
import json
import math
import re
import sys
import zipfile
from pathlib import Path
import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data-entry" / "precincts" / "raw"
SRC = RAW / "places"
OUT = ROOT / "data" / "countyPlaces.json"

# A first city is named when it is a real town or holds a good part of a small county.
FIRST_MIN, FIRST_SMALL_MIN, FIRST_SMALL_SHARE = 5000, 1000, 0.2
# A second or third only when it stands beside the one before it, or is large in its own right.
NEXT_MIN, NEXT_RATIO, NEXT_BIG = 10000, 0.25, 100000
THIRD_MIN = 100000
# The county holds its metro's main city when this share of the city's residents live in it.
CORE_SHARE = 0.2
# Closer than this to the main city there is no direction worth giving.
DIR_MIN_MILES = 6
# The county is its city when one same-named place holds everyone (San Francisco, Denver).
SELF_SHARE = 0.995

# Towns, not places, are what people name in these states.
TOWN_STATES = {"CT", "MA", "ME", "NH", "RI", "VT", "NY", "NJ", "PA"}
FIPS_ALIAS = {"02063": "02261", "02066": "02261"}
# No east-west or north-south "part of the state" reads right here.
NO_REGION = {"AK", "HI", "DC", "RI", "DE"}

SUFFIX = re.compile(
    r"\s+(city and borough|consolidated government|unified government|metropolitan government|metro government|"
    r"urban county|municipality|charter township|township|borough|village|city|town|CDP|plantation|gore|grant|location|purchase|"
    r"comunidad|zona urbana|corporation)$"
)
NAME_FIX = {
    "Nashville-Davidson": "Nashville", "Louisville/Jefferson County": "Louisville", "Lexington-Fayette": "Lexington",
    "Athens-Clarke County": "Athens", "Augusta-Richmond County": "Augusta", "Macon-Bibb County": "Macon",
    "Urban Honolulu": "Honolulu", "Boise City": "Boise", "Butte-Silver Bow": "Butte", "Anaconda-Deer Lodge County": "Anaconda",
    "Indianapolis": "Indianapolis", "Barnstable Town": "Barnstable", "San Buenaventura (Ventura)": "Ventura",
    "Cusseta-Chattahoochee County": "Cusseta", "Georgetown-Quitman County": "Georgetown", "Webster County": "Preston",
    "Echols County": "Statenville", "Lynchburg, Moore County": "Lynchburg", "Hartsville/Trousdale County": "Hartsville",
    "Greeley County": "Tribune", "Milford (consolidated)": "Milford", "El Paso de Robles (Paso Robles)": "Paso Robles",
    "Carson City": "Carson City", "St. Louis": "St. Louis", "Winston-Salem": "Winston-Salem",
}
# The metro's main city where the area's title does not start with a plain city name.
METRO_FIX = {
    "Winston": "Winston-Salem", "Louisville/Jefferson County": "Louisville", "Nashville": "Nashville", "Boise City": "Boise",
    "Urban Honolulu": "Honolulu", "Athens": "Athens", "Augusta": "Augusta", "Macon": "Macon", "Lexington": "Lexington",
    "Barnstable Town": "Barnstable", "Wilkes": "Wilkes-Barre", "Kiryas Joel": "Poughkeepsie",
}
ABBR_OF = {}


def clean(name):
    name = re.sub(r"\s*\(balance\)$", "", name)
    prev = None
    while prev != name:
        prev, name = name, SUFFIX.sub("", name)
    return NAME_FIX.get(name, name)


def read_baf(z, suffix):
    hit = [n for n in z.namelist() if n.endswith(suffix)]
    if not hit:
        return None
    return pd.read_csv(io.BytesIO(z.read(hit[0])), sep="|", dtype=str)


def wmean(df, by):
    """Population-weighted centre and total for each group."""
    g = df.assign(wlat=df["lat"] * df["pop"], wlon=df["lon"] * df["pop"]).groupby(by)[["pop", "wlat", "wlon"]].sum()
    g = g[g["pop"] > 0]
    return pd.DataFrame({"pop": g["pop"], "lat": g["wlat"] / g["pop"], "lon": g["wlon"] / g["pop"]})


def bearing(lat1, lon1, lat2, lon2):
    """Miles and the eight-point direction from point 1 to point 2."""
    dy = (lat2 - lat1) * 69.0
    dx = (lon2 - lon1) * 69.0 * math.cos(math.radians((lat1 + lat2) / 2))
    ang = (math.degrees(math.atan2(dx, dy)) + 360) % 360
    return math.hypot(dx, dy), ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"][int((ang + 22.5) // 45) % 8]


def region(lat, lon, box):
    ns = (lat - box["lat0"]) / max(box["lat1"] - box["lat0"], 1e-9)
    ew = (lon - box["lon0"]) / max(box["lon1"] - box["lon0"], 1e-9)
    v = "north" if ns > 2 / 3 else "south" if ns < 1 / 3 else ""
    h = "east" if ew > 2 / 3 else "west" if ew < 1 / 3 else ""
    return (v + h + "ern") if v or h else "central"


def site_counties():
    pat = re.compile(r'^\s*"(\d{5})": \{ state: "([A-Z]{2})", countyName: "([^"]+)"')
    out = {}
    for line in (ROOT / "data" / "countyPresidentialData.ts").read_text().splitlines():
        m = pat.match(line)
        if m:
            out[m.group(1)] = (m.group(2), m.group(3))
    return out


def main():
    gaz = pd.read_csv(SRC / "2020_Gaz_place_national.txt", sep="\t", dtype=str)
    gaz.columns = [c.strip() for c in gaz.columns]
    place_name = dict(zip(gaz["GEOID"], gaz["NAME"].map(clean)))
    ABBR_OF.update(dict(zip(gaz["GEOID"].str[:2], gaz["USPS"])))
    cs = pd.read_csv(SRC / "2020_Gaz_cousubs_national.txt", sep="\t", dtype=str)
    cs.columns = [c.strip() for c in cs.columns]
    town_name = dict(zip(cs["GEOID"], cs["NAME"].map(clean)))

    county_rows, place_rows, part_rows, city_rows, boxes = [], [], [], [], {}
    for zpath in sorted(SRC.glob("BlockAssign_ST*.zip")):
        st_fips, st = re.search(r"ST(\d\d)_([A-Z]{2})", zpath.name).groups()
        b = pd.read_parquet(RAW / "locale" / f"{st}.parquet", columns=["geoid", "pop", "lat", "lon"])
        b = b[b["pop"] > 0].copy()
        z = zipfile.ZipFile(zpath)
        pl = read_baf(z, "_INCPLACE_CDP.txt").rename(columns={"BLOCKID": "geoid"})
        b = b.merge(pl, on="geoid", how="left")
        b["name"] = (st_fips + b["PLACEFP"].fillna("")).map(place_name)
        b["city"] = b["name"]  # the place itself, which is what a metro area is named for
        if st in TOWN_STATES:
            mcd = read_baf(z, "_MCD.txt")
            if mcd is not None:
                mcd["town"] = (st_fips + mcd["COUNTYFP"] + mcd["COUSUBFP"]).map(town_name)
                b = b.merge(mcd.rename(columns={"BLOCKID": "geoid"})[["geoid", "town"]], on="geoid", how="left")
                # The town is the name people use; a place inside it (a village, a CDP) is not.
                # Where the block has no town of its own, or the town is unnamed, keep the place.
                ok = b["town"].notna() & ~b["town"].str.contains("not defined|County subdivisions", na=True)
                b.loc[ok, "name"] = b.loc[ok, "town"]
        b["fips"] = b["geoid"].str[:5].replace(FIPS_ALIAS)
        boxes[st] = {"lat0": b["lat"].min(), "lat1": b["lat"].max(), "lon0": b["lon"].min(), "lon1": b["lon"].max()}
        c = wmean(b, "fips").reset_index()
        c["st"] = st
        county_rows.append(c)
        named = b[b["name"].notna()]
        p = wmean(b[b["city"].notna()], "city").reset_index().rename(columns={"city": "name"})
        p["st"] = st
        place_rows.append(p)
        city_rows.append(b[b["city"].notna()].groupby(["fips", "city"])["pop"].sum())
        part = named.groupby(["fips", "name"])["pop"].sum().reset_index()
        part_rows.append(part)

    counties = pd.concat(county_rows).set_index("fips")
    places = pd.concat(place_rows).set_index(["st", "name"])
    parts = pd.concat(part_rows)
    city_in = pd.concat(city_rows).to_dict()

    # Metropolitan areas: the county's area and that area's main city.
    cb = pd.read_excel(SRC / "cbsa.xlsx", header=2, dtype=str)
    cb = cb[cb["Metropolitan/Micropolitan Statistical Area"] == "Metropolitan Statistical Area"]
    metro_of = {}
    for _, r in cb.iterrows():
        title, sts = r["CBSA Title"].rsplit(", ", 1)
        first = re.split(r"-|--", title)[0]
        city = METRO_FIX.get(first, NAME_FIX.get(first, first))
        metro_of[r["FIPS State Code"] + r["FIPS County Code"]] = (city, sts.split("-")[0])

    site = site_counties()
    out, no_city = {}, []
    by_county = {f: g.sort_values("pop", ascending=False) for f, g in parts.groupby("fips")}
    for fips, (st, cname) in sorted(site.items()):
        if fips not in counties.index:
            continue
        c = counties.loc[fips]
        rec = {}
        cand = by_county.get(fips)
        rows = [] if cand is None else list(zip(cand["name"], cand["pop"]))
        chosen = []
        if rows:
            n0, p0 = rows[0]
            if p0 >= FIRST_MIN or (p0 >= FIRST_SMALL_MIN and p0 / c["pop"] >= FIRST_SMALL_SHARE):
                chosen.append((n0, p0))
                for n, p in rows[1:3]:
                    prev = chosen[-1][1]
                    if p >= NEXT_MIN and (p / prev >= NEXT_RATIO or p >= NEXT_BIG) and (len(chosen) < 2 or p >= THIRD_MIN):
                        chosen.append((n, p))
                    else:
                        break
        independent = st in ("VA", "MD", "MO", "NV") and int(fips[2:]) >= 500
        if independent or (chosen and chosen[0][1] / c["pop"] >= SELF_SHARE and chosen[0][0].lower() in (cname.lower(), cname.lower().replace(" city", ""))):
            rec["self"] = True
            chosen = []
        if chosen:
            rec["places"] = [n for n, _ in chosen]

        m = metro_of.get(fips) or metro_of.get({"02261": "02063"}.get(fips, ""))
        if m:
            city, city_st = m
            key = (city_st, city)
            core = False
            if key in places.index:
                held = city_in.get((fips, city), 0) if city_st == st else 0
                cp = places.loc[key]
                core = held / cp["pop"] >= CORE_SHARE or (rec.get("self") and cname.replace(" City", "") == city)
                if not core:
                    miles, d = bearing(cp["lat"], cp["lon"], c["lat"], c["lon"])
                    rec["metro"] = city
                    if miles >= DIR_MIN_MILES:
                        rec["dir"] = d
            else:
                no_city.append(f"{fips} {city}, {city_st}")
            if core:
                rec["core"] = True
        if st not in NO_REGION:
            rec["region"] = region(c["lat"], c["lon"], boxes[st])
        out[fips] = rec

    OUT.write_text(json.dumps(out, separators=(",", ":"), ensure_ascii=False) + "\n")
    missing = sorted(set(site) - set(out))
    print(f"{len(out)} counties -> {OUT.relative_to(ROOT)}")
    print(f"  with a city named: {sum('places' in r for r in out.values())}; in a metro, outside its main city: {sum('metro' in r for r in out.values())}; core: {sum('core' in r for r in out.values())}; own city: {sum('self' in r for r in out.values())}")
    if no_city:
        print(f"  metro main city not found as a place ({len(no_city)}): {sorted(set(x.split(' ', 1)[1] for x in no_city))}", file=sys.stderr)
    if missing:
        print(f"  site counties with no blocks: {missing}", file=sys.stderr)


if __name__ == "__main__":
    main()
