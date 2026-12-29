"""recognise.py dir out.tsv : turn each page upright (best of four turns, judged on a half-size copy), save it as
u-NNN.png, recognise it whole and again with the body enlarged 2x in bands, write the union.
Columns: page, x, y, w, h, conf, text."""
import sys, subprocess, re, os
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
OCR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ocr")
def ocr(path):
    out = []
    for l in subprocess.run([OCR, path], capture_output=True, text=True).stdout.splitlines():
        f = l.split("\t")
        if len(f) == 7: out.append([int(f[1]), int(f[2]), int(f[3]), int(f[4]), float(f[5]), f[6]])
    return out
def score(P):
    return sum(p[4] * len(p[5]) for p in P if p[2] > p[3] and len(p[5]) > 3)
def main(d, dest):
    tmp = os.path.join(d, "_t.png")
    with open(dest, "w") as fh:
        for name in sorted(n for n in os.listdir(d) if re.fullmatch(r"p-\d+\.png", n)):
            im = Image.open(os.path.join(d, name)).convert("L")
            small = im.resize((im.size[0] // 2, im.size[1] // 2))
            best, seen = (-1, 0), {}
            for turn in (0, 90):
                small.rotate(turn, expand=True).save(tmp)
                seen[turn] = ocr(tmp); s = score(seen[turn])
                if s > best[0] * 2: best = (s, turn)
            # the recogniser reads text standing on its head as well: in these tables the names stand left of the figures
            P0 = seen[best[1]]
            words = [p for p in P0 if p[2] > p[3] and len(re.findall(r"[A-Za-z]", p[5])) >= 6]
            figs = [p for p in P0 if re.fullmatch(r"[\d,.]+", p[5].strip())]
            lft = sum(1 for f in figs for w in words if abs((w[1] + w[3] / 2) - (f[1] + f[3] / 2)) < f[3] * 0.7 and w[0] < f[0])
            rgt = sum(1 for f in figs for w in words if abs((w[1] + w[3] / 2) - (f[1] + f[3] / 2)) < f[3] * 0.7 and w[0] > f[0])
            if rgt > lft * 1.5 and rgt >= 5: best = (best[0], best[1] + 180)
            im = im.rotate(best[1], expand=True)
            up = os.path.join(d, "u" + name[1:]); im.save(up)
            P = ocr(up)
            W, H = im.size
            band = 900
            for top in range(0, H, band - 150):
                im.crop((0, top, W, min(H, top + band))).resize((W * 2, (min(H, top + band) - top) * 2), Image.LANCZOS).save(tmp)
                for x, y, w, h, c, t in ocr(tmp):
                    x, y, w, h = x // 2, y // 2 + top, w // 2, h // 2
                    if not any(abs(q[0] - x) < 25 and abs(q[0] + q[2] - x - w) < 25 and abs(q[1] - y) < 15 for q in P):
                        P.append([x, y, w, h, c, t])
            for x, y, w, h, c, t in P:
                fh.write(f"{name}\t{x}\t{y}\t{w}\t{h}\t{c}\t{t}\n")
            print(name, len(P), best[1], file=sys.stderr, flush=True)
main(sys.argv[1], sys.argv[2])
