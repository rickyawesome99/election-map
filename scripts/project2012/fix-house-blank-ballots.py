#!/usr/bin/env python3
"""U.S. House 2012 and 2014, NY, MA, ME, HI and WY: take blank and void ballots out of the total.

The MIT Election Lab file (data-entry/house_past_results_pre2016/) counts them in these five states, which
shrinks every margin (NY-15 2012: D+83 instead of D+94). From 2016 on the site's totals are votes for
candidates, write-ins included. This puts 2012 and 2014 on the same footing.

  New York       State Board of Elections, "Rep. in Congress Election Returns" (congress.txt from the 2012 PDF,
                 congress.xlsx 2014, in data-entry/precincts/raw/official/ny/): Total - Blank - Void, by county.
  Massachusetts  the state canvass by town, summed to counties in data-entry/house_county_2012_2014/ma_{year}.csv.
  Maine          Secretary of State tabulations by town (raw/official/me/): every column but Blank.
  Hawaii         Office of Elections media file (raw/official/hi/): the candidates' votes; no write-ins there.
  Wyoming        Secretary of State county workbooks (raw/official/wy/): every column but Over and Under Votes.

For the last three the new total is the two major candidates on file plus the official votes for everyone else, so
Maine's 2nd in 2014, 12 votes a side above the tabulation, keeps its later count.

Changes total, dem_pct, rep_pct and margin in house_past_results.csv and in the pre-2016 file the backtest reads;
never a candidate's votes. New York 2014's county rows and Honolulu's 2012 row for HI-01 carried the blanks as "other"
and are corrected in house_district_county_results_2012_2014.csv and county_house_results_{year}.csv. Idempotent.

  python3 scripts/project2012/fix-house-blank-ballots.py [--write]
then node data-entry/build.js and python3 scripts/generate-county-house-data.py.
Run it again after build-house-county-2012-2014.py or merge-statewide-totals.py.
"""
import collections, csv, glob, io, os, re, sys
import openpyxl
import pandas as pd

DE = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "data-entry")
OFFICIAL = os.path.join(DE, "precincts", "raw", "official")
NY = os.path.join(OFFICIAL, "ny")
HEAD = re.compile(r"^\s*(\d+)(?:st|nd|rd|th)\s+CONGRESSIONAL DISTRICT")
num = lambda x: int(float(str(x or 0).replace(",", "") or 0))


def new_york():
    """(year, district) -> {county: valid votes}, and (year, district) -> the votes of the RECAP line."""
    valid, recap = collections.defaultdict(dict), {}
    d = None
    for line in open(os.path.join(NY, "2012", "congress.txt"), encoding="utf-8"):
        m = HEAD.match(line)
        if m:
            d = int(m.group(1))
        elif d and line.startswith("RECAP"):
            recap[2012, d] = [num(x) for x in re.findall(r"[\d,]+", line[5:])]
        elif d and (m := re.match(r"\s*(?:Part of )?([A-Z][A-Za-z. ]*?)\*?\s{2,}([\d, ]+)$", line)) and m.group(1) != "Total":
            v = [num(x) for x in m.group(2).split()]
            subtotal, total = v[-2:]
            # ... Blank, Void, Scattering, Subtotal, Total; an empty Void cell leaves one number fewer.
            scattering = v[-3]
            if v[-5] + v[-4] + scattering != subtotal and v[-4] + scattering != subtotal:
                sys.exit(f"NY 2012 {d}: {line}")
            valid[2012, d][m.group(1)] = total - subtotal + scattering
    d = cols = None
    ws = openpyxl.load_workbook(os.path.join(NY, "2014", "congress.xlsx"), data_only=True).worksheets[0]
    for row in ws.iter_rows(values_only=True):
        c = str(row[0] or "").strip()
        m = HEAD.match(c)
        if m:
            d, cols = int(m.group(1)), None
        elif c == "County":
            cols = {str(x).strip(): i for i, x in enumerate(row) if x}
        elif c == "RECAP":
            recap[2014, d], cols = [num(x) for x in row[1:] if x], None
        elif cols and c and c != "Total" and row[cols["Total"]]:
            b, v, s, sub, t = (num(row[cols[k]]) for k in ("Blank", "Void", "Scattering", "Subtotal", "Total"))
            if b + v + s != sub:
                sys.exit(f"NY 2014 {d}: {row}")
            valid[2014, d][re.sub(r"^Part of\s+", "", c).rstrip("* ")] = t - b - v
    return valid, recap


