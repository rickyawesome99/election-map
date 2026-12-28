#!/usr/bin/env python3
"""Louisiana odd-year results by precinct, from the Secretary of State's results service.

Louisiana elects its governor and legislature in odd years, in an October all-party primary with a
November runoff where nobody won a majority. No national collection has these by precinct. The state's
results site serves one JSON file per race and parish:

  https://voterportal.sos.la.gov/ElectionResults/ElectionResults/Data?blob={date}/…
    ElectionRaces.htm                         races of the election (Level 100 governor, 200 state senator, 205 state representative)
    RacesCandidates_Multiparish.htm           candidates of multi-parish races ("Name (REP)")
    RacesCandidates/ByParish_{PP}.htm         candidates of single-parish races
    VotesRaceByParish/Votes_{race}.htm        the parishes of a race
    VotesRaceByPrecinct/Votes_{race}_{PP}.htm precinct votes ("01/01" = ward/precinct; "Early Voting" is one parish-wide line)

The October primary is kept for every seat, because that is what the site's legislative totals are
(the governor is different: the site holds the runoff where there was one, and build_results_vest.py
supplies 2019). Unopposed seats are not on the ballot and do not appear. Responses
are cached in data-entry/precincts/raw/official/la/{date}/. Output is the per-state file the MEDSL
builder reads: data-entry/precincts/raw/medsl/{year}/by_state/LA.parquet.

  python3 scripts/precincts/fetch_louisiana.py 2012   president, U.S. House (LA.official.parquet; runoff kept where held)
  python3 scripts/precincts/fetch_louisiana.py 2014   U.S. Senate, U.S. House (same)
  python3 scripts/precincts/fetch_louisiana.py 2015   legislature only is built from it (build ... --only SLDU,SLDL)
  python3 scripts/precincts/fetch_louisiana.py 2019
  python3 scripts/precincts/fetch_louisiana.py 2023
  python3 scripts/precincts/fetch_louisiana.py 2026   U.S. Senate and U.S. House, November 3 general (Level 140, 145)
"""
from __future__ import annotations

import json
import re
import subprocess
import sys
import time
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data-entry" / "precincts" / "raw"
BASE = "https://voterportal.sos.la.gov/ElectionResults/ElectionResults/Data?blob="
DATES = {2012: ("20121106", "20121208"), 2014: ("20141104", "20141206"), 2015: ("20151024", "20151121"), 2019: ("20191012", "20191116"), 2023: ("20231014", "20231118"), 2026: ("20261103", None)}
LEVEL = {"100": "GOV", "200": "SLDU", "205": "SLDL"}
# 2026: the November 3 general for U.S. Senate and U.S. House, held under closed party primaries for the first time.
# Districts 5 and 6 went on to a December 12 runoff; November is what is kept, as for the legislature.
LEVEL_FEDERAL = {"140": "USS", "145": "USH"}
# 2012 and 2014: the November open primary and the December runoff for president (2012), U.S. Senate (2014) and
# U.S. House. The site holds the runoff where one was held (LA-3 2012; Senate, LA-5 and LA-6 2014), so the runoff is
# kept, as for 2015. Written as LA.official.parquet (build_results_medsl.py --variant official).
LEVEL_FEDERAL_OLD = {"010": "PRES", "140": "USS", "145": "USH"}
PARTY = {"REP": "REPUBLICAN", "DEM": "DEMOCRAT", "IND": "INDEPENDENT", "NOPTY": "INDEPENDENT", "LBT": "LIBERTARIAN", "GRN": "GREEN"}


def get(date: str, path: str) -> dict | None:
    cache = RAW / "official" / "la" / date / path.replace("/", "__").replace(".htm", ".json")
    if not cache.exists():
        cache.parent.mkdir(parents=True, exist_ok=True)
        out = subprocess.run(["curl", "-s", "-A", "Mozilla/5.0 (precinct pipeline)", "--max-time", "60", BASE + f"{date}/{path}"], capture_output=True, text=True).stdout
        time.sleep(0.15)
        if not out.lstrip().startswith("{"):  # one retry: a failed download cached as empty once dropped a whole parish (Webster, Senate 36, 2023)
            time.sleep(2)
            out = subprocess.run(["curl", "-s", "-A", "Mozilla/5.0 (precinct pipeline)", "--max-time", "60", BASE + f"{date}/{path}"], capture_output=True, text=True).stdout
        cache.write_text(out if out.lstrip().startswith("{") else "null")
    try:
        return json.loads(cache.read_text())
    except json.JSONDecodeError:
        return None


def as_list(x: object) -> list:
    return x if isinstance(x, list) else [] if x is None else [x]


