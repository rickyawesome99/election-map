#!/usr/bin/env python3
"""County results of the federal special elections, from the "By county" tables in their Wikipedia articles.

Writes data-entry/specials/special_county_results.csv (special id, county, one column per party slot) for every
special whose article has such a table and whose county rows add up to the race total within 1%.
"""
import csv
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import wp

SP = os.path.join(wp.REPO, "data-entry", "specials")
EXTRA = {"S-AL-2017-12-12": "2017 United States Senate special election in Alabama",
         "H-NY-03-2024-02-13": "2024 New York's 3rd congressional district special election",
         "H-NY-26-2024-04-30": "2024 New York's 26th congressional district special election"}


def cell_text(c):
    c = re.sub(r"<ref[^>/]*/>|(?s:<ref.*?</ref>)", "", c)
    c = re.sub(r"\{\{party shading/[^}]*\}\}", "", c)
    # drop leading attributes ("style=... |")
    parts = re.split(r"\|(?![^\[]*\]\])(?![^{]*\}\})", c)
    c = parts[-1]
    return wp.plain(c).strip()


def num(x):
    x = re.sub(r"[^\d]", "", x)
    return int(x) if x else None


def tables(text):
    out = []
    for m in re.finditer(r"(?s)\{\|.*?\n\|\}", text):
        t = m.group(0)
        head = t[:1500]
        if not re.search(r"!\s*(rowspan=\"?2\"?\s*\|)?\s*(County|Parish|Borough|Locality|County/City|Municipality|County or city)", head, re.I):
            continue
        rows = re.split(r"\n\|-[^\n]*", t)
        # header: colspan=2 groups name candidates
        groups = []
        for hm in re.finditer(r"!\s*([^\n]*?colspan=\"?(\d)\"?[^|\n]*\|)\s*([^\n]+)", rows[0] + ("\n" + rows[1] if len(rows) > 1 else "")):
            label = re.sub(r"<br\s*/?>", " | ", hm.group(3))
            groups.append(wp.plain(label))
        if len(groups) < 2:
            continue
        data = []
        for r in rows[1:]:
            cells = [cell_text(c) for c in re.split(r"\n[|!]", "\n" + r.strip()) if c.strip()]
            if len(cells) < 4 or not cells[0] or re.match(r"^(#|%|Totals?)$", cells[0], re.I):
                continue
            if not re.search(r"\d", "".join(cells[1:])):
                continue
            data.append(cells)
        if len(data) >= 1:
            out.append((groups, data))
    return out


def main():
    master = list(csv.DictReader(open(os.path.join(SP, "special_elections.csv"))))
    out, report = [], []
    for s in master:
        if s["office"] not in ("house", "senate") or s["tracked_before"] == "1":
            continue
        art = EXTRA.get(s["id"]) or (s["source_url"].split("/wiki/")[-1].replace("_", " ") if "wikipedia" in s["source_url"] else "")
        if not art:
            continue
        text = wp.get(art)
        dlast = (s["dem_candidate"] or "~").split()[-1].lower().strip(".")
        rlast = (s["rep_candidate"] or "~").split()[-1].lower().strip(".")
        if dlast in ("jr", "sr", "iii", "ii"):
            dlast = s["dem_candidate"].split()[-2].lower().strip(",")
        if rlast in ("jr", "sr", "iii", "ii"):
            rlast = s["rep_candidate"].split()[-2].lower().strip(",")
        best = None
        for groups, data in tables(text):
            g = [x.lower() for x in groups]
            di = next((i for i, x in enumerate(g) if dlast in x), None)
            ri = next((i for i, x in enumerate(g) if rlast in x), None)
            if di is None and ri is None:
                continue
            rows = []
            for cells in data:
                name = re.sub(r"\s*\(part\)|\s*County$|\s*Parish$", "", cells[0]).strip()
                vals = cells[1:]
                dv = num(vals[2 * di]) if di is not None and 2 * di < len(vals) else 0
                rv = num(vals[2 * ri]) if ri is not None and 2 * ri < len(vals) else 0
                tot = num(vals[-1])
                if tot is None or (dv is None and rv is None):
                    continue
                rows.append((name, dv or 0, rv or 0, tot))
            sd, sr = sum(r[1] for r in rows), sum(r[2] for r in rows)
            want_d, want_r = int(s["dem_votes"] or 0), int(s["rep_votes"] or 0)
            ok = rows and abs(sd - want_d) <= max(2, 0.01 * want_d) and abs(sr - want_r) <= max(2, 0.01 * want_r)
            if ok:
                best = rows
        # the table usually lists the runoff last; `best` keeps the last one that reconciles
        if best:
            for name, dv, rv, tot in best:
                out.append({"special_id": s["id"], "county": name, "dem_votes": dv, "rep_votes": rv, "other_votes": max(0, tot - dv - rv), "total_votes": tot})
            report.append((s["id"], len(best)))
    with open(os.path.join(SP, "special_county_results.csv"), "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=["special_id", "county", "dem_votes", "rep_votes", "other_votes", "total_votes"])
        w.writeheader()
        w.writerows(out)
    for r in report:
        print(*r)
    print(len(report), "specials with county results;", len(out), "rows")


if __name__ == "__main__":
    main()
