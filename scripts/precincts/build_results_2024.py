#!/usr/bin/env python3
"""2024 precinct results from the vote columns already inside the RDH 2024 files, plus the coverage manifest.

For every state with an anchor layer this reads the attributes of the same RDH layer the anchor was
built from, sums the candidate columns of each office into D / R / other per precinct, and writes

  data-entry/precincts/built/{ST}/2024.json (site_files.py; the standard build takes it in)   positional arrays in pid order:
        { "year": 2024, "n": N, "offices": { "PRES": [[d, r, o], …], "USH": …, … },
          "districts": { "USH": ["03", …], "SLDU": …, "SLDL": … } }     (district carrying the precinct's votes)
  data/precincts/coverage.json              the grid the /audit/precincts page and, later, the public
                                            precinct page read: one status per state × year × office.

Statuses: "na" (no such contest), "missing" (contest held, nothing loaded), "loaded" (precinct votes in,
statewide sum differs from the site's own county/district totals by more than the tolerance, or no
truth to compare), "reconciled" (statewide D and R sums within RECONCILE_TOL of the site's totals).

Run again after any anchor rebuild: results are positional by pid.

  python3 scripts/precincts/build_results_2024.py            # all states
  python3 scripts/precincts/build_results_2024.py AZ TX      # selected (coverage file is merged)
"""
from __future__ import annotations

import csv
import datetime as dt
import json
import re
import sys
import zipfile
from collections import defaultdict
from pathlib import Path

import numpy as np
import pandas as pd
import pyogrio

sys.path.insert(0, str(Path(__file__).parent))
import site_files as SF  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
PRE = ROOT / "data-entry" / "precincts"
RAW_RDH = PRE / "raw" / "rdh"
ANCHORS = PRE / "anchors"
COVERAGE = ROOT / "data" / "precincts" / "coverage.json"

YEAR = 2024
OFFICES = ["PRES", "USS", "USSS", "GOV", "USH", "SLDU", "SLDL"]  # USSS = a U.S. Senate special held beside the regular race
YEARS = [2012, 2013, 2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026]
# Statewide D and R precinct sums must each sit within this share of the site's two-party total.
RECONCILE_TOL = 0.005

STATES = [
    "AL","AK","AZ","AR","CA","CO","CT","DE","DC","FL","GA","HI","ID","IL","IN","IA","KS","KY","LA","ME",
    "MD","MA","MI","MN","MS","MO","MT","NE","NV","NH","NJ","NM","NY","NC","ND","OH","OK","OR","PA","RI",
    "SC","SD","TN","TX","UT","VT","VA","WA","WV","WI","WY",
]

# RDH prefixes → office. District contests drop the year (10-character DBF field limit).
PREFIX = [("G24PRE", "PRES"), ("G24USS", "USS"), ("S24USS", "USSS"), ("G24GOV", "GOV"), ("GCON", "USH"), ("GSU", "SLDU"), ("GSL", "SLDL")]
# Wisconsin (LTSB layout): {office}{party}24.
WI_PREFIX = {"PRE": "PRES", "USS": "USS", "USH": "USH", "WSS": "SLDU", "WSA": "SLDL"}
# New York (Rosenblatt layout): district offices are party totals, G24CON{D,R,O}.
NY_AGG = {"G24CON": "USH", "G24SU": "SLDU", "G24SL": "SLDL"}


# Party letters that are wrong in the source file (checked against certified results).
PARTY_FIX = {
    # RDH's WV file codes every U.S. House candidate "R": Reed (D) and Holden (I) in WV-01, Wendelin (D) in WV-02.
    "WV": {"GCON01RREE": "D", "GCON01RHOL": "I", "GCON02RWEN": "D"},
    # NM House 9: Patricia Lundstrom is a Democrat (unopposed); the file codes her "R".
    "NM": {"GSL09RLUN": "D"},
    # Washington House: Justin Greywolf (11, Pos. 2) stated a Libertarian preference and Kristina Mitchell (21, Pos. 2)
    # "Conservative"; the file codes both "R".
    "WA": {"GSL112RGRE": "O", "GSL212RMIT": "O"},
}
# Single-winner offices are stored the way the rest of the site stores them: a Democratic-slot and a
# Republican-slot candidate per contest (see slot_columns). Legislative offices are party sums, because
# multi-member districts and fusion lines make "the" Democrat ill-defined.
SLOT_OFFICES = {"PRES", "USS", "USSS", "GOV", "USH"}
MEDSL_OFFICE = {"US PRESIDENT": "PRES", "US SENATE": "USS", "GOVERNOR": "GOV", "US HOUSE": "USH", "STATE SENATE": "SLDU", "STATE HOUSE": "SLDL"}
# States/offices the RDH file does not carry, filled from the MEDSL 2024 state file by precinct-name match.
MEDSL_FILL = {"KS": ["USH", "SLDU", "SLDL"], "DC": ["PRES"]}
# Offices where the RDH file leaves out some contests (TX: uncontested seats): MEDSL supplies the
# districts that have no votes in the RDH columns.
MEDSL_SUPPLEMENT = {"TX": ["USH", "SLDU", "SLDL"]}
# Documented reasons a cell differs from the site's totals. Shown on the tracker; status "explained"
# when the difference is a known convention, "loaded" (with the note) when the site's figure looks wrong.
EXPLAINED = {
    ("AK", "USH"): "Ranked-choice race: precincts carry first-choice votes; the site's total is a later round.",
    ("MN", "SLDU"): "Only the SD45 special election was held; the site has no statewide Senate row for 2024.",
    ("LA", "USH"): "LA-04 was Republican against Republican: the runner-up sits in the D slot here, as in the CA and WA top-two races; the site leaves that slot empty for Louisiana.",
    ("TX", "SLDL"): "Uncontested seats are missing from the RDH file and come from MEDSL by precinct-name match; about 4% of those votes did not match a precinct.",
    ("NY", "SLDU"): "District 22: Simcha Felder ran unopposed on both major-party lines. The site keeps his Republican-line (46,468) and Democratic-line (28,531) votes apart; the precinct file counts all of them as Democratic. District 42: 6,694 Conservative-line votes for a different candidate sit in the file's Republican total. The other 61 districts match the state canvass.",
    ("KY", "SLDU"): "SD29 was a write-in-only contest: the winner's votes are in the write-in bucket, not a party column.",
}
SITE_SUSPECT = {
    ("NY", "SLDL"): "After the fusion rule both sides credit all party lines to the candidate; the precinct file (party totals only, compiled from county boards) still differs from the state canvass by about 1% in each direction.",
    ("NY", "USH"): "Precinct sums are about 0.7% above the site's totals for both parties.",
    ("IL", "SLDL"): "24 districts differ by 1-4% in both directions; cause not yet identified.",
    ("ME", "USH"): "Precinct sums run about 0.7% above the site's House county file, the same gap corrected in Maine's legislative results (overseas ballots); the House county file has not been corrected yet.",
    ("WA", "SLDL"): "Republican sum 0.6% above the site; same-party top-two contests are counted by party here.",
}
RAW_MEDSL = PRE / "raw" / "medsl" / "2024"


