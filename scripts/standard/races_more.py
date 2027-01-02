"""Races and certified totals (phase 2), the other three sources:

- `results_2026`: the 2026 official-results tables (data-entry/results-2026/races.csv, candidates.csv)
- `statewide`:    the tracked statewide offices (data-entry/statewide/statewide_races.csv)
- `specials`:     the special-election list (data-entry/specials/special_elections.csv and its county rows)

Each returns races, totals, aliases, problems, and each has a round trip that rebuilds the
figures its source file holds from the standard rows.
"""
import collections
import csv
import json
import os
import re

import ids as I
from races import FIRST_ROUND_SOURCES, NON_CANDIDATE, SOURCE_TODAY, election_day, third_lines

PARTY_ROW = {"D": "Democratic candidates", "R": "Republican candidates", "O": "Other candidates"}
NH_COUNTY = {"belknap": "BE", "carroll": "CA", "cheshire": "CH", "coos": "CO", "grafton": "GR", "hillsborough": "HI",
             "merrimack": "ME", "rockingham": "RO", "strafford": "ST", "sullivan": "SU"}
ORDINALS = {"first": "1st", "second": "2nd", "third": "3rd", "fourth": "4th", "fifth": "5th", "sixth": "6th", "seventh": "7th", "eighth": "8th", "ninth": "9th", "tenth": "10th"}


def _int(v):
    return int(float(v)) if v not in ("", None) else 0


def _alnum(s):
    s = re.sub(r"\b(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)\b", lambda m: ORDINALS[m.group(1)], str(s).lower())
    return re.sub(r"[^a-z0-9]", "", s)


class Seats:
    """A source's spelling of a legislative seat -> the district number on the districts list."""

    def __init__(self, district_rows):
        self.index = collections.defaultdict(dict)
        # Maps in use at the end come first, so a number reused across maps reads as today's.
        for r in sorted(district_rows, key=lambda r: (r["last_year"] != "", r["last_year"]), reverse=False):
            if r["office"] not in ("state_house", "state_senate"):
                continue
            ix = self.index[(r["state"], r["office"])]
            for form in (_alnum(r["number"]), _alnum(re.sub(r"\band\b|&", "", r["number"].replace("_", " "), flags=re.I))):
                ix.setdefault(form, r["number"])

    def find(self, state, office, seat):
        """(district number, post) or None."""
        ix = self.index[(state, office)]
        a = _alnum(seat)
        forms = [a, a.replace("district", ""), a.replace("and", ""), a.replace("senatorialdistrict", ""), a.replace("senatorial", "").replace("district", "")]
        if state == "NH":
            m = re.fullmatch(r"([a-z]+?)(?:district)?(\d+)", a)
            if m and m.group(1) in NH_COUNTY:
                forms.append(_alnum(NH_COUNTY[m.group(1)] + m.group(2)))
        for f in forms:
            if f in ix:
                return ix[f], ""
        m = re.fullmatch(r"(\d+)([A-Za-z])", str(seat)) or re.fullmatch(r"(\d+)-P(\d+)", str(seat))
        if m and m.group(1) in ix:  # Idaho's seat A/B, Washington's position 1/2
            return ix[m.group(1)], m.group(2)
        return None


# ── 2026 ─────────────────────────────────────────────────────────────────────
KIND_SOURCE = {"direct": "state_election_office", "civicapi": "civicapi", "certified": "ap_certified", "roster": "ap_roster"}
PARTY_26 = {"D": ("D", ""), "R": ("R", ""), "L": ("L", ""), "G": ("G", ""), "I": ("I", "")}


# Columns of the 2026 results file that describe its own pipeline (labels, feed state, checks):
# carried as they are until the 2026 results are rebuilt from raw.
FILE_2026_COLS = ["office", "state", "seat", "special", "race_id", "label", "contest", "candidates_n", "dem_candidate", "rep_candidate", "leader", "leader_party", "called_winner", "called_party", "pct_reporting_feed",
                  "county_rows", "precinct_rows", "precinct_vote_share", "check_civicapi_total", "check_civicapi_diff_pct", "check_ap_total", "check_ap_diff_pct"]


# States whose file the user supplied and ruled certified while the certification table has no entry for them
# (user rule, 2026-12-27: any state file the user gives is treated as certified). Add a state here when its file
# arrives before data-entry/certification_2026.csv says "certified".
RULED_CERTIFIED_2026 = {"IN", "NH"}

# 2026 races on AP's count that the state has not certified yet (user, 2026-12-31: keep AP's totals and county
# rows, marked unofficial). Each is held under `ap_unofficial`, not certified, with the reason in its note; take a
# race off this list when the state's certified count arrives (a direct file, as for every other state).
NOT_CERTIFIED_2026 = {
    "2026-TN-governor": "AP's count, not certified: Tennessee's General Assembly certifies the governor's race in January 2027",
}


