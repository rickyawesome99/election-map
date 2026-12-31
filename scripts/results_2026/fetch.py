#!/usr/bin/env python3
"""Download the raw 2026 results for scripts/results_2026/build.py.

    python3 scripts/results_2026/fetch.py            # civicAPI (all states) + every direct source
    python3 scripts/results_2026/fetch.py civicapi   # civicAPI only
    python3 scripts/results_2026/fetch.py direct     # direct sources only
    python3 scripts/results_2026/fetch.py NC MN      # just these states' direct sources

Raw files land in data-entry/results-2026/raw/ (gitignored), each one stamped in raw/manifest.json
with when it was read. civicAPI is read for every state, direct states included: build.py checks a
direct source's toplines against it, and falls back to it for any race the direct file lacks.
"""
import gzip, html, json, re, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

from common import RAW, STATES, UA, sources

CIVIC = "https://civicapi.org/api/v2"
CIVIC_TYPES = {"US Senate", "Governor", "House of Representatives", "State House", "State Senate"}
EXT = {"enhanced_voting": "json", "ncsbe": "zip", "mn_sos": "txt", "hi_oe": "txt", "wy_sos": "zip", "al_sos": "zip", "vt_sos": "xml", "md_sbe": "csv", "de_doe": "json", "wi_wec": "xlsx", "co_sos": "xlsx", "tn_sos": "xlsx", "ca_sos": "xlsx", "or_sos": "pdf", "mo_sos": "pdf", "ms_sos": "pdf"}
# ResultsExport.aspx (MT; SD and OR run the same platform but their exports differ, see sources.csv): ASP.NET page whose export links are postbacks returning xlsx.
EXPORT_TARGETS = {"MT": ["Statewide", "Legislative"]}


def now():
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def get(url, tries=4):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
                body = r.read()
                # Some servers (Clarity ENR) gzip even unasked; zips and other payloads pass through.
                return gzip.decompress(body) if body[:2] == b"\x1f\x8b" else body
        except Exception as e:  # noqa: BLE001
            if i == tries - 1:
                raise
            print(f"  retry {url}: {e}", file=sys.stderr)
            time.sleep(3 * (i + 1))


def stamp(manifest, key, url, size):
    manifest[key] = {"url": url, "fetched_at": now(), "bytes": size}


def fetch_civicapi(manifest):
    (RAW / "civicapi" / "race").mkdir(parents=True, exist_ok=True)
    ids = []
    for st in STATES:
        url = f"{CIVIC}/race/search?province={st}&startDate=2026-11-03&endDate=2026-11-03&limit=5000"
        body = get(url)
        (RAW / "civicapi" / f"search-{st}.json").write_bytes(body)
        races = json.loads(body)["races"]
        # Chamber summary rows (State House with no district) are the feed's own seat tally.
        mine = [r for r in races if r["type"] in CIVIC_TYPES and (r.get("district") or r["type"] in ("US Senate", "Governor"))]
        ids += [r["id"] for r in mine]
        print(f"  civicAPI {st}: {len(mine)} races")
    print(f"civicAPI: fetching {len(ids)} full race payloads")

    def one(rid):
        body = get(f"{CIVIC}/race/{rid}")
        with gzip.open(RAW / "civicapi" / "race" / f"{rid}.json.gz", "wb") as f:
            f.write(body)
        return rid, len(body)

    done = 0
    with ThreadPoolExecutor(6) as pool:
        for rid, size in pool.map(one, ids):
            stamp(manifest, f"civicapi/race/{rid}", f"{CIVIC}/race/{rid}", size)
            done += 1
            if done % 500 == 0:
                print(f"  {done}/{len(ids)}")


