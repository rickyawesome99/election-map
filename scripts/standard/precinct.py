"""Phase 4, first part: the converted precinct layer.

Takes the precinct result files (votes of every year on the base precinct lines, one file per state and
year) and the precinct lists (public/precincts/index/{ST}.json), and writes them as named rows. A file is
a precinct builder's new output where there is one (data-entry/precincts/built/{ST}/{year}.json, see
scripts/precincts/site_files.py), and otherwise the file the accepted tables give (`rebuild`): the build
no longer reads public/precincts/results/, which is written from the tables (step 1.4, 2026-12-23).
Each file is first matched to the certified totals (precinct_match.py). The rows:

  places/precincts/{ST}.parquet            precinct_id, county_id, name
  places/precinct_years/{year}/{ST}.parquet precinct_id, office, district   (the district as the file writes it)
  precinct_converted/{year}/{ST}.parquet   race_id, round, place_id, candidate_id, candidate, party, slot, votes, estimated, source
  precinct_splits/{year}/{ST}.parquet      the same columns: a split precinct's votes by district piece
  precinct_converted/files.csv             year, state, office, basis, precincts, sources, reconciled

A file holds three sums per precinct and office (D, R, other). Each becomes a row under the race the
precinct's district held that year. `estimated` is the file's percentage of the precinct's votes that
was estimated (0 to 100). A row with no votes is not written, except an "Other candidates" row that
carries an estimate mark for a precinct with no votes.

A precinct in two districts has one figure in the file's main list (the row in precinct_converted,
the figure the map shows) and its pieces by district (precinct_splits). District sums take the pieces.
"""
import collections
import json
import os
import re

import numpy as np
import pyarrow as pa
import pyarrow.parquet as pq

OFFICE = {"PRES": "president", "USS": "senate", "USSS": "senate", "GOV": "governor", "USH": "house", "SLDU": "state_senate", "SLDL": "state_house"}
DISTRICT_OFFICES = ("USH", "SLDU", "SLDL")
OTHER = "Other candidates"
ROW_COLS = ["race_id", "round", "place_id", "candidate_id", "candidate", "party", "slot", "votes", "estimated", "source"]
FILE_COLS = ["year", "state", "position", "office", "basis", "precincts", "has_districts", "has_estimates", "has_split", "split_pieces", "sources", "reconciled"]


def _norm(d):
    d = re.sub(r"[^A-Za-z0-9]", "", str(d)).upper().lstrip("0")
    return d or "0"


class RaceIndex:
    """(year, state, office, district) -> the race id a precinct's votes are filed under."""

    def __init__(self, R):
        self.R = R
        self.by = collections.defaultdict(lambda: collections.defaultdict(list))
        self.post = {}
        for rid, r in R.race.items():
            if r["post"] and r["type"] != "special":
                self.post[(r["year"], r["state"], r["office"], _norm(r["district"]), _norm(r["post"]))] = rid
            self.by[(r["year"], r["state"], r["office"], _norm(r["district"]) if r["district"] else "")][r["type"]].append(rid)

    def race(self, year, st, code, district):
        """Returns (race id, known). A district with several races that year (numbered seats) is filed under the
        id without the seat; a district with no race on the list keeps the id a race there would have."""
        office = OFFICE[code]
        special = code == "USSS"
        seat = re.fullmatch(r"(?i)(?:district\s+)?(\d+),?\s+position\s+(\d+)", district.strip())
        if seat:  # Washington's 2018 and 2020 files name the numbered seat
            rid = self.post.get((str(year), st, office, _norm(seat.group(1)), _norm(seat.group(2))))
            if rid:
                return rid, True
            district = seat.group(1)
        key = _norm(district) if code in DISTRICT_OFFICES and district.strip() else ""
        if code == "SLDL" and st == "WA" and str(year) == "2024" and re.fullmatch(r"\d{3}", district.strip()):
            # Washington's 2024 file writes two digits of district and one of seat: 011 is district 1, seat 1,
            # not district 11 (the state has 49 districts, so three digits are never a district).
            rid = self.post.get((str(year), st, office, _norm(district.strip()[:2]), district.strip()[2]))
            if rid:
                return rid, True
            key = _norm(district.strip()[:2])
        if code == "USH":
            key = re.sub(r"^CD(?=\d)", "", key)  # Indiana's 2012 file writes CD7
            if key in ("0", "AL", "ATLARGE"):   # a state's one seat is district 1 on the race list
                key = "1"
        if code in DISTRICT_OFFICES and not key:  # the file names no district for the precinct
            return f"{year}-{st}-{office}-", False
        have = self.by.get((str(year), st, office, key), {})
        if not have and code == "SLDL" and st in ("WA", "ID") and len(key) >= 2:
            # the two states with numbered seats write district and seat as one code (Washington 391, Idaho 10A)
            rid = self.post.get((str(year), st, office, key[:-1], key[-1]))
            if rid:
                return rid, True
            have = self.by.get((str(year), st, office, key[:-1]), {})
        ids = have.get("special", []) if special else [i for t, v in have.items() if t != "special" for i in v]
        if not special and not ids:
            ids = have.get("special", [])
        if len(ids) == 1:
            return ids[0], True
        base = f"{year}-{st}-{office}" + (f"-{district}" if code in DISTRICT_OFFICES else "") + ("-special" if special else "")
        if len(ids) > 1:
            stems = {re.sub(r"-post\w+$", "", i) for i in ids}
            return (stems.pop() if len(stems) == 1 else base), True
        return base, False


