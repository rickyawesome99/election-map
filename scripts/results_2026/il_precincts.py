"""Illinois: precinct results from the election authorities' own files (the State Board's precinct files for
the general election come later). Files under raw/direct/IL/precincts/{Authority}/:

  Lake, McHenry, Madison, Sangamon   ALL.json + summary.json (fetch_clarity_precincts.py), read by clarity_local.areas
  St. Clair                          canvass.pdf (pdftotext -layout): the county clerk's precincts and East St. Louis's
  Chicago                            *.xls, the Board of Election Commissioners' spreadsheet per contest (downloaded by
                                     hand, 2026-12-27; the site refuses scripts): a block per ward, a row per precinct.
                                     A workbook names no contest, only its candidates: the title is "CHICAGO: a | b" and
                                     the adapter finds the contest those candidates ran in
  Tazewell, Vermilion                sovc.pdf, the county clerk's "Statement of Votes Cast" (read by word position)
  Champaign                          precinct.txt, the county clerk's "PREC REPORT-GROUP DETAIL"
  Peoria                             precinct-results.pdf, the election commission's "Precinct Results"
  DuPage, Will, Kankakee, McLean and the city of Bloomington, Winnebago and the city of Rockford: as Lake
  DeKalb, Henry, Clinton, Franklin, Marion, Pike, Randolph, Wayne: precinct-detail.csv (platinumelectionresults.com)
  Williamson                         export.json (app.enhancedvoting.com); Effingham: index.html (livevoterturnout.com)
  Grundy                             canvass-report.pdf, "Canvass Results Report"; Macoupin: as Lake
  Danville                           precinct.pdf, the Danville Election Commission's report (Vermilion County's other authority)
  LaSalle                            precinct-summary-report.pdf, the county clerk's "Precinct Summary Report"
  Kane                               {code}.html, the county clerk's results site, a page per precinct (fetch_kane.py)
  Cook_Suburban                      contest_{n}.html, the County Clerk's results site (fetch_cook_suburban.py): a table of
                                     precincts per township and contest. A precinct is written as the map does: township id and
                                     number, "7000001" (Barrington 1). Write-in votes are not in the online results.
Chicago and suburban Cook are both Cook County.

`precincts(root)` yields (county, precinct as printed, contest title, candidate as printed, votes).
"""
import csv
import html
import json
import re
import subprocess
from pathlib import Path

import clarity_local
import tx_precincts


def _num(v):
    return int(str(v).replace(",", "").strip() or 0)


def _text(path):
    return subprocess.run(["pdftotext", "-layout", str(path), "-"], capture_output=True, text=True, check=True).stdout if str(path).endswith(".pdf") else open(path).read()


