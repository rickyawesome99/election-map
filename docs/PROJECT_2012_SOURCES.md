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
- Not built: Alaska 2014 (built in Gap pass 2).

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
- New York, Massachusetts, Maine, Hawaii and Wyoming, 2012 and 2014, all 82 district-years (2026-12-21): the MIT totals counted blank and void ballots; `scripts/project2012/fix-house-blank-ballots.py --write` replaces them with votes for candidates and corrects New York's 2014 county rows and Honolulu's 2012 row for HI-01. Run it again after the county builder or the totals merge, then `node data-entry/build.js` and `python3 scripts/generate-county-house-data.py`.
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

Methods (175 race-states; counts as of the 2026-12-08 gap pass, see "Gap pass" at the end of this file):
- **published** (126): president 2012 from The Downballot; Senate and governor from `statewide_by_cd_2012_2015/published.csv` (Daily Kos Elections workbooks; official reports for CA, NY and TX 2014; Connecticut Statement of Vote). 17 of these are published only as whole-number percentages (Wikipedia tables): there the county-built share is held within half a point of the printed figure and vote counts come from the county-built total.
- **statewide** (26): one-district states.
- **counties + precinct votes** (16) and **counties + top of ticket** (7; before the gap pass all 23 were top of ticket): county results, divided counties split party by party in proportion to the fitted 2012 presidential pieces. These are 2012 Senate MD, MS; 2014 Senate AL, GA, IL, NC, NE, OK, OR, RI, SC and the HI, OK, SC specials; 2014 governor GA, HI, MD, NE, OK, OR, RI, SC, TN.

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
- Every-seat-contested House vote (lib/genericBallotPopularVote.ts): 2012 and 2014 use the 2012 presidential vote on the 2012 lines (`pres_by_cd_downballot/pres_by_cd_2012_lines.csv`). 2012: raw D+1.1, contested D+2.2, imputed D+2.7 (D+2.8 until Phase 7 read the third-party stand-ins and Louisiana's November vote). 2014: raw R+5.7, contested R+6.3, imputed R+4.3.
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

After the gap pass 206 races have county rows and 26 the canvass only (see "Gap pass"). Before it: 232 races. 173 have county rows (152 OpenElections, 9 state file, 6 Louisiana, 6 Wikipedia); 21 of those are "check" (count 1.5–5% off or a county short). 59 have the statewide canvass only: AL 2012 (1) and 2014 (8), CO 2012 (1), CT 2014 (4, fusion lines), DE (4), ID 2014 (5), KS 2014 (4), MD 2014 (2), MO 2012 (4) and 2014 (1), NV 2014 (1), NY 2014 (1), RI 2014 (4), SD 2012 (1), UT (4), VT 2012 (2), WV 2012 (5), and seven Oklahoma races with no vote. District rows: 1,787 for 180 races.

Seat labels: specials on the Texas Railroad Commission and South Dakota PUC carry the seat's regular cycle (`SEAT_LABEL` in the merge script).

Found here and fixed in Phase 9 (see that section): 16 down-ballot races of 2019–2024 showed vote totals 1.5–3 times the real turnout with correct shares: AZ attorney general / secretary of state / treasurer 2022, ID attorney general / controller 2022, five MS 2019 races, OR secretary of state 2020, three OR 2024 races, SC agriculture commissioner and comptroller 2022.

## Phase 7: TPL backfill (2026-12-08)

2012–2015 now feed State, District and County TPL. Legislative-district TPL is untouched (no figure moves). The frozen 2026 forecast passes its check. The full account, with numbers, is the 2026-12-08 entry in `data/methodologyChangelog.ts`; the internal Methodology tabs (State TPL "Fit window", District TPL) describe the rules.

### What was built

- `TPL_FIRST_YEAR = 2012` (data/tplModelData.ts): one constant behind every former 2016 floor in lib/tplCompute.ts. `TPL_FIRST_YEAR=2016` in the environment reproduces the model as it was, to the last digit.
- **Fit window** (`TPL_FIT_WINDOW_YEARS = 10`, `TPL_FIT_FIRST_YEAR = 2016`): lean per state, E, incumbency and the neutral point are fitted on 2016–2026 only. Years before the window get an environment of their own against those leans and enter TPL at their recency weight. Reason: fitted on all fourteen years the model scored worse (tracking backtest 2.22 → 2.32 president, 3.33 → 3.56 House), Senate incumbency rose 3.6 → 5.1, and every lean moved 0.3 toward D through the neutral point. `TPL_FIT_FIRST_YEAR=2012` runs that version. The harness mirror is `fitWindowYears` in scripts/tplWindowFit.ts.
- **2012 president on today's congressional lines**: `python3 scripts/project2012/build-pres-2012-on-current-lines.py --test | --write` → `data-entry/pres_2012_on_current_lines.csv`, `data/districtPres2012.ts`. An estimate: the precinct-built 2016 margin on today's lines less the 2012 → 2016 swing of the district's counties (`data-entry/county_district_shares_2026.csv` × the county's 2016 vote). Tested where the answer is known: 2016 from 2020 mean error 1.27 (median 0.66, worst CA-52 11.8); 2020 from 2024 mean 1.13. Rerun if the 2026 county shares or the county presidential file change.
- **Boundary shift for 2012 and 2014 House races** (`boundaryStripFor`): 2012 president on the 2012 map (house_statewide_results.csv) against the estimate above; 2014 also uses the 2016 neighbour on the 2016 map except in FL, NC, VA.
- **Louisiana**: `20121106.xlsx` and `20141104.xlsx` added to `data-entry/la-sos-results/`; `python3 scripts/build-la-house-november-party-vote.py` now covers 2012–2024.
- **Third-party stand-ins**: `data-entry/build.js` reads any trailing party tag; a tag other than D or R becomes "I". 43 rows of 2012 / 2014 changed, none later.
- **WAR held back**: `WAR_FIRST_YEAR = 2016` in lib/tplCompute.ts. Phase 8 lowers it. The state WAR anchor's presidential average is limited to the fit window, because the fitted lean is.
- Validation: `npx tsx --conditions=react-server scripts/forwardBacktest.ts --conditional --emit` now scores 2016 too (House on the 2016 map) → `data/tplValidation.ts`. `scripts/tplBacktest.ts` passes.
- Snapshot tool for before / after reports: `npx tsx --conditions=react-server scripts/project2012/tpl-snapshot.ts out.json [--leg]`.
- Pages: TPL matrix, TPL over time, National environment, year lens (2012, 2014) and the year-page environment tiles pick the years up with no page code changed, apart from `LENS_YEARS`.

