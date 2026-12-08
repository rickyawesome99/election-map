#!/usr/bin/env python3
"""Project 2012, Phase 6: add the 2012-2015 elections of the tracked statewide offices to data/statewideOffices.json.

Input: one or more research files (a JSON list of elections, each with every candidate's votes and the total), as
gathered for this phase. For each election of a TRACKED office the script adds an entry in the file's own layout
(winner, runner-up, their shares, a note), in year order, and writes the vote counts to
data-entry/statewide/research_votes_2012_2015.csv, which scripts/project2012/build-statewide-2012-2015.py uses to
check the county sources and to fill a race that has none.

Conventions, as the 2016+ entries have them:
  - Louisiana: the entry is the deciding round. A race settled in the October primary is dated that day; one that
    went to a runoff is dated the runoff, with the primary in the note.
  - A race with no vote (one candidate filed) has no shares.
  - The runner-up is the losing candidate with the most votes; write-in lines and Nevada's "None of These
    Candidates" are not candidates.
  - Minnesota's DFL is recorded as D.

Idempotent: an election already on file (same office, seat, year, type) is replaced.

Usage: python3 scripts/project2012/merge-statewide-offices-2012-2015.py <elections.json> [...] [--write]
"""
import csv, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts" / "statewide"))
import races as R  # noqa: E402

OFFICES = ROOT / "data" / "statewideOffices.json"
VOTES = ROOT / "data-entry" / "statewide" / "research_votes_2012_2015.csv"
PARTY = {"DFL": "D", "C": "Constitution", "IAP": "Independent American", "Ref": "Reform", "IPD": "Independent Party of Delaware", "PG": "Pacific Green", "LU": "Liberty Union", "Dem": "D", "Rep": "R", "Democratic": "D", "Republican": "R",
         "Libertarian": "L", "Green": "G", "Independent": "I", "Progressive": "P"}
# A special election on a rotating three-seat body needs the seat's regular cycle in its label (scripts/statewide/races.py).
SEAT_LABEL = {("TX", "Wright seat", 2012, "special"): "Wright seat (unexpired term; regular cycle 2014)",
              ("SD", "Nelson seat", 2012, "special"): "Nelson seat (unexpired term; regular cycle 2016)"}
NOT_A_CANDIDATE = re.compile(r"write-?ins?|none of these|scatter|all others|blank", re.I)


def party(p):
    p = (p or "").strip()
    return PARTY.get(p, p) or None


