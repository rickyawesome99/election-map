#!/usr/bin/env python3
"""The standard build: the only thing that writes data/standard/.

    npm run standard:build              build into .standard-work/build/, check, write the report
    npm run standard:build -- --accept  copy an accepted build into data/standard/ and log it
    npm run standard:build -- --only candidates,codes

Order of work: steps produce tables -> checks -> review report -> the user accepts -> data/standard/
and a line per changed file in changes.csv. A failed check that "stops the build" leaves
data/standard/ untouched and --accept refuses.

Steps so far (phase 1): codes, counties, districts, county_districts, candidates. The results
levels register their steps here as they are moved over (phases 2 to 5); each of those runs
adapters -> source choice (data/edits/sources.csv, preferred.csv) -> corrections
(data/edits/corrections.csv) before its checks.
"""
import collections
import csv
import datetime
import hashlib
import json
import os
import time
import re
import shutil
import sys

sys.path.insert(0, os.path.dirname(__file__))
import ids as I  # noqa: E402
import names as N  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
STD = os.path.join(ROOT, "data", "standard")
EDITS = os.path.join(ROOT, "data", "edits")
WORK = os.path.join(ROOT, ".standard-work")
PRECINCT_ACCEPT = os.path.join(WORK, "precinct-accept.json")  # written by the precinct step: what accepting the build does outside data/standard/
STAGE = os.path.join(WORK, "build")
CUR = os.path.join(WORK, "current")

CHECKS = []  # {"check", "level": "stop" | "list", "ok", "count", "examples"}


ITEMS = {}  # check -> every failing item in full (work file check_items.json, beside the staged build; not part of the standard)


EXPLAINED = None   # (check, item) -> cause: data/edits/explained.csv, the hand-written explanations
EXPLAINED_USED = set()
BY_RULE = collections.Counter()  # (check, rule) -> items a written rule explains (printed in the report)


def explained_rows():
    global EXPLAINED
    if EXPLAINED is None:
        path = os.path.join(EDITS, "explained.csv")
        EXPLAINED = {(r["check"], r["item"]): r for r in (read_csv(path) if os.path.exists(path) else [])}
    return EXPLAINED


def check(name, bad, stop=True, key=None):
    """One check. An item with a row in data/edits/explained.csv (same check, item = key(item), by default the
    item's text) is explained and left out."""
    bad = list(bad)
    ex = explained_rows()
    kept = []
    for b in bad:
        k = (name, key(b) if key else str(b))
        if k in ex:
            EXPLAINED_USED.add(k)
        else:
            kept.append(b)
    bad = kept
    if bad:
        ITEMS[name] = [str(b) for b in bad]
    CHECKS.append({"check": name, "level": "stop" if stop else "list", "ok": not bad, "count": len(bad), "examples": [str(b) for b in bad[:12]]})


def sum_gaps(level, sums, slot_sums, RR, within=0.0, sides_only=False):
    """Places against the race total, per race and deciding round. Returns (over, short): the gaps no rule explains.
    The rules (approved 2026-12-24): the Democratic and Republican figures agree and only other votes differ;
    the gap is under 0.1% of the race or 5 votes; `within` (converted precinct files: 0.01) of the race.
    `sides_only` (precincts, approved the same day): the size rules are applied to the Democratic and Republican
    gap alone, and a difference in other votes is explained."""
    over, short = [], []
    for (rid, rnd), v in sorted(sums.items()):
        rc = RR.race.get(rid)
        if not rc or rnd != rc["deciding_round"] or rc["total_votes"] == "":
            continue
        t = int(rc["total_votes"])
        if v == t:
            continue
        gap = abs(v - t)
        d, r = RR.side_sums(rid, rnd)
        have = slot_sums.get((rid, rnd))
        side_gap = abs(int(have[0]) - d) + abs(int(have[1]) - r) if have is not None else None
        if sides_only and side_gap is not None:
            gap = side_gap
        if side_gap == 0:
            BY_RULE[(level, "D and R agree; only other votes differ")] += 1
        elif gap <= 5 or gap < 0.001 * t:
            BY_RULE[(level, ("D and R within" if sides_only else "under") + " 0.1% of the race or 5 votes")] += 1
        elif within and gap < within * t:
            BY_RULE[(level, f"a converted file{', D and R' if sides_only else ''} within {within:.0%} of the race")] += 1
        elif v > t:
            over.append(f"{rid}: {level} {v:,}, race total {t:,} (+{v - t:,})")
        else:
            short.append(f"{rid}: {level} {v:,}, race total {t:,} (-{t - v:,})")
    return over, short


RACE_KEY = lambda item: str(item).split(":")[0]


def read_csv(path):
    with open(path, newline="", encoding="utf-8-sig") as f:
        return list(csv.DictReader(f))


def write_csv(rel, header, rows):
    path = os.path.join(STAGE, rel)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(header)
        w.writerows(rows)
    return len(rows)


R_SOURCE_TODAY = "site_files_2026-12"  # races.SOURCE_TODAY and county.SOURCE_COUNTY: the stand-in source


def race_files():
    """The working files the race tables are built from: the four past-results files."""
    import races as R
    return R.federal_files(ROOT)


def leg_files(std=None):
    import races as R
    import district as D
    maps = D.Maps(read_csv(os.path.join(std or STAGE, "places", "districts.csv")))
    return R.stateleg_files(ROOT, maps.chamber_at, maps.latest)


_EXPORTED = False


def current(name):
    """The district source modules (data/*.ts), dumped by scripts/standard/export-current.ts. The dump is
    made again at the start of every build, so it is never older than the modules. It holds no results
    and no people."""
    global _EXPORTED
    if not _EXPORTED:
        import subprocess
        done = subprocess.run(["npx", "tsx", "--conditions=react-server", "scripts/standard/export-current.ts"], cwd=ROOT, capture_output=True, text=True)
        if done.returncode:
            sys.exit("scripts/standard/export-current.ts failed:\n" + done.stderr[-2000:])
        _EXPORTED = True
    return json.load(open(os.path.join(CUR, name)))


def leg_past(d):
    """For each past legislative election on a superseded map: the districts its results file reports and the
    winners in each. Read from data-entry/state-leg-results/; the map year comes from the district modules."""
    map_year = {(x["abbr"], x["chamber"], x["year"]): x["mapYear"] for x in d["legMapYears"]}
    folder = os.path.join(ROOT, "data-entry", "state-leg-results")
    out = []
    for f in sorted(os.listdir(folder)):
        m = re.fullmatch(r"([A-Z]{2})-(\d{4})\.json", f)
        if not m:
            continue
        st, year = m.group(1), int(m.group(2))
        for chamber, block in json.load(open(os.path.join(folder, f), encoding="utf-8")).items():
            out.append({"abbr": st, "year": year, "chamber": chamber, "mapYear": map_year.get((st, chamber, year)),
                        "districts": {k: {"winners": sum(1 for c in (v.get("candidates") or []) if c.get("winner"))} for k, v in (block.get("districts") or {}).items()}})
    return out


def candidate_years(totals_dir):
    """candidate id -> the years the person has a row in the race totals."""
    years = collections.defaultdict(set)
    if os.path.isdir(totals_dir):
        for f in sorted(os.listdir(totals_dir)):
            if re.fullmatch(r"\d{4}\.csv", f):
                for r in read_csv(os.path.join(totals_dir, f)):
                    if r["candidate_id"]:
                        years[r["candidate_id"]].add(int(f[:4]))
    return years


# ── codes ────────────────────────────────────────────────────────────────────
def step_codes():
    rows = []
    add = lambda kind, code, label, state="", note="": rows.append((kind, code, state, label, note))
    for code, label in [("president", "President"), ("senate", "U.S. Senate"), ("governor", "Governor"), ("house", "U.S. House"),
                        ("state_house", "State House"), ("state_senate", "State Senate")]:
        add("office", code, label)
    add("office_name", "state_senate", "Legislature", "NE", "one chamber, nonpartisan ballot")
    # Statewide offices below governor: one code per office, and each state's own name for it.
    offices = collections.defaultdict(set)
    for r in read_csv(os.path.join(ROOT, "data-entry", "statewide", "statewide_races.csv")):
        office = re.sub(r"\s*\(abolished[^)]*\)", "", r["office"])  # as races_more._sw_office reads it
        offices[I.office_code(office)].add((r["state"], office))
    generic = {"treasurer": "Treasurer", "auditor": "Auditor", "secretary_of_state": "Secretary of State", "insurance_commissioner": "Insurance Commissioner",
               "agriculture_commissioner": "Agriculture Commissioner", "comptroller": "Comptroller", "superintendent": "Superintendent of Public Instruction",
               "land_commissioner": "Land Commissioner", "labor_commissioner": "Labor Commissioner", "public_service_commission": "Public Service Commission",
               "university_regent": "University Regent", "board_of_education": "State Board of Education"}
    clash = []
    for code in sorted(offices):
        names_ = sorted({n for _, n in offices[code]})
        add("office", code, generic.get(code, names_[0]), note="statewide office")
        per_state = collections.defaultdict(set)
        for st, n in offices[code]:
            per_state[st].add(n)
        for st in sorted(per_state):
            if len(per_state[st]) > 1:
                clash.append((code, st, sorted(per_state[st])))
            add("office_name", code, sorted(per_state[st])[0], st)
    check("one office name per office code in a state", clash)
    for code, label, note in [("D", "Democratic", ""), ("R", "Republican", ""), ("I", "Independent", "no party"), ("L", "Libertarian", ""),
                              ("G", "Green", ""), ("O", "Other", "any other party; the party as printed is in party_label"),
                              ("W", "Write-in", "a write-in line or a named write-in candidate; never a side")]:
        add("party", code, label, note=note)
    for code, label in [("D", "Democratic side"), ("R", "Republican side"), ("O", "neither side")]:
        add("slot", code, label)
    for code, label in [("regular", "Regular election"), ("special", "Special election"), ("recall", "Recall"), ("retention", "Retention vote")]:
        add("type", code, label)
    for code, label in [("general", "General election"), ("runoff", "Runoff"), ("primary", "Primary"), ("rcv_first", "Ranked choice, first round"),
                        ("rcv_final", "Ranked choice, final round"), ("first_round", "First count of a legislative general election decided by runoff"),
                        ("question", "Recall question (yes/no)"), ("replacement", "Recall replacement contest")]:
        add("round", code, label)
    for code, label in [("contested", "Contested"), ("uncontested", "One candidate"), ("no_count", "Filled without a published count")]:
        add("status", code, label)
    for code, label in [("total", "All votes"), ("election_day", "Election day"), ("early", "Early in person"), ("absentee", "Absentee or mail"), ("provisional", "Provisional")]:
        add("mode", code, label)
    for rank, (code, label) in enumerate([("state_certified", "State, certified"), ("county_official", "County, official"), ("state_unofficial", "State, unofficial"),
                                          ("compiled", "Compiled by a third party"), ("press", "Press or encyclopedia")], 1):
        add("source_kind", code, label, note=f"rank {rank}")
    # A state's name as the House past-results file writes it, and its FIPS code as the note.
    state_names = {r["state_abbr"]: r["state_name"] for r in read_csv(os.path.join(ROOT, "data-entry", "house_past_results.csv"))}
    state_names.setdefault("DC", "District of Columbia")
    fips_of = {v: k for k, v in FIPS_STATE.items()}
    for st in I.STATES:
        add("state", st, state_names.get(st, ""), note=f"FIPS {fips_of[st]}" if st in fips_of else "")
    add("state", "US", "United States", note="national rows in aggregates")
    keys = collections.Counter((r[0], r[1], r[2]) for r in rows)
    check("codes are unique", [k for k, c in keys.items() if c > 1])
    write_csv("codes.csv", ["kind", "code", "state", "label", "note"], sorted(rows))
    return {"codes.csv": len(rows)}


# ── counties ─────────────────────────────────────────────────────────────────
CITY_FIPS = {"24510", "29510", "32510"}  # Baltimore city, St. Louis city, Carson City


def county_kind(state, fips):
    if state == "LA":
        return "parish"
    if state == "AK":
        return "borough"  # boroughs and census areas, one fixed set
    if state == "DC":
        return "district"
    if (state == "VA" and int(fips[2:]) >= 500) or fips in CITY_FIPS:
        return "city"
    return "county"


def step_counties():
    src = read_csv(os.path.join(ROOT, "data", "county_template.csv"))
    rows = sorted((r["county_id"], r["state"], r["county_name"], county_kind(r["state"], r["county_id"])) for r in src)
    check("county ids are five digits and unique", [r[0] for r in rows if not (len(r[0]) == 5 and r[0].isdigit())] + [k for k, c in collections.Counter(r[0] for r in rows).items() if c > 1])
    check("county states are known", [r for r in rows if r[1] not in I.STATES])
    check("Connecticut has its eight old counties", [] if sum(1 for r in rows if r[1] == "CT") == 8 else ["CT count"])
    write_csv("places/counties.csv", ["county_id", "state", "name", "kind"], rows)
    return {"places/counties.csv": len(rows)}


