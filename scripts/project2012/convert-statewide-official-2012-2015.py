#!/usr/bin/env python3
"""Project 2012: county returns for down-ballot statewide races, from the states' own certified reports.

Reads the files kept in data-entry/statewide/raw/state_sources/ (gitignored like the rest of raw/; the URLs are
below) and writes data-entry/statewide/raw/state_files/{ST}_{date}.csv (office, county, candidate, party, votes),
the layout build-statewide-2012-2015.py reads as its "state" source. Every office written here is checked against
the researched canvass before it is written: its column sums must equal the state's certified total for each
named candidate (within 0.1%), or the office is skipped and the run says why.

  MD 2014  Attorney General, Comptroller: the State Board's detail pages, one HTML table per contest
           elections.maryland.gov/elections/archive/2014/results/general/gen_detail_results_2014_2_BOT006-.html (AG),
           ..._BOT005-.html (Comptroller)
  UT 2012  Attorney General, Auditor, Treasurer; 2014 Attorney General (special): the Lieutenant Governor's
           canvass workbooks, sheet "Constitutional"
           vote.utah.gov/wp-content/uploads/2023/09/2012-General-Canvass-Report.xls, .../2014-General-Canvass-Report-1.xlsx
  ID 2014  State Controller: canvass.sos.idaho.gov/eng/contests/download/7387/show_granularity_dt_id:3/.csv
  CO 2012  CU Regent at large: co.elstats.civera.com/api/download_contest/5018_table.csv?split_party=false&division_type=3
  CT 2014  Secretary of the State, Treasurer, Comptroller, Attorney General by town, fusion lines merged into the
           candidate, summed to counties: ct.elstats.civera.com/api/download_contest/{5936..5939}_table.csv?split_party=false&division_type=1
  SD 2012  Public Utilities Commissioner (both seats): sdsos.gov/elections-voting/assets/Archive/2012%20Assets/
           2012generalelectionstatewidecandidatesbycounty.pdf (text layer)
  AL 2012  PSC President: sos.alabama.gov/sites/default/files/election-data/2017-06/eapsc1986-2012.xls, sheet "Gen.12"
  MA 2014  Secretary of the Commonwealth by town: electionstats.state.ma.us/elections/download/126088/precincts_include:0/
  MS 2015  Treasurer, Agriculture and Commerce, Insurance: sos.ms.gov/elections/electionresults/2015General/certified%20results/
           2015%20General%20Election%20Official%20Statewide%20Recapitulation.pdf (text layer), with the amended counts below
  AL 2014  every statewide office: the certified canvass, sos.alabama.gov/sites/default/files/voter-pdfs/2014/
           2014GeneralResults-WithWriteIn.pdf (a scan with a text layer; thousands separators come out as "1, 190")

  python3 scripts/project2012/convert-statewide-official-2012-2015.py
"""
import csv
import difflib
import re
import subprocess
from collections import defaultdict
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "data-entry" / "statewide" / "raw" / "state_sources"
OUT = ROOT / "data-entry" / "statewide" / "raw" / "state_files"
RESEARCH = ROOT / "data-entry" / "statewide" / "research_votes_2012_2015.csv"
NUM = re.compile(r"\d{1,3}(?:, ?\d{3})+|\d+")


def num(s) -> int:
    s = str(s).strip().replace(",", "").replace(" ", "")
    s = re.sub(r"\s*\(.*\)$", "", s)
    try:  # "NR" (not reported) and blanks are 0
        return int(float(s))
    except ValueError:
        return 0


def research():
    out = defaultdict(dict)
    for r in csv.DictReader(open(RESEARCH, newline="")):
        for who, col in (("winner", "winner_votes"), ("runner_up", "runner_up_votes")):
            if r[who] and r[col]:
                out[(r["state"], r["date"])][r[who]] = int(r[col])
    return out


def surname(name: str) -> str:
    name = re.sub(r"\s*\((?:[A-Z]{1,4}|write-in)\)\s*$", "", name, flags=re.I).strip()
    name = re.sub(r",?\s+(Jr\.?|Sr\.?|III|II|IV)$", "", name)
    return re.sub(r"[^a-z]", "", name.split()[-1].lower()) if name.split() else ""