def fetch_results_export_counties(s, manifest):
    """SD: the same ResultsExport.aspx platform as MT, but the precinct figures are only in the
    per-county exports (one link per county on the page, each a __doPostBack target) →
    raw/direct/SD/<County>.xlsx. The page is fetched afresh for every county (its hidden
    __VIEWSTATE / __EVENTVALIDATION fields go back with the postback)."""
    import html, http.cookiejar, re, urllib.parse

    def page_form(opener):
        page = opener.open(urllib.request.Request(s["url"], headers=UA), timeout=120).read().decode("utf-8", "replace")
        form = {}
        for tag in re.findall(r"<input[^>]*type=\"hidden\"[^>]*>", page):
            n, v = re.search(r'name="([^"]*)"', tag), re.search(r'value="([^"]*)"', tag)
            if n:
                form[n.group(1)] = html.unescape(v.group(1)) if v else ""
        return page, form

    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    page, _ = page_form(opener)
    targets = [(t, html.unescape(name).strip()) for t, name in re.findall(r"__doPostBack\(&#39;(ctl00\$MainContent\$ctl\d+)&#39;,&#39;&#39;\)\">([^<]+)<", page)]
    if len(targets) < 60:
        raise RuntimeError(f"{s['state']}: expected one export link per county, found {len(targets)}")
    dest = RAW / "direct" / s["state"]
    dest.mkdir(parents=True, exist_ok=True)
    size = 0
    for target, county in targets:
        for attempt in range(4):   # Nebraska's site now and then answers a postback with the page instead of the workbook
            _, form = page_form(opener)
            data = urllib.parse.urlencode({**form, "__EVENTTARGET": target, "__EVENTARGUMENT": ""}).encode()
            body = opener.open(urllib.request.Request(s["url"], data=data, headers=UA), timeout=300).read()
            if body.startswith(b"PK"):
                break
            time.sleep(2 * (attempt + 1))
        else:
            raise RuntimeError(f"{s['state']} {county} export did not return a workbook")
        (dest / f"{county}.xlsx").write_bytes(body)
        size += len(body)
    stamp(manifest, f"direct/{s['state']}", s["url"], size)
    print(f"  {s['state']} {s['source']}: {len(targets)} counties, {size:,} bytes")


def fetch_results_export(s, manifest):
    import html, http.cookiejar, re, urllib.parse
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    page = opener.open(urllib.request.Request(s["url"], headers=UA), timeout=120).read().decode("utf-8", "replace")
    form = {k: html.unescape(v) for k, v in re.findall(r'<input[^>]+name="([^"]+)"[^>]*value="([^"]*)"', page)}
    for target in EXPORT_TARGETS[s["state"]]:
        data = urllib.parse.urlencode({**form, "__EVENTTARGET": f"ctl00$MainContent${target}", "__EVENTARGUMENT": ""}).encode()
        body = opener.open(urllib.request.Request(s["url"], data=data, headers=UA), timeout=120).read()
        if not body.startswith(b"PK"):
            raise RuntimeError(f"{s['state']} {target} export did not return a workbook")
        path = RAW / "direct" / f"{s['state']}-{target}.xlsx"
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(body)
        stamp(manifest, f"direct/{s['state']}", s["url"], len(body))
        print(f"  {s['state']} {s['source']} {target}: {len(body):,} bytes")


# Clarity recount elections whose counts replace the general's for the contests they hold.
CLARITY_RECOUNTS = {"SC": ["https://www.enr-scvotes.org/SC/127592"]}   # Statewide General Election Recount


def _clarity_election(base, dest):
    """One Clarity/Scytl ENR election: its electionsettings.json lists each county's own
    sub-election ("Name|id|version|updated|..."); each county's reports/detailxml.zip holds every
    contest by precinct. The state-level detailxml.zip (by county) is kept as a cross-check."""
    base = base.rstrip("/")                           # e.g. https://www.enr-scvotes.org/SC/127300
    root = base.rsplit("/", 1)[0]                     # https://www.enr-scvotes.org/SC
    ver = get(f"{base}/current_ver.txt").decode().strip()
    settings = json.loads(get(f"{base}/{ver}/json/en/electionsettings.json"))
    counties = settings["settings"]["electiondetails"]["participatingcounties"]
    dest.mkdir(parents=True, exist_ok=True)
    try:
        (dest / "_state.zip").write_bytes(get(f"{base}/{ver}/reports/detailxml.zip", tries=1))
    except Exception:  # noqa: BLE001  Iowa's state election publishes detailtxt.zip only
        pass
    size = 0
    for entry in counties:
        name, cid = entry.split("|")[:2]
        slug = f"{root}/{name.replace(' ', '_')}/{cid}"
        body = get(f"{slug}/{get(f'{slug}/current_ver.txt').decode().strip()}/reports/detailxml.zip")
        if not body.startswith(b"PK"):
            raise RuntimeError(f"{base} {name}: detailxml.zip is not a zip")
        (dest / f"{name}.zip").write_bytes(body)
        size += len(body)
    return len(counties), size, ver


