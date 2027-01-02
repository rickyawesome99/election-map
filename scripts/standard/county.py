"""County results (phase 3): each county file family -> rows of the county table.

One row = one candidate's votes in one county in one round of one race:
  race_id, round, place_id, candidate_id, candidate, party, slot, votes, estimated, source

Families read here:
- `party_sum_files`: president (all years in one file), Senate, Senate specials and governor
  (one file per year). They hold a Democratic-side, a Republican-side and an "other" sum per
  county: three rows, the two sides named after the candidate who holds that side in the race.

What a file holds that the rows do not give goes in `county_carried` (same idea as
races/carried_figures.csv): a county total that is not the sum of its three figures, and rows
filed under a code that is not a county.
"""
import collections
import csv
import glob
import os

SOURCE_COUNTY = "site_files_2026-12"  # the county files as the site held them; they record no source per row

COUNTY_COLS = ["race_id", "round", "place_id", "candidate_id", "candidate", "party", "slot", "votes", "estimated", "source"]
CARRIED_COLS = ["store", "race_id", "round", "place_id", "field", "on_file", "from_rows"]
FILE_COLS = ["store", "year", "state", "race_id", "round", "counties"]


def slim(filed, county_name):
    """What each file held, one line per file, year and state: the race and round its rows went to.
    A county name the file spells differently from the county list is returned as a carried figure."""
    groups, names, seen = collections.OrderedDict(), [], set()
    for store, y, st, place, name, rid, rnd, _ in filed:
        k = (store, str(y), st, rid, rnd)
        groups[k] = groups.get(k, 0) + 1
        if store in ("president", "senate", "senate_special", "governor", "house_county", "results_2026") and name != county_name.get(place, "") and (store, y, place) not in seen:
            seen.add((store, y, place))
            names.append([store, rid or str(y), rnd, place, "name", name, county_name.get(place, "")])
    return [list(k) + [n] for k, n in groups.items()], names

OTHER = "Other candidates"


class Races:
    """The staged races and totals, as the county step needs them."""

    def __init__(self, race_rows, total_rows):
        self.race = {r["race_id"]: r for r in race_rows}
        self.rounds = collections.defaultdict(lambda: collections.defaultdict(list))
        for t in total_rows:
            self.rounds[t["race_id"]][t["round"]].append(t)

    def side_sums(self, rid, rnd):
        rows = self.rounds[rid][rnd]
        return tuple(sum(int(t["votes"] or 0) for t in rows if t["slot"] == s) for s in "DR")

    def holder(self, rid, rnd, slot):
        """The one named candidate on a side in a round, or None when the side is empty or shared."""
        named = [t for t in self.rounds[rid][rnd] if t["slot"] == slot and t["name_as_filed"]]
        return named[0] if len(named) == 1 else None

    def closest_round(self, rid, dem, rep):
        """The round a file's county sums belong to: the one whose two side totals they are nearest.
        A county file is not always the deciding round (Alaska's 2022 Senate file is the first count)."""
        best = None
        for rnd in self.rounds[rid]:
            d, r = self.side_sums(rid, rnd)
            gap = abs(d - dem) + abs(r - rep)
            # ties go to the deciding round
            key = (gap, 0 if rnd == self.race[rid]["deciding_round"] else 1)
            if best is None or key < best[0]:
                best = (key, rnd)
        return best[1] if best else None


def _int(v):
    return int(float(v)) if v not in ("", None) else 0


def _side_rows(R, rid, rnd, place, dem, rep, oth, source):
    rows = []
    for slot, votes in (("D", dem), ("R", rep)):
        h = R.holder(rid, rnd, slot)
        rows.append([rid, rnd, place, h["candidate_id"] if h else "", h["candidate"] if h else "", h["party"] if h else slot, slot, votes, "", source])
    rows.append([rid, rnd, place, "", OTHER, "O", "O", oth, "", source])
    return rows


def name_lone_other(R, rows):
    """A county file of party columns files a race's third candidate as "Other candidates". Where the round's
    totals hold exactly one other line with votes, a person, not yet in the round's county rows, and the round's
    "Other candidates" rows add up to exactly that line's votes, the rows are that candidate's (a same-party
    runoff's second finalist, an independent who won). Returns the rows and the (race, round) pairs named."""
    by = collections.defaultdict(list)
    for i, r in enumerate(rows):
        by[(r[0], r[1])].append(i)
    named = []
    for (rid, rnd), idx in by.items():
        loose = [i for i in idx if rows[i][6] == "O" and not rows[i][3] and rows[i][4] == OTHER]
        if not loose or rid not in R.race:
            continue
        have = {rows[i][3] for i in idx if rows[i][3]}
        others = [t for t in R.rounds[rid][rnd] if t["slot"] == "O" and _int(t["votes"]) > 0 and t["candidate_id"] not in have]
        if len(others) != 1 or not others[0]["candidate_id"]:
            continue
        t = others[0]
        if sum(rows[i][7] for i in loose) != _int(t["votes"]):
            continue
        for i in loose:
            r = list(rows[i])
            r[3], r[4], r[5] = t["candidate_id"], t["candidate"], t["party"] or "O"
            rows[i] = r
        named.append((rid, rnd))
    return rows, named


