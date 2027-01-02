"""Phase 5, first part: statewide and presidential votes by congressional district.

Reads the site's by-district files as they stand and writes

  district/{year}.parquet        race_id, round, place_id, map, candidate_id, candidate, party, slot, votes, estimated, source
  district/carried/{family}.csv  store, race_id, round, place_id, map, field, on_file, from_rows (one file per file family)
  district/files.csv             store, file, year, rows, districts

One row is one side's votes (D, R, other) of one race in one district on one map, from one file:
`source` is the store (the file family) the figure came from, so the same race and district can be
on file several times and the copies compared. `map` is the first election year the district's
lines were used (places/districts.csv). A percentage, margin or other column of a file is not stored
when the votes give it back at the file's own precision; when they do not, or the column is not a
figure of the votes (a method, an estimate share), it is a carried figure. Each file is then rebuilt
from the rows and the carried figures and compared with the file, value for value.

Stores (the file each one reads is in STORES):
  house_statewide       president, Senate, governor by district, each year on that year's lines
  pres_2026_lines       president 2016, 2020, 2024 on the 2026 lines
  statewide_offices     the down-ballot statewide offices by district
  gov_senate_2026       governor and Senate 2026 by district
  pres_by_vintage       president on each House map (a file built from the others; kept to compare)
  downballot_{map}      The Downballot's president by district tables (D and R votes, no total)
  pres_old_lines        president on older lines from precinct joins
  pres_2012_fl_2016     Florida, president 2012 on the 2016 lines
  leg_statewide_2026    2026 U.S. Senate and governor by legislative district on today's lines, summed from the 2026
                        precincts (data-entry/state-leg-statewide-2026/, scripts/buildStateLegStatewide2026.ts)
  leg_statewide_offices_2026  the tracked statewide offices of 2026 by legislative district, from the states' own
                        precinct rows (data-entry/state-leg-statewide-offices-2026/, scripts/statewide/build_leg_district_2026.py)
  leg_pres_own          president 2012, 2016 and 2020 by legislative district on that year's lines, summed from that year's
                        own precincts (scripts/build-state-leg-pres-own-precincts.py): ranked above the area overlay
  leg_pres2012_published  president 2012 by legislative district on the lines of 2012 to 2015, as Daily Kos Elections
                        published it (scripts/project2012/build-state-leg-ballot-2012-2015.py): below the own precincts,
                        above the area overlay
"""
import collections
import csv
import os
import re

import pyarrow as pa
import pyarrow.parquet as pq

import county as C
import ids

DISTRICT_COLS = ["race_id", "round", "place_id", "map", "candidate_id", "candidate", "party", "slot", "votes", "estimated", "source"]
CARRIED_COLS = ["store", "race_id", "round", "place_id", "map", "field", "on_file", "from_rows"]
FILE_COLS = ["store", "file", "year", "rows", "districts"]
OFFICE = {"President": "president", "Senate": "senate", "Governor": "governor"}


def _num(v):
    v = str(v).replace(",", "").replace("%", "").strip()
    return None if v == "" else float(v)


def _int(v):
    n = _num(v)
    return None if n is None else int(round(n))


def _letters(district_id):
    """A district id with "and", "&" and punctuation left out of the name: MA-state_senate-Bristol_&_Norfolk and ...Bristol_and_Norfolk are one."""
    st, office, name = district_id.split("-", 2)
    return f"{st}-{office}-" + re.sub(r"[^a-z0-9]", "", re.sub(r"\band\b|&", "", name.replace("_", " ").lower()))


# One district under two names that letters alone do not join: the state's "First Plymouth & Bristol" is the
# legislative results' "plymouthbristol-1" (the same pair lib/stateLegDistrictKey.ts joins for the pages).
SAME_DISTRICT = {
    "MA-state_senate-firstplymouthbristol": "MA-state_senate-plymouthbristol1",
    "MA-state_senate-secondplymouthbristol": "MA-state_senate-plymouthbristol2",
    "VT-state_senate-grandislechittenden": "VT-state_senate-grandisle",  # the 2012 map's Grand Isle district reached into Chittenden County
}


class Maps:
    """places/districts.csv: the map a district's lines belong to in a given election year."""

    def __init__(self, district_rows):
        self.by = collections.defaultdict(list)
        self.chamber = collections.defaultdict(set)
        self.spelt = {}  # a legislative district's id by its letters and digits alone, where that names one district
        for r in district_rows:
            self.by[r["district_id"]].append((int(r["first_year"]), int(r["last_year"] or 9999), r["map"]))
            if r["office"] != "house":
                k = _letters(r["district_id"])
                self.spelt[k] = r["district_id"] if self.spelt.get(k, r["district_id"]) == r["district_id"] else None
            self.chamber[(r["state"], r["office"])].add(int(r["map"]))
        self.spelt = {k: v for k, v in self.spelt.items() if v}

    def latest(self, st, office):
        return str(max(self.chamber[(st, office)])) if self.chamber.get((st, office)) else ""

    def chamber_at(self, st, office, year):
        hit = [m for m in self.chamber.get((st, office), ()) if m <= year]
        return str(max(hit)) if hit else ""

    def at(self, district, year):
        # the lines in use that year: the latest map first used by then (an odd-year election uses the map before it)
        hit = sorted((a, m) for a, b, m in self.by.get(district, []) if a <= year)
        return hit[-1][1] if hit else ""


FIPS_STATE = {}   # '39' -> 'OH', filled from places/counties.csv by districts()
STATE_FIPS = {}


