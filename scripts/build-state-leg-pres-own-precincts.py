"""President by state-legislative district from that year's own precincts (stage 6, 2026-12-26).

The overlay (scripts/build-state-leg-pres-by-era.py) lays 2020 census precincts over each map's
district shapes, so a district's figure is an estimate wherever a precinct is cut by a line. Where
a year's own precinct table holds president and the legislative race together, the district's
figure is a plain sum: each precinct belongs to the district whose race is on its ballot.

Reads   data-entry/precincts/raw/medsl/{year}/by_state/{ST}[.x].parquet   (as-reported tables)
        data-entry/state-leg-pres-by-era/{ST}.json                        (2016: the districts and the overlay to compare)
        data-entry/state-leg-pres-2012-by-era/{ST}.json                   (2012)
        data/standard/totals/{year}.csv                                   (the certified president total)
Writes  data-entry/state-leg-pres-own-precincts/{ST}.json     chamber -> era -> district -> year -> votes
        data-entry/state-leg-pres-own-precincts/report.csv    one line per state, chamber and year: taken or why not

A state, chamber and year is taken only when all of these hold (anything else stays on the overlay):
  - the table's president votes are within 0.5% of the certified total, and its other votes (lines that are
    not votes left out: totals, blank and over votes) are within one point of the certified share;
  - at least 99.5% of them sit on a precinct with exactly one district of the chamber ("exact"), or
    at least 99.5% are placed at all, no more than 2.5% of the state's vote sits on precincts filed
    under two districts, and no district has more than 35% of its vote there ("nearly exact");
  - every district of the map is found in the table, and no other;
  - the sums are on average within 1.5 points of the overlay (a guard against a table on other lines).
The votes on a precinct filed under two districts are divided by that precinct's own votes in each
district's race: an estimate, and the district's share of such votes is written as splitPct.

  python3 scripts/build-state-leg-pres-own-precincts.py            # report only
  python3 scripts/build-state-leg-pres-own-precincts.py --write
"""
import collections
import csv
import glob
import json
import os
import re
import sys
from decimal import ROUND_HALF_UP, Decimal

import pandas as pd

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data-entry", "state-leg-pres-own-precincts")
YEARS = (2012, 2016, 2020)
OFFICE = {"house": "SLDL", "senate": "SLDU"}
MIN_FILE, MIN_EXACT, MAX_MEAN_GAP = 0.005, 0.995, 1.5
MAX_OTHER_GAP = 0.01  # the table's share of other votes against the certified race's
# lines of a president contest that are not votes for anyone (found 2026-12-26 in Massachusetts 2016 and Washington 2012)
NOT_VOTES = re.compile(r"TOTAL VOTES|BALLOTS CAST|TIMES (?:COUNTED|BLANK|OVER)|^BLANKS?$|^(?:OVER|UNDER) ?VOTES?$|REJECTED WRITE|^NO PREFERENCE$|REGISTERED")
MAX_SPLIT, MAX_DISTRICT_SPLIT = 0.025, 0.35  # the second tier: a little of the vote on precincts filed under two districts


def fixed1(v):
    return float(Decimal(v).quantize(Decimal("0.1"), rounding=ROUND_HALF_UP))


def slot(p):
    p = str(p).upper()
    return "D" if p.startswith("DEM") else "R" if p.startswith("REP") else "O"


ORDINAL = {"FIRST": "1ST", "SECOND": "2ND", "THIRD": "3RD", "FOURTH": "4TH", "FIFTH": "5TH", "SIXTH": "6TH", "SEVENTH": "7TH", "EIGHTH": "8TH", "NINTH": "9TH", "TENTH": "10TH"}


