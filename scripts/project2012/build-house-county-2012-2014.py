#!/usr/bin/env python3
"""Project 2012, Phase 2: U.S. House results by district and county, 2012 and 2014.

House results come keyed by the district lines of the time, so a county split between districts gets one row per
district straight from the source; nothing is apportioned.

Every published file set for a state-year (OpenElections county file, statewide precinct file, per-county precinct
files, and the state canvass conversions in data-entry/house_county_2012_2014/) is rolled up to (district, county).
Each DISTRICT is checked against its certified total in house_past_results.csv, its counties against the Census
113th Congress county list, and each whole county against its 2012 presidential turnout; a district takes the best
set. A one-county district with no clean set takes its certified total.

--write produces
  data-entry/house_district_county_results_2012_2014.csv   one row per district and county, certified slots
  data-entry/county_house_results_{2012,2014}.csv          one row per county, true party, 2016+ layout
The district-by-county rows stay out of house_district_county_results.csv (read by the model) until Phase 3.
Not built: Alaska (no borough returns).

Usage: OE_CACHE=/path python3 scripts/project2012/build-house-county-2012-2014.py --report [ST ...] | --write
"""
import argparse, collections, csv, glob, importlib.util, io, os, re, sys

csv.field_size_limit(10**9)
REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DE = os.path.join(REPO, "data-entry")
CACHE = os.environ.get("OE_CACHE", "/private/tmp/claude-501/s/799676698687/scratchpad/p2/oe")
YEARS = (2012, 2014)
STATE_FILES = os.path.join(DE, "house_county_2012_2014")  # scripts/project2012/convert-house-county-sources.py
LEVELS = {"precinct", "county", "town", "municipal", "ward", "house", "county-level", "precinct-level_unofficial", "mccook_precinct"}


def load(name):
    spec = importlib.util.spec_from_file_location(name.replace("-", "_").replace(".py", ""), os.path.join(REPO, "scripts", name))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


wp = load("scrape-county-house-2024.py")
bl = load("build-house-district-county-results.py")
HOUSE_RE = re.compile(r"^(u\.?\s?s\.?\s*(house|rep|congress)|united states (house|rep)|congress|us house|representative in congress|rep(resentative)? to congress|representative$|house$|us rep)", re.I)
NOT_HOUSE_RE = re.compile(r"\bstate (house|rep|senat|assembl|legislat)|^state\b|general assembly|delegate|senat|legislat", re.I)
NON_CAND = {s.upper() for s in bl.NON_CANDIDATE_LABELS} | {"TOTAL", "TOTALS", "TOTAL VOTES", "REGISTERED VOTERS", "BALLOTS CAST", "OVER VOTES", "UNDER VOTES", "TIMES COUNTED", "BLANKS", "BLANK VOTES", "TIMES BLANK VOTED", "TIMES OVER VOTED", "NUMBER OF UNDER VOTES", "TOTAL VOTES CAST", "NO VOTE", "BLANK VOTES/SCATTERINGS", "UNCERTIFIED"}
TOTAL_PRECINCT_RE = re.compile(r"^(grand )?totals?$|^county ?(wide )?totals?$|total$", re.I)
# County labels as the files spell them -> the name in the site's county list. Keyed (state or "*", lowercased label).
COUNTY_ALIAS = {
    ("AL", "radolph"): "Randolph", ("AL", "st"): "St. Clair", ("IN", "laport"): "LaPorte", ("MI", "gd. traverse"): "Grand Traverse",
    ("NY", "genessee"): "Genesee", ("SD", "shannon"): "Oglala Lakota", ("MO", "st. louis"): "St. Louis County", ("MO", "kansas city"): "Jackson",
    ("MT", "lewis & clark"): "Lewis and Clark", ("HI", "city & county of honolulu"): "Honolulu",
}
# A source row filed under the wrong county, found because the county lies outside the district: (year, state,
# district, county as filed) -> the county it is. New Mexico 2012: "San Juan" in NM-01 is Sandoval. Texas 2014: the
# county file swaps El Paso and Ellis in three districts.
# New Mexico 2012 rotates three county labels in its district 1 and 3 rows (San Juan's votes sit under San Miguel,
# San Miguel's under Sandoval, Sandoval's under San Juan); each is put back where its turnout fits.
ROW_FIX = {(2012, "NM", 1, "35045"): "35043", (2012, "NM", 3, "35047"): "35045", (2012, "NM", 3, "35043"): "35047", (2012, "NM", 3, "35045"): "35043",
           (2014, "TX", 6, "48141"): "48139", (2014, "TX", 16, "48139"): "48141", (2014, "TX", 23, "48139"): "48141"}