def set_states(county_rows):
    for c in county_rows:
        FIPS_STATE[c["county_id"][:2]] = c["state"]
        STATE_FIPS[c["state"]] = c["county_id"][:2]


def _cd_from_id(district_id):
    """'3915' -> ('OH', 15): state code and district number of the site's numeric district id."""
    n = int(district_id)
    return FIPS_STATE.get(f"{n // 100:02d}"), n % 100


def _race(R, x):
    """The race a file row belongs to. A file's 'special' may be the standard's recall (Wisconsin governor 2012)."""
    if x.get("race_id"):
        return x["race_id"]
    if "office" not in x:
        return None
    rid = C._race_for(R, x["year"], x["st"], x["office"], x["special"])
    if not rid and x["year"] == 2008 and x["office"] == "president":
        return f"2008-{x['st']}-president"  # the site holds no 2008 race lines (the county rows have the same exception)
    if not rid and x.get("either"):  # the state's only Senate race that year is a special: the precinct file holds it as the Senate race
        rid = C._race_for(R, x["year"], x["st"], x["office"], True)
    if not rid and x["special"]:
        base = f"{x['year']}-{x['st']}-{x['office']}"
        rid = next((base + e for e in ("-recall",) if base + e in R.race), None)
    return rid


def _place_map(x, maps):
    """The district a file row is for and the map it is drawn on. A by-era file names a boundary-file vintage
    ("2020" = the lines in use at the 2020 election) or "current": the latest map first used by that year."""
    office = x.get("place_office", "house")
    place = ids.district_id(x["st"], office, x["num"])
    if office != "house" and place not in maps.by:
        # the same district under the list's spelling: the file writes "&" where the list has "and" (Massachusetts).
        # The file's own key is then carried (field "key"), so the file is still given back as written.
        # or hyphens where the file has commas ("Barnstable-Dukes-Nantucket").
        letters = _letters(place)
        place = maps.spelt.get(SAME_DISTRICT.get(letters, letters), place)
    if x["map_year"] == "current":
        return place, maps.latest(x["st"], office)
    if office != "house":  # a chamber's map by its first year: a seat with a staggered term first votes on it later
        return place, maps.chamber_at(x["st"], office, int(x["map_year"]))
    return place, maps.at(place, int(x["map_year"]))


def _leg_json(root, folder):
    import glob
    import json
    for path in sorted(glob.glob(os.path.join(root, folder, "*.json"))):
        name = os.path.basename(path)[:-5]
        if "." in name:
            continue  # {ST}.counties.json: county pieces, not district figures
        yield name, os.path.relpath(path, root), json.load(open(path))


CHAMBER = {"house": "state_house", "senate": "state_senate"}
LEG_EXTRA = ["demPct", "repPct", "margin", "othVotes"]


def _leg_record(store, rel, st, chamber, key, era, year, v, more=None):
    row = {k: ("" if v.get(k) is None else v.get(k)) for k in LEG_EXTRA}
    row["rep_pct"], row["dem_pct"] = row["repPct"], row["demPct"]
    extra = [k for k in LEG_EXTRA if k in v]
    for k, val in (more or {}).items():
        row[k] = val
        extra.append(k)
    return dict(store=store, file=rel, year=int(year), st=st, num=key, map_year=era, office="president", special=False, runoff=False, place_office=CHAMBER[chamber],
                d=v.get("demVotes"), r=v.get("repVotes"), t=v.get("totalVotes"), row=row, label="President", extra=extra)


# How each file family prints a figure of the votes: column -> (rule, decimals). Trailing zeros are not printed
# (44.90 is 44.9, 45.0 is 45). Rounding is half up on the number as stored, which is what JavaScript's toFixed does,
# so the site's loader (lib/standard/districtFiles.ts) prints the same text. A figure on file that is not this text is carried.
PCT1 = {"dem_pct": ("dem_share", 1), "rep_pct": ("rep_share", 1)}
PCT2 = {"dem_pct": ("dem_share", 2), "rep_pct": ("rep_share", 2)}
LEG = {"demPct": ("dem_share", 1), "repPct": ("rep_share", 1), "margin": ("rep_minus_dem_printed", 1), "othVotes": ("other_votes", 0)}
FORMATS = {
    "house_statewide": {**PCT1, "margin": ("rep_minus_dem_printed", 2), "vote_margin": ("rep_minus_dem_votes", 0)},
    "pres_by_vintage": {**PCT2, "margin": ("rep_minus_dem_share", 2)},
    "statewide_offices": {**PCT2, "margin": ("dem_minus_rep_share", 2)},
    "gov_senate_2026": {**PCT2, "margin": ("dem_minus_rep_share", 2)},
    "pres_old_lines": {"margin": ("rep_minus_dem_share", 2)},
    "downballot": {"margin": ("rep_minus_dem_printed", 2)},
    "pres_2012_fl_2016": {"margin": ("rep_minus_dem_printed", 2)},
    "leg_statewide_2026": {},
    "leg_statewide_offices_2026": {},
    "leg_pres2024": LEG, "leg_pres_era": LEG, "leg_pres2012_era": LEG, "leg_pres_redraw_extra": LEG, "leg_pres_own": LEG, "leg_pres2012_published": LEG,
}
FORMAT_COLS = ["family", "column", "rule", "decimals"]


def family(store):
    return next((f for f in sorted(FORMATS, key=len, reverse=True) if store == f or store.startswith(f + "_")), store)


