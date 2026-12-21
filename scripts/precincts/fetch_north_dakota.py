#!/usr/bin/env python3
"""North Dakota legislative results by precinct from the Secretary of State's results site (results.sos.nd.gov).

Each legislative district has a page (resultsSW.aspx?type=LEGALL&map=DIST&cty={NN}&name=Legislative District {N}
&eid={election}); each race on it has a "Precinct" export button (an ASP.NET postback) that returns an XLSX with a
sheet per county: a header row (contest, "Precinct", one column per candidate, write-in), then one row per
precinct. The files carry no party: it is taken from the site's "All Legislative" ResultsExport CSV
(ContestName, PartyCode, AreaNum, CandidateName), cached as legexport.csv. The site labels the figures
"unofficial" but they are the canvassed county returns; the builder checks every seat against the certified count.
Files are cached in data-entry/precincts/raw/official/nd/{year}/. Output: raw/medsl/{year}/by_state/ND.official.parquet.

  python3 scripts/precincts/fetch_north_dakota.py 2012
  python3 scripts/precincts/build_results_medsl.py 2012 ND --variant official --only SLDU,SLDL
"""
from __future__ import annotations

import http.cookiejar
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data-entry" / "precincts" / "raw"
BASE = "https://results.sos.nd.gov"
EID = {2012: "vp_Q9Zt7wF4.", 2014: "XunCiWF0O8w."}
PARTY = {"DEM": "DEMOCRAT", "REP": "REPUBLICAN", "LIB": "LIBERTARIAN", "CON": "CONSTITUTION", "IND": "INDEPENDENT"}


