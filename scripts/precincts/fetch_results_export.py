#!/usr/bin/env python3
"""Legislative results by precinct from a state results site's "ResultsExport.aspx" page (one vendor's ASP.NET
results sites): South Dakota 2014 (electionresults.sd.gov, eid 67) and Montana 2014 (electionresults.mt.gov, eid 8).

The export page has one link per county (an ASP.NET postback, __doPostBack('ctl00$MainContent$ctlNN')) returning
an XLSX with a sheet per contest: a header row ("State Representative\\nDistrict 26A" / "STATE SENATOR DISTRICT 11", "Precinct",
one column per candidate, Montana's with "\\nParty" under the name) and one row per precinct down to TOTALS.
South Dakota's files carry no party: the builder takes it from the site's results by surname. South Dakota House
districts elect two members (26 and 28 are split into single-member A and B).
The site labels the figures "unofficial" (the page was never relabelled); the builder checks each seat against the
certified count. Files are cached in data-entry/precincts/raw/official/{st}/{year}/. Output:
raw/medsl/{year}/by_state/{ST}.official.parquet.

  python3 scripts/precincts/fetch_results_export.py SD 2014
  python3 scripts/precincts/build_results_medsl.py 2014 SD --variant official --only SLDL
  python3 scripts/precincts/fetch_results_export.py MT 2014
  python3 scripts/precincts/build_results_medsl.py 2014 MT --variant official --only SLDU
"""
from __future__ import annotations

import csv
import html as H
import http.cookiejar
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data-entry" / "precincts" / "raw"
URLS = {("SD", 2014): "https://electionresults.sd.gov/ResultsExport.aspx?&eid=67", ("MT", 2014): "https://electionresults.mt.gov/ResultsExport.aspx?eid=8",
        ("SD", 2012): "https://electionresults.sd.gov/ResultsExport.aspx?eid=5", ("MT", 2012): "https://electionresults.mt.gov/ResultsExport.aspx?eid=4"}
PARTY = {"DEMOCRAT": "DEMOCRAT", "DEMOCRATIC": "DEMOCRAT", "REPUBLICAN": "REPUBLICAN", "LIBERTARIAN": "LIBERTARIAN", "GREEN": "GREEN"}
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/120 Safari/537.36"


def download(URL: str, FOLDER: Path) -> None:
    op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    page = op.open(urllib.request.Request(URL, headers={"User-Agent": UA}), timeout=120).read().decode("utf-8", "replace")
    fields = {}
    for m in re.finditer(r"<input[^>]*type=\"hidden\"[^>]*>", page):
        n, v = re.search(r'name="([^"]*)"', m.group(0)), re.search(r'value="([^"]*)"', m.group(0))
        if n:
            fields[H.unescape(n.group(1))] = H.unescape(v.group(1)) if v else ""
    links = re.findall(r"county-export-listitem\">\s*<a[^>]*__doPostBack\(&#39;([^&]+)&#39;,&#39;&#39;\)\">([^<]+)</a>", page)
    for target, county in links:
        f = FOLDER / f"{county.strip()}.xlsx"
        if f.exists():
            continue
        body = urllib.parse.urlencode({**fields, "__EVENTTARGET": target, "__EVENTARGUMENT": ""}).encode()
        f.write_bytes(op.open(urllib.request.Request(URL, data=body, headers={"User-Agent": UA}), timeout=180).read())
        time.sleep(1.0)


def main() -> None:
    import sys
    st, year = sys.argv[1].upper(), int(sys.argv[2])
    FOLDER = RAW / "official" / st.lower() / str(year)
    FOLDER.mkdir(parents=True, exist_ok=True)
    download(URLS[(st, year)], FOLDER)
    fips = {}
    with open(ROOT / "data" / "county_template.csv", newline="") as fh:
        for r in csv.DictReader(fh):
            if r["state"] == st:
                fips[re.sub(r"[^a-z]", "", r["county_name"].lower().replace(" county", ""))] = r["county_id"].zfill(5)
    rows = []
    for f in sorted(FOLDER.glob("*.xlsx")):
        if f.read_bytes()[:2] != b"PK":
            print("not a spreadsheet:", f.name)
            continue
        county = f.stem
        for sheet, g in pd.read_excel(f, sheet_name=None, header=None, dtype=str).items():
            g = g.fillna("")
            hi = next((i for i in range(len(g)) if g.shape[1] > 1 and g.iat[i, 1].strip() == "Precinct"), None)
            if hi is None:
                continue
            m = re.match(r"(?i)State (Senator|Representative)\s*(?:District)?\s*(\w+)", re.sub(r"\s+", " ", g.iat[hi, 0]).strip())  # SD 2012: "State Senator\n22"
            if not m:
                continue
            office, district = ("SLDU" if m.group(1).lower() == "senator" else "SLDL"), m.group(2).lstrip("0").upper()
            cands = []
            for j in range(2, g.shape[1]):
                parts = [p.strip() for p in g.iat[hi, j].split("\n") if p.strip()]
                if parts:
                    cands.append((j, re.sub(r"\s+", " ", parts[0]), PARTY.get(parts[1].upper(), parts[1].upper()) if len(parts) > 1 else ""))
            for i in range(hi + 1, len(g)):
                pct = g.iat[i, 1].strip()
                if pct.upper() == "TOTALS" or not any(g.iat[i, j].strip() for j, _, _ in cands):
                    continue
                pct = pct or "COUNTY FLOATING"  # SD 2012's export leaves the precinct names out: county level only
                for j, cand, party in cands:
                    v = g.iat[i, j].strip()
                    if v:
                        wi = cand.lower().startswith("write")
                        rows.append((fips[re.sub(r"[^a-z]", "", county.lower().replace("&", "and"))], county.upper(), pct.upper(), office, district,
                                     "WRITE-IN" if wi else cand.upper(), "" if wi else party, wi, "TOTAL", int(float(v))))
    df = pd.DataFrame(rows, columns=["county", "jurisdiction", "precinct", "office", "district", "candidate", "party", "writein", "mode", "votes"])
    dest = RAW / "medsl" / str(year) / "by_state"
    df.to_parquet(dest / f"{st}.official.parquet", index=False)
    print(st, year, len(df), df.groupby("office")["votes"].sum().to_dict(), "districts", df.groupby("office")["district"].nunique().to_dict(), "counties", df["county"].nunique())


if __name__ == "__main__":
    main()
