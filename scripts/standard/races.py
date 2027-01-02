"""Races and certified totals (phase 2): today's cleaned race-level files -> races/ and totals/.

Slice 1: president by state, Senate, governor and U.S. House, 2012 to 2025, with the first
rounds of runoff and ranked-choice races. Still to come in this phase: 2026, state
legislatures, special elections, statewide offices, aggregates.

Each race is rebuilt from the standard rows afterwards and compared with today's figures
(`roundtrip`), so "totals equal today's" is checked on every build.
"""
import collections
import csv
import datetime
import json
import os
import re

import ids as I
import names as N

OFFICE_PATH = {"senate": "senate", "governor": "governor", "house": "house", "president": "president"}
RACE_COLS = ["race_id", "year", "date", "state", "office", "district", "post", "seats", "type", "deciding_round", "total_votes", "status", "certified", "note"]
TOTAL_COLS = ["race_id", "round", "candidate_id", "candidate", "name_as_filed", "party", "party_label", "slot", "votes", "incumbent", "winner", "source"]
ALIAS_COLS = ["old_id", "race_id", "kind"]
PARTY_LABEL = {"N": "No party", "W": "Write-in", "L": "Libertarian", "G": "Green"}
SOURCE_TODAY = "site_files_2026-12"  # the race files as the site held them; real sources are named when each state is rebuilt from raw


def election_day(year):
    d = datetime.date(year, 11, 1)
    while d.weekday() != 0:
        d += datetime.timedelta(days=1)
    return (d + datetime.timedelta(days=1)).isoformat()


NON_CANDIDATE = re.compile(r"\bwrite.?ins?\b|\bscatter(?:ing|ed)?\b|^blanks?(?: (?:votes?|ballots?))?$|^void(?: (?:votes?|ballots?))?$|\bunder.?votes?\b|\bover.?votes?\b|\bnone of\b|^no candidate|^uncommitted|^undecided$|^no one$|^total$", re.I)
LEG_SOURCES = [("Klarner", "klarner_slers"), ("MEDSL", "medsl_precinct_2024"), ("Redistricting Data Hub", "rdh"), ("Wikipedia", "wikipedia"),
               ("Louisiana SoS", "la_sos"), ("Mississippi SoS", "ms_sos"), ("Nebraska SoS", "ne_sos"), ("New Mexico SoS", "nm_sos"),
               ("New York State Board", "ny_sboe"), ("New Hampshire SoS", "nh_sos"), ("New Jersey Division", "nj_doe"), ("Vermont SoS", "vt_sos")]


class Names:
    """Spelling + state -> candidate id and standard name, from the accepted lists."""

    def __init__(self, names_rows, candidates_rows, in_race_rows=()):
        self.exact, self.safe = {}, collections.defaultdict(set)
        self.shared = collections.defaultdict(set)
        self.name = {r["candidate_id"]: r["name"] for r in candidates_rows}
        self.in_race = {(r["race_id"], r["name_as_filed"]): r["candidate_id"] for r in in_race_rows}
        for r in names_rows:
            if "shared spelling" in r["basis"]:
                self.shared[(r["spelling"], r["state"])].add(r["candidate_id"])
                continue
            self.exact[(r["spelling"], r["state"])] = r["candidate_id"]
            self.safe[(N.safe_key(r["spelling"]), r["state"])].add(r["candidate_id"])
        self.misses = collections.Counter()

    def resolve(self, spelling, state, year=None, rid=None):
        """A spelling two people share is settled by a row in candidate_in_race.csv and by nothing else
        (`year` is kept for the callers; it is not used to choose between people)."""
        if (rid, spelling) in self.in_race:
            return self.in_race[(rid, spelling)]
        if NON_CANDIDATE.search(spelling.strip()) or N.safe_key(spelling) in {"others", "other"} or len(spelling.strip()) < 3:
            return ""  # a line on the ballot, not a person
        for st in (state, ""):
            cid = self.exact.get((spelling, st))
            if cid:
                return cid
        for st in (state, ""):
            hit = self.safe.get((N.safe_key(spelling), st), set())
            if len(hit) == 1:
                return next(iter(hit))
        self.misses[(spelling, state)] += 1
        return ""