def party_sum_files(root, R, counties):
    """President, Senate, Senate specials, governor: state, county_name, county_id, dem_Y, gop_Y, oth_Y, total_Y."""
    rows, carried, filed, problems = [], [], [], []
    families = [("president", "president", False, [os.path.join(root, "data", "county_presidential_results_2008_2024.csv")])]
    for store, office, special, pattern in (("senate", "senate", False, "county_senate_results_*.csv"), ("senate_special", "senate", True, "county_senate_special_results_*.csv"),
                                            ("governor", "governor", False, "county_governor_results_*.csv")):
        families.append((store, office, special, sorted(glob.glob(os.path.join(root, "data-entry", pattern)))))
    for store, office, special, paths in families:
        for path in paths:
            data = list(csv.DictReader(open(path, encoding="utf-8")))
            years = sorted({k[-4:] for k in data[0] if k.startswith("dem_")})
            for y in years:
                by_state = collections.defaultdict(list)
                for pos, r in enumerate(data):
                    v = [r[f"{k}_{y}"] for k in ("dem", "gop", "oth", "total")]
                    if all(x == "" for x in v):
                        # no such race in the county that year; in the all-years presidential file the county is still listed (Kalawao)
                        if store == "president":
                            carried.append([store, f"{y}-{r['state']}-{office}", "", r["county_id"], "blank", r["county_name"], ""])
                        continue
                    by_state[r["state"]].append((pos, r, [_int(x) for x in v]))
                for st, lines in by_state.items():
                    rid = _race_for(R, y, st, office, special=special) or f"{y}-{st}-{office}" + ("-special" if special else "")
                    known = rid in R.race
                    if not known and int(y) >= 2012:
                        problems.append(f"{store} {y} {st}: {len(lines)} county rows and no race {rid}")
                    rnd = "general"
                    if known:
                        rnd = R.closest_round(rid, sum(v[0] for _, _, v in lines), sum(v[1] for _, _, v in lines)) or "general"
                    for pos, r, (dem, rep, oth, total) in lines:
                        place = r["county_id"]
                        filed.append([store, y, st, place, r["county_name"], rid, rnd, pos])
                        if place not in counties:
                            problems.append(f"{store} {y} {st}: {place} ({r['county_name']}) is not a county")
                        if known:
                            rows += _side_rows(R, rid, rnd, place, dem, rep, oth, SOURCE_COUNTY)
                        else:  # 2008 president: the site holds no state totals for it, so the sides carry no names
                            rows += [[rid, rnd, place, "", "", "D", "D", dem, "", SOURCE_COUNTY], [rid, rnd, place, "", "", "R", "R", rep, "", SOURCE_COUNTY], [rid, rnd, place, "", OTHER, "O", "O", oth, "", SOURCE_COUNTY]]
                        if dem + rep + oth != total:
                            carried.append([store, rid, rnd, place, "total_votes", total, dem + rep + oth])
    return rows, carried, filed, problems


def roundtrip_party_sums(root, rows, carried, filed):
    """Every figure of the four party-sum families, rebuilt from the rows."""
    got = collections.defaultdict(lambda: [0, 0, 0])
    for r in rows:
        got[(r[0], r[1], r[2])]["DRO".index(r[6])] += r[7]
    total = {(c[1], c[2], c[3]): c[5] for c in carried if c[4] == "total_votes"}
    at = {(f[0], f[1], f[3]): (f[5], f[6]) for f in filed}
    diffs, n = [], 0
    files = [("president", os.path.join(root, "data", "county_presidential_results_2008_2024.csv"))]
    for store, pattern in (("senate", "county_senate_results_*.csv"), ("senate_special", "county_senate_special_results_*.csv"), ("governor", "county_governor_results_*.csv")):
        files += [(store, p) for p in sorted(glob.glob(os.path.join(root, "data-entry", pattern)))]
    for store, path in files:
        data = list(csv.DictReader(open(path, encoding="utf-8")))
        for y in sorted({k[-4:] for k in data[0] if k.startswith("dem_")}):
            for r in data:
                v = [r[f"{k}_{y}"] for k in ("dem", "gop", "oth", "total")]
                if all(x == "" for x in v):
                    continue
                n += 1
                key = at.get((store, y, r["county_id"]))
                if not key:
                    diffs.append(f"{store} {y} {r['county_id']}: not carried")
                    continue
                g = got[(key[0], key[1], r["county_id"])]
                have = g + [total.get((key[0], key[1], r["county_id"]), sum(g))]
                if have != [_int(x) for x in v]:
                    diffs.append(f"{store} {y} {r['county_id']}: file {v}, rows {have}")
    return n, diffs


def _race_for(R, year, st, office, special=False, district=None):
    """The race a county file's rows belong to. A file filed under the plain office may be that
    year's recall or special (Wisconsin governor 2012, Oregon governor 2016)."""
    base = f"{year}-{st}-{office}" + (f"-{district}" if district is not None else "")
    for rid in ([base + "-special"] if special else [base, base + "-recall", base + "-special"]):
        if rid in R.race:
            return rid
    return None


