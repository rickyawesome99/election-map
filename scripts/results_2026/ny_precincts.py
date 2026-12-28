"""New York, 3 November 2026: results by election district from the county boards and the New York City
board (the State Board posts counties only). Files are raw/direct/NY/precincts/{County}/… and, for the five
boroughs, raw/direct/NY/precincts/_nyc/. `districts()` yields (county, election district, contest, printed
candidate, votes), one per candidate and party line as the source prints them: the caller adds a person's
lines and puts the certified name on them.

Layouts:
  export.json      a county board's results site on Enhanced Voting, the site's own export
                   (app.enhancedvoting.com/cdn/results/{county}-county-ny/export-{election}.json):
                   results → ballotItems → ballotOptions (one per candidate and party line) → precinctResults
  *EDLevel.csv     New York City Board of Elections, one file per contest (fetch_nyc_ed.py)
  *.csv            Albany: the counties' standard precinct export, contests and party lines across
  *.xls            Saratoga: a block per contest and town

A contest is ours by its title: governor, comptroller, attorney general, Representative in Congress, State
Senator, Member of Assembly. A county's own comptroller is not the state's: the title must be the office alone.
"""
import csv
import glob
import json
import re
from pathlib import Path

BOROUGH = {"New York": "New York", "Bronx": "Bronx", "Kings": "Kings", "Queens": "Queens", "Richmond": "Richmond"}


def contest_of(title):
    t = re.sub(r"\s+", " ", title).strip()
    if re.fullmatch(r"(?i)governor( and|/| &)? ?(lieutenant|lt\.?) governor|governor", t):
        return "Governor"
    if re.fullmatch(r"(?i)(state |nys? )?comptroller", t):
        return "Comptroller"
    if re.fullmatch(r"(?i)(state |nys? )?attorney general", t):
        return "Attorney General"
    for pat, name in ((r"(?i)represent\w* in congress|member of congress|congress", "U.S. House District {}"), (r"(?i)state senat|^senator\b", "State Senate District {}"),
                      (r"(?i)member of (the )?assembly|assembly", "State Assembly District {}")):
        if re.search(pat, t) and (m := re.search(r"(\d+)(?:st|nd|rd|th)?\b", t)) and not re.search(r"(?i)county|town|city|village|judicial|delegate|committee", t):
            return name.format(int(m.group(1)))
    return None


def _ed(name):
    """An election district's name with numbers as the map writes them ("Bedford 01 " → "Bedford 1")."""
    return re.sub(r"\b0+(\d)", r"\1", re.sub(r"\s+", " ", name).strip())


def _enhanced_voting(path):
    d = json.loads(Path(path).read_text())
    for item in d["results"]["ballotItems"]:
        contest = contest_of(item["name"])
        if not contest:
            continue
        for option in item["ballotOptions"]:
            for p in option.get("precinctResults") or []:
                if p["voteCount"]:
                    yield _ed(p["name"]), contest, option["name"], int(p["voteCount"])


def _nyc(folder):
    """One file per contest. Every line repeats the eleven column names before its eleven values:
    AD, ED, County, EDAD Status, Event, Party/Independent Body, Office/Position Title, District Key,
    VoteFor, Unit Name, Tally. "Unit Name" is a candidate and party line ("Kathy C. Hochul / Adrienne E.
    Adams (Democratic)"), "Scattered" (write-ins), or a count of ballots (Public Counter, Manually Counted
    Emergency, Absentee / Military, Federal, Affidavit), which is not a vote. Absentee and affidavit votes are
    already in the candidate lines of each district. An election district is "AD 37 ED 71", the map's name.
    A contest inside one borough has a borough file, one across boroughs a "Crossover" file: both are read,
    and a district is taken once per contest."""
    seen = set()
    for path in sorted(glob.glob(f"{folder}/*EDLevel.csv")):
        with open(path, newline="", encoding="utf-8-sig") as f:
            for r in csv.reader(f):
                if len(r) < 22:
                    continue
                ad, ed, county, _status, _event, _party, office, key, _vf, unit, tally = (x.strip() for x in r[11:22])
                contest = contest_of(f"{office} {key}" if re.search(r"(?i)congress|senat|assembly", office) else office)
                if not contest or not ad.isdigit() or re.fullmatch(r"(?i)public counter|manually counted emergency|absentee ?/ ?military|federal|affidavit|special presidential|emergency", unit):
                    continue
                k = (Path(path).name, contest, ad, ed, unit)
                first = (contest, ad, ed, unit)
                if first in seen and k not in seen:
                    continue   # the same district and line in a second file of the contest
                seen.update((first, k))
                v = int(tally.replace(",", "") or 0)
                if v:
                    yield county, f"AD {int(ad)} ED {int(ed)}", contest, unit, v


