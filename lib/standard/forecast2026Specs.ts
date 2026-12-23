import type { FlatSpec } from "./flatJson";

// How each frozen 2026 forecast document is cut into tables (lib/standard/flatJson.ts): which of its
// objects are keyed maps (and what the key is called), which long series stay whole in one cell, and
// the table names.
export const FORECAST_2026_SPECS: Record<string, FlatSpec> = {
  "races.json": { name: "races", maps: { "": "race_type", "{}": "race" }, tables: { "{}{}": "races" } },
  "race-cards.json": { name: "race_cards", maps: { "": "race_type", "{}": "race" }, tables: { "{}{}": "race_cards", "{}{}.polling.avg.polls[]": "race_polls" } },
  "chambers.json": { name: "chambers", maps: { "": "chamber", "{}.histogram": "dem_seats" }, tables: { "{}": "chambers" } },
  "national.json": { name: "national", maps: {} },
  "outlook.json": { name: "outlook", maps: { ".sims": "chamber", ".sims{}.histogram": "dem_seats" } },
  "history.json": { name: "history", maps: { ".races": "race" }, packed: [".races{}.m", ".races{}.p"], tables: { ".days[]": "history_days", ".races{}": "history_races" } },
  "projections.json": { name: "projections", maps: { ".races": "race_type", ".races{}": "race" }, tables: { "": "projections_summary", ".races{}{}": "projections", ".races{}{}.counties[]": "projection_counties", ".impliedGenericBallot.offices[]": "projections_implied_generic_ballot" } },
  "turnout.json": { name: "turnout", maps: { ".stateSlices": "slice_state", ".countySlice.entries": "county", ".levels": "level_state", ".levels{}.rateBy": "year", ".levels{}.competitiveness": "year" }, tables: { ".projectAll[]": "turnout_races", ".projectAll[].counties[]": "turnout_race_counties", ".countySlice.entries{}": "turnout_counties" } },
  "state-leg-chambers.json": { name: "state_leg_chambers", maps: { "": "chamber_key" }, tables: { "{}": "state_leg_chambers" } },
  "state-leg-districts.json": {
    name: "state_leg_district_file", maps: { ".chambers": "chamber_key", ".loneDistricts": "district_key" },
    tables: {
      ".chambers{}": "state_leg_district_sets", ".chambers{}.chamber[]": "state_leg_districts", ".chambers{}.chamber[].rows[]": "state_leg_district_buildup",
      ".chambers{}.chamber[].candidates2026.candidates[]": "state_leg_district_candidates", ".chambers{}.chamber[].indep.record[]": "state_leg_district_independent_record",
      ".chambers{}.popularVote[]": "state_leg_popular_vote_districts", ".loneDistricts{}": "state_leg_lone_districts", ".loneDistricts{}.rows[]": "state_leg_lone_district_buildup",
    },
  },
  "generic-ballot.json": { name: "generic_ballot", maps: { ".years[].kinds": "kind" } },
  "results-priors.json": { name: "night_priors", maps: { "": "results_office" }, tables: { "{}": "night_priors", "{}.races[]": "night_prior_races", "{}.races[].counties[]": "night_prior_counties", "{}.races[].past[]": "night_prior_past" } },
  "precinct-districts.json": { name: "precinct_districts", maps: { "": "district", "{}.precincts[].ballotsByYear": "year" } },
};

// The archive made at the lock (2026-11-03): what was published, with projected votes by county, the TPL
// fit the forecast was built on, and the state-legislature projection with every district's build-up.
export const FORECAST_2026_ARCHIVE_SPECS: Record<string, { folder: "forecast-final-2026" | "state-leg-forecast-final-2026"; file: string; spec: FlatSpec }> = {
  "archive/races.json": { folder: "forecast-final-2026", file: "races.json", spec: { name: "archive_races", maps: { "": "race_key" }, tables: { "{}": "archive_races" } } },
  "archive/counties-governor.json": { folder: "forecast-final-2026", file: "counties-governor.json", spec: { name: "archive_counties_governor", maps: { "": "race" }, tables: { "{}[]": "archive_counties_governor" } } },
  "archive/counties-senate.json": { folder: "forecast-final-2026", file: "counties-senate.json", spec: { name: "archive_counties_senate", maps: { "": "race" }, tables: { "{}[]": "archive_counties_senate" } } },
  "archive/counties-house.json": { folder: "forecast-final-2026", file: "counties-house.json", spec: { name: "archive_counties_house", maps: { "": "race" }, tables: { "{}[]": "archive_counties_house" } } },
  "archive/tpl-fit-locked.json": { folder: "forecast-final-2026", file: "tpl-fit-locked.json", spec: { name: "locked_tpl_fit", maps: { ".fit.E": "year", ".fit.beta": "state", ".fit.lean": "state", ".stateTpl": "state", ".districtTpl": "district" } } },
  "state-leg-archive/chambers.json": { folder: "state-leg-forecast-final-2026", file: "chambers.json", spec: { name: "state_leg_archive_chambers", maps: { "": "chamber_key" }, tables: { "{}": "state_leg_archive_chambers" } } },
  "state-leg-archive/districts.json": { folder: "state-leg-forecast-final-2026", file: "districts.json", spec: { name: "state_leg_archive_districts", maps: { "": "district_key" }, tables: { "{}": "state_leg_archive_districts" } } },
  "state-leg-archive/buildup.json": {
    folder: "state-leg-forecast-final-2026", file: "buildup.json",
    spec: { name: "state_leg_archive_buildup", maps: { "": "district_key" }, tuples: { "{}[]": ["year", "kind", "era", "raw", "relocated", "coverage", "presDelta", "incPts", "envPts", "moneyPts", "gapPts", "NM", "huber", "weight"] }, tables: { "{}[]": "state_leg_archive_buildup" } },
  },
};
