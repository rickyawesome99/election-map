// Client-safe half of lib/mapSlices.ts: the slice shapes plus the office/year/level tables the
// /historical map's controls are built from. The builders (and the datasets) stay server-side.
import type { CountyRaceType } from "@/data/electionCalendar";

export type MapOffice = "president" | CountyRaceType;
export type MapLevel = "county" | "district" | "state";

export type NormalizedResult = {
  demVotes: number; repVotes: number; totalVotes: number;
  demPct: number; repPct: number; margin: number;
  votesKnown?: boolean;
  repIsDem?: boolean;
  demIsRep?: boolean;
};

export type SliceRunnerUp = { name: string; tag: string; votes: number; pct: number; lead: number };

export type SliceEntry = {
  result: NormalizedResult | null;
  special?: NormalizedResult | null;
  label?: string;
  stateAbbr?: string;
  stateName?: string;
  moreInfoHref?: string | null;
  /** State view, Senate only: the same-year special election's page, shown under "Special elections only". */
  specialMoreInfoHref?: string | null;
  /** Key into MapSlice.names for this area's race: a state abbreviation for statewide offices, a
   * district GEOID for the House. Absent where the area has no single race (House state view, a
   * county split between districts), which the hover card reads as "Democrats" / "Republicans". */
  nameKey?: string;
  /** Control view: the race (`result`'s) changed party hands — see lib/mapSlices.ts flippedRace.
   * Only on the views that offer Control (statewide offices by state, the House by district). */
  flipped?: boolean;
  /** The same for `special`. */
  specialFlipped?: boolean;
  /** The race's runner-up where that is not one of `result`'s two sides, with the winner's lead over them
   * (R-positive): the map colours by it and the hover card headlines it. `result.margin` stays R minus D. */
  runnerUp?: SliceRunnerUp;
  /** The winner never took the seat (an uncertified race), so Control leaves the area unfilled. */
  notSeated?: boolean;
};

/** Where the Control toggle shows: the level each office's seats are counted at. */
export const controlLevelFor = (office: MapOffice): MapLevel => (office === "house" ? "district" : "state");

/** Candidate surnames for the hover card, [dem slot, rep slot]; null where a slot is empty. The
 * third element, when present, is the slot (0 dem, 1 rep) that held the incumbent. */
export type SliceNames = [string | null, string | null, (0 | 1)?];

export type MapSlice = {
  level: MapLevel;
  office: MapOffice;
  year: number;
  entries: Record<string, SliceEntry>;
  /** Candidate surnames by race: state abbreviation (and "XX:S" for a same-year Senate special)
   * for statewide offices, district GEOID for the House. County entries of a statewide office
   * carry no nameKey; the map derives their state from the FIPS code. */
  names: Record<string, SliceNames>;
  aggregate: { demVotes: number; repVotes: number; totalVotes: number; demUnits: number; repUnits: number };
};

// President's underlying county data also has 2008 and 2012 — omitted to keep the year
// picker to one row; those years still show on individual county pages.
export const YEARS_BY_OFFICE: Record<MapOffice, number[]> = {
  president: [2024, 2020, 2016, 2012],
  governor: [2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018, 2017, 2016, 2015, 2014, 2013, 2012],
  senate: [2024, 2022, 2020, 2018, 2016, 2014, 2012],
  house: [2024, 2022, 2020, 2018, 2016, 2014, 2012],
};

// District/State views are built from house_statewide_results.csv, president_past_results.csv,
// etc., which only go back to 2016.
const DISTRICT_STATE_MIN_YEAR: Partial<Record<MapOffice, number>> = { president: 2012 };

export function yearsForLevel(office: MapOffice, level: MapLevel): number[] {
  const years = YEARS_BY_OFFICE[office];
  if (level === "county") return years;
  const minYear = DISTRICT_STATE_MIN_YEAR[office];
  return minYear ? years.filter((y) => y >= minYear) : years;
}

export const MAP_LEVELS: MapLevel[] = ["county", "district", "state"];
export const MAP_OFFICES: MapOffice[] = ["president", "governor", "senate", "house"];

export const mapSliceUrl = (level: MapLevel, office: MapOffice, year: number) => `/api/map/${level}/${office}/${year}`;
