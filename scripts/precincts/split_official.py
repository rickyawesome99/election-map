#!/usr/bin/env python3
"""Official state precinct files → the per-state layout the MEDSL builder reads.

For contests no national collection covers. Each adapter reads the state's own publication and writes
data-entry/precincts/raw/medsl/{year}/by_state/{ST}.parquet (columns as in split_medsl.py); with
--append the rows are added to a file that already holds other offices for that state and year.

  VA 2021 2023 2025   Department of Elections statewide precinct CSV (governor, House of Delegates, Senate).
                      2021: apps.elections.virginia.gov/SBE_CSV/ELECTIONS/ELECTIONRESULTS/2021/2021 November General .csv
                      2023, 2025: enr.elections.virginia.gov "Election Results" report (blob name from the
                      election's JSON at /results/public/api/elections/Virginia/{2023-Nov-Gen|2025-November-General})
                      → data-entry/precincts/raw/official/va/va_{year}.csv
  KS 2022             Secretary of State, Kansas House by precinct (xlsx: one long sheet + four county sheets)
                      sos.ks.gov/elections/22elec/2022-General-Election-Kansas-House-of-Representatives-Results-By-Precinct.xlsx
                      → data-entry/precincts/raw/official/ks/ks_house_2022.xlsx   (appended to MEDSL's Kansas 2022 file)
  AZ GA HI ID MN NC SC SD WA WY 2026   the official precinct rows kept by the site's 2026 results build
  ND 2026             Secretary of State results JSON (north_dakota_2026)
  OK 2026             State Election Board precinct-level export, downloaded by hand (oklahoma_2026)
  KY 2026             county recap-sheet PDFs posted by the State Board of Elections, two layouts (kentucky_2026)
  TN 2026             Secretary of State "Results by Precinct" workbook (tennessee_2026)
  AR 2026             Secretary of State results JSON, the same vendor file (arkansas_2026)
  VA 2026             the same statewide precinct CSV, U.S. Senate and U.S. House (report blob of 2026-November-General, official Dec 7)
  WV 2026             Secretary of State results site, one detail XML per county (west_virginia_2026)
  IN 2026             Election Division statewide export, every county by precinct (indiana_2026); not yet marked certified
  FL 2026             the 67 county supervisors' own results sites, fetched by fetch_florida.py (florida_2026)
  WI 2026             Elections Commission ward-by-ward workbook, one sheet per contest (wisconsin_2026)
  OH 2026             county boards' official canvass exports, one file per county (ohio_2026); no statewide file yet
  LA 2019 2023        Secretary of State results service, one JSON per race and parish (fetch_louisiana.py)

  python3 scripts/precincts/split_official.py VA 2023
"""
from __future__ import annotations

import csv
import re
import sys
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data-entry" / "precincts" / "raw"
COLS = ["county", "jurisdiction", "precinct", "office", "district", "candidate", "party", "writein", "mode", "votes"]


def write(st: str, year: int, df: pd.DataFrame, append: bool = False) -> None:
    dest = RAW / "medsl" / str(year) / "by_state"
    dest.mkdir(parents=True, exist_ok=True)
    path = dest / f"{st}.parquet"
    df = df[COLS].copy()
    df["votes"] = pd.to_numeric(df["votes"], errors="coerce").fillna(0).round().astype("int64")
    df["writein"] = df["writein"].astype(bool)
    if append and path.exists():
        old = pd.read_parquet(path)
        df = pd.concat([old[~old["office"].isin(set(df["office"]))], df], ignore_index=True)
    df.to_parquet(path, index=False)
    print(st, year, len(df), df["office"].value_counts().to_dict())


def virginia(year: int) -> None:
    d = pd.read_csv(RAW / "official" / "va" / f"va_{year}.csv", dtype=str, na_filter=False, encoding="cp1252" if year == 2026 else None)
    title = d["OfficeTitle"].str.upper()
    office = pd.Series("", index=d.index)
    office[title == "GOVERNOR"] = "GOV"
    office[title.str.contains("HOUSE OF DELEGATES")] = "SLDL"
    office[title.str.contains("SENATE OF VIRGINIA")] = "SLDU"
    office[title == "MEMBER, UNITED STATES SENATE"] = "USS"
    if year == 2026:   # a House of Delegates special rode along on the federal ballot: specials are left out
        office[office.isin(["SLDL", "SLDU"])] = ""
    office[title.str.startswith("MEMBER, HOUSE OF REPRESENTATIVES")] = "USH"
    d = d[office != ""].copy()
    office = office[d.index]
    name = d["CandidateName"] if "CandidateName" in d.columns else (d["FirstName"] + " " + d["MiddleName"] + " " + d["LastName"] + " " + d["Suffix"]).str.replace(r"\s+", " ", regex=True)
    wi = name.str.upper().str.strip().eq("WRITE IN VOTES") if year == 2026 else d["WriteInVote"].isin(["1", "True", "true"])
    write("VA", year, pd.DataFrame({
        "county": "51" + d["LocalityCode"].str.zfill(3), "jurisdiction": d["LocalityName"].str.upper(), "precinct": d["PrecinctName"].str.strip(), "office": office,
        "district": [(x.strip().lstrip("0") if o == "USH" else x.strip()) if o not in ("GOV", "USS") else "" for x, o in zip(d["DistrictName"], office)], "candidate": name.str.upper().str.strip(),
        # 2026: a "WRITE IN VOTES" line leaves TOTAL_VOTES blank and carries its count in WriteInVote.
        "party": d["Party"].str.upper().str.strip(), "writein": wi, "mode": "TOTAL", "votes": d["WriteInVote"].where(wi, d["TOTAL_VOTES"]) if year == 2026 else d["TOTAL_VOTES"],
    }))


def kansas_house_2022() -> None:
    import csv
    code = {}
    with open(ROOT / "data" / "county_presidential_results_2008_2024.csv", newline="") as f:
        for r in csv.DictReader(f):
            if r["state"] == "KS":
                code[re.sub(r"[^a-z]", "", r["county_name"].lower().replace(" county", ""))] = r["county_id"].zfill(5)
    path = RAW / "official" / "ks" / "ks_house_2022.xlsx"
    rows = []
    long = pd.read_excel(path, sheet_name="KSHouse", dtype=str).fillna("")
    for c, p, race, cand, party, v in zip(long["County"], long["Precinct"], long["Race"], long["Candidate"], long["Party"], long["Votes"]):
        m = re.search(r"(\d+)\s*$", race)
        if m and cand:
            last_first = [x.strip() for x in cand.split(",", 1)]
            rows.append((c, p, m.group(1), " ".join(reversed(last_first)), party, v))
    # County sheets: row 1 = district per column, row 2 = candidate, then one row per precinct.
    for sheet in ("JOHNSON", "SEDGWICK", "SHAWNEE", "WYANDOTTE"):
        w = pd.read_excel(path, sheet_name=sheet, header=None, dtype=str).fillna("")
        hdr, cands = list(w.iloc[0]), list(w.iloc[1])
        name_col = next((i for i, x in enumerate(hdr) if "NAME" in str(x).upper()), next((i for i, x in enumerate(cands) if "NAME" in str(x).upper()), 0))
        dist = ""
        for j in range(len(hdr)):
            m = re.search(r"(\d+)(?:ST|ND|RD|TH)?\s+DISTRICT", str(hdr[j]).upper())
            if m:
                dist = m.group(1)
            cand = str(cands[j]).strip()
            if not dist or not cand or j <= name_col or cand.upper() in ("VTD", "PRECINCT NAME", "PRECINCT CODE", "PRECINCT"):
                continue
            pm = re.match(r"^(REP|DEM|LIB)\s+(.*)$", cand)
            party, nm = ({"REP": "Republican", "DEM": "Democratic", "LIB": "Libertarian"}[pm.group(1)], pm.group(2)) if pm else ("", cand)
            for i in range(2, len(w)):
                v = str(w.iat[i, j]).strip()
                if v not in ("", "0", "0.0") and str(w.iat[i, name_col]).strip() and "TOTAL" not in str(w.iat[i, name_col]).upper():
                    rows.append((sheet.title(), str(w.iat[i, name_col]).strip(), dist, nm, party, v))
    d = pd.DataFrame(rows, columns=["county", "precinct", "district", "candidate", "party", "votes"])
    write("KS", 2022, pd.DataFrame({
        "county": d["county"].str.lower().str.replace(r"[^a-z]", "", regex=True).map(code).fillna(""), "jurisdiction": d["county"].str.upper(), "precinct": d["precinct"],
        "office": "SLDL", "district": d["district"], "candidate": d["candidate"].str.upper(), "party": d["party"].str.upper(),
        "writein": d["candidate"].str.contains("write", case=False), "mode": "TOTAL", "votes": d["votes"],
    }), append=True)


def washington_names(d: pd.DataFrame) -> pd.Series:
    """Washington's map precincts are named by county code and precinct number ("KI00001927"); each county
    prints its precincts its own way ("SEA 37-1927", "31-705", "001  CP3", "PORT ANGELES 101"). Per county,
    the number in the printed name that most often is a map precinct's number - the last number, the first,
    or all the digits run together - is taken as the precinct number, and the line gets the map's name. A
    county is renamed only when that reading places at least 80% of its precincts, each on its own map
    precinct; the rest keep their printed names (Snohomish, Cowlitz and Lewis, whose printed names carry no
    usable number)."""
    import json
    anchor: dict[str, dict[int, str]] = {}
    with open(ROOT / "data-entry" / "precincts" / "anchor" / "WA.geojsonl") as fh:
        for line in fh:
            p = json.loads(line)["properties"]
            m = re.search(r"\d+$", p["name"])
            if m:
                anchor.setdefault(p["county"], {})[int(m.group())] = p["name"]
    readings = {
        "last": lambda n: int(m[-1]) if (m := re.findall(r"\d+", n)) else None,
        "first": lambda n: int(m[0]) if (m := re.findall(r"\d+", n)) else None,
        "digits": lambda n: int(x) if (x := re.sub(r"\D", "", n)) else None,
    }
    out = d["precinct_name"].copy()
    for county, g in d.groupby("county_fips"):
        names = sorted(set(g["precinct_name"]))
        have = anchor.get(county.zfill(5), {})
        best: dict[str, str] = {}
        for read in readings.values():
            nums = {n: read(n) for n in names}
            seen = pd.Series(list(nums.values())).value_counts()
            hit = {n: have[k] for n, k in nums.items() if k is not None and k in have and seen[k] == 1}
            if len(hit) > len(best):
                best = hit
        if len(best) >= 0.8 * len(names):
            out.loc[g.index] = g["precinct_name"].map(lambda n: best.get(n, n))
    return out


