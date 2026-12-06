#!/usr/bin/env python3
"""Roll the MEDSL precinct files up to county totals for every state-level office.

MEDSL's state-office precinct files (2016-2022 national, 2024 one per state) carry every state
office, not only the six the precinct project keeps. This reads them once and writes

  data-entry/statewide/raw/medsl_county_{year}.csv
    state, office, district, stage, special, county_fips, county_name, candidate, party, writein, mode, votes

summed over precincts. Legislative and federal rows are dropped; everything else is kept, so
scripts/statewide/build_results.py can pick the tracked offices by name. Rows keep MEDSL's `mode`
because a state reports either TOTAL rows or per-mode rows and the reader has to know which.

  python3 scripts/statewide/extract_medsl_county.py 2016 2018 2020 2022 2024
"""
import re
import sys
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data-entry" / "precincts" / "raw" / "medsl"
OUT = ROOT / "data-entry" / "statewide" / "raw"
DROP = re.compile(r"STATE (?:HOUSE|SENAT|REP|ASSEMBLY|DELEGATE)|^US |U\.S\.|PRESIDENT|STRAIGHT|REGISTERED|BALLOTS|TURNOUT|GENERAL ASSEMBLY|HOUSE OF (?:REP|DEL)|CONGRESS", re.I)
KEYS = ["state", "office", "district", "stage", "special", "county_fips", "county_name", "candidate", "party", "writein", "mode"]


def chunks(year):
    if year == 2016:
        cols = {"state_postal": "state", "office": "office", "district": "district", "stage": "stage", "special": "special", "county_fips": "county_fips",
                "county_name": "county_name", "candidate": "candidate", "party": "party", "writein": "writein", "mode": "mode", "votes": "votes"}
        files = [(RAW / "2016" / "2016-precinct-state.tab", ",")]
    else:
        cols = {"state_po": "state", "office": "office", "district": "district", "stage": "stage", "special": "special", "county_fips": "county_fips",
                "county_name": "county_name", "candidate": "candidate", "party_simplified": "party_s", "party_detailed": "party", "writein": "writein", "mode": "mode", "votes": "votes", "dataverse": "dataverse"}
        if year == 2024:
            files = [(p, "\t" if p.suffix == ".tab" else ",") for p in sorted((RAW / "2024").glob("2024-*-precinct-general.*"))]
        else:
            files = [(RAW / str(year) / "STATE_precinct_general.csv", ",")]
    for path, sep in files:
        head = pd.read_csv(path, sep=sep, nrows=0, encoding="latin-1")
        if len(head.columns) < 5:  # a .tab that is really comma-separated, or the reverse
            sep = "," if sep == "\t" else "\t"
            head = pd.read_csv(path, sep=sep, nrows=0, encoding="latin-1")
        use = [c for c in cols if c in head.columns]
        for ch in pd.read_csv(path, sep=sep, usecols=use, dtype=str, chunksize=1_000_000, encoding="latin-1", keep_default_na=False, na_values=[], on_bad_lines="skip"):
            ch = ch.rename(columns=cols)
            if "dataverse" in ch:
                ch = ch[~ch["dataverse"].str.upper().isin(["LOCAL", "PRESIDENT", "SENATE", "HOUSE"])]
            ch = ch[~ch["office"].str.contains(DROP, na=False)]
            if ch.empty:
                continue
            ch["votes"] = pd.to_numeric(ch["votes"], errors="coerce").fillna(0)
            for k in KEYS:
                if k not in ch:
                    ch[k] = ""
                ch[k] = ch[k].astype(str).str.strip().str.upper()
            ch["county_fips"] = ch["county_fips"].str.replace(r"\.0$", "", regex=True).str.zfill(5)
            yield ch.groupby(KEYS, as_index=False, dropna=False)["votes"].sum()


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for y in [int(a) for a in sys.argv[1:]]:
        parts = list(chunks(y))
        df = pd.concat(parts).groupby(KEYS, as_index=False, dropna=False)["votes"].sum()
        df["votes"] = df["votes"].round().astype(int)
        df.to_csv(OUT / f"medsl_county_{y}.csv", index=False)
        print(y, len(df), "rows;", df.groupby(["state", "office"]).ngroups, "state-offices", flush=True)


if __name__ == "__main__":
    main()