def results_2026(root, names, seats, fips_state, file_rows=None, slots=None, first_rounds=None, leg_first_rounds=None):
    # `certified`: a race on AP's certified count, or one read from the state's own office in a state that has certified
    with open(os.path.join(root, "data-entry", "certification_2026.csv"), newline="", encoding="utf-8") as f:
        state_certified = {x["state"] for x in csv.DictReader(f) if x["status"] == "certified"} | RULED_CERTIFIED_2026
    """`slots` (data/edits/slots.csv): (race id, candidate id) -> the slot a candidate holds where party alone does
    not say (an independent standing in for a party, the second finalist of one party). `party` stays their own."""
    slots = slots or {}
    first_rounds = first_rounds or {}
    races, totals, aliases, problems, details = [], [], [], [], []
    leg_first = {k: v for k, v in (leg_first_rounds or {}).items() if k[1] == 2026}  # R.stateleg_first_rounds
    file_rows = [] if file_rows is None else file_rows
    base = os.path.join(root, "data-entry", "results-2026")
    cands = collections.defaultdict(list)
    for c in csv.DictReader(open(os.path.join(base, "candidates.csv"), encoding="utf-8")):
        cands[(c["office"], c["race_id"])].append(c)
    skipped = 0
    for r in csv.DictReader(open(os.path.join(base, "races.csv"), encoding="utf-8")):
        office, st = r["office"], r["state"]
        kind = "special" if r["special"] == "1" else "regular"
        district, post = "", ""
        if office == "house":
            district = str(int(r["seat"]))
        elif office in ("state_house", "state_senate"):
            hit = seats.find(st, office, r["seat"])
            if not hit:
                problems.append(f"2026 {st} {office} seat {r['seat']!r} is not on the districts list")
                hit = (r["seat"], "")
            district, post = hit
        rid = I.race_id(2026, st, office, district or None, post=post or None, kind=kind)
        total = _int(r["total_votes"])
        source = "ap_unofficial" if rid in NOT_CERTIFIED_2026 else KIND_SOURCE[r["source_kind"]]
        rows, listed = [], 0
        # A race decided in a later round (data/firstRoundResults.json, as for 2012 to 2025): the file's lines are
        # the deciding round, and the earlier count is added from the first-round file. Where the first choices
        # decided a ranked-choice race, the file's lines are that round.
        fr = first_rounds.get(f'house-{st}-{int(r["seat"]):02d}-2026' if office == "house" else f'{office}-{st}-2026' + ("-special" if kind == "special" else "")) if office in ("senate", "governor", "house") else None
        rnd, first_name, date = "general", None, "2026-11-03"
        if fr and fr.get("runoffDate"):
            rnd, first_name, date = "runoff", ("primary" if "primary" in fr["label"].lower() else "general"), fr["runoffDate"]
        elif fr and fr.get("mode") == "rcv":
            rnd, first_name = "rcv_final", "rcv_first"
        elif fr:
            rnd = "rcv_first"
        if r["contest"] == "not_on_ballot":
            # A seat won without a general election (Florida, Oklahoma, Hawaii leave an unopposed
            # candidate off the ballot): the file has the winner's name and no candidate rows.
            skipped += 1
            for part in r["called_winner"].split("; "):
                m = re.match(r"^(.*?)\s*\(([^)]*)\)$", part.strip())
                name, p = (m.group(1), m.group(2)) if m else (part.strip(), r["called_party"])
                party = p if p in ("D", "R") else "O"
                cid = names.resolve(name, st, 2026, rid)
                rows.append([rid, rnd, cid, names.name.get(cid, name), name, party, "" if party != "O" else p, party, "", "", 1, source])
        for c in cands.get((office, r["race_id"]), []):
            ps = c["party_simple"]
            person = ps != "W" and not NON_CANDIDATE.search(c["candidate"].strip())  # a named write-in is a line, not a page
            cid = names.resolve(c["candidate"], st, 2026, rid) if person else ""
            party, _ = PARTY_26.get(ps, ("O", ""))
            label = c["party"] if c["party"] not in ("D", "R") or ps not in ("D", "R") else ""  # the party as the source prints it
            v = _int(c["votes"])
            rows.append([rid, rnd, cid, names.name.get(cid, c["candidate"]), c["candidate"], "W" if ps == "W" else party, label, slots.get((rid, cid)) or (party if party in "DR" else "O"),
                         v if total else "", 1 if c["incumbent"] == "1" else "", 1 if c["called_winner"] == "1" else "", source])
            listed += v
        note, win_note = "", ""
        # Winners the file does not name. A state office's own count names no winner (and the governor's ticket,
        # which the file's call does not match); the feed stopped before every race was called. Where a race has a
        # count, the candidates with the most votes hold its seats, unless the last of them is tied with the next
        # or has no more votes than the candidates the file does not list.
        if office in ("senate", "governor", "house", "state_house", "state_senate") and total and rows and r["contest"] != "not_on_ballot":
            named = sorted((x for x in rows if x[4]), key=lambda x: -(x[8] or 0))
            need = min(max(_int(r["vote_for"]), 1), len(named))
            flagged = [x for x in named if x[10]]
            if need and len(flagged) < need:
                top = named[:need]
                last, nxt = top[-1][8] or 0, (named[need][8] or 0) if len(named) > need else -1
                if last > nxt and last > max(total - listed, 0) and all(any(x is t for t in top) for x in flagged):
                    official = r["source_kind"] in ("direct", "certified")
                    added = [x for x in top if not x[10]]
                    for x in added:
                        x[10] = 1
                    if not flagged:
                        win_note = f"winner: the leader of the {'official count' if official else 'count, which is not official'} (the file names no winner)"
                    else:
                        win_note = f"winners from the {'official count' if official else 'count, which is not official'}, not named by the file: " + " | ".join(x[4] for x in added)
        if total:
            if total > listed:
                rows.append([rid, rnd, "", "Other candidates", "", "O", "", "O", total - listed, "", "", source])
            elif listed > total:
                problems.append(f"{rid}: candidates {listed} exceed the file's total {total}")
                note = f"the 2026 results file gives a total of {total}, {listed - total} fewer than its candidates"
                total = listed
        status = "no_count" if not total else "uncontested" if r["contest"] == "uncontested" else "contested"
        seats_n = max(_int(r["vote_for"]), 1)
        if r["flags"]:
            note = "; ".join(x for x in (note, "flags in the 2026 results file: " + r["flags"]) if x)
        note = "; ".join(x for x in (NOT_CERTIFIED_2026.get(rid, ""), note, win_note) if x)  # win_note last, so the names run to the end of the note
        if first_name:
            fr_source = "la_sos" if "Louisiana" in fr["source"] else "ak_doe" if "Alaska" in fr["source"] else source
            inc = {x[2]: x[9] for x in rows if x[2]}
            first_listed = 0
            for c in fr["candidates"]:
                p = c["party"]
                person = p != "W" and not NON_CANDIDATE.search(c["name"].strip())
                cid = names.resolve(c["name"], st, 2026, rid) if person else ""
                party = p if p in "DRLG" else "I" if p in ("I", "N") else "O"
                rows.append([rid, first_name, cid, names.name.get(cid, c["name"]), c["name"], "W" if p == "W" else party, "", slots.get((rid, cid)) or (party if party in "DR" else "O"), c["votes"], inc.get(cid, ""), "", fr_source])
                first_listed += c["votes"]
            if fr["total"] - first_listed > 0:
                rows.append([rid, first_name, "", "Other candidates", "", "O", "", "O", fr["total"] - first_listed, "", "", fr_source])
        # A legislative seat decided by a runoff: the file's lines are the runoff, in the round "general" as for every
        # legislative race, and the first count comes from data-entry/state-leg-results/first_rounds.csv.
        if office in ("state_house", "state_senate") and kind == "regular":
            inc = {x[2]: x[9] for x in rows if x[2]}
            for c in leg_first.pop((st, 2026, office[6:], str(district)), []):
                p = c["party"]
                cid = names.resolve(c["candidate"], st, 2026, rid)
                rows.append([rid, c["round"], cid, names.name.get(cid, c["candidate"]), c["candidate"], p if p in "DRLG" else "I" if p in ("I", "N") else "O", "",
                             slots.get((rid, cid)) or (p if p in "DR" else "O"), int(c["votes"]), inc.get(cid, ""), "", FIRST_ROUND_SOURCES[c["source"]]])
        races.append([rid, 2026, date, st, office, district, post, seats_n, kind, rnd, total or "", status, 1 if rid not in NOT_CERTIFIED_2026 and (r["source_kind"] == "certified" or (r["source_kind"] == "direct" and st in state_certified)) else "", note])
        totals += rows
        aliases.append([f'results2026-{office}-{r["race_id"]}', rid, "2026 results key"])
        details.append([rid, r["source"], r["source_url"], r["fetched_at"], r["source_kind"], r["flags"], ""])
        file_rows.append([rid] + [r[c] for c in FILE_2026_COLS])
        if office in ("senate", "governor"):
            aliases.append([f'{office}-{st}-2026' + ("-special" if kind == "special" else ""), rid, "past results key"])
        elif office == "house":
            aliases.append([f'house-{st}-{int(r["seat"]):02d}-2026', rid, "past results key"])
    problems += [f"2026 first round on file for {k}, which is not a race" for k in sorted(leg_first)]
    return races, totals, aliases, problems, skipped, details


