#!/usr/bin/env python3
"""Vermont House 2012-2020: the districts the state drew, in place of the compiled groups (stage 6, 2026-12-26).

The compiled legislative returns hold twelve entries a year that are several districts added together:
"Chittenden-6" with twelve seats is the state's Chittenden 6-1 to 6-7, "Bennington-2" is 2-1 and 2-2, and
so on (35 districts in 12 groups). The Secretary of State's election archive lists every district with
its candidates, seats and winners; the town file is already on disk (scripts/precincts/fetch_vermont.py).

Reads   data-entry/precincts/raw/official/vt/{year}_house.csv        the archive, one row per district, candidate and town
        data-entry/state-leg-results/VT-{year}.json                  the group entries: names as filed, parties, incumbents
        data-entry/state-leg-pres-by-era/VT.json                     the 2012 map's district names
Writes  data-entry/state-leg-results/VT-{year}.json                  each group replaced by its districts

A candidate keeps the name, party and incumbent mark of the group entry (the compiled file settled the
cross-endorsed parties); votes and seats are the archive's, and a district's winners are its first candidates by votes. Write-in, blank and over votes are
not candidates, as in the rest of the file. Nothing is written unless every group's candidates are all
found and every district is one of the map's.

  python3 scripts/build-vermont-house-2012-map-districts.py            # report only
  python3 scripts/build-vermont-house-2012-map-districts.py --write
"""
import collections
import json
import os
import re
import sys

import pandas as pd

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
YEARS = (2012, 2014, 2016, 2018, 2020)
NOT_CANDIDATES = {"Total Votes Cast", "Total Ballots Cast", "Undervotes", "Overvotes", "Write-Ins", "Blanks", "Spoiled"}
SUFFIX = {"jr", "sr", "ii", "iii", "iv"}


def letters(s):
    return re.sub(r"[^a-z0-9]", "", s.lower())


def person(name):
    """A name to match on: letters of the first and last name, suffixes and middle names left out."""
    parts = [re.sub(r"[^a-z]", "", p) for p in name.lower().replace(",", " ").split()]
    parts = [p for p in parts if p and p not in SUFFIX]
    return (parts[0], parts[-1]) if parts else ("", "")


def party(label):
    first = str(label).split("/")[0].strip()
    return "D" if first == "Democratic" else "R" if first == "Republican" else "O"


def main():
    write = "--write" in sys.argv
    map_keys = set(json.load(open(os.path.join(ROOT, "data-entry", "state-leg-pres-by-era", "VT.json")))["house"]["2020"])
    problems, notes, out = [], [], {}
    for year in YEARS:
        path = os.path.join(ROOT, "data-entry", "state-leg-results", f"VT-{year}.json")
        doc = json.load(open(path))
        districts = doc["house"]["districts"]
        a = pd.read_csv(os.path.join(ROOT, "data-entry", "precincts", "raw", "official", "vt", f"{year}_house.csv"), dtype=str)
        a = a[a.election_type.str.contains("General") & ~a.candidate_name.isin(NOT_CANDIDATES)]
        a = a.assign(votes=pd.to_numeric(a.votes, errors="coerce").fillna(0).astype(int), key=a.district_name.str.strip().str.replace(" ", "-"))
        by_letters = {letters(k): k for k in districts}
        a["group"] = a.key.map(lambda k: by_letters.get(letters(k)) or by_letters.get(letters(re.sub(r"-\d+$", "", k))))
        parts = a.dropna(subset=["group"]).groupby("group").key.unique()
        done = 0
        new = {}
        for g, entry in districts.items():
            keys = sorted(parts.get(g, []), key=lambda k: [int(x) for x in re.findall(r"\d+", k)])
            if len(keys) < 2:
                new[g] = entry
                continue
            if any(k not in map_keys for k in keys):
                problems.append(f"{year} {g}: {[k for k in keys if k not in map_keys]} not a district of the 2012 map")
                continue
            left = {person(c["name"]): c for c in entry["candidates"]}
            if len(left) != len(entry["candidates"]):
                problems.append(f"{year} {g}: two candidates of the group share a first and last name")
                continue
            for k in keys:
                rows = a[a.key == k]
                seats = int(rows.number_seats.iloc[0])
                cands = []
                for (name, label), r in rows.groupby(["candidate_name", "candidate_party_name"], dropna=False):
                    votes = int(r.votes.sum())
                    was = left.pop(person(name), None)
                    if was is None:  # by the votes and either name, where the name is written another way ("Leddydonovan")
                        hit = [p for p, c in left.items() if c["votes"] == votes and (p[1] == person(name)[1] or p[0] == person(name)[0])]
                        was = left.pop(hit[0]) if len(hit) == 1 else None
                    if was is None:
                        notes.append(f"{year} {k}: {name} ({label}, {votes}) is not in the group entry: added")
                        was = {"name": name, "party": party(label)}
                    elif was["votes"] != votes:
                        notes.append(f"{year} {k}: {was['name']} {was['votes']} in the group entry, {votes} in the archive: the archive's taken")
                    c = {"name": was["name"], "party": was["party"], "votes": votes}
                    if was.get("incumbent"):
                        c["incumbent"] = True
                    cands.append((c, bool(was.get("winner"))))
                cands.sort(key=lambda c: -c[0]["votes"])
                if len(cands) > seats and cands[seats - 1][0]["votes"] == cands[seats][0]["votes"]:
                    problems.append(f"{year} {k}: a tie for the last seat")
                for i, (c, was_winner) in enumerate(cands):  # the archive marks a winner town by town: the district's winners are its first candidates by votes
                    if i < seats:
                        c["winner"] = True
                    if (i < seats) != was_winner:
                        notes.append(f"{year} {k}: {c['name']} winner {was_winner} in the group entry, {i < seats} by the district's votes")
                cands = [c for c, _ in cands]
                tot = collections.Counter()
                for c in cands:
                    tot[c["party"] if c["party"] in "DR" else "O"] += c["votes"]
                e = {"demVotes": tot["D"], "repVotes": tot["R"], "othVotes": tot["O"], "totalVotes": sum(tot.values())}
                if len(cands) <= seats:
                    e["uncontested"] = True
                e["candidates"] = cands
                new[k] = e
            if left:
                problems.append(f"{year} {g}: in the group entry and not in the archive: {[c['name'] for c in left.values()]}")
            done += 1
        doc["house"]["districts"] = new
        out[path] = doc
        print(f"{year}: {done} groups replaced by {len(new) - len(districts) + done} districts; {len(districts)} entries become {len(new)}")
    for n in notes:
        print("  note:", n)
    for p in problems:
        print("  PROBLEM:", p)
    if problems:
        sys.exit("nothing written: settle the problems first")
    if not write:
        print("report only: run with --write")
        return
    for path, doc in out.items():
        with open(path) as fh:
            indent = 2 if fh.read(4).startswith("{\n  ") else 1
        with open(path, "w") as fh:
            json.dump(doc, fh, indent=indent, ensure_ascii=False)
            fh.write("\n")
    print(f"wrote {len(out)} files")


if __name__ == "__main__":
    main()