def read_carried(folder):
    """Every carried figure of district/carried/: one file per family, so a page opens only its own."""
    for f in sorted(os.listdir(os.path.join(folder, "carried"))):
        with open(os.path.join(folder, "carried", f), newline="") as fh:
            yield from csv.DictReader(fh)


def _fixed(value, dec):
    from decimal import ROUND_HALF_UP, Decimal
    text = format(Decimal(value).quantize(Decimal(1).scaleb(-dec), rounding=ROUND_HALF_UP), "f")
    if "." in text:
        text = text.rstrip("0").rstrip(".")
    return "0" if text in ("-0", "") else text


def printed(store, col, row, d, r, t):
    """The text a file of this family prints for a column, from the votes (and, for a margin of printed shares, the row's own shares)."""
    rule = FORMATS.get(family(store), {}).get(col)
    if not rule or d is None or r is None:
        return None
    kind, dec = rule
    if kind in ("dem_share", "rep_share", "rep_minus_dem_share", "dem_minus_rep_share"):
        if not t:
            return None
        v = {"dem_share": 100 * d / t, "rep_share": 100 * r / t, "rep_minus_dem_share": 100 * r / t - 100 * d / t, "dem_minus_rep_share": 100 * d / t - 100 * r / t}[kind]
    elif kind == "rep_minus_dem_printed":
        a, b = _num(row.get("rep_pct", row.get("repPct", ""))), _num(row.get("dem_pct", row.get("demPct", "")))
        if a is None or b is None:
            return None
        v = a - b
    elif kind == "rep_minus_dem_votes":
        v = r - d
    elif kind == "other_votes":
        if t is None:
            return None
        v = t - d - r
    return _fixed(v, dec)


def _implied(x, col, d, r, t):
    """Does the file's value for this column follow from the rows (votes, district, map)? If not it is carried."""
    on_file = x["row"].get(col, "")
    text = printed(x["store"], col, x["row"], d, r, t)
    if text is not None:
        if isinstance(on_file, str):
            return on_file.strip().replace(",", "") == text
        return float(text) == on_file
    if col in ("district_name", "code"):
        return on_file == f"{x['st']}-{x['num']:02d}"
    if col == "district_id":
        return str(on_file).lstrip("0") == f"{int(STATE_FIPS[x['st']])}{x['num']:02d}"
    if col in ("boundary_year", "map"):  # the file's own name for the lines: the standard's map, or the year in the store's name
        return str(on_file) == str(x["m"]) or x["store"].endswith("_" + str(on_file))
    if col == "race":
        return on_file == race_label(x["rid"], x["rnd"])
    if col == "race_id":
        return on_file == x.get("old_race")  # the file's race key leads to the race through race_aliases.csv
    return col in ("state_name", "estimated")  # the state's name is in codes.csv; the flag is the rows' estimated column


def race_label(rid, rnd):
    """house_statewide_results.csv's name for a race: 'Senate', 'Governor Special', 'Senate Special (Runoff)'."""
    _, _, office, *kind = rid.split("-")
    return office.capitalize() + (" Special" if kind and kind[-1] in ("special", "recall") else "") + (" (Runoff)" if rnd == "runoff" else "")


def _read(root, rel):
    with open(os.path.join(root, rel), newline="", encoding="utf-8-sig") as f:
        return list(csv.DictReader(f))