FIPS_OVERRIDE = {("MO", "st. louis county"): "29189", ("MO", "st. louis city"): "29510",
                 ("VA", "fairfax county"): "51059", ("VA", "fairfax city"): "51600", ("VA", "franklin county"): "51067", ("VA", "franklin city"): "51620",
                 ("VA", "richmond county"): "51159", ("VA", "richmond city"): "51760", ("VA", "roanoke county"): "51161", ("VA", "roanoke city"): "51770"}
# Candidates of another contest filed under these districts: the one-month short term for the old Washington 1st
# (Koster v. DelBene, November 2012) is listed under the new districts its territory fell in.
OTHER_CONTEST = {(2012, "WA"): (lambda d, cand: d != 1 and cand in ("John Koster", "Suzan DelBene"))}
# County rows changed after a district is checked, where the certified figure itself is known to be off.
#   Kansas 2012, Wilson County: the state canvass counts every Wilson precinct twice in every contest (president
#     5,650 for Romney against 2,825 in the county's own return); the county row is halved, so the rows of the
#     2nd district sum to less than its certified total by Wilson's share.
#   Texas 2014, Delta County: the state canvass shows 0 votes in the 4th district; the county's precinct return
#     has 1,028 for Ratcliffe, who was unopposed.
ADJUST = {(2012, "KS", 2, "20205"): "halve", (2014, "TX", 4, "48119"): (0, 1028, 0, 0, 1028, 0)}
DROP_COUNTY = {("ME", "uoc"), ("ME", "uocava")}


def county_label(st, raw):
    raw = re.sub(r"\s+", " ", raw).strip()
    key = (st, raw.lower())
    if key in DROP_COUNTY:
        return None
    if key in COUNTY_ALIAS:
        return COUNTY_ALIAS[key]
    if key in FIPS_OVERRIDE:
        return raw
    raw = re.sub(r"^county of ", "", raw, flags=re.I)
    raw = re.sub(r" (county|parish)$", "", raw, flags=re.I)
    raw = re.sub(r"^(st|saint|ste) ", lambda m: "Ste. " if m.group(1).lower() == "ste" else "St. ", raw, flags=re.I)
    return raw


def party_of(raw):
    p = (raw or "").strip().upper()
    if p in ("D", "DEM", "DFL", "DEMOCRAT", "DEMOCRATIC", "DEMOCRATIC PARTY", "DEMOCRATIC-FARMER-LABOR", "DEMOCRATIC-NPL", "DEM-NPL", "DNL"):
        return "D"
    if p in ("R", "REP", "GOP", "REPUBLICAN", "REPUBLICAN PARTY"):
        return "R"
    return ""


def to_int(v):
    v = (v or "").strip().replace(",", "")
    try:
        return int(float(v)) if v not in ("", "-", "*") else None
    except ValueError:
        return None


def district_of(raw, at_large):
    m = re.search(r"\d+", raw or "")
    if m:
        return int(m.group())
    return 1 if at_large else None


def file_sets(st, year):
    """{set label: [paths]} for one state-year."""
    sets = collections.defaultdict(list)
    for path in sorted(glob.glob(os.path.join(STATE_FILES, f"{st.lower()}_{year}*.csv"))):
        sets["state file"].append((path, None))
    for path in sorted(glob.glob(os.path.join(CACHE, st.lower(), f"{year}*__{st.lower()}__general*.csv"))):
        tail = os.path.basename(path)[:-4].split("__general", 1)[1].strip("_")
        parts = [p for p in tail.split("__") if p]
        if len(parts) >= 2 and parts[0].lower() not in LEVELS:
            sets["per-county " + parts[-1]].append((path, parts[0].replace("_", " ")))
        else:
            sets[(tail or "county") + ("" if os.path.basename(path)[4:8] in ("1106", "1104") else " runoff")].append((path, None))
    return sets