# ── districts ────────────────────────────────────────────────────────────────
# Congressional seats under the 2010 census where they differ from today's (2020 census) count.
HOUSE_SEATS_2010 = {"TX": 36, "CO": 7, "FL": 27, "MT": 1, "NC": 13, "OR": 5, "CA": 53, "IL": 18, "MI": 14, "NY": 27, "OH": 16, "PA": 18, "WV": 3}
# Redraws before 2022 that data/forecastData.ts houseDistrictInfo does not record
# (lib/congressionalDistricts.ts: "FL/NC/VA all redrew for 2016").
HOUSE_REDRAWS_EXTRA = {"VA": [2016]}
FIPS_STATE = {"01": "AL", "02": "AK", "04": "AZ", "05": "AR", "06": "CA", "08": "CO", "09": "CT", "10": "DE", "11": "DC", "12": "FL", "13": "GA", "15": "HI", "16": "ID", "17": "IL", "18": "IN", "19": "IA", "20": "KS", "21": "KY", "22": "LA", "23": "ME", "24": "MD", "25": "MA", "26": "MI", "27": "MN", "28": "MS", "29": "MO", "30": "MT", "31": "NE", "32": "NV", "33": "NH", "34": "NJ", "35": "NM", "36": "NY", "37": "NC", "38": "ND", "39": "OH", "40": "OK", "41": "OR", "42": "PA", "44": "RI", "45": "SC", "46": "SD", "47": "TN", "48": "TX", "49": "UT", "50": "VT", "51": "VA", "53": "WA", "54": "WV", "55": "WI", "56": "WY"}
FIRST_YEAR = 2012  # the standard's first election year; a map in use then is labelled 2012


def house_maps(d):
    """state -> sorted map years (first election on the lines), and today's seat count."""
    seats = collections.Counter()
    for r in d["house"]["current"]:
        seats[r["name"][:2]] += 1
    years = collections.defaultdict(lambda: {FIRST_YEAR})
    for did, ys in d["house"]["boundaryYears"].items():
        st = FIPS_STATE[did[:2]]
        years[st] |= {y for y in ys if y > FIRST_YEAR}
    for st, ys in HOUSE_REDRAWS_EXTRA.items():
        years[st] |= set(ys)
    return {st: sorted(years[st]) for st in seats}, seats


def step_districts():
    d = current("districts.json")
    rows, notes = [], []
    # Congressional
    maps, seats_now = house_maps(d)
    for st in sorted(maps):
        ys = maps[st]
        for i, y in enumerate(ys):
            n = seats_now[st] if y >= 2022 else HOUSE_SEATS_2010.get(st, seats_now[st])
            last = ys[i + 1] - 2 if i + 1 < len(ys) else ""
            for k in range(1, n + 1):
                rows.append((I.district_id(st, "house", k), y, st, "house", str(k), 1, y, last))
    house_rows = len(rows)
    # State legislative: each chamber's eras give the maps; districts come from today's list
    # (current map) and from the districts each past election reported (earlier maps).
    eras = collections.defaultdict(list)
    for e in d["legEras"]:
        eras[(e["abbr"], e["chamber"])].append(e)
    seats_gap = []
    by_chamber = collections.defaultdict(list)
    for x in d["legCurrent"]:
        by_chamber[(x["abbr"], x["chamber"])].append(x)
    for (abbr, chamber), lst in sorted(by_chamber.items()):
        es = sorted(eras.get((abbr, chamber), []), key=lambda e: e["firstYear"])
        if not es:
            notes.append(f"{abbr} {chamber}: no map eras on file; current map labelled {FIRST_YEAR}")
        cur = es[-1] if es else {"firstYear": FIRST_YEAR, "lastYear": None, "totalSeats": None}
        office = I.CHAMBER_OFFICE[chamber]
        total = 0
        for x in lst:
            seats = x["seats"] or x["incumbents"] or 1
            total += seats
            rows.append((I.district_id(abbr, office, x["number"]), cur["firstYear"], abbr, office, I.district_number(x["number"]), seats, cur["firstYear"], ""))
        if cur["totalSeats"] and total != cur["totalSeats"]:
            seats_gap.append(f"{abbr} {chamber} current map: districts carry {total} seats, chamber has {cur['totalSeats']}")
    past = collections.defaultdict(lambda: collections.defaultdict(int))  # (abbr, chamber, mapYear) -> key -> max winners
    for x in leg_past(d):
        if x["mapYear"] is None:
            continue
        for k, v in x["districts"].items():
            if k.strip().lower() == "statewide":
                continue  # votes the source could not place in a district
            m = past[(x["abbr"], x["chamber"], x["mapYear"])]
            m[k] = max(m[k], v["winners"])
    for (abbr, chamber, map_year), keys in sorted(past.items()):
        office = I.CHAMBER_OFFICE[chamber]
        era = next((e for e in eras.get((abbr, chamber), []) if e["firstYear"] == map_year), None)
        last = era["lastYear"] if era and era["lastYear"] else ""
        for k in sorted(keys):
            rows.append((I.district_id(abbr, office, k), map_year, abbr, office, I.district_number(k), keys[k] or "", map_year, last))
    # DC's delegate district: statewide races by district are filed under it.
    rows.append((I.district_id("DC", "house", 98), FIRST_YEAR, "DC", "house", "98", 1, FIRST_YEAR, ""))
    # A chamber with staggered terms: a map used for one election only saw half its seats vote, so the other half
    # is not among the districts that election reported. The by-district presidential files hold them; a district
    # they name is added to that map when the chamber has the same number on another map (a misspelt one is not).
    import district as D
    have = {(r[0], str(r[1])) for r in rows}
    numbers = {r[0] for r in rows}
    leg_maps = D.Maps([dict(district_id=r[0], map=str(r[1]), state=r[2], office=r[3], first_year=str(r[6]), last_year=str(r[7])) for r in rows])
    added = collections.Counter()
    for x in D._leg_records(ROOT):
        place, m = D._place_map(x, leg_maps)
        if m and (place, m) not in have and place in numbers:
            have.add((place, m))
            era = next((e for e in eras.get((x["st"], {v: k for k, v in I.CHAMBER_OFFICE.items()}[x["place_office"]]), []) if e["firstYear"] == int(m)), None)
            rows.append((place, int(m), x["st"], x["place_office"], I.district_number(x["num"]), "", int(m), era["lastYear"] if era and era["lastYear"] else ""))
            added[(x["st"], x["place_office"], m)] += 1
    for (st, office, m), k in sorted(added.items()):
        notes.append(f"{st} {office} map {m}: {k} districts added from the by-district presidential files (seats not up while the map was in use)")
    dup = [k for k, c in collections.Counter((r[0], r[1]) for r in rows).items() if c > 1]
    check("a district appears once on each map", dup)
    check("district states are known", [r for r in rows if r[2] not in I.STATES])
    check("current-map seats add up to the chamber's size", seats_gap)
    check("435 congressional districts on today's maps", [] if sum(1 for r in rows[:house_rows] if r[7] == "") == 435 else [sum(1 for r in rows[:house_rows] if r[7] == "")])
    write_csv("places/districts.csv", ["district_id", "map", "state", "office", "number", "seats", "first_year", "last_year"], sorted(rows, key=lambda r: (r[2], r[3], r[1], r[0])))
    return {"places/districts.csv": len(rows), "_notes": notes}


def step_county_districts():
    d = current("districts.json")
    maps, _ = house_maps(d)
    src = read_csv(os.path.join(ROOT, "data-entry", "county_district_shares_2026.csv"))
    rows = [(r["county_fips"], I.district_id(r["state"], "house", r["district"][2:]), maps[r["state"]][-1], r["share"]) for r in src]
    counties = {r["county_id"] for r in read_csv(os.path.join(STAGE, "places", "counties.csv"))}
    districts = {(r["district_id"], r["map"]) for r in read_csv(os.path.join(STAGE, "places", "districts.csv"))}
    check("county-district rows name a known county", sorted({r[0] for r in rows if r[0] not in counties}))
    check("county-district rows name a known district and map", sorted({(r[1], r[2]) for r in rows if (r[1], str(r[2])) not in districts}))
    tot = collections.defaultdict(float)
    for r in rows:
        tot[r[0]] += float(r[3])
    check("a county's shares add up to 1", [(c, round(t, 4)) for c, t in tot.items() if abs(t - 1) > 0.01])
    check("a county's shares add up to 1 within 0.002", [(c, round(t, 4)) for c, t in tot.items() if 0.002 < abs(t - 1) <= 0.01])
    check("every county is placed in a congressional district", sorted(counties - set(tot)))
    write_csv("places/county_districts.csv", ["county_id", "district_id", "map", "share"], sorted(rows))
    return {"places/county_districts.csv": len(rows)}


# ── candidates ───────────────────────────────────────────────────────────────
def step_candidates():
    names = read_csv(os.path.join(EDITS, "candidate_names.csv"))
    aliases = read_csv(os.path.join(EDITS, "candidate_aliases.csv"))
    std = collections.defaultdict(set)      # id -> standard names
    states = collections.defaultdict(set)
    shared_mark = set()
    lead = collections.defaultdict(set)     # (spelling, state) -> ids
    for r in names:
        cid = r["candidate_id"]
        if r["basis"].startswith("standard name"):
            std[cid].add(r["spelling"])
            if "shared name" in r["basis"]:
                shared_mark.add(cid)
        if r["state"]:
            states[cid].add(r["state"])
        if "shared spelling" not in r["basis"]:
            lead[(r["spelling"], r["state"])].add(cid)
    all_ids = {r["candidate_id"] for r in names}
    check("every candidate id has exactly one standard name", [(c, sorted(std.get(c, []))) for c in sorted(all_ids) if len(std.get(c, [])) != 1])
    check("a candidate id is the address form of a name", [c for c in all_ids if c != N.slug(c) or not c])
    check("one spelling in one state leads to one person", [(k, sorted(v)) for k, v in lead.items() if len(v) > 1])
    same = collections.defaultdict(set)
    for cid, ns in std.items():
        for n in ns:
            for st in (states[cid] or {""}):
                same[(N.safe_key(n), st)].add(cid)
    check("two people with one name in a state are marked as a shared name", [(k, sorted(v)) for k, v in same.items() if len(v) > 1 and not v <= shared_mark])
    check("an old address is not also a current id", [a["old_id"] for a in aliases if a["old_id"] in all_ids])
    check("an old address leads to a person on the list", [a for a in aliases if a["candidate_id"] not in all_ids])
    check("an old address leads to one person", [k for k, c in collections.Counter(a["old_id"] for a in aliases).items() if c > 1])
    # A person's first and last year are the years of their rows in the race totals. The races step writes
    # them again from the totals it builds; here they come from the totals already staged or accepted, so the
    # file is whole when this step runs alone. No name is matched on these years.
    staged_totals = os.path.join(STAGE, "totals")
    years = candidate_years(staged_totals if os.path.isdir(staged_totals) else os.path.join(STD, "totals"))
    rows = []
    for cid in sorted(all_ids):
        ys = years.get(cid, set())
        rows.append((cid, next(iter(std.get(cid, [""])), ""), " ".join(sorted(states[cid])), min(ys) if ys else "", max(ys) if ys else ""))
    write_csv("candidates.csv", ["candidate_id", "name", "states", "first_year", "last_year"], rows)
    write_csv("candidate_aliases.csv", ["old_id", "candidate_id", "since"], sorted((a["old_id"], a["candidate_id"], a["since"]) for a in aliases))
    # Every other spelling the sources use for a person, for the site to show the standard name in its place. A spelling
    # two people share in one state is left out: only the race tells them apart.
    spell = sorted((sp, st, next(iter(ids))) for (sp, st), ids in lead.items() if len(ids) == 1 and sp not in std[next(iter(ids))])
    write_csv("candidate_spellings.csv", ["spelling", "state", "candidate_id"], spell)
    # Party assignments name people on the list.
    pa_path = os.path.join(EDITS, "party_assignments.csv")
    if os.path.exists(pa_path):
        pa = read_csv(pa_path)
        check("party assignments name a person on the list", [r for r in pa if r["candidate_id"] not in all_ids])
        check("party assignments use a known party code", [r for r in pa if r["party"] not in "DRILGO" or len(r["party"]) != 1])
    return {"candidates.csv": len(rows), "candidate_aliases.csv": len(aliases), "candidate_spellings.csv": len(spell)}


# ── the hand-edited lists ────────────────────────────────────────────────────
EDIT_COLUMNS = {
    "sources.csv": ["source", "publisher", "kind", "state", "years", "url", "retrieved", "licence", "note"],
    "preferred.csv": ["level", "state", "year", "office", "source", "why"],
    "row_sources.csv": ["level", "office", "year", "type", "states", "districts", "round", "places", "source", "basis"],
    "corrections.csv": ["id", "date", "level", "race_id", "round", "place_id", "candidate", "source", "old", "new", "why", "evidence"],
    "candidate_names.csv": ["spelling", "state", "candidate_id", "basis", "evidence"],
    "candidate_aliases.csv": ["old_id", "candidate_id", "since"],
    "candidate_rulings.csv": ["state", "spelling_a", "spelling_b", "ruling", "evidence"],
    "party_assignments.csv": ["race_id", "candidate_id", "party", "basis", "evidence"],
    "candidate_in_race.csv": ["race_id", "name_as_filed", "candidate_id", "basis"],
    "slots.csv": ["race_id", "candidate_id", "slot", "basis"],
}
SOURCE_KINDS = ["state_certified", "county_official", "state_unofficial", "compiled", "press"]
LEVELS = ["race", "county", "district", "precinct"]


