#!/usr/bin/env python3
"""The hand-written note in a county's description: the one thing worth knowing about the place
(a university, the state capital, a military base, a reservation, the industry it is known for).
lib/countyDescription.ts puts it between the location sentence and the vote sentence.

Source: data-entry/county-notes/*.txt, one county a line:

    ST|County name|One sentence, ending in a full stop.

The name is the bare one the site uses ("Black Hawk", "St. Louis", "Orleans"). Where a state has a
county and an independent city of the same name, the city is written "Richmond (city)". Lines
starting with # and blank lines are skipped. Most counties have no note, and need none.

Output: data/countyNotes.json  { fips: note }

  npm run county-notes
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "data-entry" / "county-notes"
OUT = ROOT / "data" / "countyNotes.json"
MAX_LEN = 130


def site_counties():
    pat = re.compile(r'^\s*"(\d{5})": \{ state: "([A-Z]{2})", countyName: "([^"]+)"')
    by_key = {}
    for line in (ROOT / "data" / "countyPresidentialData.ts").read_text().splitlines():
        m = pat.match(line)
        if m:
            by_key.setdefault((m.group(2), m.group(3)), []).append(m.group(1))
    out = {}
    for (st, name), fips in by_key.items():
        if len(fips) == 1:
            out[(st, name)] = fips[0]
        else:  # a county and an independent city share the name; the city's code is 500 or more
            for f in fips:
                out[(st, f"{name} (city)" if int(f[2:]) >= 500 else name)] = f
    return out


def main():
    site = site_counties()
    notes, errors = {}, []
    for path in sorted(SRC.glob("*.txt")):
        for n, line in enumerate(path.read_text().splitlines(), 1):
            line = line.strip()
            if not line or line.startswith("#"):
                continue
            where = f"{path.name}:{n}"
            parts = line.split("|", 2)
            if len(parts) != 3:
                errors.append(f"{where} not ST|County|Note: {line[:60]}")
                continue
            st, name, note = (p.strip() for p in parts)
            fips = site.get((st, name))
            if not fips:
                errors.append(f"{where} no such county: {st} {name}")
            elif fips in notes:
                errors.append(f"{where} second note for {st} {name}")
            elif not note.endswith(".") or len(note) > MAX_LEN or not note[0].isupper():
                errors.append(f"{where} note must be one capitalised sentence of at most {MAX_LEN} characters ending in a full stop ({len(note)}): {st} {name}")
            else:
                notes[fips] = note
    if errors:
        print("\n".join(errors), file=sys.stderr)
        sys.exit(1)
    OUT.write_text(json.dumps(dict(sorted(notes.items())), indent=0, ensure_ascii=False) + "\n")
    states = len({f[:2] for f in notes})
    print(f"{len(notes)} county notes in {states} states -> {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
