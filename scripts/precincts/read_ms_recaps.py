#!/usr/bin/env python3
"""Mississippi's county recapitulation sheets, 2012, 2014 and 2015: scanned pages → votes by precinct.

The state posts no precinct file for these years, only each county's "Official Recapitulation" as faxed scans
(raw/official/ms/{year}/recaps/{County}.pdf). scripts/precincts/ocr_pdf.swift reads the pages into words with
positions (raw/official/ms/ocr/{year}/{County}.jsonl); this script puts the words back into the form's table
(candidates down the side, precincts across, a TOTAL column at the end) and checks every county against the state's
certified county figures. A contest whose precincts still do not come to the certified total keeps what was read and
leaves the rest on a county line, or goes in as a county line altogether (settle()). Figures a person read off the
page are in FIXES (ms_recap_fixes.json, beside this script).

  python3 scripts/precincts/read_ms_recaps.py YEAR [County ...] [-v] [--jobs | --add] [--write]
"""
from __future__ import annotations

import csv
import difflib
import json
import os
import re
import sys
from collections import defaultdict
from itertools import combinations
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


TOP[2020] = [("PRES", "", "JOSEPH R. BIDEN", "DEMOCRAT"), ("PRES", "", "DONALD J. TRUMP", "REPUBLICAN"), ("PRES", "", "DON BLANKENSHIP", "AMERICAN CONSTITUTION"),
             ("PRES", "", "BRIAN CARROLL", "AMERICAN SOLIDARITY"), ("PRES", "", "PHIL COLLINS", "INDEPENDENT"), ("PRES", "", "HOWIE HAWKINS", "GREEN"),
             ("PRES", "", "JO JORGENSEN", "LIBERTARIAN"), ("PRES", "", "BROCK PIERCE", "INDEPENDENT"), ("PRES", "", "KANYE WEST", "INDEPENDENT")]
DISTRICTS = ("USH", "SLDU", "SLDL")
TOP[2015] = [("GOV", "", "PHIL BRYANT", "REPUBLICAN"), ("GOV", "", "ROBERT GRAY", "DEMOCRAT"), ("GOV", "", "SHAWN O'HARA", "REFORM")]


def races(year: int) -> list[tuple[str, str, str, str]]:
    """(office, district, candidate, party) of the federal contests, named as in the state's certified files."""
    if year == 2020:  # president only: the other 2020 contests are by precinct in MIT's table
        return list(TOP[2020])
    df = pd.read_parquet(MS / str(year) / "county_lines.parquet")
    df = df[df["office"].isin(["USS", "USH", "GOV", "SLDU", "SLDL"]) & (df["votes"] > 0)]
    return list(dict.fromkeys(TOP.get(year, []) + sorted(set(zip(df["office"], df["district"], df["candidate"], df["party"])))))


_lead: dict = {}


def lead(year: int) -> set[tuple]:
    """The candidates whose rows are worked out cell by cell: every Democrat and Republican, and the first two of each
    contest whatever their party (an independent or Reform candidate is the opposition where a party ran nobody)."""
    if year == 2020:
        return {r for r in TOP[2020] if r[3] in ("DEMOCRAT", "REPUBLICAN")}
    if year not in _lead:
        df = pd.read_parquet(MS / str(year) / "county_lines.parquet")
        top = df.groupby(["office", "district", "candidate", "party"])["votes"].sum().reset_index().sort_values("votes", ascending=False).groupby(["office", "district"]).head(2)
        _lead[year] = {r for r in races(year) if r[3] in ("DEMOCRAT", "REPUBLICAN")} | {r for r in zip(top["office"], top["district"], top["candidate"], top["party"]) if r in races(year)}
    return _lead[year]


def certified(year: int) -> dict[tuple[str, str, str, str], int]:
    """(county fips, office, district, candidate) → certified votes, for the candidates the state's county files hold;
    the site's own county rows stand in for the 2012 president and Senate (Democrat and Republican only)."""
    out: dict = {}
    if year == 2020:  # the standard's county rows of the race (Democrat and Republican)
        c = pd.read_parquet(ROOT / "data" / "standard" / "county" / "2020.parquet")
        c = c[(c["race_id"] == "2020-MS-president") & c["slot"].isin(["D", "R"])]
        who = {"D": "JOSEPH R. BIDEN", "R": "DONALD J. TRUMP"}
        for f, sl, v in zip(c["place_id"].astype(str), c["slot"].astype(str), c["votes"]):
            out[(f, "PRES", "", who[sl])] = out.get((f, "PRES", "", who[sl]), 0) + int(v)
        return out
    df = pd.read_parquet(MS / str(year) / "county_lines.parquet")
    for c, o, d, k, v in zip(df["county"], df["office"], df["district"], df["candidate"], df["votes"]):
        if o in ("USS", "USH", "GOV", "SLDU", "SLDL"):
            out[(c, o, d, k)] = out.get((c, o, d, k), 0) + int(v)
    if year == 2015:
        with open(ROOT / "data-entry" / "county_governor_results_2015.csv", newline="") as fh:
            for r in csv.DictReader(fh):
                if r["state"] == "MS":
                    out[(r["county_id"].zfill(5), "GOV", "", "ROBERT GRAY")], out[(r["county_id"].zfill(5), "GOV", "", "PHIL BRYANT")] = int(r["dem_2015"]), int(r["gop_2015"])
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


def words(page: dict) -> tuple[list[dict], list[dict], float]:
    """The page's words with the scan's tilt taken out: the slope that stacks them into the sharpest lines."""
    ws = [{"t": w[0], "x": w[1], "w": w[3], "cx": w[1] + w[3] / 2, "cy": w[2] + w[4] / 2, "h": w[4], "line": w[6]} for w in page["words"]]
    # the page read again a quarter turn on, put back into the upright page's coordinates: x is the line, y the start
    side = [{"t": w[0], "cx": w[2] + w[4] / 2, "cy": page["h"] - w[1] - w[3] / 2, "len": w[3], "line": w[6]} for w in page.get("side", [])]
    if not ws:
        return ws, side, 0.0
    x, y = np.array([w["cx"] for w in ws]), np.array([w["cy"] for w in ws])
    best = max((((np.bincount(((y - k * x + 400) / 7).astype(int).clip(0)) ** 2).sum(), -abs(k), k) for k in np.linspace(-0.03, 0.03, 121)))[2]
    mid = page["w"] / 2
    for w in ws + side:
        w["cy"] -= best * (w["cx"] - mid)
    return ws, side, best


NAME_SHIFT = 0.0  # 2020's printed form sets a figure at the right of its cell and the precinct's name at the left: the name stands this share of a column left of the figures (main() sets it)
NUM = re.compile(r"[\dOolISB,.xX*-]+")


