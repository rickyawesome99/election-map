"""The "2012-2025 results data progress" artifact's page, from data/standard/ and data/precincts/coverage.json.
Run from the repository root: python3 scripts/progress-tracker/status_2012_2025.py /path/to/index.html"""
import csv, json, glob, os, collections, warnings, sys
warnings.filterwarnings("ignore")
import pandas as pd
YEARS = list(range(2012, 2026))
KIND = {x["source"]: x["kind"] for x in csv.DictReader(open("data/edits/sources.csv"))}
PUB = {x["source"]: x["publisher"] for x in csv.DictReader(open("data/edits/sources.csv"))}
cov = json.load(open("data/precincts/coverage.json"))["states"]
FED = ("president", "senate", "governor", "house")
TYPES = ("president", "senate", "governor", "house", "state_senate", "state_house", "sw")
def grp(o): return "fed" if o in FED else "leg" if o.startswith("state_") else "sw"
# The user's completeness rule (2026-12-27): every race needs a total and county results, uncontested ones too, in each of its
# rounds; a race with no ballots cast needs neither. No ballots cast: a regular seat in a state that leaves unopposed seats off
# the ballot, and a special whose list entry says so (any note other than the list's "No vote count found").
OFF_BALLOT = {"OK", "FL", "AR", "HI", "TX", "LA"}
alias = {x["old_id"]: x["race_id"] for x in csv.DictReader(open("data/standard/race_aliases.csv")) if x["kind"] == "special election id"}
OWED_SPECIAL = {alias.get(x["id"]) for x in csv.DictReader(open("data-entry/specials/special_elections.csv"))
                if not x["total_votes"].strip("0") and (not x["note"] or x["note"].startswith("No vote count found"))}
