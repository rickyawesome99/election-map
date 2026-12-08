# Project 2012: sources and ground rules (Phase 0, 2026-12-07)

Adds 2012–2015 results to the site. This file is the source register and the conventions every
later phase follows. "Verified" means checked in this repo, not taken from a description.

## Source register

| Source | Used for | Licence | Access | Status |
|---|---|---|---|---|
| Klarner, State Legislative Election Returns 1967–2022, doi:10.7910/DVN/FJOGJB (datafile 10273086) | State-leg district and chamber results 2012–2015 | Same file the site uses for 2016–2022 | Dataverse API; needs a browser User-Agent (plain urllib gets 403) | Verified: existing script reads 180 chamber-years, 11,505 districts |
| Algara & Amlani, county returns 1872–2020, doi:10.7910/DVN/DGUMFI (governor 5028535, Senate 5028534) | Senate + governor by county | CC0 | Dataverse, no login; `.Rdata` | Reported by research; NOT yet reconciled here |
| OpenElections, github.com/openelections | House by county + district; fills for Senate/governor | Unclear: only CA, IN, MD, NV, OR repos carry a licence (MIT) | Public git | Reported; NOT yet reconciled |
| Harvard Election Data Archive 2014, doi:10.7910/DVN/B51MPX | House fill-in (D, R, total only) | CC0 | Dataverse | Reported |
| Harvard Election Data Archive 2002–2012, doi:10.7910/DVN/YN4TLR | House fill-in 2012 | CC BY 3.0 (credit required) | Dataverse | Reported |
| State portals (e.g. NC State Board of Elections, dl.ncsbe.gov) | Any office; preferred where they exist | Public records | Direct | NC verified exact (see pilot) |
| MIT Election Lab, U.S. House 1976–2024 | House district totals | Already on file (`data-entry/house_past_results_pre2016/`) | Guestbook | Verified earlier (2016 cross-check) |
| The Downballot, president by CD | President 2012 by district | Already on file (`data-entry/pres_by_cd_downballot/`) | | Verified earlier |
| Census TIGER/Line | District boundaries | Public domain | www2.census.gov | URLs checked |
| FEC weball12/14 | Fundraising | Public domain | fec.gov bulk | House on file; Senate to pull |
| FiveThirtyEight raw_polls.csv | Polls, final three weeks only | On file | | 2012: 2,136 rows; 2013: 94; 2014: 1,217; 2015: 34 |
| Wikipedia | Cross-check; by-county tables in about half of race articles | CC BY-SA | | Cross-check only where a better source exists |

Known defects to route around:
- Algara & Amlani: no Alaska; no 2012 Wisconsin recall; Missouri 2012 about 135k short (Kansas City board
  missing); D/R/total only; independents inconsistent (King, Sanders in the D column; Orman not itemised);
  Louisiana rows are runoffs. Use OpenElections for those races.
- House by county: Utah incomplete in both years (15 and 25 of 29 counties in OpenElections); Arkansas 2012
  (72 of 75) and New York 2012 (60 of 62) short. Uncontested seats may be absent from state files.

## Boundaries

Congressional (verified by geometry): November 2012 and 2014 used identical lines in all 435 districts.
They differ from the 2016 map only in Florida (22 of 27), North Carolina (all 13) and Virginia (1, 2, 3, 4, 7).
File: `https://www2.census.gov/geo/tiger/TIGER2014/CD/tl_2014_us_cd114.zip`.

State legislative: TIGER2012 holds the OLD (2000s) lines. The plans used in November 2012 first appear in
TIGER2013. Chamber-years whose lines differ from the `tl_2016` files on disk:

