#!/usr/bin/env python3
"""
Third candidates by county from Wikipedia's "by county" tables, for the races the precinct files
do not cover: governors (every year), Senate before 2016 or left as a gap, and president.

Adds rows with source "wikipedia" to data-entry/county_third_candidates.csv (see
scripts/build-county-third-candidates.py, which writes the "medsl" rows and keeps these). The same
checks apply: each slot's site count must match one candidate column in the table, and the third
candidate must fit inside the site's other votes; a county that fails is reported and skipped.

Run from project root, after the build script: python3 scripts/fetch-county-third-candidates-wikipedia.py
"""
import csv, glob, importlib.util, os, re, sys, time
from collections import defaultdict

ROOT = os.path.join(os.path.dirname(__file__), "..")
DE = os.path.join(ROOT, "data-entry")
OUT = os.path.join(DE, "county_third_candidates.csv")
FIELDS = ["office", "year", "special", "state", "district", "fips", "candidate", "party", "votes", "source"]

spec = importlib.util.spec_from_file_location("gov", os.path.join(ROOT, "scripts", "scrape-county-governor-2022.py"))
gov = importlib.util.module_from_spec(spec); spec.loader.exec_module(gov)

STATES = {"AL": "Alabama", "AK": "Alaska", "AZ": "Arizona", "AR": "Arkansas", "CA": "California", "CO": "Colorado", "CT": "Connecticut", "DE": "Delaware", "DC": "the District of Columbia", "FL": "Florida", "GA": "Georgia", "HI": "Hawaii", "ID": "Idaho", "IL": "Illinois", "IN": "Indiana", "IA": "Iowa", "KS": "Kansas", "KY": "Kentucky", "LA": "Louisiana", "ME": "Maine", "MD": "Maryland", "MA": "Massachusetts", "MI": "Michigan", "MN": "Minnesota", "MS": "Mississippi", "MO": "Missouri", "MT": "Montana", "NE": "Nebraska", "NV": "Nevada", "NH": "New Hampshire", "NJ": "New Jersey", "NM": "New Mexico", "NY": "New York", "NC": "North Carolina", "ND": "North Dakota", "OH": "Ohio", "OK": "Oklahoma", "OR": "Oregon", "PA": "Pennsylvania", "RI": "Rhode Island", "SC": "South Carolina", "SD": "South Dakota", "TN": "Tennessee", "TX": "Texas", "UT": "Utah", "VT": "Vermont", "VA": "Virginia", "WA": "Washington", "WV": "West Virginia", "WI": "Wisconsin", "WY": "Wyoming"}
TITLE = {"governor": "{y} {s} gubernatorial election", "senate": "{y} United States Senate election in {s}", "president": "{y} United States presidential election in {s}"}
NOT_A_PERSON = re.compile(r"(write[- ]?ins?|scatter|none of\b|other|various|total|margin|blank|void)", re.I)

# Tables that print surnames only, with no party on the column.
FULL_NAMES = {("governor", 2020, "IN", "Rainwater"): "Donald Rainwater"}
FULL_PARTY = {("governor", 2020, "IN", "Rainwater"): "L"}

def tol(v): return max(3, 0.02 * v)
def tag(p):
    p = (p or "").strip().upper()
    return p if p in ("D", "R", "L", "G") else {"LIBERTARIAN": "L", "GREEN": "G", "DEMOCRATIC": "D", "REPUBLICAN": "R"}.get(p, "I")

targets = defaultdict(dict)  # (office, year, state) -> fips -> (dem, gop, oth)
def scan(pattern, office):
    for f in sorted(glob.glob(os.path.join(DE, pattern))):
        y = int(re.search(r"(\d{4})\.csv$", f).group(1))
        for r in csv.DictReader(open(f)):
            try: d, g, o = (int(float(r[f"{k}_{y}"] or 0)) for k in ("dem", "gop", "oth"))
            except (KeyError, ValueError): continue
            if d + g + o and o > min(d, g): targets[(office, y, r["state"])][r["county_id"].zfill(5)] = (d, g, o)
scan("county_governor_results_*.csv", "governor")
scan("county_senate_results_*.csv", "senate")
for r in csv.DictReader(open(os.path.join(ROOT, "data", "county_presidential_results_2008_2024.csv"))):
    for y in (2012, 2016, 2020, 2024):
        try: d, g, o = (int(float(r[f"{k}_{y}"] or 0)) for k in ("dem", "gop", "oth"))
        except (KeyError, ValueError): continue
        if d + g and o > min(d, g): targets[("president", y, r["state"])][r["county_id"].zfill(5)] = (d, g, o)