# ── U.S. House: one row set per district piece of a county ───────────────────
PIECE_COLS = ["race_id", "round", "place_id", "name_on_file", "source_on_file", "status", "geometry", "split", "file_set", "store", "position"]


# How a piece was sourced, as the pieces files label it, and the source that label names (step 1.5).
# `aggregate` names no publisher and keeps the stand-in source: the county lies in one district, so the figure is
# the county file's, whose source data/edits/row_sources.csv gives by state. `district` (a one-county district
# takes the race's total), `precinct` and `remainder` (worked out from other rows) are the site's own sums.
PIECE_SOURCE = {"openelections": "openelections", "openelections-precinct": "openelections", "wikipedia": "wikipedia", "medsl": "medsl",
                "indiana": "in_sos", "louisiana": "la_sos", "maine-rcv": "me_sos", "canvass": "state_election_office",
                "district": "site_derived", "precinct": "site_derived", "remainder": "site_derived"}


def piece_source(store, year, st, label):
    if store == "house_pieces_2012_2014" and st == "AK" and label == "aggregate":
        # scripts/project2012/build-alaska-boroughs.py: 2012 from the Harvard archive's precinct file, 2014 from OpenElections'
        return "heda" if str(year) == "2012" else "openelections"
    return PIECE_SOURCE.get(label, SOURCE_COUNTY)


def house_pieces(root, R, counties):
    """house_district_county_results*.csv: year, state, district, county_fips, dem, gop, oth, total, and how the piece was sourced."""
    rows, carried, details, problems = [], [], [], []
    files = [("house_pieces", os.path.join(root, "data-entry", "house_district_county_results.csv")),
             ("house_pieces_2012_2014", os.path.join(root, "data-entry", "house_district_county_results_2012_2014.csv")),
             ("house_pieces_2026", os.path.join(root, "data-entry", "results-2026", "house_district_county_results_2026.csv"))]
    for store, path in files:
        data = list(csv.DictReader(open(path, encoding="utf-8")))
        by_race = collections.defaultdict(list)
        for pos, r in enumerate(data):
            by_race[(r["year"], r["state"], r["district"])].append((pos, r))
        for (y, st, dist), lines in by_race.items():
            rid = _race_for(R, y, st, "house", district=int(dist))
            if not rid:
                problems.append(f"{store} {y} {st}-{dist}: {len(lines)} county rows and no race")
                continue
            rnd = R.closest_round(rid, sum(_int(r["dem"]) for _, r in lines), sum(_int(r["gop"]) for _, r in lines)) or "general"
            for pos, r in lines:
                place = AK_2026.get(r["county_fips"], r["county_fips"])
                dem, rep, oth, total = (_int(r[k]) for k in ("dem", "gop", "oth", "total"))
                if place not in counties:
                    problems.append(f"{store} {y} {st}-{dist}: {place!r} ({r['county_name']}) is not a county")
                rows += _side_rows(R, rid, rnd, place, dem, rep, oth, piece_source(store, y, st, r.get("source", "")))
                details.append([rid, rnd, place, r["county_name"], r.get("source", ""), r.get("status", ""), r.get("geometry", ""), r.get("split", ""), r.get("file_set", ""), store, pos])
                if r["county_fips"] != place:
                    carried.append([store, rid, rnd, place, "filed_under", r["county_fips"], ""])
                if dem + rep + oth != total:
                    carried.append([store, rid, rnd, r["county_fips"], "total_votes", total, dem + rep + oth])
    return rows, carried, details, problems


# The 2026 results files use the two census areas Valdez-Cordova was divided into in 2019; every
# other file, the county list and the maps use Valdez-Cordova, so their votes are filed there.
AK_2026 = {"02063": "02261", "02066": "02261"}


