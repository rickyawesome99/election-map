#!/usr/bin/env python3
"""Certified counts for the Senate, governor and House snapshot (data-entry/results_2026_seats.csv).

civicAPI stopped updating on 2026-11-28, before most states certified. On 2026-12-13 its federal and
governor counts were 1.13 million votes short of the certified ones (New York 3.9%, Ohio 1.8%). This
writes data-entry/results_2026_certified.json, which scripts/build-results-snapshot.ts lays over the
feed's payloads:

  official  a state whose own file we read (data-entry/results-2026/, source_kind = direct): its
            candidates and counties replace the feed's.
  ap        every other state: The Associated Press's count from the NYT results pages (AP carries the
            certified counts; in the states we read direct it matched the state file to the vote in
            AL, CT, MA, MD, NM, SC, UT and WY). AP's named candidates replace the feed's, and its
            write-in total replaces the feed's write-ins when AP has one; anything else the feed has
            (write-ins AP leaves at 0, minor candidates AP omits) is kept.

Every race with a source is written; where the count equals the feed's, laying it over changes
nothing. Counties are included when they add up to the race, per candidate; otherwise (Alaska, which
AP reports by state house district) the feed's county rows stay.

    python3 scripts/results_2026/fetch.py && python3 scripts/results_2026/build.py   # official files first
    python3 scripts/build-results-certified.py
    npm run results-snapshot

PREFER_AP names races where AP is taken over the state file, each with its reason.
"""
import csv, json, re, sys, time, unicodedata, urllib.request
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

ENTRY = Path(__file__).resolve().parent.parent / "data-entry"
OUT = ENTRY / "results_2026_certified.json"
BASE = "https://static01.nyt.com/elections-assets/pages/data/2026-11-03/results-{}.json"
UA = {"User-Agent": "Mozilla/5.0"}
STATE_SLUG = {"AL":"alabama","AK":"alaska","AZ":"arizona","AR":"arkansas","CA":"california","CO":"colorado","CT":"connecticut","DE":"delaware","FL":"florida","GA":"georgia","HI":"hawaii","ID":"idaho","IL":"illinois","IN":"indiana","IA":"iowa","KS":"kansas","KY":"kentucky","LA":"louisiana","ME":"maine","MD":"maryland","MA":"massachusetts","MI":"michigan","MN":"minnesota","MS":"mississippi","MO":"missouri","MT":"montana","NE":"nebraska","NV":"nevada","NH":"new-hampshire","NJ":"new-jersey","NM":"new-mexico","NY":"new-york","NC":"north-carolina","ND":"north-dakota","OH":"ohio","OK":"oklahoma","OR":"oregon","PA":"pennsylvania","RI":"rhode-island","SC":"south-carolina","SD":"south-dakota","TN":"tennessee","TX":"texas","UT":"utah","VT":"vermont","VA":"virginia","WA":"washington","WV":"west-virginia","WI":"wisconsin","WY":"wyoming"}
AP_PARTY = {"DEM": "Democratic", "GOP": "Republican", "LIB": "Libertarian", "GRN": "Green", "IND": "Independent", "NPA": "Independent", "NP": "Nonpartisan", "NPD": "Nonpartisan"}
SIMPLE_PARTY = {"D": "Democratic", "R": "Republican", "I": "Independent", "L": "Libertarian", "G": "Green"}

# Races where AP is taken although the state's file is read: (office, state, district or special) → reason.
#   MN-01: the State Canvassing Board certified the recount on Dec 8 (Johnson 163,154, Finstad 162,837);
#   the Secretary of State's precinct file is still the first canvass.
PREFER_AP = {("house", "MN", 1): "recount certified 2026-12-08"}


def get(slug, tries=3, cache=None):
    """One NYT results file: a state's (`alabama`) or a race's (`texas-us-house-10`, which has the county
    rows a state file leaves out for House races). With --cache DIR a saved copy is read and new ones kept."""
    path = cache / f"{slug}.json" if cache else None
    if path and path.exists():
        return json.loads(path.read_text())
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(BASE.format(slug), headers=UA), timeout=60) as r:
                body = r.read()
            if path: path.write_bytes(body)
            return json.loads(body)
        except Exception as e:  # noqa: BLE001
            if i == tries - 1: raise
            print(f"  retry {slug}: {e}", file=sys.stderr); time.sleep(3 * (i + 1))


