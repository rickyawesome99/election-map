#!/usr/bin/env python3
"""State election offices' own county returns for the statewide races no shared source has.

Each reader downloads one official file (kept under data-entry/statewide/raw/state_files/src/, gitignored
with the rest of raw/) and writes data-entry/statewide/raw/state_files/{ST}_{date}.csv
(office, county, candidate, party, votes), which scripts/statewide/sources.py state_file() reads ahead of
every other source. County is a name, or a five-digit FIPS where the file gives one.

  TX 2016-2024   Texas Legislative Council election data (VTD returns; one CSV per office; the election ids
                 are those of data.capitol.texas.gov's {year}_general datasets): 2018 and 2022 Lieutenant Governor,
                 Attorney General, Comptroller, Land Commissioner, Agriculture Commissioner, Railroad Commissioner;
                 2016 and 2024 Railroad Commissioner
  AL 2018, 2022  Secretary of State official precinct workbooks, one per county, every contest
  ID 2022-11-08  Secretary of State canvass workbook "Statewide - County", every statewide office
  AR 2022-11-08  Secretary of State results data file (official): the six statewide offices (precincts summed)
  GA 2025-11-04  Secretary of State export: Public Service Commission Districts 2 and 3
  MA 2026-11-03  Secretary of the Commonwealth election statistics: Auditor, Attorney General, Secretary of the
                 Commonwealth, Treasurer; towns summed to counties
  CT 2026-11-03  Secretary of the State results site, final data files: Secretary of the State, Treasurer,
                 Comptroller, Attorney General; towns summed to counties
  KY 2023-11-07  State Board of Elections certification (PDF, read through macOS PDFKit): the five
                 constitutional offices below governor
  OK 2022-06-28  State Election Board county export, downloaded by hand: State Auditor and Inspector
                 (settled in the Republican primary)
  OK 2024-11-05  MIT Election Lab precinct file (the state board's site refuses automated requests):
                 Corporation Commissioner

  python3 scripts/statewide/fetch_state_files.py            # every reader
  python3 scripts/statewide/fetch_state_files.py TX AL      # some
"""
import csv
import importlib.util
import io
import json
import re
import sys
import urllib.request
import warnings
import zipfile
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data-entry" / "statewide" / "raw" / "state_files"
SRC = OUT / "src"
SKIP = re.compile(r"^(over ?votes?|under ?votes?|registered voters.*|ballots cast.*|blanks?|total.*)$", re.I)


def get(url: str, name: str) -> bytes:
    SRC.mkdir(parents=True, exist_ok=True)
    f = SRC / name
    if not f.exists():
        req = urllib.request.Request(url, headers={"User-Agent": "election-data-client/1.0"})
        f.write_bytes(urllib.request.urlopen(req, timeout=300).read())
    return f.read_bytes()


