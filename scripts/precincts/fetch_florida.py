#!/usr/bin/env python3
"""Florida 2026 general by precinct, from each county Supervisor of Elections' own results site.

The Division of Elections posts its statewide precinct zip about two months after the election. Until
then the same figures sit on 67 county sites, on four platforms:

  vr        VR Systems (enr.electionsfl.org/{CODE}/{id}/): the Reports tab links a "Candidate Results by
            Precinct and Party" CSV on S3 whose name carries a timestamp and a GUID, so the tab is read
            for the link each time. Where a county has no Reports tab, or its export is empty, the
            Precincts tab is read instead: one page per contest holding every precinct.
  clarity   results.enr.clarityelections.com/FL/{County}/{eid}/: current_ver.txt, then reports/detailxml.zip
  url       a county's own results site with a fixed precinct CSV (Broward)
  ev        Enhanced Voting (app.enhancedvoting.com/results/public/{slug}): the "Precinct Results" workbook
  manual    a file downloaded by hand into the folder (sites that refuse automated requests)

Each county's file is kept as downloaded in data-entry/precincts/raw/official/fl/2026/ ({County}.csv,
.zip or .xlsx; a Precincts-tab read is written as {County}.csv in the Reports CSV's layout with only
a Total Votes column). fetched.csv lists what was read, from where and when.
scripts/precincts/split_official.py FL 2026 turns the folder into the builder's layout.

  python3 scripts/precincts/fetch_florida.py            # every county not yet on disk
  python3 scripts/precincts/fetch_florida.py Leon Lee   # these counties again
"""
from __future__ import annotations

import csv
import gzip
import html
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DEST = ROOT / "data-entry" / "precincts" / "raw" / "official" / "fl" / "2026"
UA = {"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36"}
OURS = re.compile(r"senat|state sen\b|congress|gov|\brep\b|representative|state house", re.I)

# county → (platform, key). vr: "CODE/id"; clarity: "County/eid"; ev: the site's slug/election; manual: the file name expected.
COUNTIES: dict[str, tuple[str, str]] = {
    "Alachua": ("vr", "ALA/4097"), "Baker": ("vr", "BAK/4124"), "Bay": ("vr", "BAY/4078"), "Bradford": ("vr", "BRA/4113"), "Brevard": ("vr", "BRE/4064"),
    "Broward": ("url", "https://results.browardvotes.gov/ENR/browardflenr/240/Precincts_240.csv"), "Calhoun": ("vr", "CAL/4054"), "Charlotte": ("vr", "CHA/4062"),
    "Citrus": ("vr", "CIT/4070"), "Clay": ("vr", "CLA/4086"), "Collier": ("vr", "CLL/4083"), "Columbia": ("vr", "CLM/4069"), "DeSoto": ("vr", "DES/4094"),
    "Dixie": ("vr", "DIX/4125"), "Duval": ("vr", "DUV/4076"), "Escambia": ("vr", "ESC/3977"), "Flagler": ("vr", "FLA/4088"), "Franklin": ("vr", "FRA/4130"),
    "Gadsden": ("vr", "GAD/4066"), "Gilchrist": ("vr", "GIL/4055"), "Glades": ("vr", "GLA/4065"), "Gulf": ("vr", "GUL/4084"), "Hamilton": ("vr", "HAM/4101"),
    "Hardee": ("vr", "HAR/4063"), "Hendry": ("vr", "HEN/4077"), "Hernando": ("vr", "HER/4106"), "Highlands": ("vr", "HIG/4127"), "Hillsborough": ("vr", "HIL/4074"),
    "Holmes": ("vr", "HOL/4108"), "Indian River": ("vr", "IND/4096"), "Jackson": ("vr", "JAC/4118"), "Jefferson": ("vr", "JEF/4115"), "Lafayette": ("vr", "LAF/4071"),
    "Lake": ("vr", "LAK/4079"),
    "Lee": ("vr", "LEE/4111"), "Leon": ("vr", "LEO/4072"), "Levy": ("vr", "LEV/4058"), "Liberty": ("vr", "LIB/4098"), "Madison": ("vr", "MAD/4061"),
    "Manatee": ("vr", "MAN/4126"), "Marion": ("vr", "MRN/4099"), "Martin": ("clarity", "Martin/127353"), "Miami-Dade": ("vr", "DAD/4087"),
    "Monroe": ("vr", "MON/4109"), "Nassau": ("vr", "NAS/4080"), "Okaloosa": ("vr", "OKA/4092"), "Okeechobee": ("vr", "OKE/4060"),
    "Orange": ("vr", "ORA/4090"), "Palm Beach": ("vr", "PAL/4131"), "Pasco": ("vr", "PAS/4085"), "Polk": ("vr", "POL/4000"), "Putnam": ("vr", "PUT/4081"),
    "St. Johns": ("vr", "STJ/4082"), "St. Lucie": ("vr", "STL/4089"), "Santa Rosa": ("vr", "SAN/4093"), "Sarasota": ("vr", "SAR/4105"),
    "Seminole": ("vr", "SEM/4119"), "Sumter": ("vr", "SUM/4056"), "Suwannee": ("vr", "SUW/4112"), "Taylor": ("vr", "TAY/4107"), "Union": ("vr", "UNI/4121"),
    "Volusia": ("ev", "volusia-county-fl/2026GeneralElection"), "Wakulla": ("vr", "WAK/4128"), "Walton": ("vr", "WAL/4091"), "Washington": ("vr", "WAS/4104"),
}


