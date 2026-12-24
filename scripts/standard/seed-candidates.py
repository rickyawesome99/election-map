#!/usr/bin/env python3
"""One-off: carry today's candidate identities into the standard's spelling list.

Reads .standard-work/current/people.json (scripts/standard/export-current.ts) and writes

  data/edits/candidate_names.csv     every spelling on file -> one person
  data/edits/candidate_aliases.csv   every page address in use today -> the person's id
  .standard-work/review/phase1/      what the user is asked to look at

No merge or split decided so far is lost: a person here is exactly a person the site has a page
for today (the federal, legislative and statewide indexes, joined the way the pages join them).
This script proposes a standard name for each and lists LIKELY matches between people it has
kept apart. It never merges on its own.

Run once at the start of phase 1. It cannot run again: the export of the site's indexes it read
(.standard-work/current/people.json) is no longer made, since the build takes nothing from the
site's own indexes (2026-12-23). Kept as the record of how the names list began; the two files in
data/edits/ are edited by hand and by the build, and are the record.
"""
import collections
import csv
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(__file__))
import names as N  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
CUR = os.path.join(ROOT, ".standard-work", "current")
EDITS = os.path.join(ROOT, "data", "edits")
REVIEW = os.path.join(ROOT, ".standard-work", "review", "phase1")

# Standard names set by hand: people known by a three-word name that the rule would shorten.
HAND_SET = {
    ("FL", "Maria Salazar"): "María Elvira Salazar",
    ("MD", "April Delaney"): "April McClain Delaney",
    ("PA", "Mary Scanlon"): "Mary Gay Scanlon",
    ("NH", "Lily Williams"): "Lily Tang Williams",
}

OFFICE_RANK = {"president": 0, "senate": 1, "governor": 2, "house": 3, "statewide": 4, "state_senate": 5, "state_house": 6}


