#!/usr/bin/env python3
"""Download civicAPI's statewide down-ballot races, with their county breakdowns.

civicAPI (civicapi.org) gathers states' and counties' official counts; it has every 2026
statewide race and patchy coverage of earlier years. For each (state, election date) on which a
tracked statewide race was held this saves the day's race list and the full payload of every
race the feed marks Statewide (referendums left out):

  data-entry/statewide/raw/civicapi/search-{ST}-{date}.json
  data-entry/statewide/raw/civicapi/race/{id}.json.gz

Files already on disk are kept, so a re-run only fetches what is missing; pass --refresh-2026
to pull the 2026 counts again (they move until certification).

  python3 scripts/statewide/fetch_civicapi.py
"""
import gzip
import json
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from races import ROOT, tracked_races  # noqa: E402
from sources import matches  # noqa: E402

CIVIC = "https://civicapi.org/api/v2"
OUT = ROOT / "data-entry" / "statewide" / "raw" / "civicapi"
SKIP_TYPES = {"Referendum", "Proposition", "State House", "State Senate", "US Senate", "House of Representatives", "President", "Judicial"}


def get(url, tries=4):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "election-data-client/1.0"})
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.read()
        except Exception as e:  # noqa: BLE001
            if i == tries - 1:
                raise
            time.sleep(2 * (i + 1))
            print("  retry", url, e)


def main():
    refresh = "--refresh-2026" in sys.argv
    (OUT / "race").mkdir(parents=True, exist_ok=True)
    tracked = tracked_races()
    pairs = sorted({(r.state, r.date) for r in tracked if r.date})
    ids = []
    for st, date in pairs:
        f = OUT / f"search-{st}-{date}.json"
        if not f.exists() or (refresh and date.startswith("2026")):
            f.write_bytes(get(f"{CIVIC}/race/search?province={st}&startDate={date}&endDate={date}&limit=5000"))
        races = json.loads(f.read_text()).get("races", [])
        # The feed files some statewide offices under "Local", so a race is wanted when a tracked
        # race's winner is one of its candidates, whatever the feed calls it.
        winners = [x.winner for x in tracked if x.state == st and x.date == date]
        mine = [r for r in races if not r.get("district") and not r.get("municipality") and r.get("type") not in SKIP_TYPES
                and any(matches(w, [c["name"] for c in r.get("candidates", [])]) for w in winners)]
        ids += [(r["id"], date) for r in mine]
        if mine:
            print(f"  {st} {date}: {len(mine)} statewide races")
    todo = [i for i, date in ids if not (OUT / "race" / f"{i}.json.gz").exists() or (refresh and date.startswith("2026"))]
    print(f"{len(ids)} races listed, fetching {len(todo)}")

    def one(rid):
        with gzip.open(OUT / "race" / f"{rid}.json.gz", "wb") as f:
            f.write(get(f"{CIVIC}/race/{rid}"))

    with ThreadPoolExecutor(6) as pool:
        list(pool.map(one, todo))
    print("done")


if __name__ == "__main__":
    main()
