#!/usr/bin/env python3
"""Project 2012, Phase 3: president, Senate and governor by congressional district, 2012-2015 (2012-2014 lines).

Rows go into data-entry/house_statewide_results.csv, the file that holds the same thing for 2016 on, and a
sidecar data-entry/statewide_by_cd_2012_2015/methods.csv says how each race was built:

  published                  The Downballot (president 2012) or the figures in
                             data-entry/statewide_by_cd_2012_2015/published.csv (Daily Kos Elections, state
                             reports), used when they give vote counts for every district of the state and add up
                             to the statewide result. Where only whole-number percentages are published, the
                             county-built share is held within half a point of the printed figure.
  statewide                  one-district states: the statewide result.
  counties + precinct votes  a county divided between districts is split by the contest's OWN vote in each piece,
                             summed from precinct returns that name each precinct's district (Harvard Election
                             Data Archive; scripts/project2012/build-precinct-county-pieces.py). Used for a county
                             when at least 90% of its precinct vote names a district that the county's piece
                             table has and each piece's size is within 5 points of the fitted presidential piece; other divided counties fall back to the rule below. The OK and SC 2014
                             Senate specials use the split of the regular Senate race held the same day.
  counties + top of ticket   everything else. A county in one district counts whole (county files from Phase 2).
                             A county divided between districts is split, party by party, in proportion to the 2012
                             presidential vote in each piece (scripts/project2012/build-pres-2012-county-pieces.py).

Races: every regular Senate and governor race 2012-2015, the Senate specials (MA and NJ 2013; HI, OK, SC 2014) and
the June 2012 Wisconsin recall (race "Governor Special"). Louisiana's rows are the runoffs the site stores
("Senate (Runoff)" 2014, "Governor (Runoff)" 2015).

--report  compare the estimate with every published race (the measured error of the method) and with statewide totals
--write   rewrite the 2012-2015 rows of house_statewide_results.csv and the sidecar

Usage: python3 scripts/project2012/build-statewide-by-cd.py --report | --write
"""
import argparse, collections, csv, glob, os, re, statistics

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DE = os.path.join(REPO, "data-entry")
SRC = os.path.join(DE, "statewide_by_cd_2012_2015")
HSR = os.path.join(DE, "house_statewide_results.csv")
STATE_FIPS = {
    "AL": "01", "AK": "02", "AZ": "04", "AR": "05", "CA": "06", "CO": "08", "CT": "09", "DE": "10", "FL": "12", "GA": "13",
    "HI": "15", "ID": "16", "IL": "17", "IN": "18", "IA": "19", "KS": "20", "KY": "21", "LA": "22", "ME": "23", "MD": "24",
    "MA": "25", "MI": "26", "MN": "27", "MS": "28", "MO": "29", "MT": "30", "NE": "31", "NV": "32", "NH": "33", "NJ": "34",
    "NM": "35", "NY": "36", "NC": "37", "ND": "38", "OH": "39", "OK": "40", "OR": "41", "PA": "42", "RI": "44", "SC": "45",
    "SD": "46", "TN": "47", "TX": "48", "UT": "49", "VT": "50", "VA": "51", "WA": "53", "WV": "54", "WI": "55", "WY": "56",
}
STATE_NAMES = {}
YEARS = (2012, 2013, 2014, 2015)
num = lambda s: int(float(str(s or 0).replace(",", "") or 0))


def load_pieces():
    """county -> [(district, dem share, rep share, total share)], and districts per state."""
    by_county = collections.defaultdict(list)
    for r in csv.DictReader(open(os.path.join(SRC, "pres_2012_pieces.csv"), encoding="utf-8")):
        by_county[r["county_fips"]].append((int(r["district"]), num(r["dem"]), num(r["rep"]), num(r["total"])))
    shares = {}
    for fips, pieces in by_county.items():
        sums = [sum(p[i] for p in pieces) for i in (1, 2, 3)]
        shares[fips] = [(p[0], *[(p[i + 1] / sums[i]) if sums[i] else 1 / len(pieces) for i in range(3)]) for p in pieces]
    return shares