def is_write_in(name):
    return bool(re.search(r"write-?ins?\b|scatter", name, re.I))


def ap_races(cache=None, skip_counties=lambda st, r: False):
    """{(office, state, n): race} for AP's Senate, governor and House generals. n is the district for the
    House, 0 / 1 (special) for the Senate, 0 for governor. Louisiana's November House round is type L."""
    out, found = {}, []
    for st, slug in STATE_SLUG.items():
        for r in get(slug, cache=cache)["races"]:
            if r["office_id"] in ("H", "S", "G") and r["race_type_id"] in ("G", "W", "L"):
                found.append((st, r))
    # A state file gives a House race its statewide row only; the race's own file has the counties.
    def whole(item):
        st, r = item
        if len(r["reporting_units"]) > 1 or skip_counties(st, r): return item
        slug = re.search(r"/results-([^/]+)\.html$", r.get("url") or "")
        try: return (st, get(slug.group(1), cache=cache)["races"][0]) if slug else item
        except Exception as e:  # noqa: BLE001
            print(f"  no race file for {r['nyt_id']}: {e}", file=sys.stderr); return item
    with ThreadPoolExecutor(8) as pool:
        found = list(pool.map(whole, found))
    for st, r in found:
        oid = r["office_id"]
        key = ("house", st, int(r["seat_number"])) if oid == "H" else ("governor", st, 0) if oid == "G" else ("senate", st, 0 if r["race_type_id"] == "G" else 1)
        meta = r["candidate_metadata"]
        def cands(unit):
            rows = []
            for c in unit["candidates"]:
                m = meta[c["nyt_id"]]
                name = " ".join(x for x in (m.get("first_name"), m.get("last_name")) if x)
                code = (m.get("party") or {}).get("nyt_id") or ""
                rows.append({"name": name, "party": AP_PARTY.get(code, (m.get("party") or {}).get("name") or code or "Other"), "votes": c["votes"]["total"], "write_in": is_write_in(name)})
            return rows
        units = r["reporting_units"]
        top = cands(units[0])
        # Counties: county rows, or towns summed to their county (New England). Wards and "other" rows
        # repeat town votes (New Haven, Nashua), so they are tried only if the first set falls short.
        def by_county(levels):
            agg = defaultdict(lambda: defaultdict(int))
            names = {}
            for u in units[1:]:
                if u["level"] not in levels or not u.get("fips_county"):
                    continue
                fips = u["fips_state"] + u["fips_county"]
                if u["level"] == "county": names[fips] = u["name"]
                for c in cands(u):
                    agg[fips][(c["name"], c["party"], c["write_in"])] += c["votes"]
            return agg, names
        want = {(c["name"], c["party"], c["write_in"]): c["votes"] for c in top}
        counties = None
        for levels in (("county", "township"), ("county", "township", "ward", "other")):
            agg, names = by_county(levels)
            tot = defaultdict(int)
            for rows in agg.values():
                for k, v in rows.items(): tot[k] += v
            if agg and all(tot.get(k, 0) == v for k, v in want.items()):
                counties = {f: {"name": names.get(f, ""), "candidates": [{"name": k[0], "party": k[1], "votes": v, "write_in": k[2]} for k, v in rows.items()]} for f, rows in sorted(agg.items())}
                break
        out[key] = {"candidates": top, "counties": counties, "total": units[0]["total_votes"], "certified": bool(r.get("certified")), "updated": r.get("updated_at")}
    return out


