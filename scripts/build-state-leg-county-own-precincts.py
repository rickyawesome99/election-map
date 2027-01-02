"""Regular legislative races by county from that year's own precincts (2026-12-29).

Every precinct of the standard's as-reported tables is filed under its county, so a legislative
race's county figures are a plain sum of its precinct lines. A race is taken only where that sum
gives back the race's own total, candidate by candidate.

Reads   data/standard/races/{year}.csv, totals/{year}.csv      (the races and their certified lines)
        data/standard/precinct/{year}/{ST}.parquet             (as-reported precinct lines; read only)
        data/standard/places/counties.csv
Writes  data-entry/state-leg-county-own-precincts/{year}.csv   race_id, round, county_fips, candidate, slot, votes, source
        data-entry/state-leg-county-own-precincts/report.csv   one line per state and year: races, taken, why not

A race is taken from one precinct table (the first of state office, OpenElections, MIT returns, VEST, Harvard
archive that passes) when all of these hold:
  - it is a regular state house or state senate race with a count, read in its deciding round `general`;
  - every precinct line of the race sits in a county on the standard's list;
  - every Democratic and Republican candidate of the race is found in the table, and each one's precinct sum
    is exactly the certified figure;
  - no other named candidate's precinct sum is over the certified figure (one that falls short is left out, not guessed);
  - the county lines written pass the standard's rule for places against the race total (within_rules below).
Lines the table could not put on a candidate (write-ins, scatter) are left out. A race whose lines carry no
names (party sums) is taken by side: the table's Democratic and Republican sums against the two party lines.
Where a table carries a total line beside by-mode lines, the total lines are read alone. A county where
the race's lines hold no votes at all is not written (some tables list a race under every county).

A race not taken that way whose precinct lines all sit in one county, and whose Democratic and Republican lines
add up to within 0.5% of the certified figures (or all its lines, to the race's whole vote, where the table's lines
carry no party or no name: Nebraska's nonpartisan ballot), lies inside that county: each certified line is its county
figure (2026-12-30). In Hawaii a county is an island or a group of islands and no district crosses
the sea between two, so there the precinct lines' county is enough, whatever their votes (2026-12-30, build 147).

Alaska (2016 on): boroughs and census areas, with each district's absentee, early and question ballots divided
among its boroughs (alaska below); such rows are marked estimated.

2024 has no as-reported table in the standard: its races are read from MIT's 2024 precinct returns
(data-entry/precincts/raw/medsl/2024/), the file most 2024 legislative totals were summed from (medsl_2024 below).

  python3 scripts/build-state-leg-county-own-precincts.py            # report only
  python3 scripts/build-state-leg-county-own-precincts.py --write
"""
import collections
import csv
import os
import sys
import warnings

import pandas as pd

warnings.simplefilter("ignore")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# STANDARD_DIR=.standard-work/build reads a staged build (after a totals change that is not yet accepted)
STD = os.environ.get("STANDARD_DIR") or os.path.join(ROOT, "data", "standard")
OUT = os.path.join(ROOT, "data-entry", "state-leg-county-own-precincts")
# the precinct table's label -> the source the county rows are filed under, in the order tried
SOURCES = [("official", "state_election_office"), ("oe", "openelections"), ("table", "mit_precinct_returns"), ("vest", "vest"), ("heda", "heda")]


def near(a, b):
    """Exact since 2026-12-29: races taken within 5 votes or 0.1% held county figures that differed from the
    state's county canvass by small amounts (Texas 2020 and 2022, about one race in seven)."""
    return a == b


