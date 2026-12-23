import "server-only";
// Presidential results by county, read from data/standard/county/ (lib/standard/countyRecords.ts).
// Key = 5-digit county code. Margins are R-positive (repPct - demPct); shares are of the county's
// total vote. Server code imports the table from here. `npm run standard:verify-ts` checks every
// value against the generated module this replaced.
import { countyPresidentialResults, type CountyYearResult } from "@/lib/standard/countyRecords";

export type { CountyYearResult };
export type CountyPresResult = {
  state: string;
  countyName: string;
  years: Partial<Record<2008 | 2012 | 2016 | 2020 | 2024, CountyYearResult>>;
};

export const countyPresidentialData: Record<string, CountyPresResult> = countyPresidentialResults();
