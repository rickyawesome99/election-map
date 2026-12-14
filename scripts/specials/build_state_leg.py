#!/usr/bin/env python3
"""State legislative special elections since November 2012: one decisive result per special.

Reads state_leg_index.csv (Ballotpedia's yearly lists) and state_leg_contests.json (parse_bp.py), writes
data-entry/specials/state_leg_specials.csv for build_master.py and state_leg_gaps.csv (specials with no count).
The runoff is the entry where one was held; a Louisiana-style primary won outright is the entry when no
general followed. Districts are matched to the site's own district codes (data-entry/state-leg-results).
"""
import csv
import glob
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rule

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SP = os.path.join(REPO, "data-entry", "specials")
RES = os.path.join(REPO, "data-entry", "state-leg-results")

STATES = {"Alabama": "AL", "Alaska": "AK", "Arizona": "AZ", "Arkansas": "AR", "California": "CA", "Colorado": "CO", "Connecticut": "CT",
          "Delaware": "DE", "Florida": "FL", "Georgia": "GA", "Hawaii": "HI", "Idaho": "ID", "Illinois": "IL", "Indiana": "IN", "Iowa": "IA",
          "Kansas": "KS", "Kentucky": "KY", "Louisiana": "LA", "Maine": "ME", "Maryland": "MD", "Massachusetts": "MA", "Michigan": "MI",
          "Minnesota": "MN", "Mississippi": "MS", "Missouri": "MO", "Montana": "MT", "Nebraska": "NE", "Nevada": "NV", "New Hampshire": "NH",
          "New Jersey": "NJ", "New Mexico": "NM", "New York": "NY", "North Carolina": "NC", "North Dakota": "ND", "Ohio": "OH", "Oklahoma": "OK",
          "Oregon": "OR", "Pennsylvania": "PA", "Rhode Island": "RI", "South Carolina": "SC", "South Dakota": "SD", "Tennessee": "TN",
          "Texas": "TX", "Utah": "UT", "Vermont": "VT", "Virginia": "VA", "Washington": "WA", "West Virginia": "WV", "Wisconsin": "WI",
          "Wyoming": "WY"}
ORD = {"first": "1", "second": "2", "third": "3", "fourth": "4", "fifth": "5", "sixth": "6", "seventh": "7", "eighth": "8", "ninth": "9",
       "tenth": "10", "eleventh": "11", "twelfth": "12", "thirteenth": "13", "fourteenth": "14", "fifteenth": "15", "sixteenth": "16",
       "seventeenth": "17", "eighteenth": "18", "nineteenth": "19", "twentieth": "20", "twenty-first": "21", "twenty-second": "22",
       "twenty-third": "23", "twenty-fourth": "24", "twenty-fifth": "25", "twenty-sixth": "26", "twenty-seventh": "27",
       "twenty-eighth": "28", "twenty-ninth": "29", "thirtieth": "30", "thirty-first": "31", "thirty-second": "32", "thirty-third": "33",
       "thirty-fourth": "34", "thirty-fifth": "35", "thirty-sixth": "36", "thirty-seventh": "37"}
NH = {"belknap": "BE", "carroll": "CA", "cheshire": "CH", "coos": "CO", "grafton": "GR", "hillsborough": "HI", "merrimack": "ME",
      "rockingham": "RO", "strafford": "ST", "sullivan": "SU"}


def norm(code):
    c = code.lower().replace("&", " and ")
    for w, d in sorted(ORD.items(), key=lambda x: -len(x[0])):
        c = re.sub(rf"\b{w}\b", d, c)
    c = re.sub(r"(\d+)(st|nd|rd|th)\b", r"\1", c)
    c = re.sub(r"\band\b|\bdistrict\b|\bcounty\b", "", c)
    return re.sub(r"[^a-z0-9]", "", c)


_codes = {}


def site_codes(st, chamber):
    """normalized → site code, over every year on file for the state and chamber."""
    k = (st, chamber)
    if k not in _codes:
        m = {}
        for f in sorted(glob.glob(os.path.join(RES, f"{st}-*.json"))):
            d = json.load(open(f)).get(chamber, {}).get("districts", {})
            for code in d:
                m[norm(code)] = code
                # ordinal-last spellings ("Plymouth and Bristol 1") and position suffixes
                mm = re.match(r"^(.*?)[ -]?(\d+)$", code)
                if mm and not mm.group(1).strip().isdigit() and mm.group(1).strip():
                    m.setdefault(norm(mm.group(2) + " " + mm.group(1)), code)
        _codes[k] = m
    return _codes[k]


_up = {}