SOURCE_DETAIL_COLS = ["race_id", "source_as_written", "url", "retrieved", "status_in_file", "flags", "note"]


def roundtrip_2026(root, races, totals, aliases):
    by_old = {a[0]: a[1] for a in aliases}
    rows = collections.defaultdict(list)
    for t in totals:
        rows[t[0]].append(t)
    race = {r[0]: r for r in races}
    diffs, n = [], 0
    file_rows = collections.Counter((c["office"], c["race_id"]) for c in csv.DictReader(open(os.path.join(root, "data-entry", "results-2026", "candidates.csv"), encoding="utf-8")))
    for r in csv.DictReader(open(os.path.join(root, "data-entry", "results-2026", "races.csv"), encoding="utf-8")):
        n += 1
        rid = by_old.get(f'results2026-{r["office"]}-{r["race_id"]}')
        if not rid:
            diffs.append(f'{r["office"]} {r["race_id"]}: no race id')
            continue
        # the file's lines: the general election, or the deciding round where the race has no round of that name
        got = [t for t in rows[rid] if t[1] == "general"] or [t for t in rows[rid] if t[1] == race[rid][9]]
        d, rp, tot = (sum(t[8] or 0 for t in got if t[5] == s) for s in "DR"), None, sum(t[8] or 0 for t in got)  # the file's sums are by party
        d, rp = list(d)
        want = (_int(r["dem_votes"]), _int(r["rep_votes"]), _int(r["total_votes"]))
        if (d, rp, tot) != want and "fewer than its candidates" not in race[rid][13]:
            diffs.append(f"{rid}: file D {want[0]} R {want[1]} total {want[2]}; standard D {d} R {rp} total {tot}")
        named = sum(1 for t in got if t[4])
        if r["contest"] == "not_on_ballot":
            if "; ".join(t[4] for t in got) != re.sub(r"\s*\([^)]*\)", "", r["called_winner"]):
                diffs.append(f"{rid}: winners without a general differ from the file's")
        elif file_rows[(r["office"], r["race_id"])] != named:
            diffs.append(f"{rid}: {file_rows[(r['office'], r['race_id'])]} candidate rows in the file, {named} in the standard")
    return n, diffs