def fetch_clarity(s, manifest):
    """SC: the general election into raw/direct/SC/, each recount into raw/direct/SC/recount-<id>/."""
    dest = RAW / "direct" / s["state"]
    n, size, ver = _clarity_election(s["url"], dest)
    print(f"  {s['state']} {s['source']}: {n} counties, {size:,} bytes (state version {ver})")
    for url in CLARITY_RECOUNTS.get(s["state"], []):
        rn, rsize, rver = _clarity_election(url, dest / f"recount-{url.rstrip('/').rsplit('/', 1)[1]}")
        size += rsize
        print(f"  {s['state']} recount {url}: {rn} counties, {rsize:,} bytes (version {rver})")
    stamp(manifest, f"direct/{s['state']}", s["url"], size)


# Maine posts one workbook per office (maine.gov/sos/elections-voting/election-results-data); saved under the adapter's names.
ME_BASE = "https://www.maine.gov/sos/sites/maine.gov.sos/files/inline-files/"
ME_WORKBOOKS = {"US Senate.xlsx": "US%20Senate%20-%20FINAL.xlsx", "Governor.xlsx": "Governor%20-%20FINAL.xlsx", "CD1.xlsx": "Rep%20to%20Congress%20District%201%20-%20FINAL.xlsx",
                "CD2.xlsx": "Rep%20to%20Congress%20District%202.xlsx", "State Senate.xlsx": "State%20Senate%20-%20FINAL.xlsx",
                "State House.xlsx": "Representative%20to%20the%20Legislature%20-%20FINAL.xlsx"}


def fetch_me(s, manifest):
    dest = RAW / "direct" / "ME"
    dest.mkdir(parents=True, exist_ok=True)
    size = 0
    for name, remote in ME_WORKBOOKS.items():
        body = get(ME_BASE + remote)
        if not body.startswith(b"PK"):
            raise RuntimeError(f"ME {remote}: not a workbook")
        (dest / name).write_bytes(body)
        size += len(body)
    print(f"  ME {s['source']}: {len(ME_WORKBOOKS)} workbooks, {size:,} bytes")
    stamp(manifest, "direct/ME", s["url"], size)


# Kansas posts one precinct-level workbook per office (sos.ks.gov/elections/election-results.html). The Kansas House
# workbook was not up on Dec 13; it is taken when it appears.
KS_BASE = "https://sos.ks.gov/elections/26elec/2026-General-Election-{}-Precinct-Level-Results.xlsx"
KS_TOTALS = "https://sos.ks.gov/elections/26elec/2026-General-Election-Official-Vote-Totals.pdf"
KS_WORKBOOKS = {"senate.xlsx": ("United-States-Senate", True), "house.xlsx": ("United-States-House-of-Representatives", True), "governor.xlsx": ("Governor", True),
                "state_house.xlsx": ("Kansas-House-of-Representatives", False),
                # posted by 2026-12-31: the Kansas House, and the Kansas Senate's two specials (24, 25)
                "state_senate.xlsx": ("Kansas-Senate", False),
                # the statewide offices' workbooks: not read by the results build, read by scripts/statewide/extract_2026_county.py
                "attorney_general.xlsx": ("Attorney-General", False), "secretary_of_state.xlsx": ("Secretary-of-State", False),
                "state_treasurer.xlsx": ("State-Treasurer", False), "commissioner_of_insurance.xlsx": ("Commissioner-of-Insurance", False)}


def fetch_ks(s, manifest):
    dest = RAW / "direct" / "KS"
    dest.mkdir(parents=True, exist_ok=True)
    size, n = 0, 0
    for name, (remote, required) in KS_WORKBOOKS.items():
        body = get(KS_BASE.format(remote))
        if not body.startswith(b"PK"):          # a missing file answers 200 with the site's "Page Not Found"
            if required:
                raise RuntimeError(f"KS {remote}: not a workbook")
            continue
        (dest / name).write_bytes(body)
        size += len(body)
        n += 1
    # The certified Official Vote Totals (all offices, toplines): the Kansas House and the two Senate specials
    # had no precinct workbook on 2026-12-19 (both posted by 2026-12-31); ks_sos reads the candidates of
    # districts that lie wholly in one of the four large counties from this, and totals where no workbook is held.
    body = get(KS_TOTALS)
    if body.startswith(b"%PDF"):
        (dest / "official-vote-totals.pdf").write_bytes(body)
        size += len(body)
        n += 1
    print(f"  KS {s['source']}: {n} files, {size:,} bytes")
    stamp(manifest, "direct/KS", s["url"], size)


