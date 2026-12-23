import "server-only";
// U.S. House results by county, read from data/standard/county/ (lib/standard/countyRecords.ts).
// Key = 5-digit county code. Margins are R-positive (repPct - demPct); shares are of the county's
// total vote. Server code imports the table from here. `npm run standard:verify-ts` checks every
// value against the generated module this replaced.
import { countyHouseResults, type HouseCountyYearResult } from "@/lib/standard/countyRecords";

/**
 * A county's House total for a year, across every district touching it.
 * samePartyNote: set when the total includes a top-two district whose two general-election
 *   candidates share a party (the D and R sums are still each candidate's true party).
 * votesKnown: false only where the whole total is an unopposed race with no count published:
 *   the shares give the 100/0 outcome and the vote figures are zeros, not counts.
 * districts: the congressional district numbers that contributed that year.
 */
export type CountyYearResult = HouseCountyYearResult;
export type CountyHouseResult = {
  state: string;
  countyName: string;
  years: Partial<Record<number, CountyYearResult>>;
};

export const countyHouseData: Record<string, CountyHouseResult> = countyHouseResults();
