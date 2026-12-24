"""The match to certified totals: brings the precinct layer's statewide offices to the certified count, county by
county. A step of the standard build (step `precinct` in build.py) since 2026-12-23; before that it was the
pipeline script scripts/precincts/reconcile_to_certified.py, run by hand after the builders, which changed the
precinct files in place.

User rule (2026-12-18): the state-certified count comes first; county, district and precinct breakdowns must add
up to it as closely as they can. The precinct files come from many sources (MIT, Harvard, OpenElections, VEST,
state files, Dave's Redistricting) and some of them miss a county, count one twice, swap the parties, drop a
party line, or run a little over or under the canvass. The match is made on every precinct file the build takes
in (a builder's new file, or the accepted tables), for president, U.S. Senate (regular) and governor.

The yardstick is the standard's own tables as staged by the same build: the race's figure for each side (the
side's leading candidate where the file holds the race's two candidates, the side's sum where it holds party
sums) and its county rows, in the round the precinct sums are nearest. County rows are used only where they add up to the race total within
0.1% for both parties (where they do not, only counties counted twice, swapped or missing are fixed), and an
office-year is changed only if that brings its sum closer to the race total. Each county's precincts (placed in
counties by the 2024 precinct the votes were fitted to) are compared with that county's figure:

  swapped    the Democratic and Republican columns match the certified figures the other way round (within 2%):
             swapped back.
  scaled     each side within 10% of its certified figure, or about half or double it (a county counted twice):
             each side's precinct votes are multiplied to the certified figure, rounded by largest remainder so
             the county total is exact. Votes added by scaling up count as estimated (the precinct's `est`).
  spread     the county or one side is missing, or off by more: the certified figure is spread over the county's
             precincts in proportion to a reference contest that is complete there (another office the same year,
             then the same office two or four years away), and counted 100% estimated.

Counties with no certified row, and votes the state reports with no county (Maine's and Rhode Island's
state-level ballots), are left alone and listed. A file the match has already been made on comes out the same:
run on the accepted tables it changes nothing, until a certified figure or a county row changes.

The coverage grid (data/precincts/coverage.json) is not build output: `coverage_updates` gives the cells of the
offices a build changed, and accepting the build writes them (`apply_coverage`, called from build.py).
"""
from __future__ import annotations

import fcntl
import json
import os
from collections import defaultdict

OFFICES = {"PRES": "president", "USS": "senate", "GOV": "governor"}
SCALE_BAND = 0.10        # a side within 10% of its certified figure is scaled
HALF_BAND = (0.45, 0.55)  # a county counted twice
SWAP_TOL = 0.02
TRUST_TOL = 0.001        # county rows must add up to the certified row this closely
NO_COUNTY_CHECK = {"AK"}  # Alaska reports by House district; its borough rows are the site's own estimate
MIN_GAP = 5              # county pieces off by fewer votes on both sides are left as they are


class Yardstick:
    """The certified figures the precincts are held to, from the staged standard: `races` is county.Races
    (races and totals), `county_table(year)` gives that year's staged county rows as
    {(race_id, round): {county: [D, R]}}."""

    def __init__(self, races, county_table):
        self.R, self.table, self._years = races, county_table, {}

    def race(self, st, year, office):
        rid = f"{year}-{st}-{OFFICES[office]}"
        return rid if rid in self.R.race else None

    def total(self, st, year, office, rnd, basis="slot"):
        """The race's D and R figure in a round. A file on the `slot` basis holds the race's two candidates, so
        the figure is each side's leading candidate (what the past-results row gives); on the `party` basis it
        is the side's sum."""
        rid = self.race(st, year, office)
        if basis != "slot":
            return self.R.side_sums(rid, rnd)
        return tuple(max([int(t["votes"] or 0) for t in self.R.rounds[rid][rnd] if t["slot"] == s] or [0]) for s in "DR")

    def round(self, st, year, office, have, basis="slot"):
        """The round the precinct sums belong to: the one whose figures they are nearest; ties go to the deciding round."""
        rid = self.race(st, year, office)
        best = None
        for rnd in (self.R.rounds[rid] if rid else ()):
            d, r = self.total(st, year, office, rnd, basis)
            key = (abs(d - have[0]) + abs(r - have[1]), 0 if rnd == self.R.race[rid]["deciding_round"] else 1)
            if best is None or key < best[0]:
                best = (key, rnd)
        return best[1] if best else None

    def counties(self, st, year, office, rnd):
        if year not in self._years:
            self._years[year] = self.table(year)
        return self._years[year].get((self.race(st, year, office), rnd), {})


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