def statewide_rows():
    """(office, state, year, special) -> reference row from the statewide files."""
    ref = {}
    for r in csv.DictReader(open(os.path.join(DE, "senate_past_results.csv"), encoding="utf-8")):
        if int(r["year"]) in YEARS:
            ref[("S", r["state_abbr"], int(r["year"]), r["type"] == "Special")] = r
    for r in csv.DictReader(open(os.path.join(DE, "governor_past_results.csv"), encoding="utf-8")):
        if int(r["year"]) in YEARS:
            ref[("G", r["state_abbr"], int(r["year"]), False)] = r
    return ref


def race_label(office, st, year, special):
    if office == "S":
        return "Senate (Runoff)" if (st, year) == ("LA", 2014) else "Senate Special" if special else "Senate"
    if (st, year) == ("WI", 2012):
        return "Governor Special"
    return "Governor (Runoff)" if (st, year) == ("LA", 2015) else "Governor"


def county_races():
    """(office, state, year, special) -> {county: [dem, rep, total]} from the Phase 2 county files."""
    races = collections.defaultdict(dict)
    for path in sorted(glob.glob(os.path.join(DE, "county_*_results_201[2345].csv"))):
        m = re.search(r"county_(senate_special|senate|governor)_results_(\d{4})\.csv$", path)
        if not m:
            continue
        kind, year = m.group(1), int(m.group(2))
        for r in csv.DictReader(open(path, encoding="utf-8")):
            key = ("G" if kind == "governor" else "S", r["state"], year, kind == "senate_special")
            races[key][r["county_id"]] = [num(r[f"dem_{year}"]), num(r[f"gop_{year}"]), num(r[f"total_{year}"])]
    return races


def districts_of(shares):
    out = collections.defaultdict(set)
    by_fips = {v: k for k, v in STATE_FIPS.items()}
    for fips, pieces in shares.items():
        for p in pieces:
            out[by_fips[fips[:2]]].add(p[0])
    return out


def lone_party(dem, rep):
    """In a race with one major party on the ballot (no Democratic or no Republican vote statewide), the piece
    column of that party's share (1 = Democratic, 2 = Republican); None in a two-party race."""
    if dem > 0 and rep > 0:
        return None
    return 1 if dem > 0 else 2 if rep > 0 else None


def estimate(counties, shares, districts, own=None, house=None, lone=None):
    """district -> [dem, rep, total, votes from divided counties split by the presidential vote, votes split by
    the contest's own precinct vote]; counties with no piece table are reported.

    `lone` (from lone_party) marks a race with one major party on the ballot. Turnout in such a race follows that
    party's voters: the other party's voters skip it (Jefferson County, Alabama, 2014 Senate, Sessions unopposed:
    AL-07 cast 21% of the county's Senate vote and 45% of its presidential vote). So the size test compares the
    running party's own split with its presidential split, and the other votes (write-ins) are split apart from
    the candidate's, which keeps a district's total from falling below the candidate's votes."""
    out = {d: [0.0, 0.0, 0.0, 0.0, 0.0] for d in districts}
    lost = []
    col = lone or 3
    for fips, v in counties.items():
        pieces = shares.get(fips)
        if not pieces:
            lost.append(fips)
            continue
        mine = (own or {}).get(fips) if len(pieces) > 1 else None
        # The contest's own split is trusted only where it puts about as much of the county's vote in each
        # district as the fitted presidential pieces do: a larger gap means precincts filed under the wrong district.
        # Pieces from the precinct layer are held to the county's certified House split instead, where the House race
        # was contested in every district the county touches (Benton County, Oregon: House 85 / 15, the presidential
        # pieces 78 / 22).
        ref = [(q[0], q[col]) for q in pieces]
        h = (house or {}).get(fips)
        if h and set(h) == {q[0] for q in pieces} and not lone:
            ref = list(h.items())
        if mine and {p[0] for p in mine} <= {p[0] for p in pieces} and all(
                abs(dict((p[0], p[col]) for p in mine).get(d, 0.0) - size) <= SIZE_GAP_MAX for d, size in ref):
            pieces, slot = mine, 4
        else:
            slot = 3
        for d, sd, sr, stot in pieces:
            out[d][0] += v[0] * sd
            out[d][1] += v[1] * sr
            t = v[0] * sd + v[1] * sr + max(0.0, v[2] - v[0] - v[1]) * stot if lone else v[2] * stot
            out[d][2] += t
            if len(pieces) > 1 or slot == 4:
                out[d][slot] += t
    return out, lost


