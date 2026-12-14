#!/usr/bin/env python3
"""
Third candidates by county for past elections: data-entry/county_third_candidates.csv.

The site's county files hold a Democratic-slot count, a Republican-slot count and one lump of
"other" votes. A county map shades by first place less second place, so where someone outside the
two slots finished first or second in a county the map needs that person's own count. This script
finds every such county that could exist (other votes > the smaller slot) and reads the candidate
from MIT Election Lab precinct returns (data-entry/medsl/, Senate and House 2016-2024).

A row is written only when the precinct file agrees with the site's county figures: each slot's
count is matched to one candidate in the file (within TOL), and the third candidate's count fits
inside the site's other votes. Anything else goes to the gap report printed at the end, and to
data-entry/county_third_candidates_gaps.csv. Rows from other sources (source != "medsl") are kept
as they are: see scripts/fetch-county-third-candidates-wikipedia.py.

Run from project root: python3 scripts/build-county-third-candidates.py
"""
import csv, glob, os, re, sys
from collections import defaultdict

csv.field_size_limit(sys.maxsize)
ROOT = os.path.join(os.path.dirname(__file__), "..")
DE = os.path.join(ROOT, "data-entry")
OUT = os.path.join(DE, "county_third_candidates.csv")
GAPS = os.path.join(DE, "county_third_candidates_gaps.csv")
FIELDS = ["office", "year", "special", "state", "district", "fips", "candidate", "party", "votes", "source"]

def tol(v):  # how far a precinct-file sum may sit from the site's county figure
    return max(3, 0.02 * v)

NOT_A_PERSON = re.compile(r"^(\[?write[- ]?ins?\]?|writein|scatter(ing)?|under ?votes?|over ?votes?|blank( votes?)?|times (blank|over) voted|none of (these|the above).*|total.*|void|rejected.*|unresolved.*|no vote|registered voters.*|ballots cast.*|all others?|other|over|under|not qualified|spoiled.*)$", re.I)
PARTY = {"LIBERTARIAN": "L", "GREEN": "G", "DEMOCRAT": "D", "REPUBLICAN": "R", "DEMOCRATIC": "D"}

def party_tag(simple, detailed):
    for p in (simple, detailed):
        p = (p or "").strip().upper()
        if p in PARTY: return PARTY[p]
    return "I"

def nice(name):
    name = re.sub(r"\s+", " ", name.replace('"', "")).strip()
    m = re.fullmatch(r"([^,]+), ([^,]+)", name)  # "Allen, Miranda"
    if m: name = f"{m.group(2)} {m.group(1)}"
    if name == name.lower(): name = name.upper()
    if name != name.upper(): return name
    out = " ".join(w if re.fullmatch(r"(II|III|IV)", w) else w.capitalize() for w in name.split())
    return re.sub(r"\b(Mc|O')([a-z])", lambda m: m.group(1) + m.group(2).upper(), out)

# ── The counties that could have a third candidate in the top two ────────────────────────────
targets = {}  # (office, year, state, district, fips) -> (dem, gop, oth)
for f in sorted(glob.glob(os.path.join(DE, "county_senate_results_*.csv"))):
    y = int(re.search(r"(\d{4})\.csv$", f).group(1))
    for r in csv.DictReader(open(f)):
        try: d, g, o = (int(float(r[f"{k}_{y}"] or 0)) for k in ("dem", "gop", "oth"))
        except (KeyError, ValueError): continue
        if d + g + o and o > min(d, g): targets[("senate", y, r["state"], "", r["county_id"].zfill(5))] = (d, g, o)
for r in csv.DictReader(open(os.path.join(DE, "house_district_county_results.csv"))):
    d, g, o = int(r["dem"] or 0), int(r["gop"] or 0), int(r["oth"] or 0)
    if d + g + o and o > min(d, g): targets[("house", int(r["year"]), r["state"], str(int(r["district"])), r["county_fips"].zfill(5))] = (d, g, o)

wanted = defaultdict(set)  # (office, year) -> {(state, district)}
for (office, y, st, dist, _f) in targets: wanted[(office, y)].add((st, dist))

# ── Precinct files ───────────────────────────────────────────────────────────────────────────
def medsl_file(office, y):
    for ext in ("csv", "tab"):
        p = os.path.join(DE, "medsl", f"{office}_{y}_precinct.{ext}")
        if os.path.exists(p): return p
    return None

def district_of(raw):
    raw = (raw or "").strip().strip('"')
    m = re.search(r"\d+", raw)
    return str(max(1, int(m.group()))) if m else "1"