# ── statewide offices ────────────────────────────────────────────────────────
SW_SOURCE = {"state": "state_election_office", "medsl": "medsl", "ap": "ap", "openelections": "openelections", "vest": "vest", "wikipedia": "wikipedia",
             "heda": "heda", "civicapi": "civicapi", "in_sos": "in_sos", "la_sos": "la_sos", "research": "site_research"}
PARTY_CODES = set("DRILG")


def _round_for(state, date, year):
    """The file gives a date, not a round: Election Day is the general; Louisiana's October
    vote is its all-party primary; anything later than Election Day is a runoff."""
    day = election_day(int(year))
    if not date or date == day:
        return "general"
    if date > day or (state == "LA" and date[5:7] == "11"):
        return "runoff"
    return "primary"


def _sw_office(name):
    return I.office_code(re.sub(r"\s*\(abolished[^)]*\)", "", name))


def _sw_post(seat):
    return re.sub(r"\s*\(.*?\)", "", seat).strip()


SW_FILE_COLS = ["race_id", "seat_id", "office", "office_slug", "seat", "dem_party", "dem_party_label", "rep_party", "rep_party_label", "counties", "source"]


def statewide(root, names, carried=None, as_written=None):
    carried = [] if carried is None else carried
    as_written = [] if as_written is None else as_written
    races, totals, aliases, problems, details = [], [], [], [], []
    third = collections.defaultdict(list)
    tp = os.path.join(root, "data-entry", "race_third_candidates.csv")
    for r in (csv.DictReader(open(tp, encoding="utf-8")) if os.path.exists(tp) else []):
        third[(int(r["year"]), r["state"], r["office"], r["district"], r["type"] or "regular")].append(
            {"candidate": r["candidate"], "party": r["party"], "votes": int(r["votes"]), "source": r["source"]})
    for r in csv.DictReader(open(os.path.join(root, "data-entry", "statewide", "statewide_races.csv"), encoding="utf-8")):
        st, year = r["state"], int(r["year"])
        office, post = _sw_office(r["office"]), _sw_post(r["seat"])
        kind = "special" if r["special"] == "1" else "regular"
        rid = I.race_id(year, st, office, post or None, kind=kind)
        rnd = _round_for(st, r["date"], year)
        source = SW_SOURCE[r["source"]]
        dem, rep = _int(r["dem_votes"]), _int(r["rep_votes"])
        counted = r["total_votes"] not in ("", "0")
        total = _int(r["total_votes"])
        note = ""
        if counted and dem + rep > total:
            problems.append(f"{rid}: candidates exceed the file's total by {dem + rep - total}")
            note = f"the statewide file gives a total of {total}, {dem + rep - total} fewer than its two candidates"
            total = dem + rep
        for slot, key, votes in (("D", "dem", dem), ("R", "rep", rep)):
            nm = r[f"{key}_candidate"]
            if not nm and not votes:
                continue
            cid = names.resolve(nm, st, year, rid) if nm else ""
            lab, raw = r[f"{key}_party_label"], r[f"{key}_party"]
            party = lab if lab in PARTY_CODES else raw if raw in PARTY_CODES else ("O" if nm else slot)
            totals.append([rid, rnd, cid, names.name.get(cid, nm or PARTY_ROW[slot]), nm, party, lab if lab not in PARTY_CODES else "", slot,
                           votes if counted else "", "", 1 if r["winner_slot"] == key else "", source])
        other = total - dem - rep if counted else 0
        # Candidates named inside the "other" figure: rows of data-entry/race_third_candidates.csv, office as the standard's.
        other = third_lines(third.get((year, st, office, post or "", kind), []), rid, rnd, st, year, names, other, totals)
        if other < 0:
            problems.append(f"{rid}: the named third candidates exceed the other votes by {-other}")
        if other > 0:
            totals.append([rid, rnd, "", "Other candidates", "", "O", "", "O", other, "", "", source])
        status = "no_count" if not counted else "contested" if r["dem_candidate"] and r["rep_candidate"] else "uncontested"
        races.append([rid, year, r["date"], st, office, "", post, 1, kind, rnd, total if counted else "", status, "", note])
        aliases.append([r["race_id"], rid, "statewide race id"])
        details.append([rid, r["source_detail"], "", "", r["status"], "", r["note"]])
        as_written.append([rid] + [r[c] for c in SW_FILE_COLS])
        if counted:
            dp, rp = round(100 * dem / total, 2), round(100 * rep / total, 2)
            for field, have, calc in (("dem_pct", r["dem_pct"], dp), ("rep_pct", r["rep_pct"], rp)):
                if have != "" and float(have) != calc:
                    carried.append([rid, field, float(have), calc])
    return races, totals, aliases, problems, details