### What moved

State TPL median 0.09, largest 0.27. District TPL median 0.15, largest 0.63. County TPL median 0.22, largest 1.44 (Starr TX). Legislative districts 0. WAR table: same 5,746 rows, largest 0.32.

### Known limits

- Governor rows 2012–2015 have no money strip (FollowTheMoney blocked, Phase 6).
- Early-year environments are measured against 2016–2026 leans, so the average state's drift since then is inside them (common to every state, about 2% of the weight).
- The 2012 district estimate is weakest inside big divided counties (Los Angeles, San Diego, Harris, Cook).
- `data/forecastCalibration.ts` not regenerated (documents the locked forecast). methodologySources entries are Phase 9.

## Phase 8: WAR for 2012–2015 (2026-12-08)

Floors: `WAR_FIRST_YEAR` (lib/tplCompute.ts), `LEG_WAR_FIRST_YEAR` (lib/stateLegWar.ts), `CANDIDATE_INDEX_FIRST_YEAR` (lib/stateLegCandidateIndex.ts) are 2012. Each reads an environment variable of the same name; `=2016` restores the old tables.

### Superseded 2026-12-21: 2012–2015 now use precincts

House and legislative WAR for 2012–2015 use the same precinct baseline and checks as 2016 on (`scripts/buildDistrictBallot.ts` and `scripts/buildStateLegBallot.ts` start in 2012). The table below is the method used from 2026-12-08 to 2026-12-21. Of its data, only the 2012 presidential figures are still read (`stateLegBallot2012` P2012, `stateLegPres2012ByEra`); `data/statewideByCdEstimated.ts`, its script and `districtOwnYearFromSite` were removed. After a precinct file for these years changes: `npm run district-ballot`, `npm run state-leg-ballot`, then the run order below.

### Baselines without precincts (old method)

