# 2026 official results (first run)

Vote counts for every 2026 general-election race for U.S. Senate, governor, U.S. House, state house
and state senate, by candidate, statewide and by county, and by precinct where the state publishes
precincts. Nothing on the site reads these files yet.

```
npm run results-2026        # fetch.py (raw downloads, ~5 min) then build.py (~20 s)
```

Re-run only when asked: counts keep changing until certification, and each run overwrites the files.
A state listed `direct` in `sources.csv` always wins over civicAPI race by race, so refreshing civicAPI
never undoes a direct state's counts (WY's legislature, SD's HD-28B); if a direct download fails, that
state falls back to civicAPI and build_log.txt says so.

## Where the counts come from

Like Call the Map (callthemap.com/results/sources): every count is an official count. A state marked
`direct` in `sources.csv` is read from its election office's own export. Every other state, and any
race a direct file lacks, comes from [civicAPI](https://civicapi.org), which gathers the states' and
counties' official counts. The NYT/AP state-leg snapshot (`../results_2026_state_leg.csv`)
supplies the roster of expected races and a check column.

**One exception (user's call, 2026-11-12): AP fill-in.** A state-leg race that no official source
has, or that the official feed has at 0 votes while AP has a count, takes AP's counts from that
snapshot. These rows are NOT official counts. They have `source_kind` = `ap`, source
"AP via NYT (unofficial)", the `unofficial_ap` flag, AP's call as `called_winner`, statewide
figures only, and the snapshot time (2026-11-12 05:56Z) as `fetched_at`. The first run filled 756
races: AK 50, DE 52, MA 200, NH 227, VT 125 (no official source read), KY 61 and MI 39 (civicAPI at
0, also flagged `official_count_zero`), AR HD-8 special, LA HD-92 special. Replace them as each
state's own file is read. An official count with votes always wins.

**Certified counts for legislatures (2026-12-19).** `../results_2026_state_leg.csv` now records AP's
`certified` flag (scripts/fetch-nyt-state-leg-results.py). Once AP marks a race certified, AP carries
the state's certified count: in Ohio, AP's legislative counts equal the Secretary of State's official
canvass for every candidate in all 105 races compared. So:
  - An AP fill-in whose race AP has certified is `source_kind` = `certified`, source "AP certified
    count (via NYT)", flag `ap_certified` (in place of `unofficial_ap`). On 2026-12-19: 714 of 789
    fill-ins. Kansas's 75 were `ap` (AP had not certified Kansas); the same day the Kansas
    adapter began reading the Secretary of State's certified Official Vote Totals PDF for the Kansas
    House and the Senate specials, so every Kansas legislative race is now `direct` (toplines only).
  - A legislative race still on civicAPI (which stopped on 2026-11-28, before certification) whose
    count differs from AP's certified one takes AP's count, with civicAPI's county rows scaled per
    candidate to add up to it: source "AP certified count (via NYT); county rows scaled from
    civicAPI", flags `ap_certified` and `county_scaled`. 532 races on 2026-12-19.
  - Left on civicAPI: unopposed seats AP doesn't count (no certified figure from AP). (Illinois'
    legislature moved to the State Board's canvass on 2026-12-24, see below.)

**Illinois legislature and hand-entered official rows (2026-12-24).** Illinois is `direct` for its
State Senate and House of Representatives: the `il_sbe` adapter reads the State Board of Elections'
Official Canvass (`raw/direct/IL/official-canvass.pdf`, needs pdftotext), totals and counties, and stops
if any candidate's counties do not add up to the printed total. A write-in candidate keeps the printed
name with party "Write-in" and does not count as an opponent. Illinois' Senate, governor and U.S. House
races stay on the certified counts above. 108 of the 157 legislative totals changed (many were frozen
early on the feed, or at 0 for unopposed seats); no leader changed.
`../results_2026_official_rows.csv` holds official rows entered by hand, applied by `build.py` before
the runoff step: `total` rows replace a race's statewide lines (Mississippi House 77 special: the
certified first round; its runoff is on the special-election list, so the runoff file is not applied to
it), `county` rows replace a race's county rows and must add up to the race (Indiana House 7 and 21,
Senate 11; Nevada Assembly 39), and a `no_counties` row removes them (Nevada Senate 17, until the
state's page is downloaded by hand). `runoff_county` rows are the county rows of a legislative
special's runoff where the first round has none (Mississippi House 77): they must add up to the runoff on
the special-election list, and the race is flagged `counties_are_runoff`. Each row names its office and address.

**Reader cache (2026-12-27).** `build.py` keeps each state's reader result in
`.standard-work/results_2026_cache/` and re-reads only the states whose files or code changed (about 15
seconds; `RESULTS_2026_NO_CACHE=1` reads all). `precincts/{ST}.csv.gz` is rewritten only when its content
changes. See "The 2026 results build's reader cache" in `docs/data-standard.md`.

**Certified counts for Senate, governor and House (2026-12-18).** civicAPI stopped on 2026-11-28,
before most states certified, so its federal and governor counts were frozen short (New York's House
seats by up to 11%, Ohio's governor by 56,000 votes). User rule: the state-certified count comes first,
and the county rows must add up to it. A Senate, governor or House race still on civicAPI therefore
takes AP's certified count from `../results_2026_certified.json` (`scripts/build-results-certified.py`),
by the snapshot's merge rule: AP's named candidates replace the feed's counts, AP's write-in total
replaces the feed's write-ins when AP has one, and AP's county rows replace the feed's.
`source_kind` = `certified`, source "AP certified count (via NYT)". The first run moved 233 races
(+906,370 votes) and changed no leader. Run order: `fetch.py` → `build.py` →
`build-results-certified.py` → `build.py` again, since the certified file is read from the previous run.

| Adapter | States | Levels |
|---|---|---|
| `enhanced_voting` | AZ, GA, ID, WA (UT: county only) | state, county, precinct. WA: King County's precincts are empty in the export and come from the county's final precinct report (`fetch_wa_king`, `raw/direct/WA_king.csv`) |
| `ncsbe` | NC | precinct (summed up) |
| `mn_sos` | MN | precinct (summed up) |
| `hi_oe` | HI | precinct (summed up; county from the House district) |
| `il_sbe` | IL | state, county, from the official canvass PDF: U.S. Senate, governor, U.S. House (since 2026-12-26), State Senate and House. The attorney general, secretary of state, comptroller and treasurer pass through for `scripts/statewide/extract_2026_county.py` only |
| `ky_sbe` | KY | state, county, from the State Board's certification of vote totals (PDF): U.S. Senate, U.S. House (since 2026-12-26), State Senate and House |
| `co_sos` | CO | county (summed up); the certified candidate results workbook. Write-ins are named with their party. Added 2026-12-26 |
| `clarity` (WV) | WV | precinct (summed up); the state's results site. It omits the write-in lines AP's certified count carried in three races. Added 2026-12-26 |
| `va_elect` | VA | precinct (summed up); the Department of Elections' results CSV. A legislative seat on this ballot is a special. Added 2026-12-26 |
| `tn_sos` | TN | precinct (summed up); the precinct workbook (no governor in it: that race stays on the certified count). Added 2026-12-26 |
| `pa_dos` | PA | county (summed up); the results site's data address, one export per office (the user allowed this address on 2026-12-26; the front page refuses scripts). No state precinct file exists. Added 2026-12-26 |
| `ca_sos` | CA | county (summed up); the Statement of Vote workbook. Added 2026-12-26 |
| `totalresults` | AR, ND | state, county; the results site's JSON, read only once it says official. Added 2026-12-26 |
| `la_sos` | LA | parish (summed up); one CSV per race. Runoffs are not read. Added 2026-12-26 |
| `or_sos` | OR | county; the Abstract of Votes PDF; each table checked against its TOTALS line. Added 2026-12-26 |
| `mo_sos` | MO | county; the Official Results PDF read by word position; each table checked against its Total line; Kansas City's board is added to Jackson County. Added 2026-12-26 |
| `ms_sos` | MS | county; the Statewide Recapitulation Report PDF; U.S. Senate and U.S. House; each line checked against its TOTAL column. Added 2026-12-26 |
| `nj_doe` | NJ | county; the Division of Elections' Official List PDFs; U.S. Senate and U.S. House; each candidate checked against the stated Total. The documents carry no write-in line. Added 2026-12-26 |
| `results_export` | MT | state, county |
| `clarity` | SC | precinct (summed up); one Clarity ENR detail.xml per county; the state's recount election (`CLARITY_RECOUNTS` in fetch.py) replaces SC-02, HD-27, HD-89 |
| `wy_sos` | WY | precinct (summed up); the Secretary of State's official results zip (precinct-by-precinct workbook, each county's Total row checked). Added 2026-11-23: civicAPI had 46 uncontested legislative seats at 0 votes and no write-ins |
| `results_export_counties` | SD | precinct (summed up); ResultsExport.aspx, one postback per county (66 workbooks, TOTALS checked). The files print no party: civicAPI's party is taken for the matched name. Still titled "Unofficial" after the Nov 10 canvass; 74 of 75 races equal civicAPI to the vote, and HD-28B differs because civicAPI lacks Butte Precinct-20 (110 votes). Added 2026-11-23 |
| `clarity` (IA) | IA | precinct (summed up); 99 county detail.xml files; all 131 races equal the state canvass summary. Added 2026-11-30 |
| `al_sos` | AL | precinct (summed up); the Secretary of State's precinct zip, one workbook per county; absentee and provisional are county-wide units. civicAPI had unopposed legislative seats at 0 and AL-07 Jefferson about 3,100 above the state file. Added 2026-11-30 |
| `vt_sos` | VT | town (summed up); official bulk XML; replaces the AP fill-in for the legislature. Added 2026-11-30 |
| `me_sos` | ME | town (summed up); one workbook per office; CD-2 is first choices (ranked choice). civicAPI had most legislative races near 0. Added 2026-11-30 |
| `nm_sos` | NM | state (totals CSV), county (each sheet's TOTALS row), precinct; one precinct workbook per contest by postback. Masked cells ("*") read as 0 at precinct level. Added 2026-11-30 |
| `ri_boe` | RI | state (the feed's totals), precinct; Board of Elections results API, one request per town and contest, trimmed to raw/direct/RI.json. All 117 races equal civicAPI and their own precinct sums. Added 2026-11-30 |
| `results_export_counties` (NE) | NE | precinct (summed up); the same per-county postback as SD (93 workbooks, TOTALS checked). All 30 races equal civicAPI. Added 2026-11-30 |
| `ct_sots` | CT | polling place (summed up); the results site's report download (one CSV per chamber, own office only: the reports leak lines of other chambers). Fusion lines added to the candidate. All 193 contests equal the site's statewide totals. Added 2026-12-01 |
| `ma_sec` | MA | ward and precinct (summed up); the election statistics site, one CSV per contest (211, listed on the search page), TOTALS line as the state row. Replaces civicAPI and the AP fill-in for the legislature, so the 144 uncontested seats now carry votes. Governor's ticket (surnames only) mapped to the candidate by `MA_TICKET`; Unenrolled filed as Independent. Added 2026-12-02 |
| `md_sbe` | MD | precinct (summed up); the board's statewide precinct file, one column per counting stage, added. Governor's ticket cut to the first name; vote-for taken from the winners marked. Added 2026-12-05 |
| `ny_sboe`, `mi_sos`, `nh_sos`, `tx_sos`, `ak_doe`, `nv_sos`, `in_sos` | NY, MI, NH, TX, AK, NV, IN | files downloaded by hand from the state offices (NV: transcribed from the results page into `transcribed/NV.csv`); see "3.2" in `docs/data-standard.md`. Added 2026-12-26 |
| `oh_sos` | OH | county (summed up); the official canvass summary workbook, downloaded by hand (`raw/direct/OH.xlsx`). Write-ins are one line. Added 2026-12-27 |
| `nm_sos` (county workbooks) | NM | county; the FED, SW and LGX county workbooks' "Total" sheets, downloaded by hand, used in place of the precinct workbooks' masked TOTALS rows. The one masked cell is the state row less the other counties. Added 2026-12-27 |
| `fl_dos` | FL | county (summed up); the Division of Elections' tab-separated results file, downloaded by hand (`raw/direct/FL.txt`). Governor lines are tickets, joined in `candidate_names.csv`; write-ins are one line. Added 2026-12-27 |
| `ok_seb` | OK | state, county; the State Election Board's race and county exports, downloaded by hand (`raw/direct/OK/`); `level="precinct"` reads the precinct export. Added 2026-12-27 |
| `civicapi` | the other 28 states | state, county |
| AP fill-in (unofficial) | state legislatures of AK, DE, NH; KY/MI zeros | state only |

`sources.csv` also lists the direct sources not read yet (from Call the Map's page) with their URLs.

## Files

| File | One row per |
|---|---|
| `races.csv` | race: party totals, percentages, margin, leader, call, source, checks, flags |
| `candidates.csv` | race × candidate, statewide |
| `counties.csv` | race × county × candidate |
| `precincts/ST.csv.gz` | race × precinct × candidate (direct precinct states) |
| `county_senate_results_2026.csv`, `county_senate_special_results_2026.csv`, `county_governor_results_2026.csv`, `county_house_results_2026.csv`, `house_district_county_results_2026.csv` | the same county figures in the layout of the past-year files in `data-entry/` |
| `coverage.csv` | state × office: races expected, found, missing, source (AP fill-in shows as its own source), levels, largest check gap |
| `build_log.txt` | unmatched counties, skipped feed races, the largest check differences |

Keys: `office` (`senate`, `governor`, `house`, `state_house`, `state_senate`), `state`, `seat`, `special`.
House `seat` is the district number (at-large = 1). State-leg `seat` is the district as the state
numbers it, letter suffix kept (`34A`), with separately filed positions as `-P1`/`-P2` (WA).
Nebraska's unicameral is `state_senate`. `race_id` matches `../results_2026_seats.csv` for federal
and governor races, and is `ST-H-seat` / `ST-S-seat` (`-SP` for a special) for state-leg races.

`races.csv` columns follow `../house_past_results.csv`: `dem_votes` / `rep_votes` are party
totals (all candidates of that party, so a multi-member race sums its slate). `oth_votes` includes
write-ins. Percentages are of all candidate votes. `margin` is R−D in points, and `vote_margin` is
R−D in votes. `leader` is the top vote-getter(s), and `called_winner` is civicAPI's call (or AP's
for seats that weren't on the ballot). `contest` is `contested`, `uncontested`, `same_party` or
`not_on_ballot`. `not_on_ballot` marks an unopposed seat that FL, OK and AR don't print, or that
HI settled in its primary. Those rows have no counts, just AP's name.
In the AP-filled chambers, unopposed races that AP doesn't count are at 0 votes, flagged
`ap_no_count` (DE 21, MA 143, NH 32, VT 45). Those states do count them; the official file will.

## Checks and flags

- `check_civicapi_*`: a direct source's total against civicAPI's for the same race.
- `check_ap_*`: the state-leg total against AP's snapshot of 2026-11-12 05:56Z. Positive gaps
  are mostly later counting (CA, OR, MD, UT, WA).
- `flags`:
  - `zero_votes`: the source has the race at 0.
  - `behind_ap`: more than 1% under AP.
  - `county_sum_off(±x%)`: county rows don't add up to the topline.
  - `no_counties`: the topline has votes but no county rows.
  - `feed_counties_all_zero`: civicAPI sent counties at 0, so they were dropped.
  - `precincts_incomplete`: precinct rows cover under 99% of the vote.
  - `differs_from_civicapi`
  - `unofficial_ap`: counts are AP's, not an official source's.
  - `ap_certified`: counts are AP's after AP marked the race certified (the state's certified count).
  - `county_scaled`: county rows are civicAPI's, scaled per candidate to the certified count.
  - `official_count_zero`: the official feed had the race at 0, so AP's counts were used.
  - `ap_no_count`: an unopposed race in an AP-filled chamber that AP didn't count.

## Known gaps (2026-11-12 run)

- **No official source read yet for state legislatures in AK, DE, MA, NH, VT** (civicAPI has
  none; MA's electionstats has only specials so far; NH 403s scripts; AK's results files 404).
  These are AP fill-in for now (see above). Their federal and governor races are official, from civicAPI.
- **civicAPI state-leg counts at 0** in KY (61 races) and MI (39 races), now AP fill-in. They
  need the states' own files.
- AP's DE HD-11 total is 2 votes over its own candidate list. We use the candidate sum.
- civicAPI behind AP in parts of ME and NY (Long Island) state-leg races, and TX SD-22.
- civicAPI county rows short for IN-02 (−40%), OK-02 (−5%), SD (−0.7%). The toplines are right.
  State-leg county rows are missing where civicAPI sends counties at 0 (WI, MO, OK, TN, IL, AL, WY).
- WA precincts: King County's are blank in the state file, and Snohomish and Pierce are partial, so 50
  WA races carry `precincts_incomplete`. WA's county figures are complete.
- AK reports the 2019 census areas Chugach (02063) and Copper River (02066), not Valdez-Cordova
  (02261) as in the past-year files.
- OR runs MT's export platform, but its export is statewide XML with no counties, so it stays on civicAPI.
