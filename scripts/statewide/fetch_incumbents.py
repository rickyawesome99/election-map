"""Wikipedia pages behind the incumbent marks of the tracked statewide races.

    python3 scripts/statewide/fetch_incumbents.py          fetch what is not cached yet

For every state and year with a race in data-entry/statewide/statewide_races.csv, finds the
Wikipedia articles titled "{year} {State} ..." (state elections page and each office's own page)
and saves their wikitext in scripts/statewide/raw/wiki_incumbents/ (gitignored). The marks
themselves are read by build_incumbents.py.
"""
import csv, json, os, re, sys, time, urllib.error, urllib.parse, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
RAW = os.path.join(HERE, "raw", "wiki_incumbents")
API = "https://en.wikipedia.org/w/api.php"
UA = "statewide-incumbent-check/1.0 (research script; python-urllib)"
STATES = {"AL":"Alabama","AK":"Alaska","AZ":"Arizona","AR":"Arkansas","CA":"California","CO":"Colorado","CT":"Connecticut","DE":"Delaware","FL":"Florida","GA":"Georgia","HI":"Hawaii","ID":"Idaho","IL":"Illinois","IN":"Indiana","IA":"Iowa","KS":"Kansas","KY":"Kentucky","LA":"Louisiana","ME":"Maine","MD":"Maryland","MA":"Massachusetts","MI":"Michigan","MN":"Minnesota","MS":"Mississippi","MO":"Missouri","MT":"Montana","NE":"Nebraska","NV":"Nevada","NH":"New Hampshire","NJ":"New Jersey","NM":"New Mexico","NY":"New York","NC":"North Carolina","ND":"North Dakota","OH":"Ohio","OK":"Oklahoma","OR":"Oregon","PA":"Pennsylvania","RI":"Rhode Island","SC":"South Carolina","SD":"South Dakota","TN":"Tennessee","TX":"Texas","UT":"Utah","VT":"Vermont","VA":"Virginia","WA":"Washington","WV":"West Virginia","WI":"Wisconsin","WY":"Wyoming"}
SKIP = re.compile(r"United States (House|Senate|presidential)|presidential (primary|caucus)|House of Representatives election|State Senate election|Senate election|Assembly election|legislat|ballot|Proposition|Amendment|Question|Measure|referendum|mayoral|football|basketball|baseball|season|team|tornado|flood|wildfire|shooting|protest|primary$|Democratic Party|Republican Party|convention|County|city council|Initiative", re.I)

def get(params):
    """One request at a time, well under Wikipedia's limit; a 429 is waited out for as long as it asks."""
    url = API + "?" + urllib.parse.urlencode({**params, "format": "json", "formatversion": "2", "maxlag": "5"})
    for attempt in range(8):
        time.sleep(2.5)
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=60) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            err = e
            wait = int(e.headers.get("Retry-After") or 0) if e.code == 429 else 0
            time.sleep(max(wait, 120 if e.code == 429 else 10))
        except Exception as e:  # noqa: BLE001
            err = e
            time.sleep(10)
    raise err

def state_years():
    out = set()
    with open(os.path.join(ROOT, "data-entry", "statewide", "statewide_races.csv")) as f:
        for r in csv.DictReader(f):
            out.add((r["state"], int(r["year"])))
    return sorted(out)

def main():
    os.makedirs(RAW, exist_ok=True)
    for st, year in state_years():
        path = os.path.join(RAW, f"{st}_{year}.json")
        if os.path.exists(path):
            continue
        name = STATES[st]
        # Every article whose title starts "{year} {State} " (a prefix listing: the search endpoint is rate-limited hard).
        titles, cont = [], None
        while True:
            q = {"action": "query", "list": "allpages", "apprefix": f"{year} {name} ", "aplimit": "500", "apfilterredir": "nonredirects"}
            if cont:
                q["apcontinue"] = cont
            d = get(q)
            titles += [h["title"] for h in d["query"]["allpages"]]
            cont = d.get("continue", {}).get("apcontinue")
            if not cont:
                break
        titles = [t for t in titles if re.search(r"election", t)]
        keep = [t for t in dict.fromkeys(titles) if t.startswith(f"{year} {name} ") and not SKIP.search(t)]
        pages = {}
        for i in range(0, len(keep), 20):
            d = get({"action": "query", "prop": "revisions", "rvprop": "content", "rvslots": "main", "redirects": "1", "titles": "|".join(keep[i:i + 20])})
            for p in d["query"].get("pages", []):
                if p.get("revisions"):
                    pages[p["title"]] = p["revisions"][0]["slots"]["main"]["content"]
        with open(path, "w") as f:
            json.dump(pages, f)
        print(st, year, len(pages), "pages:", "; ".join(sorted(pages))[:300], flush=True)

if __name__ == "__main__":
    main()
