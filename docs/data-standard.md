# Data standard

The plan and rules for holding every election result in one format. Decided 2026-12-22.
The full write-up with diagrams is the "Election data map" artifact; this file is the working copy of its rules.

## Folders

```
data-entry/              raw sources only; the site never reads it
data/standard/           OUTPUT. Written only by the build. Never edited by hand.
  codes.csv              offices, parties, rounds, types
  candidates.csv         one row per person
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
  changes.csv            log of every accepted change
data/edits/              the ONLY files edited by hand
  sources.csv            every source, its kind and licence
  preferred.csv          exceptions to the source ranking
  corrections.csv        fixes, each with evidence
  candidate_names.csv    every spelling -> one person
  candidate_aliases.csv  old page addresses -> current id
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
| candidates | `candidate_id, name, states, first_year, last_year` |
| edits/candidate_names | `spelling, state, candidate_id, basis, evidence` |
| edits/candidate_aliases | `old_id, candidate_id, since` |
| edits/party_assignments | `race_id, candidate_id, party, basis, evidence` |
| edits/corrections | `id, date, level, race_id, round, place_id, candidate, source, old, new, why, evidence` |
| edits/sources | `source, publisher, kind, state, years, url, retrieved, licence, note` |
| edits/preferred | `level, state, year, office, source, why` |
| places/counties | `county_id, state, name, kind` |
| places/districts | `district_id, map, state, office, number, seats, first_year, last_year` |
| places/precincts | `precinct_id, state, county_id, name, map, house, state_house, state_senate, share` |
| places/precincts_reported | `reported_id, year, state, county_id, name, kind, source_code, boundary_source` |
| places/precinct_crosswalk | `reported_id, year, precinct_id, share, method` |
| places/county_districts | `county_id, district_id, map, share` |

One results row = one candidate's votes in one place in one round of one race.

## Ids and codes

- **Race:** `2022-AL-senate`, `2024-OH-house-15`, `2024-OH-state_house-12`, `2020-GA-senate-special`, `2014-AL-attorney_general`, `2012-WI-governor-recall`, `2024-WA-state_house-1-post1`.
- **District:** `OH-house-15`, `OH-state_house-12`, `MN-state_house-34A`, `NH-state_house-BE1`. No leading zeros. `map` = first election year the lines were used.
- **County:** 5-digit code as text. Connecticut uses the eight old counties; Alaska uses one fixed set of borough codes.
- **State:** two letters. **Precinct:** the existing numeric id. **Reported precinct:** `2020-42001-ABBOTTSTOWN`.
- **Office:** `president senate governor house state_house state_senate attorney_general` and the other statewide offices.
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
- Sums are by party, not slot.
- **Candidates:** one standard name per person, the name they are commonly known by (first + last, or nickname + last; no middle names, initials or titles). Every source spelling routes to it through `candidate_names.csv`; the site shows only the standard name. `candidate_id` is the slug of the standard name and is the page address; shared names get a distinguishing ending. Old addresses redirect through `candidate_aliases.csv`. Never merge two spellings on the name alone: exact match, then safe automatic match (accents, punctuation, case, spacing), then likely match held for the user's ruling, then new person.
- **New York party lines:** a candidate's votes on every line are summed under their main party.
- **Nebraska:** party from endorsement research, in `party_assignments.csv`.
- **Numbered seats** (WA positions, ID A/B, WV Senate): each seat is its own race with `post` set and `seats` 1; the district stays one place.
- **Vote-for-several races** (AZ, MD, NH, NJ, ND, SD, VT, WV House to 2020): one race, `seats` = number elected, `total_votes` counts votes not voters. Lean: summed R minus D when slates are equal; average nominee against average nominee when they are not. Printed margin is the party lean. Left out of candidate ratings.
- **Recalls:** head to head is a normal race with type `recall`. Yes/no is one race with a `question` round (No on the official's party side) and a `replacement` round (no lean).
- **Source ranking:** `state_certified` > `county_official` > `state_unofficial` > `compiled` (MEDSL, VEST, RDH, OpenElections, Klarner, Downballot) > `press` (AP, Wikipedia). Exceptions go in `preferred.csv`.
- **Corrections** name their evidence and are tied to a source and an old value; they are set aside when that source or value changes.

## Checks (every build)

- Race line: candidates' votes add up to `total_votes`. Stops the build.
- Counties add up to no more than the certified total. Over stops the build; a shortfall is listed.
- Districts add up to the certified total; precincts to the county and the district. Reported with the gap.
- Every id and code exists in its list. Stops the build.
- Winners in a race = `seats`.
- Each candidate id has exactly one standard name; two ids sharing a name in a state must be marked shared.

## The build

Adapters -> pick source -> apply corrections -> checks -> review report -> the user accepts -> `data/standard/` and a line in `changes.csv`. Until accepted, the build sits in `.standard-work/`.

## Phases

| | Phase | Passes when |
|---|---|---|
| 0 | Prepare: baselines, fingerprints, folders, Parquet reader, these rules | baselines exist, site builds as before |
| 1 | Foundations: codes, places, candidates, the build command, the loader | every district and candidate has one id and one standard name |
| 2 | Races and totals, aggregates | every race maps to one id; totals equal today's; pages match |
| 3 | County | every stored county number reproduced; pages match |
| 4 | Precinct: as reported, crosswalk, converted | converted layer equals today's files |
| 5 | District | pages match apart from approved changes |
| 6 | 2026 forecast as flat files; locked inputs removed | every value equals the frozen files |
| 7 | Clean up: corrections list, archive old files, build check | a fresh clone builds and passes |

Inside phases 2 to 6: load today's cleaned files, compare every value, switch the loaders, compare pages with the baseline, the user approves the differences, then the old files go.

No data edits, new data or audits until phase 7 is done. Afterwards: remaining 2026 data, audits, state-file replacements, then the WA/ID seat labels and Virginia House 48 (2025).

## Phase 0 tools

- `npm run standard:fingerprint` writes `data/standard/raw_files.csv`; add `-- --check` to compare the disk with it.
- `npm run standard:snapshot -- <name>` saves the visible text of every server-rendered page to `.standard-work/pages/<name>/` from the dev server.
- `npm run standard:compare-pages -- baseline <name>` lists pages whose text differs.
- The baseline taken on 2026-12-22 at commit ccf04ebe1 is `.standard-work/pages/baseline/`, with copies of `data/generated`, `public/county-data` and `public/candidate-data` in `.standard-work/baseline-files/`.
