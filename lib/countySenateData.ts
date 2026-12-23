import "server-only";
// U.S. Senate results by county, read from data/standard/county/ (lib/standard/countyRecords.ts).
// Key = 5-digit county code. Margins are R-positive (repPct - demPct); shares are of the county's
// total vote. Server code imports the table from here. `npm run standard:verify-ts` checks every
// value against the generated module this replaced.
import { countySenateResults, type CountyYearResult } from "@/lib/standard/countyRecords";

export type { CountyYearResult };
export type CountySenateResult = {
  state: string;
  countyName: string;
  years: Partial<Record<number, CountyYearResult>>;
  /** A special election held the same year as the regular one, kept apart from it. */
  specialYears: Partial<Record<number, CountyYearResult>>;
};

export const countySenateData: Record<string, CountySenateResult> = countySenateResults();
