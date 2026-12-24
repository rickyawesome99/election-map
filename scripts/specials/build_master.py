#!/usr/bin/env python3
"""One list of every special election the site tracks, November 2012 to the present, all offices.

Reads the per-office files in data-entry/specials/ plus the Senate / governor / statewide files that already
hold specials, writes data-entry/specials/special_elections.csv (the JSON copy for the site is retired, see the end of main).
`tracked_before` marks races that were on the site before the December 2026 sweep; `tpl` is the user rule
in rule.py.
"""
import csv
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rule
import wp

REPO = wp.REPO
SP = os.path.join(REPO, "data-entry", "specials")
DE = os.path.join(REPO, "data-entry")


def n(x):
    x = re.sub(r"[^\d.-]", "", str(x or ""))
    return int(float(x)) if x else 0


def wiki_url(title):
    return "https://en.wikipedia.org/wiki/" + title.replace(" ", "_")


HOUSE_FIRST_ROUND = {  # decisive date → first-round date
    ("LA", "5", "2013-11-16"): "2013-10-19", ("MS", "1", "2015-05-12"): "2015-05-12", ("CA", "34", "2017-06-06"): "2017-04-04",
    ("GA", "6", "2017-06-20"): "2017-04-18", ("CA", "25", "2020-05-12"): "2020-03-03", ("GA", "5", "2020-12-01"): "2020-09-29",
    ("LA", "2", "2021-04-24"): "2021-03-20", ("TX", "6", "2021-07-27"): "2021-05-01", ("CA", "22", "2022-06-07"): "2022-04-05",
    ("CA", "20", "2024-05-21"): "2024-03-19", ("TX", "18", "2026-01-31"): "2025-11-04", ("GA", "14", "2026-04-07"): "2026-03-10",
    ("CA", "14", "2026-08-18"): "2026-06-16", ("GA", "13", "2026-08-25"): "2026-07-28",
}
HOUSE_DATE_FIX = {("MS", "1", "2015-05-12"): "2015-06-02"}  # the list gives the first round


def house():
    out = []
    for r in csv.DictReader(open(os.path.join(SP, "house_specials.csv"))):
        key = (r["state"], r["district"], r["date"])
        date = HOUSE_DATE_FIX.get(key, r["date"])
        first = HOUSE_FIRST_ROUND.get(key, "")
        d = "01" if r["district"] == "AL" else f'{int(r["district"]):02d}'  # at-large seats are XX-01 on the site
        concurrent = date in rule.regular_days(r["state"], int(date[:4])) and int(date[:4]) % 2 == 0
        note = r["note"]
        if key in (("PA", "7", "2018-11-06"), ("PA", "15", "2018-11-06")):
            note = "Held on the district's old lines the same day the regular election was held on the 2018 court-drawn map."
        out.append(dict(
            office="house", state=r["state"], seat=f'{r["state"]}-{d}', seat_label=f'{r["state"]}-{d}', date=date,
            first_round_date=first if first != date else "", round="runoff" if first and first != date else r["round"],
            dem_candidate=r["dem_candidate"], dem_votes=n(r["dem_votes"]), rep_candidate=r["rep_candidate"],
            rep_votes=n(r["rep_votes"]), total_votes=n(r["total_votes"]), winner=r["winner"], winner_party=r["winner_party"],
            candidates=r["candidates"], first_round=r["first_round"], vacated_by=r["vacated_by"], reason=r["reason"],
            concurrent_regular=concurrent, tracked_before=False, source="Wikipedia", source_url=wiki_url(r["article"].split("#")[0]),
            note=note))
    return out