CODE_COLS = ["year", "state", "office", "code", "race_id", "method", "code_dem", "code_rep", "race_dem", "race_rep"]


def resolve_codes(index, R, year, st, code, sums):
    """The race each district code of one file and office stands for. sums: code -> (D, R) votes filed under it.
    First the code itself (RaceIndex.race). A code that matches nothing (Massachusetts' BN2, Vermont's AD3,
    New Hampshire's B7 are boundary-file abbreviations) takes the race of that state, year and chamber not
    yet claimed whose D and R totals are nearest, one to one, each within 5%: the rule the site's own
    district tables use (resolveSiteSeats in lib/stateLegDistrictRows.ts).
    Returns code -> (race id, known, method) and the table lines."""
    out, lines, left = {}, [], []
    for dcode in sums:
        rid, known = index.race(year, st, code, dcode)
        out[dcode] = (rid, known, "code" if known else "")
        if not known and dcode.strip() and code in ("SLDU", "SLDL"):
            left.append(dcode)
    if code == "USH":
        # A state with one U.S. House seat: votes filed with no district are that seat's (Alaska 2022, whose file
        # carries no district list; Delaware 2016 write-ins).
        seats = [rid for rid, r in R.race.items() if r["year"] == str(year) and r["state"] == st and r["office"] == "house" and r["type"] != "special"]
        if len(seats) == 1:
            for dcode in sums:
                if not dcode.strip() and not out[dcode][1]:
                    out[dcode] = (seats[0], True, "one district")
    if left:
        taken = {v[0] for v in out.values() if v[1]}
        office = OFFICE[code]
        free = {}
        for rid, r in R.race.items():
            if r["year"] == str(year) and r["state"] == st and r["office"] == office and r["type"] != "special" and rid not in taken:
                free[rid] = R.side_sums(rid, r["deciding_round"])
        pairs = []
        for dcode in left:
            d, rr = sums[dcode]
            for rid, (D, RR) in free.items():
                if abs(d - D) <= 0.05 * max(d, D, 1) and abs(rr - RR) <= 0.05 * max(rr, RR, 1) and (d + rr) > 0:
                    pairs.append((abs(d - D) + abs(rr - RR), dcode, rid))
        used_c, used_r = set(), set()
        for _, dcode, rid in sorted(pairs):
            if dcode in used_c or rid in used_r:
                continue
            used_c.add(dcode)
            used_r.add(rid)
            out[dcode] = (rid, True, "votes")
    for dcode, (rid, known, method) in sorted(out.items()):
        if code in DISTRICT_OFFICES and dcode.strip():
            side = R.side_sums(rid, R.race[rid]["deciding_round"]) if known and rid in R.race else ("", "")
            lines.append([year, st, code, dcode, rid if known else "", method, sums[dcode][0], sums[dcode][1], side[0], side[1]])
    return out, lines


