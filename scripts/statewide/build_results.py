#!/usr/bin/env python3
"""Statewide and county results for every tracked statewide race, 2016-2026.

For each race in data/statewideOffices.json marked `tracked`, try the county sources in order
(MEDSL precinct roll-up, civicAPI, Louisiana's Secretary of State workbooks, OpenElections, Wikipedia's by-county table), keep the first whose statewide
shares agree with the researched result, and write:

  data-entry/statewide/statewide_races.csv           one row per race: candidates, slots, totals, source, status
  data-entry/statewide/statewide_county_results.csv  one row per race and county
  data-entry/statewide/coverage.md                   what was found, what was not, and why

The two candidates sit in the site's dem/rep SLOTS (as Senate and Governor do): a Democrat against
a Republican fills them plainly; an independent or third-party candidate takes the slot of the major
party that did not run; two candidates of one party put the loser in the other slot. dem_party /
rep_party record who is really there.

status: `ok`        county rows found and the winner's statewide share is within 1 point of the research
        `check`     county rows found but the share is 1-3 points off, or a few counties are missing (kept, flagged)
        `no_county` no usable county source; shares are the researched ones, vote counts blank

  python3 scripts/statewide/build_results.py            # all races
  python3 scripts/statewide/build_results.py TX 2022    # filter by state and/or year
"""
import csv
import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import sources as S  # noqa: E402
from races import OFFICES, ROOT, tracked_races  # noqa: E402

OUT = ROOT / "data-entry" / "statewide"
OK_TOL, CHECK_TOL = 1.0, 3.0


def side(p):
    parts = (p or "").upper().replace(" ", "").split("/")
    return "D" if "D" in parts else "R" if "R" in parts else "I"


def slots(race):
    """(dem slot, rep slot), each None or ("winner" | "runner", party D/R/I)."""
    w, l = side(race.winner_party), side(race.runner_up_party) if race.runner_up else None
    W = lambda p=None: ("winner", p or w)
    L = lambda p=None: ("runner", p or l)
    if l is None:
        return (None, W()) if w == "R" else (W(), None)
    if w == "D" and l == "R": return W(), L()
    if w == "R" and l == "D": return L(), W()
    if w == "R": return L(), W()          # R beat an independent, a third party or another R
    if w == "D": return W(), L()          # D beat an independent, a third party or another D
    return (L(), W()) if l == "D" else (W(), L())   # an independent won


def tally(race, found):
    """Roll a source's county rows into winner / runner-up / other votes."""
    counties, tot = {}, Counter()
    labels = found.labels()
    win = S.matches(race.winner, labels)
    run = (S.matches(race.runner_up, labels) - win) if race.runner_up else set()
    for fips, cv in found.counties.items():
        w = sum(v for c, v in cv.items() if c in win)
        r = sum(v for c, v in cv.items() if c in run)
        t = sum(cv.values())
        if t <= 0:
            continue
        counties[fips] = (w, r, t - w - r)
        tot["w"] += w; tot["r"] += r; tot["t"] += t
    return counties, tot


def judge(race, tot):
    if not tot["t"]:
        return "empty", None
    wp = tot["w"] / tot["t"] * 100
    if race.winner_pct is None:
        return ("ok" if tot["w"] > tot["r"] else "wrong_winner"), wp
    d = abs(wp - race.winner_pct)
    if tot["w"] < tot["r"]:
        return "wrong_winner", wp
    return ("ok" if d <= OK_TOL else "check" if d <= CHECK_TOL else "off"), wp


def top_of_ticket():
    """(state, year) -> the largest vote total among that year's presidential, Senate and governor races on the site."""
    out = {}
    for name in ("president_past_results.csv", "senate_past_results.csv", "governor_past_results.csv"):
        for r in csv.DictReader(open(ROOT / "data-entry" / name, newline="")):
            try:
                t = int(str(r["total_votes"]).replace(",", ""))
            except ValueError:
                continue
            k = (r["state_abbr"], int(r["year"]))
            out[k] = max(out.get(k, 0), t)
    return out


TURNOUT_MAX = 1.15   # a down-ballot race cannot draw this many times the top of the ticket


def turnout_guard(race, found, counties, tot, ref):
    """A source can hold every vote two or three times (precinct rows beside a county total row, or one row per
    vote type beside their sum): the shares are right and the counts are not. With no researched count to test
    against (2016+ research is shares only), the total is compared with the state's top-of-ticket turnout that
    year. Over TURNOUT_MAX of it: if at least nine counties in ten have a winner count that is a multiple of k and the total divided by k
    fits, the counts are divided by k; otherwise the source is refused. Returns (counties, tot, verdict or None)."""
    if not ref or tot["t"] <= TURNOUT_MAX * ref:
        return counties, tot, None
    for k in (2, 3, 4):
        vals = [w for w, _, _ in counties.values() if w > 0]
        exact = sum(1 for v in vals if v % k == 0)
        if vals and exact >= 0.9 * len(vals) and tot["t"] / k <= TURNOUT_MAX * ref:
            counties = {f: (round(w / k), round(r / k), round(o / k)) for f, (w, r, o) in counties.items()}
            tot = Counter(w=sum(c[0] for c in counties.values()), r=sum(c[1] for c in counties.values()), t=sum(sum(c) for c in counties.values()))
            found.detail += f"; each county's count is in the source {k} times and is divided by {k}" + (f" ({len(vals) - exact} counties are not an exact multiple and are rounded)" if exact < len(vals) else "")
            return counties, tot, None
    return counties, tot, "inflated"