# Illinois: the State Board of Elections' Official Canvass (one PDF, every office by county), listed on
# elections.il.gov/electionoperations/DownloadVoteTotals.aspx under 2026. The link on that page is a long
# token; if it stops answering with a PDF, download "Official Canvass, General Election" from that page by
# hand and put the new link here.
IL_CANVASS = "https://elections.il.gov/NewDocDisplay.aspx?khDtbt6dhc8zLboSZnz8zqVh5SQVox7uAOAe2nieWDAlNyd4%2btjArHsz9xVXIJ4p6Y57u3FvWw0%2bgnNWdT3uKyV44EJPSNKJqSNPoTMrt%2fmA2Vga9kq1ZX6%2f0lBROK1DmIXy%2fEucNyYjTbaS2ofZiBEhPRKGewj1qJ7T5mQAOCftDubZIY0zoXc0e8l6lUVf8h5cnHXMTiS0sU7TzKi9ncnxSBEMuu3x"


def fetch_il(s, manifest):
    dest = RAW / "direct" / "IL" / "official-canvass.pdf"
    dest.parent.mkdir(parents=True, exist_ok=True)
    body = get(IL_CANVASS)
    if not body.startswith(b"%PDF"):
        raise RuntimeError("IL canvass: the link did not answer with a PDF (see IL_CANVASS)")
    dest.write_bytes(body)
    print(f"  IL {s['source']}: official canvass, {dest.stat().st_size:,} bytes")
    stamp(manifest, "direct/IL", s["url"], dest.stat().st_size)


KY_CERTIFICATION = "https://elect.ky.gov/results/2020-2029/Documents/2026%20General%20Certification%20of%20Vote%20Totals%20Final.pdf"


def fetch_ky(s, manifest):
    """Kentucky's certification of vote totals, one PDF. elect.ky.gov sometimes refuses automated
    requests (403): then download the file by hand to raw/direct/KY/certification.pdf and run again;
    a file already there is kept."""
    dest = RAW / "direct" / "KY" / "certification.pdf"
    dest.parent.mkdir(parents=True, exist_ok=True)
    try:
        body = get(KY_CERTIFICATION, tries=1)
    except Exception as e:  # noqa: BLE001
        if not dest.exists():
            raise RuntimeError(f"KY certification: {e}; download {KY_CERTIFICATION} by hand to {dest}")
        print(f"  KY {s['source']}: the site refused ({e}); keeping the file on hand, {dest.stat().st_size:,} bytes")
        return
    if not body.startswith(b"%PDF"):
        raise RuntimeError("KY certification: the link did not answer with a PDF (see KY_CERTIFICATION)")
    dest.write_bytes(body)
    print(f"  KY {s['source']}: certification of vote totals, {dest.stat().st_size:,} bytes")
    stamp(manifest, "direct/KY", s["url"], dest.stat().st_size)


STATEWIDE_OFFICE = re.compile(r"attorney general|secretary of state|treasurer|auditor|commissioner of public lands|lieutenant governor", re.I)


def fetch_nm(s, manifest):
    """New Mexico (electionresults.sos.nm.gov, ASP.NET): each contest's "Export > Precinct Level" button is
    a postback that returns one workbook, a sheet per county. The session cookie from the first GET must
    ride along, or the POST lands on the error page. The legislative page opens on districts 1-25;
    its "All Districts" button is another postback. One workbook per contest: raw/direct/NM/<race id>.xlsx."""
    import html as htmllib
    import http.cookiejar
    import urllib.parse
    from common import classify
    base = s["url"].rstrip("/") + "/"
    op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))

    def call(url, data=None):
        req = urllib.request.Request(url, data=urllib.parse.urlencode(data).encode() if data else None, headers=UA)
        with op.open(req, timeout=180) as r:
            return r.read()

    def form(page, **extra):
        f = {m.group(1): htmllib.unescape(m.group(2)) for m in re.finditer(r'<input[^>]*type="hidden"[^>]*name="([^"]+)"[^>]*value="([^"]*)"', page)}
        return {**f, "ctl00$txtQuickSearch": "", "ctl00$txtQuickSearchSide": "", **extra}

    dest = RAW / "direct" / "NM"
    dest.mkdir(parents=True, exist_ok=True)
    for stale in dest.glob("*.xlsx"):
        stale.unlink()
    n = size = 0
    for kind in ("FED", "SW", "LGX"):
        url = f"{base}resultsSW.aspx?type={kind}&map=CTY"
        page = call(url).decode("utf-8", "replace")
        if kind == "LGX":
            page = call(url, form(page, **{"ctl00$MainContent$btnHouse4": "All Districts"})).decode("utf-8", "replace")
        (dest / f"_{kind}.csv").write_bytes(call(f"{base}resultsCSV.aspx?text=All&type={kind}&map=CTY"))   # statewide totals, with parties
        blocks = re.findall(r'<h1>([^<]+)</h1>(?:(?!<h1>).)*?name="(ctl00\$MainContent\$rptRace\$ctl\d+\$PrecinctExport)"[^>]*raceid="(\d+)"', page, flags=re.S)
        for title, button, rid in blocks:
            # the statewide offices' workbooks are not read by the results build: scripts/statewide/extract_2026_county.py reads them
            if not classify(htmllib.unescape(title)) and not (kind == "SW" and STATEWIDE_OFFICE.search(htmllib.unescape(title))):
                continue
            body = call(url, form(page, __EVENTTARGET=button, __EVENTARGUMENT=""))
            if not body.startswith(b"PK"):
                raise RuntimeError(f"NM {title}: precinct export is not a workbook")
            (dest / f"{rid}.xlsx").write_bytes(body)
            n += 1
            size += len(body)
            time.sleep(0.3)
    print(f"  NM {s['source']}: {n} contest workbooks, {size:,} bytes")
    stamp(manifest, "direct/NM", s["url"], size)