existing = list(csv.DictReader(open(OUT))) if os.path.exists(OUT) else []
have = {(r["office"], int(r["year"]), r["state"]) for r in existing if r["source"] == "medsl"}
existing = [r for r in existing if not r["source"].startswith("wikipedia")]
only = set(sys.argv[1:])  # e.g. governor:2022:ID
pres_fips = gov.load_pres_fips()
rows, report = [], []
for (office, y, st), counties in sorted(targets.items()):
    if (office, y, st) in have or (only and f"{office}:{y}:{st}" not in only): continue
    title = TITLE[office].format(y=y, s=STATES[st])
    try:
        text = gov.fetch_raw(title)
        m = re.match(r"#REDIRECT\s*\[\[([^\]|]+)", text, re.I)
        if m: text = gov.fetch_raw(m.group(1).strip())
        candidates, county_rows = gov.parse_state(st, text)
    except Exception as e:
        report.append((office, y, st, len(counties), 0, f"FAILED: {e}")); continue
    time.sleep(0.5)
    fmap, wrote, why = pres_fips.get(st, {}), 0, defaultdict(int)
    by_fips = {gov.resolve_fips(fmap, row["county"]): row for row in county_rows}
    for fips, (d, g, o) in sorted(counties.items()):
        row = by_fips.get(fips)
        if not row: why["county not in table"] += 1; continue
        field = sorted(((v or 0, c["name"], tag(c.get("party"))) for c, v in zip(candidates, row["votes"]) if not NOT_A_PERSON.search(c["name"])), reverse=True)
        rest, ok = list(field), True
        for slot in (d, g):
            if slot == 0: continue
            hit = min(rest, key=lambda c: abs(c[0] - slot), default=None)
            if hit is None or abs(hit[0] - slot) > tol(slot): ok = False; break
            rest.remove(hit)
        if not ok:
            # A table of percentages only (Indiana 2020): match on shares, and where the top candidate
            # outside the slots holds the whole of the site's other share, the other votes are theirs.
            tot = d + g + o
            pct = lambda v: 100 * v / tot
            if all(v <= 100 for v, _, _ in field) and len(field) >= 3:
                rest = list(field)
                for slot, letter in ((d, "D"), (g, "R")):
                    own = [c for c in rest if c[2] == letter] or rest  # the column's party first: two shares can tie
                    hit = min(own, key=lambda c: abs(c[0] - pct(slot)))
                    if abs(hit[0] - pct(slot)) > 1.5: rest = None; break
                    rest.remove(hit)
                if rest and abs(rest[0][0] - pct(o)) <= 1.5 and o > min(d, g):
                    rows.append({"office": office, "year": y, "special": 0, "state": st, "district": "", "fips": fips, "candidate": FULL_NAMES.get((office, y, st, rest[0][1]), rest[0][1]), "party": FULL_PARTY.get((office, y, st, rest[0][1]), rest[0][2]), "votes": o, "source": "wikipedia-pct"}); wrote += 1
                    continue
            why["slot counts do not match"] += 1; continue
        if not rest or rest[0][0] <= min(d, g): why["no third candidate in the top two"] += 1; continue
        v, name, party = rest[0]
        if party in ("D", "R") and st != "LA": party = "I"
        if v > o + tol(o): why["exceeds other votes"] += 1; continue
        rows.append({"office": office, "year": y, "special": 0, "state": st, "district": "", "fips": fips, "candidate": name, "party": party, "votes": min(v, o), "source": "wikipedia"}); wrote += 1
    report.append((office, y, st, len(counties), wrote, "; ".join(f"{k} {n}" for k, n in why.items()) + f" | columns: {', '.join(c['name'] for c in candidates)}"))

if only: existing += [r for r in csv.DictReader(open(OUT)) if r["source"].startswith("wikipedia") and f"{r['office']}:{r['year']}:{r['state']}" not in only]
allrows = sorted(existing + rows, key=lambda r: (r["office"], int(r["year"]), r["state"], str(r["district"]), r["fips"]))
with open(OUT, "w", newline="") as fh:
    w = csv.DictWriter(fh, FIELDS); w.writeheader(); w.writerows(allrows)
for r in report: print(*r[:3], f"candidates {r[3]}, written {r[4]}:", r[5])
print(f"{len(rows)} counties written from Wikipedia")
