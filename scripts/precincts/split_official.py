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

  2012–2015 legislature gaps (docs/LEG_2012_2015_SOURCES.md), written as {ST}.official.parquet and built with
  build_results_medsl.py {year} {ST} --variant official --only SLDU,SLDL (the third-party inputs stay as they are):
  OK 2014             the same State Election Board precinct export as 2026, downloaded by hand → raw/official/ok/2014/
  GA 2014             Secretary of State precinct zip (sos.ga.gov historical results, downloaded by hand): one Clarity
                      detail.xml per county → raw/official/ga/2014/ (georgia_clarity)
  AZ 2012 2014        Secretary of State county result files (apps.azsos.gov/results/{year}/general/, downloaded by
                      hand) → raw/official/az/{year}/; five vendor layouts (arizona_counties)

  python3 scripts/precincts/split_official.py VA 2023
"""
from __future__ import annotations

import csv
import json
import unicodedata
import re
import sys
from pathlib import Path

import pandas as pd
from collections import defaultdict

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data-entry" / "precincts" / "raw"
COLS = ["county", "jurisdiction", "precinct", "office", "district", "candidate", "party", "writein", "mode", "votes"]


PORTER_IN = {"BNE": "BOONE", "CEN": "CENTER", "JAC": "JACKSON", "LIB": "LIBERTY", "MOR": "MORGAN", "PLE": "PLEASANT", "PNE": "PINE", "POR": "PORTER",
             "PTG": "PORTAGE", "UNN": "UNION", "WAS": "WASHINGTON", "WST": "WESTCHESTER"}
# Louisa County, Virginia renamed its precincts and kept the numbers: each of the 14 has the 2024 precinct's share of
# the county's vote and party split (checked 2026-12-31). The map's names by number.
LOUISA_VA = {"101": "Zion", "102": "Mechanicsville", "501": "Fredericks Hall", "502": "Cuckoo", "503": "Cuckoo", "601": "Bumpass", "701": "Sheltons Mill", "702": "South Anna"}


def county_names_2026(st: str, county: pd.Series, name: pd.Series) -> pd.Series:
    """One county's way of printing its 2026 precincts, put in the 2024 map's names (found 2026-12-31: their lines paired
    with nothing and the votes stood in whatever precinct is named like the county)."""
    name = name.astype(str)
    if st == "IN":   # Porter: "Cen 05" is the map's "0009 CENTER 5"
        hit = county == "18127"
        import json
        anchors = json.loads((ROOT / "data-entry" / "precincts" / "anchors" / "IN.json").read_text())["precincts"]
        full = {q["name"][5:].upper(): q["name"] for q in anchors.values() if q["county"] == "18127"}
        plain = name[hit].str.upper().str.replace(r"^([A-Z]{3}) 0*(\d+)$", lambda m: f"{PORTER_IN.get(m[1], m[1])} {m[2]}", regex=True)
        name = name.where(~hit, plain.map(full).reindex(name.index).fillna(name))
    if st == "MN":   # Washington: the state gave eleven precincts new codes in 2026, in the order of their names (checked by size and party)
        moved = {"0280": "SCANDIA", "0285": "ST. MARY'S POINT", "0290": "ST. PAUL PARK P-1", "0295": "ST. PAUL PARK P-2", "0300": "ST. PAUL PARK P-3",
                 "0305": "STILLWATER W-1 P-1", "0310": "STILLWATER W-2 P-2", "0315": "STILLWATER W-3 P-3", "0320": "STILLWATER W-4 P-4",
                 "0325": "STILLWATER TWP. P-1", "0330": "STILLWATER TWP. P-2"}
        name = name.where(county != "27163", name.map(lambda n: moved.get(n, n)))
    if st == "NE":   # Dakota: "Ward 3 South Sioux City" is "03 - SSC Ward 3"
        hit = county == "31043"
        name = name.where(~hit, name.str.replace(r"^Ward (\d) South Sioux City$", r"0\1 - SSC Ward \1", regex=True, flags=re.I))
    if st == "AR":   # Lonoke: the county's own precincts ("011 CABOT CITY WARD 2") are parts of the map's wards and townships
        hit = county == "05085"
        name = name.where(~hit, name.str.replace(r"^\d{3} (?=[A-Z])", "", regex=True))
    if st == "VA":
        hit = county == "51109"
        name = name.where(~hit, name.str.replace(r"^(\d{3}) - .*$", lambda m: f"{m[1]} - {LOUISA_VA[m[1]]}" if m[1] in LOUISA_VA else m[0], regex=True))
    if st == "GA":   # Oconee went from eight precincts to four: three of them are no precinct of the map
        hit = (county == "13219") & name.str.upper().str.startswith("OCONEE ")
        name = name.where(~hit, "COUNTYWIDE (NEW PRECINCT " + name.str.upper().str.slice(7) + ")")
    return name


def write(st: str, year: int, df: pd.DataFrame, append: bool = False, variant: str = "") -> None:
    dest = RAW / "medsl" / str(year) / "by_state"
    dest.mkdir(parents=True, exist_ok=True)
    path = dest / (f"{st}.{variant}.parquet" if variant else f"{st}.parquet")
    df = df[COLS].copy()
    # 2026 files whose "jurisdiction" is only the county's name again: that name is no town. The builder keeps an
    # unpaired line inside the precincts of its jurisdiction, so Maricopa County's new precincts went to the town of
    # Maricopa's, Clinton County's (New York) to the town of Clinton's, Jasper County's (Missouri) absentee votes to
    # the town of Jasper's (found 2026-12-31). Alaska's is the House district and Wisconsin's the municipality.
    if year == 2026 and st not in ("AK", "WI"):
        named = df[df["jurisdiction"].astype(str) != ""]
        one = named.groupby("county")["jurisdiction"].nunique()
        many = named.groupby("county")["precinct"].nunique()
        df.loc[df["county"].isin(set(one[one == 1].index) & set(many[many > 1].index)), "jurisdiction"] = ""
    if year == 2026:
        df["precinct"] = county_names_2026(st, df["county"], df["precinct"])
    # President: counties spell the ticket many ways ("OBAMA/BIDEN", "BARACK OBAMA AND JOE BIDEN", "OBAMA") and some
    # print no party; the two major tickets are one name and party each (2026-12-20, the 2012 president).
    df.loc[df["office"].isin(["PRES", "USS", "USS_S", "GOV"]), "district"] = ""  # statewide offices: some files carry the row's legislative district
    at_large = {"AK", "DE", "MT", "ND", "SD", "VT", "WY"}  # one seat in 2012–2015: an unnumbered House row is district 1
    if st in at_large:
        df.loc[(df["office"] == "USH") & (df["district"].astype(str).str.strip() == ""), "district"] = "1"
    pres = df["office"] == "PRES"
    if pres.any():
        up = df.loc[pres, "candidate"].astype(str).str.upper()
        for key, name, party in (("OBAMA", "BARACK OBAMA", "DEMOCRAT"), ("ROMNEY", "MITT ROMNEY", "REPUBLICAN")):
            hit = up.str.contains(key, regex=False)
            df.loc[hit[hit].index, ["candidate", "party"]] = [name, party]
    # Governor and Senate tickets (2026-12-20, the OpenElections pass): Florida 2014 prints "CRIST / TADDEO" in most
    # counties and "CHARLIE CRIST" in others. Within an office and party, names whose first person shares a surname
    # are one candidate, under the fullest name without a running mate.
    sw = df["office"].isin(["GOV", "USS", "PRES"]) & ~df["writein"].astype(bool)
    if sw.any():
        def lead_surname(n: str) -> str:
            first = re.split(r"\s*/\s*|\s+AND\s+|\s*&\s*", str(n).upper())[0]
            words = [w for w in re.sub(r"[^A-Z' -]", " ", first).split() if w not in ("JR", "SR", "II", "III")]
            return words[-1] if words else ""
        sub = df.loc[sw, ["office", "district", "party", "candidate"]].copy()
        sub["key"] = [lead_surname(n) for n in sub["candidate"]]
        for (_o, _d, _p, key), grp in sub.groupby(["office", "district", "party", "key"]):
            names = set(grp["candidate"])
            if len(names) > 1 and key:
                plain = [n for n in names if "/" not in n and " AND " not in n.upper()]
                df.loc[grp.index, "candidate"] = max(plain or names, key=len)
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
    # The export's layout, not its year, says where a write-in count is: since 2023 (a CandidateName column) a
    # "WRITE IN VOTES" line carries its count in WriteInVote and 0 or blank in TOTAL_VOTES; before (FirstName, LastName)
    # a write-in line carries its count in TOTAL_VOTES and WriteInVote is a 0/1 flag (found 2026-12-31: 2023 and 2025
    # had been read as the flag, so every write-in count was 0).
    counts = "CandidateName" in d.columns
    wi = name.str.upper().str.strip().eq("WRITE IN VOTES") if counts else d["WriteInVote"].isin(["1", "True", "true"])
    write("VA", year, pd.DataFrame({
        "county": "51" + d["LocalityCode"].str.zfill(3), "jurisdiction": d["LocalityName"].str.upper(), "precinct": d["PrecinctName"].str.strip(), "office": office,
        "district": [(x.strip().lstrip("0") if o == "USH" else x.strip()) if o not in ("GOV", "USS") else "" for x, o in zip(d["DistrictName"], office)], "candidate": name.str.upper().str.strip(),
        # 2026: a "WRITE IN VOTES" line leaves TOTAL_VOTES blank and carries its count in WriteInVote.
        "party": d["Party"].str.upper().str.strip(), "writein": wi, "mode": "TOTAL", "votes": d["WriteInVote"].where(wi, d["TOTAL_VOTES"]) if counts else d["TOTAL_VOTES"],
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


PA_WORD = {"N": "NORTH", "S": "SOUTH", "E": "EAST", "W": "WEST", "NE": "NORTHEAST", "NW": "NORTHWEST", "SE": "SOUTHEAST", "SW": "SOUTHWEST",
           "U": "UPPER", "L": "LOWER", "M": "MIDDLE", "MT": "MOUNT", "ST": "SAINT"}
PA_DROP = {"W", "D", "P", "X", "WD", "BOR", "BORO", "BOROUGH", "TWP", "TWSP", "TOWNSHIP", "CITY", "WARD", "DISTRICT", "PRECINCT", "DIST", "OF"}
# A borough and a township of one name, told apart only by the map's running code: the line's name → the map's text
# (settled on their 2024 votes, which differ by a fifth or more).
PA_TWINS = {"42003": {"Baldwin Tp Dist 1": "BALDWIN D 1-:-110", "Baldwin Tp Dist 2": "BALDWIN D 2-:-120", "Baldwin Br Dist 1": "BALDWIN D 1-:-130",
                      "Baldwin Br Dist 2": "BALDWIN D 2-:-140", "McDonald": "MC DONALD D 5-:-3340"},
            "42039": {"VENANGO TWP": "VENANGO-:-570", "VENANGO BORO": "VENANGO-:-580", "WOODCOCK TWP": "WOODCOCK-:-660", "WOODCOCK BORO": "WOODCOCK-:-670"},
            "42049": {"NORTH EAST BOR WARD 1": "NORTH EAST W 1-:-1340", "NORTH EAST BOR WARD 2": "NORTH EAST W 2-:-1350",
                      "NORTH EAST TWP DISTRICT 1": "NORTH EAST D 1-:-1320", "NORTH EAST TWP DISTRICT 2": "NORTH EAST D 2-:-1330"},
            "42103": {"MILFORD TWP": "MILFORD-:-90", "MILFORD BORO": "MILFORD-:-100"}}
PA_NUMBER = {w: str(i % 10 + 1) for i, w in enumerate("FIRST SECOND THIRD FOURTH FIFTH SIXTH SEVENTH EIGHTH NINTH".split())} | {"TENTH": "10"} | {
    w: str(i + 1) for i, w in enumerate("ONE TWO THREE FOUR FIVE SIX SEVEN EIGHT NINE TEN".split())}
# Lancaster County prints a four-digit code and a clipped name ("3301 E COC-SMK"): the code's first two digits are the
# municipality, here with the start of its map names; the rest is a number or the first letters or initials of the precinct.
LANCASTER = {"10": "ADAMSTOWN", "11": "AKRON X ", "12": "CHRISTIANA", "13": "COLUMBIA W ", "14": "DENVER", "15": "EAST PETERSBURG X ", "16": "ELIZABETHTOWN W ",
             "17": "EPHRATA W ", "18": "LITITZ W ", "19": "MANHEIM W ", "20": "MARIETTA W ", "21": "MILLERSVILLE D ", "23": "MT. JOY W ", "24": "MOUNTVILLE",
             "25": "NEW HOLLAND X ", "26": "QUARRYVILLE", "27": "STRASBURG D ", "28": "TERRE HILL", "29": "BART", "30": "BRECKNOCK D ", "31": "CAERNARVON",
             "32": "CLAY X ", "33": "EAST COCALICO X ", "34": "WEST COCALICO X ", "35": "COLERAIN", "36": "CONESTOGA", "37": "CONOY", "38": "EAST DONEGAL X ",
             "39": "WEST DONEGAL D ", "40": "DRUMORE", "41": "EAST DRUMORE", "42": "EARL D ", "43": "EAST EARL X ", "44": "WEST EARL X ", "45": "EDEN",
             "46": "ELIZABETH", "47": "EPHRATA D ", "48": "FULTON", "49": "EAST HEMPFIELD X ", "50": "WEST HEMPFIELD X ", "51": "EAST LAMPETER D ",
             "52": "WEST LAMPETER X ", "53": "LANCASTER D ", "54": "LEACOCK", "55": "UPPER LEACOCK D ", "56": "LITTLE BRITAIN", "57": "MANHEIM D ", "58": "MANOR X ",
             "59": "MARTIC D ", "60": "MT. JOY D ", "61": "PARADISE", "62": "PENN D ", "63": "PEQUEA D ", "64": "PROVIDENCE X ", "65": "RAPHO X ", "66": "SADSBURY",
             "67": "SALISBURY D ", "68": "STRASBURG", "69": "WARWICK D "}


def lancaster_names(names: list[str], tails: list[str]) -> dict[str, str]:
    """Lancaster County's printed precincts → the map's id tails. A precinct pairs only where one map name fits it and
    it alone fits that name: numbers first, then a shared beginning, then letters in order ("SMK", SMOKESTOWN)."""
    bare = {x: x.rsplit("-:-", 1)[0] for x in tails}
    out: dict[str, str] = {}
    groups: dict[str, list[tuple[str, str]]] = {}
    for n in names:
        m = re.match(r"(\d\d)(\d\d) (.+)$", n.upper())
        if not m:
            continue
        if m[3].startswith("CITY "):
            groups.setdefault("LANCASTER W ", []).append((n, m[3][5:]))
        elif m[1] in LANCASTER:
            whole = LANCASTER[m[1]]
            digits = re.search(r"\d+(?:-\d+)?$", m[3])
            groups.setdefault(whole, []).append((n, "" if not whole.endswith(" ") else digits[0] if digits else m[3].rsplit("-", 1)[-1]))

    def in_order(short: str, full: str) -> bool:
        it = iter(full)
        return full[:1] == short[:1] and all(ch in it for ch in short)

    for start, mine in groups.items():
        if not start.endswith(" "):
            free = {x: "" for x, b in bare.items() if b == start}
        else:
            free = {x: b[len(start):] for x, b in bare.items() if b.startswith(start)}
        number = lambda r: "-".join(str(int(d)) for d in re.findall(r"\d+", r)) if re.fullmatch(r"\d+(?: P \d+)?", r) else None  # noqa: E731
        letters = lambda r: re.sub(r"[^A-Z]", "", r.upper())  # noqa: E731
        left = dict(mine)
        for n, s in list(left.items()):   # Manor's "EST" is New East, its "NEW" the precinct "Manor,New"
            left[n] = {"5804": "MANORNEW", "5807": "NEWEAST"}.get(n[:4], s)
        for fits in (lambda s, r: s == "" and r == "", lambda s, r: number(r) == s, lambda s, r: s.isalpha() and letters(r) == s,
                     lambda s, r: s.isalpha() and letters(r).startswith(s), lambda s, r: s.isalpha() and in_order(s, letters(r))):
            again = True
            while again:
                again = False
                for n, s in list(left.items()):
                    hit = [x for x, r in free.items() if fits(s, r)]
                    if len(hit) == 1 and sum(fits(s2, free[hit[0]]) for s2 in left.values()) == 1:
                        out[n], again = hit[0], True
                        del left[n], free[hit[0]]
    return out


def illinois_names(d: pd.DataFrame) -> pd.Series:
    """Illinois' county files name a precinct as the map does, less a part the map adds: the ballot style after a dash
    ("ADDISON 001-0152" in DuPage, "CHANNAHON PCT 001-STYLE 1" in Will, "AK01 - 1" in Peoria), an apostrophe, or a
    running number before the name and a zero before the precinct's (Champaign's "0010 CITY OF CHAMPAIGN 01"); Rockford's board writes ward and precinct as "0101"
    for the map's "WARD 1 PRECINCT 1". A line whose name is one map precinct's under those rules takes the map's
    name; any other keeps its own and is spread by the builder."""
    import json
    meta = json.loads((ROOT / "data-entry" / "precincts" / "anchors" / "IL.json").read_text())["precincts"]
    key = lambda x: re.sub(r"\s+", " ", str(x).upper().replace("'", "")).strip()
    full, short = {}, {}
    for m in meta.values():
        county, name = str(m["county"]).zfill(5), str(m["name"])
        full[county, key(name)] = name
        short.setdefault((county, key(re.split(r"\s*-", name)[0])), set()).add(name)

    def one(county, name):
        county, k = str(county).zfill(5), key(name)
        tries = [k, re.sub(r"^\d{4} ", "", k)]
        tries.append(re.sub(r"\b0+(?=\d)", "", tries[1]))   # Champaign: "CITY OF CHAMPAIGN 01"
        m = re.fullmatch(r"(\d\d)(\d\d)", k)
        if m and county == "17201":
            tries.append(f"WARD {int(m[1])} PRECINCT {int(m[2])}")
        for t in tries:
            if (county, t) in full:
                return full[county, t]
        for t in tries:
            if len(short.get((county, t), ())) == 1:
                return next(iter(short[county, t]))
        return name

    pairs = d[["county_fips", "precinct_name"]].drop_duplicates()
    to = {(c, n): one(c, n) for c, n in zip(pairs["county_fips"], pairs["precinct_name"])}
    return pd.Series([to[c, n] for c, n in zip(d["county_fips"], d["precinct_name"])], index=d.index)


def michigan_names(d: pd.DataFrame) -> pd.Series:
    """Michigan's 2026 precincts come from the county clerks, named "City of Alpena, Precinct 1", "Armada Twp, Pct 2",
    "Auburn Hills, Precinct 3"; the map's (2024) are "Alpena City Precinct 001". Many cities and townships drew fewer,
    larger precincts after 2024, so a number alone does not say the ground is the same. A line takes the map's name
    only where its city or township has the same set of precinct numbers in the file as on the map. In any other
    city or township the line keeps the place's name and loses its number ("Ada Township (redrawn d)", the number as letters), so that
    the builder keeps its votes inside that place and does not pair it with the old precinct of the same number."""
    import json
    meta = json.loads((ROOT / "data-entry" / "precincts" / "anchors" / "MI.json").read_text())["precincts"]
    base = lambda x: re.sub(r"[^A-Z]", "", re.sub(r"\b(CHARTER|SAINT|ST|MT)\b", lambda m: {"CHARTER": "", "MT": "MOUNT"}.get(m[0], "ST"), str(x).upper().replace(".", "")))   # noqa: E731
    on_map: dict = {}
    for m in meta.values():
        g = re.match(r"^(.*) (City|Charter Township|Charter Twp|Township)(?: Ward (\d+),)? Precinct (\d+)(?: Label (\w+))?$", str(m["name"]))
        if g:
            on_map.setdefault((str(m["county"]).zfill(5), base(g[1]), "C" if g[2] == "City" else "T"), []).append((int(g[4]), g[5] or "", str(m["name"])))

    def letters(n):   # 1 -> a, 27 -> aa
        n, out = int(n), ""
        while n > 0:
            n, r = divmod(n - 1, 26)
            out = chr(97 + r) + out
        return out or "z"

    def parse(county, name):
        u = re.sub(r"\s+", " ", str(name).upper().replace(".", "").replace("CITY OF MILAN (OUT OF COUNTY)", "CITY OF MILAN, PRECINCT 1")).strip()   # Monroe: its one precinct of a city mostly in Washtenaw
        pct = re.search(r"\b(?:PRECINCT|PCT|PREC)\s*(\d+)", u)
        ward = re.search(r"\bWARD\s*(\d+)", u)
        place = re.split(r",|\bWARD\b|\bPRECINCT\b|\bPCT\b", u)[0].strip()
        if not pct and re.search(r"\D (\d+)$", u):   # Marquette: "Champion Township 1"
            pct, u = re.search(r"\D (\d+)$", u), re.sub(r" (\d+)$", r", PRECINCT \1", u)
            place = u.split(",")[0].strip()
        dash = re.search(r",\s*(\d+)-(\d+)$", u)   # Lansing: "City of Lansing, 3-22", ward and precinct
        if dash and not pct:
            ward, pct = dash, re.match(r"()(\d+)", dash[2])
        kind = "C" if re.match(r"CITY OF ", place) else "T" if re.search(r"\b(TOWNSHIP|TWP)$", place) or re.match(r"(CHARTER )?TOWNSHIP OF ", place) else None
        if kind is None and place.endswith(" CITY") and (county, base(place[:-5]), "C") in on_map:   # Kalamazoo: "Kalamazoo City, Precinct 10"
            kind, place = "C", place[:-5]
        place = re.sub(r"^CITY OF |^(CHARTER )?TOWNSHIP OF | (CHARTER )?(TOWNSHIP|TWP)$", "", place)
        return base(place), kind, int(ward[1]) if ward else None, int(pct[pct.lastindex]) if pct else None

    pairs = d[["county_fips", "precinct_name"]].drop_duplicates()
    groups: dict = {}
    for county, name in zip(pairs["county_fips"], pairs["precinct_name"]):
        county = str(county).zfill(5)
        b, kind, ward, pct = parse(county, name)
        if kind is None:   # Oakland writes "Auburn Hills, Precinct 1": the one city or township of that name
            kinds = [k for k in ("C", "T") if (county, b, k) in on_map]
            kind = kinds[0] if kinds else None   # where both exist (Novi), the bare name is the city: the township is written out
        groups.setdefault((county, b, kind), []).append((name, ward, pct))
    to = {}
    for (county, b, kind), lines in groups.items():
        there = on_map.get((county, b, kind), [])
        nums = [p for _, _, p in lines]
        same = bool(there) and None not in nums and len(set(nums)) == len(nums) and not any(lab for _, lab, _ in there) and sorted(nums) == sorted(p for p, _, _ in there)
        for name, ward, pct in lines:
            if same:
                to[county, name] = next(n for p, _, n in there if p == pct)
            elif there and pct is not None:
                place = re.match(r"^(.*?)(?: Ward \d+,)? Precinct \d+", there[0][2])[1]
                to[county, name] = f"{place} (redrawn {letters(ward) + '-' if ward else ''}{letters(pct)})"   # no digits: the builder reads a number in a name as a precinct's number
            else:
                to[county, name] = name
    return pd.Series([to[str(c).zfill(5), n] for c, n in zip(d["county_fips"], d["precinct_name"])], index=d.index)


def california_names(d: pd.DataFrame) -> pd.Series:
    """California counties consolidate their precincts anew for every election and publish no shapes, so a 2026 line is
    placed on a map precinct only where the county's number is also the map's number in that county AND the precinct
    still looks like the same ground beside its 2024 president vote (user's rule, 2026-12-27): the 2026 governor vote
    is 40% to 140% of the 2024 presidential vote, and the Democratic share moved within 15 points of the county's
    median move. Precincts under 100 two-party votes in 2024 are kept only while 2026 is under 200 too. Every other
    line gets a name no precinct carries ("CONSOLIDATION ..."), so the builder spreads it over the county's precincts
    that found no line. The test of each precinct is written to raw/official/ca/precinct_check_2026.csv."""
    import json
    import numpy as np
    import site_files as SF
    meta = json.loads((ROOT / "data-entry" / "precincts" / "anchors" / "CA.json").read_text())["precincts"]
    pids = sorted(int(p) for p in meta)
    pres = json.loads(SF.current("CA", 2024).read_text())["offices"]["PRES"]
    was = {(meta[str(p)]["county"], str(meta[str(p)]["name"])): pres[i] for i, p in enumerate(pids)}
    gov = d[d["office"] == "governor"].assign(v=lambda x: pd.to_numeric(x["votes"]).fillna(0))
    now = gov.pivot_table(index=["county_fips", "precinct_name"], columns="party_simple", values="v", aggfunc="sum", fill_value=0)
    rows = []
    for (county, name), r in now.iterrows():
        key = (str(county).zfill(5), str(name))
        d26, r26 = float(r.get("D", 0)), float(r.get("R", 0))
        if key not in was:
            rows.append((*key, d26, r26, 0, 0, 0, "", "", "number not on the map"))
            continue
        d24, r24, o24 = (float(x) for x in was[key][:3])
        ratio = (d26 + r26) / max(1.0, d24 + r24 + o24)
        shift = 100 * (d26 / max(1.0, d26 + r26) - d24 / max(1.0, d24 + r24))
        rows.append((*key, d26, r26, d24, r24, o24, ratio, shift, ""))
    t = pd.DataFrame(rows, columns=["county", "precinct", "d_2026", "r_2026", "d_2024", "r_2024", "other_2024", "turnout_ratio", "d_share_shift", "verdict"])
    on = t["verdict"] == ""
    big = on & (t["d_2024"] + t["r_2024"] >= 100) & (t["d_2026"] + t["r_2026"] >= 50)
    med = t[big].groupby("county")["d_share_shift"].median()
    for i in t.index[on]:
        x = t.loc[i]
        if big[i]:
            bad = not 0.4 <= x["turnout_ratio"] <= 1.4 or abs(x["d_share_shift"] - med.get(x["county"], 0)) > 15
            t.loc[i, "verdict"] = "kept" if not bad else "same number, vote unlike 2024"
        else:
            t.loc[i, "verdict"] = "kept" if x["d_2026"] + x["r_2026"] < 200 and x["d_2024"] + x["r_2024"] < 200 else "same number, vote unlike 2024"
    (RAW / "official" / "ca").mkdir(parents=True, exist_ok=True)
    t.to_csv(RAW / "official" / "ca" / "precinct_check_2026.csv", index=False)
    for county, g in t.groupby("county"):
        v = g["d_2026"] + g["r_2026"]
        k = g["verdict"] == "kept"
        print(f"CA 2026 {county}: {int(k.sum())} of {len(g)} precincts kept, {100 * v[k].sum() / max(1, v.sum()):.1f}% of the governor vote; "
              f"{int((g['verdict'] == 'same number, vote unlike 2024').sum())} same number but unlike 2024; D share against 2024 in the kept: r = {np.corrcoef(g.loc[k & big[g.index], 'd_2026'] / (g.loc[k & big[g.index], 'd_2026'] + g.loc[k & big[g.index], 'r_2026']), g.loc[k & big[g.index], 'd_2024'] / (g.loc[k & big[g.index], 'd_2024'] + g.loc[k & big[g.index], 'r_2024']))[0, 1]:.3f}")
    kept = {(c, p) for c, p, v in zip(t["county"], t["precinct"], t["verdict"]) if v == "kept"}
    letters = str.maketrans("0123456789", "QRSTUVWXYZ")   # no digits: the builder also pairs names by their numbers
    return pd.Series([n if (str(c).zfill(5), str(n)) in kept else "CONSOLIDATION " + str(n).translate(letters) for c, n in zip(d["county_fips"], d["precinct_name"])], index=d.index)


def pennsylvania_names(d: pd.DataFrame) -> pd.Series:
    """Pennsylvania's map precincts are matched on their id's tail ("ABINGTON W 1 D 1", "PHILADELPHIA W 1 P 1",
    "EAST BRADFORD X NORTH X 1"); the counties print "Abington 1-1", "01-01", "020 E Bradford N-1". Both are
    cut to the same key (the map's one-letter ward/district/precinct marks and "Boro", "Twp" dropped, a
    county's leading code dropped, N/S/E/W and Mt/St spelled out, numbers without zeros; a one-precinct
    municipality with or without its "1"), and a county's line takes the map's text where the key names one
    precinct on each side. Lines that find none keep their printed name."""
    import json

    def key(text: str, county_side: bool) -> str:
        text = text.upper()
        if county_side:
            text = re.sub(r"^(\d{6}-\d|\d{1,3}[A-Z]?)\s+(?=[A-Z])", "", text)   # a county's running code: "010001-1 ALLEN TWSP NORTH", "1 BELLEFONTE NORTH", "01E LEBANON ..."
            text = re.sub(r"\bW-(\d\d) P-(\d\d)$", r"\1 \2", text)   # Lackawanna: "ARCHBALD W-01 P-02"; ward or precinct 00 is none
        text = re.sub(r"[-.,#/]", " ", text)
        words = []
        for w in re.sub(r"\bMC (?=[A-Z])", "MC", text).split():
            w = PA_WORD.get(w, w) if county_side or w in ("MT", "ST") else w
            w = {"PT": "POINT", "I": "1", "II": "2"}.get(w, w)
            if county_side:
                w = (PA_NUMBER.get(w) if words else None) or re.sub(r"^(\d+)(ST|ND|RD|TH|W)$", r"\1", w)   # a number word is one only after a name (Seven Valleys)
            if w not in PA_DROP and w != "00":
                words.append(str(int(w)) if w.isdigit() else w)
        return " ".join(words)

    have: dict[str, dict[str, list[str]]] = {}
    for a in json.loads((ROOT / "data-entry" / "precincts" / "anchors" / "PA.json").read_text())["precincts"].values():
        tail = str(a.get("geoid") or "").split("-:-", 1)[-1]   # "ABINGTON W 1 D 1-:-5": the builder matches on all of it
        have.setdefault(a["county"], {}).setdefault(key(tail.rsplit("-:-", 1)[0], False), []).append(tail)
    out = d["precinct_name"].copy()
    for county, g in d.groupby("county_fips"):
        mine = have.get(county.zfill(5), {})
        names = sorted(set(g["precinct_name"]))
        if county.zfill(5) == "42071":
            best = lancaster_names(names, [x for v in mine.values() for x in v])
            out.loc[g.index] = g["precinct_name"].map(lambda n: best.get(n, n))
            continue
        # A city and a township of one name (Butler) and a city that took in its township (DuBois, Sandy) are told apart by the
        # map's own marks; Harrisburg's lines say only "CITY".
        rules = {"42043": ((r"^CITY--", "HARRISBURG "),), "42033": ((r"(?i)^DUBOIS CITY - (?=OKLAHOMA|SABULA|TREASURE LAKE|WEST SANDY)", "SANDY "),),
                 "42003": ((r"(?i)\b(Br|Tp)\b", ""), (r"\bHl\b", "Hills"), (r"\bPk\b", "Park"), (r"\bVill\b", "Village"), (r"^Up ", "Upper "), (r"\bHts\b", "Heights"), (r"^O'Hara", "O Hara"), (r"^Glen Osborne", "Osborne")),
                 "42049": ((r"^LEBOEUF", "LE BOEUF"),)}.get(county.zfill(5), ())
        if county.zfill(5) == "42019":   # the map's "BUTLER W 2" is the city's, "BUTLER X 2" the township's
            mine = {}
            for tail in (x for v in have.get("42019", {}).values() for x in v):
                bare = re.sub(r"^BUTLER W ", "BUTLERCITY ", tail.rsplit("-:-", 1)[0])
                mine.setdefault(key(bare, False), []).append(tail)
            rules = ((r"(?i)^BUTLER CITY (?=\d)", "BUTLERCITY "),)

        def city(n: str) -> str:
            for old, new in rules:
                n = re.sub(old, new, n)
            return n
        keys = {n: (f"PHILADELPHIA {int(m[1])} {int(m[2])}" if (m := re.fullmatch(r"(\d\d)-(\d\d)", n)) else key(city(n), True)) for n in names
                if not (county.zfill(5) == "42095" and "LOWER SAUCON" in n.upper())}   # eight precincts became six: its numbers no longer name the map's
        seen = pd.Series(list(keys.values())).value_counts()
        best = {n: x for n, x in PA_TWINS.get(county.zfill(5), {}).items() if n in keys}
        used = set(best.values())
        for change in (lambda k: k, lambda k: k + " 1", lambda k: re.sub(r" 1$", "", k)):   # the exact name first, then with or without a lone "1"
            for n, k in keys.items():
                hit = mine.get(change(k), [])
                stem = re.sub(r" 1$", "", k)
                if change(k) != k and (stem + " 2" in seen or stem + " 2" in mine):   # a "1" that has a "2" beside it is not the whole place
                    continue
                if n not in best and seen[k] == 1 and len(hit) == 1 and hit[0] not in used:
                    best[n] = hit[0]
                    used.add(hit[0])
        out.loc[g.index] = g["precinct_name"].map(lambda n: best.get(n, n))
    return out


# New York 2026: how a county prints its election districts, and the 2024 map's name for them. Each rule was checked
# district by district against the 2024 vote (2026-12-31): one line per precinct, of like size.
NY_NAMES_2026: dict[str, list[tuple[str, str]]] = {
    "36007": [(r"^(TOWN|CITY) BINGHAMTON (\d+)$", r"\1 OF BINGHAMTON \2")],
    # LD = county legislature district. Three towns of one district carry no number on the map, and only
    # Plattsburgh, both a town and a city, keeps "Town of".
    "36019": [(r" LD \d+$", ""), (r"^(CITY OF PLATTSBURGH WARD \d+) DISTRICT (\d+)$", r"\1 ED \2"), (r"^TOWN OF (?!PLATTSBURGH)", ""),
              (r"^AUSABLE", "AU SABLE"), (r"^(ALTONA|CLINTON|ELLENBURG) 1$", r"\1")],
    "36027": [(r"^T/POUGHKEEPSIE W ?(\d+) ED (\d+)$", r"TOWN OF POUGHKEEPSIE WARD \1 ED \2"),
              (r"^C/POUGHKEEPSIE W ?(\d+) ED (\d+)$", r"CITY OF POUGHKEEPSIE WARD \1 ED \2")],
    "36055": [(r"^LEG\. DIST\. (\d+) - (\d+)$", r"ROCHESTER LD \1 ED \2")],
    "36079": [(r"^((?:CARMEL|KENT|PATTERSON|PHILIPSTOWN|PUTNAM VALLEY|SOUTHEAST) \d+) LD \d+$", r"\1")],
    "36087": [(r"^(CLARKSTOWN \d+) \(WARD \d+\)$", r"\1")],
    "36101": [(r"^CORNING (TOWN|CITY) (\d+)$", r"\1 OF CORNING \2")],
    "36119": [(r"^RYE (TOWN|CITY) (\d+)$", r"\1 OF RYE \2")],
}

# Election districts drawn since the 2024 map (no precinct of the map is theirs): the line stays within its town or
# city, as "CHESTER (REDRAWN W001 - D001)" (build_results_medsl.own_place). New York City's go by
# the city's own 2026 shapes instead (build_results_medsl.new_york_city_2026).
NY_REDRAWN_2026: dict[str, str] = {
    "36015": r"^(?:TOWN OF (?!ELMIRA))?(?P<town>TOWN OF ELMIRA(?= LD: (?:10 8|8 3)$)|BIG FLATS(?= LD: (?:14 6|4 4)$)|CHEMUNG(?= LD: 15 7$)|ERIN(?= LD: 6 3$)|HORSEHEADS(?= LD: (?:5 5|7 6|8 4)$)|SOUTHPORT(?= LD: (?:12 8|13 5)$)) (?P<ed>LD: .+)$",
    "36071": r"^(?P<town>CHESTER(?= - W)|CITY OF NEWBURGH(?= - W002 - D003$)|HIGHLANDS(?= - D007$)|MINISINK(?= - D005$)|NEW WINDSOR(?= - D023$)|WALLKILL(?= - W003 - D008$)|WARWICK(?= - D032$)|WOODBURY(?= - D01[12]$)) - (?P<ed>.+)$",
    "36119": r"^(?P<town>NEW ROCHELLE) (?P<ed>20)$",
}


def new_york_names_2026(d: pd.DataFrame) -> pd.Series:
    """The lines of NY_NAMES_2026's counties under the 2024 map's names; every other line as printed."""
    out, fips = d["precinct_name"].copy(), d["county_fips"].str.zfill(5)
    for county, rules in NY_NAMES_2026.items():
        mine = fips == county
        n = out[mine].str.upper().str.replace(r"\s+", " ", regex=True).str.strip()
        for pattern, new in rules:
            n = n.str.replace(pattern, new, regex=True)
        out[mine] = n
    for county, pattern in NY_REDRAWN_2026.items():
        mine = fips == county
        out[mine] = out[mine].str.upper().str.strip().str.replace(pattern, lambda m: f"{m['town']} (REDRAWN {m['ed']})", regex=True)
    return out


# 2026 states whose precinct rows come from county offices and cover only the counties that post a file, or
# leave out withheld cells: the state's certified county figures go beside them so the builder can fill the rest.
COUNTY_ROUTE_2026 = {"CO", "KS", "MO", "MT", "NJ", "NV", "NY", "OR", "PA", "TX", "IL", "CA", "MI"}


def certified_counties_2026(st: str) -> None:
    """raw/official/{st}/certified_by_county_2026.csv (office, district, county, dem, rep) from the 2026 results
    build's county rows (data-entry/results-2026/counties.csv, the state's certified figures), the file
    build_results_medsl.py reads to fill a county with no precinct rows and to top up one that is short."""
    om = {"senate": "USS", "governor": "GOV", "house": "USH", "state_senate": "SLDU", "state_house": "SLDL"}
    acc: dict[tuple[str, str, str], list[int]] = {}
    # data/edits/slots.csv: a candidate the site counts on a side whatever the party printed (Montana's Senate
    # race: the independent Bodnar on the Democratic side, the Democratic nominee outside the two slots)
    forced: dict[tuple[str, str, str], str] = {}
    with open(ROOT / "data" / "edits" / "slots.csv", newline="") as fh:
        for r in csv.DictReader(fh):
            m = re.fullmatch(rf"2026-{st}-(senate|governor|house|state_senate|state_house)(?:-(\d+))?", r["race_id"])
            if m:
                forced[(m[1], m[2] or "", r["candidate_id"].replace("-", " "))] = r["slot"]
    with open(ROOT / "data-entry" / "results-2026" / "counties.csv", newline="") as fh:
        for r in csv.DictReader(fh):
            if r["state"] == st and r["office"] in om and (r["special"] in ("0", "") or (st, r["office"]) == ("FL", "senate")):   # Florida's only Senate race is the special
                k = (om[r["office"]], re.sub(r"-P\d+$", "", r["seat"]), r["county_fips"].zfill(5))
                acc.setdefault(k, [0, 0])
                # the id is the name without accents or hyphens ("angelica duenas" for Angélica María Dueñas)
                words = set(re.sub(r"[^a-z ]", " ", unicodedata.normalize("NFKD", r["candidate"]).encode("ascii", "ignore").decode().lower()).split())
                side = next((sl for (o_, s_, n_), sl in forced.items() if o_ == r["office"] and s_ == r["seat"] and set(n_.split()) <= words), r["party_simple"])
                if side in ("D", "R"):
                    acc[k][0 if side == "D" else 1] += int(r["votes"] or 0)
    out = RAW / "official" / st.lower()
    out.mkdir(parents=True, exist_ok=True)
    with open(out / "certified_by_county_2026.csv", "w", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(["office", "district", "county", "dem", "rep"])
        for (o, d, c), (dv, rv) in sorted(acc.items()):
            w.writerow([o, d, c, dv, rv])
    print(f"{st} 2026: certified county figures for {len(acc)} district pieces")


def others_in_uncovered_counties(st: str, out: pd.DataFrame) -> pd.DataFrame:
    """A county that posts no precinct file: every candidate's certified county figure is added as one countywide
    line, which the builder spreads over the county's precincts and counts as an estimate. All candidates, under
    their own names and parties, so that the county adds up to the whole race (Oregon House 18's independent had
    39% of Marion County) and the builder's sides are the same people in every county (Montana's Senate race: the
    independent on the Democratic side). The builder's own fill (fill_from_certified, Democratic and Republican
    figures only) is left for counties whose file is short: Jackson County, Missouri."""
    om = {"senate": "USS", "governor": "GOV", "house": "USH", "state_senate": "SLDU", "state_house": "SLDL"}
    party = {"D": "DEMOCRAT", "R": "REPUBLICAN", "I": "INDEPENDENT", "L": "LIBERTARIAN", "G": "GREEN"}
    have = set(zip(out["office"], out["district"], out["county"]))
    rows = []
    with open(ROOT / "data-entry" / "results-2026" / "counties.csv", newline="") as fh:
        for r in csv.DictReader(fh):
            if r["state"] != st or r["office"] not in om or r["special"] not in ("0", "") or not int(r["votes"] or 0):
                continue
            office, county = om[r["office"]], r["county_fips"].zfill(5)
            district = re.sub(r"-P\d+$", "", r["seat"]) if office in ("USH", "SLDU", "SLDL") else ""
            if (office, district, county) not in have:
                rows.append({"county": county, "jurisdiction": "", "precinct": "COUNTYWIDE (CERTIFIED TOTAL)", "office": office, "district": district,
                             "candidate": r["candidate"].upper().strip(), "party": party.get(r["party_simple"], r["party_simple"]),
                             "writein": "write" in r["candidate"].lower(), "mode": "TOTAL", "votes": r["votes"]})
    print(f"{st} 2026: {len(rows)} countywide lines for candidates in counties with no precinct file")
    return pd.DataFrame(rows, columns=COLS)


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
    if st == "NH":  # House districts are numbered within a county: the results build's "belknapdistrict1" is the map build's "BE1"
        house = d["office"] == "state_house"
        d.loc[house, "seat"] = d.loc[house, "seat"].str.replace(r"^([a-z]{2})[a-z]*district(\d+)$", lambda m: m.group(1).upper() + m.group(2), regex=True)
    if st == "AK":  # no boroughs in the state's count: the House district stands where the county does, as in the 2022 table; Senate "districta" is "A"
        hd = d["precinct_name"].str.extract(r"^(?:(\d\d)-\d\d\d |District (\d+) |HD(\d+) )")
        d["county_name"] = "DISTRICT " + hd[0].fillna(hd[1]).fillna(hd[2]).fillna("0").str.zfill(2)
        senate = d["office"] == "state_senate"
        d.loc[senate, "seat"] = d.loc[senate, "seat"].str.replace(r"^district", "", regex=True).str.upper()
    if st == "WA":
        d["precinct_name"] = washington_names(d)
    if st == "PA":
        d["precinct_name"] = pennsylvania_names(d)
    if st == "CA":
        d["precinct_name"] = california_names(d)
    if st == "IL":
        d["precinct_name"] = illinois_names(d)
    if st == "MI":
        d["precinct_name"] = michigan_names(d)
    if st == "NY":
        d["precinct_name"] = new_york_names_2026(d)
    if st in COUNTY_ROUTE_2026:
        certified_counties_2026(st)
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
    if st == "NJ":   # Burlington County's new districts and provisional votes stay in the municipality its lines name
        town = out["precinct"].where(out["county"] == "34005", "").str.extract(r"^(.+? (?:TOWNSHIP|CITY|BOROUGH))\b", expand=False)
        out["jurisdiction"] = town.fillna("")
    if keep is not None:
        keep["writein"] = keep["writein"] == "True"
        out = pd.concat([out, keep[COLS]], ignore_index=True)
    if st in COUNTY_ROUTE_2026:
        out = pd.concat([out, others_in_uncovered_counties(st, out)[COLS]], ignore_index=True)
    # Legislative seats are built by party label: a data/edits/slots.csv nominee whom the state prints as an
    # independent (Oregon House 18 and 29, nominated by write-in) takes the party of the side the site gives
    # (the federal and governor rows of that file are applied by build_results_medsl.py).
    with open(ROOT / "data" / "edits" / "slots.csv", newline="") as fh:
        for r in csv.DictReader(fh):
            m = re.fullmatch(rf"2026-{st}-state_(senate|house)-(\w+)", r["race_id"])
            if m and r["slot"] in ("D", "R"):
                mine = (out["office"] == ("SLDU" if m[1] == "senate" else "SLDL")) & (out["district"] == m[2]) & (out["candidate"] == r["candidate_id"].replace("-", " ").upper())
                out.loc[mine, "party"] = {"D": "DEMOCRAT", "R": "REPUBLICAN"}[r["slot"]]
                print(f"{st} 2026: {r['race_id']} {r['candidate_id']} on side {r['slot']}, {int(mine.sum())} lines")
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
    if re.match(r"(UNITED STATES|U\.?S\.?) SENATOR", t):
        return "USS", ""
    if re.match(r"(UNITED STATES|U\.?S\.?) REP(RESENTATIVE)?\b", t):
        return "USH", dist
    if t.startswith("STATE SENATOR"):
        return "SLDU", dist
    if re.match(r"STATE REPRESE?N\w*TATIVE", t):   # Madison: "STATE REPRESNTATIVE 81st District"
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
    seat_there: dict[tuple[str, str, str], set[str]] = {}   # the same within a county, for a surname two districts share (Clinton: Williams)
    with open(ROOT / "data-entry" / "results-2026" / "counties.csv", newline="") as fh:
        for r in csv.DictReader(fh):
            office = {"house": "USH", "state_senate": "SLDU", "state_house": "SLDL"}.get(r["office"])
            if r["state"] == "KY" and office and r["special"] == "0" and int(r["votes"] or 0):
                seat_there.setdefault((r["county_fips"], office, surname(r["candidate"])), set()).add(r["seat"])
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
                    hits = seat_there.get((county, office, surname(cand)), set())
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
    certified_counties_2026("KY")   # the five counties with no general-election file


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


def county_fips(st: str) -> dict[str, str]:
    """County name (letters only, lower case, without "county") → FIPS, from data/county_template.csv."""
    out = {}
    with open(ROOT / "data" / "county_template.csv", newline="") as fh:
        for r in csv.DictReader(fh):
            if r["state"] == st:
                out[re.sub(r"[^a-z]", "", r["county_name"].lower().replace(" county", ""))] = r["county_id"].zfill(5)
    return out


def surname_key(name: str) -> str:
    toks = [t for t in re.sub(r"[^A-Z ]", " ", str(name).upper()).split() if t not in ("JR", "SR", "II", "III", "IV")]
    return toks[-1] if toks else ""


_USH_BY_SURNAME: dict = {}


def ush_district_by_surname(st: str, year: int) -> dict[str, str]:
    """Surname → U.S. House district from the site's results (a name standing in more than one district is left out)."""
    if (st, year) not in _USH_BY_SURNAME:
        out, amb = {}, set()
        with open(ROOT / "data-entry" / "house_past_results.csv", newline="") as fh:
            for r in csv.DictReader(fh):
                if r["state_abbr"] == st and r["year"] == str(year):
                    tail = r["district_name"].split("-")[-1]
                    dist = str(int(tail)) if tail.isdigit() else "1"
                    for col in ("dem_candidate", "rep_candidate"):
                        k = surname_key(re.sub(r"\s*\([A-Z]\)\s*$", "", r[col] or ""))
                        if k:
                            if k in out and out[k] != dist:
                                amb.add(k)
                            out[k] = dist
        _USH_BY_SURNAME[(st, year)] = {k: v for k, v in out.items() if k not in amb}
    return _USH_BY_SURNAME[(st, year)]


def legislature_only(df: pd.DataFrame) -> pd.DataFrame:
    return df[df["office"].isin(["SLDU", "SLDL"])].copy()


def federal_contest(title: str, specials: bool = False):
    """A president, U.S. Senate or U.S. House contest title → ("PRES", "") / ("USS", "") / ("USH", district), else None (2026-12-20: the
    2012–2015 House and Senate gaps are read from the same official files as the legislature). "U.S. REP. IN
    CONGRESS - DIST. 3", "US Rep Dst 6", "United States Senator", "Representative in Congress District 2",
    "U.S. Congress District 4". Unexpired-term and special races are left out (the site holds them apart)."""
    t = re.sub(r"\s+", " ", str(title)).strip().upper()
    if re.search(r"UNEXPIRED|SPECIAL|VACANCY|SHORT TERM", t):
        # a Senate special held with the general (South Carolina 2014): "USS_S", which the builder files as USSS
        return ("USS_S", "") if specials and re.search(r"\b(U\.? ?S\.?|UNITED STATES)\s*SENAT", t) else None
    # President (2026-12-20, the 2012 president from official files): "PRESIDENT AND VICE PRESIDENT", "President/Vice-
    # President", "PRESIDENTIAL ELECTORS", "ELECTORS FOR PRESIDENT AND VICE PRESIDENT", "PRESIDENT OF THE UNITED STATES",
    # "U.S. PRESIDENT", "STRAIGHT PARTY" excluded.
    if re.match(r"^(?:FOR\s+)?(?:(?:U\.? ?S\.?|UNITED STATES)\s+)?(?:PRESIDENT(?:IAL ELECTORS)?\b(?!.*\b(?:BOARD|COUNCIL|SCHOOL|CITY|VILLAGE|TOWN|COMMISSION|COMMISSIONER|PSC|COURT|JUDGE|SENATE|COLLEGE|UNIVERSITY)\b)|ELECTORS FOR PRESIDENT)", t):
        return ("PRES", "")
    if re.search(r"\b(U\.? ?S\.?|UNITED STATES)\s*SENAT", t):
        return ("USS", "")
    if re.search(r"\b(U\.? ?S\.?|UNITED STATES)\s*(REP|CONGRESS|HOUSE)|REPRESENTATIVE (?:IN|TO) CONGRESS|^CONGRESS(MAN|IONAL)?\b|CONGRESSIONAL DIST|MEMBER OF CONGRESS", t) \
            and not re.search(r"PRESIDENT", t):
        nums = {int(x) for x in re.findall(r"\d+", t)}
        return ("USH", str(nums.pop()) if len(nums) == 1 else "")  # no number (at-large, or a county with one district): the caller fills it
    return None


def statewide_contest(title: str, specials: bool = False):
    """federal_contest, plus the governor (2026-12-20, the OpenElections pass: 2012–2015 House, Senate and governor
    cells read from the state's own file). "GOVERNOR", "Governor/Lieutenant Governor", "Governor and Lieutenant
    Governor", "FOR GOVERNOR"; not "Lieutenant Governor" or "Governor's Council"."""
    fed = federal_contest(title, specials)
    if fed:
        return fed
    t = re.sub(r"\s+", " ", str(title)).strip().upper()
    if re.match(r"^(?:FOR\s+)?(?:WASHINGTON STATE\s+|STATE\s+)?GOVERNOR\b(?!.*\b(?:COUNCIL|BOARD|COMMISSION|SPECIAL|UNEXPIRED)\b)", t):
        return ("GOV", "")
    if re.match(r"^SENATOR IN CONGRESS\b", t) and not re.search(r"SPECIAL|UNEXPIRED|VACANCY", t):
        return ("USS", "")
    return None


def oklahoma_2014(year: int = 2014) -> None:
    """State Election Board precinct export for 2014-11-04 (the layout oklahoma_2026 reads) → raw/official/ok/2014/
    20141104_PrecinctResults.csv; for 2012, 12gen_prec_csv.zip (ok.gov via Wayback) → raw/official/ok/2012/
    ok_results_prec.csv, the same columns with the precinct in "precinct_code". Legislature only. An unexpired-term race counts only for a seat with no regular
    race that year (Senate 5 in 2014), as the site's results do."""
    # 2020 (2026-12-26, president by legislative district from that year's own precincts): 20201103_PrecinctResults.csv, the same export
    name = {2014: "20141104_PrecinctResults.csv", 2020: "20201103_PrecinctResults.csv"}.get(year, "ok_results_prec.csv")
    d = pd.read_csv(RAW / "official" / "ok" / str(year) / name, dtype=str, na_filter=False, index_col=False)
    d.columns = [c.strip() for c in d.columns]
    if "precinct" not in d.columns:
        d["precinct"] = d["precinct_code"]
    races = {re.sub(r"\s+", " ", r).strip() for r in d["race_description"]}
    rows = []
    for pct, race, cand, party, votes in zip(d["precinct"], d["race_description"], d["cand_name"], d["cand_party"], d["cand_tot_votes"]):
        race = re.sub(r"\s+", " ", race).strip()
        m = re.fullmatch(r"FOR STATE (SENATOR|REPRESENTATIVE) DISTRICT (\d+)( \(UNEXPIRED TERM\))?", race)
        sw = None if m else statewide_contest(race, specials=True)  # president, House, Senate (and its unexpired term), governor: 2026-12-20
        if not sw and (not m or (m.group(3) and race.replace(" (UNEXPIRED TERM)", "") in races)):
            continue
        pct = pct.strip().zfill(6)
        rows.append((f"40{2 * int(pct[:2]) - 1:03d}", f"COUNTY {pct[:2]}", pct, *(sw or ("SLDU" if m.group(1) == "SENATOR" else "SLDL", m.group(2).lstrip("0"))),
                     re.sub(r"\s+", " ", cand).strip().upper(), PARTY_WORD.get(party.strip(), party.strip()), False, "TOTAL", votes))
    df = pd.DataFrame(rows, columns=COLS)
    print("OK", year, len(df), df.assign(v=pd.to_numeric(df["votes"])).groupby("office")["v"].sum().to_dict())
    write("OK", year, df, variant="official")


def georgia_clarity(year: int) -> None:
    """Secretary of State historical precinct zip (sos.ga.gov/page/historical-elections-results; for 2014
    november_4_2014_-_general_election.zip, downloaded by hand, unzipped in place) → raw/official/ga/{year}/
    */detail/xml/{County}_*-detailxml.zip, one Clarity detail.xml per county. Every vote type (election day,
    absentee by mail, advance in person, provisional) is reported by precinct, so they are summed. The party is
    the letter after the name ("TOMMIE A. WILLIAMS (I)R", "JOHN DOE (D)"); "(I)" marks the incumbent."""
    import xml.etree.ElementTree as ET
    import zipfile
    fips = county_fips("GA")
    rows = []
    files = sorted((RAW / "official" / "ga" / str(year)).glob("*/detail/xml/*-detailxml.zip"))
    for path in files:
        root = ET.fromstring(zipfile.ZipFile(path).read("detail.xml"))
        county = root.findtext("Region").strip()
        for c in root.iter("Contest"):
            m = re.fullmatch(r"State (Senator|Representative), District (\d+)", re.sub(r"\s+", " ", c.get("text")).strip())
            fed = None if m else statewide_contest(c.get("text"))
            if not m and not fed:
                continue
            office = fed[0] if fed else "SLDU" if m.group(1) == "Senator" else "SLDL"
            for ch in c.iter("Choice"):
                text = re.sub(r"\s+", " ", ch.get("text")).strip().upper().replace("(I)", " ").strip()
                pm = re.search(r"\s*\(?(IND|LIB|DEM|REP|[DRLIGC])\)?$", text)
                party, cand = (pm.group(1), text[:pm.start()].strip()) if pm else ("", text)
                for vt in ch.iter("VoteType"):
                    for pr in vt.iter("Precinct"):
                        rows.append((fips[re.sub(r"[^a-z]", "", county.lower())], county.upper(), re.sub(r"\s+", " ", pr.get("name")).strip().upper(), office, fed[1] if fed else m.group(2),
                                     cand, PARTY_WORD.get(party, party), "WRITE" in cand, "TOTAL", int(pr.get("votes") or 0)))
    df = pd.DataFrame(rows, columns=COLS).groupby(COLS[:-1], as_index=False)["votes"].sum()
    print("GA", year, len(files), "counties", len(df), df.groupby(["office", "party"])["votes"].sum().to_dict())
    write("GA", year, df, variant="official")


AZ_PARTY = {"REP": "REPUBLICAN", "DEM": "DEMOCRAT", "LBT": "LIBERTARIAN", "LIB": "LIBERTARIAN", "GRN": "GREEN", "AEL": "AMERICANS ELECT"}


def _az_contest(title: str):
    """An Arizona contest title → (office, district) for the legislature, else None. "STATE REP. - DIST. 10 (ELECT 2)",
    "State Senator Dst 20", "STATE REPRESENTATIVE - DISTRICT NO. 1", "State Senator Dist. 4"."""
    t = re.sub(r"\s+", " ", title).strip().upper()
    m = re.match(r"STATE (SEN|REP)[A-Z.]*\s*[-–,]?\s*(?:DIST(?:RICT)?\.?|DST\.?)\s*(?:NO\.?)?\s*(\d+)\b", t)
    if not m:
        if re.fullmatch(r"GOVERNOR(?: \(VOTE FOR 1\))?", t):  # added 2026-12-20 (2014 governor)
            return ("GOV", "")
        if t == "PRESIDENTIAL ELECTOR":  # Yavapai 2016
            return ("PRES", "")
        return statewide_contest(t)
    if "UNEXPIRED" in t:
        return None
    return ("SLDU" if m.group(1) == "SEN" else "SLDL", str(int(m.group(2))))


def _az_name_party(cand: str) -> tuple[str, str]:
    """Maricopa writes "REP - YEE, KIMBERLY"; other layouts carry the party elsewhere or not at all."""
    m = re.match(r"^([A-Z]{3}) - (.*)$", cand.strip().upper())
    return (m.group(2).strip(), AZ_PARTY.get(m.group(1), m.group(1))) if m else (cand.strip().upper(), "")


def arizona_counties(year: int) -> None:
    """Secretary of State county result files (apps.azsos.gov/results/{year}/general/, downloaded by hand) →
    raw/official/az/{year}/. Layouts (the "File Formats for County Results" note beside them, plus two it omits):
      Diebold / Premier CSV (most counties): precinct id, precinct, race id, race, candidate id, candidate, count;
        ids 999996–999999 are statistics, precinct 999999 the county total. No party: left blank, the builder
        takes it from the site's own results by surname.
      Maricopa (Sequoia export; 2012 comma-, 2014 tab-separated): PRECINCT_NAME, CANDIDATE_FULL_NAME ("REP - NAME"),
        CONTEST_FULL_NAME, TOTAL.
      ES&S fixed width (Cochise, Graham; Pinal 2014): contest(4) candidate(3) precinct(4), then a block of 6-digit
        counts whose first is the total (its width differs by file: found as the leading digits common to the
        file), then party(3) district type(3) district(4) title(56) candidate(38) precinct name(30).
      Santa Cruz 2014: one row per precinct, contest, candidate and vote type (Polling, Early, Provisional), summed.
      Yavapai 2014 (Unisyn): RecordType 1 rows, vote types E P C A summed (sum = the certified county total).
    2016 (files downloaded by the user 2026-12-24): the Diebold files carry one row per vote type and a "Total"
      row (vote type id 999999), which alone is read, and a county row "Election Total" (precinct id 999999), left out."""
    fips = county_fips("AZ")
    rows: list[tuple] = []

    def add(county: str, precinct: str, title: str, cand: str, party: str, votes) -> None:
        oc = _az_contest(title)
        if not oc:
            return
        name, p2 = _az_name_party(cand)
        if not name or re.sub(r"[^A-Z]", "", name) in ("OVERVOTE", "UNDERVOTE", "OVERVOTES", "UNDERVOTES", "TOTALVOTES", "TIMESCOUNTED", "REGISTEREDVOTERS", "BLANKVOTES") \
                or name.startswith("NUMBER OF"):
            return
        rows.append((fips[re.sub(r"[^a-z]", "", county.lower())], county.upper(), re.sub(r"\s+", " ", precinct).strip().upper(), oc[0], oc[1],
                     name, party or p2, "WRITE" in name, "TOTAL", int(float(votes or 0))))

    for path in sorted((RAW / "official" / "az" / str(year)).iterdir()):
        if path.name.startswith(("!", ".")):
            continue
        county = re.sub(r"(?<=[a-z])(?=[A-Z])", " ", path.stem)  # "LaPaz" → "La Paz"
        text = path.read_bytes().decode("latin-1")
        lines = [ln for ln in text.splitlines() if ln.strip()]
        first = lines[0]
        if first.startswith("PRECINCT_NAME"):
            sep = "\t" if "\t" in first else ","
            for r in csv.DictReader(lines, delimiter=sep):
                add(county, r["PRECINCT_NAME"], r["CONTEST_FULL_NAME"], r["CANDIDATE_FULL_NAME"], "", r["TOTAL"])
        elif first.startswith("#"):
            for r in csv.reader(ln for ln in lines if not ln.startswith("#")):
                if r[0] == "1":
                    add(county, r[2], r[6], r[7], AZ_PARTY.get((r[8] or "").split(" ")[0][:3].upper(), ""), r[10])
        elif first.startswith('""') or first.startswith('"",'):
            recs = list(csv.reader(lines))
            totals = any(len(r) > 19 and r[19].strip() == "999999" for r in recs)  # 2016: one row per vote type and a "Total" row
            for r in recs:
                if len(r) < 23 or not r[13].strip().lstrip("-").isdigit() or int(r[13]) >= 999990 or (totals and (r[19].strip() != "999999" or r[1].strip() == "999999")):
                    continue
                add(county, r[2], r[5], r[14], AZ_PARTY.get(r[17].strip().upper(), ""), r[22])
        elif re.match(r"^\d{15}", first):
            lead = [len(re.match(r"\d*", ln).group(0)) for ln in lines]
            width = max(set(lead), key=lead.count)
            for ln in lines:
                if len(ln) < width + 104:
                    continue
                cnt, rest = ln[11:width], ln[width:]
                title, cand, pname = rest[10:66], rest[66:104], rest[104:134]
                if not _az_contest(title) or not cnt[:6].isdigit():
                    continue
                add(county, pname, title, cand, AZ_PARTY.get(rest[0:3].strip(), ""), int(cnt[:6]))
        else:
            for r in csv.reader(lines, skipinitialspace=True):
                if len(r) < 7 or r[0].strip() == "999999" or not r[4].strip().isdigit() or int(r[4]) >= 999990:
                    continue
                add(county, r[1], r[3], r[5], "", r[6])
    df = pd.DataFrame(rows, columns=COLS).groupby(COLS[:-1], as_index=False)["votes"].sum()
    print("AZ", year, len(df), df.groupby(["county", "office"])["votes"].sum().unstack().to_string())
    write("AZ", year, df, variant="official")


def _kansas_us_house_2012(fips: dict[str, str]) -> list[tuple]:
    """U.S. House by precinct (sos.ks.gov/elections/12elec/2012_general_us_house_official_results.xlsx, 2026-12-20) →
    raw/official/ks/2012/. Sheet 1: the long table (COUNTY, PRECINCT, DISTRICT, FIRST/MIDDLE/LAST, PARTY, VOTES) for
    every county but three, which have sheets of their own: JOHNSON (3rd) wide, candidates "KEVIN YODER (R)" in row 2,
    precincts from "Jurisdiction Wide" to the first Total (the city and municipality summaries below repeat them);
    SEDGWICK (4th) one row per precinct and candidate; SHAWNEE (2nd) wide, surnames over a party row, down to TOTAL."""
    import warnings
    path = RAW / "official" / "ks" / "2012" / "2012_general_us_house_official_results.xlsx"
    if not path.exists():
        return []
    warnings.filterwarnings("ignore", message="Cannot parse header or footer")
    x = pd.ExcelFile(path)
    pw = {"Democratic": "DEMOCRAT", "Republican": "REPUBLICAN", "Libertarian": "LIBERTARIAN", "L": "LIBERTARIAN", "R": "REPUBLICAN", "D": "DEMOCRAT"}
    out = []
    m = pd.read_excel(x, sheet_name=0, dtype=str).fillna("")
    for c, pct, dist, first, mid, last, sfx, party, v in zip(m["COUNTY"], m["PRECINCT"], m["DISTRICT"], m["FIRST"], m["MIDDLE"], m["LAST"], m["SUFFIX"], m["PARTY"], m["VOTES"]):
        if not str(v).strip():
            continue
        name = re.sub(r"\s+", " ", f"{first} {mid} {last} {sfx}").strip().upper()
        out.append((fips[re.sub(r"[^a-z]", "", c.lower())], c.upper(), pct.strip().upper(), "USH", str(int(float(dist))), name, pw.get(party.strip(), party.strip().upper()), False, "TOTAL", int(float(v))))
    j = pd.read_excel(x, sheet_name="JOHNSON", header=None, dtype=str).fillna("")
    cands = [(k, re.match(r"(.*?)\s*\((\w+)\)", j.iat[1, k])) for k in range(1, j.shape[1]) if j.iat[1, k].strip()]
    start = next(i for i in range(len(j)) if j.iat[i, 0].strip() == "Jurisdiction Wide") + 1
    for i in range(start, len(j)):
        if j.iat[i, 0].strip() == "Total":
            break
        for k, cm in cands:
            if j.iat[i, k].strip():
                out.append((fips["johnson"], "JOHNSON", j.iat[i, 0].strip().upper(), "USH", "3", cm.group(1).upper(), pw.get(cm.group(2), ""), False, "TOTAL", int(float(j.iat[i, k]))))
    sg = pd.read_excel(x, sheet_name="SEDGWICK", header=None, dtype=str).fillna("")
    for i in range(1, len(sg)):
        if sg.iat[i, 0].strip() and sg.iat[i, 2].strip():
            out.append((fips["sedgwick"], "SEDGWICK", sg.iat[i, 0].strip().upper(), "USH", "4", sg.iat[i, 1].strip().upper(), "", False, "TOTAL", int(float(sg.iat[i, 2]))))
    sh = pd.read_excel(x, sheet_name="SHAWNEE", header=None, dtype=str).fillna("")
    cols = [(k, sh.iat[0, k].strip().upper(), sh.iat[1, k].strip().upper().replace("DEMOCRATIC", "DEMOCRAT")) for k in range(2, sh.shape[1]) if sh.iat[0, k].strip()]
    for i in range(3, len(sh)):
        pct = sh.iat[i, 0].strip()
        if pct.upper() == "TOTAL":
            break
        if pct:
            for k, name, party in cols:
                if sh.iat[i, k].strip():
                    out.append((fips["shawnee"], "SHAWNEE", pct.upper(), "USH", "2", name, party, False, "TOTAL", int(float(sh.iat[i, k]))))
    return out


def _kansas_president_2012(fips: dict[str, str]) -> list[tuple]:
    """President by precinct (sos.ks.gov/elections/12elec/2012_general_president_official_results.xlsx, 2026-12-20) →
    raw/official/ks/2012/. The same workbook layout as the U.S. House file, statewide: the long table, then JOHNSON
    (tickets over up to two header rows, precincts from "Jurisdiction Wide" to Total), SEDGWICK (a row per precinct
    and candidate) and SHAWNEE (a ticket per column down to TOTAL)."""
    import warnings
    path = RAW / "official" / "ks" / "2012" / "2012_general_president_official_results.xlsx"
    if not path.exists():
        return []
    warnings.filterwarnings("ignore", message="Cannot parse header or footer")
    x = pd.ExcelFile(path)
    who = [("OBAMA", "BARACK OBAMA", "DEMOCRAT"), ("ROMNEY", "MITT ROMNEY", "REPUBLICAN"), ("JOHNSON", "GARY JOHNSON", "LIBERTARIAN"), ("BALDWIN", "CHUCK BALDWIN", "REFORM")]
    def ticket(s: str) -> tuple[str, str]:
        return next(((n, p) for k, n, p in who if k in s.upper()), ("WRITE-IN", ""))
    out = []
    def add(county: str, pct: str, cand: str, v) -> None:
        if str(v).strip() and pct.strip():
            name, party = ticket(cand)
            out.append((fips[re.sub(r"[^a-z]", "", county.lower())], county.upper(), pct.strip().upper(), "PRES", "", name, party, name == "WRITE-IN", "TOTAL", int(float(v))))
    m = pd.read_excel(x, sheet_name=0, dtype=str).fillna("")
    for c, pct, last, v in zip(m["COUNTY"], m["PRECINCT"], m["LAST"], m["VOTES"]):
        if c.strip():
            add(c, pct, last, v)
    j = pd.read_excel(x, sheet_name="JOHNSON", header=None, dtype=str).fillna("")
    start = next(i for i in range(len(j)) if j.iat[i, 0].strip() == "Jurisdiction Wide") + 1
    cols = [(k, " ".join(j.iat[i, k] for i in range(start - 1))) for k in range(1, j.shape[1], 2)]
    for i in range(start, len(j)):
        if j.iat[i, 0].strip() == "Total":
            break
        for k, head in cols:
            if head.strip():
                add("Johnson", j.iat[i, 0], head, j.iat[i, k])
    sg = pd.read_excel(x, sheet_name="SEDGWICK", header=None, dtype=str).fillna("")
    for i in range(1, len(sg)):
        add("Sedgwick", sg.iat[i, 0], sg.iat[i, 1], sg.iat[i, 2])
    sh = pd.read_excel(x, sheet_name="SHAWNEE", header=None, dtype=str).fillna("")
    for i in range(3, len(sh)):
        if sh.iat[i, 0].strip().upper() == "TOTAL":
            break
        for k in range(1, 5):
            add("Shawnee", sh.iat[i, 0], sh.iat[0, k], sh.iat[i, k])
    return out


def kansas_2014() -> None:
    """2014 Kansas House. The Secretary of State published district totals only ("2014 General Election Official
    Results.pdf", raw/official/ks/2014/), and of the county election offices only Sedgwick's results are still
    online by precinct: sedgwickcounty.org/elections/election-results/2014-general/ embeds the official canvass as
    JSON ("const Results = {...}": Races → Candidates → PrecinctVotes by precinct number), saved as
    raw/official/ks/2014/sedgwick_2014_general.html. Those precincts are written here; every other district is brought
    to its certified total by the builder (DISTRICT_CERTIFIED, county split from ERA_COUNTY_SPLIT). Johnson's November
    report is not online; Shawnee's statement of votes is an image scan."""
    page = (RAW / "official" / "ks" / "2014" / "sedgwick_2014_general.html").read_text()
    i = page.index("const Results = ") + len("const Results = ")
    races = json.JSONDecoder().raw_decode(page[i:])[0]["Races"]
    rows = []
    for r in races:
        m = re.fullmatch(r"State Representative (\d+)(?:ST|ND|RD|TH) DISTRICT", r["Name"].strip(), re.I)
        if not m:
            continue
        for c in r["Candidates"]:
            wi = c["Name"].strip().upper().startswith("WRITE")
            for pre, v in c["PrecinctVotes"].items():
                rows.append(("20173", "SEDGWICK", str(pre), "SLDL", m.group(1), "WRITE-IN" if wi else c["Name"].strip().upper(), "", wi, "TOTAL", int(v)))
    df = pd.DataFrame(rows, columns=COLS)
    print("KS 2014", len(df), "districts", df["district"].nunique(), int(df["votes"].sum()))
    write("KS", 2014, df, variant="official")


def _sedgwick_house_2012() -> list[tuple]:
    """Kansas House 93 to 105, 2012: the Secretary of State's Sedgwick House sheet stops at district 92. The county
    election office's own page for the election (sedgwickcounty.org/elections/election-results/2012-general/, official,
    last updated 2012-11-16) embeds the canvass as JSON, as its 2014 page does → raw/official/ks/2012/
    sedgwick_2012_general.html. Its precincts are the codes of the state's president sheet ("401", "DB13 & 24 & 27"),
    put on the legislature sheets' names by _sedgwick_2012_names. The page prints no party: the Democratic and
    Republican candidates are named here; the other two (Thimesch in 93, Batson in 105) carry none."""
    party = {"EDWARDS": "REPUBLICAN", "FLAHARTY": "DEMOCRAT", "GOICO": "REPUBLICAN", "BOMAN": "REPUBLICAN", "SAWYER": "DEMOCRAT", "LINDSEY": "REPUBLICAN",
             "WHIPPLE": "DEMOCRAT", "OSTERMAN": "REPUBLICAN", "SWENSON": "DEMOCRAT", "HERMANSON": "REPUBLICAN", "HEDKE": "REPUBLICAN", "HAWKINS": "REPUBLICAN",
             "WILLOUGHBY": "DEMOCRAT", "SEIWERT": "REPUBLICAN", "VICTORS": "DEMOCRAT", "HICKS": "DEMOCRAT", "HUTTON": "REPUBLICAN"}
    page = (RAW / "official" / "ks" / "2012" / "sedgwick_2012_general.html").read_text()
    i = page.index("const Results = ") + len("const Results = ")
    rows = []
    for r in json.JSONDecoder().raw_decode(page[i:])[0]["Races"]:
        m = re.fullmatch(r"State Representative (\d+)(?:ST|ND|RD|TH) DISTRICT", r["Name"].strip(), re.I)
        if not m or int(m.group(1)) < 93:
            continue
        for c in r["Candidates"]:
            name = re.sub(r'\s+', " ", re.sub(r'"[^"]*"|\bII\b', "", c["Name"])).strip().upper()
            wi = name.startswith("WRITE")
            for pre, v in c["PrecinctVotes"].items():
                rows.append(("20173", "SEDGWICK COUNTY PAGE", str(pre).strip().upper(), "SLDL", m.group(1), "WRITE-IN" if wi else name,
                             "" if wi else party.get(name.split()[-1], ""), wi, "TOTAL", int(v)))
    return rows


def _sedgwick_2012_names(rows: list[tuple]) -> list[tuple]:
    """Sedgwick County (Wichita) precincts under one name in all four 2012 workbooks: the president and U.S. House sheets
    use codes ("101", "DB11", "AT01", "PA02 & PA03"), the legislature sheets words ("WICHITA PRECINCT 101", "DERBY WARD 01
    PRECINCT 01"). A merged code takes the name of the member the legislature sheets list. Misprints in the state's
    sheets are put right (Shawnee's Apache and Elmont too)."""
    typo = {("20173", "WICHITE PRECINCT 512"): "WICHITA PRECINCT 512", ("20173", "IJNION PRECINCT 01"): "UNION PRECINCT 01",
            ("20177", "APACE"): "APACHE", ("20177", "ELMOT"): "ELMONT"}
    town = {"AF": "AFTON", "EA": "EAGLE", "ER": "ERIE", "GA": "GARDEN PLAIN", "GD": "GRAND RIVER", "GO": "GODDARD", "GR": "GREELEY", "LI": "LINCOLN", "MO": "MORTON",
            "NI": "NINNESCAH", "SH": "SHERMAN", "VA": "VALLEY CENTER TOWNSHIP", "VI": "VIOLA", "AT": "ATTICA", "BA": "BEL AIRE", "DL": "DELANO", "GN": "GRANT", "GY": "GYPSUM",
            "IL": "ILLINOIS", "KE": "KECHI", "MI": "MINNEHA", "MV": "MULVANE", "OH": "OHIO", "PA": "PARK", "PY": "PAYNE", "RI": "RIVERSIDE", "RO": "ROCKFORD", "SA": "SALEM",
            "UN": "UNION", "WA": "WACO", "DB": "DERBY", "HA": "HAYSVILLE", "PC": "PARK CITY", "VC": "VALLEY CENTER"}
    def word(code: str, first: str) -> str:
        if code.isdigit() and first.isdigit():
            return f"WICHITA PRECINCT {code}"
        pre = code[:2] if code[:1].isalpha() else first[:2]
        num = re.sub(r"\D", "", code)
        if not num:
            return town[pre]
        return f"{town[pre]} WARD 0{num[0]} PRECINCT 0{num[1]}" if pre in ("DB", "HA", "PC", "VC") else f"{town[pre]} PRECINCT {num.zfill(2)}"
    # the Senate sheet prints Garden Plain as GRANT, Grand River as GRAND, Gypsum 01 and 02 as GREELEY
    sen = {"NINNESCAH PRECINCT 01": "NINNESCAH", "GRANT": "GARDEN PLAIN", "GRAND": "GRAND RIVER", "GREELEY PRECINCT 01": "GYPSUM PRECINCT 01", "GREELEY PRECINCT 02": "GYPSUM PRECINCT 02"}
    rows = [(*r[:2], sen.get(r[2], typo.get((r[0], r[2]), r[2])) if r[0] == "20173" else typo.get((r[0], r[2]), r[2]), *r[3:]) for r in rows]
    listed = {r[2] for r in rows if r[0] == "20173" and r[3] in ("SLDU", "SLDL") and r[1] != "SEDGWICK COUNTY PAGE"}
    out = []
    for r in rows:
        if r[0] == "20173" and (r[3] in ("PRES", "USH") or r[1] == "SEDGWICK COUNTY PAGE"):
            r = (r[0], "SEDGWICK", *r[2:])
            codes = [c.strip() for c in r[2].split("&")]
            names = [word(c, codes[0]) for c in codes]
            r = (*r[:2], next((n for n in names if n in listed), names[0]), *r[3:])
        out.append(r)
    return out


def kansas_2012() -> None:
    """Secretary of State 2012 general, Kansas House and Senate by precinct (sos.ks.gov/elections/12elec/
    2012_general_ks_{house,senate}_official_results.xlsx) → raw/official/ks/2012/. The first sheet is one long table
    (COUNTY, PRECINCT, RACE, DISTRICT, FIRST/MIDDLE/LAST, PARTY, VOTES; the CANDIDATE column is a formula), with a
    few counties' ADVANCE / PROVISIONAL lines as their own precincts. Johnson, Sedgwick and Shawnee have sheets of
    their own: Johnson wide (a district header over vote/percent column pairs, candidate names over up to two rows
    with "(R)"/"(D)", one row per precinct, "-" for a precinct outside the district), Sedgwick and Shawnee in
    blocks (district header, candidate surnames, party row, precincts, TOTALS). Block headers that are wrong in the
    file are set by the block's order (Sedgwick Senate: 16, 25, 26, …, 31, 32; Shawnee Senate: 18, 19, 20). The
    Sedgwick House sheet stops at district 92."""
    import openpyxl
    fips = county_fips("KS")
    rows: list[tuple] = []
    party_word = {"R": "REPUBLICAN", "D": "DEMOCRAT", "L": "LIBERTARIAN"}
    fixed = {("senate", "SEDGWICK"): ["16", "25", "26", "27", "28", "29", "30", "31", "32"], ("senate", "SHAWNEE"): ["18", "19", "20"]}
    for chamber, office in (("house", "SLDL"), ("senate", "SLDU")):
        wb = openpyxl.load_workbook(RAW / "official" / "ks" / "2012" / f"ks_2012_general_ks_{chamber}_official_results.xlsx", read_only=True, data_only=False)
        sheets = wb.sheetnames
        for r in list(wb[sheets[0]].iter_rows(values_only=True))[1:]:
            if not r[0] or r[3] is None or r[10] is None:
                continue
            name = " ".join(str(x).strip() for x in (r[5], r[6], r[7], r[8]) if x and str(x).strip())
            rows.append((fips[re.sub(r"[^a-z]", "", str(r[0]).lower())], str(r[0]).upper(), str(r[1]).strip().upper(), office, str(int(r[3])),
                         name.upper(), str(r[9] or "").upper().replace("DEMOCRATIC", "DEMOCRAT"), False, "TOTAL", r[10]))
        for sheet in sheets[1:]:
            county = re.match(r"[A-Z]+", sheet).group(0)
            grid = [list(r) for r in wb[sheet].iter_rows(values_only=True)]
            if county == "JOHNSON":
                hdr = grid[0]
                dist = ""
                cols = []
                for j in range(1, len(hdr)):
                    if hdr[j] and re.search(r"\d+", str(hdr[j])):
                        dist = re.search(r"(\d+)", str(hdr[j])).group(1)
                    name = " ".join(str(grid[k][j]).strip() for k in (1, 2) if grid[k][j])
                    if dist and name:
                        pm = re.search(r"\(([RDL])\)", name)
                        cols.append((j, dist, re.sub(r"\s*\([A-Z]+\)", "", name).strip().upper(), party_word.get(pm.group(1), "") if pm else ""))
                for r in grid[5:]:
                    pname = str(r[0] or "").strip()
                    if pname.upper() == "TOTAL":  # the precincts end here; a roll-up by city and totals again follow
                        break
                    if not pname or pname.upper() == "JURISDICTION WIDE":
                        continue
                    for j, dist, name, party in cols:
                        v = r[j] if j < len(r) else None
                        if isinstance(v, (int, float)):
                            rows.append((fips["johnson"], "JOHNSON", pname.upper(), office, dist, name, party, False, "TOTAL", v))
            else:
                order = iter(fixed.get((chamber, county), []))
                i = 0
                while i < len(grid):
                    r = grid[i]
                    if r[1] and isinstance(r[1], str) and not r[1].startswith("=") and i + 1 < len(grid) and grid[i + 1][1] and str(grid[i + 1][1]).isupper() and str(grid[i + 1][1]) in ("REPUBLICAN", "DEMOCRATIC", "LIBERTARIAN"):
                        if (chamber, county) in fixed:
                            dist = next(order)
                        else:
                            dist = str(int(re.search(r"(\d+)", str(r[0])).group(1)))
                        cands = [(j, str(r[j]).strip().upper(), str(grid[i + 1][j]).upper().replace("DEMOCRATIC", "DEMOCRAT")) for j in range(1, len(r)) if r[j]]
                        i += 2
                        while i < len(grid) and not (grid[i][0] and str(grid[i][0]).upper().startswith("TOTAL")):
                            g = grid[i]
                            if g[0] and not (g[1] and isinstance(g[1], str) and i + 1 < len(grid) and grid[i + 1][1] in ("REPUBLICAN", "DEMOCRATIC", "LIBERTARIAN")):
                                for j, name, party in cands:
                                    if j < len(g) and isinstance(g[j], (int, float)):
                                        rows.append((fips[county.lower()], county, str(g[0]).strip().upper(), office, dist, name, party, False, "TOTAL", g[j]))
                            elif g[0]:
                                break
                            i += 1
                        continue
                    i += 1
    rows += _kansas_us_house_2012(fips) + _kansas_president_2012(fips) + _sedgwick_house_2012()
    # Wilson County is in the state canvass twice (every row printed twice, in every contest: 7,434 votes for president,
    # 7,108 eligible citizens). The certified state and district totals carry the double count; the precincts count it
    # once, as the site's county rows do (user, 2026-12-20).
    rows = _sedgwick_2012_names(rows)
    wilson = [r for r in rows if r[0] == "20205"]
    once = list(dict.fromkeys(wilson))
    for o in ("PRES", "USH", "SLDU", "SLDL"):
        if 2 * sum(int(r[-1]) for r in once if r[3] == o) != sum(int(r[-1]) for r in wilson if r[3] == o):
            print("KS 2012 Wilson", o, "is not a plain doubling", sum(int(r[-1]) for r in wilson if r[3] == o), sum(int(r[-1]) for r in once if r[3] == o))
    rows = [r for r in rows if r[0] != "20205"] + once
    df = pd.DataFrame(rows, columns=COLS).groupby(COLS[:-1], as_index=False)["votes"].sum()
    print("KS 2012", len(df), df.groupby(["office", "party"])["votes"].sum().to_dict())
    write("KS", 2012, df, variant="official")


MD_COUNTIES = ["Allegany", "Anne Arundel", "Baltimore City", "Baltimore County", "Calvert", "Caroline", "Carroll", "Cecil", "Charles",
               "Dorchester", "Frederick", "Garrett", "Harford", "Howard", "Kent", "Montgomery", "Prince George's", "Queen Anne's",
               "St. Mary's", "Somerset", "Talbot", "Washington", "Wicomico", "Worcester"]


def maryland_2014(year: int = 2014) -> None:
    """State Board of Elections 2014 general (elections.maryland.gov/elections/archive/2014/election_data/) →
    raw/official/md/2014/. All_By_Precinct_2014_General.csv holds election-night votes only, by county code
    (01–24, the Board's order), election district and precinct ("03-00", as MEDSL writes later years). Early,
    absentee, provisional and second-absentee votes are only in {County}_County_2014_General.csv, per candidate
    and office district: they enter as one "COUNTY FLOATING" line per county, which the builder spreads over the
    district's precincts. House of Delegates sub-districts keep their letter ("001C")."""
    fips = {}
    with open(ROOT / "data" / "county_template.csv", newline="") as fh:
        for r in csv.DictReader(fh):
            if r["state"] == "MD":
                fips[r["county_name"].replace(" County", "") if r["county_name"] != "Baltimore County" else "Baltimore County"] = r["county_id"].zfill(5)
    fips["Baltimore City"] = "24510"
    fips.setdefault("Baltimore County", "24005")
    def code(name: str) -> str:
        key = {"Baltimore County": "Baltimore County"}.get(name, name)
        hit = fips.get(key) or next(v for k, v in fips.items() if re.sub(r"[^a-z]", "", k.lower()) == re.sub(r"[^a-z]", "", key.lower()))
        return hit
    def office_of(name: str):
        return {"House of Delegates": "SLDL", "State Senator": "SLDU", "Rep in Congress": "USH", "U.S. Senator": "USS", "Governor / Lt. Governor": "GOV", "President - Vice Pres": "PRES"}.get(name.strip())
    def dist_of(x: str) -> str:
        m = re.fullmatch(r"0*(\d+)([A-Z]?)", x.strip())
        return f"{int(m.group(1)):03d}{m.group(2)}" if m else x.strip()
    base = RAW / "official" / "md" / str(year)  # 2012 (U.S. Senate and House, 2026-12-20): the same files and layout
    rows: list[tuple] = []
    d = pd.read_csv(base / f"All_By_Precinct_{year}_General.csv", dtype=str, na_filter=False, encoding="latin-1")
    for c, ed, ep, cand, party, off, dist, wi, v in zip(d["County"], d["Election District"], d["Election Precinct"], d["Candidate Name"], d["Party"],
                                                     d["Office Name"], d["Office District"], d["Write-In?"], d["Election Night Votes"]):
        o = office_of(off)
        if not o:
            continue
        name = MD_COUNTIES[int(c) - 1]
        rows.append((code(name), name.upper(), f"{int(ed):02d}-{int(ep):02d}", o, (str(int(dist)) if o == "USH" else "" if o in ("USS", "GOV", "PRES") else dist_of(dist)), cand.strip().upper(), party.strip().upper(), wi.strip() == "Y", "ELECTION DAY", v or 0))
    for name in MD_COUNTIES:
        f = base / (re.sub(r"[ ']", "_", name).replace("Prince_George_s", "Prince_Georges").replace("Queen_Anne_s", "Queen_Annes").replace("St._Mary_s", "St._Marys").replace("Baltimore_County", "Baltimore") + f"_County_{year}_General.csv")
        if name == "Baltimore City":
            f = base / f"Baltimore_City_County_{year}_General.csv"
        c = pd.read_csv(f, dtype=str, na_filter=False, encoding="latin-1")
        for cand, party, off, dist, wi, *v in zip(c["Candidate Name"], c["Party"], c["Office Name"], c["Office District"], c["Write-In?"],
                                                   c["Early Votes"], c["Absentees Votes"], c["Provisional Votes"], c["2nd Absentees Votes"]):
            o = office_of(off)
            if not o:
                continue
            for mode, x in zip(("EARLY", "ABSENTEE", "PROVISIONAL", "ABSENTEE 2"), v):
                if x and x != "0":
                    rows.append((code(name), name.upper(), "COUNTY FLOATING", o, (str(int(dist)) if o == "USH" else "" if o in ("USS", "GOV", "PRES") else dist_of(dist)), cand.strip().upper(), party.strip().upper(), wi.strip() == "Y", mode, x))
    party = {"DEM": "DEMOCRAT", "REP": "REPUBLICAN", "LIB": "LIBERTARIAN", "GRN": "GREEN"}
    df = pd.DataFrame(rows, columns=COLS)
    df["votes"] = df["votes"].map(lambda x: x if str(x).strip().isdigit() else 0)  # "#NULL#" in a few precinct cells
    df["party"] = df["party"].map(lambda p: party.get(p, p))
    print("MD", year, len(df), df.assign(v=pd.to_numeric(df["votes"])).groupby(["office", "mode"])["v"].sum().to_dict())
    write("MD", year, df, variant="official")


# Candidates whose surname the builder cannot place by party from the site's results (shared with another
# candidate in the state, or a third party sharing a major-party surname); parties from the 2012 canvass.
NV_PARTY = {(2012, "JUSTIN JONES"): "DEMOCRAT", (2012, "MARI NAKASHIMA ST. MARTIN"): "REPUBLICAN",
            (2012, "JONATHAN J. HANSEN"): "INDEPENDENT AMERICAN"}


def nevada(year: int) -> None:
    """Secretary of State precinct-level results CSV (nvsos.gov "Precinct-Level Results", 2012 document 3660, 2014
    document 3651; the live site refuses scripts, the Wayback copies are used) → raw/official/nv/{year}/precinct.csv.
    Columns Jurisdiction, Precinct, Contest, Selection, Votes after three note lines. A precinct whose turnout in a
    race is 1–9 shows "*" (Nevada law): read as 0, so sums fall a little short of the canvass. No party: the
    builder takes it from the site's results by surname."""
    fips = county_fips("NV")
    d = pd.read_csv(RAW / "official" / "nv" / str(year) / "precinct.csv", skiprows=3, dtype=str, na_filter=False, encoding="latin-1")
    rows = []
    for j, pct, contest, sel, v in zip(d["Jurisdiction"], d["Precinct"], d["Contest"], d["Selection"], d["Votes"]):
        m = re.fullmatch(r"State (Senate|Assembly), District\s+(\d+)", re.sub(r"\s+", " ", contest).strip())
        fed = None if m else statewide_contest(contest)
        if not m and not fed:
            continue
        name = re.sub(r"\s+", " ", sel).strip().upper()
        if "," in name:
            last, first = [x.strip() for x in name.split(",", 1)]
            name = f"{first} {last}"
        rows.append((fips[re.sub(r"[^a-z]", "", j.lower())], j.upper(), pct.strip().upper(), fed[0] if fed else "SLDU" if m.group(1) == "Senate" else "SLDL", fed[1] if fed else m.group(2),
                     name, NV_PARTY.get((year, name), ""), False, "TOTAL", 0 if v.strip() in ("*", "") else v))
    df = pd.DataFrame(rows, columns=COLS)
    print("NV", year, len(df), df.assign(v=pd.to_numeric(df["votes"])).groupby("office")["v"].sum().to_dict(), "masked", int((d["Votes"].str.strip() == "*").sum()))
    write("NV", year, df, variant="official")


NM_OFFICE = {"State Senate": "SLDU", "State Representative": "SLDL", "United States Representative": "USH", "United States Senator": "USS", "President of the United States": "PRES", "Governor": "GOV"}  # governor added 2026-12-20


def new_mexico(year: int) -> None:
    """Secretary of State ElectionStats archive (nm.elstats.civera.com, bulk download_search.csv for the 2012
    elections) → raw/official/nm/2012/2012_all.csv. One row per candidate, division and vote channel (Regular,
    Absentee, Early - Absentee); channels are summed. Precinct divisions only (the county rows repeat them);
    the primary and the "Total Votes/Ballots Cast" rows are left out. "*" (masked small count) reads as 0."""
    fips = county_fips("NM")
    fips.setdefault("donaana", next(v for k, v in fips.items() if k.startswith("do")))
    d = pd.read_csv(RAW / "official" / "nm" / str(year) / f"{year}_all.csv", dtype=str, na_filter=False, low_memory=False)
    # A few precinct rows carry no county; the same division id has one in other contests.
    known = d[d["hierarchy_division_name_1"] != ""].drop_duplicates("division_id").set_index("division_id")["hierarchy_division_name_1"]
    blank = d["hierarchy_division_name_1"] == ""
    d.loc[blank, "hierarchy_division_name_1"] = d.loc[blank, "division_id"].map(known).fillna("")
    d = d[(d["election_type"] == "General") & (d["division_type"] == "Precinct")
          & d["office_name"].isin(list(NM_OFFICE)) & ~d["candidate_name"].str.startswith("Total ")]
    rows = []
    for o, dist, cand, party, county, pct, v in zip(d["office_name"], d["district_name"], d["candidate_name"], d["candidate_party_name"],
                                                     d["hierarchy_division_name_1"], d["division_name"], d["votes"]):
        rows.append((fips[re.sub(r"[^a-z]", "", county.lower())], county.upper(), pct.strip().zfill(3), NM_OFFICE[o],
                     "" if NM_OFFICE[o] in ("USS", "PRES", "GOV") else re.sub(r"\D", "", dist) or dist, re.sub(r"\s+", " ", cand).strip().upper(), party.upper(), False, "TOTAL", 0 if v.strip() in ("*", "") else v))
    df = pd.DataFrame(rows, columns=COLS)
    df = df.assign(votes=pd.to_numeric(df["votes"])).groupby(COLS[:-1], as_index=False)["votes"].sum()
    print("NM", year, len(df), df.groupby("office")["votes"].sum().to_dict())
    write("NM", year, df, variant="official")


def west_virginia_2012(year: int = 2012) -> None:
    """Secretary of State results archive, one CSV per county (apps.sos.wv.gov/elections/results/readfile.aspx?eid=13
    &countyId=1..55&format=csv) → raw/official/wv/2012/c{n}.csv. One row per candidate and precinct, absentee and
    early votes inside the precinct rows. House of Delegates districts elect up to seven members; every candidate
    is a row. 2014: eid=21, saved as raw/official/wv/2014/wv2014_c{n}.csv, same columns."""
    import glob
    fips = county_fips("WV")
    party = {"D": "DEMOCRAT", "R": "REPUBLICAN", "M": "MOUNTAIN", "C": "CONSTITUTION", "L": "LIBERTARIAN"}
    rows = []
    for f in sorted(glob.glob(str(RAW / "official" / "wv" / str(year) / "*c*.csv"))):
        d = pd.read_csv(f, dtype=str, na_filter=False)
        d = d[d["OfficeDescription"].isin(["House of Delegates", "State Senate"]) | d["OfficeDescription"].map(lambda t: bool(statewide_contest(t)))]  # statewide added 2026-12-20
        for c, pct, name, pc, pn, o, dist, v in zip(d["CountyName"], d["Precinct"], d["Name"], d["PartyCode"], d["PartyName"],
                                                    d["OfficeDescription"], d["District"], d["Votes"]):
            sw = statewide_contest(o) if o not in ("House of Delegates", "State Senate") else None
            rows.append((fips[re.sub(r"[^a-z]", "", c.lower())], c.upper(), pct.strip().upper(), sw[0] if sw else "SLDU" if o == "State Senate" else "SLDL",
                         (dist.lstrip("0") if sw[0] == "USH" else "") if sw else dist,
                         re.sub(r"\s+", " ", name).strip().upper(), party.get(pc, pn.upper()), False, "TOTAL", int(v or 0)))
    df = pd.DataFrame(rows, columns=COLS)
    print("WV", year, len(df), df.groupby("office")["votes"].sum().to_dict())
    write("WV", year, df, variant="official")


def iowa_2014() -> None:
    """Secretary of State county result workbooks (sos.iowa.gov/elections/results/xls/2014/general/{County}.xlsx; the
    live site refuses scripts, Wayback 2015-04 copies) → raw/official/ia/2014/{County}.xlsx. One wide sheet:
    RaceTitle, CandidateName, PoliticalPartyName, then "{County}-{Precinct} Absentee|Polling|Total" per precinct and
    a county total last. Contests "State Senator Dist. 15", "State Rep. Dist. 30". The Total columns are read; a
    write-in row has a blank party."""
    import glob
    fips = county_fips("IA")
    pw = {"Republican Party": "REPUBLICAN", "Democratic Party": "DEMOCRAT", "Libertarian Party": "LIBERTARIAN"}
    rows = []
    files = sorted(glob.glob(str(RAW / "official" / "ia" / "2014" / "*.xlsx")))
    for f in files:
        county = Path(f).stem.replace("_", " ")
        if county.lower() == "statewide":
            continue
        g = pd.read_excel(f, sheet_name=0, header=None, dtype=str).fillna("")
        head = [str(x).strip() for x in g.iloc[0].tolist()]
        cols = [(j, re.sub(r"\s+Total$", "", h)) for j, h in enumerate(head) if h.endswith(" Total") and "-" in h]
        for i in range(1, len(g)):
            row = [str(x).strip() for x in g.iloc[i].tolist()]
            m = re.fullmatch(r"State (Senator|Rep\.) Dist\. (\d+)", re.sub(r"\s+", " ", row[0]))
            sw = None if m else statewide_contest(re.sub(r"\s+", " ", row[0]).replace("Governor/ Lt.", "Governor/Lt."))  # statewide added 2026-12-20
            if not m and not sw:
                continue
            cand = re.sub(r"\s+", " ", row[1]).upper()
            wi = cand.startswith("WRITE") or not row[2]
            for j, pct in cols:
                v = int(float(row[j] or 0))
                rows.append((fips[re.sub(r"[^a-z]", "", county.lower())], county.upper(), pct.split("-", 1)[1].strip().upper(),
                             *(sw or ("SLDU" if m.group(1) == "Senator" else "SLDL", m.group(2))), "WRITE-IN" if wi else cand,
                             "" if wi else pw.get(row[2], row[2].upper()), wi, "TOTAL", v))
    df = pd.DataFrame(rows, columns=COLS)
    print("IA 2014", len(files), "files", len(df), df.groupby("office")["votes"].sum().to_dict())
    write("IA", 2014, df, variant="official")


def alabama_2012() -> None:
    """Secretary of State 2012 general precinct files (sos.alabama.gov/sites/default/files/election-data/2017-06/
    2012General-PrecinctLevel.zip) → raw/official/al/2012/{County}.xlsx (2026-12-20, U.S. House only; Alabama held no
    legislative or Senate race in 2012). Most counties: a workbook with one sheet per contest, the title in row 1
    ("FOR UNITED STATES REPRESENTATIVE, 2ND CONGRESSIONAL DISTRICT (Vote For 1)"), candidates over column groups
    (Polling, …, Total Votes) and a row per precinct incl. ABSENTEE and PROVISIONAL, down to "Totals:". Montgomery:
    Contest Title / Party / Candidate rows with a column per precinct ("FOR UNITED STATES REPRESENTATIVE," without its
    district: taken from the candidate's surname). Bullock, Butler, Hale and Wilcox say "Precinct Results Unavailable":
    the builder fills them from the certified county figures (USE_SITE_COUNTIES)."""
    import glob
    fips = county_fips("AL")
    fips["radolph"] = fips["randolph"]  # the zip's file name
    rows = []

    def fed(title: str, cand: str):
        oc = statewide_contest(re.sub(r"\(Vote For \d+\)", "", str(title)))
        if oc and oc[0] == "USH" and not oc[1]:
            oc = ("USH", ush_district_by_surname("AL", 2012).get(surname_key(cand), ""))
        return oc if oc and oc[0] in ("USH", "PRES") else None  # president added 2026-12-20

    for f in sorted(glob.glob(str(RAW / "official" / "al" / "2012" / "*.xlsx"))):
        county = Path(f).stem
        x = pd.ExcelFile(f)
        first = pd.read_excel(x, sheet_name=0, header=None, dtype=str, nrows=2)
        if str(first.iat[0, 0]).strip() == "Precinct Results Unavailable":
            continue
        if str(first.iat[0, 0]).strip() == "Contest Title":
            g = pd.read_excel(x, sheet_name=0, header=None, dtype=str)
            heads = [str(h) for h in g.iloc[0]]
            for _, r in g.iloc[1:].iterrows():
                cand = str(r[2]).strip()
                oc = fed(r[0], cand)
                if not oc or re.fullmatch(r"(?i)(over|under) votes", cand):
                    continue
                wi = cand.lower().startswith("write")
                for j in range(3, len(heads)):
                    v = str(r[j]).strip()
                    if v not in ("", "nan"):
                        rows.append((fips[re.sub(r"[^a-z]", "", county.lower())], county.upper(), re.sub(r"\s+", " ", heads[j]).strip().upper(), oc[0], oc[1],
                                     "WRITE-IN" if wi else cand.upper(), "" if wi else {"DEM": "DEMOCRAT", "REP": "REPUBLICAN"}.get(str(r[1]).strip(), ""), wi, "TOTAL", int(float(v))))
            continue
        for sh in x.sheet_names:
            if sh in ("Table of Contents", "Registered Voters"):
                continue
            g = pd.read_excel(x, sheet_name=sh, header=None, dtype=str)
            if g.shape[0] < 4:
                continue
            title = str(g.iat[0, 0])
            names = [(j, str(g.iat[1, j]).strip()) for j in range(1, g.shape[1]) if str(g.iat[1, j]).strip() not in ("", "nan")]
            if not names or not fed(title, names[0][1]):
                continue
            cols = []
            for k, (j, name) in enumerate(names):
                end = names[k + 1][0] if k + 1 < len(names) else g.shape[1]
                tot = next((c for c in range(j, end) if str(g.iat[2, c]).strip() == "Total Votes"), None)
                if tot is not None:
                    cols.append((tot, name, fed(title, name)))
            for i in range(3, g.shape[0]):
                pct = str(g.iat[i, 0]).strip()
                if pct in ("", "nan") or pct.startswith("Totals"):
                    continue
                for c, name, oc in cols:
                    v = str(g.iat[i, c]).strip()
                    if oc and v not in ("", "nan"):
                        wi = name.lower().startswith("write")
                        rows.append((fips[re.sub(r"[^a-z]", "", county.lower())], county.upper(), re.sub(r"\s+", " ", pct).upper(), oc[0], oc[1],
                                     "WRITE-IN" if wi else name.upper(), "", wi, "TOTAL", int(float(v))))
    df = pd.DataFrame(rows, columns=COLS)
    df["candidate"] = df["candidate"].replace({"DANIEL H. BOWMAN": "DANIEL H. BOMAN"})  # three counties' spelling (AL-4)
    df = df.groupby(COLS[:-1], as_index=False)["votes"].sum()
    print("AL 2012", len(df), df.groupby(["office", "district"])["votes"].sum().to_dict(), "counties", df["county"].nunique())
    write("AL", 2012, df, variant="official")


def alabama_2014() -> None:
    """Secretary of State 2014 general precinct files (sos.alabama.gov/sites/default/files/election-data/2017-06/
    2014General-precinctLevel.zip) → raw/official/al/2014/, one file per county in three layouts:
    - "2014-General-{County}.xlsx" (and Jefferson's .xls): Contest Title, Party, Candidate, then one column per precinct
      plus ABSENTEE and PROVISIONAL columns (Jefferson adds a registered-voters column, skipped);
    - "{County} 2014 General Precinct.xlsx" (and Bibb, Blount): contest names on row 1 over their candidates'
      columns, "Name (D)" on row 2 (party letter ignored: some are wrong), a row per precinct down to ABSENTEE and PROVISIONAL, then total rows (not read);
    - Chambers.csv, Winston.csv: ES&S long export, votes in the "Registered Voters" column.
    Over and under votes are left out; write-ins kept as write-ins."""
    import glob
    fips = county_fips("AL")
    folder = RAW / "official" / "al" / "2014"
    party_word = {"D": "DEMOCRAT", "DEM": "DEMOCRAT", "R": "REPUBLICAN", "REP": "REPUBLICAN", "L": "LIBERTARIAN", "LIB": "LIBERTARIAN"}
    rows = []

    def contest(t: str):
        t = re.sub(r"\s+", " ", str(t)).strip()
        m = re.match(r"STATE (REPRESENTATIVE|SENATOR)\b.*?(\d+)$", t, re.I) or re.match(r"State (Rep|Sen)\.?\s*(?:Dist\.?)?\s*(\d+)", t, re.I)
        if not m:
            return statewide_contest(t)
        return ("SLDU" if m.group(1).upper().startswith("SEN") else "SLDL"), str(int(m.group(2)))

    def add(county, pct, oc, name, party, v):
        name = re.sub(r"\s+", " ", str(name)).strip()
        if re.fullmatch(r"(?i)(over|under) ?votes?", name) or v in ("", "nan", None):
            return
        try:
            n = int(float(v))
        except ValueError:
            return
        wi = bool(re.match(r"(?i)write[- ]?in", name))
        name = {"WADSORTH": "WADSWORTH", "AIBNSWORTH": "AINSWORTH", "LAFLORE": "LEFLORE", "ADERHOLD": "ADERHOLT"}.get(name.upper(), name)  # county-file typos (Walker, DeKalb; U.S. House 2014)
        if oc[0] == "USH" and not oc[1]:  # a county inside one district titles the race without its number
            oc = ("USH", ush_district_by_surname("AL", 2014).get(surname_key(name), ""))
        rows.append((fips[re.sub(r"[^a-z]", "", county.lower())], county.upper(), re.sub(r"\s+", " ", str(pct)).strip().upper(), oc[0], oc[1],
                     "WRITE-IN" if wi else name.upper(), "" if wi else party_word.get(str(party).strip().upper(), str(party).strip().upper()), wi, "TOTAL", n))

    for f in sorted(glob.glob(str(folder / "*.xls*"))):
        name = Path(f).name
        county = re.sub(r"^2014-General-|\s*2014 General Precinct$", "", Path(f).stem)
        g = pd.read_excel(f, header=None, dtype=str)
        if str(g.iat[0, 0]).strip() == "Contest Title":
            heads = [str(x) for x in g.iloc[0]]
            first = 4 if "Registered" in heads[3] else 3
            for _, r in g.iloc[1:].iterrows():
                oc = contest(r[0])
                if oc:
                    for j in range(first, len(heads)):
                        add(county, heads[j], oc, r[2], r[1], str(r[j]))
        else:  # contest names over candidate columns
            cur, cols = None, []
            for j in range(1, g.shape[1]):
                if str(g.iat[0, j]) not in ("nan", ""):
                    cur = contest(g.iat[0, j])
                if cur and str(g.iat[1, j]) not in ("nan", ""):
                    m = re.match(r"(.*?)\s*\(\s*([A-Z]+)\s*\)\s*$", str(g.iat[1, j]))
                    # the "(D)"/"(R)" letters in these files are not reliable (Elmore lists Holmes, a Republican, as D):
                    # the party is left blank and taken from the site's results by surname
                    cols.append((j, cur, m.group(1) if m else g.iat[1, j], ""))
            for i in range(2, len(g)):
                pct = str(g.iat[i, 0])
                if re.search(r"(?i)calculated|reported|total", pct):
                    break
                if pct in ("nan", ""):
                    continue
                for j, oc, cand, pt in cols:
                    add(county, pct, oc, cand, pt, str(g.iat[i, j]))
        del name
    for f in sorted(glob.glob(str(folder / "*.csv"))):
        d = pd.read_csv(f, dtype=str, na_filter=False, encoding="latin-1")
        for county, t, cand, pt, pct, v in zip(d["County"], d["Contest Title"], d["Candidate Name"], d["Party Code"], d["Precinct Name"], d["Registered Voters"]):
            oc = contest(t)
            if oc:
                add(county, pct, oc, cand, pt, v)
    df = pd.DataFrame(rows, columns=COLS)
    print("AL 2014", len(df), df.groupby("office")["votes"].sum().to_dict(), "counties", df["county"].nunique())
    write("AL", 2014, df, variant="official")


def south_carolina_2012(year: int = 2012) -> None:
    """State Election Commission election-night archive, Clarity detail XML per county (enr-scvotes.org/SC/{County}/
    {id}/{version}/reports/detailxml.zip, ids 42514–42559) → raw/official/sc/2012/{County}/detail.xml. Absentee,
    emergency, failsafe and provisional ballots are county pseudo-precincts (spread in the county by the builder).
    A candidate on two party lines has a Choice per line; the party is the Choice's party attribute.
    2014 (2026-12-21): the same per-county files, ids 53425–53470 → raw/official/sc/2014/{County}.zip (the site answers a client that names
    itself; an unnamed one gets 403)."""
    import xml.etree.ElementTree as ET
    fips = county_fips("SC")
    party = {"DEM": "DEMOCRAT", "REP": "REPUBLICAN", "LIB": "LIBERTARIAN", "GRN": "GREEN", "CON": "CONSTITUTION", "WFM": "WORKING FAMILIES",
             "IND": "INDEPENDENCE", "UNC": "INDEPENDENT", "PET": "PETITION", "AMR": "AMERICAN", "UST": "UNITED CITIZENS", "UNI": "UNITED CITIZENS"}
    rows = []
    import zipfile
    if year == 2014:
        roots = [ET.fromstring(zipfile.ZipFile(z).read("detail.xml")) for z in sorted((RAW / "official" / "sc" / "2014").glob("[A-Z]*.zip"))]
    else:
        roots = [ET.parse(z).getroot() for z in sorted((RAW / "official" / "sc" / "2012").glob("*/detail.xml"))]
    for root in roots:
        county = root.findtext("Region").strip()
        for c in root.iter("Contest"):
            m = re.fullmatch(r"State (Senate|House of Representatives) District (\d+)", re.sub(r"\s+", " ", c.get("text")).strip().replace(", District", " District"))
            fed = None if m else statewide_contest(c.get("text"), specials=True)
            if not m and not fed:
                continue
            for ch in c.iter("Choice"):
                cand = re.sub(r"\s+", " ", ch.get("text")).strip().upper()
                wi = cand.startswith("WRITE")
                for pr in ch.iter("Precinct"):
                    rows.append((fips[re.sub(r"[^a-z]", "", county.lower())], county.upper(), re.sub(r"\s+", " ", pr.get("name")).strip().upper(),
                                 fed[0] if fed else "SLDU" if m.group(1) == "Senate" else "SLDL", fed[1] if fed else m.group(2), cand, "" if wi else party.get(ch.get("party") or "", ch.get("party") or ""),
                                 wi, "TOTAL", int(pr.get("votes") or 0)))
    df = pd.DataFrame(rows, columns=COLS).groupby(COLS[:-1], as_index=False)["votes"].sum()
    print("SC", year, len(roots), "counties", len(df), df.groupby("office")["votes"].sum().to_dict())
    write("SC", year, df, variant="official")


WA_ONE_LD = {"ADAMS": "9", "CHELAN": "12", "KITTITAS": "13", "SAN JUAN": "40"}  # counties whose titles carry no district number


WA_ONE_CD = {"CHELAN": "8", "KITTITAS": "8", "SAN JUAN": "2"}  # 2012–2020 map: counties wholly in one district (2014 titles name none)


def _wa_contest(title: str, county: str):
    """A Washington 2014 county contest title → (office, district) for the legislature, else None. Each county
    words it its own way ("Legislative District 9 State Representative Pos. No. 1", "STATE REP 16 DST. POS 1",
    "21st DIST REP POS 2", "Tenth Legislative District - State Representative, Position 1", "State Representative")."""
    t = re.sub(r"\s+", " ", str(title).replace("\xa0", " ")).strip()
    if not re.search(r"(?i)court|judge|initiative|advisory|proposition|commissioner|levy|school|resolution|\bbill\b|joint res|state rep|legislat", t):
        fed = statewide_contest(t)  # governor added 2026-12-20
        if fed and fed[0] == "USH" and not fed[1]:
            # 2014 county files carry no Cong_dist column: "Congressional Dist 3 U.S. Representative 2 Year Term",
            # "U. S. Representative, Second Congressional District", or a bare title in a one-district county
            m = re.search(r"(?i)congressional dist\w*\.?\s*(\d+)", t)
            w = re.search(r"(?i)\b(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)\s+congressional", t)
            ords = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"]
            dist = m.group(1) if m else str(ords.index(w.group(1).lower()) + 1) if w else WA_ONE_CD.get(county, "")
            return ("USH", dist)
        if fed:
            return fed
    if re.search(r"(?i)court|judge|initiative|advisory|proposition|commissioner|congress|united states|u\.? ?s\.? rep|levy|school"
                 r"|resolution|\bbill\b|joint res|\bu\.?\s*s\.?\s*senator|federal", t):  # 2012: measures and the US Senate race
        return None
    if re.search(r"(?i)\bsenat", t):
        office = "SLDU"
    elif re.search(r"(?i)\brep(\.|\b|resentative)", t):
        office = "SLDL"
    else:
        return None
    t = re.sub(r"(?i)^tenth\b", "10th", t)
    m = (re.search(r"(?i)(?:legislative|leg\.?) dist(?:rict)?\.?\s*(?:no\.?)?\s*#?(\d+)", t) or re.search(r"(?i)\b(?:dist(?:rict)?|dst)\.?\s*(?:no\.?)?\s*#?(\d+)", t)
         or re.search(r"(?i)\b(\d+)(?:st|nd|rd|th)?\s+(?:legislative|leg\b|dist|dst)", t) or re.search(r"(?i)\bstate rep\.? (\d+)\b", t)
         or re.search(r"(?i)\b(\d+)(?:st|nd|rd|th)\b", t))
    if m:
        return office, str(int(m.group(1)))
    return (office, WA_ONE_LD[county]) if county in WA_ONE_LD else (office, "")


def washington(year: int) -> None:
    """Secretary of State 2014 general data zip (sos.wa.gov/sites/default/files/2023-05/2014-general-data.zip →
    Precinct_Results/2014Gen by-precinct data (by county).zip) → raw/official/wa/2014/Precinct_Results/: 38 county
    XLSX files in four layouts (columns Votes / total_votes / TOTAL) and King's ecanvass CSV (SumOfCount by
    CounterType, which is the candidate's name on vote rows). All-mail state: one count per precinct. House
    Positions 1 and 2 are separate contests under one district. Party is left to the builder where a file has none.
    2012 (sos.wa.gov/sites/default/files/2022-05/2012-general-data2.zip, "{County} 2012Gen prec results,RV,cast.xlsx"
    plus "King 2012general-ecanvass.txt", tab-separated) adds a fifth layout; a title with no district number takes
    the row's Leg_dist."""
    import glob
    fips = county_fips("WA")
    folder = RAW / "official" / "wa" / str(year) / "Precinct_Results"
    pw = {"DEM": "DEMOCRAT", "REP": "REPUBLICAN", "LIB": "LIBERTARIAN", "GRN": "GREEN", "IND": "INDEPENDENT"}
    junk = re.compile(r"(?i)^(rejected write-?ins?|over ?votes?|under ?votes?|times (blank|over) voted|times counted|registered voters|total.*)$")
    rows = []

    def add(county, pct, oc, cand, party, v):
        cand = re.sub(r"\s+", " ", str(cand)).strip()
        if not cand or cand == "nan" or junk.match(cand):
            return
        try:
            n = int(float(v))
        except (TypeError, ValueError):
            return
        cand = re.sub(r"^-\s+", "", cand)  # 2014: "- CLINT DIDIER" (no party code before the dash)
        pm = re.match(r"([A-Z]{1,3}) - (.+)", cand)  # Snohomish: "NP - ELIZABETH SCOTT"
        if pm:
            party, cand = pm.group(1), pm.group(2)
        wi = bool(re.match(r"(?i)(unresolved )?write[- ]?in", cand))
        party = str(party).strip().upper()
        rows.append((fips[re.sub(r"[^a-z]", "", county.lower())], county.upper(), re.sub(r"\s+", " ", str(pct)).strip().upper(), oc[0], oc[1],
                     "WRITE-IN" if wi else cand.upper(), "" if wi else pw.get(party[:3], ""), wi, "TOTAL", n))

    for f in sorted(glob.glob(str(folder / "*.xlsx"))):
        county = (re.match(r"2014 General (.*) prec results", Path(f).name) or re.match(r"(.*) 2012Gen prec results", Path(f).name)).group(1).upper()
        d = pd.read_excel(f, sheet_name=0, dtype=str)
        cols = {c.lower(): c for c in d.columns}
        if "contest title" in cols:
            t, c, pc, v, pt = cols["contest title"], cols["candidate name"], cols["precinct name"], cols["votes"], cols["pty cd"]
        elif "contest_title" in cols:
            t, c, pc, v, pt = cols["contest_title"], cols["candidate_name"], cols["precinct_name"], cols["total_votes"], cols["party_code"]
        else:
            t, c, pc, v, pt = cols["contest_full_name"], cols["candidate_full_name"], cols["precinct_name"], cols["total"], None
        ld = cols.get("leg_dist")
        cd = cols.get("cong_dist")
        cid = cols.get("contest_id")
        if d[pc].isna().all() and "prec_code" in cols:  # Spokane 2012 leaves the name column empty (2026-12-20)
            pc = cols["prec_code"]
        memo = {}
        # 2012: the WA-1 special for the old district's last month ran beside the regular race. King names it "short
        # term"; Kitsap and Snohomish give it the regular title. Its rows are the ones whose precinct sits in another
        # new district (Cong_dist), and where both contests cover a precinct, the contest with fewer precincts.
        skip = set()
        if cd and cid:
            fed_rows = [(i, memo.setdefault(title, _wa_contest(title, county))) for i, title in enumerate(d[t])]
            fed_rows = [(i, oc) for i, oc in fed_rows if oc and oc[0] == "USH"]
            cdv = d[cd].astype(str).str.strip().str.replace(r"\.0$", "", regex=True)
            size: dict[tuple[str, str], set] = defaultdict(set)
            for i, oc in fed_rows:
                if oc[1] and cdv.iat[i] not in ("", "nan") and cdv.iat[i].lstrip("0") != oc[1]:
                    skip.add(i)
                else:
                    size[(oc[1] or cdv.iat[i], str(d.iat[i, d.columns.get_loc(cid)]))].add(d.iat[i, d.columns.get_loc(pc)])
            best = {}
            for (dist, c_), prec in size.items():
                if len(prec) > best.get(dist, ("", 0))[1]:
                    best[dist] = (c_, len(prec))
            for i, oc in fed_rows:
                dist = oc[1] or cdv.iat[i]
                if i not in skip and str(d.iat[i, d.columns.get_loc(cid)]) != best.get(dist, ("", 0))[0]:
                    skip.add(i)
        for i, title in enumerate(d[t]):
            if i in skip:
                continue
            oc = memo.setdefault(title, _wa_contest(title, county))
            if oc and oc[0] == "USH" and not oc[1]:
                cdv = str(d.iat[i, d.columns.get_loc(cd)]).strip() if cd else ""
                oc = (oc[0], str(int(float(cdv)))) if cdv not in ("", "nan") else None
            elif oc and not oc[1] and ld and str(d.iat[i, d.columns.get_loc(ld)]).strip() not in ("", "nan"):
                oc = (oc[0], str(int(float(d.iat[i, d.columns.get_loc(ld)]))))
            if oc:
                add(county, d.iat[i, d.columns.get_loc(pc)], oc, d.iat[i, d.columns.get_loc(c)], d.iat[i, d.columns.get_loc(pt)] if pt else "", d.iat[i, d.columns.get_loc(v)])
    k = (pd.read_csv(folder / "King 2014general-ecanvass.csv", dtype=str, na_filter=False) if year == 2014 else
         pd.read_csv(folder / "King 2012general-ecanvass.txt", sep="\t", dtype=str, na_filter=False))
    for pct, race, leg, party, ct, v in zip(k["Precinct"], k["Race"], k["LEG"], k["Party"], k["CounterType"], k["SumOfCount"]):
        oc = _wa_contest(race, "KING")
        if oc:
            add("KING", pct, (oc[0], oc[1] or leg), ct, party, v)
    df = pd.DataFrame(rows, columns=COLS).groupby(COLS[:-1], as_index=False)["votes"].sum()
    print("WA", year, df["county"].nunique(), "counties", df.groupby("office")["votes"].sum().to_dict(), "no district", int((df["district"] == "").sum()))
    write("WA", year, df, variant="official")


def washington_2022() -> None:
    """Secretary of State, "2022 General Election precinct results, GIS-ready" (sos.wa.gov, downloaded by hand
    2026-12-24) → raw/official/wa/2022/2022Gen_Precinct_Results_GIS-Ready.xlsx. Sheet "Results": one row per
    precinct and choice (Prec_Code, Cand_Code, Votes, RaceName, Choice); sheet "GIS_Precincts_2022Gen" gives each
    precinct's county. The contest is read from Cand_Code ("G22" + SEN, C## for the U.S. House, ##S for the state
    Senate, ##1 / ##2 for the two House positions, which are one district here as in 2012 and 2014). The precinct
    is the state's code ("KI00001927"), which is the map's own precinct name. All-mail state: one count per
    precinct. The file names no party: the builder takes it from the certified race."""
    import openpyxl
    wb = openpyxl.load_workbook(RAW / "official" / "wa" / "2022" / "2022Gen_Precinct_Results_GIS-Ready.xlsx", read_only=True)
    county = {}
    for r in wb["GIS_Precincts_2022Gen"].iter_rows(min_row=2, values_only=True):
        if r[9]:
            county[str(r[9])[:2]] = (str(r[1]).zfill(5), str(r[2]).upper())
    rows = []
    for r in wb["Results"].iter_rows(min_row=2, values_only=True):
        code, cand_code, votes, choice = str(r[1] or ""), str(r[2] or ""), r[5], str(r[9] or "").strip()
        m = re.fullmatch(r"G22(?:(SEN)|C(\d\d)|(\d\d)([S12]))(.+)", cand_code)
        if not m or votes is None or not code:
            continue
        oc = ("USS", "") if m.group(1) else ("USH", str(int(m.group(2)))) if m.group(2) else ("SLDU" if m.group(4) == "S" else "SLDL", str(int(m.group(3))))
        wi = choice.upper() == "WRITE-IN"
        fips, name = county[code[:2]]
        rows.append((fips, name, code, oc[0], oc[1], "WRITE-IN" if wi else choice.upper(), "", wi, "TOTAL", int(votes)))
    df = pd.DataFrame(rows, columns=COLS).groupby(COLS[:-1], as_index=False)["votes"].sum()
    print("WA 2022", df["county"].nunique(), "counties", df["precinct"].nunique(), "precincts", df.groupby("office")["votes"].sum().to_dict())
    write("WA", 2022, df, variant="official")


def iowa_2022() -> None:
    """County auditors' precinct results for the 2022 general, as the Secretary of State posts them
    (sos.iowa.gov, "2022 General Election precinct vote totals by county", downloaded by hand 2026-12-24) →
    raw/official/ia/2022/{county}.xls: 98 workbooks in the results system's XML layout, one sheet per contest
    (title row, candidate row, then Election Day / Absentee / Total Votes per candidate and one row per precinct).
    Black Hawk County's link is dead; its legislature rows are data-entry/precincts/ia_2022_black_hawk.csv, read by
    eye from the county's scanned Precinct Report (official results, run 11/17/22) and checked against the eight
    district totals. Only the state Senate and House are read: the other offices stay as filed. The files name no
    party: the builder takes it from the certified race."""
    import glob
    fips = county_fips("IA")
    rows = []
    for f in sorted(glob.glob(str(RAW / "official" / "ia" / "2022" / "*.xls"))):
        name = Path(f).stem
        if "(" in name:  # a second copy of one download
            continue
        text = open(f, encoding="utf-8-sig").read()
        for ws in re.findall(r"<s:Worksheet s:Name=\"[^\"]*\">(.*?)</s:Worksheet>", text, re.S):
            grid = [[re.sub(r"<[^>]+>", "", c).strip() for c in re.findall(r"<s:Cell[^>]*?(?:/>|>.*?</s:Cell>)", r, re.S)]
                    for r in re.findall(r"<s:Row[^>]*?(?:/>|>.*?</s:Row>)", ws, re.S)]
            m = re.search(r"State (Senator|Representative) District (\d+)", " ".join(grid[0]) if grid else "")
            if not m:
                continue
            office, dist = "SLDU" if m.group(1) == "Senator" else "SLDL", m.group(2)
            cands = [c for c in grid[1] if c]
            idx = [i for i, h in enumerate(grid[2]) if h == "Total Votes"]
            assert len(cands) == len(idx), (f, grid[0])
            for r in grid[3:]:
                if not r or not r[0] or r[0] == "Total:":
                    continue
                for cand, i in zip(cands, idx):
                    wi = cand.lower() == "write-in"
                    rows.append((fips[re.sub(r"[^a-z]", "", name.lower())], name.upper(), r[0].upper(), office, dist,
                                 "WRITE-IN" if wi else cand.upper(), "", wi, "TOTAL", int(r[i].replace(",", ""))))
    with open(ROOT / "data-entry" / "precincts" / "ia_2022_black_hawk.csv", newline="") as fh:
        for r in csv.DictReader(fh):
            wi = r["candidate"] == "WRITE-IN"
            rows.append(("19013", "BLACK HAWK", r["precinct"].upper(), r["office"], r["district"], r["candidate"], "", wi, "TOTAL", int(r["votes"])))
    df = pd.DataFrame(rows, columns=COLS).groupby(COLS[:-1], as_index=False)["votes"].sum()
    print("IA 2022", df["county"].nunique(), "counties", df["precinct"].nunique(), "precinct names", df.groupby("office")["votes"].sum().to_dict())
    write("IA", 2022, df, variant="official")


def wisconsin_2024() -> None:
    """Wisconsin Elections Commission, "Ward by Ward Report, November 5 2024 General Election, Federal and State
    Contests" (WEC Canvass Reporting System; elections.wi.gov, downloaded by hand 2026-12-24) →
    raw/official/wi/2024/ward_by_ward_2024.xlsx. One sheet per contest: a title row, a row of party codes, a row
    of candidates, then one row per reporting unit ("Village of HOBART Wards 1-7") under its county, with "County
    Totals:" and "Office Totals:" rows. The U.S. House District 8 special ("Term ending Jan. 3, 2025") and the
    district attorneys are left out. One count per reporting unit."""
    import openpyxl
    fips = county_fips("WI")
    fips["saintcroix"] = fips.get("stcroix", fips.get("saintcroix"))
    wb = openpyxl.load_workbook(RAW / "official" / "wi" / "2024" / "ward_by_ward_2024.xlsx", read_only=True)
    pw = {"DEM": "DEMOCRAT", "REP": "REPUBLICAN", "LIB": "LIBERTARIAN", "CON": "CONSTITUTION", "WGR": "GREEN", "IND": "INDEPENDENT"}
    rows = []
    for ws in wb.worksheets[1:]:
        grid = list(ws.iter_rows(values_only=True))
        hi = next((i for i, r in enumerate(grid) if len(r) > 2 and r[2] == "Total Votes Cast"), None)
        title = next((str(r[0]).strip() for r in grid[:hi or 0] if r[0] and re.search(r"PRESIDENT|SENATOR|REPRESENTATIVE", str(r[0]))), "")
        m = re.match(r"(PRESIDENT OF THE UNITED STATES|UNITED STATES SENATOR|STATE SENATOR|REPRESENTATIVE TO THE ASSEMBLY|REPRESENTATIVE IN CONGRESS)(?: DISTRICT (\d+))?(.*)$", title)
        if hi is None or not m or m.group(3).strip().startswith(":"):
            continue
        office = {"PRESIDENT OF THE UNITED STATES": "PRES", "UNITED STATES SENATOR": "USS", "STATE SENATOR": "SLDU",
                  "REPRESENTATIVE TO THE ASSEMBLY": "SLDL", "REPRESENTATIVE IN CONGRESS": "USH"}[m.group(1)]
        cols = [(i, str(grid[hi][i] or "").strip(), re.sub(r"\s+", " ", str(grid[hi + 1][i] or "")).strip())
                for i in range(3, len(grid[hi])) if grid[hi + 1][i]]
        county = ""
        for r in grid[hi + 2:]:
            if r[0] and "Totals" in str(r[0]):
                continue
            if r[0]:
                county = str(r[0]).strip()
            if not r[1] or "Totals" in str(r[1]) or not isinstance(r[2], (int, float)):
                continue
            for i, party, cand in cols:
                wi = cand.upper() == "SCATTERING"
                rows.append((fips[re.sub(r"[^a-z]", "", county.lower())], county, re.sub(r"\s+", " ", str(r[1])).strip().upper(), office,
                             m.group(2) or "", "WRITE-IN" if wi else cand.upper(), "" if wi else pw.get(party, party), wi, "TOTAL", int(r[i] or 0)))
    df = pd.DataFrame(rows, columns=COLS).groupby(COLS[:-1], as_index=False)["votes"].sum()
    print("WI 2024", df["county"].nunique(), "counties", df["precinct"].nunique(), "reporting units", df.groupby("office")["votes"].sum().to_dict())
    write("WI", 2024, df, variant="official")


# Specials held with the general that the archive files as general contests: VA-7's unexpired term, 2014 (Brat
# against Trammell; the regular race, contest 44476, also had Carr).
VA_SPECIAL_CONTESTS = {"44478"}


def virginia_civera(year: int) -> None:
    """Department of Elections historical archive (historical.elections.virginia.gov, ElectionStats bulk
    download_search.csv for 2013) → raw/official/va/2013/2013_all.csv. House of Delegates ("State Representative"),
    November general. Rows by precinct (including each locality's central absentee and provisional precincts) and
    by locality; where a locality's precinct rows fall short of its locality total for a candidate, the difference
    enters as a COUNTY FLOATING line (spread in the locality by the builder)."""
    # Localities: "X County" or "X City"; the template names both "Fairfax" etc., so the city takes the code ≥ 510.
    # Bedford City (51515) became part of Bedford County in 2013; the precinct layer has the county only.
    by_name: dict[str, list[str]] = {}
    with open(ROOT / "data" / "county_template.csv", newline="") as fh:
        for r in csv.DictReader(fh):
            if r["state"] == "VA":
                by_name.setdefault(re.sub(r"[^a-z]", "", r["county_name"].lower()), []).append(r["county_id"].zfill(5))

    def locality(l: str) -> str:
        m = re.fullmatch(r"(.*?) (County|City)", l.strip(), re.I)
        base, kind = (m.group(1), m.group(2).lower()) if m else (l, "county")
        if kind == "county" and re.sub(r"[^a-z]", "", l.lower()) in by_name:  # Charles City County, James City County
            base = l[: -len(" County")] if l.lower().endswith(" county") else l
        codes = by_name.get(re.sub(r"[^a-z]", "", base.lower()), [])
        if base.lower() == "bedford":
            return "51019"
        pick = [c for c in codes if (int(c[2:]) >= 510) == (kind == "city")] or codes
        return pick[0]
    pw = {"Democratic": "DEMOCRAT", "Republican": "REPUBLICAN", "Libertarian": "LIBERTARIAN", "Independent Green": "INDEPENDENT GREEN", "Independent": "INDEPENDENT"}
    # 2015 adds the State Senate (same file, office "State Senate").
    # 2014 (2026-12-20): U.S. House, from the same archive's bulk search for office 5 → raw/official/va/2014/2014_all.csv.
    offices = {"State Representative": "SLDL", "State Senate": "SLDU", "U.S. House": "USH", "Governor": "GOV", "President": "PRES", "U.S. Senate": "USS"}  # governor 2013, president 2012 added 2026-12-20
    d = pd.read_csv(RAW / "official" / "va" / str(year) / f"{year}_all.csv", dtype=str, na_filter=False, low_memory=False)
    d = d[d["office_name"].isin(offices) & (d["election_type"] == "General Election") & d["election_date"].str.startswith(f"{year}-11")
          & ~d["candidate_name"].str.startswith("Total ") & ~d["candidate_name"].isin(["Undervotes", "Overvotes"])
          & ~d["contest_id"].isin(VA_SPECIAL_CONTESTS)].copy()
    d["v"] = pd.to_numeric(d["votes"], errors="coerce").fillna(0).astype("int64")
    d["loc"] = d["hierarchy_division_name_1"].where(d["division_type"] == "Precinct", d["division_name"])
    # 2013 governor: a few central absentee precincts name no locality ("Ab - Central Absentee Precinct (CD 3)"); they are
    # left out, and the locality total's shortfall carries their votes as a COUNTY FLOATING line.
    d = d[d["loc"] != ""]
    key = ["loc", "office_name", "district_name", "candidate_name", "candidate_party_name"]
    pct = d[d["division_type"] == "Precinct"]
    loc = d[d["division_type"] == "Locality"].groupby(key)["v"].sum()
    short = (loc - pct.groupby(key)["v"].sum().reindex(loc.index).fillna(0)).clip(lower=0)
    rows = []
    for k, v in pct.groupby(key + ["division_name"])["v"].sum().items():
        rows.append((*k, int(v)))
    for k, v in short.items():
        if v > 0:
            rows.append((*k, "COUNTY FLOATING", int(v)))
    out = []
    for l, off, dist, cand, party, pname, v in rows:
        wi = bool(re.match(r"(?i)write", cand))
        out.append((locality(l), l.upper(), re.sub(r"\s+", " ", pname).strip().upper(), offices[off], "" if offices[off] in ("GOV", "PRES") else dist,
                    "WRITE-IN" if wi else re.sub(r"\s+", " ", cand).strip().upper(), "" if wi else pw.get(party, party.upper()), wi, "TOTAL", v))
    df = pd.DataFrame(out, columns=COLS)
    print("VA", year, len(df), int(df["votes"].sum()), "floating", int(short.sum()), df.groupby("office")["district"].nunique().to_dict())
    write("VA", year, df, variant="official")


def iowa_2012() -> None:
    """Secretary of State county canvass summaries (sos.iowa.gov/elections/results/xls/2012/general/{County}.xls;
    the live site refuses scripts, Wayback `2020id_` copies) → raw/official/ia/2012/{County}.xls. One block per
    contest down the sheet, repeated on each page: a title row ("State Senator \nDistrict 10"), a header row ("Precinct" in the first column on the first page, blank on continuation pages) with one
    "Name\nParty" column per candidate, then per precinct Election Day, Absentee and Total rows (the precinct name
    on the first); the block's last group, with no name, is the county total and is skipped. Total rows are read."""
    import glob
    fips = county_fips("IA")
    rows = []
    files = sorted(glob.glob(str(RAW / "official" / "ia" / "2012" / "*.xls")))
    for f in files:
        county = Path(f).stem
        g = pd.read_excel(f, sheet_name=0, header=None, dtype=str).fillna("")
        oc, cands, pct = None, [], ""
        for i in range(len(g)):
            row = [str(x).strip() for x in g.iloc[i].tolist()]
            if not row[2] and "Total" in row[3:]:  # a contest's title row (it carries a "\n\n\nTotal" cell, stripped here)
                m = next((re.match(r"State (Senator|Representative)\s*District\s*(\d+)", re.sub(r"\s+", " ", x)) for x in row
                          if re.match(r"State (Senator|Representative)\s*District", re.sub(r"\s+", " ", x))), None)
                oc = ("SLDU" if m.group(1) == "Senator" else "SLDL", str(int(m.group(2)))) if m else None
                if oc is None:  # president, U.S. House ("U.S. House of Representatives \nDistrict 3"), governor: added 2026-12-20
                    oc = next((statewide_contest(re.sub(r"\s+", " ", x)) for x in row if x and statewide_contest(re.sub(r"\s+", " ", x))), None)
                cands, pct = [], ""
                continue
            if oc is None:
                continue
            # the candidates' header: "Precinct" in the first column, or (on a continuation page) blank there
            if row[0] == "Precinct" or (not row[0] and not row[2] and any(x and not re.fullmatch(r"[\d,.]+", x) for x in row)):
                cands = []
                for j, x in enumerate(row):
                    if j > 0 and x and not re.match(r"(?i)(under|over) votes|total", x.strip()):
                        parts = [p.strip() for p in x.split("\n") if p.strip()]
                        cands.append((j, parts[0], parts[-1] if len(parts) > 1 else ""))
                continue
            kind = row[2]
            if kind == "Election Day":
                pct = row[0]
            elif kind == "Total" and pct and cands:
                for j, name, party in cands:
                    v = row[j]
                    if v:
                        wi = name.lower().startswith("write")
                        rows.append((fips[re.sub(r"[^a-z]", "", county.lower())], county.upper(), pct.upper(), oc[0], oc[1],
                                     "WRITE-IN" if wi else name.upper(), "" if wi else PARTY_WORD.get(party[:1], party.upper()), wi, "TOTAL", int(float(v))))
                pct = ""
    df = pd.DataFrame(rows, columns=COLS)
    print("IA 2012", len(files), "files", df["county"].nunique(), "counties", df.groupby("office")["votes"].sum().to_dict())
    write("IA", 2012, df, variant="official")


def _maine_federal(year: int) -> list[tuple]:
    """U.S. Senate 2012 (2012ussenatemuni.xls) and U.S. House 2014 (congressgen.xlsx, sheets CG1 and CG2), by town
    (maine.gov/sos via Wayback) → raw/official/me/{year}/ussenate.xls, congress.xlsx (2026-12-20). Candidate names
    ("King, Angus") over their columns, residences, then parties; towns listed by county, each county closed by a
    "{County} County Totals" line; STATE UOCAVA and emergency lines have no county."""
    fips = county_fips("ME")
    # Harvard pass (2026-12-20): 2012cg1.xls / 2012cg2.xls → cg1.xls, cg2.xls; 2014-15/governorgen.xlsx, ussenategen.xlsx
    # → governor.xlsx, ussenate.xlsx (same layout)
    files = {2012: [("ussenate.xls", None, "USS", ""), ("president.xls", None, "PRES", ""), ("cg1.xls", None, "USH", "1"), ("cg2.xls", None, "USH", "2")],
             2014: [("congress.xlsx", "CG1", "USH", "1"), ("congress.xlsx", "CG2", "USH", "2"), ("governor.xlsx", None, "GOV", ""), ("ussenate.xlsx", None, "USS", "")]}.get(year, [])
    pw = {"democrat": "DEMOCRAT", "republican": "REPUBLICAN", "non-party": "", "green independent": "GREEN"}
    out = []
    for fname, sheet, office, dist in files:
        path = RAW / "official" / "me" / str(year) / fname
        if not path.exists():
            continue
        g = pd.read_excel(path, sheet_name=sheet or 0, header=None, dtype=str).fillna("")
        hr = next(i for i in range(len(g)) if sum("," in str(x) for x in g.iloc[i, 1:]) >= 2)
        cands = []
        for j in range(1, g.shape[1]):
            name = str(g.iat[hr, j]).strip()
            if "," in name:
                last, first = [x.strip() for x in name.split(",", 1)]
                sfx = re.search(r",\s*(JR\.?|SR\.?|II|III)$", first, re.I)
                if sfx:  # "Summers, Charles E., Jr."
                    first, last = first[:sfx.start()], f"{last} {sfx.group(1)}"
                # President (2012presmuni.xls): parties sit right under the names; declared write-ins carry
                # "(Declared Write-In)" there, then a residence and their party.
                ptxt = str(g.iat[hr + (1 if office == "PRES" else 2), j]).strip().lower()
                wi = "write-in" in ptxt
                if wi:
                    ptxt = str(g.iat[hr + 3, j]).strip().lower()
                cands.append((j, re.sub(r"\s+", " ", f"{first} {last}").upper(), pw.get(ptxt, "INDEPENDENT" if ptxt.startswith("independent") else ptxt.upper()), wi))
            elif re.fullmatch(r"(?i)others?", name):
                cands.append((j, "WRITE-IN", "", True))
        block: list[tuple] = []
        for i in range(hr + 3, len(g)):
            town = str(g.iat[i, 0]).strip()
            if not town:
                continue
            m = re.fullmatch(r"(.+?) County Totals?", town, re.I)
            if m:
                c = fips[re.sub(r"[^a-z]", "", m.group(1).lower()).replace("androgscoggin", "androscoggin")]
                out.extend((c, *r[1:]) for r in block)
                block = []
                continue
            if re.search(r"(?i)totals?$", town):
                continue
            countyless = bool(re.search(r"(?i)uocava|emergency", town))
            for j, name, party, wi in cands:
                v = str(g.iat[i, j]).replace(",", "").strip()
                if re.fullmatch(r"\d+(\.0+)?", v):
                    r = ("", "" if countyless else town.upper(), "COUNTY FLOATING" if countyless else town.upper(), office, dist, name, party, wi, "TOTAL", int(float(v)))
                    (out.append(r) if countyless else block.append(r))
    return out


def maine(year: int) -> None:
    """Secretary of State tabulations by town (maine.gov/sos …/2012sr.xls, …/2012statesenate.xls,
    …/statesenatorgen.xlsx for 2014) → raw/official/me/{year}/house.xls, senate.xls[x]. One block per district: a
    header row of candidate names ("Martin, John L."; % columns between), their residences, their parties, then
    one row per town (DIST, county code, TOWN, votes). A district's "STATE UOCAVA" line (overseas ballots) has no
    county and is put in the county of the district's largest town."""
    import glob
    rows = []
    for f in sorted(glob.glob(str(RAW / "official" / "me" / str(year) / "*.xls*"))):
        if Path(f).stem not in ("house", "senate"):  # ussenate, president, congress: _maine_federal
            continue
        office = "SLDU" if Path(f).stem == "senate" else "SLDL"
        g = pd.read_excel(f, sheet_name=0, header=None, dtype=str).fillna("")
        cands, block = [], []

        def flush():
            if not block:
                return
            big = max((r for r in block if r[0]), key=lambda r: r[-1], default=None)
            for r in block:
                c = r[0] or (big[0] if big else "")
                rows.append((c, *r[1:]))
            block.clear()

        for i in range(len(g)):
            row = [str(x).strip() for x in g.iloc[i].tolist()]
            if re.fullmatch(r"\d+", row[0]) and cands:
                town = row[2]
                county = ME_COUNTY.get(row[1], "")  # county code → FIPS (defined further down)
                for j, name, party in cands:
                    v = row[j].replace(",", "")
                    if re.fullmatch(r"\d+(\.0+)?", v):
                        block.append((county, row[1], town.upper(), office, row[0], name.upper(), party, False, "TOTAL", int(float(v))))
                continue
            names = [(j, x) for j, x in enumerate(row) if j >= 3 and x and not re.match(r"(?i)%|blank|tbc|total", x) and not re.fullmatch(r"[\d.,]+", x)]
            if names and "," in names[0][1] and i + 2 < len(g):
                flush()
                party_row = [str(x).strip() for x in g.iloc[i + 2].tolist()]
                cands = [(j, re.sub(r"\s+", " ", x), PARTY_WORD.get(party_row[j][:1].upper(), party_row[j].upper()) if party_row[j] else "") for j, x in names]
        flush()
    rows += _maine_federal(year)
    df = pd.DataFrame(rows, columns=COLS)
    print("ME", year, len(df), df.groupby("office")["votes"].sum().to_dict(), "no county", int((df["county"] == "").sum()))
    write("ME", year, df, variant="official")


NH_CODE = {"BELKNAP": "BE", "CARROLL": "CA", "CHESHIRE": "CH", "COOS": "CO", "GRAFTON": "GR", "HILLSBOROUGH": "HI", "MERRIMACK": "ME",
           "ROCKINGHAM": "RO", "STRAFFORD": "ST", "SULLIVAN": "SU"}


def new_hampshire(year: int) -> None:
    """Secretary of State results by town/ward (sos.nh.gov/media/…/house-{county}.xls and state-senate-district*.xls;
    the live site refuses scripts, Wayback copies of the 2012 results page's links) → raw/official/nh/{year}/.
    House files: per district a "District No. 9 (4)" row (any text ending in "N (seats)", floterials "FL"; the files
    have typos) naming its candidates, a "Recount" column after a recounted candidate or a "Recount" row under a
    town (the recounted figures are used) ("Worsman, r"; a second row with a
    blank first cell continues the list), then one row per town or ward and a Totals row. District keys follow the
    site (county code + number: BE9). Senate files: a "State Senate District N" row, a candidate row ("Debi Warner,
    r"), then towns. Party is the letter after the last comma (r, d, lib, und = undeclared)."""
    import glob
    idx = json.loads((ROOT / "public" / "precincts" / "index" / "NH.json").read_text())
    town_county = {}
    for n, c in zip(idx["names"], idx["county"]):
        town_county.setdefault(re.sub(r"[^a-z]", "", re.split(r" Ward", n)[0].lower()), idx["counties"][c][0])
    code_fips = {code: county_fips("NH")[name.lower()] for name, code in NH_CODE.items()}
    pw = {"r": "REPUBLICAN", "d": "DEMOCRAT", "lib": "LIBERTARIAN", "l": "LIBERTARIAN", "und": "INDEPENDENT", "i": "INDEPENDENT", "ind": "INDEPENDENT", "c": "CONSTITUTION",
          "d&r": "DEMOCRAT"}  # 2014 SD5 David Pierce, on both lines (a Democrat)
    rows = []

    def cand(x: str):
        x = re.sub(r"\s+", " ", x).strip()
        if re.match(r"(?i)scatter", x):
            return "SCATTER", "", True
        m = re.match(r"(.*),\s*([A-Za-z&]+)\.?$", x)
        if m and m.group(2).lower() in pw:
            return m.group(1).strip(" ,").upper(), pw[m.group(2).lower()], False
        return x.upper(), "", False

    def recount(cs):
        """A "Recount" column after a candidate holds the recounted figure, which is the one used."""
        out = []
        for c in cs:
            if c[1] == "RECOUNT" and out:
                out[-1] = (c[0], *out[-1][1:])
            elif c[1] != "RECOUNT":
                out.append(c)
        return out

    for f in sorted(glob.glob(str(RAW / "official" / "nh" / str(year) / "*.xls*"))):
        if not Path(f).name.startswith(("house-", "state-senate")):
            continue  # statewide workbooks: _nh_president below
        g = pd.read_excel(f, sheet_name=0, header=None, dtype=str).fillna("")
        house = Path(f).name.startswith("house-")
        county_code = NH_CODE[Path(f).stem.split("-")[1].upper()] if house else None
        district, cands, last, pending = None, [], None, ""
        for i in range(len(g)):
            row = [str(x).strip() for x in g.iloc[i].tolist()]
            head = re.search(r"(\d+)\s*\(\d+\)\s*(?:F\w*)?\.?$", row[0]) if house else next((re.match(r"(?i)State Senate Dist\w*\.?\s*(\d+)", x) for x in row if re.match(r"(?i)State Senate Dist\w*\.?\s*\d+", x)), None)
            if head:
                district = (county_code + head.group(1)) if house else head.group(1)
                cands = recount([(j, *cand(x)) for j, x in enumerate(row) if j >= 1 and x and not re.match(r"(?i)State Senate", x)])
                continue
            if district is None:
                continue
            if any(re.search(r"[A-Za-z]", x) for x in row[1:]) and not any(re.fullmatch(r"[\d,.]+", x) for x in row[1:] if x):
                cands = recount([(j, *cand(x)) for j, x in enumerate(row) if j >= 1 and x])  # a further candidate row
                pending = row[0]  # 2014 Rockingham 18: the town is named on the candidate row, its votes on the next
                continue
            if not row[0] and pending and any(re.fullmatch(r"[\d,.]+", x) for x in row[1:] if x):
                row[0] = pending
            pending = ""
            if not row[0] or re.match(r"(?i)totals?$", row[0]):
                continue
            town = re.sub(r"\s*\(tie\)", "", row[0]).strip()
            # a recount row (or the Ballot Law Commission's ruling after it) replaces the town row above it
            if re.match(r"(?i)recount$|ballot law commission", town) and last:
                del rows[last[0]:last[1]]
                town = last[2]
            start = len(rows)
            county = code_fips[county_code] if house else town_county.get(re.sub(r"[^a-z]", "", re.split(r" Ward", town)[0].lower()), "")
            for j, name, party, wi in cands:
                v = row[j].replace(",", "") if j < len(row) else ""
                if re.fullmatch(r"\d+(\.0+)?", v):
                    rows.append([county, town.upper(), town.upper(), "SLDL" if house else "SLDU", district, name, party, wi, "TOTAL", int(float(v))])
            last = (start, len(rows), town)
    rows += _nh_president(year, pw, cand, town_county)
    df = pd.DataFrame(rows, columns=COLS)
    # a Senate row for a place the precinct index does not name (unincorporated grants): the district's main county
    blank = df["county"] == ""
    if blank.any():
        main = df[~blank].groupby(["office", "district"])["county"].agg(lambda c: c.value_counts().index[0])
        df.loc[blank, "county"] = [main.get((o, d), "") for o, d in zip(df.loc[blank, "office"], df.loc[blank, "district"])]
    print("NH", year, len(df), df.groupby("office")["votes"].sum().to_dict(), "districts", df.groupby("office")["district"].nunique().to_dict())
    write("NH", year, df, variant="official")


def _nh_president(year: int, pw: dict, cand, town_county: dict | None = None) -> list[list]:
    """Statewide races by town/ward, Secretary of State workbooks (Wayback 2020–21 copies of the results pages):
    president 2012 (sos.nh.gov/media/ulmbvulb/president.xls) → raw/official/nh/2012/president.xls; governor 2012
    (media/u2qdyu43/governor2012.xls → governor.xls), U.S. House 2012 (media/2vhbyycv/congressional-district-1.xlsx,
    cmwek4te/…-2.xlsx → congress-1.xlsx, congress-2.xlsx) — the last two added 2026-12-20. President and governor:
    one sheet per county (the first opens with a county summary, skipped), a "{County} County" header row naming
    the candidates ("Romney and Ryan, r", "Lamontagne, r"), town rows, a TOTALS row. U.S. House: one sheet, a header
    row of candidates beside the date, then towns with no county headings (county from the precinct index). A
    ticket is named by its first person."""
    fips = county_fips("NH")
    files = [("president.xls", "PRES", ""), ("governor.xls", "GOV", ""), ("congress-1.xlsx", "USH", "1"), ("congress-2.xlsx", "USH", "2"),
             ("governor.xlsx", "GOV", ""), ("ussenate.xlsx", "USS", "")]
    # 2014: one workbook per county (media/…/gov-{county}-county-2014.xls, uss-{county}-county-2014.xls; Belknap's
    # opens with the summary), U.S. House media/ennbxzdq/congressional-district-1.xlsx, yhhp5ywv/…-2.xlsx
    folder = RAW / "official" / "nh" / str(year)
    files += [(p_.name, "GOV" if p_.name.startswith("gov-") else "USS", "") for p_ in sorted(folder.glob("gov-*.xls")) + sorted(folder.glob("uss-*.xls"))]
    out = []
    for fname, office, dist in files:
        path = RAW / "official" / "nh" / str(year) / fname
        if not path.exists():
            continue
        for g in pd.read_excel(path, sheet_name=None, header=None, dtype=str).values():
            g = g.fillna("")
            county, cands = None, []
            for i in range(len(g)):
                row = [str(x).strip() for x in g.iloc[i].tolist()]
                m = re.fullmatch(r"(\w+) County", row[0])
                heads = [(j, x) for j, x in enumerate(row[1:], 1) if x]
                if row[0] == "Summary By Counties":
                    county, cands = None, []
                    continue
                if heads and (m or sum(bool(re.search(r",\s*[a-z]{1,3}\.?$", x)) for _j, x in heads) >= 2):
                    county = fips[m.group(1).lower()] if m else "TOWN"
                    cands = []
                    for j, x in heads:
                        wi = "write-in" in x.lower()
                        name, party, _ = cand(re.sub(r"(?i)\s*write-in", "", x))
                        name = re.split(r"\s+AND\s+", name)[0]
                        if name == "SCATTER":
                            name, wi = "WRITE-IN", True
                        cands.append((j, name, party, wi))
                    continue
                if county is None or not cands or not row[0] or row[0].upper() == "TOTALS" or row[0].startswith("*"):
                    continue
                town = re.sub(r"\s+-\s+(Ward)", r" \1", re.sub(r"\s*\*$", "", row[0]).strip(), flags=re.I)  # "Dover - Ward 1" (U.S. House files)
                c = county if county != "TOWN" else (town_county or {}).get(re.sub(r"[^a-z]", "", re.split(r" Ward", town)[0].lower()), "")
                for j, name, party, wi in cands:
                    v = row[j].replace(",", "") if j < len(row) else ""
                    if re.fullmatch(r"\d+(\.0+)?", v):
                        out.append([c, town.upper(), town.upper(), office, dist, name, party, wi, "TOTAL", int(float(v))])
    return out


def connecticut(year: int) -> None:
    """Secretary of the State's election history archive (electionhistory.ct.gov, ElectionStats bulk
    download_search.csv for the year) → raw/official/ct/{year}_all.csv. Results by town (City/Town rows, one per
    district part of a town); a town reported only by polling place for a district (East Haddam, Senate 33 in 2012)
    uses those rows. A cross-endorsed candidate has a row per party line (Democratic + Working Families); the lines
    are summed under the major party's line, as the certified candidate total counts them. Town → county from the
    town names of the 2016 precinct file (geography only)."""
    d = pd.read_csv(RAW / "official" / "ct" / f"{year}_all.csv", dtype=str, na_filter=False)
    ct_office = {"State Senator": "SLDU", "State Representative": "SLDL", "United States Senator": "USS", "Representative in Congress": "USH", "Governor": "GOV"}
    d = d[d["office_name"].isin(list(ct_office)) & (d["election_type"] == "General") & ~d["candidate_name"].str.startswith("Total ")].copy()
    d["town"] = d["hierarchy_division_name_1"].where(d["hierarchy_division_name_1"] != "", d["division_name"])
    towns_ct = set(zip(d.loc[d["division_type"] == "City/Town", "office_name"], d.loc[d["division_type"] == "City/Town", "district_name"], d.loc[d["division_type"] == "City/Town", "town"]))
    has_town_row = pd.Series([k in towns_ct for k in zip(d["office_name"], d["district_name"], d["town"])], index=d.index)
    d = d[(d["division_type"] == "City/Town") | ((d["division_type"] == "Polling Place") & ~has_town_row)]
    d["v"] = pd.to_numeric(d["votes"], errors="coerce").fillna(0).astype("int64")
    m = pd.read_parquet(RAW / "medsl" / "2016" / "by_state" / "CT.parquet", columns=["county", "jurisdiction"]).drop_duplicates()
    town_county = {re.sub(r"[^a-z]", "", j.lower()): c for c, j in zip(m["county"], m["jurisdiction"])}
    town_county.setdefault("newmilford", "09005")  # Litchfield; not named in the 2016 file
    major = {}
    for cand, party in zip(d["candidate_name"], d["candidate_party_name"]):
        if party in ("Democratic", "Republican"):
            major.setdefault(cand, party)
    pw = {"Democratic": "DEMOCRAT", "Republican": "REPUBLICAN", "Working Families": "WORKING FAMILIES", "Green": "GREEN", "Libertarian": "LIBERTARIAN",
          "Independent": "INDEPENDENT", "Petitioning Candidate": "PETITION"}
    rows = []
    for (o, dist, town, pct, cand), v in d.groupby(["office_name", "district_name", "town", "division_name", "candidate_name"])["v"].sum().items():
        party = major.get(cand) or d.loc[d["candidate_name"] == cand, "candidate_party_name"].iloc[0]
        wi = party == "Write In"
        rows.append((town_county.get(re.sub(r"[^a-z]", "", town.lower()), ""), town.upper(), pct.upper(), ct_office[o],
                     "" if o in ("United States Senator", "Governor") else dist, "WRITE-IN" if wi else re.sub(r"\s+", " ", cand).strip().upper(), "" if wi else pw.get(party, party.upper()), wi, "TOTAL", int(v)))
    df = pd.DataFrame(rows, columns=COLS)
    print("CT", year, len(df), df.groupby("office")["votes"].sum().to_dict(), "no county", sorted(set(df.loc[df["county"] == "", "jurisdiction"]))[:5])
    write("CT", year, df, variant="official")


def new_jersey(year: int) -> None:
    """Division of Elections official results by municipality, one text PDF per legislative district
    (nj.gov/state/elections/assets/pdf/election-results/2013/2013-general-election-results-GenAssembly-StateSenate-
    district{NN}.pdf; 2015/2015-GenAssembly-gen-elect-results-{n}-ld-municipality.pdf) → raw/official/nj/{year}/.
    Read with pdftotext -layout. Each page: the district title, a header of candidate names and parties set in
    columns under "STATE SENATE" and/or "GENERAL ASSEMBLY", then county names in capitals, each followed by its
    municipalities' rows and a COUNTY TOTAL. A data row's numbers are taken in column order; a header word goes to
    the nearest column, a column to the chamber heading nearer its centre. Assembly districts elect two members."""
    import glob
    import subprocess
    fips = county_fips("NJ")
    party_words = {"Democratic": "DEMOCRAT", "Republican": "REPUBLICAN"}
    # chamber by surname against the site's own results (the column layout is not reliable for that)
    site = json.loads((ROOT / "data-entry" / "state-leg-results" / f"NJ-{year}.json").read_text())
    surnames = {ch: {d: {re.sub(r"[^a-z]", "", c["name"].split()[-1].lower()) for c in v["candidates"]} for d, v in site.get(key, {}).get("districts", {}).items()}
                for ch, key in (("SLDU", "senate"), ("SLDL", "house"))}
    rows = []

    def ckey(t: str) -> str:  # "MONMOUTH COUNTY" or "MONMOUTH" → county key
        return re.sub(r"[^a-z]", "", re.sub(r"(?i)\s+county\s*$", "", re.sub(r"(?i)\(cont'?d\)", "", t).strip()).lower())

    def is_county(t: str) -> bool:  # a county heading: capitals ("OCEAN", "MONMOUTH COUNTY", "OCEAN (cont'd)")
        bare = re.sub(r"(?i)\(cont'?d\)", "", t).strip()
        return bool(bare) and bare.isupper() and ckey(t) in fips

    for f in sorted(glob.glob(str(RAW / "official" / "nj" / str(year) / "*.pdf"))):
        text = subprocess.run(["pdftotext", "-layout", f, "-"], capture_output=True, text=True, check=True).stdout
        for page in text.split("\f"):
            lines = page.split("\n")
            dm = next((re.search(r"(\d+)(?:st|nd|rd|th) Legislative District", ln) for ln in lines if re.search(r"Legislative District", ln)), None)
            if not dm:
                continue
            district = dm.group(1)
            first = next((i for i, ln in enumerate(lines) if ln.strip() and is_county(ln)), None)
            if first is None:
                continue
            data = []
            for i in range(first, len(lines)):
                m = re.match(r"^\s*(.*?[A-Za-z.)])\s{2,}((?:[\d,]+\s*)+)$", lines[i])
                if m:
                    toks = [(t.start() + m.start(2), t.end() + m.start(2), int(t.group().replace(",", ""))) for t in re.finditer(r"[\d,]+", m.group(2))]
                    data.append((i, m.group(1).strip(), toks))
            if not data:
                continue
            n = max(len(t) for _, _, t in data)
            centers = [sum((t[k][0] + t[k][1]) / 2 for _, _, t in data if len(t) == n) / sum(1 for _, _, t in data if len(t) == n) for k in range(n)]
            heads = {}
            for ln in lines[:first]:
                for h in ("STATE SENATE", "GENERAL ASSEMBLY"):
                    k = ln.find(h)
                    if k >= 0:
                        heads[h] = k + len(h) / 2
            # header phrases (runs of text split by 2+ spaces) are grouped into n columns at the n-1 widest gaps
            # between their centres, then matched to the number columns in order
            phrases = []
            for li, ln in enumerate(lines[:first]):
                if re.search(r"Legislative District|Part of|STATE SENATE|GENERAL ASSEMBLY|Count(y|ies)\b", ln):
                    continue
                for w in re.finditer(r"\S+(?: \S+)*", ln):
                    phrases.append(((w.start() + w.end()) / 2, li, w.group()))
            phrases.sort()
            gaps = sorted(range(1, len(phrases)), key=lambda i: phrases[i][0] - phrases[i - 1][0], reverse=True)[: n - 1]
            cuts = [0] + sorted(gaps) + [len(phrases)]
            words: list[list[str]] = []
            hcenters = []
            for a, b in zip(cuts, cuts[1:]):
                grp = sorted(phrases[a:b], key=lambda x: (x[1], x[0]))
                words.append(" ".join(g[2] for g in grp).split())
                hcenters.append(sum(g[0] for g in grp) / max(1, len(grp)))
            if len(words) != n:
                print("  NJ header columns", len(words), "!= number columns", n, Path(f).name)
                continue
            centers = hcenters
            cands = []
            for k in range(n):
                party = next((party_words[w] for w in words[k] if w in party_words), "")
                name = " ".join(w for w in words[k] if w not in party_words)
                toks = [re.sub(r"[^a-z]", "", w.lower()) for w in name.split()]
                hit = [ch for ch in ("SLDU", "SLDL") if any(t in surnames[ch].get(district, set()) for t in toks)]
                office = "SLDL"
                if "STATE SENATE" not in heads:
                    office = "SLDL"  # 2015: Assembly only
                elif len(hit) == 1:
                    office = hit[0]
                elif "STATE SENATE" in heads and ("GENERAL ASSEMBLY" not in heads or abs(centers[k] - heads["STATE SENATE"]) < abs(centers[k] - heads["GENERAL ASSEMBLY"])):
                    office = "SLDU"
                cands.append((office, name.upper(), party))
            county = ""
            for i, ln in enumerate(lines[first:], start=first):
                t = ln.strip()
                if t and is_county(t):
                    county = fips[ckey(t)]
            for i, muni, toks in data:
                if re.match(r"(?i)(county|district) total", muni) or len(toks) != n:
                    continue
                county = next((fips[ckey(lines[j])] for j in range(i, first - 1, -1) if is_county(lines[j])), "")
                for (office, name, party), (_a, _b, v) in zip(cands, toks):
                    rows.append((county, muni.upper(), muni.upper(), office, district, name, party, False, "TOTAL", v))
    df = pd.DataFrame(rows, columns=COLS).groupby(COLS[:-1], as_index=False)["votes"].sum()
    print("NJ", year, len(df), df.groupby("office")["votes"].sum().to_dict(), "districts", df.groupby("office")["district"].nunique().to_dict(), "no county", int((df["county"] == "").sum()))
    write("NJ", year, df, variant="official")


def illinois_by_county(year: int) -> None:
    """State Board of Elections vote totals by county (elections.il.gov DownloadVoteTotals.aspx → GE2012Cty.txt
    tab-separated, GE2014Cty.txt comma-separated) → raw/official/il/. No precinct file exists statewide (Chicago's
    are behind a script-only site), so each district's county figures enter as one COUNTY FLOATING line per
    candidate, spread in the county by the builder. Offices "21ST SENATE", "105TH REPRESENTATIVE"."""
    fips = county_fips("IL")
    path = RAW / "official" / "il" / f"GE{year}Cty.txt"
    d = pd.read_csv(path, sep="\t" if year == 2012 else ",", dtype=str, na_filter=False, encoding="latin-1")
    pw = {"DEM": "DEMOCRAT", "REP": "REPUBLICAN", "GRN": "GREEN", "LIB": "LIBERTARIAN", "IND": "INDEPENDENT", "CON": "CONSTITUTION"}
    rows = []
    for office, county, first, last, party, v in zip(d["OfficeName"], d["County"], d["CanFirstName"], d["CanLastName"], d["PartyAbbrev"], d["Votes"]):
        m = re.fullmatch(r"(\d+)(?:ST|ND|RD|TH) (SENATE|REPRESENTATIVE|CONGRESS)", office.strip())
        uss = office.strip() == "UNITED STATES SENATOR"
        if not m and not uss:
            continue
        name = re.sub(r"\s+", " ", f"{first} {last}").strip().upper()
        wi = not name or "WRITE" in name
        off = "USS" if uss else {"SENATE": "SLDU", "REPRESENTATIVE": "SLDL", "CONGRESS": "USH"}[m.group(2)]
        rows.append((fips[re.sub(r"[^a-z]", "", county.lower())], county.upper(), "COUNTY FLOATING", off, "" if uss else m.group(1),
                     "WRITE-IN" if wi else name, "" if wi else pw.get(party, party), wi, "TOTAL", int(v or 0)))
    df = pd.DataFrame(rows, columns=COLS).groupby(COLS[:-1], as_index=False)["votes"].sum()
    print("IL", year, len(df), df.groupby("office")["votes"].sum().to_dict(), "districts", df.groupby("office")["district"].nunique().to_dict())
    write("IL", year, df, variant="official")


def indiana_by_county(year: int) -> None:
    """Election Division historical results by county (indianavoters.in.gov/ENRHistorical/ExportElectionsToCSV?year=
    {year}&electionType=General&county={County}…) → raw/official/in/{year}/{COUNTY}.csv: County, Office, Candidate,
    Party, District ("District 3"), Votes. No statewide precinct file: each district's county figure enters as a
    COUNTY FLOATING line, spread in the county by the builder. A row with an unquoted comma in the name has the
    extra field folded back into the candidate."""
    import glob
    fips = county_fips("IN")
    pw = {"Democratic": "DEMOCRAT", "Republican": "REPUBLICAN", "Libertarian": "LIBERTARIAN", "Independent": "INDEPENDENT"}
    rows = []
    for f in sorted(glob.glob(str(RAW / "official" / "in" / str(year) / "*.csv"))):
        with open(f, newline="", encoding="latin-1") as fh:
            r = list(csv.reader(fh))
        for x in r[1:]:
            if len(x) < 6:
                continue
            if len(x) > 6:
                x = [x[0], x[1], ",".join(x[2:len(x) - 3]), *x[-3:]]
            county, office, cand, party, dist, v = [y.strip() for y in x]
            off = {"State Senator": "SLDU", "State Representative": "SLDL", "United States Representative": "USH", "United States Senator": "USS"}.get(office)
            if not off:
                continue
            m = re.search(r"(\d+)", dist)
            wi = party.startswith("W/I")
            rows.append((fips[re.sub(r"[^a-z]", "", county.lower())], county.upper(), "COUNTY FLOATING", off, "" if off == "USS" else str(int(m.group(1))),
                         "WRITE-IN" if wi else re.sub(r"\s+", " ", cand).upper(), "" if wi else pw.get(party, party.upper()), wi, "TOTAL", int(v or 0)))
    df = pd.DataFrame(rows, columns=COLS).groupby(COLS[:-1], as_index=False)["votes"].sum()
    print("IN", year, len(df), df.groupby("office")["votes"].sum().to_dict(), "districts", df.groupby("office")["district"].nunique().to_dict(), "counties", df["county"].nunique())
    write("IN", year, df, variant="official")


UT_PARTY = {"R": "REPUBLICAN", "REP": "REPUBLICAN", "D": "DEMOCRAT", "DEM": "DEMOCRAT", "L": "LIBERTARIAN", "LIB": "LIBERTARIAN",
            "C": "CONSTITUTION", "CON": "CONSTITUTION", "G": "GREEN", "GRN": "GREEN", "IAP": "INDEPENDENT AMERICAN", "U": "UNAFFILIATED", "UNA": "UNAFFILIATED"}


def utah_by_county(year: int) -> None:
    """Lieutenant Governor canvass by county (elections.utah.gov c12.xls / c14.xlsx) → raw/official/ut/. Sheets
    "Multi-County Senate", "Single-County Senate", "Multi-County House", "Single-County House": row 0 names the
    contest ("State Senate 13") over its first candidate column, row 1 the candidates "Name (R)", then one row per
    county (blank where the county is outside the district) until TOTAL. Salt Lake County's own statement of votes
    cast (slc_{date}-general-sovc.xlsx, one sheet per contest, rows precinct × vote type) replaces the county line
    with precincts when its district sum agrees with the canvass within 1%; elsewhere each county figure is a COUNTY
    FLOATING line spread in the county by the builder."""
    fips = county_fips("UT")
    src = RAW / "official" / "ut" / ("c12.xls" if year == 2012 else "c14.xlsx")
    rows = []
    sheets = pd.ExcelFile(src).sheet_names
    for sheet, office in (("Multi-County Senate", "SLDU"), ("Single-County Senate", "SLDU"), ("Multi-County House", "SLDL"), ("Single-County House", "SLDL"),
                          ("U.S. Senate", "USS"), ("U.S. House", "USH"), ("Constitutional", "GOV")):  # federal sheets and governor added 2026-12-20
        if sheet not in sheets:
            continue
        d = pd.read_excel(src, sheet_name=sheet, header=None, dtype=str)
        dist = None
        for c in range(4, d.shape[1]):
            h = str(d.iat[0, c]) if pd.notna(d.iat[0, c]) else ""
            m = re.search(r"(?:State (?:Senate|House)|U\.S\. House District) (\d+)", h)
            if m:
                dist = m.group(1)
            elif office == "USS" and h.strip() == "U.S. Senate":
                dist = ""
            elif office == "GOV" and h.strip():  # the governor's columns run until the next office's heading
                dist = "" if h.strip() == "Governor" else None
            cand = d.iat[1, c]
            if dist is None or pd.isna(cand):
                continue
            cand = re.sub(r"\s+", " ", str(cand)).strip()
            pm = re.search(r"\(([^)]*)\)\s*$", cand)
            ptag = pm.group(1).strip() if pm else ""
            name = re.sub(r"\s*\([^)]*\)\s*$", "", cand).upper()
            if office == "GOV":
                name = name.split(",")[0].strip()  # the ticket: governor, lieutenant governor
            wi = "write" in ptag.lower()
            for r in range(2, d.shape[0]):
                cn = str(d.iat[r, 0]).strip()
                if cn.upper() in ("TOTAL", "OFFICE SUM", "PERCENTAGES", "PERCENTAGE") or cn == "nan":
                    break
                v = d.iat[r, c]
                if pd.isna(v) or str(v).strip() in ("", "\\"):
                    continue
                rows.append((fips[re.sub(r"[^a-z]", "", cn.lower())], cn.upper(), "COUNTY FLOATING", office, dist,
                             "WRITE-IN" if wi else name, "" if wi else UT_PARTY.get(ptag.upper(), ptag.upper()), wi, "TOTAL", int(float(v))))
    df = pd.DataFrame(rows, columns=COLS)
    # Salt Lake County precincts
    sovc = RAW / "official" / "ut" / ("slc_2012-11-06-general-sovc.xlsx" if year == 2012 else "slc_2014-11-04-general-sovc.xlsx")
    x = pd.ExcelFile(sovc)
    slc = []
    for sh in x.sheet_names:
        m = re.fullmatch(r"(STATE SENATOR|STATE REP|U\.S\. REP) DIST #(\d+)", sh.strip().upper())
        if not m and sh.strip().upper() not in ("U.S. SENATE", "GOVERNOR"):
            continue
        office, dist = (("GOV" if sh.strip().upper() == "GOVERNOR" else "USS"), "") if not m else ({"STATE SENATOR": "SLDU", "STATE REP": "SLDL", "U.S. REP": "USH"}[m.group(1)], m.group(2))
        d = pd.read_excel(x, sheet_name=sh, header=None, dtype=str)
        hr = next(i for i in range(d.shape[0]) if str(d.iat[i, 1]).strip() == "Precinct")
        cands = [(c, re.sub(r"\s+", " ", str(d.iat[hr, c])).strip()) for c in range(6, d.shape[1]) if pd.notna(d.iat[hr, c])]
        part = []
        for r in range(hr + 1, d.shape[0]):
            pre, typ = str(d.iat[r, 1]).strip(), str(d.iat[r, 2]).strip()
            if pre in ("nan", "") or pre.upper().startswith("ELECTION TOTAL") or typ.upper() == "TOTAL":
                continue
            for c, cand in cands:
                v = d.iat[r, c]
                if pd.isna(v):
                    continue
                pm = re.search(r"\(([^)]*)\)\s*$", cand)
                ptag = pm.group(1).strip() if pm else ""
                wi = "WRITE" in cand.upper()
                nm = re.sub(r"\s*\([^)]*\)\s*$", "", cand).upper()
                if office == "GOV":
                    nm = re.split(r",|/| AND ", nm)[0].strip()
                part.append(("49035", "SALT LAKE", pre, office, dist, "WRITE-IN" if wi else nm,
                             "" if wi else UT_PARTY.get(ptag.upper(), ptag.upper()), wi, "TOTAL", int(float(v))))
        p = pd.DataFrame(part, columns=COLS)
        base = df[(df.county == "49035") & (df.office == office) & (df.district == dist)]
        if len(p) and base["votes"].sum() and abs(p["votes"].sum() - base["votes"].sum()) <= 0.01 * base["votes"].sum():
            df = df.drop(base.index)
            slc.append(p)
        else:
            print("  SLC kept as county line:", office, dist, p["votes"].sum(), base["votes"].sum())
    if slc:
        df = pd.concat([df, *slc], ignore_index=True)
    df = df.groupby(COLS[:-1], as_index=False)["votes"].sum()
    print("UT", year, len(df), df.groupby("office")["votes"].sum().to_dict(), "districts", df.groupby("office")["district"].nunique().to_dict(), "SLC contests", len(slc))
    write("UT", year, df, variant="official")


def florida_senate_18_2018(dry: bool = False):
    """Florida State Senate 18, 2018 (Hillsborough County, wholly): the Division of Elections' precinct file holds
    only over- and undervotes for the contest, so MIT's and OpenElections' tables have no candidate rows. The county
    Supervisor of Elections' results site (enr.electionsfl.org/HIL/1974/, Reports tab) still links its "Precinct
    Results" export → raw/official/fl/2018/Hillsborough_PrecinctResults.csv. The export is dated 2018-11-18, after the
    machine recount and before the manual one: Cruz 104,061 and Young 103,656 against the certified 104,078 and
    103,667. Precincts are named as in MIT's table ("101_101"). Written as FL.official.parquet, this contest only."""
    c = pd.read_csv(RAW / "official" / "fl" / "2018" / "Hillsborough_PrecinctResults.csv", dtype=str, encoding="utf-8-sig")
    c = c[c["Contest"].str.strip() == "State Senator District 18"]
    party = {"REP": "REPUBLICAN", "DEM": "DEMOCRAT"}
    rows = [("12057", "HILLSBOROUGH", f"{r.PrecinctCode.strip()}_{r.PrecinctName.strip()}", "SLDU", "018", r.Candidate_Issue.strip().upper(), party.get(r.Party.strip(), r.Party.strip()),
             False, "TOTAL", int(r.TotalVotes)) for r in c.itertuples()]
    df = pd.DataFrame(rows, columns=COLS)
    print("FL 2018 SLDU 18", len(df), df.groupby("candidate")["votes"].sum().to_dict(), "precincts", df["precinct"].nunique())
    if not dry:
        write("FL", 2018, df, variant="official")
    return df


def new_jersey_governor(year: int) -> None:
    """Governor 2017 and 2021 by municipality: Division of Elections, one text PDF per county
    (nj.gov/state/elections/assets/pdf/election-results/{year}/{year}-general-election-results-governor-{county}.pdf)
    → raw/official/nj/{year}/governor/{county}.pdf. The candidate names are set sideways above the columns, so
    pdftotext gives each on a line of its own at its column's position: the names, left to right, are the columns.
    Each municipality is a row of figures; the county's "Total" row is the check on the column count. The state
    publishes no precinct file for these years, so the municipality is the unit, as for 2013 and 2025.
    Written as NJ.official.parquet beside the legislature's table."""
    import subprocess
    fips = county_fips("NJ")
    party = {2017: {"MURPHY": "DEMOCRAT", "GUADAGNO": "REPUBLICAN", "GENOVESE": "INDEPENDENT", "ROHRMAN": "LIBERTARIAN", "KAPER-DALE": "GREEN",
                    "RICCARDI": "CONSTITUTION", "ROSS": "INDEPENDENT"},
             2021: {"MURPHY": "DEMOCRAT", "CIATTARELLI": "REPUBLICAN", "HOFFMAN": "GREEN", "MELE": "LIBERTARIAN", "KUNIANSKY": "SOCIALIST WORKERS"}}[year]
    rows = []
    for f in sorted((RAW / "official" / "nj" / str(year) / "governor").glob("*.pdf")):
        cf = fips[f.stem.replace("-", "")]
        text = subprocess.run(["pdftotext", "-layout", str(f), "-"], capture_output=True, text=True, check=True).stdout
        heads: dict[str, int] = {}   # surname → column position, from the first page's sideways names
        data = []
        side: dict[str, dict[int, int]] = {}   # a page set sideways: surname → {position on the line: votes}
        side_names: dict[int, str] = {}        # position on the line → municipality ("Total" too)

        def surname(t: str) -> str | None:
            first = t.split("- ")[0].strip().upper()
            return next((k for k in party if first.endswith(" " + k) or first == k), None)

        for page in text.split("\f"):
            lines = page.split("\n")
            if not any(re.search(r"[A-Za-z.]\s{2,}[\d,]+\s+[\d,]+", ln) for ln in lines) and any(re.fullmatch(r"\s*[\d,]+\s*", ln) for ln in lines):
                # Burlington's and Morris's second page (2017): the table lies on its side. Each municipality's name
                # starts at one position; under each candidate's name comes that candidate's county total (under
                # "Total") and then one figure per municipality, each on its own line at the municipality's position.
                cur = None
                for ln in lines:
                    for h in re.finditer(r"\S.*?(?=\s{3,}|$)", ln):
                        t = h.group().strip()
                        if re.fullmatch(r"[\d,]+", t):
                            if cur and h.start() > 5:
                                side[cur][h.start()] = int(t.replace(",", ""))
                        elif surname(t):
                            cur = surname(t)
                            side.setdefault(cur, {})
                        elif cur is None and t != "MUNICIPALITIES" and re.match(r"[A-Z][a-z]", t):
                            side_names[h.start()] = t
                continue
            for ln in lines:
                m = re.match(r"^\s*([A-Za-z][A-Za-z .'’\-/&()]*?)\s{2,}((?:[\d,]+\s+)*[\d,]+)\s*$", ln)
                m = m or re.match(r"^\s*((?:County )?Totals?)\s+((?:[\d,]+\s+)*[\d,]+)\s*$", ln)   # "Total 129,265": one space before the first figure
                if m:
                    data.append((m.group(1).strip(), [int(x.replace(",", "")) for x in m.group(2).split()]))
                    continue
                for h in re.finditer(r"\S.*?(?=\s{3,}|$)", ln):
                    hit = surname(h.group())
                    if hit and hit not in heads:
                        heads[hit] = h.start()
        order = sorted(heads, key=heads.get)
        for x, name in side_names.items():   # the sideways page's municipalities, as rows in the first page's column order
            if any(x not in side.get(sur, {}) for sur in order):
                raise SystemExit(f"NJ {year} governor {f.stem}: sideways page, {name} lacks a figure")
            data.append((name, [side[sur][x] for sur in order]))
        total = next((v for lab, v in data if re.fullmatch(r"(?i)(county )?totals?", lab)), None)
        if total is None or len(order) != len(total):
            raise SystemExit(f"NJ {year} governor {f.stem}: {len(order)} names {order}, total row {total}")
        towns = [(lab, v) for lab, v in data if not re.search(r"(?i)total", lab)]
        bad = [lab for lab, v in towns if len(v) != len(order)]
        sums = [sum(v[k] for _l, v in towns if len(v) == len(order)) for k in range(len(order))]
        if bad or sums != total:
            raise SystemExit(f"NJ {year} governor {f.stem}: rows {bad}, sums {sums} against the Total row {total}")
        full = {"MURPHY": "PHILIP MURPHY", "GUADAGNO": "KIM GUADAGNO", "CIATTARELLI": "JACK CIATTARELLI"}
        for lab, v in towns:
            for k, sur in enumerate(order):
                rows.append((cf, lab.upper(), lab.upper(), "GOV", "", full.get(sur, sur), party[sur], False, "TOTAL", v[k]))
    df = pd.DataFrame(rows, columns=COLS)
    # The legislature's table of the year (NJ.parquet) names the same municipalities a little differently ("Weymouth"
    # for "Weymouth Twp.", "Moorestwon"). Each governor row takes the legislature's spelling where the two agree
    # once the kind of municipality is put in one form, then without the kind where that is still one place in
    # the county, then by nearest spelling; the nearest-spelling pairs are printed. What is left keeps its own name
    # (Salem City, which the legislature's table holds by ward).
    import difflib
    leg_path = RAW / "medsl" / str(year) / "by_state" / "NJ.parquet"
    if leg_path.exists():
        leg = pd.read_parquet(leg_path, columns=["county", "jurisdiction", "precinct"]).drop_duplicates()
        kinds = {"township": "twp", "twp": "twp", "borough": "boro", "boro": "boro", "city": "city", "village": "village", "town": "town", "twn": "town"}

        def keys(x: str) -> tuple[str, str]:
            words = re.sub(r"[.'’]", "", x.lower()).replace("-", " ").split()
            return ("".join(kinds.get(w, w) for w in words if w != "of"), "".join(w for w in words if w not in kinds and w != "of"))

        cname = dict(zip(leg["county"], leg["jurisdiction"]))
        to: dict[tuple[str, str], str] = {}
        near = []
        for cf, g in df[["county", "precinct"]].drop_duplicates().groupby("county"):
            theirs = list(leg.loc[leg["county"] == cf, "precinct"])
            ours = list(g["precinct"])
            for level in (0, 1, 2):
                free_t = [t for t in theirs if not any(c == cf and v == t for (c, _o), v in to.items())]
                free_o = [o for o in ours if (cf, o) not in to]
                if level < 2:
                    count_t, count_o = {}, {}
                    for t in free_t:
                        count_t.setdefault(keys(t)[level], []).append(t)
                    for o in free_o:
                        count_o.setdefault(keys(o)[level], []).append(o)
                    for k, os_ in count_o.items():
                        if len(os_) == 1 and len(count_t.get(k, [])) == 1:
                            to[(cf, os_[0])] = count_t[k][0]
                else:
                    for o in free_o:
                        hit = difflib.get_close_matches(keys(o)[1], [keys(t)[1] for t in free_t], n=1, cutoff=0.8)
                        if hit:
                            t = next(t for t in free_t if keys(t)[1] == hit[0])
                            to[(cf, o)] = t
                            free_t.remove(t)
                            near.append(f"{o} = {t}")
        left = sorted(o for (c, o) in set(zip(df["county"], df["precinct"])) if (c, o) not in to)
        df["jurisdiction"] = df["county"].map(cname).fillna("")
        df["precinct"] = [to.get((c, o), o.title()) for c, o in zip(df["county"], df["precinct"])]
        print(f"  names: {len(to)} of 565 on the legislature table's spelling; by nearest spelling: {near}; own name kept: {left}")
    print(f"NJ {year} GOV", len(df), df.groupby("candidate")["votes"].sum().sort_values(ascending=False).to_dict(), "counties", df["county"].nunique(), "towns", df.groupby("county")["precinct"].nunique().sum())
    if "--dry" in sys.argv:
        return df
    write("NJ", year, df, variant="official")


def new_jersey_federal(year: int) -> None:
    """2012 and 2014 president (2012), U.S. Senate and U.S. House by municipality, from the Division of Elections'
    text PDFs (nj.gov/state/elections/election-information-{year}.shtml) in raw/official/nj/{year}/federal/:
      2012-municipality-hor-district{n}.pdf, 2014-us-hor-gen-elec-results-by-district-{nn}.pdf  (House, one per district)
      2012-county-us-senate-{county}.pdf, 2014-us-senate-gen-elec-results-by-county-{county}.pdf (Senate, one per county)
      2012-presidential-{county}.pdf                                                             (president, one per county)
    The candidate headers are set as rotated text that pdftotext scatters, so columns are not read from them: each
    file's total row ("District n Totals", "COUNTY TOTAL") is matched to the site's certified figures, the column
    nearest the Democratic total being the Democrat and the one nearest the Republican total the Republican (both
    must be within 1%). The other columns are kept as unnamed others. Special elections (House 10 in 2012, House 1
    in 2014) are not read."""
    import glob
    import subprocess
    fips = county_fips("NJ")
    de = ROOT / "data-entry"
    rows = []
    house = pd.read_csv(de / "house_past_results.csv", dtype=str)
    house = house[(house["state_abbr"] == "NJ") & (house["year"] == str(year))]
    hp = {str(int(r["district_name"].split("-")[-1])): (r["dem_candidate"], int(float(r["dem_votes"])), r["rep_candidate"], int(float(r["rep_votes"]))) for _, r in house.iterrows()}
    sy = year if year != 2013 else 2014  # 2013: governor only; the Senate figures are not used
    sen = pd.read_csv(de / f"county_senate_results_{sy}.csv", dtype=str)
    sen = {r["county_id"].zfill(5): (int(float(r[f"dem_{sy}"])), int(float(r[f"gop_{sy}"]))) for _, r in sen[sen["state"] == "NJ"].iterrows()}
    sp = pd.read_csv(de / "senate_past_results.csv", dtype=str)
    sp = sp[(sp.iloc[:, 0] == "NJ") & (sp.iloc[:, 1] == str(year))]
    sen_names = (sp.iloc[0, 5], sp.iloc[0, 6]) if len(sp) else ("", "")
    pres = {}
    if year == 2012:
        cp = pd.read_csv(de / "county_pres_2008_2012_medsl.csv", dtype=str)
        cp = cp[(cp["year"] == "2012") & (cp["state_po"] == "NJ")]
        for _, r in cp.iterrows():
            k = str(r["fips"]).zfill(5)
            d, rr = pres.get(k, (0, 0))
            if r["party"] == "democrat":
                d += int(float(r["candidatevotes"]))
            elif r["party"] == "republican":
                rr += int(float(r["candidatevotes"]))
            pres[k] = (d, rr)

    def ckey(t: str) -> str:
        return re.sub(r"[^a-z]", "", re.sub(r"(?i)\s+county\s*$", "", t.strip()).lower())

    def read(path: str) -> list[tuple[str, str, list[int]]]:
        """(county heading or "", label, numbers) for every line that ends in a run of numbers."""
        text = subprocess.run(["pdftotext", "-layout", path, "-"], capture_output=True, text=True, check=True).stdout
        out, county = [], ""
        for ln in text.split("\n"):
            t = ln.strip()
            if re.fullmatch(r"[A-Z][A-Za-z .]+ County", t) and ckey(t) in fips:
                county = fips[ckey(t)]
                continue
            m = re.match(r"^\s*(.*?[A-Za-z.)])\s{2,}((?:[\d,]+\s*)+)$", ln)
            if m:
                out.append((county, m.group(1).strip(), [int(x.replace(",", "")) for x in re.findall(r"[\d,]+", m.group(2))]))
        return out

    def assign(data, total_re, d_true, r_true, label):
        tot = next((v for _c, lab, v in data if re.search(total_re, lab, re.I)), None)
        n = max(len(v) for _c, _l, v in data)
        if tot is None or len(tot) != n:
            tot = [sum(v[k] for _c, lab, v in data if len(v) == n and not re.search(r"total", lab, re.I)) for k in range(n)]
        di = min(range(n), key=lambda k: abs(tot[k] - d_true))
        ri = min(range(n), key=lambda k: abs(tot[k] - r_true))
        ok = di != ri and abs(tot[di] - d_true) <= 0.01 * max(d_true, 1) and abs(tot[ri] - r_true) <= 0.01 * max(r_true, 1)
        if not ok:
            print("  NJ", year, label, "columns not matched", tot, d_true, r_true)
            return None
        return n, di, ri

    def emit(data, n, di, ri, office, district, dname, rname, county_default=""):
        skipped = 0
        for county, muni, v in data:
            if re.search(r"total", muni, re.I):
                continue
            if len(v) != n:
                skipped += 1
                continue
            county = county or county_default
            for k, x in enumerate(v):
                name, party = (dname.upper(), "DEMOCRAT") if k == di else (rname.upper(), "REPUBLICAN") if k == ri else (f"OTHER {k + 1}", "OTHER")
                rows.append((county, muni.upper(), muni.upper(), office, district, name, party, False, "TOTAL", x))
        if skipped:
            print("  NJ", year, office, district, county_default, "rows skipped (column count)", skipped)

    if year == 2013:  # governor by municipality (2013-general-election-results-governor-{county}.pdf), added 2026-12-20
        gov = pd.read_csv(de / "county_governor_results_2013.csv", dtype=str)
        truth = {r["county_id"].zfill(5): (int(float(r["dem_2013"])), int(float(r["gop_2013"]))) for _, r in gov[gov["state"] == "NJ"].iterrows()}
        for f in sorted(glob.glob(str(RAW / "official" / "nj" / "2013" / "governor" / "*.pdf"))):
            cname = re.sub(r"-\d+$", "", Path(f).name[len("2013-general-election-results-governor-"):-4])
            cf = fips.get(cname.replace("-", ""))
            data = read(f)
            a = assign(data, r"county total|^total$", truth[cf][0], truth[cf][1], f"GOV {cname}")
            if not a:
                # Burlington and Morris: the second page is set sideways and its towns do not read. The towns that do
                # read are kept (Christie's column the larger, as in both counties), and the shortfall against the
                # certified county figure enters as a COUNTY FLOATING line.
                n = max(len(v) for _c, _l, v in data)
                tot = [sum(v[k] for _c, lab, v in data if len(v) == n and not re.search(r"total", lab, re.I)) for k in range(n)]
                order = sorted(range(n), key=lambda k: -tot[k])
                a = (n, order[1], order[0])
                for name, party, short in (("BARBARA BUONO", "DEMOCRAT", truth[cf][0] - tot[order[1]]), ("CHRIS CHRISTIE", "REPUBLICAN", truth[cf][1] - tot[order[0]])):
                    if short > 0:
                        rows.append((cf, "", "COUNTY FLOATING", "GOV", "", name, party, False, "TOTAL", short))
                print("  NJ 2013 GOV", cname, "partial: shortfall floated", truth[cf][0] - tot[order[1]], truth[cf][1] - tot[order[0]])
            emit(data, *a, "GOV", "", "BARBARA BUONO", "CHRIS CHRISTIE", county_default=cf)
        df = pd.DataFrame(rows, columns=COLS)
        print("NJ 2013", len(df), df.groupby(["office", "party"])["votes"].sum().to_dict())
        write("NJ", 2013, df, append=True, variant="official")
        return
    base = RAW / "official" / "nj" / str(year) / "federal"
    hfiles = glob.glob(str(base / ("2012-municipality-hor-district*.pdf" if year == 2012 else "2014-us-hor-gen-elec-results-by-district-*.pdf")))
    for f in sorted(hfiles):
        dist = str(int(re.search(r"(\d+)\.pdf$", f).group(1)))
        dn, dv, rn, rv = hp[dist]
        data = read(f)
        a = assign(data, r"district \d+ totals", dv, rv, f"USH {dist}")
        if a:
            emit(data, *a, "USH", dist, re.sub(r"\s*\([A-Z]\)\s*$", "", dn), re.sub(r"\s*\([A-Z]\)\s*$", "", rn))
    groups = [("USS", "2012-county-us-senate-*.pdf" if year == 2012 else "2014-us-senate-gen-elec-results-by-county-*.pdf", sen, sen_names)]
    if year == 2012:
        groups.append(("PRES", "2012-presidential-*.pdf", pres, ("BARACK OBAMA", "MITT ROMNEY")))
    for office, pat, truth, names in groups:
        for f in sorted(glob.glob(str(base / pat))):
            cname = Path(f).name[len(pat.split("*")[0]):-4]
            cf = fips.get(cname.replace("-", ""))
            if not cf:
                print("  NJ county file not placed", f)
                continue
            data = read(f)
            a = assign(data, r"county total|^total$", truth[cf][0], truth[cf][1], f"{office} {cname}")
            if a:
                emit(data, *a, office, "", names[0], names[1], county_default=cf)
    df = pd.DataFrame(rows, columns=COLS)
    print("NJ", year, len(df), df.groupby(["office", "party"])["votes"].sum().to_dict())
    write("NJ", year, df, variant="official")


def mississippi_recaps(year: int, df: pd.DataFrame) -> pd.DataFrame:
    """The counties' precinct recapitulations, read from the scans (read_ms_recaps.py YEAR --write; 2026-12-21),
    in place of the county lines of every contest they hold."""
    df.to_parquet(RAW / "official" / "ms" / str(year) / "county_lines.parquet", index=False)  # what read_ms_recaps.py checks against
    recaps = RAW / "official" / "ms" / str(year) / "recaps.csv"
    if not recaps.exists():
        return df
    with open(recaps, newline="") as fh:
        got = [(r["county"], "", r["precinct"].upper(), r["office"], r["district"], r["candidate"], r["party"], False, "TOTAL", int(r["votes"])) for r in csv.DictReader(fh)]
    pr = pd.DataFrame(got, columns=COLS)
    have = set(zip(pr["county"], pr["office"], pr["district"]))
    return pd.concat([pr, df[[k not in have for k in zip(df["county"], df["office"], df["district"])]]], ignore_index=True)


def mississippi_certified(year: int) -> None:
    """2012 and 2014 U.S. House and 2014 U.S. Senate by county, from the Secretary of State's certification PDFs
    ("Total Votes Reported by County", sos.ms.gov/elections/electionresults_aspx/elections_results_{year}_certified.aspx)
    in raw/official/ms/{year}/certified/. These are county lines ("COUNTY FLOATING"); the precincts come from the recaps the
    state also posts (county Recaps/{County}.pdf, faxed scans in raw/official/ms/{year}/recaps/), see mississippi_recaps. A county split between House districts appears once in each district's file."""
    import glob
    import subprocess
    fips = county_fips("MS")
    with open(ROOT / "data" / "county_template.csv", newline="") as fh:
        names = [r["county_name"].replace(" County", "") for r in csv.DictReader(fh) if r["state"] == "MS"]
    names += ["DeSoto", "Desoto"]
    rows = []
    for f in sorted(glob.glob(str(RAW / "official" / "ms" / str(year) / "certified" / "*.pdf"))):
        name = Path(f).name
        if "Senate" in name:
            office, dist = "USS", ""
        elif re.search(r"Congress|House", name):
            office, dist = "USH", re.search(r"(\d)", name.replace(str(year), "")).group(1)
        else:
            continue
        text = subprocess.run(["pdftotext", "-layout", f, "-"], capture_output=True, text=True, check=True).stdout
        county = ""
        # a county name runs into the candidate with one space when it is long ("Jefferson Davis Travis W. Childers")
        cnames = "|".join(sorted((re.escape(n) for n in names), key=len, reverse=True))
        for ln in text.split("\n"):
            m = re.match(rf"^(?:({cnames}|Totals)\s+|\s{{2,}})(\S.*?),\s*([A-Za-z ]+?)\s{{2,}}([\d,]+)(?:\s+[\d.]+%)?\s*$", ln)
            if not m:
                continue
            if m.group(1):
                k = re.sub(r"[^a-z]", "", m.group(1).lower())
                if k not in fips:  # the district's "Totals" block
                    county = ""
                    continue
                county = fips[k]
            if not county:
                continue
            party = {"Democrat": "DEMOCRAT", "Democratic": "DEMOCRAT", "Republican": "REPUBLICAN"}.get(m.group(3).strip(), m.group(3).strip().upper())
            rows.append((county, "", "COUNTY FLOATING", office, dist, m.group(2).strip().upper(), party, False, "TOTAL", int(m.group(4).replace(",", ""))))
    df = pd.DataFrame(rows, columns=COLS)
    if year == 2012:
        df = df[df["office"] == "USH"]
    df = mississippi_recaps(year, df)
    print("MS", year, len(df), df.groupby(["office", "district", "party"])["votes"].sum().to_dict(), "counties", df["county"].nunique())
    write("MS", year, df, variant="official")


def kentucky_2015() -> None:
    """2015 governor by county: State Board of Elections "2015 General Election Results.pdf"
    (elect.ky.gov/SiteCollectionDocuments/Election Results/2010-2019/2015/) → raw/official/ky/2015.pdf. The governor
    table is the first, three pages of 120 counties under the header "BEVIN CONWAY CURTIS WHYTE GATEWOOD" (the last two
    write-ins). County lines ("COUNTY FLOATING"), as for 2012 and 2014. No precinct file was published."""
    import subprocess
    fips = county_fips("KY")
    text = subprocess.run(["pdftotext", "-layout", str(RAW / "official" / "ky" / "2015.pdf"), "-"], capture_output=True, text=True, check=True).stdout
    cands = [("MATT BEVIN", "REPUBLICAN", False), ("JACK CONWAY", "DEMOCRAT", False), ("DREW CURTIS", "INDEPENDENT", False), ("WRITE-IN", "", True), ("WRITE-IN", "", True)]
    rows, seen = [], set()
    for ln in text.split("\n"):
        m = re.match(r"^\s+([A-Z][A-Za-z ]+?)\s{2,}((?:[\d,]+\s+){4}[\d,]+)\s*$", ln)
        if not m:
            continue
        k = re.sub(r"[^a-z]", "", m.group(1).lower())
        if k not in fips or k in seen:
            if k in seen:
                break  # the next office's table starts with Adair again
            continue
        seen.add(k)
        for (name, party, wi), v in zip(cands, m.group(2).split()):
            rows.append((fips[k], m.group(1).upper(), "COUNTY FLOATING", "GOV", "", name, party, wi, "TOTAL", int(v.replace(",", ""))))
    df = pd.DataFrame(rows, columns=COLS)
    print("KY 2015", len(df), "counties", df["county"].nunique(), df.groupby("candidate")["votes"].sum().to_dict())
    write("KY", 2015, df, variant="official")


def mississippi_2015() -> None:
    """Secretary of State 2015 Official Statewide Recapitulation (sos.ms.gov, "2015 General Election Official
    Statewide Recapitulation.pdf") → raw/official/ms/2015/recap.pdf, read with pdftotext -layout. Each page carries
    11 counties in alphabetical order (their names set sideways in the header; the page's group is found from any
    one of them), then contests "State Senate 01-District 01" / "State House Of Rep 45-District 45" with one line per
    candidate: name, party, one figure or X per county. County figures enter as COUNTY FLOATING lines, replaced by
    the precincts of the 82 county recaps where those scans could be read (mississippi_recaps)."""
    import subprocess
    fips = county_fips("MS")
    names = sorted(fips, key=lambda k: "jeffdavis" if k == "jeffersondavis" else k)  # printed "Jeff Davis", before Jefferson (they were swapped until 2026-12-21)
    pdf = RAW / "official" / "ms" / "2015" / "recap.pdf"
    txt = pdf.with_suffix(".txt")
    if not txt.exists():
        subprocess.run(["pdftotext", "-layout", str(pdf), str(txt)], check=True)
    parties = "Republican|Democrat|Independent|Libertarian|Reform|Constitution|Green|Nonpartisan"
    rows, carry = [], {}
    for page in txt.read_text().split("\f"):
        lines = page.split("\n")
        group = None
        for ln in lines:
            k = re.sub(r"[^a-z]", "", ln.lower())
            if ln.strip() and k in fips:
                group = names.index(k) // 11
                break
        if group is None:
            continue
        cols = names[group * 11:(group + 1) * 11]
        office, dist = carry.pop(group, (None, None))  # a title at the foot of this group's previous page
        seen = False
        for ln in lines:
            m = re.match(r"^\s{5,}(State Senate|State House Of Rep) (\d+)-District", ln)
            if m:
                office, dist = ("SLDU" if m.group(1) == "State Senate" else "SLDL"), str(int(m.group(2)))
                seen = False
                continue
            if re.match(r"^\s{5,}\S.*-", ln):
                office, seen = None, False
                continue
            m = re.match(rf"^(\S.*?)\s{{2,}}({parties})\s+((?:(?:X|\d+)\s*)+)$", ln.rstrip())
            if not m or office is None:
                continue
            vals = m.group(3).split()
            if len(cols) < 11 and len(vals) == len(cols) + 1:
                vals = vals[:-1]  # the last page adds a statewide total column
            if len(vals) != len(cols):
                raise ValueError(f"MS 2015: {len(vals)} figures for {len(cols)} counties: {ln}")
            seen = True
            for k, v in zip(cols, vals):
                if v != "X":
                    rows.append((fips[k], k.upper(), "COUNTY FLOATING", office, dist, re.sub(r"\s+", " ", m.group(1)).upper(),
                                 {"Democrat": "DEMOCRAT"}.get(m.group(2), m.group(2).upper()), False, "TOTAL", int(v)))
        if office:
            carry[group] = (office, dist)  # the contest may run on (its title, or its last candidates, on the next page)
    df = pd.DataFrame(rows, columns=COLS).groupby(COLS[:-1], as_index=False)["votes"].sum()
    df = mississippi_recaps(2015, df)
    print("MS 2015", len(df), df.groupby("office")["votes"].sum().to_dict(), "districts", df.groupby("office")["district"].nunique().to_dict(), "counties", df["county"].nunique())
    write("MS", 2015, df, variant="official")


def pennsylvania(year: int) -> None:
    """Department of State returns (electionreturns.pa.gov) → raw/official/pa/2012/:
    county.csv — POST api/Reports/GenerateReport {ElectionID 27, ElectionsubType G, OfficeIds [12, 13],
      ExportType C, ReportType C}: county × district × party, no candidate names, "14,208" figures;
    senate.json / house.json — api/ElectionReturn/GetOfficeData?officeId=12|13&methodName=GetOfficeDetails&
      electionid=27&electiontype=G&isactive=0: the names, joined on district + party;
    philadelphia.csv — the City Commissioners' 2012_GENERAL.csv (files7.philadelphiavotes.com), ward × division
      × vote type, which replaces Philadelphia's county line where its district sum agrees within 1%.
    Elsewhere each county figure is a COUNTY FLOATING line. 2014: ElectionID 41; the City Commissioners' 2014 file
    is refused (403) and not on Wayback, so Philadelphia is county level too. A cross-filed (R/D) line leaves party blank for the
    builder's surname fill."""
    base = RAW / "official" / "pa" / str(year)
    fips = county_fips("PA")
    abbr = {"Republican": "REP", "Democratic": "DEM", "Republican / Democratic": "R/D", "Independent": "IND",
            "Libertarian": "LIB", "Constitution": "CST", "YORK LIBERTARIAN PARTY": "YLP", "Green": "GRN"}
    full = {"REP": "REPUBLICAN", "DEM": "DEMOCRAT", "IND": "INDEPENDENT", "LIB": "LIBERTARIAN", "CST": "CONSTITUTION", "YLP": "LIBERTARIAN", "GRN": "GREEN", "R/D": ""}
    names = {}
    for f, office in (("senate.json", "SLDU"), ("house.json", "SLDL"), ("ush.json", "USH")):  # ush.json: officeId=11 (2026-12-20)
        if not base.joinpath(f).exists():
            continue
        d = json.loads(base.joinpath(f).read_text())
        d = json.loads(d) if isinstance(d, str) else d
        for blk in next(iter(d["Election"].values())):
            for v in blk.values():
                dist = re.match(r"(\d+)", v[0]["District"]).group(1)
                for c in v[0]["Candidates"]:
                    last, _, first = c["CandidateName"].strip().partition(",")
                    names[(office, dist, c["PartyName"])] = re.sub(r"\s+", " ", f"{first.strip()} {last.strip()}").upper()
    rows = []
    reports = [base / "county.csv"] + ([base / "county_ush.csv"] if (base / "county_ush.csv").exists() else [])
    for r in (r for path in reports for r in csv.DictReader(open(path, newline=""))):
        if True:
            office = "USH" if r["Office Name"] == "Representative in Congress" else "SLDU" if r["Office Name"].startswith("Senator") else "SLDL"
            dist = re.match(r"(\d+)", r["District Name"]).group(1)
            pa = abbr.get(r["Party Name"])
            if (office, dist, pa) not in names:  # a one-off party label ("Families 4 Brentley" = F4B): the district's only other line
                pa = next(k[2] for k in names if k[:2] == (office, dist) and k[2] not in set(abbr.values()))
            rows.append((fips[re.sub(r"[^a-z]", "", r["County Name"].lower())], r["County Name"].upper(), "COUNTY FLOATING", office, dist,
                         names[(office, dist, pa)], full.get(pa, "OTHER"), False, "TOTAL", int(r["Votes"].replace(",", "") or 0)))
    df = pd.DataFrame(rows, columns=COLS)
    if not (base / "philadelphia.csv").exists():
        df = df.groupby(COLS[:-1], as_index=False)["votes"].sum()
        print("PA", year, len(df), df.groupby("office")["votes"].sum().to_dict(), "districts", df.groupby("office")["district"].nunique().to_dict())
        write("PA", year, df, variant="official")
        return
    ph = pd.read_csv(base / "philadelphia.csv", dtype=str, na_filter=False)
    ph = ph[ph["OFFICE"].str.contains(r"GENERAL ASSEMBLY|STATE SENATOR|SENATOR IN THE GENERAL|REPRESENTATIVE IN CONGRESS", regex=True)]
    # The 2024 layer names a division "PHILADELPHIA W 1 P 1-:-10" (its id tail); the same text lets the builder match it.
    anchor = json.loads((ROOT / "data-entry" / "precincts" / "anchors" / "PA.json").read_text())["precincts"]
    tail = {g.split("-:-")[1]: g.split("-:-", 1)[1] for g in (str(a.get("geoid") or "") for a in anchor.values()) if g.startswith("PHILADELPHIA-:-")}
    part = []
    for w, dv, off, nm, pty, v in zip(ph.WARD, ph.DIVISION, ph.OFFICE, ph.NAME, ph.PARTY, ph.VOTES):
        m = re.search(r"(\d+)(?:ST|ND|RD|TH) DISTRICT", off)
        office = "USH" if "CONGRESS" in off else "SLDU" if "SENAT" in off else "SLDL"
        wi = "WRITE" in nm.upper()
        pn = f"PHILADELPHIA W {int(w)} P {int(dv)}"
        part.append(("42101", "PHILADELPHIA", tail.get(pn, pn), office, m.group(1),
                     "WRITE-IN" if wi else re.sub(r"\s+", " ", nm).upper(), "" if wi else {"DEMOCRATIC": "DEMOCRAT"}.get(pty.upper(), pty.upper()), wi, "TOTAL", int(v or 0)))
    ph = pd.DataFrame(part, columns=COLS)
    keep, used = [], 0
    for (office, dist), p in ph.groupby(["office", "district"]):
        b = df[(df.county == "42101") & (df.office == office) & (df.district == dist)]
        pv = p.loc[~p.writein, "votes"].sum()
        if len(b) and abs(pv - b["votes"].sum()) <= 0.01 * b["votes"].sum():
            df = df.drop(b.index)
            keep.append(p)
        else:
            print("  Philadelphia kept as county line:", office, dist, pv, b["votes"].sum())
    df = pd.concat([df, *keep], ignore_index=True).groupby(COLS[:-1], as_index=False)["votes"].sum()
    print("PA", year, len(df), df.groupby("office")["votes"].sum().to_dict(), "districts", df.groupby("office")["district"].nunique().to_dict(), "Philadelphia contests", len(keep))
    write("PA", year, df, variant="official")


def kentucky_by_county(year: int) -> None:
    """State Board of Elections official results by county (elect.ky.gov 2012genresults.pdf, "2014 General
    Election Results.pdf") → raw/official/ky/{year}.pdf, read with pdftotext -layout. A block per district:
    "1st Representative District" / "3rd Senatorial District", a line of first names and a line of SURNAMES over
    the vote columns, county lines, "Total Votes". Names go to the column whose right edge is nearest. The PDF
    carries no party: the builder fills it by surname from the site's results. Each county figure is a COUNTY
    FLOATING line; there is no statewide precinct file."""
    import subprocess
    fips = county_fips("KY")
    pdf = RAW / "official" / "ky" / f"{year}.pdf"
    txt = pdf.with_suffix(".txt")
    if not txt.exists():
        subprocess.run(["pdftotext", "-layout", str(pdf), str(txt)], check=True)
    lines = txt.read_text().replace("\f", "\n").split("\n")
    num = re.compile(r"\d[\d,]*")
    rows = []
    i = 0
    while i < len(lines):
        m = re.search(r"(\d+)(?:st|nd|rd|th) (Representative|Senatorial|Congressional) District", lines[i])
        if m:
            office, dist = {"Senatorial": "SLDU", "Representative": "SLDL", "Congressional": "USH"}[m.group(2)], m.group(1)
        elif lines[i].strip() == "United States Senator":  # added 2026-12-20 with the U.S. House blocks
            office, dist = "USS", ""
        else:
            i += 1
            continue
        j = i + 1
        while True:
            head = []
            while j < len(lines) and not re.match(r"^\s*[A-Z][A-Za-z. ]+?\s{2,}\d", lines[j]):
                if lines[j].strip():
                    head.append(lines[j])
                j += 1
            body = []
            while j < len(lines) and lines[j].strip() and not lines[j].strip().startswith("Total Votes"):
                body.append(lines[j])
                j += 1
            if not body:
                break
            edges = [x.end() for x in num.finditer(body[0])]
            cand = [[] for _ in edges]
            for h in head[-2:]:
                for t in re.finditer(r"\S+(?: \S+)*", h):
                    k = min(range(len(edges)), key=lambda e: abs(edges[e] - t.end()))
                    cand[k].append(t.group(0))
            cand = [re.sub(r"\s+", " ", " ".join(c)).upper() for c in cand]
            # 2014 Senate: the first-name line runs "Mitch Alison Lundergan" together over two columns
            cand = [{"MCCONNELL": "MITCH MCCONNELL", "MITCH ALISON LUNDERGAN GRIMES": "ALISON LUNDERGAN GRIMES"}.get(c, c) for c in cand]
            for ln in body:
                cm = re.match(r"^\s*(.+?)\s{2,}(\d.*)$", ln)
                vals = [int(v.replace(",", "")) for v in num.findall(cm.group(2))]
                if len(vals) != len(cand):
                    raise ValueError(f"KY {year} {office} {dist}: {ln}")
                cn = cm.group(1).strip()
                for c, v in zip(cand, vals):
                    wi = "WRITE" in c
                    rows.append((fips[re.sub(r"[^a-z]", "", cn.lower())], cn.upper(), "COUNTY FLOATING", office, dist, "WRITE-IN" if wi else c, "", wi, "TOTAL", v))
            # A table that runs on to the next page (the U.S. Senate's 120 counties, a congressional district's): the
            # page header, the candidate lines again and more counties, with no new office heading before them.
            k = j
            while k < len(lines) and not lines[k].strip():
                k += 1
            if office in ("USS", "USH") and k < len(lines) and lines[k].lstrip().startswith("Commonwealth of Kentucky"):
                ahead = lines[k + 1:k + 8]
                nxt = next((x for x in ahead if re.match(r"^\s*[A-Z][A-Za-z. ]+?\s{2,}\d", x)), None)
                pre = ahead[:ahead.index(nxt)] if nxt else []
                if nxt and not any(re.search(r"(Representative|Senatorial|Congressional) District|United States|Total Votes", x) for x in pre):
                    j = k + 1
                    continue
            break
        i = j
    df = pd.DataFrame(rows, columns=COLS).groupby(COLS[:-1], as_index=False)["votes"].sum()
    print("KY", year, len(df), df.groupby("office")["votes"].sum().to_dict(), "districts", df.groupby("office")["district"].nunique().to_dict(), "counties", df["county"].nunique())
    write("KY", year, df, variant="official")


def _nebraska_house_2012(text: str, fips: dict[str, str]) -> list[tuple]:
    """The canvass's "Member of the U.S. House of Representatives" page (2026-12-20): District One and Two on the
    left, District Three running down the left and on in the right-hand column ("District 3 cont"). Each district:
    "County  Name  Name", a party line, TOTAL, then "County  votes  votes"; a county split between districts says so
    ("Sarpy/23 prec")."""
    a = text.index("Member of the U.S. House of Representatives\n", text.index("Member of the U.S. House of Representatives\n") + 1) \
        if text.count("Member of the U.S. House of Representatives\n") > 1 else text.index("Member of the U.S. House of Representatives\n")
    page = text[a:text.index("\f", a)].split("\n")
    cut = next(ln.index("District 3 cont") for ln in page if "District 3 cont" in ln)
    left = [ln[:cut] for ln in page]
    right = [ln[cut:] for ln in page]
    rows, cands = [], {}
    words = {"One": "1", "Two": "2", "Three": "3"}
    for stream in (left, right):
        dist = None
        for ln in stream:
            t = ln.strip()
            m = re.match(r"District (One|Two|Three|3 cont)\b", t)
            if m:
                dist = words.get(m.group(1), "3")
                continue
            if dist is None or not t or t.startswith(("TOTAL", "Republican", "Page")) or re.fullmatch(r"[A-Za-z ]+", t) and t.split()[0] in ("Republican", "Democratic", "Democrat"):
                continue
            if t.startswith("County"):
                cands[dist] = [x.strip().upper() for x in re.split(r"\s{2,}", t[len("County"):].strip())]
                continue
            dm = re.match(r"^([A-Za-z][A-Za-z ]*?)\s*(?:/\s*\d+\s*prec)?\s{2,}([\d,]+)\s+([\d,]+)$", t)
            if not dm or dist not in cands:
                continue
            cn = dm.group(1).strip()
            for c, party, v in zip(cands[dist], ("REPUBLICAN", "DEMOCRAT"), (dm.group(2), dm.group(3))):
                rows.append((fips[re.sub(r"[^a-z]", "", cn.lower())], cn.upper(), "COUNTY FLOATING", "USH", dist, c, party, False, "TOTAL", int(v.replace(",", ""))))
    return rows


def nebraska_by_county(year: int) -> None:
    """Secretary of State official canvass (sos.nebraska.gov 2012-general-canvass.pdf, 2014-General-Canvass-
    Recount-Final.pdf) → raw/official/ne/{year}.pdf, read with pdftotext -layout. Section "Member of the
    Legislature": blocks "District N", a header of candidate names (a long name may wrap onto a line above), then
    "County  figure figure" lines and a TOTAL. 2012 sets two blocks side by side: each page is cut at the column
    where its right-hand "District" titles start. The ballot is nonpartisan; the builder fills party by surname
    from the site's results (known affiliation). Each county figure is a COUNTY FLOATING line."""
    import subprocess
    fips = county_fips("NE")
    pdf = RAW / "official" / "ne" / f"{year}.pdf"
    txt = pdf.with_suffix(".txt")
    if not txt.exists():
        subprocess.run(["pdftotext", "-layout", str(pdf), str(txt)], check=True)
    text = txt.read_text()
    a = [m.start() for m in re.finditer(r"(?m)^\s*Member of the Legislature\s*$", text)][-1]
    b = re.search(r"(?m)^\s*(Public Service Commissioner|Member of the State Board of Education)\s*$", text[a:])
    sec = text[a:a + b.start()] if b else text[a:]
    streams = []
    for page in sec.split("\f"):
        lines = page.split("\n")
        cuts = [m.start() for ln in lines for m in re.finditer(r"District \d+", ln) if m.start() > 30]
        if cuts:
            c = min(cuts)
            streams.append([ln[:c] for ln in lines])
            streams.append([ln[c:] for ln in lines])
        else:
            streams.append(lines)
    num = r"\d[\d,]*"
    rows = []
    for lines in streams:
        dist, head = None, []
        for ln in lines:
            m = re.match(r"^\s*District (\d+)\b", ln)
            if m:
                dist, head, cand = m.group(1), [], None
                continue
            if dist is None or not ln.strip():
                continue
            dm = re.match(rf"^\s*([A-Za-z][A-Za-z. ]*?)\s+((?:{num}\s*)+)$", ln.rstrip())
            if dm:
                if head:
                    toks = [t for t in re.finditer(r"\S+(?: \S+)*", head[-1]) if t.group(0) != "County"]
                    cand = [[t.group(0)] for t in toks]
                    for h in head[:-1]:
                        for t in re.finditer(r"\S+(?: \S+)*", h):
                            k = min(range(len(toks)), key=lambda e: abs(toks[e].end() - t.end()))
                            cand[k].insert(0, t.group(0))
                    cand = [re.sub(r"\s+", " ", " ".join(c)).upper() for c in cand]
                    head = []
                cn = dm.group(1).strip()
                if cn.upper() == "TOTAL" or cand is None:
                    continue
                vals = [int(v.replace(",", "")) for v in re.findall(num, dm.group(2))]
                if len(vals) != len(cand):
                    raise ValueError(f"NE {year} LD{dist}: {cand} {ln}")
                for c, v in zip(cand, vals):
                    wi = "WRITE" in c or "SCATTER" in c
                    rows.append((fips[re.sub(r"[^a-z]", "", cn.lower())], cn.upper(), "COUNTY FLOATING", "SLDU", dist, "WRITE-IN" if wi else c, "", wi, "TOTAL", v))
            elif not re.search(r"Page \d+", ln):
                head.append(ln)
    if year == 2012:
        rows += _nebraska_house_2012(text, fips)
    df = pd.DataFrame(rows, columns=COLS).groupby(COLS[:-1], as_index=False)["votes"].sum()
    print("NE", year, len(df), df.groupby("office")["votes"].sum().to_dict(), "districts", df["district"].nunique(), "counties", df["county"].nunique())
    write("NE", year, df, variant="official")


OR_PARTY = {"D": "DEMOCRAT", "R": "REPUBLICAN", "L": "LIBERTARIAN", "C": "CONSTITUTION", "PG": "PACIFIC GREEN", "P": "PROGRESSIVE",
            "I": "INDEPENDENT", "WF": "WORKING FAMILIES", "NAV": "NONAFFILIATED", "AE": "AMERICANS ELECT"}


def oregon_by_county(year: int, save: bool = True):
    """Secretary of State official abstract of votes (sos.oregon.gov; State Archives records 6873690 for 2012,
    6873735 for 2014) → raw/official/or/{year}.pdf, read with pdftotext -layout. Under a "State Senator" /
    "State Representative" heading, blocks "12th District": a line of surnames ("**Krieger" = elected; "Misc"
    last), a line "County  Wayne (R) …", one line per county, "Total". A fusion tag "(D,WF)" counts for its
    first party; Misc is write-in. Each county figure is a COUNTY FLOATING line; the county precinct abstracts
    are mostly scanned images."""
    import subprocess
    fips = county_fips("OR")
    pdf = RAW / "official" / "or" / f"{year}.pdf"
    txt = pdf.with_suffix(".txt")
    if not txt.exists():
        subprocess.run(["pdftotext", "-layout", str(pdf), str(txt)], check=True)
    num = r"\d[\d,]*"
    rows, office, dist, sur, cand = [], None, None, None, None
    for ln in txt.read_text().replace("\f", "\n").split("\n"):
        t = ln.strip()
        if t in ("State Senator", "State Representative", "US Representative"):
            office = {"State Senator": "SLDU", "State Representative": "SLDL", "US Representative": "USH"}[t]
            continue
        if t == "US Senator":  # added 2026-12-20: one statewide block, no district line
            office, dist, sur, cand = "USS", "", None, None
            continue
        if re.match(r"^(Judge|Representative in Congress|US |United States|Governor|Secretary|State Treasurer|Attorney General|Commissioner|Superintendent|Measure|District Attorney)", t):
            office = None
            continue
        if office is None:
            continue
        m = re.match(r"^(\d+)(?:st|nd|rd|th) District\b", t)
        if m:
            dist, sur, cand = (None if "Position" in t else m.group(1)), None, None
            continue
        if dist is None or not t:
            continue
        if t.startswith("County"):
            parts = re.findall(r"(.+?)\s*\(([A-Z,]+)\)", t[len("County"):])
            if len(sur) - 1 != len(parts):  # two surnames set one space apart
                one = []
                for w in " ".join(sur[:-1]).split():
                    if one and re.fullmatch(r"(?i)jr\.?|sr\.?|i+|iv", w):
                        one[-1] += " " + w
                    else:
                        one.append(w)
                sur = one + ["MISC"]
            cand = [(f"{p[0].strip()} {s_.lstrip('*')}".upper(), OR_PARTY.get(p[1].split(",")[0], p[1])) for s_, p in zip(sur, parts)] + [("WRITE-IN", "")]
            if len(cand) != len(sur):
                raise ValueError(f"OR {year} {office} {dist}: {sur} {t}")
            continue
        dm = re.match(rf"^([A-Za-z][A-Za-z. ]*?)\s+((?:{num}\s*)+)$", t)
        if dm and cand:
            cn = dm.group(1).strip()
            if cn == "Total":
                continue
            vals = [int(v.replace(",", "")) for v in re.findall(num, dm.group(2))]
            if len(vals) != len(cand):
                raise ValueError(f"OR {year} {office} {dist}: {ln}")
            for (c, pty), v in zip(cand, vals):
                rows.append((fips[re.sub(r"[^a-z]", "", cn.lower())], cn.upper(), "COUNTY FLOATING", office, dist, c, pty, c == "WRITE-IN", "TOTAL", v))
        elif sur is None and not re.search(r"\d", t):
            sur = re.split(r"\s{2,}", t)
            if sur[-1].lower().startswith("misc"):
                sur = sur[:-1]
            sur = sur + ["MISC"]
    df = pd.DataFrame(rows, columns=COLS).groupby(COLS[:-1], as_index=False)["votes"].sum()
    if save:
        print("OR", year, len(df), df.groupby("office")["votes"].sum().to_dict(), "districts", df.groupby("office")["district"].nunique().to_dict(), "counties", df["county"].nunique())
    if save:
        write("OR", year, df, variant="official")
    return df


def new_york_by_county(year: int, save: bool = True):
    """State Board of Elections certified returns by county (elections.ny.gov): 2012 senate.pdf / assembly.pdf
    (read with pdftotext -layout), 2014 senate.xlsx / assembly.xlsx → raw/official/ny/{year}/. Per district: a
    line of first names, a line "County  surname … Blank Void Scattering Subtotal Total", a line of party
    labels (one column per ballot line: fusion candidates appear once per party), then "Part of Suffolk" rows and
    a RECAP. Fusion lines are summed under the candidate's major party (as in the site's results); Scattering is
    write-in; Blank and Void are dropped. Each county figure is a COUNTY FLOATING line."""
    import subprocess
    fips = county_fips("NY")
    base = RAW / "official" / "ny" / str(year)
    blocks = []  # (office, district, [names], [parties], [(county, [values])])

    def cells_text(path: Path) -> list[list[str]]:
        txt = path.with_suffix(".txt")
        if not txt.exists():
            subprocess.run(["pdftotext", "-layout", str(path), str(txt)], check=True)
        return [re.split(r"\s{2,}", ln.strip()) if ln.strip() else [] for ln in txt.read_text().replace("\f", "\n").split("\n")]

    def cells_xlsx(path: Path) -> list[list[str]]:
        d = pd.read_excel(path, header=None, dtype=str)
        out = []
        for r in d.itertuples(index=False):
            v = ["" if pd.isna(x) else str(x).strip() for x in r]
            while v and not v[-1]:
                v.pop()
            out.append(v)  # keeps column positions: an empty vote cell is 0
        return out

    # congress.pdf / congress.xlsx (USCongress12Final12312012.pdf, 2014Congress.xlsx via Wayback) added 2026-12-20
    for f, office in (("senate", "SLDU"), ("assembly", "SLDL"), ("congress", "USH")):
        lines = cells_text(base / f"{f}.pdf") if year == 2012 else cells_xlsx(base / f"{f}.xlsx")
        i = 0
        while i < len(lines):
            m = re.match(r"^(\d+)(?:st|nd|rd|th)\s+(?:SENATE|ASSEMBLY|CONGRESSIONAL) DISTRICT", " ".join(lines[i]))
            if not m:
                i += 1
                continue
            dist = m.group(1)
            j = i + 1
            while j < len(lines) and (len(lines[j]) < 2 or lines[j][0] != "County"):  # a stray lone "County" line
                j += 1
            first = [x for x in lines[j - 1] if x not in ("", "BVS")]
            sur = [x for x in lines[j][1:] if x]
            party = [x for x in lines[j + 1] if x]
            n = len(party)
            if sur[n:n + 3] != ["Blank", "Void", "Scattering"]:
                raise ValueError(f"NY {year} {office} {dist}: {sur} {party}")
            first = first if len(first) == n else [""] * n
            names = [re.sub(r"\s+", " ", f"{a} {b}").strip().upper() for a, b in zip(first, sur[:n])]
            rows_ = []
            k = j + 2
            while k < len(lines) and not (lines[k] and lines[k][0] == "RECAP"):
                c = lines[k]
                if c and c[0] and c[0] != "Total" and re.search(r"\d", " ".join(c[1:])):
                    vals = [int(float(v.replace(",", "") or 0)) for v in c[1:]]
                    rows_.append((c[0], vals))
                k += 1
            blocks.append((office, dist, names, party, rows_))
            i = k
    major = {"DEM": "DEMOCRAT", "REP": "REPUBLICAN"}
    rows = []
    for office, dist, names, party, rows_ in blocks:
        n = len(names)
        main = {}
        for nm, pty in zip(names, party):
            head_ = re.split(r"[/+ ]", pty)[0]  # fusion labels "REP/TRP" (2012), "REP + TRP" (2014)
            if head_ in major:
                main.setdefault(nm, major[head_])
        for county, vals in rows_:
            if len(vals) == n + 4 and vals[n] + vals[n + 1] == vals[n + 2]:
                vals = vals[:n + 1] + [0] + vals[n + 1:]  # an empty Void cell in the PDF (NY-7 2012, New York County)
            if len(vals) != n + 5:
                raise ValueError(f"NY {year} {office} {dist}: {county} {vals}")
            cn = re.sub(r"^Part of\s+", "", county).rstrip("*").strip()
            fp = fips[re.sub(r"[^a-z]", "", cn.lower())]
            for nm, pty, v in zip(names, party, vals[:n]):
                rows.append((fp, cn.upper(), "COUNTY FLOATING", office, dist, nm, main.get(nm, pty), False, "TOTAL", v))
            rows.append((fp, cn.upper(), "COUNTY FLOATING", office, dist, "WRITE-IN", "", True, "TOTAL", vals[n + 2]))
    df = pd.DataFrame(rows, columns=COLS).groupby(COLS[:-1], as_index=False)["votes"].sum()
    if save:
        print("NY", year, len(df), df.groupby("office")["votes"].sum().to_dict(), "districts", df.groupby("office")["district"].nunique().to_dict(), "counties", df["county"].nunique())
    if save:
        write("NY", year, df, variant="official")
    return df


def colorado(year: int) -> None:
    """Secretary of State precinct-level results (sos.state.co.us/pubs/elections/Results/{year}/
    2012GeneralPrecinctLevelResults.xlsx, 2014GeneralPrecinctResults.xlsx; the live files are gone, Wayback copies)
    → raw/official/co/{year}.xlsx. Long form: County, Precinct (10 digits: CD, SD, HD, county, then the county's
    3-digit precinct number, which the 2024 layer names), Office ("State Senate - District 19", "State
    Representative - District 1"), Candidate, Party ("Democratic Party"), Candidate Votes. A county "Provisional"
    row enters as COUNTY FLOATING."""
    fips = county_fips("CO")
    d = pd.read_excel(RAW / "official" / "co" / f"{year}.xlsx", dtype=str).fillna("")
    d = d[d["Office/Issue/Judgeship"].map(lambda t: bool(re.match(r"State (Senate|Representative) - District \d+", t) or statewide_contest(t)))]  # president, House, Senate, governor added 2026-12-20
    rows = []
    for cn, pc, off, cand, pty, v in zip(d["County"], d["Precinct"], d["Office/Issue/Judgeship"], d["Candidate"], d["Party"], d["Candidate Votes"]):
        m = re.match(r"State (Senate|Representative) - District (\d+)", off)
        pc = pc.strip()
        prec = pc[-3:] if re.fullmatch(r"\d{10}", pc) else "COUNTY FLOATING"
        wi = "write" in cand.lower()
        party = re.sub(r"\s*Party$", "", pty.strip()).upper()
        oc = statewide_contest(off) if not m else ("SLDU" if m.group(1) == "Senate" else "SLDL", m.group(2))
        rows.append((fips[re.sub(r"[^a-z]", "", cn.lower())], cn.upper(), prec, *oc,
                     "WRITE-IN" if wi else re.sub(r"\s+", " ", cand).strip().upper(), "" if wi else {"DEMOCRATIC": "DEMOCRAT"}.get(party, party), wi, "TOTAL", int(float(v or 0))))
    df = pd.DataFrame(rows, columns=COLS).groupby(COLS[:-1], as_index=False)["votes"].sum()
    print("CO", year, len(df), df.groupby("office")["votes"].sum().to_dict(), "districts", df.groupby("office")["district"].nunique().to_dict(), "floating", (df.precinct == "COUNTY FLOATING").sum())
    write("CO", year, df, variant="official")


def florida_dos(year: int) -> None:
    """Division of Elections precinct-level results (dos.fl.gov/media/697204/precinctlevelelectionresults2012gen.zip,
    …/697201/…2014gen.zip) → raw/official/fl/{year}/ one tab-separated txt per county, no header: county code, county
    name, election no., date, name, precinct id, precinct name, 4 registration counts, contest ("State
    Representative"), district (" District 20"), contest code, candidate (or WriteinVotes/OverVotes/UnderVotes),
    party, voter id, candidate no., votes. The precinct id is the number the 2024 layer names; absentee/early/
    provisional pseudo-precincts are spread in their county by the builder. Unopposed races are not on the ballot."""
    import glob
    fips = county_fips("FL")
    rows = []
    for f in sorted(glob.glob(str(RAW / "official" / "fl" / str(year) / "*.txt"))):
        with open(f, encoding="latin-1") as fh:
            for ln in fh:
                x = ln.rstrip("\r\n").split("\t")
                contest = x[11].strip().title() if len(x) >= 19 else ""
                pm = re.fullmatch(r"(House|Senate) (\d+)", contest)  # Polk 2014 names its contests "House 39", "Senate 14"
                if pm:
                    contest, x[12] = ("State Senator" if pm.group(1) == "Senate" else "State Representative"), pm.group(2)
                sw = statewide_contest(contest) if contest not in ("State Senator", "State Representative") else None  # added 2026-12-20
                if contest not in ("State Senator", "State Representative") and not sw:
                    continue
                cand = x[14].strip()
                if cand.replace(" ", "").lower() in ("overvotes", "undervotes", "timesovervoted", "timesblankvoted"):
                    continue
                wi = cand.replace(" ", "").lower() == "writeinvotes"
                party = x[15].strip()
                rows.append((fips[re.sub(r"[^a-z]", "", x[1].lower())], x[1].strip().upper(), x[5].strip(), sw[0] if sw else "SLDU" if contest == "State Senator" else "SLDL",
                             (sw[1] or (re.search(r"(\d+)", x[12]).group(1) if sw[0] == "USH" else "")) if sw else re.search(r"(\d+)", x[12]).group(1), "WRITE-IN" if wi else re.sub(r"\s+", " ", cand).upper(),
                             "" if wi else {"DEM": "DEMOCRAT", "REP": "REPUBLICAN", "NPA": "INDEPENDENT", "LPF": "LIBERTARIAN", "GRE": "GREEN"}.get(party, party), wi, "TOTAL", int(x[18] or 0)))
    df = pd.DataFrame(rows, columns=COLS).groupby(COLS[:-1], as_index=False)["votes"].sum()
    print("FL", year, len(df), df.groupby("office")["votes"].sum().to_dict(), "districts", df.groupby("office")["district"].nunique().to_dict(), "counties", df["county"].nunique())
    write("FL", year, df, variant="official")


def hawaii(year: int) -> None:
    """Office of Elections media file (files.hawaii.gov/elections/files/results/{year}/general/media.txt) →
    raw/official/hi/{year}_media.txt. One row per precinct ("01-01" = House district - precinct, the 2024 layer's
    naming), contest ("State Senator, Dist 4"), choice ("(D) SOLOMON, Malama", party code), and absentee + early +
    election-day votes. County from the 2011 House district (1–7 Hawaii, 8–13 Maui, 14–16 Kauai, 17–51 Honolulu).
    Seats decided at the primary are not on the general ballot."""
    d = pd.read_csv(RAW / "official" / "hi" / f"{year}_media.txt", dtype=str).fillna("")
    d = d[d["Contest_title"].map(lambda t: bool(re.match(r"State (Senator|Representative), Dist", t) or statewide_contest(t)))]  # president, House, Senate, governor added 2026-12-20
    county = lambda hd: "15001" if hd <= 7 else "15009" if hd <= 13 else "15007" if hd <= 16 else "15003"  # noqa: E731
    cname = {"15001": "HAWAII", "15009": "MAUI", "15007": "KAUAI", "15003": "HONOLULU"}
    rows = []
    for r in d.itertuples(index=False):
        m = re.match(r"State (Senator|Representative), Dist\w*\.?\s*(\d+)", r.Contest_title)
        if not re.match(r"\d", r.Precinct_Name):
            continue  # "Overseas 1": president-only ballots, placed in no district (left out)
        c = county(int(r.Precinct_Name.split("-")[0]))
        name = re.sub(r"^\([A-Z]+\)\s*", "", r.Candidate_name).strip()
        last, _, first = name.partition(",")
        v = sum(int(x or 0) for x in (r.Absentee_votes, r.Early_votes, r.Election_Votes))
        if m:
            oc = ("SLDU" if m.group(1) == "Senator" else "SLDL", m.group(2))
        else:
            oc = statewide_contest(r.Contest_title)
            if oc[0] == "USH" and not oc[1]:  # 2014: "U.S. Representative, Dist I"
                oc = ("USH", {"I": "1", "II": "2"}[re.search(r"Dist\w*\.?\s*([IV]+)", r.Contest_title).group(1)])
        rows.append((c, cname[c], r.Precinct_Name, *oc, f"{first.strip()} {last.strip()}".strip().upper(),
                     {"DEM": "DEMOCRAT", "REP": "REPUBLICAN", "GRE": "GREEN", "LIB": "LIBERTARIAN"}.get(r.Choice_party, r.Choice_party), False, "TOTAL", v))
    df = pd.DataFrame(rows, columns=COLS).groupby(COLS[:-1], as_index=False)["votes"].sum()
    print("HI", year, len(df), df.groupby("office")["votes"].sum().to_dict(), "districts", df.groupby("office")["district"].nunique().to_dict())
    write("HI", year, df, variant="official")


def delaware(year: int) -> None:
    """Department of Elections "Statewide Results By Election District" (elections.delaware.gov/elections/
    resultsarchive/elect12/elect12_general/data/stwres.txt; elect14/elect14_General/…) → raw/official/de/
    {year}_stwres.txt. Semicolon text in blocks: the contest ("STATE SENATOR DISTRICT 1;"), a row of candidates
    ("MCDOWELL H", three columns each), their parties, an MC;ABS;TOTAL row, then "ED-RD;Total;mc;abs;total;…" rows
    and an "RD Tot" row. A Senate district comes as one block per representative district. The unit is written RD-ED;
    the county is the 2012 shapes' for that ED, else the county most of its RD lies in. State note:
    2012 SD 19 votes shown for Bodenweiser are Pettyjohn's (he replaced him on the ballot)."""
    from collections import Counter
    # The 2022 plan moved whole districts between counties (RD 4: Wilmington, now Sussex), so the 2012 and 2014 county is
    # the one the 2012 precinct shapes lie in, not the 2024 layer's (2026-12-20).
    sys.path.insert(0, str(ROOT / "scripts" / "precincts"))
    import build_results_medsl as M
    import build_results_vest as V
    shp = V.load_old("DE", year)
    ed12 = dict(zip(shp["NAME"], M.county_of(shp, "DE")))
    rd12: dict[str, Counter] = {}
    for nm, c in ed12.items():
        rd12.setdefault(nm.split("-")[0], Counter())[c] += 1
    cname = {"10001": "KENT", "10003": "NEW CASTLE", "10005": "SUSSEX"}
    pw = {"DEMOCRATIC": "DEMOCRAT", "REPUBLICAN": "REPUBLICAN", "LIBERTARIN": "LIBERTARIAN", "LIBERTARIAN": "LIBERTARIAN", "IND OF DEL": "INDEPENDENT PARTY OF DELAWARE",
          "GREEN": "GREEN", "WORKING FAM": "WORKING FAMILIES", "NON PARTISAN": "NONPARTISAN"}
    lines = [[c.strip() for c in ln.split(";")] for ln in (RAW / "official" / "de" / f"{year}_stwres.txt").read_text(encoding="latin-1").splitlines()]
    rows = []
    i = 0
    while i < len(lines):
        m = re.fullmatch(r"STATE (SENATOR|REPRESENTATIVE) DISTRICT (\d+)", lines[i][0])
        # statewide contests: one block per representative district (2026-12-20, the MGGG pass)
        sw = {"PRESIDENT": "PRES", "UNITED STATES SENATOR": "USS", "GOVERNOR": "GOV", "REPRESENTATIVE IN CONGRESS": "USH"}.get(lines[i][0])
        if not m and not sw:
            i += 1
            continue
        office, dist = (sw, "1" if sw == "USH" else "") if sw else (("SLDU" if m.group(1) == "SENATOR" else "SLDL"), m.group(2))
        h = next(k for k in range(i + 1, i + 6) if lines[k][0] == "District")
        cands = [(k, lines[h][k]) for k in range(2, len(lines[h])) if lines[h][k]]
        party = lines[h + 1]
        k = h + 3
        while k < len(lines) and re.fullmatch(r"\d+-\d+", lines[k][0]):
            e_, r_ = lines[k][0].split("-")
            pre = f"{int(r_):02d}-{int(e_):02d}"  # RD-ED
            c = ed12.get(pre) or rd12[f"{int(r_):02d}"].most_common(1)[0][0]
            for col, nm in cands:
                if nm.upper() in ("BLANK", "WRITE-IN", "WRITE IN"):
                    continue
                v = lines[k][col + 2].replace(" ", "")
                pt = party[col].strip().upper() if col < len(party) else ""
                if year == 2012 and office == "SLDU" and dist == "19" and nm.upper().startswith("BODENWEISER"):
                    nm = "PETTYJOHN B"
                rows.append((c, cname[c], pre, office, dist, re.sub(r"\s+", " ", nm).upper(), pw.get(pt, pt), False, "TOTAL", int(v or 0)))
            k += 1
        i = k
    df = pd.DataFrame(rows, columns=COLS).groupby(COLS[:-1], as_index=False)["votes"].sum()
    print("DE", year, len(df), df.groupby("office")["votes"].sum().to_dict(), "districts", df.groupby("office")["district"].nunique().to_dict())
    write("DE", year, df, variant="official")


def _ak_county(rows: list[tuple], year: int) -> list[tuple]:
    """Alaska precincts carry no borough. Each precinct ("01-446 Aurora") is placed by the borough helper
    (scripts/project2012/build-alaska-boroughs.py: its name in the 2024 layer, the hand list, then the year's own
    House district), which stops on a precinct it cannot place (2026-12-30: the 3-digit number used before is
    numbered within a district and renumbered with each plan, and had put Anchorage precincts in Skagway, Juneau,
    Haines and Southeast Fairbanks); a district's absentee/early/question lines take the boroughs of that district's
    precincts, divided by their votes."""
    import importlib.util
    spec = importlib.util.spec_from_file_location("ak_boroughs", ROOT / "scripts" / "project2012" / "build-alaska-boroughs.py")
    A = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(A)
    _, borough_names = A.borough_index()
    hand = {k.lower(): k for k in {**A.PLACED, **A.PLACED_YEAR.get(year, {})}}
    keys = {}
    for r in rows:
        m = re.match(r"(\d+)-(\d+)\s+(.*)", r[2])
        if m:
            keys[r[2]] = f"{int(m.group(1)):02d}-{m.group(2)} {hand.get(m.group(3).strip().lower(), m.group(3).strip())}"
    placed = A.place(year, sorted(set(keys.values())), borough_names)
    rows_placed = {k: placed[v][0] for k, v in keys.items()}
    return _ak_spread(rows, rows_placed)


def _ak_spread(rows: list[tuple], placed: dict) -> list[tuple]:
    """Rows with their precinct's borough; a district's own lines divided among its precincts' boroughs."""
    from collections import Counter, defaultdict
    hd = defaultdict(Counter)
    got = []
    for r in rows:
        m = re.match(r"(\d+)-(\d+)\s+(.*)", r[2])
        c = placed.get(r[2]) if m else None
        got.append(c)
        if c and m:
            hd[int(m.group(1))][c] += r[-1]
    out = []
    for r, c in zip(rows, got):
        m = re.match(r"(?i)(?:District )?(\d+)", r[2])
        d = int(m.group(1))
        # The House district is the "jurisdiction", so the builder spreads its absentee, early and question lines over
        # that district's own precincts; a district in several boroughs has the lines divided by its votes in each.
        if c is None and re.match(r"(?i)District", r[2]) and len(hd[d]) > 1:
            tot = sum(hd[d].values())
            left = r[-1]
            for k, (b, w) in enumerate(hd[d].most_common()):
                v = left if k == len(hd[d]) - 1 else min(left, round(r[-1] * w / tot))
                left -= v
                if v:
                    out.append((b, f"HD {d}", *r[2:-1], v))
            continue
        out.append((c or hd[d].most_common(1)[0][0], f"HD {d}", *r[2:]))
    return out


def alaska_2014() -> None:
    """Division of Elections precinct results (elections.alaska.gov/results/14GENR/data/results-precinct.txt) →
    raw/official/ak/2014_results-precinct.txt: "precinct", "contest" ("SENATE DISTRICT A", "HOUSE DISTRICT 1 "),
    "candidate/statistic", party, "Total", votes. Statistic rows dropped. Each House district has "District N -
    Absentee / Early Voting / Question" lines, spread by the builder in their borough."""
    rows = []
    with open(RAW / "official" / "ak" / "2014_results-precinct.txt", encoding="latin-1") as fh:
        for ln in fh:
            # not csv.reader: one name carries a stray backslash-quote ("Talerico, David M. \\"")
            x = re.match(r'^"(.*?)"\s*,"(.*?)"\s*,"(.*)"\s*,"(\w*)"\s*,"\w+"\s*,(\d+)', ln)
            if not x:
                continue
            pre, contest, cand, party, v = (g.strip() for g in x.groups())
            cand = cand.replace("\\", "").replace('"', "").strip()
            m = re.fullmatch(r"(SENATE|HOUSE) DISTRICT (\w+)", contest)
            sw = None if m else statewide_contest(contest)  # House, Senate, governor: 2026-12-20
            if (not m and not sw) or cand.startswith(("Number of", "Registered", "Times ")):
                continue
            wi = "write" in cand.lower()
            last, _, first = cand.partition(",")
            rows.append(("", "", pre, *(sw or ("SLDU" if m.group(1) == "SENATE" else "SLDL", m.group(2))), "WRITE-IN" if wi else f"{first.strip()} {last.strip()}".strip().upper(),
                         "" if wi else {"DEM": "DEMOCRAT", "REP": "REPUBLICAN", "LIB": "LIBERTARIAN", "NA": "NONPARTISAN", "NP": "NONPARTISAN"}.get(party, party), wi, "TOTAL", int(v or 0)))
    df = pd.DataFrame(_ak_county(rows, 2014), columns=COLS).groupby(COLS[:-1], as_index=False)["votes"].sum()
    print("AK 2014", len(df), df.groupby("office")["votes"].sum().to_dict(), "districts", df.groupby("office")["district"].nunique().to_dict(), "boroughs", df["county"].nunique())
    write("AK", 2014, df, variant="official")


def north_carolina(year: int) -> None:
    """State Board of Elections precinct results (dl.ncsbe.gov/ENRS/2012_11_06/results_pct_20121106.zip,
    …/2014_11_04/results_pct_20141104.zip) → raw/official/nc/{year}.zip. 2012 quoted CSV (county, precinct
    "01_PATTERSON", contest, choice, party, …, total votes); 2014 tab-separated (County, Precinct "064", Contest
    Name, Choice, Choice Party, …, Total Votes). Contests "NC STATE SENATE DISTRICT 24", "NC HOUSE OF
    REPRESENTATIVES DISTRICT 001". The precinct code (before "_") is the 2024 layer's name; ABSENTEE / ONE STOP /
    PROVISIONAL / TRANSFER / CURBSIDE pools are spread in the county by the builder."""
    import io
    import zipfile
    if year == 2020:
        return north_carolina_sorted(year)
    fips = county_fips("NC")
    z = zipfile.ZipFile(RAW / "official" / "nc" / f"{year}.zip")
    raw = z.read(z.namelist()[0]).decode("latin-1")
    d = pd.read_csv(io.StringIO(raw), sep="," if year == 2012 else "\t", dtype=str, na_filter=False)
    d.columns = [c.strip().lower() for c in d.columns]
    cn, pc, ct, ch, pt, tv = (("county", "precinct", "contest", "choice", "party", "total votes") if year == 2012 else
                              ("county", "precinct", "contest name", "choice", "choice party", "total votes"))
    nc_sw = lambda t: statewide_contest(re.sub(r"^NC ", "", t))  # noqa: E731  ("US SENATE", "NC GOVERNOR", "US HOUSE OF REPRESENTATIVES DISTRICT 07"): statewide added 2026-12-20
    d = d[d[ct].str.match(r"NC (STATE SENATE|HOUSE OF REPRESENTATIVES) DISTRICT \d+") | d[ct].map(lambda t: bool(nc_sw(t)))]
    rows = []
    for c, p_, con, cand, party, v in zip(d[cn], d[pc], d[ct], d[ch], d[pt], d[tv]):
        m = re.match(r"NC (STATE SENATE|HOUSE OF REPRESENTATIVES) DISTRICT (\d+)", con)
        wi = "write" in cand.lower()
        rows.append((fips[re.sub(r"[^a-z]", "", c.lower())], c.upper(), p_.split("_")[0].strip(), *(nc_sw(con) if not m else ("SLDU" if m.group(1) == "STATE SENATE" else "SLDL", str(int(m.group(2))))),
                     "WRITE-IN" if wi else re.sub(r"\s+", " ", cand).strip().upper(), "" if wi else {"DEM": "DEMOCRAT", "REP": "REPUBLICAN", "LIB": "LIBERTARIAN", "UNA": "UNAFFILIATED"}.get(party.strip(), party.strip()),
                     wi, "TOTAL", int(float(v or 0))))
    df = pd.DataFrame(rows, columns=COLS).groupby(COLS[:-1], as_index=False)["votes"].sum()
    print("NC", year, len(df), df.groupby("office")["votes"].sum().to_dict(), "districts", df.groupby("office")["district"].nunique().to_dict())
    write("NC", year, df, variant="official")


def north_carolina_sorted(year: int) -> None:
    """State Board of Elections precinct-sorted results, one file a county (dl.ncsbe.gov/ENRS/2020_11_03/
    results_precinct_sort/{COUNTY}_PRECINCT_SORT.txt) → raw/official/nc/{year}_precinct_sort/. Every vote, early and
    mail included, is filed under the voter's own precinct (G.S. 163-132.5G); the Board adds a little statistical
    noise to protect ballot secrecy, so a statewide sum is within a few hundred votes of the canvass, not equal to it.
    Tab-separated: county, result_type_lbl (STD a candidate, WRI a write-in, UVT / OVT under and over votes, left
    out), contest_title, precinct_code, candidate_name, candidate_party_lbl, vote_ct (one row a voting method)."""
    fips = county_fips("NC")
    nc_sw = lambda t: statewide_contest(re.sub(r"^NC ", "", t))  # noqa: E731
    parts = []
    for f in sorted((RAW / "official" / "nc" / f"{year}_precinct_sort").glob("*_PRECINCT_SORT.txt")):
        d = pd.read_csv(f, sep="\t", dtype=str, na_filter=False, encoding="latin-1")
        d = d[d["result_type_lbl"].isin(["STD", "WRI"])]
        parts.append(d[d["contest_title"].str.match(r"NC (STATE SENATE|HOUSE OF REPRESENTATIVES) DISTRICT \d+") | d["contest_title"].map(lambda t: bool(nc_sw(t)))])
    d = pd.concat(parts)
    rows = []
    for c, p_, con, cand, party, kind, v in zip(d["county"], d["precinct_code"], d["contest_title"], d["candidate_name"], d["candidate_party_lbl"], d["result_type_lbl"], d["vote_ct"]):
        m = re.match(r"NC (STATE SENATE|HOUSE OF REPRESENTATIVES) DISTRICT (\d+)", con)
        wi = kind == "WRI" or "write" in cand.lower()
        rows.append((fips[re.sub(r"[^a-z]", "", c.lower())], c.upper(), p_.strip(), *(nc_sw(con) if not m else ("SLDU" if m.group(1) == "STATE SENATE" else "SLDL", str(int(m.group(2))))),
                     "WRITE-IN" if wi else re.sub(r"\s+", " ", cand).strip().upper(), "" if wi else {"DEM": "DEMOCRAT", "REP": "REPUBLICAN", "LIB": "LIBERTARIAN", "UNA": "UNAFFILIATED", "GRE": "GREEN", "CST": "CONSTITUTION"}.get(party.strip(), party.strip()),
                     wi, "TOTAL", int(float(v or 0))))
    df = pd.DataFrame(rows, columns=COLS).groupby(COLS[:-1], as_index=False)["votes"].sum()
    print("NC", year, len(df), df.groupby("office")["votes"].sum().to_dict(), "districts", df.groupby("office")["district"].nunique().to_dict())
    write("NC", year, df, variant="official")


def open_files_2020(st: str) -> None:
    """2020 general, the statewide precinct files four states post in the open (fetched 2026-12-26), each kept under
    raw/official/{st}/2020/. Written for president by legislative district from that year's own precincts
    (scripts/build-state-leg-pres-own-precincts.py), which needs president and the legislature in one table.
    MN  electionresultsfiles.sos.mn.gov/20201103/allracesbyprecinct.txt: semicolon text, county number (1 to 87 in
        name order), precinct number, office title, district, candidate, party (DFL), votes.
    WA  results.vote.wa.gov/results/20201103/export/20201103_allstateprecincts.csv: Race, CountyCode, Candidate,
        PrecinctName, PrecinctCode (-1 a county total, left out), Votes. No party column: the two major tickets are
        named; other parties are not needed for the sums.
    CA  statewidedatabase.org/pub/data/G20/state/state_g20_sov_data_by_g20_srprec.zip (the Legislature's Statewide
        Database): one row per consolidated precinct with its Assembly and Senate district and votes by contest and
        party in columns (PRSDEM01, ASSREP01, SENDEM02).
    AK  elections.alaska.gov/results/20GENR/resultsbyprecinct.txt: precinct ("01-446 Aurora", "District 1 - Absentee"),
        contest, candidate, party, votes; statistic rows left out."""
    import io
    import zipfile
    folder = RAW / "official" / st.lower() / "2020"
    rows = []
    if st == "MN":
        for line in open(folder / "allracesbyprecinct.txt", encoding="latin-1"):
            f = line.rstrip("\r\n").split(";")
            title = f[4]
            m = re.match(r"State (Senator|Representative) District (\w+)", title)
            office = ("SLDU" if m.group(1) == "Senator" else "SLDL", m.group(2).lstrip("0")) if m else ("PRES", "") if title.startswith("U.S. President") else None
            if not office:
                continue
            wi = f[10] == "WI"
            rows.append((f"27{2 * int(f[1]) - 1:03d}", f[1], f[2], *office, "WRITE-IN" if wi else f[7].upper(), "" if wi else {"DFL": "DEMOCRAT", "R": "REPUBLICAN"}.get(f[10], f[10]), wi, "TOTAL", int(f[13] or 0)))
    elif st == "WA":
        d = pd.read_csv(folder / "20201103_allstateprecincts.csv", dtype=str, na_filter=False)
        d = d[d["PrecinctCode"] != "-1"]
        for race, c, cand, code, v in zip(d["Race"], d["CountyCode"], d["Candidate"], d["PrecinctCode"], d["Votes"]):
            m = re.match(r"LEGISLATIVE DISTRICT (\d+) - (State Senator|State Representative|Representative)", race)
            office = ("SLDU" if m.group(2) == "State Senator" else "SLDL", m.group(1)) if m else ("PRES", "") if race.startswith("President") else None
            if not office:
                continue
            wi = "WRITE-IN" in cand.upper()
            party = "DEMOCRAT" if cand.startswith("Joseph R. Biden") else "REPUBLICAN" if cand.startswith("Donald J. Trump") else "OTHER" if office[0] == "PRES" else ""
            rows.append((c, c, code, *office, "WRITE-IN" if wi else cand.upper(), "" if wi else party, wi, "TOTAL", int(float(v or 0))))
    elif st == "CA":
        z = zipfile.ZipFile(folder / "state_g20_sov_data_by_g20_srprec.zip")
        d = pd.read_csv(io.BytesIO(z.read(z.namelist()[0])), dtype=str, na_filter=False)
        cols = [(c, {"PRS": "PRES", "ASS": "SLDL", "SEN": "SLDU"}[c[:3]], c[3:6]) for c in d.columns if re.match(r"(PRS|ASS|SEN)[A-Z]{3}\d\d$", c)]
        for r in d.to_dict("records"):
            for c, office, party in cols:
                v = int(float(r[c] or 0))
                if v:
                    dist = "" if office == "PRES" else str(int(float(r["ADDIST" if office == "SLDL" else "SDDIST"])))
                    rows.append((f"06{int(r['FIPS']) % 1000:03d}", r["COUNTY"], r["SRPREC_KEY"], office, dist, c, {"DEM": "DEMOCRAT", "REP": "REPUBLICAN"}.get(party, party), False, "TOTAL", v))
    elif st == "AK":
        for line in open(folder / "resultsbyprecinct.txt", encoding="latin-1"):
            f = [x.strip().strip('"').strip() for x in re.split(r'"?"?,"?"?(?=[^ ])', line.strip().rstrip(","))]
            if len(f) < 8:
                continue
            prec, contest, cand, party, v = f[0], f[1].upper(), f[4], f[5], f[-1]
            m = re.match(r"(SENATE|HOUSE) DISTRICT (\w+)", contest)
            office = ("SLDU" if m.group(1) == "SENATE" else "SLDL", m.group(2)) if m else ("PRES", "") if contest.startswith("U.S. PRESIDENT") else None
            if not office or party == "NP" or cand in ("Registered Voters", "Times Counted", "Number of Precincts", "Number of Precincts Reporting"):
                continue
            wi = "WRITE-IN" in cand.upper()
            rows.append(("02000", "ALASKA", prec, *office, "WRITE-IN" if wi else re.sub(r"\s+", " ", cand).upper(), "" if wi else {"DEM": "DEMOCRAT", "REP": "REPUBLICAN"}.get(party, party), wi, "TOTAL", int(float(v or 0))))
    df = pd.DataFrame(rows, columns=COLS).groupby(COLS[:-1], as_index=False)["votes"].sum()
    print(st, 2020, len(df), df.groupby("office")["votes"].sum().to_dict(), "districts", df.groupby("office")["district"].nunique().to_dict())
    write(st, 2020, df, variant="official")


RI_MODES_2020 = ("ELECTION DAY", "MAIL BALLOTS", "EARLY VOTING")   # the order of the three counts after the total; the U.S. Senate line gives MIT's table back exactly


def california_sov_table(year: int, offices: tuple[str, ...] = ("PRES", "USS", "GOV", "USH", "SLDU", "SLDL")) -> pd.DataFrame:
    """California's Statement of Vote by the counties' own precincts ("SV precincts are the original voting precincts
    designated by the county registrar of voters"), as the Statewide Database, the state's redistricting database at
    UC Berkeley, publishes it: statewidedatabase.org/pub/data/G{yy}/state/state_g{yy}_sov_data_by_g{yy}_svprec.zip
    (fetched 2026-12-28) → raw/swdb/. One row per precinct, a column per office, party and number (PRSDEM01,
    CNGDEM02, ASSREP01); the district is the precinct's CDDIST / SDDIST / ADDIST. A precinct's mailed ballots are
    often a row of their own (the key ends in "A"): kept as the state has it. The file names no candidate (the
    names are in 58 county codebooks): a line is named by its party, "DEMOCRAT", or "DEMOCRAT 01" / "DEMOCRAT 02"
    where a top-two contest has two of one party in that district, which the as-reported layer then leaves without
    a person. USP (a partial Senate term) is left out. The builder for the 2024 lines reads the same votes on the
    Statewide Database's SR precincts (build_results_swdb.py)."""
    import zipfile
    yy = f"{year % 100:02d}"
    with zipfile.ZipFile(RAW / "swdb" / f"state_g{yy}_sov_data_by_g{yy}_svprec.zip") as zf:
        d = pd.read_csv(zf.open(next(n for n in zf.namelist() if n.lower().endswith(".csv"))), dtype=str, na_filter=False)
    d.columns = [c.upper() for c in d.columns]
    d = d[~d["SVPREC"].str.contains(r"TOT$|^SOV", regex=True)]   # the file's own sums: per county and district (AD01_TOT, CNTYTOT) and the Statement of Vote's (SOV_AD01, SOVTOT)
    cname = {v: k.upper() for k, v in county_fips("CA").items()}
    off = {"PRS": ("PRES", None), "USS": ("USS", None), "GOV": ("GOV", None), "CNG": ("USH", "CDDIST"), "SEN": ("SLDU", "SDDIST"), "ASS": ("SLDL", "ADDIST")}
    party = {"DEM": "DEMOCRAT", "REP": "REPUBLICAN", "AIP": "AMERICAN INDEPENDENT", "GRN": "GREEN", "LIB": "LIBERTARIAN", "PAF": "PEACE AND FREEDOM",
             "IND": "NO PARTY PREFERENCE", "NPP": "NO PARTY PREFERENCE", "DCL": "NO PARTY PREFERENCE", "NOP": "NONPARTISAN"}
    parts = []
    for col in d.columns:
        m = re.fullmatch(r"(PRS|USS|GOV|CNG|SEN|ASS)([A-Z]{3})(\d\d)", col)
        if not m or off[m.group(1)][0] not in offices:
            continue
        office, dcol = off[m.group(1)]
        v = pd.to_numeric(d[col], errors="coerce").fillna(0).astype(int)
        x = pd.DataFrame({"county": d["FIPS"].str.zfill(5), "precinct": d["SVPREC"].str.strip().str.upper(), "office": office,
                          "district": d[dcol].str.strip().str.lstrip("0") if dcol else "", "party": party.get(m.group(2), m.group(2)), "n": m.group(3), "votes": v})
        parts.append(x[x["votes"] != 0])
    df = pd.concat(parts, ignore_index=True)
    several = df.groupby(["office", "district", "party"])["n"].transform("nunique") > 1
    df["candidate"] = df["party"].where(~several, df["party"] + " " + df["n"])
    df["jurisdiction"] = df["county"].map(cname).fillna("")
    df["writein"], df["mode"] = False, "TOTAL"
    return df[COLS].groupby(COLS[:-1], as_index=False)["votes"].sum()


def california_sov(year: int) -> None:
    """2012 and 2014: every office (the as-reported layer had no California table). 2022: U.S. Senate and state
    Senate only, the two offices MIT's 2022 table lacks."""
    df = california_sov_table(year, ("USS", "SLDU") if year == 2022 else ("PRES", "USS", "GOV", "USH", "SLDU", "SLDL"))
    print("CA", year, len(df), df[["county", "precinct"]].drop_duplicates().shape[0], "precincts", df.groupby("office")["votes"].sum().to_dict())
    write("CA", year, df, variant="official")


def texas_tlc_table(year: int) -> pd.DataFrame:
    """Texas 2012 and 2014 from the Texas Legislative Council's election returns (raw/tlc/ftp_election_data_{yy}g.zip,
    "{year}_General_Election_Returns.csv": County, FIPS, VTD, cntyvtd, Office, Name, Party, Incumbent, Votes), a
    state agency's file "derived from election returns provided by the counties and the office of the secretary of
    state". The unit is the council's voting tabulation district: the election precinct, except that a precinct in
    two pieces is two units (0001A, 0001B) and a precinct that fits no census geography is joined to a neighbour.
    Names are surnames, as the file has them. The builder for the 2024 lines reads the same file
    (build_results_older.py tlc)."""
    import zipfile
    yy = f"{year % 100:02d}"
    # 2020: data.capitol.texas.gov "2020 General VTDs Election Data (2020)" (fetched 2026-12-28), the same layout on the 2020 general's VTDs
    with zipfile.ZipFile(RAW / "tlc" / ("2020-general-vtd-election-data-2020.zip" if year == 2020 else f"ftp_election_data_{yy}g.zip")) as zf:
        d = pd.read_csv(zf.open(next(n for n in zf.namelist() if n.endswith(f"{year}_General_Election_Returns.csv"))), dtype=str, na_filter=False)
    d.columns = [{"vtd": "VTD", "votes": "Votes", "county": "County", "fips": "FIPS", "office": "Office", "name": "Name", "party": "Party"}.get(c.lower(), c) for c in d.columns]
    offices = [(r"President", "PRES"), (r"U\.S\. Sen", "USS"), (r"Governor", "GOV"), (r"U\.S\. Rep (\d+)", "USH"), (r"State Sen (\d+)", "SLDU"), (r"State Rep (\d+)", "SLDL")]
    party = {"D": "DEMOCRAT", "R": "REPUBLICAN", "L": "LIBERTARIAN", "G": "GREEN", "I": "INDEPENDENT", "W": "WRITE-IN"}
    parts = []
    for pat, office in offices:
        x = d[d["Office"].str.fullmatch(pat)]
        if x.empty:
            continue
        parts.append(pd.DataFrame({"county": "48" + x["FIPS"].str.zfill(3), "jurisdiction": x["County"].str.upper(), "precinct": x["VTD"].str.strip(), "office": office,
                                   "district": x["Office"].str.extract(r"(\d+)$")[0].fillna("") if "(" in pat else "", "candidate": x["Name"].str.strip().str.upper(),
                                   "party": x["Party"].map(lambda q: party.get(q, q)), "writein": x["Party"] == "W", "mode": "TOTAL",
                                   "votes": pd.to_numeric(x["Votes"], errors="coerce").fillna(0).astype(int)}))
    df = pd.concat(parts, ignore_index=True)
    return df[df["votes"] != 0][COLS].groupby(COLS[:-1], as_index=False)["votes"].sum()


def texas_tlc(year: int) -> None:
    df = texas_tlc_table(year)
    if year == 2020:   # president only: the other offices are in MIT's table; OpenElections' president rows (TX.oe) hold three quarters of the vote
        df = df[df["office"] == "PRES"]
    print("TX", year, len(df), df[["county", "precinct"]].drop_duplicates().shape[0], "units", df.groupby("office")["votes"].sum().to_dict())
    write("TX", year, df, variant="official")


def president_2020(st: str) -> None:
    """2020 president by precinct from the states' own files (read 2026-12-27), written as
    {ST}.official.parquet with president only: the as-reported layer had these votes on no table, only as columns
    of VEST's map file (scripts/precincts/split_vest.py is the fallback for states with no state file).
    KS  Secretary of State workbook raw/official/ks/2020/President.xlsx: sheet "President" has 101 counties, one row
        per precinct and ticket (County, Precinct, Race, Candidate, Party, Votes, VTD); Johnson, Sedgwick, Shawnee
        and Wyandotte have a sheet each in the county's own layout (a row of tickets, then one row per precinct with
        its code and, in two of them, its name; the totals row is left out). Write-in totals are in two sheets.
    HI  Office of Elections media file raw/official/hi/2020/media.txt (the layout hawaii() reads). The unit
        "Presidential" (ballots for president only, cast from overseas, in no precinct) is kept under county 15000.
        The three vote columns are added up: in the all-mail 2020 election the column headed Election_Votes holds
        the mailed ballots, so the headings do not say how a ballot was cast.
    DE  Department of Elections results page raw/official/de/2020/GE2020.html, the part "By Election District": per
        election district a table of tickets with machine and absentee votes, written as two ways of voting. The
        page writes a district as representative district, then election district ("01-02"); the state's other
        2020 table (DE.parquet) writes the same place the other way round ("02-01"), and that order is kept so one
        precinct has one name. The county is the one that table gives the precinct.
    MD  State Board of Elections elections.maryland.gov/elections/archive/2020/election_data/All_By_Precinct_2020_General.csv
        (fetched 2026-12-27) → raw/official/md/2020/. One row per precinct and candidate with early, election day,
        mail, provisional and second mail canvass votes in columns: five ways of voting, all inside the precinct
        (in 2014 the same file held election-day votes only). Precinct "13-008" as the state's other table writes it.
    ND  Secretary of State results.sos.nd.gov, the president race's "Precinct" export for the 2020 general (election
        id StuhWbgeuSk., race 14775; one page request and one form post, fetched 2026-12-27) → raw/official/nd/2020/
        president_14775.xlsx. A sheet per county, one row per precinct; counties that counted at vote centers have
        one row for the county. No party in the file. Headed "Unofficial", as every election on that site is.
    DC  Board of Elections electionresults.dcboe.org/Downloads/Reports/November_3_2020_General_Election_Certified_Results.csv
        → raw/official/dc/2020/. One row per precinct and ticket ("DEM Joseph R. Biden - Kamala D. Harris").
    MA  Secretary of the Commonwealth electionstats.state.ma.us/elections/download/140751/precincts_include:1/ →
        raw/official/ma/2020/president_140751.csv, the layout fetch_massachusetts.py reads; "All Others" is kept as
        a line, blanks are not votes.
    CT  Secretary of the State electionhistory.ct.gov bulk download (office 352 President, 2020) → raw/official/ct/
        2020_president.csv. The general's "Polling Place" rows (741 in 169 towns; the town rows repeat them);
        absentee ballots are inside them. Registered write-in tickets are lines.
    AL  Secretary of State sos.alabama.gov/sites/default/files/election-data/2020-12/2020 General Precinct Results.zip
        → raw/official/al/2020/. A workbook per county, a row per contest and candidate, a column per precinct; the
        columns ABSENTEE and PROVISIONAL are the county's, in no precinct ("COUNTY FLOATING", as the state's other
        2020 table writes them). All four fetched 2026-12-27.
    PA  Department of State bulk file pa.gov/content/dam/copapwp-pagov/en/dos/resources/voting-and-elections/bulk-data/
        ElectionReturns_2020_General_PrecinctReturns.txt (extracted 2021-10-06; its readme beside it) → raw/official/
        pa/2020/. Office code USP; the place is the municipality's name with the state's precinct code. Its sums are
        886 under the certified Democratic vote and 1,646 over the Republican: the Department says the counties hold
        the official precinct returns.
    RI  Board of Elections ri.gov/election/results/2020/general_election/data/rigen2020l.zip → raw/official/ri/2020/
        (member rigen2020l.asc). Fixed width, wider than rhode_island()'s 2012 and 2014 layout: after the total come
        three counts, election day, mail and early voting. The four "Federal Precinct" units (ballots for president
        only, in no town) are kept under county 44000.
    WI  Elections Commission ward-by-ward workbook for president after the recount (elections.wi.gov/sites/default/
        files/legacy/Ward%2520by%2520Ward%2520Report%2520PRESIDENT...After%2520Recount.xlsx) → raw/official/wi/2020/.
        One row per reporting unit, a column per ticket; no party in the file.
    OH  Secretary of State statewideresultsbyprecinct.xlsx (official canvass), sheet "President and Vice President"
        → raw/official/oh/2020/. The live site refuses scripts: the Internet Archive's copy of the state's file
        (web.archive.org/web/20250613195903id_/https://www.ohiosos.gov/globalassets/elections/2020/gen/…). Write-in
        tickets have columns of zeros: the state gives no precinct figures for them.
    VA  Department of Elections 2020 November General.csv (apps.elections.virginia.gov/SBE_CSV/ELECTIONS/
        ELECTIONRESULTS/2020/), Internet Archive copy 20250519144119 → raw/official/va/2020/. Each locality has one
        "# AB - Central Absentee Precinct" row (2,810,825 president votes, 63%) and one "## Provisional" row beside
        its precincts: written as the ways of voting ABSENTEE and PROVISIONAL, as the state's other 2020 table does.
    WY  Secretary of State 2020_Wyoming_General_Results.zip, Internet Archive copy 20201230233036 → raw/official/
        wy/2020/: a precinct-by-precinct workbook per county, the layout wyoming() reads. The six fetched 2026-12-27.
    MS  The counties' Official Recapitulation sheets as the Secretary of State posts them (sos.ms.gov, 104 scanned
        PDFs, 22 of them amended sheets that replace the county's first; by hand 2026-12-27) → raw/official/ms/2020/
        recaps/, read by read_ms_recaps.py 2020 --write into recaps.csv (three reads of each page, single cells read
        again, four figures and three titles by eye in ms_recap_fixes.json). Biden and Trump only: every county
        equals its certified votes with nothing left on a county line. The seven other tickets did not read
        reliably from the scans (small figures; three share the label "Independent"): they stay as rows of
        MS.vest.parquet (split_vest.py REST), VEST's transcription of the same sheets, whose statewide sums are the
        certified ones. A precinct's name and county label are VEST's (raw/official/ms/2020/vest_reading.parquet,
        a copy of the full VEST table) so both tables name one precinct alike; Kemper's Scooba is two units on the
        sheet (A-L, M-Z) and one in VEST.
    MI  Bureau of Elections 2020GEN.zip (mvic.sos.state.mi.us, by hand 2026-12-27) → raw/official/mi/2020/, the
        layout michigan() reads and its precinct names; office 1. Absentee counting boards (precinct 900 and up)
        are units of their own, as the state reports them. The declared write-in candidates (NPA) are lines.
        The 34 counties' "{Statistical Adjustments}" lines (-2,567 Democratic, -625 Republican in all) are left
        out: without them the precincts are 4 under the certified Democratic vote and 7 over the Republican,
        with them 2,571 and 618 under.
    IA  Secretary of State "2020 General Election precinct vote totals by county" (sos.iowa.gov/elections/results/
        precinctvotetotals2020general.html, downloaded by hand 2026-12-27) → raw/official/ia/2020/: 98 county workbooks
        (the president's sheet: a row of tickets, then Election Day / Absentee / Total Votes per ticket and one row
        per precinct) and scott.pdf, Scott County's canvass summary, read from its text. Two ways of voting. The
        party is given by ticket: the workbooks name none.
    NV  Secretary of State "2020 General Election Precinct-Level Results.csv" (nvsos.gov, by hand 2026-12-27) →
        raw/official/nv/2020/. A count from 1 to 9 is printed "*" (state law) and read as 0: the sums are 172
        Democratic and 282 Republican votes under the certified. "None Of These Candidates" is kept as a line.
    ME  Secretary of State presandvisecnty1120.xlsx, president by county and town (by hand 2026-12-27) →
        raw/official/me/2020/. "STATE UOCAVA" (overseas ballots, in no town) is kept under county 23000; "Others"
        is the write-in line; blanks are not votes.
    VT  Secretary of State election archive, president 2020 by town (144513_table.csv, by hand 2026-12-27) →
        raw/official/vt/2020/. One row per town, a column per candidate; the county is the one VT.parquet gives
        the town.
    SD  Secretary of State electionresults.sd.gov/ResultsExport.aspx?eid=422, the 66 county exports (fetched with
        fetch_results_export.download) → raw/official/sd/2020/{County}.xlsx, sheet "…Presidential Electors". Headed
        "Unofficial" (693 of 693 precincts): 23 under the certified Democratic vote and 18 under the Republican.
    FL  Department of State precinct-level results, 2020-general-election-rev.zip (the state's file store,
        fldoswebumbracoprod.blob.core.windows.net/media/703763/; the page that links it refuses scripts) → raw/
        official/fl/2020/. One tab-separated file a county, the layout florida_dos() reads; over- and undervote lines
        are not votes; the two "recount" files are not read. 9 under the certified Democratic vote, 15 under the Republican.
    AZ  Secretary of State Results.Detail_2020General.xml.zip (Internet Archive copy 20220819085225; the live site
        refuses scripts) → raw/official/az/2020/. One XML: contest, choice, county, precinct, with polling place,
        early and provisional votes by precinct.
    CO  Secretary of State 2020GEPrecinctLevelResultsPosted.xlsx (gone from the live site; Internet Archive copy
        20230408000359) → raw/official/co/2020/. One row per precinct (ten digits) and ticket.
    GA  Secretary of State november_3_2020_-_general_election.zip (Internet Archive copy 20260424231545; the live site
        refuses scripts) → raw/official/ga/2020/, read in place: a results-site detail.xml per county with the four
        ways of voting by precinct. This is the FIRST count (874 over the certified Democratic vote, 17 under the
        Republican): the state's zip of the machine recount, the certified count, has precinct detail for one
        county only (kept beside it, not read). VEST's recount columns equal the certified totals. The five fetched 2026-12-27."""
    rows = []
    if st == "KS":
        import openpyxl
        fips = county_fips("KS")
        wb = openpyxl.load_workbook(RAW / "official" / "ks" / "2020" / "President.xlsx", read_only=True)
        party = {"DEMOCRATIC": "DEMOCRAT", "REPUBLICAN": "REPUBLICAN", "LIBERTARIAN": "LIBERTARIAN"}
        for r in list(wb["President"].iter_rows(values_only=True))[1:]:
            if r[0] is None:
                continue
            c = fips[re.sub(r"[^a-z]", "", str(r[0]).lower())]
            rows.append((c, str(r[0]).upper(), str(r[1]).strip(), "PRES", "", str(r[3]).split("/")[0].strip().upper(), party[str(r[4]).upper()], False, "TOTAL", int(r[5] or 0)))
        ticket = {"BIDEN": ("JOSEPH R. BIDEN", "DEMOCRAT"), "TRUMP": ("DONALD J. TRUMP", "REPUBLICAN"), "JORGENSEN": ("JO JORGENSEN", "LIBERTARIAN")}
        for name in ("Johnson", "Sedgwick", "Shawnee", "Wyandotte"):
            sheet = [[x for x in r] for r in wb[name].iter_rows(values_only=True)]
            head = next(i for i, r in enumerate(sheet) if any("Biden" in str(x) for x in r))
            cols = {}
            for j, x in enumerate(sheet[head]):
                hit = next((v for k, v in ticket.items() if k in str(x).upper()), None)
                if hit or "WRITE-IN" in str(x).upper():
                    cols[j] = hit or ("WRITE-IN", "")
            first = min(cols)
            for r in sheet[head + 1:]:
                label = " ".join(str(x).strip() for x in r[:first] if x is not None).strip()
                if not label or "TOTALS" in label.upper():
                    continue
                for j, (cand, pty) in cols.items():
                    rows.append((fips[name.lower()], name.upper(), label, "PRES", "", cand, pty, cand == "WRITE-IN", "TOTAL", int(str(r[j] or 0).replace(",", ""))))
    elif st == "HI":
        d = pd.read_csv(RAW / "official" / "hi" / "2020" / "media.txt", dtype=str).fillna("")
        d = d[d["Contest_title"].str.startswith("President")]
        county = lambda hd: "15001" if hd <= 7 else "15009" if hd <= 13 else "15007" if hd <= 16 else "15003"  # noqa: E731
        cname = {"15001": "HAWAII", "15009": "MAUI", "15007": "KAUAI", "15003": "HONOLULU", "15000": "HAWAII (STATE)"}
        code = {"D": "DEMOCRAT", "R": "REPUBLICAN", "L": "LIBERTARIAN", "G": "GREEN", "C": "CONSTITUTION", "AS": "AMERICAN SHOPPING"}
        for r in d.itertuples(index=False):
            c = county(int(r.Precinct_Name.split("-")[0])) if re.match(r"\d", r.Precinct_Name) else "15000"
            m = re.match(r"^\(([A-Z]+)\)\s*(.+)$", r.Candidate_name.strip())
            v = sum(int(x or 0) for x in (r.Absentee_votes, r.Early_votes, r.Election_Votes))
            rows.append((c, cname[c], r.Precinct_Name, "PRES", "", m.group(2).split("/")[0].strip(), code.get(m.group(1), m.group(1)), False, "TOTAL", v))
    elif st == "DE":
        page = (RAW / "official" / "de" / "2020" / "GE2020.html").read_text(encoding="utf-8", errors="replace")
        part = page[page.index('id="byelectiondist"'):page.index('id="bycounty"')]
        part = part[:part.index("<h3", part.index("</h3>"))]   # the first contest of the part: president
        if "President and Vice President" not in part[:600]:
            sys.exit("DE 2020: the first contest by election district is not president")
        t = pd.read_parquet(RAW / "medsl" / "2020" / "by_state" / "DE.parquet", columns=["county", "jurisdiction", "precinct"]).drop_duplicates()
        where = {p: (c, j) for p, c, j in zip(t["precinct"], t["county"], t["jurisdiction"])}
        of_rd = defaultdict(set)
        for p, cj in where.items():
            of_rd[p[3:]].add(cj)
        party = {"DEMOCRATIC PARTY": "DEMOCRAT", "REPUBLICAN PARTY": "REPUBLICAN", "LIBERTARIAN PARTY": "LIBERTARIAN", "GREEN PARTY OF DELAWARE": "GREEN"}
        for block in re.split(r"<h4", part)[1:]:
            rd, ed = re.search(r"Election District (\d\d)-(\d\d)", block).groups()
            name = f"{ed}-{rd}"
            cj = where.get(name) or (next(iter(of_rd[rd])) if len(of_rd[rd]) == 1 else None)
            if not cj:
                sys.exit(f"DE 2020: no county for election district {rd}-{ed}")
            for cand, pty, machine, absentee in re.findall(r'data-label="Candidate">([^<]*)</td><td data-label="Party">([^<]*)</td><td data-label="Machine Votes">([^<]*)</td><td data-label="Absentee Votes">([^<]*)</td>', block):
                cand = re.split(r"\s+AND\s+", cand.replace("&quot;", '"').strip())[0]
                for mode, v in (("MACHINE", machine), ("ABSENTEE", absentee)):
                    rows.append((cj[0], cj[1], name, "PRES", "", cand, party.get(pty.strip().upper(), pty.strip().upper()), False, mode, int(v.replace(",", "") or 0)))
    elif st == "MD":
        d = pd.read_csv(RAW / "official" / "md" / "2020" / "All_By_Precinct_2020_General.csv", dtype=str, na_filter=False, encoding="latin-1")
        d = d[d["Office Name"].str.strip() == "President - Vice Pres"]
        t = pd.read_parquet(RAW / "medsl" / "2020" / "by_state" / "MD.parquet", columns=["county", "jurisdiction"]).drop_duplicates()
        juris = dict(zip(t["county"], t["jurisdiction"]))
        fips = county_fips("MD")
        code = {i + 1: ("24510" if n == "Baltimore City" else fips[re.sub(r"[^a-z]", "", n.lower().replace(" county", ""))]) for i, n in enumerate(MD_COUNTIES)}
        party = {"DEM": "DEMOCRAT", "REP": "REPUBLICAN", "LIB": "LIBERTARIAN", "GRN": "GREEN", "BAR": "BREAD AND ROSES"}
        modes = (("Early Voting Votes", "EARLY VOTING"), ("Election Day Votes", "ELECTION DAY"), ("By Mail Votes", "ABSENTEE"), ("Prov. Votes", "PROVISIONAL"), ("By Mail 2 Votes", "2ND ABSENTEE"))
        for r in d.to_dict("records"):
            c = code[int(r["County"])]
            wi = r["Write-In?"].strip() == "Y"
            for col, mode in modes:
                v = r[col].strip()
                rows.append((c, juris[c], f"{int(r['Election District']):02d}-{int(r['Election Precinct']):03d}", "PRES", "", r["Candidate Name"].strip().upper(),
                             party.get(r["Party"].strip().upper(), r["Party"].strip().upper()), wi, mode, int(v) if v.isdigit() else 0))
    elif st == "ND":
        import openpyxl
        fips = county_fips("ND")
        wb = openpyxl.load_workbook(RAW / "official" / "nd" / "2020" / "president_14775.xlsx", read_only=True)
        ticket = {"TRUMP": ("DONALD J. TRUMP", "REPUBLICAN"), "BIDEN": ("JOSEPH R. BIDEN", "DEMOCRAT"), "JORGENSEN": ("JO JORGENSEN", "LIBERTARIAN"), "WRITE-IN": ("WRITE-IN", "")}
        for ws in wb.worksheets:
            sheet = list(ws.iter_rows(values_only=True))
            head = next(i for i, r in enumerate(sheet) if len(r) > 1 and r[1] == "Precinct")
            cols = {j: next(v for k, v in ticket.items() if k in str(x).upper()) for j, x in enumerate(sheet[head]) if j > 1 and x}
            for r in sheet[head + 1:]:
                if not r[1] or str(r[1]).strip().upper() == "TOTALS":
                    continue
                for j, (cand, pty) in cols.items():
                    rows.append((fips[re.sub(r"[^a-z]", "", ws.title.lower())], ws.title.upper(), str(r[1]).strip().upper(), "PRES", "", cand, pty, cand == "WRITE-IN", "TOTAL", int(r[j] or 0)))
    elif st == "DC":
        d = pd.read_csv(RAW / "official" / "dc" / "2020" / "November_3_2020_General_Election_Certified_Results.csv", dtype=str, na_filter=False)
        d = d[d["ContestName"].str.startswith("ELECTORS OF PRESIDENT")]
        party = {"DEM": "DEMOCRAT", "REP": "REPUBLICAN", "LIB": "LIBERTARIAN", "STG": "STATEHOOD GREEN", "IND": "INDEPENDENT"}
        for pct, cand, pty, v in zip(d["PrecinctNumber"], d["Candidate"], d["Party"], d["Votes"]):
            wi = cand.strip().lower() == "write-in"
            name = "WRITE-IN" if wi else re.sub(r"^[A-Z]{3} ", "", cand).split(" - ")[0].strip().upper()
            rows.append(("11001", "DISTRICT OF COLUMBIA", f"PRECINCT {int(pct)}", "PRES", "", name, "" if wi else party.get(pty, pty), wi, "TOTAL", int(v or 0)))
    elif st == "MA":
        t = pd.read_parquet(RAW / "medsl" / "2020" / "by_state" / "MA.parquet", columns=["county", "jurisdiction"]).drop_duplicates()
        county = {re.sub(r"[^a-z]", "", j.lower()): c for j, c in zip(t["jurisdiction"], t["county"])}
        county["manchester"] = county["manchesterbythesea"]
        with open(RAW / "official" / "ma" / "2020" / "president_140751.csv", newline="", encoding="utf-8-sig") as fh:
            lines = list(csv.reader(fh))
        head, parties = lines[0], lines[1]
        party = {"DEMOCRATIC": "DEMOCRAT", "REPUBLICAN": "REPUBLICAN", "LIBERTARIAN": "LIBERTARIAN", "GREEN-RAINBOW": "GREEN-RAINBOW"}
        for r in lines[2:]:
            if not r or r[0].strip().upper() == "TOTALS":
                continue
            town = re.sub(r"^([ENSW])\. ", lambda m: {"E": "East ", "N": "North ", "S": "South ", "W": "West "}[m.group(1)], r[0].strip())   # "E. Bridgewater"
            for j in range(3, len(head)):
                if head[j] in ("Blanks", "Total Votes Cast"):
                    continue
                other = head[j] == "All Others"
                rows.append((county[re.sub(r"[^a-z]", "", town.lower())], town.upper(), r[2].strip() if r[1].strip() in ("-", "") else f"{r[1].strip()}-{r[2].strip()}", "PRES", "",
                             "ALL OTHERS" if other else head[j].split("/")[0].strip().upper(), "" if other else party.get(parties[j].strip().upper(), parties[j].strip().upper()),
                             False, "TOTAL", int(r[j].replace(",", "") or 0)))
    elif st == "CT":
        d = pd.read_csv(RAW / "official" / "ct" / "2020_president.csv", dtype=str, na_filter=False)
        d = d[(d["election_type"] == "General") & (d["division_type"] == "Polling Place") & ~d["candidate_name"].str.startswith("Total ")]
        t = pd.read_parquet(RAW / "medsl" / "2020" / "by_state" / "CT.parquet", columns=["county", "jurisdiction"]).drop_duplicates()
        county = {re.sub(r"[^a-z]", "", j.lower()): c for j, c in zip(t["jurisdiction"], t["county"])}
        party = {"DEMOCRATIC": "DEMOCRAT", "REPUBLICAN": "REPUBLICAN", "LIBERTARIAN": "LIBERTARIAN", "GREEN": "GREEN"}
        for town, place, cand, pty, v in zip(d["hierarchy_division_name_1"], d["division_name"], d["candidate_name"], d["candidate_party_name"], d["votes"]):
            wi = pty.strip() == "Write In"
            rows.append((county[re.sub(r"[^a-z]", "", town.lower())], town.upper(), place.strip().upper(), "PRES", "", re.split(r"\s+and\s+", cand.strip())[0].upper(),
                         "WRITE-IN" if wi else party.get(pty.strip().upper(), pty.strip().upper()), wi, "TOTAL", int(v) if v.strip().isdigit() else 0))
    elif st == "AL":
        import io
        import zipfile
        fips = county_fips("AL")
        party = {"DEM": "DEMOCRAT", "REP": "REPUBLICAN", "IND": "INDEPENDENT", "LIB": "LIBERTARIAN", "NON": ""}
        z = zipfile.ZipFile(RAW / "official" / "al" / "2020" / "2020_General_Precinct_Results.zip")
        for name in sorted(z.namelist()):
            cname = re.sub(r"^2020-General-|\.xls$", "", name.split("/")[-1])
            c = fips[re.sub(r"[^a-z]", "", cname.lower())]
            for _, x in pd.read_excel(io.BytesIO(z.read(name)), header=None, dtype=str, sheet_name=None).items():
                x = x.fillna("")
                units = [str(u).strip() for u in x.iloc[0, 3:]]
                for r in x.itertuples(index=False):
                    if str(r[0]).strip().upper() != "PRESIDENT AND VICE PRESIDENT OF THE UNITED STATES" or str(r[2]).strip() in ("Over Votes", "Under Votes"):
                        continue
                    wi = str(r[2]).strip().lower().startswith("write")
                    for u, v in zip(units, r[3:]):
                        if not u:
                            continue
                        floating = u.upper() in ("ABSENTEE", "PROVISIONAL")   # counted for the county, in no precinct
                        rows.append((c, cname.upper(), "COUNTY FLOATING" if floating else u.upper(), "PRES", "", "WRITE-IN" if wi else str(r[2]).strip().upper(),
                                     "" if wi else party.get(str(r[1]).strip().upper(), str(r[1]).strip().upper()), wi, u.upper() if floating else "TOTAL", int(float(v or 0))))
    elif st == "PA":
        party = {"DEM": "DEMOCRAT", "REP": "REPUBLICAN", "LIB": "LIBERTARIAN", "GRN": "GREEN"}
        with open(RAW / "official" / "pa" / "2020" / "ElectionReturns_2020_General_PrecinctReturns.txt", newline="", encoding="latin-1") as fh:
            for r in csv.reader(fh):
                if r[8] != "USP":
                    continue
                rows.append(("42" + r[29].zfill(3), r[22].strip().upper(), r[3].strip(), "PRES", "", f"{r[12].strip()} {r[11].strip()}".upper(), party.get(r[9].strip(), r[9].strip()), False, "TOTAL", int(r[15] or 0)))
    elif st == "RI":
        import zipfile
        anchor = json.loads((ROOT / "data-entry" / "precincts" / "anchors" / "RI.json").read_text())["precincts"]
        by_code, by_town = {}, {}
        for a in anchor.values():
            by_code[str(a["name"])] = str(a["county"])
            by_town[re.sub(r"[^a-z]", "", str(a["geoid"]).rsplit(" ", 1)[0].lower())] = str(a["county"])
        party = {"DEM": "DEMOCRAT", "REP": "REPUBLICAN", "LIB": "LIBERTARIAN", "IND": "INDEPENDENT", "ALL": "ALLIANCE", "S&L": "SOCIALISM AND LIBERATION", "AS": "AMERICAN SOLIDARITY"}
        text = zipfile.ZipFile(RAW / "official" / "ri" / "2020" / "rigen2020l.zip").read("rigen2020l.asc").decode("latin-1")
        for ln in text.splitlines():
            if not ln[111:167].strip().startswith("Presidential Electors"):   # 2020: party at 102, title at 112, candidate at 168, precinct at 206
                continue
            pc, pty, cand, pname = ln[7:11], ln[101:111].strip(), ln[167:205].strip(), ln[205:260].strip()
            federal = pname.upper().startswith("FEDERAL")   # ballots for president only, in no town
            town = pname.rsplit(" ", 1)[0]
            c = "44000" if federal else (by_town.get(re.sub(r"[^a-z]", "", town.lower())) or by_code[pc])
            wi = "WRITE" in cand.upper()
            for mode, v in zip(RI_MODES_2020, (ln[17:23], ln[23:29], ln[29:35])):
                rows.append((c, "RHODE ISLAND (STATE)" if federal else town.upper(), pname.upper(), "PRES", "", "WRITE-IN" if wi else re.sub(r"\s+", " ", cand).upper(),
                             "" if wi else party.get(pty.upper(), pty.upper()), wi, mode, int(v)))
    elif st == "WI":
        import openpyxl
        fips = county_fips("WI")
        ticket = {"BIDEN": "DEMOCRAT", "TRUMP": "REPUBLICAN", "BLANKENSHIP": "CONSTITUTION", "JORGENSEN": "LIBERTARIAN", "CARROLL": "AMERICAN SOLIDARITY"}
        sheet = list(openpyxl.load_workbook(RAW / "official" / "wi" / "2020" / "president_ward_by_ward_after_recount.xlsx", read_only=True).worksheets[0].iter_rows(values_only=True))
        cols = []
        for j, h in enumerate(sheet[0]):
            if j < 6 or not h:
                continue
            wi = "(write-in)" in str(h) or str(h).strip() == "SCATTERING"
            name = re.split(r"\s*/\s*", str(h).replace("(write-in)", "").strip())[0].upper()
            cols.append((j, name, "" if wi else next((v for k, v in ticket.items() if k in name), ""), wi))
        for r in sheet[1:]:
            if not r[0] or not r[2]:
                continue
            m = re.match(r"(Town|Village|City) of (.+)$", str(r[1]).strip(), re.I)
            for j, name, pty, wi in cols:
                rows.append((fips[re.sub(r"[^a-z]", "", str(r[0]).lower())], f"{m.group(2)} {m.group(1)}".upper() if m else str(r[1]).strip().upper(), str(r[2]).strip().upper(), "PRES", "", name, pty, wi, "TOTAL", int(r[j] or 0)))
    elif st == "OH":
        import openpyxl
        fips = county_fips("OH")
        sheet = list(openpyxl.load_workbook(RAW / "official" / "oh" / "2020" / "statewideresultsbyprecinct.xlsx", read_only=True)["President and Vice President"].iter_rows(values_only=True))
        cols = []
        for j, h in enumerate(sheet[1]):
            if j < 8 or not h:
                continue
            h = str(h).strip()
            wi = "(WI)" in h
            pt = re.search(r"\(([DRL])\)\s*$", h)
            cols.append((j, re.split(r"\s+and\s+", re.sub(r"\s*\((WI|D|R|L)\)\*?\s*$", "", h))[0].upper(), {"D": "DEMOCRAT", "R": "REPUBLICAN", "L": "LIBERTARIAN"}[pt.group(1)] if pt else "", wi))
        body = [r for r in sheet[2:] if r[0] and r[0] not in ("Total", "Percentage") and r[1]]
        seen = defaultdict(int)
        for r in body:
            seen[(r[0], str(r[1]).strip().upper())] += 1
        for r in body:
            name = str(r[1]).strip().upper()
            if seen[(r[0], name)] > 1:
                name = f"{name} ({r[2]})"
            for j, cand, pty, wi in cols:
                rows.append((fips[re.sub(r"[^a-z]", "", str(r[0]).lower())], str(r[0]).upper(), name, "PRES", "", cand, pty, wi, "TOTAL", int(r[j] or 0)))
    elif st == "VA":
        d = pd.read_csv(RAW / "official" / "va" / "2020" / "2020_November_General.csv", dtype=str, na_filter=False, encoding="cp1252")
        d = d[d["OfficeTitle"].str.upper().str.contains("PRESIDENT")]
        t = pd.read_parquet(RAW / "medsl" / "2020" / "by_state" / "VA.parquet", columns=["county", "jurisdiction"]).drop_duplicates()
        juris = dict(zip(t["county"], t["jurisdiction"]))
        party = {"DEMOCRATIC": "DEMOCRAT", "REPUBLICAN": "REPUBLICAN", "LIBERTARIAN": "LIBERTARIAN"}
        for r in d.to_dict("records"):
            c = "51" + r["LocalityCode"].zfill(3)
            wi = r["WriteInVote"].strip() in ("1", "True", "true")
            pn = r["PrecinctName"].strip()
            mode = "ABSENTEE" if pn.startswith("# AB") else "PROVISIONAL" if pn.startswith("## Prov") else "ELECTION DAY"
            name = re.sub(r"\s+", " ", f"{r['FirstName']} {r['MiddleName']} {r['LastName']} {r['Suffix']}").strip().upper()
            rows.append((c, juris.get(c, r["LocalityName"].upper()), pn.upper(), "PRES", "", "WRITE-IN" if wi else name, "" if wi else party.get(r["Party"].strip().upper(), r["Party"].strip().upper()), wi, mode, int(r["TOTAL_VOTES"] or 0)))
    elif st == "WY":
        import io
        import zipfile
        fips = county_fips("WY")
        z = zipfile.ZipFile(RAW / "official" / "wy" / "2020" / "2020_Wyoming_General_Results.zip")
        for name in sorted(n for n in z.namelist() if n.endswith("_County_General_PbP.xlsx")):
            cname = re.match(r"2020_(.+)_County_General_PbP", name.split("/")[-1]).group(1).replace("_", " ")
            d = pd.read_excel(io.BytesIO(z.read(name)), sheet_name=0, header=None, dtype=str)
            start = next(j for j in range(1, d.shape[1]) if "president" in str(d.iat[0, j]).lower())
            end = next((j for j in range(start + 1, d.shape[1]) if isinstance(d.iat[0, j], str) and d.iat[0, j].strip()), d.shape[1])
            cols = []
            for j in range(start, end):
                c = re.sub(r"\s+", " ", str(d.iat[1, j])).strip()
                if not c or c == "nan" or re.match(r"(?i)(over|under)\s*votes", c):
                    continue
                wi = c.lower().startswith("write")
                pt = re.search(r"\(([A-Z]+)\)\s*$", c)
                cols.append((j, "WRITE-IN" if wi else re.split(r"\s+and\s+", re.sub(r"\s*\([A-Z]+\)\s*$", "", c))[0].upper(),
                             "" if wi or not pt else {"R": "REPUBLICAN", "D": "DEMOCRAT", "L": "LIBERTARIAN", "I": "INDEPENDENT"}.get(pt.group(1), pt.group(1)), wi))
            for r in range(2, d.shape[0]):
                place = str(d.iat[r, 0]).strip()
                if place in ("nan", "") or place.lower().startswith("total"):
                    continue
                for j, cand, pty, wi in cols:
                    v = str(d.iat[r, j]).strip().replace(",", "")
                    rows.append((fips[re.sub(r"[^a-z]", "", cname.lower())], cname.upper(), place, "PRES", "", cand, pty, wi, "TOTAL", int(float(v)) if re.fullmatch(r"\d+(\.0)?", v) else 0))
    elif st == "MS":
        v = pd.read_parquet(RAW / "official" / "ms" / "2020" / "vest_reading.parquet", columns=["county", "jurisdiction"]).drop_duplicates()
        cname = dict(zip(v["county"], v["jurisdiction"]))   # VEST's table keeps the other tickets: one precinct, one spelling in both
        with open(RAW / "official" / "ms" / "2020" / "recaps.csv", newline="") as fh:
            for r in csv.DictReader(fh):
                if r["party"] in ("DEMOCRAT", "REPUBLICAN"):
                    rows.append((r["county"], cname[r["county"]], "Scooba M-Z" if (r["county"], r["precinct"]) == ("28069", "Scooba") else r["precinct"], "PRES", "", r["candidate"], r["party"], False, "TOTAL", int(r["votes"])))
    elif st == "MI":
        base = RAW / "official" / "mi" / "2020"
        fips = county_fips("MI")
        rd = lambda f: [ln.rstrip("\r\n").split("\t") for ln in open(base / f, encoding="latin-1") if ln.strip()]  # noqa: E731
        cnty = {r[0].strip(): r[1].strip() for r in rd("county.txt")}
        city = {(r[2].strip(), r[3].strip()): r[4].strip() for r in rd("2020city.txt")}
        names = {r[5].strip(): (re.sub(r"\s+", " ", f"{r[7]} {r[8]} {r[6]}").strip().upper(), r[9].strip()) for r in rd("2020name.txt") if r[2].strip() == "1"}
        pw = {"DEM": "DEMOCRAT", "REP": "REPUBLICAN", "LIB": "LIBERTARIAN", "GRN": "GREEN", "UST": "US TAXPAYERS", "NLP": "NATURAL LAW"}
        for r in rd("2020vote.txt"):
            if r[2].strip() != "1" or r[7].strip() == "9999":   # city 9999, "{Statistical Adjustments}": a county's correction line, in no precinct and often negative
                continue
            nm, party = names[r[5].strip()]
            town = city.get((r[6].strip(), r[7].strip()), "").title()
            ward, pct = r[8].strip().lstrip("0"), int(r[9] or 0)
            prec = f"{town} AVCB {pct}" if pct >= 900 else f"{town} Ward {ward}, Precinct {pct:03d}" if ward else f"{town} Precinct {pct:03d}"   # michigan()'s names
            ck = re.sub(r"[^a-z]", "", cnty[r[6].strip()].lower())
            wi = party == "NPA"   # the declared write-in candidates
            rows.append((fips[{"gdtraverse": "grandtraverse"}.get(ck, ck)], town.upper(), prec, "PRES", "", nm, "" if wi else pw[party], wi, "TOTAL", int(r[11] or 0)))
    elif st == "IA":
        import glob
        import subprocess
        import openpyxl
        fips = county_fips("IA")
        tag = {"TRUMP": "REPUBLICAN", "BIDEN": "DEMOCRAT", "DE LA FUENTE": "ALLIANCE", "BLANKENSHIP": "CONSTITUTION", "KING": "GENEALOGY KNOW YOUR FAMILY HISTORY",
               "HAWKINS": "GREEN", "JORGENSEN": "LIBERTARIAN", "PIERCE": "", "WEST": ""}

        def ticket(x: str) -> tuple[str, str, bool]:
            x = re.sub(r"\s+", " ", str(x)).strip()
            if x.lower().startswith("write"):
                return "WRITE-IN", "", True
            name = re.split(r"\s+and\s+", x)[0].upper()
            return name, next(v for k, v in tag.items() if k in name), False

        for f in sorted(glob.glob(str(RAW / "official" / "ia" / "2020" / "*.xlsx"))):
            cname = Path(f).stem
            wb = openpyxl.load_workbook(f, read_only=True)
            sheet = next(list(w.iter_rows(values_only=True)) for w in wb.worksheets[2:] if "President and Vice President" in str(next(w.iter_rows(values_only=True))[0]))
            cands = [(j, *ticket(x)) for j, x in enumerate(sheet[1]) if x]
            assert all(sheet[2][j] == "Election Day" and sheet[2][j + 1] == "Absentee" for j, *_ in cands), f
            for r in sheet[3:]:
                if not r[0] or str(r[0]).strip() == "Total:":
                    continue
                for j, cand, pty, wi in cands:
                    for k, mode in ((j, "ELECTION DAY"), (j + 1, "ABSENTEE")):
                        rows.append((fips[re.sub(r"[^a-z]", "", cname.lower())], cname.upper(), str(r[0]).strip().upper(), "PRES", "", cand, pty, wi, mode, int(str(r[k] or 0).replace(",", ""))))
        # Scott County is a PDF of the county's canvass summary: per precinct three lines of thirteen numbers
        # (election day, absentee, total; ten tickets, then undervotes, overvotes and the total), the precinct's
        # name wrapped down the left margin beside them.
        text = subprocess.run(["pdftotext", "-layout", str(RAW / "official" / "ia" / "2020" / "scott.pdf"), "-"], capture_output=True, text=True, check=True).stdout
        text = text[text.index("President and Vice President"):text.index("United States Senator")]
        order = [ticket(x) for x in ("Joseph R. Biden", "Donald J. Trump", "Roque Rocky De La Fuente", "Don Blankenship", "Ricki Sue King", "Howie Hawkins", "Jo Jorgensen", "Brock Pierce", "Kanye West", "Write-in")]
        units, cur = [], None
        for ln in text.split("\n"):
            if re.search(r"Page \d+ of \d+", ln) or "ELECTION CANVASS" in ln or "General Election" in ln:
                continue
            m = re.search(r"((?:\s+[\d,]+){13})\s*$", ln)
            left = ln[:m.start()] if m else ln
            if len(left) - len(left.lstrip()) < 8:  # the name column; the heading's words sit further right
                frag = re.sub(r"\b(Election|Day|Absentee|Total)\b", "", left).strip()
                if frag.startswith("("):
                    cur = {"name": [frag], "nums": []}
                    units.append(cur)
                elif frag and cur is not None and frag != "Totals":
                    cur["name"].append(frag)
            if m and cur is not None:
                kind = "ABSENTEE" if "Absentee" in left else "TOTAL" if "Total" in left else "ELECTION DAY"
                cur["nums"].append((kind, [int(x.replace(",", "")) for x in m.group(1).split()]))
        for u in units:
            name = re.sub(r"\s+", " ", " ".join(u["name"])).upper()
            got = dict(u["nums"][:3])
            assert set(got) == {"ELECTION DAY", "ABSENTEE", "TOTAL"} and all(a + b == c for a, b, c in zip(got["ELECTION DAY"], got["ABSENTEE"], got["TOTAL"])), (name, u["nums"])
            for mode in ("ELECTION DAY", "ABSENTEE"):
                for (cand, pty, wi), v in zip(order, got[mode]):
                    rows.append(("19163", "SCOTT", name, "PRES", "", cand, pty, wi, mode, v))
    elif st == "NV":
        fips = county_fips("NV")
        party = {"BIDEN": "DEMOCRAT", "TRUMP": "REPUBLICAN", "JORGENSEN": "LIBERTARIAN", "BLANKENSHIP": "INDEPENDENT AMERICAN"}
        d = pd.read_csv(RAW / "official" / "nv" / "2020" / "2020 General Election Precinct-Level Results.csv", skiprows=2, dtype=str, encoding="latin-1").fillna("")
        d = d[d["Contest"] == "President and Vice President of the United States"]
        for county, place, sel, v in zip(d["Jurisdiction"], d["Precinct"], d["Selection"], d["Votes"]):
            none = sel.strip().lower().startswith("none of these")
            cand = "NONE OF THESE CANDIDATES" if none else " ".join(reversed([x.strip() for x in sel.split(",", 1)])).upper()
            rows.append((fips[re.sub(r"[^a-z]", "", county.lower())], county.upper(), place.strip().upper(), "PRES", "", cand,
                         "" if none else party[sel.split(",")[0].strip()], False, "TOTAL", int(v) if v.strip().isdigit() else 0))   # "*": a count the state hides
    elif st == "ME":
        g = pd.read_excel(RAW / "official" / "me" / "2020" / "presandvisecnty1120.xlsx", sheet_name=0, header=None, dtype=str).fillna("")
        party = {"DEMOCRATIC": "DEMOCRAT", "REPUBLICAN": "REPUBLICAN", "LIBERTARIAN": "LIBERTARIAN", "GREEN INDEPENDENT": "GREEN", "ALLIANCE PARTY": "ALLIANCE"}
        cols = [(j, " ".join(reversed([x.strip() for x in str(g.iat[0, j]).split(",", 1)])).upper(), party[str(g.iat[2, j]).strip().upper()], False) for j in range(2, 7)]
        assert str(g.iat[0, 7]).strip() == "Others"
        cols.append((7, "WRITE-IN", "", True))
        for r in g.iloc[3:].itertuples(index=False):
            code, town = str(r[0]).strip(), str(r[1]).strip()
            if code in ME_COUNTY:
                c = ME_COUNTY[code]
            elif town == "STATE UOCAVA":   # overseas ballots, in no town
                c = "23000"
            else:
                continue
            for j, cand, pty, wi in cols:
                rows.append((c, town.upper(), town.upper(), "PRES", "", cand, pty, wi, "TOTAL", int(float(str(r[j]).replace(",", "") or 0))))
    elif st == "VT":
        g = pd.read_csv(RAW / "official" / "vt" / "2020" / "144513_table.csv", header=None, dtype=str).fillna("")
        t = pd.read_parquet(RAW / "medsl" / "2020" / "by_state" / "VT.parquet", columns=["county", "jurisdiction"]).drop_duplicates()
        county = {re.sub(r"[^a-z]", "", j.lower()): c for j, c in zip(t["jurisdiction"], t["county"])}
        party = {"DEMOCRATIC": "DEMOCRAT"}
        last = list(g.iloc[0]).index("Write-Ins")
        cols = [(j, str(g.iat[0, j]).strip().upper(), party.get(str(g.iat[1, j]).strip().upper(), str(g.iat[1, j]).strip().upper()), False) for j in range(4, last)]
        cols.append((last, "WRITE-IN", "", True))
        for r in g.iloc[2:].itertuples(index=False):
            if r[0] != "City/Town":
                continue
            town = str(r[1]).strip()
            for j, cand, pty, wi in cols:
                rows.append((county[re.sub(r"[^a-z]", "", town.lower().replace("st. ", "saint "))], town.upper(), town.upper(), "PRES", "", cand, pty, wi, "TOTAL", int(str(r[j]).replace(",", "") or 0)))
    elif st == "SD":
        import glob
        import openpyxl
        fips = county_fips("SD")
        ticket = {"TRUMP": ("DONALD J. TRUMP", "REPUBLICAN"), "BIDEN": ("JOSEPH R. BIDEN", "DEMOCRAT"), "JORGENSEN": ("JO JORGENSEN", "LIBERTARIAN")}
        for f in sorted(glob.glob(str(RAW / "official" / "sd" / "2020" / "*.xlsx"))):
            cname = Path(f).stem
            wb = openpyxl.load_workbook(f, read_only=True)
            sheet = list(next(w for w in wb.worksheets if "Presidential Electors" in w.title).iter_rows(values_only=True))
            head = next(i for i, r in enumerate(sheet) if len(r) > 1 and r[1] == "Precinct")
            cols = {j: next(v for k, v in ticket.items() if k in str(x).upper()) for j, x in enumerate(sheet[head]) if j > 1 and x}
            for r in sheet[head + 1:]:
                if not r[1] or str(r[1]).strip().upper() == "TOTALS":
                    continue
                for j, (cand, pty) in cols.items():
                    rows.append((fips[re.sub(r"[^a-z]", "", cname.lower())], cname.upper(), str(r[1]).strip().upper(), "PRES", "", cand, pty, False, "TOTAL", int(r[j] or 0)))
    elif st == "FL":
        import zipfile
        fips = county_fips("FL")
        fips.setdefault("dade", fips.get("miamidade", ""))
        party = {"DEM": "DEMOCRAT", "REP": "REPUBLICAN", "LPF": "LIBERTARIAN", "GRE": "GREEN", "REF": "REFORM", "PSL": "SOCIALISM AND LIBERATION", "CPF": "CONSTITUTION"}
        z = zipfile.ZipFile(RAW / "official" / "fl" / "2020" / "2020-general-election-rev.zip")
        for name in sorted(n for n in z.namelist() if n.endswith("_PctResults20201103.txt")):   # the two "recount" files (Broward, Miami-Dade) are of other contests' recounts and are not read
            for ln in z.read(name).decode("latin-1").splitlines():
                r = ln.split("\t")
                if len(r) < 19 or r[11].strip() != "President of the United States" or r[14].strip().upper() in ("OVERVOTES", "UNDERVOTES"):
                    continue
                pid, pname = r[5].strip(), r[6].strip()
                wi = r[15].strip() == "WRI" or "WRITE" in r[14].upper()
                rows.append((fips[re.sub(r"[^a-z]", "", r[1].lower())], r[1].strip().upper(), pid if pname in ("", pid) else f"{pid}_{pname}".upper(), "PRES", "",
                             "WRITE-IN" if r[14].strip().upper() in ("WRITEINVOTES", "WRITE-IN", "WRITEIN") else r[14].split("/")[0].strip().upper(), "" if wi else party.get(r[15].strip(), r[15].strip()), wi, "TOTAL", int(r[18] or 0)))
    elif st == "AZ":
        import xml.etree.ElementTree as ET
        import zipfile
        fips = county_fips("AZ")
        root = ET.fromstring(zipfile.ZipFile(RAW / "official" / "az" / "2020" / "Results.Detail_2020General.xml.zip").read("Results.Detail_2020General.xml"))
        contest = next(c for c in root.iter("contest") if c.get("contestLongName") == "President of the United States")
        mode = {"Polling Place": "ELECTION DAY", "Early Ballots": "EARLY", "Provisional Ballots": "PROVISIONAL"}
        for ch in contest.iter("choice"):
            wi = ch.get("isWriteIn") == "true"
            last, _, first = ch.get("choiceName").partition(",")
            cand = f"{first.strip()} {last.strip()}".strip().upper()
            for j in ch.iter("jurisdiction"):
                if j.get("name") == "State":
                    continue
                c = fips[re.sub(r"[^a-z]", "", j.get("name").lower())]
                for pr in j.iter("precinct"):
                    parts = [(mode[v.get("voteTypeName")], int(v.get("votes") or 0)) for v in pr.iter("voteType")]
                    if not parts or sum(v for _, v in parts) != int(pr.get("votes") or 0):
                        parts = [("TOTAL", int(pr.get("votes") or 0))]
                    for m, v in parts:
                        rows.append((c, j.get("name").upper(), pr.get("name").strip().upper(), "PRES", "", cand, "" if wi else AZ_PARTY.get(ch.get("party"), ch.get("party") or ""), wi, m, v))
    elif st == "CO":
        import openpyxl
        fips = county_fips("CO")
        party = {"DEMOCRATIC PARTY": "DEMOCRAT", "REPUBLICAN PARTY": "REPUBLICAN", "LIBERTARIAN PARTY": "LIBERTARIAN", "GREEN PARTY": "GREEN"}
        ws = openpyxl.load_workbook(RAW / "official" / "co" / "2020" / "2020GEPrecinctLevelResultsPosted.xlsx", read_only=True).worksheets[0]
        for i, r in enumerate(ws.iter_rows(values_only=True)):
            if i == 0 or str(r[5]).strip() != "President/Vice President":
                continue
            pty = str(r[7] or "").strip().upper()
            rows.append((fips[re.sub(r"[^a-z]", "", str(r[3]).lower())], str(r[3]).strip().upper(), str(r[4]).strip(), "PRES", "", str(r[6]).split("/")[0].strip().upper(),
                         party.get(pty, pty.replace(" PARTY", "")), "WRITE-IN" in pty or "WRITE-IN" in str(r[6]).upper(), "TOTAL", int(r[8] or 0)))
    elif st == "GA":
        import io
        import xml.etree.ElementTree as ET
        import zipfile
        fips = county_fips("GA")
        outer = zipfile.ZipFile(RAW / "official" / "ga" / "2020" / "november_3_2020_-_general_election.zip")
        mode = {"ELECTION DAY VOTES": "ELECTION DAY", "ADVANCED VOTING VOTES": "ADVANCED VOTING", "ABSENTEE BY MAIL VOTES": "ABSENTEE", "PROVISIONAL VOTES": "PROVISIONAL"}
        for name in sorted(n for n in outer.namelist() if n.endswith("-detailxml.zip")):
            root = ET.fromstring(zipfile.ZipFile(io.BytesIO(outer.read(name))).read("detail.xml"))
            county = root.findtext("Region").strip()
            for c in root.iter("Contest"):
                if not re.sub(r"\s+", " ", c.get("text")).strip().startswith("President of the United States"):
                    continue
                for ch in c.iter("Choice"):
                    text = re.sub(r"\s+", " ", ch.get("text")).strip().upper().replace("(I)", " ").strip()
                    pm = re.search(r"\s*\((DEM|REP|LIB|IND|GRN)\)$", text)
                    pty, cand = (pm.group(1), text[:pm.start()].strip()) if pm else ("", text)
                    for vt in ch.iter("VoteType"):
                        for pr in vt.iter("Precinct"):
                            rows.append((fips[re.sub(r"[^a-z]", "", county.lower())], county.upper(), re.sub(r"\s+", " ", pr.get("name")).strip().upper(), "PRES", "", cand,
                                         PARTY_WORD.get(pty, pty), "WRITE" in cand, mode.get(vt.get("name").strip().upper(), vt.get("name").strip().upper()), int(pr.get("votes") or 0)))
    df = pd.DataFrame(rows, columns=COLS).groupby(COLS[:-1], as_index=False)["votes"].sum()
    print(st, 2020, len(df), df[["county", "precinct"]].drop_duplicates().shape[0], "precincts", df.groupby("party")["votes"].sum().sort_values(ascending=False).head(4).to_dict())
    write(st, 2020, df, variant="official")


def minnesota_official(year: int) -> None:
    """Secretary of State official precinct results (sos.state.mn.us/media/1450/2012mngeneralelectionresults_
    official_postrecounts.xlsx — canvass of Nov 27 2012 with the Dec 4 recounts of SD 20 and HD 8B; …/media/1448/
    2014-general-federal-state-results-by-precinct-official.xlsx; Wayback copies, the live site sits behind a
    captcha) → raw/official/mn/{year}.xlsx, sheet "Results": one row per precinct (PCTNAME is the 2024 layer's name),
    MNSENDIST / MNLEGDIST ("10B"), votes by party column MNSEN|MNLEG + IP / R / DFL / WI. There are no names: the R
    and DFL lines take the name in the site's results; IP is "INDEPENDENCE CANDIDATE". No Senate race in 2014."""
    fips = county_fips("MN")
    site = json.loads((ROOT / "data-entry" / "state-leg-results" / f"MN-{year}.json").read_text())
    def nm(ch: str, dist: str, p: str) -> str:
        for c in (site.get(ch, {}).get("districts", {}).get(dist, {}).get("candidates") or []):
            if c.get("party") == p:
                return c["name"].upper()
        return {"R": "REPUBLICAN CANDIDATE", "D": "DFL CANDIDATE"}[p]
    d = pd.read_excel(RAW / "official" / "mn" / f"{year}.xlsx", sheet_name="Results", dtype=str).fillna("")
    rows = []
    for r in d.to_dict("records"):
        if not r["COUNTYNAME"]:
            continue  # the TOTALS row
        c = fips[re.sub(r"[^a-z]", "", r["COUNTYNAME"].lower())]
        for pre, office, ch, dcol in (("MNSEN", "SLDU", "senate", "MNSENDIST"), ("MNLEG", "SLDL", "house", "MNLEGDIST")):
            if f"{pre}TOTAL" not in r or not r[dcol]:
                continue
            dist = r[dcol].strip().lstrip("0")
            for col, party in (("IP", "INDEPENDENCE"), ("R", "REPUBLICAN"), ("DFL", "DEMOCRAT"), ("WI", "")):
                v = int(float(r.get(pre + col) or 0))
                if not v:
                    continue
                name = "WRITE-IN" if col == "WI" else "INDEPENDENCE CANDIDATE" if col == "IP" else nm(ch, dist, "R" if col == "R" else "D")
                rows.append((c, r["COUNTYNAME"].upper(), r["PCTNAME"].strip(), office, dist, name, party, col == "WI", "TOTAL", v))
        # federal and governor columns (2026-12-20, the MGGG pass): prefix + party; the columns carry no names
        for pre, office in (("USPRS", "PRES"), ("USSEN", "USS"), ("USREP", "USH"), ("MNGOV", "GOV")):
            for key, val in r.items():
                col = key[len(pre):]
                if not key.startswith(pre) or col == "TOTAL" or not int(float(val or 0)):
                    continue
                party = {"R": "REPUBLICAN", "DFL": "DEMOCRAT", "IP": "INDEPENDENCE", "LIB": "LIBERTARIAN", "GP": "GREEN", "GR": "GRASSROOTS", "WI": ""}.get(col, col)
                name = "WRITE-IN" if col == "WI" else {("PRES", "DFL"): "BARACK OBAMA", ("PRES", "R"): "MITT ROMNEY"}.get((office, col), f"{party} CANDIDATE")
                rows.append((c, r["COUNTYNAME"].upper(), r["PCTNAME"].strip(), office, r["CONGDIST"].strip().lstrip("0") if office == "USH" else "",
                             name, party, col == "WI", "TOTAL", int(float(val))))
    df = pd.DataFrame(rows, columns=COLS).groupby(COLS[:-1], as_index=False)["votes"].sum()
    print("MN", year, len(df), df.groupby("office")["votes"].sum().to_dict(), "districts", df.groupby("office")["district"].nunique().to_dict())
    write("MN", year, df, variant="official")


MI_OFF = {"1": "PRES", "2": "GOV", "5": "USS", "6": "USH", "7": "SLDU", "8": "SLDL"}  # office codes; 2, 5, 6 added 2026-12-20


def michigan(year: int) -> None:
    """Bureau of Elections precinct results (miboecfr.nictusa.com/cfr/presults/{year}GEN.zip; Wayback copies, the live
    host sits behind a script challenge) → raw/official/mi/{year}/: tab-separated {yy}vote.txt (year, type, office,
    district "00100", status, candidate id, county code, city code, ward, precinct, label, votes), {yy}name.txt
    (office, district, status, candidate id → last, first, middle, party), {yy}city.txt, county.txt. Office 7 =
    State Senator, 8 = State Representative. Precincts are named as in the 2024 layer: "Holland City Ward 4,
    Precinct 009" / "Detroit City Precinct 001"; absentee counting boards (precinct ≥ 900, "AVCB") are spread in
    the county by the builder. No Senate race in 2012."""
    base = RAW / "official" / "mi" / str(year)
    fips = county_fips("MI")
    rd = lambda f: [ln.rstrip("\r\n").split("\t") for ln in open(base / f, encoding="latin-1") if ln.strip()]  # noqa: E731
    county = {r[0].strip(): r[1].strip() for r in rd("county.txt")}
    city = {(r[2].strip(), r[3].strip()): r[4].strip() for r in rd(f"{year}city.txt")}
    names = {}
    for r in rd(f"{year}name.txt"):
        if r[2].strip() in MI_OFF:
            names[(r[2].strip(), r[3].strip(), r[4].strip(), r[5].strip())] = (re.sub(r"\s+", " ", f"{r[7]} {r[8]} {r[6]}").strip().upper(), r[9].strip())
    pw = {"DEM": "DEMOCRAT", "REP": "REPUBLICAN", "LIB": "LIBERTARIAN", "GRN": "GREEN", "UST": "US TAXPAYERS", "NLP": "NATURAL LAW", "NPA": "NO PARTY AFFILIATION"}
    rows = []
    for r in rd(f"{year}vote.txt"):
        office = r[2].strip()
        if office not in MI_OFF or (office in ("5", "6") and r[4].strip() not in ("", "0")):
            continue  # status 8: a partial-term special (2012 House 11, Bentivolio v Curson)
        nm, party = names.get((office, r[3].strip(), r[4].strip(), r[5].strip()), ("", ""))
        cty = county[r[6].strip()]
        town = city.get((r[6].strip(), r[7].strip()), "").title()
        ward, pct = r[8].strip().lstrip("0"), int(r[9] or 0)
        if pct >= 900:
            prec = f"{town} AVCB {pct}"
        else:
            prec = f"{town} Ward {ward}, Precinct {pct:03d}" if ward else f"{town} Precinct {pct:03d}"
        wi = not nm
        ck = re.sub(r"[^a-z]", "", cty.lower())
        rows.append((fips[{"gdtraverse": "grandtraverse"}.get(ck, ck)], town.upper(), prec, MI_OFF[office], "" if MI_OFF[office] in ("PRES", "GOV", "USS") else str(int(r[3][:3])),
                     "WRITE-IN" if wi else nm, "" if wi else pw.get(party, party), wi, "TOTAL", int(r[11] or 0)))
    df = pd.DataFrame(rows, columns=COLS).groupby(COLS[:-1], as_index=False)["votes"].sum()
    print("MI", year, len(df), df.groupby("office")["votes"].sum().to_dict(), "districts", df.groupby("office")["district"].nunique().to_dict(), "unnamed", df.writein.sum())
    write("MI", year, df, variant="official")


def ohio_2014() -> None:
    """Secretary of State 2014 general, precinct by precinct (sos.state.oh.us/SOS/Upload/elections/2014/general/
    precinct.xlsx; Wayback copy, the live file refuses scripts) → raw/official/oh/2014/precinct.xlsx. Row 0 names
    the contest over its first column ("State Senate - District 01", "State House of Representatives - District
    05"), row 1 County, Precinct Code, Precinct Name, …, then "Name (R)" per candidate, row 2 a Total, then one row
    per precinct. The file has no precinct-level write-ins."""
    import openpyxl
    fips = county_fips("OH")
    wb = openpyxl.load_workbook(RAW / "official" / "oh" / "2014" / "precinct.xlsx", read_only=True, data_only=True)
    grid = wb[wb.sheetnames[0]].iter_rows(values_only=True)
    contests, heads = next(grid), next(grid)
    cols, cur = [], None
    for j in range(7, len(heads)):
        if contests[j]:
            cur = re.sub(r"\s+", " ", str(contests[j])).strip()
        m = re.match(r"State (Senate|House of Representatives) - District (\d+)", cur or "")
        sw = None if m or not cur else statewide_contest(cur)  # "U.S. House of Representatives - District 01", "Governor/Lieutenant Governor": 2026-12-20
        if (m or sw) and heads[j]:
            cols.append((j, *(sw or ("SLDU" if m.group(1) == "Senate" else "SLDL", str(int(m.group(2))))), str(heads[j]).strip()))
    rows = []
    for r in grid:
        if not r[0] or r[0] == "Total" or not r[2]:
            continue
        for j, office, dist, head in cols:
            v = r[j]
            if not v:
                continue
            pm = re.search(r"\(([A-Z]+)\)\s*$", head)
            party = {"R": "REPUBLICAN", "D": "DEMOCRAT", "L": "LIBERTARIAN", "G": "GREEN", "C": "CONSTITUTION"}.get(pm.group(1), "") if pm else ""
            rows.append((fips[re.sub(r"[^a-z]", "", str(r[0]).lower())], str(r[0]).upper(), str(r[2]).strip().upper(), office, dist,
                         re.sub(r"\s*\([A-Z]+\)\s*$", "", head).upper(), party, False, "TOTAL", int(v)))
    df = pd.DataFrame(rows, columns=COLS).groupby(COLS[:-1], as_index=False)["votes"].sum()
    print("OH 2014", len(df), df.groupby("office")["votes"].sum().to_dict(), "districts", df.groupby("office")["district"].nunique().to_dict())
    write("OH", 2014, df, variant="official")


def tennessee(year: int) -> None:
    """Secretary of State precinct totals (share.tn.gov/sos/election/results/2012-11/November2012.xlsx, Wayback copy;
    sos-tn-gov-files.s3.amazonaws.com/20141104_PrecinctTotals.xlsx) → raw/official/tn/{year}.xlsx. One row per
    precinct × contest with ten candidate slots. 2012: District column, OFFICENAME "Tennessee Senate District",
    names ". Dennis Powers - (R)", Tally{n}. 2014: OFFICENAME "Tennessee House of Representatives District 12",
    RNAME{n}, PARTY{n} spelled out, PVTALLY{n}. Precinct names are the 2024 layer's."""
    fips = county_fips("TN")
    d = pd.read_excel(RAW / "official" / "tn" / f"{year}.xlsx", dtype=str).fillna("")
    d = d[d["OFFICENAME"].map(lambda t: bool(re.match(r"Tennessee (Senate|House of Representatives) District", t) or statewide_contest(t)))]  # president, House, Senate, governor added 2026-12-20
    pw = {"R": "REPUBLICAN", "D": "DEMOCRAT", "I": "INDEPENDENT", "G": "GREEN", "C": "CONSTITUTION", "L": "LIBERTARIAN",
          "REPUBLICAN": "REPUBLICAN", "DEMOCRATIC": "DEMOCRAT", "INDEPENDENT": "INDEPENDENT", "GREEN": "GREEN", "CONSTITUTION": "CONSTITUTION"}
    rows = []
    for r in d.to_dict("records"):
        sw = None if r["OFFICENAME"].startswith("Tennessee") else statewide_contest(r["OFFICENAME"])
        office = sw[0] if sw else "SLDU" if "Senate" in r["OFFICENAME"] else "SLDL"
        dist = "" if office in ("PRES", "USS", "GOV") else (sw[1] or r["District"]) if sw else r["District"] if year == 2012 else re.search(r"(\d+)\s*$", r["OFFICENAME"]).group(1)
        dist = str(int(float(dist))) if dist else ""
        for k in range(1, 11):
            if year == 2012:
                raw, v = r.get(f"BName{k}", ""), r.get(f"Tally{k}", "")
                pm = re.search(r"-\s*\(([A-Z]+)\)\s*$", raw)
                party = pm.group(1) if pm else ""
                name = re.sub(r"\s*-\s*\([A-Z]+\)\s*$", "", raw).lstrip(". ").strip()
            else:
                name, party, v = r.get(f"RNAME{k}", "").strip(), r.get(f"PARTY{k}", "").strip().upper(), r.get(f"PVTALLY{k}", "")
            if not name:
                continue
            wi = "write" in name.lower()
            rows.append((fips[re.sub(r"[^a-z]", "", r["COUNTY"].lower())], r["COUNTY"].upper(), r["PRECINCT"].strip(), office, dist,
                         "WRITE-IN" if wi else re.sub(r"\s+", " ", name).upper(), "" if wi else pw.get(party, party), wi, "TOTAL", int(float(v or 0))))
    df = pd.DataFrame(rows, columns=COLS).groupby(COLS[:-1], as_index=False)["votes"].sum()
    print("TN", year, len(df), df.groupby("office")["votes"].sum().to_dict(), "districts", df.groupby("office")["district"].nunique().to_dict())
    write("TN", year, df, variant="official")


def rhode_island(year: int) -> None:
    """Board of Elections results files (www.ri.gov/election/results/{year}/general_election/data/rigen{year}l.zip,
    the long layout) → raw/official/ri/rigen{year}l.asc, fixed width: contest 1-4, candidate 5-7, precinct 8-11,
    total votes 12-17, election-day and mail 18-29, party 48-50, district type 51-53 (SEN / REP), district 54-57,
    contest title, candidate 114-151, precinct name 152-181 ("Providence 2801"). The 4-digit precinct is the 2024
    layer's name; its county comes from the layer, else from the town."""
    anchor = json.loads((ROOT / "data-entry" / "precincts" / "anchors" / "RI.json").read_text())["precincts"]
    by_code, by_town = {}, {}
    for a in anchor.values():
        by_code[str(a["name"])] = str(a["county"])
        by_town[re.sub(r"[^a-z]", "", str(a["geoid"]).rsplit(" ", 1)[0].lower())] = str(a["county"])
    cname = {"44001": "BRISTOL", "44003": "KENT", "44005": "NEWPORT", "44007": "PROVIDENCE", "44009": "WASHINGTON"}
    rows = []
    for ln in open(RAW / "official" / "ri" / f"rigen{year}l.asc", encoding="latin-1"):
        kind = ln[50:53]
        sw = statewide_contest(ln[57:113].strip())  # president, House, Senate, governor added 2026-12-20
        if sw:
            kind = sw[0]
        elif kind not in ("SEN", "REP"):
            continue
        pc, party, cand, pname = ln[7:11], ln[47:50].strip(), ln[113:151].strip(), ln[151:181].strip()
        dist = sw[1] if sw else str(int(ln[53:57]))
        if not sw and not re.search(r"GENERAL ASSEMBLY", ln[57:113]):
            continue
        if pname.upper().startswith("FEDERAL"):
            continue  # president-only ballots ("Federal District"), placed in no town: left out
        c = by_code.get(pc) or by_town[re.sub(r"[^a-z]", "", pname.rsplit(" ", 1)[0].lower())]
        wi = "WRITE" in cand.upper()
        rows.append((c, cname[c], pc, kind if sw else "SLDU" if kind == "SEN" else "SLDL", dist, "WRITE-IN" if wi else re.sub(r"\s+", " ", cand).upper(),
                     "" if wi else {"DEM": "DEMOCRAT", "REP": "REPUBLICAN", "IND": "INDEPENDENT", "MOD": "MODERATE", "LIB": "LIBERTARIAN"}.get(party, party), wi, "TOTAL", int(ln[11:17])))
    df = pd.DataFrame(rows, columns=COLS).groupby(COLS[:-1], as_index=False)["votes"].sum()
    print("RI", year, len(df), df.groupby("office")["votes"].sum().to_dict(), "districts", df.groupby("office")["district"].nunique().to_dict())
    write("RI", year, df, variant="official")


def district_of_columbia(year: int) -> None:
    """D.C. Board of Elections certified results CSV, one row per precinct and candidate (2026-12-20, the
    Harvard pass): electionresults.dcboe.org/Downloads/Reports/November_6_2012_General_and_Special_Election_
    Certified_Results.csv. Only the president is a tracked office in D.C."""
    path = RAW / "official" / "dc" / str(year) / "November_6_2012_General_and_Special_Election_Certified_Results.csv"
    d = pd.read_csv(path, dtype=str)
    d = d[d["CONTEST_NAME"].str.startswith("PRESIDENT AND VICE PRESIDENT")].copy()
    party = {"DEM": "DEMOCRAT", "REP": "REPUBLICAN", "LIB": "LIBERTARIAN", "STG": "GREEN"}
    wi = d["CANDIDATE"].str.upper().str.contains("WRITE")
    out = pd.DataFrame({
        "county": "11001", "jurisdiction": "DC", "precinct": "Precinct " + d["PRECINCT_NUMBER"].str.strip(),
        "office": "PRES", "district": "", "candidate": d["CANDIDATE"].str.strip(),
        "party": d["PARTY"].fillna("").map(lambda x: party.get(x.strip(), x.strip())),
        "writein": wi, "mode": "TOTAL", "votes": pd.to_numeric(d["VOTES"].str.replace(",", ""), errors="coerce").fillna(0).astype(int)})
    write("DC", year, out, variant="official")


def wyoming(year: int) -> None:
    """Secretary of State county precinct-by-precinct workbooks (sos.wyo.gov/Elections/Docs/{year}/Results/General/
    2012_Wyoming_General_Results.zip, 2014_Wyoming_General_Election_Results.zip) → raw/official/wy/{year}/
    {year}_{County}_County_General_PbP.xlsx (the _TBC files hold only ballots cast). Row 0 names the contest
    ("Senate District 4") over its first column, row 1 the candidates ("Tony \\nRoss (R)"), then Write-Ins, Over
    Votes, Under Votes; one row per polling place ending in its precinct code ("… Park 1-1", the 2024 layer's
    "01-01"), and a Total row."""
    import glob
    fips = county_fips("WY")
    rows = []
    for f in sorted(glob.glob(str(RAW / "official" / "wy" / str(year) / "*_County_General_PbP.xlsx"))):
        cname = re.match(rf"{year}_(.+)_County_General_PbP", Path(f).stem).group(1).replace("_", " ")
        d = pd.read_excel(f, sheet_name=0, header=None, dtype=str)
        cols, cur = [], None
        for j in range(1, d.shape[1]):
            h = d.iat[0, j]
            if isinstance(h, str) and h.strip():
                m = re.match(r"(Senate|House)\s+District\s+(\d+)", h.strip())  # Sublette: "House  District 20"
                cur = (("SLDU" if m.group(1) == "Senate" else "SLDL"), str(int(m.group(2)))) if m else statewide_contest(h.split("\n")[0])  # statewide added 2026-12-20
                if cur and re.search(r"(?i)romney|obama", str(d.iat[1, j])):
                    cur = ("PRES", "")  # Fremont 2012 heads the president's columns "United States Senator"
            c = d.iat[1, j]
            if cur and isinstance(c, str) and c.strip() and not re.match(r"(?i)(over|under)\s*votes", c.strip()):
                cols.append((j, *cur, re.sub(r"\s+", " ", c).strip()))
        for r in range(2, d.shape[0]):
            place = str(d.iat[r, 0]).strip()
            if place in ("nan", "") or place.lower().startswith("total"):
                continue
            pm = re.search(r"(\d+)-(\d+)\s*$", place)
            prec = f"{int(pm.group(1)):02d}-{int(pm.group(2)):02d}" if pm else place
            for j, office, dist, cand in cols:
                v = str(d.iat[r, j]).strip().replace(",", "")
                if not re.fullmatch(r"\d+(\.0)?", v):
                    continue
                wi = cand.lower().startswith("write")
                pt = re.search(r"\(([A-Z]+)\)\s*$", cand)
                rows.append((fips[re.sub(r"[^a-z]", "", cname.lower())], cname.upper(), prec, office, dist,
                             "WRITE-IN" if wi else re.sub(r"\s*\([A-Z]+\)\s*$", "", cand).upper(),
                             "" if wi or not pt else {"R": "REPUBLICAN", "D": "DEMOCRAT", "L": "LIBERTARIAN", "C": "CONSTITUTION", "I": "INDEPENDENT", "CP": "COUNTRY"}.get(pt.group(1), pt.group(1)),
                             wi, "TOTAL", int(float(v))))
    df = pd.DataFrame(rows, columns=COLS).groupby(COLS[:-1], as_index=False)["votes"].sum()
    print("WY", year, len(df), df.groupby("office")["votes"].sum().to_dict(), "districts", df.groupby("office")["district"].nunique().to_dict(), "counties", df.county.nunique())
    write("WY", year, df, variant="official")


def wisconsin(year: int) -> None:
    """Government Accountability Board ward-by-ward canvass (elections.wi.gov/sites/default/files/Ward%20by%20Ward_
    11.6.12.xls; …/11.4.2014%20Election%20Results%20-%20all%20offices%20w%20x%20w%20report.xlsx; Wayback copies, the
    live site sits behind a bot check) → raw/official/wi/{year}/ward_by_ward.xls[x]. One contest a sheet: title
    ("ASSEMBLY - DISTRICT 1", "STATE SENATE - DISTRICT 2") in column 0 near the top, a party row and a candidate
    row (last SCATTERING), then rows county (first row of each county only), reporting unit ("TOWN OF EATON Wards
    1-2", read by the builder's ward matcher), Total Votes Cast, votes. County/Office Totals rows dropped."""
    import glob
    fips = county_fips("WI")
    f = glob.glob(str(RAW / "official" / "wi" / str(year) / "ward_by_ward.xls*"))[0]
    rows = []
    # 2012 governor (2026-12-20): the June 5 recall, the site's 2012 governor race. GAB "Ward Results_6.5.12 Recall
    # Election_all offices_post sen 21 recount.xls" (Wayback 20140507074609) → raw/official/wi/2012/recall/, same layout,
    # contest title "GOVERNOR". Its recall Senate sheets are not read (the site holds November's legislature).
    files = [f] + (glob.glob(str(RAW / "official" / "wi" / "2012" / "recall" / "*.xls")) if year == 2012 else [])
    for f, sh in [(f_, sh_) for f_ in files for sh_ in pd.ExcelFile(f_).sheet_names]:
        d = pd.read_excel(f, sheet_name=sh, header=None, dtype=str)
        title = next(((i, str(d.iat[i, 0]).strip()) for i in range(min(15, d.shape[0])) if re.match(r"(ASSEMBLY|STATE SENATE|CONGRESSIONAL) [-–] DISTRICT \d+|GOVERNOR(/LIEUTENANT GOVERNOR)?$|US SENATOR$|President of the United States$", str(d.iat[i, 0]).strip())), None)
        if not title:
            continue
        ti, t = title
        m = re.match(r"(ASSEMBLY|STATE SENATE) [-–] DISTRICT (\d+)", t)
        # president, Senate, House and the 2014 governor are in the same workbook (2026-12-20, the MGGG pass)
        cg = re.match(r"CONGRESSIONAL [-–] DISTRICT (\d+)", t)
        office, dist = (("SLDU" if m.group(1) == "STATE SENATE" else "SLDL"), m.group(2)) if m else ("USH", cg.group(1)) if cg else ("PRES" if t.startswith("President") else "USS" if t == "US SENATOR" else "GOV", "")
        if (year, office, dist) == (2012, "SLDU", "33"):
            continue  # the special-election primary for Zipperer's seat (Farrow v. Kapenga, both R), not a regular race
        hi = next((i for i in range(ti + 1, min(ti + 12, d.shape[0])) if any(str(v).strip() == "Total Votes Cast" for v in d.iloc[i])), None)
        if hi is None:
            print("  WI: no header row on", sh, t)
            continue
        cands = [(j, str(d.iat[hi + 1, j]).strip(), str(d.iat[hi, j]).strip()) for j in range(3, d.shape[1]) if pd.notna(d.iat[hi + 1, j]) and str(d.iat[hi + 1, j]).strip()]
        county = None
        for r in range(hi + 2, d.shape[0]):
            c0, unit = d.iat[r, 0], d.iat[r, 1]
            if pd.notna(c0) and str(c0).strip() and "Totals" not in str(c0):
                county = str(c0).strip()
            if pd.isna(unit) or not str(unit).strip() or "Totals" in str(c0) or "Totals" in str(unit):
                continue
            for j, cand, party in cands:
                v = d.iat[r, j]
                if pd.isna(v) or not str(v).strip():
                    continue
                wi = cand.upper() == "SCATTERING"
                if office in ("PRES", "USS", "USH", "GOV"):  # a ticket is two lines, the running mate second; named write-ins are write-ins
                    wi = wi or bool(re.search(r"\(WRITE[- ]IN\)", cand.upper()))
                    cand = cand.split("\n")[0]
                rows.append((fips[re.sub(r"[^a-z]", "", county.lower())], county.upper(), re.sub(r"\s+", " ", str(unit)).strip().upper(), office, dist,
                             "WRITE-IN" if wi else re.sub(r"\s+", " ", cand).upper(), "" if wi else {"REP": "REPUBLICAN", "DEM": "DEMOCRAT", "IND": "INDEPENDENT", "LIB": "LIBERTARIAN", "WGR": "GREEN", "CON": "CONSTITUTION"}.get(party.upper(), party.upper()),
                             wi, "TOTAL", int(float(v))))
    df = pd.DataFrame(rows, columns=COLS).groupby(COLS[:-1], as_index=False)["votes"].sum()
    print("WI", year, len(df), df.groupby("office")["votes"].sum().to_dict(), "districts", df.groupby("office")["district"].nunique().to_dict())
    write("WI", year, df, variant="official")


def missouri_by_county(year: int) -> None:
    """Secretary of State official returns by county (sos.mo.gov/CMSImages/ElectionResultsStatistics/
    OfficialResults11-6-12.pdf, …11-4-14.pdf; Wayback copies, the live site blocks scripts) → raw/official/mo/
    {year}.pdf, read with pdftotext -layout. Blocks "State Senator - District 3" / "State Representative - District
    1": a header of party and candidate names wrapped over several lines, one line per county ("St. Louis City",
    and Kansas City, its own election authority), a Total line; the last figure is the row total. Candidates are
    put in column order by where their surname sits in the header, from the site's results (which give party).
    Kansas City goes to whichever of Jackson / Clay / Platte / Cass the district otherwise has (Jackson if none).
    Each county figure is a COUNTY FLOATING line; there is no statewide precinct file."""
    import subprocess
    fips = county_fips("MO")
    fips["stlouiscity"], fips["stlouis"] = "29510", "29189"
    site = json.loads((ROOT / "data-entry" / "state-leg-results" / f"MO-{year}.json").read_text())
    pdf = RAW / "official" / "mo" / f"{year}.pdf"
    txt = pdf.with_suffix(".txt")
    if not txt.exists():
        subprocess.run(["pdftotext", "-layout", str(pdf), str(txt)], check=True)
    lines = txt.read_text().replace("\f", "\n").split("\n")
    num = r"\d[\d,]*"
    rows, bad = [], []
    i = 0
    while i < len(lines):
        m = re.match(r"^\s*State (Senator|Representative) - District (\d+)\b", lines[i])
        if not m:
            i += 1
            continue
        office, ch, dist = ("SLDU", "senate", m.group(2)) if m.group(1) == "Senator" else ("SLDL", "house", m.group(2))
        head, body = [], []
        j = i + 1
        while j < len(lines) and not re.match(rf"^\s*[A-Z][A-Za-z. ]+?\s{{2,}}{num}(\s|$)", lines[j]):
            head.append(lines[j])
            j += 1
        while j < len(lines) and re.match(rf"^\s*[A-Z][A-Za-z. ]+?\s{{2,}}{num}(\s|$)", lines[j]):
            body.append(lines[j])
            j += 1
        i = j
        cands = site.get(ch, {}).get("districts", {}).get(dist, {}).get("candidates") or []
        htxt = "\n".join(head).upper()
        pos = []
        for c in cands:
            sur = re.sub(r",? (JR|SR|II|III|IV)\.?$", "", c["name"].upper()).split()[-1]
            best = None
            for part in dict.fromkeys([sur, sur.split("-")[-1]]):  # "Chappelle-" / "Nadal" wrap over two lines
                for hl in head:
                    k = hl.upper().find(part)
                    if k >= 0:
                        best = k + len(part) if best is None else min(best, k + len(part))
                if best is not None:
                    break
            pos.append((best, c))
        found = sorted([(p_, c) for p_, c in pos if p_ is not None], key=lambda t: t[0])
        data = [(re.match(r"^\s*(.+?)\s{2,}", ln).group(1).strip(), [int(v.replace(",", "")) for v in re.findall(num, ln[re.match(r"^\s*(.+?)\s{2,}", ln).end():])]) for ln in body]
        data = [(cn, v) for cn, v in data if cn != "Total"]
        if not data:
            continue
        ncol = len(data[0][1]) - 1
        if ncol != len(found):
            # a candidate the site leaves out (a minor party, a write-in): place every name by the column edges of
            # the first county line, and name the leftover columns from the header words above them
            ln0 = body[0]
            edges = [mm.end() for mm in re.finditer(num, ln0[re.match(r"^\s*(.+?)\s{2,}", ln0).end():])]
            off = re.match(r"^\s*(.+?)\s{2,}", ln0).end()
            edges = [e + off for e in edges][:ncol]
            slots: list = [None] * ncol
            for p_, c in found:
                k = min(range(ncol), key=lambda e: abs(edges[e] - p_))
                if slots[k] is None:
                    slots[k] = c
            for k in range(ncol):
                if slots[k] is None:
                    words = [t.group(0) for hl in head for t in re.finditer(r"\S+(?: \S+)*", hl)
                             if min(range(ncol), key=lambda e: abs(edges[e] - t.end())) == k and abs(edges[k] - t.end()) < 14]
                    words = [w for w in words if not re.search(r"(?i)total|official|secretary|returns|general election|\d", w)]
                    slots[k] = {"name": " ".join(words) or f"CANDIDATE {k + 1}", "party": "O"}
            found = [(None, c) for c in slots]
            bad.append((office, dist, ncol, [c["name"] for _, c in found]))
        cset = {re.sub(r"[^a-z]", "", cn.lower()) for cn, _ in data}
        kc = next((k for k in ("jackson", "clay", "platte", "cass") if k in cset), "jackson")
        for cn, vals in data:
            k = re.sub(r"[^a-z]", "", cn.lower())
            k = kc if k == "kansascity" else k
            for (_, c), v in zip(found, vals[:ncol]):
                rows.append((fips[k], cn.upper(), "COUNTY FLOATING", office, dist, c["name"].upper(),
                             {"D": "DEMOCRAT", "R": "REPUBLICAN", "L": "LIBERTARIAN"}.get(c.get("party"), "OTHER"), False, "TOTAL", v))
    for b in bad:
        print("  MO", year, "a column the site does not name:", b)
    df = pd.DataFrame(rows, columns=COLS).groupby(COLS[:-1], as_index=False)["votes"].sum()
    print("MO", year, len(df), df.groupby("office")["votes"].sum().to_dict(), "districts", df.groupby("office")["district"].nunique().to_dict())
    write("MO", year, df, variant="official")


def _ak_sovc(pdf: Path) -> list[tuple]:
    """One Alaska 2012 statement-of-votes PDF → (precinct, contest, candidate, votes) rows. Read from pdftotext -bbox
    word boxes: candidate headers are set sideways (a column's words share an x, read bottom to top); every contest
    group runs "Reg. Voters", "Total Votes", candidates, "Write-In Votes", and the contest titles sit above the groups
    in the same left-to-right order; a figure belongs to the column whose x is nearest."""
    import html
    import subprocess
    out = subprocess.run(["pdftotext", "-bbox", str(pdf), "-"], capture_output=True, text=True, check=True).stdout
    rows = []
    for page in out.split("<page ")[1:]:
        words = [(float(a), float(b), float(c), float(d), html.unescape(t)) for a, b, c, d, t in
                 re.findall(r'<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)</word>', page)]
        side = [w for w in words if 6.5 <= (w[2] - w[0]) <= 8.0 and (w[3] - w[1]) > 1.15 * (w[2] - w[0])]  # sideways: one line-height wide
        flat = [w for w in words if w not in side]
        cols: dict[int, list] = {}
        for w in side:
            cols.setdefault(round(w[0]), []).append(w)
        heads = sorted((x, " ".join(t[4] for t in sorted(ws, key=lambda t: -t[3]))) for x, ws in cols.items())
        # merge columns a point or two apart
        merged = []
        for x, t in heads:
            if merged and x - merged[-1][0] < 3:
                merged[-1] = (merged[-1][0], merged[-1][1] + " " + t)
            else:
                merged.append((x, t))
        heads = merged
        if not heads:
            continue
        top = min(w[1] for w in side)
        lines: dict[int, list] = {}
        for w in flat:
            lines.setdefault(round(w[1]), []).append(w)
        titles = []
        for y, ws in sorted(lines.items()):
            if y >= top - 15:  # a short header word ("M.", "Jr.") set level sits just above the data
                continue
            ws = sorted(ws)
            # titles: runs of upper-case words separated by a gap
            run, last = [], None
            for w in ws:
                if last is not None and w[0] - last > 20:
                    titles.append((run[0][0], " ".join(r[4] for r in run)))
                    run = []
                run.append(w)
                last = w[2]
            if run:
                titles.append((run[0][0], " ".join(r[4] for r in run)))
        titles = sorted(t for t in titles if re.fullmatch(r"[A-Z0-9 .,()'-]{4,}", t[1]) and not re.search(r"(?i)state of alaska|november|official|general election|results", t[1]))
        groups, gi = [], -1
        for x, t in heads:
            if t.startswith("Reg. Voters") or t == "Reg. Voters":
                if not groups or groups[-1][1] or len(groups[-1][2]) > 0:
                    groups.append([x, None, []])
            if groups:
                groups[-1][2].append((x, t))
        for g, (tx, tt) in zip(groups, titles):
            g[1] = tt
        colmap = [(x, g[1], t) for g in groups for x, t in g[2]]
        for y, ws in sorted(lines.items()):
            if y <= top:
                continue
            ws = sorted(ws)
            first_x = min(x for x, _, _ in colmap) if colmap else 0
            name = " ".join(w[4] for w in ws if w[2] < first_x - 5)
            name = re.sub(r"^(District \d+)\s*-\s*", r"\1 - ", name)  # the HD34 recount prints "District 34- Question"
            if not re.match(r"^(\d{2}-\d{3} |District \d+ - )", name):
                continue
            for w in ws:
                if w[2] < first_x - 5 or not re.fullmatch(r"[\d,]+", w[4]):
                    continue
                cx = (w[0] + w[2]) / 2
                x, contest, head = min(colmap, key=lambda c: abs(c[0] - cx))
                if contest and re.match(r"(SENATE|HOUSE) DISTRICT|US PRESIDENT$|US REPRESENTATIVE$", contest) and head not in ("Reg. Voters", "Total Votes", "Cards Cast", "% Turnout"):
                    rows.append((name, contest, head, int(w[4].replace(",", ""))))
    return rows


def alaska_2012() -> None:
    """Division of Elections 2012 general statements of votes cast, one PDF per House district (elections.alaska.gov/
    results/12GENR/data/sovc/hd{1..40}.pdf) and the official recounts that replace two races (SOVC-HD34-Recount.pdf,
    Senate-J-sovc-Official.pdf) → raw/official/ak/2012/. No precinct text file exists for 2012. Rows are precincts
    ("01-135 Chena Lakes") and each district's Absentee / Question / Early Voting lines; headers "Coghill, John B.
    Jr. (REP)". Boroughs as for 2014 (_ak_county)."""
    base = RAW / "official" / "ak" / "2012"
    got = []
    for n in range(1, 41):
        for pre, contest, head, v in _ak_sovc(base / f"hd{n}.pdf"):
            if contest in ("HOUSE DISTRICT 34", "SENATE DISTRICT J"):
                continue
            got.append((pre, contest, head, v))
    for f in ("12GENR_SOVC-HD34-Recount.pdf", "12GENR_Senate-J-sovc-Official.pdf"):
        want = "HOUSE DISTRICT 34" if "HD34" in f else "SENATE DISTRICT J"
        got += [r for r in _ak_sovc(base / f) if r[1] == want]
    rows = []
    for pre, contest, head, v in got:
        m = re.fullmatch(r"(SENATE|HOUSE) DISTRICT (\w+)", contest)
        sw = {"US PRESIDENT": ("PRES", ""), "US REPRESENTATIVE": ("USH", "1")}.get(contest)  # added 2026-12-20 (Harvard pass)
        pm = re.search(r"\(([A-Z]+)\)\s*$", head)
        wi = "write" in head.lower()
        name = re.sub(r"\s*\([A-Z]+\)\s*$", "", head)
        last, _, first = name.partition(",")
        rows.append(("", "", pre, *(sw or ("SLDU" if m.group(1) == "SENATE" else "SLDL", m.group(2))), "WRITE-IN" if wi else f"{first.strip()} {last.strip()}".strip().upper(),
                     "" if wi or not pm else {"DEM": "DEMOCRAT", "REP": "REPUBLICAN", "LIB": "LIBERTARIAN", "NA": "NONPARTISAN", "NP": "NONPARTISAN"}.get(pm.group(1), pm.group(1)), wi, "TOTAL", v))
    df = pd.DataFrame(_ak_county(rows, 2012), columns=COLS).groupby(COLS[:-1], as_index=False)["votes"].sum()
    print("AK 2012", len(df), df.groupby("office")["votes"].sum().to_dict(), "districts", df.groupby("office")["district"].nunique().to_dict(), "boroughs", df["county"].nunique())
    write("AK", 2012, df, variant="official")


def ohio_2012() -> None:
    """Secretary of State 2012 general, statewide by precinct (ohiosos.gov/globalassets/elections/2012/gen/
    2012statewidebyprecinct.xlsx; the live site refuses scripts, the Wayback copy is used) → raw/official/oh/2012/.
    Sheet "General Assembly": row 1 names the contest over its first candidate column, row 2 the candidates
    ("Cliff Hite (R)"), then a statewide Total and Percentage row and one row per precinct. Absentee and provisional
    ballots are inside the precinct rows. An unexpired-term race counts only for a seat with no regular race."""
    import openpyxl
    fips = county_fips("OH")
    wb = openpyxl.load_workbook(RAW / "official" / "oh" / "2012" / "2012statewidebyprecinct.xlsx", read_only=True, data_only=True)
    rows = []
    for sheet in ("General Assembly", "U.S. Congress", "President"):  # U.S. Senate and House, president added 2026-12-20
        grid = wb[sheet].iter_rows(values_only=True)
        contests, heads = next(grid), next(grid)
        cols = []
        cur = None
        for j in range(8, len(heads)):
            if contests[j]:
                cur = re.sub(r"\s+", " ", str(contests[j])).strip()
            if cur and heads[j]:
                cols.append((j, cur, str(heads[j]).strip()))
        regular = {re.match(r"State (Senator|Representative) - District (\d+)", c).groups() for _, c, _ in cols if "Unexpired" not in c and re.match(r"State (Senator|Representative) - District (\d+)", c)}
        for r in grid:
            if not r[0] or r[0] in ("Total", "Percentage") or not r[1]:
                continue
            for j, contest, head in cols:
                m = re.match(r"State (Senator|Representative) - District (\d+)", contest)
                fed = None if m else statewide_contest(contest)
                if not (m or fed) or (m and "Unexpired" in contest and m.groups() in regular):
                    continue
                v = r[j]
                if not v:
                    continue
                pm = re.search(r"\((R|D|L|G|C|WI|[A-Z]+)\)\s*\*?$", head)
                party = {"R": "REPUBLICAN", "D": "DEMOCRAT", "L": "LIBERTARIAN", "G": "GREEN", "C": "CONSTITUTION"}.get(pm.group(1), "") if pm else ""
                rows.append((fips[re.sub(r"[^a-z]", "", str(r[0]).lower())], str(r[0]).upper(), str(r[1]).strip().upper(), fed[0] if fed else "SLDU" if m.group(1) == "Senator" else "SLDL",
                             fed[1] if fed else str(int(m.group(2))), re.sub(r"\s*\([A-Z]+\)\s*\*?$", "", head).upper(), party, bool(pm and pm.group(1) == "WI"), "TOTAL", v))
    df = pd.DataFrame(rows, columns=COLS)
    print("OH 2012", len(df), df.assign(v=pd.to_numeric(df["votes"])).groupby(["office", "party"])["v"].sum().to_dict())
    write("OH", 2012, df, variant="official")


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
    if re.match(r"state sen(at|\b)", n, re.I):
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
    # A seat with only a special that day (state senate 21) is a race of its own: left out here, as in the other states.
    regular = {(o, s) for (o, _), seats in seat_of.items() for s in seats}
    alone = df["office"].isin(["USH", "SLDU", "SLDL"]) & ~pd.Series(list(zip(df["office"], df["district"])), index=df.index).isin(regular)
    print("special only, left out:", df[alone].groupby(["office", "district"])["votes"].sum().to_dict())
    df = df[~alone]
    print("FL 2026", df["county"].nunique(), "of 67 counties", len(df), df.groupby("office")["votes"].sum().to_dict())
    print("parties:", df["party"].value_counts().to_dict())
    if len(left):
        print("no district found, left out:", sorted(nodist)[:20], int(left["votes"].sum()), "votes")
    if short:
        print("withheld cells (county total minus precinct lines):", sum(x[3] for x in short), "votes;", sorted(short, key=lambda x: -x[3])[:6])
    write("FL", 2026, df)
    certified_counties_2026("FL")   # Pinellas and Osceola refuse scripts; Miami-Dade shows its recounted House 27 as a certificate only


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
    if (st, year) in (("PA", 2012), ("PA", 2014), ("IL", 2014), ("MO", 2012), ("MO", 2014), ("KS", 2014), ("NE", 2012), ("NE", 2014)):
        import official_precincts_2012_2014 as op  # the states' own precinct files (2026-12-21); the county-level readers below remain for reference
        {"PA": op.pennsylvania_precincts, "IL": op.illinois_precincts, "MO": op.missouri_precincts, "KS": op.kansas_precincts, "NE": op.nebraska_precincts}[st](year)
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
    elif st == "VA" and year in (2012, 2013, 2014, 2015):
        virginia_civera(year)
    elif (st, year) == ("VA", 2020):
        president_2020(st)
    elif st == "VA":
        virginia(year)
    elif (st, year) == ("KS", 2022):
        kansas_house_2022()
    elif st == "OK" and year in (2012, 2014, 2020):
        oklahoma_2014(year)
    elif st == "GA" and year in (2012, 2014):
        georgia_clarity(year)
    elif (st, year) in (("AZ", 2012), ("AZ", 2014), ("AZ", 2016)):
        arizona_counties(year)
    elif (st, year) == ("KS", 2012):
        kansas_2012()
    elif (st, year) == ("KS", 2014):
        kansas_2014()
    elif st == "MD" and year in (2012, 2014):
        maryland_2014(year)
    elif (st, year) in (("NV", 2012), ("NV", 2014)):
        nevada(year)
    elif st == "MO" and year in (2012, 2014):
        missouri_by_county(year)
    elif st == "WI" and year in (2012, 2014):
        wisconsin(year)
    elif st == "WY" and year in (2012, 2014):
        wyoming(year)
    elif (st, year) == ("DC", 2012):
        district_of_columbia(year)
    elif st == "RI" and year in (2012, 2014):
        rhode_island(year)
    elif st == "CA" and year in (2012, 2014, 2022):
        california_sov(year)
    elif st == "TX" and year in (2012, 2014, 2020):
        texas_tlc(year)
    elif st in ("MN", "WA", "CA", "AK") and year == 2020:
        open_files_2020(st)
    elif st in ("KS", "HI", "DE", "MD", "ND", "DC", "MA", "CT", "AL", "PA", "RI", "WI", "OH", "VA", "WY", "SD", "FL", "AZ", "CO", "GA", "IA", "NV", "ME", "VT", "MI", "MS") and year == 2020:
        president_2020(st)
    elif st == "TN" and year in (2012, 2014, 2020):
        tennessee(year)
    elif (st, year) == ("OH", 2014):
        ohio_2014()
    elif st == "MI" and year in (2012, 2014):
        michigan(year)
    elif st == "MN" and year in (2012, 2014):
        minnesota_official(year)
    elif st == "NC" and year in (2012, 2014, 2020):
        north_carolina(year)
    elif (st, year) == ("AK", 2012):
        alaska_2012()
    elif (st, year) == ("AK", 2014):
        alaska_2014()
    elif st == "DE" and year in (2012, 2014):
        delaware(year)
    elif st == "HI" and year in (2012, 2014):
        hawaii(year)
    elif st == "FL" and year in (2012, 2014):
        florida_dos(year)
    elif st == "CO" and year in (2012, 2014):
        colorado(year)
    elif st == "NY" and year in (2012, 2014):
        new_york_by_county(year)
    elif st == "OR" and year in (2012, 2014):
        oregon_by_county(year)
    elif st == "NE" and year in (2012, 2014):
        nebraska_by_county(year)
    elif st == "KY" and year in (2012, 2014):
        kentucky_by_county(year)
    elif st == "PA" and year in (2012, 2014):
        pennsylvania(year)
    elif (st, year) == ("MS", 2015):
        mississippi_2015()
    elif st == "UT" and year in (2012, 2014):
        utah_by_county(year)
    elif st == "IN" and year in (2012, 2014):
        indiana_by_county(year)
    elif st == "IL" and year in (2012, 2014):
        illinois_by_county(year)
    elif st == "FL" and year == 2018:
        florida_senate_18_2018("--dry" in sys.argv)
    elif st == "NJ" and year in (2017, 2021):
        new_jersey_governor(year)
    elif st == "NJ" and year in (2013, 2015):
        new_jersey(year)
        if year == 2013:
            new_jersey_federal(2013)  # the governor, appended
    elif st == "KY" and year == 2015:
        kentucky_2015()
    elif st == "MS" and year in (2012, 2014):
        mississippi_certified(year)
    elif st == "NJ" and year in (2012, 2014):
        new_jersey_federal(year)
    elif st == "CT" and year in (2012, 2014):
        connecticut(year)
    elif st == "NH" and year in (2012, 2014):
        new_hampshire(year)
    elif st == "ME" and year in (2012, 2014):
        maine(year)
    elif (st, year) == ("IA", 2012):
        iowa_2012()
    elif st == "WA" and year in (2012, 2014):
        washington(year)
    elif (st, year) == ("WA", 2022):
        washington_2022()
    elif (st, year) == ("IA", 2022):
        iowa_2022()
    elif (st, year) == ("WI", 2024):
        wisconsin_2024()
    elif st == "SC" and year in (2012, 2014):
        south_carolina_2012(year)
    elif (st, year) == ("AL", 2014):
        alabama_2014()
    elif (st, year) == ("AL", 2012):
        alabama_2012()
    elif (st, year) == ("IA", 2014):
        iowa_2014()
    elif st == "WV" and year in (2012, 2014):
        west_virginia_2012(year)
    elif st == "NM" and year in (2012, 2014):
        new_mexico(year)
    elif (st, year) == ("OH", 2012):
        ohio_2012()
    else:
        sys.exit(f"no adapter for {st} {year}")


if __name__ == "__main__":
    main()