def fetch_ri(s, manifest):
    """Rhode Island Board of Elections (electionresults.ri.gov, results/public/api): the state election's
    ballot-items give statewide totals; each of the 39 cities and towns has its own election whose
    ballot-item detail breaks a contest down by precinct. The detail payloads are large (0.5 MB each,
    mostly page furniture), so only the contest, options and precinct counts are kept:
    raw/direct/RI.json = {"asOf", "official", "state": [...], "towns": {slug: {"name", "items": [...]}}}."""
    from common import classify
    api = "https://electionresults.ri.gov/results/public/api/elections"
    eid = s["url"].rstrip("/").rsplit("/", 1)[1]
    text = lambda v: (v[0]["text"] if isinstance(v, list) and v else v or "").strip()
    js = lambda url: json.loads(get(url).decode("utf-8-sig"))
    opts = lambda os: [{"name": text(o["name"]), "party": (o.get("party") or {}).get("abbreviation") or "", "votes": o.get("voteCount") or 0} for o in os or []]
    head = js(f"{api}/rhodeisland/{eid}")
    top = js(f"{api}/rhodeisland/{eid}/data")
    out = {"asOf": head.get("asOf"), "official": head.get("isOfficialResults"), "state": [], "towns": {}}
    for it in js(f"{api}/rhodeisland/{eid}/ballot-items")["data"]:
        if classify(text(it["name"])) or STATEWIDE_OFFICE.search(text(it["name"])):   # statewide offices: for scripts/statewide/extract_2026_county.py
            out["state"].append({"name": text(it["name"]), "options": opts((it.get("summaryResults") or {}).get("ballotOptions"))})
    for loc in top["jurisdiction"]["childLocalities"]:
        slug = loc["shortName"]
        items = []
        for it in js(f"{api}/{slug}/{eid}/ballot-items")["data"]:
            if not classify(text(it["name"])) and not STATEWIDE_OFFICE.search(text(it["name"])):
                continue
            b = js(f"{api}/{slug}/{eid}/data/ballot-item/{it['id']}")["ballotItemWithBreakdown"]
            items.append({"name": text(b["name"]), "precincts": [
                {"name": text(r["precinct"]["name"]), "virtual": bool(r["precinct"].get("isVirtual")), "options": opts(r["ballotOptions"])}
                for r in b.get("breakdownResults") or [] if r.get("precinct")]})
        out["towns"][slug] = {"name": text(loc["name"]), "items": items}
        print(f"    RI {text(loc['name'])}: {len(items)} contests", flush=True)
    body = json.dumps(out, separators=(",", ":")).encode()
    (RAW / "direct" / "RI.json").write_bytes(body)
    print(f"  RI {s['source']}: {len(out['towns'])} cities and towns, {len(body):,} bytes kept (official: {out['official']}, as of {out['asOf']})")
    stamp(manifest, "direct/RI", s["url"], len(body))


def fetch_wa_king(manifest):
    """King County Elections' final precinct report: the state export carries King's precincts with no
    votes in them. The county's results page links the CSV (the link carries a revision stamp, so it is
    read off the page): raw/direct/WA_king.csv. Left alone when the page has no final report."""
    url = "https://kingcounty.gov/en/dept/elections/results/2026/november-general"
    m = re.search(r'href="([^"]*final-results-report\.csv[^"]*)"', get(url).decode("utf-8", "replace"))
    if not m:
        print("  WA King County: no final results report linked", file=sys.stderr)
        return
    body = get(html.unescape(m.group(1)))
    (RAW / "direct" / "WA_king.csv").write_bytes(body)
    print(f"  WA King County Elections final precinct report: {len(body):,} bytes")
    stamp(manifest, "direct/WA_king", url, len(body))


