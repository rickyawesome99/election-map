import { RDH_ANALYSIS_CREDIT, RDH_MAP_CREDIT } from "@/lib/precinctCredit";

// Every external source behind the data on this site — the Sources tab of Internal Methodology
// (/analysis/internal-methodology/sources) and, in plain language, the public /sources page. A new
// group also wants a one-line description in components/methodology-public/SourcesPublic.tsx (PLAIN).
//
// RULE: when a dataset is added, re-sourced or patched from somewhere new, add or amend the entry
// here in the same change. `where` names the file or script the source lands in, so a number on
// the site can be traced back to who published it. A dataset whose origin was never written down
// belongs in UNRECORDED_PROVENANCE, not in a guessed entry.

export type SourceKind = "official" | "academic" | "project" | "wiki" | "news" | "service";

export const SOURCE_KIND_LABEL: Record<SourceKind, string> = {
  official: "Official government",
  academic: "Academic archive",
  project: "Data project",
  wiki: "Wikimedia",
  news: "News / commercial",
  service: "Live service",
};

export interface SourceUse {
  data: string;   // the data point(s) taken from this source
  where: string;  // file or script it lands in
}

export interface Source {
  name: string;
  publisher?: string;
  url?: string;
  kind: SourceKind;
  uses: SourceUse[];
  note?: string; // coverage limits, access method, caveats worth knowing before re-pulling
  citation?: string; // the credit line the publisher asks for, or the dataset's own citation (shown on /sources)
  analysisCitation?: string; // where the publisher asks for different wording on an analysis than on a map
}

export interface SourceGroup {
  id: string;
  kicker: string;
  title: string;
  lede: string;
  sources: Source[];
}

