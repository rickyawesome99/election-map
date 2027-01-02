#!/usr/bin/env python3
"""Build the 2026 official-results files from scripts/results_2026/fetch.py's raw downloads.

    python3 scripts/results_2026/build.py

Source rule (Call the Map's): every count is an official count. A state on data-entry/results-2026/
sources.csv with kind=direct is read from its election office's own file; every other state, and
any race a direct file lacks, from civicAPI (which gathers the states' and counties' official
counts). No news organization's counts are used. The NYT/AP state-leg snapshot
(results_2026_state_leg.csv) is only the roster of expected races and a check column.

Writes to data-entry/results-2026/ (columns in its README.md):
    races.csv          one row per race: candidates by party, percentages, margin (R−D), checks
    candidates.csv     one row per race × candidate, statewide
    counties.csv       one row per race × county × candidate
    precincts/ST.csv.gz  one row per race × precinct × candidate, direct sources only
    county_{senate,senate_special,governor,house}_results_2026.csv, house_district_county_results_2026.csv
                       the same county figures in the layout of the past-year files
    coverage.csv       per state × office: races expected, found, source, levels, check spread
    build_log.txt      unmatched counties, skipped feed races, the largest check differences
"""
import csv, hashlib, json, os, pickle, re, sys
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

import adapter_civicapi
from adapters_direct import ADAPTERS
from common import ENTRY, OFFICES, OUT, RAW, STATES, is_overunder, is_write_in, name_key, nyt_seat, party_simple, sources, tidy_name, write_csv

LOG = []


def log(msg):
    LOG.append(msg)
    print(msg)


# ---------------------------------------------------------------- reader cache
# A state's reader gives the same rows while its code and its files are the same, so its result is kept in
# .standard-work/results_2026_cache/{ST}.pkl (git-ignored) and taken again on the next build. The key is the
# text of every script in this folder but the {xx}_precincts.py readers of other states (one is counted where the
# state's own reader imports it), and the size and time of every file under raw/direct/{ST}/ and of
# every other file of the repository the reader opened when it last ran (recorded by Python's "open" audit
# event). A reader that reads a file outside its folder through something other than Python's open (a
# subprocess, Arrow) must list it in CACHE_EXTRA. RESULTS_2026_NO_CACHE=1 reads every state afresh.
# Added 2026-12-27.
CACHE_DIR = OUT.parents[1] / ".standard-work" / "results_2026_cache"
CACHE_EXTRA = {}   # state -> paths (relative to the repository) read outside raw/direct/{ST}/ and unseen by the audit
CACHE_USE = {"taken": [], "read": []}
_OPENED = None


def _audit(event, args):
    if _OPENED is not None and event == "open" and isinstance(args[0], (str, bytes, os.PathLike)):
        _OPENED.add(os.fspath(args[0]) if not isinstance(args[0], bytes) else args[0].decode("utf-8", "replace"))


sys.addaudithook(_audit)


def _sig(path):
    try:
        st_ = os.stat(path)
        return [st_.st_size, st_.st_mtime_ns]
    except OSError:
        return None


def _code_sig(st):
    here = Path(__file__).parent
    mine, todo = set(), [f"{st.lower()}_precincts"]
    while todo:   # the state's own reader and the readers it imports (Pennsylvania's uses Missouri's)
        name = todo.pop()
        if name not in mine and (here / f"{name}.py").exists():
            mine.add(name)
            todo += re.findall(r"^\s*(?:import|from) ([a-z]{2}_precincts)\b", (here / f"{name}.py").read_text(), re.M)
    h = hashlib.blake2b(digest_size=16)
    for f in sorted(here.glob("*.py")):
        if re.fullmatch(r"[a-z]{2}_precincts", f.stem) and f.stem not in mine:
            continue
        h.update(f.name.encode() + b"\0" + f.read_bytes())
    h.update(sys.version.encode())
    return h.hexdigest()


def cached_adapter(st, adapter):
    global _OPENED
    repo = OUT.parents[1]
    folder = RAW / "direct" / st

    def inside():
        return {str(f): _sig(f) for f in sorted(folder.rglob("*")) if f.is_file()} if folder.exists() else {}

    spot = CACHE_DIR / f"{st}.pkl"
    code = _code_sig(st)
    if not os.environ.get("RESULTS_2026_NO_CACHE") and spot.exists():
        try:
            kept = pickle.loads(spot.read_bytes())
        except Exception:
            kept = None
        if kept and kept["code"] == code and kept["adapter"] == adapter and kept["inside"] == inside() \
                and all(_sig(f) == g for f, g in kept["outside"].items()):
            CACHE_USE["taken"].append(st)
            return kept["value"]
    _OPENED = set()
    try:
        value = ADAPTERS[adapter](st)
    finally:
        opened, _OPENED = _OPENED, None
    outside = {}
    for f in sorted(opened | {str(repo / x) for x in CACHE_EXTRA.get(st, ())}):
        f = os.path.abspath(f)
        if f.startswith(str(repo) + os.sep) and not f.startswith(str(folder) + os.sep) and "__pycache__" not in f \
                and not f.endswith(".py") and os.path.isfile(f):
            outside[f] = _sig(f)
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    spot.write_bytes(pickle.dumps({"code": code, "adapter": adapter, "inside": inside(), "outside": outside, "value": value}, protocol=pickle.HIGHEST_PROTOCOL))
    CACHE_USE["read"].append(st)
    return value


# ---------------------------------------------------------------- roster