def step_edits():
    bad_cols = []
    for name, cols in EDIT_COLUMNS.items():
        path = os.path.join(EDITS, name)
        if not os.path.exists(path):
            bad_cols.append(f"{name} is missing")
            continue
        with open(path, newline="") as f:
            head = next(csv.reader(f), [])
        if head != cols:
            bad_cols.append(f"{name}: columns {head}")
    check("the hand-edited files have their columns", bad_cols)
    if bad_cols:
        return {}
    sources = read_csv(os.path.join(EDITS, "sources.csv"))
    known = {r["source"] for r in sources}
    check("sources are unique and have a known kind", [r["source"] for r in sources if r["kind"] not in SOURCE_KINDS] + [k for k, c in collections.Counter(r["source"] for r in sources).items() if c > 1])
    pref = read_csv(os.path.join(EDITS, "preferred.csv"))
    check("source-ranking exceptions name a known source and level", [r for r in pref if r["source"] not in known or r["level"] not in LEVELS + ["total"]])
    check("known-source lines name a source on the list", [r for r in read_csv(os.path.join(EDITS, "row_sources.csv")) if r["source"] not in known or r["level"] not in ("county", "total")])
    corr = read_csv(os.path.join(EDITS, "corrections.csv"))
    check("corrections name their evidence, source and old value", [r["id"] for r in corr if not (r["evidence"] and r["source"] and r["old"] != "" and r["why"])])
    check("corrections have unique ids", [k for k, c in collections.Counter(r["id"] for r in corr).items() if c > 1])
    # A by-district row's source is its file family and a precinct row's is its file's own label: both are matched
    # against the row when the correction is applied, not against the sources list.
    check("corrections name a known source and a level the build applies", [r["id"] for r in corr if r["level"] not in ("total", "county", "district", "precinct") or (r["level"] in ("total", "county") and r["source"] not in known)])
    rulings = read_csv(os.path.join(EDITS, "candidate_rulings.csv"))
    check("rulings say same or different", [r for r in rulings if r["ruling"] not in ("same", "different")])
    return {"sources": len(sources), "corrections": len(corr), "rulings": len(rulings)}


# ── races and totals ─────────────────────────────────────────────────────────
def step_races():
    import races as R
    cur = race_files()
    leg = leg_files()
    first_rounds = json.load(open(os.path.join(ROOT, "data", "firstRoundResults.json")))
    names = R.Names(read_csv(os.path.join(EDITS, "candidate_names.csv")), read_csv(os.path.join(STAGE, "candidates.csv")), read_csv(os.path.join(EDITS, "candidate_in_race.csv")))
    races, totals, aliases, problems, unused, carried = R.federal(cur, first_rounds, names, FIPS_STATE)
    # Where each race sits in its office's past-results file (data-entry/{office}_past_results.csv): the loaders
    # hand the rows back in the file's own order.
    by_old = {a[0]: a[1] for a in aliases if a[2] == "past results key"}
    lost = []
    for office in ("house", "senate", "governor", "president"):
        for i, r in enumerate(read_csv(os.path.join(ROOT, "data-entry", f"{office}_past_results.csv"))):
            if int(r["year"]) in R.TABLE_YEARS:
                continue
            old = f"house-{r['district_name']}-{r['year']}" if office == "house" else f"{office}-{r['state_abbr']}-{r['year']}" + ("-special" if r.get("type") == "Special" else "")
            if old in by_old:
                carried.append([by_old[old], "file_position", i, ""])
            else:
                lost.append(old)
    check("every row of the past-results files is a race", lost)
    lr, lt, la, lp, assigned, chamber_years, leg_carried = R.stateleg(leg, names, R.stateleg_first_rounds(ROOT))
    carried += leg_carried
    # Nebraska: the party each candidate counts under, read off the district's party sums.
    pa_path = os.path.join(EDITS, "party_assignments.csv")
    pa = {(r["race_id"], r["candidate_id"]): r for r in read_csv(pa_path)}
    check("Nebraska's researched parties agree with the district sums on file", [(k, pa[k]["party"], v) for k, v in assigned.items() if k in pa and pa[k]["party"] != v])
    check("every Nebraska candidate with a party in the sums has a party assignment", [k for k in assigned if k not in pa])
    races, totals, aliases, problems = races + lr, totals + lt, aliases + la, problems + lp
    # 2026, the statewide offices and the special elections.
    import races_more as M
    seats = M.Seats(read_csv(os.path.join(STAGE, "places", "districts.csv")))
    file26, sw_written = [], []
    slot_rows = read_csv(os.path.join(EDITS, "slots.csv"))
    # Nebraska's 2026 legislative ballot carries no party: each candidate counts on the side researched for them
    # (party_assignments.csv), as in the earlier years; a row of slots.csv still wins.
    slots26 = {k: v["party"] for k, v in pa.items() if k[0].startswith("2026-NE-state_senate-") and v["party"] in ("D", "R", "O")}
    slots26.update({(x["race_id"], x["candidate_id"]): x["slot"] for x in slot_rows})
    r26, t26, a26, p26, not_up, src26 = M.results_2026(ROOT, names, seats, FIPS_STATE, file26, slots26, first_rounds, R.stateleg_first_rounds(ROOT))
    in_26 = {(t[0], t[2]) for t in t26}
    check("a slot row names a candidate of the race and a slot", [(x["race_id"], x["candidate_id"], x["slot"]) for x in slot_rows if (x["race_id"], x["candidate_id"]) not in in_26 or x["slot"] not in ("D", "R", "O")])
    rsw, tsw, asw, psw, srcsw = M.statewide(ROOT, names, carried, sw_written)
    races, totals, aliases = races + r26 + rsw, totals + t26 + tsw, aliases + a26 + asw
    list_cands, list_counties = [], []
    # Two sources for the same race: the source ranking decides (source_choice.py), and every choice is written down.
    import source_choice as SC
    choice = SC.Choice(read_csv(os.path.join(EDITS, "sources.csv")), [p for p in read_csv(os.path.join(EDITS, "preferred.csv")) if p["level"] == "total"])
    rsp, tsp, asp, psp, details, same = M.specials(ROOT, names, seats, races, totals, {a[0]: a[1] for a in asw}, list_cands, list_counties, choice)
    write_csv("races/source_choices.csv", SC.CHOICE_COLS, sorted(choice.log))
    check("every source-ranking exception for race totals is used", choice.unused_exceptions())
    # Each choice of the ranking is a row of source_choices.csv with its reason: counted, not listed.
    BY_RULE[("two sources for one race", "the source ranking set one aside (races/source_choices.csv)")] += len([c for c in choice.log if c[6]])
    races, totals, aliases = races + rsp, totals + tsp, aliases + asp
    tfr, pfr = M.first_round_file(ROOT, names, races, totals)
    check("the first-round file names a race and a round the race does not already hold", pfr)
    totals = totals + tfr
    # The certified mark for 2026 races outside the 2026 results file (tracked statewide offices, specials), since
    # 2027-01-01: set where every line of the race rests on a state source (kind state_certified in sources.csv)
    # and the state has certified (data-entry/certification_2026.csv, or RULED_CERTIFIED_2026). A race on a
    # compiled or press source (Ballotpedia, Wikipedia) stays blank until a state source holds it.
    src_kind = {r["source"]: r["kind"] for r in read_csv(os.path.join(EDITS, "sources.csv"))}
    cert_states = {x["state"] for x in read_csv(os.path.join(ROOT, "data-entry", "certification_2026.csv")) if x["status"] == "certified"} | M.RULED_CERTIFIED_2026
    kinds_of = collections.defaultdict(set)
    for t in totals:
        if t[0].startswith("2026-"):
            kinds_of[t[0]].add(src_kind.get(t[11], ""))
    marked = 0
    for r in races:
        if str(r[1]) == "2026" and r[12] in ("", None) and r[0] not in M.NOT_CERTIFIED_2026 and r[3] in cert_states and kinds_of[r[0]] == {"state_certified"}:
            r[12] = 1
            marked += 1
    print(f"2026 certified mark set on {marked} statewide and special races (state sources in certified states)")
    seat_gaps = [x for x in p26 + psp if "districts list" in x or "no statewide race" in x]
    check("every 2026 and special-election seat is a district on the list", seat_gaps)
    problems += [x for x in p26 + psw + psp if x not in seat_gaps]
    # `same` holds the specials where D and R agree on both lists and only the total differs (other votes one list leaves out);
    # where D or R differ the list shows the race's figures (special_details.csv, list_figures).
    BY_RULE[("specials on two lists", "D and R agree; only other votes differ")] += len(same)
    BY_RULE[("specials on two lists", "the race holds a later count: the list shows the race's figures")] += len([d for d in details if d[-1]])
    check("an old id leads to one race", [k for k, c in collections.Counter(a[0] for a in aliases).items() if c > 1])
    check("a race has one id", [k for k, c in collections.Counter(r[0] for r in races).items() if c > 1])
    check("today's totals are at least the candidates' votes", problems)
    check("first-round files all belong to a race", unused)
    # Race line: candidates add up to the total, in the deciding round.
    race = {r[0]: r for r in races}
    sums = collections.Counter()
    winners = collections.Counter()
    named_lines = collections.Counter()
    codes = collections.defaultdict(set)
    for r in read_csv(os.path.join(STAGE, "codes.csv")):
        codes[r["kind"]].add(r["code"])
    bad_code = []
    cand_ids = set(names.name)
    for t in totals:
        if t[1] == race[t[0]][9]:
            sums[t[0]] += t[8] or 0
            winners[t[0]] += 1 if t[10] else 0
            named_lines[t[0]] += 1 if t[4] else 0
        if t[5] not in codes["party"] or t[7] not in codes["slot"] or t[1] not in codes["round"] or (t[2] and t[2] not in cand_ids):
            bad_code.append(t[:8])
    check("candidates' votes add up to the race total", [(k, sums[k], race[k][10]) for k in race if race[k][10] != "" and sums[k] != race[k][10]])
    check("a race without a count has no votes", [k for k in race if race[k][10] == "" and sums[k]])
    known_sources = {r["source"] for r in read_csv(os.path.join(EDITS, "sources.csv"))}
    check("every source in the totals is on the sources list", sorted({t[11] for t in totals} - known_sources))
    check("every id and code in the totals exists", bad_code)
    check("race codes exist", [r[:9] for r in races if r[4] not in codes["office"] or r[8] not in codes["type"] or r[9] not in codes["round"] or r[11] not in codes["status"] or r[3] not in codes["state"]])
    # Winners against seats. President: `seats` holds the state's electoral votes and one candidate wins the state
    # (approved 2026-12-24). A race with no count, or held as party sums only, names nobody who could be marked.
    bad_winners = []
    for k in race:
        want = 1 if race[k][4] == "president" else race[k][7]
        if winners[k] == want:
            continue
        if winners[k] == 0 and race[k][11] == "no_count":
            BY_RULE[("winners", "no winner named: the race has no count on file")] += 1
        elif winners[k] == 0 and not named_lines[k]:
            BY_RULE[("winners", "no winner named: the race is held as party sums only")] += 1
        else:
            bad_winners.append(f"{k}: {winners[k]} marked, {want} to elect")
    check("winners in a race equal its seats", bad_winners, key=RACE_KEY)
    check("every named candidate is on the candidate list (add them with `npm run standard:build -- --add-new-candidates`, then build again)", [f"{sp} ({st}) x{c}" for (sp, st), c in names.misses.most_common()])
    n, diffs = R.roundtrip(cur, races, totals, aliases, FIPS_STATE)
    check(f"today's race figures are reproduced ({n:,} races compared)", diffs)
    n2, diffs2 = R.stateleg_roundtrip(leg, races, totals, aliases, names, carried)
    check(f"today's legislative district figures and candidate rows are reproduced ({n2:,} districts compared)", diffs2)
    n3, d3 = M.roundtrip_2026(ROOT, races, totals, aliases)
    check(f"the 2026 results file's figures are reproduced ({n3:,} races compared; {not_up} seats not up are left out)", d3)
    n4, d4 = M.roundtrip_statewide(ROOT, races, totals, aliases)
    check(f"the statewide offices file's figures are reproduced ({n4:,} races compared)", d4)
    n5, d5 = M.roundtrip_specials(ROOT, races, totals, aliases)
    check(f"every special election on the list has a race ({n5:,} compared)", d5)
    # Corrections (data/edits/corrections.csv), after the source files have been checked against the rows.
    import corrections as K
    races, totals = [list(r) for r in races], [list(t) for t in totals]
    # The known source of total rows held under the stand-in source (data/edits/row_sources.csv, level total):
    # later lines win. `places` holds the slots the line covers (D;R;O), empty for all.
    race_at = {r[0]: r for r in races}
    by_scope = collections.defaultdict(list)
    for t in totals:
        if t[11] == R.SOURCE_TODAY:
            x = race_at[t[0]]
            by_scope[(x[4], str(x[1]), x[8], x[3])].append((t, x))
    unused_lines, named = [], set()
    for i, a in enumerate(read_csv(os.path.join(EDITS, "row_sources.csv"))):
        if a["level"] != "total":
            continue
        districts, slots, n = set(filter(None, a["districts"].split(";"))), set(filter(None, a["places"].split(";"))), 0
        for st in a["states"].split():
            for t, x in by_scope.get((a["office"], a["year"], a["type"], st), []):
                if (not districts or str(x[5]) in districts) and (not slots or t[7] in slots) and (not a["round"] or t[1] == a["round"]):
                    t[11] = a["source"]
                    named.add(id(t))
                    n += 1
        if not n:
            unused_lines.append(f'line {i + 2}: {a["office"]} {a["year"]} {a["states"][:20]} {a["districts"][:30]}')
    check("every known-source line for race totals names rows on file", unused_lines)
    print(f"race totals: {len(named):,} rows given their known source, {sum(1 for t in totals if t[11] == R.SOURCE_TODAY):,} still under the stand-in source")
    rc, tc = {c: i for i, c in enumerate(R.RACE_COLS)}, {c: i for i, c in enumerate(R.TOTAL_COLS)}
    on_file, applied, aside = K.apply("total", read_csv(os.path.join(EDITS, "corrections.csv")), totals, tc, races, rc)
    check("corrections to race totals are on file or applied", aside)
    carried, dropped = K.drop_carried(carried, R.CARRIED_COLS, "total", ("dem_pct", "rep_pct", "margin", "total_votes", "dem_votes", "rep_votes"))
    if applied:
        race = {r[0]: r for r in races}
        sums = collections.Counter()
        for t in totals:
            if t[1] == race[t[0]][9]:
                sums[t[0]] += t[8] or 0
        fixed = {a[2] for a in K.APPLIED if a[1] == "total"}
        check("after corrections, candidates' votes add up to the race total", [(k, sums[k], race[k][10]) for k in sorted(fixed) if race[k][10] != "" and sums[k] != race[k][10]])
    out = {"corrections on file": on_file, "corrections applied": applied, "printed figures dropped for corrected races": dropped}
    write_csv("races/special_details.csv", M.DETAIL_COLS, sorted(details))
    write_csv("races/special_list_candidates.csv", M.LIST_CAND_COLS, list_cands)
    write_csv("races/carried_figures.csv", R.CARRIED_COLS, sorted(carried))
    write_csv("races/chamber_years.csv", R.CHAMBER_YEAR_COLS, sorted(chamber_years))
    write_csv("races/source_details.csv", M.SOURCE_DETAIL_COLS, sorted(src26 + srcsw))
    write_csv("races/results_2026_file.csv", ["standard_race_id"] + M.FILE_2026_COLS, file26)
    write_csv("races/statewide_file.csv", ["standard_race_id"] + M.SW_FILE_COLS, sw_written)
    agg = M.aggregates(races, totals, carried)
    for y in sorted({a[0] for a in agg}):
        write_csv(f"aggregates/{y}.csv", M.AGG_COLS, [a for a in agg if a[0] == y])
    # The national popular-vote table the pages read (data/popVoteData.ts takes its votes from this file since
    # 2026-12-24): each office's national sum, with the number of races counted.
    us = {(a[0], a[2], a[3]): a for a in agg if a[1] == "US"}
    national = {}
    for (y, o, p_), a in sorted(us.items()):
        if o in ("president", "senate", "house", "governor") and p_ == "D":
            d, r_, oth = a[4], us[(y, o, "R")][4], us[(y, o, "O")][4]
            national[f"{y}|{o}"] = {"races": a[6], "demVotes": d, "repVotes": r_, "totalVotes": d + r_ + oth}
    os.makedirs(os.path.join(STAGE, "aggregates"), exist_ok=True)
    with open(os.path.join(STAGE, "aggregates", "national.json"), "w") as f:
        json.dump(national, f, indent=0, sort_keys=True)
        f.write("\n")
    for y in sorted({r[1] for r in races}):
        out[f"races/{y}.csv"] = write_csv(f"races/{y}.csv", R.RACE_COLS, sorted(r for r in races if r[1] == y))
        ids_y = {r[0] for r in races if r[1] == y}
        write_csv(f"totals/{y}.csv", R.TOTAL_COLS, sorted((t for t in totals if t[0] in ids_y), key=lambda t: (t[0], t[1])))  # stable: within a round, the order the source lists them
    write_csv("race_aliases.csv", R.ALIAS_COLS, sorted(aliases))
    # First and last year of each person, from the totals just written.
    years = candidate_years(os.path.join(STAGE, "totals"))
    cands = read_csv(os.path.join(STAGE, "candidates.csv"))
    write_csv("candidates.csv", ["candidate_id", "name", "states", "first_year", "last_year"],
              [(c["candidate_id"], c["name"], c["states"], min(years[c["candidate_id"]]) if years.get(c["candidate_id"]) else "", max(years[c["candidate_id"]]) if years.get(c["candidate_id"]) else "") for c in cands])
    return {"races": len(races), "totals rows": len(totals), "race_aliases.csv": len(aliases), "corrections on file": on_file, "corrections applied": applied}


