"""Every office a state legislative seat voted on, summed from that YEAR'S OWN precincts:
data/precincts/state-leg-ballot-native.json (tracked in git: the
build servers have no raw precinct files to remake it; rerun this after any precinct rebuild).

    python3 scripts/precincts/build_native_seat_ballot.py [YEAR ...] [--states OK,ME]

Read by scripts/buildStateLegBallot.ts (npm run state-leg-ballot), which prefers these figures and keeps
the 2024-lines sums (public/precincts/results) as the fallback. Why: the 2024-lines files fit an old
year's precincts onto 2024 precincts, and a 2024 precinct that took in old precincts from two seats
carries one label, so the seat's sum mixes in a neighbour's voters (Oklahoma HD 56 2016 drew 681 extra
votes that way and missed its certified margin by 4.5 points). Here a seat is the precincts the state
reported its race in, that year.

Input: the same cleaned long frame the precinct build makes from each native file
(build_results_medsl.load_medsl: party lines summed per candidate, NH/VT district names, doubled rows
removed), with the build's own D / R / other component per row (slot_table), and the same source the
2024-lines file used for that state, year and chamber (coverage.json `src`).

Per seat (fields as in buildStateLegBallot.ts):
  L         the seat's own race [margin, total, D, R]
  P, S, G   President, regular Senate, governor [margin, total]
  H, O      U.S. House and the other chamber, uncontested parts filled with the reference office's
            margin plus the gap contested precincts ran from it statewide [filled margin, contested share]
  n         precincts (reporting units) in the seat; split: share of the seat's votes from units shared with
            another seat
A reporting unit split between seats (Georgia reports some precincts once for two House districts)
gives each seat the share of the unit's other votes that its own race got there. The reference office
for the fill is President in a presidential year, else governor, else Senate. An office reported in units holding
under MIN_COVERED of the seat's own vote is not complete there and is left out. A unit whose legislative
votes pass OVERLAP times its ballots holds overlapping seats (New Hampshire's floterials) or a multi-member
seat, and each of its seats takes it whole.

2024 is not built here: its precinct file is RDH's 2024 precincts, so the 2024-lines sum is already native.
California is the Statewide Database's own precinct file, native as well.
"""
from __future__ import annotations

import json
import re
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np
import pandas as pd

sys.argv, ARGS = sys.argv[:1], sys.argv[1:]
import build_results_medsl as bm  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data" / "precincts" / "state-leg-ballot-native.json"  # tracked: CI and Vercel have no raw files to rebuild it
COVERAGE = json.loads((ROOT / "data" / "precincts" / "coverage.json").read_text())
LINES = json.loads((ROOT / "data" / "generated" / "state-leg-ballot.json").read_text())["seats"]
YEARS = [2012, 2013, 2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2025, 2026]
CHAMBERS = {"house": "SLDL", "senate": "SLDU"}
CONTESTED_MIN_SHARE = 0.05
LEG_MIN_CONTESTED = 3
MIN_COVERED = 0.95  # share of the seat's own vote cast in units that report the office
MAX_OF_LEG = 1.6    # an office with more votes than this times the seat's own race holds units beyond the seat (a county row)
REJOIN_BELOW = 0.9  # statewide rows found in under this share of the chamber's units: pair them by name
OVERLAP = 1.3       # legislative votes over this many times the unit's ballots: overlapping or multi-member seats


def variant_for(st: str, year: int, src: str) -> str | None:
    """The build_results_medsl variant that made the 2024-lines file from this source label; None = not a MEDSL-format build."""
    head, _, rest = src.partition("+")
    if head.startswith(f"{st.lower()}-official") or head.startswith(f"{st.lower()}-officia"):
        return "official" if (bm.RAW / "medsl" / str(year) / "by_state" / f"{st}.official.parquet").exists() else ""
    if head.startswith("heda"):
        return "heda"
    if head.startswith("medsl-"):
        return "mix" if rest and not rest.startswith("vest") else ""
    if head.startswith("openelections-") or head.startswith("official-"):
        return "" if year < 2016 or bm.SRC.get((st, year)) == head else "oe"
    return None


