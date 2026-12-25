"""Direct state-source adapters: raw/direct/<ST>.<ext> → Rows (county and precinct; state rows
where the file has them, otherwise build.py sums the counties).

    enhanced_voting   AZ GA ID UT WA   one JSON export: statewide items, then localResults per
                                       county with precinctResults under each option (UT: none)
    ncsbe             NC               results_pct zip: one tab file, every contest by precinct
    mn_sos            MN               allracesbyprecinct.txt, ';'-separated, no header
    hi_oe             HI               media.txt, tab-separated, by precinct split
    results_export    MT               ResultsExport.aspx xlsx (postback), county; see fetch.py
    clarity           SC               Clarity ENR, one detail.xml per county, every contest by precinct
    results_export_counties  SD        ResultsExport.aspx per-county workbooks (postback per county), precinct
    wy_sos            WY               SoS official results zip: precinct-by-precinct workbook, one sheet per county
    al_sos            AL               SoS precinct zip: one .xls per county, a column per precinct
    me_sos            ME               SoS workbooks, one per office: every contest by town (CD-2 by ward, first choices)
    nm_sos            NM               SoS precinct export per contest (postback): a sheet per county; totals CSV for state rows and parties
    ri_boe            RI               Board of Elections results API: statewide totals, each city/town's contests by precinct
    de_doe            DE               Department of Elections JSON: every contest by election district, vote types in columns
    ks_sos            KS               SoS precinct workbooks, one per office: a long sheet for 101 counties, a wide sheet for each of the four largest
    ct_sots           CT               SOTS report download: governor and district contests by polling place (CSV)
    wi_wec            WI               Elections Commission ward-by-ward workbook: a sheet per contest, a line per reporting unit
    vt_sos            VT               SoS election-result-data.xml: every office by town (split towns by House district part)
"""
import csv, io, json, re, zipfile
from collections import defaultdict

from common import RAW, STATE_FIPS, Row, classify, county_fips, is_overunder, name_key, num, read_json, tidy_name


def _row(state, contest, level, unit, unit_name, cand, party, votes, fips, vote_for=1, **kw):
    c = classify(contest)
    if not c:
        return None
    office, seat, special = c
    if office.startswith("state_") and not seat:
        return None
    return Row(office=office, state=state, seat=seat, special=special, level=level, unit=unit, unit_name=unit_name,
               candidate=cand, party=party, votes=votes, county_fips=fips, vote_for=vote_for, contest=contest, **kw)


def enhanced_voting(state):
    """Enhanced Voting export (Washington, Arizona...): statewide items, then each county's items with
    precinct results under every option. Washington's export lists King County's precincts with no votes
    in them: King's own final precinct report (raw/direct/WA_king.csv, see fetch.py) fills them in. Its
    contest and candidate names match the export's once "No." is dropped, and its 141 candidate totals
    equal the export's King County totals exactly."""
    d = read_json(RAW / "direct" / f"{state}.json")
    out, unmatched = [], set()
    king = RAW / "direct" / "WA_king.csv"
    king = king if state == "WA" and king.exists() else None
    for item in d["results"]["ballotItems"]:
        for o in item.get("ballotOptions") or []:
            r = _row(state, item["name"], "state", "", state, o["name"], o.get("politicalParty") or "", num(o.get("voteCount")), "", vote_for=item.get("voteFor") or 1)
            if r:
                out.append(r)
    for loc in d.get("localResults") or []:
        fips = county_fips(state, loc["name"])
        if not fips:
            unmatched.add(loc["name"])
        for item in loc.get("ballotItems") or []:
            for o in item.get("ballotOptions") or []:
                r = _row(state, item["name"], "county", fips, loc["name"], o["name"], o.get("politicalParty") or "", num(o.get("voteCount")), fips, vote_for=item.get("voteFor") or 1)
                if not r:
                    break
                out.append(r)
                if king and fips == "53033":
                    continue
                for p in o.get("precinctResults") or []:
                    out.append(_row(state, item["name"], "precinct", f"{fips}:{p['id']}", p.get("name") or p["id"], o["name"], o.get("politicalParty") or "",
                                    num(p.get("voteCount")), fips, vote_for=item.get("voteFor") or 1))
    if king:
        with open(king, newline="", encoding="utf-8-sig") as f:
            for r in csv.DictReader(f):
                if r["CounterType"] in ("Registered Voters", "Times Counted", "Times Under Voted", "Times Over Voted"):
                    continue
                row = _row(state, re.sub(r"\bNo\. ", "", r["Race"]), "precinct", f"53033:{r['Precinct']}", r["Precinct"], r["CounterType"],
                           re.sub(r"^\(Prefers (.*) Party\)$", r"\1", r["Party"]) if r["Party"] != "NP" else "", num(r["SumOfCount"]), "53033")
                if row:
                    out.append(row)
    return out, unmatched


def ncsbe(state="NC"):
    with zipfile.ZipFile(RAW / "direct" / "NC.zip") as z:
        name = [n for n in z.namelist() if n.endswith(".txt")][0]
        text = z.read(name).decode("utf-8-sig", errors="replace")
    out, unmatched, fipsof = [], set(), {}
    for r in csv.DictReader(io.StringIO(text), delimiter="\t"):
        county = r["County"]
        if county not in fipsof:
            fipsof[county] = county_fips(state, county)
            if not fipsof[county]:
                unmatched.add(county)
        fips = fipsof[county]
        pct = r["Precinct"]
        row = _row(state, r["Contest Name"], "precinct", f"{fips}:{pct}", pct, r["Choice"], r["Choice Party"], num(r["Total Votes"]), fips,
                   vote_for=num(r["Vote For"]) or 1, extra={"real_precinct": r.get("Real Precinct", "")})
        if row:
            out.append(row)
    return out, unmatched


def mn_sos(state="MN"):
    out = []
    with (RAW / "direct" / "MN.txt").open(encoding="latin-1") as f:
        for line in f:
            p = line.rstrip("\r\n").split(";")
            if len(p) < 16:
                continue
            # Minnesota numbers its 87 counties alphabetically; FIPS is the odd number 2n-1.
            fips = STATE_FIPS[state] + f"{2 * int(p[1]) - 1:03d}"
            row = _row(state, p[4], "precinct", f"{fips}:{p[2]}", p[2], p[7], p[10], num(p[13]), fips,
                       incumbent="1" if p[9].strip() else "")
            if row:
                out.append(row)
    return out, set()


# Hawaii has no county column: precinct "DD-PP" sits in state House district DD, and House
# districts nest in counties (2022 lines). Kalawao is inside HD 13 and reads as Maui. "OS I"/"OS II"
# are overseas ballots by congressional district, with no county.
def _hi_county(precinct):
    m = re.match(r"(\d+)-", precinct)
    if not m:
        return ""
    hd = int(m.group(1))
    return "15001" if hd <= 7 else "15009" if hd <= 13 else "15007" if hd <= 16 else "15003"


def hi_oe(state="HI"):
    with (RAW / "direct" / "HI.txt").open(newline="", encoding="utf-8-sig") as f:
        rows = list(csv.reader(f, delimiter="\t"))
    out = []
    agg = defaultdict(int)
    for x in rows[3:]:
        if len(x) < 15 or x[8].strip():  # Contest_party set = a party primary line
            continue
        pct, contest, raw = x[0].strip(), x[7], x[10].split("\n")[0].strip()
        m = re.match(r"\((\w+)\)\s*(.*)", raw)
        party, name = (m.group(1), m.group(2)) if m else ("", raw)
        if "," in name:
            last, first = name.split(",", 1)
            name = f"{first.strip()} {tidy_name(last.strip())}"
        if is_overunder(name):
            continue
        agg[(contest, pct, name, party)] += num(x[13]) + num(x[14])
    for (contest, pct, name, party), votes in agg.items():
        fips = _hi_county(pct)
        r = _row(state, contest, "precinct", f"{fips}:{pct}", pct, name, party, votes, fips)
        if r:
            out.append(r)
    return out, set()


