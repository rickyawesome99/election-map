"""Regular legislative races by county from a state's own county canvass (2026-12-29).

Reads   data-entry/state-leg-county-state-files/raw/{ST}/...     (the state documents, kept as fetched)
        data/standard/races/{year}.csv, totals/{year}.csv, places/counties.csv
Writes  data-entry/state-leg-county-state-files/{ST}-{year}.csv  race_id, round, county_fips, candidate, slot, votes, source
        data-entry/state-leg-county-state-files/report.csv       state, year, races, taken, not_taken

The county step reads these before the own-precinct sums (data-entry/state-leg-county-own-precincts/), so a
race held here is the state's county figure. A race is taken only when every column of its table can be put on
its candidate by its total (the column's "TOTAL VOTES" equals exactly one candidate's certified figure), every
Democratic and Republican candidate has a column, and every county is on the standard's list. A column that
fits no line of the race (a candidate the race's total does not hold) is left out.

Texas: the Secretary of State's County by County Canvass Report of each November general election
(results.texas-election.com/static/data/Reports/{election id}/CountybyCountyCanvassReport.pdf; 2020 = 44144,
2022 = 47009, 2024 = 49664), read with pdftotext -layout; for 2012 to 2018 the County Race Summary page of each
of the 254 counties on the older site (texas_old below).

Washington: the Secretary of State's county export of each November general election
(results.vote.wa.gov/results/{yyyymmdd}/export/{yyyymmdd}_AllCounties.csv), kept under raw/WA/. A house
district's two positions are two races (one race in 2024, as the standard holds it).

Idaho: the Secretary of State's legislative-by-county abstracts (idaho below). Indiana: the Secretary of
State's results archive, by county (indiana below).

Maine: the Secretary of State's tabulations by municipality (maine below; statewide overseas ballots divided in
proportion where a district spans counties, marked estimated). South Carolina: the results site's detail XML.

New Mexico 2024: the results site's legislative export by county (new_mexico below).

New Jersey: the Division of Elections' district PDFs (new_jersey below).

Alabama 2018: the Secretary of State's precinct workbooks, one per county (alabama below).

Massachusetts: one CSV per race from the Secretary of the Commonwealth's election statistics site, by town
(massachusetts below); only the races no precinct table gave.

New Hampshire state house: every district lies inside one county, named by the district's code (BE = Belknap),
so each line's county figure is its certified figure; no document is read.

  python3 scripts/build-state-leg-county-state-files.py            # report only
  python3 scripts/build-state-leg-county-state-files.py --write
"""
import collections
import glob
import io
import json
import csv
import os
import re
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# STANDARD_DIR=.standard-work/build reads a staged build's races and totals (after a totals change that is not yet accepted)
STD = os.environ.get("STANDARD_DIR") or os.path.join(ROOT, "data", "standard")
OUT = os.path.join(ROOT, "data-entry", "state-leg-county-state-files")
WASHINGTON = {2012: "20121106", 2014: "20141104", 2016: "20161108", 2018: "20181106", 2020: "20201103", 2022: "20221108", 2024: "20241105"}
TEXAS = {2020: "2020-11-03 general - County by County Canvass Report.pdf", 2022: "2022-11-08 general - County by County Canvass Report.pdf", 2024: "2024-11-05 general - County by County Canvass Report.pdf"}


def _n(s):
    return int(s.replace(",", ""))


def texas_tables(year):
    """race_id -> (columns' totals, {county name as printed: [votes per column]})"""
    text = subprocess.run(["pdftotext", "-layout", os.path.join(OUT, "raw", "TX", TEXAS[year]), "-"], capture_output=True, text=True, check=True).stdout
    tables, rid = {}, None
    for line in text.splitlines():
        m = re.match(r"\s*STATE (REPRESENTATIVE|SENATOR),? DISTRICT (\d+)\s*$", line)
        if m:
            rid = f"{year}-TX-state_{'house' if m.group(1) == 'REPRESENTATIVE' else 'senate'}-{m.group(2)}"
            tables.setdefault(rid, [None, {}])
            continue
        m = re.match(r"\s*([A-Z][A-Z .'-]*?)\s+((?:[\d,]+\s+)+)([\d,]+)\s*$", line)
        if not m:
            # any other heading in capitals ends the race's table (a page's repeated title lines do not)
            if rid and re.match(r"\s*[A-Z][A-Z ,.'&/()-]+\d*\s*(- UNEXPIRED TERM)?\s*$", line) and not re.search(r"Texas|County by County|GENERAL ELECTION", line) and len(line.strip()) > 12 and "[" not in line and not tables[rid][0] is None:
                rid = None
            continue
        if rid is None:
            continue
        votes = [_n(x) for x in m.group(2).split()]
        if sum(votes) != _n(m.group(3)):
            continue
        if m.group(1).strip() == "TOTAL VOTES":
            tables[rid][0] = votes
            rid = None  # the table is closed by its total line
        else:
            tables[rid][1][m.group(1).strip()] = votes
    return tables


TEXAS_OLD = {2012: "164", 2014: "175", 2016: "319", 2018: "331"}


