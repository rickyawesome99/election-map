"""Missouri: precinct results from the election authorities' own files (the state sells its precinct file).
Files under raw/direct/MO/local/{authority}/:

  st_louis_county  CSV.csv            one line per precinct, contest and choice ("Total Votes")
  st_charles, jackson, jefferson  Precincts_NN.csv   two title lines, then Precinct, Contest Name, Candidate Name, Votes
  boone            20261103pgn.csv    one line per precinct, a column per candidate under three heading rows
                                      (contest, "NON", "REP Scott Fitzpatrick"); the last line is the county's totals

  kansas_city, greene, johnson   "Summary (Precinct) Results Report" PDF: a block per precinct, its name above "Statistics",
                        each contest's title above "Vote For 1" and a line per choice, "REP NAME  total ..."
  st_louis_city    "Precinct Results Report" PDF: "Ward 01 Precinct 01", then per contest a "Choice  Party"
                   table whose last figure before the closing percentage is the choice's total
  clay             Results_*.xlsx     the county's results site (app.enhancedvoting.com/results/public/clay-county-mo),
                                      sheet "Precinct Results": one line per precinct, contest and choice
  platte           the county's official results are a scan (plattecountymovotes.gov/s/11032026Official_Results.pdf);
                   its five contests were read into data-entry/results_2026_scan_reads/MO/Platte.csv, every row and
                   column adding up to the printed totals. A line is a polling place of one to three precincts, as on
                   the map; a third of the vote is one county-wide ABSENTEE line, which the map build spreads
  christian        "Precinct Summary Report" PDF, two contests across: a page per precinct, its name under "ELECTION
                   RESULTS"; our contests stand in the left column, "NAME (REP)  votes  percent"
  franklin, cape_girardeau, buchanan, stone, ste_genevieve   the page of the county's results site (livevoterturnout.com/ENR/{county}moenr), saved as
                   index.html: "Precinct: X - Contest: Y" and a table of candidates. Franklin's page is the count
                   before certification, 0.2% short of the state's canvass; the others equal it
  st_francois      "Statement of Votes Cast" PDF: per contest a table, each precinct with a Normal and an Absentee line
  cass, scott      "Statement of Votes Cast" PDF: per contest a table, a line per precinct; Cass's follows its summary
  webster          one table: a line per candidate, a column per precinct, blank where the contest was not on the ballot
  jasper           "Statement of Votes Cast" PDF: a contest's first candidates are on its pages with a "Times Cast"
                   column, the others on the pages after them
  lawrence, butler the official statement of votes cast is a scan (Lawrence: lawrencecountymo.org/elections; Butler:
                   butlercountymo.com, official-results-november-3-2026-general-election.pdf); read like Platte's
  lafayette        "Election Summary Report" PDF, one per polling place (lafayettecountymo.gov, 11/3/26 General Election
                   Results, marked official), with one each for absentee and provisional; they add up to the certified count
  ray              the county's results site (livevoterturnout.com/ENR/raymoenr/23), a page like Franklin's: its eight polling
                   places without the absentee count, which the map build adds from the certified county figure
  callaway         "Precinct Summary Report" scans, one per polling place and one for absentee (callawaycountyclerk.com,
                   ?p=21179), of election night: 41 ballots short of the official count of 6 November; read like Platte's

The names of columns printed sideways or over several lines are given in COLUMNS, in the printed order; the state's
certified figures for the county confirm it. MAP_NAMES holds the 2024 map's name where a county prints another one.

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


PARTIES = r"(?:REP|DEM|LIB|GRN|CST|IND|INT|NON|KEY|FWD|ASP)"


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
                # Kansas City's column cuts one name in two; the surname stands on the next line
                yield pct, contest, "RANDALL (RANDY) LANGKRAEHR" if m[1] == "RANDALL (RANDY)" else m[1], _num(m[2])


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


CLAY_MAP = {"GALLATIN": "GAL", "CHOUTEAU": "CHOU", "PLATTE": "PL", "LIBERTY": "LIB", "FISHING RIVER": "FR", "KEARNEY": "KRY", "WASHINGTON": "WASH"}
PLATTE_MAP = {"01": "RIVERSIDE/NORTHMOOR", "04": "HOUSTON LAKE/SOUTHEAST", "07": "PLATTE HILLS/HAMPTON EAST", "08": "PLATTE WOODS/PARK HILL",
              "16": "BEVERLY/TRACY/SETTLES STATION", "18": "WESTON ET AL", "23": "NEW MARKET/DEARBORN", "25": "EDGERTON/26 RIDGELY",
              "29": "HOOVER/SHILOH", "30": "FERRELVIEW/MID-CONTINENT/LINKVILLE"}


def _clay(path):
    """The map numbers the county's precincts in the order the workbook lists them and shortens the township:
    "21 GALLATIN 01" is "(01) 21 GAL 01", "FISHING RIVER 02" is "(56) FR  02"."""
    import openpyxl
    rows = openpyxl.load_workbook(path, read_only=True)["Precinct Results"].iter_rows(values_only=True)
    if next(rows)[:7] != ("Precinct", "Office Name", "Contest ID", "Ballot Name", "Choice ID", "Party", "Total"):
        raise ValueError(f"{path}: headings changed")
    order = {}
    for r in rows:
        if not r[0]:
            continue
        n = order.setdefault(r[0], len(order) + 1)
        if r[3].strip() in ("Ballots Cast", "Over Votes", "Under Votes", "Write-in"):
            continue
        m = re.fullmatch(r"(21 )?(%s) (\d\d)" % "|".join(CLAY_MAP), r[0].strip())
        gap = "  " if n in (56, 57) else " "   # the map writes "FR  02" and "FR  03" with two blanks
        yield f"({n:02d}) {m[1] or ''}{CLAY_MAP[m[2]]}{gap}{m[3]}", r[1], r[3], _num(r[6])
    if len(order) != 82:
        raise ValueError(f"{path}: {len(order)} precincts, not 82")


def _scan(path):
    """A scan's figures read by eye; Platte's lines get the map's names, the others are entered under them."""
    for r in csv.DictReader(open(path, encoding="utf-8")):
        if r["candidate"] != "Write-in":
            yield (PLATTE_MAP.get(r["precinct"][:2]) if path.stem == "Platte" else None) or r["precinct"].upper(), r["contest"], r["candidate"], int(r["votes"])


