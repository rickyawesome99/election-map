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


def _sheet_rows(path, sheet=0):
    if path.endswith(".xlsx"):
        import openpyxl
        ws = openpyxl.load_workbook(path, read_only=True, data_only=True).worksheets[sheet]
        return [["" if c is None else c for c in row] for row in ws.iter_rows(values_only=True)]
    import xlrd
    sh = xlrd.open_workbook(path).sheet_by_index(sheet)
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
        m = re.match(r"LEG(?:ISLATIVE|\.)?\s+DIST(?:RICT|\.)?\s+(\d+)", first, re.I)
        if m:
            district, rid = m.group(1), None
            names = [str(c).strip() for c in row[1:]]
            continue
        # the workbooks' own misspellings ("State. Senate", "State Representatiav") are headings too
        m = re.match(r"State\.?\s+(Sen\w*|Rep\w*)\.?\s*(?:Position\s*)?([AB])?", first, re.I)
        if m and district and not any(isinstance(c, (int, float)) and c != "" for c in row[1:]):
            if m.group(1).lower().startswith("sen"):
                rid = f"{year}-ID-state_senate-{district}"
            else:
                # a heading without its seat letter is the district's next seat
                post = "AB".index(m.group(2).upper()) + 1 if m.group(2) else 2 if f"{year}-ID-state_house-{district}-post1" in out else 1
                rid = f"{year}-ID-state_house-{district}-post{post}"
            continue
        if rid and first and any(isinstance(c, (int, float)) for c in row[1:]):
            for name, c in zip(names, row[1:]):
                if name and name.lower() != "total" and isinstance(c, (int, float)):
                    out[rid][county_id(name) or name][first.upper()] += int(c)
    return out


INDIANA = {2016: None, 2018: None, 2020: None, 2022: None, 2024: None}


def indiana(year, county_id):
    """The Secretary of State's results site archive (enr.indianavoters.in.gov/archive/{year}General/data/, the
    office-category files of State Senator and State Representative), kept under raw/IN/{year}_{chamber}.json:
    each district's race in each of its counties."""
    import json
    out = collections.defaultdict(lambda: collections.defaultdict(collections.Counter))
    many = lambda x: x if isinstance(x, list) else [x]  # noqa: E731
    if year == 2020:
        # 2020: the Election Division's export of every office by precinct (AllOfficeResults.csv, supplied by the
        # user, kept gzipped). A county reports by precinct or as one locality; the other level's rows hold zeros.
        import gzip
        for r in csv.DictReader(gzip.open(os.path.join(OUT, "raw", "IN", "2020_AllOfficeResults.csv.gz"), "rt", encoding="utf-8-sig")):
            m = re.match(r"State (Senator|Representative), District (\d+)$", r["Office"].strip())
            if m and county_id(r["ReportingCountyName"]):
                rid = f"{year}-IN-state_{'senate' if m.group(1) == 'Senator' else 'house'}-{int(m.group(2))}"
                out[rid][county_id(r["ReportingCountyName"])][r["NameonBallot"].strip().upper()] += int(r["TotalVotes"] or 0)
        return out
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
    read = os.path.join(OUT, "raw", "IN", f"{year}-read.csv")
    if os.path.exists(read):
        # The results site's archive for 2016 stops short of the certified count in some counties. These races
        # take the counties' certified figures instead: the Election Division's "Consolidated Statements of the
        # Circuit Court Clerks" (2 December 2016), or a county's CEB-13 statement where the consolidation has no
        # page for it, read from the scanned filings kept by OpenElections (openelections-sources-in, 2016/; file
        # and page on each row). Each is kept only by the exact-total rule like any other.
        taken = collections.defaultdict(lambda: collections.defaultdict(collections.Counter))
        for r in csv.DictReader(open(read, encoding="utf-8")):
            taken[f"{year}-IN-state_{r['office']}-{r['district']}"][r["county_fips"]][r["column"]] += int(r["votes"])
        out.update(taken)
    return out


ESTIMATED = set()   # races whose county rows hold votes divided in proportion (Maine's statewide overseas ballots)
# county rows a read file takes from a source other than the state's office (a newspaper's count where no certified
# county figure was found: Arkansas 2012 House 6), by (race, county); such a race is taken where each certified line
# is within the build's rule (5 votes or 0.1%) of the file's column, not only where it is equal
ROW_SOURCE = {}
MAINE = {2012: ("2012_statesenate.xls", "2012_sr.xls"), 2014: ("2014_statesenatorgen.xlsx", "2014_legislaturegen.xlsx"), 2018: ("2018_StateSenate11-6.xlsx", "2018_State-Rep11-6.xlsx"),
         2016: ("2016_statesenate16corr.xlsx", "2016_staterep16.xlsx"), 2022: ("2022_State_Senate.xlsx", "2022_Rep_to_the_Legislature.xlsx"),
         2024: ("2024_State_Senator_FINAL.xlsx", "2024_Rep_to_the_Legislature_FINAL_Corrected.xlsx")}
MAINE_COUNTY = {c: f"23{2 * i + 1:03d}" for i, c in enumerate("AND ARO CUM FRA HAN KEN KNO LIN OXF PEN PIS SAG SOM WAL WAS YOR".split())}


def maine(year, county_id):
    """The Secretary of State's tabulations by municipality (maine.gov/sos, one workbook per chamber), kept under
    raw/ME/. Each row carries its district and county code. The "STATE UOCAVA" row of a district (overseas and
    military ballots counted by the state) has no county: in a district inside one county it is that county's;
    in any other it is divided among the district's counties in proportion to the candidate's votes there, and
    the race is marked estimated."""
    out = {}
    for chamber, name in zip(("senate", "house"), MAINE[year]):
        name, sheet = name if isinstance(name, tuple) else (name, 0)
        ws = [[None if c == "" else c for c in r] for r in _sheet_rows(os.path.join(OUT, "raw", "ME", name), sheet)]
        names, in_head = [], False
        table = collections.defaultdict(lambda: collections.defaultdict(collections.Counter))
        loose = collections.defaultdict(collections.Counter)
        for row in ws:
            row = list(row)
            district = row[0] if row else None
            is_data = isinstance(district, (int, float)) or (isinstance(district, str) and district.strip().isdigit())
            if not is_data:
                texts = [c for c in row[3:] if isinstance(c, str) and c.strip()]
                if texts and not in_head:
                    names = [c.strip().upper() if isinstance(c, str) and c.strip() and c.strip().upper() not in ("BLANK", "TBC", "TOTAL VOTES CAST", "%", "TOTAL") else None for c in row]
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


def _person(text):
    """A candidate's party lines as one column: the party label before the name ("DEM Ryan Thompson") and a
    suffix are dropped, and the name is its first and last words ("David J Mack III" and "David Mack")."""
    words = [w for w in re.sub(r"^(?:[A-Z]{3}\s+)", "", (text or "").strip()).upper().replace(",", " ").split() if w.strip(".") not in ("JR", "SR", "II", "III", "IV")]
    return " ".join([words[0], words[-1]]) if len(words) > 1 else " ".join(words)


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
                    out[rid][county_id(c.get("name")) or c.get("name")][_person(choice.get("text"))] += int(c.get("votes") or 0)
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


ALABAMA = {2014: None, 2018: None}
ALABAMA_CANVASS = {}  # the certified canvass grid, tried when the county workbooks do not give back the totals


def alabama(year, county_id):
    """The Secretary of State's official precinct results of the 2018 general election, one workbook per county
    (2018-Official-General-Precinct-Results.zip, kept unpacked under raw/AL/2018/): a row per contest and
    candidate with a column per precinct; the county figure is the row's sum. Over and under votes are left out."""
    out = collections.defaultdict(lambda: collections.defaultdict(collections.Counter))
    if year == 2018:
        names = {r["name"] for r in csv.DictReader(open(os.path.join(STD, "places", "counties.csv"), encoding="utf-8")) if r["state"] == "AL"}
        grid, _ = alabama_canvass(os.path.join(OUT, "raw", "AL", "2018-Official-General-Election-Results-Certified-2018-11-27.pdf"), year, names)
        ALABAMA_CANVASS.update({rid: {county_id(c) or c: v for c, v in cs.items()} for rid, cs in grid.items()})
    else:
        ALABAMA_CANVASS.clear()
    # 2014: the certified canvass of 24 November 2014 (2014GeneralResults-WithWriteIn.pdf, an OCR'd scan; the House
    # grid has districts down and counties across, the Senate grid the other way) for the races the county
    # workbooks do not give back, read into raw/AL/2014-canvass-read.csv (every candidate's counties add up to
    # the canvass's Total column). 2018: rows of the canvass grid its word positions miss (a county printed
    # "Henryl", rows with a dash for no write-ins), added to the grid read above.
    path = os.path.join(OUT, "raw", "AL", f"{year}-canvass-read.csv")
    if os.path.exists(path):
        for r in csv.DictReader(open(path, encoding="utf-8")):
            rid = f"{year}-AL-state_{r['office']}-{r['district']}"
            ALABAMA_CANVASS.setdefault(rid, {}).setdefault(county_id(r["county"]) or r["county"], collections.Counter())[r["candidate"]] += int(r["votes"])
    for path in sorted(glob.glob(os.path.join(OUT, "raw", "AL", str(year), f"{year}-General-*.xls*"))):
        name = re.sub(r"[_-]", " ", os.path.basename(path).split("General-", 1)[1].rsplit(".", 1)[0])
        county = county_id(name) or name
        for row in _sheet_rows(path)[1:]:
            m = re.match(r"STATE (SENATOR|REPRESENTATIVE), DISTRICT (?:NO\. ?)?(\d+)\s*$", str(row[0]).strip())
            cand = str(row[2]).strip()
            if not m or cand.upper() in ("OVER VOTES", "UNDER VOTES"):
                continue
            rid = f"{year}-AL-state_{'senate' if m.group(1) == 'SENATOR' else 'house'}-{int(m.group(2))}"
            out[rid][county][cand.upper() + " " + str(row[1]).strip()] += sum(
                int(c) for c in row[3:] if isinstance(c, (int, float)) or (isinstance(c, str) and c.strip().isdigit()))
    return out


