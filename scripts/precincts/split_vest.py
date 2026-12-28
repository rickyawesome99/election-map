#!/usr/bin/env python3
"""President by precinct, 2020, written out as rows from the VEST precinct map files.

The as-reported layer (data/standard/precinct/) is built from ten-column tables, one line per precinct,
office, candidate and way of voting. For 2020 president most states have no such table: the votes reached
the site only as columns on VEST's precinct shapefile (G20PREDBID, G20PRERTRU, ...). This script writes
those columns as a table, data-entry/precincts/raw/medsl/2020/by_state/{ST}.vest.parquet, so the standard
build takes them in with the source `vest`. MIT's own 2020 president precinct file would do the same job;
it sits on the Harvard Dataverse, which refuses automated requests and was down on 2026-12-27.

What a `vest` line is, and is not:
  - the precinct is VEST's unit on its 2020 map: the state's reporting unit in most states, merged or split
    where the returns and the map did not agree (documentation.txt in the raw folder lists every case);
  - votes a county reported countywide (absentee, early, provisional) were spread over its precincts by VEST
    in many states, so a line is the precinct's share of them plus its own count; `mode` is always TOTAL;
  - Kentucky and New Jersey use VEST's files on the units the counties reported (ky_2020, nj_2020), never the
    files of estimates on voting districts;
  - a state that already has president rows from another table (the state's own file, OpenElections) is
    left out, and its `vest` table is removed when a state file arrives: 16 states on 2026-12-27.
The candidate is named from the column's three letters by the list below; a tag not on the list is written
as the column's name. The party is the column's party letter, spelled out where the letter is the same in
every state.

  python3 scripts/precincts/split_vest.py            # check only: every state against the certified totals
  python3 scripts/precincts/split_vest.py --write    # and write the tables
  python3 scripts/precincts/split_vest.py --write DE GA
"""
from __future__ import annotations

import csv
import re
import sys
import zipfile
from collections import defaultdict
from pathlib import Path

import pandas as pd
import pyarrow.parquet as pq
import pyogrio

ROOT = Path(__file__).resolve().parents[2]
YEAR = 2020
VEST = ROOT / "data-entry" / "precincts" / "raw" / "vest" / str(YEAR)
OUT = ROOT / "data-entry" / "precincts" / "raw" / "medsl" / str(YEAR) / "by_state"
COLS = ["county", "jurisdiction", "precinct", "office", "district", "candidate", "party", "writein", "mode", "votes"]

STATE_FIPS = {"AL": "01", "AR": "05", "AZ": "04", "CO": "08", "CT": "09", "DC": "11", "DE": "10", "FL": "12", "GA": "13", "HI": "15", "IA": "19",
              "KS": "20", "KY": "21", "LA": "22", "MA": "25", "MD": "24", "ME": "23", "MI": "26", "MO": "29", "MS": "28", "MT": "30", "ND": "38",
              "NE": "31", "NH": "33", "NJ": "34", "NM": "35", "NV": "32", "NY": "36", "OH": "39", "PA": "42", "RI": "44", "SD": "46", "UT": "49",
              "VA": "51", "VT": "50", "WI": "55", "WV": "54", "WY": "56"}

