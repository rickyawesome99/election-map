#!/usr/bin/env python3
"""Mississippi's county recapitulation sheets, 2012, 2014 and 2015: scanned pages → votes by precinct.

The state posts no precinct file for these years, only each county's "Official Recapitulation" as faxed scans
(raw/official/ms/{year}/recaps/{County}.pdf). scripts/precincts/ocr_pdf.swift reads the pages into words with
positions (raw/official/ms/ocr/{year}/{County}.jsonl); this script puts the words back into the form's table
(candidates down the side, precincts across, a TOTAL column at the end) and checks every county against the state's
certified county figures. Figures the reader got wrong and a person read off the page are in FIXES (ms_recap_fixes.json).

  python3 scripts/precincts/read_ms_recaps.py YEAR [County ...] [-v]
"""
from __future__ import annotations

import csv
import difflib
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
MS = ROOT / "data-entry" / "precincts" / "raw" / "official" / "ms"
PARTY = {"DEMOCRAT": "DEMOCRAT", "REPUBLICAN": "REPUBLICAN", "REFORM": "REFORM", "LIBERTARIAN": "LIBERTARIAN", "CONSTITUTION": "CONSTITUTION",
         "GREEN": "GREEN", "INDEPENDENT": "INDEPENDENT"}
TOP = {2012: [("PRES", "", "BARACK OBAMA", "DEMOCRAT"), ("PRES", "", "MITT ROMNEY", "REPUBLICAN"), ("PRES", "", "VIRGIL GOODE", "CONSTITUTION"),
              ("PRES", "", "GARY JOHNSON", "LIBERTARIAN"), ("PRES", "", "JILL STEIN", "GREEN"), ("PRES", "", "BARBARA DALE WASHER", "REFORM"),
              ("USS", "", "ALBERT N. GORE JR.", "DEMOCRAT"), ("USS", "", "ROGER F. WICKER", "REPUBLICAN"), ("USS", "", "THOMAS CRAMER", "CONSTITUTION"),
              ("USS", "", "SHAWN O'HARA", "REFORM")]}


def races(year: int) -> list[tuple[str, str, str, str]]:
    """(office, district, candidate, party) of the federal contests, named as in the state's certified files."""
    df = pd.read_parquet(ROOT / "data-entry" / "precincts" / "raw" / "medsl" / str(year) / "by_state" / "MS.official.parquet")
    df = df[df["office"].isin(["USS", "USH", "GOV"]) & (df["votes"] > 0)]
    return TOP.get(year, []) + sorted(set(zip(df["office"], df["district"], df["candidate"], df["party"])))


def certified(year: int) -> dict[tuple[str, str, str, str], int]:
    """(county fips, office, district, candidate) → certified votes, for the candidates the state's county files hold;
    the site's own county rows stand in for the 2012 president and Senate (Democrat and Republican only)."""
    out: dict = {}
    df = pd.read_parquet(ROOT / "data-entry" / "precincts" / "raw" / "medsl" / str(year) / "by_state" / "MS.official.parquet")
    for c, o, d, k, v in zip(df["county"], df["office"], df["district"], df["candidate"], df["votes"]):
        if o in ("USS", "USH", "GOV"):
            out[(c, o, d, k)] = out.get((c, o, d, k), 0) + int(v)
    if year == 2012:
        with open(ROOT / "data" / "county_presidential_results_2008_2024.csv", newline="") as fh:
            for r in csv.DictReader(fh):
                if r["state"] == "MS":
                    out[(r["county_id"].zfill(5), "PRES", "", "BARACK OBAMA")], out[(r["county_id"].zfill(5), "PRES", "", "MITT ROMNEY")] = int(r["dem_2012"]), int(r["gop_2012"])
        with open(ROOT / "data-entry" / "county_senate_results_2012.csv", newline="") as fh:
            for r in csv.DictReader(fh):
                if r["state"] == "MS":
                    out[(r["county_id"].zfill(5), "USS", "", "ALBERT N. GORE JR.")], out[(r["county_id"].zfill(5), "USS", "", "ROGER F. WICKER")] = int(r["dem_2012"]), int(r["gop_2012"])
    return out


