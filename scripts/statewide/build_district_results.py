#!/usr/bin/env python3
"""Tracked statewide races by congressional district, on the lines in use at each election.

Writes data-entry/statewide/statewide_district_results.csv (one row per race and district) and
data-entry/statewide/district_coverage.md.

METHOD. A race's county results (statewide_county_results.csv) are exact, so a district made of whole
counties is exact. A county divided between districts is divided party by party: each district gets the
share of the county's Democratic vote that it cast for the reference contests on the same ballot
(governor, U.S. Senate, president), and likewise for the Republican vote and for the total. Those shares
come from the precinct project: every year's results sit on the 2024 precincts
(public/precincts/results/{ST}/{year}.json), and each precinct is placed in that year's districts by
2020 census block (scripts/statewide/build_cd_shares.py). Where the Census Bureau publishes no block file
for a year's lines (Pennsylvania 2016, North Carolina 2020, the 2026 redraws) the precinct's district is
the one whose U.S. House contest it voted in that year.

So the only estimated part of a district's figure is how a divided county's votes fall on each side of
the line, and that estimate assumes the office's voters are spread inside the county as the top of the
ticket's are. `est_pct` on each row is the share of the district's votes that came from divided counties.

  python3 scripts/statewide/build_district_results.py            # build
  python3 scripts/statewide/build_district_results.py --validate # run the method on governor / Senate /
                                                                 # president and compare with the by-district
                                                                 # results the site already holds
"""
from __future__ import annotations

import csv
import json
import statistics
import sys
from collections import defaultdict
from functools import lru_cache
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import sources as S  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
SW = ROOT / "data-entry" / "statewide"
PRE = ROOT / "data-entry" / "precincts"
RES = ROOT / "public" / "precincts" / "results"
SHARES = SW / "raw" / "cd-shares"
REF_OFFICES = ("GOV", "USS", "PRES")
# Top-of-ticket contests between two candidates of one party: no use for dividing a county by party.
SAME_PARTY = {("CA", 2016, "USS"), ("CA", 2018, "USS")}
# 2026 districts that differ from the 119th Congress (data-entry/house_redistrict.csv, new_26 = Yes).
REDRAWN_2026 = {"AL", "CA", "FL", "LA", "NC", "OH", "TN", "TX", "UT"}
STATE_FIPS = {"AL": "01", "AK": "02", "AZ": "04", "AR": "05", "CA": "06", "CO": "08", "CT": "09", "DE": "10", "FL": "12", "GA": "13", "HI": "15", "ID": "16", "IL": "17", "IN": "18", "IA": "19", "KS": "20", "KY": "21", "LA": "22", "ME": "23", "MD": "24", "MA": "25", "MI": "26", "MN": "27", "MS": "28", "MO": "29", "MT": "30", "NE": "31", "NV": "32", "NH": "33", "NJ": "34", "NM": "35", "NY": "36", "NC": "37", "ND": "38", "OH": "39", "OK": "40", "OR": "41", "PA": "42", "RI": "44", "SC": "45", "SD": "46", "TN": "47", "TX": "48", "UT": "49", "VT": "50", "VA": "51", "WA": "53", "WV": "54", "WI": "55", "WY": "56"}


# ── districts in use ─────────────────────────────────────────────────────────────────────────

@lru_cache(maxsize=None)
def district_counts() -> dict[tuple[str, int], int]:
    """Number of House districts per state and House-election year, from the site's House results."""
    seen = defaultdict(set)
    with open(ROOT / "data-entry" / "house_district_county_results.csv", newline="") as f:
        for r in csv.DictReader(f):
            seen[(r["state"], int(r["year"]))].add(int(r["district"]))
    # A seat nobody contested can be missing from that file: the highest district number is the count.
    out = {k: max(len(v), max(v)) for k, v in seen.items()}
    for (st, y), n in list(out.items()):
        if y == 2024:
            out[(st, 2026)] = n
    return out


def house_year(year: int) -> int:
    """The House election whose lines an election in `year` was held on."""
    return year if year % 2 == 0 else year - 1


def n_districts(st: str, year: int) -> int:
    return district_counts().get((st, house_year(year)), 0)


