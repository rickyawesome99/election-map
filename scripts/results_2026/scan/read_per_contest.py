"""A scanned "Ballots Cast per Contest with Precincts" (Washington County, Oregon, 2026): a table per contest, a line
per precinct with ballots, registered voters, total votes, then votes and a percentage per choice.

    python3 -I read_per_contest.py PAGES.tsv CROPS.tsv ST CountyFips counties.csv OUT.csv LAST_PAGE

PAGES.tsv is what `ocr` prints for the upright pages (file, x, y, w, h, confidence, text), CROPS.tsv the same for the
cuts of crop_columns.py. The columns stand in fixed places at 300 dpi. A figure is taken when the votes read, the
percentage read and the precinct's total agree. Where one of them was not read or disagrees, the percentage and the
total give the votes (two decimals fix them below 10,000 votes), or, with one choice missing, the total less the
others; each is listed. Every precinct's choices must then add up to its total, and every candidate's precincts to the
certified county figure."""
import csv
import re
import sys
from collections import Counter, defaultdict

pages_file, crops_file, st, fips, certified, out_file, last = sys.argv[1:8]
last = int(last)
HEAD = {"Precinct", "Ballots", "Cast", "Reg.", "Reg", "Voters", "Total", "Votes", "Over", "Under"}
TOTAL, FIRST, STEP, PCT = 1017, 1184, 310, 140   # right edges: total votes, the first choice, one choice to the next, votes to percentage
pages = defaultdict(list)


def add(n, x, y, w, h, t):
    words, pos = t.split(" "), 0   # a piece holding several words is cut by the share of its letters
    for k in words:
        if k:
            pages[n].append((x + w * pos / len(t), y + h / 2, x + w * (pos + len(k)) / len(t), k))
        pos += len(k) + 1


for file in (pages_file, crops_file):
    for ln in open(file, encoding="utf-8"):
        f, x, y, w, h, _, t = ln.rstrip("\n").split("\t", 6)
        x, y, w, h = int(x), int(y), int(w), int(h)
        cut = re.search(r"(\d+)_(\d+)_(\d+)_(\d+)\.png", f)
        if cut:
            n, x0, y0, s = map(int, cut.groups())
            add(n, x0 + x / s, y0 + y / s, w / s, h / s, t)
        else:
            add(int(re.search(r"(\d+)\.png", f)[1]), x, y, w, h, t)

clean = lambda s: s.translate(str.maketrans("OoIlSB", "001158")).strip(".·-',_")   # noqa: E731
num = lambda s: int(clean(s)) if re.fullmatch(r"\d+", clean(s)) else None   # noqa: E731


def percent(s):
    g = re.fullmatch(r"(\d{1,3})[.,](\d\d)%?", clean(s).replace("·", "."))
    return float(f"{g[1]}.{g[2]}") if g and float(g[1]) <= 100 else None