NEW_JERSEY = {2015: None, 2019: None, 2021: None, 2023: None, 2025: None}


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
        kind = os.path.basename(path).split("-")[1]  # "district" (both chambers), "assembly" or "senate"
        if len(width) == 1:
            for chamber in {"assembly": ("house",), "senate": ("senate",)}.get(kind, ("house", "senate")):
                out[f"{year}-NJ-state_{chamber}-{district}"] = table
    return out


NEW_MEXICO = {2020: "2020 LGX Results.xlsx", 2022: "2022 LGX Results.xlsx", 2024: "2024 LGX Results.xlsx"}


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


def new_mexico_read(year, county_id, out):
    """Races the user copied from the Secretary of State's results pages (raw/NM/{year}-read.csv: race, county,
    candidate, votes) replace the file's: 2012 House 42 (Taos, which the canvass misses) and 2020 House 53 (the
    recount, which the race's totals hold; the workbook is the count before it)."""
    path = os.path.join(OUT, "raw", "NM", f"{year}-read.csv")
    if not os.path.exists(path):
        return out
    rows = list(csv.DictReader(open(path, encoding="utf-8")))
    for rid in {f"{year}-NM-state_{r['race']}" for r in rows}:
        out[rid] = collections.defaultdict(collections.Counter)
    for r in rows:
        out[f"{year}-NM-state_{r['race']}"][county_id(r["county"])][r["candidate"].upper()] += int(r["votes"])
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
              2016: ("2016-senate.xls", "2016-assembly.xls"), 2020: ("2020-senate.xlsx", "2020-assembly.xlsx"),
              2022: ("2022-senate.xlsx", "2022-assembly.xlsx")}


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


LOUISIANA = {2015: ("20151024", "20151121"), 2019: ("20191012", "20191116"), 2023: ("20231014", "20231118")}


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


UTAH = {2016: "2016.xlsx", 2018: "2018.xlsx", 2020: "2020.xlsx", 2022: "2022-read.csv"}


def utah(year, county_id):
    """The Lieutenant Governor's statewide canvass workbook (vote.utah.gov, historical election results), kept
    under raw/UT/: the four legislative sheets, a row per county and a column per candidate, the district named
    above its first candidate."""
    import openpyxl
    out = _blank()
    if UTAH[year].endswith(".csv"):
        # 2022's canvass is posted only as a signed scan: the multi-county races the precinct sums do not give
        # back are read by eye from it (the page is on each row), and kept only by the exact-total rule.
        for r in csv.DictReader(open(os.path.join(OUT, "raw", "UT", UTAH[year]))):
            out[f"{year}-UT-state_{r['office']}-{r['district']}"][county_id(r["county"])][r["column"]] += int(r["votes"])
        return out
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


NEVADA = {2012: "2012.txt", 2014: "2014.txt", 2016: "2016.txt", 2020: "2020.txt", 2022: "2022.txt"}
NEVADA_COUNTIES = ["Carson City", "Churchill", "Clark", "Douglas", "Elko", "Esmeralda", "Eureka", "Humboldt", "Lander",
                   "Lincoln", "Lyon", "Mineral", "Nye", "Pershing", "Storey", "Washoe", "White Pine"]


def nevada(year, county_id):
    """The Secretary of State's statewide general election results page (nvsos.gov), copied by the user into
    raw/NV/{year}.txt: a block per race headed "State Senate, District N" or "State Assembly, District N", a row
    per candidate with percent, total and the seventeen counties in a fixed order ("N/A" where the district has
    none of the county). 2014 to 2022 keep only the multi-county races still without county rows."""
    out = _blank()
    rid = None
    for line in open(os.path.join(OUT, "raw", "NV", NEVADA[year]), encoding="utf-8"):
        m = re.match(r"State (Senate|Assembly), District (\d+)\s*$", line.strip())
        if m:
            rid = f"{year}-NV-state_{'senate' if m.group(1) == 'Senate' else 'house'}-{int(m.group(2))}"
            continue
        f = line.rstrip("\n").split("\t")
        if rid and len(f) == 20 and f[1].endswith("%"):
            for name, v in zip(NEVADA_COUNTIES, f[3:]):
                if v.strip() != "N/A":
                    out[rid][county_id(name)][f[0].strip().upper()] += int(v.replace(",", ""))
    return out


ALASKA = {2012: "2012-read.csv", 2022: "2022-rcv-final.csv", 2024: "2024-rcv-final.csv", 2026: "2026-rcv-final.csv"}
# Races whose FIRST round is taken from the cast vote record too (raw/AK/{year}-rcv-first.csv), scaled to the
# certified first round: the precinct file holds the count from before the recount, one or two votes a candidate off
# the certified round, so the exact rule cannot take it (2026-12-31).
AK_FIRST_FROM_CVR = {"2022-AK-state_senate-E"}


def alaska_rcv(year):
    out = _blank()
    _alaska_cvr_round(year, ALASKA[year], "general", "", None, out)
    first = ALASKA[year].replace("-rcv-final.csv", "-rcv-first.csv")
    if os.path.exists(os.path.join(OUT, "raw", "AK", first)):
        _alaska_cvr_round(year, first, "rcv_first", " |first", AK_FIRST_FROM_CVR, out)
    return out


def _alaska_cvr_round(year, fname, rnd, suffix, only, out):
    """One round's CVR ballots by borough (fname), each candidate's scaled to the certified figure of round `rnd`;
    columns are the race's names (+ suffix). A write-in line is scaled with no closeness test: the CVR counts every
    write-in mark, the certified round only those counted for a candidate."""
    ballots = collections.defaultdict(lambda: collections.defaultdict(float))  # race -> (borough, CVR name) -> ballots
    for r in csv.DictReader(open(os.path.join(OUT, "raw", "AK", fname), encoding="utf-8")):
        if only is None or r["race_id"] in only:
            ballots[r["race_id"]][(r["county_fips"], r["candidate"])] += float(r["ballots"])
    held, decided_later = collections.defaultdict(list), set()
    for t in csv.DictReader(open(os.path.join(STD, "totals", f"{year}.csv"), encoding="utf-8")):
        if t["race_id"] in ballots and t["round"] == rnd and float(t["votes"] or 0) > 0:
            held[t["race_id"]].append(t)
        if t["round"] == "rcv_first":
            decided_later.add(t["race_id"])  # a race won in round 1 keeps its first choices: the precincts give those exactly
    def last(name):  # "Coulombe, Julie" (the CVR) or "Julie Coulombe" (the race): the surname, letters only
        name = name.split(",")[0] if "," in name else re.sub(r"\s+(JR|SR|II|III)\.?$", "", name.strip(), flags=re.I).split()[-1]
        return re.sub(r"[^A-Z]", "", name.upper())
    for rid, b in ballots.items():
        if rid not in decided_later:
            continue
        names = {n for _, n in b}
        match = {}
        for t in held[rid]:
            hit = [n for n in names if last(n) == last(t["name_as_filed"])]
            if len(hit) == 1:
                match[t["name_as_filed"]] = (hit[0], int(float(t["votes"])))
        if len(match) != len(held[rid]) or len(match) != len(names):
            continue
        cvr_total = {n: sum(v for (c, m), v in b.items() if m == n) for n in names}
        if any(abs(cvr_total[n] - v) > 0.05 * v for n, v in match.values() if last(n) != "WRITEIN"):
            continue
        boroughs = sorted({c for c, _ in b})
        if len(boroughs) > 1:
            ESTIMATED.add(rid)
        for filed, (n, v) in match.items():
            shares = [(v * b.get((c, n), 0) / cvr_total[n], c) for c in boroughs]
            left = v - sum(int(x) for x, _ in shares)
            for i, (x, c) in enumerate(sorted(shares, key=lambda x: (-(x[0] - int(x[0])), x[1]))):
                out[rid][c][filed.upper() + suffix] += int(x) + (1 if i < left else 0)


