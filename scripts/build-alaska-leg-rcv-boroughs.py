#!/usr/bin/env python3
"""Alaska legislative ranked-choice races, final round by borough, from the Division of Elections' cast vote
record (2026-12-30).

Reads   data-entry/precincts/raw/official/ak_cvr/{year}/CVR_Export.zip (the Division's CVR export, 2022, 2024 and 2026)
Writes  data-entry/state-leg-county-state-files/raw/AK/{year}-rcv-final.csv
        (race_id, county_fips, candidate as the CVR names them, ballots, spread)
        and {year}-rcv-first.csv, the same for the first round (each ballot's first choice; 2026-12-31), which the
        state-file reader takes only for the races it names (AK_FIRST_FROM_CVR)

Only the House and Senate contests that went past round 1, and the U.S. House at large (2026-12-31: its rows, under
2026-AK-house-1, are not read by the state-file reader, which takes legislative races only; the 2026 final round by
borough, scaled to the certified figures, is rows of data-entry/first_rounds/counties.csv). The ballots are read and cleaned and the contest is
tabulated as in scripts/precincts/build_alaska_rcv.py (Alaska's rules: an overvote or two skipped ranks end a
ranking; the last-place candidate is eliminated until one holds a majority of active ballots). Each ballot then
counts for its highest-ranked final-round candidate, in the borough of its precinct (the CVR's precinct portion
matched to the 2024 precinct layer by number and name, as there). Absentee, early, question and remote ballots
are filed by House district in the CVR: each district group's own final-round split is divided among the
district's boroughs by the contest's precinct ballots there; `spread` is the part of a row so divided.

The CVR is not the certified count (it lacks the hand-counted ballots, and the 2024 export was taken before
certification), so the state-file reader scales each candidate's borough ballots to the certified final round
and marks every row of a race in more than one borough as estimated.

  python3 scripts/build-alaska-leg-rcv-boroughs.py 2022 2024 2026
"""
from __future__ import annotations

import csv
import json
import os
import re
import sys
from collections import Counter, defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "scripts", "precincts"))
import build_alaska_rcv as R  # noqa: E402

OUT = os.path.join(ROOT, "data-entry", "state-leg-county-state-files", "raw", "AK")


def run(year: int) -> None:
    anchors = json.load(open(os.path.join(ROOT, "data-entry", "precincts", "anchors", "AK.json"), encoding="utf-8"))["precincts"]
    by_num, by_name = defaultdict(list), defaultdict(list)
    for pid, p in anchors.items():
        num, name = R.precinct_key(p["name"])
        by_num[num].append(pid)
        by_name[name].append(pid)
    contests, cands, portions, groups, ballots, party_of = R.read_cvr(year)
    borough, district_of, unmatched = {}, {}, []
    for pid_, p in portions.items():
        desc = p["Description"]
        m = re.match(r"^District (\d+) - ", desc) or re.match(r"^\s*(\d+)-\d+\s", desc)
        district_of[pid_] = int(m.group(1)) if m else 0
        num, name = R.precinct_key(desc)
        if not num:
            borough[pid_] = None
            continue
        hit = [i for i in by_num.get(num, []) if i in by_name.get(name, [])] or by_name.get(name, []) or by_num.get(num, [])
        borough[pid_] = str(anchors[hit[0]]["county"]) if hit else None
        if not hit:
            unmatched.append(desc)
    print(f"{year}: {len(portions)} portions; precinct portions with no 2024 precinct (spread with the district groups): {unmatched}")
    by_contest: dict[int, Counter] = defaultdict(Counter)
    for (cid, portion, group, seq), k in ballots.items():
        by_contest[cid][seq] += k
    rows, first_rows = [], []
    for cid, c in sorted(contests.items()):
        oc = R.office_of(c["Description"])
        if not oc or oc[0] not in ("SLDU", "SLDL", "USH"):  # the U.S. House at large too (2026-12-31)
            continue
        final, rounds = R.tabulate(by_contest[cid])
        if len(rounds) == 1:
            continue
        rid = f"{year}-AK-house-1" if oc[0] == "USH" else f"{year}-AK-state_{'senate' if oc[0] == 'SLDU' else 'house'}-{oc[1].lstrip('0') if oc[0] == 'SLDL' else oc[1]}"
        for kind, alive, into in (("final", final, rows), ("first", sorted(rounds[0]), first_rows)):
            tally: dict = defaultdict(Counter)  # portion -> candidate -> ballots
            for (cid2, portion, group, seq), k in ballots.items():
                if cid2 == cid:
                    top = next((x for x in seq if x in alive), None)
                    if top is not None:
                        tally[portion][top] += k
            by_borough(rid, kind, tally, alive, into, cands, borough, district_of, rounds)
    for name, rs in (("rcv-final", rows), ("rcv-first", first_rows)):
        path = os.path.join(OUT, f"{year}-{name}.csv")
        with open(path, "w", newline="", encoding="utf-8") as f:
            w = csv.writer(f, lineterminator="\n")
            w.writerow(["race_id", "county_fips", "candidate", "ballots", "spread"])
            w.writerows(rs)
        print(f"wrote {path}: {len(rs)} rows")


def by_borough(rid, kind, tally, final, rows, cands, borough, district_of, rounds) -> None:
    """One round's ballots by borough: precinct portions in their borough; each House district's absentee, early,
    question and remote groups divided among the district's boroughs by the contest's precinct ballots there."""
    out, spread = defaultdict(Counter), defaultdict(Counter)
    weight: dict = defaultdict(Counter)  # House district -> borough -> precinct ballots in this contest
    for portion, t in tally.items():
        if borough.get(portion):
            out[borough[portion]].update(t)
            weight[district_of[portion]][borough[portion]] += sum(t.values())
    everywhere = Counter()
    for w in weight.values():
        everywhere.update(w)
    for portion, t in tally.items():
        if borough.get(portion):
            continue
        w = weight.get(district_of[portion]) or everywhere
        tot = sum(w.values())
        for b, wb in w.items():
            for x, k in t.items():
                out[b][x] += k * wb / tot
                spread[b][x] += k * wb / tot
    rnd = rounds[-1] if kind == "final" else rounds[0]
    fin = {cands[x]["Description"]: rnd[x] for x in final}
    print(f"  {rid}: {len(rounds)} rounds, {kind} {fin}, boroughs {sorted(out)}")
    for b in sorted(out):
        for x in final:
            rows.append([rid, b, cands[x]["Description"], round(out[b][x], 3), round(spread[b][x], 3)])


if __name__ == "__main__":
    for y in sys.argv[1:]:
        run(int(y))
