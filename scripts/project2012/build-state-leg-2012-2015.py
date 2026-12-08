#!/usr/bin/env python3
"""Project 2012, Phase 4: the 2012-2015 rows of data-entry/state_leg.csv, and Louisiana 2015 by district.

One row per chamber-year that held a regular general election, in the file's existing layout:

  seats after (dem/rep/oth_seats)   data-entry/state_leg_composition_2012_2015.csv: the chamber as it stood once the
                                    election was decided, holdovers included, by the party each member was elected
                                    under. Never derived from seats won (the two differ in every staggered chamber).
  seats won, seats up, chamber size the Klarner contest file, by the rule of build-state-leg-votes-from-klarner.py
                                    (imported, so the two cannot drift).
  votes                             the same file: every contest's D / R / other votes, uncontested races included.
  freq                              how often the chamber holds elections, copied from its 2016+ rows.

Klarner has no Louisiana and no Nebraska:
  Louisiana 2015   the Secretary of State's "Election Results" workbooks for the October 24 primary and the
                   November 21 runoff (data-entry/la-sos-results/). The chamber vote is the October primary, as for
                   2019 and 2023; this also writes data-entry/state-leg-results/LA-2015.json with candidates.
  Nebraska         data-entry/nebraska_2012_2014_legislature.csv (votes from OpenElections precinct files, each total
                   found in the official canvass; party = known affiliation, the ballot is nonpartisan). Also
                   writes data-entry/state-leg-results/NE-2012.json and NE-2014.json.

Klarner's district errors: data-entry/state_leg_klarner_fixes_2012_2015.json lists nine districts where the file has
the wrong party or the wrong winner. They are corrected in the district files here, AFTER the two Klarner passes
(build-state-leg-results-from-klarner.py, build-state-leg-candidates-from-klarner.py, both --years 2012,2013,2014,2015),
and the chamber rows carry the same corrections; rerun this script whenever either pass is rerun.

Not a regular election, left out: Kansas Senate 2014 (two special elections; the chamber elects in 2012 and 2016).

Usage:  KLARNER_CACHE=/path/contest.tab python3 scripts/project2012/build-state-leg-2012-2015.py --report | --write
        (the cache is fetched with: curl -A Mozilla/5.0 -o contest.tab
         "https://dataverse.harvard.edu/api/access/datafile/10273086?format=original")
"""
import argparse, collections, csv, importlib.util, json, os, sys

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DE = os.path.join(REPO, "data-entry")
STATE_LEG = os.path.join(DE, "state_leg.csv")
YEARS = (2012, 2013, 2014, 2015)
NOT_REGULAR = {("Kansas", 2014, "Senate")}
LA_NOTE = ("October jungle primary (the round all voters cast in); unopposed seats are declared elected with no vote "
           "printed, so the total sits below statewide turnout")
LA_SOURCE = "Louisiana SoS 2015 official results (per-district)"
NE_SOURCE = "Nebraska SoS canvass (party = known affiliation; NE ballot is nonpartisan)"
NE_NOTE = ("Party is each candidate's known affiliation at the election; the ballot is nonpartisan, and two candidates of one "
           "party can meet in November. Candidates whose affiliation could not be established count as other")


def load(name, filename):
    spec = importlib.util.spec_from_file_location(name, os.path.join(REPO, "scripts", filename))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def pct(x, t):
    return f"{100 * x / t:.1f}" if t else ""


def vote_fields(d, r, o):
    t = d + r + o
    return {"dem_votes": str(d), "rep_votes": str(r), "oth_votes": str(o), "total_votes": str(t),
            "dem_pct": pct(d, t), "rep_pct": pct(r, t), "oth_pct": pct(o, t),
            "margin": f"{100 * (r - d) / t:.1f}" if t else "", "vote_margin": str(r - d)}


