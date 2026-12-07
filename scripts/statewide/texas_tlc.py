#!/usr/bin/env python3
"""Texas statewide races by congressional district, as the Texas Legislative Council reports them.

The Council's Red-206 "Election Analysis" report gives every statewide contest of a general election by
district of a plan, built from its own precinct (VTD) returns: an official by-district count, where the
site's figures for a divided county are estimates. Reports on file (data-entry/statewide/raw/tlc):

  PLANC2193 (the 2022 and 2024 lines), 2022 and 2024 general elections

The Council notes its figures "may vary slightly from the official election results".

  parse(year) → {candidate column: {district number: votes}}, grouped into contests
  python3 scripts/statewide/texas_tlc.py        # compare with statewide_district_results.csv
"""
from __future__ import annotations

import csv
import re
import subprocess
import sys
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import sources as S  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data-entry" / "statewide" / "raw" / "tlc"
URLS = {
    2022: "https://data.capitol.texas.gov/dataset/b806b39a-4bab-4103-a66a-9c99bcaba490/resource/ae8ead2f-9dd9-42ff-bbc4-2e02f1340c52/download/planc2193_r206_election22g.pdf",
    2024: "https://data.capitol.texas.gov/dataset/b806b39a-4bab-4103-a66a-9c99bcaba490/resource/f033e126-e7ee-43d7-95c5-c9fe3a2079d7/download/planc2193_r206_election24g.pdf",
}
PAIR = re.compile(r"([\d,]+)\s+(\d+\.\d)\s*%")
LABEL = re.compile(r"\S+-[A-Z]\b")


def parse(year: int) -> list[dict]:
    """Contests of the report: [{"candidates": {label: {district: votes}}, "state": {label: votes}}]."""
    pdf = RAW / f"planc2193_r206_election{year % 100}g.pdf"
    text = subprocess.run(["pdftotext", "-layout", str(pdf), "-"], capture_output=True, text=True, check=True).stdout
    columns: list[tuple[str, dict[str, int]]] = []   # in report order: (label, {district or "STATE": votes})
    seen: dict[tuple[str, ...], int] = {}             # a page's labels → index of its first column
    for page in text.split("\f"):
        lines = page.splitlines()
        head = next((l for l in lines if l.strip().startswith("District") and LABEL.search(l)), None)
        if not head:
            continue
        labels = tuple(LABEL.findall(head))
        if labels not in seen:
            seen[labels] = len(columns)
            columns += [(lab, {}) for lab in labels]
        start = seen[labels]
        for l in lines:
            m = re.match(r"\s*(STATE|\d+)\s", l)
            if not m:
                continue
            pairs = PAIR.findall(l)
            if len(pairs) != len(labels):
                continue
            for i, (v, _) in enumerate(pairs):
                columns[start + i][1][m.group(1)] = int(v.replace(",", ""))
    # Contests: the report prints no contest totals, and a contest's candidates run in alphabetical order,
    # so a new contest starts where a Democrat or Republican appears after the contest already has one.
    columns = [(lab, col) for lab, col in columns if col]
    contests, cur = [], []
    for lab, col in columns:
        party = lab.rsplit("-", 1)[1]
        if cur and party in {l.rsplit("-", 1)[1] for l, _ in cur} and party in ("R", "D"):
            contests.append(cur)
            cur = []
        cur.append((lab, col))
    if cur:
        contests.append(cur)
    return [{"candidates": {lab: {int(k): v for k, v in col.items() if k != "STATE"} for lab, col in c}, "state": {lab: col.get("STATE", 0) for lab, col in c}} for c in contests]


def district_rows(year: int, dem: str, rep: str) -> dict[int, tuple[int, int, int]] | None:
    """{district: (dem votes, rep votes, all votes)} for the contest between these two, or None. Checked
    against the report's own statewide line."""
    if not (RAW / f"planc2193_r206_election{year % 100}g.pdf").exists():
        return None
    hit = find(parse(year), dem, rep)
    if not hit:
        return None
    d, r, c = hit
    for lab, col in c["candidates"].items():
        if sum(col.values()) != c["state"][lab]:
            raise ValueError(f"TLC {year} {lab}: districts sum to {sum(col.values())}, statewide line says {c['state'][lab]}")
    dists = sorted(c["candidates"][d])
    return {k: (c["candidates"][d][k], c["candidates"][r].get(k, 0), sum(col.get(k, 0) for col in c["candidates"].values())) for k in dists}


def find(contests: list[dict], dem: str, rep: str):
    """The contest holding both candidates, as (dem label, rep label, contest)."""
    def lab(c, name, party):
        sur = S.surname(name)
        return next((l for l in c["candidates"] if l.rsplit("-", 1)[1] == party and S.fold(l.rsplit("-", 1)[0]).replace("-", " ").split()[-1] == sur), None)
    for c in contests:
        d, r = lab(c, dem, "D"), lab(c, rep, "R")
        if d and r:
            return d, r, c
    return None


def main():
    races = {r["race_id"]: r for r in csv.DictReader(open(ROOT / "data-entry" / "statewide" / "statewide_races.csv", newline="")) if r["state"] == "TX"}
    ours = defaultdict(dict)
    for r in csv.DictReader(open(ROOT / "data-entry" / "statewide" / "statewide_district_results.csv", newline="")):
        if r["state"] == "TX":
            ours[r["race_id"]][int(r["district_id"]) % 100] = r
    for year in (2022, 2024):
        contests = parse(year)
        print(year, len(contests), "contests:", " | ".join("/".join(c["candidates"]) for c in contests)[:400])
        for rid, race in races.items():
            if int(race["year"]) != year or race["dem_party"] != "D" or race["rep_party"] != "R":
                continue
            hit = find(contests, race["dem_candidate"], race["rep_candidate"])
            if not hit:
                print(" ", rid, "not found in the report")
                continue
            d, r, c = hit
            mine = ours.get(rid)
            if not mine:
                print(" ", rid, "in the report; the site has no district rows (no county results)")
                continue
            diffs = []
            for dist, row in mine.items():
                tot = sum(col.get(dist, 0) for col in c["candidates"].values())
                if tot:
                    tlc = (c["candidates"][d][dist] - c["candidates"][r][dist]) / tot * 100
                    diffs.append((abs(float(row["margin"]) - tlc), dist))
            print(f"  {rid} [{next(iter(mine.values()))['method']}]: mean |diff| {sum(x for x, _ in diffs) / len(diffs):.2f}, max {max(diffs)[0]:.2f} (TX-{max(diffs)[1]:02d})")


if __name__ == "__main__":
    main()
