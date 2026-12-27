#!/usr/bin/env python3
"""New York City 2024: the district of every election district, from the Board of Elections' own files.

The 2024 New York precinct file (Redistricting Data Hub) holds the votes of each election district and no
list of the districts its races belong to. The Board of Elections in the City of New York posts one
"EDLevel.csv" per contest of the general election (vote.nyc, Election Results Summary 2024): one row per
election district and tally line, with the contest's district in "District Key". This reads a folder of
those files (President, U.S. Senator, Representative in Congress, State Senator, Member of the Assembly)
and writes one row per election district:

  data-entry/precincts/raw/official/ny/2024/nyc_ed_districts.csv
  county (FIPS), ad, ed, status, ush, sldu, sldl, then each office's votes for its Democratic and Republican
  candidates (every ballot line of the candidate) and all other votes, as a check on the precinct file.

  python3 -I scripts/precincts/new_york_city_2024.py <folder of EDLevel.csv files> [--write]

build_results_2024.py reads the table (new_york_city_districts). The assembly district of an election
district is in its own number ("AD 77 ED 1"); the table still takes it from the contest file.
"""
from __future__ import annotations

import csv
import re
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data-entry" / "precincts" / "raw" / "official" / "ny" / "2024" / "nyc_ed_districts.csv"
FIPS = {"Bronx": "36005", "Kings": "36047", "New York": "36061", "Queens": "36081", "Richmond": "36085"}
OFFICE = {"President/Vice President": "PRES", "United States Senator": "USS", "Representative in Congress": "USH", "State Senator": "SLDU", "Member of the Assembly": "SLDL"}
# Lines that count ballots, not votes for a candidate.
COUNTERS = {"Public Counter", "Manually Counted Emergency", "Absentee / Military", "Federal", "Affidavit", "Special Presidential"}


def read(folder: Path):
    """(county, ad, ed) -> status, district per office, votes per office and candidate line. A contest is posted citywide
    and again per borough: a line read twice is counted once."""
    status: dict[tuple, str] = {}
    district: dict[tuple, dict[str, str]] = defaultdict(dict)
    votes: dict[tuple, dict[str, dict[str, int]]] = defaultdict(lambda: defaultdict(dict))
    problems: list[str] = []
    files = sorted(folder.glob("*EDLevel.csv"))
    for f in files:
        with open(f, newline="", encoding="utf-8-sig") as h:
            for r in csv.reader(h):
                if len(r) != 22 or r[0] != "AD":  # every row repeats the eleven column names, then holds the eleven values
                    problems.append(f"{f.name}: a row of {len(r)} fields")
                    continue
                ad, ed, county, st, _event, _party, office, key, _votefor, unit, tally = r[11:]
                o = OFFICE.get(office)
                if o is None:
                    continue
                if county not in FIPS:
                    problems.append(f"{f.name}: county {county!r}")
                    continue
                k = (FIPS[county], int(ad), int(ed))
                status.setdefault(k, st)
                if o in ("USH", "SLDU", "SLDL"):
                    if district[k].setdefault(o, key) != key:
                        problems.append(f"{county} AD {ad} ED {ed}: {office} in districts {district[k][o]} and {key}")
                if unit in COUNTERS:
                    continue
                n = int(tally.replace(",", "") or 0)
                if votes[k][o].setdefault(unit, n) != n:
                    problems.append(f"{county} AD {ad} ED {ed}: {office} {unit}: {votes[k][o][unit]} and {n}")
    return files, status, district, votes, problems


def sides(lines: dict[str, int], party_of: dict[str, str]) -> tuple[int, int, int]:
    d = r = o = 0
    for unit, n in lines.items():
        p = party_of.get(re.sub(r"\s*\([^()]*\)$", "", unit))
        if p == "D":
            d += n
        elif p == "R":
            r += n
        else:
            o += n
    return d, r, o


def main() -> None:
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if len(args) != 1:
        sys.exit(__doc__)
    files, status, district, votes, problems = read(Path(args[0]))
    # A candidate's side: the Democratic line, else the Republican line, per contest (office and district).
    party: dict[tuple, dict[str, str]] = defaultdict(dict)
    for k, by_office in votes.items():
        for o, lines in by_office.items():
            contest = (o, district[k].get(o, ""))
            for unit in lines:
                m = re.match(r"^(.*?)\s*\(([^()]*)\)$", unit)
                if not m:
                    continue
                if m.group(2) == "Democratic":
                    party[contest][m.group(1)] = "D"
                elif m.group(2) == "Republican":
                    party[contest].setdefault(m.group(1), "R")
    rows = []
    for k in sorted(status):
        row = {"county": k[0], "ad": k[1], "ed": k[2], "status": status[k], **{o.lower(): district[k].get(o, "") for o in ("USH", "SLDU", "SLDL")}}
        for o in ("PRES", "USS", "USH", "SLDU", "SLDL"):
            d, r, x = sides(votes[k].get(o, {}), party[(o, district[k].get(o, ""))])
            row.update({f"{o.lower()}_d": d, f"{o.lower()}_r": r, f"{o.lower()}_o": x})
        rows.append(row)
    in_play = [r for r in rows if r["status"] == "IN-PLAY"]
    print(f"{len(files)} files; {len(rows)} election districts, {len(in_play)} in play; districts: " + ", ".join(f"{o} {len({r[o.lower()] for r in rows if r[o.lower()]})}" for o in ("USH", "SLDU", "SLDL")))
    print("city totals (D, R, other): " + "; ".join(f"{o} {sum(r[o.lower() + '_d'] for r in rows):,} / {sum(r[o.lower() + '_r'] for r in rows):,} / {sum(r[o.lower() + '_o'] for r in rows):,}" for o in ("PRES", "USS", "USH", "SLDU", "SLDL")))
    for p in problems[:20]:
        print("  problem:", p)
    if problems:
        sys.exit(f"{len(problems)} problem(s); nothing written")
    if "--write" in sys.argv:
        OUT.parent.mkdir(parents=True, exist_ok=True)
        with open(OUT, "w", newline="") as h:
            w = csv.DictWriter(h, fieldnames=list(rows[0]), lineterminator="\n")
            w.writeheader()
            w.writerows(rows)
        print(f"wrote {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
