#!/usr/bin/env python3
"""Project 2012, Phase 2: state files for U.S. House by district and county, 2012 and 2014, converted to one layout.

For the states where the OpenElections state repositories do not reconcile, the state's own canvass (or the
OpenElections "results" mirror of it) is converted here to
    data-entry/house_county_2012_2014/{st}_{year}.csv :  year,state,district,county,candidate,party,votes
which scripts/project2012/build-house-county-2012-2014.py reads as one more file set. Raw downloads are not kept in
the repo; RAW points at them.

  LA  Secretary of State "Election Results" workbooks, sheet "Multi-Parish(Parish)"; the December runoff workbook
      replaces November for the districts it decided (the site stores the deciding round)
  NC  State Board of Elections results_pct_{date}.txt (precinct rows, summed to county)
  VA  2014: Department of Elections "2014 November General.csv"; 2012: OpenElections results mirror (precinct rows,
      parties only, no candidate names)
  MD  OpenElections results mirror of the State Board county files
  IA  2012: OpenElections results mirror of the Secretary of State county canvass
  Gathered files (GATHERED, one folder of files already in the layout above, collected by hand from state canvasses):
      *_house_town.csv carry a town instead of a county; the town is turned into its county here
      (data-entry/county_sg_2012_2015/new_england_towns.csv, or a {st}_{year}_town_county.csv beside the file)

Usage: RAW=/path/to/raw python3 scripts/project2012/convert-house-county-sources.py
"""
import collections, csv, os, re
import openpyxl

csv.field_size_limit(10**9)
REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(REPO, "data-entry", "house_county_2012_2014")
RAW = os.environ.get("RAW", "/private/tmp/claude-501/s/799676698687/scratchpad/p2/state")
GATHERED = [p for p in os.environ.get("GATHERED", "/private/tmp/claude-501/s/799676698687/scratchpad/p2/agentA:/private/tmp/claude-501/s/799676698687/scratchpad/p2/agentB").split(":") if p]
NC_RAW = os.environ.get("NC_RAW", "/private/tmp/claude-501/s/799676698687/scratchpad/nc")


