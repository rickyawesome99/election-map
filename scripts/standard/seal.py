"""The seal on data/standard/: a list of every file in it with its size and SHA-256 (data/standard/sealed.csv).

The folder is build output. The seal is written only when a build is accepted (build.py --accept) and by the
raw-file fingerprint (fingerprint-raw.py), so any other change to the folder (a hand edit, a script writing
into it, a file dropped in or deleted) no longer matches it.

  python3 scripts/standard/seal.py --check    exit 1 and list the files that do not match (npm run standard:check;
                                              runs before every build and in CI)

There is deliberately no command that only rewrites the seal: to change the folder, change a source, an adapter
or a file in data/edits/, run the build and accept it.
"""
import csv
import hashlib
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
STD = os.path.join(ROOT, "data", "standard")
SEAL = os.path.join(STD, "sealed.csv")
SKIP = {"sealed.csv", ".DS_Store"}


def listing():
    out = []
    for base, _, files in os.walk(STD):
        for f in files:
            if f in SKIP:
                continue
            path = os.path.join(base, f)
            h = hashlib.sha256()
            with open(path, "rb") as fh:
                for chunk in iter(lambda: fh.read(1 << 20), b""):
                    h.update(chunk)
            out.append((os.path.relpath(path, STD).replace(os.sep, "/"), os.path.getsize(path), h.hexdigest()))
    return sorted(out)


def write():
    rows = listing()
    with open(SEAL, "w", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["file", "bytes", "sha256"])
        w.writerows(rows)
    return len(rows)


def check():
    if not os.path.exists(SEAL):
        return ["sealed.csv is missing"]
    want = {r["file"]: r["sha256"] for r in csv.DictReader(open(SEAL))}
    have = {f: h for f, _, h in listing()}
    return ([f"{f}: changed" for f in sorted(want) if f in have and have[f] != want[f]]
            + [f"{f}: missing" for f in sorted(want) if f not in have]
            + [f"{f}: not written by the build" for f in sorted(have) if f not in want])


if __name__ == "__main__":
    if sys.argv[1:] != ["--check"]:
        sys.exit(__doc__)
    problems = check()
    if problems:
        print(f"data/standard/ does not match its seal ({len(problems)}):\n  " + "\n  ".join(problems[:40]))
        print("The folder is build output: undo the change (git restore), or make it through data/edits/ and `npm run standard:build`, then accept.")
        sys.exit(1)
    print(f"data/standard/ matches its seal: {sum(1 for _ in open(SEAL)) - 1} files")