def alaska(year, county_id):
    """Alaska counts by precinct and House district, never by borough. raw/AK/{year}-read.csv holds the precinct
    rows of the Division of Elections' official statements of votes cast (data-entry/precincts/raw/official/ak/,
    the recount statements where there was a recount; file on each row) for the races the precinct tables do not
    give back. Each precinct is placed in its borough or census area as for every other Alaska race
    (scripts/project2012/build-alaska-boroughs.py, the 2012 plan), and a House district's absentee, early and
    question ballots are divided among the district's boroughs in proportion to the candidate's precinct votes
    there; a race whose districts span more than one borough is marked estimated.

    2022, 2024 and 2026: raw/{year}-rcv-final.csv, the ranked-choice races' final round by borough from the Division's
    cast vote record (scripts/build-alaska-leg-rcv-boroughs.py). The CVR lacks the hand-counted ballots (and the
    2024 export precedes certification), so each finalist's borough ballots are scaled to the certified final
    round (largest remainder) and a race in more than one borough is marked estimated. A race is read only where
    its finalists are the race's lines and the CVR's final round is within 5% of each certified figure (the 2024 export runs 1 to 5% over)."""
    if ALASKA[year].endswith("-rcv-final.csv"):
        return alaska_rcv(year)
    import importlib.util
    spec = importlib.util.spec_from_file_location("ak_boroughs", os.path.join(OUT, "..", "..", "scripts", "project2012", "build-alaska-boroughs.py"))
    A = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(A)
    _, by_name = A.borough_index()
    rows = list(csv.DictReader(open(os.path.join(OUT, "raw", "AK", ALASKA[year]), encoding="utf-8")))
    placed = A.place(year, sorted({r["precinct"] for r in rows if not A.PSEUDO.match(r["precinct"])}), by_name)
    out = _blank()
    for race in sorted({r["race"] for r in rows}):
        rid = f"{year}-AK-state_{race}"
        boroughs = set()
        for cand in sorted({r["candidate"] for r in rows if r["race"] == race}):
            mine = [r for r in rows if r["race"] == race and r["candidate"] == cand]
            inside = collections.defaultdict(collections.Counter)      # district -> borough -> votes
            for r in mine:
                if not A.PSEUDO.match(r["precinct"]):
                    inside[r["precinct"][:2]][placed[r["precinct"]][0]] += int(r["votes"])
            for r in mine:
                m = A.PSEUDO.match(r["precinct"])
                if not m:
                    out[rid][placed[r["precinct"]][0]][cand.upper()] += int(r["votes"])
                    continue
                base = inside[m.group(1).zfill(2)]
                whole, pool = sum(base.values()), int(r["votes"])
                if not pool:
                    continue
                shares = sorted(((pool * v / whole, b) for b, v in base.items()), key=lambda x: (-(x[0] - int(x[0])), x[1]))
                left = pool - sum(int(x[0]) for x in shares)
                for i, (x, b) in enumerate(shares):
                    out[rid][b][cand.upper()] += int(x) + (1 if i < left else 0)
            boroughs |= {b for d in inside.values() for b in d}
        if len(boroughs) > 1:
            ESTIMATED.add(rid)
    return out


MICHIGAN = {y: f"{y}_by_county.txt" for y in (2016, 2020, 2022)}


def michigan(year, county_id):
    """The Secretary of State's results by county of the general election (mielections.us, the "CENR by county"
    text file, supplied by the user), kept under raw/MI/{year}_by_county.txt: tab-separated, a row per county,
    office and candidate. Office 7 is State Senator and 8 State Representative; partial-term specials are left
    to the special list."""
    out = _blank()
    rows = open(os.path.join(OUT, "raw", "MI", MICHIGAN[year]), encoding="latin-1").read().split("\n")
    for line in rows[2:]:
        f = line.split("\t")
        if len(f) < 15 or f[1] not in ("7", "8") or "Partial Term" in f[6]:
            continue
        m = re.match(r"(\d+)", f[6])
        if m and county_id(f[5]):
            name = f"{f[11]} {f[10]}".strip().upper()
            out[f"{year}-MI-state_{'senate' if f[1] == '7' else 'house'}-{int(m.group(1))}"][county_id(f[5])][name] += int(f[14] or 0)
    return out


MISSOURI = {y: f"{y}.pdf" for y in (2012, 2016, 2018, 2022)}


def missouri(year, county_id):
    """The Secretary of State's official results of the general election (sos.mo.gov, supplied by the user), kept
    under raw/MO/{year}.pdf: under each "State Senator - District N" (2012) or "State Senator / District N"
    heading a row per county with a column per candidate and the total. Columns are numbered in their order.
    Kansas City, its own election authority, is added to Jackson County."""
    out = _blank()
    text = subprocess.run(["pdftotext", "-layout", os.path.join(OUT, "raw", "MO", MISSOURI[year]), "-"],
                          capture_output=True, text=True).stdout
    rid, office = None, None
    for line in text.split("\n"):
        t = line.strip()
        m = re.match(r"\*?State (Senator|Representative)\s+-\s+District (\d+)\b", t)
        if m:
            rid = f"{year}-MO-state_{'senate' if m.group(1) == 'Senator' else 'house'}-{int(m.group(2))}"
            continue
        m = re.match(r"State (Senator|Representative)\s{2,}", t)
        if m:
            office, rid = m.group(1), None
            continue
        m = re.match(r"District (\d+)\s", t)
        if m and office:
            rid, office = f"{year}-MO-state_{'senate' if office == 'Senator' else 'house'}-{int(m.group(1))}", None
            continue
        m = re.match(r"([A-Z][A-Za-z .'-]+?)\s{2,}((?:\d+\s+)*\d+)$", t)
        if rid and m:
            name, cells = m.group(1).strip(), [int(c) for c in m.group(2).split()]
            name = "Jackson" if name == "Kansas City" else name  # the Kansas City Election Board: the city's part of Jackson County
            if name == "Total":
                rid = None
            elif county_id(name) and len(cells) > 1 and sum(cells[:-1]) == cells[-1]:
                for i, v in enumerate(cells[:-1]):
                    out[rid][county_id(name)][f"COLUMN {i + 1}"] += v
    return out


KENTUCKY = {2012: "2012.pdf", 2014: "2014.pdf", 2016: "2016.pdf", 2018: "2018-read.csv", 2020: "2020.pdf",
            2022: "2022-read.csv"}  # 2018 and 2022 are scans without text


def kentucky(year, county_id):
    """The State Board of Elections' certified results of each general election (elect.ky.gov), kept under
    raw/KY/: a table per race, a row per county and a column per candidate. Columns are read by their order."""
    out = _blank()
    if KENTUCKY[year].endswith(".csv"):
        # Figures read by eye from the certified results' scanned pages (the page is in the file), for the
        # races the precinct sums do not give back; each is kept only by the exact-total rule like any other.
        for r in csv.DictReader(open(os.path.join(OUT, "raw", "KY", KENTUCKY[year]))):
            out[f"{year}-KY-state_{r['office']}-{r['district']}"][county_id(r["county"])][r["column"]] += int(r["votes"])
        return out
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


DELAWARE = {2016: "2016-stwres.html", 2018: "2018-stwres.html"}


def delaware(year, county_id):
    """The Department of Elections' statewide results by election district (elections.delaware.gov results
    archive, "stwres"), kept under raw/DE/. A block per race and representative district: a row per election
    district ("ED-RD") with the total, then machine, absentee and total votes for each candidate. An election
    district's county is read from the year's precinct table of the standard, whose ids carry the same codes."""
    import html
    import pandas as pd
    ids = pd.read_parquet(os.path.join(ROOT, "data", "standard", "precinct", str(year), "DE.parquet"), columns=["place_id"]).place_id.unique()
    county = {p.split("~")[1].replace("_", "-"): p.split("-")[1] for p in ids if "~" in p}
    out = _blank()
    text = html.unescape(re.sub(r"<[^>]+>", "\n", open(os.path.join(OUT, "raw", "DE", DELAWARE[year]), encoding="latin-1").read()))
    rid = None
    for line in text.split("\n"):
        t = line.strip()
        m = re.match(r"STATE (SENATOR|REPRESENTATIVE) DISTRICT (\d+)$", t)
        if m:
            rid = f"{year}-DE-state_{'senate' if m.group(1) == 'SENATOR' else 'house'}-{int(m.group(2))}"
            continue
        m = re.match(r"(\d\d-\d\d)\s+([\d,\s]+)$", t)
        if m and rid:
            nums = [_n(x) for x in m.group(2).split()]
            if (len(nums) - 1) % 3 == 0 and sum(nums[3::3]) == nums[0]:
                for i, v in enumerate(nums[3::3]):
                    out[rid][county.get(m.group(1), "ED " + m.group(1))][str(i)] += v
        elif t and not re.match(r"(District|RD Tot|Cand Tot|M/C|DEMOCRATIC|REPUBLICAN|[A-Z' ]+$)", t) and not t[:2].isdigit():
            rid = None
        elif re.match(r"[A-Z]", t) and not re.match(r"(District|RD Tot|Cand Tot|M/C)", t) and re.search(r"(PRESIDENT|GOVERNOR|CONGRESS|COMMISSIONER|COUNTY|COUNCIL|MAYOR|SHERIFF|CLERK|REGISTER|RECORDER|WILLS|TREASURER|AUDITOR|ATTORNEY)", t) and "  " not in t:
            rid = None
    return out


