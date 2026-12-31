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
    or_sos            OR               SoS abstract of votes (PDF): a table per contest, a line per county
    la_sos            LA               SoS results by parish, a CSV per race with a column per candidate
    ca_sos            CA               SoS Statement of Vote workbook: one line per county, contest and candidate
    totalresults      AR ND            the totalresults service's JSON: contests of a type with votes statewide and by county
    pa_dos            PA               Department of State county report per office (CSV)
    va_elect          VA               Department of Elections results report (CSV): every contest by locality and precinct
    tn_sos            TN               SoS results-by-precinct workbook: a line per precinct and contest, candidates across
    co_sos            CO               SoS certified candidate results workbook: one line per office, candidate and county
"""
import csv, io, json, re, unicodedata, zipfile
from collections import defaultdict

import common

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
    [contest, "County", "NAME\nParty", ...], one row per county, then TOTALS. Precincts come from the same
    export's per-county workbooks where they are on disk."""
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
    # Precincts: the same export, one workbook per county (raw/direct/{state}/precincts/{County}.xlsx), the
    # header's second cell "Precinct". A county's precinct sum is checked against its line above.
    county_votes = {(r.county_fips, r.contest, r.candidate): r.votes for r in out if r.level == "county"}
    for path in sorted(glob.glob(str(RAW / "direct" / state / "precincts" / "*.xlsx"))):
        county = path.rsplit("/", 1)[1][:-5]
        fips = county_fips(state, county)
        if not fips:
            unmatched.add(county)
        sums = defaultdict(int)
        for ws in openpyxl.load_workbook(path, read_only=True).worksheets:
            cands, contest = None, None
            for row in ws.iter_rows(values_only=True):
                if len(row) > 2 and row[1] == "Precinct" and row[0]:
                    contest = re.sub(r"\s+", " ", str(row[0])).strip()
                    cands = [(str(c).split("\n")[0].strip(), (str(c).split("\n") + [""])[1].strip()) if c else None for c in row[2:]]
                    if not classify(contest):
                        cands = None
                    continue
                if not cands or not row[1]:
                    continue
                pct = re.sub(r"\s+", " ", str(row[1])).strip()
                if pct.upper() == "TOTALS":
                    cands = None
                    continue
                for cand, v in zip(cands, row[2:]):
                    if cand:
                        r = _row(state, contest, "precinct", f"{fips}:{pct}", pct, cand[0], cand[1], num(v), fips)
                        if r:
                            sums[(r.contest, r.candidate)] += r.votes
                            out.append(r)
        for (contest, cand), v in sums.items():
            if county_votes.get((fips, contest, cand), v) != v:
                raise ValueError(f"{state} {county} {contest} {cand}: precincts {v} vs county line {county_votes[(fips, contest, cand)]}")
    # Counties whose own workbook the export refuses: the export by contest instead (raw/direct/{state}/precincts/
    # by_contest/*.xlsx, downloaded by hand), one workbook per contest with a sheet per county. A county that has
    # its own workbook is not read here; a contest downloaded twice is read once; the same check applies.
    own = {path.rsplit("/", 1)[1][:-5] for path in glob.glob(str(RAW / "direct" / state / "precincts" / "*.xlsx"))}
    seen, sums = set(), defaultdict(int)
    for path in sorted(glob.glob(str(RAW / "direct" / state / "precincts" / "by_contest" / "*.xlsx"))):
        for ws in openpyxl.load_workbook(path, read_only=True).worksheets:
            county = ws.title.strip()
            if county in own:
                continue
            fips = county_fips(state, county)
            if not fips:
                unmatched.add(county)
            cands, contest = None, None
            for row in ws.iter_rows(values_only=True):
                if len(row) > 2 and row[1] == "Precinct" and row[0]:
                    contest = re.sub(r"\s+", " ", str(row[0])).strip()
                    cands = [(str(c).split("\n")[0].strip(), (str(c).split("\n") + [""])[1].strip()) if c else None for c in row[2:]]
                    if not classify(contest) or (county, contest) in seen:
                        cands = None
                    seen.add((county, contest))
                    continue
                if not cands or not row[1]:
                    continue
                pct = re.sub(r"\s+", " ", str(row[1])).strip()
                if pct.upper() == "TOTALS":
                    cands = None
                    continue
                for cand, v in zip(cands, row[2:]):
                    if cand:
                        r = _row(state, contest, "precinct", f"{fips}:{pct}", pct, cand[0], cand[1], num(v), fips)
                        if r:
                            sums[(fips, r.contest, r.candidate)] += r.votes
                            out.append(r)
    for (fips, contest, cand), v in sums.items():
        if county_votes.get((fips, contest, cand), v) != v:
            raise ValueError(f"{state} {fips} {contest} {cand}: precincts {v} vs county line {county_votes[(fips, contest, cand)]}")
    lacking = sorted({(f, c) for (f, c, cand), v in county_votes.items() if v and f in {k[0] for k in sums}} - {k[:2] for k in sums})
    if lacking:
        raise ValueError(f"{state}: contests with a county line and no precinct sheet among the by-contest workbooks: {lacking}")
    return out, unmatched


