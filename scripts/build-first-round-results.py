#!/usr/bin/env python3
"""
First-round results of the U.S. House, Senate and governor races that were decided in a runoff.

The site counts a race that went to a runoff on its runoff everywhere (results files, popular vote,
TPL). The round before it (Georgia's and Mississippi's November general, Louisiana's all-party
primary) is kept here so the race's past-election page can show it behind a toggle: every candidate,
statewide, by county, and for a statewide race by congressional district.

Sources
  Louisiana   Secretary of State results workbooks, data-entry/la-sos-results/{yyyymmdd}.xlsx
              (the "Multi-Parish(Parish)" sheet: one block per contest, one row per parish).
  Georgia, Mississippi
              MIT Election Data and Science Lab precinct files, data-entry/medsl/senate_{year}_precinct.csv,
              November rows summed by county.

Ranked-choice races (Alaska 2022 on, Maine's 2nd District) are kept the same way: the first choices,
every candidate, by county. `mode` says which: "rcv" went to a ranked-choice tabulation, "majority"
was won on first choices (Alaska's top-four ballot can still carry several candidates of one party).
  Alaska 2022   MEDSL's state precinct file (data-entry/precincts/raw/medsl/2022/by_state/AK.parquet).
  Alaska 2024   MEDSL's House precinct file (data-entry/medsl/house_2024_precinct.csv).
  Alaska 2026   data-entry/results-2026/counties.csv (`npm run results-2026`), every candidate by borough.
  Maine         MEDSL state precinct files; the candidates' totals are the Secretary of State's
                certified first round (the precinct file leaves out overseas ballots).
  Alaska files its absentee, early and questioned ballots by state House district, not precinct.
  A district's are placed in its boroughs candidate by candidate, in proportion to that candidate's
  election-day votes there; overseas ballots (a few hundred) the same way over the whole state.
  The Chugach and Copper River census areas are summed as Valdez-Cordova, as the site's map has it.

By congressional district (statewide races only): whole counties are exact. A county divided between
districts is divided candidate by candidate in proportion to the reference vote on each side of the
line: a Democrat by the Democratic reference vote, a Republican by the Republican one, anyone else by
the total. 2016 on, the reference is scripts/statewide/build_district_results.py's (governor, Senate
and president by precinct, placed in districts by census block). For 2014 and 2015 it is the 2012
presidential vote by parish and district (data-entry/statewide_by_cd_2012_2015/pres_2012_pieces.csv;
Louisiana's lines did not change between 2012 and 2020).
`est` on a district row is the share of its votes that came from divided counties.

Writes data/firstRoundResults.json (read by lib/firstRound.ts).
Run from project root:  python3 scripts/build-first-round-results.py
"""
import csv, json, os, re, sys, warnings
from collections import defaultdict

warnings.filterwarnings("ignore")
import openpyxl

ROOT = os.path.normpath(os.path.join(os.path.dirname(__file__), ".."))
sys.path.insert(0, os.path.join(ROOT, "scripts", "statewide"))
import build_district_results as B  # noqa: E402

LA_DIR = os.path.join(ROOT, "data-entry/la-sos-results")
MEDSL = os.path.join(ROOT, "data-entry/medsl")
OUT = os.path.join(ROOT, "data/firstRoundResults.json")
LA_SOURCE = "Louisiana Secretary of State"
MEDSL_SOURCE = "MIT Election Data and Science Lab precinct returns"

