"""Phase 4, third part: how reported precinct votes were moved onto the base precincts.

Reads the record the precinct builders leave when they build a state, year and office
(scripts/precincts/crosswalk_log.py -> data-entry/precincts/crosswalk/{year}/{ST}/) and writes

  places/precinct_crosswalk/{year}/{ST}/units.parquet        office, district, side, reported_id, county_id, jurisdiction,
                                                             name, shape, grp, votes
  places/precinct_crosswalk/{year}/{ST}/spread.parquet       office, grp, side, shape, share, how
  places/precinct_crosswalk/{year}/{ST}/moves.parquet        office, district, side, shape, votes
  places/precinct_crosswalk/{year}/{ST}/shape_votes.parquet  office, side, shape, votes
  places/precinct_crosswalk/{year}/{ST}/lines.parquet        office, shape, precinct_id, share, real_split
  places/precinct_crosswalk/{year}/{ST}/built.parquet        office, precinct_id, d, r, o
  places/precinct_crosswalk/{year}/{ST}/after.parquet        office, precinct_id, d, r, o
  places/precinct_crosswalk/files.csv                        one line per state, year and office on record

Only state-years rebuilt since 2026-12-22 have a record (the user's option A): none of the 414 files
that existed then. The steps, in order: a reported precinct's votes go to the shape it matched (`units`
with a shape) or into a group (`grp`) whose votes are spread over shapes by `spread`, a share per side;
`moves` are votes shifted between touching shapes afterwards; `shape_votes` are votes that arrived as
columns on the shape file; `lines` carries shapes onto base precincts by 2020 block population (no rows
when the shapes are the base precincts); each side is then rounded to its total by largest remainder,
which is `built`. `after` is the site's file minus `built`: everything a later script changed
(the match to certified totals, precinct_match.py; before 2026-12-23 reconcile_to_certified.py and the
correct_site_* scripts). side: d, r, o.

Checked here: the steps give back `built` (the rounding can fall one vote differently where two
precincts tie, so a difference of one with equal totals is counted apart).
"""
import json
import os

import numpy as np
import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq

import precinct as P

FILE_COLS = ["year", "state", "office", "builder", "variant", "source", "shape_source", "written", "shapes", "reported_units",
             "units_with_id", "votes_in", "votes_matched", "votes_spread", "votes_moved", "built_votes", "rebuilt_exact",
             "rebuilt_one_off", "rebuilt_differ", "changed_after_precincts", "changed_after_votes"]
SIDE = np.array(["d", "r", "o"], dtype=object)


def record_dir(root):
    return os.environ.get("PRECINCT_CROSSWALK_DIR") or os.path.join(root, "data-entry", "precincts", "crosswalk")


def _largest_remainder(x, total):
    f = np.floor(x).astype(np.int64)
    short = int(total - f.sum())
    if short > 0:
        f[np.argsort(-(x - f))[:short]] += 1
    return f


def _read(folder, office, name):
    path = os.path.join(folder, f"{office}.{name}.parquet")
    return pd.read_parquet(path) if os.path.exists(path) else None


def _table(df, ints=(), floats=(), bools=()):
    cols = {}
    for c in df.columns:
        if c in ints:
            cols[c] = pa.array(df[c].to_numpy(), pa.int32())
        elif c in floats:
            cols[c] = pa.array(df[c].to_numpy(), pa.float64())
        elif c in bools:
            cols[c] = pa.array(df[c].to_numpy(), pa.bool_())
        else:
            cols[c] = pa.array(df[c].astype(str), pa.string()).dictionary_encode()
    return pa.table(cols)


