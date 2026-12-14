"""County vote sources for the tracked statewide races.

Each source answers one question: for this race, which candidates got how many votes in which
county. A source finds the race by its CANDIDATES, not by the office's name, because every state
and every publisher spells offices differently while the winner's and runner-up's surnames are
fixed by the research file. The result is {fips: {candidate label: votes}} plus each label's party.
"""
from __future__ import annotations

import csv
import gzip
import importlib.util
import json
import re
import unicodedata
from collections import defaultdict
from functools import lru_cache
from pathlib import Path

from races import ROOT, STATE_NAMES, Race

RAW = ROOT / "data-entry" / "statewide" / "raw"
SUFFIX = {"JR", "SR", "II", "III", "IV", "V"}
# County codes a source uses for something the site files under another county: the Kansas City Election
# Board (the city's part of Jackson County, Missouri), and Shannon County, South Dakota (renamed Oglala Lakota).
COUNTY_FIX = {"36000": "29095", "29380": "29095", "46113": "46102"}
# Rows that are not votes for anyone.
NOT_A_CANDIDATE = re.compile(r"^(OVER ?VOTES?|UNDER ?VOTES?|BLANKS?( VOTES?)?|BLANK BALLOTS?|BLANK ?/ ?VOID|PUBLIC COUNTER|ABSENTEE ?/ ?MILITARY|MANUALLY COUNTED.*|AFFIDAVIT|FEDERAL|SPECIAL PRESIDENTIAL|EMERGENCY|SPOILED|VOID|REGISTERED VOTERS.*|BALLOTS CAST.*|TOTAL.*|NO VOTE|TIMES COUNTED|CONTEST TOTAL|TURNOUT|REJECTED.*|INVALID.*|UNRESOLVED.*|NOT ASSIGNED|ALL OTHERS? BLANK.*|EXHAUSTED.*|EQUIPMENT.*)$")


def fold(s: str) -> str:
    s = unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode()
    return re.sub(r"\s+", " ", re.sub(r"[^A-Za-z' -]", " ", s)).strip().upper()


def tokens(name: str) -> list[str]:
    n = fold(re.sub(r"\(.*?\)|\".*?\"|“.*?”", " ", name or ""))
    if "," in (name or ""):  # "LAST, FIRST"
        a, _, b = (name or "").partition(",")
        n = fold(b) + " " + fold(a)
    return [t for t in n.replace("-", " ").split() if t.strip("'") and t.strip(".") not in SUFFIX]


def surname(name: str) -> str:
    t = tokens(name)
    return t[-1] if t else ""


def same_person(research: str, published: str) -> bool:
    """The research name and a published name are one candidate: surnames agree (either order)
    and, where both give a first name of 2+ letters, the first initials agree."""
    a, b = tokens(research), tokens(published)
    if not a or not b:
        return False
    if a[-1] != b[-1] and a[-1] not in b and b[-1] not in a:
        return False
    if a[-1] != b[-1]:  # surname appears mid-name ("CORTEZ MASTO", "LAST FIRST"): the first names must agree too
        return a[0] in b or b[0] in a
    return len(a) < 2 or len(b) < 2 or a[0][0] == b[0][0] or a[0] in b or b[0] in a


def matches(research: str, labels) -> set:
    """The published names that are this researched candidate. Strict first (surname and first
    initial); failing that, the one name with the same surname, which covers nicknames and formal
    first names ("Liz" / "Elizabeth Baker", "Billy" / 'William "Billy"').""" 
    labels = list(labels)
    strict = {c for c in labels if same_person(research, c)}
    if strict:
        return strict
    sur = surname(research)
    loose = {c for c in labels if sur and surname(c) == sur}
    if len(loose) == 1:
        return loose
    # A publisher's misspelling ("Rodriquez" for Rodriguez): one letter off in a surname of six or more.
    near = {c for c in labels if len(sur) >= 6 and _one_off(sur, surname(c)) and tokens(c)[:1] == tokens(research)[:1]}
    return near if len(near) == 1 and not loose else set()


def _one_off(a: str, b: str) -> bool:
    if a == b or abs(len(a) - len(b)) > 1:
        return False
    if len(a) == len(b):
        return sum(x != y for x, y in zip(a, b)) == 1
    s, l = (a, b) if len(a) < len(b) else (b, a)
    return any(l[:i] + l[i + 1:] == s for i in range(len(l)))