# state -> (how the county is found, column of the precinct's name, column added when a name repeats in a county)
#   "fips:COL"  three-digit county code      "fips5:COL"  five-digit code      "name:COL"  the county's name
#   "code:COL"  the state's own code (CODES)  "one"  the state is one county   "table"  from the state's other 2020 table
SPEC = {
    "AL": ("fips:COUNTYFP20", "NAME20", "VTDST20"), "AR": ("fips:COUNTY_FIP", "PRECINCT", ""), "AZ": ("code:CDE_COUNTY", "PRECINCTNA", "PCTNUM"),
    "CO": ("fips:COUNTYFP", "NAME", "PRECINCT"), "CT": ("fips:COUNTYFP20", "NAME20", ""), "DC": ("one", "NAME", ""), "DE": ("table", "PRECINCT", ""),
    "FL": ("code:COUNTY", "PRECINCT", "PCT_STD"), "GA": ("fips:FIPS2", "PRECINCT_N", "PRECINCT_I"), "HI": ("fips:COUNTYFP", "PRECINCT", ""),
    "IA": ("name:COUNTY", "NAME", "DISTRICT"), "KS": ("fips:COUNTYFP", "NAMELSAD", "VTDST"), "KY": ("fips:COUNTYFP20", "NAME20", "VTDST20"),
    "LA": ("fips:COUNTYFP", "NAME", "VTDST"), "MA": ("table", "DISTRICT", "WP_NAME"), "MD": ("code:JURSCODE", "NAME", "NUMBER"),
    "ME": ("fips:COUNTYFP", "NAME", ""), "MI": ("fips:COUNTYFIPS", "PRECINCT_L", "PRECINCTID"), "MO": ("fips:COUNTYFP", "NAME", ""),
    "MS": ("fips:COUNTYFP20", "NAME20", "VTDST20"), "MT": ("fips:COUNTYFP10", "NAME", "SOSPRECINC"), "ND": ("fips:COUNTYFP", "PRECINCT", ""),
    "NE": ("fips:COUNTY", "NAME", ""), "NH": ("fips:COUNTYFP20", "NAME20", "VTDST20"), "NJ": ("name:COUNTY", "MUNINAME", "CONGRESS"),
    "NM": ("fips:COUNTYFP", "NAME", "VTDST"), "NV": ("fips:COUNTYFP", "NAME", "VTDST"), "NY": ("fips:COUNTYFP", "PRECINCT", ""),
    "OH": ("fips:COUNTYFP", "NAME", "PRECINCT"), "PA": ("fips:COUNTYFP", "NAME", "PRECINCT"), "RI": ("fips:COUNTYFP20", "NAME20", "VTDST20"),
    "SD": ("fips:COUNTYFP", "NAME", "VTDST"), "UT": ("name:COUNTY", "NAME", "PRECINCT"), "VA": ("fips:COUNTYFP", "PRECINCT", "VTDST"),
    "VT": ("fips:COUNTYFP20", "NAME20", ""), "WI": ("fips5:CNTY_FIPS", "LABEL", "WARDID"), "WV": ("fips:COUNTYFP", "NAMELSAD", "VTDST"),
    "WY": ("fips:COUNTYFP20", "NAME20", "VTDST20"),
}
CODES = {
    "AZ": {"AP": "001", "CH": "003", "CN": "005", "GI": "007", "GM": "009", "GN": "011", "LP": "012", "MC": "013", "MO": "015", "NA": "017",
           "PM": "019", "PN": "021", "SC": "023", "YA": "025", "YU": "027"},
    "MD": {"ALLE": "001", "ANNE": "003", "BACO": "005", "CALV": "009", "CARO": "011", "CARR": "013", "CECI": "015", "CHAR": "017", "DORC": "019",
           "FRED": "021", "GARR": "023", "HARF": "025", "HOWA": "027", "KENT": "029", "MONT": "031", "PRIN": "033", "QUEE": "035", "STMA": "037",
           "SOME": "039", "TALB": "041", "WASH": "043", "WICO": "045", "WORC": "047", "BACI": "510"},
}
# Florida's three letters: the start of the county's name, but for these
FL_CODES = {"CLL": "Collier", "CLM": "Columbia", "DAD": "Miami-Dade", "DES": "DeSoto", "MRN": "Marion", "MRT": "Martin", "STJ": "St. Johns",
            "STL": "St. Lucie", "SAN": "Santa Rosa", "IND": "Indian River", "PAL": "Palm Beach"}

# the last three letters of a president column -> the candidate, as the ticket was printed
CANDIDATE = {
    "BID": "JOSEPH R BIDEN", "TRU": "DONALD J TRUMP", "JOR": "JO JORGENSEN", "HAW": "HOWIE HAWKINS", "BLA": "DON BLANKENSHIP",
    "CAR": "BRIAN CARROLL", "MYE": "JOHN RICHARD MYERS", "LAR": "GLORIA LA RIVA", "WES": "KANYE WEST", "COL": "PHIL COLLINS",
    "PIE": "BROCK PIERCE", "GAM": "C L GAMMON", "FUE": "ROQUE ROCKY DE LA FUENTE", "DEL": "ROQUE ROCKY DE LA FUENTE", "KIN": "RICKI SUE KING",
    "SEG": "JEROME M SEGAL", "TIT": "SHEILA SAMM TITTLE", "HAM": "BILL HAMMONS", "MCH": "JOE MCHUGH", "SAN": "BERNIE SANDERS",
    "WEL": "KASEY WELLS", "SIM": "JADE SIMMONS", "BOD": "PRESIDENT R BODDIE", "CHA": "MARK CHARLES",
    "NON": "NONE OF THESE CANDIDATES", "OTH": "OTHER", "WRI": "WRITE-IN",
}
# Georgia counted three times; the third count (the machine recount, VEST's C columns) is the one the state certified
COUNT = {"GA": "C"}
PARTY = {"D": "DEMOCRAT", "R": "REPUBLICAN", "L": "LIBERTARIAN", "G": "GREEN", "C": "CONSTITUTION", "I": "INDEPENDENT"}


