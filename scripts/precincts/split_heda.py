#!/usr/bin/env python3
"""Harvard Election Data Archive precinct files (2012, 2014) → the per-state layout the MEDSL builder reads.

The archive ("Precinct-Level Election Data", doi:10.7910/DVN/YN4TLR for 2002-2012, CC BY; 2014 is
doi:10.7910/DVN/B51MPX, CC0) holds one tab-delimited file per state and year with a Democratic, Republican and
total column per office and no boundaries. This writes data-entry/precincts/raw/medsl/{year}/by_state/{ST}.parquet
so build_results_medsl.py can place the rows on the 2024 precincts by name. Used where OpenElections has
no usable file for the year (Vermont's is short by a quarter of the vote; D.C. has none), and for 2014 as a
second source for the contests OpenElections lacks (written as {ST}.heda.parquet, built with --variant heda).

Candidates are not named in the archive: each office gets three lines per precinct, "DEMOCRAT", "REPUBLICAN"
and "OTHER" (total minus the two; an "_iv" column is an independent, e.g. Sanders).

A precinct row that lies in several districts of an office (a county's absentee line, a split precinct) has
one district column and one set of vote columns per district: "ld", "ld2", "ld3" ... beside "g2014_STH_dv",
"g2014_STH_dv2", "g2014_STH_dv3" ... Each pair is written as its own line, so the precinct's vote is filed under
every district it voted in. A second or third candidate of a party ("d2v", "r3v": a multi-member district, a
contest with two of one party) is added to the party's line for a legislature and written as a separate candidate
for every other office.

  python3 scripts/precincts/split_heda.py VT 2012          # reads raw/heda/2012/VT_2012.tab
  python3 scripts/precincts/split_heda.py GA 2014 heda     # second source: GA.heda.parquet
"""
from __future__ import annotations

import difflib
import json
import re
import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from split_openelections import county_codes, fold  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data-entry" / "precincts" / "raw"
OFFICE = {"USP": "PRES", "USS": "USS", "GOV": "GOV", "USH": "USH", "STS": "SLDU", "STH": "SLDL"}
DISTRICT = {"USH": "cd", "SLDU": "sd", "SLDL": "ld"}
# Maryland's State Board numbers its counties in this order (Baltimore City third).
MD_ORDER = ["Allegany", "Anne Arundel", "Baltimore City", "Baltimore", "Calvert", "Caroline", "Carroll", "Cecil", "Charles", "Dorchester", "Frederick", "Garrett", "Harford",
            "Howard", "Kent", "Montgomery", "Prince George's", "Queen Anne's", "St. Mary's", "Somerset", "Talbot", "Washington", "Wicomico", "Worcester"]
TOWN_STATES = {"CT", "MA", "ME", "VT", "RI"}  # the file's first geography is a town, not a county
NONE = {"", "NA", "NONE", "NAN"}
# A district whose column adds two contests held the same day. North Carolina's 12th in 2014: the regular election
# and the special for the unexpired term, same two candidates (257,764 + 84,146 against 130,096 + 42,568 regular).
# The figures are divided by the number of contests, so each precinct carries the average of the two.
SUMMED_CONTESTS = {("NC", 2014, "USH", "12"): 2}


def key(x: str) -> str:
    return re.sub(r"[^a-z]", "", fold(x).lower().replace(" county", "").replace(" parish", ""))


def town_county(st: str) -> dict[str, str]:
    """Town name → county FIPS: from the state's 2024 precinct index (where its precincts are towns and their
    wards) and from the towns the 2016-2024 precinct files name."""
    out: dict[str, str] = {}
    idx = json.loads((ROOT / "public" / "precincts" / "index" / f"{st}.json").read_text())
    for n, c in zip(idx["names"], idx["county"]):
        out.setdefault(key(re.split(r"\s+(?:ward|precinct|pct|district|-|\d)", n, flags=re.I)[0]), idx["counties"][c][0])
    for y in (2016, 2018, 2020, 2022, 2024):
        p = RAW / "medsl" / str(y) / "by_state" / f"{st}.parquet"
        if p.exists():
            m = pd.read_parquet(p, columns=["county", "jurisdiction"]).drop_duplicates()
            for c, j in zip(m["county"], m["jurisdiction"]):
                if re.fullmatch(r"\d{5}", str(c)) and not str(c).endswith("000"):
                    out.setdefault(key(str(j)), c)
    return out