def roundtrip_statewide(root, races, totals, aliases):
    by_old = {a[0]: a[1] for a in aliases}
    rows = collections.defaultdict(list)
    for t in totals:
        rows[t[0]].append(t)
    race = {r[0]: r for r in races}
    diffs, n = [], 0
    for r in csv.DictReader(open(os.path.join(root, "data-entry", "statewide", "statewide_races.csv"), encoding="utf-8")):
        n += 1
        rid = by_old.get(r["race_id"])
        got = [t for t in rows.get(rid, []) if t[1] == race[rid][9]] if rid else []
        if not rid:
            diffs.append(f'{r["race_id"]}: no race id')
            continue
        have = tuple(sum(t[8] or 0 for t in got if t[7] == s) for s in "DR") + (sum(t[8] or 0 for t in got),)
        want = (_int(r["dem_votes"]), _int(r["rep_votes"]), _int(r["total_votes"]))
        if r["total_votes"] in ("", "0"):
            want = (0, 0, 0)
        names_have = tuple(next((t[4] for t in got if t[7] == s and t[4]), "") for s in "DR")
        win = next((("dem", "rep")["DR".index(t[7])] for t in got if t[10]), "")
        if have != want and "fewer than its two candidates" not in race[rid][13]:
            diffs.append(f'{r["race_id"]}: file D/R/total {want}; standard {have}')
        if names_have != (r["dem_candidate"], r["rep_candidate"]) or win != r["winner_slot"]:
            diffs.append(f'{r["race_id"]}: candidates or winner differ')
    return n, diffs


# ── first rounds held apart from the race's own file ─────────────────────────
def first_round_file(root, names, races, totals):
    """data-entry/first_rounds/totals.csv: the first count of a race decided in a later round, for a race whose own
    file has no place for one (the tracked statewide file). One line per candidate: race_id (the standard's), round,
    date, candidate, party, party_label, votes, source, source_url. The race line is not touched: its deciding
    round stays the entry. A candidate who is on a side in the deciding round is on that side here; everyone else is other."""
    path = os.path.join(root, "data-entry", "first_rounds", "totals.csv")
    rows, problems = [], []
    if not os.path.exists(path):
        return rows, problems
    race = {r[0]: r for r in races}
    held = collections.defaultdict(set)
    side = {}
    for t in totals:
        held[t[0]].add(t[1])
        if t[0] in race and t[1] == race[t[0]][9] and t[2] and t[7] in ("D", "R"):
            side[(t[0], t[2])] = t[7]
    seen = set()
    for r in csv.DictReader(open(path, encoding="utf-8")):
        rid, rnd = r["race_id"], r["round"]
        if rid not in race:
            problems.append(f"{rid}: the first-round file names a race that does not exist")
            continue
        if rnd == race[rid][9] or (rnd in held[rid] and (rid, rnd) not in seen):
            problems.append(f"{rid}: the race already holds the round {rnd}")
            continue
        seen.add((rid, rnd))
        st, year = race[rid][3], race[rid][1]
        cid = names.resolve(r["candidate"], st, year, rid)
        party = r["party"] if r["party"] in PARTY_CODES else "O"
        rows.append([rid, rnd, cid, names.name.get(cid, r["candidate"]), r["candidate"], party, r["party_label"], side.get((rid, cid), "O"),
                     _int(r["votes"]), "", "", r["source"]])
    return rows, problems


# ── special elections ────────────────────────────────────────────────────────
SP_OFFICE = {"house": "house", "senate": "senate", "governor": "governor", "state-house": "state_house", "state-senate": "state_senate"}
SP_ROUND = {"general": "general", "runoff": "runoff", "primary-decided": "primary", "rcv-final": "rcv_final"}
SP_SOURCE = {"Wikipedia": "wikipedia", "Ballotpedia": "ballotpedia", "State election office": "state_election_office", "Louisiana Secretary of State": "la_sos",
             "Mississippi Secretary of State": "ms_sos", "New Jersey Division of Elections": "nj_doe", "Press report": "press_report"}
DETAIL_COLS = ["race_id", "special_id", "seat_label", "vacated_by", "reason", "concurrent_regular", "tracked_before", "tpl", "tpl_used", "tpl_reason",
               "first_round", "first_round_date", "counties", "source_url", "note",
               "office_in_list", "seat_in_list", "round_in_list", "source_in_list", "dem_candidate", "rep_candidate", "dem_votes", "rep_votes", "total_votes", "margin", "winner", "winner_party", "date_in_list", "position", "names_candidates", "list_figures"]


LIST_CAND_COLS = ["special_id", "race_id", "position", "name", "party", "label", "votes", "winner", "incumbent"]
LIST_COUNTY_COLS = ["special_id", "race_id", "county", "dem_votes", "rep_votes", "total_votes"]


SP_INT = ("dem_votes", "rep_votes", "total_votes", "concurrent_regular", "tracked_before", "tpl", "tpl_used")


def special_list(root):
    """The special-election list as scripts/specials/build_master.py writes it
    (data-entry/specials/special_elections.csv, with its county rows beside it): one entry per
    special, numbers as numbers, empty cells left out. A special added to that file is a race here."""
    base = os.path.join(root, "data-entry", "specials")
    counties = collections.defaultdict(list)
    cp = os.path.join(base, "special_county_results.csv")
    if os.path.exists(cp):
        for c in csv.DictReader(open(cp, encoding="utf-8")):
            counties[c["special_id"]].append([c["county"], int(c["dem_votes"]), int(c["rep_votes"]), int(c["total_votes"])])
    out = []
    for r in csv.DictReader(open(os.path.join(base, "special_elections.csv"), encoding="utf-8")):
        o = dict(r)
        for k in SP_INT:
            if o[k] != "":
                o[k] = int(o[k])
        if o["margin"] != "":
            o["margin"] = float(o["margin"])
        o["candidates"] = json.loads(o["candidates"]) if o["candidates"] else []
        # optional columns (2026-12-24): the first round's own lines, {"round": "general"|"primary", "total": n, "candidates": [...]},
        # for a special decided by a runoff; and the seats filled, where more than one
        o["first_round_candidates"] = json.loads(o["first_round_candidates"]) if o.get("first_round_candidates") else None
        o["seats"] = int(o["seats"]) if o.get("seats") else None
        o["counties"] = counties.get(r["id"], [])
        out.append({k: v for k, v in o.items() if v not in ("", [], None)})
    return out


