"""Rule two entries on the candidate list to be one person.

    python3 scripts/standard/merge-candidates.py <id that goes> <id that stays> "why"

Every spelling of the first is pointed at the second, the first id becomes an old address that
redirects, and the ruling is recorded in data/edits/candidate_rulings.csv. Run the standard
build afterwards. Only data/edits/ is touched.
"""
import csv
import datetime
import os
import sys

EDITS = os.path.join(os.path.dirname(__file__), "..", "..", "data", "edits")


def load(name):
    with open(os.path.join(EDITS, name), newline="") as f:
        return list(csv.reader(f))


def save(name, rows):
    with open(os.path.join(EDITS, name), "w", newline="") as f:
        csv.writer(f, lineterminator="\n").writerows(rows)


def merge(gone, kept, why, names, aliases, rulings, today):
    mine = [r for r in names[1:] if r[2] == gone]
    theirs = [r for r in names[1:] if r[2] == kept]
    if not mine or not theirs:
        raise SystemExit(f"not on the list: {gone if not mine else kept}")
    std = lambda rows: next(r for r in rows if r[3].startswith("standard name"))
    have = {(r[0], r[1]) for r in theirs}
    out = [names[0]]
    for r in names[1:]:
        if r[2] == gone:
            if (r[0], r[1]) in have:
                continue
            r = [r[0], r[1], kept, "source spelling", r[4] or f"merged from {gone} {today}"]
        out.append(r)
    names[:] = out
    for a in aliases[1:]:
        if a[1] == gone:
            a[1] = kept
    if not any(a[0] == gone for a in aliases[1:]):
        aliases.append([gone, kept, today])
    rulings.append([std(mine)[1], std(mine)[0], std(theirs)[0], "same", why])


if __name__ == "__main__":
    gone, kept, why = sys.argv[1:4]
    names, aliases, rulings = load("candidate_names.csv"), load("candidate_aliases.csv"), load("candidate_rulings.csv")
    merge(gone, kept, why, names, aliases, rulings, datetime.date.today().isoformat())
    save("candidate_names.csv", names); save("candidate_aliases.csv", aliases); save("candidate_rulings.csv", rulings)
    print(f"{gone} -> {kept}")
