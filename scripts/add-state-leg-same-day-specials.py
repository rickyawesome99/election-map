#!/usr/bin/env python3
"""Election Day specials that the regular legislative result files lacked.

User rule (2026-12-21): an election held on Election Day with the regular races counts toward its chamber's raw vote
margin, special or not. Of the specials held on a regular November election day with a chamber election on file, 39 were
already in the chamber's district rows; these had votes and were not. (Seats filled with no vote held, such as Oklahoma
Senate 48 in 2024, have nothing to add.) Seats up and seats won in state_leg.csv keep describing the regular class.

Votes: North Dakota and Texas from the RDH 2024 precinct files (North Dakota's equal Ballotpedia's exactly; Texas House
56, where the regular and special contests were the same two people, reads 56,195 / 25,733 in RDH). Nebraska 31, 2022
from Ballotpedia; the ballot is nonpartisan, party is the affiliation (Kauth R, Royers D).

Also here: Rhode Island House 54 and 72 (2024), regular unopposed seats whose votes sat in the file's unassigned
"Statewide" row, are given their own districts. The chamber's total does not change.

  python3 scripts/add-state-leg-same-day-specials.py --report | --write
Then: node scripts/build-state-leg-results.mjs && node scripts/split-state-leg-results.mjs && node data-entry/build.js,
and the derived builds.
"""
import csv
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DIR = ROOT / "data-entry" / "state-leg-results"
CSV = ROOT / "data-entry" / "state_leg.csv"
# (state, year, chamber, district): [(name, party, votes, winner, incumbent)]
ADD = {
    ("ND", 2024, "house", "9"): [("Jayme Davis", "D", 3032, 1, 1), ("Collette Brown", "D", 2302, 1, 0), ("David Brien", "R", 2266, 0, 0), ("Robert Graywater", "R", 1817, 0, 0), ("Write-In", "O", 4, 0, 0)],
    ("ND", 2024, "house", "15"): [("Kathy Frelich", "R", 5712, 1, 1), ("Donna Henderson", "R", 4354, 1, 1), ("Write-In", "O", 93, 0, 0)],
    ("ND", 2024, "house", "23"): [("Dennis Nehring", "R", 3892, 1, 1), ("Mark Casler", "D", 735, 0, 0), ("Write-In", "O", 22, 0, 0)],
    ("ND", 2024, "senate", "9"): [("Richard Marcellais", "D", 3395, 1, 0), ("Judy Estenson", "R", 2134, 0, 1), ("Write-In", "O", 5, 0, 0)],
    ("ND", 2024, "senate", "15"): [("Kent Weston", "R", 6777, 1, 1), ("Write-In", "O", 104, 0, 0)],
    ("TX", 2024, "house", "56"): [("Pat Curry", "R", 56195, 1, 0), ("Erin Shank", "D", 25733, 0, 0)],
    ("NE", 2022, "senate", "31"): [("Kathleen Kauth", "R", 8076, 1, 1), ("Tim Royers", "D", 7306, 0, 0)],
}
# (row's state_name, year, type) -> (state, chamber, what to append to its source)
ROWS = {
    ("North Dakota", "2024", "House"): ("ND", "house", "; SD9, 15 and 23 specials from RDH 2024 precinct results"),
    ("North Dakota", "2024", "Senate"): ("ND", "senate", " (SD9 and 15 specials too)"),
    ("Texas", "2024", "House"): ("TX", "house", "; HD56 from RDH 2024 precinct results"),
    ("Nebraska", "2022", "House"): ("NE", "senate", "; LD31 special from Ballotpedia"),
}


def block(cands):
    t = {p: sum(c[2] for c in cands if c[1] == p) for p in "DRO"}
    out = {"demVotes": t["D"], "repVotes": t["R"], "othVotes": t["O"], "totalVotes": sum(t.values())}
    if not (t["D"] and t["R"]):
        out["uncontested"] = True
    out["candidates"] = [{"name": n, "party": p, "votes": v, **({"incumbent": True} if i else {}), **({"winner": True} if w else {})} for n, p, v, w, i in cands]
    return out


def main():
    write = "--write" in sys.argv
    files = {}

    def load(st, y):
        if (st, y) not in files:
            raw = (DIR / f"{st}-{y}.json").read_text()
            files[st, y] = (json.loads(raw), 2 if raw.startswith('{\n  "') else 1)
        return files[st, y][0]

    for (st, y, ch, d), cands in ADD.items():
        load(st, y)[ch]["districts"][d] = block(cands)
    ri = load("RI", 2024)["house"]["districts"]
    pool = ri["Statewide"]
    for d, surname, name in (("54", "O'Brien", "William W O'Brien"), ("72", "Cortvriend", "Terri-Denise Cortvriend")):
        c = next((c for c in pool["candidates"] if c["name"].endswith(surname)), None)
        if c:
            ri[d] = block([(name, "D", c["votes"], 1, 1)])
            pool["candidates"].remove(c)
            pool["demVotes"] -= c["votes"]
            pool["totalVotes"] -= c["votes"]
    for (j, _) in files.values():
        for b in j.values():
            b["districts"] = dict(sorted(b["districts"].items(), key=lambda kv: (0, int(kv[0]), "") if kv[0].isdigit() else (1, 0, kv[0])))
    with open(CSV, newline="") as fh:
        rd = csv.DictReader(fh)
        fields, rows = rd.fieldnames, list(rd)
    for r in rows:
        k = (r["state_name"], r["year"], r["type"])
        if k not in ROWS:
            continue
        st, ch, note = ROWS[k]
        ds = [x for x in load(st, int(r["year"]))[ch]["districts"].values() if x["totalVotes"] is not None]
        D, R, O = (sum(x[f] for x in ds) for f in ("demVotes", "repVotes", "othVotes"))
        T = D + R + O
        print(k, f"{r['dem_votes']}/{r['rep_votes']} margin {r['margin']} -> {D}/{R} margin {(R - D) / T * 100:.1f}")
        r.update(dem_votes=str(D), rep_votes=str(R), oth_votes=str(O), total_votes=str(T), vote_margin=str(R - D),
                 dem_pct=f"{D / T * 100:.1f}", rep_pct=f"{R / T * 100:.1f}", oth_pct=f"{O / T * 100:.1f}", margin=f"{(R - D) / T * 100:.1f}")
        if note not in r["source"]:
            r["source"] += note
    print("RI unassigned row:", pool["demVotes"], pool["othVotes"], pool["totalVotes"])
    if write:
        for (st, y), (j, indent) in files.items():
            (DIR / f"{st}-{y}.json").write_text(json.dumps(j, indent=indent, ensure_ascii=False) + "\n")
        nl = "\r\n" if b"\r\n" in CSV.read_bytes()[:4000] else "\n"
        with open(CSV, "w", newline="") as fh:
            w = csv.DictWriter(fh, fieldnames=fields, lineterminator=nl)
            w.writeheader()
            w.writerows(rows)


main()
