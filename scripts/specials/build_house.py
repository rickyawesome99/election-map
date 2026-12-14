#!/usr/bin/env python3
"""Results of every U.S. House special election since November 2012, from each race's Wikipedia article.

Reads data-entry/specials/house_specials_list.csv (house_list.py), writes data-entry/specials/house_specials.csv.
The decisive round is the entry (runoff where one was held, user rule 2026-12-13); the first round is kept in
`first_round`. Fusion lines (New York) are folded into one row per candidate.
"""
import csv
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import wp

SP = os.path.join(wp.REPO, "data-entry", "specials")

# Article that actually holds the results box, where the list's link does not.
ARTICLE = {
    ("NY", "3", "2024-02-13"): "Template:2024NY3",
    ("NY", "26", "2024-04-30"): "Template:2024NY26",
    ("NJ", "1", "2014-11-04"): "2014 United States House of Representatives elections in New Jersey",
}
# Hand entries: races whose article has no results box.
MANUAL = {
    # Ranked choice: final round (site rule). First choices: Peltola 74,817, Palin 58,339, Begich 52,536.
    ("AK", "AL", "2022-08-16"): {
        "candidates": [{"name": "Mary Peltola", "party": "D", "votes": 91266, "winner": True},
                       {"name": "Sarah Palin", "party": "R", "votes": 86026}],
        "total": 177292, "round": "rcv-final",
        "first_round": "Mary Peltola (D) 74,817; Sarah Palin (R) 58,339; Nick Begich III (R) 52,536",
        "note": "Ranked choice: the entry is the final round. Wikipedia infobox, citing the Division of Elections RCV report.",
    },
}
MANUAL[("NJ", "1", "2014-11-04")] = {
    "candidates": [{"name": "Donald Norcross", "party": "D", "votes": 85923, "winner": True},
                   {"name": "Garry Cobb", "party": "R", "votes": 59710},
                   {"name": "Scot John Tomaszewski", "party": "O", "label": "We Deserve Better", "votes": 2201},
                   {"name": "Robert Shapiro", "party": "O", "label": "Stop Boss Politics", "votes": 1491},
                   {"name": "Donald Letton", "party": "O", "label": "Democratic-Republican", "votes": 613}],
    "total": 149938, "round": "general", "first_round": "",
    "note": "Ballotpedia (New Jersey's 1st Congressional District elections, 2014), which marks the count unofficial; no results table on Wikipedia. Recheck against the Division of Elections canvass.",
}
# Nonpartisan special ballots: the candidates' actual parties.
PARTY_FIX = {"Trent Kelly": "R", "Walter Zinn": "D"}
NOTE = {
    ("OK", "1", "2026-11-03"): "No separate contest: the governor designated the regular general election as the special for the unexpired term, so the vote is the regular race's.",
}
SKIP_TITLE = re.compile(r"primary|caucus|convention|canvass|firehouse", re.I)


def party_code(p):
    p = p.lower()
    if p.startswith("democrat") or "farmer" in p:
        return "D"
    if p.startswith("republican"):
        return "R"
    return "O"


def label(p):
    p = re.sub(r"\s*\((?:United States|US|[A-Z][a-z]+(?: [A-Z][a-z]+)*)\)", "", p).strip()
    return re.sub(r"\s+Party.*$", "", p)


def fold(cands):
    """One row per candidate: a 'Total' line wins, otherwise party lines are summed; party = the major line."""
    by = {}
    for c in cands:
        k = c["name"]
        if not k or c["votes"] is None and len(cands) > 1 and c["party"].lower() == "total":
            continue
        e = by.setdefault(k, {"name": k, "party": None, "label": None, "votes": 0, "total": None, "winner": False,
                              "incumbent": False})
        pl = c["party"].lower()
        if pl in ("total", "total votes"):
            e["total"] = c["votes"]
        else:
            code = party_code(c["party"])
            if e["party"] is None or (e["party"] == "O" and code != "O"):
                e["party"], e["label"] = code, label(c["party"])
            e["votes"] += c["votes"] or 0
        e["winner"] |= c["winner"]
        e["incumbent"] |= c["incumbent"]
    out = []
    for e in by.values():
        if e["total"] is not None:
            e["votes"] = e["total"]
        e.pop("total")
        e["party"] = e["party"] or "O"
        out.append(e)
    out.sort(key=lambda e: -(e["votes"] or 0))
    if out and not any(e["winner"] for e in out):
        out[0]["winner"] = True
    return out