def lines(st: str, year: int) -> tuple[str, int]:
    """How precincts are placed in districts for this state and year: ("blocks", era) or ("house", year)."""
    hy = house_year(year)
    if hy == 2016:
        return ("house", 2016) if st == "PA" else ("blocks", 116)
    if hy == 2018:
        return ("blocks", 116)
    if hy == 2020:
        return ("house", 2020) if st == "NC" else ("blocks", 116)
    if hy == 2022:
        return ("blocks", 118)
    if hy == 2024:
        return ("blocks", 119)
    if st not in REDRAWN_2026:
        return ("blocks", 119)
    return ("blocks", 2026) if (SHARES / f"{st}-2026.json").exists() else ("house", 2026)


# ── precinct layer ───────────────────────────────────────────────────────────────────────────

@lru_cache(maxsize=None)
def counties_of(st: str) -> list[str]:
    meta = json.load(open(PRE / "anchors" / f"{st}.json"))
    return [meta["precincts"][p]["county"] for p in sorted(meta["precincts"], key=int)]


@lru_cache(maxsize=64)
def results(st: str, year: int) -> dict | None:
    p = RES / st / f"{year}.json"
    return json.load(open(p)) if p.exists() else None


@lru_cache(maxsize=None)
def block_shares(st: str, era: int) -> dict[int, list]:
    d = json.load(open(SHARES / f"{st}-{era}.json"))
    return {int(k): v for k, v in d["shares"].items()}


@lru_cache(maxsize=None)
def house_shares(st: str, year: int) -> dict[int, list] | None:
    """Precinct → districts from the year's own U.S. House votes (a divided precinct by its House vote)."""
    d = results(st, year)
    if not d or "USH" not in d.get("districts", {}):
        return None
    parts = defaultdict(list)
    for i, dist, a, b, c in d.get("split", {}).get("USH", []):
        parts[i].append((str(dist).zfill(2), a + b + c))
    out = {}
    for i, lab in enumerate(d["districts"]["USH"]):
        ps = parts.get(i)
        tot = sum(w for _, w in ps) if ps else 0
        if tot > 0:
            out[i] = [[dist, w / tot] for dist, w in ps if w > 0]
        elif lab:
            out[i] = [[str(lab).zfill(2), 1.0]]
    return out


# States whose 2026 precincts are placed by the U.S. House ballots cast in them, not by census block: North
# Carolina's Guilford County reports part of each precinct's vote in a neighbouring district (the file's `split`
# rows), which blocks cannot see. With blocks, districts 5, 6 and 9 miss the House race's own totals by up to
# 14%; with the ballots they match it. Not the rule everywhere: Florida's and Alabama's 2026 files do not label
# every precinct (tested 2026-12-26: Florida's districts move by up to 14 points).
HOUSE_VOTE_2026 = {"NC"}


def precinct_districts(st: str, year: int) -> tuple[dict[int, list] | None, str]:
    kind, key = lines(st, year)
    if kind == "blocks" and key == 2026 and year == 2026 and st in HOUSE_VOTE_2026:
        sh = house_shares(st, 2026)
        if sh:
            return sh, "2026 U.S. House vote by precinct"
    if kind == "blocks":
        if key == 2026:
            return block_shares(st, key), "census blocks, 2026 lines" + (" (site's district drawing)" if st in ("AL", "OH", "TN", "LA") else " (state block file)")
        return block_shares(st, key), f"census blocks, {key}th Congress"
    sh = house_shares(st, key)
    return sh, f"{key} U.S. House vote by precinct"


def reference_years(st: str, year: int) -> list[int]:
    return sorted({int(p.stem) for p in (RES / st).glob("*.json")}, key=lambda y: (abs(y - year), y))


def reference_offices(st: str, y: int, year: int, exclude: tuple[str, ...] = (), only: tuple[str, ...] = ()) -> list[str]:
    d = results(st, y)
    offs = [o for o in REF_OFFICES if o in d["offices"] and not (y == year and o in exclude) and (st, y, o) not in SAME_PARTY]
    if only:
        offs = [o for o in offs if o in only and y == year] or ([o for o in only if o == "USH" and y == year and "USH" in d["offices"]])
    return offs


