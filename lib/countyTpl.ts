import "server-only";

import { countyPresidentialData } from "@/lib/countyPresidentialData";
import { calculateCountyModel, COUNTY_CHECKED_TYPES, countyHouseAnchor, leanAsOf } from "@/lib/tplCompute";
import { ABBR_TO_FIPS } from "@/lib/fips";

/** County TPL for every county of one state (fips → TPL, or null where the model has no
 * neutralized margin to rest on) — what StateCountyMap paints when `showTpl` is on. */
export function countyTplForState(stateAbbr: string): Record<string, number | null> {
  const prefix = ABBR_TO_FIPS[stateAbbr];
  const out: Record<string, number | null> = {};
  if (!prefix) return out;
  for (const fips of Object.keys(countyPresidentialData)) {
    if (!fips.startsWith(prefix)) continue;
    const calc = calculateCountyModel(fips);
    out[fips] = calc && calc.races.some((race) => race.NM != null) ? calc.tpl : null;
  }
  return out;
}

/** How far each county's TPL has moved since the elections of `sinceYear`: today's TPL minus the
 * TPL as it stood then under today's model (leanAsOf). R-positive = toward Republicans. Null where
 * the county had no TPL by then or has no graded race after it (nothing to have moved it). */
export function countyTplShiftForState(stateAbbr: string, sinceYear: number): Record<string, number | null> {
  const prefix = ABBR_TO_FIPS[stateAbbr];
  const out: Record<string, number | null> = {};
  if (!prefix) return out;
  for (const fips of Object.keys(countyPresidentialData)) {
    if (!fips.startsWith(prefix)) continue;
    const calc = calculateCountyModel(fips);
    const then = calc ? leanAsOf(calc.races, sinceYear, countyHouseAnchor(calc.races), COUNTY_CHECKED_TYPES) : null;
    const later = calc?.races.some((r) => r.year > sinceYear && r.inAggregation && r.NM != null) ?? false;
    out[fips] = calc && then != null && later ? calc.tpl - then : null;
  }
  return out;
}
