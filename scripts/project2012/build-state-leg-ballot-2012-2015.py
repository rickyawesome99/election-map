#!/usr/bin/env python3
"""Project 2012, Phase 8: what each state legislative district voted on in 2012-2015, from published figures.

Legislative WAR grades a race against its seat's own vote that year (lib/stateLegWar.ts). From 2016 that vote is
summed from precinct results; no precinct file reaches 2012-2015. Daily Kos Elections published the statewide
races of those years by legislative district, on the lines then in use, in one workbook ("Daily Kos Elections
Statewide Results by LD (public)", Google Sheets id 1YZRfFiCDBEYB7M18fDGLH8IrmyMQGdQKqpOu9lLvmdo, linked from
the-downballot.com/data). This script reads the downloaded tabs (one CSV per tab, as exported) and keeps
President, U.S. Senate, governor and U.S. House for 2012-2015.

A contest is kept only if its district figures add up to the site's own statewide result for that race: both
parties' sums within TOL of the certified votes. That check also settles which column is which party (the sheet
lists the Democrat first, but an independent or a reversed pair would otherwise slip through) and drops a
special election the site files separately. New Hampshire's House tab is exempt from the sum (its floterial
districts overlap the base districts, so the rows sum past the state) and is checked on its Senate tab instead.

Which years a block of districts covers comes from its label ("2014-present Districts", "(2012-2016)",
"2012 Districts"); a tab with no label is the map of the whole decade. Output is keyed by the YEAR of the
legislative election, so the reader needs no era table: state -> chamber -> year -> district -> contests of
that year on the lines of that year, plus the 2012 presidential vote on those lines as P2012.

Input directory: the tabs as `<ST>_house.csv`, `<ST>_senate.csv` or `<ST>_legislative.csv` (one tab for both
chambers: AZ ID ND NJ WA). They are downloaded data: this script only parses them as text.

Usage: python3 -I scripts/project2012/build-state-leg-ballot-2012-2015.py <tab directory> [--write]
Writes data-entry/state-leg-ballot-2012-2015.json and data/stateLegBallot2012.ts.
"""
import csv, glob, json, os, re, sys
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT_JSON = os.path.join(ROOT, "data-entry", "state-leg-ballot-2012-2015.json")
OUT_TS = os.path.join(ROOT, "data", "stateLegBallot2012.ts")
YEARS = (2012, 2013, 2014, 2015)
TOL = 0.03
HEADS = {"HD", "SD", "LD", "AD"}
OVERLAPPING = {("NH", "house")}  # floterial districts: rows do not sum to the state


def num(x):
    x = (x or "").replace(",", "").strip()
    return int(x) if re.fullmatch(r"\d+", x) else None


def certified():
    """(state, year, office) -> (dem votes, rep votes) of the regular race; House = the state's seats summed."""
    out = {}
    def n(v): return int(str(v).replace(",", "") or 0)
    for r in csv.DictReader(open(os.path.join(ROOT, "data-entry", "president_past_results.csv"))):
        out[(r["state_abbr"], int(r["year"]), "P")] = (n(r["dem_votes"]), n(r["rep_votes"]))
    for r in csv.DictReader(open(os.path.join(ROOT, "data-entry", "senate_past_results.csv"))):
        if not r["type"]:
            out[(r["state_abbr"], int(r["year"]), "S")] = (n(r["dem_votes"]), n(r["rep_votes"]))
    for r in csv.DictReader(open(os.path.join(ROOT, "data-entry", "governor_past_results.csv"))):
        if r["type"] == "Regular":
            out[(r["state_abbr"], int(r["year"]), "G")] = (n(r["dem_votes"]), n(r["rep_votes"]))
    house = defaultdict(lambda: [0, 0])
    for r in csv.DictReader(open(os.path.join(ROOT, "data-entry", "house_past_results.csv"))):
        e = house[(r["state_abbr"], int(r["year"]), "H")]
        e[0] += n(r["dem_votes"]); e[1] += n(r["rep_votes"])
    out.update({k: tuple(v) for k, v in house.items()})
    return out