def louisiana_2015():
    """District results and candidates from the two workbooks; returns (payload for LA-2015.json, chamber totals)."""
    sos = load("sos", "build-state-leg-candidates-from-sos.py")
    src = os.path.join(DE, "la-sos-results")
    prim = sos._la_races(os.path.join(src, "20151024.xlsx"))
    run = sos._la_races(os.path.join(src, "20151121.xlsx"))
    payload, totals = {}, {}
    for ch in ("house", "senate"):
        districts = {}
        for (c, dist), cands in prim.items():
            if c != ch:
                continue
            cands = sorted((dict(x) for x in cands), key=lambda x: -x["votes"])
            total = sum(x["votes"] for x in cands)
            if total and cands[0]["votes"] > total / 2:
                cands[0]["winner"] = True
            elif (c, dist) in run:
                win = max(run[(c, dist)], key=lambda x: x["votes"])["name"].lower()
                for x in cands:
                    if x["name"].lower() == win:
                        x["winner"] = True
            by = collections.Counter()
            for x in cands:
                by[x["party"]] += x["votes"]
            districts[dist] = {"demVotes": by["D"], "repVotes": by["R"], "othVotes": by["O"], "totalVotes": total, "candidates": cands}
        payload[ch] = {"source": LA_SOURCE, "note": LA_NOTE,
                       "districts": dict(sorted(districts.items(), key=lambda kv: int(kv[0])))}
        totals[ch] = tuple(sum(d[k] for d in districts.values()) for k in ("demVotes", "repVotes", "othVotes"))
    return payload, totals


# Whole-chamber elections where Klarner's party codes cannot give the seats won, so the researched make-up is used:
# Vermont (Progressives and Democratic/Progressive fusion winners are folded into D, and two 2012 Senate
# Republicans are coded D); South Carolina Senate 2012 (Katrina Shealy, a Republican, won as a petition candidate).
WON_FROM_COMPOSITION = {("Vermont", 2012, "House"), ("Vermont", 2012, "Senate"), ("Vermont", 2014, "House"),
                        ("Vermont", 2014, "Senate"), ("South Carolina", 2012, "Senate")}

ABBR = {"AL": "Alabama", "AR": "Arkansas", "MA": "Massachusetts", "NV": "Nevada", "NM": "New Mexico", "NY": "New York",
        "OR": "Oregon", "WY": "Wyoming"}


def klarner_fixes(write):
    """Correct the listed districts in the district files; returns {(state, year, chamber): [dD, dR, dO votes, dD, dR, dO seats]}."""
    spec = json.load(open(os.path.join(DE, "state_leg_klarner_fixes_2012_2015.json"), encoding="utf-8"))["fixes"]
    deltas = collections.defaultdict(lambda: [0] * 6)
    slot = {"D": 0, "R": 1, "O": 2}
    for fx in spec:
        ab, year = fx["file"].split("-")
        path = os.path.join(DE, "state-leg-results", fx["file"] + ".json")
        data = json.load(open(path, encoding="utf-8"))
        rec = data[fx["chamber"]]["districts"][fx["district"]]
        by = collections.Counter()
        for c in fx["candidates"]:
            by[c["party"]] += c["votes"] or 0
        new = [by["D"], by["R"], by["O"]]
        old = [v or 0 for v in fx["klarner"]]
        held = [rec.get("demVotes"), rec.get("repVotes"), rec.get("othVotes")]
        counted = fx["klarner"][0] is not None
        if held != fx["klarner"] and held != (new if counted else fx["klarner"]):
            raise SystemExit(f"{fx['file']} {fx['chamber']} {fx['district']}: file holds {held}, neither Klarner's {fx['klarner']} nor the fix")
        d = deltas[(ABBR[ab], int(year), "Senate" if fx["chamber"] == "senate" else "House")]
        for i in range(3):
            d[i] += new[i] - old[i]
        d[3 + slot[fx["seat"][0]]] -= 1
        d[3 + slot[fx["seat"][1]]] += 1
        if counted:
            rec.update({"demVotes": new[0], "repVotes": new[1], "othVotes": new[2], "totalVotes": sum(new)})
        if len(fx["candidates"]) > 1:
            rec.pop("uncontested", None)
        rec["candidates"] = fx["candidates"]
        if write:
            with open(path, "w", encoding="utf-8") as fh:
                json.dump(data, fh, indent=1)
                fh.write("\n")
    return deltas


