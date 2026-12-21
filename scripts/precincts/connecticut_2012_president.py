#!/usr/bin/env python3
"""Connecticut 2012 president by town → 2012/CT.official.parquet (president rows replaced).

Source: the Secretary of the State's election history database (raw/official/ct/2012_all.csv), the file the Senate, House and legislature
cells already use. The state published towns, not polling places; East Haddam's two rows (town and its one polling place) are counted once.
"""
import pandas as pd

P = "data-entry/precincts/raw/medsl/2012/by_state/CT.official.parquet"
WHO = {"Barack Obama and Joe Biden": ("Barack Obama", "DEMOCRAT"), "Mitt Romney and Paul Ryan": ("Mitt Romney", "REPUBLICAN"),
       "Gary Johnson and Jim Gray": ("Gary Johnson", "LIBERTARIAN"), "Rocky Anderson and Luis J. Rodriguez": ("Rocky Anderson", "INDEPENDENT")}
d = pd.read_parquet(P)
fips = d[d.office == "USS"].drop_duplicates("jurisdiction").set_index("jurisdiction").county
m = pd.read_csv("data-entry/precincts/raw/official/ct/2012_all.csv", low_memory=False)
m = m[(m.office_name == "President") & (m.election_type == "General") & (m.division_type == "City/Town") & m.candidate_name.isin(WHO)]
m = m.assign(town=m.division_name.str.upper(), votes=pd.to_numeric(m.votes).fillna(0).astype(int))
new = m.groupby(["town", "candidate_name"], as_index=False).votes.sum()
assert set(new.town) <= set(fips.index), set(new.town) - set(fips.index)
rows = pd.DataFrame({"county": new.town.map(fips), "jurisdiction": new.town, "precinct": new.town, "office": "PRES", "district": "",
                     "candidate": [WHO[c][0] for c in new.candidate_name], "party": [WHO[c][1] for c in new.candidate_name], "writein": False,
                     "mode": "TOTAL", "votes": new.votes})
print(new.town.nunique(), "towns", rows.groupby("candidate").votes.sum().to_dict())
pd.concat([d[d.office != "PRES"], rows[d.columns]], ignore_index=True).to_parquet(P)