def cells(st: str, year: int, exclude: tuple[str, ...] = (), only: tuple[str, ...] = ()):
    """{county: {district: [dem, rep, total]}} of reference votes, plus a description. The reference is
    this year's governor / Senate / president vote by precinct; a county with none that year (a precinct
    file that does not cover it, or no such contest on the ballot) takes the nearest year's instead."""
    shares, how = precinct_districts(st, year)
    if shares is None:
        return None, f"no precinct placement ({how})"
    cty = counties_of(st)
    out: dict[str, dict[str, list[float]]] = {}
    used = []
    for y in ([year] if only else reference_years(st, year)):
        if results(st, y) is None:
            continue
        offs = reference_offices(st, y, year, exclude, only)
        if not offs:
            continue
        ref = results(st, y)
        part = defaultdict(lambda: defaultdict(lambda: [0.0, 0.0, 0.0]))
        for o in offs:
            for i, v in enumerate(ref["offices"][o]):
                if not v or i not in shares or cty[i] in out:
                    continue
                d_, r_, o_ = v[0], v[1], (v[2] if len(v) > 2 else 0)
                for dist, s_ in shares[i]:
                    c = part[cty[i]][dist]
                    c[0] += d_ * s_
                    c[1] += r_ * s_
                    c[2] += (d_ + r_ + o_) * s_
        new = {c: {d: w for d, w in v.items()} for c, v in part.items() if sum(w[2] for w in v.values()) > 0}
        if new:
            out.update(new)
            used.append((y, offs, len(new)))
        if len(out) >= len(set(cty)):
            break
    if not out:
        return None, "no reference votes"
    main = used[0]
    desc = f"{how}; divided counties by {main[0]} {'+'.join(main[1])}"
    if len(used) > 1:
        desc += " (" + ", ".join(f"{n} counties by {y} {'+'.join(o)}" for y, o, n in used[1:]) + ")"
    return out, desc


def allocate(st: str, year: int, county_votes: dict[str, tuple[float, float, float]], exclude: tuple[str, ...] = (), only: tuple[str, ...] = ()):
    """county_votes {fips: (dem, rep, total)} → ({district: [dem, rep, total, votes from divided counties]}, note)."""
    n = n_districts(st, year)
    if n == 1:
        tot = [sum(v[k] for v in county_votes.values()) for k in range(3)]
        return {"00": tot + [0.0]}, "one district: the statewide result"
    cl, note = cells(st, year, exclude, only)
    if cl is None:
        return None, note
    out = defaultdict(lambda: [0.0, 0.0, 0.0, 0.0])
    lost = 0.0
    for fips, v in county_votes.items():
        c = cl.get(fips)
        if not c:
            lost += v[2]
            continue
        divided = len([d for d, w in c.items() if w[2] > 0]) > 1
        for k in range(3):
            tot = sum(w[k] for w in c.values())
            basis = k if tot > 0 else 2
            tot = tot if tot > 0 else sum(w[2] for w in c.values())
            if tot <= 0:
                lost += v[k] if k == 2 else 0
                continue
            for dist, w in c.items():
                out[dist][k] += v[k] * w[basis] / tot
        if divided:
            tot = sum(w[2] for w in c.values())
            for dist, w in c.items():
                out[dist][3] += v[2] * w[2] / tot
    total = sum(v[2] for v in county_votes.values())
    if total and lost / total > 0.005:
        note += f"; {lost / total:.1%} of votes in counties the precinct layer does not know"
    return dict(out), note


# ── the office's own precinct votes (MEDSL) ──────────────────────────────────────────────────
#
# MEDSL's precincts are named, not drawn, so they cannot be placed in districts by census block. What
# they can say is how the office ran against the top of the ticket on each side of a county's district
# line: a MEDSL precinct is put on a side by the U.S. House contest it voted in, and within each side the
# office's Democratic votes are divided by the top of the ticket's Democratic votes (likewise Republican,
# and total). That ratio is then applied to the top-of-ticket votes that the block method places on that
# side. A countywide absentee line, or a precinct whose House contest was not printed, has no side and
# only counts toward the county's overall ratio, which is also what a thinly covered side falls back on.

MEDSL_BY_STATE = PRE / "raw" / "medsl"
MEDSL_OFFICE = SW / "raw" / "precinct"
KEY = ["county", "jurisdiction", "precinct"]
MIN_SIDE_VOTES = 200      # reference votes a side needs before its own ratio is trusted
MIN_LABELLED = 0.5        # share of a county's office votes that must sit in precincts with a House label


