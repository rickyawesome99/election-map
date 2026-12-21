#!/usr/bin/env python3
"""State precinct files for 2012 and 2014 that replaced the last third-party cells (2026-12-21) → {ST}.official.parquet.

Called by split_official.py (same command: split_official.py ST YEAR). Sources, under raw/official/:
  pa/{year}/ElectionReturns_{year}_General_PrecinctReturns.txt   Department of State, pa.gov "election data" page (field list in the
        ReadMe beside it). The precinct is the county's code, the name the 2024 precincts carry.
  il/2014/43-*.csv    State Board of Elections, "Precinct Downloads by Jurisdiction" (city boards apart from their county).
  mo/precinct/        Secretary of State precinct extract, Nov2012PrecinctVotes.txt and 2014.xlsx ("Official 2014 Precinct Data").
  ks/2014/state/      Secretary of State precinct workbooks (governor, U.S. House, U.S. Senate, Kansas House). The governor file
        leaves out Johnson, Sedgwick, Shawnee and Wyandotte, and the Kansas House file gives those four one county line; their
        precincts come from the counties' own reports (kansas_big_counties).
  ne/{year}/*.xls     Secretary of State county workbooks, one block per contest.
Missouri, Kansas and Nebraska files are the states' own documents, read from the copies kept in OpenElections' source archive.
"""
from __future__ import annotations

import csv
import gzip
import io
import json
import re
from pathlib import Path

import pandas as pd

from split_official import COLS, RAW, county_fips, statewide_contest, write

OFF = RAW / "official"
PARTY = {"DEM": "DEMOCRAT", "DEMOCRATIC": "DEMOCRAT", "REP": "REPUBLICAN", "GRN": "GREEN", "LIB": "LIBERTARIAN", "IND": "INDEPENDENT",
         "CST": "CONSTITUTION", "CON": "CONSTITUTION", "ZZZ": "INDEPENDENT"}


def sq(x: object) -> str:
    return re.sub(r"\s+", " ", str(x)).strip()


def ckey(x: str) -> str:
    return re.sub(r"[^a-z]", "", x.lower().replace(" county", ""))


def finish(st: str, year: int, rows: list[tuple]) -> None:
    df = pd.DataFrame(rows, columns=COLS).groupby(COLS[:-1], as_index=False)["votes"].sum()
    print(st, year, "counties", df["county"].nunique(), "precincts", df[["county", "jurisdiction", "precinct"]].drop_duplicates().shape[0],
          df.groupby("office")["votes"].sum().to_dict(), "districts", df[df["district"] != ""].groupby("office")["district"].nunique().to_dict())
    write(st, year, df, variant="official")


def contest(title: str):
    """A contest title → (office, district), the legislature included."""
    t = sq(title).upper()
    m = re.match(r"STATE (SENATOR|REPRESENTATIVE) - DISTRICT (\d+)$", t)
    if m:
        return ("SLDU" if m[1] == "SENATOR" else "SLDL"), m[2]
    m = re.match(r"(\d+)(?:ST|ND|RD|TH) (SENATE|REPRESENTATIVE|CONGRESS)$", t)
    if m:
        return {"SENATE": "SLDU", "REPRESENTATIVE": "SLDL", "CONGRESS": "USH"}[m[2]], m[1]
    return statewide_contest(t)