def _house_party_labels():
    """The party a House candidate ran under where the past-results file names one beyond D, R and I
    ("Rebekah J Kennedy (G)"): kept as the row's party_label; `party` stays the site's D/R/I."""
    import csv, os, re
    out = {}
    path = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "data-entry", "house_past_results.csv")
    for r in csv.DictReader(open(path, encoding="utf-8")):
        for slot, col in (("D", "dem_candidate"), ("R", "rep_candidate")):
            m = re.search(r"\(([A-Z]{1,3})\)\s*$", r[col] or "")
            if m and m.group(1) not in ("D", "R", "I"):
                out[(f"house-{r['district_name']}-{r['year']}", slot)] = m.group(1)
    return out


HOUSE_PARTY_LABELS = _house_party_labels()


def third_lines(named, rid, rnd, st, year, names, other, totals):
    """Candidates named inside the "other" figure (rows of data-entry/race_third_candidates.csv): each becomes a
    line of the race with its own party, outside the two slots. Returns what is left for "Other candidates"."""
    for c in named:
        p = c["party"]
        party = p if p in "DRLG" else "I" if p in ("I", "N") else "O"
        cid = names.resolve(c["candidate"], st, year, rid)
        totals.append([rid, rnd, cid, names.name.get(cid, c["candidate"]), c["candidate"], party, PARTY_LABEL.get(p, "") if party != p or p in "LG" else "", "O", c["votes"], "", "", c["source"]])
        other -= c["votes"]
    return other