def results_2026(st: str) -> None:
    """The site's own 2026 official-results build already keeps precinct rows for the states whose election
    offices publish them (data-entry/results-2026/precincts/{ST}.csv.gz, written by `npm run results-2026`).
    Counts move until certification: re-run this after each refresh of that build."""
    d = pd.read_csv(ROOT / "data-entry" / "results-2026" / "precincts" / f"{st}.csv.gz", dtype=str, na_filter=False)
    d = d[d["special"].isin(["0", ""])]
    office = d["office"].map({"senate": "USS", "governor": "GOV", "house": "USH", "state_house": "SLDL", "state_senate": "SLDU"})
    d = d[office.notna()].copy()
    # Georgia counties differ in how they print a name: some append "(I)" for the incumbent and the party
    # in brackets ("NIKEMA WILLIAMS (I) (DEM)"), which the results build reads as an independent.
    tag = d["candidate"].str.extract(r"^(.*?)\s*(?:\(I\))?\s*\((DEM|REP)\)\s*$", flags=re.I)
    hit = tag[1].notna()
    d.loc[hit, "candidate"] = tag.loc[hit, 0]
    d.loc[hit, "party_simple"] = tag.loc[hit, 1].str.upper().str[0]
    d["candidate"] = d["candidate"].str.replace(r"\s*\(I\)\s*$", "", regex=True)
    if st in ("VT", "MA"):  # named districts: the results build folds "Addison-Rutland" to "addisonrutland"; the map build reads "ADDISON RUTLAND"
        with open(ROOT / "data-entry" / "results-2026" / "races.csv", newline="") as fh:
            name = {(r["office"], r["seat"]): re.sub(r"[\s-]+", " ", re.sub(rf"^{st} (House|Senate) ", "", r["label"])).upper()
                    for r in csv.DictReader(fh) if r["state"] == st and r["office"].startswith("state_")}
        leg = d["office"].isin(["state_house", "state_senate"])
        d.loc[leg, "seat"] = [name.get((o, x), x) for o, x in zip(d.loc[leg, "office"], d.loc[leg, "seat"])]
    if st == "WA":
        d["precinct_name"] = washington_names(d)
    keep = None
    if st == "GA":  # House 151 went to a Dec 1 runoff, which has no precinct figures: the map keeps the November vote (user, 2026-12-18)
        keep = pd.read_csv(RAW / "official" / "ga" / "hd151_november_2026.csv", dtype=str, na_filter=False)
        d = d[~((d["office"] == "state_house") & (d["seat"] == "151"))]
        office = office[d.index]
    out = pd.DataFrame({
        "county": d["county_fips"].str.zfill(5), "jurisdiction": d["county_name"].str.upper(), "precinct": d["precinct_name"].str.strip().where(d["precinct_name"].str.strip() != "", d["precinct_id"]),
        "office": office[d.index], "district": [re.sub(r"-P\d+$", "", x) if o in ("house", "state_house", "state_senate") else "" for x, o in zip(d["seat"], d["office"])],
        "candidate": d["candidate"].str.upper().str.strip(), "party": d["party_simple"].map({"D": "DEMOCRAT", "R": "REPUBLICAN", "I": "INDEPENDENT", "L": "LIBERTARIAN", "G": "GREEN"}).fillna(d["party_simple"]),
        "writein": d["candidate"].str.contains("write", case=False), "mode": "TOTAL", "votes": d["votes"],
    })
    if keep is not None:
        keep["writein"] = keep["writein"] == "True"
        out = pd.concat([out, keep[COLS]], ignore_index=True)
    write(st, 2026, out)


PARTY_WORD = {"D": "DEMOCRAT", "DEM": "DEMOCRAT", "R": "REPUBLICAN", "REP": "REPUBLICAN", "L": "LIBERTARIAN", "LIB": "LIBERTARIAN",
              "C": "CONSTITUTION", "CON": "CONSTITUTION", "IND": "INDEPENDENT", "I": "INDEPENDENT", "G": "GREEN", "NON": ""}


def north_dakota_2026() -> None:
    """Secretary of State results site, election 348 (the 2026 general; "IsOfficial": true after the Nov 18
    canvass): resultsnd.sos.nd.gov/results/north-dakota/348/FullDataFile.json → raw/official/nd/nd_2026.json.
    Contest → county (FIPS) → precinct ("094501" = county 09, LD 45, precinct 01, as in MEDSL's 2022 file).
    Absentee and early votes are already in the precincts (one vote type). The three unexpired-term House
    races (LD 20, 26, 42) are separate contests and are left out, as the site leaves out specials."""
    import json
    d = json.loads((RAW / "official" / "nd" / "nd_2026.json").read_text())
    rows = []
    for c in d["ContestData"]:
        name = c["ContestName"].strip()
        if name == "Representative in Congress":
            office, dist = "USH", "1"
        elif m := re.fullmatch(r"State (Senator|Representative) District (\d+)", name):
            office, dist = ("SLDU" if m.group(1) == "Senator" else "SLDL"), m.group(2).lstrip("0")
        else:
            continue
        for fips, county in c["Locations"].items():
            for p in county["Locations"].values():
                for ch in p["Choices"] + p.get("WriteinChoices", []):
                    cand = re.sub(r"\s+", " ", ch["Name"]).strip().upper()
                    rows.append((fips, county["LocationName"].upper(), p["LocationName"], office, dist, cand,
                                 PARTY_WORD.get(ch.get("PartyID", "").strip(), ch.get("PartyID", "").strip()), "WRITE" in cand, "TOTAL", ch.get("TotalVotes", 0)))
    df = pd.DataFrame(rows, columns=COLS)
    print("ND 2026", len(df), df.groupby("office")["votes"].sum().to_dict())
    write("ND", 2026, df)


def arkansas_2026() -> None:
    """Secretary of State results (North Dakota's vendor, same file): results.tally-enr.com/results/arkansas/
    11b07106-031e-4d7c-911a-d01fb473d6dd/FullDataFile.json → raw/official/ar/ar_2026.json ("IsOfficial": true,
    last changed Nov 24, the day of certification). Contest → county (FIPS) → precinct, by the names the
    precinct map carries. Absentee and early votes are inside each precinct. A choice prints its party before
    the name ("REP Tom Cotton"). Unexpired-term specials are separate contests and are left out."""
    import json
    d = json.loads((RAW / "official" / "ar" / "ar_2026.json").read_text())
    rows = []
    tag = r"(DEM|REP|LIB|IND|GRN|NON)\s+(.*)$"
    party_id = {}   # some incumbents print a title in place of the party ("STATE REPRESENTATIVE LES EAVES"): the party id says which
    for c in d["ContestData"]:
        for ch in c.get("Choices") or []:
            if pm := re.match(tag, ch["Name"].strip()):
                party_id.setdefault(ch.get("PartyID", ""), pm.group(1))
    for c in d["ContestData"]:
        name = re.sub(r"\s+", " ", c["ContestName"]).strip()
        if re.search(r"special|unexpired", name, re.I):
            continue
        if name == "U.S. Senate":
            office, dist = "USS", ""
        elif name == "Governor":
            office, dist = "GOV", ""
        elif m := re.fullmatch(r"U\.S\. Congress,? District (\d+)", name):
            office, dist = "USH", m.group(1).lstrip("0")
        elif m := re.fullmatch(r"State (Senate|Representative),? District (\d+)", name):
            office, dist = ("SLDU" if m.group(1) == "Senate" else "SLDL"), m.group(2).lstrip("0")
        else:
            continue
        for fips, county in c["Locations"].items():
            for p in county["Locations"].values():
                for ch in p["Choices"] + (p.get("WriteinChoices") or []):
                    cand = re.sub(r"\s+", " ", ch["Name"]).strip()
                    pm = re.match(tag, cand)
                    code, cand = (pm.group(1), pm.group(2)) if pm else (party_id.get(ch.get("PartyID", ""), ""), re.sub(r"^(STATE )?(REPRESENTATIVE|SENATOR)\s+", "", cand, flags=re.I))
                    party = PARTY_WORD.get(code, code)
                    rows.append((fips, county["LocationName"].upper(), p["LocationName"], office, dist, cand.upper(), party, "WRITE" in cand.upper(), "TOTAL", ch.get("TotalVotes", 0)))
    df = pd.DataFrame(rows, columns=COLS)
    print("AR 2026", len(df), df.groupby("office")["votes"].sum().to_dict(), "no party:", sorted(df[df.party == ""].candidate.unique())[:8])
    write("AR", 2026, df)


def oklahoma_2026() -> None:
    """State Election Board precinct-level export (results.okelections.us/OKER/?elecDate=20261103 → Export →
    precinct-level CSV; the export sits behind the page, so it is downloaded by hand) →
    raw/official/ok/20261103_PrecinctResults.csv. One line per precinct, race and candidate with
    absentee-mail, early and election-day votes and their total; each line ends in a stray comma. The
    precinct number is the one the map carries ("010001"), its first two digits the county in
    alphabetical order. Unexpired-term specials are separate races and are left out."""
    d = pd.read_csv(RAW / "official" / "ok" / "20261103_PrecinctResults.csv", dtype=str, na_filter=False, index_col=False)
    rows = []
    for pct, race, cand, party, votes in zip(d["precinct"], d["race_description"], d["cand_name"], d["cand_party"], d["cand_tot_votes"]):
        race = re.sub(r"\s+", " ", race).strip()
        if race == "FOR GOVERNOR":
            office, dist = "GOV", ""
        elif race == "FOR UNITED STATES SENATOR":
            office, dist = "USS", ""
        elif m := re.fullmatch(r"FOR UNITED STATES REPRESENTATIVE DISTRICT (\d+)", race):
            office, dist = "USH", m.group(1).lstrip("0")
        elif m := re.fullmatch(r"FOR STATE (SENATOR|REPRESENTATIVE) DISTRICT (\d+)", race):
            office, dist = ("SLDU" if m.group(1) == "SENATOR" else "SLDL"), m.group(2).lstrip("0")
        else:
            continue
        pct = pct.strip().zfill(6)
        rows.append((f"40{2 * int(pct[:2]) - 1:03d}", f"COUNTY {pct[:2]}", pct, office, dist, re.sub(r"\s+", " ", cand).strip().upper(),
                     PARTY_WORD.get(party.strip(), party.strip()), False, "TOTAL", votes))
    df = pd.DataFrame(rows, columns=COLS)
    print("OK 2026", len(df), df.assign(v=pd.to_numeric(df["votes"])).groupby("office")["v"].sum().to_dict())
    write("OK", 2026, df)


KY_PARTY = {"REP": "REPUBLICAN", "DEM": "DEMOCRAT", "LIB": "LIBERTARIAN", "IND": "INDEPENDENT", "KY": "KENTUCKY", "KYP": "KENTUCKY", "KEN": "KENTUCKY"}
KY_PRECINCT = r"([A-Z]{1,2}\d{2,4}[A-Z]?)"


def _kentucky_office(title: str):
    """(office, district or None) for a contest title of either layout, None for anything else."""
    t = re.sub(r"\s+", " ", title).strip().upper()
    if re.search(r"UNEXPIRED|SPECIAL|STRAIGHT", t):
        return None
    m = re.search(r"(\d+)(?:ST|ND|RD|TH)", t) or re.search(r"DISTRICT (\d+)", t)
    dist = m.group(1) if m else None
    if re.match(r"(UNITED STATES|U\.S\.) SENATOR", t):
        return "USS", ""
    if re.match(r"(UNITED STATES|U\.S\.) REPRESENTATIVE", t):
        return "USH", dist
    if t.startswith("STATE SENATOR"):
        return "SLDU", dist
    if t.startswith("STATE REPRESENTATIVE"):
        return "SLDL", dist
    return None


def _kentucky_ssrs(text: str) -> list[tuple]:
    """"Precinct Results Report" (96 counties): a precinct line ("A101 ... 375 ballots", sometimes
    "A101-ALEXANDRIA"), then per contest a title ending "- (Vote for One)", a line per candidate with
    name, party and a count and percentage for mail-in, walk-in, early, election day and the total,
    closed by "Cast Votes:". → (precinct, title, candidate, party, votes)."""
    out, pct, title = [], None, None
    for line in text.splitlines():
        if m := re.match(rf"^{KY_PRECINCT}(?:\s*-\s*\S.*?|\s+\S.*?)?\s{{3,}}[\d,]+ (?:ballots|of [\d,]+ registered)", line):
            pct, title = m.group(1), None
        elif m := re.match(r"^(\S.*?)\s+-\s+\(Vote for ", line):
            title = m.group(1)
        elif "Cast Votes:" in line:
            title = None
        elif title and pct and (m := re.match(r"^(\S.*?)\s{2,}(?:([A-Z]{2,4})\s+)?((?:[\d,]+\s+[\d.]+%\s*){5})$", line)):
            nums = m.group(3).split()
            out.append((pct, title, re.sub(r"\s*\(W\)$", "", m.group(1).strip()), m.group(2) or ("WRITEIN" if m.group(1).rstrip().endswith("(W)") else ""), int(nums[-2].replace(",", ""))))
    return out


