"""Every office a state legislative seat voted on, summed from that YEAR'S OWN precincts:
data/precincts/state-leg-ballot-native.json (tracked in git: the build servers have no pyarrow to remake it).
Rerun by the standard build after every accepted change to precinct/, county/, races/ or totals/ (after_accept).

    python3 scripts/precincts/build_native_seat_ballot.py [YEAR ...] [--states OK,ME]

Read by scripts/buildStateLegBallot.ts (npm run state-leg-ballot), which prefers these figures and keeps
the 2024-lines sums (public/precincts/results) as the fallback; lib/stateLegWar.ts uses a native seat only when
its own race is within 1% of the certified D and R (CHECK_NATIVE_SHARE). Why: the 2024-lines files fit an old
year's precincts onto 2024 precincts, and a 2024 precinct that took in old precincts from two seats
carries one label, so the seat's sum mixes in a neighbour's voters (Oklahoma HD 56 2016 drew 681 extra
votes that way and missed its certified margin by 4.5 points). Here a seat is the precincts the state
reported its race in, that year.

Input, all from data/standard/ (since 2027-01-02; the raw-file reader is in git history):
  - the as-reported precinct table of the state and year (precinct/{year}/{ST}.parquet, round general): the lines
    it counts (`counted`, scripts/standard/precinct_reported.py counted_lines: one main source per state and year,
    TOTAL lines over by-mode lines, no total or subtotal places, no under/over votes, write-ins where the race's
    certified total holds them). Office from the race id (president, the regular Senate race, governor, U.S. House,
    state House and Senate); the unit is the table's place; the D / R / other component is the line's `side` (the
    candidate's party; an independent in a D or R slot is other); write-in and scatter lines as other.
  - the race list (races/{year}.csv): each line's district is its race's, not the table's label.
  - the county rows (county/{year}.parquet): a county of a House or legislative race that the counted lines lack
    or miss by over 10% stands in as its certified county figure, and one 1-10% short on both sides gets the
    shortfall, each only where it brings the race nearer its certified D and R (fill_from_county_rows).
  - the vote lines of every source (`clean`): an office whose counted lines lie on another source's places than
    the chamber's is taken from the chamber's own source (same_source).
  - the totals' slots (totals/{year}.csv): a U.S. House race with an independent in its D or R slot is filled from
    the reference office, as an uncontested one (stand_in_districts).

Per seat (fields as in buildStateLegBallot.ts):
  L         the seat's own race [margin, total, D, R]
  P, S, G   President, regular Senate, governor [margin, total]
  H, O      U.S. House and the other chamber, uncontested parts filled with the reference office's
            margin plus the gap contested precincts ran from it statewide [filled margin, contested share]
  n         precincts (reporting units) in the seat; split: share of the seat's votes from units shared with
            another seat
A reporting unit split between seats (Georgia reports some precincts once for two House districts)
gives each seat the share of the unit's other votes that its own race got there. The reference office
for the fill is President in a presidential year, else governor, else Senate, of those reported in the chamber's units. An office reported in units holding
under MIN_COVERED of the seat's own vote is not complete there and is left out. A unit whose legislative
votes pass OVERLAP times its ballots holds overlapping seats (New Hampshire's floterials) or a multi-member
seat, and each of its seats takes it whole.

2024 is not built here: its precinct file is RDH's 2024 precincts, so the 2024-lines sum is already native.
California is the Statewide Database's own precinct file, native as well.

    python3 scripts/precincts/build_native_seat_ballot.py [YEAR ...] [--states OK,ME]
"""
from __future__ import annotations

import csv
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np
import pandas as pd