# key (as lib/pastElections.ts DECIDED_ON) → how to read the round.
RACES = [
    # Senate
    dict(key="senate-GA-2020", office="senate", state="GA", year=2020, date="2020-11-03", label="General election", kind="medsl", file="senate_2020_precinct.csv", special=False, runoff="2021-01-05"),
    dict(key="senate-GA-2020-special", office="senate", state="GA", year=2020, date="2020-11-03", label="Special general election", kind="medsl", file="senate_2020_precinct.csv", special=True, runoff="2021-01-05"),
    dict(key="senate-GA-2022", office="senate", state="GA", year=2022, date="2022-11-08", label="General election", kind="medsl", file="senate_2022_precinct.csv", special=False, runoff="2022-12-06"),
    dict(key="senate-MS-2018-special", office="senate", state="MS", year=2018, date="2018-11-06", label="Special general election", kind="medsl", file="senate_2018_precinct.csv", special=True, runoff="2018-11-27"),
    dict(key="senate-LA-2016", office="senate", state="LA", year=2016, date="2016-11-08", label="All-party primary", kind="la", book="20161108", contest="U. S. Senator", runoff="2016-12-10"),
    dict(key="senate-LA-2014", office="senate", state="LA", year=2014, date="2014-11-04", label="All-party primary", kind="la", book="20141104", contest="U. S. Senator", runoff="2014-12-06"),
    # Governor
    dict(key="governor-LA-2019", office="governor", state="LA", year=2019, date="2019-10-12", label="All-party primary", kind="la", book="20191012", contest="Governor", runoff="2019-11-16"),
    dict(key="governor-LA-2015", office="governor", state="LA", year=2015, date="2015-10-24", label="All-party primary", kind="la", book="20151024", contest="Governor", runoff="2015-11-21"),
    # House
    dict(key="house-LA-03-2012", office="house", state="LA", year=2012, district=3, date="2012-11-06", label="All-party primary", kind="la", book="20121106", runoff="2012-12-08"),
    dict(key="house-LA-05-2014", office="house", state="LA", year=2014, district=5, date="2014-11-04", label="All-party primary", kind="la", book="20141104", runoff="2014-12-06"),
    dict(key="house-LA-06-2014", office="house", state="LA", year=2014, district=6, date="2014-11-04", label="All-party primary", kind="la", book="20141104", runoff="2014-12-06"),
    dict(key="house-LA-03-2016", office="house", state="LA", year=2016, district=3, date="2016-11-08", label="All-party primary", kind="la", book="20161108", runoff="2016-12-10"),
    dict(key="house-LA-04-2016", office="house", state="LA", year=2016, district=4, date="2016-11-08", label="All-party primary", kind="la", book="20161108", runoff="2016-12-10"),
    dict(key="house-LA-05-2020", office="house", state="LA", year=2020, district=5, date="2020-11-03", label="All-party primary", kind="la", book="20201103", runoff="2020-12-05"),
    dict(key="house-LA-05-2026", office="house", state="LA", year=2026, district=5, date="2026-11-03", label="All-party primary", kind="la", book="20261103", runoff="2026-12-12"),
    dict(key="house-LA-06-2026", office="house", state="LA", year=2026, district=6, date="2026-11-03", label="All-party primary", kind="la", book="20261103", runoff="2026-12-12"),
    # Ranked choice. `official` = certified first-round totals where the precinct file runs short.
    dict(key="house-AK-01-2022", office="house", state="AK", year=2022, district=1, date="2022-11-08", label="First choices", kind="ak2022", code="USH", mode="rcv"),
    dict(key="senate-AK-2022", office="senate", state="AK", year=2022, date="2022-11-08", label="First choices", kind="ak2022", code="USS", mode="rcv"),
    dict(key="governor-AK-2022", office="governor", state="AK", year=2022, date="2022-11-08", label="First choices", kind="ak2022", code="GOV", mode="majority"),
    dict(key="house-AK-01-2024", office="house", state="AK", year=2024, district=1, date="2024-11-05", label="First choices", kind="ak2024", mode="rcv",
         # The precinct file has no write-in line. Division of Elections, Election Summary Report (official, 2024-11-30): 750.
         official={"Nicholas Begich III": 159550, "Mary Peltola": 152828, "John Wayne Howe": 13010, "Eric Hafner": 3417, "Write-ins": 750}),
    dict(key="house-AK-01-2026", office="house", state="AK", year=2026, district=1, date="2026-11-03", label="First choices", kind="r2026", race_id="0201", mode="rcv"),
    dict(key="senate-AK-2026", office="senate", state="AK", year=2026, date="2026-11-03", label="First choices", kind="r2026", race_id="AK", mode="majority"),
    dict(key="governor-AK-2026", office="governor", state="AK", year=2026, date="2026-11-03", label="First choices", kind="r2026", race_id="AK", mode="majority"),
    dict(key="house-ME-02-2018", office="house", state="ME", year=2018, district=2, date="2018-11-06", label="First choices", kind="me", mode="rcv",
         official={"Bruce Poliquin": 134184, "Jared Golden": 132013, "Tiffany Bond": 16552, "Will Hoar": 6875}),
    dict(key="house-ME-02-2022", office="house", state="ME", year=2022, district=2, date="2022-11-08", label="First choices", kind="me", mode="rcv",
         official={"Jared Golden": 153074, "Bruce Poliquin": 141260, "Tiffany Bond": 21655, "Write-ins": 393}),
]