def nebraska(write):
    """Chamber totals by year from the candidate file, and NE-{year}.json by district.

    Returns {year: (D, R, other votes, D, R, other seats won, seats up)}. The two special elections held with the
    general (District 2 in 2012, District 3 in 2014) are left out, as legislative specials are everywhere else.
    A candidate whose affiliation could not be established counts as other.
    """
    path = os.path.join(DE, "nebraska_2012_2014_legislature.csv")
    bucket = lambda p: "D" if p == "Dem" else "R" if p == "Rep" else "O"
    out = {}
    for y in (2012, 2014):
        districts = collections.defaultdict(list)
        for r in csv.DictReader(open(path, encoding="utf-8")):
            if int(r["year"]) != y or "special election" in r["note"]:
                continue
            c = {"name": r["candidate"], "party": bucket(r["party"]), "votes": int(r["votes"])}
            if r["winner"].strip().upper() == "Y":
                c["winner"] = True
            districts[r["district"]].append(c)
        v, s, payload = collections.Counter(), collections.Counter(), {}
        for dist in sorted(districts, key=int):
            cands = sorted(districts[dist], key=lambda c: -c["votes"])
            by = collections.Counter()
            for c in cands:
                by[c["party"]] += c["votes"]
                v[c["party"]] += c["votes"]
                if c.get("winner"):
                    s[c["party"]] += 1
            rec = {"demVotes": by["D"], "repVotes": by["R"], "othVotes": by["O"], "totalVotes": sum(by.values()), "candidates": cands}
            if len(cands) == 1:
                rec["uncontested"] = True
            payload[dist] = rec
        out[y] = (v["D"], v["R"], v["O"], s["D"], s["R"], s["O"], len(districts))
        if write:
            with open(os.path.join(DE, "state-leg-results", f"NE-{y}.json"), "w", encoding="utf-8") as fh:
                json.dump({"senate": {"source": NE_SOURCE, "note": NE_NOTE, "districts": payload}}, fh, indent=1)
                fh.write("\n")
    return out


