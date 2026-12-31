"""Texas: precinct results from the counties' own files (the Legislative Council's statewide returns come later).
Files under raw/direct/TX/precincts/{County}/:

  Collin        all-races_export.csv   a line per precinct and kind of ballot, a column per choice under three
                                       heading rows (contest, "NON", "REP Ken Paxton"); the last line is the county's
                                       totals, which each column is checked against
  Harris        official-canvass.pdf   a table per contest, a row per precinct part, the choices printed on their side
  Montgomery    precinct-report.pdf    a block per precinct and contest, a line per choice
  Bexar         official-precinct-results.pdf   a block per precinct and ballot style, then per contest
                                       (the three PDFs are read with pdftotext -layout)
  Clarity counties (ALL.json + summary.json, fetch_clarity_precincts.py)   read by clarity_local.areas

`precincts(root)` yields (county, precinct number, contest title, candidate as printed, votes). The precinct is
the county's number for it, which the adapter writes the way the map names Texas precincts ("085-0001").
"""
import csv
import re
import subprocess
from pathlib import Path

import clarity_local


def _num(v):
    return int(str(v).replace(",", "").strip() or 0)


def _wide(path):
    rows = list(csv.reader(open(path, encoding="utf-8-sig")))
    contests, names = rows[0], rows[2]
    first = next(i for i, c in enumerate(rows[1]) if c)
    sums = [0] * len(contests)
    for r in rows[3:]:
        for i in range(first, len(contests)):
            if r[1] == "ZZZ":
                if _num(r[i]) != sums[i]:
                    raise ValueError(f"{path}: {contests[i]} {names[i]}: precincts {sums[i]} vs county line {r[i]}")
            else:
                sums[i] += _num(r[i])
                if not re.fullmatch(r"(OVER|UNDER) VOTES", names[i]):
                    yield r[1].strip(), contests[i], re.sub(r"^[A-Z]{3}\s+", "", names[i]), _num(r[i])


def _text(path):
    return subprocess.run(["pdftotext", "-layout", str(path), "-"], capture_output=True, text=True, check=True).stdout if str(path).endswith(".pdf") else open(path).read()


def _canvass(path, row=r"(\d{3,4}[A-Z]?)(?: - \w+)?\s+(.*)"):
    """Harris: a table per contest, a row per precinct part ("0011 - 7"), the choices printed on their side above
    the columns (read left to right by where each begins), then "Cast Votes" and the ballot counts. Each contest's
    "Totals" row is checked against the sum of its rows. `row` is the pattern of a precinct's line (Grundy County,
    Illinois, names its precincts: "AUX SABLE 01")."""
    title, heads, sums, k = None, [], None, 0
    for page in _text(path).split("\f"):
        lines = page.splitlines()
        at = next((i for i, l in enumerate(lines) if re.search(r"(?i) - \(?Vote for ", l)), None)
        if at is None:
            continue
        t = re.split(r"(?i) - \(?Vote for", lines[at])[0].strip()
        end = next(i for i, l in enumerate(lines) if l.startswith("Precinct") and i > at)
        cols = {}   # a long name runs on in a later line that begins at the same place ("... Working" / "Families")
        for l in lines[at + 1:end]:
            for m in re.finditer(r"\S+(?: \S+)*", l):
                old, new = cols.get(m.start()), m.group()
                if old and new.endswith(",") and " - " in new and " - " not in old:   # Marion, Oregon: "Independent, Working Families" printed above its "Tom Andersen - Democrat,"
                    old, new = new, old
                cols[m.start()] = f"{old} {new}" if old else new
        names = [c for _, c in sorted(cols.items())]
        if "Cast Votes" not in names:   # a measure or a contest laid out another way: not one of ours
            if t != title:   # (Grundy: a wide contest's last columns, registered voters and turnout, on a page of their own)
                title, sums = None, None
            continue
        names = names[:names.index("Cast Votes")]
        if t != title:
            if title and sums is not None:
                raise ValueError(f"{path}: {title}: no totals row")
            title, heads, sums = t, names, [0] * len(names)
        elif names != heads:
            raise ValueError(f"{path}: {t}: columns change from {heads} to {names}")
        for l in lines[end + 1:]:
            tot = re.match(r"Totals\s+(.*)", l)
            m = None if tot else re.match(row, l)
            if m:
                vals = [_num(x) for x in m[2].split()[:len(heads)]]
                for j, (h, v) in enumerate(zip(heads, vals)):
                    sums[j] += v
                    h = h.split("(")[-1] if h.startswith("(") else h   # Grundy's governor tickets: "(Christian Mitchell, DEM (JB Pritzker", the running mate printed above
                    yield m[1], title, re.sub(r"\s*\(W\)$", "", re.split(r",| - ", h)[0]), v
            elif tot:
                if [_num(x) for x in tot[1].split()[:len(heads)]] != sums:
                    raise ValueError(f"{path}: {title}: rows {sums} against the totals row {tot[1].split()[:len(heads)]}")
                sums = None