def roster():
    """Every 2026 general-election race we expect, keyed (office, state, seat, special)."""
    out = {}
    # The 506 Senate, governor and House seats on the 2026 ballot: a fixed list (data-entry/seats_2026.csv),
    # not the saved election-night feed.
    with (ENTRY / "seats_2026.csv").open() as f:
        for r in csv.DictReader(f):
            seat = str(int(r["race_id"][2:])) if r["office"] == "house" else ""
            out[(r["office"], r["state"], seat, int(r["special"]))] = {"race_id": r["race_id"], "label": r["label"], "ap_total": "", "ap_seats": 1, "uncontested": False}
    with (ENTRY / "results_2026_state_leg.csv").open() as f:
        for r in csv.DictReader(f):
            if "Primary" in r["race_type"]:
                continue
            office = "state_house" if r["chamber"] == "house" else "state_senate"
            seat = nyt_seat(r["seat"])
            special = 1 if "Special" in r["race_type"] else 0
            out[(office, r["state"], seat, special)] = {
                "race_id": f"{r['state']}-{'H' if office == 'state_house' else 'S'}-{seat}" + ("-SP" if special else ""),
                "label": f"{r['state']} {'House' if office == 'state_house' else 'Senate'} {r['seat']}" + (" (special)" if special else ""),
                "ap_total": r["total_votes"], "ap_seats": int(r["seats"] or 1), "uncontested": r["uncontested"] == "1",
                "ap_candidates": r["candidates"], "ap_winners": r["winners"], "ap_fetched": r["fetched_at"],
                "ap_certified": r.get("certified") == "1"}
    return out


def reconcile(races, ros):
    """AP marks some seats special that a source prints as regular (CO SD-17, VA HD-20) and the
    reverse; when a seat has one race only, take the roster's flag."""
    for k in list(races):
        alt = (k[0], k[1], k[2], 1 - k[3])
        if k not in ros and alt in ros and alt not in races:
            races[alt] = races.pop(k)
    return races


# ---------------------------------------------------------------- per-race assembly

class Race:
    def __init__(self, key):
        self.key = key
        self.state = defaultdict(int)                 # candidate → votes
        self.party = {}                               # candidate → party as printed
        self.county = defaultdict(int)                # (fips, candidate) → votes
        self.county_name = {}
        self.precinct = defaultdict(int)              # (fips, pid, pname, candidate) → votes
        self.vote_for = 1
        self.winner, self.incumbent = {}, {}
        self.state_contest = None
        self.contests = set()

    def add(self, r):
        if is_overunder(r.candidate):
            return
        self.vote_for = max(self.vote_for, int(r.vote_for or 1))
        self.party.setdefault(r.candidate, r.party)
        self.contests.add(r.contest)
        if r.winner:
            self.winner[r.candidate] = r.winner
        if r.incumbent:
            self.incumbent[r.candidate] = r.incumbent
        if r.level == "state":
            # A seat printed under two contest names statewide would double count; keep the first.
            if self.state_contest is None:
                self.state_contest = r.contest
            if r.contest == self.state_contest:
                self.state[r.candidate] += r.votes
        elif r.level == "county":
            self.county[(r.unit, r.candidate)] += r.votes
            self.county_name[r.unit] = r.unit_name
        else:
            fips, pid = r.unit.split(":", 1)
            self.precinct[(fips, pid, r.unit_name, r.candidate)] += r.votes

    def fill_levels(self):
        """Sum precincts up to counties and counties up to the state where a file lacks a level.
        Precincts with no county (HI overseas) count statewide only."""
        from_file = bool(self.county)
        if not self.county and self.precinct:
            for (fips, _, _, c), v in self.precinct.items():
                if fips:
                    self.county[(fips, c)] += v
        if not self.state:
            # Counties read from the file are the certified figures; precincts may cover only the counties that
            # post a file (New York, Pennsylvania, Oregon ...) or leave out withheld cells, so they give the
            # state only where the file has no county lines of its own.
            if self.precinct and not from_file:
                for (_, _, _, c), v in self.precinct.items():
                    self.state[c] += v
            else:
                for (_, c), v in self.county.items():
                    self.state[c] += v


def alaska_boroughs(precinct):
    """{(fips, pid, pname, candidate): votes} of an Alaska race (no county) -> {(borough fips, candidate): votes}, each
    candidate's borough rows adding up to the candidate's precinct sum (the placing of
    scripts/build-first-round-results.py: ak_rows, then settle)."""
    import importlib.util
    spec = importlib.util.spec_from_file_location("first_round_results", Path(__file__).resolve().parents[1] / "build-first-round-results.py")
    F = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(F)
    placed = F.ak_rows((pname, cand, v) for (_, _, pname, cand), v in precinct.items())
    cands, table = F.settle(placed)
    return defaultdict(int, {(f, c): n for f, vs in table.items() for c, n in zip(cands, vs) if n})


def assemble(rows):
    races = {}
    for r in rows:
        k = (r.office, r.state, r.seat, r.special)
        races.setdefault(k, Race(k)).add(r)
    for race in races.values():
        race.fill_levels()
    return races


# ---------------------------------------------------------------- AP fill-in

AP_SRC = {"kind": "ap", "source": "AP via NYT (unofficial)", "url": "https://static01.nyt.com/elections-assets/pages/data/2026-11-03/"}
# The same fill once AP marks the race certified (results_2026_state_leg.csv `certified`, 2026-12-19): AP
# then carries the state's certified count, as the federal certified layer below takes it.
AP_CERT_SRC = {"kind": "certified", "source": "AP certified count (via NYT)", "url": "https://static01.nyt.com/elections-assets/pages/data/2026-11-03/", "ap_cert": True}
# A legislative race civicAPI has (it stopped on 2026-11-28, before certification) whose count differs from
# AP's certified one: AP's count, with the feed's county rows scaled per candidate to add up to it.
AP_CERT_SCALED_SRC = {**AP_CERT_SRC, "source": "AP certified count (via NYT); county rows scaled from civicAPI"}


# Races where the official feed's count is known to be wrong and AP's is right, as {key: the feed's
# wrong total}. AP's count is used only while the feed still reads exactly that total, so an entry
# turns itself off when the feed is repaired. Checked 2026-12-02:
#   TN SD-13: civicAPI has White 62,240 / Wynn 26,130; the state's returns have about 33,400 / 31,000.
#   OH HD-44: Lucas County found early ballots left out of the canvass and certified a corrected
#     count on Dec 1 (Fournier 27,363, Schimmel 27,051); civicAPI still has the first count.
STALE_GAP = 0.005
FEED_STALE = {
    ("state_senate", "TN", "13", 0): 88370,
    ("state_house", "OH", "44", 0): 55481,
}


def scale_to(rows, target):
    """{key: votes} scaled to sum to `target`, largest remainder, so the parts add up exactly."""
    have = sum(rows.values())
    if have <= 0:
        return {}
    raw = {k: v * target / have for k, v in rows.items()}
    out = {k: int(v) for k, v in raw.items()}
    for k in sorted(raw, key=lambda k: raw[k] - out[k], reverse=True)[: target - sum(out.values())]:
        out[k] += 1
    return out


