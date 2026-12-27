/**
 * 2026 U.S. Senate and governor by state-legislative district, on today's lines, for the standard's
 * district layer (store leg_statewide_2026, scripts/standard/district.py).
 *
 * The figures are the ones the legislature pages already show in "Structural lean, race by race":
 * lib/stateLegDistrictRows.ts sums the state's 2026 precinct returns (public/precincts/results/{ST}/2026.json),
 * placing each precinct by its own 2026 legislative label (split precincts by each part's legislative votes)
 * and, where the chamber had no race in the precinct, by 2020 block population. This script only writes
 * them down, one file per state:
 *
 *   data-entry/state-leg-statewide-2026/{ST}.json
 *     { house | senate: { district number: { senate | senate-special | governor:
 *         { demVotes, repVotes, othVotes, totalVotes, basis, splitPct, missingPct, dLabel? } } } }
 *   data-entry/state-leg-statewide-2026/report.csv   one line per state, chamber and office
 *
 * demVotes and repVotes are the precinct file's two slots (an independent in the Democratic slot is marked
 * dLabel). A state with no certified 2026 precinct file has no file here. Rerun after a 2026 precinct rebuild.
 *
 *   npx tsx --conditions=react-server scripts/buildStateLegStatewide2026.ts            # report only
 *   npx tsx --conditions=react-server scripts/buildStateLegStatewide2026.ts --write
 */
import { mkdirSync, writeFileSync } from "fs";
import { join } from "path";
import { stateLegDistricts, type Chamber } from "../data/stateLegDistricts";
import { districtRaceRows, type DistrictOffice } from "../lib/stateLegDistrictRows";
import { normalizeDistrictKey } from "../lib/stateLegDistrictKey";

const write = process.argv.includes("--write");
const only = process.argv.slice(2).filter((a) => !a.startsWith("--")).map((s) => s.toUpperCase());
const OFFICE: Partial<Record<DistrictOffice, string>> = { USS: "senate", USSS: "senate-special", GOV: "governor" };
// --base: the same figures by the precinct file's own placement alone, without the reported-precinct placement
// (data-entry/state-leg-statewide-2026-own/); scripts/statewide/build_leg_gov_senate_2026.py compares against it.
const base = process.argv.includes("--base");
const OUT = join(process.cwd(), "data-entry", base ? "state-leg-statewide-2026-base" : "state-leg-statewide-2026");
type Cell = { demVotes: number; repVotes: number; othVotes: number; totalVotes: number; basis: string; splitPct: number; missingPct: number; dLabel?: string };

const report: string[] = ["state,chamber,office,districts,dem_votes,rep_votes,total_votes,by_population,max_missing_pct"];
let files = 0;
for (const abbr of Object.keys(stateLegDistricts).sort()) {
  if (only.length && !only.includes(abbr)) continue;
  const doc: Record<string, Record<string, Record<string, Cell>>> = {};
  for (const chamber of ["house", "senate"] as Chamber[]) {
    const roster = stateLegDistricts[abbr]?.[chamber];
    if (!roster?.length) continue;
    const number = new Map(roster.filter((d) => !d.overlay).map((d) => [normalizeDistrictKey(d.number), d.number]));
    const byKey = districtRaceRows(abbr, chamber, roster, { offices: ["USS", "USSS", "GOV"], pagesPlacement: base });
    const sums = new Map<string, { n: number; d: number; r: number; t: number; pop: number; miss: number }>();
    for (const [key, rows] of byKey) {
      const num = number.get(key);
      if (!num) continue;
      for (const row of rows) {
        const office = OFFICE[row.office];
        if (row.year !== 2026 || !office) continue;
        const d = Math.round(row.all.dem), r = Math.round(row.all.rep), o = Math.round(row.all.oth);
        if (d + r + o <= 0) continue;
        ((doc[chamber] ??= {})[num] ??= {})[office] = {
          demVotes: d, repVotes: r, othVotes: o, totalVotes: d + r + o, basis: row.basis,
          splitPct: Math.round(row.splitShare * 1000) / 10, missingPct: Math.round(row.missing * 1000) / 10, ...(row.dLabel ? { dLabel: row.dLabel } : {}),
        };
        const s = sums.get(office) ?? { n: 0, d: 0, r: 0, t: 0, pop: 0, miss: 0 };
        s.n++; s.d += d; s.r += r; s.t += d + r + o; s.pop += row.basis === "population" ? 1 : 0; s.miss = Math.max(s.miss, row.missing * 100);
        sums.set(office, s);
      }
    }
    for (const [office, s] of [...sums].sort()) report.push([abbr, chamber, office, s.n, s.d, s.r, s.t, s.pop, s.miss.toFixed(1)].join(","));
  }
  if (!Object.keys(doc).length) continue;
  files++;
  if (write) {
    mkdirSync(OUT, { recursive: true });
    writeFileSync(join(OUT, `${abbr}.json`), JSON.stringify(doc, null, 1) + "\n");
  }
}
if (write) writeFileSync(join(OUT, "report.csv"), report.join("\n") + "\n");
console.log(report.join("\n"));
console.log(`${files} states, ${report.length - 1} chamber-office lines${write ? "; written to " + OUT.slice(process.cwd().length + 1) + "/" : " (report only; --write to save)"}`);
