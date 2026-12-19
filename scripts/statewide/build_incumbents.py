"""Incumbent marks for the tracked statewide races.

    python3 scripts/statewide/build_incumbents.py            write data-entry/statewide/statewide_incumbents.csv
    python3 scripts/statewide/build_incumbents.py --report   print what is unresolved, write nothing

One row per race in statewide_races.csv: which slot (dem / rep / blank = open seat) held the
office going in, the holder's name, and whether they held it by election or by appointment.

Evidence, in order:
  1. data-entry/statewide/incumbent_overrides.csv   hand-kept rulings on single races
  2. data-entry/statewide/incumbent_research.csv    the officeholder going into each election, researched
     race by race from the office's list of holders (holder, party, slot, elected or appointed, since, source)
  3. Wikipedia: a general-election candidate marked "(incumbent)" on the state's election pages
     for that year (scripts/statewide/fetch_incumbents.py caches the pages)
  4. the seat's previous election on file: its winner running again
`basis` says which one decided; `check` is non-empty where the sources disagree or nothing was found.
"""
import csv, glob, json, os, re, sys, unicodedata

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
RAW = os.path.join(HERE, "raw", "wiki_incumbents")
DATA = os.path.join(ROOT, "data-entry", "statewide")
OUT = os.path.join(DATA, "statewide_incumbents.csv")
OVERRIDES = os.path.join(DATA, "incumbent_overrides.csv")
RESEARCH = os.path.join(DATA, "incumbent_research.csv")

NICK = [{"bill", "william", "billy", "will"}, {"bob", "robert", "bobby", "rob"}, {"jim", "james", "jimmy"}, {"mike", "michael"}, {"tom", "thomas", "tommy"}, {"joe", "joseph"}, {"dan", "daniel", "danny"}, {"dave", "david"}, {"steve", "steven", "stephen"}, {"chris", "christopher", "christine", "christina"}, {"matt", "matthew"}, {"tim", "timothy"}, {"ken", "kenneth", "kenny"}, {"ron", "ronald", "ronnie"}, {"don", "donald", "donnie"}, {"rick", "richard", "dick", "rich", "ricky"}, {"chuck", "charles", "charlie"}, {"ed", "edward", "eddie", "edwin"}, {"jeff", "jeffrey", "geoffrey"}, {"greg", "gregory", "gregg"}, {"doug", "douglas"}, {"pat", "patrick", "patricia", "patty"}, {"beth", "elizabeth", "liz", "betsy"}, {"kathy", "kathleen", "katherine", "kate", "katie", "cathy", "catherine"}, {"sue", "susan", "suzanne"}, {"andy", "andrew", "drew"}, {"tony", "anthony"}, {"larry", "lawrence"}, {"jerry", "gerald", "jerome"}, {"terry", "terrence", "terence", "theresa"}, {"randy", "randall", "randolph"}, {"sam", "samuel", "samantha"}, {"al", "alan", "allen", "albert", "alfred"}, {"walt", "walter"}, {"wes", "wesley"}, {"phil", "philip", "phillip"}, {"josh", "joshua"}, {"zach", "zachary"}, {"nick", "nicholas"}, {"ben", "benjamin"}, {"deb", "debra", "deborah", "debbie"}, {"cindy", "cynthia"}, {"peggy", "margaret", "maggie"}, {"jon", "jonathan", "john", "johnny"}, {"fred", "frederick"}, {"ray", "raymond"}, {"gary", "garry"}, {"marty", "martin"}, {"vince", "vincent"}, {"russ", "russell"}, {"denny", "dennis"}, {"dale", "dail"}, {"mel", "melvin"}, {"stu", "stuart"}, {"curt", "curtis", "kurt"}, {"kim", "kimberly"}, {"jan", "janet", "janice"}, {"sandy", "sandra"}, {"barb", "barbara"}, {"jack", "john", "jackson"}, {"hank", "henry"}, {"ted", "theodore", "edward"}, {"lou", "louis", "lewis"}, {"mitch", "mitchell"}, {"nate", "nathan", "nathaniel"}, {"pete", "peter"}, {"gene", "eugene"}, {"butch", "clement"}, {"alex", "alexander", "alexandra"}, {"art", "arthur"}, {"cliff", "clifford"}, {"dee", "deidre"}, {"scott", "scot"}, {"brad", "bradley", "bradford"}, {"lenny", "leonard"}, {"herb", "herbert"}, {"jay", "james", "jason"}]
SUFFIX = {"jr", "sr", "ii", "iii", "iv", "v"}