def main():
    # A filtered run (states and/or years) prints only. With --write it also writes: the races it did not build
    # are carried over from the files as they stand (as 2012-2015 always are), so "2026 --write" after a new
    # 2026 state file takes a fraction of the full run. A full run rebuilds everything.
    write_part = "--write" in sys.argv[1:]
    args = [a for a in sys.argv[1:] if a != "--write"]
    want_state = {a for a in args if a.isalpha()}
    want_year = {int(a) for a in args if a.isdigit()}
    office_sources = {(st, o["office"]): o["sources"] for st, d in json.loads(OFFICES.read_text()).items() for o in d["offices"]}
    counties_in_state = Counter(v[:2] for v in {f for m in S._fips_map().values() for f in m.values()})
    state_fips = {st: next(iter(m.values()))[:2] for st, m in S._fips_map().items() if m}

    # 2012-2015 races are built by scripts/project2012/build-statewide-2012-2015.py (no MEDSL or civicAPI that far
    # back, and researched vote counts in place of rounded shares); their rows are carried over untouched.
    races = [r for r in tracked_races() if r.year >= 2016 and (not want_state or r.state in want_state) and (not want_year or r.year in want_year)]
    built = {r.race_id for r in races}
    early = {name: [x for x in csv.DictReader(open(OUT / name, newline="")) if int(x["year"]) < 2016 or x["race_id"] not in built] for name in ("statewide_races.csv", "statewide_county_results.csv")}
    old_lines = {}   # the coverage list's line for each race carried over
    if (want_state or want_year) and write_part:
        for line in (OUT / "coverage.md").read_text().split("\n"):
            if line.startswith("- "):
                old_lines[line[2:].split(" ", 1)[0]] = line
    turnout = top_of_ticket()
    race_rows, county_rows, log = [], [], []
    for race in sorted(races, key=lambda r: (r.state, r.seat_id, r.year, r.special)):
        tried, chosen = [], None
        patch = S.state_patch(race)
        # Nobody voted in these (the winner was unopposed and off the ballot), so a source can only match someone else of the
        # same surname: OpenElections once gave Dana Murphy (OK Corporation Commission 2016) the Senate Libertarian's votes.
        no_vote = "no vote was held" in (race.note or "").lower()
        for name, fn in (("state", lambda: S.state_file(race)), ("medsl", lambda: S.medsl(race)), ("ap", lambda: S.ap(race)), ("civicapi", lambda: S.civicapi(race)), ("la_sos", lambda: S.louisiana(race)), ("in_sos", lambda: S.indiana(race)), ("vest", lambda: S.vest(race)), ("openelections", lambda: S.openelections(race)), ("wikipedia", lambda: S.wikipedia(race, office_sources[(race.state, race.office)]))):
            if no_vote:
                tried.append("no vote was held"); break
            if name == "medsl" and (race.year % 2 or race.year > 2024):
                continue
            found = fn()
            if not found:
                tried.append(f"{name}: not found"); continue
            # Counties this source lacks, read from the state's own returns (raw/state_files/*.patch.csv).
            added = [f for f, cv in patch.items() if sum(found.counties.get(f, {}).values()) <= 0]
            for f in added:
                found.counties[f] = patch[f]
            if added:
                found.detail += f"; {len(added)} count{'y' if len(added) == 1 else 'ies'} added from the state's returns"
            counties, tot = tally(race, found)
            counties, tot, refused = turnout_guard(race, found, counties, tot, turnout.get((race.state, race.year)))
            verdict, wp = judge(race, tot)
            if refused and verdict in ("ok", "check"):
                verdict = refused
            n_expected = counties_in_state.get(state_fips.get(race.state, ""), 0)
            # A source that covers only part of the state can match the statewide share by accident.
            if verdict in ("ok", "check") and n_expected and len(counties) < 0.95 * n_expected:
                verdict = "partial"
            elif verdict == "ok" and n_expected and len(counties) < n_expected:
                verdict = "check"   # a few counties missing: usable, but the statewide votes fall short
            tried.append(f"{name}: {verdict}, {len(counties)}/{n_expected} counties, winner {wp:.1f}% vs {race.winner_pct}" if wp is not None else f"{name}: {verdict}")
            if verdict in ("ok", "check") and (chosen is None or (chosen[0] == "check" and verdict == "ok")):
                chosen = (verdict, found, counties, tot)
                if verdict == "ok":
                    break
        d, r = slots(race)
        name_of = {"winner": race.winner, "runner": race.runner_up}
        row = {
            "race_id": race.race_id, "seat_id": race.seat_id, "state": race.state, "office": race.office, "office_slug": race.office_slug, "seat": race.seat,
            "year": race.year, "date": race.date, "special": int(race.special),
            "dem_candidate": name_of[d[0]] if d else "", "dem_party": d[1] if d else "", "dem_party_label": (race.winner_party if d and d[0] == "winner" else race.runner_up_party or "") if d else "",
            "rep_candidate": name_of[r[0]] if r else "", "rep_party": r[1] if r else "", "rep_party_label": (race.winner_party if r and r[0] == "winner" else race.runner_up_party or "") if r else "",
            "winner_slot": "dem" if d and d[0] == "winner" else "rep",
        }
        pick = lambda slot, w, ru: (w if slot and slot[0] == "winner" else ru if slot else 0)
        if chosen:
            verdict, found, counties, tot = chosen
            dv, rv = pick(d, tot["w"], tot["r"]), pick(r, tot["w"], tot["r"])
            row.update(dem_votes=dv, rep_votes=rv, total_votes=tot["t"], dem_pct=round(dv / tot["t"] * 100, 2), rep_pct=round(rv / tot["t"] * 100, 2),
                       counties=len(counties), source=found.source, status=verdict, source_detail=found.detail)
            for fips, (w, ru, oth) in sorted(counties.items()):
                cd, cr = pick(d, w, ru), pick(r, w, ru)
                county_rows.append({"race_id": race.race_id, "state": race.state, "year": race.year, "county_fips": fips, "dem_votes": cd, "rep_votes": cr, "oth_votes": w + ru + oth - cd - cr, "total_votes": w + ru + oth})
        else:
            wpct, rpct = race.winner_pct, race.runner_up_pct
            row.update(dem_votes="", rep_votes="", total_votes="", dem_pct=pick(d, wpct, rpct) or 0 if wpct is not None else "", rep_pct=pick(r, wpct, rpct) or 0 if wpct is not None else "",
                       counties=0, source="research", status="no_county", source_detail="no vote was held or no count is on file" if no_vote else "shares from data/statewideOffices.json; no county source matched")
        row["note"] = race.note
        race_rows.append(row)
        log.append((race, row["status"], row["source"], tried))

    if write_part or not (want_state or want_year):
        with open(OUT / "statewide_races.csv", "w", newline="") as f:
            w = csv.DictWriter(f, fieldnames=list(race_rows[0].keys())); w.writeheader()
            w.writerows(sorted(race_rows + early["statewide_races.csv"], key=lambda x: (x["state"], x["seat_id"], int(x["year"]), int(x["special"]))))
        with open(OUT / "statewide_county_results.csv", "w", newline="") as f:
            w = csv.DictWriter(f, fieldnames=list(county_rows[0].keys())); w.writeheader(); w.writerows(sorted(county_rows + early["statewide_county_results.csv"], key=lambda x: (x["race_id"], x["county_fips"])))   # the order the file is kept in
        # One entry per race from 2016 on, in the order of the full run: built here, or carried over with its old line.
        new_line = {race.race_id: f"- {race.race_id} ({race.winner} {race.winner_party} {race.winner_pct}): " + "; ".join(tried) for race, _, _, tried in log}
        entries = sorted([x for x in race_rows + early["statewide_races.csv"] if int(x["year"]) >= 2016], key=lambda x: (x["state"], x["seat_id"], int(x["year"]), int(x["special"])))
        by = defaultdict(list)
        for x in entries:
            by[x["status"]].append(x)
        lines = ["# Statewide race results: coverage", "", f"{len(entries)} tracked races. " + ", ".join(f"{k}: {len(v)}" for k, v in sorted(by.items())) + ".",
                 "", "By source: " + ", ".join(f"{k} {n}" for k, n in Counter(x["source"] for x in entries).most_common()) + ".", ""]
        for status in ("no_county", "check"):
            lines += [f"## {status}", ""]
            for x in by.get(status, []):
                line = new_line.get(x["race_id"]) or old_lines.get(x["race_id"])
                if not line:
                    sys.exit(f"{x['race_id']}: carried over with status {status} but the coverage list has no line for it; run without a filter")
                lines.append(line)
            lines.append("")
        (OUT / "coverage.md").write_text("\n".join(lines))
    c = Counter((s, src) for _, s, src, _ in log)
    for k, n in sorted(c.items()): print(k, n)
    if (want_state or want_year) and not write_part:
        for race, status, source, tried in log:
            print(f"{race.race_id:60} {status:10} {source:9} | " + "; ".join(tried))
    elif write_part:
        print(f"wrote {len(race_rows)} races built here; {len(early['statewide_races.csv'])} carried over")
    else:
        yc = defaultdict(Counter)
        for race, status, _, _ in log: yc[race.year][status] += 1
        for y in sorted(yc): print(y, dict(yc[y]))


if __name__ == "__main__":
    main()
