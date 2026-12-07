#!/usr/bin/env python3
"""Urban / suburban / exurban / rural for every county, for the "By type of county" table under
Key areas on the state pages (lib/keyAreas.ts).

A county's type comes from the precinct area types already on /precincts (build_locale.py): each
2020 Census block's residents take their precinct's type, and the county is read off the split.

  Urban     at least URBAN_MIN of residents live in urban precincts (the dense core of a metro area).
            A whole county is a coarse unit, so the cut is well under half: Franklin, Ohio is 36%
            urban precincts and 62% suburban, and is the urban county of its metro.
  Suburban  otherwise, at least half live in urban or suburban precincts (inside a metro urban area)
  Exurban   otherwise, at least half live in urban, suburban or exurban precincts
  Rural     everything else (small cities under 50,000 included)

Output: data/countyAreaType.json  { fips: 0 urban | 1 suburban | 2 exurban | 3 rural }

  npm run county-area-type      (after scripts/precincts/build_locale.py)
"""
import json
import re
import sys
from pathlib import Path
import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data-entry" / "precincts" / "raw"
LOCALE = ROOT / "public" / "precincts" / "locale"
OUT = ROOT / "data" / "countyAreaType.json"

URBAN_MIN = 0.15
# 2020 blocks carry Alaska's two new census areas; the site still carries the one they were split from.
FIPS_ALIAS = {"02063": "02261", "02066": "02261"}


def site_counties():
    pat = re.compile(r'^\s*"(\d{5})": \{ state: "([A-Z]{2})"')
    return {m.group(1) for m in map(pat.match, (ROOT / "data" / "countyPresidentialData.ts").read_text().splitlines()) if m}


def main():
    parts = []
    for f in sorted((RAW / "locale").glob("*.parquet")):
        st = f.stem
        b = pd.read_parquet(f, columns=["geoid", "pop"])
        b["pid"] = pd.read_parquet(RAW / "crosswalk" / f"{st}_block_pid.parquet")["pid"].to_numpy()
        loc = json.loads((LOCALE / f"{st}.json").read_text())
        cls = pd.Series(loc["cls"], index=range(loc["first_pid"], loc["first_pid"] + loc["n"]))
        b["cls"] = cls.reindex(b["pid"]).fillna(-1).astype(int).to_numpy()
        b["fips"] = b["geoid"].str[:5].replace(FIPS_ALIAS)
        parts.append(b[b["cls"] >= 0].groupby(["fips", "cls"])["pop"].sum())
    pop = pd.concat(parts).groupby(level=[0, 1]).sum().unstack(fill_value=0).reindex(columns=[0, 1, 2, 3], fill_value=0)
    share = pop.div(pop.sum(axis=1).clip(lower=1), axis=0)

    kind = pd.Series(3, index=share.index)
    kind[share[0] + share[1] + share[2] >= 0.5] = 2
    kind[share[0] + share[1] >= 0.5] = 1
    kind[share[0] >= URBAN_MIN] = 0

    want = site_counties()
    missing = sorted(want - set(kind.index))
    if missing:
        print(f"{len(missing)} site counties have no area type: {missing[:20]}")
        sys.exit(1)
    out = {f: int(kind[f]) for f in sorted(want)}
    OUT.write_text(json.dumps(out, separators=(",", ":")) + "\n")
    people = pop.sum(axis=1)
    labels = ["urban", "suburban", "exurban", "rural"]
    print(f"{len(out)} counties -> data/countyAreaType.json · " + ", ".join(
        f"{labels[k]} {(kind == k).sum()} ({people[kind == k].sum() / people.sum():.0%} of residents)" for k in range(4)))


if __name__ == "__main__":
    main()