def _key(name: str) -> str:
    return re.sub(r"[^a-z]", "", str(name).lower().replace("saint", "st"))


def counties() -> dict[str, dict[str, str]]:
    """state -> county id -> name, from the standard's list of places."""
    out: dict[str, dict[str, str]] = defaultdict(dict)
    with open(ROOT / "data" / "standard" / "places" / "counties.csv", newline="") as f:
        for r in csv.DictReader(f):
            out[r["state"]][r["county_id"]] = r["name"]
    return out


def read(st: str) -> pd.DataFrame:
    z = VEST / f"{st.lower()}_{YEAR}.zip"   # never the *_vtd_estimates files
    with zipfile.ZipFile(z) as zf:
        shp = [n for n in zf.namelist() if n.lower().endswith(".shp")][0]
    return pyogrio.read_dataframe(f"/vsizip/{z}/{shp}", read_geometry=False)


def other_table(st: str) -> pd.DataFrame:
    t = pq.read_table(OUT / f"{st}.parquet", columns=["county", "jurisdiction", "precinct"]).to_pandas().drop_duplicates()
    return t


def county_ids(st: str, df: pd.DataFrame, names: dict[str, str]) -> tuple[pd.Series, pd.Series | None]:
    """(county id of every precinct, its jurisdiction where that is not the county). Stops on a precinct with no county."""
    how, _, col = SPEC[st][0].partition(":")
    fips, juris = STATE_FIPS[st], None
    if how == "fips":
        ids = fips + df[col].astype(str).str.split("/").str[0].str.zfill(3)   # a unit spanning counties ("007/017", Maine) goes under the first
    elif how == "fips5":
        ids = df[col].astype(str).str.zfill(5)
    elif how == "one":
        ids = pd.Series([fips + "001"] * len(df), index=df.index)
    elif how == "name":
        by = {_key(n): i for i, n in names.items()}
        ids = df[col].map(lambda x: by.get(_key(x), ""))
    elif how == "code":
        if st == "FL":
            by = {_key(n): i for i, n in names.items()}
            starts = defaultdict(list)
            for k, i in by.items():
                starts[k[:3].upper()].append(i)
            def fl(code):
                if code in FL_CODES:
                    return by.get(_key(FL_CODES[code]), "")
                got = [i for i in starts.get(code, []) if _key(names[i]) not in {_key(v) for v in FL_CODES.values()}]
                return got[0] if len(got) == 1 else ""
            ids = df[col].map(fl)
        else:
            ids = df[col].map(lambda x: fips + CODES[st][x] if x in CODES[st] else "")
    elif st == "DE":   # the precinct's number (election district, then representative district) is the state's; the county comes from the state table
        t = other_table(st)
        by = dict(zip(t["precinct"], t["county"]))
        rd = defaultdict(set)   # a precinct the state table lacks: its representative district's county, where that is one county
        for p, c in by.items():
            rd[p[3:]].add(c)
        ids = df["PRECINCT"].map(lambda x: by.get(x) or (next(iter(rd[x[3:]])) if len(rd[x[3:]]) == 1 else ""))
    elif st == "MA":   # a town is in one county
        t = other_table(st)
        by = {_key(j): c for j, c in zip(t["jurisdiction"], t["county"])}
        by["manchester"] = by["manchesterbythesea"]
        ids = df["TOWN"].map(lambda x: by.get(_key(x), ""))
        juris = df["TOWN"].astype(str).str.upper()
    else:
        raise SystemExit(f"{st}: no county rule")
    bad = sorted(set(df.loc[~ids.isin(set(names)), SPEC[st][0].partition(":")[2] or SPEC[st][1]].astype(str)))
    if bad:
        raise SystemExit(f"{st}: no county for {bad[:12]}")
    return ids, juris