def main():
    ap = argparse.ArgumentParser()
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument("--report", action="store_true")
    g.add_argument("--write", action="store_true")
    args = ap.parse_args()

    kv = load("kv", "build-state-leg-votes-from-klarner.py")
    kv.MIN_YEAR = min(YEARS)
    kl = {k: a for k, a in kv.load_klarner_chamber_years(kv.fetch_klarner()).items() if k[1] in YEARS and k not in NOT_REGULAR}

    comp = {(r["state_name"], int(r["year"]), r["type"]): r
            for r in csv.DictReader(open(os.path.join(DE, "state_leg_composition_2012_2015.csv"), encoding="utf-8"))}

    with open(STATE_LEG, newline="", encoding="utf-8") as fh:
        rows = list(csv.DictReader(fh))
    fields = list(rows[0].keys())
    index = {(r["state_name"], int(r["year"]), r["type"]): r for r in rows if r["year"].strip().isdigit()}
    freq = {}
    for (st, y, ch), r in index.items():
        if y >= 2016 and r["freq"].strip():
            freq.setdefault((st, ch), collections.Counter())[r["freq"].strip()] += 1
    freq = {k: c.most_common(1)[0][0] for k, c in freq.items()}

    def row_for(key):
        r = index.get(key)
        if r is None:
            r = {f: "" for f in fields}
            r["state_name"], r["year"], r["type"] = key[0], str(key[1]), key[2]
            rows.append(r)
            index[key] = r
        return r

    fixes = klarner_fixes(args.write)
    problems, written = [], 0
    for key in sorted(kl):
        st, y, ch = key
        a = kl[key]
        c = comp.get(key)
        if c is None:
            problems.append(f"{st} {y} {ch}: no composition on file")
            continue
        fx = fixes.get(key, [0] * 6)
        won = tuple(int(round(a[f"{p}seats_won"])) + fx[3 + i] for i, p in enumerate("dro"))
        up, size = int(a["seatsup"]), int(a["totalseats"])
        after = tuple(int(c[f"{p}_after"]) for p in ("dem", "rep", "oth"))
        if sum(after) != size:
            problems.append(f"{st} {y} {ch}: seats after {after} do not sum to the chamber's {size}")
        if key in WON_FROM_COMPOSITION:
            won = after
        if any(w > s_ for w, s_ in zip(won, after)):
            problems.append(f"{st} {y} {ch}: seats won {won} exceed seats after {after}")
        if up == size and won != after:
            problems.append(f"{st} {y} {ch}: every seat was up, but seats won {won} are not the seats after {after}")
        if sum(won) != up:
            problems.append(f"{st} {y} {ch}: seats won {won} do not sum to seats up {up}")
        r = row_for(key)
        r.update({"freq": freq.get((st, ch), ""), "dem_seats": after[0], "rep_seats": after[1], "oth_seats": after[2],
                  "total_seats": size, "dem_seats_won": won[0], "rep_seats_won": won[1], "oth_seats_won": won[2], "seats_up": up,
                  **vote_fields(int(round(a["dvote"])) + fx[0], int(round(a["rvote"])) + fx[1], int(round(a["ovote"])) + fx[2]),
                  "note": f"{a['vmiss']} contest(s) missing votes in source" if a["vmiss"] else "", "source": kv.SOURCE_LABEL})
        written += 1

    la_payload, la_totals = louisiana_2015()
    for ch, typ in (("house", "House"), ("senate", "Senate")):
        r = row_for(("Louisiana", 2015, typ))
        r.update({**vote_fields(*la_totals[ch]), "note": LA_NOTE, "source": LA_SOURCE})
        c = comp[("Louisiana", 2015, typ)]
        after = tuple(int(c[f"{p}_after"]) for p in ("dem", "rep", "oth"))
        r.update({"dem_seats": after[0], "rep_seats": after[1], "oth_seats": after[2], "total_seats": sum(after),
                  "dem_seats_won": after[0], "rep_seats_won": after[1], "oth_seats_won": after[2], "seats_up": sum(after)})
        written += 1

    ne = nebraska(args.write)
    for y in (2012, 2014):
        r = row_for(("Nebraska", y, "House"))
        r["freq"] = "2"
        c = comp.get(("Nebraska", y, "House"))
        if c:
            r.update({"dem_seats": c["dem_after"], "rep_seats": c["rep_after"], "oth_seats": c["oth_after"], "total_seats": 49})
        if y in ne:
            d, rp, o, sd, sr, so, up = ne[y]
            r.update({**vote_fields(d, rp, o), "dem_seats_won": sd, "rep_seats_won": sr, "oth_seats_won": so, "seats_up": up,
                      "note": NE_NOTE, "source": NE_SOURCE})
        s = row_for(("Nebraska", y, "Senate"))
        s.update({"freq": "N/A", "note": "Unicameral", "source": NE_SOURCE if y in ne else ""})

    print(f"{written} chamber-years from Klarner and Louisiana, plus Nebraska {sorted(ne)}")
    by_year = collections.Counter(k[1] for k in index if k[1] in YEARS and index[k]["note"] != "Unicameral")
    print("chamber-years on file:", dict(sorted(by_year.items())))
    for p in problems:
        print("  CHECK:", p)

    if args.write:
        with open(STATE_LEG, "w", newline="", encoding="utf-8") as fh:
            w = csv.DictWriter(fh, fieldnames=fields)
            w.writeheader()
            w.writerows(rows)
        path = os.path.join(DE, "state-leg-results", "LA-2015.json")
        with open(path, "w", encoding="utf-8") as fh:
            json.dump(la_payload, fh, indent=1)
            fh.write("\n")
        print(f"wrote {STATE_LEG} and {path}")


if __name__ == "__main__":
    main()
