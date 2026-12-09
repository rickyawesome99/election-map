// Project 2012, Phase 8: the precinct-overlay 2012 presidential vote (data/stateLegPres2012ByEra.ts) against the
// published figure for the same district (data/stateLegBallot2012.ts), wherever both exist. A chamber-year whose
// districts disagree widely is on different lines in the two sources.
//   npx tsx scripts/project2012/check-leg-pres-2012.ts
import { stateLegPres2012ByEra } from "@/data/stateLegPres2012ByEra";
import { stateLegBallot2012 } from "@/data/stateLegBallot2012";
import { stateLegHistoricalMaps } from "@/data/stateLegHistoricalMaps";
import { indexByNormalizedKey, lookupByDistrictCode } from "@/lib/stateLegDistrictKey";
import type { Chamber } from "@/data/stateLegDistricts";
const all: number[] = [];
for (const [abbr, chs] of Object.entries(stateLegBallot2012)) for (const [ch, yrs] of Object.entries(chs)) for (const [y, ds] of Object.entries(yrs)) {
  const era = String((stateLegHistoricalMaps as Record<string, Record<string, Record<string, unknown>>>)[abbr]?.[ch]?.[y] ?? "current");
  const ov = stateLegPres2012ByEra[abbr]?.[ch]?.[era]; if (!ov) continue;
  const idx = indexByNormalizedKey(ds);
  const d: number[] = [];
  for (const [code, v] of Object.entries(ov)) { const p = (lookupByDistrictCode(idx, abbr, ch as Chamber, code) as { P2012?: [number, number] } | undefined)?.P2012; if (p) d.push(Math.abs(p[0] - v[0])); }
  if (!d.length) { console.log(abbr, ch, y, "no district matched"); continue; }
  d.sort((a, b) => a - b); all.push(...d);
  const mean = d.reduce((a, b) => a + b, 0) / d.length;
  if (mean > 2 || y === "2012") console.log(abbr.padEnd(3), ch.padEnd(7), y, `n ${String(d.length).padStart(3)} of ${Object.keys(ov).length}`, `mean ${mean.toFixed(2)} median ${d[d.length >> 1].toFixed(2)} max ${d[d.length - 1].toFixed(1)}`, mean > 2 ? " <-- check" : "");
}
all.sort((a, b) => a - b);
console.log(`all: n ${all.length} mean ${(all.reduce((a, b) => a + b, 0) / all.length).toFixed(2)} median ${all[all.length >> 1].toFixed(2)} p90 ${all[Math.floor(all.length * 0.9)].toFixed(2)}`);
