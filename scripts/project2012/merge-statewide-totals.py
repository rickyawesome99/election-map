#!/usr/bin/env python3
"""Project 2012, Phase 1: bring 2012-2015 statewide and district totals into the main results files.

Idempotent: a (key, year) already present is left alone. Run, then `node data-entry/build.js`.

  house_past_results.csv      + 870 rows (2012, 2014) from house_past_results_pre2016/ (MIT Election Lab),
                                names moved to the spelling the site already uses for the same person,
                                Louisiana's three December runoffs put in (the MIT file has none).
  president_past_results.csv  + 56 rows for 2012 (Wikipedia's state table = FEC "Federal Elections 2012";
                                the 51 state rows equal pres_state_certified_2008_2012.csv exactly).
  governor_past_results.csv   + 2012 (11), the June 2012 Wisconsin recall, 2013 (NJ, VA), 2014 NH/OR/VT.
  senate_past_results.csv     + the 2013 specials in Massachusetts and New Jersey.

Governor, Senate and runoff figures: the general-election result box of each race's Wikipedia article
(fetched 2026-12-07), which cites the state's certified canvass. Margins are R-positive, percent of total.
"""
import csv, json, os, re, collections, unicodedata

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DE = os.path.join(REPO, "data-entry")
WIKI = "https://en.wikipedia.org/wiki/"

def read(name):
    with open(os.path.join(DE, name), encoding="utf-8-sig", newline="") as f:
        r = csv.DictReader(f)
        return r.fieldnames, list(r)

def write(name, fields, rows):
    """Appends the rows that are new, in the file's own line ending, so existing lines stay untouched."""
    path = os.path.join(DE, name)
    raw = open(path, "rb").read()
    eol = "\r\n" if b"\r\n" in raw else "\n"
    existing = len(read(name)[1])
    with open(path, "a", encoding="utf-8", newline="") as f:
        if not raw.endswith(b"\n"):
            f.write(eol)
        w = csv.DictWriter(f, fieldnames=fields, lineterminator=eol)
        w.writerows(rows[existing:])

def figures(d, r, total):
    dp, rp = round(100 * d / total, 2), round(100 * r / total, 2)
    return {"dem_pct": f"{dp:.2f}", "rep_pct": f"{rp:.2f}", "margin": f"{rp - dp:.2f}",
            "dem_votes": d, "rep_votes": r, "vote_margin": r - d, "total_votes": total}

# ── House ────────────────────────────────────────────────────────────────────────────────────────
SUFFIX = {"jr", "sr", "ii", "iii", "iv"}
TAG = re.compile(r"\s*(\((?:[A-Z]{1,3})\))\s*$")
fold = lambda s: "".join(c for c in unicodedata.normalize("NFD", s) if not unicodedata.combining(c))

def tokens(name):
    name = re.sub(r'"[^"]*"', "", fold(TAG.sub("", name)))
    return [t for t in re.sub(r"[.,]", " ", name).lower().split() if t not in SUFFIX]

def key(name):
    t = tokens(name)
    return (t[-1], t[0][0]) if t else ("", "")

# Same person, spelled the site's way. Hand-checked where the surname + first-initial rule found two
# spellings on file or a first name that does not share its opening letters.
HAND = {
    ("MI", "Allen Hardwick"): "Al Hardwick", ("IL", "Bradley S Schneider"): "Brad Schneider",
    ("WA", "David G Reichert"): "Dave Reichert", ("MA", "Edward J Markey"): "Ed Markey",
    ("OH", "James B Renacci"): "Jim Renacci", ("IL", "Jesse L Jackson Jr"): "Jesse Jackson Jr.",
    ("NV", "Joseph J Heck"): "Joe Heck", ("CA", "Linda T Sanchez"): "Linda Sánchez",
    ("PA", "Michael F Doyle"): "Michael Doyle", ("ME", "Michael H Michaud"): "Mike Michaud",
    ("CA", "Michael M Honda"): "Mike Honda", ("OH", "Michael R Turner"): "Mike Turner",
    ("NY", "Peter T King"): "Peter King", ("AZ", "Raul M Grijalva"): "Raúl Grijalva",
    ("ID", "Raul R Labrador"): "Raúl Labrador", ("NM", "Steven Pearce"): "Steve Pearce",
    ("MN", "Timothy J Walz"): "Tim Walz", ("NJ", "Tom Macarthur"): "Thomas MacArthur",
    ("FL", "Val B Demings"): "Val Demings", ("IL", "Robert T Schilling"): "Bobby Schilling",
    # different people who share a surname and initial with someone on file: keep as filed
    ("MI", "Christina L Barr"): "Christina Barr", ("TX", "Johnny Johnson"): "Johnny Johnson",
    ("TX", "Larry S Smith"): "Larry Smith", ("CA", "Raul Garcia"): "Raul Garcia",
}