def _two_column(path):
    lines = subprocess.run(["pdftotext", "-layout", "-x", "0", "-y", "0", "-W", "310", "-H", "800", str(path), "-"], capture_output=True, text=True, check=True).stdout.split("\n")
    whole = _text(path)
    names = [next(re.sub(r"\s+Page \d.*$", "", x.strip()) for x in whole[i + 1:] if x.strip() and not x.strip().startswith("Page"))
             for i, x in enumerate(whole) if x.strip() == "ELECTION RESULTS"]
    pages = "\n".join(lines).split("\f")[:len(names)]
    for name, page in zip(names, pages):
        contest = None
        for ln in page.split("\n"):
            t = ln.strip()
            if re.match(r"^(US|STATE) (REPRESENTATIVE|SENATOR) DISTRICT \d+$", t):
                contest = t
            elif re.match(r"^[A-Z .]+(JUDGE|AMENDMENT|COMMISSIONER|CLERK|AUDITOR)\b", t) and "(" not in t:
                contest = None
            m = contest and re.match(r"^(.+?) \((?:REP|DEM|LIB|GRN|CST|IND)\)\s+([\d,]+)\s", t + " ")
            if m:
                yield name, contest, m[1], _num(m[2])


def _live_page(path):
    import html
    text = open(path, encoding="utf-8").read()
    parts = re.split(r'class="sr-only">Precinct: ([^<]+?) - Contest: ([^<]+)</span>', text)
    for pct, contest, body in zip(parts[1::3], parts[2::3], parts[3::3]):
        for cand, v in re.findall(r'<td dc="true"[^>]*><span[^>]*>([^<]*)</span>.*?<td dv="true"[^>]*>([\d,]+)</td>', body, re.S):
            yield html.unescape(pct).strip(), html.unescape(contest), re.sub(r"\s*\([^)]*PARTY\)$", "", html.unescape(cand)), _num(v)


