"""Candidate name rules for the data standard (docs/data-standard.md, "Candidates").

Three jobs:
  * parse a spelling into first / middle / last / suffix and say whether two spellings can be
    one person (ported from lib/stateLegCandidateIdentity.ts, which this replaces in phase 7);
  * the safe automatic match: a key that ignores only accents, punctuation, case and spacing;
  * propose a standard name (first + last, or nickname + last) from the spellings on file.

Nothing here merges people. A name that agrees is a LIKELY match and is held for a ruling.
"""
import re
import unicodedata

SUFFIXES = {"jr", "sr", "ii", "iii", "iv"}
SUFFIX_TEXT = {"jr": "Jr.", "sr": "Sr.", "ii": "II", "iii": "III", "iv": "IV"}
TITLES = {"mr", "mrs", "ms", "miss", "dr", "rev", "hon", "sen", "rep", "judge", "col", "gen", "capt", "sgt", "lt", "maj", "prof", "fr", "sr."}
PARTICLES = {"o", "de", "la", "le", "van", "von", "der", "den", "du", "di", "da", "del", "della", "des", "dos", "st", "mc", "mac", "ten", "ter"}

# Nickname -> the formal names it can stand for. Several are ambiguous (Pat, Chris, Sam, Alex),
# so a nickname agrees with ANY of its formal names.
NICKNAMES = {
    "bill": ["william"], "billy": ["william"], "will": ["william"], "willie": ["william"],
    "liam": ["william"], "bob": ["robert"], "bobby": ["robert"], "rob": ["robert"],
    "robbie": ["robert"], "bert": ["robert", "albert", "herbert"], "dick": ["richard"], "rick": ["richard", "frederick", "eric"],
    "ricky": ["richard"], "rich": ["richard"], "richie": ["richard"], "jim": ["james"],
    "jimmy": ["james"], "jamie": ["james"], "mike": ["michael"], "mickey": ["michael"],
    "tom": ["thomas"], "tommy": ["thomas"], "dan": ["daniel"], "danny": ["daniel"],
    "dave": ["david"], "davey": ["david"], "joe": ["joseph"], "joey": ["joseph"],
    "chris": ["christopher", "christine", "christina"], "kris": ["kristopher", "kristin", "kristen"], "steve": ["steven", "stephen"], "stephen": ["steven"],
    "ed": ["edward", "edwin"], "eddie": ["edward"], "ted": ["edward", "theodore"], "teddy": ["edward", "theodore"],
    "tony": ["anthony"], "andy": ["andrew"], "drew": ["andrew"], "matt": ["matthew"],
    "nick": ["nicholas"], "nicky": ["nicholas"], "ben": ["benjamin"], "benny": ["benjamin"],
    "sam": ["samuel", "samantha"], "sammy": ["samuel"], "pat": ["patrick", "patricia"], "patty": ["patricia"],
    "trish": ["patricia"], "tricia": ["patricia"], "jack": ["john"], "johnny": ["john"],
    "jon": ["jonathan", "john"], "ron": ["ronald"], "ronnie": ["ronald"], "don": ["donald"],
    "donnie": ["donald"], "ken": ["kenneth"], "kenny": ["kenneth"], "larry": ["lawrence"],
    "jeff": ["jeffrey"], "geoff": ["geoffrey"], "greg": ["gregory"], "doug": ["douglas"],
    "tim": ["timothy"], "timmy": ["timothy"], "pete": ["peter"], "frank": ["francis", "franklin"],
    "liz": ["elizabeth"], "beth": ["elizabeth"], "betsy": ["elizabeth"], "betty": ["elizabeth"],
    "libby": ["elizabeth"], "eliza": ["elizabeth"], "kate": ["katherine", "kathryn", "catherine"], "kathy": ["katherine", "kathryn", "kathleen"],
    "katie": ["katherine", "kathryn"], "cathy": ["catherine"], "cat": ["catherine"], "peggy": ["margaret"],
    "maggie": ["margaret"], "meg": ["margaret"], "marge": ["margaret"], "sue": ["susan", "suzanne"],
    "susie": ["susan"], "debbie": ["deborah", "debra"], "deb": ["deborah", "debra"], "debra": ["deborah"],
    "jen": ["jennifer"], "jenny": ["jennifer"], "becky": ["rebecca"], "vicki": ["victoria"],
    "vicky": ["victoria"], "chuck": ["charles"], "charlie": ["charles"], "al": ["albert", "alan", "allen", "alfred"],
    "fred": ["frederick"], "freddie": ["frederick"], "gene": ["eugene"], "hank": ["henry"],
    "jerry": ["gerald", "jerome", "jeremiah"], "ray": ["raymond"], "russ": ["russell"], "terry": ["terrence", "terence", "theresa"],
    "walt": ["walter"], "abe": ["abraham"], "alex": ["alexander", "alexandra"], "nate": ["nathan", "nathaniel"],
    "max": ["maxwell", "maximilian"], "kim": ["kimberly"], "sandy": ["sandra"], "mandy": ["amanda"],
    "mel": ["melvin", "melissa"], "missy": ["melissa"], "gabe": ["gabriel"], "zach": ["zachary"],
    "zack": ["zachary"], "josh": ["joshua"], "jake": ["jacob"], "ike": ["isaac"],
    "lou": ["louis"], "vince": ["vincent"], "wes": ["wesley"], "phil": ["philip", "phillip"],
    "phillip": ["philip"], "leo": ["leonard"], "lenny": ["leonard"], "tina": ["christina"],
    "cindy": ["cynthia"], "barb": ["barbara"], "pam": ["pamela"], "ginny": ["virginia"],
    "connie": ["constance"], "dot": ["dorothy"], "dottie": ["dorothy"], "manny": ["manuel"],
    "rudy": ["rudolph"], "stan": ["stanley"], "herb": ["herbert"], "randy": ["randall", "randolph"],
    "jeremy": ["jeremiah"], "toby": ["tobias"], "mitch": ["mitchell"], "marty": ["martin"],
    "sid": ["sidney"], "cliff": ["clifford"], "rod": ["rodney"], "rex": ["reginald"],
    "reggie": ["reginald"], "lonnie": ["alonzo"], "van": ["vanessa"],
}
NICKNAMES.update({"becca": ["rebecca"], "andi": ["andrea"], "gil": ["gilbert"], "cindi": ["cynthia"], "mimi": ["melissa"]})
FORMAL_ALIASES = {"stephen": "steven", "phillip": "philip", "debra": "deborah", "kathryn": "katherine", "catherine": "katherine", "terence": "terrence"}

