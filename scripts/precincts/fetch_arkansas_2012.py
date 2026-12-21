#!/usr/bin/env python3
"""Arkansas 2012 legislative results by precinct from the Secretary of State's results site (arkansas.tally-enr.com,
election 1832; data service enr-results-api.totalresults.com).

Contest/GetContestSearchList names each contest and its candidates (party id); Contest/GetContestResults
(contestType REP or SEN) lists the counties each contest has; Contest/GetSingleContestResults with a county
locationId gives that county's precincts; Election/GetElectionInfo names the precincts. The site carries contested
races only and has no Columbia, Ouachita or Union County rows: build_results_medsl.py brings those districts to
their certified totals (DISTRICT_CERTIFIED). Responses are cached in data-entry/precincts/raw/official/ar/2012/.
Output: raw/medsl/2012/by_state/AR.official.parquet.

  python3 scripts/precincts/fetch_arkansas_2012.py [2012|2014]
  python3 scripts/precincts/build_results_medsl.py 2012 AR --variant official --only SLDU,SLDL
"""
from __future__ import annotations

import json
import re
import sys
import time
import urllib.request
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data-entry" / "precincts" / "raw"
API = "https://enr-results-api.totalresults.com"
YEAR = int(sys.argv[1]) if len(sys.argv) > 1 else 2012
EID = {2012: 1832, 2014: 1834}[YEAR]  # 2014: no Ashley, Boone, Ouachita or Union County rows either
Q = f"cId=arkansas&electionID={EID}"
UA = {"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/120 Safari/537.36"}
FOLDER = RAW / "official" / "ar" / str(YEAR)


def get(path: str, cache: str) -> dict:
    f = FOLDER / cache
    if not f.exists():
        FOLDER.mkdir(parents=True, exist_ok=True)
        with urllib.request.urlopen(urllib.request.Request(f"{API}/{path}", headers=UA), timeout=120) as r:
            f.write_bytes(r.read())
        time.sleep(0.5)
    return json.loads(f.read_text())["response"]


def main() -> None:
    info = get(f"Election/GetElectionInfo?{Q}", "info.json")
    parties = {k: v["partyName"].replace(" Party", "").upper() for k, v in info["parties"].items()}
    names = {(cid, pid): p["locationName"] for cid, c in info["locations"].items() for pid, p in c["locations"].items()}
    county_name = {cid: c["locationName"] for cid, c in info["locations"].items()}
    search = get(f"Contest/GetContestSearchList?cid=arkansas&electionID={EID}", "search.json")["contests"]
    rows = []
    for ctype, office in (("REP", "SLDL"), ("SEN", "SLDU"), ("FED", "USH"), ("STW", "GOV")):  # FED = U.S. House, Senate, president; STW = governor (2026-12-20)
        res = get(f"Contest/GetContestResults?{Q}&contestType={ctype}", f"contests_{ctype}.json")["contests"]
        for con_id, con in res.items():
            meta = search[con_id]
            m = re.search(r"District (\d+)", meta["contestName"])
            name_ = meta["contestName"].strip()
            pres = office == "USH" and "President" in name_  # added 2026-12-20 (the 2012 president pass)
            statewide = "PRES" if pres else "USS" if office == "USH" and name_ == "U.S. Senate" else "GOV" if office == "GOV" and name_ == "Governor" else None
            if office == "GOV" and not statewide:
                continue  # other statewide offices
            if statewide:
                m = re.match(r"()", "")
            elif not m or "unexpired" in name_.lower() or (office == "USH" and "Congress" not in name_):
                continue
            cands = {k: (re.sub(r"^(State Senator|Senator|Representative|Rep\.|U\.S\. Congress(?:man)?|Congressman|Mayor)\s+", "", v["name"]).strip().upper(), parties.get(v["partyID"], ""), v["isWriteIn"])
                     for k, v in meta["choices"].items()}
            for county in con["locations"]:
                one = get(f"Contest/GetSingleContestResults?{Q}&contestType={ctype}&contestID={con_id}&locationId={county}", f"c{con_id}_{county}.json")
                # a county with no precinct breakdown: its county figures enter as one line, spread by the builder
                parts = one["locations"].items() if one.get("locations") else [("COUNTY FLOATING", one)]
                for pid, p in parts:
                    for ch in p["choices"]:
                        name, party, wi = cands[ch["choiceID"]]
                        if pres:
                            name = name.split(" / ")[0]
                        rows.append((county, county_name[county], names.get((county, pid), pid).upper(), statewide or office, m.group(1), name, party, wi, "TOTAL", int(ch["totalVotes"])))
    df = pd.DataFrame(rows, columns=["county", "jurisdiction", "precinct", "office", "district", "candidate", "party", "writein", "mode", "votes"])
    dest = RAW / "medsl" / str(YEAR) / "by_state"
    df.to_parquet(dest / "AR.official.parquet", index=False)
    print("AR", YEAR, len(df), df.groupby("office")["votes"].sum().to_dict(), "districts", df.groupby("office")["district"].nunique().to_dict(), "counties", df["county"].nunique())


if __name__ == "__main__":
    main()