sys.argv, ARGS = sys.argv[:1], sys.argv[1:]
import build_results_medsl as bm  # noqa: E402  (district_key and fold only: no raw file is read)

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data" / "precincts" / "state-leg-ballot-native.json"  # tracked: CI and Vercel have no raw files to rebuild it
COVERAGE = json.loads((ROOT / "data" / "precincts" / "coverage.json").read_text())
STD = ROOT / "data" / "standard" / "precinct"
OFFICE_OF = {"president": "PRES", "senate": "USS", "governor": "GOV", "house": "USH", "state_house": "SLDL", "state_senate": "SLDU"}
LINES = json.loads((ROOT / "data" / "generated" / "state-leg-ballot.json").read_text())["seats"]
YEARS = [2012, 2013, 2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2025, 2026]
CHAMBERS = {"house": "SLDL", "senate": "SLDU"}
CONTESTED_MIN_SHARE = 0.05
LEG_MIN_CONTESTED = 3
MIN_COVERED = 0.95  # share of the seat's own vote cast in units that report the office
MAX_OF_LEG = 1.6    # an office with more votes than this times the seat's own race holds units beyond the seat (a county row)
REJOIN_BELOW = 0.9  # statewide rows found in under this share of the chamber's units: pair them by name
OVERLAP = 1.3       # legislative votes over this many times the unit's ballots: overlapping or multi-member seats


def standard_frame(st: str, year: int):
    """The state's as-reported precinct table as the frames build_chamber reads: office, mk (unit), county, precinct,
    district, letter (the line's side), comp (0 D, 1 R, 2 other), votes, source. The first holds only the lines the
    standard counts (`counted`: one source per race, TOTAL lines over by-mode lines, no total or subtotal places, no
    under/over votes, write-ins where the race's certified total holds them), a write-in line as other, with the
    certified county fill; the second every source's vote lines (`clean`), for same_source."""
    path = STD / str(year) / f"{st}.parquet"
    if not path.exists():
        return None, None
    t = pd.read_parquet(path, columns=["race_id", "round", "place_id", "votes", "district", "side", "source", "counted", "clean"])
    t = t.astype({"race_id": str, "place_id": str})
    t = t[(t["round"].astype(str) == "general") & t["clean"].astype(bool)]
    parts = t["race_id"].astype(str).str.split("-", n=3, expand=True)
    t = t.assign(off=parts[2], extra=parts[3] if parts.shape[1] > 3 else None)
    t = t[t["off"].isin(list(OFFICE_OF)) & ((t["off"] != "senate") | t["extra"].isna())]  # the regular Senate race only
    if t.empty:
        return None, None
    place = t["place_id"].astype(str)
    rest = place.str.split("-", n=2).str[2].fillna("")
    side = t["side"].astype(str)
    df = pd.DataFrame({"race_id": t["race_id"].to_numpy(), "fips": place.str.split("-").str[1].to_numpy(),
                       "office": t["off"].map(OFFICE_OF).to_numpy(), "mk": place.to_numpy(), "county": rest.str.split("~").str[0].to_numpy(),
                         "precinct": rest.str.split("~", n=1).str[1].fillna("").to_numpy(), "district": race_district(t, year),
                         "letter": side.to_numpy(), "comp": np.where(side == "D", 0, np.where(side == "R", 1, 2)), "votes": pd.to_numeric(t["votes"], errors="coerce").fillna(0).to_numpy(),
                         "source": t["source"].astype(str).to_numpy()})
    counted = t["counted"].astype(bool).to_numpy()
    return fill_from_county_rows(df[counted].reset_index(drop=True), year), df