def texas_old(year, county_id):
    """2012 to 2018: the Secretary of State's County Race Summary page of each county
    (elections.sos.state.tx.us/elchist{election}_county{1..254}.htm), kept under raw/TX/{year}/."""
    import glob
    import html
    out = collections.defaultdict(lambda: collections.defaultdict(collections.Counter))
    for path in sorted(glob.glob(os.path.join(OUT, "raw", "TX", str(year), "elchist*_county*.htm"))):
        cells = [html.unescape(c).strip() for c in re.sub(r"<[^>]*>", "|", open(path, encoding="utf-8", errors="replace").read()).split("|")]
        cells = [c for c in cells if c]
        i = cells.index("County Race Summary")
        county = county_id(cells[i - 1]) or cells[i - 1]
        rid, k = None, i
        while k < len(cells):
            m = re.match(r"State (Representative|Senator),? District (\d+)( -)?$", cells[k])
            if m:
                rid = f"{year}-TX-state_{'house' if m.group(1) == 'Representative' else 'senate'}-{m.group(2)}"
            elif cells[k] == "Race Total" or cells[k].startswith("---"):
                rid = None
            elif rid and k + 2 < len(cells) and re.fullmatch(r"[\d,]+", cells[k + 2]) and not re.fullmatch(r"[\d,.%]+", cells[k]):
                out[rid][county][re.sub(r"\(I\)$", "", cells[k]).strip().upper() + " " + cells[k + 1]] += _n(cells[k + 2])
                k += 2
            k += 1
    return out


def texas(year, county_id):
    """race_id -> county id -> {column: votes}"""
    if year in TEXAS_OLD:
        return texas_old(year, county_id)
    out = {}
    for rid, (totals, rows) in texas_tables(year).items():
        if not totals or not rows or any(sum(v[i] for v in rows.values()) != totals[i] for i in range(len(totals))):
            continue
        out[rid] = {county_id(name) or name: {i: x for i, x in enumerate(v)} for name, v in rows.items()}
    return out


def washington(year, county_id):
    out = collections.defaultdict(lambda: collections.defaultdict(collections.Counter))
    import glob
    path = glob.glob(os.path.join(OUT, "raw", "WA", f"{WASHINGTON[year]}_AllCounties*.csv"))[0]
    for r in csv.DictReader(open(path, encoding="utf-8-sig")):
        m = re.match(r"Legislative District (?:No\. )?(\d+),? ?-? ?(State Senator|(?:State )?Representative,? Pos(?:ition|\.)? (?:No\. )?(\d))", r["Race"], re.I)
        if not m:
            continue
        if "senator" in m.group(2).lower():
            rid = f"{year}-WA-state_senate-{m.group(1)}"
        else:
            rid = f"{year}-WA-state_house-{m.group(1)}" + ("" if year >= 2024 else f"-post{m.group(3)}")
        out[rid][county_id(r["County"]) or r["County"]][r["Candidate"].strip().upper()] += int(r["Votes"])
    return out


NH_HOUSE_COUNTY = {"BE": "33001", "CA": "33003", "CH": "33005", "CO": "33007", "GR": "33009", "HI": "33011", "ME": "33013", "RO": "33015", "ST": "33017", "SU": "33019"}
MASSACHUSETTS = {y: None for y in range(2012, 2024, 2)}
_MA_TOWNS = {}


def massachusetts(year, county_id):
    """The Secretary of the Commonwealth's election statistics site (electionstats.state.ma.us), one CSV per race by
    city or town and precinct, kept under raw/MA/{race id}.csv (index.csv names each file's election id). A town's
    county is read from the standard's precinct tables, whose precinct ids carry both."""
    import glob
    import pandas as pd
    if not _MA_TOWNS:
        for path in glob.glob(os.path.join(STD, "precinct", "*", "MA.parquet")):
            for place in pd.read_parquet(path, columns=["place_id"]).place_id.astype(str).unique():
                _, county, rest = place.split("-", 2)
                _MA_TOWNS.setdefault(re.sub(r"[^A-Z]", "", rest.split("~")[0].upper()), set()).add(county)
        _MA_TOWNS["FRANKLIN"] = {"25021"}  # the town of Franklin is in Norfolk County; one table also files a line under Franklin County
    out = {}
    for path in glob.glob(os.path.join(OUT, "raw", "MA", f"{year}-MA-*.csv")):
        rows = list(csv.reader(open(path, encoding="utf-8-sig")))
        head = rows[0]
        cols = [i for i, h in enumerate(head) if i > 2 and h not in ("Blanks", "Total Votes Cast")]
        table = collections.defaultdict(collections.Counter)
        for r in rows[2:]:
            if not r or r[0] in ("", "TOTALS"):
                continue
            town = re.sub(r"[^A-Z]", "", r[0].upper().replace("N. ", "NORTH ").replace("W. ", "WEST ").replace("E. ", "EAST ").replace("S. ", "SOUTH "))
            county = _MA_TOWNS.get(town, set())
            where = next(iter(county)) if len(county) == 1 else r[0]
            for i in cols:
                table[where][head[i]] += _n(r[i] or "0")
        out[os.path.basename(path)[:-4]] = table
    return out


IDAHO = {2012: "2012 Gen_leg_cnty.xls", 2014: "14gen_leg_cnty.xls", 2016: "16gen_leg_cnty.xlsx", 2018: "18Gen_leg_cnty.xls",
         2020: "20gen_leg_cnty.xlsx", 2022: "22 General Legislative - County.xls"}


def _sheet_rows(path):
    if path.endswith(".xlsx"):
        import openpyxl
        ws = openpyxl.load_workbook(path, read_only=True, data_only=True).worksheets[0]
        return [["" if c is None else c for c in row] for row in ws.iter_rows(values_only=True)]
    import xlrd
    sh = xlrd.open_workbook(path).sheet_by_index(0)
    return [sh.row_values(i) for i in range(sh.nrows)]