LA_PARTY = {"DEM": "D", "REP": "R", "LBT": "L", "GRN": "G", "IND": "I", "NOPTY": "N", "N/P": "N", "OTHER": "O"}
MEDSL_PARTY = {"DEMOCRAT": "D", "REPUBLICAN": "R", "LIBERTARIAN": "L", "GREEN": "G", "INDEPENDENT": "I", "NONPARTISAN": "N"}
STATE_SOURCE = "MIT Election Data and Science Lab precinct returns (state election office counts)"
# Alaska county equivalents the site's map still draws as one (Valdez-Cordova).
AK_MERGE = {"02063": "02261", "02066": "02261"}
# (state House district, precinct number) the 2024 file gives no borough: JBER (Anchorage), Big Lake (Matanuska-Susitna).
AK_PRECINCT_FIPS = {(18, "555"): "02020", (18, "556"): "02020", (30, "555"): "02170"}
PARTY_RE = re.compile(r"\s*\(([A-Z/]+)\)\s*$")
# MEDSL prints names in capitals; the ones a reader would look for are spelled as the site spells them.
NAMES = {
    "DAVID A PERDUE": "David Perdue", "JON OSSOFF": "Jon Ossoff", "SHANE HAZEL": "Shane Hazel", "RAPHAEL WARNOCK": "Raphael Warnock",
    "KELLY LOEFFLER": "Kelly Loeffler", "DOUG COLLINS": "Doug Collins", "DEBORAH JACKSON": "Deborah Jackson", "MATT LIEBERMAN": "Matt Lieberman",
    "HERSCHEL JUNIOR WALKER": "Herschel Walker", "CHASE OLIVER": "Chase Oliver", "CINDY HYDE SMITH": "Cindy Hyde-Smith", "MIKE ESPY": "Mike Espy",
    "CHRIS MCDANIEL": "Chris McDaniel", "TOBEY BERNARD BARTEE": "Tobey Bernard Bartee", "TAMARA JOHNSON-SHEALEY": "Tamara Johnson-Shealey",
    "MARY S PELTOLA": "Mary Peltola", "NICK BEGICH": "Nicholas Begich III", "Nick Begich III": "Nicholas Begich III", "KELLY C TSHIBAKA": "Kelly Tshibaka",
    "PATRICIA R CHESBRO": "Pat Chesbro", "BUZZ A KELLEY": "Buzz Kelley", "MICHAEL DUNLEAVY": "Mike Dunleavy",
    "POLIQUIN, BRUCE": "Bruce Poliquin", "GOLDEN, JARED F.": "Jared Golden", "JARED FORREST GOLDEN": "Jared Golden", "BOND, TIFFANY L.": "Tiffany Bond", "HOAR, WILLIAM R.S.": "Will Hoar",
    'Jonathan S. "JKT" Kreiss-Tomkins': "Jonathan Kreiss-Tomkins", "Bernadette M. Wilson": "Bernadette Wilson", "Gerald L. Heikes": "Gerald Heikes",
    "Daniel J. Jr. Sullivan": "Daniel J. Sullivan Jr.", 'James C. "Jim" McDermott': "Jim McDermott",
    "A WAYNE JOHNSON": "A. Wayne Johnson", "DERRICK E GRAYSON": "Derrick Grayson", "ED TARVER": "Ed Tarver", "JOHN FORTUIN": "John Fortuin",
}


def county_names(state):
    out = {}
    with open(os.path.join(ROOT, "data/county_presidential_results_2008_2024.csv"), newline="") as f:
        for r in csv.DictReader(f):
            if r["state"] == state:
                out[r["county_id"]] = r["county_name"]
    return out


def norm(s):
    return re.sub(r"[^a-z]", "", s.lower().replace("saint", "st"))


def pretty(name):
    if name in NAMES:
        return NAMES[name]
    t = name.title()
    t = re.sub(r"\bMc([a-z])", lambda m: "Mc" + m.group(1).upper(), t)
    return re.sub(r"\b(Ii|Iii|Iv)\b", lambda m: m.group(1).upper(), t)


# ── readers: each returns (candidates [(name, party)], {fips: [votes per candidate]}) ──────────────