def _fold(x: str) -> str:
    import unicodedata
    return "".join(c for c in unicodedata.normalize("NFKD", x) if not unicodedata.combining(c)).upper().replace("'", "")


def nebraska_party_fix() -> dict[str, str]:
    """Nebraska's legislature is nonpartisan on the ballot; every candidate has a known affiliation, which
    the site's district file already records. Give each RDH column that candidate's party (user rule)."""
    path = ROOT / "data-entry" / "state-leg-results" / "NE-2024.json"
    layer = rdh_layer("NE")
    if not path.exists() or not layer:
        return {}
    site = json.loads(path.read_text()).get("senate", {}).get("districts", {})
    by = {re.sub(r"^0+", "", k): v.get("candidates", []) for k, v in site.items()}
    out: dict[str, str] = {}
    for col in pyogrio.read_info(layer)["fields"]:
        if not col.startswith("GSU") or len(col) < 7:
            continue
        rest = col[3:]
        dist, tag = re.sub(r"^0+", "", rest[:-4]), _fold(rest[-3:])
        for c in by.get(dist, []):
            toks = [t for t in re.split(r"[\s\-]+", _fold(c.get("name", "")).replace(".", "")) if t and t not in ("JR", "SR", "II", "III")]
            if toks and (toks[-1].startswith(tag) or "".join(toks[-2:]).startswith(tag)):
                out[col] = {"D": "D", "R": "R"}.get(c.get("party"), "I")
                break
    return out


def classify(st: str, col: str) -> tuple[str, str, str, str] | None:
    """Vote column → (office, district code or '', party letter, candidate tag), or None."""
    if st == "WI":
        m = re.match(r"^(PRE|USS|USH|WSS|WSA)([A-Z0-9]+)24$", col)
        if not m or m.group(2) == "TOT":
            return None
        p = m.group(2)
        return WI_PREFIX[m.group(1)], "", "D" if p == "DEM" else "R" if p == "REP" else "O", p
    if st == "NY":
        m = re.match(r"^(G24CON|G24SU|G24SL)([DRO])$", col)
        if m:
            return NY_AGG[m.group(1)], "", m.group(2), m.group(2)
    for pre, office in PREFIX:
        if col.startswith(pre) and len(col) >= len(pre) + 3:
            rest = col[len(pre):]
            # {district}{party}{3-letter name}; a few surnames are 2 letters (GA "GCON04RYU"), which
            # shows up as a digit where the party letter should be.
            n = 3 if len(rest) >= 4 and not rest[-4].isdigit() else 2
            if office in ("PRES", "USS", "USSS", "GOV"):
                n = len(rest) - 1
            if st == "NE" and "NE" not in PARTY_FIX:
                PARTY_FIX["NE"] = nebraska_party_fix()
            party = PARTY_FIX.get(st, {}).get(col, rest[-n - 1])
            return office, rest[: -n - 1], party, rest[-n:]
    return None


IND_AS_DEM = {"KIN", "SAN"}  # Angus King (ME), Bernie Sanders (VT)