def federal(cur, first_rounds, names, fips_state):
    races, totals, aliases, problems = [], [], [], []
    carried = []  # race_id, field, value on file, value the votes give
    first_used = set()
    for r in cur["fedRaces"]:
        office, year = r["office"], r["year"]
        if year in TABLE_YEARS:
            continue
        et = (r.get("electionType") or "").lower()
        kind = "special" if et == "special" else "recall" if et == "recall" else "regular"
        if office == "house":
            st, district = fips_state[r["key"][:2]], str(int(r["key"][2:]))
        else:
            st, district = r["key"][:2], ""
        rid = I.race_id(year, st, office, district or None, kind=kind)
        old = f'{office}-{st}{"-" + r["key"][2:] if office == "house" else ""}-{year}' + ("-special" if kind == "special" else "")
        fr = first_rounds.get(old)
        deciding, first_round_name = "general", None
        if fr:
            first_used.add(old)
            if fr.get("runoffDate"):
                deciding, first_round_name = "runoff", ("primary" if "primary" in fr["label"].lower() else "general")
            elif fr.get("mode") == "rcv":
                deciding, first_round_name = "rcv_final", "rcv_first"
            else:
                deciding, first_round_name = "rcv_first", "rcv_first"
        dem, rep, total = r["demVotes"], r["repVotes"], r["totalVotes"]
        other = total - dem - rep
        note = ""
        if other < 0:
            # Today's file has a total smaller than its two candidates. Kept as it is (no data
            # corrections during the move); the total is raised to the candidates' sum and noted.
            problems.append(f"{rid}: candidates exceed today's total by {-other} (D {dem} + R {rep} against {total})")
            note = f"today's file gives a total of {total}, {-other} fewer than its two candidates"
            carried.append([rid, "total_votes", total, dem + rep])
            total, other = dem + rep, 0
        has_d, has_r = bool(r.get("demCandidate")) or dem > 0, bool(r.get("repCandidate")) or rep > 0
        status = "contested" if has_d and has_r else "uncontested"
        date = fr.get("runoffDate") or (fr["date"] if fr else "") if fr else (election_day(year) if kind == "regular" and year % 2 == 0 else "")
        post = f'Class {r["seatClass"]}' if office == "senate" and r.get("seatClass") else ""
        races.append([rid, year, date, st, office, district, post, 1, kind, deciding, total, status, "", note])
        aliases.append([old, rid, "past results key"])
        carried += carried_figures(rid, r)
        # The deciding round as today's files hold it: two slots and the rest.
        slot_round = deciding if not (fr and deciding == "rcv_first") else None
        if slot_round:
            lead = "D" if dem >= rep else "R"
            if dem == rep == 0 and bool(r.get("demCandidate")) != bool(r.get("repCandidate")):
                lead = "D" if r.get("demCandidate") else "R"  # elected unopposed with no count on file: the one candidate won
            for slot, nm, votes, party, inc in (("D", r.get("demCandidate"), dem, r.get("demParty") or "D", "appointed" if r.get("demAppointed") else r.get("demIncumbent")),
                                                ("R", r.get("repCandidate"), rep, r.get("repParty") or "R", "appointed" if r.get("repAppointed") else r.get("repIncumbent"))):
                if not nm and votes == 0:
                    continue
                cid = names.resolve(nm, st, year, rid) if nm else ""
                totals.append([rid, slot_round, cid, names.name.get(cid, nm or ""), nm or "", party, HOUSE_PARTY_LABELS.get((old, slot), ""), slot, votes, inc if inc == "appointed" else 1 if inc else "", 1 if slot == lead and other <= max(dem, rep) else "", SOURCE_TODAY])
            # Candidates named inside the "other" figure (data-entry/race_third_candidates.csv): each is a line of
            # the race with its own party, outside the two slots, and the rest stays "Other candidates".
            other = third_lines(cur.get("raceThird", {}).get((year, st, office, district, kind), []), rid, slot_round, st, year, names, other, totals)
            if other < 0:
                problems.append(f"{rid}: the named third candidates exceed the other votes by {-other}")
            if other > 0:
                totals.append([rid, slot_round, "", "Other candidates", "", "O", "", "O", other, "", "", SOURCE_TODAY])
        if fr:
            fr_source = "la_sos" if "Louisiana" in fr["source"] else "me_sos" if "Maine" in fr["source"] else "ak_doe" if "Alaska" in fr["source"] else "mit_precinct_returns"
            top = max(c["votes"] for c in fr["candidates"])
            listed = 0
            for c in fr["candidates"]:
                p = c["party"]
                party = p if p in "DRLG" else "I" if p in ("I", "N") else "O"
                cid = names.resolve(c["name"], st, year, rid)
                won = deciding == "rcv_first" and c["votes"] == top
                # Incumbency is on the past-results row, not in the first-round file.
                inc = ""
                for key in ("dem", "rep"):
                    if c["name"] == r.get(f"{key}Candidate") and r.get(f"{key}Incumbent"):
                        inc = "appointed" if r.get(f"{key}Appointed") else 1
                totals.append([rid, first_round_name, cid, names.name.get(cid, c["name"]), c["name"], party, PARTY_LABEL.get(p, "") if party != p or p in "LG" else "", party if party in "DR" else "O", c["votes"], inc, 1 if won else "", fr_source])
                listed += c["votes"]
            if fr["total"] - listed > 0:
                totals.append([rid, first_round_name, "", "Other candidates", "", "O", "", "O", fr["total"] - listed, "", "", fr_source])
            if deciding == "rcv_first":
                races[-1][10] = fr["total"]
                if fr["total"] != total:
                    problems.append(f"{rid}: first-choice total {fr['total']} differs from the stored total {total}")
    for p in cur["pres"]:
        if p["year"] in TABLE_YEARS:
            continue
        # "ME-01", "NE-02": the electoral vote of one congressional district.
        st, pd = (p["stateAbbr"][:2], str(int(p["stateAbbr"][3:]))) if "-" in p["stateAbbr"] else (p["stateAbbr"], "")
        rid = I.race_id(p["year"], st, "president", pd or None)
        other = p["totalVotes"] - p["demVotes"] - p["repVotes"]
        races.append([rid, p["year"], election_day(p["year"]), st, "president", pd, "", p.get("electoralVotes") or 1, "regular", "general", p["totalVotes"], "contested", "", ""])
        carried += carried_figures(rid, p)
        aliases.append([f'president-{p["stateAbbr"]}-{p["year"]}', rid, "past results key"])
        lead = "D" if p["demVotes"] >= p["repVotes"] else "R"
        for slot, nm, votes, inc in (("D", p.get("demCandidate"), p["demVotes"], p.get("demIncumbent")), ("R", p.get("repCandidate"), p["repVotes"], p.get("repIncumbent"))):
            cid = names.resolve(nm, st) if nm else ""
            totals.append([rid, "general", cid, names.name.get(cid, nm or ""), nm or "", slot, "", slot, votes, 1 if inc else "", 1 if slot == lead else "", SOURCE_TODAY])
        other = third_lines(cur.get("raceThird", {}).get((p["year"], st, "president", pd, "regular"), []), rid, "general", st, p["year"], names, other, totals)
        if other < 0:
            problems.append(f"{rid}: the named third candidates exceed the other votes by {-other}")
        if other > 0:
            totals.append([rid, "general", "", "Other candidates", "", "O", "", "O", other, "", "", SOURCE_TODAY])
    unused = sorted(k for k in first_rounds if k not in first_used and int(k.split("-")[-1] if k.split("-")[-1].isdigit() else k.split("-")[-2]) not in TABLE_YEARS)
    return races, totals, aliases, problems, unused, carried


