# Race files as the site held them, December 2026

The source `site_files_2026-12` in `data/edits/sources.csv`. Frozen copies, written once on 2026-12-22; never edited.

- `races.json`: Senate, governor, U.S. House and presidential past results as `data/forecastData.ts` held them (`fedRaces`, `pres`), and the national popular-vote table (`popVote`).
- `stateleg.json`: state legislative district results as `data/stateLegResults.ts` held them, one entry per state, year and chamber, with the map each was held on.
- `special_elections.json`: the special-election list as `data/specialElections.json` held it.

The standard build (`scripts/standard/build.py`) reads these. The files they were copied from were removed from the site once every page read `data/standard/` instead. A state's rows stop coming from here when its results are rebuilt from raw sources.
