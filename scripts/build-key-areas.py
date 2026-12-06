#!/usr/bin/env python3
"""Key areas: data-entry/key-areas/<ST>.json (researched groupings, with notes and sources)
-> data/stateKeyAreas.json (what lib/keyAreas.ts reads: state -> [{key, name, kind, fips, why}]).

Refuses to write unless every county the site carries for a state sits in exactly one area.
The county list is read from data/countyPresidentialData.ts, the same keys the state page uses.

Run:  npm run key-areas
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "data-entry" / "key-areas"
OUT = ROOT / "data" / "stateKeyAreas.json"
KINDS = {"urban-core", "suburbs", "exurbs", "metro", "small-metros", "rural", "region", "special"}


def site_counties():
    by_state = {}
    pat = re.compile(r'^\s*"(\d{5})": \{ state: "([A-Z]{2})", countyName: "([^"]*)"')
    for line in (ROOT / "data" / "countyPresidentialData.ts").read_text().splitlines():
        m = pat.match(line)
        if m:
            by_state.setdefault(m.group(2), {})[m.group(1)] = m.group(3)
    return by_state


def main():
    counties = site_counties()
    out, errors = {}, []
    for path in sorted(SRC.glob("*.json")):
        st = path.stem
        doc = json.loads(path.read_text())
        known = counties.get(st, {})
        seen, keys, areas = {}, set(), []
        for a in doc.get("areas", []):
            where = f"{st} / {a.get('name')}"
            if not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", a.get("key", "")) or a["key"] in keys:
                errors.append(f"{where}: bad or repeated key {a.get('key')!r}")
            keys.add(a.get("key"))
            if a.get("kind") not in KINDS:
                errors.append(f"{where}: unknown kind {a.get('kind')!r}")
            if not a.get("name") or not a.get("why"):
                errors.append(f"{where}: name and why are required")
            for f in a.get("fips", []):
                if f not in known:
                    errors.append(f"{where}: {f} is not a county the site carries for {st}")
                elif f in seen:
                    errors.append(f"{where}: {f} ({known[f]}) is already in {seen[f]}")
                seen[f] = a.get("name")
            areas.append({"key": a["key"], "name": a["name"], "kind": a["kind"], "fips": sorted(a["fips"]), "why": a["why"].strip()})
        for f, name in sorted(known.items()):
            if f not in seen:
                errors.append(f"{st}: {f} ({name}) is in no area")
        out[st] = areas
    if errors:
        print("\n".join(errors))
        print(f"\n{len(errors)} problem(s); data/stateKeyAreas.json not written.")
        sys.exit(1)
    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n")
    print(f"{len(out)} states, {sum(len(v) for v in out.values())} areas -> data/stateKeyAreas.json")


if __name__ == "__main__":
    main()
