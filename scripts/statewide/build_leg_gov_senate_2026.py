#!/usr/bin/env python3
"""2026 U.S. Senate and governor by legislative district, from the precincts as the states reported them.

The legislature pages placed these races through the precinct file on the 2024 precinct layer
(lib/stateLegDistrictRows.ts): a 2026 precinct that is not a 2024 precinct is spread over the old ones first,
and single districts came out 10 to 30% from the legislative vote cast in them (Georgia House 121). Here each
precinct is taken as reported (data/standard/precinct/2026/{ST}.parquet, the standard's as-reported table):

- a precinct goes to the legislative district whose race was voted in it;
- a precinct shared by two districts is divided by their legislative votes;
- a precinct with no vote for the chamber (no race there, or an absentee line the state did not file by
  district) is divided like the same slot's placed votes in its county.

A chamber's race is written only when every seat is a district of the pages' list, at most MAX_UNPLACED of its
votes went through the county rule, the districts add up to what the pages' own sum gave (0.5%: both are
sums of the same precinct count), and the placement does at least as well as the pages' on the test below.
Chambers that fail keep the pages' own placement (senates where half the seats voted, states that file no
legislative vote by precinct or none for unopposed seats).

The test: in a district where both parties ran for the chamber, the legislative vote is a steady share of the
statewide race's vote. A district counts as agreeing when its ratio is within 10% of the chamber's median
ratio; the report gives the count for this placement and for the pages'.

A seat named by position (Idaho's House 10A, 10B) is its district. Where the race has no Democrat, the pages
hold the leading other candidate in the Democratic slot (Idaho, Nebraska, South Dakota); so does this.

Alaska: a precinct is placed by the House district in its id (a Senate district is two House districts), and the
Republican figure is the party's candidates added up, as the standard's race holds it (governor 2026: three), so
the sum is not held to the pages', whose Republican slot is the leading one alone.

Writes data-entry/state-leg-statewide-2026-own/{ST}.json and report.csv; lib/stateLegDistrictRows.ts reads the
folder for 2026, and scripts/buildStateLegStatewide2026.ts then writes the store `leg_statewide_2026` from it.
Rerun after the 2026 precincts of a state are rebuilt and accepted.

    python3 scripts/statewide/build_leg_gov_senate_2026.py            # report only
    python3 scripts/statewide/build_leg_gov_senate_2026.py --write
"""
import csv
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "data" / "standard" / "precinct" / "2026"
PAGES = ROOT / "data-entry" / "state-leg-statewide-2026-base"   # the pages' own placement (buildStateLegStatewide2026.ts --base)
OUT = ROOT / "data-entry" / "state-leg-statewide-2026-own"
MAX_UNPLACED = 0.01
SUM_TOLERANCE = 0.005
CHAMBER = {"state_house": "house", "state_senate": "senate"}
RACES = {"governor": "governor", "senate": "senate", "senate-special": "senate-special"}
fold = lambda s: re.sub(r"^0+(?=\d)", "", re.sub(r"[^a-z0-9]", "", str(s).lower().replace("&", "and")))


