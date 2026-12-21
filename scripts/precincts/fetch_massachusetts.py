#!/usr/bin/env python3
"""Massachusetts legislative results by precinct from the Secretary of the Commonwealth's election statistics.

electionstats.state.ma.us lists each office-year's general elections on a search page
(/elections/search/year_from:{y}/year_to:{y}/office_id:{8 State Representative | 9 State Senate}/stage:General)
and serves each election as a CSV by precinct (/elections/download/{id}/precincts_include:1/): City/Town, Ward,
Pct, one column per candidate (party on the second line), All Others, Blanks, Total Votes Cast. Absentee ballots
are inside the precinct rows. The district name is read from the search page. Pages and CSVs are cached in
data-entry/precincts/raw/official/ma/{year}/. Output: raw/medsl/{year}/by_state/MA.official.parquet.

For the 2012–2015 legislature gaps (docs/LEG_2012_2015_SOURCES.md):
  python3 scripts/precincts/fetch_massachusetts.py 2012          (House and Senate)
  python3 scripts/precincts/fetch_massachusetts.py 2014 senate
  python3 scripts/precincts/fetch_massachusetts.py 2012 ushouse   (U.S. House; "ussenate" for the U.S. Senate)
  python3 scripts/precincts/build_results_medsl.py 2012 MA --variant official --only SLDU,SLDL
"""
from __future__ import annotations

import csv
import io
import json
import re
import sys
import time
import urllib.request
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data-entry" / "precincts" / "raw"
BASE = "https://electionstats.state.ma.us"
UA = {"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/120 Safari/537.36"}
OFFICES = {"house": (8, "SLDL"), "senate": (9, "SLDU"), "ushouse": (5, "USH"), "ussenate": (6, "USS"), "president": (1, "PRES"), "governor": (3, "GOV")}  # federal added 2026-12-20
PARTY = {"Democratic": "DEMOCRAT", "Republican": "REPUBLICAN", "Libertarian": "LIBERTARIAN", "Green-Rainbow": "GREEN", "Unenrolled": "INDEPENDENT"}


def get(url: str, cache: Path) -> str:
    if not cache.exists():
        cache.parent.mkdir(parents=True, exist_ok=True)
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
            cache.write_bytes(r.read())
        time.sleep(1.0)
    return cache.read_text(encoding="utf-8", errors="replace")


def elections(year: int, oid: int, folder: Path) -> list[tuple[str, str]]:
    """(election id, district name) of the office's general elections that year, from the search page."""
    html = get(f"{BASE}/elections/search/year_from:{year}/year_to:{year}/office_id:{oid}/stage:General", folder / f"search_{oid}.html")
    out = []
    for m in re.finditer(r'<tr id="election-id-(\d+)"[^>]*>(.*?)</tr>', html, re.S):
        tds = re.findall(r"<td[^>]*>(.*?)</td>", m.group(2), re.S)
        # The office's general-stage search also lists special elections held that year; leave them out.
        if len(tds) >= 3 and "Special" not in re.sub(r"<[^>]+>", " ", m.group(2)):
            name = re.sub(r"<[^>]+>|\s+", " ", tds[2]).strip()
            # The archive keeps the pre-2012 name for Downing's seat on the 2012-2021 lines.
            if 2014 <= year <= 2020 and name == "Berkshire, Hampshire and Franklin":
                name = "Berkshire, Hampshire, Franklin and Hampden"
            out.append((m.group(1), name))
    return out


def main() -> None:
    year = int(sys.argv[1])
    which = sys.argv[2:] or ["house", "senate"]
    folder = RAW / "official" / "ma" / str(year)
    idx = json.loads((ROOT / "public" / "precincts" / "index" / "MA.json").read_text())
    town_county = {}
    for n, c in zip(idx["names"], idx["county"]):
        town_county[re.split(r" (?:Ward|Pct)\b", n)[0].upper()] = idx["counties"][c][0]
    rows = []
    for chamber in which:
        oid, office = OFFICES[chamber]
        for eid, district in elections(year, oid, folder):
            if office == "USH":
                district = str(int(re.search(r"\d+", district).group(0)))
            elif office in ("USS", "PRES", "GOV"):
                district = ""
            text = get(f"{BASE}/elections/download/{eid}/precincts_include:1/", folder / f"{eid}.csv")
            grid = list(csv.reader(io.StringIO(text)))
            head, parties = grid[0], grid[1]
            cands = [(j, head[j].strip(), parties[j].strip() if j < len(parties) else "") for j in range(3, len(head))
                     if head[j].strip() and head[j].strip() not in ("Blanks", "Total Votes Cast")]
            for r in grid[2:]:
                if len(r) < len(head) or not r[0].strip() or r[0].strip().upper() == "TOTALS":
                    continue
                town, ward, pct = r[0].strip(), r[1].strip(), r[2].strip()
                precinct = f"Ward {ward} Pct {pct}" if ward and ward != "-" else f"Pct {pct}"
                for j, name, party in cands:
                    v = int(r[j].replace(",", "") or 0)
                    nm = re.split(r"\s+(?:and|&)\s+", name)[0] if office in ("PRES", "GOV") else name  # a ticket is its first name
                    rows.append((town_county.get(town.upper(), ""), town.upper(), precinct.upper(), office, district, nm.upper(),
                                 PARTY.get(party, party.upper()), name == "All Others", "TOTAL", v))
    df = pd.DataFrame(rows, columns=["county", "jurisdiction", "precinct", "office", "district", "candidate", "party", "writein", "mode", "votes"])
    dest = RAW / "medsl" / str(year) / "by_state"
    dest.mkdir(parents=True, exist_ok=True)
    out = dest / "MA.official.parquet"
    if out.exists() and len(which) < len(OFFICES):  # keep the other offices' rows from an earlier run
        old = pd.read_parquet(out)
        df = pd.concat([old[~old["office"].isin(set(df["office"]))], df], ignore_index=True)
    df.to_parquet(out, index=False)
    print("MA", year, len(df), df.groupby("office")["votes"].sum().to_dict(), "districts", df.groupby("office")["district"].nunique().to_dict(),
          "no county:", sorted(set(df.loc[df["county"] == "", "jurisdiction"]))[:8])


if __name__ == "__main__":
    main()