def _polling_place(path):
    """One "Election Summary Report" per polling place; the place is named in the "Summary for:" lines. The countywide
    summary among them is not a place: precincts() leaves it out and it is the check."""
    text = subprocess.run(["pdftotext", "-layout", str(path), "-"], capture_output=True, text=True, check=True).stdout
    pct = re.search(r"Summary for: All Contests, All Districts, (.+?),\s+All\s+Tabulators", text, re.S)
    pct = re.sub(r"\s+", " ", pct[1]) if pct else Path(path).stem.upper()
    contest, votes, writein = None, 0, 0
    for ln in text.split("\n"):
        t = ln.strip()
        m = re.match(r"^(?:United States (Representative) in Congress|State (Representative|Senator)) (\d+)\w\w District \(Vote for", t)
        if m:
            contest, votes = f"{'US REPRESENTATIVE' if m[1] else 'STATE ' + m[2].upper()} DISTRICT {m[3]}", 0
            writein = 0
        elif re.search(r"\(Vote for\s+\d+\)", t):
            contest = None
        elif contest and (m := re.match(r"^(.+?)(?:\s{2,}(?:REP|DEM|LIB|IND|CON|GRN))?\s{2,}([\d,]+)\s+[\d.]+%$", t)) and m[1] != "Times Cast":
            if m[1] == "Write-in":
                writein = _num(m[2])   # "Total Votes" counts only those for a declared candidate
            else:
                votes += _num(m[2])
                yield pct, contest, m[1], _num(m[2])
        elif contest and (m := re.match(r"^Total Votes\s+([\d,]+)$", t)):
            if not votes <= _num(m[1]) <= votes + writein:
                raise ValueError(f"{path}: {contest}: lines {votes}, Total Votes {m[1]}")
            contest = None


COLUMNS = {
    "St. Francois": {"US REPRESENTATIVE DISTRICT 8": ["Jason T. Smith", "Chris Reichard", "Rebecca Sharpe Lombard"],
                     "STATE REPRESENTATIVE DISTRICT 116": ["Jason Green", "Whitney Wisker-Brooks"],
                     "STATE REPRESENTATIVE DISTRICT 117": ["Becky Laubinger", "Eli Flowers"]},
    "Jasper": {"US REPRESENTATIVE DISTRICT 7": ["Eric W. Burlison", "Missi Hesketh", "Kevin Craig"],
               "STATE REPRESENTATIVE DISTRICT 127": ["Brenden J. Kelley", "Marvin Manring", "Racheal Martin"],
               "STATE REPRESENTATIVE DISTRICT 161": ["Louise Secker", "Aaron Joseph Metzger"],
               "STATE REPRESENTATIVE DISTRICT 162": ["Roger Koch"],
               "STATE REPRESENTATIVE DISTRICT 163": ["Cathy Jo Loy", "Brenna Barksdale"],
               "STATE SENATOR DISTRICT 32": ["Jill Carter", "Imma J Curl"]},
    "Cass": {"US REPRESENTATIVE DISTRICT 4": ["Mark Alford", "Jordan Herrera", "Thomas Holbrook", "Write-in"],
             "STATE REPRESENTATIVE DISTRICT 55": ["William Irwin", "Jon Pennell"],
             "STATE REPRESENTATIVE DISTRICT 56": ["Steve Baker", "Staci Czar"],
             "STATE REPRESENTATIVE DISTRICT 62": ["Sherri Gallick", "Liz Davenport"]},
    "Scott": {"US REPRESENTATIVE DISTRICT 8": ["Jason T. Smith", "Chris Reichard", "Rebecca Sharpe Lombard", "Write-in"],
              "STATE REPRESENTATIVE DISTRICT 148": ["David A. Dolan", "Casey Carlisle", "Write-in"]},
}