def idaho(year, county_id):
    """The Secretary of State's "legislative by county" abstract of each general election (archive.sos.idaho.gov;
    2020 and 2022 from the year's canvass zip), kept under raw/ID/. A block per district: the district's counties
    across the top, then each office (State Senate, State Representative A and B = positions 1 and 2) with one row
    per candidate ("R-Name") and a Total in the last column."""
    out = collections.defaultdict(lambda: collections.defaultdict(collections.Counter))
    district, names, rid = None, [], None
    for row in _sheet_rows(os.path.join(OUT, "raw", "ID", IDAHO[year])):
        first = str(row[0]).strip()
        m = re.match(r"LEG(?:ISLATIVE|\.)? DIST(?:RICT|\.)? (\d+)", first, re.I)
        if m:
            district, rid = m.group(1), None
            names = [str(c).strip() for c in row[1:]]
            continue
        m = re.match(r"State (Senate|Senator|Representative|Rep\.?)\s*(?:Position\s*)?([AB])?", first, re.I)
        if m and district and not any(isinstance(c, (int, float)) and c != "" for c in row[1:]):
            if m.group(1).lower().startswith("sen"):
                rid = f"{year}-ID-state_senate-{district}"
            else:
                rid = f"{year}-ID-state_house-{district}-post{'AB'.index((m.group(2) or 'A').upper()) + 1}"
            continue
        if rid and first and any(isinstance(c, (int, float)) for c in row[1:]):
            for name, c in zip(names, row[1:]):
                if name and name.lower() != "total" and isinstance(c, (int, float)):
                    out[rid][county_id(name) or name][first.upper()] += int(c)
    return out


INDIANA = {2016: None, 2018: None, 2022: None, 2024: None}


def indiana(year, county_id):
    """The Secretary of State's results site archive (enr.indianavoters.in.gov/archive/{year}General/data/, the
    office-category files of State Senator and State Representative), kept under raw/IN/{year}_{chamber}.json:
    each district's race in each of its counties."""
    import json
    out = collections.defaultdict(lambda: collections.defaultdict(collections.Counter))
    many = lambda x: x if isinstance(x, list) else [x]  # noqa: E731
    for chamber in ("senate", "house"):
        doc = json.load(open(os.path.join(OUT, "raw", "IN", f"{year}_{chamber}.json"), encoding="utf-8-sig"))
        for region in many(doc["Root"]["OfficeCategory"]["Regions"]["Region"]):
            for race in many(region["Races"]["Race"]):
                m = re.search(r"District (\d+)", race["OFFICE_TITLE"])
                rid = f"{year}-IN-state_{chamber}-{int(m.group(1))}"
                county = str(race["Jurisdiction"]["FIPS"]).zfill(5)
                county = county if county.startswith("18") else "18" + county[-3:]
                for c in many(race["Candidates"]["Candidate"]):
                    out[rid][county][c["NAME_ON_BALLOT"].strip().upper() + " " + c.get("PARTY_ABBREV", "")] += int(c["TOTAL_VOTES"] or 0)
    return out


ESTIMATED = set()   # races whose county rows hold votes divided in proportion (Maine's statewide overseas ballots)
MAINE = {2016: ("2016_statesenate16corr.xlsx", "2016_staterep16.xlsx"), 2022: ("2022_State_Senate.xlsx", "2022_Rep_to_the_Legislature.xlsx"),
         2024: ("2024_State_Senator_FINAL.xlsx", "2024_Rep_to_the_Legislature_FINAL_Corrected.xlsx")}
MAINE_COUNTY = {c: f"23{2 * i + 1:03d}" for i, c in enumerate("AND ARO CUM FRA HAN KEN KNO LIN OXF PEN PIS SAG SOM WAL WAS YOR".split())}


def maine(year, county_id):
    """The Secretary of State's tabulations by municipality (maine.gov/sos, one workbook per chamber), kept under
    raw/ME/. Each row carries its district and county code. The "STATE UOCAVA" row of a district (overseas and
    military ballots counted by the state) has no county: in a district inside one county it is that county's;
    in any other it is divided among the district's counties in proportion to the candidate's votes there, and
    the race is marked estimated."""
    import openpyxl
    out = {}
    for chamber, name in zip(("senate", "house"), MAINE[year]):
        ws = openpyxl.load_workbook(os.path.join(OUT, "raw", "ME", name), read_only=True, data_only=True).worksheets[0]
        names, in_head = [], False
        table = collections.defaultdict(lambda: collections.defaultdict(collections.Counter))
        loose = collections.defaultdict(collections.Counter)
        for row in ws.iter_rows(values_only=True):
            row = list(row)
            district = row[0]
            is_data = isinstance(district, (int, float)) or (isinstance(district, str) and district.strip().isdigit())
            if not is_data:
                texts = [c for c in row[3:] if isinstance(c, str) and c.strip()]
                if texts and not in_head:
                    names = [c.strip().upper() if isinstance(c, str) and c.strip() and c.strip().upper() not in ("BLANK", "TBC", "TOTAL VOTES CAST") else None for c in row]
                    in_head = True
                continue
            in_head = False
            rid = f"{year}-ME-state_{chamber}-{int(district)}"
            county = MAINE_COUNTY.get((row[1] or "").strip().upper()) if isinstance(row[1], str) else None
            for i, c in enumerate(row):
                if i >= 3 and i < len(names) and names[i] and isinstance(c, (int, float)):
                    (table[rid][county] if county else loose[rid])[names[i]] += int(c)
        for rid, cs in table.items():
            for cand, v in loose.get(rid, {}).items():
                base = {c: t[cand] for c, t in cs.items() if t[cand]} or {c: sum(t.values()) for c, t in cs.items()}
                whole = sum(base.values())
                if not whole:
                    continue
                if len(cs) > 1 and v:
                    ESTIMATED.add(rid)
                shares = sorted(((v * x / whole, c) for c, x in base.items()), key=lambda z: (-(z[0] - int(z[0])), z[1]))
                left = v - sum(int(z[0]) for z in shares)
                for k, (x, c) in enumerate(shares):
                    cs[c][cand] += int(x) + (1 if k < left else 0)
            out[rid] = cs
    return out


SOUTH_CAROLINA = {2016: None, 2022: None}


