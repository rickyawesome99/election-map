"""Michigan 2026 precinct results from the county clerks' own postings (the Department of State posts no precinct
file for this election): raw/direct/MI/precincts/{County}/, the reader chosen by the file's name.

  export.json   the county's results site on app.enhancedvoting.com (formerly electionreporting.com): a list of
                precincts under each choice; absentee and early votes are groups inside the precinct.
  ALL.json ...  a county site on the Clarity host (fetch_clarity_precincts.py MI), read by clarity_local.
  precinct-results.pdf   the "Precinct Results" report (Muskegon, Hillsdale, Montcalm, Clinton): a block per
                precinct, a line per choice with a count per way of voting and the total last (the reader of
                Montgomery County, Texas). A precinct printed once per ballot style ("... Precinct 1 - A") is added up.
  precinct-report.pdf    Bay's "Precinct Results Report": the same block per precinct, the total first.
  sovc.docx              the statement of votes cast saved as a Word file (Crawford, Luce): tables inside tables.
  canvass.html           Iron's "Michigan Canvass Report": a table per precinct and contest, the total first.
  matrix.pdf             Benzie's own table: a row per choice, a column per precinct and way of voting.
  precinct-canvass.xlsx  Wayne's "Precinct Canvass" workbook (Detroit included): a sheet per one or two contests, a row
                per precinct and way of voting; the "Total" rows are read.
  results-per-precinct.pdf   "Results per Precinct" printed from the county's results page (Allegan, Sanilac): a
                table per contest, a row per precinct, names and headings wrapped over several lines.
  canvass.pdf            Livingston's "Statement of Votes Cast Report": a table per contest and page, the choices
                printed on their side above the columns, a precinct's name wrapped around its line of numbers.
  custom-table.pdf       Mason's "Custom Table Report": a page per contest, a row per precinct, the headings one
                word a line in column order.
  detail.xml             Roscommon's results export (the Clarity "detail" layout): contest, choice, way of voting, precinct.
  canvassreport*.html    Washtenaw's own report, a page per contest: a row per precinct, a column per choice.
  contest_*.csv          Marquette's election archive, a file per contest: a row per precinct, a column per choice.

  sovc-scan.pdf          a statement of votes that is a scanned image (Tuscola, Dickinson, Schoolcraft, Ontonagon,
                Mackinac, Mecosta, Montmorency, Keweenaw, Lapeer; Ogemaw's is sovc-scan-unofficial.pdf). Not read here: the
                figures are read from the image by scripts/results_2026/scan/ (see its README) and kept in
                data-entry/results_2026_scan_reads/MI/{County}.csv, a line only where its precincts add up to
                the state's certified county figure and a contest only when every line of it does.

precincts(root) yields (county, precinct, contest title, candidate as printed, votes). The adapter (mi_sos) keeps
the contests the state certifies and checks nothing here: the county's sums are compared with the state's county
file by the 2026 results build's coverage and by the precinct builder."""
import csv
import html
import json
import re
import zipfile
from pathlib import Path

import clarity_local
import tx_precincts


# Marquette's files carry no title: the archive's contest ids (electionarchive.mqtco.org, 2026-11-03).
MARQUETTE = {"contest_3788": "Governor", "contest_3791": "United States Senator", "contest_3792": "Representative in Congress 1st District",
             "contest_3793": "State Senator 38th District", "contest_3794": "Representative in State Legislature 109th District"}


# Grand Traverse's site cuts its titles short: the county lies in one congressional and one State Senate district.
SHORT = {("Roscommon", "REPRESENTATIVE IN STATE LEGISLATURE State Representative"): "Representative in State Legislature 105th District",
         ("Grand Traverse", "Representative in Congress"): "Representative in Congress 1st District", ("Grand Traverse", "State Senator"): "State Senator 37th District"}


def _enhanced_voting(path):
    for item in json.loads(Path(path).read_text())["results"]["ballotItems"]:
        for option in item["ballotOptions"]:
            for p in option.get("precinctResults") or []:
                if re.search(r"\((?!Out of County)[A-Z][A-Za-z. ]+?(?: County)?\)\s*$", p["name"]):   # another county's precinct, listed for a district the two share
                    continue
                yield p["name"].strip(), item["name"].strip(), (option["name"] or "").strip(), int(p["voteCount"] or 0)


_GROUPS = {"Election Day", "AV Counting Boards", "Early Voting", "Total", "Absentee", "Election Day Voting", "Absentee Voting"}


