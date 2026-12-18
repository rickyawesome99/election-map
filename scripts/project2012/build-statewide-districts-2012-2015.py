#!/usr/bin/env python3
"""Project 2012, Phase 6: the tracked statewide races of 2012-2015 by congressional district (2012-2014 lines).

Adds rows to data-entry/statewide/statewide_district_results.csv for races dated 2012-2015 and leaves every other
row as it is (scripts/statewide/build_district_results.py carries these rows over on its own runs).

Method, the one the Senate and governor rows of these years use (scripts/project2012/build-statewide-by-cd.py):
  statewide                 a state with one district
  counties + top of ticket  whole counties are exact; a county divided between districts is divided party by party in
                            proportion to the 2012 presidential vote in each piece
                            (data-entry/statewide_by_cd_2012_2015/pres_2012_pieces.csv)
  counties + precinct votes the same, but a divided county is split by the race's OWN vote in each piece where the
                            Harvard Election Data Archive's precinct returns give it
                            (data-entry/statewide_by_cd_2012_2015/precinct_pieces.csv; same 90% and 5-point rules as
                            build-statewide-by-cd.py). Regular November races with a nominee of each major party only.
est_pct is the share of a district's votes that came from divided counties split by the presidential vote; missing_pct the share of its 2012 presidential vote cast in
counties the race has no row for. A race with no county rows gets district rows only in a one-district state.

  python3 scripts/project2012/build-statewide-districts-2012-2015.py [--write]
"""
import csv, importlib.util, os, sys
from collections import Counter, defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
SW = os.path.join(ROOT, "data-entry", "statewide")
spec = importlib.util.spec_from_file_location("bycd", os.path.join(HERE, "build-statewide-by-cd.py"))
bycd = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bycd)
FIELDS = ["race_id", "state", "year", "district_id", "district_name", "dem_votes", "rep_votes", "total_votes", "dem_pct", "rep_pct", "margin", "est_pct", "missing_pct", "method"]


def whole(values, total):
    base = [int(v) for v in values]
    order = sorted(range(len(values)), key=lambda i: values[i] - base[i], reverse=True)
    for i in order[:max(0, total - sum(base))]:
        base[i] += 1
    return base


HEDA_CODE = [(r"attorney general", "ATG"), (r"auditor", "AUD"), (r"secretary of (the )?state", "SOS"), (r"treasurer", "TRE"), (r"lieutenant governor", "LTG"),
             (r"comptroller|controller", "COM"), (r"agriculture", "AGR"), (r"superintendent of public instruction", "SPI"), (r"insurance", "INS"),
             (r"public lands|land office", "LND"), (r"chief financial officer", "CFO"), (r"labor", "LBR")]


def main():
    import re
    ppieces = bycd.load_precinct_pieces()
    shares = bycd.load_pieces()
    districts = bycd.districts_of(shares)
    pres_total = defaultdict(dict)   # state -> county -> {district: 2012 presidential votes}
    for r in csv.DictReader(open(os.path.join(ROOT, "data-entry", "statewide_by_cd_2012_2015", "pres_2012_pieces.csv"))):
        pres_total[r["state"]].setdefault(r["county_fips"], {})[int(r["district"])] = int(r["total"])
    races = [r for r in csv.DictReader(open(os.path.join(SW, "statewide_races.csv"), newline="")) if 2012 <= int(r["year"]) <= 2015]
    county = defaultdict(dict)
    for r in csv.DictReader(open(os.path.join(SW, "statewide_county_results.csv"), newline="")):
        if 2012 <= int(r["year"]) <= 2015:
            county[r["race_id"]][r["county_fips"].zfill(5)] = (float(r["dem_votes"] or 0), float(r["rep_votes"] or 0), float(r["total_votes"] or 0))
    out, log = [], Counter()
    for r in races:
        rid, st, year = r["race_id"], r["state"], int(r["year"])
        ds = sorted(districts.get(st, {1}))
        fips2 = bycd.STATE_FIPS[st]

        def emit(d, dv, rv, tv, est, miss, method):
            num = 1 if len(ds) == 1 else d
            out.append({"race_id": rid, "state": st, "year": year, "district_id": int(fips2) * 100 + num, "district_name": f"{st}-{num:02d}",
                        "dem_votes": dv, "rep_votes": rv, "total_votes": tv, "dem_pct": round(dv / tv * 100, 2) if tv else "", "rep_pct": round(rv / tv * 100, 2) if tv else "",
                        "margin": round((dv - rv) / tv * 100, 2) if tv else "", "est_pct": est, "missing_pct": miss, "method": method})

        if len(ds) == 1:
            if r["total_votes"]:
                emit(ds[0], int(r["dem_votes"] or 0), int(r["rep_votes"] or 0), int(r["total_votes"]), 0, 0, "statewide")
                log["statewide"] += 1
            else:
                log["none: no count"] += 1
            continue
        cv = county.get(rid)
        if not cv:
            log["none: no county rows"] += 1
            continue
        code = next((c for pat, c in HEDA_CODE if re.search(pat, r["office"].lower())), None)
        own = ppieces.get((year, st, code)) if code and r["special"] == "0" and r["date"][5:7] == "11" and r["dem_party"] == "D" and r["rep_party"] == "R" else None
        res, lost = bycd.estimate(cv, shares, ds, own, lone=bycd.lone_party(sum(v[0] for v in cv.values()), sum(v[1] for v in cv.values())))
        method = "counties + precinct votes" if any(res[d][4] > 0 for d in ds) else "counties + top of ticket"
        if lost:
            print(f"  {rid}: counties with no piece table: {lost}")
        tot = [round(sum(v[k] for v in cv.values())) for k in range(3)]
        cols = [whole([res[d][k] for d in ds], tot[k]) for k in range(3)]
        gone, allv = defaultdict(float), defaultdict(float)
        for fips, pieces in pres_total[st].items():
            for d, t in pieces.items():
                allv[d] += t
                if fips not in cv:
                    gone[d] += t
        for i, d in enumerate(ds):
            emit(d, cols[0][i], cols[1][i], cols[2][i], round(res[d][3] / res[d][2] * 100, 1) if res[d][2] else 0,
                 round(gone[d] / allv[d] * 100, 1) if allv[d] else 0, method)
        log[method] += 1
    print(f"{len(races)} races: {dict(log)}; {len(out)} district rows")
    if "--write" in sys.argv:
        path = os.path.join(SW, "statewide_district_results.csv")
        old = [x for x in csv.DictReader(open(path, newline="")) if not 2012 <= int(x["year"]) <= 2015]
        order = {x["race_id"]: i for i, x in enumerate(csv.DictReader(open(os.path.join(SW, "statewide_races.csv"), newline="")))}
        rows = sorted(old + out, key=lambda x: (order.get(x["race_id"], 1e9), int(x["district_id"])))
        with open(path, "w", newline="") as f:
            w = csv.DictWriter(f, fieldnames=FIELDS)
            w.writeheader()
            w.writerows(rows)
        print("wrote", path, len(rows))


if __name__ == "__main__":
    main()