CARRIED_COLS = ["race_id", "field", "on_file", "from_votes"]


# ── adapters: the working files the race tables are built from ─────────────────────────────────
# Years whose Senate, governor and House results come from a results table (data-entry/results-{year}/),
# not from the past-results files.
TABLE_YEARS = {2026}


def _csv_rows(path):
    import csv
    with open(path, newline="", encoding="utf-8") as f:
        return [{(k or "").strip(): (v or "").strip() for k, v in r.items()} for r in csv.DictReader(f)]


def _has(v):
    return v is not None and v.strip() != "" and v.strip().upper() not in ("N/A", "TBD")


def _num(v, as_int=False):
    m = re.match(r"\s*[-+]?\d+" if as_int else r"\s*[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?", v or "")
    if not m:
        return None
    x = float(m.group(0))
    return int(x) if as_int or x == int(x) else x  # a whole number is written without a decimal point, as JavaScript writes it


def _name_party(raw, default):
    """"Kelly Tshibaka (R)" in the Democratic column: the name, and the party the slot's candidate ran under
    (D, R, or I for anything else), as data-entry/build.js reads it."""
    m = re.search(r"\(([DRI])\)", raw, flags=re.I) or re.search(r"\(([A-Z]{1,3})\)\s*$", raw)
    if not m:
        return raw.strip(), default
    tag = m.group(1).upper()
    return raw.replace(m.group(0), "", 1).strip(), tag if tag in "DR" else "I"


def _past_row(r):
    pr = {"year": _num(r.get("year"), True) or 0, "demPct": _num(r.get("dem_pct")) or 0, "repPct": _num(r.get("rep_pct")) or 0}
    for key, side in (("dem", "D"), ("rep", "R")):
        if _has(r.get(f"{key}_candidate")):
            nm, party = _name_party(r[f"{key}_candidate"], side)
            pr[f"{key}Candidate"] = nm
            if party != side:
                pr[f"{key}Party"] = party
        v = _num((r.get(f"{key}_votes") or "").replace(",", ""), True)
        if v is not None:
            pr[f"{key}Votes"] = v
    tv = _num((r.get("total_votes") or "").replace(",", ""), True)
    if tv is not None:
        pr["totalVotes"] = tv
    if _has(r.get("margin")):
        pr["margin"] = _num(r["margin"]) or 0
    if _has(r.get("class")):
        pr["seatClass"] = _num(r["class"], True) or 0
    if _has(r.get("type")):
        pr["electionType"] = r["type"]
    inc = (r.get("incumbent") or "").strip().upper()
    appointed, inc = inc.endswith("*"), inc.rstrip("*")
    for key, side in (("dem", "D"), ("rep", "R")):
        if inc in (side, "BOTH"):
            pr[f"{key}Incumbent"] = True
            if appointed:
                pr[f"{key}Appointed"] = True
    return pr


def federal_files(root):
    """Senate, governor, U.S. House and presidential results from the four past-results files
    (data-entry/{office}_past_results.csv), read as data-entry/build.js reads them. A row added to or
    changed in one of those files is a race added or changed here."""
    fed, pres = [], []
    base = os.path.join(root, "data-entry")
    for office in ("senate", "governor", "house"):
        for r in _csv_rows(os.path.join(base, f"{office}_past_results.csv")):
            pr = _past_row(r)
            if not (pr["year"] > 0 and (pr["demPct"] > 0 or pr["repPct"] > 0 or pr.get("totalVotes", 0) > 0)):
                continue
            pr["office"] = office
            pr["key"] = f'{int(r["district_id"]):04d}' if office == "house" else r["state_abbr"]
            fed.append(pr)
    third = collections.defaultdict(list)
    tp = os.path.join(base, "race_third_candidates.csv")
    if os.path.exists(tp):
        for r in _csv_rows(tp):
            third[(int(r["year"]), r["state"], r["office"], r["district"], r["type"] or "regular")].append(
                {"candidate": r["candidate"], "party": r["party"], "votes": int(r["votes"]), "source": r["source"]})
    for r in _csv_rows(os.path.join(base, "president_past_results.csv")):
        abbr = r.get("state_abbr") or ""
        if not abbr:
            continue
        dp, rp = _num(r.get("dem_pct")) or 0, _num(r.get("rep_pct")) or 0
        e = {"stateAbbr": abbr, "electoralVotes": _num(r.get("electoral_votes"), True) or 0, "year": _num(r.get("year"), True) or 0, "demPct": dp, "repPct": rp,
             "margin": _num(f"{rp - dp:.2f}")}
        for k, col in (("demVotes", "dem_votes"), ("repVotes", "rep_votes"), ("voteMargin", "vote_margin"), ("totalVotes", "total_votes")):
            v = _num((r.get(col) or "").replace(",", ""), True)
            if v is not None:
                e[k] = v
        for k, col in (("demCandidate", "dem_candidate"), ("repCandidate", "rep_candidate")):
            if _has(r.get(col)):
                e[k] = r[col]
        inc = (r.get("incumbent") or "").strip().upper()
        if inc in ("D", "BOTH"):
            e["demIncumbent"] = True
        if inc in ("R", "BOTH"):
            e["repIncumbent"] = True
        pres.append(e)
    return {"fedRaces": fed, "pres": pres, "raceThird": third}