def read(office, y):
    """(state, district, fips) -> candidate -> {"modes": {mode: votes}, "party": tag}"""
    path = medsl_file(office, y)
    want = wanted[(office, y)]
    out = defaultdict(lambda: defaultdict(lambda: {"modes": defaultdict(float), "party": "I"}))
    if not path: return out
    with open(path, newline="", encoding="utf-8", errors="replace") as fh:
        first = fh.readline(); fh.seek(0)
        rd = csv.DictReader(fh, delimiter="\t" if first.count("\t") > first.count(",") else ",")
        for r in rd:
            st = r.get("state_po") or r.get("state_postal") or ""
            if not any(s == st for s, _ in want): continue
            if (r.get("stage") or "").upper() != "GEN" or (r.get("special") or "").upper() == "TRUE": continue
            dist = "" if office == "senate" else district_of(r.get("district"))
            if (st, dist) not in want: continue
            fips = re.sub(r"\D", "", r.get("county_fips") or "").zfill(5)[:5]
            if (office, y, st, dist, fips) not in targets: continue
            name = (r.get("candidate") or "").strip()
            if not name or NOT_A_PERSON.match(name): continue
            try: v = float(r.get("votes") or 0)
            except ValueError: continue
            c = out[(st, dist, fips)][re.sub(r"[^A-Z ]", "", name.upper()).strip()]
            c["name"] = name
            c["modes"][(r.get("mode") or "").upper()] += v
            c["party"] = party_tag(r.get("party_simplified") or r.get("party"), r.get("party_detailed"))
    return out

# Counties where the precinct file itself is wrong, so a match would be a false one.
SKIP = {}  # (office, year, state, district, fips) -> why. MS-04 2016 Perry County was one until the site row was corrected (scripts/patch-county-house-2016-ms-perry.py).

rows, gaps = [], []
for (office, y) in sorted(wanted):
    data = read(office, y)
    for key, (d, g, o) in sorted(targets.items()):
        if key[0] != office or key[1] != y: continue
        _, _, st, dist, fips = key
        if key in SKIP: gaps.append((*key, d, g, o, SKIP[key])); continue
        cands = data.get((st, dist, fips))
        if not cands: gaps.append((*key, d, g, o, "not in precinct file")); continue
        # A county reported with a TOTAL mode counts that alone; otherwise the modes add up.
        field = sorted(((round(c["modes"]["TOTAL"] if "TOTAL" in c["modes"] else sum(c["modes"].values())), c["name"], c["party"]) for c in cands.values()), reverse=True)
        rest, ok = list(field), True
        for slot in (d, g):
            if slot == 0: continue
            hit = min(rest, key=lambda c: abs(c[0] - slot), default=None)
            if hit is None or abs(hit[0] - slot) > tol(slot): ok = False; break
            rest.remove(hit)
        if not ok: gaps.append((*key, d, g, o, "slot counts do not match the precinct file")); continue
        if not rest: gaps.append((*key, d, g, o, "no named third candidate")); continue
        v, name, party = rest[0]
        if v <= min(d, g): continue  # the lump is several small candidates: nobody outside the slots reached the top two
        if v > o + tol(o): gaps.append((*key, d, g, o, "third candidate exceeds other votes")); continue
        rows.append({"office": office, "year": y, "special": 0, "state": st, "district": dist, "fips": fips, "candidate": nice(name), "party": party if party not in ("D", "R") or st == "LA" else "I", "votes": min(v, o), "source": "medsl"})

covered = {(r["office"], int(r["year"])) for r in rows} | set(wanted)
kept = []
if os.path.exists(OUT):
    kept = [r for r in csv.DictReader(open(OUT)) if r["source"] != "medsl"]
allrows = sorted(rows + kept, key=lambda r: (r["office"], int(r["year"]), r["state"], str(r["district"]), r["fips"]))
with open(OUT, "w", newline="") as fh:
    w = csv.DictWriter(fh, FIELDS); w.writeheader(); w.writerows(allrows)
with open(GAPS, "w", newline="") as fh:
    w = csv.writer(fh); w.writerow(["office", "year", "state", "district", "fips", "dem", "gop", "oth", "reason"]); w.writerows(gaps)

print(f"{len(rows)} counties written from precinct files ({len(kept)} kept from other sources); {len(gaps)} gaps")
by = defaultdict(lambda: [0, 0])
for r in rows: by[(r["office"], r["year"], r["state"], r["district"])][0] += 1
for gp in gaps: by[(gp[0], gp[1], gp[2], gp[3])][1] += 1
for k in sorted(by): print(" ", *k, f"written {by[k][0]}, gaps {by[k][1]}")
