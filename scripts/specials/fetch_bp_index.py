#!/usr/bin/env python3
"""List every state legislative special election, 2012-2026, from Ballotpedia's yearly index pages.

Writes data-entry/specials/state_leg_index.csv: one row per special (office title, district page,
former incumbent and party, primary / general dates). Results are attached by fetch_bp_results.py.
"""
import csv
import html
import os
import re
import sys
from datetime import datetime

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bp

OUT = os.path.join(bp.REPO, "data-entry", "specials", "state_leg_index.csv")


def text(x):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", x))).strip()


def parse_date(s, year):
    s = re.sub(r"\[.*?\]", "", s).strip()
    m = re.search(r"([A-Z][a-z]+)\.? (\d{1,2}),? ?(\d{4})?", s)
    if not m:
        return ""
    y = int(m.group(3) or year)
    for fmt in ("%B %d %Y", "%b %d %Y"):
        try:
            return datetime.strptime(f"{m.group(1)} {m.group(2)} {y}", fmt).strftime("%Y-%m-%d")
        except ValueError:
            pass
    return ""


def rows_for(year):
    s = bp.strip_scripts(bp.get(f"State_legislative_special_elections,_{year}"))
    out = []
    for table in re.findall(r"(?s)<table[^>]*>.*?</table>", s):
        if "Former incumbent" not in table and "Former Incumbent" not in table:
            continue
        heads = None
        for tr in re.findall(r"(?s)<tr[^>]*>(.*?)</tr>", table):
            ths = re.findall(r"(?s)<th[^>]*>(.*?)</th>", tr)
            if ths and len(ths) >= 4:
                heads = [text(h).lower() for h in ths]
                continue
            tds = re.findall(r"(?s)<td[^>]*>(.*?)</td>", tr)
            if not heads or len(tds) < len(heads):
                continue
            rec = dict(zip(heads, tds))
            office_html = rec.get("office", "")
            m = re.search(r'href="/([^"#]+)"', office_html)
            inc = text(rec.get("former incumbent", ""))
            pm = re.search(r"\(([^)]*)\)\s*$", inc)
            gen = next((v for k, v in rec.items() if k.startswith("general")), "")
            pri = next((v for k, v in rec.items() if k.startswith("primary")), "")
            out.append({
                "index_year": year,
                "office": text(office_html),
                "page": html.unescape(m.group(1)) if m else "",
                "former_incumbent": re.sub(r"\s*\([^)]*\)\s*$", "", inc),
                "former_party": pm.group(1) if pm else "",
                "primary_date": parse_date(text(pri), year),
                "general_date": parse_date(text(gen), year),
                "general_raw": text(gen),
                "state_page": html.unescape((re.search(r'href="/([^"#]+)"', gen) or [None, ""])[1]),
            })
    return out


def main():
    allrows = []
    for year in range(2012, 2027):
        r = rows_for(year)
        print(year, len(r))
        allrows += r
    with open(OUT, "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(allrows[0].keys()))
        w.writeheader()
        w.writerows(allrows)
    print("wrote", len(allrows), OUT)


if __name__ == "__main__":
    main()