# Second halves of two-word first names ("Mary Ann", "Mary Beth", "Billy Joe", "John Paul"): a
# middle word in this set is never dropped by the given-name rule, only on evidence.
SECOND_PARTS = {"ann", "anne", "beth", "lou", "jo", "lee", "lynn", "lynne", "sue", "kay", "jean", "jane", "ellen", "rose", "mae", "may",
                "grace", "paul", "ray", "bob", "joe", "earl", "wayne", "dean", "gene", "alice", "kate", "belle", "pat", "frances",
                "elizabeth", "margaret", "catherine", "katherine", "louise", "helen", "claire", "carol", "marie", "maria", "luis",
                "carlos", "jose", "juan", "pierre", "michael", "david", "mark", "henry", "edward", "allen", "scott", "john", "james"}

QUOTED = re.compile(r'["\u201c\u201d](.+?)["\u201c\u201d]|\((.+?)\)')


def strip_accents(s):
    return "".join(c for c in unicodedata.normalize("NFKD", s) if not unicodedata.combining(c))


def slug(name):
    """The page address form of a name: lower case, ASCII, hyphens."""
    return re.sub(r"^-|-$", "", re.sub(r"[^a-z0-9]+", "-", strip_accents(name).lower()))


def safe_key(name):
    """Equal for two spellings that differ only in accents, punctuation, capitals or spacing.
    This is the only automatic match the build makes."""
    return re.sub(r"[^a-z0-9]+", "", strip_accents(name).lower())


def _words(s):
    s = re.sub(r"['\u2019-]", "", s)
    return [w for w in re.sub(r"[^A-Za-z\s]", " ", s).lower().split() if w]


def _formal(t):
    out = {FORMAL_ALIASES.get(t, t)}
    for f in NICKNAMES.get(t, []):
        out.add(FORMAL_ALIASES.get(f, f))
    return out


def first_names_agree(a, b):
    for x in a:
        for y in b:
            if len(x) == 1 or len(y) == 1:
                continue
            if _formal(x) & _formal(y):
                return True
    return False