class Found:
    """One source's answer for one race."""

    def __init__(self, source: str, detail: str, counties: dict[str, dict[str, int]], parties: dict[str, str], names: dict[str, str] | None = None):
        self.source, self.detail, self.counties, self.parties = source, detail, counties, parties
        self.names = names or {}

    def labels(self):
        return {c for v in self.counties.values() for c in v}


def pick_group(race: Race, groups: dict, cands_of) -> list:
    """Of the contests a source holds for this state and day, the ones this race's candidates ran in."""
    hits = []
    for key, g in groups.items():
        cs = cands_of(g)
        w = bool(matches(race.winner, cs))
        r = bool(race.runner_up) and bool(matches(race.runner_up, cs) - matches(race.winner, cs))
        if w and (r or not race.runner_up):
            hits.append((2 if r else 1, key))
    if not hits:
        return []
    best = max(h[0] for h in hits)
    return [k for s, k in hits if s == best]


def office_overlap(race: Race, text: str) -> int:
    words = set(fold(race.office).split()) - {"OF", "THE", "STATE", "AND", "COMMISSIONER", "COMMISSION"}
    return len(words & set(fold(text).split()))


# ── MEDSL precinct files rolled up by scripts/statewide/extract_medsl_county.py ──────────────

@lru_cache(maxsize=None)
def _medsl(year: int):
    f = RAW / f"medsl_county_{year}.csv"
    by_state = defaultdict(lambda: defaultdict(list))
    if not f.exists():
        return by_state
    with open(f, newline="") as fh:
        for r in csv.DictReader(fh):
            if r["stage"] not in ("GEN", "GENERAL", ""):
                continue
            by_state[r["state"]][(r["office"], r["district"])].append(r)
    return by_state


def general_day(year: int) -> str:
    import datetime
    d = datetime.date(year, 11, 1)
    monday = d + datetime.timedelta(days=(7 - d.weekday()) % 7)
    return (monday + datetime.timedelta(days=1)).isoformat()


def medsl(race: Race) -> Found | None:
    # The files hold the November general only: a race settled in a runoff or a primary is not in them.
    if race.date and race.date != general_day(race.year):
        return None
    groups = _medsl(race.year).get(race.state)
    if not groups:
        return None
    keys = pick_group(race, groups, lambda rows: {r["candidate"] for r in rows})
    if len(keys) > 1:
        keys = sorted(keys, key=lambda k: -office_overlap(race, k[0]))[:1]
    if not keys:
        return None
    rows = groups[keys[0]]
    # A candidate's county figure is either a TOTAL row or one row per voting mode, sometimes both: TOTAL wins.
    has_total = {(r["county_fips"], r["candidate"]) for r in rows if r["mode"] in ("TOTAL", "")}
    counties: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))
    parties: dict[str, str] = {}
    everyone = {r["candidate"] for r in rows}
    named = matches(race.winner, everyone) | (matches(race.runner_up, everyone) if race.runner_up else set())
    for r in rows:
        if (r["county_fips"], r["candidate"]) in has_total and r["mode"] not in ("TOTAL", ""):
            continue
        c = r["candidate"]
        if NOT_A_CANDIDATE.match(c) or not c:
            continue
        label = "WRITE-IN" if r["writein"] == "TRUE" and c not in named else c
        counties[COUNTY_FIX.get(r["county_fips"], r["county_fips"])][label] += int(r["votes"])
        if label != "WRITE-IN" and r["party"]:
            parties.setdefault(label, r["party"])
    return Found("medsl", f"MEDSL {race.year} precinct file, office {keys[0][0]!r}", {k: dict(v) for k, v in counties.items()}, parties)


# ── civicAPI payloads fetched by scripts/statewide/fetch_civicapi.py ──────────────────────

@lru_cache(maxsize=None)
def _civic_search(state: str, date: str):
    f = RAW / "civicapi" / f"search-{state}-{date}.json"
    return json.loads(f.read_text()).get("races", []) if f.exists() else []