def _township_canvass(path):
    """St. Clair: a table per contest ("56TH LEGISLATIVE DISTRICT" over "FOR STATE SENATOR"), a row per precinct with
    registered voters, ballots cast and turnout before the choices' votes; a "... Township" row after each township's
    precincts, "ST. CLAIR COUNTY," after the county clerk's precincts and "Total" after East St. Louis's are sums.
    A countywide contest ends in a "Total" row, which is checked against the sum of its precinct rows; a district's table has none."""
    title, heads, sums, city = None, [], None, False
    lines = _text(path).replace("\f", "\n").splitlines()
    for at, l in enumerate(lines):
        if re.search(r"\(Vote for ", l):
            over, office = lines[at - 2].split("  ")[-1].strip(), lines[at - 1].split("  ")[-1].strip()
            if re.search(r"CONGRESSIONAL DISTRICT$", office):   # one page prints the district on both lines
                office = "FOR REPRESENTATIVE IN CONGRESS"
            title = f"{office} {over}" if office != over and re.search(r"DISTRICT", over) else office
            cols = []
            for k, h in enumerate(lines[at + 1:at + 4]):
                if not h.strip():
                    break
                for m in re.finditer(r"\S+(?: \S+)*", h):
                    if m.group() in ("REGISTERED", "BALLOTS", "TURNOUT", "VOTERS", "CAST"):
                        continue
                    near = [c for c in cols if c[0] - 8 <= m.start() < c[0] + len(c[1]) + 2]
                    if near and k:
                        near[-1][1] += " " + m.group()
                    else:
                        cols.append([m.start(), m.group()])
            heads, sums, city = [c[1] for c in sorted(cols)], [0] * len(cols), False
            continue
        m = re.match(r"(\S.*?)\s{2,}[\d,]+\s+[\d,]+\s+[\d.]+%\s+(.*)", l)
        if not m or sums is None:
            continue
        vals = [_num(x) for x in m[2].split()]
        if city and len(vals) < len(heads):   # East St. Louis prints no write-in column
            vals += [0] * (len(heads) - len(vals))
        if len(vals) != len(heads):
            raise ValueError(f"{path}: {title}: {l.strip()!r} has {len(vals)} figures for {heads}")
        if m[1] == "Total":
            if vals != sums:
                raise ValueError(f"{path}: {title}: rows {sums} against the total row {vals}")
            sums = None
        elif m[1] == "ST. CLAIR COUNTY,":
            city = True
        elif re.search(r"\d$", m[1]):   # a sum row carries no number ("Stookey Township", "Prairie Du Long", "City of E. St. Louis")
            for j, (h, v) in enumerate(zip(heads, vals)):
                sums[j] += v
                yield (re.sub(r"^Precinct", "East St. Louis", m[1]) if city else m[1]), title, h, v


def _words(path):
    """(page, y, x from, x to, word) of a PDF, from pdftotext -bbox."""
    out = subprocess.run(["pdftotext", "-bbox", str(path), "-"], capture_output=True, text=True, check=True).stdout
    page = 0
    for l in out.splitlines():
        if "<page " in l:
            page += 1
        m = re.search(r'<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="[\d.]+">(.*)</word>', l)
        if m:
            yield page, float(m[2]), float(m[1]), float(m[3]), html.unescape(m[4])


_MODES = {"Election Day", "Vote by Mail", "Early Voting", "Late VBM & Provisional"}