def official_races():
    """{(office, state, n): race} from the official file's state-office (direct) rows."""
    def n_of(r):
        if r["office"] == "house": return int(r["race_id"]) % 100
        return int(r["special"] or 0) if r["office"] == "senate" else 0
    races = {}
    with (ENTRY / "results-2026" / "races.csv").open() as f:
        for r in csv.DictReader(f):
            if r["office"] in ("house", "senate", "governor") and r["source_kind"] == "direct":
                races[(r["office"], r["state"], r["race_id"], r["special"])] = {"key": (r["office"], r["state"], n_of(r)), "source": r["source"], "url": r["source_url"], "candidates": [], "counties": defaultdict(lambda: {"name": "", "candidates": []}), "total": int(r["total_votes"] or 0)}
    def party(r): return SIMPLE_PARTY.get(r["party_simple"]) or r.get("party") or "Other"
    with (ENTRY / "results-2026" / "candidates.csv").open() as f:
        for r in csv.DictReader(f):
            race = races.get((r["office"], r["state"], r["race_id"], r["special"]))
            if race: race["candidates"].append({"name": r["candidate"], "party": party(r), "votes": int(r["votes"] or 0), "write_in": r["party_simple"] == "W" or is_write_in(r["candidate"])})
    parties = {k: {c["name"]: c["party"] for c in v["candidates"]} for k, v in races.items()}
    with (ENTRY / "results-2026" / "counties.csv").open() as f:
        for r in csv.DictReader(f):
            k = (r["office"], r["state"], r["race_id"], r["special"])
            race = races.get(k)
            if not race: continue
            c = race["counties"][r["county_fips"]]
            c["name"] = r["county_name"]
            c["candidates"].append({"name": r["candidate"], "party": parties[k].get(r["candidate"], "Other"), "votes": int(r["votes"] or 0), "write_in": r["party_simple"] == "W" or is_write_in(r["candidate"])})
    out = {}
    for race in races.values():
        counties = dict(race["counties"])
        tot = defaultdict(int)
        for c in counties.values():
            for x in c["candidates"]: tot[x["name"]] += x["votes"]
        whole = bool(counties) and all(tot.get(c["name"], 0) == c["votes"] for c in race["candidates"])
        out[race["key"]] = {**race, "counties": counties if whole else None}
    return out


def main(args):
    cache = Path(args[args.index("--cache") + 1]) if "--cache" in args else None
    with (ENTRY / "results_2026_seats.csv").open() as f:
        seats = list(csv.DictReader(f))
    ap, official = ap_races(cache), official_races()
    out, counts, votes = {}, defaultdict(int), defaultdict(int)
    for s in seats:
        n = int(s["race_id"]) % 100 if s["office"] == "house" else int(s["special"] or 0) if s["office"] == "senate" else 0
        key = (s["office"], s["state"], n)
        a = ap.get(key) or (ap.get(("house", s["state"], 1)) if s["office"] == "house" and n == 0 else None)
        o = official.get(key) or (official.get(("house", s["state"], 1)) if s["office"] == "house" and n == 0 else None)
        if o and key not in PREFER_AP:
            entry = {"kind": "official", "source": o["source"], "url": o["url"], "candidates": o["candidates"], "counties": o["counties"], "total": o["total"]}
            # A state file whose county rows fall short of its totals takes AP's counties when AP's count is within 0.5% of it (Maine).
            if entry["counties"] is None and a and a["counties"] and abs(a["total"] - o["total"]) <= 0.005 * o["total"]:
                entry["counties"], entry["counties_source"] = a["counties"], "The Associated Press"
        elif a and a["total"] > 0:
            entry = {"kind": "ap", "source": "The Associated Press", "url": f"https://www.nytimes.com/interactive/2026/11/03/us/elections/results-{STATE_SLUG[s['state']]}.html", "candidates": a["candidates"], "counties": a["counties"], "total": a["total"], "certified": a["certified"], "updated": a["updated"]}
            if key in PREFER_AP: entry["note"] = PREFER_AP[key]
        else:
            continue
        out[f"{s['office']}|{s['race_id']}"] = entry
        counts[entry["kind"]] += 1
        votes[entry["kind"]] += entry["total"]
        if entry["counties"] is None: counts[f"{entry['kind']} without counties"] += 1
    OUT.write_text(json.dumps({"built": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "races": out}, separators=(",", ":"), ensure_ascii=False) + "\n")
    print(f"wrote {len(out)} races → {OUT}: " + ", ".join(f"{k} {v}" for k, v in sorted(counts.items())))


if __name__ == "__main__":
    main(sys.argv[1:])