def read_la(race):
    wb = openpyxl.load_workbook(os.path.join(LA_DIR, race["book"] + ".xlsx"), read_only=True, data_only=True)
    sheet = next(n for n in wb.sheetnames if "Multi-Parish" in n and "Parish)" in n)
    rows = list(wb[sheet].iter_rows(values_only=True))
    if race["office"] == "house":
        want = re.compile(rf"U\. ?S\. Representative.*\b{race['district']}(st|nd|rd|th) Congressional District")
    else:
        want = re.compile(rf"^{re.escape(race['contest'])}\s*$")
    start = next(i for i, r in enumerate(rows) if r and r[0] and want.search(str(r[0]).strip()))
    heads = [str(c).strip() for c in rows[start + 1][1:] if c]
    cands = []
    for h in heads:
        m = PARTY_RE.search(h)
        # The ballot prints a nickname in quotes; where it stands for the first name ("Bill" Cassidy) the quotes go.
        name = re.sub(r'^"([^"]+)"', r"\1", PARTY_RE.sub("", h).strip())
        cands.append((name, LA_PARTY.get(m.group(1), "O") if m else "O"))
    fips = {norm(n): f for f, n in county_names("LA").items()}
    out = {}
    for r in rows[start + 2:]:
        if not r or r[0] is None:
            break
        name = str(r[0]).strip()
        if "total" in name.lower():
            continue
        f = fips.get(norm(name))
        if not f:
            raise SystemExit(f"{race['key']}: parish {name!r} not matched")
        out[f] = [int(v or 0) for v in r[1:1 + len(cands)]]
    return cands, out


def read_medsl(race):
    path = os.path.join(MEDSL, race["file"])
    with open(path, encoding="latin-1", newline="") as f:
        delim = "\t" if "\t" in f.readline() else ","
        f.seek(0)
        by = defaultdict(lambda: defaultdict(lambda: defaultdict(int)))  # mode kind → (name, party) → fips → votes
        for r in csv.DictReader(f, delimiter=delim):
            if r["state_po"] != race["state"] or r["stage"] != "GEN" or (r["special"] == "TRUE") != race["special"]:
                continue
            if "SENATE" not in r["office"].upper():
                continue
            name = r["candidate"].strip()
            if name in ("OVERVOTES", "UNDERVOTES", "BLANK", ""):
                continue
            writein = r["writein"] == "TRUE" or "WRITE" in name.upper()
            who = ("Write-ins", "W") if writein else (pretty(name), MEDSL_PARTY.get(r["party_simplified"], "O"))
            kind = "total" if r["mode"].upper() == "TOTAL" else "modes"
            by[kind][who][r["county_fips"].zfill(5)] += int(float(r["votes"] or 0))
    # A file that prints both a TOTAL row and its breakdown by voting method would count every vote twice.
    counties = sorted({f for k in by for w in by[k] for f in by[k][w]})
    cands = sorted({w for k in by for w in by[k]}, key=lambda w: -sum(sum(by[k][w].values()) for k in by))
    out = {}
    for f in counties:
        t = sum(by["total"][w].get(f, 0) for w in cands)
        src = by["total"] if t > 0 else by["modes"]
        out[f] = [src[w].get(f, 0) for w in cands]
    return cands, out