def get(url: str, tries: int = 4) -> bytes:
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
                body = r.read()
                return gzip.decompress(body) if body[:2] == b"\x1f\x8b" else body
        except urllib.error.HTTPError as e:
            if e.code in (403, 404):
                raise
            err = e
        except Exception as e:  # noqa: BLE001
            err = e
        if i == tries - 1:
            raise err
        time.sleep(3 * (i + 1))
    raise RuntimeError(url)


def text_of(cell: str) -> str:
    return " ".join(html.unescape(re.sub(r"<[^>]+>", " ", cell)).split())


def vr_reports(key: str) -> tuple[bytes, str] | None:
    """The Reports tab's precinct CSV, or None where the county has no such tab or the export holds no votes."""
    try:
        page = get(f"https://enr.electionsfl.org/{key}/Reports/").decode("utf-8", "replace")
    except urllib.error.HTTPError:
        return None
    m = re.search(r'href="([^"]+CandidateResultsbyPrecinctandParty[^"]+\.csv)"', page)
    if not m:
        return None
    url = html.unescape(m.group(1))
    url = ("https:" + url) if url.startswith("//") else url
    body = get(urllib.parse.quote(url, safe=":/%"))
    rows = list(csv.DictReader(body.decode("utf-8-sig", "replace").splitlines()))
    total = sum(int(v) for r in rows if (v := (r.get("Total Votes") or "").replace(",", "").strip()).isdigit())
    return (body, url) if total else None


def vr_precinct_pages(key: str) -> tuple[bytes, str]:
    """The Precincts tab: a contest list, then one page per contest with a table (or, on a few sites, a row of
    bars) for every precinct. Written out in the Reports CSV's layout, totals only, our five offices only."""
    base = f"https://enr.electionsfl.org/{key}/Precincts/"
    index = get(base).decode("utf-8", "replace")
    out = [["Contest", "Candidate Issue", "Party", "Precinct Name", "Total Votes"]]
    for rid, name in re.findall(r'<option value="(\d+)">([^<]+)</option>', index):
        name = text_of(name)
        if not OURS.search(name):
            continue
        page = get(f"{base}{rid}/").decode("utf-8", "replace")
        for block in page.split('<span class="PrecinctName">')[1:]:
            precinct = text_of(block.split("</span>")[0])
            table = re.search(r'<table class="DetailResults".*?</table>', block, re.S)
            if table:
                head = [text_of(h) for h in re.findall(r"<th[^>]*>(.*?)</th>", table.group(0), re.S)]
                col = head.index("Total Votes")
                for tr in re.findall(r"<tr>(.*?)</tr>", table.group(0).split("<tbody>")[1], re.S):
                    cells = re.findall(r"<td[^>]*>(.*?)</td>", tr, re.S)
                    if cells:
                        out.append([name, text_of(re.sub(r"<div.*", "", cells[0], flags=re.S)), "", precinct, text_of(cells[col]).replace(",", "")])
            else:
                for row in block.split('<div class="row ResultsRow">')[1:]:
                    choice = re.search(r"ChoiceColumn[^>]*>(.*?)</div>", row, re.S)
                    figures = re.findall(r"ResultsColumn[^>]*>(.*?)</div>", row, re.S)
                    if choice and len(figures) >= 2:
                        out.append([name, text_of(choice.group(1)), "", precinct, text_of(figures[1]).replace(",", "")])
        time.sleep(0.3)
    import io
    buf = io.StringIO()
    csv.writer(buf, lineterminator="\n").writerows(out)
    return buf.getvalue().encode(), base


