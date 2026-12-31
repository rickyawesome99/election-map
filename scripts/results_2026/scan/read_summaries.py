"""read_summaries.py pages_dir pieces.tsv FIPS out.csv OCR : a county's "Summary Results Report" posted as a scan (Utah
2026): one precinct per block of pages, its name under the heading, and under each contest's title a line per
candidate with the figure below the word TOTAL. pieces.tsv holds the recognised text (page, x, y, w, h, conf, text).

Every candidate's figure is read twice: as the page was recognised, and again from the cell cut out, enlarged and
set four times side by side (the recogniser skips lone digits). Where the two differ, or neither read, the
contest's printed total settles it: "Total Votes Cast", or "Contest Totals" less over- and undervotes. A
candidate's line is written only when its precincts add up to the certified county figure in
data-entry/results-2026/counties.csv; the others are printed with the gap. Where the county suppressed precincts
of a few ballots, the sum may stay under the certified figure, if every other precinct agrees with its own printed
total."""
import collections, concurrent.futures as cf, csv, itertools, os, re, subprocess, sys, tempfile
from pathlib import Path
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[3]
SHARES = []
TITLE = re.compile(r"(U\.?S\.? House|State Senate|State House) District (\d+)", re.I)
OFFICE = {"us": "house", "state senate": "state_senate", "state house": "state_house"}
norm = lambda t: re.sub(r"[^a-z]", "", t.lower())


def certified(fips):
    out = collections.defaultdict(dict)
    with open(ROOT / "data-entry/results-2026/counties.csv", newline="") as f:
        for r in csv.DictReader(f):
            if r["county_fips"] == fips and r["office"] in OFFICE.values() and r["special"] == "0":
                out[r["office"], r["seat"]][r["candidate"]] = int(r["votes"])
    return out


def number(t):
    t = t.strip().replace(",", "").replace("O", "0").replace("o", "0").replace("l", "1").replace("I", "1")
    return int(t) if re.fullmatch(r"\d{1,5}", t) else None


def cells(pieces, cert):
    """[(page, precinct, contest, candidate or 'cast'/'over'/'under'/'all', page reading, box)]"""
    pages = collections.defaultdict(list)
    with open(pieces) as f:
        for l in f:
            p, x, y, w, h, c, t = l.rstrip("\n").split("\t")
            pages[p].append((int(x), int(y), int(w), int(h), t))
    out, pct = [], None
    for p in sorted(pages):
        P = sorted(pages[p], key=lambda q: q[1])
        head = next((q[1] for q in P if re.search(r"No.ember 3", q[4])), None)
        if head is None:
            print("no heading on page", p); continue
        left = [q for q in P if q[0] < 200 and q[1] > head + 30]
        if left:
            pct = left[0][4]
        contest = col = None
        for x, y, w, h, t in P:
            if x < 250 and (m := TITLE.match(t)):
                contest, col = (OFFICE["us" if t[0] in "Uu" else m[1].lower()], m[2]), None
                continue
            if contest and x < 250 and re.search(r"District|Commission|Attorney|Clerk|Sheriff|Retention|Amendment|Auditor|Recorder|Treasurer|Assessor", t):
                contest = None
            if not contest:
                continue
            if t.strip().upper().startswith("TOTAL") and "Votes" not in t and x > 250:
                tt = t.strip().upper()
                col = x + (w if tt == "TOTAL" else round(w * 5 / len(tt)))
                continue
            if x > 250 or col is None:
                continue
            n = norm(t)
            who = next((c for c in cert.get(contest, {}) if norm(re.sub(r"\b(Jr|Sr)\b", "", c).split()[-1]) in n
                        or sum(len(norm(w)) > 3 and norm(w) in n for w in c.split())), None)
            kind = who or ("cast" if "votescast" in n else "over" if "vervotes" in n else "under" if "ndervotes" in n else "all" if "contesttotal" in n else None)
            if not kind:
                continue
            mid = y + h / 2
            near = [q for q in P if abs(q[1] + q[3] / 2 - mid) < 16 and abs(q[0] + q[2] - col) < 28 and number(q[4]) is not None]
            share = [m[1] for q in P if abs(q[1] + q[3] / 2 - mid) < 16 and q[0] > col and (m := re.match(r"(\d+\.\d\d)%", q[4]))]
            SHARES.append(float(share[0]) if share else None)
            out.append((p, pct, contest, kind, number(near[0][4]) if near else None, (col - 95, round(mid) - 19, col + 12, round(mid) + 19)))
    return out


