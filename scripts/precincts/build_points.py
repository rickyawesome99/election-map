#!/usr/bin/env python3
"""One point per precinct, for the Bubbles view of /precincts (a circle per precinct).

The tile archives carry polygons only, and a circle layer needs a point, so this writes where each
precinct's circle sits: a point guaranteed inside its largest piece (an island precinct's circle
lands on its main part, never in the water between).

  public/precincts/points/{ST}.json   { first, pts: [lng, lat, lng, lat, …], w: [metres, …] }
                                      pts = degrees × 1e5 as integers; w = each precinct's rough width
                                      (square root of its area), so the precinct search knows how far
                                      to zoom in; both positional by pid (pid = first + i)

  python3 scripts/precincts/build_points.py            # every state with an anchor file
  python3 scripts/precincts/build_points.py DE TX      # selected states

Rebuild whenever a state's anchor layer (and so its tiles) changes.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

from shapely.geometry import shape

ROOT = Path(__file__).resolve().parents[2]
ANCHOR_DIR = ROOT / "data-entry" / "precincts" / "anchor"
ANCHORS = ROOT / "data-entry" / "precincts" / "anchors"
OUT = ROOT / "public" / "precincts" / "points"


def point_of(geom) -> tuple[float, float]:
    raw = geom
    if not geom.is_valid:
        geom = geom.buffer(0)
    if hasattr(geom, "geoms"):
        parts = [g for g in geom.geoms if g.area > 0]
        geom = max(parts, key=lambda g: g.area) if parts else geom
    for p in (geom.representative_point(), geom.centroid, raw.centroid):
        if not p.is_empty:
            return p.x, p.y
    # A degenerate shape (no area even after repair): the middle of its bounding box.
    w, s, e, n = raw.bounds
    return (w + e) / 2, (s + n) / 2


def build(st: str) -> int:
    at: dict[int, tuple[float, float]] = {}
    with open(ANCHOR_DIR / f"{st}.geojsonl") as f:
        for line in f:
            if not line.strip():
                continue
            feat = json.loads(line)
            at[int(feat["properties"]["pid"])] = point_of(shape(feat["geometry"]))
    pids = sorted(at)
    assert pids[-1] - pids[0] + 1 == len(pids), f"{st}: pids are not consecutive"
    pts: list[int] = []
    for k in pids:
        x, y = at[k]
        pts += [round(x * 1e5), round(y * 1e5)]
    meta = json.loads((ANCHORS / f"{st}.json").read_text())["precincts"]
    widths = [round((meta[str(k)]["area_km2"] ** 0.5) * 1000) for k in pids]
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / f"{st}.json").write_text(json.dumps({"first": pids[0], "pts": pts, "w": widths}, separators=(",", ":")) + "\n")
    return len(pids)


def main() -> None:
    states = [a.upper() for a in sys.argv[1:]] or sorted(p.stem for p in ANCHOR_DIR.glob("*.geojsonl"))
    total = 0
    for st in states:
        n = build(st)
        total += n
        print(f"{st}: {n:,}", flush=True)
    size = sum(f.stat().st_size for f in OUT.glob("*.json"))
    print(f"{len(states)} states, {total:,} precincts, points files {size / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