@lru_cache(maxsize=8)
def medsl_rows(st: str, year: int):
    import pandas as pd
    frames = []
    # 2026: scripts/statewide/extract_2026_precinct.py writes every office it needs under one set of keys.
    paths = (MEDSL_OFFICE / "2026" / f"{st}.parquet",) if year == 2026 else (MEDSL_BY_STATE / str(year) / "by_state" / f"{st}.parquet", MEDSL_OFFICE / str(year) / f"{st}.parquet")
    for p in paths:
        if p.exists():
            frames.append(pd.read_parquet(p))
    if not frames:
        return None
    df = pd.concat(frames, ignore_index=True)
    df = df[~df["candidate"].fillna("").map(lambda c: bool(S.NOT_A_CANDIDATE.match(c)) or not c)]
    # A candidate's precinct figure is either a TOTAL row or one row per voting mode, sometimes both: TOTAL wins.
    df["is_total"] = df["mode"].isin(["TOTAL", ""])
    g = df.groupby(["office", "district"] + KEY + ["candidate", "party", "is_total"], dropna=False)["votes"].sum().reset_index()
    has_total = g[g["is_total"]].groupby(["office", "district"] + KEY + ["candidate"]).size().rename("ht").reset_index()
    g = g.merge(has_total, how="left", on=["office", "district"] + KEY + ["candidate"])
    g = g[g["is_total"] | g["ht"].isna()]
    return g.drop(columns=["is_total", "ht"])


def party_votes(rows, office: str):
    """Per precinct: the leading Democrat's votes, the leading Republican's, and everyone's (fusion lines summed)."""
    o = rows[rows["office"] == office]
    if o.empty:
        return None
    tot = o.groupby("candidate")["votes"].sum()
    def top(word):
        names = set(o.loc[o["party"].fillna("").str.contains(word), "candidate"])
        return max(names, key=lambda n: tot.get(n, 0)) if names else None
    d, r = top("DEMOCRAT"), top("REPUBLICAN")
    if not d or not r or d == r:
        return None
    out = o.groupby(KEY)["votes"].sum().rename("t").to_frame()
    out["d"] = o[o["candidate"] == d].groupby(KEY)["votes"].sum()
    out["r"] = o[o["candidate"] == r].groupby(KEY)["votes"].sum()
    return out.fillna(0)


def house_labels(rows):
    """Long table: precinct, district (2 digits), share of the precinct's U.S. House vote cast there."""
    h = rows[rows["office"] == "USH"]
    if h.empty:
        return None
    h = h.assign(dist=h["district"].map(lambda d: f"{int(d):02d}" if str(d).strip().isdigit() else None)).dropna(subset=["dist"])
    g = h.groupby(KEY + ["dist"])["votes"].sum().rename("w").reset_index()
    g = g[g["w"] > 0]
    g["w"] = g["w"] / g.groupby(KEY)["w"].transform("sum")
    return g


def medsl_office(rows, winner: str, runner: str | None) -> str | None:
    """The MEDSL office whose candidates include the race's winner and runner-up (the most votes if several)."""
    if rows is None:
        return None
    best = None
    for office, g in rows.groupby("office", dropna=False):
        names = set(g["candidate"])
        w = S.matches(winner, names)
        if w and (not runner or S.matches(runner, names) - w):
            v = g["votes"].sum()
            if best is None or v > best[0]:
                best = (v, office)
    return best[1] if best else None


def race_votes(rows, office_name: str | None, winner: str, runner: str | None, winner_is_dem: bool):
    """Per precinct: the race's dem-slot, rep-slot and total votes. With no office name (2026, where each
    state words its contests its own way) the contest is found by its candidates."""
    o = rows[rows["office"] == office_name] if office_name else rows[rows["office"].str.startswith("SW ")]
    if o.empty:
        return None
    best = None
    for dist, g in o.groupby("district" if office_name else "office", dropna=False):
        names = set(g["candidate"])
        w = S.matches(winner, names)
        r = (S.matches(runner, names) - w) if runner else set()
        if w and (r or not runner):
            score = (2 if r else 1, g["votes"].sum())
            if best is None or score > best[0]:
                best = (score, g, w, r)
    if best is None:
        return None
    _, g, w, r = best
    out = g.groupby(KEY)["votes"].sum().rename("t").to_frame()
    wv = g[g["candidate"].isin(w)].groupby(KEY)["votes"].sum()
    rv = g[g["candidate"].isin(r)].groupby(KEY)["votes"].sum() if r else 0
    out["d"], out["r"] = (wv, rv) if winner_is_dem else (rv, wv)
    return out.fillna(0)