def _records(root, alias):
    """Every file row as (store, file, key fields, votes, the file's other columns, what they should be)."""
    # president, Senate, governor on each year's own lines
    rel = "data-entry/house_statewide_results.csv"
    # how each 2012-2015 row was built, from the file beside it (year, state, race, district): carried with the row
    built = {(m["year"], m["state"], m["race"], m["district_id"]): m for m in _read(root, "data-entry/statewide_by_cd_2012_2015/methods.csv")}
    for r in _read(root, rel):
        st, num = r["state_abbr"], int(r["district_id"]) % 100
        label = r["race"]
        runoff = label.endswith("(Runoff)")
        special = "Special" in label
        how = built.pop((r["year"], st, label, r["district_id"]), None)
        if how:
            r = {**r, "method": how["method"], "est_pct": how["est_pct"], "method_source": how["source"]}
        yield dict(store="house_statewide", file=rel, year=int(r["year"]), st=st, num=num, map_year=int(r["year"]), office=OFFICE[label.split(" ")[0]], special=special, runoff=runoff,
                   d=_int(r["dem_votes"]), r=_int(r["rep_votes"]), t=_int(r["total_votes"]), row=r, label=label,
                   extra=["race", "dem_pct", "rep_pct", "margin", "vote_margin", "district_name", "district_id", "state_name"] + (["method", "est_pct", "method_source"] if how else []))
    for k in built:
        yield dict(store="house_statewide", file="data-entry/statewide_by_cd_2012_2015/methods.csv", year=int(k[0]), st=k[1], num=0, map_year=int(k[0]), race_id=None, runoff=False, d=None, r=None, t=None, row={}, label=f"method row {k[2]} {k[3]}", extra=[])
    # president on the 2026 lines
    rel = "data-entry/house_pres_2026_dist.csv"
    for r in _read(root, rel):
        for yy in ("16", "20", "24"):
            d, rep, t = _int(r[f"pres{yy}_dem"]), _int(r[f"pres{yy}_rep"]), _int(r[f"pres{yy}_total"])
            yield dict(store="pres_2026_lines", file=rel, year=2000 + int(yy), st=r["state"], num=int(r["district_id"]) % 100, map_year=2026, office="president", special=False, runoff=False,
                       d=d, r=rep, t=t, row={"margin": r[f"margin_20{yy}"], "code": r["code"], "district_id": r["district_id"], "state_name": r["state_name"]},
                       extra=["margin", "code", "district_id", "state_name"], label="President")
    # the down-ballot statewide offices, and governor and Senate 2026
    for store, rel, kind in (("statewide_offices", "data-entry/statewide/statewide_district_results.csv", "statewide race id"), ("gov_senate_2026", "data-entry/statewide/gov_senate_district_results_2026.csv", None)):
        for r in _read(root, rel):
            st, num = r["state"], int(r["district_id"]) % 100
            rid = next((a[r["race_id"]] for k, a in alias.items() if (kind is None or k == kind) and r["race_id"] in a), None)
            mm = re.fullmatch(r"(governor|senate)(-special)?-([A-Z]{2})-(\d{4})", r["race_id"])
            if not rid and mm:  # written office-state-year here, office-state-year-special elsewhere
                rid = f"{mm.group(4)}-{mm.group(3)}-{mm.group(1)}" + ("-special" if mm.group(2) else "")
            yield dict(store=store, file=rel, year=int(r["year"]), st=st, num=num, map_year=int(r["year"]), race_id=rid, old_race=r["race_id"], runoff=False,
                       d=_int(r["dem_votes"]), r=_int(r["rep_votes"]), t=_int(r["total_votes"]), row=r, label=r["race_id"],
                       extra=["dem_pct", "rep_pct", "margin", "est_pct", "missing_pct", "method", "district_name", "district_id", "race_id"])
    # president on each House map (built from the files above and The Downballot's)
    rel = "data-entry/pres_by_boundary_vintage.csv"
    for r in _read(root, rel):
        st, num = _cd_from_id(r["district_id"])
        yield dict(store=f"pres_by_vintage_{r['boundary_year']}", file=rel, year=int(r["pres_year"]), st=st, num=num, map_year=int(r["boundary_year"]), office="president", special=False, runoff=False,
                   d=_int(r["dem_votes"]), r=_int(r["rep_votes"]), t=_int(r["total_votes"]), row=r, label="President",
                   extra=["dem_pct", "rep_pct", "margin", "source", "district_name", "boundary_year", "district_id"])
    # The Downballot: D and R votes and percentages of all votes; the total is not in the file
    for m in ("2012", "2016", "2018", "2020", "2024"):
        rel = f"data-entry/pres_by_cd_downballot/pres_by_cd_{m}_lines.csv"
        for r in _read(root, rel):
            st, num = r["district"].split("-")
            yield dict(store=f"downballot_{m}", file=rel, year=int(r["pres_year"]), st=st, num=int(num), map_year=int(r["map"]), office="president", special=False, runoff=False,
                       d=_int(r["dem_votes"]), r=_int(r["rep_votes"]), t=None, row=r, label="President", extra=["dem_pct", "rep_pct", "margin", "map"])
    rel = "data-entry/pres_on_old_lines_precinct.csv"
    for r in _read(root, rel):
        st, num = r["district_name"].split("-")
        yield dict(store="pres_old_lines", file=rel, year=int(r["pres_year"]), st=st, num=int(num), map_year=int(r["boundary_year"]), office="president", special=False, runoff=False,
                   d=_int(r["dem_votes"]), r=_int(r["rep_votes"]), t=_int(r["total_votes"]), row=r, label="President",
                   extra=["margin", "joined_share", "source", "boundary_year"])
    rel = "data-entry/pres_2012_fl_2016_lines.csv"
    for r in _read(root, rel):
        st, num = r["district"].split("-")
        yield dict(store="pres_2012_fl_2016", file=rel, year=int(r["pres_year"]), st=st, num=int(num), map_year=int(r["map"]), office="president", special=False, runoff=False,
                   d=_int(r["dem_votes"]), r=_int(r["rep_votes"]), t=None, row=r, label="President", extra=["dem_pct", "rep_pct", "margin", "map"])