def _table(cols, n):
    return pa.table(cols) if n else None


def _write(stage, rel, table):
    path = os.path.join(stage, rel)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    pq.write_table(table, path, compression="zstd", compression_level=9, use_dictionary=True, write_statistics=False)


def _rows(race_ids, rounds, place, votes, est, holders, source, extra=None):
    """Long rows from an (n, 3) vote array. race_ids/rounds: per-row strings; holders: race id -> per-slot (id, name, party).
    extra: further per-row columns (a split piece's district as filed and its position); with it the
    "Other candidates" row is always written, so a piece with no votes is still on file."""
    out = {k: [] for k in ROW_COLS + list(extra or {})}
    uniq, inv = np.unique(race_ids, return_inverse=True)
    for s, slot in enumerate("DRO"):
        v = votes[:, s]
        if slot == "O":
            keep = np.ones(len(v), dtype=bool) if extra else (v != 0) | ((est != 0) & (votes.sum(axis=1) == 0))
        else:
            keep = v != 0
        if not keep.any():
            continue
        h = [holders[r][s] for r in uniq]
        idx = inv[keep]
        out["race_id"].append(uniq[idx])
        out["round"].append(rounds[keep])
        out["place_id"].append(place[keep])
        out["candidate_id"].append(np.array([x[0] for x in h], dtype=object)[idx])
        out["candidate"].append(np.array([x[1] for x in h], dtype=object)[idx])
        out["party"].append(np.array([x[2] for x in h], dtype=object)[idx])
        out["slot"].append(np.full(idx.size, slot, dtype=object))
        out["votes"].append(v[keep])
        out["estimated"].append(est[keep])
        out["source"].append(np.full(idx.size, source, dtype=object))
        for k, a in (extra or {}).items():
            out[k].append(a[keep])
    return out


def _concat(parts, extra=()):
    names = ROW_COLS + list(extra)
    parts = [p for p in parts if p["race_id"]]
    if not parts:
        return None
    merged = {k: np.concatenate([np.concatenate(p[k]) for p in parts]) for k in names}
    # one fixed order, so the file is the same from run to run
    slot_rank = np.array(["DRO".index(x) for x in merged["slot"]], dtype=np.int8)
    order = np.lexsort((slot_rank, merged["place_id"], merged["round"].astype(str), merged["race_id"].astype(str)))
    cols = {}
    for k in names:
        a = merged[k][order]
        if k in ("place_id", "votes", "piece"):
            cols[k] = pa.array(a.astype(np.int32), pa.int32())
        elif k == "estimated":
            cols[k] = pa.array(a.astype(np.int16), pa.int16())
        else:
            cols[k] = pa.array(a.astype(str), pa.string()).dictionary_encode()
    return pa.table(cols)


def built_dir(root):
    """Where the precinct builders leave a new file for the build to take in (scripts/precincts/site_files.py)."""
    return os.environ.get("PRECINCT_BUILT_DIR") or os.path.join(root, "data-entry", "precincts", "built")


def state_docs(root, std, st, accepted):
    """The state's precinct files the build takes in, {year: file}, and the years that come from a builder.
    accepted: the rows of the accepted precinct_converted/files.csv for this state, by year."""
    import glob
    docs, new = {}, []
    for year, rows in accepted.items():
        docs[int(year)] = rebuild(std, st, year, rows)
    for path in sorted(glob.glob(os.path.join(built_dir(root), st, "*.json"))):
        d = json.load(open(path, encoding="utf-8"))
        docs[int(d["year"])] = d
        new.append(int(d["year"]))
    return docs, new