def massachusetts():
    out = collections.defaultdict(int)
    for year in (2012, 2014):
        for r in csv.DictReader(open(os.path.join(DE, "house_county_2012_2014", f"ma_{year}.csv"), encoding="utf-8")):
            out[year, int(r["district"])] += num(r["votes"])
    return out


def three_states():
    """(state, year, district) -> (Democrat, Republican, everyone else), from the official files."""
    out = {}
    for year, book, sheet, d in ((2012, "cg1.xls", 0, 1), (2012, "cg2.xls", 0, 2), (2014, "congress.xlsx", "CG1", 1), (2014, "congress.xlsx", "CG2", 2)):
        g = pd.read_excel(os.path.join(OFFICIAL, "me", str(year), book), sheet_name=sheet, header=None, dtype=str).fillna("")
        h = next(i for i in range(10) if sum("," in x for x in g.iloc[i, 1:]) >= 2)
        last = g[g[0].str.contains(r"(?i)^(?:District \d )?Totals?$")].iloc[-1]
        v, blank, total = collections.Counter(), 0, 0
        for j in range(1, g.shape[1]):
            name = g.iat[h, j].strip()
            if "," in name or name == "Others":
                v[{"Republican": "R", "Democrat": "D"}.get(g.iat[h + 2, j].strip(), "O")] += num(last[j])
            elif name.lower() == "blank":
                blank = num(last[j])
            elif name.lower().startswith("total"):
                total = num(last[j])
        if sum(v.values()) + blank != total:
            sys.exit(f"ME-{d} {year}: {v} + {blank} is not {total}")
        out["ME", year, d] = (v["D"], v["R"], v["O"])
    for year in (2012, 2014):
        t = collections.defaultdict(collections.Counter)
        for r in csv.DictReader(open(os.path.join(OFFICIAL, "hi", f"{year}_media.txt"), encoding="utf-8", errors="replace")):
            m = re.match(r"U\.?S\.? Representative, Dist\w*\.?\s*(1|2|II|I)\b", r["Contest_title"])
            if m:
                t[{"I": 1, "II": 2}.get(m.group(1)) or int(m.group(1))][{"DEM": "D", "REP": "R"}.get(r["Choice_party"], "O")] += sum(num(r[k]) for k in ("Absentee_votes", "Early_votes", "Election_Votes"))
        for d, v in t.items():
            out["HI", year, d] = (v["D"], v["R"], v["O"])
        v, books = collections.Counter(), sorted(glob.glob(os.path.join(OFFICIAL, "wy", str(year), "*_County_General_PbP.xlsx")))
        if len(books) != 23:
            sys.exit(f"WY {year}: {len(books)} counties")
        for f in books:
            g, contest = pd.read_excel(f, header=None, dtype=str).fillna(""), ""
            rows = [i for i in range(2, len(g)) if g.iat[i, 0].strip() and not g.iat[i, 0].strip().lower().startswith("total")]
            for j in range(1, g.shape[1]):
                contest = g.iat[0, j].strip() or contest
                name = re.sub(r"\s+", " ", g.iat[1, j]).strip()
                if re.search(r"(?i)united\s+states\s+representative", contest) and name and not re.match(r"(?i)(over|under)\s*votes", name):
                    v["D" if name.endswith("(D)") else "R" if name.endswith("(R)") else "O"] += sum(num(g.iat[i, j].strip()) for i in rows)
        out["WY", year, 1] = (v["D"], v["R"], v["O"])
    return out


