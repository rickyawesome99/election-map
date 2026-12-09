#!/usr/bin/env python3
"""Project 2012: county returns for down-ballot statewide races, from precinct files the shared reader misreads.

Writes data-entry/statewide/raw/state_files/{ST}_{date}.csv (office, county, candidate, party, votes), the layout
build-statewide-2012-2015.py reads as its "state" source, from OpenElections precinct files downloaded by
scripts/precincts/split_openelections.py (data-entry/precincts/raw/openelections/{ST}/{year}/):

  Missouri 2012, 2014   Kansas City reports apart from its counties and is added to Jackson (as in Phase 2);
                        St. Louis County and City are written as FIPS codes (the name alone is ambiguous).
                        Every statewide total in the file equals the canvass.
  Kansas 2014           the file holds two transcriptions of several counties, one with names as "Last, First"
                        and one as "First Last". The "Last, First" set is complete and equals the canvass; the
                        other is dropped.

  python3 scripts/project2012/convert-statewide-state-files.py
"""
import re
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data-entry" / "precincts" / "raw" / "openelections"
OUT = ROOT / "data-entry" / "statewide" / "raw" / "state_files"
JOBS = [("MO", 2012, "2012-11-06"), ("MO", 2014, "2014-11-04"), ("KS", 2014, "2014-11-04")]
DISTRICT_OFFICE = re.compile(r"(?i)^(u\.?s\.? (house|rep)|state (senat|rep|house)|house|senate$|representative)")


def main() -> None:
    for st, year, date in JOBS:
        frames = [pd.read_csv(p, dtype=str, na_filter=False) for p in sorted((RAW / st / str(year)).glob("*.csv"))]
        d = pd.concat(frames, ignore_index=True)
        d.columns = [c.strip().lower() for c in d.columns]
        d["votes"] = pd.to_numeric(d["votes"].str.replace(",", ""), errors="coerce").fillna(0).astype(int)
        d = d[~d["office"].map(lambda o: bool(DISTRICT_OFFICE.match(o.strip()))) & (d["candidate"].str.strip() != "")]
        d["county"] = d["county"].str.strip().str.title()
        if st == "MO":
            d["county"] = d["county"].replace({"Kansas City": "Jackson", "St. Louis": "29189", "St. Louis City": "29510", "St Louis": "29189", "St Louis City": "29510"})
        if st == "KS":
            d = d[d["candidate"].str.contains(",")].copy()
            d["candidate"] = d["candidate"].map(lambda c: " ".join(x.strip() for x in reversed(c.split(",", 1))))
        if "party" not in d.columns:
            d["party"] = ""
        out = d.groupby(["office", "county", "candidate", "party"], as_index=False)["votes"].sum()
        out = out[out["votes"] > 0]
        out.to_csv(OUT / f"{st}_{date}.csv", index=False)
        print(st, date, len(out), "rows,", out["county"].nunique(), "counties,", out["office"].nunique(), "offices")


if __name__ == "__main__":
    main()
