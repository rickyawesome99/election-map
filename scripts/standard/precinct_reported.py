"""Phase 4, second part: precinct votes as reported, on each year's own precincts.

Reads the precinct pipeline's ten-column tables (data-entry/precincts/raw/medsl/{year}/by_state/
{ST}[.official|.oe|.heda].parquet: one line per precinct, office, candidate and way of voting, as each
source reports it) and writes them with the standard's keys added. Nothing is summed, dropped or renamed:

  places/precincts_reported/{year}/{ST}.parquet  reported_id, county_id, jurisdiction, name
  precinct/{year}/{ST}.parquet                   race_id, round, place_id, candidate_id, candidate, party, party_label,
                                                 slot, votes, mode, writein, district, source, side, counted
  precinct/files.csv                             year, state, source, file, rows, precincts, votes

`place_id` is the reported precinct's id: year, county and the source's own jurisdiction and precinct
names (`2020-42049-LAWRENCE_PARK_D_1~1030`). `source` is the table the line came from (`table`, `official`,
`oe`, `heda`): a state and year can have several, and a precinct two sources report has one id.
`candidate` and `party_label` are as written; `party` is the standard code where the label is one of the
plain spellings, else O. `candidate_id` is left empty until names are resolved against each race.

Two columns say how a line counts (added 2027-01-01; `counted_lines`); the lines themselves stay as reported:
  side     D, R, O or W: the party of the race's candidate the line names (New York's fusion lines, Minnesota's DFL,
           a label the party code does not know), else the party code; W for write-in and scatter lines.
  counted  the line is part of the race's precinct figure. Not counted: under and over votes and ballots-cast lines;
           a place named as a total (COUNTY_TOTAL, BURLINGTON_TOTALS), or holding exactly the sum of its county's other
           places in the race, candidate by candidate (New York's CITY_OF_YONKERS_NY); write-in and scatter lines where the race's certified total
           is nearer without them; a by-mode line where its source has a TOTAL
           line for the same precinct and candidate; a source other than the race's chosen one. The chosen source is
           the one whose D and R come nearest the certified D and R of the race's November count; where it is more
           than 1% away, another source's lines in counties it lacks are added when that brings the race nearer.
The tables cover the district offices in every year and every office where no precinct shapes exist; votes
that reached the site as columns on a shapefile (most statewide offices, 2012 to 2020) are not in them.
"""
import collections
import glob
import os
import unicodedata
import re

import numpy as np
import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq

import precinct as P

# under and over votes, ballots cast, and scatter lines (as scripts/precincts/build_results_medsl.py reads them)
META = re.compile(r"^(UNDER ?VOTES?|OVER ?VOTES?|OVER|UNDER|BLANKS?(?:[ /-].*)?|PUBLIC COUNTER|REGISTERED VOTERS.*|.*BALLOTS( CAST)?|TOTAL( VOTES)?( CAST)?|VOTES CAST|CAST VOTES|TOTAL TURNOUT|CONTEST TOTALS|ELIGIBLE)$")
SCATTER = re.compile(r"^(ALL OTHERS?|SCATTER.*|WRITE[- ]?INS?.*|\[WRITE-IN\]|NONE OF THESE CANDIDATES|OTHERS?|MISC.*|UNQUALIFIED WRITE.*|UNRESOLVED WRITE.*)$")
PLACE_TOTAL = r"(?:^|_)(?:COUNTY_?)?TOTALS?$|^COUNTY_?TOTAL|^GRAND_?TOTAL"


def _fold(s):
    return "".join(c for c in unicodedata.normalize("NFKD", str(s)) if not unicodedata.combining(c)).upper().strip()


