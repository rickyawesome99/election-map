#!/usr/bin/env python3
"""Bring the precinct layer's statewide offices to the certified count, county by county.

User rule (2026-12-18): the state-certified count comes first; county, district and precinct breakdowns must add
up to it as closely as they can. The precinct files (public/precincts/results/{ST}/{YEAR}.json) come from many
sources (MIT, Harvard, OpenElections, VEST, state files, Dave's Redistricting) and some of them miss a county,
count one twice, swap the parties, drop a party line, or run a little over or under the canvass. This pass runs
after the builders, on the finished files, for president, U.S. Senate (regular) and governor.

The yardstick is the site's county rows for the office (data/county_presidential_results_2008_2024.csv,
data-entry/county_{senate,governor}_results_{YEAR}.csv, data-entry/results-2026/ for 2026), used only where they
add up to the certified statewide row within 0.1% for both parties (where they do not, only counties counted twice,
swapped or missing are fixed), and an office-year is changed only if that
brings its sum closer to the certified row. Each county's precincts (placed in counties by
the 2024 precinct the votes were fitted to) are compared with that county's certified figure:

  swapped    the Democratic and Republican columns match the certified figures the other way round (within 2%):
             swapped back.
  scaled     each side within 10% of its certified figure, or about half or double it (a county counted twice):
             each side's precinct votes are multiplied to the certified figure, rounded by largest remainder so
             the county total is exact. Votes added by scaling up count as estimated (the precinct's `est`).
  spread     the county or one side is missing, or off by more: the certified figure is spread over the county's
             precincts in proportion to a reference contest that is complete there (another office the same year,
             then the same office two or four years away), and counted 100% estimated.

Counties with no certified row, and votes the state reports with no county (Maine's and Rhode Island's
state-level ballots), are left alone and reported. The coverage cell (data/precincts/coverage.json) is refreshed
with the new sums and a note saying how many counties were adjusted.

  python3 scripts/precincts/reconcile_to_certified.py --report            # every state-year
  python3 scripts/precincts/reconcile_to_certified.py --write [ST ...]    # writes the files

Run it last, after any results builder (a rebuild of a state-year undoes it for that file).
"""
from __future__ import annotations

import csv
import fcntl
import json
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RES = ROOT / "public" / "precincts" / "results"
IDX = ROOT / "public" / "precincts" / "index"
COVERAGE = ROOT / "data" / "precincts" / "coverage.json"
DE = ROOT / "data-entry"
OFFICES = {"PRES": "president", "USS": "senate", "GOV": "governor"}
SCALE_BAND = 0.10        # a side within 10% of its certified figure is scaled
HALF_BAND = (0.45, 0.55)  # a county counted twice
SWAP_TOL = 0.02
TRUST_TOL = 0.001        # county rows must add up to the certified row this closely
NO_COUNTY_CHECK = {"AK"}  # Alaska reports by House district; its borough rows are the site's own estimate
MIN_GAP = 5              # county pieces off by fewer votes on both sides are left as they are


def num(x) -> int:
    return int(float(str(x or 0).replace(",", "") or 0))


def certified_rows() -> dict[tuple[str, int, str], tuple[int, int]]:
    out = {}
    for office, name in OFFICES.items():
        with open(DE / f"{name}_past_results.csv", newline="") as f:
            for r in csv.DictReader(f):
                if "Special" in (r.get("type") or ""):
                    continue
                out.setdefault((r["state_abbr"], int(r["year"]), office), (num(r["dem_votes"]), num(r["rep_votes"])))
    with open(DE / "results-2026" / "races.csv", newline="") as f:
        for r in csv.DictReader(f):
            if r["office"] in ("senate", "governor") and r["special"] != "1":
                out[(r["state"], 2026, "USS" if r["office"] == "senate" else "GOV")] = (num(r["dem_votes"]), num(r["rep_votes"]))
    return out


_county_cache: dict = {}