def certified_leg_race(key, r, cur):
    """AP's certified count for a legislative race the feed has: AP's candidates under the feed's spellings,
    and each candidate's feed county rows scaled to AP's count (a candidate the feed lacks gets none)."""
    race = rename(ap_race(key, r), match_names(ap_race(key, r), cur), cur)
    race.incumbent = {c: v for c, v in cur.incumbent.items() if c in race.state}
    race.county_name = dict(cur.county_name)
    for c, v in race.state.items():
        rows = {f: n for (f, cc), n in cur.county.items() if cc == c}
        for f, n in scale_to(rows, v).items():
            race.county[(f, c)] = n
    return race


def ap_race(key, r):
    """A Race from the NYT/AP snapshot's candidate string ("Name (R) 2800; Name (NP) 1778")."""
    race = Race(key)
    race.vote_for = r.get("ap_seats", 1)
    for part in (r.get("ap_candidates") or "").split(";"):
        m = re.match(r"^(.*) \(([^()]*)\) (\d+)$", part.strip().replace("’", "'"))
        if m:
            race.state[m.group(1)] += int(m.group(3))
            race.party.setdefault(m.group(1), m.group(2))
    won = {re.sub(r" \([^()]*\)$", "", w.strip()) for w in (r.get("ap_winners") or "").split(";") if w.strip()}
    race.winner = {c: "1" if c in won else "0" for c in race.state} if won else {}
    return race


# ---------------------------------------------------------------- certified counts (federal + governor)

# civicAPI stopped on 2026-11-28, before most states certified. data-entry/results_2026_certified.json
# (scripts/build-results-certified.py) holds AP's certified count for every Senate, governor and House race
# not read from a state file. User rule, 2026-12-18: the state-certified count comes first, and the county
# rows must add up to it. So a race still on civicAPI takes the certified count here, by the same merge
# rule as scripts/build-results-snapshot.ts certify(): AP's named candidates replace the feed's counts, AP's
# write-in total replaces the feed's write-ins when AP has one, anything else the feed lists stays; AP's
# county rows replace the feed's when AP has them (they add up to the race per candidate). The certified
# file is the previous run's: run this build again after build-results-certified.py.
CERT_FILE = ENTRY / "results_2026_certified.json"
CERT_OFFICES = ("senate", "governor", "house")


def _nk(name):
    """name_key with typographic quotes made plain: AP prints O’Donnell, the feed O'Donnell."""
    return name_key(re.sub(r"[’‘`]", "'", name))


def certified_race(key, cert, cur):
    feed_wi = {c for c in cur.state if is_write_in(c)}
    ap_wi = sum(c["votes"] for c in cert["candidates"] if c["write_in"])
    new = Race(key)
    new.vote_for, new.contests = cur.vote_for, cur.contests
    new.winner, new.incumbent = dict(cur.winner), dict(cur.incumbent)
    names = {}   # certified name → the feed's spelling
    for c, v in cur.state.items():
        if ap_wi and c in feed_wi:
            continue
        new.state[c] = v
        new.party[c] = cur.party.get(c, "")
    used = set()
    for c in cert["candidates"]:
        if c["write_in"]:
            continue
        p = party_simple(c["party"], c["name"])
        named = [f for f in new.state if f not in used and f not in feed_wi and _nk(f) == _nk(c["name"])]
        hit = next((f for f in named if party_simple(new.party.get(f), f) == p), None) or (named[0] if len(named) == 1 else None)
        if hit is None:
            hit = c["name"]
            new.party[hit] = c["party"]
        used.add(hit)
        names[c["name"]] = hit
        new.state[hit] = c["votes"]
    if ap_wi:
        new.state["Write-in"] = ap_wi
        new.party["Write-in"] = "Nonpartisan"
    if cert.get("counties"):
        kept = {c for c in new.state if c not in used and c != "Write-in"}   # feed-only candidates keep their county rows
        for (f, c), v in cur.county.items():
            if c in kept:
                new.county[(f, c)] += v
        for f, cc in cert["counties"].items():
            new.county_name[f] = cc.get("name", "")
            for c in cc["candidates"]:
                n = "Write-in" if c["write_in"] else names.get(c["name"], c["name"])
                if c["write_in"] and not ap_wi:
                    continue
                new.county[(f, n)] += c["votes"]
    else:
        new.county = defaultdict(int, cur.county)
        new.county_name = dict(cur.county_name)
    return new


def apply_certified(chosen, ros):
    if not CERT_FILE.exists():
        log("certified counts: no results_2026_certified.json; federal and governor rows stay on the feed")
        return
    cert_all = json.loads(CERT_FILE.read_text())
    src = {"kind": "certified", "source": "AP certified count (via NYT)", "url": "https://www.nytimes.com/interactive/2026/11/03/us/elections/results.html"}
    n = moved = 0
    for k, (race, s, meta, fetched) in list(chosen.items()):
        if k[0] not in CERT_OFFICES or s.get("kind") != "civicapi" or k not in ros:
            continue
        cert = cert_all["races"].get(f"{k[0]}|{ros[k]['race_id']}")
        if not cert or cert.get("kind") != "ap" or not cert.get("candidates"):
            continue
        new = certified_race(k, cert, race)
        before, after = sum(race.state.values()), sum(new.state.values())
        if dict(new.state) == dict(race.state) and dict(new.county) == dict(race.county):
            continue
        chosen[k] = (new, {**src, "url": cert.get("url") or src["url"]}, meta, cert_all.get("built", ""))
        n += 1
        moved += after - before
    log(f"certified counts: {n} federal/governor races moved off the frozen civicAPI count ({moved:+,} votes)")


# ---------------------------------------------------------------- candidates across sources

def match_names(direct, civic):
    """Direct source name → civicAPI's display name (and its call/incumbent flags), by surname
    and party; unmatched names are tidied (ALL CAPS → title case)."""
    out = {}
    pool = defaultdict(list)
    if civic:
        for c in civic.state:
            pool[(name_key(c), party_simple(civic.party.get(c), c))].append(c)
            pool[(name_key(c), None)].append(c)
    for c in direct.state:
        p = party_simple(direct.party.get(c), c)
        hit = pool.get((name_key(c), p)) or pool.get((name_key(c), None)) or []
        out[c] = hit[0] if len(hit) == 1 and not is_write_in(c) else tidy_name(c)
    return out


