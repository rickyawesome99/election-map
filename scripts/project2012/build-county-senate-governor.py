#!/usr/bin/env python3
"""Project 2012, Phase 2: Senate and governor results by county, 2012-2015.

Writes, in the layout the 2016+ files use (state, county_name, county_id, dem, gop, oth, total):
  data-entry/county_senate_results_{2012,2014}.csv            regular Senate races
  data-entry/county_senate_special_results_{2013,2014}.csv    MA and NJ 2013; HI, OK and SC 2014
  data-entry/county_governor_results_{2012,2013,2014,2015}.csv   2012 includes the June Wisconsin recall
                                                                 (Wisconsin had no other race for governor that year)

Source: Algara & Amlani, "Replication Data for: Partisanship & Nationalization in American Elections" county returns
(doi:10.7910/DVN/DGUMFI, CC0), extracted to data-entry/county_sg_2012_2015/algara_amlani.csv. It gives the Democratic
vote, the Republican vote and the total; "other" here is the total less the two. An independent the site files under
a party slot is in that slot in the source too (King, Sanders), except where listed below.

Replaced or added from other sources, because the file is wrong or silent there:
  Maine 2012 Senate       Wikipedia county table. The source's total leaves out the Democratic nominee.
  Kansas 2014 Senate      Wikipedia county table. The source has no column for Greg Orman, who fills the D slot.
  Missouri 2012 (both)    OpenElections county file. The source lacks the Kansas City election board, whose
                          return is added to Jackson County here.
  Wisconsin 2012 recall   Wikipedia county table. Not in the source.
  Oklahoma 2014 Senate    Beaver and Beckham swapped back (regular race only).
  Iowa 2014 governor      Union County from the Secretary of State precinct file.
Not built: Alaska 2014 (Senate and governor). The state reports by precinct and House district, not borough; the
2016+ borough figures come from precinct files that do not exist for 2014. Same gap as president 2008 and 2012.

County units are today's: Shannon SD (46113) is Oglala Lakota (46102); Bedford city VA (51515) is in Bedford County
(51019); Kalawao HI reports with Maui and has no row.

Every race is summed and compared with the statewide row in senate_past_results.csv / governor_past_results.csv.

Usage: python3 scripts/project2012/build-county-senate-governor.py --report | --write
"""
import argparse, collections, csv, os, re, unicodedata

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DE = os.path.join(REPO, "data-entry")
SRC = os.path.join(DE, "county_sg_2012_2015")
REMAP = {"46113": "46102", "51515": "51019"}
DROP = {"15005"}
# (office, year, state, special) -> (file, how it is keyed)
PATCHES = {
    ("S", 2012, "ME", False): "wikipedia_me_2012_senate.csv",
    ("S", 2014, "KS", False): "wikipedia_ks_2014_senate.csv",
    ("G", 2012, "WI", False): "wikipedia_wi_2012_recall.csv",
    ("S", 2012, "MO", False): ("openelections_mo_2012.csv", "U.S. Senate"),
    ("G", 2012, "MO", False): ("openelections_mo_2012.csv", "Governor"),
}
MO_ALIAS = {"Kansas City": "Jackson", "St. Louis": "St. Louis County", "St. Louis City": "St. Louis City"}

num = lambda s: int(str(s or 0).replace(",", "") or 0)


def norm(name):
    name = unicodedata.normalize("NFKD", name.replace("ʻ", "").replace("’", "").replace("'", ""))
    name = "".join(c for c in name if not unicodedata.combining(c)).lower()
    return re.sub(r"[^a-z]", "", re.sub(r"\b(county|parish)\b", "", name))


def load_counties():
    by_fips, by_name = {}, collections.defaultdict(dict)
    for r in csv.DictReader(open(os.path.join(REPO, "data", "county_presidential_results_2008_2024.csv"), encoding="utf-8")):
        by_fips[r["county_id"]] = (r["state"], r["county_name"])
        by_name[r["state"]][norm(r["county_name"])] = r["county_id"]
    by_name["MO"][norm("St. Louis County")] = "29189"
    by_name["MO"][norm("St. Louis City")] = "29510"
    return by_fips, by_name


def statewide(filename):
    out = {}
    for r in csv.DictReader(open(os.path.join(DE, filename), encoding="utf-8")):
        y = int(r["year"])
        if 2012 <= y <= 2015:
            out[(y, r["state_abbr"], (r.get("type") or "") == "Special")] = (num(r["dem_votes"]), num(r["rep_votes"]), num(r["total_votes"]))
    return out


