"""prepare_blocks.py pieces.tsv pages_dir out.tsv [cells.tsv cells_out.tsv] : what recognise.py read from a block-per-precinct statement (Lapeer),
made ready for read_blocks.py. A page scanned upside down is recognised all the same, with its places reversed: it
is turned by its rows (Election Day stands above Total on an upright page). The percentage printed beside every
figure is dropped."""
import re, sys, collections
from pathlib import Path
from PIL import Image
from read_tables import keyword

P = collections.defaultdict(list)
for l in open(sys.argv[1]):
    f = l.rstrip("\n").split("\t")
    if len(f) == 7: P[f[0]].append(f)
turned = 0; flips = {}
with open(sys.argv[3], "w") as out:
    for pg, w in sorted(P.items()):
        W, H = Image.open(Path(sys.argv[2]) / pg.replace("p-", "u-")).size
        rows = sorted((int(r[2]), keyword(r[6])) for r in w if keyword(r[6]) in ("ED", "T"))
        up = sum(1 for a, b in zip(rows, rows[1:]) if (a[1], b[1]) == ("ED", "T"))
        down = sum(1 for a, b in zip(rows, rows[1:]) if (a[1], b[1]) == ("T", "ED"))
        flip = down > up
        turned += flip; flips[pg] = (flip, W, H)
        for f, x, y, ww, h, c, t in w:
            x, y, ww, h = int(x), int(y), int(ww), int(h); t = t.strip()
            if flip: x, y = W - x - ww, H - y - h
            if re.fullmatch(r"[^\d]{0,2}\d{1,3}[.,]\d\d\s?%?\W{0,2}", t): continue                 # a percentage alone
            m = re.match(r"^(\W{0,2}\d[\d,.]*?)[^\d\s]{0,2}\s+\d{1,3}[.,]\s?\d\d\s?%?\W*$", t)     # a figure and its percentage
            if m: ww, t = int(ww * len(m[1]) / len(t)), m[1]
            out.write("\t".join(map(str, (f, x, y, ww, h, c, t))) + "\n")
if len(sys.argv) > 5:                           # the single figures cells.py read, turned with their pages
    with open(sys.argv[5], "w") as out:
        for l in open(sys.argv[4]):
            f, x0, yc, x1, v = l.rstrip("\n").split("\t")
            flip, W, H = flips.get(f, (False, 0, 0))
            if flip: x0, yc, x1 = W - int(x1), H - int(yc), W - int(x0)
            if "%" in v or re.fullmatch(r"\d{1,3}[.,]\d\d", v.strip()): continue
            out.write("\t".join(map(str, (f, x0, yc, x1, v))) + "\n")
print(turned, "pages turned", file=sys.stderr)