out = {}
for y in YEARS:
    races = pd.read_csv(f"data/standard/races/{y}.csv", dtype=str).fillna("")
    tot = pd.read_csv(f"data/standard/totals/{y}.csv", dtype=str).fillna("")
    races["g"] = races.office.map(grp)
    races["t"] = races.office.map(lambda o: o if o in TYPES else "sw")
    dec = dict(zip(races.race_id, races.deciding_round))
    trounds = tot.groupby("race_id")["round"].nunique()
    tot = tot[tot["round"] == tot.race_id.map(dec)]
    tsrc = tot.groupby("race_id").source.agg(lambda s: s.value_counts().index[0])
    cty = pd.read_parquet(f"data/standard/county/{y}.parquet", columns=["race_id", "source", "round"]).astype(str)
    crounds = cty.groupby("race_id")["round"].nunique()
    csrc = cty.groupby("race_id").source.agg(lambda s: s.value_counts().index[0])
    dist = pd.read_parquet(f"data/standard/district/{y}.parquet", columns=["race_id", "place_id"]).astype(str).drop_duplicates()
    dist["kind"] = dist.place_id.str.extract(r"^[A-Z]{2}-([a-z_]+)-")[0]
    dk = {k: set(g.race_id) for k, g in dist.groupby("kind")}
    prec = {os.path.basename(f)[:2] for f in glob.glob(f"data/standard/precinct/{y}/*.parquet")}
    def tally(x, st):
        # an unopposed seat left off the ballot is filed with a placeholder total of 0 or 1: no ballots cast, so nothing is owed
        blank = (x.status == "uncontested") & (pd.to_numeric(x.total_votes, errors="coerce").fillna(0) <= 1)
        offb = int(blank.sum()); x = x[~blank]
        counted = x[x.status != "no_count"]
        want_cty = counted if st != "AK" else x.iloc[0:0]
        none = x[x.status == "no_count"]
        # a regular race whose note says no general was held or counted (set aside, not certified, filled by a later special) owes nothing
        exempt = int(((none.type == "regular") & ((st in OFF_BALLOT) | (none.note != ""))).sum() + ((none.type != "regular") & ~none.race_id.isin(OWED_SPECIAL)).sum())
        exempt += offb
        return {"n": len(x) + offb - exempt, "exempt": exempt, "total": len(counted), "state": int(sum(KIND.get(tsrc.get(i, ""), "") == "state_certified" for i in counted.race_id)),
                "ctyWant": len(want_cty), "cty": int(want_cty.race_id.isin(csrc.index).sum()),
                "ctyState": int(sum(KIND.get(csrc.get(i, ""), "") == "state_certified" for i in want_cty.race_id))}
    Y = {}
    for st, R in races.groupby("state"):
        s = {}
        for g in ("fed", "leg", "sw"):
            s[g] = tally(R[R.g == g], st)
        # the same counts by race type, regular and special apart: [owed, with a total, county owed, with county results,
        # two-round races, with both rounds' totals, two-round races owed by county, with both rounds by county]
        T = {}
        for o in TYPES:
            for k in ("r", "s"):
                x = R[(R.t == o) & ((R.type == "regular") == (k == "r"))]
                if not len(x): continue
                a = tally(x, st); two2 = x[x.deciding_round.isin(("runoff", "rcv_final")) & (x.status != "no_count")]
                T[o + "." + k] = [a["n"], a["total"], a["ctyWant"], a["cty"], len(two2), int((two2.race_id.map(trounds).fillna(0) >= 2).sum()),
                                  0 if st == "AK" else len(two2), 0 if st == "AK" else int((two2.race_id.map(crounds).fillna(0) >= 2).sum())]
        s["types"] = T
        two = R[R.deciding_round.isin(("runoff", "rcv_final")) & (R.status != "no_count")]
        s["rounds"] = {"want": len(two), "tot": int((two.race_id.map(trounds).fillna(0) >= 2).sum()),
                       "ctyWant": 0 if st == "AK" else len(two), "cty": 0 if st == "AK" else int((two.race_id.map(crounds).fillna(0) >= 2).sum())}
        sw = R[(R.g != "leg") & (R.office != "house") & (R.status != "no_count")]
        s["statewide"] = len(sw)
        for k, name in (("house", "cd"), ("state_house", "sldl"), ("state_senate", "sldu")):
            s[name] = int(sw.race_id.isin(dk.get(k, set())).sum())
        s["chambers"] = sorted(set(R[R.g == "leg"].office.str[6:]))
        c = cov.get(st, {}).get("years", {}).get(str(y), {})
        s["prec"] = {o: v.get("status", "") for o, v in c.items() if v.get("status") not in ("na", None)}
        s["precFile"] = st in prec
        s["regular"] = int((R.type == "regular").sum())
        # sources by level
        src = collections.Counter()
        for i in R[R.status != "no_count"].race_id:
            if i in tsrc.index: src[("total", tsrc[i])] += 1
            if i in csrc.index: src[("county", csrc[i])] += 1
        s["src"] = [[lv, PUB.get(k, k), KIND.get(k, "not_recorded"), n] for (lv, k), n in sorted(src.items(), key=lambda z: (z[0][0], -z[1]))]
        Y[st] = s
    out[y] = Y
# precinct file source labels
pf = collections.defaultdict(list)
for x in csv.DictReader(open("data/standard/sources_in_use.csv")):
    if x["level"] == "precinct" and x["year"].isdigit() and int(x["year"]) in out and x["state"] in out[int(x["year"])]:
        out[int(x["year"])][x["state"]]["src"].append(["precinct", PUB.get(x["source"], x["source"]), x["kind"], 1])
page = open(os.path.join(os.path.dirname(__file__), "template_2012_2025.html")).read()
open(sys.argv[1], "w").write(page.replace("__DATA__", json.dumps(out, separators=(",", ":"))))
# survey
for y in (2012, 2016, 2019, 2022, 2024):
    Y = out[y]; a = collections.Counter()
    for st, s in Y.items():
        for g in ("fed", "leg", "sw"):
            for k in ("n", "exempt", "total", "state", "ctyWant", "cty"): a[g + "." + k] += s[g][k]
        for k, v in s["rounds"].items(): a["rounds." + k] += v
        for k in ("statewide", "cd", "sldl", "sldu"): a[k] += s[k]
        a["precFile"] += s["precFile"]; 
        for o, v in s["prec"].items(): a["p." + v] += 1
    print(y, len(Y), dict(a))
print(os.path.getsize(sys.argv[1]))