def house_county_file(root, rows, counties):
    """county_house_results_{year}.csv holds, per county, the sum of every district touching it,
    under its own two-side convention. Where that is not the sum of the pieces, the figure on file
    is carried; so is any row filed under a code that is not a county."""
    pieces = collections.defaultdict(lambda: [0, 0, 0])
    dists = collections.defaultdict(set)
    for r in rows:
        y, st, office, dist = r[0].split("-")[:4]
        if office == "house":
            pieces[(y, r[2])]["DRO".index(r[6])] += r[7]
            dists[(y, r[2])].add(int(dist))
    carried, filed, problems = [], [], []
    paths = sorted(glob.glob(os.path.join(root, "data-entry", "county_house_results_*.csv"))) + [os.path.join(root, "data-entry", "results-2026", "county_house_results_2026.csv")]
    for path in paths:
        y = path[-8:-4]
        listed, junk = set(), {}
        for pos, r in enumerate(csv.DictReader(open(path, encoding="utf-8"))):
            place = r["county_id"]
            v = [r[f"{k}_{y}"] for k in ("dem", "gop", "oth", "total")]
            filed.append(["house_county", y, r["state"], place, r["county_name"], "", "", pos])
            if all(x == "" for x in v):
                carried.append(["house_county", y, "", place, "blank", "1", ""])
                continue
            dem, rep, oth, total = (_int(x) for x in v)
            want = {"dem": dem, "rep": rep, "oth": oth, "total_votes": total}
            if f"districts_{y}" in r:
                want["districts"] = r[f"districts_{y}"]
            if place not in counties and place not in AK_2026:
                # not a county (overseas ballots, a city, a stray code): the row is kept whole, as the site shows it
                if place in junk:
                    problems.append(f"house county file {y}: two rows under {place!r}; the site shows the later one ({r['state']} {r['county_name']})")
                first = {c[4]: c[5] for c in junk.get(place, [])}  # the site names the code after the first row filed under it and shows the last row's figures
                junk[place] = [["house_county", y, "", place, f, x, ""] for f, x in list(want.items()) + [("state", first.get("state", r["state"])), ("name", first.get("name", r["county_name"]))]]
                continue
            key = (y, AK_2026.get(place, place))
            listed.add(key[1])
            p = pieces.get(key)
            if p is None:
                carried.append(["house_county", y, "", place, "no_pieces", "1", ""])
                p = [0, 0, 0]
            have = {"dem": p[0], "rep": p[1], "oth": p[2], "total_votes": sum(p), "districts": ";".join(str(d) for d in sorted(dists.get(key, ())))}
            if y == "2026":
                have["districts"] = str(len(dists.get(key, ())))  # the 2026 file gives the number of districts, not the list
            for field, on_file in want.items():
                if have.get(field) != on_file:
                    carried.append(["house_county", y, "", place, field, on_file, have.get(field, "")])
        for rows_ in junk.values():
            carried += rows_
        for (py, place) in pieces:
            if py == y and place not in listed:
                carried.append(["house_county", y, "", place, "not_listed", "1", ""])
    return carried, filed, problems



# ── Statewide offices ────────────────────────────────────────────────────────
def statewide(root, R, counties, alias):
    """statewide_county_results.csv: race_id (the statewide file's own), county_fips, dem, rep, oth, total."""
    rows, carried, filed, problems = [], [], [], []
    # The race's source in statewide_races.csv is the source its county rows were taken from: the builders write the
    # code of the county source they accepted, and the race's votes are the sum of those rows (scripts/statewide/build_results.py).
    from races_more import SW_SOURCE
    race_source = {r["race_id"]: SW_SOURCE.get(r["source"], SOURCE_COUNTY) for r in csv.DictReader(open(os.path.join(root, "data-entry", "statewide", "statewide_races.csv"), encoding="utf-8"))}
    by_race = collections.defaultdict(list)
    for pos, r in enumerate(csv.DictReader(open(os.path.join(root, "data-entry", "statewide", "statewide_county_results.csv"), encoding="utf-8"))):
        by_race[r["race_id"]].append((pos, r))
    for old, lines in by_race.items():
        rid = alias.get(old)
        if not rid:
            problems.append(f"statewide {old}: {len(lines)} county rows and no race")
            continue
        rnd = R.closest_round(rid, sum(_int(r["dem_votes"]) for _, r in lines), sum(_int(r["rep_votes"]) for _, r in lines)) or "general"
        for pos, r in lines:
            place = r["county_fips"]
            dem, rep, oth, total = (_int(r[k]) for k in ("dem_votes", "rep_votes", "oth_votes", "total_votes"))
            filed.append(["statewide", r["year"], r["state"], place, old, rid, rnd, pos])
            if place not in counties:
                problems.append(f"statewide {old}: {place!r} is not a county")
                for field, v in (("dem", dem), ("rep", rep), ("oth", oth), ("total_votes", total)):
                    carried.append(["statewide", rid, rnd, place, field, v, ""])
                continue
            rows += _side_rows(R, rid, rnd, place, dem, rep, oth, race_source.get(old, SOURCE_COUNTY))
            if dem + rep + oth != total:
                carried.append(["statewide", rid, rnd, place, "total_votes", total, dem + rep + oth])
    return rows, carried, filed, problems


# ── 2026: one row per candidate per county ───────────────────────────────────
KIND_SOURCE = {"direct": "state_election_office", "civicapi": "civicapi", "certified": "ap_certified", "roster": "ap_roster"}