| Table | 2012–2015 baseline | Data |
|---|---|---|
| Senate, governor, president | unchanged: the state's own vote that year without the race | statewide rows |
| U.S. House | the district's own vote from the site's President / Senate / governor by congressional district on that year's lines (`districtOwnYearFromSite`). 2012 whole; 2014 at most (S + G) ÷ L = half. Rows estimated from county returns for more than 25% of a district are left out | `data/statewideByCdEstimated.ts` ← `scripts/project2012/build-statewide-by-cd-estimated.py` ← Phase 3 `methods.csv` |
| Legislature | the seat's own vote from Daily Kos Elections' results by legislative district: President, Senate, governor, U.S. House (one-seat states). No other-chamber figure. Modelled part: 2012 and 2016 presidential on the race's lines, interpolated | `data/stateLegBallot2012.ts`, `data/stateLegPres2012ByEra.ts` |

### Sources

- **Daily Kos Elections, "Statewide Results by LD (public)"**, Google Sheets `1YZRfFiCDBEYB7M18fDGLH8IrmyMQGdQKqpOu9lLvmdo` (linked from the-downballot.com/data). Each tab exported as CSV (`export?format=csv&gid=…`), named `<ST>_house.csv` / `_senate.csv` / `_legislative.csv`. The downloaded tabs are in `data-entry/state-leg-ballot-2012-2015-source/` (94 files, 2.4 MB); the parsed result is `data-entry/state-leg-ballot-2012-2015.json`. Parser: `python3 -I scripts/project2012/build-state-leg-ballot-2012-2015.py data-entry/state-leg-ballot-2012-2015-source --write`. A contest is kept only if its districts sum to the certified statewide result within 3% for both parties. Not in the workbook: Alabama, Maryland and Mississippi 2012 president; the 2012-election lines of KY, ME, MT, PA and the Texas House (their tabs are "2014-present").
- **Dave's Redistricting 2020-VTD packages** (`E_12_PRES`), overlaid on each era's lines by `scripts/project2012/build-state-leg-pres-2012-by-era.py ALL` then `--emit` (43 states; AK DE MT ND SD VT WY packages carry no 2012 vote). Its "Total" for 2012 is the two-party vote, so margins are scaled by the state's certified two-party share. Separate from `stateLegPresByEra` on purpose: that file feeds legislative TPL and must not move. Arkansas's newest package holds no GeoJSON; the script steps back a version.
- Check of one against the other: `npx tsx scripts/project2012/check-leg-pres-2012.ts` (median difference 0.29, 90th percentile 1.55; Connecticut House, Maine House 2014 and Nebraska average over 2 points).
- Only Montana's 2012 lines have neither source; those races read the 2016 vote as before.

### Identity

- Federal: `scripts/project2012/audit-war-identity-2012.ts` lists same-surname candidates in a state with different WAR keys. 15 spellings added to `SAME_PERSON_IN_STATE`; PA-14 2012/2014 respelled "Michael Doyle" at the source (a Republican Mike Doyle ran in PA-12 in 2022). Left apart, unverified: MD Dave Wallace (MD-08 2014) and David Wallace (MD-02 2026).
- Legislative: `python3 scripts/build-state-leg-seat-links.py AK FL GA KY ME MT PA TX NH` (links for the 2012-era maps; additions only), then the audit. 45 review pairs researched; rulings in `data/stateLegCandidateIdentityOverrides.ts` (23 joined, 17 held apart). The five pairs left open were ruled in Phase 9: IA Joshua Herbert, NH Douglas Grant, NY Robert Goodman and RI Rufus Bailey Jr. are one person each; GA Gregory Williams is two. The audit lists no review rows. SD Koch settled: two people.
- Legislative ↔ federal name joins: all 393 reviewed in Phase 9 (`data-entry/war-cross-links-review.csv`, produced by `scripts/audit-war-cross-links.ts`). 391 are one person; Robert Garcia (CA) and Robert Williams (SC) are not and are in `CROSS_DIFFERENT_PEOPLE`. 81 of the 391 were accepted without an individual look-up.

### Run order after a change

`npm run candidate-pages` → `npm run war-cross` → `npx tsx --conditions=react-server scripts/stateLegWarTest.ts --emit` → `npm run candidate-pages` → restart the dev server. Before/after tools: `scripts/project2012/model-snapshot.ts`, `scripts/project2012/leg-war-snapshot.ts`.