SOUTH_DAKOTA = {2016: ("2016.pdf", 18, 27), 2018: ("2018.pdf", 29, 39), 2020: ("2020.pdf", 20, 29), 2022: ("2022.pdf", 36, 49), 2024: ("2024.pdf", 30, 44)}


def south_dakota(year, county_id):
    """The Secretary of State's election returns booklet (sdsos.gov archive), kept under raw/SD/: the general
    election's legislative pages, small tables set side by side, each from a "County" heading down to a "Total"
    row. Tables are read by word position. A table is given to the race whose Democratic and Republican
    certified totals all stand in its Total row (the booklet's headings wrap and are not read)."""
    import html
    f, first, last = SOUTH_DAKOTA[year]
    text = subprocess.run(["pdftotext", "-bbox", "-f", str(first), "-l", str(last), os.path.join(OUT, "raw", "SD", f), "-"],
                          capture_output=True, text=True).stdout
    held = collections.defaultdict(set)
    for r in csv.DictReader(open(os.path.join(STD, "totals", f"{year}.csv"), encoding="utf-8")):
        if f"-SD-state_" in r["race_id"] and r["round"] == "general" and r["party"] in ("D", "R") and r["votes"] not in ("", "0"):
            held[r["race_id"]].add(int(r["votes"]))
    out = _blank()
    for page in text.split("<page ")[1:]:
        words = [(float(a), float(b), html.unescape(t)) for a, b, t in
                 re.findall(r'<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="[\d.]+" yMax="[\d.]+">([^<]*)</word>', page)]
        heads = [w for w in words if w[2] == "County"]
        for x0, y0, _ in heads:
            ends = sorted((y, x) for x, y, t in words if t == "Total" and abs(x - x0) < 40 and y > y0)
            if not ends:
                continue
            y1 = ends[0][0]
            x0 = min(x0, ends[0][1])
            right = [x for x, y, t in words if t in ("County", "Total") and x > x0 + 30 and y0 - 60 < y < y1 + 6]
            xr = min(right) if right else 1e9
            lines = collections.defaultdict(list)
            for x, y, t in words:
                if x0 - 4 <= x < xr - 2 and y0 < y <= y1 + 2:
                    lines[round(y / 3)].append((x, t))
            rows = []
            for k in sorted(lines):
                ws = [t for _, t in sorted(lines[k])]
                nums = [w for w in ws if re.fullmatch(r"[\d,]+", w)]
                name = " ".join(w for w in ws if not re.fullmatch(r"[\d,]+", w))
                if nums and name:
                    rows.append((name, [_n(n) for n in nums]))
            if not rows or rows[-1][0] != "Total":
                continue
            total = rows[-1][1]
            races = [rid for rid, v in held.items() if v <= set(total)]
            if len(races) == 1 and all(len(n) == len(total) for _, n in rows):
                for name, nums in rows[:-1]:
                    for i, v in enumerate(nums):
                        out[races[0]][county_id(name) or name][str(i)] += v
    return out


TENNESSEE = {2012: ("2012-TNSenateCountyTotals.pdf", "2012-TNHouseCountyTotals.pdf")}


def tennessee(year, county_id):
    """The Division of Elections' county totals of each state senate and house district (sos.tn.gov archived
    results), kept under raw/TN/: a page per district, a row per county, a column per candidate in order."""
    out = _blank()
    for f in TENNESSEE[year]:
        text = subprocess.run(["pdftotext", "-layout", os.path.join(OUT, "raw", "TN", f), "-"], capture_output=True, text=True).stdout
        rid, names = None, {}
        for line in text.split("\n"):
            t = line.strip()
            m = re.match(r"Tennessee (Senate|House of Representatives) District (\d+)$", t)
            if m:
                rid = f"{year}-TN-state_{'senate' if m.group(1) == 'Senate' else 'house'}-{int(m.group(2))}"
                names = {}
                continue
            for n, who, party in re.findall(r"(\d+) \. (.+?) - \((\w+)\)", t):
                names[int(n) - 1] = f"{who.strip().upper()} ({ {'D': 'DEM', 'R': 'REP'}.get(party, party) })"
            m = re.match(r"([A-Z][A-Z .']+?)\s{2,}([\d,]+(?:\s+[\d,]+)*)$", t)
            if rid and m and m.group(1) != "DISTRICT TOTALS":
                for i, v in enumerate(m.group(2).split()):
                    out[rid][county_id(m.group(1)) or m.group(1)][names.get(i, str(i))] += _n(v)
    return out


ARKANSAS = {2012: None, 2022: "2022-FullDataFile.json"}


def arkansas(year, county_id):
    """The Secretary of State's official results feed (arkansas.tally-enr.com, the election's full data file),
    kept under raw/AR/: each contest's counties with each candidate's votes. Races the user copied from the
    Secretary of State's county pages (raw/AR/{year}-read.csv: race, county, candidate, votes; checked against the
    pages' totals) replace the feed's: the 2022 feed lists some White County precincts of Senate 18 twice. A row
    may name its own source (2012 House 6: Union County certified, Ouachita and Columbia the Magnolia Reporter's
    unofficial count, 3 votes short of the certified totals)."""
    out = _blank()
    read = os.path.join(OUT, "raw", "AR", f"{year}-read.csv")
    pages = list(csv.DictReader(open(read, encoding="utf-8"))) if os.path.exists(read) else []
    for r in pages:
        out[f"{year}-AR-state_{r['race']}"][county_id(r["county"]) or r["county"]][r["candidate"].upper()] += int(r["votes"])
        if r.get("source"):
            ROW_SOURCE[(f"{year}-AR-state_{r['race']}", county_id(r["county"]))] = r["source"]
    if not ARKANSAS[year]:
        return out
    done = {f"{year}-AR-state_{r['race']}" for r in pages}
    doc = json.load(open(os.path.join(OUT, "raw", "AR", ARKANSAS[year]), encoding="utf-8"))
    for c in doc["ContestData"]:
        m = re.match(r"State (Senate|Representative) District (\d+)$", c["ContestName"].strip())
        if not m:
            continue
        rid = f"{year}-AR-state_{'senate' if m.group(1) == 'Senate' else 'house'}-{int(m.group(2))}"
        if rid in done:
            continue
        for k in c["Counties"]:
            for cand in k["Candidates"]:
                out[rid][county_id(k["CountyName"]) or k["CountyName"]][cand["Name"].upper()] += int(cand["TotalVotes"])
    return out


OREGON = {y: f"{y} General Election Official Results.pdf" for y in (2014, 2016, 2018, 2020, 2022, 2024)}


def oregon(year, county_id):
    """The Secretary of State's official results of each general election (the abstract of votes, from the state
    records search at records.sos.state.or.us), kept under raw/OR/: under "State Senator" or "State
    Representative" a table per district, a row per county, a column per candidate in order (the last is the
    miscellaneous write-ins)."""
    out = _blank()
    text = subprocess.run(["pdftotext", "-layout", os.path.join(OUT, "raw", "OR", OREGON[year]), "-"], capture_output=True, text=True).stdout
    office, rid = None, None
    for line in text.split("\n"):
        t = line.strip()
        if re.match(r"State (Senator|Representative)\b", t):
            office, rid = ("senate" if "Senator" in t else "house"), None
            t = re.sub(r"^State (Senator|Representative)\s*", "", t)
        m = re.match(r"(\d+)(?:st|nd|rd|th) District\b", t)
        if m and office:
            rid = f"{year}-OR-state_{office}-{int(m.group(1))}"
            continue
        m = re.match(r"([A-Z][A-Za-z ]+?)\s{2,}([\d,]+(?:\s+[\d,]+)*)$", t)
        if rid and m and county_id(m.group(1)):
            for i, v in enumerate(m.group(2).split()):
                out[rid][county_id(m.group(1))][str(i)] += _n(v)
        elif re.match(r"(United States|Governor|Secretary of State|State Treasurer|Attorney General|Judge|Commissioner|District Attorney|Measure|State Measure|President|Representative in Congress|US |Labor)", t):
            office, rid = None, None
    return out


ARIZONA = {2014: "2014 general election canvass.pdf", 2018: "2018-read.csv", 2022: "2022 general election canvass.pdf", 2024: "2024-read.csv"}  # 2018 and 2024 are scans: read by eye
AZ_COUNTIES = "Apache, Cochise, Coconino, Gila, Graham, Greenlee, La Paz, Maricopa, Mohave, Navajo, Pima, Pinal, Santa Cruz, Yavapai, Yuma".split(", ")


