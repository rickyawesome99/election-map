"""Put the hand-kept candidate lists on the standard's names.

    python3 scripts/standard/apply-names.py            list what would change
    python3 scripts/standard/apply-names.py --write    rewrite the files
    python3 scripts/standard/apply-names.py --write --only data/stateLegDistricts.ts    one module list (its builder runs this itself)

The lists below name people in the spelling their own source used (Ballotpedia, Open States, a
party's candidate page). Each such spelling that the standard knows for that state
(data/standard/candidate_spellings.csv, built from data/edits/candidate_names.csv) is replaced by the
person's standard name (data/standard/candidates.csv). Only names change. Run it again after one of
these lists is refreshed from its source, or after a standard build that changes a standard name; a
second run with nothing new changes nothing. Allowed by the user on 2026-12-23 for these lists only:
results data still changes through the standard build and never in place.
"""
import csv
import json
import os
import re
import sys

ROOT = os.path.join(os.path.dirname(__file__), "..", "..")
STD = os.path.join(ROOT, "data", "standard")

# Module files written as JSON text: a state key opens each state's block, names sit on "name" lines.
MODULES = [
    "data/stateLegCandidates2026.ts",
    "data/stateLegOutgoing2026.ts",
    "data/stateLegDistricts.ts",
]
# CSV lists: file, the columns that hold a person's name, and the state (a column name, or a fixed abbreviation).
TABLES = [
    ("data-entry/nebraska_2026_candidate_parties.csv", ["candidate"], "NE"),
    ("data-entry/nebraska_2018_candidate_parties.csv", ["candidate"], "NE"),
    ("data-entry/nebraska_2018_members.csv", ["incumbent", "elected"], "NE"),
    # The 2026 seat lists data-entry/build.js turns into data/forecastData.ts: run `node data-entry/build.js` after a change.
    ("data-entry/senate_seats.csv", ["current_incumbent", "dem_name", "rep_name"], "state_abbr"),
    ("data-entry/governor_seats.csv", ["current_incumbent", "dem_name", "rep_name"], "state_abbr"),
    ("data-entry/house_seats.csv", ["current_incumbent", "dem_name", "rep_name"], "state_abbr"),
]


def lookup():
    names = {r["candidate_id"]: r["name"] for r in csv.DictReader(open(os.path.join(STD, "candidates.csv"), newline="", encoding="utf-8"))}
    return {(r["state"], r["spelling"]): names[r["candidate_id"]] for r in csv.DictReader(open(os.path.join(STD, "candidate_spellings.csv"), newline="", encoding="utf-8")) if r["candidate_id"] in names}


STATE = re.compile(r'^\s{1,2}"([A-Z]{2})": \{$')
NAME = re.compile(r'^(\s*"name": )(".*")(,?)$')


def module(path, std, write):
    lines = open(path, encoding="utf-8").read().split("\n")
    state, changes = None, []
    for i, line in enumerate(lines):
        m = STATE.match(line)
        if m:
            state = m.group(1)
            continue
        m = NAME.match(line)
        if not m or not state:
            continue
        old = json.loads(m.group(2))
        new = std.get((state, old))
        if new and new != old:
            lines[i] = m.group(1) + json.dumps(new, ensure_ascii=False) + m.group(3)
            changes.append((state, old, new))
    if write and changes:
        open(path, "w", encoding="utf-8").write("\n".join(lines))
    return changes


def table(path, cols, state, std, write):
    with open(path, newline="", encoding="utf-8") as f:
        text = f.read()
    rows = list(csv.reader(text.splitlines()))
    head, changes = rows[0], []
    for r in rows[1:]:
        st = state if len(state) == 2 else r[head.index(state)]
        for c in cols:
            j = head.index(c)
            if j < len(r):
                new = std.get((st, r[j]))
                if new and new != r[j]:
                    changes.append((st, r[j], new))
                    r[j] = new
    if write and changes:
        term = "\r\n" if "\r\n" in text else "\n"
        with open(path, "w", newline="", encoding="utf-8") as f:
            csv.writer(f, lineterminator=term).writerows(rows)
    return changes


# Lists kept as a JSON array of rows, one row a line: file, the positions of the names in a row, the position of the state.
ROW_LISTS = [
    # Every race of the calendar, markets and polls pages (scripts/generate-race-calendar.py writes it in its sources' spellings).
    ("data/raceCalendarRows.json", [7, 9], 2),
]