def glyphs(im):
    """The figure's digits as (upper share of the ink) per run of dark columns: their number, and 6 from 9."""
    dark = im.point(lambda v: 255 if v < 140 else 0)
    W, H = dark.size
    d = dark.load()
    cols = [sum(d[x, y] > 0 for y in range(H)) for x in range(W)]
    runs, start = [], None
    for x in range(W + 1):
        on = x < W and cols[x] > 0
        if on and start is None:
            start = x
        elif not on and start is not None:
            ys = [y for xx in range(start, x) for y in range(H) if d[xx, y]]
            if len(ys) >= 25 and max(ys) - min(ys) >= 11:
                mid = (max(ys) + min(ys)) / 2
                runs.append((x - start, sum(y < mid for y in ys) / len(ys)))
            start = None
    return runs


def fits(v, runs):
    """A reading the shapes allow: as many digits, and each 6 heavier below, each 9 heavier above."""
    t = str(v)
    if any(w > 26 for w, _ in runs):   # two digits that touch
        return True
    return len(t) == len(runs) and all(not (c == "6" and up > 0.5) and not (c == "9" and up < 0.5) for c, (_, up) in zip(t, runs))


def second(folder, items, ocr):
    """The enlarged reading: each cell cut out and set four times side by side."""
    def one(it):
        i, (p, *_, box) = it
        im = ImageOps.autocontrast(Image.open(Path(folder) / f"p-{p}.png").convert("L").crop(box))
        dark = im.point(lambda v: 255 if v < 130 else 0)
        # the ruled line under a row: rows of the cut where most of the width is dark
        W, H = im.size
        px = im.load()
        for yy in range(H):
            if sum(dark.getpixel((xx, yy)) > 0 for xx in range(W)) > 0.7 * W:
                for xx in range(W):
                    px[xx, yy] = 255
        b = im.point(lambda v: 255 if v < 130 else 0).getbbox()
        if not b:
            return i, (None, [])
        runs = glyphs(im)
        im = im.crop((max(0, b[0] - 3), max(0, b[1] - 3), b[2] + 3, b[3] + 3)).resize(((b[2] - b[0] + 6) * 3, (b[3] - b[1] + 6) * 3), Image.LANCZOS)
        sheet = Image.new("L", ((im.size[0] + 60) * 4 + 60, im.size[1] + 120), 255)
        for k in range(4):
            sheet.paste(im, (60 + k * (im.size[0] + 60), 60))
        with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as f:
            sheet.save(f.name)
        txt = subprocess.run([ocr, f.name], capture_output=True, text=True).stdout
        os.unlink(f.name)
        votes = collections.Counter(n for l in txt.splitlines() for part in l.split("\t")[-1].split() if (n := number(part)) is not None)
        joined = re.sub(r"\D", "", "".join(l.split("\t")[-1] for l in txt.splitlines()))
        if len(joined) >= 4 and len(joined) % 4 == 0 and joined == joined[:len(joined) // 4] * 4:
            votes[int(joined[:len(joined) // 4])] += 4
        return i, (votes.most_common(1)[0][0] if votes else None, runs)
    with cf.ThreadPoolExecutor(6) as ex:
        return dict(ex.map(one, enumerate(items)))


def main(folder, pieces, fips, out, ocr):
    cert = certified(fips)
    items = cells(pieces, cert)
    shares = SHARES
    again = second(folder, items, ocr)
    block = collections.defaultdict(dict)   # (precinct, contest) → kind → the readings, likeliest first
    for i, (p, pct, contest, kind, v, _) in enumerate(items):
        a, runs = again[i]
        turned = [int(str(x).translate(str.maketrans("69", "96"))) for x in (a, v) if x is not None and set(str(x)) & set("69")]
        seen = [x for x in dict.fromkeys(x for x in [a, v, *turned] if x is not None)]
        read = lambda x: (len(str(x)) != len(runs) if runs and all(w <= 26 for w, _ in runs) else 0,   # digits short
                          not fits(x, runs) if len(str(x)) == 1 else x not in (a, v))                 # a lone 6 or 9: by its shape
        block[pct, contest][kind] = sorted(seen, key=read)
        if shares[i] is not None:
            block[pct, contest].setdefault("%", {})[kind] = shares[i]
    with open(Path(__file__).with_name("by_eye.csv"), newline="") as f:   # figures read off the page by eye
        eye = {(r["precinct"], r["contest"], r["candidate"]): int(r["votes"]) for r in csv.DictReader(f) if r["county_fips"] == fips}
    for pct, contest, n in eye:   # a contest whose title was not recognised
        block[pct, tuple(contest.rsplit(" ", 1))].setdefault(n, [])
    lines, unsure, hidden, proved = collections.defaultdict(list), [], set(), collections.Counter()
    for (pct, contest), k in block.items():
        names = list(cert.get(contest, {}))
        if not names or not any(n in k for n in names):
            continue
        for n in names:
            if (v := eye.get((pct, " ".join(contest), n))) is not None:
                k[n] = [v]
        if "uppressed" in pct or not any(k.get(n) for n in names):   # too few ballots to print: its votes stay in the county total
            hidden.add(contest)
            print("blank: too few ballots to print, or not read (look at the page):", pct, contest)
            continue
        goal = [t for t in k.get("cast", [])] + [t - o - u for t in k.get("all", []) for o in k.get("over", [0]) or [0] for u in k.get("under", [0]) or [0]]
        opts = [k.get(n) or [None] for n in names]
        best, pc = None, k.get("%", {})
        def agrees(combo):   # the printed shares are the figures' own
            t = sum(combo)
            return len(pc) >= len(names) - 1 and t and all(abs(100 * v / t - pc[n]) < 0.006 for n, v in zip(names, combo) if n in pc)
        for combo in itertools.islice(itertools.product(*opts), 5000):
            if None not in combo and (sum(combo) in goal or agrees(combo)):
                best = combo; break
        if best is None and pc:   # a figure not read, or misread: found from the shares
            for t in sorted({*goal, *(round(100 * o[0] / pc[n]) + d for n, o in zip(names, opts) if o[0] and pc.get(n) for d in range(-3, 4))}):
                combo = tuple(round(t * pc[n] / 100) if n in pc else None for n in names)
                if combo.count(None) == 1:
                    combo = tuple(t - sum(v for v in combo if v is not None) if v is None else v for v in combo)
                if None not in combo and t > 0 and sum(combo) == t and agrees(combo) and sum(v in o for v, o in zip(combo, opts)) >= len(names) / 2:
                    best = combo; print("from the shares", pct, contest, combo, opts); break
        if best is None and sum(o == [None] for o in opts) == 1 and goal:
            j = opts.index([None]); rest = goal[0] - sum(o[0] for i, o in enumerate(opts) if i != j)
            if rest >= 0:
                best = tuple(rest if i == j else o[0] for i, o in enumerate(opts))
        if best is None and all((pct, " ".join(contest), n) in eye for n in names):
            best = tuple(o[0] for o in opts)
        proved[contest] += best is not None
        if best is None:
            best = tuple(o[0] for o in opts); unsure.append((pct, contest, dict(zip(names, opts)), goal))
        for n, v in zip(names, best):
            lines[contest, n].append((pct, v))
    ok, rows = 0, []
    for (contest, n), L in lines.items():
        got = sum(v or 0 for _, v in L)
        whole = all(v is not None for _, v in L)
        good = whole and (got == cert[contest][n] or contest in hidden and proved[contest] == len(L) and 0 <= cert[contest][n] - got <= 60)
        print(("ok  " if good else "OFF ") + f"{contest[0]} {contest[1]} {n}: {got} of {cert[contest][n]} in {len(L)} precincts")
        if good:
            rows += [(pct, f"{contest[0]} {contest[1]}", n, v) for pct, v in L]
    for c in cert:
        if not any(k[0] == c for k in lines):
            print("no lines for", c)
    for u in unsure:
        print("unsure", u)
    with open(out, "w", newline="") as f:
        w = csv.writer(f, lineterminator="\n"); w.writerow(["precinct", "contest", "candidate", "votes"]); w.writerows(rows)


main(*sys.argv[1:])