def arizona(year, county_id):
    """The Secretary of State's official canvass (supplied as the state's file), kept under raw/AZ/: under each
    "State Senator - District No. N" or "State Representative - District No. N" a row per candidate with the
    fifteen counties across in alphabetical order ("---" where the district has no part of the county) and
    the total. The 2018 and 2024 canvasses are scans without text: the open races were read from the page images
    into raw/AZ/{year}-read.csv (office, district, candidate, party, county, votes, page), each row checked against
    the canvass's own total column."""
    out = _blank()
    if ARIZONA[year].endswith(".csv"):
        for r in csv.DictReader(open(os.path.join(OUT, "raw", "AZ", ARIZONA[year]), encoding="utf-8")):
            rid = f"{year}-AZ-state_{r['office']}-{int(r['district'])}"
            out[rid][county_id(r["county"]) or r["county"]][f"{r['candidate'].upper()} ({r['party']})"] += int(r["votes"])
        return out
    text = subprocess.run(["pdftotext", "-layout", os.path.join(OUT, "raw", "AZ", ARIZONA[year]), "-"], capture_output=True, text=True).stdout
    rid = None
    for line in text.split("\n"):
        t = line.strip()
        m = re.match(r"State (Senator|Representative) - District No\. (\d+)", t, re.I)
        if m:
            rid = f"{year}-AZ-state_{'senate' if m.group(1).lower() == 'senator' else 'house'}-{int(m.group(2))}"
            continue
        m = re.match(r"\(([A-Z]{3})\)\s+(.+?)\s{2,}((?:(?:---|[\d,]+)\s+){15}[\d,]+)$", t)
        if m and rid:
            cells = m.group(3).split()
            if sum(_n(c) for c in cells[:15] if c != "---") == _n(cells[15]):
                for c, v in zip(AZ_COUNTIES, cells):
                    if v != "---":
                        out[rid][county_id(c) or c][f"{m.group(2).strip(' *').upper()} ({m.group(1)})"] += _n(v)
        elif t and not t.startswith("(") and re.match(r"[A-Z][A-Za-z]", t) and " - " in t:
            rid = None
    return out


ELSTATS = {"CT": {"senate": 48, "house": 49}, "VT": {"senate": 9, "house": 8}}
_TOWNS = {}


def _years(st):
    return {int(y): None for y in {os.path.basename(f)[:4] for f in glob.glob(os.path.join(OUT, "raw", st, "20??_*.csv"))}}


def elstats(st):
    """Connecticut's and Vermont's election history sites (electionhistory.ct.gov, electionarchive.vermont.gov),
    the search export by city or town of one office and year, kept under raw/{ST}/{year}_{office id}.csv: a row
    per race, town, candidate, party and kind of ballot. A candidate's party lines and ballot kinds are added;
    a town's county is read from the standard's precinct tables, whose ids carry both."""
    def reader(year, county_id):
        import pandas as pd
        if st not in _TOWNS:
            _TOWNS[st] = collections.defaultdict(set)
            for path in glob.glob(os.path.join(ROOT, "data", "standard", "precinct", "*", f"{st}.parquet")):
                for place in pd.read_parquet(path, columns=["place_id"]).place_id.astype(str).unique():
                    _, county, rest = place.split("-", 2)
                    if re.fullmatch(r"\d{5}", county):
                        _TOWNS[st][re.sub(r"[^A-Z]", "", rest.split("~")[0].upper())].add(county)
            if st == "VT":  # towns that share a county's name: Essex is in Chittenden County, Washington in Orange, Chittenden in Rutland
                _TOWNS[st].update({"ESSEX": {"50007"}, "WASHINGTON": {"50017"}, "CHITTENDEN": {"50021"}})
        ids = {}
        for r in csv.DictReader(open(os.path.join(STD, "races", f"{year}.csv"), encoding="utf-8")):
            if r["state"] == st and r["office"] in ("state_senate", "state_house") and r["type"] == "regular":
                ids[(r["office"], re.sub(r"[^A-Z0-9]", "", (r["district"] + r["post"]).upper()))] = r["race_id"]
        out = _blank()
        for chamber, office in ELSTATS[st].items():
            path = os.path.join(OUT, "raw", st, f"{year}_{office}.csv")
            if not os.path.exists(path):
                continue
            for r in csv.DictReader(open(path, encoding="utf-8-sig")):
                if not r["election_type"].startswith("General") or r["division_type"] != "City/Town" or r["candidate_name"].startswith("Total "):
                    continue
                rid = ids.get((f"state_{chamber}", re.sub(r"[^A-Z0-9]", "", r["district_name"].upper())))
                if not rid:
                    continue
                county = _TOWNS[st].get(re.sub(r"[^A-Z]", "", r["division_name"].upper()), set())
                where = next(iter(county)) if len(county) == 1 else r["division_name"]
                out[rid][where][r["candidate_name"].strip().upper()] += _n(r["votes"] or "0")
        return out
    return reader


NEW_YORK = {y: None for y in range(2012, 2026, 2)}


def new_york(year, county_id):
    """The State Board of Elections' election results site, the search export by county of both chambers for
    every election since 2012 (raw/NY/2012-2024_by_county.csv, supplied by the user): a row per race, county,
    candidate and party line. A candidate's party lines are added; blank, void and scattering fit no line."""
    out = _blank()
    lines = collections.defaultdict(lambda: collections.defaultdict(lambda: collections.defaultdict(collections.Counter)))
    for r in csv.DictReader(open(os.path.join(OUT, "raw", "NY", "2012-2024_by_county.csv"), encoding="utf-8-sig")):
        if r["election_type"] != "General" or r["election_date"][:4] != str(year) or r["division_type"] != "County" or r["candidate_name"].startswith("Total "):
            continue
        chamber = {"State Senator": "senate", "Member of Assembly": "house"}.get(r["office_name"])
        if chamber and r["district_name"].strip().isdigit() and county_id(r["division_name"]):
            # One person is sometimes entered twice (with and without a middle initial, or with a note in
            # brackets), a party line under each: the column is the first and last name.
            words = [w for w in re.sub(r"\(.*?\)", "", r["candidate_name"]).upper().replace(",", " ").split() if w.strip(".") not in ("JR", "SR", "II", "III", "IV")]
            name = " ".join([words[0], words[-1]]) if len(words) > 1 else " ".join(words)
            rid, cty, v = f"{year}-NY-state_{chamber}-{int(r['district_name'])}", county_id(r["division_name"]), _n(r["votes"] or "0")
            out[rid][cty][name] += v
            lines[rid][name][r["candidate_party_name"].strip()][cty] += v
    # A candidate on several party lines is sometimes held as two lines of the race (a Democratic and a Republican
    # line, or a major party with a minor one folded in): each proper group of the person's party lines is a column
    # too, taken like any other only where its total is exactly a held line's.
    import itertools
    for rid, people in lines.items():
        for name, parties in people.items():
            names = sorted(p for p, v in parties.items() if sum(v.values()) > 0)  # a line with no votes would repeat the person's total
            for k in range(1, len(names)):
                for group in itertools.combinations(names, k):
                    for p in group:
                        for cty, v in parties[p].items():
                            out[rid][cty][f"{name} [{' + '.join(group)}]"] += v
    return out


PENNSYLVANIA = {y: f"{y}.csv" for y in (2012, 2014, 2018, 2020, 2022, 2024)}


def pennsylvania(year, county_id):
    """The Department of State's official returns of a general election, the county extract of both chambers
    (electionreturns.pa.gov, raw/PA/{year}.csv, supplied by the user): a row per county, race and candidate. The
    2012 and 2014 extracts name no candidate, only the party, which is then the column."""
    out = _blank()
    for r in csv.DictReader(open(os.path.join(OUT, "raw", "PA", PENNSYLVANIA[year]), encoding="utf-8-sig")):
        m = re.match(r"(\d+)", r["District Name"])
        chamber = {"Senator in the General Assembly": "senate", "Representative in the General Assembly": "house"}.get(r["Office Name"])
        if m and chamber and county_id(r["County Name"]):
            out[f"{year}-PA-state_{chamber}-{int(m.group(1))}"][county_id(r["County Name"])][(r["Candidate Name"].strip() or r["Party Name"].strip()).upper()] += _n(r["Votes"] or "0")  # 2012, 2014: party only
    return out


VIRGINIA = {y: None for y in (2017, 2019, 2021, 2023, 2025)}


