"""New Jersey, 3 November 2026: results by election district from the 21 county clerks (the Division of
Elections posts counties only). Files are raw/direct/NJ/precincts/{County}/…; `districts()` yields one
(county, district name, contest key, candidate, votes) per line it can read.

A contest is known by its candidates: every clerk words the title differently ("U.S. Senate", "United States
Senator", a rotated heading), so a column or line is taken when its name is one of the certified candidates of
the U.S. Senate race or of a U.S. House district, and a block is one of our contests when at least two of
its names are candidates of the same race. County offices never are.

Layouts:
  ALL.json + summary.json   the clerk's results site on the Clarity host (fetch_clarity_precincts.py): 15 counties
  custom table report       Hunterdon, Warren: a row per district, candidates across (headings printed sideways)
  district table report     Camden: the same table, read from two text layouts
  precinct results report   Sussex: a block per district, a line per candidate
  district canvass          Salem, Bergen: a line per district, empty cells placed by column position
"""
import glob
import re
import subprocess
from pathlib import Path

from common import name_key, read_json

LABELS = [("write-in", "totals"), ("write-in:", "not", "assigned"), ("total", "votes", "cast"), ("overvotes",), ("undervotes",), ("contest", "total")]
# The three letters a clerk prints before a name: the party, or a code for an independent's slogan.
CODES = {"DEM", "REP", "NPA", "NPB", "NPC", "NPD", "ETC", "SWP", "SIG", "IND", "GRN", "LIB", "NSA", "PPF", "AFF", "HSF", "WFM", "WTP", "SOB", "HFT", "GMO"}


def _text(pdf, *flags):
    return subprocess.run(["pdftotext", *flags, str(pdf), "-"], capture_output=True, text=True, check=True).stdout


def _num(x):
    return int(x.replace(",", ""))


def _custom_table(pdf, who):
    """Pages of a "Custom Table Report" (pdftotext -raw): the headings come out one word a line, in column
    order ("DEM / Cory / Booker / REP / …/ Write-in / Totals / Total / Votes / Cast / …"), then a line per
    district: its name and one number per column. Two contests can share a page. A page is read when every
    line has as many numbers as the headings have columns; a page holding one of our candidates that does not
    fit stops the build. The "Totals" line is checked against the districts."""
    sums, printed = {}, {}
    for page in _text(pdf, "-raw").split("\f"):
        lines = [x.strip() for x in page.split("\n") if x.strip()]
        data = [(m.group(1), m.group(2).split()) for x in lines if (m := re.fullmatch(r"(.*?[A-Za-z].*?)((?:\s+[\d,]+){4,})", x))
                and not re.match(r"(?i)custom table report|\d+ of \d+", x)]
        if not data:
            continue
        first = next(i for i, x in enumerate(lines) if x.startswith(data[0][0]))
        start = max((i for i, x in enumerate(lines[:first]) if re.search(r"(?i)vote for \d|precincts reporting", x)), default=-1)
        words = " ".join(lines[start + 1:first]).split()
        cols, i = [], 0   # a candidate's name, or None for a count column
        while i < len(words):
            label = next((lab for lab in LABELS if tuple(w.lower() for w in words[i:i + len(lab)]) == lab), None)
            if label:
                cols.append(None)
                i += len(label)
            elif words[i] in CODES:
                j = i + 1
                while j < len(words) and words[j] not in CODES and not any(tuple(w.lower() for w in words[j:j + len(lab)]) == lab for lab in LABELS):
                    j += 1
                cols.append(" ".join(words[i + 1:j]))
                i = j
            else:
                cols = None
                break
        ours = [c for c in (cols or []) if c and name_key(c) in who]
        if cols:   # a district's own number ("District 12", "District 7-2") reads as one more figure: it goes back to the name
            n = len(cols)
            data = [(" ".join([name, *v[:len(v) - n]]), [_num(x) for x in v[len(v) - n:]]) if len(v) >= n else (name, v) for name, v in data]
        if cols is None or any(len(v) != len(cols) for _, v in data):
            if any(name_key(w) in who for w in words) and sum(1 for w in words if name_key(w) in who) >= 2:
                raise ValueError(f"{pdf}: a page with our candidates does not fit its headings: {len(cols or [])} columns {words[:40]} {[d for d in data if len(d[1]) != len(cols or [])][:3]}")
            continue
        if len(ours) < 2:
            continue
        for name, vals in data:
            name = re.sub(r"Vote By$", "Vote By Mail", name)   # a long municipality's line is cut short
            for c, v in zip(cols, vals):
                if c and name_key(c) in who:
                    race, cand = who[name_key(c)]
                    if name.lower() in ("totals", "total"):
                        printed[(race, cand)] = v
                    else:
                        sums[(race, cand)] = sums.get((race, cand), 0) + v
                        yield name, race, cand, v
    if not printed or any(sums.get(k) != v for k, v in printed.items()):
        raise ValueError(f"{pdf}: districts {sums} against the printed totals {printed}")