def contest_of(label):
    m = re.match(r"^(20\d\d)\s+(.*)$", re.sub(r"\s+", " ", label.strip()))
    if not m or int(m.group(1)) not in YEARS:
        return None
    year, name = int(m.group(1)), m.group(2).lower()
    if name == "president":
        return year, "P"
    if name == "senate":
        return year, "S"
    if name in ("governor", "gubernatorial") or name.startswith("governor/"):
        return year, "G"
    if re.fullmatch(r"u\.?s\.? rep(resentative)?", name):
        return year, "H"
    return None


def block_years(label):
    """Election years a block's lines served, from its label; None = no label (the whole decade)."""
    m = re.search(r"(20\d\d)\s*-\s*(present|20\d\d|\d\d)\b", label)
    if m:
        a = int(m.group(1)); b = 2099 if m.group(2) == "present" else int(m.group(2)) if len(m.group(2)) == 4 else 2000 + int(m.group(2))
        return {y for y in YEARS if a <= y <= b}
    m = re.search(r"\(?(20\d\d)\)?\s*(Districts)?\s*$", label.strip())
    if m and re.search(r"20\d\d", label):
        y = int(m.group(1))
        return {y} if y in YEARS else set()
    return None


NH_COUNTY = {"Belknap": "BE", "Carroll": "CA", "Cheshire": "CH", "Coos": "CO", "Grafton": "GR", "Hillsborough": "HI", "Merrimack": "ME", "Rockingham": "RO", "Strafford": "ST", "Sullivan": "SU"}
ORDINAL = {"1st": "First", "2nd": "Second", "3rd": "Third", "4th": "Fourth", "5th": "Fifth"}


def site_names(st, chamber, vals):
    """District names as the site's results carry them, where the sheet's differ."""
    if st == "NH" and chamber == "house":
        out = []
        for d, a, b, t in vals:
            m = re.fullmatch(r"(\w+) (\d+)", d)
            out.append((f"{NH_COUNTY[m.group(1)]}{int(m.group(2))}" if m and m.group(1) in NH_COUNTY else d, a, b, t))
        return out
    if st == "MA" and chamber == "senate":
        return [(" ".join(ORDINAL.get(w, w) for w in d.split()), a, b, t) for d, a, b, t in vals]
    if st == "VT" and chamber == "house":
        # The site's results file a town split into sub-districts ("Rutland 5-1" ... "5-4") under one name.
        groups = defaultdict(lambda: [0, 0, 0])
        for d, a, b, t in vals:
            m = re.fullmatch(r"(.+ \d+)-\d+", d)
            if m:
                g = groups[m.group(1)]; g[0] += a; g[1] += b; g[2] += t
        return vals + [(d, *g) for d, g in groups.items()]
    return vals


