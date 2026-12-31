"""California: precinct results from the counties' own Statements of Vote (the Statewide Database's precinct
file for the general election comes months later). Files under raw/direct/CA/precincts/{County}/:

  Los Angeles   4348_scv_excelv2.zip          a workbook per contest; a line per precinct and kind of ballot, the
                                              "TOTAL" line is read
  Alameda       statement-of-vote.xlsx        a sheet per contest ("1 Governor" in its fifth line); a line per
  San Diego     statement-of-votes-cast-*.zip   precinct and kind of ballot, the "Total" line is read; the choices
                                              are headed "REP - STEVE HILTON"
  Sacramento    detailed-results.csv          a line per contest, choice and precinct
  San Mateo     results.csv                   a line per precinct, contest and candidate (total_votes)

`precincts(root)` yields (county, precinct number as printed, contest title, candidate as printed, votes).
The counties consolidate precincts anew for each election and publish no shapes: a number is used where the map
holds the same number in that county (the adapter keeps the rest as lines the builder spreads), and
scripts/precincts/check_california_2026.py compares each kept precinct with its 2024 vote.
"""
import csv
import io
import re
import zipfile
from pathlib import Path

OURS = re.compile(r"(?i)governor|senat|assembly|representative|congress")


def _num(v):
    return int(float(str(v).replace(",", "").strip() or 0))


def _los_angeles(path):
    import xlrd
    z = zipfile.ZipFile(path)
    for name in sorted(z.namelist()):
        m = re.match(r"(?:(\d+)(?:ST|ND|RD|TH)_)?(GOVERNOR|CONGRESS_DIST|STATE_SENATE_DIST|ASSEMBLY_DIST)_11-03-26_", name.rsplit("/", 1)[-1])
        if not m:
            continue
        title = m[2].replace("_", " ") + (f" {int(m[1])}" if m[1] else "")
        sh = xlrd.open_workbook(file_contents=z.read(name)).sheet_by_index(0)
        head = [str(c).strip() for c in sh.row_values(2)]
        first = head.index("BALLOTS CAST") + 1
        for i in range(3, sh.nrows):
            r = sh.row_values(i)
            if str(r[head.index("TYPE")]).strip() == "TOTAL":
                for j in range(first, len(head)):
                    if head[j]:
                        yield str(r[1]).strip(), title, head[j], _num(r[j])


def _canvass_sheets(book):
    """Alameda and San Diego: the same Statement of Votes Cast workbook."""
    import openpyxl
    wb = openpyxl.load_workbook(book, read_only=True, data_only=True)
    for ws in wb.worksheets:
        title, cols = None, None
        for r in ws.iter_rows(values_only=True):
            cells = ["" if c is None else str(c).strip() for c in r]
            if title is None:
                t = next((c for c in cells if re.match(r"\d+ \S", c)), None)
                if t and "Statement" not in t:
                    title = re.sub(r"^\d+ ", "", t)
                    if not OURS.search(title):
                        break
                continue
            if cols is None:
                if "Registered Voters" in cells:
                    cols = {j: re.sub(r"^[A-Z]{2,5} - ", "", c) for j, c in enumerate(cells)
                            if c and j > cells.index("Registered Voters") and c not in ("Voters Cast", "Turnout (%)", "Over Votes", "Under Votes", "Total Votes") and not re.match(r"(?i)write-?in", c)}
                continue
            if len(cells) > 1 and cells[1] == "Total" and cells[0]:
                if any("*" in cells[j] for j in cols):   # a precinct with few voters is printed "***": no figures to take
                    continue
                for j, cand in cols.items():
                    m = re.match(r"\d{4}-(\d{6})-", cells[0])   # San Diego: "0002-100090-SAN PASQUAL", the middle is the precinct
                    yield (m[1] if m else cells[0]), title, cand, _num(cells[j])


def precincts(root):
    root = Path(root)
    for path in sorted((root / "Los_Angeles").glob("*.zip")):
        for pct, title, cand, v in _los_angeles(path):
            yield "Los Angeles", pct, title, cand, v
    for path in sorted((root / "Alameda").glob("*.xlsx")):
        for pct, title, cand, v in _canvass_sheets(path):
            yield "Alameda", pct, title, cand, v
    for path in sorted((root / "San_Diego").glob("*.zip")):
        z = zipfile.ZipFile(path)
        for name in sorted(n for n in z.namelist() if n.endswith(".xlsx") and "by Batch" not in n):
            for pct, title, cand, v in _canvass_sheets(io.BytesIO(z.read(name))):
                yield "San Diego", pct, title, cand, v
    for path in sorted((root / "Sacramento").glob("*.csv")):
        for r in csv.DictReader(open(path, encoding="latin-1")):
            if OURS.search(r["ContestName"]) and r["ChoiceId"] != "0":
                yield "Sacramento", r["PrecinctName"].strip(), r["ContestName"], r["ChoiceName"], _num(r["Total"])
    for path in sorted((root / "San_Mateo").glob("*.csv")):
        for r in csv.DictReader(open(path, encoding="utf-8-sig")):
            if OURS.search(r["Contest_title"]) and r["Candidate_Type"] == "C":
                yield "San Mateo", r["Precinct_name"].strip(), r["Contest_title"], r["candidate_name"], _num(r["total_votes"])
