#!/usr/bin/env python3
"""U.S. House special elections since the November 2012 general, from Wikipedia's list article.

Writes data-entry/specials/house_specials_list.csv (district, vacancy, winner, decisive date, article).
"""
import csv
import os
import re
import sys
from datetime import datetime

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import wp

OUT = os.path.join(wp.REPO, "data-entry", "specials", "house_specials_list.csv")


def main():
    t = wp.get("List of special elections to the United States House of Representatives")
    t = t[: t.index("== Summary ==")]
    rows = []
    for blk in t.split("\n|-")[1:]:
        m = re.search(r"\{\{ushr\|([A-Z]{2})\|(\d+|AL)\|", blk)
        d = re.search(r"\[\[([^\]|]+)\|([A-Z][a-z]+ \d{1,2}, \d{4})\]\]", blk)
        if not m or not d:
            continue
        date = datetime.strptime(d.group(2), "%B %d, %Y").strftime("%Y-%m-%d")
        if date < "2012-11-06":
            continue
        cells = []
        for line in blk.split("\n"):
            if not line.startswith("|") or "{{ushr" in line or "USCongressOrdinal" in line and "{{ushr" not in line:
                continue
            line = re.sub(r"^\|\s*(?:nowrap\s*\|)?", "", line)
            line = re.sub(r"\{\{Party cell\|[^}]*\}\}\s*\|", "", line)
            cells.append(line.strip())
        who = wp.plain
        note = re.search(r"\{\{efn\|(.*?)\}\}\s*$", blk, re.S)
        rows.append({
            "state": m.group(1), "district": m.group(2), "date": date,
            "vacated_by": who(cells[0]), "reason": who(cells[1]), "winner": who(cells[2]),
            "article": d.group(1), "note": wp.plain(note.group(1)) if note else "",
        })
    rows.sort(key=lambda r: r["date"])
    with open(OUT, "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)
    for r in rows:
        print(r["date"], f'{r["state"]}-{r["district"]}', "|", r["winner"], "|", r["article"])
    print(len(rows))


if __name__ == "__main__":
    main()