def take(lines, cert):
    """lines: the race's precinct lines of one table. cert: the race's general-round lines.
    Returns (rows, None) or (None, reason). rows: (county, name_as_filed, slot, votes)."""
    named = [t for t in cert if t["candidate_id"]]
    major = [t for t in cert if t["slot"] in ("D", "R")]
    if not major:
        # a race with no Democrat or Republican (independents, Vermont's Progressives): every named line with
        # votes is held to the exact rule in their place
        major = [t for t in cert if t["candidate_id"] and t["v"] > 0]
        if not major:
            return None, "no Democratic or Republican line"
    if named and all(t["candidate_id"] for t in major):
        # A certified candidate filed in the table under another name (a changed surname) is the table's one
        # unclaimed candidate on the same side whose precincts add up to exactly the certified figure.
        have = set(lines.candidate_id)
        claimed = {t["candidate_id"] for t in named}
        for t in major:
            if t["candidate_id"] not in have and t["v"] > 0:
                free = lines[(lines.slot == t["slot"]) & ~lines.candidate_id.isin(claimed) & (lines.candidate_id != "")]
                sums_free = free.groupby("candidate_id").votes.sum()
                hit = [c for c, v in sums_free.items() if int(v) == t["v"]]
                if not hit:
                    # ... or filed on another side (Minnesota 2022 Senate 39: the DFL candidate, under a former
                    # surname, carries no party in the table): the one unclaimed candidate of any side with exactly
                    # the certified figure
                    anyside = lines[~lines.candidate_id.isin(claimed) & (lines.candidate_id != "") & (lines.slot != t["slot"])]
                    alt = [c for c, v in anyside.groupby("candidate_id").votes.sum().items() if int(v) == t["v"]]
                    hit = alt if len(alt) == 1 else []
                if len(hit) == 1:
                    lines = lines.assign(candidate_id=lines.candidate_id.where(lines.candidate_id != hit[0], t["candidate_id"]))
                elif not hit:
                    # ... or the table's lines on that side that carry no person at all (a name the table spells
                    # another way), where they add up to exactly the certified figure.
                    blank = (lines.slot == t["slot"]) & (lines.candidate_id == "")
                    if blank.any() and int(lines[blank].votes.sum()) == t["v"]:
                        lines = lines.assign(candidate_id=lines.candidate_id.where(~blank, t["candidate_id"]))
                    else:
                        # ... or, on another side, the one printed name with no person whose lines add up to
                        # exactly the certified figure (Minnesota 2022 Senate 39: "MARY K KUNESH", no party)
                        loose = lines[(lines.candidate_id == "") & (lines.slot != t["slot"])]
                        by_name = loose.groupby(loose.candidate.astype(str)).votes.sum()
                        fits = [n for n, v in by_name.items() if int(v) == t["v"]]
                        if len(fits) == 1:
                            pick = (lines.candidate_id == "") & (lines.candidate.astype(str) == fits[0])
                            lines = lines.assign(candidate_id=lines.candidate_id.where(~pick, t["candidate_id"]))
        # A candidate the table names in some counties and not in others: the lines of that side with no person
        # complete the candidate where the two together add up to exactly the certified figure.
        for t in major:
            if t["candidate_id"] in set(lines.candidate_id) and t["v"] > 0:
                own = int(lines[lines.candidate_id == t["candidate_id"]].votes.sum())
                blank = (lines.slot == t["slot"]) & (lines.candidate_id == "")
                if own != t["v"] and blank.any() and own + int(lines[blank].votes.sum()) == t["v"]:
                    lines = lines.assign(candidate_id=lines.candidate_id.where(~blank, t["candidate_id"]))
        # A candidate beyond the Democrat and Republican who is in no line of the table: the one printed name with
        # no person whose lines add up to exactly the certified figure (Minnesota 2012 Senate 62, Blair as
        # "INDEPENDENCE CANDIDATE"; Ohio 2020 House 51, Hamilton, a write-in candidate, as "WRITEIN").
        for t in named:
            if t["slot"] in ("D", "R") or t["v"] <= 0 or t["candidate_id"] in set(lines.candidate_id):
                continue
            loose = lines[lines.candidate_id == ""]
            by_name = loose.groupby(loose.candidate.astype(str)).votes.sum()
            fits = [n for n, v in by_name.items() if int(v) == t["v"]]
            if len(fits) == 1:
                pick = (lines.candidate_id == "") & (lines.candidate.astype(str) == fits[0])
                lines = lines.assign(candidate_id=lines.candidate_id.where(~pick, t["candidate_id"]))
        got = lines[lines.candidate_id.isin([t["candidate_id"] for t in named])]
        sums = got.groupby("candidate_id").votes.sum()
        for t in major:
            if t["candidate_id"] not in sums.index:
                return None, "a major candidate is not in the table"
            if not near(int(sums[t["candidate_id"]]), t["v"]):
                return None, "a major candidate's precincts differ from the certified figure"
        keep = []
        for t in named:
            s = int(sums.get(t["candidate_id"], 0))
            if t["slot"] not in ("D", "R"):
                if s > t["v"]:
                    return None, "another candidate's precincts exceed the certified figure"
                if not near(s, t["v"]):
                    continue  # this candidate's lines are incomplete in the table: left out, not guessed
            keep.append(t)
        by = got.groupby(["county", "candidate_id"]).votes.sum()
        rows = [(c, t["name_as_filed"], t["slot"], int(by[(c, t["candidate_id"])])) for t in keep for c in sorted({k[0] for k in by.index}) if (c, t["candidate_id"]) in by.index]
        return rows, None
    if any(t["candidate_id"] for t in major) or len({t["slot"] for t in major}) != len(major):
        return None, "named and unnamed major lines together"
    sums = lines.groupby("slot").votes.sum()
    for t in major:
        if not near(int(sums.get(t["slot"], 0)), t["v"]):
            return None, "a party's precincts differ from the certified figure"
    by = lines[lines.slot.isin([t["slot"] for t in major])].groupby(["county", "slot"]).votes.sum()
    return [(c, t["name_as_filed"], t["slot"], int(by[(c, t["slot"])])) for t in major for c in sorted({k[0] for k in by.index}) if (c, t["slot"]) in by.index], None