def _sovc(path, county):
    """The "Statement of Votes Cast" most clerks post (Alpena, Baraga, Cheboygan ...), read by word position
    (pdftotext -bbox). A contest's first page holds its title ("Governor and Lieutenant Governor (Vote for 1)"), the
    choices' names turned on their side over their columns, and a row per precinct: the precinct with its turnout at
    the left, its name again, then a centred figure per choice. A name too long for its cell runs over two or three
    lines around the row's figures. Rows may run on to a following page, which has the names of the precincts and
    no title; the pages that carry on a wide contest (write-in columns) have neither and are not read. The choices
    are the words over the columns cut at the widest gaps, one group per column of the county's total row. Rows of
    another county's precinct ("(Presque Isle County)") and total rows are left out."""
    import il_precincts
    pages = {}
    for page, y, x0, x1, w in il_precincts._words(path):
        pages.setdefault(page, []).append((y, x0, x1, w))
    num = lambda w: re.fullmatch(r"[\d,]+", w) is not None   # noqa: E731
    text = lambda l: " ".join(w for _, _, w, _ in l[1])   # noqa: E731
    contests, cur = [], None
    for k, page in enumerate(sorted(pages)):
        lines = []
        for y, x0, x1, w in sorted(pages[page]):
            if lines and y - lines[-1][0] <= 3:
                lines[-1][1].append((x0, x1, w, y + 1000 * k))
            else:
                lines.append([y, [(x0, x1, w, y + 1000 * k)]])
        for l in lines:
            l[0] += 1000 * k
            l[1].sort()
        ti = next((i for i, l in enumerate(lines) if re.search(r"\(Vote for \d+\)", text(l))), None)
        only = sorted((y, i, x0) for i, l in enumerate(lines) if ti is not None and i > ti for x0, _, w, y in l[1] if w == "Precinct")[:2]
        only = [(i, x0) for _, i, x0 in only] if len(only) == 2 and only[1][0] - only[0][0] <= 8 and abs(only[1][2] - only[0][2]) > 100 else []   # the heading of the two name columns
        hi = max(i for i, _ in only) if only else None
        if ti is not None and hi is not None:
            title = re.sub(r"\s*\(Vote for \d+\).*$", "", text(lines[ti]))
            if cur and cur["title"] == title and not cur.get("closed"):   # Calhoun repeats the heading on each page of a contest
                cur["rows"] += lines[hi + 1:]
            else:
                cur = {"title": title, "label_x": max(x0 for _, x0 in only), "heads": lines[ti + 1:], "rows": lines[hi + 1:], "page": page}
                contests.append(cur)
            cur["closed"] = any(re.search(r"County - Total", text(l)) for l in lines)
        elif ti is not None:
            cur = None
        elif cur and any(abs(x0 - cur["label_x"]) < 2 and not num(w) for l in lines for x0, _, w, _ in l[1]):
            cur["rows"] += lines
    for c in contests:
        title, label_x, lines = c["title"], c["label_x"], c["rows"]
        total = next((l for l in lines if any(w in ("-", "Michigan") for _, _, w, _ in l[1]) and sum(num(w) for x0, _, w, _ in l[1] if x0 > label_x) >= 1), None)   # "Calhoun County Michigan - Total", at times on two lines
        if total is None:
            raise ValueError(f"{path}: page {c['page']}: {title}: no total row")
        centres = [(x0 + x1) / 2 for x0, x1, w, _ in total[1] if x0 > label_x and num(w)]
        rows = []
        for y, ws in lines:
            got = [next(((x0, w) for x0, x1, w, _ in ws if x0 > label_x and num(w) and abs((x0 + x1) / 2 - cx) <= 9), None) for cx in centres]
            if all(g is not None for g in got):
                rows.append((y, [w for _, w in got], got[0][0]))
        limit = min(r[2] for r in rows) - 3
        legend = lambda l: min([x0 for x0, _, w, _ in l[1] if w == "****"] or [1e9]) if any(w == "Insufficient" for _, _, w, _ in l[1]) else 1e9   # noqa: E731  "**** - Insufficient Turnout to Protect Voter Privacy", beside the title
        heads = sorted((x0, -y, w) for l in c["heads"] if l[0] < rows[0][0] - 10 for x0, x1, w, y in l[1] if x0 > limit - 30 and x0 < legend(l) and w not in ("Precinct", "County"))
        xs = sorted({round(x0) for x0, _, _ in heads})
        gaps = sorted(sorted(range(1, len(xs)), key=lambda i: xs[i] - xs[i - 1], reverse=True)[:len(centres) - 1])
        if len(gaps) != len(centres) - 1:
            raise ValueError(f"{path}: page {c['page']}: {title}: {len(xs)} heading lines for {len(centres)} columns")
        bounds = [xs[i] - 0.5 for i in gaps] + [1e9]
        names = [" ".join(w for x0, _, w in heads if (bounds[k - 1] if k else -1) < round(x0) < bounds[k]) for k in range(len(centres))]
        labels = sorted((y, x0, w) for l in lines for x0, x1, w, y in l[1] if x0 >= label_x - 3 and x1 < limit)
        own = [" ".join(w for ly, _, w in labels if abs(ly - y) <= 3) for y, _, _ in rows]
        by_line = {}
        for ly, _, w in labels:
            key = next((k for k in by_line if abs(k - ly) <= 3), ly)
            by_line.setdefault(key, []).append(w)
        # not part of a name: a page's column heading, and the way of voting of a row that lacks a figure
        drop = {k for k, ws in by_line.items() if " ".join(ws) in ("Precinct", "County") and k % 1000 < 160 or " ".join(ws) in _GROUPS and all(abs(k - r[0]) > 3 for r in rows)}
        labels = [(ly, x0, w) for ly, x0, w in labels if not any(abs(ly - k) <= 3 for k in drop)]
        out = []
        if any(o in _GROUPS for o in own):   # a row per way of voting under the precinct's name: the "Total" row is read
            since = -1e9
            for (y, got, _), o in zip(rows, own):
                if o == "Total":
                    ys = [r[0] for r in rows]
                    out.append((" ".join(w for ly, _, w in labels if since + 3 < ly < y - 3 and all(abs(ly - ry) > 3 for ry in ys)), got))
                    since = y
        elif all(own):   # a long name runs on under its row
            for i, (y, got, _) in enumerate(rows):
                end = min(rows[i + 1][0] if i + 1 < len(rows) else 1e9, y + 40)
                out.append((" ".join(w for ly, _, w in labels if y - 3 <= ly < end - 3), got))
        else:            # a long name is centred on its row
            for i, (y, got, _) in enumerate(rows):
                down = min((rows[i + 1][0] - y) / 2 if i + 1 < len(rows) else 18, 18)
                up = (y - rows[i - 1][0]) / 2 if i and y - rows[i - 1][0] < 36 else down   # a heading ("Alpena County Michigan") stands over a group's first row
                out.append((" ".join(w for ly, _, w in labels if y - up < ly <= y + down), got))
        for label, got in out:
            label = re.sub(r"\s+", " ", label).strip()
            label = re.sub(r"(?<=\S)\s+[A-Z][\w.]*(?: [A-Z][\w.]*)? County Michigan\b.*$", "", label)   # the county's total row follows, its name over its figures
            if re.search(r"County Michigan -$", label):   # a total row whose "Total" stands on the next line
                continue
            if not re.search(r"- Total\b", label):
                label = re.sub(r"^[A-Z][\w.]*(?: [A-Z][\w.]*)? County Michigan\s+(?=\S)", "", label)   # the heading over a county's first precinct
            if "Cumulative" in label or re.search(r"- Total\b|^Total$", label) or not label:
                continue
            if re.search(r"\((?!%s)[A-Z][\w. ]* County\)" % re.escape(county), label):
                continue
            label = re.sub(r"\s*\(%s County\)" % re.escape(county), "", label)
            for n, v in zip(names, got):
                if not re.search(r"Total Votes|Unresolved|Write[- ]In", n):
                    yield label, title, re.sub(r"^.*Voter Privacy\s*", "", n), int(v.replace(",", ""))


