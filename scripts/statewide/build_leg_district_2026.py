#!/usr/bin/env python3
"""2026 tracked statewide offices by state-legislative district, from the states' own precinct rows.

The legislature pages' precinct files hold president, U.S. Senate, governor, U.S. House and the legislature;
the down-ballot statewide offices are not in them. This reads the same official state files the 2026
results build reads (scripts/results_2026/adapters_direct.py, with the office filter widened as
extract_2026_precinct.py does) and places each precinct by the legislative race voted in it:

  a precinct that voted in one district of the chamber      all of its votes go to that district
  a precinct that voted in two or more (a split precinct)   divided as its legislative votes divide
  a precinct with no legislative votes (a countywide        divided among the county's districts as the
  absentee line, a seat that was not on the ballot)         candidate's placed votes in that county divide

A state is written only if its file gives precincts for the office and for the chamber, every seat key
matches a district of the chamber, and no more than MAX_UNPLACED of the office's votes had to be divided
by the county rule. The same method run on governor and U.S. Senate is printed against the figures of
data-entry/state-leg-statewide-2026/ (--check), which is how the method was tested.

Writes data-entry/state-leg-statewide-offices-2026/{ST}.json
  { house | senate: { district: { statewide race id: { demVotes, repVotes, othVotes, totalVotes, unplacedPct } } } }
and report.csv. demVotes and repVotes are the race's two slots in data-entry/statewide/statewide_races.csv.

  python3 scripts/statewide/build_leg_district_2026.py            # report only
  python3 scripts/statewide/build_leg_district_2026.py --write
  python3 scripts/statewide/build_leg_district_2026.py --check    # governor and Senate against the pages' figures
"""
from __future__ import annotations

import csv
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts" / "results_2026"))
sys.path.insert(0, str(ROOT / "scripts" / "statewide"))
import adapters_direct as A  # noqa: E402
import common as C  # noqa: E402
import extract_2026_precinct as P  # noqa: E402
import sources as S  # noqa: E402

OUT = ROOT / "data-entry" / "state-leg-statewide-offices-2026"
PAGES = ROOT / "data-entry" / "state-leg-statewide-2026"
ADAPTERS = P.WHOLE_FILE | {"wi_wec", "vt_sos", "ri_boe", "de_doe", "ks_sos", "nm_sos"}
MAX_UNPLACED = 0.10
CHAMBER = {"state_house": "house", "state_senate": "senate"}
fold = lambda s: re.sub(r"^0+(?=\d)", "", re.sub(r"[^a-z0-9]", "", str(s).lower()))


def place(rows, chamber_office):
    """unit -> {seat: legislative votes}, and county -> units."""
    by = defaultdict(lambda: defaultdict(int))
    for r in rows:
        if r.office == chamber_office and r.level == "precinct" and not r.special and r.seat:
            by[r.unit][r.seat] += int(r.votes or 0)
    return {u: {s: v for s, v in d.items() if v > 0} for u, d in by.items()}


def split(contest_rows, placement):
    """{(seat, candidate): votes} and the share of votes divided by the county rule."""
    out, loose, total = defaultdict(float), defaultdict(float), 0
    county = defaultdict(lambda: defaultdict(float))     # (fips, candidate) -> seat -> placed votes
    for r in contest_rows:
        v = int(r.votes or 0)
        total += v
        seats = placement.get(r.unit)
        if not seats:
            loose[(r.county_fips, r.candidate)] += v
            continue
        t = sum(seats.values())
        for s, w in seats.items():
            out[(s, r.candidate)] += v * w / t
            county[(r.county_fips, r.candidate)][s] += v * w / t
    unplaced = 0
    for (fips, cand), v in loose.items():
        base = county.get((fips, cand)) or {}
        if not base:   # nobody placed for this candidate in the county: by every candidate's placed votes there
            base = defaultdict(float)
            for (f, _c), d in county.items():
                if f == fips:
                    for s, w in d.items():
                        base[s] += w
        t = sum(base.values())
        if t <= 0:
            unplaced += v
            continue
        for s, w in base.items():
            out[(s, cand)] += v * w / t
    return out, (sum(loose.values()) / total if total else 0), (unplaced / total if total else 0)