def _wide_csv(path):
    """Albany: the board's "Official Results Spreadsheet", the counties' standard precinct export. Three heading
    rows (contest / "NON" / "DEM Kathy C. Hochul": the party line and the candidate), then a line per election
    district: county number, precinct code, precinct name, ballots, one column per candidate and line. The
    last line (code ZZZ) is the county total. Over and under votes are not votes."""
    with open(path, newline="", encoding="utf-8-sig") as f:
        rows = list(csv.reader(f))
    cols = [(j, contest_of(rows[0][j]), re.sub(r"^[A-Z]{2,3} (?=[A-Z])", "", rows[2][j].strip())) for j in range(5, len(rows[0]))]
    cols = [(j, c, who) for j, c, who in cols if c and who.upper() not in ("OVER VOTES", "UNDER VOTES")]
    for r in rows[3:]:
        if len(r) < 5 or r[1].strip() == "ZZZ" or not r[2].strip():
            continue
        for j, contest, who in cols:
            v = int(r[j].replace(",", "") or 0) if j < len(r) else 0
            if v:
                yield _ed(r[2].title().replace(" Ed ", " ED ")), contest, who, v


def _saratoga(path):
    """Saratoga: one sheet (a report export). A contest opens with its title and the first town ("Governor/Lt
    Governor vote for 1", "Town of Ballston"); under it, per town, a line of candidates, one column per party
    line ("Kathy C. Hochul/Adrienne E. Adams (Democratic)"), a line per election district and a Total line.
    "Recapitulation" closes a contest with town totals, which are not read."""
    import xlrd
    ws = xlrd.open_workbook(path).sheet_by_index(0)
    contest, cols = None, []
    for i in range(ws.nrows):
        r = ws.row_values(i)
        first = str(r[0]).strip()
        if first and all(not isinstance(x, float) for x in r):
            contest = None if first == "Recapitulation" else contest_of(re.sub(r"(?i)\s*vote for \d+$", "", first).replace(",", " "))
            cols = []
        elif not first and any(isinstance(x, str) and x.strip() for x in r[1:]):
            cols = [(j, str(x).strip()) for j, x in enumerate(r) if j and str(x).strip() and str(x).strip() not in ("Blanks", "Voids")]
        elif contest and cols and first and first != "Total":
            for j, who in cols:
                if isinstance(r[j], float) and r[j]:
                    yield _ed(first), contest, who, int(r[j])


def districts(root):
    for folder in sorted(glob.glob(str(Path(root) / "*"))):
        county = folder.rsplit("/", 1)[1].replace("_", " ")
        if county == " nyc" or folder.endswith("_nyc"):
            for boro, name, contest, cand, v in _nyc(folder):
                yield BOROUGH.get(boro, boro), name, contest, cand, v
        else:
            reader, path = next(((fn, f) for fn, pat in ((_enhanced_voting, "export.json"), (_wide_csv, "*.csv"), (_saratoga, "*.xls")) for f in glob.glob(f"{folder}/{pat}")), (None, None))
            if reader:
                for name, contest, cand, v in reader(path):
                    yield county, name, contest, cand, v