def parse_name(name):
    """{'firsts', 'middles', 'last', 'suffix'} in lower-case ASCII, or None for fewer than two words."""
    raw = re.sub(r"(^|\s)'([^']+)'(?=\s|$)", r'\1"\2"', strip_accents(name))
    quoted = []
    for m in QUOTED.finditer(raw):
        if m.group(2) and re.fullmatch(r"[A-Z]{2,5}", m.group(2).strip()):
            continue  # a ballot line, "(CON)"
        quoted += _words(m.group(1) or m.group(2) or "")
    t = _words(QUOTED.sub(" ", raw))
    suffix = None
    while len(t) > 2 and t[-1] in SUFFIXES:
        suffix = t[-1]
        t = t[:-1]
    if len(t) > 2 and len(t[-1]) == 1:  # "Mooney, James V"
        t = [t[0], t[-1]] + t[1:-1]
    inner = next((w for w in t if w in SUFFIXES), None)
    if inner:
        suffix = suffix or inner
        t = [w for w in t if w not in SUFFIXES]
    while len(t) > 2 and t[-2] in PARTICLES:
        t = t[:-2] + [t[-2] + t[-1]]
    if len(t) < 2:
        return None
    first, last, middles = t[0], t[-1], t[1:-1]
    firsts = [first] + [q for q in quoted if len(q) > 1]
    if len(first) == 1 and middles and len(middles[0]) > 1:
        firsts.append(middles[0])
    real = [m for m in middles if not first_names_agree([first], [m])]
    return {"firsts": firsts, "middles": real, "last": last, "suffix": suffix}


def _middle_agrees(a, b):
    if a == b:
        return True
    if len(a) == 1 or len(b) == 1:
        return a[0] == b[0]
    return bool(_formal(a) & _formal(b))


def _middles_agree(a, b):
    return not a or not b or any(_middle_agrees(x, y) for x in a for y in b)


def name_conflict(a, b):
    """Why two parsed spellings cannot be one person, or None when the names agree."""
    if a["last"] != b["last"]:
        return "surname"
    if not first_names_agree(a["firsts"], b["firsts"]):
        fa, fb = a["firsts"][0], b["firsts"][0]
        initial = (len(fa) == 1 or len(fb) == 1) and fa[0] == fb[0]
        full = lambda n: any(len(m) > 1 for m in n["middles"])
        if not (initial and full(a) and full(b) and _middles_agree(a["middles"], b["middles"])):
            return "first name"
    if not _middles_agree(a["middles"], b["middles"]):
        return "middle name"
    if a["suffix"] and b["suffix"] and a["suffix"] != b["suffix"]:
        return "suffix"
    return None


# ── The standard name ────────────────────────────────────────────────────────

def _tidy(name):
    """A spelling with ballot lines, titles and stray punctuation removed, in mixed case."""
    s = re.sub(r"\(\s*[A-Z]{2,5}\s*\)", " ", name)
    s = s.replace("\u201c", '"').replace("\u201d", '"').replace("\u2019", "'")
    s = re.sub(r"(^|\s)'([^']+)'(?=\s|$)", r'\1"\2"', s)
    s = re.sub(r"\s+", " ", s).strip(" ,")
    if s.isupper() or s.islower():
        s = " ".join(w.capitalize() if not re.fullmatch(r"(II|III|IV)", w.upper()) else w.upper() for w in s.split())
    return s


def _split(name):
    """(first tokens, quoted nicknames, suffix) keeping the original capitals and accents."""
    s = _tidy(name)
    quoted = [q for m in re.finditer(r'"([^"]+)"|\(([^)]+)\)', s) for q in [(m.group(1) or m.group(2)).strip()] if q]
    s = re.sub(r'"[^"]+"|\([^)]+\)', " ", s)
    t = [w.strip(",") for w in s.split() if w.strip(",")]
    while t and t[0].lower().rstrip(".") in TITLES and len(t) > 2:
        t = t[1:]
    suffix = None
    while len(t) > 2 and t[-1].lower().rstrip(".") in SUFFIXES:
        suffix = t[-1].lower().rstrip(".")
        t = t[:-1]
    return t, quoted, suffix


def _is_initial(w):
    return bool(re.fullmatch(r"[A-Za-z]\.?", w))


