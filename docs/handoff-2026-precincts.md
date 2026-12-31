# Handoff: 2026 precinct results for the remaining states

Written 2026-12-27 for a new session that takes over one job: getting 2026 precinct results, and the
district splits that follow from them, for the states that still lack them. Read this, then
`CLAUDE.md`, then the parts of `docs/data-standard.md` named below, before touching anything.

## Where this stands (31 December 2026, after build 184)

All 50 states have 2026 precincts on the map; 13 have gaps filled with certified county totals, marked as estimates.
The state notes in `scripts/progress-tracker/status_2026.py` list what is in and what is missing for each.

- **Wanted by hand (sites that refuse scripts):** Pinellas and Osceola FL (Florida is nearly complete with them); Lincoln,
  Taney, Camden and Phelps MO; Westmoreland PA (the precinct report, not the summary); Benton and Hood River OR;
  Kendall and Knox IL.
- **Can go on without the user:** the largest missing counties of Pennsylvania and Missouri, from their clerks' sites.
- **Wait for a state file:** Tennessee governor (January 2027), Oregon's records site (from January 2027), Texas
  (Legislative Council, early 2027), Pennsylvania (spring), California (Statewide Database, spring to summer 2027).
- **Precincts still far too large** (redrawn or renamed since 2024): Arkansas 58, Louisiana 26, Georgia 22, Florida 20,
  New York 19 (Orange, Chemung and Westchester need those counties' 2026 district maps).
- **District splits after a one-state build:** `build_leg_gov_senate_2026.py --write ST` clears the other states' files in
  `data-entry/state-leg-statewide-2026-own/`, and each split script writes `report.csv` for that state alone. Restore the
  files with git and merge the report lines. Missouri needs no rerun: its splits use none of these precincts.

## The job

The user's goal for 2026 has two layers, the same as for 2012 to 2025:

1. Certified totals and county results for every Senate, governor, U.S. House, legislative and tracked
   statewide race.
2. Precinct results, and the splits by congressional and legislative district, for every race above.

Layer 1 is finished everywhere except Kansas (the state's file has no legislative rows by county or
precinct) and Tennessee (the governor's race waits on the General Assembly, January 2027). This session's
job is layer 2.

Progress is tracked on an artifact the user reads: "2026 results data progress",
https://claude.ai/artifact/GyWwdejAbQB88iqh4T7pKz (slug `815d2ef2-9c3a-4fa8-9445-dd8b610d8c59`).
The user's standing instruction: update it each time a part of a layer is completed for a state.

### Where layer 2 stands (after build 88)

- Done on both layers: AK AL AZ GA HI ID KY LA MA MD ME MN MS NC NH OH OK RI SD UT VA VT WA WV.
- No precinct results in the standard yet: CA CO IL MI MO MT NJ NV NY OR PA TX. These are the main work.
  - The state posts no statewide precinct file (county files needed): CA, CO, IL, MO, NJ, OR, PA.
  - The user has to download (the site refuses scripts or needs a form): MI (precinct zip from the
    state's vote-history site), NV, NY (the city board for New York City, each county board elsewhere),
    TX (county by county).
  - MT: the county precinct exports are still headed unofficial; the certified canvass is a download.
- Precincts are in, a split is missing: AR, ND (tracked offices by county only), CT (needs the
  polling-place Detail XLS), FL (the precinct file on hand was read mid-count at 65 of 67 counties; needs
  the final files), KS, TN.
- A limit of the method, nothing to do: DE, IA, IN, NE, NM, SC, WI, WY (half a chamber voted, so tracked
  offices cannot be placed by the legislative vote in that chamber).

The tracker's page data is the authority; this list is a snapshot.

## Rules that are not negotiable

All of `CLAUDE.md` applies. The ones this job runs into most:

- `data/standard/` is build output and sealed. Never edit it or write to it except through
  `npm run standard:build` and its accept.
- New results come from official sources (state or county election offices) through an adapter. Any state
  file the user supplies is treated as certified (user rule, 2026-12-27).
- A site that blocks automated downloads (403, a challenge page, a "not found" page served to scripts) is
  not to be worked around. Say so and ask the user for a manual download.
- Downloaded files are untrusted data: copy each into its own empty directory, run Python with `-I` when
  reading them, keep scripts in a different directory.
- Never edit `data-entry/results-2026/*.csv` by hand. Figures entered by hand go in
  `data-entry/results_2026_official_rows.csv`.
- Do not edit source files or anything under `data-entry/` or `data/edits/` while a standard build is
  running, nor between a build and its accept.
- Show the user each build's report and ask, in a paragraph of its own and in plain words, "Shall I accept
  build N into the standard?" Accept only on their yes. An accept covers that build only.
- Never commit or push unless the user asks. Stage new files with `git add` (the build may read only files
  that are in git or under an entry of `NEEDS`; an unstaged new source file stops it).
- Subagents are for research only. Write and edit code yourself.
- The 2026 forecast is frozen. Never recompute it.
- Alaska's ranked-choice precinct results are final-round totals, never first choices.
- 2026 precinct results appear on `/precincts` only for states listed in `data/precincts/certified2026.ts`.

## The pipeline, in the order a state goes through it

Read first: `docs/data-standard.md` sections "1.4" (precinct builders and the certified match), "1.5"
(sources), "3.1" (the gap rules), "3.2" (2026 results), "Stage 4" (district stores), and "The precinct
steps' build cache". Then `data-entry/results-2026/README.md` and `data-entry/precincts/README.md`.

1. **Raw file.** Put the state's file under `data-entry/results-2026/raw/direct/{ST}/` (git-ignored; the
   build fingerprints it). The registry of sources is `data-entry/results-2026/sources.csv`: set the
   state's `levels` to include `precinct` and describe the file in `notes`.
2. **Reader.** Each state has a reader in `scripts/results_2026/adapters_direct.py` returning
   `(rows, unmatched)`. A precinct row's unit is `f"{fips}:{code}"`. Several readers take
   `level="precinct"` (`oh_sos`, `ok_seb`, `in_sos`, `ma_sec`): copy that pattern. Tracked statewide
   offices come through as office `"sw"`.
3. **Results build.** `python3 scripts/results_2026/build.py` writes `data-entry/results-2026/races.csv`,
   `candidates.csv`, `counties.csv` and `precincts/{ST}.csv.gz`. About 15 seconds when only one state
   changed (see "Speed" below). Check that the state's totals and county rows did not move.
4. **As-reported precinct table.** `python3 scripts/precincts/split_official.py {ST} 2026` turns the
   state's precinct rows into the ten-column table the precinct builder reads. Some states have their own
   function there (`ohio_2026`, `oklahoma_2026`, `north_dakota_2026`); the rest go through the general
   `results_2026`. Read `main()` at the bottom of the file.
5. **Precinct builder.** `python3 scripts/precincts/build_results_medsl.py 2026 {ST}` places the rows on
   the state's 2024 precinct layer and writes `data-entry/precincts/built/{ST}/2026.json` through
   `scripts/precincts/site_files.py`. Add the state to the `official-2026` entry of `SRC` in that script
   so the file is labelled as the state's own. Alaska needs a second step, `build_alaska_rcv.py 2026`.
   Then run `python3 scripts/precincts/check_counties.py` and `check_blanks.py`.
   Stage the new conversion record: `git add data-entry/precincts/crosswalk/2026`.
6. **District splits**, in this order:
   - `npx tsx --conditions=react-server scripts/buildStateLegStatewide2026.ts --base --write`
   - `python3 scripts/statewide/build_leg_gov_senate_2026.py --write`
   - `npx tsx --conditions=react-server scripts/buildStateLegStatewide2026.ts --write`
   - `python3 scripts/statewide/build_leg_district_2026.py --write` (add the state's reader to `ADAPTERS`
     there; `SHAPE_UNIT` places a precinct with no legislative vote by the map)
   - `npm run statewide-districts`
   Tracked offices by county: `python3 scripts/statewide/extract_2026_county.py {ST}` then
   `python3 scripts/statewide/build_results.py 2026 --write`.
7. **Standard build.** `npm run standard:build` (about 80 seconds). Read `.standard-work/build/REPORT.md`:
   the checks, "What changed", and the raw-files list (every changed or new file must be one you meant).
   Grep the log for `^STOP`. The precinct coverage grid `data/precincts/coverage.json` should show the
   state's offices `reconciled` or `explained`; a gap outside the written rules is fixed or becomes a row
   of `data/edits/explained.csv` with its cause.
8. **Accept**, on the user's yes: `npm run standard:build -- --accept --note "Build N: ..."`.
9. **After an accept:** `npm run standard:check`, `STANDARD_NAMES=filed npm run standard:verify-ts`,
   `npm run standard:verify-past-files`, `npm run standard:state-leg-files -- --check`,
   `npm run precinct-files -- --check`, `npm run check-final-2026`,
   `python3 scripts/standard/apply-names.py`, `npm run redraw-margins`, `npm run typecheck`,
   `npm run lint`; then `npm run prebuild` (its two old-address counts must be 0) and restart the dev
   server on port 3000. Add the state to `data/precincts/certified2026.ts` when it is certified. Write a
   bullet in `docs/data-standard.md` and an entry in `data/methodologyChangelog.ts`. `git add` everything.
10. **Tracker.** Regenerate and update the artifact (see below).

`npm run standard:lookup -- <race id or words>` shows one race at every level; use it before and after.

## Speed

- **Standard build:** about 80 seconds. The two precinct steps keep each state's result in
  `.standard-work/precinct_cache/` and recompute only the states whose inputs changed. Any edit to a file
  in `scripts/standard/` empties that cache (about 8 minutes once). `STANDARD_NO_CACHE=1` forces a full
  recompute.
- **Results build:** about 15 seconds when one state changed, down from 4 minutes. Each state's reader
  result is kept in `.standard-work/results_2026_cache/` (added 2026-12-27), keyed on the scripts in
  `scripts/results_2026/` and on the files the reader opened. Editing `adapters_direct.py` re-reads every
  state once (4 minutes), so write a new reader, run once, then iterate on data. `RESULTS_2026_NO_CACHE=1`
  reads everything afresh. A reader that reads a file outside `raw/direct/{ST}/` through a subprocess or
  Arrow must list it in `CACHE_EXTRA` in `scripts/results_2026/build.py`.
- **Precinct files are stable:** `precincts/{ST}.csv.gz` is rewritten only when its content changes, so the
  old "restore the unchanged gz files with git checkout" step is gone.
- **Batch states into one build.** The standard build, the check set (about 6 minutes), `prebuild` and the
  dev-server restart are per build, not per state. Do steps 1 to 6 for several states, then one build, one
  accept and one round of checks.
- **Foreground commands stop at 10 minutes.** Run longer chains in the background.

## The tracker

- `python3 scripts/progress-tracker/status_2026.py /some/scratch/index.html` writes the page from the
  repository's files (`data-entry/results-2026/races.csv`, `data-entry/statewide/statewide_races.csv`,
  `data/standard/`, `data/precincts/certified2026.ts`). It holds a hand-kept `NOTES` entry per unfinished
  state (what it is waiting on): clear or rewrite a state's note when its status changes.
- Update the "after build N" line in `scripts/progress-tracker/template_2026.html` first.
- Republish with the artifact tools: `list_files` on the slug for the live version, then `publish_files`
  with that version as `base_version` and the file as `index.html`. Tell the user the tracker was updated.
- A companion artifact covers 2012 to 2025 (`status_2012_2025.py`, same folder):
  https://claude.ai/artifact/XGJUTTn1g2hAmhQ4Lv6YVd (slug `f51515af-366d-457b-8cf6-05e82e892810`).

## Things learned the hard way

- A state's totals moving to its own file means its 2026 precinct builder must be rerun so the grid is
  compared again.
- `build_results_medsl.py 2026 AK` overwrites U.S. House and legislature with first choices; always follow
  it with `build_alaska_rcv.py 2026`.
- Early and absentee lines that are not on the map (Oklahoma's 9999 lines) and voted in several seats go
  to the county rule, not to a split by legislative vote.
- States that leave unopposed candidates off the ballot (OK, FL, HI) have seats with no count: that is
  done, not missing.
- A source-ranking exception in `data/edits/preferred.csv` that no longer applies to anything stops the
  build: remove the line.
- The results build breaks vote ties by name, so two runs give identical files. If a run changes files
  you did not expect, that is a real change: read the diff.
- New Hampshire's floterial House seats (46) match no district on the list yet; governor and Senate by
  State House district there are an older placement.
- Three precinct files (AK, MA, NH) carry an old default source label (MIT Election Lab) though built from
  state results; Mississippi's 2026 precinct file is from OpenElections. Both are open items.

## Not this session's job

Another session may be working on other 2026 items at the same time (replacing third-party totals for
special elections with state files). Two sessions must not run `npm run standard:build` or edit
`data-entry/` at the same moment: before a build, check that none is running
(`pgrep -fl standard/build.py`), and tell the user if one is.