def slot_columns(cands: list[tuple[str, str, int]]) -> tuple[str | None, str | None]:
    """cands = [(column, party letter, total votes)] for ONE contest → (D-slot column, R-slot column).

    The site's convention for single-winner races: the R slot is the leading Republican; the D slot is
    the Democrat (King and Sanders in their races), or with no Democrat on the ballot the leading
    independent (Osborn), or failing that the leading minor-party candidate. With no Republican on the ballot the R slot
    is the runner-up (a same-party general, or the leading minor candidate against an unopposed Democrat)."""
    live = sorted([c for c in cands if c[2] > 0], key=lambda c: -c[2])
    # Write-in and scatter buckets ("O", "W") never fill a slot: an unopposed race keeps an empty side.
    named = [c for c in live if c[1] not in ("O", "W")]
    reps = [c for c in named if c[1] == "R"]
    non = [c for c in named if c[1] != "R"]
    r = reps[0] if reps else None
    # D slot: the Democrat, unless an independent outpolled them (King, Sanders). A minor-party candidate
    # (Libertarian, Green...) takes the slot only when no Democrat or independent ran (Alaska 2016:
    # Metcalfe (D) holds it although Miller (L) finished ahead).
    dem = next((c for c in non if c[1] == "D"), None)
    ind = next((c for c in non if c[1] in ("I", "N", "U")), None)
    # An independent displaces a Democrat only for the two who sit with the Democrats (IND_AS_DEM); in
    # Alaska 2016 Stock (I) outpolled Metcalfe (D) and Metcalfe keeps the slot, as on the site.
    aligned = next((c for c in non if c[1] in ("I", "N", "U") and c[0][-3:].upper() in IND_AS_DEM), None)
    d = (aligned if aligned and (not dem or aligned[2] > dem[2]) else dem) or ind or (non[0] if non else None)
    # Same-party generals (CA, WA top-two; LA when two of one party lead): the runner-up takes the empty slot.
    if d is None and len(reps) > 1:
        d = reps[1]
    if r is None and len(non) > 1:
        r = non[1]
    return (d[0] if d else None), (r[0] if r else None)


def rdh_layer(st: str) -> str | None:
    zips = sorted(RAW_RDH.glob(f"{st.lower()}_2024_gen_prec*.zip")) + sorted(RAW_RDH.glob(f"{st.lower()}_2024*.zip"))
    if not zips:
        return None
    z = zips[0]
    with zipfile.ZipFile(z) as zf:
        names = [n for n in zf.namelist() if n.lower().endswith((".shp", ".geojson"))]
    pick = next((n for n in names if "_all" in n.lower()), None) or next((n for n in names if not re.search(r"_(cong|sldu|sldl)", n.lower())), None)
    return f"/vsizip/{z}/{pick}" if pick else None


def _key(s: str) -> str:
    return re.sub(r"[^a-z0-9]", "", str(s).lower())


def medsl_fill(st: str, meta: dict, pids: list[int], wanted: list[str], skip: dict[str, set[str]] | None = None) -> tuple[dict, dict, dict]:
    """Offices from the MEDSL state file, matched to anchor precincts by (county, normalized name)."""
    path = next(iter(sorted(RAW_MEDSL.glob(f"2024-{st.lower()}-precinct-general.*"))), None)
    if not path:
        return {}, {}, {}
    df = pd.read_csv(path, sep=None, engine="python", dtype=str)
    df["votes"] = pd.to_numeric(df["votes"], errors="coerce").fillna(0)
    df["office_code"] = df["office"].map(MEDSL_OFFICE)
    df = df[df["office_code"].isin(wanted) & (df["stage"].str.upper() == "GEN") & (df["special"].str.upper() != "TRUE")]
    # anchor lookup: county + name, where KS anchor names are "County-Precinct"
    idx: dict[tuple[str, str], int] = {}
    for i, p in enumerate(pids):
        a = meta["precincts"][str(p)]
        nm = a["name"]
        idx[(a["county"], _key(nm))] = i
        if "-" in nm:
            idx.setdefault((a["county"], _key(nm.split("-", 1)[1])), i)
        m = re.search(r"(\d+)$", nm)
        if m:
            idx.setdefault((a["county"], m.group(1).lstrip("0") or "0"), i)
    df["county5"] = df["county_fips"].str.zfill(5)
    # Last resort: the trailing 4 characters (TX: MEDSL "1010766" = county key + VTD "0766", anchor "201-0766").
    # A lettered precinct ("152180A" in Bexar, "75101N" in Fayette) is on the map under its own letter
    # ("029-2180A", "149-101N"): the same trailing characters, compared without regard to case.
    def _row_of(c: str, p: str) -> int:
        p = str(p)
        for k in (_key(p), p.lstrip("0"), p[-4:], _key(p[-5:]), _key(p[-4:])):
            if (c, k) in idx:
                return idx[(c, k)]
        return -1
    df["row"] = [_row_of(c, p) for c, p in zip(df["county5"], df["precinct"])]
    df["letter"] = df["party_simplified"].map({"DEMOCRAT": "D", "REPUBLICAN": "R"}).fillna("O")
    df.loc[df["writein"].str.upper() == "TRUE", "letter"] = "W"
    df["district"] = df["district"].fillna("").str.replace(r"^0+(?=\d)", "", regex=True)
    offices, districts, sums = {}, {}, {}
    for office in wanted:
        o = df[df["office_code"] == office]
        if skip is not None:
            o = o[~o["district"].isin(skip.get(office, set()))]
        if o.empty:
            continue
        total = float(o["votes"].sum())
        matched = o[o["row"] >= 0]
        n = len(pids)
        d = [0] * n
        r = [0] * n
        oth = [0] * n
        dist = [""] * n
        o = o.assign(cand=o["district"] + "|" + o["candidate"].fillna("") + "|" + o["letter"])
        for district, grp in o.groupby("district"):
            if office in SLOT_OFFICES:
                tot = grp.groupby(["cand", "letter"])["votes"].sum().reset_index()
                dcol, rcol = slot_columns([(c, l, int(v)) for c, l, v in zip(tot["cand"], tot["letter"], tot["votes"])])
            m = grp[grp["row"] >= 0]
            for row, cand, letter, v in zip(m["row"], m["cand"], m["letter"], m["votes"]):
                v = int(round(v))
                if office in SLOT_OFFICES:
                    (d if cand == dcol else r if cand == rcol else oth)[row] += v
                else:
                    (d if letter == "D" else r if letter == "R" else oth)[row] += v
                if v and district:
                    dist[row] = str(district).zfill(2)
        offices[office] = [[a, b, c] for a, b, c in zip(d, r, oth)]
        if any(dist):
            districts[office] = dist
        sums[office] = {"d": sum(d), "r": sum(r), "o": sum(oth), "precincts_with_votes": sum(1 for a, b, c in zip(d, r, oth) if a + b + c > 0),
                        "matched": round(float(matched["votes"].sum()) / total, 4) if total else 0.0, "src": "medsl-2024", "basis": "slot" if office in SLOT_OFFICES else "party"}
    return offices, districts, sums