def civicapi(race: Race) -> Found | None:
    races = {r["id"]: r for r in _civic_search(race.state, race.date) if not r.get("district") and not r.get("municipality")}
    keys = pick_group(race, races, lambda r: {c["name"] for c in r.get("candidates", [])})
    if len(keys) > 1:
        keys = sorted(keys, key=lambda k: -office_overlap(race, races[k]["election_name"]))[:1]
    if not keys:
        return None
    f = RAW / "civicapi" / "race" / f"{keys[0]}.json.gz"
    if not f.exists():
        return None
    d = json.loads(gzip.open(f).read())
    counties, parties = {}, {}
    for reg in (d.get("region_results") or {}).values():
        # New England feeds list towns beside their counties: the county rows are the ones wanted.
        if reg.get("type") != "County" or not reg.get("fips"):
            continue
        counties[str(reg["fips"]).zfill(5)] = {c["name"]: int(c.get("votes") or 0) for c in reg.get("candidates", [])}
    for c in d.get("candidates", []):
        parties[c["name"]] = c.get("party") or ""
    if not counties:
        return None
    return Found("civicapi", f"civicAPI race {keys[0]} ({races[keys[0]]['election_name']})", counties, parties)


# ── AP's 2026 counts fetched by scripts/statewide/fetch_ap.py ──────────────────────────────

@lru_cache(maxsize=None)
def _ap_state(state: str):
    f = RAW / "ap" / f"{STATE_NAMES[state].lower().replace(' ', '-')}.json"
    out = []
    for r in json.loads(f.read_text()).get("races", []) if f.exists() else []:
        # A race's own file has the county rows the state file leaves out.
        m = re.search(r"/results-([^/]+)\.html$", r.get("url") or "")
        own = RAW / "ap" / "race" / f"{m.group(1)}.json" if m else None
        out.append(json.loads(own.read_text())["races"][0] if own and own.exists() and len(r["reporting_units"]) == 1 else r)
    return out


def ap(race: Race) -> Found | None:
    """The Associated Press's count of a Nov 3, 2026 race, by county (New England's towns summed to their
    county). Used ahead of civicAPI, which stopped before certification."""
    if race.date != "2026-11-03":
        return None
    def name(r, c):
        m = r["candidate_metadata"][c["nyt_id"]]
        return " ".join(x for x in (m.get("first_name"), m.get("last_name")) if x)
    races = {r["nyt_id"]: r for r in _ap_state(race.state) if r.get("coverage") == "state" and r["office_id"] not in ("I", "S", "G") and len(r["reporting_units"]) > 1}
    keys = pick_group(race, races, lambda r: {name(r, c) for c in r["reporting_units"][0]["candidates"]})
    if len(keys) > 1:
        keys = sorted(keys, key=lambda k: -office_overlap(race, races[k]["office"]))[:1]
    if not keys:
        return None
    r = races[keys[0]]
    counties, parties = defaultdict(lambda: defaultdict(int)), {}
    for u in r["reporting_units"][1:]:
        if u["level"] not in ("county", "township") or not u.get("fips_county"):
            continue
        for c in u["candidates"]:
            counties[u["fips_state"] + u["fips_county"]][name(r, c)] += c["votes"]["total"]
    top = r["reporting_units"][0]
    for c in top["candidates"]:
        parties[name(r, c)] = {"DEM": "Democratic", "GOP": "Republican"}.get((r["candidate_metadata"][c["nyt_id"]].get("party") or {}).get("nyt_id") or "", (r["candidate_metadata"][c["nyt_id"]].get("party") or {}).get("name") or "")
    # Towns and wards can repeat one another; rows that do not add up to the race are not used.
    if not counties or sum(v for row in counties.values() for v in row.values()) != top["total_votes"]:
        return None
    return Found("ap", f"The Associated Press, {r['office']} ({r['nyt_id']})", {k: dict(v) for k, v in counties.items()}, parties)


# ── Wikipedia "By county" tables ────────────────────────────────────────────────

_spec = importlib.util.spec_from_file_location("wp", ROOT / "scripts" / "scrape-county-house-2024.py")
wp = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(wp)
WIKI = RAW / "wikipedia"
BY_COUNTY = re.compile(r"^=+[^=\n]*\b(?:count(?:y|ies)|parish(?:es)?|borough|independent cit)[^=\n]*=+\s*$", re.I | re.M)


def wiki_text(title: str) -> str | None:
    WIKI.mkdir(parents=True, exist_ok=True)
    f = WIKI / (re.sub(r"[^A-Za-z0-9]+", "_", title) + ".wiki")
    if f.exists():
        t = f.read_text()
        return None if t == "#MISSING" else t
    # A missing page is remembered; a throttled or failed request is not, so the next run asks again.
    import time, urllib.error
    for attempt in range(5):
        try:
            time.sleep(0.35)
            t = wp.fetch(title)
            f.write_text(t)
            return t
        except urllib.error.HTTPError as e:
            if e.code == 404:
                f.write_text("#MISSING")
                return None
            time.sleep(4 * (attempt + 1))
        except Exception:  # noqa: BLE001
            time.sleep(4 * (attempt + 1))
    return None