def fetch_ma(s, manifest):
    """Massachusetts Secretary of the Commonwealth election statistics (electionstats.state.ma.us): the
    search page lists every contest of the general with an id; /elections/download/<id>/precincts_include:1/
    is that contest's CSV by city or town, ward and precinct. Kept: the regular general's U.S. Senate,
    governor, U.S. House, State Senate and State Representative contests, raw/direct/MA/<id>.csv, and
    index.json = {id: [office, district]}. Same-day specials are separate contests and are left out."""
    base = s["url"].rstrip("/")
    page = get(f"{base}/elections/search/year_from:2026/year_to:2026/stage:General").decode("utf-8", "replace")
    rows = re.findall(r'<tr id="election-id-(\d+)" class="election_item[^"]*">\s*<td[^>]*>(\d+)</td>\s*<td[^>]*>(.*?)</td>\s*<td[^>]*>(.*?)</td>\s*<td[^>]*>(.*?)</td>', page, re.S)
    want = {"U.S. Senate", "Governor", "U.S. House", "State Senate", "State Representative"}
    out = RAW / "direct" / "MA"
    out.mkdir(parents=True, exist_ok=True)
    index, size = {}, 0
    for eid, year, office, district, stage in rows:
        office, district, stage = (html.unescape(x).strip() for x in (office, district, stage))
        if year != "2026" or office not in want or stage != "General Election":
            continue
        body = get(f"{base}/elections/download/{eid}/precincts_include:1/")
        (out / f"{eid}.csv").write_bytes(body)
        index[eid] = [office, district]
        size += len(body)
        time.sleep(0.3)
    (out / "index.json").write_text(json.dumps(index, indent=0))
    print(f"  MA {s['source']}: {len(index)} contests, {size:,} bytes")
    stamp(manifest, "direct/MA", s["url"], size)


def fetch_ct(s, manifest):
    """Connecticut Secretary of the State (ctemspublic.tgstg.net): the page shows town totals; its report
    download (POST Default.aspx/GetDownloadValues with the towns, polling places and offices wanted, then
    GET Default.aspx in the same session) returns a CSV by polling place. Two reports, every town and
    polling place in each: the governor, the congressional, the state senate and the assembly districts.
    Lookupdata.json (towns, counties, polling place numbers) is kept beside them: raw/direct/CT/."""
    import http.cookiejar
    base = s["url"].rstrip("/") + "/"
    op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    call = lambda url, data=None, hdr=None: op.open(urllib.request.Request(url, data=data, headers={**UA, **(hdr or {})}), timeout=600).read()
    call(base)
    eid = next(e["ID"] for e in json.loads(call(base + "ng-app/data/Elections.json").decode("utf-8-sig")) if e["Name"].startswith("11/03/2026"))
    ver = json.loads(call(f"{base}ng-app/data/election/{eid}/Version.json").decode("utf-8-sig"))["Version"]
    lookup_raw = call(f"{base}ng-app/data/election/{eid}/{ver}/Lookupdata.json")
    look = json.loads(lookup_raw.decode("utf-8-sig"))
    offices = [list(o.values())[0] for o in look["officeList"]]
    join = lambda xs: "".join(f"{x}(" for x in xs)
    towns = list(look["townIds"])
    form = {"townID": join(towns), "fileType": "csv", "Congressional": "", "Senatorial": "", "Assembly": "", "Probational": "",
            "pollingplaces": join(p for t in towns for p in look["townPollingPlaces"][t]), "stateOffice": "", "electionID": eid, "electionName": look["election"]["NM"]}
    dist = lambda ot: join(sorted({o["D"] for o in offices if o["OT"] == ot}, key=int))
    wanted = {"governor.csv": {"stateOffice": join(o["ID"] for o in offices if o["OT"] == "SW" and o["NM"].lower().startswith("governor"))},
              # one chamber per report: asked for together, a polling place comes back once per matching combination
              "congress.csv": {"Congressional": dist("C")}, "senate.csv": {"Senatorial": dist("S")}, "assembly.csv": {"Assembly": dist("A")}}
    dest = RAW / "direct" / "CT"
    dest.mkdir(parents=True, exist_ok=True)
    # Every report is read before anything on disk changes: a failed download must not cost the last good
    # copy (on 2026-12-13 the site returned only the header line, and the earlier files had been cleared first).
    size, bodies = 0, {}
    for name, extra in wanted.items():
        call(base + "Default.aspx/GetDownloadValues", json.dumps({**form, **extra}).encode(), {"Content-Type": "application/json; charset=utf-8"})
        body = call(base + "Default.aspx")
        if not body.lstrip(b"\xef\xbb\xbf").startswith(b"Candidate Name") or body.count(b"\n") < 100:
            raise RuntimeError(f"CT {name}: report download did not return the CSV")
        bodies[name] = body
    for stale in dest.glob("*.csv"):
        stale.unlink()
    (dest / "Lookupdata.json").write_bytes(lookup_raw)
    for name, body in bodies.items():
        (dest / name).write_bytes(body)
        size += len(body)
    print(f"  CT {s['source']}: {len(wanted)} reports, {size:,} bytes (data version {ver})")
    stamp(manifest, "direct/CT", s["url"], size)


