"""Precinct results of the 3 November 2026 general from county sub-sites of the Clarity results host
(results.enr.clarityelections.com), for states whose own office posts no precinct file.

    python3 scripts/results_2026/fetch_clarity_precincts.py CO     # the Secretary of State's results site: all 64 counties
    python3 scripts/results_2026/fetch_clarity_precincts.py NJ     # the 15 county clerks on the host

Writes data-entry/results-2026/raw/direct/{ST}/precincts/{County}/ALL.json (votes by precinct and contest),
summary.json (contest, candidate and party names, county totals), electionsettings.json (the site's own flags:
official or not, last update) and version.txt. A file already on disk is not fetched again.

The host answers a challenge (HTTP 202, header x-amzn-waf-action) after a burst of requests. This script sends
one request at a time with a pause of PAUSE seconds and stops at the first challenge or error: it never
retries past one. Run it again later to pick up where it stopped."""
import gzip
import json
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data-entry" / "results-2026" / "raw" / "direct"
HOST = "https://results.enr.clarityelections.com"
PAUSE = 12
# Colorado: the state's election on the host; its settings list every county's own election id.
CO_STATE = 127407
# New Jersey: each clerk's election id, from the Division of Elections' list of county results pages
# (nj.gov/state/elections/election-night-results.shtml), read 2026-12-27.
NJ = {"Atlantic": 127487, "Burlington": 127582, "Cape_May": 127585, "Essex": 127486, "Hudson": 127495, "Mercer": 127554, "Ocean": 127556,
      "Union": 127567, "Cumberland": 127562, "Gloucester": 127298, "Middlesex": 127580, "Monmouth": 127586, "Morris": 127576,
      "Passaic": 127401, "Somerset": 127569}
# Pennsylvania, Texas, Illinois: county election offices on the same host, ids from each county's own results
# link (survey of 2026-12-27). A county's electionsettings.json names the election: check it before reading.
OTHER = {
    "PA": {"Delaware": 127482, "York": 127397, "Luzerne": 127566, "Beaver": 127285},
    "TX": {"Dallas": 127396, "Tarrant": 127297, "Travis": 127492, "Denton": 127398, "Fort_Bend": 127480, "Williamson": 127488, "El_Paso": 127348,
           "Hidalgo": 127350, "Galveston": 127478, "Bell": 127475, "Kaufman": 127485, "Rockwall": 127294, "Midland": 127299},
    "IL": {"Lake": 127289, "McHenry": 127286, "Madison": 127555, "Sangamon": 127490, "Will": 127394, "McLean": 127349, "Bloomington": 127392,
           "Kankakee": 127494, "DuPage": 127290, "Winnebago": 127560, "Rockford": 127559, "Macoupin": 127399},
    # Michigan: ids from each clerk's own results link (survey of 2026-12-28).
    "MI": {"Oakland": 127284, "Macomb": 127293, "Genesee": 127354, "Eaton": 127553, "Grand_Traverse": 127587, "Cass": 127578, "Emmet": 127403},
}
# A county whose site is not under {HOST}/{ST}/{County}: DuPage serves the same files from its own domain; Winnebago
# County and the Rockford board share the host's "WRC" segment (links on each office's own results page, 2026-12-27).
BASE = {("IL", "DuPage"): "https://www.dupageresults.gov/IL/DuPage", ("IL", "Winnebago"): f"{HOST}/WRC/Winnebago", ("IL", "Rockford"): f"{HOST}/WRC/Rockford"}
last = [0.0]


class Stop(Exception):
    pass


def get(url: str) -> bytes:
    wait = PAUSE - (time.time() - last[0])
    if wait > 0:
        time.sleep(wait)
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (results archive; one request at a time)"})
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            body, status, waf = r.read(), r.status, r.headers.get("x-amzn-waf-action")
    except urllib.error.HTTPError as e:
        raise Stop(f"HTTP {e.code} for {url}")
    finally:
        last[0] = time.time()
    if body[:2] == b"\x1f\x8b":  # the host sends its JSON files gzipped whatever the request asks for
        body = gzip.decompress(body)
    if status != 200 or waf or not body:
        raise Stop(f"status {status}, waf {waf}, {len(body)} bytes for {url}")
    return body


def county(st: str, name: str, eid: int, ver: str | None) -> None:
    dest = RAW / st / "precincts" / name
    if all((dest / f).exists() for f in ("ALL.json", "summary.json", "electionsettings.json", "version.txt")):
        return
    dest.mkdir(parents=True, exist_ok=True)
    base = f"{BASE.get((st, name), f'{HOST}/{st}/{name}')}/{eid}"
    ver = ver or get(f"{base}/current_ver.txt").decode().strip()
    for f, path in (("ALL.json", "json/ALL.json"), ("summary.json", "json/en/summary.json"), ("electionsettings.json", "json/en/electionsettings.json")):
        if not (dest / f).exists():
            body = get(f"{base}/{ver}/{path}")
            json.loads(body)  # a page that is not JSON is not kept
            (dest / f).write_bytes(body)
    (dest / "version.txt").write_text(f"{eid} {ver}\n")
    print(st, name, eid, ver, (dest / "ALL.json").stat().st_size, flush=True)


def main() -> None:
    st = sys.argv[1].upper()
    try:
        if st == "CO":
            top = RAW / st / "precincts" / "_state.json"
            if not top.exists():
                top.parent.mkdir(parents=True, exist_ok=True)
                ver = get(f"{HOST}/CO/{CO_STATE}/current_ver.txt").decode().strip()
                top.write_bytes(get(f"{HOST}/CO/{CO_STATE}/{ver}/json/en/electionsettings.json"))
            for line in json.loads(top.read_text())["settings"]["electiondetails"]["participatingcounties"]:
                name, eid, ver = line.split("|")[:3]
                county(st, name, int(eid), ver)
        elif st == "NJ":
            for name, eid in NJ.items():
                county(st, name, eid, None)
        elif st in OTHER:
            for name, eid in OTHER[st].items():
                county(st, name, eid, None)
        else:
            sys.exit("CO, NJ, PA, TX, IL or MI")
    except Stop as e:
        sys.exit(f"STOPPED: {e}")
    print("done", flush=True)


if __name__ == "__main__":
    main()