def by_county(idx: dict) -> dict[str, list[int]]:
    out = defaultdict(list)
    for i, c in enumerate(idx["county"]):
        out[idx["counties"][c][0]].append(i)
    return out


def side_sums(rows, members, j):
    return sum((rows[i][j] if rows[i] else 0) for i in members)


def _have(rows):
    return (sum(x[0] for x in rows if x), sum(x[1] for x in rows if x))


def reference(st, year, office, county, members, docs, Y):
    """Weights per precinct ([D], [R], [O] lists) from a contest that is complete in this county.
    docs: year -> the state's precinct file of that year (the files of earlier years already matched)."""
    cands = [(year, o) for o in ("PRES", "GOV", "USS") if o != office] + [(year + d, office) for d in (-2, 2, -4, 4)] + \
            [(year + d, o) for d in (-2, 2, -4, 4) for o in ("PRES", "GOV", "USS") if o != office]
    for y, o in cands:
        doc = docs.get(y)
        if not doc or o not in doc.get("offices", {}) or not Y.race(st, y, o):
            continue
        rows = doc["offices"][o]
        t = Y.counties(st, y, o, Y.round(st, y, o, _have(rows), doc.get("basis", {}).get(o, "slot"))).get(county)
        if not t:
            continue
        d, r = side_sums(rows, members, 0), side_sums(rows, members, 1)
        if t[0] and t[1] and abs(d - t[0]) <= 0.03 * t[0] and abs(r - t[1]) <= 0.03 * t[1]:
            return [[(rows[i][j] if rows[i] else 0) for i in members] for j in (0, 1, 2)], f"{o} {y}"
    return None, None