def _leg_records(root, alias=None):
    """President by state-legislative district: the 2024 figures on today's lines, and 2012 to 2024 on each map (era)."""
    for st, rel, doc in _leg_json(root, "data-entry/state-leg-pres2024"):
        for chamber in ("house", "senate"):
            for key, v in (doc.get(chamber) or {}).items():
                yield _leg_record("leg_pres2024", rel, st, chamber, key, "current", 2024, v, {"estimated": True} if v.get("estimated") else None)
    for folder, name in (("data-entry/state-leg-pres-by-era", "leg_pres_era"), ("data-entry/state-leg-pres-redraw-extra", "leg_pres_redraw_extra"),
                         ("data-entry/state-leg-pres-own-precincts", "leg_pres_own"),
                         ("data-entry/state-leg-pres-2012-published", "leg_pres2012_published")):  # 2012, 2016 and 2020 summed from that year's own precincts
        for st, rel, doc in _leg_json(root, folder):
            for chamber in ("house", "senate"):
                for era, dists in (doc.get(chamber) or {}).items():
                    for key, v in dists.items():
                        first = True
                        for year in sorted(k for k in v if k.isdigit()):
                            more = {k: v[k] for k in ("pop2020", "splitPct") if k in v} if first else None
                            first = False
                            if "splitPct" in v[year]:  # the own-precinct store: the year's own share of votes from precincts filed under two districts
                                more = {**(more or {}), "splitPct": v[year]["splitPct"]}
                            yield _leg_record(f"{name}_{era}", rel, st, chamber, key, era, year, v[year], more)
    # 2026 U.S. Senate and governor by legislative district on today's lines, summed from the 2026 precincts
    # (scripts/buildStateLegStatewide2026.ts writes down what lib/stateLegDistrictRows.ts gives the pages).
    for st, rel, doc in _leg_json(root, "data-entry/state-leg-statewide-2026"):
        for chamber in ("house", "senate"):
            for key, races in (doc.get(chamber) or {}).items():
                for name, v in races.items():
                    office = name.split("-")[0]
                    yield dict(store="leg_statewide_2026", file=rel, year=2026, st=st, num=key, map_year="current", office=office, special=name.endswith("-special"),
                               either=name == "senate", runoff=False, place_office=CHAMBER[chamber], d=v["demVotes"], r=v["repVotes"], t=v["totalVotes"], row={},
                               label=name, extra=[])
    # the tracked statewide offices of 2026 by legislative district, from the states' own precinct rows
    # (scripts/statewide/build_leg_district_2026.py). The file's race key is the statewide files' own.
    sw = (alias or {}).get("statewide race id") or {}
    for st, rel, doc in _leg_json(root, "data-entry/state-leg-statewide-offices-2026"):
        for chamber in ("house", "senate"):
            for key, races in (doc.get(chamber) or {}).items():
                for name, v in races.items():
                    yield dict(store="leg_statewide_offices_2026", file=rel, year=2026, st=st, num=key, map_year="current", race_id=sw.get(name), old_race=name,
                               runoff=False, place_office=CHAMBER[chamber], d=v["demVotes"], r=v["repVotes"], t=v["totalVotes"], row={}, label=name, extra=[])
    for st, rel, doc in _leg_json(root, "data-entry/state-leg-pres-2012-by-era"):
        for chamber in ("house", "senate"):
            for era, dists in (doc.get(chamber) or {}).items():
                for key, v in dists.items():
                    yield _leg_record(f"leg_pres2012_era_{era}", rel, st, chamber, key, era, 2012, v, {"splitPct": v["splitPct"]} if "splitPct" in v else None)


def districts(root, R, maps, alias):
    """Returns (rows, carried, files, problems, lists). rows are DISTRICT_COLS lists."""
    recs = list(_records(root, alias)) + list(_leg_records(root, alias))
    # the round a file's rows belong to: its label says runoff, or the round whose two side totals the state's rows are nearest
    sums = collections.Counter()
    for x in recs:
        x["rid"] = _race(R, x)
        if x["rid"] and not x["runoff"]:
            k = (x["store"], x["rid"], x["map_year"])
            sums[k + ("d",)] += x["d"] or 0
            sums[k + ("r",)] += x["r"] or 0
    rows, carried, problems = [], [], []
    lists = collections.defaultdict(list)
    files = collections.Counter()
    seen = set()
    for x in recs:
        store, rid = x["store"], x["rid"]
        if not rid:
            problems.append(f"{store}: {x['st']} {x['year']} {x['label']} is no race on the list")
            continue
        rnd = "runoff" if x["runoff"] else (R.closest_round(rid, sums[(store, rid, x["map_year"], "d")], sums[(store, rid, x["map_year"], "r")]) or "general")
        if rid in R.race and rnd not in R.rounds[rid]:
            lists["round"].append(f"{store}: {rid} has no {rnd} round")
        place, m = _place_map(x, maps)
        if not m:
            lists["place"].append(f"{store}: {place} in {x['map_year']}")
            m = str(x["map_year"])
        x["rnd"], x["m"] = rnd, m
        key = (store, rid, rnd, place, m)
        if key in seen:
            problems.append(f"{store}: two rows for {rid} {rnd} {place} map {m}")
            continue
        seen.add(key)
        d, r, t = x["d"], x["r"], x["t"]
        oth = None if t is None or d is None or r is None else t - d - r
        if t is not None and oth is None:
            carried.append([store, rid, rnd, place, m, "total_votes", t, ""])
        if oth is not None and oth < 0:
            carried.append([store, rid, rnd, place, m, "total_votes", t, d + r])
            oth = 0
        est = bool(x["row"].get("estimated"))
        for slot, votes in (("D", d), ("R", r), ("O", oth)):
            if votes is None:
                continue
            h = R.holder(rid, rnd, slot) if slot != "O" and rid in R.race else None
            rows.append([rid, rnd, place, m, h["candidate_id"] if h else "", h["candidate"] if h else (C.OTHER if slot == "O" else ""), h["party"] if h else slot, slot, votes, est, store])
        if "place_office" in x and place != ids.district_id(x["st"], x["place_office"], x["num"]):
            carried.append([store, rid, rnd, place, m, "key", x["num"], ""])
        for col in x["extra"]:
            if not _implied(x, col, d, r, t):
                text = printed(store, col, x["row"], d, r, t)
                carried.append([store, rid, rnd, place, m, col, x["row"].get(col, ""), "" if text is None else text])
        files[(store, x["file"], x["year"])] += 1
    file_rows = [[s, f, y, n, ""] for (s, f, y), n in sorted(files.items())]
    return rows, carried, file_rows, problems, lists