def results_2026(root, R, counties, alias, race_source):
    """results-2026/counties.csv: office, race_id, county_fips, candidate, party_simple, votes, county_total.
    Each candidate is the race's candidate of the same name as filed; the rest of a county's
    total is its "Other candidates" row."""
    rows, carried, filed, problems = [], [], [], []
    by_place = collections.defaultdict(list)
    file_total = collections.Counter()
    for pos, r in enumerate(csv.DictReader(open(os.path.join(root, "data-entry", "results-2026", "counties.csv"), encoding="utf-8"))):
        if not by_place[(r["office"], r["race_id"], r["county_fips"])]:
            file_total[(r["office"], r["race_id"])] += _int(r["county_total"])
        by_place[(r["office"], r["race_id"], r["county_fips"])].append((pos, r))
    round_of = {}
    merged = collections.defaultdict(list)
    for (office, old, fips), lines in by_place.items():
        merged[(office, old, AK_2026.get(fips, fips))].append((fips, lines))
    for (office, old, place), parts in merged.items():
        rid = alias.get(f"results2026-{office}-{old}")
        if not rid:
            problems.append(f"2026 {office} {old}: county rows and no race")
            continue
        # The round the county file holds: the race's round whose votes are nearest the file's (Alaska's House
        # counties are the first choices, Louisiana's runoff seats the runoff). Its candidates are found under any
        # spelling the race files them by.
        if rid not in round_of:
            size = {x: sum(_int(t["votes"]) for t in ts) for x, ts in R.rounds[rid].items()}
            own = "general" if "general" in size else R.race[rid]["deciding_round"]  # the round the 2026 results file's own lines are
            round_of[rid] = min(size, key=lambda x: (abs(size[x] - file_total[(office, old)]), x != own)) if size else "general"
        rnd = round_of[rid]
        in_round = {t["candidate_id"]: t for t in R.rounds[rid].get(rnd, []) if t["candidate_id"]}
        named = {}
        for ts in R.rounds[rid].values():
            for t in ts:
                if t["name_as_filed"]:
                    named.setdefault(t["name_as_filed"], in_round.get(t["candidate_id"], t))
        named.update({t["name_as_filed"]: t for t in R.rounds[rid].get(rnd, []) if t["name_as_filed"]})
        if place not in counties:
            problems.append(f"2026 {office} {old}: {place!r} is not a county")
        # the source of the 2026 results file's own lines (a round added from another list has its own)
        own_round = "general" if "general" in R.rounds[rid] else R.race[rid]["deciding_round"] if rid in R.race else "general"
        source = next((t["source"] for t in R.rounds[rid].get(own_round, [])), None) if rid in race_source else None
        source = source or race_source.get(rid, SOURCE_COUNTY)
        if source == "state_election_office" and all(r["source"].startswith("civicAPI") for _, ls in parts for _, r in ls):
            source = "civicapi"   # Alaska: the state's count by House district, with the feed's borough rows kept under it
        votes = collections.OrderedDict()
        total = 0
        for fips, lines in parts:
            total += _int(lines[0][1]["county_total"])
            if len({r["county_total"] for _, r in lines}) > 1:
                problems.append(f"2026 {office} {old} {fips}: more than one county total on file")
            for pos, r in lines:
                votes[r["candidate"]] = votes.get(r["candidate"], 0) + _int(r["votes"])
                filed.append(["results_2026", "2026", r["state"], fips, r["county_name"], rid, rnd, pos])
            if fips != place:
                carried.append(["results_2026", rid, rnd, place, "filed_under", fips, _int(lines[0][1]["county_total"])])
        listed = 0
        for name, v in votes.items():
            t = named.get(name)
            if not t:
                # a line the county file has and the race file does not: kept under its own name. A write-in total
                # is not a candidate and is expected; any other name is listed.
                if "write" not in name.lower():
                    problems.append(f"2026 {rid} {place}: {name!r} is not a candidate of the race")
                t = {"candidate_id": "", "candidate": name, "party": "W" if "write" in name.lower() else "O", "slot": "O"}
            rows.append([rid, rnd, place, t["candidate_id"], t["candidate"], t["party"], t["slot"], v, "", source])
            listed += v
        if total > listed:
            rows.append([rid, rnd, place, "", OTHER, "O", "O", total - listed, "", source])
        elif listed > total:
            carried.append(["results_2026", rid, rnd, place, "total_votes", total, listed])
    return rows, carried, filed, problems, {(rid, rnd) for rid, rnd in round_of.items() if rnd != "general"}


# ── First rounds: every candidate, per county ────────────────────────────────
def first_rounds(root, R, counties, alias, on_file=()):
    """data/firstRoundResults.json: the first count of a race decided by a runoff or by ranked choice."""
    import json
    rows, problems, used = [], [], []
    data = json.load(open(os.path.join(root, "data", "firstRoundResults.json"), encoding="utf-8"))
    for key, fr in data.items():
        rid = alias.get(key)
        if not rid:
            problems.append(f"first round {key}: no race")
            continue
        names = [c["name"] for c in fr["candidates"]]
        # the round of the race that lists these candidates and is not the deciding one, else the deciding one
        fits = [rnd for rnd, ts in R.rounds[rid].items() if set(names) <= {t["name_as_filed"] for t in ts}]
        fits.sort(key=lambda rnd: rnd == R.race[rid]["deciding_round"])
        if not fits:
            label = fr.get("label", "").lower()
            rnd = "primary" if "primary" in label else "rcv_first" if fr.get("mode") or "choice" in label else "general"
            problems.append(f"first round {key}: its candidates are not a round of {rid}; county rows filed as {rnd}")
            by_name = {}
        else:
            rnd = fits[0]
            by_name = {t["name_as_filed"]: t for t in R.rounds[rid][rnd]}
        used.append([key, rid, rnd])
        # the file names where each first count came from (the same rule as the race totals, races.py)
        src = fr.get("source", "")
        fr_source = "la_sos" if "Louisiana" in src else "me_sos" if "Maine" in src else "ak_doe" if "Alaska" in src else "mit_precinct_returns" if "MIT" in src else SOURCE_COUNTY
        if (rid, rnd) in on_file:
            continue  # the 2026 county file already holds this round's counties (the first-round file was built from it)
        for c in fr.get("counties", []):
            place = c["fips"]
            if place not in counties:
                problems.append(f"first round {key}: {place!r} is not a county")
            for cand, v in zip(fr["candidates"], c["votes"]):
                t = by_name.get(cand["name"])
                party = t["party"] if t else (cand["party"] if cand["party"] in "DRLGI" else "O")
                rows.append([rid, rnd, place, t["candidate_id"] if t else "", t["candidate"] if t else cand["name"], party, t["slot"] if t else (party if party in "DR" else "O"), v, "", fr_source])
            rest = c["total"] - sum(c["votes"])
            if rest > 0:
                rows.append([rid, rnd, place, "", OTHER, "O", "O", rest, "", fr_source])
            elif rest < 0:
                problems.append(f"first round {key} {place}: candidates exceed the county total by {-rest}")
    return rows, used, problems