def propose_standard_name(display, spellings, drop_middle=None, keep_full=False, prefer_short_first=False):
    """The name a person is commonly known by, as far as the spellings on file show it.

    display     the name the site shows today
    spellings   every spelling on file for the person (may include display)
    drop_middle a set of lower-case words that are given names, not surnames: a full middle word
                found in it is dropped. Without it a full middle word is kept unless another
                spelling of the same person leaves it out.
    keep_full   keep full middle words even when a shorter spelling exists (hand-set names)
    prefer_short_first  where the spellings were ruled one person and differ in the first name,
                use the shortest ("Becca" over "Rebecca", "Gil" over "Gilbert")

    Returns (name, [reasons]). The suffix is always dropped here; the caller restores it where
    it is needed to tell two people apart.
    """
    reasons = []
    t, quoted, suffix = _split(display)
    if len(t) == 1 and quoted:  # '"Dan" Claitor'
        q = quoted[0]
        if all(_is_initial(w) for w in q.split()):
            q = " ".join(w.rstrip(".").upper() + "." for w in q.split())
        t, quoted = [q, t[0]], quoted[1:]
        reasons.append("tidied")
    if len(t) < 2:
        return _tidy(display), reasons
    if _tidy(display) != display:
        reasons.append("tidied")
    if _tidy(display).split()[0].lower().rstrip(".") in TITLES and len(_tidy(display).split()) > 2:
        reasons.append("title dropped")
    if suffix:
        reasons.append("suffix dropped")
    all_split = [_split(s) for s in spellings if s]
    # Surname: the last word and any particles before it.
    k = len(t) - 1
    while k > 1 and t[k - 1].lower().rstrip(".") in PARTICLES - {"o"}:
        k -= 1
    first, middles, last = t[0], t[1:k], " ".join(t[k:])
    # First name: a quoted nickname, else a nickname another spelling uses, else the first word.
    # Words that make a two-word first name with the word before them ("Mary Ann", "Mary Beth").
    nick = next((q for q in quoted if len(q) > 1 and " " not in q), None)
    if not nick and quoted and all(_is_initial(w) for w in quoted[0].split()):  # '"J J" Buquet'
        nick = " ".join(w.rstrip(".").upper() + "." for w in quoted[0].split())
    if not nick:
        for st, sq, _ in all_split:
            nick = next((q for q in sq if len(q) > 1 and " " not in q), None)
            if nick:
                break
    if nick and nick.lower() != first.lower():
        reasons.append("nickname")
        first = nick
    elif not _is_initial(first) and first.lower().rstrip(".") not in NICKNAMES:
        for st, _, _ in all_split:
            if len(st) >= 2 and st[0].lower() in NICKNAMES and st[0].lower() != first.lower() and _formal(st[0].lower()) & _formal(strip_accents(first).lower()):
                first = st[0]
                reasons.append("nickname")
                break
    if prefer_short_first and not nick:
        cands = [st[0] for st, _, _ in all_split if len(st) >= 2 and not _is_initial(st[0]) and len(st[0]) > 1]
        best = min(cands, key=len, default=first)
        if len(best) < len(first) and not _is_initial(first):
            first = best
            reasons.append("nickname")
    if _is_initial(first):
        full = [m for m in middles if not _is_initial(m)]
        if full:  # "V. Lowry Snow" goes by Lowry
            first, middles = full[0], [m for m in middles if m is not full[0]]
            reasons.append("goes by middle name")
        else:     # "G K Butterfield": initials are the name
            inits = [first] + [m for m in middles if _is_initial(m)]
            first, middles = " ".join(i.rstrip(".").upper() + "." for i in inits), []
    # Middle names and initials.
    kept = []
    short_exists = any(len(st) == 2 for st, _, _ in all_split)
    for m in middles:
        if _is_initial(m):
            reasons.append("middle initial dropped")
        elif keep_full:
            kept.append(m)
        elif short_exists or (drop_middle is not None and strip_accents(m).lower() in drop_middle and strip_accents(m).lower() not in SECOND_PARTS) or first_names_agree([strip_accents(first).lower()], [strip_accents(m).lower()]):
            reasons.append("middle name dropped")
        else:
            kept.append(m)
    name = " ".join([first] + kept + [last])
    # Prefer the accented form when a spelling of the same words carries accents.
    if name == strip_accents(name):
        for s in spellings:
            for w in _tidy(s).split():
                if w != strip_accents(w):
                    name = re.sub(r"\b" + re.escape(strip_accents(w)) + r"\b", w, name)
        if name != strip_accents(name):
            reasons.append("accents")
    return name, sorted(set(reasons))


def with_suffix(name, suffix):
    return f"{name} {SUFFIX_TEXT[suffix]}" if suffix else name


def suffix_of(name):
    return _split(name)[2]