def _js_key_order(d):
    """A JavaScript object lists whole-number keys first, in number order, then the rest as written; the
    district order of the site's tables came through one."""
    ints = sorted((k for k in d if re.fullmatch(r"0|[1-9]\d*", k) and int(k) < 2**32 - 1), key=int)
    seen = set(ints)
    return {k: d[k] for k in ints + [k for k in d if k not in seen]}


def stateleg_files(root, chamber_map, latest_map):
    """State legislative results from data-entry/state-leg-results/{ST}-{year}.json: one entry per state,
    year and chamber. `mapYear` is the map the election was held on, empty when it is the chamber's
    latest. A file added there, or a district changed in one, is added or changed here."""
    out = []
    folder = os.path.join(root, "data-entry", "state-leg-results")
    for f in sorted(os.listdir(folder)):
        m = re.fullmatch(r"([A-Z]{2})-(\d{4})\.json", f)
        if not m:
            continue
        st, year = m.group(1), int(m.group(2))
        for chamber, block in json.load(open(os.path.join(folder, f), encoding="utf-8")).items():
            used = chamber_map(st, "state_" + chamber, year)
            out.append({"abbr": st, "year": year, "chamber": chamber, "mapYear": int(used) if used and used != latest_map(st, "state_" + chamber) else None,
                        "source": block.get("source"), "note": block.get("note"), "districts": _js_key_order(block.get("districts") or {})})
    return {"legResults": out}


def carried_figures(rid, r):
    """Percentages and margins on file that are not what the votes give (two decimals; margin =
    Republican share minus Democratic share). Kept so nothing shown today changes unnoticed."""
    t = r.get("totalVotes")
    if not t:
        return [[rid, f, r[k], ""] for f, k in (("dem_pct", "demPct"), ("rep_pct", "repPct"), ("margin", "margin")) if r.get(k)]
    dp, rp = round(100 * r["demVotes"] / t, 2), round(100 * r["repVotes"] / t, 2)
    out = []
    for field, have, calc in (("dem_pct", r.get("demPct"), dp), ("rep_pct", r.get("repPct"), rp), ("margin", r.get("margin"), round(rp - dp, 2))):
        if have is not None and have != calc:
            out.append([rid, field, have, calc])
    return out


def roundtrip(cur, races, totals, aliases, fips_state):
    """Rebuild today's two-slot figures from the standard rows and list every difference."""
    by_old = {a[0]: a[1] for a in aliases}
    race = {r[0]: r for r in races}
    rows = collections.defaultdict(list)
    for t in totals:
        rows[(t[0], t[1])].append(t)
    diffs = []

    def compare(old, dem, rep, total, label):
        rid = by_old.get(old)
        if not rid:
            diffs.append(f"{label}: no race id")
            return
        rc = race[rid]
        got = rows.get((rid, rc[9]), [])
        if rc[9] == "rcv_first":
            return  # held as every candidate's first choices; checked against the stored total in `federal`
        d = sum(t[8] for t in got if t[7] == "D")
        r_ = sum(t[8] for t in got if t[7] == "R")
        tot = sum(t[8] for t in got)
        if (d, r_) != (dem, rep) or (tot != total and not rc[13]) or rc[10] != tot:
            diffs.append(f"{label} {rid}: today D {dem} R {rep} total {total}; standard D {d} R {r_} total {tot}")

    n = 0
    for r in cur["fedRaces"]:
        if r["year"] in TABLE_YEARS:
            continue
        st = fips_state[r["key"][:2]] if r["office"] == "house" else r["key"][:2]
        old = f'{r["office"]}-{st}{"-" + r["key"][2:] if r["office"] == "house" else ""}-{r["year"]}' + ("-special" if (r.get("electionType") or "").lower() == "special" else "")
        compare(old, r["demVotes"], r["repVotes"], r["totalVotes"], old)
        n += 1
    for p in cur["pres"]:
        if p["year"] in TABLE_YEARS:
            continue
        compare(f'president-{p["stateAbbr"]}-{p["year"]}', p["demVotes"], p["repVotes"], p["totalVotes"], "president")
        n += 1
    return n, diffs