def tidy(name):
    """A name with no one to match: nickname in quotes becomes the first name, Mc/O' capitals restored."""
    q = re.search(r'"([^"]+)"', name)
    if q:
        rest = name[q.end():].split()
        name = q.group(1) + " " + " ".join(rest)
    name = re.sub(r"\bMc([a-z])", lambda m: "Mc" + m.group(1).upper(), name)
    name = re.sub(r"\b(Ii|Iii|Iv)$", lambda m: m.group(1).upper(), name)
    return re.sub(r"\s+", " ", name).strip()

def build_pool():
    pool = collections.defaultdict(collections.Counter)
    for name, cols in (("house_past_results.csv", None), ("senate_past_results.csv", None), ("governor_past_results.csv", None)):
        for r in read(name)[1]:
            if int(r["year"]) < 2016:
                continue
            for c in ("dem_candidate", "rep_candidate"):
                n = TAG.sub("", r[c].strip())
                if n:
                    pool[(r["state_abbr"],) + key(n)][n] += 1
    return pool

def harmonize(pool, state, raw):
    tag = TAG.search(raw)
    tag = " " + tag.group(1) if tag else ""
    base = TAG.sub("", raw).strip()
    if (state, base) in HAND:
        return HAND[(state, base)] + tag
    cands = collections.Counter(pool.get((state,) + key(base), {}))
    q = re.search(r'"([^"]+)"', base)
    if q and tokens(base):
        cands.update(pool.get((state, tokens(base)[-1], fold(q.group(1)).lower()[0]), {}))
    if base in cands:
        return base + tag
    a = tokens(base)
    ok = [n for n in cands if a and tokens(n) and (tokens(n)[0][:3] == a[0][:3] or len(a[0]) == 1 or len(tokens(n)[0]) == 1
                                                   or (q and fold(q.group(1)).lower() == tokens(n)[0]))]
    if ok:
        return max(ok, key=lambda n: cands[n]) + tag
    return tidy(base) + tag

# Incumbent flags the MIT-derived file gets wrong. Its rule (same initial + surname won a seat in the state
# at the previous general) misses special-election winners, nicknames and the file's own misspellings, and
# it cannot see two members drawn together. Checked against the district tables of Wikipedia's
# "2012/2014 United States House of Representatives elections" and their lists of defeated incumbents.
# "Both" = two sitting members met: incumbent None with both extras "Y", as in the 2022 rows.
INCUMBENT_FIX = {
    ("402", "2012"): "D",  # AZ-02
    ("501", "2012"): "R",  # AR-01
    ("630", "2012"): "Both",  # CA-30
    ("644", "2012"): "Both",  # CA-44
    ("803", "2012"): "R",  # CO-03
    ("902", "2012"): "D",  # CT-02
    ("1202", "2012"): "R",  # FL-02
    ("1709", "2012"): "D",  # IL-09
    ("1717", "2012"): "R",  # IL-17
    ("1808", "2012"): "R",  # IN-08
    ("1903", "2012"): "Both",  # IA-03
    ("2002", "2012"): "R",  # KS-02
    ("2203", "2012"): "Both",  # LA-03
    ("2801", "2012"): "R",  # MS-01
    ("3202", "2012"): "R",  # NV-02
    ("3618", "2012"): "R",  # NY-18
    ("3623", "2012"): "R",  # NY-23
    ("3626", "2012"): "D",  # NY-26
    ("3627", "2012"): "D",  # NY-27
    ("3916", "2012"): "Both",  # OH-16
    ("4101", "2012"): "D",  # OR-01
    ("4827", "2012"): "R",  # TX-27
    ("5303", "2012"): "R",  # WA-03
    ("5305", "2012"): "R",  # WA-05
    ("5505", "2012"): "R",  # WI-05
    ("101", "2014"): "R",  # AL-01
    ("601", "2014"): "R",  # CA-01
    ("1213", "2014"): "R",  # FL-13
    ("1219", "2014"): "R",  # FL-19
    ("1702", "2014"): "D",  # IL-02
    ("2106", "2014"): "R",  # KY-06
    ("2505", "2014"): "D",  # MA-05
    ("2908", "2014"): "R",  # MO-08
    ("3409", "2014"): "D",  # NJ-09
    ("4501", "2014"): "R",  # SC-01
    ("4814", "2014"): "R",  # TX-14
    ("4834", "2014"): "D",  # TX-34
}