def converted(root, stage, R, std=None, yardstick=None, cache=None, sigs=None):
    """Writes the Parquet files into the staging folder. Returns (file rows, counts, problems, lists).
    yardstick: precinct_match.Yardstick; with it every file is matched to the certified totals first.
    cache, sigs: precinct_cache.Cache and the digests {"races": {state: ..}, "county": {state: ..}} of what a state's
    files are held to; a state whose inputs are what they were is taken from the cache, tables and lists."""
    import glob
    import precinct_match as M
    std = std or os.path.join(root, "data", "standard")
    accepted = collections.defaultdict(lambda: collections.defaultdict(list))
    files_csv = os.path.join(std, "precinct_converted", "files.csv")
    if os.path.exists(files_csv):
        import csv
        for r in csv.DictReader(open(files_csv, encoding="utf-8")):
            accepted[r["state"]][r["year"]].append(r)
    match_log, matched, coverage, taken, diffs, n_figs = [], [], [], [], [], 0
    index = RaceIndex(R)
    files, problems = [], []
    unknown = collections.Counter()      # race ids with votes and no race on the list
    piece_gap = collections.Counter()    # (year, state, office) -> split precincts whose pieces do not add up to the precinct
    junk_districts = []
    counts = collections.Counter()
    sums = collections.Counter()         # (race id, round) -> votes, a split precinct counted by its pieces
    slot_sums = {}                       # (race id, round) -> [D, R, other], counted the same way
    code_lines = []
    odd_estimates = []

    def holders_for(rid, rnd, basis, known):
        out = []
        for slot in "DR":
            h = R.holder(rid, rnd, slot) if known and basis == "slot" and rid in R.race else None
            out.append((h["candidate_id"], h["candidate"], h["party"]) if h else ("", "", slot))
        out.append(("", OTHER, "O"))
        return out

    states = sorted(os.path.basename(p)[:-5] for p in glob.glob(os.path.join(root, "public", "precincts", "index", "*.json")))
    module_write = _write

    def one_state(st):
        """One state, every year: its tables written, and what it adds to each list and count of the step."""
        match_log, matched, coverage, taken, diffs, n_figs = [], [], [], [], [], 0
        files, problems, junk_districts, code_lines, odd_estimates = [], [], [], [], []
        unknown, piece_gap, counts, sums, slot_sums = collections.Counter(), collections.Counter(), collections.Counter(), collections.Counter(), {}
        written = []

        def _write(stage_, rel, table):
            written.append(rel)
            module_write(stage_, rel, table)

        def holders_for(rid, rnd, basis, known):
            out = []
            for slot in "DR":
                h = R.holder(rid, rnd, slot) if known and basis == "slot" and rid in R.race else None
                out.append((h["candidate_id"], h["candidate"], h["party"]) if h else ("", "", slot))
            out.append(("", OTHER, "O"))
            return out

        ix = json.load(open(os.path.join(root, "public", "precincts", "index", f"{st}.json"), encoding="utf-8"))
        n = len(ix["names"])
        pid = np.arange(ix["first"], ix["first"] + n, dtype=np.int64)
        county = np.array([ix["counties"][c][0] for c in ix["county"]], dtype=object)
        if len(ix["county"]) != n:
            problems.append(f"{st}: the precinct list has {n} names and {len(ix['county'])} county entries")
        _write(stage, f"places/precincts/{st}.parquet", pa.table({
            "precinct_id": pa.array(pid.astype(np.int32), pa.int32()),
            "county_id": pa.array(county.astype(str), pa.string()).dictionary_encode(),
            "name": pa.array([str(x) for x in ix["names"]], pa.string()),
        }))
        counts["precincts"] += n
        docs, new = state_docs(root, std, st, accepted.get(st, {}))
        taken += [[st, y] for y in new]
        groups = M.by_county(ix)
        first_file = len(files)
        for year in sorted(docs, key=str):
            d = docs[year]
            if yardstick is not None and d["n"] == n:
                changed = M.match(st, year, d, groups, docs, yardstick, match_log)
                matched += [f"{st} {year} {o}: {', '.join(f'{k} {c}' for k, c in sorted(kinds.items()))}; now {after[0]:,}/{after[1]:,} (certified {tot[0]:,}/{tot[1]:,})" for o, (kinds, after, tot) in changed.items()]
                coverage += M.coverage_updates(st, year, d, changed)
            if d["n"] != n or d["first_pid"] != ix["first"] or d["st"] != st:
                problems.append(f"{st} {year}: the file's precinct count or first id is not the list's")
                continue
            source = "+".join(d["src"])
            # the file's own line: its sources as a list, and which side lists it carries at all
            files.append([year, st, -1, "", "", n, 1, 1 if "est" in d else 0, 1 if "split" in d else 0, 0, json.dumps(d["src"]), "{}" if "reconciled" in d else ""])
            main, pieces = [], []
            dist_rows = {"precinct_id": [], "office": [], "district": []}
            for code, v in d["offices"].items():
                votes = np.array(v, dtype=np.int64).reshape(n, 3)
                basis = d["basis"].get(code, "")
                est = np.array(d.get("est", {}).get(code, [0] * n), dtype=np.int64)
                dv = d["districts"].get(code)
                split = d.get("split", {}).get(code, [])
                files.append([year, st, len([f for f in files if f[0] == year and f[1] == st]) - 1, code, basis, n, 1 if dv is not None else 0, 1 if code in d.get("est", {}) else 0,
                              1 if code in d.get("split", {}) else 0, len(split), "",
                              json.dumps(d.get("reconciled", {}).get(code), sort_keys=True) if code in d.get("reconciled", {}) else ""])
                if dv is not None:
                    dva = np.array([str(x) for x in dv], dtype=object)
                    has = dva != ""
                    dist_rows["precinct_id"].append(pid[has])
                    dist_rows["office"].append(np.full(int(has.sum()), code, dtype=object))
                    dist_rows["district"].append(dva[has])
                    # a statewide office's district column: placeholders are expected, a real code is listed
                    if code not in DISTRICT_OFFICES and {str(x) for x in dv} - {"", "NA", "000", "STATEWIDE"}:
                        junk_districts.append(f"{st} {year} {code}: {collections.Counter(dv).most_common(2)}")
                else:
                    dva = np.full(n, "", dtype=object)

                if est.size and (est.min() < 0 or est.max() > 100):
                    odd_estimates.append(f"{st} {year} {code}: estimate marks run from {int(est.min())} to {int(est.max())}")
                split_at = np.unique(np.array([r[0] for r in split], dtype=np.int64)) if split else np.array([], dtype=np.int64)
                whole = np.ones(n, dtype=bool)
                whole[split_at] = False

                # the votes filed under each district code: whole precincts, and a split precinct's pieces
                code_sums = collections.defaultdict(lambda: [0, 0])
                if code in DISTRICT_OFFICES:
                    u, inv_u = np.unique(dva.astype(str), return_inverse=True)
                    for i, x in enumerate(u):
                        m = (inv_u == i) & whole
                        code_sums[x][0] += int(votes[m, 0].sum())
                        code_sums[x][1] += int(votes[m, 1].sum())
                    for r in split:
                        code_sums[str(r[1])][0] += r[2]
                        code_sums[str(r[1])][1] += r[3]
                else:
                    code_sums[""] = [int(votes[:, 0].sum()), int(votes[:, 1].sum())]
                resolved, lines = resolve_codes(index, R, year, st, code, code_sums)
                code_lines.extend(lines)

                round_of = {}  # race id -> the round its whole precincts were filed under; its split pieces follow it

                def place_rows(districts, vt, places, es, bucket, extra=None, count=None):
                    """districts: per-row district strings; files rows under each district's race."""
                    keys = districts if code in DISTRICT_OFFICES else np.full(len(districts), "", dtype=object)
                    uniq, inv = np.unique(keys.astype(str), return_inverse=True)
                    rids = np.empty(len(uniq), dtype=object)
                    rnds = np.empty(len(uniq), dtype=object)
                    holders = {}
                    for i, dist in enumerate(uniq):
                        rid, known, _ = resolved[dist]
                        sel = inv == i
                        dsum, rsum = int(vt[sel, 0].sum()), int(vt[sel, 1].sum())
                        # A split precinct's pieces go with the race's whole precincts: on their own a few pieces
                        # are nearest whichever round has the fewer votes (Louisiana 2023 Senate 21: 86 votes).
                        rnd = round_of.get(rid) if extra is not None else None
                        rnd = rnd or (R.closest_round(rid, dsum, rsum) if known and rid in R.race else None) or "general"
                        if extra is None:
                            round_of[rid] = rnd
                        if not known and vt[sel].sum() > 0:
                            unknown[rid] += int(vt[sel].sum())
                        rids[i], rnds[i] = rid, rnd
                        holders[rid] = holders_for(rid, rnd, basis, known)
                        if known:
                            part = vt[sel & count] if count is not None else vt[sel]
                            sums[(rid, rnd)] += int(part.sum())
                            slot_sums[(rid, rnd)] = slot_sums.get((rid, rnd), 0) + part.sum(axis=0)
                    bucket.append(_rows(rids[inv], rnds[inv], places, vt, es, holders, source, extra))

                place_rows(dva, votes, pid, est, main, count=whole)
                if split:
                    sp = np.array([[r[0], r[2], r[3], r[4]] for r in split], dtype=np.int64)
                    sd = np.array([str(r[1]) for r in split], dtype=object)
                    place_rows(sd, sp[:, 1:], pid[sp[:, 0]], est[sp[:, 0]] * 0, pieces, {"district": sd, "piece": np.arange(len(split), dtype=np.int64)})
                    piece_sums = np.zeros((n, 3), dtype=np.int64)
                    np.add.at(piece_sums, sp[:, 0], sp[:, 1:])
                    touched = np.unique(sp[:, 0])
                    gap = int((piece_sums[touched] != votes[touched]).any(axis=1).sum())
                    if gap:
                        piece_gap[(year, st, code)] = gap
            t = _concat(main)
            if t is not None:
                _write(stage, f"precinct_converted/{year}/{st}.parquet", t)
                counts["rows"] += t.num_rows
            t = _concat(pieces, ("district", "piece"))
            if t is not None:
                _write(stage, f"precinct_splits/{year}/{st}.parquet", t)
                counts["piece rows"] += t.num_rows
            if dist_rows["precinct_id"]:
                _write(stage, f"places/precinct_years/{year}/{st}.parquet", pa.table({
                    "precinct_id": pa.array(np.concatenate(dist_rows["precinct_id"]).astype(np.int32), pa.int32()),
                    "office": pa.array(np.concatenate(dist_rows["office"]).astype(str), pa.string()).dictionary_encode(),
                    "district": pa.array(np.concatenate(dist_rows["district"]).astype(str), pa.string()).dictionary_encode(),
                }))
            counts["files"] += 1
        # every file of the state is rebuilt from the staged tables and compared, value for value
        by = collections.defaultdict(list)
        for f in files[first_file:]:
            by[f[0]].append({k: str(v) for k, v in zip(FILE_COLS, f)})
        for year, rows in by.items():
            d = docs[year]
            n_figs += d["n"] * len(d["offices"])
            diffs += compare(d, rebuild(stage, st, str(year), rows))
        return written, {"match_log": match_log, "matched": matched, "coverage": coverage, "taken": taken, "diffs": diffs, "figures": n_figs, "files": files, "problems": problems,
                         "junk_districts": junk_districts, "codes": code_lines, "odd_estimates": odd_estimates, "unknown": unknown, "piece_gap": piece_gap, "counts": counts,
                         "sums": sums, "slot_sums": {k: [int(x) for x in v] for k, v in slot_sums.items()}}

    import precinct_cache as PC
    for st in states:
        key = got = None
        if cache is not None:
            parts = ["converted", PC.code_sig(), st, (sigs or {}).get("races", {}).get(st, ""), (sigs or {}).get("county", {}).get(st, ""), "matched" if yardstick is not None else "as filed",
                     PC.file_sig(os.path.join(root, "public", "precincts", "index", f"{st}.json")), repr(sorted((y, [sorted(r.items()) for r in rows]) for y, rows in accepted.get(st, {}).items()))]
            for path in sorted(glob.glob(os.path.join(built_dir(root), st, "*.json"))):
                parts += ["built", os.path.basename(path), PC.file_sig(path)]
            for folder in ("places/precincts", "precinct_converted/*", "precinct_splits/*", "places/precinct_years/*"):
                for path in sorted(glob.glob(os.path.join(std, folder, f"{st}.parquet"))):
                    parts += [os.path.relpath(path, std), PC.file_sig(path)]
            key = PC.blake(*parts)
            got = cache.get(key, stage)
        if got is None:
            rels, got = one_state(st)
            if cache is not None:
                cache.put(key, stage, rels, got)
        match_log += got["match_log"]; matched += got["matched"]; coverage += got["coverage"]; taken += got["taken"]; diffs += got["diffs"]
        n_figs += got["figures"]
        files += got["files"]; problems += got["problems"]; junk_districts += got["junk_districts"]; code_lines += got["codes"]; odd_estimates += got["odd_estimates"]
        unknown.update(got["unknown"]); piece_gap.update(got["piece_gap"]); counts.update(got["counts"]); sums.update(got["sums"])
        for k, v in got["slot_sums"].items():
            slot_sums[k] = slot_sums.get(k, 0) + np.array(v, dtype=np.int64)
    if cache is not None:
        cache.prune()
    return files, counts, problems, {"match_log": match_log, "matched": matched, "coverage": coverage, "taken": taken, "diffs": diffs, "figures": n_figs,
                                     "unknown": unknown, "piece_gap": piece_gap, "junk_districts": junk_districts, "sums": sums, "slot_sums": slot_sums, "odd_estimates": odd_estimates, "codes": code_lines}


