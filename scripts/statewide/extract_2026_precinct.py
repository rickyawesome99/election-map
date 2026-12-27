#!/usr/bin/env python3
"""2026 precinct rows of the statewide offices, from the official state files the site's 2026 results
build already downloads (data-entry/results-2026/raw/direct, read by scripts/results_2026/adapters_direct.py).

That build keeps governor, U.S. Senate, U.S. House and the legislature and drops every other contest.
This runs the same adapters with the filter widened to the statewide executive offices, and writes the
precinct rows in the layout scripts/statewide/build_district_results.py reads for the MEDSL years:

  data-entry/statewide/raw/precinct/2026/{ST}.parquet
    county, jurisdiction, precinct, office, district, candidate, party, writein, mode, votes
  office is USH / USS / GOV, or "SW " + the state's own contest name for everything else.

Only states whose file holds every contest by precinct can be read this way. A state whose download
is one file per chosen contest (MA, NM, ME, RI, CT, VT) has no statewide-office rows on disk.

  python3 scripts/statewide/extract_2026_precinct.py            # every state it can read
  python3 scripts/statewide/extract_2026_precinct.py GA AZ
"""
from __future__ import annotations

import csv
import re
import sys
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts" / "results_2026"))
import adapters_direct as A  # noqa: E402
import common as C  # noqa: E402

OUT = ROOT / "data-entry" / "statewide" / "raw" / "precinct" / "2026"
WHOLE_FILE = {"enhanced_voting", "ncsbe", "mn_sos", "hi_oe", "clarity", "results_export_counties", "wy_sos", "al_sos", "md_sbe"}
STATEWIDE = re.compile(r"attorney general|secretary of state|secretary of agriculture|\bpsc\b|treasurer|auditor|comptroller|controller|lieutenant governor|lt\.? governor|commissioner|superintendent|public service|corporation comm|mine inspector|public utilit|railroad|public lands|chief financial officer", re.I)
NOT_STATEWIDE = re.compile(r"county|city|town|village|judge|justice|court|question|amendment|proposition|measure|retain|retention|soil|water|school board|school district|hospital|fire|college|precinct committee|primary", re.I)
OFFICE = {"house": "USH", "senate": "USS", "governor": "GOV"}
PARTY = {"D": "DEMOCRAT", "R": "REPUBLICAN", "L": "LIBERTARIAN", "G": "GREEN", "I": "INDEPENDENT", "W": "WRITE-IN", "O": "OTHER"}

_classify = A.classify


def classify(name):
    c = _classify(name)
    if c:
        return c
    n = re.sub(r"\s+", " ", name or "").strip()
    if STATEWIDE.search(n) and not NOT_STATEWIDE.search(n):
        return ("sw", n.upper(), 1 if C.SPECIAL_RE.search(n) else 0)
    return None


def main():
    A.classify = classify
    want = {a.upper() for a in sys.argv[1:]}
    OUT.mkdir(parents=True, exist_ok=True)
    with open(ROOT / "data-entry" / "results-2026" / "sources.csv", newline="") as f:
        sources = [r for r in csv.DictReader(f) if r["kind"] == "direct" and r["adapter"] in WHOLE_FILE and (not want or r["state"] in want)]
    for s in sources:
        st = s["state"]
        try:
            got = A.ADAPTERS[s["adapter"]](st)
        except Exception as e:  # noqa: BLE001
            print(f"{st}: adapter failed, {type(e).__name__}: {e}")
            continue
        rows = got[0] if isinstance(got, tuple) else got
        recs = []
        for r in rows:
            if r.level != "precinct" or r.office not in ("sw", "house", "senate", "governor") or (r.special and r.office != "sw"):
                continue
            if C.is_overunder(r.candidate):
                continue
            recs.append({"county": (r.county_fips or "").zfill(5), "jurisdiction": "", "precinct": (r.unit_name or r.unit or "").strip() or r.unit,
                         "office": OFFICE.get(r.office) or "SW " + r.seat, "district": r.seat if r.office == "house" else "",
                         "candidate": C.tidy_name(r.candidate).upper(), "party": PARTY.get(C.party_simple(r.party, r.candidate), "OTHER"),
                         "writein": C.is_write_in(r.candidate), "mode": "TOTAL", "votes": int(r.votes or 0)})
        if not recs:
            print(f"{st}: no precinct rows")
            continue
        df = pd.DataFrame(recs)
        sw = sorted(o for o in df["office"].unique() if o.startswith("SW "))
        if not sw:
            print(f"{st}: file has no statewide-office contests by precinct")
            continue
        df.to_parquet(OUT / f"{st}.parquet", index=False)
        print(f"{st}: {len(df)} rows; {len(sw)} statewide contests: " + "; ".join(o[3:] for o in sw)[:300])


if __name__ == "__main__":
    main()