export const SOURCE_GROUPS: SourceGroup[] = [
  {
    id: "results",
    kicker: "President · Senate · Governor · House",
    title: "Statewide and district results",
    lede: "The past-results spreadsheets behind every race page, the TPL models and WAR. They were entered by hand and then audited row by row against certified results; the audit trail is data-entry/AUDIT_LOG.md.",
    sources: [
      {
        name: "Wikipedia election articles", publisher: "Wikimedia Foundation", url: "https://en.wikipedia.org/wiki/2024_United_States_Senate_elections", kind: "wiki",
        uses: [
          { data: "Certified results used to audit every President, Senate, Governor and House row 2012–2025 (about 340 rows corrected; 250 state-year House pages diffed by script)", where: "data-entry/{president,senate,governor,house}_past_results.csv · house_del_history.csv · AUDIT_LOG.md" },
          { data: "Per-race article URL kept beside each Senate row", where: "senate_past_results.csv → wikipedia_url" },
          { data: "Rows added for 2012–2015: president 2012 (the 51 state rows equal the certified file), governors 2012–2015 including the Wisconsin recall, the 2013 Senate specials; national totals for the popular-vote tables", where: "scripts/project2012/merge-statewide-totals.py · data-entry/pres_2012_state_results_wikipedia.json · data/popVoteData.ts" },
          { data: "2026 nominees for all 506 races, read from each race article's raw wikitext after the primaries", where: "data-entry/{senate,governor,house}_seats.csv" },
        ],
        note: "Conventions fixed by the audit: Louisiana and Georgia rows hold the decisive (runoff) round, Alaska and Maine the final ranked-choice round, New York and Connecticut fusion candidates their all-lines total, and total_votes is the percentage denominator (sum of candidate votes), not ballots cast.",
      },
      {
        name: "MIT Election Data and Science Lab — U.S. House 1976–2024", publisher: "Harvard Dataverse", url: "https://doi.org/10.7910/DVN/IG0UN2", kind: "academic",
        uses: [{ data: "House results for 2012 and 2014, all 870 district-years (386 names moved to the spelling the site already uses; 37 incumbent flags corrected)", where: "data-entry/house_past_results_pre2016/ · scripts/project2012/merge-statewide-totals.py → house_past_results.csv" }],
        note: "Louisiana rows are replaced by the deciding round (runoffs in LA-03 2012, LA-05 and LA-06 2014). Three reference rows were corrected against state returns: IN-03 2014, CT-02 2012, MS-03 2012.",
      },
      {
        name: "Alaska Division of Elections", url: "https://www.elections.alaska.gov/election-results/", kind: "official",
        uses: [{ data: "Ranked-choice final-round results (2022 onward), rebuilt from the Cast Vote Record", where: "data-entry/README-ak-cvr-reconstructions.md" }],
      },
    ],
  },
  {
    id: "county",
    kicker: "President 2008–2024 · Senate 2012–2024 · Governor 2012–2025 · House 2012–2024",
    title: "County-level results",
    lede: "Built source by source in a fixed order — a ready-made county file, then Wikipedia's by-county tables, then precinct returns summed to counties, then the state's own canvass — with every state's county sum cross-checked against the statewide row.",
    sources: [
      {
        name: "Wikipedia “By county” tables", publisher: "Wikimedia Foundation", url: "https://en.wikipedia.org/wiki/2022_Texas_gubernatorial_election", kind: "wiki",
        uses: [
          { data: "Senate by county, 2016–2024 including specials", where: "scripts/scrape-county-senate-*.py → county_senate_results_*.csv" },
          { data: "Governor by county, 2016–2025", where: "scripts/scrape-county-governor-*.py → county_governor_results_*.csv" },
          { data: "House by county, 2024, for states OpenElections does not cover; single-county patches (AR 2022)", where: "scripts/scrape-county-house-2024.py" },
        ],
      },
      {
        name: "OpenElections", url: "https://github.com/openelections", kind: "project",
        uses: [
          { data: "Governor by county, 2016 and 2018", where: "scripts/fetch-openelections-governor-*.py" },
          { data: "House by county, 2022 (SD, TN, WV, WY) and 2024; New York House 2018", where: "scripts/fetch-openelections-house-*.py · fill-county-house-2018-ny-openelections.py" },
          { data: "Tennessee 2022 precinct returns", where: "data-entry/medsl/tn22_openelections_precinct.csv" },
          { data: "House by county, 2012 and 2014 (county files, and precinct files summed where a state has no county file); Missouri 2012 Senate and governor, with the Kansas City election board added to Jackson County", where: "scripts/project2012/build-house-county-2012-2014.py · build-county-senate-governor.py" },
          { data: "County returns for the other statewide offices, 2012–2015 (139 of the 225 races with county rows); Nebraska, Oklahoma and Oregon 2014 precinct returns on the site's precinct layer, for how a county divided between congressional districts split its Senate and governor vote", where: "scripts/project2012/build-statewide-2012-2015.py → data-entry/statewide/statewide_county_results.csv · build-precinct-layer-pieces.py → build-statewide-by-cd.py" },
        ],
        note: "Coverage has to be re-surveyed every cycle; a state's 2024 folder says nothing about its 2022 one.",
      },
      {
        name: "Algara & Amlani — county returns 1872–2020", publisher: "Harvard Dataverse", url: "https://doi.org/10.7910/DVN/DGUMFI", kind: "academic",
        uses: [{ data: "Senate and governor by county, 2012–2015 (Democratic, Republican and total votes; “other” is the remainder)", where: "data-entry/county_sg_2012_2015/ · scripts/project2012/build-county-senate-governor.py → county_{senate,governor}_results_201*.csv" }],
        note: "Not used where it is wrong or silent: Maine 2012 Senate, Kansas 2014 Senate and the 2012 Wisconsin recall come from Wikipedia county tables, Missouri 2012 from OpenElections. Two county rows corrected after a turnout cross-check (Oklahoma 2014 Senate, Beaver and Beckham swapped; Iowa 2014 governor, Union County). No Alaska.",
        citation: "Algara, Carlos; Amlani, Sharif, 2021, “Replication Data for: Partisanship & Nationalization in American Elections: Evidence from Presidential, Senatorial, & Gubernatorial Elections in the U.S. Counties, 1872–2020”, Harvard Dataverse, doi:10.7910/DVN/DGUMFI.",
      },
      {
        name: "State election offices — 2012 and 2014 canvasses", kind: "official",
        uses: [
          { data: "House by county from the state's own canvass: Louisiana, North Carolina, Virginia, Maryland, Iowa; by town for Massachusetts, Connecticut, Maine 2014 and New Hampshire 2014; single states and districts gathered by hand (AL, UT, WV 2012, NY 2012, SD 2012, AR, IN-03 2014, WA-01 and WA-04 2012)", where: "scripts/project2012/convert-house-county-sources.py → data-entry/house_county_2012_2014/" },
          { data: "North Carolina State Board of Elections 2012 results file, for the state's ten Council of State offices by county", where: "data-entry/statewide/raw/state_files/ · scripts/project2012/build-statewide-2012-2015.py" },
          { data: "Down-ballot statewide offices by county from the states' certified reports: Maryland State Board 2014 (attorney general, comptroller), Utah Lieutenant Governor's canvass 2012 and 2014, Idaho canvass 2014 (controller), Colorado 2012 (CU regent), Connecticut 2014 by town (four offices, fusion lines merged), South Dakota Secretary of State 2012 (PUC), Alabama Secretary of State 2012 (PSC president) and the 2014 certified canvass (eight offices), Massachusetts electionstats 2014 by town (Secretary of the Commonwealth). Each office's county sums equal the certified count", where: "data-entry/statewide/raw/state_sources/ · scripts/project2012/convert-statewide-official-2012-2015.py → raw/state_files/" },
          { data: "Arkansas Secretary of State, “Voices” 2012 report p. 24: AR-04 2012 House in Columbia, Ouachita and Union counties, which the state's results system leaves out", where: "data-entry/house_county_2012_2014/ar_2012.csv" },
        ],
        note: "Alaska 2012 and 2014 are built from precinct returns (see the Alaska Division of Elections entry).",
      },
      {
        name: "MIT Election Data and Science Lab — precinct-level returns", publisher: "Harvard Dataverse", url: "https://dataverse.harvard.edu/dataverse/medsl_election_returns", kind: "academic",
        uses: [
          { data: "House by county, 2016–2024, summed from precinct rows (2022 file: doi:10.7910/DVN/EOKNGW)", where: "scripts/fill-county-house-*-medsl.py · data-entry/medsl/house_*_precinct.*" },
          { data: "Senate by county, 2016–2022 including specials; New York 2024 fusion totals", where: "scripts/fill-county-senate-*-medsl.py · fill-ny-senate-2024-fusion.py" },
          { data: "County presidential returns 2000–2016", where: "data-entry/medsl/president_2000-2016_county.csv" },
        ],
        note: "Known holes: Alaska's county_fips is a state-house district, not a borough; Louisiana's file excludes early voting; Indiana 2022 has 38 of 92 counties.",
      },
      {
        name: "Indiana Secretary of State — election night reporting archive", url: "https://enr.indianavoters.in.gov/", kind: "official",
        uses: [{ data: "Indiana House by county, 2016–2024 (certified)", where: "scripts/fetch-in-sos-house-*.py" }],
        note: "A client-rendered app; past generals live at /archive/{year}General/ and the data is in its JSON files.",
      },
      {
        name: "Alaska Division of Elections — precinct results and Cast Vote Records", url: "https://www.elections.alaska.gov/election-results/", kind: "official",
        uses: [
          { data: "Every Alaska borough and census-area figure, 2016–2024: precincts assigned to boroughs, and ranked-choice rounds re-tabulated from the CVR for 2022 onward", where: "data-entry/README-ak-cvr-reconstructions.md" },
          { data: "Alaska boroughs for 2008 (president) and 2012 (president, U.S. House; both precinct returns via the Harvard Election Data Archive) and 2014 (Senate, governor, U.S. House; OpenElections precinct file): precincts placed by name on the 2024 precinct list, district absentee, early and question ballots split by each borough's precinct share, as for 2016–2024", where: "scripts/project2012/build-alaska-boroughs.py → data-entry/alaska_boroughs_2008_2014.csv" },
          { data: "Final-round precinct results for every 2022 and 2024 ranked-choice contest (Senate, U.S. House, legislature), from the CVR exports (22GENR/rcv/CVR_Export.zip, 24GENR/CVR_Export_20241130154411.zip); the 2024 export predates certification and is scaled to the certified turnout", where: "scripts/precincts/build_alaska_rcv.py → public/precincts/results/AK/{2022,2024}.json" },
          { data: "The site's 2022 Senate row and borough rows and the 19 multi-round legislative races of 2022 and 2024, set to their final rounds (Senate from the official RCV report, 22GENR/US SEN.txt)", where: "scripts/precincts/correct_site_alaska_rcv.py (removed 2026-12-23, in git history)" },
        ],
        note: "Alaska reports by precinct and state house district only; no source publishes a by-borough table.",
      },
      {
        name: "Maine Secretary of State — 2018 Cast Vote Records", url: "https://www.maine.gov/sos/elections-voting/election-results-data", kind: "official",
        uses: [{ data: "ME-02 2018 final ranked-choice round by county", where: "scripts/me_cd2_2018_rcv.py" }],
      },
      {
        name: "OpenElections — Georgia January 5, 2021 runoff, precinct file", url: "https://github.com/openelections/openelections-data-ga/blob/master/2021/20210105__ga__runoff.csv", kind: "project",
        uses: [{ data: "Georgia's 2020 special Senate runoff (Warnock–Loeffler) by county, 155 of 159 counties; the other four keep Wikipedia's rows", where: "scripts/patch-county-senate-2020-special-ga.py (removed 2026-12-23, in git history) → data-entry/county_senate_special_results_2020.csv" }],
        note: "Replaced Wikipedia's by-county table, which was wrong in 43 counties. The patched file sums to the certified statewide count.",
      },
      {
        name: "Georgia and Mississippi Secretaries of State — December 1, 2026 runoffs", url: "https://results.sos.ga.gov/cdn/results/Georgia/export-12012026GeneralElectionRunoff.json", kind: "official",
        uses: [{ data: "Georgia House District 151 by county; Mississippi House Districts 70 and 77 (special) by county, read from the counties' signed recapitulation sheets", where: "data-entry/results_2026_state_leg_runoffs.csv · scripts/results_2026/build.py" }],
      },
      {
        name: "Louisiana Secretary of State — official parish results", url: "https://voterportal.sos.la.gov/graphical", kind: "official",
        uses: [
          { data: "2024 House by parish (replaces MEDSL, which omits early voting)", where: "data-entry/la_2024_official_results.xlsx · scripts/patch-county-house-2024-la-official.py (removed 2026-12-23, in git history)" },
          { data: "Runoff results by parish: Senate 2016, House 2016 and 2020, Governor 2019 and 2023 (supplied by hand)", where: "scripts/patch-county-*-la.py" },
          { data: "House November all-party primaries 2012–2024: every Democratic and every Republican candidate's votes by district", where: "data-entry/la-sos-results/ · scripts/build-la-house-november-party-vote.py → data/laHouseNovemberPartyVote.ts" },
          { data: "First rounds of the races decided in a runoff, every candidate by parish: Senate 2014 and 2016, governor 2015 and 2019, House LA-03 2012, LA-05 and LA-06 2014, LA-03 and LA-04 2016, LA-05 2020, LA-05 and LA-06 2026", where: "data-entry/la-sos-results/ · scripts/build-first-round-results.py → data/firstRoundResults.json" },
          { data: "December 12, 2026 House runoffs (LA-05, LA-06) by parish, unofficial when read 2026-12-13", where: "data-entry/results_2026_runoffs.csv, data-entry/results_2026_state_leg_runoffs.csv" },
          { data: "Legislature 2019 and 2023: the November runoff's two finalists and their votes, 49 seats", where: "data-entry/la-sos-results/20191116.xlsx, 20231118.xlsx · scripts/patch-louisiana-leg-runoffs.py (removed 2026-12-23, in git history)" },
        ],
        note: "The portal is a JavaScript app with no fetchable data; these figures were exported or transcribed by hand. The 2012, 2014 and 2015 workbooks also supply the parish returns of six statewide offices and the 2015 legislative elections.",
      },
      {
        name: "Illinois State Board of Elections", url: "https://www.elections.il.gov/", kind: "official",
        uses: [{ data: "Cook and DuPage County, 2022 House (IL-03/04/06/07), supplied by hand", where: "scripts/patch-county-house-2022-il-cook-dupage.py (removed 2026-12-23, in git history)" }],
      },
      {
        name: "CNN 2016 election results", url: "https://www.cnn.com/election/2016/results/states/south-carolina/senate", kind: "news",
        uses: [{ data: "South Carolina 2016 Senate by county (transcribed)", where: "scripts/patch-county-senate-2016-sc.py (removed 2026-12-23, in git history)" }],
      },
      {
        name: "Hand-supplied official county tables", kind: "official",
        uses: [{ data: "One-off gaps no public file covered: TX-08 2016, Missouri and North Carolina Governor 2020, Florida and Idaho counties in 2022, OH-14 Trumbull County 2024 (an election-night figure)", where: "scripts/patch-county-*.py — each script's docstring records what was supplied" }],
      },
    ],
  },
  {
    id: "by-district",
    kicker: "Statewide races cut by congressional district",
    title: "Presidential and statewide results by congressional district",
    lede: "What District TPL, the boundary shift and the House pages' “recent statewide results” read. Every figure is a share of the full total vote.",
    sources: [
      {
        name: "electindex", url: "https://electindex.com/", kind: "project",
        uses: [{ data: "2016, 2020 and 2024 presidential votes re-aggregated onto the 2026 congressional lines", where: "data-entry/electindex_historical.csv · house_pres_2026_dist.csv → lib/districtPresidentialData.ts" }],
        note: "The file's own margin columns are two-party and are ignored; margins are recomputed from the vote columns. Missouri's rows are not electindex's: its 2025 map was struck down, so they carry the 2022 lines (2020 from The Downballot, 2024 from house_statewide_results.csv, 2016 from the Dave's Redistricting overlay).",
      },
      {
        name: "The Downballot (formerly Daily Kos Elections)", url: "https://www.the-downballot.com/p/data", kind: "project",
        uses: [
          { data: "2020 president on the 2022 lines, all 435 districts; 2008–2016 president on Pennsylvania's 2018 lines", where: "data-entry/downballot/*.csv → pres_by_boundary_vintage.csv" },
          { data: "First stop for Senate and Governor results by congressional district", where: "data-entry/house_statewide_results.csv" },
          { data: "2012 president on the 2012–2014 lines, all 435 districts; Senate and governor by district 2012–2014 (126 of 175 race-states are published figures; 23 are built from counties and marked as estimates)", where: "data-entry/pres_by_cd_downballot/pres_by_cd_2012_lines.csv · statewide_by_cd_2012_2015/published.csv · scripts/project2012/build-statewide-by-cd.py" },
        ],
      },
      {
        name: "MIT Election Data and Science Lab — precinct returns", publisher: "Harvard Dataverse", url: "https://dataverse.harvard.edu/dataverse/medsl_election_returns", kind: "academic",
        uses: [
          { data: "2024 president on the 2022 maps of AL, GA, LA, NC and NY (precincts joined to their 2022 House district)", where: "scripts/build-pres-on-old-lines-from-precincts.py → pres_on_old_lines_precinct.csv" },
          { data: "Senate and Governor by district where no published cut exists: Senate 2022, Oklahoma special 2022, MI and PA Senate 2024, MI / NH / TN Governor 2022", where: "scripts/fill-house-statewide-*.py" },
        ],
      },
      {
        name: "North Carolina State Board of Elections — precinct results", url: "https://www.ncsbe.gov/results-data/election-results", kind: "official",
        uses: [{ data: "2020 president on North Carolina's 2018 map; 2024 president on its 2022 map", where: "pres_on_old_lines_precinct.csv" }],
      },
      {
        name: "U.S. Census Bureau — 113th Congress county relationship file", url: "https://www.census.gov/geographies/reference-files/time-series/geo/relationship-files.html", kind: "official",
        uses: [{ data: "Which counties lie in each 2012–2014 district: the check that every House county row belongs to its district, and the frame for splitting a divided county's 2012 presidential vote", where: "scripts/project2012/build-house-county-2012-2014.py · build-pres-2012-county-pieces.py" }],
      },
      {
        name: "California Secretary of State — Statement of Vote", url: "https://www.sos.ca.gov/elections/prior-elections/statewide-election-results", kind: "official",
        uses: [{ data: "U.S. Senate by congressional district (“Counties by Congressional District” supplement)", where: "house_statewide_results.csv" }],
      },
      {
        name: "Connecticut Secretary of the State — Statement of Vote", url: "https://portal.ct.gov/sots", kind: "official",
        uses: [{ data: "2022 Senate and Governor by district, from town-level returns", where: "house_statewide_results.csv" }],
      },
      {
        name: "U.S. Census Bureau — congressional district relationship files", url: "https://www.census.gov/geographies/reference-files/time-series/geo/relationship-files.html", kind: "official",
        uses: [{ data: "Which counties sit in which district on each map (tab20_cd118…); the check that caught four states drawn on the wrong map", where: "county-to-district audits" }],
      },
      {
        name: "U.S. Census Bureau — block files by congressional district", url: "https://www.census.gov/geographies/reference-files/time-series/geo/block-assignment-files.html", kind: "official",
        uses: [{ data: "Every 2020 block's district on the 2018, 2022 and 2024 lines (2020 Block Assignment Files; 118th and 119th Congress block equivalency files), used to place precincts in districts for the other statewide offices (attorney general, treasurer and the rest)", where: "scripts/statewide/build_cd_shares.py → data-entry/statewide/statewide_district_results.csv" }],
        note: "The 2018 file also serves 2016 everywhere but Pennsylvania and 2020 everywhere but North Carolina; those two use the U.S. House contest each precinct voted in.",
      },
      {
        name: "State block files for the 2026 lines", url: "https://data.capitol.texas.gov/dataset/planc2333", kind: "official",
        uses: [{ data: "Texas (Legislative Council, PLANC2333), Florida (Office of Economic and Demographic Research, EOGPCRP2026) and California (Statewide Database, AB 604) blocks by 2026 district", where: "scripts/statewide/build_cd_shares.py" }],
        note: "Alabama and Ohio have no block file on disk; their blocks are placed with the site's own drawn 2026 map, which misplaces under 0.1% of people where it was measured.",
      },
      {
        name: "Texas Legislative Council — Red-206 election reports", url: "https://data.capitol.texas.gov/dataset/planc2193", kind: "official",
        uses: [{ data: "The state's own count of every 2022 and 2024 statewide office by congressional district (PLANC2193)", where: "scripts/statewide/texas_tlc.py · data-entry/statewide/raw/tlc/" }],
      },
      {
        name: "MIT Election Data and Science Lab — precinct returns, state offices", publisher: "Harvard Dataverse", url: "https://dataverse.harvard.edu/dataverse/medsl_election_returns", kind: "academic",
        uses: [{ data: "Precinct votes for the other statewide offices, 2016–2024, used to split a county that sits in more than one district; 2026 comes from the official state precinct files", where: "scripts/statewide/extract_medsl_precinct.py · extract_2026_precinct.py → build_district_results.py" },
          { data: "2026 governor and Senate by congressional district, built the same way from the 2026 county results and precinct files (no published cut exists yet)", where: "scripts/statewide/build_gov_senate_2026.py → data-entry/statewide/gov_senate_district_results_2026.csv" }],
        note: "Whole counties are exact. Checked against published Senate and governor results by district, a divided-county split is off by 0.14 points on average with the office's precinct votes and 0.57 without them.",
      },
    ],
  },
  {
    id: "state-leg",
    kicker: "99 chambers",
    title: "State legislatures",
    lede: "Chamber results 2012–2025 statewide and by district, the 2024 presidential vote inside every legislative district, who holds each seat, and when it is next up.",
    sources: [
      {
        name: "Ballotpedia — State legislative special elections, 2012–2026", publisher: "Ballotpedia", url: "https://ballotpedia.org/State_legislative_special_elections,_2025", kind: "service",
        uses: [
          { data: "Every state legislative special election since November 2012 (1,020): date, vacancy, candidates, parties and votes; 867 with a vote count", where: "scripts/specials/{fetch_bp_index,fetch_bp_pages,parse_bp,build_state_leg}.py → data-entry/specials/state_leg_specials.csv → data/specialElections.json" },
        ],
        note: "Single source, not checked against state canvasses. 153 specials have no vote count there (data-entry/specials/state_leg_gaps.csv), most of them from 2016 and 2012–2015, where the district pages give the winner in prose only.",
      },
      {
        name: "Wikipedia — special election articles for U.S. House and Senate", publisher: "Wikimedia Foundation", url: "https://en.wikipedia.org/wiki/List_of_special_elections_to_the_United_States_House_of_Representatives", kind: "wiki",
        uses: [
          { data: "The 82 U.S. House specials since November 2012 and the Senate specials of Alabama 2017 and California 2022 and 2024: results boxes, and by-county tables for 43 of them", where: "scripts/specials/{house_list,build_house,county_tables,build_master}.py → data-entry/specials/ · Alabama 2017 also in senate_past_results.csv and county_senate_special_results_2017.csv" },
        ],
        note: "New Jersey's 1st district 2014 special is from Ballotpedia, which marks the count unofficial. Alaska 2022 is the final ranked-choice round.",
      },
      {
        name: "Klarner, State Legislative Election Returns 1967–2022", publisher: "Harvard Dataverse", url: "https://doi.org/10.7910/DVN/FJOGJB", kind: "academic",
        uses: [
          { data: "Votes and seats by chamber and by district, 2016–2022 (357 chamber-year rows)", where: "data-entry/state_leg_klarner.csv · scripts/build-state-leg-*-from-klarner.py" },
          { data: "The same for 2012–2015: 183 chamber-years, 11,600 districts with candidates, incumbency and winners", where: "scripts/build-state-leg-{results,candidates}-from-klarner.py --years 2012,2013,2014,2015 · scripts/project2012/build-state-leg-2012-2015.py" },
        ],
        note: "Ends at 2022. Omits Louisiana and Nebraska. Defective for the New Hampshire House 2022 (doubled districts). Nine 2012–2014 districts corrected (data-entry/state_leg_klarner_fixes_2012_2015.json); Vermont and the 2012 South Carolina Senate take seats won from the researched make-up, because the file folds Progressive and fusion winners into the Democrats.",
      },
      {
        name: "MIT Election Data and Science Lab — State Precinct-Level Returns 2024", publisher: "Harvard Dataverse", url: "https://doi.org/10.7910/DVN/DODOBJ", kind: "academic",
        uses: [
          { data: "2024 legislative votes by chamber and district (73 chamber rows; doi:10.7910/DVN/DODOBJ)", where: "scripts/build-state-leg-*-from-medsl.py" },
          { data: "2024 president by legislative district, from “Precinct-Level Returns 2024 by Individual State” (doi:10.7910/DVN/NYTPDU): presidential precinct rows apportioned through the same precinct's legislative race", where: "scripts/crosswalk-state-leg-pres2024.py → lib/stateLegPres2024.ts" },
        ],
      },
      {
        name: "Dave's Redistricting App — VTD election data", url: "https://github.com/dra2020/vtd_data", kind: "project",
        uses: [
          { data: "2024 president by legislative district where the precinct crosswalk cannot reach: off-cycle halves of staggered senates, partly-tagged states, dense urban precincts (area-weighted overlay of 2020 VTDs carrying E_24_PRES)", where: "scripts/dra-overlay-state-leg-pres2024.py" },
          { data: "2012 president on the legislative lines of 2012–2015, 43 states (E_12_PRES, the 2012 vote already carried to 2020 VTDs, overlaid on each map era): the modelled baseline of legislative WAR for those years, and the unopposed-seat estimates of the 2012–2015 chamber margins", where: "scripts/project2012/build-state-leg-pres-2012-by-era.py → data-entry/state-leg-pres-2012-by-era/ · lib/stateLegPres2012ByEra.ts" },
          { data: "2016 president on Missouri's 2022 congressional lines (E_16_PRES overlaid on the Census TIGER 119th-Congress districts; the same overlay's 2020 and 2024 land within 0.07 and 0.04 points of the published figures)", where: "scripts/dra-overlay-cd-pres.py → house_pres_2026_dist.csv" },
        ],
        note: "No 2024 presidential layer for AK, AR, CT, ID, ME, MI, ND, NJ, OK, OR, PA, SD as of August 2026. No 2012 layer for AK, DE, MT, ND, SD, VT, WY; the 2012 “total” is the two-party vote, so those margins are scaled by each state's certified two-party share. Licence: CC BY-SA with a no-sale condition.",
      },
      {
        name: "Daily Kos Elections — statewide results by legislative district", publisher: "The Downballot", url: "https://www.the-downballot.com/p/data", kind: "project",
        uses: [{ data: "President, U.S. Senate, governor and U.S. House by state legislative district, 2012–2015, on the lines then in use. Legislative WAR reads the 2012 presidential vote only: its modelled baseline for 2012–2015 and the check on the 2012 and 2013 precinct sums", where: "data-entry/state-leg-ballot-2012-2015-source/ (the workbook's tabs as downloaded) · scripts/project2012/build-state-leg-ballot-2012-2015.py → the standard's store leg_pres2012_published (data-entry/state-leg-pres-2012-published/), ranked below the sums of 2012's own precincts and above the area overlay, read through lib/stateLegPres2012ByEra.ts" }],
        note: "A contest is used only if its districts add up to the certified statewide result within 3% for both parties. Not in the workbook: Alabama, Maryland and Mississippi 2012 president, and the 2012-election lines of Kentucky, Maine, Montana, Pennsylvania and the Texas House. Against the Dave's Redistricting overlay the median difference is 0.29 points.",
      },
      {
        name: "State election offices — official canvasses", kind: "official",
        uses: [
          { data: "Louisiana SoS 2015, 2019 and 2023 · Mississippi SoS 2023 recapitulation sheet · New Jersey Division of Elections 2023 · New Mexico SoS 2024 state canvass · New York State Board of Elections 2024 canvass · New Hampshire SoS 2022 county canvasses · Vermont SoS 2018 town returns", where: "scripts/build-{state}-{year}-leg-votes.py → data-entry/{state}_{year}_legislature.csv" },
        ],
        note: "Used where Klarner stops, MEDSL has no odd-year volume, or both are wrong for the chamber. Nebraska 2012 and 2014 are OpenElections precinct files with every total found in the state canvass (data-entry/nebraska_2012_2014_legislature.csv).",
      },
      {
        name: "Wikipedia legislative election district tables", publisher: "Wikimedia Foundation", url: "https://en.wikipedia.org/wiki/2024_Nebraska_Legislature_election", kind: "wiki",
        uses: [{ data: "Last resort for chamber-years no file covers, and all of Nebraska (officially nonpartisan — party is the endorsement). 13 rows remain flagged “Wikipedia (unverified)”", where: "scripts/build-state-leg-*-from-wikipedia.py · build-nebraska-leg-votes.py" }],
      },
      {
        name: "King County Elections — final precinct results", url: "https://data.kingcounty.gov/", kind: "official",
        uses: [{ data: "King County, Washington 2024 president by legislative district (dataset uuda-pmuy)", where: "scripts/fill-wa-king-county-pres2024.py (removed 2026-12-23, in git history)" }],
      },
      {
        name: "U.S. Census Bureau — 2020 voting districts (VTDs)", url: "https://www2.census.gov/geo/tiger/TIGER2020PL/", kind: "official",
        uses: [{ data: "Precinct geometry for the spatial join in odd-year states and post-2024 maps (LA, NJ, VA, MS, MI Senate)", where: "scripts/spatial-join-state-leg-pres2024.py" }],
      },
      {
        name: "Louisiana Legislature — 2024 precinct shapefiles", url: "https://redist.legis.la.gov/default_ShapeFiles2020", kind: "official",
        uses: [{ data: "Louisiana precinct geometry for the same join", where: "scripts/spatial-join-state-leg-pres2024.py" }],
      },
      {
        name: "Virginia Department of Elections — precinct GIS", url: "https://www.elections.virginia.gov/casting-a-ballot/redistricting/gis/", kind: "official",
        uses: [{ data: "Current precinct boundaries by locality, for Virginia's president-by-district join", where: "scripts/spatial-join-state-leg-pres2024.py" }],
      },
      {
        name: "Open States", publisher: "Plural Policy", url: "https://openstates.org/", kind: "project",
        uses: [{ data: "Sitting legislator, party and district for all 99 chambers (People API)", where: "data-entry/state-leg-incumbents/ → data/stateLegDistricts.ts" }],
        note: "Needs OPENSTATES_API_KEY. Party overrides (Nebraska) and members the dump omits are kept in data-entry/state-leg-party-overrides/ and state-leg-incumbent-additions/.",
      },
      {
        name: "Ballotpedia · National Conference of State Legislatures", kind: "project",
        uses: [
          { data: "Term lengths, staggering and off-cycle calendars behind each seat's next election", where: "data-entry/state-leg-election-years.mjs" },
          { data: "Seats held before and after each 2012–2015 election, with Wikipedia's yearly summary tables: the 26 chambers where those disagreed with the Klarner winners were settled against Ballotpedia district lists and NCSL composition tables", where: "data-entry/state_leg_composition_2012_2015.csv" },
        ],
        note: "Members are counted by the party they were elected under; the New York Assembly by ballot line.",
      },
      {
        name: "New Hampshire General Court", url: "https://gc.nh.gov/", kind: "official",
        uses: [{ data: "House district structure: 203 districts, 400 seats, base and floterial (RSA 662:5)", where: "scripts/build-nh-house-district-structure.mjs" }],
      },
    ],
  },
  {
    id: "boundaries",
    kicker: "Maps",
    title: "District and county boundaries",
    lede: "Every map is simplified with mapshaper and served as per-state TopoJSON. A historical result is always drawn on the lines it was run on.",
    sources: [
      {
        name: "U.S. Census Bureau — cartographic boundary files", url: "https://www.census.gov/geographies/mapping-files/time-series/geo/cartographic-boundary.html", kind: "official",
        uses: [{ data: "Congressional districts for each map era: 114th (2012 and 2014, identical lines in all 435 districts; cb_2014_us_cd114_500k), 115th (2016), 116th (2018 and 2020), 118th (2022), 119th (2024)", where: "public/congressional-districts-{2012,2016,2018,pre2022,2022,2024}.json" }],
        note: "Census releases lag mid-decade redraws; the 119th files still carry old lines for most states that redrew for 2026.",
      },
      {
        name: "U.S. Census Bureau — cartographic boundary file, states 1:500,000 (2024)", url: "https://www2.census.gov/geo/tiger/GENZ2024/shp/cb_2024_us_state_500k.zip", kind: "official",
        uses: [{ data: "Shoreline every displayed congressional-district map is clipped to, so bays, sounds and the Great Lakes are not drawn as land", where: "data-entry/shoreline/us-land-cb2024-500k.json → scripts/build-display-district-maps.mjs" }],
        note: "Display only: the unclipped 2026 file stays the source for address lookups and the tract-based demographics.",
      },
      {
        name: "U.S. Census Bureau — TIGER/Line and TIGERweb", url: "https://www.census.gov/geographies/mapping-files/time-series/geo/tiger-line-file.html", kind: "official",
        uses: [
          { data: "Current state legislative districts (SLDL / SLDU), both chambers", where: "scripts/build-state-leg-districts.mjs → public/state-leg-districts/" },
          { data: "121 superseded legislative maps, one TIGER vintage per map era", where: "scripts/build-state-leg-districts-historical.mjs → public/state-leg-districts-historical/" },
          { data: "Legislative lines of 2012–2015 that differ from the 2016 file: the plans used in November 2012 in Kentucky, Maine, Montana, Pennsylvania and Alaska, the Texas House and Georgia Senate (TIGER 2013); Georgia House and Florida Senate through 2014 (TIGER 2014); Alabama 2014", where: "scripts/build-state-leg-districts-historical.mjs" },
          { data: "119th Congress districts by API", where: "scripts/update-districts.mjs" },
        ],
      },
      {
        name: "State redistricting bodies and GIS portals", kind: "official",
        uses: [
          { data: "Maps TIGER has stale or wrong: Michigan Senate (“Crane A1”, state ArcGIS open data), New Hampshire House (NH GRANIT), Mississippi 2025 remedial map, North Carolina 2019 remedial maps (HB 1020 / SB 692 shapefiles from ncleg.gov)", where: "data-entry/state-leg-districts-2026-source/ · tiger-state-leg-historical/" },
          { data: "Enacting authority, date and first cycle of each chamber's current map", where: "data/stateLegMapInfo.ts (listed at the end of this page)" },
        ],
      },
      {
        name: "us-atlas", publisher: "Mike Bostock, from Census data", url: "https://github.com/topojson/us-atlas", kind: "project",
        uses: [{ data: "State and county outlines", where: "public/us-counties.json · states-10m.json via jsDelivr" }],
      },
    ],
  },
  {
    id: "precincts",
    kicker: "179,000 precincts",
    title: "Precinct results and boundaries",
    lede: "The /precincts map, the district precinct maps and every figure summed up from precincts. Every year is shown on each state's November 2024 precinct lines; an older year's votes are moved onto them through 2020 Census blocks, by population. 2012–2015 is partial: president 2012 in every state, other offices where a precinct file was readily available.",
    sources: [
      {
        name: "Redistricting Data Hub — 2024 precinct-level results and boundaries", url: "https://redistrictingdatahub.org/", kind: "project",
        uses: [
          { data: "2024 precinct boundaries for 50 states (the anchor layer every year is drawn on), and the 2024 precinct vote columns in the same files", where: "data-entry/precincts/raw/rdh/ → scripts/precincts/build_anchor.py · build_results_2024.py" },
          { data: "Corrections to site figures from the 2024 precinct counts", where: "scripts/precincts/correct_site_from_rdh_2024.py (removed 2026-12-23, in git history)" },
        ],
        note: "Terms and Conditions of Use (redistrictingdatahub.org/terms-and-conditions, last updated 2021-06-24): noncommercial, not for resale, nonpartisan and no gerrymandering; any other use needs the Hub's prior consent; anyone the data is passed to must accept the same terms. Credit is required in fixed wording per use: maps take `citation`, analyses take `analysisCitation`. Free account; files downloaded by hand.",
        citation: RDH_MAP_CREDIT,
        analysisCitation: RDH_ANALYSIS_CREDIT,
      },
      {
        name: "Voting and Election Science Team (VEST) — precinct-level election results", publisher: "Harvard Dataverse", url: "https://dataverse.harvard.edu/dataverse/electionscience", kind: "academic",
        uses: [
          { data: "Precinct shapes with statewide results (president, U.S. Senate, governor), 2016–2021, moved onto the 2024 precincts through 2020 Census blocks", where: "scripts/precincts/fetch_vest_blocks.py → build_results_vest.py" },
          { data: "The shapes MEDSL's and OpenElections' unshaped House and legislative rows are joined to", where: "scripts/precincts/build_results_medsl.py" },
          { data: "County figures checked against the precinct sums", where: "scripts/precincts/correct_site_counties_from_vest.py (removed 2026-12-23, in git history)" },
          { data: "Florida and Kansas 2012 (president; Florida also U.S. Senate) and Virginia's 2015 legislature, the only pre-2016 files it publishes", where: "scripts/precincts/build_results_vest.py 2012 FL KS · 2015 VA" },
        ],
        note: "CC BY 4.0. Datasets: 2012 doi:10.7910/DVN/B3NTZR · 2015 KTXHEW · 2016 doi:10.7910/DVN/NH5S2I · 2017 VNJAB1 · 2018 UBKYRU · 2019 2AJUII · 2020 K7760H · 2021 FDMI5F.",
        citation: "Voting and Election Science Team, Precinct-Level Election Results, 2016–2021, Harvard Dataverse (doi:10.7910/DVN/NH5S2I, VNJAB1, UBKYRU, 2AJUII, K7760H, FDMI5F). Licensed CC BY 4.0.",
      },
      {
        name: "MIT Election Data and Science Lab — U.S. precinct-level returns", publisher: "Harvard Dataverse", url: "https://dataverse.harvard.edu/dataverse/medsl_election_returns", kind: "academic",
        uses: [
          { data: "U.S. House and state-legislative results by precinct, 2016–2022, and every office in 2022 and 2024 where the Hub's files lack it", where: "scripts/precincts/fetch_medsl.py → split_medsl.py → build_results_medsl.py" },
        ],
        note: "CC0. Datasets: 2016 doi:10.7910/DVN/GSZG1O · 2018 ZFXEJU · 2020 OKL2K1 · 2022 OAARCY · 2024 NYTPDU. No odd-year returns.",
        citation: "MIT Election Data and Science Lab, U.S. Precinct-Level Returns, 2016–2024, Harvard Dataverse (doi:10.7910/DVN/GSZG1O, ZFXEJU, OKL2K1, OAARCY, NYTPDU).",
      },
      {
        name: "OpenElections — precinct files", url: "https://openelections.net/", kind: "project",
        uses: [
          { data: "Odd-year and missing contests MEDSL does not carry (Kentucky, Mississippi, New Jersey, Michigan Senate and others)", where: "scripts/precincts/split_openelections.py → build_results_medsl.py" },
          { data: "2012, 2014 and 2015 U.S. Senate, governor, U.S. House and legislature in the states with a statewide precinct file, placed on the 2024 precincts by precinct name (no boundaries of those years exist); president 2012 in Montana, North Dakota, South Dakota and Wyoming", where: "scripts/precincts/split_openelections.py → build_results_medsl.py 2012|2014|2015 · build_results_older.py prune" },
        ],
        note: "Volunteer transcriptions of official returns, on GitHub. No licence published. For 2012–2015 a contest is shown only if its statewide sum is within 3% of the certified two-party vote and at least 40% of its votes were placed on a 2024 precinct or its town by name; the rest is spread within the county and district and marked as an estimate.",
        citation: "Precinct returns from OpenElections (openelections.net).",
      },
      {
        name: "Statewide Database (UC Berkeley)", url: "https://statewidedatabase.org/", kind: "academic",
        uses: [{ data: "California 2012–2022 (even years): Statement of Vote by SR precinct with that election's precinct shapes", where: "scripts/precincts/build_results_swdb.py" }],
        citation: "California results and precinct shapes from the Statewide Database, Berkeley Law, University of California, Berkeley.",
      },
      {
        name: "Dave's Redistricting App — 2012 president on 2020 voting districts", url: "https://github.com/dra2020/vtd_data", kind: "project",
        uses: [{ data: "The 2012 presidential vote by precinct in 35 states: the package's E_12_PRES dataset (two-party votes on 2020 voting districts), scaled to each county's certified Democratic, Republican and other votes and moved onto the 2024 precincts", where: "scripts/precincts/build_results_older.py dra" }],
        note: "CC BY-SA 4.0 with the added term \"you agree not to sell any of this data under any circumstances\". The package credits Ryne Rohla / Decision Desk HQ for the 2012 figures. Every value is an estimate (the votes were already moved once, from 2012 precincts to 2020 voting districts) and is marked so on the map. Before scaling, the median county was 0.1%–1% off the certified two-party vote.",
        citation: "2012 presidential results by voting district from Dave's Redistricting (vtd_data; 2012 data by Ryne Rohla / Decision Desk HQ), CC BY-SA 4.0.",
      },
      {
        name: "Texas Legislative Council — election data by voting district, 2012 and 2014", url: "https://data.capitol.texas.gov/dataset/historical_elections_2010s", kind: "official",
        uses: [{ data: "Texas 2012 and 2014, every office, with the voting-district layer of the same election", where: "data-entry/precincts/raw/tlc/ → scripts/precincts/build_results_older.py tlc" }],
        note: "CC BY. The Council's own compilation; it leaves out races with one major-party candidate, so those House and legislative districts have no precinct votes.",
        citation: "Texas 2012 and 2014 results by voting district from the Texas Legislative Council.",
      },
      {
        name: "MGGG States — precinct shapefiles with election results", publisher: "Metric Geometry and Gerrymandering Group", url: "https://github.com/mggg-states", kind: "academic",
        uses: [{ data: "Delaware, Minnesota and Wisconsin 2012 and 2014: president, U.S. Senate, governor, U.S. House and legislature on the precincts (Wisconsin: wards) of the time", where: "data-entry/precincts/raw/mggg/ → scripts/precincts/build_results_older.py mggg" }],
        note: "Open Database License. Legislature columns are checked against the certified district results: a district with transposed party columns is swapped, one more than 1% off is scaled, and votes from a special election are dropped (noted per state). The Vermont town file was tried and dropped (about 60% of the 2012 Democratic vote).",
        citation: "Delaware, Minnesota and Wisconsin 2012–2014 precinct results from MGGG States (Metric Geometry and Gerrymandering Group), Open Database License.",
      },
      {
        name: "Harvard Election Data Archive — precinct-level election data", publisher: "Harvard Dataverse", url: "https://dataverse.harvard.edu/dataverse/eda", kind: "academic",
        uses: [
          { data: "Alaska, Massachusetts, Vermont (by town) and District of Columbia 2012, placed on the 2024 precincts by name", where: "scripts/precincts/split_heda.py → build_results_medsl.py 2012 AK MA VT DC" },
          { data: "2012 and 2014 contests OpenElections lacks (governor, Senate, U.S. House; legislature where the rows add up to the certified count)", where: "scripts/precincts/split_heda.py ST YEAR heda → build_results_medsl.py YEAR ST --variant heda" },
          { data: "How a county divided between congressional districts split its vote in 16 Senate and governor races and 73 down-ballot races of 2012 and 2014; county results for 32 down-ballot races", where: "scripts/project2012/build-precinct-county-pieces.py → build-statewide-by-cd.py · build-statewide-2012-2015.py · build-statewide-districts-2012-2015.py" },
        ],
        note: "2002–2012: doi:10.7910/DVN/YN4TLR (Ansolabehere, Palmer and Lee), CC BY. 2014: doi:10.7910/DVN/B51MPX, CC0. Democratic, Republican and total votes only; no candidate names, no boundaries. A precinct that lies in several districts has a vote column for each, and is filed under every district it voted in.",
        citation: "Stephen Ansolabehere, Maxwell Palmer and Amanda Lee, Precinct-Level Election Data, 2002–2012, Harvard Election Data Archive (doi:10.7910/DVN/YN4TLR); Precinct-Level Election Data, 2014 (doi:10.7910/DVN/B51MPX).",
      },
      {
        name: "State and county election offices — precinct returns and certified 2026 results", kind: "official",
        uses: [
          { data: "Precinct files no national collection covers: Virginia 2021–2025, New Jersey municipal returns, New York county canvasses, Louisiana, New Mexico, Indiana, New Hampshire, Utah, Vermont, Alaska cast-vote records", where: "scripts/precincts/split_official.py · fetch_*.py · newyork_certified.py → data-entry/precincts/raw/official/" },
          { data: "2026 precinct results, added once a state certifies", where: "scripts/precincts/split_official.py" },
        ],
      },
      {
        name: "Open Data DC — voting precincts", url: "https://opendata.dc.gov/", kind: "official",
        uses: [{ data: "District of Columbia precinct boundaries", where: "data-entry/precincts/raw/official/DC_voting_precincts.geojson" }],
      },
      {
        name: "U.S. Census Bureau — 2020 TIGER/Line blocks and DHC", url: "https://www.census.gov/geographies/mapping-files/time-series/geo/tiger-line-file.html", kind: "official",
        uses: [
          { data: "2020 blocks with population: the crosswalk that moves an older precinct's votes onto the 2024 precincts", where: "scripts/precincts/fetch_vest_blocks.py blocks → raw/crosswalk" },
          { data: "Precinct population, race and ethnicity (block sums), and urban / suburban / rural class", where: "scripts/precincts/build_demographics.py · build_locale.py" },
        ],
      },
    ],
  },
  {
    id: "finance",
    kicker: "Receipts, not spending",
    title: "Campaign finance",
    lede: "Both sides of a race always come from one source, because the modelled quantity is the gap. $0 means a confirmed non-filer; blank means unknown.",
    sources: [
      {
        name: "Federal Election Commission — bulk data", url: "https://www.fec.gov/data/browse-data/?tab=bulk-data", kind: "official",
        uses: [{ data: "House and Senate candidate-committee total receipts per cycle, 2016–2026 (webl / weball “all candidates” files; 2026 is the 2026-09-15 vintage)", where: "data-entry/fundraising_2016_2026.csv → data/fundraisingData.ts" },
          { data: "The same for House 2012 and 2014 and Senate 2012–2014 (weball12, weball14): 1,695 nominees matched to a filer, 143 who never filed entered as $0", where: "scripts/project2012/build-fundraising-2012-2015.py → fundraising_2016_2026.csv" }],
        note: "Matched by name, then by FEC ID. Candidates file under legal names (Hinson as ARENHOLZ, Santos as DEVOLDER-SANTOS), and the bulk files drop some large committees (Kunce, Ivey) that have to be pulled by committee.",
      },
      {
        name: "OpenFEC API", publisher: "Federal Election Commission", url: "https://api.open.fec.gov/developers/", kind: "official",
        uses: [
          { data: "Candidates the bulk files miss, by district-cycle totals and by committee", where: "fundraising_2016_2026.csv" },
          { data: "Mid-September receipts for 2022 and 2024 from report summaries (1,744 nominees)", where: "scripts/fetch-fec-september-snapshot.py → fundraising_sept_snapshot.csv" },
        ],
        note: "Needs FEC_API_KEY; rate-limited.",
      },
      {
        name: "FollowTheMoney", publisher: "National Institute on Money in Politics", url: "https://www.followthemoney.org/", kind: "project",
        uses: [{ data: "Governor total contributions through the 2024 cycle (77 races)", where: "scripts/fetch-governor-fundraising-ftm.py" }],
        note: "Needs FTM_API_KEY. A candidate with zero records is a coverage gap, never $0. Governor rows for 2012–2015 are blank: the service refused every request in December 2026 (free call limit pending review).",
      },
      {
        name: "TransparencyUSA", url: "https://www.transparencyusa.org/", kind: "project",
        uses: [{ data: "Governor total contributions in its covered states, including 2026 cycle-to-date (58 races)", where: "fundraising_2016_2026.csv" }],
        note: "Idaho's figures repeat across cycles and are not used.",
      },
      {
        name: "Massachusetts Office of Campaign and Political Finance", url: "https://www.ocpf.us/", kind: "official",
        uses: [{ data: "Massachusetts Governor 2018 and 2026 (statewide year-to-date reports, two-year window)", where: "fundraising_2016_2026.csv" }],
      },
      {
        name: "New Jersey Election Law Enforcement Commission", url: "https://www.elec.nj.gov/", kind: "official",
        uses: [{ data: "New Jersey Governor 2025 (post-general release, Dec 22 2025, Table 1)", where: "fundraising_2016_2026.csv" }],
      },
      {
        name: "Mississippi Today, from Secretary of State filings", url: "https://mississippitoday.org/", kind: "news",
        uses: [{ data: "Mississippi Governor 2023", where: "fundraising_2016_2026.csv" }],
        note: "The only row on a spending basis; treated as raised by decision.",
      },
    ],
  },
  {
    id: "polling",
    kicker: "Race polls · generic ballot · pollster ratings",
    title: "Polling",
    lede: "Polls are used as published; partisan sponsorship is flagged, not filtered.",
    sources: [
      {
        name: "Wikipedia election-article polling tables", publisher: "Wikimedia Foundation", url: "https://en.wikipedia.org/wiki/2026_United_States_Senate_elections", kind: "wiki",
        uses: [{ data: "2026 general-election polls for Senate, Governor and House races (a table counts only when its header names both nominees), in the field on or after 1 January 2026", where: "data-entry/race_polls.csv → data/racePolls.ts" }],
        note: "Re-scraped with `npm run refresh` (scripts/fetch-race-polls.py; append-only, so hand corrections survive); the overview shows the newest poll's date and the last check. The CSV keeps every poll ever scraped; the build emits only those fielded in 2026. Alaska Senate rows are entered by hand from pollster releases (ranked-choice final round only) and must not be overwritten.",
      },
      {
        name: "FiveThirtyEight polls archive", publisher: "via the Internet Archive", url: "https://web.archive.org/web/2025/https://projects.fivethirtyeight.com/polls/", kind: "project",
        uses: [
          { data: "Historical Senate, House and Governor polls 2018–2024 (6,698 polls) that the poll weight was fitted on", where: "scripts/build-race-polls-history.py → race_polls_history.csv" },
          { data: "Historical generic-ballot polls (4,832) behind the poll-aging test", where: "scripts/build-generic-ballot-history.py" },
          { data: "raw_polls.csv, the graded poll file through 2022, for pollster ratings", where: "scripts/build-pollster-graded-polls.py" },
          { data: "The same file's Senate, governor and House polls of 2012–2016, shown on past race pages and in the polling-miss table (a race shows polls only if the file's result for that pairing is within 3 points of the page's)", where: "data-entry/pollster_graded_polls.csv → lib/racePollsHistory.ts" },
        ],
        note: "The live site now redirects; the Wayback copies are what download.",
      },
      {
        name: "RealClearPolitics — polling averages, daily history", url: "https://www.realclearpolitics.com/epolls/other/generic_congressional_vote-2170.html", kind: "news",
        uses: [{ data: "2012 and 2014: generic-ballot average on 15 September and on election day, Obama approval and direction of the country on the same days", where: "data-entry/national_environment_history.csv · data/popVoteData.ts · data/popVotePredictors.ts" }],
        note: "Party identification for those two years is the mean of Gallup's individual polls begun July to September (Gallup's quarterly series starts in 2015).",
      },
      {
        name: "Pollster releases", kind: "news",
        uses: [{ data: "Alaska Senate ranked-choice final rounds", where: "race_polls.csv (S,AK,Senate)" }],
      },
    ],
  },
  {
    id: "people",
    kicker: "Names, offices, photographs",
    title: "Candidates and officeholders",
    lede: "",
    sources: [
      {
        name: "Wikipedia officeholder infoboxes", publisher: "Wikimedia Foundation, via the MediaWiki API", url: "https://www.mediawiki.org/wiki/API:Main_page", kind: "wiki",
        uses: [{ data: "Every elected office held by 3,501 candidates, tiered from none to Senator / Governor (1,528 have an article)", where: "data-entry/candidate_office_history.csv → data/candidateOffices.ts" }],
        note: "Built for the candidate-quality prior, which is switched off; kept for display.",
      },
      {
        name: "unitedstates/congress-legislators and unitedstates/images", url: "https://github.com/unitedstates", kind: "project",
        uses: [{ data: "Official portraits of sitting and former members of Congress, keyed by Bioguide ID (public domain)", where: "scripts/fetch_house_photos.py · fetch_senate_photos.py → public/candidates/" }],
      },
      {
        name: "Wikidata and Wikimedia Commons", publisher: "Wikimedia Foundation", url: "https://www.wikidata.org/", kind: "wiki",
        uses: [{ data: "Governors' portraits, with each file's licence checked before download", where: "scripts/fetch_governor_photos.py" }],
      },
    ],
  },
  {
    id: "demographics",
    kicker: "American Community Survey",
    title: "Demographics",
    lede: "",
    sources: [
      {
        name: "U.S. Census Bureau — ACS 2020–24 five-year Data Profiles (API)", url: "https://www.census.gov/data/developers/data-sets/acs-5year.html", kind: "official",
        uses: [
          { data: "Population, education, race and ethnicity, median household income for the nation, states, congressional districts and legislative districts", where: "scripts/fetch-acs-demographics.py → data-entry/demographics.csv" },
          { data: "The same measures for every county, plus Connecticut's towns (rebuilt into its eight legacy counties) — counties and districts share one release", where: "scripts/fetch-acs-county-demographics.py → data-entry/county_acs_2020_24.csv → data/countyDemographics.ts" },
          { data: "The same measures at tract level, re-aggregated onto the 2026 lines for the 143 redrawn districts", where: "scripts/build-cd-demographics-2026-lines.py" },
        ],
        note: "Needs CENSUS_API_KEY. Districts are published on 119th-Congress lines only.",
      },
      {
        name: "Redistricting Data Hub · IPUMS NHGIS", url: "https://redistrictingdatahub.org/", kind: "project",
        uses: [{ data: "Ohio House District 31: 2024 precinct boundaries, the block-to-precinct crosswalk, 2020 census blocks, CVAP and block-group ACS", where: "scripts/build_oh31_demographics.py → public/oh31-demographics.geojson" }],
      },
    ],
  },
  {
    id: "services",
    kicker: "Called while the site runs",
    title: "Live services",
    lede: "",
    sources: [
      {
        name: "U.S. Census Geocoder", url: "https://geocoding.geo.census.gov/", kind: "service",
        uses: [{ data: "Coordinates to congressional and state legislative districts in the District Finder, its address search, and street-address suggestions while typing", where: "app/api/districts/route.ts · app/api/address-suggest/route.ts" }],
      },
      {
        name: "OpenStreetMap Nominatim", url: "https://nominatim.openstreetmap.org/", kind: "service",
        uses: [{ data: "Address search and reverse geocoding", where: "components/DistrictFinder.tsx" }],
      },
      {
        name: "Photon (Komoot) on OpenStreetMap data", url: "https://photon.komoot.io/", kind: "service",
        uses: [{ data: "Street, town and landmark suggestions while typing in the District Finder and the precinct map", where: "lib/geocode.ts" }],
      },
      {
        name: "OpenFreeMap basemaps on OpenStreetMap data", url: "https://openfreemap.org/", kind: "service",
        uses: [{ data: "Street maps under the District Finder and precinct maps", where: "components/DistrictFinderMap.tsx · components/precinct-district/StreetMap.tsx" }],
      },
    ],
  },
];