KNOWN_MIN = 0.9
SIZE_GAP_MAX = 0.05


LAYER_KEYS = set()


def load_house_split(year):
    """county -> {district: share of the county's certified House vote}, for the year's House race."""
    acc = collections.defaultdict(dict)
    path = os.path.join(DE, "house_district_county_results_2012_2014.csv")
    for r in csv.DictReader(open(path, encoding="utf-8")):
        if int(r["year"]) == year and num(r["total"]) > 0:
            acc[r["county_fips"]][int(r["district"])] = num(r["total"])
    return {f: {d: v / sum(byd.values()) for d, v in byd.items()} for f, byd in acc.items()}


def load_precinct_pieces():
    """(year, state, archive office code) -> {county: [(district, dem share, rep share, total share)]}."""
    out = collections.defaultdict(lambda: collections.defaultdict(list))
    path = os.path.join(SRC, "precinct_pieces.csv")
    if not os.path.exists(path):
        return out
    for r in csv.DictReader(open(path, encoding="utf-8")):
        if float(r["known"]) >= KNOWN_MIN:
            out[(int(r["year"]), r["state"], r["office"])][r["county_fips"]].append((int(r["district"]), num(r["dem"]), num(r["rep"]), num(r["total"])))
    # The site's precinct layer (build-precinct-layer-pieces.py): NE, OK and OR 2014. It REPLACES the archive's pieces
    # for those races: the archive files Sarpy County, Nebraska, wholly in the 2nd district and gives Oklahoma
    # precincts district numbers off by one. Every layer row is placed, by House label or by location, so `known`
    # is not a filter.
    layer = os.path.join(SRC, "precinct_layer_pieces.csv")
    if os.path.exists(layer):
        from_layer = collections.defaultdict(lambda: collections.defaultdict(list))
        for r in csv.DictReader(open(layer, encoding="utf-8")):
            from_layer[(int(r["year"]), r["state"], r["office"])][r["county_fips"]].append((int(r["district"]), num(r["dem"]), num(r["rep"]), num(r["total"])))
        for key, by_county in from_layer.items():
            out[key] = by_county
            LAYER_KEYS.add(key)
    done = {}
    for key, by_county in out.items():
        done[key] = {}
        for fips, pieces in by_county.items():
            sums = [sum(p[i] for p in pieces) for i in (1, 2, 3)]
            if sums[2] > 0:
                done[key][fips] = [(p[0], *[(p[i + 1] / sums[i]) if sums[i] else p[3] / sums[2] for i in range(3)]) for p in pieces]
    return done


def load_published():
    pub = collections.defaultdict(dict)
    path = os.path.join(SRC, "published.csv")
    if os.path.exists(path):
        for r in csv.DictReader(open(path, encoding="utf-8")):
            pub[(int(r["year"]), r["state"], r["race"])][int(r["district"])] = r
    return pub