def same_source(st: str, year: int, office: str, df, clean):
    """An office whose counted lines lie on another source's places than the chamber's (Texas 2016: the legislature from
    OpenElections' table, the president from the other table, whose precinct names differ) is taken from the chamber's
    own source's vote lines where those cover more of the chamber's units, as the raw-file reader did."""
    leg = df[df["office"] == office]
    if leg.empty or clean is None:
        return df
    units = set(leg["mk"])
    main = leg.groupby("source")["votes"].sum().idxmax()
    alt_all = clean[clean["source"] == main]
    for o in list(STATEWIDE) + ["USH", "SLDU" if office == "SLDL" else "SLDL"]:
        have = df[df["office"] == o]
        alt = alt_all[alt_all["office"] == o]
        if alt.empty:
            continue
        cov = len(units & set(have["mk"])) / len(units)
        cov_alt = len(units & set(alt["mk"])) / len(units)
        if cov < REJOIN_BELOW and cov_alt > cov + 0.05:
            # units the chamber's source lacks the office in keep the counted lines, paired by county and precinct
            # name (Texas 2016: Tarrant County's president is only in the other table, which writes 4391001 for 1001)
            lack = units - set(alt["mk"])
            mk_of: dict[str, set] = defaultdict(set)
            for c, p_, m in zip(leg["county"], leg["precinct"], leg["mk"]):
                if m in lack:
                    mk_of[bare_key(c, p_, m)].add(m)
            back = have.assign(mk=[next(iter(mk_of[k])) if len(mk_of.get(k, ())) == 1 else None
                                   for k in (bare_key(c, p_, m) for c, p_, m in zip(have["county"], have["precinct"], have["mk"]))])
            back = back[back["mk"].notna()]
            got = len(units & (set(alt["mk"]) | set(back["mk"]))) / len(units)
            print(f"  {st} {year} {office}: {o} from the chamber's source {main} ({cov:.0%} → {got:.0%} of its units)", flush=True)
            df = pd.concat([df[df["office"] != o], alt, back], ignore_index=True)
    return df


def bare_key(county: object, precinct: object, mk: object) -> str:
    """A precinct's county and name with a leading county number taken off (4391001 in Tarrant, 48439, is 1001; 850001
    in Collin, 48085, is 1) and leading zeros dropped."""
    fips = str(mk).split("-")[1] if str(mk).count("-") >= 2 else ""
    p_ = re.sub(r"[^A-Z0-9]", "", bm.fold(str(precinct)))
    code = str(int(fips[2:])) if len(fips) == 5 and fips.isdigit() else ""
    if code and p_.startswith(code) and len(p_) >= len(code) + 4:
        p_ = p_[len(code):]
    return f"{county}|{p_.lstrip('0')}"


_RACE_DISTRICT: dict[int, dict[str, str]] = {}
_STAND_IN: dict[int, dict[str, set]] = {}


def stand_in_districts(st: str, year: int) -> set:
    """U.S. House districts (as district keys) whose race has a candidate of no major party in its D or R slot (Alaska
    2026's Bill Hill, Wisconsin 2022's Paul Boucher): the party count there is not a two-party contest, so the seat's
    House figure is filled from the reference office as for an uncontested race."""
    if year not in _STAND_IN:
        got: dict[str, set] = defaultdict(set)
        with open(ROOT / "data" / "standard" / "totals" / f"{year}.csv", newline="") as f:
            for r in csv.DictReader(f):
                parts = r["race_id"].split("-", 3)
                if len(parts) >= 4 and parts[2] == "house" and r["slot"] in ("D", "R") and r["party"] not in ("D", "R"):
                    got[parts[1]].add(bm.district_key(_RACE_DISTRICT_OF(year).get(r["race_id"], parts[3])))
        _STAND_IN[year] = got
    return _STAND_IN[year].get(st, set())


def _RACE_DISTRICT_OF(year: int) -> dict[str, str]:
    if year not in _RACE_DISTRICT:
        with open(ROOT / "data" / "standard" / "races" / f"{year}.csv", newline="") as f:
            _RACE_DISTRICT[year] = {r["race_id"]: r["district"] for r in csv.DictReader(f)}
    return _RACE_DISTRICT[year]


def race_district(t, year: int) -> np.ndarray:
    """Each line's district: its race's, from the standard's race list (a table's own label can be another form,
    Vermont's ADD-1 or Massachusetts' 1st, or the wrong district, Texas 2016's Bowie County lines), else the
    district the table wrote (Washington's and Idaho's numbered seats are filed under the district)."""
    if year not in _RACE_DISTRICT:
        with open(ROOT / "data" / "standard" / "races" / f"{year}.csv", newline="") as f:
            _RACE_DISTRICT[year] = {r["race_id"]: r["district"] for r in csv.DictReader(f)}
    own = _RACE_DISTRICT[year]
    wrote = t["district"].astype(object).where(t["district"].notna(), "").astype(str).to_numpy()
    return np.array([own.get(r) or w for r, w in zip(t["race_id"].astype(str), wrote)], dtype=object)