def first_round_districts(root, R, maps, alias):
    """The district rows of data/firstRoundResults.json: every candidate's first-count votes by congressional district,
    on the lines in use that year. Filed under the round the county rows of the same file are filed under."""
    import json
    rows, carried, problems = [], [], []
    data = json.load(open(os.path.join(root, "data", "firstRoundResults.json"), encoding="utf-8"))
    for key, fr in data.items():
        if not fr.get("districts"):
            continue
        rid = alias.get(key)
        if not rid:
            problems.append(f"first round {key}: no race")
            continue
        names = [c["name"] for c in fr["candidates"]]
        fits = [rnd for rnd, ts in R.rounds[rid].items() if set(names) <= {t["name_as_filed"] for t in ts}]
        fits.sort(key=lambda rnd: rnd == R.race[rid]["deciding_round"])
        label = fr.get("label", "").lower()
        rnd = fits[0] if fits else ("primary" if "primary" in label else "rcv_first" if fr.get("mode") or "choice" in label else "general")
        by_name = {t["name_as_filed"]: t for t in R.rounds[rid][rnd]} if fits else {}
        if fr.get("districtNote"):
            carried.append(["first_rounds", rid, rnd, "", "", "districtNote", fr["districtNote"], ""])
        for dist in fr["districts"]:
            place = ids.district_id(fr["state"], "house", dist["district"])
            m = maps.at(place, int(fr["year"])) or str(fr["year"])
            for cand, v in zip(fr["candidates"], dist["votes"]):
                t = by_name.get(cand["name"])
                party = t["party"] if t else (cand["party"] if cand["party"] in "DRLGI" else "O")
                rows.append([rid, rnd, place, m, t["candidate_id"] if t else "", t["candidate"] if t else cand["name"], party, t["slot"] if t else (party if party in "DR" else "O"), v, bool(dist.get("est")), "first_rounds"])
            rest = dist["total"] - sum(dist["votes"])
            if rest > 0:
                rows.append([rid, rnd, place, m, "", C.OTHER, "O", "O", rest, bool(dist.get("est")), "first_rounds"])
            elif rest < 0:
                problems.append(f"first round {key} {place}: candidates exceed the district total by {-rest}")
            if "est" in dist:
                carried.append(["first_rounds", rid, rnd, place, m, "est", dist["est"], ""])
    return rows, carried, problems


def first_round_roundtrip(root, stage, R, maps, alias):
    """The file's district rows again from the staged rows: each candidate's votes, the total, the estimate share, the note."""
    import json
    got = collections.defaultdict(dict)
    folder = os.path.join(stage, "district")
    for f in sorted(os.listdir(folder)):
        if f.endswith(".parquet"):
            for row in pq.read_table(os.path.join(folder, f), filters=[("source", "=", "first_rounds")]).to_pylist():
                got[(row["race_id"], row["place_id"])][row["candidate"]] = row["votes"]
    kept = {}
    for c in read_carried(folder):
        if c["store"] == "first_rounds":
            kept[(c["race_id"], c["place_id"], c["field"])] = c["on_file"]
    data = json.load(open(os.path.join(root, "data", "firstRoundResults.json"), encoding="utf-8"))
    n, diffs = 0, []
    for key, fr in data.items():
        if not fr.get("districts"):
            continue
        rid = alias.get(key)
        std_name = {}
        for ts in R.rounds[rid].values():
            for t in ts:
                std_name[t["name_as_filed"]] = t["candidate"]
        if kept.get((rid, "", "districtNote"), "") != fr.get("districtNote", ""):
            diffs.append(f"{key}: district note")
        for dist in fr["districts"]:
            place = ids.district_id(fr["state"], "house", dist["district"])
            mine = got.get((rid, place), {})
            n += 1
            votes = [mine.get(std_name.get(c["name"], c["name"])) for c in fr["candidates"]]
            total = sum(mine.values())
            if votes != dist["votes"] or total != dist["total"] or str(dist.get("est", "")) != kept.get((rid, place, "est"), ""):
                diffs.append(f"{key} {place}: file {dist['votes']} {dist['total']}, rows {votes} {total}")
    return n, diffs


CHOICE_COLS = ["race_id", "round", "place_id", "map", "chosen", "others", "votes_differ", "margin_gap"]
STORE_COLS = ["family", "rank", "role", "why"]


def _margin(d, r):
    return (r - d) / (r + d) * 100 if r + d else None


def choose(rows, store_rows):
    """One figure per district (stage 4, 2026-12-25). A cell is a race, round, district and map; where several
    stores hold it, the store whose family ranks first in data/edits/district_stores.csv is the chosen figure
    and the others stay as copies to compare. Two stores of one family: the first by name.
    Returns (choice rows for the cells several stores hold, {(race, round, place, map): chosen store} for every
    cell, families with no rank, rank lines that name no family held, ranks used twice, cells whose chosen figure
    and another copy differ by half a point of two-party margin or more, cells where two stores of one family differ)."""
    rank = {r["family"]: int(r["rank"]) for r in store_rows}
    twice = sorted(f"rank {k}: {n} families" for k, n in collections.Counter(rank.values()).items() if n > 1)
    cells = collections.defaultdict(dict)
    for r in rows:
        if r[7] in ("D", "R"):
            v = cells[(r[0], r[1], r[2], r[3])].setdefault(r[10], [0, 0])
            v[0 if r[7] == "D" else 1] += r[8]
    held = {family(s) for c in cells.values() for s in c}
    unranked = sorted(held - set(rank))
    unused = sorted(set(rank) - held)
    role = {r["family"]: r["role"] for r in store_rows}
    out, chosen, far, inside = [], {}, [], []
    for key in sorted(cells):
        stores = cells[key]
        order = sorted(stores, key=lambda s: (rank.get(family(s), 10 ** 6), s))
        first = order[0]
        chosen[key] = first
        if len(order) == 1:
            continue
        d, r = stores[first]
        m = _margin(d, r)
        gap, differ, apart = 0.0, False, []
        for s in order[1:]:
            d2, r2 = stores[s]
            if (d2, r2) != (d, r):
                differ = True
                m2 = _margin(d2, r2)
                if m is not None and m2 is not None:
                    gap = max(gap, abs(m2 - m))
                    if abs(m2 - m) >= 0.5 and role.get(family(s)) != "copy":  # a copy is read through the chosen figure
                        apart.append(s)
        lead = {}
        for s in order:  # two files of one store (the vintage files, The Downballot's files) should hold the same votes
            a = lead.setdefault(family(s), s)
            if stores[s] != stores[a]:
                inside.append(f"{key[0]} {key[2]} map {key[3]}: {a} {stores[a][0]:,} / {stores[a][1]:,}, {s} {stores[s][0]:,} / {stores[s][1]:,}")
        out.append([*key, first, ";".join(order[1:]), 1 if differ else "", f"{gap:.2f}" if differ else ""])
        if apart:
            far.append(f"{key[0]} {key[2]} map {key[3]}: {first} against {', '.join(apart)}, {gap:.1f} points")
    return out, chosen, unranked, unused, twice, far, inside