def write(state: str, date: str, rows: dict):
    """rows: {(office, county, candidate, party): votes}"""
    OUT.mkdir(parents=True, exist_ok=True)
    with open(OUT / f"{state}_{date}.csv", "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["office", "county", "candidate", "party", "votes"])
        for (office, county, cand, party), v in sorted(rows.items()):
            w.writerow([office, county, cand, party, int(v)])
    offices = sorted({k[0] for k in rows})
    print(f"{state} {date}: {len(rows)} rows, {len({k[1] for k in rows})} counties, {len(offices)} offices")


def texas():
    offices = {38: "Lieutenant Governor", 39: "Attorney General", 40: "Comptroller of Public Accounts",
               42: "Commissioner of the General Land Office", 43: "Commissioner of Agriculture", 44: "Railroad Commissioner"}
    elections = (("2016-11-08", 444, (44,)), ("2018-11-06", 456, (38, 39, 40, 42, 43, 44)),
                 ("2022-11-08", 497, (38, 39, 40, 42, 43, 44)), ("2024-11-05", 510, (44,)))
    # 2020 (id 377) is left out: its railroad commissioner file gives Castaneda 4,791,167, six under the state's
    # canvass (4,791,173, which the race already holds), so the council's figure is not the certified one there.
    for date, eid, codes in elections:
        yy = date[2:4]
        rows = defaultdict(int)
        for code in codes:
            text = get(f"https://ted.capitol.texas.gov/api/Offices/{eid}/{code}/vtd", f"TX_20{yy}_{code}.csv").decode("utf-8-sig")
            for r in csv.DictReader(io.StringIO(text)):
                fips = "48" + r["CNTYVTD"][:3]
                for col, v in r.items():
                    m = re.match(rf"^(.+)([A-Z])_{yy}G_", col)   # HegarR_22G_Comptroller: surname, party letter
                    if m and v:
                        rows[(offices[code], fips, m.group(1), m.group(2))] += int(float(v))
        write("TX", date, rows)


def alabama():
    for date, url, cache in (("2018-11-06", "https://www.sos.alabama.gov/sites/default/files/election-data/2018-11/2018-Official-General-Precinct-Results.zip", "AL_2018_precinct.zip"),
                             ("2022-11-08", "https://www.sos.alabama.gov/sites/default/files/election-data/2022-11/2022%20General%20Precinct%20Level%20Results.zip", "AL_2022_precinct.zip")):
        alabama_year(date, url, cache)


def alabama_year(date, url, cache):
    import xlrd
    z = zipfile.ZipFile(io.BytesIO(get(url, cache)))
    rows = defaultdict(int)
    for name in z.namelist():
        m = re.search(rf"{date[:4]}-General-(.+)\.xls$", name)
        if not m:
            continue
        county = m.group(1).replace("_", " ").replace("StClair", "St. Clair").replace("DeKalb", "DeKalb")
        county = re.sub(r"(?<=[a-z])(?=[A-Z])", " ", county) if county not in ("DeKalb",) else county
        sh = xlrd.open_workbook(file_contents=z.read(name)).sheet_by_index(0)
        for i in range(1, sh.nrows):
            v = sh.row_values(i)
            if len(v) < 4 or not str(v[0]).strip():
                continue
            office, party, cand = (str(x).strip() for x in v[:3])
            if SKIP.match(cand) or SKIP.match(office):
                continue
            rows[(office.title(), county, cand, party)] += sum(x for x in v[3:] if isinstance(x, (int, float)))
    write("AL", date, rows)


def idaho():
    import openpyxl
    z = zipfile.ZipFile(io.BytesIO(get("https://archive.sos.idaho.gov/elections/data/results/2022/2022_General_Canvass.zip", "ID_2022_canvass.zip")))
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        wb = openpyxl.load_workbook(io.BytesIO(z.read("2022_General_Canvass/22 General Statewide - County.xlsx")), read_only=True, data_only=True)
    rows = defaultdict(int)
    for sheet in wb.sheetnames:
        if sheet in ("US Sen", "US Rep", "Gov", "State Questions"):
            continue
        grid = [list(r) for r in wb[sheet].iter_rows(values_only=True)]
        head = next((i for i, r in enumerate(grid) if r and str(r[0]).strip() in ("Precinct", "Counties", "County")), None)
        if head is None:
            continue
        names, parties = grid[head], grid[head - 1]
        # The office is spelled over two rows above the party row, starting in its first candidate's column.
        office_at = {}
        for c in range(1, len(names)):
            parts = [str(grid[r][c]).strip() for r in range(2, head - 1) if c < len(grid[r]) and grid[r][c]]
            if parts:
                office_at[c] = " ".join(parts).title()
        current = None
        cols = {}
        for c in range(1, len(names)):
            current = office_at.get(c, current)
            if names[c] and current:
                cols[c] = (current, str(names[c]).strip(), str(parties[c] or "").strip())
        for r in grid[head + 1:]:
            if not r or not r[0] or str(r[0]).strip().upper().startswith(("TOTAL", "PERCENT")):
                continue
            for c, (office, cand, party) in cols.items():
                if isinstance(r[c], (int, float)):
                    rows[(office, str(r[0]).strip(), cand, party)] += r[c]
    write("ID", "2022-11-08", rows)


def arkansas():
    d = json.loads(get("https://results.tally-enr.com/results/arkansas/1844/FullDataFile.json", "AR_2022_full.json"))
    rows = defaultdict(int)
    offices = ("Lieutenant Governor", "Attorney General", "Secretary of State", "State Treasurer", "Auditor of State", "Commissioner of State Lands")
    # the ballot prints an incumbent's title before or after the name ("Secretary of State John Thurston")
    title = re.compile(r"^(?:Lieutenant Governor|Attorney General|Secretary of State|Treasurer of State|State Representative)\s+|\s+Commissioner of State Lands$")
    for c in d["ContestData"]:
        if c["ContestName"] not in offices:
            continue
        for unit in c["Counties"]:      # one entry per precinct, despite the name
            for p in unit.get("Precincts") or [unit]:
                for cand in p["Candidates"]:
                    rows[(c["ContestName"], unit["CountyName"].title(), title.sub("", cand["Name"]), cand.get("PartyName", ""))] += cand["TotalVotes"]
    write("AR", "2022-11-08", rows)


def georgia():
    d = json.loads(get("https://results.sos.ga.gov/cdn/results/Georgia/export-MunicipalGeneralSpecialElectionPSC11042025.json", "GA_2025_psc.json"))
    rows = defaultdict(int)
    for county in d["localResults"]:
        for item in county["ballotItems"]:
            m = re.match(r"PSC - District (\d)", item["name"])
            if not m:
                continue
            for o in item["ballotOptions"]:
                name = re.sub(r"\s*\((?:I|Rep|Dem|Lib|Ind)\)", "", o["name"]).strip()
                rows[(f"Public Service Commission District {m.group(1)}", re.sub(r"\s+County$", "", county["name"]), name, o.get("politicalParty", ""))] += o["voteCount"]
    write("GA", "2025-11-04", rows)


def massachusetts():
    spec = importlib.util.spec_from_file_location("adapters_direct", ROOT / "scripts" / "results_2026" / "adapters_direct.py")
    mod = importlib.util.module_from_spec(spec)
    sys.path.insert(0, str(ROOT / "scripts" / "results_2026"))
    spec.loader.exec_module(mod)
    town_county = {re.sub(r"[^a-z]", "", t.lower()): c for c, towns in mod.MA_COUNTY.items() for t in towns.split("|")}
    rows, missing = defaultdict(int), []
    # the contest ids of the 3 November 2026 general on electionstats.state.ma.us (its search page lists them)
    for office, eid in (("Auditor", 173521), ("Attorney General", 173520), ("Secretary of the Commonwealth", 173530), ("Treasurer", 173533)):
        text = get(f"https://electionstats.state.ma.us/elections/download/{eid}/precincts_include:0/", f"MA_2026_{office.lower().replace(' ', '_')}.csv").decode("utf-8-sig")
        grid = list(csv.reader(io.StringIO(text)))
        names, parties = grid[0], grid[1]
        for r in grid[2:]:
            if not r or not r[0] or r[0].upper() == "TOTALS":
                continue
            county = town_county.get(re.sub(r"[^a-z]", "", r[0].lower()))
            if not county:
                missing.append(r[0]); continue
            for c in range(3, len(names)):
                if names[c] in ("Blanks", "Total Votes Cast") or not names[c]:
                    continue
                rows[(office, county, names[c], parties[c] if c < len(parties) else "")] += int((r[c] or "0").replace(",", ""))
    if missing:
        print("  MA towns with no county:", missing)
    write("MA", "2026-11-03", rows)


def connecticut():
    """Secretary of the State results site (ctemspublic.tgstg.net), the final data files of the 3 November 2026
    election: Lookupdata.json (offices, towns, counties, candidates, parties) and Electiondata.json (votes by
    town). A candidate on two party lines has a line per party: the lines are added under the name, with the
    major party where one of them is. Towns are summed to counties."""
    base = "https://ctemspublic.tgstg.net/ng-app/data/election/108/"
    ver = json.loads(get(base + "Version.json", "CT_2026_version.json").decode("utf-8-sig"))["Version"]
    look = json.loads(get(f"{base}{ver}/Lookupdata.json", f"CT_2026_lookup_{ver}.json").decode("utf-8-sig"))
    data = json.loads(get(f"{base}{ver}/Electiondata.json", f"CT_2026_data_{ver}.json").decode("utf-8-sig"))
    if data["election"]["T"] != "169 of 169":
        raise SystemExit(f"CT: {data['election']['T']} towns reported")
    want = {"Secretary of the State", "Treasurer", "Comptroller", "Attorney General"}
    offices = {o["ID"]: o["NM"] for o in (list(x.values())[0] for x in look["officeList"]) if o["OT"] == "SW" and o["NM"] in want}
    county = {t["TownID"]: look["counties"][t["CountyID"]] for t in look["countyTowns"]}
    votes, parties = defaultdict(int), defaultdict(set)
    for town, by_office in data["townVotes"].items():
        for oid, lines in by_office.items():
            if oid not in offices:
                continue
            for line in lines:
                for cid, v in line.items():
                    cand = look["candidateIds"][cid]
                    votes[(offices[oid], county[town], cand["NM"])] += int(v["V"].replace(",", "") or 0)
                    parties[(offices[oid], cand["NM"])].add(look["partyIds"].get(cand["P"], {}).get("CD", ""))
    major = lambda ps: "DEM" if "D" in ps else "REP" if "R" in ps else sorted(ps)[0] if ps else ""
    write("CT", "2026-11-03", {(o, c, n, major(parties[(o, n)])): v for (o, c, n), v in votes.items()})


def oklahoma():
    f = ROOT / "data-entry" / "precincts" / "raw" / "medsl" / "2024" / "2024-ok-precinct-general.tab"
    by = defaultdict(lambda: defaultdict(int))   # (fips, cand, party) -> mode -> votes
    with open(f, newline="", encoding="latin-1") as fh:
        first = fh.readline(); fh.seek(0)
        for r in csv.DictReader(fh, delimiter="\t" if "\t" in first else ","):
            if r["office"].upper() == "CORPORATION COMMISSIONER" and r["stage"].upper() == "GEN":
                by[(r["county_fips"].zfill(5), r["candidate"].title(), r["party_simplified"])][r["mode"].upper()] += int(float(r["votes"] or 0))
    rows = {("Corporation Commissioner", fips, cand, party): (m["TOTAL"] if "TOTAL" in m else sum(m.values())) for (fips, cand, party), m in by.items()}
    write("OK", "2024-11-05", rows)


PDFKIT_JS = """ObjC.import('PDFKit'); ObjC.import('Foundation');
function run(argv) {
  const doc = $.PDFDocument.alloc.initWithURL($.NSURL.fileURLWithPath(argv[0]));
  let out = '';
  for (let i = 0; i < doc.pageCount; i++) out += '\\n=== PAGE ' + (i + 1) + ' ===\\n' + ObjC.unwrap(doc.pageAtIndex(i).string);
  $.NSString.alloc.initWithUTF8String(out).writeToFileAtomicallyEncodingError(argv[1], true, $.NSUTF8StringEncoding, null);
}"""


def pdf_text(pdf: Path) -> str:
    """A PDF's text, page by page, through macOS PDFKit (poppler cannot read Kentucky's file)."""
    import subprocess
    txt = pdf.with_suffix(".txt")
    if not txt.exists():
        js = SRC / "pdftext.js"
        js.write_text(PDFKIT_JS)
        subprocess.run(["osascript", "-l", "JavaScript", str(js), str(pdf), str(txt)], check=True)
    return txt.read_text()


def kentucky():
    get("https://elect.ky.gov/results/2020-2029/Documents/Certification%20of%20Election%20Results%20for%202023%20General%20Election%20Final.pdf", "KY_2023_certification.pdf")
    text = pdf_text(SRC / "KY_2023_certification.pdf")
    rows = defaultdict(int)
    office, names, parties = None, [], []
    lines = text.splitlines()
    i = 0
    while i < len(lines):
        ln = lines[i].strip()
        if ln == "For the office of":
            office = lines[i + 1].strip(); names = []; i += 2; continue
        if office and re.search(r"Party|Write-In", ln) and not re.match(r"^[A-Z][a-z]+ [\d,]", ln):
            # the party line, then each candidate as a given-name line and a SURNAME line, down to the first county
            parties = re.findall(r"[A-Z][a-z]+ Party|Write-In", ln)
            head, j = [], i + 1
            while j < len(lines) and not re.match(r"^[A-Za-z .'-]+ [\d,]+( [\d,]+)*$", lines[j].strip()):
                head.append(lines[j].strip()); j += 1
            names = [" ".join(head[k:k + 2]).title() for k in range(0, len(head) - len(head) % 2, 2)]
            i = j; continue
        m = re.match(r"^([A-Za-z .'-]+?) ([\d,]+(?: [\d,]+)*)$", ln)
        if office and names and m and not m.group(1).lower().startswith(("total", "page")):
            vals = [int(v.replace(",", "")) for v in m.group(2).split()]
            for k, v in enumerate(vals):
                cand = names[k] if k < len(names) else "Write-in"
                rows[(office, m.group(1).strip(), cand, parties[k].replace(" Party", "") if k < len(parties) else "")] += v
        i += 1
    write("KY", "2023-11-07", rows)


def oklahoma_2022_primary():
    """The State Election Board's county export for June 28 2022. Its site refuses scripted requests, so the
    file is downloaded by hand (results.okelections.us/OKER/?elecDate=20220628, export tab, "County Results
    csv") and kept as src/OK_20220628_CountyResults.csv."""
    f = SRC / "OK_20220628_CountyResults.csv"
    if not f.exists():
        print("OK 2022-06-28: src/OK_20220628_CountyResults.csv is missing (browser download)"); return
    rows = defaultdict(int)
    with open(f, newline="", encoding="utf-8-sig") as fh:
        for r in csv.DictReader(fh):
            # The Republican primary settled the office: no one from another party filed.
            if r["race_description"] == "FOR STATE AUDITOR AND INSPECTOR" and r["race_party"] == "REP":
                rows[("State Auditor and Inspector", r["county"].title(), r["cand_name"].title(), r["cand_party"])] += int(r["cand_tot_votes"] or 0)
    write("OK", "2022-06-28", rows)


READERS = {"OK22": oklahoma_2022_primary, "KY": kentucky, "TX": texas, "AL": alabama, "ID": idaho, "AR": arkansas, "GA": georgia, "MA": massachusetts, "CT": connecticut, "OK": oklahoma}

if __name__ == "__main__":
    for st in (sys.argv[1:] or READERS):
        try:
            READERS[st]()
        except Exception as e:  # noqa: BLE001
            print(f"{st}: FAILED {type(e).__name__}: {e}")
