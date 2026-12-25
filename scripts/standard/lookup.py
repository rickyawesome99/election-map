"""Print one race at every level of the standard: the race's own lines, then what its counties, districts
and precincts add up to, with the gap to the race total, the source of each, and every correction,
explained row and check item that names the race.

  npm run standard:lookup -- 2022-NH-senate            one race (its id)
  npm run standard:lookup -- 2022 nh senate            search: every word must be in the id, office, state or a candidate
  npm run standard:lookup -- 2022-NH-senate --counties  also list each county (--districts, --precincts likewise)
  npm run standard:lookup -- 2022-NH-senate --json      the same as data (what the audit page reads)

Reads data/standard/ only and writes nothing. Check items come from the last build's full list
(.standard-work/check_items.json) when it is there, otherwise from the examples kept in checks.json."""
import csv
import glob
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
STD = os.path.join(ROOT, "data", "standard")
EDITS = os.path.join(ROOT, "data", "edits")
SLOTS = ("D", "R", "O")


def read_csv(path):
    if not os.path.exists(path):
        return []
    with open(path, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def parquet_rows(path, race_id):
    """Rows of one race from a parquet table, as dicts with text fields."""
    if not os.path.exists(path):
        return []
    import pyarrow.compute as pc
    import pyarrow.parquet as pq
    t = pq.read_table(path)
    t = t.filter(pc.equal(t["race_id"].cast("string"), race_id))
    out = []
    for r in t.to_pylist():
        out.append({k: (v if k == "votes" else ("" if v is None else str(v))) for k, v in r.items()})
    return out


def by_slot(rows):
    s = {k: 0 for k in SLOTS}
    for r in rows:
        s[r["slot"] if r["slot"] in s else "O"] += int(r["votes"] or 0)
    return s


def races_of(year):
    return read_csv(os.path.join(STD, "races", f"{year}.csv"))


def find(words):
    """Race ids matching every word (id, office, state, district, a candidate's name)."""
    words = [w.lower() for w in words]
    words = [{"assembly": "state house", "delegates": "state house", "gov": "governor", "pres": "president"}.get(w, w) for w in words]
    years = [w for w in words if w.isdigit() and len(w) == 4]
    files = sorted(glob.glob(os.path.join(STD, "races", "2*.csv")))
    if years:
        files = [f for f in files if os.path.basename(f)[:4] in years]
    hits = []
    for f in files:
        year = os.path.basename(f)[:4]
        names = {}
        for r in read_csv(os.path.join(STD, "totals", f"{year}.csv")):
            names.setdefault(r["race_id"], []).append(r["candidate"])
        for r in read_csv(f):
            text = " ".join([r["race_id"], r["office"].replace("_", " "), r["state"], r["district"], r["type"]] + names.get(r["race_id"], [])).lower()
            if all(w in text for w in words):
                hits.append((r["race_id"], ", ".join(n for n in names.get(r["race_id"], [])[:3] if n)))
    return hits


def lookup(race_id, lists=()):
    year, state = race_id.split("-")[0], race_id.split("-")[1]
    race = next((r for r in races_of(year) if r["race_id"] == race_id), None)
    if race is None:
        alias = next((a for a in read_csv(os.path.join(STD, "race_aliases.csv")) if a["old_id"] == race_id), None)
        if alias:
            return lookup(alias["race_id"], lists)
        return None
    sources = {s["source"]: s for s in read_csv(os.path.join(EDITS, "sources.csv"))}
    counties = {c["county_id"]: c["name"] for c in read_csv(os.path.join(STD, "places", "counties.csv"))}
    total_rows = [r for r in read_csv(os.path.join(STD, "totals", f"{year}.csv")) if r["race_id"] == race_id]
    for r in total_rows:
        r["votes"] = int(r["votes"] or 0)
    county = parquet_rows(os.path.join(STD, "county", f"{year}.parquet"), race_id)
    district = parquet_rows(os.path.join(STD, "district", f"{year}.parquet"), race_id)
    conv = parquet_rows(os.path.join(STD, "precinct_converted", year, f"{state}.parquet"), race_id)
    reported = parquet_rows(os.path.join(STD, "precinct", year, f"{state}.parquet"), race_id)
    pnames = {}
    if "precincts" in lists and conv:
        import pyarrow.parquet as pq
        p = os.path.join(STD, "places", "precincts", f"{state}.parquet")
        if os.path.exists(p):
            pnames = {str(r["precinct_id"]): r["name"] for r in pq.read_table(p).to_pylist()}
    chosen = {(c["round"], c["place_id"], c["map"]): c for c in read_csv(os.path.join(STD, "district", "choices.csv")) if c["race_id"] == race_id}
    ranks = {s["family"]: s for s in read_csv(os.path.join(EDITS, "district_stores.csv"))}

    def family(store):
        fams = [f for f in ranks if store == f or store.startswith(f + "_")]
        return max(fams, key=len) if fams else store

    rounds = []
    order = []
    for r in total_rows + county + district + conv + reported:
        if r["round"] not in order:
            order.append(r["round"])
    for rnd in order:
        tot = [r for r in total_rows if r["round"] == rnd]
        base = by_slot(tot) if tot else None
        levels = []

        def level(name, rows, places, source, note="", listing=None):
            s = by_slot(rows)
            levels.append({"level": name, "places": places, "D": s["D"], "R": s["R"], "O": s["O"],
                           "gap_D": None if base is None else s["D"] - base["D"], "gap_R": None if base is None else s["R"] - base["R"],
                           "gap_O": None if base is None else s["O"] - base["O"],
                           "source": source, "note": note, "rows": listing})

        def listing(rows, name_of):
            out = {}
            for r in rows:
                e = out.setdefault(r["place_id"], {"place_id": r["place_id"], "name": name_of(r["place_id"]), "D": 0, "R": 0, "O": 0, "estimated": False})
                e[r["slot"] if r["slot"] in SLOTS else "O"] += int(r["votes"] or 0)
                e["estimated"] = e["estimated"] or r.get("estimated") in ("1", "True", "true")
            return sorted(out.values(), key=lambda e: e["place_id"])

        c = [r for r in county if r["round"] == rnd]
        if c:
            level("counties", c, len({r["place_id"] for r in c}), "; ".join(sorted({r["source"] for r in c})),
                  listing=listing(c, lambda p: counties.get(p, "")) if "counties" in lists else None)
        d = [r for r in district if r["round"] == rnd]
        # One line per store, map and kind of district (congressional, state House, state Senate).
        kind_of = lambda place: place.split("-")[1] if place.count("-") >= 2 else "district"
        kind_name = {"house": "congressional", "state_house": "state House", "state_senate": "state Senate"}
        for store, mp, kind in sorted({(r["source"], r["map"], kind_of(r["place_id"])) for r in d}, key=lambda k: (int(ranks.get(family(k[0]), {}).get("rank", 99)), k)):
            rows = [r for r in d if r["source"] == store and r["map"] == mp and kind_of(r["place_id"]) == kind]
            places = {r["place_id"] for r in rows}
            picks = [chosen.get((rnd, p, mp)) for p in places]
            n_chosen = sum(1 for p, ch in zip(places, picks) if ch is None or ch["chosen"] == store)
            role = ranks.get(family(store), {}).get("role", "")
            note = "the chosen figure" if n_chosen == len(places) else (f"chosen in {n_chosen} of {len(places)}" if n_chosen else "a copy to compare")
            if role and role != "chosen" and n_chosen < len(places):
                note += f" ({role})"
            level(f"{kind_name.get(kind, kind)} districts, {store}, map {mp}", rows, len(places), "store " + store, note,
                  listing=listing(rows, lambda p: "") if "districts" in lists else None)
        p = [r for r in conv if r["round"] == rnd]
        if p:
            est = len({r["place_id"] for r in p if r.get("estimated") in ("1", "True", "true")})
            level("precincts, on the 2024 lines", p, len({r["place_id"] for r in p}), "; ".join(sorted({r["source"] for r in p})),
                  f"{est} estimated" if est else "", listing=listing(p, lambda q: pnames.get(q, "")) if "precincts" in lists else None)
        rp = [r for r in reported if r["round"] == rnd]
        for src in sorted({r["source"] for r in rp}):
            rows = [r for r in rp if r["source"] == src]
            level(f"precincts as reported, file {src}", rows, len({r["place_id"] for r in rows}), src,
                  listing=listing(rows, lambda q: q.split("-", 2)[-1]) if "precincts" in lists else None)
        rounds.append({"round": rnd, "deciding": rnd == race["deciding_round"],
                       "lines": [{"candidate": r["candidate"] or r["name_as_filed"] or "(other)", "party": r["party"], "slot": r["slot"], "votes": r["votes"],
                                  "winner": r["winner"] == "1", "source": r["source"]} for r in sorted(tot, key=lambda r: -r["votes"])],
                       "total": base, "levels": levels})

    # The hand file is the record: a precinct correction already in the accepted table is "on file" to a
    # short build and so not in that build's applied list.
    applied = {c["id"] for c in read_csv(os.path.join(STD, "corrections_applied.csv"))}
    corrections = [{**c, "applied_by_last_build": c["id"] in applied} for c in read_csv(os.path.join(EDITS, "corrections.csv")) if c["race_id"] == race_id]
    explained = [e for e in read_csv(os.path.join(EDITS, "explained.csv")) if race_id in e["item"].replace(":", " ").split()]
    items_path = os.path.join(ROOT, ".standard-work", "check_items.json")
    listed, complete = [], os.path.exists(items_path)
    if complete:
        for check, items in json.load(open(items_path)).items():
            listed += [{"check": check, "item": str(i)} for i in items if race_id in str(i).replace(":", " ").replace(",", " ").split()]
    else:
        for ch in json.load(open(os.path.join(STD, "checks.json")))["checks"]:
            listed += [{"check": ch["check"], "item": str(i)} for i in ch.get("examples", []) if race_id in str(i).replace(":", " ").replace(",", " ").split()]
    done = {(e["check"], e["item"]) for e in explained}
    for item in listed:
        key = item["item"].split(":")[0]
        item["explained"] = (item["check"], key) in done or (item["check"], item["item"]) in done
    choices = [c for c in read_csv(os.path.join(STD, "races", "source_choices.csv")) if c["race_id"] == race_id]
    used = sorted({l["source"] for r in rounds for l in r["lines"]} | {s for r in rounds for lv in r["levels"] for s in lv["source"].split("; ") if s in sources})
    return {"race": race, "rounds": rounds, "corrections": corrections, "explained": explained, "listed": listed,
            "listed_complete": complete, "source_choices": choices,
            "sources": [{"source": s, "publisher": sources[s]["publisher"], "kind": sources[s]["kind"]} for s in used if s in sources]}


def n(v):
    return "" if v is None else f"{v:,}"


def gap(v):
    return "" if v is None else ("0" if v == 0 else f"{v:+,}")


def table(rows, right=()):
    widths = [max(len(str(r[i])) for r in rows) for i in range(len(rows[0]))]
    return "\n".join("  " + "  ".join(str(c).rjust(w) if i in right else str(c).ljust(w) for i, (c, w) in enumerate(zip(r, widths))).rstrip() for r in rows)


def show(res):
    r = res["race"]
    head = f"{r['office'].replace('_', ' ')}, {r['state']}" + (f" {r['district']}" if r["district"] else "") + f", {r['date']}"
    print(f"{r['race_id']}\n  {head}; {r['type']}, {r['status']}" + (f"; certified {r['certified']}" if r["certified"] else "") + (f"; {r['seats']} seats" if r["seats"] not in ("", "1") else ""))
    if r["note"]:
        print(f"  note: {r['note']}")
    for rd in res["rounds"]:
        print(f"\nRound {rd['round']}" + (" (decides the race)" if rd["deciding"] else ""))
        if rd["lines"]:
            print(table([("candidate", "party", "side", "votes", "", "source")] + [(l["candidate"], l["party"], l["slot"], n(l["votes"]), "won" if l["winner"] else "", l["source"]) for l in rd["lines"]], right=(3,)))
        else:
            print("  no race lines for this round")
        if rd["levels"]:
            t = rd["total"]
            rows = [("level", "places", "D", "R", "other", "D gap", "R gap", "other gap", "source", "")]
            if t:
                rows.append(("race total", "", n(t["D"]), n(t["R"]), n(t["O"]), "", "", "", "", ""))
            rows += [(lv["level"], n(lv["places"]), n(lv["D"]), n(lv["R"]), n(lv["O"]), gap(lv["gap_D"]), gap(lv["gap_R"]), gap(lv["gap_O"]), lv["source"][:60], lv["note"]) for lv in rd["levels"]]
            print("\n" + table(rows, right=(1, 2, 3, 4, 5, 6, 7)))
            for lv in rd["levels"]:
                if lv["rows"]:
                    print(f"\n  {lv['level']}:")
                    print(table([("id", "name", "D", "R", "other", "")] + [(e["place_id"], e["name"], n(e["D"]), n(e["R"]), n(e["O"]), "estimated" if e["estimated"] else "") for e in lv["rows"]], right=(2, 3, 4)))
    if res["sources"]:
        print("\nSources")
        print(table([(s["source"], s["kind"], s["publisher"]) for s in res["sources"]]))
    if res["source_choices"]:
        print("\nTwo sources held this race")
        for c in res["source_choices"]:
            print(f"  {c['round']}: kept {c['kept']}, set aside {c['set_aside']} ({c['why']})")
    print(f"\nCorrections: {len(res['corrections'])}")
    for c in res["corrections"]:
        print(f"  {c['id']} {c['level']} {c['round']} {c['place_id'] or 'race'} {c['candidate']} [{c['source']}]: {c['old']} -> {c['new']}")
        print(f"      {c['date']} why: {c['why']}\n      evidence: {c['evidence']}")
    print(f"\nListed by checks: {len(res['listed'])}" + ("" if res["listed_complete"] else " (examples only: no full list from a build on this machine)"))
    for i in res["listed"]:
        print(f"  [{'explained' if i['explained'] else 'open'}] {i['check']}: {i['item']}")
    if res["explained"]:
        print(f"\nExplained rows: {len(res['explained'])}")
        for e in res["explained"]:
            print(f"  {e['check']} | {e['item']}\n      cause: {e['cause']}\n      source: {e['source']} ({e['date']})")


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    flags = {a[2:] for a in sys.argv[1:] if a.startswith("--")}
    if not args:
        print(__doc__)
        return 1
    res = lookup(args[0], flags) if len(args) == 1 else None
    if res is None:
        hits = find(args)
        if "json" in flags and len(hits) != 1:
            print(json.dumps({"matches": [{"race_id": h[0], "candidates": h[1]} for h in hits[:200]], "count": len(hits)}))
            return 0
        if len(hits) == 1:
            res = lookup(hits[0][0], flags)
        elif not hits:
            print("no race matches: " + " ".join(args))
            return 1
        else:
            print(f"{len(hits)} races match" + (", first 60 shown" if len(hits) > 60 else "") + ":")
            print(table(hits[:60]))
            return 0
    if "json" in flags:
        print(json.dumps(res, indent=1))
    else:
        show(res)
    return 0


if __name__ == "__main__":
    sys.exit(main())
