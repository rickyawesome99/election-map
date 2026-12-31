#!/usr/bin/env python3
"""Join a boundary download that comes in pieces into one file the precinct builders read (OWN_SHAPES).

  python3 scripts/precincts/merge_boundaries.py 2022 VA

Virginia 2022: the Department of Elections posted one shapefile per locality (gis100322, 2022-10-03), fetched as
Internet Archive copies by fetch_boundaries.py. Roanoke City's copy has no .shx: it is rebuilt from the .shp in a
temporary folder. Written beside the pieces as va_2022_merged.geojson (EPSG:4326).
"""
from __future__ import annotations

import glob
import os
import sys
import tempfile
import zipfile
from pathlib import Path

import geopandas as gpd
import pandas as pd
import pyogrio

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "data-entry" / "precincts" / "raw" / "boundaries"


def _read_zip(path: str) -> gpd.GeoDataFrame:
    shp = [m for m in zipfile.ZipFile(path).namelist() if m.endswith(".shp")][0]
    stem = shp[:-4]
    names = zipfile.ZipFile(path).namelist()
    if f"{stem}.shx" in names:
        return gpd.read_file(f"zip://{path}!{shp}")
    with tempfile.TemporaryDirectory() as tmp:  # no .shx in the copy: rebuild it outside the download folder
        zipfile.ZipFile(path).extractall(tmp)
        pyogrio.set_gdal_config_options({"SHAPE_RESTORE_SHX": "YES"})
        try:
            g = gpd.read_file(os.path.join(tmp, shp))
        finally:
            pyogrio.set_gdal_config_options({"SHAPE_RESTORE_SHX": None})
        print(f"  {os.path.basename(path)}: .shx rebuilt ({len(g)} shapes)")
        return g


def va_2022() -> None:
    d = RAW / "2022" / "VA" / "doe_gis100322"
    parts = []
    for f in sorted(glob.glob(str(d / "*.zip"))):
        g = _read_zip(f)
        if g.crs is None:
            g = g.set_crs(3857)
        parts.append(g.to_crs(4326))
    keep = ["CountyName", "CountyFIPS", "DistName", "DistNumber", "PrcnctNum", "PrcnctFIPS", "PrcnctName", "PrcNmeLong", "GEOID", "geometry"]
    g = gpd.GeoDataFrame(pd.concat(parts, ignore_index=True)[keep], crs=4326)
    out = d / "va_2022_merged.geojson"
    g.to_file(out, driver="GeoJSON")
    print(f"VA 2022: {len(parts)} locality files, {len(g)} precincts, {g['CountyFIPS'].nunique()} localities -> {out.relative_to(ROOT)}")


def _wkb_polygons(b: bytes):
    """Parse a (multi)polygon WKB by hand, dropping rings of fewer than four points (GEOS refuses the whole shape)."""
    import struct
    from shapely.geometry import MultiPolygon, Polygon
    pos = 0

    def u32(e):
        nonlocal pos
        v = struct.unpack_from(e + "I", b, pos)[0]
        pos += 4
        return v

    def poly(e):
        nonlocal pos
        rings = []
        for _ in range(u32(e)):
            n = u32(e)
            pts = struct.unpack_from(e + "d" * (2 * n), b, pos)
            pos += 16 * n
            if n >= 4:
                rings.append(list(zip(pts[0::2], pts[1::2])))
        return Polygon(rings[0], rings[1:]) if rings else None

    e = "<" if b[0] == 1 else ">"
    pos = 1
    t = u32(e) % 1000
    if t == 3:
        return poly(e)
    parts = []
    for _ in range(u32(e)):
        e2 = "<" if b[pos] == 1 else ">"
        pos += 5
        p = poly(e2)
        if p is not None:
            parts.append(p)
    return MultiPolygon(parts)


def _polygonal(x):
    """The polygon parts of a repaired shape (make_valid can return a collection with stray lines)."""
    import shapely
    from shapely.geometry import MultiPolygon
    if x.geom_type in ("Polygon", "MultiPolygon"):
        return x
    polys = [p for p in shapely.get_parts(x) if p.geom_type in ("Polygon", "MultiPolygon")]
    flat = [q for p in polys for q in (p.geoms if p.geom_type == "MultiPolygon" else [p])]
    return MultiPolygon(flat) if len(flat) != 1 else flat[0]


def wa_2014() -> None:
    """Secretary of State 2014 precincts: three Pierce County shapes hold a three-point ring, which GEOS will not read.
    Those rings are dropped (the rest of each shape kept) and the file written as wa_2014_valid.geojson (EPSG:4326)."""
    import shapely
    from pyogrio.raw import read
    d = RAW / "2014" / "WA" / "sos_2014"
    src = d / "Statewide_Prec_2014.zip"
    meta, _, wkb, fields = read(str(src))
    geoms, fixed = [], 0
    for b in wkb:
        try:
            geoms.append(shapely.from_wkb(b))
        except Exception:  # noqa: BLE001
            geoms.append(_wkb_polygons(b))
            fixed += 1
    g = gpd.GeoDataFrame({n: f for n, f in zip(meta["fields"], fields)}, geometry=geoms, crs=meta["crs"])
    g = g.to_crs(4326)
    g["geometry"] = [_polygonal(x) for x in shapely.make_valid(g.geometry.values)]
    out = d / "wa_2014_valid.geojson"
    g.to_file(out, driver="GeoJSON")
    print(f"WA 2014: {len(g)} precincts, {fixed} repaired -> {out.relative_to(ROOT)}")


MERGES = {("2022", "VA"): va_2022, ("2014", "WA"): wa_2014}

if __name__ == "__main__":
    MERGES[(sys.argv[1], sys.argv[2])]()