def counted_lines(df, R):
    """side, counted and clean for one state and year's lines (columns race_id, reported_id, candidate, candidate_id,
    party_code, writein, mode, source, county). R: the standard's races (county.Races). clean: a vote line
    of its table (no under or over votes, total or subtotal place, or by-mode line beside a total), whichever source the
    race's count takes. Returns (side, counted, clean, off):
    off lists the races whose counted D and R are more than 1% from the certified D and R."""
    names = df["candidate"].map(_fold)
    meta = names.map(lambda c: bool(META.match(c))).to_numpy()
    scatter = names.map(lambda c: bool(SCATTER.match(c))).to_numpy()
    party_of = {}
    cert = {}
    for rid in df["race_id"].unique():
        rounds = R.rounds.get(rid, {})
        rows = rounds.get("general") or rounds.get("primary") or rounds.get("rcv_first") or next(iter(rounds.values()), [])
        # a candidate's side is their party (D, R, else O): an independent standing in a D or R slot (Alaska 2026's
        # Bill Hill) is other here, the models' convention; only /results' county swing columns read them as D
        party_of[rid] = {t["candidate_id"]: (t["party"] if t["party"] in ("D", "R") else "O") for rows_ in rounds.values() for t in rows_ if t["candidate_id"]}
        cert[rid] = (sum(int(t["votes"] or 0) for t in rows if t["party"] == "D"), sum(int(t["votes"] or 0) for t in rows if t["party"] == "R"),
                     sum(int(t["votes"] or 0) for t in rows))
    cp = np.array([party_of.get(r, {}).get(c, "") if c else "" for r, c in zip(df["race_id"], df["candidate_id"])], dtype=object)
    side = np.where(cp != "", cp, np.where(df["party_code"].isin(["D", "R"]), df["party_code"], "O"))
    side = np.where(df["writein"].astype(bool).to_numpy() | scatter, "W", side).astype(object)
    place_name = df["reported_id"].str.split("~").str[-1].str.split("-").str[-1]
    counted = ~meta & ~place_name.str.contains(PLACE_TOTAL, regex=True).to_numpy()
    total = (df["mode"].str.upper().str.strip() == "TOTAL").to_numpy()
    has_total = pd.Series(total, index=df.index).groupby([df["race_id"], df["source"], df["reported_id"], df["candidate"]]).transform("any").to_numpy()
    counted &= ~has_total | total
    # a line of a districted office with no district (Arizona 2016's table beside the official file): no seat to place it in
    # (a state's one U.S. House seat, where the race is on the list, is placed all the same: Alaska 2022)
    blank = (df["code"].isin(["USH", "SLDU", "SLDL"]).to_numpy() & (df["district"].fillna("").astype(str).str.strip().isin(["", "nan", "None"])).to_numpy()
             & ~df["race_id"].isin(list(R.race)).to_numpy())
    counted &= ~blank
    votes = df["votes"].to_numpy()
    keep = np.zeros(len(df), dtype=bool)
    off = []
    frame = pd.DataFrame({"race_id": df["race_id"].to_numpy(), "source": df["source"].to_numpy(), "county": df["county"].to_numpy(), "side": side, "votes": votes, "ok": counted})
    # a subtotal place: in a race, source and county, the largest place holding the sum of the others (New York's
    # "CITY_OF_YONKERS_NY" beside the city's election districts)
    frame["place"] = df["reported_id"].to_numpy()
    frame["cand"] = df["candidate"].to_numpy()
    live = frame[frame["ok"]]
    keys = ["race_id", "source", "county"]
    per = live.groupby(keys + ["place"], sort=False)["votes"].sum().reset_index()
    gsum = per.groupby(keys, sort=False)["votes"].transform("sum")
    gn = per.groupby(keys, sort=False)["votes"].transform("size")
    suspect = per[(gn >= 4) & (2 * per["votes"] == gsum) & (per["votes"] > 0)]
    if len(suspect):
        rows_of = live.groupby(keys, sort=False).indices
        drop = set()
        for r_, s_, c_, p_ in suspect[keys + ["place"]].itertuples(index=False):
            # every candidate's votes in the place equal their votes in the county's other places
            h = live.iloc[rows_of[(r_, s_, c_)]]
            mine = h[h["place"] == p_].groupby("cand")["votes"].sum()
            others = h[h["place"] != p_].groupby("cand")["votes"].sum()
            if mine.reindex(others.index, fill_value=0).equals(others) and set(mine.index) <= set(others.index):
                drop.add((r_, s_, p_))
        if drop:
            hit = np.array([t in drop for t in zip(frame["race_id"], frame["source"], frame["place"])])
            frame.loc[hit, "ok"] = False
    counted = frame["ok"].to_numpy().copy()
    clean = counted.copy()  # a vote line of its table, whichever source the race's count takes
    # one main source for the state and year, so that a seat's races share their places: the source with the most
    # races within 1% of the certified D and R (then the smaller summed error); a race takes another source only
    # where the main one lacks it or misses by over 1%
    live = frame[frame["ok"]]
    dr = live[live["side"].isin(["D", "R"])].groupby(["race_id", "source", "side"], sort=False)["votes"].sum()
    score = {}
    for (rid, src), g in dr.groupby(level=[0, 1]):
        cd, cr, _ = cert.get(rid, (0, 0, 0))
        e = abs(int(g.get((rid, src, "D"), 0)) - cd) + abs(int(g.get((rid, src, "R"), 0)) - cr)
        ok, tot = score.get(src, (0, 0))
        score[src] = (ok + (cd + cr > 0 and e <= 0.01 * (cd + cr)), tot + e)
    main = min(score, key=lambda s: (-score[s][0], score[s][1], s)) if score else None
    for rid, g in live.groupby("race_id", sort=False):
        cd, cr, ct = cert.get(rid, (0, 0, 0))
        by = {src: h for src, h in g.groupby("source", sort=True)}
        err = lambda h: abs(int(h["votes"][h["side"] == "D"].sum()) - cd) + abs(int(h["votes"][h["side"] == "R"].sum()) - cr)
        order = sorted(by, key=lambda src: (err(by[src]), src))
        if main in by and order[0] != main and (cd + cr == 0 or err(by[main]) <= 0.01 * (cd + cr)):
            order = [main] + [s for s in order if s != main]
        got = by[order[0]]
        if cd + cr and err(got) > 0.01 * (cd + cr):
            for src in order[1:]:
                h = by[src]
                add = h[~h["county"].isin(set(got["county"]))]
                if len(add) and err(pd.concat([got, add])) < err(got):
                    got = pd.concat([got, add])
        # write-in and scatter lines: counted where the race's certified total holds them (nearer with than without)
        w = got["side"] == "W"
        if w.any() and ct and abs(int(got["votes"].sum()) - ct) > abs(int(got["votes"][~w].sum()) - ct):
            got = got[~w]
        keep[got.index.to_numpy()] = True
        if cd + cr and err(got) > 0.01 * (cd + cr):
            off.append(f"{rid}: D {int(got['votes'][got['side'] == 'D'].sum()):,} / R {int(got['votes'][got['side'] == 'R'].sum()):,}, certified {cd:,} / {cr:,}")
    return side, counted & keep, clean, off