SENATE_DATES = {  # (state, year) → (decisive date, first-round date)
    ("MA", 2013): ("2013-06-25", ""), ("NJ", 2013): ("2013-10-16", ""), ("AL", 2017): ("2017-12-12", ""),
    ("GA", 2020): ("2021-01-05", "2020-11-03"), ("MS", 2018): ("2018-11-27", "2018-11-06"),
}
SENATE_VACANCY = {
    ("MA", 2013): ("John Kerry (D)", "Resigned to become Secretary of State"), ("NJ", 2013): ("Frank Lautenberg (D)", "Died June 3, 2013"),
    ("HI", 2014): ("Daniel Inouye (D)", "Died December 17, 2012"), ("OK", 2014): ("Tom Coburn (R)", "Resigned"),
    ("SC", 2014): ("Jim DeMint (R)", "Resigned January 1, 2013"), ("AL", 2017): ("Jeff Sessions (R)", "Resigned to become Attorney General"),
    ("MN", 2018): ("Al Franken (D)", "Resigned January 2, 2018"), ("MS", 2018): ("Thad Cochran (R)", "Resigned April 1, 2018"),
    ("AZ", 2020): ("John McCain (R)", "Died August 25, 2018"), ("GA", 2020): ("Johnny Isakson (R)", "Resigned December 31, 2019"),
    ("OK", 2022): ("Jim Inhofe (R)", "Resigned January 3, 2023"), ("CA", 2022): ("Kamala Harris (D)", "Resigned to become Vice President"),
    ("NE", 2024): ("Ben Sasse (R)", "Resigned January 8, 2023"), ("CA", 2024): ("Dianne Feinstein (D)", "Died September 29, 2023"),
    ("FL", 2026): ("Marco Rubio (R)", "Resigned to become Secretary of State"), ("OH", 2026): ("JD Vance (R)", "Resigned to become Vice President"),
}
# Senate specials the site did not hold: (state, year, seat number, article, box title test, concurrent with the seat's regular)
SENATE_NEW = [
    ("CA", 2022, 2, "2022 United States Senate elections in California", "Senate special election in California", True),
    ("CA", 2024, 1, "2024 United States Senate elections in California", "Senate special election in California", True),
]


# Rows added to senate_past_results.csv by the December 2026 sweep (so they have a full past-election page).
ADDED_TO_SENATE_FILE = {("AL", 2017)}


def senate():
    out = []
    for r in csv.DictReader(open(os.path.join(DE, "senate_past_results.csv"))):
        if r["type"] != "Special":
            continue
        st, y = r["state_abbr"], int(r["year"])
        date, first = SENATE_DATES.get((st, y), (rule.GENERAL_DAY[y], ""))
        dv, rv = n(r["dem_votes"]), n(r["rep_votes"])
        vac = SENATE_VACANCY.get((st, y), ("", ""))
        seat = st.lower() + ("2" if r["seat"] == "2" else "")
        out.append(dict(
            office="senate", state=st, seat=seat, seat_label=f"{st} Senate (class {r['class']})", date=date, first_round_date=first,
            round="runoff" if first else "general", dem_candidate=r["dem_candidate"], dem_votes=dv, rep_candidate=r["rep_candidate"],
            rep_votes=rv, total_votes=n(r["total_votes"]), winner=r["dem_candidate"] if dv > rv else r["rep_candidate"],
            winner_party="D" if dv > rv else "R", candidates="", first_round="", vacated_by=vac[0], reason=vac[1],
            concurrent_regular=False, tracked_before=(st, y) not in ADDED_TO_SENATE_FILE, source="senate_past_results.csv",
            source_url=r["wikipedia_url"], note=""))
    for st, y, seatno, art, test, conc in SENATE_NEW:
        b = [b for b in wp.boxes(wp.get(art)) if test in b["title"] and "primary" not in b["title"].lower()][-1]
        c = sorted(b["candidates"], key=lambda c: -(c["votes"] or 0))
        d = next(x for x in c if x["party"].startswith("Democratic"))
        rp = next(x for x in c if x["party"].startswith("Republican"))
        cl = {("AL", 2017): 2, ("CA", 2022): 3, ("CA", 2024): 1}[(st, y)]
        date, first = SENATE_DATES.get((st, y), (rule.GENERAL_DAY[y], ""))
        vac = SENATE_VACANCY[(st, y)]
        cands = [{"name": x["name"], "party": "D" if x["party"].startswith("Democratic") else "R" if x["party"].startswith("Republican") else "O",
                  "votes": x["votes"], **({"winner": True} if x is c[0] else {})} for x in c if x["votes"]]
        out.append(dict(
            office="senate", state=st, seat=st.lower() + ("2" if seatno == 2 else ""), seat_label=f"{st} Senate (class {cl})", date=date,
            first_round_date=first, round="general", dem_candidate=d["name"], dem_votes=d["votes"], rep_candidate=rp["name"],
            rep_votes=rp["votes"], total_votes=b["total"] or sum(x["votes"] or 0 for x in c), winner=c[0]["name"],
            winner_party="D" if c[0] is d else "R", candidates=json.dumps(cands, ensure_ascii=False), first_round="",
            vacated_by=vac[0], reason=vac[1], concurrent_regular=conc, tracked_before=False, source="Wikipedia", source_url=wiki_url(art),
            note="For the last weeks of the unexpired term; the same seat's full-term election was on the same ballot." if conc else ""))
    # 2026 specials come from the official 2026 results (data-entry/results-2026/races.csv), not the saved feed.
    for r in csv.DictReader(open(os.path.join(DE, "results-2026", "races.csv"))):
        if r["office"] == "senate" and r["special"] == "1":
            st = r["state"]
            dv, rv = n(r["dem_votes"]), n(r["rep_votes"])
            vac = SENATE_VACANCY.get((st, 2026), ("", ""))
            out.append(dict(
                office="senate", state=st, seat=r["race_id"].lower().replace("-2", "2"), seat_label=f"{st} Senate (special)", date="2026-11-03",
                first_round_date="", round="general", dem_candidate=r["dem_candidate"], dem_votes=dv, rep_candidate=r["rep_candidate"], rep_votes=rv,
                total_votes=n(r["total_votes"]), winner=r["called_winner"], winner_party=r["called_party"], candidates="", first_round="",
                vacated_by=vac[0], reason=vac[1], concurrent_regular=False, tracked_before=True, source="results-2026/races.csv",
                source_url="", note=""))
    return out