/** Looked into and not usable — so nobody spends the afternoon again. */
/** The precinct sources that ask for (or carry) a credit line, in the order /sources lists them: the
 *  /precincts footer and both precinct methodology tabs print these, so a credit is edited in one place. */
export const PRECINCT_CREDITS: Source[] = (SOURCE_GROUPS.find((g) => g.id === "precincts")?.sources ?? []).filter((s) => s.citation);

export const DEAD_ENDS: { name: string; why: string }[] = [
  { name: "Ballotpedia", why: "Blocks automated fetches, and its governor race pages carry no campaign-finance section. Used only for hand lookups of legislative calendars." },
  { name: "Dave Leip's Atlas of U.S. Elections", why: "County tables sit behind a paid membership." },
  { name: "Louisiana SoS results portal", why: "A JavaScript app with no fetchable data and an API that could not be reverse-engineered; figures have to be exported by hand." },
  { name: "Illinois State Board of Elections · Chicago Board of Elections · Cook County Clerk", why: "Bot-challenged, 403 or restructured; Illinois county figures were supplied by hand." },
  { name: "Mississippi SoS portal · Mississippi Today (direct)", why: "403 and bot-blocked; the article is reachable through the Wayback Machine." },
  { name: "New Jersey ELEC portal", why: "Blocked; its PDF press releases are fetchable." },
  { name: "Wikipedia, for campaign finance", why: "Race pages carry at most a primary-season fundraising table." },
  { name: "VEST precinct shapefiles, for the 2024 presidential vote by legislative district", why: "VEST had no 2024 release when that dataset was built; Dave's Redistricting's VTD data stood in. VEST is used for 2016–2021 on the precinct map (Precinct results and boundaries, above)." },
  { name: "Dave's Redistricting map downloads", why: "Behind account registration; state GIS portals are tried first. (The Redistricting Data Hub's 2024 precinct files, also behind a free account, were downloaded by hand and are the precinct map's anchor.)" },
  { name: "Census TIGER / cartographic files, for 2026 congressional maps", why: "Return 2024 lines for most states that redrew mid-decade." },
  { name: "Klarner's own site · MEDSL odd-year volumes", why: "The site advertises the older 1967–2016 release; MEDSL publishes no odd-year state-legislative returns." },
  { name: "TransparencyUSA for Idaho · FollowTheMoney after 2024", why: "Idaho values repeat across cycles; FollowTheMoney's data stops at the 2024 election year." },
  { name: "Senate and Governor vote counts by congressional district for NH, UT, MO, MI, PA, NJ, and the 2022 Georgia runoff", why: "No public source publishes them; confirmed unsourceable." },
];