def main():
    ap = argparse.ArgumentParser()
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument("--report", action="store_true")
    g.add_argument("--write", action="store_true")
    args = ap.parse_args()
    by_fips, by_name = load_counties()
    truth = {"S": statewide("senate_past_results.csv"), "G": statewide("governor_past_results.csv")}

    # (office, year, state, special) -> fips -> [dem, rep, total]
    races = collections.defaultdict(lambda: collections.defaultdict(lambda: [0, 0, 0]))
    for r in csv.DictReader(open(os.path.join(SRC, "algara_amlani.csv"), encoding="utf-8")):
        if r["fips"] in DROP:
            continue
        key = (r["office"], int(r["year"]), r["state"], r["election_type"] == "S")
        if key in PATCHES:
            continue
        cell = races[key][REMAP.get(r["fips"], r["fips"])]
        for i, f in enumerate(("dem", "rep", "total")):
            cell[i] += num(r[f])

    # Single county rows the source has wrong, found by comparing each county's turnout across races.
    #   Oklahoma 2014 Senate (regular): Beaver and Beckham carry each other's figures.
    #   Iowa 2014 governor, Union County: the source has 2,083 votes against 4,279 for Senate the same day; the
    #     Secretary of State precinct file (OpenElections) gave Hatch 1,120, Branstad 2,776 of 4,124, which put the
    #     counties 551 / 1,379 over the certified statewide total. The 2026-12-18 audit read the official county canvass
    #     (sos.iowa.gov govcanvsummary.pdf): Hatch 569, Branstad 1,397 of 2,098 (under/over included). That canvass
    #     appears to leave out Union's absentee ballots (3 against ~2,100 in other contests), but it is what the
    #     certified statewide figure contains, and with it the counties add up to it exactly.
    #   Vermont 2012 Senate (2026-12-18 audit, against the town results in the state election archive): Chittenden
    #     Sanders 55,615 is 55,115; Caledonia MacGovern 4,158 is 3,858. Washington Sanders 21,502 includes 705 Moretown
    #     votes the certified statewide total (207,848) leaves out; 20,797 here so the counties add up to it.
    ok = races[("S", 2014, "OK", False)]
    ok["40007"], ok["40009"] = ok["40009"], ok["40007"]
    races[("G", 2014, "IA", False)]["19175"] = [569, 1397, 2098]
    vt = races[("S", 2012, "VT", False)]
    if vt:
        vt["50007"] = [55115, vt["50007"][1], vt["50007"][2] - 500]
        vt["50005"] = [vt["50005"][0], 3858, vt["50005"][2] - 300]
        vt["50023"] = [20797, vt["50023"][1], vt["50023"][2] - 705]

    problems = []
    for key, spec in PATCHES.items():
        st = key[2]
        if isinstance(spec, tuple):
            for r in csv.DictReader(open(os.path.join(SRC, spec[0]), encoding="utf-8")):
                if r["office"] != spec[1]:
                    continue
                fips = by_name[st].get(norm(MO_ALIAS.get(r["county"], r["county"])))
                if not fips:
                    problems.append(f"{key}: county {r['county']!r} not matched")
                    continue
                cell = races[key][fips]
                v = num(r["votes"])
                cell[0 if r["party"] == "DEM" else 1 if r["party"] == "REP" else 2] += v
                if r["party"] in ("DEM", "REP"):
                    cell[2] += v
        else:
            for r in csv.DictReader(open(os.path.join(SRC, spec), encoding="utf-8")):
                fips = by_name[st].get(norm(r["county"]))
                if not fips:
                    problems.append(f"{key}: county {r['county']!r} not matched")
                    continue
                races[key][fips] = [num(r["dem"]), num(r["rep"]), num(r["total"])]

    per_state = collections.Counter(s for s, _ in by_fips.values())
    files = collections.defaultdict(list)
    print(f"{'race':24s} {'counties':>9s} {'D diff':>8s} {'R diff':>8s} {'total diff':>11s}")
    for key in sorted(races, key=lambda k: (k[1], k[0], k[3], k[2])):
        office, year, st, special = key
        cells = races[key]
        d, rp, t = (sum(c[i] for c in cells.values()) for i in range(3))
        ref = truth[office].get((year, st, special)) or truth[office].get((year, st, not special))
        label = f"{year} {'Senate' if office == 'S' else 'Governor'}{' special' if special else ''} {st}"
        if not ref:
            problems.append(f"{label}: no statewide row")
            continue
        dd, dr, dt = d - ref[0], rp - ref[1], t - ref[2]
        flag = ""
        if abs(dd) > max(500, 0.01 * ref[2]) or abs(dr) > max(500, 0.01 * ref[2]):
            flag = "  PARTY TOTALS OFF"
        elif abs(dt) > 0.02 * ref[2]:
            flag = "  total differs (blank ballots or write-ins counted on one side only)"
        if len(cells) != per_state[st] - (1 if st == "HI" else 0):
            flag += f"  {len(cells)} of {per_state[st]} counties"
        if flag or dd or dr:
            print(f"{label:24s} {len(cells):9d} {dd:8d} {dr:8d} {dt:11d}{flag}")
        if "PARTY" in flag:
            problems.append(label + flag)
        name = f"county_{'senate' if office == 'S' else 'governor'}{'_special' if special else ''}_results_{year}.csv"
        for fips in sorted(cells):
            dem, rep, total = cells[fips]
            total = max(total, dem + rep)
            files[(name, year)].append([st, by_fips[fips][1], fips, dem, rep, total - dem - rep, total])
    for (y, st, sp), _ in sorted((k, v) for off in truth for k, v in truth[off].items()):
        pass
    for office in ("S", "G"):
        for (y, st, sp) in sorted(truth[office]):
            if (office, y, st, sp) not in races:
                print(f"NOT BUILT: {y} {'Senate' if office == 'S' else 'Governor'}{' special' if sp else ''} {st}")
    for p in problems:
        print("CHECK:", p)
    for (name, year), rows in sorted(files.items()):
        rows.sort(key=lambda r: (r[0], r[2]))
        print(f"{name}: {len(rows)} rows, {len({r[0] for r in rows})} states")
        if args.write:
            with open(os.path.join(DE, name), "w", newline="", encoding="utf-8") as fh:
                w = csv.writer(fh, lineterminator="\n")
                w.writerow(["state", "county_name", "county_id", f"dem_{year}", f"gop_{year}", f"oth_{year}", f"total_{year}"])
                w.writerows(rows)


if __name__ == "__main__":
    main()