def governor():
    out = []
    for r in csv.DictReader(open(os.path.join(DE, "governor_past_results.csv"))):
        if r["type"] != "Special":
            continue
        st, y = r["state_abbr"], int(r["year"])
        dv, rv = n(r["dem_votes"]), n(r["rep_votes"])
        out.append(dict(
            office="governor", state=st, seat=st.lower(), seat_label=f"{st} Governor", date=rule.GENERAL_DAY[y], first_round_date="",
            round="general", dem_candidate=r["dem_candidate"], dem_votes=dv, rep_candidate=r["rep_candidate"], rep_votes=rv,
            total_votes=n(r["total_votes"]), winner=r["dem_candidate"] if dv > rv else r["rep_candidate"], winner_party="D" if dv > rv else "R",
            candidates="", first_round="", vacated_by="John Kitzhaber (D)" if st == "OR" else "", reason="Resigned February 18, 2015" if st == "OR" else "",
            concurrent_regular=False, tracked_before=True, source="governor_past_results.csv", source_url="", note=""))
    return out


def statewide():
    out = []
    for r in csv.DictReader(open(os.path.join(DE, "statewide", "statewide_races.csv"))):
        if r["special"] != "1" or r["date"] < "2012-11-06":
            continue
        out.append(dict(
            office="statewide", state=r["state"], seat=r["seat_id"], seat_label=f'{r["state"]} {r["office"]}' + (f' {r["seat"].split(" (")[0]}' if r["seat"] else ""),
            date=r["date"], first_round_date="", round="general", dem_candidate=r["dem_candidate"], dem_votes=n(r["dem_votes"]),
            rep_candidate=r["rep_candidate"], rep_votes=n(r["rep_votes"]), total_votes=n(r["total_votes"]),
            winner=r["dem_candidate"] if r["winner_slot"] == "dem" else r["rep_candidate"],
            winner_party=(r["dem_party"] if r["winner_slot"] == "dem" else r["rep_party"]) or "", candidates="", first_round="",
            vacated_by="", reason="", concurrent_regular=False, tracked_before=True, source="statewide_races.csv", source_url="", note=""))
    return out


def state_leg():
    p = os.path.join(SP, "state_leg_specials.csv")
    if not os.path.exists(p):
        return []
    out = []
    for r in csv.DictReader(open(p)):
        r["dem_votes"], r["rep_votes"], r["total_votes"] = n(r["dem_votes"]), n(r["rep_votes"]), n(r["total_votes"])
        r["concurrent_regular"] = r["concurrent_regular"] == "1"
        r["tracked_before"] = r["tracked_before"] == "1"
        out.append(r)
    return out


