#!/usr/bin/env python3
"""Check the per-state statewide-office research files and merge them into
data/statewideOffices.json (read by lib/statewideOffices.ts).

    python3 scripts/build-statewide-offices.py <dir of XX.json files>   # merge + check
    python3 scripts/build-statewide-offices.py                          # check the merged file only

The merged JSON is the hand-kept source afterwards: edit it directly and re-run with no
argument to check it. Problems are printed; a structural error (bad enum, missing field)
exits non-zero, an oddity worth a look (a cycle that disagrees with the years listed) does not.
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "statewideOffices.json"
STATES = ("AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ "
          "NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY").split()
CATEGORY = {"executive", "commission", "education", "judicial"}
METHOD = {"partisan", "nonpartisan", "retention", "mixed"}
LIMIT = {"none", "consecutive", "lifetime", "other"}
CYCLE = {"midterm", "presidential", "odd", "two_year", "staggered"}
TYPE = {"regular", "special", "recall", "retention"}
OFFICE_KEYS = ["office", "category", "seats", "method", "method_note", "term_years", "term_limit_kind", "term_limit",
               "cycle", "cycle_note", "last_regular", "next_regular", "established_note", "elections", "sources"]
ELECTION_KEYS = ["year", "date", "type", "seat", "winner", "winner_party", "winner_pct",
                 "runner_up", "runner_up_party", "runner_up_pct", "note"]


def check(abbr, d, errors, warns, merged=False):
    e = lambda m: errors.append(f"{abbr}: {m}")
    w = lambda m: warns.append(f"{abbr}: {m}")
    if d.get("state") != abbr:
        e(f"state field is {d.get('state')!r}")
    if not d.get("summary"):
        e("no summary")
    d.setdefault("not_elected", [])
    names = set()
    for o in d.get("offices", []):
        n = o.get("office", "?")
        if n in names:
            e(f"duplicate office {n}")
        names.add(n)
        for k in OFFICE_KEYS:
            if k not in o:
                e(f"{n}: missing {k}")
        if o.get("category") not in CATEGORY: e(f"{n}: category {o.get('category')!r}")
        if o.get("method") not in METHOD: e(f"{n}: method {o.get('method')!r}")
        if o.get("term_limit_kind") not in LIMIT: e(f"{n}: term_limit_kind {o.get('term_limit_kind')!r}")
        if o.get("cycle") not in CYCLE: e(f"{n}: cycle {o.get('cycle')!r}")
        if not isinstance(o.get("term_years"), (int, float)): e(f"{n}: term_years {o.get('term_years')!r}")
        if not isinstance(o.get("seats"), int): e(f"{n}: seats {o.get('seats')!r}")
        if not o.get("sources"): w(f"{n}: no sources")
        if o.get("tracking") not in (None, "tracked", "elsewhere", "not_tracked", "undecided"): e(f"{n}: tracking {o.get('tracking')!r}")
        if "tracking" in o and not o.get("tracking_rule"): e(f"{n}: tracking without tracking_rule")
        if merged and "tracking" not in o: e(f"{n}: no tracking mark")
        regular = []
        for el in o.get("elections", []):
            for k in ELECTION_KEYS:
                if k not in el:
                    e(f"{n} {el.get('year')}: missing {k}")
            if el.get("type") not in TYPE: e(f"{n} {el.get('year')}: type {el.get('type')!r}")
            y = el.get("year")
            if not isinstance(y, int) or not 2016 <= y <= 2026: e(f"{n}: year {y!r}")
            if el.get("date") and not str(el["date"]).startswith(str(y)) and el.get("type") != "regular":
                w(f"{n} {y}: date {el['date']} is in another year")
            for k in ("winner_pct", "runner_up_pct"):
                v = el.get(k)
                if v is not None and not (isinstance(v, (int, float)) and 0 <= v <= 100): e(f"{n} {y}: {k} {v!r}")
            if el.get("winner_pct") is not None and el.get("runner_up_pct") is not None and el["winner_pct"] < el["runner_up_pct"]:
                w(f"{n} {y}: winner {el['winner_pct']} below runner-up {el['runner_up_pct']}")
            if el.get("winner") is None: w(f"{n} {y}: no winner")
            elif el.get("winner_pct") is None: w(f"{n} {y}: no winner_pct")
            if el.get("type") == "regular": regular.append(y)
        # The cycle should agree with the regular years listed.
        c = o.get("cycle")
        if regular and o.get("category") != "judicial":
            odd = [y for y in regular if y % 2]
            pres = [y for y in regular if y % 4 == 0]
            mid = [y for y in regular if y % 4 == 2]
            if c == "midterm" and (odd or pres): w(f"{n}: cycle midterm but regular years {sorted(set(regular))}")
            if c == "presidential" and (odd or mid): w(f"{n}: cycle presidential but regular years {sorted(set(regular))}")
            if c == "odd" and (pres or mid): w(f"{n}: cycle odd but regular years {sorted(set(regular))}")
            if o.get("last_regular") and max(regular) != o["last_regular"]: w(f"{n}: last_regular {o['last_regular']} but latest listed {max(regular)}")
        if o.get("category") != "judicial" and not o.get("elections"): w(f"{n}: no elections listed")
        lr, nr = o.get("last_regular"), o.get("next_regular")
        if lr and nr and c in ("midterm", "presidential", "odd") and nr - lr != o.get("term_years"):
            w(f"{n}: next {nr} - last {lr} != term {o.get('term_years')}")
    if not any(o.get("office", "").strip().lower() == "governor" for o in d.get("offices", [])):
        e("no Governor row")


def main():
    if len(sys.argv) > 1:
        src = Path(sys.argv[1])
        data = {}
        for s in STATES:
            f = src / f"{s}.json"
            if f.exists():
                data[s] = json.loads(f.read_text())
    else:
        data = json.loads(OUT.read_text())
    errors, warns = [], []
    for s in STATES:
        if s not in data:
            errors.append(f"{s}: missing")
        else:
            check(s, data[s], errors, warns, merged=len(sys.argv) == 1)
    for m in warns: print("warn ", m)
    for m in errors: print("ERROR", m)
    n_off = sum(len(d["offices"]) for d in data.values())
    n_el = sum(len(o["elections"]) for d in data.values() for o in d["offices"])
    print(f"{len(data)} states, {n_off} offices, {n_el} elections, {len(warns)} warnings, {len(errors)} errors")
    if len(sys.argv) > 1:
        # A re-merge would drop the tracking marks and hand corrections made in the merged file.
        if OUT.exists() and OUT.stat().st_size > 100 and "--overwrite" not in sys.argv:
            sys.exit(f"{OUT.relative_to(ROOT)} already exists; pass --overwrite to replace it (loses tracking marks and hand edits)")
        OUT.write_text(json.dumps({s: data[s] for s in STATES if s in data}, indent=1, ensure_ascii=False) + "\n")
        print(f"wrote {OUT.relative_to(ROOT)}")
    sys.exit(1 if errors else 0)


if __name__ == "__main__":
    main()