def norm(x):
    """A district label as letters and digits: 'District 012A' -> '12A', 'First Essex & Middlesex' -> '1STESSEXMIDDLESEX'."""
    s = re.sub(r"\b(STATE|HOUSE|SENATE|REPRESENTATIVE|SENATORIAL|LEGISLATIVE|DISTRICT|DIST|HD|SD|LD|AND)\b\.?", " ", str(x).upper())
    s = re.sub(r"\b(" + "|".join(ORDINAL) + r")\b", lambda m: ORDINAL[m.group(1)], s)  # 'First Essex' and '1st Essex' are one
    s = re.sub(r"[^A-Z0-9]", "", s)
    return re.sub(r"^0+(?=\d)", "", s)


def certified():
    out = {}
    for y in YEARS:
        t = pd.read_csv(os.path.join(ROOT, "data", "standard", "totals", f"{y}.csv"), low_memory=False)
        t = t[t.race_id.str.endswith("-president") & (t["round"] == "general") & t.slot.isin(["D", "R"])]
        for rid, v in t.groupby("race_id").votes.sum().items():
            out[(y, rid.split("-")[1])] = int(v)
    return out


def certified_other():
    """The certified race's other votes as a share of all its votes, by (year, state)."""
    out = {}
    for y in YEARS:
        t = pd.read_csv(os.path.join(ROOT, "data", "standard", "totals", f"{y}.csv"), low_memory=False)
        t = t[t.race_id.str.endswith("-president") & (t["round"] == "general")]
        for rid, g in t.groupby("race_id"):
            out[(y, rid.split("-")[1])] = float(g[~g.slot.isin(["D", "R"])].votes.sum()) / float(g.votes.sum())
    return out


def era_for(doc_chamber, year):
    """The era whose lines were in use that year: the earliest boundary vintage not before it."""
    eras = sorted(int(e) for e in doc_chamber if e.isdigit() and int(e) >= year)
    return str(eras[0]) if eras else None


def overlay(st, year):
    folder = "state-leg-pres-2012-by-era" if year == 2012 else "state-leg-pres-by-era"
    path = os.path.join(ROOT, "data-entry", folder, f"{st}.json")
    return json.load(open(path)) if os.path.exists(path) else None


def table(path, cert):
    t = pd.read_parquet(path)
    t["office"] = t.office.astype(str).str.upper()
    t["mode"] = t["mode"].astype(str).str.upper()
    t["votes"] = pd.to_numeric(t.votes, errors="coerce").fillna(0)
    t["p"] = t.county.astype(str) + "|" + t.jurisdiction.astype(str) + "|" + t.precinct.astype(str)
    t["s"] = t.party.map(slot)
    pr = t[(t.office == "PRES") & ~t.candidate.astype(str).str.upper().str.strip().str.contains(NOT_VOTES)]
    if pr.empty:
        return None
    if (pr["mode"] == "TOTAL").any() and (pr["mode"] != "TOTAL").any():  # a total line beside the by-mode lines: keep the one set that gives the state
        two = pr[pr.s.isin(["D", "R"])]
        a, b = two[two["mode"] == "TOTAL"].votes.sum(), two[two["mode"] != "TOTAL"].votes.sum()
        pr = pr[pr["mode"] == "TOTAL"] if abs(a - cert) < abs(b - cert) else (pr[pr["mode"] != "TOTAL"] if abs(b - cert) < abs(a + b - cert) else pr)
    pv = pr.groupby(["p", "s"]).votes.sum().unstack(fill_value=0)
    for c in "DRO":
        if c not in pv:
            pv[c] = 0
    return t, pv


def sums(t, pv, office):
    d = t[(t.office == office) & (t.votes > 0)]
    d = d[d.district.notna() & d.district.astype(str).str.strip().ne("") & ~d.district.astype(str).str.upper().isin(["NAN", "NONE", "STATEWIDE"])]
    if d.empty:
        return None
    d = d.assign(dn=d.district.map(norm))
    w = d.groupby(["p", "dn"]).votes.sum()
    wt, n = w.groupby(level=0).sum(), w.groupby(level=0).size()
    out = collections.defaultdict(lambda: [0.0, 0.0, 0.0, 0.0, 0.0])  # D, R, other, D+R on one-district precincts, D+R divided
    for (p, dn), v in w.items():
        if p not in pv.index:
            continue
        share, r = v / wt[p], pv.loc[p]
        o = out[dn]
        o[0] += r.D * share
        o[1] += r.R * share
        o[2] += r.O * share
        o[3 if n[p] == 1 else 4] += (r.D + r.R) * share
    return out


