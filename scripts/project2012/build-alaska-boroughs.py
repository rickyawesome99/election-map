#!/usr/bin/env python3
"""
Alaska borough returns for 2008 (president only, for the county presidential file), 2012 (president, U.S. House),
2014 (U.S. Senate, governor, U.S. House), 2016 (president, U.S. Senate, U.S. House), 2018 (governor, U.S. House) and
2020 (president, U.S. Senate, U.S. House).

Alaska reports by precinct and House district, never by borough. This builds borough figures the same way
the 2016-2024 ones were built (data-entry/README-ak-cvr-reconstructions.md):

  1. Each precinct is placed in a borough. The name after the precinct code is matched to the 2024 precinct
     index (public/precincts/index/AK.json), which carries each precinct's borough. A name found in more
     than one borough is settled by the boroughs of the other precincts in its House district; a name not
     found takes its district's borough when every matched precinct there lies in one borough. The rest are
     placed by hand in PLACED below (Anchorage neighbourhoods the 2024 list renamed, and a few rural places).
  2. Absentee, early and question ballots are reported only by House district ("District N - Absentee"). They
     are split among the district's boroughs in proportion to each borough's precinct votes for the same
     office in that district.

Sources:
  2008  Harvard Election Data Archive, AK_2008.tab (dataverse file 2456565 in doi:10.7910/DVN/YN4TLR, tab export;
        kept in data-entry/precincts/raw/heda/2008/, gitignored). Its president columns sum to the certified count.
  2012  Harvard Election Data Archive, AK_2012.tab (precinct D, R and total columns for president and House)
  2014  OpenElections, 20141104__ak__general__precinct.csv (candidate rows)
  2016  Alaska Division of Elections, resultsbyprct.txt (elections.alaska.gov/results/16GENR/data/; Windows-1252)
  2018  the same, resultsbyprecinct.txt (results/18GENR/data/)
  2020  the same, resultsbyprecinct.txt (results/20GENR/; its quoting is not standard CSV: split on '","')
        All three kept in data-entry/precincts/raw/official/ak/{year}/, gitignored. Write-ins are left out of "other"
        and the overseas federal ballots (HD99) are not placed, as in the rows first built from these files
        (data-entry/README-ak-cvr-reconstructions.md). Rebuilt here 2026-12-31 (user's decision): those rows had
        Kenai's Central precinct (30-200) in Yukon-Koyukuk (district 6 has a Central too) and Akutan in Aleutians West.

Boroughs are the 29 units the site uses for every year: Valdez-Cordova 02261 (pre-2019), Kusilvak 02158,
Petersburg 02195.

Writes data-entry/alaska_boroughs_2008_2014.csv (2016 too, despite the name). With --write, it also fills the Alaska rows of:
  data/county_presidential_results_2008_2024.csv        2008, 2012, 2016 and 2020 columns
  data-entry/county_house_results_2012.csv / _2014.csv / _2016.csv / _2018.csv / _2020.csv
  data-entry/county_senate_results_2014.csv / _2016.csv / _2020.csv
  data-entry/county_governor_results_2014.csv / _2018.csv
  data-entry/house_district_county_results.csv          2016-2020 (2012 and 2014: house_district_county_results_2012_2014.csv)
  data-entry/county_governor_results_2014.csv
  data-entry/house_district_county_results_2012_2014.csv (AK-AL rows)
then regenerate the TS files:
  python3 scripts/generate-county-pres-data.py && python3 scripts/generate-county-house-data.py &&
  python3 scripts/generate-county-senate-data.py && python3 scripts/generate-county-governor-data.py
"""
import collections
import csv
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DE = ROOT / "data-entry"
HEDA = DE / "precincts" / "raw" / "heda"
OE_2014 = DE / "precincts" / "raw" / "openelections" / "AK" / "2014" / "20141104__ak__general__precinct.csv"
OUT = DE / "alaska_boroughs_2008_2014.csv"

