"""Pennsylvania: precinct results from the counties' own files (the state publishes none until spring).
Files under raw/direct/PA/precincts/{County}/:

  Philadelphia  26_General_Totals.xlsx   sheet "Totals": a line per division ("01-01"), a column per choice headed
                                         "REPRESENTATIVE IN CONGRESS / 2ND DISTRICT / BRENDAN F BOYLE DEM"
  Montgomery    results.json             the county's certified export: precinct_results, a line per precinct,
                                         contest and candidate (total_votes)
  the SUMMARY list below  *.pdf          "Summary Results Report" by precinct: a block per precinct, its name above
                                         STATISTICS, each contest's title above "Vote For 1", "DEM Name  total ..."
  Lancaster     detail.pdf               "Detailed Results Report": the same blocks, no party before the name
  Butler        {n}.pdf                  the SUMMARY report, a file per precinct, no party before the name
  Monroe        contest_*.html           the county results site, a page per contest with a table by district
  Bucks         *.pdf                    "Statement of Votes Cast by Geography": "Precinct <name>", then each contest's
                                         title with "(Vote for 1)" and a line per choice with its votes first
  Susquehanna   *.pdf                    "Precinct Detail Report": pages per precinct, "NAME (DEM)  total ..."
  Armstrong     {n}.pdf                  "Election Summary Report", a file per precinct, the total last in the line
  Dauphin       pct_*.html               the county results site's precinct table, a page per contest

  Allegheny, Crawford, Erie, Pike   detail.xml   the same host's "detail XML" report (downloaded by hand)
  Delaware, York, Luzerne, Beaver   the county's results site on the Clarity host (clarity_local.areas)

`precincts(root)` yields (county, precinct, contest title, candidate as printed, votes).
"""
import html
import json
import re
from pathlib import Path

import clarity_local
from mo_precincts import PARTIES, _num, _summary_report, _text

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


def _no_party(path):
    """The same report with no party before the name: Lancaster ("Detailed Results Report"), Butler (a file per precinct)."""
    lines = _text(path)
    pct = contest = None
    for i, ln in enumerate(lines):
        t = ln.strip()
        if t.upper().startswith("STATISTICS"):
            pct, contest = next(x.strip() for x in reversed(lines[:i]) if x.strip()), None
        elif re.match(r"^Vote For \d+$", t):
            contest = next(x.strip() for x in reversed(lines[:i]) if x.strip())
        elif t.startswith("Total Votes Cast"):
            contest = None
        elif contest and pct:
            m = re.match(r"^(.+?)\s{2,}([\d,]+)(\s|$)", t)
            if m and not re.match(r"Write-In|SCATTERED", m[1], re.I):
                yield pct, contest, m[1], _num(m[2])