def wisconsin_districts(meta: dict, pids: list[int]) -> dict[str, list[str]]:
    """District of every Wisconsin ward for the U.S. House, state Senate and Assembly, from the reporting units of
    the Elections Commission's 2024 ward-by-ward report ("Village of HOBART Wards 1-7" → Hobart's wards 1 to 7;
    the map names them "HOBART - V 0001"). A ward no unit names keeps a blank."""
    path = PRE / "raw" / "medsl" / "2024" / "by_state" / "WI.official.parquet"
    if not path.exists():
        return {}
    df = pd.read_parquet(path)
    df = df[df["office"].isin(["USH", "SLDU", "SLDL"])][["county", "precinct", "office", "district"]].drop_duplicates()
    def muni(name: str) -> str:  # the two files' spellings: "MT. STERLING" / "MOUNT STERLING", "SAINT LAWRENCE" / "ST. LAWRENCE"
        k = re.sub(r"[^A-Z]", "", re.sub(r"\bMT\b\.?", "MOUNT", re.sub(r"\bSAINT\b", "ST", name.upper())))
        return {"FONTANA": "FONTANAONGENEVALAKE"}.get(k, k)

    ward: dict[tuple[str, str, str, int], dict[str, int]] = defaultdict(dict)  # a split ward carries a letter ("011A")
    for i, p in enumerate(pids):
        a = meta["precincts"][str(p)]
        m = re.fullmatch(r"(.+) - ([CTV]) (\d+)([A-Z]?)", a["name"])
        if m:
            ward[(a["county"], muni(m.group(1)), m.group(2), int(m.group(3)))][m.group(4)] = i
    out = {o: [""] * len(pids) for o in ("USH", "SLDU", "SLDL")}
    units = missed = 0
    for county, name, office, district in zip(df["county"], df["precinct"], df["office"], df["district"]):
        m = re.match(r"^(CITY|TOWN|VILLAGE) OF (.+?) WARDS? (.+)$", name)
        hits: list[int] = []
        if m:
            nums: set[tuple[int, str]] = set()
            for x, lx, y, ly in re.findall(r"(\d+)([A-Z]?)\b(?:\s*-\s*(\d+)([A-Z]?)\b)?", m.group(3)):
                if y and not lx and int(x) < int(y) < int(x) + 300:
                    nums |= {(n_, "") for n_ in range(int(x), int(y))} | {(int(y), ly)}
                else:
                    nums |= {(int(x), lx)} | ({(int(y), ly)} if y else set())
            for n_, letter in nums:
                w = ward.get((county, muni(m.group(2)), m.group(1)[0], n_), {})
                # the unit's own letter; a unit with no letter is the unlettered ward, or all of a ward the map holds only in parts
                hits += [w[letter]] if letter in w else list(w.values()) if not letter else []
        units += 1
        missed += not hits
        for i in hits:
            out[office][i] = str(int(district)).zfill(3 if office == "SLDL" else 2)
    print(f"  WI districts from the ward-by-ward report: {units} unit lines, {missed} named no ward on the map")
    # A ward the report names under no unit (17: wards made after the report's list, Greenleaf 2, Beaver Dam 29,
    # Mauston 8, Brodhead 1 in Rock County among them) takes the district the ward file itself carries for it
    # (the Legislative Technology Services Bureau's CONG_DIST, SLDL_DIST, SLDU_DIST: equal to the report's on
    # all but 5 of 7,069 named wards). State Senate only where that district was on the 2024 ballot.
    layer = rdh_layer("WI")
    if layer:
        wf = pyogrio.read_dataframe(layer, read_geometry=False)
        own = {("55" + str(c).zfill(3), str(l).upper()): (cd, hd, sd) for c, l, cd, hd, sd in zip(wf["COUNTYFP"], wf["LABEL"], wf["CONG_DIST"], wf["SLDL_DIST"], wf["SLDU_DIST"])}
        on_ballot = {o: {x for x in out[o] if x} for o in out}
        filled = 0
        for i, p in enumerate(pids):
            if out["USH"][i]:
                continue
            a = meta["precincts"][str(p)]
            row = own.get((a["county"], a["name"].upper()))
            if not row:
                continue
            for o, v in zip(("USH", "SLDL", "SLDU"), row):
                lab = str(int(v)).zfill(3 if o == "SLDL" else 2)
                if not out[o][i] and lab in on_ballot[o]:
                    out[o][i] = lab
            filled += 1
        print(f"  WI wards the report does not name, given the ward file's own district: {filled}")
    return out


