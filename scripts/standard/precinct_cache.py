"""A build cache for the two slow precinct steps (added 2026-12-27).

A full build spent 85 s on the converted precinct files and 336 s on the as-reported tables, and rebuilt every
state and year each time though a build of new 2026 results changes a handful. Each piece of those steps (one
state of the converted layer, one state and year of the as-reported layer) depends on a closed set of inputs,
so its result is kept under a key made of all of them and taken back when none has changed:

  - the code: every file of scripts/standard/, and the versions of Python, pyarrow, pandas and numpy
  - the state's races and their lines, as staged by this build (every year: a file is matched with the help of
    the state's other years)
  - the bytes of the files the piece reads (the source tables; the precinct list; a builder's new file; the
    accepted tables the state's files are rebuilt from; the staged county rows of the state)

What is kept: the Parquet files the piece wrote and everything it adds to the step's lists and counts, so a
build with every piece taken from the cache writes the same bytes and the same checks as one that computed
them all (proved by comparing the two staging folders, docs/data-standard.md "Build cache").

The cache is in .standard-work/precinct_cache/ (not in git, safe to delete). Pieces no build asked for in the
last run are removed. STANDARD_NO_CACHE=1 computes everything and leaves the cache alone.
"""
import hashlib
import os
import pickle
import shutil
import sys

ON = not os.environ.get("STANDARD_NO_CACHE")
_code = None
STATS = {}


def blake(*parts):
    h = hashlib.blake2b(digest_size=20)
    for p in parts:
        h.update(p if isinstance(p, bytes) else str(p).encode("utf-8"))
        h.update(b"\x00")
    return h.hexdigest()


def file_sig(path):
    """The digest of a file's bytes ('' when it is not there)."""
    if not os.path.exists(path):
        return ""
    h = hashlib.blake2b(digest_size=20)
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def code_sig():
    global _code
    if _code is None:
        import numpy
        import pandas
        import pyarrow
        here = os.path.dirname(os.path.abspath(__file__))
        parts = [sys.version, pyarrow.__version__, pandas.__version__, numpy.__version__]
        for f in sorted(os.listdir(here)):
            if f.endswith(".py"):
                parts += [f, file_sig(os.path.join(here, f))]
        _code = blake(*parts)
    return _code


def state_sigs(race_rows, total_rows):
    """{state: digest of its races and their lines, every year}."""
    by = {}
    for r in race_rows:
        by.setdefault(r["state"], []).append("R" + repr(sorted(r.items())))
    for t in total_rows:
        by.setdefault(t["race_id"][5:7], []).append("T" + repr(sorted(t.items())))
    return {st: blake(*sorted(v)) for st, v in by.items()}


class Cache:
    def __init__(self, work, step):
        self.dir = os.path.join(work, "precinct_cache", step)
        self.used = set()
        self.stats = STATS.setdefault(step, {"taken": 0, "computed": 0})

    def get(self, key, stage):
        """The piece's kept result, its files copied into the staging folder; None when it has to be computed."""
        self.used.add(key)
        d = os.path.join(self.dir, key)
        if not ON or not os.path.exists(os.path.join(d, "done.pkl")):
            self.stats["computed"] += 1
            return None
        with open(os.path.join(d, "done.pkl"), "rb") as f:
            rels, value = pickle.load(f)
        for rel in rels:
            dst = os.path.join(stage, rel)
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            shutil.copyfile(os.path.join(d, "files", rel), dst)
        self.stats["taken"] += 1
        return value

    def put(self, key, stage, rels, value):
        if not ON:
            return
        d = os.path.join(self.dir, key)
        shutil.rmtree(d, ignore_errors=True)
        for rel in rels:
            dst = os.path.join(d, "files", rel)
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            shutil.copyfile(os.path.join(stage, rel), dst)
        os.makedirs(d, exist_ok=True)
        with open(os.path.join(d, "done.pkl.tmp"), "wb") as f:   # written last: a piece cut short is not a kept piece
            pickle.dump((list(rels), value), f, protocol=4)
        os.replace(os.path.join(d, "done.pkl.tmp"), os.path.join(d, "done.pkl"))

    def prune(self):
        """Removes the pieces this run did not ask for."""
        if not ON or not os.path.isdir(self.dir):
            return
        for k in os.listdir(self.dir):
            if k not in self.used:
                shutil.rmtree(os.path.join(self.dir, k), ignore_errors=True)
