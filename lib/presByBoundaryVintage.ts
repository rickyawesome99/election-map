import "server-only";
// Presidential results measured on each congressional map actually used from 2016 to 2024, so a
// House race can be relocated onto today's lines by the presidential delta between the two maps.
// Read from data/standard/district/ (stores pres_by_vintage_{map}; lib/standard/districtFiles.ts).
// One figure per district (2026-12-25): where another store ranked above the vintage file holds the same
// election on the same map (the main file, the 2026-lines file), its votes are used, so a state whose map
// did not change shows no shift between "the lines used that year" and today's lines.
// A presidential-year map carries its own election; a MIDTERM map carries both neighbours, because
// a 2018 race sits halfway between 2016 and 2020 and its shift is measured with both.
//
// The 2026-lines side of the subtraction is lib/districtPresidentialData.ts.
// Percentages and margins are PERCENT OF TOTAL VOTE (third parties included); margins R-positive.
// Keys are district_id (state FIPS + district, no leading zeros) as in districtPresidentialData;
// DC's delegate district is 1198. A district number that did not exist on a map is simply absent.
import { presByVintageChosenRows } from "@/lib/standard/districtFiles";

export type BoundaryVintage = 2016 | 2018 | 2020 | 2022 | 2024;

export type VintagePresResult = {
  code: string;    // e.g. 'PA-07' AS NUMBERED ON THAT MAP
  demPct: number;
  repPct: number;
  margin: number;  // R-positive, percent of total vote
};

/** Presidential elections measured on each map. */
export const PRES_YEARS_FOR_VINTAGE: Record<BoundaryVintage, number[]> = {
  2016: [2016],
  2018: [2016, 2020],
  2020: [2020],
  2022: [2020, 2024],
  2024: [2024],
};

/** The congressional map a House election year was run on. Returns null outside the covered
 *  range; 2026 races need no relocation because 2026 IS the reference map. */
export function boundaryVintageForHouseYear(year: number): BoundaryVintage | null {
  if (year === 2016) return 2016; if (year === 2018) return 2018; if (year === 2020) return 2020; if (year === 2022) return 2022; if (year === 2024) return 2024;
  return null;
}

function build(): Record<BoundaryVintage, Record<number, Record<string, VintagePresResult>>> {
  const out = { 2016: {}, 2018: {}, 2020: {}, 2022: {}, 2024: {} } as Record<BoundaryVintage, Record<number, Record<string, VintagePresResult>>>;
  for (const r of presByVintageChosenRows()) {
    const v = Number(r.boundary_year) as BoundaryVintage;
    ((out[v] ??= {})[Number(r.pres_year)] ??= {})[r.district_id] = { code: r.district_name, demPct: Number(r.dem_pct), repPct: Number(r.rep_pct), margin: Number(r.margin) };
  }
  return out;
}

export const presByBoundaryVintage: Record<BoundaryVintage, Record<number, Record<string, VintagePresResult>>> = build();
