#!/usr/bin/env python3
"""Project 2012, Phase 7: the 2012 presidential margin on TODAY'S congressional lines, for District TPL.

No precinct file covers 2012, so the vote cannot be re-added inside today's districts. The level is
taken from 2016, which IS on file precinct-built for today's lines (data/districtPresidentialData.ts),
and only the 2012 -> 2016 swing is estimated from counties:

    margin12(district) = margin16(district, today's lines) - swing(district)
    swing(district)    = sum over the district's county pieces of
                         [margin16(county) - margin12(county)] x piece weight
    piece weight       = county's share in the district (data-entry/county_district_shares_2026.csv)
                         x the county's 2016 presidential vote

A swing varies far less inside a county than a level does, so a split county costs little. A state
with one district takes its statewide 2012 result. A county with no 2012 count (Alaska) falls back
to its state's swing.

--test runs the same method where the answer is known: 2016 from 2020 and 2020 from 2024, on today's
lines, against the precinct-built figures.

Inputs are the standard's: the county presidential vote from data/standard/county/{year}.parquet (D = the
Democratic lines, R = the Republican lines, total = every line), the district figures on today's lines from
the store pres_2026_lines (data/generated/standard-cache/district-file-pres_2026_lines.json, written by
`npm run standard-cache`), and the statewide results from the standard's race files
(data/generated/standard-cache/past-file-rows.json). County shares: data-entry/county_district_shares_2026.csv.

Writes data-entry/pres_2012_on_current_lines.csv and data/districtPres2012.ts (a step of prebuild).
Usage: python3 scripts/project2012/build-pres-2012-on-current-lines.py [--test] [--write]
"""
import csv, json, statistics, sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
num = lambda s: float(s) if s not in ("", None) else None


def counties():
    import pyarrow.parquet as pq
    out = {}
    for y in (2012, 2016, 2020, 2024):
        t = pq.read_table(ROOT / "data" / "standard" / "county" / f"{y}.parquet", columns=["race_id", "round", "place_id", "party", "votes"]).to_pandas()
        t = t[t.race_id.str.fullmatch(rf"{y}-[A-Z]{{2}}-president") & (t["round"] == "general")]
        for (rid, fips), g in t.groupby(["race_id", "place_id"]):
            c = out.setdefault(fips, {"state": rid[5:7]})
            c[y] = (float(g.votes[g.party == "D"].sum()), float(g.votes[g.party == "R"].sum()), float(g.votes.sum()))
    for c in out.values():
        for y in (2012, 2016, 2020, 2024):
            c.setdefault(y, (None, None, None))
    return out


def districts():
    """district id -> {state, 16, 20, 24} margins on today's lines, from the standard's store pres_2026_lines
    (shares of the total vote at two decimals, as the site's table has them)."""
    out = {}
    pct = lambda v, t: round(v / t * 100, 2) if t else 0.0
    for r in json.load(open(ROOT / "data" / "generated" / "standard-cache" / "district-file-pres_2026_lines.json")):
        o = {"state": r["state"], "code": r["code"], "t16": int(r["pres16_total"])}
        for yy in ("16", "20", "24"):
            d, rep, t = int(r[f"pres{yy}_dem"]), int(r[f"pres{yy}_rep"]), int(r[f"pres{yy}_total"])
            o[2000 + int(yy)] = pct(rep, t) - pct(d, t)
        out[str(r["district_id"])] = o
    return out


def margin(c, y):
    d, r, t = c[y]
    return (r - d) / t * 100 if d is not None and r is not None and t else None


def estimate(frm, to, C, D, pieces, state_tot):
    """Margin in year `to` on today's lines from the level in `frm` and county swings."""
    out = {}
    for did, d in D.items():
        st = d["state"]
        st_swing = state_tot[st][frm] - state_tot[st][to] if state_tot[st].get(to) is not None else None
        acc = wsum = 0.0
        missing = 0.0
        for fips, share in pieces.get(did, []):
            c = C.get(fips)
            w = share * ((c[frm][2] if c and c[frm][2] else 0) or 0)
            a, b = (margin(c, frm), margin(c, to)) if c else (None, None)
            if a is None or b is None:
                missing += w or share
                continue
            acc += w * (a - b)
            wsum += w
        if wsum > 0 and missing <= wsum:
            out[did] = (d[frm] - acc / wsum, "county swing", len(pieces.get(did, [])))
        elif st_swing is not None:
            out[did] = (d[frm] - st_swing, "state swing", 0)
    return out