NON_CANDIDATES = {"write-ins", "write-in", "writein", "scattering", "others", "other"}


def add_new_candidates(misses, names_path, aliases_path, today):
    """Names in the results that are not on the list. One agreeing person in the state: the spelling
    is added to that person (listed for review). Nobody agreeing: a new person with a proposed
    standard name. Appends to data/edits/candidate_names.csv and returns what it did."""
    import csv
    rows = list(csv.DictReader(open(names_path)))
    ids = {r["candidate_id"] for r in rows} | {r["old_id"] for r in csv.DictReader(open(aliases_path))}
    by_last = collections.defaultdict(list)
    std_in_state = collections.defaultdict(set)
    for r in rows:
        t = N.parse_name(r["spelling"])
        if t:
            by_last[(r["state"], t["last"])].append((r["candidate_id"], t))
        if r["basis"].startswith("standard name"):
            std_in_state[(N.safe_key(r["spelling"]), r["state"])].add(r["candidate_id"])
    added, joined, held = [], [], []
    out = []
    new_by_key = {}
    for (sp, st), _ in sorted(misses.items()):
        if N.safe_key(sp) in {N.safe_key(x) for x in NON_CANDIDATES}:
            continue
        t = N.parse_name(sp)
        hits = sorted({cid for cid, t2 in by_last.get((st, t["last"]), []) if N.name_conflict(t, t2) is None}) if t else []
        if len(hits) == 1:
            out.append([sp, st, hits[0], "source spelling, joined on an agreeing name with the only such person in the state", f"added {today}; open to review"])
            joined.append((sp, st, hits[0]))
            continue
        if len(hits) > 1:
            held.append((sp, st, hits))
            continue
        name, _ = N.propose_standard_name(sp, [sp])
        key = (N.safe_key(name), st)
        if len(std_in_state.get(key, ())) == 1:  # the proposed name is one person's standard name already
            cid = next(iter(std_in_state[key]))
            out.append([sp, st, cid, "source spelling, joined to the person in the state with the same standard name", f"added {today}; open to review"])
            joined.append((sp, st, cid))
            continue
        if key in new_by_key:  # a second spelling of a person added in this run
            out.append([sp, st, new_by_key[key], "source spelling", f"added {today}"])
            continue
        cid = N.slug(name)
        if cid in ids:
            cid = f"{cid}-{st.lower()}"
        n, c = 2, cid
        while c in ids:
            c = f"{cid}-{n}"; n += 1
        ids.add(c)
        new_by_key[key] = c
        shared = ", shared name" if std_in_state.get(key) else ""
        out.append([name, st, c, "standard name" + shared, f"new person, first seen in race results; added {today}"])
        if sp != name:
            out.append([sp, st, c, "source spelling", f"added {today}"])
        added.append((sp, st, c))
    with open(names_path, "a", newline="") as f:
        csv.writer(f, lineterminator="\n").writerows(out)
    return added, joined, held


FIRST_ROUND_SOURCES = {"Louisiana Secretary of State": "la_sos", "Georgia Secretary of State": "state_election_office", "Alaska Division of Elections": "ak_doe"}


def stateleg_first_rounds(root):
    """data-entry/state-leg-results/first_rounds.csv: the first count of a legislative seat decided by a
    runoff (Louisiana's October primary), one row per candidate. (state, year, chamber, district) -> rows."""
    out = collections.defaultdict(list)
    path = os.path.join(root, "data-entry", "state-leg-results", "first_rounds.csv")
    if os.path.exists(path):
        with open(path, newline="", encoding="utf-8") as f:
            for r in csv.DictReader(f):
                out[(r["state"], int(r["year"]), r["chamber"], r["district"])].append(r)
    return out


