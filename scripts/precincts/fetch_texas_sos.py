#!/usr/bin/env python3
"""Texas Secretary of State historical results by county, for the races the Legislative Council's precinct file
leaves out (every race without both a Democrat and a Republican).

  https://elections.sos.state.tx.us/elchist{election}_raceselect.htm   race list (option value = race id)
  https://elections.sos.state.tx.us/elchist{election}_race{id}.htm      one race: a row of first names, a row of
                                                                         surnames, a party row, then ALL COUNTIES and
                                                                         one row per county

Elections: 164 = 2012 general, 175 = 2014 general. U.S. Representative, State Senator and State Representative
races are read. Pages are cached in data-entry/precincts/raw/official/tx/{year}/race{id}.htm. Output:
data-entry/precincts/raw/official/tx/{year}_county_races.csv (office, district, county, candidate, party, votes),
read by build_results_older.py's Texas builder.

  python3 scripts/precincts/fetch_texas_sos.py 2012
  python3 scripts/precincts/fetch_texas_sos.py 2014
"""
from __future__ import annotations

import html
import re
import subprocess
import sys
import time
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data-entry" / "precincts" / "raw" / "official" / "tx"
ELECTION = {2012: 164, 2014: 175}
BASE = "https://elections.sos.state.tx.us/"
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36"
OFFICE = [(r"U\. S\. Representative District (\d+)", "USH"), (r"State Senator, District (\d+)", "SLDU"), (r"State Representative District (\d+)", "SLDL")]


def get(year: int, name: str) -> str:
    cache = OUT / str(year) / name
    if not cache.exists() or cache.stat().st_size < 500:
        cache.parent.mkdir(parents=True, exist_ok=True)
        out = subprocess.run(["curl", "-s", "-L", "-A", UA, "--max-time", "60", BASE + name], capture_output=True, text=True, errors="replace").stdout
        time.sleep(0.2)
        cache.write_text(out)
    return cache.read_text(errors="replace")


def cells(row: str) -> list[str]:
    return [re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]*>", " ", c))).strip() for c in re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", row, re.S | re.I)]


def race(year: int, rid: str) -> list[tuple[str, str, str, int]]:
    """(county, candidate, party, votes) for one race."""
    page = get(year, f"elchist{ELECTION[year]}_race{rid}.htm")
    rows = [cells(r) for r in re.findall(r"<tr[^>]*>(.*?)</tr>", page, re.S | re.I)]
    party_i = next(i for i, r in enumerate(rows) if r and r[0].upper() == "COUNTY")
    parties = rows[party_i]
    ncand = sum(1 for p in parties[1:] if p and p.upper() not in ("VOTES", "VOTERS", "TURNOUT"))
    first, last = rows[party_i - 2], rows[party_i - 1]
    names = [f"{first[k]} {last[k]}".replace("...", "").strip().upper() for k in range(1, ncand + 1)]
    out = []
    for r in rows[party_i + 1:]:
        if not r or not r[0] or r[0].upper() == "ALL COUNTIES" or len(r) < ncand + 1:
            continue
        for k in range(ncand):
            v = r[k + 1].replace(",", "")
            if v.isdigit():
                out.append((r[0].upper(), names[k], parties[k + 1].upper(), int(v)))
    return out


def main() -> None:
    year = int(sys.argv[1])
    sel = get(year, f"elchist{ELECTION[year]}_raceselect.htm")
    rows = []
    for rid, title in re.findall(r'<OPTION value="(\d+)"[^>]*>([^<\n]*)', sel, re.I):
        title = title.strip()
        hit = next(((o, re.fullmatch(p, title)) for p, o in OFFICE if re.fullmatch(p, title)), None)
        if not hit:
            continue
        office, m = hit
        for county, cand, party, v in race(year, rid):
            rows.append((office, m.group(1), county, cand, party, v))
    df = pd.DataFrame(rows, columns=["office", "district", "county", "candidate", "party", "votes"])
    df.to_csv(OUT / f"{year}_county_races.csv", index=False)
    print(year, len(df), df.groupby("office")["district"].nunique().to_dict(), df.groupby(["office", "party"])["votes"].sum().to_dict())


if __name__ == "__main__":
    main()