def _bare(c):
    return re.sub(r"\s+", " ", re.sub(r"\([^)]*\)", " ", c)).strip().lower()


def rename(race, names, civic):
    # A county or precinct row can spell a candidate differently from the statewide row: Georgia
    # prints "Sanford Bishop (I)(Dem)" in some counties and "Sanford Bishop (I) (Dem)" statewide.
    # Unmatched, the county name stayed a separate candidate with no party, and its votes fell
    # into the "other" column (66 county rows, found 2026-11-25). Match with the bracketed
    # markers removed when that points to exactly one statewide name.
    bare = defaultdict(set)
    for c in names:
        bare[_bare(c)].add(c)

    def nm(c):
        if c in names:
            return names[c]
        hit = bare.get(_bare(c)) or ()
        return names[next(iter(hit))] if len(hit) == 1 and not is_write_in(c) else c
    new = Race(race.key)
    new.vote_for = race.vote_for
    new.contests = race.contests
    for c, v in race.state.items():
        new.state[nm(c)] += v
        # A source that prints no party (SD's county workbooks) takes civicAPI's for the matched name.
        new.party.setdefault(nm(c), race.party.get(c, "") or (civic.party.get(nm(c), "") if civic else ""))
    for (f, c), v in race.county.items():
        new.county[(f, nm(c))] += v
    new.county_name = race.county_name
    for (f, pid, pn, c), v in race.precinct.items():
        new.precinct[(f, pid, pn, nm(c))] += v
    if civic:
        new.winner = {c: w for c, w in civic.winner.items() if c in new.state}
        new.incumbent = {c: i for c, i in civic.incumbent.items() if c in new.state}
    return new


# ---------------------------------------------------------------- figures

def party_totals(votes, party):
    t = {"D": 0, "R": 0, "O": 0}
    for c, v in votes.items():
        p = party_simple(party.get(c), c)
        t[p if p in ("D", "R") else "O"] += v
    return t


def pct(v, total):
    return round(100 * v / total, 2) if total else 0


def race_row(key, race, meta, src, civic, ros, fetched):
    office, state, seat, special = key
    votes = race.state
    total = sum(votes.values())
    ranked = sorted(votes, key=lambda c: (-votes[c], c))   # ties by name, so two runs give one order
    # Illinois's canvass prints each write-in candidate by name (party "Write-in" from il_sbe): not an opponent on the ballot.
    named = [c for c in ranked if not is_write_in(c) and not (key[1] in ("IL", "KY") and race.party.get(c) == "Write-in")]
    by_party = defaultdict(list)
    for c in ranked:
        by_party[party_simple(race.party.get(c), c)].append(c)
    t = party_totals(votes, race.party)
    vf = max(race.vote_for, ros.get("ap_seats", 1) if ros else 1)
    called = [c for c in ranked if race.winner.get(c) == "1"]
    parties = {party_simple(race.party.get(c), c) for c in named}
    contest = "uncontested" if len(named) <= vf else "same_party" if len(parties) == 1 else "contested"
    civic_total = sum(civic.state.values()) if civic else ""
    ap_total = int(ros["ap_total"]) if ros and ros.get("ap_total") else ""
    county_sum = sum(race.county.values())
    flags = []
    if src["kind"] == "ap" or src.get("ap_cert"):
        flags.append("unofficial_ap" if src["kind"] == "ap" else "ap_certified")
        if src is AP_CERT_SCALED_SRC:
            flags.append("county_scaled")
        if (meta or {}).get("ap_reason") == "replaced zero official count":
            flags.append("official_count_zero")
        if (meta or {}).get("ap_reason") == "replaced stale official count":
            flags.append("official_count_stale")
        ap_total = ""
    if not total:
        flags.append("ap_no_count" if src["kind"] == "ap" else "zero_votes")
    elif not race.county:
        flags.append("no_counties")
    elif getattr(race, "county_round", "") == "runoff":
        flags.append("counties_are_runoff")   # official rows, level runoff_county: the first round has no county rows
    elif abs(county_sum - total) > 0.005 * total:
        flags.append(f"county_sum_off({100 * (county_sum - total) / total:+.1f}%)")
    if src["kind"] == "direct" and civic_total and abs(total - civic_total) > 0.005 * civic_total:
        flags.append("differs_from_civicapi")
    if ap_total and total and total < 0.99 * ap_total:
        flags.append("behind_ap")
    if race.precinct and total and sum(race.precinct.values()) < 0.99 * total:
        flags.append("precincts_incomplete")
    if (meta or {}).get("county_dropped"):
        flags.append("feed_counties_all_zero")
    return {
        "office": office, "state": state, "seat": seat, "special": special,
        "race_id": ros["race_id"] if ros else f"{state}-{office}-{seat}",
        "label": ros["label"] if ros else "",
        "vote_for": vf, "contest": contest, "candidates_n": len(named),
        "dem_candidate": " / ".join(by_party["D"][:vf]), "rep_candidate": " / ".join(by_party["R"][:vf]),
        "dem_votes": t["D"], "rep_votes": t["R"], "oth_votes": t["O"], "total_votes": total,
        "dem_pct": pct(t["D"], total), "rep_pct": pct(t["R"], total), "oth_pct": pct(t["O"], total),
        "margin": round(pct(t["R"], total) - pct(t["D"], total), 2), "vote_margin": t["R"] - t["D"],
        "leader": " / ".join(named[:vf]), "leader_party": "/".join(party_simple(race.party.get(c), c) for c in named[:vf]),
        "called_winner": " / ".join(called), "called_party": "/".join(party_simple(race.party.get(c), c) for c in called),
        "source_kind": src["kind"], "source": src["source"], "source_url": src["url"], "fetched_at": fetched,
        "pct_reporting_feed": (meta or {}).get("pct_reporting", "") if src["kind"] == "civicapi" else "",
        "county_rows": len({f for f, _ in race.county}), "precinct_rows": len({(f, p) for f, p, _, _ in race.precinct}),
        "precinct_vote_share": round(sum(race.precinct.values()) / total, 4) if race.precinct and total else "",
        "check_civicapi_total": civic_total if src["kind"] == "direct" else "",
        "check_civicapi_diff_pct": round(100 * (total - civic_total) / civic_total, 3) if src["kind"] == "direct" and civic_total else "",
        "check_ap_total": ap_total,
        "check_ap_diff_pct": round(100 * (total - ap_total) / ap_total, 3) if ap_total else "",
        "flags": " ".join(flags),
        "candidates": "; ".join(f"{c} ({race.party.get(c) or '-'}) {votes[c]}" for c in ranked),
    }