def rebuild(std, st, year, file_rows):
    """One precinct result file as the site holds it, built from the tables under `std`.
    file_rows: the rows of precinct_converted/files.csv for this state and year."""
    def load(rel):
        p = os.path.join(std, rel)
        return pq.read_table(p) if os.path.exists(p) else None

    def col(t, k):
        c = t.column(k).combine_chunks()
        if pa.types.is_dictionary(c.type):
            return np.array(c.dictionary.to_pylist(), dtype=object), c.indices.to_numpy(zero_copy_only=False)
        return c.to_numpy(zero_copy_only=False), None

    head = next(r for r in file_rows if r["office"] == "")
    file_rows = sorted((r for r in file_rows if r["office"]), key=lambda r: int(r["position"]))
    codes = [r["office"] for r in file_rows]
    ids = col(load(f"places/precincts/{st}.parquet"), "precinct_id")[0]
    n, first = len(ids), int(ids[0])

    def code_for(rid):
        """The file's office code a race id is filed under; a special on the same file as the regular race is told apart by the id's ending."""
        parts = rid.split("-")
        if parts[2] == "senate":
            if "USSS" in codes and "USS" in codes:
                return "USSS" if parts[-1] == "special" else "USS"
            return "USSS" if "USSS" in codes else "USS"
        return next(c for c in codes if OFFICE[c] == parts[2])

    def per_row_code(t):
        races, idx = col(t, "race_id")
        return np.array([code_for(r) for r in races], dtype=object)[idx]

    got = {c: np.zeros((n, 3), dtype=np.int64) for c in codes}
    est = {c: np.zeros(n, dtype=np.int64) for c in codes}
    t = load(f"precinct_converted/{year}/{st}.parquet")
    if t is not None:
        code = per_row_code(t)
        place = col(t, "place_id")[0].astype(np.int64) - first
        slots, si = col(t, "slot")
        slot = np.array(["DRO".index(x) for x in slots])[si]
        votes = col(t, "votes")[0].astype(np.int64)
        e = col(t, "estimated")[0].astype(np.int64)
        for c in codes:
            m = code == c
            np.add.at(got[c], (place[m], slot[m]), votes[m])
            est[c][place[m]] = e[m]
    out = {"year": int(year), "st": st, "n": n, "first_pid": first, "offices": {c: got[c].tolist() for c in codes}, "districts": {}, "basis": {r["office"]: r["basis"] for r in file_rows}}
    dy = load(f"places/precinct_years/{year}/{st}.parquet")
    dist = {r["office"]: np.full(n, "", dtype=object) for r in file_rows if r["has_districts"] == "1"}
    if dy is not None:
        offs, oi = col(dy, "office")
        ds, di = col(dy, "district")
        p = col(dy, "precinct_id")[0].astype(np.int64) - first
        for c in dist:
            m = offs[oi] == c
            dist[c][p[m]] = ds[di][m]
    out["districts"] = {c: v.tolist() for c, v in dist.items()}
    if head["has_estimates"] == "1":
        out["est"] = {r["office"]: est[r["office"]].tolist() for r in file_rows if r["has_estimates"] == "1"}
    out["src"] = json.loads(head["sources"])
    if head["has_split"] == "1":
        sp = load(f"precinct_splits/{year}/{st}.parquet")
        out["split"] = {}
        for r in file_rows:
            if r["has_split"] != "1":
                continue
            c, k = r["office"], int(r["split_pieces"])
            have = np.zeros((k, 3), dtype=np.int64)
            at = [None] * k
            if sp is not None and k:
                m = per_row_code(sp) == c
                piece = col(sp, "piece")[0].astype(np.int64)[m]
                slots, si = col(sp, "slot")
                slot = np.array(["DRO".index(x) for x in slots])[si][m]
                np.add.at(have, (piece, slot), col(sp, "votes")[0].astype(np.int64)[m])
                ds, di = col(sp, "district")
                place = col(sp, "place_id")[0].astype(np.int64)[m] - first
                for pc, pl, dd in zip(piece.tolist(), place.tolist(), ds[di][m].tolist()):
                    at[pc] = (pl, dd)
            out["split"][c] = [[a[0], a[1], *h] if a else None for a, h in zip(at, have.tolist())]
    if head["reconciled"]:
        out["reconciled"] = {r["office"]: json.loads(r["reconciled"]) for r in file_rows if r["reconciled"]}
    return out


