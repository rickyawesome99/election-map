// Hand rulings on whether two state legislative candidate spellings are one person, for the pairs
// the automatic rules in lib/stateLegCandidateIdentity.ts cannot settle. The review list they come
// from is written by scripts/audit-state-leg-candidate-identity.ts.
//
// Each entry: [state, spelling, other spelling, why]. Spellings exactly as the data carries them.
// MERGE joins the two even with no seat link (and over a name rule, so be sure); SPLIT keeps two
// apart that the rules would join.

export type IdentityRuling = [abbr: string, a: string, b: string, note: string];

// Works across surnames too (a married or hyphenated name). Where the spelling itself is simply
// wrong, fix it at the source instead, as was done for Ohio's "Kristina Daleyroegner" (2016/2018
// results, now "Kristina Roegner", 2026-10-12).
export const STATE_LEG_IDENTITY_MERGE: IdentityRuling[] = [
  ["VA", "R. Lee Ware Jr.", "Lee Ware", "Delegate R. Lee Ware Jr. goes by Lee (HD-65/72); held apart by the first-name rule (user ruling 2026-10-21)"],
  ["VA", "Robert Lee Ware Jr.", "Lee Ware", "the same delegate's full name (HD-65 2019/2021); user ruling 2026-10-21"],
  // 2026-10-21 review of the 64 no-seat-link pairs, each researched individually (Ballotpedia /
  // state archives / local press; town of residence, occupation, age); the note names the evidence.
  ["AZ", "Don Hawker", "Donald Hawker", "Tempe retired programmer, Old Dominion math BS; LD18 2020 and LD8 2026 both cover Tempe"],
  ["CT", "Andrew R. Lockwood", "Andrew Lockwood", "Andy Lockwood ran HD-39 New London as a petitioning candidate in 2016, moved to Norwich and ran HD-46 as the Republican in 2018 (The Day)"],
  ["CT", "Dave Yaccarino", "David W. Yaccarino", "HD-87 North Haven Republican, one person on the roster and the 2018/2024 ballots (Dave vs David tripped the first-name rule)"],
  ["CT", "Dave Yaccarino Sr.", "David W. Yaccarino", "the same HD-87 Republican as filed for 2026; his son Dave Yaccarino Jr. (D, HD-99 2020) stays apart"],
  ["DE", "Daniel Zitofsky", "Dan Zitofsky", "Navy corpsman turned NYPD officer turned real-estate investor; Middletown HD-8 2018/2020, moved to Sussex for HD-4 2026 (same @danforstaterep account)"],
  ["FL", "Ashley Elizabeth Herrmann", "Ashley Herrmann", "Floridian Press: the 2026 HD-69 Democrat lost HD-49 to Kincart Jonsson in 2024"],
  ["FL", "Imtiaz Ahmad Mohammad", "Imtiaz Mohammad", "Imtiaz 'Andy' Mohammad, Broward salon owner; ran HD-119 as a Democrat in 2020, switched parties for SD-37 2024 and HD-103 2026"],
  ["FL", "Lisa Stortstrom", "Lisa Marie Stortstrom", "one iVoterGuide profile for HD-74 2020 (Sarasota) and HD-85 2024 (St. Lucie); same water-policy platform"],
  ["HI", "Jonathan P. Kennealy", "Jonathan Kennealy", "Hilo-born veteran, age 40 in the 2022 HD-6 Kona profile and 44 in the 2026 HD-2 Hilo profile"],
  ["ME", "Luke Dylan Jensen", "Luke Jensen", "Lewiston School Committee member; HD-61 2018 as an independent, HD-96 2026 as a Democrat (one BallotReady profile)"],
  ["ME", "Mark Walker", "Mark L. Walker", "Hallowell mayor, SD-14 2020 vs Bellows; moved to Naples for HD-84 2022-26 (legislature profile + Wikipedia)"],
  ["ND", "Ben Hanson", "Ben W. Hanson", "Benjamin Warren Hanson, District 16 rep 2012-16 (West Fargo), then one of two Ben Hansons on the 2020 District 46 ballot"],
  ["ND", "Lukas A. Maughan", "Lukas Maughan", "one Ballotpedia/BallotReady profile (Fargo North HS, MSUM paralegal) for D45 2018 and D43 2026"],
  ["NH", "Ben Baroody", "Benjamin Baroody", "Benjamin C. Baroody, Manchester realtor, House 1992-2012 and 2014-; Hills 43 / 39 / 16 are all his Manchester wards"],
  ["NH", "Benjamin C. Baroody", "Benjamin Baroody", "same Manchester representative, 2018-2024 ballots vs the 2026 filing"],
  ["NH", "Bill Obrien", "Bill O'Brien", "former Speaker William L. O'Brien: moved Mont Vernon to Nashua Ward 9 (Hills 36, 2020), now Manchester (Hills 40, 2026; Citizens Count address)"],
  ["NH", "Claude Bongambe", "Claude Lompufu Bongambe", "Concord Ward 9 Republican, lost to Kris Schultz in both Merrimack 18 (2020) and the Merrimack 29 floterial (2024)"],
  ["NH", "Heather Ledoux", "Heather A. Ledoux", "Litchfield Democrat; Hills 20 was the Litchfield seat and Hills 44 the Litchfield + Manchester 8/9 floterial (one NHPR record)"],
  ["NH", "Jack B. Flanagan", "Jack Flanagan", "Brookline former majority leader; Hills 26 2018 and Hills 45 (Brookline/Hollis/Mason) 2024-26"],
  ["NH", "John William Winter", "John W Winter", "Walpole; Cheshire 5 2022 and the Cheshire 15 floterial 2024 (Keene Sentinel prints the full name both years)"],
  ["NH", "Justin G Packard", "Justin Packard", "Seabrook budget committee; Rockingham 30 (Seabrook) 2024 and the Rockingham 40 floterial 2026"],
  ["NH", "Kathleen M. Martins", "Kathleen Martins", "Hooksett former representative; Merrimack 24 / 10 / 27 are all Hooksett seats"],
  ["NH", "Kendall A. Snow", "Kendall Snow", "Manchester social worker, Hills 42 2014-16 then Hills 19 2018-22 (Ballotpedia one page)"],
  ["NH", "Kirk D. McConville", "Kirk McConville", "Manchester Ward 6 (Hills 13, the old 43 floterial, the new 39 floterial); ex-Navy SEAL accountant"],
  ["NH", "Matthew John Santonastaso", "Matthew Santonastaso", "Jaffrey; Cheshire 14 2020, served 2022-24, Cheshire 13 2026"],
  ["NH", "Maxine Mosley", "Maxine B Mosley", "Manchester Ward 6 retired school counselor; Hills 16 base seat and the Hills 39 floterial"],
  ["NH", "Michael E. Thornton", "Michael Thornton", "Milford veteran and business owner; Hills 23 / 43 / 37 are all Milford seats (one Ballotpedia page)"],
  ["NH", "Mike Thornton", "Michael Thornton", "the same Milford Republican's 2020 ballot spelling"],
  ["NH", "Natalie J. Wells", "Natalie Wells", "Warner; Merrimack 25 2016-20 and Merrimack 8 2024-26 (Citizens Count notes her earlier service)"],
  ["NH", "Pamela Coughlin", "Pamela D Coughlin", "Amherst former Register of Deeds; lost to Megan Murray in Hills 22 (2020) and the Hills 37 floterial (2024), one NHPR record"],
  ["NH", "Raymond Plante", "Ray Plante", "Dunbarton airline pilot; Merrimack 23 (Bow/Dunbarton) 2020, Merrimack 27 2024-26"],
  ["NH", "Tom Lukacz", "Thomas Lukacz", "Portsmouth Ward 1; Rockingham 25 2018 and the Rockingham 30 floterial 2020 (one Ballotpedia page)"],
  ["NH", "William M. Marsh", "Bill Marsh", "Rep. William Marsh of Brookfield left the GOP in Sept 2021 and ran SD-3 as a Democrat in 2022 and 2024"],
  ["NJ", "Patricia A. Johnson", "Patricia \"Pat\" Johnson", "Pat Johnson lived in Lawrence for the 2021 LD-15 Assembly run, moved home to Hamilton for the 2023 LD-14 Senate run (NJ Globe)"],
  ["NY", "Ruben D. Cruz II", "Ruben Cruz II", "Richmond Hill, Queens; SD-16 2022, AD-24 2024, AD-38 2026 (Queens Ledger)"],
  ["OH", "Katie Oneill", "Katie O'Neill", "environmental attorney, Chagrin Falls native who moved to Nelsonville for HD-94 2020 and ran SD-18 2024 (one Ballotpedia page)"],
  ["OR", "Michael Newgard", "Michael Steven Newgard", "Clackamas County Guard pilot; HD-41 2020 and HD-40 2024 (Capital Chronicle cites the 2020 run)"],
  ["RI", "Barbara Quigley", "Barbara J. Quigley", "registered nurse, one Ballotpedia/BallotReady profile for SD-15 2022 and HD-22 2026; no second Barbara Quigley in RI sources"],
  ["SD", "Bryan J. Breitling", "Bryan Breitling", "former District 23 senator (Miller) who moved to rural Dell Rapids in 2022 and runs District 25 as an independent in 2026 (SDPB)"],
  ["UT", "V. Lowry Snow", "Lowry Snow", "the HD-74 St. George representative's 2016/2018 and 2020 ballot spellings"],
  ["VT", "Charles Wilson", "Charles W. Wilson", "Lyndon painting contractor; Caledonia Senate 2020, Caledonia-3 2022"],
  ["VT", "John A. Lyddy", "John Lyddy", "Whitingham; Windham Senate 2020, Windham-6 2022 (one VT archive record)"],
  ["VT", "Maryse B. Dunbar", "Maryse Dunbar", "Essex nurse; Chittenden 8-1 2020 and Chittenden-23 2022 (one VT archive record)"],
  ["VT", "Phil Baruth", "Philip Baruth", "the Chittenden Central senator; the 2026 retirement list had him under Bennington (fixed at the source)"],
  ["WA", "Mark A. James", "Mark James", "Marysville city councilman; Marysville moved from the 44th to the 38th in the 2022 redistricting"],
  ["WV", "Stephen Thomas Smith", "Stephen Smith", "Parkersburg Libertarian, District 12 in 2022 and 2026 (Wood County candidate lists)"],
  // 2026-12-08, Project 2012: the review pairs the 2012–2015 names added, each researched individually; the note names the evidence.
  ["AR", "Debra M. Hobbs", "Debra Hobbs", "News from the States 2026 race preview: independent HD-45 challenger to Rep. Pilkington is \"former Rep. Debra Hobbs\"; Ballotpedia: Debra Hobbs was the Republican HD-94 member 2009-2015."],
  ["CA", "Charlotte Svolos", "Charlotte A. Svolos", "Wild Rivers Outpost (Mar 2020) profile of the AD-2 candidate: Del Norte High special-ed teacher who moved from Torrance about five years earlier and ran for State Senate against Rod Wright in 2012."],
  ["CT", "Joanne T. Romano", "Joanne Romano", "Patch 2020 HD-133 profile of Fairfield resident Joanne Romano-Csonka lists prior service on the Norwalk Common Council (2005-2013); Patch 2012 and Ballotpedia have Norwalk councilwoman Joanne Romano as the HD-137 Republican vs Perone."],
  ["DE", "Claire Snyder-Hall", "R. Claire Snyder-Hall", "Wikipedia/Ballotpedia/Cape Gazette: Rehoboth-area Democrat Claire Snyder-Hall lost SD-6 to Ernie Lopez in 2014 and won HD-14 in 2024; Victory Fund lists her as Rebecca Claire Snyder-Hall."],
  ["MD", "Jesse Allen Peed", "Jesse Peed", "Ballotpedia single profile for Jesse Peed: Republican nominee in SD-27 vs Mike Miller in 2014 and 2018, then SD-23 vs Ron Watson in 2022; BallotReady lists him as Jesse Allen Peed in Prince George's County."],
  ["MD", "Jesse Pippy", "Jesse Tyler Pippy", "Wikipedia: Del. Jesse Pippy \"first got involved with politics in 2014 when he unsuccessfully ran for the Maryland Senate in District 12\"; State Board of Elections 2014 SD-12 Republican nominee is Jesse Tyler Pippy; MGA lists him as Delegate Jesse T. Pippy."],
  ["MD", "Jesse T. Pippy", "Jesse Tyler Pippy", "Wikipedia: Del. Jesse Pippy \"first got involved with politics in 2014 when he unsuccessfully ran for the Maryland Senate in District 12\"; State Board of Elections 2014 SD-12 Republican nominee is Jesse Tyler Pippy; MGA lists him as Delegate Jesse T. Pippy."],
  ["ME", "Corey Scott Wilson", "Corey S. Wilson", "Ballotpedia single profile and Wikipedia: Corey Wilson (born 1985, Marine veteran, realtor) held Augusta HD-56 2012-2014 and lost HD-57 to Tavis Hasenfus in 2022."],
  ["ME", "Luke D. Jensen", "Luke Dylan Jensen", "Sun Journal: \"Luke D. Jensen, Lewiston Republican candidate for State House, District 58\" (2014) and Lewiston School Committee member Luke Jensen running as an independent for HD-61; same city and middle initial D = Dylan."],
  ["ME", "Luke D. Jensen", "Luke Jensen", "BallotReady lists the 2026 HD-96 candidate as Luke Dylan Jensen with Lewiston City Council (2019-2021) and Lewiston School Committee service; Sun Journal has Luke D. Jensen as the 2014 Lewiston Republican HD-58 candidate (2026 party label not independently confirmed)."],
  ["NH", "Evalyn S. Merrick", "Evalyn Merrick", "Citizens Count: Evalyn Merrick, Lancaster Democrat, state representative 2006-2012 with campaign site \"Evalyn4Coos\"; NHPR coverage of Coos 7 Rep. Evalyn Merrick; one person in Coos House races."],
  ["NH", "Jean M. Henry", "Jean Henry", "Citizens Count profile: Jean Henry, Gilmanton Iron Works Democrat, \"Candidate, NH House of Representatives (2016, 2012)\"; Gilmanton is in Belknap 5 and floterial Belknap 8."],
  ["NH", "John I. Shonle", "John Shonle", "Citizens Count profile: John Shonle, Amherst Democrat, retired teacher, \"Candidate, NH House of Representatives (2016, 2014, 2010)\"; Hillsborough 22 (2012) is the Amherst district and Hillsborough 41 its floterial."],
  ["NH", "Philip L. Munck", "Philip Munck", "Citizens Count profile: Philip Munck, Somersworth Republican, state representative 2010-2012, with Oct 2020 news item \"Sandler, Munck vie for Dover, Rollinsford, Somersworth state rep. seat\"."],
  ["NH", "Rick Thackston", "Dick Thackston", "NH SoS 2012 general return for Cheshire 15 lists \"Rick Thackston, Troy, r\" vs Bruce Tatro; General Court/Citizens Count: Rep. Richard \"Dick\" Thackston III of Troy, Cheshire 12; Ballotpedia: Dick Thackston also lost Cheshire 15 to Tatro in 2014."],
  ["NH", "Rick Thackston", "Dick H Thackston III", "NH SoS 2012 general return for Cheshire 15 lists \"Rick Thackston, Troy, r\" vs Bruce Tatro; General Court/Citizens Count: Rep. Richard \"Dick\" Thackston III of Troy, Cheshire 12; Ballotpedia: Dick Thackston also lost Cheshire 15 to Tatro in 2014."],
  ["NH", "Suzanne Mercier Vail", "Sue Vail", "Vote Smart: Suzanne \"Sue\" Mercier Vail, born in Nashua, House terms for Hillsborough 29 (2012-2014) and Hillsborough 30 (2018-2022); General Court lists Rep. Suzanne Vail (D) Hillsborough 6."],
  ["VA", "John B. Bloom", "John Bloom", "Ballotpedia single profile \"John Bloom (Virginia)\" and VPAP: Newport News resident who lost HD-95 to Mamye BaCote as a Republican in 2013 and ran HD-70 as a Libertarian in 2025; BallotReady lists him as John B. Bloom."],
  ["VT", "Ian G. Diamondstone", "Ian Diamondstone", "Ballotpedia single profile for Ian Diamondstone (2012 Windham 2-3 House run, 2024 Lt. Governor run, Peace and Justice Party); VTDigger 2026 candidate list has \"Ian G. Diamondstone\" in Windham-4, matching the 2012 middle initial."],
  ["VT", "Warren Roaf", "Warren H. Roaf", "Vermont election archive candidate history for Warren H. Roaf and Ballotpedia: Republican in Bennington 2-1 House race in 2012 and Bennington Senate race in 2014; Vermont Public: retired Mount Anthony middle school principal."],
  ["WA", "Adrian E. Cortes", "Adrian Cortes", "Columbian 2012: Brandon Vick beat fellow Republican \"Battle Ground City Councilman Adrian Cortes\" for LD-18 House Pos. 1 (Adrian E. Cortes on the ballot); Senate Democrats bio: Sen. Adrian Cortes (D-Battle Ground) is a former Battle Ground council member and mayor."],
  ["WY", "David L. Zwonitzer", "Dave Zwonitzer", "Wikipedia/Ballotpedia: David \"Dave\" Zwonitzer of Cheyenne held HD-9 from 2006/07 to 2017 and returned in HD-8 in 2022; BallotReady lists him as David \"Dave\" L. Zwonitzer."],
  ["WY", "David Zwonitzer", "Dave Zwonitzer", "Wikipedia/Ballotpedia: David \"Dave\" Zwonitzer of Cheyenne held HD-9 from 2006/07 to 2017 and returned in HD-8 in 2022; BallotReady lists him as David \"Dave\" L. Zwonitzer."],
  // 2026-12-08 second pass on the five pairs left open (addresses in candidate filings, town reports, local press).
  ["IA", "Joshua James Herbert", "Joshua Herbert", "Ballotpedia page 'Joshua Herbert (Iowa)' (fetched) lists both the 2014 HD-31 and 2022 HD-51 runs and carries a biography explaining the move: founded and chaired the Polk County Libertarian Party in 2012, vice chair in 2014, Libertarian Party of Iowa CD3 representative 2015, and in 2017 'moved to Story County, Iowa, where he helped to form and later chair the Libertarian Party of Story County'. Ma"],
  ["NH", "Douglas Grant", "Doug Grant", "2012 candidate's official name is 'Douglas M. Grant' (NH SOS results as shown in the NHPR/ElectionStats database, Grafton 14 Democratic primary 2012; NHPR news: 'Democrat Douglas Grant of Franconia'). Randolph town annual report for 2024 (fetched) lists property owner 'GRANT, DOUGLAS M.'; Randolph town reports for 2013-2016 (fetched) list 'Doug Grant' as the town's North Country Council representa"],
  ["NY", "Robert M. Goodman", "Robert Goodman", "NYC Board of Elections official candidate lists with residence addresses (archived PDFs, fetched and text-searched): 2012 General 'CandidacyList.pdf' - State Senator 29th SD, Conservative, Robert Goodman, 1402 Astor Avenue Bronx NY 10469; 2014 General Election Contest List - Member of Assembly 80th AD, Republican and Conservative, Robert M. Goodman, 1402 Astor Avenue Bronx NY 10469; 2016 General C"],
  ["RI", "Rufus Ricardo Bailey Jr.", "Rufus R. Bailey Jr.", "Valley Breeze 2018 candidate profile 'Bailey takes on Phillips in House 51' (read via search excerpt; direct fetch rate-limited): 'Bailey, 30, a former Republican who garnered just under 9 percent of the vote when running against Thomas Palangio in House District 3 in 2012' - exactly the 2012 Providence race (official result 8.6%, 255 votes vs Palangio); it gives his 2018 address as 476 Cass Ave.,"],
];

