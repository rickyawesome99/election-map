#!/usr/bin/env python3
"""Project 2012, Phase 6: statewide and county results for the tracked statewide races of 2012-2015.

The 2016-2026 rows of data-entry/statewide/statewide_races.csv and statewide_county_results.csv come from
scripts/statewide/build_results.py, whose full run re-reads every source for every year. This script does the
same job for 2012-2015 only and leaves every other row of the two files as it is.

Same rules as build_results.py (slots, the 1-point and 3-point tests against the researched share, the 95% county
floor), with these differences:
  - sources tried: Louisiana's Secretary of State workbooks, a state board file, OpenElections, the Harvard Election
    Data Archive's precinct returns summed by county, Wikipedia's by-county table. The MEDSL
    precinct files and civicAPI do not reach back this far.
  - the researched result is a vote count, not a rounded share (data-entry/statewide/research_votes_2012_2015.csv,
    written by merge-statewide-offices-2012-2015.py). A race with no county source keeps those counts, so its
    statewide row is complete (status `no_county`, source `research`).

  python3 scripts/project2012/build-statewide-2012-2015.py [ST ...] [--write]
"""
import csv
import sys
import re
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts" / "statewide"))
import json  # noqa: E402
import build_results as B  # noqa: E402
import sources as S  # noqa: E402
from races import OFFICES, tracked_races  # noqa: E402

OUT = ROOT / "data-entry" / "statewide"
YEARS = range(2012, 2016)


# ── OpenElections files the shared reader does not take ────────────────────────────────────────────────
# Its file picker wants "__county.csv" or "__precinct.csv" with a `votes` column and a `county` column. These five
# are laid out differently; each is read here into the same shape and judged by the same tests.
EXTRA = {
    ("GA", "2014-11-04"): ("2014/20141104__ga__general__county-level.csv", "split"),
    ("GA", "2012-11-06"): ("2012/20121106__ga__general.csv", "split"),
    ("WI", "2014-11-04"): ("2014/20141104__wi__general__ward.csv", "votes"),
    ("OK", "2014-11-04"): ("2014/20141104__ok__general__precinct.csv", "total_votes"),
    ("MA", "2014-11-04"): ("2014/20141104__ma__general__precinct.csv", "town"),
    ("PA", "2012-11-06"): ("2012/20121106__pa__general__precinct.csv", "pa"),
}
_extra_cache = {}


def extra_groups(state, date):
    key = (state, date)
    if key in _extra_cache:
        return _extra_cache[key]
    groups = defaultdict(list)
    spec = EXTRA.get(key)
    tree = S._oe_tree(state) if spec else None
    f = S._oe_file(state, tree["branch"], spec[0]) if tree and spec[0] in tree["paths"] else None
    if f:
        fmap = S._fips_map().get(state, {})
        num = lambda s: int(float((s or "0").replace(",", "") or 0))
        if spec[1] == "pa":
            # The state's own headerless export: county number (alphabetical, 1-67), office code, party, last, first, votes.
            for r in csv.reader(open(f, newline="", encoding="utf-8-sig", errors="replace")):
                if len(r) < 33:
                    continue
                shift = len(r) - 33
                fips = f"42{2 * int(r[2]) - 1:03d}"
                groups[(r[8], "")].append((fips, f"{r[12]} {r[11]}".strip(), r[9], num(r[15 + shift])))
        else:
            towns = {}
            if spec[1] == "town":
                for r in csv.DictReader(open(ROOT / "data-entry" / "county_sg_2012_2015" / "new_england_towns.csv")):
                    if r["state"] == state:
                        towns[S.fold(r["town"])] = r["county_fips"]
            for r in csv.DictReader(open(f, newline="", encoding="utf-8-sig", errors="replace")):
                r = {(k or "").strip().lower(): (v or "").strip() for k, v in r.items()}
                cand = r.get("candidate", "")
                if not cand or S.NOT_A_CANDIDATE.match(S.fold(cand)) or LOCAL_NOT_A_CANDIDATE.match(S.fold(cand)):
                    continue
                if spec[1] == "town":
                    name = re.sub(r"^(n|s|e|w)\. ", lambda m: {"n": "north ", "s": "south ", "e": "east ", "w": "west "}[m.group(1)], r.get("town", "").lower())
                    fips = towns.get(S.fold(name)) or towns.get(S.fold(name + " town"))
                else:
                    fips = S.wp.resolve_fips(fmap, r.get("county", ""))
                if not fips:
                    continue
                v = sum(num(r.get(c)) for c in ("election_day_votes", "advanced_votes", "absentee_by_mail_votes", "provisional_votes")) if spec[1] == "split" else num(r.get(spec[1] if spec[1] in ("votes", "total_votes") else "votes"))
                groups[(r.get("office", ""), clean_district(r.get("district", "")))].append((fips, cand, r.get("party", ""), v))
    _extra_cache[key] = groups
    return groups