def stateleg(cur, names, first_rounds=None):
    """data/stateLegResults.ts -> one race per district (per numbered seat where the seats are
    labelled), one row per candidate. Returns races, totals, aliases, problems.
    `first_rounds` (stateleg_first_rounds): a seat decided by a runoff also gets its first count, as rows
    of the round its file names ("primary"). The race's own lines stay in the round "general", the name
    every legislative race's deciding round has, and its date becomes the runoff's where the file gives none."""
    races, totals, aliases, problems = [], [], [], []
    first_rounds = dict(first_rounds or {})
    chamber_years, carried = [], []
    seen_chambers = collections.Counter()
    assigned = {}  # (race_id, candidate_id) -> party, where the file's district sums give one
    for x in cur["legResults"]:
        st, year, office = x["abbr"], x["year"], I.CHAMBER_OFFICE[x["chamber"]]
        source = next((code for key, code in LEG_SOURCES if key in x["source"]), SOURCE_TODAY)
        seen_chambers[(st, year)] += 1
        chamber_years.append([year, st, office, x.get("mapYear") or "", source, x["source"], x.get("note") or "", seen_chambers[(st, year)], "|".join(x["districts"])])
        for key, r in x["districts"].items():
            cands = r.get("candidates") or []
            posts = sorted({c.get("post") for c in cands if c.get("post")})
            by_post = bool(posts) and all(c.get("post") for c in cands)
            status = "no_count" if r.get("noCount") else "uncontested" if r.get("uncontested") else "contested"
            old = f'stateleg-{st}-{x["chamber"]}-{key}-{year}'
            date = election_day(year) if year % 2 == 0 else ""
            groups = [(p, [c for c in cands if c.get("post") == p]) for p in posts] if by_post else [(None, cands)]
            for post, cs in groups:
                rid = I.race_id(year, st, office, key, post=post)
                winners = sum(1 for c in cs if c.get("winner"))
                rows, listed, note_over = [], 0, ""
                # Nonpartisan ballot (Nebraska): the candidates carry no party but the district's
                # sums do. Take the one way of giving each candidate a side that adds up to them.
                side = {}
                loose = [i for i, c in enumerate(cs) if c["party"] not in ("D", "R")]
                fixed = {p_: sum(c["votes"] or 0 for c in cs if c["party"] == p_) for p_ in "DR"}
                want = ((r["demVotes"] or 0) - fixed["D"], (r["repVotes"] or 0) - fixed["R"])
                if st == "NE" and not by_post and loose and want != (0, 0) and len(loose) <= 6 and all(c["votes"] is not None for c in cs):
                    import itertools
                    fits = [combo for combo in itertools.product("DRO", repeat=len(loose))
                            if (sum(cs[i]["votes"] for i, p_ in zip(loose, combo) if p_ == "D"), sum(cs[i]["votes"] for i, p_ in zip(loose, combo) if p_ == "R")) == want
                            and all(p_ == "O" or cs[i]["votes"] > 0 for i, p_ in zip(loose, combo))]
                    if len(fits) == 1:
                        side = {i: p_ for i, p_ in zip(loose, fits[0])}
                    else:
                        problems.append(f"{rid}: {len(fits)} ways to match the candidates to the party sums")
                for i, c in enumerate(cs):
                    cid = names.resolve(c["name"], st, year, rid)
                    party = c["party"] if c["party"] in ("D", "R") else "O"  # as the file has it
                    slot = side.get(i, party)                                 # the side its votes count on
                    if st == "NE" and i in side and cid:
                        assigned[(rid, cid)] = slot
                    v = c["votes"]
                    rows.append([rid, "general", cid, names.name.get(cid, c["name"]), c["name"], party, "", slot, "" if v is None else v, 1 if c.get("incumbent") else "", 1 if c.get("winner") else "", source])
                    listed += v or 0
                if by_post:
                    total = listed if not r.get("noCount") else ""
                else:
                    total = "" if r["totalVotes"] is None else r["totalVotes"]
                    dem, rep, oth = r["demVotes"] or 0, r["repVotes"] or 0, r["othVotes"] or 0
                    if not cs and total != "":
                        # Transcribed as party columns: nobody is named.
                        for party, v in (("D", dem), ("R", rep), ("O", oth)):
                            if v:
                                rows.append([rid, "general", "", {"D": "Democratic candidates", "R": "Republican candidates", "O": "Other candidates"}[party], "", party, "", party, v, "", "", source])
                    elif total != "" and listed != total:
                        if total > listed:
                            rows.append([rid, "general", "", "Other candidates", "", "O", "", "O", total - listed, "", "", source])
                        else:
                            problems.append(f"{rid}: candidates {listed} exceed today's total {total}")
                            note_over = f"today's file gives a total of {total}, {listed - total} fewer than its candidates"
                            carried.append([rid, "total_votes", total, listed])
                            total = listed
                    if total != "" and dem + rep + oth != total and not note_over:
                        problems.append(f"{rid}: D+R+other {dem + rep + oth} differs from the total {total}")
                    # The party sums on file are what every map and margin is worked from. Where the
                    # candidate rows do not add up to them, the sum on file is carried beside the rows.
                    if total != "":
                        for field, on_file, s_ in (("dem_votes", dem, "D"), ("rep_votes", rep, "R")):
                            from_rows = sum(x[8] or 0 for x in rows if x[7] == s_)
                            if from_rows != on_file:
                                carried.append([rid, field, on_file, from_rows])
                                note_over = note_over or "the party sums on file differ from the candidate rows (see carried_figures.csv)"
                # a district's own note in the file (why a seat holds no count) comes first
                note = r.get("note") or ("votes the source could not place in a district" if key.strip().lower() == "statewide" else note_over)
                for fr in first_rounds.pop((st, year, x["chamber"], key), []) if not by_post else []:
                    fp = fr["party"] if fr["party"] in ("D", "R") else "O"
                    cid = names.resolve(fr["candidate"], st, year, rid)
                    rows.append([rid, fr["round"], cid, names.name.get(cid, fr["candidate"]), fr["candidate"], fp, "", fp, int(fr["votes"]), "", "", FIRST_ROUND_SOURCES[fr["source"]]])
                races.append([rid, year, date, st, office, I.district_number(key), post or "", max(winners, 1), "regular", "general", total, status, "", note])
                totals += rows
                aliases.append([old + (f"-{post}" if post else ""), rid, "legislative results key"])
    problems += [f"first round on file for {k}, which is not a race" for k in sorted(first_rounds) if k[1] != 2026]  # 2026: races_more.results_2026
    return races, totals, aliases, problems, assigned, chamber_years, carried