def fold(name):
    n = re.sub(r"\(.*?\)", " ", name or "")
    n = re.sub(r'"[^"]*"', " ", n)
    n = unicodedata.normalize("NFKD", n).encode("ascii", "ignore").decode().lower()
    n = re.sub(r"[.,']", "", n).replace("-", " ")
    return [p for p in n.split() if p not in SUFFIX]

def same_person(a, b):
    """Same surname and a compatible first name (equal, nickname, or one an initial/prefix of the other)."""
    pa, pb = fold(a), fold(b)
    if not pa or not pb or pa[-1] != pb[-1]:
        # compound surnames: "Juhan-Arnold" vs "Arnold", "Cortez Masto" vs "Masto"
        if not pa or not pb or not (pa[-1] in pb[1:] or pb[-1] in pa[1:]):
            return False
    if len(pa) == 1 or len(pb) == 1:
        return True
    firsts_a, firsts_b = set(pa[:-1]), set(pb[:-1])
    for x in firsts_a:
        for y in firsts_b:
            if x == y or (min(len(x), len(y)) >= 1 and (x.startswith(y) or y.startswith(x)) and min(len(x), len(y)) <= 4) or any(x in g and y in g for g in NICK):
                return True
    return False

def clean(cell):
    s = re.sub(r"<!--.*?-->", "", cell, flags=re.S)
    s = re.sub(r"<ref[^>]*?/>", "", s)
    s = re.sub(r"<ref.*?</ref>", "", s, flags=re.S)
    s = re.sub(r"\{\{(?:nowrap|nobr|small)\|([^{}]*)\}\}", r"\1", s)
    s = re.sub(r"\{\{[^{}]*\}\}", "", s)
    s = re.sub(r"\[\[(?:[^\]|]*\|)?([^\]]*)\]\]", r"\1", s)
    s = re.sub(r"<[^>]+>", "", s)
    return s.replace("'''", "").replace("''", "").strip()

CAND = re.compile(r"^\s*\|\s*(?:candidate|nominee|running_mate)\d*\s*=[ \t]*(.+)$", re.M)
MARK = re.compile(r"\((?:incumbent|inc\.?|i)\)|\bincumbent\b", re.I)

def page_names(text):
    """(all general/primary candidates named on election-box lines, those marked as incumbent)."""
    text = re.sub(r"<!--.*?-->", "", text, flags=re.S)
    listed, marked = [], []
    for m in CAND.finditer(text):
        raw = clean(m.group(1))
        if not raw:
            continue
        name = re.sub(r"\((?:incumbent|inc\.?|i|write-in)\)", "", raw, flags=re.I)
        name = re.split(r"\s*/\s*|<br", name)[0].strip(" *")
        if not name or len(name) > 60:
            continue
        listed.append(name)
        if MARK.search(raw):
            marked.append(name)
    return listed, marked

def appointed_hint(texts, name):
    """A sentence naming the incumbent that says how the office was reached, where one exists."""
    sur = fold(name)[-1] if fold(name) else ""
    for t in texts:
        for sent in re.split(r"(?<=[.!?])\s+", clean(re.sub(r"\n+", " ", t[:200000]))):
            low = sent.lower()
            if sur and sur in low and "incumbent" in low and re.search(r"appoint|succeeded|sworn in|assumed|took office after|filling", low):
                return sent[:240]
    return ""

def load_pages(state, year):
    path = os.path.join(RAW, f"{state}_{year}.json")
    return json.load(open(path)) if os.path.exists(path) else None