def fill_from_county_rows(df, year: int):
    """The rule scripts/precincts/build_results_medsl.py fill_from_certified used, on the standard's certified county rows
    (data/standard/county/{year}.parquet): for a U.S. House or legislative race, a county whose counted precinct lines
    are missing or more than 10% off its certified D and R stands in as one countywide line per side; a county 1% to
    10% short on both sides keeps its precincts and gets one countywide line for the shortfall."""
    districted = df[df["office"].isin(["USH", "SLDL", "SLDU"])]
    if districted.empty:
        return df
    rids = set(districted["race_id"])
    c = pd.read_parquet(ROOT / "data" / "standard" / "county" / f"{year}.parquet", columns=["race_id", "round", "place_id", "party", "slot", "votes"])
    c = c.astype({"race_id": str, "round": str, "place_id": str, "party": str, "slot": str})
    c = c[c["race_id"].isin(rids) & (c["round"] == "general")]
    if c.empty:
        return df
    c["comp"] = np.where(c["party"] == "D", 0, np.where(c["party"] == "R", 1, 2))  # the layer's side: party alone
    cert = c.groupby(["race_id", "place_id", "comp"])["votes"].sum()
    got = districted.groupby(["race_id", "fips", "comp"])["votes"].sum()
    meta = districted.groupby("race_id")[["office", "district"]].first()
    # a county's fill is taken only where it brings the race's D and R nearer the certified race: a table whose
    # county code is wrong or blank (St. Louis City under St. Louis County's code, Alaska's 00000, Hawaii's blank)
    # would otherwise have its complete precincts doubled by the county it seems to lack
    race_cert = cert.groupby(level=[0, 2]).sum()
    race_got = got.groupby(level=[0, 2]).sum()
    drop, extra = set(), []
    for rid, gr in cert.groupby(level=0):
        if rid not in meta.index:
            continue
        office, district = meta.at[rid, "office"], meta.at[rid, "district"]
        now = [int(race_got.get((rid, i), 0)) for i in (0, 1)]
        want = [int(race_cert.get((rid, i), 0)) for i in (0, 1)]
        err = lambda v: abs(v[0] - want[0]) + abs(v[1] - want[1])
        for (_, fips), g in gr.groupby(level=[0, 1]):
            t = [int(g.get((rid, fips, i), 0)) for i in (0, 1, 2)]
            if t[0] + t[1] == 0:
                continue
            have = [int(got.get((rid, fips, i), 0)) for i in (0, 1, 2)]
            off = sum(abs(have[i] - t[i]) for i in (0, 1) if t[i] > 0)
            unit = f"{fips}|county|{rid}"
            if off > 0.10 * (t[0] + t[1]):
                after = [now[i] - have[i] + t[i] for i in (0, 1)]
                if err(after) < err(now):
                    now = after
                    drop.add((rid, fips))
                    extra += [(rid, fips, office, unit, fips, "", district, "DRO"[i], i, t[i]) for i in (0, 1, 2) if t[i] > 0]
            elif all(have[i] < 0.99 * t[i] for i in (0, 1) if t[i] > 0) and any(t[i] > 0 for i in (0, 1)):
                after = [now[i] + max(t[i] - have[i], 0) for i in (0, 1)]
                if err(after) < err(now):
                    now = after
                    extra += [(rid, fips, office, unit, fips, "", district, "DRO"[i], i, t[i] - have[i]) for i in (0, 1) if t[i] > have[i]]
    if drop:
        key = pd.Series(list(zip(df["race_id"], df["fips"])), index=df.index)
        df = df[~key.isin(drop)]
    if extra:
        df = pd.concat([df, pd.DataFrame(extra, columns=["race_id", "fips", "office", "mk", "county", "precinct", "district", "letter", "comp", "votes"])], ignore_index=True)
    return df


def tri() -> np.ndarray:
    return np.zeros(3)


def margin(t: np.ndarray) -> float:
    return float((t[1] - t[0]) / t.sum() * 100)