def check(st: str, date: str, office: str, rows: list[tuple], truth: dict) -> bool:
    """rows: (county, candidate, party, votes). True when every researched candidate the office names sums to
    the researched count (within 0.1%)."""
    tot = defaultdict(int)
    for _c, cand, _p, v in rows:
        tot[surname(cand)] += v
    hits = [(n, want, tot.get(surname(n), 0)) for n, want in truth.items() if surname(n) in tot]
    if not hits:
        print(f"  {st} {date} {office}: no researched candidate in the file; skipped")
        return False
    bad = [(n, want, got) for n, want, got in hits if abs(got - want) > max(2, 0.001 * want)]
    for n, want, got in hits:
        print(f"  {st} {date} {office}: {n} {got:,} vs canvass {want:,}{'  OFF' if (n, want, got) in bad else ''}")
    return not bad


# ── readers: each returns {office: [(county, candidate, party, votes), ...]} ───────────────────────────────

def maryland():
    out = {}
    for office, f in (("Attorney General", "md/ag.html"), ("Comptroller", "md/comptroller.html")):
        t = pd.read_html(SRC / f)[0]
        rows = []
        for _, r in t.iterrows():
            county = str(r.iloc[0]).strip()
            if not county or county.lower().startswith("total"):
                continue
            for col in t.columns[1:]:
                name, _, party = re.sub(r"\s{2,}", "|", str(col).strip()).partition("|")
                rows.append((county, name.strip(), party.strip(), num(r[col])))
        out[office] = rows
    return {"2014-11-04": out}


def utah():
    res = {}
    for date, f in (("2012-11-06", "ut_2012.xls"), ("2014-11-04", "ut_2014.xlsx")):
        x = pd.read_excel(SRC / f, sheet_name="Constitutional", header=None)
        offices = x.iloc[0].ffill()
        cands = x.iloc[1]
        out = defaultdict(list)
        for i in range(2, len(x)):
            county = str(x.iat[i, 0]).strip()
            if not county or county == "nan" or county.upper().startswith("TOTAL"):
                if county.upper().startswith("TOTAL"):
                    break
                continue
            for j in range(1, x.shape[1]):
                office, cand = str(offices.iat[j]), str(cands.iat[j])
                if office in ("nan", "2014 General Election") or cand == "nan" or not re.search(r"\(", cand):
                    continue
                m = re.match(r"(.+?)\s*\(([^)]+)\)", cand)
                out[office.strip()].append((county, m.group(1).strip(), m.group(2).strip(), num(x.iat[i, j])))
        res[date] = {k: v for k, v in out.items() if re.search(r"attorney|auditor|treasurer", k, re.I)}
    return res


def idaho():
    rows = []
    with open(SRC / "id_2014_controller.csv", newline="") as fh:
        rd = csv.reader(fh)
        head = next(rd)
        for r in rd:
            if not r or r[0].strip().lower().startswith("total"):
                continue
            name, _, party = head[1].partition("\n")
            rows.append((r[0].strip(), name.strip(), party.strip(), num(r[1])))
    return {"2014-11-04": {"State Controller": rows}}


def colorado():
    rows = []
    with open(SRC / "co_2012_regent.csv", newline="") as fh:
        rd = list(csv.reader(fh))
    names, parties = rd[0], rd[1]
    for r in rd[2:]:
        if len(r) < 5 or r[0] != "County":
            continue
        for j in range(4, len(names)):
            if names[j] and not names[j].startswith("Total"):
                rows.append((r[1].strip(), names[j].strip(), parties[j].strip(), num(r[j])))
    return {"2012-11-06": {"Regent of the University of Colorado (at-large seat)": rows}}


def connecticut():
    towns = {re.sub(r"[^a-z]", "", r["town"].lower()): r["county_fips"] for r in csv.DictReader(open(ROOT / "data-entry" / "county_sg_2012_2015" / "new_england_towns.csv")) if r["state"] == "CT"}
    out = {}
    for cid, office in ((5936, "Secretary of the State"), (5937, "State Treasurer"), (5938, "State Comptroller"), (5939, "Attorney General")):
        with open(SRC / "ct" / f"{cid}.csv", newline="") as fh:
            rd = list(csv.reader(fh))
        names, parties = rd[0], rd[1]
        acc = defaultdict(int)
        missing = set()
        for r in rd[2:]:
            if len(r) < 5 or r[0] != "City/Town":
                continue
            fips = towns.get(re.sub(r"[^a-z]", "", r[1].lower()))
            if not fips:
                missing.add(r[1])
                continue
            for j in range(4, len(names)):
                if names[j] and not names[j].startswith("Total"):
                    acc[(fips, names[j].strip(), parties[j].strip())] += num(r[j])
        if missing:
            print(f"  CT {office}: towns with no county: {sorted(missing)}")
        out[office] = [(f, n, p, v) for (f, n, p), v in acc.items()]
    return {"2014-11-04": out}