CODE = {"PRES": "PRES", "USS": "USS", "USS_S": "USSS", "GOV": "GOV", "USH": "USH", "SLDU": "SLDU", "SLDL": "SLDL"}
PARTY = {"DEMOCRAT": "D", "DEMOCRATIC": "D", "DEM": "D", "D": "D", "REPUBLICAN": "R", "REP": "R", "R": "R", "LIBERTARIAN": "L", "LIB": "L",
         "GREEN": "G", "GRN": "G", "INDEPENDENT": "I", "IND": "I", "W": "W", "WRITE-IN": "W", "WRITEIN": "W"}
NH_COUNTY = {"33001": "BE", "33003": "CA", "33005": "CH", "33007": "CO", "33009": "GR", "33011": "HI", "33013": "ME", "33015": "RO",
             "33017": "ST", "33019": "SU"}
FILE_COLS = ["year", "state", "source", "file", "rows", "precincts", "votes"]


def _slug(s):
    return re.sub(r"[^A-Za-z0-9]+", "_", s).strip("_").upper()


def _dict(a):
    return pa.array(pd.Series(a, dtype=object).astype(str), pa.string()).dictionary_encode()


SUFFIX = {"JR", "SR", "II", "III", "IV", "V", "MD", "PHD", "ESQ"}


def _tokens(name):
    text = unicodedata.normalize("NFKD", str(name)).encode("ascii", "ignore").decode().upper().replace("'", "")
    return [t for t in re.sub(r"[^A-Z0-9]+", " ", text).split() if t not in SUFFIX]


PARTY_ONLY = re.compile(r"^(DEMOCRAT(IC)?|DEM|D|REPUBLICAN|REP|R|GOP)( CANDIDATES?| PARTY)?$")


