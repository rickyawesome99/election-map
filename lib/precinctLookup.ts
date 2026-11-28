// Which precinct a point is in, worked out in the browser from the same per-state PMTiles archive
// /precincts draws (public/precincts/tiles/{ST}.pmtiles, each state's November 2024 precinct lines).
// One range request fetches the tile over the point at the archive's deepest zoom; the tile is
// decoded and the point tested against each precinct's polygon. No map has to be on screen.
//
// The tiles are simplified to about 2 m at that zoom, so an address within a few metres of a precinct
// line can land on the wrong side of it. Client-side only.

import { PMTiles } from "pmtiles";
import { VectorTile } from "@mapbox/vector-tile";
import Pbf from "pbf";

const LAYER = "precincts"; // source-layer name written by scripts/precincts/build_tiles.py
const archives = new Map<string, PMTiles>();

export const precinctTilesUrl = (abbr: string) => `${window.location.origin}/precincts/tiles/${abbr}.pmtiles`;

type Ring = { x: number; y: number }[];

/** Even-odd test over every ring of a polygon feature: holes flip the count back, and the outer
 *  rings of a multi-part precinct never overlap. */
function contains(rings: Ring[], px: number, py: number): boolean {
  let inside = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[i], b = ring[j];
      if (a.y > py !== b.y > py && px < ((b.x - a.x) * (py - a.y)) / (b.y - a.y) + a.x) inside = !inside;
    }
  }
  return inside;
}

/** The precinct id (pid) at a point in one state, or null where no precinct covers it (open water,
 *  a gap in the state's file) or the state has no archive. Throws only on a network failure. */
export async function precinctAt(abbr: string, lat: number, lng: number): Promise<number | null> {
  let archive = archives.get(abbr);
  if (!archive) {
    archive = new PMTiles(precinctTilesUrl(abbr));
    archives.set(abbr, archive);
  }
  const { maxZoom } = await archive.getHeader();
  const n = 2 ** maxZoom;
  const rad = (lat * Math.PI) / 180;
  const xf = ((lng + 180) / 360) * n;
  const yf = ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n;
  const x = Math.floor(xf), y = Math.floor(yf);
  const tile = await archive.getZxy(maxZoom, x, y);
  if (!tile?.data) return null;
  const layer = new VectorTile(new Pbf(new Uint8Array(tile.data))).layers[LAYER];
  if (!layer) return null;
  const px = (xf - x) * layer.extent, py = (yf - y) * layer.extent;
  for (let i = 0; i < layer.length; i++) {
    const feature = layer.feature(i);
    if (feature.type !== 3 || feature.id === undefined) continue;
    if (contains(feature.loadGeometry(), px, py)) return Number(feature.id);
  }
  return null;
}
