#!/usr/bin/env python3
"""
Louisiana legislature, 2015, 2019 and 2023: the seats that went to a November runoff are counted on the
runoff (user decision 2026-12-13: a race decided in a runoff is counted on its runoff everywhere).

data-entry/state-leg-results/LA-{year}.json was built from the October all-party primary for every
seat. For each runoff seat this replaces the district's votes and candidates with the runoff's: the
two finalists and their runoff votes, read from the Secretary of State's runoff workbook
(data-entry/la-sos-results/20151121.xlsx, 20191116.xlsx, 20231118.xlsx) and checked against the party totals in
data-entry/louisiana_{year}_legislature.csv. 2015 has no such file: every legislative block in its runoff
workbook is taken, each checked to be the seat's two primary leaders with no primary majority, and the
2015 chamber rows of data-entry/state_leg.csv are re-summed here from the patched districts. A seat whose
primary gave nobody a majority but has no runoff block (House 60 in 2015, House 16 in 2019: the runner-up
withdrew) keeps its primary. A finalist keeps the name and incumbent flag the file
already had. The chamber rows of data-entry/state_leg.csv are rebuilt the same way by
build-louisiana-{year}-leg-votes.py --write (do not run its --districts: it writes totals only and
would drop the candidates).

Run from project root:  python3 scripts/patch-louisiana-leg-runoffs.py
"""
import csv, json, os, re, warnings

warnings.filterwarnings("ignore")
import openpyxl

ROOT = os.path.normpath(os.path.join(os.path.dirname(__file__), ".."))
BOOKS = {2015: "20151121.xlsx", 2019: "20191116.xlsx", 2023: "20231118.xlsx"}
PARTY = {"DEM": "D", "REP": "R"}
HEAD = re.compile(r"State (Senator|Representative)\s*--\s*(\d+)(?:st|nd|rd|th)")
TAG = re.compile(r"\s*\(([A-Z/]+)\)\s*$")


def last(name):
    name = re.sub(r',?\s+(Jr\.?|Sr\.?|II|III|IV)$', "", re.sub(r'"[^"]*"', "", name).strip())
    return re.sub(r"[^a-z]", "", name.split()[-1].lower())


def runoffs(year):
    wb = openpyxl.load_workbook(os.path.join(ROOT, "data-entry/la-sos-results", BOOKS[year]), read_only=True, data_only=True)
    out = {}
    for sn in wb.sheetnames:
        if "Precinct" in sn:
            continue
        rows = list(wb[sn].iter_rows(values_only=True))
        for i, r in enumerate(rows):
            m = HEAD.search(str(r[0])) if r and r[0] else None
            if not m:
                continue
            names = [str(c).strip() for c in rows[i + 1][1:] if c]
            totals = rows[i + 2]
            if "total" not in str(totals[0]).lower():
                continue
            key = ("senate" if m.group(1) == "Senator" else "house", m.group(2))
            cands = [{"name": re.sub(r'^"([^"]+)"', r"\1", TAG.sub("", n)), "party": PARTY.get(TAG.search(n).group(1), "O") if TAG.search(n) else "O", "votes": int(totals[j + 1] or 0)} for j, n in enumerate(names)]
            # A multi-parish seat is also printed parish by parish; the block with the most votes is the whole seat.
            if key not in out or sum(c["votes"] for c in cands) > sum(c["votes"] for c in out[key]):
                out[key] = cands
    return out