def specials(root, names, seats, have_races, have_totals, statewide_alias, list_cands=None, list_counties=None, choice=None):
    """Specials already carried by another file (Senate and governor past results, the statewide
    offices, the 2026 tables) keep that race and gain this list's id as an alias; the rest become
    races here. `have_races` is changed in place where a race turns out to be a special.
    Where the list and another file both hold a count for the race and name different sources, the
    source ranking decides whose totals stand (`choice`, source_choice.Choice): when the list's source
    wins, its rows replace the other file's in `have_totals`, in place."""
    races, totals, aliases, problems, details, same = [], [], [], [], [], []
    list_cands = [] if list_cands is None else list_cands
    list_counties = [] if list_counties is None else list_counties
    existing = {r[0]: r for r in have_races}
    rows_of = collections.defaultdict(list)
    for t in have_totals:
        rows_of[t[0]].append(t)
    used = collections.Counter()
    data = special_list(root)
    place = {e["id"]: i + 1 for i, e in enumerate(data)}  # the list's own order
    for e in sorted(data, key=lambda e: (e["date"], e["id"])):
        st, year = e["state"], int(e["date"][:4])
        dem, rep, total = e["dem_votes"] or 0, e["rep_votes"] or 0, e["total_votes"] or 0
        rnd = SP_ROUND[e["round"]]
        district, post, rid, add_round = "", "", None, False
        first = e.get("first_round_candidates")
        if first:
            year = int(e["first_round_date"][:4])  # the election began with its first round: the race keeps that year

        def slots(target):
            got = [t for t in rows_of[target] if t[1] == existing[target][9]]
            return sum(t[8] or 0 for t in got if t[7] == "D"), sum(t[8] or 0 for t in got if t[7] == "R"), sum(t[8] or 0 for t in got)

        if e["office"] == "statewide":
            # "ok-corporation-commission-seat-3" + year: the statewide file's own race id.
            target = statewide_alias.get(f'{e["seat"]}-{year}-special') or statewide_alias.get(f'{e["seat"]}-{year}')
            if not target:
                problems.append(f'{e["id"]}: no statewide race for this special')
                continue
            rid = target
        else:
            office = SP_OFFICE[e["office"]]
            if office == "house":
                district = str(int(e["seat"].split("-")[1]))
            elif office in ("state_house", "state_senate"):
                hit = seats.find(st, office, e["seat"])
                if not hit:
                    hit = (e["seat"], "")  # a district of an earlier map, written as the source has it
                district, post = hit[0], ""
            base = I.race_id(year, st, office, district or None, kind="special")
            regular = I.race_id(year, st, office, district or None)
            if rnd == "runoff" and e["date"][5:7] in ("01", "02") and not first:
                # A January runoff belongs to the November election of the year before (a special that carries
                # its own first round already has that round's year).
                early = I.race_id(year - 1, st, office, district or None, kind="special")
                if early in existing:
                    base, year = early, year - 1
            if base in existing and used[base] == 0 and (existing[base][2] == e["date"] or total == 0 or slots(base)[:2] == (dem, rep)):
                rid = base  # the same race on another file (figures compared below)
            elif base in existing and used[base] == 0 and rnd == "runoff" and e["date"] > existing[base][2]:
                rid, add_round = base, True  # the other file holds the first round; this is its runoff
            elif e["concurrent_regular"] and regular in existing and total and slots(regular)[:2] == (dem, rep) and office in ("state_house", "state_senate"):
                # The legislative results already hold this Election Day special as the district's row.
                rid = regular
                if existing[regular][8] == "regular":
                    existing[regular][8] = "special"
            elif e["concurrent_regular"] and total and office in ("state_senate", "state_house") and regular not in existing:
                # A district of numbered seats: the special is the seat of the district whose two sides equal the list's.
                seat_ids = [x for x in existing if x.startswith(regular + "-post") and slots(x)[:2] == (dem, rep)]
                if len(seat_ids) == 1:
                    rid = seat_ids[0]
                    if existing[rid][8] == "regular":
                        existing[rid][8] = "special"
            used[base] += 1
            if rid is None:
                rid = base if used[base] == 1 and base not in existing else f"{base}-{used[base] + (1 if base in existing and used[base] == 1 else 0)}"
                while rid in existing or any(r[0] == rid for r in races[-4:]):
                    used[base] += 1
                    rid = f"{base}-{used[base]}"
        if rid in existing and not existing[rid][2]:
            existing[rid][2] = e["date"]  # the other file carries no date for this special
        aliases.append([e["id"], rid, "special election id"])
        details.append([rid, e["id"], e.get("seat_label", ""), e.get("vacated_by", ""), e.get("reason", ""), e["concurrent_regular"], e["tracked_before"], e["tpl"], e["tpl_used"],
                        e.get("tpl_reason", ""), e.get("first_round", "") or "", e.get("first_round_date", "") or "", e.get("counties", "") if not isinstance(e.get("counties"), (list, dict)) else len(e["counties"]),
                        e.get("source_url", ""), e.get("note", ""),
                        e["office"], e["seat"], e["round"], e["source"], e.get("dem_candidate", ""), e.get("rep_candidate", ""), e["dem_votes"], e["rep_votes"], e["total_votes"],
                        "" if e.get("margin") is None else e["margin"], e.get("winner", ""), e.get("winner_party", ""), e["date"], place[e["id"]], 1 if e.get("candidates") is not None else "", ""])
        for c in e.get("counties") or []:
            list_counties.append([e["id"], rid] + list(c))
        if rid in existing and not (e["office"] != "statewide" and add_round):
            # The list's own candidate lines for a race another file holds: kept beside it, not merged.
            for i, c in enumerate(e.get("candidates") or []):
                list_cands.append([e["id"], rid, i + 1, c["name"], c["party"], c.get("label", ""), "" if c.get("votes") is None else c["votes"], 1 if c.get("winner") else "", 1 if c.get("incumbent") else ""])
            differ = bool(total) and slots(rid) != (dem, rep, total)
            held = collections.Counter(t[11] for t in rows_of[rid] if t[1] == existing[rid][9]).most_common(1)
            offered = SP_SOURCE.get(e["source"])  # None: the list took this entry from the other file itself
            replace = bool(choice and total and held and offered and e["office"] != "statewide" and rnd == existing[rid][9]
                           and choice.pick("total", rid, rnd, st, year, office, held[0][0], offered, differ, e["id"]))
            if differ and not replace and slots(rid)[:2] != (dem, rep) and slots(rid)[2]:
                # The race holds another count than the list (a later or certified one): the list shows the race's
                # figures (rule approved 2026-12-24) and keeps its own in `list_figures`. Margin as the list has it: R - D, percent of the total.
                rd, rr, rt = slots(rid)
                d = details[-1]
                d[-1] = f"D {dem} R {rep} total {total}" + ("" if e.get("margin") is None else f" margin {e['margin']}")
                d[21], d[22], d[23] = rd, rr, rt
                if e.get("margin") is not None:
                    d[24] = round((rr - rd) / rt * 100, 2)
            elif differ and not replace:
                # D and R agree; the totals differ by other votes one of the two leaves out
                same.append(f'{e["id"]} = {rid}: the special list has D {dem} R {rep} total {total}; the race has D/R/total {slots(rid)}')
            if not replace:
                continue
            # The list's source outranks the other file's: the other file's rows of this round go, the list's are built below.
            have_totals[:] = [t for t in have_totals if not (t[0] == rid and t[1] == rnd)]
            rows_of[rid] = [t for t in rows_of[rid] if t[1] != rnd]
            replaced = True
        else:
            replaced = False
        source = SP_SOURCE.get(e["source"], SOURCE_TODAY)
        rows, listed, note = [], 0, ""
        cs = e.get("candidates") or []
        if cs:
            for c in cs:
                cid = names.resolve(c["name"], st, year, rid)
                party = c["party"] if c["party"] in "DR" else "O"
                slot = "D" if c["name"] == e.get("dem_candidate") else "R" if c["name"] == e.get("rep_candidate") else "O"
                rows.append([rid, rnd, cid, names.name.get(cid, c["name"]), c["name"], party, c.get("label", ""), slot, ("" if c.get("votes") is None else c["votes"]) if total else "", 1 if c.get("incumbent") else "", 1 if c.get("winner") else "", source])
                listed += c.get("votes") or 0
        else:
            for slot, nm, v in (("D", e.get("dem_candidate"), dem), ("R", e.get("rep_candidate"), rep)):
                if nm or v:
                    cid = names.resolve(nm, st, year, rid) if nm else ""
                    rows.append([rid, rnd, cid, names.name.get(cid, nm or PARTY_ROW[slot]), nm or "", slot, "", slot, v if total else "", "", 1 if nm and nm == e.get("winner") else "", source])
                    listed += v
        if total:
            for slot, want in (("D", dem), ("R", rep)):
                gap = want - sum(x[8] or 0 for x in rows if x[7] == slot)
                if gap > 0:  # party votes with no named candidate in the slot
                    rows.append([rid, rnd, "", PARTY_ROW[slot], "", slot, "", slot, gap, "", "", source])
                    listed += gap
            if total > listed:
                rows.append([rid, rnd, "", "Other candidates", "", "O", "", "O", total - listed, "", "", source])
            elif listed > total:
                problems.append(f"{rid}: candidates {listed} exceed the list's total {total}")
                note = f"the special-election list gives a total of {total}, {listed - total} fewer than its candidates"
                total = listed
        named = sum(1 for x in rows if x[4])
        status = "no_count" if not total else "contested" if named > 1 or (dem and rep) else "uncontested"
        if first:
            # the first round's lines, as a round of the same race (nobody is marked: the runoff decided it)
            fr_rows, fr_listed = [], 0
            runoff_source, source = source, SP_SOURCE.get(first.get("source"), source)  # the first round may name its own source
            for c in first["candidates"]:
                cid = names.resolve(c["name"], st, year, rid)
                party = c["party"] if c["party"] in "DR" else "O"
                slot = "D" if c["name"] == e.get("dem_candidate") else "R" if c["name"] == e.get("rep_candidate") else "O"
                fr_rows.append([rid, first["round"], cid, names.name.get(cid, c["name"]), c["name"], party, c.get("label", ""), slot, c["votes"], 1 if c.get("incumbent") else "", "", source])
                fr_listed += c["votes"]
            if first.get("total", 0) > fr_listed:
                fr_rows.append([rid, first["round"], "", "Other candidates", "", "O", "", "O", first["total"] - fr_listed, "", "", source])
            rows = fr_rows + rows
            source = runoff_source
        if rid in existing and replaced:  # the list's totals in place of the other file's (source ranking)
            old = existing[rid]
            old[10], old[11] = total or "", status
            old[13] = "; ".join(x for x in (old[13], note, f"totals from the special-election list ({source}), which outranks the other file's source") if x)
            rows_of[rid] = rows_of[rid] + rows
            totals += rows
            continue
        if rid in existing:  # a runoff added to a race another file began
            old = existing[rid]
            old[2], old[9], old[10], old[11] = e["date"], "runoff", total or "", status
            old[13] = "; ".join(x for x in (old[13], note, "first round from the 2026 results file, runoff from the special-election list") if x)
            rows_of[rid] = rows_of[rid] + rows
            totals += rows
            continue
        new = [rid, year, e["date"], st, office, I.district_number(district) if district else "", post, e.get("seats") or 1, "special", rnd, total or "", status, "", note]
        races.append(new)
        existing[rid] = new
        rows_of[rid] = rows
        totals += rows
    return races, totals, aliases, problems, details, same


