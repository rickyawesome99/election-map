#!/usr/bin/env python3
"""Precinct rows of the tracked statewide races, from the MEDSL precinct files.

scripts/statewide/build_results.py found each race in MEDSL's county roll-up and recorded the office
name it sits under (statewide_races.csv, source_detail). This goes back to the precinct files and keeps
those offices' rows, precinct by precinct, with the same keys the precinct project uses
(scripts/precincts/split_medsl.py: county, jurisdiction, precinct), so they line up with the U.S. House,
governor, U.S. Senate and president rows of raw/medsl/{year}/by_state/{ST}.parquet.

2024 has no by_state files (that year's precinct layer comes from the Redistricting Data Hub), so for
2024 the U.S. House, U.S. Senate, president and governor rows are kept here too, coded USH USS PRES GOV.

Writes data-entry/statewide/raw/precinct/{year}/{ST}.parquet:
  county, jurisdiction, precinct, office, district, candidate, party, writein, mode, votes

  python3 scripts/statewide/extract_medsl_precinct.py 2016 2018 2020 2022 2024
"""
from __future__ import annotations

import csv
import re
import sys
from collections import defaultdict
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data-entry" / "precincts" / "raw" / "medsl"
OUT = ROOT / "data-entry" / "statewide" / "raw" / "precinct"
FEDERAL = {"US HOUSE": "USH", "US SENATE": "USS", "US PRESIDENT": "PRES", "PRESIDENT": "PRES", "GOVERNOR": "GOV"}
GOV_RE = re.compile(r"^GOVERNOR(\s*(AND|&|/)\s*(LIEUTENANT|LT\.?)\s*GOVERNOR)?$")


def wanted(year: int) -> dict[str, set[str]]:
    """{state: office names (upper case)} of this year's races that were found in MEDSL."""
    out = defaultdict(set)
    with open(ROOT / "data-entry" / "statewide" / "statewide_races.csv", newline="") as f:
        for r in csv.DictReader(f):
            m = re.search(r"office '(.*)'$", r["source_detail"]) or re.search(r'office "(.*)"$', r["source_detail"])
            if int(r["year"]) == year and r["source"] == "medsl" and m:
                out[r["state"]].add(m.group(1).upper())
    return out


def files(year: int) -> list[Path]:
    if year == 2016:
        return [RAW / "2016" / "2016-precinct-state.tab"]
    if year == 2024:
        return sorted((RAW / "2024").glob("2024-*-precinct-general.*"))
    return [RAW / str(year) / "STATE_precinct_general.csv"]


def read(path: Path, want: dict[str, set[str]], federal: bool) -> pd.DataFrame:
    with open(path, encoding="latin-1") as f:
        first = f.readline()
    sep = "\t" if first.count("\t") > first.count(",") else ","
    head = pd.read_csv(path, nrows=0, encoding="latin-1", sep=sep).columns
    old = "state_postal" in head
    cols = {"state_postal" if old else "state_po": "st", "county_fips": "county", "jurisdiction" if old else "jurisdiction_name": "jurisdiction",
            "precinct": "precinct", "office": "office", "district": "district", "candidate": "candidate",
            "party" if old else "party_detailed": "party", "writein": "writein", "mode": "mode", "votes": "votes", "stage": "stage", "special": "special"}
    extra = [c for c in ("party_simplified",) if c in head]
    parts = []
    for ch in pd.read_csv(path, dtype=str, usecols=[c for c in cols if c in head] + extra, na_filter=False, encoding="latin-1", chunksize=1_000_000, sep=sep, on_bad_lines="skip"):
        ch = ch.rename(columns=cols)
        for c in cols.values():
            if c not in ch:
                ch[c] = ""
        ch["st"] = ch["st"].str.upper().str.strip()
        ch = ch[ch["st"].isin(want)]
        if ch.empty:
            continue
        if extra:
            ch["party"] = ch["party"].where(ch["party"].str.strip() != "", ch.pop("party_simplified"))
        ch["office"] = ch["office"].str.upper().str.strip()
        ch = ch[ch["stage"].str.upper().isin(["GEN", "GENERAL", ""])]
        keep = pd.Series([o in want[s] for s, o in zip(ch["st"], ch["office"])], index=ch.index)
        if federal:
            fed = ch["office"].isin(FEDERAL) | ch["office"].map(lambda o: bool(GOV_RE.match(o)))
            fed &= ch["special"].str.upper() != "TRUE"
            ch.loc[fed & ~keep, "office"] = ch.loc[fed & ~keep, "office"].map(lambda o: FEDERAL.get(o, "GOV"))
            keep |= fed
        ch = ch[keep]
        if not ch.empty:
            parts.append(ch.drop(columns=["stage", "special"]))
    if not parts:
        return pd.DataFrame()
    df = pd.concat(parts, ignore_index=True)
    df["county"] = df["county"].str.replace(r"\.0$", "", regex=True).str.zfill(5)
    df["district"] = df["district"].str.replace(r"\.0$", "", regex=True).str.strip()
    df["votes"] = pd.to_numeric(df["votes"], errors="coerce").fillna(0).round().astype("int64")
    df["writein"] = df["writein"].str.upper() == "TRUE"
    for c in ("party", "mode", "candidate"):
        df[c] = df[c].str.upper().str.strip()
    return df


def main():
    for year in [int(a) for a in sys.argv[1:]]:
        want = wanted(year)
        frames = [read(p, want, federal=year == 2024) for p in files(year) if p.exists()]
        frames = [f for f in frames if len(f)]
        if not frames:
            print(year, "nothing found")
            continue
        df = pd.concat(frames, ignore_index=True)
        out = OUT / str(year)
        out.mkdir(parents=True, exist_ok=True)
        for st, g in df.groupby("st"):
            g.drop(columns=["st"]).to_parquet(out / f"{st}.parquet", index=False)
            missing = want[st] - set(g["office"])
            print(year, st, len(g), "rows;", len(set(g["office"]) & want[st]), "of", len(want[st]), "offices", ("; MISSING " + ", ".join(sorted(missing))) if missing else "", flush=True)


if __name__ == "__main__":
    main()