def pick(r, bs):
    """Boxes of this special's general rounds, in page order."""
    st, d = r["state"], r["district"]
    ordn = {"AL": "at-large"}.get(d) or f"{d}{'th' if 10 <= int(d) % 100 <= 20 else {1: 'st', 2: 'nd', 3: 'rd'}.get(int(d) % 10, 'th')}"
    own = "special election" in r["article"] and "House of Representatives elections" not in r["article"]
    out = []
    for b in bs:
        t = b["title"]
        if SKIP_TITLE.search(t) and not re.search(r"jungle|blanket|special election", t, re.I):
            continue
        if re.search(r"(Democratic|Republican|Green|Libertarian|No Labels|Legal Marijuana Now|Grassroots)[^,]*(primary|caucus|canvass)", t, re.I):
            continue
        if re.search(r"convention|firehouse", t, re.I):
            continue
        sp = re.search(r"special|vacancy", t, re.I)
        if own and r["article"].startswith("Template:") is False and not sp and len(bs) > 6:
            continue
        if not own and not r["article"].startswith("Template:"):
            if not (sp and ordn in t) and not (ordn in t and (st, d, r["date"]) in NOTE):
                continue
        if own and sp and re.search(r"\d+(st|nd|rd|th)", t) and ordn not in t and ordn != "at-large":
            if not re.search(r"Florida's (1st|19th)", t):  # two articles carry a copied title
                continue
        out.append(b)
    if own and len(out) > 2:
        spb = [b for b in out if re.search(r"special|vacancy", b["title"], re.I)]
        out = spb or out
    return out


def main():
    rows = list(csv.DictReader(open(os.path.join(SP, "house_specials_list.csv"))))
    out, problems = [], []
    for r in rows:
        key = (r["state"], r["district"], r["date"])
        rec = {"state": r["state"], "district": r["district"], "date": r["date"], "vacated_by": r["vacated_by"],
               "reason": r["reason"], "article": r["article"], "note": NOTE.get(key, "")}
        if key in MANUAL:
            m = MANUAL[key]
            cands, total = m["candidates"], m["total"]
            rec.update(round=m["round"], first_round=m["first_round"], note=m["note"])
        else:
            art = ARTICLE.get(key, r["article"])
            rr = dict(r, article=art)
            bs = pick(rr, wp.boxes(wp.get(art)))
            if not bs:
                problems.append(f"NO BOX {key} {art}")
                continue
            final = bs[-1]
            cands = fold(final["candidates"])
            for c in cands:
                if c["name"] in PARTY_FIX and c["party"] == "O":
                    c["party"], c["label"] = PARTY_FIX[c["name"]], "Republican" if PARTY_FIX[c["name"]] == "R" else "Democratic"
            total = final["total"] or sum(c["votes"] or 0 for c in cands)
            rec["round"] = "runoff" if len(bs) > 1 else "general"
            rec["first_round"] = "; ".join(f'{c["name"]} ({c["party"]}) {c["votes"]:,}' for c in fold(bs[0]["candidates"])[:8] if c["votes"]) if len(bs) > 1 else ""
            if len(bs) > 2:
                problems.append(f"{len(bs)} boxes {key}: " + " / ".join(b["title"][:50] for b in bs))
        win = next(c for c in cands if c.get("winner"))
        if win["name"].split()[-1].lower() not in r["winner"].lower():
            problems.append(f"WINNER MISMATCH {key}: box {win['name']} vs list {r['winner']}")
        d = max((c for c in cands if c["party"] == "D"), key=lambda c: c["votes"] or 0, default=None)
        rp = max((c for c in cands if c["party"] == "R"), key=lambda c: c["votes"] or 0, default=None)
        s = sum(c["votes"] or 0 for c in cands)
        if total and abs(s - total) > 0.02 * total:
            problems.append(f"SUM {key}: candidates {s} vs total {total}")
        total = max(total or 0, s)
        rec.update(
            winner=win["name"], winner_party=win["party"],
            dem_candidate=d["name"] if d else "", dem_votes=d["votes"] if d else 0,
            rep_candidate=rp["name"] if rp else "", rep_votes=rp["votes"] if rp else 0,
            total_votes=total,
            candidates=json.dumps([{k: v for k, v in c.items() if v not in (False, None, "")} for c in cands], ensure_ascii=False),
        )
        out.append(rec)
    cols = ["state", "district", "date", "round", "winner", "winner_party", "dem_candidate", "dem_votes", "rep_candidate",
            "rep_votes", "total_votes", "candidates", "first_round", "vacated_by", "reason", "article", "note"]
    with open(os.path.join(SP, "house_specials.csv"), "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=cols)
        w.writeheader()
        w.writerows(out)
    for o in out:
        print(o["date"], f'{o["state"]}-{o["district"]:>2}', o["round"][:7].ljust(7), f'{o["dem_candidate"][:18]:18} {o["dem_votes"]:>7}  {o["rep_candidate"][:18]:18} {o["rep_votes"]:>7}  tot {o["total_votes"]:>7}  W {o["winner"]} ({o["winner_party"]})')
    print(len(out), "of", len(rows))
    print("\n".join(problems))


if __name__ == "__main__":
    main()