def rebuild(meta, units, spread, moves, shapes, lines):
    """The builder's steps again, from the record: (3, n) votes per side and base precinct."""
    if "within each district" in meta.get("rounding", "") and units is not None and shapes is None and lines is None:
        # 2026 (since 2026-12-31): each district is rounded to its own total and a precinct is the sum of its districts' parts
        whole, out = {**meta, "rounding": ""}, np.zeros((3, meta["n"]), dtype=np.int64)
        for d in sorted(set(units["district"].astype(str))):
            mine = units[units["district"].astype(str) == d]
            part = spread[spread["grp"].isin(set(mine["grp"]))] if spread is not None else None
            moved = moves[moves["district"].astype(str) == d] if moves is not None else None
            out += rebuild(whole, mine, part, moved, None, None)
        return out
    n, nshape = meta["n"], meta["shapes"]
    arr = np.zeros((3, nshape))
    if shapes is not None:
        np.add.at(arr, (shapes["side"].to_numpy(), shapes["shape"].to_numpy()), shapes["votes"].to_numpy())
    if units is not None:
        m = units[units["shape"] >= 0]
        np.add.at(arr, (m["side"].to_numpy(), m["shape"].to_numpy()), m["votes"].to_numpy())
        if spread is not None:
            g = units[units["grp"] >= 0].groupby(["grp", "side"])["votes"].sum().rename("v").reset_index()
            s = spread.merge(g, on=["grp", "side"], how="left")
            np.add.at(arr, (s["side"].to_numpy(), s["shape"].to_numpy()), (s["v"].fillna(0) * s["share"]).to_numpy())
    if moves is not None:
        np.add.at(arr, (moves["side"].to_numpy(), moves["shape"].to_numpy()), moves["votes"].to_numpy())
    out = np.zeros((3, n), dtype=np.int64)
    for c in range(3):
        acc = np.zeros(n)
        if lines is None:
            acc[:nshape] = arr[c][:n]
        else:
            np.add.at(acc, lines["precinct"].to_numpy(), arr[c][lines["shape"].to_numpy()] * lines["share"].to_numpy())
        out[c] = _largest_remainder(acc, int(round(arr[c].sum())))
    return out


def _site_file(stage, std, st, year):
    """The precinct result file as the build has it: from the tables just staged, or the accepted ones when the precinct step was skipped."""
    import csv
    import precinct as P
    for where in (stage, std):
        path = os.path.join(where, "precinct_converted", "files.csv")
        if os.path.exists(path):
            rows = [r for r in csv.DictReader(open(path, encoding="utf-8")) if r["state"] == st and r["year"] == str(year)]
            return P.rebuild(where, st, str(year), rows) if rows else {"offices": {}}
    return {"offices": {}}