ANCHORAGE = "02020"
# Precincts the 2024 list does not name (or names in the wrong borough), placed by hand. Whole districts first: on the
# 2002 plan (2008) districts 19-21, 24-27 and 29-31, on the 2012 interim plan
# districts 14, 16, 19, 20, 22, 23 and 24, on the 2013 plan districts 16, 21, 22, 23, 25 and 26, lie inside the
# Municipality of Anchorage (their precincts are Anchorage neighbourhoods: Russian Jack, Spenard, Sand Lake,
# Dimond, Abbott Loop, O'Malley and so on).
PLACED_DISTRICTS = {2008: {d: ANCHORAGE for d in ("19", "20", "21", "24", "25", "26", "27", "29", "30", "31")},
                    2012: {d: ANCHORAGE for d in ("14", "16", "19", "20", "22", "23", "24")},
                    2014: {d: ANCHORAGE for d in ("16", "21", "22", "23", "25", "26")}}
PLACED_DISTRICTS[2016] = PLACED_DISTRICTS[2018] = PLACED_DISTRICTS[2020] = PLACED_DISTRICTS[2014]  # the 2013 plan
PLACED = {
    "Big Delta": "02240",            # Southeast Fairbanks
    "North Prince of Wales": "02198",
    "Pelican": "02105",              # Hoonah-Angoon
    "Anderson": "02068",             # Denali
    "Clear": "02068",                # Clear Air Force Station, Denali
    "Manley Hot Springs": "02290",   # Yukon-Koyukuk
    "Takotna": "02290",
    "Stevens Village": "02290",
    "Tanacross": "02240",
    "Barrow": "02185",               # North Slope
    "Fox": "02090",                  # Fairbanks North Star
    "Klukwan": "02105",              # Hoonah-Angoon, though the 2024 list files it under Haines (as the 2016+ crosswalk did)
}
# Names that only mean one place in one year's plan.
PLACED_YEAR = {2008: {
    "Halibut Point": "02220", "Sawmill Creek": "02220",           # Sitka
    "Haines Highway": "02100", "Tenakee": "02105",
    "Pike": "02090", "University Campus": "02090",                # Fairbanks
    "Fairview": "02170",                 # Fairview Loop, Wasilla (district 16 with Butte and Lazy Mountain), not Anchorage's
    "Bear Valley": ANCHORAGE, "Centennial Park": ANCHORAGE, "Golden View": ANCHORAGE, "Rabbit Creek": ANCHORAGE,
    "Iliamna/Newhalen": "02164", "Kokhanok/Igiugig": "02164", "Chigniks": "02164", "Egegik/Pilot Point": "02164",
    "Pitkas Point": "02158",             # Kusilvak
    "Central": "02290",                  # the Steese Highway town in district 6, Yukon-Koyukuk (other years: a Kenai precinct too)
}, 2016: {
    "South Naknek": "02060",             # Bristol Bay Borough; the 2024 list files it under Lake and Peninsula
}}
PLACED_YEAR[2018] = PLACED_YEAR[2020] = {**PLACED_YEAR[2016], "Utqiagvik (Barrow)": "02185"}  # North Slope
PSEUDO = re.compile(r"^District (\d+) ?- ?(Absentee|Early Voting|Question)$")


def norm(s):
    return re.sub(r"[^a-z0-9]", "", s.lower().replace("number", "no").replace("#", "no"))


def borough_index():
    ix = json.loads((ROOT / "public" / "precincts" / "index" / "AK.json").read_text())
    names = {f: n for f, n in ix["counties"]}
    by_name = collections.defaultdict(set)
    for n, c in zip(ix["names"], ix["county"]):
        by_name[norm(n.split(" ", 1)[1])].add(ix["counties"][c][0])
    return names, by_name