def _district_table(pdf, who):
    """Camden's "District Table Report": the same table as the custom table report, but pdftotext -raw gives
    one word a line for the figures too, so the headings are read from -raw ("Justin Murphy / (R) / Cory
    Booker / (D) / … / Write-in Totals / Total Votes / Cast / Overvotes / Undervotes / Contest Total") and the
    lines from -layout, page by page. The "Totals" line is checked against the districts."""
    sums, printed = {}, {}
    for raw, page in zip(_text(pdf, "-raw").split("\f"), _text(pdf, "-layout").split("\f")):
        words = raw.split()
        if "VOTE" not in words or "Contest" not in words or "District Table Report" not in " ".join(page.split()):   # the document goes on to tables by municipality
            continue
        start = len(words) - 1 - words[::-1].index("VOTE")
        head = words[start + 3:]
        if "Contest" not in head:
            continue
        head = head[:head.index("Contest")]
        cols, cur = [], []
        for w in head:
            if re.fullmatch(r"\([A-Z]\)", w):
                cols.append(" ".join(cur))
                cur = []
            else:
                cur.append(w)
        if " ".join(cur) != "Write-in Totals Total Votes Cast Overvotes Undervotes" or sum(1 for c in cols if name_key(c) in who) < 2:
            continue
        n = len(cols) + 5
        for x in page.split("\n"):
            m = re.fullmatch(r"\s*(.*?[A-Za-z].*?)((?:\s+[\d,]+){%d,})\s*" % n, x)
            if not m or re.search(r"(?i)page \d+ of|\d+ of \d+$", x):
                continue
            v = m.group(2).split()
            name, vals = " ".join([m.group(1).strip(), *v[:len(v) - n]]), [_num(y) for y in v[len(v) - n:]]
            for c, val in zip(cols, vals):
                if name_key(c) in who:
                    race, cand = who[name_key(c)]
                    if name == "Totals":
                        printed[(race, cand)] = val
                    else:
                        sums[(race, cand)] = sums.get((race, cand), 0) + val
                        yield name, race, cand, val
    if not printed or any(sums.get(k) != v for k, v in printed.items()):
        raise ValueError(f"{pdf}: districts {sums} against the printed totals {printed}")


