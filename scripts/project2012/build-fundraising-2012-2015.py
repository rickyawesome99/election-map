#!/usr/bin/env python3
"""Project 2012, Phase 6: fundraising rows for 2012-2015 in data-entry/fundraising_2016_2026.csv.

House and Senate: FEC "all candidates" summaries for the 2012 and 2014 cycles (weball12, weball14; the 2013 Senate
specials file under the 2014 cycle). Total receipts, the same measure as the 2016+ rows. Each general-election nominee
in house_past_results.csv / senate_past_results.csv is matched to a filer by office, state and name.
  - matched                 receipts and the FEC id
  - nominee, no filer       0, noted "no-fec-filings(sub-threshold)" (the 2016+ convention: under the $5,000 threshold)
  - no nominee              blank
A candidate who ran twice inside one cycle file (Markey: the June 2013 special, then 2014) has one cycle total; both
rows carry it and say so.

Governors: rows are added blank; scripts/fetch-governor-fundraising-ftm.py fills them from FollowTheMoney.

`eligible` is 1 for a Democrat against a Republican, 0 otherwise (unopposed, same-party, an independent in a slot).

Idempotent: rows for 2012-2015 are rebuilt; governor receipts already filled are kept.

Usage: python3 scripts/project2012/build-fundraising-2012-2015.py <dir with weball12.txt weball14.txt> --report | --write
"""
import collections, csv, os, re, sys, unicodedata

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DE = os.path.join(REPO, "data-entry")
CSVP = os.path.join(DE, "fundraising_2016_2026.csv")
SOURCE = "FEC bulk (weball 2012-2014)"
SUFFIX = {"jr", "sr", "ii", "iii", "iv", "v", "md", "dr", "mr", "mrs", "ms", "hon"}
# Site spelling -> the name the candidate filed under, where no rule finds it.
ALIAS = {}
# (office, state, district or "", year, slot) -> FEC id, for nominees the name match cannot reach.
FORCE = {
    ("H", "CA", 3, 2012, "rep"): "H2CA03090",   # Kim Vann files as Dolbow Vann
    ("H", "IN", 2, 2012, "rep"): "H0IN02190",   # Jackie Walorski (Swihart)
    ("H", "IN", 2, 2014, "rep"): "H0IN02190",
    ("H", "AZ", 3, 2014, "rep"): "H2AZ07146",   # Gabby Saucedo Mercer
    ("H", "CA", 11, 2014, "rep"): "H4CA11107",  # Tue Phan files as Quang
    ("H", "NV", 3, 2014, "dem"): "H4NV03084",   # Erin Bilbray files as Kohn
}
# Name matches that are a different person.
NOT = {("H", "LA", 3, 2014, "dem")}             # Russell Richard (no party) is not Ron Richard


def fold(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z ]", " ", s.replace("'", "").replace("-", " "))


def toks(s):
    return [t for t in fold(s).split() if t not in SUFFIX and len(t) > 1]


def load_fec(folder):
    out = []
    for cycle in (2012, 2014):
        path = os.path.join(folder, f"weball{cycle % 100}.txt")
        for line in open(path, encoding="latin-1"):
            p = line.rstrip("\n").split("|")
            if len(p) < 28 or p[0][:1] not in "HS":
                continue
            last, _, first = p[1].partition(",")
            out.append({"cycle": cycle, "id": p[0], "office": p[0][0], "name": p[1], "last": toks(last), "first": toks(first),
                        "party": p[4], "receipts": float(p[5] or 0), "state": p[18], "district": p[19], "end": p[27]})
    return out


def clean(name):
    """(candidate name without a party tag, party tag or '')."""
    m = re.search(r"\(([A-Za-z]+)\)\s*$", name or "")
    return re.sub(r"\s*\([A-Za-z]+\)\s*$", "", name or "").strip(), (m.group(1) if m else "")