def within_rules(rows, cert, total):
    """The standard's rule for places against a race total (sum_gaps in scripts/standard/build.py): equal; or the
    Democratic and Republican figures agree; or the gap is 5 votes or under 0.1% of the race."""
    if total == "":
        return True
    t, v = int(total), sum(r[3] for r in rows)
    side = sum(abs(sum(r[3] for r in rows if r[2] == s) - sum(c["v"] for c in cert if c["slot"] == s)) for s in "DR")
    return v == t or side == 0 or abs(v - t) <= 5 or abs(v - t) < 0.001 * t


def medsl_2024(want, cert, race_total, counties):
    """2024 is not in the as-reported tables: its legislative totals were summed from MIT's 2024 precinct
    returns (scripts/build-state-leg-results-from-medsl.py), which carry each precinct's county. The same
    reading (general election, not special, total lines where a county has them, else the modes added up)
    by county; a column of candidates is put on the race's lines by exact total, so no name is compared.
    want: state -> race ids not yet taken. Returns (rows, {state: (taken, Counter of reasons)})."""
    import glob
    import importlib.util
    spec = importlib.util.spec_from_file_location("leg_medsl", os.path.join(ROOT, "scripts", "build-state-leg-results-from-medsl.py"))
    L = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(L)
    by_norm = {k: {L.normalize_name(d): d for d in v} for k, v in L.load_current_keys().items()}
    rows, result = [], {}
    for st in sorted(want):
        why = collections.Counter()
        paths = glob.glob(os.path.join(ROOT, "data-entry", "precincts", "raw", "medsl", "2024", f"2024-{st.lower()}-precinct-general.*"))
        if not paths:
            result[st] = (0, collections.Counter({"no precinct table": len(want[st])}))
            continue
        parser = L.OFFICE_PARSERS.get(st)
        unit = collections.defaultdict(lambda: {"TOTAL": collections.Counter(), "MODES": collections.Counter()})
        with open(paths[0], newline="", encoding="utf-8", errors="replace") as fh:
            for row in csv.DictReader(fh):
                if parser:
                    parsed = parser(row.get("office"))
                    if parsed is None:
                        continue
                    chamber, raw_district = parsed
                else:
                    chamber = L.M.OFFICE_TO_TYPE.get((row.get("office") or "").strip().upper())
                    if chamber is None:
                        continue
                    raw_district = row.get("district")
                if (row.get("stage") or "").strip().upper() not in ("GEN", "") or L.M.truthy(row.get("special")):
                    continue
                cand = (row.get("candidate") or "").strip().upper()
                raw = (row.get("votes") or "").strip()
                if not cand or cand in L.M.NON_CANDIDATE or raw == "*":
                    continue
                try:
                    v = int(float(raw))
                except ValueError:
                    continue
                dkey, _ = L.normalize_district(st, chamber, raw_district, by_norm.get((st, chamber)))
                if not dkey:
                    continue
                rid = f"2024-{st}-state_{chamber.lower()}-{dkey.replace(' ', '_')}"
                county = (row.get("county_fips") or "").strip().split(".")[0].zfill(5)
                if county == "36000" and (row.get("county_name") or "").strip().upper() == "KANSAS CITY":
                    county = "29095"  # the Kansas City Election Board: the part of the city in Jackson County
                unit[(rid, county)]["TOTAL" if (row.get("mode") or "").strip().upper() == "TOTAL" else "MODES"][cand] += v
        table = collections.defaultdict(dict)  # race -> county -> Counter(candidate)
        for (rid, county), u in unit.items():
            table[rid][county] = u["TOTAL"] if sum(u["TOTAL"].values()) else u["MODES"]
        taken = 0
        for rid in want[st]:
            if rid not in table:
                why["race not in the precinct table"] += 1
                continue
            live = {c: v for c, v in table[rid].items() if sum(v.values()) > 0}
            if not set(live) <= counties:
                why["a precinct is not filed under a county on the list"] += 1
                continue
            sums = collections.Counter()
            for v in live.values():
                sums.update(v)
            major = [t for t in cert[rid] if t["slot"] in ("D", "R")]
            fit, used = [], set()
            for t in cert[rid]:
                hits = [c for c, v in sums.items() if v == t["v"] and c not in used]
                if len(hits) == 1 and t["v"] > 0:
                    fit.append((t, hits[0]))
                    used.add(hits[0])
            if not major or any(t not in [f[0] for f in fit] for t in major):
                # One county, as for the other years: every precinct of the race sits in one county and the race's
                # votes there are within 0.5% of the certified Democratic and Republican lines together, so each
                # certified line is its county figure, under the line's own source (2024 New York Senate 9, where
                # the precincts give Lynch 70,423 against the certified 70,405).
                want_dr = sum(t["v"] for t in major)
                lines = [t for t in cert[rid] if t["v"] > 0]
                keys = [(t["name_as_filed"], t["slot"]) for t in lines]
                if len(live) == 1 and want_dr and abs(sum(sums.values()) - sum(t["v"] for t in lines)) <= 0.005 * want_dr \
                        and len(set(keys)) == len(keys):
                    county = next(iter(live))
                    rows += [(rid, "general", county, t["name_as_filed"], t["slot"], t["v"], t["source"]) for t in lines]
                    taken += 1
                    continue
                why["a major candidate's certified figure is no candidate's precinct sum"] += 1
                continue
            got = [(c, t["name_as_filed"], t["slot"], live[c][cand]) for t, cand in fit for c in sorted(live) if live[c][cand]]
            if not within_rules(got, cert[rid], race_total[rid]):
                why["the county sum would differ from the race total beyond the written rules"] += 1
                continue
            rows += [(rid, "general", c, name, slot, v, "medsl_precinct_2024") for c, name, slot, v in got]
            taken += 1
        result[st] = (taken, why)
    return rows, result


