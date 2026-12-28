"""Pennsylvania: precinct results from the counties' own files (the state publishes none until spring).
Files under raw/direct/PA/precincts/{County}/:

  Philadelphia  26_General_Totals.xlsx   sheet "Totals": a line per division ("01-01"), a column per choice headed
                                         "REPRESENTATIVE IN CONGRESS / 2ND DISTRICT / BRENDAN F BOYLE DEM"
  Montgomery    results.json             the county's certified export: precinct_results, a line per precinct,
                                         contest and candidate (total_votes)
  Chester, Berks  *.pdf                  "Precinct Summary Results Report": a block per precinct, its name above
                                         STATISTICS, each contest's title above "Vote For 1", "DEM Name  total ..."

  Delaware, York, Luzerne, Beaver   the county's results site on the Clarity host (clarity_local.areas)

`precincts(root)` yields (county, precinct, contest title, candidate as printed, votes).
"""
import json
import re
from pathlib import Path

import clarity_local
from mo_precincts import _summary_report

OFFICES = r"(GOVERNOR AND LIEUTENANT GOVERNOR|REPRESENTATIVE IN CONGRESS|SENATOR IN THE GENERAL ASSEMBLY|REPRESENTATIVE IN THE GENERAL ASSEMBLY)"


def _philadelphia(path):
    import openpyxl
    rows = openpyxl.load_workbook(path, read_only=True)["Totals"].iter_rows(values_only=True)
    cols, at = [], {}
    for i, h in enumerate(next(rows)):
        at[re.sub(r"\s+", " ", str(h or "")).strip()] = i
        m = re.match(OFFICES + r"\s*(?:(\d+)(?:ST|ND|RD|TH)\s+DISTRICT)?\s*(.+)$", re.sub(r"\s+", " ", str(h or "")).strip())
        if m:
            cols.append((i, m[1] + (f" {m[2]} DISTRICT" if m[2] else ""), re.sub(r"\s+[A-Z]{3}$", "", m[3])))
    for r in rows:
        name = str(r[0] or "").strip()
        if not name or name == "COUNTY TOTALS":
            continue
        if not re.fullmatch(r"\d\d-\d\d|\d+(st|nd|rd|th) Congressional", name):   # the second: federal-only ballots, a unit of their own
            raise ValueError(f"{path}: line {name!r} is no division")
        mine = {"REPRESENTATIVE IN CONGRESS": str(r[at["Cong"]]), "SENATOR IN THE GENERAL ASSEMBLY": str(r[at["St Sen"]]), "REPRESENTATIVE IN THE GENERAL ASSEMBLY": str(r[at["St Rep"]])}
        for i, contest, cand in cols:
            office, _, district = contest.partition(" DISTRICT")[0].rpartition(" ") if contest.endswith("DISTRICT") else (contest, "", "")
            if int(r[i] or 0) or not district or mine.get(office, district) in (district, "None"):   # the sheet has a cell for every district: only the division's own
                yield name, contest, cand, int(r[i] or 0)


def _montgomery(path):
    d = json.loads(Path(path).read_text())
    if d["meta"]["status"] != "certified":
        raise ValueError(f"{path}: status {d['meta']['status']}")
    for r in d["precinct_results"]:
        yield r["precinct"].strip(), r["contest"], r["candidate"], int(r["total_votes"])


def precincts(root):
    root = Path(root)
    for folder in sorted(root.glob("*")):   # counties on the Clarity host (Delaware, York, Luzerne, Beaver)
        if (folder / "ALL.json").exists() and (folder / "version.txt").exists():
            for pct, contest, cand, v in clarity_local.areas(folder):
                yield folder.name.replace("_", " "), pct, contest, cand, v
    for county, pattern, reader in (("Philadelphia", "*.xlsx", _philadelphia), ("Montgomery", "results.json", _montgomery),
                                    ("Chester", "*.pdf", _summary_report), ("Berks", "*.pdf", _summary_report)):
        for path in sorted((root / county).glob(pattern)):
            for pct, contest, cand, v in reader(path):
                yield county, pct, re.sub(r"\s+", " ", contest).strip(), re.sub(r"\s+", " ", cand).strip(), v