def pct(v, total):
    return round(v / total * 100, 1) if v is not None and total else None


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    write = "--write" in sys.argv
    if not args:
        sys.exit(__doc__)
    data = json.loads(OFFICES.read_text())
    found = []
    for path in args:
        found += json.loads(Path(path).read_text())
    problems, added, votes_rows = [], 0, []

    # Louisiana: one entry per race, the deciding round.
    groups = {}
    for e in found:
        kind = "special" if e["type"] == "special" else "regular"
        seat = SEAT_LABEL.get((e["state"], e.get("seat") or "", e["year"], kind), e.get("seat") or "")
        groups.setdefault((e["state"], e["office"], seat, e["year"], kind), []).append(e)

    for (st, office, seat, year, kind), rounds in sorted(groups.items()):
        o = next((x for x in data.get(st, {}).get("offices", []) if x["office"] == office), None)
        if not o:
            problems.append(f"{st} {office}: office not in the file"); continue
        if o.get("tracking") != "tracked":
            problems.append(f"{st} {office}: not a tracked office, skipped"); continue
        if not 2012 <= year <= 2015:
            problems.append(f"{st} {office} {year}: outside 2012-2015, skipped"); continue
        rounds.sort(key=lambda e: e["date"])
        e = rounds[-1]
        if len(rounds) > 2 or (len(rounds) == 2 and "runoff" not in (rounds[1]["type"], rounds[0]["type"]) and st != "LA"):
            problems.append(f"{st} {office} {seat} {year}: {len(rounds)} entries of one kind: {[r['date'] for r in rounds]}")
        cands = [c for c in e["candidates"] if not NOT_A_CANDIDATE.search(c["name"])]
        total = e.get("total_votes")
        win = next((c for c in cands if c["name"] == e["winner"]), None)
        if not win:
            problems.append(f"{st} {office} {year}: winner {e['winner']!r} is not among the candidates"); continue
        losers = sorted((c for c in cands if c is not win), key=lambda c: -(c.get("votes") or 0))
        if win.get("votes") is not None and losers and (losers[0].get("votes") or 0) > win["votes"]:
            problems.append(f"{st} {office} {year}: the named winner does not have the most votes")
        if total and sum(c.get("votes") or 0 for c in e["candidates"]) > total:
            problems.append(f"{st} {office} {year}: candidates sum past the total")
        ru = losers[0] if losers else None
        note = (e.get("note") or "").strip()
        if st == "LA":
            if len(rounds) == 2:
                first = rounds[0]
                top = sorted((c for c in first["candidates"] if c.get("votes")), key=lambda c: -c["votes"])[:2]
                lead = "; ".join(f"{c['name']} {pct(c['votes'], first['total_votes'])}%" for c in top)
                note = f"Decided in the runoff. Primary {first['date']}: {lead}." + (" Both candidates were Republicans." if party(win["party"]) == "R" and ru and party(ru["party"]) == "R" else "")
            else:
                note = "Won outright in the October primary; no runoff." + (f" {note}" if note else "")
        entry = {
            "year": year, "date": e["date"], "type": kind, "seat": seat,
            "winner": win["name"], "winner_party": party(win["party"]), "winner_pct": pct(win.get("votes"), total),
            "runner_up": ru["name"] if ru else None, "runner_up_party": party(ru["party"]) if ru else None,
            "runner_up_pct": pct(ru.get("votes"), total) if ru else None, "note": note,
        }
        o["elections"] = [x for x in o["elections"] if not (x["year"] == year and x["type"] == kind and (x.get("seat") or "") == seat)] + [entry]
        o["elections"].sort(key=lambda x: (x["year"], x["date"] or ""))
        url = (e.get("source_url") or "").split("#")[0]
        if url and url not in o["sources"]:
            o["sources"].append(url)
        added += 1
        votes_rows.append([st, office, seat, year, e["date"], kind, win["name"], win.get("votes") if win.get("votes") is not None else "",
                           ru["name"] if ru else "", ru.get("votes") if ru and ru.get("votes") is not None else "", total or "", e.get("source_url") or ""])

    # Every new race must land on a seat the 2016+ data already knows, or be flagged.
    known = {r.seat_id for r in R.tracked_races()} if not write else set()
    if write:
        OFFICES.write_text(json.dumps(data, indent=1, ensure_ascii=False) + "\n")
        with open(VOTES, "w", newline="") as f:
            w = csv.writer(f, lineterminator="\n")
            w.writerow(["state", "office", "seat", "year", "date", "type", "winner", "winner_votes", "runner_up", "runner_up_votes", "total_votes", "source_url"])
            w.writerows(votes_rows)
    else:
        for (st, office, seat, year, kind) in sorted(groups):
            o = next((x for x in data.get(st, {}).get("offices", []) if x["office"] == office and x.get("tracking") == "tracked"), None)
            if not o:
                continue
            try:
                name, sl = R.seat_name(st, seat, year, kind != "regular") if o["seats"] > 1 else ("", "")
            except ValueError as err:
                problems.append(str(err)); continue
            sid = f"{st.lower()}-{R.office_slug(office)}" + (f"-{sl}" if name else "")
            if sid not in known:
                problems.append(f"{st} {office} {seat!r} {year}: seat id {sid} is new")
    print(f"{added} elections {'written' if write else 'ready'}; {len(problems)} notes")
    print("\n".join("  " + p for p in problems))


if __name__ == "__main__":
    main()