def _kentucky_electionware(text: str) -> list[tuple]:
    """"Precinct Summary Results Report" (21 counties): a precinct line ("A101 Manchester"), then per
    contest a title, "Vote For 1", a column header and a line per candidate ("REP Andy BARR  230  9 ...",
    the first number the total), closed by "Contest Totals"."""
    out, pct, title = [], None, None
    lines = text.splitlines()
    for i, line in enumerate(lines):
        nxt = next((x for x in lines[i + 1:i + 4] if x.strip()), "")
        if m := re.match(rf"^{KY_PRECINCT}(?:\s\S.*)?$", line.rstrip()):
            if not re.search(r"\s{2,}\d", line):
                pct, title = m.group(1), None
                continue
        if re.match(r"^\s*Vote For \d+", nxt) and line.strip():
            title = line.strip()
        elif re.match(r"^\s*Contest Totals", line):
            title = None
        elif title and pct:
            if m := re.match(r"^([A-Z]{3})\s+(\S.*?)\s{2,}([\d,]+)(?:\s|$)", line):
                out.append((pct, title, m.group(2).strip(), m.group(1), int(m.group(3).replace(",", ""))))
            elif m := re.match(r"^Write-In Totals\s+([\d,]+)", line):
                out.append((pct, title, "WRITE-IN", "WRITEIN", int(m.group(1).replace(",", ""))))
    return out


def kentucky_2026() -> None:
    """County clerks' precinct recap sheets as the State Board of Elections posts them, one PDF per county
    (elect.ky.gov/results/2020-2029/Pages/2026General-Recap-Sheets.aspx → .../2026ElectionReports/
    GeneralRecaps/{County}.pdf, browser user-agent) → raw/official/ky/2026/{County}.pdf, read through
    `pdftotext -layout` (txt/ beside them). Two layouts, told apart by their text; both carry mail-in,
    walk-in and early votes inside the voter's precinct, and the precinct code ("A101") is the name the
    map carries. Where a title prints no district (several Electionware counties), the candidate's surname
    finds it in the site's races. Not read: Breathitt and Rowan (not posted), Lee (county summary only), Magoffin (the posted file holds only a city election) and Robertson (the posted file is the May primary)."""
    import subprocess
    src = RAW / "official" / "ky" / "2026"
    (src / "txt").mkdir(exist_ok=True)
    fips = {}
    with open(ROOT / "data" / "county_template.csv", newline="") as fh:
        for r in csv.DictReader(fh):
            if r["state"] == "KY":
                fips[re.sub(r"[^a-z]", "", r["county_name"].lower().replace(" county", ""))] = r["county_id"].zfill(5)
    surname = lambda n: re.sub(r"[^A-Z]", "", re.sub(r"\b(JR|SR|II|III|IV)\b\.?", "", re.sub(r"\(.*?\)|\".*?\"", " ", n.upper())).split()[-1]) if n.split() else ""
    seat_of: dict[tuple[str, str], set[str]] = {}
    with open(ROOT / "data-entry" / "results-2026" / "races.csv", newline="") as fh:
        for r in csv.DictReader(fh):
            office = {"house": "USH", "state_senate": "SLDU", "state_house": "SLDL"}.get(r["office"])
            if r["state"] == "KY" and office and r["special"] == "0":
                for c in r["candidates"].split(";"):
                    c = re.sub(r"\(.*?\)|\s\d+\s*$", "", c).strip()
                    for key in (surname(c), c[:1].upper() + surname(c)):
                        seat_of.setdefault((office, key), set()).add(r["seat"])
    rows, skipped, lost = [], [], set()
    for pdf in sorted(src.glob("*.pdf")):
        txt = src / "txt" / (pdf.stem + ".txt")
        if not txt.exists():
            subprocess.run(["pdftotext", "-layout", str(pdf), str(txt)], check=True)
        text = txt.read_text(errors="replace")
        if "PRIMARY ELECTION" in text[:3000]:      # Robertson: the board posted the county's May primary report under the general
            skipped.append(pdf.stem + " (primary report)")
            continue
        recs = _kentucky_ssrs(text) if "Absentee Mail-In" in text else _kentucky_electionware(text)
        county = fips[re.sub(r"[^a-z]", "", pdf.stem.lower())]
        n = 0
        for pct, title, cand, party, votes in recs:
            o = _kentucky_office(title)
            if not o:
                continue
            office, dist = o
            if dist is None:
                hits = seat_of.get((office, surname(cand)), set())
                if len(hits) != 1:
                    hits = seat_of.get((office, cand[:1].upper() + surname(cand)), set())
                if len(hits) != 1:
                    if party != "WRITEIN":
                        lost.add((pdf.stem, title, cand))
                    continue
                dist = next(iter(hits))
            rows.append((county, pdf.stem.upper(), pct, office, dist, cand.upper(), KY_PARTY.get(party, "" if party == "WRITEIN" else party), party == "WRITEIN", "TOTAL", votes))
            n += 1
        if not n:
            skipped.append(pdf.stem)
    df = pd.DataFrame(rows, columns=COLS)
    # A few counties leave a minor candidate's party blank (Gallatin: the Kentucky Party's): taken from the other counties.
    known = df[df["party"] != ""].groupby(["office", "district", "candidate"])["party"].agg(lambda x: x.mode().iat[0])
    blank = (df["party"] == "") & ~df["writein"]
    df.loc[blank, "party"] = [known.get(k, "") for k in zip(df.loc[blank, "office"], df.loc[blank, "district"], df.loc[blank, "candidate"])]
    print("KY 2026", len(df), df.groupby("office")["votes"].sum().to_dict(), "counties", df["county"].nunique(), "precincts", df.groupby("county")["precinct"].nunique().sum())
    print("  nothing read:", skipped)
    print("  no district found:", sorted(lost)[:12], len(lost))
    write("KY", 2026, df)


def tennessee_2026() -> None:
    """Secretary of State "Results by Precinct" workbook (sos.tn.gov/elections/results →
    sos-prod.tnsosgovfiles.com/s3fs-public/document/20261103ResultsbyPrecinct.xlsx, which wants a browser
    user-agent) → raw/official/tn/tn_2026.xlsx. One line per county, precinct and office with up to ten
    candidates across (RNAMEn, PARTYn, PVTALLYn); an office with more candidates continues on a second
    line. Early and absentee votes are inside each precinct. The governor's race is not in the file: the
    General Assembly canvasses it in January."""
    import openpyxl
    fips = {}
    with open(ROOT / "data" / "county_template.csv", newline="") as fh:
        for r in csv.DictReader(fh):
            if r["state"] == "TN":
                fips[re.sub(r"[^a-z]", "", r["county_name"].lower().replace(" county", ""))] = r["county_id"].zfill(5)
    ws = openpyxl.load_workbook(RAW / "official" / "tn" / "tn_2026.xlsx", read_only=True, data_only=True).worksheets[0]
    it = ws.iter_rows(values_only=True)
    head = {h: i for i, h in enumerate(next(it))}
    rows = []
    for r in it:
        name = str(r[head["OFFICENAME"]] or "").strip()
        if name == "United States Senate":
            office, dist = "USS", ""
        elif m := re.fullmatch(r"United States House of Representatives District (\d+)", name):
            office, dist = "USH", m.group(1)
        elif m := re.fullmatch(r"Tennessee (Senate|House of Representatives) District (\d+)", name):
            office, dist = ("SLDU" if m.group(1) == "Senate" else "SLDL"), m.group(2)
        else:
            continue
        county = str(r[head["COUNTY"]]).strip()
        for n in range(1, 11):
            cand = re.sub(r"\s+", " ", str(r[head[f"RNAME{n}"]] or "")).strip()
            if not cand:
                continue
            party = str(r[head[f"PARTY{n}"]] or "").strip().upper()
            rows.append((fips[re.sub(r"[^a-z]", "", county.lower())], county.upper(), str(r[head["PRECINCT"]]).strip(), office, dist, cand.upper(),
                         {"DEMOCRATIC": "DEMOCRAT"}.get(party, party), "WRITE" in cand.upper(), "TOTAL", r[head[f"PVTALLY{n}"]] or 0))
    df = pd.DataFrame(rows, columns=COLS)
    print("TN 2026", len(df), df.groupby("office")["votes"].sum().to_dict(), df["party"].value_counts().to_dict())
    write("TN", 2026, df)


def wisconsin_2026() -> None:
    """Elections Commission "Ward by Ward Report" (elections.wi.gov/sites/default/files/documents/
    November 3 2026 General Election Ward by Ward Report.xlsx; the site's pages sit behind a bot check but the
    file itself answers a browser user-agent) → raw/official/wi/ward_by_ward_2026.xlsx. One sheet per
    contest: title rows, a party row, a candidate row, then one line per reporting unit ("Town of ADAMS
    Wards 1-3", the county named on its first line only) with "County Totals:" lines between counties and
    "Office Totals:" at the foot. Absentee votes are inside each reporting unit. The governor's column
    names the ticket; the first name is kept. The sheet's own office total is checked against the rows."""
    import openpyxl
    fips = {}
    with open(ROOT / "data" / "county_template.csv", newline="") as fh:
        for r in csv.DictReader(fh):
            if r["state"] == "WI":
                fips[re.sub(r"[^a-z]", "", r["county_name"].lower().replace(" county", ""))] = r["county_id"].zfill(5)
    party_word = {"REP": "REPUBLICAN", "DEM": "DEMOCRAT", "LIB": "LIBERTARIAN", "CON": "CONSTITUTION", "IND": "INDEPENDENT", "WGR": "GREEN", "NP": ""}
    wb = openpyxl.load_workbook(RAW / "official" / "wi" / "ward_by_ward_2026.xlsx", read_only=True, data_only=True)
    rows, bad = [], []
    for ws in wb.worksheets[1:]:
        grid = [list(r) for r in ws.iter_rows(values_only=True)]
        head = next((i for i, r in enumerate(grid) if len(r) > 2 and r[2] == "Total Votes Cast"), None)
        if head is None:  # the workbook ends in an empty sheet
            continue
        title = next(str(r[0]).strip() for r in reversed(grid[:head]) if r and r[0] and str(r[0]).strip())
        if title == "GOVERNOR / LIEUTENANT GOVERNOR":
            office, dist = "GOV", ""
        elif m := re.fullmatch(r"REPRESENTATIVE IN CONGRESS DISTRICT (\d+)", title):
            office, dist = "USH", m.group(1)
        elif m := re.fullmatch(r"STATE SENATOR DISTRICT (\d+)", title):
            office, dist = "SLDU", m.group(1)
        elif m := re.fullmatch(r"REPRESENTATIVE TO THE ASSEMBLY DISTRICT (\d+)", title):
            office, dist = "SLDL", m.group(1)
        else:
            continue
        cols = [(j, re.sub(r"\s+", " ", str(c).split("\n")[0]).strip(), str(grid[head][j] or "").strip().upper())
                for j, c in enumerate(grid[head + 1]) if j > 2 and c and str(c).strip()]
        county, total, foot = "", {j: 0 for j, _, _ in cols}, None
        for r in grid[head + 2:]:
            if r[0] and str(r[0]).strip() and not str(r[0]).strip().endswith("Totals:"):
                county = str(r[0]).strip()
            label = str(r[0] or r[1] or "").strip()
            if label == "Office Totals:":
                foot = {j: int(r[j] or 0) for j, _, _ in cols}
                continue
            if label == "County Totals:" or not r[1]:
                continue
            unit = re.sub(r"\s+", " ", str(r[1])).strip().upper()
            um = re.match(r"(CITY|TOWN|VILLAGE) OF (.+?),? WARDS? ", unit)
            for j, cand, party in cols:
                v = int(r[j] or 0)
                total[j] += v
                wi = cand.upper() == "SCATTERING" or "WRITE-IN" in cand.upper()
                rows.append((fips[re.sub(r"[^a-z]", "", county.lower())], f"{um.group(2)} {um.group(1)}" if um else unit, unit, office, dist,
                             re.sub(r"\s*\(WRITE-IN\)", "", cand.upper()), party_word.get(party, party), wi, "TOTAL", v))
        if foot != total:
            bad.append(title)
    df = pd.DataFrame(rows, columns=COLS)
    print("WI 2026", len(df), df.groupby("office")["votes"].sum().to_dict(), df["party"].value_counts().to_dict())
    print("sheets whose rows do not add to the office total:", bad or "none")
    write("WI", 2026, df)