def _local_precincts(state, certified_rows, items, contest_of):
    """Precinct rows from counties' own files. `items` yields (county, precinct, contest title, candidate as
    printed, votes); `contest_of(title)` gives the contest's title in the state's file, or None for a contest
    that is not ours. A printed line ("JOSH SHAPIRO & AUSTIN DAVIS DEM", "Shapiro, Josh") is the contest's
    certified candidate whose surname comes first in it; a line that names none (the counties' write-in totals,
    which the states do not certify by name) is not taken. Stops on a contest the state's file does not hold."""
    certified = defaultdict(dict)
    for r in certified_rows:
        if r.candidate != "Write-in":
            certified[r.contest][name_key(r.candidate)] = (r.candidate, r.party)
            two = re.sub(r"[^a-z]", "", "".join(r.candidate.lower().split()[-2:]))   # "De Stefano", printed "DeStefano"
            certified[r.contest].setdefault(two, (r.candidate, r.party))
    shared = defaultdict(lambda: defaultdict(list))
    for r in certified_rows:
        if r.candidate != "Write-in" and (r.candidate, r.party) not in shared[r.contest][name_key(r.candidate)]:
            shared[r.contest][name_key(r.candidate)].append((r.candidate, r.party))
    shared = defaultdict(dict, {c: {k: v for k, v in d.items() if len(v) > 1} for c, d in shared.items()})
    votes = defaultdict(int)
    for county, pct, title, printed, v in items:
        contest = contest_of(title)
        if not contest or not classify(contest):
            continue
        if contest not in certified:
            raise RuntimeError(f"{state} {county}: {title!r} is not a certified contest")
        words = [name_key(w) for w in re.split(r"[\s/&,]+", re.sub(r"\([^)]*\)", " ", printed)) if w]
        who = next((certified[contest][w] for w in words if w in certified[contest]), None)
        if who and name_key(who[0]) in shared[contest]:   # two candidates of one surname (Jackie Baker, Lisa Baker): the first name decides
            firsts = {re.sub(r"[^a-z]", "", w.lower()) for w in re.split(r"[\s/&,]+", printed)}
            same = [c for c in shared[contest][name_key(who[0])] if re.sub(r"[^a-z]", "", c[0].lower().split()[0]) in firsts]
            if len(same) != 1:
                raise RuntimeError(f"{state} {county} {contest}: {printed!r} names no one certified candidate")
            who = same[0]
        if who:
            votes[(county, pct, contest, *who)] += v
    out = []
    for (county, pct, contest, cand, party), v in votes.items():
        fips = county_fips(state, county)
        if not fips:
            raise RuntimeError(f"{state}: no county {county!r}")
        row = _row(state, contest, "precinct", f"{fips}:{pct}", pct, cand, party, v, fips)
        if row:
            out.append(row)
    return out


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
            oname = (o.findtext("OfficeName") or "").strip().upper()
            office = office_of.get(oname)
            if not office and (classify(oname) or ("",))[0] == "sw":   # kept only when the statewide offices' extractors widen the filter
                office = "sw"
            if not office:
                continue
            seat, label = {"house": ("1", "Representative to Congress"), "governor": ("", "Governor"), "sw": (oname, oname.title()),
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
    # County workbooks ("LGX Results.xlsx" and its like, downloaded by hand as _county_*.xlsx): a contest's "Total"
    # sheet lists its counties with nothing masked, so they add up to the state rows. Where a contest has one,
    # its county rows come from there and the precinct workbook's masked TOTALS line is left out.
    exact, masked = set(), []
    by_name = {name: code for (_, name), code in party.items()}   # these sheets carry no race id: the party is the candidate's
    for path in sorted(glob.glob(str(RAW / "direct" / state / "_county_*.xlsx"))):
        wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
        for ws in wb.worksheets:
            if not ws.title.startswith("Total"):   # the other sheets split the same votes by how they were cast
                continue
            contest, names = None, []
            for row in ws.iter_rows(values_only=True):
                if len(row) > 2 and row[1] == "County" and row[0]:
                    contest, names = re.sub(r"\s+", " ", str(row[0])).strip(), [cand(c) if c else None for c in row[2:]]
                    continue
                if not contest or len(row) < 3 or not row[1] or str(row[1]).strip().upper().startswith("TOTAL"):
                    continue
                county = str(row[1]).strip()
                fips = county_fips(state, county)
                if not fips:
                    unmatched.add(county)
                for name, v in zip(names, row[2:]):
                    if name:
                        hidden = str(v).strip() == "*"
                        r = _row(state, contest, "county", fips, county, name, by_name.get(name, ""), 0 if hidden else num(v), fips)
                        if r:
                            out.append(r)
                            exact.add(contest)
                            if hidden:
                                masked.append(r)
    # A masked cell ("*", one in 2026: U.S. House 2 in Chaves County) is the candidate's state row less the
    # other counties, when it is the candidate's only one.
    for r in masked:
        same = [x for x in out if (x.office, x.seat, x.special, x.candidate) == (r.office, r.seat, r.special, r.candidate)]
        whole = [x.votes for x in same if x.level == "state"]
        if len(whole) == 1 and sum(1 for x in masked if x in same) == 1:
            r.votes = whole[0] - sum(x.votes for x in same if x.level == "county")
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
                if total and contest in exact:
                    continue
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
    for extra in ("Comptroller", "Attorney General"):   # kept only when the statewide offices' extractors widen the filter
        if classify(extra):
            office_of[extra] = "sw"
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
        seat = "" if office in ("governor", "senate") else r["Office Name"].upper() if office == "sw" else dist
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


MA_TRACKED = {"173520": "Attorney General", "173521": "Auditor", "173530": "Secretary of the Commonwealth", "173533": "Treasurer"}


def ma_sec(state="MA", level=""):
    """Massachusetts Secretary of the Commonwealth, one CSV per contest (raw/direct/MA/<id>.csv, listed in
    index.json; see fetch.py): a candidate row, a party row, then a line per precinct (City/Town, Ward,
    Pct) and a TOTALS line, which is the state row. Early and mail ballots are counted in the voter's
    precinct. The unit is "Town Pct 3" or "Town Pct 2-3" (ward-precinct), the name the map's precincts
    carry. Legislative districts are named: the seat key is the name folded as common.nyt_seat folds
    the site's ("First Plymouth & Norfolk" and "1st Plymouth and Norfolk" → "1stplymouthnorfolk").
    "All Others" is the write-in line; Blanks and Total Votes Cast are dropped. "Unenrolled" (no party)
    is filed as Independent. `level="precinct"` adds the four tracked statewide offices, whose contest files by
    precinct are kept apart (raw/direct/MA/tracked/<id>.csv, the same download, fetched 2026-12-27) and are read
    only for their split by legislative district (scripts/statewide/build_leg_district_2026.py): they are no
    part of the results build."""
    county = {t: c for c, ts in MA_COUNTY.items() for t in ts.split("|")}
    index = read_json(RAW / "direct" / state / "index.json")
    files = {eid: RAW / "direct" / state / f"{eid}.csv" for eid in index}
    if level == "precinct":
        index = {**index, **{eid: ["tracked", name] for eid, name in MA_TRACKED.items()}}
        files.update({eid: RAW / "direct" / state / "tracked" / f"{eid}.csv" for eid in MA_TRACKED})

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
            "tracked": ("sw", "", district),
        }[office_name]
        with open(files[eid], newline="", encoding="utf-8-sig") as f:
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
    governor's line names the ticket ("A / B"): the first name is kept.

    The Kansas House and Kansas Senate workbooks (state_house.xlsx, state_senate.xlsx; posted by 2026-12-31):
    a district wholly inside one of the four large counties is not on the long sheet, so its candidates
    (name, party, district) are taken from the certified Official Vote Totals; the Senate was not up in
    2026, so its two contests (24 on the long sheet, 25 on Sedgwick's) are the specials for unexpired terms."""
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
            m = re.fullmatch(r"Kansas Senate (\d+)", contest or "")
            if m:
                contest = f"State Senate {m.group(1)} (Unexpired Term)"
            last, _, first = cand.split(" / ")[0].partition(",")
            name = re.sub(r"\s+", " ", f"{first.strip()} {last.strip()}").strip()
            if (contest, name, party) not in known[name_key(name)]:
                known[name_key(name)].append((contest, name, party))
            fips = county_fips(state, cname)
            if not fips:
                unmatched.add(cname)
            add(contest, name, party, fips, cname, pct, num(v))
            county[(contest, name, party, fips, cname)] += num(v)
        stem = path.rsplit("/", 1)[-1]
        if stem.startswith("state_"):
            on_sheet = {k[0] for ks in known.values() for k in ks}
            office = "state_house" if "house" in stem else "state_senate"
            for contest, name, party, _v in _ks_totals_lines(state):
                if contest not in on_sheet and classify(contest)[0] == office:
                    known[name_key(name)].append((contest, name, party))
        for ws in wb.worksheets[1:]:
            cname = ws.title.strip().title()
            fips = county_fips(state, cname)
            if not fips:
                unmatched.add(cname)
            rows = [list(r) for r in ws.iter_rows(values_only=True)]
            first = next(i for i, r in enumerate(rows) if len(r) > 2 and (isinstance(r[2], (int, float)) or "redact" in str(r[2]).lower()))
            cols = {}
            c0 = 2 if "NAME" in str(rows[0][1] or "").upper() else 1   # Wyandotte's Secretary of State sheet has no precinct-name column
            for j in range(c0, len(rows[0])):
                label = re.sub(r"^(DEM|REP|LIB)\s+", "", str(rows[first - 1][j] or "").strip())
                if not label:
                    continue
                head = str(rows[0][j] or "")
                if stem.startswith("state_") and not re.search(r"(?i)representative|senat", head):
                    continue                     # Johnson's legislative sheet also carries the State Board of Education
                dist = re.search(r"(\d+)", head)
                hits = [k for k in known[name_key(label.split(" / ")[0])] if not dist or re.search(rf"\b{dist.group(1)}\D*$", k[0])]
                if len(hits) != 1:
                    raise RuntimeError(f"KS {ws.title} {head!r} {label!r}: {len(hits)} candidates match")
                cols[j] = hits[0]
            for r in rows[first:]:
                pct = str(r[c0 - 1] if r[c0 - 1] is not None else "").strip()
                if not pct:
                    continue
                for j, (contest, name, party) in cols.items():
                    if pct.upper() == "COUNTY TOTALS" or (c0 == 1 and pct.upper() == "ZZZ"):   # the totals line's code where the sheet has no name column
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
            if stem.startswith("state_"):
                continue                         # the legislature's state figures are the certified Official Vote Totals' (Wyandotte's own total for House 36 is one vote above)
            r = _row(state, contest, "state", "", state, name, party, v, "")
            if r:
                out.append(r)
    out += ks_vote_totals(state, {(r.office, r.seat, r.special) for r in out if r.office.startswith("state_") and r.level == "state"})
    return out, unmatched


def _ks_totals_lines(state):
    """The Kansas Secretary of State's certified Official Vote Totals (raw/direct/KS/official-vote-totals.pdf), its
    legislative contests: (contest, candidate, party, votes). pdftotext -layout prints a contest line ("Kansas House
    of Representatives 2", "Kansas Senate 25"), then one line per candidate: "D-Avery Rowland   2,783   34.21%"."""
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
            out.append((contest, m.group(2).strip(), party_of.get(m.group(1) or "", m.group(1) or ""), num(m.group(3))))
    return out


def ks_vote_totals(state, have):
    """Toplines from the certified Official Vote Totals (_ks_totals_lines): the state figures of the Kansas House and
    the Senate specials (their workbooks give the county and precinct rows only)."""
    out = []
    for contest, name, party, v in _ks_totals_lines(state):
        r = _row(state, contest, "state", "", state, name, party, v, "")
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


# A party the Colorado spreadsheet prints wrongly, by (office, candidate): the party of the state's own signed
# Abstract of Votes Cast. Amy L. Lunde, House 56, is "Democratic Party" on every line of the spreadsheet; the
# abstract (2026GeneralStateAbstractofResultsCast.pdf, p. 28) prints "Amy L. Lunde (LBR) 10,597 23.68 %" and the
# general candidate list certified 4 September prints Libertarian Party. No Democrat ran (checked 2026-12-26).
CO_PARTY = {("56", "Amy L. Lunde"): "Libertarian Party"}


def co_sos(state="CO"):
    """Colorado Secretary of State, certified results of the 2026 General Election (raw/direct/CO.xlsx =
    coloradosos.gov/pubs/elections/Results/2026/2026GeneralCandidateResults.xlsx, posted with the statewide
    abstract of votes cast): one sheet, one line per office, candidate and county (Office, Candidate, Party,
    County, Votes Received), then a "Total" line per candidate and a "Total Votes" line per office, both
    left out. The governor's line names the ticket ("Phil Weiser / Lesley Dahlkemper"): the first name is
    kept. Certified write-in candidates are lines of the sheet with no party. The workbook is the state and
    county level; the precinct rows are _co_precincts below."""
    import openpyxl
    ws = openpyxl.load_workbook(RAW / "direct" / f"{state}.xlsx", read_only=True, data_only=True).worksheets[0]
    rows = ws.iter_rows(values_only=True)
    head = [str(c or "").strip() for c in next(rows)]
    ix = {k: head.index(k) for k in ("Office", "Candidate", "Party", "County", "Votes Received")}
    out, unmatched = [], set()
    for r in rows:
        office, cand, party, county, votes = (r[ix[k]] for k in ("Office", "Candidate", "Party", "County", "Votes Received"))
        if not office or not county or str(county).strip() == "Total" or str(cand).strip() == "Total Votes":
            continue
        fips = county_fips(state, str(county))
        if not fips:
            unmatched.add(str(county))
        name = tidy_name(str(cand).split(" / ")[0])
        if "State Representative" in str(office):
            party = CO_PARTY.get((re.sub(r"\D", "", str(office)), str(cand).strip()), party)
        row = _row(state, str(office), "county", fips, str(county).strip(), name, re.sub(r"\s+Party$", "", str(party or "").strip()), num(votes), fips)
        if row:
            out.append(row)
    # A precinct line takes the certified spelling of the contest's candidate with the same surname
    # (the counties print Mark 'Marky Jr' Elworth, the state Mark "Marky Jr" Elworth).
    spelled = {(r.office, r.seat, name_key(r.candidate)): r.candidate for r in out}
    pct = _co_precincts(state, unmatched)
    for r in pct:
        r.candidate = spelled.get((r.office, r.seat, name_key(r.candidate)), r.candidate)
    return out + pct, unmatched


CO_PARTY_CODE = {"DEM": "Democratic", "REP": "Republican", "LBR": "Libertarian", "GRN": "Green", "ACN": "American Constitution", "UNI": "Unity",
                 "APV": "Approval Voting", "FWD": "Forward", "UAF": "Unaffiliated", "CTR": "Colorado Center", "NLP": "No Labels"}


def _co_precincts(state, unmatched):
    """Colorado's precinct results: the Secretary of State's results site has a sub-site per county
    (results.enr.clarityelections.com/CO/{County}/{id}/, fetched one request at a time by
    fetch_clarity_precincts.py into raw/direct/CO/precincts/{County}/). ALL.json lists areas: `A` the area's
    name, `C` its contest keys, `V` the votes per contest in the candidate order of summary.json (`CH`, with the
    parties in `P`). Area "-1" is the county total and is left out.

    A precinct is named by its 10-digit state number ("2171962219": congressional district, state senate
    district, state house district, county, and the county's three-digit precinct number) or, in some
    counties, by the three-digit number alone; the unit is the three-digit number, the name the 2024 map
    carries. A precinct divided into ballot styles ("2171962219 - 044", "243-14") is added up. "STATE" is the
    county's line for votes it reports under no precinct and stays its own unit. Areas that are not precincts
    (fire and school districts) hold none of our contests. A name that fits none of these stops the build."""
    import glob
    out = []
    for folder in sorted(glob.glob(str(RAW / "direct" / state / "precincts" / "[!_]*"))):
        county = folder.rsplit("/", 1)[1].replace("_", " ")
        fips = county_fips(state, county)
        if not fips:
            unmatched.add(county)
            continue
        contests = {str(c["K"]): c for c in read_json(f"{folder}/summary.json")}
        for area in read_json(f"{folder}/ALL.json")["Contests"]:
            name = str(area["A"]).strip()
            if name == "-1":
                continue
            m = re.fullmatch(r"\d{7}(\d{3})(?:\s*-\s*\S+)?", name) or re.fullmatch(r"(?:MP)?(\d{3})(?:\s*-\s*\S+)?", name)   # San Juan's one precinct prints "MP001"
            pct = m.group(1) if m else "STATE" if name.upper() == "STATE" else None
            for key, votes in zip(area["C"], area["V"]):
                c = contests[str(key)]
                text = re.sub(r"\s+", " ", c["C"])
                if not classify(text) or re.match(r"Regent|State Board of Education", text):   # "... - Congressional District 2"
                    continue
                if pct is None:
                    if any(votes):
                        raise ValueError(f"{state} {county}: area {name!r} is no precinct number and holds votes for {text}")
                    continue
                for who, party, v in zip(c["CH"], c["P"], votes):
                    row = _row(state, text, "precinct", f"{fips}:{pct}", pct, tidy_name(str(who).split(" / ")[0]), CO_PARTY_CODE.get(party, party), num(v), fips,
                               vote_for=num(c.get("VF")) or 1)
                    if row:
                        out.append(row)
    return out


NY_PARTY = {"DEM": "Democratic", "REP": "Republican", "CON": "Conservative", "WOR": "Working Families", "LIB": "Libertarian",
            "GRE": "Green", "IND": "Independence"}
NY_BOROUGH = {"bronx": "Bronx", "kings": "Kings", "new york": "New York", "queens": "Queens", "richmond": "Richmond"}


def ny_sboe(state="NY"):
    """New York State Board of Elections, certified results of the 2026 General Election (raw/direct/NY.xlsx =
    "2026 GE Accessible Results CERTIFIED 12092026", downloaded by hand from elections.ny.gov): one sheet per
    contest. Governor, Comptroller and Attorney General hold one line per county and one column per candidate
    and party line; "CD n", "SD n" and "AD n" hold one line per candidate and party line and one column per
    county ("Part of Kings County"). New York lets several parties nominate one person: the lines of one
    person are added into one line of the candidate, whose party is Democratic if one of the lines is the
    Democratic line, Republican if one is the Republican line (the first printed of the two where a person
    holds both), and otherwise the party of the first line printed. The governor's column names the ticket:
    the first name is kept. Scattering is the write-in line; Blank and Void are left out. A sheet whose
    lines do not add up to its printed "Total Votes by Candidate" is reported as unmatched. The workbook is
    the state and county level; election districts come from the county boards' and the city board's own
    files (ny_precincts.py). The judicial sheets are not ours."""
    import openpyxl
    wb = openpyxl.load_workbook(RAW / "direct" / f"{state}.xlsx", read_only=True, data_only=True)
    out, unmatched = [], set()
    kinds = {"CD": "U.S. House District {}", "SD": "State Senate District {}", "AD": "State Assembly District {}"}

    def split(label):
        """("Kathy C. Hochul", "Democratic") from "Kathy C. Hochul/\nAdrienne E. Adams (DEM)"."""
        m = re.match(r"(.*?)\s*\(([^()]+)\)\s*$", re.sub(r"\s+", " ", str(label)).strip())
        if not m:
            return None
        return tidy_name(m.group(1).split("/")[0]), NY_PARTY.get(m.group(2).strip(), m.group(2).strip())

    def county(label):
        name = re.sub(r"\s+", " ", str(label)).replace("Part of ", "").replace("Vote Results", "").strip()
        name = re.sub(r"\s+County$", "", name)
        name = {"Green": "Greene"}.get(name, name)      # Assembly sheet 102 prints the county without its last letter
        return name, county_fips(state, name)

    for ws in wb.worksheets:
        title = ws.title.strip()
        m = re.fullmatch(r"(CD|SD|AD) (\d+)", title)
        if m:
            contest = kinds[m.group(1)].format(int(m.group(2)))
        elif title in ("Governor", "Comptroller", "Attorney General"):
            contest = title
        else:
            continue
        grid = [list(r) for r in ws.iter_rows(values_only=True)]
        grid = [r for r in grid[1:] if r and r[0] is not None and str(r[0]).strip()]
        head, body = grid[0], grid[1:]
        cells, printed = [], {}       # (candidate, party, county name, fips, votes), candidate → printed total
        if m:
            cols = [(j, *county(c)) for j, c in enumerate(head) if j and c and not str(c).startswith("Total Votes")]
            tot = next(j for j, c in enumerate(head) if str(c or "").strip() == "Total Votes by Candidate")
            for r in body:
                first = str(r[0]).strip()
                who = ("Write-in", "") if first == "Scattering" else split(first)
                if not who:
                    continue
                cells += [(who[0], who[1], name, fips, num(r[j])) for j, name, fips in cols]
                if r[tot] not in (None, ""):
                    printed[who[0]] = num(r[tot])
        else:
            cols = [(j, ("Write-in", "") if str(c).strip() == "Scattering" else split(c)) for j, c in enumerate(head) if j and c]
            cols = [(j, who) for j, who in cols if who]
            for r in body:
                first = str(r[0]).strip()
                if first == "Total Votes by Candidate":
                    for j, who in cols:
                        if r[j] not in (None, ""):
                            printed[who[0]] = num(r[j])
                elif not first.startswith("Total"):
                    name, fips = county(first)
                    cells += [(who[0], who[1], name, fips, num(r[j])) for j, who in cols]
        lines, votes, sums = {}, defaultdict(int), defaultdict(int)
        for cand, party, name, fips, v in cells:
            lines.setdefault(cand, []).append(party)
            votes[(cand, name, fips)] += v
            sums[cand] += v
        if any(sums[c] != t for c, t in printed.items()) or set(printed) - {"Write-in"} != set(lines) - {"Write-in"}:
            unmatched.add(f"{title}: lines do not add to the printed candidate totals")
        for (cand, name, fips), v in votes.items():
            if not fips:
                unmatched.add(name)
            party = next((p for p in lines[cand] if p in ("Democratic", "Republican")), lines[cand][0])
            row = _row(state, contest, "county", fips, name, cand, party, v, fips)
            if row:
                out.append(row)
    # Election districts, from the county boards and the city board (ny_precincts.py). A printed line ("Kathy C.
    # Hochul / Adrienne E. Adams (Working Families)", "Hochul and Adams") is the certified candidate of the contest
    # whose surname comes first in it; a person's party lines are added; any other name is a write-in.
    import ny_precincts
    certified = defaultdict(dict)
    for r in out:
        if r.candidate != "Write-in":
            certified[r.contest][name_key(r.candidate)] = (r.candidate, r.party)
            two = re.sub(r"[^a-z]", "", "".join(r.candidate.lower().split()[-2:]))   # "De Stefano", printed "DeStefano"
            certified[r.contest].setdefault(two, (r.candidate, r.party))
    votes = defaultdict(int)
    for county, ed, contest, printed, v in ny_precincts.districts(RAW / "direct" / state / "precincts"):
        words = [name_key(w) for w in re.split(r"[\s/&,]+", re.sub(r"\([^)]*\)", " ", printed)) if w]
        who = next((certified[contest][w] for w in words if w in certified[contest]), None)
        if who is None and contest in certified:
            who = ("Write-in", "")
        elif who is None:   # a tracked statewide office: no certified line in this run, the printed name stands
            who = (tidy_name(re.sub(r"\s*\([^)]*\)\s*$", "", printed).split("/")[0]), "")
        votes[(county, ed, contest, *who)] += v
    for (county, ed, contest, cand, party), v in votes.items():
        fips = county_fips(state, county)
        if not fips:
            unmatched.add(county)
        row = _row(state, contest, "precinct", f"{fips}:{ed}", ed, cand, party, v, fips)
        if row:
            out.append(row)
    return out, unmatched


MI_OFFICES = {"3": "Governor", "5": "Secretary of State", "6": "Attorney General", "7": "United States Senator",
              "8": "U.S. House District {}", "9": "State Senate District {}", "10": "State House District {}"}


OH_PARTY = {"D": "Democratic", "R": "Republican", "L": "Libertarian"}


def oh_sos(state="OH", level="county"):
    """Ohio Secretary of State, November 3, 2026 General Official Canvass, the summary-level workbook
    (raw/direct/OH.xlsx = "statewide-races-summary.xlsx", downloaded by hand: the site refuses scripts). Its
    sheets "Statewide Offices", "U.S. Congress" and "General Assembly" hold one line per county and one column
    per candidate, the contest's title above its first column. A candidate prints as "Name (D)"; a ticket as
    "A and B (D)", read as A; one with no letter is on the ballot without a party. Write-in candidates
    ("(WI)*") have no party in the canvass and are one write-in line. The precinct layer reads the canvass's
    precinct-level workbook (scripts/precincts/split_official.py), which carries no write-in votes. County
    level only; a county with no vote in a district contest is not a row of it. `level="precinct"` hands the
    precinct-level workbook's lines instead (data-entry/precincts/raw/official/oh/statewide-races-by-precinct.xlsx,
    the same layout with a line per precinct: county, precinct name, the county's precinct code), for the tracked
    offices' split by legislative district; a contest is kept for a precinct only where it has votes."""
    import openpyxl
    if level == "precinct":
        wb = openpyxl.load_workbook(RAW.parents[1] / "precincts" / "raw" / "official" / "oh" / "statewide-races-by-precinct.xlsx", read_only=True, data_only=True)
        out, unmatched = [], set()
        for sheet in ("Statewide Offices", "General Assembly"):
            it = wb[sheet].iter_rows(values_only=True)
            titles, names = next(it), next(it)
            cols, contest = [], None
            for i in range(8, len(names)):
                if i < len(titles) and titles[i]:
                    contest = re.sub(r"\s+", " ", str(titles[i])).strip()
                label = re.sub(r"\s+", " ", str(names[i] or "")).strip()
                if not label or not contest or "(WI)" in label:   # write-ins carry no precinct votes
                    continue
                m = re.match(r"(.*?)\s*(?:\((\w+)\))?\*?$", label)
                code = m.group(2) or ""
                cols.append((i, contest, re.split(r" and ", m.group(1))[0].strip(), OH_PARTY.get(code, code) if code else "Independent"))
            for row in it:
                county, code = str(row[0] or "").strip(), str(row[2] or "").strip().upper()
                if not county or not code or county in ("Total", "Percentage"):
                    continue
                fips = county_fips(state, county)
                if not fips:
                    unmatched.add(county)
                    continue
                live = {c for i, c, _, _ in cols if num(row[i])}
                for i, c, who, side in cols:
                    if c in live:
                        r = _row(state, c, "precinct", f"{fips}:{code}", str(row[1] or "").strip(), who, side, num(row[i]), fips)
                        if r:
                            out.append(r)
        return out, unmatched
    wb = openpyxl.load_workbook(RAW / "direct" / f"{state}.xlsx", read_only=True, data_only=True)
    out, unmatched = [], set()
    votes, party = defaultdict(int), {}
    for sheet in ("Statewide Offices", "U.S. Congress", "General Assembly"):
        it = wb[sheet].iter_rows(values_only=True)
        titles, names = next(it), next(it)
        start = list(names).index("Official Voter Turnout") + 1
        cols, contest = [], None
        for i in range(start, len(names)):
            if titles[i]:
                contest = re.sub(r"\s+", " ", str(titles[i])).strip()
            if not names[i] or not contest:
                continue
            m = re.match(r"(.*?)\s*(?:\((\w+)\))?\*?$", re.sub(r"\s+", " ", str(names[i])).strip())
            who, code = re.split(r" and ", m.group(1))[0].strip(), m.group(2) or ""
            if code == "WI":
                who, side = "Write-in", ""
            else:
                side = OH_PARTY.get(code, code) if code else "Independent"
            cols.append((i, contest, who))
            party.setdefault((contest, who), side)
        for row in it:
            county = str(row[0] or "").strip()
            if not county or county in ("Total", "Percentage"):
                continue
            for i, contest, who in cols:
                votes[(contest, county, who)] += num(row[i])
    live = defaultdict(int)
    for (contest, county, who), v in votes.items():
        live[(contest, county)] += v
    for (contest, county, who), v in votes.items():
        if not live[(contest, county)]:
            continue
        fips = county_fips(state, county)
        if not fips:
            unmatched.add(county)
        row = _row(state, contest, "county", fips, county, who, party[(contest, who)], v, fips)
        if row:
            out.append(row)
    return out, unmatched


IN_ORDINAL = {"first": 1, "second": 2, "third": 3, "fourth": 4, "fifth": 5, "sixth": 6, "seventh": 7, "eighth": 8, "ninth": 9}


def in_sos(state="IN", level="county"):
    """Indiana Election Division, the results site's statewide export "AllOfficeResults.csv" (raw/direct/IN.csv,
    downloaded by hand 2026-12-27 and byte for byte the file fetched on 17 Dec for the precinct layer): one line
    per precinct, office and candidate. Read here by county, for the totals and county rows of U.S. House, State
    Senate, State House and the three statewide offices; the precinct layer reads the same file through
    scripts/precincts/split_official.py (indiana_2026). The site's own setting still read "not certified" on
    17 Dec: the user ruled on 2026-12-27 to treat the file as certified. A write-in candidate the file lists
    with a party keeps a line; independent and no-party write-ins are one write-in line. `level="precinct"` hands
    the same lines by precinct (the tracked offices' split by legislative district asks for them)."""
    out, unmatched = [], set()
    votes, party = defaultdict(int), {}
    with open(RAW / "direct" / f"{state}.csv", newline="", encoding="utf-8-sig") as f:
        for r in csv.DictReader(f):
            cat, text = r["OfficeCategory"], r["Office"]
            if cat == "US Representative":
                contest = "U.S. House District %d" % IN_ORDINAL[re.search(r"Representative, (\w+) District", text).group(1).lower()]
            elif cat in ("State Senator", "State Representative"):
                contest = "State %s District %d" % ("Senate" if cat == "State Senator" else "House", int(re.search(r"District 0*(\d+)", text).group(1)))
            elif cat in ("Secretary Of State", "State Comptroller (Auditor Of State)", "Treasurer Of State"):
                contest = text
            else:
                continue
            side = r["PoliticalParty"].strip()
            who = re.sub(r"\s+", " ", r["NameonBallot"].replace("(W/I)", "")).strip()
            who = re.sub(r"\.([a-z])\.", lambda m: "." + m.group(1).upper() + ".", who)   # "(A.j.)" as the file prints it
            if "(W/I)" in r["NameonBallot"] and side in ("Independent", "Other", "Non Partisan", "(  )", ""):
                who, side = "Write-in", ""
            votes[(contest, r["ReportingCountyName"].strip(), r["DataEntryJurisdictionName"].strip() if level == "precinct" else "", who)] += num(r["TotalVotes"])
            party.setdefault((contest, who), side)
    for (contest, county, pct, who), v in votes.items():
        fips = county_fips(state, county)
        if not fips:
            unmatched.add(county)
        if level == "precinct":
            row = _row(state, contest, "precinct", f"{fips}:{pct}", pct, who, party[(contest, who)], v, fips)
        else:
            row = _row(state, contest, "county", fips, county, who, party[(contest, who)], v, fips)
        if row:
            out.append(row)
    return out, unmatched


OK_PARTY = {"REP": "Republican", "DEM": "Democratic", "IND": "Independent", "LIB": "Libertarian"}


def ok_seb(state="OK", level="county"):
    """Oklahoma State Election Board, the results site's exports for the 3 November 2026 general election
    (results.okelections.us, Export; downloaded by hand 2026-12-27): raw/direct/OK/StateResults.csv (one line
    per race and candidate: the state rows), CountyResults.csv (the same by county) and, for `level="precinct"`,
    the precinct export the precinct layer already reads (data-entry/precincts/raw/official/ok/). Titles read
    "FOR GOVERNOR", "FOR STATE SENATOR DISTRICT 17 (UNEXPIRED TERM)"; a candidate with no opponent is on no
    ballot and in no file. Only the "FEDERAL, STATE AND COUNTY" entity is read (county offices are not ours)."""
    out, unmatched = [], set()

    def lines(path):
        with open(path, newline="", encoding="utf-8-sig") as f:
            for r in csv.DictReader(f):
                if r["entity_description"].strip() == "FEDERAL, STATE AND COUNTY" or "county" in r or "precinct" in r:
                    title = re.sub(r"\s+", " ", r["race_description"]).strip()
                    if not title.startswith("FOR "):
                        continue   # judicial retention and state questions
                    yield r, title[4:].title().replace("United States", "U.S."), tidy_name(r["cand_name"]), OK_PARTY.get(r["cand_party"].strip(), r["cand_party"].strip())

    if level == "precinct":
        path = RAW.parents[1] / "precincts" / "raw" / "official" / "ok" / "20261103_PrecinctResults.csv"
        for r, contest, who, side in lines(path):
            pct = r["precinct"].strip().zfill(6)
            fips = f"40{2 * int(pct[:2]) - 1:03d}"   # the first two digits are the county in alphabetical order
            row = _row(state, contest, "precinct", f"{fips}:{pct}", pct, who, side, num(r["cand_tot_votes"]), fips)
            if row:
                out.append(row)
        return out, unmatched
    for r, contest, who, side in lines(RAW / "direct" / state / "StateResults.csv"):
        row = _row(state, contest, "state", "", state, who, side, num(r["cand_tot_votes"]), "")
        if row:
            out.append(row)
    for r, contest, who, side in lines(RAW / "direct" / state / "CountyResults.csv"):
        county = r["county"].strip().title()
        fips = county_fips(state, county)
        if not fips:
            unmatched.add(county)
        row = _row(state, contest, "county", fips, county, who, side, num(r["cand_tot_votes"]), fips)
        if row:
            out.append(row)
    return out, unmatched


FL_PARTY = {"REP": "Republican", "DEM": "Democratic", "LPF": "Libertarian", "NPA": "Independent"}


def fl_dos(state="FL"):
    """Florida Division of Elections, the results site's "Download Results" file for the 3 November 2026
    general election (raw/direct/FL.txt, tab separated, downloaded by hand 2026-12-27): one line per race,
    county and candidate. There are no state lines: a total is the sum of its counties. The U.S. Senate
    contest is the special election for the term ending in 2029 (the title does not say so). A governor line
    names the ticket by two surnames, the running mate's then the candidate's ("Avila / Donalds"): it is kept
    as printed and joined to the person in data/edits/candidate_names.csv. Qualified write-in candidates carry
    no party and are one write-in line. A candidate with no opponent is on no ballot and not in the file."""
    out, unmatched = [], set()
    votes, party = defaultdict(int), {}
    with open(RAW / "direct" / f"{state}.txt", newline="", encoding="utf-8-sig") as f:
        for r in csv.DictReader(f, delimiter="\t"):
            code, title = r["RaceCode"].strip(), re.sub(r"\s+", " ", r["RaceName"]).strip()
            if code not in ("USS", "USR", "GOV", "ATG", "CFO", "AGR", "STS", "STR"):
                continue
            contest = "United States Senator (special election)" if code == "USS" else title
            if r["PartyCode"].strip() == "WRI":
                who, side = "Write-in", ""
            elif code == "GOV":
                who, side = f"{r['CanNameLast'].strip()} / {r['CanNameFirst'].strip()}", r["PartyCode"].strip()
            else:
                who = re.sub(r"\s+", " ", " ".join(r[k].strip() for k in ("CanNameFirst", "CanNameMiddle", "CanNameLast"))).strip()
                side = r["PartyCode"].strip()
            side = FL_PARTY.get(side, r["PartyName"].strip() if side else "")
            votes[(contest, r["CountyName"].strip(), who)] += num(r["CanVotes"])
            party.setdefault((contest, who), side)
    for (contest, county, who), v in votes.items():
        fips = county_fips(state, county)
        if not fips:
            unmatched.add(county)
        row = _row(state, contest, "county", fips, county, who, party[(contest, who)], v, fips)
        if row:
            out.append(row)
    return out, unmatched


NV_PARTY = {"REP": "Republican", "DEM": "Democratic", "NPP": "No Political Party", "IAP": "Independent American",
            "LPN": "Libertarian"}


def nv_sos(state="NV"):
    """Nevada Secretary of State, results page of the 2026 General Election ("Results are official"; page
    last updated 17 Dec 2026): each contest's "Results by county" table. The page offers no file, so the user
    took screenshots of all 63 contests on 2026-12-26 and the tables were read from them into
    data-entry/results-2026/transcribed/NV.csv (kept in git: contest, county, candidate, party, votes; a line
    with no county is the page's "Received votes" line). Every candidate's counties add up to that line.
    "None of These Candidates" is a ballot line in Nevada's statewide contests and stays a line. These are
    the state and county level; precincts are read for Clark and Washoe from the counties' own files."""
    out, unmatched = [], set()
    with open(RAW.parent / "transcribed" / f"{state}.csv", newline="", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            t = r["contest"]
            m = re.search(r"District (\d+)$", t)
            contest = (f"U.S. House District {m.group(1)}" if t.startswith("Representative In Congress") else
                       f"State Senate District {m.group(1)}" if t.startswith("State Senate") else
                       f"State House District {m.group(1)}" if t.startswith("State Assembly") else t)
            parts = [x.strip() for x in r["candidate"].split(",")]
            who = " ".join(parts[-1:] + parts[:1] + parts[1:-1]) if len(parts) > 1 else parts[0]
            party = NV_PARTY.get(r["party"], r["party"])
            if r["county"]:
                fips = county_fips(state, r["county"])
                if not fips:
                    unmatched.add(r["county"])
                row = _row(state, contest, "county", fips, r["county"], who, party, num(r["votes"]), fips)
            else:
                row = _row(state, contest, "state", "", "", who, party, num(r["votes"]), "")
            if row:   # the five statewide offices are read by scripts/statewide/extract_2026_county.py
                out.append(row)
    # Precincts of Clark and Washoe (nv_precincts.py). The counties print "Lombardo, Joseph" where the state prints
    # "Lombardo, Joe": a line is the contest's certified candidate of that surname, and of that first initial where
    # two share one (governor: Aaron Ford and Danielle Ford).
    import nv_precincts
    certified = defaultdict(list)
    for r in out:
        if (r.candidate, r.party) not in certified[r.contest]:
            certified[r.contest].append((r.candidate, r.party))
    for county, pct, title, printed, code, v in nv_precincts.precincts(RAW.parent):
        t = re.sub(r"\s+", " ", title).strip().title().replace(" Of ", " of ")
        m = re.search(r"District (\d+)$", t)
        contest = (f"U.S. House District {m.group(1)}" if t.startswith("Representative In Congress") else
                   f"State Senate District {m.group(1)}" if t.startswith("State Senate") else
                   f"State House District {m.group(1)}" if t.startswith("State Assembly") else t)
        last, _, first = printed.partition(",")
        same = [c for c in certified.get(contest, []) if name_key(c[0]) == name_key(last) or c[0].lower() == printed.lower()]
        if len(same) > 1:
            same = [c for c in same if c[0][:1].lower() == first.strip()[:1].lower()]
        who = same[0] if len(same) == 1 else (" ".join(x for x in (first.strip(), last.strip()) if x), NV_PARTY.get(code, code))
        if contest in certified and len(same) != 1:
            raise RuntimeError(f"NV {county} {contest}: {printed!r} is not one certified candidate")
        fips = county_fips(state, county)
        row = _row(state, contest, "precinct", f"{fips}:{pct}", pct, who[0], who[1], v, fips)
        if row:
            out.append(row)
    return out, unmatched


def mi_sos(state="MI"):
    """Michigan Department of State, official results of the 2026 General Election by county (raw/direct/MI.txt =
    "2026STATE_GENERAL_MI_CENR_BY_COUNTY.txt", downloaded by hand from the state's election results site; its
    last line reads "RESULTS: OFFICIAL"): a tab-separated file, one line per office, county and candidate, with
    the office as a code (3 governor, 5 secretary of state, 6 attorney general, 7 U.S. Senate, 8 U.S. House,
    9 State Senate, 10 State House) and the district as a number. A write-in candidate is marked "Y": one with
    a party keeps a line of their own, the others are one write-in line. Boards, courts and proposals are not
    ours. County level only: this file has no precincts."""
    out, unmatched = [], set()
    votes, party = defaultdict(int), {}
    with open(RAW / "direct" / f"{state}.txt", newline="", encoding="utf-8-sig", errors="replace") as f:
        for r in csv.reader(f, delimiter="\t"):
            if len(r) < 16 or r[1].strip() not in MI_OFFICES or r[0].strip() == "ElectionDate":
                continue
            contest = MI_OFFICES[r[1].strip()].format(int(r[2])) if "{}" in MI_OFFICES[r[1].strip()] else MI_OFFICES[r[1].strip()]
            who = tidy_name(f"{r[11].strip()} {r[10].strip()}".upper())
            side = r[8].strip().title().replace("U.S.", "U.S.").replace("No Party Affiliation", "")
            if r[15].strip() == "Y" and not side:
                who = "Write-in"
            county = r[5].strip().title()
            votes[(contest, county, who)] += num(r[14])
            party.setdefault((contest, who), side)
    for (contest, county, who), v in votes.items():
        fips = county_fips(state, county)
        if not fips:
            unmatched.add(county)
        row = _row(state, contest, "county", fips, county, who, party[(contest, who)], v, fips)
        if row:
            out.append(row)
    import os
    from pathlib import Path
    import mi_precincts

    def contest_of(title):   # "Governor and Lieutenant Governor", "Representative in Congress 5th District", "State Senator#th District", "State Representative District 46"
        t = re.sub(r"\s+", " ", title.upper().replace(".", " ")).strip()
        if re.match(r"GOVERNOR\b", t):
            return "Governor"
        if re.match(r"(UNITED STATES?|U ?S) SENAT", t):   # Benzie: "United State Senator"
            return "United States Senator"
        m = re.match(r"(REP(?:RESENTATIVE)? IN CONGRESS|U ?S CONGRESS|U ?S REPRESENTATIVE|STATE SENAT(?:OR|E)|REP(?:RESENTATIVE)? IN STATE LEG(?:ISLATURE)?|STATE REP(?:RESENTATIVE)?)\D*(\d+)", t)
        if not m:
            return None
        office = "U.S. House District" if "CONGRESS" in m[1] or m[1].startswith("U") else "State Senate District" if "SENAT" in m[1] else "State House District"
        return f"{office} {int(m[2])}"
    root = Path(os.environ.get("MI_PRECINCT_ROOT") or RAW / "direct" / state / "precincts")   # the variable is for trying a download before it is filed
    lines = {(r.county_fips, r.contest) for r in out if r.level == "county" and r.votes}
    # a city in two counties (Clare): the clerk lists its few votes for the other county's district, which the state counts there
    out += [r for r in _local_precincts(state, out, mi_precincts.precincts(root), contest_of) if (r.county_fips, r.contest) in lines]
    return out, unmatched


NH_COUNTIES = ("belknap", "carroll", "cheshire", "coos", "grafton", "hillsborough", "merrimack", "rockingham", "strafford", "sullivan")
NH_PARTY = {"d": "Democratic", "r": "Republican", "l": "Libertarian", "i": "Independent", "c": "Constitution", "u": "Undeclared"}


def nh_sos(state="NH"):
    """New Hampshire Secretary of State, 2026 General Election results workbooks (raw/direct/NH/, downloaded by
    hand from sos.nh.gov, whose pages refuse scripts): governor and U.S. Senate, one file per county;
    "congressional-district-n"; "state-senate-n" (one district or several, one under the other); "house-{county}",
    every State Representative district of the county one under the other. Each block is a header line of
    candidates ("Kelly Ayotte, r"; of a party pair such as "u&d" the Democratic or Republican one is taken) and one line per town or city
    ward, the finest unit New Hampshire counts. A district with more candidates than the sheet is wide goes on
    under a second header line with the towns repeated. A recount is printed three ways, and the recount (or,
    where one follows it, the Ballot Law Commission's decision) is the figure taken: as columns beside the
    candidate ("RECOUNT", "BLC Decision"); as the district printed a second time under "RECOUNT name" labels,
    town by town, which replaces the first printing; or as a line of "RECOUNT name" labels over one line of
    figures for the whole district, which is taken only where the district is one town (else the block is
    reported as unmatched). A write-in candidate printed by name with no party is added to the write-in line. House districts are numbered within a county: the seat key is the county and number folded
    ("belknapdistrict1"), floterial districts ("F") included. A town's county, which the Senate and
    congressional files do not print, is read from the governor's files. "Totals" lines are left out."""
    import openpyxl
    folder = RAW / "direct" / state
    out, unmatched = [], set()
    fold = lambda x: re.sub(r"[^a-z0-9]", "", x.lower())
    val = lambda c: num(re.match(r"\s*[\d,]*", str(c if c is not None else "")).group(0) or 0)
    blank = lambda c: c is None or not str(c).strip()

    def is_figures(r):
        cells = [c for c in r[1:] if not blank(c)]
        return bool(cells) and all(re.match(r"\s*[\d,]+", str(c)) for c in cells)

    def who(label):
        """("Kelly Ayotte", "Republican") from "Kelly Ayotte, r"; ("Write-in", "") for the write-in column."""
        t = re.sub(r"\s+", " ", str(label)).strip()
        if re.search(r"write-?ins?$", t, re.I):          # the write-in column, and a write-in candidate printed by name with no party
            return "Write-in", ""
        m = re.match(r"(.*?),\s*([a-z]{1,3}(?:\s*[&/]\s*[a-z]{1,3})*)$", t)
        if not m:
            return tidy_name(t), ""
        codes = re.findall(r"[a-z]+", m.group(2))
        code = next((x for x in codes if x in ("d", "r")), codes[0])
        return tidy_name(m.group(1).rstrip(",")), NH_PARTY.get(code, code.upper())

    def blocks(grid):
        """Each run of one header line and its lines of figures: (district label or "", [(column, candidate,
        party)], [[place, {column: votes}]]), with recounts already put in."""
        found, cur, district, pending = [], None, "", None
        for r in grid:
            first = "" if blank(r[0]) else re.sub(r"\s+", " ", str(r[0])).strip()
            if not any(not blank(c) for c in r):
                continue
            if is_figures(r):
                if cur is None or first.lower().startswith("total"):
                    continue
                if pending is not None or not first:      # the one line of figures under a line of RECOUNT labels
                    if len(cur[2]) == 1:
                        for j, _c, _p in cur[1]:
                            if not blank(r[j]):
                                cur[2][0][1][j] = val(r[j])
                    else:
                        unmatched.add(f"recount of {district or 'a block'} covers {len(cur[2])} places")
                    pending = None
                    continue
                row = {}
                for j, _c, _p, alts in cur[3]:
                    use = next((a for a in reversed(alts) if a < len(r) and not blank(r[a])), j)
                    row[j] = val(r[use]) if use < len(r) else 0
                cur[2].append([first, row])
                continue
            labels = [(j, re.sub(r"\s+", " ", str(c)).strip()) for j, c in enumerate(r) if j and not blank(c)]
            if not labels or not re.search(r", ?[a-z](&[a-z])?$|write-?ins?$|^RECOUNT|^BLC", " ".join(l for _, l in labels), re.I | re.M) and not any(re.search(r",\s*[a-z]$|Write-Ins", l) for _, l in labels):
                if re.match(r"(State Senate|Congressional) District \d+", first):
                    district = first
                continue
            if all(l.upper().startswith("RECOUNT") for _, l in labels):
                if not re.match(r"District No\.", first):
                    pending = True
                    continue
                labels = [(j, re.sub(r"^RECOUNT\s*", "", l)) for j, l in labels]      # the district printed again, town by town
                names = [who(l)[0] for _, l in labels]
                found[:] = [b for b in found if not (b[0] == first and [c for _, c, _ in b[1]] == names)]
            if re.match(r"District No\.", first):
                district = first
            cols = []                                       # (column, candidate, party, columns that replace it)
            for j, l in labels:
                if re.match(r"(RECOUNT|BLC Decision)$", l, re.I) and cols:
                    cols[-1][3].append(j)
                else:
                    cols.append((j, *who(l), []))
            cur = (district, [(j, c, p) for j, c, p, _ in cols], [], cols)
            found.append(cur)
            pending = None
        return [(d, c, rows) for d, c, rows, _ in found]

    def load(name):
        wb = openpyxl.load_workbook(folder / name, read_only=True, data_only=True)
        return [list(r) for ws in wb.worksheets for r in ws.iter_rows(values_only=True)]

    county_of = {}     # town or ward → county FIPS
    jobs = []          # (contest, vote_for, county FIPS or None, columns, lines)
    for county in NH_COUNTIES:
        fips = county_fips(state, county.title())
        if not fips:
            unmatched.add(county)
        for stem, contest in (("governor", "Governor"), ("us-senator", "United States Senator")):
            for _d, cols, rows in blocks(load(f"2026-ge-{stem}-{county}.xlsx")):
                for place, _v in rows:
                    county_of[fold(place)] = fips
                jobs.append((contest, 1, fips, cols, rows))
        for d, cols, rows in blocks(load(f"2026-ge-house-{county}.xlsx")):
            m = re.match(r"District No\. (\d+) \((\d+)\)", d)
            if not m:
                unmatched.add(f"house-{county}: {d!r}")
                continue
            jobs.append((f"State Representative {county.title()} District {int(m.group(1))}", int(m.group(2)), fips, cols, rows))
    for f in sorted(folder.glob("2026-ge-congressional-district-*.xlsx")) + sorted(folder.glob("2026-ge-state-senate-*.xlsx")):
        for d, cols, rows in blocks(load(f.name)):
            m = re.match(r"(State Senate|Congressional) District (\d+)", d)
            if not m:
                unmatched.add(f"{f.name}: {d!r}")
                continue
            jobs.append((("State Senate District " if m.group(1) == "State Senate" else "U.S. House District ") + str(int(m.group(2))), 1, None, cols, rows))
    agg, meta = defaultdict(int), {}
    for contest, vote_for, fips, cols, rows in jobs:
        for place, v in rows:
            f = fips or county_of.get(fold(place), "")
            if not f:
                unmatched.add(place)
            for j, cand, party in cols:
                agg[(contest, f, place, cand)] += v.get(j, 0)
                meta[(contest, cand)] = (party, vote_for)
    for (contest, f, place, cand), votes in agg.items():
        party, vote_for = meta[(contest, cand)]
        m = re.match(r"State Representative (\w+) District (\d+)", contest)
        if m:
            row = Row(office="state_house", state=state, seat=fold(f"{m.group(1)} District {m.group(2)}"), special=0, level="precinct", unit=f"{f}:{place}",
                      unit_name=place, candidate=cand, party=party, votes=votes, county_fips=f, vote_for=vote_for, contest=contest)
        else:
            row = _row(state, contest, "precinct", f"{f}:{place}", place, cand, party, votes, f)
        if row:
            out.append(row)
    return out, unmatched


TX_PARTY = {"R": "Republican", "D": "Democratic", "L": "Libertarian", "G": "Green", "I": "Independent"}


def tx_sos(state="TX"):
    """Texas Secretary of State, "County by County Canvass Report" of the 2026 General Election
    (raw/direct/TX.xlsx, downloaded by hand from the state's election results site): one sheet, one line per
    office, candidate and county (OFFICE NAME, CANDIDATE NAME, COUNTY NAME, TOTAL VOTES PER OFFICE PER
    COUNTY). The candidate is printed with the party in brackets and "(I)" for an incumbent
    ("GREG  ABBOTT  [R] (I)"). "[W]" is a declared write-in candidate: they are one write-in line. Courts,
    district attorneys and the board of education are not ours. County level only: the canvass has no
    precincts."""
    import openpyxl
    ws = openpyxl.load_workbook(RAW / "direct" / f"{state}.xlsx", read_only=True, data_only=True).worksheets[0]
    rows = ws.iter_rows(values_only=True)
    next(rows)
    votes, meta, unmatched = defaultdict(int), {}, set()
    for r in rows:
        if not r or not r[1] or not r[3]:
            continue
        office = re.sub(r"\s+", " ", str(r[1])).strip().replace("U. S.", "U.S.")
        printed = re.sub(r"\s+", " ", str(r[2])).strip()
        try:  # the workbook holds accented letters as two wrong ones ("PEÃ‘A" for PEÑA)
            printed = printed.encode("cp1252").decode("utf-8")
        except (UnicodeEncodeError, UnicodeDecodeError):
            pass
        m = re.match(r"(.*?)\s*\[(\w+)\]\s*(\(I\))?\s*$", printed)
        if not m:
            unmatched.add(str(r[2]))
            continue
        cand, party = ("Write-in", "") if m.group(2) == "W" else (tidy_name(m.group(1)), TX_PARTY.get(m.group(2), m.group(2)))
        county = str(r[3]).strip().title()
        votes[(office, county, cand)] += num(r[4])
        meta[(office, cand)] = (party, "1" if m.group(3) else "")
    out = []
    for (office, county, cand), v in votes.items():
        fips = county_fips(state, county)
        if not fips:
            unmatched.add(county)
        party, inc = meta[(office, cand)]
        row = _row(state, office, "county", fips, county, cand, party, v, fips)
        if row:
            row.incumbent = inc if cand != "Write-in" else ""
            out.append(row)
    import tx_precincts

    def contest_of(title):
        if re.search(r"unexpired", title, re.I):   # Senate 22 and House 93 were also on the ballot as specials for the unexpired term
            return None
        m = re.match(r"(United States Senator|U\.? ?S\.? Senator)|(Governor)$|(United States Representative|U\.? ?S\.? Representative|State Senator|State Representative),? District (\d+)", title, re.I)
        return None if not m else "U.S. SENATOR" if m[1] else "GOVERNOR" if m[2] else {"united": "U.S. REPRESENTATIVE DISTRICT", "u": "U.S. REPRESENTATIVE DISTRICT"}.get(m[3].lower().split()[0].rstrip("."), "STATE SENATOR, DISTRICT" if "senator" in m[3].lower() else "STATE REPRESENTATIVE DISTRICT") + f" {int(m[4])}"

    def named(items):   # the Legislative Council's 2026 precinct shapes name a precinct by county and a four-place code: "085-0001", "397-001A"
        for county, pct, title, printed, v in items:
            m = re.match(r"\s*(\d+[A-Za-z]?)\b", pct)
            yield county, (f"{county_fips(state, county)[2:]}-{m[1].upper().zfill(4)}" if m and not re.match(r"LB", pct) else pct), title, printed, v
    out += _local_precincts(state, out, named(tx_precincts.precincts(RAW / "direct" / state / "precincts")), contest_of)
    return out, unmatched


AK_PARTY = {"REP": "Republican", "DEM": "Democratic", "LIB": "Libertarian", "NON": "Nonpartisan", "UND": "Undeclared"}
AK_CONTESTS = {"U.S. Senator": "United States Senator", "U.S. Representative": "U.S. House District 1", "Governor / Lieutenant Governor": "Governor"}
_AK_WORD = re.compile(r'<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">(.*?)</word>')


def _ak_statement(pdf):
    """Lines of one Statement of Votes Cast: (contest, place, candidate as printed, votes). The candidate
    names are printed turned on their side above the columns, so the page is read by position
    (pdftotext -bbox): a name is the words sharing a column's left edge, read upwards, with the party under
    it; a line of figures is the words on one height, votes and percentages alternating. A contest that runs
    over the page goes on with no heading; a long precinct name goes on under its first line."""
    import html, subprocess
    text = subprocess.run(["pdftotext", "-bbox", str(pdf), "/dev/stdout"], capture_output=True, text=True, check=True).stdout
    out, problems, title, cands, fig = [], [], "", [], 341.0
    for page in text.split("<page ")[1:]:
        words = [(float(a), float(b), float(c), float(d), html.unescape(t)) for a, b, c, d, t in _AK_WORD.findall(page)]
        if not words:
            continue
        tall = 1.25 * sorted(w[3] - w[1] for w in words if w[2] - w[0] > w[3] - w[1])[len([w for w in words if w[2] - w[0] > w[3] - w[1]]) // 2]
        here = " ".join(w[4] for w in sorted((w for w in words if 40 < w[1] < 66 and w[3] - w[1] > tall), key=lambda w: w[0]))
        top = 137
        heads = sorted(w[0] for w in words if w[4] == "Precinct" and w[1] < 138)
        if "GENERAL" in here or any(w[4] == "Turnout" for w in words if w[1] < 170):
            title = ""                                        # the turnout table that opens the file
        elif heads:
            # A heading: the contest's name (not printed where its columns go on from the page before) and the
            # candidates, right of the precinct's name where it is printed a second time.
            title = here or title
            col, fig = (heads[-1] + 80, heads[-1] + 100) if len(heads) > 1 else (150, 150)
            subs = defaultdict(list)
            for w in words:
                if w[3] <= 138 and w[1] > 66 and w[0] > col and w[4] not in ("Registered", "Voters", "Times", "Cast"):
                    subs[round(w[0])].append(w)
            clusters = []
            for x in sorted(subs):
                if clusters and x - clusters[-1][-1] < 30:
                    clusters[-1].append(x)
                else:
                    clusters.append([x])
            cands = [" ".join(" ".join(w[4] for w in sorted(subs[x], key=lambda w: -w[3])) for x in c) for c in clusters]
        else:
            top = 32                                          # lines going on from the page before
        if not title:
            continue
        lines = defaultdict(list)
        for w in words:
            if w[1] > top:
                lines[round(w[1])].append(w)
        for y in sorted(lines):
            ws = sorted(lines[y], key=lambda w: w[0])
            label = " ".join(w[4] for w in ws if w[2] < 160 and not (w[0] > 120 and re.fullmatch(r"[\d,]+", w[4])))
            if not label or label in ("State", "State of Alaska"):
                continue
            figs = [w for w in ws if w[0] > fig and re.fullmatch(r"[\d,]+", w[4])]
            if not figs:
                if out and out[-1][0] == title and not re.match(r"\d\d-\d\d\d |District \d+ - |State", label):
                    out[-len(cands):] = [(t, l + " " + label, n, v) for t, l, n, v in out[-len(cands):]]
                continue
            if len(figs) != len(cands):
                problems.append(f"{pdf.name}: {title}, {label}: {len(figs)} figures for {len(cands)} columns")
                continue
            out += [(title, label, name, num(f[4])) for name, f in zip(cands, figs)]
    return out, problems


def _ak_name(printed):
    """("Charles M. "Chuck" Kopp", "Republican") from 'Kopp, Charles M. "Chuck" (REP)'; a governor's ticket
    ("Kreiss- Tomkins/Johnson (DEM/NON)") keeps the governor's surname, which is all the statement prints."""
    t = re.sub(r"\s+", " ", printed).strip()
    m = re.match(r"(.*?)\s*\(([A-Z/]+)\)$", t)
    name, code = (m.group(1), m.group(2).split("/")[0]) if m else (t, "")
    name = name.replace("- ", "-").split("/")[0]
    if "," in name:
        last, rest = [x.strip() for x in name.split(",", 1)]
        sfx = re.search(r"\s+(Jr\.?|Sr\.?|II|III|IV)$", rest)
        rest = rest[:sfx.start()] if sfx else rest
        name = f"{rest} {last}" + (f" {sfx.group(1)}" if sfx else "")
    return name, AK_PARTY.get(code, code)


def _ak_rcv(pdf):
    """The last round of an "RCV Detailed Report": [(candidate as printed, votes)]."""
    import subprocess
    t = subprocess.run(["pdftotext", "-layout", str(pdf), "-"], capture_output=True, text=True, check=True).stdout
    title = re.search(r"November 03, 2026\s*\n\s*(.+)\n", t).group(1).strip()
    rounds = []
    for m in re.finditer(r"Round (\d+)\nCandidate\s+Votes\s+Percentage\n(.*?)Continuing Ballots Total\s+([\d,]+)", t, re.S):
        c = [(a.strip(), num(b)) for a, b in re.findall(r"^(.+?)\s{2,}([\d,]+)\s+[\d.]+%", m.group(2), re.M)]
        if sum(v for _, v in c) != num(m.group(3)):
            raise ValueError(f"{pdf.name}: round {m.group(1)} does not add up")
        rounds.append(c)
    return title, rounds


def ak_doe(state="AK"):
    """Alaska Division of Elections, official results of the 2026 General Election (raw/direct/AK/, downloaded by
    hand from elections.alaska.gov): the Statement of Votes Cast of each House district ("HD1.pdf" to "HD40.pdf",
    and "HD99.pdf", the federal overseas ballots), one line per precinct and one per district for absentee,
    early and questioned ballots, for every contest on the district's ballot; the recount statements of House
    districts 6, 29 and 30, which replace those districts' own contest; and the ranked-choice reports
    ("RCV-*.pdf", with the recount's report where there was one) of the contests no first count decided.
    The precinct lines are first choices. A contest with a ranked-choice report takes its total from the
    report's last round, as state lines, with the candidates the tabulation eliminated at no votes; every other
    contest is the sum of its precincts. Alaska counts by House district, not by borough: the lines carry
    no county. Judges and ballot measures are not ours."""
    folder = RAW / "direct" / state
    out, unmatched = [], set()
    by_contest = defaultdict(list)
    recount = {}
    for f in sorted(folder.glob("*Recount*.pdf")):
        m = re.search(r"HD(\d+)", f.name)
        if f.name.startswith("RCV") or not m:
            continue
        rows, problems = _ak_statement(f)
        if rows:                                              # a recount statement, not the recount's ranked-choice report
            unmatched.update(problems)
            recount[f"House District {int(m.group(1))}"] = [r for r in rows if r[0] == f"House District {int(m.group(1))}"]
    for f in sorted(folder.glob("HD*.pdf")):
        if not re.fullmatch(r"HD\d+\.pdf", f.name):
            continue
        rows, problems = _ak_statement(f)
        unmatched.update(problems)
        for title, place, cand, votes in rows:
            if title not in recount:
                by_contest[title].append((place, cand, votes))
    for title, rows in recount.items():
        by_contest[title] = [(place, cand, votes) for _t, place, cand, votes in rows]
    finals = {}
    for f in sorted(folder.glob("*.pdf")):
        if not (f.name.startswith("RCV") or re.fullmatch(r"HD\d+ Recount\.pdf", f.name)):
            continue
        try:
            title, rounds = _ak_rcv(f)
        except (AttributeError, ValueError):
            continue
        if rounds and (title not in finals or "Recount" in f.name):
            finals[title] = rounds
    finals = {{"U.S. Representative": "U.S. Representative"}.get(t, t): r for t, r in finals.items()}

    def make(title, level, unit, unit_name, cand, votes, winner=""):
        name, party = ("Write-in", "") if cand == "Write-in" else _ak_name(cand)
        m = re.match(r"(House|Senate) District (\w+)$", title)
        if m:
            row = Row(office="state_house" if m.group(1) == "House" else "state_senate", state=state, seat=m.group(2) if m.group(1) == "House" else "district" + m.group(2).lower(), special=0, level=level,
                      unit=unit, unit_name=unit_name, candidate=name, party=party, votes=votes, county_fips="", contest=title)
        else:
            row = _row(state, AK_CONTESTS[title], level, unit, unit_name, name, party, votes, "")
        if row and winner:
            row.winner = winner
        return row

    for title, rows in by_contest.items():
        if title not in AK_CONTESTS and not re.match(r"(House|Senate) District \w+$", title):
            continue
        printed = {}
        for place, cand, votes in rows:
            if cand == "Total Votes" or place.endswith("- Total"):
                continue
            code = re.match(r"(\d\d-\d\d\d) ", place)
            pid = code.group(1) if code else re.sub(r"\s+", " ", place)
            out.append(make(title, "precinct", ":" + pid, place, cand, votes))
            printed[_ak_name(cand)[0] if cand != "Write-in" else cand] = cand
        if title in finals:
            last = dict(finals[title][-1])
            first = {c for c, _ in finals[title][0]}
            flat = {re.sub(r"\s*\([A-Z/]+\)$", "", c): c for c in printed.values()}
            if not first <= set(flat):
                unmatched.add(f"{title}: the ranked-choice report names {sorted(first - set(flat))}")
                continue
            top = max(last.values())
            for short in first:
                out.append(make(title, "state", "", "", flat[short], last.get(short, 0), "1" if last.get(short, 0) == top else "0"))
    return [r for r in out if r], unmatched


def va_elect(state="VA"):
    """Virginia Department of Elections, "Election Results" report of the results site (raw/direct/VA.csv; the
    blob is named in the election's publicReportCategories, see fetch_va): one line per candidate, locality and
    precinct for every contest, the site marked official on 7 Dec 2026. Absentee, early and provisional votes
    are under the voter's precinct. A U.S. House contest prints as "Member, House of Representatives (5th
    District)" with DistrictType "congressional"; "WRITE IN VOTES" is the write-in line."""
    out, unmatched = [], set()
    with open(RAW / "direct" / f"{state}.csv", newline="", encoding="utf-8-sig", errors="replace") as f:
        for r in csv.DictReader(f):
            kind, title = r["DistrictType"], r["OfficeTitle"]
            if kind == "congressional":
                m = re.search(r"\((\d+)", title)
                contest = f"U.S. House District {m.group(1)}" if m else ""
            elif "United States Senate" in title:
                contest = "United States Senate"
            elif kind in ("state-house", "state-senate"):
                m = re.search(r"\((\d+)", title)
                contest = ("House of Delegates" if kind == "state-house" else "State Senate") + f" District {m.group(1) if m else ''} Special"   # the General Assembly is elected in odd years: a seat on this ballot is a special
            else:
                continue
            loc = r["LocalityName"]
            fips = county_fips(state, loc)
            if not fips and loc.upper().endswith(" CITY"):   # "SALEM CITY": the template says "Salem"; an independent city's code is 510 or above
                hits = [h for h in common._COUNTIES.get((state, common._norm_county(loc[:-5])), []) if int(h[2:]) >= 500]
                fips = hits[0] if len(hits) == 1 else ""
            if not fips:
                unmatched.add(loc)
            wi = r["CandidateName"].upper().startswith("WRITE IN")   # the write-in line carries its votes in WriteInVote
            row = _row(state, contest, "precinct", f"{fips}:{r['PrecinctName']}", r["PrecinctName"], "Write-in" if wi else tidy_name(r["CandidateName"]),
                       "" if wi else r["Party"], num(r["TOTAL_VOTES"]) or (num(r["WriteInVote"]) if wi else 0), fips, vote_for=num(r["NumberOfSeats"]) or 1)
            if row:
                out.append(row)
    return out, unmatched


def tn_sos(state="TN"):
    """Tennessee Secretary of State, results by precinct (raw/direct/TN.xlsx = 20261103ResultsbyPrecinct.xlsx,
    posted 1 Dec 2026): one line per county, precinct and contest, with up to ten candidates across
    (RNAMEn, PARTYn, PVTALLYn). Early and absentee votes are under the voter's precinct. The governor is not
    in the file: the General Assembly certifies that race in January 2027."""
    import openpyxl
    ws = openpyxl.load_workbook(RAW / "direct" / f"{state}.xlsx", read_only=True, data_only=True).worksheets[0]
    rows = ws.iter_rows(values_only=True)
    head = [str(c or "").strip() for c in next(rows)]
    ix = {k: i for i, k in enumerate(head)}
    out, unmatched = [], set()
    for r in rows:
        title = str(r[ix["OFFICENAME"]] or "").strip()
        contest = re.sub(r"^Tennessee House of Representatives", "State House", re.sub(r"^Tennessee Senate", "State Senate", title))
        if not classify(contest):
            continue
        county, pct = str(r[ix["COUNTY"]] or "").strip(), str(r[ix["PRECINCT"]] or "").strip()
        fips = county_fips(state, county)
        if not fips:
            unmatched.add(county)
        for k in range(1, 11):
            if f"RNAME{k}" not in ix:
                break
            name = str(r[ix[f"RNAME{k}"]] or "").strip()
            if not name:
                continue
            wi = "write" in name.lower()
            row = _row(state, contest, "precinct", f"{fips}:{pct}", pct, "Write-in" if wi else tidy_name(name), "" if wi else str(r[ix[f"PARTY{k}"]] or "").strip(), num(r[ix[f"PVTALLY{k}"]]), fips)
            if row:
                out.append(row)
    return out, unmatched


TOTALRESULTS_TYPES = {"AR": ("Federal", "Statewide", "State Senate", "State Representative"), "ND": ("SW", "LEG")}


def totalresults(state):
    """The "totalresults" results service that Arkansas and North Dakota's Secretaries of State publish through
    (raw/direct/{ST}/info.json, list.json and results_{type}.json, see fetch_totalresults; both marked isOfficial).
    list.json names each contest and its choices; a results file gives every contest of one type with its
    choices' votes statewide and by county (location = county FIPS in Arkansas, the county's three digits in
    North Dakota). Arkansas prints a candidate as "REP Tom Cotton". County level here; precincts sit one call
    deeper and are not read yet."""
    base = RAW / "direct" / state
    info = read_json(base / "info.json")["response"]
    parties = {k: v["partyName"] for k, v in info["parties"].items()}
    names = read_json(base / "list.json")["response"]["contests"]
    out, unmatched = [], set()
    for kind in TOTALRESULTS_TYPES[state]:
        for cid, c in read_json(base / f"results_{kind.replace(' ', '_')}.json")["response"]["contests"].items():
            meta = names.get(cid)
            if not meta or not classify(meta["contestName"]):
                continue
            contest, vf = re.sub(r"\s+", " ", meta["contestName"]).strip(), meta.get("voteFor") or 1
            who = {}
            for ch in meta["choices"].values():
                party = parties.get(ch.get("partyID"), "")
                name = re.sub(r"^(REP|DEM|LIB|IND|GRN|GRE|NP|WI|NON)\s+(?=\S)", "", ch["name"].strip()) if state == "AR" else ch["name"]
                wi = bool(ch.get("isWriteIn")) or party == "Write-In" or name.strip().lower() in ("write-in", "write in")
                who[str(ch["id"])] = ("Write-in" if wi else tidy_name(name), "" if wi else party)
            def lines(block, level, unit, unit_name, fips):
                for ch in block.get("choices", []) + block.get("writeInChoices", []):
                    name, party = who.get(str(ch["choiceID"]), ("Write-in", ""))
                    row = _row(state, contest, level, unit, unit_name, name, party, num(ch["totalVotes"]), fips, vote_for=vf)
                    if row:
                        out.append(row)
            lines(c, "state", state, state, "")
            for loc, block in (c.get("locations") or {}).items():
                fips = loc if len(loc) == 5 else STATE_FIPS[state] + loc.zfill(3)
                lines(block, "county", fips, (info["locations"].get(loc) or {}).get("locationName", loc), fips)
    return out, unmatched


def pa_dos(state="PA"):
    """Pennsylvania Department of State, the results site's county report per office (raw/direct/PA/office_{id}.csv,
    see fetch_pa; results certified 8 Dec 2026): one line per county, office, district and candidate with total,
    election-day, mail and provisional votes (the total is read). Offices: Governor, Representative in Congress,
    Senator in the General Assembly, Representative in the General Assembly; the district prints as "91st
    Legislative District". The state publishes no precinct results."""
    office_of = {"Governor": "Governor", "Representative in Congress": "U.S. House District", "Senator in the General Assembly": "State Senate District", "Representative in the General Assembly": "State House District"}
    out, unmatched = [], set()
    for path in sorted((RAW / "direct" / state).glob("office_*.csv")):
        with open(path, newline="", encoding="utf-8-sig") as f:
            for r in csv.DictReader(f):
                label = office_of.get(r["Office Name"].strip())
                if not label:
                    continue
                m = re.match(r"(\d+)", r["District Name"])
                contest = label if label == "Governor" else f"{label} {m.group(1)}" if m else ""
                fips = county_fips(state, r["County Name"])
                if not fips:
                    unmatched.add(r["County Name"])
                wi = "write" in r["Candidate Name"].lower()
                row = _row(state, contest, "county", fips, r["County Name"].title(), "Write-in" if wi else tidy_name(r["Candidate Name"]), "" if wi else r["Party Name"], num(r["Votes"]), fips)
                if row:
                    out.append(row)
    import pa_precincts

    def contest_of(title):
        m = re.match(r"(Governor)|(Representative in Congress|Senator in the General Assembly|Representative in the General Assembly)\W+(?:District |[HS]D)?(\d+)", title, re.I)
        return None if not m else "Governor" if m[1] else f"{office_of[m[2].title().replace(' In ', ' in ').replace(' The ', ' the ')]} {m[3]}"
    # A county wholly inside one district may print the office with no number ("REPRESENTATIVE IN CONGRESS"): the
    # district is the one the state's file has for that county; with two there, the title cannot be read and we stop.
    here = defaultdict(set)
    for r in out:
        m = re.match(r"(.+) (\d+)$", r.contest)
        if m:
            here[(r.county_fips, m[1])].add(m[2])

    def numbered(items):
        for county, pct, title, cand, v in items:
            m = re.match(r"(Representative in Congress|Senator in the General Assembly|Representative in the General Assembly)\W*$", title, re.I)
            if m:
                found = here[(county_fips(state, county), office_of[m[1].title().replace(" In ", " in ").replace(" The ", " the ")])]
                if len(found) != 1:
                    raise RuntimeError(f"PA {county}: {title!r} names no district and the county has {sorted(found)}")
                title = f"{m[1]} {next(iter(found))}"
            yield county, pct, title, cand, v
    out += _local_precincts(state, out, numbered(pa_precincts.precincts(RAW / "direct" / state / "precincts")), contest_of)
    return out, unmatched


def ca_sos(state="CA"):
    """California Secretary of State, Statement of Vote of the 3 November 2026 General Election (raw/direct/CA.xlsx =
    elections.cdn.sos.ca.gov/statewide-elections/2026-general/sov/csv-voter-nominated.xlsx, certified 11 Dec 2026):
    one line per county, contest and candidate (County Name, Contest Name, Candidate Name, Party Name, Vote
    Total). County level only: the state posts no precinct results (the Statewide Database's come months later)."""
    import openpyxl
    ws = openpyxl.load_workbook(RAW / "direct" / f"{state}.xlsx", read_only=True, data_only=True).worksheets[0]
    rows = ws.iter_rows(values_only=True)
    ix = {str(c or "").strip(): i for i, c in enumerate(next(rows))}
    out, unmatched = [], set()
    for r in rows:
        if not r or not r[ix["Contest Name"]]:
            continue
        county = str(r[ix["County Name"]]).strip()
        fips = county_fips(state, county)
        if not fips:
            unmatched.add(county)
        wi = str(r[ix["Write-in Flag"]]).strip() == "Y"
        row = _row(state, str(r[ix["Contest Name"]]).strip(), "county", fips, county, "Write-in" if wi else tidy_name(str(r[ix["Candidate Name"]])),
                   "" if wi else str(r[ix["Party Name"]] or "").strip(), num(r[ix["Vote Total"]]), fips)
        if row:
            out.append(row)
    import ca_precincts

    def contest_of(title):   # "CONGRESS DIST 23", "State Assembly, 14th District", "U S Representative District 3", "STATE SENATOR 40TH DISTRICT"
        t = title.upper()
        if t.strip() == "GOVERNOR":
            return "Governor"
        n = re.search(r"\d+", t)
        if not n or "LIEUTENANT" in t:
            return None
        office = "United States Representative District" if re.search(r"CONGRESS|REPRESENTATIVE", t) else "State Senate District" if "SENAT" in t else "State Assembly Member District" if "ASSEMBLY" in t else None
        return f"{office} {int(n[0])}" if office else None
    out += _local_precincts(state, out, ca_precincts.precincts(RAW / "direct" / state / "precincts"), contest_of)
    return out, unmatched


LA_PARTY = {"DEM": "Democratic", "REP": "Republican", "LBT": "Libertarian", "GRN": "Green", "IND": "Independent", "NOPTY": "No Party", "OTHER": "Other"}


def la_sos(state="LA"):
    """Louisiana Secretary of State, results of 3 November 2026 by parish (raw/direct/LA/races.json and
    parish_{race}.csv, see fetch_la; the election is marked ResultsOfficial). races.json titles each race
    ("U. S. Representative -- 1st Congressional District"); a parish file has a line per parish and a column per
    candidate, headed "Julia Letlow (REP)". The 12 December runoffs are not read here."""
    base = RAW / "direct" / state
    out, unmatched = [], set()
    for race in read_json(base / "races.json")["Races"]["Race"]:
        path = base / f"parish_{race['ID']}.csv"
        if not path.exists():
            continue
        title = re.sub(r"\s+", " ", race["SpecificTitle"].replace("--", " ")).replace("U. S.", "U.S.")
        m = re.search(r"(\d+)(?:st|nd|rd|th) (Congressional|Representative|Senatorial) District", title)
        contest = ({"Congressional": "U.S. House District", "Representative": "State Representative District", "Senatorial": "State Senator District"}[m.group(2)] + " " + m.group(1)) if m else "U.S. Senate" if title.startswith("U.S. Senator") else title
        with open(path, newline="", encoding="utf-8-sig") as f:
            rows = list(csv.reader(f))
        cands = []
        for h in rows[0][2:]:
            cm = re.match(r"(.*)\s+\(([A-Z]+)\)\s*$", h.strip())
            cands.append((tidy_name(cm.group(1).replace('"', "'")), LA_PARTY.get(cm.group(2), cm.group(2))) if cm else (tidy_name(h), ""))
        for r in rows[1:]:
            if len(r) < 3:
                continue
            fips = county_fips(state, r[1])
            if not fips:
                unmatched.add(r[1])
            for (name, party), v in zip(cands, r[2:]):
                row = _row(state, contest, "county", fips, r[1], name, party, num(v), fips, vote_for=num(race.get("NumberToBeElected")) or 1)
                if row:
                    out.append(row)
    return out, unmatched


OR_OFFICES = {"US Senator": "U.S. Senate", "Governor": "Governor", "US Representative": "U.S. House District", "State Senator": "State Senator District", "State Representative": "State Representative District"}


def _or_tables(text):
    """Yields (contest, [(name, party code or '' for Misc.)], [(county, [votes...])], totals or None)."""
    lines = text.split("\n")
    office, district, i = None, "", 0
    while i < len(lines):
        s = lines[i].strip()
        if s and "(" not in s and "**" not in s and not re.search(r"\d", s) and len(lines[i]) - len(lines[i].lstrip()) > 30 and "  " not in s and not re.match(r"^\s*County\b", lines[i + 1] if i + 1 < len(lines) else ""):
            office, district = OR_OFFICES.get(s), ""          # a centred title: one of ours or not
        m = re.match(r"^\s{0,3}(\d+)(?:st|nd|rd|th) District\s*$", lines[i])
        if m:
            district = m.group(1)
        if re.match(r"^\s*County\b", lines[i]) and office:
            head = lines[i]
            off = head.index("County") + 6
            cols = []
            for mm in re.finditer(r"\S+(?: \S+)*", head[off:]):          # cells are two or more spaces apart
                cell = mm.group(0)
                pm = re.match(r"(.*?)\s?\(([A-Z]+)\)$", cell)
                cols.append((mm.start() + off, mm.end() + off, pm.group(1).strip() if pm else cell, pm.group(2) if pm else ""))
            first = [[] for _ in cols]
            j = i - 1
            ups = []
            while j >= 0 and lines[j].strip() and not re.match(r"^\s{0,3}\d+(?:st|nd|rd|th) District", lines[j]) and lines[j].strip() not in OR_OFFICES and "(" not in lines[j]:
                ups.append(lines[j])
                j -= 1
            for ln in reversed(ups):
                for mm in re.finditer(r"\S+(?: \S+)*", ln):
                    c = (mm.start() + mm.end()) / 2
                    k = min(range(len(cols)), key=lambda q: abs((cols[q][0] + cols[q][1]) / 2 - c))
                    first[k].append(mm.group(0))
            cands = []
            for (a, b, n, p), f in zip(cols, first):
                name = "Misc." if n.startswith("Misc") else " ".join(f + [n]).replace("**", "").strip()
                cands.append((name, p, any("**" in x for x in f) or "**" in n))
            rows, totals = [], None
            i += 1
            while i < len(lines) and lines[i].strip():
                mm = re.match(r"^\s*(.*?)\s{2,}([\d,]+(?:\s+[\d,]+)*)\s*$", lines[i])
                if not mm:
                    break
                nums = [int(x.replace(",", "")) for x in mm.group(2).split()]
                if len(nums) != len(cands):
                    raise ValueError(f"{office} {district}: {len(nums)} figures for {len(cands)} columns: {lines[i]!r}")
                if mm.group(1).strip() == "TOTALS":
                    totals = nums
                else:
                    rows.append((mm.group(1).strip(), nums))
                i += 1
            yield ((office if office in ("U.S. Senate", "Governor") else f"{office} {district}"), cands, rows, totals)
            continue
        i += 1


OR_PARTY = {"D": "Democratic", "R": "Republican", "I": "Independent", "L": "Libertarian", "NAV": "Nonaffiliated", "NL": "No Labels", "PG": "Pacific Green", "P": "Progressive", "WF": "Working Families", "C": "Constitution"}


def or_sos(state="OR"):
    """Oregon Secretary of State, "November 3, 2026, General Election Abstract of Votes" (raw/direct/OR.pdf =
    sos.oregon.gov/elections/Documents/statistics/2026-November-General-Election-Official-Results.pdf, certified
    10 Dec 2026; read with pdftotext -layout): a table per contest, a line per county, a TOTALS line where a
    contest has more than one county, "Misc." the write-in column. Candidates' first names sit on the line above
    their surname and party. Stops if a table's counties do not add up to its TOTALS line. County level only:
    the state's precinct files come months later."""
    import subprocess
    text = subprocess.run(["pdftotext", "-layout", str(RAW / "direct" / f"{state}.pdf"), "-"], capture_output=True, text=True, check=True).stdout
    out, unmatched = [], set()
    for contest, cands, rows, totals in _or_tables(text):
        if totals and [sum(r[1][k] for r in rows) for k in range(len(cands))] != totals:
            raise RuntimeError(f"OR {contest}: the counties do not add up to the TOTALS line")
        for county, votes in rows:
            fips = county_fips(state, county)
            if not fips:
                unmatched.add(county)
            for (name, party, _won), v in zip(cands, votes):
                wi = name == "Misc."
                row = _row(state, contest, "county", fips, county, "Write-in" if wi else tidy_name(name), "" if wi else OR_PARTY.get(party, party), v, fips)
                if row:
                    out.append(row)
    import or_precincts

    def contest_of(title):
        m = re.match(r"(US Senator)|(Governor)|(US Representative|State Senator|State Representative), (\d+)", title)
        return None if not m else "U.S. Senate" if m[1] else "Governor" if m[2] else {"US Representative": "U.S. House District", "State Senator": "State Senator District", "State Representative": "State Representative District"}[m[3]] + f" {m[4]}"
    out += _local_precincts(state, out, or_precincts.precincts(RAW / "direct" / state / "precincts"), contest_of)
    return out, unmatched


MO_OFFICES = ("U.S. Senator", "Governor", "U.S. Representative", "State Senator", "State Representative")
MO_COUNTY = {"Kansas City": "Jackson", "De Kalb": "DeKalb"}


def _mo_words(pdf):
    out = __import__('subprocess').run(["pdftotext", "-bbox", pdf, "-"], capture_output=True, text=True, check=True).stdout
    page = -1
    for line in out.splitlines():
        if "<page " in line:
            page += 1
        m = re.search(r'<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">(.*)</word>', line)
        if m:
            yield page, float(m[1]), float(m[2]), float(m[3]), __import__('html').unescape(m[5])

def _mo_lines(pdf):
    out, cur, key = [], [], None
    for p, x0, y0, x1, w in sorted(_mo_words(pdf), key=lambda t: (t[0], t[2], t[1])):
        if key is None or p != key[0] or y0 - key[1] > 4:
            if cur: out.append(sorted(cur))
            cur, key = [], (p, y0)
        cur.append((x0, x1, w))
    if cur: out.append(sorted(cur))
    return out

_MO_NUM = re.compile(r"^[\d,]+$")

def _mo_tables(pdf):
    L = _mo_lines(pdf)
    text = [" ".join(w for _, _, w in ws) for ws in L]
    res = []
    i = 0
    while i < len(L):
        ws = L[i]
        if ws[-1][2] == "Total" and not _MO_NUM.match(ws[0][2]) and i + 1 < len(L) and _MO_NUM.match(L[i + 1][-1][2]):
            # the names line; the data lines follow until "Total"
            rows = []
            j = i + 1
            while j < len(L) and _MO_NUM.match(L[j][-1][2]):
                nums = [w for w in L[j] if _MO_NUM.match(w[2])]
                # trailing run of numbers only
                k = len(L[j])
                while k > 0 and _MO_NUM.match(L[j][k - 1][2]):
                    k -= 1
                name = " ".join(w for _, _, w in L[j][:k])
                rows.append((name, L[j][k:]))
                if name == "Total":
                    j += 1
                    break
                j += 1
            ncol = len(rows[0][1])
            cols = [(w[0] + w[1]) / 2 for w in rows[0][1]]
            # widest extent of each number column
            ext = [[min(r[1][c][0] for r in rows if len(r[1]) == ncol), max(r[1][c][1] for r in rows if len(r[1]) == ncol)] for c in range(ncol)]
            def col(w):
                c = (w[0] + w[1]) / 2
                return min(range(ncol), key=lambda n: abs((ext[n][0] + ext[n][1]) / 2 - c) if not (ext[n][0] - 1 <= c <= ext[n][1] + 1) else -1)
            right = [e[1] for e in ext]
            def col(w):
                c = (w[0] + w[1]) / 2
                for n in range(ncol):
                    if c <= right[n] + 4:
                        return n
                return ncol - 1
            left = min(e[0] for e in ext) - 60
            head = []
            k = i - 1
            while k >= 0 and k >= i - 3 and not _MO_NUM.match(L[k][-1][2]) and "General Election" not in text[k] and "OFFICIAL" not in text[k]:
                head.insert(0, L[k]); k -= 1
            first = min(w[0] for w in L[i])
            # the words of the title sit at the left margin; names and parties over their columns
            margin = min(w[0] for h in head + [L[i]] for w in h)
            title, names, parties = [], [[] for _ in range(ncol)], [[] for _ in range(ncol)]
            for h in head + [L[i]]:
                run_title = True
                for w in h:
                    if run_title and (w[0] <= margin + 2 or (title and w[0] - prev <= 6 and h is not None and w is not h[0])):
                        title.append(w[2]); prev = w[1]; continue
                    run_title = False
                    (names if h is L[i] else parties)[col(w)].append(w[2])
            res.append({"title": " ".join(title), "names": [" ".join(n) for n in names[:-1]],
                        "parties": [" ".join(p) for p in parties[:-1]],
                        "rows": [(n, [int(w[2].replace(",", "")) for w in r]) for n, r in rows]})
            i = j
        else:
            i += 1
    # a table that runs over a page: same title and names, no Total line yet
    out = []
    for t in res:
        if out and out[-1]["rows"][-1][0] != "Total" and out[-1]["title"] == t["title"] and out[-1]["names"] == t["names"]:
            out[-1]["rows"] += t["rows"]
        else:
            out.append(t)
    return out


def mo_sos(state="MO"):
    """Missouri Secretary of State, "OFFICIAL RESULTS, General Election - November 3, 2026" (raw/direct/MO.pdf =
    sos.mo.gov/CMSImages/ElectionResultsStatistics/ActualResults-November32026.pdf): a table per contest, a
    line per election authority and a Total line. Read by word position (pdftotext -bbox), since the names
    over the columns are not kept apart in the text layout. "Kansas City" is the Kansas City Election Board,
    the part of Jackson County inside the city: its votes are added to Jackson County. Stops if a table's
    lines do not add up to its Total line. County level only: the state sells its precinct file."""
    out, unmatched = [], set()
    for t in _mo_tables(str(RAW / "direct" / f"{state}.pdf")):
        m = re.match(r"^(%s)(?: District (\d+))?$" % "|".join(re.escape(o) for o in MO_OFFICES), t["title"])
        contest = t["title"] if not m else {"U.S. Senator": "U.S. Senate", "Governor": "Governor", "U.S. Representative": "U.S. House District",
                   "State Senator": "State Senator District", "State Representative": "State Representative District"}[m[1]] + (f" {int(m[2])}" if m[2] else "")
        if not classify(contest):                     # judges, measures; the Auditor is read by the statewide offices' extractor
            continue
        n = len(t["names"])
        body = [r for r in t["rows"] if r[0] != "Total"]
        foot = [r for r in t["rows"] if r[0] == "Total"]
        if len(foot) != 1 or any(len(r[1]) != n + 1 for r in t["rows"]) or [sum(r[1][c] for r in body) for c in range(n)] != foot[0][1][:n] or not all(t["names"]) or not all(t["parties"]):
            raise RuntimeError(f"MO {contest}: the table does not read cleanly or its lines do not add up to its Total")
        agg = defaultdict(int)
        for county, votes in body:
            county = MO_COUNTY.get(county, county)
            for k in range(n):
                agg[(county, k)] += votes[k]
        for (county, k), v in agg.items():
            fips = "29510" if county == "St. Louis City" else county_fips(state, county)   # the city is its own county
            if not fips:
                unmatched.add(county)
            wi = t["parties"][k].lower().startswith("write")
            row = _row(state, contest, "county", fips, county, "Write-in" if wi else tidy_name(t["names"][k]), "" if wi else t["parties"][k], v, fips)
            if row:
                out.append(row)
    # Precincts, from the election authorities that post a file (mo_precincts.py). A printed name is the
    # contest's certified candidate of that surname; the counties' write-in lines are not taken.
    import mo_precincts
    certified = defaultdict(dict)
    for r in out:
        if r.candidate != "Write-in":
            certified[r.contest][name_key(r.candidate)] = (r.candidate, r.party)
    votes = defaultdict(int)
    for county, pct, title, printed, v in mo_precincts.precincts(RAW / "direct" / state / "local"):
        m = re.search(r"(U\.?S\.?|UNITED STATES) REP(?:RESENTATIVE|\.)?\W+DISTRICT (\d+)|STATE (SEN\w*)\W+DISTRICT (\d+)|STATE (REP\w*)\W+DISTRICT (\d+)", title.upper())
        if not m:
            continue
        contest = f"U.S. House District {int(m[2])}" if m[2] else f"State Senator District {int(m[4])}" if m[4] else f"State Representative District {int(m[6])}"
        if contest not in certified:
            raise RuntimeError(f"MO {county}: {title!r} is not a certified contest")
        printed = printed.replace("Stinnett", "Stinett")   # Senate 30: the state's canvass drops an n
        words = [name_key(w) for w in re.split(r"[\s,]+", re.sub(r"\([^)]*\)", " ", printed)) if w]
        who = next((certified[contest][w] for w in reversed(words) if w in certified[contest]), None)
        if who:   # the counties print every write-in vote; the state certifies only those for declared candidates
            votes[(county, pct, contest, *who)] += v
    for (county, pct, contest, cand, party), v in votes.items():
        fips = "29510" if county == "St. Louis City" else county_fips(state, county)
        row = _row(state, contest, "precinct", f"{fips}:{pct}", pct, cand, party, v, fips)
        if row:
            out.append(row)
    return out, unmatched


_MS_PARTY = r"(Democrat|Republican|Independent|Libertarian|Green|Reform|Nonpartisan|Constitution)"


def _ms_lines(pdf):
    res = __import__('collections').OrderedDict(); notes = []
    for pn, page in enumerate(__import__('subprocess').run(['pdftotext', '-layout', str(pdf), '-'], capture_output=True, text=True, check=True).stdout.split('\f')):
        ls = page.split("\n")
        first = next((n for n, ln in enumerate(ls) if re.search(r"\s{2,}" + _MS_PARTY + r"\s+(?:[\d,]+|X)", ln)), None)
        if first is None:
            if page.strip(): notes.append((pn + 1, "no rows"))
            continue
        SKIP = ("Statewide Election", "Official", "Federal and", "Names of", "Votes cast", "day of", "Total Votes", "Date of")
        cols, k = [], -1
        for n, ln in enumerate(ls[:first]):
            t = ln.strip()
            ind = len(ln) - len(ln.lstrip())
            if t and ind >= 50 and re.fullmatch(r"[A-Za-z. ]+", t) and not t.startswith(SKIP):
                cols.append((ind, t)); k = n
        cols = [c for _, c in sorted(cols)]
        contest, pend = None, []
        for ln in ls[k + 1:]:
            m = re.match(r"^(\S.*?)\s{2,}" + _MS_PARTY + r"\s+((?:[\d,]+|X)(?:\s+(?:[\d,]+|X))*)\s*$", ln)
            t = ln.strip()
            if m:
                if pend: contest, pend = " ".join(pend), []
                cells = m[3].split()
                if len(cells) != len(cols):
                    notes.append((pn + 1, "cells", len(cells), len(cols), cols[-2:], ln[:30])); continue
                d = res.setdefault((contest, m[1].strip(), m[2]), {})
                for c, v in zip(cols, cells):
                    if v != "X": d[c] = d.get(c, 0) + int(v.replace(",", ""))
            elif t and not t.startswith(("Statewide Election", "Official", "Federal and", "Names of", "Votes cast", "day of")):
                pend.append(t)
    return res, notes


def ms_sos(state="MS"):
    """Mississippi Secretary of State, "Official Recapitulation, Federal and Judicial Election" (raw/direct/MS.pdf =
    sos.ms.gov/Content/documents/Elections/results/Statewide Recapitulation Report2026.pdf; pdftotext -layout):
    ten counties a page, their names turned on their side above the columns (read in order of position), an X
    where a county is outside the district, and a TOTAL column on a contest's last page. U.S. Senate and
    U.S. House only: the legislative specials are in the special list with their own source. Stops if a
    line's counties do not add up to its TOTAL. County level."""
    lines, _notes = _ms_lines(RAW / "direct" / f"{state}.pdf")
    out, unmatched = [], set()
    for (title, name, party), d in lines.items():
        m = re.match(r"^US House Of Rep (\d+)-", title or "")
        contest = "U.S. Senate" if title == "United States-Senate" else f"U.S. House District {int(m[1])}" if m else None
        if not contest:
            continue
        if d.get("TOTAL") != sum(v for c, v in d.items() if c != "TOTAL"):
            raise RuntimeError(f"MS {contest} {name}: the counties do not add up to the TOTAL column")
        for county, v in d.items():
            if county == "TOTAL":
                continue
            county = {"Jeff Davis": "Jefferson Davis"}.get(county, county)
            fips = county_fips(state, county)
            if not fips:
                unmatched.add(county)
            row = _row(state, contest, "county", fips, county, tidy_name(name), {"Democrat": "Democratic"}.get(party, party), v, fips)
            if row:
                out.append(row)
    return out, unmatched


_NJ_COUNTIES = ("ATLANTIC", "BERGEN", "BURLINGTON", "CAMDEN", "CAPE MAY", "CUMBERLAND", "ESSEX", "GLOUCESTER", "HUDSON",
            "HUNTERDON", "MERCER", "MIDDLESEX", "MONMOUTH", "MORRIS", "OCEAN", "PASSAIC", "SALEM", "SOMERSET",
            "SUSSEX", "UNION", "WARREN")
_NJ_ORD = {w: n + 1 for n, w in enumerate("First Second Third Fourth Fifth Sixth Seventh Eighth Ninth Tenth Eleventh Twelfth".split())}

def _nj_read(pdf):
    """[(district or None, name, party, {county: votes}, stated total)], and the district totals."""
    text = __import__('subprocess').run(["pdftotext", "-layout", pdf, "-"], capture_output=True, text=True, check=True).stdout
    out, district, cur, dtot = [], None, None, {}
    for ln in text.split("\n"):
        t = ln.strip()
        m = re.match(r"^(\w+) Congressional District:", t)
        if m:
            district = _NJ_ORD[m[1]]; continue
        if t.startswith("Candidate Totals for Party"):
            break
        m = re.match(r"^\s{30,}(%s)\s+(.*?)\s+([\d,]+)$" % "|".join(_NJ_COUNTIES), ln)
        if m and cur:
            cur[3][m[1]] = cur[3].get(m[1], 0) + int(m[3].replace(",", "")); cur[2] = m[2].strip(); continue
        m = re.match(r"^\s{30,}Total\s+([\d,]+)$", ln)
        if m:
            v = int(m[1].replace(",", ""))
            if cur is not None and cur[4] is None: cur[4] = v
            else: dtot[district] = v
            continue
        m = re.match(r"^([A-Z][A-Z.,'\- ]*?)(?= \(w\)| \*|\s{2,}|\s\d|\sP\.O\.)", ln)
        if m and not t.startswith(("GENERAL ", "SPECIAL ")) and (cur is None or cur[4] is not None):
            cur = [district, m[1].strip(), "", {}, None]
            out.append(cur)
    return out, dtot


NJ_FILES = ("us-senate", "us-house")


def nj_doe(state="NJ"):
    """New Jersey Division of Elections, "Official List, Candidates for US Senate / House of Representatives, For
    GENERAL ELECTION 11/03/2026" (raw/direct/NJ/us-senate.pdf, us-house.pdf; pdftotext -layout): under each
    candidate a line per county with the tally, then the candidate's Total. The party is the county lines'
    slogan column (DEMOCRATIC, REPUBLICAN, or an independent's slogan). Stops if a candidate's counties do
    not add up to the stated Total. These are the state and county level; the election districts come from
    the 21 county clerks' own files (nj_precincts.py)."""
    out, unmatched = [], set()
    for f in NJ_FILES:
        cands, _dtot = _nj_read(str(RAW / "direct" / state / f"{f}.pdf"))
        for district, name, party, counties, total in cands:
            if not counties:
                continue
            contest = "U.S. Senate" if f == "us-senate" else f"U.S. House District {district}"
            if sum(counties.values()) != total:
                raise RuntimeError(f"NJ {contest} {name}: the counties do not add up to the stated Total")
            for county, v in counties.items():
                fips = county_fips(state, county.title())
                if not fips:
                    unmatched.add(county)
                row = _row(state, contest, "county", fips, county.title(), tidy_name(name), {"DEMOCRATIC": "Democratic", "REPUBLICAN": "Republican"}.get(party, tidy_name(party)), v, fips)
                if row:
                    out.append(row)
    # Election districts, from the county clerks (nj_precincts.py): a line is one of ours when it names a certified candidate.
    import nj_precincts
    party = {(r.contest, r.candidate): r.party for r in out}
    who = {name_key(cand): (contest, cand) for contest, cand in party}
    if len(who) != len(party):
        raise RuntimeError("NJ: two certified candidates share a surname; nj_precincts tells candidates apart by surname")
    for county, name, contest, cand, v in nj_precincts.districts(RAW / "direct" / state / "precincts", who):
        fips = county_fips(state, county)
        if not fips:
            unmatched.add(county)
        row = _row(state, contest, "precinct", f"{fips}:{name}", name, cand, party[(contest, cand)], v, fips)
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
           "SEVENTIETH": 70, "EIGHTIETH": 80, "NINETIETH": 90, "HUNDREDTH": 100, "NINIETH": 9, "FIFTHTEENTH": 15, "HUNDRETH": 100,   # DeKalb prints "EIGHTY-NINIETH" for the 89th, Pike "FIFTHTEENTH", Jasper "ONE HUNDRETH AND SECOND"
          
           "TWENTY": 20, "THIRTY": 30, "FORTY": 40, "FIFTY": 50, "SIXTY": 60, "SEVENTY": 70, "EIGHTY": 80, "NINETY": 90, "HUNDRED": 100, "ONE": 0, "AND": 0}


def il_sbe(state="IL"):
    """Illinois State Board of Elections, Official Canvass of the general election
    (raw/direct/IL/official-canvass.pdf, read with pdftotext -layout): United States Senator, Governor,
    Representative in Congress, State Senator and Representative in the General Assembly; the canvass
    prints every office, and the other statewide offices stay on their own sources. A contest is a centred
    office line ("STATE SENATOR", "REPRESENTATIVE IN THE GENERAL ASSEMBLY"), for a district office a
    district line in words ("FIFTY-NINTH LEGISLATIVE DISTRICT"; the word DISTRICT is sometimes missing),
    one line per candidate ("(Won)  Paul Jacobs   REP   48,845   65.14%"; a write-in has no party and ends
    "W-I"; the governor's line carries the running mate in brackets), then a table with one row per county
    ("JACKSON   3,842(DEM)   3,866   7,708"). A table that runs over a page repeats the office and
    district lines; a contest with many candidates prints its table again for the next few, and the
    "COUNTY  PLURALITY  surname ..." heading says which candidates the columns are. Every candidate's
    counties must add up to the printed total, or the read stops. A write-in candidate keeps the printed
    name, with party "Write-in"."""
    import subprocess
    pdf = RAW / "direct" / state / "official-canvass.pdf"
    text = subprocess.run(["pdftotext", "-layout", str(pdf), "-"], capture_output=True, text=True, check=True).stdout
    offices = {"STATE SENATOR": "State Senate", "REPRESENTATIVE IN THE GENERAL ASSEMBLY": "State House",
               "REPRESENTATIVE IN CONGRESS": "U.S. House District", "UNITED STATES SENATOR": "U.S. Senate",
               "GOVERNOR AND LIEUTENANT GOVERNOR": "Governor", "ATTORNEY GENERAL": "Attorney General",
               "SECRETARY OF STATE": "Secretary of State", "COMPTROLLER": "Comptroller", "TREASURER": "Treasurer"}
    statewide = ("U.S. Senate", "Governor", "Attorney General", "Secretary of State", "Comptroller", "Treasurer")   # the last four: for the statewide offices' extractor
    party_of = {"DEM": "Democratic", "REP": "Republican", "LIB": "Libertarian", "GRN": "Green", "IND": "Independent"}
    contests, by_name, cur, office, heading = [], {}, None, None, False

    def contest(name):
        if name not in by_name:
            by_name[name] = {"contest": name, "cands": [], "rows": {}, "cols": None}
            contests.append(by_name[name])
        return by_name[name]

    for raw in text.splitlines():
        line = raw.replace("\f", "")
        s = line.strip()
        if not s:
            continue
        if s in offices:
            office, cur = offices[s], None
            if office in statewide:
                cur, office = contest(office), None
            continue
        if office:
            m = re.match(r"^([A-Z -]+?)\s+(?:LEGISLATIVE|REPRESENTATIVE|CONGRESSIONAL)(?:\s+DISTRICT)?$", s)
            words = re.split(r"[\s-]+", m.group(1)) if m else []
            if not words or any(w not in _IL_ORD for w in words):
                raise ValueError(f"{state} canvass: no district in {s!r} after {office}")
            cur = contest(f"{office} {sum(_IL_ORD[w] for w in words)}")
            office = None
            continue
        if cur is None:
            continue
        m = re.match(r"^\s+(\(Won\))?\s*(\S.*?)\s{2,}(?:\[.*?\]\s+)?(?:([A-Z]{2,5})\s+)?([\d,]+)\s+(?:<\s*)?[\d.]+%(\s+W-I)?\s*$", line)
        if m and (m.group(3) or m.group(5)):
            cur["cands"].append({"name": tidy_name(m.group(2)), "party": "Write-in" if m.group(5) else party_of.get(m.group(3), m.group(3)),
                                 "votes": num(m.group(4)), "won": bool(m.group(1))})
            continue
        if s.startswith("COUNTY"):
            heads = re.split(r"\s{2,}", s)[2:]
            names = [c["name"].lower() for c in cur["cands"]]
            at = [i for i in range(len(names) - len(heads) + 1) if all(h.lower() in names[i + j] for j, h in enumerate(heads))]
            if len(at) != 1:
                raise ValueError(f"{state} canvass {cur['contest']}: the table heading {heads} does not name a run of the candidates")
            cur["cols"], heading = list(range(at[0], at[0] + len(heads))), True
            continue
        if s.startswith("PLURALITY") or re.fullmatch(r"\d{1,3}", s) or re.fullmatch(r"[A-Z]{2,5}(\s+[A-Z]{2,5})*", s):
            continue                                  # plurality line, page number, the header's party codes
        m = re.match(r"^(\S.*?)\s{2,}(?:[\d,]+\([A-Z]+\)|TIE|0)\s+([\d,\s]+)$", line)
        if m and cur["cols"] is not None:
            vals = [num(x) for x in m.group(2).split()]
            if len(vals) != len(cur["cols"]):
                raise ValueError(f"{state} canvass {cur['contest']} {m.group(1)}: {len(vals)} columns for {len(cur['cols'])} candidates")
            row = cur["rows"].setdefault(m.group(1).strip(), {})
            for j, v in zip(cur["cols"], vals):
                if j in row:
                    raise ValueError(f"{state} canvass {cur['contest']} {m.group(1)}: the county is printed twice for one candidate")
                row[j] = v
            heading = False
            continue
        if heading and not re.search(r"\d", s):
            continue                                  # the running mates' surnames under the governor's heading
        cur = None                                    # any other line is the next office's heading
    out, unmatched = [], set()
    for c in contests:
        sums = [0] * len(c["cands"])
        for county, row in c["rows"].items():
            if sorted(row) != list(range(len(sums))):
                raise ValueError(f"{state} canvass {c['contest']} {county}: {len(row)} figures for {len(sums)} candidates")
            fips = county_fips(state, county)
            if not fips:
                unmatched.add(county)
            for j, cand in enumerate(c["cands"]):
                sums[j] += row[j]
                r = _row(state, c["contest"], "county", fips, county.title(), cand["name"], cand["party"], row[j], fips)
                if r and fips:
                    out.append(r)
        if sums != [x["votes"] for x in c["cands"]] or sum(x["won"] for x in c["cands"]) != 1:
            raise ValueError(f"{state} canvass {c['contest']}: counties {sums} against printed {[(x['name'], x['votes'], x['won']) for x in c['cands']]}")
        for cand in c["cands"]:
            r = _row(state, c["contest"], "state", "", state, cand["name"], cand["party"], cand["votes"], "", winner="1" if cand["won"] else "")
            if r:
                out.append(r)
    import il_precincts

    ran = {}   # contest -> [(first name, surname)] of its certified candidates, for Chicago's untitled workbooks
    for r in out:
        if r.level == "state":
            w = re.sub(r"[^a-z ]", " ", re.sub(r"\b(jr|sr|ii|iii|iv)\b\.?", " ", unicodedata.normalize("NFKD", r.candidate).encode("ascii", "ignore").decode().lower())).split()
            if w:
                ran.setdefault(r.contest, []).append((w[0], w[-1]))

    def chicago_contest(names):
        want = []
        for n in names:
            w = re.sub(r"[^a-z ]", " ", re.sub(r"\b(jr|sr|ii|iii|iv)\b\.?", " ", unicodedata.normalize("NFKD", n.split("&")[0]).encode("ascii", "ignore").decode().lower())).split()
            want.append((w[0], w[-1]))
        hits = [c for c, have in ran.items() if all(any(f[0] == hf[0] and l == hl for hf, hl in have) for f, l in want)]
        if len(hits) != 1:
            raise ValueError(f"{state}: Chicago workbook of {names}: {len(hits)} certified contests hold these candidates {hits[:4]}")
        return hits[0]

    def contest_of(title):   # "Representative in Congress Tenth Congressional District", "STATE SENATOR - 48TH DISTRICT", "REP. IN THE G.A. D109"
        if title.startswith("CHICAGO: "):
            return chicago_contest(title[9:].split(" | "))
        t = re.sub(r"^FOR ", "", re.sub(r"\s+", " ", title.upper().replace(".", " ")).strip())
        t = re.sub(r"^(SENATOR), U S$", "U S SENATOR", t)   # suburban Cook: "Senator, U.S.", "Governor & Lieutenant Governor, Illinois"
        t = re.sub(r"^U S REPRESENTATIVE, ", "REPRESENTATIVE IN CONGRESS ", t)
        lead = re.match(r"(\d+)(?:ST|ND|RD|TH) (?=REP ?|STATE SENATOR)", t)   # Rockford: "16TH REP. IN CONGRESS D16"; Williamson: "59TH STATE SENATOR -"
        if lead:
            t = re.sub(r"\s*-$", "", t[lead.end():]).replace("REPIN", "REP IN")
            t += "" if re.search(r"\d", t) else f" D{lead[1]}"
        t = re.sub(r"^STATE SENATE ", "STATE SENATOR ", re.sub(r"^STATE (?=GOVERNOR|REPRESENTATIVE IN THE GENERAL)", "", t))   # Kankakee: "STATE GOVERNOR AND LT GOVERNOR", "STATE SENATE 15TH DISTRICT"
        t = re.sub(r"^CONGRESSIONAL (\w+ DISTRICT) REPRESENTATIVE$", r"REPRESENTATIVE IN CONGRESS \1", t)
        if re.match(r"(U ?S|UNITED STATES) SENATOR$", t):
            return "U.S. Senate"
        if re.match(r"GOV(ERNOR)?\b.*\bL(IEUTENAN)?T\b", t) or t == "GOVERNOR":
            return "Governor"
        m = re.match(r"(REP(?:RESENTATIVE)? IN CONGRESS+|STATE SENATOR|REP(?:RESENTATIVE)? ?IN (?:THE )?G(?:ENERAL)? ?A(?:SSEMBLY)?|STATE REPRESENTATIVE)\W+(.+)$", t)
        if not m:
            return None
        office = "U.S. House District" if "CONGRESS" in m[1] else "State Senate" if "SENATOR" in m[1] else "State House"
        n = re.match(r"D?(\d+)(?:ST|ND|RD|TH)?(?: \w+)? ?(?:DISTRICT)?$", m[2])
        if n:
            return f"{office} {int(n[1])}"
        words = re.split(r"[\s-]+", re.sub(r"\s*(LEGISLATIVE|REPRESENTATIVE|CONGRESSIONAL)$", "", re.sub(r"\s+DISTRICT$", "", m[2])))   # McHenry prints "SEVENTIETHREPRESENTATIVE DISTRICT"
        return f"{office} {sum(_IL_ORD[w] for w in words)}" if words and all(w in _IL_ORD for w in words) else None
    out += _local_precincts(state, out, il_precincts.precincts(RAW / "direct" / state / "precincts"), contest_of)
    return out, unmatched


def ky_sbe(state="KY"):
    """Kentucky State Board of Elections, certification of vote totals for the general election
    (raw/direct/KY/certification.pdf, read with pdftotext -layout): United States Senator, Representative in
    Congress, State Senate and House of Representatives. A contest is a centred office
    line ("State Representative"), a district line ("71st Representative District", "2nd Senatorial
    District"), a line of parties, the candidates' given names, their surnames in capitals, one row per
    county with one figure per candidate, and "Total Votes". A contest that runs over a page repeats the
    parties and names. Every candidate's counties must add up to the printed total, or the read stops.
    The certification marks no winner: the winner is the candidate with the most votes (the read stops on
    a tie). A write-in candidate keeps the printed name, with party "Write-in"."""
    import subprocess
    pdf = RAW / "direct" / state / "certification.pdf"
    text = subprocess.run(["pdftotext", "-layout", str(pdf), "-"], capture_output=True, text=True, check=True).stdout
    offices = {"State Senator": "State Senate", "State Representative": "State House", "United States Senator": "U.S. Senate",
               "United States Representative in Congress": "U.S. House District", "US Representative": "U.S. House District"}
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
            m = re.fullmatch(r"(\d+)(?:st|nd|rd|th) (?:Representative|Senatorial|Congressional) District", s)
            if not m and office == "U.S. Senate" and "Party" in s:
                cur = {"contest": office, "head": [], "rows": [], "total": None}   # statewide: the parties follow the office line
                contests.append(cur)
                office, head = None, [cells(line)]
                continue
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


ADAPTERS = {"ok_seb": ok_seb, "fl_dos": fl_dos, "oh_sos": oh_sos, "in_sos": in_sos, "nv_sos": nv_sos, "ak_doe": ak_doe, "tx_sos": tx_sos, "nh_sos": nh_sos, "ny_sboe": ny_sboe, "mi_sos": mi_sos, "mo_sos": mo_sos, "ms_sos": ms_sos, "nj_doe": nj_doe, "or_sos": or_sos, "la_sos": la_sos, "ca_sos": ca_sos, "totalresults": totalresults, "pa_dos": pa_dos, "va_elect": va_elect, "tn_sos": tn_sos, "co_sos": co_sos, "il_sbe": il_sbe, "ky_sbe": ky_sbe, "wi_wec": wi_wec, "de_doe": de_doe, "ks_sos": ks_sos, "md_sbe": md_sbe, "ma_sec": ma_sec, "ct_sots": ct_sots, "ri_boe": ri_boe, "nm_sos": nm_sos, "me_sos": me_sos, "vt_sos": vt_sos, "al_sos": al_sos, "results_export_counties": results_export_counties, "wy_sos": wy_sos, "clarity": clarity, "results_export": results_export, "enhanced_voting": enhanced_voting, "ncsbe": ncsbe, "mn_sos": mn_sos, "hi_oe": hi_oe}
