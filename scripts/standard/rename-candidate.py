"""Change a person's standard name (and, with it, their id).

    python3 scripts/standard/rename-candidate.py <id> "New Name" "why"
    python3 scripts/standard/rename-candidate.py --file renames.csv      (columns: id,name,why)

The person's "standard name" row in data/edits/candidate_names.csv takes the new name; the old name stays
as a source spelling, so everything filed under it still reaches the person. The id becomes the address
form of the new name (with the state, then a number, where another person already has it); the old id is
added to candidate_aliases.csv so the old address redirects. Rows of candidate_in_race.csv and
party_assignments.csv follow the id; rows of corrections.csv that name the person in their state's races
follow the name. A rename is refused when the new name already leads to another person in the state.
Run the standard build afterwards, then apply-names.py --write. Only data/edits/ is touched.
"""
import csv
import datetime
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import names as N  # noqa: E402

EDITS = os.path.join(os.path.dirname(__file__), "..", "..", "data", "edits")


def load(name):
    with open(os.path.join(EDITS, name), newline="", encoding="utf-8") as f:
        return list(csv.reader(f))


def save(name, rows):
    with open(os.path.join(EDITS, name), "w", newline="", encoding="utf-8") as f:
        csv.writer(f, lineterminator="\n").writerows(rows)


def main(jobs):
    names, aliases = load("candidate_names.csv"), load("candidate_aliases.csv")
    in_race, parties, corrections = load("candidate_in_race.csv"), load("party_assignments.csv"), load("corrections.csv")
    today = datetime.date.today().isoformat()
    taken = {r[2] for r in names[1:]} | {a[0] for a in aliases[1:]}
    ccol, rcol = corrections[0].index("candidate"), corrections[0].index("race_id")
    done, refused = 0, []
    for cid, new, why in jobs:
        mine = [r for r in names[1:] if r[2] == cid]
        std = next((r for r in mine if r[3].startswith("standard name")), None)
        if not std:
            refused.append((cid, new, "not on the list")); continue
        old, state = std[0], std[1]
        if old == new:
            continue
        other = [r for r in names[1:] if r[0] == new and r[1] == state and r[2] != cid and "shared spelling" not in r[3]]
        if other:
            refused.append((cid, new, f"the name leads to {other[0][2]}")); continue
        base = N.slug(new)
        if N.slug(old) == base:
            new_id = cid
        else:
            taken.discard(cid)
            cands = [base, f"{base}-{state.lower()}"] + [f"{base}-{state.lower()}-{i}" for i in range(2, 9)]
            # A person whose old id carried the state keeps carrying it.
            if cid.endswith(f"-{state.lower()}") or f"-{state.lower()}-" in cid[-6:]:
                cands = cands[1:]
            # An earlier address of this same person is theirs to take back (a person joined to another returns to the first name).
            own = {a[0] for a in aliases[1:] if a[1] == cid}
            new_id = next(c for c in cands if c not in taken or c in own)
            taken.add(new_id); taken.add(cid)
        out = [names[0]]
        for r in names[1:]:
            if r[2] == cid:
                if r is std:
                    out.append([new, state, new_id, r[3], r[4]])
                    out.append([old, state, new_id, "source spelling" + (", shared spelling" if "shared spelling" in r[3] else ""), f"standard name until {today}: {why}"])
                    continue
                if r[0] == new and r[1] == state:
                    continue  # the new name was a source spelling of theirs
                r = [r[0], r[1], new_id, r[3], r[4]]
            out.append(r)
        names[:] = out
        if new_id != cid:
            for a in aliases[1:]:
                if a[1] == cid:
                    a[1] = new_id
            aliases[:] = [a for a in aliases if a[0] != new_id]
            aliases.append([cid, new_id, today])
            for rows, col in ((in_race, 2), (parties, 1)):
                for r in rows[1:]:
                    if r[col] == cid:
                        r[col] = new_id
        for r in corrections[1:]:
            if r[ccol] == old and r[rcol][5:7] == state:
                r[ccol] = new
        done += 1
    save("candidate_names.csv", names); save("candidate_aliases.csv", aliases)
    save("candidate_in_race.csv", in_race); save("party_assignments.csv", parties); save("corrections.csv", corrections)
    print(f"{done} renamed, {len(refused)} refused")
    for r in refused:
        print("  refused:", *r)


if __name__ == "__main__":
    if sys.argv[1] == "--file":
        with open(sys.argv[2], newline="", encoding="utf-8") as f:
            main([(r["id"], r["name"], r["why"]) for r in csv.DictReader(f)])
    else:
        main([tuple(sys.argv[1:4])])