def place(year, precincts, by_name):
    """precinct -> (fips, how)."""
    hand = {**PLACED, **PLACED_YEAR.get(year, {})}
    out, seen = {}, collections.defaultdict(set)
    for p in precincts:
        name = p.split(" ", 1)[1]
        a = by_name.get(norm(name), set())
        if len(a) == 1 and name not in hand:
            out[p] = (next(iter(a)), "name")
            seen[p[:2]].add(out[p][0])
    for p in precincts:
        if p in out:
            continue
        d, name = p[:2], p.split(" ", 1)[1]
        a = by_name.get(norm(name), set())
        if name in hand:
            out[p] = (hand[name], "by hand")
        elif d in PLACED_DISTRICTS[year]:
            out[p] = (PLACED_DISTRICTS[year][d], "by hand (district)")
        elif len(a & seen[d]) == 1:
            out[p] = (next(iter(a & seen[d])), "name, settled by district")
        elif not a and len(seen[d]) == 1:
            out[p] = (next(iter(seen[d])), "district")
        else:
            sys.exit(f"{year}: cannot place {p} (name boroughs {a}, district boroughs {seen[d]})")
    return out


def read_heda(year, offices):
    """(office, precinct) -> [D, R, O] from the archive's D, R and total columns."""
    votes = {}
    for r in csv.DictReader(open(HEDA / str(year) / f"AK_{year}.tab", newline=""), delimiter="\t"):
        for off, col in offices:
            d, g, t = (int(float(r[f"g{year}_{col}_{k}"] or 0)) for k in ("dv", "rv", "tv"))
            votes[(off, r["precinct"])] = [d, g, t - d - g]
    return votes


def read_2014():
    """(office, precinct) -> [D slot, R slot, O]. Governor: Walker (no party) in the D slot, as in the
    site's governor files, the Democratic nominee having joined his ticket."""
    office = {"U.S. Senate": "USS", "Governor": "GOV", "U.S. House": "USH"}
    dslot = {"USS": "DEM", "GOV": "NA", "USH": "DEM"}
    votes = collections.defaultdict(lambda: [0, 0, 0])
    for r in csv.DictReader(open(OE_2014, newline="")):
        off = office.get(r["office"])
        if not off:
            continue
        i = 0 if r["party"] == dslot[off] else 1 if r["party"] == "REP" else 2
        votes[(off, r["precinct"])][i] += int(r["votes"] or 0)
    return dict(votes)


AK_FILES = {2016: "resultsbyprct.txt", 2018: "resultsbyprecinct.txt", 2020: "resultsbyprecinct.txt"}
AK_OFFICES = {"US PRESIDENT": "PRES", "US SENATOR": "USS", "US REPRESENTATIVE": "USH", "GOVERNOR/LT. GOVERNOR": "GOV",
              "U.S. President / Vice President": "PRES", "U.S. Senator": "USS", "U.S. Representative": "USH"}


def _ak_lines(year):
    """(precinct, race, candidate, party, votes) from a year's state precinct file."""
    with open(DE / "precincts" / "raw" / "official" / "ak" / str(year) / AK_FILES[year], encoding="latin-1", newline="") as f:
        if year != 2020:
            for r in csv.reader(f, skipinitialspace=True):
                r = [x.strip() for x in r]
                if len(r) > 5:
                    yield r[0], r[1], r[2], r[3], r[5]
            return
        for line in f:  # "precinct ",""race"","""","NP",""candidate"",""party"","Total",votes,
            x = [c.strip().strip('"').strip() for c in line.strip().split('","')]
            if len(x) == 7 and "," in x[6]:
                yield x[0], x[1], x[4].strip('"'), x[5].strip('"'), x[6].split(",")[1]


def read_state_file(year):
    """(office, precinct) -> [D, R, O] from the state's precinct file. O leaves out write-ins; HD99 (overseas
    federal ballots) is not placed in a borough. A district's absentee, early and question rows are named as
    PSEUDO reads them."""
    votes = collections.defaultdict(lambda: [0, 0, 0])
    for p, race, _cand, party, n in _ak_lines(year):
        off = AK_OFFICES.get(race)
        if not off or party == "NP" or p.startswith("HD99") or not n.strip().isdigit():
            continue
        p = " ".join(p.split())
        m = re.match(r"District (\d+) - (\w+)", p)
        if m:
            p = f"District {m.group(1)} - " + ("Question" if m.group(2) == "Question" else "Early Voting" if m.group(2) == "Early" else "Absentee")
        votes[(off, p)][0 if party == "DEM" else 1 if party == "REP" else 2] += int(n)
    return dict(votes)


