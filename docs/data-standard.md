# Data standard

The plan and rules for holding every election result in one format. Decided 2026-12-22.
The full write-up with diagrams is the "Election data map" artifact; this file is the working copy of its rules.

## Folders

```
data-entry/              raw sources and working files; results pages read data/standard/ (the readers still on working files are listed under phase 7)
data/standard/           OUTPUT. Written only by the build. Never edited by hand.
  codes.csv              offices, parties, rounds, types
  candidates.csv         one row per person
  candidate_aliases.csv  old page addresses -> current id (checked copy of the edits file)
  races/{year}.csv       one row per race
  totals/{year}.csv      certified votes per candidate per round
  aggregates/{year}.csv  state and national sums by office (state = US for national)
  county/{year}.parquet
  district/{year}.parquet
  precinct/{year}/{ST}.parquet            as reported, on that year's own precincts
  precinct_converted/{year}/{ST}.parquet  the same votes on the base (2024) precinct lines
  places/
    counties.csv
    districts.csv        every district on every map
    precincts/{ST}.parquet
    precincts_reported/{year}/{ST}.parquet
    precinct_crosswalk/{year}/{ST}.parquet
    county_districts.csv
  raw_files.csv          fingerprint of every file under data-entry/
  checks.json            latest cross-check report
  race_aliases.csv       every old race key -> race id
  changes.csv            log of every accepted change
  sealed.csv             every file in the folder with its size and hash (the seal)
data/edits/              the ONLY files edited by hand
  sources.csv            every source, its kind and licence
  preferred.csv          exceptions to the source ranking
  district_stores.csv    the ranking of the by-district stores: which one holds a district's figure
  corrections.csv        fixes, each with evidence
  row_sources.csv        the known source of rows held under the stand-in source
  candidate_names.csv    every spelling -> one person
  candidate_aliases.csv  old page addresses -> current id
  candidate_rulings.csv  same person / different people rulings, with the evidence
  party_assignments.csv  researched parties (nonpartisan ballots, yes/no questions)
data/forecast-2026/      the frozen 2026 forecast as flat files keyed by race id
.standard-work/          untracked: staging builds, saved page text, baselines
```

## Columns

| File | Columns |
|---|---|
| races | `race_id, year, date, state, office, district, post, seats, type, deciding_round, total_votes, status, certified, note` |
| totals | `race_id, round, candidate_id, candidate, name_as_filed, party, party_label, slot, votes, incumbent, winner, source` |
| aggregates | `year, state, office, party, votes, seats_won, races, races_contested` |
| county, district, precinct, precinct_converted | `race_id, round, place_id, map, candidate_id, candidate, party, slot, votes, estimated, source` (`map` only for districts; as-reported precinct also has `mode`) |
| codes | `kind, code, state, label, note` (kinds: office, office_name, party, slot, type, round, status, mode, source_kind, state) |
| candidates | `candidate_id, name, states, first_year, last_year` |
| edits/candidate_names | `spelling, state, candidate_id, basis, evidence` |
| edits/candidate_aliases | `old_id, candidate_id, since` |
| edits/candidate_rulings | `state, spelling_a, spelling_b, ruling, evidence` (`ruling` = same or different; `state` "AK+MA" for one name in two states) |
| edits/party_assignments | `race_id, candidate_id, party, basis, evidence` |
| edits/corrections | `id, date, level, race_id, round, place_id, candidate, source, old, new, why, evidence` |
| edits/sources | `source, publisher, kind, state, years, url, retrieved, licence, note` |
| edits/row_sources | `level, office, year, type, states, districts, round, places, source, basis` |
| edits/preferred | `level, state, year, office, source, why` |
| races/source_choices | `level, race_id, round, kept, set_aside, why, figures_differ, note` |
| sources_in_use | `level, office, year, state, source, kind, races, rows` |
| places/counties | `county_id, state, name, kind` |
| places/districts | `district_id, map, state, office, number, seats, first_year, last_year` |
| places/precincts | `precinct_id, state, county_id, name, map, house, state_house, state_senate, share` |
| places/precincts_reported | `reported_id, year, state, county_id, name, kind, source_code, boundary_source` |
| places/precinct_crosswalk | `reported_id, year, precinct_id, share, method` |
| places/county_districts | `county_id, district_id, map, share` |

One results row = one candidate's votes in one place in one round of one race.

## Ids and codes

- **Race:** `2022-AL-senate`, `2024-OH-house-15`, `2024-OH-state_house-12`, `2020-GA-senate-special`, `2014-AL-attorney_general`, `2012-WI-governor-recall`, `2024-WA-state_house-1-post1`.
- **District:** `OH-house-15`, `OH-state_house-12`, `MN-state_house-34A`, `NH-state_house-BE1`, `MA-state_house-1st_Bristol`. No leading zeros; a space becomes `_`. At-large congressional districts are number 1. `map` = first election year the lines were used; a map already in use in 2012 is labelled 2012 (or the year the calendar gives it).
- **County:** 5-digit code as text. Connecticut uses the eight old counties; Alaska uses one fixed set of borough codes.
- **State:** two letters. **Precinct:** the existing numeric id. **Reported precinct:** `2020-42001-ABBOTTSTOWN`.
- **Office:** `president senate governor house state_house state_senate attorney_general` and the other statewide offices. One code per office whatever a state calls it (`treasurer` covers State Treasurer, Treasurer of State, General Treasurer); the state's own name is an `office_name` row in `codes.csv`. The mapping is `OFFICE_SYNONYMS` in `scripts/standard/ids.py`. Nebraska's one chamber is `state_senate`.
- **Party:** `D R I L G O`. **Slot:** `D R O`, the side a candidate counts on in a two-way comparison (Dan Osborn: party I, slot D).
- **Type:** `regular special recall retention`. **Round:** `general runoff primary rcv_first rcv_final question replacement`.
- **Status:** `contested uncontested no_count`. **Mode:** `total election_day early absentee provisional`.
- **Year** is the race's year: Georgia's January 2021 runoff is in the 2020 files.
- Files are divided by year, never by office. Precinct files also by state.

## Rules