def west_virginia_2026() -> None:
    """Secretary of State results site (results.enr.clarityelections.com/WV/127496): one detailxml.zip per
    county, the county's election id and version listed under participatingcounties in the state's
    electionsettings.json → raw/official/wv/2026/{County}_detailxml.zip. Contest → Choice → VoteType →
    Precinct; every vote sits under one vote type, so absentee and early votes are inside the precincts.
    Precincts are named as the map names them ("PRECINCT 12"). State Senate unexpired terms are separate
    contests and are left out."""
    import xml.etree.ElementTree as ET
    import zipfile
    fips = {}
    with open(ROOT / "data" / "county_template.csv", newline="") as fh:
        for r in csv.DictReader(fh):
            if r["state"] == "WV":
                fips[re.sub(r"[^a-z]", "", r["county_name"].lower().replace(" county", ""))] = r["county_id"].zfill(5)
    rows = []
    files = sorted((RAW / "official" / "wv" / "2026").glob("*_detailxml.zip"))
    for path in files:
        if path.name.startswith("state_"):
            continue
        root = ET.fromstring(zipfile.ZipFile(path).read("detail.xml"))
        county = root.findtext("Region").strip()
        for c in root.iter("Contest"):
            name = re.sub(r"\s+", " ", c.get("text")).strip()
            if name == "U.S. SENATOR":
                office, dist = "USS", ""
            elif m := re.fullmatch(r"U\.S\. HOUSE OF REPRESENTATIVES, (\d+)\w\w Congressional District", name):
                office, dist = "USH", m.group(1)
            elif m := re.fullmatch(r"STATE SENATOR, (\d+)\w\w Senatorial District", name):
                office, dist = "SLDU", m.group(1)
            elif m := re.fullmatch(r"HOUSE OF DELEGATES, (\d+)\w\w District", name):
                office, dist = "SLDL", m.group(1)
            else:
                continue
            for ch in c.iter("Choice"):
                cand = re.sub(r"\s+", " ", ch.get("text")).strip().upper()
                party = (ch.get("party") or "").strip().upper()
                for vt in ch.iter("VoteType"):
                    for pr in vt.iter("Precinct"):
                        rows.append((fips[re.sub(r"[^a-z]", "", county.lower())], county.upper(), re.sub(r"\s+", " ", pr.get("name")).strip().upper(), office, dist,
                                     cand, PARTY_WORD.get(party, party), "WRITE" in cand, "TOTAL", int(pr.get("votes") or 0)))
    df = pd.DataFrame(rows, columns=COLS).groupby(COLS[:-1], as_index=False)["votes"].sum()
    print("WV 2026", len(files) - 1, "counties", len(df), df.groupby("office")["votes"].sum().to_dict(), df["party"].value_counts().to_dict())
    write("WV", 2026, df)


def indiana_2026() -> None:
    """Election Division results site, the statewide export (enr.indianavoters.in.gov/site/download/
    AllOfficeResults.csv, windows-1252) → raw/official/in/AllOfficeResults_2026.csv. One line per precinct,
    office and candidate, every county by precinct, absentee votes inside each. Precincts are named as the
    map names them. The site's settings still say Certified "F" (Dec 17), so Indiana stays out of the
    certification register until that changes."""
    ordinal = {"first": 1, "second": 2, "third": 3, "fourth": 4, "fifth": 5, "sixth": 6, "seventh": 7, "eighth": 8, "ninth": 9}
    fips = {}
    with open(ROOT / "data" / "county_template.csv", newline="") as fh:
        for r in csv.DictReader(fh):
            if r["state"] == "IN":
                fips[re.sub(r"[^a-z]", "", r["county_name"].lower().replace(" county", ""))] = r["county_id"].zfill(5)
    d = pd.read_csv(RAW / "official" / "in" / "AllOfficeResults_2026.csv", dtype=str, na_filter=False, encoding="cp1252")
    d.columns = [c.replace(" ", "") for c in d.columns]
    d = d[d["OfficeCategory"].isin(["US Representative", "State Senator", "State Representative"]) & ~d["Office"].str.contains("Special Election", case=False)
          & (d["DataEntryLevelName"] == "Precinct")]
    rows = []
    for county, pct, cat, text, cand, party, votes in zip(d["ReportingCountyName"], d["DataEntryJurisdictionName"], d["OfficeCategory"], d["Office"], d["NameonBallot"], d["PoliticalParty"], d["TotalVotes"]):
        if cat == "US Representative":
            office, dist = "USH", str(ordinal[re.search(r"Representative, (\w+) District", text).group(1).lower()])
        else:
            office, dist = ("SLDU" if cat == "State Senator" else "SLDL"), re.search(r"District 0*(\d+)", text).group(1)
        wi = "(W/I)" in cand
        party = party.strip().upper()
        rows.append((fips[re.sub(r"[^a-z]", "", county.lower())], county.strip().upper(), pct.strip(), office, dist, re.sub(r"\s+", " ", cand.replace("(W/I)", "")).strip().upper(),
                     {"DEMOCRATIC": "DEMOCRAT"}.get(party, party), wi, "TOTAL", int(votes.replace(",", "") or 0)))
    df = pd.DataFrame(rows, columns=COLS)
    print("IN 2026", df["county"].nunique(), "counties", len(df), df.groupby("office")["votes"].sum().to_dict())
    write("IN", 2026, df)


FL_PARTY = {"REP": "REPUBLICAN", "DEM": "DEMOCRAT", "NPA": "INDEPENDENT", "NON": "INDEPENDENT", "NOP": "INDEPENDENT", "LPF": "LIBERTARIAN", "LIB": "LIBERTARIAN", "GRE": "GREEN", "IND": "INDEPENDENCE",
            "REPUBLICAN": "REPUBLICAN", "DEMOCRATIC": "DEMOCRAT", "NO PARTY AFFILIATION": "INDEPENDENT", "LIBERTARIAN": "LIBERTARIAN", "GREEN": "GREEN"}
FL_NOT_A_CANDIDATE = re.compile(r"^(over ?votes?|under ?votes?|ballots cast|total( votes)?|times (over|under) ?voted.*|registered voters.*)(\s*\(STATS\))?$", re.I)


# Counties whose 2026 precincts reuse the map's precinct numbers for different areas (the map's Florida precincts are 2024's;
# checked by setting each matched precinct's 2026 vote beside its 2024 vote: Orange correlates 0.27, every other county 0.7 or
# more). Their votes go in as one county line, which the builder spreads over the county and marks as an estimate.
FL_REDRAWN = {"Orange"}


def _florida_contest(name: str):
    """(office, district or None) for a county's own contest title, or None for any other contest."""
    n = re.sub(r"\s+", " ", name).strip()
    num = re.search(r"(?:district|dist\.?)\s*0*(\d+)", n, re.I)
    dist = num.group(1) if num else None
    if re.search(r"^(united states|u\.?\s?s\.?) senat", n, re.I):
        return "USS_S", ""
    if re.search(r"congress|^(united states|u\.?\s?s\.?) rep", n, re.I):
        return "USH", dist
    if re.match(r"gov", n, re.I):
        return "GOV", ""
    if re.match(r"state senat", n, re.I):
        return "SLDU", dist
    if re.match(r"(state|st\.?) (house )?rep|state house", n, re.I):
        return "SLDL", dist
    return None