@lru_cache(maxsize=None)
def _fips_map():
    return wp.load_pres_fips()


def wiki_titles(race: Race, office_sources: list[str]) -> list[str]:
    st = STATE_NAMES[race.state]
    o = re.sub(r"\s*\(.*?\)", "", race.office)
    names = [o] + ([re.sub(r"^State ", "", o)] if o.startswith("State ") else [])
    if o.startswith("Commissioner of"):
        names.append(re.sub(r"^Commissioner of (the )?", "", o) + " Commissioner")
    if o.endswith(" Commission"):
        names.append(o + "er")
    if o == "Lieutenant Governor":
        names.append("lieutenant gubernatorial")
    out = []
    for u in office_sources:
        m = re.search(r"wikipedia\.org/wiki/([^#?]+)", u)
        if m and str(race.year) in m.group(1):
            out.append(urllib_unquote(m.group(1)).replace("_", " "))
    for n in names:
        out += [f"{race.year} {st} {n} election"] + ([f"{race.year} {st} {n} special election"] if race.special else [])
    out += [f"{race.year} {st} elections"]
    seen, uniq = set(), []
    for t in out:
        if t not in seen:
            seen.add(t); uniq.append(t)
    return uniq


def urllib_unquote(s: str) -> str:
    from urllib.parse import unquote
    return unquote(s)


def wikipedia(race: Race, office_sources: list[str]) -> Found | None:
    fips_map = _fips_map()
    for title in wiki_titles(race, office_sources):
        text = wiki_text(title)
        if not text:
            continue
        heads = list(BY_COUNTY.finditer(text))
        for i, h in enumerate(heads):
            end = heads[i + 1].start() if i + 1 < len(heads) else len(text)
            piece = text[:h.start()] + "\n== By county ==\n" + text[h.end():end]
            try:
                cands, rows = wp.parse_race(piece)
            except Exception:  # noqa: BLE001
                continue
            names = [c["name"] for c in cands]
            if not matches(race.winner, names):
                continue
            if race.runner_up and not (matches(race.runner_up, names) - matches(race.winner, names)):
                continue
            counties, missing = {}, []
            for row in rows:
                fips = wp.resolve_fips(fips_map.get(race.state, {}), row["county"]) if race.state in fips_map else None
                if not fips:
                    missing.append(row["county"]); continue
                cv = {n: (v or 0) for n, v in zip(names, row["votes"])}
                rest = (row["total"] or 0) - sum(cv.values())
                if rest > 0:
                    cv["OTHER"] = rest
                counties[fips] = cv
            if counties:
                parties = {c["name"]: c.get("party") or "" for c in cands}
                return Found("wikipedia", f"Wikipedia, {title}" + (f"; unmatched rows: {', '.join(missing[:6])}" if missing else ""), counties, parties)
    return None


# ── OpenElections (github.com/openelections), county or precinct CSVs per state ─────────────

OE = RAW / "openelections"
# Counties the volunteers' files abbreviate.
OE_COUNTY_ALIAS = {("MO", "kansas city"): "Jackson", ("MO", "st. louis city"): "29510", ("MO", "st louis city"): "29510", ("MO", "st. louis"): "29189", ("MO", "st. louis county"): "29189", ("MO", "st louis"): "29189", ("NY", "genessee"): "Genesee", ("MS", "jeff davis"): "Jefferson Davis", ("AR", "st francis"): "St. Francis", ("MI", "gd. traverse"): "Grand Traverse"}
OE_SKIP_PRECINCT = re.compile(r"^(TOTALS?|COUNTY TOTALS?|GRAND TOTALS?|STATE TOTALS?)$", re.I)


def _oe_tree(state: str):
    f = OE / "_trees" / f"{state.lower()}.json"
    if not f.exists():
        import urllib.request
        for br in ("master", "main"):
            try:
                req = urllib.request.Request(f"https://api.github.com/repos/openelections/openelections-data-{state.lower()}/git/trees/{br}?recursive=1", headers={"User-Agent": "election-data-client/1.0"})
                d = json.loads(urllib.request.urlopen(req, timeout=60).read())
                f.parent.mkdir(parents=True, exist_ok=True)
                f.write_text(json.dumps({"branch": br, "paths": [x["path"] for x in d["tree"] if x["path"].endswith(".csv")]}))
                break
            except Exception:  # noqa: BLE001
                continue
        else:
            return None
    return json.loads(f.read_text())