NICK = {"bill": "william", "bob": "robert", "bobby": "robert", "rob": "robert", "tom": "thomas", "mike": "michael", "jim": "james", "jimmy": "james",
        "joe": "joseph", "dick": "richard", "rick": "richard", "rich": "richard", "dave": "david", "dan": "daniel", "danny": "daniel", "chuck": "charles",
        "charlie": "charles", "ted": "edward", "ed": "edward", "tony": "anthony", "steve": "stephen", "chris": "christopher", "pat": "patrick",
        "pete": "peter", "ben": "benjamin", "ron": "ronald", "don": "donald", "ken": "kenneth", "larry": "lawrence", "jeff": "jeffrey", "greg": "gregory",
        "matt": "matthew", "tim": "timothy", "jerry": "gerald", "sam": "samuel", "al": "albert", "andy": "andrew", "doug": "douglas", "jack": "john",
        "buddy": "earl", "trey": "henry", "chip": "raymond", "liz": "elizabeth", "beth": "elizabeth", "sue": "susan", "kathy": "katherine", "debbie": "deborah"}


def edit1(a, b):
    """True when a and b differ by at most one insertion, deletion, substitution or swap of neighbours."""
    if a == b:
        return True
    if abs(len(a) - len(b)) > 1:
        return False
    if len(a) == len(b):
        diff = [i for i in range(len(a)) if a[i] != b[i]]
        return len(diff) == 1 or (len(diff) == 2 and diff[1] == diff[0] + 1 and a[diff[0]] == b[diff[1]] and a[diff[1]] == b[diff[0]])
    if len(a) > len(b):
        a, b = b, a
    return any(a == b[:i] + b[i + 1:] for i in range(len(b)))


def match(fec, office, state, district, cycle, name):
    """Best filer for a nominee: same office, state and cycle, and the surname agrees. Then either the first name
    agrees (nicknames and middle names used as first names count), or the filer is in the nominee's own district.
    A surname one letter off counts only in the nominee's own district."""
    want = toks(ALIAS.get(name, name))
    if not want:
        return None, "no name"
    joined = "".join(want)
    scored = []
    for f in fec:
        if f["office"] != office or f["state"] != state or f["cycle"] != cycle or not f["last"]:
            continue
        last = "".join(f["last"])
        same_seat = office == "S" or f["district"] == f"{district:02d}" or (f["district"] in ("00", "01") and district in (0, 1))
        exact = joined.endswith(last) or all(x in want for x in f["last"])
        near = not exact and same_seat and len(last) >= 5 and any(edit1(last, "".join(want[i:])) for i in range(len(want)))
        if not exact and not near:
            continue
        rest = [x for x in want if x not in f["last"]] if exact else want[:-1]
        firsts = f["first"]
        full = lambda x: NICK.get(x, x)
        first_ok = (not rest) or any(full(a) == full(b) or (len(a) > 2 and len(b) > 2 and (a.startswith(b) or b.startswith(a))) for a in rest for b in firsts)
        if not first_ok and not same_seat:
            continue
        score = (2 if first_ok else 0) + (2 if same_seat else 0) + (1 if exact else 0)
        scored.append((score, f["receipts"], f))
    if not scored:
        return None, "no filer"
    scored.sort(key=lambda s: (s[0], s[1]), reverse=True)
    best = scored[0]
    note = []
    if best[0] < 5:
        note.append("weak: surname one letter off" if best[0] % 2 == 0 else "weak: first name or district differs")
    others = [s for s in scored[1:] if s[0] == best[0] and s[2]["name"] != best[2]["name"]]
    if others:
        note.append(f"also {others[0][2]['name']} {others[0][2]['id']}")
    return best[2], "; ".join(note)