def _sovc(path):
    """Tazewell, Vermilion: a "Statement of Votes Cast". A page holds one contest (a wide one runs over several pages):
    its title, a heading of up to three lines per choice, and a row per precinct with registered voters, total votes and
    then votes and percent per choice; the choices' columns are equally wide, so a heading word's column is its distance
    from the first one. A heading may stand alone at the foot of a page, its rows on the next. Vermilion prints a
    precinct's name on a line of its own and a row per way of voting under it, which are added up. The rows under
    "Total" are the county's and are checked against the sum."""
    pages = {}
    for page, y, x0, x1, w in _words(path):
        pages.setdefault(page, []).append((y, x0, x1, w))
    sums, pct, title, heads, skip, names = {}, None, None, [], 0, None
    for page in sorted(pages):
        lines = []
        for y, x0, x1, w in sorted(pages[page]):
            if lines and y - lines[-1][0] <= 3:
                lines[-1][1].append((x0, x1, w))
            else:
                lines.append([y, [(x0, x1, w)]])
        for l in lines:
            l[1].sort()
        top = next((i for i, l in enumerate(lines) if " ".join(w for _, _, w in l[1]) == "FINAL RESULTS"), None)
        if top is None:   # the clerk's certificate
            continue
        at = next((i for i, l in enumerate(lines) if l[1][0][2] == "Voters"), None)
        if at is not None:
            first = at
            while first - 1 > top and lines[first][0] - lines[first - 1][0] <= 13:
                first -= 1
            title = " ".join(w for l in lines[top + 1:first] for _, _, w in l[1] if w != "Turnout")
            title = re.sub(r"^CONGRESSIONAL (\w+ DISTRICT) REPRESENTATIVE$", r"REPRESENTATIVE IN CONGRESS \1", re.sub(r"^STATE (?=GOVERNOR)", "", title)).replace("STATE SENATE", "STATE SENATOR")
            votes_word = [x for x in lines[at][1] if x[2] == "Votes"]
            skip = (4 if "Cast" in [w for _, _, w in lines[at][1]] else 0) + 2
            heads = [(l[0], x0, w) for l in lines[first:at + 1] for x0, _, w in l[1] if votes_word and x0 > votes_word[-1][1]]
            names = None
        for y, row in lines[(top if at is None else at) + 1:]:
            cut = next((i for i in range(1, len(row)) if row[i][0] - row[i - 1][1] > 8 and all(re.fullmatch(r"[\d,]+|[\d.]+%|-", w) for _, _, w in row[i:])), None)
            label = " ".join(w for _, _, w in (row if cut is None else row[:cut]))
            if cut is None:
                if label != "Jurisdiction Wide":
                    pct = label
                continue
            pairs = row[cut:][skip:]
            if len(pairs) % 2:
                raise ValueError(f"{path}: page {page}: {label}: {len(pairs)} figures")
            if names is None:
                left = min((x0 for _, x0, _ in heads), default=0)
                wide = pairs[2][1] - pairs[0][1] if len(pairs) > 2 else 1e9
                cols = [[] for _ in pairs[0::2]]
                for hy, hx, w in sorted(heads):
                    cols[min(int((hx - left + 2) // wide), len(cols) - 1)].append(w)
                names = []
                for c in cols:
                    n = " ".join(c)
                    n = n.split("(")[1] if n.startswith("(") else n   # "(JB Pritzker (Christian Mitchell (DEM)"
                    names.append(re.sub(r"\s*\([A-Z]{2,3}\)\s*", " ", n).strip())
            if len(names) != len(pairs) // 2:
                raise ValueError(f"{path}: page {page}: {label}: {len(pairs) // 2} choices for {names}")
            if label not in _MODES:
                pct = label
            for n, v in zip(names, pairs[0::2]):
                if label == "Total" and pct == "Total":
                    if sums.pop((title, n), 0) != _num(v[2]):
                        raise ValueError(f"{path}: {title}: {n}: rows do not add up to the total row {v[2]}")
                elif pct != "Total":
                    sums[title, n] = sums.get((title, n), 0) + _num(v[2])
                    yield pct, title, n, _num(v[2])


def _group_detail(path):
    """Champaign: a text report, a block per precinct ("0001 AYERS"), a contest's title over "(VOTE FOR)  1" and a
    line per choice, " DON TRACY (REP)  .  .  .     122    68.54 ...": the first figure is the total."""
    pct = title = None
    lines = (_text(path) if str(path).endswith(".pdf") else open(path, encoding="latin-1").read()).replace("\f", "\n").splitlines()
    if str(path).endswith(".pcl"):   # Calhoun posts the printer's own file: the text between its control codes
        lines = [re.sub(r"\x1b[^A-Z@]*[A-Z@]|[^\x20-\x7e]", "", l) for l in lines]
    if str(path).upper().endswith(".HTM"):   # Jersey: the same report ten columns in, inside <PRE>
        lines = [l[10:] if l.startswith(" " * 10) else l for l in lines]
    for i, l in enumerate(lines):
        m = re.match(r"(\d{4} \S.*?)\s*$", l)
        if m:
            pct, title = m[1], (title if m[1] == pct else None)   # a page that goes on with the same precinct repeats its name
        elif l.startswith("(VOTE FOR)"):
            title = lines[i - 1].strip()
        elif not l.strip():
            title = None
        elif title and pct:
            m = re.match(r" \(?(\S.*?)(?: \([A-Z]{3}\))?[ .]{3,}([\d,]+)(?:\s|$)", l)
            if m:
                yield pct, title, m[1], _num(m[2])


def _turnout_page(path):
    """Fayette: the county's results page (livevoterturnout.com), every precinct's contests as tables in one
    page: a heading "Precinct: Avena - Contest: U.S. SENATOR" and a row per choice with its total."""
    t = open(path, encoding="utf-8").read()
    parts = re.split(r'aria-label="Precinct: (.*?) - Contest: (.*?)"', t)
    for pct, title, body in zip(parts[1::3], parts[2::3], parts[3::3]):
        for name, v in re.findall(r'<td dc="true" class="pcd">.*?class="sr-only">(.*?)</span></td>.*?<td dv="true" class="pcd">([\d,]+)</td>', body.split("</table>")[0], re.S):
            yield html.unescape(pct), html.unescape(title), html.unescape(name), _num(v)


def _precinct_summary(path):
    """LaSalle: a "Precinct Summary Report", two pages per precinct, the contests in two columns: a title, "Vote For 1",
    "Total Votes" and a line per choice with votes and percent. A long name runs on to a second line."""
    pages = {}
    for page, y, x0, x1, w in _words(path):
        pages.setdefault(page, []).append((y, x0, x1, w))
    title, pending = None, []
    for page in sorted(pages):
        words = sorted(pages[page])
        mid = (min(w[1] for w in words) + max(w[2] for w in words)) / 2
        cols = ([], [])
        for y, x0, x1, w in words:
            col = cols[x0 > mid]
            if col and y - col[-1][0] <= 3 and (not col[-1][1] or x0 - col[-1][1][-1][1] < 250):
                col[-1][1].append((x0, x1, w))
            else:
                col.append([y, [(x0, x1, w)]])
        whole = sorted((y, " ".join(w for _, _, w in sorted(ws + next((b for yb, b in cols[1] if abs(yb - y) <= 3), [])))) for y, ws in cols[0])
        at = next(i for i, (_, t) in enumerate(whole) if "General Election" in t and "November" in t)
        pct = re.sub(r"\s*Page \d+/ ?\d+$", "", whole[at + 1][1]).strip()
        top = next(y for y, t in whole if t.startswith("Registered Voters"))
        for col in cols:
            for y, ws in col:
                if y <= top + 3:
                    continue
                t = " ".join(w for _, _, w in sorted(ws))
                m = re.fullmatch(r"(.*?) ([\d,]+) [\d.]+%", t)
                if re.fullmatch(r"Vote For \d+", t):
                    title, pending = " ".join(x for x in pending if not re.fullmatch(r"\(?[A-Z]{0,3}\)", x)), []
                elif t.startswith("Total Votes"):
                    pending = []
                elif m and title:
                    name = m[1].split("(")[1] if m[1].startswith("(") else m[1]
                    yield pct, title, re.sub(r"\s*\([A-Z]{1,3}\)?$", "", name).strip(), _num(m[2])
                    pending = []
                else:
                    pending.append(t)


def _platinum(path):
    """DeKalb, Henry, Clinton, Franklin, Marion, Pike, Randolph, Wayne: the "precinct detail" CSV of the counties'
    results site (platinumelectionresults.com/reports/district/{county}/pd/{districts}): a line per contest, precinct
    and choice. A contest's name runs over several lines."""
    with open(path, encoding="utf-8-sig", newline="") as fh:
        for r in csv.DictReader(fh):
            title = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", r["Race Name"])).strip()
            yield r["Precinct Name"].strip(), title, r["Name"].strip(), _num(r["Votes"])


def _enhanced_voting(path):
    """Williamson: the results site's export (app.enhancedvoting.com), a list of precincts under each choice."""
    for item in json.loads(Path(path).read_text())["results"]["ballotItems"]:
        for option in item["ballotOptions"]:
            for p in option.get("precinctResults") or []:
                yield p["name"].strip(), re.sub(r"\s*-$", "", item["name"].strip()), option["name"].strip(), int(p["voteCount"] or 0)


def _precinct_tables(path):
    """Effingham: one page of the county's results site (livevoterturnout.com), a table per precinct and contest
    under "Precinct: BANNER - Contest: UNITED STATES SENATOR"."""
    text = Path(path).read_text(encoding="utf-8", errors="replace")
    parts = re.split(r'class="sr-only">Precinct: (.*?) - Contest: (.*?)</span>', text)
    for pct, title, body in zip(parts[1::3], parts[2::3], parts[3::3]):
        title = html.unescape(title).strip()
        for pattern, office in ((r"REPR\w+ IN CONGRESS - (\d+\w\w) DISTRICT", "REPRESENTATIVE IN CONGRESS"),
                                (r"(\d+\w\w) LEGISLATIVE DISTRICT - STATE SENATOR", "STATE SENATOR"),
                                (r"(\d+\w\w) REPRESENTATIVE DISTRICT IN GENERAL ASSEMBLY", "STATE REPRESENTATIVE")):
            m = re.fullmatch(pattern, title)
            if m:
                title = f"{office} {m[1]} DISTRICT"
        table = body[:body.index("</table>")]
        for name, votes in re.findall(r'<td dc="true"[^>]*><span[^>]*>(.*?)</span>.*?<td dv="true"[^>]*>([\d,]*)</td>', table, re.S):
            yield html.unescape(pct).strip(), title, html.unescape(name).strip(), _num(votes)


def _kane_title(t):   # "FOR THE 11TH CONGRESSIONAL DISTRICT REPRESENTATIVE IN CONGRESS"
    for pattern, office in ((r"(\d+\w\w) CONGRESSIONAL DISTRICT REPRESENTATIVE IN CONGRESS", "REPRESENTATIVE IN CONGRESS"),
                            (r"(\d+\w\w) REPRESENTATIVE DISTRICT IN THE GENERAL ASSEMBLY", "STATE REPRESENTATIVE"),
                            (r"(\d+\w\w) LEGISLATIVE DISTRICT STATE SENATOR", "STATE SENATOR")):
        m = re.fullmatch(r"FOR THE " + pattern, t)
        if m:
            return f"{office} {m[1]} DISTRICT"
    return t


def _precinct_pages(folder):
    """Kane: a page per precinct ({code}.html); a contest's title on a line of its own before its table, a row per
    choice with name ("Juliana Stratton (DEM)", "(JB Pritzker (Christian Mitchell (DEM)"), votes and percent."""
    for path in sorted(Path(folder).glob("[A-Z][A-Z][0-9][0-9][0-9][0-9].html")):
        text = re.sub(r"<script.*?</script>|<select.*?</select>", "", path.read_text(encoding="utf-8", errors="replace"), flags=re.S)
        parts = re.split(r"(<table.*?</table>)", text, flags=re.S)
        for before, table in zip(parts[0::2], parts[1::2]):
            title = [l.strip() for l in html.unescape(re.sub(r"<[^>]+>", "\n", before)).splitlines() if l.strip() and not re.match(r"Registered Voters|Ballots Cast|Turnout|[\d,.%]+$", l.strip())]
            for row in re.findall(r"<tr>(.*?)</tr>", table, re.S):
                cells = [re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", c))).strip() for c in re.findall(r"<td[^>]*>(.*?)</td>", row, re.S)]
                if len(cells) == 3 and re.fullmatch(r"[\d,]+", cells[1]) and title:
                    name = cells[0].split("(")[1] if cells[0].startswith("(") else cells[0]
                    yield path.stem, _kane_title(title[-1]), re.sub(r"\s*\([A-Z]{3}\)$", "", name).strip(), _num(cells[1])


COOK_TOWNSHIPS = {"Barrington": 70, "Berwyn": 99, "Bloom": 71, "Bremen": 72, "Calumet": 73, "Cicero": 98, "Elk Grove": 74, "Evanston": 75, "Hanover": 76,
                  "Lemont": 77, "Leyden": 78, "Lyons": 79, "Maine": 80, "New Trier": 81, "Niles": 82, "Northfield": 83, "Norwood Park": 84, "Oak Park": 85,
                  "Orland": 86, "Palatine": 87, "Palos": 88, "Proviso": 89, "Rich": 90, "River Forest": 91, "Riverside": 92, "Schaumburg": 93,
                  "Stickney": 94, "Thornton": 95, "Wheeling": 96, "Worth": 97}   # the ids of the Clerk's own township list


def _chicago(folder):
    import xlrd
    done = set()
    for path in sorted(Path(folder).glob("*.xls")):
        sh = xlrd.open_workbook(file_contents=path.read_bytes(), ignore_workbook_corruption=True).sheet_by_index(0)
        cells = repr([sh.row_values(i) for i in range(sh.nrows)])
        if cells in done:   # the same contest downloaded twice (the files differ only in their time stamp)
            continue
        done.add(cells)
        top = [str(c).strip() for c in sh.row_values(0)]
        names = [c for c in top[1:] if c and c != "%"]
        title = "CHICAGO: " + " | ".join(n for n in names if "(Write-in)" not in n)
        sums, ward, cols = [0] * len(names), None, None
        for i in range(2, sh.nrows):
            r = sh.row_values(i)
            first = str(r[0]).strip()
            m = re.fullmatch(r"Ward (\d+)", first)
            if m:
                ward = int(m[1])
            elif first == "Precinct":
                head = [str(c).strip() for c in r]
                cols = [head.index(n) for n in names]
            elif first and first != "Total" and ward and cols:
                for j, (n, c) in enumerate(zip(names, cols)):
                    v = _num(r[c]) if not isinstance(r[c], float) else int(r[c])
                    sums[j] += v
                    yield f"Ward {ward:02d} Precinct {int(float(first)):02d}", title, re.sub(r"\s*\(Write-in\)$", "", n), v
        printed = [_num(x) if not isinstance(x, float) else int(x) for x in (sh.row_values(1)[1 + 2 * j] for j in range(len(names)))]
        if printed != sums:
            raise ValueError(f"{path}: {title}: precincts {sums} against the printed totals {printed}")


def _cook_suburban(folder):
    import html
    for path in sorted(Path(folder).glob("contest_*.html"), key=lambda p: int(p.stem.split("_")[1])):
        text = path.read_text(encoding="utf-8", errors="replace")
        title = html.unescape(re.search(r'<h4 class="mb-0 d-inline-block">([^<]+)</h4>', text)[1]).split(" - Vote For")[0].strip()
        table = text[text.index("verticaltext"):]
        heads = [html.unescape(h).strip() for h in re.findall(r'<th class="rotate[^>]*><div>([^<]*)</div>', table[:table.index("</thead>")])]
        for row in re.findall(r"<tr>(.*?)</tr>", table, re.S):   # a table per township, each under the same heading
            cells = [html.unescape(re.sub(r"<[^>]+>", "", c)).strip() for c in re.findall(r"<td[^>]*>(.*?)</td>", row, re.S)]
            if not cells or cells[0].endswith("Results"):   # "Barrington Township Results": the township's sum
                continue
            w = re.fullmatch(r"(.+?) Ward (\d+) Precinct (\d+)", cells[0])   # Berwyn and Evanston: ward and precinct, "9901001"
            m = w or re.fullmatch(r"(.+?)\s+(\d+)", cells[0])
            if not m or m[1] not in COOK_TOWNSHIPS:
                if m and "(" in m[1]:   # "Downers Grove (DuPage)": a neighbouring county's precinct in a shared district
                    continue
                raise ValueError(f"{path}: precinct {cells[0]!r} names no township of the Clerk's list")
            if len(cells) != len(heads) + 4:
                raise ValueError(f"{path}: {cells[0]}: {len(cells)} cells for {len(heads)} choices")
            for h, v in zip(heads, cells[3:3 + len(heads)]):
                yield f"{COOK_TOWNSHIPS[m[1]]}" + (f"{int(w[2]):02d}{int(w[3]):03d}" if w else f"{int(m[2]):05d}"), title, h, _num(v)


def precincts(root):
    for folder in sorted(Path(root).glob("[!_]*")):
        county = {"Bloomington": "McLean", "Rockford": "Winnebago", "Danville": "Vermilion"}.get(folder.name, folder.name.replace("_", " "))   # a city's own election board
        if (folder / "ALL.json").exists() and (folder / "summary.json").exists() and (folder / "version.txt").exists():
            for pct, contest, cand, v in clarity_local.areas(folder):
                yield county, pct, contest, cand, v
        for path in sorted(folder.glob("canvass.pdf")):
            for pct, contest, cand, v in _township_canvass(path):
                yield county.replace("St ", "St. "), pct, contest, cand, v
        for pct, contest, cand, v in _precinct_pages(folder):
            yield county, pct, contest, cand, v
        for path in sorted(folder.glob("precinct-summary-report.pdf")):
            for pct, contest, cand, v in _precinct_summary(path):
                yield county, pct, contest, cand, v
        for path in sorted(folder.glob("sovc.pdf")):
            for pct, contest, cand, v in _sovc(path):
                yield county, pct, contest, cand, v
        for path in sorted(folder.glob("precinct-detail.csv")):
            for pct, contest, cand, v in _platinum(path):
                if county == "Clinton" and "GENERAL ASSEMBLY ONE HUNDRED AND" in contest:   # the county's page has the two districts' names exchanged: the State Board certifies Charlie Meier in the 109th and Blaine Wilhour in the 110th
                    contest = contest.replace("NINTH", "#").replace("TENTH", "NINTH").replace("#", "TENTH")
                yield county, pct, contest, cand, v
        for path in sorted(folder.glob("export.json")):
            for pct, contest, cand, v in _enhanced_voting(path):
                yield county, pct, contest, cand, v
        for path in sorted(folder.glob("index.html")):
            for pct, contest, cand, v in _precinct_tables(path):
                yield county, pct, contest, cand, v
        for path in sorted(folder.glob("canvass-report.pdf")):   # Grundy: the layout of Harris County, Texas, with named precincts
            for pct, contest, cand, v in tx_precincts._canvass(path, row=r"(\S.*?\S)\s{2,}(\d.*)"):
                yield county, pct, contest, cand, v
        for path in sorted(folder.glob("precinct.pdf")):   # Danville's election commission: Champaign's report as a PDF
            for pct, contest, cand, v in _group_detail(path):
                yield county, pct, contest, cand, v
        for path in sorted(folder.glob("Index_*.html")):
            for pct, contest, cand, v in _turnout_page(path):
                yield county, pct, contest, cand, v
        for path in sorted(list(folder.glob("EL30.HTM")) + list(folder.glob("precinct-report.pcl"))):   # Jersey, Calhoun: Champaign's report
            for pct, contest, cand, v in _group_detail(path):
                contest = re.sub(r"\s+(JERSEY|-)$", "", contest).replace("ST.SENATOR", "STATE SENATOR")   # "ST.SENATOR D50 JERSEY", "GOV/LT.GOV. -"
                yield county, pct, contest, cand.split(" and ")[0], v   # Calhoun's tickets: "Pritzker and Mitchell"
        for path in sorted(folder.glob("precinct.txt")):
            for pct, contest, cand, v in _group_detail(path):
                yield county, pct, contest, cand, v
        for path in sorted(folder.glob("precinct-results.pdf")):   # Peoria: the layout of Montgomery County, Texas
            for pct, contest, cand, v in tx_precincts._precinct_report(path):
                yield county, pct, re.sub(r"\s*-\s*\(Vote for .*$", "", contest), cand.lstrip("("), v
    for pct, contest, cand, v in _chicago(Path(root) / "Chicago"):
        yield "Cook", pct, contest, cand, v
    for pct, contest, cand, v in _cook_suburban(Path(root) / "Cook_Suburban"):
        yield "Cook", pct, contest, cand, v