def agreeing(leg_votes, totals, districts):
    """How many of the districts have a legislative-to-statewide vote ratio within 10% of the median one."""
    ratios = [leg_votes[k] / totals[k] for k in districts if totals.get(k)]
    if not ratios:
        return 0
    m = sorted(ratios)[len(ratios) // 2]
    return sum(1 for r in ratios if abs(r / m - 1) <= 0.10)

ORDINAL = {"1st": "first", "2nd": "second", "3rd": "third", "4th": "fourth", "5th": "fifth", "6th": "sixth", "7th": "seventh", "8th": "eighth", "9th": "ninth"}


def loose(s):
    """A named district with its ordinal spelled out and its joining words dropped."""
    s = re.sub(r"\b(\d(?:st|nd|rd|th))\b", lambda m: ORDINAL.get(m.group(1), m.group(1)), str(s).lower().replace("&", " and "))
    return re.sub(r"[^a-z0-9]", "", re.sub(r"\band\b", " ", s))


def split(rows, placement):
    """{(district, slot): votes}, votes from shared precincts by district, and the share divided by the county rule."""
    out, shared, loose, total = defaultdict(float), defaultdict(float), defaultdict(float), 0
    county = defaultdict(lambda: defaultdict(float))
    for unit, slot, v in rows:
        total += v
        fips = unit.split("-")[1]
        seats = placement.get(unit)
        if not seats:
            loose[(fips, slot)] += v
            continue
        t = sum(seats.values())
        for s, w in seats.items():
            out[(s, slot)] += v * w / t
            county[(fips, slot)][s] += v * w / t
            if len(seats) > 1:
                shared[s] += v * w / t
    lost = 0
    for (fips, slot), v in loose.items():
        base = county.get((fips, slot)) or {}
        if not base:
            base = defaultdict(float)
            for (f, _s), d in county.items():
                if f == fips:
                    for s, w in d.items():
                        base[s] += w
        if not sum(base.values()):
            # no vote of this race placed in the county (its statewide race is held by county while its legislative
            # seats are by precinct: Ogemaw, Michigan, 2026): by the county's legislative votes
            base = defaultdict(float)
            for unit, seats in placement.items():
                if unit.split("-")[1] == fips:
                    for s, w in seats.items():
                        base[s] += w
        t = sum(base.values())
        if t <= 0:
            lost += v
            continue
        for s, w in base.items():
            out[(s, slot)] += v * w / t
    return out, shared, (sum(loose.values()) / total if total else 0), (lost / total if total else 0)


def main():
    write = "--write" in sys.argv
    want = {a.upper() for a in sys.argv[1:] if not a.startswith("--")}
    report = [["state", "chamber", "race", "districts", "dem_votes", "rep_votes", "pages_dem", "pages_rep", "county_rule_pct", "moved_median_pct", "moved_worst_pct", "contested", "agreeing", "pages_agreeing", "written", "why_not"]]
    docs = {}
    for f in sorted(SRC.glob("*.parquet")):
        st = f.stem
        if (want and st not in want) or not (PAGES / f"{st}.json").exists():
            continue
        pages = json.loads((PAGES / f"{st}.json").read_text())
        x = pd.read_parquet(f, columns=["race_id", "place_id", "slot", "votes", "district", "candidate_id"]).astype(
            {"race_id": str, "place_id": str, "slot": str, "district": str, "candidate_id": str})
        x["rest"] = x.race_id.str[8:]
        doc = {}
        for office, chamber in CHAMBER.items():
            ref = pages.get(chamber) or {}
            if not ref:
                continue
            keys = {fold(k): k for k in ref}
            named = {loose(k): k for k in ref}   # Massachusetts' Senate: "1ST BRISTOL & PLYMOUTH" is "First Bristol and Plymouth"
            leg = x[x.rest.str.startswith(office + "-") & ~x.rest.str.contains("special")]
            placement = defaultdict(lambda: defaultdict(int))
            unknown, leg_votes, leg_slots = set(), defaultdict(int), defaultdict(set)
            for unit, district, v, slot in zip(leg.place_id, leg.district, leg.votes, leg.slot):
                if v > 0:
                    k = keys.get(fold(district)) or keys.get(fold(re.sub(r"[A-Za-z]$", "", district))) or keys.get(fold(district).replace("and", "")) or named.get(loose(district))
                    if k is None:
                        unknown.add(district)
                    else:
                        placement[unit][k] += int(v)
                        leg_votes[k] += int(v)
                        leg_slots[k].add(slot)
            if st == "AK":
                # Alaska counts by House district: a precinct's id names it ("DISTRICT_01~..."), and a Senate
                # district is two House districts in order (A = 1 and 2, ... T = 39 and 40; checked against the
                # Senate votes on file below). So every precinct is placed, in the half of the Senate not up too.
                for unit in set(x.place_id):
                    m = re.search(r"DISTRICT_(\d+)", unit)
                    if not m or not 1 <= int(m.group(1)) <= 40:
                        continue
                    k = keys.get(fold(m.group(1) if office == "state_house" else chr(65 + (int(m.group(1)) - 1) // 2)))
                    if k and placement.get(unit) and set(placement[unit]) != {k}:
                        unknown.add(f"{unit} is not in {k}")
                    elif k:
                        placement[unit] = {k: 1}
            for tail, name in RACES.items():
                if not any(name in d for d in ref.values()):
                    continue
                race = x[x.rest == tail]
                # the pages hold a state's only Senate race as "senate" even when it is a special
                if race.empty and name == "senate":
                    race = x[x.rest == "senate-special"]
                if race.empty:
                    continue
                slots = race.slot
                if not (race.slot == "D").any():  # no Democrat: the leading other candidate holds the slot, as on the pages
                    by = race[race.slot != "R"].groupby("candidate_id").votes.sum()
                    if len(by):
                        slots = race.slot.where(race.candidate_id != by.idxmax(), "D")
                votes, shared, county_rule, lost = split(zip(race.place_id, slots, race.votes.astype(int)), placement) if placement else ({}, {}, 1, 1)
                cells = defaultdict(lambda: {"D": 0.0, "R": 0.0, "O": 0.0})
                for (k, slot), v in votes.items():
                    cells[k][slot if slot in ("D", "R") else "O"] += v
                d_sum, r_sum = round(sum(c["D"] for c in cells.values())), round(sum(c["R"] for c in cells.values()))
                p_d, p_r = sum(d[name]["demVotes"] for d in ref.values() if name in d), sum(d[name]["repVotes"] for d in ref.values() if name in d)
                moved = sorted(abs(sum(c.values()) - ref[k][name]["totalVotes"]) / ref[k][name]["totalVotes"] for k, c in cells.items() if ref[k].get(name, {}).get("totalVotes"))
                contested = [k for k in cells if {"D", "R"} <= leg_slots[k] and name in ref[k]]
                ours = agreeing(leg_votes, {k: sum(c.values()) for k, c in cells.items()}, contested)
                theirs = agreeing(leg_votes, {k: ref[k][name]["totalVotes"] for k in contested}, contested)
                why = ""
                if unknown:
                    why = f"{len(unknown)} seats match no district ({'; '.join(sorted(unknown)[:3])})"
                elif not placement:
                    why = "no legislative votes by precinct"
                elif county_rule > MAX_UNPLACED:
                    why = f"{county_rule:.0%} of the votes in precincts with no vote for the chamber"
                elif lost > 0.001:
                    why = f"{lost:.1%} of the votes could not be placed"
                elif st != "AK" and (abs(d_sum - p_d) > SUM_TOLERANCE * max(p_d, 1) or abs(r_sum - p_r) > SUM_TOLERANCE * max(p_r, 1)):   # Alaska: the pages hold the leading Republican alone, the standard's side adds the party's candidates
                    why = "the districts do not add up to the pages' sum"
                elif set(cells) != {k for k, d in ref.items() if name in d}:
                    why = "not the pages' set of districts"
                elif ours < theirs:
                    why = "the pages' placement agrees with the legislative vote in more districts"
                report.append([st, chamber, name, len(cells), d_sum, r_sum, p_d, p_r, f"{county_rule * 100:.1f}",
                               f"{moved[len(moved) // 2] * 100:.2f}" if moved else "", f"{moved[-1] * 100:.1f}" if moved else "", len(contested), ours, theirs, "" if why else "yes", why])
                if not why:
                    for k, c in cells.items():
                        d, r, o = round(c["D"]), round(c["R"]), round(c["O"])
                        t = d + r + o
                        doc.setdefault(chamber, {}).setdefault(k, {})[name] = {
                            "demVotes": d, "repVotes": r, "othVotes": o, "totalVotes": t, "splitPct": round(100 * shared.get(k, 0) / t, 1) if t else 0}
        if doc:
            docs[st] = doc
    w = csv.writer(sys.stdout)
    for r in report[1:]:
        w.writerow(r)
    n = sum(1 for r in report[1:] if r[-2])
    print(f"{n} of {len(report) - 1} chamber and race lines can be written" + ("; written" if write else " (report only; --write to save)"))
    if write:
        OUT.mkdir(parents=True, exist_ok=True)
        for old in OUT.glob("*.json"):
            if old.stem not in docs:
                old.unlink()
        for st, doc in docs.items():
            (OUT / f"{st}.json").write_text(json.dumps(doc, sort_keys=True, separators=(",", ":")) + "\n")
        with open(OUT / "report.csv", "w", newline="") as fh:
            csv.writer(fh, lineterminator="\n").writerows(report)


if __name__ == "__main__":
    main()