def step_county():
    """County results (phase 3): every county file family into county/{year}.parquet."""
    import county as C
    import races as R
    race_rows, total_rows = [], []
    for f in sorted(os.listdir(os.path.join(STAGE, "races"))):
        if f[:4].isdigit():
            race_rows += read_csv(os.path.join(STAGE, "races", f))
            total_rows += read_csv(os.path.join(STAGE, "totals", f))
    RR = C.Races(race_rows, total_rows)
    county_rows = read_csv(os.path.join(STAGE, "places", "counties.csv"))
    counties = {r["county_id"] for r in county_rows}
    alias = collections.defaultdict(dict)
    for a in read_csv(os.path.join(STAGE, "race_aliases.csv")):
        alias[a["kind"]][a["old_id"]] = a["race_id"]
    race_source = {}
    for t in total_rows:
        if t["race_id"].startswith("2026-"):
            race_source.setdefault(t["race_id"], t["source"])
    names = R.Names(read_csv(os.path.join(EDITS, "candidate_names.csv")), read_csv(os.path.join(STAGE, "candidates.csv")), read_csv(os.path.join(EDITS, "candidate_in_race.csv")))

    rows, carried, filed, problems = C.party_sum_files(ROOT, RR, counties)
    n1, d1 = C.roundtrip_party_sums(ROOT, rows, carried, filed)
    check(f"the president, Senate and governor county files are reproduced ({n1:,} county rows compared)", d1)
    have = collections.defaultdict(lambda: [0, 0, 0])
    for r in rows:
        have[(r[0], r[1], r[2])]["DRO".index(r[6])] += r[7]
    hp, hc, pieces, p2 = C.house_pieces(ROOT, RR, counties)
    hcar, hfiled, hprob = C.house_county_file(ROOT, hp, counties)
    sw, swc, swf, p3 = C.statewide(ROOT, RR, counties, alias["statewide race id"])
    sp, spc, spf, p4 = C.special_counties(ROOT, RR, C.county_names(county_rows), alias["special election id"], have, {r["county_id"]: r["name"] for r in county_rows})
    pd_rows, p8 = C.president_districts(ROOT, RR, {r["county_id"] for r in county_rows})
    frf, p9 = C.first_round_file(ROOT, RR, counties)
    third_base = rows + hp
    # A named candidate can be taken out of a special's "other" figure too (since 2026-12-31): the special list's
    # county rows are in the index, and their "other" row is lowered in place (sp keeps its own place in rows below).
    # The statewide offices' county rows likewise since 2027-01-01 (sw: Louisiana's primaries, North Dakota 2018).
    # A county correction to the "Other candidates" row of a race that also names third candidates in its counties
    # is applied first (since 2027-01-01), so the named person comes out of the corrected figure: the correction's
    # `old` is the row as the source holds it. The county pass below leaves those corrections alone.
    import corrections as K
    third_rids = {C._race_for(RR, c["year"], c["state"], c["office"], special=c["special"] == "1", district=(int(c["district"]) if c["district"].isdigit() else c["district"]) if c["district"] else None)
                  for c in read_csv(os.path.join(ROOT, "data-entry", "county_third_candidates.csv"))} - {None}
    early_corrections = K.apply_before_third(read_csv(os.path.join(EDITS, "corrections.csv")), third_base + sp + sw, third_rids, C.OTHER)
    added, tc, tf, p5 = C.third_candidates(ROOT, RR, third_base + sp + sw, lambda n, st, y, rid: (lambda cid: (cid, names.name.get(cid, n)))(names.resolve(n, st, y, rid) or ""))
    r26, c26, f26, p6, rounds26 = C.results_2026(ROOT, RR, counties, alias["2026 results key"], race_source)
    fr, fr_used, p7 = C.first_rounds(ROOT, RR, counties, alias["past results key"], rounds26)
    # One round of a race is held once: per-candidate rows are kept over the same round's two-side rows.
    store_of = {(f[5], f[6]): f[0] for f in filed}
    store_of.update({(d[0], d[1]): d[9] for d in pieces})
    sides, dup = C.prefer_candidate_rows(third_base + added, r26 + fr, lambda rid, rnd: store_of.get((rid, rnd), ""))
    rows = sides + sw + sp + r26 + fr + pd_rows + frf
    # A round whose only rows in the first-round county file are third candidates (a named write-in the race's own
    # county files do not give; since 2027-01-01) keeps its legislative county rows: those rows are added to them.
    frf_sides = collections.defaultdict(set)
    for r in frf:
        frf_sides[(r[0], r[1])].add(r[6])
    held = {(r[0], r[1]) for r in sides + sw + sp + r26 + fr + pd_rows} | {k for k, s in frf_sides.items() if s != {"O"}}
    lop, p10 = C.leg_own_precincts(ROOT, RR, counties, held)
    rows += lop
    rows, lone = C.name_lone_other(RR, rows)
    print(f"county rows: 'Other candidates' named as the round's one other candidate in {len(lone):,} race-rounds")
    carried += hc + hcar + swc + spc + tc + c26 + dup
    seen_twice = collections.Counter((r[0], r[1], r[2], r[3], r[4], r[6]) for r in rows)
    check("a candidate has one row per county in a round", [k for k, n in seen_twice.items() if n > 1][:50])
    filed += hfiled + swf + spf + tf + f26

    not_county = [p for p in problems + p2 + p3 + p4 + p6 + p7 + p8 + p9 + p10 if "is not a county" in p]
    check("every county row is filed under a county on the list", not_county + hprob)
    check("every county file belongs to a race", [p for p in problems + p2 + p3 + p4 + p6 + p7 + p8 + p9 + p10 if "no race" in p])
    check("the president-by-district county file adds up line by line", [p for p in p8 if "adds up to" in p])
    check("a county file's candidates are candidates of its race", [p for p in p6 + p7 + p9 + p10 if "candidate of the race" in p or "not a round" in p])
    check("a named third candidate fits inside the county's other votes", p5)
    known = set(RR.race)
    check("every race id in the county rows exists (2008 president has no race line)", sorted({r[0] for r in rows if r[0] not in known and not r[0].startswith("2008-")}))
    codes = collections.defaultdict(set)
    for r in read_csv(os.path.join(STAGE, "codes.csv")):
        codes[r["kind"]].add(r["code"])
    known_sources = {r["source"] for r in read_csv(os.path.join(EDITS, "sources.csv"))}
    cand_ids = set(names.name)
    check("every id and code in the county rows exists", [r[:7] for r in rows if r[5] not in codes["party"] or r[6] not in codes["slot"] or r[1] not in codes["round"] or (r[3] and r[3] not in cand_ids) or r[9] not in known_sources][:50])
    check("no county row has negative votes", [r[:8] for r in rows if r[7] < 0])
    import corrections as K
    rows = [list(r) for r in rows]
    # The known source of rows held under the stand-in source (data/edits/row_sources.csv): later lines win.
    race_of = {r["race_id"]: r for r in race_rows}
    by_scope = collections.defaultdict(list)
    # A House row whose source came from its piece's label (county.PIECE_SOURCE) is still open to a line that
    # names its district or county: those lines record a later patch of that very piece. A line for whole states does not touch it.
    for r in rows:
        p = r[0].split("-")  # a race with no race line (2008 president) is read from its id
        labelled = r[9] != C.SOURCE_COUNTY
        # A Senate special's rows from the special list's county file (labelled as that file's usual origin) are open
        # to a line that names the special: its counties may have been entered from the state's own table (2026-12-27).
        senate_special = p[2] == "senate" and p[0] != "2026" and (race_of.get(r[0]) or {}).get("type") == "special"
        # A legislative special's rows from the same file are open to a line that names its district (2026-12-28);
        # 2026's too (2026-12-31: one-county specials whose county row is the race's total, from Ballotpedia), and a
        # 2026 U.S. House special's (build 190: OK-1, whose counties are the regular race's, from the state's file).
        leg_special = p[2] in ("state_senate", "state_house", "house") and (race_of.get(r[0]) or {}).get("type") == "special" and r[9] == "wikipedia"
        if not labelled or (p[2] == "house" and p[0] != "2026") or senate_special or leg_special:
            x = race_of.get(r[0]) or {"office": p[2], "year": p[0], "type": "regular", "state": p[1], "district": p[3] if len(p) > 3 else ""}
            by_scope[(x["office"], x["year"], x["type"], x["state"])].append((r, x, labelled))
    unused, relabelled = [], set()
    for i, a in enumerate(read_csv(os.path.join(EDITS, "row_sources.csv"))):
        if a["level"] != "county":
            continue
        districts, places, n = set(filter(None, a["districts"].split(";"))), set(filter(None, a["places"].split(";"))), 0
        for st in a["states"].split():
            for r, x, labelled in by_scope.get((a["office"], a["year"], a["type"], st), []):
                if labelled and not (districts or places or (a["office"] == "senate" and a["type"] == "special")):
                    continue
                if (not districts or x["district"] in districts) and (not places or r[2] in places) and (not a["round"] or r[1] == a["round"]):
                    r[9] = a["source"]
                    relabelled.add(id(r))
                    n += 1
        if not n:
            unused.append(f'line {i + 2}: {a["office"]} {a["year"]} {a["states"][:20]} {a["districts"]} {a["places"]}')
    check("every known-source line names rows on file", unused)
    k_on_file, k_applied, k_aside = K.apply("county", [c for c in read_csv(os.path.join(EDITS, "corrections.csv")) if c["id"] not in early_corrections], rows, {c: i for i, c in enumerate(["race_id", "round", "place_id", "candidate_id", "candidate", "party", "slot", "votes", "estimated", "source"])})
    k_applied += len(early_corrections)
    check("corrections to county figures are on file or applied", k_aside)
    # Counties against the certified total, per race and round; the gaps a written rule explains are counted, the rest listed (after corrections).
    sums = collections.Counter()
    slot_sums = collections.defaultdict(lambda: [0, 0])
    for r in rows:
        sums[(r[0], r[1])] += r[7]
        if r[6] in "DR":
            slot_sums[(r[0], r[1])]["DR".index(r[6])] += r[7]
    over, short = sum_gaps("counties", sums, slot_sums, RR)
    check("counties add up to no more than the race total", over, key=RACE_KEY)
    check("counties add up to the race total", short, key=RACE_KEY)
    carried, _ = K.drop_carried(carried, C.CARRIED_COLS, "county", ("total_votes", "oth", "rep", "dem"))
    extra = {"corrections on file": k_on_file, "corrections applied": k_applied, "rows given their known source": len(relabelled), "rows still under the stand-in source": sum(1 for r in rows if r[9] == C.SOURCE_COUNTY)}
    out = {}
    for y in sorted({r[0][:4] for r in rows}):
        out[f"county/{y}.parquet"] = C.write_parquet(os.path.join(STAGE, "county", f"{y}.parquet"), [r for r in rows if r[0][:4] == y])
    file_lines, name_diffs = C.slim(filed, {r["county_id"]: r["name"] for r in county_rows})
    carried += name_diffs
    write_csv("county/carried_figures.csv", C.CARRIED_COLS, sorted(carried, key=lambda c: [str(x) for x in c]))
    write_csv("county/files.csv", C.FILE_COLS, sorted(file_lines, key=lambda f: [str(x) for x in f]))
    write_csv("county/house_pieces.csv", C.PIECE_COLS, sorted(pieces, key=lambda d: (d[9], d[10])))
    # what the first-round file says of each count beyond its votes, and its candidates as it lists them
    fr_doc = json.load(open(os.path.join(ROOT, "data", "firstRoundResults.json"), encoding="utf-8"))
    fr_names = {}
    for rid, ts in RR.rounds.items():
        for rnd, lst in ts.items():
            for t in lst:
                fr_names[(rid, rnd, t["name_as_filed"])] = t["candidate"]
    fr_ids = {(rid, rnd, t["candidate_id"]): t["candidate"] for rid, ts in RR.rounds.items() for rnd, lst in ts.items() for t in lst if t["candidate_id"]}

    def fr_other_spelling(rid, rnd, name):
        # a 2026 round filed from the results file spells a candidate its own way: the person is the same
        if not rid.startswith("2026-") or name == "Write-ins":
            return name
        return fr_ids.get((rid, rnd, names.resolve(name, rid.split("-")[1], 2026, rid)), name)

    write_csv("county/first_rounds.csv", ["old_key", "race_id", "round", "date", "label", "runoff_date", "mode", "source"],
              [[k, rid, rnd, fr_doc[k]["date"], fr_doc[k]["label"], fr_doc[k].get("runoffDate", ""), fr_doc[k].get("mode", ""), fr_doc[k]["source"]] for k, rid, rnd in fr_used])
    write_csv("county/first_round_candidates.csv", ["old_key", "position", "name", "party", "votes", "candidate"],
              [[k, i, c["name"], c["party"], c["votes"], fr_names.get((rid, rnd, c["name"])) or fr_other_spelling(rid, rnd, c["name"])] for k, rid, rnd in fr_used for i, c in enumerate(fr_doc[k]["candidates"])])
    write_csv("county/house_county_notes.csv", ["year", "place_id", "same_party_note", "votes_known", "dem_pct", "rep_pct", "margin"], sorted(C.house_county_notes(ROOT)))
    return {"county rows": len(rows), "carried figures": len(carried), "years": len(out), **extra}