def south_carolina(year, county_id):
    """The State Election Commission's results site (enr-scvotes.org), the election's detail XML (kept under
    raw/SC/{year}/detail.xml): each contest's choices by vote type and county, added up over the vote types."""
    import xml.etree.ElementTree as ET
    out = collections.defaultdict(lambda: collections.defaultdict(collections.Counter))
    for contest in ET.parse(os.path.join(OUT, "raw", "SC", str(year), "detail.xml")).getroot().iter("Contest"):
        m = re.match(r"State\s+(House of Representatives|Senate),?\s+District\s+(\d+)\s*$", contest.get("text") or "")
        if not m:
            continue
        rid = f"{year}-SC-state_{'house' if m.group(1).startswith('House') else 'senate'}-{int(m.group(2))}"
        for choice in contest.iter("Choice"):
            for vt in choice.iter("VoteType"):
                for c in vt.iter("County"):
                    out[rid][county_id(c.get("name")) or c.get("name")][choice.get("text")] += int(c.get("votes") or 0)
    return out


def alabama_canvass(path, year, counties):
    """Alabama's certified canvass (2018-Official-General-Election-Results-Certified-2018-11-27.pdf): a grid of
    counties down and each district's candidates across, several districts to a page. Read by word position
    (pdftotext -bbox): the Total row has a figure in every column, so its right edges place the columns, and each
    county figure goes to the nearest. Returns race -> county -> {column label: votes} and the Total row."""
    import html
    doc=subprocess.run(['pdftotext','-bbox',path,'-'],capture_output=True,text=True,check=True).stdout
    pages=collections.defaultdict(lambda: collections.defaultdict(list))
    for n,page in enumerate(doc.split('<page ')[1:],1):
        for m in re.finditer(r'<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="[\d.]+">(.*?)</word>',page):
            pages[n][float(m.group(2))].append((float(m.group(1)),float(m.group(3)),html.unescape(m.group(4))))
    for n in list(pages):   # words into lines: a new line where the top moves by more than 2.5 points
        lines,last=collections.defaultdict(list),None; k=0
        for y in sorted(pages[n]):
            if last is not None and y-last>2.5: k+=1
            lines[k]+=pages[n][y]; last=y
        pages[n]=lines
    out=collections.defaultdict(lambda: collections.defaultdict(collections.Counter)); totals={}; anchors={}
    for pg in sorted(pages):
        rows=[sorted(v) for k,v in sorted(pages[pg].items())]
        txt=[' '.join(w[2] for w in r) for r in rows]
        ch=next(('senate' if 'Senate' in t else 'house' for t in txt if re.match(r'Alabama (Senate|House)',t)),None)
        hi=next((i for i,t in enumerate(txt) if re.match(r'District \d+',t)),None)
        if ch is None or hi is None: continue
        dists=[(w[0],int(rows[hi][j+1][2])) for j,w in enumerate(rows[hi]) if w[2]=='District' and j+1<len(rows[hi])]
        # labels: words of the next row grouped up to "(X)" or Write‐In
        cols=[]; cur=[]
        for w in rows[hi+1]:
            cur.append(w)
            if re.fullmatch(r'\([A-Z]\)',w[2]) or re.fullmatch(r'Write.In',w[2]):
                a,b=cur[0][0],cur[-1][1]; d=[n for s,n in dists if s<=a+8]
                cols.append(((a+b)/2,f"{year}-AL-state_{ch}-{d[-1] if d else dists[0][1]}",' '.join(x[2] for x in cur))); cur=[]
        if not cols: continue
        key=tuple((c[1],c[2]) for c in cols)
        for r in rows[hi+2:]:   # the Total row has a figure in every column: its right edges are the columns
            nums=[w for w in r if re.fullmatch(r'[\d,]+',w[2])]
            if r and r[0][2]=='Total' and len(nums)==len(cols): anchors[key]=[w[1] for w in nums]
        if key not in anchors: continue
        cols=[(x,c[1],c[2]) for x,c in zip(anchors[key],cols)]
        for r in rows[hi+2:]:
            nums=[w for w in r if re.fullmatch(r'[\d,]+',w[2])]
            name=' '.join(w[2] for w in r if not re.fullmatch(r'[\d,]+',w[2])).strip().replace('_','.')
            if not nums or (name!='Total' and name not in counties): continue
            for w in nums:
                c=min(cols,key=lambda c:abs(c[0]-w[1])); v=int(w[2].replace(',',''))
                if name=='Total': totals[(c[1],c[2])]=v
                else: out[c[1]][name][c[2]]+=v
    return out,totals


ALABAMA = {2018: None}
ALABAMA_CANVASS = {}  # the certified canvass grid, tried when the county workbooks do not give back the totals


def alabama(year, county_id):
    """The Secretary of State's official precinct results of the 2018 general election, one workbook per county
    (2018-Official-General-Precinct-Results.zip, kept unpacked under raw/AL/2018/): a row per contest and
    candidate with a column per precinct; the county figure is the row's sum. Over and under votes are left out."""
    import glob
    import xlrd
    names = {r["name"] for r in csv.DictReader(open(os.path.join(STD, "places", "counties.csv"), encoding="utf-8")) if r["state"] == "AL"}
    grid, _ = alabama_canvass(os.path.join(OUT, "raw", "AL", "2018-Official-General-Election-Results-Certified-2018-11-27.pdf"), year, names)
    canvass = {rid: {county_id(c) or c: v for c, v in cs.items()} for rid, cs in grid.items()}
    ALABAMA_CANVASS.update(canvass)
    out = collections.defaultdict(lambda: collections.defaultdict(collections.Counter))
    for path in sorted(glob.glob(os.path.join(OUT, "raw", "AL", str(year), f"{year}-General-*.xls*"))):
        name = re.sub(r"[_-]", " ", os.path.basename(path).split("General-", 1)[1].rsplit(".", 1)[0])
        county = county_id(name) or name
        sh = xlrd.open_workbook(path).sheet_by_index(0)
        for i in range(1, sh.nrows):
            row = sh.row_values(i)
            m = re.match(r"STATE (SENATOR|REPRESENTATIVE), DISTRICT (\d+)\s*$", str(row[0]).strip())
            cand = str(row[2]).strip()
            if not m or cand.upper() in ("OVER VOTES", "UNDER VOTES"):
                continue
            rid = f"{year}-AL-state_{'senate' if m.group(1) == 'SENATOR' else 'house'}-{int(m.group(2))}"
            out[rid][county][cand.upper() + " " + str(row[1]).strip()] += sum(int(c) for c in row[3:] if isinstance(c, (int, float)))
    return out