# ── Special elections: the list's county rows, filed by county name ──────────
def special_counties(root, R, counties_by_name, special_alias, statewide_filed, standard_name):
    """data-entry/specials/special_county_results.csv: special_id, county (a name), dem, rep, other, total.
    A special whose race already has county rows from another file (Alabama's 2017 Senate special)
    is not loaded twice: the list's rows are compared with those and any difference is carried."""
    rows, carried, filed, problems = [], [], [], []
    by_special = collections.defaultdict(list)
    for pos, r in enumerate(csv.DictReader(open(os.path.join(root, "data-entry", "specials", "special_county_results.csv"), encoding="utf-8"))):
        by_special[r["special_id"].strip()].append((pos, r))
    for sid, lines in by_special.items():
        rid = special_alias.get(sid)
        if not rid:
            problems.append(f"special {sid}: {len(lines)} county rows and no race")
            continue
        st = R.race[rid]["state"]
        rnd = R.closest_round(rid, sum(_int(r["dem_votes"]) for _, r in lines), sum(_int(r["rep_votes"]) for _, r in lines)) or "general"
        listed = [r["county"] for _, r in lines]
        if listed != sorted(listed):  # the page lists the counties as the file does; a file not in name order has its order carried
            ids = [counties_by_name.get((st, _name_key(n)), n) for n in listed]
            carried.append(["special_list", rid, rnd, "", "order", ";".join(ids), ""])
        for pos, r in lines:
            place = counties_by_name.get((st, _name_key(r["county"])), "")  # "Baltimore City" is the city, "Baltimore" the county
            dem, rep, oth, total = (_int(r[k]) for k in ("dem_votes", "rep_votes", "other_votes", "total_votes"))
            filed.append(["special_list", rid[:4], st, place, r["county"], rid, rnd, pos])
            if not place:
                problems.append(f"special {sid}: {r['county']!r} is not a county of {st}")
                for field, v in (("dem", dem), ("rep", rep), ("oth", oth), ("total_votes", total)):
                    carried.append(["special_list", rid, rnd, r["county"], field, v, ""])
                continue
            if r["county"] != standard_name[place]:  # the list's own spelling of the county
                carried.append(["special_list", rid, rnd, place, "name", r["county"], standard_name[place]])
            have = statewide_filed.get((rid, rnd, place))
            if have is not None:
                for field, v, h in zip(("dem", "rep", "oth"), (dem, rep, oth), have):
                    if v != h:
                        carried.append(["special_list", rid, rnd, place, field, v, h])
            else:
                # every row of the list's county file is a "By county" table of the special's Wikipedia article (scripts/specials/county_tables.py)
                rows += _side_rows(R, rid, rnd, place, dem, rep, oth, "wikipedia")
            if dem + rep + oth != total:
                carried.append(["special_list", rid, rnd, place, "total_votes", total, dem + rep + oth])
    return rows, carried, filed, problems


def first_round_file(root, R, counties):
    """data-entry/first_rounds/counties.csv: race_id, round, county_fips, candidate (as in totals.csv), votes,
    estimated (1 where the row is worked out, not read from a count), source (blank: the source of the round's
    total; given where the county rows come from another document than the total)."""
    path = os.path.join(root, "data-entry", "first_rounds", "counties.csv")
    rows, problems = [], []
    if not os.path.exists(path):
        return rows, problems
    for r in csv.DictReader(open(path, encoding="utf-8")):
        rid, rnd, place = r["race_id"], r["round"], r["county_fips"]
        if rid not in R.race:
            problems.append(f"first-round file {rid}: no race")
            continue
        t = next((t for t in R.rounds[rid][rnd] if t["name_as_filed"] == r["candidate"]), None)
        if not t:
            problems.append(f"first-round file {rid} {rnd}: {r['candidate']!r} is not a candidate of the race in that round")
            continue
        if place not in counties:
            problems.append(f"first-round file {rid}: {place!r} is not a county")
            continue
        est = (r.get("estimated") or "").strip()
        if est not in ("", "1"):
            problems.append(f"first-round file {rid} {place}: estimated is {est!r}, not 1 or blank")
            continue
        rows.append([rid, rnd, place, t["candidate_id"], t["candidate"], t["party"], t["slot"], _int(r["votes"]), est, (r.get("source") or "").strip() or t["source"]])
    return rows, problems