def step_precinct():
    """Precinct results (phase 4, first part): the converted layer, from the precinct result files: a builder's
    new file where there is one, else the file the accepted tables give. Each is matched to the certified totals."""
    import county as C
    import precinct as P
    import precinct_match as PM
    if os.path.exists(PRECINCT_ACCEPT):
        os.remove(PRECINCT_ACCEPT)
    if os.environ.get("STANDARD_SKIP_PRECINCT"):
        print("precinct: skipped (STANDARD_SKIP_PRECINCT); the accepted precinct files stay as they are")
        return {}
    race_rows, total_rows = [], []
    for f in sorted(os.listdir(os.path.join(STAGE, "races"))):
        if f[:4].isdigit():
            race_rows += read_csv(os.path.join(STAGE, "races", f))
            total_rows += read_csv(os.path.join(STAGE, "totals", f))
    RR = C.Races(race_rows, total_rows)

    def county_table(year):
        """{(race id, round): {county: [D, R]}} of the staged county rows of president, Senate and governor."""
        import pyarrow.parquet as pq
        path = os.path.join(STAGE, "county", f"{year}.parquet")
        out = collections.defaultdict(dict)
        if os.path.exists(path):
            t = pq.read_table(path, columns=["race_id", "round", "place_id", "slot", "votes"]).to_pydict()
            for rid, rnd, place, slot, votes in zip(t["race_id"], t["round"], t["place_id"], t["slot"], t["votes"]):
                if slot in "DR" and rid.split("-")[2] in ("president", "senate", "governor"):
                    cell = out[(rid, rnd)].setdefault(place, [0, 0])
                    cell["DR".index(slot)] += votes
        return out

    # What a state's files are held to, as digests: the cache (precinct_cache.py) takes a state back when these,
    # its files and the code are what they were.
    import precinct_cache as PC
    import pyarrow.parquet as pq
    held = collections.defaultdict(list)
    for f in sorted(os.listdir(os.path.join(STAGE, "county"))):
        if f.endswith(".parquet") and f[:4].isdigit():
            t = pq.read_table(os.path.join(STAGE, "county", f), columns=["race_id", "round", "place_id", "slot", "votes"]).to_pydict()
            for row in zip(t["race_id"], t["round"], t["place_id"], t["slot"], t["votes"]):
                if row[3] in "DR" and row[0].split("-")[2] in ("president", "senate", "governor"):
                    held[row[0][5:7]].append(repr(row))
    sigs = {"races": PC.state_sigs(race_rows, total_rows), "county": {st: PC.blake(*sorted(v)) for st, v in held.items()}}
    files, counts, problems, lists = P.converted(ROOT, STAGE, RR, STD, PM.Yardstick(RR, county_table), PC.Cache(WORK, "converted"), sigs)
    check("every precinct result file sits on its state's precinct list", problems)
    n_files, n_figs, diffs = counts["files"], lists["figures"], lists["diffs"]
    check(f"every precinct result file is rebuilt from the tables, whole ({n_files} files, {n_figs:,} precinct figures, estimate marks, district lists, split pieces, sources and notes)", diffs)
    if lists["taken"]:
        print("precinct: taken from the builders' folder: " + ", ".join(f"{st} {y}" for st, y in lists["taken"]))
    check("statewide offices matched to the certified county figures in this build", lists["matched"], stop=False)
    # Statewide offices the match left as they were: each line of the log carries its reason, so they are counted, not listed.
    BY_RULE[("statewide offices by precinct", "left as they were by the match to certified figures, reason in the match log")] += len([m for m in lists["match_log"] if "→" not in m and not m.startswith("    ")])
    os.makedirs(WORK, exist_ok=True)
    json.dump({"coverage": lists["coverage"], "taken": lists["taken"]}, open(PRECINCT_ACCEPT, "w"))
    unknown = lists["unknown"]
    check("precinct votes are filed under a district the file names", [f"{k}: {v:,} votes" for k, v in sorted(unknown.items()) if k.endswith("-")], stop=False)
    check("precinct votes are filed under a race on the list", [f"{k}: {v:,} votes" for k, v in sorted(unknown.items(), key=lambda kv: -kv[1]) if not k.endswith("-")], stop=False)
    check("a split precinct's pieces add up to the precinct", [f"{st} {y} {c}: {g:,} precincts" for (y, st, c), g in sorted(lists["piece_gap"].items(), key=lambda kv: -kv[1])], stop=False)
    check("a statewide office's district column holds only placeholders", lists["junk_districts"], stop=False)
    check("estimate marks are between 0 and 100", lists["odd_estimates"], stop=False)
    over, short = sum_gaps("precincts", lists["sums"], lists["slot_sums"], RR, within=0.01, sides_only=True)
    check("precincts add up to no more than the race total", over, key=RACE_KEY)
    check("precincts add up to the race total", short, key=RACE_KEY)
    write_csv("precinct_converted/district_codes.csv", P.CODE_COLS, sorted(lists["codes"], key=lambda c: [str(x) for x in c]))
    by_method = collections.Counter(c[5] or "none" for c in lists["codes"])
    print("precinct district codes: " + ", ".join(f"{k} {v:,}" for k, v in sorted(by_method.items())))
    write_csv("precinct_converted/files.csv", P.FILE_COLS, sorted(files, key=lambda f: [str(x) for x in f]))
    return {"precinct rows": counts["rows"], "split piece rows": counts["piece rows"], "precincts": counts["precincts"], "files": counts["files"]}


def step_precinct_reported():
    """Precinct results as reported (phase 4, second part): the pipeline's ten-column tables with the standard's keys."""
    import county as C
    import precinct_reported as PR
    if os.environ.get("STANDARD_SKIP_PRECINCT") or os.environ.get("STANDARD_SKIP_REPORTED"):
        print("precinct_reported: skipped; the accepted as-reported files stay as they are")
        return {}
    race_rows, total_rows = [], []
    for f in sorted(os.listdir(os.path.join(STAGE, "races"))):
        if f[:4].isdigit():
            race_rows += read_csv(os.path.join(STAGE, "races", f))
            total_rows += read_csv(os.path.join(STAGE, "totals", f))
    import precinct_cache as PC
    files, counts, problems, _ = PR.reported(ROOT, STAGE, C.Races(race_rows, total_rows), PC.Cache(WORK, "reported"), PC.state_sigs(race_rows, total_rows))
    check("every office in an as-reported table is a known office", problems)
    check("candidates whose as-reported precinct lines add up to over 105% of their race total", counts.pop("candidates over their race total"), stop=False)
    check("races whose counted as-reported precinct lines are more than 1% from the certified D and R (a table missing counties, mostly)", counts.pop("counted off"), stop=False)
    n, lines, diffs = counts.pop("roundtrip")
    check(f"every as-reported table is rebuilt from the rows, line for line ({n} tables, {lines:,} lines)", diffs)
    write_csv("precinct/files.csv", PR.FILE_COLS, sorted(files, key=lambda f: [str(x) for x in f]))
    return {"as-reported rows": counts["rows"], "reported precincts": counts["precincts"], "tables": counts["files"], "state-years": counts["state-years"],
            "lines with a candidate id": counts["lines with id"], "votes": counts["votes"], "votes with a candidate id": counts["votes with id"]}


def step_precinct_crosswalk():
    """How reported precinct votes were moved onto the base precincts (phase 4, third part): only for state-years rebuilt since 2026-12-22."""
    import precinct_crosswalk as X
    files, counts, problems = X.crosswalk(ROOT, STAGE, STD)
    check("the recorded conversion steps give back what the builder wrote", problems)
    one_off = [f"{f[1]} {f[0]} {f[2]}: {f[17]} precincts" for f in files if f[17]]
    check("precincts where rebuilding the steps rounds one vote differently", one_off, stop=False)
    later = [f"{f[1]} {f[0]} {f[2]}: {f[19]} precincts, {f[20]:,} votes" for f in files if f[19]]
    check("offices whose site file differs from what the builder wrote (changed by a later script)", later, stop=False)
    no_id = [f"{f[1]} {f[0]} {f[2]}: {f[9] - f[10]} of {f[9]}" for f in files if f[9] > f[10]]
    check("reported precincts in a conversion record with no id in the as-reported layer", no_id, stop=False)
    write_csv("places/precinct_crosswalk/files.csv", X.FILE_COLS, files)
    return {"state-years with a conversion record": counts["state-years"], "offices": counts["offices"], "unit rows": counts["unit rows"]}