class Names:
    """Which of a race's candidates a source's spelling of a name means. A line gets a candidate id only when
    exactly one candidate of its race has their surname among the words of the source's name; two candidates
    with one surname are told apart by first name or initial. Anything else stays without an id."""

    def __init__(self, R):
        self.R = R
        self.memo = {}
        self.race = {}
        self.side = {}

    def _people(self, rid):
        if rid not in self.race:
            people = {}
            for rows in self.R.rounds.get(rid, {}).values():
                for t in rows:
                    if t["candidate_id"]:
                        for name in (t["candidate"], t["name_as_filed"]):
                            tk = _tokens(name)
                            if tk:
                                people.setdefault(t["candidate_id"], set()).add((tk[-1], tk[0]))
                                if len(tk) >= 3:  # a two-word surname a source writes as one (Grey Bull, GREYBULL)
                                    people[t["candidate_id"]].add((tk[-2] + tk[-1], tk[0]))
            self.race[rid] = people
        return self.race[rid]

    def by_party(self, rid, name):
        """A line that names only a party (2012-2014 files write DEMOCRAT for the candidate): the race's one
        candidate of that party, or nobody when the party has several (a primary round, a several-seat race)."""
        m = PARTY_ONLY.match(name.upper().strip())
        if not m:
            return ""
        letter = "D" if m.group(1)[0] == "D" else "R"
        if rid not in self.side:
            got = collections.defaultdict(set)
            for rows in self.R.rounds.get(rid, {}).values():
                for t in rows:
                    if t["candidate_id"] and t["party"] in ("D", "R"):
                        got[t["party"]].add(t["candidate_id"])
            self.side[rid] = got
        ids = self.side[rid].get(letter, ())
        return next(iter(ids)) if len(ids) == 1 else ""

    def find(self, rid, name):
        key = (rid, name)
        if key not in self.memo:
            people = self._people(rid)
            got = ""
            if people:
                words = set(_tokens(name))
                hits = [cid for cid, forms in people.items() if any(last in words for last, _ in forms)]
                if len(hits) > 1:  # one surname, two candidates: the first name or its initial decides
                    initials = {w[0] for w in words}
                    full = [cid for cid in hits if any(last in words and first in words for last, first in people[cid])]
                    hits = full if len(full) == 1 else [cid for cid in hits if any(last in words and first[0] in initials and len(words) > 1 for last, first in people[cid])]
                got = hits[0] if len(hits) == 1 else ""
                if not got:
                    got = self.by_party(rid, name)
            self.memo[key] = got
        return self.memo[key]


def match_label(st, code, district, county):
    """The district a table's label stands for, in the race list's terms, for matching only (the table's district
    column stays as reported): 1.0 is 1 (Colorado, South Dakota 2014), HD01, SD08 and DISTRICT 13 are the number
    (Indiana 2014, Arkansas 2016), 1st is 1 (Massachusetts' U.S. House), a one-seat state's 0, 000, NA or STATEWIDE is
    no district (the race list's one seat), and a New Hampshire House number is within its county (001 in
    Merrimack is ME1, 2018-2022 files)."""
    d = str(district).strip()
    d = re.sub(r"^(\d+)\.0$", r"\1", d)
    d = re.sub(r"(?i)^(?:HD|SD|DISTRICT\s*)(\d+[A-Z]?)$", r"\1", d)
    if code == "USH":
        d = re.sub(r"(?i)^(\d+)(?:ST|ND|RD|TH)$", r"\1", d)
        if d.upper() in ("000", "NA", "STATEWIDE"):
            d = ""
    if st == "NH" and code == "SLDL" and re.fullmatch(r"\d+F?", d) and str(county) in NH_COUNTY:
        d = NH_COUNTY[str(county)] + d.rstrip("F").lstrip("0")  # 07F, a floterial in the 2020 file
    return d


ORDINAL_WORDS = {w: str(i + 1) for i, w in enumerate(
    "FIRST SECOND THIRD FOURTH FIFTH SIXTH SEVENTH EIGHTH NINTH TENTH ELEVENTH TWELFTH THIRTEENTH FOURTEENTH FIFTEENTH "
    "SIXTEENTH SEVENTEENTH EIGHTEENTH NINETEENTH TWENTIETH".split())}
NH_COUNTY_NAME = {"BELKNAP": "BE", "CARROLL": "CA", "CHESHIRE": "CH", "COOS": "CO", "GRAFTON": "GR", "HILLSBOROUGH": "HI",
                  "MERRIMACK": "ME", "ROCKINGHAM": "RO", "STRAFFORD": "ST", "SULLIVAN": "SU"}
VT_ABBR = {"ADD": "ADDISON", "BEN": "BENNINGTON", "CAL": "CALEDONIA", "CHI": "CHITTENDEN", "CHT": "CHITTENDEN", "ESS": "ESSEX",
           "ESX": "ESSEX", "FRA": "FRANKLIN", "FRK": "FRANKLIN", "GI": "GRAND ISLE", "GRI": "GRAND ISLE", "LAM": "LAMOILLE",
           "ORA": "ORANGE", "ORG": "ORANGE", "ORL": "ORLEANS", "RUT": "RUTLAND", "WAS": "WASHINGTON", "WSH": "WASHINGTON",
           "WDH": "WINDHAM", "WNH": "WINDHAM", "WDR": "WINDSOR", "WSR": "WINDSOR", "CT": "CENTRAL", "SE": "SOUTH EAST", "N": "NORTH"}