def allocate_with_precincts(st: str, year: int, county_votes, office_frame, exclude: tuple[str, ...] = (), force_direct: bool = False):
    """As allocate(), with each side of a divided county scaled by how the office ran against the top of
    the ticket there. Returns (districts, note) or (None, reason) when the precinct rows cannot be used."""
    import pandas as pd
    if n_districts(st, year) == 1:
        return allocate(st, year, county_votes)
    rows = medsl_rows(st, year)
    if rows is None or office_frame is None:
        return None, "no precinct rows"
    ref_file = results(st, year)
    if ref_file is None:
        return None, "no precinct layer for the year"
    common, ref = [], None
    for o in REF_OFFICES:
        if o in exclude or o not in ref_file["offices"] or (st, year, o) in SAME_PARTY:
            continue
        pv = party_votes(rows, o)
        if pv is not None:
            common.append(o)
            ref = pv if ref is None else ref.add(pv, fill_value=0)
    labels = house_labels(rows)
    if labels is None:
        return None, "no U.S. House rows to place MEDSL precincts"
    # No governor, Senate or president rows in the precinct file for the year (MEDSL's 2020 president file
    # is not public; Pennsylvania 2020, New Mexico 2022): the ratio has nothing to stand on. Summing the
    # office's votes by House label directly was tested (--validate, "direct") and is not used: it is as good
    # in most states and far off in a few (Washington 2020, Tennessee 2022), with no way to tell which.
    direct = force_direct
    if not common and not direct:
        return None, "no top-of-ticket contest in both the precinct rows and the precinct layer"
    cl, note = cells(st, year, only=tuple(common)) if common and not direct else cells(st, year, exclude)
    if cl is None:
        return None, note
    if ref is None:
        ref = office_frame * 0
    k = office_frame.join(ref, how="outer", rsuffix="_ref").fillna(0).reset_index()
    county_tot = k.groupby("county")[["d", "r", "t", "d_ref", "r_ref", "t_ref"]].sum()
    lab = k.merge(labels, on=KEY)
    for c in ("d", "r", "t", "d_ref", "r_ref", "t_ref"):
        lab[c] = lab[c] * lab["w"]
    side = lab.groupby(["county", "dist"])[["d", "r", "t", "d_ref", "r_ref", "t_ref"]].sum()
    labelled = lab.groupby("county")["t"].sum()

    out = defaultdict(lambda: [0.0, 0.0, 0.0, 0.0])
    used = plain = 0.0
    lost = 0.0
    for fips, v in county_votes.items():
        c = cl.get(fips)
        if not c or sum(w[2] for w in c.values()) <= 0:
            lost += v[2]
            continue
        dists = [d for d, w in c.items() if w[2] > 0]
        divided = len(dists) > 1
        ct = county_tot.loc[fips] if fips in county_tot.index else None
        covered = ct is not None and ct["t"] > 0 and labelled.get(fips, 0) / ct["t"] >= MIN_LABELLED
        est = {}
        # Direct: usable only if every side that holds a real share of the county has labelled precincts
        # (a House seat nobody contested is not printed in some states, and its precincts carry no label).
        direct_ok = direct and divided and covered and all(
            (fips, d) in side.index and side.loc[(fips, d)]["t"] > 0 for d in dists if c[d][2] / sum(w[2] for w in c.values()) > 0.03)
        for kk, (col, refcol) in enumerate((("d", "d_ref"), ("r", "r_ref"), ("t", "t_ref"))):
            tot = sum(w[kk] for w in c.values())
            basis = kk if tot > 0 else 2
            e = {}
            for d in dists:
                a = c[d][basis]
                if direct:
                    e[d] = float(side.loc[(fips, d)][col]) if direct_ok and (fips, d) in side.index else (a if not direct_ok else 0.0)
                    continue
                ratio = None
                if divided and covered and (fips, d) in side.index:
                    s_ = side.loc[(fips, d)]
                    if s_[refcol] >= MIN_SIDE_VOTES:
                        ratio = s_[col] / s_[refcol]
                if ratio is None and ct is not None and ct[refcol] > 0 and covered:
                    ratio = ct[col] / ct[refcol]
                e[d] = a * (ratio if ratio is not None else 1.0)
            if sum(e.values()) <= 0:
                e = {d: c[d][2] for d in dists}
            est[kk] = e
        if direct and not direct_ok:
            covered = False
        for kk in range(3):
            tot = sum(est[kk].values())
            for d in dists:
                out[d][kk] += v[kk] * est[kk][d] / tot
        if divided:
            tot = sum(est[2].values())
            for d in dists:
                out[d][3] += v[2] * est[2][d] / tot
            if covered:
                used += v[2]
            else:
                plain += v[2]
    div = used + plain
    note = f"{note}; office's own precinct votes in {used / div:.0%} of divided-county votes" if div else note
    total = sum(v[2] for v in county_votes.values())
    if total and lost / total > 0.005:
        note += f"; {lost / total:.1%} of votes in counties the precinct layer does not know"
    return dict(out), note