# Lines that are not candidates and that the shared pattern does not catch: Washington's "Times Blank Voted",
# "Times Over Voted" and "Uncertified"; New York City's "BVS Subtotal" (blank, void and scattering).
LOCAL_NOT_A_CANDIDATE = re.compile(r"^(TIMES (BLANK|OVER|UNDER) VOTED|UNCERTIFIED|BVS SUBTOTAL)$")
# Rhode Island's file names no county: the precinct is "Barrington 0101", "Providence Limited".
TOWN_FILES = {"RI"}
_towns = {}


def town_fips(state, precinct):
    if state not in _towns:
        _towns[state] = {S.fold(r["town"]): r["county_fips"] for r in csv.DictReader(open(ROOT / "data-entry" / "county_sg_2012_2015" / "new_england_towns.csv")) if r["state"] == state}
    town = re.sub(r"\s+(\d+[A-Z]?|Limited|Presidential|Federal)$", "", precinct.strip(), flags=re.I)
    return _towns[state].get(S.fold(town))


def clean_district(d):
    """A district label of "NA" or a stray NUL byte (Florida 2014) means none."""
    d = (d or "").replace("\x00", "").strip()
    return "" if d.upper() in ("NA", "N/A") else d


COUNTY_ALIAS = {"St Francis": "St. Francis", "LaPort": "LaPorte", "Saint Joseph": "St. Joseph", "Gd. Traverse": "Grand Traverse", "Lewis & Clark": "Lewis and Clark",
                "Bufaflo": "Buffalo", "Butet": "Butte", "Melletet": "Mellette", "Potetr": "Potter", "Shannon": "Oglala Lakota", "Galvestone": "Galveston",
                "St Clair": "St. Clair"}
_set_cache = {}


def oe_file_sets(state, date):
    """The day's general-election files as alternative readings, best first: one statewide county file, one statewide
    precinct file, the per-county precinct files. The shared reader adds a statewide file to the per-county files
    when a repository holds both, which counts every vote twice."""
    tree = S._oe_tree(state)
    if not tree:
        return []
    stamp, st = date.replace("-", ""), state.lower()
    paths = [p for p in tree["paths"] if p.split("/")[-1].startswith(stamp) and (state == "LA" or not re.search(r"primary", p.split("/")[-1])) and "/parsing/" not in "/" + p]
    stage = r"[a-z]+(?:_[a-z]+)*"
    sets = []
    for pat in (rf"__{st}__{stage}__county\.csv$", rf"__{st}__{stage}__precinct\.csv$", rf"__{st}__{stage}\.csv$"):
        for p in paths:
            if re.search(pat, p):
                sets.append(("one", [p]))
    per = [p for p in paths if re.search(rf"__{st}__{stage}__.+__precinct\.csv$", p)]
    if len(per) > 5:
        sets.append(("per-county", per))
    return [(kind, ps, tree["branch"]) for kind, ps in sets]


# Files whose county labels are swapped: the TX 2014 county file files Ellis's returns under EL PASO and El Paso's under
# ELLIS (its governor rows: "EL PASO" Abbott 23,604, Davis 7,963, Ellis County's certified count).
FILE_COUNTY_SWAP = {"20141104__tx__general__county.csv": {"EL PASO": "Ellis", "ELLIS": "El Paso"}}


