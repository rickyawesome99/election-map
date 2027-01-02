/**
 * Builds data/redrawPresMargins.json: for every House redraw on record, the previous presidential
 * election counted on the old lines and on the new lines. It is what the House page's
 * Redistricting History shows in place of the old PVI pair, which compared two cycles' PVI and so
 * mixed the redraw with the change of baseline elections.
 *
 * Rule: a map first used in year Y is scored on the last presidential election before Y, once on
 * the lines of the cycle before (Y − 2) and once on the lines of Y. Same votes, two maps, so the
 * difference is the redraw alone and lines that did not move give zero.
 *
 *   redraw   election   old lines            new lines
 *   2016     2012       2012–14 map          2016 map
 *   2018     2016       2016 map             2018 map
 *   2020     2016       2018 map             2020 map
 *   2022     2020       2020 map             2022 map
 *   2024     2020       2022 map             2024 map
 *   2026     2024       2024 map             2026 map
 *
 * Sources. 2012–2024 maps: The Downballot's presidential results by congressional district, one
 * workbook per map (the standard's stores downballot_{map}, read through lib/standard/districtFiles.ts;
 * files data-entry/pres_by_cd_downballot/), and the 2022 map inside
 * data/presByBoundaryVintage.ts). The 2026 pair: data/presByBoundaryVintage.ts (2024 map) and
 * data/districtPresidentialData.ts (2026 map), which share a basis, so an untouched district
 * differs by exactly zero.
 *
 * Florida's 2016 redraw: the workbook leaves 2012 blank on Florida's 2016 lines, so that cell is
 * counted from precincts by scripts/build-fl-2012-pres-on-2016-lines.py (the standard's store
 * pres_2012_fl_2016; file data-entry/pres_2012_fl_2016_lines.csv).
 *
 * Margins are percent of total vote, R-positive, two decimals. A district number that did not
 * exist on the old map has `old: null`.
 *
 * Run from the project root: npm run redraw-margins
 */
import { writeFileSync } from "fs";
import { join } from "path";
import { houseDistrictInfo } from "@/data/forecastData";
import { presByBoundaryVintage } from "@/lib/presByBoundaryVintage";
import { districtPresidentialData } from "@/lib/districtPresidentialData";
import { ABBR_TO_FIPS } from "@/lib/fips";
import { downballotFileRows } from "@/lib/standard/districtFiles";

const PRES_FOR_REDRAW: Record<number, number> = { 2016: 2012, 2018: 2016, 2020: 2016, 2022: 2020, 2024: 2020, 2026: 2024 };

/** "LA-05" → "2205", the key houseDistrictInfo uses. */
function idOf(code: string): string {
  const [abbr, num] = code.split("-");
  return `${ABBR_TO_FIPS[abbr]}${num.padStart(2, "0")}`;
}

type Lines = "2012" | "2016" | "2018" | "2020" | "2024" | "fl_2016";
/** One Downballot workbook: presidential year → district id → margin. */
function readWorkbook(mapYear: number): Record<number, Record<string, number>> {
  const out: Record<number, Record<string, number>> = {};
  readRows(String(mapYear) as Lines, out);
  return out;
}

/** Adds a store's rows (the workbooks' columns) to `out`, never replacing a figure already there. */
function readRows(lines: Lines, out: Record<number, Record<string, number>>): void {
  for (const r of downballotFileRows(lines)) {
    if (r.margin === "" || r.margin == null) continue;
    (out[+r.pres_year] ??= {})[idOf(r.district)] ??= +r.margin;
  }
}

const pad = (id: string) => id.padStart(4, "0");
const fromVintage = (v: 2022 | 2024, presYear: number): Record<string, number> =>
  Object.fromEntries(Object.entries(presByBoundaryVintage[v][presYear]).map(([id, r]) => [pad(id), r.margin]));

const books = Object.fromEntries([2012, 2016, 2018, 2020, 2024].map((y) => [y, readWorkbook(y)]));
readRows("fl_2016", books[2016]);

/** Margins of `presYear` on the map in force in `linesYear`. */
function cell(linesYear: number, presYear: number): Record<string, number> | undefined {
  if (linesYear === 2014) return books[2012][presYear];
  if (linesYear === 2022) return presYear === 2020 ? fromVintage(2022, 2020) : undefined;
  // The 2026 pair stays on one basis (see header), so the 2024 map's 2024 result comes from the
  // vintage table, not the workbook.
  if (linesYear === 2024 && presYear === 2024) return fromVintage(2024, 2024);
  if (linesYear === 2026) {
    return presYear === 2024
      ? Object.fromEntries(Object.entries(districtPresidentialData).map(([id, r]) => [pad(id), r.pres24Margin]))
      : undefined;
  }
  return books[linesYear]?.[presYear];
}

type Pair = { pres: number; old: number | null; new: number };
const out: Record<string, Record<number, Pair>> = {};
const missing: string[] = [];
const r2 = (v: number) => Math.round(v * 100) / 100;

for (const [id, entries] of Object.entries(houseDistrictInfo)) {
  for (const e of entries) {
    const pres = PRES_FOR_REDRAW[e.year];
    if (!pres) continue;
    const oldM = cell(e.year - 2, pres)?.[id];
    const newM = cell(e.year, pres)?.[id];
    if (newM == null) { missing.push(`${id} ${e.year}`); continue; }
    (out[id] ??= {})[e.year] = { pres, old: oldM == null ? null : r2(oldM), new: r2(newM) };
  }
}

writeFileSync(join(process.cwd(), "data", "redrawPresMargins.json"), JSON.stringify(out) + "\n");

const pairs = Object.values(out).flatMap((y) => Object.entries(y));
const byYear: Record<string, { n: number; noOld: number; zero: number }> = {};
for (const [y, p] of pairs) {
  const b = (byYear[y] ??= { n: 0, noOld: 0, zero: 0 });
  b.n++;
  if (p.old == null) b.noOld++;
  else if (Math.abs(p.old - p.new) < 0.005) b.zero++;
}
console.log(`wrote data/redrawPresMargins.json: ${pairs.length} entries in ${Object.keys(out).length} districts`);
for (const [y, b] of Object.entries(byYear)) console.log(`  ${y}: ${b.n} entries, ${b.noOld} with no old-lines figure, ${b.zero} with no change`);
console.log(`no figure at all (${missing.length}): ${missing.join(", ")}`);