| State | Chamber | Election | Lines | File |
|---|---|---|---|---|
| KY | both | 2012 | 2002 map | `tl_2013_21_*` |
| ME | both | 2012 | 2003 map | `tl_2013_23_*` |
| MT | both | 2012 | 2003 map | `tl_2013_30_*` |
| PA | both | 2012 | 2001 map | `tl_2013_42_*` |
| AK | both | 2012 | court interim plan | `tl_2013_02_*` (not confirmed against the state's file) |
| TX | House | 2012 | interim H309 (11 districts differ) | `tl_2013_48_sldl` |
| GA | Senate | 2012 | SB 1EX (4 districts differ) | `tl_2013_13_sldu` |
| GA | House | 2012, 2014 | before the 2015 redraw of 17 districts | `tl_2014_13_sldl` |
| FL | Senate | 2012, 2014 | before the 2016 court redraw | `tl_2014_12_sldu` (on disk) |

Every other chamber-year 2012–2015 matches the 2016 file, apart from sub-3% slivers in a few districts
(AR, WY, NY, WI, MA, KS, HI, MN, NM, SD, IA, UT) that look like Census corrections.
URL pattern: `https://www2.census.gov/geo/tiger/TIGER{Y}/SLD{L|U}/tl_{Y}_{FIPS}_sld{l|u}.zip`.

## Conventions

- County units: those of `scripts/fix-county-pres-2008-2012.py`. Connecticut's eight counties; Shannon SD
  (46113) → Oglala Lakota (46102); Bedford city VA (51515) → Bedford County (51019); Kansas City MO's
  separate return → Jackson County; Alaska as in the 2016 county files.
- Result conventions: unchanged from the 2016+ files (fusion lines summed, same-party finals tagged,
  stand-ins tagged, runoff stored where it decided the race).
- Included: Senate specials (MA and NJ 2013; HI, OK, SC 2014) and the June 2012 Wisconsin recall, flagged.
  Excluded: primaries, House and legislative specials, precincts.
- Statewide races by congressional district, in order of preference: published figures; precinct files with
  each precinct placed in the district it voted in for the House (only where votes are sorted to home
  precincts); county results, population-split in split counties. Every row records its method.

## North Carolina pilot

- State Board of Elections files (`ENRS/2012_11_06/results_pct_20121106.zip`, `ENRS/2014_11_04/...`)
  reproduce the site's figures exactly: all 26 House races, 2014 Senate, 2012 president.
- House by county and district falls straight out of the file (district is in the contest name).
- Placing statewide races in congressional districts by House vote: with the plain precinct file, 22% of
  the 2012 vote sits in county-wide early-vote units and districts are off by up to 10 points. With the
  sorted file (`results_sort_20121106.zip`) 3.5% is in split units and 2012 president is within 0.2 of the
  Downballot figure in 10 of 13 districts (NC-01, NC-03, NC-13 are 0.6–1.7 off).
- All 10 Council of State offices are in the 2012 file by county, for the down-ballot work.

## Phase 1: statewide totals (2026-12-07)

`python3 scripts/project2012/merge-statewide-totals.py` then `node data-entry/build.js`. Idempotent; appends only.

- House: 870 rows (2012, 2014) merged into `house_past_results.csv`. 386 names moved to the spelling the site
  already uses for the same person. Louisiana runoffs stored for LA-03 2012, LA-05 2014, LA-06 2014.
  37 incumbent flags corrected (special-election winners, misspellings in the MIT file, five 2012
  member-against-member races); the list is `INCUMBENT_FIX` in the script.
- President: 56 rows for 2012 (`data-entry/pres_2012_state_results_wikipedia.json`; the 51 state rows equal the
  certified file exactly).
- Governor: 2012 (11), Wisconsin recall (type `Recall`), 2013 (2), 2014 New Hampshire, Oregon, Vermont.
- Senate: 2013 specials in Massachusetts and New Jersey.
- Flips: `PRIOR_HOLDER` in `lib/seatFlips.ts` lists the seats that changed hands with no incumbent running
  and no earlier result on file (president 2012, Senate 2012/2014, governor 2012–2015, 21 House seats in 2012).
- Guard: `scripts/project2012/model-snapshot.ts` before and after: no State, District or County TPL and no
  WAR row moved. `check-final-2026` passes.

Left for later phases: `popVoteData.ts` rows for 2012–2015 (they need approval and generic-ballot figures,
Phase 6); the 2016 floor on past-election pages (`FIRST_PAST_ELECTION_YEAR`, Phase 5); candidate pages for
2012–2015 candidates (Phase 8). Not yet cross-checked against a second source: the 17 governor and 2 Senate
rows (Phase 2's county sums will do that).

## Phase 4: state legislatures (2026-12-07)

Run order (all idempotent; `KLARNER_CACHE` / `KLARNER_CAND_CACHE` point at the two Dataverse files, fetched with a
browser User-Agent; the candidate file must be the tab-delimited download, without `?format=original`):

1. `python3 scripts/build-state-leg-results-from-klarner.py --years 2012,2013,2014,2015 --write`
2. `python3 scripts/build-state-leg-candidates-from-klarner.py --years 2012,2013,2014,2015 --write`
3. `python3 scripts/project2012/build-state-leg-2012-2015.py --write` (chamber rows in `state_leg.csv`, Louisiana 2015,
   Nebraska 2012/2014, and the corrections to the Klarner districts; always last, because steps 1–2 undo the corrections)
4. `node scripts/build-state-leg-calendar.mjs`, `node scripts/build-state-leg-districts-historical.mjs`,
   `node scripts/build-state-leg-results.mjs`, `node scripts/split-state-leg-results.mjs`,
   `node scripts/verify-state-leg-historical-maps.mjs`, `node data-entry/build.js`, then the prebuild generators and
   `scripts/buildStateLegAtlasSlices.ts`.

What is on file: 183 chamber-years (2012: 86 chambers + Nebraska; 2013: 3; 2014: 86 + Nebraska; 2015: 7), 11,600 districts
with candidates, incumbency and winners.

- Seats after each election: `data-entry/state_leg_composition_2012_2015.csv` (before and after, with source). Wikipedia's
  yearly summary tables, then 26 chambers where they disagreed with the Klarner winners were settled against Ballotpedia
  district lists and NCSL composition tables: Wikipedia right in 14, Klarner in 9, convention in 3. Conventions chosen:
  members counted by the party they were elected under (a switch days later does not count); New York Assembly by
  ballot line; a Republican elected by petition (SC Senate 2012) counted Republican.
- Klarner district errors corrected (`data-entry/state_leg_klarner_fixes_2012_2015.json`, nine districts): AL 2014 SD29,
  AR 2012 HD50, MA 2014 12th Plymouth, NV 2012 AD29, NM 2012 HD37, NY 2012 SD46, OR 2014 HD45 and HD47, WY 2012 HD26.
  After a rerun of step 1 its own "does not reconcile" report lists these chambers until step 3 runs.
- Vermont and SC Senate 2012: seats won are taken from the researched make-up, because Klarner folds Progressives and
  fusion winners into D. Vermont's district files still carry Klarner's party codes.
- Massachusetts Senate 2012/2014: three First/Second district pairs were collapsing into one key (they are single
  districts on today's map); fixed in `district_key()` of the results script.
- Kansas Senate 2014 is two special elections and is excluded (`NOT_REGULAR`).
- Louisiana 2015: Secretary of State workbooks (`data-entry/la-sos-results/20151024.xlsx`, `20151121.xlsx`); October
  round, 52 House and 18 Senate districts with a vote (the rest were unopposed and print no count), as for 2019/2023.
- Nebraska 2012/2014: `data-entry/nebraska_2012_2014_legislature.csv`. Votes from OpenElections precinct files, every
  total found in the state canvass. Party by known affiliation at the election; eight losing candidates have none
  established and count as other (2012: districts 17, 19, 33, 37, 49; 2014: 16, 22, 40). Four more are inferred
  (2012: 29, 41, 43; 2014: 2). The two specials held with the general (D2 2012, D3 2014) are left out.
- Map eras: calendar now starts in 2012. New era files for KY, ME, MT, PA, AK (2012, both chambers), TX House 2012,
  GA Senate 2012, GA House 2012–14, FL Senate 2012–14, AL 2014 (both). A 2012 era is built from the TIGER 2013 file.
  Not painted, as in every later year: New Hampshire House floterials (43) and Vermont House multi-town names (12).
- Held back on purpose until the TPL and WAR phases: `LEG_WAR_FIRST_YEAR` (lib/stateLegWar.ts) and
  `CANDIDATE_INDEX_FIRST_YEAR` (lib/stateLegCandidateIndex.ts), both 2016. Without them the new candidates changed
  legislative WAR and, through the cross-office record, 587 statewide WAR rows.
- Side effect that is live: the 2016 year page now reports legislative change against 2014 (9 chambers changed hands).
  `CONTROL_AFTER` gained Washington Senate 2016 = R (Republican-led coalition).
- Guard: State, District, County TPL, statewide WAR and legislative WAR identical to the pre-project snapshot.
  `check-final-2026` passes. Legislative-district TPL rows unchanged (only an era label, "2012 map" → "2014 map",
  where a chamber's 2011-cycle map first applied in 2014).

Left for Phase 5: legislature cards on 2012–2015 year and state pages (the data is ready; the pages stop at 2016),
coalition control for 2012/2014 (Alaska Senate after 2012, New York Senate after 2012, Washington Senate after 2012
and 2014). Not done: a district-by-district second-source check of the other 11,591 Klarner districts.

## Phase 2: county results (2026-12-08)

President 2012 by county was already on file. This phase adds Senate, governor and House.

### Senate and governor

`python3 scripts/project2012/build-county-senate-governor.py --write`, then `generate-county-senate-data.py` and `generate-county-governor-data.py`. Source, patches and conventions are in the script's header. Output: `county_senate_results_{2012,2014}.csv`, `county_senate_special_results_{2013,2014}.csv`, `county_governor_results_{2012..2015}.csv` (2012 holds the Wisconsin recall). Every race sums to its statewide row within tolerance.

- Source is Algara & Amlani (D, R, total only; "other" is the remainder), extract in `data-entry/county_sg_2012_2015/`.
- Replaced from other sources: Maine 2012 Senate, Kansas 2014 Senate, Wisconsin 2012 recall (Wikipedia county tables); Missouri 2012 (OpenElections, Kansas City added to Jackson).
- Single rows corrected after a turnout cross-check between races: Oklahoma 2014 regular Senate had Beaver and Beckham swapped; Iowa 2014 governor, Union County, was half its real size.
- Not built: Alaska 2014.

### House

Run order:

1. `python3 scripts/project2012/convert-house-county-sources.py` (state canvasses: LA, NC, VA, MD, IA) and `... --gathered` (hand-gathered files: MA, CT, ME 2014, NH 2014 by town; AL, UT, WV 2012, NY 2012, SD 2012, AR, IN 2014 3rd, WA 2012 1st and 4th by county). Raw downloads are not in the repo; the converted files in `data-entry/house_county_2012_2014/` are.
2. `python3 scripts/project2012/build-house-county-2012-2014.py --report --write` (needs the OpenElections cache, `OE_CACHE`; about 2,000 files, 1 GB).
3. `python3 scripts/generate-county-house-data.py`.

Result: 860 of 870 district-years reconcile to the certified total (within max(25 votes, 0.5%)), 7 had no votes cast, AR-04 2012 is partial, Alaska is not built. 7,522 district-by-county rows; 3,108 counties in 2012 and 3,111 in 2014.

Checks beyond the district total, each of which caught real errors:
- counties must belong to the district (Census 113th Congress relationship file; at-large states use the state's county list);
- other votes may not exceed the certified total less D and R;
- a whole county's House vote must be in line with its 2012 presidential turnout.

Corrections these produced (all in the builder, with the reason beside each):
- New Mexico 2012: three county labels rotated in the state file (San Juan, San Miguel, Sandoval).
- Washington 2012: the one-month short term for the old 1st district is filed under districts 2, 6 and 7; dropped.
- Delaware: the statewide total is repeated under Sussex; dropped.
- Kansas 2012, Wilson County: the state canvass counts the county twice in every contest; the county row is halved, so KS-02's rows sum to 2,845 R and 646 D less than the certified total.
- Texas 2014, Delta County: the state canvass has 0 in TX-04; the county's precinct return (1,028 for Ratcliffe) is used.
- Texas 2014: El Paso and Ellis labels swapped in three districts.

Reference rows corrected in `house_past_results.csv` (and the pre-2016 file):
- IN-03 2014: Stutzman 102,889, not 97,892. The state's county returns and its own total agree; the old figure gave the Libertarian an impossible share in Allen County.
- CT-02 2012: total 299,960, not 298,960.
- MS-03 2012: Luke Pannell was the Reform nominee; tagged (I), not (R), so the race is not read as two Republicans.

Conventions:
- District-by-county rows use the certified slots; county rows count true party (a top-two race between two Democrats is all Democratic), with a same-party note generated for 36 county-years.
- New England town returns are summed to counties through `county_sg_2012_2015/new_england_towns.csv`.
- New York 2012 uses the returns certified in December 2012 (the site's totals match those, not the 2013 amendment).
- Louisiana stores the deciding round, so a district settled in December shows runoff turnout.
- Gaps: Alaska both years; Columbia, Ouachita and Union counties, Arkansas, 2012 (absent from the state's system for every contest; together Jeffress 15,306, Cotton 18,476 by subtraction).

Open: `house_district_county_results_2012_2014.csv` is not yet merged into the main district-by-county file (needs the 2012 map geometry columns, Phase 3). Past-election pages for these years are Phase 5.

## Phase 3: by congressional district, and the 2012 map (2026-12-08)

### The 2012 congressional map

One file serves 2012 and 2014 (identical lines). Source: Census `GENZ2014/shp/cb_2014_us_cd114_500k.zip`, simplified 5%.

- `data-entry/district-maps-untrimmed/congressional-districts-2012.json` (untrimmed) → `node scripts/build-display-district-maps.mjs` → `public/congressional-districts-2012.json` (shoreline-clipped; the other eras come out byte-identical).
- `npm run projected-maps` → two files in `public/maps/`.
- `python3 scripts/build-house-county-pieces.py 2012` → `public/house-county-pieces/2012/`. Pieces the Census 113th Congress county list does not have are dropped when under 1% of their county (about 50 border strips otherwise).
- Lookups: `getCongressionalDistrictsGeoUrl` (years up to 2015), `houseMapYear` in lib/pastElections.ts, `lib/projectedMaps.ts`, `HouseRedistrictingSection`.

### House by district and county

`data-entry/house_district_county_results_2012_2014.csv` now carries `source` (district, canvass, openelections, openelections-precinct), `geometry` and `split`, and `lib/houseDistrictCounty.ts` reads it beside the main file. It stays a separate file: the main one is a model input. Missing counties (Arkansas 4th, 2012) are `status = missing` rows, which the page reports as gaps.

### President, Senate and governor by district

Run order:

1. `python3 scripts/project2012/build-pres-2012-county-pieces.py` → `data-entry/statewide_by_cd_2012_2015/pres_2012_pieces.csv`. The 2012 presidential vote in every county-district piece: whole counties as they are; divided counties fitted so pieces add up both to the county (county file) and to the district (The Downballot). All 435 districts end within 0.5% of the published figure.
2. `python3 scripts/project2012/build-statewide-by-cd.py --report --write` → 1,471 rows for 2012–2015 in `data-entry/house_statewide_results.csv` and `statewide_by_cd_2012_2015/methods.csv` (method, share estimated, source per row; `lib/statewideRaces.ts` reads it).
3. `node data-entry/build.js`.

Methods (175 race-states):
- **published** (126): president 2012 from The Downballot; Senate and governor from `statewide_by_cd_2012_2015/published.csv` (Daily Kos Elections workbooks; official reports for CA, NY and TX 2014; Connecticut Statement of Vote). 17 of these are published only as whole-number percentages (Wikipedia tables): there the county-built share is held within half a point of the printed figure and vote counts come from the county-built total.
- **statewide** (26): one-district states.
- **counties + top of ticket** (23): county results, divided counties split party by party in proportion to the fitted 2012 presidential pieces. These are 2012 Senate MD, MS; 2014 Senate AL, GA, IL, NC, NE, OK, OR, RI, SC and the HI, OK, SC specials; 2014 governor GA, HI, MD, NE, OK, OR, RI, SC, TN.

Measured error of the county method, against every published district (862): two-party margin mean 1.0, median 0.5, 90th percentile 2.6, worst 9.6 (districts wholly inside large divided counties: Los Angeles, New York City, northern New Jersey, Boston). Read the 23 estimated races with that in mind.

Conventions: totals for published races are the county-built totals (sources disagree on blanks and write-ins); the Wisconsin recall is race `Governor Special`; Louisiana is `Senate (Runoff)` 2014 and `Governor (Runoff)` 2015; Maryland's official by-district file is election-day only and was not used; published sums must be within 1% of the statewide result to be used (all were; Connecticut 2012 Senate is 0.75% off on the Republican side).

### PVI on the 2012–2014 lines

`data-entry/pvi.csv` has a `2014_pvi` column: Cook's method of the time, the 2008 and 2012 two-party presidential share against the nation (53.69, 51.96), weighted equally; 2012 alone for California's 53 districts, where 2008 on these lines is not published. `build.js` uses it as the "before" value of the 2016 redraws (FL, NC, VA).

### Not done here

- The presidential-result-by-map-vintage table needs 2012 on today's lines; that is the Phase 7 question.
- `/historical` map years and past-election pages for 2012–2015 are Phase 5.
- `data/methodologySources.ts` entries for the new sources: Phase 9.

## Phase 5: year pages and wiring (2026-12-08)

The floors that moved from 2016 to 2012:
- `FIRST_PAST_ELECTION_YEAR` (lib/pastElections.ts): past-election pages for president, Senate, governor and House 2012–2015.
- `YEARS_BY_OFFICE` and the president district floor (lib/mapSliceTypes.ts): `/historical` offers 2012–2015 at every level.
- `YEAR_PAGE_YEARS` (lib/yearPageTypes.ts): `/years/2012` … `/years/2015`.
- `PAST_POST_ELECTION_YEARS` (lib/postElectionTypes.ts): `/overview/2012`, `/overview/2014`.
- State pages (lib/statePage.ts, lib/stateResultsByYear.ts, StateLayerMap): results, county layers and year cards back to 2012.

Seat counts the data cannot give (lib/yearPage.ts): Senate after 2012 and 2014, governorships after 2012–2015, the 2010 House (193–242) and the 2008 electoral vote (365–173). Bill Walker's 2014 win is an independent gain from a Republican (`INDEPENDENT_WON`).

Legislatures (lib/pastPostElection.ts): `state_leg_composition_2012_2015.csv` supplies the seats going into a chamber's first election on file, and the standing of the 13 chambers that did not vote in 2012 (Alabama, Maryland, Louisiana, Mississippi, New Jersey, Virginia, and the Michigan Senate), so all 99 are counted from 2012. Coalition control: New York and Washington Senates are Republican-run after 2012 (`CONTROL_AFTER`, `PRIOR_CONTROL`).

Left at 2016 on purpose, for later phases: TPL, WAR, turnout, polling pages, candidate pages, the lean trend, legislative candidate index. The national environment tiles on the 2012–2015 year pages are blank until Phase 7; presidential approval needs the popVoteData rows of Phase 6.


## Phase 6: model inputs, polls, down-ballot offices (2026-12-08)

Nothing here moves a model number: the snapshot guard is identical and the frozen 2026 forecast passes its check. The inputs sit on disk for Phase 7 (TPL) and Phase 8 (WAR).

### Fundraising

- House and Senate: FEC all-candidates summary files `weball12.txt` and `weball14.txt` (the Senate rows of `weball` are the `webl` rows). `python3 scripts/project2012/build-fundraising-2012-2015.py <dir> --report | --write`, then `python3 scripts/generate-fundraising-data.py`.
- Rows written to `data-entry/fundraising_2016_2026.csv`: House 2012 and 2014 (435 each), Senate 2012 (33), 2013 (2), 2014 (36). 1,695 nominee sides matched to a filer; 143 nominees never filed (0, with a note); 46 seats had no nominee on that side.
- Matching: surname plus first name, a nickname table, one letter of tolerance on a surname, and a same-district rule. Five committee ids are forced (`FORCE`), one match is refused (`NOT`). Markey and Booker each ran a special and a regular race in one FEC cycle; both rows carry the cycle total.
- Governors: rows exist but are BLANK. FollowTheMoney refused every request ("free API call limit pending Institute review"). When the key works: `python3 scripts/fetch-governor-fundraising-ftm.py --apply`, then regenerate.

### Flags

Appointed incumbents (`R*` / `D*`): Heller NV 2012, Schatz HI 2014 special, Scott SC 2014 special, Dalrymple ND 2012. Eight House candidate names respelled to the site's spelling so the money match finds them.

### Environment and popular vote

- `data-entry/national_environment_history.csv` rows for 2012 and 2014 (generic ballot and approval read from the RealClearPolitics daily series; raw files were in the session scratchpad). `node data-entry/build-national-environment.js`. Model readers skip years they have no entry for, so the rows are inert until Phase 7.
- Every-seat-contested House vote (lib/genericBallotPopularVote.ts): 2012 and 2014 use the 2012 presidential vote on the 2012 lines (`pres_by_cd_downballot/pres_by_cd_2012_lines.csv`). 2012: raw D+1.1, contested D+2.3, imputed D+2.8. 2014: raw R+5.7, contested R+6.3, imputed R+4.3.
- `data/popVoteData.ts`: president 2012, House 2012/2014, Senate 2012/2014, governors 2012–2015, Obama approval. Totals from the Wikipedia infoboxes.
- `data/popVotePredictors.ts`: 2012 and 2014 are in `popVotePredictorYearsEarly`, NOT in the array the popular-vote analysis fits, because that page's text describes five elections. Gallup party ID for those two years is derived from quarterly figures (±0.5).

### Race polls

- Before 2018 the archive is `data-entry/pollster_graded_polls.csv` (the 538 pollster-ratings file: Senate, governor, House; the date is the field midpoint). `lib/racePollsHistory.ts` `loadEarly()`.
- A race shows polls only if the file's result for that pairing is within 3 points of the page's result (`earlyPollsMatch`). This hides pairings that are not the page's race (Maine 2012: the file has Dill v. Summers, the race was King's). Races with an independent in the top two (King 2012, Orman 2014) and runoffs therefore show none.
- Off-November races need a date in `DECIDED_ON` (lib/pastElections.ts): the WI recall, the 2013 and 2017 Senate specials, Louisiana runoffs.
- `/analysis/polling-misses` now starts at 2012.

### Corrected chamber margins

Old-line presidential vote by legislative district built for KY, AK, ME, MT, PA (2012), AL (2014), TX House (2012), GA Senate (2012), GA House (2014), FL Senate (2014): `python3 scripts/build-state-leg-pres-by-era.py ST --eras X [--chambers c]`, `node scripts/build-state-leg-pres-by-era.mjs`, `npm run chamber-margins`. All 183 chamber-years 2012–2015 now carry unopposed-seat estimates (NH and VT House 2014 skip 4 seats each). The DRA v08 precinct packages have no geometry; v07 was used. Many precincts are split by these old lines (Alaska median about 60%, Alabama 53%), so those estimates are rougher than the 2016+ ones.

### Down-ballot statewide offices

Run order:
1. `python3 scripts/project2012/merge-statewide-offices-2012-2015.py <research json…> --write` adds the elections to `data/statewideOffices.json` and writes `data-entry/statewide/research_votes_2012_2015.csv` (232 elections; the research files were in the session scratchpad, the vote CSV is the durable copy).
2. `python3 scripts/project2012/build-statewide-2012-2015.py --write` (statewide + county rows; touches 2012–2015 rows only).
3. `python3 scripts/project2012/build-statewide-districts-2012-2015.py --write` (by congressional district on the 2012 lines).
The 2016+ builders (`scripts/statewide/build_results.py`, `build_district_results.py`) skip years before 2016 and carry these rows over.

Sources, tried in this order: Louisiana Secretary of State; a state board file in `data-entry/statewide/raw/state_files/{ST}_{date}.csv` (North Carolina 2012, source `state`); OpenElections; Wikipedia county tables.

THE COUNT TEST. A source is accepted only if the winner's count is within 5% of the researched canvass (1.5% for a clean "ok"). Shares alone passed files that held every vote two or three times (IA, KY, DE, OR, WY and partly TX, MS, KS, NE, AL, NV). The builder picks one OpenElections file set per day instead of adding them, and divides when every county is an exact multiple.

Result: 232 races. 173 have county rows (152 OpenElections, 9 state file, 6 Louisiana, 6 Wikipedia); 21 of those are "check" (count 1.5–5% off or a county short). 59 have the statewide canvass only: AL 2012 (1) and 2014 (8), CO 2012 (1), CT 2014 (4, fusion lines), DE (4), ID 2014 (5), KS 2014 (4), MD 2014 (2), MO 2012 (4) and 2014 (1), NV 2014 (1), NY 2014 (1), RI 2014 (4), SD 2012 (1), UT (4), VT 2012 (2), WV 2012 (5), and seven Oklahoma races with no vote. District rows: 1,787 for 180 races.

Seat labels: specials on the Texas Railroad Commission and South Dakota PUC carry the seat's regular cycle (`SEAT_LABEL` in the merge script).

Found and NOT fixed (2016+ data, outside this project): 16 down-ballot races show vote totals 1.5–3 times the real turnout with correct shares: AZ attorney general / secretary of state / treasurer 2022, ID attorney general / controller 2022, five MS 2019 races, OR secretary of state 2020, three OR 2024 races, SC agriculture commissioner and comptroller 2022.