def read_oe_set(state, kind, paths, branch):
    key = (state, tuple(paths))
    if key in _set_cache:
        return _set_cache[key]
    fmap = S._fips_map().get(state, {})
    groups = defaultdict(list)
    num = lambda s: int(float((s or "0").replace(",", "") or 0))
    for p in paths:
        f = S._oe_file(state, branch, p)
        if not f:
            continue
        mid = re.sub(r"__precinct\.csv$", "", p.split("/")[-1].split(f"__{state.lower()}__", 1)[-1])
        mid = re.sub(r"^(?:special_)?(?:general|runoff|special)(?:_runoff)?_{0,2}", "", mid)
        file_county = mid.replace("_", " ") if kind == "per-county" and mid else None
        with open(f, newline="", encoding="utf-8-sig", errors="replace") as fh:
            for r in csv.DictReader(fh):
                r = {(k or "").strip().lower(): (v or "").strip() for k, v in r.items()}
                if S.OE_SKIP_PRECINCT.match(r.get("precinct", "")) or S.OE_SKIP_PRECINCT.match(r.get("county", "")):
                    continue
                county = COUNTY_ALIAS.get(r.get("county") or "", r.get("county") or "") or file_county or ""
                county = FILE_COUNTY_SWAP.get(p.split("/")[-1], {}).get(county.upper(), county)
                if state in TOWN_FILES and not county:
                    fips = town_fips(state, r.get("precinct", ""))
                else:
                    fips = S.wp.resolve_fips(fmap, county) or S.wp.resolve_fips(fmap, re.sub(r"\s+(county|parish)$", "", county, flags=re.I))
                cand = r.get("candidate", "")
                if not fips or not cand or S.NOT_A_CANDIDATE.match(S.fold(cand)) or LOCAL_NOT_A_CANDIDATE.match(S.fold(cand)):
                    continue
                try:
                    v = num(r["votes"]) if r.get("votes") not in (None, "") else num(r.get("total_votes")) if "total_votes" in r else 0
                except ValueError:
                    continue
                groups[(r.get("office", ""), clean_district(r.get("district", "")))].append((fips, cand, r.get("party", ""), v))
    _set_cache[key] = groups
    return groups


# ── Counties a file holds more than once ───────────────────────────────────────────────────────────────
# Some files repeat a county's rows two or three times (Alabama 2014: Butler three times, Blount twice), which a
# statewide count test only sees when the repeats are large. The file's own top-of-ticket race says which: a
# county whose president, governor or U.S. Senate total is k times its certified total (within 3%) has every
# figure divided by k; one that is off by another factor is left out (the race then reads as partial).
REF_OFFICE = [("president", re.compile(r"^president")), ("governor", re.compile(r"^governor")),
              ("senate", re.compile(r"^(u\.? ?s\.?|united states) senat(e|or)$"))]
_cert = {}


def certified_turnout(year):
    """(kind, county fips) → certified total votes for that year's president, governor and U.S. Senate race."""
    if year not in _cert:
        out = {}
        if year == 2012:
            for r in csv.DictReader(open(ROOT / "data" / "county_presidential_results_2008_2024.csv", encoding="utf-8")):
                if r["total_2012"]:
                    out[("president", r["county_id"])] = int(float(r["total_2012"]))
        for kind in ("governor", "senate"):
            f = ROOT / "data-entry" / f"county_{kind}_results_{year}.csv"
            if f.exists():
                for r in csv.DictReader(open(f)):
                    if r.get(f"total_{year}"):
                        out[(kind, r["county_id"])] = int(float(r[f"total_{year}"]))
        _cert[year] = out
    return _cert[year]


def county_factors(year, groups):
    """County fips → k (its rows are in the file k times) or None (its total is off by some other factor)."""
    cert = certified_turnout(year)
    for kind, pat in REF_OFFICE:
        tot = defaultdict(int)
        for (office, _d), rows in groups.items():
            if pat.match(office.strip().lower()):
                for fips, _c, _p, v in rows:
                    tot[fips] += v
        pairs = {f: (v, cert[(kind, f)]) for f, v in tot.items() if cert.get((kind, f))}
        if len(pairs) < 0.5 * max(1, len(tot)) or not pairs:
            continue
        out = {}
        for f, (v, c) in pairs.items():
            r = v / c
            out[f] = next((k for k in (1, 2, 3, 4) if abs(r / k - 1) <= 0.03), None)
        return out
    return {}