def opener():
    op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    op.addheaders = [("User-Agent", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/120 Safari/537.36")]
    return op


def fetch_district(year: int, n: int, folder: Path) -> list[Path]:
    done = folder / f"d{n}.done"
    if done.exists():
        return sorted(folder.glob(f"d{n}_*.xlsx"))
    url = f"{BASE}/resultsSW.aspx?type=LEGALL&map=DIST&cty={n:02d}&name=" + urllib.parse.quote(f"Legislative District {n}") + f"&eid={EID[year]}"
    op = opener()
    html = op.open(url, timeout=120).read().decode("utf-8", "ignore")
    form = dict(re.findall(r'<input type="hidden" name="([^"]+)" id="[^"]*" value="([^"]*)"', html))
    buttons = re.findall(r'name="(ctl00\$MainContent\$rptRace\$ctl\d+\$ctl\d+)" type="button" class="export-button" value="Precinct" raceid="(\d+)"', html)
    out = []
    keep = []
    for m in re.finditer(r'name="(ctl00\$MainContent\$rptRace\$ctl\d+\$ctl\d+)" type="button" class="export-button" value="Precinct" raceid="(\d+)"', html):
        texts = [t.strip() for t in re.findall(r">([^<>]{3,120})<", html[max(0, m.start() - 4000):m.start()]) if t.strip()]
        title = next((texts[i - 1] for i in range(len(texts) - 1, 0, -1) if texts[i].startswith("Vote For")), "")
        if title.startswith(("State Senator", "State Representative")):  # the page lists every race on the district's ballot
            keep.append((m.group(1), m.group(2)))
    buttons = keep
    for name, race in buttons:
        f = folder / f"d{n}_{race}.xlsx"
        if not f.exists():
            body = urllib.parse.urlencode({**form, "__EVENTTARGET": name}).encode()
            f.write_bytes(op.open(url, body, timeout=120).read())
            time.sleep(0.7)
        out.append(f)
    done.write_text("")
    time.sleep(0.7)
    return out


STATEWIDE = [(r"^President", "PRES"), (r"^United States Senator", "USS"), (r"^Representative in Congress", "USH"), (r"^Governor", "GOV")]


def fetch_statewide(year: int, folder: Path) -> None:
    """The president, U.S. Senate, U.S. House and governor races on district 1's page: each "Precinct" export covers
    the whole state, a sheet per county → {office}.xlsx (ush.xlsx as before). Added 2026-12-20."""
    if all((folder / f"{o.lower()}.xlsx").exists() for _p, o in STATEWIDE) or (folder / "statewide.done").exists():
        return
    url = f"{BASE}/resultsSW.aspx?type=LEGALL&map=DIST&cty=01&name=" + urllib.parse.quote("Legislative District 1") + f"&eid={EID[year]}"
    op = opener()
    html = op.open(url, timeout=120).read().decode("utf-8", "ignore")
    form = dict(re.findall(r'<input type="hidden" name="([^"]+)" id="[^"]*" value="([^"]*)"', html))
    for m in re.finditer(r'name="(ctl00\$MainContent\$rptRace\$ctl\d+\$ctl\d+)" type="button" class="export-button" value="Precinct" raceid="(\d+)"', html):
        texts = [t.strip() for t in re.findall(r">([^<>]{3,120})<", html[max(0, m.start() - 4000):m.start()]) if t.strip()]
        title = next((texts[i - 1] for i in range(len(texts) - 1, 0, -1) if texts[i].startswith("Vote For")), "")
        office = next((o for pat, o in STATEWIDE if re.match(pat, title)), None)
        f = folder / f"{(office or '').lower()}.xlsx"
        if office and not f.exists():
            body = urllib.parse.urlencode({**form, "__EVENTTARGET": m.group(1)}).encode()
            f.write_bytes(op.open(url, body, timeout=120).read())
            print("  ", title, "→", f.name)
            time.sleep(0.7)
    (folder / "statewide.done").write_text("")


def main() -> None:
    year = int(sys.argv[1])
    folder = RAW / "official" / "nd" / str(year)
    folder.mkdir(parents=True, exist_ok=True)
    fips = {}
    import csv
    with open(ROOT / "data" / "county_template.csv", newline="") as fh:
        for r in csv.DictReader(fh):
            if r["state"] == "ND":
                fips[re.sub(r"[^a-z]", "", r["county_name"].lower().replace(" county", ""))] = r["county_id"].zfill(5)
    ex = pd.read_csv(folder / "legexport.csv", dtype=str, index_col=False)
    party = {}
    for c, p, a, nm in zip(ex["ContestName"], ex["PartyCode"], ex["AreaNum"], ex["CandidateName"]):
        party[(re.sub(r"\D", "", a), re.sub(r"\s+", " ", nm).strip().upper())] = PARTY.get(p, "")
    rows = []
    for n in range(1, 48):
        for f in fetch_district(year, n, folder):
            if f.read_bytes()[:2] != b"PK":
                continue  # not a spreadsheet (a race with no precinct export)
            for sheet, g in pd.read_excel(f, sheet_name=None, header=None, dtype=str).items():
                g = g.fillna("")
                hi = next((i for i in range(len(g)) if g.iat[i, 1].strip() == "Precinct"), None)
                if hi is None:
                    continue
                contest = g.iat[hi, 0].strip()
                if contest not in ("State Senator", "State Representative"):
                    continue
                office = "SLDU" if contest == "State Senator" else "SLDL"
                cands = [(j, re.sub(r"\s+", " ", g.iat[hi, j]).strip()) for j in range(2, g.shape[1]) if g.iat[hi, j].strip()]
                for i in range(hi + 1, len(g)):
                    pct = g.iat[i, 1].strip()
                    if not pct or re.match(r"(?i)total", pct) or re.match(r"(?i)total", g.iat[i, 0].strip()):
                        continue
                    for j, cand in cands:
                        v = g.iat[i, j].strip()
                        if not v:
                            continue
                        wi = cand.lower().startswith("write")
                        rows.append((fips[re.sub(r"[^a-z]", "", sheet.lower())], sheet.upper(), pct.upper(), office, str(n),
                                     "WRITE-IN" if wi else cand.upper(), "" if wi else party.get((str(n), cand.upper()), ""), wi, "TOTAL", int(float(v))))
    # U.S. House (at large): the "Precinct" export of race "Representative in Congress" on any district page covers the
    # whole state, a sheet per county → ush.xlsx (2014: race 7821, 2026-12-20). No party: the builder takes the site's.
    # President, U.S. Senate and governor the same way (fetch_statewide, 2026-12-20).
    fetch_statewide(year, folder)
    for pat, office in STATEWIDE:
        f = folder / f"{office.lower()}.xlsx"
        if not f.exists() or f.read_bytes()[:2] != b"PK":
            continue
        for sheet, g in pd.read_excel(f, sheet_name=None, header=None, dtype=str).items():
            g = g.fillna("")
            hi = next((i for i in range(len(g)) if g.iat[i, 1].strip() == "Precinct"), None)
            if hi is None or not re.match(pat, g.iat[hi, 0].strip()):
                continue
            cands = [(j, re.sub(r"\s+", " ", g.iat[hi, j]).strip()) for j in range(2, g.shape[1]) if g.iat[hi, j].strip()]
            for i in range(hi + 1, len(g)):
                pct = g.iat[i, 1].strip()
                if not pct or re.match(r"(?i)total", pct) or re.match(r"(?i)total", g.iat[i, 0].strip()):
                    continue
                for j, cand in cands:
                    v = g.iat[i, j].strip()
                    if v:
                        wi = cand.lower().startswith("write")
                        lead = re.split(r"\s+(?:&|AND)\s+", cand.upper())[0]  # a ticket ("OBAMA AND BIDEN") is its first name
                        rows.append((fips[re.sub(r"[^a-z]", "", sheet.lower())], sheet.upper(), pct.upper(), office, "1" if office == "USH" else "",
                                     "WRITE-IN" if wi else lead, "", wi, "TOTAL", int(float(v))))
    df = pd.DataFrame(rows, columns=["county", "jurisdiction", "precinct", "office", "district", "candidate", "party", "writein", "mode", "votes"])
    df = df.groupby(list(df.columns[:-1]), as_index=False)["votes"].sum()
    dest = RAW / "medsl" / str(year) / "by_state"
    dest.mkdir(parents=True, exist_ok=True)
    df.to_parquet(dest / "ND.official.parquet", index=False)
    print("ND", year, len(df), df.groupby("office")["votes"].sum().to_dict(), "districts", df.groupby("office")["district"].nunique().to_dict(),
          "no party", sorted(set(df.loc[(df["party"] == "") & ~df["writein"], "candidate"]))[:10])


if __name__ == "__main__":
    main()