def county_rows(st: str, year: int, office: str) -> dict[str, tuple[int, int]]:
    if office == "PRES":
        key = ("PRES",)
        if key not in _county_cache:
            rows = defaultdict(dict)
            with open(ROOT / "data" / "county_presidential_results_2008_2024.csv", newline="") as f:
                for r in csv.DictReader(f):
                    for y in (2008, 2012, 2016, 2020, 2024):
                        if f"dem_{y}" in r and (r[f"dem_{y}"] or r[f"gop_{y}"]):
                            rows[(r["state"], y)][r["county_id"].zfill(5)] = (num(r[f"dem_{y}"]), num(r[f"gop_{y}"]))
            _county_cache[key] = rows
        return _county_cache[key].get((st, year), {})
    name = "senate" if office == "USS" else "governor"
    path = DE / "results-2026" / f"county_{name}_results_2026.csv" if year == 2026 else DE / f"county_{name}_results_{year}.csv"
    key = (str(path),)
    if key not in _county_cache:
        rows = defaultdict(dict)
        if path.exists():
            with open(path, newline="") as f:
                for r in csv.DictReader(f):
                    rows[r["state"]][r["county_id"].zfill(5)] = (num(r[f"dem_{year}"]), num(r[f"gop_{year}"]))
        _county_cache[key] = rows
    return _county_cache[key].get(st, {})


def largest_remainder(weights: list[float], total: int) -> list[int]:
    s = sum(weights)
    if total <= 0 or s <= 0:
        return [0] * len(weights)
    raw = [w * total / s for w in weights]
    out = [int(x) for x in raw]
    rest = total - sum(out)
    for i in sorted(range(len(raw)), key=lambda i: raw[i] - out[i], reverse=True)[:rest]:
        out[i] += 1
    return out


class Doc:
    def __init__(self, st: str, year: int):
        self.path = RES / st / f"{year}.json"
        self.doc = json.loads(self.path.read_text()) if self.path.exists() else None


def by_county(idx: dict) -> dict[str, list[int]]:
    out = defaultdict(list)
    for i, c in enumerate(idx["county"]):
        out[idx["counties"][c][0]].append(i)
    return out


def side_sums(rows, members, j):
    return sum((rows[i][j] if rows[i] else 0) for i in members)


def reference(st, year, office, county, members, docs, cert_cache):
    """Weights per precinct ([D], [R], [O] lists) from a contest that is complete in this county."""
    cands = [(year, o) for o in ("PRES", "GOV", "USS") if o != office] + [(year + d, office) for d in (-2, 2, -4, 4)] + \
            [(year + d, o) for d in (-2, 2, -4, 4) for o in ("PRES", "GOV", "USS") if o != office]
    for y, o in cands:
        doc = docs.get((st, y))
        if doc is None:
            docs[(st, y)] = doc = Doc(st, y).doc
        if not doc or o not in doc.get("offices", {}):
            continue
        rows = doc["offices"][o]
        t = county_rows(st, y, o).get(county)
        if not t:
            continue
        d, r = side_sums(rows, members, 0), side_sums(rows, members, 1)
        if t[0] and t[1] and abs(d - t[0]) <= 0.03 * t[0] and abs(r - t[1]) <= 0.03 * t[1]:
            return [[(rows[i][j] if rows[i] else 0) for i in members] for j in (0, 1, 2)], f"{o} {y}"
    return None, None