def found_from(race, groups, detail):
    keys = S.pick_group(race, groups, lambda rows: {c for _, c, _, _ in rows})
    if len(keys) > 1:
        keys = sorted(keys, key=lambda k: -S.office_overlap(race, k[0]))[:1]
    if not keys:
        return None
    factor = county_factors(race.year, groups)
    counties, parties = defaultdict(lambda: defaultdict(int)), {}
    for fips, cand, party, v in groups[keys[0]]:
        k = factor.get(fips, 1)
        if k is None:
            continue
        counties[fips][cand] += v // k
        if party:
            parties.setdefault(cand, party)
    fixed = sorted(f for f, k in factor.items() if k and k > 1 and f in counties)
    dropped = sorted(f for f, k in factor.items() if k is None and any(x[0] == f for x in groups[keys[0]]))
    if fixed:
        detail += f"; {len(fixed)} counties repeated in the file and divided ({', '.join(fixed)})"
    if dropped:
        detail += f"; {len(dropped)} counties left out, their total off the certified turnout ({', '.join(dropped)})"
    return S.Found("openelections", f"OpenElections {race.state} {race.date}, office {keys[0][0]!r} ({detail})", {k: dict(v) for k, v in counties.items()}, parties)


def oe_readings(race):
    """Every reading of the day's OpenElections files, as (name, Found)."""
    out = []
    if not race.date:
        return out
    for kind, paths, branch in oe_file_sets(race.state, race.date):
        f = found_from(race, read_oe_set(race.state, kind, paths, branch), paths[0].split("/")[-1] if kind == "one" else f"{len(paths)} county files")
        if f:
            out.append(("openelections", f))
    f = openelections_extra(race)
    if f:
        out.append(("openelections", f))
    return out


STATE_FILES = OUT / "raw" / "state_files"


def state_file_reading(race):
    """A state election board's own returns, summed by county and kept in data-entry/statewide/raw/state_files/
    as {ST}_{date}.csv (office, county, candidate, party, votes)."""
    f = STATE_FILES / f"{race.state}_{race.date}.csv"
    if not f.exists():
        return None
    fmap = S._fips_map().get(race.state, {})
    groups = defaultdict(list)
    for r in csv.DictReader(open(f, newline="")):
        # a five-digit code is taken as it is (St. Louis County and City share a name the map cannot tell apart)
        fips = r["county"] if re.fullmatch(r"\d{5}", r["county"]) else S.wp.resolve_fips(fmap, COUNTY_ALIAS.get(r["county"], r["county"]))
        if fips and not S.NOT_A_CANDIDATE.match(S.fold(r["candidate"])):
            groups[(r["office"], "")].append((fips, r["candidate"], r["party"], int(r["votes"])))
    found = found_from(race, groups, f.name)
    if found:
        found.source = "state"
        found.detail = found.detail.replace("OpenElections", "State election board returns")
    return found


HEDA_CODE = [(r"attorney general", "ATG"), (r"auditor", "AUD"), (r"secretary of (the )?state", "SOS"), (r"treasurer", "TRE"), (r"lieutenant governor", "LTG"),
             (r"comptroller|controller", "COM"), (r"agriculture", "AGR"), (r"superintendent of public instruction", "SPI"), (r"insurance", "INS"),
             (r"public lands|land office", "LND"), (r"chief financial officer", "CFO"), (r"labor", "LBR")]
_heda = {}


def heda_reading(race):
    """Harvard Election Data Archive precinct returns summed by county (data-entry/statewide_by_cd_2012_2015/
    precinct_county_totals.csv, written by build-precinct-county-pieces.py). The archive gives a Democratic, a
    Republican and a total column per office and no names, so it serves a race with a nominee of each party."""
    if not _heda:
        _heda[None] = None
        with open(ROOT / "data-entry" / "statewide_by_cd_2012_2015" / "precinct_county_totals.csv", newline="") as f:
            for r in csv.DictReader(f):
                _heda.setdefault((r["state"], r["year"], r["office"]), {})[r["county_fips"]] = (int(r["dem"]), int(r["rep"]), int(r["total"]))
    code = next((c for pat, c in HEDA_CODE if re.search(pat, race.office.lower())), None)
    rows = _heda.get((race.state, str(race.year), code)) if code and not race.special and race.date[5:7] == "11" else None
    d, r = B.slots(race)
    if not rows or not d or not r or d[1] != "D" or r[1] != "R":
        return None
    name = {"winner": race.winner, "runner": race.runner_up}
    counties = {fips: {name[d[0]]: dv, name[r[0]]: rv, "Other candidates": max(tv - dv - rv, 0)} for fips, (dv, rv, tv) in rows.items()}
    return S.Found("heda", f"Harvard Election Data Archive precinct returns, {race.state} {race.year}, office code {code}, summed by county", counties,
                   {name[d[0]]: "D", name[r[0]]: "R"})