def row_list(path, cols, state, std, write):
    text = open(path, encoding="utf-8").read()
    rows, changes = json.loads(text), []
    for r in rows:
        for j in cols:
            new = std.get((r[state], r[j])) if isinstance(r[j], str) else None
            if new and new != r[j]:
                changes.append((r[state], r[j], new))
                r[j] = new
    if write and changes:
        open(path, "w", encoding="utf-8").write("[\n" + ",\n".join(json.dumps(r, separators=(",", ":"), ensure_ascii=False) for r in rows) + "\n]" + ("\n" if text.endswith("\n") else ""))
    return changes


PHOTOS = "lib/candidatePhotos.ts"
PHOTO = re.compile(r'^(\s*)("(?:[^"\\]|\\.)*")(: "/candidates/.*)$')


def photos(path, write):
    """The photo list is keyed by name alone and is read by browser code, which cannot look a spelling up. A key that
    is a spelling of exactly one person is renamed to that person's standard name; one that could be two people stays."""
    names = {r["candidate_id"]: r["name"] for r in csv.DictReader(open(os.path.join(STD, "candidates.csv"), newline="", encoding="utf-8"))}
    ids = {}
    for r in csv.DictReader(open(os.path.join(STD, "candidate_spellings.csv"), newline="", encoding="utf-8")):
        ids.setdefault(r["spelling"], set()).add(r["candidate_id"])
    lines = open(path, encoding="utf-8").read().split("\n")
    keys = {json.loads(m.group(2)) for m in map(PHOTO.match, lines) if m}
    changes, unsure = [], []
    for i, line in enumerate(lines):
        m = PHOTO.match(line)
        if not m:
            continue
        old = json.loads(m.group(2))
        who = ids.get(old, set())
        if len(who) > 1:
            unsure.append(old)
        if len(who) != 1 or old in names.values():
            continue
        new = names[next(iter(who))]
        if new != old and new not in keys:
            lines[i] = m.group(1) + json.dumps(new, ensure_ascii=False) + m.group(3)
            keys.add(new)
            changes.append(("", old, new))
    if write and changes:
        open(path, "w", encoding="utf-8").write("\n".join(lines))
    return changes, unsure


def main():
    write = "--write" in sys.argv
    std = lookup()
    total = 0
    # --only <file>: one module file, as its builder calls it right after writing the file.
    if "--only" in sys.argv:
        rel = sys.argv[sys.argv.index("--only") + 1]
        if rel not in MODULES:
            sys.exit(f"{rel} is not one of the module lists: {', '.join(MODULES)}")
        ch = module(os.path.join(ROOT, rel), std, write)
        print(f"{rel}: {len(ch)} names put on the standard's" if write else f"{rel}: {len(ch)} names would change")
        return
    for rel in MODULES:
        ch = module(os.path.join(ROOT, rel), std, write)
        total += len(ch)
        print(f"{rel}: {len(ch)} names" + ("" if not ch else "  e.g. " + "; ".join(f"{s} {a} -> {b}" for s, a, b in ch[:3])))
    for rel, cols, state in TABLES:
        ch = table(os.path.join(ROOT, rel), cols, state, std, write)
        total += len(ch)
        print(f"{rel}: {len(ch)} names" + ("" if not ch else "  e.g. " + "; ".join(f"{s} {a} -> {b}" for s, a, b in ch[:3])))
    for rel, cols, state in ROW_LISTS:
        ch = row_list(os.path.join(ROOT, rel), cols, state, std, write)
        total += len(ch)
        print(f"{rel}: {len(ch)} names" + ("" if not ch else "  e.g. " + "; ".join(f"{s} {a} -> {b}" for s, a, b in ch[:3])))
    ch, unsure = photos(os.path.join(ROOT, PHOTOS), write)
    total += len(ch)
    print(f"{PHOTOS}: {len(ch)} keys" + ("" if not ch else "  e.g. " + "; ".join(f"{a} -> {b}" for _, a, b in ch[:4])) + (f"  (left as they are, a spelling of two people: {', '.join(unsure)})" if unsure else ""))
    print(f"{total} names " + ("rewritten" if write else "would change (run with --write)"))


if __name__ == "__main__":
    main()
