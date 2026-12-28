#!/usr/bin/env python3
"""Montana: the Secretary of State's results export, one workbook per county (the per-county links of
https://electionresults.mt.gov/ResultsExport.aspx, each a postback) → raw/direct/MT/precincts/{County}.xlsx.
Only counties not on disk are asked for, one every few seconds; a county the site answers with an error is
listed and left for a later run.

    python3 scripts/results_2026/fetch_mt_precincts.py
"""
import html
import http.cookiejar
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path

URL = "https://electionresults.mt.gov/ResultsExport.aspx"
UA = {"User-Agent": "Mozilla/5.0 (election results research)"}
DEST = Path(__file__).resolve().parents[2] / "data-entry/results-2026/raw/direct/MT/precincts"


def main():
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))

    def page_form():
        page = opener.open(urllib.request.Request(URL, headers=UA), timeout=120).read().decode("utf-8", "replace")
        form = {}
        for tag in re.findall(r"<input[^>]*type=\"hidden\"[^>]*>", page):
            n, v = re.search(r'name="([^"]*)"', tag), re.search(r'value="([^"]*)"', tag)
            if n:
                form[n.group(1)] = html.unescape(v.group(1)) if v else ""
        return page, form

    page, _ = page_form()
    targets = [(t, html.unescape(name).strip()) for t, name in re.findall(r"__doPostBack\(&#39;(ctl00\$MainContent\$rptCountyExport\$ctl\d+\$LinkButton1)&#39;,&#39;&#39;\)\">([^<]+)<", page)]
    print(len(targets), "county links")
    DEST.mkdir(parents=True, exist_ok=True)
    failed = []
    for target, county in targets:
        path = DEST / f"{county}.xlsx"
        if path.exists():
            continue
        time.sleep(5)
        try:
            _, form = page_form()
            data = urllib.parse.urlencode({**form, "__EVENTTARGET": target, "__EVENTARGUMENT": ""}).encode()
            body = opener.open(urllib.request.Request(URL, data=data, headers=UA), timeout=300).read()
        except Exception as e:   # the site's own error page: not retried here
            failed.append((county, str(e)))
            continue
        if body.startswith(b"PK"):
            path.write_bytes(body)
            print(county, len(body))
        else:
            failed.append((county, "not a workbook"))
    print("failed:", failed)


if __name__ == "__main__":
    main()