def main():
    C, D = counties(), districts()
    pieces = defaultdict(list)
    for r in csv.DictReader(open(ROOT / "data-entry" / "county_district_shares_2026.csv")):
        pieces[str(int(r["district"]))].append((r["county_fips"], float(r["share"])))
    # Statewide margins from the county file (and the site's statewide file for 2012, which also covers Alaska).
    state_tot = defaultdict(dict)
    for y in (2012, 2016, 2020, 2024):
        acc = defaultdict(lambda: [0, 0, 0])
        for c in C.values():
            if c[y][2]:
                for i in range(3):
                    acc[c["state"]][i] += c[y][i] or 0
        for st, (d, r, t) in acc.items():
            state_tot[st][y] = (r - d) / t * 100
    for r in json.load(open(ROOT / "data" / "generated" / "standard-cache" / "past-file-rows.json"))["president"]:
        if r["year"] in ("2012", "2016"):
            state_tot[r["state_abbr"]][int(r["year"])] = float(r["rep_pct"]) - float(r["dem_pct"])
    n_in_state = defaultdict(int)
    for d in D.values():
        n_in_state[d["state"]] += 1

    if "--test" in sys.argv:
        for frm, to in ((2020, 2016), (2024, 2020)):
            est = estimate(frm, to, C, D, pieces, state_tot)
            errs = [(abs(v[0] - D[k][to]), D[k]["code"]) for k, v in est.items() if n_in_state[D[k]["state"]] > 1]
            e = sorted(x for x, _ in errs)
            naive = sorted(abs(D[k][frm] - (state_tot[D[k]["state"]][frm] - state_tot[D[k]["state"]][to]) - D[k][to]) for k in est if n_in_state[D[k]["state"]] > 1)
            print(f"{to} from {frm}: n={len(e)} mean {statistics.mean(e):.2f} median {statistics.median(e):.2f} p90 {e[int(.9 * len(e))]:.2f} max {e[-1]:.2f} | state-swing only: mean {statistics.mean(naive):.2f}")
            print("   worst:", ", ".join(f"{c} {x:.1f}" for x, c in sorted(errs, reverse=True)[:8]))
        return

    est = estimate(2016, 2012, C, D, pieces, state_tot)
    rows = []
    for did, d in sorted(D.items(), key=lambda kv: kv[1]["code"]):
        if n_in_state[d["state"]] == 1 and state_tot[d["state"]].get(2012) is not None:
            rows.append((did, d["code"], round(state_tot[d["state"]][2012], 2), "statewide result", 0))
        elif did in est:
            m, how, n = est[did]
            rows.append((did, d["code"], round(m, 2), how, n))
        else:
            print("no estimate:", d["code"])
    print(len(rows), "districts;", {h: sum(1 for r in rows if r[3] == h) for h in {r[3] for r in rows}})
    if "--write" in sys.argv:
        with open(ROOT / "data-entry" / "pres_2012_on_current_lines.csv", "w", newline="") as f:
            w = csv.writer(f, lineterminator="\n")
            w.writerow(["district_id", "district", "margin_2012", "method", "county_pieces"])
            w.writerows(rows)
        body = "\n".join(f'  "{r[0]}": {{ margin: {r[2]}, method: "{r[3]}" }},' for r in rows)
        (ROOT / "data" / "districtPres2012.ts").write_text(
            "// GENERATED by scripts/project2012/build-pres-2012-on-current-lines.py. Do not edit.\n"
            "// The 2012 presidential margin (R - D, points of the total vote) on TODAY'S congressional lines: an ESTIMATE,\n"
            "// the precinct-built 2016 margin on today's lines less the 2012 -> 2016 swing of the district's counties.\n"
            "// A one-district state carries its statewide result.\n"
            'export type DistrictPres2012 = { margin: number; method: "county swing" | "state swing" | "statewide result" };\n'
            "export const districtPres2012: Record<string, DistrictPres2012> = {\n" + body + "\n};\n")
        print("wrote")


if __name__ == "__main__":
    main()