export const STATE_LEG_IDENTITY_SPLIT: IdentityRuling[] = [
  // 2026-10-21 review: pairs researched and found to be different people.
  ["AR", "David L Barber", "David Barber", "HD-12 2024: Gravette Iraq veteran, 36; SD-17 2022: Conway accountant, 47"],
  ["CO", "William Walters", "Will Walters", "HD-36 2022: retired Denver police sergeant (R); HD-65 2024: Weld County IT consultant (D)"],
  ["CT", "Dave Yaccarino Jr.", "Dave Yaccarino", "father (R, HD-87 North Haven) and son (D, HD-99 East Haven 2020)"],
  ["CT", "Dave Yaccarino Jr.", "David W. Yaccarino", "same father/son pair"],
  ["IN", "John E. Bartlett", "John Bartlett", "HD-33 challenger from Blackford County vs Rep. John L. Bartlett of Indianapolis (HD-95)"],
  ["KY", "Dan Johnson", "Daniel Wayne Johnson", "HD-49 2016: Bullitt County's Dan Johnson, died Dec 2017; HD-19 2020: Warren County Navy veteran"],
  ["MA", "John T. Mahoney Jr.", "John Mahoney", "Plymouth challenger 2016/2018 vs Rep. John J. Mahoney of Worcester, in office since 2011"],
  ["MN", "Eric Olson", "Rick Olson", "Pine City software consultant vs Prior Lake former Michigan legislator"],
  ["MN", "Mary Murphy", "Mary J Murphy", "Hermantown's Rep. Mary Murphy (died 2024) vs Mary J. Murphy of Taylors Falls, HD-28B 2024"],
  ["MN", "Mary Murphy", "Mary C. Murphy", "the 2020 SD-29 Grassroots-Legalize Cannabis candidate from Maple Lake (renamed at the source from 'Mary Murphy')"],
  ["ND", "Ben Hanson", "Ben M. Hanson", "Ben M. Hanson was the first-time candidate in 2020's two-Ben-Hanson District 46 race; the ex-rep is Ben W."],
  ["ND", "Ben M. Hanson", "Ben W. Hanson", "two different Democrats on the same 2020 District 46 ballot (ND SOS, Inforum)"],
  ["NH", "Andrew R Sanborn", "Andy Sanborn", "Sanbornton planning-board chair (D) vs the Bedford casino owner and ex-senator (R)"],
  ["NH", "Robert Lovett, Jr", "Rob Lovett", "Claremont IT worker, 36, Democrat (2022) vs Mont Vernon farmer, Republican (2026); no source links them"],
  ["NY", "Thomas F. Sullivan (CON)", "Thomas Sullivan", "Rockland Conservative designee (AD-97) vs Thomas P. Sullivan of Breezy Point (AD-23), on the ballot the same day"],
  ["OR", "David J. Smith", "David Smith", "Eugene real-estate appraiser (HD-13 2020) vs Sen. David Brock Smith, who won HD-1 that same day"],
  ["UT", "V. Lowry Snow", "J. Lowry Snow", "ex-Rep. V. Lowry Snow, b. 1950, Santa Clara attorney vs J. Lowry Snow, Salt Lake City AWS engineer, Forward Party SD-9 2026"],
  ["UT", "Lowry Snow", "J. Lowry Snow", "same pair, the 2020 ballot spelling"],
  ["WV", "Stephen G. Smith", "Steven Smith", "Hardy/Pendleton Republican (old HD-55 2016) vs Steven L. Smith, Doddridge County CPA (HD-8 2026)"],
  ["WV", "Stephen G. Smith", "Stephen Smith", "Hardy/Pendleton Republican vs the Parkersburg Libertarian (HD-12)"],
  ["WV", "Stephen Thomas Smith", "Steven Smith", "Parkersburg Libertarian vs Doddridge Republican, both on the 2026 ballot"],
  // 2026-12-08, Project 2012: the review pairs the 2012–2015 names added, each researched individually; the note names the evidence.
  ["LA", "Terry C. Landry, Sr.", "Terry Landry", "Wikipedia/Ballotpedia: Terry Landry Sr. (born 1951, New Iberia) held HD-96 2012-2020; Terry Landry Jr. of Baton Rouge, his son, won the HD-67 special election in May 2025."],
  ["LA", "Willie Jones", "William \"BJ\" Jones", "Ballotpedia: New Orleans Democrat Willie Jones (HD-100 2015 primary) ran for Lieutenant Governor on the October 2023 ballot; American Press: independent William \"BJ\" Jones of Leesville ran for HD-30 on that same October 2023 ballot."],
  ["MA", "John D. Keenan", "John Keenan", "Wikipedia/malegislature.gov: John D. Keenan of Salem was 7th Essex representative 2005-2014 (now Salem State president); John F. Keenan of Quincy (born 1964) has been Norfolk and Plymouth senator since January 2011, so both sat at the same time."],
  ["MI", "Jim Townsend", "James Townsend", "Ballotpedia/Wikipedia keep separate people: Jim Townsend, Royal Oak Democrat, HD-26 representative 2011-2016; James C. Townsend, Garden City Republican (Patch profile), lost HD-11 to Jewell Jones in 2018 and 2020."],
  ["NH", "Bill Walker", "Will Walker", "Citizens Count profiles: Bill Walker, Republican of Plainfield (2012 candidate, research technologist, BS UT Dallas) vs Will Walker, Democrat of Hollis (BS Virginia Tech, 30 years at Fortune 500 firms; NH House Democrats 2024 Hollis candidate)."],
  ["NH", "Bobby Jones", "Robert Jones", "Citizens Count separate profiles: Bobby Jones, Derry Democrat (2012 candidate; SoS primary list \"Bobby Jones, Derry\") vs Robert \"Bob\" Jones, Goffstown Democrat, retired engineer and former Bedford Land Trust chair; different towns, emails and nicknames, but no source states they are unrelated."],
  ["NH", "David A. Pierce", "David Pierce", "Citizens Count separate profiles: David A. Pierce, Republican of Swanzey (Cheshire 12 is Swanzey/Richmond) vs David Pierce, Democrat of Lebanon, state representative 2006-2012 and District 5 senator."],
  ["NH", "Robert W. Moore Jr.", "Robert Moore", "Citizens Count separate profiles: Robert Moore Jr., Republican of Westmoreland, state representative 2010-2012, selectman and farmer vs Robert Moore, Democrat of East Kingston (Rockingham County)."],
  ["NH", "Stephen V. Morgan", "Steve Morgan", "Citizens Count separate profiles: Stephen Morgan, Democrat of Amherst, Army veteran in marketing/sales vs Steve Morgan, Republican of Dover, Air Force veteran (Oct 2020 Dover Ward 4 race vs Frost)."],
  ["NH", "Steven Russell", "Steve Russell", "Citizens Count separate profiles: Steven Russell, Democrat of Newbury (Merrimack County, pottery email address) vs Steve Russell, Democrat of Swanzey, now Cheshire 10 representative; different towns, but no source rules out a move."],
  ["NM", "Aubrey Dunn", "Aubrey B. Dunn", "Wikipedia: Aubrey Dunn Jr. lost SD-39 to Phil Griego in 2012; Ballotpedia/NM Political Report: his son A. Blair Dunn was the 2016 SD-13 Republican, listed by the Legislative Council Service as \"Aubrey B. Dunn\" of Albuquerque."],
  ["NY", "Steve Stern", "Steven Stern", "Wikipedia/Assembly bio: Steve Stern of Dix Hills was a Democratic Suffolk County legislator continuously 2006-2017; Ballotpedia has a separate \"Steven Stern (NY senate candidate)\", the Republican/Conservative Bronx SD-33 candidate vs Gustavo Rivera in 2014."],
  ["OR", "Chuck Lee", "Charles F. Lee", "Oregon Catalyst 2014: Keizer resident Chuck Lee (2006 Democratic HD-25 nominee, Salem-Keizer School Board member, died 2021) ran HD-25 as an Independent; Ballotpedia: 2020 HD-2 Democrat Charles Lee is a Roseburg lawyer and former Douglas County deputy DA who ran for judge there in 2016."],
  ["PA", "Mike Doyle", "Michael Francis Doyle Jr.", "Patch/TribLive: 2012 HD-25 Republican Mike Doyle was a Plum Borough councilman in Allegheny County (also ran in 2010); Northeast Times/Billy Penn/Ballotpedia: Michael Doyle Jr. was the Northeast Philadelphia Democrat who challenged Martina White in HD-170."],
  ["PA", "Mike Doyle", "Michael F. Doyle Jr.", "Patch/TribLive: 2012 HD-25 Republican Mike Doyle was a Plum Borough councilman in Allegheny County (also ran in 2010); Northeast Times/Billy Penn/Ballotpedia: Michael Doyle Jr. was the Northeast Philadelphia Democrat who challenged Martina White in HD-170."],
  ["SD", "John C. Koch", "John Koch", "Dakota Free Press (Dec 2018) says the 2016 District 9 candidate John Koch is \"not to be confused with\" 2018 District 19 House candidate John Charles Koch, who died Oct 26, 2018 aged 72 (AP); SoS 2016 list has the District 9 Koch at a Sioux Falls address. Ballotpedia wrongly merges them."],
  ["TX", "John E. Davis", "John Davis", "Wikipedia/LRL: John Edward Davis (born 1960) was Republican HD-129 member for Harris County 1999-2015; Community Impact 2016 Q&A: the HD-85 Democrat is John Davis of Richmond, a self-described citizen activist with no prior office mentioned; no source explicitly separates them."],
  ["GA", "Gregory E. Williams", "Gregory Williams", "2014 SD-42 Republican is Gregory 'Greg' E. Williams of Decatur (DeKalb): Vote Smart bio (id 151460; read via search snippet, page itself blocked) gives home city Decatur, UGA journalism degree, editor of 'Greg's List Live' blog, 2016 Republican National Convention delegate; p2016.org Georgia GOP delegate list (fetched) shows 'Greg E. Williams / Decatur, GA' as an at-large delegate in 2016; Ballotp"],
];

// The name a merged person's page shows, when the most-used spelling is not the right one:
// [state, spelling exactly as the data carries it, why]. Beats the sitting member's roster spelling.
export const STATE_LEG_DISPLAY_NAME: [abbr: string, spelling: string, note: string][] = [
  ["LA", "Joe Stagni", "his newest filing prints the nickname in quotes and no first name"],
];