def leg_own_precincts(root, R, counties, on_file=()):
    """data-entry/state-leg-county-own-precincts/{year}.csv: regular legislative races by county, summed from that
    year's own precincts by scripts/build-state-leg-county-own-precincts.py (race_id, round, county_fips,
    candidate as filed, slot, votes, source). A round that another county file already holds is left to that file."""
    import glob
    rows, problems = [], []
    held = set(on_file)
    # the state's own county canvass first (scripts/build-state-leg-county-state-files.py): a round it holds is not read from the precinct sums
    paths = sorted(glob.glob(os.path.join(root, "data-entry", "state-leg-county-state-files", "??-2*.csv"))) + [None] + sorted(glob.glob(os.path.join(root, "data-entry", "state-leg-county-own-precincts", "2*.csv")))
    from_state = set()
    for path in paths:
        if path is None:
            held |= from_state
            continue
        for r in csv.DictReader(open(path, encoding="utf-8")):
            rid, rnd, place = r["race_id"], r["round"], r["county_fips"]
            if (rid, rnd) in held:
                continue
            from_state.add((rid, rnd))
            if rid not in R.race:
                problems.append(f"legislature own-precinct file {rid}: no race")
                continue
            t = next((t for t in R.rounds[rid][rnd] if t["name_as_filed"] == r["candidate"] and t["slot"] == r["slot"]), None)
            if not t:
                problems.append(f"legislature own-precinct file {rid} {rnd}: {r['candidate']!r} is not a candidate of the race in that round")
                continue
            if place not in counties:
                problems.append(f"legislature own-precinct file {rid}: {place!r} is not a county")
                continue
            rows.append([rid, rnd, place, t["candidate_id"], t["candidate"], t["party"], t["slot"], _int(r["votes"]), (r.get("estimated") or "").strip(), r["source"]])
    return rows, problems


def president_districts(root, R, county_ids):
    """data-entry/president_district_county_canvass.csv: the electoral-vote districts of Maine and Nebraska by
    county, as the state's canvass prints them (a county split between two districts has a row under each).
    year, state, district, county_fips, county_name, dem, rep, other, total, note, source_url."""
    rows, problems = [], []
    path = os.path.join(root, "data-entry", "president_district_county_canvass.csv")
    for r in csv.DictReader(open(path, encoding="utf-8")):
        rid = f"{r['year']}-{r['state']}-president-{r['district']}"
        if rid not in R.race:
            problems.append(f"president by district {rid}: county rows and no race")
            continue
        if r["county_fips"] not in county_ids:
            problems.append(f"president by district {rid}: {r['county_name']!r} is not a county of {r['state']}")
            continue
        dem, rep, oth = _int(r["dem"]), _int(r["rep"]), _int(r["other"])
        if dem + rep + oth != _int(r["total"]):
            problems.append(f"president by district {rid}: {r['county_name']} adds up to {dem + rep + oth}, the file says {r['total']}")
        rows += _side_rows(R, rid, "general", r["county_fips"], dem, rep, oth, "state_election_office")
    return rows, problems


def _name_key(name):
    import re
    return re.sub(r"[^a-z0-9]", "", re.sub(r"\s+(county|parish|borough|census area|municipality|city and borough)$", "", name.strip().lower()))