def repeated(found, race, k):
    """True when every county's winner count is a multiple of k: the file carries each county k times
    (precinct rows and a county total row, or one row per vote type and a total)."""
    win = S.matches(race.winner, found.labels())
    vals = [sum(v for c, v in cv.items() if c in win) for cv in found.counties.values()]
    vals = [v for v in vals if v > 0]
    return bool(vals) and sum(1 for v in vals if v % k == 0) >= 0.97 * len(vals)


def openelections_extra(race):
    groups = extra_groups(race.state, race.date)
    if not groups:
        return None
    return found_from(race, groups, EXTRA[(race.state, race.date)][0])


def main():
    write = "--write" in sys.argv
    want = {a for a in sys.argv[1:] if a.isalpha()}
    office_sources = {(st, o["office"]): o["sources"] for st, d in json.loads(OFFICES.read_text()).items() for o in d["offices"]}
    research = {}
    with open(OUT / "research_votes_2012_2015.csv", newline="") as f:
        for r in csv.DictReader(f):
            research[(r["state"], r["office"], r["year"], r["type"], r["winner"])] = r
    counties_in_state = Counter(v[:2] for v in {f for m in S._fips_map().values() for f in m.values()})
    state_fips = {st: next(iter(m.values()))[:2] for st, m in S._fips_map().items() if m}

    races = [r for r in tracked_races() if r.year in YEARS and (not want or r.state in want)]
    race_rows, county_rows, log = [], [], []
    for race in sorted(races, key=lambda r: (r.state, r.seat_id, r.year, r.special)):
        tried, chosen = [], None
        rv_ = research.get((race.state, race.office, str(race.year), "special" if race.special else "regular", race.winner))
        num = lambda s: int(s) if s not in ("", None) else None
        want_w = num(rv_["winner_votes"]) if rv_ else None
        readings = []
        try:
            f = S.louisiana(race)
            if f:
                readings.append(("la_sos", f))
        except Exception as err:
            tried.append(f"la_sos: error {err}")
        f = state_file_reading(race)
        if f:
            readings.append(("state", f))
        readings += oe_readings(race)
        if not any(True for _ in readings):
            tried.append("openelections: not found")
        f = heda_reading(race)
        if f:
            readings.append(("heda", f))
        try:
            f = S.wikipedia(race, office_sources[(race.state, race.office)])
            if f:
                readings.append(("wikipedia", f))
            else:
                tried.append("wikipedia: not found")
        except Exception as err:
            tried.append(f"wikipedia: error {err}")
        for name, found in readings:
            counties, tot = B.tally(race, found)
            verdict, wp = B.judge(race, tot)
            n_expected = counties_in_state.get(state_fips.get(race.state, ""), 0)
            # The count test: shares can agree while every vote is in the file twice.
            if verdict in ("ok", "check") and want_w:
                ratio = tot["w"] / want_w
                k = round(ratio)
                if k in (2, 3, 4) and abs(ratio / k - 1) <= 0.03 and repeated(found, race, k):
                    found.counties = {fp: {c: v // k for c, v in cv.items()} for fp, cv in found.counties.items()}
                    found.detail += f"; each county's count is in the file {k} times and is divided by {k}"
                    counties, tot = B.tally(race, found)
                    ratio = tot["w"] / want_w
                if abs(ratio - 1) > 0.05:
                    verdict = "count off"
                elif abs(ratio - 1) > 0.015 and verdict == "ok":
                    verdict = "check"
            if verdict in ("ok", "check") and n_expected and len(counties) < 0.95 * n_expected:
                verdict = "partial"
            elif verdict == "ok" and n_expected and len(counties) < n_expected:
                verdict = "check"
            tried.append((f"{name}: {verdict}, {len(counties)}/{n_expected} counties, winner {wp:.1f}% vs {race.winner_pct}" if wp is not None else f"{name}: {verdict}")
                         + (f", count {tot['w']:,} vs {want_w:,}" if want_w and verdict != "ok" else ""))
            if verdict in ("ok", "check") and (chosen is None or (chosen[0] == "check" and verdict == "ok")):
                chosen = (verdict, found, counties, tot)
                if verdict == "ok":
                    break
        d, r = B.slots(race)
        name_of = {"winner": race.winner, "runner": race.runner_up}
        row = {
            "race_id": race.race_id, "seat_id": race.seat_id, "state": race.state, "office": race.office, "office_slug": race.office_slug, "seat": race.seat,
            "year": race.year, "date": race.date, "special": int(race.special),
            "dem_candidate": name_of[d[0]] if d else "", "dem_party": d[1] if d else "", "dem_party_label": (race.winner_party if d and d[0] == "winner" else race.runner_up_party or "") if d else "",
            "rep_candidate": name_of[r[0]] if r else "", "rep_party": r[1] if r else "", "rep_party_label": (race.winner_party if r and r[0] == "winner" else race.runner_up_party or "") if r else "",
            "winner_slot": "dem" if d and d[0] == "winner" else "rep",
        }
        pick = lambda slot, w, ru: (w if slot and slot[0] == "winner" else ru if slot else 0)
        if chosen:
            verdict, found, counties, tot = chosen
            dv, rv = pick(d, tot["w"], tot["r"]), pick(r, tot["w"], tot["r"])
            row.update(dem_votes=dv, rep_votes=rv, total_votes=tot["t"], dem_pct=round(dv / tot["t"] * 100, 2), rep_pct=round(rv / tot["t"] * 100, 2),
                       counties=len(counties), source=found.source, status=verdict, source_detail=found.detail)
            for fips, (w, ru, oth) in sorted(counties.items()):
                cd, cr = pick(d, w, ru), pick(r, w, ru)
                county_rows.append({"race_id": race.race_id, "state": race.state, "year": race.year, "county_fips": fips, "dem_votes": cd, "rep_votes": cr, "oth_votes": w + ru + oth - cd - cr, "total_votes": w + ru + oth})
        elif rv_ and num(rv_["total_votes"]):
            w, ru, t = num(rv_["winner_votes"]) or 0, num(rv_["runner_up_votes"]) or 0, num(rv_["total_votes"])
            dv, rv = pick(d, w, ru), pick(r, w, ru)
            row.update(dem_votes=dv, rep_votes=rv, total_votes=t, dem_pct=round(dv / t * 100, 2), rep_pct=round(rv / t * 100, 2),
                       counties=0, source="research", status="no_county", source_detail="statewide count from the researched canvass; no county source matched")
        else:
            wpct, rpct = race.winner_pct, race.runner_up_pct
            row.update(dem_votes="", rep_votes="", total_votes="", dem_pct=pick(d, wpct, rpct) or 0 if wpct is not None else "", rep_pct=pick(r, wpct, rpct) or 0 if wpct is not None else "",
                       counties=0, source="research", status="no_county", source_detail="no vote was held or no count is on file")
        row["note"] = race.note
        race_rows.append(row)
        log.append((race, row["status"], row["source"], tried))

    c = Counter((status, source) for _r, status, source, _t in log)
    print(f"{len(race_rows)} races:", dict(c))
    for race, status, source, tried in log:
        if status != "ok":
            print(f"  {race.race_id}: {status} | " + " | ".join(tried))
    if not write:
        return
    if want:
        sys.exit("--write needs the full run (no state filter)")
    for name, new in (("statewide_races.csv", race_rows), ("statewide_county_results.csv", county_rows)):
        with open(OUT / name, newline="") as f:
            rd = csv.DictReader(f)
            fields = rd.fieldnames
            old = [x for x in rd if int(x["year"]) not in YEARS]
        rows = old + [{k: x.get(k, "") for k in fields} for x in new]
        if name == "statewide_races.csv":
            rows.sort(key=lambda x: (x["state"], x["seat_id"], int(x["year"]), int(x["special"])))
        else:
            order = {x["race_id"]: i for i, x in enumerate(csv.DictReader(open(OUT / "statewide_races.csv", newline="")))}
            rows.sort(key=lambda x: (order.get(x["race_id"], 1e9), x["county_fips"]))
        with open(OUT / name, "w", newline="") as f:
            w = csv.DictWriter(f, fieldnames=fields)
            w.writeheader()
            w.writerows(rows)
        print("wrote", name, len(rows))


if __name__ == "__main__":
    main()