def edit(name, change, write):
    """Rewrites only the lines `change(row)` alters, so the rest of the file stays byte for byte."""
    path = os.path.join(DE, name)
    raw = open(path, encoding="utf-8", newline="").read()
    lines = raw.splitlines(keepends=True)
    head, n = next(csv.reader([lines[0].lstrip("﻿")])), 0
    for i in range(1, len(lines)):
        row = dict(zip(head, next(csv.reader([lines[i]]))))
        before = dict(row)
        change(row)
        if row != before:
            buf = io.StringIO()
            csv.writer(buf, lineterminator="").writerow([row[h] for h in head])
            lines[i] = buf.getvalue() + ("\r\n" if lines[i].endswith("\r\n") else "\n" if lines[i].endswith("\n") else "")
            n += 1
    if write:
        open(path, "w", encoding="utf-8", newline="").write("".join(lines))
    print(f"{name}: {n} rows {'changed' if write else 'would change'}")


def main():
    write = "--write" in sys.argv
    ny, recap = new_york()
    totals = {("NY", *k): sum(v.values()) for k, v in ny.items()} | {("MA", *k): v for k, v in massachusetts().items()}
    three = three_states()
    if len(totals) != 72 or len(three) != 10:
        sys.exit(f"expected 72 + 10 district-years, read {len(totals)} + {len(three)}")

    def past(row):
        if row["year"] not in ("2012", "2014") or row["state_abbr"] not in ("NY", "MA", "ME", "HI", "WY"):
            return
        y, d = int(row["year"]), int(row["district_name"].split("-")[1])
        dem, rep, key = num(row["dem_votes"]), num(row["rep_votes"]), (row["state_abbr"], y, d)
        total = totals[key] if key in totals else dem + rep + three[key][2]
        if key in three and (dem, rep) != three[key][:2]:
            print(f"  note {row['district_name']} {y}: {dem} / {rep} on file, official {three[key]}")
        if dem + rep > total or total > num(row["total_votes"]):
            sys.exit(f"{row['district_name']} {y}: {dem} + {rep}, total {row['total_votes']} -> {total}")
        if row["state_abbr"] == "NY" and any(v and v not in recap[y, d] for v in (dem, rep)):
            print(f"  note {row['district_name']} {y}: {dem} / {rep} on file, certified {recap[y, d]}")
        dp, rp = round(100 * dem / total, 2), round(100 * rep / total, 2)
        new = {"dem_pct": dp, "rep_pct": rp, "margin": round(rp - dp, 2), "total_votes": total}
        row.update({k: str(v) for k, v in new.items() if float(row[k] or 0) != v})

    edit("house_past_results.csv", past, write)
    edit("house_past_results_pre2016/house_past_results_2012_2014.csv", past, write)

    removed, seen = collections.Counter(), set()

    def by_district(row):
        if (row["year"], row["state"], row["district"]) == ("2012", "HI", "1"):
            total = num(row["dem"]) + num(row["gop"]) + three["HI", 2012, 1][2]
            removed[2012, row["county_fips"]] += num(row["total"]) - total
            row.update(oth=str(three["HI", 2012, 1][2]), total=str(total))
        if row["year"] != "2014" or row["state"] != "NY":
            return
        d, county = int(row["district"]), row["county_name"]
        total = ny[2014, d][county]
        seen.add((d, county))
        oth = total - num(row["dem"]) - num(row["gop"])
        if oth < 0:
            sys.exit(f"NY-{d} 2014 {county}: other {oth}")
        removed[2014, row["county_fips"]] += num(row["total"]) - total
        row.update(oth=str(oth), total=str(total))

    def by_county(year):
        def change(row):
            cut = removed[year, row["county_id"]]
            if cut:
                row.update({k: str(num(row[k]) - cut) for k in (f"oth_{year}", f"total_{year}")})
        return change

    edit("house_district_county_results_2012_2014.csv", by_district, write)
    missing = {(d, c) for (y, d), v in ny.items() if y == 2014 for c in v} - seen
    if missing:
        sys.exit(f"official county rows with no row on file: {missing}")
    for year in (2012, 2014):
        edit(f"county_house_results_{year}.csv", by_county(year), write)


main()
