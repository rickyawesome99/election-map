# State legislature results 2012–2015: official sources for the precinct gaps

Research done 2026-12-19 for the County TPL Legislature row ([[project-county-tpl-leg-row]] in Claude memory).
Rule (user, 2026-12-19): everything from precincts; fallback = official per-county legislative results from
state canvasses. Official sources only: state or county election offices (Wayback copies of their files count).
Downloads from the research are in the session scratchpad (`legsrc/`), not kept.

Gaps: 87 of 638 chamber-elections 2012–2025 (all in 2012–2015). 2016–2025 is complete.
Status before this work, from data/precincts/coverage.json: 24 `loaded` (third-party file fails the seat check),
45 `missing`, 18 no file.

## A. Official precinct files, machine-readable

| Election | Source | Format | Absentee / early | Notes |
|---|---|---|---|---|
| AL 2014 H, S | sos.alabama.gov/sites/default/files/election-data/2017-06/2014General-precinctLevel.zip | 67 county files, 3–4 layouts (47 standard XLSX: precincts as columns) | standard files: ABSENTEE, PROVISIONAL columns per county | 2012 zip on the same page |
| AR 2012 H, S | arkansas.tally-enr.com election 1832; API enr-results-api.totalresults.com `Contest/GetSingleContestResults?cId=arkansas&electionID=1832&contestType=REP|SEN&contestID=&locationId=` + `Election/GetElectionInfo` for precinct names | JSON | some ABSENTEE / PROVISIONAL pseudo-precincts | Columbia, Ouachita, Union missing from the site; contested races only |
| IA 2012 H, S | sos.iowa.gov/elections/results/xls/2012/general/{County}.xls (live 403; Wayback `web/2020id_/` has all 99) | XLS report per county | Election Day / Absentee / Total rows per precinct | merged cells |
| ID 2012, 2014 H, S | canvass.sos.idaho.gov/eng/contests/download/{id}/show_granularity_dt_id:7/.csv | CSV per contest | varies: folded in (Ada) or "Absentee" pseudo-precinct | House A/B separate contests; 2014 Senate ids 7352–7386; 2012 ids ~3296–3330 (list to collect) |
| KS 2012 H, S | sos.ks.gov/elections/12elec/2012_general_ks_house_official_results.xlsx, …_senate_… | XLSX statewide, big counties on extra sheets | mostly in precincts; a few ADVANCE / PROVISIONAL lines | candidate column is a formula: use FIRST/MIDDLE/LAST; Wilson double count (keep real half) |
| LA 2015 H, S | voterportal.sos.la.gov/ElectionResults/ElectionResults/Data?blob=20151024/csv/ByPrecinct_{RaceID}.csv (and 20151121 runoff); race list `20151024/ElectionRaces.htm` | CSV per race | one Early Voting row per parish | contested races only; runoff rule applies |
| MA 2012 H, S; 2014 S | electionstats.state.ma.us/elections/download/{election_id}/precincts_include:1/ (office 8 = Rep, 9 = Senate) | CSV per race | in precinct rows | town/ward/precinct |
| MD 2014 H, S | elections.maryland.gov/elections/archive/2014/election_data/All_By_Precinct_2014_General.csv + {County}_County_2014_General.csv | CSV | precinct rows = election night only; early, absentee, provisional, 2nd absentee only per county × office district | spread the county-level votes over precincts; multi-member + sub-districts (Office District 01C) |
| MT 2014 S | electionresults.mt.gov/ResultsExport.aspx?eid=8 (ASP.NET postback per county) | XLSX per county | in precincts | labelled unofficial, dated after canvass; check vs official canvass (Wayback sosmt.gov 2014-General-Official-Legislative-Canvass.pdf) |
| ND 2012, 2014 H, S | results.sos.nd.gov, eid `vp_Q9Zt7wF4.` (2012), `XunCiWF0O8w.` (2014); per-race "Precinct" postback | XLSX per race, sheet per county | none separate; sums match | no party in xlsx: join from ResultsExport "All Legislative" CSV; 2-member House |
| NM 2012 H, S | nm.elstats.civera.com/api/download_contest/{id}_table.csv?split_party=false&division_type=7 (needs browser UA) | CSV per contest | in precinct rows | ~112 contests |
| NV 2012 H, S; 2014 S | nvsos.gov showpublisheddocument 3660 (2012), 3651 (2014) via Wayback | one statewide CSV | Clark has PROVISIONAL pseudo-precincts | no party; precincts with 1–9 voters masked "*" → sums short |
| NY 2014 H, S (NYC only) | vote.nyc …/2014/20141104General Election/…EDLevel.csv | CSV per contest | Absentee/Military, Affidavit lines | fusion lines separate; rest of state = tier E |
| OH 2012 H, S | ohiosos.gov/globalassets/elections/2012/gen/2012statewidebyprecinct.xlsx (live 403; Wayback `2023id_`) | one XLSX, sheet "General Assembly" | in precinct rows | write-ins only by county |
| SC 2012 H, S | enr-scvotes.org/SC/{County}/{id}/{ver}/reports/detailxml.zip (46 counties; ids in select-county.html) | Clarity XML | county lines: Absentee, Emergency, Failsafe, Provisional | check straight-party inclusion |
| SD 2014 H | electionresults.sd.gov/ResultsExport.aspx?&eid=67 (postback per county) | XLSX per county | in precinct rows | no party (join from sdsos.gov/docs/2014ElectionReturn.pdf); 2-member, 26/28 A/B |
| VA 2013 H | historical.elections.virginia.gov/api/download_contest/{id}_table.csv?split_party=false (ids ~43.8k–44.4k; GraphQL /api/graphql_pr, header X-Elstats-Tenant: va2) | CSV per contest | Central Absentee Precinct per locality | |
| WA 2014 H | sos.wa.gov/sites/default/files/2023-05/2014-general-data.zip → Precinct_Results | 38 XLSX + King CSV, layouts vary | all-mail | Position 1/2 separate races |
| WV 2012 H | apps.sos.wv.gov/elections/results/readfile.aspx?eid=13&countyId={1..55}&format=csv | CSV per county | in precinct rows | multi-member |

## B. Town / municipality is the smallest official unit

| Election | Source | Notes |
|---|---|---|
| ME 2012 H, S; 2014 S | maine.gov/sos …/2012statesenate.xls, 2012sr.xls; 2014 statesenatorgen.xlsx | town |
| NH 2012 H, S; 2014 H | sos.nh.gov media xls per county (live 403; Wayback) | town/ward; party suffix ", r"/", d"; floterials |
| VT 2012, 2014 H, S | electionarchive.vermont.gov/api/download_contest/{id}_table.csv (tenant vt2; event 5 = 2012, 2 = 2014) | town, split towns by district; multi-member; fusion labels |
| CT 2012, 2014 H, S | electionhistory.ct.gov/contest/{id} (JS app, GraphQL) | town; ~187 contests a year; scripted CSV failed |
| NJ 2013 H, S; 2015 H | nj.gov/state/elections/assets/pdf/election-results/2013/…district{01..40}.pdf; 2015 …-{n}-ld-municipality.pdf | municipality, text PDF; 2-member Assembly; precincts only from 21 county clerks |

Towns nest in counties, so these are exact for County TPL; for the precinct layer they are what the 2016+
New England files already use (ME NH VT). CT and NJ municipalities are coarser than their precincts.

## C. Precinct files exist but are blocked to scripts (manual download needed)

| Election | Where | Fallback |
|---|---|---|
| AZ 2012 H; 2014 H, S | apps.azsos.gov/results/2012/general/, /2014/general/ (county TXT, 403 to scripts) | Canvass2012GE.pdf / Canvass2014GE.pdf; 2014 recount PDF |
| GA 2014 H, S | sos.ga.gov/sites/default/files/2026-04/november_4_2014_-_general_election.zip (403) | county × district JSON: results.sos.ga.gov/results/public/api/elections/Georgia/2014NovGen/data (per-county paths), vote methods split |
| OK 2014 H | results.okelections.gov/OKER/?elecDate=20141104 → Export → precinct CSV | — |