def match(st: str, year: int, d: dict, groups: dict, docs: dict, Y: Yardstick, log: list) -> dict:
    """Matches one precinct file (`d`, changed in place) to the certified figures. groups: county -> positions of its
    precincts (by_county). Returns {office: (what was done per kind, sums after, the certified total)} for the offices changed."""
    changed_offices = {}
    for office in OFFICES:
        if office not in d.get("offices", {}) or not Y.race(st, year, office):
            continue
        rows = [list(x) if x else x for x in d["offices"][office]]
        have = _have(rows)
        basis = d.get("basis", {}).get(office, "slot")
        rnd = Y.round(st, year, office, have, basis)
        if rnd is None:
            continue
        tot = Y.total(st, year, office, rnd, basis)
        county_split = all(abs(have[i] - tot[i]) <= max(MIN_GAP, 0) for i in (0, 1))
        if county_split:
            # The state adds up, but do the counties? In 2012-2015 votes can sit in a neighbouring county (2026-12-20).
            crows = Y.counties(st, year, office, rnd) if 2012 <= year <= 2015 and st not in NO_COUNTY_CHECK else {}
            if not any(abs(a - t) > max(200, 0.01 * t) for f, v in crows.items() if groups.get(f)
                       for a, t in zip((side_sums(rows, groups[f], 0), side_sums(rows, groups[f], 1)), v)):
                continue
        if any(tot[i] == 0 and have[i] > 0 for i in (0, 1)):
            log.append(f"{st} {year} {office}: the certified row has no candidate in one party slot (an independent counted elsewhere); skipped")
            continue
        crows = Y.counties(st, year, office, rnd)
        csum = (sum(v[0] for v in crows.values()), sum(v[1] for v in crows.values()))
        if not crows:
            continue
        structural_only = any(tot[i] and abs(csum[i] - tot[i]) > TRUST_TOL * tot[i] for i in (0, 1))
        if structural_only:
            log.append(f"{st} {year} {office}: county rows {csum[0]:,}/{csum[1]:,} do not add up to the certified {tot[0]:,}/{tot[1]:,}; "
                       "only doubled, swapped or missing counties fixed")
        est = list(d.get("est", {}).get(office) or [0] * len(rows))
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
            w, ref = reference(st, year, office, county, members, docs, Y)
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
        after = _have(rows)
        # fixing a county split may cost the few votes by which the county rows miss the certified row
        slack = 0.0005 * sum(tot) if county_split else 0
        if kinds and sum(abs(after[i] - tot[i]) for i in (0, 1)) > slack + sum(abs(have[i] - tot[i]) for i in (0, 1)):
            log.append(f"{st} {year} {office}: matching the county rows would move the sum away from the certified row "
                       f"({after[0]:,}/{after[1]:,} vs {tot[0]:,}/{tot[1]:,}); left as it was")
            continue
        summary = "; ".join(f"{k} {len(v)}" for k, v in sorted(kinds.items()))
        log.append(f"{st} {year} {office}: {have[0]:,}/{have[1]:,} → {after[0]:,}/{after[1]:,} (certified {tot[0]:,}/{tot[1]:,}) — {summary or 'no county off'}")
        for k, v in sorted(kinds.items()):
            if k != "scaled":
                log.append(f"    {k}: {', '.join(v)}")
        if kinds:
            d["offices"][office] = rows
            d.setdefault("est", {})[office] = est
            d.setdefault("reconciled", {})[office] = {k: len(v) for k, v in kinds.items()}
            changed_offices[office] = ({k: len(v) for k, v in kinds.items()}, after, tot)
    return changed_offices


def coverage_updates(st, year, d, changed) -> list:
    """The coverage grid's cells for the offices a build changed: [state, year, office, fields to set]."""
    out = []
    for office, (kinds, after, (td, tr)) in changed.items():
        rows, est = d["offices"][office], d["est"][office]
        tv = [sum(x) if x else 0 for x in rows]
        two = td + tr
        cell = {"d": after[0], "r": after[1], "o": sum(x[2] for x in rows if x),
                "est": round(sum(t * e / 100 for t, e in zip(tv, est)) / max(1, sum(tv)), 4),
                "truthD": td, "truthR": tr, "diffD": round((after[0] - td) / two, 5), "diffR": round((after[1] - tr) / two, 5),
                "reconciledToCounties": ", ".join(f"{n} {k}" for k, n in sorted(kinds.items()) if k != "no precincts")}
        if abs(cell["diffD"]) <= 0.005 and abs(cell["diffR"]) <= 0.005:
            cell["status"] = "reconciled"
        out.append([st, year, office, cell])
    return out


def apply_coverage(root, updates) -> int:
    """Writes the cells into data/precincts/coverage.json (called when a build is accepted)."""
    if not updates:
        return 0
    path = os.path.join(root, "data", "precincts", "coverage.json")
    lock = open(os.path.splitext(path)[0] + ".lock", "w")
    fcntl.flock(lock, fcntl.LOCK_EX)
    cov = json.load(open(path, encoding="utf-8"))
    for st, year, office, cell in updates:
        ycell = cov["states"][st]["years"].setdefault(str(year), {})
        ycell[office] = {**ycell.get(office, {}), **cell}
    cov["generated"] = __import__("datetime").date.today().isoformat()
    with open(path, "w", encoding="utf-8") as f:
        f.write(json.dumps(cov, separators=(",", ":"), sort_keys=True) + "\n")
    fcntl.flock(lock, fcntl.LOCK_UN)
    lock.close()
    return len(updates)