def boroughs(year, votes, by_name):
    precincts = sorted({p for _o, p in votes if not PSEUDO.match(p)})
    placed = place(year, precincts, by_name)
    out = {}
    for off in sorted({o for o, _p in votes}):
        direct = collections.defaultdict(lambda: [0, 0, 0])
        in_dist = collections.defaultdict(lambda: collections.Counter())
        for (o, p), v in votes.items():
            if o != off or PSEUDO.match(p):
                continue
            f = placed[p][0]
            for i in range(3):
                direct[f][i] += v[i]
            in_dist[p[:2]][f] += sum(v)
        est = collections.defaultdict(lambda: [0.0, 0.0, 0.0])
        for (o, p), v in votes.items():
            m = PSEUDO.match(p) if o == off else None
            if not m:
                continue
            share = in_dist[m.group(1).zfill(2)]
            tot = sum(share.values())
            if not tot:
                sys.exit(f"{year} {off}: {p} has no precinct votes to split by")
            for f, n in share.items():
                for i in range(3):
                    est[f][i] += v[i] * n / tot
        rows = {}
        for f in set(direct) | set(est):
            # round the apportioned part per borough, then fix the largest borough so the state sum is kept
            rows[f] = [direct[f][i] + round(est[f][i]) for i in range(3)] + [sum(est[f])]
        for i in range(3):
            want = sum(v[i] for (o, _p), v in votes.items() if o == off)
            big = max(rows, key=lambda f: rows[f][i])
            rows[big][i] += want - sum(r[i] for r in rows.values())
        out[off] = rows
    how = collections.Counter(h for _f, h in placed.values())
    return out, how


def ending(path):
    """The file's own line ending, kept on rewrite."""
    return "\r\n" if b"\r\n" in path.read_bytes()[:4096] else "\n"


def insert(rows, new, after):
    """Put new rows before the first row after() marks, keeping the file's own order (some files are not sorted)."""
    i = next((k for k, r in enumerate(rows) if after(r)), len(rows))
    return rows[:i] + new + rows[i:]