## D. Precinct only as scans (OCR) — use county fallback

| Election | Precinct | County fallback |
|---|---|---|
| OR 2012 H; 2014 H, S | records.sos.state.or.us Record 5993047 / 5993052 (zips of county PDFs, mostly scanned) | Record 6873690 (2012), 6873735 (2014) official results, text PDF by county |
| MS 2015 H, S | 82 faxed county recaps | 2015 General Election Official Statewide Recapitulation.pdf (text, county × district, party) |

## E. County × district only (official)

| Election | Source | Notes |
|---|---|---|
| IL 2012 H, S; 2014 S | elections.il.gov DownloadVoteTotals.aspx → GE2012Cty.txt / GE2014Cty.txt | Cook = one row; Chicago BOE precincts JS-only |
| IN 2012 S; 2014 S | indianavoters.in.gov/ENRHistorical/ExportElectionsToCSV?year=&electionType=General&county= | sums match statewide |
| KY 2012, 2014 H, S | elect.ky.gov …/2012genresults.pdf, 2014 General Election Results.pdf | no party labels: join from candidate lists |
| PA 2012 H, S | electionreturns.pa.gov/api/ElectionReturn/GetCountyBreak?officeId=13|12&districtId=&electionid=27&electiontype=G | Philadelphia precincts: files7.philadelphiavotes.com/election-results/2012_GENERAL.csv |
| UT 2012, 2014 H, S | vote.utah.gov/wp-content/uploads/2023/09/2012-General-Canvass-Report.xls, 2014-…-1.xlsx | Salt Lake precincts (SOVC xlsx) |
| NE 2012 S; 2014 S | sos.nebraska.gov 2012-general-canvass.pdf; 2014-General-Canvass-Recount-Final.pdf | nonpartisan; Douglas/Lancaster precinct xls via Wayback |
| NY 2012 H, S; 2014 outside NYC | ny.elstats3.civera.com/api/download_contest/{id}_table.csv?split_party=true; NYSBOE PDFs/xlsx | fusion lines broken out |

## F. Nothing below district totals

KS 2014 H: state has district totals only; county election offices are the only route.

## Built

Run order: `python3 scripts/precincts/split_official.py ST YEAR` → `python3 scripts/precincts/build_results_medsl.py YEAR ST
--variant official --only SLDU,SLDL` (source label `{st}-official-{year}`). Raw files in data-entry/precincts/raw/official/
(gitignored). The statewide offices in the same files are not touched, so reconcile_to_certified.py need not be rerun.