def _normal_absentee(path):
    contest = pct = None
    for ln in _text(path):
        t = ln.strip()
        m = re.search(r"Turnout\s{2,}(\S.*)$", ln)
        if m and not re.search(r"Blank|Voters", ln):
            contest = m[1].strip()
        names = COLUMNS["St. Francois"].get(contest)
        if re.match(r"^(US|STATE) (REPRESENTATIVE|SENATOR)", contest or "") and not names:
            raise ValueError(f"{path}: no columns given for {contest}")
        if not names:
            continue
        m = re.match(r"^(Normal|Absentee|Total)\s+\d", t)
        if not m:
            if re.match(r"^\s{0,4}[A-Z][A-Z0-9 .]+$|^\s{0,4}Total$", ln):
                pct = t
            continue
        nums = [_num(x) for x in t.split()[1:] if x != "-" and not x.endswith("%")]   # registered, ballots, blank, registered, total, candidates, over, under
        if len(nums) != 7 + len(names) or sum(nums[5:-2]) != nums[4]:
            raise ValueError(f"{path}: {contest}, {pct}: {ln}")
        if pct != "Total":
            for cand, v in zip(names, nums[5:-2]):
                yield pct, contest, cand, v


def _one_line(county):
    def read(path):
        for page in "\n".join(_text(path)).split("\f"):
            m = re.search(r"((?:US|STATE) (?:REPRESENTATIVE|SENATOR) DISTRICT \d+)$", page, re.M)
            if "Statement of Votes Cast" not in page or not m:
                continue
            names = COLUMNS[county].get(m[1])
            if not names:
                raise ValueError(f"{path}: no columns given for {m[1]}")
            sums, foot = [0] * len(names), None
            for ln in page.split("\f")[0].split("\n"):
                r = re.match(r"^\s{0,4}(\S.*?)\s{3,}((?:[\d,.%-]+\s*)+)$", ln)
                if not r:
                    continue
                nums = [_num(x) for x in r[2].split() if x != "-" and not x.endswith("%")]
                votes, total = nums[-len(names):], nums[-len(names) - 1]
                if sum(votes) != total:
                    raise ValueError(f"{path}: {m[1]}: {ln}")
                if r[1] == "Total":
                    foot = votes
                    continue
                sums = [a + b for a, b in zip(sums, votes)]
                for cand, v in zip(names, votes):
                    if cand != "Write-in":
                        yield r[1], m[1], cand, v
            if sums != foot:
                raise ValueError(f"{path}: {m[1]}: lines {sums}, Total {foot}")
    return read


WEBSTER = ["ABSENTEE", "BENTON", "DIGGINS", "FINLEY/HAZELWOOD", "FORDLAND", "HIGH PRAIRIE", "HUBBLE", "JACKSON", "MARSHFIELD EAST/OSAGE",
           "MARSHFIELD WEST/NORTHVIEW", "NIANGUA/UNION", "WASHINGTON/GRANT", "TOTAL"]


def _webster(path):
    """Read by word position: a figure belongs to the column whose "Total Number Voting" figure it stands under."""
    html = subprocess.run(["pdftotext", "-bbox", str(path), "-"], capture_output=True, text=True, check=True).stdout
    centres = contest = None
    for page in html.split("<page ")[1:]:
        words = sorted((float(y), float(x0), float(x1), w) for x0, y, x1, w in re.findall(r'<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="[\d.]+">([^<]*)</word>', page))
        lines = []
        for y, x0, x1, w in words:
            if not lines or y - lines[-1][0] > 4:
                lines.append((y, []))
            lines[-1][1].append((x0, x1, w))
        for _, ws in lines:
            ws.sort()
            t = " ".join(w for _, _, w in ws)
            if t.startswith("Total Number Voting"):
                centres = [(x0 + x1) / 2 for x0, x1, w in ws if w.isdigit()]
                if len(centres) != len(WEBSTER):
                    raise ValueError(f"{path}: {len(centres)} columns")
            elif re.match(r"^(UNITED STATES|STATE) (REPRESENTATIVE|SENATOR), DISTRICT \d+$", t):
                contest = t
            elif contest and (m := re.match(r"^([^\d]*?) \((?:REP|DEM|LIB|IND|GRN|CST)\) [\d, ]+ \d+%$", t)):
                got = {}
                for x0, x1, w in ws:
                    if re.fullmatch(r"[\d,]+", w):
                        col = min(range(len(centres)), key=lambda i: abs(centres[i] - (x0 + x1) / 2))
                        if col in got:
                            raise ValueError(f"{path}: two figures in one column: {t}")
                        got[col] = _num(w)
                if sum(v for c, v in got.items() if c < len(centres) - 1) != got[len(centres) - 1]:
                    raise ValueError(f"{path}: {contest}: {t}")
                for col, v in got.items():
                    if col < len(centres) - 1:
                        yield WEBSTER[col], contest, m[1], v
            elif not t.startswith("(Write-In)") and re.match(r"^[A-Z]", t):
                contest = None