def roundtrip_specials(root, races, totals, aliases):
    by_old = {a[0]: a[1] for a in aliases if a[2] == "special election id"}
    rows = collections.defaultdict(list)
    for t in totals:
        rows[t[0]].append(t)
    race = {r[0]: r for r in races}
    diffs, n = [], 0
    for e in special_list(root):
        n += 1
        rid = by_old.get(e["id"])
        if not rid:
            diffs.append(f'{e["id"]}: no race id')
            continue
        if e["total_votes"] and not race[rid][2] == e["date"] and race[rid][8] == "special" and race[rid][4] in ("house", "state_house", "state_senate"):
            diffs.append(f'{e["id"]}: date {e["date"]} but the race has {race[rid][2]}')
    return n, diffs


# ── aggregates ───────────────────────────────────────────────────────────────
AGG_COLS = ["year", "state", "office", "party", "votes", "seats_won", "races", "races_contested"]


# A Senate special held with the regular election for the same seat (the short term to January): the same voters
# choosing the same seat twice. A state's other same-day Senate special is its other seat and counts.
SAME_SEAT_SENATE = {"2022-CA-senate-special", "2024-CA-senate-special"}
# Specials on the November ballot that went to a later runoff: the race is dated by its runoff, the round
# that counts, but it was an Election Day election and belongs in the year's sums.
FIRST_ROUND_ON_ELECTION_DAY = {"2018-MS-senate-special", "2020-GA-senate-special"}