def patch(path, key, fill, fields=None):
    """Rewrite path, calling fill(row) on rows where key(row) is true; append rows fill returns for missing keys."""
    with open(path, newline="") as f:
        rd = csv.DictReader(f)
        fields = rd.fieldnames
        rows = list(rd)
    for r in rows:
        if key(r):
            fill(r)
    eol = ending(path)
    with open(path, "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=fields, lineterminator=eol)
        w.writeheader()
        w.writerows(rows)
    return rows, fields


def main():
    names, by_name = borough_index()
    data = {}
    for year, votes in ((2008, read_heda(2008, [("PRES", "USP")])), (2012, read_heda(2012, [("PRES", "USP"), ("USH", "USH")])), (2014, read_2014()), (2016, read_state_file(2016)),
                        (2018, read_state_file(2018)), (2020, read_state_file(2020))):
        res, how = boroughs(year, votes, by_name)
        print(year, "precincts placed:", dict(how))
        for off, rows in res.items():
            t = [sum(r[i] for r in rows.values()) for i in range(3)]
            est = sum(r[3] for r in rows.values())
            print(f"  {off}: D {t[0]:,} R {t[1]:,} O {t[2]:,}  {len(rows)} boroughs, {est / sum(t):.0%} of the vote apportioned from district rows")
            data[(year, off)] = rows

    with open(OUT, "w", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["year", "office", "county_fips", "county_name", "dem", "rep", "oth", "total", "apportioned"])
        for (year, off), rows in sorted(data.items()):
            for fp in sorted(rows):
                d, g, o, e = rows[fp]
                w.writerow([year, off, fp, names[fp], d, g, o, d + g + o, round(e)])
    print("wrote", OUT.relative_to(ROOT))
    if "--write" not in sys.argv:
        return

    def get(year, off, fp):
        return data[(year, off)].get(fp, [0, 0, 0, 0])

    # president 2008 and 2012
    def pres(r):
        for y in (2008, 2012, 2016, 2020):
            d, g, o, _e = get(y, "PRES", r["county_id"])
            r[f"dem_{y}"], r[f"gop_{y}"], r[f"oth_{y}"], r[f"total_{y}"] = d, g, o, d + g + o
    patch(ROOT / "data" / "county_presidential_results_2008_2024.csv", lambda r: r["state"] == "AK", pres)

    # county files that have no Alaska rows yet: append one per borough, in the file's state order
    for path, year, off, extra in ((DE / "county_house_results_2012.csv", 2012, "USH", True),
                                   (DE / "county_house_results_2014.csv", 2014, "USH", True),
                                   (DE / "county_senate_results_2014.csv", 2014, "USS", False),
                                   (DE / "county_governor_results_2014.csv", 2014, "GOV", False)):
        with open(path, newline="") as f:
            rd = csv.DictReader(f)
            fields = rd.fieldnames
            rows = [r for r in rd if r["state"] != "AK"]
        y, new = str(year), []
        for fp in sorted(data[(year, off)], key=lambda f: names[f]):
            d, g, o, _e = data[(year, off)][fp]
            row = {"state": "AK", "county_name": names[fp], "county_id": fp, f"dem_{y}": d, f"gop_{y}": g, f"oth_{y}": o, f"total_{y}": d + g + o}
            if extra:
                row[f"districts_{y}"] = 1
            new.append(row)
        rows = insert(rows, new, lambda r: r["state"] > "AK")
        eol = ending(path)
        with open(path, "w", newline="") as f:
            w = csv.DictWriter(f, fieldnames=fields, lineterminator=eol)
            w.writeheader()
            w.writerows(rows)
        print("patched", path.relative_to(ROOT))

    # 2016-2020: the files hold a row per borough already; their figures are replaced
    for year, off, name in ((2016, "USH", "house"), (2016, "USS", "senate"), (2018, "USH", "house"), (2018, "GOV", "governor"),
                            (2020, "USH", "house"), (2020, "USS", "senate")):
        path = DE / f"county_{name}_results_{year}.csv"
        def fill(r, off=off, y=year):
            d, g, o, _e = get(y, off, r["county_id"])
            r[f"dem_{y}"], r[f"gop_{y}"], r[f"oth_{y}"], r[f"total_{y}"] = d, g, o, d + g + o
        patch(path, lambda r: r["state"] == "AK", fill)
        print("patched", path.relative_to(ROOT))

    def fill_pieces(r):
        d, g, o, _e = get(int(r["year"]), "USH", r["county_fips"])
        r["dem"], r["gop"], r["oth"], r["total"] = d, g, o, d + g + o
    patch(DE / "house_district_county_results.csv", lambda r: r["year"] in ("2016", "2018", "2020") and r["state"] == "AK", fill_pieces)
    print("patched", (DE / "house_district_county_results.csv").relative_to(ROOT))

    # House by district and county
    path = DE / "house_district_county_results_2012_2014.csv"
    with open(path, newline="") as f:
        rd = csv.DictReader(f)
        fields = rd.fieldnames
        rows = [r for r in rd if r["state"] != "AK"]
    for year in (2012, 2014):
        new = []
        for fp in sorted(data[(year, "USH")]):
            d, g, o, _e = data[(year, "USH")][fp]
            new.append({"year": year, "state": "AK", "district": 1, "county_fips": fp, "county_name": names[fp], "dem": d, "gop": g, "oth": o,
                         "total": d + g + o, "source": "aggregate", "status": "exact", "geometry": "yes", "split": "no",
                         "file_set": "precinct (borough crosswalk)"})
        rows = insert(rows, new, lambda r, y=year: (int(r["year"]), r["state"]) > (y, "AK"))
    eol = ending(path)
    with open(path, "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=fields, lineterminator=eol)
        w.writeheader()
        w.writerows(rows)
    print("patched", path.relative_to(ROOT))


if __name__ == "__main__":
    main()