def seat_up(st, chamber, year, code):
    """Whether the site's regular results for that year hold this district (the seat was regularly up)."""
    k = (st, year)
    if k not in _up:
        p = os.path.join(RES, f"{st}-{year}.json")
        _up[k] = json.load(open(p)) if os.path.exists(p) else {}
    have = _up[k].get(chamber, {}).get("districts", {})
    if code in have:
        return True
    # A chamber that elects every seat at once: the seat was up even where the regular file lacks its row
    # (Texas HD-56 2024 is missing from TX-2024.json).
    sizes = [len(json.load(open(f)).get(chamber, {}).get("districts", {})) for f in glob.glob(os.path.join(RES, f"{st}-*.json"))]
    return bool(have) and len(have) >= 0.9 * max(sizes)


def chamber_regular(st, chamber, year):
    """Whether the chamber held a regular election that year (a results file with the chamber exists)."""
    p = os.path.join(RES, f"{st}-{year}.json")
    return os.path.exists(p) and bool(json.load(open(p)).get(chamber, {}).get("districts"))


def parse_office(office):
    st = next((s for s in sorted(STATES, key=len, reverse=True) if office.startswith(s + " ")), None)
    if not st:
        return None
    rest = office[len(st):].strip()
    chamber = "senate" if re.match(r"(State )?Senate|Legislature", rest) else "house"
    if STATES[st] == "NE":
        chamber = "senate"
    d = re.sub(r"^(State Senate|State House|State Assembly|General Assembly|House of Representatives|House of Delegates|State Legislature|Senate|House|Assembly)\s*", "", rest)
    d = re.sub(r"^District\s+", "", d).strip()
    d = re.sub(r"\s+District$", "", d)
    return STATES[st], chamber, d


def match(st, chamber, d):
    codes = site_codes(st, chamber)
    cands = [d, re.sub(r"[- ]Position \d+$", "", d), re.sub(r"\s+District\s+", " ", d)]
    if st == "NH" and chamber == "house":
        m = re.match(r"([A-Za-z]+)(?: District)? (\d+)", d)
        if m and m.group(1).lower() in NH:
            cands.insert(0, NH[m.group(1).lower()] + m.group(2))
    for c in cands:
        if norm(c) in codes:
            return codes[norm(c)]
    return None


def kind(header):
    h = header.lower()
    if "primary" in h and "runoff" in h and "general" not in h:
        return "primary-runoff"
    if "primary" in h:
        return "primary"
    if "runoff" in h:
        return "runoff"
    return "general"


def fmt_first(c):
    return "; ".join(f'{k["name"]} ({k["party"]}) {k["votes"]:,}' for k in sorted(c["candidates"], key=lambda k: -(k["votes"] or 0))[:8] if k["votes"])


