#!/usr/bin/env python3
"""2026 county rows of the statewide offices, from the official state files the site's 2026 results build
already downloads (data-entry/results-2026/raw/direct, read by scripts/results_2026/adapters_direct.py).

That build keeps governor, U.S. Senate, U.S. House and the legislature and drops every other contest.
This runs the same adapters with the filter widened to the statewide executive offices (the way
extract_2026_precinct.py does for precincts) and writes each state's rows in the layout
scripts/statewide/sources.py state_file() reads ahead of every other source:

  data-entry/statewide/raw/state_files/{ST}_2026-11-03.csv     office, county, candidate, party, votes
  county is a five-digit FIPS. An adapter that gives precincts and no county lines is summed by county.

A state is read only if it has a tracked statewide race on 3 November 2026 and its adapter passes every
contest of the file through (ADAPTERS below). A state
whose download is one file per chosen contest (MA, NM, ME, RI, CT, VT, PA) has no statewide-office rows
on disk; Massachusetts' file of this name is written by fetch_state_files.py and is not touched here.

  python3 scripts/statewide/extract_2026_county.py            # every state it can read
  python3 scripts/statewide/extract_2026_county.py CO IL
"""
from __future__ import annotations

import csv
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts" / "results_2026"))
sys.path.insert(0, str(ROOT / "scripts" / "statewide"))
import adapters_direct as A  # noqa: E402
import common as C  # noqa: E402
import extract_2026_precinct as P  # noqa: E402

OUT = ROOT / "data-entry" / "statewide" / "raw" / "state_files"
ADAPTERS = P.WHOLE_FILE | {"co_sos", "ca_sos", "totalresults", "mo_sos", "il_sbe", "wi_wec", "de_doe", "ks_sos", "vt_sos", "ri_boe", "ny_sboe", "mi_sos", "tx_sos", "nv_sos", "in_sos", "oh_sos", "nm_sos", "ok_seb", "fl_dos"}
# New Mexico (2026-12-27): the county-level workbooks mask nothing and add up to the state's totals; before them the
# county sheets of the precinct workbooks ran about 28 votes short per candidate and the AP rows were kept.


def main():
    A.classify = P.classify
    want = {a.upper() for a in sys.argv[1:]}
    OUT.mkdir(parents=True, exist_ok=True)
    with open(ROOT / "data-entry" / "statewide" / "statewide_races.csv", newline="") as f:
        tracked = {r["state"] for r in csv.DictReader(f) if r["date"] == "2026-11-03"}
    with open(ROOT / "data-entry" / "results-2026" / "sources.csv", newline="") as f:
        sources = [r for r in csv.DictReader(f) if r["kind"] == "direct" and r["adapter"] in ADAPTERS and r["state"] in tracked and (not want or r["state"] in want)]
    for s in sources:
        st = s["state"]
        try:
            got = A.ADAPTERS[s["adapter"]](st)
        except Exception as e:  # noqa: BLE001
            print(f"{st}: adapter failed, {type(e).__name__}: {e}")
            continue
        rows = [r for r in (got[0] if isinstance(got, tuple) else got) if r.office == "sw" and not C.is_overunder(r.candidate)]
        by = {lvl: defaultdict(int) for lvl in ("county", "precinct")}
        party = {}
        for r in rows:
            fips = (r.county_fips or "").zfill(5)
            contest = r.contest.split("/ ")[0].strip()   # a county that prints the office in two languages
            if r.level in by and fips != "00000":
                by[r.level][(contest, fips, r.candidate)] += int(r.votes or 0)
                party.setdefault((contest, r.candidate), r.party)
        out = []
        for contest in sorted({k[0] for lvl in by.values() for k in lvl}):
            lvl = "county" if any(k[0] == contest for k in by["county"]) else "precinct"
            out += [(contest, fips, cand, party[(contest, cand)], v) for (c, fips, cand), v in sorted(by[lvl].items()) if c == contest]
        if not out:
            print(f"{st}: no statewide-office rows in the file")
            continue
        with open(OUT / f"{st}_2026-11-03.csv", "w", newline="") as f:
            w = csv.writer(f)
            w.writerow(["office", "county", "candidate", "party", "votes"])
            w.writerows(out)
        offices = sorted({o[0] for o in out})
        print(f"{st}: {len(out):,} rows, {len(offices)} offices: {'; '.join(offices)[:300]}")


if __name__ == "__main__":
    main()