NEW_JERSEY = {2019: None, 2021: None, 2023: None, 2025: None}


def new_jersey(year, county_id):
    """The Division of Elections' official results by legislative district (nj.gov/state/elections, one PDF per
    district, kept under raw/NJ/), read with pdftotext -layout: municipalities under each county and a COUNTY
    TOTAL line with one figure per candidate. A district's Senate and Assembly candidates share one table, so the
    columns are offered to both races and each is put on its candidate by its total."""
    import glob
    out = {}
    for path in sorted(glob.glob(os.path.join(OUT, "raw", "NJ", f"{year}-*.pdf"))):
        district = int(re.search(r"-(\d+)\.pdf$", path).group(1))
        text = subprocess.run(["pdftotext", "-layout", path, "-"], capture_output=True, text=True, check=True).stdout
        table, county, width = collections.defaultdict(collections.Counter), None, set()
        for line in text.splitlines():
            m = re.match(r"\s*COUNTY TOTAL\s+((?:[\d,]+\s*)+)$", line)
            if m and county:
                votes = [_n(x) for x in m.group(1).split()]
                width.add(len(votes))
                for i, v in enumerate(votes):
                    table[county_id(county) or county][i] += v
                county = None
            elif re.fullmatch(r"\s*[A-Z][A-Z ]+\s*", line) and "LEGISLATIVE" not in line and "ASSEMBLY" not in line and "SENATE" not in line:
                county = re.sub(r" COUNTY$", "", line.strip()).replace("BURLIGTON", "BURLINGTON")  # the state's own heading and misprint
        if len(width) == 1:
            for chamber in ("house", "senate"):
                out[f"{year}-NJ-state_{chamber}-{district}"] = table
    return out


NEW_MEXICO = {2024: "2024 LGX Results.xlsx"}


def new_mexico(year, county_id):
    """The Secretary of State's results site (electionresults.sos.nm.gov, the legislative page's export of every
    race by county), kept under raw/NM/. Four sheets per race; the "Total" sheet is read: a heading row naming
    the office and district, "County" and the candidates, then one row per county."""
    import openpyxl
    out = collections.defaultdict(lambda: collections.defaultdict(collections.Counter))
    wb = openpyxl.load_workbook(os.path.join(OUT, "raw", "NM", NEW_MEXICO[year]), read_only=True, data_only=True)
    for name in wb.sheetnames:
        if not name.startswith("Total"):
            continue
        rid, names = None, []
        for row in wb[name].iter_rows(values_only=True):
            row = ["" if c is None else c for c in row]
            if len(row) > 2 and row[1] == "County":
                m = re.match(r"State (Senator|Representative) DISTRICT (\d+)", str(row[0]))
                rid = f"{year}-NM-state_{'senate' if m.group(1) == 'Senator' else 'house'}-{int(m.group(2))}" if m else None
                names = [str(c).strip().upper() for c in row]
            elif rid and len(row) > 2 and row[1] and row[1] != "TOTALS":
                for i, c in enumerate(row[2:], 2):
                    if re.fullmatch(r"[\d,]+", str(c).strip()) and names[i]:
                        out[rid][county_id(str(row[1])) or str(row[1])][names[i]] += _n(str(c).strip())
    return out


def _blank():
    return collections.defaultdict(lambda: collections.defaultdict(collections.Counter))


MISSISSIPPI = {2019: "2019 General Election Official Statewide Recapitulation (CSV).csv"}


def mississippi(year, county_id):
    """The Secretary of State's certified statewide recapitulation (sos.ms.gov, the CSV beside the certified
    results), kept under raw/MS/: one row per county, office and candidate."""
    out = _blank()
    for r in csv.DictReader(open(os.path.join(OUT, "raw", "MS", str(year), MISSISSIPPI[year]), encoding="latin-1")):
        m = re.match(r"State (Senate|House Of Rep) (\d+)-District", r["Office"])
        if m:
            rid = f"{year}-MS-state_{'senate' if m.group(1) == 'Senate' else 'house'}-{int(m.group(2))}"
            county = {"Jeff Davis": "Jefferson Davis"}.get(r["County"].strip(), r["County"])
            out[rid][county_id(county) or county][r["Candidate"].strip().upper()] += _n(r["County Total"])
    return out


FLORIDA = {y: None for y in (2012, 2014, 2016, 2018, 2020, 2022)}


def florida(year, county_id):
    """The Division of Elections' official results extract of each general election
    (results.elections.myflorida.com, "Download results"), kept under raw/FL/: one row per race, county and
    candidate."""
    out = _blank()
    names = {"DESOTO": "De Soto", "DADE": "Miami-Dade"}
    for r in csv.DictReader(open(os.path.join(OUT, "raw", "FL", f"{year}.txt"), encoding="latin-1"), delimiter="\t"):
        if r["RaceCode"] in ("STS", "STR"):
            rid = f"{year}-FL-state_{'senate' if r['RaceCode'] == 'STS' else 'house'}-{int(r['Juris1num'])}"
            c = r["CountyName"].strip()
            who = " ".join(x for x in (r["CanNameFirst"], r["CanNameMiddle"], r["CanNameLast"]) if x.strip()).upper()
            out[rid][county_id(names.get(c.upper(), c)) or c][f"{who} ({r['PartyCode']})"] += _n(r["CanVotes"])
    return out