def new_york_districts(meta: dict, pids: list[int]) -> tuple[dict[str, list[str]], int]:
    """District of every New York precinct for the U.S. House, state Senate and Assembly.

    New York City: the Board of Elections' own results by election district (new_york_city_2024.py, which writes the table read
    here). The file names the city's precincts "AD 77 ED 1" (a few hold two: "AD 87 EDs 33 & 36"); a precinct whose election
    districts are not all in one district keeps a blank.

    Everywhere else, and a city precinct the Board's files do not settle: the district columns the precinct file itself carries
    (Congress, Senate, Assembly), as Wisconsin's unnamed wards take the ward file's. Measured 2026-12-26: equal to the Board's in
    13,256 of 13,257 city comparisons, and the districts they give add up to within 0.1% of the certified race in all 26
    congressional, 61 of 63 Senate and 149 of 150 Assembly districts. Returns the lists and the number of precincts named by
    the Board."""
    out = {o: [""] * len(pids) for o in ("USH", "SLDU", "SLDL")}
    path = PRE / "raw" / "official" / "ny" / "2024" / "nyc_ed_districts.csv"
    table = {}
    if path.exists():
        import csv
        table = {(r["county"], int(r["ad"]), int(r["ed"])): r for r in csv.DictReader(open(path, newline=""))}
    lab = lambda o, v: str(int(v)).zfill(3 if o == "SLDL" else 2)  # noqa: E731
    named = mixed = 0
    for i, p in enumerate(pids):
        a = meta["precincts"][str(p)]
        m = re.fullmatch(r"AD (\d+) EDs? ([\d &,]+)", a["name"])
        if not m or a["county"] not in ("36005", "36047", "36061", "36081", "36085"):
            continue
        rows = [table.get((a["county"], int(m.group(1)), int(e))) for e in re.findall(r"\d+", m.group(2))]
        if not rows or any(r is None for r in rows):
            continue
        named += 1
        for o in out:
            labs = {lab(o, r[o.lower()]) for r in rows if r[o.lower()]}
            if len(labs) == 1:
                out[o][i] = labs.pop()
            elif labs:
                mixed += 1
    own_filled = clash = 0
    layer = rdh_layer("NY")
    if layer:
        wf = pyogrio.read_dataframe(layer, read_geometry=False)
        own: dict[tuple[str, str], tuple | None] = {}
        for c, n_, cd, sd, ad in zip(wf["COUNTYFP"], wf["EDName"], wf["Congress"], wf["Senate"], wf["Assembly"]):
            k = ("36" + str(int(c)).zfill(3), str(n_))
            v = (cd, sd, ad)
            own[k] = v if own.get(k, v) == v else None  # one name twice in a county with different districts: not used
        for i, p in enumerate(pids):
            a = meta["precincts"][str(p)]
            row = own.get((a["county"], a["name"]))
            if not row:
                continue
            took = False
            for o, v in zip(("USH", "SLDU", "SLDL"), row):
                if out[o][i]:
                    clash += out[o][i] != lab(o, v)
                elif v and int(v) > 0:
                    out[o][i] = lab(o, v)
                    took = True
            own_filled += took
    print(f"  NY districts: {named} city precincts named by the Board of Elections' election-district files ({mixed} in two districts of one office, left to the file); "
          f"{own_filled} precincts given the precinct file's own district; {clash} where the Board and the file differ (the Board's kept)")
    return out, named