def blocks_of(path):
    rows = list(csv.reader(open(path, encoding="utf-8")))
    for i in range(len(rows) - 1):
        if rows[i + 1] and rows[i + 1][0].strip() in HEADS:
            label = " ".join(c.strip() for c in rows[i][:4] if c.strip())
            head = rows[i + 1]
            contests = {}
            for j, c in enumerate(rows[i]):
                if j < 4 or not c.strip():
                    continue
                k = contest_of(c)
                if k and j + 2 < len(head) and head[j + 2].strip() == "Total" and not head[j].strip().endswith("%"):
                    contests.setdefault(k, []).append(j)
            body = []
            for r in rows[i + 2:]:
                if not r or not r[0].strip() or r[0].strip().lower().startswith("total") or (len(r) > 1 and r[0].strip() in HEADS):
                    break
                body.append(r)
            yield label, contests, body


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if not args:
        sys.exit(__doc__)
    cert = certified()
    out, report, dropped = {}, [], []
    # A state's Senate tab passes or fails a contest for its overlapping House tab too.
    passed = set()
    files = sorted(glob.glob(os.path.join(args[0], "??_*.csv")), key=lambda p: ("house" in os.path.basename(p), p))
    for path in files:
        st, kind = os.path.basename(path)[:-4].split("_", 1)
        if kind not in ("house", "senate", "legislative"):
            continue
        chambers = ["house", "senate"] if kind == "legislative" else [kind]
        for label, contests, body in blocks_of(path):
            years = block_years(label)
            kept = {}
            for (year, office), cols in sorted(contests.items()):
                if years is not None and year not in years and not (office == "P" and year == 2012):
                    continue
                c = cert.get((st, year, office))
                choice = None
                for j in cols:
                    vals = [(r[0].strip(), num(r[j]), num(r[j + 1]), num(r[j + 2])) for r in body if len(r) > j + 2]
                    vals = [v for v in vals if None not in v[1:] and v[3] > 0]
                    if len(vals) < 0.9 * len(body) or not c:
                        continue
                    a, b = sum(v[1] for v in vals), sum(v[2] for v in vals)
                    ok = lambda x, y: y > 0 and abs(x - y) / y <= TOL
                    if (st, chambers[0]) in OVERLAPPING:
                        if (st, year, office) in passed:
                            choice = (vals, False)
                    elif ok(a, c[0]) and ok(b, c[1]):
                        choice = (vals, False)
                    elif ok(a, c[1]) and ok(b, c[0]):
                        choice = (vals, True)
                    if choice:
                        break
                if not choice:
                    dropped.append(f"{st} {kind} [{label or 'no label'}] {year} {office}: " + ("no statewide race on file" if not c else "district sums do not match the statewide result"))
                    continue
                passed.add((st, year, office))
                kept[(year, office)] = choice
            if not kept:
                continue
            for ch in chambers:
                for y in (YEARS if years is None else sorted(years)):
                    dest = out.setdefault(st, {}).setdefault(ch, {}).setdefault(str(y), {})
                    for (year, office), (vals, swap) in kept.items():
                        if year != y and not (office == "P" and year == 2012):
                            continue
                        key = "P2012" if office == "P" else office
                        if office == "P" and year == y:
                            key = "P"
                        for d, a, b, t in site_names(st, ch, vals):
                            dem, rep = (b, a) if swap else (a, b)
                            e = dest.setdefault(d, {})
                            e[key] = [round(100 * (rep - dem) / t, 2), t]
                            if key == "P":
                                e["P2012"] = e["P"]
            report.append(f"{st} {kind} [{label or 'no label'}] years {'all' if years is None else sorted(years)}: " + ", ".join(f"{y} {o}{' (swapped)' if s else ''}" for (y, o), (_, s) in sorted(kept.items())) + f"; {len(body)} districts")
    # Drop empty year blocks (a year with nothing but P2012 is still useful: the modelled baseline reads it).
    print("\n".join(report))
    print(f"\n{len(dropped)} contests not used:")
    print("\n".join("  " + d for d in dropped))
    cover = defaultdict(int)
    for st, chs in out.items():
        for ch, ys in chs.items():
            for y, ds in ys.items():
                for e in ds.values():
                    for k in e:
                        cover[(y, k)] += 1
    print("\ndistrict-years by contest:", dict(sorted(cover.items())))
    if "--write" in sys.argv:
        json.dump(out, open(OUT_JSON, "w"), sort_keys=True, separators=(",", ":"))
        lines = ["// GENERATED by scripts/project2012/build-state-leg-ballot-2012-2015.py. Do not edit.",
                 "// What each state legislative district voted on in 2012-2015, from Daily Kos Elections' published results by",
                 "// legislative district: state -> chamber -> legislative election year -> district as the source names it ->",
                 "// { P, S, G, H: that year's race; P2012: the 2012 presidential vote on the same lines }, each [margin (R - D, points of the total vote), total votes].",
                 "export type LegBallot2012 = Partial<Record<\"P\" | \"S\" | \"G\" | \"H\" | \"P2012\", [number, number]>>;",
                 "export const stateLegBallot2012: Record<string, Record<string, Record<string, Record<string, LegBallot2012>>>> = " + json.dumps(out, sort_keys=True, separators=(",", ":")) + ";"]
        open(OUT_TS, "w").write("\n".join(lines) + "\n")
        print("wrote", OUT_JSON, "and", OUT_TS)


if __name__ == "__main__":
    main()
