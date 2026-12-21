#!/usr/bin/env python3
"""The 2024 legislative seats decided without a November vote, in Oklahoma, Florida and Hawaii.

These states declare an unopposed candidate elected (or cancel the general once a primary settles the seat) and print
no count, so MEDSL's 2024 file has no row for the seat and the chamber came out short: Oklahoma's House held 32 of its
101 districts. The 2012-2022 files (Klarner) list the same kind of seat as noCount with the winner's name; this puts
2024 in that form. No votes are added, so district sums still equal the statewide rows.

Winners: Wikipedia's 2024 election article for each chamber, read 2026-12-21. The set was checked two ways: every district
absent from the results file is one the article shows with a single party left before November, and the seats added plus
the seats already on file give the chamber's certified composition (seats won in data-entry/state_leg.csv).

`*` marks an incumbent. Not covered here: Texas House 56, Rhode Island House (one seat) and North Dakota House 9 and 15,
which are absent from MEDSL's file although they were voted on; they need the states' own counts. Hawaii Senate 5 (a special
election) is left to the special-elections list.

  python3 scripts/add-state-leg-unopposed-2024.py --report | --write
Then: node scripts/build-state-leg-results.mjs && node scripts/split-state-leg-results.mjs, and the derived builds.
"""
from __future__ import annotations

import csv
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DIR = ROOT / "data-entry" / "state-leg-results"
SEATS = {
    ("OK", "house", "R"): """2 Jim Olsen*;3 Rick West*;5 Josh West*;6 Rusty Cornwell*;7 Steve Bashore*;8 Tom Gann*;9 Mark Lepak*;10 Judd Strom*;
        11 John Kane*;13 Neil Hays*;14 Chris Sneed*;15 Tim Turner;17 Jim Grego*;18 David Smith*;19 Justin Humphrey*;21 Cody Maynard*;
        22 Ryan Eaves;23 Derrick Hildebrant;24 Chris Banning*;25 Ronny Johns*;27 Danny Sterling*;28 Danny Williams*;29 Kyle Hilbert*;
        30 Mark Lawson*;31 Collin Duel*;32 Jim Shaw;33 Molly Jenkins;35 Ty Burns*;36 John George*;40 Chad Caldwell*;42 Cynthia Roe*;
        47 Brian Hill*;48 Tammy Townley*;49 Josh Cantrell*;50 Stacy Jo Adams;51 Brad Boles*;52 Gerrid Kendrix*;53 Jason Blair;
        54 Kevin West*;55 Nick Archer*;56 Dick Lowe*;57 Anthony Moore*;58 Carl Newton*;59 Mike Dobrinski*;60 Mike Kelley;
        61 Kenton Patzkowsky*;65 Toni Hasenbeck*;67 Rob Hall;68 Mike Lay;69 Mark Tedford*;75 T. J. Marti*;76 Ross Ford*;80 Stan May*;
        81 Mike Osburn*;82 Nicole Miller*;91 Chris Kannady*;96 Preston Stinson*;101 Robert Manger*""",
    ("OK", "house", "D"): """44 Jared Deck*;71 Amanda Swope*;72 Michelle McCane;73 Ron Stewart;77 John Waldron*;78 Meloyde Blancett*;
        89 Arturo Alonso*;92 Forrest Bennett*;93 Mickey Dollens*;97 Jason Lowe*;99 Ajay Pittman*""",
    ("OK", "senate", "R"): """1 Micheal Bergstrom*;5 George Burns*;9 Avery Frix;13 Jonathan Wingard;17 Shane Jett*;19 Roland Pederson*;
        23 Lonnie Paxton*;27 Casey Murdock*;29 Julie Daniels*;31 Spencer Kern;41 Adam Pugh*;45 Paul Rosino*""",
    ("OK", "senate", "D"): "11 Regina Goodwin",
    ("FL", "house", "D"): """21 Yvonne Hayes Hinson*;41 Bruce Antone*;44 Rita Harris*;88 Jervonte Edmonds*;92 Kelly Skidmore*;
        95 Christine Hunschofsky*;96 Dan Daley*;97 Lisa Dunkley*;98 Mitch Rosenwald;99 Daryl Campbell*;101 Hillary Cassel*;
        104 Felicia Robinson*;107 Wallace Aristide;108 Dotie Joseph*;109 Ashley Gantt*""",
    ("FL", "senate", "D"): "15 Geraldine Thompson*;17 Carlos Guillermo Smith",
    # House 1: Mark Nakashima died in July 2024 and, with nobody else filed, was elected posthumously.
    ("HI", "house", "D"): """1 Mark Nakashima*;2 Sue Lee Loy;9 Justin Woodson*;10 Tyson Miyake*;19 Mark Hashem*;23 Ikaika Olds;25 Kim Coco Iwamoto;
        26 Della Au Belatti*;28 Daniel Holt*;33 Sam Satoru Kong*;35 Cory Chun*;36 Rachele Lamosao*;44 Darius Kila*;51 Lisa Marten*""",
    ("HI", "house", "R"): "18 Gene Ward*;43 Kanani Souza*",
    ("HI", "senate", "D"): "1 Lorraine Inouye*;4 Tim Richards III*;19 Henry Aquino*;24 Jarrett Keohokalole*",
}
# The name the site already uses for the same person, where the article's differs.
SITE_NAME: dict[tuple[str, str], str] = {("OK", "Stacy Jo Adams"): "Stacy Adams", ("HI", "Tim Richards III"): "Tim Richards", ("HI", "Henry Aquino"): "Henry J. C. Aquino"}
STATE = {"OK": "Oklahoma", "FL": "Florida", "HI": "Hawaii"}
# Seats on file whose election was a special, not part of the chamber's regular class.
SPECIAL = {("OK", "senate"): {"46"}}


