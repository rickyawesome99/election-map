#!/usr/bin/env python3
"""Read the cached Ballotpedia district pages and extract every special-election contest of the index.

Writes data-entry/specials/state_leg_contests.json: for each index row, the contests found in that
year's section of the district page (general, runoff, primaries), each with candidates, parties and votes.
build_state_leg.py chooses the decisive one.
"""
import csv
import html
import json
import os
import re
import sys
from datetime import datetime

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bp
import build_state_leg

SP = os.path.join(bp.REPO, "data-entry", "specials")


def text(x):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", x))).replace("\xa0", " ").strip()


def num(x):
    d = re.sub(r"[^\d]", "", x)
    return int(d) if d else None


def to_date(s):
    m = re.search(r"(January|February|March|April|May|June|July|August|September|October|November|December) (\d{1,2}), (\d{4})", s)
    return datetime.strptime(" ".join(m.groups()), "%B %d %Y").strftime("%Y-%m-%d") if m else ""


PARTY = {"democratic": "D", "democrat": "D", "republican": "R", "d": "D", "r": "R", "dfl": "D",
         "democratic-farmer-labor": "D", "democratic-npl": "D"}


def pcode(p):
    return PARTY.get(p.strip().lower().replace(" party", ""), "O")


def voteboxes(sec):
    out = []
    for m in re.finditer(r'<div class="votebox">', sec):
        end = sec.find('<div class="votebox">', m.end())
        blk = sec[m.start(): end if end > 0 else len(sec)]
        hm = re.search(r'(?s)<h5 class="votebox-header-election-type">(.*?)</h5>', blk)
        rt = re.search(r'(?s)<p class="results_text">(.*?)</p>', blk)
        tb = re.search(r'(?s)<table class="results_table">(.*?)</table>', blk)
        if not hm or not tb:
            continue
        cands, other = [], 0
        for tr in re.findall(r"(?s)<tr([^>]*)>(.*?)</tr>", tb.group(1)):
            attrs, row = tr
            if "non_result_row" in attrs:
                continue
            cell = re.search(r'(?s)<td class="votebox-results-cell--text"[^>]*>(.*?)</td>', row)
            nums = re.findall(r'(?s)<td class="votebox-results-cell--number"[^>]*>(.*?)</td>', row)
            if not cell or not nums:
                continue
            name = text(cell.group(1))
            votes = num(text(nums[-1]))
            if re.match(r"Other/Write-in", name):
                other += votes or 0
                continue
            pm = re.search(r"\(([^()]*)\)\s*$", name)
            party = pm.group(1) if pm else ""
            name = re.sub(r"\s*\([^()]*\)\s*$", "", name).strip()
            cands.append({"name": name, "party": pcode(party.split("/")[0]) if party else "O", "label": party,
                          "votes": votes, "winner": "winner" in attrs,
                          "incumbent": bool(re.search(r"<strong><u>|<u><strong>|<b><u>", cell.group(1)))})
        tot = re.search(r"Total votes: ([\d,]+)", blk)
        out.append({"header": text(hm.group(1)), "date": to_date(text(rt.group(1))) if rt else "", "candidates": cands,
                    "other": other, "total": num(tot.group(1)) if tot else None, "fmt": "votebox", "pos": m.start()})
    return out


def old_tables(sec):
    out = []
    for m in re.finditer(r"(?s)<table[^>]*>(.*?)</table>", sec):
        t = m.group(1)
        hm = re.search(r"(?s)<caption[^>]*>(.*?)</caption>", t) or re.search(r'(?s)<th[^>]*colspan="[3-9]"[^>]*>(.*?)</th>', t)
        if not hm or "Votes" not in t or "Candidate" not in t:
            continue
        cands, total = [], None
        for row in re.findall(r"(?s)<tr[^>]*>(.*?)</tr>", t):
            tds = re.findall(r"(?s)<td[^>]*>(.*?)</td>", row)
            if len(tds) == 2 and "Total Votes" in text(tds[0]):
                total = num(text(tds[1]))
            if len(tds) != 5:
                continue
            party, cand, votes = text(tds[1]), tds[2], num(text(tds[4]))
            name = re.sub(r"\s+Incumbent$", "", text(cand)).strip()
            if not name or name == "Candidate":
                continue
            cands.append({"name": name, "party": pcode(party), "label": party, "votes": votes,
                          "winner": "check mark" in cand, "incumbent": bool(re.search(r"Incumbent", text(cand)))})
        if cands:
            out.append({"header": text(hm.group(1)), "date": "", "candidates": cands, "other": 0, "total": total,
                        "fmt": "table", "pos": m.start()})
    return out