def reconcile(st: str, year: int, write: bool, cert: dict, docs: dict, log: list) -> None:
    d = docs.get((st, year)) or Doc(st, year).doc
    docs[(st, year)] = d
    if not d:
        return
    idx = json.loads((IDX / f"{st}.json").read_text())
    groups = by_county(idx)
    changed_offices = {}
    for office in OFFICES:
        if office not in d.get("offices", {}) or (st, year, office) not in cert:
            continue
        rows = d["offices"][office]
        tot = cert[(st, year, office)]
        have = (sum(x[0] for x in rows if x), sum(x[1] for x in rows if x))
        county_split = all(abs(have[i] - tot[i]) <= max(MIN_GAP, 0) for i in (0, 1))
        if county_split:
            # The state adds up, but do the counties? In 2012-2015 votes can sit in a neighbouring county (2026-12-20).
            crows = county_rows(st, year, office) if 2012 <= year <= 2015 and st not in NO_COUNTY_CHECK else {}
            if not any(abs(a - t) > max(200, 0.01 * t) for f, v in crows.items() if groups.get(f)
                       for a, t in zip((side_sums(rows, groups[f], 0), side_sums(rows, groups[f], 1)), v)):
                continue
        if any(tot[i] == 0 and have[i] > 0 for i in (0, 1)):
            log.append(f"{st} {year} {office}: the certified row has no candidate in one party slot (an independent counted elsewhere); skipped")
            continue
        crows = county_rows(st, year, office)
        csum = (sum(v[0] for v in crows.values()), sum(v[1] for v in crows.values()))
        if not crows:
            continue
        structural_only = any(tot[i] and abs(csum[i] - tot[i]) > TRUST_TOL * tot[i] for i in (0, 1))
        if structural_only:
            log.append(f"{st} {year} {office}: county rows {csum[0]:,}/{csum[1]:,} do not add up to the certified {tot[0]:,}/{tot[1]:,}; "
                       "only doubled, swapped or missing counties fixed")
        est = d.setdefault("est", {}).setdefault(office, [0] * len(rows))
        saved = ([list(x) if x else x for x in rows], list(est))
        kinds = defaultdict(list)
        for county, (td, tr) in sorted(crows.items()):
            members = groups.get(county, [])
            if not members:
                if td or tr:
                    kinds["no precincts"].append(county)
                continue
            pd_, pr = side_sums(rows, members, 0), side_sums(rows, members, 1)
            if abs(pd_ - td) <= MIN_GAP and abs(pr - tr) <= MIN_GAP:
                continue
            for i in members:
                if not rows[i]:
                    rows[i] = [0, 0, 0]
            # swapped parties
            if td and tr and abs(pd_ - tr) <= SWAP_TOL * tr and abs(pr - td) <= SWAP_TOL * td and abs(td - tr) > 2 * SWAP_TOL * max(td, tr):
                for i in members:
                    rows[i][0], rows[i][1] = rows[i][1], rows[i][0]
                kinds["swapped"].append(county)
                pd_, pr = pr, pd_
                if abs(pd_ - td) <= MIN_GAP and abs(pr - tr) <= MIN_GAP:
                    continue
            f = [(t / p if p else None) for t, p in ((td, pd_), (tr, pr))]
            def ok(x, t):
                return t == 0 or (x is not None and (abs(x - 1) <= SCALE_BAND or HALF_BAND[0] <= x <= HALF_BAND[1]))
            if structural_only:
                half = [t != 0 and x is not None and HALF_BAND[0] <= x <= HALF_BAND[1] for x, t in zip(f, (td, tr))]
                doubled = any(half) and all(h or t == 0 or (x is not None and abs(x - 1) <= 0.01)
                                            for h, x, t in zip(half, f, (td, tr)))
                missing = pd_ + pr == 0
                if not (doubled or missing):
                    continue
            if ok(f[0], td) and ok(f[1], tr):
                added = [0] * len(members)
                for j, t in ((0, td), (1, tr)):
                    if not t:
                        continue
                    old = [rows[i][j] for i in members]
                    new = largest_remainder(old, t)
                    for k, i in enumerate(members):
                        rows[i][j] = new[k]
                        added[k] += max(0, new[k] - old[k])
                halved = all(x is None or HALF_BAND[0] <= x <= HALF_BAND[1] for x, t in zip(f, (td, tr)) if t)
                if halved:  # a county counted twice: its other votes were doubled too
                    old = [rows[i][2] for i in members]
                    new = largest_remainder(old, round(sum(old) * sum(x for x in f if x) / len([x for x in f if x])))
                    for k, i in enumerate(members):
                        rows[i][2] = new[k]
                for k, i in enumerate(members):
                    if added[k]:
                        tv = sum(rows[i])
                        est[i] = min(100, round(est[i] + 100 * added[k] / tv)) if tv else est[i]
                kinds["halved" if halved else "scaled"].append(county)
                continue
            # spread the certified figure by a complete reference contest
            w, ref = reference(st, year, office, county, members, docs, cert)
            if w is None and all(t == 0 or (x is not None and abs(x - 1) <= 0.20) for x, t in zip(f, (td, tr))):
                w, ref = [[(rows[i] or [0, 0, 0])[j] for i in members] for j in range(3)], "its own precincts"
            if w is None:
                w, ref = [[1] * len(members)] * 3, "equal shares"
            for j, t in ((0, td), (1, tr)):
                new = largest_remainder(w[j] if sum(w[j]) else [1] * len(members), t)
                for k, i in enumerate(members):
                    rows[i][j] = new[k]
            for k, i in enumerate(members):
                if sum(rows[i]):
                    est[i] = 100
            kinds[f"spread ({ref})"].append(county)
        after = (sum(x[0] for x in rows if x), sum(x[1] for x in rows if x))
        # fixing a county split may cost the few votes by which the county rows miss the certified row
        slack = 0.0005 * sum(tot) if county_split else 0
        if kinds and sum(abs(after[i] - tot[i]) for i in (0, 1)) > slack + sum(abs(have[i] - tot[i]) for i in (0, 1)):
            rows[:], est[:] = saved
            log.append(f"{st} {year} {office}: matching the county rows would move the sum away from the certified row "
                       f"({after[0]:,}/{after[1]:,} vs {tot[0]:,}/{tot[1]:,}); left as it was")
            continue
        summary = "; ".join(f"{k} {len(v)}" for k, v in sorted(kinds.items()))
        log.append(f"{st} {year} {office}: {have[0]:,}/{have[1]:,} → {after[0]:,}/{after[1]:,} (certified {tot[0]:,}/{tot[1]:,}) — {summary or 'no county off'}")
        for k, v in sorted(kinds.items()):
            if k != "scaled":
                log.append(f"    {k}: {', '.join(v)}")
        if kinds:
            changed_offices[office] = (kinds, after)
    if write and changed_offices:
        d.setdefault("reconciled", {})
        for office, (kinds, _) in changed_offices.items():
            d["reconciled"][office] = {k: len(v) for k, v in kinds.items()}
        (RES / st / f"{year}.json").write_text(json.dumps(d, separators=(",", ":")))
        update_coverage(st, year, d, changed_offices, cert)


