#!/usr/bin/env python3
"""North Dakota 2012 president, senator, governor and U.S. House: the map's precinct codes put on the state's own export
→ 2012/ND.official.parquet (precinct names, and those four offices' parties, replaced; run once after fetch_north_dakota.py).

The votes are the Secretary of State's (raw/official/nd/2012/pres|uss|gov|ush.xlsx), which name a polling place ("BIS CIVIC CENTER (MOSES)").
OpenElections' copy of the same results carries the precinct code ("083201"). A polling place gets a code when the county, and the votes of
both parties in all four contests, are the same in both: 421 of 426 precincts, never two candidates for one. The last few go by the number or
name they share (BY_HAND); there the state's figures differ from OpenElections' (LaMoure 2) and the state's are used.
"""
import collections

import pandas as pd

P = "data-entry/precincts/raw/medsl/2012/by_state/ND"
OFFICES = ["PRES", "USS", "GOV", "USH"]
WHO = {"OBAMA": "DEMOCRAT", "ROMNEY": "REPUBLICAN", "HEITKAMP": "DEMOCRAT", "BERG": "REPUBLICAN", "TAYLOR": "DEMOCRAT", "DALRYMPLE": "REPUBLICAN",
       "GULLESON": "DEMOCRAT", "CRAMER": "REPUBLICAN", "JOHNSON": "LIBERTARIAN", "OLSON": "LIBERTARIAN", "STEIN": "GREEN", "GOODE": "CONSTITUTION"}
FULL = {"OBAMA": "Barack Obama", "ROMNEY": "Mitt Romney", "JOHNSON": "Gary Johnson", "STEIN": "Jill Stein", "GOODE": "Virgil Goode"}
BIG = list(WHO)[:8]
BY_HAND = {("38045", "PRECINCT 2"): "LaMoure 2"}


def table(d):
    d = d[d.office.isin(OFFICES)].copy()
    d["k"] = d.candidate.str.upper().str.extract("(" + "|".join(BIG) + ")")[0]
    return d[d.k.notna()].pivot_table(index=["county", "precinct"], columns="k", values="votes", aggfunc="sum").fillna(0).astype(int)[BIG]


def main():
    o, q = pd.read_parquet(P + ".official.parquet"), pd.read_parquet(P + ".parquet")
    a, b = table(o), table(q)
    at = collections.defaultdict(list)
    for (c, p), r in b.iterrows():
        at[(c, *r)].append(p)
    name = {(c, p): g[0] for (c, p), r in a.iterrows() if len(g := at.get((c, *r), [])) == 1}
    print(f"{len(name)} of {len(a)} precincts carry the same votes in both")
    name.update({k: v for k, v in BY_HAND.items() if k in a.index})
    for c, p in a.index:
        if (c, p) not in name:
            print("  no code:", c, p, a.loc[(c, p)].tolist(), "| left in OpenElections:", [x for x in b.loc[c].index if x not in {v for (k, _), v in name.items() if k == c}])
    m = o.office.isin(OFFICES)
    o["precinct"] = [name.get(k, k[1]) for k in zip(o.county, o.precinct)]  # the legislature's rows too: a name one contest matches must not hide it from another
    s = o.candidate.str.upper().str.extract("(" + "|".join(WHO) + ")")[0]
    o.loc[m & s.notna(), "party"] = s[m & s.notna()].map(WHO)
    pres = m & (o.office == "PRES") & s.isin(FULL)
    o.loc[pres, "candidate"] = s[pres].map(FULL)
    o.to_parquet(P + ".official.parquet")


if __name__ == "__main__":
    main()