def florida_2026() -> None:
    """Florida's 67 county Supervisors of Elections, each county's own results site (fetch_florida.py →
    raw/official/fl/2026/, one file per county as the site serves it; fetched.csv says which kind). The
    state's combined precinct file is not posted until about two months after the election.
      reports csv / precinct pages   VR Systems: Contest, Candidate Issue, Party, Precinct Name, Total Votes.
                                     Vote-method cells under 30 are withheld; the total never is.
      detail xml                     Clarity: votes by method and precinct, cells under 30 printed "N/A" and
                                     no precinct total, so a candidate's withheld votes are missing from the
                                     precincts (the shortfall against the county's own total is printed).
      county csv                     Broward's own site: Precinct, Contest Name, Candidate Name, Votes.
      precinct workbook              Enhanced Voting: sheet "Precinct Results", totals only.
    Titles differ county to county. Where one names no district (a county wholly inside one), the
    candidate's surname finds it in the site's race list. The U.S. Senate race is the special election."""
    import xml.etree.ElementTree as ET
    import zipfile
    import openpyxl
    folder = RAW / "official" / "fl" / "2026"
    fips = {}
    with open(ROOT / "data" / "county_template.csv", newline="") as fh:
        for r in csv.DictReader(fh):
            if r["state"] == "FL":
                fips[re.sub(r"[^a-z]", "", r["county_name"].lower().replace(" county", ""))] = r["county_id"].zfill(5)
    surname = lambda n: re.sub(r"[^A-Z]", "", re.sub(r"\b(JR|SR|II|III|IV)\b\.?", "", re.sub(r"\(.*?\)|\".*?\"", " ", n.upper())).split()[-1]) if n.split() else ""  # noqa: E731
    seat_of: dict[tuple[str, str], set[str]] = {}
    with open(ROOT / "data-entry" / "results-2026" / "candidates.csv", newline="") as fh:
        for r in csv.DictReader(fh):
            if r["state"] == "FL" and r["special"] == "0" and r["office"] in ("house", "state_senate", "state_house"):
                seat_of.setdefault(({"house": "USH", "state_senate": "SLDU", "state_house": "SLDL"}[r["office"]], surname(r["candidate"])), set()).add(r["seat"])

    def person(text: str, party: str) -> tuple[str, str]:
        t = re.sub(r"\s+", " ", text).strip()
        m = re.search(r"\(([A-Za-z ]{2,24})\)\s*$", t)
        if m and (m.group(1).upper() in FL_PARTY or len(m.group(1)) == 3):
            party, t = party or m.group(1), t[:m.start()].strip()
        m = re.search(r"\s+-\s+([A-Z]{3})$", t)   # Dixie: "Ashley Moody - REP"
        if m and (m.group(1) in FL_PARTY or m.group(1) == party.upper()):
            party, t = party or m.group(1), t[:m.start()]
        m = re.match(r"([A-Z]{3}) (?=\S)", t)
        if m and (m.group(1) in FL_PARTY or m.group(1) == party.upper()):
            party, t = party or m.group(1), t[m.end():]
        t = re.split(r"\s*/\s*|\s+(?:and|&)\s+(?=[A-Z])", t)[0] if "/" in t or " & " in t else t   # governor's ticket: the first name
        return re.sub(r"\b(JR|SR)\.", r"\1", t.strip().upper()), FL_PARTY.get(party.strip().upper(), party.strip().upper())

    # The governor's line is printed as a ticket in a dozen ways ("Byron Donalds and Bryan Avila", "Donalds"): each is filed
    # under the candidate for governor as the site names them, found by the surname that comes first in the line.
    tickets = {}
    with open(ROOT / "data-entry" / "results-2026" / "candidates.csv", newline="") as fh:
        for r in csv.DictReader(fh):
            if r["state"] == "FL" and r["office"] == "governor" and not re.search(r"write.?in", r["candidate"], re.I):
                tickets[surname(r["candidate"])] = r["candidate"].upper()

    def ticket(cand: str) -> str:
        words = re.findall(r"[A-Z]+", cand)
        first = min((words.index(k), k) for k in tickets if k in words) if any(k in words for k in tickets) else None
        return tickets[first[1]] if first else cand

    rows, short, nodist = [], [], set()
    for meta in csv.DictReader((folder / "fetched.csv").open()):
        county, path = meta["county"], folder / meta["file"]
        code = fips[re.sub(r"[^a-z]", "", county.lower())]
        lines = []  # (contest, choice, party, precinct, votes)
        if path.suffix == ".csv":
            with path.open(newline="", encoding="utf-8-sig") as fh:
                if meta["how"] == "county csv":  # Broward: two heading lines, then Precinct, Contest Name, Candidate Name, Votes
                    next(fh), next(fh)
                    for r in csv.DictReader(fh):
                        lines.append((r["Contest Name"], r["Candidate Name"], "", r["Precinct"], int(r["Votes"].replace(",", "") or 0)))
                    fh.seek(0, 2)
                for r in csv.DictReader(fh):
                    v = (r["Total Votes"] or "").replace(",", "").strip()
                    lines.append((r["Contest"], r["Candidate Issue"], r.get("Party") or "", r["Precinct Name"], int(v) if v.isdigit() else 0))
        elif path.suffix == ".zip":
            root = ET.fromstring(zipfile.ZipFile(path).read("detail.xml"))
            for c in root.iter("Contest"):
                if not _florida_contest(c.get("text")):
                    continue
                for ch in c.iter("Choice"):
                    got = 0
                    for vt in ch.iter("VoteType"):
                        for pr in vt.iter("Precinct"):
                            if (pr.get("votes") or "").isdigit():
                                lines.append((c.get("text"), ch.get("text"), ch.get("party") or "", pr.get("name"), int(pr.get("votes"))))
                                got += int(pr.get("votes"))
                    if int(ch.get("totalVotes") or 0) != got:
                        short.append((county, c.get("text"), ch.get("text"), int(ch.get("totalVotes")) - got))
        else:
            ws = openpyxl.load_workbook(path, read_only=True, data_only=True)["Precinct Results"]
            it = ws.iter_rows(values_only=True)
            head = {str(h).strip(): i for i, h in enumerate(next(it))}
            for r in it:
                lines.append((str(r[head["Office Name"]] or ""), str(r[head["Ballot Name"]] or ""), str(r[head["Party"]] or ""), str(r[head["Precinct"]]).strip(), int(r[head["Total"]] or 0)))
        for contest, choice, party, precinct, votes in lines:
            hit = _florida_contest(contest)
            if not hit or FL_NOT_A_CANDIDATE.match(choice.strip()):
                continue
            office, dist = hit
            cand, party = person(choice, party)
            wi = bool(re.search(r"write.?in", cand, re.I))
            cand = "WRITE-IN" if wi else ticket(cand) if office == "GOV" else cand
            if dist is None:
                seats = seat_of.get((office, surname(cand)), set()) if not wi else set()
                if len(seats) != 1:
                    if not wi:
                        nodist.add((county, contest, cand))
                    dist = "?"
                else:
                    dist = next(iter(seats))
            precinct = f"{county} County (precincts redrawn in 2026)" if county in FL_REDRAWN else precinct
            rows.append([code, county.upper(), re.sub(r"\s+", " ", precinct).strip(), office, dist, cand, "" if wi else party, wi, "TOTAL", votes, contest])
    df = pd.DataFrame(rows, columns=COLS + ["contest"])
    # a write-in (or a namesake) under a title with no district takes the district of that title's other candidates in the county
    known = df[df["district"] != "?"].groupby(["county", "contest"])["district"].agg(lambda x: x.mode().iat[0])
    fill = [known.get((c, t), "?") if d == "?" else d for c, t, d in zip(df["county"], df["contest"], df["district"])]
    df["district"] = fill
    left = df[df["district"] == "?"]
    df = df[df["district"] != "?"].groupby(COLS[:-1], as_index=False)["votes"].sum()
    print("FL 2026", df["county"].nunique(), "of 67 counties", len(df), df.groupby("office")["votes"].sum().to_dict())
    print("parties:", df["party"].value_counts().to_dict())
    if len(left):
        print("no district found, left out:", sorted(nodist)[:20], int(left["votes"].sum()), "votes")
    if short:
        print("withheld cells (county total minus precinct lines):", sum(x[3] for x in short), "votes;", sorted(short, key=lambda x: -x[3])[:6])
    write("FL", 2026, df)


OH_PARTY = {"DEM": "DEMOCRAT", "DEMOCRATIC": "DEMOCRAT", "REP": "REPUBLICAN", "REPUBLICAN": "REPUBLICAN", "LIB": "LIBERTARIAN", "LIBERTARIAN": "LIBERTARIAN",
            "NON": "", "NONPARTISAN": "", "UNAFFILIATED": ""}


def _ohio_contest(name: str):
    """A county's contest title → (office, district), or None for contests the site does not map."""
    name = re.sub(r"\s+", " ", re.sub(r"<br\s*/?>", " ", name)).strip()
    name = re.sub(r"^For ", "", name)
    if name.startswith("Governor"):
        return "GOV", ""
    if re.match(r"U\.?S\.? Senator", name):
        return "USS", ""
    if m := re.match(r"(Representative to Congress|State Senator|State Representative)[ (-]*(?:District\s*)?(\d+)", name):
        return {"Representative to Congress": "USH", "State Senator": "SLDU", "State Representative": "SLDL"}[m.group(1)], m.group(2)
    return None


def _ohio_name(office: str, cand: str) -> str:
    cand = re.sub(r"\s+", " ", cand).strip()
    if office == "GOV":  # some counties print the ticket, some the governor only
        cand = re.split(r"\s+(?:and|&|/)(?:\s+|$)", cand)[0]
    return cand.upper()


# Wayne County prints "05-01-Orr 4A"; the 2024 map has "PRECINCT ORRVILLE CITY 4-A".
OH_WAYNE = {"ORR": "ORRVILLE CITY", "RITT": "RITTMAN CITY", "WOO": "WOOSTER CITY", "BA": "BAUGHMAN TWP", "CA": "CANAAN TWP", "CHE": "CHESTER TWP",
            "CHIP": "CHIPPEWA TWP", "CLI": "CLINTON TWP", "CON": "CONGRESS TWP", "EU": "EAST UNION TWP", "FR": "FRANKLIN TWP", "GR": "GREEN TWP",
            "MIL": "MILTON TWP", "PAINT": "PAINT TWP", "PLAIN": "PLAIN TWP", "SALT": "SALT CREEK TWP", "SUG": "SUGAR CREEK TWP", "WAY": "WAYNE TWP",
            "WST": "WOOSTER TWP"}
OH_GOV = {"DEM": "AMY ACTON", "REP": "VIVEK RAMASWAMY", "LIB": "DON KISSICK"}
OH_TICKET = {"ACTON": "DEM", "RAMASWAMY": "REP", "KISSICK": "LIB", "BROWN": "DEM", "HUSTED": "REP", "REDPATH": "LIB"}
_OH_ROW = re.compile(r"^\s*(.*?\S)\s+([\d,]+)(?:\s+[\d.]+%)?((?:\s+[\d,]+){2,})\s*$")
_OH_NUMS = re.compile(r"^\s*([\d,]+)(?:\s+[\d.]+%)?((?:\s+[\d,]+){2,})\s*$")
_OH_PARTY = re.compile(r"^(REP|DEM|LIB|OPC|NP|NON|IND|GRN)\s+(.*)$", re.I)


def _ohio_precinct_report(pdf: Path) -> list[tuple[str, str, str, str, int]]:
    """A county "Precinct Report" / "Precinct Summary … with Group Detail" PDF (pdftotext -layout): a precinct
    heading, then per contest the title, "Vote For N", and one row per candidate whose first number is the
    TOTAL. → (precinct, contest, candidate, party, votes). A long ticket wraps: the name on one line, its
    numbers on the next."""
    import subprocess
    text = subprocess.run(["pdftotext", "-layout", str(pdf), "-"], capture_output=True, text=True, check=True).stdout
    out, prec = [], None
    for page in text.split("\f"):
        body = [x for x in page.split("\n")[3:] if x.strip()]  # three running-header lines
        contest, pending = None, None
        for i, line in enumerate(body):
            s = line.strip()
            nxt = body[i + 1].strip() if i + 1 < len(body) else ""
            nxt2 = body[i + 2].strip() if i + 2 < len(body) else ""
            if re.match(r"Vote For \d", s):
                continue
            if re.match(r"Vote For \d", nxt):
                contest, pending = re.sub(r"\s+", " ", s), None
                continue
            m = _OH_ROW.match(line)
            nm = _OH_NUMS.match(line)
            if nm and pending and contest:
                name, votes = pending, nm.group(1)
            elif m and contest and not nm:
                name, votes = m.group(1).strip(), m.group(2)
            else:
                opens = re.match(r"Vote For \d", nxt2) or re.match(r"statistics", nxt, re.I) or re.match(r"statistics", nxt2, re.I)
                if opens and not re.search(r"Turnout|Registered|Ballots Cast|\bTOTAL\b|%\s*$", s):
                    prec, contest = re.sub(r"\s+", " ", s), None  # precinct heading: the next line opens a contest
                elif contest and not nm and i + 1 < len(body) and _OH_NUMS.match(body[i + 1]):
                    pending = s
                continue
            pending = None
            if re.match(r"(Total Votes Cast|Overvotes|Undervotes|Contest Totals|Write-In: |Not Assigned|Unresolved)", name, re.I):
                continue
            pm = _OH_PARTY.match(name)
            party, name = (pm.group(1).upper(), pm.group(2)) if pm else ("", name)
            out.append((prec, contest, name, party, int(votes.replace(",", ""))))
    return out


def _ohio_sovc(pdf: Path) -> list[tuple[str, str, str, str, int]]:
    """A county "Statement of Votes Cast" PDF whose pages open "Page: N of M" (pdftotext -layout). Each contest
    is a table of precinct rows with one column per candidate; a wide table continues on the next page with
    the remaining columns, so values are keyed by contest and precinct. Candidate names are printed sideways:
    pdftotext leaves each one as fragments that start at the same character column, which is how the columns
    are told apart. A row is either "PRECINCT n n PRECINCT n n" or, where the county prints vote types, a
    precinct heading (it may wrap over lines) followed by "Election Day … / Absentee … / Total …": the Total
    row is read. → (precinct, contest, candidate, party, votes); the Total Votes column is returned as the
    candidate "__TOTAL__" for the caller's check."""
    import subprocess
    text = subprocess.run(["pdftotext", "-layout", str(pdf), "-"], capture_output=True, text=True, check=True).stdout
    frag = re.compile(r"\S+(?: \S+)*")
    num = re.compile(r"[\d,]+")
    cells: dict[tuple[str, str], dict[str, int]] = {}
    contest, prec, heading_open = None, None, False
    for page in text.split("\f"):
        lines = [x for x in page.split("\n") if x.strip()]
        hdr, cols, start = [], None, 0
        for start, line in enumerate(lines):
            s = line.strip()
            if s.startswith("Page:"):
                continue
            if m := re.match(r"(.+?)\s*\(Vote for\s+\d+\)", s):
                contest, hdr = m.group(1), []
                continue
            if re.match(r"Precinct\b", s):
                xs: list[int] = []
                for h in hdr:
                    for f in frag.finditer(h):
                        if not any(abs(f.start() - x) <= 2 for x in xs):
                            xs.append(f.start())
                cols = [" ".join(f.group(0) for h in hdr for f in frag.finditer(h) if abs(f.start() - x) <= 2) for x in sorted(xs)]
                break
            hdr.append(line)
        if not cols or contest is None:
            continue
        for line in lines[start + 1:]:
            toks = re.split(r"\s{2,}", line.strip())
            if len(toks) > 1 and num.fullmatch(toks[-1]) and (m := re.match(r"^(.*?\S) ([\d,]+)$", toks[0])):
                toks[:1] = [m.group(1), m.group(2)]  # one space between the label and its first number
            nums = [t for t in toks if num.fullmatch(t)]
            names = [t for t in toks if not num.fullmatch(t)]
            code = bool(nums) and not names and all(re.fullmatch(r"\d{3}", t) for t in nums) and len(set(nums)) == 1
            if not nums or code:  # a precinct heading, or the next line of one
                part = nums[0] if code else names[0]
                if part.startswith("Cumulative"):
                    break  # a block of zeros after the county total; it is not a precinct
                if re.fullmatch(r"(County|[A-Z][a-z]+)", part) and not heading_open:
                    continue  # the "County / Hancock" lines under the column header
                prec = f"{prec} {part}" if heading_open else part
                heading_open = True
                continue
            heading_open = False
            label = names[0] if names else ""
            if re.match(r"(County|Cumulative)", label):
                break  # the county's own totals close the table; what follows on the page is not a precinct
            if label != "Total" and re.match(r"(Election Day|Absentee|Provisional)|.*Total$", label):
                continue
            who = prec if label == "Total" else label
            if who is None or len(nums) != len(cols):
                continue
            cells.setdefault((contest, who), {}).update({c: int(v.replace(",", "")) for c, v in zip(cols, nums)})
    out = []
    for (contest, who), row in cells.items():
        for col, votes in row.items():
            if re.search(r"Times Cast|Registered|Unresolved", col):
                continue
            pm = re.search(r"\(([A-Z]{2,4})\)", col)
            name = "__TOTAL__" if col == "Total Votes" else "WRITE-IN" if "Write" in col else re.sub(r"\s*\([A-Z]{2,4}\)", "", col).strip()
            out.append((who, contest, name, pm.group(1) if pm else "", votes))
    return out


