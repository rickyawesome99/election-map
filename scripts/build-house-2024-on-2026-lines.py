#!/usr/bin/env python3
"""The 2024 presidential and U.S. House vote in every county piece of every 2026 House district, counted
from the precinct layer instead of estimated.

Before this, a county split between two 2026 districts had no 2024 presidential figure for each piece:
lib/resultsPriors.ts housePres24 estimated one (county margin + piece House deviation + a shift so the
district adds up), and the /enight county table marked it "~". The precinct layer
(public/precincts/results/{ST}/2024.json, reconciled to the certified count) has the vote of every 2024
precinct, and data-entry/statewide/raw/cd-shares/{ST}-{era}.json places each precinct in the 2026
districts by its 2020 block population. Summing them gives each piece's vote.

Lines: {ST}-2026.json where the state was redrawn for 2026 (AL CA FL LA NC OH TN TX UT), otherwise the
119th Congress lines, which every other state (Missouri included, back on its 2022 map) used in 2026.

A precinct split between districts is divided by population, the one place this is not a count:
`split_pct` is the share of the piece's vote that came from such precincts.

Writes data-entry/house_2024_pieces_2026_lines.csv:
  state, district (2 digits), county_fips, pres_dem, pres_rep, pres_total, ush_dem, ush_rep, ush_total,
  split_pct, old_districts (2024 House districts the piece's votes were cast in, "|"-joined),
  ush_contested (1 when every one of those 2024 House races was a Democrat against a Republican, so the
  piece's House vote is a real two-party count; 0 when any was unopposed, same-party or had an independent)

  python3 scripts/build-house-2024-on-2026-lines.py            # every state, then a check against
                                                               # data-entry/house_pres_2026_dist.csv
"""
from __future__ import annotations

import csv
import json
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SHARES = ROOT / "data-entry" / "statewide" / "raw" / "cd-shares"
PRE = ROOT / "public" / "precincts"
OUT = ROOT / "data-entry" / "house_2024_pieces_2026_lines.csv"


def lines_for(st: str) -> dict | None:
    for era in ("2026", "119"):
        p = SHARES / f"{st}-{era}.json"
        if p.exists():
            return json.loads(p.read_text())
    return None


def contested_2024() -> set[str]:
    """2024 House races run Democrat against Republican, both with votes (house_past_results.csv: a slot
    candidate of another party carries a "(X)" tag)."""
    out = set()
    for r in csv.DictReader(open(ROOT / "data-entry" / "house_past_results.csv")):
        if r["year"] != "2024":
            continue
        tag = lambda c: c[-2] if c.endswith(")") and len(c) > 3 and c[-4:-3] == " " else None  # noqa: E731
        d, rp = tag(r["dem_candidate"]), tag(r["rep_candidate"])
        if (d in (None, "D")) and (rp in (None, "R")) and float(r["dem_votes"] or 0) > 0 and float(r["rep_votes"] or 0) > 0:
            out.add(r["district_name"])
    return out


def main() -> None:
    contested = contested_2024()
    rows = []
    check = []
    for res_path in sorted(PRE.glob("results/*/2024.json")):
        st = res_path.parent.name
        res = json.loads(res_path.read_text())
        idx = json.loads((PRE / "index" / f"{st}.json").read_text())
        pres, ush = res["offices"].get("PRES"), res["offices"].get("USH")
        if pres is None:
            continue
        counties = idx["counties"]
        sh = lines_for(st)
        if sh is not None:
            assert sh["first_pid"] == res["first_pid"] == idx["first"], st
        # House districts of 2024: the 119 lines (the same as 118 outside AL GA LA NY NC).
        old = json.loads((SHARES / f"{st}-119.json").read_text()) if (SHARES / f"{st}-119.json").exists() else None
        acc: dict[tuple[str, str], list[float]] = defaultdict(lambda: [0.0] * 7)
        olds: dict[tuple[str, str], set[str]] = defaultdict(set)
        lost = 0.0
        for i, p in enumerate(pres):
            fips = counties[idx["county"][i]][0]
            places = sh["shares"].get(str(i)) if sh else [["00", 1.0]]
            if not places:
                lost += sum(p)
                continue
            h = ush[i] if ush else [0, 0, 0]
            for d, w in places:
                a = acc[(d, fips)]
                a[0] += p[0] * w; a[1] += p[1] * w; a[2] += sum(p) * w
                a[3] += h[0] * w; a[4] += h[1] * w; a[5] += sum(h) * w
                if len(places) > 1:
                    a[6] += sum(p) * w
                for od, ow in (old["shares"].get(str(i)) or [] if old else [["00", 1.0]]):
                    if ow > 0.01:
                        olds[(d, fips)].add(od)
        for (d, fips), a in sorted(acc.items()):
            d2 = "01" if d == "00" else d
            rows.append({
                "state": st, "district": d2, "county_fips": fips,
                "pres_dem": round(a[0]), "pres_rep": round(a[1]), "pres_total": round(a[2]),
                "ush_dem": round(a[3]), "ush_rep": round(a[4]), "ush_total": round(a[5]),
                "split_pct": round(100 * a[6] / a[2], 2) if a[2] else 0,
                "old_districts": "|".join(sorted("01" if o == "00" else o for o in olds[(d, fips)])),
                "ush_contested": int(all(f"{st}-{'01' if o == '00' else o}" in contested for o in olds[(d, fips)])),
            })
        check.append((st, lost, sum(sum(p) for p in pres)))
    with OUT.open("w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)
    print(f"wrote {len(rows)} pieces to {OUT.relative_to(ROOT)}")
    for st, lost, tot in check:
        if lost > 0.001 * tot:
            print(f"  {st}: {lost:,.0f} of {tot:,.0f} presidential votes in precincts with no district ({100 * lost / tot:.2f}%)")

    # Check: districts summed from pieces vs the site's 2024 president on 2026 lines.
    ref = {r["code"]: r for r in csv.DictReader(open(ROOT / "data-entry" / "house_pres_2026_dist.csv"))}
    by: dict[str, list[float]] = defaultdict(lambda: [0.0, 0.0, 0.0])
    for r in rows:
        k = f"{r['state']}-{r['district']}"
        b = by[k]; b[0] += r["pres_dem"]; b[1] += r["pres_rep"]; b[2] += r["pres_total"]
    diffs = []
    for k, (dd, rr, tt) in by.items():
        if k not in ref:
            print("  no reference for", k)
            continue
        R = ref[k]
        m_ref = (float(R["pres24_rep"]) - float(R["pres24_dem"])) / float(R["pres24_total"]) * 100
        m = (rr - dd) / tt * 100
        diffs.append((abs(m - m_ref), k, m, m_ref, tt / float(R["pres24_total"])))
    diffs.sort(reverse=True)
    import statistics
    print(f"district margin vs house_pres_2026_dist.csv: mean {statistics.mean(d[0] for d in diffs):.2f}, median {statistics.median(d[0] for d in diffs):.2f} pts")
    for d in diffs[:12]:
        print(f"  {d[1]}: pieces {d[2]:+.2f} vs site {d[3]:+.2f} (diff {d[0]:.2f}), votes ratio {d[4]:.3f}")


if __name__ == "__main__":
    main()