def _oe_file(state: str, branch: str, path: str) -> Path | None:
    dest = OE / state / path.replace("/", "__")
    if not dest.exists():
        import time, urllib.parse, urllib.request
        dest.parent.mkdir(parents=True, exist_ok=True)
        url = f"https://raw.githubusercontent.com/openelections/openelections-data-{state.lower()}/{branch}/{urllib.parse.quote(path)}"
        for attempt in range(4):
            try:
                req = urllib.request.Request(url, headers={"User-Agent": "election-data-client/1.0"})
                dest.write_bytes(urllib.request.urlopen(req, timeout=120).read())
                break
            except Exception:  # noqa: BLE001
                time.sleep(2 * (attempt + 1))
        else:
            return None
    return dest


@lru_cache(maxsize=None)
def _oe_groups(state: str, date: str, per_county: bool = False):
    """{(office, district): [(fips, candidate, party, votes)]} for one state and election day."""
    tree = _oe_tree(state)
    if not tree:
        return {}, "no repository listing"
    stamp = date.replace("-", "")
    # The volunteers add files for months after an election: a listing saved earlier is read again
    # (once a day at most) when it has nothing for a recent election day.
    import time
    listing = OE / "_trees" / f"{state.lower()}.json"
    if date >= "2025" and not any(p.split("/")[-1].startswith(stamp) for p in tree["paths"]) and time.time() - listing.stat().st_mtime > 86400:
        listing.rename(listing.with_suffix(".old"))
        tree = _oe_tree(state) or json.loads(listing.with_suffix(".old").read_text())
    paths = [p for p in tree["paths"] if p.split("/")[-1].startswith(stamp) and not re.search(r"primary", p.split("/")[-1]) or
             (p.split("/")[-1].startswith(stamp) and state == "LA")]
    if not paths:
        return {}, "no file for that day"
    stage = r"[a-z]+(?:_[a-z]+)*"   # "general", "special_general": single underscores, so a county name is not swallowed
    whole = [p for p in paths if re.search(rf"__{state.lower()}__{stage}__county\.csv$", p)] or [p for p in paths if re.search(rf"__{state.lower()}__{stage}__precinct\.csv$", p)]
    # One statewide file where there is one (its name has nothing between the stage and "precinct"/"county");
    # otherwise the day's per-county files, some of which are misnamed "general_adair".
    def county_part(p):
        mid = re.sub(r"__(?:precinct|county)\.csv$", "", p.split("/")[-1].split(f"__{state.lower()}__", 1)[-1])
        return re.sub(r"^(?:special_)?(?:general|runoff|special)(?:_runoff)?_{0,2}", "", mid)
    whole = [p for p in whole if not county_part(p)]
    if per_county:   # the second look: the per-county files, when a statewide file exists but lacks the office
        if not whole:
            return {}, "no per-county files beside a statewide one"
        whole = []
        paths = [p for p in paths if county_part(p)]
    use = whole[:1] if whole else [p for p in paths if p.endswith("__precinct.csv") or p.endswith("__county.csv")]
    fmap = _fips_map().get(state, {})
    groups: dict = defaultdict(list)
    unmatched = set()
    for p in use:
        f = _oe_file(state, tree["branch"], p)
        if not f:
            continue
        mid = re.sub(r"__(?:precinct|county)\.csv$", "", p.split("/")[-1].split(f"__{state.lower()}__", 1)[-1])
        mid = re.sub(r"^(?:special_)?(?:general|runoff|special)(?:_runoff)?_{0,2}", "", mid)
        file_county = mid.replace("_", " ") if mid and not whole else None
        with open(f, newline="", encoding="utf-8-sig", errors="replace") as fh:
            for r in csv.DictReader(fh):
                r = {(k or "").strip().lower(): (v or "").strip() for k, v in r.items()}
                if OE_SKIP_PRECINCT.match(r.get("precinct", "")):
                    continue
                county = r.get("county") or file_county or ""
                county = OE_COUNTY_ALIAS.get((state, county.lower()), county)
                # Arizona's canvass counts only qualified write-ins; the county files also carry the unqualified ones.
                if state == "AZ" and re.fullmatch(r"write-ins?|not qualified", r.get("candidate", ""), re.I):
                    continue
                fips = county if re.fullmatch(r"\d{5}", county) else wp.resolve_fips(fmap, county) or wp.resolve_fips(fmap, re.sub(r"\s+(county|parish)$", "", county, flags=re.I))
                if not fips:
                    unmatched.add(county); continue
                try:
                    v = int(float((r.get("votes") or "0").replace(",", "") or 0))
                except ValueError:
                    continue
                cand = r.get("candidate", "")
                if not cand or NOT_A_CANDIDATE.match(fold(cand)):
                    continue
                groups[(r.get("office", ""), r.get("district", ""))].append((fips, cand, r.get("party", ""), v))
    return groups, f"{len(use)} file(s)" + (f"; unmatched counties: {', '.join(sorted(unmatched)[:5])}" if unmatched else "")