def _precinct_report(path):
    """Montgomery: a block per precinct ("01      3,148 of 5,255 registered voters = 59.90%") and contest, a line
    per choice with early, absentee, election-day and total votes; the total (the last count) is read."""
    pct = title = None
    lines = _text(path).replace("\f", "\n").splitlines()
    for i, l in enumerate(lines):
        m = re.match(r"(\S.*?)\s+[\d,]+ of [\d,]+ registered voters", l)   # Jasper County, Illinois: "CROOKED CREEK      343 of 485 ..."
        if m:
            pct, title = m[1], None
        elif l.startswith("Choice ") and "Total" in l:
            near = [x.strip() for x in reversed(lines[max(0, i - 4):i]) if x.strip()]
            title = next((x for x in near if re.search(r"(?i)\bVote for\b", x)), near[0])   # a column heading may wrap onto the line between
            j = lines.index(next(x for x in reversed(lines[:i]) if x.strip() == title), max(0, i - 6))
            if re.search(r"(?i)\(Vote for", title) and not title.startswith("FOR ") and lines[j - 1].strip().startswith("FOR "):   # a title on two lines
                title = lines[j - 1].strip() + " " + title
        elif not l.strip() or "Cast Votes:" in l:
            if "Cast Votes:" in l:
                title = None
        elif title and pct:
            m = re.match(r"(\S.*?)\s{2,}(?:[A-Z]{3}\s+)?(?:[\d,]+\s+[\d.]+%\s+){1,4}([\d,]+)\s+[\d.]+%\s*$", l)
            if m:
                yield pct, title, re.sub(r"\s*\(W\)$", "", m[1]), _num(m[2])


def _summary(path):
    """Bexar: a block per precinct and ballot style ("1001 BS 1"), a block per contest with "TOTAL" first among
    the counts; "REP Ken Paxton   66   16.50% ..."; write-in lines are left out."""
    pct = title = None
    lines = _text(path).replace("\f", "\n").splitlines()
    for i, l in enumerate(lines):
        m = re.match(r"(\d{4})(?: BS \d+)?\s*$", l)
        if m:
            pct, title = m[1], None
        elif re.match(r"Vote For \d", l):
            title = next(x.strip() for x in reversed(lines[:i]) if x.strip())
        elif l.startswith("Total Votes Cast"):
            title = None
        elif title and pct:
            m = re.match(r"(?:REP|DEM|LIB|GRN|IND) (\S.*?)\s{2,}([\d,]+)\s+[\d.]+%", l)
            if m:
                yield pct, title, m[1], _num(m[2])


def precincts(root):
    for folder in sorted(Path(root).glob("[!_]*")):
        county = folder.name.replace("_", " ")
        if (folder / "ALL.json").exists() and (folder / "summary.json").exists() and (folder / "version.txt").exists():
            for pct, contest, cand, v in clarity_local.areas(folder):
                yield county, pct, contest, cand, v
        for path in sorted(folder.glob("*export.csv")):
            for pct, contest, cand, v in _wide(path):
                yield county, pct, contest, cand, v
        for name, read in (("official-canvass.pdf", _canvass), ("precinct-report.pdf", _precinct_report), ("official-precinct-results.pdf", _summary)):
            if (folder / name).exists():
                for pct, contest, cand, v in read(folder / name):
                    yield county, pct, contest, cand, v