# ── validation against the by-district results the site holds ─────────────────────────────────

def validate():
    """Run the method on contests whose by-district result the site already holds. Margins are two-party
    (the county files and the by-district file do not always count the same "other" votes), and a
    state-contest whose county file and by-district file disagree statewide by over 0.3 is left out."""
    truth = defaultdict(dict)
    with open(ROOT / "data-entry" / "house_statewide_results.csv", newline="") as f:
        for r in csv.DictReader(f):
            try:
                d_, r_ = float(r["dem_votes"].replace(",", "")), float(r["rep_votes"].replace(",", ""))
                truth[(r["state_abbr"], int(r["year"]), r["race"])][f"{int(r['district_id']) % 100:02d}"] = (d_, r_)
            except ValueError:
                pass
    rows = []
    for office, code, stem in (("Governor", "GOV", "county_governor_results"), ("Senate", "USS", "county_senate_results"), ("President", "PRES", None)):
        for year in range(2016, 2026):
            county = defaultdict(dict)
            p = ROOT / "data-entry" / f"{stem}_{year}.csv" if stem else ROOT / "data" / "county_presidential_results_2008_2024.csv"
            if not p.exists() or (not stem and year % 4):
                continue
            for r in csv.DictReader(open(p, newline="")):
                try:
                    county[r["state"]][r["county_id"].zfill(5)] = (float(r[f"dem_{year}"] or 0), float(r[f"gop_{year}"] or 0), float(r[f"total_{year}"] or 0))
                except (ValueError, KeyError):
                    pass
            for st, cv in sorted(county.items()):
                t = truth.get((st, year, office))
                if not t or len(t) < 2 or n_districts(st, year) != len(t) or (st, year, code) in SAME_PARTY:
                    continue
                td, tr = sum(v[0] for v in t.values()), sum(v[1] for v in t.values())
                cd, cr = sum(v[0] for v in cv.values()), sum(v[1] for v in cv.values())
                if min(td + tr, cd + cr) <= 0 or abs((td - tr) / (td + tr) - (cd - cr) / (cd + cr)) * 100 > 0.3:
                    continue
                for mode, kw in (("other", {"exclude": (code,)}), ("own", {"only": (code,)}), ("precinct", {}), ("direct", {})):
                    if mode == "direct":
                        rows_ = medsl_rows(st, year) if year % 2 == 0 and year <= 2022 else None
                        frame = party_votes(rows_, code) if rows_ is not None else None
                        res, note = allocate_with_precincts(st, year, cv, frame, exclude=(code,), force_direct=True) if frame is not None else (None, "")
                    elif mode == "precinct":
                        rows_ = medsl_rows(st, year) if year % 2 == 0 and year <= 2022 else None
                        frame = party_votes(rows_, code) if rows_ is not None else None
                        res, note = allocate_with_precincts(st, year, cv, frame, exclude=(code,)) if frame is not None else (None, "")
                    else:
                        res, note = allocate(st, year, cv, **kw)
                    if res is None:
                        continue
                    diffs = []
                    for dist, (a, b) in t.items():
                        v = res.get(dist)
                        if v and v[0] + v[1] > 0 and a + b > 0:
                            diffs.append(abs((v[0] - v[1]) / (v[0] + v[1]) - (a - b) / (a + b)) * 100)
                    if diffs:
                        rows.append((st, year, code, mode, statistics.mean(diffs), max(diffs), note))
    return rows


def summary(rows, mode):
    ok = [r for r in rows if r[3] == mode]
    return (f"{mode}: {len(ok)} state-contests; mean {statistics.mean(r[4] for r in ok):.3f}; median {statistics.median(r[4] for r in ok):.3f}; "
            f"under 0.25: {sum(r[4] < 0.25 for r in ok)}; under 0.5: {sum(r[4] < 0.5 for r in ok)}; worst district {max(r[5] for r in ok):.2f}")


# ── build ─────────────────────────────────────────────────────────────────────────────────────

FIELDS = ["race_id", "state", "year", "district_id", "district_name", "dem_votes", "rep_votes", "total_votes", "dem_pct", "rep_pct", "margin", "est_pct", "missing_pct", "method"]


