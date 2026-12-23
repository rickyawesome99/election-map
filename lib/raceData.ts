import "server-only";
import * as F from "@/data/forecastData";
import type { NoElectionEntry, PastResult, PresResult, RaceForecast } from "@/data/forecastData";
import { FIPS_TO_STATE } from "@/lib/fips";
import { governorPastResults, housePastResultsFor, presidentialPastResults, senatePastResults } from "@/lib/standard/records";

// The Senate, governor and House race lists with their past results, and the presidential results
// by state. data/forecastData.ts holds the lists without results (nominees, ratings, forecast
// inputs); the results are read from data/standard/ (races and totals) and joined here. Everything
// else in that module passes through unchanged. Server code imports the lists from here.
// `npm run standard:verify-ts` checks the results against the frozen copies of the older files.
//
// Server only. A client component gets past results from its server parent as props.
export * from "@/data/forecastData";

/** A seat not up this year has no class on its entry: its next regular election gives it (2024 class 1, 2026 class 2, 2028 class 3). */
const classUpIn = (year: number) => ((((year - 2024) / 2) % 3) + 3) % 3 + 1;
/** Each state's two Senate classes, lower first: the site numbers a state's seats 1 and 2 in that order. */
const classesOf = new Map<string, number[]>();
for (const [state, seatClass] of [
  ...F.senateData.map((r) => [r.id.slice(0, 2), r.seatClass!] as const),
  ...[...F.senateNoElection, ...F.senateHoldovers].map((r) => [r.abbr.slice(0, 2), classUpIn(r.nextElection)] as const),
]) {
  const list = classesOf.get(state) ?? [];
  if (!list.includes(seatClass)) classesOf.set(state, [...list, seatClass].sort((a, b) => a - b));
}
const notUp = (r: NoElectionEntry): PastResult[] => {
  const state = r.abbr.slice(0, 2), seatClass = classUpIn(r.nextElection);
  return senatePastResults(state, seatClass, (classesOf.get(state) ?? []).indexOf(seatClass) + 1 || undefined);
};
const houseKey = (id: string): [string, number] => [FIPS_TO_STATE[id.slice(0, 2)].abbr, Number(id.slice(2))];

export const senateData: RaceForecast[] = F.senateData.map((r) => ({ ...r, pastResults: senatePastResults(r.id.slice(0, 2), r.seatClass!, r.seat) }));
export const senateNoElection: NoElectionEntry[] = F.senateNoElection.map((r) => ({ ...r, pastResults: notUp(r) }));
export const senateHoldovers: NoElectionEntry[] = F.senateHoldovers.map((r) => ({ ...r, pastResults: notUp(r) }));
export const governorData: RaceForecast[] = F.governorData.map((r) => ({ ...r, pastResults: governorPastResults(r.id.slice(0, 2)) }));
export const governorNoElection: NoElectionEntry[] = F.governorNoElection.map((r) => ({ ...r, pastResults: governorPastResults(r.abbr.slice(0, 2)) }));
export const houseData: RaceForecast[] = F.houseData.map((r) => ({ ...r, pastResults: housePastResultsFor(...houseKey(r.id)) }));
/** Districts that no longer exist, by their old id. */
export const housePastResults: Record<string, PastResult[]> = Object.fromEntries(F.formerHouseDistricts.map((id) => [id, housePastResultsFor(...houseKey(id))]));
export const presPastResults: Record<string, PresResult[]> = presidentialPastResults();

// President, Senate and governor by congressional district on each election's own lines, newest
// first and within a year president, governor, Senate: the rows of the standard's house_statewide
// store (lib/standard/districtFiles.ts), keyed by the district's four-digit id.
import { houseStatewideFileRows } from "@/lib/standard/districtFiles";
const STATEWIDE_RACE_ORDER: Record<string, number> = { President: 0, Governor: 1, Senate: 2, "Senate Special": 2 };
function buildHouseStatewide(): Record<string, F.HouseStatewideResult[]> {
  const out: Record<string, F.HouseStatewideResult[]> = {};
  const whole = (v: string) => { const n = parseInt(v, 10); return Number.isNaN(n) ? undefined : n; };
  for (const row of houseStatewideFileRows()) {
    const demPct = parseFloat(row.dem_pct) || 0, repPct = parseFloat(row.rep_pct) || 0, year = Number(row.year);
    if (!year || (!demPct && !repPct)) continue;
    const entry: F.HouseStatewideResult = { year, race: row.race.trim(), demPct, repPct };
    const dv = whole(row.dem_votes), rv = whole(row.rep_votes), tv = whole(row.total_votes);
    if (dv !== undefined) entry.demVotes = dv;
    if (rv !== undefined) entry.repVotes = rv;
    if (tv !== undefined) entry.totalVotes = tv;
    (out[row.district_id.padStart(4, "0")] ??= []).push(entry);
  }
  for (const list of Object.values(out)) list.sort((a, b) => b.year - a.year || (STATEWIDE_RACE_ORDER[a.race] ?? 3) - (STATEWIDE_RACE_ORDER[b.race] ?? 3));
  return out;
}
export const houseStatewideResults: Record<string, F.HouseStatewideResult[]> = buildHouseStatewide();