COLS = ["id", "office", "state", "seat", "seat_label", "date", "first_round_date", "round", "dem_candidate", "dem_votes",
        "rep_candidate", "rep_votes", "total_votes", "margin", "winner", "winner_party", "vacated_by", "reason",
        "concurrent_regular", "tracked_before", "tpl", "tpl_used", "tpl_reason", "source", "source_url", "note", "first_round", "candidates"]
PREFIX = {"house": "H", "senate": "S", "governor": "G", "statewide": "SW", "state-house": "SLH", "state-senate": "SLS"}


def main():
    rows = house() + senate() + governor() + statewide() + state_leg()
    seen = {}
    for r in rows:
        counts, why = rule.tpl_status(r["state"], r["date"], r["first_round_date"], r["concurrent_regular"],
                                      office_in_tpl=r["office"] != "statewide")
        r["tpl"], r["tpl_reason"] = int(counts), why
        # `tpl_used`: whether the model reads it today. A legislative special needs both major parties' votes and a
        # regular election in its chamber that year to join (lib/stateLegChamberMargin.ts).
        used = counts
        if counts and r["office"].startswith("state-"):
            if r["tracked_before"]:
                r["tpl_reason"] = "Counted with the 2026 legislative results"  # data-entry/state-leg-specials-2026.csv
            elif not int(r.get("chamber_regular") or 0):
                used, r["tpl_reason"] = False, "Meets the rule, not used yet: its chamber held no regular election that year"
            elif not (r["dem_votes"] and r["rep_votes"]):
                used, r["tpl_reason"] = False, "Meets the rule, nothing to count: no contest between the two major parties, or no vote count on file"
        r["tpl_used"] = int(used)
        tot = r["total_votes"] or (r["dem_votes"] + r["rep_votes"])
        r["margin"] = round(100 * (r["rep_votes"] - r["dem_votes"]) / tot, 2) if tot else ""
        base = f'{PREFIX[r["office"]]}-{r["seat"].upper() if r["office"] in ("house", "senate", "governor") else r["state"] + "-" + r["seat"]}-{r["date"]}'
        seen[base] = seen.get(base, 0) + 1
        r["id"] = base if seen[base] == 1 else f"{base}-{seen[base]}"
        r["concurrent_regular"], r["tracked_before"] = int(r["concurrent_regular"]), int(r["tracked_before"])
    rows.sort(key=lambda r: (r["date"], r["office"], r["state"], r["seat"]))
    with open(os.path.join(SP, "special_elections.csv"), "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=COLS, extrasaction="ignore")
        w.writeheader()
        w.writerows(rows)
    # County results (county_tables.py reads the CSV written above, so it runs between two runs of this script).
    counties = {}
    cp = os.path.join(SP, "special_county_results.csv")
    if os.path.exists(cp):
        for c in csv.DictReader(open(cp)):
            counties.setdefault(c["special_id"], []).append([c["county"], int(c["dem_votes"]), int(c["rep_votes"]), int(c["total_votes"])])
    js = []
    for r in rows:
        o = {k: r.get(k, "") for k in COLS}
        o["candidates"] = json.loads(o["candidates"]) if o["candidates"] else []
        o["counties"] = counties.get(r["id"], [])
        js.append({k: v for k, v in o.items() if v not in ("", [], None)})
    # Retired 2026-12-22 (data standard, phase 2): data/specialElections.json is gone and is not written.
    # The site reads the list from data/standard/ (lib/standard/specials.ts), built from the frozen copy
    # in data-entry/site_files_2026-12/special_elections.json. Changes to specials enter through the
    # standard build (docs/data-standard.md).
    del js
    import collections
    c = collections.Counter((r["office"], "tracked before" if r["tracked_before"] else "new", "TPL used" if r["tpl_used"] else "meets rule, unused" if r["tpl"] else "-") for r in rows)
    for k in sorted(c):
        print(k, c[k])
    print(len(rows), "specials")
    for r in rows:
        if r["office"] in ("senate", "governor", "house") and r["tpl"]:
            print("  TPL:", r["id"], r["dem_candidate"], "/", r["rep_candidate"])


if __name__ == "__main__":
    main()