def _precinct_report(pdf, who):
    """Sussex's "Precinct Results Report" (pdftotext -layout): a block per district, opened by its name
    ("Andover Boro, District 1 Suppressed": the clerk withholds the split by voting method, the totals are
    whole) above a Statistics table; then each contest's title, "Vote For 1" and a line per candidate
    ("DEM Cory Booker  109  50.70%"). A district of
    a handful of voters (Walpack, 8 ballots) has no figures at all."""
    name, block, lines = None, [], _text(pdf, "-layout").split("\n")

    def flush():
        races = {r for r, _c, _v in block}
        if len(block) >= 2 and len(races) == 1:   # a county candidate who shares a surname with one of ours is alone in its block
            yield from ((name, r, c, v) for r, c, v in block)
        block.clear()

    for i, x in enumerate(lines):
        if x.startswith("Statistics"):
            yield from flush()
            name = next(re.sub(r"\s+Suppressed$", "", y.strip()) for y in reversed(lines[max(0, i - 4):i]) if y.strip() and not y.lstrip().startswith(("TOTAL", "Day")))
            continue
        if re.match(r"Vote For \d", x.strip()):
            yield from flush()
            continue
        m = re.fullmatch(r"(?:%s) (.+?)\s+([\d,]+)\s+[\d.]+%%.*" % "|".join(CODES), x.strip())
        if m and name and name_key(m.group(1)) in who:
            block.append((*who[name_key(m.group(1))], _num(m.group(2))))
    yield from flush()


def _key(name, who):
    """The certified candidate a printed name stands for; a long surname can be broken ("FERNANDE Z")."""
    if name_key(name) in who:
        return name_key(name)
    joined = re.sub(r"[^a-z]", "", name.lower())
    return next((k for k in who if len(k) > 3 and joined.endswith(k)), None)


def _district_canvass(pdf, who):
    """Salem's "District Canvass" and Bergen's district report: a table per contest, a line per district
    ("Alloway District 1  Total  1646  792  48.12%  474  302  10  3  789": registered, ballots, turnout, a
    figure per candidate, write-ins, total), headings printed sideways on the contest's first page. A
    candidate with no votes in a district has an empty cell, so the text alone does not say whose a figure is:
    the words are read with their place on the page (pdftotext -bbox) and a figure belongs to the heading whose
    right edge it ends under. Read: a district's "Total" line (Bergen also prints the district by voting
    method) and a municipality's "Provisional … Total" line, its own unit; "***" is a count the clerk masks,
    which is then in no line. The municipality's own lines repeat the districts and are skipped."""
    from html import unescape
    edges, keys = [], []
    for page in _text(pdf, "-bbox").split("<page ")[1:]:
        words = [(float(a), float(b), float(c), float(d), unescape(t)) for a, b, c, d, t in
                 re.findall(r'<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">(.*?)</word>', page)]
        pct = next((w for w in words if w[4] == "(%)" and w[2] - w[0] < 9), None)
        if pct:   # sideways headings: words as wide as a line is high, ending at the foot of the heading band
            head = sorted(w for w in words if w[2] - w[0] < 9 and w[3] <= pct[3] + 2 and w[1] >= pct[3] - 75 and w[0] > pct[0] + 5 and not re.fullmatch(r"[\d,*]+", w[4]))
            # A heading is up to five lines side by side, the first on the right, and that line's right edge is the
            # column's. Columns are one pitch apart (the distance from "Total Votes" to "Write-ins"), so a word
            # nearly a pitch left of the current column's edge opens the next column.
            groups, pitch = [], 22.0
            for w in sorted(head, key=lambda w: -w[2]):
                if groups and max(x[2] for x in groups[-1]) - w[2] < pitch - 2:
                    groups[-1].append(w)
                else:
                    if len(groups) == 2:
                        pitch = max(x[2] for x in groups[0]) - max(x[2] for x in groups[1])
                    groups.append([w])
            groups.reverse()
            texts = [" ".join(t for *_x, t in sorted(g, key=lambda w: (-round(w[0]), w[1])) if t != "-" and t not in CODES) for g in groups]
            edges = [max(w[2] for w in g) for g in groups]
            keys = [_key(t, who) for t in texts[:-2]] + [None, None]
            if len(texts) < 3 or texts[-2] != "Write-ins" or texts[-1] != "Total Votes":
                if sum(1 for k in keys if k) >= 2:
                    raise ValueError(f"{pdf}: headings not understood: {texts}")
                keys = []
        ours = [k for k in keys if k]
        if len(ours) < 2 or len({who[k][0] for k in ours}) != 1:
            continue
        lines = {}
        for w in words:
            if w[2] - w[0] >= 9 or w[3] - w[1] < 9:   # not the sideways headings
                lines.setdefault(round(w[1]), []).append(w)
        last = None
        for y in sorted(lines):
            row = sorted(lines[y])
            nums = [w for w in row if re.fullmatch(r"[\d,]+|[\d.]+%|\*+", w[4]) and w[0] > edges[0] - 140]
            text = [w for w in row if w not in nums]
            if not nums:   # a long name runs on under its line
                if last and text and y - last[0] < 14 and all(w[2] < last[2] for w in text):
                    last[1].append(" ".join(w[4] for w in text))
                continue
            if not text or text[-1][4] != "Total":
                last = None
                continue
            last = [y, [" ".join(w[4] for w in text[:-1])], text[-1][0], [w for w in nums if w[2] > edges[0] - 10 and not w[4].endswith("%")]]
            lines[y] = last
        for y in sorted(lines):
            if not (isinstance(lines[y], list) and lines[y] and isinstance(lines[y][0], int)):
                continue
            _y, parts, _x, nums = lines[y]
            name = " ".join(parts[:1] + [x for x in parts[1:] if x]).strip()
            if not re.search(r"\d$| Provisional$", name):   # not the municipality's own total, nor "Contest Total"
                continue
            for w in nums:
                if w[4].startswith("*"):
                    continue
                j = min(range(len(edges)), key=lambda i: abs(edges[i] - w[2]))
                if abs(edges[j] - w[2]) > 4:
                    raise ValueError(f"{pdf}: {name}: {w[4]} stands under no heading")
                if keys[j]:
                    yield name, *who[keys[j]], _num(w[4])