DISTRICT_CHOSEN = {}  # the by-district rows and each cell's chosen store, kept for the precinct-sum check


def step_district():
    """Statewide and presidential votes by congressional district (phase 5, first part)."""
    import county as C
    import district as D
    race_rows, total_rows = [], []
    for f in sorted(os.listdir(os.path.join(STAGE, "races"))):
        if f[:4].isdigit():
            race_rows += read_csv(os.path.join(STAGE, "races", f))
            total_rows += read_csv(os.path.join(STAGE, "totals", f))
    R = C.Races(race_rows, total_rows)
    D.set_states(read_csv(os.path.join(STAGE, "places", "counties.csv")))
    maps = D.Maps(read_csv(os.path.join(STAGE, "places", "districts.csv")))
    alias = collections.defaultdict(dict)
    for a in read_csv(os.path.join(STAGE, "race_aliases.csv")):
        alias[a["kind"]][a["old_id"]] = a["race_id"]
    rows, carried, files, problems, lists = D.districts(ROOT, R, maps, alias)
    fr_rows, fr_carried, fr_problems = D.first_round_districts(ROOT, R, maps, alias["past results key"])
    rows += fr_rows
    carried += fr_carried
    check("every by-district file row belongs to one race, once", problems + fr_problems)
    known = {(r["district_id"], r["map"]) for r in read_csv(os.path.join(STAGE, "places", "districts.csv"))}
    off = collections.Counter((r[10], r[2][:2]) for r in rows if (r[2], r[3]) not in known and r[7] == "D")
    check("by-district rows sit in a district and map on the list", sorted(set(lists["place"])) + [f"{s_} {st}: {n} districts" for (s_, st), n in sorted(off.items())])
    check("by-district rows belong to a round the race has", sorted(set(lists["round"])))
    by_year = collections.defaultdict(list)
    for r in rows:
        by_year[r[0][:4]].append(r)
    for y, rs in sorted(by_year.items()):
        rs.sort(key=lambda r: (r[10], r[0], r[1], r[3], r[2], "DRO".index(r[7])))
        D.write_parquet(os.path.join(STAGE, "district", f"{y}.parquet"), rs)
    by_family = collections.defaultdict(list)
    for c in carried:
        by_family[D.family(c[0])].append(c)
    for fam in sorted(set(D.FORMATS) | set(by_family) | {"pres_2026_lines", "first_rounds"}):  # one file per family, so a page opens only its own
        write_csv(f"district/carried/{fam}.csv", D.CARRIED_COLS, sorted(by_family[fam], key=lambda c: [str(x) for x in c]))
    write_csv("district/files.csv", D.FILE_COLS, files)
    write_csv("district/formats.csv", D.FORMAT_COLS, [[fam, col, rule, dec] for fam, cols in sorted(D.FORMATS.items()) for col, (rule, dec) in sorted(cols.items())])
    n, diffs = D.roundtrip(ROOT, STAGE, R, maps, alias)
    check(f"every by-district file is rebuilt from the rows, value for value ({n:,} file rows)", diffs)
    n2, diffs2 = D.first_round_roundtrip(ROOT, STAGE, R, maps, alias["past results key"])
    check(f"the first-round file's district rows are rebuilt from the rows ({n2} districts)", diffs2)
    # Corrections, after the files have been checked against the rows: the years and families they touch are written again.
    import corrections as K
    rows = [list(r) for r in rows]
    k_on, k_applied, k_aside = K.apply("district", read_csv(os.path.join(EDITS, "corrections.csv")), rows, {c: i for i, c in enumerate(D.DISTRICT_COLS)})
    check("corrections to by-district figures are on file or applied", k_aside)
    if k_applied:
        touched = {a[2][:4] for a in K.APPLIED if a[1] == "district"}
        for y in sorted(touched):
            rs = sorted((r for r in rows if r[0][:4] == y), key=lambda r: (r[10], r[0], r[1], r[3], r[2], "DRO".index(r[7])))
            D.write_parquet(os.path.join(STAGE, "district", f"{y}.parquet"), rs)
        keys = {(a[6], a[2], a[3], a[4].partition("@")[0]) for a in K.APPLIED if a[1] == "district"}
        carried = [c for c in carried if not ((c[0], c[1], c[2], c[3]) in keys and c[5] in ("margin", "rep_pct", "dem_pct", "total_votes"))]
        by_family = collections.defaultdict(list)
        for c in carried:
            by_family[D.family(c[0])].append(c)
        for fam in sorted(set(D.FORMATS) | set(by_family) | {"pres_2026_lines", "first_rounds"}):
            write_csv(f"district/carried/{fam}.csv", D.CARRIED_COLS, sorted(by_family[fam], key=lambda c: [str(x) for x in c]))
    # One figure per district (stage 4): the store that ranks first holds the figure, the others are copies to compare.
    choices, chosen, unranked, unused, twice, far, inside = D.choose(rows, read_csv(os.path.join(EDITS, "district_stores.csv")))
    check("every by-district store has a rank in data/edits/district_stores.csv", unranked)
    check("every rank line of data/edits/district_stores.csv names a store the standard holds", unused)
    check("no two by-district stores have the same rank", twice)
    item = lambda b: b.partition(":")[0]
    check("congressional districts whose chosen figure and another store's differ by half a point or more", [f for f in far if "-house-" in f], stop=False, key=item)
    check("legislative districts where the overlay is half a point or more from the precinct join (the overlay's error, measured)", [f for f in far if "-house-" not in f], stop=False)
    side = collections.defaultdict(lambda: [0, 0])
    for t in total_rows:
        if t["slot"] in ("D", "R") and t["votes"] not in ("", None):
            side[(t["race_id"], t["round"])][0 if t["slot"] == "D" else 1] += int(float(t["votes"]))
    check("a by-district store's districts add up to the race's Democratic and Republican votes (0.1%)",
          D.state_sums(rows, chosen, side, {"house_statewide", "pres_2026_lines", "gov_senate_2026", "statewide_offices"}), stop=False, key=item)
    check("two files of one store give a district different votes", inside, stop=False)
    write_csv("district/choices.csv", D.CHOICE_COLS, choices)
    DISTRICT_CHOSEN.update(rows=rows, chosen=chosen)
    return {"district rows": len(rows), "carried figures": len(carried), "file rows": n, "years": len(by_year), "corrections on file": k_on, "corrections applied": k_applied,
            "districts held by several stores": len(choices), "of them with different votes": sum(1 for c in choices if c[6])}


def step_corrections():
    """Precinct corrections, and the list of every correction this build applied."""
    import corrections as K
    import precinct as P
    on, applied, aside = K.apply_precinct(read_csv(os.path.join(EDITS, "corrections.csv")), STAGE, STD, lambda rel, t: P._write(STAGE, rel, t))
    check("corrections to precinct figures are on file or applied", aside)
    write_csv("corrections_applied.csv", K.APPLIED_COLS, sorted(K.APPLIED))
    # The chosen by-district figures of the base precinct year against the sum of our precincts (stage 4; listed, not a rule).
    import district as D
    if not DISTRICT_CHOSEN:  # a build of chosen steps without the district step
        return {"precinct corrections on file": on, "precinct corrections applied": applied, "corrections applied in all": len(K.APPLIED)}
    off, none, compared = D.precinct_sums([STAGE, STD], DISTRICT_CHOSEN["rows"], DISTRICT_CHOSEN["chosen"])
    check(f"{D.BASE_PRECINCT_YEAR} by-district figures agree with the sum of our precincts (half a point, 2% of the votes)", off, stop=False)
    check(f"{D.BASE_PRECINCT_YEAR} by-district figures with no precinct sum to compare", none, stop=False)
    return {"precinct corrections on file": on, "precinct corrections applied": applied, "corrections applied in all": len(K.APPLIED), "by-district figures compared with precinct sums": compared}


# ── sources in use ───────────────────────────────────────────────────────────
SOURCE_USE_COLS = ["level", "office", "year", "state", "source", "kind", "races", "rows"]
SOURCE_SUMMARY = []
NOT_RECORDED = "not_recorded"  # the kind shown for the stand-in source: the origin of these rows was never written down


def precinct_label_source(label):
    """The source a precinct file's own label names ("medsl-2016", "va-official-2012", "nj-doe-2023-municipal")."""
    base = label.lower()
    for key, source in (("medsl", "medsl"), ("vest", "vest"), ("openelections", "openelections"), ("rdh", "rdh"), ("heda", "heda"), ("dra", "dra"),
                        ("swdb", "swdb"), ("mggg", "mggg"), ("tlc", "tlc")):
        if base.startswith(key):
            return source
    return "state_election_office"  # "{st}-official", "official", "la-sos", "nj-doe", "va-elections", "ak-cvr": the state's own files


def step_sources():
    """sources_in_use.csv: which source the rows of every office, year and state come from, at race, county and
    precinct level, with the source's kind. The list of data still on compiled or press sources is this table
    with kind = compiled, press or not_recorded; the report prints its summary."""
    import pyarrow.parquet as pq
    kind = {r["source"]: r["kind"] for r in read_csv(os.path.join(EDITS, "sources.csv"))}
    kind[R_SOURCE_TODAY] = NOT_RECORDED
    use = collections.defaultdict(lambda: [set(), 0])
    race = {}
    for f in sorted(os.listdir(os.path.join(STAGE, "races"))):
        if f[:4].isdigit():
            for r in read_csv(os.path.join(STAGE, "races", f)):
                race[r["race_id"]] = r
            for t in read_csv(os.path.join(STAGE, "totals", f)):
                x = race[t["race_id"]]
                cell = use[("total", x["office"], x["year"], x["state"], t["source"])]
                cell[0].add(t["race_id"])
                cell[1] += 1
    for f in sorted(os.listdir(os.path.join(STAGE, "county"))):
        if f.endswith(".parquet"):
            t = pq.read_table(os.path.join(STAGE, "county", f), columns=["race_id", "source"]).to_pydict()
            for (rid, src), n in collections.Counter(zip(t["race_id"], t["source"])).items():
                p = rid.split("-")
                x = race.get(rid) or {"office": p[2], "year": p[0], "state": p[1]}
                cell = use[("county", x["office"], x["year"], x["state"], src)]
                cell[0].add(rid)
                cell[1] += n
    files = next((p for p in (os.path.join(w, "precinct_converted", "files.csv") for w in (STAGE, STD)) if os.path.exists(p)), None)
    for r in read_csv(files) if files else []:
        if r["office"] == "":
            for label in json.loads(r["sources"]):
                cell = use[("precinct", "", r["year"], r["state"], precinct_label_source(label))]
                cell[0].add(label)
                cell[1] += int(r["precincts"])
    unknown = sorted({k[4] for k in use if k[4] not in kind})
    check("every source in use is on the source list", unknown)
    rows = sorted([list(k) + [kind.get(k[4], ""), len(v[0]), v[1]] for k, v in use.items()], key=lambda r: [str(x) for x in r])
    write_csv("sources_in_use.csv", SOURCE_USE_COLS, rows)
    # the summary the report prints: races (county, precinct: rows) by level, office and kind
    table = collections.defaultdict(collections.Counter)
    for r in rows:
        office = r[1] if r[1] in ("president", "senate", "governor", "house", "state_house", "state_senate", "") else "statewide offices"
        table[(r[0], office)][r[5]] += r[6] if r[0] == "total" else r[7]
    order = ["state_certified", "county_official", "state_unofficial", "compiled", "press", NOT_RECORDED]
    SOURCE_SUMMARY[:] = [[lvl, office or "all offices"] + [c.get(k, 0) for k in order] for (lvl, office), c in sorted(table.items(), key=lambda kv: (["total", "county", "precinct"].index(kv[0][0]), kv[0][1]))]
    return {"slices": len(rows), "race totals not on an official source": sum(r[6] for r in rows if r[0] == "total" and r[5] not in ("state_certified", "county_official", "state_unofficial"))}


# ── raw files and what the build read ────────────────────────────────────────
RAW_COLS = ["path", "bytes", "sha256"]
RAW_SUMMARY = {}
READ = set()  # every file the build opened to read (Python-level opens; see watch_reads)

# What a standard build reads that git does not hold. A file the build opens that is neither in git nor
# under one of these stops the build, so this list cannot fall behind. `full` = only the full build needs
# it (the short build, STANDARD_SKIP_PRECINCT=1 STANDARD_SKIP_REPORTED=1, goes without).
NEEDS = [
    # (path under the repository, full build only, has to be there, what it is)
    # The precinct returns as reported (data-entry/precincts/raw/medsl/*/by_state/*.parquet, 503 files) were on
    # this list until 2026-12-24: they are in git now.
    ("data-entry/precincts/built/", True, False, "a precinct builder's new files, waiting to be taken in (empty when no builder has run)"),
]


