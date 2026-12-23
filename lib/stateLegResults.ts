import "server-only";
import type { StateLegChamberResults } from "@/lib/stateLegResultTypes";
import { legislativeResults } from "@/lib/standard/records";

export type { StateLegChamberResults, StateLegDistrictResult } from "@/lib/stateLegResultTypes";

type Chamber = "house" | "senate";

/**
 * State abbreviation -> election year -> chamber -> district results, read from data/standard/
 * (races/{year}.csv and totals/{year}.csv). Server only: a client component takes the one
 * chamber it needs from public/state-leg-results/ (lib/useStateLegResults.ts).
 */
export const stateLegResults: Record<string, Record<string, Partial<Record<Chamber, StateLegChamberResults>>>> = legislativeResults();
