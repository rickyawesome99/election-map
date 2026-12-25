"""Rebuild today's records, field by field, from the standard files alone and compare.

The round trips in races.py check the votes. This goes further: every field a page reads today
(names, parties, incumbency, percentages, flags, notes, order of candidates) is put back together
from the CSV files of a build and set beside today's record. What it lists is what would change on
a page if the loaders were switched now.

    python3 scripts/standard/verify_records.py            # the staged build (.standard-work/build)
    python3 scripts/standard/verify_records.py --accepted # data/standard
"""
import collections
import csv
import json
import os
import re
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
FIPS_STATE = None


def read(base, rel):
    p = os.path.join(base, rel)
    if not os.path.exists(p):
        return []
    with open(p, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


class Standard:
    def __init__(self, base):
        self.race, self.rows = {}, collections.defaultdict(list)
        for y in range(2012, 2027):
            for r in read(base, f"races/{y}.csv"):
                self.race[r["race_id"]] = r
            for t in read(base, f"totals/{y}.csv"):
                self.rows[(t["race_id"], t["round"])].append(t)
        self.alias = collections.defaultdict(dict)
        self.old_of = collections.defaultdict(list)
        for a in read(base, "race_aliases.csv"):
            self.alias[a["kind"]][a["old_id"]] = a["race_id"]
            self.old_of[(a["kind"], a["race_id"])].append(a["old_id"])
        self.carried = {(c["race_id"], c["field"]): float(c["on_file"]) for c in read(base, "races/carried_figures.csv")}
        CARRIED.update(self.carried)
        self.chamber_years = {(c["year"], c["state"], c["office"]): c for c in read(base, "races/chamber_years.csv")}
        self.special = read(base, "races/special_details.csv")
        self.sw_file = read(base, "races/statewide_file.csv")
        self.file26 = read(base, "races/results_2026_file.csv")
        self.source = {s["race_id"]: s for s in read(base, "races/source_details.csv")}

    def deciding(self, rid):
        return self.rows.get((rid, self.race[rid]["deciding_round"]), [])


def num(v):
    return None if v == "" else int(v)


CARRIED = {}


def file_total(rc):
    """The total as the old file had it, where the standard had to raise it (carried_figures.csv)."""
    v = CARRIED.get((rc["race_id"], "total_votes"))
    return int(v) if v is not None else num(rc["total_votes"])


def pcts(S, rid, dem, rep, total):
    dp = round(100 * dem / total, 2) if total else 0
    rp = round(100 * rep / total, 2) if total else 0
    out = {"demPct": S.carried.get((rid, "dem_pct"), dp), "repPct": S.carried.get((rid, "rep_pct"), rp)}
    out["margin"] = S.carried.get((rid, "margin"), round(rp - dp, 2))
    return out


def clean(d):
    return {k: (int(v) if isinstance(v, float) and v == int(v) else v) for k, v in d.items()}


# ── federal ──────────────────────────────────────────────────────────────────
def federal(S, cur, fips_state):
    diffs, n, skipped = [], 0, 0
    for r in cur["fedRaces"]:
        if r["year"] > 2025:
            continue
        n += 1
        office = r["office"]
        st = fips_state[r["key"][:2]] if office == "house" else r["key"][:2]
        special = (r.get("electionType") or "").lower() == "special"
        old = f'{office}-{st}{"-" + r["key"][2:] if office == "house" else ""}-{r["year"]}' + ("-special" if special else "")
        rid = S.alias["past results key"].get(old)
        if not rid:
            diffs.append(f"{old}: no race")
            continue
        rc = S.race[rid]
        if rc["deciding_round"] == "rcv_first":
            skipped += 1  # the two slots of a ranked-choice race decided on first choices are not rows yet
            continue
        rows = S.deciding(rid)
        slot = {s: next((t for t in rows if t["slot"] == s and (t["name_as_filed"] or s != "O")), None) for s in "DR"}
        dem = int(slot["D"]["votes"]) if slot["D"] else 0
        rep = int(slot["R"]["votes"]) if slot["R"] else 0
        total = file_total(rc)
        rec = {"year": int(rc["year"]), "demVotes": dem, "repVotes": rep, "totalVotes": total}
        rec.update(pcts(S, rid, dem, rep, total))
        for s, key in (("D", "dem"), ("R", "rep")):
            t = slot[s]
            if not t:
                continue
            if t["name_as_filed"]:
                rec[f"{key}Candidate"] = t["name_as_filed"]
            if t["party"] != s:
                rec[f"{key}Party"] = t["party"]
            if t["incumbent"] == "appointed":
                rec[f"{key}Appointed"] = True
                rec[f"{key}Incumbent"] = True
            elif t["incumbent"]:
                rec[f"{key}Incumbent"] = True
        if office == "senate":
            rec["seatClass"] = int(rc["post"].split()[-1])
            if rc["type"] == "special":
                rec["electionType"] = "Special"
        elif office == "governor":
            rec["electionType"] = rc["type"].capitalize()
        want = clean({k: v for k, v in r.items() if k not in ("office", "key", "name", "state", "list", "seat") and v is not None and v is not False})
        have = clean(rec)
        if want != have:
            keys = sorted(k for k in set(want) | set(have) if want.get(k) != have.get(k))
            diffs.append(f"{old}: " + "; ".join(f"{k} {want.get(k)!r} -> {have.get(k)!r}" for k in keys))
    for p in cur["pres"]:
        if p["year"] > 2025:
            continue
        n += 1
        old = f'president-{p["stateAbbr"]}-{p["year"]}'
        rid = S.alias["past results key"].get(old)
        rc, rows = S.race[rid], S.deciding(rid)
        slot = {s: next(t for t in rows if t["slot"] == s) for s in "DR"}
        dem, rep, total = int(slot["D"]["votes"]), int(slot["R"]["votes"]), int(rc["total_votes"])
        rec = {"year": int(rc["year"]), "stateAbbr": p["stateAbbr"], "demCandidate": slot["D"]["name_as_filed"], "repCandidate": slot["R"]["name_as_filed"],
               "demVotes": dem, "repVotes": rep, "totalVotes": total, "electoralVotes": int(rc["seats"])}
        rec.update(pcts(S, rid, dem, rep, total))
        for s, key in (("D", "dem"), ("R", "rep")):
            if slot[s]["incumbent"]:
                rec[f"{key}Incumbent"] = True
        want = clean({k: v for k, v in p.items() if v is not None and v is not False and k != "voteMargin"})
        if "voteMargin" in p and p["voteMargin"] != rep - dem:
            diffs.append(f"{old}: voteMargin {p['voteMargin']} -> {rep - dem}")
        have = clean(rec)
        if want != have:
            keys = sorted(k for k in set(want) | set(have) if want.get(k) != have.get(k))
            diffs.append(f"{old}: " + "; ".join(f"{k} {want.get(k)!r} -> {have.get(k)!r}" for k in keys))
    return n, diffs, skipped


# ── state legislatures ───────────────────────────────────────────────────────
OFFICE_OF = {"house": "state_house", "senate": "state_senate"}


def stateleg(S, leg):
    diffs, n, noted = [], 0, []
    by_district = collections.defaultdict(list)
    for old, rid in S.alias["legislative results key"].items():
        rc = S.race[rid]
        base = old.rsplit("-", 1)[0] if rc["post"] else old
        by_district[base].append(rid)
    for x in leg["legResults"]:
        cy = S.chamber_years.get((str(x["year"]), x["abbr"], OFFICE_OF[x["chamber"]]))
        if not cy:
            diffs.append(f'{x["abbr"]} {x["chamber"]} {x["year"]}: no chamber-year row')
        else:
            for field, have in (("mapYear", num(cy["map"])), ("source", cy["source_as_written"]), ("note", cy["note"] or None)):
                if (x.get(field) or None) != (have or None):
                    diffs.append(f'{x["abbr"]} {x["chamber"]} {x["year"]}: {field} {x.get(field)!r} -> {have!r}')
        for key, r in x["districts"].items():
            n += 1
            old = f'stateleg-{x["abbr"]}-{x["chamber"]}-{key}-{x["year"]}'
            rids = sorted(by_district.get(old, []))
            if not rids:
                diffs.append(f"{old}: no race")
                continue
            rcs = [S.race[i] for i in rids]
            rows = [(t, rc) for rc in rcs for t in S.deciding(rc["race_id"])]
            no_count = all(rc["status"] == "no_count" for rc in rcs)
            rec = {}
            if no_count:
                rec.update(demVotes=None, repVotes=None, othVotes=None, totalVotes=None, noCount=True, uncontested=True)
            else:
                d = sum(int(t["votes"] or 0) for t, _ in rows if t["slot"] == "D")
                rp = sum(int(t["votes"] or 0) for t, _ in rows if t["slot"] == "R")
                d = int(S.carried.get((rids[0], "dem_votes"), d))
                rp = int(S.carried.get((rids[0], "rep_votes"), rp))
                total = sum(file_total(rc) or 0 for rc in rcs)
                rec.update(demVotes=d, repVotes=rp, othVotes=total - d - rp, totalVotes=total)
                if all(rc["status"] == "uncontested" for rc in rcs):
                    rec["uncontested"] = True
            cands = []
            for t, rc in rows:
                if not t["name_as_filed"]:
                    continue
                c = {"name": t["name_as_filed"], "party": t["party"], "votes": num(t["votes"])}
                if t["incumbent"]:
                    c["incumbent"] = True
                if t["winner"]:
                    c["winner"] = True
                if rc["post"]:
                    c["post"] = rc["post"]
                cands.append(c)
            if len(rids) > 1:  # seats listed together today, highest vote first
                cands.sort(key=lambda c: -(c["votes"] if c["votes"] is not None else -1))
            if cands or "candidates" in r and r["candidates"] is not None:
                rec["candidates"] = cands
            want = {k: v for k, v in r.items() if v is not False}
            if "candidates" in want:
                want["candidates"] = [{k: v for k, v in c.items() if v is not False and v is not None or k == "votes"} for c in want["candidates"] or []]
            if want != rec:
                keys = sorted(k for k in set(want) | set(rec) if want.get(k) != rec.get(k))
                line = f"{old}: " + "; ".join(f"{k} {str(want.get(k))[:90]} -> {str(rec.get(k))[:90]}" for k in keys)
                diffs.append(line)
    return n, diffs, noted


# ── statewide offices ────────────────────────────────────────────────────────
SW_SOURCE_BACK = {"state_election_office": "state", "site_research": "research"}


def statewide(S):
    diffs, n = [], 0
    written = {w["race_id"]: w for w in S.sw_file}
    path = os.path.join(ROOT, "data-entry", "statewide", "statewide_races.csv")
    for r in csv.DictReader(open(path, encoding="utf-8")):
        n += 1
        w = written.get(r["race_id"])
        rid = S.alias["statewide race id"].get(r["race_id"])
        if not w or not rid:
            diffs.append(f'{r["race_id"]}: not carried')
            continue
        rc, rows = S.race[rid], S.deciding(rid)
        slot = {s: next((t for t in rows if t["slot"] == s), None) for s in "DR"}
        counted = rc["status"] != "no_count"
        dem = int(slot["D"]["votes"] or 0) if slot["D"] else 0
        rep = int(slot["R"]["votes"] or 0) if slot["R"] else 0
        total = file_total(rc) or 0
        src = S.source[rid]
        rec = dict(w)
        rec.pop("standard_race_id", None)
        rec.update(state=rc["state"], year=rc["year"], date=rc["date"], special="1" if rc["type"] == "special" else "0",
                   dem_candidate=slot["D"]["name_as_filed"] if slot["D"] else "", rep_candidate=slot["R"]["name_as_filed"] if slot["R"] else "",
                   winner_slot=next((k for s, k in (("D", "dem"), ("R", "rep")) if slot[s] and slot[s]["winner"]), ""),
                   status=src["status_in_file"], source_detail=src["source_as_written"], note=src["note"])
        if counted:
            rec.update(dem_votes=str(dem), rep_votes=str(rep), total_votes=str(total))
            for key, v in (("dem", dem), ("rep", rep)):
                pct = S.carried.get((rid, f"{key}_pct"), round(100 * v / total, 2))
                rec[f"{key}_pct"] = pct
        same = True
        for k, v in r.items():
            h = rec.get(k, "")
            if k in ("dem_pct", "rep_pct") and v != "" and h != "":
                same = same and abs(float(v) - float(h)) < 1e-9
            elif k in ("dem_votes", "rep_votes", "total_votes", "dem_pct", "rep_pct") and not counted:
                continue  # the file's own blanks and zeros for a race without a count
            elif str(h) != v:
                same = False
                diffs.append(f'{r["race_id"]}: {k} {v!r} -> {str(h)!r}')
        del same
    return n, diffs


# ── special elections ────────────────────────────────────────────────────────
def specials(S):
    diffs, held_elsewhere, n = [], [], 0
    det = {d["special_id"]: d for d in S.special}
    for e in json.load(open(os.path.join(ROOT, "data-entry", "site_files_2026-12", "special_elections.json"), encoding="utf-8")):
        n += 1
        d = det.get(e["id"])
        if not d:
            diffs.append(f'{e["id"]}: not carried')
            continue
        rc = S.race[d["race_id"]]
        rec = {"id": e["id"], "office": d["office_in_list"], "state": rc["state"], "seat": d["seat_in_list"], "seat_label": d["seat_label"], "round": d["round_in_list"],
               "dem_votes": int(d["dem_votes"]), "rep_votes": int(d["rep_votes"]), "total_votes": int(d["total_votes"]),
               "concurrent_regular": int(d["concurrent_regular"]), "tracked_before": int(d["tracked_before"]), "tpl": int(d["tpl"]), "tpl_used": int(d["tpl_used"]),
               "tpl_reason": d["tpl_reason"], "source": d["source_in_list"]}
        for k in ("vacated_by", "reason", "source_url", "note", "first_round", "first_round_date", "dem_candidate", "rep_candidate", "winner", "winner_party"):
            if d[k] != "":
                rec[k] = d[k]
        if d["margin"] != "":
            rec["margin"] = float(d["margin"])
        own = any(o == e["id"] for o in S.old_of[("special election id", d["race_id"])]) and rc["type"] == "special" and len(S.old_of[("special election id", d["race_id"])]) == 1 \
            and not any(k != "special election id" and v for (k, rid2), v in S.old_of.items() if rid2 == d["race_id"])
        rec["date"] = rc["date"] if own else e["date"]
        if own:
            cands = []
            for t in S.deciding(d["race_id"]):
                if not t["name_as_filed"]:
                    continue
                c = {"name": t["name_as_filed"], "party": t["party"]}
                if t["party_label"]:
                    c["label"] = t["party_label"]
                if t["votes"] != "":
                    c["votes"] = int(t["votes"])
                if t["winner"]:
                    c["winner"] = True
                if t["incumbent"]:
                    c["incumbent"] = True
                cands.append(c)
            if e.get("candidates") is not None:
                rec["candidates"] = cands
        want = {k: v for k, v in e.items() if k != "counties" and v is not None}
        if not own:
            want.pop("candidates", None)
            held_elsewhere.append(e["id"])
        if "candidates" in want:
            want["candidates"] = [{k: v for k, v in c.items() if v is not None and v is not False} for c in want["candidates"]]
            if not rc["total_votes"]:
                for c in want["candidates"]:
                    c.pop("votes", None)
        want = clean(want)
        rec = clean(rec)
        if d.get("list_figures"):
            # the race holds a later count than the list: the standard shows the race's figures (the list's are in list_figures)
            for k in ("dem_votes", "rep_votes", "total_votes", "margin"):
                want.pop(k, None), rec.pop(k, None)
        if want != rec:
            keys = sorted(k for k in set(want) | set(rec) if want.get(k) != rec.get(k))
            diffs.append(f'{e["id"]}: ' + "; ".join(f"{k} {str(want.get(k))[:80]} -> {str(rec.get(k))[:80]}" for k in keys))
    return n, diffs, held_elsewhere


# ── 2026 candidates ──────────────────────────────────────────────────────────
def results_2026(S):
    diffs, n = [], 0
    rows = collections.defaultdict(list)
    for c in csv.DictReader(open(os.path.join(ROOT, "data-entry", "results-2026", "candidates.csv"), encoding="utf-8")):
        rows[(c["office"], c["race_id"])].append(c)
    for f in S.file26:
        rid = f["standard_race_id"]
        rc = S.race[rid]
        if f["contest"] == "not_on_ballot":
            continue  # won without a general: the winner's name only, checked by the build
        got = [t for t in S.rows.get((rid, "general"), []) or S.rows.get((rid, rc["deciding_round"]), []) if t["name_as_filed"]]
        # winners the build marked from the count are not the file's
        none_named = "the file names no winner" in rc["note"]
        added = set(rc["note"].split("not named by the file: ", 1)[1].split(" | ")) if "not named by the file: " in rc["note"] else set()
        want = rows.get((f["office"], f["race_id"]), [])
        counted = rc["total_votes"] != "" or any(t["votes"] != "" for t in got)
        for c, t in zip(want, got):
            n += 1
            simple = t["party"] if t["party"] in "DRLGIW" else "O"
            bad = []
            if c["candidate"] != t["name_as_filed"]:
                bad.append("name")
            if c["party_simple"] != simple:
                bad.append(f'party {c["party_simple"]} -> {simple}')
            if counted and int(c["votes"] or 0) != int(t["votes"] or 0):
                bad.append("votes")
            if (c["called_winner"] == "1") != (bool(t["winner"]) and not none_named and t["name_as_filed"] not in added) or (c["incumbent"] == "1") != bool(t["incumbent"]):
                bad.append("winner or incumbent")
            text = t["party_label"] or (t["party"] if t["party"] in "DR" else "")
            if c["party"] != text:
                bad.append(f'party text {c["party"]!r} -> {text!r}')
            if bad:
                diffs.append(f'{rid} {c["candidate"]}: ' + ", ".join(bad))
        if len(want) != len(got):
            diffs.append(f"{rid}: {len(want)} candidate rows -> {len(got)}")
    return n, diffs


def main():
    base = os.path.join(ROOT, "data", "standard") if "--accepted" in sys.argv else os.path.join(ROOT, ".standard-work", "build")
    sys.path.insert(0, os.path.dirname(__file__))
    import build as B
    S = Standard(base)
    cur = json.load(open(os.path.join(ROOT, "data-entry", "site_files_2026-12", "races.json")))
    leg = json.load(open(os.path.join(ROOT, "data-entry", "site_files_2026-12", "stateleg.json")))
    out = {}
    n, d, skipped = federal(S, cur, B.FIPS_STATE)
    out["federal and presidential records"] = (n, d, f"{skipped} ranked-choice races decided on first choices not compared")
    n, d, noted = stateleg(S, leg)
    out["legislative district records"] = (n, d, f"{len(noted)} differ in a race that carries a note")
    out["  of which noted"] = (len(noted), noted, "")
    n, d = statewide(S)
    out["statewide office rows"] = (n, d, "")
    n, d, held = specials(S)
    out["special election records"] = (n, d, f"{len(held)} are held by another file's race, whose candidates are shown instead")
    n, d = results_2026(S)
    out["2026 candidate rows"] = (n, d, "")
    report = {}
    for name, (n, d, extra) in out.items():
        print(f"{name}: {n:,} compared, {len(d):,} differ" + (f" ({extra})" if extra else ""))
        for line in d[:6]:
            print("    " + line[:260])
        report[name] = {"compared": n, "differ": len(d), "note": extra, "lines": d}
    os.makedirs(os.path.join(ROOT, ".standard-work", "review", "phase2"), exist_ok=True)
    json.dump(report, open(os.path.join(ROOT, ".standard-work", "review", "phase2", "record_differences.json"), "w"), indent=1)


if __name__ == "__main__":
    main()
