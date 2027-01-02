// Project 2012, Phase 8: the precinct-overlay 2012 presidential vote (store leg_pres2012_era) against the count by
// district Daily Kos Elections published (store leg_pres2012_published), wherever both hold a district of one era.
// An era whose districts disagree widely is on different lines in the two sources. Both read from the standard.
//   npx tsx --conditions=react-server scripts/project2012/check-leg-pres-2012.ts
import { legPres2012ByEraDocs, legPres2012PublishedDocs } from "@/lib/standard/districtFiles";
import { indexByNormalizedKey, lookupByDistrictCode } from "@/lib/stateLegDistrictKey";
import type { Chamber } from "@/data/stateLegDistricts";
const overlay = legPres2012ByEraDocs(), published = legPres2012PublishedDocs();
const m = (v: { demVotes: number; repVotes: number; totalVotes: number }) => 100 * (v.repVotes - v.demVotes) / v.totalVotes;
const all: number[] = [];
for (const [abbr, chs] of Object.entries(published)) for (const [ch, eras] of Object.entries(chs)) for (const [era, ds] of Object.entries(eras ?? {})) {
  const ov = overlay[abbr]?.[ch as Chamber]?.[era]; if (!ov) continue;
  const idx = indexByNormalizedKey(ds);
  const d: number[] = [];
  for (const [code, v] of Object.entries(ov)) { const p = lookupByDistrictCode(idx, abbr, ch as Chamber, code)?.["2012"]; if (p && p.totalVotes && v.totalVotes) d.push(Math.abs(m(p) - m(v))); }
  if (!d.length) { console.log(abbr, ch, era, "no district matched"); continue; }
  d.sort((a, b) => a - b); all.push(...d);
  const mean = d.reduce((a, b) => a + b, 0) / d.length;
  console.log(abbr.padEnd(3), ch.padEnd(7), era.padEnd(8), `n ${String(d.length).padStart(3)} of ${Object.keys(ov).length}`, `mean ${mean.toFixed(2)} median ${d[d.length >> 1].toFixed(2)} max ${d[d.length - 1].toFixed(1)}`, mean > 2 ? " <-- check" : "");
}
all.sort((a, b) => a - b);
console.log(`all: n ${all.length} mean ${(all.reduce((a, b) => a + b, 0) / all.length).toFixed(2)} median ${all[all.length >> 1].toFixed(2)} p90 ${all[Math.floor(all.length * 0.9)].toFixed(2)}`);