def results_export(state):
    """ResultsExport.aspx workbooks (MT): one sheet per contest, a header row
    [contest, "County", "NAME\nParty", ...], one row per county, then TOTALS."""
    import glob
    import openpyxl
    out, unmatched = [], set()
    for path in sorted(glob.glob(str(RAW / "direct" / f"{state}-*.xlsx"))):
        wb = openpyxl.load_workbook(path, read_only=True)
        for ws in wb.worksheets:
            cands, contest = None, None
            for row in ws.iter_rows(values_only=True):
                if len(row) > 2 and row[1] == "County" and row[0]:
                    contest = str(row[0])
                    cands = [(str(c).split("\n")[0].strip(), (str(c).split("\n") + [""])[1].strip()) if c else None for c in row[2:]]
                    if not classify(contest):
                        cands = None
                    continue
                if not cands or not row[1]:
                    continue
                total = str(row[1]).strip().upper() == "TOTALS"
                fips = "" if total else county_fips(state, str(row[1]))
                if not total and not fips:
                    unmatched.add(str(row[1]))
                for cand, v in zip(cands, row[2:]):
                    if cand:
                        r = _row(state, contest, "state" if total else "county", fips, state if total else str(row[1]), cand[0], cand[1], num(v), fips)
                        if r:
                            out.append(r)
    return out, unmatched


def _clarity_rows(state, path, unmatched):
    """(county, contest text) → Rows from one Clarity county detail.xml zip."""
    import xml.etree.ElementTree as ET
    county = path.rsplit("/", 1)[1][:-4]
    fips = county_fips(state, county)
    if not fips:
        unmatched.add(county)
    with zipfile.ZipFile(path) as z:
        root = ET.fromstring(z.read("detail.xml"))
    out = defaultdict(list)
    for contest in root.findall("Contest"):
        text = re.sub(r"\s+", " ", contest.get("text") or "")
        if not classify(text):
            continue
        vote_for = num(contest.get("voteFor")) or 1
        for ch in contest.findall("Choice"):
            party = ch.get("party") or ""
            name = re.sub(r"\s+", " ", re.split(r"\s*/\s*", re.sub(rf"^{re.escape(party)}\s+", "", ch.get("text") or ""))[0]).strip()
            per = defaultdict(int)
            for vt in ch.findall("VoteType"):
                for p in vt.findall("Precinct"):
                    per[p.get("name").strip()] += num(p.get("votes"))
            for pct, votes in per.items():
                r = _row(state, text, "precinct", f"{fips}:{pct}", pct, name, "" if party == "NON" else party, votes, fips, vote_for=vote_for)
                if r:
                    out[(county, text)].append(r)
    return out


def clarity(state):
    """Clarity/Scytl ENR county detail.xml files (raw/direct/<ST>/<County>.zip, see fetch.py):
    Contest > Choice > VoteType > Precinct. Early and mail votes sit under each voter's home
    precinct; "Failsafe", "Provisional" and "Failsafe Provisional" are county-wide pseudo-precincts
    and stay in as their own units (like NC's ABSENTEE rows). Choice text carries the party prefix
    ("REP Darline Graham"); a governor ticket also names the running mate, printed "A / B", "A/B" or
    "A/ B" depending on the county, which is dropped. A contest a recount election holds
    (raw/direct/<ST>/recount-<id>/, later ids last) takes the recount's counts in every county."""
    import glob
    unmatched = set()
    general = {}
    for path in sorted(glob.glob(str(RAW / "direct" / state / "[!_]*.zip"))):
        general.update(_clarity_rows(state, path, unmatched))
    for folder in sorted(glob.glob(str(RAW / "direct" / state / "recount-*"))):
        recount = {}
        for path in sorted(glob.glob(f"{folder}/[!_]*.zip")):
            recount.update(_clarity_rows(state, path, unmatched))
        for text in {t for _, t in recount}:
            general = {k: v for k, v in general.items() if k[1] != text}
        general.update(recount)
    return [r for rows in general.values() for r in rows], unmatched


def results_export_counties(state):
    """ResultsExport.aspx per-county workbooks (SD; raw/direct/SD/<County>.xlsx, see fetch.py): one sheet
    per contest, a header row [contest, "Precinct", candidate, ...] (no party: build.py takes civicAPI's),
    one row per precinct, then TOTALS, which is checked against the precinct sum. Some counties report
    absentee ballots as one "Absentee Precinct" row; it stays in as its own unit, like NC's ABSENTEE rows."""
    import glob
    import openpyxl
    out, unmatched = [], set()
    for path in sorted(glob.glob(str(RAW / "direct" / state / "*.xlsx"))):
        county = path.rsplit("/", 1)[1][:-5]
        fips = county_fips(state, county)
        if not fips:
            unmatched.add(county)
        wb = openpyxl.load_workbook(path, read_only=True)
        for ws in wb.worksheets:
            contest, cands, sums = None, None, defaultdict(int)
            for row in ws.iter_rows(values_only=True):
                if len(row) > 2 and row[1] == "Precinct" and row[0]:
                    contest = re.sub(r"\s+", " ", str(row[0])).strip()
                    cands = [re.sub(r"\s+", " ", str(c)).strip() if c else None for c in row[2:]] if classify(contest) else None
                    if cands and classify(contest)[0] == "governor":  # "Larry Rhoden and Tony Venhuizen": the ticket's first name
                        cands = [re.split(r"\s+and\s+", c)[0] if c else None for c in cands]
                    continue
                if not cands or not row[1]:
                    continue
                pct = re.sub(r"\s+", " ", str(row[1])).strip()
                if pct.upper() == "TOTALS":
                    for cand, v in zip(cands, row[2:]):
                        if cand and num(v) != sums[cand]:
                            raise ValueError(f"{state} {county} {contest} {cand}: precincts {sums[cand]} vs TOTALS {v}")
                    cands = None
                    continue
                for cand, v in zip(cands, row[2:]):
                    if cand:
                        sums[cand] += num(v)
                        r = _row(state, contest, "precinct", f"{fips}:{pct}", pct, cand, "", num(v), fips)
                        if r:
                            out.append(r)
    return out, unmatched


def wy_sos(state="WY"):
    """Wyoming Secretary of State's official results zip (raw/direct/WY.zip) → "2026 County General PbP -
    OFFICIAL.xlsx": one sheet per county; a row of contest names over a "Precinct" header row of candidates
    ("Chuck\\nGray (R)", then Write-Ins / Overvotes / Undervotes); precincts "13-1" (House district-precinct)
    below, which Excel reads as dates in a few counties (Carbon, Converse, Crook: "01-02" = 2 January).
    Each county's own Total row is checked against its precinct sum. Legislative contests print as
    "House District 13" / "Senate District 9"; they are passed to classify() as "State House …"."""
    from datetime import datetime
    import openpyxl
    with zipfile.ZipFile(RAW / "direct" / "WY.zip") as z:
        name = next(n for n in z.namelist() if "PbP - OFFICIAL" in n and "TBC" not in n)
        wb = openpyxl.load_workbook(io.BytesIO(z.read(name)), read_only=True, data_only=True)
    out, unmatched = [], set()
    for sheet in wb.sheetnames:
        fips = county_fips(state, sheet)
        if not fips:
            unmatched.add(sheet)
        grid = [list(r) for r in wb[sheet].iter_rows(values_only=True)]
        cols, sums = [], defaultdict(int)  # cols: (column, contest, candidate, party)
        for i, r in enumerate(grid):
            head = r[0]
            if isinstance(head, datetime):
                head = f"{head.month:02d}-{head.day:02d}"
            head = str(head or "").strip()
            if head == "Precinct" and i > 0:
                contest, cols = "", []
                for j in range(1, len(r)):
                    contest = re.sub(r"\s+", " ", str(grid[i - 1][j])).strip() if grid[i - 1][j] else contest
                    cell = re.sub(r"\s+", " ", str(r[j] or "")).strip()
                    if not cell or is_overunder(cell):
                        continue
                    text = re.sub(r"^(House|Senate) District", r"State \1 District", contest)
                    if not classify(text):
                        continue
                    m = re.fullmatch(r"(.*?)\s*\(([A-Z]+)\)", cell)
                    cols.append((j, text, *((m.group(1), m.group(2)) if m else (cell, ""))))
                continue
            if cols and head == "Total":
                for j, text, cand, _p in cols:
                    if isinstance(r[j], (int, float)) and int(r[j]) != sums[(text, cand)]:
                        raise ValueError(f"WY {sheet} {text} {cand}: precincts {sums[(text, cand)]} vs Total row {r[j]}")
                continue
            if not cols or not re.fullmatch(r"\d+-\d+", head):
                continue  # titles, blank lines, "Precincts Continue on Next Page"
            for j, text, cand, party in cols:
                v = r[j] if j < len(r) else None
                if isinstance(v, (int, float)):
                    sums[(text, cand)] += int(v)
                    row = _row(state, text, "precinct", f"{fips}:{head}", head, cand, party, int(v), fips)
                    if row:
                        out.append(row)
    return out, unmatched