def counties(st: str, d: pd.DataFrame, year: int) -> pd.Series:
    """County FIPS per row."""
    code = county_codes(st)
    if st in ("AK", "HI"):  # no county in the file (its "county" is a legislative district)
        return pd.Series("", index=d.index)
    if st == "DC":
        return pd.Series("11001", index=d.index)
    if st == "DE":  # election district "06-12" is unique in the state: the county is the 2024 precinct's of that name
        idx = json.loads((ROOT / "public" / "precincts" / "index" / "DE.json").read_text())
        by = {n: idx["counties"][c][0] for n, c in zip(idx["names"], idx["county"])}
        return delaware(d).map(by).fillna("")
    if st in TOWN_STATES:
        tc = town_county(st)
        # Maine 2014: the county column is wrong on the statewide rows ("YOR" for every town); the town is in "precinct"
        col = "precinct" if st == "ME" else "locality" if "locality" in d.columns else "town" if "town" in d.columns else "county"
        k = d[col].map(lambda t: key(re.sub(r"\s+\d+$", "", t)))
        return k.map(tc).fillna("")
    raw = d["county"].str.strip()
    if raw.str.fullmatch(r"\d+").all():
        if st == "PA":  # county number 1-67 in alphabetical order
            return raw.map(lambda n: f"42{2 * int(n) - 1:03d}")
        if st == "MD":
            md = {**code, "baltimorecity": "24510", "baltimore": "24005"}
            return raw.map(lambda n: md.get(key(MD_ORDER[int(n) - 1]), "") if int(n) <= 24 else "")
    if st == "IL":  # city election boards report apart from their county: "CITY OF PEORIA-PEORIA" (2014), "Chicago" (2012)
        boards = {"chicago": "cook", "chcago": "cook", "rockford": "winnebago", "aurora": "kane", "bloomington": "mclean", "danville": "vermilion",
                  "galesburg": "knox", "eaststlouis": "stclair", "peoria": "peoria"}
        raw = raw.map(lambda x: x.split("-")[-1] if x.upper().startswith("CITY OF") else boards.get(key(x), x))
    k = raw.map(key)
    fix: dict[str, str] = {}
    for x in set(k) - set(code):
        pre = [c for c in code if c.startswith(x)] if len(x) <= 3 else []  # Maine's "YOR", "AND"
        if not pre and len(x) > 3:  # Nebraska's "Bluff" and "Paha" (Scotts Bluff, Keya Paha); Virginia's "SALEM CITY"
            pre = [c for c in code if c.endswith(x) or c == x.removesuffix("city")]
        hit = pre if len(pre) == 1 else difflib.get_close_matches(x, list(code), n=1, cutoff=0.75)
        if hit:
            fix[x] = hit[0]
    return k.replace(fix).map(code).fillna("")


def delaware(d: pd.DataFrame) -> pd.Series:
    """The 2014 file writes election district, then representative district ("06-12"); the 2024 precincts the reverse.
    Whichever order matches more 2024 names is used."""
    col = d["elec_district"] if "elec_district" in d.columns else d["precinct"]  # 2012 calls the column "precinct"
    raw = col.str.strip()
    rev = raw.str.split("-").str[::-1].str.join("-")
    idx = set(json.loads((ROOT / "public" / "precincts" / "index" / "DE.json").read_text())["names"])
    return rev if rev.isin(idx).sum() >= raw.isin(idx).sum() else raw