def state_sums(rows, chosen, totals, families):
    """A store's districts of one race on one map against the race's own Democratic and Republican votes: the
    races whose districts miss either by 0.1% or more. Only stores that hold the figure (`families`), and only
    where the store holds every district it has for that race as the chosen one."""
    sums, places = collections.defaultdict(lambda: [0, 0]), collections.defaultdict(set)
    for r in rows:
        if r[7] in ("D", "R") and family(r[10]) in families and chosen.get((r[0], r[1], r[2], r[3])) == r[10]:
            sums[(r[10], r[0], r[1], r[3])][0 if r[7] == "D" else 1] += r[8]
            places[(r[10], r[0], r[1], r[3])].add(r[2])
    out = []
    for (store, rid, rnd, m), (d, r) in sorted(sums.items()):
        t = totals.get((rid, rnd))
        if not t or not t[0] or not t[1]:
            continue
        if abs(d - t[0]) / t[0] >= 0.001 or abs(r - t[1]) / t[1] >= 0.001:
            out.append(f"{rid} {rnd} map {m} ({store}): districts {d:,} / {r:,}, race {t[0]:,} / {t[1]:,} (D {d - t[0]:+,}, R {r - t[1]:+,})")
    return out


BASE_PRECINCT_YEAR = 2024  # the year whose precincts are the base lines: a precinct sum by district is exact only here


def precinct_sums(folders, rows, chosen, year=BASE_PRECINCT_YEAR):
    """The chosen by-district figures of `year` against the sum of our precincts (stage 4): president, Senate and
    governor by congressional district. A precinct goes to the district its file names for that year; a precinct
    whose U.S. House votes are filed in pieces under several districts is divided in proportion to those pieces.
    Returns (districts whose sum is off by half a point of two-party margin or 2% of the votes, states with
    districts that have no sum, the number of districts compared). `folders`: where the precinct tables are,
    the build's own first."""
    import pandas as pd

    def path(rel):
        return next((p for p in (os.path.join(f, rel) for f in folders) if os.path.exists(p)), None)
    figure = {}
    for r in rows:
        if r[0][:4] == str(year) and r[1] == "general" and r[7] in ("D", "R") and "-house-" in r[2] and r[0].split("-")[2] in ("president", "senate", "governor") \
                and len(r[0].split("-")) == 3 and chosen.get((r[0], r[1], r[2], r[3])) == r[10]:
            figure.setdefault((r[0], r[2]), {}).setdefault(r[3], [0, 0])[0 if r[7] == "D" else 1] += r[8]
    in_use = {}  # the map in use that year: the latest one not after it
    for k, by_map in figure.items():
        maps_then = [m for m in by_map if m and m <= str(year)]
        if maps_then:
            in_use[k] = by_map[max(maps_then)]
    figure = in_use
    states = sorted({k[0].split("-")[1] for k in figure})
    sums = {}
    for st in states:
        conv, years = path(f"precinct_converted/{year}/{st}.parquet"), path(f"places/precinct_years/{year}/{st}.parquet")
        if not conv:
            continue
        c = pd.read_parquet(conv, columns=["race_id", "round", "place_id", "slot", "votes"])
        c = c[(c["round"].astype(str) == "general") & c.slot.astype(str).isin(["D", "R"])]
        c = c.assign(race_id=c.race_id.astype(str), slot=c.slot.astype(str))
        py = pd.read_parquet(years) if years else pd.DataFrame({"precinct_id": [], "office": [], "district": []})
        label = py[py.office.astype(str) == "USH"].set_index("precinct_id").district.astype(str)
        label = label[label != ""]
        share = None
        sp = path(f"precinct_splits/{year}/{st}.parquet")
        if sp:
            s = pd.read_parquet(sp, columns=["race_id", "place_id", "district", "votes"])
            s = s[s.race_id.astype(str).str.startswith(f"{year}-{st}-house-")]
            if len(s):
                w = s.assign(district=s.district.astype(str)).groupby(["place_id", "district"], observed=True).votes.sum().reset_index()
                w = w[w.votes > 0]
                w["share"] = w.votes / w.groupby("place_id").votes.transform("sum")
                share = w
        for office in ("president", "senate", "governor"):
            rid = f"{year}-{st}-{office}"
            p = c[c.race_id == rid]
            if p.empty:
                continue
            pv = p.pivot_table(index="place_id", columns="slot", values="votes", aggfunc="sum").reindex(columns=["D", "R"]).fillna(0)
            only = {k[1] for k in figure if k[0] == rid}
            if len(only) == 1:  # a state with one district: every precinct is in it
                sums[(rid, only.pop())] = (float(pv.D.sum()), float(pv.R.sum()))
                continue
            parts = []
            rest = pv.join(label.rename("district"), how="inner")
            if share is not None:
                m = pv.reset_index().merge(share, on="place_id")
                m["D"] *= m.share
                m["R"] *= m.share
                parts.append(m[["district", "D", "R"]])
                rest = rest[~rest.index.isin(share.place_id)]
            parts.append(rest[["district", "D", "R"]])
            for dist, v in pd.concat(parts).groupby("district", observed=True)[["D", "R"]].sum().iterrows():
                if dist.isdigit():
                    sums[(rid, f"{st}-house-{int(dist) or 1}")] = (float(v.D), float(v.R))
    off, none, compared = [], collections.Counter(), 0
    for (rid, place), (d, r) in sorted(figure.items()):
        if (rid, place) not in sums:
            none[rid] += 1
            continue
        compared += 1
        d2, r2 = sums[(rid, place)]
        m, m2 = _margin(d, r), _margin(d2, r2)
        gap = abs(m - m2) if m is not None and m2 is not None else 0.0
        size = abs((d2 + r2) / (d + r) - 1) if d + r else 0.0
        if gap >= 0.5 or size > 0.02:
            off.append(f"{rid} {place}: figure {d:,} / {r:,}, precincts {round(d2):,} / {round(r2):,} ({gap:.1f} points, votes {size * 100:.1f}% apart)")
    return off, [f"{rid}: {n} districts" for rid, n in sorted(none.items())], compared


