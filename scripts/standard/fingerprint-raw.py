"""A fingerprint of every raw source file, so a changed or missing file is noticed.

  python3 scripts/standard/fingerprint-raw.py --check    compare the files on disk with the list

The list is data/standard/raw_files.csv: one row per file under data-entry/ (path, bytes, sha256). Since
2026-12-23 the standard build takes the fingerprint itself (its `raw_files` step), prints what is missing,
changed and new in its report, and an accepted build renews the list. This command only compares. Every
file is hashed each time: a check is only worth having if it reads the bytes.
"""
import csv, hashlib, os, sys
from concurrent.futures import ThreadPoolExecutor

ROOT = "data-entry"
OUT = "data/standard/raw_files.csv"
SKIP_DIRS = {"__pycache__", ".cache"}
SKIP_PATHS = {os.path.join("data-entry", "precincts", "built")}  # a builder's files waiting for a build: cleared when it is accepted
SKIP_FILES = {".DS_Store"}

def sha(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 22), b""):
            h.update(chunk)
    return h.hexdigest()

def walk():
    for d, dirs, files in os.walk(ROOT):
        dirs[:] = sorted(x for x in dirs if x not in SKIP_DIRS and os.path.join(d, x) not in SKIP_PATHS)
        for f in sorted(files):
            if f in SKIP_FILES or f.endswith(".pyc"):
                continue
            p = os.path.join(d, f)
            if os.path.isfile(p) and not os.path.islink(p):
                yield p

def scan():
    paths = list(walk())
    def one(p):
        return (p, os.path.getsize(p), sha(p))
    with ThreadPoolExecutor(6) as ex:
        return sorted(ex.map(one, paths))

def main():
    rows = scan()
    if "--check" in sys.argv:
        old = {r["path"]: r for r in csv.DictReader(open(OUT))}
        new = {p: (str(b), s) for p, b, s in rows}
        missing = sorted(set(old) - set(new)); added = sorted(set(new) - set(old))
        changed = sorted(p for p in set(old) & set(new) if old[p]["sha256"] != new[p][1])
        for label, items in (("missing", missing), ("changed", changed), ("new", added)):
            print(f"{label}: {len(items)}")
            for p in items[:40]: print("  ", p)
        sys.exit(1 if missing or changed else 0)
    sys.exit("The list is renewed by an accepted standard build (npm run standard:build); run this with --check to compare.")

if __name__ == "__main__":
    main()