# ── Named third candidates ───────────────────────────────────────────────────
def third_candidates(root, R, rows, names_resolve):
    """county_third_candidates.csv names a candidate inside a county's "other" figure. The named
    row is added and taken out of that county's "Other candidates" row; where it is larger than
    the "other" figure on file, the rows are left alone and the figure is carried."""
    index = {}
    for i, r in enumerate(rows):
        # a race with two rounds in the county rows: the round whose "other" figure is larger (the first count)
        if r[4] == OTHER and ((r[0], r[2]) not in index or r[7] > rows[index[(r[0], r[2])]][7]):
            index[(r[0], r[2])] = i
    added, carried, problems, filed = [], [], [], []
    for pos, c in enumerate(csv.DictReader(open(os.path.join(root, "data-entry", "county_third_candidates.csv"), encoding="utf-8"))):
        rid = _race_for(R, c["year"], c["state"], c["office"], special=c["special"] == "1", district=(int(c["district"]) if c["district"].isdigit() else c["district"]) if c["district"] else None)
        filed.append(["third_candidates", c["year"], c["state"], c["fips"], c["candidate"], rid or "", "", pos])
        i = index.get((rid, c["fips"]))
        if rid is None or i is None:
            problems.append(f"third candidate {c['candidate']} {c['office']} {c['year']} {c['state']} {c['fips']}: no county row to take it from")
            carried.append(["third_candidates", rid or f"{c['year']}-{c['state']}-{c['office']}", "", c["fips"], f"votes:{c['candidate']}|{c['party']}|{c['source']}", c["votes"], ""])
            continue
        v = _int(c["votes"])
        other = rows[i]
        if v > other[7]:
            problems.append(f"third candidate {c['candidate']} {rid} {c['fips']}: {v} votes, more than the county's other figure {other[7]}")
            carried.append(["third_candidates", rid, other[1], c["fips"], f"votes:{c['candidate']}|{c['party']}|{c['source']}", v, other[7]])
            continue
        in_race = next((t for ts in R.rounds[rid].values() for t in ts if t["name_as_filed"] == c["candidate"] or t["candidate"] == c["candidate"]), None)
        cid, name = (in_race["candidate_id"], in_race["candidate"]) if in_race else names_resolve(c["candidate"], c["state"], int(c["year"]), rid)
        party = c["party"] if c["party"] in "DRLGI" else "O"
        other[7] -= v
        # "wikipedia-pct": votes worked out from a published percentage, so an estimate
        added.append([rid, other[1], c["fips"], cid, name, party, "O", v, 1 if c["source"].endswith("-pct") else "", c["source"].replace("-pct", "")])
        carried.append(["third_candidates", rid, other[1], c["fips"], f"named:{c['candidate']}|{c['party']}|{c['source']}", v, pos])  # from_rows holds the line's place in the file
    return added, carried, filed, problems


def county_names(county_rows):
    """(state, name key) -> county id. An independent city is reached as "X City"; by its bare name too when no county shares it."""
    out = {}
    for r in county_rows:
        if r["kind"] == "city":
            out[(r["state"], _name_key(r["name"]) + "city")] = r["county_id"]
    for r in county_rows:
        if r["kind"] != "city":
            out[(r["state"], _name_key(r["name"]))] = r["county_id"]
    for r in county_rows:
        if r["kind"] == "city":
            out.setdefault((r["state"], _name_key(r["name"])), r["county_id"])
    return out


def write_parquet(path, rows):
    """One year's county rows, sorted so that equal values sit together (small files, fast scans)."""
    import pyarrow as pa
    import pyarrow.parquet as pq
    rows = sorted(rows, key=lambda r: (r[0], r[1], r[2]))  # stable: within a county, the order the source lists the candidates
    cols = [list(c) for c in zip(*rows)] if rows else [[] for _ in COUNTY_COLS]
    # No column is nullable: a blank is an empty string (no candidate id for a write-in or a party sum).
    types = [pa.string(), pa.string(), pa.string(), pa.string(), pa.string(), pa.string(), pa.string(), pa.int32(), pa.bool_(), pa.string()]
    cols[8] = [bool(x) for x in cols[8]]
    schema = pa.schema([pa.field(name, t, nullable=False) for name, t in zip(COUNTY_COLS, types)])
    table = pa.table([pa.array(c, t) for c, t in zip(cols, types)], schema=schema)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    pq.write_table(table, path, compression="zstd", use_dictionary=True, write_statistics=False, data_page_version="1.0")
    return len(rows)


def house_county_notes(root):
    """The notes and flags the House county file's generator attached by hand to a county and year
    (a same-party race inside the county's total; a seat with no votes printed). A source file kept by
    hand since 2026-12-23 (data-entry/county_house_notes.json): a new note is a new entry in it."""
    import json
    data = json.load(open(os.path.join(root, "data-entry", "county_house_notes.json"), encoding="utf-8"))
    # A county whose whole House total is a seat with no votes printed keeps the 100/0 result the file gave it.
    return [[x["year"], x["fips"], x.get("samePartyNote") or "", "" if x.get("votesKnown") is None else int(x["votesKnown"]), x.get("demPct", ""), x.get("repPct", ""), x.get("margin", "")] for x in data]


def prefer_candidate_rows(side_rows, cand_rows, store_of):
    """Where one round of a race has county rows both as two sides and an "other" figure and as
    one row per candidate (a first count; the 2026 House), the per-candidate rows are kept. The
    two-side figures are then read off them; any that the candidates' rows do not give is carried."""
    have = collections.defaultdict(lambda: [0, 0, 0])
    rounds = set()
    for r in cand_rows:
        have[(r[0], r[1], r[2])]["DRO".index(r[6])] += r[7]
        rounds.add((r[0], r[1]))
    kept, carried = [], []
    mine = collections.defaultdict(lambda: [0, 0, 0])
    for r in side_rows:
        if (r[0], r[1]) in rounds:
            mine[(r[0], r[1], r[2])]["DRO".index(r[6])] += r[7]
        else:
            kept.append(r)
    for (rid, rnd, place), v in mine.items():
        h = have.get((rid, rnd, place))
        for field, on_file, from_rows in zip(("dem", "rep", "oth"), v, h or ("", "", "")):
            if on_file != from_rows:
                carried.append([store_of(rid, rnd), rid, rnd, place, field, on_file, from_rows])
    return kept, carried