def virginia(year, county_id):
    """The Department of Elections' official results export by precinct (results.elections.virginia.gov), kept
    under data-entry/precincts/raw/official/va/va_{year}.csv: a row per precinct (each locality's central
    absentee and provisional precincts included), candidate and office. Rows are added by locality, whose code
    is the county FIPS code. Write-ins: the export's "WRITE IN VOTES" rows carry the count in WriteInVote (TOTAL_VOTES
    is 0 there); read so since 2026-12-31 (House 56, 63, 74, 85, 95, 98 and Senate 23 of 2023 have 10 to 16% write-ins)."""
    out = _blank()
    for r in csv.DictReader(open(os.path.join(ROOT, "data-entry", "precincts", "raw", "official", "va", f"va_{year}.csv"), encoding="utf-8-sig")):
        chamber = {"House of Delegates": "house", "state-house": "house", "State Senate": "senate", "state-senate": "senate"}.get(r["DistrictType"])
        if r["ElectionType"] != "General" or not chamber or not r["DistrictName"].strip().isdigit():
            continue
        name = r.get("CandidateName") or " ".join(x for x in (r.get("FirstName"), r.get("LastName")) if x)
        # a "WRITE IN VOTES" row holds its count in WriteInVote; its TOTAL_VOTES is 0 (2023 and 2025 exports)
        write_in = name.strip().upper() == "WRITE IN VOTES" and (r.get("WriteInVote") or "").strip() != ""
        out[f"{year}-VA-state_{chamber}-{int(r['DistrictName'])}"]["51" + r["LocalityCode"].zfill(3)][name.strip().upper()] += _n((r["WriteInVote"] if write_in else r["TOTAL_VOTES"]) or "0")
    return out


MINNESOTA = {2012: None, 2014: None, 2016: None}


def minnesota(year, county_id):
    """The Secretary of State's results files (electionresultsfiles.sos.mn.gov/{date}/sthousepct.txt), kept under
    raw/MN/{year}_sthousepct.txt: State Representative results by precinct, semicolon-separated (county number,
    precinct, office, district, candidate, party, ..., votes in the fourteenth field). The county number is the
    state's alphabetical one, so its FIPS code is 2 times it less 1.

    2012 and 2014: the Secretary of State's certified precinct workbooks, kept for the precinct step
    (data-entry/precincts/raw/official/mn/{year}.xlsx, sheet Results). They have columns for the Republican, the DFL
    candidate and write-ins only (MNLEGR, MNLEGDFL, MNLEGWI, MNLEGTOTAL; MNSEN... for the Senate in 2012): a third
    candidate on the ballot (Independence Party and others) is the total less those three, exactly, in every
    district (2012 House 16B, 41B, 59B and Senate 64; 2014 House 41B and 65A)."""
    out = _blank()
    if year in (2012, 2014):
        import openpyxl
        wb = openpyxl.load_workbook(os.path.join(ROOT, "data-entry", "precincts", "raw", "official", "mn", f"{year}.xlsx"), read_only=True)
        rows = wb["Results"].iter_rows(values_only=True)
        head = list(next(rows))
        for row in rows:
            r = dict(zip(head, row))
            if not r.get("COUNTYCODE"):
                continue
            fips = f"{27000 + 2 * int(r['COUNTYCODE']) - 1}"
            for office, pre, dist in (("house", "MNLEG", "MNLEGDIST"), ("senate", "MNSEN", "MNSENDIST")):
                if pre + "TOTAL" not in r or not r.get(dist):
                    continue
                v = {k: int(r.get(pre + k) or 0) for k in ("R", "DFL", "WI", "TOTAL")}
                c = out[f"{year}-MN-state_{office}-{str(r[dist]).lstrip('0')}"][fips]
                c["R"] += v["R"]
                c["DFL"] += v["DFL"]
                c["WI"] += v["WI"]
                c["OTHER"] += v["TOTAL"] - v["R"] - v["DFL"] - v["WI"]
        return out
    for line in open(os.path.join(OUT, "raw", "MN", f"{year}_sthousepct.txt"), encoding="latin-1"):
        f = line.rstrip("\n").split(";")
        if len(f) > 13 and f[1].isdigit():
            out[f"{year}-MN-state_house-{f[5]}"][f"{27000 + 2 * int(f[1]) - 1}"][f[7].strip().upper()] += _n(f[13] or "0")
    return out


GEORGIA = {y: f"{y}.csv" for y in (2012, 2014, 2016, 2018, 2020, 2022, 2024)}


def georgia(year, county_id):
    """The Secretary of State's election results site (results.enr.clarityelections.com / results.sos.ga.gov), the
    county summary files of each general election (supplied by the user as the site's export zips; the State
    Senate and State House rows are kept in raw/GA/{year}.csv with the county file each row came from). 2024 is
    one race (House 139) copied from the site's page by the user. Special elections and special primaries on the
    same ballot are left out. A candidate's name loses the incumbent and party marks the counties print
    differently ("GREG KIRK (I) (REP)", "Greg Kirk (I)")."""
    out = _blank()
    # Races copied by the user from the site's page (raw/GA/{year}-pages.csv) replace the export's rows for that
    # race: the export can mislabel a line (2016 Senate 13, Dodge County's Democratic votes filed under another
    # name) or miss counties (2022 House 145).
    def race(c):
        m = re.search(r"(?i)district\s*0*(\d+)", c)
        if not m or re.search(r"(?i)special|primary", c):
            return None
        return f"{year}-GA-state_{'senate' if re.search(r'(?i)senat', c) else 'house'}-{int(m.group(1))}"
    rows = list(csv.DictReader(open(os.path.join(OUT, "raw", "GA", GEORGIA[year]), encoding="utf-8")))
    pages = os.path.join(OUT, "raw", "GA", f"{year}-pages.csv")
    if os.path.exists(pages):
        paged = list(csv.DictReader(open(pages, encoding="utf-8")))
        taken = {race(r["contest"]) for r in paged}
        rows = [r for r in rows if race(r["contest"]) not in taken] + paged
    for r in rows:
        rid = race(r["contest"])
        if not rid or not county_id(r["county"]):
            continue
        name = re.sub(r"\((I|REP|DEM|LIB|IND|R|D|NP)\)", "", r["choice"], flags=re.I)
        name = re.sub(r"[^A-Z .'-]", " ", name.upper())
        words = [w for w in name.replace(".", " ").split() if w not in ("JR", "SR", "II", "III", "R", "I") and len(w) > 1 or w in ("L", "P")]
        key = " ".join([words[0], words[-1]]) if len(words) > 1 else " ".join(words)
        out[rid][county_id(r["county"])][key] += _n(r["votes"] or "0")
    return out


NORTH_DAKOTA = {y: f"{y}-read.csv" for y in (2016, 2020, 2024)}


def north_dakota(year, county_id):
    """The Secretary of State's results site (results.sos.nd.gov), each race's county breakdown copied by the user
    from the page into raw/ND/{year}-read.csv (race, county, candidate, votes; checked against the page's totals).
    Only the races the precinct tables do not give back."""
    out = _blank()
    for r in csv.DictReader(open(os.path.join(OUT, "raw", "ND", NORTH_DAKOTA[year]), encoding="utf-8")):
        if county_id(r["county"]):
            out[f"{year}-ND-state_{r['race']}"][county_id(r["county"])][r["candidate"].upper()] += int(r["votes"])
    return out


NEW_HAMPSHIRE = {2020: "2020-read.csv"}


def new_hampshire(year, county_id):
    """Races the user copied from the Secretary of State's results by town (raw/NH/{year}-read.csv: race, county,
    town, candidate, votes; checked against the sheet's totals). 2020 Senate 12 is the recount's figures, which
    the race's totals hold. Towns are added up by county."""
    out = _blank()
    for r in csv.DictReader(open(os.path.join(OUT, "raw", "NH", NEW_HAMPSHIRE[year]), encoding="utf-8")):
        if county_id(r["county"]):
            out[f"{year}-NH-state_{r['race']}"][county_id(r["county"])][r["candidate"].upper()] += int(r["votes"])
    return out


COLORADO = {2012: "2012-read.csv"}


def colorado(year, county_id):
    """Races the user copied from the Secretary of State's results by county (raw/CO/{year}-read.csv: race, county,
    candidate, votes; checked against the pages' totals, which the official precinct file agrees with)."""
    out = _blank()
    for r in csv.DictReader(open(os.path.join(OUT, "raw", "CO", COLORADO[year]), encoding="utf-8")):
        if county_id(r["county"]):
            out[f"{year}-CO-state_{r['race']}"][county_id(r["county"])][r["candidate"].upper()] += int(r["votes"])
    return out


WYOMING = {2022: "2022-house.pdf"}


def wyoming(year, county_id):
    """The Secretary of State's official summary of the House races by county (sos.wyo.gov, "Statewide House
    Official Summary", sent by the user), kept under raw/WY/ and read with pdftotext -layout. A page per district:
    the candidates' surnames on the line that carries their parties ("Larson (R)   Banks (D)"), then a row per
    county (a dash where the district has no part of it): the candidates' figures, write-ins, overvotes,
    undervotes."""
    out = _blank()
    text = subprocess.run(["pdftotext", "-layout", os.path.join(OUT, "raw", "WY", WYOMING[year]), "-"],
                          capture_output=True, text=True, check=True).stdout
    rid, names = None, []
    for line in text.split("\n"):
        m = re.match(r"\s*House District (\d+)\s*$", line)
        if m:
            rid, names = f"{year}-WY-state_house-{int(m.group(1))}", []
            continue
        if rid and re.search(r"\([A-Z]{1,3}\)", line):
            names += [n.upper() for n in re.findall(r"(\S+)\s+\([A-Z]{1,3}\)", line)]
            continue
        m = re.match(r"([A-Z][a-z]+(?: [A-Z][a-z]+)?)\s{2,}(.*)$", line)
        if rid and names and m and m.group(1) != "Total" and county_id(m.group(1)):
            figs = m.group(2).split()
            if len(figs) != len(names) + 3 or figs[0] == "-":
                continue
            for name, v in zip(names + ["WRITE-INS", "OVERVOTES", "UNDERVOTES"], figs):
                out[rid][county_id(m.group(1))][name] += _n(v)
    return out