def unmultiply(d: pd.DataFrame, year: int) -> pd.DataFrame:
    """Iowa 2014: every figure of a contest is multiplied by the number of candidate lines in it (6 for governor,
    7 for U.S. Senate, 2 to 4 in a district). The factor is the largest number that divides every figure of the
    contest, taken per office and district."""
    d = d.copy()
    for code, office in OFFICE.items():
        for suf, dist in district_columns(d, office):
            cols = [c for c in (f"g{year}_{code}_{k}{suf}" for k in ("dv", "rv", "iv", "tv")) if c in d.columns]
            if not cols:
                continue
            v = d[cols].apply(pd.to_numeric, errors="coerce").fillna(0).astype("int64")
            for _, ix in dist.groupby(dist).groups.items():
                k = int(np.gcd.reduce(v.loc[ix].to_numpy().ravel()))
                if k > 1:
                    v.loc[ix] = v.loc[ix] // k
            d[cols] = v.astype(str)
    return d


def names(st: str, d: pd.DataFrame) -> tuple[pd.Series, pd.Series]:
    """(jurisdiction, precinct) per row, spelled the way the 2016-2024 files and the 2024 precincts spell them."""
    cty = d["county"].str.strip().str.upper() if "county" in d.columns else pd.Series(st, index=d.index)
    pre = d["precinct"].str.strip() if "precinct" in d.columns else pd.Series("", index=d.index)
    if st == "DC":
        return cty, "Precinct " + pre
    if st == "AK":  # "01-135 Chena Lakes" / "515 Juneau No. 2": the number is that plan's; the name is what survives to 2024
        return cty, pre.str.replace(r"^(\d\d-)?\d\d\d\s+", "", regex=True).str.strip()
    if st == "DE":
        return pd.Series("", index=d.index), delaware(d)
    if st == "CT":
        return d["town"].str.strip().str.upper(), d["town"].str.strip()
    if st == "MA":  # 2024: "Agawam Pct 1", "Worcester Pct 9-1"
        w = d["ward"].str.strip().map(lambda x: "" if x.upper() in NONE else x + "-")
        return d["town"].str.strip().str.upper(), d["town"].str.strip() + " Pct " + w + pre
    if st == "RI":
        return d["locality"].str.replace(r"\s+\d+$", "", regex=True).str.strip().str.upper(), pre
    if st == "VT":
        if "town" in d.columns:  # 2012
            return d["town"].str.strip().str.upper(), pre.str.replace(r"\s*\(.*\)\s*$", "", regex=True).str.strip()
        town = d["county"].str.strip()  # 2014: the "county" column holds the town, "precinct" its House district
        many = town.map(town.value_counts()) > 1
        return town.str.upper(), (town + " - " + pre).where(many, town)
    if st == "MD":  # the 2016-2024 files name a precinct by election district and precinct number
        return cty, "|electdist: " + d["elec_district"].str.strip() + "|prec: " + pre
    if st == "PA" and "precinct_code" in d.columns:
        return cty, d["precinct_code"].str.strip()
    if st == "NM":
        return cty, pre.str.replace(r"(?i)^precinct\s*", "", regex=True).map(lambda x: x.zfill(3) if x.isdigit() else x)
    if st == "NV":
        return cty, pre.str.replace(r"\s+-\s+.*$", "", regex=True)
    if st in ("ME", "NH"):  # town-level rows
        return pre.str.upper(), pre if st == "NH" else pd.Series("1", index=d.index)
    if st == "MI":
        city = d["city"].str.strip().str.upper()
        w = d["ward"].str.strip().map(lambda x: "" if x in ("0", "") or x.upper() in NONE else f"WARD {x} ")
        return city, city + " " + w + "PRECINCT " + pre
    return cty, pre


def district_columns(d: pd.DataFrame, office: str) -> list[tuple[str, pd.Series]]:
    """(column suffix, district per row) for each district column of the office: ("", ld), ("2", ld2) ... A
    statewide office has one entry with no district. A row has "" in the columns it does not use."""
    if office not in DISTRICT:
        return [("", pd.Series("", index=d.index))]
    out = []
    for c in d.columns:
        m = re.fullmatch(rf"{DISTRICT[office]}(_?\d*)", c)
        if m:
            v = d[c].str.strip().str.replace("_", " ")
            out.append((m.group(1), v.mask(v.str.upper().isin(NONE), "")))
    return out