def write(st, year, rows, largest=False):
    """`largest` keeps the biggest row per county and candidate instead of the sum, for a file that lists a total
    beside its parts (Iowa 2012: total, absentee and election-day blocks with nothing to tell them apart)."""
    agg = collections.Counter()
    for d, county, cand, party, votes in rows:
        key = (int(d), county.strip(), cand.strip(), party.strip())
        agg[key] = max(agg[key], int(votes or 0)) if largest else agg[key] + int(votes or 0)
    path = os.path.join(OUT, f"{st.lower()}_{year}.csv")
    with open(path, "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh, lineterminator="\n")
        w.writerow(["year", "state", "district", "county", "candidate", "party", "votes"])
        for (d, county, cand, party), v in sorted(agg.items()):
            w.writerow([year, st, d, county, cand, party, v])
    print(f"{st} {year}: {len(agg)} rows, {len({k[0] for k in agg})} districts, {len({k[1] for k in agg})} counties")


def louisiana(year, dates):
    party_re = re.compile(r"\s*\((DEM|REP|NOPTY|OTHER|IND|GRN|LBT|N/P)\)\s*$", re.I)
    by_district = {}
    for date in dates:
        wb = openpyxl.load_workbook(os.path.join(RAW, f"la_{date}.xlsx"), read_only=True, data_only=True)
        sheet = next((n for n in wb.sheetnames if "Multi-Parish" in n and "Parish)" in n), None)
        if not sheet:
            continue
        rows = list(wb[sheet].iter_rows(values_only=True))
        starts = [i for i, r in enumerate(rows) if r and r[0] and "Congress" in str(r[0])] + [len(rows)]
        for a, b in zip(starts, starts[1:]):
            m = re.search(r"(\d+)(?:st|nd|rd|th) Congressional District", str(rows[a][0]))
            if not m:
                continue
            heads = [str(c) for c in rows[a + 1][1:] if c]
            out = []
            for r in rows[a + 3:b]:
                if not r or r[0] is None:
                    break
                parish = re.sub(r"\s+", " ", str(r[0])).strip()
                if parish.lower().startswith(("total", "parish")):
                    continue
                for h, v in zip(heads, r[1:1 + len(heads)]):
                    pm = party_re.search(h)
                    out.append((int(m.group(1)), parish, party_re.sub("", h), pm.group(1).upper() if pm else "", int(v or 0)))
            if out:
                by_district[int(m.group(1))] = out  # a later (runoff) workbook replaces November
    write("LA", year, [r for rows in by_district.values() for r in rows])


def north_carolina(year, date):
    path = os.path.join(NC_RAW, f"results_pct_{date}", f"results_pct_{date}.txt")
    rows = []
    text = open(path, encoding="latin-1").read()
    for r in csv.DictReader(text.splitlines(), delimiter="\t" if "\t" in text[:400] else ","):
        m = re.match(r"\s*US HOUSE OF REPRESENTATIVES DISTRICT (\d+)", (r.get("contest") or r.get("Contest Name") or "").upper())
        if m and "UNEXPIRED" not in (r.get("contest") or r.get("Contest Name") or "").upper():
            votes = r.get("total votes") or r.get("Total Votes")
            rows.append((m.group(1), (r.get("county") or r.get("County")).title(), r.get("choice") or r.get("Choice"), r.get("party") or r.get("Choice Party") or "", votes))
    write("NC", year, rows)


VA_BOTH = {"fairfax", "franklin", "richmond", "roanoke"}  # a county and an independent city share the name


def va_locality(name, is_city, suffixed=True):
    """`suffixed`: the name carries its own "County"/"City" (the 2014 state file); the 2012 mirror's names do not,
    so "James City" and "Charles City" there are counties and stay whole."""
    base = (re.sub(r"\s+(county|city)$", "", name.strip(), flags=re.I) if suffixed else name.strip()).title().replace("&", "and")
    return f"{base} {'City' if is_city else 'County'}" if base.lower() in VA_BOTH else base


def mirror(st, year, filename, office, county_field="jurisdiction", largest=False):
    rows = []
    for r in csv.DictReader(open(os.path.join(RAW, filename), encoding="utf-8", errors="replace")):
        if r["office"] != office or not (r.get("district") or "").strip():
            continue
        name = r["name_raw"].strip() or " ".join(x for x in (r.get("first_name", ""), r.get("last_name", "")) if x).strip()
        if name.lower() in ("total", "totals", "under votes", "over votes"):
            continue
        county = r[county_field]
        if st == "VA":
            county = va_locality(county, "/place:" in r["division"], suffixed=False)
        rows.append((re.search(r"\d+", r["district"]).group(), county, name or r["party"], r["party"], r["votes"]))
    write(st, year, rows, largest)


def virginia_2014():
    rows = []
    for r in csv.DictReader(open(os.path.join(RAW, "va_2014.csv"), encoding="utf-8-sig", errors="replace")):
        if r["OfficeTitle"].strip() != "Member House of Representatives":
            continue
        d = re.search(r"\d+", r["DistrictName"]).group()
        name = " ".join(x for x in (r["FirstName"], r["MiddleName"], r["LastName"]) if x and x.strip()).strip()
        rows.append((d, va_locality(r["LocalityName"], r["LocalityName"].strip().upper().endswith(" CITY")), name, r["Party"], r["TOTAL_VOTES"]))
    write("VA", 2014, rows)


norm_town = lambda t: re.sub(r"[^a-z]", "", t.lower())


def gathered():
    towns = {}
    for r in csv.DictReader(open(os.path.join(REPO, "data-entry", "county_sg_2012_2015", "new_england_towns.csv"), encoding="utf-8")):
        towns[(r["state"], norm_town(r["town"]))] = r["county"]
        if r["town"].endswith(" Town"):  # Census name of a city that kept the town form of government
            towns.setdefault((r["state"], norm_town(r["town"][:-5])), r["county"])
    # Places the Census table names differently or that were dropped from it as ambiguous.
    towns.update({("NH", "wentworth"): "Grafton", ("NH", "haleslocation"): "Carroll", ("NH", "wentworthslocation"): "Coos",
                  ("NH", "greensgrant"): "Coos"})
    compass = {"N.": "North", "S.": "South", "E.": "East", "W.": "West"}
    for folder in GATHERED:
        for name in sorted(os.listdir(folder)) if os.path.isdir(folder) else []:
            m = re.match(r"([a-z]{2})_(\d{4})_house_(town|county)\.csv$", name)
            if not m:
                continue
            st, year, level = m.group(1).upper(), int(m.group(2)), m.group(3)
            local = {}
            side = os.path.join(folder, f"{st.lower()}_{year}_town_county.csv")
            if os.path.exists(side):
                for r in csv.DictReader(open(side, encoding="utf-8")):
                    local[(r.get("district", ""), norm_town(r["town"]))] = local[("", norm_town(r["town"]))] = r["county"]
            rows, lost = [], collections.Counter()
            for r in csv.DictReader(open(os.path.join(folder, name), encoding="utf-8-sig")):
                votes = re.sub(r"[^0-9]", "", r["votes"] or "")
                if not votes:
                    continue
                if level == "county":
                    county = r["county"]
                else:
                    first, _, rest = r["town"].partition(" ")
                    t = norm_town(f"{compass[first]} {rest}" if first in compass else r["town"])
                    county = local.get((r["district"], t)) or local.get(("", t)) or towns.get((st, t))
                    if not county:
                        lost[r["town"]] += int(votes)
                        continue
                rows.append((r["district"], county, r["candidate"], r["party"], votes))
            write(st, year, rows)
            if lost:
                print(f"   towns with no county ({sum(lost.values()):,} votes): {dict(lost.most_common(12))}")


if __name__ == "__main__":
    import sys
    if sys.argv[1:] == ["--gathered"]:
        gathered()
        sys.exit()
    os.makedirs(OUT, exist_ok=True)
    louisiana(2012, ("20121106", "20121208"))
    louisiana(2014, ("20141104", "20141206"))
    north_carolina(2012, "20121106")
    north_carolina(2014, "20141104")
    mirror("MD", 2012, "md_20121106__md__general__county__raw.csv", "U.S. Congress")
    mirror("MD", 2014, "md_20141104__md__general__county__raw.csv", "U.S. Congress")
    mirror("IA", 2012, "ia_2012_county_raw.csv", "U.S. House of Representatives", largest=True)
    mirror("VA", 2012, "va_2012_precinct_raw.csv", "U.S. House", county_field="parent_jurisdiction")
    virginia_2014()
