"""The "2026 results data progress" artifact's page, from the repository's files. Run from the repository root:
  python3 scripts/progress-tracker/status_2026.py /path/to/index.html
then republish the artifact from that file. NOTES is hand-kept: what each unfinished state waits on.
Update the "after build N" line of template_2026.html first."""
import csv, json, glob, os, collections, re, warnings
warnings.filterwarnings("ignore")
import pandas as pd
R = list(csv.DictReader(open(os.environ.get("RACES", "data-entry/results-2026/races.csv"))))
names = {r["code"] if "code" in r else None: r for r in []}
S = {}
# States that leave an unopposed candidate off the general ballot: no count exists for the seat, so it is done.
NO_BALLOT = {"OK", "FL", "HI"}
def st_(st): return S.setdefault(st, {"fed": [0, 0], "leg": [0, 0], "legCounty": 0, "noCount": 0, "offBallot": 0, "sw": [0, 0], "fedOffices": set()})
for x in R:
    s = st_(x["state"]); grp = "leg" if x["office"].startswith("state_") else "fed"
    off = x["state"] in NO_BALLOT and x["source_kind"] in ("roster", "civicapi") and not int(x["total_votes"] or 0)
    s[grp][1] += 1; s[grp][0] += x["source_kind"] == "direct" or off; s["offBallot"] += off
    if grp == "leg":
        s["legCounty"] += int(x["county_rows"] or 0) > 0 or off; s["noCount"] += x["source_kind"] == "roster" and not off
    elif x["office"] in ("senate", "governor"): s["fedOffices"].add(x["office"] + ("-special" if x["special"] == "1" else ""))
for x in csv.DictReader(open("data-entry/statewide/statewide_races.csv")):
    if x["date"] == "2026-11-03":
        s = st_(x["state"]); s["sw"][1] += 1; off = x["state"] in NO_BALLOT and not int(x["total_votes"] or 0); s["offBallot"] += off
        if off: s["sw"][1] -= 1   # an office left off the ballot has nothing to count or split
        else: s["sw"][0] += x["source"] == "state"
prec = {os.path.basename(f)[:2] for f in glob.glob("data/standard/precinct/2026/*.parquet")}
d = pd.read_parquet("data/standard/district/2026.parquet", columns=["race_id", "place_id", "source"]).astype(str).drop_duplicates()
d["st"] = d.race_id.str[5:7]; d["kind"] = d.place_id.str.extract(r"^[A-Z]{2}-([a-z_]+)-")[0]
own = {os.path.basename(f)[:2]: json.load(open(f)) for f in glob.glob("data-entry/state-leg-statewide-2026-own/*.json")}
legd = json.load(open("/dev/stdin")) if False else None
import subprocess
cert = set(re.findall(r"^  ([A-Z]{2}): \{", open("data/precincts/certified2026.ts").read(), re.M))
chambers = collections.defaultdict(set)
for x in R:
    if x["office"].startswith("state_"): chambers[x["state"]].add(x["office"][6:])
out = {}
for st, s in sorted(S.items()):
    g = d[d.st == st]
    gs = sorted(s.pop("fedOffices"))
    cd = g[g.kind == "house"].race_id.nunique()
    statewide_n = len(gs) + s["sw"][1]
    leg = {}
    for ch in ("house", "senate"):
        gg = g[g.kind == "state_" + ch]
        o = own.get(st, {}).get(ch, {})
        own_races = {k for v in o.values() for k in v}
        gsr = gg[gg.source == "leg_statewide_2026"].race_id.nunique()
        leg[ch] = {"govSen": gsr, "govSenOwn": len(own_races), "tracked": gg[gg.source == "leg_statewide_offices_2026"].race_id.nunique()}
    if st == "AK": s["legCounty"] = s["leg"][1]   # Alaska counts by House district: there are no county results to have
    out[st] = dict(s, govSen=len(gs), precincts=st in prec, cd=cd, statewide=statewide_n, legSplit=leg, certList=st in cert, chambers=sorted(chambers[st]))

