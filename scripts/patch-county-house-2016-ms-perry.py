#!/usr/bin/env python3
"""
Corrects Perry County, MS (28111) in the 2016 House county files (MS-04).

MIT Election Lab's 2016 precinct file gives Perry County's votes for Steven Palazzo (R) to
Shawn O'Hara (Reform) and O'Hara's to Palazzo: Palazzo 337, O'Hara 3,762 in a county Palazzo
carried with 3,803 in 2012 and 3,003 in 2018. The site's district sum was 3,425 Republican votes
short of the certified 181,323 and 3,425 over on other votes, which is exactly 3,762 - 337.
With the two swapped back the district sums to the certified totals for all three columns.

  before: dem 1102, gop  337, oth 3907 (O'Hara 3762 + McCluskey 145), total 5346
  after:  dem 1102, gop 3762, oth  482 (O'Hara  337 + McCluskey 145), total 5346

Run from project root: python3 scripts/patch-county-house-2016-ms-perry.py
then: python3 scripts/generate-county-house-data.py
"""
import csv, os

ROOT = os.path.join(os.path.dirname(__file__), "..")
OLD, NEW = {"dem": "1102", "gop": "337", "oth": "3907"}, {"dem": "1102", "gop": "3762", "oth": "482"}

def patch(path, is_row, cols):
    with open(path, newline="") as f:
        rd = csv.DictReader(f); fields = rd.fieldnames; rows = list(rd)
    hits = [r for r in rows if is_row(r)]
    assert len(hits) == 1, (path, len(hits))
    r = hits[0]
    if all(r[cols[k]] == NEW[k] for k in NEW): print(f"{os.path.basename(path)}: already corrected"); return
    assert all(r[cols[k]] == OLD[k] for k in OLD), (path, r)
    for k in NEW: r[cols[k]] = NEW[k]
    with open(path, "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=fields)  # these files use CRLF, the csv module default; w.writeheader(); w.writerows(rows)
    print(f"{os.path.basename(path)}: corrected")

patch(os.path.join(ROOT, "data-entry/county_house_results_2016.csv"), lambda r: r["county_id"] == "28111", {"dem": "dem_2016", "gop": "gop_2016", "oth": "oth_2016"})
patch(os.path.join(ROOT, "data-entry/house_district_county_results.csv"), lambda r: r["year"] == "2016" and r["state"] == "MS" and r["county_fips"] == "28111", {"dem": "dem", "gop": "gop", "oth": "oth"})