NORTH_CAROLINA = {2016: "results_pct_20161108", 2022: "results_pct_20221108"}


def north_carolina(year, county_id):
    """The State Board of Elections' precinct results file of each general election (dl.ncsbe.gov, ENRS),
    kept under raw/NC/: one row per county, precinct, contest and choice; the precincts of a county are added."""
    import zipfile
    out = _blank()
    z = zipfile.ZipFile(os.path.join(OUT, "raw", "NC", NORTH_CAROLINA[year] + ".zip"))
    for r in csv.DictReader(io.TextIOWrapper(z.open(NORTH_CAROLINA[year] + ".txt"), encoding="latin-1"), delimiter="\t"):
        m = re.match(r"NC (STATE SENATE|HOUSE OF REPRESENTATIVES) DISTRICT (\d+)", r["Contest Name"])
        if m:
            rid = f"{year}-NC-state_{'senate' if 'SENATE' in m.group(1) else 'house'}-{int(m.group(2))}"
            out[rid][county_id(r["County"]) or r["County"]][f"{r['Choice'].strip().upper()} ({r['Choice Party']})"] += _n(r["Total Votes"])
    return out


CALIFORNIA = {2012: ("2012-senate.xls", "2012-assembly.xls"), 2014: ("2014-senate.xls", "2014-assembly.xls"),
              2016: ("2016-senate.xls", "2016-assembly.xls"), 2020: ("2020-senate.xlsx", "2020-assembly.xlsx")}


def california(year, county_id):
    """The Secretary of State's Statement of Vote (elections.cdn.sos.ca.gov/sov), the state senate and assembly
    workbooks, kept under raw/CA/. A block per district: its name, the candidates, their parties, then a row
    per county."""
    out = _blank()
    for f in CALIFORNIA[year]:
        rid, names, last = None, None, None
        for row in _sheet_rows(os.path.join(OUT, "raw", "CA", f)):
            row = ["" if c is None else c for c in row]
            first = str(row[0]).strip() if row else ""
            m = re.match(r"(\d+)(?:st|nd|rd|th) (State Senate|Assembly) District", first)
            if m:
                rid, names = f"{year}-CA-state_{'senate' if 'Senate' in m.group(2) else 'house'}-{int(m.group(1))}", None
            elif rid and not first and any(re.fullmatch(r"[A-Z]{2,4}", str(c).strip()) for c in row[1:]):
                names = [f"{i}" for i in range(len(row))]
            elif rid and names and first and county_id(first) and any(isinstance(c, (int, float)) for c in row[1:]):
                for i, c in enumerate(row[1:], 1):
                    if isinstance(c, (int, float)):
                        out[rid][county_id(first)][names[i]] += int(c)
    return out


LOUISIANA = {2019: ("20191012", "20191116"), 2023: ("20231014", "20231118")}


def louisiana(year, county_id):
    """The Secretary of State's results workbook of each election date (voterportal.sos.la.gov, "Human readable
    election results"), kept under raw/LA/: the sheet of every race by parish. October's and November's counts
    are both read, each under its own column names, and the race's lines take the count whose totals they are."""
    import openpyxl
    out = _blank()
    for f in LOUISIANA[year]:
        wb = openpyxl.load_workbook(os.path.join(OUT, "raw", "LA", f + ".xlsx"), read_only=True, data_only=True)
        rid, names = None, None
        for row in wb["Multi-Parish(Parish)"].iter_rows(values_only=True):
            row = ["" if c is None else c for c in row]
            first = str(row[0]).strip() if row else ""
            m = re.match(r"State (Senator|Representative) --\s*(\d+)", first)
            if first and not any(str(c).strip() for c in row[1:]):
                rid, names = (f"{year}-LA-state_{'senate' if m.group(1) == 'Senator' else 'house'}-{int(m.group(2))}" if m else None), None
            elif rid and not first and any(str(c).strip() for c in row[1:]):
                names = [f"{str(c).strip().upper()} |{f}" for c in row]
            elif rid and names and first and first != "Total Votes":
                for i, c in enumerate(row[1:], 1):
                    if isinstance(c, (int, float)) and i < len(names):
                        out[rid][county_id(first) or first][names[i]] += int(c)
    return out


UTAH = {2016: "2016.xlsx", 2018: "2018.xlsx", 2020: "2020.xlsx"}


def utah(year, county_id):
    """The Lieutenant Governor's statewide canvass workbook (vote.utah.gov, historical election results), kept
    under raw/UT/: the four legislative sheets, a row per county and a column per candidate, the district named
    above its first candidate."""
    import openpyxl
    out = _blank()
    wb = openpyxl.load_workbook(os.path.join(OUT, "raw", "UT", UTAH[year]), read_only=True, data_only=True)
    for name in wb.sheetnames:
        if not re.search(r"County (Senate|House)", name):
            continue
        rids, names = [], None
        for row in wb[name].iter_rows(values_only=True):
            row = ["" if c is None else c for c in row]
            if any(re.search(r"(House|Senate)[\s-]*District[\s-]*\d+", str(c)) for c in row):
                rids, cur, names = [], None, None
                for c in row:
                    m = re.search(r"(House|Senate)[\s-]*District[\s-]*(\d+)", str(c))
                    if m:
                        cur = f"{year}-UT-state_{m.group(1).lower()}-{int(m.group(2))}"
                    rids.append(cur)
            elif rids and str(row[0]).strip() == "County":
                names = [re.sub(r"\s+", " ", str(c)).strip().upper() for c in row]
            elif rids and names and str(row[0]).strip() and county_id(str(row[0])):
                for i, c in enumerate(row[1:], 1):
                    if isinstance(c, (int, float)) and i < len(rids) and rids[i] and names[i]:
                        out[rids[i]][county_id(str(row[0]))][names[i]] += int(c)
    return out