def south_dakota():
    txt = subprocess.run(["pdftotext", "-layout", str(SRC / "sd_2012.pdf"), "-"], capture_output=True, text=True).stdout
    out = {}
    blocks = re.split(r"\n(?=[^\n]*\(South Dakota\)\s*\n)", txt)
    seat = 0
    for b in blocks:
        if not b.lstrip().startswith("Public Utilities Commissioner"):
            continue
        seat += 1
        lines = b.splitlines()
        hi = next(i for i, l in enumerate(lines) if l.startswith("County"))
        names = [n.strip() for n in re.split(r"\s{2,}", lines[hi].strip())[1:] if n.strip() != "TOTALS"]
        rows = []
        for l in lines[hi + 1:]:
            m = re.match(r"^([A-Za-z][A-Za-z .]+?)\s{2,}([\d\s]+)$", l.rstrip())
            if not m or m.group(1).strip().upper().startswith("TOTAL"):
                continue
            vals = m.group(2).split()
            for n, v in zip(names, vals):
                rows.append((m.group(1).strip(), n, "", int(v)))
        out[f"Public Utilities Commissioner ({names[0]})"] = rows
    return {"2012-11-06": out}


def alabama_2012():
    x = pd.read_excel(SRC / "al_psc_1986_2012.xls", sheet_name="Gen.12", header=None)
    names = [("Lucy Baxley", "D"), ("Twinkle Andress Cavanaugh", "R"), ("Write-In", "")]
    rows = []
    for i in range(3, len(x)):
        county = str(x.iat[i, 0]).strip()
        if county.lower().startswith("total") or county == "nan":
            continue
        for j, (n, p) in enumerate(names, start=1):
            rows.append((county, n, p, num(x.iat[i, j])))
    return {"2012-11-06": {"Public Service Commission President": rows}}


AL14_PAGES = [  # (pages, 1-based, of the certified PDF), columns left to right
    ((2, 3), [("Governor", "Parker Griffith", "D"), ("Governor", "Robert Bentley", "R"), ("Governor", "Write-In", ""),
              ("Lieutenant Governor", "James C. Fields", "D"), ("Lieutenant Governor", "Kay Ivey", "R"), ("Lieutenant Governor", "Write-In", ""),
              ("U.S. Senate", "Jeff Sessions", "R"), ("U.S. Senate", "Write-In", ""),
              ("Attorney General", "Joe Hubbard", "D"), ("Attorney General", "Luther Strange", "R"), ("Attorney General", "Write-In", "")]),
    ((6, 7), [("Court of Criminal Appeals, Place 2", "Kellum", "R"), ("Court of Criminal Appeals, Place 2", "Write-In", ""),
              ("Secretary of State", "Lula Albert-Kaigler", "D"), ("Secretary of State", "John Merrill", "R"), ("Secretary of State", "Write-In", ""),
              ("State Treasurer", "Young Boozer", "R"), ("State Treasurer", "Write-In", "")]),
    ((8, 9), [("State Auditor", "Miranda Joseph", "D"), ("State Auditor", "Jim Zeigler", "R"), ("State Auditor", "Write-In", ""),
              ("Commissioner of Agriculture and Industries", "Doug Smith", "D"), ("Commissioner of Agriculture and Industries", "John McMillan", "R"),
              ("Commissioner of Agriculture and Industries", "Write-In", "")]),
    ((10, 11), [("Public Service Commission Place 1", "Jeremy Oden", "R"), ("Public Service Commission Place 1", "Write-In", ""),
                ("Public Service Commission Place 2", "Chip Beeker", "R"), ("Public Service Commission Place 2", "Write-In", "")]),
]


# Rows the scan's text layer lays out down the page instead of across (Jackson on pages 3 and 11; Autauga, Baldwin
# and Barbour at the top of page 6), or with a figure missing (Clarke, page 2: the governor write-in, not used).
# Transcribed from the same text layer; the column sums of each office then equal the certified totals.
AL14_FIX = {
    (2, 3): {"Jackson": [3234, 8258, 34, 3246, 7885, 10, 8413, 179, 4005, 7212, 25],
             "Clarke": [3530, 5000, 0, 3398, 4945, 1, 5083, 80, 3808, 4587, 2]},
    (6, 7): {"Autauga": [9667, 105, 2912, 9853, 15, 9868, 101],
             "Baldwin": [37239, 368, 7816, 37301, 44, 37680, 383],
             "Barbour": [3122, 70, 3400, 3164, 10, 3207, 70]},
    (10, 11): {"Jackson": [7455, 101, 7443, 105]},
}


