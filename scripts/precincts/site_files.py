"""Where the precinct builders read and write a state-year's precinct result file (since 2026-12-23, step 1.4).

The data lives in data/standard/. public/precincts/results/{ST}/{year}.json is written from it (in `prebuild`
and `predev`, and when a standard build is accepted) and is not tracked in git, so a builder that wrote there
would be overwritten by the next `npm run dev`. A builder writes its new file to the builders' folder instead:

  data-entry/precincts/built/{ST}/{year}.json      (not tracked; PRECINCT_BUILT_DIR to write elsewhere)

The standard build takes every file there in place of the one the accepted tables give, matches it to the
certified totals (scripts/standard/precinct_match.py), and accepting the build clears the files it took.
So after a builder: `npm run standard:build`, read the report, accept.

  current(st, year)   the file to read: the builders' folder first, then the site's file. May not exist.
  built(st, year)     the file to write (its folder is made).

A builder that adds offices to a state-year reads current() and writes built(): the whole file goes to the
builders' folder, the offices it did not touch included.
"""
from __future__ import annotations

import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SITE = ROOT / "public" / "precincts" / "results"


def built_dir() -> Path:
    return Path(os.environ.get("PRECINCT_BUILT_DIR") or ROOT / "data-entry" / "precincts" / "built")


def built(st: str, year) -> Path:
    path = built_dir() / st / f"{year}.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    return path


def current(st: str, year) -> Path:
    path = built_dir() / st / f"{year}.json"
    return path if path.exists() else SITE / st / f"{year}.json"