def al_sos(state="AL"):
    """Alabama Secretary of State precinct zip (raw/direct/AL.zip): 67 workbooks named
    2026_GENERAL_ELECTION-<COUNTY>.xls, one sheet, columns [Contest Title, Party, Candidate, one per
    precinct ..., ABSENTEE, PROVISIONAL]. Absentee and provisional ballots are counted county-wide and
    stay in as their own units (like NC's ABSENTEE rows); Jefferson has two absentee boxes. Alabama
    has no early voting. Over/under-vote rows are dropped; "Write-In" is kept."""
    import xlrd
    out, unmatched = [], set()
    with zipfile.ZipFile(RAW / "direct" / f"{state}.zip") as z:
        for name in sorted(z.namelist()):
            if not name.lower().endswith(".xls"):
                continue
            county = re.sub(r"_", " ", name.rsplit("-", 1)[1][:-4]).title()
            fips = county_fips(state, county)
            if not fips:
                unmatched.add(county)
            sh = xlrd.open_workbook(file_contents=z.read(name)).sheet_by_index(0)
            pcts = [re.sub(r"\s+", " ", str(c)).strip() for c in sh.row_values(0)[3:]]
            for i in range(1, sh.nrows):
                row = sh.row_values(i)
                contest = re.sub(r"\s+", " ", str(row[0])).strip()
                cand = re.sub(r"\s+", " ", str(row[2])).strip()
                if not classify(contest) or is_overunder(cand):
                    continue
                party = str(row[1]).strip()
                for pct, v in zip(pcts, row[3:]):
                    r = _row(state, contest, "precinct", f"{fips}:{pct}", pct, cand, "" if party == "NON" else party, num(v), fips)
                    if r:
                        out.append(r)
    return out, unmatched


def vt_sos(state="VT"):
    """Vermont Secretary of State bulk XML (raw/direct/VT.xml): one <Town> block per town, or per part
    of a town split between House districts, each with every office's candidates. Towns are the
    finest unit Vermont counts (absentee included). Legislative districts are named, not numbered: the
    seat key is the name folded as common.nyt_seat does ("ADDISON-3" → "addison3", "GRAND ISLE_" →
    "grandisle"). A fusion candidate ("DEM/PROG") takes the first party listed. Write-ins are one
    "Write-in" line per town."""
    import xml.etree.ElementTree as ET
    root = ET.parse(RAW / "direct" / f"{state}.xml").getroot()
    office_of = {"REPRESENTATIVE TO CONGRESS": "house", "GOVERNOR": "governor", "STATE SENATOR": "state_senate", "STATE REPRESENTATIVE": "state_house"}
    fold = lambda x: re.sub(r"[^a-z0-9]", "", x.lower())
    agg, unmatched = defaultdict(int), set()
    meta = {}
    parts = defaultdict(set)   # a town in several House districts is counted in parts: "Burlington - Chittenden 13"
    for t in root.iter("Town"):
        parts[(t.findtext("TownName") or "").strip()].add((t.findtext("District") or "").strip())
    for t in root.iter("Town"):
        g = lambda k: (t.findtext(k) or "").strip()
        town, hd, sd = g("TownName"), g("District"), g("SenateDistrict").rstrip("_")
        fips = county_fips(state, g("County").title())
        if not fips:
            unmatched.add(g("County"))
        for o in t.iter("Office"):
            office = office_of.get((o.findtext("OfficeName") or "").strip().upper())
            if not office:
                continue
            seat, label = {"house": ("1", "Representative to Congress"), "governor": ("", "Governor"),
                           "state_senate": (fold(sd), f"State Senator {sd.title()}"), "state_house": (fold(hd), f"State Representative {hd.title()}")}[office]
            for c in o.iter("Candidate"):
                wi = (c.findtext("CandidateType") or "").strip().lower().startswith("write")
                name = "Write-in" if wi else tidy_name(re.sub(r"\s+", " ", (c.findtext("Name") or "").strip()))
                party = "" if wi else (c.findtext("PartyName") or "").split("/")[0].strip()
                k = (office, seat, fips, town, hd, name)
                agg[k] += num(c.findtext("Votes"))
                meta[k] = (party, label, num(o.findtext("VoteFor")) or 1)
    out = []
    for (office, seat, fips, town, hd, name), votes in agg.items():
        party, label, vf = meta[(office, seat, fips, town, hd, name)]
        out.append(Row(office=office, state=state, seat=seat, special=0, level="precinct", unit=f"{fips}:{town}:{hd}", unit_name=town.title() + (" - " + hd.replace("-", " ").title() if len(parts[town]) > 1 else ""),
                       candidate=name, party=party, votes=votes, county_fips=fips, vote_for=vf, contest=label))
    return out, unmatched


ME_COUNTY = {"AND": "Androscoggin", "ARO": "Aroostook", "CUM": "Cumberland", "FRA": "Franklin", "HAN": "Hancock", "KEN": "Kennebec", "KNO": "Knox", "LIN": "Lincoln",
             "OXF": "Oxford", "PEN": "Penobscot", "PIS": "Piscataquis", "SAG": "Sagadahoc", "SOM": "Somerset", "WAL": "Waldo", "WAS": "Washington", "YOR": "York"}
# file → (contest text, sheet, district column or None, county column, first candidate column, ward column or None)
ME_FILES = {"US Senate.xlsx": ("United States Senator", 0, None, 0, 2, None), "Governor.xlsx": ("Governor", 0, None, 0, 2, None),
            "CD1.xlsx": ("Representative to Congress District", 0, 0, 1, 3, None), "CD2.xlsx": ("Representative to Congress District", "Final", 0, 1, 4, 3),
            "State Senate.xlsx": ("State Senator District", 0, 0, 1, 3, None), "State House.xlsx": ("State Representative District", 0, 0, 1, 3, None)}


def me_sos(state="ME"):
    """Maine Secretary of State workbooks (raw/direct/ME/, see fetch.py): a three-row header (candidate
    "Last, First", their town, party), repeated above each district in the legislative files, then one
    row per municipality, which is the finest unit Maine counts (absentee included; the CD-2 file
    alone goes down to wards, with a CENTRAL ABSENTEE line in the cities: summed to the town here). Overseas ballots are one
    "STATE UOCAVA" line per contest with no county. "Others" is the write-in column; BLANK and TBC
    (total ballots cast) are dropped. CD-2 was decided by ranked choice: these are first choices."""
    import openpyxl
    out, unmatched = [], set()
    for fname, (contest, sheet, dcol, ccol, first, wcol) in ME_FILES.items():
        wb = openpyxl.load_workbook(RAW / "direct" / state / fname, read_only=True, data_only=True)
        rows = [list(r) for r in (wb[sheet] if isinstance(sheet, str) else wb.worksheets[sheet]).iter_rows(values_only=True)]
        mcol = ccol + 1
        cands = {}
        last_fips = ""
        for i, row in enumerate(rows):
            row += [None] * (first + 1 - len(row))
            nxt = rows[i + 2] if i + 2 < len(rows) else []
            if isinstance(row[first], str) and any(isinstance(x, str) and re.fullmatch(r"[A-Za-z .-]+", x) for x in nxt[first:first + 1]):
                cands = {}                                    # a header: names here, parties two rows down
                for j in range(first, len(row)):
                    name = re.sub(r"\s+", " ", str(row[j] or "")).strip()
                    if not name or name.upper() in ("BLANK", "TBC"):
                        break
                    if name.lower() == "others":
                        cands[j] = ("Write-in", "")
                        continue
                    name = re.sub(r"\s*\(Declared Write-In\)", "", name)
                    last, _, rest = name.partition(",")
                    cands[j] = (f"{rest.strip()} {last.strip()}".strip(), str(nxt[j] or "").strip() if j < len(nxt) else "")
                continue
            town = str(row[mcol] or "").strip()
            if not cands or not town or not isinstance(row[first], (int, float)) or re.search(r"total|^%$", town, re.I):
                continue
            county = ME_COUNTY.get(str(row[ccol] or "").strip().upper(), "")
            fips = county_fips(state, county) if county else "" if town.upper() == "STATE UOCAVA" else last_fips   # one row (Woodstock/Milton Twp) has no county code: rows run in county order
            last_fips = fips or last_fips
            if not fips and town.upper() != "STATE UOCAVA":
                unmatched.add(f"{row[ccol]} {town}")
            unit = town   # CD-2's ward rows (and each city's CENTRAL ABSENTEE line) add up to the town, the unit every other file uses
            text = contest + (f" {int(row[dcol])}" if dcol is not None and row[dcol] is not None else "")
            for j, (name, party) in cands.items():
                r = _row(state, text, "precinct", f"{fips}:{unit}", unit, name, party, num(row[j]), fips)
                if r:
                    out.append(r)
    return out, unmatched


