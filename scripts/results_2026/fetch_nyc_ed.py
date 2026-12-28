"""New York City Board of Elections, results by election district for the 3 November 2026 general
(vote.nyc/page/election-results-summary: "Statement and Return Report for Certification", one EDLevel.csv per
contest) → data-entry/results-2026/raw/direct/NY/precincts/_nyc/{file name}.

Taken: governor, comptroller and attorney general (the Citywide files; the per-borough copies repeat them),
and every Representative in Congress, State Senator and Member of the Assembly file. One request at a time."""
import html
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

DEST = Path(__file__).resolve().parents[2] / "data-entry" / "results-2026" / "raw" / "direct" / "NY" / "precincts" / "_nyc"
INDEX = "https://vote.nyc/page/election-results-summary"
UA = {"User-Agent": "Mozilla/5.0 (results archive; one request at a time)"}


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=300) as r:
        if r.status != 200:
            sys.exit(f"STOPPED: status {r.status} for {url}")
        return r.read()


def main():
    DEST.mkdir(parents=True, exist_ok=True)
    page = get(INDEX).decode("utf-8", "replace")
    (DEST / "_index.html").write_text(page)
    links = sorted({html.unescape(x) for x in re.findall(r'href="([^"]*20261103General[^"]*EDLevel\.csv)"', page)})
    want = [x for x in links if re.search(r"\d{11}Citywide (Governor|State Comptroller|Attorney General)|Representative in Congress|State Senator|Member of the Assembly", x)]
    print(len(links), "election-district files listed,", len(want), "wanted", flush=True)
    for link in want:
        out = DEST / link.rsplit("/", 1)[1]
        if out.exists() and out.stat().st_size:
            continue
        time.sleep(4)
        body = get(urllib.parse.urljoin("https://www.vote.nyc/", urllib.parse.quote(link)))
        if not body.lstrip().startswith(b"AD") and b"," not in body[:200]:
            sys.exit(f"STOPPED: {link} is not a CSV")
        out.write_bytes(body)
        print(out.name, len(body), flush=True)
    print("done", flush=True)


if __name__ == "__main__":
    main()
