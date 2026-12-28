"""Nevada, 3 November 2026: results by precinct from the two large counties (the Secretary of State's precinct
file is not posted). `precincts()` yields (county, precinct, contest title, printed candidate, party code, votes).

  Clark    data-entry/results-2026/derived/NV_clark_precincts.csv, counted from the county's cast vote record
           by tally_clark_cvr.py; the precinct is its number ("3000"), the map's name
  Washoe   raw/direct/NV/precincts/Washoe/StatementOfVotesCast.xlsx (washoecounty.gov/voters/results/2026data.php,
           "Statement of Votes Cast", official): a sheet per contest; per precinct ("RENO-VERDI 1000", the map's
           name) a line per voting method and a "Total" line, which is the one read (a method line of a few voters
           is masked "****", the total is not); candidates across as "Ford, Aaron D.\\n(DEM)", each followed by
           its percentage
"""
import csv
import re
from pathlib import Path


def _clark(path):
    with open(path, newline="") as f:
        for r in csv.DictReader(f):
            yield "Clark", r["precinct"], r["contest"], r["candidate"], r["party"], int(r["votes"])


def _washoe(path):
    import openpyxl
    for ws in openpyxl.load_workbook(path, read_only=True, data_only=True).worksheets:
        rows = [[("" if x is None else str(x).strip()) for x in r] for r in ws.iter_rows(values_only=True)]
        head = next((i for i, r in enumerate(rows) if r and r[0] == "Precinct" and "Total Votes" in r), None)
        if head is None:
            continue
        title = re.sub(r"\s*\(Vote for\s+\d+\).*$", "", next(r[0] for r in rows[:head] if r and r[0] and not r[0].startswith("Page")), flags=re.I | re.S)
        h = rows[head]
        start = max(j for j, x in enumerate(h) if x == "Precinct")
        cols = []
        for j in range(start + 1, len(h)):
            if h[j] and h[j] != "Total Votes":
                m = re.fullmatch(r"(.*?)\s*(?:\(([A-Z]+)\))?", h[j].replace("\n", " ").strip())
                cols.append((j, m.group(1).strip(), m.group(2) or ""))
        name = None
        for r in rows[head + 1:]:
            vals = [x for x in r if x]
            if len(vals) == 2 and vals[0] == vals[1]:
                name = vals[0]
            elif vals and vals[0] == "Total" and name and name not in ("County", "Washoe County"):
                for j, who, party in cols:
                    v = r[j] if j < len(r) else ""
                    if v.isdigit() and int(v):   # "****": the county masks a precinct of a few voters
                        yield "Washoe", name, title, who, party, int(v)


def precincts(results_dir):
    root = Path(results_dir)
    clark = root / "derived" / "NV_clark_precincts.csv"
    if clark.exists():
        yield from _clark(clark)
    washoe = root / "raw" / "direct" / "NV" / "precincts" / "Washoe" / "StatementOfVotesCast.xlsx"
    if washoe.exists():
        yield from _washoe(washoe)