- Only votes are stored, as plain whole numbers. Percentages and margins are computed: **lean** = R minus D over all votes (swing, models); **margin** = first minus second (printed).
- `total_votes` = each candidate's votes plus other votes: votes cast in the race. Blank ballots are not tracked.
- Blank = not known; `0` = counted and zero.
- The deciding round is the result shown (a runoff is the entry everywhere).
- Uncontested seats count. Specials on the regular election day are in that day's sums; others are not.
- Certified write-ins (rule, 2026-12-24). A write-in candidate whom the state's certified canvass lists by name with a party (Democratic, Republican, Libertarian, Green) is a line of the race with that party, even where that makes an unopposed race contested. Independent and no-party write-ins, and unnamed write-in or scattering totals, are not entered. Entered from the canvass in hand; Arizona 2022 and 2024 follow it.
- Sums are by party, not slot.
- **Candidates:** one standard name per person, the name they are commonly known by (first + last, or nickname + last; no middle names, initials or titles). Every source spelling routes to it through `candidate_names.csv`; the site shows only the standard name. `candidate_id` is the slug of the standard name and is the page address; shared names get a distinguishing ending. Old addresses redirect through `candidate_aliases.csv`. Never merge two spellings on the name alone: exact match, then safe automatic match (accents, punctuation, case, spacing), then likely match held for the user's ruling, then new person.
- **New York party lines:** a candidate's votes on every line are summed under their main party.
- **Nebraska:** party from endorsement research, in `party_assignments.csv`.
- **Numbered seats** (WA positions, ID A/B, WV Senate): each seat is its own race with `post` set and `seats` 1; the district stays one place.
- **Vote-for-several races** (AZ, MD, NH, NJ, ND, SD, VT, WV House to 2020): one race, `seats` = number elected, `total_votes` counts votes not voters. Lean: summed R minus D when slates are equal; average nominee against average nominee when they are not. Printed margin is the party lean. Left out of candidate ratings.
- **Recalls:** head to head is a normal race with type `recall`. Yes/no is one race with a `question` round (No on the official's party side) and a `replacement` round (no lean).
- **Source ranking:** `state_certified` > `county_official` > `state_unofficial` > `compiled` (MEDSL, VEST, RDH, OpenElections, Klarner, Downballot) > `press` (AP, Wikipedia). Exceptions go in `preferred.csv`. The build applies the ranking where two sources hold the same race and round, and records each choice in `races/source_choices.csv` (see "1.5").
- **Corrections** name their evidence and are tied to a source and an old value; they are set aside when that source or value changes. Levels the build applies: `total` and `county`. `candidate` is a standard name, `slot D` / `slot R` / `slot O` (every row on that side), or `all votes`. A correction whose figure already equals `new` is "on file"; one whose figure equals `old` is applied by the build; any other is set aside and listed in the report.

## Checks (every build)

- Race line: candidates' votes add up to `total_votes`. Stops the build.
- Counties and precincts add up to the race total, in both directions. Stops the build (since 2026-12-25, step 3.5): a gap is closed, falls under a written rule, or is a row of `data/edits/explained.csv`.
- Districts add up to the certified total. Reported with the gap.
- Every id and code exists in its list. Stops the build.
- Winners in a race = `seats`. Stops the build (since 2026-12-25).
- Each candidate id has exactly one standard name; two ids sharing a name in a state must be marked shared.

## The build

Adapters -> pick source -> apply corrections -> checks -> review report -> the user accepts -> `data/standard/` and a line in `changes.csv`. Until accepted, the build sits in `.standard-work/`.

### The built-record cache (added 2026-12-23)

`data/generated/standard-cache/` holds what the builders in `lib/standard/` return for the sealed standard, as JSON (`npm run standard-cache`, in the prebuild after `standard:check`). It is build output, never a source: it is gitignored, rewritten on every build, and never edited; a change to results still takes the one route above. Why: `next build` loads each route's modules again in every worker, and rebuilding these records from the tables on each load made page generation 2.2× slower (the Vercel build of 2026-12-23 ran 44 minutes and hit the 45-minute limit). With the cache it is faster than before the standard.

- Read only in a production build or server (`lib/standard/snapshot.ts`); `next dev`, tsx scripts and the standard's checks always build from `data/standard/`.
- `next.config.ts` deletes the folder when its fingerprint (the seal, `lib/standard/*.ts`, the script) does not match, so a stale copy is never read.
- It is kept out of every serverless function (`outputFileTracingExcludes`): it would add ~77 MB to each. A function without it builds the records as before.
- A new builder wrapped with `fromSnapshot` must also be called in `scripts/buildStandardCache.ts`; the script fails when a read and the files written do not match.

## Phases

| | Phase | Passes when |
|---|---|---|
| 0 | Prepare: baselines, fingerprints, folders, Parquet reader, these rules | baselines exist, site builds as before |
| 1 | Foundations: codes, places, candidates, the build command, the loader | every district and candidate has one id and one standard name |
| 2 | Races and totals, aggregates | every race maps to one id; totals equal today's; pages match |
| 3 | County | every stored county number reproduced; pages match |
| 4 | Precinct: as reported, crosswalk, converted | converted layer equals today's files |
| 5 | District | pages match apart from approved changes |
| 6 | 2026 forecast as flat files; locked inputs removed | every value equals the frozen files (done 2026-12-23) |
| 7 | Clean up: corrections list, archive old files, build check | a fresh clone builds and passes (done 2026-12-23) |

Inside phases 2 to 6: load today's cleaned files, compare every value, switch the loaders, compare pages with the baseline, the user approves the differences, then the old files go.

Phase 7 is done, so data edits, new data and audits are open again, through the route above. What is still open, in one list: "After phase 7" below.

## Phase 2 (done 2026-12-22; old files removed)

What the build reads, and what each becomes:

| Today's file | Reader | Races |
|---|---|---|
| Senate, governor, House and presidential past results (`data/forecastData.ts`), first rounds (`data/firstRoundResults.json`) | `races.federal` | 3,685 |
| `data/stateLegResults.ts` | `races.stateleg` | 41,079 |
| `data-entry/results-2026/races.csv`, `candidates.csv` | `races_more.results_2026` | 6,263 (115 of them seats won without a general election: the winner's name, no count) |
| `data-entry/statewide/statewide_races.csv` | `races_more.statewide` | 900 |
| `data/specialElections.json` | `races_more.specials` | 1,136 on the list; 1,057 new races, 79 already held by one of the files above |

Outputs: `races/{year}.csv`, `totals/{year}.csv`, `aggregates/{year}.csv`, `race_aliases.csv`, and these side tables in `races/`:

- `carried_figures.csv`: a figure on file that is not what the rows give (`race_id, field, on_file, from_votes`): a percentage or margin (268 rows), a party sum (6) or a total (4). The site keeps showing the value on file until each is settled as a correction, and the aggregates use the party sums on file.
- `chamber_years.csv`: per legislative chamber and year, the map in use, the source as written, the note, and the order the source lists the chambers and districts in (tables follow it where district names are not numbers).
- `special_details.csv`: what the special-election list holds beyond the race itself (who vacated the seat, why, the TPL flags, the list's own figures, its date and its position on the list).
- `special_list_candidates.csv`: the list's own candidate lines for a special that another file holds as a race. (The list's county rows are in `county/` since phase 3.)
- `statewide_file.csv`, `results_2026_file.csv`: columns of those two files that describe the file, not the race (ids, labels, feed state, check columns). Carried as they are until both are rebuilt from raw.
- `source_details.csv`: the source as written, its address and when it was read, per race.

Rules settled while building:

- **Rows keep the source's order** within a round. "Other candidates" (no id) is the rest of the total.
- **`party` is the candidate's own party; `slot` is the side the votes count on.** They differ for Nebraska (party `O`, slot from `party_assignments.csv`), for a same-party general election in the statewide file, and for a write-in.
- **`W`** is a party code: a write-in line or a named write-in candidate. Never a side, never a candidate page.
- **`post`** holds a labelled seat: `Class 2` for the Senate, `Place 1` or `Seat 3` for a commission, `1` or `A` for Washington and Idaho House seats.
- **`seats`** of a presidential race is its electoral votes.
- **`incumbent`** is `1`, or `appointed` for an incumbent who had not won the seat.
- **Specials:** `{year}-{ST}-{office}-{district}-special`; a second special for the same seat in a year gets `-2`. A special on the list that another file already holds (Senate and governor specials, the statewide offices, the 2026 tables, an Election Day legislative special stored as the district's row) keeps that race and gains the list's id as an alias. A January runoff belongs to the year of its first round. A runoff on the list is added as a round to the race the 2026 tables began.
- **A spelling two people share** is settled by `candidate_in_race.csv` and by nothing else (since 2026-12-23; see "1.1 done").
- **A side that party does not give** (an independent standing in for a party, the second finalist of one party) is a row of `data/edits/slots.csv`; `party` stays the candidate's own.
- **Aggregates** sum the deciding round of regular races and of specials held on the November election day; a presidential row for one congressional district is left out.
- Where a file's party sums and its candidate rows disagree, the rows are kept as they are and the sums on file go in `carried_figures.csv`; the race carries a note (Arkansas House 93, Arizona House 5 and Texas House 41 in 2024; New Jersey House 5 and 16 in 2023).
- A total smaller than its candidates' votes: the standard total is the candidates' sum, the total on file is carried, and the race carries a note (NY-03 2024, IN Senate 18 2024, NJ House 5 and 16 2023).

Checks added: every source file's votes are rebuilt (`races.roundtrip`, `stateleg_roundtrip`, `races_more.roundtrip_*`), and `npm run standard:verify` rebuilds every *field* of today's records from the CSV files alone and lists what differs (`.standard-work/review/phase2/record_differences.json`). On the accepted build: 0 of 3,685 federal, 0 of 40,575 legislative (4 more differ in races that carry a note), 0 of 900 statewide, 0 of 1,136 specials, 0 of 14,908 candidate rows for 2026.

`npm run standard:build -- --add-new-candidates` puts people named in results but not yet on the list into `candidate_names.csv`: the spelling joins a person when exactly one person in the state has an agreeing name, otherwise a new person is made. What it did is in `.standard-work/review/phase2/new_candidates.json`.

Found, not changed (for after phase 7):

- Today's candidate index skips any name containing "blank" or "void", so 11 people have no page (Kenneth Blankenbush, Megan Blanksma, Rick Devoid and others). They are on the standard list.
- The national popular-vote table (`data/popVoteData.ts`) is not the sum of the races for any year but 2012 and 2020 presidential; it stays a table of its own.
- 29 specials have different figures on the special-election list and on the other file that holds the race (mostly an earlier 2026 count; also SD Public Utilities 2012, TN Senate 2 2018, SC House 107 2020).
- 14 pairs of pages were one person filed under a formal name and a nickname (ruled the same, see `candidate_rulings.csv`).
- New Jersey House 5 and 16 (2023): the Democratic sum on file is 50 and 18 below its candidates.
- Mississippi House 77 special runoff (2026-12-01): the Secretary of State file has 2,133 to 1,143, the special-election list (Ballotpedia) 2,126 to 1,139.
- The committed `public/state-leg-atlas/` and `public/state-leg-tpl/` files are older than the code: a rebuild from the unchanged code moves small TPL figures in every district file. Not rebuilt here.
- The first-round file's district rows wait for phase 5.

### Loaders

- `lib/standard/tables.ts` reads the CSV tables. Every path in it is a string literal, one `readFileSync` per file: a path built from a variable makes Next ship the whole repository with a route (Vercel's 250 MB limit). The Parquet readers with computed paths stay in `lib/standard/index.ts` and must not be imported by a page; county tables are read through `lib/standard/countyTables.ts`, which spells each path out.
- `lib/standard/records.ts` builds the record shapes pages were written against (past-results lists, presidential rows, legislative district results) from those tables.
- `npm run standard:verify-ts` compares every such record, and the order of states, chambers and districts, with the older data modules. It must print 0 differences before and after a loader moves.
- **Legislative results:** `lib/stateLegResults.ts` (data) and `lib/stateLegResultTypes.ts` (types) replace imports of `data/stateLegResults.ts` everywhere. `npm run standard:state-leg-files` writes the browser's per-state files (`public/state-leg-results/`) from the standard; `-- --check` compares without writing.
- **Senate, governor, House, president:** `lib/raceData.ts` re-exports `data/forecastData.ts` with the past results of each race list read from the standard. Server files that read past results import from it. The forecast inputs in `data/forecastData.ts` are untouched (phase 6).
- Scripts that read results import server-only modules, so they run with `tsx --conditions=react-server`.

- **Special elections:** `lib/standard/specials.ts` builds the list; `lib/specialElections.ts`, `lib/stateLegChamberMargin.ts` and `scripts/buildStateLegAtlasSlices.ts` read it where they read `data/specialElections.json`. A party label is kept for every candidate on the list, D and R included.
- **Statewide offices:** `lib/standard/statewide.ts` hands `lib/statewideRaces.ts` and `lib/statewideTplRow.ts` the rows of `statewide_races.csv`, column for column.
- **2026 results:** `lib/standard/results2026.ts` hands `lib/stateLegResults2026.ts` the rows of `results-2026/races.csv` and `candidates.csv`. Not rebuilt, because nothing reads them from these files: the race file's shares, margins and one-line candidate summary, and the candidate file's share and rank.
- **Candidate indexes** (`lib/candidateIndex.ts`, `lib/stateLegCandidateIndex.ts`) read the switched loaders; their output (`public/candidate-data/`, 1,024 files) is byte-for-byte the baseline's.

Checked after the switch: `standard:verify-ts` 0 differences in every section (Senate 245, governor 171, House 3,045, presidential 224, legislative 40,575, race lists 648, specials 1,136, statewide 900, 2026 races 6,263 and candidates 14,908). The generated files (`chamber-margins`, `county-tpl-rows`, `war-cross`, candidate and county pages, the atlas and district TPL files) are the same as from the code before the switch. Page comparison with the baseline, all 12,697 pages, run after each group of loaders moved: 0 changed both times. Production build: succeeds, no function over 250 MB (largest 174.5 MB); the 61 functions that read results trace 45 files of `data/standard/`, 28 MB.

Left where they are, for later phases: `lib/raceResults2026.ts` and `lib/results2026Page.ts` read the election-night seat file (`data-entry/results_2026_seats.csv`, which mixes the count with the frozen forecast: phase 6) and county files (phase 3); `lib/stateLegResults2026.ts` still reads AP's call file (`results_2026_state_leg.csv`).

Old files removed on 2026-12-22 after the user's approval: `data/stateLegResults.ts`, `data/specialElections.json`, and the past results inside `data/forecastData.ts` (its generator `data-entry/build.js` now writes the race lists without them). The exports the build reads are the tracked `data-entry/site_files_2026-12/`. The page comparison after the removal: 12,697 pages, 0 changed.

## Phase 3 (done 2026-12-22; old modules removed)

`scripts/standard/county.py` (build step `county`) reads every county file and writes `data/standard/county/`:

- `{year}.parquet` (2008, 2012 to 2026): one row per race, round, county and candidate: `race_id, round, place_id, candidate_id, candidate, party, slot, votes, estimated, source`. 459,299 rows, 2.3 MB. A file of party sums gives three rows per county (the D side, the R side, "Other candidates"); a file of candidates gives one per candidate and is preferred for the same race and round. A named third candidate is a row of its own, taken out of "Other candidates". 2008 president rows have no race line.
- `carried_figures.csv` (`store, race_id, round, place_id, field, on_file, from_rows`): what a county file holds that its rows do not give: a total that is not the sum, a name spelled the file's way, a junk county code kept whole, the special list's county order where it is not by name.
- `files.csv`: which file (`store`) holds which race and round, and how many counties.
- `house_pieces.csv`: the House files' columns about a district's piece of a county (status, geometry, split, source, name on file).
- `house_county_notes.csv`: the hand notes of the House county module (same-party note, votes known, the 100/0 shares of a seat with no count).
- `first_rounds.csv`: county rows of first rounds that are not rounds in the totals yet (their loader waits for phase 5).

Rules: Alaska's 2026 rows under the two census areas Valdez-Cordova was divided into (02063, 02066) are one row under 02261, the code every other year and the county list use. A code that is no county (00000, 00NAN, 23000, 23099, 29380, 36000) is carried, not a row. Shares and margins are never stored: `lib/standard/countyRecords.ts` works them out, rounding as Python does (the files it replaces were written by Python; the two differ on exact ties).

### Loaders

- `lib/standard/parquetSync.ts` reads a Parquet file in one synchronous call; `lib/standard/countyTables.ts` has one literal path per year (the tracing rule above) and reads all 16 files in about 0.1 s.
- `lib/countyPresidentialData.ts`, `lib/countySenateData.ts`, `lib/countyGovernorData.ts`, `lib/countyHouseData.ts` export the same tables under the same names as the `data/` modules they replace; every importer reads them. They are built once per server process (about 0.45 s for all four).
- `lib/standard/countyFiles.ts` hands the run-time readers the rows of the county CSVs they read: the House pieces (`lib/houseDistrictCounty.ts`, `lib/houseRaceInfo.ts`, `lib/locked2026HouseDistrictCounty.ts`, `lib/results2026Page.ts`), the statewide offices (`lib/statewideRaces.ts`, `lib/countyLegRows.ts`), named third candidates (`lib/pastElections.ts`), every 2026 candidate by county (`lib/raceResults2026.ts`), and the special list's counties (`lib/standard/specials.ts`; the phase 2 stand-in `races/special_list_counties.csv` is retired through the build's `RETIRED` list).
- `standard:verify-ts` compares all of these with the old modules and files: the four modules (president 15,705 county-years, Senate 15,180, governor 10,321, House 21,989) and seven files (House pieces 18,675 + 7,583 + 3,763, statewide 62,258, third candidates 393, special list 437, 2026 candidates 59,034), 0 differences. The 2026 files are compared after adding their two Alaska rows together, which is the one listed difference.

Checked after the switch (2026-12-22): the prebuild outputs are the baseline's (3,142 county payloads and 1,024 candidate payloads byte for byte; the six JSON files in `data/generated` apart from their timestamps); the page comparison `phase3` is 12,697 pages, 0 changed; the production build passes with the largest server function at 160.3 MB (174.5 before), 60 functions carrying the county Parquet files (65 standard files, 33.9 MB) and none carrying an old county CSV. `next build` needs `NODE_OPTIONS=--max-old-space-size=6144`, as CI sets it.

Old modules removed on 2026-12-22 after the user's approval (page comparison afterwards, `phase3b`: 12,697 pages, 0 changed): `data/countyPresidentialData.ts`, `data/countySenateData.ts`, `data/countyGovernorData.ts`, `data/countyHouseData.ts`. Their four generators (`scripts/generate-county-*-data.py`) exit with a message. Before they went, each module was fingerprinted (`scripts/standard/county-prints.ts` → `data-entry/site_files_2026-12/county_module_prints.json`: counties in order, and per state a hash of every name, year and figure); `standard:verify-ts` fingerprints what the standard builds and compares. Full copies are in the untracked `.standard-work/baseline-files/county-modules/`. Four scripts that took the county list from the presidential module (`build-key-areas.py`, `build-county-notes.py`, `build-county-area-type.py`, `build-county-places.py`) read `data/standard/places/counties.csv`; their outputs are unchanged. The county CSVs in `data-entry/` stay: they are the build's sources. Alaska 2026 stays merged under 02261 (the user left the choice open: "what makes sense the most").

Left for later phases: `scripts/buildTplInputs2026.ts` still reads the 2026 county CSVs in `data-entry/results-2026/` (a generator, not a page; its output is unchanged); `lib/firstRound.ts` (phase 5, the file also holds districts); the locked rows (`data/countyRowsLocked2026.ts`, `house_district_county_results_locked2026.csv`) and `results_2026_counties.csv` (phase 6).

Found, not changed:

- "Daniel J. Jr. Sullivan" (Nonpartisan, 2026 Alaska Senate) had been joined to Senator Dan Sullivan by the phase 2 name rule; he is now his own person (`daniel-sullivan-ak`) in `data/edits/candidate_names.csv`, open to review. Twelve other races have two lines for one person in a round (New York fusion lines, a repeated line in LA 2015, RI 2018 and VA 2025): left as filed.
- The special list's county totals for Nebraska 1 and New York 19 (2022) are far below the sum of their own columns (35 carried totals).
- County rows add up to more than the race total in 560 races and to less in 860 (list-only checks until the corrections list exists).
- `components/state/StateExplorer.tsx:145` fails `npm run lint` at the last commit too (react-hooks/preserve-manual-memoization).

## Phase 4 (done 2026-12-22: converted and as-reported layers, conversion record, Ohio House 31)

First part, done 2026-12-22 on `data-standard/phase-4`: `scripts/standard/precinct.py` (build step `precinct`, about 80 s; `STANDARD_SKIP_PRECINCT=1` skips it and leaves the accepted files) reads the site's 414 precinct result files (`public/precincts/results/{ST}/{year}.json`, every year on the base precinct lines) and the 51 precinct lists (`public/precincts/index/`), and writes:

- `places/precincts/{ST}.parquet`: `precinct_id, county_id, name` (179,473 precincts).
- `places/precinct_years/{year}/{ST}.parquet`: `precinct_id, office, district`: the district the file gives the precinct for that office and year, as the file writes it (office is the file's code: USH, SLDU, SLDL).
- `precinct_converted/{year}/{ST}.parquet`: the county row shape with `place_id` the precinct id (int32) and `estimated` the file's percentage of the precinct's votes that was estimated. 12,917,104 rows, 39 MB. A row with no votes is not written, except an "Other candidates" row carrying an estimate mark.
- `precinct_splits/{year}/{ST}.parquet`: the same columns plus `district` (as filed) and `piece` (position in the file): a split precinct's votes by district. 840,178 rows.
- `precinct_converted/files.csv`: per file and office (in the file's order): basis (`slot` = the race's two candidates, `party` = party sums), which side lists the office has, the reconciliation note. The line with an empty office is the file's own: its sources and which lists it carries at all.

- `precinct_converted/district_codes.csv`: every district code a file uses, the race it stands for and how that was decided (`code`: the code itself, 44,767; `votes`: nearest D and R totals, 938; empty: none found, 239).

Rules: a row is filed under the race its district held that year (`RaceIndex` and `resolve_codes` in precinct.py). A district with several races (numbered seats) is filed under the id without the seat. A code that matches no race by itself (Massachusetts, New Hampshire and Vermont use boundary-file abbreviations such as `BN2`) takes the unclaimed race of that state, year and chamber whose D and R totals are nearest, one to one, each within 5%: the rule the site's district tables already use (`resolveSiteSeats` in `lib/stateLegDistrictRows.ts`). Where the file names no district, or nothing matches, the row keeps the id a race there would have (`2020-NH-state_house-16F`, or `2024-NY-house-` with no district) and is listed. A split precinct has its own figure in `precinct_converted` (what the map shows) and its pieces in `precinct_splits`; district sums take the pieces.

Checks: every one of the 414 files is rebuilt whole from the tables and compared, value for value (6,162,277 precinct-office figures, estimate marks, district lists, split pieces, basis, sources, notes): 0 differences. `npm run standard:precinct-files -- --check` runs the same comparison against the accepted tables; `-- --write` writes the files in one layout. Run on 2026-12-22: all 414 files are now written from the standard (138 changed in key order or final line break; every value, with its type, is the same as before; the earlier bytes are in the untracked `.standard-work/baseline-files/precinct-results/`). The server code and the map keep reading these compact files; they are output of the standard now, not the place the data lives. Until 2026-12-23 the pipeline's builders (`scripts/precincts/build_results_*.py`, `reconcile_to_certified.py`) wrote them directly; since step 1.4 the builders write a folder the build takes in and the match is a build step (see "1.4"). Listed, not stopping: votes under no named district (19 file-offices, 35.8 million votes: New York and Wisconsin 2024, Arizona 2016 have no district lists), district codes with no race (122 with votes, after the nearest-totals rule), split precincts whose pieces do not add up to the precinct (29,157 in 663 file-offices), statewide offices carrying a district list (19), estimate marks outside 0 to 100 (Nevada 2020), precinct sums over the race total (19,622 races) and under it (8,294).

Still to do in phase 4: (1) done (district_codes.csv); (2) done as a generator: the readers of the precinct files keep reading the generated compact files; (3) done, see "The conversion record" and "Candidate ids on as-reported lines" below; (4) done, see "Ohio House 31 page" below; (5) done, see "Final checks of phase 4".

### Ohio House 31 page (rewired 2026-12-22, differences approved, old files removed)

`/analysis/districts/oh-hd-31` now reads the general precinct files through `lib/precinctDistrict/fromPrecincts.ts`: `public/precincts/results/OH/{2016..2024}.json`, the Ohio precinct list and the 2020 Census voting-age population by precinct (all literal paths). User decisions (2026-12-22): turnout is votes cast over voting-age population; the work belongs to phase 4; the page's extra data stays in its own file.

- `data/precinct-districts/oh-hd-31/district.json` is now kept by hand. It lists the 85 precincts with their township, city or village, the candidates per year and office, the county, the 2026 race, and one set of lines (2024). `demographics.json` and `finance.json` are unchanged.
- `reg` on a row is voting-age population; `ballots` is the largest race total (D + R + other). A row is marked `estimated` where the general file marks any of the page's offices as carried over from other lines. A precinct split between two House districts (BATH TWP H) uses the piece that voted in district 31 for the State House race.
- The page has one set of lines, so the "Original lines" switch is gone.
- The 2026 projection is the frozen one (`data/forecast-final-2026/frozen/precinct-districts.json`), not recomputed. Its 85 precincts match the page by name. It was built from the county canvass (registered voters, ballots cast), so its turnout estimate and the past-race rows in the outlook keep those figures.
- `scripts/build-precinct-district.py` is retired (exits with a message).

Differences from the old page (approved by the user 2026-12-22):

| | Old | New |
|---|---|---|
| Turnout base | registered voters (83,116 to 89,951) | voting-age population 100,135 (every year) |
| Turnout 2016 / 18 / 20 / 22 / 24 | 75.8 / 61.4 / 78.7 / 58.4 / 77.0% | 61.3 / 51.5 / 68.7 / 50.9 / 68.2% |
| Ballots 2024 | 69,282 ballots cast | 68,310 (largest race total) |
| 2016 to 2022 precincts | 97 as counted, or 85 by the page's own crosswalk | 85 from the general files (80 marked estimates in 2016 to 2020, 85 in 2022) |
| District margins by year | default view R+3.0 (2022), R+3.2 (2020), R+1.1 (2018), R+15.2 (2016) State House | R+2.6, R+2.9, R+0.8, R+14.9; within 0.2 of the old as-counted figures in every race |
| 2016 to 2022 vote sums | the district's own canvass | differ by up to about 600 votes per party (the footprint is the 85 current precincts) |
| 2024 votes | canvass | same in 84 of 85 precincts; CUY FALLS 5-A has one fewer Republican vote in each race (State House total 30,311 to 34,149, the certified figure; was 34,150) |

Removed after approval: `data/precinct-districts/oh-hd-31/results.json`, `crosswalk.json`, `public/precinct-districts/oh-hd-31/precincts-2016-2022.geojson`, `subdivisions-2016-2022.geojson`. The raw canvass files in `data-entry/precinct-districts/oh-hd-31/` stay as raw files.

Found, not changed: the one-vote difference in CUY FALLS 5-A between the hand-compiled canvass and the statewide file.

### Final checks of phase 4 (2026-12-22)

- Standard build accepted: 59 of 77 checks pass, none stopping. `standard:verify-ts` 21 sections, 0 differ. `standard:precinct-files -- --check`: 414 files, 0 differ.
- Production build: succeeds. The first run found that `fromPrecincts.ts` built its paths in a helper, which made Next trace the whole repository (44 GB) into every function importing the district registry; each read is now a literal path and the registry reads results on first use, so the methodology pages and sitemap never open a precinct file. After the fix: 85 functions, largest 160.3 MB (unchanged from phase 3), 65 standard files in traces (33.9 MB).
- Pages: all 12,697 rendered from a freshly started production server and compared with the baseline. 3 differ: `/analysis/districts/oh-hd-31` (the approved differences), `/methodology/precinct-district` (its reworded paragraph), and `/historical`, which a production server sends as an empty shell drawn in the browser (the baseline came from the development server, which renders it; on the development server it still equals the baseline, and its code is untouched by this work).
- The development server served the Ohio House 31 page from an old copy for several minutes after files changed (it restarts itself). Later phases: compare pages against a freshly started server.

### The conversion record (written 2026-12-22, option A)

`scripts/precincts/crosswalk_log.py` is a recorder the two main builders call (`build_results_medsl.py`, every variant, and `build_results_vest.py`). Each time one builds a state, year and office it leaves the steps it took in `data-entry/precincts/crosswalk/{year}/{ST}/{office}.*.parquet` and `{office}.json`. The recorder only reads the builder's arrays. `PRECINCT_CROSSWALK=0` turns it off; `PRECINCT_CROSSWALK_DIR` sends it elsewhere.

The build step `precinct_crosswalk` (`scripts/standard/precinct_crosswalk.py`) reads the record into `places/precinct_crosswalk/{year}/{ST}/`:

| Table | What it holds |
|---|---|
| `units` | a reported precinct's votes per office, district and side (d, r, o), with its `reported_id` where the as-reported layer has it, and where the votes went: the shape it matched (`shape`), or a spread group (`grp`) |
| `spread` | each group's shares over shapes, one set per side (absentee and countywide lines follow where each side votes) and how it was spread |
| `moves` | votes moved between touching shapes afterwards (2012 to 2015), as a change per shape |
| `shape_votes` | votes that came as columns on the shape file (statewide offices from VEST): the as-reported figure for those sources |
| `lines` | shape to base precinct shares by 2020 block population; no rows when the shapes are the base precincts (votes placed by name) |
| `built` | what the builder wrote per base precinct, after each side is rounded to its total by largest remainder |
| `after` | the site's file minus `built`: what later scripts changed (`reconcile_to_certified.py`, the `correct_site_*` scripts) |

`places/precinct_crosswalk/files.csv` has one line per state, year and office on record. A shape is a row of that year's precinct shapes after cleaning, or the base precinct itself.

Checks: the recorded steps must give back `built` (stops the build). Listed: precincts where the rounding falls one vote differently, offices changed by a later script, reported precincts with no id in the as-reported layer.

Tested 2026-12-22 by running the builders into a scratch folder (the site's files were not touched) for Delaware 2018 (both builders) and 2022, Kansas 2014 and New Mexico 2014 (state files, with neighbour moves), Wisconsin 2020 (reporting units) and New York 2022 (heavy spreading): the builders' output is byte for byte the same with the recorder on and off, and all 23 offices are rebuilt exactly from the recorded steps (0 precincts differ, 0 one vote off). Those test records were not kept: no state-year has a record until it is really rebuilt.

Not recorded yet: `build_results_older.py`, `build_results_swdb.py` (California), `build_results_2024.py` (the base year, nothing to convert), `rebuild_legislature.py` and the one-state scripts (`oregon_2012_2014.py`, `new_york_2012_2014.py` and the like). A rebuild through one of these leaves no record.

### Candidate ids on as-reported lines (2026-12-22)

`precinct/{year}/{ST}.parquet` now fills `candidate_id`. Rule (`Names` in `precinct_reported.py`): a line gets an id only when exactly one candidate of its race has their surname among the words of the source's spelling; two candidates of one race with the same surname are told apart by first name or initial; anything else stays empty (write-ins, scatter lines, races the standard has no candidates for, lines whose district reaches no race). A line that is only a party label ("Democratic", "REP") takes the race's one candidate of that party. Result: 17,885,620 of 29,794,373 lines carry an id, holding 3,836,617,726 of 4,164,464,349 votes (92.1%). Listed, not stopping: 2,183 candidate-and-table pairs whose precinct lines add up to more than 105% of the candidate's race total (tables that carry a total line beside by-mode lines, fusion lines, or a wrong match; not sorted by cause).

Second part, done 2026-12-22: `scripts/standard/precinct_reported.py` (build step `precinct_reported`, about 5 minutes with its check; `STANDARD_SKIP_REPORTED=1` skips it) reads the pipeline's 503 ten-column tables and writes them with the standard's keys added, nothing summed or dropped:

- `precinct/{year}/{ST}.parquet` (356 state-years, 29,794,373 rows, 54 MB): `race_id, round, place_id, candidate_id, candidate, party, party_label, slot, votes, mode, writein, district, source`. `place_id` is the reported precinct's id (`2020-42049-LAWRENCE_PARK_D_1~1030`: year, county, the source's jurisdiction and precinct names). `source` is the table the line came from (`table`, `official`, `oe`, `heda`); a state and year can have several. `candidate` and `party_label` are as written; `candidate_id` is empty until names are resolved against each race; `round` is `general` on every row.
- `places/precincts_reported/{year}/{ST}.parquet` (1,362,970 reported precincts): `reported_id, county_id, jurisdiction, name`.
- `precinct/files.csv`: each table, its rows, precincts and votes.

Check: each of the 503 tables is rebuilt from the rows and compared line for line (29,794,373 lines): 0 differences.

Not in the as-reported layer: votes that reached the site as columns on a shapefile (VEST, MGGG, SWDB, TLC, DRA: most statewide offices of 2012 to 2020) and 2024 (RDH, which is the base list). Which table the site's figure for a state, year and office was built from is in `data/precincts/coverage.json` (`src`), not yet in the standard.

### What the pipeline keeps of the as-reported votes and the conversion (surveyed 2026-12-22)

- **As-reported votes on disk:** 503 ten-column tables (`data-entry/precincts/raw/medsl/{year}/by_state/{ST}[.official|.oe|.heda].parquet`, 29.8 million rows, 82 MB, tracked in git since 2026-12-24 (the rest of the raw folder is not); columns `county, jurisdiction, precinct, office, district, candidate, party, writein, mode, votes`). They feed the district offices in every year and every office where there are no shapes. The statewide offices of 2012 to 2020 mostly come from vote columns on shapefiles (VEST 1,066 cells of 1,753, also MGGG, SWDB, TLC, DRA), where a reported precinct is a row of the shapefile with no stable id. 2024 (RDH) is the base list itself.
- **The conversion is not on disk.** The block split (`build_results_vest.crosswalk`), the name match (`build_results_medsl.match`) and the spread of absentee and countywide lines are worked out in memory on each run. The spread uses a different share for each side (D, R, other), 2012 to 2015 votes are then moved between touching precincts, and `reconcile_to_certified.py` scales or spreads whole counties afterwards. One share per reported precinct does not describe this.
- Only `data/precinct-districts/oh-hd-31/crosswalk.json` (Ohio House 31) is a stored reported-to-base crosswalk.
- The file-level `src` list in a precinct file is cumulative and goes stale (PA 2012 still lists three sources it no longer uses); the per-office `src` in `data/precincts/coverage.json` is the reliable one.
- No builder can write to another folder; a rebuild is known to drift from the stored values in places (Vermont's legislature).

## Phase 5 (done 2026-12-23; old modules removed)

Inventory (2026-12-22): 28 file families hold a statewide or national race by congressional or state-legislative district. Congressional, with votes: `data-entry/house_statewide_results.csv` (the main one, patched in place by six scripts), `house_pres_2026_dist.csv`, `statewide/statewide_district_results.csv`, `statewide/gov_senate_district_results_2026.csv`, `pres_by_boundary_vintage.csv` (built from the others), `pres_by_cd_downballot/` (five files), `pres_on_old_lines_precinct.csv`, `pres_2012_fl_2016_lines.csv`, the district rows of `data/firstRoundResults.json`. Congressional, margins only or generated: `data/districtPresidentialData.ts`, `data/presByBoundaryVintage.ts`, `data/districtPres2012.ts` (an estimate), `data/redrawPresMargins.json`, `data/generated/district-ballot.json` (from precincts), `forecastData.ts` `houseStatewideResults` (a copy), `house_2024_pieces_2026_lines.csv`, `statewide_by_cd_2012_2015/`. State legislative: `state-leg-pres2024/` and `data/stateLegPres2024.ts`, `state-leg-pres-by-era/` and `data/stateLegPresByEra.ts`, `state-leg-pres-2012-by-era/`, `state-leg-ballot-2012-2015.json`, `state-leg-pres-redraw-extra/`, `data/generated/state-leg-ballot.json` and `data/precincts/state-leg-ballot-native.json` (from precincts), `public/state-leg-atlas/`, `public/state-leg-tpl/`, `data/stateLegRedistricting.ts`.

First part (2026-12-22): `scripts/standard/district.py`, build step `district`. It reads the congressional files that hold votes and writes `district/{year}.parquet` (`race_id, round, place_id, map, candidate_id, candidate, party, slot, votes, estimated, source`), `district/carried_figures.csv` and `district/files.csv`. 67,112 rows from 24,425 file rows.

- `source` is the store (file family): `house_statewide`, `pres_2026_lines`, `statewide_offices`, `gov_senate_2026`, `pres_by_vintage_{boundary year}`, `downballot_{map}`, `pres_old_lines`, `pres_2012_fl_2016`. The same race, district and map can be on file from several stores; nothing is chosen between them yet.
- `map` is the map in use in the file's year: the latest map first used by then (`Maps.at`).
- The round is the one whose two side totals the state's rows are nearest, or the runoff where the file says so.
- A file's "special" may be the standard's recall (Wisconsin governor 2012). 2008 president rows keep `2008-{ST}-president` with no race line, as the county rows do.
- Carried: a percentage or margin the votes do not give back at the file's precision (a margin may also be the difference of the file's two printed percentages), a total below D + R (1,822 rows of the statewide offices file), and columns that are not figures of the votes (method, estimate share, source note). The Downballot files have no total, so their percentages are always carried.
- Check: every file row rebuilt from the rows and carried figures, value for value: 24,425 rows, 0 differ.
- Listed: DC's delegate district (`DC-house-98`) is not on the district list.

How far the copies disagree (D and R votes, same race, district and map): 15,755 cells, 2,629 on file from two or more stores. The files built from each other agree exactly (`pres_by_vintage` with `house_statewide` and `pres_old_lines`; The Downballot's files with each other). The Downballot against the site's main file: about 55% of shared cells differ in votes, 14 by half a point of two-party margin or more (largest 3.1 points, Louisiana 6, 2020 president). `pres_2026_lines` against the main file in states not redrawn: 51 of 274 differ, none by 0.3 points or more. One cell differs inside the built file itself (North Dakota 2020).

Second part (2026-12-22): president by state-legislative district, same step and tables. Stores: `leg_pres2024` (2024 on today's lines, `data-entry/state-leg-pres2024/`), `leg_pres_era_{era}` (2016, 2020, 2024 on each map, `state-leg-pres-by-era/`), `leg_pres2012_era_{era}` (`state-leg-pres-2012-by-era/`), `leg_pres_redraw_extra_{era}` (Michigan). With them the step holds 247,817 rows from 84,660 file rows, all rebuilt value for value.

- An era key is a boundary-file vintage or `current`. Its map is the chamber's latest map first used by that year (`Maps.chamber_at`), not the district's own first election on it: a staggered Senate seat first votes on a new map later. `current` is the chamber's latest map.
- The place is `{ST}-{state_house|state_senate}-{key}` by the district list's own rule. About 200 district-and-map pairs are not on the list (build check "by-district rows sit in a district and map on the list"): Massachusetts writes `&` where the list has `and`; Vermont, Louisiana (2019 era), Pennsylvania, Montana, Kentucky (2012 era) and one Alaska name differ. Listed, not changed.
- `estimated` on a row is the file's own flag (67 districts of `leg_pres2024`). `pop2020` and `splitPct` are carried once per district and era.
- The two 2024 figures on today's lines disagree: `leg_pres2024` (precinct join) against `leg_pres_era_current` (area overlay) differ in 2,539 of 5,250 shared districts, 438 by half a point of two-party margin or more (largest 17.5 points, Montana House 66).

Third part (2026-12-22): the district rows of `data/firstRoundResults.json` (8 races), every candidate's votes, `source` `first_rounds`; the estimate share and the note are carried. Accepted with parts 1 and 2: `district/` is 8.4 MB, 248,479 rows; `standard:verify-ts` 21 sections, 0 differ. Short rebuild while working on this phase: `STANDARD_SKIP_PRECINCT=1 npm run standard:build` (the accepted precinct files stay).

Test of the plan's rule "the sum of our precincts where we have them" (2026-12-22, president by congressional district on that year's lines, precinct rows summed by the district each precinct file names, against `house_statewide`):

| Year | Districts with a precinct sum | Margin within 0.1 | 0.1 to 0.5 | 0.5 to 2 | 2 or more | Precinct votes with no district |
|---|---|---|---|---|---|---|
| 2016 | 433 of 436 | 269 | 115 | 32 | 17 | 3.8 million |
| 2020 | 434 of 436 | 263 | 110 | 41 | 20 | 2.2 million |
| 2024 | 399 of 436 | 355 | 41 | 3 | 0 | 12.7 million |

For 2016 and 2020 the precinct sums are not fit to replace the published figures: a precinct on the 2024 lines carries one district label per year (the district that gave it most votes), so districts whose old precincts were divided lose or gain whole precincts (Texas 5 2016: 139,230 votes against 233,340; Michigan 13 2020). 2024 is close, but 37 districts have no sum (New York and Wisconsin have no district lists). Decided by the user on 2026-12-22: in phase 5 every page keeps the figure it shows today (each reader's store is named as the one shown), all copies stay on file with their source, and the choice of one figure per district waits until after phase 7 (see "Noted for later"). The test above used the converted layer (every year on the 2024 precinct lines), not the as-reported one.

Fourth part (2026-12-23): how a file's own text is kept, and the loaders.

- A file's printed percentage or margin is a figure of the votes only if the votes give back the file's exact text. Each file family has one printing rule per column, in `district/formats.csv` (`family, column, rule, decimals`): a share of the total, R minus D of the shares, R minus D of the row's own two printed shares, R minus D votes, the other votes. The number is rounded half away from zero at the stated decimals on the number as stored and trailing zeros are dropped (44.90 is 44.9), which is what JavaScript's `toFixed` gives, so the build (Python) and the site (TypeScript) print the same text. A figure on file that is not that text is carried as filed.
- Carried figures are one file per family, `district/carried/{family}.csv` (same columns as before), so a page opens only its own family's. 92,050 carried figures: most are columns that are not figures of the votes (`pop2020` and `splitPct` of the by-era files, 40,373; `est_pct`, `missing_pct` and `method` of the statewide offices, 25,764; The Downballot's shares, which have no total to come from, 13,689; the vintage file's `source`, 3,052; the two-party margins of the 2026-lines file, 1,305). `district/carried_figures.csv` is retired.
- Also carried: the 2012 to 2015 "how this row was built" file (`data-entry/statewide_by_cd_2012_2015/methods.csv`: `method`, `est_pct`, `method_source` on 1,471 `house_statewide` rows); a file's race label where the round does not give it (20 `house_statewide` rows labelled "Senate" that are the runoff round); a boundary year that is not the standard's map and not in the store's name (13 North Carolina rows of `pres_old_lines`).
- The first-round file: `county/first_rounds.csv` gained `date, label, runoff_date, mode, source`, and `county/first_round_candidates.csv` (`old_key, position, name, party, votes, candidate`) lists each first count's candidates as the file does.

### Loaders (phase 5)

- `lib/standard/districtTables.ts`: one literal path per year and per carried family. `lib/standard/districtFiles.ts`: a cell (one race, district, map, store) with its D, R and other votes; `districtFigure` returns a column's text (carried, else printed by the family's rule); then one function per old file returning its rows in its columns (`houseStatewideFileRows`, `pres2026LinesFileRows`, `statewideDistrictFileRows`, `govSenate2026DistrictFileRows`, `presByVintageFileRows`, `downballotFileRows`, `presOldLinesFileRows`) and one per legislative file family returning each state's document (`legPres2024Docs`, `legPresByEraDocs`, `legPresRedrawExtraDocs`, `legPres2012ByEraDocs`). Rows come back in the standard's order (year, race, map, district), not the file's.
- Run-time readers switched from `data-entry/` files to these: `lib/statewideRaces.ts` (three files and the methods file), `lib/turnout.ts`, `lib/resultsSnapshot.ts`, `lib/results2026Page.ts`, `lib/pastPostElection.ts`, `lib/genericBallotPopularVote.ts`, `lib/firstRound.ts` (the whole first-round document: details, candidates, county rows, district rows).
- Tables the pages import, same names and shapes as the `data/` modules they replace: `lib/districtPresidentialData.ts`, `lib/presByBoundaryVintage.ts`, `lib/stateLegPres2024.ts`, `lib/stateLegPresByEra.ts` (adds New Hampshire's floterial overlays as the old generator did), `lib/stateLegPres2012ByEra.ts` (scales by the state's certified two-party share as the old generator did), and `houseStatewideResults` in `lib/raceData.ts` (was a copy inside `data/forecastData.ts`). All are server-only. Client components take the types from `lib/stateLegPres2024Types.ts`; `components/StateLegPres2024AuditTable.tsx` no longer imports the 1.2 MB table, its page hands it each chamber's sums.
- Each store shown on a page is the one that page showed before (the user's decision of 2026-12-22): nothing is chosen between copies.
- `npm run standard:verify-ts`: 44 sections, 0 differ. New: 12 by-district files (22,555 rows, every column as text), 4 legislative file families (every state's document), the 5 tables and `houseStatewideResults` against the modules they replace, and the 25 first-round documents. A fingerprint of each replaced module is in `data-entry/site_files_2026-12/district_module_prints.json` (`npx tsx --conditions=react-server scripts/standard/verify-records.ts --write-district-prints`, run while the modules exist); after the modules are removed the fingerprint is what is compared.
- `npm run redraw-margins` now runs with `--conditions=react-server` (it imports the server-only tables).

Checked after the switch (2026-12-23): page comparison `phase5` against a freshly started production server, 12,697 pages, 0 changed by this phase (the three that differ from the baseline are phase 4's: Ohio House 31 and its methodology paragraph, approved, and `/historical`, noted for later); the prebuild outputs are the baseline's (3,142 county payloads, 1,024 candidate payloads and the candidate shards byte for byte; the eight JSON files in `data/generated` apart from their build date); the production build passes with 85 function traces, the largest 160.8 MB (160.3 before), each carrying 43 MB of `data/standard`; typecheck and lint clean.

Left generated, not in the standard (they hold no votes of a race by district, or are built from the precinct files, which are their record): `data/districtPres2012.ts` and `data-entry/pres_2012_on_current_lines.csv` (margins only), `data/redrawPresMargins.json`, `data/stateLegRedistricting.ts`, `data/stateLegBallot2012.ts`, `data/generated/district-ballot.json`, `data/generated/state-leg-ballot.json`, `data/precincts/state-leg-ballot-native.json`, the atlas and TPL slices.

Old modules removed on 2026-12-23 after the user's approval: `data/districtPresidentialData.ts`, `data/presByBoundaryVintage.ts`, `data/stateLegPres2024.ts`, `data/stateLegPresByEra.ts`, `data/stateLegPres2012ByEra.ts` (11.6 MB), and the `houseStatewideResults` block of `data/forecastData.ts` with its lines in `data-entry/build.js` (the type stays). Their generators exit with a message: `scripts/generate-district-pres-data.py`, `scripts/generate-pres-by-boundary-vintage.py`, `scripts/build-state-leg-pres2024.mjs`, `scripts/build-state-leg-pres-by-era.mjs`, the `--emit` of `scripts/project2012/build-state-leg-pres-2012-by-era.py`, and two older generators of the first module (`scripts/generate-district-presidential.py`, `scripts/process-district-presidential.mjs`). `scripts/project2012/build-pres-2012-on-current-lines.py` read the first module as text; it now reads `data-entry/house_pres_2026_dist.csv` (not rerun). Page text and comments that named the old paths name the `lib/` ones (internal methodology tabs, `/audit/state-leg-results`). The `data-entry/` files stay: they are what the standard build reads.

Checked after the removal: `standard:verify-ts` 44 sections, 0 differ (the six tables against their fingerprints); typecheck clean; production build passes; page comparison `phase5b` on a fresh production server, 12,697 pages, 0 changed against `phase5`.

## Phase 6 (done 2026-12-23; old folders and locked inputs removed)

The 2026 forecast is a record, so nothing is recomputed: the files it was frozen as are cut into flat tables, and the tables must rebuild those files byte for byte.

- **Where:** `data/forecast-2026/`: 85 CSV tables, `tables.json` (how each document is cut into tables, each document's hash and text form, each table's hash), `race_ids.csv` (the forecast's race keys beside the standard's `race_id`), and `record/` (the three manifests and the methodology text of the day, copied as they are). 21 MB against 36 MB.
- **What went in:** the 13 frozen documents (`data/forecast-final-2026/frozen/`), and the 8 documents of the archive made at the lock (`data/forecast-final-2026/` races, county projections, locked TPL fit; `data/state-leg-forecast-final-2026/` chambers, districts, build-up).
- **How:** `lib/standard/flatJson.ts` cuts a document into tables by a short spec (`lib/standard/forecast2026Specs.ts`): which objects are keyed maps, which lists are packed series or fixed rows, and table names. Cells: empty = key absent, `null`, `\N`/`\E` for null and empty text, short number lists joined by `;`, nested fields as dotted columns. A one-off script (`scripts/standard/forecast-2026.ts`) did the cut. It was removed in phase 7 and was never committed, so git does not hold it; the cut can be redone with `encode` in `flatJson.ts` and the specs, from the frozen files in git history.
- **Check:** `npm run check-final-2026` (CI step, rewritten): every table and paper matches its hash, no unlisted file, each of the 21 documents rebuilt from its tables hashes to the file it was frozen as, and the 13 frozen hashes are those in the freeze's own manifest.
- **Loaders:** `lib/standard/forecast2026.ts` (`forecast2026Document(name)`, `forecast2026Record()`), paths literal in the generated `lib/standard/forecast2026Tables.ts`. `lib/final2026.ts`, `lib/modelReview2026.ts`, `lib/raceResults2026.ts`, `lib/lockedTplFit2026.ts`, `scripts/tplCompareLocked2026.ts` and `scripts/archive-race-page-shots.mjs` read through them. Nothing reads the old folders.
- **Results:** production build passes, 85 bundles, largest 153.1 MB (160.8 before); 12,697 pages, none changed by this phase; county and candidate payloads and `data/generated/` unchanged.

Removed with the user's approval (2026-12-23): `data/forecast-final-2026/` and `data/state-leg-forecast-final-2026/`. Their writers (`scripts/freezeFinal2026.ts`, `scripts/archiveFinalForecast.ts`, `scripts/archiveStateLegForecast.ts`) were removed in phase 7 (in git history).

### The locked inputs (removed 2026-12-23 with the user's approval of the differences below)

`data/countyRowsLocked2026.ts`, `data/housePastLocked2026.ts`, `data/stateLegResultsLocked2026.ts`, two locked CSVs and the four `lib/locked2026*.ts` modules put results back as they stood at the lock for ten live model modules. The forecast no longer needs them (it is stored). The ten modules now read the corrected data (`lib/raceData.ts`, `lib/county*Data.ts`, `lib/stateLegResults.ts`, `housePieceFileRows("house_pieces")`, `data-entry/house_past_results.csv`). A trial before removal (full build, page snapshot, payload rebuild) and the same run after it agree; what changed:

- `/analysis/turnout`: 2024 House turnout 61.5% → 61.6%.
- County pages: County TPL moves by at most 0.006 points; 2 counties change at one decimal, and 4 "Swing since" facts move by a tenth (26117, 51073, 13137, 51630).
- Candidate pages: the opponents' money total on 2024 legislative races for about 53 candidates in Alaska, New Hampshire and Arizona (the corrected 2024 chamber blocks name different opponents).
- `/states/fl`: the Key areas statewide line reads R +1,155,200 (was R +1,155,300), an effect of the County TPL move that showed only after `data/generated/county-tpl-rows.json` was rebuilt.
- No other page of 12,697. Changelog entry of 2026-12-23. Final build: 85 bundles, largest 153.0 MB.
- Not rerun, so they will pick the corrected rows up at their next run: generators outside `prebuild` that read these modules (key areas, county descriptions, state-leg money).

### The election-night files (left as they are)

`data-entry/results_2026_seats.csv` and `results_2026_counties.csv` are results files that `npm run results-snapshot` rewrites; their forecast columns repeat the stored forecast (506 of 506 margins equal). They are not forecast storage, so no `night.csv` was made; they belong with the results side in phase 7.


## Phase 7 (done 2026-12-23)

- **Corrections list:** `data/edits/corrections.csv` holds 2,211 rows, written once by a converter (`corrections-from-old-route.py`, removed with the old route. It was never committed, so git does not hold it; a copy rebuilt from the session record is in the untracked `.standard-work/removed-one-offs/`). Every fix of the old route whose old value is still known has a row: the 54 rows of the correction log nothing read; county figures (856) and legislative candidate totals compared between the copies kept "as at the 2026 lock" (from git) and the standard today; the ten Texas 2024 U.S. House totals (30 rows); 170 district-by-county U.S. House figures. Lines added to or taken out of a result are rows too (`old` or `new` = `absent`): 328 at-lock legislative lines no longer in the result (Alaska's final rounds, replaced slates) and 24 added since. The build finds all 2,211 on file, applies none and sets none aside.
- **Not written:** 49 at-lock lines that only repeat a candidate (the old copy listed the person twice), and 23 where the district is several races today or the line had no votes. **Closed 2026-12-24 (user's decision):** these 72 get no row. None of them is a figure that was changed: a row would record nothing a build could check or apply.
- **Known sources (extended in step 1.5, see "1.5"; this entry is the phase-7 state):** `data/edits/row_sources.csv` (48 lines) names the real source of the county rows the old fill, patch and correction scripts wrote: MIT Election Lab precinct returns, OpenElections, VEST, the Redistricting Data Hub, the Louisiana and Maine Secretaries of State, the Illinois State Board of Elections, Alaska's Division of Elections, Wikipedia, CNN, tables the user supplied, and four counties from election-night screenshots. The build gives 81,863 county rows their source from it (later lines win); 318,009 stay under the stand-in `site_files_2026-12` until their state is rebuilt from raw files. Columns: `level, office, year, type, states, districts, round, places, source, basis`. By-district and legislative rows are not covered.
- **The seal:** `data/standard/sealed.csv` lists every file with its size and SHA-256 (2,053 files). It is written only by an accepted build (`scripts/standard/seal.py`; until step 1.6 also by the raw-file fingerprint command); there is no command that only rewrites it. `npm run standard:check` runs first in `prebuild` and as a CI step. Tested: one character added to `codes.csv` fails it; undone, it passes.
- **Corrections in the build:** `scripts/standard/corrections.py`, called from the races and county steps; two listed checks ("corrections to race totals / county figures are on file or applied") and stopping checks on the edit files' columns and sources.
- **The old route is removed** (2026-12-23, with the user's approval, after a full build passed without it): 52 in-place edit scripts, 13 retired generators, the three forecast freeze and archive scripts, the two one-off converters and the old correction log. Git history keeps all of them except the two converters, which were written and removed inside this uncommitted work. Two edit scripts stay because other scripts load them as libraries (`fill-county-house-2018-me-cd2-rcv.py`, `fill-state-leg-pres2024-gaps.py`). The npm entries `freeze-final-2026`, `archive-final` and `archive-state-leg` are gone.
- **Past-results files read from the standard:** `pastFileRows(office)` in `lib/standard/records.ts` gives the rows of `house_`, `senate_`, `governor_` and `president_past_results.csv` under the files' column names and in the files' order. The ten modules that read those files (`turnout.ts`, `results2026Page.ts`, `pastPostElection.ts`, `yearPage.ts`, `resultsSnapshot.ts`, `houseRaceInfo.ts`, `houseRaceSides.ts`, `genericBallotPopularVote.ts`, `resultsPriors.ts`, `stateLegDistrictRows.ts`) read it instead. Added to the standard for this: the party a House candidate ran under where the file names one beyond D, R, I (`party_label`, 43 rows), each race's place in its file (`file_position` in `races/carried_figures.csv`), and state names and FIPS codes on the `state` rows of `codes.csv`. `npm run standard:verify-past-files` compares the four files with the loader: 3,685 rows, 0 differ. Known and listed: the presidential file prints Pennsylvania 2024's margin as 1.70 where its votes give 1.71.
- **Lint:** one error that was already in the last commit (`components/state/StateExplorer.tsx`: a value used in a callback above its declaration) is fixed by moving the declaration up.
- **Pass test:** a fresh copy of the repository as git would hold it: typecheck, lint, `check-final-2026`, `standard:check` and the full build (with `prebuild`) pass; 12,697 pages, none changed.

### Still reading working files

- `data-entry/state_leg.csv` (`yearPage.ts`, `pastPostElection.ts`): each chamber's seats before and after an election with its statewide vote. The seat counts are not in the standard (it holds races, not chamber composition).
- The election-night files `results_2026_seats.csv`, `results_2026_counties.csv` and `results_2026_state_leg.csv` (nine modules): the saved feed with call times, flips and the night model's figures, rewritten by `npm run results-snapshot`. Their counts are not the standard's 2026 results (which come from the official files in `data-entry/results-2026/`), so moving them is a reconciliation of two counts, not a change of format.
- Other `data-entry/` files the site reads (polls, CVAP, calendars, district shares) are outside this plan.

## After phase 7: what is open (reviewed 2026-12-23)

A review of phases 0 to 7 against the plan. Nothing below changes a figure by itself; each is a decision or a piece of work that has not been done.

### Merged (2026-12-23)

- Phase 0 was committed on 2026-12-22; phases 1 to 7 as v4.15 and the built-record cache as v4.16 (see "The built-record cache"), merged into `main` on 2026-12-23 (`fbd807e3f`) and deployed to production from it. The `data-standard/phase-*` branches are deleted; work goes on `main`, the branch Vercel deploys to production.
- The first Vercel build of v4.15 (a preview) stopped at the 45-minute build limit; v4.16's preview built in 10 m 47 s.

### Checks done before the merge

- The Playwright suite (a CI step) was run again on 2026-12-23 after the name and address changes, against the dev server (`--workers=1`): 244 of 248 in the full run, and the four that failed pass when run again alone (three lost their connection when the dev server restarted itself on its memory limit; `top-performance.spec.ts` waited 5 seconds for a layer that loads on first use and now waits 20). The five tests that failed on the last commit were out of date, not bugs, and are updated: the forecast card and the polls table moved to the race's 2026 results page (`/senate/oh2/2026`, `/senate/nh/2026`); Oklahoma's line now reads "Unopposed, no count published"; the 2018 blend weights changed with the statewide-offices row; 2017 has three state boxes (New Jersey, Virginia and Alabama's Senate special). Six more tests expected the old addresses (`bill-roemer-oh`) or a source spelling ("Adam C. Miller") and now expect the id and the standard name.
- Generators outside `prebuild` were rerun on 2026-12-23: state-leg money (see "Names"); key areas (output unchanged); `scripts/project2012/build-pres-2012-on-current-lines.py --write` (one figure moved: Wisconsin 8, 4.04 to 3.36, from source files updated on 12-18 and 12-20, before this work). County descriptions are written at render and store nothing.
- CI (`.github/workflows/ci.yml`, every push to `main`) checks the seal and the forecast and, since 2026-12-23, runs `standard:verify-ts`, `standard:verify-past-files`, `standard:precinct-files -- --check` and `standard:state-leg-files -- --check` before the build; each fails on any difference. The precinct check needs pyarrow and numpy: CI pins pyarrow 17.0.0 and numpy 1.26.4 on Python 3.11 (the Mac's pyarrow 11 crashed on the Linux runner; 17.0.0 gives 0 differences on the Mac as well).
- **Closed 2026-12-24 (the user's decision): the as-reported precinct tables are in git**, so a full build runs from a fresh copy. Before: A full standard build needs one thing git does not hold: the as-reported precinct tables (`data-entry/precincts/raw/medsl/*/by_state/*.parquet`, 503 files, 80 MB). The short build `STANDARD_SKIP_PRECINCT=1 STANDARD_SKIP_REPORTED=1` needs nothing beyond git. Measured, listed and checked by the build since step 1.6 (`npm run standard:build -- --needs`).
- The pass test was run again on 2026-12-23 after the last changes: a fresh copy passes typecheck, lint, both guards, `standard:verify-past-files` and the full build.

### Parts of the plan not built

1. **Done 2026-12-23: new results have a route.** See "Routes for new and changed results" below. Nothing the build reads is frozen since 2026-12-23 (step 1.6): the popular-vote check reads the live table and the House county notes are a source file. The results tables reader is for 2026; a later regular election enters through the past-results CSVs and `data-entry/state-leg-results/{ST}-{year}.json`. Candidates' first and last years come from the totals since 2026-12-23 ("1.1 done").
2. **Done 2026-12-23: the four past-results CSVs are the source again** for Senate, governor, House and president (the build reads them as `data-entry/build.js` does). A figure corrected in `corrections.csv` is listed by `standard:verify-past-files` as a figure of a corrected race, not as a difference. `standard:verify-ts` knows about corrections since step 1.6.
3. **Done 2026-12-23: names are the standard's everywhere** (printed, joined, calculated), and the site's own name rules are folded into the standard's. See "Names" below for what was converted, what moved and what is still open. Page addresses are the person's id since the same day. Links are written to that address too: links stored in the candidate page data are converted by `scripts/buildCandidatePages.ts`, and links built in the browser from a name go through `candidateAddressSlug` (`lib/candidateSlug.ts`, rules in `data/candidateAddressRules.json`, rewritten by the same script). Use `candidateAddressSlug` or `candidatePageHref` for every new link; `candidateSlug` is a key (photos, WAR), not an address.
4. **Done 2026-12-23 (step 1.5): the build applies the source ranking** where two sources hold the same race and round (`scripts/standard/source_choice.py`), and writes each choice to `races/source_choices.csv`. See "1.5".
5. **Done 2026-12-23: corrections apply at four levels** (race total, county, district, precinct). A correction cannot add a line that is not there: add it in the source file.
6. **Done 2026-12-23 (step 1.5) as far as the origin is known:** county rows under the stand-in source went from 317,632 to 6, race-total rows from 9,514 to 6,729. The 6,729 are the hand-entered federal rows of 2016 to 2024, whose origin was never written down. By-district tables carry a store name, not a source. See "1.5".
7. **Done 2026-12-23: the review report has a "What changed" section** (races added, removed and changed; changed figures at race, county, district and converted-precinct level; corrections applied). It does not list places present in one version and not the other as a separate table.
8. **Done 2026-12-25 (stage 5): the lookup command and the audit page** (`npm run standard:lookup`, `/audit/race`; see "Stage 5" below). Dropped by the user 2026-12-23: the record of which standard version a model ran on, and unofficial counts that update without review.
9. **Done 2026-12-25 (step 3.5) for the national popular-vote table; `chamber-margins.json` and the year pages still add up for themselves.** Before that: the sums were stored but nothing read them. `aggregates/` is written; the national popular-vote table, `chamber-margins.json` and the year pages still add up for themselves. 26 of 32 national rows differ from the table on file. California's two 2022 Senate elections are both in that year's Senate sum (13.2 million Democratic votes, 2 seats).
10. **Done 2026-12-25 (step 3.5): these stop the build.** Before that, checks that were to stop the build only listed: counties over the race total (560 races), precincts over the race total (19,622 races), winners not equal to seats (1,241 races, mostly seats with no count on file).
11. **Done 2026-12-23 (step 1.4): matching precincts to certified totals is a build step** (`scripts/standard/precinct_match.py`), and the precinct builders write to a builders' folder the build takes in. See "1.4".
12. **File space.** `public/precincts/results/` (108 MB) is written from the standard by `npm run precinct-files` (in `prebuild` and `predev`, 4 seconds) and is no longer tracked in git (taken out 2026-12-23 with the user's approval; see "1.4").
13. **`certified`** is filled for 2026 races only (1,480).

### Found in a second review (2026-12-23) and not listed above until then

1. **Results kept as a module:** `data/rcvPartyVote.ts` (party votes of ranked-choice races, read by `lib/tplCompute.ts` and `lib/pastElections.ts`) is a results table outside the standard, like `outsideRunnerUps.ts` and `popVoteData.ts`.
2. **A check that fails and was in no list:** 35 county-file rows name someone who is not a candidate of the race (write-in lines in the 2026 county files, e.g. `2026-UT-house-1`, county 49035).
3. **Yes/no recalls:** the rule (a `question` round and a `replacement` round) has never been used. The only recall on file is Wisconsin 2012 (head to head). California's 2021 governor recall is not in the standard.
4. **Done 2026-12-23 (step 1.4): every builder that writes a precinct file writes a conversion record** (`build_results_older.py`, `build_results_swdb.py`, `build_results_2024.py`, `build_alaska_rcv.py` added; the legislature rebuild script runs the main builder, which already did). The four new ones record from votes per shape onward. See "1.4".
5. **Corrections not written:** 49 at-lock lines that only repeat a candidate and 23 where the district is several races today have no row in `corrections.csv` (closed 2026-12-24: they get none, see "Not written" under phase 7). The 2,211 rows that were written came from a converter and have not been read by the user.
6. **By-district tables left as generated files** (phase 5): the margin-only tables (2012 president on today's lines, redraw margins, redistricting history) and the tables built from precinct files (district ballot, legislature ballot, atlas and TPL slices) are not in `district/`.
7. **Done 2026-12-23 (step 1.4): the two in-place edit scripts are gone.** Their shared parts are libraries with no command (`scripts/me_cd2_2018_rcv.py`, `scripts/state_leg_boundary_codes.py`); the parts that wrote into data files were removed.
8. **Done 2026-12-23 (step 1.1 of the ordered plan):** the candidate list's first input was the site's own index, and the site's index reads the standard. The build now takes nothing from the site's indexes; see "1.1 done".
9. **Done 2026-12-24 (step 2.4):** moved addresses were never shown as a list for approval (the plan's phase 1 promise). The address change of 2026-12-23 was checked by test only: every earlier address resolves.
10. **Done 2026-12-23 (step 1.6): the build takes the raw-file fingerprint itself.** Before that: `standard:fingerprint -- --check` (raw files) ran only by hand. Run 2026-12-23: 3 files missing (the removed locked inputs and the old correction log), 40 changed (the fundraising assignment, the seat and Nebraska lists rewritten to standard names, `build.js`, a README), 8 new; all from this work, and the fingerprint was renewed.
11. **Plan items quietly changed in the doing:** percentages and margins are still carried where a file printed them (`races/carried_figures.csv`), so "not stored" holds only for new data; the county CSV families stay as sources instead of being replaced; "no page reads `data-entry/`" does not hold (see the next list).

### Still read from working files while the site runs

- Election night: `results_2026_seats.csv`, `results_2026_counties.csv`, `results_2026_state_leg.csv`, `results_2026_state_leg_chambers.csv`, `results_2026_late_baseline.csv` (eleven modules, and `scripts/buildTplInputs2026.ts` in `prebuild`).
- Chamber composition: `state_leg.csv`, `state_leg_composition_2012_2015.csv`.
- Results by another name: `house_2024_pieces_2026_lines.csv` (2024 House votes by piece of the 2026 lines), `turnout_first_round.csv` (no longer read since 2026-12-23, see 1.3), `state-leg-specials-2026.csv`, `certification_2026.csv`, `recounts_2026.csv`.
- Kept as modules: `data/outsideRunnerUps.ts`, `data/popVoteData.ts`.

### For the user's review

- 304 same-person or different-people rulings made on the user's instruction (`candidate_rulings.csv`), 14 formal-name and nickname pairs joined, 1,594 spellings joined automatically to the one agreeing person in the state, and the standard name proposed for everyone.
- Two pairs left apart as unclear: Frank Della Valle (New York); Robert Murray (California and Virginia). (Settled 2026-12-24: Della Valle joined, Murray ruled two people.) Daniel J. Sullivan Jr. (Alaska Senate 2026) made his own person.

### Data to settle (found during the move, not changed)

- 268 percentages or margins on file that the votes do not give; the site shows the figure on file (`races/carried_figures.csv`). The presidential file's Pennsylvania 2024 margin, 1.70 against 1.71.
- Party sums that differ from candidate rows: Arkansas House 93, Arizona House 5, Texas House 41 (2024); New Jersey House 5 and 16 (2023). Four totals below their candidates' votes.
- 29 specials with different figures on two lists; Mississippi House 77 runoff, 2,133 to 1,143 against 2,126 to 1,139.
- 11 people with no page because their name contains "blank" or "void".
- County rows over the race total in 560 races and under in 860; the special list's county totals for Nebraska 1 and New York 19 (2022); twelve races with one person on two lines; four counties whose district shares add up to 0.996; Kalawao and DC missing from the shares.
- Precincts: every item under "Noted for later", and 29,157 split precincts whose pieces do not add up, Nevada 2020's estimate marks and negative votes, 19 statewide offices with a placeholder district list, 122 district codes with votes and no race.
- Districts: 1,822 rows of the statewide-offices file with a total below D + R; about 200 legislative district-and-map pairs and DC's delegate district not on the district list; the copies that disagree ("One figure per district").
- The 74 Washington and Idaho races without seat labels and Virginia House 48 (2025) with two winners, from the plan's own list.
- CUY FALLS 5-A (Ohio House 31): one vote between the canvass and the statewide file.

## After phase 7: the ordered plan (decided 2026-12-23)

The open items above, in the order they are done. Bracketed numbers are the item numbers of the "After phase 7" tab of the plan page (groups A to G, 58 items). Progress is recorded under each step.

### The user's decisions

- **Order:** foundations first, then names, then data fixes, then one figure per district, tools, new data.
- **Dropped:** the model version record (5), unofficial counts that update without review (6), yes/no recalls with California 2021 (16).
- **Election-night files:** the election-night page and its files (the saved feed) are a snapshot of how the count played out on the night. They stay separate and isolated: outside the standard, read by that page only. Every other page, the individual House, Senate and governor pages included, uses the official 2012 to 2026 results in the standard (19).
- **Name review:** Claude checks the risky rulings one by one and shows only the changes and the unclear cases.
- **Data fixes:** sort each list by cause, fix the real errors from official sources, mark the harmless gaps as explained; the checks then stop the build on anything new.
- **People with no page:** everyone in the standard gets a page.
- **Browser precinct files:** generated at build, no longer tracked in git.
- **Repository visibility:** open (public today); decided later with the licence review (58).

### Stage 1: foundations (no page number should move)

- **1.1 Candidate list (14).** Done 2026-12-23, see below.
- **1.2 Election-night files (19).** Done 2026-12-23 for Senate, governor and House, see below; the legislatures' AP snapshot and the rounds of 2026 are left. Regular pages that read the feed files move to the official 2026 results; only the election-night page reads the feed. Every figure that differs is listed for approval before the switch.
- **1.3 Results still outside the standard (20 to 23).** Chamber composition, the five smaller results files, the three results modules, the by-district tables left as generated files: each brought in or written down as staying out, with the reason.
- **1.4 Precinct build (9, 10, 15, 17).** The match to certified totals becomes a build step; the browser's precinct files are written from the standard at build and leave git; the smaller builders write a conversion record; the two remaining in-place edit scripts go.
- **1.5 Sources (1, 2, 4).** Source ranking applied by the build; real source names on stand-in rows; the generated list of data still on compiled or press sources.
- **1.6 Automated check (11, 12, 13, 18).** The raw-file check runs with every standard build; the frozen build inputs are replaced or documented; `standard:verify-ts` learns about corrections; what a standard build needs beyond git is written down.
- **Passes when** all 12,697 pages match, apart from the election-night differences approved in 1.2.

### Stage 2: names and candidate pages

- **2.1 Risky rulings (45, 50, 51, 52).** Each automatic federal-to-legislative join and each common name looked up; the two unclear pairs settled or left apart. **Done 2026-12-24: see "2.1" below.**
- **2.2 Names not yet fixed (46, 47, 48).** Run-together names, "Wm" forms, full middle names; the lists not yet converted; list builders apply standard names themselves. **Done 2026-12-24: see "2.2" below.**
- **2.3 A page for everyone (49).** Pages for the 1,826 people without one; the "blank"/"void" filter fixed; the no-link list goes. **Done 2026-12-24: see "2.3" below.**
- **2.4 Moved addresses (54).** One list of every address that moved. **Done 2026-12-24: see "2.4" below.**

### Stage 3: data fixes (numbers move, each list approved)

- **3.1 Sort by cause** (27, 31 to 43). **3.2 Fix** from official sources; the 72 old-route lines get rows (44; closed 2026-12-24 without rows, on the user's decision). **3.3 Precinct gaps** (25, 30). **3.4 Corrections list read** (53). **3.5 Checks stop the build** (8); the stored sums are read (7); printed percentages dropped where the votes give them (24).

### Stage 4: one figure per district (29; 26 stays as decided)

Done 2026-12-25 for the rule, the district list and the 2024 check: see "Stage 4" below. Left, each a list for the user before a figure moves: the congressional districts where the chosen figure and another copy differ by half a point or more, and the state sums of the main file that miss the certified total.

### Stage 5: tools: lookup command and audit page (3); `/historical` rendered on the server (28)

Done 2026-12-25: see "Stage 5" below.

### Stage 6: new data: remaining 2026 data (55), audits (56), state files in place of compiled sources (57); later, other data on the same route and the licence review (58)

- **Added 2026-12-25 (the user's decision): president on past maps from that year's own precincts.** President 2012, 2016 and 2020 by legislative district on the map of that year is an area overlay of 2020 census precincts today (store `leg_pres_era`), and by congressional district a published figure. Where a precinct table of that year holds president and the district race together, the district's figure is a plain sum with nothing estimated, as 2024 on today's lines already is. To build: per state and year, the sum; the figure marked exact, partly exact or left on the overlay; the new store ranked first in `data/edits/district_stores.csv`. More and better data is the aim; where a state cannot be done the overlay stays. It moves TPL and legislative WAR inputs, so each state's change is shown before it is accepted. The count of what can be done is under "Stage 4" below.

### Stage 5 (2026-12-25): the lookup command, the audit page, `/historical`

- **Lookup command.** `npm run standard:lookup -- <race id>` (`scripts/standard/lookup.py`) prints one race at every level: the race's own lines per round with their source; then one line per level (counties; each by-district store, map and kind of district, with whether it holds the chosen figure; precincts on the 2024 lines; precincts as reported, per source file) giving the Democratic, Republican and other votes, the number of places and the gap to the race total; the sources by kind; every row of `data/edits/corrections.csv` for the race with its reason and evidence; every check item and explained row that names it. Words in place of an id search (`2020 ny assembly 9`); `--counties`, `--districts`, `--precincts` list the places; `--json` gives the same as data. It reads `data/standard/` and `data/edits/` and writes nothing. Check items come from the last build's full list (`.standard-work/check_items.json`) when it is on the machine, otherwise from the examples in `checks.json`.
- **Audit page.** `/audit/race` shows the same thing in the browser (`components/audit/RaceAudit.tsx`), with a search box and a link form (`/audit/race?race=2022-NH-senate&list=counties`). It asks `app/api/audit-race`, which runs the command. Both answer 404 on a production server: the command reads the whole standard, which a deployed function cannot carry. It needs a `python3` with pyarrow on the development server's path.
- **Corrections are listed from the hand file.** `corrections_applied.csv` is what the last build applied; a precinct correction already in the accepted precinct table is "on file" to a short build and drops out of that list until the next full build. The lookup therefore reads `data/edits/corrections.csv`.
- **First use.** The first race printed (New Hampshire Senate 2022) showed the county level 297 votes off: Grafton County carried the town of Canaan's exchanged votes. Corrected from the state's summary by counties (C03205, C03206). The gap was under the 0.1% rule, so no check listed it.
- **`/historical`** renders its default view on the server: see "`/historical` is an empty shell" under "Noted for later".
- **Legislature district files (found while rerunning them for Canaan).** `public/state-leg-atlas/`, `public/state-leg-tpl/` and the two indexes in `data/generated/` are written by `scripts/buildStateLegAtlasSlices.ts`, which no build step runs (only `npm run state-leg-money`). The copies in git dated from 2026-12-23 and did not have stage 3's results (runoff as the entry for five Texas specials, the corrected totals, 2026 names). Rerun for every state 2026-12-25: 284 of 6,814 district TPL figures move by a tenth or more (largest 0.8, Texas House 1; Wisconsin 127, Kentucky 36, Missouri 46, Washington 47). A run for named states no longer rewrites the two all-state indexes. The script is a step of `prebuild` and `predev` since 2026-12-25 (`npm run state-leg-districts`, about 24 seconds locally), on the user's decision, so the files follow every accepted build.

### 1.1 done (2026-12-23): the build takes nothing from the site's own indexes

- **What the export had been feeding the build:** each candidate's first and last year (from the site's candidate pages), the statewide office names (from the site's statewide index), and the districts each past legislative election reported (from the site's results loader, which reads the standard). All three came back in as inputs of the build that produces them.
- **Now:** `scripts/standard/export-current.ts` dumps the district source modules only (`data/forecastData.ts` House districts and redraw years, `data/stateLegDistricts.ts`, `data/stateLegCalendar.ts`, `data/stateLegHistoricalMaps.ts`, `data/statesData.ts`), and the build runs it itself at the start, so there is no export step to remember and no stale export. Office names come from `data-entry/statewide/statewide_races.csv`; past legislative districts from `data-entry/state-leg-results/`. `npm run standard:export` still works and is no longer needed by hand.
- **Years:** `candidates.csv` `first_year`/`last_year` are the years of the person's rows in `totals/`, written by the races step. 3,159 of 52,069 people changed: 1,865 had no years and now have them (people added from results in phase 2), 1,090 gained or lost a year (special elections and off-year races the pages did not count), and 204 people of 2026 fields with no row in the totals now have none. Nothing on the site reads these two columns.
- **A shared spelling is settled only by `candidate_in_race.csv`.** The build used to pick between two people of one spelling by whose years covered the election. That happened in 14 races (Mike Holcomb, Arkansas; Michael Davis, Missouri; William Richardson, North Carolina; Patrick Long, New Hampshire; Lowry Snow, Utah); each is now a row in the file, and a new race with a shared spelling is reported as an unknown name until a row is added.
- **Result:** every table of the standard is the same apart from the two year columns of `candidates.csv`. No result figure changed.
- `scripts/standard/seed-candidates.py` (the one-off that wrote the first names list in phase 1) read the old export and can no longer run; it is kept as the record of how the list began.

### 1.2 surveyed (2026-12-23): what stands between regular pages and the official 2026 results

Not switched yet. What was found:

- **Two sets of files.** The official 2026 results are `data-entry/results-2026/` (`npm run results-2026`), which the standard reads. The night files (`results_2026_seats.csv`, `results_2026_counties.csv`, written by `scripts/build-results-snapshot.ts`) are the feed run through the night pipeline (slots from the forecast's nominees, the night fit, the needle), with certified counts laid over it after the feed stopped on 2026-11-28. Regular pages read the night files through `lib/results2026Seats.ts` and `lib/raceResults2026.ts`: about 30 modules, among them the Senate, governor and House race pages, the chamber pages, `/results`, `/overview`, the model review, the year pages, the state pages, candidate and county page data and `scripts/buildTplInputs2026.ts`.
- **The counts agree in 470 of 506 seats** (slot votes, party sums, total, winner's party), names apart.
- **12 seats have a higher total in the official file** (votes for candidates the feed did not list): Indiana 1 (+17), Michigan Senate (+2) and governor (+1), Ohio Senate special (+354), governor (+1,488), House 7 (+242), 9 (+175), 15 (+109), Texas Senate (+5,243), governor (+4,136), House 27 (+22), 33 (+52). The two slots' votes are the same; shares move by at most 0.03 points.
- **3 governor races have no winner marked in the standard** (Arizona, Iowa, Minnesota): the official file names the ticket ("Katie Hobbs / John Giles") and the winner mark did not match it. Arizona's Republican party sum is 29 votes higher in the official file (1,094,422).
- **21 seats are in a different form.** The standard takes 2026 from the official file with the side set by party alone, where 2012 to 2025 carry the site's conventions:
  - an independent standing in the Democratic slot: Senate in Idaho, Nebraska, South Dakota and Montana (Montana also has a Democrat, 59,984 votes, outside the slot); Alaska's House seat;
  - an independent or third-party candidate in the Republican slot: California 6, Massachusetts 1, New Jersey 8, Pennsylvania 3;
  - two finalists of one party: California 4, 7, 11, 12, 14, 29, 34, 37 (Democrats) and 40 (Republicans): the standard has both in one slot;
  - Louisiana's open primary (House 1, 3, 4): the night file's slots are party blocs; in House 3 it counted Tia LeBrun (4,208, no party in the official file) with the Democrats, 90,131 against 85,923;
  - rounds: Alaska's House seat holds the final ranked-choice round under `general` (two candidates at 0), and Louisiana House 5 holds the December runoff under `general`.
- **So step 1.2 has two parts.** (a) The standard's 2026 Senate, governor and House races take the same conventions as 2012 to 2025: sides as rows of a file in `data/edits/` (who stands in which slot, where party alone does not say), rounds labelled as rounds, the three winners marked. (b) `lib/results2026Seats.ts` then hands out seat rows built from the standard, the frozen forecast and the seat lists, and the regular readers switch; the night files are read by `/enight` and its own scripts only. Columns that exist only on the night (percent reporting, counted share, call time, the night model's projection) leave the regular pages.

### 1.2 done for Senate, governor and House (2026-12-23): regular pages read the official 2026 results

The user's decision (2026-12-23): the homepage's "2026 at a glance" and the race pages' 2026 Election section take the official figures where they differ, are sourced from the standard, and the feed files they read become obsolete. Where the standard has 2026 data for a race, use it; where it has none, the feed's data goes into the standard in that place, marked as not official yet.

- **The standard holds every one of the 506 seats and every county the feed has** (8,412 seat-and-county rows against the feed's 8,402), so nothing had to be brought in from the feed. County sums are within 0.3% of the race total in 498 seats; the eight outside are Alaska (first choices by borough against a final round), Maine (four races, 0.6 to 0.8% short) and New Jersey 6 and 8 (0.4 and 0.7% short), where the official county rows are incomplete.
- **Sides are data.** `data/edits/slots.csv` (race, candidate, slot, basis) sets the slot of a candidate where party alone does not: 21 rows. The standard's `slot` column for 2026 now follows the conventions of 2012 to 2025; `party` stays the candidate's own. The standard's rebuilt copy of the official file sums by party, as that file does.
- **Winners** of the Arizona, Iowa and Minnesota governor races are marked by the build (the leader of a state office's or certified count that names no winner), noted on the race. The official file's own call column is rebuilt unchanged.
- **Governor tickets** ("Katie Hobbs (DEM) / John Giles (PND)") had been added as people in phase 2. Six are merged into the candidate for governor and three renamed to the candidate.
- **`lib/results2026Seats.ts`** hands out one row per seat (`results2026SeatRows`) and one per seat and county (`results2026CountyRows`), built from the standard's totals and county table, the frozen forecast's seat list (seat going in, forecast margin and rating) and `data/firstRoundResults.json` (the earlier round of Louisiana's runoffs). The column names are the old file's, so the readers did not change. Columns that existed only on the night are blank; for a finished count `counted_share` is 1 and `projected_margin` is the margin.
- **Nothing in `lib/`, `app/` or `components/` reads `results_2026_seats.csv` or `results_2026_counties.csv`.** Scripts still do: the official-results pipeline takes its roster of races and its feed ids from the seats file (`scripts/results_2026/build.py`, `adapter_civicapi.py`), as do `scripts/specials/build_master.py`, `scripts/build-results-certified.py`, `scripts/tplReview2026.ts` and the writer itself (`npm run results-snapshot`). The files stay until the roster comes from the forecast's seat list.
- **What moved:** the twelve higher totals and Louisiana House 3 and Arizona governor as approved; Arizona House 3 (the feed carried 2,020 Republican votes in a seat it called unopposed; the Republican is outside the slots, to be confirmed against the canvass); names on the standard's spelling where the feed's had not converted (Rosa DeLauro, Hal Rogers, J.D. Ford and eight more); Louisiana House 3 and 4 name the leading Democrat; the race pages' note gives the official source and its date (a state office's file where the feed's row was shown before); Louisiana House 5 and 6 name the real leaders of the November round (the feed file repeated the runoff). The 2026 contested House vote reads D+12.01 (was D+12.02), national TPL moves by 0.002, WAR in the third decimal. Chamber margins, county TPL rows and both ballot files are unchanged.
- **Not done in this step:** the rounds of 2026 are still filed as `general` in the standard (Alaska House: the final ranked-choice round; Louisiana House 5 and 6: the runoff), with the earlier rounds in `data/firstRoundResults.json` only. The legislatures' AP snapshot (`results_2026_state_leg.csv`, `results_2026_state_leg_chambers.csv`: calls, share counted, chamber seat counts) is still read by `lib/stateLegResults2026.ts`, `lib/stateLegResultsSnapshot.ts` and `lib/yearPage.ts`; `/enight` reads its own archive and `results_2026_late_baseline.csv`.

### 1.2, rounds (2026-12-23): 2026 races decided in a later round are filed by round

Until now every 2026 race was one `general` round, so a December runoff was filed as the November election and Alaska's final ranked-choice round as a general election, with the earlier count only in `data/firstRoundResults.json`. They are now filed as 2012 to 2025 are:

| Race | Rounds | Deciding |
|---|---|---|
| Alaska Senate, Alaska governor | `rcv_first` (the file's lines; won on first choices) | `rcv_first` |
| Alaska House | `rcv_first` (first-round file) and `rcv_final` (the file's lines) | `rcv_final` |
| Louisiana House 5 and 6 | `primary` (first-round file, 3 November) and `runoff` (the file's lines, dated 12 December) | `runoff` |

- **Build:** `results_2026` in `races_more.py` takes the first-round file. The county step files the 2026 county file under the round its votes are nearest (Alaska's House counties are first choices; Louisiana's are the runoff) and no longer files the first-round file's copy of the same Alaska counties a second time. Precinct lines of Louisiana 5 and 6, which are the November vote, moved from `general` to `primary`.
- **No vote figure changed.** 41 total lines added and 18 removed (the same votes under their round, plus the 19 primary candidates of Louisiana 5 and 6). Ten of those candidates were not on the candidate list: nine new people, and Rufus Craig joined to `rufus-holt-craig` (open to review). The checks improved by the doubled rows that went away: county-file names not in the race 35 to 32, counties over the race total 560 to 559, precincts over the race total 20,020 to 20,018.
- **Readers:** nothing names the round `general` for 2026 any more. `results2026OwnRounds()` and `results2026CountyRounds()` in `lib/standard/tables.ts` give the round of the results file's lines and of the county file's rows; `lib/standard/results2026.ts`, `lib/standard/countyFiles.ts` and `lib/results2026Seats.ts` use them. The seat rows take a runoff's date and first round from the standard, not from the first-round file.
- **Checked:** full build accepted; seal; `standard:verify-ts` 0 differ in all 44 sections; past files, legislature files and 414 precinct files 0 differ; forecast guard; seat rows and county rows identical to the rows before the change except four Louisiana 6 first-round names now on standard names; generated page data unchanged.
- **Closed since (see the next section):** the legislature feed snapshot, Arizona House 3, the scripts that used the saved seat file. **Still open:** Alaska's 2026 first choices in the first-round file are the count saved before the certified final round replaced it in the results file, not a file from the Division of Elections: to be replaced from the Division's report (stage 6).

### 1.2, legislature and the saved files (2026-12-23, on the user's instructions)

**Arizona House 3, checked.** Jacob Parkman (Republican, 2,020 votes) was a registered write-in, not printed on the ballot: the Secretary of State's results file gives him a name-style id like its write-in lines (printed candidates have numeric ids), Fox 10 Phoenix (2026-10-20) calls him a write-in candidate, The Green Papers lists him as a write-in. The canvass PDF could not be opened (azsos.gov refuses automated requests). His row in `slots.csv` stays `O` and says so; the seat stays an unopposed Democratic seat.

**Legislature pages read the standard only.** The three modules that read the AP snapshot no longer do:

- `lib/stateLegResults2026.ts` took two things from it: the call for a race the results file names no winner for, and the counted share. The build now marks those winners itself (`results_2026` in `races_more.py`): in a race with a count, the candidates with the most votes hold the seats, unless the last of them is tied with the next or has no more votes than the candidates the file does not list. 899 candidates in 833 races (802 on a state office's or a certified count, 28 on a count that is not official, 6 with some winners named); the race's note says so, and the rebuilt results file leaves `called_winner` as the file has it (`standard_winner` carries the standard's flag). Every one of the 5,745 calls the page had is the same; 12 races nobody had called are now called for the leader (Georgia House 103, Hawaii 43, Ohio 44, Texas 61, and the open seats of six multi-seat races). A count from a state office or a certified count reads as complete.
- `lib/stateLegResultsSnapshot.ts` (the overview's chamber table) is built from the same module, with its own flip rules kept (a re-elected member holds the seat, a vacant seat is held against its last party, a special for a seat also on the regular ballot counts once). 96 of 99 chambers are identical to the AP-based table; Georgia, Ohio and Texas House differ by the newly called seats.
- `lib/yearPage.ts` sums the regular legislative races of the standard: 176,537,164 votes (D 98,640,506, R 75,084,616, D+13.3) against the AP file's 153,478,054 (D+9.3). The difference is the votes of unopposed seats, which AP reports as zero (Massachusetts +3.0M, New York +2.3M, Maryland +2.2M, Georgia +2.2M, Alabama +1.5M).
- **Two bugs found on the way** in the legislature loader: its filter for lines that are not people dropped any name containing "blank" or "void", so four real candidates were missing (Emily Blanks, the winner of Kansas House 33; Rick Devoid and Dennis Blankenbeker in New Hampshire; Mason Blankenship in Ohio House 68); and a write-in who won a seat (John Bradley, Tennessee House 93) was not shown. Both fixed; the filter is now the standard's rule. Chamber margins of 2026 move in three states: Kansas House adjusted R+4.07 to R+4.02, New Hampshire D+11.61 to D+11.71, Ohio D+5.22 to D+5.26.
- The AP file itself (`results_2026_state_leg.csv`) stays: it is the source of the certified counts for states without a state adapter, read by `scripts/results_2026/build.py`. `results_2026_state_leg_chambers.csv` is read by nothing.

**Scripts that used the saved seat file.** A script that analyses can read the standard; a script that produces the standard's inputs cannot (it would read its own output), and reads the official files or a fixed list instead:

| Script | Took from the seat file | Now |
|---|---|---|
| `scripts/tplReview2026.ts` | 2026 margins and totals | `results2026SeatRows()` (the standard) |
| `scripts/results_2026/build.py`, `adapter_civicapi.py` | the list of 506 seats with their feed ids | `data-entry/seats_2026.csv`, a fixed list (six columns, no votes) |
| `scripts/specials/build_master.py` | the two 2026 Senate specials' votes | `data-entry/results-2026/races.csv`. Ohio's total is 4,686,455 (was the feed's 4,686,101). The rebuild also brought South Dakota's 2012 utilities commission special up to the figures the standard already held. |
| `scripts/build-first-round-results.py` | Alaska's 2026 write-in totals | the write-in lines of `results-2026/candidates.csv` (same figures) |
| `scripts/build-results-snapshot.ts`, `build-results-certified.py` | they write and overlay the files | unchanged: they are the election-night record's own tools |

So `results_2026_seats.csv` and `results_2026_counties.csv` are now read only by the election-night tools. `standard:verify-ts` compares specials with the copy frozen in December; the three specials changed since are listed in the script (`SPECIALS_CHANGED`) and left out of that comparison.

**Checked:** full build accepted; seal; verify-ts 0 differ in 44 sections; past files, legislature files and 414 precinct files 0 differ; forecast guard; typecheck; atlas slices rebuilt (changes: the counted share, the 12 calls, the 5 districts above); related browser tests 102 of 102.

### 1.3 (2026-12-23): results still outside the standard, each brought in or written down as staying out

| File or module | Decision | Reason |
|---|---|---|
| `data-entry/turnout_first_round.csv` (15 first-round totals) | **Brought in.** `lib/turnout.ts` takes the round before the deciding one from the standard (`loadFirstRound`). The file is no longer read. | 14 of its 15 rows were already in the standard as a round. The 15th (Maine 2 in 2024) was decided in one round with the same total, so it only loses its asterisk. |
| Alaska House 2024 first choices | **Fixed at the source.** The precinct file has no write-in line; the Division of Elections' Election Summary Report (official, 2024-11-30) gives 750, total 329,555. Added as `official=` in `scripts/build-first-round-results.py`; one line added to the standard. | The turnout file had the right total, the standard was 750 short. |
| `data/rcvPartyVote.ts` | Stays. | Generated by `build-first-round-results.py` from `data/firstRoundResults.json`, the file the standard reads its first rounds from. It is a second output of one source, not a second copy of hand data. |
| `data/outsideRunnerUps.ts` (9 named runners-up) | Stays until the data fixes (stage 3). | The standard holds 3 of the 9 as a lone "Other candidates" line of the same votes and 6 inside a larger "Other candidates" line (Alaska Senate 2016; Louisiana 2 in 2012, 2014, 2016; Louisiana 3 in 2022; Montana 2 in 2022). The nine need their own lines in the source files first; then the module is read from the standard. It is imported by a browser component, so it must stay a small module or become a generated one. |
| `data/popVoteData.ts` | Stays until 3.5. | The popular-vote table moves onto the stored sums there (item 7); 26 of 32 national rows differ today. |
| `data-entry/state_leg.csv`, `state_leg_composition_2012_2015.csv` | Stay out. | Chamber composition is the state of a chamber (holdovers, party switches, vacancies), not a result. Their vote columns are chamber sums and move with 3.5. Seats won are checkable against the standard's winners (the listed check "winners not equal to seats"). |
| `data-entry/certification_2026.csv`, `recounts_2026.csv` | Stay out. | Status records from news and state notices for the Results page's certification section; no vote figure is read from them. |
| `data-entry/state-leg-specials-2026.csv` | Stays as a source file. | The field of each 2026 legislative special (candidates, vacancy), input to the specials list, which the standard reads. |
| `data-entry/house_2024_pieces_2026_lines.csv` and the by-district tables left as generated files (item 23) | Stay until stage 4. | Each is a figure per district on a given map; stage 4 chooses one figure per race, district and map. |
| The legislature feed snapshot (`results_2026_state_leg.csv`, `results_2026_state_leg_chambers.csv`) | Open (rest of 1.2). | Still read by `lib/stateLegResults2026.ts`, `lib/stateLegResultsSnapshot.ts`, `lib/yearPage.ts`. |

`scripts/build-first-round-results.py` could not be rerun as it stood: Alaska's 2026 House entry read first choices from the 2026 results file, which now holds the certified final round. The entry on file is kept as it is on a rerun. A rerun also moves 33 by-district estimates of Georgia's 2020 Senate first rounds by 1 to 5 votes (the precinct inputs changed since the file was built); those were left as on file, and only the Alaska 2024 entry was replaced.

### 1.4 (2026-12-23): the precinct build

Four parts (items 9, 10, 15, 17). No figure in `data/standard/` changed; the checks list gained two listings.

**The match to certified totals is a build step.** `scripts/precincts/reconcile_to_certified.py`, run by hand after the builders and writing into the precinct files, is now `scripts/standard/precinct_match.py`, called by the build's `precinct` step on every precinct file it takes in.

- The rules are the script's, unchanged (swapped, scaled, halved, spread; an office-year changes only when that brings it closer to the certified figure).
- The yardstick is the standard as staged by the same build, not the site's CSV files: the race's figure for each side and its county rows, in the round the precinct sums are nearest. A file on the `slot` basis holds the race's two candidates, so the figure is each side's leading candidate; the side's sum would have rescaled Alaska's 2022 governor race, where two Republicans ran (found on the first run and fixed before anything was accepted).
- Against the old yardstick, 650 of 655 office-years have the same certified figure. The others: Arizona 2026 governor (29 votes: a second Republican line), Idaho, Nebraska and South Dakota 2026 Senate (the independent now stands on the Democratic side, as `data/edits/slots.csv` files them; the old script skipped these), and Wisconsin's 2012 governor recall, which is a special in the standard and is no longer matched.
- Run on the accepted tables the match changes nothing (0 of 116 office-years looked at), so a build changes precinct figures through it only when a builder brings a new file or a certified figure or county row changes. Then the offices matched are listed in the report ("statewide offices matched to the certified county figures in this build"), with a second listing of the 32 office-years left alone and why.
- The coverage grid (`data/precincts/coverage.json`) is not build output. The build leaves the cells of the offices it matched in `.standard-work/precinct-accept.json`, and accepting the build writes them.

**The build no longer reads `public/precincts/results/`.** A precinct file is a builder's new output where there is one, and otherwise the file the accepted tables give (`rebuild` in `precinct.py`).

- Builders write `data-entry/precincts/built/{ST}/{year}.json` (not tracked; `PRECINCT_BUILT_DIR` to write elsewhere) through `scripts/precincts/site_files.py`: `current()` to read (the builders' folder first, then the site's file), `built()` to write. All seven builders and the three check scripts use it.
- The build takes every file in that folder, matches it, converts it; accepting the build clears the files it took. So the order after a builder is: `npm run standard:build`, read the report, accept. Running `reconcile_to_certified.py --write` is no longer a step.
- A builder cannot take a state-year out: `build_results_older.py prune` stops if every office of a file would go.
- The conversion record's `after` table (what was changed after the builder) is read from the staged tables.

**The browser files are written at build.** `npm run precinct-files` (`scripts/standard/write-precinct-files.ts`) writes the 414 files from the standard in 4 seconds, byte for byte the files the Python writer gives. It runs in `prebuild` and `predev` before the steps that read the files, and in CI before the checks; CI then compares its output with the Python description of the layout, value for value. The TypeScript copy exists because the deploy build has no pyarrow. Checked by moving the folder away and regenerating it: identical, and git sees no change. **Taken out of git on 2026-12-23 with the user's approval** (`git rm -r --cached public/precincts/results`, and the folder is in `.gitignore`): 414 files, 108 MB, no longer tracked.

**Every builder writes a conversion record.** Added to `build_results_older.py`, `build_results_swdb.py`, `build_results_2024.py` and `build_alaska_rcv.py`. These four record from votes per shape onward (the block split and the rounding), not how a reported precinct reached its shape: the older-years builder is handed votes already on shapes, California's rows with no shape are spread before the record starts (their votes are in the record's notes), and 2024 and Alaska place votes on the base precincts themselves. No record exists for files built before the recorder (option A, unchanged): the record fills as state-years are rebuilt.

**The two in-place edit scripts are gone** (see item 7 above). `fill-county-house-2018-me-cd2-rcv.py` wrote into `county_house_results_2018.csv`; `fill-state-leg-pres2024-gaps.py` wrote into `data-entry/state-leg-pres2024/`. What other scripts import from them is kept under the new names.

**Tested end to end** in scratch folders (nothing accepted): Alaska 2022, Delaware 2024 and California 2016 were rebuilt by their builders into a builders' folder and a full build was run on it. The build took the three files, matched California's 2016 president to the certified figures (27 counties scaled, 1 spread: the note already on file), and reported no figure change against the accepted tables; the three conversion records gave back exactly what the builders wrote; the coverage cell the build would write equals the cell on file. A Delaware rebuild through the older-years builder (not what Delaware's files are built from today) confirmed that builder's record the same way.

**Checked:** two full builds, the second accepted (no file changed but the checks list); seal; `standard:verify-ts` 0 differ in 44 sections; past files, legislature files and 414 precinct files 0 differ; forecast guard; typecheck; `npm run prebuild` from a checkout without the precinct files.

### 1.5 (2026-12-23): sources

Three parts (items 4, 6 and the list in 8). No result figure changed: the build's "What changed" section is empty, and only `source` columns moved (11 totals files, 16 county files).

**The ranking is applied.** `scripts/standard/source_choice.py` holds the rule: an exception in `data/edits/preferred.csv` wins; otherwise the better kind (`state_certified` > `county_official` > `state_unofficial` > `compiled` > `press`); between two sources of one kind, the one already held stays. The only point where two sources hold the same race and round today is a special election that is on the specials list and in a regular file. There are 43 such rounds; each is a line of `data/standard/races/source_choices.csv` (kept, set aside, why, whether the figures differ). In 27 the figures differ, and the check "two sources gave different figures for a race and the ranking set one aside" lists them. Every choice came out as the build already had it, which is why no figure moved: 34 are ties between compiled sources, 6 keep a state election office over a compiled list, and 3 keep the AP-certified 2026 legislative count over the specials list by the two exceptions in `preferred.csv` (level `total`, 2026, state_house and state_senate). Without those two lines the ranking would replace the AP rows with the list's. A check stops the build when an exception is not used. No county, district or precinct rows are on file from two sources for the same race, so the chooser has nothing to decide there yet; a state-file replacement calls the same `Choice.pick`.

**Known sources replace the stand-in.** Three routes, in this order:

1. The adapter's own knowledge (`scripts/standard/county.py`): House county rows carry the label of the piece they came from (`piece_source`: OpenElections, Wikipedia, MEDSL, the Indiana, Louisiana and Maine state files, a state canvass; rows built from district or precinct files are `site_derived`); statewide offices' county rows take the race's source from `statewide_races.csv`; special elections' county rows are Wikipedia; first-round county rows take the source named in their file.
2. `data/edits/row_sources.csv`, now 106 county lines and 81 total lines. `level` is `county` or `total`; at level `total`, `places` holds slots (a line can name the D and R rows of a race). Later lines win. A line with no districts or places does not override a House row labelled by its piece; a line with them does. A check stops the build when a line matches no row.
3. What is left stays `site_files_2026-12`.

New on the source list: `algara_amlani` (county Senate and governor 2012 to 2015), `tonmcg_county` (county president), `house_clerk`, `site_derived`, and the precinct compilers `dra`, `swdb`, `mggg`, `tlc`.

What could not be given a source: the base rows of the four past-results CSVs for 2016 to 2024 (president 168 races, Senate 240, governor 153, House 2,113; 6,729 rows). They were typed in from spreadsheets with no source recorded and later audited against Wikipedia; only the rows the audits changed carry a source. They stay under the stand-in, which the list shows as `not_recorded`. Six county rows also stay: District of Columbia president 2024 (3) and one Missouri county in the 2024 Senate race (3).

Three attributions rest on the audit log and the file layout, not on a recorded download, and are marked "likely" in the `basis` column: county president 2008, 2020 and 2024 as the tonmcg compilation, and the OpenElections states of the 2024 House county file. Some rows changed from one named source to another because the piece label or the file's own source field now wins over a broad line (MEDSL to OpenElections 11,766 rows; OpenElections to MIT precinct returns 3,180; MEDSL to Wikipedia 2,763).

The 80 corrections that name `site_files_2026-12` are all "on file" (the source file already holds the corrected figure), so none is set aside; their `source` column records the source the row carried when the correction was made.

**The list of sources in use is generated.** The build's last step (`step_sources`) writes `data/standard/sources_in_use.csv`: one row per level (total, county, precinct), office, year, state and source, with the source's kind, the number of races and the number of rows. The data still on compiled or press sources is its rows of kind `compiled`, `press` and `not_recorded`; the report prints the summary under "Sources in use". Precinct rows count precincts per file under each source the file's label names; a label that names a state's own file counts as certified. By-district tables are left out. At this build, race totals by kind, in races: certified 4,346, compiled 43,286 (the legislature's Klarner files), press 2,731, not recorded 2,674. County rows: certified 60,637, compiled 300,572, press 97,707, not recorded 6. Precincts: state files 458,146, compiled 2,446,997.

### 1.6 (2026-12-23): automated checks

Four parts. No figure in `data/standard/` changed; one file did (`raw_files.csv`).

**The raw-file fingerprint is a build step.** The build's last step (`raw_files`) hashes every file under `data-entry/` (55,718 files, 43.7 GB, about 30 seconds), writes `raw_files.csv` and compares it with the list of the last accepted build. The report's "Raw files" section names every file that is missing, changed or new. A missing file is a listed check; a changed or new file is the ordinary route for new data and is there to be read. Accepting the build renews the list. `npm run standard:fingerprint` now only compares; it no longer writes the list or the seal. `data-entry/precincts/built/` is left out (a builder's files, cleared on accept). The first run found what the by-hand check had missed since its last run: `special_elections.csv` changed and `seats_2026.csv` new, both from step 1.3.

**The build reads nothing frozen.** Two inputs came from `data-entry/site_files_2026-12/`:

- The national popular-vote table, for the listed check of the standard's national sums. The check now reads the table the pages read (`data/popVoteData.ts`, `pop_vote_table()` in `build.py`). The two were equal in all 32 rows, so the check lists the same 26 lines.
- `county_house_notes.json` (169 hand-attached notes on House county rows). It was never a comparison copy; it is now `data-entry/county_house_notes.json`, a source file kept by hand. A new note is a new entry.

What stays in the frozen folder is read by the verifiers only (`races.json`, `stateleg.json`, `special_elections.json`, two fingerprint files); its README says which reads what.

**`standard:verify-ts` knows about corrections.** It reads `data/standard/corrections_applied.csv`. A difference is counted "of corrected races", printed, and does not fail the run when the record names the correction's state (by letters, by race id, or by state number in a district code), holds the correction's old value on the file's side and its new value on the standard's side. Shares, margins and totals in the same record move with the figure and are covered with it. Where only fingerprints are compared (the four county modules, the by-district tables) the state and the correction's level decide. A line taken out by a correction accounts for a row count lower by that many. Tested with five corrections that were never accepted (Ohio governor 2022 total and one county, Texas House 7, Pennsylvania House 10, Ohio attorney general): each showed as one corrected difference in its section and nothing else moved; before the district-code rule was added the Texas one failed the run, which shows an unexplained difference still fails. Limit: any other change inside a record that a correction touches is hidden with it; the printed line is there to be read. The loaders read `data/standard/` by literal path, so the verifier cannot be pointed at a staged build; the test ran in a scratch copy of the tree.

**What a build needs beyond git is measured.** The build records every file of the repository it opens to read (Python's opens and the Parquet files handed to pyarrow and pandas) and compares them with `git ls-files`. A file that is not in git and not under an entry of `NEEDS` in `build.py` stops the build, so the list cannot fall behind. Result: the full build reads 2,360 files, 503 of them not in git, all `data-entry/precincts/raw/medsl/*/by_state/*.parquet` (80 MB); the short build reads 585 files, all in git. The second entry of `NEEDS` is the builders' folder, empty unless a builder has run. Programs: python3 with pyarrow, numpy and pandas; node with the repository's packages; git. `npm run standard:build -- --needs` prints the list and whether each is present. Not seen by the record: files read by the programs the build starts (the export of district modules, which reads tracked modules). Since 2026-12-24 the 503 as-reported precinct tables are tracked (a `.gitignore` exception for `data-entry/precincts/raw/medsl/*/by_state/*.parquet`), and the list holds only `data-entry/precincts/built/`.

### 2.1 (2026-12-24): name review

Every person on the list who could be two people, or who could be on the list twice, was read. No vote figure changed; rows moved between people. The list went from 52,072 people to 51,760.

**What was read.** The 683 people holding both a legislative and a federal or statewide record who were not in the 2026-12-08 review (the 150 automatic "same party, within six years" joins among them); the 125 automatic spelling joins with rows on both sides that are not the same seat, party and six-year span; everyone with two seats in one regular year (186); the 14 nickname pairs of 12-22 and the 184 renames of 12-23. About 60 people were looked up outside the data (state legislature pages, Ballotpedia, news); the rest were settled from the record.

**One person split in two (27).** Two people of one name whom the list held as one: Bill Schuette and his son Bill G. Schuette (MI); Rep. Robert Garcia and the Assembly member of the same name (CA); Robert Q. Williams and Robert Larry Williams (SC); Brenda Jones (MI); John Adams (OH; and WA); Rick Snuffer and Richard Snuffer (WV); Michael Johnson (KY); David Pierce (NH); Chris Turner (LA); Melissa Smith (MT); Frank Davis (VT); Mike Murphy (PA); Mike Jones (MO); Jack Williams (AL); Paul Anderson (MN); David Johnson (IA); John Wilson (KS); Mike Thompson (KS); Mark Fisher (MD); Brian Johnson (MN); Jeff Coleman (MO); Chris Brown (NJ); Joe Miller (OH); Tim Reed (SD); Chris Kennedy (CO); and Jim Davis from Jamie Davis (LA), set apart as unclear. Each has a row of evidence in `candidate_names.csv` and, where the two share a spelling, rows in `candidate_in_race.csv`. Rows moved to an existing person the same way: William C. Harris (GA House 126, 2018), James Lee Anderson (WY Senate 28, 2016 to 2024), and the two Georgia 2014 "J. R. Stephens" rows to Ron Stephens and Mickey Stephens.

**Two entries joined into one (338).** One person the list held twice. Found three ways: by lookup (Frank Della Valle, NY); through the 2026 candidate list, which names a seat's candidate by one form while the seat's 2026 result has the other (75: Andy and Andres Vargas, Jo and Joanne Comerford); and by a sweep of all years for two entries in one seat with the same party, first initial and surname and no year on both (262 of 322 pairs: 105 where one source prints initials, as Delaware and Georgia 2014 do; 47 spelling slips; 111 short and long first names, each read). Each has a ruling in `candidate_rulings.csv` and a redirect in `candidate_aliases.csv` (340 new redirects). 54 joined people were put back on the name they are known by.

**Left apart.** Relatives who followed each other in a seat (Buckner CO, Weninger AZ, Andrus ID, Cohenour MT, Blackmon MS, Gergely PA, Craven RI, Roeber MO, Koskan SD, Linthicum OR and others). Not settled from the record and not joined: Patrick Long and Pat Long (NH), Alisson Turcotte and Al Turcotte (NH), Kristine Geis and Kris Geis (OH), Pat Higgins and Patti Higgins (AK), Mike Eaves and Morgan Eaves (KY), Chip Chipman and Cody Chipman (MI), Chardale Murray and Charlie Murray (SC), Cassandra Mitchell and CJ Mitchell (TN), Lloyd Dike and Lynn Dike (VT), Terry Lee and Tony Lee (WI), Matthew McLaughlin and Mike McLaughlin (NH). Left joined though unclear: Ben Bosley (VT). Robert Murray of California and of Virginia are ruled different people.

**Tools and rules that came with it.**

- `scripts/standard/split-candidate.py` makes two people of one (by spellings or by races). `rename-candidate.py` gives a person back an earlier address of their own in place of a numbered one.
- Federal totals honour `candidate_in_race.csv` (they did not pass the race to the name lookup).
- The hand-kept 2026 lists name a person by a name and a seat. The candidate pages now take the person from the seat's own 2026 race (`candidateIdInSeat2026`, `lib/stateLegResults2026.ts`), and a sitting or leaving member whose name two people share from the one of them with a race in that seat (`lib/stateLegCandidateIndex.ts`). The 2026 candidate rows carry `candidate_id`.
- The join between the legislative and the federal WAR tables skips a name two people share in the state (`lib/stateLegWar.ts`).

**Found and left for stage 3.** The New Hampshire 2022 House file has candidate names on the wrong districts (50 people shown in several districts). 1,174 rows hold a surname only (NH 2014 House 693, TX 2024 263, AL 2014 179). Four races hold one person on two lines (VA House 48 2025, RI House 73 2018, NY House 26 2024, LA House 72 2015). Run-together names (Davisjackson, Dawkinshaigler) are 2.2.

### 2.2 (2026-12-24): names not yet fixed

No vote figure changed. The list went from 51,760 people to 51,722.

**Names a source ran together.** One compiled source drops the space or hyphen inside a name, in two ways: a double surname ("Watsoncoleman", "Hassellthompson") and a middle name joined to the surname of a person filed with a first initial or known by the middle name ("S. Quintonjohnson", "Galen Waynehigdon"). 150 such names were found (a surname of ten letters or more, not shared, that splits into known surnames, in a row of that source) and each was looked up (Ballotpedia, state legislature and election office pages; about half were found there, the rest are written out as the name itself gives). About 110 people were renamed: to the name they are known by where a source gives it (Quinn Johnson, Lacy Clay, Roger Romine, Dee Dawkins-Haigler, D.J. Jordan), to the full name with its spaces where none does (John Wiley Boone). 39 turned out to be a person already on the list and were joined (Bonnie Watson Coleman, Lorena Gonzalez, Beth Harwell, Shannon Erickson for "Shanerickson", Vernon Stephens for "Verstephens", and the Oregon 2018 "Barbara Steinerhaywood", who is Elizabeth Steiner Hayward). One left as it was, unclear: Chachira Delphine Smithrobinson (PA).

**"Wm".** Wm Morris is Shannon Morris (DE, joined), Wm Romine is Roger Romine (WV), Wm. Lacy Clay is Lacy Clay (MO); Wm Dettmering (SC) and Wm Sneller (MI) are written William, the name they go by not found. "Chas" (Chas Vincent, Chas Cannon) is the name the two go by and stays.

**Full middle names.** Nothing to change: the standard keeps a middle word only where it may be half of a two-word first name and no spelling leaves it out (`SECOND_PARTS` in `names.py`), and the hand-kept lists are on the standard's names.

**Lists and their builders.**

- `data/senateCandidatesByYear.ts` and `data/governorCandidatesByYear.ts`: their generators write the standard's names (five Senate names lost a "Jr.").
- `scripts/build-state-leg-candidates-2026.mjs` and `scripts/build-state-leg-outgoing-2026.mjs` convert each name as they read it (`scripts/standard/names.mjs`), before their own joins: the Nebraska party file and the roster are on the standard's names, and a join of a source spelling to them lost the party. The 2026 list takes the name from the seat's own race where two people share it. `scripts/build-state-leg-incumbents.mjs` runs `apply-names.py --write --only` on its file. All three now reproduce the files in git; `apply-names.py` after them changes nothing.
- Two parties the leaving-members builder used to take from a roster that has since moved on (Nate Schatzline, Brian Birdwell, Texas) are written in the source list.
- `data/outsideRunnerUps.ts` (nine names) is unchanged: four of its people are not on the standard's list until their rows come in (stage 3).
- `merge-candidates.py` carries the id into `candidate_in_race.csv` and `party_assignments.csv` and the name into `corrections.csv` (a joined name had left one correction without its person).

### 2.3 (2026-12-24): a page for everyone

Every person on the standard's list has a candidate page at their id: 51,665 people, 51,665 addresses. Before, about 1,780 people had none.

**Why people had no page.** The pages come from three older indexes (federal, legislature, down-ballot statewide). Each one misses whole kinds of race:

| Cause | People |
|---|---|
| Candidates of special elections for a legislature (no index holds them) | 717 |
| Minor-party and independent candidates for Congress and governor; members for House districts no longer on the map (Susan Davis CA-53, Aaron Schock IL-18) | 501 |
| Legislative candidates in a district no longer on the map (the index walked today's districts only: 239 past races in Massachusetts, New Hampshire, Vermont, Maryland, North Dakota) | 290 |
| Candidates of federal special elections | 129 |
| Lost in a first round (Louisiana primaries, ranked-choice first choices) | 75 |
| A real name the "not a person" filter threw out because it contains "blank" or "void" (Megan Blanksma, Rick Devoid, ten more) | 12 |
| A surname alone where a source printed no first name (New Hampshire 2014, Texas 2024: stage 3 will name them) | 45 |
| On the list with no race (see below) | 9 |
| Other mixes of the above | 4 |

**What was built.**

- `lib/standardCandidateRecord.ts` reads a person's races straight from the standard (everything but president). `scripts/buildCandidatePages.ts` uses it twice: races a page does not already show are added to it (1,643 races on 1,583 pages: special elections, old districts, first rounds lost), and a person no index holds gets a page from it alone (1,413 people). The rule for "already shown": the page's own rows are counted by year and kind of office, and that many of the person's standard races of that year and kind are taken as shown, regular elections first.
- The legislature index now walks districts that are no longer on the map (`retiredDistrictName` writes "berkshirehampshirefranklinhampden" as "Berkshire, Hampshire, Franklin & Hampden"). Their rows link to the chamber page, since the district has no page.
- One rule for a ballot line that is not a person, the standard's own: `NOT_A_PERSON` in `lib/candidateSlug.ts`. The index, the atlas lists, the 2026 loader and `derive-state-leg-candidate-flags.py` use it. "Blanks" is a line; Emily Blanks is a person.
- `candidateHasNoPage` and the list `none` in `data/candidateAddressRules.json` are gone. Where a link built from a name would miss a page (the id spells the name another way), the address is in the rules file's `other`.
- The search index and the sitemap list the 1,413 new pages (`standardOnlyPeople` in `lib/candidatePages.ts`, file `standard-only.json.gz`).

**Pages that showed the wrong person, found on the way and fixed.**

- 19 federal pages held two people of one name from different states (John Lewis of Georgia and of Montana, Steve Cohen of Tennessee and of California, Scott Walker of Wisconsin and of Delaware, Dan Sullivan of Alaska and of Massachusetts). The federal index now makes one page per person where the standard keeps them apart, and tells two people in one state apart by the race (`idInFederalRace`). A federal page keeps only its own person's WAR rows.
- A legislature page took both people where one person's id was the bare name and the other was met first (Brian Johnson, Minnesota); the same where the id was name + state (Chris Turner, Louisiana). Fixed in `getPerson`.
- A federal page with a presidential entry had no state, so it was not joined to the person's other records (Kamala Harris had two pages).

**Names fixed on the way (57 entries joined, people 51,722 to 51,665).**

- Mitt Romney had 51 entries, one per state of the 2012 presidential race: joined. Kamala Harris's California entry (attorney general, senator) joined to the presidential nominee's.
- Five duplicates: "Independent Mayers" (a party note read as a name; he is Richard Benedict Mayers, Illinois), Woodson Bradley (North Carolina, on the list twice), Mike Holcomb (Arkansas House 10: "Judge Mike Holcomb" in 2012), Jesse St. Gelais (Massachusetts 8th Bristol), J.R. Riggins (Wyoming House 59, filed "Jr. Riggins" in 2024).
- Alisson Turcotte (New Hampshire), left apart in 2.1, is joined to Al Turcotte: no result row was ever filed under Alisson, and the 2026 list's Alisson Turcotte stands in Merrimack 11, where the certified result names Al Turcotte.
- `merge-candidates.py` now clears the "shared name" marks when the name is no longer shared.

**Effect on figures.** No vote figure changed. Legislative WAR is computed from each person's races, so it moved: 24 rows are new (races of the twelve people the filter had thrown out), and 111 of 51,261 rows moved by more than half a point (New Hampshire 55, Massachusetts 42), where a person's races in an old district now count in their record. The largest move is 7.9 points (John Velis, Massachusetts Senate 2020). The frozen 2026 forecast is untouched (`check-final-2026` passes).

**Still as it was.**

- Seven people have a page from the special-election list alone: their special was held with a regular election, and the race's own file does not name them (Andy Holleman, Alaska Senate M 2020). The regular file and the list disagree on those races: stage 3.
- A page from the standard alone has no projection or fundraising line, and WAR only where the WAR table already scores the race.
- Alaska's 2026 ranked-choice races show final rounds with zero votes for the eliminated candidates (first choices are stage 6).

### 2.4 (2026-12-24): moved addresses

**The one list.** `data/standard/candidate_aliases.csv` holds every address a person's page has had and whose page it is now (52,476 rows). The page build checks it on every run and prints the result: old addresses that reach no page, and old addresses that reach another person's page. Both are 0.

**Checked against the live site.** The pages of the live version (v4.20) were rebuilt in a separate checkout and all 127,804 addresses that work there (pages, ids, old spellings) were followed in the new build.

| Result | Addresses |
|---|---|
| Lead to the same person's page | 127,791 |
| of them: the page's address changed (a name written out or a duplicate joined) | 1,179 |
| Lead to the page of another person of that name (a split, below) | 13 |
| Dead | 0 |

The 1,192 addresses that changed are in `docs/address-moves-2026-12-24.csv` (address, where it led, where it leads, names).

**Found and fixed.** 18 addresses were dead before this step (pages of split people under an old spelling, "-unlisted" page names, the Alisson Turcotte page): 16 rows added to `data/edits/candidate_aliases.csv`, the rest closed by the joins above. Nine old addresses of split people pointed at the other person of the pair (`robert-garcia-ca` at the congressman; it is the Assembly member's): corrected to the person the address names.

**The 13 that now show a namesake.** Each is an address whose page held two people until the 2.1 split; it now leads to the person whose name the address spells: `brenda-jones`, `chris-turner-la`, `david-miller`, `david-w-pierce` (2), `jim-davis` (2), `kimberly-rice`, `michael-e-johnson` (2), `rick-snuffer` (2), `steven-jacob`.

### 3.1 (2026-12-24): the lists sorted by cause, and the explain rules

Every item of the 21 listed checks was sorted by cause (the build writes every failing item in full to `.standard-work/check_items.json`). The user approved three rules and two rulings the same day:

- **A gap between places and the race total is explained by rule** when the Democratic and Republican figures agree and only other votes differ; when it is under 0.1% of the race or 5 votes; or, for a precinct file converted to today's precincts, when it is within 1% of the race (`sum_gaps` in `scripts/standard/build.py`). The state-certified total stays the figure.
- **Anything else is fixed, or has a row in `data/edits/explained.csv`** (check, item, cause, source, date). `item` is the race id for the sum and winner checks and the item's text for the others. The build stops on a row that no longer explains anything.
- **President:** one winner per state; `seats` keeps the electoral votes.
- **Special-election list:** where a special is also a race and the race holds another Democratic or Republican count, the list shows the race's figures and keeps its own in `special_details.csv`, column `list_figures` (19 specials of 2026; Texas House 93 turns from R +48.87 to D +2.27 because the race counts the withdrawn Democrat's votes as Democratic).
- A race with no count, or held as party sums only, names no winner and is counted, not listed. The log of the source ranking's choices and the statewide offices the certified match left alone are counted too: each line carries its reason.

The report prints the counts under "Gaps explained". After this step the full build lists: counties 38 races (from 1,419), precincts 3,044 (from 28,315), winners 16 (from 405), specials on two lists 0 (from 27).

Found while sorting:

- Maine 2026: all 184 county gaps equal the state's overseas-ballot (UOCAVA) line, which is in no county. Explained, not an error.
- The four counties whose district shares add up to 0.996 dropped slivers under 0.5% without renormalising. Left as they are: the frozen 2026 turnout model read these shares.
- Illinois' 2026 legislature is still on the election-night compiler; the State Board of Elections' official canvass differs (Senate 59: 74,984 against 74,259). To be read through an adapter. (Done, see 3.2.)
- Winners marked in a source file: West Virginia Senate 3 and 17 (2024). The adapter marks a U.S. House winner elected unopposed with no count.

Split precincts whose pieces do not add up (29,031 precincts in 663 groups): 27,232 are off by 1 to 3 votes (rounding); 1,799 are larger, 1,722 of them Washington's 2020 state House (two posts per district), the rest Alaska Senate 2012 and 2014, South Carolina House 2026, Vermont 2022.

Still listed and not sorted further: by-district rows not on the district list (30, stage 4), the popular-vote table (26, step 3.5), as-reported lines over 105% (2,183, sorted by table only). Official figures looked up for the remaining county, winner and total items are on the review page ("Stage 3 lists by cause"), awaiting approval.

### 3.2 (2026-12-24): the fixes, from official sources (second approval)

Approved by the user on 2026-12-24 from the old and new figures on the review page.

- **Precinct rule extended.** For precincts the size rules (under 0.1% or 5 votes; converted file within 1%) are applied to the Democratic and Republican votes alone; a gap in other votes is explained (`sum_gaps(..., sides_only=True)`).
- **Race totals** (13 rows of `corrections.csv`, level total): New York House 3 and 19 (2016), Ohio House 8 (2018, the amended canvass: 177,892 to 89,451), Maine Senate 2014, New York House 3 (2024), Indiana Senate 18 (2024, an "Invalid Votes" line removed), New Jersey Assembly 5 and 16 (2023).
- **County rows** (341 rows of `corrections.csv`, level county): Missouri Senate 2022 (all counties, from the Secretary of State's canvass), Maine House 2 (2016, including York County rows that belong to district 1), South Carolina House 1, 2 and 7 (2016), Arizona House 3 (2016), Alabama House 1 (2016), Maine Senate 2018, Arizona House 9 (2022, Maricopa). The county sum check now runs after the county corrections.
- **Special elections decided by runoff** that the list held on their first round: eleven rows of `data-entry/specials/special_elections.csv` now carry the runoff (Georgia House 2 and 22 in 2014, Louisiana Senate 2 and House 77 in 2017, Texas House 28, 100 and 148 in 2019, Georgia Senate 39 in 2020, Texas House 2 in 2023, Texas Senate 9 and Georgia House 23 in 2025). Two new optional columns: `first_round_candidates` (JSON `{"round", "total", "candidates"}`: the build files those lines as an earlier round of the same race, with no winner marks, and takes the race's year from `first_round_date`) and `seats`.
- **Two-seat specials.** New Jersey Assembly 15 and 38 (2018) were one row holding two separate one-seat elections: now two rows each (new ids ending `-2`). North Dakota House 15 (2024) was two rows for one two-seat election: now one row with `seats` 2.
- **Mississippi House 77 special (2026).** The results file held the 1 December runoff as the election of 3 November. Its lines are now the certified first round (Sullivan 3,364, Dunn 2,758, Gaddis 1,498, Williams 752) and the list holds the runoff with the Secretary of State's figures (2,133 to 1,143).
- **Illinois legislature (2026).** Read from the State Board of Elections' Official Canvass by a new adapter, `il_sbe` (`scripts/results_2026/adapters_direct.py`), totals and counties: 108 of 157 totals changed, every race now has county rows that add up, no leader changed. A write-in candidate the canvass names is a line with party "Write-in", not a person.
- **Hand-entered official rows for 2026:** `data-entry/results_2026_official_rows.csv`, applied by `scripts/results_2026/build.py` (`total`, `county` and `no_counties` rows; described in `data-entry/results-2026/README.md`). County rows of Indiana House 7 and 21 and Senate 11 (St. Joseph County was missing) and Nevada Assembly 39 (from the two counties' final reports). Nevada Senate 17's partial county rows are removed until the state's page is downloaded by hand.
- **Louisiana House 60 (2015):** Chad Brown is marked the winner in `LA-2015.json`. The Secretary of State's files hold the primary of 24 October (Brown 7,622, Barker 4,240, both marked for a runoff) and no race for the district on 21 November; the second-placed candidate withdrew (the withdrawal itself is from Wikipedia) and Brown took the seat.
- **Explained, with the office's figures on file** (`explained.csv`): Kansas House 2 (2012), Maine Senate 2014 and 2018, Maine House 2 (2016), Arizona House 9 (2022).

After this step the build lists: counties 4 races (2018 and 2024 Maine House 2 and 2024 Alaska House, where the gap is probably overseas ballots and the ranked-choice round but is not verified; Arizona House 7 of 2022, which needs the state canvass downloaded by hand: the Secretary of State's site refuses automated downloads), winners 0.

**Open, found in this step:** Mississippi House 70 special (2026) has the same fault as House 77 (the runoff's figures stand as the election of 3 November) and is unchanged: its first-round figures are on file only from the election-night compiler and Ballotpedia, not yet from the Secretary of State. Yuma County in Arizona House 9 (2022) may be 2 votes short (not applied).

### 3.3 and 3.4 (2026-12-24): the precinct races sorted by cause, fixed or explained (third approval)

The 764 races whose precincts disagreed with their total were sorted by cause; 12 stay listed, waiting for state documents the user downloads by hand (list below). Accepted the same day.

- **Race totals corrected from the state offices (124 races).** Kentucky 2026: the whole legislature is read from the State Board's certification of vote totals by a new adapter, `ky_sbe` (`scripts/results_2026/adapters_direct.py`; the PDF is fetched by `fetch_ky`, which keeps the file on hand when the site refuses); 51 unopposed seats that had no count get one and six seats that held one county are corrected. Ohio 2026: House 2, 4, 20, 22, 24, 25, 38, 64 and Senate 1, total and county rows from the Secretary of State's precinct workbook, as rows of `data-entry/results_2026_official_rows.csv`. Indiana 2024 (18 House races, two Senate figures) and Washington 2024 (31 races) are correction rows C02566 to C02694 against the certified archive and the certified export. Single races: Texas House 80 2012 and Kansas House 117 2018 (corrections C02695, C02696); Colorado House 51 2020, Virginia House 48 2025, Alabama House 100 2018 and Connecticut House 35 2018 in their source files (a line added or taken out). Correction C00612, which had added Virginia House 48's January 2024 special to the regular race, was removed with the source fix. `eric-philips` was merged into `eric-phillips`.
- **Hand downloads (2026-12-24, user-supplied documents from offices that refuse automated requests; standing approval to accept each as it builds).** Corrections C02697 to C02708 and one source entry: Pennsylvania 2014 Senate 32 (Stefano 31,218 -> 36,670, Kula 22,670 -> 27,428; Westmoreland County was missing) and House 124 (Knowles 6,159 -> 15,532; Schuylkill was missing); Pennsylvania 2020 House 186 and 2022 House 198 confirmed as on file; Ohio 2018 House 80 (Powell 35,889, Byrnes 12,540) and Senate 5 (Huffman 66,662, Bradley 57,781) from the canvass as amended by Miami County; New York 2020 Assembly 9 (Durso 43,340, Brancato 26,025); Connecticut 2018 House 1 (Ritter 441 -> 4,419); New Mexico 2022 House 53 (Madrid 3,238, Winterrowd 3,105; the precinct workbook hides Otero precinct 66, and Madrid's last 2 votes rest on a secondary source until the state's district total is read); West Virginia 2016 Senate 3 (`WV-2016.json`: the file had summed the regular seat and the same-day special for the unexpired term; now Boley 27,172, Vanzile 14,826, race id `2016-WV-state_senate-3-post1`). Later the same day, from the state's pages: New Mexico's district total confirmed 3,238; West Virginia's district holds both seats again (`post` 1 the regular term, `post` 2 the unexpired term: Azinger 23,034, Smith 19,125), so the chamber's vote is what it was, and the special list gained `SLS-WV-3-2016-11-08`, which the build links to the seat whose two sides equal the list's (`results of races_more.specials`: a same-day special in a district of numbered seats). Arkansas 2026 House 8: the feed had filed the same-day special under the regular seat; the regular seat is Brian Armas 8,702 unopposed (rows of `results_2026_official_rows.csv`, Benton County official results) and the special-list row is 7,070 to 4,771. For hand-entered 2026 rows run `python3 scripts/results_2026/build.py` alone: `npm run results-2026` downloads every source again first. New Hampshire 2014 (C02709 to C02712, the Secretary of State's district results): Grafton 7 Johnson 1,280 -> 640, Aguiar 1,268 -> 634; Sullivan 4 Converse 1,402 -> 703, Caccavaro 1,385 -> 693; the one "all other" vote in each is not entered. Virginia 2019 House 86 (`VA-2019.json`): the file had added the February 2019 special to the November race (Samirah 18,470, Nelson 2,162); now Samirah 14,730, unopposed, as the Department of Elections' district page gives (its precinct export lacks Fairfax County's absentee precinct; 1,837 write-ins not entered). Arizona, from the official canvasses of 2022 and 2024: county corrections C02713 to C02719 (US House 7: Santa Cruz 8,209 and 4,907, Maricopa Pozzolo 8,699, so the counties equal the total; US House 9: Yuma Gosar 19,551 and the write-in Grayson's 61, 214 and 209 in La Paz, Mohave and Yuma); 2022 Senate 14 and 2024 Senate 28 confirmed (Petersen 64,591, Carroll 97,174, Dempsey 1,112); and the certified write-in rule applied to `AZ-2022.json`: Senate 6 King (R) 3,199, Senate 7 Daniels (Libertarian) 38, Senate 14 Clark (D) 1,588, Senate 20 Perkins (D) 31, Senate 22 Robinson and Chapman given their parties and seven more added, House 22 Garcia given hers and Escobedo (R) 632 added; Senate 6, 14 and 22 and House 22 are no longer marked uncontested. Three explained rows went with the Arizona fixes (House 9 counties, Senate 14 and 22 precincts) and one came: 2022 House 22, whose converted precinct file counts the whole write-in line on the Republican side. Nevada 2026 Senate 17: the six counties' rows entered from the Secretary of State's results page (rows of `results_2026_official_rows.csv`, in place of the `no_counties` row); they add to the total, 45,298 to 20,482. Tennessee 2012 (first reading; corrected later the same day, see "Leftovers"): the state's precinct totals document (5 December 2012) is a few votes above the file in nearly all 99 House districts and far above it in Sullivan County (House 1: 17,503 against 17,005; House 2: 16,764 and 7,794 against 16,181 and 7,524; House 3: 16,010 and 4,419 against 15,753 and 4,353), so the two are different counts of the chamber; which one the state certified waits for its certified district totals (`work33/tn2012.py` in the session scratch made the comparison). Ohio 2018's missing minor-party lines were added later (see "Leftovers"). A correction's `candidate` is the standard's name, not the source's spelling, or the build lists it as not on file.
- **A legislative seat decided by a runoff holds its first count** (`data-entry/state-leg-results/first_rounds.csv`, read by `stateleg_first_rounds` in `scripts/standard/races.py`): one row per candidate of the first round, filed in the totals under the round the file names: `primary` for Louisiana's all-party primary, `first_round` for a general election no candidate won outright (Georgia). A 2026 seat's rows are added by `results_2026` in `scripts/standard/races_more.py`, since its race comes from the 2026 results; its first round is never named `general`, so `results2026OwnRounds()` still gives the runoff. The race's own lines stay in the round `general`, the deciding round of every legislative race, so readers that take the deciding round (`lib/standard/records.ts`, the browser files) show the runoff as before. On file (user direction 2026-12-24: every legislative election decided by a runoff): Louisiana 2015 (18 seats), 2019 (29) and 2023 (20), from the Secretary of State, and Georgia House 151 of 2026 (3 November: Cheokas 9,403, Wolfe 8,022, Lockhart 2,212). All 67 Louisiana runoffs on file equal the state's figures, after one fix: House 72 of 2015 named both runoff candidates Hunter Carter, and its winner (8,156) is Robby Carter. Louisiana House 60 of 2015 and House 16 of 2019 had no runoff held and have no first-round rows. No other regular legislative general election of 2012 to 2026 went to a runoff: Georgia's Secretary of State files for every November general of 2012 to 2024 hold no legislative contest without a majority, and no other state holds one for its legislature (Mississippi's applies to statewide offices). The precinct rows of these seats are filed under `primary` (the build files a race's precinct rows under the round they are nearest; a split precinct's pieces now follow the round of the race's whole precincts).
- **Nebraska 2026:** each legislative candidate counts on the side researched for them (`party_assignments.csv`), as in earlier years; a row of `slots.csv` still wins.
- **Precinct fixes.** Texas 2024: a lettered precinct of the MEDSL file is matched to the map's precinct of the same trailing characters (`medsl_fill` in `build_results_2024.py`). Kentucky 2016: Jefferson County's "Cumulative:" lines are not precincts (`build_results_medsl.py`). Washington 2024 House: the file's three-digit codes are district and seat ("011" is district 1, seat 1), read so in `RaceIndex.race` (`scripts/standard/precinct.py`) for 2024 only: other years write a zero-padded district.
- **Explained (622 rows of `data/edits/explained.csv`).** 286 where the conversion gives each of today's precincts one district (Virginia 2017 and 2019, California, Texas 2012 and 2014: stage 4); 146 converted files with a gap of 1 to 5% not looked up race by race; 83 looked up one by one with the precinct file at fault; the others side labels (Nebraska before 2026, Alaska 2024, Louisiana's all-party primaries for the U.S. House), files the state blanks or blurs (Washington 2018, North Carolina 2024), and partial files (Florida and Kentucky 2026).
- **Leftovers (2026-12-24, accepted on the user's approval).** Ohio 2018 (`OH-2018.json`, the amended canvass): nine minor-party ballot lines added as `O`: House 1 Thomas 1,663, 2 Grady 1,072, 26 Dodge 1,281, 55 Fichtel 1,092, 68 Glasgow 1,227, 77 Wichers 1,218, 86 Hoffman 1,513; Senate 13 Taft 4,037, 19 Cox 3,041; the no-party write-ins of House 28 and 75 are not entered. Georgia: the duplicate special `SLH-GA-28-2019-04-09-2` removed; House 14's December 2018 special Scoggins 2,048 -> 2,049, both on the Secretary of State's export. Mississippi 2026 House 70: the certified first round (Cheatham 3,427, Lott 2,432, Brown 1,823; rows of `results_2026_official_rows.csv`) filed like House 77, the runoff staying the deciding round. Tennessee 2012 House: the state's results by county and its precinct totals (both dated 5 December 2012) agree with each other, and the compiled file was lower in 97 of 99 districts; corrections C02720 to C02868 (149 figures, +3,261 votes in all; largest House 2 Shipley 16,181 -> 16,764 and Dotson 7,524 -> 7,794, House 1 Lundberg 17,005 -> 17,503) and six ballot lines added to `TN-2012.json` (House 3 Parker, Green, 835; 13 Cazana 1,084; 32 Cole 1,228; 69 Buser 606; 70 John Johnson 863, a new person, not Senator Jack Johnson; 75 Hart 968); no winner changes; six write-ins left out; four explained rows (House 1, 2, 3, 74) removed because the precinct file now agrees. Neither Tennessee document prints the word "certified". New York 2024, from the State Board's certified results by county (user's download), read with its revision history: Nassau County's revision of 1/7/2025 gave LiPetri one more vote in U.S. House 3, so 174,694 is the certified figure; the earlier correction C02221 (to 174,693, the Clerk of the House's pre-revision figure) is withdrawn and Nassau's county row is corrected 131,962 -> 131,963 (C02869). U.S. House 4 stays as on file (Gillen 191,793): the same revision added 33 votes to her Democratic line in the county column (190,602), and the document's party-total and candidate-total columns (190,569, 191,760) were not updated. The other 237 House, Senate and Assembly races agree. The document has no election districts, so New York's precinct votes still have no district (see "Noted for later"). Explained: the county rows of Maine's 2nd district in 2018 and 2024 and Alaska's House seat in 2024 are our own tabulation of the states' ranked-choice ballot records and do not reproduce the certified final round (-3,819, -6,481, +3,486); the causes are sized only in part.
- **Precinct votes with no district, from state files (2026-12-24, accepted on the user's approval).** Four cells were re-filed under their districts from official files the user downloaded. Arizona 2016 legislature: the 15 county files, read by `split_official.py AZ 2016` (the 2014 reader, now also taking Pima's "STATE SENATOR, DIST. 2", Yavapai's "PRESIDENTIAL ELECTOR" and the "Total" vote-type row of the Diebold counties), source `az-official-2016`; all 60 races equal the totals on file. Washington 2022 U.S. House, Senate and House: the Secretary of State's GIS-ready precinct workbook (`washington_2022`), whose precinct code is the map's precinct name; 65 of 8,021 codes are not on the 2024 map. Iowa 2022 legislature: the 98 county workbooks the Secretary of State posts (`iowa_2022`) plus Black Hawk County, whose link is dead, read by eye from the county's scanned Precinct Report into `data-entry/precincts/ia_2022_black_hawk.csv` (its eight district totals agree). The county files showed five ballot candidates missing from `IA-2022.json`, added as `O` like the file's other third-party lines: House 38 Michael Wood 503, House 40 Jeni Kadel 469, House 48 Luke Barnes 317, House 85 Jacob Wenck 484, Senate 42 Bruce A. Gardner 954 (in House 38 the builder had counted Wood as Republican by surname). Wisconsin 2024: the Elections Commission's ward-by-ward report (`wisconsin_2024`) is the as-reported table, by reporting unit; the ward votes stay those of the ward file (`rdh-2024`), and each ward takes the district of the unit that names it (`wisconsin_districts` in `build_results_2024.py`). Left: 11 wards whose municipality the two files spell differently (about 2,000 votes), and Assembly 22, 23, 31 and 57, explained. The same report corrected U.S. House 8, where the file held one pair of figures for both the regular term and the special: regular Wied 240,040, Lyerly 178,666; special Wied 242,003, Lyerly 181,196, with 15 county rows of the special (C02870 to C02888; Marinette's 9,029 for Lyerly in the special against 7,700 in the regular race is entered as certified). Six explained rows came out because the gaps closed: Washington 2022 U.S. House 8 and Senate 8, 15 and 26, Iowa 2022 House 23, Wisconsin 2024 U.S. House 8 counties. Still on the list: New York 2024 (no statewide election-district file exists; Stage 4 gives each precinct its district from shapes, county-board files are Stage 6), Alaska 2022 U.S. House, Arizona 2022 U.S. House (1,591 votes) and four items of 1 to 64 votes.
- **Rest of the no-district list (2026-12-24, accepted on the user's approval).** In a state with one U.S. House seat, precinct votes filed with no district are that seat's (`resolve_codes` in `scripts/standard/precinct.py`, method `one district`): Alaska 2022 (249,747 votes; its file carries no district list) and Delaware 2016 (23 write-in votes). Wisconsin 2024: the two files' municipality spellings are matched (Mt. / Mount Sterling, Saint / St. Lawrence, Fontana / Fontana-on-Geneva Lake), which closed Assembly 31 and 57; left are 212 U.S. House, 212 Assembly and 20 Senate votes in four wards the state report does not name under that number (Greenleaf 2, Beaver Dam 29, Mauston 8, Brodhead 1 in Rock County). Explained on the user's instruction: Alabama 2012 (1 vote) and 2014 (64) U.S. House and Delaware 2016 state House (1), other and write-in votes the source files carry with no district; Arizona 2022 U.S. House (1,591), Santa Cruz County rows that name no district. The Arizona rows were not fixed by rebuilding: a rebuild of Arizona 2022 from the source cleared them but moved the 9th district's votes from 45 Yuma County precincts into 10, because today's builder does not reproduce the match the stored file was built with; the trial was not accepted. The builder rule written for it stays (`relabel_districts`: a U.S. House line with no district takes the district its candidate's other lines carry). On the list now: New York 2024 and the Wisconsin leftovers.
- **Still listed, waiting for a state document:** none. Everything once listed here is settled (see "Hand downloads" and "Leftovers"): Arizona Senate 14 2022 and Senate 28 2024 were checked against the canvasses, Pennsylvania House 186 2020 and House 198 2022 against the Department of State's returns, Tennessee 2012 corrected.
- **3.4, the 2,211 older corrections, read:** sound where they rest on state offices or on precinct files equal to the certified total; weak where 424 legislative totals of 2024 were replaced by precinct-file sums (Maine 344, Arizona 67, Indiana 9). The 2024 legislative totals of 39 of 46 states are precinct-file sums, not certified results (Indiana and Washington, corrected above, show they are not all right): reading 2024 from the state offices belongs to stage 6. 1,332 races of 2026 are still on the election-night feed's count.

### 3.5 (2026-12-25): checks stop the build, the stored sums are read, printed percentages follow the votes

- **Checks.** 26 checks that only listed now stop the build: counties and precincts against the race total (both directions), winners equal seats, corrections on file or applied (4), lines of a known source (2), the county-file checks (4), Nebraska's two, seats / shares / placement, the source-ranking exception, the 2026 seat on its list, today's totals against candidates, first-round files, a named candidate on the list, by-district rounds. Each passes today because every item is fixed, under a written rule, or a row of `explained.csv`; anything new stops the build. Still list-only, because they are lists to work down or information: precinct votes with no district (New York 2024 and four Wisconsin wards), candidates not on the list, split pieces, placeholders, estimate marks, turnout over 105%, one-vote rounding, a site file that differs, no id in the as-reported layer, the by-district place, the statewide match, a raw file missing.
- **The sums.** `aggregates()` (`scripts/standard/races_more.py`) counts each regular race and each special held the same day, except a special for a seat whose regular election is on the same ballot (a legislative or House seat with a regular race of the same year, state, office, district and post; for the Senate the two named in `SAME_SEAT_SENATE`, California 2022 and 2024). A special on the November ballot that went to a later runoff is dated by its runoff but counts with it (`FIRST_ROUND_ON_ELECTION_DAY`: Mississippi's 2018 and Georgia's 2020 Senate specials). Votes and seats go by the candidate's own party, not the side slot. The user chose "no seat twice".
- **The popular-vote table reads them.** The build writes `data/standard/aggregates/national.json` (races and Democratic, Republican and total votes for president, Senate, House and governor of each year); `data/popVoteData.ts` keeps by hand only what is not a vote count (the poll average, the president's party and approval, seats won) and takes votes, shares and margins from that file. Its readers are display only (the popular-vote chart, the "against the nation" column of race pages, the year pages); no model reads it, and the frozen 2026 forecast is unchanged (`check-final-2026`). `data/popVotePredictors.ts` keeps its own hand copy of the House margins. Margins moved (R minus D, old to new): House 2012 -1.3 to -1.2, 2014 +5.8 to +5.7, 2018 -8.6 to -8.5, 2020 -3.0 to -3.1, 2022 +2.7 to +2.8, 2024 +2.6 to +2.7; Senate 2012 -11.6 to -11.7, 2014 +7.5 to +7.7, 2016 -10.8 to -11.7, 2018 -19.3 to -19.5, 2020 +2.3 to +2.2, 2022 -2.5 to +0.3 (California once), 2024 -1.3 to -1.1; governor 2012 +1.8 to +1.9, 2013 +9.4 to +9.5, 2018 -3.0 to -3.1.
- **Printed percentages.** The user chose "use the votes": 193 printed figures (`dem_pct`, `rep_pct`, margin) in 108 races of `senate_past_results.csv`, `governor_past_results.csv` and `house_past_results.csv` were set to what the votes give. Left as printed then, and settled since (below): 15 Senate races whose totals include blank ballots (Hawaii 2012, 2014 special, 2016, 2018, 2022; Massachusetts 2012, 2014, 2018, 2020; Vermont 2016, 2022; Iowa 2020, 2022; Maine 2020; Utah 2024), to be settled from the state canvasses, and Nebraska's 2016 presidential rows for districts 1 and 3.
- **Named candidates inside "Other" (`data-entry/race_third_candidates.csv`).** A Senate, governor or House race of the past files holds one Democrat and one Republican; where a certified result names more people who matter to the party sums, each is a row of this file (year, state, office, district, type, candidate, party, votes, source, evidence) and the build writes it as a line of the race and takes it out of "Other candidates". First use, Louisiana's 2023 governor primary, decided outright: 13 candidates from the Secretary of State's results (Waguespack R 62,287, Schroder R 56,654, Lundy I 52,165, Cole D 27,662, Hewitt R 18,468 and eight more; 239,146 votes), and the total 1,062,504 to 1,062,498, the sum of the 64 parishes. The national governor margin of 2023 had fallen to R+7.2 with the other Republicans in "Other"; with them named it is R+11.0 again (Republicans 1,741,855, Democrats 1,389,283 of 3,205,580 in three races). Louisiana's other races decided in the primary followed (below).

- **Follow-ups on the user's instructions (2026-12-25).**
  - *Historical map and year pages.* Checked: both already take the four federal offices from the standard (`lib/standard/records`, the county tables). Their national figures differ from the popular-vote table by their own rules of which races count (side slots, every Senate special), which the user kept.
  - *Legislature chamber votes.* District results and the raw and adjusted chamber margins were already the standard's. The vote columns of `data-entry/state_leg.csv` were not: of 638 chamber-years with votes, 611 equalled the standard's sums and 27 were stale against corrections made since (largest: Indiana House 2024, 0.4 points; Pennsylvania House 2014, 0.3). `data-entry/build.js` now fills the generated chamber table (`stateLegData`: votes and shares) from `data/standard/aggregates/{year}.csv`, and the year pages' legislature line reads that table. The file's vote columns stay as first entered and only say whether a chamber-year has a count (the TPL's test of which years to use, unchanged); its seat columns are chamber composition, not in the standard, and are read as before. Nebraska's legislature is summed by the side on file, its ballot being nonpartisan (`aggregates()`); by side the standard equals the old file exactly.
  - *Named candidates.* Louisiana's U.S. Senate and House races decided in the November primary, 2012 to 2024: 100 candidates in 37 races entered in `race_third_candidates.csv` from the Secretary of State's results (saved under `data-entry/precincts/raw/official/la/{date}/`); every race total and both candidates on file equalled the state's before anything was added. 44 races elsewhere still hold 10% or more of their vote in "Other candidates" (Alaska Senate 2016 at 44% the largest).
  - *Senate totals that included blank ballots.* 15 totals now leave out blank, over and under votes, from the state offices: Hawaii 2012, 2014 special, 2016, 2018, 2022 (Office of Elections summary reports); Massachusetts 2012, 2014, 2018, 2020 (Secretary of the Commonwealth); Vermont 2016, 2022 (election archive); Utah 2024 (statewide canvass, invalid write-ins left out); Iowa 2020 (1,700,130 to 1,671,828) and 2022 (1,230,416 to 1,216,646) and Maine 2020 (828,305 to 819,183) from documents the user downloaded. Each old total equalled the state's figure with blanks included; the printed percentages were already without them and did not move. Not checked: other years of the same states, whose printed percentages agree with their totals (Hawaii 2024 may carry blanks in both).
  - *People.* `l-miller` joined to `scott-miller-ky` (the feed's "L. Miller" is the State Board's L. Scott Miller, Kentucky House 88); Roy Jones (Illinois House 74, now a no-party write-in of 10 votes) taken off the list.

- **Second round of follow-ups (2026-12-25, on the user's instructions).**
  - *The 10% benchmark.* A candidate with 10% or more of a past Senate, governor or House race is named (a row of `race_third_candidates.csv`), not left inside "Other candidates"; smaller candidates and unnamed write-ins stay in it. Of the 44 races outside Louisiana holding 10% or more in "Other", 27 had such a candidate confirmed from a state office (29 candidates: Sobhani in Maryland 2012, Pressler in South Dakota 2014, Miller and Stock in Alaska 2016, Johnson in New Mexico 2018, Bundy in Idaho 2022, Lyman in Utah 2024 among them; Arizona House 7 2018 and Ohio House 7 2024 from documents the user downloaded; New York House 21 2014 and 22 2016 from the state files already on hand), and 17 have nobody at 10%. The last five came from documents the user downloaded: Pennsylvania House 10 2014 (Troiano 22,734) and Maine's Senate races of 2012 (Dill 92,900), 2018 (Ringelstein 66,268; the total gains the Others line, 634,345 to 634,409) and 2024 (Costello 88,875), and House 2 2014 (Richardson 31,336). Maine Senate 2024 moved to the state's corrected tabulation of 5 December 2024: King 427,331 to 427,570, Kouzounas 284,338 to 284,434, total 820,782 to 821,072. Wisconsin House 8 2022 also gets the two write-in Democrats its canvass names (certified write-ins rule). Indiana governor 2020: the total 3,020,296 to 3,020,388, the certified file's Rainwater (345,567) being 92 above the remainder on file.
  - *Blank ballots, the rest of Hawaii, Massachusetts and Vermont.* 117 more races checked against the state offices: one total held blanks (Massachusetts House 5 special 2013, 61,380 to 61,296). Found beside it and corrected: 45 Massachusetts House totals of 2016 to 2024 left out the state's "All Others" line (118 to 8,682 votes each); Massachusetts governor 2014, 2018, 2022 (86, 43, 68 votes), Senate 2024 (Warren 2,041,668, Deaton 1,365,440) and House 7 2018 (Pressley 216,559); Vermont House 2012 (Welch 209,312) and 2020 (238,833), Senate 2018 (294 write-ins), governor 2020 (Zuckerman 99,215), 2022 and 2024. Left unchanged: Vermont Senate 2012, where the archive's lines (294,267) disagree with its own printed total (293,899) and the county results (292,762) agree with the figures on file; the 2012 House figure comes from the same archive and has no second source. Not checked: Maine and Iowa's other years (sites refuse automated requests) and Utah (its canvass prints no blank line).
  - *Wisconsin 2024.* The 17 wards the Elections Commission's report names under no unit take the district the ward file itself carries (the Legislative Technology Services Bureau's `CONG_DIST`, `SLDL_DIST`, `SLDU_DIST`, equal to the report's on all but 5 of 7,069 named wards): 444 votes moved from no district to U.S. House 2, 3, 6, 8, Assembly 2, 37, 50, 70 and Senate 24. New York 2024 is the only cell left on the no-district list.
  - *`data/popVotePredictors.ts`* reads its House and presidential margins from `popVoteData` (House moved 0.1 in 2012, 2014, 2020, 2022, 2024).
  - *The records check.* A change made in a past-results file itself (not a correction) is listed in `scripts/standard/verify-records.ts`: `PAST_TOTALS`, `PAST_VOTES`, and for a special `SPECIALS_CHANGED`.

### Stage 4 (2026-12-25): one figure per district

- **What was on file.** Only president is held by more than one store. By congressional district: 3,620 districts (race, district and map), 2,629 in two or more stores, 1,262 with different votes, 33 by half a point of two-party margin or more, 1 by 2 points or more (Louisiana 6, 2020). By legislative district: 54,947, 5,288 in two stores (2024 on today's lines: the precinct join and the area overlay), 2,575 with different votes, 443 by half a point or more, 110 by 2 or more. Senate, governor and the other statewide offices by congressional district (12,205 districts) are each in one store.
- **The precinct sum was tested again and is not the figure before 2024.** A precinct divided between districts was split in proportion to its U.S. House pieces (`precinct_splits`); against the main file, president 2016: 282 of 433 districts within 0.1 points, 17 off by 2 or more (Texas 5 by 30); 2020: 290 of 434, 20 off by 2 or more (Michigan 13 by 22). The converted layer is on the 2024 precinct lines and cannot give an old district back. For 2024 the sum agrees (385 of 401 within 0.1, none off by 2).
- **The rule.** `data/edits/district_stores.csv` (`family, rank, role, why`) ranks the stores. Where several hold a district, the one whose family ranks first is the chosen figure; the others stay on file as copies to compare. The ranking writes down what the pages already show (the main file for congressional districts, the precinct join for 2024 on today's legislative lines), so no page moves. The build writes `district/choices.csv` (`race_id, round, place_id, map, chosen, others, votes_differ, margin_gap`), one line per district held by several stores (7,917). It stops when a store has no rank, a rank line names no store, or two stores share a rank; it lists the districts whose chosen figure and another copy differ by half a point or more, and districts where two files of one store differ.
- **District list.** A chamber with staggered terms on a map used for one election had only the seats that voted on the list. The other seats are added from the by-district presidential files, when the chamber has the same district on another map: 168 districts (Kentucky, Pennsylvania, Montana, Ohio and Wisconsin Senates, Louisiana, North Dakota, two Vermont House districts, one Alaska). DC's delegate district (`DC-house-98`) is on the list. A legislative district the file spells differently from the list ("&" for "and", commas for hyphens: Massachusetts) is filed under the list's id and the file's own key is carried (field `key`), so the file is still given back as written. The check "by-district rows sit in a district and map on the list" now stops the build. Explained, not changed: two Massachusetts Senate districts the results name in another order, and Vermont's 36 2012-map House districts that the legislative results hold as groups (Chittenden-6 for 6-1 to 6-7).
- **2024 check.** The chosen 2024 figures for president, Senate and governor by congressional district are compared with the sum of our precincts (listed, not a rule): a district is listed when the two are half a point of margin or 2% of the votes apart. Listed today: New Jersey 6, 10 and 12 (Senate) and Tennessee 8 and 9 (president and Senate). New York has no sum (its 2024 precinct file names no district).
- **Count for the Stage 6 item (president from that year's own precincts).** Share of a state's president vote sitting on a precinct that carries one district in the same table (`data-entry/precincts/raw/medsl/{year}/by_state/`), states at 95% or more: U.S. House 36 (2012), 42 (2016); state House 21 (2012), 24 (2016), and 31 and 33 when precincts filed under several districts are counted (they need the pieces); state Senate 12 and 13 (half the seats are not up in a staggered chamber, so the table names no district there). No route this way where the lower chamber does not vote in a presidential year (Alabama, Louisiana, Maryland, Mississippi, New Jersey, Virginia). For 2020 our tables kept president in 6 states only (the votes came on map files): the 2020 precinct files have to be fetched again first. The count is rough: a few tables hold a total line beside their by-mode lines.

### Stage 4, the two lists (2026-12-25, approved by the user)

- **Corrections (310 district figures, C02889 on).** Tennessee 2024 president (both the main file and the 2026-lines file) and Senate, New Jersey, Pennsylvania and Maine 2024 Senate by congressional district are the sums of our 2024 precincts (a precinct filed under several districts divided by its U.S. House pieces, rounded so the districts add up): they give the certified state totals (Pennsylvania within 717, Maine within 6), which the file's figures did not, and Tennessee 8 and 9 had Shelby County's precincts placed differently. California and Pennsylvania 2016 president take The Downballot's Democratic and Republican votes: the main file was 20,199 and 18,860 two-party votes short of the certified totals, The Downballot's file about 1,600. Iowa governor 2022, district 4: 1,000 votes back from "other" to the Democrat (the district's counties give it).
- **The vintage table reads the chosen figure.** `lib/presByBoundaryVintage.ts` reads `presByVintageChosenRows()`: a district the vintage file shares with a store ranked above it takes that store's votes. The file's own rows stay in the standard as filed. A state whose map did not change now shows no presidential shift between "the lines used that year" and today's lines; before, the two files differed (Virginia's 2020 figures on the 2022 map in the vintage file are 47,767 votes short of the certified total). 229 of 3,052 figures changed, 13 by half a point or more. The list that compares stores leaves a `copy` store out for that reason.
- **Louisiana 2020 checked against the state.** The Secretary of State's precinct results give election-day votes by district exactly; early votes are counted by parish. With a split parish's early votes divided by party the result is the main file's figure within 700 votes (district 6: 125,178 / 249,713 against 125,838 / 249,998). The Downballot divides the early vote another way. Explained, not changed.
- **New check:** "a by-district store's districts add up to the race's Democratic and Republican votes (0.1%)" (listed), for the stores that hold a figure.
- **Explained (55 rows):** 25 districts where two stores differ (confirmed by precincts or the state total; or two estimates with no state file), 30 state sums (ranked-choice slots in Alaska 2022; 2012 to 2015 estimates; figures built from a count that was not final: Michigan governor 2022 is 90,987 short).
- **Closed 2026-12-25 from files the user supplied:** Maryland 2016, districts 4 to 8: the State Board's precinct file holds election-day votes by congressional district, and dividing each county's early, mail and provisional votes as its election-day votes fell gives the chosen figure within 50 votes in every district, so the five are explained and nothing changed. New Hampshire Senate 2022: the town of Canaan had the two candidates exchanged (the state's return: Bolduc 633, Hassan 930); corrected in district 2 and in the converted precinct (C03201 to C03204). The as-reported layer keeps both source files as they came, one of them with the exchange. Wyoming governor 2026: the Democratic side held the Constitution Party candidate's 31,444 votes; now the Democrat's 27,472 (C03199, C03200).
- **Left listed:** the 2026 by-district file against the certified totals (Alaska Senate, Maine governor and Senate, Rhode Island Senate): stage 6.

## Routes for new and changed results (built 2026-12-23)

Every route ends the same way: `npm run standard:build`, read "What changed" in `.standard-work/build/REPORT.md`, then `npm run standard:build -- --accept --note "..."`. Accepting also rewrites the browser files that hold the changed rows (`public/state-leg-results/`, and `public/precincts/results/` for the states whose precinct tables changed), and prints the reminder to run `npm run prebuild` and restart the dev server.

| What | Where it is entered |
|---|---|
| A new special election, or a changed one | `data-entry/specials/special_elections.csv` (and `special_county_results.csv` for its counties) |
| Senate, governor, House, president: a new or changed result | the four `data-entry/{office}_past_results.csv` files |
| Senate, governor, House: a named candidate beyond the Democrat and the Republican | a row of `data-entry/race_third_candidates.csv` (see "3.5") |
| Legislature: a new or changed result | `data-entry/state-leg-results/{ST}-{year}.json` |
| 2026 results, statewide offices, county and district tables | their adapters and source files, as before |
| Precinct results: a new or rebuilt state-year | a precinct builder (`scripts/precincts/build_results_*.py`), which writes `data-entry/precincts/built/`; the build takes the file in, matches it to the certified totals and clears it on accept |
| A correction to a figure on file | a row in `data/edits/corrections.csv` with `level` = total, county, district or precinct, the old value, the source and the evidence |
| A person not yet on the list | `npm run standard:build -- --add-new-candidates` (the build stops and names this step when a result names someone new) |

- A year after 2026 gets its own `races/{year}.csv` and `totals/{year}.csv`; the loaders read 2027 to 2032 when the file exists (`lib/standard/tables.ts`, `countyTables.ts`, `districtTables.ts`).
- Corrections (`scripts/standard/corrections.py`): one row changes one candidate's votes in one place; `new = absent` removes the line. The old value must match what is on file or the row is set aside and listed. A race-total correction in the deciding round moves the race's total with it. Figures carried from the older file for a corrected race are dropped, so shares and margins come from the corrected votes. Every correction that was applied is listed in `data/standard/corrections_applied.csv`.
- Tested 2026-12-23 in a copy: a new 2027 special, a changed House row, a changed legislative file, and corrections at all four levels reached the standard, the browser files and the loaders; the seal and all three file checks passed afterwards.

## Names (one set, the standard's; switched 2026-12-23 on the user's direction)

The user's rule: source data is converted to standard names on its way in, and the site prints, joins and calculates on those names only. The site's separate name rules are folded into the standard's.

- **Results.** Every loader in `lib/standard/` hands out the person's standard name (`shownName` in `tables.ts`); a legislative candidate also carries the person's `id`. `STANDARD_NAMES=filed` restores the source spellings for the two comparison tools (`standard:verify-past-files`, `standard:verify-ts`), which check the tables against the source files.
- **Hand-kept lists.** `python3 scripts/standard/apply-names.py --write` rewrites the names in the lists that are matched to results by name to the standard name: `data/stateLegCandidates2026.ts`, `data/stateLegOutgoing2026.ts`, `data/stateLegDistricts.ts` (sitting members), Nebraska's party and member lists, and the three 2026 seat lists (`data-entry/{senate,governor,house}_seats.csv`; run `node data-entry/build.js` afterwards). Without `--write` it lists what would change. Run it after one of these lists is refreshed from its source or a standard name changes. The user allowed this rewrite in place for these lists on 2026-12-23; results data still changes only through the standard build. First run: 1,247 names.
- **The special-election list** is read under standard names (`lib/standard/specials.ts`). Five names it printed with "Incumbent" in front were joined to their person.
- **Fundraising.** `lib/stateLegMoney.ts` compares a candidate under every spelling the standard holds for the person (`candidateSpellings`) and a filing as written and under its standard name. The portal assignment (`scripts/assign-state-leg-finance.ts`) and `data/stateLegFinance.ts` were rebuilt on 2026-12-23. Matched candidates: 57,305 before, 57,461 after, of 65,502.
- **Photos.** `candidatePhoto` finds a photo under any spelling the standard holds for the person.
- **The site's own rules.** `SAME_PERSON_IN_STATE` and `SAME_PERSON` in `lib/candidateSlug.ts` were rewritten from the standard: every entry now leads to the standard name (it serves client code and lists not yet converted). The legislative candidate index groups people by the standard's id; its spelling rules and `data/stateLegCandidateIdentityOverrides.ts` now only place a name the standard does not hold.
- **Candidate pages.** One page per person on the standard's list, named by the standard name; 50,928 pages. Every earlier address still leads to its page: the build adds the standard's address list (`candidate_aliases.csv`) and each person's id to the redirects (60,705 in all). All 57,422 earlier addresses resolve (see "Page addresses" below).
- **The 2026 results for Senate, governor and U.S. House seats** (`data-entry/results_2026_seats.csv`, written in its sources' spellings) are read through one reader, `results2026SeatRows()` in `lib/results2026Seats.ts`, which puts `dem_name`, `rep_name`, `seat_holder`, `winner_name` and the names inside `candidates` on the standard. Do not parse that file anywhere else.
- **AP's legislative calls** (`lib/stateLegResults2026.ts`) name winners in AP's spelling; the match tries every spelling the standard holds for each candidate and ignores hyphens and apostrophes. Without this, 8 called races read as not called; with it one more AP call is matched than before the switch (12 legislative races not called, was 13).
- **The frozen 2026 forecast** keeps its published spellings on disk (the hashes are of those); `forecast2026Document` in `lib/standard/forecast2026.ts` puts each person's name on the standard as the document is read (nominees, seat holders, past nominees, the legislative fields and independents). `STANDARD_NAMES=filed` hands back the published spellings. Nothing is recomputed and `check-final-2026` reads the tables by its own route.
- **The race calendar** (`data/raceCalendarRows.json`, the candidates on the calendar, markets and polls pages) is on the `apply-names.py` list: rerun it after `scripts/generate-race-calendar.py`.
- **Page addresses are the person's id** (`/candidates/juan-barnett`). `scripts/buildCandidatePages.ts` sets `address` on each page and writes `addresses.json.gz`; the slug a page is built under (`juan-barnett-ms`) still reaches it and is sent on to the id, by the server route and by the browser shell. 43,907 pages answer at an id; two ids are another person's slug and stay unused. Every one of the 57,422 addresses in use before the switch reaches a page. A federal and a legislative record are no longer joined into one page where the standard holds two people of that name in the state.
- **Changing a name**: `scripts/standard/rename-candidate.py` (see `data/edits/README.md`). On 2026-12-23 181 standard names were corrected: apostrophes restored (O'Brien, O'Neill), two-part surnames and given names the rule had cut (Cristin McCarthy Vahey, Mary Lou Marzian), initials in capitals (BJ, TJ), and nicknames replaced by the name the legislature and Ballotpedia use (Nellie Jimmie for "Unangik Jimmie", Marion Rarick for "O'Neill Rarick"). 11 pairs of ids that were one person were merged (Sydney Batch, Zack Fields, Mike Prax, Mickey Michaux and others).
- **Lookups for other code** are in `lib/standard/names.ts`: `shownCandidate(name, state)`, `candidateSpellings`, `candidateIdFor`, `standardNameOfId`, reading `data/standard/candidate_spellings.csv` (written by the build from `data/edits/candidate_names.csv`).
- To change a person's name, change their "standard name" row in `data/edits/candidate_names.csv` (and any row of `corrections.csv` that names them), run the standard build, then `apply-names.py --write`. 35 standard names had their capitals restored this way on 2026-12-23 (DeLauro, LaRose, EchoHawk and others).

Why a first trial moved figures (2026-12-23): only the results had been given standard names, so lists still in their own spelling stopped matching. Three Nebraska candidates lost their party (chamber margin R+13.36 to R+10.81) and fundraising rows lost their candidates. Those were breaks, not fixes, and are gone now that the lists are converted.

The seven common-name WAR links left unconfirmed were looked up on 2026-12-23: six are one person (Burt Lancaster CA, J.D. Ford IN, John Peters MN, Chuck Stadler MI, Michael O'Reilly NY, Patrick Donovan RI). Michael Riley of Rhode Island is two: Michael G. Riley of Narragansett (RI-02 2012, treasurer 2018) and Michael J. Riley, a Scituate attorney elected to House 41 in 2026, now his own person (`michael-j-riley`).

Wrong joins in the standard found by the switch (2026-12-23), all fixed in `data/edits/`: Senator Bob Menendez and Rep. Rob Menendez (NJ-8) were one person (an automatic "same party, elections within 6 years" ruling); U.S. Rep. Mike Johnson and Louisiana state Rep. Mike Johnson (House 27, 2019 special) were one person; Alyson Sullivan-Almeida (Massachusetts House, 7th Plymouth) was three. A search for anyone who won a federal or statewide office and then appears in a lower one within the term found only the first two; the automatic rulings between a federal and a legislative name are otherwise unreviewed.

What moved with the full switch, against the files generated before it: chamber margins, the 2026 TPL inputs, the district ballot and the legislative ballot are identical. The fundraising term of the county legislative rows moved in 7,958 county-years (35 by 0.1 or more, 10 by 0.5 or more, none lost a match), from the fundraising rebuild. The list of people with both a legislative and a federal WAR row went from 390 to 499: 116 people whose legislative record now reaches their federal races because both sides carry one name (Jared Golden, David Ige, Lee Zeldin, Troy Jackson), which moves their WAR, their opponents' and, slightly, others in the same fit. All 116 were read; none is known to be wrong; common names not confirmed against a source: Burt Lancaster (CA), James Ford (IN), John Peters (MN), Chuck Stadler (MI), Michael O'Reilly (NY), Michael Riley and Patrick Donovan (RI). A wrong one goes in `CROSS_DIFFERENT_PEOPLE` in `lib/stateLegWar.ts`. Federal WAR also moves where one person's spellings are now joined (Scott DesJarlais and "Scott Des Jarlais", 2014: -8.9 to -13.2; 75 such people).

The fundraising assignment (`scripts/assign-state-leg-finance.ts`) had last been run in November, so its rerun also took in every change to the results since then, not only names. The results now hold only the deciding round, so 87 filings of candidates who were out before it would have left their districts (Louisiana 2019 and 2023 first rounds: 72; Alaska 2022 and 2024 earlier ranked-choice rounds: 15). The user's decision (2026-12-23): those filings stay. The candidates are kept in `data-entry/state-leg-finance/first_round_candidates.csv` (read through `lib/stateLegFirstRound.ts`): the assignment adds them to the pool a filing is matched to, and `lib/stateLegMoney.ts` adds them to the district's list, so their money counts in the "Raised" gap as before. The pool also carries every spelling the standard holds for a candidate. Against the November files no filing is lost except one Arkansas filing of $0 (House 96, 2020), 23 Massachusetts Senate filings moved to their district's full name, and 209 filings gained a district (Oklahoma 2024: 81, Hawaii 2024: 15, North Dakota 2024: 11, and candidates the name step now matches). `data/stateLegFinance.ts`: 58,710 candidate lines in November, 58,885 now.

Still open on names (the first, second and fourth items were closed on 2026-12-24, see "2.2"; the third is 2.3):
- Lists not converted: `data/senateCandidatesByYear.ts` and `data/governorCandidatesByYear.ts` (generated; four names differ from the standard, all a dropped "Jr.", and their readers convert) and `data/outsideRunnerUps.ts`. Poll files hold no candidate names. A market's `subject` and title stay as the market wrote them (they are matched to a race by surname).
- The builders of the converted lists (`scripts/build-state-leg-candidates-2026.mjs`, `scripts/build-state-leg-incumbents.mjs`) do not yet apply the names themselves; `apply-names.py` must be run after them.
- **Closed 2026-12-24 (2.3): everyone has a page and the no-link list is gone.** Before: a state legislative name the standard holds for a person with no candidate page (1,701 forms: candidates of special elections only, minor candidates) is printed without a link in the atlas lists (`candidateHasNoPage`, list `none` in `data/candidateAddressRules.json`). 1,826 people on the standard's list have no page.
- Standard names not yet reviewed: three people filed as "Wm" (Delaware, West Virginia, Michigan, South Carolina), names run together where a source dropped the hyphen or space ("Rida Cabanillaarakawa", "Stacey Phefferamato"), and about 30 full middle names the lists carry that the standard leaves out on purpose ("Jason Michael Nemes" is Jason Nemes).
- `data/stateLegValidation.ts` and `data/stateLegMoneySweep.ts` were regenerated on 2026-12-23 once the fundraising tables were settled (the user's instruction). Against their 2026-11-03 content: 2022 bias -0.21 to -1.83, MAE 5.63 to 5.74 (5.19 to 5.26 after incumbency); 2024 bias 0.41 to 1.36, MAE 4.76 to 4.84. The movement is not from names or fundraising (the tables were the same before and after the fundraising fix): it is every change to results and leans since November. K 0.03 with cap 1.5 is still the best cell for 2024 and within 0.002 of the best for 2022; the constants are frozen with the forecast and were not changed.
- `public/state-leg-atlas/` and `public/state-leg-tpl/` were rebuilt (names, the fundraising lines, and 1,581 district TPL values that had drifted since the files were last built on 2026-12-21, 216 of them by more than 0.05, the largest 0.54).

## Noted for later

### Precinct files whose votes have no district (noted 2026-12-22 at the user's request)

The votes are in the file, but the file does not say which district the precinct voted in, so they cannot be tied to a race from the file alone. Two kinds: the file has no district list for the office at all, or it has one and leaves some precincts with votes blank.

| State | Year | Office | Kind | Precincts | Votes |
|---|---|---|---|---|---|
| AK | 2022 | U.S. House | no district list | 402 | 249,747 |
| AZ | 2016 | state Senate | some precincts unnamed | 727 | 1,091,252 |
| AZ | 2016 | state House | some precincts unnamed | 727 | 1,757,619 |
| IA | 2022 | state Senate | some precincts unnamed | 66 | 51,166 |
| IA | 2022 | state House | some precincts unnamed | 147 | 101,586 |
| NM | 2020 | U.S. House | some precincts unnamed | 1 | -2 |
| NV | 2020 | U.S. House | some precincts unnamed | 88 | -315 |
| NV | 2020 | state Senate | some precincts unnamed | 42 | -71 |
| NV | 2020 | state House | some precincts unnamed | 85 | -172 |
| NY | 2024 | U.S. House | no district list | 13,402 | 7,936,022 |
| NY | 2024 | state Senate | no district list | 13,402 | 7,415,938 |
| NY | 2024 | state House | no district list | 13,402 | 7,230,435 |
| UT | 2018 | U.S. House | some precincts unnamed | 1 | -4 |
| UT | 2018 | state House | some precincts unnamed | 2 | -4 |
| WA | 2022 | U.S. House | some precincts unnamed | 85 | 2,976 |
| WA | 2022 | state Senate | some precincts unnamed | 510 | 73,446 |
| WA | 2022 | state House | some precincts unnamed | 2,010 | 1,635,610 |
| WI | 2024 | U.S. House | no district list | 7,086 | 3,325,606 |
| WI | 2024 | state Senate | no district list | 7,086 | 1,521,649 |
| WI | 2024 | state House | no district list | 7,086 | 3,232,915 |

- New York 2024 and Wisconsin 2024 (all three district offices) and Alaska 2022 U.S. House have no district list. The two 2024 files are also the ones built on party sums for every office.
- The negative totals (Nevada 2020, New Mexico 2020, Utah 2018) are precincts holding negative vote figures. Nevada 2020 is also the file with estimate marks from -1 to 532.
- Where to look when this is taken up: the base precinct's district is known for today's lines (`data-entry/precincts/district-shares/`), and the as-reported tables carry a district on most rows.

### The precinct conversion table for past years (noted 2026-12-22; the user chose option A)

Decided: the converted precinct values stay as imported from the site's files, as the county data was. `places/precinct_crosswalk/` is written only for a state and year that is rebuilt from now on (the builders get a hook that writes it); past years get a table when they are rebuilt, starting with state-file replacements. The builders are not re-run to capture the past.

What stays open for later:

- No stored table says how any of the 414 existing state-year files was converted. The pipeline works it out in memory: block-population split (`build_results_vest.crosswalk`), name match (`build_results_medsl.match`), and the spread of absentee and countywide lines.
- The conversion is not one share per reported precinct: the spread uses a different share for each side (D, R, other), 2012 to 2015 votes are then moved between touching precincts (`share_with_blank_neighbours`), and `reconcile_to_certified.py` scales or spreads whole counties. The crosswalk table needs a shape that can hold this (a share per side, and the later adjustments as their own steps) before the hook is written.
- So for past years the check "as-reported rows put through the crosswalk give the converted layer" cannot be run. The converted layer is checked against the site's files only.
- A rebuild is known to drift from the stored values in places (Vermont's legislature), so each rebuilt state-year needs its differences listed and ruled on.
- As-reported votes that came as columns on a shapefile (VEST, MGGG, SWDB, TLC, DRA) are not in `precinct/`; their reported precinct is a shapefile row with no stable id.

### Candidates whose as-reported precinct lines exceed their race total (noted 2026-12-22 at the user's request)

2,146 candidate-and-table pairs have as-reported precinct lines adding up to more than 105% of the candidate's total in the race (build check "candidates whose as-reported precinct lines add up to over 105% of their race total"; the full list is in the build's `checks.json`). Not sorted by cause. Known kinds: a table that carries a total line beside its by-mode lines, New York style fusion lines, a district code filed under the wrong race, and possibly a wrong surname match (the id rule is `Names` in `scripts/standard/precinct_reported.py`). To do later: sort by cause, and decide per cause whether the line, the race or the id is wrong.

### `/historical` is an empty shell on a production server (noted 2026-12-22 at the user's request)

**Changed 2026-12-25 (stage 5):** the map no longer reads the query while it renders; a small component under its own Suspense boundary applies a link's office, year and view once in the browser (`OpenParamSync` in `components/NationalCountyMap.tsx`, the pattern `/forecast` already uses). Tested on the development server (`tests/e2e/historical-link.spec.ts`); not yet confirmed on a production build.

A production build sends `/historical` with no results in the page: the page reads the address's query in the browser, so Next leaves the whole page to be drawn there. Search engines and link previews see the header only. The development server renders it in full, which is why the phase 0 baseline has text for it. Not caused by the data standard (its code is unchanged). To do later: render the default view on the server.

### Real candidate names the as-reported precinct lines could not be matched to (noted 2026-12-22)

About 20.2 million as-reported precinct votes sit on lines that name a real Democratic or Republican candidate but did not get an id: cut-off spellings in the source, and Massachusetts Governor's Council lines filed under governor. To do: add the spellings to `data/edits/candidate_names.csv` and correct the Massachusetts office.

### One figure per district (deferred 2026-12-22 by the user's decision)

The plan had phase 5 choose one figure per district: the sum of our precincts where we have them, a published figure where not. Deferred until after phase 7. What to settle then:

- The test in phase 5 summed the converted layer (2024 precinct lines) by the one district label each precinct carries per year. That is wrong where an old precinct was divided between districts. Two better routes to try: sum `precinct_splits` pieces where a file has them, and sum the as-reported layer on each year's own precincts (a reported precinct's district comes from its own U.S. House or legislature lines). The as-reported layer lacks president, Senate and governor for most of 2012 to 2020, because those came as columns on map files.
- New York and Wisconsin 2024 have no district lists (first item of this section), so 37 congressional districts have no precinct sum.
- The published by-district figures are not certified figures: no state certifies president by congressional district except Maine and Nebraska. The comparison is between two estimates, and only the statewide sum is checked against a certified total.
- The copies to choose between, with how far they disagree, are in "Phase 5".
- **Taken up 2026-12-25: see "Stage 4".** The choice is a ranking of the stores; the precinct sum is the check for 2024 only.

## Phase 1 tools

- `npm run standard:export` dumps the district source modules to `.standard-work/current/districts.json`. The build runs it itself at the start; it holds no people and no results (see "1.1 done").
- `npm run standard:build` builds every table into `.standard-work/build/`, runs the checks and writes `REPORT.md` there. `npm run standard:build -- --accept --note "..."` copies an accepted build into `data/standard/` and adds a line per changed file to `changes.csv`. It refuses when a check that stops the build has failed.
- `scripts/standard/seed-candidates.py --force` (one-off) carries today's candidate identities into `data/edits/candidate_names.csv`, `candidate_aliases.csv`, `candidate_rulings.csv` and `party_assignments.csv`, and writes what needs a ruling to `.standard-work/review/phase1/`. A person in the list is a person the site has a page for today, except that a federal page holding races in two states is split by state unless ruled one person. After phase 1 is accepted the files in `data/edits/` are the record and the seed is not run again.
- `scripts/standard/names.py` holds the name rules: the parse and agreement test (ported from `lib/stateLegCandidateIdentity.ts`), the safe automatic match and the standard-name proposal. `scripts/standard/ids.py` builds race and district ids.
- `lib/standard/index.ts` holds the Parquet readers with computed paths (scripts only; pages read through the literal-path modules beside it). `STANDARD_DIR` points it at a staged build.
- Who keeps a bare address when a name is shared: the person whose page has it today (a federal page); everyone else gets the state, `mike-rogers-mi`, and a second person in the same state gets `-2`.
- The standard name drops middle initials always, a full middle name only when another spelling of the same person leaves it out or it is a common given name that is not the second half of a two-word first name (`SECOND_PARTS`), and the suffix unless two people in the state would otherwise share the name.

## Phase 0 tools

- `npm run standard:fingerprint` compares the files under `data-entry/` with `data/standard/raw_files.csv`. The list is renewed by an accepted build, not by this command.
- `npm run standard:snapshot -- <name>` saves the visible text of every server-rendered page to `.standard-work/pages/<name>/` from the dev server.
- `npm run standard:compare-pages -- baseline <name>` lists pages whose text differs.
- The baseline taken on 2026-12-22 at commit ccf04ebe1 is `.standard-work/pages/baseline/`, with copies of `data/generated`, `public/county-data` and `public/candidate-data` in `.standard-work/baseline-files/`.