def _sideways(path):
    pages = "\n".join(_text(path)).split("\f")
    known = {re.split(r"\s{2,}", ln.strip())[0] for p in pages[:2] for ln in p.split("\n") if re.search(r"\S\s{2,}[\d,]+\s{2,}[\d,]+\s{2,}[\d.]+%$", ln)} | {"Absentee", "Central Poll", "Provisional", "Federal"}
    known = {k for k in known if "Total" not in k}
    contest, lead = None, 0
    for p in pages[2:]:
        title = re.search(r"^(.*)\(Vote for \d+\)", p, re.M)
        if title:
            m = re.match(r"(United States|State) (Representative|Senator) (?:in Congress )?(\d+)\w\w District", title[1])
            contest = f"{'US' if m[1] != 'State' else 'STATE'} {m[2].upper()} DISTRICT {m[3]}" if m else None
        if not contest:
            continue
        names = COLUMNS["Jasper"].get(contest)
        if not names:
            raise ValueError(f"{path}: no columns given for {contest}")
        tags = len(re.findall(r"\((?:REP|DEM|LIB|IND|GRN|CST)\)", p))
        opening = "Times Cast" in p          # ballots cast and registered voters, then the precinct again and the first candidates
        if opening:
            lead = tags
        for ln in p.split("\n"):
            t = ln.strip()
            label = max((x for x in known if t.startswith(x + " ")), key=len, default=None)
            if label:
                rest = t[len(label):].split(label, 1)[1] if opening else t[len(label):]
                nums = [_num(x) for x in rest.split() if not x.endswith("%")]
                for cand, v in zip(names[0 if opening else lead:][:tags], nums):
                    yield label, contest, cand, v