# December runoffs (the stored result where a runoff decided the seat, as in 2016+).
LA_RUNOFFS = {
    ("2203", "2012"): dict(dem_candidate="Jeff Landry (R)", rep_candidate="Charles Boustany", incumbent="None", **figures(37767, 58820, 96587)),
    ("2205", "2014"): dict(dem_candidate="Jamie Mayo", rep_candidate="Ralph Abraham", incumbent="None", **figures(75006, 134616, 209622)),
    ("2206", "2014"): dict(dem_candidate="Edwin Edwards", rep_candidate="Garret Graves", incumbent="None", **figures(83781, 139209, 222990)),
}

def merge_house():
    fields, rows = read("house_past_results.csv")
    have = {(r["district_id"], r["year"]) for r in rows}
    pool = build_pool()
    added = renamed = 0
    for r in read("house_past_results_pre2016/house_past_results_2012_2014.csv")[1]:
        k = (r["district_id"], r["year"])
        if k in have:
            continue
        out = {f: r.get(f, "") for f in fields}
        for c in ("dem_candidate", "rep_candidate"):
            if out[c].strip():
                new = harmonize(pool, r["state_abbr"], out[c].strip())
                renamed += new != out[c].strip()
                out[c] = new
        if k in LA_RUNOFFS:
            out.update(LA_RUNOFFS[k])
        if k in INCUMBENT_FIX:
            both = INCUMBENT_FIX[k] == "Both"
            out["incumbent"] = "None" if both else INCUMBENT_FIX[k]
            if both:
                out["dem_extra"] = out["rep_extra"] = "Y"
        rows.append(out)
        added += 1
    write("house_past_results.csv", fields, rows)
    print(f"house: +{added} rows, {renamed} names respelled")

# ── President ────────────────────────────────────────────────────────────────────────────────────
PRES_CODE = {"ME–AL": "ME", "NE–AL": "NE", "ME1": "ME-01", "ME2": "ME-02", "NE1": "NE-01", "NE2": "NE-02", "NE3": "NE-03"}

def merge_president():
    fields, rows = read("president_past_results.csv")
    if any(r["year"] == "2012" for r in rows):
        return print("president: 2012 already present")
    wiki = json.load(open(os.path.join(DE, "pres_2012_state_results_wikipedia.json")))
    by = {PRES_CODE.get(k, k): v for k, v in wiki.items()}
    template = [r for r in rows if r["year"] == "2016"]   # names and electoral votes (same apportionment)
    for t in template:
        d, r, total = by[t["state_abbr"]]
        rows.append({**t, "year": "2012", "dem_candidate": "Barack Obama", "rep_candidate": "Mitt Romney", "incumbent": "D", **figures(d, r, total)})
    write("president_past_results.csv", fields, rows)
    print(f"president: +{len(template)} rows")