def ak_rows(rows):
    """Alaska precinct rows [(precinct, who, votes)] → {fips: {who: votes}}. A precinct is "DD-NNN name"
    (DD = state House district); a district's absentee / early / questioned ballots come as
    "District D - …" and overseas ballots as "HD99 …"."""
    fips_of = {}
    with open(os.path.join(MEDSL, "house_2024_precinct.csv"), encoding="latin-1", newline="") as f:
        for r in csv.DictReader(f):
            if r["state_po"] == "AK" and re.match(r"\d+-\d+", r["precinct"]) and r["county_fips"]:
                d, n = r["precinct"].split("-")[:2]
                fips_of[(int(d), n[:3])] = r["county_fips"].zfill(5)
    fips_of.update(AK_PRECINCT_FIPS)
    placed = defaultdict(lambda: defaultdict(lambda: defaultdict(int)))  # district → fips → who → votes
    buckets = defaultdict(lambda: defaultdict(int))                      # district (0 = statewide) → who → votes
    for precinct, who, votes in rows:
        m = re.match(r"0*(\d+)-(\d{3})", precinct)
        if m:
            fips = fips_of.get((int(m.group(1)), m.group(2)))
            if not fips:
                raise SystemExit(f"Alaska precinct {precinct!r}: no borough")
            placed[int(m.group(1))][AK_MERGE.get(fips, fips)][who] += votes
            continue
        d = re.match(r"District (\d+)", precinct)
        if not d and not precinct.startswith("HD99"):
            raise SystemExit(f"Alaska row {precinct!r}: neither a precinct nor a district")
        buckets[int(d.group(1)) if d else 0][who] += votes
    out = defaultdict(lambda: defaultdict(float))
    for dist in placed:
        for fips, by in placed[dist].items():
            for who, v in by.items():
                out[fips][who] += v
    for dist, by in buckets.items():
        pool = defaultdict(lambda: defaultdict(int))
        for d2 in (placed if dist == 0 else [dist]):
            for fips, b in placed[d2].items():
                for who, v in b.items():
                    pool[fips][who] += v
        for who, v in by.items():
            tot = sum(pool[f][who] for f in pool)
            share = {f: pool[f][who] / tot for f in pool} if tot > 0 else {f: sum(pool[f].values()) / sum(sum(b.values()) for b in pool.values()) for f in pool}
            for f, w in share.items():
                out[f][who] += v * w
    return out


def settle(table):
    """{fips: {who: float}} → (candidates, {fips: [int votes]}), each candidate's rounding spread so the total holds."""
    cands = sorted({w for b in table.values() for w in b}, key=lambda w: -sum(b.get(w, 0) for b in table.values()))
    out = {f: [0] * len(cands) for f in table}
    for i, w in enumerate(cands):
        exact = {f: table[f].get(w, 0) for f in table}
        base = {f: int(v) for f, v in exact.items()}
        short = round(sum(exact.values())) - sum(base.values())
        for f in sorted(exact, key=lambda f: base[f] - exact[f])[:short]:
            base[f] += 1
        for f in table:
            out[f][i] = base[f]
    return cands, out


def who_of(name, party, writein=False):
    if writein or "WRITE" in name.upper():
        return ("Write-ins", "W")
    return (pretty(name), MEDSL_PARTY.get(party.upper(), "O"))


def read_ak2022(race):
    import pandas as pd
    d = pd.read_parquet(os.path.join(ROOT, "data-entry/precincts/raw/medsl/2022/by_state/AK.parquet"))
    d = d[d.office == race["code"]]
    return settle(ak_rows((r.precinct, who_of(r.candidate, r.party, bool(r.writein)), int(r.votes)) for r in d.itertuples()))


def read_ak2024(race):
    rows = []
    with open(os.path.join(MEDSL, "house_2024_precinct.csv"), encoding="latin-1", newline="") as f:
        for r in csv.DictReader(f):
            if r["state_po"] == "AK" and r["office"] == "US HOUSE" and r["candidate"] not in ("UNDERVOTES", "OVERVOTES"):
                rows.append((r["precinct"], who_of(r["candidate"], r["party_simplified"], r["writein"] == "TRUE"), int(float(r["votes"] or 0))))
    return settle(ak_rows(rows))


def read_2026(race):
    table = defaultdict(lambda: defaultdict(float))
    with open(os.path.join(ROOT, "data-entry/results-2026/counties.csv"), newline="") as f:
        for r in csv.DictReader(f):
            if r["office"] == race["office"] and r["state"] == race["state"] and r["race_id"] == race["race_id"] and int(r["votes"] or 0) > 0:
                p = r["party_simple"]
                who = ("Write-ins", "W") if p == "W" else (pretty(r["candidate"]), p if p in ("D", "R", "L", "G", "I", "N") else "O")
                table[AK_MERGE.get(r["county_fips"], r["county_fips"])][who] += int(r["votes"])
    return settle(table)


def read_me(race):
    import pandas as pd
    d = pd.read_parquet(os.path.join(ROOT, f"data-entry/precincts/raw/medsl/{race['year']}/by_state/ME.parquet"))
    d = d[(d.office == "USH") & (d.district.astype(str).str.lstrip("0") == str(race["district"])) & ~d.candidate.isin(["BLANK", "UNDERVOTES", "OVERVOTES"]) & (d.county != "")]
    table = defaultdict(lambda: defaultdict(float))
    for r in d.itertuples():
        table[r.county][who_of(r.candidate, r.party, bool(r.writein))] += int(r.votes)
    return settle(table)