SPECIAL_WORDS = re.compile(r"(?i)\b(vacancy|unexpired)\b")


def name_keys(st, code, label):
    """A district name as comparison keys (in order, then sorted): ordinal words and numbers alike (Fifth = 5th = 5),
    AND, DISTRICT and SENATE dropped, a New Hampshire county name as its prefix (Hillsborough-19 (2) is HI19), a
    Vermont abbreviation as the county's name (ADD-1 is Addison-1, CHI CT 1 is Chittenden Central)."""
    text = re.sub(r"\(\d+\)", " ", str(label).upper().replace("&", " AND "))
    toks = re.findall(r"[A-Z]+|\d+", text)
    if st == "VT":
        toks = [w for t in toks for w in VT_ABBR.get(t, t).split()]
        if code == "SLDU":
            toks = [t for t in toks if not t.isdigit()]  # 2022's Senate labels end in a count of seats
    out = []
    for t in toks:
        if t in ("AND", "DISTRICT", "SENATE", "ST", "ND", "RD", "TH"):
            continue
        t = ORDINAL_WORDS.get(t, t)
        t = re.sub(r"^(\d+)(?:ST|ND|RD|TH)$", r"\1", t).lstrip("0") if t[:1].isdigit() else t
        if st == "NH" and t in NH_COUNTY_NAME:
            t = NH_COUNTY_NAME[t]
        out.append(t)
    return "".join(out), "".join(sorted(out))


def _state_races(R, year, st):
    if not hasattr(R, "_by_state_year"):
        R._by_state_year = collections.defaultdict(list)
        for rid, r in R.race.items():
            R._by_state_year[(str(r["year"]), r["state"])].append(rid)
    return R._by_state_year.get((str(year), st), [])


def race_ids(df, index, R, year, st):
    """Each line's race: a label naming a special (Vacancy, Unexpired) is the special race of its district; else its
    label matched as a district code (RaceIndex.race); one that matches nothing, matched by name to exactly one race of
    the office (name_keys); then the standard's rule for codes that match nothing (precinct.resolve_codes: the state,
    year and chamber's race not yet claimed whose D and R totals are nearest, one to one, each within 5%), source by
    source so that two tables holding one race are not added together; a state's one U.S. House seat takes every
    U.S. House label."""
    nh = st == "NH"
    lab = [match_label(st, c, d, k if nh else "") for c, d, k in zip(df["code"], df["district"], df["county"] if nh else df["code"])]
    frame = pd.DataFrame({"source": df["source"].to_numpy(), "code": df["code"].to_numpy(), "label": lab,
                          "D": np.where(df["slot"] == "D", df["votes"], 0), "R": np.where(df["slot"] == "R", df["votes"], 0)})
    races = _state_races(R, year, st)
    by_office = collections.defaultdict(list)
    for rid in races:
        by_office[R.race[rid]["office"]].append(rid)
    got = {}
    for (source, code), g in frame.groupby(["source", "code"], sort=False):
        office = P.OFFICE.get(code, "")
        regular = [rid for rid in by_office.get(office, []) if R.race[rid]["type"] != "special"]
        specials = [rid for rid in by_office.get(office, []) if R.race[rid]["type"] == "special"]
        keyed = collections.defaultdict(set)
        for rid in regular:
            for k in name_keys(st, code, R.race[rid]["district"]):
                keyed[k].add(rid)
        sums, fixed = {}, {}
        for k, v in g.groupby("label", sort=False)[["D", "R"]].sum().iterrows():
            if SPECIAL_WORDS.search(k):
                num = P._norm(SPECIAL_WORDS.sub("", re.sub(r"\(.*?\)", "", k)))
                hit = [rid for rid in specials + regular if P._norm(R.race[rid]["district"]) == num]
                if hit:
                    fixed[k] = hit[0]
                    continue
            rid, known = index.race(year, st, code, k)
            if not known and k.strip() and code in ("USH", "SLDU", "SLDL"):
                for key in name_keys(st, code, k):
                    if len(keyed.get(key, ())) == 1:
                        fixed[k] = next(iter(keyed[key]))
                        break
            if k not in fixed:
                sums[k] = (int(v["D"]), int(v["R"]))
        out, _ = P.resolve_codes(index, R, int(year), st, code, sums) if sums else ({}, [])
        for k, (rid, _known, _m) in out.items():
            got[(source, code, k)] = rid
            if code == "USH" and not _known and len(regular) == 1:
                got[(source, code, k)] = regular[0]  # one seat: South Dakota 2014 writes it 10
        for k, rid in fixed.items():
            got[(source, code, k)] = rid
    return [got[k] for k in zip(frame["source"], frame["code"], frame["label"])]