def main():
    if len(sys.argv) != 3 or sys.argv[2] not in ("--report", "--write"):
        sys.exit(__doc__)
    fec = load_fec(sys.argv[1])
    by_id = {(f["cycle"], f["id"]): f for f in fec}
    new, log = [], []

    def side(office, state, district, year, slot, raw):
        name, tag = clean(raw)
        if not name or name.lower() in ("unopposed", "none", "no candidate", "n/a"):
            return "", "", "", None
        cycle = year if year % 2 == 0 else year + 1
        forced = FORCE.get((office, state, district or "", year, slot))
        f, note = (by_id[(cycle, forced)], "") if forced else match(fec, office, state, district, cycle, name)
        if (office, state, district or "", year, slot) in NOT:
            f = None
        if not f:
            log.append(f"  no filer: {year} {office} {state}{'-%02d' % district if district else ''} {slot} {raw}")
            return name, "0", "", f"{slot}:no-fec-filings(sub-threshold)"
        if note:
            log.append(f"  check: {year} {office} {state}{'-%02d' % district if district else ''} {slot} {raw} -> {f['name']} {f['id']} ({note})")
        return name, f"{f['receipts']:.2f}".rstrip("0").rstrip("."), f["id"], None

    def row(office, state, race, year, etype, dem_raw, rep_raw, district=None):
        d = side(office, state, district, year, "dem", dem_raw)
        r = side(office, state, district, year, "rep", rep_raw)
        tags = (clean(dem_raw)[1], clean(rep_raw)[1])
        eligible = 1 if d[0] and r[0] and tags[0] in ("", "D") and tags[1] in ("", "R") else 0
        notes = ";".join(n for n in (d[3], r[3]) if n)
        new.append([office, state, race, str(year), etype, str(eligible), d[0], d[1], d[2], r[0], r[1], r[2], SOURCE, notes])

    for r in csv.DictReader(open(os.path.join(DE, "house_past_results.csv"), encoding="utf-8")):
        if r["year"] in ("2012", "2014"):
            num = r["district_name"].split("-")[1]
            row("H", r["state_abbr"], r["district_name"], int(r["year"]), "Regular", r["dem_candidate"], r["rep_candidate"],
                district=0 if num == "AL" else int(num))
    for r in csv.DictReader(open(os.path.join(DE, "senate_past_results.csv"), encoding="utf-8")):
        if 2012 <= int(r["year"]) <= 2015:
            row("S", r["state_abbr"], r["state_abbr"], int(r["year"]), "Special" if r["type"] == "Special" else "Regular", r["dem_candidate"], r["rep_candidate"])

    # One cycle total shared by two rows.
    seen = collections.defaultdict(list)
    for n in new:
        for i in (8, 11):
            if n[i]:
                seen[(n[i], int(n[3]) + int(n[3]) % 2)].append(n)
    for (fid, _c), rows_ in seen.items():
        if len(rows_) > 1:
            for n in rows_:
                n[13] = ";".join(x for x in (n[13], f"{fid}:one cycle total shared with another {n[0]} race") if x)
            log.append(f"  shared cycle total: {fid} in {[(n[2], n[3], n[4]) for n in rows_]}")

    old = list(csv.reader(open(CSVP, encoding="utf-8")))
    header, body = old[0], old[1:]
    kept_gov = {(b[1], b[3]): b for b in body if b[0] == "G" and 2012 <= int(b[3]) <= 2015}
    for r in csv.DictReader(open(os.path.join(DE, "governor_past_results.csv"), encoding="utf-8")):
        if 2012 <= int(r["year"]) <= 2015:
            prev = kept_gov.get((r["state_abbr"], r["year"]))
            etype = r.get("type") or "Regular"
            if prev:
                new.append(prev)
            else:
                new.append(["G", r["state_abbr"], r["state_abbr"], r["year"], etype, "", clean(r["dem_candidate"])[0], "", "", clean(r["rep_candidate"])[0], "", "", "", ""])
    body = [b for b in body if not 2012 <= int(b[3]) <= 2015] + new
    order = {"G": 0, "H": 1, "S": 2}
    body.sort(key=lambda b: (order[b[0]], b[1], b[2], int(b[3]), b[4]))

    c = collections.Counter((n[0], n[3]) for n in new)
    print("rows:", dict(sorted(c.items())))
    hs = [n for n in new if n[0] in "HS"]
    print("House/Senate sides matched:", sum(1 for n in hs for i in (8, 11) if n[i]), "| nominee without a filer:", sum(1 for n in hs for i in (7, 10) if n[i] == "0"),
          "| no nominee:", sum(1 for n in hs for i in (6, 9) if not n[i]))
    print("\n".join(log))
    if sys.argv[2] == "--write":
        with open(CSVP, "w", newline="", encoding="utf-8") as fh:
            w = csv.writer(fh, lineterminator="\n")
            w.writerow(header)
            w.writerows(body)
        print("wrote", CSVP)


if __name__ == "__main__":
    main()