def _ohio_table_report(pdf: Path) -> list[tuple[str, str, str, str, int]]:
    """A county SOVC table PDF ("Custom Table Report", "SOVC Report", Lorain's "Precinct Canvass"): per page
    one or more contests side by side, each a title, "VOTE FOR N", candidate names printed sideways, then one
    row per precinct and a Totals row. Read from word positions (pdftotext -bbox):
      rows      words on one baseline that open with a label at the left and carry numbers
      columns   the right edges of those numbers; a sideways header word belongs to the first column whose
                right edge is at or past its left edge (a name runs over one or two strips, first line
                rightmost, read top to bottom)
      contests  the columns are cut into as many runs as there are "VOTE FOR" marks, so that each run is
                centred under its mark; the title is the text stacked above the mark
    Each candidate column is checked against the table's Totals row."""
    import itertools
    import subprocess
    html = subprocess.run(["pdftotext", "-bbox", str(pdf), "-"], capture_output=True, text=True, check=True).stdout
    word = re.compile(r'<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">(.*?)</word>')
    num = re.compile(r"[\d,]+")
    sideways = lambda w: abs((w[2] - w[0]) - 7.4) < 0.7  # noqa: E731  (a rotated word is one line-height wide)
    out, running, off = [], {}, []
    for page in html.split("<page ")[1:]:
        ws = [(float(a), float(b), float(c), float(d), t.replace("&amp;", "&").replace("&apos;", "'")) for a, b, c, d, t in word.findall(page)]
        marks = sorted(w for w in ws if w[4] == "VOTE")
        if not marks:
            continue
        vy, centres = marks[0][1], [w[0] + 24 for w in marks]
        lines: dict[int, list] = {}
        ys: list[float] = []
        for w in sorted(ws, key=lambda w: w[1]):
            if w[1] > vy + 8 and (not sideways(w) or num.fullmatch(w[4])):
                yc = (w[1] + w[3]) / 2
                if not ys or yc - ys[-1] > 3:
                    ys.append(yc)
                lines.setdefault(len(ys), []).append(w)
        rows = []
        for k in sorted(lines):
            line = sorted(lines[k])
            text = " ".join(w[4] for w in line)
            if line[0][0] < 120 and not num.fullmatch(line[0][4]) and any(num.fullmatch(w[4]) for w in line[1:]) and not re.search(r"Precincts|\d\d/\d\d/\d{4}|Copyright|Report generated", text):
                rows.append(line)
        if not rows:
            continue
        cols: list[int] = []
        for x in sorted({round(w[2]) for r in rows for w in r if num.fullmatch(w[4]) and w[0] > 150}):
            if not cols or x - cols[-1] > 4:
                cols.append(x)
        skip_y = {round(w[1]) for w in ws if w[4] in ("Precincts", "Reporting")}
        names: dict[int, list] = {}
        for w in ws:
            if vy + 8 < w[1] < rows[0][0][1] - 1 and sideways(w) and round(w[1]) not in skip_y:
                c = min((x for x in cols if x >= w[0] - 1), default=None)
                if c is not None and c - w[0] < 24:
                    names.setdefault(c, []).append(w)
        cols = [c for c in cols if c in names]
        if not cols:
            continue
        label = {c: " ".join(w[4] for w in sorted(names[c], key=lambda w: (-round(w[0]), w[1]))) for c in cols}
        pitch = min((b_ - a_ for a_, b_ in zip(cols, cols[1:])), default=42)
        mids = [c - (pitch / 2 - 4) for c in cols]
        groups = [list(range(len(cols)))]
        if len(centres) > 1 and len(cols) >= len(centres):
            best = None
            for cuts in itertools.combinations(range(1, len(cols)), len(centres) - 1):
                edges = [0, *cuts, len(cols)]
                g = [list(range(edges[i], edges[i + 1])) for i in range(len(centres))]
                cost = sum(abs(sum(mids[j] for j in run) / len(run) - v) for run, v in zip(g, centres))
                if best is None or cost < best[0]:
                    best = (cost, g)
            groups = best[1]
        titles = []
        for v in centres:
            near = [w for w in ws if 60 < w[1] < vy - 2 and abs((w[0] + w[2]) / 2 - v) == min(abs((w[0] + w[2]) / 2 - u) for u in centres)]
            keep, last = [], vy
            for y in sorted({round(w[1]) for w in near}, reverse=True):
                lw = [w for w in near if round(w[1]) == y]
                if last - y > (60 if last == vy else 15) or any(re.fullmatch(r"[\d,.]+%?", w[4]) or w[4] == "Totals" for w in lw):
                    break
                keep, last = lw + keep, y
            titles.append(" ".join(w[4] for w in sorted(keep, key=lambda w: (round(w[1]), w[0]))))
        contest_of = {cols[j]: titles[i] for i, run in enumerate(groups[:len(titles)]) for j in run}
        for r in rows:
            who = " ".join(w[4] for w in r if w[2] < cols[0] - 30)
            for w in r:
                if not num.fullmatch(w[4]) or w[2] < cols[0] - 30:
                    continue
                c = min(cols, key=lambda x: abs(x - w[2]))
                if abs(c - w[2]) > 5 or c not in contest_of or re.search(r"Total|votes|Write-in", label[c], re.I):
                    continue
                key, v = (contest_of[c], label[c]), int(w[4].replace(",", ""))
                if who == "Totals":
                    if running.get(key, 0) != v:
                        off.append((key, running.get(key, 0), v))
                    running[key] = 0
                    continue
                running[key] = running.get(key, 0) + v
                pm = re.match(r"^(DEM|REP|LIB|OPC|GRN|IND) (.*)$", label[c]) or re.match(r"^()(.*?) \(([DRL])\)$", label[c])
                party = (pm.group(1) or {"D": "DEM", "R": "REP", "L": "LIB"}[pm.group(3)]) if pm else ""
                out.append((who, contest_of[c], pm.group(2) if pm else label[c], party, v))
    # A candidate filed under two contests of the same kind on different pages belongs to the one that holds
    # most of the votes (a page where two district titles sit too close to tell apart).
    kind = lambda t: re.sub(r"\d+(st|nd|rd|th)?", "#", t, flags=re.I)  # noqa: E731
    votes: dict[tuple[str, str], dict[str, int]] = {}
    for who, contest, name, party, v in out:
        votes.setdefault((kind(contest), name), {}).setdefault(contest, 0)
        votes[(kind(contest), name)][contest] += v
    home = {k: max(d, key=d.get) for k, d in votes.items()}
    out = [(who, home[(kind(contest), name)], name, party, v) for who, contest, name, party, v in out]
    want = [o for o in off if _ohio_contest(o[0][0]) and home.get((kind(o[0][0]), re.sub(r"^(DEM|REP|LIB|OPC|GRN|IND) | \([DRL]\)$", "", o[0][1]))) == o[0][0]]
    if want:
        print(f"  {pdf.name}: columns that do not add to a printed Totals row: {want[:6]}")
    return out


def _ohio_hart(pdf: Path) -> list[tuple[str, str, str, str, int]]:
    """A county "Statement of Votes Cast" PDF in the layout Union County prints: a contest title, a column
    header whose names wrap over three lines, then per precinct a heading ("01 ALLEN 1") and Normal /
    Absentee / Provisional rows of "votes pct" pairs, which are summed. The header is read from word
    positions (pdftotext -bbox-layout): words on a line closer than a word space apart form a run, and runs
    that start at the same x are one column. A narrow contest shares its page with a turnout block on the
    left (the contest starts at the right-hand "Reg."), and a wide one continues on the next page. Total
    Votes comes back as "__TOTAL__" for the caller's check."""
    import subprocess
    run = lambda flag: subprocess.run(["pdftotext", flag, str(pdf), "-"], capture_output=True, text=True, check=True).stdout  # noqa: E731
    word = re.compile(r'<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="[\d.]+">(.*?)</word>')
    cells: dict[tuple[str, str], dict[str, int]] = {}
    prec = None
    for html, text in zip(run("-bbox-layout").split("<page ")[1:], run("-layout").split("\f")):
        ws = [(float(a), float(b), float(c), t.replace("&amp;", "&").replace("&apos;", "'")) for a, b, c, t in word.findall(html)]
        reg = [w for w in ws if w[3] == "Reg."]
        if not reg:
            continue
        x0, y0 = max(reg)[0] - (12 if any(w[3] == "Counter" for w in ws) else 1), max(reg)[1]
        # Warren County's variant: "Counter Group | Ballots Cast | Reg. Voters | Total Votes | names…", the header
        # starts on the "Reg." line and runs down to the first "Precinct NAME 136" heading, whose Total row is read.
        counter = any(w[3] == "Counter" for w in ws)
        first_row = min((w[1] for w in ws if w[1] > y0 + 5 and w[0] < 120 and w[3] in ("Precinct", "Absentee", "Election", "Early", "Provisional", "Total")), default=y0 + 40)
        lo, hi = (y0 - 2, first_row - 2) if counter else (y0 - 12, y0 + 12)
        runs: list[list] = []
        for y in sorted({round(w[1]) for w in ws if lo <= w[1] <= hi}):
            cur = None
            for w in sorted(w for w in ws if round(w[1]) == y and w[0] >= x0):
                if cur and w[0] - cur[2] <= 4:
                    cur[2], cur[3] = w[2], cur[3] + " " + w[3]
                else:
                    cur = [w[0], y, w[2], w[3]]
                    runs.append(cur)
        # Union's header lines share a left edge; Warren's are centred over the column.
        at = (lambda r: (r[0] + r[2]) / 2) if counter else (lambda r: r[0])
        tol = 5 if counter else 3
        xs: list[float] = []
        for r in sorted(runs, key=at):
            if not any(abs(at(r) - x) <= tol for x in xs):
                xs.append(at(r))
        cols: list[str] = []
        for x in sorted(xs):
            c = " ".join(r[3] for r in sorted(runs, key=lambda r: r[1]) if abs(at(r) - x) <= tol)
            if cols and re.fullmatch(r"\([A-Z]{1,3}\)", c):
                cols[-1] += " " + c  # a party tag pushed off its name's left edge
            else:
                cols.append(c)
        above = [w for w in ws if y0 - 60 <= w[1] < lo - (0 if counter else 0) and (counter or w[1] > 90) and (counter or w[0] >= x0) and w[1] < y0 - 2]
        if not above:
            continue
        ty = max(round(w[1]) for w in above)
        title = " ".join(w[3] for w in sorted(above) if round(w[1]) == ty)
        page: dict[str, dict[str, int]] = {}
        prec = prec if counter else None  # Warren's precinct blocks run over the page break
        for line in text.split("\n"):
            s = line.strip()
            if counter:
                if m := re.match(r"Precinct (.+?) \d+$", s):
                    prec = m.group(1)
                    continue
                if s.startswith("All Precincts"):
                    prec = None  # the county's own totals follow
                    continue
                m = re.match(r"(Total)\s+(.*)$", s)
            else:
                m = re.match(r"(Normal|Absentee|Provisional)\s+(.*)$", s)
            if m:
                ints = [int(x.replace(",", "")) for x in m.group(2).split() if re.fullmatch(r"[\d,]+", x)]
                if counter:
                    ints = ints[1:]  # Ballots Cast stands left of "Reg."
                if prec is None or len(ints) - len(cols) not in (0, 2):
                    continue
                row = page.setdefault(prec, {})
                for c, v in zip(cols, ints[-len(cols):]):
                    row[c] = row.get(c, 0) + v
            elif not counter and re.match(r"\d\d [A-Z]", s):
                prec = s
            elif s.startswith("Total"):
                prec = None
        for who, row in page.items():
            cells.setdefault((title, who), {}).update(row)
    out = []
    for (title, prec), row in cells.items():
        for col, votes in row.items():
            if re.match(r"(Reg\.|Over|Under)", col):
                continue
            pm = re.search(r"\(([A-Z]{1,3})\)$", col)
            party = {"D": "DEM", "R": "REP", "L": "LIB", "O": "OPC"}.get(pm.group(1), "") if pm else ""
            name = "__TOTAL__" if col == "Total Votes" else "WRITE-IN" if col == "Write-in" or (pm and pm.group(1) == "WI") else re.sub(r"\s*\([A-Z]{1,3}\)$", "", col)
            out.append((prec, title, name, party, votes))
    return out


