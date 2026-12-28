"""Clark County, Nevada, 3 November 2026: votes by precinct counted from the county's cast vote record
(clarkcountynv.gov, Elections, "Cast Vote Record": 26GE_CC_CVR_Export_NOV_Final_Confidential.zip, one CSV of
1.7 GB, kept as raw/direct/NV/precincts/Clark/cvr.zip). The county posts no statement of vote by precinct
that a script can read, and the state's precinct file is not posted.

The CSV is a Dominion export: line 2 names the contest over each column ("GOVERNOR (Vote For=1)"), line 3 the
candidate, line 4 the party; then one line per ballot card with its CountingGroup, its PrecinctPortion
("3000.1 (03030800)": precinct 3000, portion 1) and a 1 under each candidate marked. A card with more marks in
a contest than may be voted for is an overvote and counts for nobody. Mail and early votes are on the voter's
own precinct. The record is the "Confidential" one: the county withholds the cards of very small groups, so
a count can fall a few votes short of the canvass (governor: 39 of 416,208 for the leader).

Writes data-entry/results-2026/derived/NV_clark_precincts.csv (precinct, contest, candidate, party, votes):
the federal, state and legislative contests only.

    python3 scripts/results_2026/tally_clark_cvr.py"""
import csv
import io
import re
import zipfile
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "data-entry" / "results-2026" / "raw" / "direct" / "NV" / "precincts" / "Clark" / "cvr.zip"
OUT = ROOT / "data-entry" / "results-2026" / "derived" / "NV_clark_precincts.csv"
OURS = re.compile(r"^(REPRESENTATIVE IN CONGRESS|GOVERNOR|LIEUTENANT GOVERNOR|SECRETARY OF STATE|STATE TREASURER|STATE CONTROLLER|ATTORNEY GENERAL|STATE SENAT|STATE ASSEMBLY|UNITED STATES SENAT)")


def main():
    with zipfile.ZipFile(SRC) as z, z.open(z.namelist()[0]) as raw:
        rows = csv.reader(io.TextIOWrapper(raw, encoding="utf-8-sig", newline=""))
        next(rows)
        contests, cands, parties, head = next(rows), next(rows), next(rows), None
        head = parties   # the fourth line also names the leading columns
        pp = head.index("PrecinctPortion")
        groups = defaultdict(list)
        for j, c in enumerate(contests):
            if OURS.match(c):
                groups[c].append(j)
        limit = {c: int(re.search(r"Vote For=(\d+)", c).group(1)) for c in groups}
        tally, cards = defaultdict(int), 0
        for r in rows:
            cards += 1
            m = re.match(r"\s*(\d+)", r[pp])
            pct = m.group(1) if m else r[pp].strip()
            for c, cols in groups.items():
                marked = [j for j in cols if r[j] == "1"]
                if 0 < len(marked) <= limit[c]:
                    for j in marked:
                        tally[(pct, c, j)] += 1
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with OUT.open("w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["precinct", "contest", "candidate", "party", "votes"])
        for (pct, c, j), v in sorted(tally.items(), key=lambda kv: (kv[0][0], contests.index(kv[0][1]), kv[0][2])):
            w.writerow([pct, re.sub(r"\s*\(Vote For=\d+\)", "", c), cands[j], parties[j], v])
    print(cards, "cards;", len({k[0] for k in tally}), "precincts;", len(groups), "contests", sorted(groups)[:60])


if __name__ == "__main__":
    main()