KENTUCKY = {2016: "2016.pdf", 2020: "2020.pdf"}  # 2018 and 2022 are scans without text


def kentucky(year, county_id):
    """The State Board of Elections' certified results of each general election (elect.ky.gov), kept under
    raw/KY/: a table per race, a row per county and a column per candidate. Columns are read by their order."""
    out = _blank()
    text = subprocess.run(["pdftotext", "-layout", os.path.join(OUT, "raw", "KY", KENTUCKY[year]), "-"],
                          capture_output=True, text=True).stdout
    rid, office = None, None
    for line in text.split("\n"):
        t = line.strip()
        if t in ("State Senator", "State Representative"):
            office, rid = ("senate" if "Senator" in t else "house"), None
            continue
        m = re.match(r"(\d+)(?:st|nd|rd|th) (Senatorial|Representative) District$", t)
        if m and office:
            rid = f"{year}-KY-state_{office}-{int(m.group(1))}"
            continue
        m = re.match(r"([A-Z][A-Za-z .']+?)\s{2,}([\d,]+(?:\s+[\d,]+)*)$", t)
        if rid and m and county_id(m.group(1)):
            for i, c in enumerate(m.group(2).split()):
                out[rid][county_id(m.group(1))][str(i)] += _n(c)
        if re.match(r"(United States|Justice|Judge|Commonwealth.s Attorney|Circuit|District Judge|Constitutional|Mayor|Member|County|City)", t):
            office, rid = None, None
    return out


NM_2012_COUNTIES = ("Bernalillo, Catron, Chaves, Cibola, Colfax, Curry, De Baca, Dona Ana, Eddy, Grant, Guadalupe, Harding, "
                    "Hidalgo, Lea, Lincoln, Los Alamos, Luna, McKinley, Mora, Otero, Quay, Rio Arriba, Roosevelt, Sandoval, "
                    "San Juan, San Miguel, Santa Fe, Sierra, Socorro, Taos, Torrance, Union, Valencia").split(", ")


def new_mexico_2012(year, county_id):
    """The Secretary of State's 2012 general election statewide canvass (raw/NM/2012.pdf): a row per candidate
    under the office and district, the 33 counties across in the order above, then the total."""
    out = _blank()
    text = subprocess.run(["pdftotext", "-layout", os.path.join(OUT, "raw", "NM", "2012.pdf"), "-"], capture_output=True, text=True).stdout
    office, rid = None, None
    for line in text.split("\n"):
        t = line.strip()
        m = re.match(r"([A-Z][A-Z .,'\-\"()]+?)\s{3,}(\d[\d\s]*)$", t)
        if t in ("STATE SENATOR", "STATE REPRESENTATIVE"):
            office, rid = ("senate" if t.endswith("SENATOR") else "house"), None
        elif office and re.fullmatch(r"DISTRICT \d+", t):
            rid = f"{year}-NM-state_{office}-{int(t.split()[1])}"
        elif m and rid:
            nums = [int(x) for x in m.group(2).split()]
            if len(nums) == 34 and sum(nums[:33]) == nums[33]:
                for c, v in zip(NM_2012_COUNTIES, nums):
                    if v:
                        out[rid][county_id(c) or c][m.group(1).strip()] += v
        elif t and not t.endswith("PARTY") and not m and t.isupper() and "DISTRICT" not in t:
            office, rid = None, None
    return out


RHODE_ISLAND = {y: None for y in (2014, 2016, 2018, 2020, 2022, 2024)}
RI_COUNTY = {"44001": "barrington bristol warren", "44003": "coventry east_greenwich warwick west_greenwich west_warwick",
             "44005": "jamestown little_compton middletown newport portsmouth tiverton",
             "44009": "charlestown exeter hopkinton narragansett new_shoreham north_kingstown richmond south_kingstown westerly"}


def rhode_island(year, county_id):
    """The Board of Elections' results by city and town (ri.gov/election/results, one file per town holding every
    contest voted there), kept under raw/RI/{year}/. A town is in one county; towns not listed above are in
    Providence County."""
    out = _blank()
    town_county = {t: c for c, ts in RI_COUNTY.items() for t in ts.split()}
    for f in sorted(glob.glob(os.path.join(OUT, "raw", "RI", str(year), "*.json"))):
        town = os.path.basename(f)[:-5]
        if town in ("ga_representative", "ga_senator", "statewide"):
            continue
        for c in json.load(open(f, encoding="utf-8"))["contests"]:
            m = re.match(r"(Senator|Representative) in General Assembly District (\d+)", c["name"], re.I)
            if m:
                rid = f"{year}-RI-state_{'senate' if m.group(1).lower() == 'senator' else 'house'}-{int(m.group(2))}"
                for k in c["candidates"]:
                    out[rid][town_county.get(town, "44007")][f"{k['name'].upper()} ({k.get('party_code')})"] += _n(k["votes"])
    return out


STATES = {"MS": (MISSISSIPPI, mississippi), "FL": (FLORIDA, florida), "NC": (NORTH_CAROLINA, north_carolina), "CA": (CALIFORNIA, california), "LA": (LOUISIANA, louisiana), "UT": (UTAH, utah), "KY": (KENTUCKY, kentucky), "NM": ({**NEW_MEXICO, 2012: None}, lambda y, c: new_mexico_2012(y, c) if y == 2012 else new_mexico(y, c)), "RI": (RHODE_ISLAND, rhode_island), "NJ": (NEW_JERSEY, new_jersey), "AL": (ALABAMA, alabama), "ME": (MAINE, maine), "SC": (SOUTH_CAROLINA, south_carolina), "ID": (IDAHO, idaho), "IN": (INDIANA, indiana), "MA": (MASSACHUSETTS, massachusetts), "TX": ({**TEXAS_OLD, **TEXAS}, texas), "WA": (WASHINGTON, washington)}


