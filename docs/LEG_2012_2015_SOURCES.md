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
| OR 2012, 2014 H, S | reconciled | county | SOS abstract of votes (archive records 6873690, 6873735); 2012 replaces the OpenElections file |
| NY 2012, 2014 H, S | reconciled | county | SBE certified returns (2012 PDFs, 2014 xlsx); fusion lines under the major party; Scattering = write-in |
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


