import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseCsv } from "@/lib/turnout";

// The 2024 presidential and House vote in each county piece of each 2026 House district, counted from the
// precinct layer: data-entry/house_2024_pieces_2026_lines.csv, written by
// scripts/build-house-2024-on-2026-lines.py. Replaces the estimates the 2026 swing views used to mark "~"
// (a split county's presidential margin, and a redrawn district's 2024 House margin).
//
// A piece is still approximate (`approx`) where the 2026 lines come from the site's own simplified drawing
// rather than an official block file (AL OH TN LA UT, and NC-01/NC-03 with their neighbours), or where 5% or
// more of its vote sits in precincts the district line divides (split by population).

const DRAWN = new Set(["AL", "OH", "TN", "LA", "UT"]);
const NC_MOVED = new Set(["01", "03"]);
const SPLIT_LIMIT = 5;

export type HousePiece = {
  /** 2024 president, R-positive points of all votes. */
  pres: number;
  /** 2024 U.S. House, R-positive points of all votes; null unless every 2024 race the piece voted in was D vs R. */
  house: number | null;
  presTotal: number;
  houseDem: number;
  houseRep: number;
  houseTotal: number;
  approx: boolean;
};

const n = (v: string) => Number(v) || 0;
let cache: Map<string, HousePiece> | null = null;

/** Keyed "AL-01|01073": the district label and the county FIPS. */
function pieces(): Map<string, HousePiece> {
  if (cache) return cache;
  cache = new Map();
  for (const r of parseCsv(readFileSync(join(process.cwd(), "data-entry", "house_2024_pieces_2026_lines.csv"), "utf8"))) {
    const pt = n(r.pres_total), ht = n(r.ush_total);
    if (pt <= 0) continue;
    const drawn = DRAWN.has(r.state) || (r.state === "NC" && (NC_MOVED.has(r.district) || r.old_districts.split("|").some((d) => NC_MOVED.has(d))));
    cache.set(`${r.state}-${r.district}|${r.county_fips}`, {
      pres: ((n(r.pres_rep) - n(r.pres_dem)) / pt) * 100,
      house: r.ush_contested === "1" && ht > 0 && n(r.ush_dem) > 0 && n(r.ush_rep) > 0 ? ((n(r.ush_rep) - n(r.ush_dem)) / ht) * 100 : null,
      presTotal: pt,
      houseDem: n(r.ush_dem),
      houseRep: n(r.ush_rep),
      houseTotal: ht,
      approx: drawn || n(r.split_pct) >= SPLIT_LIMIT,
    });
  }
  return cache;
}

/** One county piece of a 2026 district ("AL-01", "01073"). */
export function housePiece2026(label: string, fips: string): HousePiece | undefined {
  return pieces().get(`${label}|${fips}`);
}

/** A 2026 district's 2024 House margin, counted over its pieces: only when every piece's House vote is a
 *  D-vs-R count. `approx` when any piece is. */
export function districtHouse2024(label: string): { margin: number; approx: boolean } | null {
  let d = 0, r = 0, t = 0, approx = false, any = false;
  for (const [k, p] of pieces()) {
    if (!k.startsWith(`${label}|`)) continue;
    if (p.house == null) return null;
    d += p.houseDem; r += p.houseRep; t += p.houseTotal; approx ||= p.approx; any = true;
  }
  return any && t > 0 ? { margin: ((r - d) / t) * 100, approx } : null;
}