def openelections(race: Race) -> Found | None:
    if not race.date:
        return None
    groups, detail = _oe_groups(race.state, race.date)
    keys = pick_group(race, groups, lambda rows: {c for _, c, _, _ in rows})
    if not keys:
        groups, detail = _oe_groups(race.state, race.date, True)
        keys = pick_group(race, groups, lambda rows: {c for _, c, _, _ in rows})
    if len(keys) > 1:
        keys = sorted(keys, key=lambda k: -office_overlap(race, k[0]))[:1]
    if not keys:
        return None
    counties: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))
    parties: dict[str, str] = {}
    for fips, cand, party, v in groups[keys[0]]:
        counties[fips][cand] += v
        if party:
            parties.setdefault(cand, party)
    return Found("openelections", f"OpenElections {race.state} {race.date}, office {keys[0][0]!r} ({detail})", {k: dict(v) for k, v in counties.items()}, parties)


# ── Louisiana Secretary of State results workbooks (one per election day) ───────────────────

LA_DIR = ROOT / "data-entry" / "la-sos-results"
LA_PARTY = re.compile(r"\s*\((DEM|REP|NOPTY|OTHER|IND|GRN|LBT|N/P)\)\s*$", re.I)


@lru_cache(maxsize=None)
def _la_groups(date: str):
    import warnings
    import openpyxl
    y, m, d = date.split("-")
    f = LA_DIR / f"{y}{m}{d}.xlsx"
    if not f.exists() or f.stat().st_size == 0:
        import urllib.request
        url = f"https://s3-us-west-2.amazonaws.com/mediaresults.sos.la.gov/HumanReadableElectionResults/{y}{m}{d}/Election+Results+({m}-{d}-{y}).xlsx"
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "election-data-client/1.0"})
            LA_DIR.mkdir(parents=True, exist_ok=True)
            f.write_bytes(urllib.request.urlopen(req, timeout=180).read())
        except Exception:  # noqa: BLE001
            return {}
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        wb = openpyxl.load_workbook(f, read_only=True, data_only=True)
    sheet = next((n for n in wb.sheetnames if "Multi-Parish" in n and "Parish)" in n), None)
    if not sheet:
        return {}
    rows = [[c for c in r] for r in wb[sheet].iter_rows(values_only=True)]
    fmap = _fips_map().get("LA", {})
    groups: dict = defaultdict(list)
    i = 0
    while i < len(rows) - 2:
        r, nxt = rows[i], rows[i + 1]
        # A contest starts with its title alone on a row, then the candidates from column B.
        if r and r[0] and all(c is None for c in r[1:]) and nxt and nxt[0] is None and any(nxt[1:]):
            title = str(r[0]).strip()
            cands = [(LA_PARTY.sub("", str(c)).strip(), (LA_PARTY.search(str(c)) or [None, ""])[1]) for c in nxt[1:] if c]
            j = i + 2
            while j < len(rows) and rows[j] and rows[j][0] is not None and not all(c is None for c in rows[j][1:]):
                name = re.sub(r"\s+", " ", str(rows[j][0])).strip()
                fips = wp.resolve_fips(fmap, name)
                if fips:
                    for (cand, party), v in zip(cands, rows[j][1:1 + len(cands)]):
                        groups[(title, "")].append((fips, cand, party, int(v or 0)))
                j += 1
            i = j
        else:
            i += 1
    return groups


def louisiana(race: Race) -> Found | None:
    if race.state != "LA" or not race.date:
        return None
    groups = _la_groups(race.date)
    keys = pick_group(race, groups, lambda rows: {c for _, c, _, _ in rows})
    if len(keys) > 1:
        keys = sorted(keys, key=lambda k: -office_overlap(race, k[0]))[:1]
    if not keys:
        return None
    counties: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))
    parties = {}
    for fips, cand, party, v in groups[keys[0]]:
        counties[fips][cand] += v
        parties.setdefault(cand, party)
    return Found("la_sos", f"Louisiana Secretary of State results workbook {race.date}, {keys[0][0]!r}", {k: dict(v) for k, v in counties.items()}, parties)