def write_parquet(path, rows):
    cols = list(zip(*rows)) if rows else [[] for _ in DISTRICT_COLS]
    os.makedirs(os.path.dirname(path), exist_ok=True)

    def dic(a):
        return pa.array(a, pa.string()).dictionary_encode()
    t = pa.table({"race_id": dic(cols[0]), "round": dic(cols[1]), "place_id": dic(cols[2]), "map": dic(cols[3]), "candidate_id": dic(cols[4]), "candidate": dic(cols[5]),
                  "party": dic(cols[6]), "slot": dic(cols[7]), "votes": pa.array(cols[8], pa.int32()), "estimated": pa.array(cols[9], pa.bool_()), "source": dic(cols[10])})
    pq.write_table(t, path, compression="zstd", compression_level=9, use_dictionary=True, write_statistics=False)


def roundtrip(root, stage, R, maps, alias):
    """Every file row again from the staged tables: votes exactly, every other column from the votes or the carried figures."""
    votes = {}
    folder = os.path.join(stage, "district")
    for f in sorted(os.listdir(folder)):
        if f.endswith(".parquet"):
            for row in pq.read_table(os.path.join(folder, f)).to_pylist():
                votes[(row["source"], row["race_id"], row["round"], row["place_id"], row["map"], row["slot"])] = row["votes"]
    kept = {}
    for c in read_carried(folder):
        kept[(c["store"], c["race_id"], c["round"], c["place_id"], c["map"], c["field"])] = c["on_file"]
    recs = list(_records(root, alias)) + list(_leg_records(root, alias))
    sums = collections.Counter()
    for x in recs:
        x["rid"] = _race(R, x)
        if x["rid"] and not x["runoff"]:
            k = (x["store"], x["rid"], x["map_year"])
            sums[k + ("d",)] += x["d"] or 0
            sums[k + ("r",)] += x["r"] or 0
    n, diffs = 0, []
    for x in recs:
        store, rid = x["store"], x["rid"]
        rnd = "runoff" if x["runoff"] else (R.closest_round(rid, sums[(store, rid, x["map_year"], "d")], sums[(store, rid, x["map_year"], "r")]) or "general")
        place, m = _place_map(x, maps)
        m = m or str(x["map_year"])
        x["rnd"], x["m"] = rnd, m
        k = (store, rid, rnd, place, m)
        d, r, o = (votes.get(k + (s,)) for s in "DRO")
        t = kept.get(k + ("total_votes",))
        t = _int(t) if t is not None else (None if o is None or d is None or r is None else d + r + o)
        n += 1
        if (d, r, t) != (x["d"], x["r"], x["t"]):
            diffs.append(f"{store} {rid} {place} map {m}: file {x['d']}/{x['r']}/{x['t']}, tables {d}/{r}/{t}")
            continue
        if "place_office" in x and place != ids.district_id(x["st"], x["place_office"], x["num"]) and kept.get(k + ("key",)) != str(x["num"]):
            diffs.append(f"{store} {rid} {place}: the file's key {x['num']!r} is not carried")
        for col in x["extra"]:
            on_file = x["row"].get(col, "")
            if k + (col,) in kept:
                if kept[k + (col,)] != str(on_file):
                    diffs.append(f"{store} {rid} {place} {col}: file {on_file!r}, carried {kept[k + (col,)]!r}")
            elif not _implied(x, col, d, r, t):
                diffs.append(f"{store} {rid} {place} {col}: file {on_file!r} is neither carried nor given by the rows")
    return n, diffs