def needs():
    """`npm run standard:build -- --needs`: what a build needs that git does not hold, and whether it is here."""
    import importlib.util
    print("A standard build reads the repository's tracked files and:")
    for path, full, required, what in NEEDS:
        full_path = os.path.join(ROOT, path)
        n = sum(len(f) for _, _, f in os.walk(full_path)) if os.path.isdir(full_path) else 0
        print(f"  {path}  {'full build only' if full else 'every build'}; {'here' if n else ('MISSING' if required else 'empty')} ({n:,} files)\n      {what}")
    print("Programs: python3 with " + ", ".join(f"{m} ({'here' if importlib.util.find_spec(m) else 'MISSING'})" for m in ("pyarrow", "numpy", "pandas")) + "; node with the repository's packages (`npx tsx`); git.")
    print("Every input of a full build is in git: a fresh copy of the repository can run one.")


def watch_reads():
    """Records every file under the repository that the build opens to read: Python's own opens and the
    Parquet files handed to pyarrow. Not seen: files read by the programs the build starts (the export of
    district modules, which reads tracked modules only)."""
    def hook(event, a):
        if event == "open" and isinstance(a[0], str) and (a[1] is None or not any(c in str(a[1]) for c in "wax+")):
            p = os.path.abspath(a[0])
            if p.startswith(ROOT + os.sep) and not p.startswith(WORK + os.sep) and os.path.isfile(p):
                READ.add(os.path.relpath(p, ROOT))
    sys.addaudithook(hook)
    # pyarrow opens Parquet files itself, past the hook: its readers are wrapped to note the path they are given
    import functools
    import pyarrow.parquet as pq

    def noting(fn):
        @functools.wraps(fn)
        def wrapped(source, *args, **kw):
            if isinstance(source, (str, os.PathLike)):
                hook("open", (os.fspath(source), "r"))
            return fn(source, *args, **kw)
        return wrapped
    for name in ("read_table", "read_schema", "read_metadata", "read_pandas"):
        setattr(pq, name, noting(getattr(pq, name)))
    import pandas as pd
    pd.read_parquet = noting(pd.read_parquet)
    first = pq.ParquetFile.__init__

    def parquet_file(self, source, *args, **kw):
        if isinstance(source, (str, os.PathLike)):
            hook("open", (os.fspath(source), "r"))
        first(self, source, *args, **kw)
    pq.ParquetFile.__init__ = parquet_file


def step_raw_files():
    """raw_files.csv: a fingerprint of every file under data-entry/, taken with every build and set beside the
    list of the last accepted build, so a source file that changed or went missing is in the report. Then the
    files this build read, against git and NEEDS."""
    import importlib.util
    import subprocess
    spec = importlib.util.spec_from_file_location("fingerprint_raw", os.path.join(os.path.dirname(__file__), "fingerprint-raw.py"))
    F = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(F)
    read = set(READ)  # before the fingerprint, which opens every raw file
    here = os.getcwd()
    os.chdir(ROOT)
    try:
        rows = F.scan()
    finally:
        os.chdir(here)
    write_csv("raw_files.csv", RAW_COLS, rows)
    old_path = os.path.join(STD, "raw_files.csv")
    old = {r["path"]: r["sha256"] for r in read_csv(old_path)} if os.path.exists(old_path) else {}
    new = {p: h for p, _, h in rows}
    missing, added = sorted(set(old) - set(new)), sorted(set(new) - set(old))
    changed = sorted(p for p in set(old) & set(new) if old[p] != new[p])
    RAW_SUMMARY.update(files=len(rows), bytes=sum(b for _, b, _ in rows), missing=missing, changed=changed, new=added)
    check("every raw file of the last accepted build is still on disk", missing, stop=False)
    tracked = set(subprocess.run(["git", "ls-files", "-z"], cwd=ROOT, capture_output=True, text=True).stdout.split("\0"))
    outside = sorted(p for p in read if p not in tracked and not p.startswith(("node_modules" + os.sep, "scripts" + os.sep)) and "__pycache__" not in p)
    need_of = lambda p: next((n for n in NEEDS if p == n[0] or p.startswith(n[0].rstrip("/") + "/")), None)  # noqa: E731
    used = collections.Counter(need_of(p)[0] for p in outside if need_of(p))
    RAW_SUMMARY.update(read=len(read), outside=len(outside), used=dict(used))
    check("every file the build read is in git or on the list of what a build needs beyond git (NEEDS in build.py)", [p for p in outside if not need_of(p)])
    return {"raw files": len(rows), "missing": len(missing), "changed": len(changed), "new": len(added), "files read": len(read), "of them not in git": len(outside)}


STEPS = [("edits", step_edits), ("codes", step_codes), ("counties", step_counties), ("districts", step_districts), ("county_districts", step_county_districts), ("candidates", step_candidates), ("races", step_races), ("county", step_county), ("district", step_district), ("precinct", step_precinct), ("precinct_reported", step_precinct_reported), ("precinct_crosswalk", step_precinct_crosswalk), ("corrections", step_corrections), ("sources", step_sources), ("raw_files", step_raw_files)]


# ── report and accept ────────────────────────────────────────────────────────
def staged_files():
    out = []
    for base, _, files in os.walk(STAGE):
        for f in files:
            rel = os.path.relpath(os.path.join(base, f), STAGE)
            if rel not in ("REPORT.md", "checks.json", "build.json"):
                out.append(rel)
    return sorted(out)


def diff_csv(new_path, old_path):
    new = open(new_path).read().splitlines()
    if not os.path.exists(old_path):
        return {"rows": len(new) - 1, "added": len(new) - 1, "removed": 0, "was": 0, "new_file": True}
    old = open(old_path).read().splitlines()
    a, b = collections.Counter(old[1:]), collections.Counter(new[1:])
    return {"rows": len(new) - 1, "was": len(old) - 1, "added": sum((b - a).values()), "removed": sum((a - b).values()), "new_file": False}


def _keyed(rows, keys, val="votes"):
    out, seen = {}, collections.Counter()
    for r in rows:
        k = tuple(str(r[c]) for c in keys)
        seen[k] += 1
        out[k + (seen[k],)] = r[val]
    return out


def _table_rows(path):
    if path.endswith(".parquet"):
        import pyarrow.parquet as pq
        return pq.read_table(path).to_pylist()
    return read_csv(path)


CHANGE_KEYS = {  # level -> the columns that name one figure
    "totals": ["race_id", "round", "candidate", "name_as_filed", "party"],
    "county": ["race_id", "round", "place_id", "candidate", "slot"],
    "district": ["source", "race_id", "round", "place_id", "map", "slot"],
    "precinct_converted": ["race_id", "round", "place_id", "candidate", "slot"],
}


def changes():
    """What this build would change in the results, figure by figure: only files whose bytes differ are opened."""
    lines, summary = [], {}
    staged = staged_files()
    # races added and removed, by id
    new_r, old_r = {}, {}
    for rel in staged:
        if rel.startswith("races/") and rel[6:10].isdigit():
            for r in read_csv(os.path.join(STAGE, rel)):
                new_r[r["race_id"]] = r
    racedir = os.path.join(STD, "races")
    for f in sorted(os.listdir(racedir)) if os.path.isdir(racedir) else []:
        if f[:4].isdigit():
            for r in read_csv(os.path.join(racedir, f)):
                old_r[r["race_id"]] = r
    if new_r:
        added, removed = sorted(set(new_r) - set(old_r)), sorted(set(old_r) - set(new_r))
        moved = sorted(k for k in set(new_r) & set(old_r) if new_r[k] != old_r[k])
        summary["races"] = {"added": len(added), "removed": len(removed), "changed": len(moved)}
        if added or removed or moved:
            lines += ["", f"### Races: {len(added)} added, {len(removed)} removed, {len(moved)} changed", ""]
            lines += [f"- added: {k} ({new_r[k]['date'] or new_r[k]['year']}, total {new_r[k]['total_votes'] or 'no count'})" for k in added[:60]]
            lines += [f"- removed: {k}" for k in removed[:60]]
            for k in moved[:60]:
                d = "; ".join(f"{c} {old_r[k][c] or 'blank'} -> {new_r[k][c] or 'blank'}" for c in new_r[k] if new_r[k][c] != old_r[k].get(c))
                lines.append(f"- changed: {k}: {d}")
            if max(len(added), len(removed), len(moved)) > 60:
                lines.append("- (first 60 of each shown)")
    for level, keys in CHANGE_KEYS.items():
        rels = [rel for rel in staged if rel.startswith(level + "/") and os.path.basename(rel)[:1].isdigit() or (level == "precinct_converted" and rel.startswith(level + "/") and rel.endswith(".parquet"))]
        ch, add, rem, net = [], [], [], collections.Counter()
        for rel in rels:
            a, b = os.path.join(STAGE, rel), os.path.join(STD, rel)
            if os.path.exists(b) and open(a, "rb").read() == open(b, "rb").read():
                continue
            new = _keyed(_table_rows(a), keys)
            old = _keyed(_table_rows(b), keys) if os.path.exists(b) else {}
            for k in new.keys() | old.keys():
                nv, ov = new.get(k), old.get(k)
                if nv == ov or str(nv if nv is not None else "") == str(ov if ov is not None else ""):
                    continue
                label = " ".join(x for x in k[:-1] if x)
                n_, o_ = (int(nv) if str(nv or "").lstrip("-").isdigit() else 0), (int(ov) if str(ov or "").lstrip("-").isdigit() else 0)
                rid = k[keys.index("race_id")]
                net[rid] += n_ - o_
                if ov is None:
                    add.append(f"- added: {label}: {nv if nv not in ('', None) else 'no count'}")
                elif nv is None:
                    rem.append(f"- removed: {label}: {ov if ov not in ('', None) else 'no count'}")
                else:
                    ch.append(f"- {label}: {ov or 'blank'} -> {nv or 'blank'} ({n_ - o_:+,})")
        summary[level] = {"changed": len(ch), "added": len(add), "removed": len(rem), "races": len(net)}
        if ch or add or rem:
            lines += ["", f"### {level}: {len(ch)} figures changed, {len(add)} lines added, {len(rem)} removed, in {len(net)} races", ""]
            lines += sorted(ch)[:80] + sorted(add)[:80] + sorted(rem)[:80]
            if max(len(ch), len(add), len(rem)) > 80:
                lines.append("- (first 80 of each shown)")
                lines += ["", "Net vote change by race, largest first:", ""] + [f"- {k}: {v:+,}" for k, v in sorted(net.items(), key=lambda kv: -abs(kv[1]))[:40]]
    import corrections as K
    if K.APPLIED:
        lines += ["", f"### Corrections applied by this build: {len(K.APPLIED)}", ""] + [f"- {a[0]} {a[1]} {a[2]} {a[3]} {a[4]} {a[5]}: {a[7]} -> {a[8]} (source {a[6]})" for a in sorted(K.APPLIED)[:200]]
    return (lines or ["", "No result figure changes."]), summary


def report():
    lines = ["# Standard build report", "", f"Built {datetime.datetime.now().strftime('%Y-%m-%d %H:%M')}. Staged in `.standard-work/build/`; `data/standard/` is unchanged until the build is accepted.", "", "## Checks", ""]
    ran = {c["check"] for c in CHECKS}
    check("every row of explained.csv names a check of the build and an item that check still lists (remove the row once the item is fixed)",
          [f"{k[0]}: {k[1]}" for k in sorted(explained_rows()) if k not in EXPLAINED_USED and (k[0] in ran or not (os.environ.get("STANDARD_SKIP_PRECINCT") or os.environ.get("STANDARD_SKIP_REPORTED")))])
    stops = [c for c in CHECKS if not c["ok"] and c["level"] == "stop"]
    for c in CHECKS:
        mark = "pass" if c["ok"] else ("STOPS THE BUILD" if c["level"] == "stop" else "listed")
        lines.append(f"- {mark}: {c['check']}" + ("" if c["ok"] else f" ({c['count']}): " + "; ".join(c["examples"][:5])))
    if BY_RULE or EXPLAINED_USED:
        lines += ["", "## Gaps explained", "", "Items a written rule explains (places that do not add up to the race total: the state-certified total stays the figure), and items with a row in `data/edits/explained.csv`.", ""]
        lines += [f"- {level}, {rule}: {n:,} races" for (level, rule), n in sorted(BY_RULE.items())]
        by = collections.Counter(k[0] for k in EXPLAINED_USED)
        lines += [f"- explained.csv, {name}: {n:,}" for name, n in sorted(by.items())]
    change_lines, change_summary = changes()
    lines += ["", "## What changed"] + change_lines
    if SOURCE_SUMMARY:
        lines += ["", "## Sources in use", "", "Race totals are counted in races (a race with rows from two sources counts under each); county and precinct rows in rows (precinct: precincts of each file, once per source the file names). "
                  "`not recorded` is the stand-in source: rows whose origin was never written down. The full table by office, year and state is `sources_in_use.csv`; the data still on compiled or press sources is its rows of kind compiled, press and not_recorded.", "",
                  "| Level | Office | State, certified | County, official | State, unofficial | Compiled | Press | Not recorded |", "|---|---|---|---|---|---|---|---|"]
        lines += ["| " + " | ".join(f"{x:,}" if isinstance(x, int) else str(x) for x in r) + " |" for r in SOURCE_SUMMARY]
    if RAW_SUMMARY:
        r = RAW_SUMMARY
        lines += ["", "## Raw files", "", f"{r['files']:,} files under `data-entry/` ({r['bytes'] / 1e9:.1f} GB), against the list of the last accepted build (`raw_files.csv`): {len(r['missing'])} missing, {len(r['changed'])} changed, {len(r['new'])} new. "
                  "A changed or new file is the ordinary route for new data; read the list and see that each is one you meant."]
        for label in ("missing", "changed", "new"):
            if r[label]:
                lines += ["", f"**{label.capitalize()} ({len(r[label])})**", ""] + [f"- `{p}`" for p in r[label][:60]] + ([f"- and {len(r[label]) - 60:,} more"] if len(r[label]) > 60 else [])
        lines += ["", f"The build opened {r['read']:,} files of the repository to read; {r['outside']:,} of them are not in git" + (": " + "; ".join(f"`{k}` {v:,}" for k, v in sorted(r["used"].items())) if r["used"] else "") + "."]
    lines += ["", "## Files", "", "| File | Rows | Was | Added | Removed |", "|---|---|---|---|---|"]
    diffs = {}
    for rel in staged_files():
        if rel.endswith(".csv"):
            dd = diff_csv(os.path.join(STAGE, rel), os.path.join(STD, rel))
            diffs[rel] = dd
            lines.append(f"| {rel} | {dd['rows']} | {'new' if dd['new_file'] else dd['was']} | {dd['added']} | {dd['removed']} |")
    open(os.path.join(STAGE, "REPORT.md"), "w").write("\n".join(lines) + "\n")
    json.dump({"built": datetime.datetime.now().isoformat(timespec="seconds"), "checks": CHECKS}, open(os.path.join(STAGE, "checks.json"), "w"), indent=1)
    json.dump(ITEMS, open(os.path.join(os.path.dirname(STAGE), "check_items.json"), "w"), indent=0)
    json.dump({"ok": not stops, "diffs": diffs, "changes": change_summary}, open(os.path.join(STAGE, "build.json"), "w"), indent=1)
    return stops, diffs


