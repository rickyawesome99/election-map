"""Rule that one entry on the candidate list is two people, and give the second their own id.

    python3 scripts/standard/split-candidate.py <id> <new id> "<new person's standard name>" \
        (--spellings "Spelling A;Spelling B" | --races race_id,race_id,...) --why "evidence"

Two ways to say which rows belong to the new person:

  --spellings   the new person is filed under spellings the first never uses ("Bill G. Schuette"):
                those spellings are pointed at the new id.
  --races       both are filed under the same spelling ("Robert Garcia"): the new person gets the
                spelling as a shared spelling, and each named race gets a row in
                data/edits/candidate_in_race.csv (the spelling is read from data/standard/totals/).

Where the two standard names differ the ruling is also recorded in data/edits/candidate_rulings.csv.
Run the standard build afterwards, then apply-names.py. Only data/edits/ is touched.
"""
import csv
import datetime
import glob
import os
import sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
EDITS = os.path.join(ROOT, "data", "edits")


def load(name):
    with open(os.path.join(EDITS, name), newline="") as f:
        return list(csv.reader(f))


def save(name, rows):
    with open(os.path.join(EDITS, name), "w", newline="") as f:
        csv.writer(f, lineterminator="\n").writerows(rows)


def arg(flag):
    return sys.argv[sys.argv.index(flag) + 1] if flag in sys.argv else None


def main():
    if len(sys.argv) < 6 or not arg("--why") or not (arg("--spellings") or arg("--races")):
        sys.exit(__doc__)
    old, new, new_name, why = sys.argv[1], sys.argv[2], sys.argv[3], arg("--why")
    today = datetime.date.today().isoformat()
    note = f"split {today} from {old}: {why}"
    names = load("candidate_names.csv")
    mine = [r for r in names[1:] if r[2] == old]
    if not mine:
        sys.exit(f"not on the list: {old}")
    if any(r[2] == new for r in names[1:]):
        sys.exit(f"already on the list: {new}")
    aliases = load("candidate_aliases.csv")
    if any(a[0] == new for a in aliases[1:]):
        sys.exit(f"{new} is an old address of {next(a[1] for a in aliases[1:] if a[0] == new)}; choose another id")
    old_std = next(r for r in mine if r[3].startswith("standard name"))
    states = sorted({r[1] for r in mine})
    same_name = new_name == old_std[0]
    mark = lambda basis: basis if "shared name" in basis else basis.replace("standard name", "standard name, shared name", 1)
    if arg("--spellings"):
        moved = [s.strip() for s in arg("--spellings").split(";") if s.strip()]
        missing = [s for s in moved if not any(r[0] == s for r in mine)]
        if missing:
            sys.exit(f"{old} has no spelling {missing}")
        if old_std[0] in moved:
            sys.exit("the first person's standard name cannot move: use --races")
        out, have_std = [names[0]], False
        for r in names[1:]:
            if r[2] == old and r[0] in moved:
                is_std = r[0] == new_name
                have_std = have_std or is_std
                r = [r[0], r[1], new, "standard name" if is_std else "source spelling", note]
            out.append(r)
        if not have_std:
            out += [[new_name, st, new, "standard name", note] for st in states]
        names = out
    else:
        race_ids = [x.strip() for x in arg("--races").split(",") if x.strip()]
        filed = {}
        for path in glob.glob(os.path.join(ROOT, "data", "standard", "totals", "*.csv")):
            for t in csv.DictReader(open(path, newline="")):
                if t["candidate_id"] == old and t["race_id"] in race_ids:
                    filed[t["race_id"]] = t["name_as_filed"]
        if set(filed) != set(race_ids):
            sys.exit(f"{old} has no row in: {sorted(set(race_ids) - set(filed))}")
        spellings = sorted(set(filed.values()))
        # a spelling only the new person's races use moves whole; one both use becomes a shared spelling
        other_races = set()
        for path in glob.glob(os.path.join(ROOT, "data", "standard", "totals", "*.csv")):
            for t in csv.DictReader(open(path, newline="")):
                if t["candidate_id"] == old and t["race_id"] not in race_ids:
                    other_races.add(t["name_as_filed"])
        out = [names[0]]
        for r in names[1:]:
            if r[2] == old and r[0] in spellings and r[0] not in other_races and r[0] != old_std[0]:
                r = [r[0], r[1], new, "standard name" if r[0] == new_name else "source spelling", note]
            elif r[2] == old and r[3].startswith("standard name") and same_name:
                r = [r[0], r[1], r[2], mark(r[3]), r[4]]
            out.append(r)
        names = out
        if not any(r[2] == new and r[3].startswith("standard name") for r in names[1:]):
            # the name is a shared spelling when the first person is filed under it too
            shared = same_name or new_name in other_races
            basis = "standard name" + (", shared name" if same_name else "") + (", shared spelling" if shared else "")
            names += [[new_name, st, new, basis, note] for st in states]
        in_race = load("candidate_in_race.csv")
        have = {(r[0], r[1]) for r in in_race[1:]}
        for rid in sorted(race_ids):
            if filed[rid] in other_races or filed[rid] == old_std[0]:
                if (rid, filed[rid]) in have:
                    sys.exit(f"{rid} {filed[rid]} already has a row in candidate_in_race.csv")
                in_race.append([rid, filed[rid], new, f"split {today} from {old}: {why}"])
        save("candidate_in_race.csv", in_race)
    save("candidate_names.csv", names)
    if not same_name:
        rulings = load("candidate_rulings.csv")
        rulings += [[st, old_std[0], new_name, "different", f"{why} [ruled {today}]"] for st in states]
        save("candidate_rulings.csv", rulings)
    print(f"{old} -> {old} and {new} ({new_name}). Run the standard build, then apply-names.py.")


if __name__ == "__main__":
    main()