NOTES = {
 "AK": ("", ""),
 "AR": ("nofile", "The state's results site gives the tracked offices by county only, so they are not split by legislative district."),
 "AZ": ("", ""),
 "CA": ("nofile", "Precincts are in for the parts of Los Angeles, San Diego, Alameda, Sacramento and San Mateo whose precinct number is the map's and whose vote is like 2024's: about 25% of the vote. The counties redraw precincts for each election and publish no shapes, so the rest are estimates until the Statewide Database posts its file (spring to summer 2027). San Joaquin's PDF is downloaded and not read."),
 "CO": ("method", "Precincts are in from all 64 counties' own results sites (build 90), every county equal to its certified figures. District splits are in; tracked offices by State Senate district are not split (half the seats voted)."),
 "IL": ("nofile", "Precincts are in for 38 counties from their own election offices, 85% of the vote: Chicago and suburban Cook, DuPage, Will, Lake, Kane, McHenry, Winnebago, McLean, Madison, St. Clair, Sangamon, Champaign, Peoria, Tazewell, LaSalle, DeKalb, Kankakee, Williamson, Henry, Grundy, Macoupin, Effingham, Clinton, Marion, Franklin, Randolph, Pike, Wayne, Montgomery, Logan, Jersey, Fayette, Crawford, White, Jasper and Calhoun. The other counties carry their certified totals as estimates: Kendall's and Knox's sites refuse scripts, ten counties posted scans (Rock Island, Jackson, Monroe, Danville among them), and the rest posted county totals only. The State Board's own precinct files were not posted when last checked."),
 "MO": ("nofile", "Precincts are in for 26 of 115 counties from their own election offices, about 76% of the U.S. House vote. Jackson's and Ray's files leave out absentee ballots, and Franklin's and Callaway's are up to 0.3% short; all are filled up to the certified count. The other counties carry their certified totals as estimates. Lincoln, Taney, Camden and Phelps need a download by hand; Crawford and Newton post countywide totals only."),
 "NJ": ("", "Precincts are in from all 21 county clerks' files (build 90), and the district splits are in."),
 "OR": ("nofile", "Precincts are in for 22 of 36 counties, 89% of the vote; the other 14 carry their certified totals as estimates. Lane hides counts under ten and Jefferson removed two small precincts. The state records site may post the rest in early 2027."),
 "PA": ("nofile", "Precincts are in for 35 of 67 counties from their own election offices, 83% of the vote (Philadelphia, Allegheny, Montgomery, Bucks, Delaware, Chester, Lancaster, York, Berks, Northampton, Luzerne and Dauphin among them); the other counties carry their certified totals as estimates. Westmoreland's site refuses scripts and the file downloaded by hand was a county summary. The state's own file comes in spring."),
 "CT": ("download", "Tracked offices by legislative district need the polling-place Detail XLS."),
 "DE": ("method", "Only half the Senate's seats voted, so its districts cannot be placed by the legislative vote."),
 "IA": ("method", "Only half the Senate's seats voted, so tracked offices are not split by Senate district."),
 "WI": ("method", "Only half the Senate's seats voted, so tracked offices are not split by Senate district."),
 "WY": ("method", "Only half the Senate's seats voted, so tracked offices are not split by Senate district."),
 "NE": ("method", "Only half the legislature's seats voted, so tracked offices are not split by legislative district."),
 "SC": ("method", "The Senate was not up (one special), so tracked offices are not split by Senate district."),
 "FL": ("download", "Totals and counties are the state's results file (27 Dec). Precincts are the final files of 65 of 67 counties; Pinellas and Osceola (and Miami-Dade for U.S. House 27) carry their certified totals as estimates until their precinct files are downloaded."),
 "HI": ("", ""),
 "IN": ("method", "Totals, counties and precincts are the state's export, treated as certified (27 Dec). Tracked offices are split by State House district; only half the Senate's seats voted, so not by Senate district."),
 "MA": ("", ""),
 "MI": ("nofile", "Totals and counties are the state's official file (26 Dec). The state posts no precinct file: 64 counties' own postings are read, Wayne with Detroit among them, and ten counties' scanned statements are read off the image, a line kept only where its precincts add up to the certified county figure (eight whole; Keweenaw and Ogemaw in part). About 97.6% of the vote. Of the other nine, six post no precinct report, Huron and Menominee could not be reached and Arenac posts a summary only."),
 "MS": ("", ""),
 "MT": ("state", "Precincts are in for all 56 counties. 45 come from the state's county exports; for the 11 the export refuses (Gallatin, Ravalli, Silver Bow, Lincoln and seven small counties) the export by contest, downloaded by hand on 28 December, is read. Every county's precincts equal its county lines."),
 "ND": ("nofile", "The state's results site gives the tracked offices by county only, so they are not split by legislative district."),
 "NH": ("mine", "State workbooks in for totals, counties and town and ward results (26 Dec). Governor and Senate by State House district are still the older placement: 46 House seats in the precinct file match no district on the list yet."),
 "NM": ("method", "Totals and counties are the state's workbooks, tracked offices included (27 Dec). The Senate was not up, so tracked offices are split by State House district only."),
 "NV": ("nofile", "Precincts are in for Clark (counted from the county's cast vote record) and Washoe, 87% of the vote. The other 15 counties carry their certified totals as estimates."),
 "NY": ("nofile", "Election districts are in for New York City and 24 counties, 72% of the governor vote. No file found for Nassau, Erie, Onondaga, Niagara, Schenectady and about 28 small counties: they carry certified totals as estimates. Suffolk's file is about 3.5% short. New York City is placed with the city's own 2026 election district map."),
 "OH": ("", ""),
 "OK": ("", ""),
 "KY": ("nofile", "Precincts are in for 115 of 120 counties. Breathitt, Lee, Magoffin, Robertson and Rowan posted no precinct file and carry their certified totals as estimates."),
 "UT": ("", "Precincts are in for all 29 counties, nine of them read from scanned canvass reports."),
 "TN": ("state", "The governor's race is on AP's certified count and is not in the state's precinct workbook: the General Assembly certifies it in January 2027. Until the state posts it, it has no precinct results and no legislative-district split."),
 "TX": ("nofile", "Totals and counties are the state's county canvass (26 Dec) and, for two special elections, its results page (27 Dec). Precincts are in for 17 counties (Harris, Dallas, Tarrant, Bexar, Travis, Collin, Denton, Fort Bend, Williamson, Montgomery, El Paso, Hidalgo, Galveston, Bell, Kaufman, Rockwall, Midland), 67% of the vote, placed on the Legislative Council's 2026 precinct shapes; the other counties carry their certified totals as estimates until the Council posts its statewide returns (early 2027)."),
}
for st, v in out.items():
    v["blocker"], v["note"] = NOTES.get(st, ("", ""))