def main():
    for year in BOOKS:
        path = os.path.join(ROOT, f"data-entry/state-leg-results/LA-{year}.json")
        data = json.load(open(path))
        book = runoffs(year)
        check = os.path.join(ROOT, f"data-entry/louisiana_{year}_legislature.csv")
        if os.path.exists(check):
            want = {(r["chamber"].lower(), r["district"]): r for r in csv.DictReader(open(check)) if r["round"] == "runoff"}
        else:
            want = {}
            for key, cands in book.items():
                seat = data[key[0]]["districts"][key[1]]
                if len(seat["candidates"]) == 2 and seat["totalVotes"] == sum(c["votes"] for c in cands):
                    continue  # already the runoff
                lead = sorted(seat["candidates"], key=lambda c: -c["votes"])
                if lead[0]["votes"] * 2 > seat["totalVotes"] or {last(c["name"]) for c in lead[:2]} != {last(c["name"]) for c in cands}:
                    raise SystemExit(f"{year} {key}: the runoff block {cands} is not the primary's two leaders {lead[:3]}")
                d, g, t = (sum(c["votes"] for c in cands if c["party"] == p) for p in ("D", "R")), None, None
                dv, gv = list(d)
                want[key] = {"dem_votes": dv, "rep_votes": gv, "total_votes": sum(c["votes"] for c in cands)}
        done = 0
        for key, row in sorted(want.items(), key=lambda kv: (kv[0][0], int(kv[0][1]))):
            cands = book.get(key)
            if not cands:
                raise SystemExit(f"{year} {key}: no runoff block in the workbook")
            d = sum(c["votes"] for c in cands if c["party"] == "D")
            g = sum(c["votes"] for c in cands if c["party"] == "R")
            t = sum(c["votes"] for c in cands)
            if (d, g, t) != (int(row["dem_votes"]), int(row["rep_votes"]), int(row["total_votes"])):
                raise SystemExit(f"{year} {key}: workbook {d}/{g}/{t} against the results file {row['dem_votes']}/{row['rep_votes']}/{row['total_votes']}")
            seat = data[key[0]]["districts"][key[1]]
            known = {last(c["name"]): c for c in seat.get("candidates", [])}
            cands.sort(key=lambda c: -c["votes"])
            new = []
            for i, c in enumerate(cands):
                old = known.get(last(c["name"]), {})
                e = {"name": old.get("name", c["name"]), "party": c["party"], "votes": c["votes"]}
                if i == 0:
                    e["winner"] = True
                if old.get("incumbent"):
                    e["incumbent"] = True
                new.append(e)
            seat.update({"demVotes": d, "repVotes": g, "othVotes": t - d - g, "totalVotes": t, "candidates": new})
            done += 1
        for ch in ("house", "senate"):
            data[ch]["note"] = ("Each seat's deciding round: the October all-party primary, or the November runoff where the seat went to one; "
                                "unopposed seats are declared elected with no vote printed, so the total sits below statewide turnout")
        with open(path, "w", encoding="utf-8") as fh:
            json.dump(data, fh, indent=1, sort_keys=False)
            fh.write("\n")
        print(f"{year}: {done} runoff seats rewritten in {os.path.relpath(path, ROOT)}")
        if not os.path.exists(check) and done:
            resum_chambers(year, data)


def resum_chambers(year, data):
    """Vote columns of the year's two Louisiana rows in data-entry/state_leg.csv, from the districts as patched."""
    path = os.path.join(ROOT, "data-entry/state_leg.csv")
    raw = open(path, newline="").read()
    rows = list(csv.reader(raw.splitlines()))
    head = rows[0]
    col = {h: i for i, h in enumerate(head)}
    for r in rows[1:]:
        if r[col["state_name"]] != "Louisiana" or r[col["year"]] != str(year):
            continue
        seats = data[r[col["type"]].lower()]["districts"].values()
        d, g, t = (sum(s[k] for s in seats) for k in ("demVotes", "repVotes", "totalVotes"))
        o = t - d - g
        pct = lambda v: round(v / t * 100, 1)
        before = r[col["margin"]]
        r[col["dem_votes"]], r[col["rep_votes"]], r[col["oth_votes"]], r[col["total_votes"]], r[col["vote_margin"]] = str(d), str(g), str(o), str(t), str(g - d)
        r[col["dem_pct"]], r[col["rep_pct"]], r[col["oth_pct"]], r[col["margin"]] = str(pct(d)), str(pct(g)), str(pct(o)), str(round(pct(g) - pct(d), 1))
        r[col["note"]] = ("each seat's deciding round: the October jungle primary, or the November runoff where the seat went to one (user decision 2026-12-13); "
                          "unopposed seats are declared elected with no vote printed, so the total sits below statewide turnout")
        print(f"  state_leg.csv Louisiana {year} {r[col['type']]}: margin {before} -> {r[col['margin']]}")
    out = []
    import io
    buf = io.StringIO()
    csv.writer(buf, lineterminator="\r\n" if "\r\n" in raw else "\n").writerows(rows)
    open(path, "w", newline="").write(buf.getvalue())


if __name__ == "__main__":
    main()