def main() -> None:
    write = "--write" in sys.argv
    files: dict[str, tuple[dict, int]] = {}
    for (st, chamber, party), text in SEATS.items():
        if st not in files:
            raw = (DIR / f"{st}-2024.json").read_text()
            files[st] = (json.loads(raw), 2 if raw.startswith('{\n  "') else 1)
        ds = files[st][0][chamber]["districts"]
        for item in text.split(";"):
            key, name = item.strip().split(" ", 1)
            inc = name.endswith("*")
            name = name.rstrip("*").strip()
            name = SITE_NAME.get((st, name), name)
            if key in ds and not ds[key].get("noCount"):
                sys.exit(f"{st} {chamber} {key} already has a count")
            c = {"name": name, "party": party, "votes": None}
            if inc:
                c["incumbent"] = True
            c["winner"] = True
            ds[key] = {"demVotes": None, "repVotes": None, "othVotes": None, "totalVotes": None, "noCount": True, "uncontested": True, "candidates": [c]}
    want = {(r["state_name"], r["type"].lower()): r for r in csv.DictReader(open(ROOT / "data-entry" / "state_leg.csv")) if r["year"] == "2024"}
    for st, (j, indent) in files.items():
        for chamber, block in j.items():
            ds = block["districts"]
            block["districts"] = dict(sorted(ds.items(), key=lambda kv: int(kv[0]) if kv[0].isdigit() else 10**6))
            won = {"D": 0, "R": 0, "O": 0}
            for k, r in ds.items():
                if k not in SPECIAL.get((st, chamber), set()):
                    for c in r["candidates"]:
                        won[c["party"]] += bool(c.get("winner"))
            n = sum(bool(r.get("noCount")) for r in ds.values())
            block["note"] = " ".join(x for x in [
                f"{n} seats decided without a November vote, winners from Wikipedia's 2024 article (scripts/add-state-leg-unopposed-2024.py).",
                block.get("note", "") if not block.get("note", "").startswith("only ") and "add-state-leg-unopposed" not in block.get("note", "") else ""] if x)
            row = want[(STATE[st], chamber)]
            print(f"{st} {chamber}: {len(ds)} districts, {n} without a count; won D {won['D']} R {won['R']}, statewide row D {row['dem_seats_won']} R {row['rep_seats_won']} of {row['seats_up']}")
        if write:
            (DIR / f"{st}-2024.json").write_text(json.dumps(j, indent=indent, ensure_ascii=False) + "\n")


main()
