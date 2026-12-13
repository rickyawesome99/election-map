#!/usr/bin/env python3
"""Download The Associated Press's 2026 general counts, as the NYT results pages serve them.

civicAPI stopped updating on 2026-11-28, before most states certified; AP kept taking the certified
counts (in the states whose own files the site reads, AP matches them to the vote). One file per
state with a tracked 2026 statewide race, every contest on the Nov 3 ballot, and one per statewide
office whose county rows the state file leaves out (it carries them for a few offices only):

  data-entry/statewide/raw/ap/{state-slug}.json
  data-entry/statewide/raw/ap/race/{race-slug}.json

Always fetched fresh; sources.ap() reads them.

  python3 scripts/statewide/fetch_ap.py
"""
import json
import re
import sys
import time
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from races import ROOT, STATE_NAMES, tracked_races  # noqa: E402

BASE = "https://static01.nyt.com/elections-assets/pages/data/2026-11-03/results-{}.json"
OUT = ROOT / "data-entry" / "statewide" / "raw" / "ap"


def get(slug, path):
    for attempt in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(BASE.format(slug), headers={"User-Agent": "Mozilla/5.0"}), timeout=60) as r:
                body = r.read()
            path.write_bytes(body)
            return json.loads(body)
        except Exception as e:  # noqa: BLE001
            if attempt == 2: raise
            print(f"  retry {slug}: {e}", file=sys.stderr); time.sleep(3 * (attempt + 1))


def main():
    (OUT / "race").mkdir(parents=True, exist_ok=True)
    states = sorted({r.state for r in tracked_races() if r.date == "2026-11-03"})
    n = 0
    for st in states:
        slug = STATE_NAMES[st].lower().replace(" ", "-")
        for r in get(slug, OUT / f"{slug}.json")["races"]:
            m = re.search(r"/results-([^/]+)\.html$", r.get("url") or "")
            if m and r.get("coverage") == "state" and r["office_id"] not in ("I", "S", "G", "H") and len(r["reporting_units"]) == 1:
                get(m.group(1), OUT / "race" / f"{m.group(1)}.json"); n += 1
    print(f"AP: {len(states)} state files, {n} race files → {OUT}")


if __name__ == "__main__":
    main()