def vote(d, r, o, split=0.0):
    t = d + r + o
    dp, rp = (fixed1(100 * d / t), fixed1(100 * r / t)) if t else (0.0, 0.0)
    v = {"demVotes": d, "repVotes": r, "othVotes": o, "totalVotes": t, "demPct": dp, "repPct": rp, "margin": fixed1(Decimal(str(rp)) - Decimal(str(dp)))}
    if fixed1(100 * split) > 0:
        v["splitPct"] = fixed1(100 * split)  # share of the district's two-party vote that came from precincts filed under two districts
    return v


def main():
    write = "--write" in sys.argv
    cert, cert_other = certified(), certified_other()
    docs, report = collections.defaultdict(lambda: collections.defaultdict(lambda: collections.defaultdict(dict))), []
    for year in YEARS:
        files = collections.defaultdict(list)
        for f in sorted(glob.glob(os.path.join(ROOT, "data-entry", "precincts", "raw", "medsl", str(year), "by_state", "*.parquet"))):
            files[os.path.basename(f)[:2]].append(f)
        for st in sorted(files):
            if (year, st) not in cert:
                continue
            ov = overlay(st, year)
            tables = [(f, table(f, cert[(year, st)])) for f in files[st]]
            for chamber, office in OFFICE.items():
                line = {"year": year, "state": st, "chamber": chamber, "taken": "", "why": "", "file": "", "era": "", "districts": "", "file_vs_certified": "", "on_one_district": "", "on_two_districts": "", "most_split_district": "", "mean_gap_to_overlay": "", "largest_gap": ""}
                report.append(line)
                if not ov or not ov.get(chamber):
                    line["why"] = "no overlay file for the chamber"
                    continue
                era = era_for(ov[chamber], year)
                if not era:
                    line["why"] = "no map era on file for that year"
                    continue
                keys = {norm(k): k for k in ov[chamber][era]}
                best = None
                for f, tb in tables:
                    if tb is None:
                        continue
                    t, pv = tb
                    s = sums(t, pv, office)
                    if not s:
                        continue
                    two = float(pv.D.sum() + pv.R.sum())
                    exact = sum(o[3] for o in s.values()) / cert[(year, st)]
                    split = sum(o[4] for o in s.values()) / cert[(year, st)]
                    cand = dict(f=f, s=s, file=two / cert[(year, st)], exact=exact, split=split, other=float(pv.O.sum()) / (two + float(pv.O.sum())) if two else 0.0)
                    score = lambda c: c["exact"] + 0.5 * c["split"] - abs(1 - c["file"])  # noqa: E731
                    if best is None or score(cand) > score(best):
                        best = cand
                if best is None:
                    line["why"] = "no precinct table holds president and this chamber together"
                    continue
                s = best["s"]
                missing, unknown = sorted(set(keys) - set(s)), sorted(set(s) - set(keys))
                if len(missing) == 1 and len(unknown) == 1 and (missing[0].startswith(unknown[0]) or unknown[0].startswith(missing[0])):
                    s[missing[0]] = s.pop(unknown[0])  # one district under a shortened name ("Berkshire, Hampshire & Franklin")
                worst = max((o[4] / (o[3] + o[4]) if o[3] + o[4] else 0.0) for o in s.values())
                line.update(file=os.path.basename(best["f"]), era=era, districts=f"{len(set(s) & set(keys))} of {len(keys)}", file_vs_certified=f"{best['file']:.4f}", on_one_district=f"{best['exact']:.4f}",
                            on_two_districts=f"{best['split']:.4f}", most_split_district=f"{worst:.2f}")
                if abs(1 - best["file"]) > MIN_FILE:
                    line["why"] = "the table's president votes are not within 0.5% of the certified total"
                    continue
                if abs(best["other"] - cert_other[(year, st)]) > MAX_OTHER_GAP:
                    line["why"] = f"the table's other votes are not the certified ones ({100 * best['other']:.1f}% of the vote, certified {100 * cert_other[(year, st)]:.1f}%): a margin of all votes would be off"
                    continue
                tier = "exact" if best["exact"] >= MIN_EXACT else "nearly exact" if best["exact"] + best["split"] >= MIN_EXACT and best["split"] <= MAX_SPLIT and worst <= MAX_DISTRICT_SPLIT else ""
                if not tier:
                    line["why"] = ("under 99.5% of the vote is placed in a district (seats not up, or uncontested seats left off the table)" if best["exact"] + best["split"] < MIN_EXACT
                                   else f"too much of the vote is on precincts filed under two districts ({100 * best['split']:.1f}% of the state, {100 * worst:.0f}% of one district)")
                    continue
                if set(s) != set(keys):
                    line["why"] = f"the table's districts are not the map's ({len(set(keys) - set(s))} missing, {len(set(s) - set(keys))} unknown)"
                    continue
                gaps, cell = [], {}
                for dn, o in s.items():
                    v = vote(int(round(o[0])), int(round(o[1])), int(round(o[2])), o[4] / (o[3] + o[4]) if o[3] + o[4] else 0.0)
                    was = ov[chamber][era][keys[dn]]
                    was = was.get(str(year)) if year != 2012 else was
                    if was and was.get("demVotes", 0) + was.get("repVotes", 0) and v["demVotes"] + v["repVotes"]:
                        a = 100 * (v["repVotes"] - v["demVotes"]) / (v["repVotes"] + v["demVotes"])
                        b = 100 * (was["repVotes"] - was["demVotes"]) / (was["repVotes"] + was["demVotes"])
                        gaps.append(abs(a - b))
                    cell[keys[dn]] = v
                if gaps:
                    line.update(mean_gap_to_overlay=f"{sum(gaps) / len(gaps):.2f}", largest_gap=f"{max(gaps):.1f}")
                if not gaps or sum(gaps) / len(gaps) > MAX_MEAN_GAP:
                    line["why"] = "the sums are not near the overlay: the table may be on other lines"
                    continue
                line["taken"] = tier
                for k, v in cell.items():
                    docs[st][chamber][era].setdefault(k, {})[str(year)] = v
    taken = [r for r in report if r["taken"]]
    for y in YEARS:
        for ch in OFFICE:
            print(y, ch, "exact:", " ".join(sorted(r["state"] for r in taken if r["year"] == y and r["chamber"] == ch and r["taken"] == "exact")) or "-",
                  "| nearly exact:", " ".join(sorted(r["state"] for r in taken if r["year"] == y and r["chamber"] == ch and r["taken"] != "exact")) or "-")
    why = collections.Counter(r["why"][:60] for r in report if not r["taken"])
    for k, v in why.most_common():
        print(f"  {v:3d}  {k}")
    if not write:
        print("report only: run with --write")
        return
    os.makedirs(OUT, exist_ok=True)
    for f in glob.glob(os.path.join(OUT, "*.json")):
        os.remove(f)
    for st in sorted(docs):
        doc = {ch: {era: {k: docs[st][ch][era][k] for k in sorted(docs[st][ch][era])} for era in sorted(docs[st][ch])} for ch in ("house", "senate") if docs[st].get(ch)}
        with open(os.path.join(OUT, f"{st}.json"), "w") as fh:
            json.dump(doc, fh, indent=1)
            fh.write("\n")
    with open(os.path.join(OUT, "report.csv"), "w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=list(report[0]), lineterminator="\n")
        w.writeheader()
        w.writerows(report)
    print(f"wrote {len(docs)} state files and report.csv to {os.path.relpath(OUT, ROOT)}")


if __name__ == "__main__":
    main()