/** Datasets in the repo whose original source was never written down. */
export const UNRECORDED_PROVENANCE: { file: string; what: string; known: string }[] = [
  { file: "data/county_presidential_results_2008_2024.csv", what: "County presidential votes 2008–2024", known: "Origin not recorded. Audited against the certified statewide totals; its “other” column is narrower than total − D − R in fusion states." },
  { file: "data-entry/{president,senate,governor,house}_past_results.csv · *_seats.csv · house_del_history.csv", what: "The base results and seats spreadsheets", known: "Entered by hand; the original working source is not recorded. Every row has since been audited against Wikipedia's certified results." },
  { file: "data-entry/pvi.csv", what: "Partisan Voting Index by state and district, 2016–2026", known: "Entered by hand; publisher and edition not recorded in the repo." },
  { file: "data-entry/generic_ballot_polls.csv · trump_approval_polls.csv", what: "2026 generic-ballot and presidential-approval polls", known: "Dropped in as an aggregator export; which aggregator is not recorded in the repo." },
  { file: "data-entry/pop_vote.csv", what: "National popular vote, seats, final generic-ballot average and presidential approval by cycle", known: "The final-average column is named rcp_final (RealClearPolitics); the approval figures' source is not recorded." },
  { file: "data-entry/national_environment_history.csv", what: "Mid-September generic-ballot averages 2016–2024", known: "Approximate values entered from memory and flagged in the file; to be verified against the RealClearPolitics and FiveThirtyEight archives." },
  { file: "data-entry/hd31_*.csv", what: "Ohio House District 31 precinct results 2016–2024", known: "Source not recorded (county boards of elections publish these)." },
  { file: "public/congressional-districts-2026.json", what: "2026 congressional lines for the ten redrawn states", known: "Geometry verified against the model's presidential-by-district data and the known maps on 2026-09-17, but the download source of each state's file is not recorded." },
  { file: "data-entry/house_redistrict.csv", what: "Redistricting history and per-district descriptions", known: "Written from Wikipedia's redistricting articles and the repo's own old-vs-new geometry; earlier rows' sources are not recorded." },
];