def fmt_pct(x):
    return f"{round(x, 1):g}"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--report", action="store_true")
    ap.add_argument("--write", action="store_true")
    args = ap.parse_args()
    shares = load_pieces()
    by_state = districts_of(shares)
    by_state["AK"] = {1}
    ref = statewide_rows()
    races = county_races()
    pub = load_published()
    ppieces = load_precinct_pieces()
    house_split = {y: load_house_split(y) for y in (2012, 2014)}
    errors_own = []
    header = None
    old = []
    for r in csv.DictReader(open(HSR, encoding="utf-8")):
        header = header or list(r.keys())
        STATE_NAMES[r["state_abbr"]] = r["state_name"]
        old.append(r)

    new, methods, errors, notes = [], [], [], []

    def emit(year, st, label, d, dem, rep, total, method, est_pct, source):
        did = 1198 if st == "DC" else int(STATE_FIPS[st]) * 100 + d
        name = "DC-AL" if st == "DC" else f"{st}-{d:02d}"
        dem, rep, total = round(dem), round(rep), max(round(total), round(dem) + round(rep))
        dp, rp = (100 * dem / total, 100 * rep / total) if total else (0, 0)
        new.append({"district_id": str(did), "district_name": name, "state_abbr": st, "state_name": STATE_NAMES.get(st, st), "year": str(year), "race": label,
                    "dem_pct": fmt_pct(dp), "rep_pct": fmt_pct(rp), "margin": fmt_pct(round(rp, 1) - round(dp, 1)), "dem_votes": str(dem), "rep_votes": str(rep),
                    "vote_margin": str(rep - dem), "total_votes": str(total)})
        methods.append([year, st, label, did, method, f"{est_pct:.1f}", source])

    # President 2012: The Downballot, on the lines used in 2012.
    for r in csv.DictReader(open(os.path.join(DE, "pres_by_cd_downballot", "pres_by_cd_2012_lines.csv"), encoding="utf-8")):
        if r["pres_year"] == "2012":
            st, d = r["district"].split("-")
            dem, rep = num(r["dem_votes"]), num(r["rep_votes"])
            total = round((dem + rep) / ((float(r["dem_pct"]) + float(r["rep_pct"])) / 100))
            emit(2012, st, "President", int(d), dem, rep, total, "statewide" if len(by_state[st]) == 1 else "published", 0, "The Downballot")
    for r in csv.DictReader(open(os.path.join(DE, "president_past_results.csv"), encoding="utf-8")):
        if r["year"] == "2012" and r["state_abbr"] == "DC":
            emit(2012, "DC", "President", 98, num(r["dem_votes"]), num(r["rep_votes"]), num(r["total_votes"]), "statewide", 0, "statewide result")

    for key in sorted(ref, key=lambda k: (k[2], k[1], k[0], k[3])):
        office, st, year, special = key
        label = race_label(*key)
        row = ref[key]
        want = (num(row["dem_votes"]), num(row["rep_votes"]), num(row["total_votes"]))
        districts = sorted(by_state[st])
        if len(districts) == 1:
            emit(year, st, label, 1, *want, "statewide", 0, "statewide result")
            continue
        counties = races.get(key)
        est = None
        code = "USS" if office == "S" else "GOV"
        own = ppieces.get((year, st, code))
        proxy = False
        if office == "S" and special and (year, st, "USS_S") in ppieces:  # Oklahoma 2014: the special's own precinct vote
            own = ppieces[(year, st, "USS_S")]
        elif office == "S" and special and st in ("OK", "SC") and year == 2014:  # the archive holds the regular race only
            proxy = True
        elif office == "S" and special and st not in ("HI",):  # MA and NJ 2013: no precinct file
            own = None
        elif (st, year) in (("WI", 2012), ("LA", 2014), ("LA", 2015)):  # the recall and the runoffs are other elections
            own = None
        est_top = None
        if counties:
            lone = lone_party(want[0], want[1])
            est_top, _ = estimate(counties, shares, districts, lone=lone)
            est, lost = estimate(counties, shares, districts, own, house_split.get(year) if (year, st, code) in LAYER_KEYS or (year, st, "USS_S") in LAYER_KEYS and special else None, lone)
            if lost:
                notes.append(f"{year} {st} {label}: counties with no piece table {lost[:5]}")
        p = pub.get((year, st, label)) or (pub.get((year, st, label.replace(" (Runoff)", ""))) if "Runoff" in label else None)
        use_pub = False
        if p and set(p) >= set(districts):
            has_votes = all(p[d]["dem_votes"] and p[d]["rep_votes"] for d in districts)
            if has_votes:
                sums = (sum(num(p[d]["dem_votes"]) for d in districts), sum(num(p[d]["rep_votes"]) for d in districts))
                ok = all(abs(sums[i] - want[i]) <= max(50, 0.01 * want[i]) for i in (0, 1))
                if ok:
                    use_pub = True
                else:
                    notes.append(f"{year} {st} {label}: published sums D {sums[0]:,} R {sums[1]:,} vs statewide D {want[0]:,} R {want[1]:,}; not used")
            elif est and all(p[d]["dem_pct"] and p[d]["rep_pct"] for d in districts):
                use_pub = "pct"
        if p and est:
            for d in districts:
                if d in p:
                    if p[d]["dem_votes"] and p[d]["rep_votes"]:
                        pd_, pr = num(p[d]["dem_votes"]), num(p[d]["rep_votes"])
                    elif p[d]["dem_pct"] and p[d]["rep_pct"]:
                        pd_, pr = float(p[d]["dem_pct"]), float(p[d]["rep_pct"])
                    else:
                        continue
                    e = est_top[d]
                    if pd_ + pr > 0 and e[0] + e[1] > 0:
                        errors.append((abs(100 * (pr - pd_) / (pr + pd_) - 100 * (e[1] - e[0]) / (e[1] + e[0])), year, st, label, d, 100 * e[3] / e[2] if e[2] else 0))
                    e2 = est[d]
                    if own and pd_ + pr > 0 and e2[0] + e2[1] > 0 and (p[d]["dem_votes"] and p[d]["rep_votes"]):
                        errors_own.append((abs(100 * (pr - pd_) / (pr + pd_) - 100 * (e2[1] - e2[0]) / (e2[1] + e2[0])),
                                           abs(100 * (pr - pd_) / (pr + pd_) - 100 * (e[1] - e[0]) / (e[1] + e[0])), year, st, label, d))
        if use_pub is True:
            for d in districts:
                # Sources define the total differently (with or without blanks and write-ins); the county-built
                # total is the one that adds up to the statewide figure.
                total = round(est_top[d][2]) if est_top else num(p[d]["total_votes"])
                emit(year, st, label, d, num(p[d]["dem_votes"]), num(p[d]["rep_votes"]), total, "published", 0, p[d]["source"])
        elif use_pub == "pct":
            # Whole-number percentages with no vote counts: the true share lies within half a point of the
            # printed figure, so the county-built share is kept where it agrees and pulled to the edge of that
            # band where it does not. Vote counts follow from the county-built total.
            for d in districts:
                e = est_top[d]
                held = []
                for i, col in ((0, "dem_pct"), (1, "rep_pct")):
                    printed = float(p[d][col])
                    built = 100 * e[i] / e[2] if e[2] else printed
                    held.append(min(max(built, printed - 0.5), printed + 0.5))
                emit(year, st, label, d, e[2] * held[0] / 100, e[2] * held[1] / 100, e[2], "published", 0,
                     p[d]["source"] + " (whole-number percentages; vote counts from the county-built total)")
        elif est:
            sums = [sum(est[d][i] for d in districts) for i in range(3)]
            if any(abs(sums[i] - want[i]) > max(50, 0.01 * want[i]) for i in (0, 1)):
                notes.append(f"{year} {st} {label}: county-built sums D {sums[0]:,.0f} R {sums[1]:,.0f} vs statewide D {want[0]:,} R {want[1]:,}")
            used_own = own and sum(est[d][4] for d in districts) > 0
            for d in districts:
                e = est[d]
                if used_own:
                    what = "the regular Senate race's precinct vote that day" if proxy else "the contest's own precinct vote"
                    src = ("OpenElections returns on the site's precinct layer" if (year, st, code) in LAYER_KEYS or ((year, st, "USS_S") in LAYER_KEYS and special)
                           else "Harvard Election Data Archive")
                    emit(year, st, label, d, e[0], e[1], e[2], "counties + precinct votes", 100 * e[3] / e[2] if e[2] else 0,
                         f"county results; divided counties split by {what} ({src}), the 2012 presidential vote where precincts name no district")
                else:
                    emit(year, st, label, d, e[0], e[1], e[2], "counties + top of ticket", 100 * e[3] / e[2] if e[2] else 0, "county results; divided counties split by the 2012 presidential vote")
        else:
            notes.append(f"{year} {st} {label}: NOT BUILT (no county results, no published figures)")

    by_method = collections.Counter((m[0], m[2], m[4]) for m in methods)
    races_by_method = collections.Counter(m[3] for m in {(m[0], m[1], m[2], m[4]) for m in methods})
    print(f"{len(new)} rows; races by method: {dict(races_by_method)}")
    for n in notes:
        print("  " + n)
    if errors_own:
        a = [e[0] for e in errors_own]; b = [e[1] for e in errors_own]
        print(f"precinct split vs published, {len(a)} districts with vote counts: mean {statistics.mean(a):.2f}, median {statistics.median(a):.2f}, "
              f"90th {sorted(a)[int(0.9 * len(a))]:.2f}, worst {max(a):.2f}   (top-of-ticket split on the same districts: mean {statistics.mean(b):.2f}, "
              f"median {statistics.median(b):.2f}, 90th {sorted(b)[int(0.9 * len(b))]:.2f}, worst {max(b):.2f})")
        for e in sorted(errors_own, reverse=True)[:8]:
            print(f"    {e[2]} {e[3]} {e[4]} district {e[5]}: precinct split off {e[0]:.2f}, top-of-ticket off {e[1]:.2f}")
    if errors:
        gaps = sorted(e[0] for e in errors)
        split = sorted(e[0] for e in errors if e[5] > 5)
        print(f"estimate vs published, two-party margin, {len(gaps)} districts: mean {statistics.mean(gaps):.2f}, median {statistics.median(gaps):.2f}, "
              f"90th pct {gaps[int(0.9 * len(gaps))]:.2f}, worst {gaps[-1]:.2f}")
        if split:
            print(f"  districts with more than 5% of the vote in divided counties ({len(split)}): mean {statistics.mean(split):.2f}, median {statistics.median(split):.2f}, worst {split[-1]:.2f}")
        for e in sorted(errors, reverse=True)[:15]:
            print(f"    {e[1]} {e[2]}-{e[4]:02d} {e[3]}: {e[0]:.1f} pts apart ({e[5]:.0f}% of votes from divided counties)")
    if args.write:
        keep = [r for r in old if int(r["year"]) not in YEARS]
        rows = keep + sorted(new, key=lambda r: (int(r["year"]), int(r["district_id"]), r["race"]))
        with open(HSR, "w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=header, lineterminator="\n")
            w.writeheader()
            w.writerows(rows)
        with open(os.path.join(SRC, "methods.csv"), "w", newline="", encoding="utf-8") as f:
            w = csv.writer(f, lineterminator="\n")
            w.writerow(["year", "state", "race", "district_id", "method", "est_pct", "source"])
            w.writerows(methods)
        print(f"wrote {HSR} ({len(keep)} kept + {len(new)} new) and methods.csv")


if __name__ == "__main__":
    main()