def main() -> None:
    st, year = sys.argv[1].upper(), int(sys.argv[2])
    variant = sys.argv[3] if len(sys.argv) > 3 else ""
    d = pd.read_csv(RAW / "heda" / str(year) / f"{st}_{year}.tab", sep="\t", dtype=str, na_filter=False)
    # 2012 files name the same things differently from 2014
    d = d.rename(columns={"ed": "elec_district"})
    if st == "RI" and "locality" not in d.columns:  # "North Smithfield 2502" with the number again in precinct_code
        d["locality"], d["precinct"] = d["precinct"], d["precinct_code"].str.strip().str.zfill(4)
    if "precinct" not in d.columns:
        for alt in ("precinct_name", "vtd", "town"):
            if alt in d.columns:
                d["precinct"] = d[alt]
                break
    if "precinct" in d.columns:  # a county's "Totals:" line repeats its precincts (South Carolina)
        d = d[~d["precinct"].str.strip().str.fullmatch(r"(?i)(county )?totals?:?")].reset_index(drop=True)
    if (st, year) == ("IA", 2014):
        d = unmultiply(d, year)
    county = counties(st, d, year)
    juris, precinct = names(st, d)
    rows = []
    for code, office in OFFICE.items():
        for suf, dist in district_columns(d, office):
            tvc = f"g{year}_{code}_tv{suf}"
            if tvc not in d.columns:
                continue
            tv = pd.to_numeric(d[tvc], errors="coerce").fillna(0)
            lines: list[tuple[str, str, pd.Series]] = []
            # "dv" is a party's candidate, "d2v", "d3v" its further candidates in a multi-member district
            for letter, party in (("d", "DEMOCRAT"), ("r", "REPUBLICAN"), ("i", "INDEPENDENT")):
                for c in sorted(c for c in d.columns if re.fullmatch(rf"g{year}_{code}_{letter}\d?v{suf}", c)):
                    n = re.fullmatch(rf"g{year}_{code}_{letter}(\d?)v{suf}", c).group(1)
                    label = party if office in ("SLDU", "SLDL") or not n else f"{party} {n}"
                    lines.append((label, party, pd.to_numeric(d[c], errors="coerce").fillna(0)))
            other = (tv - sum(v for _, _, v in lines)).clip(lower=0) if lines else tv
            lines.append(("OTHER", "OTHER", other))
            if office in DISTRICT:  # a vote under a district column the row leaves empty has no home
                lines = [(a, b, v.where(dist != "", 0)) for a, b, v in lines]
                for (s_, y_, o_, d_), k in SUMMED_CONTESTS.items():
                    if (s_, y_, o_) == (st, year, office):
                        lines = [(a, b, v.where(dist.str.lstrip("0") != d_, v / k)) for a, b, v in lines]
            for label, party, v in lines:
                if v.sum() > 0:
                    rows.append(pd.DataFrame({"county": county, "jurisdiction": juris, "precinct": precinct, "office": office,
                                              "district": dist, "candidate": label, "party": party, "writein": False, "mode": "TOTAL", "votes": v.round().astype("int64")}))
    out = pd.concat(rows, ignore_index=True)
    out = out[out["votes"] > 0]
    out = out.groupby(["county", "jurisdiction", "precinct", "office", "district", "candidate", "party", "writein", "mode"], as_index=False, sort=False)["votes"].sum()
    dest = RAW / "medsl" / str(year) / "by_state"
    dest.mkdir(parents=True, exist_ok=True)
    out.to_parquet(dest / (f"{st}.{variant}.parquet" if variant else f"{st}.parquet"), index=False)
    print(st, year, len(out), out.groupby("office")["votes"].sum().to_dict(), "rows without a county:", int((out["county"] == "").sum()))


if __name__ == "__main__":
    main()