def rollup(paths, st, year, past):
    """{variant: {district: {county: {(candidate, party): votes}}}}. Variants cope with files that carry a total row
    beside the precinct rows: "all" rows, "detail" (total rows left out), "totals" (only them)."""
    at_large = sum(1 for k in past if k[0] == year and k[1] == st) == 1
    new = lambda: collections.defaultdict(lambda: collections.defaultdict(collections.Counter))
    out = {"all": new(), "detail": new(), "totals": new()}
    for path, slug in paths:
        with open(path, newline="", encoding="utf-8-sig", errors="replace") as fh:
            text = fh.read().replace("\r\n", "\n").replace("\r", "\n")
        reader = csv.DictReader(io.StringIO(text))
        cols = {(c or "").lower().strip(): c for c in (reader.fieldnames or [])}
        state_file = os.path.dirname(path) == STATE_FILES  # already House only, one layout
        if ("office" not in cols and not state_file) or "candidate" not in cols:
            continue
        vote_cols = [cols[c] for c in ("votes",) if c in cols] or [cols[c] for c in ("total_votes", "total") if c in cols][:1] \
            or [c for k, c in cols.items() if k.endswith("_votes") or k in ("election_day", "early_voting", "absentee", "provisional")]
        if not vote_cols:
            continue
        ccol = cols.get("county") or cols.get("parish")
        for row in reader:
            office = "" if state_file else (row.get(cols["office"]) or "").strip()
            if not state_file and (not HOUSE_RE.search(office) or NOT_HOUSE_RE.search(office)):
                continue
            cand = re.sub(r"\s+", " ", (row.get(cols["candidate"]) or "")).strip()
            if not cand or cand.upper() in NON_CAND:
                continue
            raw_county = (row.get(ccol) or "").strip() if ccol else ""
            if not raw_county and "town" in cols:
                raw_county = TOWN_COUNTY.get((st, norm_town(row.get(cols["town"]) or "")), "")
            raw_county = raw_county or (slug or "")
            if not raw_county or raw_county.upper() in ("TOTAL", "TOTALS", "STATEWIDE", "STATE TOTALS"):
                continue
            county = county_label(st, raw_county)
            if county is None:
                continue
            d = district_of(row.get(cols["district"]) if "district" in cols else "", False) or district_of(office, at_large)
            if d is None or (year, st, d) not in past:
                continue
            v = sum(to_int(row.get(c)) or 0 for c in vote_cols)
            if not v or ((year, st) in OTHER_CONTEST and OTHER_CONTEST[(year, st)](d, cand)):
                continue
            key = (cand, party_of(row.get(cols["party"]) if "party" in cols else ""))
            out["all"][d][county][key] += v
            pcol = next((cols[c] for c in ("precinct", "election_district") if c in cols), None)
            precinct = (row.get(pcol) or "").strip() if pcol else ""
            out["totals" if TOTAL_PRECINCT_RE.search(precinct) else "detail"][d][county][key] += v
    return out


CD_COUNTIES = collections.defaultdict(set)
AT_LARGE = {"AK", "DE", "MT", "ND", "SD", "VT", "WY"}
COUNTY_CDS = collections.defaultdict(set)
PRES_2012 = {}
# Counties with no return in any source found (district kept, these counties flagged missing). Columbia, Ouachita and
# Union, Arkansas 2012, absent from the state's results system, were found 2026-12-17 in the Secretary of State's
# "Voices" 2012 report (p. 24) and added to house_county_2012_2014/ar_2012.csv; AR-04 now reconciles exactly.
PARTIAL = {}


def load_cd_counties():
    """(state, district) -> county FIPS set on the 2012-2020 map as first drawn (Census 113th Congress relationship file)."""
    by_fips = {v: k for k, v in bl.STATE_TO_FIPS.items()}
    for line in open(os.path.join(DE, "county_sg_2012_2015", "census_cd113_counties.txt"), encoding="latin-1").read().split("\n")[2:]:
        p = line.strip().split(",")
        if len(p) == 3 and p[0] in by_fips:
            fips = {"46113": "46102", "51515": "51019", "02270": "02158"}.get(p[0] + p[1], p[0] + p[1])
            CD_COUNTIES[(by_fips[p[0]], max(1, int(p[2])))].add(fips)
            COUNTY_CDS[fips].add(max(1, int(p[2])))
    for r in csv.DictReader(open(os.path.join(REPO, "data", "county_presidential_results_2008_2024.csv"), encoding="utf-8")):
        PRES_2012[r["county_id"]] = int(float(r.get("total_2012") or 0))
        if r["state"] in AT_LARGE:  # the relationship file leaves out the one-district states
            CD_COUNTIES[(r["state"], 1)].add(r["county_id"])
            COUNTY_CDS[r["county_id"]].add(1)