def words(page: dict) -> tuple[list[dict], list[dict]]:
    """The page's words with the scan's tilt taken out: the slope that stacks them into the sharpest lines."""
    ws = [{"t": w[0], "x": w[1], "w": w[3], "cx": w[1] + w[3] / 2, "cy": w[2] + w[4] / 2, "h": w[4], "line": w[6]} for w in page["words"]]
    # the page read again a quarter turn on, put back into the upright page's coordinates: x is the line, y the start
    side = [{"t": w[0], "cx": w[2] + w[4] / 2, "cy": page["h"] - w[1] - w[3] / 2, "len": w[3], "line": w[6]} for w in page.get("side", [])]
    if not ws:
        return ws, side
    x, y = np.array([w["cx"] for w in ws]), np.array([w["cy"] for w in ws])
    best = max((((np.bincount(((y - k * x + 400) / 7).astype(int).clip(0)) ** 2).sum(), -abs(k), k) for k in np.linspace(-0.03, 0.03, 121)))[2]
    mid = page["w"] / 2
    for w in ws + side:
        w["cy"] -= best * (w["cx"] - mid)
    return ws, side


NUM = re.compile(r"[\dOolISB,.xX*-]+")


def number(t: str) -> int | None:
    t = t.strip("|]![(){}'\"“”_~").replace(",", "").replace(".", "")
    if re.fullmatch(r"[xX*-]+", t):
        return -1
    t = t.replace("O", "0").replace("o", "0").replace("l", "1").replace("I", "1").replace("S", "5").replace("B", "8")
    return int(t) if t.isdigit() else None


def table(page: dict, runs: list | tuple = ()) -> dict | None:
    """One page of the form: {"rows": [(y, label, party, {col: votes})], "cols": [x], "names": [str], "heads": [(y, text)]}."""
    ws, side = words(page)
    pty = []
    for w in ws:
        t = re.sub(r"[^A-Z]", "", w["t"].upper())
        if len(t) >= 4:
            p = max(PARTY, key=lambda q: difflib.SequenceMatcher(None, t, q).ratio())
            if difflib.SequenceMatcher(None, t, p).ratio() >= 0.78:
                pty.append((w, p))
    if len(pty) < 2:
        return None
    px = float(np.median([w["x"] + w["w"] for w, _ in pty]))
    pty = [(w, p) for w, p in pty if abs(w["x"] + w["w"] - px) < 90]
    # a row whose party did not read is known by the candidate's surname
    for w in ws:
        t = re.sub(r"[^A-Z]", "", w["t"].upper())
        if len(t) < 4 or w["cx"] > px - 200:
            continue
        for r in runs:
            sur = re.sub(r"[^A-Z]", "", [q for q in r[2].split() if q.strip(".") not in ("JR", "SR")][-1])
            if difflib.SequenceMatcher(None, t, sur).ratio() > 0.85 and all(abs(v["cy"] - w["cy"]) > 28 for v, _ in pty):
                pty.append(({**w, "x": px - 150, "w": 150, "cx": px - 75}, r[3]))
                break
    top = min(w["cy"] for w, _ in pty)
    # columns: x-centres of the figures standing on the party rows
    vals = [(w, number(w["t"])) for w in ws if w["x"] > px + 15 and NUM.fullmatch(w["t"].strip("|]![(){}'\"“”_~")) and number(w["t"]) is not None and w["cy"] > top - 15]
    if len(vals) < 4:
        return None
    xs = sorted(w["cx"] for w, _ in vals)
    cols: list[list[float]] = []
    for x in xs:
        if cols and x - cols[-1][-1] < 42:
            cols[-1].append(x)
        else:
            cols.append([x])
    cx = [float(np.median(c)) for c in cols if len(c) >= min(3, len(pty))]
    if not cx:
        return None
    rows = []
    for w, p in sorted(pty, key=lambda q: q[0]["cy"]):
        if rows and abs(rows[-1][0] - w["cy"]) < 14:  # the same line in another read of the page
            continue
        label = " ".join(v["t"] for v in sorted((v for v in ws if v["cx"] < w["x"] and abs(v["cy"] - w["cy"]) < 14), key=lambda v: v["x"]))
        cells: dict[int, list[int]] = {}
        off = 0.0  # the row is followed from left to right, since a faxed line bends
        for c, x in enumerate(cx):
            near = [(v["cy"] - w["cy"], n) for v, n in vals if abs(v["cx"] - x) < 60 and abs(v["cy"] - w["cy"] - off) < 17]
            if near:
                cells[c] = [n for _, n in near]
                off = 0.5 * off + 0.5 * float(np.median([d for d, _ in near]))
        rows.append((w["cy"], label, p, cells))
    # precinct names stand between "Names of Election Precincts" and the first contest heading
    nl = [w["cy"] for w in ws if re.search(r"^Precincts?$", w["t"]) and w["cx"] > px and w["cy"] < top - 60]
    y0 = min(nl) + 12 if nl else top - 420
    gap = np.diff(cx).min() if len(cx) > 1 else 190
    names = []
    for c, x in enumerate(cx):
        lo, hi = (x + (cx[c - 1] if c else x - gap)) / 2, (x + (cx[c + 1] if c + 1 < len(cx) else x + gap)) / 2
        lines: list[list[dict]] = []
        for w in sorted((w for w in side if y0 + 18 < w["cy"] < top - 30 and lo < w["cx"] < hi and w["t"] != "|"), key=lambda w: w["cx"]):
            if lines and abs(w["cx"] - lines[-1][0]["cx"]) < 16:
                lines[-1].append(w)
            else:
                lines.append([w])
        nm = " ".join(w["t"] for l in lines for w in sorted(l, key=lambda w: -w["cy"]))
        flat = " ".join(w["t"] for w in sorted((w for w in ws if y0 < w["cy"] < top - 30 and lo < w["cx"] < hi), key=lambda w: (round(w["cy"] / 20), w["x"])))
        names.append("TOTAL" if re.search(r"\bTOTALS?\b", flat + " " + nm, re.I) else nm or "?" + flat)
    heads: list[tuple[float, str]] = []
    for w in sorted((w for w in ws if w["cx"] < px + 20 and w["cy"] > top - 120), key=lambda w: (w["cy"], w["x"])):
        if heads and abs(heads[-1][0] - w["cy"]) < 12:
            heads[-1] = (heads[-1][0], heads[-1][1] + " " + w["t"])
        else:
            heads.append((w["cy"], w["t"]))
    return {"page": page["page"], "rows": rows, "cols": cx, "names": names, "heads": heads}