def sections(s):
    """(year, html) for each numeric election-year heading on a district page."""
    heads = [(m.start(), int(m.group(1)), m.group(2)) for m in
             re.finditer(r'<h(\d)[^>]*>\s*<span class="mw-headline" id="([^"]+)"', s)]
    out = []
    for i, (pos, lvl, hid) in enumerate(heads):
        ym = re.match(r"(20\d\d)(?:[-_.].*)?$", hid)
        if not ym:
            continue
        end = next((p for p, l, _ in heads[i + 1:] if l <= lvl), len(s))
        out.append((int(ym.group(1)), s[pos:end]))
    return out


def main():
    rows = list(csv.DictReader(open(os.path.join(SP, "state_leg_index.csv"))))
    res, missing, state_cache = [], 0, {}
    for r in rows:
        d = r["general_date"] or r["primary_date"]
        if d and d < "2012-11-06":
            continue
        p = bp.cache_path(r["page"])
        if not os.path.exists(p):
            # 2018 on, the state's yearly page carries the same vote tables, each headed with the office's name.
            sp_path = bp.cache_path(r["state_page"]) if r["state_page"] else ""
            if sp_path and os.path.exists(sp_path):
                if sp_path not in state_cache:
                    html_ = bp.strip_scripts(open(sp_path, encoding="utf-8", errors="replace").read())
                    state_cache[sp_path] = sorted(voteboxes(html_) + old_tables(html_), key=lambda c: c["pos"])
                want = re.sub(r"\s+", " ", r["office"]).lower()
                loose = lambda t: re.sub(r"[^a-z0-9]", "", re.sub(r"\bdistrict\b", "", t.lower()))
                # The index and the result boxes name an office differently ("Florida State House 3" against
                # "Florida House of Representatives District 3"): compare state, chamber and district.
                def office_key(t):
                    po = build_state_leg.parse_office(re.sub(r"\s+", " ", t).strip())
                    return (po[0], po[1], build_state_leg.norm(po[2])) if po else None
                want_key = office_key(r["office"])
                def same_office(header):
                    m = re.search(r" for (.+)$", header)
                    return bool(m) and want_key is not None and office_key(m.group(1)) == want_key
                found = [dict(c, section_year=int((d or r["index_year"])[:4]), sub="") for c in state_cache[sp_path]
                         if re.search(r"special", c["header"], re.I) and (
                             re.sub(r"\s+", " ", c["header"]).lower().endswith(" for " + want) or same_office(c["header"])
                             or (c["fmt"] == "table" and re.match(re.escape(loose(want)) + r"(special|general|runoff|primary|\d{4}|$)", loose(c["header"]))))]
                for c in found:
                    c.pop("pos", None)
                if found or len(state_cache[sp_path]) > 0:
                    res.append({**r, "contests": found, "blurb": "", "from": "state page"})
                    continue
            missing += 1
            continue
        s = bp.strip_scripts(open(p, encoding="utf-8", errors="replace").read())
        year = int((d or r["index_year"])[:4])
        years = {year, int(r["index_year"])}
        contests, blurb = [], ""
        for y, sec in sections(s):
            if y not in years and y != year + 1:
                continue
            found = sorted(voteboxes(sec) + old_tables(sec), key=lambda c: c["pos"])
            subs = [(m.start(), text(m.group(1))) for m in re.finditer(r"(?s)<h[456][^>]*>(.*?)</h[456]>", sec)]
            for c in found:
                c["section_year"] = y
                prev = [t for p0, t in subs if p0 < c["pos"] and not t.startswith(("General election for", "Special general", "Special ", "Democratic primary", "Republican primary"))]
                c["sub"] = prev[-1] if prev else ""
                if re.search(r"special", c["sub"], re.I) and not re.search(r"special", c["header"], re.I):
                    c["header"] = "Special: " + c["header"]
                c.pop("pos")
            if y in years and not blurb:
                sm = re.search(r"(?s)<h[456][^>]*>(?:(?!</h[456]>).)*?Special election.*?</h[456]>", sec)
                blurb = text(sec[sm.start():] if sm else sec)[:900]
            contests += [c for c in found if re.search(r"special", c["header"], re.I) or
                         (y in years and re.search(r"special", text(sec)[:1500], re.I) and len(found) <= 3 and y % 2 == 1)]
        res.append({**r, "contests": contests, "blurb": blurb})
    json.dump(res, open(os.path.join(SP, "state_leg_contests.json"), "w"), indent=0, ensure_ascii=False)
    n0 = sum(1 for x in res if not x["contests"])
    print(len(res), "specials parsed;", n0, "with no contest found;", missing, "pages not downloaded yet")


if __name__ == "__main__":
    main()