def compare(d, mine):
    """Differences between a precinct result file and the file rebuilt from the tables, value for value."""
    st, year = d["st"], str(d["year"])
    want = dict(d)
    for k in ("districts", "split"):  # the district of a precinct or piece is text in the tables, whatever the file wrote
        if k == "districts":
            want[k] = {c: [str(x) for x in v] for c, v in d[k].items()}
        elif k in d:
            want[k] = {c: [[r[0], str(r[1]), r[2], r[3], r[4]] for r in v] for c, v in d[k].items()}
    diffs = []
    for k in sorted(set(want) | set(mine)):
        if want.get(k) != mine.get(k):
            if isinstance(want.get(k), dict) and isinstance(mine.get(k), dict):
                diffs += [f"{st} {year} {k} {c}: differs" for c in sorted(set(want[k]) | set(mine[k])) if want[k].get(c) != mine[k].get(c)]
            else:
                diffs.append(f"{st} {year} {k}: differs")
    return diffs


def roundtrip(root, std, file_rows):
    """Rebuilds every precinct result file from the tables and compares it with the file the site holds
    (public/precincts/results/, written from the same tables), value for value: the three sums of every
    precinct and office, the estimate marks, the district lists, the split pieces, and what the file says
    about itself. Returns (files compared, precinct-office figures compared, differences)."""
    import glob
    by = collections.defaultdict(list)
    for r in file_rows:
        by[(r["state"], str(r["year"]))].append({k: str(v) for k, v in r.items()})
    diffs, n_files, n_figs = [], 0, 0
    for path in sorted(glob.glob(os.path.join(root, "public", "precincts", "results", "*", "*.json"))):
        d = json.load(open(path, encoding="utf-8"))
        st, year = d["st"], str(d["year"])
        n_files += 1
        n_figs += d["n"] * len(d["offices"])
        if (st, year) not in by:
            diffs.append(f"{st} {year}: no tables")
            continue
        diffs += compare(d, rebuild(std, st, year, by.pop((st, year))))
    diffs += [f"{st} {year}: tables and no file" for st, year in sorted(by)]
    return n_files, n_figs, diffs