MAP_NAMES = {
    "Lafayette": {"Concordia & Aullville": "AULLVILLE-CONCORDIA", "Lexington 1, 2, 3, 4": "LEXINGTON 1,2,3,4", "S. Odessa/Lake Lafayette": "S. ODESSA/ LAKE LAFAYETTE"},
    "Ray": {"LAWSON/ELMIRA": "LAWSON", "WOOD HEIGHTS/ELKHORN/EXCELSIOR/HOMESTEAD VILLAGE": "WOOD HEIGHTS"},
    "Cass": {"1 SHERMAN, 2 DAYTON, 3 GC, 15": "1/2/3/15/17 GC", "4 AUSTIN / 5 ARCHIE / 6 EVERTT": "4/5/6 ARCHIE", "7 DREXEL": "07 DREXEL", "8 W DOLAN / 9 DOLAN": "8/9 FREEMAN",
             "16 E LYNNE / 18 GUNN CITY": "16/18 EL/GC", "21 PLEASANT HILL": "21 PLEASANT HILL EAST", "25 W PECULIAR RURAL": "25 WEST PECULIAR RURAL",
             "26 W PECULIAR CITY": "26 WEST PECULIAR CITY", "36 MT. PLEASANT RURAL": "36 MT PLEASANT RURAL", "34 RAYMORE WARD 3/4": "34 RAYMORE-WARDS 3 & 4",
             **{f"{n} RAYMORE WARD {w}": f"{n} RAYMORE-WARD {w}" for n, w in ((31, 3), (32, 2), (33, 2), (35, 4))}, "47 RAYMORE W1": "47 RAYMORE-WARD 1",
             **{f"{n} BELTON W{w}": f"{n} BELTON-WARD {w}" for n, w in ((38, 1), (39, 1), (40, 2), (41, 2), (42, 3), (43, 3), (44, 4), (45, 4))}},
    # Jefferson's 51 polling places stand in the same order as the map's; five of them moved to another building
    "Jefferson": {"22 BIG RIVER VFW POST 5331": "BIG RIVER VFW POST 5331", "24 FAITH COMMUNITY CHURCH": "TRANSFORMATION METHODIST CHURCH",
                  "35 AMERICAN LEGION POST 283": "AMERICAN LEGION POST 283", "37 FOX C-6 SERVICE CENTER": "FOX C6 SERVICE CTR", "38 ENCOUNTER CHURCH": "ST. JOHN'S LUTHERN CHURCH",
                  "39 ARNOLD VFW 2593": "ARNOLD VFW 2593", "45 WINDSOR INTERMEDIATE SCHOOL - NORTH GYM": "WINDSOR INTERMEDIATE SCHOOL",
                  "54 HERCULANEUM AMVETS POST 42": "HERCULANEUM AMVETS POST 42", "55 CRYSTAL CITY HIGH SCHOOL": "MISSISSIPPI RIVER EAGLES", "65 PACIFIC FIREHOUSE 3": "PACIFIC FIREHOUSE3",
                  "69 HIGH RIDGE ELEMENTARY SCHOOL": "NEW HOPE FELLOWSHIP", "74 SALINE VALLEY FIREHOUSE 1": "SALINE VALLEY FIREHOUSE #1", "81 JOURNEY COMMUNITY": "LIBERTY FELLOWSHIP CHURCH",
                  "88 REDEEMER LUTHERAN CHURCH": "REDEEMER LUTHERN CHURCH"},
    "Scott": {"SIKESTON WARD 1": "WARD 1-TRINITY GOSPEL CHURCH", "SIKESTON WARD 2": "WARD 2-1ST CHRISTIAN", "SIKESTON WARD 3": "WARD 3-1ST ASSEMBLY OF GOD",
              "SIKESTON WARD 4": "WARD 4-CBC FAMILY LIFE OUTREACH"},
    "Christian": {"1. E. BENTON/3. BRUNER": "E. BENTON/BRUNER", "10. SOUTH GALLOWAY": "S GALLOWAY", "13. LINCOLN #1": "LINCOLN 1", "15. NORTH LINN": "N LINN",
                  "17. McCRAKEN": "MCCRACKEN", "19. UNION CHAPEL 1B": "UNION CHAPEL 1B- INSIDE CITY", "2. W. BENTON/14. LINDEN": "W. BENTON/LINDEN",
                  "20. POLK": "POLK", "21. UNION CHAPEL 1A": "UNION CHAPEL 1A- INSIDE CITY", "23. GARDEN GROVE": "GARDEN GROVE", "24. NORTHVIEW A": "NORTHVIEW A",
                  "26. SPARTA": "SPARTA", "28. ROSEDALE 2": "ROSEDALE 2 - OUTSIDE CITY", "29. NORTHVIEW B": "NORTHVIEW B", "30. ROSEDALE 1": "ROSEDALE 1",
                  "31. UNION CHAPEL 2": "UNION CHAPEL 2", "32. CASSIDY #2": "CASSIDY 2", "33. LINCOLN #2": "LINCOLN 2", "34. WEST FINELY 2": "WEST FINLEY 2- OUTSIDE CITY",
                  "35. NORTHVIEW C": "NORTHVIEW C", "4. CHADWICK 11. GARR 12. LH 16. SL 18. OF 25.SEN": "CHADWICK/GARR./LH./SL/OF.SEN.", "5. RIVERSIDE": "RIVERSIDE",
                  "6. CASSIDY 1": "CASSIDY 1", "7. WEST FINELY 1": "WEST FINLEY 1- INSIDE CITY", "8. EAST FINLEY": "EAST FINLEY", "9. NORTH GALLOWAY": "N GALLOWAY"},
    "Franklin": {"GERALD 1,2, OT": "GERALD", "NEW HAVEN 1,2": "NEW HAVEN 1 & 2", "PACIFIC 1, 2": "PACIFIC 1 & 2", "PACIFIC 3, OT": "PACIFIC 3 & OT",
                 "SULLIVAN 1, 2, 3": "SULLIVAN 1, 2, & 3", "UNION WARD 4 - PRAIRIE DELL": "UNION WARD 4 & PRAIRIE DELL", "WASH WARD 1/SP": "WASHINGTON 1/SOUTH POINT",
                 "WASHINGTON WARD 2": "WASHINGTON WARD 2/WA", "WASHINGTON WARD 3": "WASHINGTON WARD 3/WA", "WASHINGTON WARD 4": "WASHINGTON WARD 4/WA",
                 "ZIEGENMEYER": "ZIEGENMEYER/SJ"},
    "Cape Girardeau": {**{x: x + " PRECINCT" for x in ("BROWN OWL", "BURFORDVILLE", "BYRD 1", "BYRD 2", "CAMPSTER", "DELTA", "FRIEDHEIM", "FRUITLAND", "GORDONVILLE", "HANOVER",
                       "MILLERSVILLE", "NELL HOLCOMB", "NEW WELLS", "OAK RIDGE", "POCAHONTAS", "WHITEWATER")}, "BYRD 5 AND 6": "BYRD 5 & 6"},
    "Buchanan": {"3-ST JOSEPH VISITORS BUREAU": "ST JOSEPH VISITORS BUREAU", "4-BROOKDALE": "BROOKDALE STUDENT MINISTRY", "5-PONY EXPRESS": "PONY EXPRESS MUSEUM",
                 "6-COPELAND": "COPELAND BAPTIST CHURCH", "7-HUFFMAN": "HUFFMAN UNITED METHODIST CHURCH", "8-THE EVOLUTION": "THE EVOLUTION UNITED METHODIST CHURCH",
                 "9-THE KEYS": "THE KEYS CHRISTIAN FELLOWSHIP", "10-FAITH UNITED": "FAITH UNITED CHURCH", "11-ASHLAND UNITED": "ASHLAND UNITED METHODIST CHURCH",
                 "12-WESLEY UNITED": "WESLEY UNITED METHODIST CHURCH", "13-KNIGHTS OF COLUMBUS": "KNIGHTS OF COLUMBUS HALL", "14-MO NATIONAL GUARD": "MISSOURI NATIONAL GUARD",
                 "15-CENTRAL CHRISTIAN": "CENTRAL CHRISTIAN CHURCH", "16-AGENCY": "AGENCY METHODIST CHURCH", "17-DEKALB": "DEKALB COMMUNITY CENTER",
                 "18-WILLOWBROOK": "WILLOWBROOK COMMUNITY CENTER", "19-FAUCETT": "FAUCETT LIONS CLUB", "20-ST JOSEPH CATHOLIC": "ST JOSEPH CATHOLIC CHURCH",
                 "21-FRAZIER": "FRAZIER BAPTIST CHURCH", "22-RUSHVILLE": "RUSHVILLE MASONIC LODGE", "23-GRACE": "GRACE CALVARY CHAPEL",
                 "1-REMINGTON NATURE CENTER": "ST PETER LUTHERAN CHURCH"},   # the one precinct whose polling place changed since 2024
    "Johnson": {"Centerview / Columbus": "CENTERVIEW/COLUMBUS", "Knob Noster / Lowland": "KNOBNOSTER/LOWLAND", "N&SHolden/Kingsville/Rose Hill": "N&S HOLDEN/KINGSVILLE/ROSE HILL",
                "Post Oak / Jefferson": "POST OAK/JEFFERSON", "WBG SE-2 / WBG NE": "WBG SE-2/WBG NE", "WBG SW / WBG NW": "WBG SW/WBG NW",
                "Warrensburg SE-1/ Montserrat": "WBG SE-1/MONTSERRAT", "Liberty Baptist Church": "HAZEL HILL/SIMPSON"},   # the last is printed by its polling place
    "Jasper": {"Carl Junction WD.1/WD.2": "CARL JUNCTION-WD.1/WD.2", "Carl Junction WD.3/WD.4": "CARL JUNCTION-WD.3/WD.4", "Jackson East": "JACKSON-EAST",
               "Jackson West": "JACKSON-WEST", "Madison North": "MADISON-NORTH", "Madison South": "MADISION-SOUTH", "Sarcoxie 1/2/LaRussell": "SARCOXIE-1/2/LARUSSELL",
               **{f"Joplin {x}": f"JOPLIN-{x}" for x in ("1/8", "2/3", "5/7", "10/11", "12/14", "16/18", "22/24")}, "Joplin 15/Central City": "JOPLIN-15/CENTRAL CITY"},
}