# Where the figures come from: the standard's own list of sources in use, by level, and the state's registry line.
REG = {x["state"]: x for x in csv.DictReader(open("data-entry/results-2026/sources.csv"))}
PUB = {x["source"]: x["publisher"] for x in csv.DictReader(open("data/edits/sources.csv"))}
# Precinct files the builder labelled with its default name although they are built from the state's own results.
LABEL_FIX = {"AK", "MA", "NH"}
use = collections.defaultdict(lambda: [0, collections.Counter()])
for x in csv.DictReader(open("data/standard/sources_in_use.csv")):
    if x["year"] != "2026": continue
    src = x["source"]
    if x["level"] == "precinct" and src == "medsl" and x["state"] in LABEL_FIX: continue
    c = use[(x["state"], x["level"], src, x["kind"])]; c[0] += int(x["races"]); c[1][x["office"].replace("_", " ")] += int(x["races"])
for st, v in out.items():
    reg = REG.get(st, {})
    rows = []
    for (s2, level, src, kind), (n, offs) in sorted(use.items()):
        if s2 != st: continue
        own = kind == "state_certified"
        rows.append({"level": level, "src": src, "pub": (reg.get("source") or PUB.get(src, src)) if own else PUB.get(src, src), "kind": kind, "n": n,
                     "offices": "" if own or level == "precinct" else ", ".join(f"{k} {c}" for k, c in sorted(offs.items()))})
    # one line per level for the state's own office, whatever source code the rows carry
    merged = {}
    for r in rows:
        k = (r["level"], "own" if r["kind"] == "state_certified" else r["src"])
        if k in merged: merged[k]["n"] += r["n"]
        else: merged[k] = r
    v["src"] = {"name": reg.get("source", ""), "url": reg.get("url", ""), "levels": reg.get("levels", "").split(";"), "rows": list(merged.values()), "labelFix": st in LABEL_FIX}
# Fill the page: python3 scripts/progress-tracker/status_2026.py <output index.html>
import sys
page = open(os.path.join(os.path.dirname(__file__), "template_2026.html")).read()
open(sys.argv[1], "w").write(page.replace("__DATA__", json.dumps(out, separators=(",", ":"))))
print(len(out))
