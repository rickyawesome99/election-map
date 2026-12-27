"""Phase 4, second part: precinct votes as reported, on each year's own precincts.

Reads the precinct pipeline's ten-column tables (data-entry/precincts/raw/medsl/{year}/by_state/
{ST}[.official|.oe|.heda].parquet: one line per precinct, office, candidate and way of voting, as each
source reports it) and writes them with the standard's keys added. Nothing is summed, dropped or renamed:

  places/precincts_reported/{year}/{ST}.parquet  reported_id, county_id, jurisdiction, name
  precinct/{year}/{ST}.parquet                   race_id, round, place_id, candidate_id, candidate, party, party_label,
                                                 slot, votes, mode, writein, district, source
  precinct/files.csv                             year, state, source, file, rows, precincts, votes

`place_id` is the reported precinct's id: year, county and the source's own jurisdiction and precinct
names (`2020-42049-LAWRENCE_PARK_D_1~1030`). `source` is the table the line came from (`table`, `official`,
`oe`, `heda`): a state and year can have several, and a precinct two sources report has one id.
`candidate` and `party_label` are as written; `party` is the standard code where the label is one of the
plain spellings, else O. `candidate_id` is left empty until names are resolved against each race.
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

CODE = {"PRES": "PRES", "USS": "USS", "USS_S": "USSS", "GOV": "GOV", "USH": "USH", "SLDU": "SLDU", "SLDL": "SLDL"}
PARTY = {"DEMOCRAT": "D", "DEMOCRATIC": "D", "DEM": "D", "D": "D", "REPUBLICAN": "R", "REP": "R", "R": "R", "LIBERTARIAN": "L", "LIB": "L",
         "GREEN": "G", "GRN": "G", "INDEPENDENT": "I", "IND": "I", "W": "W", "WRITE-IN": "W", "WRITEIN": "W"}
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
        keys = df[["code", "district"]].drop_duplicates()
        rid = {}
        for code, district in zip(keys["code"], keys["district"]):
            rid[(code, district)] = index.race(year, st, code, district)[0]
        df["race_id"] = [rid[k] for k in zip(df["code"], df["district"])]
        label = df["party"].str.upper().str.strip()
        df["party_code"] = label.map(PARTY).fillna("O")
        df.loc[df["writein"].astype(bool) & (df["party_code"] == "O"), "party_code"] = "W"
        df["slot"] = np.where(df["party_code"].isin(["D", "R"]), df["party_code"], "O")
        for (code, source), g in df.groupby(["code", "source"]):
            c_sums[(year, st, code, source)] = (int(g.loc[g["slot"] == "D", "votes"].sum()), int(g.loc[g["slot"] == "R", "votes"].sum()), int(g["votes"].sum()))
        pairs = df[["race_id", "candidate"]].drop_duplicates()
        pairs["candidate_id"] = [names.find(r, c) for r, c in zip(pairs["race_id"], pairs["candidate"])]
        df = df.merge(pairs, on=["race_id", "candidate"], how="left")
        has = df["candidate_id"] != ""
        c_named["lines"] += len(df); c_named["lines with id"] += int(has.sum())
        c_named["votes"] += int(df["votes"].sum()); c_named["votes with id"] += int(df.loc[has, "votes"].sum())
        for (rid_, cid, source), v in df[has].groupby(["race_id", "candidate_id", "source"])["votes"].sum().items():
            c_cand[(rid_, cid, source)] = int(v)
        df = df.sort_values(["source", "race_id", "reported_id", "candidate", "party", "mode"], kind="stable")
        n = len(df)
        P._write(stage, f"precinct/{year}/{st}.parquet", pa.table({
            "race_id": _dict(df["race_id"]), "round": _dict(np.full(n, "general", dtype=object)), "place_id": _dict(df["reported_id"]),
            "candidate_id": _dict(df["candidate_id"]), "candidate": _dict(df["candidate"]), "party": _dict(df["party_code"]),
            "party_label": _dict(df["party"]), "slot": _dict(df["slot"]), "votes": pa.array(df["votes"].astype(np.int32), pa.int32()),
            "mode": _dict(df["mode"]), "writein": pa.array(df["writein"].astype(bool), pa.bool_()), "district": _dict(df["district"]), "source": _dict(df["source"]),
        }))
        P._write(stage, f"places/precincts_reported/{year}/{st}.parquet", pa.table({
            "reported_id": pa.array(places["reported_id"], pa.string()), "county_id": _dict(places["county"]),
            "jurisdiction": pa.array(places["jurisdiction"], pa.string()), "name": pa.array(places["precinct"], pa.string()),
        }))
        rt = roundtrip(root, stage, [dict(zip(FILE_COLS, f)) for f in c_files])
        return {"files": c_files, "problems": c_problems, "sums": c_sums, "named": c_named, "cand": c_cand, "rows": n, "precincts": len(places),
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
        t["office"] = np.where(code == "senate", "USS", code.map(word))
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