def main():
    data = json.load(open(os.path.join(SP, "state_leg_contests.json")))
    tracked = set()
    p26 = os.path.join(REPO, "data-entry", "state-leg-specials-2026.csv")
    for r in csv.DictReader(open(p26)):
        tracked.add((r["state"], r["chamber"], norm(r["district"])))
    out, gaps, unmatched = [], [], []
    for x in data:
        po = parse_office(x["office"])
        if not po:
            unmatched.append(x["office"])
            continue
        st, chamber, d = po
        code = match(st, chamber, d)
        gens = [c for c in x["contests"] if kind(c["header"]) in ("general", "runoff") and c["candidates"]]
        prims = [c for c in x["contests"] if kind(c["header"]) == "primary" and c["candidates"]]
        idx_date = x["general_date"] or x["primary_date"]
        # Two specials for one seat in a year: keep the contests dated nearest this row's date.
        dated = [c for c in gens if c["date"]]
        if dated and x["general_date"]:
            near = [c for c in dated if abs(int(c["date"].replace("-", "")) - int(x["general_date"].replace("-", ""))) <= 300]
            gens = near or [c for c in gens if not c["date"]]
        final, first, rnd = None, None, "general"
        runoffs = [c for c in gens if kind(c["header"]) == "runoff"]
        plain = [c for c in gens if kind(c["header"]) == "general"]
        if runoffs:
            final, first, rnd = runoffs[-1], (plain[-1] if plain else None), "runoff"
        elif plain:
            final = plain[-1]
        elif prims and not x["general_date"]:
            nonpart = [c for c in prims if re.search(r"nonpartisan|blanket|jungle|special primary|primary for", c["header"], re.I)]
            if nonpart:
                final, rnd = nonpart[-1], "primary-decided"
        date = (final or {}).get("date") or x["general_date"] or x["primary_date"]
        if not date:
            gaps.append((x, "no election date on Ballotpedia (cancelled or filled without a vote)"))
            continue
        first_date = (first or {}).get("date") or ""
        if rnd == "runoff" and not first_date and x["general_date"] and x["general_date"] != date:
            first_date = x["general_date"] if x["general_date"] < date else ""
        rec = dict(
            office=f"state-{chamber}", state=st, seat=code or d, seat_label=x["office"], date=date, first_round_date=first_date, round=rnd,
            dem_candidate="", dem_votes=0, rep_candidate="", rep_votes=0, total_votes=0, winner="", winner_party="", candidates="",
            first_round=fmt_first(first) if first else "", vacated_by=f'{x["former_incumbent"]} ({x["former_party"]})' if x["former_incumbent"] else "",
            reason="", concurrent_regular=0, tracked_before=int((st, chamber, norm(code or d)) in tracked and date == "2026-11-03"),
            source="Ballotpedia", source_url="https://ballotpedia.org/" + x["page"], note="", matched=int(bool(code)), chamber_regular=0)
        if not code and re.fullmatch(r"\d+[A-Z]?", d):
            code = d  # a plain district number the regular files happen not to hold
            rec["seat"], rec["matched"] = d, 1
        day = first_date or date
        if code and day in rule.regular_days(st, int(day[:4])):
            rec["concurrent_regular"] = int(seat_up(st, chamber, int(day[:4]), code))
        rec["chamber_regular"] = int(chamber_regular(st, chamber, int(day[:4])))
        if final:
            cands = sorted(final["candidates"], key=lambda k: -(k["votes"] or 0))
            if not any(k["winner"] for k in cands):
                cands[0]["winner"] = True
            w = next(k for k in cands if k["winner"])
            dem = next((k for k in cands if k["party"] == "D"), None)
            rep = next((k for k in cands if k["party"] == "R"), None)
            listed = sum(k["votes"] or 0 for k in cands)
            rec.update(
                dem_candidate=dem["name"] if dem else "", dem_votes=(dem or {}).get("votes") or 0,
                rep_candidate=rep["name"] if rep else "", rep_votes=(rep or {}).get("votes") or 0,
                total_votes=max(final["total"] or 0, listed + (final.get("other") or 0)), winner=w["name"], winner_party=w["party"],
                candidates=json.dumps([{k2: v for k2, v in k.items() if v not in (False, None, "") and not (k2 == "label" and k["party"] != "O")} for k in cands], ensure_ascii=False))
            if not rec["total_votes"]:
                gaps.append((x, "candidates listed, no vote count"))
        else:
            b = x.get("blurb", "")
            name = r"([A-Z][\w.'\"\-]+(?: [A-Z\"(][\w.'\"\-()]*){0,4})"
            m = re.search(name + r" \(([DRI])\) (?:won|defeated)(?=[^.]{0,220}special)", b)  # the sentence must be about the special
            lost = re.search(r"defeated " + name + r" \(([DRI])\)(?=[^.]{0,200}special)", b)
            if m:
                rec["winner"], rec["winner_party"] = m.group(1).strip(), {"I": "O"}.get(m.group(2), m.group(2))
                cands = [{"name": rec["winner"], "party": rec["winner_party"], "winner": True}]
                if lost:
                    cands.append({"name": lost.group(1).strip(), "party": {"I": "O"}.get(lost.group(2), lost.group(2))})
                for c in cands:
                    if c["party"] == "D":
                        rec["dem_candidate"] = c["name"]
                    if c["party"] == "R":
                        rec["rep_candidate"] = c["name"]
                rec["candidates"] = json.dumps(cands, ensure_ascii=False)
            rec["note"] = "No vote count found on Ballotpedia's district page."
            gaps.append((x, "no result table" if x.get("blurb") else "district page has no section for the year"))
        if not code:
            unmatched.append(f'{x["office"]} -> {st} {chamber} "{d}"')
        out.append(rec)
    cols = list(out[0].keys())
    with open(os.path.join(SP, "state_leg_specials.csv"), "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=cols)
        w.writeheader()
        w.writerows(out)
    with open(os.path.join(SP, "state_leg_gaps.csv"), "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["office", "general_date", "primary_date", "why", "page"])
        for x, why in gaps:
            w.writerow([x["office"], x["general_date"], x["primary_date"], why, "https://ballotpedia.org/" + x["page"]])
    print(len(out), "specials;", sum(1 for r in out if r["total_votes"]), "with votes;", len(gaps), "gaps;", len(unmatched), "districts not matched to a site code")
    for u in unmatched[:40]:
        print("  unmatched:", u)


if __name__ == "__main__":
    main()
