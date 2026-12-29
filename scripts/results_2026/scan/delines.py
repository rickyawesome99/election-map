"""delines.py in.png out.png [scale] : whiten ruled lines (long dark runs) and enlarge."""
import sys, numpy as np
from PIL import Image
def delined(im, run=70, thr=150):
    a = np.array(im.convert("L")); dark = a < thr
    kill = np.zeros_like(dark)
    for axis in (0, 1):
        d = dark if axis == 1 else dark.T
        k = np.zeros_like(d)
        c = np.cumsum(d, axis=1, dtype=np.int32)
        # a pixel is on a line if a window of `run` pixels around it is nearly all dark
        w = c[:, run:] - c[:, :-run]
        full = w >= run * 0.92
        idx = np.argwhere(full)
        for off in range(0, run, 1):
            k[idx[:, 0], idx[:, 1] + off] = True
        kill |= (k if axis == 1 else k.T)
    # widen by a pixel either side
    kk = kill.copy()
    kk[1:, :] |= kill[:-1, :]; kk[:-1, :] |= kill[1:, :]; kk[:, 1:] |= kill[:, :-1]; kk[:, :-1] |= kill[:, 1:]
    a[kk] = 255
    from scipy import ndimage
    import os
    sc = float(os.environ.get('TEXTSCALE') or max(a.shape) / 2200)
    lab, n = ndimage.label(a < thr, structure=np.ones((3, 3)))
    for i, sl in enumerate(ndimage.find_objects(lab), 1):
        h, w = sl[0].stop - sl[0].start, sl[1].stop - sl[1].start
        if (w <= 3 * sc and h >= float(os.environ.get('THINH', 45)) * sc) or (w <= 1 and h >= 10 * sc) or (h <= 3 * sc and w >= 8 * sc) or (h > 60 * sc and w < 12 * sc) or (w > 60 * sc and h < 8 * sc):
            a[sl][lab[sl] == i] = 255
    return Image.fromarray(a)
if __name__ == "__main__":
    im = delined(Image.open(sys.argv[1])); s = float(sys.argv[3]) if len(sys.argv) > 3 else 1
    if s != 1: im = im.resize((int(im.size[0] * s), int(im.size[1] * s)), Image.LANCZOS)
    im.save(sys.argv[2])
