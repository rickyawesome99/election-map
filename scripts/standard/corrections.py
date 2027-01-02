"""Corrections (data/edits/corrections.csv) applied by the build.

A correction names one figure: a level (total, county, district or precinct), a race and round, a place (every
level but total), and whose votes: a candidate's standard name, "slot D" / "slot R" / "slot O" (the rows on
that side), or "all votes" (the race's total_votes at total level; every row of the place at the other levels).
It is tied to a source and an old value:

  on file     the figure already equals `new` (the source file itself was corrected)
  applied     the figure equals `old`, sits on one row and comes from the named source: the build writes `new`
  set aside   anything else (the source or the value changed since the correction was made); listed in the report

`new` = "absent" takes the line out (applied when the one line on file still holds `old`). A line cannot be
added by a correction: a candidate missing from a result is added in the source file.

A total-level correction to a candidate in the deciding round also moves the race's total_votes by the same
amount, unless the race has an "all votes" correction of its own.

Place, by level: county = the 5-digit county id; district = the district id, or `id@map` when the race is on
file for that district on more than one map (district rows are matched on `source` as well, because several
file families hold the same race); precinct = the base precinct id.
"""
import collections
import os

LEVELS = ("total", "county", "district", "precinct")

# What the build did with each correction it applied, for the report and data/standard/corrections_applied.csv.
APPLIED = []
APPLIED_COLS = ["id", "level", "race_id", "round", "place_id", "candidate", "source", "old", "new"]


def _num(v):
    try:
        return int(v)
    except (TypeError, ValueError):
        return None


def _log(c):
    APPLIED.append([c["id"], c["level"], c["race_id"], c["round"], c["place_id"], c["candidate"], c["source"], c["old"], c["new"]])


def apply(level, corrections, rows, col, races=None, race_col=None):
    """rows: lists; col: name -> index. Returns (on_file, applied, set_aside messages). `rows` is changed in
    place (a line taken out is removed from the list)."""
    mine = [c for c in corrections if c["level"] == level]
    if not mine:
        return 0, 0, []
    by = collections.defaultdict(list)
    for r in rows:
        by[(r[col["race_id"]], r[col["round"]], r[col["place_id"]] if "place_id" in col else "")].append(r)
    race_by = {r[race_col["race_id"]]: r for r in races} if races is not None else {}
    own_total = {c["race_id"] for c in mine if c["candidate"] == "all votes"}
    on_file = applied = 0
    aside, gone = [], set()
    for c in mine:
        new, old, who = _num(c["new"]), _num(c["old"]), c["candidate"]
        place, _, on_map = c["place_id"].partition("@")
        group = [r for r in by.get((c["race_id"], c["round"], place), []) if id(r) not in gone]
        if level == "district":
            group = [r for r in group if r[col["source"]] == c["source"] and (not on_map or str(r[col["map"]]) == on_map)]
            if not on_map and len({r[col["map"]] for r in group}) > 1:
                aside.append(f"{c['id']}: {c['race_id']} {place} is on file on several maps; name one as {place}@map")
                continue
        if who == "all votes" and level == "total":
            race = race_by.get(c["race_id"])
            now = _num(race[race_col["total_votes"]]) if race else None
            if now == new:
                on_file += 1
            elif now == old and race is not None:
                race[race_col["total_votes"]] = new
                applied += 1
                _log(c)
            else:
                aside.append(f"{c['id']}: {c['race_id']} total is {now}, correction is {old} -> {new}")
            continue
        if who == "all votes":
            hit = group
        elif who.startswith("slot "):
            hit = [r for r in group if r[col["slot"]] == who[5:]]
        else:
            hit = [r for r in group if r[col["candidate"]] == who]
        now = sum(_num(r[col["votes"]]) or 0 for r in hit)
        one = len(hit) == 1 and now == old and hit[0][col["source"]] == c["source"]
        if c["new"] == "absent":
            if not hit:
                on_file += 1
                continue
            if not one:
                aside.append(f"{c['id']}: {c['race_id']} {place} {who} is on file with {now}, correction takes out a line of {c['old']}")
                continue
            gone.add(id(hit[0]))
            delta = -now
        elif now == new and (hit or new == 0):
            on_file += 1
            continue
        elif one and new is not None:
            hit[0][col["votes"]] = new
            delta = new - now
        else:
            src = "" if not hit or all(r[col["source"]] == c["source"] for r in hit) else f" (its source on file is {hit[0][col['source']]}, the correction names {c['source']})"
            aside.append(f"{c['id']}: {c['race_id']} {place} {who} is {now if hit else 'not on file'}, correction is {c['old']} -> {c['new']}{src}")
            continue
        applied += 1
        _log(c)
        race = race_by.get(c["race_id"])
        if level == "total" and race is not None and c["race_id"] not in own_total and c["round"] == race[race_col["deciding_round"]] and _num(race[race_col["total_votes"]]) is not None:
            race[race_col["total_votes"]] = _num(race[race_col["total_votes"]]) + delta
    if gone:
        rows[:] = [r for r in rows if id(r) not in gone]
    return on_file, applied, aside