# `position` and `districts`: the order the source lists the chambers of a year and the districts of
# a chamber, which tables on the site follow where the district names are not numbers.
CHAMBER_YEAR_COLS = ["year", "state", "office", "map", "source", "source_as_written", "note", "position", "districts"]


def stateleg_roundtrip(cur, races, totals, aliases, names, carried=()):
    """Rebuild each district's figures and candidate list from the standard rows; list differences."""
    by_old = collections.defaultdict(list)
    for a in aliases:
        by_old[a[0].rsplit("-", 1)[0] if a[2] == "legislative results key" and a[1].split("-")[-1].startswith("post") else a[0]].append(a[1])
    rows = collections.defaultdict(list)
    for t in totals:
        rows[t[0]].append(t)
    race = {r[0]: r for r in races}
    diffs, n = [], 0
    on_file = {(c[0], c[1]): c[2] for c in carried}
    for x in cur["legResults"]:
        for key, r in x["districts"].items():
            n += 1
            old = f'stateleg-{x["abbr"]}-{x["chamber"]}-{key}-{x["year"]}'
            rids = by_old.get(old, [])
            if not rids:
                diffs.append(f"{old}: no race id")
                continue
            got = [t for rid in rids for t in rows[rid] if t[1] == race[rid][9]]  # the deciding round: a first count is not in the file
            if r.get("noCount"):
                if any(t[8] != "" for t in got) or any(race[rid][11] != "no_count" for rid in rids):
                    diffs.append(f"{old}: a count where today has none")
            else:
                d = on_file.get((rids[0], "dem_votes"), sum(t[8] for t in got if t[7] == "D"))
                rp = on_file.get((rids[0], "rep_votes"), sum(t[8] for t in got if t[7] == "R"))
                tot = on_file.get((rids[0], "total_votes"), sum(t[8] for t in got))
                if (d, rp, tot) != (r["demVotes"] or 0, r["repVotes"] or 0, r["totalVotes"] or 0):
                    diffs.append(f"{old}: today D {r['demVotes']} R {r['repVotes']} total {r['totalVotes']}; standard D {d} R {rp} total {tot}")
            held = any("whole district total" in race[rid][13] for rid in rids)
            want = sorted((c["name"], "" if c["votes"] is None else c["votes"], bool(c.get("winner")), bool(c.get("incumbent"))) for c in r.get("candidates") or [])
            have = sorted((t[4], t[8], bool(t[10]), bool(t[9])) for t in got if t[4])
            if want != have and not held:
                diffs.append(f"{old}: candidate rows differ")
    return n, diffs