def nm_sos(state="NM"):
    """New Mexico Secretary of State (raw/direct/NM/, see fetch.py): <race id>.xlsx is one contest, a
    sheet per county: a header row [contest, "Precinct", candidate, ...], one row per precinct, then
    TOTALS (kept as the county row). Early and absentee votes are already in the voter's precinct.
    The workbooks print no party and mask any cell under the state's privacy threshold with "*"
    (read as 0, so precinct rows run a few votes under the county and state figures); _FED/_SW/_LGX.csv
    are the statewide totals, with parties, and give the state rows. A governor line names the ticket
    ("A AND B"): the running mate is dropped."""
    import glob
    import openpyxl
    cand = lambda n: tidy_name(re.split(r"\s+AND\s+", re.sub(r"\s+", " ", str(n).replace("'", '"')).strip())[0])   # nicknames: the CSV quotes 'PATTY', the workbooks "PATTY"
    out, unmatched, party = [], set(), {}
    for path in sorted(glob.glob(str(RAW / "direct" / state / "_*.csv"))):
        with open(path, newline="", encoding="utf-8-sig") as f:
            for r in csv.DictReader(f):
                text = f"{r['RaceName']} {r['AreaNum']}".strip()
                party[(r["RaceID"], cand(r["CandidateName"]))] = r["PartyCode"]
                row = _row(state, text, "state", "", state, cand(r["CandidateName"]), r["PartyCode"], num(r["CandidateVotes"]), "", vote_for=num(r["VoteFor"]) or 1)
                if row:
                    out.append(row)
    for path in sorted(glob.glob(str(RAW / "direct" / state / "[0-9]*.xlsx"))):
        rid = path.rsplit("/", 1)[1][:-5]
        wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
        for ws in wb.worksheets:
            fips = county_fips(state, ws.title)
            if not fips:
                unmatched.add(ws.title)
            contest, names = None, []
            for row in ws.iter_rows(values_only=True):
                if len(row) > 2 and row[1] == "Precinct" and row[0]:
                    contest, names = re.sub(r"\s+", " ", str(row[0])).strip(), [cand(c) if c else None for c in row[2:]]
                    continue
                if not contest or len(row) < 3 or not row[1]:
                    continue
                pct = str(row[1]).strip()
                total = pct.upper() == "TOTALS"
                for name, v in zip(names, row[2:]):
                    if name:
                        r = _row(state, contest, "county" if total else "precinct", fips if total else f"{fips}:{pct}", ws.title if total else pct, name,
                                 party.get((rid, name), ""), 0 if str(v).strip() == "*" else num(v), fips)
                        if r:
                            out.append(r)
    return out, unmatched


RI_COUNTY = {**{t: "Bristol" for t in ("Barrington", "Bristol", "Warren")},
             **{t: "Kent" for t in ("Coventry", "East Greenwich", "Warwick", "West Greenwich", "West Warwick")},
             **{t: "Newport" for t in ("Jamestown", "Little Compton", "Middletown", "Newport", "Portsmouth", "Tiverton")},
             **{t: "Washington" for t in ("Charlestown", "Exeter", "Hopkinton", "Narragansett", "New Shoreham", "North Kingstown", "Richmond", "South Kingstown", "Westerly")},
             **{t: "Providence" for t in ("Burrillville", "Central Falls", "Cranston", "Cumberland", "East Providence", "Foster", "Glocester", "Johnston", "Lincoln", "North Providence",
                                          "North Smithfield", "Pawtucket", "Providence", "Scituate", "Smithfield", "Woonsocket")}}


def ri_boe(state="RI"):
    """Rhode Island Board of Elections (raw/direct/RI.json, trimmed by fetch.py): statewide option totals
    for the state rows; under each of the 39 cities and towns, each contest by precinct. Early and mail
    ballots are counted under the voter's own precinct. A precinct prints as "POLLING PLACE (TOWN 2801)":
    the unit is "Town 2801", the name the map's precincts carry. An option prints its party after the
    name ("John F. Reed (DEM)"); results have no county, so the town's county is looked up."""
    d = read_json(RAW / "direct" / f"{state}.json")
    cand = lambda n: re.sub(r"\s*\([A-Za-z]{2,5}\)\s*$", "", n).strip()
    out, unmatched = [], set()
    for it in d["state"]:
        for o in it["options"]:
            r = _row(state, it["name"], "state", "", state, cand(o["name"]), o["party"], num(o["votes"]), "")
            if r:
                out.append(r)
    for town in d["towns"].values():
        fips = county_fips(state, RI_COUNTY.get(town["name"], ""))
        federal = town["name"] == "Federal"   # federal-only ballots (overseas and the like): statewide boxes with no town or county
        if not fips and not federal:
            unmatched.add(town["name"])
        for it in town["items"]:
            for p in it["precincts"]:
                m = re.search(r"\(([^()]*\d{3,4}[A-Z]?)\)\s*$", p["name"])
                pct = m.group(1).title() if m else p["name"].title() if federal else f"{town['name']} {p['name'].title()}"
                for o in p["options"]:
                    r = _row(state, it["name"], "precinct", f"{fips}:{pct}", pct, cand(o["name"]), o["party"], num(o["votes"]), fips)
                    if r:
                        out.append(r)
    return out, unmatched


def md_sbe(state="MD"):
    """Maryland State Board of Elections statewide precinct file (raw/direct/MD.csv = GG26_AllPrecincts.csv):
    one line per precinct, contest and candidate, with a vote column per counting stage (early, election
    day, two mail-in canvasses, provisional), which are added. The unit is the "Election District -
    Precinct" code ("001-000") within its county, as the map's precincts carry it. The governor's line
    names the ticket ("Wes Moore and Aruna Miller"): the first name is kept. Named write-ins and "Other
    Write-Ins" are one write-in line. The file has no vote-for count: a House of Delegates district
    elects as many as it marks winners."""
    office_of = {"Governor / Lt. Governor": "governor", "U.S. Senator": "senate", "U.S. Congress": "house", "State Senator": "state_senate", "House of Delegates": "state_house"}
    with open(RAW / "direct" / f"{state}.csv", newline="", encoding="utf-8-sig") as f:
        rows = [{k.strip(): (v or "").strip() for k, v in r.items() if k} for r in csv.DictReader(f)]
    rows = [r for r in rows if r["Office Name"] in office_of]
    stages = [k for k in rows[0] if k.endswith("Votes")]
    winners = defaultdict(set)
    for r in rows:
        if r["Winner"] == "Y":
            winners[(r["Office Name"], r["Office District"])].add(r["Candidate Name"])
    agg, meta, unmatched = defaultdict(int), {}, set()
    for r in rows:
        office = office_of[r["Office Name"]]
        dist = re.sub(r"^0+", "", r["Office District"])
        seat = "" if office in ("governor", "senate") else dist
        fips = "24510" if r["County Name"] == "Baltimore City" else county_fips(state, r["County Name"])   # the template calls both Baltimores "Baltimore"
        if not fips:
            unmatched.add(r["County Name"])
        wi = r["Write-In?"] == "Y" or r["Candidate Name"] == "Other Write-Ins"
        name = "Write-in" if wi else tidy_name(r["Candidate Name"].split(" and ")[0] if office == "governor" else r["Candidate Name"])
        k = (office, seat, fips, r["Election District - Precinct"], name)
        agg[k] += sum(num(r[s]) for s in stages)
        meta[k] = ("" if wi else r["Party"], f"{r['Office Name']} {dist}".strip(), max(1, len(winners[(r["Office Name"], r["Office District"])])))
    out = []
    for (office, seat, fips, pct, name), votes in agg.items():
        party, label, vf = meta[(office, seat, fips, pct, name)]
        out.append(Row(office=office, state=state, seat=seat, special=0, level="precinct", unit=f"{fips}:{pct}", unit_name=pct,
                       candidate=name, party=party, votes=votes, county_fips=fips, vote_for=vf, contest=label))
    return out, unmatched