def table(st: str, names: dict[str, str]) -> pd.DataFrame:
    df = read(st)
    ids, juris = county_ids(st, df, names)
    _, name_col, extra = SPEC[st]
    name = df[name_col].fillna("").astype(str).str.strip()
    name = name.where(name != "", "UNNAMED")
    scope = juris if juris is not None else ids
    dup = pd.DataFrame({"a": scope, "b": name}).duplicated(keep=False)
    if dup.any() and extra:
        name = name.where(~dup, name + " (" + df[extra].fillna("").astype(str).str.strip() + ")")
        dup = pd.DataFrame({"a": scope, "b": name}).duplicated(keep=False)
    if dup.any():   # still the same name twice: numbered in file order
        n = pd.DataFrame({"a": scope, "b": name}).groupby(["a", "b"]).cumcount() + 1
        name = name.where(~dup, name + " #" + n.astype(str))
    juris = juris if juris is not None else ids.map(lambda i: names[i].upper())
    parts = []
    for c in df.columns:
        m = re.match(rf"^{COUNT.get(st, 'G')}20PRE([A-Z])([A-Z0-9]{{2,3}})$", c.upper())
        if not m:
            continue
        letter, tag = m.groups()
        writein = tag == "WRI"
        parts.append(pd.DataFrame({
            "county": ids.values, "jurisdiction": juris.values, "precinct": name.values, "office": "PRES", "district": "",
            "candidate": CANDIDATE.get(tag, c.upper()), "party": "WRITE-IN" if writein else PARTY.get(letter, f"OTHER ({letter})"),
            "writein": writein, "mode": "TOTAL", "votes": pd.to_numeric(df[c], errors="coerce").fillna(0).round().astype("int64").values,
        }))
    return pd.concat(parts, ignore_index=True)[COLS]


def certified() -> tuple[dict, dict]:
    """(state -> D, R and all votes of the statewide race; (state, county) -> D, R) from the standard."""
    race = {}
    with open(ROOT / "data" / "standard" / "totals" / f"{YEAR}.csv", newline="") as f:
        for r in csv.DictReader(f):
            m = re.match(rf"^{YEAR}-([A-Z]{{2}})-president$", r["race_id"])
            if m and r.get("round", "general") == "general":
                t = race.setdefault(m.group(1), {"D": 0, "R": 0, "all": 0})
                v = int(float(r["votes"] or 0))
                t["all"] += v
                if r["party"] in ("D", "R"):
                    t[r["party"]] += v
    c = pq.read_table(ROOT / "data" / "standard" / "county" / f"{YEAR}.parquet").to_pandas()
    c = c[c["race_id"].astype(str).str.match(rf"^{YEAR}-[A-Z]{{2}}-president$") & c["slot"].isin(["D", "R"])]
    county = c.groupby([c["race_id"].astype(str).str[5:7], c["place_id"].astype(str), c["slot"].astype(str)])["votes"].sum().unstack(fill_value=0)
    return race, {k: (int(v.get("D", 0)), int(v.get("R", 0))) for k, v in county.iterrows()}


def have_president(st: str) -> list[str]:
    out = []
    for f in sorted(OUT.glob(f"{st}*.parquet")):
        if f.name.endswith(".vest.parquet"):
            continue
        if "PRES" in set(pq.read_table(f, columns=["office"]).column("office").to_pylist()):
            out.append(f.name)
    return out


REST = {"MS"}  # states whose own file holds the Democratic and Republican tickets only: VEST's table keeps the other tickets