def pennsylvania_precincts(year: int) -> None:
    r = pd.read_csv(OFF / "pa" / str(year) / f"ElectionReturns_{year}_General_PrecinctReturns.txt", dtype=str, na_filter=False, header=None, encoding="latin-1")
    office = {"USP": "PRES", "USS": "USS", "GOV": "GOV", "USC": "USH", "STS": "SLDU", "STH": "SLDL"}
    rows = []
    for off, dist, pc, fc, last, first, pty, v in zip(r[8], r[5], r[3], r[27], r[11], r[12], r[9], r[15]):
        o = office.get(off.strip())
        if o:
            rows.append(("42" + fc.strip().zfill(3), "", pc.strip(), o, str(int(dist)) if o in ("USH", "SLDU", "SLDL") else "",
                         sq(f"{first} {last}").upper(), "" if pty == "R/D" else PARTY.get(pty.strip(), pty.strip()), False, "TOTAL", int(v)))
    if year == 2012:  # the file leaves out precincts in four counties (Cambria most): what the state's county returns have beyond it
        from split_official import pennsylvania
        pennsylvania(year)
        want = pd.read_parquet(RAW / "medsl" / str(year) / "by_state" / "PA.official.parquet")
        have: dict[tuple, int] = {}
        for r in rows:
            k = (r[0], r[3], r[4], r[6])
            have[k] = have.get(k, 0) + r[9]
        n = 0
        for (c, o, d, pty), g in want[~want["writein"]].groupby(["county", "office", "district", "party"]):
            gap = int(g["votes"].sum()) - have.get((c, o, d, pty), 0)
            if pty and gap > 0:
                rows.append((c, "", "COUNTY FLOATING", o, d, g["candidate"].iloc[0], pty, False, "TOTAL", gap))
                n += gap
        print("PA 2012: votes added from the county returns", n)
    finish("PA", year, rows)