def clarity(key: str) -> tuple[bytes, str]:
    base = f"https://results.enr.clarityelections.com/FL/{key}"
    version = get(f"{base}/current_ver.txt").decode().strip()
    url = f"{base}/{version}/reports/detailxml.zip"
    return get(url), url


def enhanced_voting(key: str) -> tuple[bytes, str]:
    meta = json.loads(get(f"https://app.enhancedvoting.com/results/public/api/elections/{key}"))
    report = next(r for c in meta["publicReportCategories"] for r in c["reports"] if r["blobName"].lower().endswith(".xlsx"))  # "All Results Excel": its Precinct Results sheet
    url = f"https://app.enhancedvoting.com/cdn/results/{meta['jurisdictionId']}/{urllib.parse.quote(report['blobName'])}"
    return get(url), url


def main() -> None:
    DEST.mkdir(parents=True, exist_ok=True)
    log_path = DEST / "fetched.csv"
    log = {r["county"]: r for r in csv.DictReader(log_path.open())} if log_path.exists() else {}
    only = {a.lower() for a in sys.argv[1:]}
    for county, (platform, key) in COUNTIES.items():
        stem = county.replace(" ", "_").replace(".", "")
        if only and county.lower() not in only and stem.lower() not in only:
            continue
        if not only and county in log:
            continue
        try:
            if platform == "vr":
                got = vr_reports(key)
                how = "reports csv"
                if got is None:
                    got, how = vr_precinct_pages(key), "precinct pages"
                ext = "csv"
            elif platform == "clarity":
                got, how, ext = clarity(key), "detail xml", "zip"
            elif platform == "url":  # Broward's own results site: a precinct CSV under two heading lines
                got, how, ext = (get(key), key), "county csv", "csv"
            elif platform == "ev":
                got, how, ext = enhanced_voting(key), "precinct workbook", "xlsx"
            else:  # manual: the file is put in the folder by hand
                path = DEST / key
                print(f"{county:14} manual  {'present' if path.exists() else 'MISSING'}  {key}")
                if path.exists():
                    log[county] = {"county": county, "platform": platform, "how": "downloaded by hand", "file": key, "bytes": path.stat().st_size, "url": "", "fetched_at": log.get(county, {}).get("fetched_at", "")}
                continue
        except Exception as e:  # noqa: BLE001
            print(f"{county:14} FAILED  {type(e).__name__}: {e}")
            continue
        body, url = got
        name = f"{stem}.{ext}"
        (DEST / name).write_bytes(body)
        log[county] = {"county": county, "platform": platform, "how": how, "file": name, "bytes": len(body), "url": url,
                       "fetched_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")}
        print(f"{county:14} {how:16} {len(body):>10,}  {name}")
        with log_path.open("w", newline="") as fh:
            w = csv.DictWriter(fh, ["county", "platform", "how", "file", "bytes", "url", "fetched_at"], lineterminator="\n")
            w.writeheader()
            w.writerows(log[c] for c in sorted(log))
    with log_path.open("w", newline="") as fh:
        w = csv.DictWriter(fh, ["county", "platform", "how", "file", "bytes", "url", "fetched_at"], lineterminator="\n")
        w.writeheader()
        w.writerows(log[c] for c in sorted(log))
    print(f"{len(log)} of 67 counties on disk; not in the table yet: {67 - len(COUNTIES)}")


if __name__ == "__main__":
    main()