votes, totals, notes, on_pages = {}, {}, [], defaultdict(set)
total_reads = defaultdict(Counter)
reads = {}
order = []
printed, joined = defaultdict(set), defaultdict(str)
part, start = 0, {}
for n in sorted(pages):
    if n > last:
        break
    P = pages[n]
    head = [w for w in P if w[3].startswith("(Vote")]
    if not head:
        sys.exit(f"page {n}: no contest title")
    ty = head[0][1]
    contest = re.sub(r"\s*\((VGNone|Vote).*$", "", " ".join(w[3] for w in sorted(w for w in P if abs(w[1] - ty) < 22)))
    found = []   # one place per line of the table, with every reading of its precinct number
    for w in sorted((w for w in P if 280 < w[0] < 440 and w[1] > 600 and re.fullmatch(r"\d{3}", clean(w[3]))), key=lambda w: w[1]):
        if found and w[1] - found[-1][1] < 18:
            found[-1][2][clean(w[3])] += 1
        else:
            found.append((w[0], w[1], Counter({clean(w[3]): 1})))
    # the numbers rise down the page: of two readings the one that keeps the order
    labels = []
    for i, (x, y, c) in enumerate(found):
        after = [q for _, _, d in found[i + 1:i + 4] for q in d if len(d) == 1]
        fit = [q for q, _ in c.most_common() if (not labels or q > labels[-1][2]) and (not after or q < max(after))]
        if len(c) > 1 or not fit:
            notes.append(f"page {n}: precinct read {dict(c)}, taken as {(fit or list(c))[0]}")
        labels.append((x, y, (fit or list(c))[0]))
    if [p for _, _, p in labels] != sorted({p for _, _, p in labels}):
        notes.append(f"page {n}: PRECINCTS OUT OF ORDER")
    if len(labels) > 2:   # the page's lean: how far a column drifts sideways down the page
        mx, my = sum(l[0] for l in labels) / len(labels), sum(l[1] for l in labels) / len(labels)
        lean = sum((x - mx) * (y - my) for x, y, _ in labels) / sum((y - my) ** 2 for _, y, _ in labels)
        P = [(x - lean * (y - my), y, r - lean * (y - my), s) for x, y, r, s in P]
        labels = [(x - lean * (y - my), y, p) for x, y, p in labels]
    gaps = [b[1] - a[1] for a, b in zip(labels, labels[1:])]
    if gaps and max(gaps) > 1.5 * sorted(gaps)[len(gaps) // 2]:
        notes.append(f"page {n}: a line without a precinct after {[a[2] for a, g in zip(labels, gaps) if g > 1.5 * sorted(gaps)[len(gaps) // 2]]}")
    # a contest with more choices than fit prints its precincts a second time with the next choices
    if contest not in start:
        start[contest], part = labels[0][2], 0
    elif labels[0][2] == start[contest]:
        part += 1
    body = [w for w in P if w[1] > labels[0][1] - 24 and w[0] > 850]
    near = lambda w, s: min(abs(w[1] - s * (w[0] - x) - y) for x, y, _ in labels)   # noqa: E731
    slope = min((k / 2000 for k in range(-40, 41)), key=lambda s: sum(min(near(w, s), 15) for w in body))   # the page's tilt
    rows = defaultdict(list)
    for w in body:
        x, y, p = min(labels, key=lambda l: abs(w[1] - slope * (w[0] - l[0]) - l[1]))
        if abs(w[1] - slope * (w[0] - x) - y) < 16:
            rows[p].append(w)
    shift = sorted(w[2] for r in rows.values() for w in r if abs(w[2] - TOTAL) < 35 and num(w[3]) is not None)
    shift = shift[len(shift) // 2] - TOTAL
    choices = [k for k in range(4) if sum(any("%" in w[3] and abs(w[2] - shift - FIRST - STEP * k - PCT) < 34 for w in r) for r in rows.values()) > .3 * len(labels)]
    names = defaultdict(list)
    for w in sorted((w for w in P if ty + 25 < w[1] < labels[0][1] - 22 and w[0] > 1050), key=lambda w: (round((w[1] - ty) / 24), w[0])):
        k = round(((w[0] + w[2]) / 2 - shift - FIRST - 5) / STEP)
        if k in choices and w[3] not in HEAD and w[3] not in names[k]:
            names[k].append(w[3])
    for k in choices:
        printed[contest, (part, k)] |= {re.sub(r"[^a-z]", "", s.lower()) for s in names[k]}
    for k in choices:
        joined[contest, (part, k)] += re.sub(r"[^a-z]", "", "".join(names[k]).lower()) + " "
    order.append((n, contest, part, choices, [p for _, _, p in labels]))
    for x, y, p in labels:
        on_pages[contest, p].add(n)
        for w in rows[p]:
            if abs(w[2] - shift - TOTAL) < 34 and num(w[3]) is not None:
                total_reads[contest, p][num(w[3])] += 1
        for k in choices:
            vx = FIRST + STEP * k + shift
            reads[contest, p, (part, k)] = (Counter(num(w[3]) for w in rows[p] if "%" not in w[3] and abs(w[2] - vx) < 34 and num(w[3]) is not None),
                                                              Counter(percent(w[3]) for w in rows[p] if abs(w[2] - vx - PCT) < 34 and percent(w[3]) is not None))
for n, contest, part, choices, ps in order:
    print(n, contest, part, choices, len(ps))

by = defaultdict(list)
for (c, p, who) in reads:
    by[c, p].append(who)
for (c, p), whos in by.items():
    best = None
    tries = list(total_reads[c, p])   # a column of figures is sometimes read upside down ("688" for 889), so the total the votes and percentages imply is tried too
    pairs = [(v, q) for who in whos for v in reads[c, p, who][0] for q in reads[c, p, who][1] if v and q]
    if pairs:
        v, q0 = max(pairs)
        fits = []
        for t in range(max(1, int(100 * v / (q0 + .006))), int(100 * v / max(q0 - .006, .01)) + 2):
            qs = [reads[c, p, who][1].most_common(1)[0][0] if reads[c, p, who][1] else None for who in whos]
            if None not in qs and sum(round(t * q / 100) for q in qs) == t and all(abs(100 * round(t * q / 100) / t - q) <= .00501 for q in qs) and round(t * q0 / 100) == v:
                fits.append(t)
        if len(fits) == 1 and fits[0] not in tries:
            notes.append(f"{c} {p}: total read {tries}, the votes and percentages fit {fits[0]}")
            tries += fits
    for t in tries or [None]:
        got, how = {}, []
        for who in whos:
            vs, ps = reads[c, p, who]
            good = [v for v in vs if t and any(abs(100 * v / t - q) <= .00501 for q in ps)]
            if good:
                got[who] = good[0]
            elif t and t < 10000 and (q := next((q for q, _ in ps.most_common() if abs(100 * round(t * q / 100) / t - q) <= .00501), None)) is not None:
                got[who] = round(t * q / 100)
                how.append(f"{who} read {list(vs)}, taken as {got[who]} from {q}% of {t}")
            elif t and ps:
                got[who] = None   # no whole number of votes gives the percentage read
            elif vs:
                got[who] = vs.most_common(1)[0][0]
                how.append(f"{who} read {got[who]} with no percentage")
            else:
                got[who] = None
        miss = [w for w, v in got.items() if v is None]
        if t is not None and len(miss) == 1:
            got[miss[0]] = t - sum(v for v in got.values() if v is not None)
            how.append(f"{miss[0]} not read, taken as {got[miss[0]]}, the total less the others")
        ok = t is not None and None not in got.values() and sum(got.values()) == t
        if best is None or (ok, -len(how)) > (best[0], -len(best[3])):
            best = (ok, t, got, how)
    totals[c, p] = best[1]
    notes += [f"{c} {p}: {h}" for h in best[3]]
    for who, v in best[2].items():
        votes[c, p, who] = v
print(*notes, sep="\n")

got = defaultdict(dict)
for (c, p, who), v in votes.items():
    got[c, p][who] = v
bad = [(k, r, totals.get(k)) for k, r in got.items() if None in r.values() or sum(r.values()) != totals.get(k)]
print(len(got), "precinct-contests;", len(bad), "do not add up to the printed total")
print(*bad, sep="\n")
sums = Counter()
for (c, p, who), v in votes.items():
    sums[c, who] += v or 0
cert = defaultdict(list)
for r in csv.DictReader(open(certified, encoding="utf-8")):
    if r["state"] == st and r["county_fips"].zfill(5) == fips:
        cert[int(r["votes"])].append((r["office"], r["seat"], r["candidate"]))
# a column is the certified candidate of the contest's office and district whose county total it equals and whose name its heading prints
OFFICE = {"US Senator": "senate", "US Representative": "house", "Governor": "governor", "State Senator": "state_senate", "State Representative": "state_house"}
name = {}
for (c, who), v in sums.items():
    g = re.match(r"(.*?)(?:, (\d+)\w\w District)?$", c)
    hit = [w for o, s, w in cert[v] if o == OFFICE[g[1]] and (g[2] or "") == s.lstrip("0") and any(len(x) > 3 and x in joined[c, who] for x in re.sub(r"[^a-z ]", "", w.lower().replace("-", "")).split())]
    print("exact" if len(hit) == 1 else "NOT  ", c, "|", sorted(printed[c, who]), v, hit)
    if len(hit) == 1:
        name[c, who] = hit[0]
with open(out_file, "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f, lineterminator="\n")
    w.writerow(["precinct", "contest", "candidate", "votes"])
    w.writerows([p, c, name[c, who], v] for (c, p, who), v in votes.items() if (c, who) in name)