PDFS = {"johnson": ("Johnson", _summary_report), "kansas_city": ("Jackson", _summary_report), "greene": ("Greene", _summary_report), "st_louis_city": ("St. Louis City", _ward_report)}


def precincts(root):
    scans = Path(root).parents[4] / "results_2026_scan_reads" / "MO"
    for county, reader, paths in (("Clay", _clay, sorted((Path(root) / "clay").glob("*.xlsx"))), *((p.stem, _scan, [p]) for p in sorted(scans.glob("*.csv"))),
                                  ("Christian", _two_column, sorted((Path(root) / "christian").glob("*.pdf"))),
                                  ("Franklin", _live_page, sorted((Path(root) / "franklin").glob("*.html"))),
                                  ("Cape Girardeau", _live_page, sorted((Path(root) / "cape_girardeau").glob("*.html"))),
                                  ("Buchanan", _live_page, sorted((Path(root) / "buchanan").glob("*.html"))),
                                  ("Stone", _live_page, sorted((Path(root) / "stone").glob("*.html"))),
                                  ("Ste. Genevieve", _live_page, sorted((Path(root) / "ste_genevieve").glob("*.html"))),
                                  ("Ray", _live_page, sorted((Path(root) / "ray").glob("*.html"))),
                                  ("Lafayette", _polling_place, sorted(p for p in (Path(root) / "lafayette").glob("*.pdf") if p.stem != "Countywide_Summary")),
                                  ("St. Francois", _normal_absentee, sorted((Path(root) / "st_francois").glob("*.pdf"))),
                                  ("Cass", _one_line("Cass"), sorted((Path(root) / "cass").glob("*.pdf"))),
                                  ("Scott", _one_line("Scott"), sorted((Path(root) / "scott").glob("*.pdf"))),
                                  ("Webster", _webster, sorted((Path(root) / "webster").glob("*.pdf"))),
                                  ("Jasper", _sideways, sorted((Path(root) / "jasper").glob("*.pdf")))):
        for path in paths:
            for pct, contest, cand, v in reader(path):
                yield county, MAP_NAMES.get(county, {}).get(pct, pct), re.sub(r"\s+", " ", contest).strip(), re.sub(r"\s+", " ", cand).strip(), v
    for folder, (county, reader) in PDFS.items():
        for path in sorted((Path(root) / folder).glob("*.pdf")):
            for pct, contest, cand, v in reader(path):
                yield county, ("KC " + pct if folder == "kansas_city" else MAP_NAMES.get(county, {}).get(pct, pct)), re.sub(r"\s+", " ", contest).strip(), re.sub(r"\s+", " ", cand).strip(), v
    for folder, county in COUNTY.items():
        d = Path(root) / folder
        for path in sorted(d.glob("*.csv")):
            reader = _long if folder == "st_louis_county" else _wide if folder == "boone" else _three
            for pct, contest, cand, v in reader(path):
                yield county, MAP_NAMES.get(county, {}).get(pct, pct), re.sub(r"\s+", " ", contest).strip(), re.sub(r"\s+", " ", cand).strip(), v