MA_COUNTY = {   # county → its cities and towns (the state's files carry no county)
    "Barnstable": "Barnstable|Bourne|Brewster|Chatham|Dennis|Eastham|Falmouth|Harwich|Mashpee|Orleans|Provincetown|Sandwich|Truro|Wellfleet|Yarmouth",
    "Berkshire": "Adams|Alford|Becket|Cheshire|Clarksburg|Dalton|Egremont|Florida|Great Barrington|Hancock|Hinsdale|Lanesborough|Lee|Lenox|Monterey|Mount Washington|N. Adams|New Ashford|New Marlborough|Otis|Peru|Pittsfield|Richmond|Sandisfield|Savoy|Sheffield|Stockbridge|Tyringham|W. Stockbridge|Washington|Williamstown|Windsor",
    "Bristol": "Acushnet|Attleboro|Berkley|Dartmouth|Dighton|Easton|Fairhaven|Fall River|Freetown|Mansfield|N. Attleborough|New Bedford|Norton|Raynham|Rehoboth|Seekonk|Somerset|Swansea|Taunton|Westport",
    "Dukes": "Aquinnah|Chilmark|Edgartown|Gosnold|Oak Bluffs|Tisbury|W. Tisbury",
    "Essex": "Amesbury|Andover|Beverly|Boxford|Danvers|Essex|Georgetown|Gloucester|Groveland|Hamilton|Haverhill|Ipswich|Lawrence|Lynn|Lynnfield|Manchester-by-the-Sea|Marblehead|Merrimac|Methuen|Middleton|N. Andover|Nahant|Newbury|Newburyport|Peabody|Rockport|Rowley|Salem|Salisbury|Saugus|Swampscott|Topsfield|W. Newbury|Wenham",
    "Franklin": "Ashfield|Bernardston|Buckland|Charlemont|Colrain|Conway|Deerfield|Erving|Gill|Greenfield|Hawley|Heath|Leverett|Leyden|Monroe|Montague|New Salem|Northfield|Orange|Rowe|Shelburne|Shutesbury|Sunderland|Warwick|Wendell|Whately",
    "Hampden": "Agawam|Blandford|Brimfield|Chester|Chicopee|E. Longmeadow|Granville|Hampden|Holland|Holyoke|Longmeadow|Ludlow|Monson|Montgomery|Palmer|Russell|Southwick|Springfield|Tolland|W. Springfield|Wales|Westfield|Wilbraham",
    "Hampshire": "Amherst|Belchertown|Chesterfield|Cummington|Easthampton|Goshen|Granby|Hadley|Hatfield|Huntington|Middlefield|Northampton|Pelham|Plainfield|S. Hadley|Southampton|Ware|Westhampton|Williamsburg|Worthington",
    "Middlesex": "Acton|Arlington|Ashby|Ashland|Ayer|Bedford|Belmont|Billerica|Boxborough|Burlington|Cambridge|Carlisle|Chelmsford|Concord|Dracut|Dunstable|Everett|Framingham|Groton|Holliston|Hopkinton|Hudson|Lexington|Lincoln|Littleton|Lowell|Malden|Marlborough|Maynard|Medford|Melrose|N. Reading|Natick|Newton|Pepperell|Reading|Sherborn|Shirley|Somerville|Stoneham|Stow|Sudbury|Tewksbury|Townsend|Tyngsborough|Wakefield|Waltham|Watertown|Wayland|Westford|Weston|Wilmington|Winchester|Woburn",
    "Nantucket": "Nantucket",
    "Norfolk": "Avon|Bellingham|Braintree|Brookline|Canton|Cohasset|Dedham|Dover|Foxborough|Franklin|Holbrook|Medfield|Medway|Millis|Milton|Needham|Norfolk|Norwood|Plainville|Quincy|Randolph|Sharon|Stoughton|Walpole|Wellesley|Westwood|Weymouth|Wrentham",
    "Plymouth": "Abington|Bridgewater|Brockton|Carver|Duxbury|E. Bridgewater|Halifax|Hanover|Hanson|Hingham|Hull|Kingston|Lakeville|Marion|Marshfield|Mattapoisett|Middleborough|Norwell|Pembroke|Plymouth|Plympton|Rochester|Rockland|Scituate|W. Bridgewater|Wareham|Whitman",
    "Suffolk": "Boston|Chelsea|Revere|Winthrop",
    "Worcester": "Ashburnham|Athol|Auburn|Barre|Berlin|Blackstone|Bolton|Boylston|Brookfield|Charlton|Clinton|Douglas|Dudley|E. Brookfield|Fitchburg|Gardner|Grafton|Hardwick|Harvard|Holden|Hopedale|Hubbardston|Lancaster|Leicester|Leominster|Lunenburg|Mendon|Milford|Millbury|Millville|N. Brookfield|New Braintree|Northborough|Northbridge|Oakham|Oxford|Paxton|Petersham|Phillipston|Princeton|Royalston|Rutland|Shrewsbury|Southborough|Southbridge|Spencer|Sterling|Sturbridge|Sutton|Templeton|Upton|Uxbridge|W. Boylston|W. Brookfield|Warren|Webster|Westborough|Westminster|Winchendon|Worcester",
}
MA_ORDINAL = {"first": "1st", "second": "2nd", "third": "3rd", "fourth": "4th", "fifth": "5th"}
# The governor's contest prints the ticket by surname only: the candidate for governor, by full name.
MA_TICKET = {"Healey and Driscoll": "Maura Healey", "Minogue and Oliver": "Michael Roger Minogue", "James and Kittredge": "Andrea James"}


def ma_sec(state="MA"):
    """Massachusetts Secretary of the Commonwealth, one CSV per contest (raw/direct/MA/<id>.csv, listed in
    index.json; see fetch.py): a candidate row, a party row, then a line per precinct (City/Town, Ward,
    Pct) and a TOTALS line, which is the state row. Early and mail ballots are counted in the voter's
    precinct. The unit is "Town Pct 3" or "Town Pct 2-3" (ward-precinct), the name the map's precincts
    carry. Legislative districts are named: the seat key is the name folded as common.nyt_seat folds
    the site's ("First Plymouth & Norfolk" and "1st Plymouth and Norfolk" → "1stplymouthnorfolk").
    "All Others" is the write-in line; Blanks and Total Votes Cast are dropped. "Unenrolled" (no party)
    is filed as Independent."""
    county = {t: c for c, ts in MA_COUNTY.items() for t in ts.split("|")}
    index = read_json(RAW / "direct" / state / "index.json")

    def fold(x):
        x = x.lower()
        for k, v in MA_ORDINAL.items():
            x = re.sub(rf"\b{k}\b", v, x)
        return re.sub(r"[^a-z0-9]", "", re.sub(r"\band\b", " ", x))

    out, unmatched = [], set()
    for eid, (office_name, district) in index.items():
        office, seat, label = {
            "U.S. Senate": ("senate", "", "U.S. Senate"), "Governor": ("governor", "", "Governor"),
            "U.S. House": ("house", str(int(re.match(r"\d+", district).group())) if re.match(r"\d+", district) else "", f"U.S. House {district}"),
            "State Senate": ("state_senate", fold(district), f"State Senate {district}"),
            "State Representative": ("state_house", fold(district), f"State Representative {district}"),
        }[office_name]
        with open(RAW / "direct" / state / f"{eid}.csv", newline="", encoding="utf-8-sig") as f:
            rows = list(csv.reader(f))
        head, parties = rows[0], rows[1] + [""] * len(rows[0])
        cols = [(j, "Write-in" if head[j] == "All Others" else MA_TICKET.get(head[j].strip()) or tidy_name(head[j]),
                 "" if head[j] == "All Others" else "Independent" if parties[j].strip() == "Unenrolled" else parties[j].strip())
                for j in range(3, len(head)) if head[j] not in ("Blanks", "Total Votes Cast")]
        for r in rows[2:]:
            if not r or not r[0].strip():
                continue
            town, ward, pct = r[0].strip(), r[1].strip(), r[2].strip()
            if town == "TOTALS":
                level, unit, name, fips = "state", "", state, ""
            else:
                fips = county_fips(state, county.get(town, ""))
                if not fips:
                    unmatched.add(town)
                name = f"{town} Pct {pct}" if ward in ("", "-") else f"{town} Pct {ward}-{pct}"
                level, unit = "precinct", f"{fips}:{name}"
            for j, cand, party in cols:
                out.append(Row(office=office, state=state, seat=seat, special=0, level=level, unit=unit, unit_name=name,
                               candidate=cand, party=party, votes=num(r[j]) if j < len(r) else 0, county_fips=fips, vote_for=1, contest=label))
    return out, unmatched