def drop_carried(carried, cols, level, kinds):
    """A printed figure kept "as on file" (a percentage, a margin, a total) belongs to the votes it was printed
    from. Once a correction has changed those votes it is dropped, and the figure is worked out from the rows.
    `carried`: lists with the columns `cols`. Returns the kept rows and how many were dropped."""
    ix = {c: i for i, c in enumerate(cols)}
    hit = set()
    for a in APPLIED:
        if a[1] == level:
            place, _, on_map = a[4].partition("@")
            hit.add((a[2], a[3], place) if "place_id" in ix else a[2])
    if not hit:
        return carried, 0
    keep = [c for c in carried if not (c[ix["field"]] in kinds and ((c[ix["race_id"]], c[ix["round"]], c[ix["place_id"]]) if "place_id" in ix else c[ix["race_id"]]) in hit)]
    return keep, len(carried) - len(keep)


def apply_precinct(corrections, stage, std, write):
    """Corrections to the converted precinct layer (precinct_converted/{year}/{ST}.parquet). Only the files a
    correction names are opened; a file not staged by this build (a short build) is taken from the accepted
    folder. A precinct split between districts is corrected in the source file, not here: its pieces are
    their own rows. `write(rel, table)` writes a staged table."""
    mine = [c for c in corrections if c["level"] == "precinct"]
    if not mine:
        return 0, 0, []
    import numpy as np
    import pyarrow as pa
    import pyarrow.parquet as pq
    by_file = collections.defaultdict(list)
    for c in mine:
        p = c["race_id"].split("-")
        by_file[f"precinct_converted/{p[0]}/{p[1]}.parquet"].append(c)
    on_file = applied = 0
    aside = []
    for rel, cs in sorted(by_file.items()):
        path = os.path.join(stage, rel) if os.path.exists(os.path.join(stage, rel)) else os.path.join(std, rel)
        if not os.path.exists(path):
            aside += [f"{c['id']}: no precinct table {rel}" for c in cs]
            continue
        t = pq.read_table(path)
        text = {k: np.array(t[k].cast(pa.string()).to_pylist(), dtype=object) for k in ("race_id", "round", "candidate", "slot", "source")}
        place = np.array(t["place_id"].to_pylist())
        votes = np.array(t["votes"].to_pylist(), dtype=np.int64)
        split_rel = rel.replace("precinct_converted", "precinct_splits")
        split_path = next((p_ for p_ in (os.path.join(stage, split_rel), os.path.join(std, split_rel)) if os.path.exists(p_)), None)
        pieces = set()
        if split_path:
            s = pq.read_table(split_path, columns=["race_id", "place_id"])
            pieces = set(zip(s["race_id"].cast(pa.string()).to_pylist(), s["place_id"].to_pylist()))
        keep = np.ones(len(votes), dtype=bool)
        changed = False
        for c in cs:
            new, old, who = _num(c["new"]), _num(c["old"]), c["candidate"]
            pid = _num(c["place_id"])
            m = keep & (text["race_id"] == c["race_id"]) & (text["round"] == c["round"]) & (place == pid)
            if who.startswith("slot "):
                m &= text["slot"] == who[5:]
            elif who != "all votes":
                m &= text["candidate"] == who
            idx = np.nonzero(m)[0]
            now = int(votes[idx].sum())
            if (c["race_id"], pid) in pieces:
                aside.append(f"{c['id']}: {c['race_id']} precinct {pid} is split between districts; correct the source file")
            elif c["new"] == "absent" and not len(idx):
                on_file += 1
            elif c["new"] != "absent" and now == new and (len(idx) or new == 0):
                on_file += 1
            elif len(idx) == 1 and now == old and text["source"][idx[0]] == c["source"] and (new is not None or c["new"] == "absent"):
                if c["new"] == "absent":
                    keep[idx[0]] = False
                else:
                    votes[idx[0]] = new
                applied += 1
                changed = True
                _log(c)
            else:
                aside.append(f"{c['id']}: {c['race_id']} precinct {c['place_id']} {who} is {now if len(idx) else 'not on file'}, correction is {c['old']} -> {c['new']}")
        if changed:
            t = t.set_column(t.schema.get_field_index("votes"), "votes", pa.array(votes, t.schema.field("votes").type))
            if not keep.all():
                t = t.filter(pa.array(keep))
            write(rel, t)
    return on_file, applied, aside


def apply_before_third(corrections, rows, races, other):
    """County corrections to the "Other candidates" row of the races in `races` (those that name third candidates
    in their counties, data-entry/county_third_candidates.csv), applied before the named candidates are taken out
    of that row: the correction gives the whole other vote of the county, the named candidates come out of it.
    Applied where the one row holds `old` (its source is not matched here: rows are labelled later); returns the
    ids applied, which the county pass then leaves alone. `rows` are the county rows as lists, changed in place."""
    by = collections.defaultdict(list)
    for r in rows:
        if r[4] == other and r[0] in races:
            by[(r[0], r[1], r[2])].append(r)
    done = set()
    for c in corrections:
        if c["level"] != "county" or c["candidate"] != other or c["race_id"] not in races:
            continue
        hit = by.get((c["race_id"], c["round"], c["place_id"]), [])
        new = _num(c["new"])
        if len(hit) == 1 and new is not None and hit[0][7] == _num(c["old"]):
            hit[0][7] = new
            done.add(c["id"])
            _log(c)
    return done