def load(year: int, county: str) -> list[dict]:
    """The pages with every read of them pooled: 300 dpi, then 200 and 400 where they exist."""
    with open(MS / "ocr" / str(year) / f"{county}.jsonl") as fh:
        pages = [json.loads(line) for line in fh]
    for dpi in (200, 400):
        p = MS / "ocr" / f"{year}-{dpi}" / f"{county}.jsonl"
        if p.exists() and p.stat().st_size:
            for page, line in zip(pages, open(p)):
                page["words"] = page["words"] + [w[:6] + [w[6] + dpi * 1000] for w in json.loads(line)["words"]]
    return pages


def contest(label: str, party: str, y: float, heads: list, runs: list) -> tuple[str, str, str, str] | None:
    """Which candidate a row is: by surname, or by party under the contest heading above it."""
    toks = [t for t in re.sub(r"[^A-Z' ]", " ", label.upper()).split() if len(t) > 3]
    best, score = None, 0.0
    for r in runs:
        sur = [t for t in re.sub(r"[^A-Z' ]", " ", r[2]).split() if t not in ("JR", "SR", "II", "III")][-1]
        for t in toks:
            q = difflib.SequenceMatcher(None, t.replace("'", ""), sur.replace("'", "")).ratio()
            if r[3][:5] == party[:5] and q > score:
                best, score = r, q
    if score >= 0.8:
        return best
    above = [t for hy, t in heads if hy < y - 10 and re.search(r"States-|President|Senat|House|Congress|District|Elect|Judge|Court|Position|School|Comm", t)]
    if above:
        h = above[-1]
        o = "PRES" if re.search("President", h) else "USS" if re.search("Senat", h) else ""
        d = ""
        if re.search(r"House|Congress", h) and not o:
            m = re.search(r"([1-4])-?(?:st|nd|rd|th)|\b0([1-4])\b", h)
            o, d = ("USH", m.group(1) or m.group(2)) if m else ("", "")
        same = [r for r in runs if o and r[:2] == (o, d) and r[3] == party]
        if len(same) == 1:
            return same[0]
    return None


def vote(ns: list[int]) -> int:
    """The reading most of the page's reads agree on; the first (300 dpi) on a tie."""
    return max(ns, key=lambda n: (ns.count(n), -ns.index(n)))


def key(n: str) -> str:
    return re.sub(r"[^A-Z0-9]", "", n.upper())