# ── VEST precinct shapefiles (data-entry/precincts/raw/vest), summed by county ───────────────────
# Every statewide contest is a set of columns named stage + year + office + party + first three
# letters of the surname (G18SOSDGOR): G general, R runoff, S special. Fusion lines are already
# folded into the candidate, which the MEDSL files do not do for New York.

VEST = ROOT / "data-entry" / "precincts" / "raw" / "vest"
VEST_COL = re.compile(r"^([GRS])(\d\d)([A-Z]{3})([A-Z])([A-Z]{3})$")


@lru_cache(maxsize=None)
def _vest(state: str, year: int):
    import zipfile
    import pyogrio
    st = state.lower()
    z = next((p for p in (VEST / str(year) / f"{st}_{year}.zip", VEST / str(year) / f"{st}.zip") if p.exists()), None)
    if not z:
        return None
    shp = next((n for n in zipfile.ZipFile(z).namelist() if n.endswith(".shp")), None)
    if not shp:
        return None
    df = pyogrio.read_dataframe(f"/vsizip/{z}/{shp}", read_geometry=False)
    fmap = _fips_map().get(state, {})
    sf = next(iter(fmap.values()))[:2] if fmap else ""
    fips = None
    for col in ("COUNTYFP20", "COUNTYFP", "COUNTYFP10", "COUNTYFIPS", "CNTYFIPS", "FIPS2", "FIPS", "CNTY_FIPS"):
        if col in df.columns:
            v = df[col].astype(str).str.replace(r"\.0$", "", regex=True).str.zfill(3).str[-3:]
            if v.str.fullmatch(r"\d{3}").all():
                fips = sf + v
                break
    if fips is None:
        for col in ("COUNTY", "CNTY", "COUNTYNAME", "COUNTY_NAM", "NAME"):
            if col in df.columns:
                got = df[col].astype(str).map(lambda c: wp.resolve_fips(fmap, c) or wp.resolve_fips(fmap, re.sub(r"\s+County$", "", c, flags=re.I)))
                if got.notna().mean() > 0.98:
                    fips = got
                    break
    if fips is None:
        return None
    cols = [c for c in df.columns if VEST_COL.match(c)]
    return df[cols].apply(lambda c: c.fillna(0).astype(float)).groupby(fips).sum()


def vest(race: Race) -> Found | None:
    # A January runoff sits in the file of the November election it settled.
    by = None
    for y in (race.year, race.year - 1) if race.date[:4] != str(race.year) or race.date[5:7] in ("01", "12") else (race.year,):
        by = _vest(race.state, y)
        if by is not None:
            break
    if by is None:
        return None
    stage = "G" if race.date == general_day(race.year) else "R" if race.date > general_day(race.year) else None
    if race.special and stage == "G":
        stages = ("S", "G")
    else:
        stages = (stage,) if stage else ()
    contests: dict = defaultdict(list)
    for c in by.columns:
        m = VEST_COL.match(c)
        if m.group(1) in stages:
            contests[(m.group(1), m.group(2), m.group(3))].append((c, m.group(4), m.group(5)))
    key3 = lambda name: re.sub(r"[^A-Z]", "", fold(surname(name)))[:3]
    w3, r3 = key3(race.winner), key3(race.runner_up) if race.runner_up else None
    hits = [k for k, cols in contests.items() if any(n == w3 for _, _, n in cols) and (not r3 or any(n == r3 for _, _, n in cols))]
    if len(hits) != 1:
        return None
    counties: dict[str, dict[str, int]] = {}
    parties = {}
    label = {}
    for c, party, n in contests[hits[0]]:
        label[c] = race.winner if n == w3 else race.runner_up if r3 and n == r3 else c
        parties[label[c]] = party
    for fips, row in by.iterrows():
        cv = defaultdict(int)
        for c, lab in label.items():
            cv[lab] += int(round(row[c]))
        counties[fips] = dict(cv)
    return Found("vest", f"VEST {race.state} precinct file, columns {hits[0][0]}{hits[0][1]}{hits[0][2]}*", counties, parties)


# ── Indiana Election Division, all-office results (data-entry/precincts/raw/official/in) ────────────

IN_DIR = ROOT / "data-entry" / "precincts" / "raw" / "official" / "in"