def aggregates(races, totals, carried=()):
    """State and national sums by office and party, from the deciding round of every regular race and of
    every special held on the regular November election day, except a special for a seat that also has its
    regular election that day (no seat is counted twice: a House seat's unexpired term, California's Senate
    short terms of 2022 and 2024). Specials on other days are left out; one on that ballot decided by a later runoff counts with its runoff (FIRST_ROUND_ON_ELECTION_DAY). Votes go to the candidate's own party
    (D, R, everything else O), so a same-party final counts for its party and an independent is not a
    Democrat (user's rule, 2026-12-24); Nebraska's legislature, elected on a nonpartisan ballot, goes by the side on file. A presidential row for one congressional district is left out: its
    votes are in the state's."""
    race = {}
    on_file = {(c[0], c[1]): c[2] for c in carried}
    regular = {(r[1], r[3], r[4], r[5], r[6]) for r in races if r[8] == "regular"}
    for r in races:
        if r[4] == "president" and r[5]:
            continue  # Maine's and Nebraska's district electors are inside their state's row
        if r[8] == "special":
            if (r[2] != election_day(int(r[1])) and r[0] not in FIRST_ROUND_ON_ELECTION_DAY) or r[0] in SAME_SEAT_SENATE:
                continue
            if r[4] != "senate" and (r[1], r[3], r[4], r[5], r[6]) in regular:
                continue
        if r[8] in ("regular", "special"):
            race[r[0]] = r
    votes, seats, count = collections.Counter(), collections.Counter(), collections.Counter()
    for r in race.values():
        for st in (r[3], "US"):
            count[(r[1], st, r[4], "n")] += 1
            count[(r[1], st, r[4], "c")] += 1 if r[11] == "contested" else 0
    for t in totals:
        r = race.get(t[0])
        if not r or t[1] != r[9]:
            continue
        party = t[5] if t[5] in ("D", "R") else "O"
        if r[3] == "NE" and r[4] in ("state_house", "state_senate"):
            party = t[7] if t[7] in ("D", "R") else "O"  # a nonpartisan ballot: the side on file (slots.csv)
        for st in (r[3], "US"):
            votes[(r[1], st, r[4], party)] += t[8] or 0
            seats[(r[1], st, r[4], party)] += 1 if t[10] else 0
    # A party sum on file that the rows do not add up to is the one that counts (carried_figures.csv).
    for (rid, field), v in on_file.items():
        r = race.get(rid)
        if r and field in ("dem_votes", "rep_votes"):
            s_ = "D" if field == "dem_votes" else "R"
            have = sum((t[8] or 0) for t in totals if t[0] == rid and t[1] == r[9] and t[5] == s_)
            for st in (r[3], "US"):
                votes[(r[1], st, r[4], s_)] += v - have
                votes[(r[1], st, r[4], "O")] -= v - have
    out = []
    for (year, st, office, kind), n in sorted(count.items()):
        if kind != "n":
            continue
        for party in "DRO":
            k = (year, st, office, party)
            out.append([year, st, office, party, votes[k], seats[k], n, count[(year, st, office, "c")]])
    return out