def illinois_precincts(year: int) -> None:
    fips = county_fips("IL")
    rows, spell = [], {}
    for p in sorted((OFF / "il" / str(year)).glob("*.csv")):
        name = p.stem.split("-", 2)[2].rsplit("-", 1)[0]  # "ADAMS", "CITY OF AURORA-KANE"
        city, _, cty = name.partition("-") if name.startswith("CITY OF") else ("", "", name)
        for r in csv.DictReader(open(p, newline="", encoding="latin-1")):
            k = int(r["EISContestID"] or 0)  # the State Board's own contest number; the titles are each county's
            c = ("USS", "") if k == 150 else ("GOV", "") if k == 180 else ("USH", str((k - 240) // 10)) if 250 <= k <= 420 else \
                ("SLDU", str((k - 780) // 10)) if 790 <= k <= 1370 else ("SLDL", str((k - 1370) // 10)) if 1380 <= k <= 2550 else None
            cand = sq(r["CandidateName"]).upper()
            if not c or k % 10 or re.search(r"\b(UNDER|OVER) ?-?VOTES?\b|BLANK", cand):
                continue
            wi = "WRITE" in cand
            cand = spell.setdefault((r["EISContestID"], r["EISCandidateID"]), cand)  # one spelling per candidate number ("RAUNER ( BRUCE")
            rows.append((fips[ckey(cty)], city or cty.upper(), sq(r["PrecinctName"]).upper(), *c, "WRITE-IN" if wi else cand,
                         "" if wi else PARTY.get(r["PartyName"].strip().upper(), r["PartyName"].strip().upper()), wi, "TOTAL", int(r["VoteCount"] or 0)))
    # One party per candidate: Kendall County's file prints Dennis Anderson (D, 14th) as a Republican
    votes: dict[tuple, dict[str, int]] = {}
    for r in rows:
        if not r[7]:
            d = votes.setdefault((r[3], r[4], r[5]), {})
            d[r[6]] = d.get(r[6], 0) + r[9]
    best = {k: max(v, key=v.get) for k, v in votes.items()}
    rows = [r if r[7] else (*r[:6], best[(r[3], r[4], r[5])], *r[7:]) for r in rows]
    finish("IL", year, rows)


def missouri_precincts(year: int) -> None:
    """Rows are county, precinct, contest, candidate, votes. The builder's missouri_cities() places St. Louis city and
    the Kansas City board. In 2012 Cole County's lines were pasted from a wrapped report: a few have the contest stuck to
    the precinct or an extra blank field, so a line is read from its contest title outward. The file names no party."""
    fips = county_fips("MO")
    fips["stlouiscity"], fips["stlouis"], fips["kansascity"] = "29510", "29189", "29095"
    if year == 2012:
        raw = [ln.rstrip("\r\n").split("\t") for ln in open(OFF / "mo" / "precinct" / "Nov2012PrecinctVotes.txt", encoding="latin-1")]
    else:
        d = pd.read_excel(OFF / "mo" / "precinct" / "2014.xlsx", dtype=str, na_filter=False)
        d = d[d["County Name"].str.strip() != ""]
        raw = d[["County Name", "Precinct Name", "Office Title", "Candidate Ballot Name", "Yes votes", "No votes"]].values.tolist()
    office = re.compile(r"(U\. ?S\. President.*|U\. ?S\. Senator|Governor|U\. ?S\. Representative - District \d+|State (?:Senator|Representative) - District \d+)$")
    rows, odd = [], 0
    for r in raw:
        r = [sq(x).strip('"') for x in r]
        i = next((k for k, x in enumerate(r) if k and office.search(x)), None)
        if i is None or len(r) < i + 3 or re.search(r"Lieutenant Governor", r[i]):
            continue
        title = office.search(r[i])[1]
        pre = sq(" ".join(x for x in [*r[1:i], r[i][: office.search(r[i]).start()]] if x))
        odd += i != 2
        c = contest(re.sub(r"U\. S\.", "U.S.", title))
        cty = r[0]
        cand = sq(re.split(r",(?! ?(?:JR|SR|I{2,3})\b)", r[i + 1].upper())[0]) if c[0] == "PRES" else r[i + 1].upper()
        v = r[i + 2].replace(",", "")
        rows.append((fips[ckey(cty)], cty.upper(), pre.upper(), *c, cand, "", False, "TOTAL", int(float(v or 0))))
    print("MO", year, "lines read from a shifted contest column:", odd)
    finish("MO", year, rows)


def kansas_state(year: int) -> list[tuple]:
    fips = county_fips("KS")
    rows = []
    for f, o in (("governor", "GOV"), ("us_senate", "USS"), ("us_house", "USH"), ("ks_house", "SLDL")):
        d = pd.read_excel(io.BytesIO(gzip.open(OFF / "ks" / str(year) / "state" / f"{year}_general_{f}_official_results.xls.gz").read()), dtype=str, na_filter=False)
        for r in d.to_dict("records"):
            if not r["VOTES"].strip():
                continue
            cand = sq(f"{r['FIRST']} {r['LAST']}").upper()
            pty = r["PARTY"].strip().upper()
            rows.append((fips[ckey(r["COUNTY"])], r["COUNTY"].strip().upper(), sq(r["PRECINCT"]), o, r.get("DISTRICT", "").strip() if o in ("USH", "SLDL") else "",
                         cand, PARTY.get(pty, pty), "WRITE" in cand, "TOTAL", int(float(r["VOTES"]))))
    return rows


def nebraska_precincts(year: int) -> None:
    """Blocks: a "For …" title, a line of candidate names with their party code, then a line per precinct ending in the
    total. Early votes are one county line in most counties. The legislature is nonpartisan ("NP"): the builder fills the
    party from the site. A write-in column is skipped."""
    fips = county_fips("NE")
    rows, bad = [], []
    for p in sorted((OFF / "ne" / str(year)).glob("*.xls")):
        if "SW OFFICIAL" in p.name:
            continue
        cty = p.stem.strip()
        d = pd.read_excel(p, header=None).astype(object).where(lambda x: x.notna(), None)
        cur, names = None, []
        for r in d.itertuples(index=False):
            cells = [sq(v) for v in r if isinstance(v, str)]
            ts = [v for v in cells if re.match(r"For ", v)]
            if ts:  # Douglas and Lancaster set several contests side by side
                cur = []
                for t in ts:
                    m = re.search(r"Member of the Legislature - LD0*(\d+)", t)
                    g = re.search(r"Representative in Congress - CG0*(\d+)", t)
                    cur.append(("SLDU", m[1]) if m else ("USH", g[1]) if g else ("PRES", "") if "President and Vice" in t else ("USS", "") if "United States Senator" in t and "TERM" not in t.upper()
                               else ("GOV", "") if t.startswith("For Governor") else None)
                names = None
                continue
            if not cur:
                continue
            if names is None:
                if "Total" in cells:
                    names, k = [], 0
                    for v in r[1:]:  # (contest, candidate, party); each contest's columns end with its Total
                        if v is None:
                            names.append(None)
                            continue
                        x = sq(v)
                        m = re.match(r"(.*?)\s+([A-Z]{2,4})$", x)
                        names.append((cur[k] if k < len(cur) else None, *((m[1], m[2]) if m and x != "Total" else (x, ""))))
                        k += x == "Total"
                continue
            lab = r[0]
            if lab is None or not sq(lab):
                continue
            lab = lab.strftime("%-m-%-d") if hasattr(lab, "strftime") else sq(int(lab) if isinstance(lab, float) and lab == int(lab) else lab)
            if re.match(r"(grand )?totals?:?$", lab, re.I):
                cur = None
                continue
            got = 0
            for n, v in zip(names, r[1:]):
                if n is None or v is None:
                    continue
                v = int(float(str(v).replace(",", "") or 0))
                if n[1] == "Total":
                    if v != got:
                        bad.append((cty, n[0], lab, got, v))
                    got = 0
                    continue
                got += v
                if n[0] is None:
                    continue
                cand = re.sub(r"\s+AND\s.*", "", n[1].upper()) if n[0][0] in ("PRES", "GOV") else n[1].upper()
                wi = "WRITE" in cand
                rows.append((fips[ckey(cty)], cty.upper(), lab, *n[0], cand, "" if n[0][0] == "SLDU" or wi else PARTY.get(n[2], n[2]), wi, "TOTAL", v))
    print("NE", year, "lines whose candidates do not add to the line's total:", len(bad), bad[:4])
    finish("NE", year, rows)


def _ks_name(county: str, x: str) -> str:
    """One name per precinct for the four big counties, as the 2016 shapes write it: the state workbooks and the counties'
    reports differ ("Olathe City Ward 01 Precinct 03" / "Olathe 1-03"; "Kansas City Ward 01 Precinct 01" / "KC 1-1")."""
    x = sq(x)
    if county == "JOHNSON":
        x = re.sub(r"^De ?Soto", "De Soto", re.sub(r"\bCity\b ?(?=Ward|Precinct|\d)", "", x))
        x = re.sub(r"\bWard 0*(\d+) Precinct (\d+)$", r"\1-\2", x)
        x = re.sub(r"Township(?: Precinct)? (\d+)$", r"Twp 0-\1", x)
        return re.sub(r"(?: Precinct)? (\d\d)$", r" 0-\1", x) if not re.search(r"\d-\d\d$", x) else x
    if county == "WYANDOTTE":
        m = re.match(r"(BS|KC|ED|DE) (\d+)-(\d+)$", x)
        if m:
            town = {"BS": "Bonner Springs", "KC": "Kansas City", "ED": "Edwardsville", "DE": "Delaware Township"}[m[1]]
            return f"{town} Ward {m[2]} Precinct {int(m[3]):02d}" if m[1] in ("BS", "KC") else f"{town} Precinct {m[2]}" if m[1] == "ED" else f"{town}"
        x = re.sub(r"^(Edwardsville).*?0*(\d+)(?: Precinct 01)?$", r"\1 Precinct \2", x)
        x = re.sub(r"^(Delaware Township).*", r"\1", x)
        return re.sub(r"Ward 0*(\d+) ", r"Ward \1 ", x)
    if county == "SHAWNEE":
        m = re.match(r"(?:Topeka )?Ward 0*(\d+) .recinct 0*(\d+)", x)
        return f"Topeka Ward {m[1]} Precinct {int(m[2]):02d}" if m else sq(re.sub(r"^\d+ ", "", x))
    if county == "SEDGWICK":
        m = re.match(r"Wichita Precinct (\d+)$", x)
        return f"{m[1]} Precinct" if m else re.sub(r" Precinct 0*(\d+)$", r" \1 Precinct", x)
    return x


def _ks_sovc(path: Path, county: str, titles: dict) -> list[tuple]:
    """A "Statement of Votes Cast" report as text: a race title line, then a line per precinct. Johnson: registered, votes, blank,
    over, then the candidates and write-ins, each with a percentage. Wyandotte: registered, counted, votes, candidates. The
    precincts are listed again under each jurisdiction, so the first listing counts."""
    out: dict[tuple, int] = {}
    cur = None
    for ln in open(path, encoding="utf-8", errors="replace"):
        t = sq(ln)
        hit = next(((o, m[1] if m.groups() else "") for pat, o in titles.items() if (m := re.fullmatch(pat, t, re.I))), None)
        if hit:
            cur = hit
            continue
        if re.search(r"(?i)^Page:|SOVC", t) and "Page" in t:
            cur = None
        m = re.match(r"([A-Z][A-Za-z .]*? \d+-\d+)\s+(.*)$", t)
        if not (m and cur):
            continue
        nums = [int(v) for v in re.findall(r"(?<![\d.])(\d+)(?![\d.]*%)(?!\.\d)", re.sub(r"\d+\.\d+%", " ", m[2]))]
        lead = 4 if county == "JOHNSON" else 3
        for k, v in enumerate(nums[lead:]):
            out.setdefault((m[1], cur, k), v)
    return [(p, o, d, k, v) for (p, (o, d), k), v in out.items()]


def kansas_precincts(year: int = 2014) -> None:
    base = OFF / "ks" / "2014"
    state = kansas_state(year)
    big = {"JOHNSON": "20091", "SEDGWICK": "20173", "SHAWNEE": "20177", "WYANDOTTE": "20209"}
    GOV = [("SAM BROWNBACK", "REPUBLICAN"), ("PAUL DAVIS", "DEMOCRAT"), ("KEEN UMBEHR", "LIBERTARIAN"), ("WRITE-IN", "")]
    county_line = {(r[1], r[4], r[5]): r[9] for r in state if r[3] == "SLDL" and r[1] in big}  # the state's county figure, per district and candidate
    party = {(r[4], r[5]): r[6] for r in state if r[3] == "SLDL"}
    rows = [(f, c, _ks_name(c, p), *rest) for f, c, p, *rest in state if not (c in big and rest[0] == "SLDL")]
    done: set[tuple[str, str]] = set()

    def house(county: str, cells: list[tuple[str, str, int, int]]) -> None:
        """(precinct, district, column, votes) → named rows: a column is the candidate whose county figure it adds to."""
        by: dict[tuple[str, int], int] = {}
        for _p, d, k, v in cells:
            by[(d, k)] = by.get((d, k), 0) + v
        who = {}
        for d in {d for d, _ in by}:
            left = {c: v for (cc, dd, c), v in county_line.items() if (cc, dd) == (county, d)}
            for (dd, k), v in sorted(by.items()):
                if dd == d:
                    c = next((c for c, w in left.items() if w == v), None)
                    who[(d, k)] = c
                    left.pop(c, None)
            if left:
                print(f"  KS {county} House {d}: report {[v for (dd, _), v in by.items() if dd == d]} state {left}: state's county line kept")
            else:
                done.add((county, d))
        for p, d, k, v in cells:
            if (county, d) in done and who[(d, k)]:
                rows.append((big[county], county, _ks_name(county, p), "SLDL", d, who[(d, k)], party[(d, who[(d, k)])], False, "TOTAL", v))

    for county, f, titles in (("JOHNSON", "2014-General---Johnson-County---Precinct-Level.txt.gz", {r"GOV/LT GOV": "GOV", r"STATE REP (\d+)": "SLDL"}),
                              ("WYANDOTTE", "2014-General---Wyandotte-County---Precinct-Level.txt.gz", {r"Gov/Lt Gov": "GOV", r"(?:State Rep(?:resentative)?|Kansas House)\D*(\d+)\D*": "SLDL"})):
        txt = base / "state" / f.replace(".gz", "")
        if not txt.exists():
            txt.write_bytes(gzip.open(base / "state" / f).read())
        cells = _ks_sovc(txt, county, titles)
        for p, o, d, k, v in cells:
            if o == "GOV":
                name, pty = GOV[k]
                rows.append((big[county], county, _ks_name(county, p), "GOV", "", name, pty, name == "WRITE-IN", "TOTAL", v))
        house(county, [(p, d, k, v) for p, o, d, k, v in cells if o == "SLDL"])
    # Sedgwick: the county's canvass as JSON, precincts by code; the state's names are found by the U.S. House vote.
    page = (base / "sedgwick_2014_general.html").read_text()
    races = json.JSONDecoder().raw_decode(page[page.index("const Results = ") + 16:])[0]["Races"]
    ush = {r["Name"]: r for r in races}["U. S. Representative 4th District"]
    mine: dict[str, list[int]] = {}
    for want in ("SCHUCKMAN", "POMPEO"):
        c = next(c for c in ush["Candidates"] if want in c["Name"].upper())
        for p, v in c["PrecinctVotes"].items():
            mine.setdefault(str(p), []).append(int(v))
    theirs: dict[str, dict[str, int]] = {}
    for r in state:
        if r[1] == "SEDGWICK" and r[3] == "USH":
            theirs.setdefault(r[2], {})[surname(r[5])] = r[9]
    bykey: dict[tuple, list[str]] = {}
    for p, v in theirs.items():
        bykey.setdefault((v.get("SCHUCKMAN", 0), v.get("POMPEO", 0)), []).append(p)
    names, lost = {}, []
    for p, v in mine.items():
        if p.isdigit():
            names[p] = f"Wichita Precinct {p}"
            continue
        hit = bykey.get(tuple(v), [])
        if len(hit) > 1:  # two small precincts with the same vote: the code's letters and number
            hit = [h for h in hit if h[0] == p[0] and h.split()[-1] == p[2:]]
        if len(hit) == 1:
            names[p] = hit[0]
        else:
            names[p] = p
            lost.append((p, v, hit))
    print("  KS SEDGWICK codes without one state name:", lost[:8])
    cells = []
    for r in races:
        m = re.fullmatch(r"State Representative (\d+)(?:ST|ND|RD|TH) DISTRICT", r["Name"].strip(), re.I)
        gov = r["Name"].startswith("Governor")
        if not m and not gov:
            continue
        for k, c in enumerate(r["Candidates"]):
            for p, v in c["PrecinctVotes"].items():
                if gov:
                    g = next((g for g in GOV if g[0].split()[-1] in c["Name"].upper()), GOV[3])
                    rows.append((big["SEDGWICK"], "SEDGWICK", _ks_name("SEDGWICK", names[str(p)]), "GOV", "", g[0], g[1], g[0] == "WRITE-IN", "TOTAL", int(v)))
                else:
                    cells.append((names[str(p)], m[1], k, int(v)))
    house("SEDGWICK", cells)
    rows += _shawnee_governor(base / "state", state, big["SHAWNEE"])
    for (cty, d, cand), v in county_line.items():  # no precinct report, or one that disagrees: the state's county line
        if (cty, d) not in done:
            rows.append((big[cty], cty, "COUNTY FLOATING", "SLDL", d, cand, party[(d, cand)], False, "TOTAL", v))
    finish("KS", year, rows)


def surname(n: str) -> str:
    return re.sub(r"[^A-Z ]", "", n.upper()).split()[-1]


# Lines the reader broke: Brownback, Davis, Umbehr, write-in. With them the county adds to its certified 23,621 / 35,826 / 2,482.
SHAWNEE_FIXES: dict[str, tuple[int, int, int, int]] = {
    "Topeka Ward 2 Precinct 10": (55, 214, 10, 0), "Topeka Ward 3 Precinct 03": (29, 113, 7, 0), "Topeka Ward 4 Precinct 14": (0, 15, 1, 0),
    "Topeka Ward 8 Precinct 02": (57, 174, 13, 1), "Topeka Ward 10 Precinct 14": (100, 198, 6, 1), "Topeka Ward 12 Precinct 11": (262, 330, 19, 3),
    "Topeka Ward 15 Precinct 01": (155, 244, 16, 1), "Topeka Ward 15 Precinct 03": (10, 18, 0, 0), "Kingston": (61, 49, 7, 0),
}


def _shawnee_governor(base: Path, state: list[tuple], fips: str) -> list[tuple]:
    """Shawnee's statement of votes is a scan; the machine reading saved beside it has "name, 4 Senate, 4 House, 4 governor"
    figures per line. A line is tied to a precinct by its Senate and House figures, which the state's workbooks give too, so
    a misread name does not matter; its governor figures are then its last four. SHAWNEE_FIXES holds the lines read by eye."""
    txt = base / "2014-General-Election-Shawnee-County---Precinct-Level-SOVC.txt"
    if not txt.exists():
        txt.write_bytes(gzip.open(str(txt) + ".gz").read())
    want: dict[str, list[int]] = {}
    order = {("USS", "BATSON"): 0, ("USS", "ORMAN"): 1, ("USS", "ROBERTS"): 2, ("USH", "CLEMMONS"): 3, ("USH", "JENKINS"): 4, ("USH", "WAKEFIELD"): 5}
    for r in state:
        k = (r[3], surname(r[5]))
        if r[1] == "SHAWNEE" and k in order and r[2] != "ADVANCED":
            want.setdefault(_ks_name("SHAWNEE", r[2]), [0] * 6)[order[k]] = r[9]
    lines = []
    for ln in txt.read_text(errors="replace").split("\n")[:600]:
        t = [re.sub(r"[lI|\]]", "1", x.replace("O", "0")) for x in ln.split()]
        tail = []
        for x in reversed(t):
            if not re.fullmatch(r"\d+", x):
                break
            tail.insert(0, int(x))
        if len(tail) >= 11:
            lines.append((ln, tail))
    got: dict[str, tuple] = {}
    for ln, tail in lines:
        # "1 18" is 118 split by the reader; one page lost its Wakefield column (11 figures)
        tries = [tail[-12:], tail[-11:]] + [(tail[:i] + [int(f"{tail[i]}{tail[i + 1]}")] + tail[i + 2:])[-n:] for i in range(len(tail) - 1) for n in (12, 11)]
        best = (0, "", ())
        for v in tries:
            if len(v) < 11:
                continue
            idx = (0, 1, 2, 3, 4, 5) if len(v) == 12 else (0, 1, 2, 3, 4)
            six = [v[0], v[1], v[2], v[4], v[5], v[6]] if len(v) == 12 else [v[0], v[1], v[2], v[4], v[5]]
            for p, w in want.items():
                n = sum(six[i] == w[i] for i in idx) - 0.1 * (max(v[-4:]) > sum(w[3:]) + 20) - 0.05 * abs(sum(v[-4:]) - sum(w[3:])) / max(1, sum(w[3:]))
                if n > best[0]:
                    best = (n, p, tuple(v[-4:]))
        if best[0] >= 3.6:
            got[best[1]] = best[2]
            continue
        if "--debug" in __import__("sys").argv:
            print("    Shawnee line not tied:", ln[:110])
    got.update(SHAWNEE_FIXES)
    if "--debug" in __import__("sys").argv:
        print("    Shawnee without a governor line:", {p: v for p, v in want.items() if p not in got})
        for p, v in got.items():
            h = want[p]
            if abs(sum(v) - sum(h[3:])) > max(12, 0.08 * sum(h[3:])) or abs((v[0] - v[1]) - (h[4] - h[5])) > max(60, 0.35 * sum(h[3:])):
                print("    look:", p, v, h)
    print("  KS SHAWNEE governor", len(got), "of", len(want), [sum(v[k] for v in got.values()) for k in range(4)])
    who = [("SAM BROWNBACK", "REPUBLICAN"), ("PAUL DAVIS", "DEMOCRAT"), ("KEEN UMBEHR", "LIBERTARIAN"), ("WRITE-IN", "")]
    return [(fips, "SHAWNEE", p, "GOV", "", n, q, n == "WRITE-IN", "TOTAL", v[k]) for p, v in got.items() for k, (n, q) in enumerate(who)]