RACE_FIELDS = ["office", "state", "seat", "special", "race_id", "label", "vote_for", "contest", "candidates_n",
               "dem_candidate", "rep_candidate", "dem_votes", "rep_votes", "oth_votes", "total_votes", "dem_pct", "rep_pct", "oth_pct",
               "margin", "vote_margin", "leader", "leader_party", "called_winner", "called_party",
               "source_kind", "source", "source_url", "fetched_at", "pct_reporting_feed", "county_rows", "precinct_rows", "precinct_vote_share",
               "check_civicapi_total", "check_civicapi_diff_pct", "check_ap_total", "check_ap_diff_pct", "flags", "candidates"]
KEY_FIELDS = ["office", "state", "seat", "special", "race_id"]


def main():
    manifest = json.loads((RAW / "manifest.json").read_text())
    src_by_state = {s["state"]: s for s in sources()}
    civic_src = {"kind": "civicapi", "source": "civicAPI", "url": "https://civicapi.org"}
    ros = roster()

    civ_rows, civ_meta, skipped = adapter_civicapi.load()
    civic = reconcile(assemble(civ_rows), ros)
    log(f"civicAPI: {len(civic)} races from {len(civ_meta)} payloads; {len(skipped)} skipped")
    for s in skipped:
        log(f"  skipped civicAPI {s['civic_id']} {s.get('name')}: {s.get('why', '')}")

    chosen = {}  # key → (race, src, meta, fetched)
    for k, race in civic.items():
        m = civ_meta.get(k, {})
        f = manifest.get(f"civicapi/race/{m.get('civic_id')}", {}).get("fetched_at", "")
        chosen[k] = (race, {**civic_src, "url": f"https://civicapi.org/race/{m.get('civic_id')}"}, m, f)

    for st, s in src_by_state.items():
        if s["kind"] != "direct":
            continue
        if f"direct/{st}" not in manifest:
            log(f"{st}: direct source not downloaded; civicAPI kept")
            continue
        rows, unmatched = cached_adapter(st, s["adapter"])
        for u in sorted(unmatched):
            log(f"  {st}: county name not matched to FIPS: {u!r}")
        direct = reconcile(assemble(rows), ros)
        fetched = manifest[f"direct/{st}"]["fetched_at"]
        n = 0
        for k, race in direct.items():
            if not race.state:
                continue
            c = civic.get(k)
            race = rename(race, match_names(race, c), c)
            if st == "AK" and k[0] in ("senate", "governor", "house") and not race.county and race.precinct:
                # Alaska counts by House district and prints nothing by borough. The state's own precinct lines are
                # placed in boroughs (2026-12-31), as for 2022 and 2024 (scripts/build-first-round-results.py): a
                # precinct by its code, a district's absentee, early and questioned ballots divided among the
                # district's boroughs in proportion to each candidate's precinct votes there. The rows give back the
                # precincts' sums exactly: the first choices, write-ins included. (Before, the feed's borough rows,
                # which stopped short of the certified count.) The legislature's boroughs are built apart, in the standard's
                # legislative county files (scripts/build-state-leg-county-own-precincts.py and the cast vote record).
                race.county = alaska_boroughs(race.precinct)
                if c is not None:
                    race.county_name = dict(c.county_name)
                race.county_source = "Alaska Division of Elections precinct results, placed in boroughs (district-level ballots divided)"
            elif st == "AK" and not race.county and c is not None and c.county:
                # no precinct lines: the feed's borough rows stay, for the candidates of the race
                for (f, cc), v in c.county.items():
                    if cc in race.state:
                        race.county[(f, cc)] = v
                race.county_name = dict(c.county_name)
                race.county_source = "civicAPI (borough rows: the Division of Elections counts by House district)"
            chosen[k] = (race, s, civ_meta.get(k), fetched)
            n += 1
        log(f"{st}: {n} races from {s['source']}")

    apply_certified(chosen, ros)

    # AP fill-in (user's call, 2026-11-12): a state-leg race no official source has (AK, DE, MA,
    # NH, VT), or one the official feed has at 0 votes while AP has a count (KY, MI), takes AP's
    # counts from the NYT snapshot, toplines only, as source_kind "ap" with the unofficial_ap
    # flag. In a chamber AP fills, an unopposed race AP didn't count stays in at 0 votes.
    official = {(k[0], k[1]) for k, (race, *_rest) in chosen.items() if sum(race.state.values())}
    filled = defaultdict(int)
    for k, r in ros.items():
        if not r.get("ap_candidates"):
            continue
        cur = chosen.get(k)
        stale = bool(cur) and FEED_STALE.get(k) == sum(cur[0].state.values())
        # civicAPI stopped on 2026-11-28, before most states certified, and AP kept taking the certified
        # counts (where a state's own file is read, AP equals it). A legislative race civicAPI has more
        # than STALE_GAP behind AP takes AP's count, flagged like the FEED_STALE races.
        if cur and not stale and cur[1].get("kind") == "civicapi" and k[0].startswith("state_"):
            have, ap_total = sum(cur[0].state.values()), int(float(r.get("ap_total") or 0))
            stale = have > 0 and ap_total > have * (1 + STALE_GAP)
        if cur and sum(cur[0].state.values()) and not stale:
            continue
        race = ap_race(k, r)
        if not sum(race.state.values()) and ((k[0], k[1]) in official or cur):
            continue
        if stale:   # the feed's spelling of each name is kept, so candidate pages still join
            race = rename(race, match_names(race, cur[0]), cur[0])
        reason = "replaced stale official count" if stale else "replaced zero official count" if cur else "no official source"
        chosen[k] = (race, AP_CERT_SRC if r.get("ap_certified") else AP_SRC, {"ap_reason": reason}, r.get("ap_fetched", ""))
        filled[(k[1], bool(r.get("ap_certified")))] += 1
    # Certified counts for legislative races still on civicAPI (user rule 2026-12-18: the state-certified
    # total comes first; breakdowns are fixed to add up to it). Checked 2026-12-19: in Ohio AP's certified
    # legislative counts equal the Secretary of State's official canvass for all 105 races compared.
    moved = defaultdict(int)
    for k, (race, s, meta, fetched) in list(chosen.items()):
        r = ros.get(k)
        if s.get("kind") != "civicapi" or not k[0].startswith("state_") or not r or not r.get("ap_certified"):
            continue
        ap_total = sum(ap_race(k, r).state.values())
        if ap_total <= 0 or ap_total == sum(race.state.values()):
            continue
        chosen[k] = (certified_leg_race(k, r, race), AP_CERT_SCALED_SRC, meta, r.get("ap_fetched", ""))
        moved[k[1]] += 1
    log(f"certified legislative counts over civicAPI: {sum(moved.values())} races: " + " ".join(f"{st} {n}" for st, n in sorted(moved.items())))
    log(f"AP fill-in: {sum(filled.values())} races, certified: " + " ".join(f"{st} {n}" for (st, c), n in sorted(filled.items()) if c)
        + "; still unofficial: " + " ".join(f"{st} {n}" for (st, c), n in sorted(filled.items()) if not c))

    # Runoffs (user decision 2026-12-13: a race decided in a runoff is counted on its runoff). The
    # race keeps its names, parties (unless the file's `party` column gives one) and incumbency from the first round; its votes, county rows and
    # winner become the runoff's, from data-entry/results_2026_state_leg_runoffs.csv (state election
    # offices' official runoff counts, entered by hand). The first round's precinct rows are dropped.
    ran = defaultdict(list)
    with (ENTRY / "results_2026_state_leg_runoffs.csv").open() as f:
        for r in csv.DictReader(f):
            ran[(r["office"], r["state"], r["seat"], int(r["special"]))].append(r)
    # Official rows entered by hand (data-entry/results_2026_official_rows.csv, approved 2026-12-24), for the
    # few races where the files above hold the wrong round or lack counties and the office's own figures are
    # known. `total` rows replace the race's statewide lines and drop its county and precinct rows (a race
    # with total rows is then left alone by the runoff step: Mississippi House 77's lines are its first
    # round, and its runoff is on the special-election list). `county` rows replace the race's county rows
    # and must add up to the race for every candidate. A `no_counties` row removes the race's county rows.
    # `runoff_county` rows (2026-12-27) are the county rows of the race's runoff where the runoff is a row of the
    # special-election list and this file's lines are the first round (Mississippi House 77: the state certifies
    # the district total only, and the two counties' recapitulation sheets of the runoff give its counties; the
    # first round has no county figures). They must add up, candidate by candidate, to the list's runoff, and
    # the standard files them under the runoff, the round whose size they are.
    hand = defaultdict(lambda: defaultdict(list))
    with (ENTRY / "results_2026_official_rows.csv").open() as f:
        for r in csv.DictReader(f):
            hand[(r["office"], r["state"], r["seat"], int(r["special"]))][r["level"]].append(r)
    for k, by in hand.items():
        if k not in chosen:
            raise SystemExit(f"official rows {k}: race not in the build")
        race, src, meta, fetched = chosen[k]
        if by.get("total"):
            rows = by["total"]
            race.state, race.county, race.precinct, race.winner = defaultdict(int), defaultdict(int), defaultdict(int), {}
            for r in rows:
                race.state[r["candidate"]] += int(r["votes"])
                race.party[r["candidate"]] = r["party"]
                race.winner[r["candidate"]] = r["winner"]
            chosen[k] = (race, {"kind": "direct", "source": rows[0]["source"], "url": rows[0]["source_url"]}, None, "2026-12-24")
            ran.pop(k, None)
            log(f"official rows {k}: total lines from {rows[0]['source']}")
        if by.get("county") or by.get("no_counties"):
            rows = by.get("county", [])
            unknown = {r["candidate"] for r in rows} - set(race.state)
            if unknown:
                raise SystemExit(f"official rows {k}: {sorted(unknown)} not among the race's candidates {sorted(race.state)}")
            race.county = defaultdict(int)
            for r in rows:
                race.county[(r["county_fips"], r["candidate"])] += int(r["votes"])
            sums = defaultdict(int)
            for (_, c), v in race.county.items():
                sums[c] += v
            if rows and any(sums[c] != v for c, v in race.state.items()):
                raise SystemExit(f"official rows {k}: counties {dict(sums)} do not add up to the race {dict(race.state)}")
            if rows:
                race.county_source = rows[0]["source"]
            log(f"official rows {k}: {len({r['county_fips'] for r in rows})} counties" + (f" from {rows[0]['source']}" if rows else " (county rows removed)"))
        if by.get("runoff_county"):
            rows = by["runoff_county"]
            unknown = {r["candidate"] for r in rows} - set(race.state)
            if unknown:
                raise SystemExit(f"official rows {k}: {sorted(unknown)} not among the race's candidates {sorted(race.state)}")
            office, st, seat, special = k
            with (ENTRY / "specials" / "special_elections.csv").open(newline="") as f:
                listed = [e for e in csv.DictReader(f) if e["state"] == st and e["seat"] == seat and e["office"] == office.replace("_", "-") and e["date"][:4] in ("2026", "2027") and e["round"] == "runoff"]
            if len(listed) != 1:
                raise SystemExit(f"official rows {k}: {len(listed)} runoff rows on the special-election list")
            surname = lambda n: name_key(n).split()[-1]
            want = {surname(c["name"]): int(c["votes"]) for c in json.loads(listed[0]["candidates"])}
            race.county = defaultdict(int)
            sums = defaultdict(int)
            for r in rows:
                race.county[(r["county_fips"], r["candidate"])] += int(r["votes"])
                sums[surname(r["candidate"])] += int(r["votes"])
            if dict(sums) != want:
                raise SystemExit(f"official rows {k}: runoff counties {dict(sums)} do not add up to the list's runoff {want}")
            race.county_source, race.county_round = rows[0]["source"], "runoff"
            log(f"official rows {k}: {len({r['county_fips'] for r in rows})} counties of the runoff from {rows[0]['source']}")
    for k, rows in ran.items():
        if k not in chosen:
            log(f"runoff {k}: race not in the build; skipped")
            continue
        race, src, meta, fetched = chosen[k]
        unknown = {r["candidate"] for r in rows} - set(race.state)
        if unknown:
            raise SystemExit(f"runoff {k}: {sorted(unknown)} not among the first round's candidates {sorted(race.state)}")
        first = dict(race.state)
        race.state, race.county, race.precinct = defaultdict(int), defaultdict(int), defaultdict(int)
        for r in rows:
            race.state[r["candidate"]] += int(r["votes"])
            race.county[(r["county_fips"], r["candidate"])] += int(r["votes"])
            race.winner[r["candidate"]] = r["winner"]
            # `party`: a known affiliation for a candidate the ballot lists without one (Mississippi's
            # special elections print no party). User decision 2026-12-14, from each candidate's own
            # record: Cheatham and Lott (HD-70) Democrats, Sullivan (HD-77) Republican.
            if r.get("party"):
                race.party[r["candidate"]] = r["party"]
        src = {"kind": "direct", "source": f"{rows[0]['source']} ({rows[0]['runoff_date']} runoff)", "url": rows[0]["source_url"]}
        chosen[k] = (race, src, meta, rows[0]["runoff_date"])
        log(f"runoff {k}: {dict(race.state)} replaces the first round {first}")

    races, cands, counties = [], [], []
    precincts = defaultdict(list)
    tmpl = {}
    with (ENTRY.parent / "data" / "county_template.csv").open() as f:
        for r in csv.DictReader(f):
            tmpl[r["county_id"]] = r["county_name"]

    for k in sorted(chosen, key=lambda k: (OFFICES.index(k[0]), k[1], _seat_sort(k[2]), k[3])):
        race, src, meta, fetched = chosen[k]
        row = race_row(k, race, meta, src, civic.get(k), ros.get(k), fetched)
        races.append(row)
        keyd = {f: row[f] for f in KEY_FIELDS}
        total = row["total_votes"]
        ranked = sorted(race.state, key=lambda c: (-race.state[c], c))
        for i, c in enumerate(ranked, 1):
            cands.append({**keyd, "candidate": c, "party": race.party.get(c, ""), "party_simple": party_simple(race.party.get(c), c),
                          "votes": race.state[c], "pct": pct(race.state[c], total), "rank": i,
                          "called_winner": race.winner.get(c, ""), "incumbent": race.incumbent.get(c, ""), "source": src["source"]})
        ctot = defaultdict(int)
        for (fips, c), v in race.county.items():
            ctot[fips] += v
        for (fips, c), v in sorted(race.county.items(), key=lambda x: (x[0][0], -x[1], x[0][1])):
            counties.append({**keyd, "county_fips": fips, "county_name": tmpl.get(fips) or race.county_name.get(fips, ""),
                             "candidate": c, "party_simple": party_simple(race.party.get(c), c), "votes": v,
                             "pct": pct(v, ctot[fips]), "county_total": ctot[fips], "source": getattr(race, "county_source", "") or src["source"]})
        for (fips, pid, pname, c), v in race.precinct.items():
            precincts[k[1]].append({**keyd, "county_fips": fips, "county_name": tmpl.get(fips, ""), "precinct_id": pid, "precinct_name": pname,
                                    "candidate": c, "party_simple": party_simple(race.party.get(c), c), "votes": v})

    nob = 0
    for k, r in ros.items():
        if k in chosen or (k[0], k[1]) not in official or not r.get("uncontested") or r.get("ap_total") not in ("", "0"):
            continue
        # Unopposed seats that never reach the ballot (FL, OK, AR) or were settled in the primary
        # (HI): no official count exists. AP's roster supplies the name only.
        nob += 1
        names = [re.sub(r"\s+\d+$", "", c).strip() for c in (r.get("ap_candidates") or "").split(";") if c.strip()]
        names = [n for n in names if not re.search(r"write-?ins?", n, re.I)]
        races.append({"office": k[0], "state": k[1], "seat": k[2], "special": k[3], "race_id": r["race_id"], "label": r["label"],
                      "vote_for": r.get("ap_seats", 1), "contest": "not_on_ballot", "candidates_n": len(names),
                      "leader": r.get("ap_winners") or " / ".join(names), "called_winner": r.get("ap_winners", ""),
                      "source_kind": "roster", "source": "AP roster (no ballot contest)", "total_votes": 0, "candidates": "; ".join(names)})
    races.sort(key=lambda r: (OFFICES.index(r["office"]), r["state"], _seat_sort(r["seat"]), int(r["special"])))
    log(f"not on the ballot (unopposed, AP roster names only): {nob}")
    write_csv(OUT / "races.csv", RACE_FIELDS, races)
    write_csv(OUT / "candidates.csv", KEY_FIELDS + ["candidate", "party", "party_simple", "votes", "pct", "rank", "called_winner", "incumbent", "source"], cands)
    write_csv(OUT / "counties.csv", KEY_FIELDS + ["county_fips", "county_name", "candidate", "party_simple", "votes", "pct", "county_total", "source"], counties)
    for st, rs in precincts.items():
        write_csv(OUT / "precincts" / f"{st}.csv.gz", KEY_FIELDS + ["county_fips", "county_name", "precinct_id", "precinct_name", "candidate", "party_simple", "votes"], rs, gz=True)
    write_compat(chosen, tmpl)
    write_coverage(races, ros, src_by_state)
    checks(races, ros)
    print(f"reader cache: {len(CACHE_USE['taken'])} states taken, {len(CACHE_USE['read'])} read" + (": " + " ".join(CACHE_USE["read"]) if CACHE_USE["read"] else ""))
    (OUT / "build_log.txt").write_text(f"built {datetime.now(timezone.utc):%Y-%m-%dT%H:%M:%SZ}\n" + "\n".join(LOG) + "\n")
    log(f"wrote {len(races)} races, {len(cands)} candidate rows, {len(counties)} county rows, "
        f"{sum(len(v) for v in precincts.values())} precinct rows ({len(precincts)} states)")


