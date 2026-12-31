"""Oregon: precinct results from the counties' own files (the state's precinct files come months later).
Files under raw/direct/OR/precincts/{County}/:

  Multnomah  sovc2.csv    one line per contest, choice and precinct ("Votes"); contest "US Senator (VGNone) (Vote for 1)"
  Clackamas  *.pdf        "Ballots Cast per Contest - Precincts": per contest a table, a line per precinct with
                          ballots, registered, total and then votes and a percentage per choice. A precinct with
                          too few ballots prints no choices and is left out (the county withholds it).

  Washington  the same report as Clackamas as a scan with no text: read by scan/read_per_contest.py into
              data-entry/results_2026_scan_reads/OR/Washington.csv, every candidate's sum equal to the certified figure
  Coos, Morrow, Wallowa, Sherman, Grant, Polk  scans too: Coos read by scan/read_small.py; the other five (5, 12, 5, 5
              and 16 precincts) read off the page by eye, every line adding up to its printed total and every
              contest to the certified figure
  Umatilla, Clatsop   canvass.pdf   "Custom Table Report": a table per contest, headings on end
  Klamath     precinct.pdf  a table per contest like Clackamas
  Jackson, Linn, Douglas  precinct.pdf  "Statement of Votes Cast by Geography" (downloaded by hand: Linn, Douglas)
  Deschutes, Lane  precinct.pdf  a table per contest like Clackamas (downloaded by hand)
  Jefferson   a scan (downloaded by hand): fifteen precincts read off the page by eye, every contest adding up to
              its printed total; the county removed Suttle Lake and Lyle Gap for privacy (ORS 254.400)
  Union, Tillamook  precinct.pdf  "Precinct Results Report": a precinct's contests one under another
  Marion, Yamhill  *.pdf  the "Canvass Results Report" (tx_precincts._canvass)

`precincts(root)` yields (county, precinct, contest title, candidate as printed, votes).
"""
import csv
import re
import subprocess
from collections import defaultdict
from pathlib import Path

HEAD_WORDS = {"Precinct", "Ballots", "Cast", "Reg.", "Voters", "Total", "Votes", "Over", "Under"}


def _multnomah(path):
    for r in csv.DictReader(open(path, encoding="utf-8-sig")):
        yield r["Precinct"].strip(), re.sub(r"\s*\(.*$", "", r["Contest"]), r["Choice"], int(r["Votes"].replace(",", "") or 0)


def _per_contest(path, total_only=False):
    """Clackamas; and Klamath's "Statement of Votes Cast by Contests, Geography by Choice", whose lines have the total alone before the choices.
    Deschutes prints a contest's last columns on a further page under the same title. Lane hides a count under ten
    ("(< 10)"): a hidden candidate is not entered, and a precinct that hides one of the contest's two leading
    candidates is left out of that contest."""
    lines = subprocess.run(["pdftotext", "-layout", str(path), "-"], capture_output=True, text=True, check=True).stdout.split("\n")
    contest, head, names = None, [], None
    shown = []   # (contest, precinct, [(choice, votes or None where hidden)])
    for ln in lines:
        m = re.match(r"^\s*(\S.*?) \(Vote for \d+\)\s*$", ln)
        if m:
            contest, head, names = m[1], [], None
            continue
        if contest is None:
            continue
        row = re.match(r"^(Precinct \d+[A-Z]?)\s+(\d+)\s+(\d+)\s+(\d+)(.*)$", ln) if not total_only else re.match(r"^(Precinct \d+[A-Z]?)()()\s+(\d+)(.*)$", ln)
        if not row:
            if names is None and ln.strip():
                head.append(ln)
            continue
        cells = [(c.start(1) + row.start(5), c.end(2) + row.start(5), int(c[1].replace(",", "")) if c[1] != "(< 10)" else None)
                 for c in re.finditer(r"(\d[\d,]*|\(< 10\))\s+(\d+\.\d+%|-(?=\s|$))", row[5])]
        if names is None:
            if not cells:
                continue
            words = {}
            for n, h in enumerate(head):
                for w in re.finditer(r"\S+", h):
                    if w[0] not in HEAD_WORDS and w.start() > row.end(4):
                        mid = (w.start() + w.end()) / 2
                        k = min(range(len(cells)), key=lambda i: abs((cells[i][0] + cells[i][1]) / 2 - mid))
                        words.setdefault(k, []).append((n, w.start(), w[0]))
            names = [" ".join(w for _, _, w in sorted(words.get(k, []))) for k in range(len(cells))]
            if not all(names):
                raise ValueError(f"{path}: {contest}: headings do not fall on the columns: {names}")
        if len(cells) != len(names):
            continue   # withheld
        shown.append((contest, row[1].replace("Precinct ", ""), [(n, v) for n, (_, _, v) in zip(names, cells)]))
    sums = defaultdict(lambda: defaultdict(int))
    for contest, _, cells in shown:
        for n, v in cells:
            sums[contest][n] += v or 0
    lead = {c: set(sorted(d, key=d.get)[-2:]) - {"Write-in"} for c, d in sums.items()}
    for contest, pct, cells in shown:
        if any(v is None and n in lead[contest] for n, v in cells):
            continue
        for n, v in cells:
            if v is not None:
                yield pct, contest, n, v


