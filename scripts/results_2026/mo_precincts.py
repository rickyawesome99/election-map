"""Missouri: precinct results from the election authorities' own files (the state sells its precinct file).
Files under raw/direct/MO/local/{authority}/:

  st_louis_county  CSV.csv            one line per precinct, contest and choice ("Total Votes")
  st_charles, jackson, jefferson  Precincts_NN.csv   two title lines, then Precinct, Contest Name, Candidate Name, Votes
  boone            20261103pgn.csv    one line per precinct, a column per candidate under three heading rows
                                      (contest, "NON", "REP Scott Fitzpatrick"); the last line is the county's totals

  kansas_city, greene   "Summary (Precinct) Results Report" PDF: a block per precinct, its name above "Statistics",
                        each contest's title above "Vote For 1" and a line per choice, "REP NAME  total ..."
  st_louis_city    "Precinct Results Report" PDF: "Ward 01 Precinct 01", then per contest a "Choice  Party"
                   table whose last figure before the closing percentage is the choice's total

`precincts(root)` yields (county, precinct, contest title, candidate as printed, votes). The Jackson County file
is the county board's, the part of the county outside Kansas City; the Kansas City board's precincts are
Jackson County's too (the city's parts in Clay, Platte and Cass counties are counted by those counties).
"""
import csv
import re
import subprocess
from pathlib import Path

COUNTY = {"st_louis_county": "St. Louis", "st_charles": "St. Charles", "jackson": "Jackson", "jefferson": "Jefferson", "boone": "Boone"}


def _num(v):
    return int(str(v).replace(",", "").strip() or 0)


def _long(path):
    for r in csv.DictReader(open(path, encoding="utf-8-sig")):
        yield r["#Precinct"].strip(), r["Contest Title"], r["Choice Name"], _num(r["Total Votes"])


def _three(path):
    rows = list(csv.reader(open(path, encoding="utf-8-sig")))
    if rows[2][:4] != ["Precinct", "Contest Name", "Candidate Name", "Votes"]:
        raise ValueError(f"{path}: headings {rows[2]}")
    for r in rows[3:]:
        if len(r) >= 4:
            yield r[0].strip(), r[1], r[2], _num(r[3])


def _wide(path):
    rows = list(csv.reader(open(path, encoding="utf-8-sig")))
    contests, names = rows[0], rows[2]
    sums = [0] * len(contests)
    for r in rows[3:]:
        total = r[1] == "ZZZ"
        for i in range(5, len(contests)):
            if total:
                if _num(r[i]) != sums[i]:
                    raise ValueError(f"{path}: {contests[i]} {names[i]}: precincts {sums[i]} vs county line {r[i]}")
            else:
                sums[i] += _num(r[i])
                yield r[2].strip(), contests[i], re.sub(r"^(REP|DEM|LIB|GRN|CST|IND|NON)\s+", "", names[i]), _num(r[i])


def _text(path):
    return subprocess.run(["pdftotext", "-layout", str(path), "-"], capture_output=True, text=True, check=True).stdout.split("\n")


PARTIES = r"(?:REP|DEM|LIB|GRN|CST|IND|NON|KEY|FWD|ASP)"


def _summary_report(path):
    lines = _text(path)
    pct = contest = None
    for i, ln in enumerate(lines):
        t = ln.strip()
        if t.upper().startswith("STATISTICS"):
            back = [x.strip() for x in lines[max(0, i - 4):i] if x.strip() and not re.match(r"^(TOTAL|Day In Person)\b", x.strip())]
            pct, contest = back[-1], None
        elif re.match(r"^Vote For \d+", t):
            contest = next(x.strip() for x in reversed(lines[max(0, i - 3):i]) if x.strip())
        elif t.startswith("Total Votes Cast"):
            contest = None
        elif contest and pct:
            m = re.match(r"^%s\s+(.+?)\s{2,}([\d,]+)(\s|$)" % PARTIES, t)
            if m:
                yield pct, contest, m[1], _num(m[2])


def _ward_report(path):
    lines = _text(path)
    pct = contest = None
    for i, ln in enumerate(lines):
        t = ln.strip()
        m = re.match(r"^(Ward \d+ Precinct \d+\w*)\b", t)
        if m:
            pct, contest = m[1], None
        elif re.match(r"^Choice\s+Party\b", t):
            contest = next(x.strip() for x in reversed(lines[max(0, i - 4):i]) if x.strip() and "Absentee Voting" not in x)
        elif t.startswith("Cast Votes:"):
            contest = None
        elif contest and pct:
            m = re.match(r"^(.+?)\s{2,}%s\s+.*?([\d,]+)\s+[\d.]+%%$" % PARTIES, t)
            if m:
                yield pct, contest, m[1], _num(m[2])


PDFS = {"kansas_city": ("Jackson", _summary_report), "greene": ("Greene", _summary_report), "st_louis_city": ("St. Louis City", _ward_report)}


def precincts(root):
    for folder, (county, reader) in PDFS.items():
        for path in sorted((Path(root) / folder).glob("*.pdf")):
            for pct, contest, cand, v in reader(path):
                yield county, ("KC " + pct if folder == "kansas_city" else pct), re.sub(r"\s+", " ", contest).strip(), re.sub(r"\s+", " ", cand).strip(), v
    for folder, county in COUNTY.items():
        d = Path(root) / folder
        for path in sorted(d.glob("*.csv")):
            reader = _long if folder == "st_louis_county" else _wide if folder == "boone" else _three
            for pct, contest, cand, v in reader(path):
                yield county, pct, re.sub(r"\s+", " ", contest).strip(), re.sub(r"\s+", " ", cand).strip(), v