def moved_lines(df, R, names, year, st):
    """A line filed under a district whose race names nobody it could mean, whose full name is a candidate of exactly
    one other race of the same office that year (OpenElections' Texas 2016 file puts Bowie County's House District 1
    lines, Gary VanDeaver's, under District 4): the line belongs to that race. Its district column stays as reported."""
    if not hasattr(names, "by_state"):
        names.by_state = collections.defaultdict(list)
        for rid, r in R.race.items():
            names.by_state[(str(r["year"]), r["state"])].append(rid)
    by_name = collections.defaultdict(set)
    for rid in names.by_state.get((str(year), st), []):
        r = R.race[rid]
        for rows in R.rounds.get(rid, {}).values():
            for t in rows:
                for name in (t["candidate"], t["name_as_filed"]):
                    tk = _tokens(name)
                    if len(tk) >= 2:
                        by_name[(r["office"], " ".join(tk))].add(rid)
    lost = (df["candidate_id"] == "") & df["race_id"].isin(R.race.keys()) & df["code"].isin(["USH", "SLDU", "SLDL"])
    if not lost.any():
        return df
    move = {}
    for rid, cand in df.loc[lost, ["race_id", "candidate"]].drop_duplicates().itertuples(index=False):
        if not names._people(rid):
            continue
        other = by_name.get((R.race[rid]["office"], " ".join(_tokens(cand))), set()) - {rid}
        if len(other) == 1:
            move[(rid, cand)] = next(iter(other))
    if not move:
        return df
    df = df.copy()
    key = list(zip(df["race_id"], df["candidate"]))
    to = [move.get(k) for k in key]
    hit = np.array([t is not None for t in to])
    df.loc[hit, "race_id"] = [t for t in to if t is not None]
    df.loc[hit, "candidate_id"] = [names.find(r, c) for r, c in zip(df.loc[hit, "race_id"], df.loc[hit, "candidate"])]
    return df