def election(date: str | None, level: dict[str, str] = LEVEL) -> dict[tuple[str, str], list[tuple]]:
    """(office, district) → rows (parish code, precinct, candidate, party, votes)."""
    out: dict[tuple[str, str], list[tuple]] = {}
    races = get(date, "ElectionRaces.htm") if date else None
    if not races:
        return out
    names: dict[str, str] = {}

    def learn(doc: dict | None) -> None:
        for r in as_list(((doc or {}).get("Races") or {}).get("Race")):
            for c in as_list(r.get("Choice")):
                names[c["ID"]] = c.get("Desc", "")

    learn(get(date, "RacesCandidates_Multiparish.htm"))
    for r in as_list(races["Races"]["Race"]):
        office = level.get(r.get("Level"))
        if not office:
            continue
        m = re.search(r"(\d+)(?:st|nd|rd|th)", r["OfficeTitleAndDesc"])
        district = m.group(1) if (m and office not in ("GOV", "USS")) else ""
        par = get(date, f"VotesRaceByParish/Votes_{r['RaceID']}.htm")
        rows = []
        for p in as_list(((par or {}).get("Parishes") or {}).get("Parish")):
            pp = p["ParishValue"]
            doc = get(date, f"VotesRaceByPrecinct/Votes_{r['RaceID']}_{pp}.htm")
            precincts = as_list(((doc or {}).get("Precincts") or {}).get("Precinct"))
            if any(c["ID"] not in names for pr in precincts for c in as_list(pr.get("Choice"))):
                learn(get(date, f"RacesCandidates/ByParish_{pp}.htm"))
            for pr in precincts:
                for c in as_list(pr.get("Choice")):
                    desc = names.get(c["ID"], c["ID"])
                    pm = re.search(r"\(([A-Z]+)\)\s*$", desc)
                    rows.append((pp, pr["Precinct"], re.sub(r"\s*\([A-Z]+\)\s*$", "", desc).replace('"', "").strip(), pm.group(1) if pm else "", int(c.get("VoteTotal") or 0)))
        if rows:
            out[(office, district)] = rows
    return out


def map_names(df: pd.DataFrame) -> pd.Series:
    """The 2026 service prints "ward/precinct" with padding the precinct map does not carry ("00/01 A",
    "01/003", "00/C01", "00/01-01"), and most parishes have no wards ("00"). Two readings, zeros and
    spaces dropped: "ward-precinct" and the precinct alone; each parish takes the one that puts more of
    its votes on a name the map has. Early Voting and Provisional Votes lines are left as they are."""
    names: dict[str, set[str]] = {}
    with open(ROOT / "data-entry" / "precincts" / "anchor" / "LA.geojsonl") as f:
        for line in f:
            p = json.loads(line)
            p = p.get("properties", p)
            names.setdefault(p["county"], set()).add(p["name"].upper())
    bare = lambda x: re.sub(r"(?<![0-9])0+(?=[0-9])", "", re.sub(r"\s+", "", x)).upper()

    def forms(x: str) -> tuple[str, str]:
        m = re.fullmatch(r"(\d+)/(.+)", x)
        return (f"{int(m.group(1))}-{bare(m.group(2))}", bare(m.group(2))) if m else (x, x)

    out = df["precinct"].copy()
    for county, g in df.groupby("county"):
        f = g["precinct"].map(forms)
        hit = [g["votes"][f.map(lambda t: t[i] in names.get(county, set()))].sum() for i in (0, 1)]
        out[g.index] = f.map(lambda t: t[0 if hit[0] >= hit[1] else 1])
    return out


def main() -> None:
    year = int(sys.argv[1])
    level = LEVEL_FEDERAL if year == 2026 else LEVEL_FEDERAL_OLD if year in (2012, 2014) else LEVEL
    primary, runoff = (election(d, level) for d in DATES[year])
    rows = []
    stage = {}
    for key in sorted(set(primary) | set(runoff)):
        # The October primary is what the site holds for every legislative seat, runoff or not (all 49 seats that
        # went to a runoff in 2019 and 2023 match its primary totals), so the primary is kept; a seat that
        # somehow only appears in November falls back to that.
        # 2015 is the other way round: the site's seat rows are the November runoff where one was held (runoff
        # rule: the runoff is the entry), so the runoff is kept there.
        # The governor is the exception in every year: the race's certified result is the runoff where one was
        # held (2019: 774,498 to 734,286, which the November precinct files give exactly), so the runoff is kept.
        use = (runoff.get(key) or primary[key]) if (year in (2012, 2014, 2015) or key[0] == "GOV") else (primary.get(key) or runoff[key])
        stage[key] = "runoff" if key in runoff else "primary"
        for pp, precinct, cand, party, votes in use:
            rows.append((f"22{2 * int(pp) - 1:03d}", f"PARISH {pp}", precinct, key[0], key[1], cand.upper(), PARTY.get(party, party), False, "TOTAL", votes))
    df = pd.DataFrame(rows, columns=["county", "jurisdiction", "precinct", "office", "district", "candidate", "party", "writein", "mode", "votes"])
    if year in (2012, 2014, 2026):
        df["precinct"] = map_names(df)
    if year == 2026:
        # Several Democrats and several Republicans ran in each House district in November. The site holds
        # Louisiana's House vote as each party's November total, so a party with more than one candidate
        # is one line here ("DEMOCRATIC CANDIDATES (3)"); other parties' candidates stay as they are.
        major = df["office"].eq("USH") & df["party"].isin(["DEMOCRAT", "REPUBLICAN"])
        n = df[major].groupby(["district", "party"])["candidate"].transform("nunique")
        many = n[n > 1]
        word = df.loc[many.index, "party"].map({"DEMOCRAT": "DEMOCRATIC", "REPUBLICAN": "REPUBLICAN"})
        df.loc[many.index, "candidate"] = word + " CANDIDATES (" + many.astype(str) + ")"
        df = df.groupby([c for c in df.columns if c != "votes"], as_index=False, sort=False)["votes"].sum()
    dest = RAW / "medsl" / str(year) / "by_state"
    dest.mkdir(parents=True, exist_ok=True)
    df.to_parquet(dest / ("LA.official.parquet" if year in (2012, 2014) else "LA.parquet"), index=False)
    n_run = sum(1 for v in stage.values() if v == "runoff")
    print(f"LA {year}: {len(df)} rows, {df['office'].value_counts().to_dict()}, seats {len(stage)} ({n_run} also went to a runoff)")


if __name__ == "__main__":
    main()