def tri() -> np.ndarray:
    return np.zeros(3)


def margin(t: np.ndarray) -> float:
    return float((t[1] - t[0]) / t.sum() * 100)


def build(st: str, year: int) -> tuple[dict, str]:
    """Each chamber from the source its 2024-lines file used (New Hampshire 2016: House from OpenElections, Senate from MEDSL)."""
    out: dict[str, dict] = {}
    msgs = []
    frames: dict[str, object] = {}
    for chamber, office in CHAMBERS.items():
        src = COVERAGE["states"].get(st, {}).get("years", {}).get(str(year), {}).get(office, {}).get("src")
        if not src:
            continue
        variant = variant_for(st, year, src)
        if variant is None or st == "CA":
            msgs.append(f"{chamber} not native-readable ({src})")
            continue
        if variant not in frames:
            bm.VARIANT = variant
            frames[variant] = bm.load_medsl(st, year)
        df = frames[variant]
        if df is None or df.empty:
            msgs.append(f"{chamber} no frame ({variant or 'plain'})")
            continue
        df = rejoin(st, year, office, with_comp(df), variant, frames)
        res = build_chamber(st, year, chamber, office, df)
        if res:
            out[chamber] = res
            msgs.append(f"{chamber} {len(res)} ({variant or 'plain'})")
    return out, ", ".join(msgs) or "no legislative file"


def with_comp(df):
    """The build's own D / R / other component per row, write-in lines dropped."""
    if "comp" not in df:
        comp = np.asarray(bm.slot_table(df)).copy()
        # The U.S. House by party, not by slot: the precinct files put a race's top two in the D and R slots
        # whatever their party (WI-8 2022: Gallagher and a Libertarian), which would make a race with no Democrat
        # "contested" and give the seat that lopsided margin; with no D (or no R) here the race is uncontested and filled.
        ush = (df["office"] == "USH").to_numpy()
        letter = df["letter"].to_numpy()
        comp[ush] = np.where(letter[ush] == "D", 0, np.where(letter[ush] == "R", 1, 2))
        df = df.assign(comp=comp)
    return df[df["letter"] != "W"] if "letter" in df else df


STATEWIDE = ("PRES", "USS", "GOV")


def unit_key(county: object, precinct: object) -> str:
    return f"{county}|{re.sub(r'[^A-Z0-9]', '', bm.fold(str(precinct)))}"


def covered(df, office: str) -> float:
    """Share of the chamber's votes cast in units that also report a statewide office."""
    leg = df[df["office"] == office]
    has = set(df.loc[df["office"].isin(STATEWIDE), "mk"])
    tot = leg["votes"].sum()
    return float(leg.loc[leg["mk"].isin(has), "votes"].sum() / tot) if tot > 0 else 0.0


def rejoin(st: str, year: int, office: str, df, variant: str, frames: dict):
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
    sources = [df]
    if variant != "":
        if "" not in frames:
            bm.VARIANT = ""
            try:
                frames[""] = bm.load_medsl(st, year)
            except Exception:
                frames[""] = None
        if frames[""] is not None and not frames[""].empty:
            sources.append(with_comp(frames[""]))
    for src in sources:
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
    ref_office = "PRES" if year % 4 == 0 and "PRES" in offices else "GOV" if "GOV" in offices else "USS" if "USS" in offices else None

    def contested_set(office: str) -> set[str]:
        tot: dict[str, np.ndarray] = defaultdict(tri)
        for m, ds in dist[office].items():
            for d, t in ds.items():
                tot[d] += t
        return {d for d, t in tot.items() if t[0] + t[1] > 0 and min(t[0], t[1]) / (t[0] + t[1]) >= CONTESTED_MIN_SHARE}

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
    matched = COVERAGE["states"][st]["years"][str(year)].get(other, {}).get("matched")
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
        states = only or sorted(s for s in COVERAGE["states"] if (bm.RAW / "medsl" / str(year) / "by_state").exists())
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