def reported(root, stage, R, cache=None, state_sig=None):
    """cache, state_sig: precinct_cache.Cache and its digests of each state's races. A state and year whose source
    tables, races and code are what they were is taken from the cache, its tables and its part of every list."""
    import precinct_cache as PC
    index = P.RaceIndex(R)
    names = Names(R)
    named = collections.Counter()   # lines and votes with and without a candidate id
    cand_sums = collections.Counter()  # (race, candidate id, source) -> votes
    base = os.path.join(root, "data-entry", "precincts", "raw", "medsl")
    by = collections.defaultdict(list)
    for path in sorted(glob.glob(os.path.join(base, "*", "by_state", "*.parquet"))):
        year = path.split(os.sep)[-3]
        parts = os.path.basename(path).split(".")
        by[(year, parts[0])].append((parts[1] if len(parts) == 3 else "table", path))
    files, counts, problems = [], collections.Counter(), []
    sums = collections.Counter()  # (year, state, office code, source) -> D, R votes
    lines_compared, diffs = 0, []
    counted_off = []

    def cell(year, st, variants):
        c_files, c_problems, c_sums, c_named, c_cand = [], [], {}, collections.Counter(), {}
        frames = []
        for source, path in variants:
            df = pq.read_table(path).to_pandas()
            df["source"] = source
            frames.append(df)
            c_files.append([year, st, source, os.path.relpath(path, root), len(df), df[["county", "jurisdiction", "precinct"]].drop_duplicates().shape[0], int(df["votes"].sum())])
        df = pd.concat(frames, ignore_index=True)
        for k in ("county", "jurisdiction", "precinct", "district", "candidate", "party", "mode", "office"):
            df[k] = df[k].fillna("").astype(str)
        # reported precincts: one id per county, jurisdiction and precinct name, whichever table reports it
        places = df[["county", "jurisdiction", "precinct"]].drop_duplicates().sort_values(["county", "jurisdiction", "precinct"]).reset_index(drop=True)
        slugs = [f"{year}-{c}-" + "~".join(x for x in (_slug(j), _slug(p)) if x) for c, j, p in zip(places["county"], places["jurisdiction"], places["precinct"])]
        seen = collections.Counter()
        ids = []
        for s in slugs:
            seen[s] += 1
            ids.append(s if seen[s] == 1 else f"{s}#{seen[s]}")
        places["reported_id"] = ids
        df = df.merge(places, on=["county", "jurisdiction", "precinct"], how="left")
        bad = sorted(set(df["office"]) - set(CODE))
        if bad:
            c_problems.append(f"{st} {year}: offices {bad} are not known")
            df = df[df["office"].isin(CODE)]
        df["code"] = df["office"].map(CODE)
        if st == "NE":  # no state House: the 2012 and 2014 tables file the U.S. House (Terry, Fortenberry, Smith) as SLDL
            df.loc[df["code"] == "SLDL", "code"] = "USH"
        label = df["party"].str.upper().str.strip()
        df["party_code"] = label.map(PARTY).fillna("O")
        df.loc[df["writein"].astype(bool) & (df["party_code"] == "O"), "party_code"] = "W"
        df["slot"] = np.where(df["party_code"].isin(["D", "R"]), df["party_code"], "O")
        df["race_id"] = race_ids(df, index, R, year, st)
        for (code, source), g in df.groupby(["code", "source"]):
            c_sums[(year, st, code, source)] = (int(g.loc[g["slot"] == "D", "votes"].sum()), int(g.loc[g["slot"] == "R", "votes"].sum()), int(g["votes"].sum()))
        pairs = df[["race_id", "candidate"]].drop_duplicates()
        pairs["candidate_id"] = [names.find(r, c) for r, c in zip(pairs["race_id"], pairs["candidate"])]
        df = df.merge(pairs, on=["race_id", "candidate"], how="left")
        df = moved_lines(df, R, names, year, st)
        has = df["candidate_id"] != ""
        c_named["lines"] += len(df); c_named["lines with id"] += int(has.sum())
        c_named["votes"] += int(df["votes"].sum()); c_named["votes with id"] += int(df.loc[has, "votes"].sum())
        for (rid_, cid, source), v in df[has].groupby(["race_id", "candidate_id", "source"])["votes"].sum().items():
            c_cand[(rid_, cid, source)] = int(v)
        df = df.sort_values(["source", "race_id", "reported_id", "candidate", "party", "mode"], kind="stable").reset_index(drop=True)
        side, counted, clean, c_off = counted_lines(df, R)
        n = len(df)
        P._write(stage, f"precinct/{year}/{st}.parquet", pa.table({
            "race_id": _dict(df["race_id"]), "round": _dict(np.full(n, "general", dtype=object)), "place_id": _dict(df["reported_id"]),
            "candidate_id": _dict(df["candidate_id"]), "candidate": _dict(df["candidate"]), "party": _dict(df["party_code"]),
            "party_label": _dict(df["party"]), "slot": _dict(df["slot"]), "votes": pa.array(df["votes"].astype(np.int32), pa.int32()),
            "mode": _dict(df["mode"]), "writein": pa.array(df["writein"].astype(bool), pa.bool_()), "district": _dict(df["district"]), "source": _dict(df["source"]),
            "side": _dict(side), "counted": pa.array(counted, pa.bool_()), "clean": pa.array(clean, pa.bool_()),
            "office": _dict(df["office"]),
        }))
        P._write(stage, f"places/precincts_reported/{year}/{st}.parquet", pa.table({
            "reported_id": pa.array(places["reported_id"], pa.string()), "county_id": _dict(places["county"]),
            "jurisdiction": pa.array(places["jurisdiction"], pa.string()), "name": pa.array(places["precinct"], pa.string()),
        }))
        rt = roundtrip(root, stage, [dict(zip(FILE_COLS, f)) for f in c_files])
        return {"files": c_files, "problems": c_problems, "sums": c_sums, "named": c_named, "cand": c_cand, "rows": n, "precincts": len(places), "off": c_off,
                "roundtrip": (rt[1], rt[2])}

    for (year, st), variants in sorted(by.items()):
        rels = [f"precinct/{year}/{st}.parquet", f"places/precincts_reported/{year}/{st}.parquet"]
        key = got = None
        if cache is not None:
            key = PC.blake("reported", PC.code_sig(), year, st, (state_sig or {}).get(st, ""), *[x for source, path in variants for x in (source, os.path.relpath(path, root), PC.file_sig(path))])
            got = cache.get(key, stage)
        if got is None:
            got = cell(year, st, variants)
            if cache is not None:
                cache.put(key, stage, rels, got)
        files += got["files"]
        problems += got["problems"]
        counted_off += got.get("off", [])
        for k, v in got["sums"].items():
            sums[k] = v
        named.update(got["named"])
        cand_sums.update(got["cand"])
        counts["rows"] += got["rows"]
        counts["precincts"] += got["precincts"]
        counts["files"] += len(variants)
        counts["state-years"] += 1
        lines_compared += got["roundtrip"][0]
        diffs += got["roundtrip"][1]
    if cache is not None:
        cache.prune()
    # A candidate whose precinct lines add up far from the race total: listed, the id stays (a partial table, or a wrong match).
    off = []
    for (rid_, cid, source), v in sorted(cand_sums.items()):
        tot = max((int(t["votes"] or 0) for rows in R.rounds.get(rid_, {}).values() for t in rows if t["candidate_id"] == cid), default=0)
        if tot > 0 and v > 1.05 * tot:
            off.append(f"{rid_} {cid} ({source}): {v:,} in precinct lines, {tot:,} in the race")
    counts.update(named)
    counts["candidates over their race total"] = off
    counts["counted off"] = counted_off
    counts["roundtrip"] = (len(files), lines_compared, diffs)   # every table rebuilt from its rows, state and year by state and year
    return files, counts, problems, sums


