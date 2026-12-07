#!/usr/bin/env python3
"""2026 governor and U.S. Senate results by congressional district, on the 2026 House lines.

2016-2025 by-district results for these offices are published ones (data-entry/house_statewide_results.csv).
Nobody has published 2026 yet, so this builds it the way scripts/statewide/build_district_results.py
builds the other statewide offices: whole counties from the county results, and a county divided between
districts split with the office's own 2026 precinct votes (public/precincts/results/{ST}/2026.json placed
in districts by census block). A state with no 2026 precinct file, or one that covers only some counties,
splits its divided counties as the nearest year's governor / Senate / president vote split.

Kept in its own file, not house_statewide_results.csv: that file feeds the frozen 2026 model.

Writes data-entry/statewide/gov_senate_district_results_2026.csv (same columns as
statewide_district_results.csv; race_id is governor-GA-2026, senate-GA-2026, senate-special-OH-2026).

  python3 scripts/statewide/build_gov_senate_2026.py
"""
from __future__ import annotations

import csv
from collections import Counter, defaultdict

import build_district_results as B

SRC = B.ROOT / "data-entry" / "results-2026"
CONTESTS = (("governor", "GOV", "county_governor_results_2026.csv"), ("senate", "USS", "county_senate_results_2026.csv"),
            ("senate-special", "USS", "county_senate_special_results_2026.csv"))


def main():
    out, log = [], []
    for slug, code, name in CONTESTS:
        county = defaultdict(dict)
        for r in csv.DictReader(open(SRC / name, newline="")):
            if r["state"] in B.STATE_FIPS:
                county[r["state"]][r["county_id"].zfill(5)] = (float(r["dem_2026"] or 0), float(r["gop_2026"] or 0), float(r["total_2026"] or 0))
        # The site puts an independent who finished in the top two in the absent (or also-ran) Democrat's
        # slot. The county files count that candidate as "other", so those races are re-read by candidate.
        for st, cv in independents(slug).items():
            county[st] = cv
        for st, cv in sorted(county.items()):
            rid, n = f"{slug}-{st}-2026", B.n_districts(st, 2026)
            if n == 0 or sum(v[2] for v in cv.values()) <= 0:
                continue
            res = note = None
            method = "statewide" if n == 1 else "counties + top of ticket"
            two_seats = slug == "senate-special" and (SRC / "county_senate_results_2026.csv").exists() and st in own_states("county_senate_results_2026.csv")
            d = B.results(st, 2026)
            if n > 1 and d and code in d["offices"] and not two_seats:
                res, note = B.allocate(st, 2026, cv, only=(code,))
                if res is not None and "does not know" not in note:
                    method = "counties + precinct votes"
                else:
                    res = None
            if res is None:
                res, note = B.allocate(st, 2026, cv)
            if res is None:
                log.append((rid, "none", note))
                continue
            dists = sorted(res)
            if n > 1 and len(dists) != n:
                note += f"; {len(dists)} districts found, {n} expected"
            tot = [round(sum(v[k] for v in cv.values())) for k in range(3)]
            cols = [B.whole([res[x][k] for x in dists], tot[k]) for k in range(3)]
            for i, x in enumerate(dists):
                dv, rv, tv = cols[0][i], cols[1][i], cols[2][i]
                num = 1 if n == 1 else int(x)
                out.append({"race_id": rid, "state": st, "year": 2026, "district_id": int(B.STATE_FIPS[st]) * 100 + num, "district_name": f"{st}-{num:02d}",
                            "dem_votes": dv, "rep_votes": rv, "total_votes": tv,
                            "dem_pct": round(dv / tv * 100, 2) if tv else "", "rep_pct": round(rv / tv * 100, 2) if tv else "",
                            "margin": round((dv - rv) / tv * 100, 2) if tv else "",
                            "est_pct": round(res[x][3] / res[x][2] * 100, 1) if res[x][2] else 0, "missing_pct": 0, "method": method})
            log.append((rid, method, note))
    with open(B.SW / "gov_senate_district_results_2026.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=B.FIELDS)
        w.writeheader()
        w.writerows(out)
    for rid, m, note in log:
        print(f"{rid}: {m}: {note}")
    print(len(out), "district rows;", dict(Counter(m for _, m, _ in log)))


def independents(slug: str) -> dict[str, dict[str, tuple[float, float, float]]]:
    """{state: county votes} for races whose top two are a Republican and a non-Democrat."""
    office, special = slug.split("-")[0], "1" if slug.endswith("special") else "0"
    cands = defaultdict(list)
    for r in csv.DictReader(open(SRC / "candidates.csv", newline="")):
        if r["office"] == office and r["special"] == special:
            cands[r["state"]].append((int(r["votes"] or 0), r["candidate"], r["party_simple"]))
    slot = {}
    for st, cs in cands.items():
        top = sorted(cs, reverse=True)[:2]
        parties = [c[2] for c in top]
        if len(top) == 2 and parties.count("R") == 1 and "D" not in parties:
            slot[st] = next(c[1] for c in top if c[2] != "R")
    out = defaultdict(lambda: defaultdict(lambda: [0.0, 0.0, 0.0]))
    for r in csv.DictReader(open(SRC / "counties.csv", newline="")):
        st = r["state"]
        if r["office"] == office and r["special"] == special and st in slot:
            c = out[st][r["county_fips"].zfill(5)]
            c[2] = float(r["county_total"] or 0)
            if r["candidate"] == slot[st]:
                c[0] += float(r["votes"] or 0)
            elif r["party_simple"] == "R":
                c[1] += float(r["votes"] or 0)
    return {st: {f: tuple(v) for f, v in cv.items()} for st, cv in out.items()}


def own_states(name: str) -> set[str]:
    return {r["state"] for r in csv.DictReader(open(SRC / name, newline=""))}


if __name__ == "__main__":
    main()