def main():
    write = "--write" in sys.argv
    import unicodedata
    key = lambda s: re.sub(r"[^A-Z]", "", unicodedata.normalize("NFKD", s).upper())  # noqa: E731
    all_counties = list(csv.DictReader(open(os.path.join(STD, "places", "counties.csv"), encoding="utf-8")))
    report = []
    for st, (years, reader) in sorted(STATES.items()):
        by_name = {key(r["name"]): r["county_id"] for r in all_counties if r["state"] == st}

        def county_id(printed, by_name=by_name):
            k = key(printed)
            if k in by_name:
                return by_name[k]
            hits = [v for n, v in by_name.items() if n.startswith(k)]  # a report that cuts long names short
            return hits[0] if len(hits) == 1 else None

        ids = set(by_name.values())
        for year in sorted(years):
            races = {r["race_id"] for r in csv.DictReader(open(os.path.join(STD, "races", f"{year}.csv"), encoding="utf-8"))
                     if r["state"] == st and r["office"] in ("state_house", "state_senate") and r["type"] == "regular" and r["status"] != "no_count" and r["deciding_round"] == "general"}
            cert = collections.defaultdict(list)
            for t in csv.DictReader(open(os.path.join(STD, "totals", f"{year}.csv"), encoding="utf-8")):
                if t["race_id"] in races and t["round"] == "general":
                    t["v"] = int(float(t["votes"] or 0))
                    cert[t["race_id"]].append(t)
            tables, out, why = reader(year, county_id), [], collections.Counter()
            for rid in sorted(races):
                table = {c: v for c, v in (tables.get(rid) or {}).items() if sum(v.values()) > 0}
                if st == "AL" and rid in ALABAMA_CANVASS:
                    sums = collections.Counter()
                    for v in table.values():
                        sums.update(v)
                    if any(t["v"] not in sums.values() for t in cert[rid] if t["slot"] in ("D", "R")):
                        table = {c: v for c, v in ALABAMA_CANVASS[rid].items() if sum(v.values()) > 0}
                if not table:
                    why["race not in the state file"] += 1
                    continue
                if not set(table) <= ids:
                    why["a county is not on the list"] += 1
                    continue
                sums = collections.Counter()
                for v in table.values():
                    sums.update(v)
                fit, used = [], set()
                for t in cert[rid]:
                    hits = [c for c, v in sums.items() if v == t["v"] and c not in used]
                    if len(hits) == 1 and t["v"] > 0:
                        fit.append((t, hits[0]))
                        used.add(hits[0])
                major = [t for t in cert[rid] if t["slot"] in ("D", "R")]
                if not major or any(t not in [f[0] for f in fit] for t in major):
                    why["a major candidate's certified figure is no column's total"] += 1
                    continue
                # a column that fits no line of the race (a candidate the race does not hold) is not written
                out += [(rid, "general", c, t["name_as_filed"], t["slot"], table[c][col], "state_election_office", "1" if rid in ESTIMATED else "") for t, col in fit for c in sorted(table) if table[c][col]]
            taken = len({r[0] for r in out})
            report.append([st, year, len(races), taken, "; ".join(f"{k}: {v}" for k, v in why.most_common())])
            print(f"{st} {year}: {len(races)} races, {taken} taken, {len(out)} county lines; {dict(why)}")
            if write:
                with open(os.path.join(OUT, f"{st}-{year}.csv"), "w", newline="", encoding="utf-8") as f:
                    w = csv.writer(f, lineterminator="\n")
                    w.writerow(["race_id", "round", "county_fips", "candidate", "slot", "votes", "source", "estimated"])
                    w.writerows(sorted(out))
    # New Hampshire: a state representative district lies inside one county (the district's code names it), so the
    # county figure of every line is the line's own certified figure, under the line's own source.
    for year in range(2012, 2026, 2):
        races = {r["race_id"] for r in csv.DictReader(open(os.path.join(STD, "races", f"{year}.csv"), encoding="utf-8"))
                 if r["state"] == "NH" and r["office"] == "state_house" and r["type"] == "regular" and r["status"] != "no_count" and r["deciding_round"] == "general"}
        lines = collections.defaultdict(list)
        for t in csv.DictReader(open(os.path.join(STD, "totals", f"{year}.csv"), encoding="utf-8")):
            if t["race_id"] in races and t["round"] == "general" and int(float(t["votes"] or 0)) > 0:
                lines[t["race_id"]].append(t)
        out, why = [], collections.Counter()
        for rid in sorted(races):
            county = NH_HOUSE_COUNTY.get(rid.split("-")[-1][:2])
            keys = [(t["name_as_filed"], t["slot"]) for t in lines[rid]]
            if not county or not keys or len(set(keys)) != len(keys):
                why["no county code, no votes, or two lines under one name"] += 1
                continue
            out += [(rid, "general", county, t["name_as_filed"], t["slot"], int(float(t["votes"])), t["source"]) for t in lines[rid]]
        taken = len({r[0] for r in out})
        report.append(["NH", year, len(races), taken, "; ".join(f"{k}: {v}" for k, v in why.most_common())])
        print(f"NH {year} (house, one county each): {len(races)} races, {taken} taken, {len(out)} county lines; {dict(why)}")
        if write:
            with open(os.path.join(OUT, f"NH-{year}.csv"), "w", newline="", encoding="utf-8") as f:
                w = csv.writer(f, lineterminator="\n")
                w.writerow(["race_id", "round", "county_fips", "candidate", "slot", "votes", "source"])
                w.writerows(sorted(out))
    if write:
        with open(os.path.join(OUT, "report.csv"), "w", newline="", encoding="utf-8") as f:
            w = csv.writer(f, lineterminator="\n")
            w.writerow(["state", "year", "races", "taken", "not_taken"])
            w.writerows(report)


if __name__ == "__main__":
    main()