### Results and limits

- Federal table 5,746 → 7,562 rows; legislative 39,156 → 50,922. Existing rows keep their Expected (federal: within 0.25, from the money model's larger sample); their WAR moves only through longer records.
- Weaker than later years, by the same-seat test (neither candidate the same; lower is better): House 0.17 → 0.25 with the new years in, legislature 0.26 → 0.30. 2014 is the weak year in both tables: little or no own-year figure below the top of the ticket.
- A race with one name on the ballot is not scored (Sessions 2014).
- Crossover between the tables weakened (slope 0.14 → 0.09). `WAR_CROSS_K` refitted in Phase 9: Senate and governor 0.35 → 0.20, House stays 0.05.
- Governor money 2012–2015 still blank (Phase 6), so those governor rows carry no money term.

## Phase 9: close-out (2026-12-08)

- **Sources page**: `data/methodologySources.ts` carries every source above (new entries: MIT U.S. House file, Algara & Amlani, 2012/2014 state canvasses, the 113th Congress county relationship file, Daily Kos Elections by legislative district, RealClearPolitics daily history; amended: Wikipedia, OpenElections, Louisiana SoS, The Downballot, Klarner, Dave's Redistricting, Ballotpedia/NCSL, Census boundary files, TIGER, FEC, FollowTheMoney, the 538 archive). The public `/sources` page reads the same list.
- **Wording**: "since 2016" → 2012 on race, state and legislature page descriptions, the analysis index, statewide offices and two TPL explainers. Left at 2016 where it is still true (precincts, turnout, the forecast's training years, legislative-district TPL, redistricting history, the generic-ballot page).
- **Legislative identity**: the five open pairs ruled (four joined, Georgia's Gregory Williams split). Audit: no review rows.
- **Cross-table joins**: `npx tsx --conditions=react-server scripts/audit-war-cross-links.ts` lists every join; the reviewed list is `data-entry/war-cross-links-review.csv` (391 same person, 2 different, now in `CROSS_DIFFERENT_PEOPLE`).
- **`WAR_CROSS_K`**: Senate and governor 0.35 → 0.20, House 0.05 unchanged. Six federal rows move over a point (largest 2.8), no legislative row over 0.31. Changelog entry of the day.
- **Down-ballot turnout guard** (`turnout_guard` in `scripts/statewide/build_results.py`): a source total over 1.15 times the state's top-of-ticket turnout is divided by 2, 3 or 4 when at least nine counties in ten have a winner count that is an exact multiple and the divided total fits; otherwise the source is refused (`inflated`). It fixed the 16 races listed under Phase 6 (AZ, ID, OR, SC by 2; MS 2019 by 3) in `statewide_races.csv`, `statewide_county_results.csv` and, after `npm run statewide-districts`, `statewide_district_results.csv`. No other race changed. Shares were already right; only the counts moved. NOTE for shell loops: `build_results.py "AZ 2022"` as one quoted argument runs the FULL rebuild and writes; pass state and year as two arguments for a filtered dry run.
- **Tests**: Playwright against the dev server, one worker. Two tests updated for the new years (`/president/pa/2012` now renders, 2008 is the 404; the popular-vote inputs table has 8 rows). Two failures predate the project and were left: `forecast-derived.spec.ts` "race page shows the derived probability" and `pollster-ratings.spec.ts` "race polls table shows the house-effect adjustment" look for a forecast card and an adjusted-polls table that race pages no longer show since the post-election redesign.
- **Lint**: six unused `electionYear` imports removed (not from this project). 0 errors, 0 warnings.


## Precinct results for 2012–2015 (started 2026-12-08)

Scope set by the user: 2012 president first, then any other 2012–2015 race whose precinct data is readily
available. Everything is placed on the 2024 precinct layer like the later years. House and legislative WAR read
these years since 2026-12-21.

| Source | What | Command |
|---|---|---|
| Statewide Database | California 2012, 2014: every office, that election's own precinct shapes | `python3 scripts/precincts/build_results_swdb.py 2012 2014` |
| VEST | Florida, Kansas 2012 (president; FL Senate); Virginia 2015 legislature | `build_results_vest.py 2012 FL KS` · `2015 VA` |
| Texas Legislative Council | Texas 2012, 2014: every office on that election's voting districts. Unopposed races are not in the file | `build_results_older.py tlc` |
| MGGG States | Delaware, Minnesota, Wisconsin 2012 and 2014 incl. legislature | `build_results_older.py mggg` |
| Dave's Redistricting `E_12_PRES` | 2012 president in the other 35 states with a package: two-party votes on 2020 voting districts, scaled per county to certified D, R and other | `build_results_older.py dra` |
| OpenElections | 2012 president in MT ND PA SD WY; other offices 2012/2014/2015 wherever a statewide precinct file passed the checks. Placed by precinct NAME on the 2024 precincts | `split_openelections.py ST YEAR` → `build_results_medsl.py YEAR ST [--only ...]` |
| Harvard Election Data Archive | AK, VT (towns), DC, MA 2012 (MA: president, Senate, U.S. House). 2014 (doi B51MPX, CC0): the contests OpenElections lacks, in 22 states | `split_heda.py ST 2012` → `build_results_medsl.py 2012 ST`; 2014: `split_heda.py ST 2014 heda` → `build_results_medsl.py 2014 ST --variant heda --only OFFICES` |

Run order for a full rebuild: swdb, vest, `older dra`, `older mggg`, `older tlc`, the by-name states, then
`build_results_older.py prune` and `build_results_older.py seed`. The dra pass must come before mggg/tlc (they
replace its president figures for MN, WI and TX). Restart the dev server afterwards: it caches coverage.json.

Rules:
- `prune` drops a by-name contest whose statewide sum is more than 3% of the two-party vote from certified, or
  with under 40% of its votes placed on a precinct or its town by name. The cell goes back to "missing" with a note.
- Dave's Redistricting figures are written with `est` = 100 for every precinct (already moved once by the source).
- MGGG legislature columns are fitted to the certified district results (`fit_legislature`): transposed party
  columns swapped (DE SD16, HD30 2012), a party over 1% off scaled (DE SD8 2012), specials dropped (WI SD33 2012).
- The truth loader (`build_results_2024.load_truth`) now covers 2012–2015; Alaska 2012 president comes from the
  statewide certified row because the county file has no Alaska rows for that year.
- ND 2012: precinct names are matched by their four-digit code within the county.
- Pennsylvania 2012/2014 (OpenElections copy of the Department of State file, no header line) and Oklahoma
  (vote columns by mode; six-digit precinct number) are matched by precinct code. Oklahoma 2014 files both Senate
  seats under one office: Lankford, Johnson and Beard are the special.
- Harvard archive rows carry no candidate names. A precinct that lies in several districts of an office has one
  district column and one set of vote columns per district (`ld`, `ld2`, … beside `g2014_STH_dv`, `g2014_STH_dv2`,
  …): the reader writes each pair as its own line (2026-12-08; before that it read only the first pair and left
  the district blank, which is why AL, GA House, NC and SC legislatures fell short). `d2v`, `r3v` are a party's
  further candidates in a multi-member district: added to the party's line for a legislature. North Carolina's
  12th U.S. House column in 2014 adds the regular and the special election and is halved (`SUMMED_CONTESTS`). Other reader fixes:
  Iowa 2014 figures are multiplied by the contest's number of candidate lines (divided back out by the common
  divisor per contest); South Carolina has a "Totals:" row per county; Delaware writes election district before
  representative district; Maine's county column is wrong on statewide rows (county taken from the town);
  Maryland counties are the State Board's numbers.

Result (2026-12-08, after the format fixes and the Harvard 2014 pass): president 2012 in all 51. Other offices
matching or near certified: 2012 Senate 20 of 33, governor 7 of 12, U.S. House 25 of 50, state Senate 20 of 43,
state House 21 of 43; 2014 Senate 28 of 32 (and Oklahoma's special), governor 32 of 35, U.S. House 37 of 50,
state Senate 27 of 42, state House 27 of 45; 2015 Mississippi (loaded, 1–3% off) and Virginia's legislature.
Harvard 2014 contests dropped by `prune`: all of Maryland (early and absentee votes are not in precinct rows,
10–14% short), Connecticut (town rows, 2024 precincts are polling places) and North Dakota (precinct names do
not match), and the multi-member or split-precinct legislatures (AL, GA House, ME, NC, NH House, NV Senate,
SC House, SD House, VT, WV House), plus U.S. House in AL, ME (district 2 absent), SC and VA. Nothing for 2013 (New Jersey has municipal returns only; Virginia 2013
needs the state's historical database).

Harvard 2012 pass (same day): `split_heda.py ST 2012 heda` for every 2012 contest still missing. 2012 now stands
at Senate 26 of 33, governor 10 of 12, U.S. House 39 of 50, state Senate 25 of 43, state House 23 of 43. The 2012
files name columns differently (vtd, precinct_name, ed, town); the reader maps them. Dropped: Connecticut (towns),
Maryland (17–19% short), Kansas U.S. House, Maine Senate (King, an independent, has no column), NE and NM U.S.
House, SC legislature, NC House.

Per-district columns pass (2026-12-08, later): every Harvard-sourced or missing 2012/2014 contest rebuilt with the
reader above. 2012: state Senate 25 → 26 of 43, state House 23 → 25 (GA and NC now match to the vote; SC Senate and
ME House added). 2014: U.S. House 37 → 38 of 50, state Senate 27 → 30 of 42, state House 27 → 35 of 45 (new: AL
both chambers, GA House, IA House match, ME both, NC both and U.S. House to the vote, NH House, NV House, SC House,
SD both, WV House). 37 states now have a legislative chamber for 2012 or 2014. Still dropped: SC House 2012
(3% short), AL and VA U.S. House 2014, NV Senate 2014, VT legislature 2014, and the Maryland, Connecticut and
North Dakota files as before.

Not done yet: Massachusetts 2012 legislature (the OpenElections file triple-counts and codes districts by
abbreviation); per-county OpenElections states (KY, CT, CA); the other MGGG files (MD, MA, NC, PA, NH, ME, LA 2015),
which would replace estimated president figures with ones on real 2012 lines; Louisiana 2014/2015 (primary and
runoff); Virginia 2013; filling Texas's unopposed districts. Licence: Dave's Redistricting forbids sale, so the
35-state president layer cannot go into paid work as it stands.


## Gap pass: by-district and down-ballot rows from precinct returns (2026-12-08)

The Harvard Election Data Archive precinct files (downloaded for the precinct map, `data-entry/precincts/raw/heda/`)
name each precinct's county and congressional district. Two builders now use that.

Run order:
1. `python3 scripts/project2012/build-precinct-county-pieces.py --write` → `statewide_by_cd_2012_2015/precinct_pieces.csv`
   (contest × county × district) and `precinct_county_totals.csv` (contest × county). Needs the raw archive files.
2. `python3 scripts/project2012/convert-statewide-state-files.py` → `data-entry/statewide/raw/state_files/` for
   Missouri 2012/2014 and Kansas 2014 (from the OpenElections precinct files; gitignored like the rest of `raw/`).
3. `python3 scripts/project2012/build-statewide-by-cd.py --report | --write`, `node data-entry/build.js`.
4. `python3 scripts/project2012/build-statewide-2012-2015.py --write`, then `build-statewide-districts-2012-2015.py --write`.
5. The WAR chain of Phase 8 ("Run order after a change").

Senate and governor by congressional district:
- 16 of the 23 county-estimated races now split a divided county by the contest's own precinct vote (method
  `counties + precinct votes`): 2012 Senate MD, MS; 2014 Senate AL, GA, IL, NC, RI, SC, the HI special and the SC
  special (by the regular race's split); 2014 governor GA, HI, MD, RI, SC, TN.
- A county keeps the presidential split when under 90% of its precinct vote names a district (`KNOWN_MIN`) or a
  piece's size is more than 5 points from the fitted presidential piece (`SIZE_GAP_MAX`; without it Alabama's and
  Connecticut's files put precincts in the wrong district).
- Measured on 339 published districts: two-party margin mean 0.19, median 0.00, 90th percentile 0.57, against
  0.69 / 0.33 / 1.90 for the presidential split on the same districts.
- 2026-12-08, later: a precinct row that names several districts is divided between them by its U.S. House vote in
  each (the file's per-district House columns) instead of equally. Same 16 races; error on 341 published districts
  mean 0.15, median 0.00, 90th percentile 0.40 (presidential split 0.68 / 0.33 / 1.88). 65 Senate/governor rows move
  (mean 0.5; largest NC-04 and NC-13 Senate 2014, 4.6 and 4.3) and 391 down-ballot rows (mean 0.3; largest Ohio 2014
  attorney general in OH-03, 3.3). House WAR: 31 rows over 0.1, 3 over a point (Holding 2.4, Price 1.6, Butterfield 1.4).
- Still top of ticket: NE and OK 2014 (the files leave the district blank on many rows), OR 2014 (not in the archive).
- Published rows are unchanged. 116 rows moved (mean 0.9, largest IL-03 Senate 2014, 4.5). House WAR 2014: 26 rows
  move over a point (changelog entry of the day). TPL does not move.

Down-ballot statewide offices:
- New county source `heda` (archive precinct returns summed by county, same count test): 27 ok, 5 check. Alabama
  2014 (4), Connecticut attorney general, Delaware (4), Idaho (4), Nevada controller, Rhode Island (3), Vermont
  2012 (2), West Virginia 2012 (5) and others the earlier sources had as "check".
- Missouri 2012 (4) and 2014 auditor, Kansas 2014 (4): the OpenElections precinct files equal the canvass once
  read properly (Kansas holds two transcriptions; St. Louis County and City share a name the county map drops).
- Canvass only now: 26 (was 59). With a count: AL agriculture 2014 and three uncontested AL races, AL PSC president
  2012, CO regent 2012, CT comptroller / secretary / treasurer 2014 (archive leaves out fusion lines), ID controller
  (unopposed), MD attorney general and comptroller 2014 (archive has no early or absentee vote), NY comptroller 2014,
  RI treasurer 2014 (no Republican), SD PUC 2012, four Utah races. Seven Oklahoma races had no vote.
- District rows: 1,909 (was 1,787). 73 races use the precinct split, 92 the presidential split, 42 are one-district.
  729 existing rows moved, mean 1.1; the largest are Cook County districts (IL-03 attorney general 12.4), where the
  down-ballot vote does not follow the presidential one.

Checked and still missing: Columbia, Ouachita and Union counties, Arkansas, 2012 U.S. House (absent from the archive
too); Alaska by borough; governor fundraising (FollowTheMoney). (Arkansas and Alaska: filled in Gap pass 2 below.)

## Gap pass 2: state canvasses, Alaska boroughs, precinct-layer districts (2026-12-17)

Run order (after the Gap pass's steps 1–2):
1. `python3 scripts/project2012/convert-statewide-official-2012-2015.py` → `raw/state_files/` from the states' own
   reports in `raw/state_sources/` (gitignored; URLs in the script's docstring). Every office is checked against the
   researched canvass (each candidate within 0.1%) before it is written.
2. `python3 scripts/project2012/build-precinct-layer-pieces.py` → `statewide_by_cd_2012_2015/precinct_layer_pieces.csv`.
3. `python3 scripts/project2012/build-alaska-boroughs.py --write` (2008 president, 2012, 2014), then the four
   `scripts/generate-county-{pres,house,senate,governor}-data.py`.
4. The Gap pass's steps 3–5 (by-district, down-ballot, WAR chain).

Down-ballot statewide offices:
- State canvasses, all equal to the certified count: Maryland 2014 (2), Utah 2012 (3) and 2014 (1), Idaho 2014
  controller, Colorado 2012 regent, Connecticut 2014 (4, by town, fusion lines merged), South Dakota 2012 PUC (2),
  Alabama 2012 PSC president and 2014 (8, the certified canvass scan; rows the text layer garbles are transcribed in
  `AL14_FIX`), Massachusetts 2014 Secretary of the Commonwealth (by town), Mississippi 2015 treasurer, agriculture
  and insurance (the Dec 4 2015 recapitulation, with the cells the Feb 14 2016 Amended Official Tabulation changed:
  Hinds, Simpson, Harrison, Holmes, Jefferson, Lee).
- Builder fixes: OpenElections files that repeat a county 2–4 times are divided per county against the certified
  top-of-ticket turnout (Alabama 2014); "Times Blank/Over Voted", "Uncertified" and "BVS Subtotal" rows are not
  candidates (Washington, New York); Rhode Island town rows are mapped to counties; county aliases also apply to state
  files (Shannon → Oglala Lakota, St Clair).
- Found by the repeat guard: the OpenElections Texas 2014 county file has El Paso's and Ellis's labels swapped (its
  "EL PASO" governor rows are Ellis County's certified count); `FILE_COUNTY_SWAP` swaps them back. Before this, the
  site's five Texas 2014 down-ballot races put El Paso at about R+50 and TX-16 at about R+53 (now D+20 or so).
  Delaware lieutenant governor 2012 also lost an inflated Sussex row (238k votes; the archive's 99k is right).
- Oklahoma's seven "no county" races were never on the November ballot (unopposed, or settled in the primary); they
  stay canvass-only by design.
- Still "check": North Dakota PSC 2012 (Walsh: the file's top-of-ticket count there is off, so the county is left out).

Senate and governor by congressional district: Nebraska, Oklahoma and Oregon 2014 (the last seven top-of-ticket
races) now split divided counties by the OpenElections returns on the site's precinct layer. A split precinct is
divided by its House vote, otherwise by its House label, otherwise by location (anchor point in the 2012 district);
Nebraska uses location throughout because the layer labels put all of Sarpy County in the 2nd district. Layer pieces
are gated against the county's certified House split, not the presidential one.

House by county: Arkansas 2012 Columbia, Ouachita and Union counties from the Secretary of State's "Voices" 2012
report (p. 24); AR-04 2012 now reconciles exactly.

Alaska 2012 (president, U.S. House) and 2014 (Senate, governor, U.S. House) by borough, the 2016+ method: precincts
placed by name on the 2024 precinct list (district consensus for ambiguous names; Anchorage districts and a dozen
rural places by hand), district absentee/early/question ballots split by each borough's precinct share for the same
office. About 30% of each race's vote is apportioned that way, so small boroughs in mixed districts can sit several
points off (Petersburg 12 points between precinct-only and apportioned figures). Statewide sums equal the certified
counts. Klukwan is placed in Hoonah-Angoon (the 2024 list files it under Haines).

Alaska 2008 president by borough, added 2026-12-18 for the county presidential file only (2008 is tracked for
president alone): same script and method, from the Harvard archive's AK_2008.tab (Dataverse file 2456565, tab
export; the "original" download is a Stata file). The archive's sums equal the certified count (Obama 123,594,
McCain 193,841, 326,197 cast). 2002-plan names the 2024 list lacks are placed in `PLACED_YEAR[2008]` (Fairview there
is Fairview Loop in Mat-Su, not Anchorage's); 36% of the vote is apportioned from district rows. The rural Native
boroughs read much more Republican than in 2012 (Bethel R+8 vs D+44); precinct-only margins show the same, so it
is the returns (the Palin ticket), not the apportionment.

## Fix: one-party races by district (2026-12-18)

`estimate()` in scripts/project2012/build-statewide-by-cd.py split a divided county's total by its total share and the candidate's vote by that party's share. In a race with one major party on the ballot those two splits disagree: the other party's voters skip the race, so a district's estimated total could fall below the candidate's votes. The by-CD builder then raised the total to the candidate's vote (0 write-ins shown), and the down-ballot builder printed shares over 100% (NC attorney general 2012, NC-12 140%). The same race also failed the precinct size test (Jefferson County, AL Senate 2014: AL-07 cast 21% of the county's Senate vote but 45% of its presidential vote), so the race fell back to the presidential split.

Now `lone_party()` marks such a race. Its size test compares the running party's own split with that party's presidential split, and the other votes are split apart from the candidate's (total = candidate + others). Rows that moved: AL Senate 2014 in house_statewide_results.csv (AL-07 total 96,014 → 62,896; the seven totals now add to the certified 818,090), and nine down-ballot races in statewide_district_results.csv (AL PSC 1 and 2, AL and SC treasurer 2014, AZ mine inspector and treasurer 2014, ID controller 2014, MS insurance 2015, NC attorney general 2012). No model input moved: WAR's district baseline leaves out uncontested statewide races. Rerun both builders, then `node data-entry/build.js`.