def alabama_2014():
    counties = [r["county_name"] for r in csv.DictReader(open(ROOT / "data-entry" / "county_governor_results_2014.csv")) if r["state"] == "AL"]
    txt = subprocess.run(["pdftotext", "-layout", "-f", "1", "-l", "12", str(SRC / "al_2014_general.pdf"), "-"], capture_output=True, text=True).stdout
    pages = txt.split("\f")
    out = defaultdict(list)
    for pnums, cols in AL14_PAGES:
        seen = set()
        for p in pnums:
            for line in pages[p - 1].splitlines():
                m = re.match(r"^\s*([A-Z][A-Za-z. ]+?)\s{2,}(.*)$", line)
                if not m:
                    continue
                hit = difflib.get_close_matches(m.group(1).strip().replace("St ", "St. "), counties, n=1, cutoff=0.75)
                if not hit:
                    continue
                vals = [int(v.replace(",", "").replace(" ", "")) for v in NUM.findall(re.sub(r"[^\d, ]", " ", m.group(2)))]
                if len(vals) != len(cols):
                    print(f"  AL 2014 page {p} {hit[0]}: {len(vals)} figures, {len(cols)} expected: {m.group(2).strip()[:90]}")
                    continue
                seen.add(hit[0])
                for (office, cand, party), v in zip(cols, vals):
                    out[office].append((hit[0], cand, party, v))
        for county, vals in AL14_FIX.get(pnums, {}).items():
            if county not in seen:
                seen.add(county)
                for (office, cand, party), v in zip(cols, vals):
                    out[office].append((county, cand, party, v))
        if len(seen) != 67:
            print(f"  AL 2014 pages {pnums}: {len(seen)} of 67 counties read; missing {sorted(set(counties) - seen)}")
    return {"2014-11-04": dict(out)}


def massachusetts():
    """Secretary of the Commonwealth 2014 by town (electionstats), summed to counties."""
    key = lambda t: re.sub(r"[^a-z]", "", re.sub(r"\s+Town$", "", re.sub(r"^([ENSW])\. ", lambda m: {"E": "East ", "N": "North ", "S": "South ", "W": "West "}[m.group(1)], t)).lower())
    towns = {key(r["town"]): r["county_fips"] for r in csv.DictReader(open(ROOT / "data-entry" / "county_sg_2012_2015" / "new_england_towns.csv")) if r["state"] == "MA"}
    with open(SRC / "ma" / "soc2014.csv", newline="") as fh:
        rd = list(csv.reader(fh))
    names, parties = rd[0], rd[1] + [""] * len(rd[0])
    acc, missing = defaultdict(int), set()
    for r in rd[2:]:
        if not r or r[0] in ("", "TOTALS"):
            continue
        fips = towns.get(key(r[0]))
        if not fips:
            missing.add(r[0])
            continue
        for j in range(3, len(names)):
            if names[j] and names[j] not in ("Blanks", "Total Votes Cast"):
                acc[(fips, names[j].strip(), parties[j].strip())] += num(r[j])
    if missing:
        print(f"  MA: towns with no county: {sorted(missing)}")
    return {"2014-11-04": {"Secretary of the Commonwealth": [(f, n, p, v) for (f, n, p), v in acc.items()]}}


MS_PARTY = r"(Republican|Democrat|Reform|Libertarian|Constitution|Green|Independent)"
# The recap predates the Amended Official Tabulation (certified 2016-02-14; sos.ms.gov/elections/electionresults/
# 2015General/certified%20results/Amended%20Statewide%20Certification.pdf, a scan, read by hand). These cells changed;
# with them every candidate's sum equals the certified statewide count.
MS_FIX = {
    "Hinds": {"Lynn Fitch": 31565, "Viola V. McFarland": 17467, "Addie Lee Green": 33871, "Cindy Hyde-Smith": 21832, "Cathy L. Toole": 1062, "Mike Chaney": 41092},
    "Simpson": {"Lynn Fitch": 6053, "Viola V. McFarland": 1176, "Addie Lee Green": 2228, "Cindy Hyde-Smith": 5455, "Cathy L. Toole": 102, "Mike Chaney": 6707},
    "Harrison": {"Viola V. McFarland": 5250, "Addie Lee Green": 8754, "Mike Chaney": 25197},
    "Holmes": {"Addie Lee Green": 3665, "Cindy Hyde-Smith": 1142, "Mike Chaney": 3101},
    "Jefferson": {"Addie Lee Green": 2172, "Mike Chaney": 1793},
    "Lee": {"Addie Lee Green": 5354, "Cindy Hyde-Smith": 12952, "Cathy L. Toole": 333, "Mike Chaney": 15237},
}


