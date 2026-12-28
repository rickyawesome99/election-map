"""Suburban Cook County's precinct results of the 3 November 2026 general, from the County Clerk's results site
(results1126.cookcountyclerkil.gov): one page per contest, /Home/Detail?contestId={n}, with a table of every
precinct. The Clerk's precinct-canvass workbook was not yet posted on 2026-12-27; write-in votes are not in the
online results.

    python3 scripts/results_2026/fetch_cook_suburban.py

Asks for the contests in order, one request every PAUSE seconds, and keeps the pages of U.S. Senate, governor,
U.S. House, State Senate and State House as data-entry/results-2026/raw/direct/IL/precincts/Cook_Suburban/
contest_{n}.html. Stops at the first answer that is not a results page three times running, or at any refusal.
A page already on disk is not fetched again; index.txt lists every contest id seen with its title."""
import re
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DEST = ROOT / "data-entry" / "results-2026" / "raw" / "direct" / "IL" / "precincts" / "Cook_Suburban"
URL = "https://results1126.cookcountyclerkil.gov/Home/Detail?contestId={}"
PAUSE = 5
OURS = re.compile(r"Senator, U\.S\.|^Governor|Congress|State Senator|State Representative|Representative in|Senator, State|Representative, State|U\.S\. Representative", re.I)


def main() -> None:
    DEST.mkdir(parents=True, exist_ok=True)
    index = DEST / "index.txt"
    seen = dict(l.split("\t", 1) for l in index.read_text().splitlines()) if index.exists() else {}
    misses = 0
    for n in range(1, 400):
        if str(n) in seen:
            misses = 0 if seen[str(n)] else misses + 1
            if misses >= 3:
                break
            continue
        time.sleep(PAUSE)
        req = urllib.request.Request(URL.format(n), headers={"User-Agent": "Mozilla/5.0 (results archive; one request at a time)"})
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                body, status = r.read(), r.status
        except urllib.error.HTTPError as e:
            if e.code in (403, 429, 503):
                sys.exit(f"STOPPED: HTTP {e.code} for contest {n}")
            body, status = b"", e.code
        m = re.search(rb'<h4 class="mb-0 d-inline-block">([^<]+)</h4>', body)
        title = m.group(1).decode("utf-8", "replace").strip() if status == 200 and m else ""
        seen[str(n)] = title
        with open(index, "a") as fh:
            fh.write(f"{n}\t{title}\n")
        print(n, status, len(body), title, flush=True)
        if not title:
            misses += 1
            if misses >= 3:
                break
            continue
        misses = 0
        if OURS.search(title):
            (DEST / f"contest_{n}.html").write_bytes(body)
    print("done", flush=True)


if __name__ == "__main__":
    main()