KANSAS = {2012: "2012-read.csv", 2016: "2016-read.csv", 2020: "2020-read.csv"}


def kansas(year, county_id):
    """Races the user copied from the Secretary of State's official general election results (raw/KS/{year}-read.csv:
    race, county, candidate, votes, and a source where the row is not the state's). 2012 Senate 28 lies wholly in
    Sedgwick County on the 2012 lines (the 2012-era district's presidential figures by county and every precinct of
    the official file are Sedgwick's), so the district's totals are Sedgwick's row. 2012 Senate 14: the certified
    results by county, whose Wilson County row is twice the county's count (an error of the state's certification,
    carried into the certified totals); kept as certified (user, 2026-12-30). 2016: the Secretary of State's Senate
    precinct workbook (raw/KS/2016/, sos.ks.gov), added up by county; it has no Sedgwick County rows, which for
    Senate 32 are OpenElections' file of the county's precinct results (Alley 367, Shimkus 124), and the counties
    together give the certified totals exactly. 2016 House 38: Leavenworth County from the Secretary of State's House
    precinct workbook (raw/KS/2016/, which has no Johnson County rows), Johnson County from the county's precinct
    returns (MIT); together the certified totals exactly (Calebcristopher 597 + 216 = 813). 2020 House 37 lies wholly in Wyandotte County (every precinct of the
    race is Wyandotte's), so the race's totals are Wyandotte's row, write-in candidates Frownfelter and Smith included
    (22% and 11% of the vote; user, 2026-12-31: a write-in above 10% gets county rows)."""
    out = _blank()
    if year == 2016:
        import openpyxl
        ws = openpyxl.load_workbook(os.path.join(OUT, "raw", "KS", "2016", "2016_General_Election_Kansas_Senate_Precinct_Level_Results.xlsx"), read_only=True, data_only=True)["Sheet1"]
        for r in ws.iter_rows(values_only=True, min_row=2):
            if r[2] == "Kansas Senate" and r[3] and r[4] and county_id(str(r[0])):
                name = " ".join(reversed([x.strip() for x in str(r[4]).split(",", 1)])).upper()
                out[f"{year}-KS-state_senate-{int(r[3])}"][county_id(str(r[0]))][name] += int(r[6] or 0)
    for r in csv.DictReader(open(os.path.join(OUT, "raw", "KS", KANSAS[year]), encoding="utf-8")):
        if county_id(r["county"]):
            rid = f"{year}-KS-state_{r['race']}"
            out[rid][county_id(r["county"])][r["candidate"].upper()] += int(r["votes"])
            if r.get("source"):
                ROW_SOURCE[(rid, county_id(r["county"]))] = r["source"]
    return out


OHIO = {2012: "2012.xlsx", 2020: "2020.xlsx"}


def ohio(year, county_id):
    """The Secretary of State's official results by county (sos.state.oh.us, "statewide by county" workbook, sent
    by the user), kept under raw/OH/. The "General Assembly" sheet: the first row names each contest above its
    first candidate column, the second names the candidates ("Name (R)"), then a Total and a Percentage row and one
    row per county. The two unexpired-term Senate contests of 2012 (1 and 17, odd districts) are held as the
    seats' races of the year and are read as such. 2020 (raw/OH/2020.xlsx, the November 3, 2020 official canvass,
    sent by the user 2026-12-31) names the sheet "Ohio General Assembly"; its write-ins are columns of their own
    (House 72: McCaulay, Conrad and Leist, the race's lines; Kaitlyn Clark, 742, is not one and is not written)."""
    import openpyxl
    out = _blank()
    wb = openpyxl.load_workbook(os.path.join(OUT, "raw", "OH", OHIO[year]), read_only=True, data_only=True)
    rows = list(wb["General Assembly" if "General Assembly" in wb.sheetnames else "Ohio General Assembly"].iter_rows(values_only=True))
    rid, races = None, {}
    for i, head in enumerate(rows[0]):
        if i < 6:
            continue
        if head:
            m = re.match(r"State (Senator|Representative) - District (\d+)", str(head))
            rid = f"{year}-OH-state_{'senate' if m.group(1) == 'Senator' else 'house'}-{int(m.group(2))}" if m else None
        if rid and rows[1][i]:
            races[i] = (rid, re.sub(r"\s*\([A-Z]+\)\*?$", "", str(rows[1][i])).strip().upper())
    for row in rows[2:]:
        if not row[0] or row[0] in ("Total", "Percentage") or not county_id(str(row[0])):
            continue
        for i, (rid, name) in races.items():
            if isinstance(row[i], (int, float)):
                out[rid][county_id(str(row[0]))][name] += int(row[i])
    return out


def with_read(st, years, reader):
    """A state's reader with races the user copied from the state's results pages laid over it
    (raw/{ST}/{year}-read.csv: race, county, candidate, votes; checked against the pages' totals): a race in the read
    file takes only the read file's rows. Years with a read file and no document are read from it alone. South
    Carolina 2018 House 79 and 80 (the results site refuses automated requests), Washington 2014 House 30 position 2
    (missing from the state's file); Connecticut 2016 House 90, wholly in New Haven County, whose state and precinct
    files add the regular race and the same-day special together: the county row is the race's totals, under their
    own source (a row may name its source); Montana 2016 Senate 26, wholly in Yellowstone County: the county row is
    the race's totals (the canvass page the user supplied doubles each figure; the precincts give back the held totals); West Virginia 2016 Senate 13 (Marion, Monongalia) and House 19 (Wayne; the precinct file leaves out
    Derrick Evans, Libertarian, 1,881), from the Secretary of State's county totals (raw/WV/2016-StateCountyTotals.csv); Texas 2018 House 1, which the Secretary of State's results pages list as
    an unexpired term; Illinois 2022 Senate 2, all in the City of Chicago (Cook County), the sum of the State Board of
    Elections' precinct file (raw/IL/2022-62-800-2ND SENATE-2022GE.csv); Vermont 2016 House Windsor-Orange-1, the recount
    by town (Tunbridge in Orange, Royalton in Windsor), supplied by the user; South Dakota 2016 Senate 8 and 30 and House
    1, 24 and 27, copied from the Secretary of State's booklet pages (the booklet's tables are not read by position for
    these); Georgia 2012 House 145, whose county files print the winner, E. Culver Kidd, two ways ("E. CULVER KIDD(I)(I)",
    "E.CULVER KIDD(I)(Ind"), so his column was split in two; Iowa 2014 Senate 19, wholly in Polk County, whose
    totals are Polk's row (Brett Harvey Nelson, a write-in with 18% of the vote; user, 2026-12-31: a write-in above
    10% gets county rows). Iowa 2014 House 2 and 84, from the Secretary of State's statewide precinct workbook (raw/IA/2014-statewide.xlsx, its
    precincts' Total columns summed by county; user, 2026-12-31). New Mexico 2012 House 36 (Doña Ana) is in raw/NM/2012-read.csv: the canvass reader
    misses Andrew "Andy" Nuñez, independent, 1,858."""
    extra = {int(f[:4]): None for f in os.listdir(os.path.join(OUT, "raw", st)) if re.fullmatch(r"\d{4}-read\.csv", f)} \
        if os.path.isdir(os.path.join(OUT, "raw", st)) else {}

    def read(year, county_id):
        out = reader(year, county_id) if year in years else _blank()
        path = os.path.join(OUT, "raw", st, f"{year}-read.csv")
        if os.path.exists(path):
            rows = list(csv.DictReader(open(path, encoding="utf-8")))
            for rid in {f"{year}-{st}-state_{r['race']}" for r in rows}:
                out[rid] = collections.defaultdict(collections.Counter)
            for r in rows:
                out[f"{year}-{st}-state_{r['race']}"][county_id(r["county"])][r["candidate"].upper()] += int(r["votes"])
                if r.get("source"):
                    ROW_SOURCE[(f"{year}-{st}-state_{r['race']}", county_id(r["county"]))] = r["source"]
        return out
    return {**years, **extra}, read