def roundtrip(root, std, file_rows):
    """Every ten-column table rebuilt from the standard's rows and compared with the table, line for line
    (as a multiset: the standard keeps its own order). Returns (tables compared, lines compared, differences)."""
    cols = ["county", "jurisdiction", "precinct", "office", "district", "candidate", "party", "writein", "mode", "votes"]
    back = {v: k for k, v in CODE.items()}
    diffs, n_lines = [], 0
    by = collections.defaultdict(list)
    for f in file_rows:
        by[(str(f["year"]), f["state"])].append(f)
    for (year, st), fs in sorted(by.items()):
        t = pq.read_table(os.path.join(std, "precinct", year, f"{st}.parquet")).to_pandas()
        places = pq.read_table(os.path.join(std, "places", "precincts_reported", year, f"{st}.parquet")).to_pandas()
        t = t.merge(places, left_on="place_id", right_on="reported_id", how="left")
        code = t["race_id"].astype(str).str.split("-").str[2]
        special = t["race_id"].astype(str).str.endswith("-special")
        word = {"president": "PRES", "governor": "GOV", "house": "USH", "state_senate": "SLDU", "state_house": "SLDL"}
        derived = np.where(code == "senate", "USS", code.map(word))
        # the office the table wrote (since 2027-01-02; Nebraska's U.S. House lines are filed as SLDL)
        t["office"] = t["office"].astype(str).replace({"USS_S": "USS"}) if "office" in t.columns else derived
        mine_all = pd.DataFrame({"county": t["county_id"].astype(str), "jurisdiction": t["jurisdiction"], "precinct": t["name"], "office": t["office"],
                                 "district": t["district"].astype(str), "candidate": t["candidate"].astype(str), "party": t["party_label"].astype(str),
                                 "writein": t["writein"].astype(bool), "mode": t["mode"].astype(str), "votes": t["votes"].astype(np.int64), "source": t["source"].astype(str),
                                 "special": special})
        for f in fs:
            want = pq.read_table(os.path.join(root, f["file"])).to_pandas()
            for k in cols[:-3] + ["mode"]:
                want[k] = want[k].fillna("").astype(str)
            want["writein"] = want["writein"].astype(bool)
            want["votes"] = want["votes"].astype(np.int64)
            # the Senate special is told apart in the race id; the table writes USS_S
            mine = mine_all[mine_all["source"] == f["source"]].copy()
            want["office"] = want["office"].replace({"USS_S": "USS"})
            n_lines += len(want)
            a = want[cols].sort_values(cols, kind="stable").reset_index(drop=True)
            b = mine[cols].sort_values(cols, kind="stable").reset_index(drop=True)
            if len(a) != len(b) or not a.equals(b):
                diffs.append(f"{st} {year} {f['source']}: {len(a):,} lines in the table, {len(b):,} from the standard" + ("" if len(a) != len(b) else ", values differ"))
    return len(file_rows), n_lines, diffs