def build_state(st: str) -> dict | None:
    meta_path = ANCHORS / f"{st}.json"
    if not meta_path.exists():
        return None
    meta = json.loads(meta_path.read_text())
    pids = sorted(int(p) for p in meta["precincts"])
    geoid_of = {int(p): v["geoid"] for p, v in meta["precincts"].items()}
    offices: dict[str, list[list[int]]] = {}
    districts: dict[str, list[str]] = {}
    split: dict[str, list[list]] = {}
    sums: dict[str, dict] = {}
    src = []
    layer = rdh_layer(st) if meta["source_kind"] == "rdh" else None
    if layer:
        src.append("rdh-2024")
        df = pyogrio.read_dataframe(layer, read_geometry=False)
        cols = {c.upper(): c for c in df.columns}
        idcol = cols.get("UNIQUE_ID") or cols.get("PRECINCT")
        df["_id"] = df[idcol].astype(str)
        dup = df["_id"].duplicated(keep=False)
        if dup.any():  # mirror build_anchor's de-duplication
            df.loc[dup, "_id"] = df.loc[dup, "_id"] + "#" + df.loc[dup].groupby("_id").cumcount().add(1).astype(str)
        df = df.set_index("_id")
        order = [geoid_of[p] for p in pids]
        missing = [g for g in order if g not in df.index]
        if missing:
            sys.exit(f"{st}: {len(missing)} anchor precincts not found in the RDH attributes, e.g. {missing[:3]}")
        df = df.loc[order]

        # office → district → [(column, party letter)]
        contests: dict[str, dict[str, list[tuple[str, str]]]] = defaultdict(lambda: defaultdict(list))
        for c in df.columns:
            k = classify(st, c)
            if k:
                contests[k[0]][k[1]].append((c, k[2]))
        for office in OFFICES:
            if office not in contests:
                continue
            vote_cols = [c for cs in contests[office].values() for c, _ in cs]
            v = df[vote_cols].apply(pd.to_numeric, errors="coerce").fillna(0)
            totals = v.sum(axis=0)
            aggregated = st in ("NY", "WI")  # party totals, no candidate columns
            slot = office in SLOT_OFFICES and not (aggregated and office != "PRES" and st == "NY") and not (st == "WI")
            dcols: list[str] = []
            rcols: list[str] = []
            per_dist: dict[str, tuple[list[str], list[str], list[str]]] = {}  # district → (D cols, R cols, all cols)
            for dist, cs in contests[office].items():
                if slot:
                    dc, rc = slot_columns([(c, p, int(totals[c])) for c, p in cs])
                    dl, rl = ([dc] if dc else []), ([rc] if rc else [])
                else:
                    dl, rl = [c for c, p in cs if p == "D"], [c for c, p in cs if p == "R"]
                dcols += dl
                rcols += rl
                if dist:
                    per_dist[dist] = (dl, rl, [c for c, _ in cs])
            d = v[dcols].sum(axis=1) if dcols else pd.Series(0, index=df.index)
            r = v[rcols].sum(axis=1) if rcols else pd.Series(0, index=df.index)
            o = v.sum(axis=1) - d - r
            d, r, o = d.round().astype(int), r.round().astype(int), o.round().astype(int)
            offices[office] = [[int(a), int(b_), int(c_)] for a, b_, c_ in zip(d, r, o)]
            sums[office] = {"d": int(d.sum()), "r": int(r.sum()), "o": int(o.sum()), "precincts_with_votes": int(((d + r + o) > 0).sum()), "src": "rdh-2024", "basis": "slot" if slot else "party"}
            named = {dist: [c for c, _ in cs] for dist, cs in contests[office].items() if dist}
            if named:
                per = pd.DataFrame({dist: v[cs].sum(axis=1) for dist, cs in named.items()})
                top = per.idxmax(axis=1).where(per.max(axis=1) > 0, "")
                districts[office] = [str(x) for x in top]
                sums[office]["districts"] = int((per.sum(axis=0) > 0).sum())
                # A precinct that voted in more than one district's race: each district's own part,
                # [precinct index, district, D, R, other], as build_results_medsl.py writes them. The row above
                # is the sum and the label the larger part; lib/stateLegDistrictRows.ts and the district maps read these.
                multi = np.flatnonzero((per > 0).sum(axis=1).to_numpy() > 1)
                if len(multi):
                    entries = []
                    for j in multi:
                        for dist, (dl, rl, al) in per_dist.items():
                            tot = float(v[al].iloc[j].sum())
                            if tot <= 0:
                                continue
                            dd = int(round(float(v[dl].iloc[j].sum()))) if dl else 0
                            rr = int(round(float(v[rl].iloc[j].sum()))) if rl else 0
                            entries.append([int(j), str(dist), dd, rr, int(round(tot)) - dd - rr])
                    split[office] = entries

    if st in MEDSL_SUPPLEMENT:
        have = {o: {re.sub(r"^0+(?=\d)", "", k) for k in set(districts.get(o, [])) if k} for o in MEDSL_SUPPLEMENT[st]}
        mo, md, ms = medsl_fill(st, meta, pids, [o for o in MEDSL_SUPPLEMENT[st] if o in offices], skip=have)
        for o, rows in mo.items():
            offices[o] = [[a + x, b + y, c + z] for (a, b, c), (x, y, z) in zip(offices[o], rows)]
            if o in md:
                districts[o] = [cur or new for cur, new in zip(districts[o], md[o])]
            for k in ("d", "r", "o"):
                sums[o][k] += ms[o][k]
            sums[o]["precincts_with_votes"] = sum(1 for a, b, c in offices[o] if a + b + c > 0)
            sums[o]["src"] = "rdh-2024+medsl-2024"
            sums[o]["matched"] = ms[o]["matched"]
        if mo:
            src.append("medsl-2024")

    wanted = [o for o in MEDSL_FILL.get(st, []) if o not in offices or sums[o]["d"] + sums[o]["r"] + sums[o]["o"] == 0]
    if wanted:
        mo, md, ms = medsl_fill(st, meta, pids, wanted)
        offices.update(mo)
        districts.update(md)
        sums.update(ms)
        if mo:
            src.append("medsl-2024")

    if st == "WI":
        # The RDH file holds party totals per ward and no district. The Elections Commission's ward-by-ward report
        # (split_official.py WI 2024) files every reporting unit under its contest: each ward takes its unit's district.
        for o, lab in wisconsin_districts(meta, pids).items():
            if o in offices:
                districts[o] = lab
                sums[o]["districts"] = len({x for x in lab if x})
        src.append("wi-official-2024")

    if st == "NY":
        # The RDH file holds party totals per election district and no candidate. New York City's Board of Elections posts every
        # contest by election district (new_york_city_2024.py): the city's precincts take their districts from it. The other
        # counties take the district columns of the precinct file itself until their boards' files are read.
        labs, named = new_york_districts(meta, pids)
        for o, lab in labs.items():
            if o in offices and any(lab):
                districts[o] = lab
                sums[o]["districts"] = len({x for x in lab if x})
        if named:
            src.append("nyc-boe-2024")

    import crosswalk_log  # the record of how the votes are moved (crosswalk_log.py): read-only, changes no figure
    xlog = crosswalk_log.Log(st, YEAR, "build_results_2024")
    # 2024 is the base: the shapes are the base precincts, and the record is the votes as read for each of them.
    xlog.lines([], [], [], [], pids[0], len(pids), len(pids), identity=True, shape_source="the base precincts", starts_at="votes per base precinct")
    for o, rws in offices.items():
        cols3 = [np.array([r[k] for r in rws], dtype=np.int64) for k in range(3)]
        xlog.begin(o)
        xlog.shape_votes(cols3, {"all": "the source's columns for this office"})
        xlog.save(o, cols3, sums[o].get("src", "+".join(src)), basis=sums[o]["basis"])
    SF.built(st, YEAR).write_text(json.dumps({"year": YEAR, "st": st, "n": len(pids), "first_pid": pids[0], "offices": offices, "districts": districts, "basis": {o: sums[o]["basis"] for o in offices}, "src": src, **({"split": split} if split else {})}, separators=(",", ":")) + "\n")
    return {"n": len(pids), "offices": sums}


