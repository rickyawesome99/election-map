"""A short scanned "Canvass of Votes" (Coos County, Oregon, 2026), read in one pass: a table per contest, a line per
precinct with ballots, registered voters, total, then votes and a percentage per choice, over votes, under votes.

    python3 -I read_small.py PAGES.tsv ST CountyFips counties.csv OUT.csv

The percentage and the total prove each figure and the choices must add up to the total. PAGES.tsv is what `ocr`
prints (file, x, y, w, h, confidence, text). A candidate is written only when the precincts add up to the certified
county figure. The longer report of the same kind (Washington County) has its own reader, read_per_contest.py."""
import csv
import re
import sys
from collections import Counter, defaultdict

pages_file, st, fips, certified, out_file = sys.argv[1:6]
OFFICE = [(r"US Senator", "senate"), (r"US Representative, (\d+)", "house"), (r"Governor", "governor"), (r"State Senator, (\d+)", "state_senate"), (r"State Representative, (\d+)", "state_house")]
pages = defaultdict(list)
for ln in open(pages_file, encoding="utf-8"):
    f, x, y, w, h, _, t = ln.rstrip("\n").split("\t", 6)
    pages[int(re.search(r"(\d+)\.png", f)[1])].append((int(x), int(y) + int(h) / 2, int(x) + int(w), t.strip()))
clean = lambda s: s.translate(str.maketrans("OoIlSB", "001158")).strip(" .·•-'_,")   # noqa: E731


def office(title):
    for pat, o in OFFICE:
        g = re.search(pat, title)
        if g:
            return o, g[1] if g.groups() else ""
    return None


cert = defaultdict(dict)
for r in csv.DictReader(open(certified, encoding="utf-8")):
    if r["state"] == st and r["county_fips"].zfill(5) == fips:
        cert[r["office"], r["seat"].lstrip("0")][r["candidate"]] = int(r["votes"])
letters = lambda s: re.sub(r"[^a-z]", "", s.lower())   # noqa: E731


def who(race, heading):
    if "write" in heading.lower():
        return "Write-in"
    hit = [c for c in cert[race] if letters(c.split()[-1]) in letters(heading) or letters(heading) in letters(c)]
    return hit[0] if len(hit) == 1 else None


votes, titles, notes = {}, {}, []
for n, P in sorted(pages.items()):
    title = next((w for w in P if "(Vote" in w[3]), None)
    race = title and office(title[3])
    if not race:
        continue
    titles[race] = re.sub(r"\s*\(Vote.*", "", title[3])
    labels = [(w[0], w[1], re.search(r"(\d+)$", w[3])[1]) for w in P if re.fullmatch(r"Precinct \d+", w[3])]
    # a label the recogniser missed: the lines are evenly spaced and the numbers run on
    labels.sort(key=lambda l: l[1])
    step = min(b[1] - a[1] for a, b in zip(labels, labels[1:]))
    for a, b in list(zip(labels, labels[1:])):
        k = round((b[1] - a[1]) / (step * 1.05))
        if k > 1 and int(b[2]) - int(a[2]) == k:
            labels += [(a[0], a[1] + (b[1] - a[1]) * i / k, f"{int(a[2]) + i:02d}") for i in range(1, k)]
            notes.append(f"{titles[race]}: lines {[f'{int(a[2]) + i:02d}' for i in range(1, k)]} placed by their spacing")
    rows = defaultdict(list)
    for w in P:
        if w[0] < max(l[0] for l in labels) + 180 or w[1] < min(l[1] for l in labels) - 25:
            continue
        x, y, p = min(labels, key=lambda l: abs(l[1] - w[1]))
        if abs(y - w[1]) < 20:
            for i, k in enumerate(w[3].split()):
                rows[p].append((w[0] + i, w[2] if i == len(w[3].split()) - 1 else w[0] + 70, k))
    # the choices: one per column of percentages; each is headed by the words above it
    px = []
    for e in sorted(w[1] for r in rows.values() for w in r if "%" in w[2]):
        if px and e - px[-1][-1] < 40:
            px[-1].append(e)
        else:
            px.append([e])
    px = [sum(g) / len(g) for g in px if len(g) > .4 * len(labels)]
    head = [w for w in P if title[1] + 25 < w[1] < min(l[1] for l in labels) - 15]
    for p, r in rows.items():
        plain = sorted((w for w in r if "%" not in w[2] and re.fullmatch(r"\d+", clean(w[2]))), key=lambda w: w[1])
        t = next((int(clean(w[2])) for w in plain if px[0] - 440 < w[1] < px[0] - 230), None)
        got, proved = {}, set()
        for e in px:
            pc = next((float(re.sub(r"[^\d.]", "", w[2])) for w in r if "%" in w[2] and abs(w[1] - e) < 40 and re.fullmatch(r"\d+\.\d\d%", clean(w[2]))), None)
            v = next((int(clean(w[2])) for w in plain if e - 230 < w[1] < e - 60), None)
            if pc is not None and t:
                proved.add(e)
                d = round(pc * t / 100)
                if d != v:
                    notes.append(f"{titles[race]} {p}: read {v} and {pc}% of {t}, taken as {d}")
                v = d if abs(100 * d / t - pc) <= .00501 else None
            got[e] = v
        miss = [e for e in px if got[e] is None]
        if len(miss) == 1 and t:
            got[miss[0]] = t - sum(v for v in got.values() if v is not None)
            notes.append(f"{titles[race]} {p}: one choice taken as {got[miss[0]]}, the total less the others")
        alone = [e for e in px if e not in proved]   # one figure without a percentage to prove it: the total less the others
        if t and len(alone) == 1 and None not in got.values() and sum(got.values()) != t:
            notes.append(f"{titles[race]} {p}: read {got[alone[0]]} with no percentage, taken as {t - sum(got.values()) + got[alone[0]]}, the total less the others")
            got[alone[0]] += t - sum(got.values())
        if None in got.values() or sum(got.values()) != t:
            notes.append(f"NOT ADDING UP {titles[race]} {p}: {list(got.values())} total {t}")
        for e in px:
            name = who(race, " ".join(w[3] for w in sorted(head, key=lambda w: w[1]) if e - 330 < (w[0] + w[2]) / 2 < e + 10))
            votes[race, p, name] = got[e]
print(*notes, sep="\n")
sums, places = Counter(), defaultdict(set)
for (race, p, c), v in votes.items():
    sums[race, c] += v or 0
    places[race].add(p)
good = set()
for race in cert:
    for c, v in cert[race].items():
        ok = sums[race, c] == v
        print("exact" if ok else "NOT  ", race, c, sums[race, c], "certified", v, "precincts", len(places[race]))
        if ok:
            good.add((race, c))
with open(out_file, "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f, lineterminator="\n")
    w.writerow(["precinct", "contest", "candidate", "votes"])
    w.writerows([p, titles[race], c, v] for (race, p, c), v in votes.items() if (race, c) in good and v is not None)
