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

The 2012 presidential vote by district is also written as a district store of the standard
(data-entry/state-leg-pres-2012-published/{ST}.json, store leg_pres2012_published): chamber -> map era (the
era lib/stateLegWar.ts reads for the legislative year: data/stateLegHistoricalMaps.ts, else "current") ->
district (the overlay's code where the names agree) -> {"2012": votes}. Where several legislative years sit
on one era, the first year's figure is kept.

The statewide check reads the standard's race files (data/generated/standard-cache/past-file-rows.json).

Usage: python3 -I scripts/project2012/build-state-leg-ballot-2012-2015.py <tab directory> [--write]
Writes data-entry/state-leg-ballot-2012-2015.json, data-entry/state-leg-pres-2012-published/ (the standard's
store) and the archived archive/state-leg-ballot-2012/data/stateLegBallot2012.ts.
"""
import csv, glob, json, os, re, sys
from decimal import Decimal, ROUND_HALF_UP
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT_JSON = os.path.join(ROOT, "data-entry", "state-leg-ballot-2012-2015.json")
OUT_TS = os.path.join(ROOT, "archive", "state-leg-ballot-2012", "data", "stateLegBallot2012.ts")  # archived 2027-01-01: no page reads it
YEARS = (2012, 2013, 2014, 2015)
OUT_PUB = os.path.join(ROOT, "data-entry", "state-leg-pres-2012-published")
HIST_TS = os.path.join(ROOT, "data", "stateLegHistoricalMaps.ts")
TOL = 0.03
HEADS = {"HD", "SD", "LD", "AD"}
OVERLAPPING = {("NH", "house")}  # floterial districts: rows do not sum to the state


def num(x):
    x = (x or "").replace(",", "").strip()
    return int(x) if re.fullmatch(r"\d+", x) else None


def certified():
    """(state, year, office) -> (dem votes, rep votes) of the regular race, from the standard; House = the state's seats summed."""
    out = {}
    def n(v): return int(str(v).replace(",", "") or 0)
    rows = json.load(open(os.path.join(ROOT, "data", "generated", "standard-cache", "past-file-rows.json")))
    for r in rows["president"]:
        out[(r["state_abbr"], int(r["year"]), "P")] = (n(r["dem_votes"]), n(r["rep_votes"]))
    for r in rows["senate"]:
        if not r["type"]:
            out[(r["state_abbr"], int(r["year"]), "S")] = (n(r["dem_votes"]), n(r["rep_votes"]))
    for r in rows["governor"]:
        if r["type"] == "Regular":
            out[(r["state_abbr"], int(r["year"]), "G")] = (n(r["dem_votes"]), n(r["rep_votes"]))
    house = defaultdict(lambda: [0, 0])
    for r in rows["house"]:
        e = house[(r["state_abbr"], int(r["year"]), "H")]
        e[0] += n(r["dem_votes"]); e[1] += n(r["rep_votes"])
    out.update({k: tuple(v) for k, v in house.items()})
    return out


def fixed1(v):
    return float(Decimal(v).quantize(Decimal("0.1"), rounding=ROUND_HALF_UP))


def hist_maps():
    text = open(HIST_TS).read()
    body = text[text.index("{", text.index("export const")):]
    return json.loads(body[: body.rindex("}") + 1])


def norm(code):
    return re.sub(r"[^a-z0-9]", "", re.sub(r"\band\b", "", code.lower()))


def overlay_codes(st, ch, era):
    """The overlay's district codes for a chamber's era, by normalized name."""
    for folder in ("state-leg-pres-2012-by-era", "state-leg-pres-by-era"):
        path = os.path.join(ROOT, "data-entry", folder, f"{st}.json")
        if os.path.exists(path):
            rows = (json.load(open(path)).get(ch) or {}).get(era)
            if rows:
                return {norm(k): k for k in rows}
    return {}


def published_store(pres2012):
    """pres2012: (st, ch, legislative year) -> [(district, dem, rep, total)] -> {st: {ch: {era: {code: {"2012": votes}}}}}."""
    hist, out, same, differ, short, dropped = hist_maps(), {}, 0, 0, 0, defaultdict(int)
    for (st, ch, y) in sorted(pres2012):
        index = (hist.get(st) or {}).get(ch) or {}
        # a year with no election of the chamber is not in the map index: the lines of the year before it, else of
        # the next one (Louisiana, New Jersey and Virginia vote in odd years)
        yy = next((z for z in list(range(y, 2010, -1)) + list(range(y + 1, 2020)) if str(z) in index), None)
        era = str(index[str(yy)]) if yy is not None else "current"
        codes = overlay_codes(st, ch, era)
        dest = out.setdefault(st, {}).setdefault(ch, {}).setdefault(era, {})
        for d, dem, rep, t in pres2012[(st, ch, y)]:
            code = codes.get(norm(d), d)
            if codes and code not in codes.values():  # not a district of that map's list (New Hampshire's floterials)
                dropped[f"{st} {ch}"] += 1
                continue
            if t < dem + rep:
                short += 1; t = dem + rep
            dp, rp = (fixed1(100 * dem / t), fixed1(100 * rep / t)) if t else (0.0, 0.0)
            v = {"demVotes": dem, "repVotes": rep, "othVotes": t - dem - rep, "totalVotes": t, "demPct": dp, "repPct": rp, "margin": fixed1(Decimal(str(rp)) - Decimal(str(dp)))}
            if code in dest:
                same += dest[code]["2012"] == v; differ += dest[code]["2012"] != v
                continue
            dest[code] = {"2012": v}
    print(f"published 2012 store: {sum(len(r) for c in out.values() for e in c.values() for r in e.values())} districts; later years on an era already held: {same} same, {differ} differ (first year kept); {short} with a total below the two parties' votes (total set to their sum); not on the map's district list: {dict(dropped)}")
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
    pres2012 = defaultdict(list)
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
                            if office == "P" and year == 2012:
                                pres2012[(st, ch, y)].append((d, dem, rep, t))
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
        pub = published_store(pres2012)
        os.makedirs(OUT_PUB, exist_ok=True)
        for f in glob.glob(os.path.join(OUT_PUB, "*.json")):
            os.remove(f)
        for st, doc in pub.items():
            json.dump(doc, open(os.path.join(OUT_PUB, f"{st}.json"), "w"), sort_keys=True, indent=1)
        print("wrote", OUT_JSON, OUT_TS, "and", OUT_PUB)


if __name__ == "__main__":
    main()