def fetch_totalresults(s, manifest):
    """Arkansas and North Dakota: the url is "<api base>?cId=<state>&electionID=<id>". Election info, the contest
    list, and one results file per contest type → raw/direct/{ST}/. Stops if the service does not say official."""
    from adapters_direct import TOTALRESULTS_TYPES
    base, query = s["url"].split("?", 1)
    dest = RAW / "direct" / s["state"]
    dest.mkdir(parents=True, exist_ok=True)
    calls = [("info.json", f"{base}/Election/GetElectionInfo?{query}"), ("list.json", f"{base}/Contest/GetContestSearchList?{query}")]
    calls += [(f"results_{k.replace(' ', '_')}.json", f"{base}/Contest/GetContestResults?{query}&contestType={urllib.parse.quote(k)}") for k in TOTALRESULTS_TYPES[s["state"]]]
    size, got = 0, {}
    for name, url in calls:
        body = get(url)
        if not json.loads(body).get("isOfficial"):
            raise RuntimeError(f"{s['state']}: {name} is not marked official")
        got[name] = body
        size += len(body)
    for name, body in got.items():      # written only after every call answered
        (dest / name).write_bytes(body)
    stamp(manifest, f"direct/{s['state']}", s["url"], size)
    print(f"  {s['state']} {s['source']}: {len(got)} files, {size:,} bytes")


PA_OFFICES = (3, 11, 12, 13)   # governor, U.S. House, state senate, state house


