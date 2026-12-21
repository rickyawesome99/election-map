#!/usr/bin/env python3
"""Idaho legislative results by precinct from the Secretary of State's election archive (canvass.sos.idaho.gov).

The archive lists each office-year's contests on a search page
(/eng/contests/search/year_from:{y}/year_to:{y}/office_id:{5 State Senate | 569 State Representative A |
570 State Representative B}/stage:General; primaries are listed too and left out) and serves each contest as a
CSV by precinct (/eng/contests/download/{id}/show_granularity_dt_id:7/.csv): a header row of "Name\\nParty" per
candidate and Total Votes Cast, a statewide Totals row, then per county a county row followed by its precinct
rows. Absentee ballots are inside the precinct rows in most counties; a county whose precinct rows fall short of
its county row gets the difference as a COUNTY FLOATING line. House seats A and B of a district are separate
contests under one district. Pages and CSVs are cached in data-entry/precincts/raw/official/id/{year}/.
Output: raw/medsl/{year}/by_state/ID.official.parquet.

For the 2012–2015 legislature gaps (docs/LEG_2012_2015_SOURCES.md):
  python3 scripts/precincts/fetch_idaho.py 2014
  python3 scripts/precincts/build_results_medsl.py 2014 ID --variant official --only SLDU,SLDL
"""
from __future__ import annotations

import csv
import io
import re
import sys
import time
import urllib.request
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data-entry" / "precincts" / "raw"
BASE = "https://canvass.sos.idaho.gov"
UA = {"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/120 Safari/537.36"}
OFFICES = [(5, "SLDU"), (569, "SLDL"), (570, "SLDL"), (1, "PRES"), (2, "USS"), (3, "USH"), (4, "GOV")]  # 2–4 added 2026-12-20
PARTY = {"Democratic": "DEMOCRAT", "Republican": "REPUBLICAN", "Libertarian": "LIBERTARIAN", "Constitution": "CONSTITUTION", "Independent": "INDEPENDENT"}


def get(url: str, cache: Path) -> str:
    if not cache.exists():
        cache.parent.mkdir(parents=True, exist_ok=True)
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
            cache.write_bytes(r.read())
        time.sleep(1.0)
    return cache.read_text(encoding="utf-8", errors="replace")


def contests(year: int, oid: int, folder: Path) -> list[tuple[str, str]]:
    """(contest id, district number) of the office's general-election contests that year."""
    html = get(f"{BASE}/eng/contests/search/year_from:{year}/year_to:{year}/office_id:{oid}/stage:General", folder / f"search_{oid}.html")
    out = []
    for m in re.finditer(r'<tr[^>]*id="contest-id-(\d+)"[^>]*>(.*?)</tr>', html, re.S):
        tds = [re.sub(r"<[^>]+>|\s+", " ", x).strip() for x in re.findall(r"<td[^>]*>(.*?)</td>", m.group(2), re.S)]
        if len(tds) >= 3 and tds[0] == "General Election":
            d = re.search(r"(\d+)", tds[2])
            if oid in (1, 2, 4):  # statewide
                out.append((m.group(1), ""))
            elif d:
                out.append((m.group(1), str(int(d.group(1)))))
    return out


def main() -> None:
    year = int(sys.argv[1])
    folder = RAW / "official" / "id" / str(year)
    fips = {}
    with open(ROOT / "data" / "county_template.csv", newline="") as fh:
        for r in csv.DictReader(fh):
            if r["state"] == "ID":
                fips[r["county_name"].replace(" County", "").upper()] = r["county_id"].zfill(5)
    rows = []
    for oid, office in OFFICES:
        for cid, district in contests(year, oid, folder):
            grid = list(csv.reader(io.StringIO(get(f"{BASE}/eng/contests/download/{cid}/show_granularity_dt_id:7/.csv", folder / f"{cid}.csv"))))
            head = grid[0]
            cands = []
            for j in range(1, len(head)):
                parts = [p.strip() for p in head[j].split("\n")]
                if parts[0] != "Total Votes Cast":
                    cands.append((j, parts[0], parts[1] if len(parts) > 1 else ""))
            county, county_row, got = None, None, None

            def close() -> None:
                if county and county_row:
                    for j, name, party in cands:
                        short = county_row[j] - got[j]
                        if short > 0:
                            rows.append((fips[county], county, "COUNTY FLOATING", office, district, name.upper(), PARTY.get(party, party.upper()), "write" in name.lower(), "TOTAL", short))

            for r in grid[1:]:
                if not r or not r[0].strip() or r[0].strip() == "Totals":
                    continue
                vals = {j: int(r[j].replace(",", "") or 0) for j, _n, _p in cands if j < len(r)}
                name = r[0].strip()
                if name.upper() in fips:
                    close()
                    county, county_row, got = name.upper(), vals, {j: 0 for j in vals}
                    continue
                for j, cand, party in cands:
                    got[j] += vals.get(j, 0)
                    rows.append((fips[county], county, name.upper(), office, district, cand.upper(), PARTY.get(party, party.upper()), "write" in cand.lower(), "TOTAL", vals.get(j, 0)))
            close()
    df = pd.DataFrame(rows, columns=["county", "jurisdiction", "precinct", "office", "district", "candidate", "party", "writein", "mode", "votes"])
    dest = RAW / "medsl" / str(year) / "by_state"
    dest.mkdir(parents=True, exist_ok=True)
    df.to_parquet(dest / "ID.official.parquet", index=False)
    print("ID", year, len(df), df.groupby("office")["votes"].sum().to_dict(), "districts", df.groupby("office")["district"].nunique().to_dict(),
          "floating", int(df.loc[df["precinct"] == "COUNTY FLOATING", "votes"].sum()))


if __name__ == "__main__":
    main()