def _ohio_key_canvass(path: Path) -> list[tuple[str, str, str, str, int]]:
    """A county "Numbered Key Canvass" text file: per page a contest title, a two-column legend
    "01 = Amy Acton and David Pepper (DEM)   63157   52.91" (a long name wraps onto the next line), then one
    row per precinct, "00100 001 Ashley  147 23 197 …", with one number per key. Each key's precinct sum is
    checked against the legend's VOTES."""
    out, sums, printed = [], {}, {}
    for page in re.split(r"(?=RUN DATE:)", path.read_text(errors="replace")):
        lines = page.split("\n")
        at = next((i for i, x in enumerate(lines) if re.search(r"VOTES\s+PERCENT", x)), None)
        if at is None:
            continue
        title = next((x.strip() for x in lines[at + 1:] if x.strip()), "")
        keys: dict[str, str] = {}
        last = [None, None]
        for x in lines[at + 2:]:
            if re.match(r"\s*-{10,}", x):
                break
            cut = next((m.start() for m in re.finditer(r"\d\d = ", x) if m.start() > 40), len(x))  # where the right-hand column starts
            for side, part in enumerate((x[:cut], x[cut:])):
                if m := re.match(r"\s*(\d\d) = (.*?)(?:\s{2,}(\d+)\s|\s*$)", part + " "):
                    keys[m.group(1)], last[side] = m.group(2).strip(), m.group(1)
                    if m.group(3):
                        printed[(title, m.group(1))] = int(m.group(3))
                elif part.strip() and last[side] and not re.search(r"\d{2,}", part):
                    keys[last[side]] += " " + part.strip()
        order = sorted(keys)
        for x in lines:
            if m := re.match(r"^\d{5} \d{3} (.+?)\s{2,}([\d ]+)$", x.rstrip()):
                nums = m.group(2).split()
                if len(nums) != len(order):
                    continue
                for k, v in zip(order, nums):
                    name = keys[k]
                    if re.search(r"OVER VOTES|UNDER VOTES", name):
                        continue
                    pm = re.search(r"\(([A-Z]{1,3})\)\s*$", name)
                    party = pm.group(1) if pm and pm.group(1) != "W" else ""
                    cand = "WRITE-IN" if (pm and pm.group(1) == "W") or name == "WRITE-IN" else re.sub(r"\s*\([A-Z]{1,3}\)\s*$", "", name)
                    out.append((m.group(1).strip(), title, cand, party, int(v)))
                    sums[(title, k)] = sums.get((title, k), 0) + int(v)
    off = {k: (sums.get(k), v) for k, v in printed.items() if k in sums and sums[k] != v and _ohio_contest(k[0])}
    if off:
        print(f"  {path.name}: keys that do not add to the legend's VOTES: {off}")
    return out