def _by_geography(path, crop=()):
    """Jackson: "Statement of Votes Cast by Geography": a precinct, its contests ("US Senator (Vote for 1)") and a line per choice with votes and a percentage."""
    pct = contest = None
    for ln in subprocess.run(["pdftotext", "-layout", *crop, str(path), "-"], capture_output=True, text=True, check=True).stdout.replace("\f", "\n").split("\n"):
        x = ln.strip()
        g = re.fullmatch(r"Precinct (\d+)", x)
        if g:
            pct, contest = x, None
        elif re.search(r"\(Vote for \d+\)$", x):
            contest = re.sub(r"\s*\((?:Vote|VG).*", "", x)
        elif x == "All Precincts":   # what follows the last precinct: the county's totals
            pct = contest = None
        elif re.match(r"Total\s{2,}\d", x):
            contest = None
        elif contest and pct:
            m = re.fullmatch(r"(\S.*?)\s{2,}(\d+)\s+[\d.]+%", x)
            if m:
                yield pct, contest, m[1], int(m[2])


def _custom_table(path):
    """Umatilla and Clatsop: "Custom Table Report" in raw order. A page is a title, "VOTE FOR n", the headings one word a line (a
    party code opens each choice, "Write-in / Totals" ends them), then a line per precinct with a number per column."""
    text = subprocess.run(["pdftotext", "-raw", str(path), "-"], capture_output=True, text=True, check=True).stdout
    for page in text.split("\f"):
        lines = [x.strip() for x in page.split("\n") if x.strip()]
        marks = [i for i, x in enumerate(lines) if re.fullmatch(r"VOTE FOR \d+", x)]
        if len(marks) != 1:   # two small contests side by side: city offices
            continue
        names, k = [], marks[0] + 1
        while k < len(lines) and not re.match(r"Write-in", lines[k]) and not re.search(r"(\s[\d,]+){3,}$", lines[k]):
            if re.fullmatch(r"REP|DEM|LBT|PRO|PGP|WFP|IND|CON|NAV|UTD|WTP|NLP", lines[k]):
                names.append("")
            elif names:
                names[-1] = f"{names[-1]} {lines[k]}".strip()
            k += 1
        for x in lines[k:]:
            m = re.fullmatch(r"(\d+[A-Z]? ?- ?\S.*?)((?:\s+[\d,]+)+)", x)
            if m and names:
                nums = [int(v.replace(",", "")) for v in m[2].split()]
                if not len(names) + 4 <= len(nums) <= len(names) + 6:   # write-ins, (not assigned), total, over, under, (contest total) follow the choices
                    raise ValueError(f"{path}: {x}: {len(names)} choices")
                for n, v in zip([*names, "Write-in"], nums):
                    yield m[1], lines[marks[0] - 1], n, v


def _precinct_report(path):
    """Union and Tillamook: "Precinct Results Report": a precinct's name above its Statistics, then each contest's title,
    "Vote For 1" and a line per choice ("REP David Brock Smith  845")."""
    lines = subprocess.run(["pdftotext", "-layout", str(path), "-"], capture_output=True, text=True, check=True).stdout.replace("\f", "\n").split("\n")
    name = contest = None
    for i, x in enumerate(lines):
        if x.strip().upper() == "STATISTICS" or x.startswith("Statistics"):
            name = next(y.strip() for y in reversed(lines[:i]) if y.strip())
            name, contest = re.sub(r"^0*(\d+)[\s-]+", r"\1-", name), None
        elif re.match(r"\s*Vote For \d", x):
            contest = next(y.strip() for y in reversed(lines[:i]) if y.strip())
        elif re.match(r"\s*Total Votes Cast", x):
            contest = None
        elif contest:
            m = re.fullmatch(r"\s*(?:[A-Z]{3} (.+?)|(Write-In) Totals)\s{2,}([\d,]+)", x)
            if m:
                yield name, contest, m[1] or m[2], int(m[3].replace(",", ""))


def precincts(root):
    root = Path(root)
    for county, pattern, reader in (("Multnomah", "*.csv", _multnomah), ("Clackamas", "*.pdf", _per_contest),
                                    ("Umatilla", "*.pdf", _custom_table), ("Clatsop", "*.pdf", _custom_table),
                                    ("Union", "*.pdf", _precinct_report), ("Tillamook", "*.pdf", _precinct_report), ("Jackson", "*.pdf", _by_geography),
                                    ("Linn", "*.pdf", _by_geography), ("Douglas", "*.pdf", lambda p: _by_geography(p, ("-x", "0", "-y", "0", "-W", "400", "-H", "800"))), ("Deschutes", "*.pdf", _per_contest),
                                    ("Lane", "*.pdf", lambda p: _per_contest(p, total_only=True)),
                                    ("Klamath", "*.pdf", lambda p: _per_contest(p, total_only=True))):
        for path in sorted((root / county).glob(pattern)):
            for pct, contest, cand, v in reader(path):
                yield county, pct, re.sub(r"(?<=[a-z]) (?=\d+\w\w District)", ", ", contest.strip()), re.sub(r"\s+", " ", cand).strip(), v
    scan = root.parents[4] / "results_2026_scan_reads" / "OR"
    for path in sorted(scan.glob("*.csv")):
        for r in csv.DictReader(open(path, encoding="utf-8")):
            yield path.stem, r["precinct"], r["contest"], r["candidate"], int(r["votes"])
    import tx_precincts   # Marion and Yamhill print the "Canvass Results Report" that Harris County, Texas does
    for county in ("Marion", "Yamhill"):
        for path in sorted((root / county).glob("*.pdf")):
            for pct, contest, cand, v in tx_precincts._canvass(path):
                yield county, pct, contest, cand, v
