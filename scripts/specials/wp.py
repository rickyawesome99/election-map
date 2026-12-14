"""Shared Wikipedia raw-wikitext helper for the special-election pipeline (cached)."""
import os
import re
import subprocess
import time
import urllib.parse

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
RAW = os.path.join(REPO, "data-entry", "specials", "raw", "wikipedia")
UA = "election-data-research/1.0 (generic research client)"


def get(title, refresh=False):
    os.makedirs(RAW, exist_ok=True)
    title = title.split("#")[0].strip().replace(" ", "_")
    p = os.path.join(RAW, re.sub(r"[^A-Za-z0-9_.,()'-]", "_", title) + ".wiki")
    if os.path.exists(p) and not refresh:
        return open(p, encoding="utf-8").read()
    url = "https://en.wikipedia.org/w/index.php?action=raw&title=" + urllib.parse.quote(title)
    for attempt in range(4):
        r = subprocess.run(["curl", "-sL", "-A", UA, "--max-time", "60", "-w", "\n%{http_code}", url], capture_output=True)
        body = r.stdout.decode("utf-8", errors="replace")
        code, body = body[-3:], body[:-4]
        if code == "200":
            m = re.match(r"#REDIRECT\s*\[\[([^\]]+)\]\]", body, re.I)
            if m:
                body = get(m.group(1), refresh)
            open(p, "w", encoding="utf-8").write(body)
            time.sleep(0.4)
            return body
        if code == "404":
            open(p, "w", encoding="utf-8").write("")
            return ""
        time.sleep(3 * (attempt + 1))
    return ""


def plain(s):
    """Wikitext cell → plain text."""
    s = re.sub(r"<ref[^>/]*/>", "", s)
    s = re.sub(r"(?s)<ref.*?</ref>", "", s)
    s = re.sub(r"\{\{efn.*", "", s)
    s = re.sub(r"\[\[(?:[^\]|]*\|)?([^\]]*)\]\]", r"\1", s)
    s = re.sub(r"\{\{(?:nowrap|small|nobr)\|([^{}]*)\}\}", r"\1", s)
    s = re.sub(r"\{\{[^{}]*\}\}", "", s)
    s = re.sub(r"'''?|<[^>]+>", "", s)
    return re.sub(r"\s+", " ", s).strip()


def templates(text, prefix="election box"):
    """{{prefix …}} templates, brace-matched from each occurrence: (name, {param: value}, start)."""
    out, n = [], len(text)
    for m0 in re.finditer(r"\{\{\s*" + re.escape(prefix), text, re.I):
        i = m0.start()
        if True:
            depth, j = 1, i + 2
            while j < n - 1 and depth:
                if text[j:j + 2] == "{{":
                    depth, j = depth + 1, j + 2
                elif text[j:j + 2] == "}}":
                    depth, j = depth - 1, j + 2
                else:
                    j += 1
            body = text[i + 2:j - 2]
            parts, buf, d = [], "", 0
            k = 0
            while k < len(body):
                two = body[k:k + 2]
                if two in ("{{", "[["):
                    d += 1; buf += two; k += 2; continue
                if two in ("}}", "]]"):
                    d -= 1; buf += two; k += 2; continue
                if body[k] == "|" and d == 0:
                    parts.append(buf); buf = ""
                else:
                    buf += body[k]
                k += 1
            parts.append(buf)
            f = {}
            for part in parts[1:]:
                if "=" in part:
                    kk, v = part.split("=", 1)
                    f[kk.strip().lower()] = v.strip()
            out.append((re.sub(r"\s+", " ", parts[0]).strip().lower(), f, i))
    return out


def boxes(text):
    """Every {{Election box begin}} … {{Election box end}} run: title, section heading, candidates, total."""
    text = re.sub(r"<ref[^>/]*/>", "", text)
    text = re.sub(r"(?s)<ref.*?</ref>", "", text)
    text = re.sub(r"(?s)<!--.*?-->", "", text)
    heads = [(m.start(), m.group(2).strip()) for m in re.finditer(r"(?m)^(=+)\s*(.*?)\s*\1\s*$", text)]
    out, cur = [], None
    for name, f, pos in templates(text):
        if not name.startswith("election box"):
            continue
        if "begin" in name:
            section = [h for p, h in heads if p < pos]
            cur = {"title": plain(f.get("title", "")), "section": section[-1] if section else "", "sections": section[-3:],
                   "candidates": [], "total": None, "pos": pos}
            out.append(cur)
        elif cur is None:
            continue
        elif "candidate" in name:
            raw = plain(f.get("candidate", ""))
            votes = re.sub(r"[^\d]", "", plain(f.get("votes", "")))
            inc = r"\s*\((?:incumbent|inc\.?|i)\)"
            cur["candidates"].append({
                "name": re.sub(inc, "", raw, flags=re.I).strip(),
                "incumbent": bool(re.search(inc, raw, re.I)),
                "party": plain(f.get("party", "")),
                "votes": int(votes) if votes else None,
                "winner": "winning" in name,
            })
        elif "total" in name:
            v = re.sub(r"[^\d]", "", plain(f.get("votes", "")))
            cur["total"] = int(v) if v else None
        elif name.endswith("end"):
            cur = None
    return out