STATES = {"CO": (COLORADO, colorado), "WY": (WYOMING, wyoming), "KS": (KANSAS, kansas), "OH": (OHIO, ohio), "NH": (NEW_HAMPSHIRE, new_hampshire), "AK": (ALASKA, alaska), "GA": with_read("GA", GEORGIA, georgia), "ND": (NORTH_DAKOTA, north_dakota), "MI": (MICHIGAN, michigan), "MO": (MISSOURI, missouri), "NV": (NEVADA, nevada), "MN": (MINNESOTA, minnesota), "VA": (VIRGINIA, virginia), "NY": (NEW_YORK, new_york), "PA": (PENNSYLVANIA, pennsylvania), "MS": (MISSISSIPPI, mississippi), "FL": (FLORIDA, florida), "NC": (NORTH_CAROLINA, north_carolina), "CA": (CALIFORNIA, california), "LA": (LOUISIANA, louisiana), "UT": (UTAH, utah), "KY": (KENTUCKY, kentucky), "NM": ({**NEW_MEXICO, 2012: None}, lambda y, c: new_mexico_read(y, c, new_mexico_2012(y, c) if y == 2012 else new_mexico(y, c))), "RI": (RHODE_ISLAND, rhode_island), "DE": (DELAWARE, delaware), "CT": with_read("CT", _years("CT"), elstats("CT")), "VT": with_read("VT", _years("VT"), elstats("VT")), "AZ": (ARIZONA, arizona), "OR": (OREGON, oregon), "TN": (TENNESSEE, tennessee), "AR": (ARKANSAS, arkansas), "SD": with_read("SD", SOUTH_DAKOTA, south_dakota), "NJ": (NEW_JERSEY, new_jersey), "AL": (ALABAMA, alabama), "ME": (MAINE, maine), "SC": with_read("SC", SOUTH_CAROLINA, south_carolina), "ID": (IDAHO, idaho), "IN": (INDIANA, indiana), "MA": (MASSACHUSETTS, massachusetts), "TX": with_read("TX", {**TEXAS_OLD, **TEXAS}, texas), "WA": with_read("WA", WASHINGTON, washington), "MT": with_read("MT", {}, None), "WV": with_read("WV", {}, None), "IA": with_read("IA", {}, None), "IL": with_read("IL", {}, None)}


def main():
    write = "--write" in sys.argv
    import unicodedata
    key = lambda s: re.sub(r"[^A-Z]", "", unicodedata.normalize("NFKD", s).upper())  # noqa: E731
    all_counties = list(csv.DictReader(open(os.path.join(STD, "places", "counties.csv"), encoding="utf-8")))
    report = []
    for st, (years, reader) in sorted(STATES.items()):
        by_name = {}
        for r in sorted((r for r in all_counties if r["state"] == st), key=lambda r: r["kind"] == "city"):
            k = key(r["name"])
            # a city sharing its county's name (St. Louis city beside St. Louis County) is printed "... City": the bare name stays the county's
            by_name[k + "CITY" if k in by_name and r["kind"] == "city" else k] = r["county_id"]

        def county_id(printed, by_name=by_name):
            k = key(printed)
            if k in by_name:
                return by_name[k]
            hits = [v for n, v in by_name.items() if n.startswith(k)]  # a report that cuts long names short
            return hits[0] if len(hits) == 1 else None

        ids = {r["county_id"] for r in all_counties if r["state"] == st}  # not by name: a Virginia city can share its county's name
        for year in sorted(years):
            races = {r["race_id"] for r in csv.DictReader(open(os.path.join(STD, "races", f"{year}.csv"), encoding="utf-8"))
                     if r["state"] == st and r["office"] in ("state_house", "state_senate") and r["type"] == "regular" and r["status"] != "no_count" and r["deciding_round"] == "general"}
            cert = collections.defaultdict(list)
            for t in csv.DictReader(open(os.path.join(STD, "totals", f"{year}.csv"), encoding="utf-8")):
                # every round with votes: the general and a first count held beside it (Louisiana's October
                # primary, whose workbook columns carry their own date, so only that count's figures can fit; an
                # Alaska ranked-choice first round, whose columns are marked " |first", AK_FIRST_FROM_CVR)
                if t["race_id"] in races and t["round"] in ("general", "primary", "first_round", "rcv_first"):
                    t["v"] = int(float(t["votes"] or 0))
                    cert[(t["race_id"], t["round"])].append(t)
            rounds_of = collections.defaultdict(list)
            for rid_, rnd_ in sorted(cert, key=lambda k: (k[0], k[1] != "general")):
                if any(t["v"] > 0 for t in cert[(rid_, rnd_)]):
                    rounds_of[rid_].append(rnd_)
            tables, out, why = reader(year, county_id), [], collections.Counter()
            for rid, rnd in [(r, n) for r in sorted(races) for n in (rounds_of.get(r) or ["general"])]:
                table = {c: v for c, v in (tables.get(rid) or {}).items() if sum(v.values()) > 0}
                if st == "AL" and rid in ALABAMA_CANVASS:
                    sums = collections.Counter()
                    for v in table.values():
                        sums.update(v)
                    if any(t["v"] not in sums.values() for t in cert[(rid, rnd)] if t["slot"] in ("D", "R")):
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
                for t in cert[(rid, rnd)]:
                    near = any(k[0] == rid for k in ROW_SOURCE)
                    hits = [c for c, v in sums.items() if (v == t["v"] or near and abs(v - t["v"]) <= max(5, 0.001 * t["v"])) and c not in used]
                    if len(hits) > 1:  # two candidates with the same total (North Dakota 2024 House 14): the one named so
                        surname = re.sub(r"[^A-Z]", "", t["name_as_filed"].upper().split()[-1]) if t["name_as_filed"].split() else ""
                        named = [c for c in hits if surname and surname in re.sub(r"[^A-Z ]", "", str(c).upper()).split()]
                        hits = named if len(named) == 1 else hits
                    if len(hits) == 1 and t["v"] > 0:
                        fit.append((t, hits[0]))
                        used.add(hits[0])
                # a race with no Democratic or Republican line (independents only) is taken when every line with
                # votes fits a column
                # (a line held at 0, as a candidate eliminated before an Alaska final round, is not asked to fit: 2026-12-31)
                major = [t for t in cert[(rid, rnd)] if t["slot"] in ("D", "R") and t["v"] > 0] or [t for t in cert[(rid, rnd)] if t["v"] > 0]
                if not major or any(t not in [f[0] for f in fit] for t in major):
                    # One county, as in the precinct builder: the race lies in one county of the file and the file's
                    # candidates there are within 0.5% of the held Democratic and Republican lines together (a count
                    # from before a recount, Vermont 2016), so each held line is the county's figure, under its own source. Not in
                    # Indiana, which keeps the exact rule (user, 2026-12-30).
                    lines = [t for t in cert[(rid, rnd)] if t["v"] > 0]
                    keys = [(t["name_as_filed"], t["slot"]) for t in lines]
                    want = sum(t["v"] for t in lines if t["slot"] in ("D", "R"))
                    got = sum(v for col, v in sums.items() if not re.search(r"WRITE|UNDER|OVER|BLANK|VOID|SCATTER|TOTAL", str(col).upper()))
                    if st != "IN" and len(table) == 1 and want and abs(got - sum(t["v"] for t in lines)) <= 0.005 * want and len(set(keys)) == len(keys):
                        out += [(rid, rnd, next(iter(table)), t["name_as_filed"], t["slot"], t["v"], t["source"], "") for t in lines]
                        continue
                    why["a major candidate's certified figure is no column's total"] += 1
                    continue
                # one person held as two lines on the same side (New York: a candidate's two minor party lines) cannot
                # have two county rows: such lines are not written
                twice = collections.Counter((t["candidate_id"], t["slot"]) for t, _ in fit if t["candidate_id"])
                fit = [(t, col) for t, col in fit if not t["candidate_id"] or twice[(t["candidate_id"], t["slot"])] == 1]
                # a column that fits no line of the race (a candidate the race does not hold) is not written
                out += [(rid, rnd, c, t["name_as_filed"], t["slot"], table[c][col], ROW_SOURCE.get((rid, c), "state_election_office"), "1" if rid in ESTIMATED else "") for t, col in fit for c in sorted(table) if table[c][col]]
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
            # the same file holds the races the New Hampshire reader above took (Senate, from the state's sheets),
            # written a moment ago in this run: kept beside the House lines
            path = os.path.join(OUT, f"NH-{year}.csv")
            read = [r for r in csv.DictReader(open(path, encoding="utf-8")) if "state_senate" in r["race_id"]] \
                if year in NEW_HAMPSHIRE and os.path.exists(path) else []
            with open(path, "w", newline="", encoding="utf-8") as f:
                w = csv.writer(f, lineterminator="\n")
                w.writerow(["race_id", "round", "county_fips", "candidate", "slot", "votes", "source", "estimated"])
                w.writerows(sorted([(*r, "") for r in out] + [tuple(r[k] for k in ("race_id", "round", "county_fips", "candidate", "slot", "votes", "source", "estimated")) for r in read], key=str))
    if write:
        with open(os.path.join(OUT, "report.csv"), "w", newline="", encoding="utf-8") as f:
            w = csv.writer(f, lineterminator="\n")
            w.writerow(["state", "year", "races", "taken", "not_taken"])
            w.writerows(report)


if __name__ == "__main__":
    main()