def _seat_sort(seat):
    m = re.match(r"(\d+)(.*)", seat)
    return (int(m.group(1)), m.group(2)) if m else (10**6, seat)


# ---------------------------------------------------------------- past-year layouts

def write_compat(chosen, tmpl):
    """County figures in the same layout as data-entry/county_*_results_YYYY.csv and
    house_district_county_results.csv. dem/gop are party sums (CA's same-party seats put both
    finalists in one column, as partyVotes() does)."""
    def party_split(race):
        out = defaultdict(lambda: {"D": 0, "R": 0, "O": 0})
        for (fips, c), v in race.county.items():
            p = party_simple(race.party.get(c), c)
            out[fips][p if p in ("D", "R") else "O"] += v
        return out

    for office, special, name in (("senate", 0, "senate"), ("senate", 1, "senate_special"), ("governor", 0, "governor")):
        rows = []
        for k, (race, *_rest) in chosen.items():
            if k[0] != office or k[3] != special:
                continue
            for fips, t in party_split(race).items():
                rows.append({"state": k[1], "county_name": tmpl.get(fips) or race.county_name.get(fips, ""), "county_id": fips,
                             "dem_2026": t["D"], "gop_2026": t["R"], "oth_2026": t["O"], "total_2026": t["D"] + t["R"] + t["O"]})
        rows.sort(key=lambda r: (r["state"], r["county_name"]))
        write_csv(OUT / f"county_{name}_results_2026.csv", ["state", "county_name", "county_id", "dem_2026", "gop_2026", "oth_2026", "total_2026"], rows)

    pieces, county = [], defaultdict(lambda: {"D": 0, "R": 0, "O": 0, "n": 0, "state": ""})
    for k, (race, src, *_rest) in chosen.items():
        if k[0] != "house":
            continue
        for fips, t in party_split(race).items():
            pieces.append({"year": 2026, "state": k[1], "district": k[2], "county_fips": fips, "county_name": tmpl.get(fips) or race.county_name.get(fips, ""),
                           "dem": t["D"], "gop": t["R"], "oth": t["O"], "total": t["D"] + t["R"] + t["O"], "source": src["source"]})
            c = county[fips]
            c["state"] = k[1]
            c["name"] = tmpl.get(fips) or race.county_name.get(fips, "")
            for p in "DRO":
                c[p] += t[p]
            c["n"] += 1
    pieces.sort(key=lambda r: (r["state"], int(r["district"]), r["county_name"]))
    write_csv(OUT / "house_district_county_results_2026.csv", ["year", "state", "district", "county_fips", "county_name", "dem", "gop", "oth", "total", "source"], pieces)
    rows = [{"state": c["state"], "county_name": c["name"], "county_id": f, "dem_2026": c["D"], "gop_2026": c["R"], "oth_2026": c["O"],
             "total_2026": c["D"] + c["R"] + c["O"], "districts_2026": c["n"]} for f, c in county.items()]
    rows.sort(key=lambda r: (r["state"], r["county_name"]))
    write_csv(OUT / "county_house_results_2026.csv", ["state", "county_name", "county_id", "dem_2026", "gop_2026", "oth_2026", "total_2026", "districts_2026"], rows)


