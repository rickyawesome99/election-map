#!/usr/bin/env python3
"""Download (cached) the Ballotpedia pages behind state_leg_index.csv.

Ballotpedia throttles hard, so the order matters: the per-state yearly pages first (2018 on they carry every
special's vote table), then the district pages of the earlier specials, whose counts are only there.
"""
import csv
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bp

rows = list(csv.DictReader(open(os.path.join(bp.REPO, "data-entry", "specials", "state_leg_index.csv"))))
rows = [r for r in rows if not ((r["general_date"] or r["primary_date"]) and (r["general_date"] or r["primary_date"]) < "2012-11-06")]
first, second, third = [], [], []
for r in rows:
    y = int((r["general_date"] or r["primary_date"] or r["index_year"])[:4])
    if r["state_page"] and y >= 2018 and r["state_page"] not in first:
        first.append(r["state_page"])
    if r["page"] and y < 2018 and r["page"] not in second:
        second.append(r["page"])
    if r["page"] and y >= 2018 and r["page"] not in third:
        third.append(r["page"])
only = sys.argv[1:] or ["1", "2"]
pages = (first if "1" in only else []) + (second if "2" in only else []) + (third if "3" in only else [])
todo = [p for p in pages if not os.path.exists(bp.cache_path(p))]
print(len(pages), "pages;", len(todo), "to fetch", flush=True)
bad = 0
for i, p in enumerate(todo):
    if not bp.get(p, pause=4.0):
        bad += 1
        print("MISSING", p, flush=True)
    if i % 25 == 0:
        print(i, flush=True)
print("done; missing", bad)