def alaska(year, want, cert, race_total, counties):
    """Alaska counts by precinct and House district, never by borough. The site's boroughs and census areas are
    built as for every other Alaska race (scripts/project2012/build-alaska-boroughs.py): each precinct is placed
    in a borough (by its code in the 2024 precinct index for the 2022 lines; by its name, settled by its district,
    for the 2013 lines), and a House district's absentee, early and question ballots, which are reported for the
    district alone, are divided among the district's boroughs in proportion to the candidate's precinct votes
    there. A district inside one borough is exact; any other is marked estimated. Taken only where the table gives
    back every Democratic and Republican candidate's certified figure exactly.
    Returns (rows with an estimated flag, taken, Counter of reasons)."""
    import glob
    import importlib.util
    import json
    import re
    spec = importlib.util.spec_from_file_location("ak_boroughs", os.path.join(ROOT, "scripts", "project2012", "build-alaska-boroughs.py"))
    A = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(A)
    ix = json.load(open(os.path.join(ROOT, "public", "precincts", "index", "AK.json"), encoding="utf-8"))
    by_code = {n.split(" ", 1)[0]: ix["counties"][c][0] for n, c in zip(ix["names"], ix["county"])}
    _, by_name = A.borough_index()
    # lines: (race, house district, precinct label or None for a district-only line, candidate key, votes)
    lines = []
    if year == 2024:
        path = glob.glob(os.path.join(ROOT, "data-entry", "precincts", "raw", "medsl", "2024", "2024-ak-precinct-general.*"))[0]
        for r in csv.DictReader(open(path, newline="", encoding="utf-8", errors="replace")):
            office = (r.get("office") or "").strip().upper()
            if office not in ("STATE HOUSE", "STATE SENATE") or (r.get("stage") or "").strip().upper() not in ("GEN", ""):
                continue
            district = (r.get("district") or "").strip().lstrip("0")
            rid = f"2024-AK-state_{'house' if office == 'STATE HOUSE' else 'senate'}-{district}"
            label = (r.get("precinct") or "").strip()
            m = re.match(r"District (\d+)\s+-", label)
            try:
                v = int(float(r["votes"]))
            except ValueError:
                continue
            lines.append((rid, m.group(1) if m else str(int(label[:3])), None if m else label[1:], (r.get("candidate") or "").strip().upper(), v))
    else:
        import pandas as pd
        path = os.path.join(STD, "precinct", str(year), "AK.parquet")
        if not os.path.exists(path):
            return [], 0, collections.Counter({"no precinct table": len(want)})
        t = pd.read_parquet(path, columns=["race_id", "place_id", "candidate_id", "votes", "mode", "slot"])
        t = t[t.race_id.isin(want)]
        if (t["mode"] == "TOTAL").any():
            t = t[t["mode"] == "TOTAL"]
        for rid, place, cid, v, slot in zip(t.race_id.astype(str), t.place_id.astype(str), t.candidate_id.astype(object), t.votes, t.slot.astype(str)):
            label = place.split("~", 1)[1]
            m = re.match(r"DISTRICT_(\d+)_", label)
            cid = cid if isinstance(cid, str) and cid else "#" + slot  # lines with no person are kept by side
            if m:
                lines.append((rid, m.group(1), None, cid, int(v)))
            else:
                lines.append((rid, str(int(label[:2])), f"{label[:2]}-{label[3:6]} {label[7:].replace('_', ' ')}", cid, int(v)))
    real = sorted({ln[2] for ln in lines if ln[2]})
    if year >= 2022:
        where = {p: by_code.get(p.split(" ")[0]) for p in real}
    else:
        hand = {A.norm(k): v for k, v in {**A.PLACED, "Utqiagvik Barrow": "02185"}.items()}
        where, seen = {}, collections.defaultdict(set)
        for p in real:
            name = p.split(" ", 1)[1]
            a = by_name.get(A.norm(name), set())
            if len(a) == 1 and A.norm(name) not in hand:
                where[p] = next(iter(a))
                seen[p[:2]].add(where[p])
        for p in real:
            if p in where:
                continue
            d, name = p[:2], p.split(" ", 1)[1]
            a = by_name.get(A.norm(name), set())
            if A.norm(name) in hand:
                where[p] = hand[A.norm(name)]
            elif d in A.PLACED_DISTRICTS[2012 if year < 2014 else 2014]:  # 2012 voted on the interim lines, numbered apart
                where[p] = A.PLACED_DISTRICTS[2012 if year < 2014 else 2014][d]
            elif len(a & seen[d]) == 1:
                where[p] = next(iter(a & seen[d]))
            elif not a and len(seen[d]) == 1:
                where[p] = next(iter(seen[d]))
            else:
                where[p] = None
    by_race = collections.defaultdict(list)
    for ln in lines:
        by_race[ln[0]].append(ln)
    rows, taken, why = [], 0, collections.Counter()
    for rid in want:
        ls = by_race.get(rid)
        if not ls:
            why["race not in the precinct table"] += 1
            continue
        if any(ln[2] and where.get(ln[2]) not in counties for ln in ls):
            why["a precinct could not be placed in a borough"] += 1
            continue
        sums = collections.Counter()
        for ln in ls:
            sums[ln[3]] += ln[4]
        major = [t for t in cert[rid] if t["slot"] in ("D", "R")] or [t for t in cert[rid] if t["v"] > 0]  # independents only: every line with votes
        fit = []
        for t in cert[rid]:
            if year == 2024:
                hits = [c for c, v in sums.items() if v == t["v"] and c not in [f[1] for f in fit]]
                if len(hits) == 1 and t["v"] > 0:
                    fit.append((t, hits[0]))
            elif t["candidate_id"] and sums.get(t["candidate_id"]) == t["v"] and t["v"] > 0:
                fit.append((t, t["candidate_id"]))
            elif (t["slot"] in ("D", "R") or not t["candidate_id"]) and t["v"] > 0 and sums.get("#" + t["slot"]) == t["v"]:
                fit.append((t, "#" + t["slot"]))  # the side's lines with no person (or the write-ins) add up to exactly this candidate
        if not major or any(t not in [f[0] for f in fit] for t in major):
            why["a major candidate's precincts differ from the certified figure"] += 1
            continue
        got, estimated = [], False
        for t, key in fit:
            placed = collections.Counter()           # borough -> votes
            for d in sorted({ln[1] for ln in ls}):
                inside = collections.Counter()
                pool = 0
                for ln in ls:
                    if ln[1] == d and ln[3] == key:
                        if ln[2]:
                            inside[where[ln[2]]] += ln[4]
                        else:
                            pool += ln[4]
                # the base of the split: the candidate's own precinct votes; where there are none, every candidate's
                base = inside if sum(inside.values()) else collections.Counter()
                if not sum(base.values()):
                    for ln in ls:
                        if ln[1] == d and ln[2]:
                            base[where[ln[2]]] += ln[4]
                placed.update(inside)
                if pool:
                    if len(base) != 1:
                        estimated = True
                    if not base:
                        placed = None
                        break
                    whole = sum(base.values())
                    shares = sorted(((pool * v / whole, b) for b, v in base.items()), key=lambda x: (-(x[0] - int(x[0])), x[1]))
                    left = pool - sum(int(x[0]) for x in shares)
                    for i, (x, b) in enumerate(shares):
                        placed[b] += int(x) + (1 if i < left else 0)
            if placed is None:
                got = None
                break
            got += [(b, t["name_as_filed"], t["slot"], v) for b, v in sorted(placed.items()) if v]
        if not got or not within_rules(got, cert[rid], race_total[rid]):
            why["the borough sum would differ from the race total beyond the written rules"] += 1
            continue
        boroughs = {g[0] for g in got}
        flag = "1" if estimated and len(boroughs) > 1 else ""
        source = "medsl_precinct_2024" if year == 2024 else "ak_doe" if year == 2026 else "mit_precinct_returns"
        rows += [(rid, "general", b, name, slot, v, source, flag) for b, name, slot, v in got]
        taken += 1
    return rows, taken, why