def ct_sots(state="CT"):
    """Connecticut Secretary of the State report downloads (raw/direct/CT/governor.csv, congress.csv, senate.csv, assembly.csv; see
    fetch.py): Candidate Name, Party Name, Office Name, Town Name, Vote Totals, Local District (the polling
    place). A cross-endorsed candidate has one line per party (Democratic and Working Families): the
    lines are added and the candidate keeps the major party. The unit is "<number>-<polling place>" as
    Lookupdata.json numbers it within the town, the form the map's precincts carry; the county is the
    town's (the eight historical counties). Probate judges ride along in the district reports and are
    dropped by classify(). The governor's line names the ticket ("A and B").

    On 2026-12-13 the site's report download returned only its header line. With no reports on disk the
    last build's Connecticut precinct rows are read instead (raw/direct/CT/last_build.csv.gz: the committed
    precincts/CT.csv.gz with each candidate's party from candidates.csv), which gives the same races."""
    last = RAW / "direct" / state / "last_build.csv.gz"
    if not (RAW / "direct" / state / "governor.csv").exists() and last.exists():
        import gzip
        with gzip.open(last, "rt", newline="") as f:
            return [Row(office=r["office"], state=state, seat=r["seat"], special=int(r["special"]), level="precinct", unit=f"{r['county_fips']}:{r['precinct_id']}",
                        unit_name=r["precinct_name"], candidate=r["candidate"], party=r["party"], votes=int(r["votes"]), county_fips=r["county_fips"]) for r in csv.DictReader(f)], set()
    look = read_json(RAW / "direct" / state / "Lookupdata.json")
    county = {t["TownName"]: look["counties"][t["CountyID"]] for t in look["countyTowns"]}
    place = {}
    for label in look["pollingplaceIds"].values():          # "Ansonia-1-Ward 1 Ansonia Armory"
        m = re.match(r"(.+?)-(\d+)-(.*)$", label)
        if m:
            place[(m.group(1).strip(), re.sub(r"\s+", " ", m.group(3)).strip().lower())] = f"{m.group(2)}-{m.group(3).strip()}"
    agg, party, unmatched = defaultdict(int), {}, set()
    rank = lambda p: 0 if re.match(r"democrat|republican", p, re.I) else 1
    # Each report also leaks a few lines of the other chambers (its district filter matches loosely): only
    # the report's own office is read. Identical lines are real (two voting districts at one polling place)
    # and all count: read this way, all 193 contests equal the site's own statewide totals.
    for fname, own in (("governor.csv", "Governor"), ("congress.csv", "Representative in Congress"), ("senate.csv", "State Senator"), ("assembly.csv", "State Representative")):
        with open(RAW / "direct" / state / fname, newline="", encoding="utf-8-sig") as f:
            for r in csv.DictReader(f):
                if not r["Office Name"].startswith(own):
                    continue
                contest = re.sub(r"\s+", " ", r["Office Name"]).strip()
                if not classify(contest):
                    continue
                town, local = r["Town Name"].strip(), re.sub(r"\s+", " ", r["Local District"]).strip()
                wi = r["Party Name"].strip().lower() == "write in"
                name = "Write-in" if wi else re.split(r"\s+and\s+", re.sub(r"\s+", " ", r["Candidate Name"]).strip())[0] if contest.lower().startswith("governor") else re.sub(r"\s+", " ", r["Candidate Name"]).strip()
                fips = county_fips(state, county.get(town, ""))
                if not fips:
                    unmatched.add(town)
                pct = place.get((town, local.lower()), local)
                agg[(contest, fips, town, pct, name)] += num(r["Vote Totals"])
                p = "" if wi else r["Party Name"].strip()
                if (contest, name) not in party or rank(p) < rank(party[(contest, name)]):
                    party[(contest, name)] = p
    out = []
    for (contest, fips, town, pct, name), votes in agg.items():
        r = _row(state, contest, "precinct", f"{fips}:{town}:{pct}", f"{town} {pct}", name, party[(contest, name)], votes, fips)
        if r:
            out.append(r)
    return out, unmatched


def ks_sos(state="KS"):
    """Kansas Secretary of State precinct-level workbooks, one per office (raw/direct/KS/*.xlsx, see
    fetch.py). The first sheet is long (County, Precinct, Race, Candidate "Last, First", Party, Votes,
    VTD) and holds 101 counties. Johnson, Sedgwick, Shawnee and Wyandotte each have a sheet of their own
    in the county's layout: header rows ending in the candidates ("DEM Adam Hamilton" or just the name),
    a row per precinct, then COUNTY TOTALS. Their candidates are matched to the long sheet's by surname,
    which also gives the party and, where the header names no district, the contest. Advance and mail
    ballots are already in the voter's precinct. A cell printed REDACTED (one small Johnson precinct) reads
    0, so county and state rows are given here: the four counties' own totals lines and, for the rest,
    the precincts added up. The unit is "County-Precinct", the name the map's precincts carry. The
    governor's line names the ticket ("A / B"): the first name is kept."""
    import glob
    import openpyxl
    party_of = {"DEM": "Democratic", "REP": "Republican", "LIB": "Libertarian"}
    out, unmatched = [], set()
    for path in sorted(glob.glob(str(RAW / "direct" / state / "*.xlsx"))):
        wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
        known = defaultdict(list)                 # surname → [(contest, candidate, party)]
        county = defaultdict(int)                 # (contest, candidate, party, fips, county name) → votes
        vote = lambda v: 0 if "redact" in str(v).lower() else num(v)   # "REDACTED", "redacted per KSA 25-2701(a)(2)"

        def add(contest, cand, party, fips, cname, pct, v):
            r = _row(state, contest, "precinct", f"{fips}:{cname}-{pct}", f"{cname}-{pct}", cand, party, v, fips)
            if r:
                out.append(r)

        for i, row in enumerate(wb.worksheets[0].iter_rows(values_only=True)):
            if i == 0 or not row or not row[0]:
                continue
            cname, pct, contest, cand, party, v = (str(x).strip() if isinstance(x, str) else x for x in row[:6])
            last, _, first = cand.split(" / ")[0].partition(",")
            name = re.sub(r"\s+", " ", f"{first.strip()} {last.strip()}").strip()
            if (contest, name, party) not in known[name_key(name)]:
                known[name_key(name)].append((contest, name, party))
            fips = county_fips(state, cname)
            if not fips:
                unmatched.add(cname)
            add(contest, name, party, fips, cname, pct, num(v))
            county[(contest, name, party, fips, cname)] += num(v)
        for ws in wb.worksheets[1:]:
            cname = ws.title.strip().title()
            fips = county_fips(state, cname)
            if not fips:
                unmatched.add(cname)
            rows = [list(r) for r in ws.iter_rows(values_only=True)]
            first = next(i for i, r in enumerate(rows) if len(r) > 2 and (isinstance(r[2], (int, float)) or "redact" in str(r[2]).lower()))
            cols = {}
            for j in range(2, len(rows[0])):
                label = re.sub(r"^(DEM|REP|LIB)\s+", "", str(rows[first - 1][j] or "").strip())
                if not label:
                    continue
                head = str(rows[0][j] or "")
                dist = re.search(r"(\d+)", head)
                hits = [k for k in known[name_key(label.split(" / ")[0])] if not dist or re.search(rf"\b{dist.group(1)}$", k[0])]
                if len(hits) != 1:
                    raise RuntimeError(f"KS {ws.title} {head!r} {label!r}: {len(hits)} candidates match")
                cols[j] = hits[0]
            for r in rows[first:]:
                pct = str(r[1] if r[1] is not None else "").strip()
                if not pct:
                    continue
                for j, (contest, name, party) in cols.items():
                    if pct.upper() == "COUNTY TOTALS":
                        county[(contest, name, party, fips, cname)] += vote(r[j])
                    else:
                        add(contest, name, party, fips, cname, pct, vote(r[j]))
        state_tot = defaultdict(int)
        for (contest, name, party, fips, cname), v in county.items():
            state_tot[(contest, name, party)] += v
            r = _row(state, contest, "county", fips, cname, name, party, v, fips)
            if r:
                out.append(r)
        for (contest, name, party), v in state_tot.items():
            r = _row(state, contest, "state", "", state, name, party, v, "")
            if r:
                out.append(r)
    out += ks_vote_totals(state, {(r.office, r.seat, r.special) for r in out if r.office.startswith("state_")})
    return out, unmatched


