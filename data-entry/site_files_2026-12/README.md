# Race files as the site held them, December 2026

Frozen copies, written once on 2026-12-22; never edited. Since 2026-12-23 the standard build reads nothing in this folder. The files are what the verifiers compare the standard with, so that a record the site builds today can be shown to equal the record it held before the move.

- `races.json`: Senate, governor, U.S. House and presidential past results as `data/forecastData.ts` held them (`fedRaces`, `pres`), and the national popular-vote table (`popVote`). Read by `npm run standard:verify-ts` and `npm run standard:verify`. The build's popular-vote check reads the live table (`data/popVoteData.ts`), not this copy.
- `stateleg.json`: state legislative district results as `data/stateLegResults.ts` held them, one entry per state, year and chamber, with the map each was held on. Read by the same two verifiers.
- `special_elections.json`: the special-election list as `data/specialElections.json` held it. Read by the same two verifiers.
- `county_module_prints.json`, `district_module_prints.json`: fingerprints of the county and by-district modules taken before they were removed. Read by `npm run standard:verify-ts`.

The name `site_files_2026-12` is also a source in `data/edits/sources.csv`: the stand-in for rows whose origin was never written down.

What this means for new data: a result that changes through a source file makes the standard differ from these copies, and the verifier fails until the difference is accounted for. A figure changed by a row of `data/edits/corrections.csv` is accounted for automatically (the verifier reads `data/standard/corrections_applied.csv`). A special changed through its source file is listed by hand in `SPECIALS_CHANGED` in `scripts/standard/verify-records.ts`.

`county_house_notes.json` was here until 2026-12-23. It is a source the build reads, not a comparison copy, and is now `data-entry/county_house_notes.json`.