def main():
    write = "--write" in sys.argv
    counties = {r["county_id"] for r in csv.DictReader(open(os.path.join(STD, "places", "counties.csv"), encoding="utf-8"))}
    report, total = [], collections.Counter()
    if write:
        os.makedirs(OUT, exist_ok=True)
    for year in range(2012, 2027):
        races = [r for r in csv.DictReader(open(os.path.join(STD, "races", f"{year}.csv"), encoding="utf-8"))
                 if r["office"] in ("state_house", "state_senate") and r["type"] == "regular" and r["status"] != "no_count" and r["deciding_round"] == "general"]
        if not races:
            continue
        ids = {r["race_id"] for r in races}
        race_total = {r["race_id"]: r["total_votes"] for r in races}
        cert = collections.defaultdict(list)
        for t in csv.DictReader(open(os.path.join(STD, "totals", f"{year}.csv"), encoding="utf-8")):
            if t["race_id"] in ids and t["round"] == "general":
                t["v"] = int(float(t["votes"] or 0))
                cert[t["race_id"]].append(t)
        out = []
        by_state = collections.defaultdict(list)
        for r in races:
            by_state[r["state"]].append(r["race_id"])
        if year == 2026:
            # 2026: Alaska alone (2026-12-31). Every other state's 2026 legislative county rows come from its own
            # county canvass through the 2026 results build; Alaska counts by House district, so its boroughs are
            # summed from the Division's 2026 precinct table as for 2016 to 2024.
            by_state = {st: ids_ for st, ids_ in by_state.items() if st == "AK"}
        for st in sorted(by_state):
            why = collections.Counter()
            one_county = 0
            path = os.path.join(STD, "precinct", str(year), f"{st}.parquet")
            taken = 0
            if not os.path.exists(path):
                why["no precinct table"] = len(by_state[st])
            else:
                p = pd.read_parquet(path, columns=["race_id", "place_id", "candidate_id", "candidate", "slot", "votes", "mode", "source"])
                p = p[p.race_id.isin(by_state[st])].astype({"race_id": str, "source": str, "mode": str, "slot": str, "candidate": str})
                p["candidate_id"] = p.candidate_id.astype(object).where(p.candidate_id.notna(), "").astype(str)
                p["county"] = p.place_id.astype(str).str.split("-").str[1]
                # A precinct filed under no county on the list takes its jurisdiction's county: Missouri's "Kansas City"
                # is the Kansas City Election Board, the part of the city in Jackson County; elsewhere a town whose
                # other precincts (any race of the table) all sit in one county takes that county.
                # county codes that changed: Shannon County, South Dakota, is Oglala Lakota (46102); Wade Hampton, Alaska,
                # is Kusilvak (02158); Bedford city, Virginia, joined Bedford County (51019)
                p["county"] = p.county.replace({"46113": "46102", "02270": "02158", "51515": "51019"})
                jur = p.place_id.astype(str).str.split("-", n=2).str[2].str.split("~").str[0]
                off = ~p.county.isin(counties)
                if off.any():
                    if st == "MO":
                        p.loc[off & (jur == "KANSAS_CITY"), "county"] = "29095"
                    else:
                        known = p[~off].assign(jur=jur[~off]).groupby("jur").county.agg(lambda x: set(x))
                        one = {j: next(iter(c)) for j, c in known.items() if len(c) == 1}
                        p.loc[off, "county"] = [one.get(j, c) for j, c in zip(jur[off], p.county[off])]
                groups = {k: g for k, g in p.groupby(["race_id", "source"])}
                for rid in by_state[st]:
                    reason = "race not in the precinct table"
                    for label, source in SOURCES:
                        g = groups.get((rid, label))
                        if g is None:
                            continue
                        if (g["mode"] == "TOTAL").any():
                            g = g[g["mode"] == "TOTAL"]
                        live = g.groupby("county").votes.sum()
                        g = g[g.county.isin(live[live > 0].index)]  # a table that lists a race under every county: only the counties with votes are the district's
                        if not set(g.county) <= counties:
                            reason = "a precinct is not filed under a county on the list"
                            continue
                        rows, reason = take(g, cert[rid])
                        if rows and not within_rules(rows, cert[rid], race_total[rid]):
                            rows, reason = None, "the county sum would differ from the race total beyond the written rules"
                        if rows:
                            out += [(rid, "general", c, name, slot, v, source) for c, name, slot, v in rows]
                            taken += 1
                            reason = None
                            break
                    if reason:
                        # One county: every precinct line of the race (any table) sits in one county on the list and the
                        # Democratic and Republican lines (or, where the table's lines carry no party or no name, all its lines)
                        # add up to within 0.5% of the certified figures, so the district lies
                        # inside that county and each line's county figure is its certified figure, under the line's own source.
                        for label, _ in SOURCES:
                            g = groups.get((rid, label))
                            if g is None:
                                continue
                            if (g["mode"] == "TOTAL").any():
                                g = g[g["mode"] == "TOTAL"]
                            g = g[g.votes > 0]
                            want = sum(t["v"] for t in cert[rid] if t["slot"] in ("D", "R"))
                            lines = [t for t in cert[rid] if t["v"] > 0]
                            keys = [(t["name_as_filed"], t["slot"]) for t in lines]
                            if g.county.nunique() == 1 and g.county.iloc[0] in counties and want and (st == "HI" or abs(int(g[g.slot.isin(["D", "R"])].votes.sum()) - want) <= 0.005 * want or abs(int(g.votes.sum()) - sum(t["v"] for t in lines)) <= 0.005 * want) and len(set(keys)) == len(keys):
                                out += [(rid, "general", g.county.iloc[0], t["name_as_filed"], t["slot"], t["v"], t["source"]) for t in lines]
                                taken += 1
                                one_county += 1
                                reason = None
                                break
                    if reason:
                        why[reason] += 1
            total["races"] += len(by_state[st])
            total["taken"] += taken
            total["one county"] += one_county
            report.append([year, st, len(by_state[st]), taken, "; ".join(f"{k}: {v}" for k, v in why.most_common())])
        if year == 2024:
            done = {r[0] for r in out}
            more, result = medsl_2024({st: [r for r in ids if r not in done] for st, ids in by_state.items()}, cert, race_total, counties)
            out += more
            for line in report:
                if line[0] == 2024 and line[1] in result:
                    line[3] += result[line[1]][0]
                    line[4] = "; ".join(f"{k}: {v}" for k, v in result[line[1]][1].most_common())
            total["taken"] += sum(v[0] for v in result.values())
        if "AK" in by_state and year >= 2016:
            done = {r[0] for r in out}
            more, n, w = alaska(year, [r for r in by_state["AK"] if r not in done], cert, race_total, counties)
            out += more
            if year >= 2022:
                # ranked-choice races: the precincts report first choices, which are the race's round rcv_first
                first = collections.defaultdict(list)
                for t in csv.DictReader(open(os.path.join(STD, "totals", f"{year}.csv"), encoding="utf-8")):
                    if t["race_id"] in by_state["AK"] and t["round"] == "rcv_first":
                        t["v"] = int(float(t["votes"] or 0))
                        first[t["race_id"]].append(t)
                more1, n1, w1 = alaska(year, sorted(first), first, {r: str(sum(t["v"] for t in ts)) for r, ts in first.items()}, counties)
                out += [(r[0], "rcv_first") + tuple(r[2:]) for r in more1]
                if year == 2026:
                    # The final round of a ranked-choice race inside one borough is its certified final round there,
                    # exactly. (2022 and 2024 finals come from the cast vote record: build-state-leg-county-state-files.py.)
                    one = collections.defaultdict(set)
                    for r in more1:
                        one[r[0]].add(r[2])
                    held = {r[0] for r in out if r[1] == "general"}
                    for rid, bs in sorted(one.items()):
                        if len(bs) == 1 and rid not in held:
                            out += [(rid, "general", next(iter(bs)), t["name_as_filed"], t["slot"], t["v"], "ak_doe", "") for t in cert[rid] if t["v"] > 0]
                            total["Alaska one-borough finals"] += 1
                total["Alaska first rounds"] += n1
                print(f"AK {year} first rounds: {len(first)} races, {n1} taken; {dict(w1)}")
            total["taken"] += n
            total["Alaska"] += n
            for line in report:
                if line[0] == year and line[1] == "AK":
                    line[3] += n
                    line[4] = "; ".join(f"{k}: {v}" for k, v in w.most_common())
        if write:
            with open(os.path.join(OUT, f"{year}.csv"), "w", newline="", encoding="utf-8") as f:
                w = csv.writer(f, lineterminator="\n")
                w.writerow(["race_id", "round", "county_fips", "candidate", "slot", "votes", "source", "estimated"])
                w.writerows(sorted(tuple(r) + ("",) * (8 - len(r)) for r in out))
        total["rows"] += len(out)
        print(f"{year}: {sum(r[2] for r in report if r[0] == year)} races, {sum(r[3] for r in report if r[0] == year)} taken, {len(out)} county lines")
    if write:
        with open(os.path.join(OUT, "report.csv"), "w", newline="", encoding="utf-8") as f:
            w = csv.writer(f, lineterminator="\n")
            w.writerow(["year", "state", "races", "taken", "not_taken"])
            w.writerows(report)
    print(dict(total), "written" if write else "(report only)")
    return report


if __name__ == "__main__":
    main()
