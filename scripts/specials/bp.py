"""Shared Ballotpedia download helper for the special-election pipeline (cached, polite)."""
import os
import re
import subprocess
import time

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
RAW = os.path.join(REPO, "data-entry", "specials", "raw", "ballotpedia")
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"


def cache_path(title):
    return os.path.join(RAW, re.sub(r"[^A-Za-z0-9_.,()'-]", "_", title) + ".html")


def get(title, refresh=False, pause=2.5):
    """Page HTML for a Ballotpedia title (underscored). Empty string when the page does not exist."""
    os.makedirs(RAW, exist_ok=True)
    p = cache_path(title)
    if os.path.exists(p) and not refresh:
        return open(p, encoding="utf-8", errors="replace").read()
    url = "https://ballotpedia.org/" + title.replace(" ", "_").replace("'", "%27")
    for attempt in range(4):
        r = subprocess.run(["curl", "-sL", "-A", UA, "--max-time", "60", "-w", "\n%{http_code}", url], capture_output=True)
        body = r.stdout.decode("utf-8", errors="replace")
        code = body[-3:]
        body = body[:-4]
        if code == "200" and len(body) > 5000:
            open(p, "w", encoding="utf-8").write(body)
            time.sleep(pause)
            return body
        if code == "404":
            open(p, "w", encoding="utf-8").write("")
            time.sleep(pause)
            return ""
        time.sleep(4 * (attempt + 1))
    return ""


def strip_scripts(s):
    return re.sub(r"(?s)<(script|style).*?</\1>", "", s)