def fetch_pa(s, manifest):
    """Pennsylvania: the results site's own county report, one POST per office → raw/direct/PA/office_{id}.csv.
    (The site's front page refuses scripts; its data address answers. Used on the user's instruction, 2026-12-26.)"""
    dest = RAW / "direct" / "PA"
    dest.mkdir(parents=True, exist_ok=True)
    size, got = 0, {}
    for oid in PA_OFFICES:
        req = urllib.request.Request(s["url"], data=json.dumps({"ElectionID": 117, "ElectionsubType": "G", "OfficeIds": [oid], "ExportType": "C", "ReportType": "C"}).encode(),
                                     headers={**UA, "Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=120) as r:
            body = r.read()
        if b"County Name" not in body[:200]:
            raise RuntimeError(f"PA: office {oid} did not return the county report")
        got[oid] = body
        size += len(body)
        time.sleep(1)
    for oid, body in got.items():
        (dest / f"office_{oid}.csv").write_bytes(body)
    stamp(manifest, "direct/PA", s["url"], size)
    print(f"  PA {s['source']}: {len(got)} offices, {size:,} bytes")


def fetch_la(s, manifest):
    """Louisiana: the race list of the 3 November election, then each federal and legislative race by parish →
    raw/direct/LA/races.json and parish_{race}.csv. The url is the portal's Data address ending "blob="."""
    dest = RAW / "direct" / "LA"
    dest.mkdir(parents=True, exist_ok=True)
    races = get(s["url"] + "20261103/RacesCandidates_Multiparish.htm")
    got, size = {"races.json": races}, len(races)
    for race in json.loads(races)["Races"]["Race"]:
        if race["GeneralTitle"] in ("U.S. Senator", "U.S. Representative", "State Senator", "State Representative"):
            body = get(s["url"] + f"20261103/csv/ByParish_{race['ID']}.csv")
            if not body.lstrip(b"\xef\xbb\xbf").startswith(b"Office,Parish"):
                raise RuntimeError(f"LA: race {race['ID']} did not return the parish file")
            got[f"parish_{race['ID']}.csv"] = body
            size += len(body)
    for name, body in got.items():
        (dest / name).write_bytes(body)
    stamp(manifest, "direct/LA", s["url"], size)
    print(f"  LA {s['source']}: {len(got) - 1} races, {size:,} bytes")


def fetch_nj(s, manifest):
    """New Jersey: the Division of Elections' two "Official List" documents (U.S. Senate by county, U.S. House by
    district and county) → raw/direct/NJ/us-senate.pdf, us-house.pdf. The url is the folder of the year's
    result documents."""
    dest = RAW / "direct" / "NJ"
    dest.mkdir(parents=True, exist_ok=True)
    size = 0
    for name in ("us-senate", "us-house"):
        body = get(s["url"].rstrip("/") + f"/2026-official-general-results-{name}.pdf")
        if not body.startswith(b"%PDF"):
            raise RuntimeError(f"NJ: {name} did not return a PDF")
        (dest / f"{name}.pdf").write_bytes(body)
        size += len(body)
    stamp(manifest, "direct/NJ", s["url"], size)
    print(f"  NJ {s['source']}: 2 documents, {size:,} bytes")


def fetch_va(s, manifest):
    """Virginia: the election's JSON names the "Election Results" report's file; the file sits on the site's CDN
    under the jurisdiction's id. One CSV, every contest by locality and precinct → raw/direct/VA.csv."""
    info = json.loads(get(s["url"]))
    blob = next(r["blobName"] for c in info["publicReportCategories"] for r in c["reports"] if r["reportName"] == "Election Results")
    url = f"https://enr.elections.virginia.gov/cdn/results/{info['jurisdictionId']}/{urllib.parse.quote(blob)}"
    body = get(url)
    if b"CandidateId" not in body[:20]:
        raise RuntimeError("VA: the results report is not the expected CSV")
    path = RAW / "direct" / "VA.csv"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(body)
    stamp(manifest, "direct/VA", url, len(body))
    print(f"  VA {s['source']}: {len(body):,} bytes (official: {info.get('isOfficialResults')}, as of {info.get('asOf')})")


def fetch_direct(manifest, only=None):
    for s in sources():
        if s["kind"] != "direct" or (only and s["state"] not in only):
            continue
        if s["adapter"] == "results_export":
            fetch_results_export(s, manifest)
            continue
        if s["adapter"] == "results_export_counties":
            fetch_results_export_counties(s, manifest)
            continue
        if s["adapter"] == "clarity":
            fetch_clarity(s, manifest)
            continue
        if s["adapter"] == "ks_sos":
            fetch_ks(s, manifest)
            continue
        if s["adapter"] == "il_sbe":
            fetch_il(s, manifest)
            continue
        if s["adapter"] == "ky_sbe":
            fetch_ky(s, manifest)
            continue
        if s["adapter"] == "nm_sos":
            fetch_nm(s, manifest)
            continue
        if s["adapter"] == "ri_boe":
            fetch_ri(s, manifest)
            continue
        if s["adapter"] == "ct_sots":
            fetch_ct(s, manifest)
            continue
        if s["adapter"] == "me_sos":
            fetch_me(s, manifest)
            continue
        if s["adapter"] == "nj_doe":
            fetch_nj(s, manifest)
            continue
        if s["adapter"] == "la_sos":
            fetch_la(s, manifest)
            continue
        if s["adapter"] == "totalresults":
            fetch_totalresults(s, manifest)
            continue
        if s["adapter"] == "pa_dos":
            fetch_pa(s, manifest)
            continue
        if s["adapter"] == "va_elect":
            fetch_va(s, manifest)
            continue
        if s["adapter"] == "ma_sec":
            fetch_ma(s, manifest)
            continue
        if s["state"] == "WA":
            fetch_wa_king(manifest)
        body = get(s["url"])
        path = RAW / "direct" / f"{s['state']}.{EXT[s['adapter']]}"
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(body)
        stamp(manifest, f"direct/{s['state']}", s["url"], len(body))
        print(f"  {s['state']} {s['source']}: {len(body):,} bytes")


def main(args):
    RAW.mkdir(parents=True, exist_ok=True)
    mpath = RAW / "manifest.json"
    manifest = json.loads(mpath.read_text()) if mpath.exists() else {}
    states = [a for a in args if a.upper() in STATES and len(a) == 2]
    try:
        if not args or "civicapi" in args:
            fetch_civicapi(manifest)
        if not args or "direct" in args or states:
            fetch_direct(manifest, {s.upper() for s in states} or None)
    finally:
        mpath.write_text(json.dumps(manifest, indent=1, sort_keys=True))


if __name__ == "__main__":
    main(sys.argv[1:])
