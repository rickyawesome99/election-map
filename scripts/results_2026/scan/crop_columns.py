"""Cuts a scanned "Ballots Cast per Contest" page (300 dpi) into one enlarged picture per column and third of the page,
for a second reading: over a whole page the recogniser skips columns of short figures.
    python3 -I crop_columns.py PAGE_DIR CROP_DIR LAST_PAGE
Names are NNN_X_Y_S.png: the page, the cut's left and top edge in the page and the enlargement."""
import sys
from pathlib import Path
from PIL import Image

pages, out, last = Path(sys.argv[1]), Path(sys.argv[2]), int(sys.argv[3])
CUTS = [(200, 660), (820, 1030)] + [(x, x + w) for k in range(4) for x, w in ((1050 + 310 * k, 145), (1192 + 310 * k, 155))]
for p in sorted(pages.glob("p-*.png")):
    n = int(p.stem[2:])
    if n > last:
        continue
    im = Image.open(p).convert("L")
    for x0, x1 in CUTS:
        for y in range(600, 3100, 500):
            c = im.crop((x0, y, min(x1, im.width), min(y + 560, im.height)))
            if sum(c.histogram()[:128]) < 60:
                continue
            c.resize((c.width * 3, c.height * 3), Image.LANCZOS).save(out / f"{n:03d}_{x0}_{y}_3.png")