def ks_vote_totals(state, have):
    """The Kansas Secretary of State's certified Official Vote Totals (raw/direct/KS/official-vote-totals.pdf),
    for the legislative contests no precinct workbook covers: the Kansas House and the Senate specials
    (24, 25). Toplines only. pdftotext -layout prints a contest line ("Kansas House of Representatives 2",
    "Kansas Senate 25"), then one line per candidate: "D-Avery Rowland   2,783   34.21%"."""
    import subprocess
    pdf = RAW / "direct" / state / "official-vote-totals.pdf"
    if not pdf.exists():
        return []
    text = subprocess.run(["pdftotext", "-layout", str(pdf), "-"], capture_output=True, text=True, check=True).stdout
    party_of = {"D": "Democratic", "R": "Republican", "L": "Libertarian"}
    out, contest = [], None
    for line in text.splitlines():
        m = re.match(r"^(Kansas House of Representatives|Kansas Senate) (\d+)\s*$", line.strip())
        if m:
            # The Senate was not up in 2026: its two contests are specials for unexpired terms.
            contest = f"Kansas House of Representatives {m.group(2)}" if m.group(1).endswith("Representatives") else f"State Senate {m.group(2)} (Unexpired Term)"
            continue
        if re.match(r"^\S", line) and not line.startswith(" "):
            contest = None                       # any other contest, or a page header, ends the block
            continue
        m = re.match(r"^\s+(?:([A-Z])-)?(.+?)\s{2,}([\d,]+)\s+[\d.]+%\s*$", line)
        if contest and m:
            r = _row(state, contest, "state", "", state, m.group(2).strip(), party_of.get(m.group(1) or "", m.group(1) or ""), num(m.group(3)), "")
            if r and (r.office, r.seat, r.special) not in have:
                out.append(r)
    return out


def de_doe(state="DE"):
    """Delaware Department of Elections, results by election district (raw/direct/DE.json =
    Election_ByElectionDistrict_ID_GE2026.json): one line per district, contest and candidate, with
    machine, absentee and early votes already under the voter's own district and a Total Votes column
    (numbers are strings with thousands commas). A district prints as "Election District 01-02":
    representative district 1, election district 2, and "01-02" is the name the map's precincts carry.
    The file has no county, so each district takes the county of the map precinct of that name."""
    with open(RAW.parents[2] / "data-entry" / "precincts" / "anchor" / f"{state}.geojsonl") as f:
        county = {}
        for line in f:
            p = json.loads(line)
            p = p.get("properties", p)
            county[p["name"]] = p["county"]
    with open(RAW / "direct" / f"{state}.json", encoding="utf-8-sig") as f:
        d = json.load(f)
    out, unmatched = [], set()
    rd_county = {}
    for name, fips in county.items():
        rd_county.setdefault(name.split("-")[0], set()).add(fips)
    for r in d:
        ed = r["Election District"].replace("Election District", "").strip()
        fips = county.get(ed, "")
        if not fips:                                   # a district the map lacks: its representative district's county, when that is a single one
            alt = rd_county.get(ed.split("-")[0], set())
            fips = next(iter(alt)) if len(alt) == 1 else ""
        if not fips:
            unmatched.add(ed)
        row = _row(state, r["Contest Title"], "precinct", f"{fips}:{ed}", ed, tidy_name(r["Candidate Name"]), r["Party Name"], num(r["Total Votes"]), fips)
        if row:
            out.append(row)
    return out, unmatched


def wi_wec(state="WI"):
    """Wisconsin Elections Commission "Ward by Ward Report" (raw/direct/WI.xlsx), the certified canvass:
    one sheet per contest: title rows, a party row over a candidate row, then one line per reporting unit
    ("Town of ADAMS Wards 1-3": one ward or several) with the county named on its first line only,
    "County Totals:" lines between counties and "Office Totals:" at the foot. Absentee votes are inside
    each reporting unit. The governor's column names the ticket: the first name is kept. SCATTERING and
    registered write-ins are one write-in line. A sheet whose lines do not add to its office total is
    reported as unmatched."""
    import openpyxl
    wb = openpyxl.load_workbook(RAW / "direct" / f"{state}.xlsx", read_only=True, data_only=True)
    out, unmatched = [], set()
    for ws in wb.worksheets[1:]:
        grid = [list(r) for r in ws.iter_rows(values_only=True)]
        head = next((i for i, r in enumerate(grid) if len(r) > 2 and r[2] == "Total Votes Cast"), None)
        if head is None:   # the workbook ends in an empty sheet
            continue
        title = next(str(r[0]).strip() for r in reversed(grid[:head]) if r and r[0] and str(r[0]).strip())
        if not classify(title):
            continue
        cols = []
        for j, c in enumerate(grid[head + 1]):
            if j > 2 and c and str(c).strip():
                cand = re.sub(r"\s+", " ", str(c).split("\n")[0]).strip()
                wi = cand.upper() == "SCATTERING" or "write-in" in cand.lower()
                cols.append((j, "Write-in" if wi else tidy_name(cand), "" if wi else str(grid[head][j] or "").strip()))
        county, total, foot, agg = "", defaultdict(int), None, defaultdict(int)
        for r in grid[head + 2:]:
            first = str(r[0] or "").strip()
            if first == "Office Totals:" or str(r[1] or "").strip() == "Office Totals:":
                foot = sum(num(r[j]) for j, _, _ in cols)
                continue
            if first.endswith("Totals:") or not r[1] or str(r[1]).strip().endswith("Totals:"):
                continue
            if first:
                county = first
            fips = county_fips(state, county)
            if not fips:
                unmatched.add(county)
            unit = re.sub(r"\s+", " ", str(r[1])).strip()
            for j, cand, party in cols:
                agg[(fips, unit, cand, party)] += num(r[j])
                total[title] += num(r[j])
        if foot != total[title]:
            unmatched.add(f"{title}: lines {total[title]} vs office total {foot}")
        for (fips, unit, cand, party), votes in agg.items():
            row = _row(state, title, "precinct", f"{fips}:{unit}", unit, cand, party, votes, fips)
            if row:
                out.append(row)
    return out, unmatched


_IL_ORD = {"FIRST": 1, "SECOND": 2, "THIRD": 3, "FOURTH": 4, "FIFTH": 5, "SIXTH": 6, "SEVENTH": 7, "EIGHTH": 8, "NINTH": 9, "TENTH": 10,
           "ELEVENTH": 11, "TWELFTH": 12, "THIRTEENTH": 13, "FOURTEENTH": 14, "FIFTEENTH": 15, "SIXTEENTH": 16, "SEVENTEENTH": 17,
           "EIGHTEENTH": 18, "NINETEENTH": 19, "TWENTIETH": 20, "THIRTIETH": 30, "FORTIETH": 40, "FIFTIETH": 50, "SIXTIETH": 60,
           "SEVENTIETH": 70, "EIGHTIETH": 80, "NINETIETH": 90, "HUNDREDTH": 100,
           "TWENTY": 20, "THIRTY": 30, "FORTY": 40, "FIFTY": 50, "SIXTY": 60, "SEVENTY": 70, "EIGHTY": 80, "NINETY": 90, "HUNDRED": 100, "ONE": 0, "AND": 0}