def ohio_2026() -> None:
    """County boards of elections, official canvass (complete by Nov 24, 2026). The state has not published a
    statewide precinct file, so this reads whatever county files are in raw/official/oh/ and the state is
    partial until all 88 are there. Files are named {county number}_{county}.{ext}; the number (1-88,
    alphabetical) gives the FIPS code. All vote types are already in the precinct. The U.S. Senate race is
    the unexpired-term election, Ohio's only one. Layouts:
      .pdf          four report layouts, told apart by the first page: _ohio_precinct_report, _ohio_sovc,
                    _ohio_table_report and _ohio_hart above
      .txt          "Numbered Key Canvass" (_ohio_key_canvass above)
      .xlsx / .csv  "ElectionResultsCSV", the counties' standard precinct export: three header rows (contest /
                    party / "Party Name"), then one row per precinct: COUNTY NUMBER, PRECINCT CODE, PRECINCT
                    NAME, REGISTERED VOTERS, TOTAL VOTERS, one column per candidate. The last rows (COUNTY
                    TOTALS, code ZZZ, and notes with no code) are left out.
      .json         Enhanced Voting export (app.enhancedvoting.com/cdn/results/{county}/export-{election}.json):
                    ballotItems → ballotOptions → precinctResults.
    Sources (county results pages are listed at ohiosos.gov/directories/local-election-results):
      18 Cuyahoga  app.enhancedvoting.com/cdn/results/cuyahoga-county-oh/export-GE2026.json
      25 Franklin  vote.franklincountyohio.gov/election-info/2026 "Official Results - by Precinct (XLSX)"
      77 Summit    app.enhancedvoting.com/cdn/results/summit-county-oh/export-Nov2026General.json
      13 Clermont  boe.clermontcountyohio.gov/election_results/ "Precinct Report - Official Results" (OPrecinct.pdf)
      54 Mercer    mercercountyoh.gov board-of-elections-election-results "General Detail OFFICIAL"
      62 Ottawa    boe.ottawa.oh.gov/current-results/ "Precinct Level Official Summary"
      17 Crawford  crawfordcountyohioboe.gov/election-results/ "Official Precinct Results (SOVC) 11-3-2026"
      47 Lorain    voteloraincountyohio.gov/election-results-1/2026-general-election-information "Canvass"
      59 Morrow    boe.morrowcountyohio.gov/new_page/index.php "November 3, 2026 SOVC Official Results"
      21 Delaware  vote.delawarecountyohio.gov "Number Key Canvass" (Number_Key_Canvass_421Official.txt)
      30 Guernsey  boe.guernseycounty.gov/documents/ "Official November 3, 2026 General Election SOVC Report"
      32 Hancock   hancockcountyohioelections.gov/2026-november-general-precinct-by-precinct/ (2026-GEN-SOVC.pdf)
      80 Union     unioncountyohio.gov/departments/boe/boe-election-results "Official Statement of Votes Cast"
      83 Warren    vote.warrencountyohio.gov "Official Election Results and Statement of Ballots Cast" (PDF)
      85 Wayne     waynecountyoh.gov/gen26results/ "Gen-26-OFFICIAL-StatementOfVotesCastRPT.pdf"
    """
    import json
    # The 2024 map names a precinct "COLS 01-A" and keeps the county's precinct code in its id ("… (AAN)").
    # Where a county file carries the same code, the map's own name is used, so the join is exact.
    code_name: dict[tuple[str, str], str] = {}
    map_names: dict[str, set[str]] = {}
    for line in (ROOT / "data-entry" / "precincts" / "anchor" / "OH.geojsonl").open():
        a = json.loads(line)
        a = a.get("properties", a)
        if m := re.search(r"\(([A-Z]{3})\)$", a["geoid"]):
            code_name[(a["county"], m.group(1))] = a["name"]
        map_names.setdefault(a["county"], set()).add(a["name"])

    def tidy(name: str) -> str:
        name = re.sub(r"\s+", " ", name).strip()
        name = re.sub(r"^\d{2,4} ", "", name)  # Summit numbers its precincts: "001 AKRON 1-A" (Guernsey prints one as "0014")
        return re.sub(r"\s+-", "-", name)  # Cuyahoga: "BAY VILLAGE -01-A"

    def on_map(fp: str, name: str) -> str:
        """The map's spelling where the county's is its start: "BAY 1" → "BAY 1 (PCS)"."""
        names = map_names.get(fp, set())
        if name in names:
            return name
        if fp == "39169" and (m := re.match(r"^\d\d-\d\d-([A-Z]+) (\d+)([A-Z])?\b", name)) and m.group(1) in OH_WAYNE:
            stem = f"PRECINCT {OH_WAYNE[m.group(1)]} {m.group(2)}" + (f"-{m.group(3)}" if m.group(3) else "")
            hit = [n for n in names if n == stem or n.startswith(stem + " ")]
            if len(hit) == 1:
                return hit[0]
        longer = [n for n in names if n.startswith(name + " (")]
        if len(longer) == 1:
            return longer[0]
        key = re.sub(r"[^A-Z0-9]", "", name)  # "LONDONDERRY/WASHINGT ON" → the map's "PRECINCT LONDONDERRY/WASHINGTON"
        same = [n for n in names if re.sub(r"[^A-Z0-9]", "", re.sub(r"^PRECINCT ", "", n)) == key]
        if len(same) == 1:
            return same[0]
        words = {"E": "EAST", "W": "WEST", "N": "NORTH", "S": "SOUTH", "VLG": "VILLAGE", "TWP": "TOWNSHIP", "PRECINCT": ""}
        spell = lambda n: re.sub(r"[^A-Z0-9]", "", " ".join(words.get(t, t) for t in re.split(r"[ \-]", n)))  # noqa: E731
        same = [n for n in names if spell(n) == spell(name)]
        return same[0] if len(same) == 1 else name

    # Some county reports print no party: the site's 2026 roster names each district's Democrat and Republican.
    roster: dict[tuple[str, str, str], str] = {}
    with open(ROOT / "data-entry" / "results-2026" / "races.csv", newline="") as fh:
        import csv
        for r in csv.DictReader(fh):
            office = {"house": "USH", "state_senate": "SLDU", "state_house": "SLDL"}.get(r["office"])
            if r["state"] == "OH" and office:
                for col, party in (("dem_candidate", "DEM"), ("rep_candidate", "REP")):
                    if r[col].strip():
                        roster[(office, re.sub(r"-P\d+$", "", r["seat"]), re.sub(r"[^A-Z]", "", re.sub(r",? (JR|SR|II|III)\.?$", "", r[col].upper()).split()[-1]))] = party

    rows = []
    # The Secretary of State's official canvass by precinct (ohiosos.gov, "Statewide Races by Precinct",
    # downloaded by hand: the site refuses scripts) → raw/official/oh/statewide-races-by-precinct.xlsx. When
    # it is there, it is the whole state and the county files below are not read. Sheets "Statewide Offices",
    # "U.S. Congress" and "General Assembly": a row of contest titles (merged across their candidates), a row
    # of candidates ("Sherrod Brown (D)"; "(WI)*" write-ins carry no precinct votes), Total and Percentage
    # rows, then a row per precinct with the county's precinct code, which is the code in the map's ids. A
    # precinct outside a district prints 0 for it: a contest is kept for a precinct only where it has votes.
    state_file = RAW / "official" / "oh" / "statewide-races-by-precinct.xlsx"
    if state_file.exists():
        import openpyxl
        county_fp = {}
        with open(ROOT / "data" / "county_template.csv", newline="") as fh:
            import csv
            for r in csv.DictReader(fh):
                if r["state"] == "OH":
                    county_fp[re.sub(r"[^a-z]", "", r["county_name"].lower().replace(" county", ""))] = r["county_id"].zfill(5)
        wb = openpyxl.load_workbook(state_file, read_only=True, data_only=True)
        printed: dict[tuple[str, str, str, str], int] = {}
        for sheet in ("Statewide Offices", "U.S. Congress", "General Assembly"):
            it = wb[sheet].iter_rows(values_only=True)
            titles, cands, totals = next(it), next(it), next(it)
            cols, title = [], ""
            for j in range(8, len(cands)):
                title = str(titles[j]).strip() if j < len(titles) and titles[j] else title
                c = _ohio_contest(title)
                label = re.sub(r"\s+", " ", str(cands[j] or "")).strip()
                if not c or not label or "(WI)" in label:
                    continue
                m = re.match(r"^(.*?)\s*\(([A-Z])\)$", label)
                name, party = (m.group(1), {"D": "DEMOCRAT", "R": "REPUBLICAN", "L": "LIBERTARIAN"}.get(m.group(2), m.group(2))) if m else (label, "")
                cols.append((j, c[0], c[1].lstrip("0"), _ohio_name(c[0], name), party))
                printed[(c[0], c[1].lstrip("0"), _ohio_name(c[0], name), party)] = int(totals[j] or 0)
            for r in it:
                if not r or not r[0] or not r[2]:
                    continue
                fp = county_fp[re.sub(r"[^a-z]", "", str(r[0]).lower())]
                pname = code_name.get((fp, str(r[2]).strip().upper()), tidy(str(r[1])).upper())
                live = {(o, d_) for j, o, d_, _, _ in cols if (r[j] or 0)}
                for j, office, dist, cand, party in cols:
                    if (office, dist) in live:
                        rows.append((fp, str(r[0]).upper(), pname, office, dist, cand, party, False, "TOTAL", r[j] or 0))
        df = pd.DataFrame(rows, columns=COLS)
        got = df.groupby(["office", "district", "candidate", "party"])["votes"].sum().to_dict()
        off = {k: (got.get(k, 0), v) for k, v in printed.items() if got.get(k, 0) != v}
        print("OH 2026 statewide file:", df["county"].nunique(), "counties,", df.groupby("county")["precinct"].nunique().sum(), "precincts;", df.groupby("office")["votes"].sum().astype(int).to_dict())
        print("  candidates whose precincts do not add to the printed Total:", len(off), list(off.items())[:5])
        write("OH", 2026, df)
        return
    files = sorted(f for f in (RAW / "official" / "oh").iterdir() if f.suffix.lower() in (".xlsx", ".csv", ".json", ".pdf", ".txt") and re.match(r"\d+_", f.name))
    for f in files:
        fp = f"39{2 * int(f.name.split('_')[0]) - 1:03d}"
        n0 = len(rows)
        if f.suffix.lower() in (".pdf", ".txt"):
            import subprocess
            first = early = ""
            if f.suffix.lower() == ".pdf":
                first = subprocess.run(["pdftotext", "-l", "1", str(f), "-"], capture_output=True, text=True).stdout.lstrip()
                early = subprocess.run(["pdftotext", "-l", "4", str(f), "-"], capture_output=True, text=True).stdout
            parsed = _ohio_key_canvass(f) if f.suffix.lower() == ".txt" else _ohio_sovc(f) if first.startswith("Page:") else _ohio_hart(f) if "Statement of Votes Cast" in early or "Counter" in early else _ohio_table_report(f) if re.search(r"VOTE FOR \d", early) else _ohio_precinct_report(f)
            check: dict[tuple[str, str], list[int]] = {}
            for prec, contest, cand, party, votes in parsed:
                c = _ohio_contest(contest)
                if not c or prec is None:
                    continue
                k = check.setdefault((prec, contest), [0, -1])
                if cand == "__TOTAL__":
                    k[1] = votes
                    continue
                k[0] += votes
                cand = "WRITE-IN" if cand.upper().startswith("WRITE-IN") else _ohio_name(c[0], cand)
                if c[0] == "GOV" and party in OH_GOV:  # a table report keeps only the start of a long ticket
                    cand = OH_GOV[party]
                party = party or OH_TICKET.get(cand.split()[-1], "")
                party = party or roster.get((c[0], c[1], re.sub(r"[^A-Z]", "", cand.split()[-1])), "")
                rows.append((fp, "", on_map(fp, tidy(prec).upper()), c[0], c[1], cand, OH_PARTY.get(party, party), "WRITE" in cand, "TOTAL", votes))
            off = [k for k, (got, want) in check.items() if want >= 0 and got != want]
            print(f"  {f.name}: {len({r[2] for r in rows[n0:]})} precincts, {len(rows) - n0} rows" + (f"; {len(off)} precinct-contests do not add to the printed Total Votes, e.g. {off[:3]}" if off else ""))
            continue
        if f.suffix.lower() == ".json":
            d = json.loads(f.read_text())
            for item in d["results"]["ballotItems"]:
                c = _ohio_contest(item["name"])
                if not c:
                    continue
                for o in item["ballotOptions"]:
                    cand = _ohio_name(c[0], o["name"])
                    party = (o.get("politicalParty") or "").upper()
                    for p in o.get("precinctResults") or []:
                        rows.append((fp, "", tidy(p["name"]), c[0], c[1], cand, OH_PARTY.get(party, party), "WRITE" in cand, "TOTAL", p["voteCount"]))
            print(f"  {f.name}: {len(rows) - n0} rows ({d.get('createdAt', '')[:10]})")
            continue
        t = pd.read_excel(f, header=None, dtype=str) if f.suffix.lower() == ".xlsx" else pd.read_csv(f, header=None, dtype=str, encoding="latin-1")
        t = t.fillna("")
        if str(t.iat[0, 0]).strip().upper() != "COUNTY NUMBER":
            print("  skipped (not the standard export):", f.name)
            continue
        body = t.iloc[3:]
        body = body[(body[1].str.strip() != "") & (body[1].str.strip().str.upper() != "ZZZ")]
        pnames = [code_name.get((fp, code.strip().upper()), tidy(nm)) for code, nm in zip(body[1], body[2])]
        for j in range(5, t.shape[1]):
            name, party, cand = (re.sub(r"\s+", " ", str(t.iat[i, j])).strip() for i in (0, 1, 2))
            c = _ohio_contest(name)
            if not c:
                continue
            cand = _ohio_name(c[0], re.sub(rf"^{re.escape(party)}\s+", "", cand) if party else cand)
            v = pd.to_numeric(body[j].str.replace(",", ""), errors="coerce")
            for pname, votes in zip(pnames, v):
                if pd.notna(votes):  # blank = the precinct is outside the district
                    rows.append((fp, "", pname, c[0], c[1], cand, OH_PARTY.get(party.upper(), party.upper()), "WRITE" in cand, "TOTAL", votes))
        print(f"  {f.name}: {len(body)} precincts, {len(rows) - n0} rows")
    df = pd.DataFrame(rows, columns=COLS)
    # A table report keeps only the start of a long name ("SHERROD"): take the full name another county prints
    # for the same office, district and party.
    full = df.groupby(["office", "district", "party"])["candidate"].unique()
    fix = {}
    for (office, district, party), names in full.items():
        for short in names:
            longer = [n for n in names if n != short and n.startswith(short + " ")]
            if party and len(longer) == 1:
                fix[(office, district, party, short)] = longer[0]
    if fix:
        df["candidate"] = [fix.get((o, d_, p_, c_), c_) for o, d_, p_, c_ in zip(df["office"], df["district"], df["party"], df["candidate"])]
    print("OH 2026", df["county"].nunique(), "of 88 counties;", df.groupby("office")["votes"].sum().astype(int).to_dict())
    write("OH", 2026, df)


ME_COUNTY = {"AND": "23001", "ARO": "23003", "CUM": "23005", "FRA": "23007", "HAN": "23009", "KEN": "23011", "KNO": "23013", "LIN": "23015", "OXF": "23017",
             "PEN": "23019", "PIS": "23021", "SAG": "23023", "SOM": "23025", "WAL": "23027", "WAS": "23029", "YOR": "23031"}


def maine_cd2_2018() -> None:
    """MEDSL has no rows for Maine's 2nd district in 2018 (the ranked-choice race). The Secretary of State's workbook
    of first choices by town and ward (maine.gov/sos/sites/maine.gov.sos/files/content/assets/Rep-congress-results.xlsx,
    saved as raw/official/me/2018_cd2_Rep-congress-results.xlsx) is appended to MEDSL's Maine 2018 file. Overseas ballots
    are one statewide line with no county."""
    x = pd.read_excel(RAW / "official" / "me" / "2018_cd2_Rep-congress-results.xlsx", sheet_name=0, header=None, dtype=str).fillna("")
    names, parties = list(x.iloc[0]), list(x.iloc[2])
    cols = [(j, names[j].upper().strip(), {"DEM": "DEMOCRAT", "REP": "REPUBLICAN", "IND": "INDEPENDENT"}.get(parties[j].upper().strip(), parties[j].upper())) for j in range(4, len(names)) if names[j] and names[j] not in ("BLK", "TBC", "TBC by Town")]
    rows = []
    for i in range(3, len(x)):
        r = list(x.iloc[i])
        town = r[2].strip()
        if not town:
            continue  # the grand-total line
        for j, name, party in cols:
            if re.fullmatch(r"\d+", r[j]):
                rows.append((ME_COUNTY.get(r[1].strip().upper(), ""), town.upper(), f"{town} {r[3]}".strip() if r[3] and r[3] != "1-1" else town, "USH", "2", name, party, False, "TOTAL", int(r[j])))
    add = pd.DataFrame(rows, columns=["county", "jurisdiction", "precinct", "office", "district", "candidate", "party", "writein", "mode", "votes"])
    f = RAW / "medsl" / "2018" / "by_state" / "ME.parquet"
    cur = pd.read_parquet(f)
    cur = cur[~((cur["office"] == "USH") & (cur["district"].astype(str).str.lstrip("0") == "2"))]
    pd.concat([cur, add[cur.columns]], ignore_index=True).to_parquet(f, index=False)
    print("ME 2018 CD2", len(add), add.groupby("candidate")["votes"].sum().to_dict())


def main() -> None:
    st, year = sys.argv[1].upper(), int(sys.argv[2])
    if (st, year) == ("ME", 2018):
        maine_cd2_2018()
        return
    if (st, year) == ("ND", 2026):
        north_dakota_2026()
    elif (st, year) == ("OH", 2026):
        ohio_2026()
    elif (st, year) == ("OK", 2026):
        oklahoma_2026()
    elif (st, year) == ("KY", 2026):
        kentucky_2026()
    elif (st, year) == ("TN", 2026):
        tennessee_2026()
    elif (st, year) == ("AR", 2026):
        arkansas_2026()
    elif (st, year) == ("WV", 2026):
        west_virginia_2026()
    elif (st, year) == ("IN", 2026):
        indiana_2026()
    elif (st, year) == ("FL", 2026):
        florida_2026()
    elif (st, year) == ("WI", 2026):
        wisconsin_2026()
    elif (st, year) == ("VA", 2026):
        virginia(year)
    elif year == 2026:
        results_2026(st)
    elif st == "VA":
        virginia(year)
    elif (st, year) == ("KS", 2022):
        kansas_house_2022()
    else:
        sys.exit(f"no adapter for {st} {year}")


if __name__ == "__main__":
    main()