TOWN_COUNTY = {}
norm_town = lambda t: re.sub(r"[^a-z]", "", t.lower())


def load_towns():
    """(state, town) -> county name for the states that report by town, from data-entry/county_sg_2012_2015/new_england_towns.csv."""
    path = os.path.join(DE, "county_sg_2012_2015", "new_england_towns.csv")
    if os.path.exists(path):
        for r in csv.DictReader(open(path, encoding="utf-8")):
            TOWN_COUNTY[(r["state"], norm_town(r["town"]))] = r["county"]


def judge(st, year, d, counties, past, fips_map, halve=False):
    """(status, rows, note) for one district from one file set."""
    p = past[(year, st, d)]
    same_party = bool(bl.TRUE_PARTY_RE.search(p["dem_candidate"]) or bl.TRUE_PARTY_RE.search(p["rep_candidate"]))
    slot, true = {}, {}
    totals = collections.Counter()
    for cands in counties.values():
        for key, votes in cands.items():
            totals[key] += votes
    for key in totals:
        slot[key], true[key] = bl.bucket_for(key[0], p, {}, st)
    # A name the matcher could not place: fall back on the party column, for a slot nobody filled by name.
    if not same_party:
        for want, party, has in (("dem", "D", p["dem_candidate"].strip()), ("gop", "R", p["rep_candidate"].strip())):
            if has and want not in slot.values():
                pool = [k for k in totals if slot[k] == "oth" and k[1] == party]
                if pool:
                    top = max(pool, key=lambda k: totals[k])
                    for k in pool:
                        if k[0] == top[0]:
                            slot[k] = true[k] = want
    rows, unmatched = [], []
    for county, cands in counties.items():
        fips = FIPS_OVERRIDE.get((st, county.lower())) or wp.resolve_fips(fips_map, county)
        if not fips and (st, norm_town(county)) in TOWN_COUNTY:
            fips = wp.resolve_fips(fips_map, TOWN_COUNTY[(st, norm_town(county))])
        if not fips:
            unmatched.append(county)
            continue
        v, t = collections.Counter(), collections.Counter()
        for key, votes in cands.items():
            v[slot[key]] += votes // 2 if halve else votes
            t[true[key]] += votes // 2 if halve else votes
        rows.append([year, st, d, fips, v["dem"], v["gop"], v["oth"], t["dem"], t["gop"], t["oth"]])
    merged = collections.defaultdict(lambda: [0] * 6)
    for r in rows:
        for i in range(6):
            merged[ROW_FIX.get((year, st, d, r[3]), r[3])][i] += r[4 + i]
    rows = [[year, st, d, f, *v] for f, v in sorted(merged.items())]
    want = (to_int(p["dem_votes"]) or 0, to_int(p["rep_votes"]) or 0)
    got = (sum(r[4] for r in rows), sum(r[5] for r in rows))
    total = max(1, to_int(p["total_votes"]) or sum(want))
    gap = max(abs(got[0] - want[0]), abs(got[1] - want[1]))
    status = "exact" if gap <= max(25, 0.005 * total) else "close" if gap <= 0.025 * total else "off"
    note = f"D {got[0]:,} vs {want[0]:,}, R {got[1]:,} vs {want[1]:,}"
    if unmatched:
        status, note = "off", note + f"; unmatched {unmatched[:4]}"
    members = CD_COUNTIES.get((st, d), set())
    outside = sorted({r[3] for r in rows} - members) if members else []
    if outside:
        status, note = "off", note + f"; counties outside the district: {outside[:5]}"
    # A district can add up while its counties do not (a file that labels one county's rows as another's, or
    # repeats one county). Two tests against things the district total cannot see.
    flags = []
    got_oth, want_oth = sum(r[6] for r in rows), max(0, (to_int(p["total_votes"]) or 0) - sum(want))
    if got_oth > want_oth + max(25, 0.01 * total):
        flags.append(f"other votes {got_oth:,} vs {want_oth:,}")
    contested = min(want) > 0.1 * total
    for r in rows:
        ref = PRES_2012.get(r[3], 0)
        if not ref or len(COUNTY_CDS.get(r[3], ())) != 1:
            continue
        ratio = sum(r[4:7]) / ref
        low, high = (0.75 if contested else 0.3, 1.03) if year == 2012 else (0.25 if contested else 0.1, 1.0)
        if not low <= ratio <= high:
            flags.append(f"{r[3]} has {sum(r[4:7]):,} House votes, {ref:,} for president in 2012")
    for f in members - {r[3] for r in rows}:
        if PRES_2012.get(f, 0) and len(COUNTY_CDS.get(f, ())) == 1:
            flags.append(f"{f} has no row")
    if flags and status != "off":
        note += "; SUSPECT " + "; ".join(flags[:4])
    return status, rows, note, flags


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--report", action="store_true")
    ap.add_argument("--write", action="store_true", help="write the district-by-county file and the two county files")
    ap.add_argument("states", nargs="*")
    args = ap.parse_args()
    past = {}
    for r in csv.DictReader(open(os.path.join(DE, "house_past_results.csv"), encoding="utf-8")):
        if int(r["year"]) in YEARS:
            past[(int(r["year"]), r["state_abbr"], int(r["district_name"].split("-")[1]))] = r
    pres_fips = wp.load_pres_fips()
    load_towns()
    load_cd_counties()
    states = [s.upper() for s in args.states] or sorted({k[1] for k in past})
    tally = collections.Counter()
    kept = {}
    for year in YEARS:
        for st in states:
            districts = sorted(k[2] for k in past if k[0] == year and k[1] == st)
            best = {}
            for label, paths in file_sets(st, year).items():
                rolls = rollup(paths, st, year, past)
                rolls["mixed"] = {d: {c: (rolls["totals"][d][c] if c in rolls["totals"].get(d, {}) else v) for c, v in cs.items()} for d, cs in rolls["all"].items()}
                for d in districts:
                    for variant, halve in (("all", False), ("detail", False), ("totals", False), ("mixed", False), ("all", True)):
                        roll = rolls[variant]
                        if d not in roll or (variant != "all" and roll[d] == rolls["all"][d]):
                            continue
                        status, rows, note, flags = judge(st, year, d, roll[d], past, pres_fips.get(st, {}), halve)
                        rank = ({"exact": 0, "close": 1, "off": 4}[status] + (2 if flags else 0), len(flags))
                        if d not in best or rank < best[d][0]:
                            best[d] = (rank, status, label + ("" if variant == "all" and not halve else f" ({'halved' if halve else variant})"), rows, note)
            for d in districts:
                p = past[(year, st, d)]
                want = (to_int(p["dem_votes"]) or 0, to_int(p["rep_votes"]) or 0, to_int(p["total_votes"]) or 0)
                members = CD_COUNTIES.get((st, d), set())
                if (year, st, d) in PARTIAL and d in best:
                    # The state's own system lacks these counties; keep the rest, flagged.
                    rows = [r for r in best[d][3] if r[3] not in PARTIAL[(year, st, d)]]
                    best[d] = ((1, 0), "partial", best[d][2], rows, best[d][4] + "; no county return for " + ", ".join(sorted(PARTIAL[(year, st, d)])))
                    continue
                if d in best and (best[d][1] == "exact" or (best[d][1] == "close" and len(members) != 1)):
                    continue
                if sum(want[:2]) <= 1:
                    best[d] = ((0, 0), "no vote", "certified", [], "no votes were cast (unopposed, not on the ballot)")
                elif len(members) == 1:
                    # The whole district is one county: its certified total is that county's row.
                    oth = max(0, want[2] - want[0] - want[1])
                    t = collections.Counter({"oth": oth})
                    t[bl.true_party_bucket(p["dem_candidate"], "dem")] += want[0]
                    t[bl.true_party_bucket(p["rep_candidate"], "gop")] += want[1]
                    best[d] = ((0, 0), "exact", "certified (one-county district)", [[year, st, d, next(iter(members)), want[0], want[1], oth, t["dem"], t["gop"], t["oth"]]], "")
            for d in districts:
                b = best.get(d)
                for (y, s_, d_, fips), how in ADJUST.items():
                    if (y, s_, d_) == (year, st, d) and b:
                        rows = [r for r in b[3] if r[3] != fips]
                        old = next((r for r in b[3] if r[3] == fips), None)
                        rows.append([year, st, d, fips, *([x // 2 for x in old[4:]] if how == "halve" else how)])
                        b = best[d] = (b[0], b[1], b[2] + " (adjusted)", sorted(rows), b[4].split("; SUSPECT")[0])
                kept[(year, st, d)] = b
            c = collections.Counter(best[d][1] if d in best else "none" for d in districts)
            tally.update({(year, k): v for k, v in c.items()})
            line = f"{year} {st}: {len(districts)} districts  " + "  ".join(f"{k} {v}" for k, v in sorted(c.items()))
            print(line)
            for d in districts:
                if d not in best:
                    continue
                if best[d][1] not in ("exact", "no vote") or "SUSPECT" in best[d][4]:
                    print(f"      {st}-{d:02d} {best[d][1]:5s} [{best[d][2]}] {best[d][4]}")
    print(dict(sorted(tally.items())))
    if args.write:
        if args.states:
            sys.exit("--write builds every state; drop the state list")
        write(kept)


def write(kept):
    """Three files. District by county keeps the certified slots (a same-party race shows its two
    candidates); the county files count true party, like 2016 on. A county is left out of its
    year's county file when any district that reaches it has no usable rows."""
    names = {}
    for src in ("county_house_results_2016.csv", "county_senate_results_2014.csv", "county_senate_results_2012.csv"):
        for r in csv.DictReader(open(os.path.join(DE, src), encoding="utf-8")):
            names.setdefault(r["county_id"], r["county_name"])
    geo = bl.load_geometry_pairs(2012)  # public/house-county-pieces/2012 (scripts/build-house-county-pieces.py 2012)
    out, short = [], collections.defaultdict(set)
    county = {y: collections.defaultdict(lambda: [0, 0, 0, set()]) for y in YEARS}
    for (year, st, d), b in sorted(kept.items()):
        members = CD_COUNTIES.get((st, d), set())
        if b is None or b[1] == "off":
            for f in members:
                short[year].add(f)
            continue
        short[year].update(PARTIAL.get((year, st, d), set()))
        if b[1] == "no vote":
            for f in members:
                county[year][f][3].add(d)
            continue
        label = b[2].split(" (")[0]
        source = "district" if label == "certified" else "canvass" if label == "state file" else "openelections" if label == "county" else "openelections-precinct"
        for fips in sorted(PARTIAL.get((year, st, d), ())):
            out.append([year, st, d, fips, names.get(fips, ""), 0, 0, 0, 0, source, "missing", "yes" if (fips, d) in geo else "no", "no", ""])
        for _y, _s, _d, fips, dem, gop, oth, tdem, tgop, toth in b[3]:
            out.append([year, st, d, fips, names.get(fips, ""), dem, gop, oth, dem + gop + oth, source, "close" if b[1] == "partial" else b[1],
                        "yes" if (fips, d) in geo else "no", "yes" if len(COUNTY_CDS.get(fips, ())) > 1 else "no", b[2]])
            c = county[year][fips]
            c[0] += tdem; c[1] += tgop; c[2] += toth; c[3].add(d)
        # A county the Census puts in the district but the source has no row for: no votes there.
        for f in members - {r[3] for r in b[3]}:
            county[year][f][3].add(d)
    path = os.path.join(DE, "house_district_county_results_2012_2014.csv")
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["year", "state", "district", "county_fips", "county_name", "dem", "gop", "oth", "total", "source", "status", "geometry", "split", "file_set"])
        w.writerows(out)
    print(f"wrote {path}: {len(out)} rows")
    by_fips = {v: k for k, v in bl.STATE_TO_FIPS.items()}
    for year in YEARS:
        rows = []
        for fips, (dem, gop, oth, ds) in sorted(county[year].items()):
            if fips in short[year] or fips[:2] not in by_fips or fips == "15005":  # Kalawao reports with Maui
                continue
            rows.append([by_fips[fips[:2]], names.get(fips, ""), fips, dem, gop, oth, dem + gop + oth, ";".join(str(x) for x in sorted(ds))])
        path = os.path.join(DE, f"county_house_results_{year}.csv")
        with open(path, "w", newline="", encoding="utf-8") as f:
            w = csv.writer(f)
            w.writerow(["state", "county_name", "county_id"] + [f"{k}_{year}" for k in ("dem", "gop", "oth", "total", "districts")])
            w.writerows(rows)
        left = collections.Counter(by_fips.get(f[:2], "?") for f in short[year])
        print(f"wrote {path}: {len(rows)} counties; left out {len(short[year])} ({dict(sorted(left.items()))})")


if __name__ == "__main__":
    main()