# ---------------------------------------------------------------------------------------------
# Truth and applicability from the files the site already holds.

def _num(v: str) -> int:
    try:
        return int(float(v))
    except (TypeError, ValueError):
        return 0


def house_certified() -> dict[tuple[int, str, str], tuple[int, int]]:
    """(year, state, district number as text, at-large = "1") → certified (Dem, Rep) votes, 2012-2024."""
    out = {}
    with open(ROOT / "data-entry" / "house_past_results.csv", newline="") as f:
        for row in csv.DictReader(f):
            y = int(row["year"])
            if 2012 <= y <= 2024 and y % 2 == 0:
                tail = row["district_name"].split("-")[-1]
                out[(y, row["state_abbr"], str(int(tail)) if tail.isdigit() else "1")] = (_num(row["dem_votes"]), _num(row["rep_votes"]))
    return out


def load_truth() -> dict:
    """truth[year][office][state] = {'d': …, 'r': …}; presence also defines which contests were held."""
    t: dict = defaultdict(lambda: defaultdict(dict))
    de = ROOT / "data-entry"

    def add(year: int, office: str, st: str, d: int, r: int) -> None:
        cur = t[year][office].setdefault(st, {"d": 0, "r": 0})
        cur["d"] += d
        cur["r"] += r

    with open(ROOT / "data" / "county_presidential_results_2008_2024.csv", newline="") as f:
        for row in csv.DictReader(f):
            for y in (2012, 2016, 2020, 2024):
                if row.get(f"total_{y}"):
                    add(y, "PRES", row["state"], _num(row[f"dem_{y}"]), _num(row[f"gop_{y}"]))
    # A state the county file does not hold for a year (Alaska 2012): the certified statewide row.
    with open(de / "president_past_results.csv", newline="") as f:
        for row in csv.DictReader(f):
            y = int(row["year"])
            if y in YEARS and row["state_abbr"] not in t[y]["PRES"]:
                add(y, "PRES", row["state_abbr"], _num(row["dem_votes"].replace(",", "")), _num(row["rep_votes"].replace(",", "")))
    for office, stem in (("USS", "county_senate_results"), ("GOV", "county_governor_results")):
        for p in sorted(de.glob(f"{stem}_*.csv")):
            y = int(p.stem.rsplit("_", 1)[1])
            with open(p, newline="") as f:
                for row in csv.DictReader(f):
                    add(y, office, row["state"], _num(row.get(f"dem_{y}", "")), _num(row.get(f"gop_{y}", "")))
    # U.S. Senate specials held beside the regular race (MN/MS 2018, GA 2020, OK 2022, NE 2024): the
    # certified race row (senate_past_results.csv), whose stage (runoff or general) is the one the site
    # counts. A special that was the state's only Senate race that year (AZ 2020) is its USS contest.
    with open(de / "senate_past_results.csv", newline="") as f:
        sen = list(csv.DictReader(f))
    regular = {(r["state_abbr"], int(r["year"])) for r in sen if r.get("type") != "Special"}
    for r in sen:
        y = int(r["year"])
        if r.get("type") == "Special" and y >= 2012 and (r["state_abbr"], y) in regular:
            add(y, "USSS", r["state_abbr"], _num(r["dem_votes"]), _num(r["rep_votes"]))
    # U.S. House: the certified district totals (house_past_results.csv), not the county breakdown, which
    # leaves out county pieces it could not split and is short in a few dozen districts.
    for (y, st, _d), (dv, rv) in house_certified().items():
        add(y, "USH", st, dv, rv)
    for p in sorted((de / "state-leg-results").glob("*.json")):
        st, y = p.stem.split("-")
        j = json.loads(p.read_text())
        for chamber, office in (("senate", "SLDU"), ("house", "SLDL")):
            ds = (j.get(chamber) or {}).get("districts") or {}
            if ds:
                add(int(y), office, st, sum(_num(v.get("demVotes")) for v in ds.values()), sum(_num(v.get("repVotes")) for v in ds.values()))
    # 2026: race roster from the official-results build (votes still moving until certification).
    races = de / "results-2026" / "races.csv"
    if races.exists():
        omap = {"senate": "USS", "governor": "GOV", "house": "USH", "state_senate": "SLDU", "state_house": "SLDL"}
        with open(races, newline="") as f:
            rows = list(csv.DictReader(f))
        # A statewide or U.S. House race with no Democrat (Nebraska's Senate: Osborn, independent, against
        # Ricketts) or no Republican (MA-01: Milleron, independent, against Neal): the empty slot holds the
        # leading other candidate, as the precinct files and the past-year results do (2024's Osborn sits in
        # the Democratic slot).
        top_other = {}
        # Alaska's ranked-choice ballot lists several candidates of one party (governor 2026: three Republicans):
        # the race's party figure adds them up, the precinct file's slot holds the leading one, so the comparison
        # is with the leading Democrat and the leading Republican.
        top_party = {}
        cands = de / "results-2026" / "candidates.csv"
        if cands.exists():
            with open(cands, newline="") as f:
                for c in csv.DictReader(f):
                    if c["state"] == "AK" and c["party_simple"] in ("D", "R"):
                        k = (c["office"], c["state"], c["seat"], c["special"], c["party_simple"])
                        top_party[k] = max(top_party.get(k, 0), _num(c["votes"]))
                    if c["party_simple"] not in ("D", "R", "W"):
                        k = (c["office"], c["state"], c["seat"], c["special"])
                        top_other[k] = max(top_other.get(k, 0), _num(c["votes"]))
        for row in rows:
            office = omap.get(row["office"])
            if office and row.get("special") in ("0", "", None):
                d, r = _num(row["dem_votes"]), _num(row["rep_votes"])
                if row["office"] in ("senate", "governor", "house") and row["state"] == "AK":
                    k = (row["office"], row["state"], row["seat"], row["special"])
                    d, r = top_party.get(k + ("D",), d), top_party.get(k + ("R",), r)
                if row["office"] in ("senate", "governor", "house") and (d == 0) != (r == 0):
                    other = top_other.get((row["office"], row["state"], row["seat"], row["special"]), 0)
                    d, r = (other, r) if d == 0 else (d, other)
                add(2026, office, row["state"], d, r)
        # A Senate special that was the state's only Senate race that year (Ohio, Florida) is its Senate contest.
        for row in rows:
            if row["office"] == "senate" and row.get("special") not in ("0", "", None) and row["state"] not in t[2026]["USS"]:
                add(2026, "USS", row["state"], _num(row["dem_votes"]), _num(row["rep_votes"]))
    return t


