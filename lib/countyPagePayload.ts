// Everything a county page renders, precomputed per county by scripts/buildCountyPages.ts
// (lib/countyPageBuild.ts holds the computation). Types only: nothing here pulls a data module in,
// so components/county/CountyProfile.tsx can draw it in the browser.

import type { DetailInfoItem, DetailPastResult } from "@/components/PastResultsSections";
import type { CountyDemographics } from "@/data/countyDemographics";
import type { CountyTurnoutYear } from "@/lib/countyTurnoutTypes";
import type { CountyPageData } from "@/components/tpl/types";

/** "How X compares": the county's TPL beside its state's and the median state's, and every county in the state. */
export type CountyCompareData = {
  countyTpl: number;
  stateTpl: number;
  nationalTpl: number;
  /** The state's counties with a TPL, sorted most D to most R. */
  peers: { fips: string; tpl: number; name: string }[];
};

export type CountyPagePayload = {
  fips: string;
  stateAbbr: string;
  stateName: string;
  /** The bare name ("Franklin"). */
  countyName: string;
  /** County / Parish / Borough. */
  areaLabel: string;
  /** Past Race Results, newest first, each with its swing from the same race type's previous row. */
  results: DetailPastResult[];
  /** The county's result in each tracked state office below governor, newest first; empty where the state has none on file. */
  stateOffices: DetailPastResult[];
  /** County TPL; null when the model has no countywide rows (Kalawao, DC). */
  tpl: number | null;
  /** The 2020→24 presidential shift net of the environment; null without the three years. */
  trendLast: number | null;
  facts: DetailInfoItem[];
  description: string | null;
  demographics: CountyDemographics | null;
  turnout: CountyTurnoutYear[];
  compare: CountyCompareData | null;
  /** The County TPL section's rows (lib/modelSlices.ts countyModelSlice). */
  tplSlice: CountyPageData | null;
};
