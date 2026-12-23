import "server-only";
// The list of districts that have a precinct analysis page, and their data. A district has one
// folder under data/precinct-districts/ for what is its own (district.json: its precincts with
// their township or city, the candidates, the 2026 race; demographics.json; finance.json) and one
// entry here. Its results are read from the site's general precinct files (./fromPrecincts.ts).
// A finance.json plus the state's money calibration switch on the projection's money term.

import type { DistrictConfig, DistrictCrosswalk, DistrictDemographics, DistrictFinance, MoneyCalibration, PrecinctDistrictData } from "./types";

import oh31Config from "@/data/precinct-districts/oh-hd-31/district.json";
import oh31Demographics from "@/data/precinct-districts/oh-hd-31/demographics.json";
import { resultsFromPrecinctFiles } from "./fromPrecincts";
import oh31Finance from "@/data/precinct-districts/oh-hd-31/finance.json";

// State legislative money calibrations (scripts/fitStateLegMoney.ts), shared by every district in the state.
import ohMoney from "@/data/precinct-districts/money/OH.json";

const DISTRICTS: Record<string, PrecinctDistrictData> = {
  "oh-hd-31": {
    config: oh31Config as unknown as DistrictConfig,
    // read on first use: the methodology pages and the sitemap ask for the config only, and their functions ship without the precinct files
    get results() { return resultsFromPrecinctFiles(oh31Config as unknown as DistrictConfig); },
    demographics: oh31Demographics as unknown as DistrictDemographics,
    // every year is on the current lines in the general precinct files, so no era is carried over here
    crosswalk: { to: "2024", method: "general precinct files", blocks: "", eras: {} } satisfies DistrictCrosswalk,
    finance: oh31Finance as unknown as DistrictFinance,
    moneyCalibration: ohMoney as MoneyCalibration,
  },
};

export function precinctDistrictSlugs(): string[] {
  return Object.keys(DISTRICTS);
}

export function getPrecinctDistrict(slug: string): PrecinctDistrictData | null {
  return DISTRICTS[slug] ?? null;
}

/** Old URLs that should land on a district page. */
export const PRECINCT_DISTRICT_ALIASES: Record<string, string> = {
  "oh-31": "oh-hd-31",
};