def main():
    force = "--force" in sys.argv
    out_names = os.path.join(EDITS, "candidate_names.csv")
    if os.path.exists(out_names) and not force:
        sys.exit("data/edits/candidate_names.csv exists. It is the record now; use --force to rebuild it from today's pages.")
    d = json.load(open(os.path.join(CUR, "people.json")))
    states = json.load(open(os.path.join(CUR, "districts.json")))["states"]
    abbr_of = {s["name"]: s["abbr"] for s in states}
    abbr_of["District of Columbia"] = abbr_of.get("District of Columbia", "DC")

    # ── 1. People: one per page today ────────────────────────────────────────
    parent = {}

    def find(x):
        while parent.setdefault(x, x) != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    def union(a, b):
        parent[find(a)] = find(b)

    # A federal page is keyed on the name alone, so one page can hold two people from different
    # states. The standard keeps them apart unless a ruling says they are one person
    # (candidate_rulings.csv, state "AK+MA", both spellings the name).
    rulings_path = os.path.join(EDITS, "candidate_rulings.csv")
    prior = list(csv.DictReader(open(rulings_path))) if os.path.exists(rulings_path) else []
    cross_same = {(frozenset(r["state"].split("+")), r["spelling_a"]) for r in prior if "+" in r["state"] and r["ruling"] == "same"}
    cross_ruled = {(frozenset(r["state"].split("+")), r["spelling_a"]) for r in prior if "+" in r["state"]}
    fed, cross_state = {}, []
    for f in d["federal"]:
        by_state = collections.defaultdict(list)
        for r in f["races"]:
            st = "" if r["office"] == "president" else (r["raceName"][:2] if r["office"] == "house" else abbr_of.get(r["raceName"], ""))
            by_state[st].append(r)
        sts = sorted(k for k in by_state if k)
        if len(sts) < 2:
            fed[f["slug"]] = f
            continue
        # The page's address stays with the state that has the longer record on it.
        home = max(sts, key=lambda st: (len(by_state[st]), st == abbr_of.get(f["state"])))
        # States ruled one person stay together with the home state; the rest become their own people.
        together = {home} | {st for st in sts if (frozenset((home, st)), f["name"]) in cross_same}
        for st in sts:
            if st != home:
                cross_state.append((f["name"], home, st, "; ".join(f'{r["year"]} {r["office"]} {r["raceName"]} {r["party"]}' for r in by_state[home]),
                                    "; ".join(f'{r["year"]} {r["office"]} {r["raceName"]} {r["party"]}' for r in by_state[st]),
                                    "same" if st in together else ("different" if (frozenset((home, st)), f["name"]) in cross_ruled else "")))
        main = dict(f, state=next(k for k, v in abbr_of.items() if v == home), races=[r for st in by_state for r in by_state[st] if st in together or st == ""])
        fed[f["slug"]] = main
        for st in sts:
            if st in together:
                continue
            full = next(k for k, v in abbr_of.items() if v == st)
            fed[f'{f["slug"]}@{st}'] = dict(f, slug=f'{f["slug"]}@{st}', state=full, races=by_state[st], position=None, legSlug=None, split_from=f["slug"])
    leg_abbr = {p["slug"]: p["abbr"] for p in d["leg"]}
    for f in fed.values():  # a legislative record joins the person from its own state
        if f.get("legSlug") and f["state"] and leg_abbr.get(f["legSlug"]) != abbr_of.get(f["state"]):
            f["legSlug"] = None
    leg = {p["slug"]: p for p in d["leg"]}
    sw = {s["key"]: s for s in d["statewide"]}
    for f in fed.values():
        find("f:" + f["slug"])
        if f["legSlug"]:
            union("f:" + f["slug"], "l:" + f["legSlug"])
    for p in leg.values():
        find("l:" + p["slug"])
    for s in sw.values():
        find("s:" + s["key"])
        if s["federalSlug"]:
            target = s["federalSlug"]
            if abbr_of.get(fed[target]["state"]) != s["abbr"] and f'{target}@{s["abbr"]}' in fed:
                target = f'{target}@{s["abbr"]}'
            union("s:" + s["key"], "f:" + target)
        if s["legSlug"]:
            union("s:" + s["key"], "l:" + s["legSlug"])
    def fed_state(f):
        if f["state"]:
            return abbr_of.get(f["state"], "")
        m = re.search(r"· (.+)$", f["position"] or "")
        return abbr_of.get(m.group(1), "") if m else ""

    # Federal spellings folded into a page by the two federal maps.
    fed_spellings = collections.defaultdict(set)
    for sp, canon in d["rulings"]["samePerson"].items():
        fed_spellings[(None, canon)].add(sp)
    for key, canon in d["rulings"]["samePersonInState"].items():
        fed_spellings[(key[:2], canon)].add(key[3:])
    # Rulings: every merge and split decided so far, carried over once, then the user's own.
    if not os.path.exists(rulings_path):
        with open(rulings_path, "w", newline="") as fh:
            w = csv.writer(fh, lineterminator="\n")
            w.writerow(["state", "spelling_a", "spelling_b", "ruling", "evidence"])
            for abbr, a, b, note in d["rulings"]["legMerge"]:
                w.writerow([abbr, a, b, "same", note])
            for abbr, a, b, note in d["rulings"]["legSplit"]:
                w.writerow([abbr, a, b, "different", note])
            for sp, canon in sorted(d["rulings"]["samePerson"].items()):
                w.writerow(["", sp, canon, "same", "carried over from the federal spelling map (lib/candidateSlug.ts SAME_PERSON)"])
            for key, canon in sorted(d["rulings"]["samePersonInState"].items()):
                w.writerow([key[:2], key[3:], canon, "same", "carried over from the federal state-scoped spelling map (lib/candidateSlug.ts SAME_PERSON_IN_STATE)"])
    rulings = list(csv.DictReader(open(rulings_path)))
    node_of = collections.defaultdict(set)  # (state, spelling) -> nodes
    for f in fed.values():
        st = fed_state(f)
        node_of[(st, f["name"])].add("f:" + f["slug"])
        for sp in fed_spellings.get((None, f["name"]), set()) | fed_spellings.get((st, f["name"]), set()):
            node_of[(st, sp)].add("f:" + f["slug"])
    for p in leg.values():
        for sp in set(p["spellings"]) | {p["name"]}:
            node_of[(p["abbr"], sp)].add("l:" + p["slug"])
    for x in sw.values():
        for sp in set(x["spellings"]) | {x["name"]}:
            node_of[(x["abbr"], sp)].add("s:" + x["key"])
    ruled_same = 0
    for r in rulings:
        if r["ruling"] != "same" or not r["state"]:
            continue
        na, nb = node_of.get((r["state"], r["spelling_a"]), set()), node_of.get((r["state"], r["spelling_b"]), set())
        for x in na:
            for y in nb:
                if find(x) != find(y):
                    union(x, y); ruled_same += 1
    print(f"people joined by a ruling beyond what the pages join today: {ruled_same}")
    groups = collections.defaultdict(list)
    for x in list(parent):
        groups[find(x)].append(x)


    alias_to = collections.defaultdict(set)
    for a, target in d["aliases"].items():
        alias_to[target].add(a)

    people = []
    for members in groups.values():
        P = {"spellings": collections.Counter(), "states": set(), "years": set(), "offices": set(), "parties": set(), "old": set(), "seats": set(), "kinds": set(), "display": None, "national": False}
        fs = [fed[m[2:]] for m in members if m[0] == "f"]
        ls = [leg[m[2:]] for m in members if m[0] == "l"]
        ss = [sw[m[2:]] for m in members if m[0] == "s"]
        for f in fs:
            st = fed_state(f)
            P["kinds"].add("federal")
            P["display"] = P["display"] or f["name"]
            P["spellings"][f["name"]] += 1
            for sp in fed_spellings.get((None, f["name"]), set()) | fed_spellings.get((st, f["name"]), set()):
                P["spellings"][sp] += 1
            if "split_from" not in f:
                P["old"].add(f["slug"])
            if st:
                P["states"].add(st)
            for r in f["races"]:
                P["years"].add(r["year"]); P["offices"].add(r["office"]); P["parties"].add(r["party"])
                P["seats"].add(f'{r["year"]} {r["office"]} {r["raceName"]}')
                if r["office"] == "president":
                    P["national"] = True
            if f["position"]:
                P["offices"].add("senate" if "Senator" in f["position"] else "governor" if "Governor" in f["position"] else "house")
        for p in ls:
            P["kinds"].add("leg")
            P["display"] = P["display"] or p["name"]
            for sp in p["spellings"]:
                P["spellings"][sp] += 1
            P["spellings"][p["name"]] += 0
            P["old"].add(p["slug"]); P["states"].add(p["abbr"])
            for r in p["races"]:
                P["years"].add(r["year"]); P["offices"].add("state_" + r["chamber"]); P["parties"].add(r["party"])
                P["seats"].add(f'{r["year"]} {r["chamber"]} {r["district"]}')
        for s in ss:
            P["kinds"].add("statewide")
            P["display"] = P["display"] or s["name"]
            P["spellings"][s["name"]] += 1
            for sp in s["spellings"]:
                P["spellings"][sp] += 1
            if not s["federalSlug"] and not s["legSlug"]:  # it has a page of its own today
                P["old"].add(s["ownSlug"])
            P["states"].add(s["abbr"])
            for r in s["races"]:
                P["years"].add(r["year"]); P["offices"].add("statewide"); P["parties"].add(r["party"])
                P["seats"].add(f'{r["year"]} {r["office"]}')
        for o in list(P["old"]):
            P["old"] |= alias_to.get(o, set())
        P["members"] = sorted(members)
        people.append(P)
    print(f"people on file today: {len(people)}")

    # ── 2. Standard names ────────────────────────────────────────────────────
    first_count, last_count = collections.Counter(), collections.Counter()
    for P in people:
        t = N.parse_name(P["display"])
        if t:
            first_count[t["firsts"][0]] += 1
            last_count[t["last"]] += 1
    given = {w for w, c in first_count.items() if c >= 40 and c > 3 * last_count.get(w, 0)}

    reason_count = collections.Counter()
    for P in people:
        sp = list(P["spellings"])
        st = next(iter(P["states"]), "")
        only_leg = P["kinds"] == {"leg"}
        name, reasons = N.propose_standard_name(P["display"], sp, drop_middle=given if only_leg else None, prefer_short_first="federal" in P["kinds"])
        hand = next((v for (s, k), v in HAND_SET.items() if s in P["states"] and (k in P["spellings"] or v in P["spellings"])), None)
        if hand:
            name, reasons = hand, ["set by hand"]
        P["name"], P["reasons"] = name, reasons
        P["suffix"] = N.suffix_of(P["display"])
        P["state"] = st

    # Two people in one state whose names come out the same keep what tells them apart.
    def collide():
        by = collections.defaultdict(list)
        for P in people:
            for st in (P["states"] or {""}):
                by[(st, N.safe_key(P["name"]))].append(P)
        return [v for v in by.values() if len(v) > 1]

    restored = 0
    for grp in collide():
        for P in grp:
            t, _, _ = N._split(P["display"])
            mid = next((w for w in t[1:-1] if N._is_initial(w)), None)
            new = P["name"]
            if P["suffix"]:
                new = N.with_suffix(P["name"], P["suffix"])
            elif mid and len(P["name"].split()) == 2:
                f, l = P["name"].split()
                new = f"{f} {mid.rstrip('.').upper()}. {l}"
            if new != P["name"]:
                P["name"] = new
                P["reasons"] = sorted(set(P["reasons"]) - {"suffix dropped", "middle initial dropped"} | {"kept to tell apart"})
                restored += 1
    for P in people:
        for r in P["reasons"]:
            reason_count[r] += 1

    # ── 3. Ids: the slug of the standard name; a shared name gets an ending ──
    by_slug = collections.defaultdict(list)
    for P in people:
        by_slug[N.slug(P["name"])].append(P)

    def rank(P):
        return (min((OFFICE_RANK.get(o, 9) for o in P["offices"]), default=9), min(P["years"], default=9999), P["state"], sorted(P["old"])[0] if P["old"] else "")

    for grp in collide():
        for P in grp:
            P["shared_in_state"] = True
    owner = {}  # an address in use today -> the person it leads to
    for P in people:
        for o in P["old"]:
            owner.setdefault(o, P)
    shared = 0
    taken = set()
    for base, grp in sorted(by_slug.items()):
        grp.sort(key=lambda P: (not any(o.startswith(base) for o in P["old"] if o in (base, f'{base}-{(P["state"] or "us").lower()}')), rank(P)))
        for i, P in enumerate(grp):
            P["shared"] = len(grp) > 1 or P.get("shared_in_state", False)
            if len(grp) == 1:
                cid = base
            else:
                # The bare address stays with whoever holds it today (a federal page), else nobody.
                holds = base in P["old"] and "federal" in P["kinds"]
                first_holder = next((Q for Q in grp if base in Q["old"] and "federal" in Q["kinds"]), None)
                cid = base if holds and first_holder is P else f'{base}-{(P["state"] or "us").lower()}'
            if owner.get(cid, P) is not P:  # that address is someone else's today
                cid = f'{base}-{(P["state"] or "us").lower()}'
            n, c = 2, cid
            while c in taken or owner.get(c, P) is not P:
                c = f"{cid}-{n}"; n += 1
            taken.add(c)
            P["id"] = c
        shared += len(grp) > 1

    # ── 4. Old addresses ─────────────────────────────────────────────────────
    ids = {P["id"] for P in people}
    alias_rows, clash = [], []
    seen_alias = {}
    for P in people:
        for o in sorted(P["old"]):
            if o == P["id"]:
                continue
            if o in ids:
                clash.append((o, P["id"], P["name"]))  # an old address of this person is now another person's id
                continue
            if o in seen_alias and seen_alias[o] != P["id"]:
                clash.append((o, P["id"], P["name"]))
                continue
            seen_alias[o] = P["id"]
            alias_rows.append((o, P["id"], "2026-12-22"))

    # ── 5. Likely matches between people kept apart today ────────────────────
    # Pairs today's name rules hold apart. Where both people come out with the SAME standard name
    # the rule's verdict is not trusted (its nickname table has gaps) and the pair is listed.
    blocked, rule_blocked = set(), set()
    for a in d["legIdentityAudit"]:
        rule_blocked.add((a["abbr"], frozenset((a["a"], a["b"]))))
    for r in rulings:
        if r["ruling"] == "different":
            blocked.add((r["state"], frozenset((r["spelling_a"], r["spelling_b"]))))
    by_last = collections.defaultdict(list)
    for P in people:
        P["parsed"] = [x for x in (N.parse_name(s) for s in P["spellings"]) if x]
        for st in (P["states"] or {""}):
            for last in {x["last"] for x in P["parsed"]}:
                by_last[(st, last)].append(P)
    # How common a name is: people on file anywhere with the same surname and first name.
    formal_first = lambda t: min(N._formal(t["firsts"][0]) - {t["firsts"][0]} or {t["firsts"][0]})
    commonness = collections.Counter()
    for P in people:
        t = N.parse_name(P["name"])
        if t:
            commonness[(t["last"], formal_first(t))] += 1

    def common(P):
        t = N.parse_name(P["name"])
        return commonness[(t["last"], formal_first(t))] if t else 0
    likely, seen_pair = [], set()
    for (st, _), grp in by_last.items():
        if len(grp) < 2:
            continue
        for i in range(len(grp)):
            for j in range(i + 1, len(grp)):
                A, B = grp[i], grp[j]
                if A is B or (id(A), id(B)) in seen_pair:
                    continue
                # Two legislative-only people were already compared by the existing rules and rulings.
                if A["kinds"] == {"leg"} and B["kinds"] == {"leg"} and N.safe_key(A["name"]) != N.safe_key(B["name"]):
                    continue
                if not any(N.name_conflict(x, y) is None for x in A["parsed"] for y in B["parsed"]):
                    continue
                if any((st, frozenset((x, y))) in blocked for x in A["spellings"] for y in B["spellings"]):
                    continue
                same_name = N.safe_key(A["name"]) == N.safe_key(B["name"])
                if not same_name and any((st, frozenset((x, y))) in rule_blocked for x in A["spellings"] for y in B["spellings"]):
                    continue
                seen_pair.add((id(A), id(B)))
                same_day = sorted(A["years"] & B["years"])
                seat = lambda P: {" ".join(x.split()[1:]) for x in P["seats"]}
                points = ("one person: a sitting member's roster name, with no races under it, beside the same name with the races" if same_name and (not A["years"] or not B["years"]) and (A["years"] or B["years"])
                          else "one person: same seat in different years" if (seat(A) & seat(B)) and not same_day
                          else "check: on the ballot for different seats in the same year" if same_day and not (A["seats"] & B["seats"])
                          else "one person: same party, elections within 6 years" if (A["parties"] & B["parties"]) and A["years"] and B["years"] and min(abs(x - y) for x in A["years"] for y in B["years"]) <= 6
                          else "unclear")
                likely.append((st, A, B, points, max(common(A), common(B))))

    # ── 6. Write ─────────────────────────────────────────────────────────────
    os.makedirs(REVIEW, exist_ok=True)
    name_rows = []
    for P in sorted(people, key=lambda P: P["id"]):
        states = sorted(P["states"]) or [""]
        basis = "standard name" + (", shared name" if P["shared"] else "") + (", set by hand" if "set by hand" in P["reasons"] else "")
        for st in states:
            name_rows.append((P["name"], st, P["id"], basis, ""))
            seen = {N.safe_key(P["name"])}
            for sp in sorted(P["spellings"]):
                if sp == P["name"]:
                    continue
                seen.add(N.safe_key(sp))
                name_rows.append((sp, st, P["id"], "source spelling", ""))
    # One spelling in one state must lead to one person.
    lead = collections.defaultdict(set)
    for sp, st, cid, _, _ in name_rows:
        lead[(sp, st)].add(cid)
    ambiguous = {k: v for k, v in lead.items() if len(v) > 1}
    with open(out_names, "w", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["spelling", "state", "candidate_id", "basis", "evidence"])
        for row in name_rows:
            amb = (row[0], row[1]) in ambiguous
            w.writerow(list(row[:3]) + [row[3] + (", shared spelling" if amb else ""), row[4]])
    with open(os.path.join(EDITS, "candidate_aliases.csv"), "w", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["old_id", "candidate_id", "since"])
        w.writerows(sorted(alias_rows))

    def desc(P):
        ys = sorted(P["years"])
        return f'{P["name"]} [{P["id"]}] {"/".join(sorted(P["parties"]))} {ys[0] if ys else ""}-{ys[-1] if ys else ""} {"; ".join(sorted(P["seats"])[:4])}'

    with open(os.path.join(REVIEW, "likely_matches.csv"), "w", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["state", "id_a", "name_a", "spellings_a", "parties_a", "years_a", "seats_a", "id_b", "name_b", "spellings_b", "parties_b", "years_b", "seats_b", "evidence_points_to", "people_with_this_name", "ruling"])
        for st, A, B, pts, cm in sorted(likely, key=lambda x: (x[3], x[0], x[1]["name"])):
            row = [st]
            for P in (A, B):
                ys = sorted(P["years"])
                row += [P["id"], P["name"], " | ".join(sorted(P["spellings"])), "/".join(sorted(P["parties"])), f"{ys[0]}-{ys[-1]}" if ys else "", "; ".join(sorted(P["seats"])[:6])]
            w.writerow(row + [pts, cm, ""])
    with open(os.path.join(REVIEW, "name_changes.csv"), "w", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["state", "shown_today", "standard_name", "candidate_id", "why", "kinds", "spellings"])
        for P in sorted(people, key=lambda P: (P["state"], P["name"])):
            if P["name"] != P["display"]:
                w.writerow([P["state"], P["display"], P["name"], P["id"], ", ".join(P["reasons"]), "+".join(sorted(P["kinds"])), " | ".join(sorted(P["spellings"]))])
    with open(os.path.join(REVIEW, "cross_state_pages.csv"), "w", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["name", "home_state", "other_state", "home_races", "other_races", "ruling"])
        w.writerows(sorted(cross_state))
    with open(os.path.join(REVIEW, "address_clashes.csv"), "w", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["old_address", "belongs_to_id", "name"])
        w.writerows(sorted(clash))
    # Nebraska: the ballot is nonpartisan, so every party on file is a researched assignment.
    sys.path.insert(0, os.path.dirname(__file__))
    import ids as I
    id_of_leg = {m[2:]: P["id"] for P in people for m in P["members"] if m[0] == "l"}
    research = {}
    f26 = os.path.join(ROOT, "data-entry", "nebraska_2026_candidate_parties.csv")
    if os.path.exists(f26):
        for r in csv.DictReader(open(f26)):
            research[(r["district"], N.safe_key(r["candidate"]))] = f'{r["basis"]}: {r["source"]}' + (f' ({r["confidence"]} confidence)' if r.get("confidence") else "")
    pa = []
    for p in d["leg"]:
        if p["abbr"] != "NE":
            continue
        for r in p["races"]:
            ev = next((research[(str(r["district"]), N.safe_key(sp))] for sp in p["spellings"] + [p["name"]] if (str(r["district"]), N.safe_key(sp)) in research), "") if r["year"] == 2026 else ""
            pa.append((I.race_id(r["year"], "NE", "state_senate", r["district"], kind="special" if r["special"] else None), id_of_leg[p["slug"]], r["party"],
                       "carried over from the legislative results on file (party from endorsement or known affiliation; the ballot is nonpartisan)", ev))
    with open(os.path.join(EDITS, "party_assignments.csv"), "w", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["race_id", "candidate_id", "party", "basis", "evidence"])
        w.writerows(sorted(set(pa)))
    print(f"party assignments (Nebraska): {len(set(pa))}")
    moved = sum(1 for P in people if P["id"] not in P["old"])
    summary = {
        "people": len(people), "spelling_rows": len(name_rows), "alias_rows": len(alias_rows),
        "names_changed": sum(1 for P in people if P["name"] != P["display"]), "reasons": dict(reason_count),
        "kept_to_tell_apart": restored, "shared_names": shared, "people_with_shared_name": sum(1 for P in people if P["shared"]),
        "addresses_moved": moved, "address_clashes": len(clash), "ambiguous_spellings": len(ambiguous),
        "cross_state_pages": len(cross_state), "likely_matches": len(likely), "likely_by_evidence": dict(collections.Counter(x[3] for x in likely)),
        "given_names_used_for_middle_rule": len(given),
    }
    json.dump(summary, open(os.path.join(REVIEW, "summary.json"), "w"), indent=1)
    print(json.dumps(summary, indent=1))


if __name__ == "__main__":
    main()