| Election | Status | Placed by precinct name | Notes |
|---|---|---|---|
| AZ 2012 H, S | reconciled (exact) | 28% (+27% inside a town) | five vendor layouts; Maricopa renumbered precincts, so most votes are spread in county by top-of-ticket vote. Senate replaced the earlier usable file. |
| AZ 2014 H, S | reconciled (D +0.4–0.5%) | 29–30% (+31%) | Santa Cruz vote types summed; over/under-vote lines dropped |
| GA 2014 H, S | reconciled | 78% (+6–7%) | "(IND)" suffix = independent |
| OK 2014 H, S | reconciled | 56–65% | Senate 5 unexpired term counted (no regular race) |
| OH 2012 H, S | reconciled | — | "General Assembly" sheet; unexpired-term race counts only where the seat had no regular race |
| MD 2014 H, S | reconciled | — | precinct "ED-EP"; county early/absentee/provisional files enter as COUNTY FLOATING; "#NULL#" = 0 |
| NV 2012 H, S | reconciled | — | "*" (1–9 votes) = 0; three party overrides (NV_PARTY) |
| NV 2014 H, S | reconciled | — | |
| KS 2012 S | reconciled | — | Johnson sheet read to its first "Total" row; Sedgwick/Shawnee blocks in fixed district order |
| KS 2012 H | reconciled, 11 districts estimated | 92% (+1%) | the state file has no Sedgwick House rows: 93–98, 100, 103, 105 placed in Sedgwick, 99 and 101 topped up there, from the certified district totals (DISTRICT_CERTIFIED + ERA_COUNTY_SPLIT, county split = 2012 pres on the 2012 lines). A Sedgwick County precinct file would replace this. |
| LA 2015 H, S | reconciled | — | fetch_louisiana.py; 2015 uses the runoff where a seat had one (the site holds runoff results for 2015) |
| VT 2012 H, S | reconciled | — | fetch_vermont.py; "COUNTY N M" sub-districts merged into the site's County-N; fusion candidates' "PROGRESSIVE" label blanked before 2016; site fix: Franklin-5 (Pearce is R) |
| MA 2012 H, S; 2014 S | reconciled | 98–99% (+1%) | fetch_massachusetts.py (electionstats.state.ma.us, per-election precinct CSVs); special elections held the same year left out; 2014 "Berkshire, Hampshire and Franklin" = the site's Berkshire, Hampshire, Franklin and Hampden |
| NM 2012 H, S | reconciled, 38 districts topped up | 93–96% | ElectionStats bulk CSV (split_official.py NM 2012); the archive is ~21k short of the certified president count (McKinley, San Juan lack election-day votes), so districts are brought to the site's certified totals (DISTRICT_CERTIFIED) |
| WV 2012 H | reconciled | 76% (+7%) | per-county CSVs (readfile.aspx eid 13); multi-member districts |
| AL 2014 H, S | reconciled | 56–57% (+7–8%) | three county layouts; the "(D)/(R)" letters in the wide county files are unreliable (Elmore's Holmes is R), so party comes from the site by surname; two county typos fixed (Wadsworth, Ainsworth) |
| VT 2014 H, S | reconciled | 56–68% | fetch_vermont.py (Senate bulk CSV fetched politely; the archive rate-limits) |
| SC 2012 H, S | reconciled | 73% (+20%) | Clarity detail XML for 46 counties (ids 42514–42559); absentee/failsafe/provisional county lines spread |
| WA 2014 H | reconciled | 66% | 38 county XLSX in four layouts + King ecanvass CSV; Snohomish puts the party in front of the name ("NP - ") |
| VA 2013 H | reconciled | 65% (+9%) | ElectionStats bulk CSV; each locality's shortfall against its own total (93,530 votes) added as COUNTY FLOATING; city/county codes by name |
| ID 2012, 2014 H, S | reconciled | 65–70% (+4–5%) | fetch_idaho.py (canvass.sos.idaho.gov per-contest CSVs; House seats A and B under one district) |
| AR 2012 H, S | reconciled, 2 districts filled | 34–44% (+5–8%) | fetch_arkansas_2012.py (tally-enr API); contested races only, no Columbia/Ouachita/Union rows → DISTRICT_CERTIFIED + ERA_COUNTY_SPLIT |
| ND 2012, 2014 H, S | reconciled | ~0% by name | fetch_north_dakota.py (per-district postback exports; party from the All Legislative export). The 2012/2014 precinct numbers do not match the 2024 layer's codes, so votes are spread in their county by top-of-ticket vote. |
| SD 2014 H | reconciled | 68% (+5%) | fetch_results_export.py SD 2014 (county postback exports) |
| MT 2014 S | reconciled | 59% (+13%) | fetch_results_export.py MT 2014 |
| IA 2012 H, S | reconciled | 51–59% (+15–21%) | 99 county canvass XLS via Wayback (2020id_; Boone, Pottawattamie, Ringgold from 2013 captures, the 2020 ones are block pages); Total rows per precinct; contests repeat their title on each page |
| ME 2012 H, S; 2014 S | reconciled | town level | house.xls / senate.xls[x]; TOTAL VOTES CAST and blank columns excluded; UOCAVA rows go to the county of the district's largest town |
| NH 2012 H, S; 2014 H | reconciled | town level | house-{county}.xls + state-senate xls (2014 via 2016 Wayback captures); Recount columns/rows and Ballot Law Commission rows replace the town's first count |
| CT 2012, 2014 H, S | reconciled | town level | ElectionStats bulk CSV; Polling Place rows only where a town has no town row; fusion lines summed under the major party |
| NJ 2013 H, S; 2015 H | reconciled | municipality | district PDFs (pdftotext); chamber by surname against the site |
| IL 2012 H, S; 2014 S | reconciled | county | GE{year}Cty.txt (county totals; Chicago precincts sit behind a script-only site) |
| IN 2012 S; 2014 S | reconciled | county | ENRHistorical ExportElectionsToCSV per county |
| UT 2012, 2014 H, S | reconciled | 26–44% (+3–5%) | Lt. Governor county canvass (c12.xls, c14.xlsx); Salt Lake County's SOVC precincts replace its county line where the district sums agree within 1% (30 of 34 contests in 2012, 34 of 35 in 2014) |
| MS 2015 H, S | reconciled | county | SOS Official Statewide Recapitulation PDF (11 counties a page, alphabetical; a contest may run on to the group's next page). Replaces the OpenElections file; the county precinct recaps are faxed scans |
| PA 2012 H, S | reconciled | 23–29% (+26–30%) | electionreturns.pa.gov Reports/GenerateReport county CSV (no names: joined from GetOfficeDetails by district + party); Philadelphia's divisions from the City Commissioners' 2012_GENERAL.csv, named as in the 2024 layer |
| KY 2012, 2014 H, S | reconciled | county | SBE results PDF; no party in the source, filled by surname from the site |
| NE 2012, 2014 S | explained (as 2016–2022) | county | SOS canvass PDF (2012 two blocks a page, cut at the right-hand titles); nonpartisan, party by the affiliation on file |
| OR 2012, 2014 H, S | reconciled | precinct (since 2026-12-21; Yamhill 2014 county) | clerks' certified abstracts, `oregon_2012_2014.py`; totals from the SOS abstract of votes (archive records 6873690, 6873735) |
| NY 2012, 2014 H, S | reconciled | election district (since 2026-12-21): 2012 Senate 90.7%, Assembly 89.6%; 2014 Senate 94.1%, Assembly 90.7% | SBE certified returns (2012 PDFs, 2014 xlsx) give each county's votes in each district; districts from the county boards' canvasses and New York City's files, `new_york_districts_2012_2014.py`; fusion lines under the candidate; Scattering = write-in |
| KS 2014 H | **missing** | — | no official source below district totals (county canvass has none for House) |

### Third-party cells replaced (2026-12-19/20)

The 88 cells 2012–2015 that had been loaded from OpenElections, the Harvard Election Data Archive, MGGG or VEST
were rebuilt from official files (same run order; reader in split_official.py unless named).

| Election | Status | Placed by name | Source / notes |
|---|---|---|---|
| VT 2012, 2014 H, S | reconciled | 55–68% | the state archive via fetch_vermont.py all along; only the label was "openelections" (VT.oe.parquet copied to VT.official.parquet) |
| IL 2014 H; IN 2012, 2014 H | reconciled | county | as IL/IN Senate above (county totals) |
| MA 2014 H | reconciled | 99% | fetch_massachusetts.py 2014 |
| ME 2014 H | reconciled | 83% | legislaturegen.xlsx (maine.gov/sos/cec/elec/results/2014-15/, Wayback; the live site answers 403) |
| CO 2012, 2014 H, S | reconciled | 88–94% | SOS precinct-level xlsx (Wayback); the 10-digit precinct's last three digits are the 2024 layer's names |
| FL 2012, 2014 H, S | reconciled | 78–90% | DOS precinctlevelelectionresults{year}gen.zip; Polk 2014 names contests "House 39"/"Senate 14"; Sumter's file shares the SUM_ prefix with a recount file |
| HI 2012, 2014 H, S | reconciled | 82–93% | Office of Elections media.txt (absentee + early + election day) |
| DE 2012, 2014 H, S | reconciled | 99% | stwres.txt by election district; the file says ED-RD, the 2024 layer RD-ED; 2012 SD 19 Bodenweiser votes are Pettyjohn's (state note) |
| AK 2012, 2014 H, S | reconciled | 1–7% (+38%) | 2014 results-precinct.txt (one name has a stray \" so not read as CSV); 2012 the 40 district SOVC PDFs read from word boxes (sideways headers) with the HD 34 and Senate J recounts; borough by precinct name, then number |
| NC 2012, 2014 H, S | reconciled | 61–74% | SBE results_pct zips |
| MN 2012, 2014 H, S | reconciled | 87–88% | SOS official precinct xlsx (2012 post-recount); party columns only, names from the site |
| MI 2012, 2014 H, S | reconciled | 73–81% (+17–25%) | BOE {yy}vote/name/city txt (Wayback); "Holland City Ward 4, Precinct 009"; AVCB precincts ≥ 900 spread |
| OH 2014 H, S | reconciled | 93% | SOS precinct.xlsx (Wayback); no precinct write-ins |
| TN 2012, 2014 H, S | reconciled | 58–62% | SOS precinct totals xlsx |
| RI 2012, 2014 H, S | reconciled, 2 seats filled | 95–97% | rigen{year}l.asc fixed width (www.ri.gov mirror); 2014 file lacks unopposed SD 16 and HD 52 → DISTRICT_CERTIFIED (+ ERA_COUNTY_SPLIT 2020) |
| WY 2012, 2014 H, S | reconciled | 79–85% | county PbP workbooks; "1-1" → "01-01"; Sublette's "House  District 20" |
| WI 2012, 2014 H, S | reconciled | 94–96% (ward units) | GAB ward-by-ward workbooks (Wayback); 2014 SD 17 title uses an en dash; 2012 SD 33 contest left out (special-election race the site does not hold as regular) |
| WA 2012 H, S; 2014 S | reconciled | 63–66% | 2012-general-data2.zip, five county layouts + King ecanvass; measures and the US Senate race kept out of the title matcher; a title without a number takes the row's Leg_dist |
| MO 2012, 2014 H, S | reconciled | county | SOS official returns PDF by county; candidates placed by surname position in the header; Kansas City joins its district's Jackson/Clay/Platte/Cass county |
| WV 2012 S | reconciled | 76% | as WV 2012 H |
| SD 2012 H, S; 2014 S | reconciled | county (2012) / 67% | fetch_results_export.py (eid 5 for 2012: no precinct names, so county level; agrees exactly with the certified totals although labelled unofficial) |
| MT 2012 H, S; 2014 H | reconciled | 41–59% | fetch_results_export.py (eid 4 for 2012) |
| PA 2014 H, S | reconciled | county | as PA 2012 (ElectionID 41); Philadelphia's 2014 division file is refused and not archived, so Philadelphia is county level; one-off party labels joined to the district's other line |
| NM 2014 H | reconciled | precinct | ElectionStats 2014_all.csv (new_mexico(2014)) |
| VA 2015 H, S | reconciled | 68% | ElectionStats 2015_all.csv; virginia_civera(year) reads both "State Representative" and "State Senate"; locality shortfall → COUNTY FLOATING |
| GA 2012 H, S | reconciled | 74–75% | SOS november_6_2012_-_general_election.zip (Wayback; a truncated 129 KB capture exists, the good one is 6.2 MB), Clarity detail XML per county |
| OK 2012 H, S | reconciled | 67–75% | ok.gov 12gen_prec_csv.zip (Wayback); oklahoma_2014(year), precinct in "precinct_code" |
| WV 2014 H, S | reconciled | 80% | readfile.aspx eid=21 per county (live) |
| IA 2014 H, S | reconciled | 53–58% | SOS {County}.xlsx (Wayback 2015-04), wide sheet, Total columns; iowa_2014() |
| NH 2014 S | reconciled | town | sos.nh.gov /media/{key}/state-senate-district(s)-N.xls (Wayback 2020); SD 5 Pierce "d&r" → Democrat; SD 7–8 recount column used |
| AR 2014 H, S | reconciled | 44–70% | totalresults API election 1834 (fetch_arkansas_2012.py 2014); contested races only and no Ashley, Boone, Ouachita or Union rows → DISTRICT_CERTIFIED + ERA_COUNTY_SPLIT 2020 |
| SC 2014 H | reconciled | county | county Clarity files not archived and the live site refuses scripts → statewide detail XML (SC/53424/149816) county totals as COUNTY FLOATING. Precinct level needs the 46 county detailxml.zip files (ids 53425–53470) downloaded by hand |

After this pass no 2012–2015 legislature cell is on OpenElections, HEDA, MGGG or VEST data. Left: KS 2014 H missing;
NE 2012/14 S and TX "explained" (both official).

Builder rules changed for these (build_results_medsl.py): the stray-chamber move happens only when every candidate in
a seat is a stray; Vermont "COUNTY N M" merges into "County-N"; DISTRICT_CERTIFIED can split a district by its 2012
presidential vote on the year's own lines (ERA_COUNTY_SPLIT) where the map differs from 2024's.



## U.S. House and Senate gap pass (2026-12-20)

Every 2012–2015 U.S. House, Senate and Senate-special cell that was missing or only "loaded" was rebuilt from the
state's or county's own files (`split_official.py ST YEAR`, then `build_results_medsl.py YEAR ST --variant official
--only USH,USS[,USSS]`). All reconcile; the one gap left is Texas (below).

| Cell | Level | Source / reader |
|---|---|---|
| AZ USH 2012, 2014 | precinct | as the legislature files; `_az_contest` falls back to `federal_contest` |
| CT USH 2012, 2014; USS 2012 | town | as the legislature files ("Representative in Congress", "United States Senator"). The 2024 CT layer carries no town names, so town votes spread mostly by county |
| NV USH, USS 2012 | precinct | as the legislature file |
| NM USH 2012 | precinct | NM_OFFICE; two districts brought to certified (DISTRICT_CERTIFIED) |
| OH USH, USS 2012 | precinct | sheets "General Assembly" and "U.S. Congress" |
| WA USH 2012 | precinct | Cong_dist fills a title without a number; the WA-1 special is dropped (one contest id per district) |
| SC USH 2012 | precinct | as the legislature file |
| SC USH, USSS 2014 | county | statewide detail XML county totals (COUNTY FLOATING) |
| GA USH 2014 | precinct | Clarity; one surname under D or R is one person ("R. W. ALLEN" / "RICK ALLEN") |
| MD USH 2012, 2014; USS 2012 | precinct | `maryland_2014(year)`; 2012 All_By_Precinct_2012_General.csv + 24 county files |
| IL, IN USH 2014 | county | as the legislature PDFs |
| KY USH 2012, 2014; USS 2014 | county | "Congressional District" / "United States Senator" blocks; tables run on across pages |
| NE USH 2012 | county | `_nebraska_house_2012` (two-column page split at "District 3 cont") |
| OR USH 2014 | precinct (since 2026-12-21; Yamhill county) | clerks' certified abstracts, `oregon_2012_2014.py`; county totals from the "US Representative" / "US Senator" blocks |
| UT USH 2012, 2014; USS 2012 | county / SLC precinct | canvass sheets + Salt Lake sheets |
| NY USH 2012, 2014 | election district (since 2026-12-21): 2012 90.6%, 2014 96.0% | congress.pdf (2012), congress.xlsx (2014, Wayback) for the county totals; districts as the legislature, `new_york_districts_2012_2014.py` |
| AL USH 2012, 2014 | precinct | `alabama_2012()` (SOS zip, one sheet per contest; "Precinct Results Unavailable" counties from certified county figures, USE_SITE_COUNTIES) |
| MA USH 2012 | town | fetch_massachusetts.py OFFICES "ushouse" |
| PA USH 2012 | precinct / county | PA DoS API officeId 11 |
| AR USH 2012 | precinct | fetch_arkansas_2012.py ("U.S. Congress" contests); missing counties from certified |
| ME USS 2012, USH 2014 | town | `_maine_federal` (2012 ussenate.xls, Wayback 20140323185702; 2014 congress.xlsx) |
| ND USH 2014 | precinct | fetch_north_dakota.py ush.xlsx (race 7821) |
| VA USH 2014 | precinct | ElectionStats 2014_all.csv (office 5) |
| KS USH 2012 | precinct | `_kansas_us_house_2012` (main sheet + Johnson, Sedgwick, Shawnee sheets) |
| LA USH 2012, 2014; USS 2014; **PRES 2012** | precinct (~60%; Early Voting is a parish line) | fetch_louisiana.py 2012 / 2014: SOS results service, the December runoff kept where held (LA-3 2012; Senate, LA-5, LA-6 2014) → LA.official.parquet. President 2012 replaces the DRA estimate (PRES_BY_NAME) |
| NJ USH, USS 2012, 2014; **PRES 2012** | municipality | `new_jersey_federal`: nj.gov municipal PDFs (House by district, Senate and president by county). Rotated headers are not read: the column whose total matches the certified D / R figure (within 1%) is that candidate. "Federal Overseas" lines skipped. President 2012 replaces the DRA estimate |
| MS USH 2012, 2014; USS 2014 | precinct since 12-21 | see "Mississippi recap sheets" at the end; county totals from `mississippi_certified` (SOS "Total Votes Reported by County") |

Left: **TX USH 2012 and 2014** ("explained"): the Legislative Council file leaves out the one district a year with
no Democrat (TX-03 2012, TX-04 2014); the other 35 match.

Builder changes for this pass (build_results_medsl.py):
- `site_parties` also reads the site's House, Senate and governor results (a "(L)"/"(I)" tag → I), and works with no
  legislature file that year. `SITE_SLOT`: a contest with no candidate of a slot's party takes the person the site puts
  in that slot rather than the runner-up (LA-2 2014: independent David Brooks on the R side, not the second Democrat).
- County lines ("COUNTY FLOATING", "COUNTY TOTAL", "COUNTYWIDE…") are never matched to a precinct or town that shares
  the county's name. This had pinned county lines to one place in IL, IN, KY, MO, NY, OR, PA, SC 2014 and MS 2015
  legislature cells; those were rebuilt.
- Same surname under D or R in one contest = one person; an "I" letter with no major-party match keeps I.
- `county_pieces` compares single-winner offices by slot; 2012 and 2014 use the 2012 House map.

## Governor gap pass (2026-12-20)

All nine missing 2012–2015 governor cells built from official files and reconciled:

| Cell | Level | Source / reader |
|---|---|---|
| UT 2012 | county + Salt Lake precincts | c12.xls sheet "Constitutional" (Governor columns, ticket → governor's name) + SLC sovc sheet "GOVERNOR" (`utah_by_county`) |
| WI 2012 | ward | the June 5 recall (the site's 2012 race): GAB "Ward Results_6.5.12 Recall Election_all offices_post sen 21 recount.xls", Wayback 20140507074609 → raw/official/wi/2012/recall/; `wisconsin(2012)` reads its "GOVERNOR" sheet |
| NJ 2013 | municipality | 2013-general-election-results-governor-{county}.pdf → raw/official/nj/2013/governor/; `new_jersey_federal(2013)` appends to the legislature file. Burlington and Morris print their last towns on a sideways page that does not read: those towns' votes (shortfall against the certified county figure) are county lines |
| VA 2013 | precinct | 2013_all.csv office "Governor"; central absentee rows naming no locality dropped (their votes come back as the locality shortfall) |
| AZ 2014 | precinct | county files, contest "GOVERNOR" (`_az_contest`) |
| CT 2014 | town | 2014_all.csv office "Governor" |
| MD 2014 | precinct | office "Governor / Lt. Governor" (`maryland_2014`) |
| KY 2015 | county | SBE "2015 General Election Results.pdf" → raw/official/ky/2015.pdf (`kentucky_2015`); no precinct file was published |
| LA 2015 | precinct | already in LA.parquet (fetch_louisiana.py 2015, runoff); built with `--only GOV` |

Open 2012–2015 cells after this: KS House 2014 (missing), NE Senate 2012/14 and TX legislature + U.S. House 2012/14 ("explained").

## Texas pass (2026-12-20)

The Legislative Council's precinct file (`build_results_older.py tlc`) leaves out every race without both a Democrat
and a Republican: 2012 House 64 of 150, Senate 8 of 31, U.S. House 1 (TX-03); 2014 House 68 of 150, Senate 1 of 15,
U.S. House 1 (TX-04). These now come from the Secretary of State's historical results by county
(`python3 scripts/precincts/fetch_texas_sos.py 2012|2014`: elections.sos.state.tx.us elchist164 / elchist175 race
pages, cached in raw/official/tx/{year}/, written to raw/official/tx/{year}_county_races.csv). `tlc_fill()` puts each
county's figure on that county's voting districts inside the district (the Council's own district where it has one,
else the historical district map: House TX-2012 / TX-2020, Senate TX-2020, congressional-districts-2012; the maps agree
with the Council's assignment on 99.3–99.7% of voting districts) and spreads it by the party's president (2012) or
governor (2014) vote. Those voting districts are counted as estimates (`est_rows` in `place()`). All six Texas cells
reconcile. Per district, sums on the 2024 precincts are within 2% except where a 2024 precinct straddles old lines (a
few hundred votes, the same in the Council's contested districts).

Open 2012–2015 cells after this: KS House 2014 (missing), NE Senate 2012/14 ("explained").

## Nebraska Senate and Kansas House 2014 (2026-12-20)

- **NE Senate 2012, 2014** (county, ne-official): the votes were already complete; the cells were "explained" because
  the party lookup (`nebraska_parties`) pooled surnames from 2018/2022–2026 files only. It now also takes the year's
  own `NE-{year}.json` per district where that file names any D or R (2012 and 2014 do, from
  nebraska_2012_2014_legislature.csv; there "O" is a real other, e.g. Ernie Chambers). Files with every candidate "O"
  (2016, 2020) hold no party and are skipped. Both years now match the site exactly.
- **KS House 2014** (ks-official): the Secretary of State published district totals only. Sedgwick County's official
  canvass is on its results page as embedded JSON (`kansas_2014()`, raw/official/ks/2014/sedgwick_2014_general.html),
  so its 23 districts are by precinct. Every other district comes from the certified totals (DISTRICT_CERTIFIED
  ("KS", 2014, "SLDL"), county split from ERA_COUNTY_SPLIT "2020", the map used 2012–2020): estimates. All 125
  districts land within 0.1% of their totals. Johnson County's November 2014 report is not online (its August one
  is); Shawnee's statement of votes is a four-page image scan. A Johnson file would replace about 25 estimated districts.

After this pass every 2012–2015 cell is reconciled. Still on third-party data: 2012/2014 cells from OpenElections
(84), Harvard (61), MGGG (17), VEST (3), and the Dave's Redistricting 2012 president estimates (33; 23 replaced in the pass below).

## 2012 president pass (2026-12-20)

The Dave's Redistricting 2012 president estimates are replaced by the state's own file wherever that file is by
precinct or town. 23 states now build president from official files (`PRES_BY_NAME`, built with `--only PRES`); every
one reconciles to the certified totals.

| States | Source / reader |
|---|---|
| VA | ElectionStats bulk CSV (va/2012/2012_all.csv, office id 1) via `virginia_civera` |
| AZ, GA, NV, SC, AL, MD, OH, OK, RI, NC, TN, HI, NM, CO, WV, MI, IA, WA | the same files these states' other 2012 cells already use; `split_official.py` now reads their president contest |
| ID | canvass.sos.idaho.gov office id 1 (contest 336), `fetch_idaho.py` |
| ME | maine.gov/sos …/2012-13/2012presmuni.xls (Wayback) → me/2012/president.xls, `_maine_federal` |
| NH | sos.nh.gov/media/ulmbvulb/president.xls (Wayback 2020) → nh/2012/president.xls, `_nh_president` |
| AR | the results site (election 1832) FED contest 394, `fetch_arkansas_2012.py`; Columbia, Ouachita, Union from certified county totals |

Builder changes:
- `federal_contest()` recognises president (before USS), with a list of words that mark a non-federal "president"
  (Alabama's "FOR PRESIDENT, PUBLIC SERVICE COMMISSION").
- `write()` blanks the district on PRES/USS/USS_S/GOV rows (WA's president rows carried a legislative district, so no
  county matched and every county was filled), and normalises tickets: any name with OBAMA → BARACK OBAMA (DEMOCRAT),
  ROMNEY → MITT ROMNEY (REPUBLICAN) (AZ and WA split the vote across ticket spellings).
- `site_by_county` reads president by county (county_pres_2008_2012_medsl.csv), so `USE_SITE_COUNTIES` can fill
  missing counties: AL (7 counties), WA (4), NM (Cibola, McKinley, Otero, Socorro: the archive is ~4% short), AR (3).

Kept as Dave's Redistricting estimates (no usable official precinct or town file): IL, IN, KY, MO, MS, NE, NY, OR
(official 2012 president is county-level only), CT (town results do not match the precinct map), UT (county-level
outside Salt Lake).

Note: ID, ME, NH, AR and the states above were re-split, which also rewrote their legislature/House rows in the input
parquet (unchanged in content; only president rows were added). Their other cells were not rebuilt in this pass.

## OpenElections pass (2026-12-20)

54 of the 83 OpenElections cells for 2012–2015 now come from the state's own file. Every one reconciles. Most are read
from the same files the legislature cells already use.

| State | Cells | Source / reader |
|---|---|---|
| CO | 2012 USH; 2014 GOV, USH, USS | precinct workbook, `colorado` |
| HI | 2012 USH, USS; 2014 GOV, USH | media.txt, `hawaii` (2014 districts "Dist I/II") |
| TN | 2012 USH, USS; 2014 GOV, USH, USS | precinct totals workbook, `tennessee` |
| RI | 2014 GOV, USH, USS | rigen2014l.asc, `rhode_island` ("SENATOR IN CONGRESS") |
| WY | 2012 PRES, USH, USS; 2014 GOV, USH, USS | county PbP workbooks, `wyoming` (Fremont 2012 heads the president "United States Senator": a Romney/Obama block is the president) |
| MI | 2012 USH, USS; 2014 GOV, USH, USS | {yy}vote.txt, `michigan` (office codes 2 GOV, 5 USS, 6 USH; status 8 = the 2012 House 11 partial-term special, dropped) |
| FL | 2012 USH; 2014 GOV, USH | DOS precinct txt, `florida_dos` |
| OK | 2012 USH; 2014 GOV, USH, USS, USSS | State Election Board precinct CSV, `oklahoma_2014` (unexpired Senate term = USSS) |
| NM | 2014 GOV, USH | ElectionStats CSV, `new_mexico` |
| WA | 2012 GOV; 2014 USH | county precinct files, `washington` (Wahkiakum and Whatcom governor 2012 from certified county totals; 2014 House district from "Second Congressional District" words, or WA_ONE_CD for Chelan, Kittitas, San Juan) |
| AK | 2014 USH | results-precinct.txt, `alaska_2014` |
| MA | 2014 USS | electionstats, `fetch_massachusetts.py 2014 ussenate` |
| AR | 2014 GOV, USH, USS | results site (election 1834), `fetch_arkansas_2012.py 2014` (contest types FED, STW); Ashley, Boone, Ouachita, Union from certified county totals |
| ID | 2012 USH; 2014 GOV, USH, USS | canvass.sos.idaho.gov office ids 2, 3, 4, `fetch_idaho.py` |
| MT | 2012 GOV, PRES, USH, USS; 2014 USH, USS | county ResultsExport workbooks, `fetch_results_export.py MT` |

Kept on OpenElections (29). OpenElections has precinct-level data there, and the state publishes nothing finer than
county figures, so swapping would make the maps coarser:
- **County-level official only:** IL 2014 USS; IN 2012 GOV/USH/USS; KS 2014 GOV/USH/USS (precinct-level only in
  Sedgwick); MO 2012 GOV/USH/USS, 2014 USH; MS 2012 USS, 2015 GOV (the precinct recaps are faxed scans); NE 2014
  GOV/USS; NY 2012 USS, 2014 GOV; OR 2012 USH, 2014 GOV/USS; PA 2012 PRES/USS, 2014 GOV/USH (precinct-level only in
  Philadelphia 2012); SD 2012 PRES (the export carries no precinct names).
- **ND 2012 GOV/PRES/USH/USS:** the state's exports are by polling place ("BIS CIVIC CENTER (MOSES)"). They matched
  1% of the 2012 map against OpenElections' 46% (precinct codes "091101"). `fetch_north_dakota.py` now saves those
  exports (pres/uss/gov.xlsx), but the cells are built from OpenElections.

Builder changes:
- `statewide_contest()` = `federal_contest()` plus the governor ("GOVERNOR", "Governor/Lieutenant Governor",
  "Washington State Governor"; not Lieutenant Governor or Governor's Council) and "SENATOR IN CONGRESS".
- `write()`: an at-large state's unnumbered House row is district 1. Statewide tickets are merged within office and
  party by the first person's surname ("CRIST / TADDEO" and "CHARLIE CRIST", Florida 2014).
- `slot_table`: a slot-party candidate with under 1% of the contest no longer blocks the site's named candidate from
  that slot. Example: WA-4 2014, Didier v. Newhouse, where 6 write-in votes for the 5th district's Democrat were
  listed in the 4th.
- `washington`: a "- NAME" candidate (a dash with no party code) is NAME.

## Harvard pass (2026-12-20)

52 of the 61 Harvard (HEDA) cells for 2012–2015 now come from the state's own file. Every one reconciles. Most are
read with the same readers the legislature and OpenElections passes use, widened to the statewide races.

| State | Cells | Source / reader |
|---|---|---|
| AZ | 2012 USS | county precinct files, `_az_contest` |
| GA | 2012 USH; 2014 GOV, USS | Clarity precinct results, `georgia_clarity` |
| NM | 2012 USS; 2014 USS | ElectionStats CSV, `new_mexico` (2012 matched 0.98 → 0.91; kept official so it agrees with the NM president) |
| AL | 2014 GOV, USS | precinct workbooks, `alabama_2014` |
| NV | 2014 GOV, USH | precinct CSV, `nevada` |
| RI | 2012 USH, USS | precinct .asc, `rhode_island` |
| WV | 2012 GOV, USH, USS; 2014 USH, USS | county precinct files, `west_virginia_2012` (both years) |
| NC | 2012 GOV, USH; 2014 USH, USS | SBE precinct results, `north_carolina` (2012 matched 0.80 → 0.61: one-stop early votes are county-level, as in the NC president) |
| IA | 2012 USH; 2014 GOV, USH, USS | precinct files, `iowa_2012`, `iowa_2014` ("Governor/ Lt." spelling) |
| OH | 2014 GOV, USH | SOS precinct workbook, `ohio_2014` |
| MA | 2012 PRES, USS; 2014 GOV, USH | electionstats, `fetch_massachusetts.py` (office ids 1 president, 3 governor) |
| VA | 2012 USH, USS; 2014 USS | historical.elections.virginia.gov bulk CSV (offices 1, 5, 6), `virginia_civera` |
| SD | 2014 GOV, USH, USS | county ResultsExport, `fetch_results_export.py SD` |
| VT | 2012 GOV, PRES, USH, USS; 2014 GOV, USH | vtelectionarchive, `fetch_vermont.py --statewide` (ward rows where a town has them) |
| ME | 2012 USH; 2014 GOV, USS | SOS town workbooks (president.xls, cg1/cg2.xls, governor.xlsx, ussenate.xlsx), `_maine_federal` |
| NH | 2012 GOV, USH; 2014 GOV, USH, USS | SOS town/ward workbooks, `_nh_president` (county "Summary" blocks skipped; "Dover - Ward 1" = "Dover Ward 1") |
| DC | 2012 PRES | DCBOE certified CSV (`/Downloads/Reports/November_6_2012_General_and_Special_Election_Certified_Results.csv`; found via `/electionResults/getElectionInfo/2012-General-Election`), `district_of_columbia`. Identical to Harvard in all 143 precincts |

Kept on Harvard (9; AK moved to the official file in the 2016-shape pass, leaving 7):
- **County-level official only:** IL 2012 USH, 2014 GOV; NE 2012 USS, 2014 USH; SD 2012 USH; SC 2014 GOV, USS.
- **AK 2012 PRES, USH:** the Division of Elections file reports early, absentee and questioned ballots by house
  district, not precinct. It placed 0.01 matched + 0.37 local against Harvard's 0.23 + 0.21.

After the pass, `reconcile_to_certified.py --write` was run for AL AZ FL GA IA ND NJ NM NV OH RI SC TX VA VT (AZ 2014
GOV had Santa Cruz doubled). All 453 non-empty 2012–2015 cells are reconciled. Third-party cells left: OpenElections
29, MGGG 17, Harvard 9, VEST 3.

## MGGG pass (2026-12-20)

All 17 MGGG cells (DE, MN, WI, 2012 and 2014) now hold the state's own counts. The files were already on disk for the
legislature; the readers were widened to the president, Senate, House and governor. Every contest equals the certified
total to the vote. Third-party votes are now complete (MGGG had none for Delaware, one candidate for Minnesota).

| State | Reader | What was added |
|---|---|---|
| DE | `delaware` | statewide blocks (one per representative district); county from the 2012 shapes, not the 2024 layer |
| MN | `minnesota_official` | USPRS / USSEN / USREP / MNGOV columns |
| WI | `wisconsin` | president, U.S. Senate, congressional and 2014 governor sheets; named "(WRITE-IN)" lines are write-ins |

**Placed on that year's shapes, not by name.** These states redrew and renumbered precincts in 2022, so the 2024
precinct with the same name is often elsewhere. By name, Delaware matched 99% but correlated 0.83 with the 2016
president, against 0.96 by shape. `build_results_vest.py` now has `MGGG_SHAPES`: the 2012 and 2014 precinct shapes from
the MGGG files, used for geometry, names and weights only. Source label: `de-official-2012+mggg-2012`. The legislature
cells and Wisconsin's 2012 recall governor, which had been placed by name, were rebuilt the same way (29 cells in all).
`_wisconsin_units_2011` reads the 2011 wards, including lettered wards ("15A").

**`matched` does not measure placement.** `scripts/precincts/check_placement.py` compares each changed cell with the 2016
president. It showed that name-placed official cells in 17 states were worse placed than what they had replaced; fixed in
the next section.

## 2016-shape pass (2026-12-20)

2012, 2014 and (Louisiana) 2015 in AK AR AZ CO GA HI ID LA MA MI NM NV OK RI TN WA WV are now placed on VEST's 2016
precinct shapes and carried to the 2024 layer by blocks, instead of by name on the 2024 layer (`SHAPES_2016` in
`build_results_vest.py`; label `ri-official-2012+vest-2016`; `--shapes-2016` tries another state). 2016 is the same
redistricting decade, so the names mean the same ground. All offices of those years were rebuilt, the legislature
included. The 2016 votes only weight spreads and check pairs; they never match a precinct.

2012 president, correlation with the 2016 president (Dave's estimate / by name / on 2016 shapes): RI .89/.65/.88,
HI .82/.63/.82, OK .92/.77/.93, WV .86/.79/.88, CO .95/.89/.94, ID .94/.89/.95, AR .94/.89/.96, AZ .94/.90/.96,
LA .98/.95/.99, NV .96/.94/.97, MI .93/.91/.93, WA .94/.93/.94, TN .96/.94/.96, GA .97/.96/.97. NM now covers 98% of the
electorate (68% by name). Unmatched votes are spread by 2016 patterns, which flatters this score a little; lowest
matched shares: LA 2015 63%, AK 2012 60%, AR 2012 65%, AK 2014 68%, AR 2014 73%, ID 74-79%, LA 75%.

- `county_names()`: after the statewide name rules, each county's leftovers are tried in several written forms (code,
  words, trailing number, "100200" = 1002, "10A" = 1001, "1-2A" inside "1-2"). A set of pairs is accepted only if margin
  or size correlates with 2016, so renumbered counties (Yavapai AZ) stay spread over the county.
- `names_2016()`: the state's own wording for RI, MI, AZ, MA, AR.
- Washington 2012: Spokane's precinct-name column is empty; the code column is read (223,830 votes had no precinct).
- Alaska: boroughs come from the 2016 shapes; a House district's absentee, early and question lines are spread over that
  district's own precincts. 2012 PRES and USH are now official (matched 60%, Harvard 23%; size error 0.47 -> 0.11 and
  0.22, margin correlation slightly lower: .96 -> .94 and .83 -> .80). 2014 Senate and governor are new cells.
- MA 2012 USH still scores under Harvard's: Harvard and the state count uncontested races differently, not placement.
- Then `reconcile_to_certified.py --write` for the 17 states. 455 non-empty 2012-2015 cells, all reconciled.

Not moved: every other state whose 2012-2015 cells are placed by name (IA and SC show the largest size errors).
Third-party counts left: OpenElections 29, Harvard 7, VEST 3.

(Both lines above were dealt with the same day; see the next two sections.)

## 2016-shape pass, remaining states (2026-12-20)

The same test on the other 29 states. 27 moved to VEST's 2016 shapes: AL CT FL (2014) IA IL IN KS (2014) KY MD ME MO MS
MT NC ND (2012 statewide and U.S. House) NE NH NJ NY OH OR PA SC SD UT VA WY, with NJ and VA 2013 and KY, MS, NJ and VA
2015 (list: `_ON_2016` in `build_results_vest.py`). Correlation with the 2016 president, before / after: MT 2014 Senate
.86/.96, FL 2014 governor .85/.93, NY 2014 governor .89/.96, OR 2014 governor .90/.96, UT 2012 Senate .92/.97, ND 2012
president .92/.96, NE 2012 Senate .91/.94, IN 2012 Senate .88/.91. Size error fell in most cells (OH 2012 .40 -> .18).

- Left by name on the 2024 layer: Vermont (slightly worse on the shapes), North Dakota 2014 and its 2012 legislature
  (worse even where names matched; `NOT_ON_2016`), DC (no difference).
- Connecticut is a judgment call. Its files are by town. Against 2016 it is level (.912/.906) and against 2020 lower
  (.93/.85), but the old placement used the 2024 vote as its weight. Against Dave's 2012 president it rises from .79 to .95.
- IA, OR, WY and ME legislature cells look worse in the raw score only because more split precincts now carry votes; on
  the precincts common to both versions they are level or better.
- NY, MS, IL, SC and KS must go through `reconcile_to_certified.py --write` after a rebuild; New York's 2014 governor
  still matches only 27% of precincts by name.

## The three VEST cells and South Dakota 2012 (2026-12-20)

| Cell | Source |
|---|---|
| KS 2012 PRES | SOS workbook by precinct, sos.ks.gov/elections/12elec/2012_general_president_official_results.xlsx (`_kansas_president_2012`); Wilson County counted once, 439,908 / 689,809 |
| FL 2012 PRES, USS | Division of Elections precinct files (already read by `florida`) |
| SD 2012 PRES, USH, H, S | electionresults.sd.gov eid 5 (`fetch_results_export.py SD 2012`) |

- Kansas and Florida are placed on VEST's own 2012 shapes; the results correlate .998-.999 with VEST's version.
- Kansas prints every Wilson County row twice, so its certified total (440,726 / 692,634) is 818 / 2,825 too high: 7,434
  votes in a county with 7,108 eligible citizens. The site's county rows (439,908 / 689,809) are right and stay as they
  are; the precincts now match them. The state-level race row keeps the certified figure. The U.S. House and
  legislature precincts count Wilson once too (`kansas_2012`), so KS-02, Senate 14 and House 13 sum below their certified
  totals by Wilson's vote; House 13 is exempt from the builder's top-up (`CERTIFIED_TOO_HIGH`).
- Sedgwick County's president and U.S. House sheets use precinct codes, the legislature sheets words;
  `_sedgwick_2012_names()` puts them under one name. Before that, Wichita precincts holding 16% of the state's voters
  were blank for the U.S. House, their votes squeezed into the rest of the county (correlation .703 -> .721, size error .22 -> .11).
- SD 2012 USH was listed in coverage as reconciled, but its votes were never in the results file. It is filled now.
- South Dakota's export omits precinct names. Every sheet has the same row order, so `sd_2012_names()` names a county's
  rows by their presidential vote pair, using OpenElections' names. The votes are the state's. A legislative sheet that
  lists only part of a county stays at county level.

After this pass: 455 cells with votes, all reconciled. Third-party counts left: OpenElections 28, Harvard 6, and the ten
2012 president estimates from Dave's Redistricting (CT IL IN KY MO MS NE NY OR UT).

## Blank precincts and wrong counties (2026-12-20/21)

Statewide reconciliation cannot see a precinct with voters and no votes, or votes filed in the wrong county.
Two checks now look for both: `scripts/precincts/check_blanks.py` and `scripts/precincts/check_counties.py`.
All 2012-2015 cells built by `build_results_medsl.py` were rebuilt; 455 of 455 still reconcile.

- **Blanks.** Causes: counting a precinct as filled when only another office reached it; town lines pinned to part of a
  town; absentee lines spread over the few precincts matched. The largest remaining gap in any cell is 1.2% (NM 2012).
  A blank precinct now takes its part of a touching, clearly oversized neighbour.
- **Missouri 2012, 2014.** The OpenElections file puts St. Louis city under St. Louis County and the Kansas City board
  under no county, so 6.9% of the 2012 Senate vote sat in the wrong county. `missouri_cities()` corrects both and matches
  Kansas City's merged precincts to 2016's by the ward and precinct numbers they share (margin correlation .93).
- **Ohio 2012.** Franklin and Montgomery abbreviate town names differently in 2012 and 2016 (`_ohio_2012`). The 2016
  correlation dips (.918 to .908) because the old version was spread by 2016 weights; against Dave's 2012 it rises
  (.972 to .977; Franklin's mean margin error 8.5 to 1.6 points).
- **Reconcile** now also corrects county splits in 2012-2015 when the statewide sum is already right.
- **Kept from before this pass:** the Vermont legislature (2012, 2014), which the new rules made worse. Restore it again
  after any Vermont rebuild.
- **Left:** Alaska (the site's borough rows are estimates), and 0.2-0.7% in RI 2012/2014 (Bristol/Kent), ME 2012
  (Franklin) and VA 2012 president (Falls Church), where the county rows do not sum closely enough to the certified total.

## Mississippi recap sheets (2026-12-21)

Every Mississippi cell of 2012 (PRES, USS, USH), 2014 (USS, USH) and 2015 (GOV, SLDU, SLDL) now comes from the counties' own Official Recapitulation sheets, which are scans and faxes with no text. They replace Dave's 2012 president, OpenElections' 2012 Senate and 2015 governor, and county-level House, Senate and legislature cells.

Run order: `read_ms_recaps.py YEAR --write` → `split_official.py MS YEAR` → `build_results_medsl.py YEAR MS --variant official --only OFFICES` → `check_counties.py`, `check_blanks.py`, `check_placement.py` with MS. The OCR readings are kept in `raw/official/ms/ocr/` (`ocr_pdf.swift`), so no scan has to be read again.

- **Held to the certified county total.** Democrats, Republicans and the top two of each contest are solved cell by cell until the row equals the state's certified figure. Statewide sums are exact in all three years.
- **A right total is not proof.** Two misread cells can cancel out, and a "blank" filled from the remainder can hide a misreading. `read_ms_recaps.py` therefore compares with OpenElections' separate transcription; every conflict left on 2026-12-21 for a major candidate was looked at on the sheet. Figures and titles read by eye are in `scripts/precincts/ms_recap_fixes.json`.
- **OpenElections' errors found:** parties swapped in Harrison 2012 (all offices), Clay, Covington and Lafayette 2015 (governor); Scott 2014 House candidates shifted.
- **Not from the sheets:** Hinds 2012 and Choctaw, Madison, Tunica 2014 use their own forms; they rest on OpenElections' figures, which equal the certified totals.
- **Sheet and state disagree:** Clarke 2014 (Harper and Cochran 2 votes more on the sheet: taken off the largest precinct) and Simpson 2015 Senate 35 (sheet 6,621, certified 5,585: certified votes in the sheet's proportions).
- **Minor candidates** are checked by row total only; what does not add up is on the county line, and small misreadings between precincts can remain.
- 2015 sheets: Internet Archive copies of sos.ms.gov (the site refuses downloads).
- **Fixed on the way:** `mississippi_2015` had Jefferson and Jefferson Davis swapped for the 2015 legislature (the state prints "Jeff Davis" first).

Placement: matched by name 84% (2012), 90% (2014), 91% (2015). Correlation with 2016 president: 2012 PRES .974→.986, USS .978→.981; 2015 GOV .971→.980. The House, 2014 Senate and legislature cells correlate less than the old ones because those were county totals spread by 2016 votes.

## The last third-party cells (2026-12-21)

37 of the 41 cells that were still on OpenElections, Harvard or Dave's Redistricting are replaced, two of them (Illinois 2012) only in part. Supersedes the "Kept" lists above.

| State | Cells | Source / reader |
|---|---|---|
| IL 2014 | GOV, USS | State Board "Precinct Downloads by Jurisdiction", `illinois_precincts` |
| IL 2012 | PRES, USH (Cook County only) | Chicago Board of Elections and Cook County Clerk, `illinois_2012.py`; see below |
| KS 2014 | GOV, USH, USS | SOS precinct workbooks + four counties' own reports |
| MO 2012, 2014 | 2012 PRES, GOV, USH, USS; 2014 USH | SOS precinct extracts |
| NE 2012, 2014 | 2012 PRES, USS; 2014 GOV, USH, USS | SOS county workbooks |
| PA 2012, 2014 | 2012 PRES, USS; 2014 GOV, USH | Department of State precinct returns |
| SC 2014 | GOV, USS | `official_precincts_2012_2014.py` |
| UT 2012 | PRES | county canvasses, `utah_2012_president.py` |
| NY 2012, 2014 | 2012 PRES, USS; 2014 GOV; USH and legislature both years | county canvasses, `new_york_2012_2014.py`, `new_york_districts_2012_2014.py` |
| KY 2012 | PRES | clerks' recap sheets, `kentucky_2012_president.py`, `ky_2012_scans.json` |
| OR 2012, 2014 | 2012 PRES, USH; 2014 GOV, USS, USH; legislature both years | clerks' certified abstracts at the State Archives, `oregon_2012_2014.py`, `ocr_tiles.py` |
| ND 2012 | PRES, GOV, USH, USS | state export; OpenElections supplies the precinct code only, where all 8 vote counts agree (421 of 426), `north_dakota_2012.py` |
| CT 2012 | PRES | SOTS town results, `connecticut_2012_president.py` (the split inside a town is modelled) |

**Transcriptions as labels.** Where a state publishes only county figures, an existing transcription supplies precinct names, and its numbers are used only where the county's own document shows them; the rest of the certified total stays on the county line. Many of those county documents were read from the copies in OpenElections' source archive.

- **Kentucky 2012:** 90% of votes read by precinct. Codes renumbered before the 2016 map are dropped to county level (`still_there()`), leaving 76.5%. County level only: Ballard, Franklin, Graves, Green, Lincoln, Trigg, Whitley.
- **Oregon:** read by precinct: president 100%, House 99.5%, governor 99.98%, 2014 Senate 99.2%. A county is accepted when the transcription equals the certified total and three quarters of its figures stand on that contest's pages, or when the sheet was compared by eye (`EYE`). Figures corrected from the sheet are in `SHEET`. Grant 2014 comes from the county's own file (a report per precinct).
- **Oregon U.S. House 2014 and legislature 2012, 2014** (`by_district`): 2012 Senate and House 100% read by precinct (187 and 34 votes left over); 2014 U.S. House 97.6%, Senate 98.6%, House 97.6%. The state abstract gives each county's votes in each district; the transcription takes its office, district, party and names from there by surname, which corrects its wrong labels (Columbia HD31, Linn HD11, Lincoln CD5, Yamhill HD24, Buchal in CD3). Contests compared by eye are in `EYE2`, corrected figures in `FIX`. Multnomah's 2014 legislature is missing from the transcription and was read from the clerk's canvass into `or_2014_multnomah.json`; every column adds up to its printed total and the state's. County level only: Yamhill 2014, whose clerk filed county totals for these contests.
- **New York U.S. House and legislature 2012, 2014** (`new_york_districts_2012_2014.py`): the State Board's canvass gives each county's votes in each district and sets the district, party and names (by surname), which corrects the transcription's labels. New York City comes from the Board of Elections' files (2012 workbook, 2014 CSV per contest), Suffolk and Niagara (2012), Wayne and Onondaga (2012 House) from readers of their own files. Elsewhere a county's district is placed when (a) the county's document shows the transcription's party lines together inside that contest's section of the document, with each layout (row, column, a line per candidate) scored apart and accepted only when it covers 40% of the contest's votes (90% for two figures or fewer); then the whole contest is accepted if the transcription equals the certified total and three quarters of its votes are shown; or (b) the document's own table, whose columns add up exactly to the certified figure of every candidate (`read_table`; Greene House and Chemung Assembly 124 of 2012 are within 1% and read by their headings, `HEADED`). Test of the test: run against the other year's documents (`--control`), (a) and (b) place 0–5% of the votes. A party line typed under the opponent (Rensselaer AD108 2012; SD46 in Schenectady and Ulster 2014) is moved back when that makes both candidates equal the certified totals. Files running above the certified total (Kings 2012 by 0.4–4%, Suffolk House 2012 by 0.6%) are brought down to it in proportion: 22,915 votes in 2012 (18,127 of them in the city), 880 in 2014. County level only: in 2012 Orange, Oneida, Schenectady, Oswego, Jefferson, St. Lawrence, Clinton, Otsego, Fulton, Chenango, Delaware, Montgomery (Senate, Assembly, House 20), Madison, Wyoming, Franklin, Cayuga (Assembly), Schoharie, Seneca, Tompkins (Assembly), Lewis, Hamilton (accumulated totals only, scans, or a document that matches nothing); in 2014 Orange, Rockland (legislature), Oneida, Wyoming, Tompkins and Columbia (Assembly), Chemung (Assembly), Schoharie, Delaware (Assembly), Onondaga AD127 (transcription doubled). Herkimer Assembly 118 2012 stays at county level because the state's canvass row (953–2,668) does not match the county's 27 districts (3,340–7,889).
- **Illinois 2012:** the State Board has no 2012 precinct files (its page says so). Cook County, 38% of the vote, is official: all 152 contests, legislature included, equal the certified county votes. The other 101 counties are still Harvard's. Readable canvasses are held for 21 of them and confirm nearly every precinct in most. Not found: DuPage, Lake, Will and others; Kendall's site refuses downloads.
- **Harvard's Illinois slips, repaired in `illinois_2012.py`:** East St. Louis entered twice; St. Clair's Romney column repeating Obama's; Fulton's House columns mislabelled; Macon's Romney column shifted by a row; Crawford and Cumberland House rows on the wrong precincts; some 20 single-figure typos, each fixed only where the correction makes the county exact and fits the other contest. Lines missing or impossible (186) are estimated from the other contest.

**Kept (4 cells): Indiana 2012** PRES (Dave's) and GOV, USH, USS (OpenElections). The state publishes county totals and documents were found for only 33 of 92 counties, so replacing would lose precinct detail.

**Builder rule: votes piled on a few precincts.** Unmatched lines used to go to the precincts no other line had reached, however few. Detroit's 69,000 absentee votes of 2012 stood on one precinct, 44,000 of Pima County's likewise, and Multnomah's spilled into Clackamas. Now (2012-2015 only) when they exceed 2.5 times what those precincts could cast they go to the county's precincts that are short of votes, and town lines to the whole town. About 65 cells in AZ CO FL GA IA ID LA MD MI MT NE NM NY OH OK PA TN WA were rebuilt; each was kept only if it scored no worse against the 2016 president. ND 2012 state House scored worse and was put back: restore it after any rebuild of that cell. Leftovers are multi-member seats (NH, VT, WV) and a few precincts whose size really changed.