@lru_cache(maxsize=None)
def _indiana(year: int):
    f = IN_DIR / f"All_{year}.csv"
    if not f.exists():
        return {}
    fmap = _fips_map().get("IN", {})
    rows: dict = defaultdict(lambda: defaultdict(lambda: defaultdict(lambda: defaultdict(int))))  # office -> fips -> cand -> level -> votes
    party = {}
    with open(f, newline="", encoding="utf-8-sig") as fh:
        for r in csv.DictReader(fh):
            r = {k.replace(" ", ""): v for k, v in r.items()}
            if r.get("JurisdictionName") not in ("Statewide", "Indiana"):
                continue
            fips = wp.resolve_fips(fmap, r["ReportingCountyName"])
            if not fips:
                continue
            cand = re.sub(r"\s*\(W/I\)\s*$", "", r["NameonBallot"])
            rows[r["Office"]][fips][cand][r["DataEntryLevelName"]] += int(r["TotalVotes"] or 0)
            party[cand] = r["PoliticalParty"]
    groups = {}
    for office, by in rows.items():
        # A county reports one total or its precincts; where both are there the total is the count.
        groups[(office, "")] = [(fips, cand, party[cand], lv.get("Locality", sum(v for k, v in lv.items() if k != "Locality")) if "Locality" in lv else sum(lv.values()))
                                for fips, cs in by.items() for cand, lv in cs.items()]
    return groups


def indiana(race: Race) -> Found | None:
    if race.state != "IN" or race.date != general_day(race.year):
        return None
    groups = _indiana(race.year)
    keys = pick_group(race, groups, lambda rows: {c for _, c, _, _ in rows})
    if len(keys) > 1:
        keys = sorted(keys, key=lambda k: -office_overlap(race, k[0]))[:1]
    if not keys:
        return None
    counties: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))
    parties = {}
    for fips, cand, party, v in groups[keys[0]]:
        counties[fips][cand] += v
        parties.setdefault(cand, party)
    return Found("in_sos", f"Indiana Election Division all-office results {race.year}, {keys[0][0]!r}", {k: dict(v) for k, v in counties.items()}, parties)


# ── A state election office's own returns, kept by hand in raw/state_files ───────────────────────
# {ST}_{date}.csv (office, county, candidate, party, votes) is a whole election, one row per county and
# candidate; scripts/project2012 reads the same files for 2012-2015. {ST}_{date}.patch.csv has the same
# columns but only the counties another source lacks: build_results.py adds them to that source's rows.

STATE_FILES = RAW / "state_files"


def _state_rows(state: str, name: str):
    f = STATE_FILES / name
    if not f.exists():
        return {}
    fmap = _fips_map().get(state, {})
    groups: dict = defaultdict(list)
    with open(f, newline="", encoding="utf-8-sig") as fh:
        for r in csv.DictReader(fh):
            # a five-digit code is taken as it is (St. Louis County and City share a name the map cannot tell apart)
            fips = r["county"] if re.fullmatch(r"\d{5}", r["county"]) else wp.resolve_fips(fmap, r["county"]) or wp.resolve_fips(fmap, re.sub(r"^St\.? ", "St. ", r["county"]))
            if fips and r["candidate"] and not NOT_A_CANDIDATE.match(fold(r["candidate"])):
                groups[(r["office"], "")].append((fips, r["candidate"], r["party"], int(float(r["votes"] or 0))))
    return groups


def _from_groups(race: Race, groups: dict):
    keys = pick_group(race, groups, lambda rows: {c for _, c, _, _ in rows})
    if len(keys) > 1:
        keys = sorted(keys, key=lambda k: -office_overlap(race, k[0]))[:1]
    if not keys:
        return None, None
    counties: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))
    parties: dict[str, str] = {}
    for fips, cand, party, v in groups[keys[0]]:
        counties[fips][cand] += v
        if party:
            parties.setdefault(cand, party)
    return keys[0][0], ({k: dict(v) for k, v in counties.items()}, parties)


def state_file(race: Race) -> Found | None:
    office, got = _from_groups(race, _state_rows(race.state, f"{race.state}_{race.date}.csv"))
    if not got:
        return None
    return Found("state", f"State election office returns ({race.state}_{race.date}.csv), office {office!r}", got[0], got[1])


def state_patch(race: Race) -> dict[str, dict[str, int]]:
    """Counties to add to another source's rows for this race: {fips: {candidate: votes}}."""
    _, got = _from_groups(race, _state_rows(race.state, f"{race.state}_{race.date}.patch.csv"))
    return got[0] if got else {}
