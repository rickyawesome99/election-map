"""Kane County, Illinois: precinct results of the 3 November 2026 general, from the County Clerk's results site
(electionresults.kanecountyil.gov): a page per precinct, /2026-11-03/Precincts/{code}/, listed on /2026-11-03/Precincts/.

    python3 scripts/results_2026/fetch_kane.py [folder]

Asks for the list, then each precinct's page, one request every PAUSE seconds, and keeps them as {code}.html in
data-entry/results-2026/raw/direct/IL/precincts/Kane/ (or the folder given). A page already on disk is not asked
for again. Stops at the first answer that is not a precinct's page, or at any refusal."""
import re
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DEST = ROOT / "data-entry" / "results-2026" / "raw" / "direct" / "IL" / "precincts" / "Kane"
URL = "https://electionresults.kanecountyil.gov/2026-11-03/Precincts/"
PAUSE = 5


def get(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (results archive; one request at a time)"})
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return r.read()
    except urllib.error.HTTPError as e:
        sys.exit(f"STOPPED: HTTP {e.code} for {url}")


def main() -> None:
    dest = Path(sys.argv[1]) if len(sys.argv) > 1 else DEST
    dest.mkdir(parents=True, exist_ok=True)
    index = dest / "index.html"
    if not index.exists():
        index.write_bytes(get(URL))
    codes = sorted(set(re.findall(r'href="([A-Z]{2}\d{4})/"', index.read_text(errors="replace"))))
    print(len(codes), "precincts", flush=True)
    for code in codes:
        path = dest / f"{code}.html"
        if path.exists():
            continue
        time.sleep(PAUSE)
        body = get(f"{URL}{code}/")
        if f"Results for Precinct {code}".encode() not in body:
            sys.exit(f"STOPPED: {code}: not a precinct's page ({len(body)} bytes)")
        path.write_bytes(body)
        print(code, len(body), flush=True)
    print("done", flush=True)


if __name__ == "__main__":
    main()