# ---------------------------------------------------------------- coverage + checks

def write_coverage(races, ros, src_by_state):
    have = defaultdict(list)
    for r in races:
        have[(r["state"], r["office"])].append(r)
    want = defaultdict(set)
    for k in ros:
        want[(k[1], k[0])].add(k)
    rows = []
    for st in STATES:
        for office in OFFICES:
            got = have.get((st, office), [])
            exp = want.get((st, office), set())
            if not got and not exp:
                continue
            gotk = {(r["office"], r["state"], r["seat"], int(r["special"])) for r in got}
            diffs = [abs(float(r["check_civicapi_diff_pct"])) for r in got if r.get("check_civicapi_diff_pct", "") != ""]
            apd = [abs(float(r["check_ap_diff_pct"])) for r in got if r.get("check_ap_diff_pct", "") != ""]
            rows.append({"state": st, "office": office, "expected": len(exp), "found": len(gotk & exp),
                         "missing": " ".join(sorted(k[2] + ("sp" if k[3] else "") for k in exp - gotk)),
                         "not_in_roster": " ".join(sorted(k[2] + ("sp" if k[3] else "") for k in gotk - exp)),
                         "source": "/".join(sorted({r["source"] for r in got if r["source_kind"] != "roster"})),
                         "not_on_ballot": sum(1 for r in got if r["contest"] == "not_on_ballot"),
                         "flagged": sum(1 for r in got if r.get("flags")),
                         "with_counties": sum(1 for r in got if r.get("county_rows")), "with_precincts": sum(1 for r in got if r.get("precinct_rows")),
                         "max_civicapi_diff_pct": max(diffs) if diffs else "", "max_ap_diff_pct": max(apd) if apd else ""})
    write_csv(OUT / "coverage.csv", list(rows[0]), rows)
    exp = sum(r["expected"] for r in rows)
    found = sum(r["found"] for r in rows)
    log(f"coverage: {found} of {exp} expected races have results")


def checks(races, ros):
    big = sorted((r for r in races if r.get("check_civicapi_diff_pct", "") != "" and abs(r["check_civicapi_diff_pct"]) > 0.5),
                 key=lambda r: -abs(r["check_civicapi_diff_pct"]))
    log(f"direct vs civicAPI: {len(big)} races differ by over 0.5%")
    for r in big[:40]:
        log(f"  {r['race_id']} {r['label']}: direct {r['total_votes']:,} vs civicAPI {r['check_civicapi_total']:,} ({r['check_civicapi_diff_pct']:+}%)")
    big = sorted((r for r in races if r.get("check_ap_diff_pct", "") != "" and abs(r["check_ap_diff_pct"]) > 1),
                 key=lambda r: -abs(r["check_ap_diff_pct"]))
    log(f"vs AP state-leg snapshot (2026-11-12): {len(big)} races differ by over 1%")
    for r in big[:40]:
        log(f"  {r['race_id']}: {r['source']} {r['total_votes']:,} vs AP {r['check_ap_total']:,} ({r['check_ap_diff_pct']:+}%)")


if __name__ == "__main__":
    main()