def _washtenaw(folder):
    names = dict(re.findall(r"(canvassreport\d+\.html)'>([^<]*)<", (folder / "indexcanvassreport.html").read_text(encoding="latin-1")))
    cell = lambda c: re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", c))).strip()   # noqa: E731
    for path in sorted(folder.glob("canvassreport*.html")):
        head = None
        for row in re.findall(r"<tr[^>]*>(.*?)</tr>", path.read_text(encoding="utf-8"), re.S | re.I):
            cells = [cell(c) for c in re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", row, re.S | re.I)]
            if cells and cells[0] == "PRECINCT NAME":
                head = cells[1:]
            elif head and cells and cells[0] and cells[0] != "Totals":
                for name, v in zip(head, cells[1:]):
                    yield cells[0], html.unescape(names[path.name]), name, int(v.replace(",", "") or 0)


def _marquette(path):
    rows = list(csv.reader(open(path, newline="", encoding="utf-8-sig")))
    head = [h.split("\n")[0].strip() for h in rows[0]]
    for r in rows[1:]:
        if r and r[0].strip() and not r[0].strip().lower().startswith("total"):
            for name, v in zip(head[1:], r[1:]):
                if v.strip().replace(",", "").isdigit():
                    yield r[0].strip(), name, int(v.replace(",", ""))


def _summary_pdf(path):
    """Bay: "Precinct Results Report". The precinct's name stands above "Statistics", a contest's title above
    "Vote For n", and a choice is a party code, the name, and the total first."""
    lines = tx_precincts._text(path).splitlines()
    pct = contest = None
    for i, ln in enumerate(lines):
        t = ln.strip()
        if t.startswith("Statistics"):
            pct, contest = [x.strip() for x in lines[max(0, i - 4):i] if x.strip() and not x.strip().startswith("TOTAL")][-1], None
        elif re.match(r"Vote For \d+", t):
            contest = next(x.strip() for x in reversed(lines[max(0, i - 3):i]) if x.strip())
        elif contest and pct:
            m = re.match(r"[A-Z]{2,3}\s+(.+?)\s{2,}([\d,]+)(\s|$)", t)
            if m:
                yield pct, contest, m[1], int(m[2].replace(",", ""))


def _sovc_docx(path, county):
    """Crawford, Luce: the statement saved as a Word file. Each contest is a title "(Vote for n)", then tables that
    begin with a cell "Precinct": the choices' names, a row "County", and a row per precinct. Where the rows are
    split by way of voting the precinct's name is a row of its own and its "Total" row is read."""
    x = zipfile.ZipFile(path).read("word/document.xml").decode()
    cell = lambda tc: re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", tc.replace("</w:p>", " "))).strip()   # noqa: E731
    title, names, pct, data = None, [], None, False
    for tr in re.findall(r"<w:tr[ >](?:(?!<w:tr[ >]).)*?</w:tr>", x, re.S):
        r = [c for c in (cell(tc) for tc in re.findall(r"<w:tc>(?:(?!<w:tc>).)*?</w:tc>", tr, re.S)) if c]
        if not r:
            continue
        m = re.match(r"(.*?)\s*\(Vote for\s+\d+\)", r[0])
        if m:
            title, names, pct, data = m[1], [], None, False
        elif title is None:
            continue
        elif r == ["Precinct"]:
            names, data = [], False
        elif r[0] == "County":
            data = True
        elif not data:
            names += r
        else:
            nums = [c for c in r[1:] if re.fullmatch(r"[\d,*]+", c)]
            if not nums:
                pct = r[0]
                continue
            label = pct if r[0] == "Total" else None if r[0] in ("Election Day", "Early Voting", "Absentee", "Absentee Voting") else r[0]
            if not label or re.search(r"Total|Cumulative|\(\w[\w .]* County\)", label) or label.startswith(county + " County"):
                continue
            for n, v in zip(names, nums):
                if not re.match(r"(?i)total votes|unresolved|write-?in|times cast|registered", n) and v.strip("*"):
                    yield label, title, re.sub(r"\s*\([A-Z]{1,3}\)$", "", n), int(v.replace(",", ""))


def _group_html(path):
    """Iron: "Michigan Canvass Report", a table per precinct and contest headed "Title - Vote not more than: n |
    Precinct: X", a row per choice with the total first."""
    x = open(path, errors="replace").read()
    title = pct = None
    for tr in re.findall(r"<tr\b.*?</tr>", x, re.S | re.I):
        r = [re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", c))).strip() for c in re.findall(r"<t[dh]\b.*?</t[dh]>", tr, re.S | re.I)]
        t = " | ".join(r)
        m = re.search(r"(.*?)\s*-\s*Vote not more than:\s*\d+.*?Precinct: ([^|]*)", t)
        if m:
            title, pct = m[1].strip(" |"), m[2].strip()
        elif t.startswith("PRECINCT:"):
            title = None
        elif title and len(r) >= 2 and r[0] and re.fullmatch(r"[\d,]+", r[1]):
            yield pct, title, r[0], int(r[1].replace(",", ""))


def _matrix(path):
    """Benzie: a row per choice and a column per precinct and way of voting ("Almira", "Almira - AVCB", "Almira EV"),
    the headings turned on their side on the first page. A precinct's columns are added up; an early-voting site
    shared by several townships ("Lake/Platte EV") stays a line of its own. Titles are the lines above "Vote for"."""
    import il_precincts
    pages = {}
    for page, y, x0, x1, w in il_precincts._words(path):
        pages.setdefault(page, []).append((y, x0, x1, w))
    first = sorted(pages[min(pages)])
    top = next(y for y, _, _, w in first if w == "Poll")
    ends = sorted(x1 for y, x0, x1, w in first if abs(y - top) <= 4 and x0 > 190 and re.fullmatch(r"[\d,]+", w))   # the columns, right-aligned
    heads = {}
    for y, x0, x1, w in first:
        if 30 < y < top - 5 and x0 > 190:
            k = min(range(len(ends)), key=lambda k: abs(ends[k] - x1 - 3))
            if abs(ends[k] - x1 - 3) < 8 and k < len(ends) - 1:   # the last column is the county's total
                heads.setdefault(k, []).append((y, w))
    cols = {}
    for k, ws in heads.items():
        name = " ".join(w for _, w in sorted(ws))
        if name:
            base = re.sub(r"\s*(- )?(AVCB|EV)$", "", name)
            cols[k] = name if "/" in name else f"{base}, Precinct 1" if base.startswith("City of") else f"{base} Township, Precinct 1"
    title, held = None, []
    for page in sorted(pages):
        lines = []
        for y, x0, x1, w in sorted(pages[page]):
            if lines and y - lines[-1][0] <= 3:
                lines[-1][1].append((x0, x1, w))
            else:
                lines.append([y, [(x0, x1, w)]])
        for y, ws in lines:
            if page == min(pages) and y < top + 5:
                continue
            ws.sort()
            left = " ".join(w for x0, _, w in ws if x0 < 190)
            nums = [(x1, w) for x0, x1, w in ws if x0 >= 190 and re.fullmatch(r"[\d,]+", w)]
            m = re.search(r"(.*?)\s*-?\s*Vote for\b", left)
            if m:
                title, held = " ".join(held + [m[1]]).strip(), []
            elif not nums:
                held = (held + [left]) if left and not left.isupper() else []
            elif title:
                held = []
                name = re.sub(r"\s*-\s*[A-Z]{1,3}$", "", left).split(" / ")[0].strip()
                for x1, w in nums:
                    k = min(range(len(ends)), key=lambda k: abs(ends[k] - x1))
                    if k in cols and abs(ends[k] - x1) < 9:
                        yield cols[k], title, name, int(w.replace(",", ""))


# A county's own misspelling of a name on the state's list.
SPELLING = {("Benzie", "Abdul El-Sayad"): "Abdul El-Sayed"}


def _canvass_book(path):
    """Wayne: "Precinct Canvass". A sheet's title row is "1 Governor and Lieutenant Governor     2 Secretary of
    State"; the row under it gives each column its contest's number, the next the choices ("DEM - Jocelyn Benson /
    Winnie Brinks"). Rows are (precinct, way of voting, ...): the precinct's "Total" row is read."""
    import openpyxl
    book = openpyxl.load_workbook(path, read_only=True)
    for sheet in book.worksheets:
        titles, owner, names = None, None, None
        for r in sheet.iter_rows(values_only=True):
            r = ["" if c is None else str(c).strip() for c in r]
            if names is None:
                if titles is None:
                    lead = next((c for c in r if re.match(r"1 \S", c)), None)
                    if lead:
                        titles = {int(m[1]): m[2].strip() for m in re.finditer(r"(\d+) (.+?)(?=\s{3,}\d+ |$)", lead)}
                elif owner is None:
                    owner = r
                else:
                    names = r
                continue
            if len(r) < 2 or r[1] != "Total" or not r[0]:
                continue
            for k, v in enumerate(r):
                if k >= 5 and k < len(names) and names[k] and k < len(owner) and owner[k].isdigit() and re.fullmatch(r"[\d,]+", v):
                    if not re.match(r"(?i)write-?ins?$|total votes$", names[k]):
                        yield r[0], titles[int(owner[k])], re.sub(r"^[A-Z]{2,3} - ", "", names[k]).split(" / ")[0], int(v.replace(",", ""))


def _per_precinct(path):
    """Allegan, Sanilac: "Results per Precinct". Each contest is its title "(Vote for n)", a heading block that begins
    at the word "Precinct", a row per precinct and a "Total" row. A row's numbers stand on one line and its name
    wraps above and below it; headings wrap too. The "Total" row gives the number of columns and their right
    edges; a heading word belongs to the first column whose right edge is not left of the word's start."""
    import il_precincts
    pages = {}
    for page, y, x0, x1, w in il_precincts._words(path):
        pages.setdefault(page, []).append((y, x0, x1, w))
    lines = []
    for k, page in enumerate(sorted(pages)):
        for y, x0, x1, w in sorted(pages[page]):
            if lines and y + 10000 * k - lines[-1][0] <= 3:
                lines[-1][1].append((x0, x1, w))
            else:
                lines.append([y + 10000 * k, [(x0, x1, w)]])
    for l in lines:
        l[1].sort()
    lines = [l for l in lines if not re.search(r"file:///|\d+/\d+/\d+, \d+:\d+ [AP]M", " ".join(w for _, _, w in l[1]))]   # the browser's page header and footer
    num = lambda w: re.fullmatch(r"[\d,]+", w) is not None   # noqa: E731
    starts = [i for i, l in enumerate(lines) if re.search(r"\(Vote for \d+\)", " ".join(w for _, _, w in l[1]))]
    for a, b in zip(starts, starts[1:] + [len(lines)]):
        title = re.sub(r"\s*\(Vote for \d+\).*$", "", " ".join(w for _, _, w in lines[a][1]))
        block = lines[a + 1:b]
        ti = next((i for i, l in enumerate(block) if l[1][0][2] == "Total" and len(l[1]) > 1 and all(num(w) for _, _, w in l[1][1:])), None)
        pi = next((i for i, l in enumerate(block) if l[1][0][2] == "Precinct"), None)
        if ti is None or pi is None or pi > ti:
            continue
        right = [x1 for _, x1, _ in block[ti][1][1:]]
        left = block[pi][1][0][0]
        hi = pi
        while hi + 1 < ti and block[hi + 1][1][0][0] > left + 5:   # heading lines below "Precinct" start to its right
            hi += 1
        heads = [[] for _ in right]
        for y, ws in block[:hi + 1]:
            for x0, x1, w in ws:
                k = next((k for k, r in enumerate(right) if r >= x0 - 1), None)
                if k is not None and not (w == "Precinct" and x0 < left + 5):
                    heads[k].append((y, x0, w))
        names = [re.sub(r"\s*-\s*[A-Z]{1,3}$", "", " ".join(w for _, _, w in sorted(h))).split("/")[0].strip() for h in heads]
        body = block[hi + 1:ti]
        rows = [(y, ws) for y, ws in body if len(ws) >= len(right) and all(num(w) for _, _, w in ws[-len(right):])]
        labels = {y: [] for y, _ in rows}
        for y, ws in body:
            mine = [(y, x0, w) for x0, _, w in (ws[:-len(right)] if y in labels else ws)]
            near = min(labels, key=lambda r: (abs(r - y), r)) if rows else None
            if mine and near is not None and abs(near - y) < 30:
                labels[near] += mine
        text = {y: " ".join(w for _, _, w in sorted(labels[y])) for y, _ in rows}
        for (ya, _), (yb, _) in zip(rows, rows[1:]):   # a name cut by a page break: its last word heads the next page
            m = re.match(r"(\d+[A-Z]{0,4}) (?=\S)", text[yb])
            if m and text[ya].endswith("Precinct"):
                text[ya], text[yb] = f"{text[ya]} {m[1]}", text[yb][m.end():]
        for y, ws in rows:
            pct = re.sub(r"(\d+)[A-Z]{2,4}$", r"\1", text[y])
            if len(pct) > 80:   # tables printed over one another (local contests)
                continue
            other = re.search(r"\s*\([A-Z][A-Za-z .]+\)$", pct)   # "(Kalamazoo)": another county's part of a shared district, zeros here; "City of Holland, Ward 4, Precinct 7 (Ottawa)" is Allegan's part of the city
            if other and not any(int(v.replace(",", "")) for _, _, v in ws[-len(right):]):
                continue
            pct = pct[:other.start()] if other else pct
            for n, (_, _, v) in zip(names, ws[-len(right):]):
                if n and not re.match(r"(?i)write-?in", n):
                    yield pct, title, n, int(v.replace(",", ""))


def _side_canvass(path):
    """Livingston: a page is one contest ("Title - Vote for not more than n"), the choices printed on their side
    above the word "Precinct", then a line of numbers per precinct with the name wrapped above and below it. The
    numbers are right-aligned: a heading belongs to the first column whose right edge is not left of the heading's
    start, and a ticket's first line (the lower left one) is the candidate."""
    import il_precincts
    pages = {}
    for page, y, x0, x1, w in il_precincts._words(path):
        pages.setdefault(page, []).append((y, x0, x1, w))
    num = lambda w: re.fullmatch(r"[\d,]+", w) is not None   # noqa: E731
    for page in sorted(pages):
        lines = []
        for y, x0, x1, w in sorted(pages[page]):
            if lines and y - lines[-1][0] <= 3:
                lines[-1][1].append((x0, x1, w))
            else:
                lines.append([y, [(x0, x1, w)]])
        for l in lines:
            l[1].sort()
        ti = next((i for i, l in enumerate(lines) if re.search(r" - Vote for ", " ".join(w for _, _, w in l[1]))), None)
        pi = next((i for i, l in enumerate(lines) if ti is not None and i > ti and [w for _, _, w in l[1]] == ["Precinct"]), None)
        if pi is None:
            continue
        title = re.sub(r"\s+-\s+Vote for .*$", "", " ".join(w for _, _, w in lines[ti][1]))
        heads = [(x0, -y, w) for y, ws in lines[ti + 1:pi] for x0, _, w in ws]
        if not heads:
            continue
        limit = min(x0 for x0, _, _ in heads) - 3
        rows = [(y, [(x1, w) for x0, x1, w in ws if x0 > limit]) for y, ws in lines[pi + 1:] if sum(num(w) for x0, _, w in ws if x0 > limit) >= 2]
        if not rows:
            continue
        right = [x1 for x1, w in rows[0][1] if num(w)]
        names = []
        for k, r in enumerate(right):
            mine = sorted(h for h in heads if h[0] - 1 <= r and (k == 0 or h[0] - 1 > right[k - 1]))
            names.append(re.sub(r",\s*[A-Z]{2,3}$|\s*\(W\)$", "", " ".join(w for x0, _, w in mine if x0 - mine[0][0] < 3)))
        labels = {y: [] for y, _ in rows}
        for y, ws in lines[pi + 1:]:
            near = min(labels, key=lambda r: (abs(r - y), r))
            if abs(near - y) < 12:
                labels[near] += [(y, x0, w) for x0, _, w in ws if x0 <= limit]
        for y, vals in rows:
            pct = " ".join(w for _, _, w in sorted(labels[y]))
            if not pct or re.match(r"(?i)totals?\b|cumulative", pct):
                continue
            for n, (x1, v) in zip(names, vals):
                if n and num(v) and not re.match(r"(?i)cast votes|undervotes|overvotes|unresolved|.*ballots cast|registered|turnout", n):
                    yield pct, title, n, int(v.replace(",", ""))


def _custom_table(path):
    """Mason: "Custom Table Report" read in raw order. A page is a title, "VOTE FOR n", the headings one word a line
    (a party code opens each choice: "Dem / Jocelyn / Benson / Rep / ..."; "Write-in" or "Totals" ends them), then a
    line per precinct with one number per column."""
    import subprocess
    text = subprocess.run(["pdftotext", "-raw", str(path), "-"], capture_output=True, text=True, check=True).stdout
    code = r"(?i)(dem|rep|lib|ust|grn|wcp|wc|nlp|nl|npa|np|non)$"
    for page in text.split("\f"):
        lines = [x.strip() for x in page.split("\n") if x.strip()]
        at = next((i for i, x in enumerate(lines) if re.fullmatch(r"(?i)vote for \d+", x)), None)
        if at is None:
            continue
        title, names = lines[at - 1], []
        for k in range(at + 1, len(lines)):
            x = lines[k]
            if re.match(r"(?i)write-?in|totals?$", x) or re.search(r"\d$", x) and re.search(r"(\s[\d,]+){3,}$", x):
                break
            if re.match(code, x):
                names.append("")
            elif names:
                names[-1] = f"{names[-1]} {x}".strip()
        names = [n.replace("- ", "-") for n in names]
        body = lines[k:]
        for i, x in enumerate(body):
            m = re.fullmatch(r"(.*?\bPrec \d+)((?:\s+[\d,]+){%d,})" % max(len(names), 1), x)
            if not m:   # "Pere Marquette Charter 617 ...": the rest of a long name ("Township, Prec 1") is not in the text
                m2 = re.fullmatch(r"(.*? Charter)((?:\s+[\d,]+){%d,})" % max(len(names), 1), x)
                if m2:
                    m = [None, f"{m2[1]} Township, Prec 1", m2[2]]
            if m and names:
                for n, v in zip(names, m[2].split()):
                    yield m[1], title, n, int(v.replace(",", ""))


def _detail_xml(path):
    import xml.etree.ElementTree as ET
    for contest in ET.parse(path).getroot().findall("Contest"):
        title = re.sub(r"\s+", " ", contest.get("text") or "").strip()
        for ch in contest.findall("Choice"):
            per = {}
            for vt in ch.findall("VoteType"):
                for p in vt.findall("Precinct"):
                    per[p.get("name").strip()] = per.get(p.get("name").strip(), 0) + int(p.get("votes") or 0)
            name = re.sub(r"^[A-Z]{2,3} (?=[A-Z][a-z])", "", re.sub(r"\s+", " ", ch.get("text") or "").strip())   # "DEM Jocelyn Benson"
            for pct, v in per.items():   # "AUSABLE TWP 1"
                yield re.sub(r"^(.*) TWP (\d+)$", lambda m: f"{m[1].title()} Township, Precinct {m[2]}", pct), title, name, v


SCAN_READS = Path(__file__).resolve().parents[2] / "data-entry" / "results_2026_scan_reads" / "MI"


def precincts(root):
    for county, pct, contest, cand, v in _precincts(root):
        yield county, pct, contest, SPELLING.get((county, cand), cand), v


def _precincts(root):
    for folder in sorted(Path(root).glob("[!_]*")):
        county = folder.name.replace("_", " ").replace("St ", "St. ")
        for path in sorted(folder.glob("export.json")):
            for pct, contest, cand, v in _enhanced_voting(path):
                yield county, pct, contest, cand, v
        if (folder / "ALL.json").exists() and (folder / "summary.json").exists():
            for pct, contest, cand, v in clarity_local.areas(folder):
                yield county, pct, SHORT.get((county, contest), contest), cand, v
        for path in sorted(folder.glob("sovc.pdf")):
            for pct, contest, cand, v in _sovc(path, county):
                yield county, pct, contest, cand, v
        for path in sorted(folder.glob("precinct-results.pdf")):
            for pct, contest, cand, v in tx_precincts._precinct_report(path):
                yield county, re.sub(r"\s+-\s+[A-Z]\d*$", "", pct), re.sub(r"(?i)\s*-\s*\(?Vote for .*$", "", contest), cand.lstrip("("), v
        for path in sorted(folder.glob("precinct-report.pdf")):
            for pct, contest, cand, v in _summary_pdf(path):
                yield county, pct, contest, cand, v
        for path in sorted(folder.glob("sovc.docx")):
            for pct, contest, cand, v in _sovc_docx(path, county):
                yield county, pct, contest, cand, v
        for path in sorted(folder.glob("canvass.html")):
            for pct, contest, cand, v in _group_html(path):
                yield county, pct, contest, cand, v
        for path in sorted(folder.glob("precinct-canvass.xlsx")):
            for pct, contest, cand, v in _canvass_book(path):
                yield county, pct, contest, cand, v
        for path in sorted(folder.glob("results-per-precinct.pdf")):
            for pct, contest, cand, v in _per_precinct(path):
                yield county, pct, contest, cand, v
        for path in sorted(folder.glob("canvass.pdf")):
            for pct, contest, cand, v in _side_canvass(path):
                yield county, pct, contest, cand, v
        for path in sorted(folder.glob("custom-table.pdf")):
            for pct, contest, cand, v in _custom_table(path):
                yield county, pct, contest, cand, v
        for path in sorted(folder.glob("detail.xml")):
            for pct, contest, cand, v in _detail_xml(path):
                yield county, pct, SHORT.get((county, contest), contest), cand, v
        for path in sorted(folder.glob("matrix.pdf")):
            for pct, contest, cand, v in _matrix(path):
                yield county, pct, contest, cand, v
        if (folder / "indexcanvassreport.html").exists():
            for pct, contest, cand, v in _washtenaw(folder):
                yield county, pct, contest, cand, v
        for path in sorted(folder.glob("contest_*.csv")):
            for pct, cand, v in _marquette(path):
                yield county, pct, MARQUETTE[path.stem], cand, v
    for path in sorted(SCAN_READS.glob("*.csv")):   # a county whose statement is a scanned image
        with open(path, newline="") as f:
            for r in csv.DictReader(f):
                yield path.stem.replace("_", " "), r["precinct"], r["contest"], r["candidate"], int(r["votes"])