def main():
    report = "--report" in sys.argv
    races = list(csv.DictReader(open(os.path.join(DATA, "statewide_races.csv"))))
    overrides = {r["race_id"]: r for r in csv.DictReader(open(OVERRIDES))} if os.path.exists(OVERRIDES) else {}
    research = {r["race_id"]: r for r in csv.DictReader(open(RESEARCH))} if os.path.exists(RESEARCH) else {}
    by_seat = {}
    for r in races:
        by_seat.setdefault(r["seat_id"], []).append(r)
    for rs in by_seat.values():
        rs.sort(key=lambda r: r["date"])
    cache = {}
    out = []
    for r in races:
        key = (r["state"], r["year"])
        if key not in cache:
            pages = load_pages(*key)
            cache[key] = None if pages is None else {t: page_names(x) for t, x in pages.items()}
            cache[key + ("raw",)] = pages
        parsed = cache[key]
        seat = by_seat[r["seat_id"]]
        i = seat.index(r)
        prev = seat[i - 1] if i > 0 else None
        prev_winner = (prev["dem_candidate"] if prev["winner_slot"] == "dem" else prev["rep_candidate"]) if prev else ""
        derived = ""
        if prev_winner:
            derived = "dem" if prev_winner == r["dem_candidate"] else "rep" if prev_winner == r["rep_candidate"] else ""
        cands = {"dem": r["dem_candidate"], "rep": r["rep_candidate"]}
        wiki, wiki_page, found = "", "", False
        if parsed:
            # The office's own page first, then the state's elections page.
            for title in sorted(parsed, key=lambda t: (t.endswith("elections"), t)):
                listed, marked = parsed[title]
                here = {s for s, c in cands.items() if c and any(same_person(c, n) for n in listed)}
                if not here:
                    continue
                found = found or len(here) == sum(1 for c in cands.values() if c)
                hit = [s for s, c in cands.items() if c and any(same_person(c, n) for n in marked)]
                if hit and not wiki:
                    wiki, wiki_page = (hit[0] if len(hit) == 1 else "both"), title
        o = overrides.get(r["race_id"])
        res = research.get(r["race_id"])
        check, note, holder, holder_party, since, source = "", "", "", "", "", ""
        wiki_slot = wiki if wiki in ("dem", "rep") else ""
        if res:
            holder, holder_party, since, source = res["holder"], res["holder_party"], res["since"], res["source"]
        if o:
            slot, how, basis, note = o["incumbent_slot"], o["how"], "ruling", o.get("note", "")
        elif res and not res["note"].upper().startswith("UNSURE"):
            slot, how, basis, note = res["incumbent_slot"], res["how"] if res["incumbent_slot"] else "", "research", res["note"]
            problems = []
            if slot and not same_person(res["holder"], cands[slot]):
                problems.append(f"holder {res['holder']} is not the {slot} candidate")
            if not slot and any(c and same_person(res["holder"], c) for c in cands.values()):
                problems.append(f"holder {res['holder']} is a candidate but no slot given")
            if wiki_slot and wiki_slot != slot:
                problems.append(f"Wikipedia marks the {wiki_slot} candidate ({wiki_page})")
            if not wiki_slot and slot and found:
                problems.append("Wikipedia lists both candidates with no incumbent mark")
            if derived and derived != slot:
                problems.append(f"previous winner on file ({prev_winner}) runs again")
            if slot and how == "appointed" and prev_winner and same_person(prev_winner, cands[slot]):
                problems.append("called appointed but won the previous election on file")
            check = "; ".join(problems)
        else:
            if res:
                note = res["note"]
            if wiki_slot:
                slot, basis = wiki_slot, f"Wikipedia: {wiki_page}"
                if derived and derived != wiki_slot:
                    check = f"previous winner on file ({prev_winner}) is the other candidate"
            elif wiki == "both":
                slot, basis, check = derived, "Wikipedia marks both candidates", "both marked"
            elif derived:
                slot, basis = derived, "won the seat's previous election on file"
            elif found:
                slot, basis = "", "Wikipedia: candidates listed, none marked"
            else:
                slot, basis = "", ""
            if res:
                check = (check + "; " if check else "") + "research unsure"
            elif not basis:
                check = "no evidence"
            how = ""
            if slot:
                how = "elected" if prev_winner and same_person(prev_winner, cands[slot]) else "?"
                if how == "?" and not note:
                    note = appointed_hint((cache[key + ("raw",)] or {}).values(), cands[slot])
        out.append({
            "race_id": r["race_id"], "state": r["state"], "year": r["year"], "office": r["office"], "seat": r["seat"], "special": r["special"],
            "dem_candidate": r["dem_candidate"], "rep_candidate": r["rep_candidate"],
            "incumbent_slot": slot, "incumbent": cands.get(slot, "") if slot else "", "how": how if slot else "",
            "holder": holder, "holder_party": holder_party, "since": since, "basis": basis, "source": source, "check": check, "note": note,
        })
    n = len(out)
    marked = [o for o in out if o["incumbent_slot"]]
    print(f"races {n} · incumbent running {len(marked)} · open {n - len(marked)} · to check {sum(1 for o in out if o['check'])} · how unknown {sum(1 for o in out if o['how'] == '?')}")
    kinds = {}
    for o in out:
        if o["check"]:
            kinds.setdefault(o["check"].split(" (")[0], []).append(o)
    for k, v in kinds.items():
        print(f"  {len(v):4d}  {k}")
    if report:
        for o in out:
            if o["check"] or o["how"] == "?":
                print(f"{o['race_id']:48s} D {o['dem_candidate'][:22]:22s} R {o['rep_candidate'][:22]:22s} slot {o['incumbent_slot'] or '-':4s} how {o['how'] or '-':8s} | {o['check']} | {o['note'][:120]}")
        return
    with open(OUT, "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(out[0].keys()))
        w.writeheader()
        w.writerows(out)
    print("wrote", os.path.relpath(OUT, ROOT))

if __name__ == "__main__":
    main()
