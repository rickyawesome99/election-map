"""cells.py dir pieces.tsv out.tsv : find every ink group on each upright page (u-NNN.png) that page-level
recognition did not read as words, lay the groups of each table row out as one tight text line, recognise the
lines, and write one row per group: page, x0, ycentre, x1, value ('' when unread)."""
import sys, os, re, subprocess, collections, numpy as np
from PIL import Image
from scipy import ndimage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from delines import delined
def num(t):
    t = re.sub(r'^[\W_]*(?=\d)', "", t.strip()).rstrip(":;.,'`").replace(" ", "")
    t = t.replace("O", "0").replace("o", "0").replace("l", "1").replace("I", "1") if re.fullmatch(r"[\dOolI.,]+", t) else t
    return int(re.sub(r"[.,]", "", t)) if re.fullmatch(r"\d{1,3}([.,]\d{3})*|\d+", t) else None
OCR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ocr")
def groups(a, scale):
    ink = a < 140
    merged = ndimage.binary_dilation(ink, structure=np.ones((1, int(15 * scale))))
    lab, n = ndimage.label(merged)
    out = []
    for sl in ndimage.find_objects(lab):
        y0, y1, x0, x1 = sl[0].start, sl[0].stop, sl[1].start, sl[1].stop
        sub = ink[y0:y1, x0:x1]
        cols = np.where(sub.any(0))[0]
        if not len(cols): continue
        x0, x1 = x0 + cols[0], x0 + cols[-1] + 1
        h, w = y1 - y0, x1 - x0
        if h < 12 * scale or h > 45 * scale or w < 3 * scale or w > 200 * scale: continue
        if sub.sum() < 14 * scale * scale: continue
        out.append((x0, y0, x1, y1))
    return out
def read(path):
    out = []
    for l in subprocess.run([OCR, path], capture_output=True, text=True).stdout.splitlines():
        f = l.split("\t")
        if len(f) == 7: out.append((int(f[1]), int(f[2]), int(f[3]), int(f[4]), f[6]))
    return out
def main(d, pieces, dest):
    words = collections.defaultdict(list)
    for l in open(pieces):
        f, x, y, w, h, c, t = l.rstrip("\n").split("\t")
        if num(t) is None and len(re.findall(r"[A-HJ-NP-Za-km-np-z]", t)) >= 4 and float(c) >= 0.3 and int(w) > int(h) and int(h) < 70: words[f].append((int(x), int(y), int(x) + int(w), int(y) + int(h)))
    tmp = os.path.join(d, "_s.png")
    with open(dest, "w") as fh:
        for name in sorted(n for n in os.listdir(d) if re.fullmatch(r"p-\d+\.png", n)):
            im = delined(Image.open(os.path.join(d, "u" + name[1:])))
            a = np.array(im); scale = float(os.environ.get('TEXTSCALE') or max(a.shape) / 2200)
            G = [g for g in groups(a, scale) if not any(g[0] < w[2] + 4 and g[2] > w[0] - 4 and g[1] < w[3] and g[3] > w[1] for w in words[name])]
            G.sort(key=lambda g: (g[1] + g[3]) / 2)
            rows = []
            for g in G:
                yc = (g[1] + g[3]) / 2
                if rows and abs(yc - rows[-1][0]) < 11 * scale: rows[-1][1].append(g); rows[-1][0] = (rows[-1][0] * (len(rows[-1][1]) - 1) + yc) / len(rows[-1][1])
                else: rows.append([yc, [g]])
            Z, gap, lh = 2.0 / scale * 1.0, 80, 96
            for start in range(0, len(rows), 30):
                part = rows[start:start + 30]
                width = max(sum(int((g[2] - g[0]) * Z) + gap for g in r[1]) for r in part) + 2 * gap
                sheet = Image.new("L", (width, lh * len(part) + 40), 255)
                slots = []
                for i, (yc, gs) in enumerate(part):
                    x = gap
                    for g in sorted(gs):
                        c = im.crop((g[0] - 2, g[1] - 3, g[2] + 2, g[3] + 3))
                        c = c.resize((max(1, int(c.size[0] * Z)), max(1, int(c.size[1] * Z))), Image.LANCZOS)
                        sheet.paste(c, (x, 20 + i * lh + (lh - c.size[1]) // 2))
                        slots.append([i, x, x + c.size[0], g, []]); x += c.size[0] + gap
                sheet.save(tmp)
                for px, py, pw, ph, t in read(tmp):
                    i = int((py + ph / 2 - 20) // lh)
                    hit = [s for s in slots if s[0] == i and s[1] < px + pw and s[2] > px]
                    toks = t.split()
                    if len(toks) == len(hit):
                        for s, tk in zip(hit, toks): s[4].append(tk)
                    elif len(hit) == 1: hit[0][4].append(t.replace(" ", ""))
                    elif toks:                      # place each word by where its letters fall along the piece
                        pos, per = 0, pw / max(1, len(t))
                        for tk in toks:
                            a = t.index(tk, pos); pos = a + len(tk); mid = px + (a + len(tk) / 2) * per
                            near = [s for s in hit if s[1] - 8 <= mid <= s[2] + 8]
                            if len(near) == 1: near[0][4].append(tk)
                for s in slots:                     # a reading with more figures than the group has room for is dropped
                    g = s[3]; room = int((g[2] - g[0]) / (0.5 * (g[3] - g[1])) + 0.6)
                    s[4][:] = [v for v in s[4] if not re.fullmatch(r"[\d,.]+\W?", v) or len(v.rstrip("|!;:")) <= max(1, room)] if len(s[4]) == 1 else []
                # a group still unread is shown three times side by side; three equal readings are taken
                todo = [s for s in slots if len(s[4]) != 1]
                for a0 in range(0, len(todo), 30):
                    part2 = todo[a0:a0 + 30]
                    crops = []
                    for s in part2:
                        g = s[3]; c = im.crop((g[0] - 2, g[1] - 3, g[2] + 2, g[3] + 3))
                        crops.append(c.resize((max(1, int(c.size[0] * Z)), max(1, int(c.size[1] * Z))), Image.LANCZOS))
                    tg = 8
                    sheet = Image.new("L", (max(c.size[0] for c in crops) * 3 + 2 * gap + 2 * tg, lh * len(crops) + 40), 255)
                    for i, c in enumerate(crops):
                        for k in range(3): sheet.paste(c, (gap + k * (c.size[0] + tg), 20 + i * lh + (lh - c.size[1]) // 2))
                    sheet.save(tmp)
                    for px, py, pw, ph, t in read(tmp):
                        i = int((py + ph / 2 - 20) // lh); u = re.sub(r"[\s,.]", "", t).replace("O", "0").replace("o", "0").replace("l", "1").replace("I", "1"); n = len(u) // 3
                        if 0 <= i < len(part2) and n and len(u) == 3 * n and u.isdigit() and u[:n] == u[n:2 * n] == u[2 * n:]: part2[i][4][:] = [u[:n]]
                for i, x0, x1, g, got in slots:
                    v = got[0] if len(got) == 1 else ""
                    fh.write(f"{name}\t{g[0]}\t{(g[1] + g[3]) // 2}\t{g[2]}\t{v}\n")
            print(name, len(G), file=sys.stderr, flush=True)
main(*sys.argv[1:4])