# ── Governor and Senate ──────────────────────────────────────────────────────────────────────────
# state, year, type, Democrat, Republican, incumbent, D votes, R votes, total
GOVERNOR = [
    ("DE", 2012, "Regular", "Jack Markell", "Jeff Cragg", "D", 275993, 113793, 398029),
    ("IN", 2012, "Regular", "John Gregg", "Mike Pence", "None", 1200016, 1275424, 2577329),
    ("MO", 2012, "Regular", "Jay Nixon", "Dave Spence", "D", 1494056, 1160265, 2727883),
    ("MT", 2012, "Regular", "Steve Bullock", "Rick Hill", "None", 236450, 228879, 483489),
    ("NH", 2012, "Regular", "Maggie Hassan", "Ovide Lamontagne", "None", 378934, 295026, 693877),
    ("NC", 2012, "Regular", "Walter Dalton", "Pat McCrory", "None", 1931580, 2440707, 4468295),
    ("ND", 2012, "Regular", "Ryan Taylor", "Jack Dalrymple", "R", 109048, 200525, 317814),
    ("UT", 2012, "Regular", "Peter Cooke", "Gary Herbert", "R", 277622, 688592, 1006524),
    ("VT", 2012, "Regular", "Peter Shumlin", "Randy Brock", "D", 170749, 110940, 295412),
    ("WA", 2012, "Regular", "Jay Inslee", "Rob McKenna", "None", 1582802, 1488245, 3071047),
    ("WV", 2012, "Regular", "Earl Ray Tomblin", "Bill Maloney", "D", 335468, 303291, 664455),
    ("WI", 2012, "Recall", "Tom Barrett", "Scott Walker", "R", 1164480, 1335585, 2516065),
    ("NJ", 2013, "Regular", "Barbara Buono", "Chris Christie", "R", 809978, 1278932, 2120866),
    ("VA", 2013, "Regular", "Terry McAuliffe", "Ken Cuccinelli", "None", 1069789, 1013354, 2241071),
    ("NH", 2014, "Regular", "Maggie Hassan", "Walt Havenstein", "D", 254666, 230610, 486183),
    ("OR", 2014, "Regular", "John Kitzhaber", "Dennis Richardson", "D", 733230, 648542, 1469717),
    ("VT", 2014, "Regular", "Peter Shumlin", "Scott Milne", "D", 89509, 87075, 193087),
]
# state, year, seat, class, Democrat, Republican, incumbent, D, R, total, article
SENATE = [
    ("MA", 2013, 2, 2, "Ed Markey", "Gabriel Gomez", "None", 645429, 525307, 1177790, "2013_United_States_Senate_special_election_in_Massachusetts"),
    ("NJ", 2013, 2, 2, "Cory Booker", "Steve Lonegan", "None", 740742, 593684, 1348659, "2013_United_States_Senate_special_election_in_New_Jersey"),
]

def merge_governor():
    fields, rows = read("governor_past_results.csv")
    have = {(r["state_abbr"], r["year"]) for r in rows}
    n = 0
    for st, y, typ, dem, rep, inc, d, r, total in GOVERNOR:
        if (st, str(y)) in have:
            continue
        rows.append({"state_abbr": st, "year": y, "type": typ, "dem_candidate": dem, "rep_candidate": rep, "incumbent": inc, **figures(d, r, total)})
        n += 1
    write("governor_past_results.csv", fields, rows)
    print(f"governor: +{n} rows")

def merge_senate():
    fields, rows = read("senate_past_results.csv")
    have = {(r["state_abbr"], r["year"], r["seat"]) for r in rows}
    n = 0
    for st, y, seat, cls, dem, rep, inc, d, r, total, page in SENATE:
        if (st, str(y), str(seat)) in have:
            continue
        rows.append({"state_abbr": st, "year": y, "seat": seat, "class": cls, "type": "Special", "dem_candidate": dem, "rep_candidate": rep,
                     "incumbent": inc, **figures(d, r, total), "wikipedia_url": WIKI + page})
        n += 1
    write("senate_past_results.csv", fields, rows)
    print(f"senate: +{n} rows")

if __name__ == "__main__":
    merge_house(); merge_president(); merge_governor(); merge_senate()