# Files an earlier phase wrote that the build no longer writes: accept() removes them.
RETIRED = [
    "races/special_list_counties.csv",  # phase 2 stand-in; the rows are in county/ since phase 3
    "district/carried_figures.csv",  # one file per family in district/carried/ since 2026-12-23
]


def accept(note):
    info_path = os.path.join(STAGE, "build.json")
    if not os.path.exists(info_path):
        sys.exit("Nothing staged: run the build first.")
    info = json.load(open(info_path))
    if not info["ok"]:
        sys.exit("The staged build has a failed check that stops the build. Nothing accepted.")
    log_path = os.path.join(STD, "changes.csv")
    new_log = not os.path.exists(log_path)
    today = datetime.date.today().isoformat()
    changed = 0
    written = []
    with open(log_path, "a", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        if new_log:
            w.writerow(["date", "file", "rows", "was", "added", "removed", "sha256", "note"])
        for rel in staged_files():
            src, dst = os.path.join(STAGE, rel), os.path.join(STD, rel)
            data = open(src, "rb").read()
            if os.path.exists(dst) and open(dst, "rb").read() == data:
                continue
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            shutil.copyfile(src, dst)
            written.append(rel)
            dd = info["diffs"].get(rel, {})
            w.writerow([today, rel, dd.get("rows", ""), "" if dd.get("new_file") else dd.get("was", ""), dd.get("added", ""), dd.get("removed", ""), hashlib.sha256(data).hexdigest()[:16], note])
            changed += 1
        # A file the build has stopped writing is taken out here, by name, and the removal is logged.
        staged = set(staged_files())
        for rel in RETIRED:
            dst = os.path.join(STD, rel)
            if rel not in staged and os.path.exists(dst):
                os.remove(dst)
                w.writerow([today, rel, 0, "", "", "", "", f"file retired: {note}"])
                changed += 1
    shutil.copyfile(os.path.join(STAGE, "checks.json"), os.path.join(STD, "checks.json"))
    import seal
    sealed = seal.write()  # the list `npm run standard:check` compares the folder with
    print(f"accepted: {changed} file(s) written to or retired from data/standard/; {sealed} files sealed")
    after_accept(written)


def after_accept(written):
    """The browser files that are written from data/standard/ follow an accepted change at once, so a
    correction reaches every file that holds the figure. Page data made in `prebuild` (candidate and county
    pages, chamber margins) is rebuilt by `npm run prebuild`, which every build and deploy runs."""
    import subprocess
    if any(w.startswith(("races/", "totals/")) for w in written):
        r = subprocess.run(["npx", "tsx", "--conditions=react-server", "scripts/standard/write-state-leg-results.ts"], cwd=ROOT, capture_output=True, text=True)
        print("public/state-leg-results/: " + ((r.stdout.strip().splitlines() or ["written"])[-1] if r.returncode == 0 else "FAILED\n" + (r.stderr + r.stdout)[-3000:]))
    states = sorted({w.split("/")[2][:2] for w in written if w.startswith(("precinct_converted/", "precinct_splits/")) and w.endswith(".parquet")})
    if os.path.exists(PRECINCT_ACCEPT):
        # The precinct step's last words: the coverage grid's cells for the offices it matched to certified
        # figures, and the builders' files it took in, which are in the tables now.
        import precinct as P
        import precinct_match as PM
        todo = json.load(open(PRECINCT_ACCEPT))
        n = PM.apply_coverage(ROOT, todo["coverage"])
        if n:
            print(f"data/precincts/coverage.json: {n} cell(s) updated for offices matched to certified figures")
        for st, year in todo["taken"]:
            path = os.path.join(P.built_dir(ROOT), st, f"{year}.json")
            if os.path.exists(path):
                os.remove(path)
        if todo["taken"]:
            print(f"builders' folder: {len(todo['taken'])} file(s) taken into the tables and cleared")
        os.remove(PRECINCT_ACCEPT)
    if states:
        r = subprocess.run([sys.executable, os.path.join("scripts", "standard", "write-precinct-files.py"), "--write"] + states, cwd=ROOT, capture_output=True, text=True)
        print("public/precincts/results/: " + ((r.stdout.strip().splitlines() or ["written"])[-1] if r.returncode == 0 else "FAILED\n" + (r.stderr + r.stdout)[-3000:]))
    # Two page files made from the standard's precincts by scripts that need raw files kept out of git (the
    # 2026 district shares), so they cannot run in `prebuild` on the server: they follow the accepted tables here
    # (since 2027-01-01). The 2024 House and president vote in each county piece of the 2026 districts reads
    # public/precincts/results/{ST}/2024.json, rewritten just above; the 2026 Senate and governor by legislative
    # district read data/standard/precinct/2026.
    if any(w.startswith(("precinct_converted/2024/", "precinct_splits/2024/")) for w in written):
        r = subprocess.run([sys.executable, os.path.join("scripts", "build-house-2024-on-2026-lines.py")], cwd=ROOT, capture_output=True, text=True)
        print("data-entry/house_2024_pieces_2026_lines.csv: " + ("rewritten" if r.returncode == 0 else "FAILED\n" + (r.stderr + r.stdout)[-3000:]))
    if any(w.startswith("precinct/2026/") for w in written):
        r = subprocess.run([sys.executable, os.path.join("scripts", "statewide", "build_leg_gov_senate_2026.py"), "--write"], cwd=ROOT, capture_output=True, text=True)
        print("data-entry/state-leg-statewide-2026-own/: " + ((r.stdout.strip().splitlines() or ["written"])[-1] if r.returncode == 0 else "FAILED\n" + (r.stderr + r.stdout)[-3000:]))
    # One more reads the standard's Parquet files, which the server's Python has no reader for (no pyarrow): the 2012
    # president on today's House lines (county/ and district/; it reads the standard cache, rewritten first).
    if any(w.startswith(("county/", "district/", "races/", "totals/")) for w in written):
        r = subprocess.run(["npm", "run", "standard-cache"], cwd=ROOT, capture_output=True, text=True)
        if r.returncode == 0:
            r = subprocess.run([sys.executable, os.path.join("scripts", "project2012", "build-pres-2012-on-current-lines.py"), "--write"], cwd=ROOT, capture_output=True, text=True)
        print("data/districtPres2012.ts: " + ("rewritten" if r.returncode == 0 else "FAILED\n" + (r.stderr + r.stdout)[-3000:]))
    # Legislative seats summed from each year's own precincts (legislative WAR's own-year baseline, since 2027-01-02):
    # the as-reported layer's counted lines, the county rows' fill, the race list's districts and totals' slots.
    # About eight minutes; `npm run state-leg-ballot` in `prebuild` puts the file into the ballot table.
    if any(w.startswith(("precinct/", "county/", "races/", "totals/")) for w in written):
        r = subprocess.run([sys.executable, "build_native_seat_ballot.py"], cwd=os.path.join(ROOT, "scripts", "precincts"), capture_output=True, text=True)
        print("data/precincts/state-leg-ballot-native.json: " + ("rewritten" if r.returncode == 0 and "FAILED" not in r.stdout else "FAILED\n" + (r.stderr + r.stdout)[-3000:]))
    if written:
        print("next: `npm run prebuild` rebuilds the candidate and county page data; restart the dev server to drop its cached tables.")


def main():
    args = sys.argv[1:]
    if "--add-new-candidates" in args:
        # People named in results who are not on the list yet (see races.add_new_candidates).
        import races as R
        cur = race_files()
        import races_more as M
        names = R.Names(read_csv(os.path.join(EDITS, "candidate_names.csv")), read_csv(os.path.join(STD, "candidates.csv")), read_csv(os.path.join(EDITS, "candidate_in_race.csv")))
        first_rounds = json.load(open(os.path.join(ROOT, "data", "firstRoundResults.json")))
        fed = R.federal(cur, first_rounds, names, FIPS_STATE)
        R.stateleg(leg_files(STD), names, R.stateleg_first_rounds(ROOT))
        seats = M.Seats(read_csv(os.path.join(STD, "places", "districts.csv")))
        r26, t26, _, _, _, _ = M.results_2026(ROOT, names, seats, FIPS_STATE, first_rounds=first_rounds, leg_first_rounds=R.stateleg_first_rounds(ROOT))
        rsw, tsw, asw, _, _ = M.statewide(ROOT, names)
        sp = M.specials(ROOT, names, seats, r26 + rsw, t26 + tsw, {a[0]: a[1] for a in asw})
        M.first_round_file(ROOT, names, fed[0] + r26 + rsw + sp[0], fed[1] + t26 + tsw + sp[1])
        added, joined, held = R.add_new_candidates(names.misses, os.path.join(EDITS, "candidate_names.csv"), os.path.join(EDITS, "candidate_aliases.csv"), datetime.date.today().isoformat())
        os.makedirs(os.path.join(WORK, "review", "phase2"), exist_ok=True)
        log = os.path.join(WORK, "review", "phase2", "new_candidates.json")
        prev = json.load(open(log)) if os.path.exists(log) else {"added": [], "joined": [], "held": []}
        json.dump({"added": prev["added"] + added, "joined": prev["joined"] + joined, "held": held}, open(log, "w"), indent=1)
        print(f"new people {len(added)}, spellings joined to an existing person {len(joined)}, held (several people agree) {len(held)}")
        return
    if "--needs" in args:
        return needs()
    if "--accept" in args:
        i = args.index("--note") if "--note" in args else -1
        return accept(args[i + 1] if i >= 0 else "")
    only = set(args[args.index("--only") + 1].split(",")) if "--only" in args else None
    watch_reads()
    if only is None:
        shutil.rmtree(STAGE, ignore_errors=True)
    os.makedirs(STAGE, exist_ok=True)
    notes, took = [], []
    for name, fn in STEPS:
        if only and name not in only:
            continue
        t0 = time.time()
        out = fn()
        notes += out.pop("_notes", [])
        print(f"{name}: " + ", ".join(f"{k} {v:,}" for k, v in out.items()))
        took.append(f"{name} {time.time() - t0:.0f}s")
    t0 = time.time()
    stops, _ = report()
    import precinct_cache as PC
    if PC.STATS:
        print("cache  " + "; ".join(f"{step}: {v['taken']} taken, {v['computed']} computed" for step, v in sorted(PC.STATS.items())) + ("" if PC.ON else " (STANDARD_NO_CACHE: nothing kept)"))
    print("time  " + ", ".join(took + [f"report {time.time() - t0:.0f}s"]))
    for level, c in json.load(open(os.path.join(STAGE, "build.json")))["changes"].items():
        if any(v for k, v in c.items() if k != "races"):
            print(f"change  {level}: " + ", ".join(f"{k} {v:,}" for k, v in c.items()))
    for n in notes:
        print("note:", n)
    for c in CHECKS:
        if not c["ok"]:
            print(("STOP  " if c["level"] == "stop" else "list  ") + f"{c['check']} ({c['count']}): {'; '.join(c['examples'][:4])}")
    print(f"{sum(c['ok'] for c in CHECKS)}/{len(CHECKS)} checks pass; report: .standard-work/build/REPORT.md")
    sys.exit(1 if stops else 0)


if __name__ == "__main__":
    main()