def build(st: str, year: int) -> tuple[dict, str]:
    """Each chamber from the standard's as-reported precinct table of the state and year."""
    out: dict[str, dict] = {}
    msgs = []
    if st == "CA":
        return out, "California's 2024-lines file is native"
    df, clean = standard_frame(st, year)
    if df is None or df.empty:
        return out, "no precinct table"
    for chamber, office in CHAMBERS.items():
        if not (df["office"] == office).any():
            continue
        res = build_chamber(st, year, chamber, office, rejoin(st, year, office, same_source(st, year, office, df, clean)))
        if res:
            out[chamber] = res
            msgs.append(f"{chamber} {len(res)}")
    return out, ", ".join(msgs) or "no legislative rows"


def with_comp(df):
    """The frame's D / R / other component is already set (standard_frame)."""
    return df


STATEWIDE = ("PRES", "USS", "GOV")


def unit_key(county: object, precinct: object) -> str:
    return f"{county}|{re.sub(r'[^A-Z0-9]', '', bm.fold(str(precinct)))}"


def covered(df, office: str) -> float:
    """Share of the chamber's votes cast in units that also report a statewide office."""
    leg = df[df["office"] == office]
    has = set(df.loc[df["office"].isin(STATEWIDE), "mk"])
    tot = leg["votes"].sum()
    return float(leg.loc[leg["mk"].isin(has), "votes"].sum() / tot) if tot > 0 else 0.0


def rejoin(st: str, year: int, office: str, df):
    """When the chamber's rows find statewide votes in under REJOIN_BELOW of their units (Maine 2012 names the town
    under a county code on legislative rows and under itself on the president's; New Hampshire 2016's House file holds
    the legislature alone), pair the statewide, U.S. House and other-chamber rows with the legislative units by county
    and precinct name, from this file or from MEDSL's own file for the state and year; the pairing that covers most
    is kept. Each seat still needs MIN_COVERED of its own vote in units with an office to use it."""
    base = covered(df, office)
    if base >= REJOIN_BELOW:
        return df
    leg = df[df["office"].isin(["SLDL", "SLDU"])]
    keys: dict[str, set] = defaultdict(set)
    for c, p, m in zip(leg["county"], leg["precinct"], leg["mk"]):
        keys[unit_key(c, p)].add(m)
    mk_of = {k: next(iter(v)) for k, v in keys.items() if len(v) == 1}
    other = "SLDU" if office == "SLDL" else "SLDL"
    best, best_cov = df, base
    for src in [df]:
        wanted = list(STATEWIDE) + ["USH"] + ([] if (df["office"] == other).any() else [other])
        rows = src[src["office"].isin(wanted)].copy()
        rows["mk"] = [mk_of.get(unit_key(c, p)) for c, p in zip(rows["county"], rows["precinct"])]
        rows = rows[rows["mk"].notna()]
        if rows.empty:
            continue
        rows["mk"] = rows["mk"].astype(df["mk"].dtype)
        cand = pd.concat([df[~df["office"].isin(wanted)], rows], ignore_index=True)
        cov = covered(cand, office)
        if cov > best_cov + 0.05:
            best, best_cov = cand, cov
    if best is not df:
        print(f"  {st} {year} {office}: statewide rows paired by county and precinct name ({base:.0%} → {best_cov:.0%} of the chamber's votes)", flush=True)
    return best