def mississippi_2015():
    """The Secretary of State's Official Statewide Recapitulation (Dec 4 2015), pdftotext -layout. Each page
    carries 11 counties whose rotated names come out scrambled, so the columns are the page's names in
    alphabetical order (checked against the site's governor county file: 80 of 82 counties equal). The first
    eight pages run Adams..Yazoo + TOTAL for the first offices and end on the State Treasurer heading; its rows
    open the matching page of the second pass."""
    txt = subprocess.run(["pdftotext", "-layout", str(SRC / "ms_2015_recap.pdf"), "-"], capture_output=True, text=True).stdout
    pages = re.split(r"Statewide Election Management System\s+Page : \d+", txt)
    out, office, cont, pend = defaultdict(list), None, False, {}
    for k, pg in enumerate(pages[1:17]):
        office, since = (pend.get(k % 8) if k >= 8 else None), 0
        lines = pg.splitlines()
        start = next(i for i, l in enumerate(lines) if "day of November" in l)
        end = next(i for i, l in enumerate(lines) if i > start and (re.search(r"State Of Mississippi-|\s" + MS_PARTY + r"\s", l)))
        names = [l.strip() for l in lines[start + 1:end] if l.strip()]
        cols = sorted((n for n in names if n != "TOTAL"), key=str.lower) + (["TOTAL"] if "TOTAL" in names else [])
        for l in lines[end:]:
            m = re.match(r"\s*State Of Mississippi-(.*\S)\s*$", l)
            if m:
                office, cont, since = m.group(1), m.group(1).endswith(" Of"), 0
                continue
            if cont and l.strip():
                office, cont = office + " " + l.strip(), False
                continue
            if re.match(r"\s*(Public Service|Transportation) Commissioner", l):
                office = None
                continue
            m = re.match(r"^(\S.*?)\s{2,}" + MS_PARTY + r"\s+(.*)$", l)
            if m and office:
                vals = m.group(3).split()
                if len(vals) != len(cols):
                    raise SystemExit(f"MS {office} {m.group(1)}: {len(vals)} values for {len(cols)} columns")
                since += 1
                for c, v in zip(cols, vals):
                    if c != "TOTAL":
                        c = "Jefferson Davis" if c == "Jeff Davis" else c
                        out[office].append((c, m.group(1).strip(), m.group(2), MS_FIX.get(c, {}).get(m.group(1).strip(), 0 if v == "X" else int(v))))
        if k < 8 and office and since == 0:
            pend[k] = office
    keep = {"State Treasurer": "Treasurer", "Commissioner Of Agriculture & Commerce": "Commissioner of Agriculture and Commerce", "Commissioner Of Insurance": "Commissioner of Insurance"}
    return {"2015-11-03": {keep[o]: rows for o, rows in out.items() if o in keep}}


JOBS = [("MD", maryland), ("UT", utah), ("ID", idaho), ("CO", colorado), ("CT", connecticut), ("SD", south_dakota), ("AL", alabama_2012), ("AL", alabama_2014), ("MA", massachusetts), ("MS", mississippi_2015)]


def main() -> None:
    truth = research()
    for st, fn in JOBS:
        for date, offices in fn().items():
            keep = []
            for office, rows in offices.items():
                if check(st, date, office, rows, truth.get((st, date), {})):
                    keep += [(office, c, n, p, v) for c, n, p, v in rows]
            if not keep:
                continue
            path = OUT / f"{st}_{date}.csv"
            old = []
            if path.exists():  # another converter's offices for the same day stay
                done = {k[0] for k in keep}
                old = [r for r in csv.DictReader(open(path, newline="")) if r["office"] not in done]
            with open(path, "w", newline="") as fh:
                w = csv.writer(fh)
                w.writerow(["office", "county", "candidate", "party", "votes"])
                for r in old:
                    w.writerow([r["office"], r["county"], r["candidate"], r["party"], r["votes"]])
                for r in keep:
                    w.writerow(r)
            print(f"{st} {date}: {len({k[0] for k in keep})} offices written to {path.name}")


if __name__ == "__main__":
    main()