READERS = {"ak2022": read_ak2022, "ak2024": read_ak2024, "r2026": read_2026, "me": read_me}
SOURCES = {"ak2022": STATE_SOURCE, "ak2024": STATE_SOURCE, "me": STATE_SOURCE + "; candidate totals as certified by the Maine Secretary of State",
           "r2026": "Alaska Division of Elections count as saved on the site (data-entry/results-2026)"}


# ── by congressional district ──────────────────────────────────────────────────────────────────

def reference(state, year):
    """{county: {district: [dem, rep, total]}} and a description of where it comes from."""
    if year >= 2016:
        cl, note = B.cells(state, year)
        return cl, note
    cl = defaultdict(dict)
    with open(os.path.join(ROOT, "data-entry/statewide_by_cd_2012_2015/pres_2012_pieces.csv"), newline="") as f:
        for r in csv.DictReader(f):
            if r["state"] == state:
                cl[r["county_fips"]][f"{int(r['district']):02d}"] = [float(r["dem"]), float(r["rep"]), float(r["total"])]
    return dict(cl), "divided parishes by the 2012 presidential vote on each side of the line"


def by_district(race, cands, counties):
    cl, note = reference(race["state"], race["year"])
    if not cl:
        return None, note
    out = defaultdict(lambda: [0.0] * len(cands))
    divided = defaultdict(float)
    for fips, votes in counties.items():
        c = cl.get(fips)
        if not c:
            raise SystemExit(f"{race['key']}: county {fips} has no district reference")
        live = {d: w for d, w in c.items() if w[2] > 0}
        for i, (_, party) in enumerate(cands):
            k = 0 if party == "D" else 1 if party == "R" else 2
            tot = sum(w[k] for w in live.values())
            if tot <= 0:
                k, tot = 2, sum(w[2] for w in live.values())
            for d, w in live.items():
                out[f"{int(d):02d}"][i] += votes[i] * w[k] / tot
        if len(live) > 1:
            tot = sum(w[2] for w in live.values())
            for d, w in live.items():
                divided[f"{int(d):02d}"] += sum(votes) * w[2] / tot
    rows = []
    for d in sorted(out):
        v = [round(x) for x in out[d]]
        t = sum(v)
        rows.append({"district": int(d), "votes": v, "total": t, "est": round(divided[d] / t, 3) if t else 0})
    return rows, note