def il_sbe(state="IL"):
    """Illinois State Board of Elections, Official Canvass of the general election
    (raw/direct/IL/official-canvass.pdf, read with pdftotext -layout), for the State Senate and the House
    of Representatives only: the canvass prints every office, and the other offices stay on their own
    sources. A contest is a centred office line ("STATE SENATOR", "REPRESENTATIVE IN THE GENERAL
    ASSEMBLY"), a district line in words ("FIFTY-NINTH LEGISLATIVE DISTRICT"; the word DISTRICT is
    sometimes missing), one line per candidate ("(Won)  Paul Jacobs   REP   48,845   65.14%"; a write-in
    has no party and ends "W-I"), then a table with one row per county and one column per candidate in the
    same order ("JACKSON   3,842(DEM)   3,866   7,708"). Every candidate's counties must add up to the
    printed total, or the read stops. A write-in candidate keeps the printed name, with party "Write-in"."""
    import subprocess
    pdf = RAW / "direct" / state / "official-canvass.pdf"
    text = subprocess.run(["pdftotext", "-layout", str(pdf), "-"], capture_output=True, text=True, check=True).stdout
    offices = {"STATE SENATOR": "State Senate", "REPRESENTATIVE IN THE GENERAL ASSEMBLY": "State House"}
    party_of = {"DEM": "Democratic", "REP": "Republican", "LIB": "Libertarian", "GRN": "Green", "IND": "Independent"}
    contests, cur, office = [], None, None
    for raw in text.splitlines():
        line = raw.replace("\f", "")
        s = line.strip()
        if not s:
            continue
        if s in offices:
            office, cur = offices[s], None
            continue
        if office:
            m = re.match(r"^([A-Z -]+?)\s+(?:LEGISLATIVE|REPRESENTATIVE)(?:\s+DISTRICT)?$", s)
            words = re.split(r"[\s-]+", m.group(1)) if m else []
            if not words or any(w not in _IL_ORD for w in words):
                raise ValueError(f"{state} canvass: no district in {s!r} after {office}")
            cur = {"contest": f"{office} {sum(_IL_ORD[w] for w in words)}", "cands": [], "rows": []}
            contests.append(cur)
            office = None
            continue
        if cur is None:
            continue
        m = re.match(r"^\s+(\(Won\))?\s*(\S.*?)\s{2,}(?:([A-Z]{2,5})\s+)?([\d,]+)\s+(?:<\s*)?[\d.]+%(\s+W-I)?\s*$", line)
        if m and (m.group(3) or m.group(5)):
            cur["cands"].append({"name": tidy_name(m.group(2)), "party": "Write-in" if m.group(5) else party_of.get(m.group(3), m.group(3)),
                                 "votes": num(m.group(4)), "won": bool(m.group(1))})
            continue
        if s.startswith(("PLURALITY", "COUNTY")) or re.fullmatch(r"\d{1,3}", s) or re.fullmatch(r"[A-Z]{2,5}(\s+[A-Z]{2,5})*", s):
            continue                                  # plurality line, table header, page number, the header's party codes
        m = re.match(r"^(\S.*?)\s{2,}(?:[\d,]+\([A-Z]+\)|TIE|0)\s+([\d,\s]+)$", line)
        if m:
            cur["rows"].append((m.group(1).strip(), [num(x) for x in m.group(2).split()]))
            continue
        cur = None                                    # any other line is the next office's heading
    out, unmatched = [], set()
    for c in contests:
        sums = [0] * len(c["cands"])
        for county, vals in c["rows"]:
            if len(vals) != len(sums):
                raise ValueError(f"{state} canvass {c['contest']} {county}: {len(vals)} columns for {len(sums)} candidates")
            fips = county_fips(state, county)
            if not fips:
                unmatched.add(county)
            for j, (cand, v) in enumerate(zip(c["cands"], vals)):
                sums[j] += v
                r = _row(state, c["contest"], "county", fips, county.title(), cand["name"], cand["party"], v, fips)
                if r and fips:
                    out.append(r)
        if sums != [x["votes"] for x in c["cands"]] or sum(x["won"] for x in c["cands"]) != 1:
            raise ValueError(f"{state} canvass {c['contest']}: counties {sums} against printed {[(x['name'], x['votes'], x['won']) for x in c['cands']]}")
        for cand in c["cands"]:
            r = _row(state, c["contest"], "state", "", state, cand["name"], cand["party"], cand["votes"], "", winner="1" if cand["won"] else "")
            if r:
                out.append(r)
    return out, unmatched


def ky_sbe(state="KY"):
    """Kentucky State Board of Elections, certification of vote totals for the general election
    (raw/direct/KY/certification.pdf, read with pdftotext -layout), for the State Senate and the House of
    Representatives only; the other offices stay on their own sources. A contest is a centred office
    line ("State Representative"), a district line ("71st Representative District", "2nd Senatorial
    District"), a line of parties, the candidates' given names, their surnames in capitals, one row per
    county with one figure per candidate, and "Total Votes". A contest that runs over a page repeats the
    parties and names. Every candidate's counties must add up to the printed total, or the read stops.
    The certification marks no winner: the winner is the candidate with the most votes (the read stops on
    a tie). A write-in candidate keeps the printed name, with party "Write-in"."""
    import subprocess
    pdf = RAW / "direct" / state / "certification.pdf"
    text = subprocess.run(["pdftotext", "-layout", str(pdf), "-"], capture_output=True, text=True, check=True).stdout
    offices = {"State Senator": "State Senate", "State Representative": "State House"}
    party_of = {"Republican Party": "Republican", "Democratic Party": "Democratic", "Libertarian Party": "Libertarian",
                "Kentucky Party": "Kentucky Party", "Independent": "Independent", "Write-In": "Write-in"}
    cells = lambda line: [c for c in re.split(r"\s{2,}", line.strip()) if c]
    contests, cur, office, head = [], None, None, []
    for raw in text.splitlines():
        line = raw.replace("\f", "")
        s = line.strip()
        if not s or s.startswith("Commonwealth of Kentucky"):
            continue
        if s in offices:
            office, cur = offices[s], None
            continue
        if office:
            m = re.fullmatch(r"(\d+)(?:st|nd|rd|th) (?:Representative|Senatorial) District", s)
            if not m:
                office = None                         # the title page names the office without a district
                continue
            cur = {"contest": f"{office} {int(m.group(1))}", "head": [], "rows": [], "total": None}
            contests.append(cur)
            office, head = None, []
            continue
        if cur is None:
            continue
        m = re.match(r"^\s+(\S.*?)\s{2,}(\d[\d,]*(?:\s+\d[\d,]*)*)\s*$", line)
        if m:
            vals = [num(x) for x in m.group(2).split()]
            if head:                                  # parties, given names, surnames: on the first page and again on each later one
                if len(head) != 3 or any(len(h) != len(vals) for h in head):
                    raise ValueError(f"{state} certification {cur['contest']}: heading {head} for {len(vals)} columns")
                if cur["head"] and cur["head"] != head:
                    raise ValueError(f"{state} certification {cur['contest']}: the heading changes between pages")
                cur["head"], head = head, []
            if m.group(1).strip() == "Total Votes":
                cur["total"], cur = vals, None
            else:
                cur["rows"].append((m.group(1).strip(), vals))
            continue
        if re.search(r"\d", s) and not head:
            cur = None                                # any other line is the next office's heading
            continue
        head.append(cells(line))
    out, unmatched = [], set()
    for c in contests:
        if c["total"] is None or not c["head"]:
            raise ValueError(f"{state} certification {c['contest']}: no heading or no total line")
        parties, given, sur = c["head"]
        cands = [{"name": f"{g} {tidy_name(s2.upper())}", "party": party_of.get(p, p)} for p, g, s2 in zip(parties, given, sur)]
        sums = [0] * len(cands)
        for county, vals in c["rows"]:
            if len(vals) != len(sums):
                raise ValueError(f"{state} certification {c['contest']} {county}: {len(vals)} columns for {len(sums)} candidates")
            fips = county_fips(state, county)
            if not fips:
                unmatched.add(county)
            for j, (cand, v) in enumerate(zip(cands, vals)):
                sums[j] += v
                r = _row(state, c["contest"], "county", fips, county, cand["name"], cand["party"], v, fips)
                if r and fips:
                    out.append(r)
        top = sorted(sums, reverse=True)
        if sums != c["total"] or (len(top) > 1 and top[0] == top[1]):
            raise ValueError(f"{state} certification {c['contest']}: counties {sums} against printed {c['total']}")
        for cand, v in zip(cands, sums):
            r = _row(state, c["contest"], "state", "", state, cand["name"], cand["party"], v, "", winner="1" if v == top[0] else "")
            if r:
                out.append(r)
    return out, unmatched


ADAPTERS = {"il_sbe": il_sbe, "ky_sbe": ky_sbe, "wi_wec": wi_wec, "de_doe": de_doe, "ks_sos": ks_sos, "md_sbe": md_sbe, "ma_sec": ma_sec, "ct_sots": ct_sots, "ri_boe": ri_boe, "nm_sos": nm_sos, "me_sos": me_sos, "vt_sos": vt_sos, "al_sos": al_sos, "results_export_counties": results_export_counties, "wy_sos": wy_sos, "clarity": clarity, "results_export": results_export, "enhanced_voting": enhanced_voting, "ncsbe": ncsbe, "mn_sos": mn_sos, "hi_oe": hi_oe}
