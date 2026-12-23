import "server-only";
// Governor results by county, read from data/standard/county/ (lib/standard/countyRecords.ts).
// Key = 5-digit county code. Margins are R-positive (repPct - demPct); shares are of the county's
// total vote. Server code imports the table from here. `npm run standard:verify-ts` checks every
// value against the generated module this replaced.
import { countyGovernorResults, type CountyYearResult } from "@/lib/standard/countyRecords";

export type { CountyYearResult };
export type CountyGovernorResult = {
  state: string;
  countyName: string;
  years: Partial<Record<number, CountyYearResult>>;
};

export const countyGovernorData: Record<string, CountyGovernorResult> = countyGovernorResults();