def main():
    result = {}
    with open(OUT, encoding="utf-8") as f:
        on_file = json.load(f)
    for race in RACES:
        if race["kind"] == "r2026" and race.get("mode") == "rcv":
            # The first choices were saved before the certified final round took their place in the 2026 results
            # file, so they cannot be read again from it: the entry on file is kept as it is.
            result[race["key"]] = on_file[race["key"]]
            print(f"{race['key']:26} kept as on file")
            continue
        cands, counties = READERS[race["kind"]](race) if race["kind"] in READERS else (read_la if race["kind"] == "la" else read_medsl)(race)
        totals = [sum(v[i] for v in counties.values()) for i in range(len(cands))]
        official = race.get("official")
        if race["kind"] == "r2026":
            # The borough rows run a few votes short of the race's own count: the candidates' totals are the race's.
            with open(os.path.join(ROOT, "data-entry/results-2026/candidates.csv"), newline="") as f:
                official = {pretty(r["candidate"]): int(r["votes"]) for r in csv.DictReader(f)
                            if r["office"] == race["office"] and r["state"] == race["state"] and r["race_id"] == race["race_id"] and r["party_simple"] != "W"}
            # Write-ins: the file's write-in lines of the race, added up.
            with open(os.path.join(ROOT, "data-entry/results-2026/candidates.csv"), newline="") as f:
                w = [int(r["votes"]) for r in csv.DictReader(f)
                     if r["office"] == race["office"] and r["state"] == race["state"] and r["race_id"] == race["race_id"] and r["party_simple"] == "W"]
            if w:
                official["Write-ins"] = sum(w)
        if official:
            for name in official:
                if name not in [c[0] for c in cands]:
                    cands.append((name, "W" if name == "Write-ins" else "O"))
                    totals.append(0)
                    counties = {f: v + [0] for f, v in counties.items()}
            for i, (name, _) in enumerate(cands):
                if name not in official or not 0.98 * official[name] <= max(totals[i], official[name] if name == "Write-ins" else 0) <= official[name]:
                    raise SystemExit(f"{race['key']}: {name} has {totals[i]:,} in the precinct file, certified {official.get(name)}")
                totals[i] = official[name]
        order = sorted(range(len(cands)), key=lambda i: -totals[i])
        cands = [cands[i] for i in order]
        counties = {f: [v[i] for i in order] for f, v in counties.items() if sum(v) > 0}
        totals = [totals[i] for i in order]
        names = county_names(race["state"])
        entry = {
            "office": race["office"], "state": race["state"], "year": race["year"], "date": race["date"], "label": race["label"],
            **({"runoffDate": race["runoff"]} if race.get("runoff") else {}), **({"mode": race["mode"]} if race.get("mode") else {}),
            "source": SOURCES.get(race["kind"]) or (LA_SOURCE if race["kind"] == "la" else MEDSL_SOURCE),
            "candidates": [{"name": n, "party": p, "votes": t} for (n, p), t in zip(cands, totals)],
            "total": sum(totals),
            "counties": [{"fips": f, "name": names.get(f, f), "votes": v, "total": sum(v)} for f, v in sorted(counties.items(), key=lambda kv: names.get(kv[0], kv[0]))],
        }
        if race["office"] != "house" and race["state"] != "AK":
            rows, note = by_district(race, cands, counties)
            if rows:
                entry["districts"] = rows
                entry["districtNote"] = note
        result[race["key"]] = entry
        top = ", ".join(f"{c['name']} ({c['party']}) {c['votes']:,}" for c in entry["candidates"][:3])
        print(f"{race['key']:26} {entry['total']:>9,} votes, {len(cands):>2} candidates, {len(counties):>3} counties, {len(entry.get('districts', [])):>2} districts | {top}")
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w") as f:
        json.dump(result, f, separators=(",", ":"))
        f.write("\n")
    print(f"wrote {os.path.relpath(OUT, ROOT)} ({os.path.getsize(OUT) / 1024:.0f} KB)")
    write_party_vote(result)


def write_party_vote(result):
    """data/rcvPartyVote.ts: the first-choice party vote of each ranked-choice race through 2025, which the
    TPL model reads in place of the result shown (user rule 2026-12-14: results are the leader over the
    runner-up, TPL is party against party). Left out: a race whose two leaders share a party (Alaska's 2022
    Senate final was Republican against Republican; the model imputes it like any same-party race), and
    2026, which the model reads from the results snapshot (tpl_margin in data-entry/results_2026_seats.csv)."""
    rows = []
    for key, e in result.items():
        if not e.get("mode") or e["year"] > 2025:
            continue
        c = e["candidates"]
        if c[0]["party"] == c[1]["party"]:
            continue
        dem = [x for x in c if x["party"] == "D"]
        rep = [x for x in c if x["party"] == "R"]
        seat = key.split("-", 1)[1].rsplit("-", 1)[0]
        rows.append({"year": e["year"], "office": {"house": "H", "senate": "S", "governor": "G"}[e["office"]], "seat": seat,
                     "dem": sum(x["votes"] for x in dem), "rep": sum(x["votes"] for x in rep), "total": e["total"], "demCandidates": len(dem), "repCandidates": len(rep)})
    rows.sort(key=lambda r: (r["year"], r["office"], r["seat"]))
    path = os.path.join(ROOT, "data/rcvPartyVote.ts")
    with open(path, "w") as f:
        f.write("// GENERATED by scripts/build-first-round-results.py from data/firstRoundResults.json. Do not edit by hand.\n"
                "// The first-choice party vote of each ranked-choice race (every Democrat, every Republican), read by the\n"
                "// TPL model in place of the final round. seat: the district (\"AK-01\") or the state (\"AK\").\n"
                "export interface RcvPartyVote { year: number; office: \"H\" | \"S\" | \"G\"; seat: string; dem: number; rep: number; total: number; demCandidates: number; repCandidates: number }\n"
                "export const rcvPartyVote: RcvPartyVote[] = [\n" + ",\n".join("  " + json.dumps(r) for r in rows) + ",\n];\n")
    for r in rows:
        m = (r["rep"] - r["dem"]) / r["total"] * 100
        print(f"  party vote {r['office']} {r['seat']} {r['year']}: {'R' if m > 0 else 'D'}+{abs(m):.2f}")


if __name__ == "__main__":
    main()
