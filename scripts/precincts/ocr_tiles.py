#!/usr/bin/env python3
"""Read chosen pages of a scan again, enlarged: Vision drops lone numbers in a wide table, but finds them when the page is cut into tiles.

  python3 scripts/precincts/ocr_tiles.py OCR_PDF in.pdf first.jsonl out.tiles 2,3,4

OCR_PDF is ocr_pdf.swift compiled; first.jsonl its first read of the scan (which way each page turns). Each page is straightened, cut into
2 x 3 overlapping tiles at twice the size, read, and the words put back at their place on the page. Same line format as ocr_pdf.
"""
import json
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
NX, NY, UP = 2, 3, 2


def straight(im):
    sm = im.resize((im.size[0] // 3, im.size[1] // 3))

    def score(t):
        return np.square((np.array(sm.rotate(t, fillcolor=255)) < 140).sum(1).astype(float)).sum()
    return im.rotate(max(np.arange(-1.5, 1.51, .15), key=score), fillcolor=255)


def main():
    tool, pdf, first, out, pages = sys.argv[1:6]
    L = [json.loads(x) for x in open(first)]
    res = []
    with tempfile.TemporaryDirectory() as T:
        for p in map(int, pages.split(",")):
            if p > len(L):
                continue
            subprocess.run(["pdftoppm", "-r", "300", "-gray", "-f", str(p), "-l", str(p), pdf, f"{T}/p"], check=True, stderr=subprocess.DEVNULL)
            f = next(Path(T).glob("p*.pgm"))
            im = Image.open(f).convert("L")
            t = L[p - 1]["turn"]
            im = straight(im.rotate(-t, expand=True) if t else im)
            f.unlink()
            W, H = im.size
            w, h = int(W / NX * 1.16), int(H / NY * 1.12)
            tiles, at = [], []
            for i in range(NX):
                for j in range(NY):
                    x, y = min(i * W // NX, W - w), min(j * H // NY, H - h)
                    tiles.append(im.crop((x, y, x + w, y + h)).resize((w * UP, h * UP), Image.LANCZOS))
                    at.append((x, y))
            tiles[0].save(f"{T}/t.pdf", save_all=True, append_images=tiles[1:], resolution=300)
            subprocess.run([tool, f"{T}/t.pdf", f"{T}/t.jsonl", "300"], check=True, stderr=subprocess.DEVNULL)
            words = []
            for (x, y), l in zip(at, open(f"{T}/t.jsonl")):
                q = json.loads(l)
                if q["turn"]:
                    continue
                k = UP * (q["w"] / (w * UP))
                for z in q["words"]:
                    a = [z[0], int(z[1] / k + x), int(z[2] / k + y), int(z[3] / k), int(z[4] / k), z[5], 0]
                    if a[4] and not any(abs(a[1] + a[3] - b[1] - b[3]) < 18 and abs(a[2] + a[4] / 2 - b[2] - b[4] / 2) < 14 for b in words):  # the overlap
                        words.append(a)
            res.append(json.dumps({"page": p, "turn": t, "w": W, "h": H, "words": words, "side": []}))
    Path(out).write_text("\n".join(res) + "\n")


if __name__ == "__main__":
    main()