def build_chamber(st: str, year: int, chamber: str, office: str, df) -> dict:
    df = with_comp(df)
    offices = set(df["office"].unique())

    # per unit: one [D, R, other] per statewide office, per district for districted offices
    unit: dict[str, dict[int, np.ndarray]] = defaultdict(lambda: defaultdict(tri))
    dist: dict[str, dict[int, dict[str, np.ndarray]]] = defaultdict(lambda: defaultdict(lambda: defaultdict(tri)))
    for office_, g in df.groupby("office", sort=False):
        if office_ in ("PRES", "USS", "GOV"):
            s = g.groupby(["mk", "comp"])["votes"].sum()
            for (m, c), v in s.items():
                unit[office_][m][c] += v
        elif office_ in ("USH", "SLDL", "SLDU"):
            s = g.groupby(["mk", "district", "comp"])["votes"].sum()
            for (m, d, c), v in s.items():
                dist[office_][m][bm.district_key(str(d))][c] += v
            # A row with no district (Arkansas 2016 files some nominees with none) belongs to its unit's district:
            # the one labelled district there, or the labelled ones in proportion to their votes; none, left out.
            for m, ds in dist[office_].items():
                blank = ds.pop("", None)
                if blank is None:
                    continue
                named = {d: t.sum() for d, t in ds.items()}
                tot = sum(named.values())
                for d, w in named.items():
                    ds[d] += blank * (w / tot if tot > 0 else 1 / len(named))
    # the reference office: President in a presidential year, else governor, else Senate, of those reported in the
    # chamber's own units (Minnesota 2020's president is a separate official file whose places are not the table's)
    leg_units = set(dist[office]) if office in dist else set()
    def on_units(o: str) -> bool:
        return o in offices and len(leg_units & set(unit[o])) >= REJOIN_BELOW * max(len(leg_units), 1)
    ref_office = next((o for o in (["PRES"] if year % 4 == 0 else []) + ["GOV", "USS"] if on_units(o)), None)

    def contested_set(office: str) -> set[str]:
        tot: dict[str, np.ndarray] = defaultdict(tri)
        for m, ds in dist[office].items():
            for d, t in ds.items():
                tot[d] += t
        stand_in = stand_in_districts(st, year) if office == "USH" else set()
        return {d for d, t in tot.items() if t[0] + t[1] > 0 and min(t[0], t[1]) / (t[0] + t[1]) >= CONTESTED_MIN_SHARE and d not in stand_in}

    def fill_parts(office: str, min_contested: int):
        """Per unit: (own votes in contested districts, reference votes beside them, reference votes beside the rest); and the
        state gap. With no statewide race on the ballot (Montana 2022) the reference is the office's own vote, and only a seat
        lying wholly inside contested districts gets a figure (the uncontested rest has nothing to be filled from)."""
        if office not in dist:
            return None
        cs = contested_set(office)
        if len(cs) < min_contested:
            return None
        parts, own_all, ref_all = {}, tri(), tri()
        # every unit with the reference office: one with no row of this office (an uncontested seat left off the
        # ballot, as Florida and North Carolina do) is all uncontested part, filled
        for m in (dist[office] if ref_office is None else unit[ref_office]):
            ds = dist[office].get(m, {})
            tot = sum((t.sum() for t in ds.values()), 0.0)
            own = sum((t for d, t in ds.items() if d in cs), tri())
            if ref_office is None:
                rest = sum((t for d, t in ds.items() if d not in cs), tri())
                parts[m] = (own, own.copy(), rest)
                continue
            ref = unit[ref_office][m]
            frac = own.sum() / tot if tot > 0 else 0.0
            parts[m] = (own, ref * frac, ref * (1 - frac))
            if own.sum() > 0 and ref.sum() > 0:
                own_all += own
                ref_all += ref * frac
        if ref_office is None:
            return parts, None
        if own_all.sum() <= 0 or ref_all.sum() <= 0:
            return None
        return parts, margin(own_all) - margin(ref_all)

    if office not in dist:
        return {}
    other = "SLDU" if office == "SLDL" else "SLDL"
    fills = {"H": fill_parts("USH", 1)}
    matched = COVERAGE["states"].get(st, {}).get("years", {}).get(str(year), {}).get(other, {}).get("matched")
    if matched is None or matched >= 0.6:
        fills["O"] = fill_parts(other, LEG_MIN_CONTESTED)
    seats: dict[str, dict] = defaultdict(lambda: {"L": tri(), "P": tri(), "S": tri(), "G": tri(), "n": 0, "split": 0.0,
                                                "H": [tri(), tri(), tri()], "O": [tri(), tri(), tri()], "cov": defaultdict(float)})
    for m, ds in dist[office].items():
        tot = sum(t.sum() for t in ds.values())
        if tot <= 0:
            continue
        # The unit's ballots: its largest single-winner office. Legislative votes well above that mean the seats
        # OVERLAP (New Hampshire's floterial seats: every voter of the town votes in both) or elect several members,
        # and each seat takes the whole unit; otherwise the unit is divided between its seats by their own vote.
        ballots = max([unit[o][m].sum() for o in ("PRES", "USS", "GOV") if m in unit[o]]
                      + ([sum(x.sum() for x in dist["USH"].get(m, {}).values())] if "USH" in dist else []) + [0.0])
        overlap = len(ds) > 1 and ballots > 0 and tot > OVERLAP * ballots
        for d, t in ds.items():
            w = 1.0 if overlap or len(ds) == 1 else t.sum() / tot
            e = seats[d]
            e["L"] += t
            e["n"] += 1
            if len(ds) > 1 and not overlap:
                e["split"] += t.sum()
            for f, o in (("P", "PRES"), ("S", "USS"), ("G", "GOV")):
                if m in unit[o] and unit[o][m].sum() > 0:
                    e[f] += unit[o][m] * w
                    e["cov"][f] += t.sum()
            for f, fp in fills.items():
                if fp and m in fp[0]:
                    own, rin, rout = fp[0][m]
                    e[f][0] += own * w
                    e[f][1] += rin * w
                    e[f][2] += rout * w
                    e["cov"][f] += t.sum()
    lines = LINES.get(str(year), {}).get(st, {}).get(chamber, {})
    # The 2024-lines file's own codes only: a seat an earlier run of this script added under its bare key (no 2024-lines entry
    # beside it, so no `fb`) is not a code, and would keep that key in place of the file's code once the file has one.
    by_key = {bm.district_key(c): c for c, b in lines.items() if not (b.get("src") == "native" and "fb" not in b)}
    res: dict[str, dict] = {}
    for d, e in seats.items():
        L = e["L"]
        if L.sum() <= 0:
            continue
        # d is a key already; keying it again moves a name with two numbers ("RUTLAND51" from "Rutland 5-1" would read as "51 RUTLAND")
        code = by_key.get(d) or by_key.get(bm.district_key(d), d)
        r: dict = {"L": [round(margin(L), 2), int(round(L.sum())), int(round(L[0])), int(round(L[1]))], "n": e["n"], "split": round(e["split"] / L.sum(), 3)}
        full = lambda f: e["cov"][f] >= MIN_COVERED * L.sum()  # noqa: E731
        for f in ("P", "S", "G"):
            t_ = e[f]
            if t_.sum() > 0 and full(f) and t_.sum() <= MAX_OF_LEG * L.sum():
                r[f] = [round(margin(t_), 2), int(round(t_.sum()))]
        for f, fp in fills.items():
            if not fp or not full(f):
                continue
            own, rin, rout = e[f]
            w_in, w_out = rin.sum(), rout.sum()
            if w_in + w_out <= 0 or (fp[1] is None and w_out > 0) or w_in + w_out > MAX_OF_LEG * L.sum():
                continue
            m_in = margin(own) if own.sum() > 0 else 0.0
            m_out = margin(rout) + fp[1] if w_out > 0 else 0.0
            r[f] = [round((w_in * m_in + w_out * m_out) / (w_in + w_out), 2), round(w_in / (w_in + w_out), 3)]
        res[code] = r
    return res


def main() -> None:
    years = [int(a) for a in ARGS if a.isdigit()] or YEARS
    only = None
    if "--states" in ARGS:
        only = ARGS[ARGS.index("--states") + 1].upper().split(",")
    data = json.loads(OUT.read_text()) if OUT.exists() else {"seats": {}}
    for year in years:
        states = only or sorted(p.stem for p in (STD / str(year)).glob("??.parquet"))
        for st in states:
            try:
                res, msg = build(st, year)
            except Exception as e:  # one state's quirk should not stop the run
                res, msg = {}, f"FAILED {type(e).__name__}: {str(e)[:200]}"
            print(f"{year} {st}: {msg}", flush=True)
            ys = data["seats"].setdefault(str(year), {})
            if res:
                ys[st] = res
            else:
                ys.pop(st, None)
    OUT.write_text(json.dumps(data, separators=(",", ":")))
    print(f"→ {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