def number(t: str) -> int | None:
    t = t.strip("|]![(){}'\"“”_~").replace(",", "").replace(".", "")
    if re.fullmatch(r"[xX*-]+", t):
        return -1
    t = t.replace("O", "0").replace("o", "0").replace("l", "1").replace("I", "1").replace("S", "5").replace("B", "8")
    return int(t) if t.isdigit() and len(t) < 6 else None


def grid(vals: list, cx: list[float], px: float) -> list[float]:
    """The form's columns are evenly spaced: the spacing and start that the figures fit best, in place of the clusters,
    which run together or drop a column on a crooked fax."""
    xs = np.array([w["cx"] for w, n in vals])
    gaps = np.diff(cx)
    if len(xs) < 12 or len(gaps) < 3 or (np.abs(gaps - np.median(gaps)).max() < 0.2 * np.median(gaps)):
        return cx  # the clusters are evenly spaced already
    best, p, start = 0.0, 0.0, 0.0
    for q in sorted({round(g * k) for g in gaps for k in np.arange(0.94, 1.07, 0.01) if 95 < g * k < 260}):
        for a in np.arange(0, q, 4):
            off = np.abs((xs - a) / q - np.round((xs - a) / q))
            hit = float(np.clip(1 - off / 0.2, 0, 1).sum())
            if hit <= best:
                continue
            on = {int(k) for k in np.round((xs[off < 0.2] - a) / q)}
            hit *= len(on) / (max(on) - min(on) + 1)  # half the real spacing would fit as well, with every other column empty
            if hit > best:
                best, p, start = hit, q, a
    if best < 0.45 * len(xs):
        return cx
    at = np.round((xs - start) / p).astype(int)
    n = defaultdict(int, zip(*np.unique(at, return_counts=True)))
    full = np.median(sorted(n.values())[-max(1, len(n) * 2 // 3):])
    good = [k for k in n if n[k] >= 0.3 * full and start + k * p > px + 0.25 * p]
    if not good:
        return cx
    out = []
    for k in range(min(good), max(good) + 1):
        near = [x for x, a in zip(xs, at) if a == k and abs(x - start - k * p) < 0.3 * p]
        out.append(float(np.median(near)) if len(near) > 2 else float(start + k * p))
    return out


def table(page: dict, runs: list | tuple = (), layout: tuple[float, float] | None = None) -> dict | None:
    """One page of the form: {"rows": [(y, label, party, {col: votes})], "cols": [x], "names": [str], "heads": [(y, text)]}."""
    ws, side, tilt = words(page)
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
            sur = re.sub(r"[^A-Z]", "", [q for q in r[2].split() if q.strip(".,") not in ("JR", "SR", "II", "III", "IV", "V")][-1])
            if difflib.SequenceMatcher(None, t, sur).ratio() > 0.85 and all(abs(v["cy"] - w["cy"]) > 28 for v, _ in pty):
                pty.append(({**w, "x": px - 150, "w": 150, "cx": px - 75}, r[3]))
                break
    if not pty:
        return None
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
    full = np.median(sorted(map(len, cols))[-max(1, len(cols) * 2 // 3):])  # stray marks and rules make thin columns
    cx = [float(np.median(c)) for c in cols if len(c) >= max(min(3, len(pty)), 0.3 * full) and (np.median(c) > px + 60 or np.mean([n in (0, 1, 11) for v, n in vals if c[0] <= v["cx"] <= c[-1]]) < 0.6)]
    cx = grid(vals, cx, px)
    if not cx:
        return None
    step = float(np.median(np.diff(cx))) if len(cx) > 2 else 185.0
    while cx[0] - px > 1.2 * step and cx[0] - step > px + 30:  # a first column of nothing but 0s and 1s
        cx.insert(0, cx[0] - step)

    if layout:  # the county's own spacing, for a page whose columns did not come out even
        first, step = px + layout[0], layout[1]
        cx = [first + step * k for k in range(11) if first + step * k < max(w["cx"] for w, _ in vals) + 0.4 * step]

    def follow(y0_: float) -> tuple[dict[int, list[int]], dict[int, float]]:
        """The figures standing on the line at this height, followed from left to right since a faxed line bends."""
        cells: dict[int, list[int]] = {}
        ys: dict[int, float] = {}
        off = 0.0
        for c, x in enumerate(cx):
            near = [(v["cy"] - y0_, n) for v, n in vals if abs(v["cx"] - x) < 60 and abs(v["cy"] - y0_ - off) < 17]
            if any(n > 1 for _, n in near):  # a rule reads as 1: beside a real figure it is noise
                near = [q for q in near if q[1] != 1] if sum(q[1] == 1 for q in near) * 2 < len(near) else near
            if near:
                cells[c] = [n for _, n in near]
                off = 0.5 * off + 0.5 * float(np.median([d for d, _ in near]))
            ys[c] = y0_ + off
        return cells, ys

    rows, where = [], []
    for w, p in sorted(pty, key=lambda q: q[0]["cy"]):
        if rows and abs(rows[-1][0] - w["cy"]) < 14:  # the same line in another read of the page
            continue
        said = [v for v in ws if v["cx"] < w["x"] and abs(v["cy"] - w["cy"]) < 14]
        reads = [sorted((v for v in said if v["line"] // 100000 == k), key=lambda v: v["x"]) for k in {v["line"] // 100000 for v in said}]
        label = " ".join(v["t"] for v in max(reads, key=lambda r: sum(len(v["t"]) for v in r), default=[]))  # one read of the page, not all three
        cells, ys = follow(w["cy"])
        rows.append((w["cy"], label, p, cells))
        where.append(ys)
    # precinct names stand between "Names of Election Precincts" and the first contest heading
    nl = [w["cy"] for w in ws if re.search(r"^Precincts?$", w["t"]) and w["cx"] > px and w["cy"] < top - 60]
    y0 = min(nl) + 12 if nl else top - 420
    gap = np.diff(cx).min() if len(cx) > 1 else 190
    names = []
    for c, x in enumerate(cx):
        lo, hi = (x + (cx[c - 1] if c else x - gap)) / 2, (x + (cx[c + 1] if c + 1 < len(cx) else x + gap)) / 2
        lo, hi = lo - NAME_SHIFT * gap, hi - NAME_SHIFT * gap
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
    return {"page": page["page"], "rows": rows, "cols": cx, "names": names, "heads": heads, "where": where, "follow": follow, "tilt": tilt, "mid": page["w"] / 2, "px": px}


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
    toks = [t for t in re.sub(r"[^A-Z' ]", " ", label.upper()).split() if len(t) > 2]
    best, score = None, 0.0
    for r in runs:
        sur = [t for t in re.sub(r"[^A-Z' ]", " ", r[2]).split() if t not in ("JR", "SR", "II", "III", "V", "IV")][-1]
        if r[0] in ("SLDU", "SLDL") and difflib.SequenceMatcher(None, key(label), key(r[2])).ratio() < 0.62:
            continue  # local offices share many surnames
        if r[0] == "GOV" and difflib.SequenceMatcher(None, key(label), key(r[2])).ratio() < 0.5:
            continue
        for t in toks:
            if min(len(t), len(sur)) < 4 and t != sur:
                continue
            q = difflib.SequenceMatcher(None, t.replace("'", ""), sur.replace("'", "")).ratio()
            if r[3][:5] == party[:5] and q > score:
                best, score = r, q
    if score >= 0.8:
        return best
    above = [t for hy, t in heads if hy < y - 10 and re.search(r"States-|President|Senat|House|Congress|District|Elect|Judge|Court|Position|School|Comm", t)]
    if above:
        h = above[-1]
        o = "PRES" if re.search("President", h) else "USS" if re.search("Senat", h) and not any(r[0] == "SLDU" for r in runs) else "GOV" if re.search(r"-Gov", h) else ""
        d = ""
        if re.search(r"House|Congress", h) and not o and any(r[0] == "USH" for r in runs):
            m = re.search(r"([1-4])-?(?:st|nd|rd|th)|\b0([1-4])\b", h)
            o, d = ("USH", m.group(1) or m.group(2)) if m else ("", "")
        same = [r for r in runs if o and r[:2] == (o, d) and r[3] == party]
        if len(same) == 1:
            return same[0]
    return None


def minor_rows_2020(pg: dict, t: dict, who: list) -> list:
    """2020's seven other tickets stand under Trump's row in the ballot's order, known by where they stand: the
    party labels do not tell three of them apart ("Independent"), and two labels run over two lines ("American /
    Constitution", "American / Solidarity") with the figures between the lines. Their rows are read again at
    those heights; `who` comes back with the seven named."""
    B, T = TOP[2020][0], TOP[2020][1]
    if T not in who:
        return who
    yT, px = t["rows"][who.index(T)][0], t["px"]
    ws, _, _ = words(pg)

    def at(pat: str) -> list[float]:
        ys: list[float] = []
        for w in sorted((w for w in ws if abs(w["x"] + w["w"] - px) < 110 and w["cy"] > yT + 40 and difflib.SequenceMatcher(None, re.sub(r"[^A-Z]", "", w["t"].upper()), pat).ratio() >= 0.78), key=lambda w: w["cy"]):
            if not ys or w["cy"] - ys[-1] > 45:
                ys.append(w["cy"])
        return ys

    am, con, sol, ind, grn, lib = at("AMERICAN"), at("CONSTITUTION"), at("SOLIDARITY"), at("INDEPENDENT"), at("GREEN"), at("LIBERTARIAN")
    if not grn or not lib or grn[0] > lib[0]:
        return who
    step = lib[0] - grn[0]
    if not 60 < step < 160:
        return who
    y: list[float | None] = [None] * 7
    y[3], y[4] = grn[0], lib[0]
    near = lambda ys, want: next((v for v in ys if abs(v - want) < 0.42 * step), None)  # noqa: E731
    y[2] = near(ind, grn[0] - step)
    y[5], y[6] = near(ind, lib[0] + step), near(ind, lib[0] + 2 * step)
    c2, a1 = near(con, grn[0] - 3 * step + 20), near(am, grn[0] - 3 * step - 20)
    y[0] = (a1 + c2) / 2 if a1 and c2 else c2 - 20 if c2 else a1 + 20 if a1 else None
    s2, a2 = near(sol, grn[0] - 2 * step + 20), near(am, grn[0] - 2 * step - 20)
    y[1] = (a2 + s2) / 2 if a2 and s2 else s2 - 20 if s2 else a2 + 20 if a2 else None
    y = [v if v is not None else grn[0] + (k - 3) * step for k, v in enumerate(y)]
    lo, hi = yT + 30, y[6] + 30
    keep = [i for i, r in enumerate(t["rows"]) if not lo < r[0] < hi]
    t["rows"], t["where"], who = [t["rows"][i] for i in keep], [t["where"][i] for i in keep], [who[i] for i in keep]
    for g, v in zip(TOP[2020][2:], y):
        cells, ys = t["follow"](v)
        t["rows"].append((v, g[2], g[3], cells))
        t["where"].append(ys)
        who.append(g)
    return who


def candidates_2015(rows: list, runs: list, cert: dict) -> list[tuple | None]:
    """2015's rows by candidate. The governor's rows stand first on their page, above the lieutenant governor's (Tim
    Johnson, Tate Reeves), one to a party; a legislator is the row that reads most like the name, party for party."""
    like = lambda x, n: difflib.SequenceMatcher(None, key(x), key(n)).ratio()  # noqa: E731
    # a local candidate's row under a legislator's name shows itself by votes the legislator never had (twice: with a TOTAL)
    fits = lambda i, r: sorted(max(0, vote(v)) for v in rows[i][3].values())[:-1] == [] or sum(sorted(max(0, vote(v)) for v in rows[i][3].values())[:-1]) <= 1.15 * cert.get(r[:3], 0) + 10  # noqa: E731
    who: list[tuple | None] = [None] * len(rows)
    ltgov = [i for i, (_, lab, p, _) in enumerate(rows[:9]) if (p == "DEMOCRAT" and like(lab, "TIM JOHNSON") >= 0.6) or (p == "REPUBLICAN" and like(lab, "TATE REEVES") >= 0.6)]
    beside = [("TIM JOHNSON", "DEMOCRAT"), ("TATE REEVES", "REPUBLICAN"), ("RON WILLIAMS", "LIBERTARIAN"), ("CHARLES E. GRAHAM", "DEMOCRAT"), ("DELBERT HOSEMANN", "REPUBLICAN")]
    if sum(any(p == q and like(lab, n) >= 0.55 for _, lab, p, _ in rows[:12]) for n, q in beside) < 2:
        ltgov = []
    if ltgov:
        stop = ltgov[0] if rows[ltgov[0]][2] == "DEMOCRAT" else ltgov[0] - 1
        for i in range(max(0, min(stop, 4))):
            g = next((q for q in runs if q[0] == "GOV" and q[3] == rows[i][2] and q not in who), None)
            who[i] = g
    pairs = sorted(((like(lab, r[2]), -i, r) for i, (_, lab, p, _) in enumerate(rows) for r in runs if r[3] == p and r[0] != "GOV" and len(key(lab)) > 3), reverse=True)
    for q, i, r in pairs:
        if (q >= 0.62 or (q >= 0.45 and cert.get(r[:3], 0) > 50 and any(cert[r[:3]] in v for v in rows[-i][3].values()))) and who[-i] is None and r not in who and fits(-i, r):
            who[-i] = r
    if not ltgov:
        for q, i, r in sorted(((like(lab, r[2]), -i, r) for i, (_, lab, p, _) in enumerate(rows[:5]) for r in runs if r[0] == "GOV" and r[3] == p), reverse=True):
            if q >= 0.65 and who[-i] is None and r not in who:
                who[-i] = r
    return who


def blocks(tables: list[dict]) -> tuple[dict[int, int], int, list[str]]:
    """2015's contests run over several blocks of pages, each listing the same precincts in the same order: 11 to a
    page, the last page ending in TOTAL. → {page: number of its first precinct}, the number of precincts, their names."""
    def text(t: dict) -> list[tuple[float, str]]:
        return [(y, key(lab)) for y, lab, _, _ in t["rows"] if len(key(lab)) > 4]

    def group(n: int) -> list[list[dict]]:
        """Pages with the same rows, up to n of them; n = 0: until a page that is not full (the last of its block)."""
        out: list[list[dict]] = []
        for t in tables:
            if out:
                b = text(t)
                a = [z for g in out[-1] for z in text(g)] if n else text(out[-1][-1])
                q = [max((difflib.SequenceMatcher(None, l, m).ratio() for z, m in a if abs(z - y) < 120), default=0) for y, l in b]
                same = np.mean(q) > 0.5 if q and a else bool(n)
                if same and (len(out[-1]) < n if n else len(out[-1][-1]["cols"]) > 8):
                    out[-1].append(t)
                    continue
            out.append([t])
        return out

    count: dict[int, int] = defaultdict(int)
    for g in group(0):
        count[len(g)] += 1
    n = max(count, key=lambda k: (count[k] * k, k))
    groups = group(n)
    good = [g for g in groups if len(g) == n]
    for i, g in enumerate(groups):
        for t in g:
            t["block"] = i
    def size(t: dict) -> int:
        step = float(np.median(np.diff(t["cols"]))) if len(t["cols"]) > 1 else 185.0
        return min(11, round((t["cols"][-1] - t["cols"][0]) / step) + 1)
    sizes = []
    for k in range(n):
        of = [size(g[k]) for g in good]
        sizes.append(max(set(of), key=lambda z: (of.count(z), z)))
    spot = {t["page"]: sum(sizes[:min(k, n)]) for g in groups for k, t in enumerate(g)}
    width = sum(sizes) - 1  # the last column is TOTAL
    names = []
    for k in range(n):
        for c in range(sizes[k]):
            said = [g[k]["names"][c] for g in good if c < len(g[k]["names"])]
            names.append(max(said, key=lambda z: (sum(difflib.SequenceMatcher(None, key(z), key(w)).ratio() for w in said), len(z)), default=""))
    return spot, width, names[:width]


def vote(ns: list[int]) -> int:
    """The reading most of the page's reads agree on; the first (300 dpi) on a tie."""
    return max(ns, key=lambda n: (ns.count(n), -ns.index(n)))


def surname(n: str) -> str:
    return [q for q in re.sub(r"[^A-Z' ]", " ", n.upper()).split() if q not in ("JR", "SR", "II", "III", "IV", "V")][-1]


# Figures the reader got wrong, read off the page by eye: {year: {county: {"USH1 DICKEY": {column number: votes}}}}
FIXES: dict = json.loads((Path(__file__).with_name("ms_recap_fixes.json")).read_text()) if (Path(__file__).with_name("ms_recap_fixes.json")).exists() else {}


def key(n: str) -> str:
    return re.sub(r"[^A-Z0-9]", "", n.upper())


_cells: dict = {}


def cells_read(year: int, name: str) -> dict:
    """Readings of single cells cut out of the page (ocr_pdf cells), for the ones the page reads left blank."""
    if year not in _cells:
        p = MS / "ocr" / f"{year}-cells.json"
        _cells[year] = json.loads(p.read_text()) if p.exists() else {}
    return _cells[year]


_near: dict = {}


def reading_at(year: int, name: str, page: int, y: float, x: float) -> list[str] | None:
    """The stored readings of the cell at this place (positions move a little as more reads of the page are pooled)."""
    if year not in _near:
        _near[year] = defaultdict(list)
        for k, v in cells_read(year, name).items():
            c, p, ky, kx = k.split("|")
            _near[year][(c, int(p))].append((int(ky), int(kx), v))
    hit = [v for ky, kx, v in _near[year][(name, page)] if abs(ky - y) < 12 and abs(kx - x) < 25]
    return [q for v in hit for q in v] if hit else None


def county(year: int, name: str, runs: list, cert: dict, wanted: list | None = None, redo: set = frozenset(), fips: str = "", trace: list | None = None) -> tuple[dict, dict, list]:
    """votes[candidate] = {column: [readings]}; totals[candidate] = the TOTAL column; the column names."""
    votes: dict = defaultdict(dict)
    totals: dict = {}
    cols: list[str] = []
    done: list[tuple[list[str], list[dict], list[int | None], list[float]]] = []  # the pages so far: names, readings, where each column went
    alike = lambda x, y: difflib.SequenceMatcher(None, key(x), key(y)).ratio()  # noqa: E731
    runs = [r for r in runs if r[0] not in DISTRICTS or any(k[:2] == r[:2] for k in cert)]
    sheets = []
    tables, paged = [], []
    pages = [(pg, table(pg, runs)) for pg in load(year, name)]
    if year == 2015:
        even = [t for _, t in pages if t and len(t["cols"]) == 11 and np.ptp(np.diff(t["cols"])) < 0.2 * np.median(np.diff(t["cols"]))]
        if even:
            layout = (float(np.median([t["cols"][0] - t["px"] for t in even])), float(np.median([(t["cols"][-1] - t["cols"][0]) / 10 for t in even])))
            pages = [(pg, table(pg, runs, layout) if t and (len(t["cols"]) > 11 or (len(t["cols"]) > 2 and np.ptp(np.diff(t["cols"])) > 0.35 * layout[1])) else t) for pg, t in pages]
    for pg, t in pages:
        if t:
            tables.append(t)
            paged.append(pg)
            who = candidates_2015(t["rows"], runs, cert) if year == 2015 else [contest(lab, p, y, t["heads"], runs) for y, lab, p, _ in t["rows"]]
            if year == 2020 and os.environ.get("MS_MINORS"):  # off by default: it is a check of VEST's minor-ticket rows, and the two leading rows are read without it
                who = minor_rows_2020(pg, t, [q if q in TOP[2020][:2] else None for q in who])
            for g in {g for g in who if g and who.count(g) > 1}:  # a local candidate of the same surname
                best_ = max((i for i, q in enumerate(who) if q == g), key=lambda i: alike(t["rows"][i][1], g[2]))
                who = [q if q != g or i == best_ else None for i, q in enumerate(who)]
            if sum(g is not None for g in who) >= (1 if year == 2015 else 2):
                sheets.append((pg, t, who))
    if year == 2015:
        spot, width, cols = blocks(tables)
        # The row whose TOTAL is the candidate's certified county total is the candidate's row, whatever its label reads.
        whos = {t["page"]: who for _, t, who in sheets}
        for t in tables:
            whos.setdefault(t["page"], [None] * len(t["rows"]))
        for g in [g for g in runs if cert.get(g[:3], 0) >= 50]:
            hits = [(t, i) for t in tables if spot[t["page"]] + len(t["cols"]) > width for i, row in enumerate(t["rows"]) if row[2] == g[3] and row[3].get(len(t["cols"]) - 1) and vote(row[3][len(t["cols"]) - 1]) == cert[g[:3]]]
            if len({t["block"] for t, _ in hits}) == 1 and len(hits) == 1 and whos[hits[0][0]["page"]][hits[0][1]] in (None, g):
                t, i = hits[0]
                if whos[t["page"]][i] != g:
                    for u in tables:
                        whos[u["page"]] = [None if q == g else q for q in whos[u["page"]]]
                    whos[t["page"]][i] = g
        for g in [g for g in runs if g[0] != "GOV"]:  # a namesake among the local candidates stands in another block
            at = [(t, i) for t in tables for i, q in enumerate(whos[t["page"]]) if q == g]
            score: dict = defaultdict(float)
            for t, i in at:
                end = t["rows"][i][3].get(len(t["cols"]) - 1)
                score[t["block"]] = max(score[t["block"]], alike(t["rows"][i][1], g[2]) + (2 if end and vote(end) == cert.get(g[:3]) and spot[t["page"]] + len(t["cols"]) > width else 0))
            if len(score) > 1:
                keep = max(score, key=lambda b: score[b])
                for t, i in at:
                    if t["block"] != keep:
                        whos[t["page"]][i] = None
        sheets = [(pg, t, whos[t["page"]]) for pg, t in zip(paged, tables) if any(whos[t["page"]])]
    # A row whose label could not be read on one page stands where it stands on the county's other pages.
    first = [{g: r[0] for g, r in zip(who, t["rows"]) if g} for _, t, who in sheets]
    if year == 2015:  # there a page of the block may show none of the names
        known = {t["page"] for _, t, _ in sheets}
        extra = [(pg, t, [None] * len(t["rows"])) for pg, t in zip(paged, tables) if t["page"] not in known]
        sheets += extra
        first += [{} for _ in extra]
    for (pg, t, who), mine in zip(sheets, first):
        for (_, to, _), other in zip(sheets, list(first)):
            if year == 2015:
                if to["block"] != t["block"] or other is mine:
                    continue
                shift = [y - z for y, l, _, _ in t["rows"] for z, m, _, _ in to["rows"] if min(len(key(l)), len(key(m))) > 4 and difflib.SequenceMatcher(None, key(l), key(m)).ratio() > 0.75]
                shift += [mine[g] - other[g] for g in mine if g in other]
                drop = float(np.median(shift)) if shift else t["rows"][0][0] - to["rows"][0][0]
                for g in [g for g in other if g not in mine]:
                    y = other[g] + drop
                    at = min(range(len(t["rows"])), key=lambda i: abs(t["rows"][i][0] - y))
                    if abs(t["rows"][at][0] - y) < 22:
                        if who[at] is not None:
                            continue
                        who[at] = g
                        mine[g] = t["rows"][at][0]
                        continue
                    if y > pg["h"] - 60:
                        continue
                    cells, ys = t["follow"](y)
                    mine[g] = y
                    t["rows"].append((y, g[2], g[3], cells))
                    t["where"].append(ys)
                    who.append(g)
                continue
            both = [mine[g] - other[g] for g in mine if g in other]
            if other is mine or len(both) < 3 or np.ptp(both) > 60:
                continue
            for g in [g for g in other if g not in mine]:
                near = min((q for q in mine if q in other), key=lambda q: abs(other[q] - other[g]))
                y = other[g] + mine[near] - other[near]
                if any(abs(r[0] - y) < 20 and w for r, w in zip(t["rows"], who)) or y > pg["h"] - 60:
                    continue
                cells, ys = t["follow"](y)
                mine[g] = y
                t["rows"].append((y, g[2], g[3], cells))
                t["where"].append(ys)
                who.append(g)
    for pg, t, who in sheets:
        got = [(g, r[3]) for g, r in zip(who, t["rows"])]
        for (g, cells), ys in zip(got, t["where"]):
            if g is None:
                continue
            for c, x in enumerate(t["cols"]):
                ident = f"{name}|{t['page']}|{int(ys[c])}|{int(x)}"
                known = reading_at(year, name, t["page"], ys[c], x)
                extra = [n for n in (next((k for k in map(number, q.split()) if k is not None), None) for q in known or []) if n is not None]
                if extra:
                    cells[c] = cells.get(c, []) + extra
                if known is None and wanted is not None and (g in lead(year) or (year == 2020 and c not in cells)) and (c not in cells or g in redo):
                    y = ys[c] + t["tilt"] * (x - t["mid"])
                    wanted.append((name, t["page"], pg["turn"], [ident, max(0, int(x) - 80), max(0, int(y) - 24), 160, 48]))
        major = [(cert[g[:3]], cells) for g, cells in got if g and g[3] in ("DEMOCRAT", "REPUBLICAN") and cert.get(g[:3], 0) > 5]
        last = len(t["names"])
        read = [{g: cells[c] for g, cells in got if g and c in cells} for c in range(len(t["names"]))]
        # A page that lists the precincts of an earlier one is that page faxed again, or its other contests: its columns
        # are laid on the earlier page's, by name first and then by where they stand on the sheet.
        place: list[int | None] | None = None
        best = 0.0
        for names, before, went, xs in done:
            both = [(vote(x[g]), vote(y[g])) for x, y in zip(before, read) for g in x if g in y and g[3] in ("DEMOCRAT", "REPUBLICAN")] if len(names) == len(read) else []
            same = sum(p == q for p, q in both) / len(both) if len(both) >= 4 else None
            if same is not None and same > 0.6:
                place, best = went, 9.0
                break
            if same is not None or any(g in y and g[3] in ("DEMOCRAT", "REPUBLICAN") for x in before for g in x for y in read):
                continue  # the same contests with other figures: other precincts
            m = [[alike(p, q) for q in names] for p in t["names"]]
            hold = [(c, int(np.argmax(r))) for c, r in enumerate(m) if max(r) >= 0.6]
            hold = [(c, d) for c, d in hold if sum(d == e for _, e in hold) == 1]
            if len(hold) < 0.45 * min(len(names), len(read)) or len(hold) < min(3, len(names)):
                continue
            score = len(hold) / max(len(names), len(read)) + float(np.mean([m[c][d] for c, d in hold]))
            if score <= best:
                continue
            dx = float(np.median([t["cols"][c] - xs[d] for c, d in hold]))
            lay: list[int | None] = []
            for c, x in enumerate(t["cols"]):
                d = next((d for k, d in hold if k == c), None)
                if d is None:
                    near = min(range(len(xs)), key=lambda k: abs(xs[k] + dx - x))
                    d = near if abs(xs[near] + dx - x) < 60 and near not in {e for _, e in hold} else None
                lay.append(went[d] if d is not None else -1)
            place, best = lay, score
        if place is not None and -1 in place:
            place = list(place)
            for c, at in enumerate(place):
                if at == -1:  # a column the earlier page did not show
                    if not read[c] or t["names"][c] == "TOTAL" or sum(want in cells.get(c, []) for want, cells in major) >= 1:
                        place[c] = None
                    else:
                        place[c] = len(cols)
                        cols.append(t["names"][c])
        if year == 2015:
            step = float(np.median(np.diff(t["cols"]))) if len(t["cols"]) > 1 else 185.0
            place = []
            for c, x in enumerate(t["cols"]):
                at = spot[t["page"]] + round((x - t["cols"][0]) / step)
                place.append(None if at >= width or round((x - t["cols"][0]) / step) > 10 else at)
        if place is None:
            place = []
            for c, n in enumerate(t["names"]):
                if n == "TOTAL" or sum(want in cells.get(c, []) for want, cells in major) >= 2 or (not read[c] and c > last - 2):
                    place.append(None)
                else:
                    place.append(len(cols))
                    cols.append(n)
            done.append((t["names"], read, place, t["cols"]))
        if trace is not None:  # where every cell stands on the page, for looking at it
            for (g, _), ys in zip(got, t["where"]):
                trace += [(t["page"], pg["turn"], g, at, x, ys[c] + t["tilt"] * (x - t["mid"])) for c, (at, x) in enumerate(zip(place, t["cols"])) if g]
        for c, at in enumerate(place):
            for g, v in read[c].items():
                if at is None:
                    totals[g] = vote(v)
                else:
                    votes[g][at] = votes[g].get(at, []) + v
    for want, row in FIXES.get(str(year), {}).get(name, {}).items():
        if want == "titles":  # a precinct's name read by eye
            for i, n in row.items():
                cols[int(i)] = n
            continue
        for r in runs:
            if f"{r[0]}{r[1]} {surname(r[2])}" == want:
                for i, n in row.items():
                    votes[r][int(i)] = [n]
    return votes, totals, cols


_second: dict = {}


def second(year: int, f: str) -> dict[str, dict]:
    """OpenElections' own transcription of these sheets: {precinct: {(office, party): votes}}. It never decides a figure
    by itself: it offers a reading for a cell the scan leaves in doubt, taken only when the certified total then comes
    out exactly; and it gives the precinct names their right spelling."""
    if year not in _second:
        p = ROOT / "data-entry" / "precincts" / "raw" / "medsl" / str(year) / "by_state" / "MS.parquet"
        if year == 2020:  # the second reading of the 2020 sheets is VEST's (its map file's columns, split_vest.py); kept beside the raw scans once the state's own rows replace it
            p = MS / "2020" / "vest_reading.parquet"
        out: dict = defaultdict(lambda: defaultdict(dict))
        df = pd.read_parquet(p) if p.exists() else pd.DataFrame(columns=["county", "precinct", "office", "party", "votes"])
        # one precinct in parts, a part to a ballot style ("Pinecrest -8", "1 Red Banks - BS4", "207 Elmore H07"): added up
        base = {(c, n): re.sub(r"( -\s?(BS)?\d+| H\d\d)$", "", n) for c, n in {*zip(df["county"], df["precinct"])}}
        parts: dict = defaultdict(int)
        for (c, _), b in base.items():
            parts[c, b] += 1
        for c, n, o, k, v in zip(df["county"], df["precinct"], df["office"], df["party"].astype(str).str.upper(), df["votes"]):
            n = base[c, n] if year == 2015 and parts[c, base[c, n]] > 1 else n
            if k in ("DEMOCRAT", "REPUBLICAN"):
                out[c][n][(o, k)] = out[c][n].get((o, k), 0) + int(v)
        _second[year] = out
    return _second[year][f]


_vest_minor: dict = {}


def vest_minor(f: str) -> dict[str, dict[str, int]]:
    """VEST's reading of the seven other tickets: {surname: {precinct: votes}} for one county."""
    if not _vest_minor:
        df = pd.read_parquet(MS / "2020" / "vest_reading.parquet")
        for c, n, k, v in zip(df["county"], df["precinct"], df["candidate"], df["votes"]):
            _vest_minor.setdefault(c, {}).setdefault(surname(str(k)), {})[n] = int(v)
    return _vest_minor.get(f, {})


def whole_county(year: int, f: str) -> list[tuple]:
    df = pd.read_parquet(ROOT / "data-entry" / "precincts" / "raw" / "medsl" / str(year) / "by_state" / "MS.parquet")
    df = df[(df["county"] == f) & df["office"].isin(["PRES", "USS", "USH", "GOV", "SLDU", "SLDL"]) & (df["votes"] > 0)]
    return [(f, p, o, re.sub(r"^0+", "", str(d)), str(k).upper(), str(q).upper(), int(v)) for p, o, d, k, q, v in zip(df["precinct"], df["office"], df["district"], df["candidate"], df["party"], df["votes"])]


def twins(year: int, f: str, votes: dict, cols: list, runs: list) -> dict[int, str]:
    """Column → the OpenElections precinct with the same name, or else the same votes. The title on the sheet comes first:
    OpenElections gave two pairs of precincts each other's name (Walthall 2015) and, in some counties, the two parties
    each other's votes (Harrison 2012), so a match on votes accepts either order."""
    oe = second(year, f)
    major = [r for r in runs if r[3] in ("DEMOCRAT", "REPUBLICAN") and r in votes]
    pairs = []
    for i, n in enumerate(cols):
        for p, q in oe.items():
            hits = sum(vote(votes[r][i]) > 3 and vote(votes[r][i]) in (q.get((r[0], "DEMOCRAT")), q.get((r[0], "REPUBLICAN"))) for r in major if i in votes[r])
            like = difflib.SequenceMatcher(None, key(n), key(p)).ratio()
            same = like > 0.9 and re.findall(r"\d+", n) == re.findall(r"\d+", p)
            pairs.append((hits + 1.5 * like + 20 * same * like, i, p))
    out: dict[int, str] = {}
    for score, i, p in sorted(pairs, reverse=True):
        if score > (1 if cols[i][:1] == "?" or not key(cols[i]) else 1.2) - 0.01 and i not in out and p not in out.values():
            out[i] = p
    return out


def solve(row: dict[int, list[int]], blank: list[int], want: int, oe: dict[int, int]) -> tuple[dict[int, int], str]:
    """One candidate's votes by column, made to agree with the certified county total where the arithmetic leaves one answer."""
    v = {i: max(0, vote(r)) for i, r in row.items()}
    gap = want - sum(v.values())
    if gap == 0:
        return {**v, **{i: 0 for i in blank}}, "exact" if not blank else "exact, blanks are 0"
    if len(blank) == 1 and gap > 0:
        return {**v, blank[0]: gap}, "one blank from the total" + (" (OpenElections agrees)" if oe.get(blank[0]) == gap else "")
    # other readings of the same cells: the fewest changes that bring the total out exactly
    base = {**v, **{i: 0 for i in blank}}
    alts = [(i, n - base[i]) for i in base for n in ({k for k in row.get(i, []) if k >= 0} | ({oe[i]} if i in oe else set())) if n != base[i]]
    must = {i for i in blank if oe.get(i, 0) > 0}
    start = sum(oe[i] for i in must)
    alts = [(i, d) for i, d in alts if i not in must]
    fixed = {i: oe[i] for i in must}
    if start == gap:
        return {**base, **fixed}, "second reading"
    for k in (1, 2, 3, 4):
        if len(alts) > 60 and k > 2:
            break
        found = [c for c in combinations(alts, k) if start + sum(d for _, d in c) == gap and len({i for i, _ in c}) == k]
        if len(found) == 1:
            return {**base, **fixed, **{i: base[i] + d for i, d in found[0]}}, "second reading"
        if found:
            break
    if oe and sum(oe.get(i, 0) for i in base) == want:
        return {i: oe.get(i, 0) for i in base}, "OpenElections' row"
    return base, f"off by {gap:+}, {len(blank)} blank"


def check(votes: dict, cols: list, runs: list, r: tuple, want: int, year: int, f: str, tw: dict[int, str]) -> tuple[dict[int, int], str]:
    """Solve one candidate's row, leaving out the precincts that belong to another House district."""
    row = votes.get(r, {})
    other = {i for q in runs if q[0] == r[0] and q[1] != r[1] for i, v in votes.get(q, {}).items() if max(v) >= 0} if r[0] in DISTRICTS else set()
    here = {i for q in runs if q[:2] == r[:2] for i, v in votes.get(q, {}).items() if max(v) >= 0}
    oe = second(year, f)
    theirs = {i: oe[p][(r[0], r[3])] for i, p in tw.items() if (r[0], r[3]) in oe[p] and i not in (other - here)}
    out, how = solve(row, [i for i in range(len(cols)) if i not in row and i not in (other - here)], want, theirs)
    # Two misread cells can cancel out in a right total. Where OpenElections' row comes to the certified total as well and
    # differs in a few cells, the scans bear theirs out (some 25 such cells looked at, 2026-12-21: a faxed 3 for an 8, 5
    # for a 6). Two precincts with each other's votes are a mix-up of names, not a misreading, and stay as the sheet has them.
    both = {**out, **theirs}
    odd = [i for i in both if both[i] != out.get(i, 0)]
    if not how.startswith("off") and 0 < len(odd) <= 8 and sum(both.values()) == want and (sorted(both[i] for i in odd) != sorted(out.get(i, 0) for i in odd) or max(both[i] for i in odd) < 10):
        return both, "two exact readings, the second one kept"
    return out, how


def settle(row: dict[int, int], want: int, how: str, printed: int | None = None) -> tuple[dict[int, int], int]:
    """What goes into the file: the precinct votes, and the votes left on the county line. A row that comes to the
    certified total stands. One that falls short by up to 15% keeps its precincts and leaves the rest to the county;
    a few votes too many (0.5%) come off the largest precinct; any other is not trusted and goes to the county line whole."""
    if not how.startswith("off"):
        return row, 0
    gap = want - sum(row.values())
    if printed and sum(row.values()) == printed and abs(gap) > 0.005 * want:
        # the sheet is read right and the state certified another figure (Simpson 2015, 6,621 on the sheet, 5,585
        # certified): the certified votes, laid out as the sheet's are
        part = {i: v * want / printed for i, v in row.items()}
        out = {i: int(v) for i, v in part.items()}
        for i in sorted(part, key=lambda i: out[i] - part[i])[:want - sum(out.values())]:
            out[i] += 1
        return out, 0
    if row and -0.005 * want <= gap < 0:  # the county's sheet itself adds up to a few votes more (Clarke 2014): certified wins
        big = max(row, key=lambda i: row[i])
        return {**row, big: row[big] + gap}, 0
    return (row, gap) if 0 < gap <= 0.15 * want else ({}, want)


def main() -> None:
    a = [x for x in sys.argv[1:] if not x.startswith("-")]
    year, cs = int(a[0]), a[1:] or sorted(f.stem for f in (MS / "ocr" / a[0]).glob("*.jsonl"))
    runs, cert = races(year), certified(year)
    if year == 2020 and not a[1:]:  # a county that sent an amended sheet is read from it
        cs = [c for c in cs if f"{c}_Amended" not in cs]
    if year == 2020:
        global NAME_SHIFT
        NAME_SHIFT = float(os.environ.get("MS_NAME_SHIFT", "0.4"))
    with open(ROOT / "data" / "county_template.csv", newline="") as fh:
        fips = {re.sub(r"[^a-z]", "", r["county_name"].lower().replace(" county", "")): r["county_id"].zfill(5) for r in csv.DictReader(fh) if r["state"] == "MS"}
    if "--jobs" in sys.argv:  # list the blank cells for a closer read: ocr_pdf cells ocr/{year}-jobs.json ocr/{year}-new.json
        wanted: list = []
        for c in cs:
            f = fips[re.sub(r"[^a-z]", "", c.lower().replace("_amended", ""))]
            mine = {k[1:]: v for k, v in cert.items() if k[0] == f}
            votes, _, cols = county(year, c, runs, mine, fips=f)
            tw = twins(year, f, votes, cols, runs)
            redo = {r for r in runs if r in lead(year) and r[:3] in mine and check(votes, cols, runs, r, mine[r[:3]], year, f, tw)[1].startswith("off")}
            county(year, c, runs, mine, wanted, redo, f)
        jobs: dict = {}
        for c, page, turn, cell in wanted:
            jobs.setdefault((c, page, turn), []).append(cell)
        (MS / "ocr" / f"{year}-jobs.json").write_text(json.dumps([{"pdf": str(MS / str(year) / "recaps" / f"{c}.pdf"), "page": p, "turn": t, "cells": v} for (c, p, t), v in jobs.items()]))
        print(len(wanted), "cells on", len(jobs), "pages")
        return
    if "--add" in sys.argv:
        old = cells_read(year, "")
        old.update(json.loads((MS / "ocr" / f"{year}-new.json").read_text()))
        (MS / "ocr" / f"{year}-cells.json").write_text(json.dumps(old))
        print(len(old), "cells kept")
        return
    lines: list[tuple] = []
    tally: dict[str, int] = defaultdict(int)
    for c in cs:
        f = fips[re.sub(r"[^a-z]", "", c.lower().replace("_amended", ""))]
        mine = {k[1:]: v for k, v in cert.items() if k[0] == f}
        votes, totals, cols = county(year, c, runs, mine, fips=f)
        tw = twins(year, f, votes, cols, runs)
        notes = []
        if not cols:  # a county on its own form (Hinds): OpenElections' figures, where they come to every certified total
            oe = second(year, f)
            sums = {r: sum(q.get((r[0], r[3]), 0) for q in oe.values()) for r in runs if r[3] in ("DEMOCRAT", "REPUBLICAN") and r[0] not in DISTRICTS and r[:3] in mine}
            if oe and sums and all(v == mine[r[:3]] for r, v in sums.items()):
                lines += whole_county(year, f)
                tally["own form, OpenElections' figures"] += len(sums)
                print(f"{c:16} {len(oe):3} precincts  own form: OpenElections' figures, exact to the certified totals")
                continue
        final: dict = {}
        for r in runs:
            want = mine.get(r[:3])
            if r not in lead(year) or want is None:
                continue
            final[r], how = check(votes, cols, runs, r, want, year, f, tw)
            tally[how if not how.startswith("off") else "off"] += 1
            if how.startswith("off"):
                notes.append(f"{r[0]}{r[1]} {r[2].split()[-1]} {want}: {how}")
            final[r], rest = settle(final[r], want, how, totals.get(r))
            if rest:
                lines.append((f, "COUNTY FLOATING", *r, rest))
                tally["votes on the county line"] += rest
        here = {r[:2] for r in runs if r[:3] in mine}
        tw = twins(year, f, {**votes, **{r: {i: [n] for i, n in row.items()} for r, row in final.items()}}, cols, runs)  # names, now the votes are settled
        for r in runs:
            if r[0] in DISTRICTS and r[:2] not in here:
                continue  # that district is not in this county
            row = final.get(r)
            if row is None and year == 2020 and not os.environ.get("MS_MINORS"):
                continue  # the seven other tickets are not taken from the scans (see split_official.president_2020, MS)
            if row is None and year == 2020:
                # One of the seven other tickets. No certified county figure exists for it: the row is held to the
                # sheet's own TOTAL cell. The scan's figures stand where they add up to it (a cell that read blank
                # is 0); where they do not, VEST's transcription of the same sheet is taken if it adds up to the
                # TOTAL, or, with no TOTAL read, if it agrees with nine in ten of the cells the scan did read.
                row = {i: max(0, vote(v)) for i, v in votes.get(r, {}).items()}
                total = totals.get(r)
                vm = vest_minor(f).get(surname(r[2]), {})
                vrow = {i: vm.get(tw[i], 0) for i in range(len(cols))} if len(tw) == len(cols) else None
                if total is not None and sum(row.values()) == total:
                    how = "minor: the scan, exact to the sheet's total"
                elif vrow is not None and total is not None and sum(vrow.values()) == total:
                    row, how = vrow, "minor: second reading, exact to the sheet's total"
                elif vrow is not None and total is None and sum(row.get(i, 0) == n for i, n in vrow.items()) >= 0.9 * len(vrow):
                    row, how = vrow, "minor: second reading, no total read"
                else:
                    how = "minor: unsettled"
                    notes.append(f"{surname(r[2])}: scan {sum(row.values())}, sheet total {total}, second reading {sum(vrow.values()) if vrow is not None else None}")
                    row = vrow if vrow is not None else row
                tally[how] += 1
                lines += [(f, tw.get(i, cols[i].lstrip("?")) or f"PRECINCT {i + 1}", *r, n) for i, n in row.items() if n > 0]
                continue
            if row is None:  # a minor candidate: held to the certified total, or to the sheet's own TOTAL column
                row = {i: max(0, vote(v)) for i, v in votes.get(r, {}).items()}
                want = mine.get(r[:3], totals.get(r) if r[0] not in DISTRICTS else 0)
                if want is not None and sum(row.values()) != want:
                    if sum(row.values()) > want:
                        row = {}
                    if want > sum(row.values()):
                        lines.append((f, "COUNTY FLOATING", *r, want - sum(row.values())))
                elif want is None and sum(row.values()) > 0.05 * sum(sum(final[q].values()) for q in final if q[:2] == r[:2]):
                    continue
            lines += [(f, tw.get(i, cols[i].lstrip("?")) or f"PRECINCT {i + 1}", *r, n) for i, n in row.items() if n > 0]
        print(f"{c:16} {len(cols):3} precincts  {'ok' if not notes else ' | '.join(notes)}")
        if "-v" in sys.argv:
            for i in range(len(cols)):
                print("   ", cols[i], [votes[r].get(i) for r in runs if r in votes])
    print(dict(tally))
    if "--write" in sys.argv:
        with open(MS / str(year) / "recaps.csv", "w", newline="") as fh:
            w = csv.writer(fh)
            w.writerow(["county", "precinct", "office", "district", "candidate", "party", "votes"])
            w.writerows(lines)
        print(len(lines), "lines written")


if __name__ == "__main__":
    main()