def _same_first(printed, hit):
    """The printed name's first name is the certified candidate's (or the one begins the other: Chris, Christopher)."""
    if not hit:
        return False
    a, b = (re.sub(r"[^a-z]", "", n.lower().split()[0]) for n in (printed, hit[1]))
    return bool(a) and bool(b) and (a.startswith(b) or b.startswith(a))


def _clarity(folder, who):
    contests = {str(c["K"]): c for c in read_json(f"{folder}/summary.json")}
    for area in read_json(f"{folder}/ALL.json")["Contests"]:
        name = str(area["A"]).strip()
        if name == "-1":
            continue
        for key, votes in zip(area["C"], area["V"]):
            c = contests[str(key)]
            names = [re.sub(rf"^({'|'.join(CODES)}|NON|NM[A-Z])\s+", "", str(x).strip().replace("\u2019", "'")) for x in c["CH"]]   # Somerset: "O’Toole"
            names = [x if _same_first(x, who.get(name_key(x))) else "" for x in names]   # a written-in "Phil Murphy" is not Justin Murphy
            races = [who[name_key(x)][0] for x in names if name_key(x) in who]
            if len(races) < 2 or races[0] != races[1]:   # the ballot's candidates come first; Burlington then lists every
                continue                                 # written-in name, some of them candidates for another office
            for x, v in zip(names, votes):
                if name_key(x) in who and who[name_key(x)][0] == races[0] and str(v) != "protected":   # a count withheld for ballot secrecy
                    yield name, races[0], who[name_key(x)][1], int(v)


def districts(root, who):
    """(county, district, race, candidate, votes). `who`: surname key → (race, certified name)."""
    for folder in sorted(glob.glob(str(Path(root) / "[!_]*"))):
        county = folder.rsplit("/", 1)[1].replace("_", " ")
        if Path(folder, "ALL.json").exists():
            got = _clarity(folder, who)
        elif pdf := next(iter(glob.glob(f"{folder}/*.pdf")), None):
            reader = {"Hunterdon": _custom_table, "Warren": _custom_table, "Camden": _district_table, "Sussex": _precinct_report, "Salem": _district_canvass, "Bergen": _district_canvass}.get(county)
            if not reader:
                continue
            got = reader(pdf, who)
        else:
            continue
        for name, race, cand, v in got:
            yield county, name, race, cand, v
