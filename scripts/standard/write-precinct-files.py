"""The precinct result files the map and the server read (public/precincts/results/{ST}/{year}.json),
from data/standard/ (precinct_converted, precinct_splits, places/precinct_years, places/precincts).

  python3 scripts/standard/write-precinct-files.py --check          compare every file with what the tables give
  python3 scripts/standard/write-precinct-files.py --write [ST ...]  write the files (compact JSON, one layout)

The files in the repository were written by several pipeline scripts and differ in key order and in
whether they end with a line break, so --write changes bytes in files whose values are the same.
--check compares values, not bytes.
"""
import csv
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import precinct as P  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
STD = os.path.join(ROOT, "data", "standard")


def main():
    args = sys.argv[1:]
    file_rows = list(csv.DictReader(open(os.path.join(STD, "precinct_converted", "files.csv"), encoding="utf-8")))
    if "--check" in args:
        n, figs, diffs = P.roundtrip(ROOT, STD, file_rows)
        print(f"{n} files, {figs:,} precinct figures compared, {len(diffs)} differ")
        for d in diffs[:40]:
            print("  " + d)
        sys.exit(1 if diffs else 0)
    if "--write" not in args:
        sys.exit(__doc__)
    only = {a for a in args if not a.startswith("--")}
    by = {}
    for r in file_rows:
        by.setdefault((r["state"], r["year"]), []).append(r)
    wrote = 0
    for (st, year), rows in sorted(by.items()):
        if only and st not in only:
            continue
        out = P.rebuild(STD, st, year, rows)
        path = os.path.join(ROOT, "public", "precincts", "results", st, f"{year}.json")
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", encoding="utf-8") as f:
            f.write(json.dumps(out, separators=(",", ":")) + "\n")
        wrote += 1
    print(f"{wrote} files written")


if __name__ == "__main__":
    main()