def kentucky_2019(write: bool) -> None:
    """Governor 2019 by precinct, Kentucky, from VEST's ky_2019 file: the one table outside 2020 president.
    The State Board of Elections posts the county clerks' recap sheets for that election
    (elect.ky.gov/results/2010-2019/Pages/2019recap-sheets.aspx; the 120 files are kept in
    raw/official/ky/2019/), but they are scans with no text, each county on its own form, and thirteen
    counties' sheets are not by precinct: VEST read them and the county canvass reports by hand. Countywide
    absentee votes were spread over the precincts by VEST in most counties (documentation.txt). Daviess's
    precinct sheets give the Democrat one vote more than the certified county figure.

      python3 scripts/precincts/split_vest.py --ky2019 [--write]"""
    d = pyogrio.read_dataframe("/vsizip/" + str(ROOT / "data-entry/precincts/raw/vest/2019/ky_2019.zip"), read_geometry=False)
    who = {"G19GOVDBES": ("ANDY BESHEAR", "DEMOCRAT"), "G19GOVRBEV": ("MATT BEVIN", "REPUBLICAN"), "G19GOVLHIC": ("JOHN HICKS", "LIBERTARIAN")}
    rows = []
    for _, r in d.iterrows():
        for col, (cand, party) in who.items():
            rows.append(("21" + r["COUNTYFP19"], "", f"{r['VTDST19'].lstrip('0')} {r['NAME19']}".strip(), "GOV", "", cand, party, False, "TOTAL", int(r[col])))
    t = pd.DataFrame(rows, columns=COLS)
    print("KY 2019 GOV", len(t), t.groupby("candidate")["votes"].sum().to_dict(), "counties", t["county"].nunique(), "precincts", t[["county", "precinct"]].drop_duplicates().shape[0])
    if write:
        out = ROOT / "data-entry/precincts/raw/medsl/2019/by_state"
        out.mkdir(parents=True, exist_ok=True)
        t.to_parquet(out / "KY.vest.parquet", index=False)


def main() -> None:
    write = "--write" in sys.argv
    if "--ky2019" in sys.argv:
        return kentucky_2019(write)
    only = [a.upper() for a in sys.argv[1:] if not a.startswith("--")]
    names, (race, county) = counties(), certified()
    print(f"{'':3}{'precincts':>10}{'D':>11}{'R':>11}{'all':>11}   {'D gap':>7}{'R gap':>7}{'all gap':>9}   counties off by over 0.5% or 5 votes")
    for st in sorted(SPEC):
        if only and st not in only:
            continue
        held = have_president(st)
        if held and st in REST:
            # the state's sheets give the two leading tickets (read_ms_recaps.py); VEST's rows stay for the others
            t = table(st, names[st])
            t = t[~t["party"].isin(["DEMOCRAT", "REPUBLICAN"])]
            print(f"{st} {t[['county', 'jurisdiction', 'precinct']].drop_duplicates().shape[0]:>10,} other tickets only, {int(t['votes'].sum()):,} votes: Democratic and Republican rows are in {', '.join(held)}")
            if write:
                t.to_parquet(OUT / f"{st}.vest.parquet", index=False)
            continue
        if held:
            stale = OUT / f"{st}.vest.parquet"
            if write and stale.exists():
                stale.unlink()   # a state file has arrived: the stand-in goes
            print(f"{st} left out: president rows already in {', '.join(held)}" + (f"; {stale.name} {'removed' if write else 'is still there (--write removes it)'}" if write or stale.exists() else ""))
            continue
        t = table(st, names[st])
        d, r = (int(t.loc[t["party"] == p, "votes"].sum()) for p in ("DEMOCRAT", "REPUBLICAN"))
        a = int(t["votes"].sum())
        c = race.get(st, {"D": 0, "R": 0, "all": 0})
        by = t[t["party"].isin(["DEMOCRAT", "REPUBLICAN"])].groupby(["county", "party"])["votes"].sum().unstack(fill_value=0)
        off = []
        for cid, row in by.iterrows():
            want = county.get((st, cid))
            if want is None:
                off.append(f"{cid} not in the standard")
                continue
            for got, w, p in ((int(row.get("DEMOCRAT", 0)), want[0], "D"), (int(row.get("REPUBLICAN", 0)), want[1], "R")):
                if abs(got - w) > max(5, 0.005 * w):
                    off.append(f"{cid} {p} {got - w:+,}")
        print(f"{st} {t[['county', 'jurisdiction', 'precinct']].drop_duplicates().shape[0]:>10,}{d:>11,}{r:>11,}{a:>11,}   {d - c['D']:>+7,}{r - c['R']:>+7,}{a - c['all']:>+9,}   "
              + (f"{len(off)} of {len(by)}: " + "; ".join(off[:6]) + (" ..." if len(off) > 6 else "") if off else f"none of {len(by)}"))
        if write:
            t.to_parquet(OUT / f"{st}.vest.parquet", index=False)
    if not write:
        print("check only: nothing written (--write to write the tables)")


if __name__ == "__main__":
    main()