def county(year: int, name: str, runs: list, cert: dict) -> tuple[dict, dict, list]:
    """votes[candidate] = {column: [readings]}; totals[candidate] = the TOTAL column; the column names."""
    votes: dict = defaultdict(dict)
    totals: dict = {}
    cols: list[str] = []
    done: list[tuple[list[str], list[dict], list[int | None]]] = []  # the pages so far: names, readings, where each column went
    alike = lambda x, y: difflib.SequenceMatcher(None, key(x), key(y)).ratio()  # noqa: E731
    for pg in load(year, name):
        t = table(pg, runs)
        if not t:
            continue
        got = [(contest(lab, p, y, t["heads"], runs), cells) for y, lab, p, cells in t["rows"]]
        if sum(g is not None for g, _ in got) < 2:
            continue
        major = [(cert[g[:3]], cells) for g, cells in got if g and g[3] in ("DEMOCRAT", "REPUBLICAN") and cert.get(g[:3], 0) > 5]
        read = [{g: cells[c] for g, cells in got if g and c in cells} for c in range(len(t["names"]))]
        # A page that lists the precincts of an earlier one is that page faxed again, or its other contests.
        place: list[int | None] | None = None
        for names, before, went in done:
            if len(names) != len(read):
                continue
            both = [(vote(x[g]), vote(y[g])) for x, y in zip(before, read) for g in x if g in y and g[3] in ("DEMOCRAT", "REPUBLICAN")]
            same = sum(p == q for p, q in both) / len(both) if len(both) >= 4 else None
            if (same is not None and same > 0.6) or (same is None and np.mean([alike(p, q) for p, q in zip(names, t["names"])]) > 0.6):
                place = went
        if place is None:
            place = []
            for c, n in enumerate(t["names"]):
                if n == "TOTAL" or sum(want in cells.get(c, []) for want, cells in major) >= 2 or not read[c]:
                    place.append(None)
                else:
                    place.append(len(cols))
                    cols.append(n)
            done.append((t["names"], read, place))
        for c, at in enumerate(place):
            for g, v in read[c].items():
                if at is None:
                    totals[g] = vote(v)
                else:
                    votes[g][at] = votes[g].get(at, []) + v
    return votes, totals, cols


def solve(row: dict[int, list[int]], blank: list[int], want: int) -> tuple[dict[int, int], str]:
    """One candidate's votes by column, made to agree with the certified county total where the arithmetic leaves one answer."""
    v = {i: max(0, vote(r)) for i, r in row.items()}
    gap = want - sum(v.values())
    if gap == 0:
        return {**v, **{i: 0 for i in blank}}, "exact" if not blank else "exact, blanks are 0"
    if len(blank) == 1 and gap > 0:
        return {**v, blank[0]: gap}, "one blank from the total"
    if not blank:
        alt = [(i, n) for i, r in row.items() for n in set(r) if n >= 0 and n - v[i] == gap]
        if len(alt) == 1:
            return {**v, alt[0][0]: alt[0][1]}, "second reading"
    return v, f"off by {gap:+}, {len(blank)} blank"


def main() -> None:
    a = [x for x in sys.argv[1:] if x != "-v"]
    year, cs = int(a[0]), a[1:] or sorted(f.stem for f in (MS / "ocr" / a[0]).glob("*.jsonl"))
    runs, cert = races(year), certified(year)
    with open(ROOT / "data" / "county_template.csv", newline="") as fh:
        fips = {re.sub(r"[^a-z]", "", r["county_name"].lower().replace(" county", "")): r["county_id"].zfill(5) for r in csv.DictReader(fh) if r["state"] == "MS"}
    tally: dict[str, int] = defaultdict(int)
    for c in cs:
        f = fips[re.sub(r"[^a-z]", "", c.lower())]
        mine = {k[1:]: v for k, v in cert.items() if k[0] == f}
        votes, totals, cols = county(year, c, runs, mine)
        notes = []
        for r in runs:
            want = mine.get(r[:3])
            if r[3] not in ("DEMOCRAT", "REPUBLICAN") or want is None:
                continue
            row = votes.get(r, {})
            other = {i for q in runs if q[0] == "USH" and q[1] != r[1] for i, v in votes.get(q, {}).items() if max(v) >= 0} if r[0] == "USH" else set()
            here = {i for q in runs if q[:2] == r[:2] for i, v in votes.get(q, {}).items() if max(v) >= 0}
            blank = [i for i in range(len(cols)) if i not in row and i not in (other - here)]
            _, how = solve(row, blank, want)
            tally[how if not how.startswith("off") else "off"] += 1
            if how.startswith("off"):
                notes.append(f"{r[0]}{r[1]} {r[2].split()[-1]} {want}: {how}")
        print(f"{c:16} {len(cols):3} precincts  {'ok' if not notes else ' | '.join(notes)}")
        if "-v" in sys.argv:
            for i in range(len(cols)):
                print("   ", cols[i], [votes[r].get(i) for r in runs if r in votes])
    print(dict(tally))


if __name__ == "__main__":
    main()