def crosswalk(root, stage, std):
    """Returns (file rows, counts, problems)."""
    base = record_dir(root)
    files, problems = [], []
    counts = {"state-years": 0, "offices": 0, "unit rows": 0}
    years = sorted(y for y in os.listdir(base) if y.isdigit()) if os.path.isdir(base) else []
    for year in years:
        for st in sorted(os.listdir(os.path.join(base, year))):
            folder = os.path.join(base, year, st)
            offices = sorted(f[:-5] for f in os.listdir(folder) if f.endswith(".json"))
            if not offices:
                continue
            site = _site_file(stage, std, st, year)
            rep = None
            for where in (stage, std):
                p = os.path.join(where, "places", "precincts_reported", year, f"{st}.parquet")
                if os.path.exists(p):
                    rep = pq.read_table(p).to_pandas()
                    rep = pd.DataFrame({"county": rep["county_id"].astype(str), "jurisdiction": rep["jurisdiction"].astype(str).str.upper().str.strip(),
                                        "precinct": rep["name"].astype(str).str.upper().str.strip(), "reported_id": rep["reported_id"].astype(str)}).drop_duplicates(["county", "jurisdiction", "precinct"])
                    break
            out = {k: [] for k in ("units", "spread", "moves", "shape_votes", "lines", "built", "after")}
            for office in offices:
                meta = json.load(open(os.path.join(folder, f"{office}.json")))
                units, spread, moves, shapes, lines, built, names = (_read(folder, office, k) for k in ("units", "spread", "moves", "shapes", "lines", "built", "unit_names"))
                first, n = meta["first_pid"], meta["n"]
                b = np.zeros((3, n), dtype=np.int64)
                if built is not None:
                    b[:, built["precinct"].to_numpy()] = built[["d", "r", "o"]].to_numpy().T
                again = rebuild(meta, units, spread, moves, shapes, lines)
                diff = np.abs(again - b)
                one_off = int(((diff.max(axis=0) == 1)).sum()) if (again.sum(axis=1) == b.sum(axis=1)).all() else 0
                differ = int((diff.max(axis=0) > 0).sum()) - one_off
                if differ:
                    problems.append(f"{st} {year} {office}: {differ} precincts not rebuilt from the recorded steps")
                now = np.array(site["offices"].get(office) or np.zeros((n, 3)), dtype=np.int64).T
                after = now - b if now.shape == b.shape else np.zeros_like(b)
                if now.shape != b.shape:
                    problems.append(f"{st} {year} {office}: the site's file has {now.shape[1]} precincts, the record {n}")
                with_id = 0
                if units is not None:
                    u = units.merge(names, on="mk", how="left") if names is not None else units.assign(county="", jurisdiction="", precinct="")
                    u = u.merge(rep, on=["county", "jurisdiction", "precinct"], how="left") if rep is not None else u.assign(reported_id=np.nan)
                    with_id = int(u.loc[u["reported_id"].notna(), "mk"].nunique())
                    out["units"].append(pd.DataFrame({"office": office, "district": u["district"], "side": SIDE[u["side"].to_numpy()], "reported_id": u["reported_id"].fillna(""),
                                                      "county_id": u["county"].fillna(""), "jurisdiction": u["jurisdiction"].fillna(""), "name": u["precinct"].fillna(""),
                                                      "shape": u["shape"], "grp": u["grp"], "votes": u["votes"]}))
                if spread is not None:
                    out["spread"].append(pd.DataFrame({"office": office, "grp": spread["grp"], "side": SIDE[spread["side"].to_numpy()], "shape": spread["shape"], "share": spread["share"], "how": spread["how"]}))
                if moves is not None:
                    out["moves"].append(pd.DataFrame({"office": office, "district": moves["district"], "side": SIDE[moves["side"].to_numpy()], "shape": moves["shape"], "votes": moves["votes"]}))
                if shapes is not None:
                    out["shape_votes"].append(pd.DataFrame({"office": office, "side": SIDE[shapes["side"].to_numpy()], "shape": shapes["shape"], "votes": shapes["votes"]}))
                if lines is not None:
                    out["lines"].append(pd.DataFrame({"office": office, "shape": lines["shape"], "precinct_id": lines["precinct"] + first, "share": lines["share"], "real_split": lines["real_split"]}))
                keep = np.flatnonzero(b.any(axis=0))
                out["built"].append(pd.DataFrame({"office": office, "precinct_id": keep + first, "d": b[0, keep], "r": b[1, keep], "o": b[2, keep]}))
                ch = np.flatnonzero(after.any(axis=0))
                if len(ch):
                    out["after"].append(pd.DataFrame({"office": office, "precinct_id": ch + first, "d": after[0, ch], "r": after[1, ch], "o": after[2, ch]}))
                matched = float(units.loc[units["shape"] >= 0, "votes"].sum()) if units is not None else 0.0
                spread_v = float(units.loc[units["grp"] >= 0, "votes"].sum()) if units is not None else 0.0
                files.append([year, st, office, meta.get("builder", ""), meta.get("variant", ""), meta.get("src", ""), meta.get("shape_source", ""), meta.get("written", ""), meta["shapes"],
                              int(units["mk"].nunique()) if units is not None else 0, with_id,
                              int(round(matched + spread_v + (float(shapes["votes"].sum()) if shapes is not None else 0.0))), int(round(matched)), int(round(spread_v)),
                              int(round(float(moves.loc[moves["votes"] > 0, "votes"].sum()))) if moves is not None else 0, int(b.sum()),
                              int(n - one_off - differ), one_off, differ, int(len(ch)), int(np.abs(after).sum())])
                counts["offices"] += 1
                counts["unit rows"] += 0 if units is None else len(units)
            rel = f"places/precinct_crosswalk/{year}/{st}"
            ints = ("shape", "grp", "precinct_id", "d", "r", "o")
            for name, parts in out.items():
                if parts:
                    P._write(stage, f"{rel}/{name}.parquet", _table(pd.concat(parts, ignore_index=True), ints=ints, floats=("votes", "share"), bools=("real_split",)))
            counts["state-years"] += 1
    return files, counts, problems