def update_coverage(st, year, d, changed, cert):
    lock = open(COVERAGE.with_suffix(".lock"), "w")
    fcntl.flock(lock, fcntl.LOCK_EX)
    cov = json.loads(COVERAGE.read_text())
    ycell = cov["states"][st]["years"][str(year)]
    for office, (kinds, after) in changed.items():
        rows = d["offices"][office]
        est = d["est"][office]
        cell = ycell.get(office, {})
        o = sum(x[2] for x in rows if x)
        tv = [sum(x) if x else 0 for x in rows]
        cell.update({"d": after[0], "r": after[1], "o": o,
                     "est": round(sum(t * e / 100 for t, e in zip(tv, est)) / max(1, sum(tv)), 4)})
        td, tr = cert[(st, year, office)]
        two = td + tr
        cell["truthD"], cell["truthR"] = td, tr
        cell["diffD"], cell["diffR"] = round((after[0] - td) / two, 5), round((after[1] - tr) / two, 5)
        if abs(cell["diffD"]) <= 0.005 and abs(cell["diffR"]) <= 0.005:
            cell["status"] = "reconciled"
        parts = ", ".join(f"{len(v)} {k}" for k, v in sorted(kinds.items()) if k != "no precincts")
        cell["reconciledToCounties"] = parts
        ycell[office] = cell
    cov["generated"] = __import__("datetime").date.today().isoformat()
    COVERAGE.write_text(json.dumps(cov, separators=(",", ":"), sort_keys=True) + "\n")
    fcntl.flock(lock, fcntl.LOCK_UN)
    lock.close()


def main():
    write = "--write" in sys.argv
    only = [a for a in sys.argv[1:] if not a.startswith("--")]
    cert = certified_rows()
    docs: dict = {}
    log: list[str] = []
    for st_dir in sorted(RES.iterdir()):
        if not st_dir.is_dir() or (only and st_dir.name not in only):
            continue
        for f in sorted(st_dir.glob("*.json")):
            if f.stem.isdigit():
                reconcile(st_dir.name, int(f.stem), write, cert, docs, log)
    print("\n".join(log))


if __name__ == "__main__":
    main()