def _monroe(path):
    text = lambda h: " ".join(html.unescape(re.sub(r"<[^>]+>", " ", h)).split())  # noqa: E731
    page = Path(path).read_text(errors="replace")
    contest = text(re.search(r"<th colspan=\"3\"[^>]*>(.*?)</th>", page, re.S)[1])
    names = None
    for row in re.findall(r"<tr[^>]*>(.*?)</tr>", page[page.index("View Results by District"):], re.S):
        cells = [text(c) for c in re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", row, re.S)]
        if cells and cells[0] == "Districts":
            names = cells[1:]
        elif names and len(cells) == len(names) + 1 and cells[0] and not cells[0].upper().startswith("TOTAL"):
            for cand, v in zip(names, cells[1:]):
                if cand != "Write-in":
                    yield cells[0], contest, cand, _num(v)


def _bucks(path):
    pct = contest = None
    for ln in _text(path):
        t = ln.strip()
        if ln.startswith("All Precincts"):   # the county's own total closes the report
            return
        if ln.startswith("Precinct "):
            pct, contest = t[len("Precinct "):], None
        elif t.endswith("(Vote for 1)"):
            contest = t[:-len("(Vote for 1)")].strip()
        elif re.match(r"^(Total|Write-in)\s{2,}", t):
            contest = None
        elif contest and pct:
            m = re.match(r"^(.+?)\s{2,}([\d,]+)\s+[\d.]+%", t)
            if m:
                yield pct, contest, m[1], _num(m[2])


def _susquehanna(path):
    lines = _text(path)
    pct = contest = None
    for i, ln in enumerate(lines):
        t = ln.strip()
        if t == "Election Day Results":
            pct, contest = lines[i + 1].strip(), None
        elif t == "Vote For 1":
            contest = next(x.strip() for x in reversed(lines[:i]) if x.strip())
        elif contest and pct:
            m = re.match(r"^(.+?)\s{2,}([\d,]+)\s+[\d,]+\s+[\d,]+\s+[\d,]+$", t)
            if m and not re.search(r"\(WI\)|^(Write-in|Undervote|Overvote)$", m[1]):
                yield pct, contest, m[1], _num(m[2])


def _armstrong(path):
    text = "\n".join(_text(path))
    pct = re.search(r"Summary for: All Contests, (.+?), All Tabulators", text)[1]
    parts = re.split(r"\(Vote\s+for\s+1\)", text)
    for before, block in zip(parts, parts[1:]):
        title = []
        for x in reversed(before.split("\n")):
            if title and (not x.strip() or x.lstrip("\f").startswith("Page:")):
                break
            if x.strip():
                title.insert(0, x.strip())
        last = ""
        for ln in block.split("\n"):
            t = ln.strip()
            m = re.match(r"^(.*?)\s*\b%s\s+[\d,]+\s+[\d,]+\s+[\d,]+\s+([\d,]+)$" % PARTIES, t)
            if m:
                yield pct, " ".join(title), m[1] or last, _num(m[2])
            elif t.startswith("Total Votes"):
                break
            last = t


def _dauphin(path):
    text = lambda h: " ".join(html.unescape(re.sub(r"<[^>]+>", " ", h)).split())  # noqa: E731
    contest, names = None, []
    for row in re.findall(r"<tr[^>]*>(.*?)</tr>", Path(path).read_text(errors="replace"), re.S):
        cells = [text(c) for c in re.findall(r"<td[^>]*>(.*?)</td>", row, re.S)]
        if len(cells) == 1 and re.match(OFFICES, cells[0]):
            if contest:   # the same contest again, by municipality
                return
            contest = cells[0]
        elif len(cells) > 2 and not cells[0] and not cells[1].isdigit():
            names = cells[1:]
        elif contest and len(cells) == len(names) + 1 and cells[0] and not re.match(r"TOTAL", cells[0], re.I):
            for cand, v in zip(names, cells[1:]):
                if not cand.upper().startswith("WRITE-IN"):
                    yield cells[0], contest, cand, _num(v)


# titles a county shortens (Tioga, Snyder, Huntingdon)
TITLES = ((r"^REP\.? IN CONGRESS", "REPRESENTATIVE IN CONGRESS"), (r"^REP\.? IN GEN\.? ASSEM(BLY)?", "REPRESENTATIVE IN THE GENERAL ASSEMBLY"),
          (r"^REPRESENTATIVE (?=\d)", "REPRESENTATIVE IN THE GENERAL ASSEMBLY "), (r"^SENATOR (?=\d)", "SENATOR IN THE GENERAL ASSEMBLY "))
# names the reports print cut short or otherwise than the state, by (county, printed)
CUT = {("Lackawanna", "BRIDGET MALLOY"): "BRIDGET MALLOY KOSIEROWSKI", ("Mercer", "CHRISTOPHER A CRUMBY-"): "CHRISTOPHER A CRUMBY-FORD",
       ("Washington", "TIM O'NEAL"): "TIM ONEAL"}   # the last: the state's file writes Oneal
# counties that post the "Summary Results Report" by precinct
def _detail_xml(path):
    """Clarity's detail report: contest, choice, way of voting, precinct. Names voters wrote in follow the ballot's
    choices as choices of their own ("MIKE KELLY" again, one vote): they carry a vote or two and are checked with the certified figures."""
    import xml.etree.ElementTree as ET
    for contest in ET.parse(path).getroot().findall("Contest"):
        title = re.sub(r"\s+", " ", contest.get("text")).strip()
        title = re.sub(r"\bDIST (?=\d)", "DISTRICT ", title.replace("GONGRESS", "CONGRESS"))
        for choice in contest.findall("Choice"):
            sums = {}
            for way in choice.findall("VoteType"):
                for p in way.findall("Precinct"):
                    sums[p.get("name").strip()] = sums.get(p.get("name").strip(), 0) + int(p.get("votes"))
            if sum(sums.values()) != int(choice.get("totalVotes")):
                raise ValueError(f"{path}: {title}: {choice.get('text')}: precincts {sum(sums.values())}, printed total {choice.get('totalVotes')}")
            for name, v in sums.items():
                yield name, title, re.sub(r"\s+", " ", choice.get("text")).strip(), v


SUMMARY = ("Chester", "Berks", "Adams", "Centre", "Clearfield", "Cumberland", "Franklin", "Huntingdon", "Indiana", "Lackawanna", "Lawrence", "Lebanon", "Mercer", "Mifflin", "Northampton", "Snyder", "Tioga", "Washington")


def precincts(root):
    root = Path(root)
    for folder in sorted(root.glob("*")):   # counties on the Clarity host (Delaware, York, Luzerne, Beaver)
        if (folder / "ALL.json").exists() and (folder / "version.txt").exists():
            for pct, contest, cand, v in clarity_local.areas(folder):
                yield folder.name.replace("_", " "), pct, contest, cand, v
    for county, pattern, reader in (*((c, "detail.xml", _detail_xml) for c in ("Allegheny", "Crawford", "Erie", "Pike")), ("Philadelphia", "*.xlsx", _philadelphia), ("Montgomery", "results.json", _montgomery),
                                    ("Bucks", "*.pdf", _bucks), ("Lancaster", "detail.pdf", _no_party), ("Butler", "*.pdf", _no_party), ("Monroe", "contest_*.html", _monroe), ("Dauphin", "pct_*.html", _dauphin),
                                    ("Susquehanna", "*.pdf", _susquehanna), ("Armstrong", "*.pdf", _armstrong),
                                    *((c, "*.pdf", _summary_report) for c in SUMMARY)):
        for path in sorted((root / county).glob(pattern)):
            for pct, contest, cand, v in reader(path):
                if pct.startswith("November 3, 2026"):   # Tioga's report opens with the county's own total, which has no precinct name
                    continue
                cand = re.sub(r"\s+", " ", cand).strip()
                for short, full in TITLES:
                    contest = re.sub(short, full, contest.strip())
                yield county, pct, re.sub(r"\s+", " ", contest).strip(), CUT.get((county, cand), cand), v