def main() -> None:
    states = [s.upper() for s in sys.argv[1:]] or STATES
    truth = load_truth()
    cov = json.loads(COVERAGE.read_text()) if COVERAGE.exists() else {"states": {}}
    for st in states:
        res = build_state(st)
        if res is None:
            print(f"{st}: no anchor")
            continue
        meta = json.loads((ANCHORS / f"{st}.json").read_text())
        entry = cov["states"].setdefault(st, {})
        entry.update({"n": res["n"], "anchor": {"kind": meta["source_kind"], "built": meta["built"], "confidence": meta.get("source", {}).get("confidence", ""), "same_in_2026": meta.get("source", {}).get("same_in_2026", "")}})
        years = entry.setdefault("years", {})
        line = []
        for y in YEARS:
            ycell = years.setdefault(str(y), {})
            for office in OFFICES:
                tr = truth.get(y, {}).get(office, {}).get(st)
                if y != YEAR:
                    if office not in ycell or ycell[office]["status"] in ("na", "missing"):
                        ycell[office] = {"status": "missing" if tr else "na"}
                    continue
                s = res["offices"].get(office)
                if not s or (s["d"] + s["r"] + s["o"]) == 0:
                    ycell[office] = {"status": "missing" if tr else "na"}
                    if tr:
                        line.append(f"{office}:MISSING")
                    continue
                cell = {"status": "loaded", "d": s["d"], "r": s["r"], "o": s["o"], "src": s.get("src", "rdh-2024"), "basis": s.get("basis", "party"), "withVotes": round(s["precincts_with_votes"] / res["n"], 4)}
                if "matched" in s:
                    cell["matched"] = s["matched"]
                if tr and (tr["d"] + tr["r"]) > 0:
                    two = tr["d"] + tr["r"]
                    cell["truthD"], cell["truthR"] = tr["d"], tr["r"]
                    cell["diffD"] = round((s["d"] - tr["d"]) / two, 5)
                    cell["diffR"] = round((s["r"] - tr["r"]) / two, 5)
                    if abs(cell["diffD"]) <= RECONCILE_TOL and abs(cell["diffR"]) <= RECONCILE_TOL:
                        cell["status"] = "reconciled"
                note = EXPLAINED.get((st, office)) or SITE_SUSPECT.get((st, office))
                if cell["status"] == "loaded" and note:
                    cell["note"] = note
                    if (st, office) in EXPLAINED:
                        cell["status"] = "explained"
                ycell[office] = cell
                line.append(f"{office}:{'ok' if cell['status'] == 'reconciled' else cell['status'].upper() + ' ' + format(cell.get('diffD', float('nan')) * 100, '+.1f') + '/' + format(cell.get('diffR', float('nan')) * 100, '+.1f')}")
        print(f"{st} {res['n']:6d}  " + "  ".join(line))
    cov["generated"] = dt.date.today().isoformat()
    cov["offices"] = OFFICES
    cov["years"] = YEARS
    cov["tolerance"] = RECONCILE_TOL
    COVERAGE.parent.mkdir(parents=True, exist_ok=True)
    COVERAGE.write_text(json.dumps(cov, separators=(",", ":"), sort_keys=True) + "\n")


if __name__ == "__main__":
    main()