def missing_share(st: str, year: int, county_votes) -> dict[str, float]:
    """{district: share of its top-of-ticket vote cast in counties this race has no results for}."""
    cl, _ = cells(st, year)
    if cl is None:
        return {}
    tot, gone = defaultdict(float), defaultdict(float)
    for fips, c in cl.items():
        for d, w in c.items():
            tot[d] += w[2]
            if fips not in county_votes:
                gone[d] += w[2]
    return {d: gone[d] / tot[d] for d in tot if tot[d] > 0 and gone[d] > 0}


def whole(values: list[float], total: int) -> list[int]:
    """Round to whole votes that still add up to `total` (largest remainders get the spare votes)."""
    base = [int(v) for v in values]
    spare = total - sum(base)
    order = sorted(range(len(values)), key=lambda i: values[i] - base[i], reverse=True)
    for i in order[:max(0, spare)]:
        base[i] += 1
    return base


def build():
    import re
    races = list(csv.DictReader(open(SW / "statewide_races.csv", newline="")))
    county = defaultdict(dict)
    for r in csv.DictReader(open(SW / "statewide_county_results.csv", newline="")):
        county[r["race_id"]][r["county_fips"].zfill(5)] = (float(r["dem_votes"] or 0), float(r["rep_votes"] or 0), float(r["total_votes"] or 0))
    out, log = [], []
    import texas_tlc
    # 2012-2015 races have no precinct files and their own builder (scripts/project2012/
    # build-statewide-districts-2012-2015.py); their rows are carried over untouched.
    early = [x for x in csv.DictReader(open(SW / "statewide_district_results.csv", newline="")) if int(x["year"]) < 2016]
    for r in races:
        rid, st, year = r["race_id"], r["state"], int(r["year"])
        if year < 2016:
            continue
        # Texas 2022 and 2024: the Legislative Council's own by-district count, in place of an estimate.
        official = texas_tlc.district_rows(year, r["dem_candidate"], r["rep_candidate"]) if st == "TX" and year in (2022, 2024) and r["dem_party"] == "D" and r["rep_party"] == "R" else None
        if official:
            for num, (dv, rv, tv) in sorted(official.items()):
                out.append({"race_id": rid, "state": st, "year": year, "district_id": 4800 + num, "district_name": f"TX-{num:02d}", "dem_votes": dv, "rep_votes": rv, "total_votes": tv,
                            "dem_pct": round(dv / tv * 100, 2), "rep_pct": round(rv / tv * 100, 2), "margin": round((dv - rv) / tv * 100, 2), "est_pct": 0, "missing_pct": 0, "method": "official"})
            log.append((rid, "official", f"Texas Legislative Council Red-206 election analysis, PLANC2193, {year} general election"))
            continue
        cv = county.get(rid)
        if not cv:
            log.append((rid, "none", "no county results for this race (statewide_races.csv status no_county)"))
            continue
        res = note = None
        method = "counties + top of ticket"
        m = re.search(r"office ['\"](.*)['\"]$", r["source_detail"])
        if n_districts(st, year) == 1:
            res, note = allocate(st, year, cv)
            method = "statewide"
        elif n_districts(st, year) == 0:
            log.append((rid, "none", "no House districts on file for the year"))
            continue
        else:
            # A race read from the state's own file (2016-2024) keeps its county figures; MEDSL's precinct rows for
            # the office, found by its candidates, only divide the counties a district line crosses.
            from_state = r["source"] == "state" and year % 2 == 0 and year < 2026
            if (r["source"] == "medsl" and m and year % 2 == 0) or year == 2026 or from_state:
                rows = medsl_rows(st, year)
                win_dem = r["winner_slot"] == "dem"
                winner, runner = (r["dem_candidate"], r["rep_candidate"]) if win_dem else (r["rep_candidate"], r["dem_candidate"])
                office = None if year == 2026 else medsl_office(rows, winner, runner) if from_state else m.group(1).upper()
                frame = race_votes(rows, office, winner, runner or None, win_dem) if rows is not None and (office or year == 2026) else None
                if frame is not None:
                    res, note = allocate_with_precincts(st, year, cv, frame)
                    if res is not None and "own precinct votes in" in note:
                        method = "counties + precinct votes"
                    elif res is None:
                        why = note
                        res, note = allocate(st, year, cv)
                        note = f"{note}; precinct rows not used: {why}" if res is not None else note
            if res is None:
                res, note = allocate(st, year, cv)
        if res is None:
            log.append((rid, "none", note))
            continue
        n = n_districts(st, year)
        dists = sorted(res)
        if n > 1 and len(dists) != n:
            note += f"; {len(dists)} districts found, {n} expected"
        miss = missing_share(st, year, cv) if n > 1 else {}
        if miss:
            note += "; county results missing for part of " + ", ".join(f"{st}-{int(d):02d} ({v:.0%})" for d, v in sorted(miss.items()) if v >= 0.005)
        tot = [round(sum(v[k] for v in cv.values())) for k in range(3)]
        cols = [whole([res[d][k] for d in dists], tot[k]) for k in range(3)]
        for i, d in enumerate(dists):
            dv, rv, tv = cols[0][i], cols[1][i], cols[2][i]
            num = 1 if n == 1 else int(d)
            out.append({"race_id": rid, "state": st, "year": year, "district_id": int(STATE_FIPS[st]) * 100 + num, "district_name": f"{st}-{num:02d}",
                        "dem_votes": dv, "rep_votes": rv, "total_votes": tv,
                        "dem_pct": round(dv / tv * 100, 2) if tv else "", "rep_pct": round(rv / tv * 100, 2) if tv else "",
                        "margin": round((dv - rv) / tv * 100, 2) if tv else "",
                        "est_pct": round(res[d][3] / res[d][2] * 100, 1) if res[d][2] else 0,
                        "missing_pct": round(miss.get(d, 0) * 100, 1), "method": method})
        log.append((rid, method, note))
    with open(SW / "statewide_district_results.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=FIELDS)
        w.writeheader()
        order = {r["race_id"]: i for i, r in enumerate(races)}
        w.writerows(sorted(out + early, key=lambda x: (order.get(x["race_id"], 1e9), int(x["district_id"]))) if early else out)
    from collections import Counter
    c = Counter(m for _, m, _ in log)
    lines_ = ["# Statewide races by congressional district: coverage", "",
              f"{len(log)} tracked races, {len(out)} district rows. " + ", ".join(f"{k}: {v}" for k, v in c.most_common()) + ".", "",
              "- `official`: a by-district count published by the state (Texas Legislative Council, 2022 and 2024).",
              "- `statewide`: a one-district state; the district is the state.",
              "- `counties + precinct votes`: whole counties exact; a divided county split with the office's own precinct votes (MEDSL 2016-2024; the official state file in 2026).",
              "- `counties + top of ticket`: whole counties exact; a divided county split as its governor / Senate / president vote split.",
              "- `none`: not built.", "",
              "`est_pct` on each row is the share of the district's votes that came from divided counties.",
              "`missing_pct` is the share of the district that lies in counties the race has no county results for (the district's votes are short by about that much).", ""]
    for kind in ("none", "counties + top of ticket", "counties + precinct votes", "official", "statewide"):
        lines_ += [f"## {kind}", ""] + [f"- {rid}: {note}" for rid, m_, note in log if m_ == kind] + [""]
    (SW / "district_coverage.md").write_text("\n".join(lines_))
    print(len(out), "district rows;", dict(c))


if __name__ == "__main__":
    if "--validate" not in sys.argv:
        build()
        sys.exit(0)
    if "--validate" in sys.argv:
        rows = validate()
        other = {(r[0], r[1], r[2]): r for r in rows if r[3] == "other"}
        for r in sorted((r for r in rows if r[3] == "own"), key=lambda r: -r[4]):
            o = other.get((r[0], r[1], r[2]))
            print(r[0], r[1], r[2], f"own votes: mean {r[4]:.2f} max {r[5]:.2f}", f"| other contests: mean {o[4]:.2f} max {o[5]:.2f}" if o else "", "|", r[6])
        pre = {(r[0], r[1], r[2]): r for r in rows if r[3] == "precinct"}
        print()
        for k_, r in sorted(pre.items(), key=lambda x: -x[1][4]):
            o = other.get(k_)
            print(*k_, f"with the office's precinct votes: mean {r[4]:.2f} max {r[5]:.2f}", f"| top of ticket only: mean {o[4]:.2f} max {o[5]:.2f}" if o else "", "|", r[6].split("; ", 2)[-1])
        print(summary(rows, "own"))
        print(summary(rows, "other"))
        print(summary(rows, "precinct"))
        print(summary(rows, "direct"))
        both = [(pre[k_][4], other[k_][4]) for k_ in pre if k_ in other]
        print(f"same {len(both)} state-contests: precinct mean {statistics.mean(a for a, _ in both):.3f}, top-of-ticket-only mean {statistics.mean(b for _, b in both):.3f}")
