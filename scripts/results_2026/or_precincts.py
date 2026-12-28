"""Oregon: precinct results from the counties' own files (the state's precinct files come months later).
Files under raw/direct/OR/precincts/{County}/:

  Multnomah  sovc2.csv    one line per contest, choice and precinct ("Votes"); contest "US Senator (VGNone) (Vote for 1)"
  Clackamas  *.pdf        "Ballots Cast per Contest - Precincts": per contest a table, a line per precinct with
                          ballots, registered, total and then votes and a percentage per choice. A precinct with
                          too few ballots prints no choices and is left out (the county withholds it).

Washington County's report is a scan with no text, and Marion's and Yamhill's print their headings sideways:
not read here. `precincts(root)` yields (county, precinct, contest title, candidate as printed, votes).
"""
import csv
import re
import subprocess
from pathlib import Path

HEAD_WORDS = {"Precinct", "Ballots", "Cast", "Reg.", "Voters", "Total", "Votes", "Over", "Under"}


def _multnomah(path):
    for r in csv.DictReader(open(path, encoding="utf-8-sig")):
        yield r["Precinct"].strip(), re.sub(r"\s*\(.*$", "", r["Contest"]), r["Choice"], int(r["Votes"].replace(",", "") or 0)


def _per_contest(path):
    lines = subprocess.run(["pdftotext", "-layout", str(path), "-"], capture_output=True, text=True, check=True).stdout.split("\n")
    contest, head, names = None, [], None
    for ln in lines:
        m = re.match(r"^\s*(\S.*?) \(Vote for \d+\)\s*$", ln)
        if m:
            contest, head, names = m[1], [], None
            continue
        if contest is None:
            continue
        row = re.match(r"^(Precinct \d+)\s+(\d+)\s+(\d+)\s+(\d+)(.*)$", ln)
        if not row:
            if names is None and ln.strip():
                head.append(ln)
            continue
        cells = [(c.start(1) + row.start(5), c.end(2) + row.start(5), int(c[1])) for c in re.finditer(r"(\d+)\s+(\d+\.\d+)%", row[5])]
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
        for name, (_, _, v) in zip(names, cells):
            yield row[1].replace("Precinct ", ""), contest, name, v


def precincts(root):
    root = Path(root)
    for county, pattern, reader in (("Multnomah", "*.csv", _multnomah), ("Clackamas", "*.pdf", _per_contest)):
        for path in sorted((root / county).glob(pattern)):
            for pct, contest, cand, v in reader(path):
                yield county, pct, contest.strip(), re.sub(r"\s+", " ", cand).strip(), v
    import tx_precincts   # Marion and Yamhill print the "Canvass Results Report" that Harris County, Texas does
    for county in ("Marion", "Yamhill"):
        for path in sorted((root / county).glob("*.pdf")):
            for pct, contest, cand, v in tx_precincts._canvass(path):
                yield county, pct, contest, cand, v
