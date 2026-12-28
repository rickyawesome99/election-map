// States whose November 3, 2026 general election results are certified. Hand-kept: add a state when its
// certifying body signs off (date = the day of that vote or signature, from the source linked).
//
// Readers:
//   app/precincts/page.tsx        shows a state's 2026 precinct results only once it is listed here
//                                 (or in SHOWN_EARLY_2026 below: uncertified states shown on request)
//   app/audit/precincts/page.tsx  the "2026 certification" section
//
// The precinct rows themselves come from data-entry/results-2026/precincts/{ST}.csv.gz (npm run results-2026)
// or a state adapter in scripts/precincts/split_official.py; re-read them after certification so the
// figures on the map are the certified ones.

export type Certification = {
  date: string; // YYYY-MM-DD
  body: string; // who certified
  source: string; // where we read that it happened
  note?: string;
};

export const CERTIFIED_2026: Record<string, Certification> = {
  IN: {
    date: "2026-12-27",
    body: "Indiana Election Division (results site export)",
    source: "https://enr.indianavoters.in.gov/site/index.html",
    note: "Treated as certified by the site owner's ruling of 2026-12-27: the date is that ruling's, not a canvass date. The results site's own setting still read not certified on Dec 17.",
  },
  NH: {
    date: "2026-12-27",
    body: "New Hampshire Secretary of State (town and ward workbooks)",
    source: "https://www.sos.nh.gov/2026-election-details",
    note: "Treated as certified by the site owner's ruling of 2026-12-27 (any state file supplied is certified): the date is that ruling's, not a canvass date. No certification notice was found; recounts and the Ballot Law Commission's decision are in the figures.",
  },
  NY: { date: "2026-12-09", body: "State Board of Elections", source: "https://www.nny360.com/news/statenews/state-board-of-elections-certifies-2026-results-constantino-wins-ny-21-by-1-03-points/article_93367625-b7ba-5dc7-b2cf-62a6fb35680e.html" },
  TX: { date: "2026-12-04", body: "Governor (statement of canvass)", source: "https://www.sos.texas.gov/sites/default/files/form-library/documents/governor-statement-of-canvass-nov-3-2026-general-elec.pdf" },
  SD: { date: "2026-11-10", body: "State Canvassing Board", source: "https://www.congresscountdown.com/info/election-certification" },
  WY: { date: "2026-11-10", body: "State Canvassing Board", source: "https://www.congresscountdown.com/info/election-certification" },
  SC: { date: "2026-11-11", body: "State Board of Canvassers", source: "https://www.congresscountdown.com/info/election-certification" },
  ND: {
    date: "2026-11-18",
    body: "State Canvassing Board",
    source: "https://www.valleynewslive.com/2026/11/18/north-dakota-canvassing-board-certifies-2026-election-results-one-house-race-qualifies-recount/",
    note: "One state House race qualified for a recount.",
  },
  MN: {
    date: "2026-11-19",
    body: "State Canvassing Board",
    source: "https://www.sos.mn.gov/about-the-office/news-room/state-canvassing-board-certifies-results-of-the-2026-general-election/",
    note: "Recounts pending in CD-1 and Senate District 4; the SD-32A recount is certified by Anoka County on Nov 24.",
  },
  GA: {
    date: "2026-11-20",
    body: "Secretary of State",
    source: "https://www.forsythnews.com/news/politics/its-official-raffensperger-certifies-nov-3-election-results-in-georgia/",
    note: "Reported as certified on Friday; Nov 20 was the statutory deadline.",
  },
  AZ: { date: "2026-11-23", body: "Governor, Secretary of State and Attorney General (state canvass)", source: "https://azmirror.com/2026/11/23/arizona-certifies-its-2026-midterm-election-results" },
  MI: {
    date: "2026-11-23",
    body: "Board of State Canvassers",
    source: "https://michiganpublic.org/politics-government/2026-11-23/michigan-certifies-november-election-results-after-record-breaking-turnout",
  },
  UT: { date: "2026-11-23", body: "State Board of Canvassers", source: "https://www.yahoo.com/news/politics/articles/utah-2026-election-results-certified-004859105.html" },
  ID: {
    date: "2026-11-24",
    body: "State Board of Canvassers",
    source: "https://www.yahoo.com/news/politics/articles/board-canvassers-certifies-idaho-general-011259881.html",
    note: "Latah County was asked to review a result-reporting discrepancy. The SoS results file read on Nov 25 is byte-identical to the one built on Nov 23.",
  },
  NM: {
    date: "2026-11-24",
    body: "State Canvassing Board",
    source: "https://sourcenm.com/2026/11/25/new-mexico-certifies-nov-3-election-results/",
    note: "Read Nov 30 from the Secretary of State's precinct exports. Cells under the state's privacy threshold are masked there, so precincts add up 20 to 55 votes short of each statewide candidate's certified total.",
  },
  NC: {
    date: "2026-11-24",
    body: "State Board of Elections",
    source: "https://www.wral.com/news/nccapitol/north-carolina-elections-results-certify-november-24/",
    note: "5-0 vote; House District 62, under recount, was left out. Precinct file re-read Nov 30 (the State Board reposted it that day; 24 races moved by 1 to 17 votes).",
  },
  HI: {
    date: "2026-11-24",
    body: "Office of Elections",
    source: "https://elections.hawaii.gov/election-results/",
    note: "No certification vote is held; the results page lists the reports as certified, last updated Nov 24. The precinct file read Nov 28 is byte-identical to the one posted on Nov 30.",
  },
  IA: {
    date: "2026-11-24",
    body: "State Board of Canvass",
    source: "https://iowacapitaldispatch.com/2026/11/24/state-of-iowa-certifies-2026-election-results-with-no-changes-from-unofficial-results/",
    note: "Certified with no changes. Read Nov 30 from the 99 county precinct files; all 131 races equal the state's Nov 24 canvass summary to the vote.",
  },
  VT: {
    date: "2026-11-10",
    body: "Canvassing committee",
    source: "https://www.mynbc5.com/article/committee-certifies-vt-record-breaking-midterm-results/74392260",
    note: "Town level, Vermont's finest unit (split towns by House district part), from the Secretary of State's official results file of Nov 17.",
  },
  AL: {
    date: "2026-11-23",
    body: "State Canvassing Board",
    source: "https://aldailynews.com/officials-certify-election-results-set-recount-for-east-alabamas-senate-district-10/",
    note: "Senate District 10 left out pending an automatic recount. The Secretary of State's precinct file is dated Nov 16, a week before the canvass; absentee and provisional ballots are county-wide and spread over the county's precincts.",
  },
  ME: {
    date: "2026-11-23",
    body: "Secretary of State",
    source: "https://mainemorningstar.com/2026/11/23/certified-election-results-affirm-record-turnout-expanded-democratic-majorities-in-legislature/",
    note: "Town level, Maine's finest unit, from the Secretary of State's final workbooks. The 2nd Congressional District shows first choices; it was decided by ranked choice.",
  },
  RI: {
    date: "2026-11-24",
    body: "Board of Elections",
    source: "https://news.ballotpedia.org/2026/11/25/rhode-island-voters-reject-bond-measures-for-the-first-time-in-20-years/",
    note: "Read Nov 30 from the Board of Elections results feed, marked official. Every race's precincts add up to its statewide total exactly; early and mail ballots are under the voter's own precinct.",
  },
  NE: {
    date: "2026-11-30",
    body: "Board of State Canvassers",
    source: "https://www.ketv.com/article/nebraska-election-results-certified-auditor-objection/74566943",
    note: "Certified over the state auditor's objection about Cedar County procedures. Read Nov 30 from the Secretary of State's county exports, still titled Unofficial that night; every race equals the totals already held. The legislature is nonpartisan: candidates take the affiliation on file.",
  },
  CT: {
    date: "2026-11-25",
    body: "Secretary of the State, Treasurer and Comptroller (Board of Canvassers)",
    source: "https://ctnewsjunkie.com/2026/11/25/ct-officials-complete-election-canvas-declare-winners-duly-elected/",
    note: "The Nov 25 canvass covers U.S. House and the General Assembly; governor and the other statewide offices are due by Dec 3. Read Dec 1 by polling place from the Secretary of the State's results site, whose towns were still marked Unofficial Results; all 193 contests equal the site's statewide totals.",
  },
  MA: {
    date: "2026-12-01",
    body: "Governor and Governor's Council",
    source: "https://www.wwlp.com/news/massachusetts/turnout-in-midterm-elections-clocked-in-at-under-53/",
    note: "Read Dec 2 from the Secretary of the Commonwealth's election statistics site, one file per contest by ward and precinct; all 211 contests equal the state's totals.",
  },
  OH: {
    date: "2026-12-04",
    body: "Secretary of State",
    source: "https://www.ohiosos.gov/office/media-center/categories/press-releases/2026-12-04",
    note: "All 88 counties, read Dec 13 from the Secretary of State's official canvass by precinct; every candidate's precincts add up to the state's printed total. Write-in candidates have no precinct figures in the file. From Nov 26 to Dec 13 the page showed 15 counties read from the county boards' own canvass files.",
  },
  MD: {
    date: "2026-12-03",
    body: "Board of State Canvassers",
    source: "https://thebaynet.com/maryland-certifies-2026-election-results-making-question-3-redistricting-win-official/",
    note: "Federal and statewide offices; the State Board of Elections release is dated Dec 3. Read Dec 5 from the board's statewide precinct file, early, election-day, mail and provisional votes added together; the governor's total equals the board's results page.",
  },
  WA: {
    date: "2026-12-03",
    body: "Secretary of State",
    source: "https://mynorthwest.com/mynorthwest-politics/washington-election/4307739",
    note: "Read Dec 5 from the Secretary of State's export of Dec 4. The export lists King County's precincts with no votes, so King comes from the county's own final precinct report, whose totals equal the state's. About 80% of votes sit on their own precinct; Snohomish, Yakima, Cowlitz and Lewis print precinct names the map cannot place and are spread within the county.",
  },
  LA: {
    date: "2026-11-17",
    body: "Secretary of State (promulgation)",
    source: "https://voterportal.sos.la.gov/ElectionResults/ElectionResults/Data?blob=ElectionDates.htm",
    note: "No report of the promulgation was found: the Secretary of State's results service marks the Nov 3 election official, and Nov 17 is the statutory day. U.S. Senate and U.S. House only, read Dec 13; every race equals the totals already held. Early and provisional votes, 36% of the total, are parish-wide and spread over the parish's precincts. A party with several House candidates is shown as one line; districts 5 and 6 went to a Dec 12 runoff, which is not shown.",
  },
  AR: {
    date: "2026-11-24",
    body: "Secretary of State",
    source: "https://governor.arkansas.gov/news_post/governor-sanders-declares-results-of-the-november-3rd-congressional-elections/",
    note: "The governor's Nov 24 proclamation cites the certification; the day it was signed was not found. Read Dec 13 from the Secretary of State's results file, marked official, absentee and early votes under the voter's own precinct. The file leaves out eleven legislative districts that sit inside one county (House 9, 19 to 23, 84, 85, 91; Senate 30, 31).",
  },
  DE: {
    date: "2026-11-10",
    body: "Commissioner of Elections",
    source: "https://www.thegreenpapers.com/G26/DE",
    note: "The date is a third-party tracker's; no state notice was found. Read Dec 13 from the Department of Elections file by election district, marked OFFICIAL RESULTS, with absentee and early votes under the voter's own district; all 54 races equal the totals already held.",
  },
  TN: {
    date: "2026-11-23",
    body: "County election commissions; Secretary of State",
    source: "https://sos.tn.gov/elections/results",
    note: "No report of the state certification was found: Nov 23 is the day county certifications were due, and the Secretary of State has posted the Results by Precinct workbook read here on Dec 13. U.S. Senate, U.S. House and the legislature; the governor's race is canvassed by the General Assembly in January and is not in the file. Early and absentee votes are under the voter's own precinct.",
  },
  MS: {
    date: "2026-11-30",
    body: "Secretary of State",
    source: "https://www.sos.ms.gov/Content/documents/Elections/results/Statewide%20Recapitulation%20Report2026.pdf",
    note: "The Secretary of State's statewide recapitulation is headed official results and names no certification day; Nov 30 is the day the file was made. The state posts no precinct file, only each county's scanned recap sheets. Read Dec 17 from the OpenElections transcription of those sheets: U.S. Senate and U.S. House, all 82 counties, every candidate's total equal to the state's.",
  },
  WV: {
    date: "2026-12-03",
    body: "County boards of canvassers; Secretary of State",
    source: "https://results.enr.clarityelections.com/WV/127496/",
    note: "No notice of the state certification was found: Dec 3 is the day county certifications were due, and the Secretary of State's results site is headed Official Results (last updated Dec 14). Read Dec 17 from its county files, all 55: U.S. Senate, U.S. House, State Senate and House of Delegates, absentee and early votes inside each precinct. All four offices equal the totals already held.",
  },
  OK: {
    date: "2026-11-10",
    body: "State Election Board",
    source: "https://oklahoma.gov/elections/elections-results/election-results/2026-election-results/november-general-election.html",
    note: "No report of the certification was found: the board said it would certify Nov 10 and its page is headed Official Results. Read Dec 13 from the board's precinct-level export; all five offices equal the totals already held.",
  },
  KY: {
    date: "2026-11-23",
    body: "State Board of Elections",
    source: "https://elect.ky.gov/results/2020-2029/Documents/2026%20General%20Certification%20of%20Vote%20Totals%20Final.pdf",
    note: "The board has posted its Official Certification of vote totals; the document is undated, and Nov 23 is the statutory day. Read Dec 13 from the county recap sheets the board posts, 115 of 120 counties: Breathitt and Rowan are not posted, Lee's is a county summary, Magoffin's holds only a city election and Robertson's is the May primary. Calloway, Marshall, Kenton and Knox report fewer, combined precincts than the map has. Mail-in and early votes are under the voter's own precinct.",
  },
  // Certified, no 2026 precinct rows loaded yet.
  FL: { date: "2026-11-17", body: "Elections Canvassing Commission", source: "https://flaccb.org/news/general-election-results-certified", note: "The state's combined precinct file is not posted yet, so this is read county by county (Dec 18) from the Supervisors of Elections' own results sites: 65 of 67 counties, U.S. Senate (special), governor, U.S. House and the Legislature. Osceola and Pinellas are missing (their sites refuse automated requests). Orange redrew its precincts and ten small counties name precincts by polling place, so those are spread county-wide as estimates. Martin withholds cells under 30 votes. Miami-Dade has no precinct figures for U.S. House District 27 (recount). County sums are within about 500 votes per party of the certified statewide totals for the counties read." },
  AK: { date: "2026-11-23", body: "Division of Elections", source: "https://www.adn.com/politics/2026/11/23/division-of-elections-certifies-alaska-election-results/" },
  NV: {
    date: "2026-11-24",
    body: "Secretary of State and Supreme Court justices (state canvass)",
    source: "https://www.nvsos.gov/elections/election-information/voter-id-implementation",
    note: "The Secretary of State's own page gives the date; no news report of the canvass was found.",
  },
  CO: { date: "2026-11-27", body: "Secretary of State", source: "https://www.coloradosos.gov/pubs/newsRoom/pressReleases/2026/PR20261127GeneralCertified.html" },
  WI: { date: "2026-11-30", body: "Elections Commission chair", source: "https://www.wmtv15news.com/2026/11/30/wisconsin-elections-commission-certifies-november-election/", note: "Read Dec 17 from the commission's Ward by Ward Report, a workbook made Nov 30: governor, U.S. House and the Legislature by reporting unit (one ward or several), absentee votes inside each. Every sheet adds to its printed office total. No U.S. Senate race." },
  PA: { date: "2026-12-08", body: "Secretary of the Commonwealth", source: "https://pa.gov/agencies/dos/newsroom/secretary-certifies-2026-general-election-results-" },
  VA: { date: "2026-12-07", body: "State Board of Elections", source: "https://www.wdbj7.com/2026/12/07/virginia-board-elections-certifies-2026-midterm-election-results/", note: "Recount petitions are due Dec 17. U.S. Senate and U.S. House, read Dec 13 from the Department of Elections statewide precinct file, marked official Dec 7; absentee and early votes are under the voter's own precinct." },
  OR: { date: "2026-12-10", body: "Secretary of State", source: "https://apps.oregon.gov/oregon-newsroom/OR/SOS/Posts/Post/secretary-read-certifies-2026-general-election-verifying-record-turnout" },
  CA: {
    date: "2026-12-11",
    body: "Secretary of State",
    source: "https://www.sos.ca.gov/administration/news-releases-and-advisories/2026-news-releases-and-advisories/california-secretary-state-shirley-n-weber-phd-has-certified-results-november-3-2026-general-election",
    note: "The release is dated Dec 11 and does not give the day of signature.",
  },
  KS: { date: "2026-12-01", body: "State Board of Canvassers", source: "https://kansasreflector.com/2026/12/01/kansas-officials-certify-november-election-outcomes-after-close-race-audits-tweak-totals/", note: "U.S. Senate, U.S. House and governor, read Dec 13 from the Secretary of State's precinct workbooks; totals equal the Official Vote Totals. The Kansas House workbook was not posted yet. One small Johnson County precinct is redacted by the state." },
  MO: {
    date: "2026-12-04",
    body: "Board of State Canvassers",
    source: "https://www.sos.mo.gov/default.aspx?PageId=10693",
    note: "Precincts are read from county and city election offices' own files; counties without a posted file carry their certified totals as estimates.",
  },
  NJ: {
    date: "2026-12-02",
    body: "Board of State Canvassers",
    source: "https://www.nj.gov/state/assets/pdf/meeting-notice/njelections/njelections-bosc-2026-1202-meeting-notice.pdf",
    note: "The board's notice sets the Dec 2 meeting to certify U.S. Senate and the twelve U.S. House seats; the Division of Elections' official lists are dated the same day. Precincts are read from the county clerks' files.",
  },
  IL: {
    date: "2026-12-04",
    body: "State Board of Elections",
    source: "https://capitolnewsillinois.com/news/midterm-election-turnout-was-average-in-illinois/",
    note: "The report of Dec 9 says the board certified 'on Friday', which is Dec 4; the board's own site refused the read. Precincts are read from the election authorities' own files, over 80% of the vote; the other counties carry their certified totals as estimates.",
  },
  MT: {
    date: "2026-11-30",
    body: "Board of State Canvassers",
    source: "https://montanafreepress.org/2026/12/03/how-montanans-voted-2026-by-precinct/",
    note: "The report of Dec 3 says the final canvass was certified and released that week; Nov 30 is the day the canvass was scheduled and the statutory day, not read from the canvass itself (the Secretary of State's site refused the read). Precincts are the state's exports for all 56 counties.",
  },
};

/**
 * States shown on the precinct page BEFORE the state certifies, by the site owner's decision. `note` says
 * what the rows are, and appears on /audit/precincts. Move the state to CERTIFIED_2026 when it certifies.
 */
export const SHOWN_EARLY_2026: Record<string, { since: string; note: string }> = {};

/** True when a state's 2026 precinct results are on the precinct page. */
export const shows2026 = (abbr: string): boolean => Boolean(CERTIFIED_2026[abbr] || SHOWN_EARLY_2026[abbr]);

/** As-of date for the list above. */
export const CERTIFIED_2026_AS_OF = "2026-12-28";
