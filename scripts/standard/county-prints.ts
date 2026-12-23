import { createHash } from "node:crypto";

// A fingerprint of a county module (the table the pages import): the counties in order, and per
// state a hash of every county's name, years and figures, in the module's own order. The four
// modules data/county*Data.ts were fingerprinted on 2026-12-22 before they were removed
// (data-entry/site_files_2026-12/county_module_prints.json); `npm run standard:verify-ts`
// fingerprints what lib/standard/countyRecords.ts builds and compares.
export type CountyModulePrints = { counties: number; countyYears: number; order: string; states: Record<string, string> };

/** Object keys in one order, so the order a row's fields were written in is not part of the fingerprint. */
const sorted = (_k: string, v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0))) : v);
const sha = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 16);

export function countyModulePrints(module: Record<string, { state: string }>): CountyModulePrints {
  const byState = new Map<string, string[]>();
  let countyYears = 0;
  for (const [fips, e] of Object.entries(module)) {
    const { years, specialYears } = e as unknown as { years?: Record<string, unknown>; specialYears?: Record<string, unknown> };
    countyYears += Object.keys(years ?? {}).length + Object.keys(specialYears ?? {}).length;
    (byState.get(e.state) ?? byState.set(e.state, []).get(e.state)!).push(JSON.stringify([fips, e], sorted));
  }
  const states: Record<string, string> = {};
  for (const st of [...byState.keys()].sort()) states[st] = sha(byState.get(st)!.join("\n"));
  return { counties: Object.keys(module).length, countyYears, order: sha(Object.keys(module).join(",")), states };
}