def main():
    write, check = "--write" in sys.argv, "--check" in sys.argv
    want = {a.upper() for a in sys.argv[1:] if not a.startswith("--")}
    A.classify = P.classify
    with open(ROOT / "data-entry" / "statewide" / "statewide_races.csv", newline="") as f:
        tracked = defaultdict(list)
        for r in csv.DictReader(f):
            if r["date"] == "2026-11-03":
                tracked[r["state"]].append(r)
    with open(ROOT / "data-entry" / "results-2026" / "sources.csv", newline="") as f:
        sources = [r for r in csv.DictReader(f) if r["kind"] == "direct" and r["adapter"] in ADAPTERS and r["state"] in tracked and (not want or r["state"] in want)]
    report = [["state", "chamber", "race", "districts", "dem_votes", "rep_votes", "race_dem", "race_rep", "county_rule_pct", "written", "why_not"]]
    for s in sources:
        st = s["state"]
        try:
            got = A.ADAPTERS[s["adapter"]](st)
        except Exception as e:  # noqa: BLE001
            print(f"{st}: adapter failed, {type(e).__name__}: {e}")
            continue
        rows = [r for r in (got[0] if isinstance(got, tuple) else got) if r.level == "precinct" and not C.is_overunder(r.candidate)]
        pages = json.loads((PAGES / f"{st}.json").read_text()) if (PAGES / f"{st}.json").exists() else {}
        doc = {}
        contests = defaultdict(list)
        for r in rows:
            if r.office == "sw" or (check and r.office in ("governor", "senate") and not r.special):
                contests[(r.office, r.contest.split("/ ")[0].strip() if r.office == "sw" else r.office)].append(r)
        for office, chamber in CHAMBER.items():
            placement = place(rows, office)
            keys = {fold(k): k for k in (pages.get(chamber) or {})}
            # a seat named by position within a district ("10A", "10B" in Idaho's House): the district is the number
            def district_of(x):
                return x[:-1] if keys and fold(x) not in keys and x[-1:].isalpha() and fold(x[:-1]) in keys else x
            merged = {}
            for u, d in placement.items():
                m = defaultdict(int)
                for x, v in d.items():
                    m[district_of(x)] += v
                merged[u] = dict(m)
            placement = merged
            seats = {x for d in placement.values() for x in d}
            unknown = sorted(x for x in seats if keys and fold(x) not in keys)
            for (kind, name), crows in sorted(contests.items()):
                votes, county_rule, lost = split(crows, placement) if placement else ({}, 1, 1)
                cands = {c for _, c in votes}
                if kind == "sw":
                    has = lambda who: not who or any(S.same_person(who, c) for c in cands)
                    race = next((t for t in tracked[st] if (t["dem_candidate"] or t["rep_candidate"]) and has(t["dem_candidate"]) and has(t["rep_candidate"])), None)
                    if not race:
                        continue
                    rid, dn, rn, rd, rr = race["race_id"], race["dem_candidate"], race["rep_candidate"], int(race["dem_votes"] or 0), int(race["rep_votes"] or 0)
                else:
                    rid, dn, rn, rd, rr = name, None, None, 0, 0
                cells = defaultdict(lambda: [0.0, 0.0, 0.0])
                for (seat, cand), v in votes.items():
                    if kind == "sw":
                        slot = 0 if dn and S.same_person(dn, cand) else 1 if rn and S.same_person(rn, cand) else 2
                    else:
                        slot = 2
                    cells[seat][slot] += v
                d_sum, r_sum = round(sum(c[0] for c in cells.values())), round(sum(c[1] for c in cells.values()))
                why = ""
                if not placement:
                    why = "no precinct rows for the chamber"
                elif not keys:
                    why = "no district list to match"
                elif unknown:
                    why = f"{len(unknown)} seat keys match no district ({', '.join(unknown[:3])})"
                elif county_rule > MAX_UNPLACED:
                    why = f"{county_rule:.0%} of the votes in precincts with no legislative vote"
                elif lost > 0.001:
                    why = f"{lost:.1%} of the votes could not be placed"
                elif kind == "sw" and (abs(d_sum - rd) > max(5, 0.001 * rd) or abs(r_sum - rr) > max(5, 0.001 * rr)):
                    why = "the districts do not add up to the race"
                if kind != "sw":
                    # the test: this method against the pages' figures, district by district
                    ref = pages.get(chamber) or {}
                    key = "governor" if kind == "governor" else "senate"
                    diffs = []
                    for seat, c in cells.items():
                        p = (ref.get(keys.get(fold(seat), "")) or {}).get(key)
                        if p and p["totalVotes"]:
                            diffs.append(abs(sum(c) - p["totalVotes"]) / p["totalVotes"])
                    if diffs:
                        diffs.sort()
                        print(f"  check {st} {chamber} {key}: {len(diffs)} districts, total votes differ by median {diffs[len(diffs) // 2]:.2%}, worst {diffs[-1]:.1%}; county rule {county_rule:.1%}")
                    continue
                report.append([st, chamber, rid, len(cells), d_sum, r_sum, rd, rr, f"{county_rule * 100:.1f}", "" if why else "yes", why])
                if not why:
                    for seat, c in cells.items():
                        d, r, o = (round(x) for x in c)
                        ((doc.setdefault(chamber, {})).setdefault(keys[fold(seat)], {}))[rid] = {
                            "demVotes": d, "repVotes": r, "othVotes": o, "totalVotes": d + r + o, "unplacedPct": round(county_rule * 100, 1)}
        if doc and write:
            OUT.mkdir(parents=True, exist_ok=True)
            (OUT / f"{st}.json").write_text(json.dumps(doc, indent=1, sort_keys=True) + "\n")
    if write:
        with open(OUT / "report.csv", "w", newline="") as f:
            csv.writer(f).writerows(report)
    for line in report[1:]:
        print(",".join(str(x) for x in line))
    done = sum(1 for x in report[1:] if x[9]); print(f"{done} of {len(report) - 1} chamber and race lines can be written" + ("; written" if write else " (report only; --write to save)"))


if __name__ == "__main__":
    main()
