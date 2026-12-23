// ⚠️  AUTO-GENERATED — do not edit by hand.
// Edit your Google Sheets, export CSVs to data-entry/, then run:
//   node data-entry/build.js

export type RaceType = "house" | "senate" | "governor";

export type Candidate = {
  name: string;
  party: "D" | "R" | "I";
  incumbent: boolean;
  appointed?: boolean; // incumbent by appointment/succession — has never won this seat
};

export type PastResult = {
  year: number;
  demPct: number;
  repPct: number;
  demCandidate?: string;
  repCandidate?: string;
  /** A name to print in place of the one above; unset now that every name is the standard's (2026-12-23). */
  demShown?: string;
  repShown?: string;
  demParty?: "D" | "R" | "I";
  repParty?: "D" | "R" | "I";
  demVotes?: number;
  repVotes?: number;
  totalVotes?: number;
  margin?: number;
  seat?: number;
  seatClass?: number;
  electionType?: string;
  demIncumbent?: boolean;
  repIncumbent?: boolean;
  demAppointed?: boolean;
  repAppointed?: boolean;
};

export type RaceForecast = {
  id: string;
  name: string;
  state: string;
  raceType: RaceType;
  termLength?: number;
  seat?: number;
  seatClass?: number;
  electionType?: string;
  raceDesc?: string;
  kalshiDem?: number;
  kalshiRep?: number;
  rcpDem?: number;
  rcpRep?: number;
  polyDem?: number;
  polyRep?: number;
  candidates?: { dem: Candidate; rep: Candidate };
  seatHolder?: string;
  seatParty?: "D" | "R" | "I";
  pastResults?: PastResult[];
};

export type NoElectionEntry = {
  state: string;
  abbr: string;
  incumbent: string;
  party: "D" | "R" | "I";
  nextElection: number;
  termLength?: number;
  raceDesc?: string;
  pastResults?: PastResult[];
};

/**
 * An entry as this file stores it: without past results. Results are read from data/standard/;
 * lib/raceData.ts hands out these same lists with each entry's pastResults filled in. Server code
 * imports the lists from there.
 */
export type Bare<T> = Omit<T, "pastResults">;

export const senateData: Bare<RaceForecast>[] = [
  {
    "id": "AK",
    "name": "Alaska",
    "state": "Alaska",
    "raceType": "senate",
    "seat": 1,
    "seatClass": 2,
    "electionType": "Regular",
    "raceDesc": "Two-term Republican Dan Sullivan faces former congresswoman Mary Peltola, the last Democrat to win a statewide race in Alaska, in a top-four ranked-choice general election. Peltola led the August nonpartisan primary with 49.5% to Sullivan's 41.4%, and the ballot also includes a second Republican named Daniel Sullivan whom the senator has called a \"sham candidate.\" Democrats have not won a Senate race in Alaska since 2008.",
    "polyDem": 0.73,
    "polyRep": 0.27,
    "candidates": {
      "dem": { "name": "Mary Peltola", "party": "D", "incumbent": false },
      "rep": { "name": "Dan Sullivan", "party": "R", "incumbent": true }
    },
    "seatHolder": "Dan Sullivan",
    "seatParty": "R"
  },
  {
    "id": "AL",
    "name": "Alabama",
    "state": "Alabama",
    "raceType": "senate",
    "seat": 1,
    "seatClass": 2,
    "electionType": "Regular",
    "raceDesc": "Tommy Tuberville is leaving the Senate after one term to run for governor, opening a seat that Republican congressman Barry Moore won in a June runoff. Moore faces Democratic attorney Everett Wess in a state where Democrats' only Senate win since 1992 was Doug Jones's 2017 special election upset. Moore is a heavy favorite.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Everett Wess", "party": "D", "incumbent": false },
      "rep": { "name": "Barry Moore", "party": "R", "incumbent": false }
    },
    "seatHolder": "Tommy Tuberville",
    "seatParty": "R"
  },
  {
    "id": "AR",
    "name": "Arkansas",
    "state": "Arkansas",
    "raceType": "senate",
    "seat": 1,
    "seatClass": 2,
    "electionType": "Regular",
    "raceDesc": "Republican Tom Cotton seeks a third term against Democratic farmer and entrepreneur Hallie Shoffner. Cotton took 81.6% of the vote in the March primary and is a prohibitive favorite. Democrats have not won a Senate race in Arkansas since Mark Pryor in 2008, the seat Cotton took from him in 2014.",
    "polyDem": 0.04,
    "polyRep": 0.96,
    "candidates": {
      "dem": { "name": "Hallie Shoffner", "party": "D", "incumbent": false },
      "rep": { "name": "Tom Cotton", "party": "R", "incumbent": true }
    },
    "seatHolder": "Tom Cotton",
    "seatParty": "R"
  },
  {
    "id": "CO",
    "name": "Colorado",
    "state": "Colorado",
    "raceType": "senate",
    "seat": 1,
    "seatClass": 2,
    "electionType": "Regular",
    "raceDesc": "Democrat John Hickenlooper, the former two-term governor, seeks a second Senate term, which he has said will be his last. He held off progressive state senator Julie Gonzales with 52.8% in the June primary and now faces Republican state senator Mark Baisley. Colorado has swung firmly blue since Cory Gardner's 2014 win, and Hickenlooper is a strong favorite.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "John Hickenlooper", "party": "D", "incumbent": true },
      "rep": { "name": "Mark Baisley", "party": "R", "incumbent": false }
    },
    "seatHolder": "John Hickenlooper",
    "seatParty": "D"
  },
  {
    "id": "DE-2",
    "name": "Delaware",
    "state": "Delaware",
    "raceType": "senate",
    "seat": 2,
    "seatClass": 2,
    "electionType": "Regular",
    "raceDesc": "Democrat Chris Coons seeks a third full term against Republican Michael Katz, a former Democratic state senator who switched parties after running for Senate as the Independent Party nominee in 2024. Delaware has not sent a Republican to the Senate since William Roth's last win in 1994. Coons is a safe bet.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Chris Coons", "party": "D", "incumbent": true },
      "rep": { "name": "Michael Katz", "party": "R", "incumbent": false }
    },
    "seatHolder": "Chris Coons",
    "seatParty": "D"
  },
  {
    "id": "GA",
    "name": "Georgia",
    "state": "Georgia",
    "raceType": "senate",
    "seat": 1,
    "seatClass": 2,
    "electionType": "Regular",
    "raceDesc": "Jon Ossoff, one of only two Democratic senators defending a seat in a state Trump carried in 2024, faces Republican congressman Mike Collins, who beat former football coach Derek Dooley in a June runoff after Trump endorsed him. Ossoff first won the seat in the January 2021 runoff by just over a point. If no one clears 50% in November, Georgia's majority rule sends the race to a December 1 runoff.",
    "polyDem": 0.97,
    "polyRep": 0.03,
    "candidates": {
      "dem": { "name": "Jon Ossoff", "party": "D", "incumbent": true },
      "rep": { "name": "Mike Collins", "party": "R", "incumbent": false }
    },
    "seatHolder": "Jon Ossoff",
    "seatParty": "D"
  },
  {
    "id": "IA",
    "name": "Iowa",
    "state": "Iowa",
    "raceType": "senate",
    "seat": 1,
    "seatClass": 2,
    "electionType": "Regular",
    "raceDesc": "Joni Ernst's retirement opens her seat to Republican congresswoman Ashley Hinson, who has Trump's endorsement, and Democratic state representative Josh Turek, a Paralympic gold medalist in wheelchair basketball. Iowa has swung hard to the right since voting for Obama twice, and Democrats have not won a Senate race there since 2008. This is the first time since 1968 that Iowa has held an open Senate race alongside an open governor's race.",
    "rcpDem": 0.46,
    "rcpRep": 0.45,
    "polyDem": 0.52,
    "polyRep": 0.48,
    "candidates": {
      "dem": { "name": "Josh Turek", "party": "D", "incumbent": false },
      "rep": { "name": "Ashley Hinson", "party": "R", "incumbent": false }
    },
    "seatHolder": "Joni Ernst",
    "seatParty": "R"
  },
  {
    "id": "ID",
    "name": "Idaho",
    "state": "Idaho",
    "raceType": "senate",
    "seat": 1,
    "seatClass": 2,
    "electionType": "Regular",
    "raceDesc": "Republican Jim Risch seeks a fourth term against independent former state representative Todd Achilles, who got in with the backing of Democratic leaders after the Democratic nominee, David Roth, withdrew in July. Idaho has not elected a Democrat to the Senate since Frank Church in 1974. Risch is a heavy favorite.",
    "polyDem": 0.03,
    "polyRep": 0.97,
    "candidates": {
      "dem": { "name": "Todd Achilles", "party": "I", "incumbent": false },
      "rep": { "name": "Jim Risch", "party": "R", "incumbent": true }
    },
    "seatHolder": "Jim Risch",
    "seatParty": "R"
  },
  {
    "id": "IL",
    "name": "Illinois",
    "state": "Illinois",
    "raceType": "senate",
    "seat": 1,
    "seatClass": 2,
    "electionType": "Regular",
    "raceDesc": "Dick Durbin, the Senate's number-two Democrat, is retiring after five terms. Lieutenant Governor Juliana Stratton, backed by Governor JB Pritzker, beat Representatives Raja Krishnamoorthi and Robin Kelly in the March primary and faces former state GOP chair Don Tracy. This is Illinois's first open Senate race since 2010, the last time a Republican (Mark Kirk) won one.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Juliana Stratton", "party": "D", "incumbent": false },
      "rep": { "name": "Don Tracy", "party": "R", "incumbent": false }
    },
    "seatHolder": "Dick Durbin",
    "seatParty": "D"
  },
  {
    "id": "KS",
    "name": "Kansas",
    "state": "Kansas",
    "raceType": "senate",
    "seat": 1,
    "seatClass": 2,
    "electionType": "Regular",
    "raceDesc": "Republican Roger Marshall seeks a second term against Democrat Adam Hamilton, founding pastor of the Church of the Resurrection, one of the largest United Methodist congregations in the country. Kansas has not elected a Democratic senator since 1932. Hamilton's profile and Democrats' record in Kansas governor's races make this a race worth watching, though Marshall is favored.",
    "polyDem": 0.61,
    "polyRep": 0.39,
    "candidates": {
      "dem": { "name": "Adam Hamilton", "party": "D", "incumbent": false },
      "rep": { "name": "Roger Marshall", "party": "R", "incumbent": true }
    },
    "seatHolder": "Roger Marshall",
    "seatParty": "R"
  },
  {
    "id": "KY",
    "name": "Kentucky",
    "state": "Kentucky",
    "raceType": "senate",
    "seat": 1,
    "seatClass": 2,
    "electionType": "Regular",
    "raceDesc": "Mitch McConnell, the longest-serving party leader in Senate history, is retiring after seven terms. Republican congressman Andy Barr, endorsed by Trump, beat former attorney general Daniel Cameron for the nomination, and Democrat Charles Booker, the party's 2022 nominee, is running again. It's Kentucky's first open Senate seat since 2010, and Democrats haven't won a Senate race there since 1992.",
    "polyDem": 0.04,
    "polyRep": 0.96,
    "candidates": {
      "dem": { "name": "Charles Booker", "party": "D", "incumbent": false },
      "rep": { "name": "Andy Barr", "party": "R", "incumbent": false }
    },
    "seatHolder": "Mitch McConnell",
    "seatParty": "R"
  },
  {
    "id": "LA",
    "name": "Louisiana",
    "state": "Louisiana",
    "raceType": "senate",
    "seat": 1,
    "seatClass": 2,
    "electionType": "Regular",
    "raceDesc": "Incumbent Bill Cassidy, who voted to convict Trump at his 2021 impeachment trial, finished third in the May primary with 24.8%. Trump-endorsed congresswoman Julia Letlow won the nomination and faces Democrat Jamie Davis, a former Tensas Parish police juror. It is Louisiana's first Senate race with closed party primaries since 2010, and Democrats have not won a Senate seat there since 2008.",
    "polyDem": 0.14,
    "polyRep": 0.86,
    "candidates": {
      "dem": { "name": "Jamie Davis", "party": "D", "incumbent": false },
      "rep": { "name": "Julia Letlow", "party": "R", "incumbent": false }
    },
    "seatHolder": "Bill Cassidy",
    "seatParty": "R"
  },
  {
    "id": "MA-2",
    "name": "Massachusetts",
    "state": "Massachusetts",
    "raceType": "senate",
    "seat": 2,
    "seatClass": 2,
    "electionType": "Regular",
    "raceDesc": "Democrat Ed Markey, who was first elected to Congress in 1976, seeks a third full Senate term after beating congressman Seth Moulton by nearly 30 points in the September primary. He faces a rematch of sorts with Republican attorney John Deaton, the GOP's 2024 Senate nominee against Elizabeth Warren. The last Republican to win a Senate race in Massachusetts was Scott Brown in the 2010 special.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Ed Markey", "party": "D", "incumbent": true },
      "rep": { "name": "John Deaton", "party": "R", "incumbent": false }
    },
    "seatHolder": "Ed Markey",
    "seatParty": "D"
  },
  {
    "id": "ME-2",
    "name": "Maine",
    "state": "Maine",
    "raceType": "senate",
    "seat": 2,
    "seatClass": 2,
    "electionType": "Regular",
    "raceDesc": "Susan Collins, the only Republican senator from a state Trump never carried, seeks a sixth term in a race that uses ranked-choice voting. Democrats replaced their primary winner, harbor master Graham Platner, after he withdrew in July amid misconduct allegations, and a July 25 convention chose former state Senate president Troy Jackson. Collins beat the polls by nine points in 2020, and Democrats haven't won a Senate race in Maine since 1988.",
    "rcpDem": 0.484,
    "rcpRep": 0.444,
    "polyDem": 0.73,
    "polyRep": 0.27,
    "candidates": {
      "dem": { "name": "Troy Jackson", "party": "D", "incumbent": false },
      "rep": { "name": "Susan Collins", "party": "R", "incumbent": true }
    },
    "seatHolder": "Susan Collins",
    "seatParty": "R"
  },
  {
    "id": "MI-2",
    "name": "Michigan",
    "state": "Michigan",
    "raceType": "senate",
    "seat": 2,
    "seatClass": 2,
    "electionType": "Regular",
    "raceDesc": "Gary Peters's retirement leaves Democrats defending an open seat in a state Trump won in 2024. Progressive former Wayne County health director Abdul El-Sayed beat congresswoman Haley Stevens in the August primary and faces former congressman Mike Rogers, who lost the 2024 Senate race by just 0.3 points. Republicans have not won a Senate race in Michigan since 1994, so this is one of the GOP's best pickup chances.",
    "polyDem": 0.8,
    "polyRep": 0.2,
    "candidates": {
      "dem": { "name": "Abdul El-Sayed", "party": "D", "incumbent": false },
      "rep": { "name": "Mike Rogers", "party": "R", "incumbent": false }
    },
    "seatHolder": "Gary Peters",
    "seatParty": "D"
  },
  {
    "id": "MN-2",
    "name": "Minnesota",
    "state": "Minnesota",
    "raceType": "senate",
    "seat": 2,
    "seatClass": 2,
    "electionType": "Regular",
    "raceDesc": "With Tina Smith retiring, Lieutenant Governor Peggy Flanagan beat congresswoman Angie Craig in a closely watched progressive-versus-moderate primary. She faces Republican Michele Tafoya, the former NBC sports broadcaster. It's Minnesota's first Senate race without an incumbent since 2006, and Republicans have not won a Senate seat there since Norm Coleman in 2002.",
    "polyDem": 0.93,
    "polyRep": 0.07,
    "candidates": {
      "dem": { "name": "Peggy Flanagan", "party": "D", "incumbent": false },
      "rep": { "name": "Michele Tafoya", "party": "R", "incumbent": false }
    },
    "seatHolder": "Tina Smith",
    "seatParty": "D"
  },
  {
    "id": "MS-2",
    "name": "Mississippi",
    "state": "Mississippi",
    "raceType": "senate",
    "seat": 2,
    "seatClass": 2,
    "electionType": "Regular",
    "raceDesc": "Republican Cindy Hyde-Smith seeks a second full term against Democrat Scott Colom, a district attorney from Columbus. Hyde-Smith has beaten Mike Espy twice, by 7 points in the 2018 special runoff and 10 in 2020, so Mississippi's Senate races are not always blowouts. Still, Democrats have not won one there since 1982.",
    "polyDem": 0.15,
    "polyRep": 0.85,
    "candidates": {
      "dem": { "name": "Scott Colom", "party": "D", "incumbent": false },
      "rep": { "name": "Cindy Hyde-Smith", "party": "R", "incumbent": true }
    },
    "seatHolder": "Cindy Hyde-Smith",
    "seatParty": "R"
  },
  {
    "id": "MT-2",
    "name": "Montana",
    "state": "Montana",
    "raceType": "senate",
    "seat": 2,
    "seatClass": 2,
    "electionType": "Regular",
    "raceDesc": "Steve Daines withdrew three minutes before the filing deadline and handed the Republican nomination to former U.S. attorney Kurt Alme, a move criticized in both parties. Alme faces Democratic Air Force officer Alani Bankhead and independent Seth Bodnar, the former University of Montana president backed by Jon Tester. It's Montana's first open Senate race since 1976, and a real three-way contest.",
    "polyDem": 0.09,
    "polyRep": 0.91,
    "candidates": {
      "dem": { "name": "Seth Bodnar", "party": "I", "incumbent": false },
      "rep": { "name": "Kurt Alme", "party": "R", "incumbent": false }
    },
    "seatHolder": "Steve Daines",
    "seatParty": "R"
  },
  {
    "id": "NC",
    "name": "North Carolina",
    "state": "North Carolina",
    "raceType": "senate",
    "seat": 1,
    "seatClass": 2,
    "electionType": "Regular",
    "raceDesc": "Former two-term governor Roy Cooper, arguably Democrats' strongest recruit of the cycle, faces former RNC chair Michael Whatley for the seat Thom Tillis is giving up. Tillis dropped his reelection bid after voting against the One Big Beautiful Bill Act and drawing Trump's threat of a primary challenge. Democrats have not won a Senate race in North Carolina since 2008, but this is a top-tier pickup opportunity.",
    "rcpDem": 0.49,
    "rcpRep": 0.42200000000000004,
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Roy Cooper", "party": "D", "incumbent": false },
      "rep": { "name": "Michael Whatley", "party": "R", "incumbent": false }
    },
    "seatHolder": "Thom Tillis",
    "seatParty": "R"
  },
  {
    "id": "NE-2",
    "name": "Nebraska",
    "state": "Nebraska",
    "raceType": "senate",
    "seat": 2,
    "seatClass": 2,
    "electionType": "Regular",
    "raceDesc": "Republican Pete Ricketts, the former governor appointed to the Senate in 2023, seeks his first full term against independent Dan Osborn, the former union leader who came within seven points of Deb Fischer in 2024. Nebraska Democrats are backing Osborn and have no nominee of their own after their primary winner withdrew. The last independent to win a Senate race in Nebraska was George Norris in 1936.",
    "polyDem": 0.3,
    "polyRep": 0.7,
    "candidates": {
      "dem": { "name": "Dan Osborn", "party": "I", "incumbent": false },
      "rep": { "name": "Pete Ricketts", "party": "R", "incumbent": true }
    },
    "seatHolder": "Pete Ricketts",
    "seatParty": "R"
  },
  {
    "id": "NH",
    "name": "New Hampshire",
    "state": "New Hampshire",
    "raceType": "senate",
    "seat": 1,
    "seatClass": 2,
    "electionType": "Regular",
    "raceDesc": "Jeanne Shaheen's retirement sets up a heavyweight open-seat race between Democratic congressman Chris Pappas and Republican John Sununu, who held this seat until Shaheen beat him in 2008. Sununu beat former Massachusetts senator Scott Brown for the nomination. New Hampshire's congressional delegation has been all-Democratic since 2017, and Republicans have not won a Senate race there since 2010.",
    "polyDem": 0.95,
    "polyRep": 0.05,
    "candidates": {
      "dem": { "name": "Chris Pappas", "party": "D", "incumbent": false },
      "rep": { "name": "John Sununu", "party": "R", "incumbent": false }
    },
    "seatHolder": "Jeanne Shaheen",
    "seatParty": "D"
  },
  {
    "id": "NJ-2",
    "name": "New Jersey",
    "state": "New Jersey",
    "raceType": "senate",
    "seat": 2,
    "seatClass": 2,
    "electionType": "Regular",
    "raceDesc": "Democrat Cory Booker, the former Newark mayor known for his record 25-hour Senate floor speech in 2025, seeks a third full term. He faces Republican Justin Murphy, a former Tabernacle deputy mayor who won a crowded primary with a third of the vote. New Jersey has not elected a Republican senator since Clifford Case in 1972.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Cory Booker", "party": "D", "incumbent": true },
      "rep": { "name": "Justin Murphy", "party": "R", "incumbent": false }
    },
    "seatHolder": "Cory Booker",
    "seatParty": "D"
  },
  {
    "id": "NM-2",
    "name": "New Mexico",
    "state": "New Mexico",
    "raceType": "senate",
    "seat": 2,
    "seatClass": 2,
    "electionType": "Regular",
    "raceDesc": "Democrat Ben Ray Luján seeks a second term against Republican Larry Marker, a former oil and gas operator who got onto the ballot as a write-in after the only Republican who filed was disqualified. Luján won in 2020 by six points. Republicans have not won a Senate race in New Mexico since Pete Domenici in 2002.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Ben Ray Luján", "party": "D", "incumbent": true },
      "rep": { "name": "Larry Marker", "party": "R", "incumbent": false }
    },
    "seatHolder": "Ben Ray Luján",
    "seatParty": "D"
  },
  {
    "id": "OK",
    "name": "Oklahoma",
    "state": "Oklahoma",
    "raceType": "senate",
    "seat": 1,
    "seatClass": 2,
    "electionType": "Regular",
    "raceDesc": "Governor Kevin Stitt appointed Alan Armstrong to this seat in March after Markwayne Mullin resigned to become secretary of homeland security, on the condition that Armstrong not run in 2026. Trump-endorsed congressman Kevin Hern won the Republican nomination and faces Democratic nurse N'Kiyla Jasmine Thomas. Democrats have not won a Senate race in Oklahoma since David Boren in 1990.",
    "polyDem": 0.01,
    "polyRep": 0.99,
    "candidates": {
      "dem": { "name": "N'Kiyla Jasmine Thomas", "party": "D", "incumbent": false },
      "rep": { "name": "Kevin Hern", "party": "R", "incumbent": false }
    },
    "seatHolder": "Alan S. Armstrong",
    "seatParty": "R"
  },
  {
    "id": "OR",
    "name": "Oregon",
    "state": "Oregon",
    "raceType": "senate",
    "seat": 1,
    "seatClass": 2,
    "electionType": "Regular",
    "raceDesc": "Democrat Jeff Merkley seeks a fourth term against Republican state senator David Brock Smith, who won a fragmented primary with 29.5%. Merkley first won in 2008 by unseating Republican Gordon Smith, the last Republican to win a Senate race in Oregon. Merkley is a strong favorite.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Jeff Merkley", "party": "D", "incumbent": true },
      "rep": { "name": "David Brock Smith", "party": "R", "incumbent": false }
    },
    "seatHolder": "Jeff Merkley",
    "seatParty": "D"
  },
  {
    "id": "RI-2",
    "name": "Rhode Island",
    "state": "Rhode Island",
    "raceType": "senate",
    "seat": 2,
    "seatClass": 2,
    "electionType": "Regular",
    "raceDesc": "Democrat Jack Reed, the top Democrat on the Armed Services Committee, seeks a sixth term against Republican Raymond McKay, a former state GOP committee member. Reed has not won with less than 63% of the vote since he was first elected in 1996. Republicans have not won a Senate race in Rhode Island since Lincoln Chafee in 2000.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Jack Reed", "party": "D", "incumbent": true },
      "rep": { "name": "Raymond McKay", "party": "R", "incumbent": false }
    },
    "seatHolder": "Jack Reed",
    "seatParty": "D"
  },
  {
    "id": "SC",
    "name": "South Carolina",
    "state": "South Carolina",
    "raceType": "senate",
    "seat": 1,
    "seatClass": 2,
    "electionType": "Regular",
    "raceDesc": "Four-term senator Lindsey Graham won the Republican primary in June but died suddenly on July 11. Governor Henry McMaster appointed his sister, Darline Graham, who then beat congressman Ralph Norman in a compressed special primary runoff. She faces Democratic pediatrician Annie Andrews, and whoever wins will be the first woman ever elected to the Senate from South Carolina.",
    "polyDem": 0.32,
    "polyRep": 0.68,
    "candidates": {
      "dem": { "name": "Annie Andrews", "party": "D", "incumbent": false },
      "rep": { "name": "Darline Graham", "party": "R", "incumbent": true, "appointed": true }
    },
    "seatHolder": "Darline Graham",
    "seatParty": "R"
  },
  {
    "id": "SD",
    "name": "South Dakota",
    "state": "South Dakota",
    "raceType": "senate",
    "seat": 1,
    "seatClass": 2,
    "electionType": "Regular",
    "raceDesc": "Republican Mike Rounds seeks a third term against independent Brian Bengs, the Air Force veteran who was the Democratic nominee in 2022. Bengs filed as an independent after the Democratic nominee withdrew in August. Rounds, a former two-term governor, is a heavy favorite in a state that last elected a Democrat to the Senate in 2008.",
    "polyDem": 0.05,
    "polyRep": 0.95,
    "candidates": {
      "dem": { "name": "Brian Bengs", "party": "I", "incumbent": false },
      "rep": { "name": "Mike Rounds", "party": "R", "incumbent": true }
    },
    "seatHolder": "Mike Rounds",
    "seatParty": "R"
  },
  {
    "id": "TN-2",
    "name": "Tennessee",
    "state": "Tennessee",
    "raceType": "senate",
    "seat": 2,
    "seatClass": 2,
    "electionType": "Regular",
    "raceDesc": "Republican Bill Hagerty, Trump's ambassador to Japan in his first term, seeks a second term in a rematch with Democrat Marquita Bradshaw, whom he beat by 27 points in 2020. Bradshaw was the first Black woman to win a major-party Senate nomination in Tennessee. Democrats have not won a Senate race there since Al Gore in 1990.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Marquita Bradshaw", "party": "D", "incumbent": false },
      "rep": { "name": "Bill Hagerty", "party": "R", "incumbent": true }
    },
    "seatHolder": "Bill Hagerty",
    "seatParty": "R"
  },
  {
    "id": "TX-2",
    "name": "Texas",
    "state": "Texas",
    "raceType": "senate",
    "seat": 2,
    "seatClass": 2,
    "electionType": "Regular",
    "raceDesc": "Attorney General Ken Paxton ousted four-term senator John Cornyn in a May runoff with 63.8%, the first time a Texas senator has lost renomination since 1970. Democrats nominated state representative James Talarico, a former teacher and seminarian who beat congresswoman Jasmine Crockett. Democrats haven't won a Senate race in Texas since Lloyd Bentsen in 1988, but Paxton's baggage has made this one of the most competitive races on the map.",
    "polyDem": 0.74,
    "polyRep": 0.26,
    "candidates": {
      "dem": { "name": "James Talarico", "party": "D", "incumbent": false },
      "rep": { "name": "Ken Paxton", "party": "R", "incumbent": false }
    },
    "seatHolder": "John Cornyn",
    "seatParty": "R"
  },
  {
    "id": "VA-2",
    "name": "Virginia",
    "state": "Virginia",
    "raceType": "senate",
    "seat": 2,
    "seatClass": 2,
    "electionType": "Regular",
    "raceDesc": "Democrat Mark Warner, the former governor and vice chair of the Intelligence Committee, seeks a fourth term against Republican Bert Mizusawa, a retired Army major general. Warner came within less than a point of losing to Ed Gillespie in 2014 but won by 12 in 2020. Republicans have not won a Senate race in Virginia since John Warner in 2002.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Mark Warner", "party": "D", "incumbent": true },
      "rep": { "name": "Bert Mizusawa", "party": "R", "incumbent": false }
    },
    "seatHolder": "Mark Warner",
    "seatParty": "D"
  },
  {
    "id": "WV-2",
    "name": "West Virginia",
    "state": "West Virginia",
    "raceType": "senate",
    "seat": 2,
    "seatClass": 2,
    "electionType": "Regular",
    "raceDesc": "Republican Shelley Moore Capito, the first woman West Virginia ever sent to the Senate, seeks a third term against Democrat Rachel Fetty Anderson, a former Morgantown city councilwoman. Capito won in 2020 with 70% of the vote as West Virginia completed its shift from Democratic stronghold to one of the most Republican states. She is a prohibitive favorite.",
    "polyDem": 0.01,
    "polyRep": 0.99,
    "candidates": {
      "dem": { "name": "Rachel Fetty Anderson", "party": "D", "incumbent": false },
      "rep": { "name": "Shelley Moore Capito", "party": "R", "incumbent": true }
    },
    "seatHolder": "Shelley Moore Capito",
    "seatParty": "R"
  },
  {
    "id": "WY-2",
    "name": "Wyoming",
    "state": "Wyoming",
    "raceType": "senate",
    "seat": 2,
    "seatClass": 2,
    "electionType": "Regular",
    "raceDesc": "Cynthia Lummis is retiring after one term, and Representative Harriet Hageman, the at-large congresswoman who ousted Liz Cheney in the 2022 primary, is the Republican nominee. She faces Democratic former state representative James Byrd. Wyoming was the most Republican state in the 2024 presidential race, and Democrats haven't won a Senate race there since Gale McGee in 1970.",
    "polyDem": 0.01,
    "polyRep": 0.99,
    "candidates": {
      "dem": { "name": "James Byrd", "party": "D", "incumbent": false },
      "rep": { "name": "Harriet Hageman", "party": "R", "incumbent": false }
    },
    "seatHolder": "Cynthia Lummis",
    "seatParty": "R"
  },
  {
    "id": "FL-2",
    "name": "Florida",
    "state": "Florida",
    "raceType": "senate",
    "seat": 2,
    "seatClass": 3,
    "electionType": "Special",
    "raceDesc": "This special election fills the rest of Marco Rubio's term after he became secretary of state. Appointed senator Ashley Moody, the former attorney general, faces state representative Angie Nixon, a Democratic socialist who beat the heavily favored Alex Vindman in the primary despite being outspent about 16 to 1. It's Florida's first Senate race with two women as the major-party nominees, and Democrats haven't won a Senate race there since 2012.",
    "polyDem": 0.14,
    "polyRep": 0.86,
    "candidates": {
      "dem": { "name": "Angie Nixon", "party": "D", "incumbent": false },
      "rep": { "name": "Ashley Moody", "party": "R", "incumbent": true, "appointed": true }
    },
    "seatHolder": "Ashley Moody",
    "seatParty": "R"
  },
  {
    "id": "OH-2",
    "name": "Ohio",
    "state": "Ohio",
    "raceType": "senate",
    "seat": 2,
    "seatClass": 3,
    "electionType": "Special",
    "raceDesc": "Former senator Sherrod Brown, who lost his seat to Bernie Moreno by 3.6 points in 2024, is trying to come back against appointed senator Jon Husted. The winner serves the final two years of JD Vance's term. It's Ohio's first Senate special election since 1954, and a rare chance for Democrats in a state Trump carried by 11 points.",
    "rcpDem": 0.48,
    "rcpRep": 0.465,
    "polyDem": 0.72,
    "polyRep": 0.28,
    "candidates": {
      "dem": { "name": "Sherrod Brown", "party": "D", "incumbent": false },
      "rep": { "name": "Jon Husted", "party": "R", "incumbent": true, "appointed": true }
    },
    "seatHolder": "Jon Husted",
    "seatParty": "R"
  }
];

export const senateNoElection: Bare<NoElectionEntry>[] = [
  { "state": "Arizona", "abbr": "AZ", "incumbent": "Ruben Gallego", "party": "D", "nextElection": 2030, "raceDesc": "Democrat Ruben Gallego, a Marine veteran of the Iraq War, won this seat in 2024 over Kari Lake, becoming Arizona's first Latino senator. He succeeded independent Kyrsten Sinema. The seat is next up in 2030." },
  { "state": "California", "abbr": "CA", "incumbent": "Adam Schiff", "party": "D", "nextElection": 2030, "raceDesc": "Democrat Adam Schiff, who led the first impeachment of Donald Trump as a congressman, won this seat in 2024, succeeding the late Dianne Feinstein. He beat Republican former baseball star Steve Garvey by 18 points. The seat is next up in 2030." },
  { "state": "Connecticut", "abbr": "CT", "incumbent": "Chris Murphy", "party": "D", "nextElection": 2030, "raceDesc": "Democrat Chris Murphy has held this seat since 2013 and is a leading Senate voice on gun safety after the Sandy Hook shooting in his former House district. He won his third term in 2024 by 19 points. The seat is next up in 2030." },
  { "state": "Delaware", "abbr": "DE", "incumbent": "Lisa Blunt Rochester", "party": "D", "nextElection": 2030, "raceDesc": "Democrat Lisa Blunt Rochester won this seat in 2024, becoming the first woman and first Black person to represent Delaware in the Senate. She succeeded Tom Carper after eight years as Delaware's only House member. The seat is next up in 2030." },
  { "state": "Florida", "abbr": "FL", "incumbent": "Rick Scott", "party": "R", "nextElection": 2030, "raceDesc": "Republican Rick Scott, Florida's governor from 2011 to 2019, won this seat in 2018 by unseating Bill Nelson by about 10,000 votes after a recount. He won reelection in 2024 by 13 points. The seat is next up in 2030." },
  { "state": "Hawaii", "abbr": "HI", "incumbent": "Mazie Hirono", "party": "D", "nextElection": 2030, "raceDesc": "Democrat Mazie Hirono, born in Japan, has held this seat since 2013 and is the first Asian American woman and first Buddhist elected to the Senate. She won her third term in 2024. The seat is next up in 2030." },
  { "state": "Indiana", "abbr": "IN", "incumbent": "Jim Banks", "party": "R", "nextElection": 2030, "raceDesc": "Republican Jim Banks, a Navy Reserve veteran of Afghanistan and former congressman, won this seat in 2024, succeeding Mike Braun, who became governor. He won by 20 points. The seat is next up in 2030." },
  { "state": "Massachusetts", "abbr": "MA", "incumbent": "Elizabeth Warren", "party": "D", "nextElection": 2030, "raceDesc": "Democrat Elizabeth Warren, a former Harvard law professor who designed the Consumer Financial Protection Bureau, won this seat in 2012 by unseating Scott Brown. She ran for president in 2020 and won her third term in 2024. The seat is next up in 2030." },
  { "state": "Maryland", "abbr": "MD", "incumbent": "Angela Alsobrooks", "party": "D", "nextElection": 2030, "raceDesc": "Democrat Angela Alsobrooks, the former Prince George's County executive, won this seat in 2024 by 12 points over former governor Larry Hogan. She is Maryland's first Black senator. The seat is next up in 2030." },
  { "state": "Maine", "abbr": "ME", "incumbent": "Angus King", "party": "D", "nextElection": 2030, "raceDesc": "Independent Angus King, a former two-term governor who caucuses with Democrats, has held this seat since 2013. He won his third term in 2024 with 52% in a multi-candidate race. The seat is next up in 2030." },
  { "state": "Michigan", "abbr": "MI", "incumbent": "Elissa Slotkin", "party": "D", "nextElection": 2030, "raceDesc": "Democrat Elissa Slotkin, a former CIA analyst and three-term congresswoman, won this seat in 2024 by just 0.3 points over Mike Rogers while Trump carried Michigan. She succeeded Debbie Stabenow, who held it for 24 years. The seat is next up in 2030." },
  { "state": "Minnesota", "abbr": "MN", "incumbent": "Amy Klobuchar", "party": "D", "nextElection": 2030, "raceDesc": "Democrat Amy Klobuchar has held this seat since 2007 and ran for president in 2020. She is now the Democratic nominee for governor in 2026, and if she wins, her Senate seat would be filled by appointment. The seat is next up in 2030." },
  { "state": "Missouri", "abbr": "MO", "incumbent": "Josh Hawley", "party": "R", "nextElection": 2030, "raceDesc": "Republican Josh Hawley, Missouri's former attorney general, won this seat in 2018 by unseating Claire McCaskill. He was reelected in 2024 by 14 points. The seat is next up in 2030." },
  { "state": "Mississippi", "abbr": "MS", "incumbent": "Roger Wicker", "party": "R", "nextElection": 2030, "raceDesc": "Republican Roger Wicker, chairman of the Senate Armed Services Committee, was appointed in 2007 after Trent Lott resigned. He won his third full term in 2024 with 63% of the vote. The seat is next up in 2030." },
  { "state": "Montana", "abbr": "MT", "incumbent": "Tim Sheehy", "party": "R", "nextElection": 2030, "raceDesc": "Republican Tim Sheehy, a former Navy SEAL and aerial firefighting executive, won this seat in 2024 by unseating three-term Democrat Jon Tester by seven points. The seat is next up in 2030." },
  { "state": "North Dakota", "abbr": "ND", "incumbent": "Kevin Cramer", "party": "R", "nextElection": 2030, "raceDesc": "Republican Kevin Cramer won this seat in 2018 by unseating Democrat Heidi Heitkamp after three terms as North Dakota's only House member. He was reelected in 2024 with 66% of the vote. The seat is next up in 2030." },
  { "state": "Nebraska", "abbr": "NE", "incumbent": "Deb Fischer", "party": "R", "nextElection": 2030, "raceDesc": "Republican Deb Fischer has held this seat since 2013. In 2024 she won her third term by less than seven points over independent Dan Osborn, a surprisingly close result in deep-red Nebraska. The seat is next up in 2030." },
  { "state": "New Jersey", "abbr": "NJ", "incumbent": "Andy Kim", "party": "D", "nextElection": 2030, "raceDesc": "Democrat Andy Kim, a former congressman and national security official, won this seat in 2024, becoming the first Korean American senator. He succeeded Bob Menendez, who resigned after being convicted on federal bribery charges. The seat is next up in 2030." },
  { "state": "New Mexico", "abbr": "NM", "incumbent": "Martin Heinrich", "party": "D", "nextElection": 2030, "raceDesc": "Democrat Martin Heinrich has held this seat since 2013 after two House terms. He won his third term in 2024 by 10 points over Nella Domenici, daughter of longtime senator Pete Domenici. The seat is next up in 2030." },
  { "state": "Nevada", "abbr": "NV", "incumbent": "Jacky Rosen", "party": "D", "nextElection": 2030, "raceDesc": "Democrat Jacky Rosen won this seat in 2018 by unseating Dean Heller, the only Republican senator to lose that year. She was reelected in 2024 by under two points while Trump carried Nevada. The seat is next up in 2030." },
  { "state": "New York", "abbr": "NY", "incumbent": "Kirsten Gillibrand", "party": "D", "nextElection": 2030, "raceDesc": "Democrat Kirsten Gillibrand was appointed in 2009 to replace Hillary Clinton when Clinton became secretary of state. She has won three full terms, most recently in 2024. The seat is next up in 2030." },
  { "state": "Ohio", "abbr": "OH", "incumbent": "Bernie Moreno", "party": "R", "nextElection": 2030, "raceDesc": "Republican Bernie Moreno, a Colombian-born car dealer, won this seat in 2024 by unseating three-term Democrat Sherrod Brown by 3.6 points. Brown is now running for Ohio's other Senate seat in the 2026 special election. The seat is next up in 2030." },
  { "state": "Pennsylvania", "abbr": "PA", "incumbent": "Dave McCormick", "party": "R", "nextElection": 2030, "raceDesc": "Republican Dave McCormick, the former CEO of hedge fund Bridgewater Associates, won this seat in 2024 by unseating Bob Casey by about 15,000 votes after a recount. It was the closest Senate race of the cycle. The seat is next up in 2030." },
  { "state": "Rhode Island", "abbr": "RI", "incumbent": "Sheldon Whitehouse", "party": "D", "nextElection": 2030, "raceDesc": "Democrat Sheldon Whitehouse has held this seat since 2007 and is known for his long-running series of \"Time to Wake Up\" floor speeches on climate change. He won his fourth term in 2024. The seat is next up in 2030." },
  { "state": "Tennessee", "abbr": "TN", "incumbent": "Marsha Blackburn", "party": "R", "nextElection": 2030, "raceDesc": "Republican Marsha Blackburn became Tennessee's first female senator in 2018 and won a second term in 2024. She is now the Republican nominee for governor in 2026, and if she wins, her Senate seat would be filled by appointment. The seat is next up in 2030." },
  { "state": "Texas", "abbr": "TX", "incumbent": "Ted Cruz", "party": "R", "nextElection": 2030, "raceDesc": "Republican Ted Cruz has held this seat since 2013 and finished second in the 2016 Republican presidential primary. He survived a 2.6-point race against Beto O'Rourke in 2018 and beat Colin Allred by eight in 2024. The seat is next up in 2030." },
  { "state": "Utah", "abbr": "UT", "incumbent": "John Curtis", "party": "R", "nextElection": 2030, "raceDesc": "Republican John Curtis, a former Provo mayor and congressman, won this seat in 2024, succeeding Mitt Romney. He won with 62% of the vote. The seat is next up in 2030." },
  { "state": "Virginia", "abbr": "VA", "incumbent": "Tim Kaine", "party": "D", "nextElection": 2030, "raceDesc": "Democrat Tim Kaine, a former Virginia governor and Hillary Clinton's 2016 running mate, has held this seat since 2013. He won his third term in 2024 by nine points. The seat is next up in 2030." },
  { "state": "Vermont", "abbr": "VT", "incumbent": "Bernie Sanders", "party": "D", "nextElection": 2030, "raceDesc": "Independent Bernie Sanders, who caucuses with Democrats, has held this seat since 2007 after 16 years in the House. He is the longest-serving independent in congressional history and ran for president in 2016 and 2020. The seat is next up in 2030." },
  { "state": "Washington", "abbr": "WA", "incumbent": "Maria Cantwell", "party": "D", "nextElection": 2030, "raceDesc": "Democrat Maria Cantwell won this seat in 2000 by unseating Slade Gorton by just 2,229 votes after a recount. She has won each race since by double digits and won her fifth term in 2024. The seat is next up in 2030." },
  { "state": "Wisconsin", "abbr": "WI", "incumbent": "Tammy Baldwin", "party": "D", "nextElection": 2030, "raceDesc": "Democrat Tammy Baldwin became the first openly gay person elected to the Senate in 2012. She won her third term in 2024 by less than a point while Trump carried Wisconsin. The seat is next up in 2030." },
  { "state": "West Virginia", "abbr": "WV", "incumbent": "Jim Justice", "party": "R", "nextElection": 2030, "raceDesc": "Republican Jim Justice, a billionaire coal and resort owner who served two terms as governor, won this seat in 2024 with 69% of the vote, succeeding Joe Manchin. Justice was elected governor as a Democrat in 2016 and switched parties in 2017. The seat is next up in 2030." },
  { "state": "Wyoming", "abbr": "WY", "incumbent": "John Barrasso", "party": "R", "nextElection": 2030, "raceDesc": "Republican John Barrasso, the Senate majority whip, was appointed in 2007 after Craig Thomas died. He has won every race since with at least 67% of the vote, most recently in 2024. The seat is next up in 2030." }
];

export const senateHoldovers: Bare<NoElectionEntry>[] = [
  { "state": "Alaska", "abbr": "AK", "incumbent": "Lisa Murkowski", "party": "R", "nextElection": 2028, "raceDesc": "Republican Lisa Murkowski was appointed in 2002 by her father, Governor Frank Murkowski, and has held the seat since. In 2010 she lost the Republican primary but won the general election as a write-in, the first senator to do so since Strom Thurmond in 1954. She won again in 2022 under Alaska's new ranked-choice system, and the seat is next up in 2028." },
  { "state": "Alabama", "abbr": "AL", "incumbent": "Katie Britt", "party": "R", "nextElection": 2028, "raceDesc": "Republican Katie Britt won this seat in 2022, succeeding her former boss Richard Shelby, who had held it since 1987. At 40 she became the youngest Republican woman ever elected to the Senate. The seat is next up in 2028." },
  { "state": "Arkansas", "abbr": "AR", "incumbent": "John Boozman", "party": "R", "nextElection": 2028, "raceDesc": "Republican John Boozman, an optometrist by training, has served since 2011 after unseating Democratic incumbent Blanche Lincoln by 21 points in 2010. He now chairs the Senate Agriculture Committee. The seat is next up in 2028." },
  { "state": "Arizona", "abbr": "AZ", "incumbent": "Mark Kelly", "party": "D", "nextElection": 2028, "raceDesc": "Democrat Mark Kelly, a retired Navy combat pilot and NASA astronaut and husband of former congresswoman Gabby Giffords, won this seat in a 2020 special election over Martha McSally. He was reelected in 2022 by five points over Blake Masters. The seat is next up in 2028." },
  { "state": "California", "abbr": "CA", "incumbent": "Alex Padilla", "party": "D", "nextElection": 2028, "raceDesc": "Democrat Alex Padilla was appointed in 2021 to replace Kamala Harris when she became vice president, making him California's first Latino senator. He won a full term in 2022 with 61% of the vote. The seat is next up in 2028." },
  { "state": "Colorado", "abbr": "CO", "incumbent": "Michael Bennet", "party": "D", "nextElection": 2028, "raceDesc": "Democrat Michael Bennet has held this seat since his 2009 appointment and survived a close race in 2010 before winning comfortably in 2016 and 2022. He ran for governor in 2026 but lost the Democratic primary to Attorney General Phil Weiser. The seat is next up in 2028." },
  { "state": "Connecticut", "abbr": "CT", "incumbent": "Richard Blumenthal", "party": "D", "nextElection": 2028, "raceDesc": "Democrat Richard Blumenthal, Connecticut's attorney general for 20 years, has held this seat since 2011. He won reelection in 2022 by 15 points. The seat is next up in 2028." },
  { "state": "Georgia", "abbr": "GA", "incumbent": "Raphael Warnock", "party": "D", "nextElection": 2028, "raceDesc": "Democrat Raphael Warnock, senior pastor of Martin Luther King Jr.'s Ebenezer Baptist Church, became Georgia's first Black senator after winning the January 2021 runoff. He won a full term in a 2022 runoff against Herschel Walker. The seat is next up in 2028." },
  { "state": "Hawaii", "abbr": "HI", "incumbent": "Brian Schatz", "party": "D", "nextElection": 2028, "raceDesc": "Democrat Brian Schatz was appointed in 2012 after the death of Daniel Inouye and narrowly survived a 2014 primary challenge from Colleen Hanabusa. He has since won each general election with more than 70% of the vote. The seat is next up in 2028." },
  { "state": "Iowa", "abbr": "IA", "incumbent": "Chuck Grassley", "party": "R", "nextElection": 2028, "raceDesc": "Republican Chuck Grassley, in the Senate since 1981, is the chamber's longest-serving current member and its president pro tempore. From 1993 to 2020 he went more than 27 years without missing a vote. He won an eighth term in 2022 at age 89, and the seat is next up in 2028." },
  { "state": "Idaho", "abbr": "ID", "incumbent": "Mike Crapo", "party": "R", "nextElection": 2028, "raceDesc": "Republican Mike Crapo has held this seat since 1999 and chairs the Senate Finance Committee. He won his fifth term in 2022 with 61% of the vote. The seat is next up in 2028." },
  { "state": "Illinois", "abbr": "IL", "incumbent": "Tammy Duckworth", "party": "D", "nextElection": 2028, "raceDesc": "Democrat Tammy Duckworth, an Iraq War helicopter pilot who lost both legs in combat, won this seat in 2016 by unseating Republican Mark Kirk. In 2018 she became the first senator to give birth while in office. The seat is next up in 2028." },
  { "state": "Indiana", "abbr": "IN", "incumbent": "Todd Young", "party": "R", "nextElection": 2028, "raceDesc": "Republican Todd Young, a former Marine officer, won this seat in 2016 by defeating former senator and governor Evan Bayh. He was reelected in 2022 by 21 points. The seat is next up in 2028." },
  { "state": "Kansas", "abbr": "KS", "incumbent": "Jerry Moran", "party": "R", "nextElection": 2028, "raceDesc": "Republican Jerry Moran has held this seat since 2011 after 14 years representing western Kansas in the House. He won a third term in 2022 by 23 points. The seat is next up in 2028." },
  { "state": "Kentucky", "abbr": "KY", "incumbent": "Rand Paul", "party": "R", "nextElection": 2028, "raceDesc": "Republican Rand Paul, an ophthalmologist and son of former congressman Ron Paul, has held this seat since 2011. He ran for president in 2016 and is known for his libertarian votes against his own party. The seat is next up in 2028." },
  { "state": "Louisiana", "abbr": "LA", "incumbent": "John Kennedy", "party": "R", "nextElection": 2028, "raceDesc": "Republican John Kennedy, Louisiana's former state treasurer, has held this seat since 2017 and is known for his folksy one-liners in committee hearings. He was a Democrat until 2007. He won reelection in 2022 with 62% in the state's jungle primary, and the seat is next up in 2028." },
  { "state": "Maryland", "abbr": "MD", "incumbent": "Chris Van Hollen", "party": "D", "nextElection": 2028, "raceDesc": "Democrat Chris Van Hollen has held this seat since 2017 after 14 years in the House, where he chaired the Democratic Congressional Campaign Committee. He won reelection in 2022 with 66% of the vote. The seat is next up in 2028." },
  { "state": "Missouri", "abbr": "MO", "incumbent": "Eric Schmitt", "party": "R", "nextElection": 2028, "raceDesc": "Republican Eric Schmitt, Missouri's former attorney general, won this seat in 2022, succeeding Roy Blunt. He beat Democrat Trudy Busch Valentine, an heir to the Anheuser-Busch fortune, by 13 points. The seat is next up in 2028." },
  { "state": "North Carolina", "abbr": "NC", "incumbent": "Ted Budd", "party": "R", "nextElection": 2028, "raceDesc": "Republican Ted Budd, a former congressman and gun-store owner, won this seat in 2022 over former state Supreme Court chief justice Cheri Beasley by three points. He succeeded Richard Burr. The seat is next up in 2028." },
  { "state": "North Dakota", "abbr": "ND", "incumbent": "John Hoeven", "party": "R", "nextElection": 2028, "raceDesc": "Republican John Hoeven, a former three-term governor, has held this seat since 2011. He won his first Senate race with 76% of the vote and was reelected in 2022. The seat is next up in 2028." },
  { "state": "New Hampshire", "abbr": "NH", "incumbent": "Maggie Hassan", "party": "D", "nextElection": 2028, "raceDesc": "Democrat Maggie Hassan, a former two-term governor, won this seat in 2016 by unseating Kelly Ayotte by just 1,017 votes. She won reelection in 2022 by nine points. The seat is next up in 2028." },
  { "state": "Nevada", "abbr": "NV", "incumbent": "Catherine Cortez Masto", "party": "D", "nextElection": 2028, "raceDesc": "Democrat Catherine Cortez Masto, Nevada's former attorney general, became the first Latina senator in 2016. She held the seat in 2022 by less than a point over Adam Laxalt, one of the closest races of that cycle. The seat is next up in 2028." },
  { "state": "New York", "abbr": "NY", "incumbent": "Chuck Schumer", "party": "D", "nextElection": 2028, "raceDesc": "Democrat Chuck Schumer has held this seat since 1999, when he unseated Republican Al D'Amato, and has led Senate Democrats since 2017. He won his fifth term in 2022. The seat is next up in 2028." },
  { "state": "Oklahoma", "abbr": "OK", "incumbent": "James Lankford", "party": "R", "nextElection": 2028, "raceDesc": "Republican James Lankford won this seat in a 2014 special election after two terms in the House. He has won each race with more than 64% of the vote. The seat is next up in 2028." },
  { "state": "Oregon", "abbr": "OR", "incumbent": "Ron Wyden", "party": "D", "nextElection": 2028, "raceDesc": "Democrat Ron Wyden won this seat in a 1996 special election, the first Senate race in the country conducted entirely by mail. He is the top Democrat on the Finance Committee and won his fifth full term in 2022. The seat is next up in 2028." },
  { "state": "Pennsylvania", "abbr": "PA", "incumbent": "John Fetterman", "party": "D", "nextElection": 2028, "raceDesc": "Democrat John Fetterman, the former lieutenant governor, won this seat in 2022 by five points over Mehmet Oz despite suffering a stroke during the campaign. He has broken with his party on several high-profile votes. The seat is next up in 2028." },
  { "state": "South Carolina", "abbr": "SC", "incumbent": "Tim Scott", "party": "R", "nextElection": 2028, "raceDesc": "Republican Tim Scott was appointed in 2013 and in 2014 became the first Black candidate elected to the Senate from the South since Reconstruction. He ran for president in 2024 and chairs the National Republican Senatorial Committee. The seat is next up in 2028." },
  { "state": "South Dakota", "abbr": "SD", "incumbent": "John Thune", "party": "R", "nextElection": 2028, "raceDesc": "Republican John Thune, the Senate majority leader since 2025, first won this seat in 2004 by unseating Democratic leader Tom Daschle. He won his fourth term in 2022 with 70% of the vote. The seat is next up in 2028." },
  { "state": "Utah", "abbr": "UT", "incumbent": "Mike Lee", "party": "R", "nextElection": 2028, "raceDesc": "Republican Mike Lee won this seat in 2010 after incumbent Bob Bennett was eliminated at the state party convention. In 2022 he beat independent Evan McMullin, who had Democratic backing, by 10 points. The seat is next up in 2028." },
  { "state": "Vermont", "abbr": "VT", "incumbent": "Peter Welch", "party": "D", "nextElection": 2028, "raceDesc": "Democrat Peter Welch won this seat in 2022 after 16 years as Vermont's only House member, succeeding Patrick Leahy, who had held it since 1975. He won with 68% of the vote. The seat is next up in 2028." },
  { "state": "Washington", "abbr": "WA", "incumbent": "Patty Murray", "party": "D", "nextElection": 2028, "raceDesc": "Democrat Patty Murray, who ran in 1992 as a \"mom in tennis shoes,\" has held this seat since 1993. She became the first woman to chair the Senate Appropriations Committee in 2023. She won her sixth term in 2022, and the seat is next up in 2028." },
  { "state": "Wisconsin", "abbr": "WI", "incumbent": "Ron Johnson", "party": "R", "nextElection": 2028, "raceDesc": "Republican Ron Johnson, a businessman, has held this seat since 2011 after unseating Russ Feingold, whom he beat again in 2016. He won a third term in 2022 by just one point over Mandela Barnes. The seat is next up in 2028." }
];

export const senateCurrent: Record<string, ["D" | "R" | "I", "D" | "R" | "I"]> = {
  "AK": ["R", "R"],
  "AL": ["R", "R"],
  "AR": ["R", "R"],
  "CO": ["D", "D"],
  "DE": ["D", "D"],
  "GA": ["D", "D"],
  "IA": ["R", "R"],
  "ID": ["R", "R"],
  "IL": ["D", "D"],
  "KS": ["R", "R"],
  "KY": ["R", "R"],
  "LA": ["R", "R"],
  "MA": ["D", "D"],
  "ME": ["D", "R"],
  "MI": ["D", "D"],
  "MN": ["D", "D"],
  "MS": ["R", "R"],
  "MT": ["R", "R"],
  "NC": ["R", "R"],
  "NE": ["R", "R"],
  "NH": ["D", "D"],
  "NJ": ["D", "D"],
  "NM": ["D", "D"],
  "OK": ["R", "R"],
  "OR": ["D", "D"],
  "RI": ["D", "D"],
  "SC": ["R", "R"],
  "SD": ["R", "R"],
  "TN": ["R", "R"],
  "TX": ["R", "R"],
  "VA": ["D", "D"],
  "WV": ["R", "R"],
  "WY": ["R", "R"],
  "FL": ["R", "R"],
  "OH": ["R", "R"],
  "AZ": ["D", "D"],
  "CA": ["D", "D"],
  "CT": ["D", "D"],
  "HI": ["D", "D"],
  "IN": ["R", "R"],
  "MD": ["D", "D"],
  "MO": ["R", "R"],
  "ND": ["R", "R"],
  "NV": ["D", "D"],
  "NY": ["D", "D"],
  "PA": ["R", "D"],
  "UT": ["R", "R"],
  "VT": ["D", "D"],
  "WA": ["D", "D"],
  "WI": ["D", "R"]
};

export const governorData: Bare<RaceForecast>[] = [
  {
    "id": "AK",
    "name": "Alaska",
    "state": "Alaska",
    "raceType": "governor",
    "termLength": 4,
    "raceDesc": "With Mike Dunleavy term-limited, his successor will be chosen by ranked-choice voting among four finalists: Democrat Jonathan Kreiss-Tomkins, a former state representative from Sitka, and three Republicans, activist Bernadette Wilson, former Anchorage mayor Dave Bronson and former attorney general Treg Taylor. Taylor made the ballot after Democrat Tom Begich withdrew following the primary. With the Republican vote split three ways, how Republicans rank each other could decide the outcome.",
    "polyDem": 0.89,
    "polyRep": 0.11,
    "candidates": {
      "dem": { "name": "Jonathan Kreiss-Tomkins", "party": "D", "incumbent": false },
      "rep": { "name": "Bernadette Wilson", "party": "R", "incumbent": false }
    },
    "seatHolder": "Mike Dunleavy",
    "seatParty": "R"
  },
  {
    "id": "AL",
    "name": "Alabama",
    "state": "Alabama",
    "raceType": "governor",
    "termLength": 4,
    "raceDesc": "This is a rematch of the 2020 Senate race: Senator Tommy Tuberville, who unseated Doug Jones by 20 points that year, now faces him for the open governorship. Tuberville's residency has been challenged, since Alabama requires governors to have lived in the state for seven years, a question that dates to his years living in Florida. Democrats have not won a governor's race in Alabama since 1998.",
    "polyDem": 0.06,
    "polyRep": 0.94,
    "candidates": {
      "dem": { "name": "Doug Jones", "party": "D", "incumbent": false },
      "rep": { "name": "Tommy Tuberville", "party": "R", "incumbent": false }
    },
    "seatHolder": "Kay Ivey",
    "seatParty": "R"
  },
  {
    "id": "AR",
    "name": "Arkansas",
    "state": "Arkansas",
    "raceType": "governor",
    "termLength": 4,
    "raceDesc": "Republican Sarah Huckabee Sanders, the former White House press secretary and daughter of former governor Mike Huckabee, seeks a second term against Democratic state senator Fredrick Love. Sanders won by 28 points in 2022 and ran unopposed in the March primary. Arkansas last elected a Democratic governor, Mike Beebe, in 2010.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Fredrick Love", "party": "D", "incumbent": false },
      "rep": { "name": "Sarah Huckabee Sanders", "party": "R", "incumbent": true }
    },
    "seatHolder": "Sarah Huckabee Sanders",
    "seatParty": "R"
  },
  {
    "id": "AZ",
    "name": "Arizona",
    "state": "Arizona",
    "raceType": "governor",
    "termLength": 4,
    "raceDesc": "Democrat Katie Hobbs, who beat Kari Lake by less than a point in 2022, seeks a second term against Republican congressman Andy Biggs, a former House Freedom Caucus chair who easily beat fellow congressman David Schweikert in the primary. It is the first Arizona governor's race with lieutenant governor running mates, and Hobbs chose former Mesa mayor John Giles, an independent. Arizona is one of five states Trump won in 2024 where a Democratic governorship is on the ballot.",
    "polyDem": 0.94,
    "polyRep": 0.06,
    "candidates": {
      "dem": { "name": "Katie Hobbs", "party": "D", "incumbent": true },
      "rep": { "name": "Andy Biggs", "party": "R", "incumbent": false }
    },
    "seatHolder": "Katie Hobbs",
    "seatParty": "D"
  },
  {
    "id": "CA",
    "name": "California",
    "state": "California",
    "raceType": "governor",
    "termLength": 4,
    "raceDesc": "With Gavin Newsom term-limited, the top-two primary produced a Democrat-versus-Republican general election between former HHS secretary Xavier Becerra and Trump-endorsed commentator Steve Hilton, a former adviser to UK prime minister David Cameron. Becerra came out of a crowded field that was upended when front-runner Eric Swalwell left the race and resigned from Congress in April amid sexual assault allegations. Republicans have not won a California governor's race since Arnold Schwarzenegger in 2006.",
    "polyDem": 0.97,
    "polyRep": 0.03,
    "candidates": {
      "dem": { "name": "Xavier Becerra", "party": "D", "incumbent": false },
      "rep": { "name": "Steve Hilton", "party": "R", "incumbent": false }
    },
    "seatHolder": "Gavin Newsom",
    "seatParty": "D"
  },
  {
    "id": "CO",
    "name": "Colorado",
    "state": "Colorado",
    "raceType": "governor",
    "termLength": 4,
    "raceDesc": "Attorney General Phil Weiser beat U.S. senator Michael Bennet for the Democratic nomination, 57% to 43%, to succeed term-limited Jared Polis, and would be Colorado's second consecutive Jewish governor. He faces Republican ministry leader Victor Marx, who edged state senator Barbara Kirkmeyer by half a point. Republicans haven't won a governor's race in Colorado since 2002.",
    "polyDem": 0.97,
    "polyRep": 0.03,
    "candidates": {
      "dem": { "name": "Phil Weiser", "party": "D", "incumbent": false },
      "rep": { "name": "Victor Marx", "party": "R", "incumbent": false }
    },
    "seatHolder": "Jared Polis",
    "seatParty": "D"
  },
  {
    "id": "CT",
    "name": "Connecticut",
    "state": "Connecticut",
    "raceType": "governor",
    "termLength": 4,
    "raceDesc": "Democrat Ned Lamont, consistently one of the most popular governors in the country, is running for a third term after beating progressive state representative Josh Elliott in August. It was the first primary challenge to a sitting Connecticut governor since Ella Grasso in 1978. Republican state senator Ryan Fazio of Greenwich became the nominee after former New Britain mayor Erin Stewart, the early front-runner, dropped out the day before the convention.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Ned Lamont", "party": "D", "incumbent": true },
      "rep": { "name": "Ryan Fazio", "party": "R", "incumbent": false }
    },
    "seatHolder": "Ned Lamont",
    "seatParty": "D"
  },
  {
    "id": "FL",
    "name": "Florida",
    "state": "Florida",
    "raceType": "governor",
    "termLength": 4,
    "raceDesc": "Trump-endorsed congressman Byron Donalds won the Republican primary with 48% to succeed Ron DeSantis. Democrats nominated David Jolly, a former Republican congressman, whose running mate is former congresswoman Gwen Graham. Republicans have won every Florida governor's race since 1998, and a Donalds win would make him the state's first Black governor.",
    "polyDem": 0.35,
    "polyRep": 0.65,
    "candidates": {
      "dem": { "name": "David Jolly", "party": "D", "incumbent": false },
      "rep": { "name": "Byron Donalds", "party": "R", "incumbent": false }
    },
    "seatHolder": "Ron DeSantis",
    "seatParty": "R"
  },
  {
    "id": "GA",
    "name": "Georgia",
    "state": "Georgia",
    "raceType": "governor",
    "termLength": 4,
    "raceDesc": "Healthcare executive Rick Jackson beat Lieutenant Governor Burt Jones in a Republican runoff and faces former Atlanta mayor Keisha Lance Bottoms for the seat Brian Kemp is leaving. Democratic primary turnout topped Republican turnout for the first time since 2006, and Bottoms would be the first Black woman elected governor of any state. Democrats have not won a Georgia governor's race since 1998.",
    "polyDem": 0.7,
    "polyRep": 0.3,
    "candidates": {
      "dem": { "name": "Keisha Lance Bottoms", "party": "D", "incumbent": false },
      "rep": { "name": "Rick Jackson", "party": "R", "incumbent": false }
    },
    "seatHolder": "Brian Kemp",
    "seatParty": "R"
  },
  {
    "id": "HI",
    "name": "Hawaii",
    "state": "Hawaii",
    "raceType": "governor",
    "termLength": 4,
    "raceDesc": "Democrat Josh Green, a physician and former lieutenant governor, seeks a second term after winning his primary with 88.5% of the vote. He faces Republican businessman Gary Cordery. Green won by 26 points in 2022, and Republicans haven't won a governor's race in Hawaii since Linda Lingle in 2006.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Josh Green", "party": "D", "incumbent": true },
      "rep": { "name": "Gary Cordery", "party": "R", "incumbent": false }
    },
    "seatHolder": "Josh Green",
    "seatParty": "D"
  },
  {
    "id": "IA",
    "name": "Iowa",
    "state": "Iowa",
    "raceType": "governor",
    "termLength": 4,
    "raceDesc": "State Auditor Rob Sand, the only Democrat to win statewide in Iowa in 2022, faces Republican businessman Zach Lahn, who upset Trump-endorsed congressman Randy Feenstra in the June primary. Lahn has faced carpetbagging attacks over years spent living in Kansas. This is Iowa's first open governor's race since 2006, which is also the last time a Democrat won one.",
    "polyDem": 0.88,
    "polyRep": 0.12,
    "candidates": {
      "dem": { "name": "Rob Sand", "party": "D", "incumbent": false },
      "rep": { "name": "Zach Lahn", "party": "R", "incumbent": false }
    },
    "seatHolder": "Kim Reynolds",
    "seatParty": "R"
  },
  {
    "id": "ID",
    "name": "Idaho",
    "state": "Idaho",
    "raceType": "governor",
    "termLength": 4,
    "raceDesc": "Republican Brad Little seeks a third term after beating a primary challenger 59% to 29%. He faces Democratic attorney Terri Pickens, the party's 2022 nominee for lieutenant governor. Democrats have not won a governor's race in Idaho since Cecil Andrus in 1990.",
    "polyDem": 0.01,
    "polyRep": 0.99,
    "candidates": {
      "dem": { "name": "Terri Pickens", "party": "D", "incumbent": false },
      "rep": { "name": "Brad Little", "party": "R", "incumbent": true }
    },
    "seatHolder": "Brad Little",
    "seatParty": "R"
  },
  {
    "id": "IL",
    "name": "Illinois",
    "state": "Illinois",
    "raceType": "governor",
    "termLength": 4,
    "raceDesc": "Democrat JB Pritzker seeks a rare third term in a rematch with Republican Darren Bailey, whom he beat by 12.5 points in 2022. It is Illinois's first governor's rematch since 1986, and Pritzker would be the first Illinois governor elected to a third term since Jim Thompson in 1982. His running mate is former deputy governor Christian Mitchell, since Lieutenant Governor Juliana Stratton is running for Senate.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "JB Pritzker", "party": "D", "incumbent": true },
      "rep": { "name": "Darren Bailey", "party": "R", "incumbent": false }
    },
    "seatHolder": "JB Pritzker",
    "seatParty": "D"
  },
  {
    "id": "KS",
    "name": "Kansas",
    "state": "Kansas",
    "raceType": "governor",
    "termLength": 4,
    "raceDesc": "Democrat Laura Kelly is term-limited, and Senate President Ty Masterson, a Republican, faces Democratic state senator Cindy Holscher for the open seat. Kansas regularly elects Democratic governors despite voting Republican for president, and no party has held the governorship for more than two straight terms since 1957. Kansas is the only state Trump won by double digits in 2024 where Democrats are defending a governorship this year.",
    "polyDem": 0.33,
    "polyRep": 0.67,
    "candidates": {
      "dem": { "name": "Cindy Holscher", "party": "D", "incumbent": false },
      "rep": { "name": "Ty Masterson", "party": "R", "incumbent": false }
    },
    "seatHolder": "Laura Kelly",
    "seatParty": "D"
  },
  {
    "id": "MA",
    "name": "Massachusetts",
    "state": "Massachusetts",
    "raceType": "governor",
    "termLength": 4,
    "raceDesc": "Democrat Maura Healey, the first woman elected governor of Massachusetts, seeks a second term against Republican Michael Minogue, the former CEO of the heart-pump maker Abiomed. Minogue won the Republican primary with 76%. Massachusetts has a long record of electing moderate Republican governors like Charlie Baker, but Healey won by 29 points in 2022.",
    "polyDem": 0.97,
    "polyRep": 0.03,
    "candidates": {
      "dem": { "name": "Maura Healey", "party": "D", "incumbent": true },
      "rep": { "name": "Michael Minogue", "party": "R", "incumbent": false }
    },
    "seatHolder": "Maura Healey",
    "seatParty": "D"
  },
  {
    "id": "MD",
    "name": "Maryland",
    "state": "Maryland",
    "raceType": "governor",
    "termLength": 4,
    "raceDesc": "Democrat Wes Moore is running for a second term in a rematch with Republican Dan Cox, whom he beat by 32 points in 2022. For the second straight cycle, Democrats ran ads boosting Cox in the Republican primary, seeing him as the weaker general election opponent. No incumbent Democratic governor of Maryland has lost reelection since 1950.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Wes Moore", "party": "D", "incumbent": true },
      "rep": { "name": "Dan Cox", "party": "R", "incumbent": false }
    },
    "seatHolder": "Wes Moore",
    "seatParty": "D"
  },
  {
    "id": "ME",
    "name": "Maine",
    "state": "Maine",
    "raceType": "governor",
    "termLength": 4,
    "raceDesc": "With Janet Mills term-limited, Democrat Hannah Pingree, a former Maine House speaker and daughter of Representative Chellie Pingree, faces Republican Bobby Charles and independent Rick Bennett, a former Republican state Senate president. Unlike Maine's federal races, the general election is decided by plurality rather than ranked choice. No Republican candidate for governor has won a majority of the vote in Maine since 1962.",
    "polyDem": 0.96,
    "polyRep": 0.04,
    "candidates": {
      "dem": { "name": "Hannah Pingree", "party": "D", "incumbent": false },
      "rep": { "name": "Robert Charles", "party": "R", "incumbent": false }
    },
    "seatHolder": "Janet Mills",
    "seatParty": "D"
  },
  {
    "id": "MI",
    "name": "Michigan",
    "state": "Michigan",
    "raceType": "governor",
    "termLength": 4,
    "raceDesc": "With Gretchen Whitmer term-limited, Secretary of State Jocelyn Benson, a Democrat, faces Trump-endorsed Republican congressman John James, who took just 50.1% in his primary. Former Detroit mayor Mike Duggan, once a significant independent candidate, withdrew. Michigan narrowly backed Trump in 2024, but Democrats have held every statewide office since 2018, and Republicans haven't won a governor's race there since 2014.",
    "polyDem": 0.96,
    "polyRep": 0.04,
    "candidates": {
      "dem": { "name": "Jocelyn Benson", "party": "D", "incumbent": false },
      "rep": { "name": "John James", "party": "R", "incumbent": false }
    },
    "seatHolder": "Gretchen Whitmer",
    "seatParty": "D"
  },
  {
    "id": "MN",
    "name": "Minnesota",
    "state": "Minnesota",
    "raceType": "governor",
    "termLength": 4,
    "raceDesc": "Tim Walz dropped his bid for a third term in January amid a scandal over fraud in state-funded social services programs. Senator Amy Klobuchar is running for the seat against Republican House Speaker Lisa Demuth, who beat Trump-endorsed MyPillow CEO Mike Lindell in the primary, so Minnesota will elect its first female governor either way. Republicans haven't won there since Tim Pawlenty in 2006.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Amy Klobuchar", "party": "D", "incumbent": false },
      "rep": { "name": "Lisa Demuth", "party": "R", "incumbent": false }
    },
    "seatHolder": "Tim Walz",
    "seatParty": "D"
  },
  {
    "id": "NE",
    "name": "Nebraska",
    "state": "Nebraska",
    "raceType": "governor",
    "termLength": 4,
    "raceDesc": "Republican Jim Pillen, a hog farmer and former University of Nebraska regent, seeks a second term against Democratic former state senator Lynne Walz. Pillen won by 23 points in 2022. Democrats have not won a Nebraska governor's race since Ben Nelson in 1994.",
    "polyDem": 0.1,
    "polyRep": 0.9,
    "candidates": {
      "dem": { "name": "Lynne Walz", "party": "D", "incumbent": false },
      "rep": { "name": "Jim Pillen", "party": "R", "incumbent": true }
    },
    "seatHolder": "Jim Pillen",
    "seatParty": "R"
  },
  {
    "id": "NH",
    "name": "New Hampshire",
    "state": "New Hampshire",
    "raceType": "governor",
    "termLength": 2,
    "raceDesc": "Republican Kelly Ayotte, the former U.S. senator elected governor by 9 points in 2024, seeks a second two-year term against Democratic former executive councilor Cinde Warmington. New Hampshire has voted Democratic for president in every election since 2004 but has elected Republican governors in every race since 2016. Along with Vermont, it is one of two Harris-won states where a Republican governor is on the ballot.",
    "polyDem": 0.14,
    "polyRep": 0.86,
    "candidates": {
      "dem": { "name": "Cinde Warmington", "party": "D", "incumbent": false },
      "rep": { "name": "Kelly Ayotte", "party": "R", "incumbent": true }
    },
    "seatHolder": "Kelly Ayotte",
    "seatParty": "R"
  },
  {
    "id": "NM",
    "name": "New Mexico",
    "state": "New Mexico",
    "raceType": "governor",
    "termLength": 4,
    "raceDesc": "Former Interior Secretary Deb Haaland, the first Native American to serve in a presidential cabinet, is the Democratic nominee to succeed term-limited Michelle Lujan Grisham. She faces Republican Gregg Hull, the longtime mayor of Rio Rancho. Haaland would be the first Native American woman elected governor of any state, and New Mexico hasn't elected a Republican governor since Susana Martinez in 2014.",
    "polyDem": 0.96,
    "polyRep": 0.04,
    "candidates": {
      "dem": { "name": "Deb Haaland", "party": "D", "incumbent": false },
      "rep": { "name": "Gregg Hull", "party": "R", "incumbent": false }
    },
    "seatHolder": "Michelle Lujan Grisham",
    "seatParty": "D"
  },
  {
    "id": "NV",
    "name": "Nevada",
    "state": "Nevada",
    "raceType": "governor",
    "termLength": 4,
    "raceDesc": "Republican Joe Lombardo, the former Clark County sheriff who was the only challenger to unseat a sitting governor in 2022, seeks a second term against Democratic attorney general Aaron Ford. Lombardo beat Steve Sisolak by 1.5 points, and Ford would be Nevada's first Black governor. In a state Trump carried in 2024, this is one of the closest governor's races in the country.",
    "polyDem": 0.76,
    "polyRep": 0.24,
    "candidates": {
      "dem": { "name": "Aaron Ford", "party": "D", "incumbent": false },
      "rep": { "name": "Joe Lombardo", "party": "R", "incumbent": true }
    },
    "seatHolder": "Joe Lombardo",
    "seatParty": "R"
  },
  {
    "id": "NY",
    "name": "New York",
    "state": "New York",
    "raceType": "governor",
    "termLength": 4,
    "raceDesc": "Democrat Kathy Hochul, who became governor when Andrew Cuomo resigned in 2021, is seeking a second full term. After Elise Stefanik dropped out, Trump backed Nassau County executive Bruce Blakeman, now the Republican nominee. Hochul's 6-point win over Lee Zeldin in 2022 was the closest New York governor's race since 1994, but Republicans have not won any statewide race there since George Pataki in 2002.",
    "polyDem": 0.96,
    "polyRep": 0.04,
    "candidates": {
      "dem": { "name": "Kathy Hochul", "party": "D", "incumbent": true },
      "rep": { "name": "Bruce Blakeman", "party": "R", "incumbent": false }
    },
    "seatHolder": "Kathy Hochul",
    "seatParty": "D"
  },
  {
    "id": "OH",
    "name": "Ohio",
    "state": "Ohio",
    "raceType": "governor",
    "termLength": 4,
    "raceDesc": "Biotech entrepreneur and 2024 presidential candidate Vivek Ramaswamy faces former state health director Amy Acton, who became well known during the COVID-19 pandemic, for the seat Mike DeWine is leaving. Ramaswamy would be the nation's first Hindu governor, and Acton would be Ohio's first woman and first Jewish governor. Democrats haven't won a governor's race in Ohio since Ted Strickland in 2006.",
    "rcpDem": 0.46299999999999997,
    "rcpRep": 0.46,
    "polyDem": 0.82,
    "polyRep": 0.18,
    "candidates": {
      "dem": { "name": "Amy Acton", "party": "D", "incumbent": false },
      "rep": { "name": "Vivek Ramaswamy", "party": "R", "incumbent": false }
    },
    "seatHolder": "Mike DeWine",
    "seatParty": "R"
  },
  {
    "id": "OK",
    "name": "Oklahoma",
    "state": "Oklahoma",
    "raceType": "governor",
    "termLength": 4,
    "raceDesc": "Former state senator Mike Mazzei beat Attorney General Gentner Drummond by about 2,000 votes in the August Republican runoff to become the nominee for term-limited Kevin Stitt's seat. He faces House Minority Leader Cyndi Munson, a Democrat. Democrats haven't won any statewide race in Oklahoma since Brad Henry's reelection as governor in 2006.",
    "polyDem": 0.08,
    "polyRep": 0.92,
    "candidates": {
      "dem": { "name": "Cyndi Munson", "party": "D", "incumbent": false },
      "rep": { "name": "Mike Mazzei", "party": "R", "incumbent": false }
    },
    "seatHolder": "Kevin Stitt",
    "seatParty": "R"
  },
  {
    "id": "OR",
    "name": "Oregon",
    "state": "Oregon",
    "raceType": "governor",
    "termLength": 4,
    "raceDesc": "Democrat Tina Kotek seeks a second term in a rematch with Republican Christine Drazan, whom she beat 47% to 43.5% in a three-way race in 2022. It is Oregon's first governor's rematch since 1978. Oregon hasn't elected a Republican governor since Victor Atiyeh in 1982.",
    "polyDem": 0.84,
    "polyRep": 0.16,
    "candidates": {
      "dem": { "name": "Tina Kotek", "party": "D", "incumbent": true },
      "rep": { "name": "Christine Drazan", "party": "R", "incumbent": false }
    },
    "seatHolder": "Tina Kotek",
    "seatParty": "D"
  },
  {
    "id": "PA",
    "name": "Pennsylvania",
    "state": "Pennsylvania",
    "raceType": "governor",
    "termLength": 4,
    "raceDesc": "Democrat Josh Shapiro, who won by nearly 15 points in 2022 and is often mentioned as a 2028 presidential contender, seeks a second term against Republican state treasurer Stacy Garrity. Both ran unopposed in their primaries. Garrity would be Pennsylvania's first female governor, and the race is one of five Trump-won states where a Democratic governor is on the ballot.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Josh Shapiro", "party": "D", "incumbent": true },
      "rep": { "name": "Stacy Garrity", "party": "R", "incumbent": false }
    },
    "seatHolder": "Josh Shapiro",
    "seatParty": "D"
  },
  {
    "id": "RI",
    "name": "Rhode Island",
    "state": "Rhode Island",
    "raceType": "governor",
    "termLength": 4,
    "raceDesc": "Governor Dan McKee lost the September Democratic primary to former CVS executive Helena Foulkes, a rematch of their close 2022 race driven largely by anger over the long closure of the Washington Bridge. It was the first time a Rhode Island governor had lost renomination since 1994. Foulkes faces Republican Aaron Guckian in a state where Republicans haven't won statewide since 2006.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Helena Foulkes", "party": "D", "incumbent": false },
      "rep": { "name": "Aaron Guckian", "party": "R", "incumbent": false }
    },
    "seatHolder": "Dan McKee",
    "seatParty": "D"
  },
  {
    "id": "SC",
    "name": "South Carolina",
    "state": "South Carolina",
    "raceType": "governor",
    "termLength": 4,
    "raceDesc": "Attorney General Alan Wilson, son of Representative Joe Wilson, won the Republican runoff with 68.6% over Lieutenant Governor Pamela Evette after Trump endorsed both of them. He faces Democratic state representative Jermaine Johnson of Columbia for the seat Henry McMaster is leaving. Democrats haven't won a governor's race in South Carolina since 1998.",
    "polyDem": 0.04,
    "polyRep": 0.96,
    "candidates": {
      "dem": { "name": "Jermaine Johnson", "party": "D", "incumbent": false },
      "rep": { "name": "Alan Wilson", "party": "R", "incumbent": false }
    },
    "seatHolder": "Henry McMaster",
    "seatParty": "R"
  },
  {
    "id": "SD",
    "name": "South Dakota",
    "state": "South Dakota",
    "raceType": "governor",
    "termLength": 4,
    "raceDesc": "Republican Larry Rhoden, who took over when Kristi Noem left to become Homeland Security secretary in 2025, trailed businessman Toby Doeden in a crowded primary that also included congressman Dusty Johnson, then won the July runoff with 71%. He faces Democratic party executive director Dan Ahlers. Democrats haven't won a governor's race in South Dakota since 1974.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Dan Ahlers", "party": "D", "incumbent": false },
      "rep": { "name": "Larry Rhoden", "party": "R", "incumbent": true }
    },
    "seatHolder": "Larry Rhoden",
    "seatParty": "R"
  },
  {
    "id": "TN",
    "name": "Tennessee",
    "state": "Tennessee",
    "raceType": "governor",
    "termLength": 4,
    "raceDesc": "Senator Marsha Blackburn won the Republican primary with 43.6% over congressman John Rose to succeed term-limited Bill Lee, and faces Memphis city councilor Jerri Green. Either would be Tennessee's first female governor. Democrats haven't won a statewide race in Tennessee since Phil Bredesen's reelection in 2006.",
    "polyDem": 0.06,
    "polyRep": 0.94,
    "candidates": {
      "dem": { "name": "Jerri Green", "party": "D", "incumbent": false },
      "rep": { "name": "Marsha Blackburn", "party": "R", "incumbent": false }
    },
    "seatHolder": "Bill Lee",
    "seatParty": "R"
  },
  {
    "id": "TX",
    "name": "Texas",
    "state": "Texas",
    "raceType": "governor",
    "termLength": 4,
    "raceDesc": "Republican Greg Abbott is seeking a fourth term, and another win would make him the longest-serving governor in Texas history. He faces Democratic state representative Gina Hinojosa of Austin. Abbott has won each of his races by double digits, and Democrats haven't won a Texas governor's race since Ann Richards in 1990.",
    "polyDem": 0.4,
    "polyRep": 0.6,
    "candidates": {
      "dem": { "name": "Gina Hinojosa", "party": "D", "incumbent": false },
      "rep": { "name": "Greg Abbott", "party": "R", "incumbent": true }
    },
    "seatHolder": "Greg Abbott",
    "seatParty": "R"
  },
  {
    "id": "VT",
    "name": "Vermont",
    "state": "Vermont",
    "raceType": "governor",
    "termLength": 2,
    "raceDesc": "Republican Phil Scott, often ranked the most popular governor in the country, seeks a sixth two-year term against Democratic economist Amanda Janoo. Scott won 73% of the vote in 2024 in one of the most Democratic states in the country. Vermont is the only state Kamala Harris won by double digits that has a Republican governor.",
    "polyDem": 0.31,
    "polyRep": 0.69,
    "candidates": {
      "dem": { "name": "Amanda Janoo", "party": "D", "incumbent": false },
      "rep": { "name": "Phil Scott", "party": "R", "incumbent": true }
    },
    "seatHolder": "Phil Scott",
    "seatParty": "R"
  },
  {
    "id": "WI",
    "name": "Wisconsin",
    "state": "Wisconsin",
    "raceType": "governor",
    "termLength": 4,
    "raceDesc": "Tony Evers's retirement opens Wisconsin's first governor's race without an incumbent since 2010, in one of the most evenly divided states in the country. Milwaukee County Executive David Crowley re-entered the Democratic race after briefly dropping out, then upset democratic socialist Francesca Hong despite trailing her by nearly 20 points in polls a week earlier. He faces Trump-endorsed congressman Tom Tiffany, a Freedom Caucus member.",
    "polyDem": 0.86,
    "polyRep": 0.14,
    "candidates": {
      "dem": { "name": "David Crowley", "party": "D", "incumbent": false },
      "rep": { "name": "Tom Tiffany", "party": "R", "incumbent": false }
    },
    "seatHolder": "Tony Evers",
    "seatParty": "D"
  },
  {
    "id": "WY",
    "name": "Wyoming",
    "state": "Wyoming",
    "raceType": "governor",
    "termLength": 4,
    "raceDesc": "Republican state senator Eric Barlow beat State Superintendent Megan Degenfelder in the primary to succeed term-limited Mark Gordon. He faces Democratic perennial candidate Kenneth Casner, who also ran in 2002 and 2018. Democrats haven't won a statewide race in Wyoming since Dave Freudenthal's reelection as governor in 2006.",
    "polyDem": 0.01,
    "polyRep": 0.99,
    "candidates": {
      "dem": { "name": "Ken Casner", "party": "D", "incumbent": false },
      "rep": { "name": "Eric Barlow", "party": "R", "incumbent": false }
    },
    "seatHolder": "Mark Gordon",
    "seatParty": "R"
  }
];

export const governorNoElection: Bare<NoElectionEntry>[] = [
  { "state": "Kentucky", "abbr": "KY", "incumbent": "Andy Beshear", "party": "D", "nextElection": 2027, "termLength": 4, "raceDesc": "Democrat Andy Beshear, son of former governor Steve Beshear, won in 2019 by about 5,000 votes over incumbent Matt Bevin and was reelected by five points in 2023, a rare Democratic streak in a state Trump carried by 31. He is term-limited, and the seat is next up in November 2027." },
  { "state": "Louisiana", "abbr": "LA", "incumbent": "Jeff Landry", "party": "R", "nextElection": 2027, "termLength": 4, "raceDesc": "Republican Jeff Landry, Louisiana's former attorney general and congressman, won in 2023 with 52% in the jungle primary, avoiding a runoff. He succeeded two-term Democrat John Bel Edwards. Landry is eligible for a second term in November 2027." },
  { "state": "Mississippi", "abbr": "MS", "incumbent": "Tate Reeves", "party": "R", "nextElection": 2027, "termLength": 4, "raceDesc": "Republican Tate Reeves, the former lieutenant governor, has served since 2020. He won reelection in 2023 by three points over Brandon Presley, a cousin of Elvis Presley, a closer race than usual for Mississippi. He is term-limited, and the seat is next up in November 2027." },
  { "state": "Delaware", "abbr": "DE", "incumbent": "Matt Meyer", "party": "D", "nextElection": 2028, "termLength": 4, "raceDesc": "Democrat Matt Meyer, the former New Castle County executive, took office in 2025 after defeating Lieutenant Governor Bethany Hall-Long in the Democratic primary. He won the general election by 12 points. Republicans haven't won Delaware's governorship since 1988, and the seat is next up in 2028." },
  { "state": "Indiana", "abbr": "IN", "incumbent": "Mike Braun", "party": "R", "nextElection": 2028, "termLength": 4, "raceDesc": "Republican Mike Braun, a former U.S. senator and businessman, took office in 2025 after winning by 13 points. Republicans have held Indiana's governorship since 2005. The seat is next up in 2028." },
  { "state": "Missouri", "abbr": "MO", "incumbent": "Mike Kehoe", "party": "R", "nextElection": 2028, "termLength": 4, "raceDesc": "Republican Mike Kehoe, the former lieutenant governor, took office in 2025 after winning with 59% of the vote. In 2025 he signed the mid-decade congressional map that targeted Kansas City's Democratic seat. The seat is next up in 2028." },
  { "state": "Montana", "abbr": "MT", "incumbent": "Greg Gianforte", "party": "R", "nextElection": 2028, "termLength": 4, "raceDesc": "Republican Greg Gianforte, a tech entrepreneur, won in 2020, the first Republican to win Montana's governorship since 2000, and was reelected with 59% in 2024. As a House candidate in 2017, he pleaded guilty to assaulting a reporter the night before his special election win. He is term-limited, and the seat is next up in 2028." },
  { "state": "North Carolina", "abbr": "NC", "incumbent": "Josh Stein", "party": "D", "nextElection": 2028, "termLength": 4, "raceDesc": "Democrat Josh Stein, the former attorney general, took office in 2025 after beating Republican Mark Robinson by 15 points. He is North Carolina's first Jewish governor, and Democrats have won eight of the state's last nine governor's races. The seat is next up in 2028." },
  { "state": "North Dakota", "abbr": "ND", "incumbent": "Kelly Armstrong", "party": "R", "nextElection": 2028, "termLength": 4, "raceDesc": "Republican Kelly Armstrong, a former congressman, took office in 2024 after winning with 68%, succeeding Doug Burgum, who became interior secretary. Democrats haven't won North Dakota's governorship since 1988. The seat is next up in 2028." },
  { "state": "Utah", "abbr": "UT", "incumbent": "Spencer Cox", "party": "R", "nextElection": 2028, "termLength": 4, "raceDesc": "Republican Spencer Cox took office in 2021 and won a second term in 2024 despite a strong write-in campaign by former state representative Phil Lyman, finishing with 53%. He launched the \"Disagree Better\" initiative on political civility as chair of the National Governors Association. The seat is next up in 2028." },
  { "state": "Washington", "abbr": "WA", "incumbent": "Bob Ferguson", "party": "D", "nextElection": 2028, "termLength": 4, "raceDesc": "Democrat Bob Ferguson, the former state attorney general, took office in 2025 after beating Dave Reichert by 11 points. Democrats have held Washington's governorship since 1985, the longest active streak for either party in any state. The seat is next up in 2028." },
  { "state": "West Virginia", "abbr": "WV", "incumbent": "Patrick Morrisey", "party": "R", "nextElection": 2028, "termLength": 4, "raceDesc": "Republican Patrick Morrisey, the former attorney general who narrowly lost a 2018 Senate race to Joe Manchin, took office in 2025 after winning with 62%. He succeeded Jim Justice, who moved to the Senate. The seat is next up in 2028." },
  { "state": "New Jersey", "abbr": "NJ", "incumbent": "Mikie Sherrill", "party": "D", "nextElection": 2029, "termLength": 4, "raceDesc": "Democrat Mikie Sherrill, a former Navy helicopter pilot and congresswoman, won in 2025 by 14 points over Jack Ciattarelli, a far wider margin than polls predicted. She succeeded Phil Murphy, and the seat is next up in 2029." },
  { "state": "Virginia", "abbr": "VA", "incumbent": "Abigail Spanberger", "party": "D", "nextElection": 2029, "termLength": 4, "raceDesc": "Democrat Abigail Spanberger, a former CIA officer and congresswoman, won in 2025 by 15 points, becoming Virginia's first female governor. Virginia is the only state that bars governors from serving consecutive terms, so the seat is open again in 2029." }
];

export const houseData: Bare<RaceForecast>[] = [
  {
    "id": "0101",
    "name": "AL-01",
    "state": "Alabama",
    "raceType": "house",
    "raceDesc": "Barry Moore is leaving for the Senate, and former congressman Jerry Carl, who lost this area to Moore in a 2024 member-versus-member primary after the court-ordered map, is trying to come back. He faces Democratic community organizer Clyde Jones in a district the new legislature-drawn map shrank to the Gulf Coast around Mobile and Baldwin counties. It is one of the most Republican seats in the country.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Clyde Jones", "party": "D", "incumbent": false },
      "rep": { "name": "Jerry Carl", "party": "R", "incumbent": false }
    },
    "seatHolder": "Barry Moore",
    "seatParty": "R"
  },
  {
    "id": "0102",
    "name": "AL-02",
    "state": "Alabama",
    "raceType": "house",
    "raceDesc": "Democrat Shomari Figures won this Black-opportunity seat in 2024 under a court-ordered map, but the legislature's new lines swap majority-Black Mobile neighborhoods for the Republican Wiregrass. On the new lines, Trump would have won the district by about 15 points in 2024. Figures faces Republican state representative Rhett Marques in the most competitive House race in Alabama.",
    "polyDem": 0.51,
    "polyRep": 0.49,
    "candidates": {
      "dem": { "name": "Shomari Figures", "party": "D", "incumbent": true },
      "rep": { "name": "Rhett Marques", "party": "R", "incumbent": false }
    },
    "seatHolder": "Shomari Figures",
    "seatParty": "D"
  },
  {
    "id": "0103",
    "name": "AL-03",
    "state": "Alabama",
    "raceType": "house",
    "raceDesc": "Republican Mike Rogers, chairman of the House Armed Services Committee, seeks a 13th term in east Alabama's 3rd, home to Auburn University and the Anniston Army Depot. He faces Democrat Lee McInnis, a retired Defense Intelligence Agency employee. Rogers ran unopposed in 2024, and his lines were left untouched by the new map.",
    "polyDem": 0,
    "polyRep": 1,
    "candidates": {
      "dem": { "name": "Lee McInnis", "party": "D", "incumbent": false },
      "rep": { "name": "Mike Rogers", "party": "R", "incumbent": true }
    },
    "seatHolder": "Mike Rogers",
    "seatParty": "R"
  },
  {
    "id": "0104",
    "name": "AL-04",
    "state": "Alabama",
    "raceType": "house",
    "raceDesc": "North Alabama's 4th is one of the most Republican districts in the country; Trump won it by 67 points in 2024. Robert Aderholt, first elected in 1996 and a senior appropriator, is heavily favored against Democratic nurse Amanda Pusczek. The area was a Yellow Dog Democratic stronghold into the 1990s.",
    "polyDem": 0,
    "polyRep": 1,
    "candidates": {
      "dem": { "name": "Amanda Pusczek", "party": "D", "incumbent": false },
      "rep": { "name": "Robert Aderholt", "party": "R", "incumbent": true }
    },
    "seatHolder": "Robert Aderholt",
    "seatParty": "R"
  },
  {
    "id": "0105",
    "name": "AL-05",
    "state": "Alabama",
    "raceType": "house",
    "raceDesc": "Republican Dale Strong, a former Madison County Commission chairman, seeks a third term in the Huntsville-based 5th, home to NASA's Marshall Space Flight Center and the Army's Redstone Arsenal. He ran unopposed in 2024 and faces Democratic contractor Andrew Sneed. Trump carried the district by nearly 30 points.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Andrew Sneed", "party": "D", "incumbent": false },
      "rep": { "name": "Dale Strong", "party": "R", "incumbent": true }
    },
    "seatHolder": "Dale Strong",
    "seatParty": "R"
  },
  {
    "id": "0106",
    "name": "AL-06",
    "state": "Alabama",
    "raceType": "house",
    "raceDesc": "Republican Gary Palmer, first elected in 2014, seeks another term in the Birmingham-suburbs 6th, the wealthiest district in Alabama. He faces Democrat Maurice Mercer, a former Pelham City Council president. Palmer won with 70% in 2024.",
    "polyDem": 0.01,
    "polyRep": 0.99,
    "candidates": {
      "dem": { "name": "Maurice Mercer", "party": "D", "incumbent": false },
      "rep": { "name": "Gary Palmer", "party": "R", "incumbent": true }
    },
    "seatHolder": "Gary Palmer",
    "seatParty": "R"
  },
  {
    "id": "0107",
    "name": "AL-07",
    "state": "Alabama",
    "raceType": "house",
    "raceDesc": "Democrat Terri Sewell, Alabama's first Black congresswoman, seeks a ninth term in the Black Belt 7th, which includes Selma and parts of Birmingham and Tuscaloosa. The new map pushed the district south and west, but it remains the state's safest Democratic seat. She faces Republican educator Ammie Akin.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Terri Sewell", "party": "D", "incumbent": true },
      "rep": { "name": "Ammie Akin", "party": "R", "incumbent": false }
    },
    "seatHolder": "Terri Sewell",
    "seatParty": "D"
  },
  {
    "id": "0201",
    "name": "AK-01",
    "state": "Alaska",
    "raceType": "house",
    "raceDesc": "Freshman Republican Nick Begich III, grandson of former Democratic congressman Nick Begich Sr., seeks a second term in the largest congressional district in the country. He took the seat in 2024 by beating Mary Peltola, the first Democrat to hold it since 1972; Peltola is now running for Senate. The top-four ranked-choice ballot pairs Begich with commercial fisherman Bill Hill, an independent, and two minor candidates, and Begich is favored.",
    "polyDem": 0.22,
    "polyRep": 0.78,
    "candidates": {
      "dem": { "name": "Bill Hill", "party": "I", "incumbent": false },
      "rep": { "name": "Nick Begich", "party": "R", "incumbent": true }
    },
    "seatHolder": "Nick Begich",
    "seatParty": "R"
  },
  {
    "id": "0401",
    "name": "AZ-01",
    "state": "Arizona",
    "raceType": "house",
    "raceDesc": "David Schweikert gave up this Scottsdale-area seat to run for governor, leaving one of the country's top open-seat battlegrounds. Former Arizona Cardinals kicker and CBS analyst Jay Feely, backed by Trump, faces Democrat Amish Shah, a physician and former state representative who came within four points in 2024. Biden narrowly won the district in 2020 and Trump won it by three in 2024.",
    "polyDem": 0.8,
    "polyRep": 0.2,
    "candidates": {
      "dem": { "name": "Amish Shah", "party": "D", "incumbent": false },
      "rep": { "name": "Jay Feely", "party": "R", "incumbent": false }
    },
    "seatHolder": "David Schweikert",
    "seatParty": "R"
  },
  {
    "id": "0402",
    "name": "AZ-02",
    "state": "Arizona",
    "raceType": "house",
    "raceDesc": "Freedom Caucus Republican Eli Crane, a former Navy SEAL, faces a rematch with former Navajo Nation president Jonathan Nez in this sprawling rural district covering Flagstaff, Prescott and much of the Navajo Nation. Crane won by nine points in 2024, and Trump carried the district by 15.",
    "polyDem": 0.45,
    "polyRep": 0.55,
    "candidates": {
      "dem": { "name": "Jonathan Nez", "party": "D", "incumbent": false },
      "rep": { "name": "Eli Crane", "party": "R", "incumbent": true }
    },
    "seatHolder": "Eli Crane",
    "seatParty": "R"
  },
  {
    "id": "0403",
    "name": "AZ-03",
    "state": "Arizona",
    "raceType": "house",
    "raceDesc": "Democrat Yassamin Ansari, a former Phoenix vice mayor and one of the youngest members of Congress, faces no Republican on the ballot in her second race. The majority-Latino district in downtown and west Phoenix is the most Democratic in Arizona. It was previously held by Ruben Gallego before his Senate run.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Yassamin Ansari", "party": "D", "incumbent": true },
      "rep": { "name": "Republican Candidate", "party": "R", "incumbent": false }
    },
    "seatHolder": "Yassamin Ansari",
    "seatParty": "D"
  },
  {
    "id": "0404",
    "name": "AZ-04",
    "state": "Arizona",
    "raceType": "house",
    "raceDesc": "Democrat Greg Stanton, a former Phoenix mayor, seeks a fifth term in the Tempe-Mesa-Chandler 4th against Republican physician Zuhdi Jasser, founder of the American Islamic Forum for Democracy. Stanton won by about seven points in 2024. The district includes Arizona State University.",
    "polyDem": 0.97,
    "polyRep": 0.03,
    "candidates": {
      "dem": { "name": "Greg Stanton", "party": "D", "incumbent": true },
      "rep": { "name": "Zuhdi Jasser", "party": "R", "incumbent": false }
    },
    "seatHolder": "Greg Stanton",
    "seatParty": "D"
  },
  {
    "id": "0405",
    "name": "AZ-05",
    "state": "Arizona",
    "raceType": "house",
    "raceDesc": "Andy Biggs is running for governor, opening his East Valley seat. Former Pinal County Sheriff Mark Lamb, who ran for Senate in 2024, is the Republican nominee against Democratic nurse Elizabeth Lee. The Gilbert and Queen Creek-based district is one of the most Republican in metro Phoenix, and Trump won it by 20 points.",
    "polyDem": 0.11,
    "polyRep": 0.89,
    "candidates": {
      "dem": { "name": "Elizabeth Lee", "party": "D", "incumbent": false },
      "rep": { "name": "Mark Lamb", "party": "R", "incumbent": false }
    },
    "seatHolder": "Andy Biggs",
    "seatParty": "R"
  },
  {
    "id": "0406",
    "name": "AZ-06",
    "state": "Arizona",
    "raceType": "house",
    "raceDesc": "Republican Juan Ciscomani, who won this Tucson-area seat by 1.5 points in 2022 and 2.5 in 2024, faces Democrat JoAnna Mendoza, a former veterans' services aide to Representative Tom O'Halleran. The district voted for Biden by a tenth of a point in 2020 and Trump by under a point in 2024. It's one of the premier toss-ups of 2026 and the only Arizona district with no part of Maricopa County.",
    "polyDem": 0.93,
    "polyRep": 0.07,
    "candidates": {
      "dem": { "name": "Joanna Mendoza", "party": "D", "incumbent": false },
      "rep": { "name": "Juan Ciscomani", "party": "R", "incumbent": true }
    },
    "seatHolder": "Juan Ciscomani",
    "seatParty": "R"
  },
  {
    "id": "0407",
    "name": "AZ-07",
    "state": "Arizona",
    "raceType": "house",
    "raceDesc": "Democrat Adelita Grijalva won a 2025 special election to succeed her father, Raúl Grijalva, who held southern Arizona seats for 22 years before his death in March 2025. Now running for a full term, she faces Republican Daniel Butierez in a third straight race. The majority-Hispanic district runs along most of Arizona's border with Mexico.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Adelita Grijalva", "party": "D", "incumbent": true },
      "rep": { "name": "Daniel Butierez", "party": "R", "incumbent": false }
    },
    "seatHolder": "Adelita Grijalva",
    "seatParty": "D"
  },
  {
    "id": "0408",
    "name": "AZ-08",
    "state": "Arizona",
    "raceType": "house",
    "raceDesc": "Republican Abe Hamadeh, the 2022 GOP nominee for attorney general who lost by 280 votes, seeks a second term in the northwest Phoenix suburbs, including Sun City West. He faces Democrat Bernadette Greene-Placentia, a truck driver. Hamadeh won by 13 points in 2024.",
    "polyDem": 0.14,
    "polyRep": 0.86,
    "candidates": {
      "dem": { "name": "Bernadette Placentia", "party": "D", "incumbent": false },
      "rep": { "name": "Abraham Hamadeh", "party": "R", "incumbent": true }
    },
    "seatHolder": "Abraham Hamadeh",
    "seatParty": "R"
  },
  {
    "id": "0409",
    "name": "AZ-09",
    "state": "Arizona",
    "raceType": "house",
    "raceDesc": "Republican Paul Gosar, a dentist and one of the House's most conservative members, seeks a ninth term in the western Arizona 9th, which runs along the Colorado River. He faces Democratic Navy veteran Danielle Sterbinsky. Trump won the district by 31 points in 2024.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Danielle Sterbinsky", "party": "D", "incumbent": false },
      "rep": { "name": "Paul Gosar", "party": "R", "incumbent": true }
    },
    "seatHolder": "Paul Gosar",
    "seatParty": "R"
  },
  {
    "id": "0501",
    "name": "AR-01",
    "state": "Arkansas",
    "raceType": "house",
    "raceDesc": "Republican Rick Crawford, first elected in 2010 as the first Republican to win this seat since Reconstruction, seeks a ninth term in Arkansas's most Republican district. He faces Democrat Terri Yarbrough Green, a retired pathologist. Trump carried the Jonesboro-anchored Delta district by 46 points in 2024.",
    "polyDem": 0.01,
    "polyRep": 0.99,
    "candidates": {
      "dem": { "name": "Terri Green", "party": "D", "incumbent": false },
      "rep": { "name": "Rick Crawford", "party": "R", "incumbent": true }
    },
    "seatHolder": "Rick Crawford",
    "seatParty": "R"
  },
  {
    "id": "0502",
    "name": "AR-02",
    "state": "Arkansas",
    "raceType": "house",
    "raceDesc": "Republican French Hill, chairman of the House Financial Services Committee, seeks a seventh term in the Little Rock-based 2nd, the least Republican district in an all-Republican delegation. He faces nuclear engineer Chris Jones, the 2022 Democratic nominee for governor. Democrats' high-water mark here in recent years was 2018, when Clarke Tucker came within six points.",
    "polyDem": 0.24,
    "polyRep": 0.76,
    "candidates": {
      "dem": { "name": "Chris Jones", "party": "D", "incumbent": false },
      "rep": { "name": "French Hill", "party": "R", "incumbent": true }
    },
    "seatHolder": "French Hill",
    "seatParty": "R"
  },
  {
    "id": "0503",
    "name": "AR-03",
    "state": "Arkansas",
    "raceType": "house",
    "raceDesc": "Republican Steve Womack, a senior appropriator and former Rogers mayor, seeks another term in fast-growing Northwest Arkansas, home to Walmart, Tyson Foods and the University of Arkansas. He faces pastor Robb Ryerse, who challenged Womack in the 2018 Republican primary and is now running as a Democrat. Womack has won each race by about 30 points.",
    "polyDem": 0.01,
    "polyRep": 0.99,
    "candidates": {
      "dem": { "name": "Robb Ryerse", "party": "D", "incumbent": false },
      "rep": { "name": "Steve Womack", "party": "R", "incumbent": true }
    },
    "seatHolder": "Steve Womack",
    "seatParty": "R"
  },
  {
    "id": "0504",
    "name": "AR-04",
    "state": "Arkansas",
    "raceType": "house",
    "raceDesc": "Republican Bruce Westerman, chairman of the House Natural Resources Committee and a forester by trade, seeks a seventh term in south and west Arkansas. The district was represented by conservative Democrats like David Pryor and Mike Ross for decades, but Trump won it by 41 points in 2024. Westerman faces Democrat James Russell, a mental health advocate.",
    "polyDem": 0.01,
    "polyRep": 0.99,
    "candidates": {
      "dem": { "name": "James Russell", "party": "D", "incumbent": false },
      "rep": { "name": "Bruce Westerman", "party": "R", "incumbent": true }
    },
    "seatHolder": "Bruce Westerman",
    "seatParty": "R"
  },
  {
    "id": "0601",
    "name": "CA-01",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Republican James Gallagher, the former Assembly Republican leader, won a June special election on the old lines to finish Doug LaMalfa's term. Proposition 50's new map transformed the district, dropping the Oregon-border counties for Democratic territory in Mendocino, Lake and Sonoma, so a seat Trump won easily is now one Harris would have carried by 13. Gallagher faces former state Senate leader Mike McGuire, and this is one of Democrats' likeliest pickups in the country.",
    "polyDem": 0.97,
    "polyRep": 0.03,
    "candidates": {
      "dem": { "name": "Mike McGuire", "party": "D", "incumbent": false },
      "rep": { "name": "James Gallagher", "party": "R", "incumbent": true }
    },
    "seatHolder": "James Gallagher",
    "seatParty": "R"
  },
  {
    "id": "0602",
    "name": "CA-02",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Democrat Jared Huffman, a senior member of the Natural Resources Committee, seeks an eighth term in the North Coast 2nd. The Prop 50 map nearly doubled the district's size by adding conservative Shasta, Siskiyou and Modoc counties, but it remains solidly Democratic. He faces Republican school board trustee Robin Littau.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Jared Huffman", "party": "D", "incumbent": true },
      "rep": { "name": "Robin Littau", "party": "R", "incumbent": false }
    },
    "seatHolder": "Jared Huffman",
    "seatParty": "D"
  },
  {
    "id": "0603",
    "name": "CA-03",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Prop 50 turned the old Republican-held 3rd into a compact Placer, El Dorado and Nevada County seat with more of suburban Sacramento, and Democrat Ami Bera moved over from the 6th to run here. Bera, a physician first elected in 2012, faces Republican Nevada County supervisor Robb Tucker. Harris would have won the new district by about 10 points.",
    "polyDem": 0.97,
    "polyRep": 0.03,
    "candidates": {
      "dem": { "name": "Ami Bera", "party": "D", "incumbent": true },
      "rep": { "name": "Robb Tucker", "party": "R", "incumbent": false }
    },
    "seatHolder": "Ami Bera",
    "seatParty": "D"
  },
  {
    "id": "0604",
    "name": "CA-04",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Democrat Mike Thompson, a Vietnam veteran first elected in 1998 and a leading House voice on gun safety, faces a same-party general election against venture capitalist Eric Jones under California's top-two system. The redrawn district trades Solano County wine country for Sacramento Valley farmland but stays solidly Democratic.",
    "polyDem": 1,
    "polyRep": 0,
    "candidates": {
      "dem": { "name": "Mike Thompson", "party": "D", "incumbent": true },
      "rep": { "name": "Eric Jones", "party": "D", "incumbent": false }
    },
    "seatHolder": "Mike Thompson",
    "seatParty": "D"
  },
  {
    "id": "0605",
    "name": "CA-05",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Republican Tom McClintock, first elected in 2008 and one of the House's most libertarian-leaning members, seeks another term in a Sierra Nevada district that now stretches from Gold Country to the eastern Sierra counties of Inyo and Mono. He faces Democratic engineer Michael Masuda. Prop 50 packed Republican voters here, and Trump would have won it by 21 points.",
    "polyDem": 0.06,
    "polyRep": 0.94,
    "candidates": {
      "dem": { "name": "Michael Masuda", "party": "D", "incumbent": false },
      "rep": { "name": "Tom McClintock", "party": "R", "incumbent": true }
    },
    "seatHolder": "Tom McClintock",
    "seatParty": "R"
  },
  {
    "id": "0606",
    "name": "CA-06",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Kevin Kiley, who left the Republican Party and is running with no party preference after Prop 50 dismantled his old seat, faces former Democratic state senator Richard Pan, the author of California's strict school-vaccination law. Kiley still caucuses with House Republicans. The reshuffled Sacramento-area district would have voted for Harris by about nine points, so Kiley starts as an underdog.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Richard Pan", "party": "D", "incumbent": false },
      "rep": { "name": "Kevin Kiley", "party": "I", "incumbent": true }
    },
    "seatHolder": "Kevin Kiley",
    "seatParty": "R"
  },
  {
    "id": "0607",
    "name": "CA-07",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Democrat Doris Matsui, in Congress since 2005, faces a same-party challenge from Sacramento city councilor Mai Vang under the top-two system. The redrawn district reaches into El Dorado and San Joaquin counties but remains solidly Democratic. Matsui succeeded her late husband, Bob Matsui, who held the seat for 26 years.",
    "polyDem": 1,
    "polyRep": 0,
    "candidates": {
      "dem": { "name": "Doris Matsui", "party": "D", "incumbent": true },
      "rep": { "name": "Mai Vang", "party": "D", "incumbent": false }
    },
    "seatHolder": "Doris Matsui",
    "seatParty": "D"
  },
  {
    "id": "0608",
    "name": "CA-08",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Democrat John Garamendi, a former lieutenant governor and state insurance commissioner, seeks another term in a district that now takes in all of Solano County. He faces Republican businessman Rudy Recile for the third straight election. Garamendi, first elected to Congress in 2009, has won each recent race with about three-quarters of the vote.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "John Garamendi", "party": "D", "incumbent": true },
      "rep": { "name": "Rudy Recile", "party": "R", "incumbent": false }
    },
    "seatHolder": "John Garamendi",
    "seatParty": "D"
  },
  {
    "id": "0609",
    "name": "CA-09",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Democrat Josh Harder won by less than four points in 2024, but Prop 50 made his Stockton-area seat much bluer by cutting its San Joaquin County share and adding Contra Costa territory. He faces Republican coach John McBride. Harris would have won the new district by 12 points.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Josh Harder", "party": "D", "incumbent": true },
      "rep": { "name": "John McBride", "party": "R", "incumbent": false }
    },
    "seatHolder": "Josh Harder",
    "seatParty": "D"
  },
  {
    "id": "0610",
    "name": "CA-10",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Democrat Mark DeSaulnier seeks a seventh term in the Contra Costa-based 10th, which covers Concord, Walnut Creek and the San Ramon Valley. He faces Republican business owner Jeff Frese. DeSaulnier has won every race by more than 30 points.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Mark DeSaulnier", "party": "D", "incumbent": true },
      "rep": { "name": "Jeff Frese", "party": "R", "incumbent": false }
    },
    "seatHolder": "Mark DeSaulnier",
    "seatParty": "D"
  },
  {
    "id": "0611",
    "name": "CA-11",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Nancy Pelosi, the first woman to serve as Speaker of the House, is retiring after nearly four decades representing San Francisco. The top-two primary produced an all-Democratic race between state senator Scott Wiener, known for his housing bills, and Supervisor Connie Chan. This is one of the most Democratic districts in the country, and its first open race since Pelosi won a 1987 special election.",
    "polyDem": 1,
    "polyRep": 0,
    "candidates": {
      "dem": { "name": "Connie Chan", "party": "D", "incumbent": false },
      "rep": { "name": "Scott Wiener", "party": "D", "incumbent": false }
    },
    "seatHolder": "Nancy Pelosi",
    "seatParty": "D"
  },
  {
    "id": "0612",
    "name": "CA-12",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Democrat Lateefah Simon, a MacArthur fellow and former BART board member who is legally blind, seeks a second term in the Oakland and Berkeley 12th. She faces fellow Democrat Jamie Joyce, a nonprofit executive, in a same-party general election. The seat was previously held by Barbara Lee and, before her, Ron Dellums.",
    "polyDem": 1,
    "polyRep": 0,
    "candidates": {
      "dem": { "name": "Lateefah Simon", "party": "D", "incumbent": true },
      "rep": { "name": "Jamie Joyce", "party": "D", "incumbent": false }
    },
    "seatHolder": "Lateefah Simon",
    "seatParty": "D"
  },
  {
    "id": "0613",
    "name": "CA-13",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Democrat Adam Gray won the closest House race of 2024 by 187 votes, flipping this Central Valley seat from John Duarte. Prop 50 moved most of its Fresno County territory out, and he now faces former Stockton mayor Kevin Lincoln. Biden won the redrawn district by 18 points in 2020, but Harris carried it by just half a point in 2024.",
    "polyDem": 0.94,
    "polyRep": 0.06,
    "candidates": {
      "dem": { "name": "Adam Gray", "party": "D", "incumbent": true },
      "rep": { "name": "Kevin Lincoln", "party": "R", "incumbent": false }
    },
    "seatHolder": "Adam Gray",
    "seatParty": "D"
  },
  {
    "id": "0614",
    "name": "CA-14",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Former state senator Aisha Wahab won the August special election to replace Eric Swalwell, who resigned in April amid sexual assault allegations. She faces fellow Democrat Melissa Hernandez, president of the BART board and a former Dublin mayor, in a same-party general election for a full term. The Hayward-to-Pleasanton district is solidly Democratic.",
    "polyDem": 1,
    "polyRep": 0,
    "candidates": {
      "dem": { "name": "Aisha Wahab", "party": "D", "incumbent": true },
      "rep": { "name": "Melissa Hernandez", "party": "D", "incumbent": false }
    },
    "seatHolder": "Aisha Wahab",
    "seatParty": "D"
  },
  {
    "id": "0615",
    "name": "CA-15",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Democrat Kevin Mullin, the former state Assembly speaker pro tem, seeks a third term in the San Mateo County district that now includes a larger slice of southeast San Francisco. He faces Republican Charles Hoelter. Harris won the district by about 50 points.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Kevin Mullin", "party": "D", "incumbent": true },
      "rep": { "name": "Charles Hoelter", "party": "R", "incumbent": false }
    },
    "seatHolder": "Kevin Mullin",
    "seatParty": "D"
  },
  {
    "id": "0616",
    "name": "CA-16",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Democrat Sam Liccardo, the former San Jose mayor, seeks a second term in the Silicon Valley 16th, home to Stanford and much of the tech industry. He faces Republican investor Peter Soulé. The 2024 primary for this seat ended in a tie for second place that required a recount; Evan Low advanced, and Liccardo beat him in November.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Sam Liccardo", "party": "D", "incumbent": true },
      "rep": { "name": "Peter Soule", "party": "R", "incumbent": false }
    },
    "seatHolder": "Sam Liccardo",
    "seatParty": "D"
  },
  {
    "id": "0617",
    "name": "CA-17",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Progressive Democrat Ro Khanna, a frequent presence on national TV and a possible 2028 presidential contender, seeks a sixth term in the Silicon Valley 17th. He faces Republican tech executive Ritesh Tandon for the third time. Khanna first won in 2016 by unseating fellow Democrat Mike Honda.",
    "polyDem": 1,
    "polyRep": 0,
    "candidates": {
      "dem": { "name": "Ro Khanna", "party": "D", "incumbent": true },
      "rep": { "name": "Ritesh Tandon", "party": "R", "incumbent": false }
    },
    "seatHolder": "Ro Khanna",
    "seatParty": "D"
  },
  {
    "id": "0618",
    "name": "CA-18",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Democrat Zoe Lofgren, the ranking member on the House Science Committee and in Congress since 1995, seeks another term. Prop 50 extended her district from the San Jose area deep into the Central Valley, taking in parts of Fresno and Kings counties. She faces Republican Marine veteran Shane Lewis and remains a heavy favorite.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Zoe Lofgren", "party": "D", "incumbent": true },
      "rep": { "name": "Shane Lewis", "party": "R", "incumbent": false }
    },
    "seatHolder": "Zoe Lofgren",
    "seatParty": "D"
  },
  {
    "id": "0619",
    "name": "CA-19",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Democrat Jimmy Panetta, son of former defense secretary Leon Panetta, seeks a sixth term in the Central Coast 19th, which covers Santa Cruz and parts of Monterey, Santa Clara and San Luis Obispo counties. He faces Republican financial planner Peter Verbica. Panetta won with 69% in 2024.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Jimmy Panetta", "party": "D", "incumbent": true },
      "rep": { "name": "Peter Verbica", "party": "R", "incumbent": false }
    },
    "seatHolder": "Jimmy Panetta",
    "seatParty": "D"
  },
  {
    "id": "0620",
    "name": "CA-20",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Republican Vince Fong, a former aide to Kevin McCarthy who won the 2024 special election to succeed him, seeks a second full term in the Bakersfield-based 20th. It remains the most Republican district in California under the new map, and Trump would have won it by 33 points. He faces Democrat Sandra Van Scotter.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Sandra Van Scotter", "party": "D", "incumbent": false },
      "rep": { "name": "Vince Fong", "party": "R", "incumbent": true }
    },
    "seatHolder": "Vince Fong",
    "seatParty": "R"
  },
  {
    "id": "0621",
    "name": "CA-21",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Democrat Jim Costa, in Congress since 2005, faces Republican casino owner Kyle Kirkland in the Fresno-based 21st. Costa won by just five points in 2024, and Harris won the redrawn district by only about six points. It's worth watching even though Costa is favored.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Jim Costa", "party": "D", "incumbent": true },
      "rep": { "name": "Kyle Kirkland", "party": "R", "incumbent": false }
    },
    "seatHolder": "Jim Costa",
    "seatParty": "D"
  },
  {
    "id": "0622",
    "name": "CA-22",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Republican David Valadao, one of two House Republicans still in office who voted to impeach Trump in 2021, is the top Democratic target in California. Prop 50 moved his Central Valley seat north into Fresno County, and Harris would have lost it by only about two points. He faces Visalia school board trustee Randy Villegas in one of the most competitive races in the country.",
    "polyDem": 0.94,
    "polyRep": 0.06,
    "candidates": {
      "dem": { "name": "Randy Villegas", "party": "D", "incumbent": false },
      "rep": { "name": "David Valadao", "party": "R", "incumbent": true }
    },
    "seatHolder": "David Valadao",
    "seatParty": "R"
  },
  {
    "id": "0623",
    "name": "CA-23",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Republican Jay Obernolte, a video game developer turned congressman and a leading House voice on artificial intelligence policy, seeks a fourth term in the High Desert 23rd. Prop 50 extended the district further into Riverside County. He faces Democrat Tessa Lynn Hodge, and Trump would have won it by 20 points.",
    "polyDem": 0.04,
    "polyRep": 0.96,
    "candidates": {
      "dem": { "name": "Tessa Lynn Hodge", "party": "D", "incumbent": false },
      "rep": { "name": "Jay Obernolte", "party": "R", "incumbent": true }
    },
    "seatHolder": "Jay Obernolte",
    "seatParty": "R"
  },
  {
    "id": "0624",
    "name": "CA-24",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Democrat Salud Carbajal, a Marine veteran and former Santa Barbara County supervisor, seeks a sixth term in the Central Coast 24th, which covers Santa Barbara and San Luis Obispo. His only November opponent is independent engineer Bob Smith. Carbajal won with 63% in 2024.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Salud Carbajal", "party": "D", "incumbent": true },
      "rep": { "name": "Bob Smith", "party": "R", "incumbent": false }
    },
    "seatHolder": "Salud Carbajal",
    "seatParty": "D"
  },
  {
    "id": "0625",
    "name": "CA-25",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Democrat Raul Ruiz, an emergency physician, seeks an eighth term in the 25th, which covers Imperial County and the Coachella Valley. Prop 50 moved some Riverside County territory out of the district, but it remains Democratic-leaning. He faces Republican Hemet city councilor Joe Males after Trump narrowed Harris's margin here to six points in 2024.",
    "polyDem": 0.97,
    "polyRep": 0.03,
    "candidates": {
      "dem": { "name": "Raul Ruiz", "party": "D", "incumbent": true },
      "rep": { "name": "Joe Males", "party": "R", "incumbent": false }
    },
    "seatHolder": "Raul Ruiz",
    "seatParty": "D"
  },
  {
    "id": "0626",
    "name": "CA-26",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Democrat Julia Brownley is retiring after seven terms, and Assemblymember Jacqui Irwin, a Thousand Oaks-area lawmaker since 2014, is favored to succeed her. She faces Republican pastor Sam Gallucci in the Ventura County-based 26th, which now reaches into Los Angeles County. Harris won the new district by 16 points.",
    "polyDem": 0.97,
    "polyRep": 0.03,
    "candidates": {
      "dem": { "name": "Jacqui Irwin", "party": "D", "incumbent": false },
      "rep": { "name": "Sam Gallucci", "party": "R", "incumbent": false }
    },
    "seatHolder": "Julia Brownley",
    "seatParty": "D"
  },
  {
    "id": "0627",
    "name": "CA-27",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Democrat George Whitesides, the former Virgin Galactic CEO and NASA chief of staff, flipped this Santa Clarita and Antelope Valley seat in 2024 by beating Mike Garcia by less than three points. Prop 50 shrank the district and made it bluer. He faces Republican Santa Clarita city councilor Jason Gibbs, and Harris would have won the new lines by 10 points.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "George Whitesides", "party": "D", "incumbent": true },
      "rep": { "name": "Jason Gibbs", "party": "R", "incumbent": false }
    },
    "seatHolder": "George Whitesides",
    "seatParty": "D"
  },
  {
    "id": "0628",
    "name": "CA-28",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Democrat Judy Chu, the first Chinese American woman elected to Congress, seeks reelection in the San Gabriel Valley 28th, which Democrats have held since 2003. She faces a rematch with former Arcadia city councilor April Verlato, whom she beat by 30 points in 2024.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Judy Chu", "party": "D", "incumbent": true },
      "rep": { "name": "April Verlato", "party": "R", "incumbent": false }
    },
    "seatHolder": "Judy Chu",
    "seatParty": "D"
  },
  {
    "id": "0629",
    "name": "CA-29",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Democrat Luz Rivas, a former state assemblymember and MIT-trained engineer, faces fellow Democrat Angélica Dueñas under the top-two system. Dueñas, a neighborhood council leader, is making her fifth run for the seat and came within about 13 points of Tony Cárdenas in 2020. The San Fernando Valley district was heavily reworked by Prop 50 but remains safely Democratic.",
    "polyDem": 1,
    "polyRep": 0,
    "candidates": {
      "dem": { "name": "Luz Rivas", "party": "D", "incumbent": true },
      "rep": { "name": "Angelica Duenas", "party": "D", "incumbent": false }
    },
    "seatHolder": "Luz Rivas",
    "seatParty": "D"
  },
  {
    "id": "0630",
    "name": "CA-30",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Democrat Laura Friedman, who succeeded Adam Schiff in 2025, seeks a second term in the Burbank, Glendale and Hollywood-based 30th, home to much of the entertainment industry. Prop 50 doubled the district's area. She faces Republican attorney Scott Meyers, and Harris won the district by more than 40 points.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Laura Friedman", "party": "D", "incumbent": true },
      "rep": { "name": "Scott Meyers", "party": "R", "incumbent": false }
    },
    "seatHolder": "Laura Friedman",
    "seatParty": "D"
  },
  {
    "id": "0631",
    "name": "CA-31",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Democrat Gil Cisneros, a Navy veteran and former Lotto winner who represented an Orange County seat from 2019 to 2021, seeks a second term in the San Gabriel Valley 31st. He faces former Walnut city councilor Eric Ching. The heavily Latino district was substantially reworked by Prop 50 but stays solidly Democratic.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Gil Cisneros", "party": "D", "incumbent": true },
      "rep": { "name": "Eric Ching", "party": "R", "incumbent": false }
    },
    "seatHolder": "Gil Cisneros",
    "seatParty": "D"
  },
  {
    "id": "0632",
    "name": "CA-32",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Democrat Brad Sherman, in Congress since 1997, seeks reelection in the western San Fernando Valley and Westside 32nd, which includes Malibu and Pacific Palisades. He faces a rematch with talent manager Larry Thompson, whom he beat by 32 points in 2024.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Brad Sherman", "party": "D", "incumbent": true },
      "rep": { "name": "Larry Thompson", "party": "R", "incumbent": false }
    },
    "seatHolder": "Brad Sherman",
    "seatParty": "D"
  },
  {
    "id": "0633",
    "name": "CA-33",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Democrat Pete Aguilar, chair of the House Democratic Caucus and the number-three Democrat in the House, seeks reelection in the San Bernardino-based 33rd. Prop 50 made the district somewhat less Democratic. He faces Republican Stephanie Vargas and is a strong favorite.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Pete Aguilar", "party": "D", "incumbent": true },
      "rep": { "name": "Stephanie Vargas", "party": "R", "incumbent": false }
    },
    "seatHolder": "Pete Aguilar",
    "seatParty": "D"
  },
  {
    "id": "0634",
    "name": "CA-34",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Democrat Jimmy Gomez, who survived three straight close same-party races against progressive David Kim, faces a new Democratic challenger, former Highland Park neighborhood councilor Angela Gonzales-Torres. The downtown and eastside Los Angeles district is one of the most Democratic in the country, so November is effectively the only contest that matters.",
    "polyDem": 1,
    "polyRep": 0,
    "candidates": {
      "dem": { "name": "Jimmy Gomez", "party": "D", "incumbent": true },
      "rep": { "name": "Angela Gonzales-Torres", "party": "D", "incumbent": false }
    },
    "seatHolder": "Jimmy Gomez",
    "seatParty": "D"
  },
  {
    "id": "0635",
    "name": "CA-35",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Democrat Norma Torres, a Guatemalan-born former 911 dispatcher, faces Republican filmmaker Mike Cargile for the fourth straight election in the Inland Empire 35th. Prop 50 made the district somewhat more competitive, and Harris won it by eight points in 2024. Torres won by 17 in 2024.",
    "polyDem": 1,
    "polyRep": 0,
    "candidates": {
      "dem": { "name": "Norma Torres", "party": "D", "incumbent": true },
      "rep": { "name": "Mike Cargile", "party": "R", "incumbent": false }
    },
    "seatHolder": "Norma Torres",
    "seatParty": "D"
  },
  {
    "id": "0636",
    "name": "CA-36",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Democrat Ted Lieu, vice chair of the House Democratic Caucus and an Air Force veteran, seeks reelection in the Westside and South Bay 36th, covering Santa Monica, Beverly Hills and the beach cities. He faces Republican tech executive Houston Brignano. Harris won the district by 40 points.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Ted Lieu", "party": "D", "incumbent": true },
      "rep": { "name": "Houston Brignano", "party": "R", "incumbent": false }
    },
    "seatHolder": "Ted Lieu",
    "seatParty": "D"
  },
  {
    "id": "0637",
    "name": "CA-37",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Democrat Sydney Kamlager-Dove, who succeeded Karen Bass when Bass became Los Angeles mayor, faces fellow Democrat Samantha Mota in a same-party general election. The district, west and southwest of downtown Los Angeles, includes USC and Culver City and is one of the most Democratic in the country.",
    "polyDem": 1,
    "polyRep": 0,
    "candidates": {
      "dem": { "name": "Sydney Kamlager-Dove", "party": "D", "incumbent": true },
      "rep": { "name": "Samantha Mota", "party": "D", "incumbent": false }
    },
    "seatHolder": "Sydney Kamlager-Dove",
    "seatParty": "D"
  },
  {
    "id": "0638",
    "name": "CA-38",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Prop 50 created an open seat here as Linda Sánchez moved to the new 41st. Hilda Solis, the Los Angeles County supervisor and former Obama labor secretary who served in the House from 2001 to 2009, is running to return to Congress. She faces Republican psychologist Pedro Casas and is a heavy favorite.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Hilda Solis", "party": "D", "incumbent": false },
      "rep": { "name": "Pedro Casas", "party": "R", "incumbent": false }
    },
    "seatHolder": "Linda Sánchez",
    "seatParty": "D"
  },
  {
    "id": "0639",
    "name": "CA-39",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Democrat Mark Takano, the ranking member of the Veterans' Affairs Committee and the first openly gay person of color elected to Congress, seeks reelection in the Riverside-based 39th. He faces Republican Lake Elsinore city councilor Steve Manos. Harris's margin here fell to 10 points in 2024.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Mark Takano", "party": "D", "incumbent": true },
      "rep": { "name": "Steve Manos", "party": "R", "incumbent": false }
    },
    "seatHolder": "Mark Takano",
    "seatParty": "D"
  },
  {
    "id": "0640",
    "name": "CA-40",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Prop 50 drew two Republican incumbents into the same district: Young Kim, one of the first Korean American women elected to Congress, and Ken Calvert, the longest-serving Republican in the California delegation. Both advanced from the top-two primary, guaranteeing that one of them will lose. It is the one California seat the new map made more Republican.",
    "polyDem": 0,
    "polyRep": 1,
    "candidates": {
      "dem": { "name": "Ken Calvert", "party": "R", "incumbent": false },
      "rep": { "name": "Young Kim", "party": "R", "incumbent": true }
    },
    "seatHolder": "Young Kim",
    "seatParty": "R"
  },
  {
    "id": "0641",
    "name": "CA-41",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Prop 50 moved the 41st from Riverside County, where Ken Calvert held it, to a compact seat on the Los Angeles-Orange County line that shares no territory with its predecessor. Democrat Linda Sánchez, in Congress since 2003, is running here and faces plumbing contractor Mitch Clemmons. It is effectively a Democratic pickup.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Linda Sánchez", "party": "D", "incumbent": true },
      "rep": { "name": "Mitch Clemmons", "party": "R", "incumbent": false }
    },
    "seatHolder": "Linda Sánchez",
    "seatParty": "D"
  },
  {
    "id": "0642",
    "name": "CA-42",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Democrat Robert Garcia, the former Long Beach mayor and ranking member of the House Oversight Committee, seeks a third term. Prop 50 extended the district into Orange County for the first time, making it less lopsided. He faces Republican Brian Burley.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Robert Garcia", "party": "D", "incumbent": true },
      "rep": { "name": "Brian Burley", "party": "R", "incumbent": false }
    },
    "seatHolder": "Robert Garcia",
    "seatParty": "D"
  },
  {
    "id": "0643",
    "name": "CA-43",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Democrat Maxine Waters, in Congress since 1991 and the ranking member of the Financial Services Committee, seeks another term in the South Los Angeles 43rd, which includes Inglewood and LAX. She faces Republican manufacturing executive Cristian Morales. Waters has topped 70% in every race since 2016.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Maxine Waters", "party": "D", "incumbent": true },
      "rep": { "name": "Cristian Morales", "party": "R", "incumbent": false }
    },
    "seatHolder": "Maxine Waters",
    "seatParty": "D"
  },
  {
    "id": "0644",
    "name": "CA-44",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Democrat Nanette Barragán, a former Hermosa Beach mayor and past chair of the Congressional Hispanic Caucus, seeks reelection in the South Los Angeles and Harbor-area 44th, which covers Compton, Carson and San Pedro. She faces Republican Genevieve Angel and is a prohibitive favorite.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Nanette Barragán", "party": "D", "incumbent": true },
      "rep": { "name": "Genevieve Angel", "party": "R", "incumbent": false }
    },
    "seatHolder": "Nanette Barragán",
    "seatParty": "D"
  },
  {
    "id": "0645",
    "name": "CA-45",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Democrat Derek Tran, the son of Vietnamese refugees, beat Michelle Steel by 653 votes in 2024 to flip this Little Saigon-based seat. He faces former Cerritos mayor Chuong Vo, a Republican. Prop 50 reworked the district only modestly, and Harris won the new lines by four points, which keeps it on the battleground list.",
    "polyDem": 0.94,
    "polyRep": 0.06,
    "candidates": {
      "dem": { "name": "Derek Tran", "party": "D", "incumbent": true },
      "rep": { "name": "Chuong Vo", "party": "R", "incumbent": false }
    },
    "seatHolder": "Derek Tran",
    "seatParty": "D"
  },
  {
    "id": "0646",
    "name": "CA-46",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Democrat Lou Correa, first elected in 2016 to succeed Loretta Sanchez, seeks reelection in the Anaheim and Santa Ana-based 46th, the most Latino and most Democratic district in Orange County. He faces a rematch with Republican professor David Pan. Correa won by 27 points in 2024.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Lou Correa", "party": "D", "incumbent": true },
      "rep": { "name": "David Pan", "party": "R", "incumbent": false }
    },
    "seatHolder": "Lou Correa",
    "seatParty": "D"
  },
  {
    "id": "0647",
    "name": "CA-47",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Democrat Dave Min, a former state senator and UC Irvine law professor, won Katie Porter's old coastal Orange County seat by three points in 2024. He faces Republican entrepreneur Jenny Le Roux in a district Prop 50 rebuilt along the coast. Harris would have won it by 10 points.",
    "polyDem": 0.97,
    "polyRep": 0.03,
    "candidates": {
      "dem": { "name": "Dave Min", "party": "D", "incumbent": true },
      "rep": { "name": "Jenny Le Roux", "party": "R", "incumbent": false }
    },
    "seatHolder": "Dave Min",
    "seatParty": "D"
  },
  {
    "id": "0648",
    "name": "CA-48",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Darrell Issa is retiring, and Prop 50 moved his seat north into Riverside County and made it competitive. Republican San Diego County supervisor Jim Desmond faces Democratic San Diego city councilor Marni von Wilpert. Trump narrowly carried the area in 2016, Biden won it by seven in 2020, and Harris by 3.5 in 2024.",
    "polyDem": 0.96,
    "polyRep": 0.04,
    "candidates": {
      "dem": { "name": "Marni von Wilpert", "party": "D", "incumbent": false },
      "rep": { "name": "Jim Desmond", "party": "R", "incumbent": false }
    },
    "seatHolder": "Darrell Issa",
    "seatParty": "R"
  },
  {
    "id": "0649",
    "name": "CA-49",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Democrat Mike Levin, who flipped this North San Diego County and south Orange County seat in 2018, has won each of the last three races by less than seven points. He faces retired Navy captain Armen Kurdian. The new map added coastal territory, and Harris would have won it by 12.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Mike Levin", "party": "D", "incumbent": true },
      "rep": { "name": "Armen Kurdian", "party": "R", "incumbent": false }
    },
    "seatHolder": "Mike Levin",
    "seatParty": "D"
  },
  {
    "id": "0650",
    "name": "CA-50",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Democrat Scott Peters, a leading House voice on climate and fiscal policy, seeks reelection in the coastal San Diego 50th, which includes La Jolla. He faces Republican Stephen Cohen, the former KUSI-TV news director. Peters won with 64% in 2024.",
    "polyDem": 0.97,
    "polyRep": 0.03,
    "candidates": {
      "dem": { "name": "Scott Peters", "party": "D", "incumbent": true },
      "rep": { "name": "Steve Cohen", "party": "R", "incumbent": false }
    },
    "seatHolder": "Scott Peters",
    "seatParty": "D"
  },
  {
    "id": "0651",
    "name": "CA-51",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Democrat Sara Jacobs, one of the youngest members of Congress and a former State Department official, seeks a third term. Prop 50 nearly tripled her district's size by adding territory in eastern San Diego County. She faces Republican business owner Ricardo Cabrera and remains a strong favorite.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Sara Jacobs", "party": "D", "incumbent": true },
      "rep": { "name": "Ricardo Cabrera", "party": "R", "incumbent": false }
    },
    "seatHolder": "Sara Jacobs",
    "seatParty": "D"
  },
  {
    "id": "0652",
    "name": "CA-52",
    "state": "California",
    "raceType": "house",
    "raceDesc": "Democrat Juan Vargas, in Congress since 2013, seeks reelection in the South Bay San Diego district that runs along the Mexican border through Chula Vista and National City. Prop 50 made the district five times larger, but it stays solidly Democratic. He faces Republican business owner Jeff Belle.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Juan Vargas", "party": "D", "incumbent": true },
      "rep": { "name": "Jeff Belle", "party": "R", "incumbent": false }
    },
    "seatHolder": "Juan Vargas",
    "seatParty": "D"
  },
  {
    "id": "0801",
    "name": "CO-01",
    "state": "Colorado",
    "raceType": "house",
    "raceDesc": "Diana DeGette, who had represented Denver since 1997 and was the dean of Colorado's delegation, lost the June Democratic primary to Melat Kiros, a graduate student and former attorney. Kiros faces Republican office manager Christy Peterson. The Denver district is one of the most Democratic in the country, and Kiros is all but certain to win.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Melat Kiros", "party": "D", "incumbent": false },
      "rep": { "name": "Christy Peterson", "party": "R", "incumbent": false }
    },
    "seatHolder": "Diana DeGette",
    "seatParty": "D"
  },
  {
    "id": "0802",
    "name": "CO-02",
    "state": "Colorado",
    "raceType": "house",
    "raceDesc": "Democrat Joe Neguse, the assistant House Democratic leader and the first Eritrean American in Congress, seeks another term in the Boulder and Fort Collins-based 2nd, which also takes in mountain towns like Vail and Steamboat Springs. He faces Republican business owner Kelley Dennison. Harris won the district by 41 points.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Joe Neguse", "party": "D", "incumbent": true },
      "rep": { "name": "Kelley Dennison", "party": "R", "incumbent": false }
    },
    "seatHolder": "Joe Neguse",
    "seatParty": "D"
  },
  {
    "id": "0803",
    "name": "CO-03",
    "state": "Colorado",
    "raceType": "house",
    "raceDesc": "Freshman Republican Jeff Hurd, who replaced Lauren Boebert on the Western Slope, lost and then regained Trump's endorsement this spring after a challenger agreed to drop out. He faces Democrat Dwayne Romero, a real estate CEO and Army officer. The district was one of the closest House races of 2022, when Boebert won by 546 votes, but Hurd won by five points in 2024.",
    "polyDem": 0.39,
    "polyRep": 0.61,
    "candidates": {
      "dem": { "name": "Dwayne Romero", "party": "D", "incumbent": false },
      "rep": { "name": "Jeff Hurd", "party": "R", "incumbent": true }
    },
    "seatHolder": "Jeff Hurd",
    "seatParty": "R"
  },
  {
    "id": "0804",
    "name": "CO-04",
    "state": "Colorado",
    "raceType": "house",
    "raceDesc": "Republican Lauren Boebert, who moved to this district in 2024 after nearly losing the 3rd, seeks a second term on the Eastern Plains and in the southern Denver exurbs like Castle Rock and Parker. She faces retired Navy rear admiral Eileen Laubacher, a former National Security Council director. It is the most Republican district in Colorado.",
    "polyDem": 0.35,
    "polyRep": 0.65,
    "candidates": {
      "dem": { "name": "Eileen Laubacher", "party": "D", "incumbent": false },
      "rep": { "name": "Lauren Boebert", "party": "R", "incumbent": true }
    },
    "seatHolder": "Lauren Boebert",
    "seatParty": "R"
  },
  {
    "id": "0805",
    "name": "CO-05",
    "state": "Colorado",
    "raceType": "house",
    "raceDesc": "Freshman Republican Jeff Crank seeks a second term in the Colorado Springs-based 5th, home to Fort Carson, the Air Force Academy and several military bases. He faces Democrat Jessica Killin, a former chief of staff to Second Gentleman Doug Emhoff. Once one of the most Republican districts in Colorado, it has shifted left, from Trump +24 in 2016 to Trump +9 in 2024.",
    "polyDem": 0.44,
    "polyRep": 0.56,
    "candidates": {
      "dem": { "name": "Jessica Killin", "party": "D", "incumbent": false },
      "rep": { "name": "Jeff Crank", "party": "R", "incumbent": true }
    },
    "seatHolder": "Jeff Crank",
    "seatParty": "R"
  },
  {
    "id": "0806",
    "name": "CO-06",
    "state": "Colorado",
    "raceType": "house",
    "raceDesc": "Democrat Jason Crow, a former Army Ranger who served as an impeachment manager in 2020, seeks reelection in the Aurora-based 6th. He faces Republican Jason Clark. The district flipped from Republican Mike Coffman to Crow in 2018 and has become solidly Democratic since.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Jason Crow", "party": "D", "incumbent": true },
      "rep": { "name": "Jason Clark", "party": "R", "incumbent": false }
    },
    "seatHolder": "Jason Crow",
    "seatParty": "D"
  },
  {
    "id": "0807",
    "name": "CO-07",
    "state": "Colorado",
    "raceType": "house",
    "raceDesc": "Democrat Brittany Pettersen seeks a third term in the 7th, which stretches from the western Denver suburbs like Lakewood and Arvada into the central Colorado mountains. She faces Republican Army veteran Tim Bennett. Pettersen has won both of her races by double digits.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Brittany Pettersen", "party": "D", "incumbent": true },
      "rep": { "name": "Tim Bennett", "party": "R", "incumbent": false }
    },
    "seatHolder": "Brittany Pettersen",
    "seatParty": "D"
  },
  {
    "id": "0808",
    "name": "CO-08",
    "state": "Colorado",
    "raceType": "house",
    "raceDesc": "Colorado's newest district, created after the 2020 census, has changed hands in each of its two elections. Republican Gabe Evans, a former police officer and Army veteran, won it by less than a point in 2024 and faces former state representative Manny Rutinel. The district voted for Trump by two points in 2016 and 2024 and for Biden by five in 2020, making it one of the most closely watched House races in the country.",
    "polyDem": 0.9,
    "polyRep": 0.1,
    "candidates": {
      "dem": { "name": "Manny Rutinel", "party": "D", "incumbent": false },
      "rep": { "name": "Gabe Evans", "party": "R", "incumbent": true }
    },
    "seatHolder": "Gabe Evans",
    "seatParty": "R"
  },
  {
    "id": "0901",
    "name": "CT-01",
    "state": "Connecticut",
    "raceType": "house",
    "raceDesc": "Former Hartford mayor Luke Bronin defeated 14-term incumbent John Larson in a landslide in the Democratic primary after criticism of Larson's age. Bronin faces Republican physician Amy Chai. The Hartford-anchored district has been Democratic since 1959 and is safely blue.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Luke Bronin", "party": "D", "incumbent": false },
      "rep": { "name": "Amy Chai", "party": "R", "incumbent": false }
    },
    "seatHolder": "John Larson",
    "seatParty": "D"
  },
  {
    "id": "0902",
    "name": "CT-02",
    "state": "Connecticut",
    "raceType": "house",
    "raceDesc": "Democrat Joe Courtney, a leading advocate for the submarine industry centered at Groton's Electric Boat shipyard, seeks reelection in eastern Connecticut's 2nd. He faces Republican business owner George Austin. Courtney first won the seat in 2006 by 83 votes and has won comfortably since.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Joe Courtney", "party": "D", "incumbent": true },
      "rep": { "name": "George Austin", "party": "R", "incumbent": false }
    },
    "seatHolder": "Joe Courtney",
    "seatParty": "D"
  },
  {
    "id": "0903",
    "name": "CT-03",
    "state": "Connecticut",
    "raceType": "house",
    "raceDesc": "Democrat Rosa DeLauro, the top Democrat on the House Appropriations Committee and in Congress since 1991, seeks another term in the New Haven-based 3rd. She faces Republican Christopher Lancia. DeLauro won by 18 points in 2024.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Rosa Delauro", "party": "D", "incumbent": true },
      "rep": { "name": "Christopher Lancia", "party": "R", "incumbent": false }
    },
    "seatHolder": "Rosa Delauro",
    "seatParty": "D"
  },
  {
    "id": "0904",
    "name": "CT-04",
    "state": "Connecticut",
    "raceType": "house",
    "raceDesc": "Democrat Jim Himes, the top Democrat on the House Intelligence Committee, seeks reelection in Fairfield County's 4th, which stretches from Bridgeport to Greenwich. He faces a rematch with Republican Michael Goldstein, whom he beat by 24 points in 2024. Harris won the district by 24.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Jim Himes", "party": "D", "incumbent": true },
      "rep": { "name": "Michael Goldstein", "party": "R", "incumbent": false }
    },
    "seatHolder": "Jim Himes",
    "seatParty": "D"
  },
  {
    "id": "0905",
    "name": "CT-05",
    "state": "Connecticut",
    "raceType": "house",
    "raceDesc": "Democrat Jahana Hayes, the 2016 National Teacher of the Year and Connecticut's first Black congresswoman, seeks a fifth term in the northwestern 5th, which includes Waterbury and Danbury. She faces Republican firefighter Chris Shea. Hayes survived by less than a point in 2022 and won by seven in 2024, making this Connecticut's most competitive seat.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Jahana Hayes", "party": "D", "incumbent": true },
      "rep": { "name": "Chris Shea", "party": "R", "incumbent": false }
    },
    "seatHolder": "Jahana Hayes",
    "seatParty": "D"
  },
  {
    "id": "1001",
    "name": "DE-01",
    "state": "Delaware",
    "raceType": "house",
    "raceDesc": "Democrat Sarah McBride, the first openly transgender member of Congress, seeks a second term in Delaware's at-large seat, the oldest congressional district in the country and the most populous. She faces Republican physician Joseph Arminio. Delaware hasn't elected a Republican to the House since Mike Castle in 2008.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Sarah McBride", "party": "D", "incumbent": true },
      "rep": { "name": "Joseph Arminio", "party": "R", "incumbent": false }
    },
    "seatHolder": "Sarah McBride",
    "seatParty": "D"
  },
  {
    "id": "1201",
    "name": "FL-01",
    "state": "Florida",
    "raceType": "house",
    "raceDesc": "Republican Jimmy Patronis, the former state chief financial officer, won an April 2025 special election to succeed Matt Gaetz and now seeks a full term. He faces a rematch with Democrat Gay Valimont, whom he beat in the special. The Pensacola-based Panhandle district, home to several major military bases, was left untouched by Florida's new map and is among the most Republican in the state.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Gay Valimont", "party": "D", "incumbent": false },
      "rep": { "name": "Jimmy Patronis", "party": "R", "incumbent": true }
    },
    "seatHolder": "Jimmy Patronis",
    "seatParty": "R"
  },
  {
    "id": "1202",
    "name": "FL-02",
    "state": "Florida",
    "raceType": "house",
    "raceDesc": "Neal Dunn is retiring, and Austin Rogers, a former general counsel to Senator Rick Scott, is the Republican nominee to replace him. He faces Democratic operations manager Amanda Green in the Big Bend district, which includes Tallahassee and Panama City and straddles two time zones. Trump won it by 18 points in 2024.",
    "polyDem": 0.08,
    "polyRep": 0.92,
    "candidates": {
      "dem": { "name": "Amanda Green", "party": "D", "incumbent": false },
      "rep": { "name": "Austin Rogers", "party": "R", "incumbent": false }
    },
    "seatHolder": "Neal Dunn",
    "seatParty": "R"
  },
  {
    "id": "1203",
    "name": "FL-03",
    "state": "Florida",
    "raceType": "house",
    "raceDesc": "Republican Kat Cammack, one of the youngest Republican women in Congress, seeks reelection in the north-central 3rd, which includes Gainesville and the University of Florida. She faces Democratic sports radio host Seth Harp. Cammack won by 23 points in 2024.",
    "polyDem": 0.04,
    "polyRep": 0.96,
    "candidates": {
      "dem": { "name": "Seth Harp", "party": "D", "incumbent": false },
      "rep": { "name": "Kat Cammack", "party": "R", "incumbent": true }
    },
    "seatHolder": "Kat Cammack",
    "seatParty": "R"
  },
  {
    "id": "1204",
    "name": "FL-04",
    "state": "Florida",
    "raceType": "house",
    "raceDesc": "Republican Aaron Bean, a former state senator, seeks a third term in the Jacksonville-area 4th against LaShonda \"L.J.\" Holloway, who is making her third straight run for the seat. Holloway cut Bean's margin from 21 points in 2022 to 15 in 2024. Trump won the district by 12.",
    "polyDem": 0.18,
    "polyRep": 0.82,
    "candidates": {
      "dem": { "name": "LJ Holloway", "party": "D", "incumbent": false },
      "rep": { "name": "Aaron Bean", "party": "R", "incumbent": true }
    },
    "seatHolder": "Aaron Bean",
    "seatParty": "R"
  },
  {
    "id": "1205",
    "name": "FL-05",
    "state": "Florida",
    "raceType": "house",
    "raceDesc": "Republican John Rutherford, a former Jacksonville sheriff first elected in 2016, seeks reelection in the northeast Florida 5th, which runs from southeast Jacksonville to St. Augustine. He faces Democrat Rachel Grage, a biomedical engineer. Trump won the district by 22 points.",
    "polyDem": 0.05,
    "polyRep": 0.95,
    "candidates": {
      "dem": { "name": "Rachel Grage", "party": "D", "incumbent": false },
      "rep": { "name": "John Rutherford", "party": "R", "incumbent": true }
    },
    "seatHolder": "John Rutherford",
    "seatParty": "R"
  },
  {
    "id": "1206",
    "name": "FL-06",
    "state": "Florida",
    "raceType": "house",
    "raceDesc": "Republican Randy Fine, who won the 2025 special election to replace Mike Waltz, easily survived a primary in which his inflammatory comments about Gaza drew criticism from challengers, including a retired Army general and the influencer Dan Bilzerian. He faces Democratic realtor Eric Yonce. Fine underperformed in the special, winning by 14 points in a district Trump carried by 30.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Eric Yonce", "party": "D", "incumbent": false },
      "rep": { "name": "Randy Fine", "party": "R", "incumbent": true }
    },
    "seatHolder": "Randy Fine",
    "seatParty": "R"
  },
  {
    "id": "1207",
    "name": "FL-07",
    "state": "Florida",
    "raceType": "house",
    "raceDesc": "Republican Cory Mills lost his primary to former WOFL-TV reporter Ryan Elijah after a series of controversies. Elijah faces Democrat Bale Dalton, a former NASA chief of staff, in the Seminole and Volusia County district. Trump won it by 13 points in 2024, though Democrat Stephanie Murphy held an earlier version of the seat until 2023.",
    "polyDem": 0.38,
    "polyRep": 0.62,
    "candidates": {
      "dem": { "name": "Bale Dalton", "party": "D", "incumbent": false },
      "rep": { "name": "Ryan Elijah", "party": "R", "incumbent": false }
    },
    "seatHolder": "Cory Mills",
    "seatParty": "R"
  },
  {
    "id": "1208",
    "name": "FL-08",
    "state": "Florida",
    "raceType": "house",
    "raceDesc": "Republican Mike Haridopolos, the former Florida Senate president, seeks a second term on the Space Coast. The new map moved the district inland toward Orlando, taking in more of Orange County. He faces Democrat Jennifer Jenkins, a former Brevard County school board member, and Trump won the redrawn district by 16 points.",
    "polyDem": 0.05,
    "polyRep": 0.95,
    "candidates": {
      "dem": { "name": "Jennifer Jenkins", "party": "D", "incumbent": false },
      "rep": { "name": "Mike Haridopolos", "party": "R", "incumbent": true }
    },
    "seatHolder": "Mike Haridopolos",
    "seatParty": "R"
  },
  {
    "id": "1209",
    "name": "FL-09",
    "state": "Florida",
    "raceType": "house",
    "raceDesc": "Florida's new map turned Democrat Darren Soto's Kissimmee-based seat into a sprawling district reaching south into rural Okeechobee, Highlands and Glades counties. Trump would have won it by 18 points in 2024, up from seven in 2020. Soto, the first Puerto Rican elected to Congress from Florida, faces Republican Dan Green, a former deputy assistant secretary of defense, in one of Republicans' best pickup chances.",
    "polyDem": 0.37,
    "polyRep": 0.63,
    "candidates": {
      "dem": { "name": "Darren Soto", "party": "D", "incumbent": true },
      "rep": { "name": "Dan Green", "party": "R", "incumbent": false }
    },
    "seatHolder": "Darren Soto",
    "seatParty": "D"
  },
  {
    "id": "1210",
    "name": "FL-10",
    "state": "Florida",
    "raceType": "house",
    "raceDesc": "Democrat Maxwell Frost, the first member of Generation Z elected to Congress, has no opponent: every challenger failed to qualify, so both the primary and general elections were cancelled under Florida law. The Orlando-based district is solidly Democratic.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Maxwell Frost", "party": "D", "incumbent": true },
      "rep": { "name": "Republican Candidate", "party": "R", "incumbent": false }
    },
    "seatHolder": "Maxwell Frost",
    "seatParty": "D"
  },
  {
    "id": "1211",
    "name": "FL-11",
    "state": "Florida",
    "raceType": "house",
    "raceDesc": "Daniel Webster, the former Florida House speaker and a longtime Orlando-area congressman, is retiring. Businessman Joe Strada won the Republican primary over former state senator Carey Baker and faces Democratic attorney James Pericola. The district, anchored by The Villages retirement community, is solidly Republican.",
    "polyDem": 0.12,
    "polyRep": 0.88,
    "candidates": {
      "dem": { "name": "James Pericola", "party": "D", "incumbent": false },
      "rep": { "name": "Joe Strada", "party": "R", "incumbent": false }
    },
    "seatHolder": "Daniel Webster",
    "seatParty": "R"
  },
  {
    "id": "1212",
    "name": "FL-12",
    "state": "Florida",
    "raceType": "house",
    "raceDesc": "Republican Gus Bilirakis, who took over this Tampa Bay-area seat from his father, Michael, in 2007, seeks reelection in a district the new map shifted from Hernando and Citrus counties south into Hillsborough. He faces former Hillsborough County commissioner Kimberly Overman. Trump won the redrawn district by 16 points.",
    "polyDem": 0.13,
    "polyRep": 0.87,
    "candidates": {
      "dem": { "name": "Kimberly Overman", "party": "D", "incumbent": false },
      "rep": { "name": "Gus Bilirakis", "party": "R", "incumbent": true }
    },
    "seatHolder": "Gus Bilirakis",
    "seatParty": "R"
  },
  {
    "id": "1213",
    "name": "FL-13",
    "state": "Florida",
    "raceType": "house",
    "raceDesc": "Republican Anna Paulina Luna, a Freedom Caucus member and Air Force veteran, seeks a third term in the Pinellas County 13th. She faces Democrat Leela Gray, a retired Army brigadier general. Luna won by nine points in 2024, and the district was held by Democrat Charlie Crist until 2022.",
    "polyDem": 0.35,
    "polyRep": 0.65,
    "candidates": {
      "dem": { "name": "Leela Gray", "party": "D", "incumbent": false },
      "rep": { "name": "Anna Paulina Luna", "party": "R", "incumbent": true }
    },
    "seatHolder": "Anna Paulina Luna",
    "seatParty": "R"
  },
  {
    "id": "1214",
    "name": "FL-14",
    "state": "Florida",
    "raceType": "house",
    "raceDesc": "Democrat Kathy Castor, in Congress since 2007, is running in a district the new map turned from safely Democratic into a toss-up by moving it out of Pinellas County and deeper into Hillsborough. Trump would have won the new 14th by 11 points in 2024. She faces former Republican state representative Mike Beltran in one of the closest races in Florida.",
    "polyDem": 0.78,
    "polyRep": 0.22,
    "candidates": {
      "dem": { "name": "Kathy Castor", "party": "D", "incumbent": true },
      "rep": { "name": "Mike Beltran", "party": "R", "incumbent": false }
    },
    "seatHolder": "Kathy Castor",
    "seatParty": "D"
  },
  {
    "id": "1215",
    "name": "FL-15",
    "state": "Florida",
    "raceType": "house",
    "raceDesc": "Republican Laurel Lee, a former Florida secretary of state and judge, seeks a third term. The new map moved her district north to take in Hernando and Citrus counties and part of Pasco. She faces Democrat Robert People, an Army veteran, and Trump won the redrawn district by 20 points.",
    "polyDem": 0.04,
    "polyRep": 0.96,
    "candidates": {
      "dem": { "name": "Robert People", "party": "D", "incumbent": false },
      "rep": { "name": "Laurel Lee", "party": "R", "incumbent": true }
    },
    "seatHolder": "Laurel Lee",
    "seatParty": "R"
  },
  {
    "id": "1216",
    "name": "FL-16",
    "state": "Florida",
    "raceType": "house",
    "raceDesc": "Vern Buchanan is retiring after nearly 20 years, and Sydney Gruters, wife of Republican National Committee chairman Joe Gruters, is the Republican nominee. She faces former Sarasota mayor Kelly Kirschner. The new map pulled the district out of Hillsborough and into Sarasota, DeSoto, Hardee and part of Pinellas, and Trump won it by 14 points.",
    "polyDem": 0.27,
    "polyRep": 0.73,
    "candidates": {
      "dem": { "name": "Kelly Kirschner", "party": "D", "incumbent": false },
      "rep": { "name": "Sydney Gruters", "party": "R", "incumbent": false }
    },
    "seatHolder": "Vern Buchanan",
    "seatParty": "R"
  },
  {
    "id": "1217",
    "name": "FL-17",
    "state": "Florida",
    "raceType": "house",
    "raceDesc": "Republican Greg Steube, an Army veteran and former state senator, seeks another term in the southwest Florida 17th, covering part of Sarasota County and Charlotte County. He faces Democrat Matthew Montavon, a retired United Nations official. Trump won the district by 22 points.",
    "polyDem": 0.03,
    "polyRep": 0.97,
    "candidates": {
      "dem": { "name": "Matthew Montavon", "party": "D", "incumbent": false },
      "rep": { "name": "Greg Steube", "party": "R", "incumbent": true }
    },
    "seatHolder": "Greg Steube",
    "seatParty": "R"
  },
  {
    "id": "1218",
    "name": "FL-18",
    "state": "Florida",
    "raceType": "house",
    "raceDesc": "The new map shrank Republican Scott Franklin's district by 80% into a compact Polk County seat centered on Lakeland and Winter Haven. Franklin, a Navy veteran and insurance executive, faces former Lake Wales commissioner Curtis Gibson. Trump won the new district by 17 points.",
    "polyDem": 0.08,
    "polyRep": 0.92,
    "candidates": {
      "dem": { "name": "Curtis Gibson", "party": "D", "incumbent": false },
      "rep": { "name": "Scott Franklin", "party": "R", "incumbent": true }
    },
    "seatHolder": "Scott Franklin",
    "seatParty": "R"
  },
  {
    "id": "1219",
    "name": "FL-19",
    "state": "Florida",
    "raceType": "house",
    "raceDesc": "Byron Donalds is running for governor, and his open seat drew a crowded Republican primary that included two former congressmen from other states, North Carolina's Madison Cawthorn and New York's Chris Collins. Broadcasting executive Jim Schwartzel won the nomination and faces Democratic attorney Victor Arias. The Fort Myers-Naples district is one of the most Republican in Florida.",
    "polyDem": 0.03,
    "polyRep": 0.97,
    "candidates": {
      "dem": { "name": "Victor Arias", "party": "D", "incumbent": false },
      "rep": { "name": "Jim Schwartzel", "party": "R", "incumbent": false }
    },
    "seatHolder": "Byron Donalds",
    "seatParty": "R"
  },
  {
    "id": "1220",
    "name": "FL-20",
    "state": "Florida",
    "raceType": "house",
    "raceDesc": "Sheila Cherfilus-McCormick resigned in April and then lost her comeback bid in the primary, where Debbie Wasserman Schultz, a former DNC chair whose old 25th district was dismantled, won the nomination here. She faces Republican Brent Andersen. The new 20th was rebuilt almost entirely from the old 23rd and remains one of the most Democratic districts in Florida.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Debbie Wasserman Schultz", "party": "D", "incumbent": true },
      "rep": { "name": "Brent Andersen", "party": "R", "incumbent": false }
    },
    "seatHolder": "Sheila Cherfilus-McCormick",
    "seatParty": "D"
  },
  {
    "id": "1221",
    "name": "FL-21",
    "state": "Florida",
    "raceType": "house",
    "raceDesc": "Republican Brian Mast, chairman of the House Foreign Affairs Committee and an Army veteran who lost both legs in Afghanistan, seeks reelection on the Treasure Coast. He faces Coast Guard Reserve officer James Martin. Trump won the district by 16 points.",
    "polyDem": 0.11,
    "polyRep": 0.89,
    "candidates": {
      "dem": { "name": "James Martin", "party": "D", "incumbent": false },
      "rep": { "name": "Brian Mast", "party": "R", "incumbent": true }
    },
    "seatHolder": "Brian Mast",
    "seatParty": "R"
  },
  {
    "id": "1222",
    "name": "FL-22",
    "state": "Florida",
    "raceType": "house",
    "raceDesc": "Florida's new map made the 22nd more than fifteen times larger, stretching it from Palm Beach across the Everglades to Collier County, and turned a Democratic seat into a toss-up. Lois Frankel moved to the 23rd, leaving Republican businessman Casey Askar to face Democrat Pia Dandiya, an Apple manager. Trump would have won the new district by 11 points in 2024 after Biden carried it by three in 2020.",
    "polyDem": 0.74,
    "polyRep": 0.26,
    "candidates": {
      "dem": { "name": "Pia Dandiya", "party": "D", "incumbent": false },
      "rep": { "name": "Casey Askar", "party": "R", "incumbent": false }
    },
    "seatHolder": "Lois Frankel",
    "seatParty": "D"
  },
  {
    "id": "1223",
    "name": "FL-23",
    "state": "Florida",
    "raceType": "house",
    "raceDesc": "Democrat Lois Frankel, a former West Palm Beach mayor, moved here after the new map dismantled her 22nd; the new 23rd shares no territory with the old one. She faces Republican financial advisor Deborah Adeimy. The Broward and Palm Beach district remains solidly Democratic.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Lois Frankel", "party": "D", "incumbent": true },
      "rep": { "name": "Deborah Adeimy", "party": "R", "incumbent": false }
    },
    "seatHolder": "Jared Moskowitz",
    "seatParty": "D"
  },
  {
    "id": "1224",
    "name": "FL-24",
    "state": "Florida",
    "raceType": "house",
    "raceDesc": "Frederica Wilson, known for her signature cowboy hats, is retiring after eight terms. Miami-Dade County commissioner Oliver Gilbert won a Democratic primary that included state senator Shevrin Jones and Kendrick Meek Jr. He faces Republican Mayonna Te Brown in a district that remains safely Democratic.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Oliver Gilbert", "party": "D", "incumbent": false },
      "rep": { "name": "Mayonna Te Brown", "party": "R", "incumbent": false }
    },
    "seatHolder": "Frederica Wilson",
    "seatParty": "D"
  },
  {
    "id": "1225",
    "name": "FL-25",
    "state": "Florida",
    "raceType": "house",
    "raceDesc": "Democrat Jared Moskowitz, known for his bipartisan streak and sharp sense of humor, moved here after the new map reconfigured South Florida. He faces former Boca Raton mayor Scott Singer. Biden won the district by five points in 2020, but Trump carried it by nine in 2024, making this one of the most competitive races in Florida.",
    "polyDem": 0.82,
    "polyRep": 0.18,
    "candidates": {
      "dem": { "name": "Jared Moskowitz", "party": "D", "incumbent": true },
      "rep": { "name": "Scott Singer", "party": "R", "incumbent": false }
    },
    "seatHolder": "Debbie Wasserman Schultz",
    "seatParty": "D"
  },
  {
    "id": "1226",
    "name": "FL-26",
    "state": "Florida",
    "raceType": "house",
    "raceDesc": "Republican Mario Diaz-Balart, a senior appropriator in Congress since 2003, seeks reelection in a district the new map moved from Collier County north into Broward. He faces Democratic lawyer Nicole Locklin. The Cuban American-heavy district swung from Clinton by 21 points in 2016 to Trump by 19 in 2024, a 39-point swing in eight years.",
    "polyDem": 0.14,
    "polyRep": 0.86,
    "candidates": {
      "dem": { "name": "Nicole Locklin", "party": "D", "incumbent": false },
      "rep": { "name": "Mario Diaz-Balart", "party": "R", "incumbent": true }
    },
    "seatHolder": "Mario Diaz-Balart",
    "seatParty": "R"
  },
  {
    "id": "1227",
    "name": "FL-27",
    "state": "Florida",
    "raceType": "house",
    "raceDesc": "Republican Maria Elvira Salazar, a former Spanish-language TV journalist, seeks a fourth term in the Miami-based 27th. She faces Democrat Eliott Rodriguez, also a veteran television journalist. The district voted for Clinton by 18 points in 2016 and Trump by 15 in 2024.",
    "polyDem": 0.41,
    "polyRep": 0.59,
    "candidates": {
      "dem": { "name": "Eliott Rodriguez", "party": "D", "incumbent": false },
      "rep": { "name": "María Elvira Salazar", "party": "R", "incumbent": true }
    },
    "seatHolder": "María Elvira Salazar",
    "seatParty": "R"
  },
  {
    "id": "1228",
    "name": "FL-28",
    "state": "Florida",
    "raceType": "house",
    "raceDesc": "Republican Carlos Giménez, the former Miami-Dade mayor, faces a rematch with Democrat Phil Ehr, a retired Navy commander, in the district covering southern Miami-Dade and the Florida Keys. Giménez won by 29 points in 2024. The district voted for Clinton by 16 points in 2016 before swinging to Trump by 26 in 2024.",
    "polyDem": 0.06,
    "polyRep": 0.94,
    "candidates": {
      "dem": { "name": "Phil Ehr", "party": "D", "incumbent": false },
      "rep": { "name": "Carlos Gimenez", "party": "R", "incumbent": true }
    },
    "seatHolder": "Carlos Gimenez",
    "seatParty": "R"
  },
  {
    "id": "1301",
    "name": "GA-01",
    "state": "Georgia",
    "raceType": "house",
    "raceDesc": "Buddy Carter gave up this coastal Savannah seat for an unsuccessful Senate run. Republican Jim Kingston, son of former congressman Jack Kingston, who represented the area for two decades, is favored against Democratic organizer Amanda Hollowell. Trump won the district by 16 points.",
    "polyDem": 0.14,
    "polyRep": 0.86,
    "candidates": {
      "dem": { "name": "Amanda Hollowell", "party": "D", "incumbent": false },
      "rep": { "name": "James Kingston", "party": "R", "incumbent": false }
    },
    "seatHolder": "Buddy Carter",
    "seatParty": "R"
  },
  {
    "id": "1302",
    "name": "GA-02",
    "state": "Georgia",
    "raceType": "house",
    "raceDesc": "Democrat Sanford Bishop, in Congress since 1993 and the longest-serving member of Georgia's delegation, seeks reelection in the rural southwest Georgia 2nd, the state's largest district by area. He faces Republican businessman Matt Day. Harris carried the district by eight points, and Bishop won by 13 in 2024.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Sanford Bishop", "party": "D", "incumbent": true },
      "rep": { "name": "Matt Day", "party": "R", "incumbent": false }
    },
    "seatHolder": "Sanford Bishop",
    "seatParty": "D"
  },
  {
    "id": "1303",
    "name": "GA-03",
    "state": "Georgia",
    "raceType": "house",
    "raceDesc": "Freshman Republican Brian Jack, a former White House political director for Trump, seeks a second term in west-central Georgia's 3rd. He faces a rematch with Democratic salon owner Maura Keller, whom he beat by 33 points in 2024.",
    "polyDem": 0.03,
    "polyRep": 0.97,
    "candidates": {
      "dem": { "name": "Maura Keller", "party": "D", "incumbent": false },
      "rep": { "name": "Brian Jack", "party": "R", "incumbent": true }
    },
    "seatHolder": "Brian Jack",
    "seatParty": "R"
  },
  {
    "id": "1304",
    "name": "GA-04",
    "state": "Georgia",
    "raceType": "house",
    "raceDesc": "Democrat Hank Johnson, in Congress since 2007, seeks reelection in the DeKalb County-based 4th in Atlanta's eastern suburbs. He faces Republican Jim Duffie, a veteran and retired nonprofit executive. Johnson has won every race since 2016 with at least 75% of the vote.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Hank Johnson", "party": "D", "incumbent": true },
      "rep": { "name": "Jim Duffie", "party": "R", "incumbent": false }
    },
    "seatHolder": "Hank Johnson",
    "seatParty": "D"
  },
  {
    "id": "1305",
    "name": "GA-05",
    "state": "Georgia",
    "raceType": "house",
    "raceDesc": "Democrat Nikema Williams, who succeeded civil rights icon John Lewis in 2021 and chaired the Georgia Democratic Party, seeks reelection in the central Atlanta 5th. She faces Republican John Salvesen. It is one of the most Democratic districts in the country, with Harris winning it by 72 points.",
    "polyDem": 1,
    "polyRep": 0,
    "candidates": {
      "dem": { "name": "Nikema Williams", "party": "D", "incumbent": true },
      "rep": { "name": "John Salvesen", "party": "R", "incumbent": false }
    },
    "seatHolder": "Nikema Williams",
    "seatParty": "D"
  },
  {
    "id": "1306",
    "name": "GA-06",
    "state": "Georgia",
    "raceType": "house",
    "raceDesc": "Democrat Lucy McBath, a gun-safety activist who entered politics after her son Jordan Davis was killed in 2012, seeks reelection in the redrawn 6th in Atlanta's western suburbs. She faces Republican Kevin Martin. McBath won with 75% in 2024.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Lucy McBath", "party": "D", "incumbent": true },
      "rep": { "name": "Kevin Martin", "party": "R", "incumbent": false }
    },
    "seatHolder": "Lucy McBath",
    "seatParty": "D"
  },
  {
    "id": "1307",
    "name": "GA-07",
    "state": "Georgia",
    "raceType": "house",
    "raceDesc": "Republican Rich McCormick, an emergency physician and former Marine helicopter pilot, seeks reelection in the northern Atlanta suburbs and exurbs, including Forsyth County, Alpharetta and Johns Creek. He faces Democratic attorney Anthony Kozycki. Trump won the district by 22 points.",
    "polyDem": 0.07,
    "polyRep": 0.93,
    "candidates": {
      "dem": { "name": "Anthony Kozycki", "party": "D", "incumbent": false },
      "rep": { "name": "Rich McCormick", "party": "R", "incumbent": true }
    },
    "seatHolder": "Rich McCormick",
    "seatParty": "R"
  },
  {
    "id": "1308",
    "name": "GA-08",
    "state": "Georgia",
    "raceType": "house",
    "raceDesc": "Republican Austin Scott, first elected in 2010, seeks another term in the south-central 8th, which runs from Macon to Valdosta and the Florida line. He faces Democratic businessman Kelly Esti. Scott won with 69% in 2024.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Kelly Esti", "party": "D", "incumbent": false },
      "rep": { "name": "Austin Scott", "party": "R", "incumbent": true }
    },
    "seatHolder": "Austin Scott",
    "seatParty": "R"
  },
  {
    "id": "1309",
    "name": "GA-09",
    "state": "Georgia",
    "raceType": "house",
    "raceDesc": "Republican Andrew Clyde, a Freedom Caucus member and gun-store owner, seeks reelection in the northeast Georgia mountains and exurbs. He beat Gainesville's mayor and a Hall County commissioner in the primary and now faces Democratic organizer Caitlyn Gegen. Trump won the district by 34 points.",
    "polyDem": 0.01,
    "polyRep": 0.99,
    "candidates": {
      "dem": { "name": "Caitlyn Gegen", "party": "D", "incumbent": false },
      "rep": { "name": "Andrew Clyde", "party": "R", "incumbent": true }
    },
    "seatHolder": "Andrew Clyde",
    "seatParty": "R"
  },
  {
    "id": "1310",
    "name": "GA-10",
    "state": "Georgia",
    "raceType": "house",
    "raceDesc": "Mike Collins left this seat to run for Senate, and state representative Houston Gaines, who won an Athens-area state House seat at age 23, is the Republican nominee. He faces Democratic nurse Pamela DeLancy in a district stretching from Atlanta's eastern exurbs toward Augusta. Trump won it by 21 points.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Pamela DeLancy", "party": "D", "incumbent": false },
      "rep": { "name": "Houston Gaines", "party": "R", "incumbent": false }
    },
    "seatHolder": "Mike Collins",
    "seatParty": "R"
  },
  {
    "id": "1311",
    "name": "GA-11",
    "state": "Georgia",
    "raceType": "house",
    "raceDesc": "Barry Loudermilk, who chaired the House subcommittee investigating the January 6 committee, is retiring. Neurosurgeon John Cowan, who lost the 2020 primary runoff to Marjorie Taylor Greene in the neighboring 14th, won the Republican nomination and faces Democratic attorney Chris Harden. Trump won the northern Atlanta exurban district by 24 points.",
    "polyDem": 0.04,
    "polyRep": 0.96,
    "candidates": {
      "dem": { "name": "Chris Harden", "party": "D", "incumbent": false },
      "rep": { "name": "John Cowan", "party": "R", "incumbent": false }
    },
    "seatHolder": "Barry Loudermilk",
    "seatParty": "R"
  },
  {
    "id": "1312",
    "name": "GA-12",
    "state": "Georgia",
    "raceType": "house",
    "raceDesc": "Republican Rick Allen, first elected in 2014, seeks reelection in the Augusta-based 12th. He faces Democratic Grovetown city councilor Ceretta Smith, ending a run in which Liz Johnson was the Democratic nominee three straight times. Allen won by 21 points in 2024.",
    "polyDem": 0.13,
    "polyRep": 0.87,
    "candidates": {
      "dem": { "name": "Ceretta Smith", "party": "D", "incumbent": false },
      "rep": { "name": "Rick Allen", "party": "R", "incumbent": true }
    },
    "seatHolder": "Rick Allen",
    "seatParty": "R"
  },
  {
    "id": "1313",
    "name": "GA-13",
    "state": "Georgia",
    "raceType": "house",
    "raceDesc": "David Scott died in April while running for a 13th term. Everton Blair, the former Gwinnett school board chair, won the special election to replace him but lost the Democratic primary for a full term to state representative Jasmine Clark, who faces Republican Jonathan Chavez. Harris won the district by 43 points.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Jasmine Clark", "party": "D", "incumbent": false },
      "rep": { "name": "Jonathan Chavez", "party": "R", "incumbent": false }
    },
    "seatHolder": "Everton Blair",
    "seatParty": "D"
  },
  {
    "id": "1314",
    "name": "GA-14",
    "state": "Georgia",
    "raceType": "house",
    "raceDesc": "Marjorie Taylor Greene resigned in January, and district attorney Clay Fuller won the special election runoff to replace her. He now faces Democrat Shawn Harris, a retired Army brigadier general and cattle farmer who cut Greene's margin to 29 points in 2024. The northwest Georgia district is the most Republican in the state.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Shawn Harris", "party": "D", "incumbent": false },
      "rep": { "name": "Clay Fuller", "party": "R", "incumbent": true }
    },
    "seatHolder": "Clay Fuller",
    "seatParty": "R"
  },
  {
    "id": "1501",
    "name": "HI-01",
    "state": "Hawaii",
    "raceType": "house",
    "raceDesc": "Democrat Ed Case, a fiscally moderate Blue Dog who first served in Congress in the early 2000s before returning in 2019, seeks reelection in the Honolulu-based 1st. He beat state senator Jarrett Keohokalole in the primary and faces Republican Adriel Lam. Case has won each general election with more than 70% of the vote.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Ed Case", "party": "D", "incumbent": true },
      "rep": { "name": "Adriel Lam", "party": "R", "incumbent": false }
    },
    "seatHolder": "Ed Case",
    "seatParty": "D"
  },
  {
    "id": "1502",
    "name": "HI-02",
    "state": "Hawaii",
    "raceType": "house",
    "raceDesc": "Democrat Jill Tokuda seeks a third term in the 2nd, which covers every Hawaiian island except urban Oahu. She faces Republican Brenton Awa, the state Senate minority leader, a stronger opponent than Republicans usually field here. Harris won the district by 22 points.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Jill Tokuda", "party": "D", "incumbent": true },
      "rep": { "name": "Brenton Awa", "party": "R", "incumbent": false }
    },
    "seatHolder": "Jill Tokuda",
    "seatParty": "D"
  },
  {
    "id": "1601",
    "name": "ID-01",
    "state": "Idaho",
    "raceType": "house",
    "raceDesc": "Republican Russ Fulcher, first elected in 2018, seeks reelection in the Idaho Panhandle and western Boise suburbs. He faces Democratic jeweler Kaylee Peterson for the third straight time. Trump won the district by 46 points.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Kaylee Peterson", "party": "D", "incumbent": false },
      "rep": { "name": "Russ Fulcher", "party": "R", "incumbent": true }
    },
    "seatHolder": "Russ Fulcher",
    "seatParty": "R"
  },
  {
    "id": "1602",
    "name": "ID-02",
    "state": "Idaho",
    "raceType": "house",
    "raceDesc": "Republican Mike Simpson, a former dentist and senior appropriator in Congress since 1999, seeks reelection in eastern Idaho and most of Boise. He faces Democratic lawyer Elinor Gilbreath. Simpson has occasionally drawn conservative primary challenges but has won every general election easily.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Elinor Gilbreath", "party": "D", "incumbent": false },
      "rep": { "name": "Michael Simpson", "party": "R", "incumbent": true }
    },
    "seatHolder": "Michael Simpson",
    "seatParty": "R"
  },
  {
    "id": "1701",
    "name": "IL-01",
    "state": "Illinois",
    "raceType": "house",
    "raceDesc": "Democrat Jonathan Jackson, son of civil rights leader Jesse Jackson, seeks a third term in the 1st, which runs from Chicago's South Side through Hyde Park to exurban Will and Kankakee counties. He faces Republican entrepreneur Christian Maxwell. The district has been represented by a Black member of Congress continuously since 1929.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Jonathan Jackson", "party": "D", "incumbent": true },
      "rep": { "name": "Christian Maxwell", "party": "R", "incumbent": false }
    },
    "seatHolder": "Jonathan Jackson",
    "seatParty": "D"
  },
  {
    "id": "1702",
    "name": "IL-02",
    "state": "Illinois",
    "raceType": "house",
    "raceDesc": "Robin Kelly gave up this seat for an unsuccessful Senate run. Cook County commissioner Donna Miller won the Democratic primary and faces Republican Michael Noack. The district runs from Chicago's far South Side to rural counties along the Indiana border and is nearly half Black.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Donna Miller", "party": "D", "incumbent": false },
      "rep": { "name": "Michael Noack", "party": "R", "incumbent": false }
    },
    "seatHolder": "Robin Kelly",
    "seatParty": "D"
  },
  {
    "id": "1703",
    "name": "IL-03",
    "state": "Illinois",
    "raceType": "house",
    "raceDesc": "Democrat Delia Ramirez, a progressive and the first Latina to represent the Midwest in Congress, seeks a third term in the district spanning northwest Chicago and DuPage County suburbs. She faces Republican Angel Oakley. Harris won the district by 32 points.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Delia Ramirez", "party": "D", "incumbent": true },
      "rep": { "name": "Angel Oakley", "party": "R", "incumbent": false }
    },
    "seatHolder": "Delia Ramirez",
    "seatParty": "D"
  },
  {
    "id": "1704",
    "name": "IL-04",
    "state": "Illinois",
    "raceType": "house",
    "raceDesc": "Chuy García is retiring, and his chief of staff Patty Garcia won the Democratic nomination unopposed after García withdrew at the filing deadline, a move that drew criticism for effectively handpicking his successor. She faces Republican Lupe Castillo in the heavily Latino southwest Chicago district. The earlier version of this seat, shaped like earmuffs, inspired the \"Ugly Gerry\" gerrymandering typeface.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Patty Garcia", "party": "D", "incumbent": false },
      "rep": { "name": "Lupe Castillo", "party": "R", "incumbent": false }
    },
    "seatHolder": "Chuy García",
    "seatParty": "D"
  },
  {
    "id": "1705",
    "name": "IL-05",
    "state": "Illinois",
    "raceType": "house",
    "raceDesc": "Democrat Mike Quigley, who succeeded Rahm Emanuel in 2009, seeks reelection in the North Side and northwest suburban 5th, which includes Wrigley Field and Lincoln Park. He faces Republican Tommy Hanson for the fifth time. It's the wealthiest district in Illinois.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Mike Quigley", "party": "D", "incumbent": true },
      "rep": { "name": "Tom Hanson", "party": "R", "incumbent": false }
    },
    "seatHolder": "Mike Quigley",
    "seatParty": "D"
  },
  {
    "id": "1706",
    "name": "IL-06",
    "state": "Illinois",
    "raceType": "house",
    "raceDesc": "Democrat Sean Casten, a clean energy entrepreneur who unseated Peter Roskam in 2018, faces a rematch with Republican energy consultant Niki Conforti, whom he beat by eight points in 2024. The district covers southwest Cook and eastern DuPage suburbs, and Harris won it by about six points.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Sean Casten", "party": "D", "incumbent": true },
      "rep": { "name": "Niki Conforti", "party": "R", "incumbent": false }
    },
    "seatHolder": "Sean Casten",
    "seatParty": "D"
  },
  {
    "id": "1707",
    "name": "IL-07",
    "state": "Illinois",
    "raceType": "house",
    "raceDesc": "Danny Davis is retiring after 30 years representing Chicago's West Side and downtown Loop. State representative La Shawn Ford won a crowded Democratic primary that included city treasurer Melissa Conyears-Ervin and perennial challenger Kina Collins. He faces Republican Chad Koppie in the most Democratic district in Illinois.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "La Shawn Ford", "party": "D", "incumbent": false },
      "rep": { "name": "Chad Koppie", "party": "R", "incumbent": false }
    },
    "seatHolder": "Danny Davis",
    "seatParty": "D"
  },
  {
    "id": "1708",
    "name": "IL-08",
    "state": "Illinois",
    "raceType": "house",
    "raceDesc": "Raja Krishnamoorthi gave up this seat for an unsuccessful Senate run, and former congresswoman Melissa Bean, who represented an earlier version of the 8th from 2005 to 2011, won the Democratic primary. She faces Republican Jennifer Davis in the northwest suburban district, which includes Schaumburg and Elgin. Harris won it by seven points.",
    "polyDem": 0.97,
    "polyRep": 0.03,
    "candidates": {
      "dem": { "name": "Melissa Bean", "party": "D", "incumbent": false },
      "rep": { "name": "Jennifer Davis", "party": "R", "incumbent": false }
    },
    "seatHolder": "Raja Krishnamoorthi",
    "seatParty": "D"
  },
  {
    "id": "1709",
    "name": "IL-09",
    "state": "Illinois",
    "raceType": "house",
    "raceDesc": "Jan Schakowsky is retiring after 28 years. Evanston mayor Daniel Biss won a nationally watched Democratic primary over influencer Kat Abughazaleh and others. He faces Republican pastor John Elleson, whom Schakowsky beat in 2018, in the North Shore district, and he is a heavy favorite.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Daniel Biss", "party": "D", "incumbent": false },
      "rep": { "name": "John Elleson", "party": "R", "incumbent": false }
    },
    "seatHolder": "Janice Schakowsky",
    "seatParty": "D"
  },
  {
    "id": "1710",
    "name": "IL-10",
    "state": "Illinois",
    "raceType": "house",
    "raceDesc": "Democrat Brad Schneider seeks reelection in the northern Chicago suburbs and Lake County, including Waukegan and Northbrook. He faces Republican Carl Lambrecht. Schneider traded this seat back and forth with Republican Bob Dold in 2012, 2014 and 2016 before the district became solidly Democratic.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Brad Schneider", "party": "D", "incumbent": true },
      "rep": { "name": "Carl Lambrecht", "party": "R", "incumbent": false }
    },
    "seatHolder": "Brad Schneider",
    "seatParty": "D"
  },
  {
    "id": "1711",
    "name": "IL-11",
    "state": "Illinois",
    "raceType": "house",
    "raceDesc": "Democrat Bill Foster, a particle physicist from Fermilab, seeks reelection in the Aurora and Naperville-based 11th. He faces Elburn mayor Jeff Walter. Foster won by 11 points in 2024, and Harris carried the district by 12.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Bill Foster", "party": "D", "incumbent": true },
      "rep": { "name": "Jeff Walter", "party": "R", "incumbent": false }
    },
    "seatHolder": "Bill Foster",
    "seatParty": "D"
  },
  {
    "id": "1712",
    "name": "IL-12",
    "state": "Illinois",
    "raceType": "house",
    "raceDesc": "Republican Mike Bost, chairman of the House Veterans' Affairs Committee, seeks reelection in the southern Illinois 12th, the most Republican district in the state. He faces Democrat Julie Fortier, a research microbiologist and Air Force veteran. Trump won the district by 44 points.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Julie Fortier", "party": "D", "incumbent": false },
      "rep": { "name": "Mike Bost", "party": "R", "incumbent": true }
    },
    "seatHolder": "Mike Bost",
    "seatParty": "R"
  },
  {
    "id": "1713",
    "name": "IL-13",
    "state": "Illinois",
    "raceType": "house",
    "raceDesc": "Democrat Nikki Budzinski, a former labor organizer and Biden administration official, seeks a third term in the district connecting Champaign-Urbana, Springfield, Decatur and the Metro East. She faces Republican Champaign County Board member Jeff Wilson. Budzinski won by 16 points in 2024.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Nikki Budzinski", "party": "D", "incumbent": true },
      "rep": { "name": "Jeff Wilson", "party": "R", "incumbent": false }
    },
    "seatHolder": "Nikki Budzinski",
    "seatParty": "D"
  },
  {
    "id": "1714",
    "name": "IL-14",
    "state": "Illinois",
    "raceType": "house",
    "raceDesc": "Democrat Lauren Underwood, a nurse who in 2018 became the youngest Black woman elected to Congress at the time, seeks a fifth term in the western exurbs, including parts of Aurora, Naperville and Joliet. She faces Republican James Marter for the second time. Underwood won by 10 points in 2024 after a razor-thin 2020 race.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Lauren Underwood", "party": "D", "incumbent": true },
      "rep": { "name": "Jim Marter", "party": "R", "incumbent": false }
    },
    "seatHolder": "Lauren Underwood",
    "seatParty": "D"
  },
  {
    "id": "1715",
    "name": "IL-15",
    "state": "Illinois",
    "raceType": "house",
    "raceDesc": "Republican Mary Miller, a farmer, seeks a fourth term in the rural central Illinois 15th, which stretches from the Indiana border to Quincy. She ran unopposed in 2024 and now faces Democrat Jennifer Todd, a former nurse. Trump won the district by 40 points.",
    "polyDem": 0.01,
    "polyRep": 0.99,
    "candidates": {
      "dem": { "name": "Jennifer Todd", "party": "D", "incumbent": false },
      "rep": { "name": "Mary Miller", "party": "R", "incumbent": true }
    },
    "seatHolder": "Mary Miller",
    "seatParty": "R"
  },
  {
    "id": "1716",
    "name": "IL-16",
    "state": "Illinois",
    "raceType": "house",
    "raceDesc": "Republican Darin LaHood, son of former transportation secretary Ray LaHood, seeks reelection in the rural northern Illinois 16th, once represented by Senate leader Everett Dirksen. He ran unopposed in 2024 and faces Democratic nonprofit executive Paul Nolley. Trump won the district by 23 points.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Paul Nolley", "party": "D", "incumbent": false },
      "rep": { "name": "Darin LaHood", "party": "R", "incumbent": true }
    },
    "seatHolder": "Darin LaHood",
    "seatParty": "R"
  },
  {
    "id": "1717",
    "name": "IL-17",
    "state": "Illinois",
    "raceType": "house",
    "raceDesc": "Democrat Eric Sorensen, a former TV meteorologist, seeks a third term in the northwestern Illinois 17th, which links Rockford, the Quad Cities, Peoria and Bloomington. He faces Republican coffee shop owner Dillan Vancil. Harris won the district by just under five points, but Sorensen won by nine in 2024.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Eric Sorensen", "party": "D", "incumbent": true },
      "rep": { "name": "Dillan Vancil", "party": "R", "incumbent": false }
    },
    "seatHolder": "Eric Sorensen",
    "seatParty": "D"
  },
  {
    "id": "1801",
    "name": "IN-01",
    "state": "Indiana",
    "raceType": "house",
    "raceDesc": "Democrat Frank Mrvan seeks a fourth term in Northwest Indiana's Lake and Porter counties, a steel-industry region that has elected Democrats to Congress since 1931 and survived a proposed mid-decade redraw that would have dismantled it. Harris carried the district by less than half a point in 2024, down from Clinton's 12-point margin in 2016. He faces Porter County commissioner Barb Regnitz.",
    "polyDem": 0.97,
    "polyRep": 0.03,
    "candidates": {
      "dem": { "name": "Frank Mrvan", "party": "D", "incumbent": true },
      "rep": { "name": "Barb Regnitz", "party": "R", "incumbent": false }
    },
    "seatHolder": "Frank Mrvan",
    "seatParty": "D"
  },
  {
    "id": "1802",
    "name": "IN-02",
    "state": "Indiana",
    "raceType": "house",
    "raceDesc": "Republican Rudy Yakym, who succeeded the late Jackie Walorski in 2022, seeks reelection in the South Bend and Elkhart-based 2nd. He faces Democratic attorney Jamee Decio. Trump won the district by 27 points.",
    "polyDem": 0.01,
    "polyRep": 0.99,
    "candidates": {
      "dem": { "name": "Jamee Decio", "party": "D", "incumbent": false },
      "rep": { "name": "Rudy Yakym", "party": "R", "incumbent": true }
    },
    "seatHolder": "Rudy Yakym",
    "seatParty": "R"
  },
  {
    "id": "1803",
    "name": "IN-03",
    "state": "Indiana",
    "raceType": "house",
    "raceDesc": "Republican Marlin Stutzman, who returned to Congress in 2025 after representing the district from 2010 to 2017, seeks reelection in Fort Wayne and northeast Indiana. He faces Democratic nonprofit founder Kelly Thompson. Trump won the district by 32 points.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Kelly Thompson", "party": "D", "incumbent": false },
      "rep": { "name": "Marlin Stutzman", "party": "R", "incumbent": true }
    },
    "seatHolder": "Marlin Stutzman",
    "seatParty": "R"
  },
  {
    "id": "1804",
    "name": "IN-04",
    "state": "Indiana",
    "raceType": "house",
    "raceDesc": "Republican Jim Baird, a Vietnam veteran who lost an arm in combat, seeks reelection in west-central Indiana, which includes Lafayette and Purdue University. He beat state representative Craig Haggard in the primary and faces Democrat Drew Cox, a veteran and Purdue instructor. Trump won the district by 30 points.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Drew Cox", "party": "D", "incumbent": false },
      "rep": { "name": "Jim Baird", "party": "R", "incumbent": true }
    },
    "seatHolder": "Jim Baird",
    "seatParty": "R"
  },
  {
    "id": "1805",
    "name": "IN-05",
    "state": "Indiana",
    "raceType": "house",
    "raceDesc": "Republican Victoria Spartz, the first Ukrainian-born member of Congress, seeks reelection in the fast-growing northern Indianapolis suburbs of Carmel, Fishers and Noblesville. She faces Democratic state senator J.D. Ford, a stronger challenger than usual in a suburban district that has drifted left. Trump won it by 17 points after carrying it by 25 in 2016.",
    "polyDem": 0.22,
    "polyRep": 0.78,
    "candidates": {
      "dem": { "name": "James Ford", "party": "D", "incumbent": false },
      "rep": { "name": "Victoria Spartz", "party": "R", "incumbent": true }
    },
    "seatHolder": "Victoria Spartz",
    "seatParty": "R"
  },
  {
    "id": "1806",
    "name": "IN-06",
    "state": "Indiana",
    "raceType": "house",
    "raceDesc": "Freshman Republican Jefferson Shreve, a businessman and former Indianapolis mayoral candidate, seeks a second term in eastern Indiana, including Columbus, Richmond and Indianapolis's southern suburbs. He faces Democrat Cinde Wirth for the third straight cycle. Trump won the district by 33 points.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Cinde Wirth", "party": "D", "incumbent": false },
      "rep": { "name": "Jefferson Shreve", "party": "R", "incumbent": true }
    },
    "seatHolder": "Jefferson Shreve",
    "seatParty": "R"
  },
  {
    "id": "1807",
    "name": "IN-07",
    "state": "Indiana",
    "raceType": "house",
    "raceDesc": "Democrat André Carson, one of the first Muslim members of Congress, seeks reelection in the Indianapolis-based 7th. He won a 2008 special election to succeed his grandmother, Julia Carson. He faces Republican Patrick McAuley, and Harris won the district by 42 points.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "André Carson", "party": "D", "incumbent": true },
      "rep": { "name": "Patrick McAuley", "party": "R", "incumbent": false }
    },
    "seatHolder": "André Carson",
    "seatParty": "D"
  },
  {
    "id": "1808",
    "name": "IN-08",
    "state": "Indiana",
    "raceType": "house",
    "raceDesc": "Freshman Republican Mark Messmer, a former Indiana Senate majority leader, seeks a second term in the Evansville and Terre Haute-based 8th. Once known as the \"Bloody Eighth\" for its close races, the district is now solidly Republican. He faces Evansville city councilor Mary Allen, and Trump won by 37 points.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Mary Allen", "party": "D", "incumbent": false },
      "rep": { "name": "Mark Messmer", "party": "R", "incumbent": true }
    },
    "seatHolder": "Mark Messmer",
    "seatParty": "R"
  },
  {
    "id": "1809",
    "name": "IN-09",
    "state": "Indiana",
    "raceType": "house",
    "raceDesc": "Republican Erin Houchin, first elected in 2022, seeks a third term in south-central Indiana, stretching from Bloomington and Indiana University to the Louisville suburbs. She faces Democratic retired civil engineer Brad Meyer. Trump won the district by 30 points.",
    "polyDem": 0.01,
    "polyRep": 0.99,
    "candidates": {
      "dem": { "name": "Brad Meyer", "party": "D", "incumbent": false },
      "rep": { "name": "Erin Houchin", "party": "R", "incumbent": true }
    },
    "seatHolder": "Erin Houchin",
    "seatParty": "R"
  },
  {
    "id": "1901",
    "name": "IA-01",
    "state": "Iowa",
    "raceType": "house",
    "raceDesc": "Republican Mariannette Miller-Meeks won by 799 votes in 2024, the narrowest win of any House Republican, and first took the seat in 2020 by just six votes. She faces Democrat Christina Bohannan, a former state representative and law professor, for the third straight time. The Davenport-Iowa City district is one of the top Democratic targets in the country.",
    "polyDem": 0.94,
    "polyRep": 0.06,
    "candidates": {
      "dem": { "name": "Christina Bohannan", "party": "D", "incumbent": false },
      "rep": { "name": "Mariannette Miller-Meeks", "party": "R", "incumbent": true }
    },
    "seatHolder": "Mariannette Miller-Meeks",
    "seatParty": "R"
  },
  {
    "id": "1902",
    "name": "IA-02",
    "state": "Iowa",
    "raceType": "house",
    "raceDesc": "Ashley Hinson is running for Senate, opening her northeast Iowa seat, which includes Cedar Rapids, Waterloo and Dubuque. Former Republican state representative Joe Mitchell faces Democratic state representative Lindsay James. Trump won the district by 10 points, but it's on both parties' target lists.",
    "polyDem": 0.72,
    "polyRep": 0.28,
    "candidates": {
      "dem": { "name": "Lindsay James", "party": "D", "incumbent": false },
      "rep": { "name": "Joe Mitchell", "party": "R", "incumbent": false }
    },
    "seatHolder": "Ashley Hinson",
    "seatParty": "R"
  },
  {
    "id": "1903",
    "name": "IA-03",
    "state": "Iowa",
    "raceType": "house",
    "raceDesc": "Republican Zach Nunn, an Air Force veteran, seeks a third term in the Des Moines-based 3rd. He faces Democratic state senator Sarah Trone Garriott, a Lutheran pastor. Nunn won by less than a point in 2022 and by four in 2024, and Trump carried the district by just 4.5 points.",
    "polyDem": 0.87,
    "polyRep": 0.13,
    "candidates": {
      "dem": { "name": "Sarah Garriott", "party": "D", "incumbent": false },
      "rep": { "name": "Zach Nunn", "party": "R", "incumbent": true }
    },
    "seatHolder": "Zach Nunn",
    "seatParty": "R"
  },
  {
    "id": "1904",
    "name": "IA-04",
    "state": "Iowa",
    "raceType": "house",
    "raceDesc": "Randy Feenstra ran for governor and lost the Republican primary to Zach Lahn, opening the western Iowa 4th, which covers Sioux City, Council Bluffs and Ames. Chris McGowan, president of the Siouxland Chamber of Commerce, is the Republican nominee against former Democratic state representative Dave Dawson. Trump won the district by 32 points.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Dave Dawson", "party": "D", "incumbent": false },
      "rep": { "name": "Chris McGowan", "party": "R", "incumbent": false }
    },
    "seatHolder": "Randy Feenstra",
    "seatParty": "R"
  },
  {
    "id": "2001",
    "name": "KS-01",
    "state": "Kansas",
    "raceType": "house",
    "raceDesc": "Republican Tracey Mann seeks reelection in \"The Big First,\" which spans 60 counties and more than half of Kansas, from Manhattan and Lawrence to Dodge City and Garden City. He faces Democrat Lauren Reinhold, a former federal employee. Trump won the district by 32 points.",
    "polyDem": 0.01,
    "polyRep": 0.99,
    "candidates": {
      "dem": { "name": "Lauren Reinhold", "party": "D", "incumbent": false },
      "rep": { "name": "Tracey Mann", "party": "R", "incumbent": true }
    },
    "seatHolder": "Tracey Mann",
    "seatParty": "R"
  },
  {
    "id": "2002",
    "name": "KS-02",
    "state": "Kansas",
    "raceType": "house",
    "raceDesc": "Freshman Republican Derek Schmidt, the former state attorney general and 2022 GOP nominee for governor, seeks a second term in eastern Kansas, including Topeka, Emporia and Pittsburg. He faces Democratic veterinarian Don Coover. The district came within a point of flipping in 2018, but Trump won it by 20 in 2024.",
    "polyDem": 0.21,
    "polyRep": 0.79,
    "candidates": {
      "dem": { "name": "Don Coover", "party": "D", "incumbent": false },
      "rep": { "name": "Derek Schmidt", "party": "R", "incumbent": true }
    },
    "seatHolder": "Derek Schmidt",
    "seatParty": "R"
  },
  {
    "id": "2003",
    "name": "KS-03",
    "state": "Kansas",
    "raceType": "house",
    "raceDesc": "Democrat Sharice Davids, one of the first two Native American women elected to Congress and a former MMA fighter, seeks a fifth term in the Kansas City suburbs of Johnson County. She faces Shawnee city councilman Eric Jenkins. Kansas Republicans considered a mid-decade redraw aimed at this seat, but it stayed on its current lines, where Harris won by four points.",
    "polyDem": 0.97,
    "polyRep": 0.03,
    "candidates": {
      "dem": { "name": "Sharice Davids", "party": "D", "incumbent": true },
      "rep": { "name": "Eric Jenkins", "party": "R", "incumbent": false }
    },
    "seatHolder": "Sharice Davids",
    "seatParty": "D"
  },
  {
    "id": "2004",
    "name": "KS-04",
    "state": "Kansas",
    "raceType": "house",
    "raceDesc": "Republican Ron Estes, who won a 2017 special election after Mike Pompeo became CIA director, seeks reelection in the Wichita-based 4th. He faces Democratic attorney Katy Tyndell. Trump won the district by 24 points.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Katy Tyndell", "party": "D", "incumbent": false },
      "rep": { "name": "Ron Estes", "party": "R", "incumbent": true }
    },
    "seatHolder": "Ron Estes",
    "seatParty": "R"
  },
  {
    "id": "2101",
    "name": "KY-01",
    "state": "Kentucky",
    "raceType": "house",
    "raceDesc": "Republican James Comer, the chairman of the House Oversight Committee and a former state agriculture commissioner, seeks reelection in western Kentucky's 1st, which stretches from Paducah to Frankfort. He faces Democrat Drew Williams. Trump won the district by 48 points.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Drew Williams", "party": "D", "incumbent": false },
      "rep": { "name": "James Comer", "party": "R", "incumbent": true }
    },
    "seatHolder": "James Comer",
    "seatParty": "R"
  },
  {
    "id": "2102",
    "name": "KY-02",
    "state": "Kentucky",
    "raceType": "house",
    "raceDesc": "Republican Brett Guthrie, chairman of the House Energy and Commerce Committee, seeks reelection in the 2nd, which includes Bowling Green, Owensboro and Elizabethtown. He faces Democratic mechanic Megan Wingfield. The district hasn't seen an incumbent defeated since 1884.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Megan Wingfield", "party": "D", "incumbent": false },
      "rep": { "name": "Brett Guthrie", "party": "R", "incumbent": true }
    },
    "seatHolder": "Brett Guthrie",
    "seatParty": "R"
  },
  {
    "id": "2103",
    "name": "KY-03",
    "state": "Kentucky",
    "raceType": "house",
    "raceDesc": "Democrat Morgan McGarvey, the former state Senate minority leader, seeks a third term in the Louisville-based 3rd, Kentucky's only Democratic district. He faces Republican Maria Rodriguez. McGarvey won with 62% in 2024.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Morgan McGarvey", "party": "D", "incumbent": true },
      "rep": { "name": "Maria Rodriguez", "party": "R", "incumbent": false }
    },
    "seatHolder": "Morgan McGarvey",
    "seatParty": "D"
  },
  {
    "id": "2104",
    "name": "KY-04",
    "state": "Kentucky",
    "raceType": "house",
    "raceDesc": "Trump-backed former Navy SEAL Ed Gallrein defeated Thomas Massie in the Republican primary after Massie repeatedly broke with Trump, including co-leading the push to release the Epstein files. Gallrein faces Democratic businesswoman Melissa Strange in the Northern Kentucky district along the Ohio River. Trump won it by 36 points, so the primary was the real contest.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Melissa Strange", "party": "D", "incumbent": false },
      "rep": { "name": "Ed Gallrein", "party": "R", "incumbent": false }
    },
    "seatHolder": "Thomas Massie",
    "seatParty": "R"
  },
  {
    "id": "2105",
    "name": "KY-05",
    "state": "Kentucky",
    "raceType": "house",
    "raceDesc": "Republican Hal Rogers, the dean of the House, has represented eastern Kentucky's coalfields since 1981 and is seeking a 24th term. He faces Democratic attorney Ned Pillersdorf, who last ran for this seat in 1992. Trump won the district by 65 points, one of his largest margins anywhere.",
    "polyDem": 0.01,
    "polyRep": 0.99,
    "candidates": {
      "dem": { "name": "Ned Pillersdorf", "party": "D", "incumbent": false },
      "rep": { "name": "Harold Rogers", "party": "R", "incumbent": true }
    },
    "seatHolder": "Harold Rogers",
    "seatParty": "R"
  },
  {
    "id": "2106",
    "name": "KY-06",
    "state": "Kentucky",
    "raceType": "house",
    "raceDesc": "Andy Barr is running for Senate, opening the Lexington-based 6th. Former state senator Ralph Alvarado, who later served as Tennessee's health commissioner, is the Republican nominee against former federal prosecutor Zach Dembo. The district is the most competitive in Kentucky, where Amy McGrath came within about three points in 2018.",
    "polyDem": 0.55,
    "polyRep": 0.45,
    "candidates": {
      "dem": { "name": "Zach Dembo", "party": "D", "incumbent": false },
      "rep": { "name": "Ralph Alvarado", "party": "R", "incumbent": false }
    },
    "seatHolder": "Andy Barr",
    "seatParty": "R"
  },
  {
    "id": "2201",
    "name": "LA-01",
    "state": "Louisiana",
    "raceType": "house",
    "raceDesc": "House Majority Leader Steve Scalise seeks reelection in the New Orleans suburbs and bayou country. Louisiana postponed its party primaries after the Supreme Court's Louisiana v. Callais ruling and redraw, so all candidates run on a single November 3 ballot with a December 12 runoff if no one tops 50%. Scalise faces Democrat Lauren Jewett and two minor candidates and is a heavy favorite.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Lauren Jewett", "party": "D", "incumbent": false },
      "rep": { "name": "Steve Scalise", "party": "R", "incumbent": true }
    },
    "seatHolder": "Steve Scalise",
    "seatParty": "R"
  },
  {
    "id": "2202",
    "name": "LA-02",
    "state": "Louisiana",
    "raceType": "house",
    "raceDesc": "Democrat Troy Carter seeks reelection in the redrawn 2nd, now Louisiana's only majority-Black district, running from New Orleans to Baton Rouge. The new map consolidated it after the Supreme Court's Callais ruling. He faces Republican Peter Williams and others on the November 3 all-party ballot, with a December runoff if no one tops 50%.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Troy Carter", "party": "D", "incumbent": true },
      "rep": { "name": "Peter Williams", "party": "R", "incumbent": false }
    },
    "seatHolder": "Troy Carter",
    "seatParty": "D"
  },
  {
    "id": "2203",
    "name": "LA-03",
    "state": "Louisiana",
    "raceType": "house",
    "raceDesc": "Republican Clay Higgins, a former sheriff's deputy known for his viral Crime Stoppers videos, seeks reelection in southwest Louisiana, now including all of Lafayette Parish. He faces several Democrats, including teacher Tia LeBrun, on the November 3 all-party ballot. Trump won the district by 37 points.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Tia LeBrun", "party": "D", "incumbent": false },
      "rep": { "name": "Clay Higgins", "party": "R", "incumbent": true }
    },
    "seatHolder": "Clay Higgins",
    "seatParty": "R"
  },
  {
    "id": "2204",
    "name": "LA-04",
    "state": "Louisiana",
    "raceType": "house",
    "raceDesc": "Speaker of the House Mike Johnson seeks reelection in the Shreveport-Bossier City-based 4th, which the new map consolidated in northwest Louisiana. He faces Democratic professor Matt Gromlich and others on the November 3 all-party ballot. Johnson took 86% in 2024 against a fellow Republican.",
    "polyDem": 0.03,
    "polyRep": 0.97,
    "candidates": {
      "dem": { "name": "Matthew Gromlich", "party": "D", "incumbent": false },
      "rep": { "name": "Mike Johnson", "party": "R", "incumbent": true }
    },
    "seatHolder": "Mike Johnson",
    "seatParty": "R"
  },
  {
    "id": "2205",
    "name": "LA-05",
    "state": "Louisiana",
    "raceType": "house",
    "raceDesc": "Julia Letlow is running for Senate, and her north and central Louisiana seat has drawn a crowded field on the November 3 all-party ballot, including state senator Stewart Cathey, House Majority Leader Michael Echols, state representative Gabe Firment and Democratic state representative Pat Moore. With no party primary, a December 12 runoff is likely. Trump won the district by 34 points.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Dan McKay", "party": "D", "incumbent": false },
      "rep": { "name": "Michael Echols", "party": "R", "incumbent": false }
    },
    "seatHolder": "Julia Letlow",
    "seatParty": "R"
  },
  {
    "id": "2206",
    "name": "LA-06",
    "state": "Louisiana",
    "raceType": "house",
    "raceDesc": "The new map dismantled Louisiana's second majority-Black district, and incumbent Democrat Cleo Fields is running for the state Senate instead. The compact new seat around Baton Rouge's suburbs, including Livingston and Ascension parishes, would have voted for Trump by 32 points. Republican state senator Rick Edmonds is among a large November 3 field, making this effectively a Republican pickup.",
    "polyDem": 0.05,
    "polyRep": 0.95,
    "candidates": {
      "dem": { "name": "Chauna Banks", "party": "D", "incumbent": false },
      "rep": { "name": "Rick Edmonds", "party": "R", "incumbent": false }
    },
    "seatHolder": "Cleo Fields",
    "seatParty": "D"
  },
  {
    "id": "2301",
    "name": "ME-01",
    "state": "Maine",
    "raceType": "house",
    "raceDesc": "Democrat Chellie Pingree, first elected in 2008 and mother of gubernatorial nominee Hannah Pingree, seeks a 10th term in the Portland-based 1st. She faces a rematch with Republican defense contractor Ronald Russell. Pingree won by 22 points in 2024.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Chellie Pingree", "party": "D", "incumbent": true },
      "rep": { "name": "Ronald Russell", "party": "R", "incumbent": false }
    },
    "seatHolder": "Chellie Pingree",
    "seatParty": "D"
  },
  {
    "id": "2302",
    "name": "ME-02",
    "state": "Maine",
    "raceType": "house",
    "raceDesc": "Jared Golden, one of the few Democrats to hold a Trump-won district, is retiring, and former governor Paul LePage is the Republican nominee. He faces Democratic state auditor Matt Dunlap in the most rural district east of the Mississippi. Trump won it by 10 points in 2024 while Golden hung on by less than a point, and Maine's ranked-choice voting could matter if no one tops 50%.",
    "polyDem": 0.42,
    "polyRep": 0.58,
    "candidates": {
      "dem": { "name": "Matt Dunlap", "party": "D", "incumbent": false },
      "rep": { "name": "Paul LePage", "party": "R", "incumbent": false }
    },
    "seatHolder": "Jared Golden",
    "seatParty": "D"
  },
  {
    "id": "2401",
    "name": "MD-01",
    "state": "Maryland",
    "raceType": "house",
    "raceDesc": "Republican Andy Harris, a physician and former Freedom Caucus chair, seeks reelection in the Eastern Shore district, Maryland's only Republican seat. He faces Democratic consumer advocate Dan Schwartz. Maryland Democrats debated a mid-decade redraw that could have targeted Harris, but the district remains on its current lines, where Trump won by 17 points.",
    "polyDem": 0.12,
    "polyRep": 0.88,
    "candidates": {
      "dem": { "name": "Daniel Schwartz", "party": "D", "incumbent": false },
      "rep": { "name": "Andy Harris", "party": "R", "incumbent": true }
    },
    "seatHolder": "Andy Harris",
    "seatParty": "R"
  },
  {
    "id": "2402",
    "name": "MD-02",
    "state": "Maryland",
    "raceType": "house",
    "raceDesc": "Freshman Democrat Johnny Olszewski, the former Baltimore County executive, seeks a second term in the Baltimore County and Carroll County district. He faces Republican perennial candidate Dave Wallace. Olszewski won by 19 points in 2024.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "John Olszewski", "party": "D", "incumbent": true },
      "rep": { "name": "Dave Wallace", "party": "R", "incumbent": false }
    },
    "seatHolder": "John Olszewski",
    "seatParty": "D"
  },
  {
    "id": "2403",
    "name": "MD-03",
    "state": "Maryland",
    "raceType": "house",
    "raceDesc": "Freshman Democrat Sarah Elfreth, a former state senator from Annapolis, seeks a second term in the district covering Howard County and much of Anne Arundel. She faces Republican Berney Flowers. Three former holders of this seat, Ben Cardin, Barbara Mikulski and Paul Sarbanes, went on to the Senate.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Sarah Elfreth", "party": "D", "incumbent": true },
      "rep": { "name": "Berney Flowers", "party": "R", "incumbent": false }
    },
    "seatHolder": "Sarah Elfreth",
    "seatParty": "D"
  },
  {
    "id": "2404",
    "name": "MD-04",
    "state": "Maryland",
    "raceType": "house",
    "raceDesc": "Democrat Glenn Ivey, a former Prince George's County state's attorney, seeks reelection in the 4th, one of the wealthiest majority-Black districts in the country. He faces perennial Republican candidate George McDermott, whom Ivey beat with 89% in 2024.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Glenn Ivey", "party": "D", "incumbent": true },
      "rep": { "name": "George McDermott", "party": "R", "incumbent": false }
    },
    "seatHolder": "Glenn Ivey",
    "seatParty": "D"
  },
  {
    "id": "2405",
    "name": "MD-05",
    "state": "Maryland",
    "raceType": "house",
    "raceDesc": "Steny Hoyer, the former House majority leader who has represented southern Maryland since 1981, is retiring. State delegate Adrian Boafo won a crowded Democratic primary that included former Prince George's County executive Rushern Baker. He faces Republican Chris Chaffee and is a heavy favorite.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Adrian Boafo", "party": "D", "incumbent": false },
      "rep": { "name": "Chris Chaffee", "party": "R", "incumbent": false }
    },
    "seatHolder": "Steny Hoyer",
    "seatParty": "D"
  },
  {
    "id": "2406",
    "name": "MD-06",
    "state": "Maryland",
    "raceType": "house",
    "raceDesc": "Freshman Democrat April McClain Delaney, a former Commerce Department official, beat her predecessor David Trone in the primary after Trone tried to reclaim the seat. She faces Republican Robin Ficker, a former state delegate famous as a courtside heckler at Washington Bullets games. The western Maryland district is the state's most competitive, and Harris won it by six points.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "April McClain Delaney", "party": "D", "incumbent": true },
      "rep": { "name": "Robin Ficker", "party": "R", "incumbent": false }
    },
    "seatHolder": "April McClain Delaney",
    "seatParty": "D"
  },
  {
    "id": "2407",
    "name": "MD-07",
    "state": "Maryland",
    "raceType": "house",
    "raceDesc": "Democrat Kweisi Mfume, a former NAACP president who returned to Congress in 2020 after the death of Elijah Cummings, seeks reelection in the Baltimore-based 7th. He faces Republican Scott Collier for the third straight time. Harris won the district by 60 points.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Kweisi Mfume", "party": "D", "incumbent": true },
      "rep": { "name": "Scott Collier", "party": "R", "incumbent": false }
    },
    "seatHolder": "Kweisi Mfume",
    "seatParty": "D"
  },
  {
    "id": "2408",
    "name": "MD-08",
    "state": "Maryland",
    "raceType": "house",
    "raceDesc": "Democrat Jamie Raskin, a constitutional law professor and the top Democrat on the House Judiciary Committee, seeks reelection in the Montgomery County-based 8th. He faces a rematch with Republican Cheryl Riley. Raskin led the second Trump impeachment in 2021.",
    "polyDem": 0.97,
    "polyRep": 0.03,
    "candidates": {
      "dem": { "name": "Jamie Raskin", "party": "D", "incumbent": true },
      "rep": { "name": "Cheryl Riley", "party": "R", "incumbent": false }
    },
    "seatHolder": "Jamie Raskin",
    "seatParty": "D"
  },
  {
    "id": "2501",
    "name": "MA-01",
    "state": "Massachusetts",
    "raceType": "house",
    "raceDesc": "Democrat Richard Neal, the top Democrat on the Ways and Means Committee and in Congress since 1989, seeks reelection in western Massachusetts. His only opponent is independent Nadia Milleron, whose daughter died in the 2019 Boeing 737 MAX crash in Ethiopia, in a rematch of 2024. It is the state's largest and most rural district.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Richard Neal", "party": "D", "incumbent": true },
      "rep": { "name": "Nadia Milleron", "party": "I", "incumbent": false }
    },
    "seatHolder": "Richard Neal",
    "seatParty": "D"
  },
  {
    "id": "2502",
    "name": "MA-02",
    "state": "Massachusetts",
    "raceType": "house",
    "raceDesc": "Democrat Jim McGovern, the top Democrat on the House Rules Committee, is unopposed in the Worcester-based 2nd. McGovern has represented central Massachusetts since 1997. Harris won the district by 24 points.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "James McGovern", "party": "D", "incumbent": true },
      "rep": { "name": "Republican Candidate", "party": "R", "incumbent": false }
    },
    "seatHolder": "James McGovern",
    "seatParty": "D"
  },
  {
    "id": "2503",
    "name": "MA-03",
    "state": "Massachusetts",
    "raceType": "house",
    "raceDesc": "Democrat Lori Trahan seeks a fifth term in the Merrimack Valley district, which includes Lowell and Lawrence. She ran unopposed in 2024 and now faces Republican Gary Grossi, a retired Army colonel. Harris won the district by 19 points.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Lori Trahan", "party": "D", "incumbent": true },
      "rep": { "name": "Gary Grossi", "party": "R", "incumbent": false }
    },
    "seatHolder": "Lori Trahan",
    "seatParty": "D"
  },
  {
    "id": "2504",
    "name": "MA-04",
    "state": "Massachusetts",
    "raceType": "house",
    "raceDesc": "Democrat Jake Auchincloss, a Marine veteran first elected in 2020, seeks reelection in the district that runs from Newton to Fall River. He faces Republican physicist Tom Stalcup after running unopposed in 2022 and 2024. Harris won the district by 20 points.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Jake Auchincloss", "party": "D", "incumbent": true },
      "rep": { "name": "Tom Stalcup", "party": "R", "incumbent": false }
    },
    "seatHolder": "Jake Auchincloss",
    "seatParty": "D"
  },
  {
    "id": "2505",
    "name": "MA-05",
    "state": "Massachusetts",
    "raceType": "house",
    "raceDesc": "Democrat Katherine Clark, the House Democratic whip and the second-ranking Democrat in the House, is unopposed in the suburban 5th, which includes Framingham, Medford and parts of Cambridge. It is one of the safest Democratic seats in the country.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Katherine Clark", "party": "D", "incumbent": true },
      "rep": { "name": "Republican Candidate", "party": "R", "incumbent": false }
    },
    "seatHolder": "Katherine Clark",
    "seatParty": "D"
  },
  {
    "id": "2506",
    "name": "MA-06",
    "state": "Massachusetts",
    "raceType": "house",
    "raceDesc": "Seth Moulton gave up this North Shore seat for an unsuccessful primary challenge to Senator Ed Markey. Dan Koh, a former Biden White House official, won a crowded Democratic primary and faces Republican attorney and Army veteran Micah Jones. The district includes Salem, Peabody and Gloucester, and Harris won it by 21 points.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Daniel Koh", "party": "D", "incumbent": false },
      "rep": { "name": "Micah Jones", "party": "R", "incumbent": false }
    },
    "seatHolder": "Seth Moulton",
    "seatParty": "D"
  },
  {
    "id": "2507",
    "name": "MA-07",
    "state": "Massachusetts",
    "raceType": "house",
    "raceDesc": "Democrat Ayanna Pressley, a member of \"the Squad\" and the first Black woman elected to Congress from Massachusetts, is unopposed for reelection. Her Boston-based district is the most Democratic in New England. She first won in 2018 by ousting longtime incumbent Mike Capuano in a primary.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Ayanna Pressley", "party": "D", "incumbent": true },
      "rep": { "name": "Republican Candidate", "party": "R", "incumbent": false }
    },
    "seatHolder": "Ayanna Pressley",
    "seatParty": "D"
  },
  {
    "id": "2508",
    "name": "MA-08",
    "state": "Massachusetts",
    "raceType": "house",
    "raceDesc": "Democrat Stephen Lynch, a former ironworker in Congress since 2001, seeks reelection in the South Boston and South Shore 8th. He faces Republican videographer Robert Burke for the third straight time. Lynch won with 71% in 2024.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Stephen Lynch", "party": "D", "incumbent": true },
      "rep": { "name": "Robert Burke", "party": "R", "incumbent": false }
    },
    "seatHolder": "Stephen Lynch",
    "seatParty": "D"
  },
  {
    "id": "2509",
    "name": "MA-09",
    "state": "Massachusetts",
    "raceType": "house",
    "raceDesc": "Democrat Bill Keating, a former district attorney, seeks reelection in the Cape Cod, South Shore and New Bedford district, the least Democratic in Massachusetts. He faces former Mattapoisett selectman Tyler MacAllister. Keating won by 13 points in 2024.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "William Keating", "party": "D", "incumbent": true },
      "rep": { "name": "Tyler MacAllister", "party": "R", "incumbent": false }
    },
    "seatHolder": "William Keating",
    "seatParty": "D"
  },
  {
    "id": "2601",
    "name": "MI-01",
    "state": "Michigan",
    "raceType": "house",
    "raceDesc": "Republican Jack Bergman, a retired Marine lieutenant general and the highest-ranking military veteran ever to serve in Congress, seeks reelection in the Upper Peninsula and northern Lower Peninsula. He faces a rematch with Democratic lawyer Callie Barr. Trump won the district by 22 points.",
    "polyDem": 0.12,
    "polyRep": 0.88,
    "candidates": {
      "dem": { "name": "Callie Barr", "party": "D", "incumbent": false },
      "rep": { "name": "Jack Bergman", "party": "R", "incumbent": true }
    },
    "seatHolder": "Jack Bergman",
    "seatParty": "R"
  },
  {
    "id": "2602",
    "name": "MI-02",
    "state": "Michigan",
    "raceType": "house",
    "raceDesc": "Republican John Moolenaar, chairman of the House Select Committee on China, seeks reelection in the rural central and western Michigan 2nd. He faces Democratic marketing executive Benjamin Ambrose. Trump won the district by 31 points.",
    "polyDem": 0.01,
    "polyRep": 0.99,
    "candidates": {
      "dem": { "name": "Benjamin Ambrose", "party": "D", "incumbent": false },
      "rep": { "name": "John Moolenaar", "party": "R", "incumbent": true }
    },
    "seatHolder": "John Moolenaar",
    "seatParty": "R"
  },
  {
    "id": "2603",
    "name": "MI-03",
    "state": "Michigan",
    "raceType": "house",
    "raceDesc": "Democrat Hillary Scholten, who flipped the Grand Rapids-based seat in 2022, the first Democrat to win it since 1974, seeks a third term. She faces Republican Terri DeBoer, a longtime local TV meteorologist. Scholten won by 10 points in 2024, and Harris carried the district by eight.",
    "polyDem": 0.97,
    "polyRep": 0.03,
    "candidates": {
      "dem": { "name": "Hillary Scholten", "party": "D", "incumbent": true },
      "rep": { "name": "Terri DeBoer", "party": "R", "incumbent": false }
    },
    "seatHolder": "Hillary Scholten",
    "seatParty": "D"
  },
  {
    "id": "2604",
    "name": "MI-04",
    "state": "Michigan",
    "raceType": "house",
    "raceDesc": "Republican Bill Huizenga, first elected in 2010, seeks reelection in southwest Michigan's 4th, which includes Kalamazoo and Holland. He faces Democratic state senator Sean McCann, a stronger challenger than usual. Trump won the district by less than six points, and Democrats see it as a reach target.",
    "polyDem": 0.59,
    "polyRep": 0.41,
    "candidates": {
      "dem": { "name": "Sean McCann", "party": "D", "incumbent": false },
      "rep": { "name": "Bill Huizenga", "party": "R", "incumbent": true }
    },
    "seatHolder": "Bill Huizenga",
    "seatParty": "R"
  },
  {
    "id": "2605",
    "name": "MI-05",
    "state": "Michigan",
    "raceType": "house",
    "raceDesc": "Republican Tim Walberg seeks reelection in southern Michigan's 5th, which runs along the entire Indiana and Ohio borders. He faces Democratic college professor Christian Vukasovich. Trump won the district by 27 points.",
    "polyDem": 0.03,
    "polyRep": 0.97,
    "candidates": {
      "dem": { "name": "Christian Vukasovich", "party": "D", "incumbent": false },
      "rep": { "name": "Tim Walberg", "party": "R", "incumbent": true }
    },
    "seatHolder": "Tim Walberg",
    "seatParty": "R"
  },
  {
    "id": "2606",
    "name": "MI-06",
    "state": "Michigan",
    "raceType": "house",
    "raceDesc": "Democrat Debbie Dingell, who succeeded her husband John Dingell, the longest-serving member of Congress in history, seeks reelection in the Ann Arbor-based 6th. She faces a rematch with Republican Heather Smiley. Harris won the district by 24 points.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Debbie Dingell", "party": "D", "incumbent": true },
      "rep": { "name": "Heather Smiley", "party": "R", "incumbent": false }
    },
    "seatHolder": "Debbie Dingell",
    "seatParty": "D"
  },
  {
    "id": "2607",
    "name": "MI-07",
    "state": "Michigan",
    "raceType": "house",
    "raceDesc": "Freshman Republican Tom Barrett, an Army helicopter pilot, flipped the Lansing-area seat in 2024 after Elissa Slotkin left for the Senate. He faces Democrat William Lawrence, a Sunrise Movement co-founder who beat former Ukraine ambassador Bridget Brink in the primary. Trump won the district by just over a point, making it one of the top toss-ups in the country.",
    "polyDem": 0.8,
    "polyRep": 0.2,
    "candidates": {
      "dem": { "name": "William Lawrence", "party": "D", "incumbent": false },
      "rep": { "name": "Tom Barrett", "party": "R", "incumbent": true }
    },
    "seatHolder": "Tom Barrett",
    "seatParty": "R"
  },
  {
    "id": "2608",
    "name": "MI-08",
    "state": "Michigan",
    "raceType": "house",
    "raceDesc": "Freshman Democrat Kristen McDonald Rivet, a former state senator, seeks a second term in the Saginaw Bay district, which includes Flint, Saginaw, Bay City and Midland. She faces Republican retired engineer Tom Smith. Trump narrowly carried the district in 2024, but McDonald Rivet won by nearly seven points.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Kristen McDonald Rivet", "party": "D", "incumbent": true },
      "rep": { "name": "Tom Smith", "party": "R", "incumbent": false }
    },
    "seatHolder": "Kristen McDonald Rivet",
    "seatParty": "D"
  },
  {
    "id": "2609",
    "name": "MI-09",
    "state": "Michigan",
    "raceType": "house",
    "raceDesc": "Republican Lisa McClain, chair of the House Republican Conference, seeks reelection in the Thumb and northern Detroit exurbs. She faces Democratic machinist Ray Pooley. It's the most Republican district in Michigan; Trump won it by 33 points.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Ray Pooley", "party": "D", "incumbent": false },
      "rep": { "name": "Lisa McClain", "party": "R", "incumbent": true }
    },
    "seatHolder": "Lisa McClain",
    "seatParty": "R"
  },
  {
    "id": "2610",
    "name": "MI-10",
    "state": "Michigan",
    "raceType": "house",
    "raceDesc": "John James is running for governor, opening the Macomb County-based 10th, which he won by less than half a point in 2022. Republican Mike Bouchard Jr., an Army National Guard captain and son of the Oakland County sheriff, faces Democratic prosecutor Christina Hines. Trump won the district by seven points, but it's a genuine toss-up.",
    "polyDem": 0.74,
    "polyRep": 0.26,
    "candidates": {
      "dem": { "name": "Christina Hines", "party": "D", "incumbent": false },
      "rep": { "name": "Mike Bouchard", "party": "R", "incumbent": false }
    },
    "seatHolder": "John James",
    "seatParty": "R"
  },
  {
    "id": "2611",
    "name": "MI-11",
    "state": "Michigan",
    "raceType": "house",
    "raceDesc": "Haley Stevens gave up this Oakland County seat for an unsuccessful Senate run. State Senate President Pro Tempore Jeremy Moss, a Democrat, faces Troy mayor Ethan Baker. Harris won the district by 16 points.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Jeremy Moss", "party": "D", "incumbent": false },
      "rep": { "name": "Ethan Baker", "party": "R", "incumbent": false }
    },
    "seatHolder": "Haley Stevens",
    "seatParty": "D"
  },
  {
    "id": "2612",
    "name": "MI-12",
    "state": "Michigan",
    "raceType": "house",
    "raceDesc": "Democrat Rashida Tlaib, a member of \"the Squad\" and the first Palestinian American woman in Congress, seeks reelection in the Dearborn and Southfield-based 12th. She faces a rematch with Republican tradesman James Hooper. Tlaib won with 70% in 2024.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Rashida Tlaib", "party": "D", "incumbent": true },
      "rep": { "name": "James Hooper", "party": "R", "incumbent": false }
    },
    "seatHolder": "Rashida Tlaib",
    "seatParty": "D"
  },
  {
    "id": "2613",
    "name": "MI-13",
    "state": "Michigan",
    "raceType": "house",
    "raceDesc": "State representative Donavan McKinney, a progressive backed by Rashida Tlaib and Bernie Sanders, defeated incumbent Shri Thanedar in the Democratic primary. He faces Republican T.P. Nykoriak in the Detroit-based district, which John Conyers represented for more than 50 years. McKinney is a heavy favorite.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Donavan McKinney", "party": "D", "incumbent": false },
      "rep": { "name": "T.P. Nykoriak", "party": "R", "incumbent": false }
    },
    "seatHolder": "Shri Thanedar",
    "seatParty": "D"
  },
  {
    "id": "2701",
    "name": "MN-01",
    "state": "Minnesota",
    "raceType": "house",
    "raceDesc": "Republican Brad Finstad seeks reelection in southern Minnesota's 1st, which includes Rochester and Mankato. He faces Democratic high school teacher Jake Johnson. Democrats haven't won the seat since Tim Walz held it through 2018, and Finstad won by 17 points in 2024.",
    "polyDem": 0.38,
    "polyRep": 0.62,
    "candidates": {
      "dem": { "name": "Jacob Johnson", "party": "D", "incumbent": false },
      "rep": { "name": "Brad Finstad", "party": "R", "incumbent": true }
    },
    "seatHolder": "Brad Finstad",
    "seatParty": "R"
  },
  {
    "id": "2702",
    "name": "MN-02",
    "state": "Minnesota",
    "raceType": "house",
    "raceDesc": "Angie Craig gave up this south metro seat for an unsuccessful Senate run. Republican state senator Eric Pratt faces former Democratic state senator Matt Little in a district that has swung from a Trump win in 2016 to Harris by six. Craig flipped the seat in 2018, and Republicans see the open race as a pickup opportunity.",
    "polyDem": 0.96,
    "polyRep": 0.04,
    "candidates": {
      "dem": { "name": "Matt Little", "party": "D", "incumbent": false },
      "rep": { "name": "Eric Pratt", "party": "R", "incumbent": false }
    },
    "seatHolder": "Angie Craig",
    "seatParty": "D"
  },
  {
    "id": "2703",
    "name": "MN-03",
    "state": "Minnesota",
    "raceType": "house",
    "raceDesc": "Freshman Democrat Kelly Morrison, a physician and former state senator, seeks a second term in the western Twin Cities suburbs, including Edina, Minnetonka and Plymouth. She faces Republican small business owner Tyler Bass. Republicans haven't won the seat since 2016, and Harris won it by 22 points.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Kelly Morrison", "party": "D", "incumbent": true },
      "rep": { "name": "Tyler Bass", "party": "R", "incumbent": false }
    },
    "seatHolder": "Kelly Morrison",
    "seatParty": "D"
  },
  {
    "id": "2704",
    "name": "MN-04",
    "state": "Minnesota",
    "raceType": "house",
    "raceDesc": "Democrat Betty McCollum, in Congress since 2001 and a senior appropriator, seeks reelection in the St. Paul-based 4th. She faces Republican engineer Paul Wikstrom. McCollum won with 67% in 2024.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Betty McCollum", "party": "D", "incumbent": true },
      "rep": { "name": "Paul Wikstrom", "party": "R", "incumbent": false }
    },
    "seatHolder": "Betty McCollum",
    "seatParty": "D"
  },
  {
    "id": "2705",
    "name": "MN-05",
    "state": "Minnesota",
    "raceType": "house",
    "raceDesc": "Democrat Ilhan Omar, a member of \"the Squad\" and the first Somali American in Congress, seeks reelection in the Minneapolis-based 5th after passing on a Senate run. She faces Republican retired police officer John Nagel. It is the most Democratic district in Minnesota.",
    "polyDem": 1,
    "polyRep": 0,
    "candidates": {
      "dem": { "name": "Ilhan Omar", "party": "D", "incumbent": true },
      "rep": { "name": "John Nagel", "party": "R", "incumbent": false }
    },
    "seatHolder": "Ilhan Omar",
    "seatParty": "D"
  },
  {
    "id": "2706",
    "name": "MN-06",
    "state": "Minnesota",
    "raceType": "house",
    "raceDesc": "Republican Tom Emmer, the House majority whip, seeks reelection in the northern and western Twin Cities exurbs. He faces Democratic college professor Doug Chapin. No Democrat has won the seat since 1998, and Trump won it by 20 points.",
    "polyDem": 0.06,
    "polyRep": 0.94,
    "candidates": {
      "dem": { "name": "Doug Chapin", "party": "D", "incumbent": false },
      "rep": { "name": "Tom Emmer", "party": "R", "incumbent": true }
    },
    "seatHolder": "Tom Emmer",
    "seatParty": "R"
  },
  {
    "id": "2707",
    "name": "MN-07",
    "state": "Minnesota",
    "raceType": "house",
    "raceDesc": "Republican Michelle Fischbach, a former lieutenant governor, seeks reelection in rural western Minnesota, the state's largest district. She unseated longtime Democrat Collin Peterson in 2020. She faces Democrat Erik Osberg, and Trump won the district by 37 points.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Erik Osberg", "party": "D", "incumbent": false },
      "rep": { "name": "Michelle Fischbach", "party": "R", "incumbent": true }
    },
    "seatHolder": "Michelle Fischbach",
    "seatParty": "R"
  },
  {
    "id": "2708",
    "name": "MN-08",
    "state": "Minnesota",
    "raceType": "house",
    "raceDesc": "Republican Pete Stauber, a former hockey player and Duluth police officer, seeks reelection in the Iron Range and Duluth district, which Democrats held for most of the past century until 2018. He faces Democrat Trina Swanson, a former U.S. Citizenship and Immigration Services official. Stauber won by 16 points in 2024.",
    "polyDem": 0.14,
    "polyRep": 0.86,
    "candidates": {
      "dem": { "name": "Trina Swanson", "party": "D", "incumbent": false },
      "rep": { "name": "Pete Stauber", "party": "R", "incumbent": true }
    },
    "seatHolder": "Pete Stauber",
    "seatParty": "R"
  },
  {
    "id": "2801",
    "name": "MS-01",
    "state": "Mississippi",
    "raceType": "house",
    "raceDesc": "Republican Trent Kelly, a retired Army National Guard major general, seeks reelection in northeast Mississippi, including Tupelo, Oxford and the Memphis suburbs of DeSoto County. He faces Democrat Cliff Johnson, director of the MacArthur Justice Center at Ole Miss. Trump won the district by 38 points.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Cliff Johnson", "party": "D", "incumbent": false },
      "rep": { "name": "Trent Kelly", "party": "R", "incumbent": true }
    },
    "seatHolder": "Trent Kelly",
    "seatParty": "R"
  },
  {
    "id": "2802",
    "name": "MS-02",
    "state": "Mississippi",
    "raceType": "house",
    "raceDesc": "Democrat Bennie Thompson, in Congress since 1993 who chaired the January 6 committee, seeks reelection in the Mississippi Delta and most of Jackson. He faces a rematch with Republican Ron Eller. It is Mississippi's only Democratic seat, and Thompson won by 24 points in 2024.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Bennie Thompson", "party": "D", "incumbent": true },
      "rep": { "name": "Ron Eller", "party": "R", "incumbent": false }
    },
    "seatHolder": "Bennie Thompson",
    "seatParty": "D"
  },
  {
    "id": "2803",
    "name": "MS-03",
    "state": "Mississippi",
    "raceType": "house",
    "raceDesc": "Republican Michael Guest, a former district attorney and chair of the House Ethics Committee, seeks reelection in central Mississippi, stretching from the Louisiana to Alabama border. He faces Democratic farmer Michael Chiaradio after running unopposed in 2024. Trump won the district by 30 points.",
    "polyDem": 0,
    "polyRep": 1,
    "candidates": {
      "dem": { "name": "Michael Chiaradio", "party": "D", "incumbent": false },
      "rep": { "name": "Michael Guest", "party": "R", "incumbent": true }
    },
    "seatHolder": "Michael Guest",
    "seatParty": "R"
  },
  {
    "id": "2804",
    "name": "MS-04",
    "state": "Mississippi",
    "raceType": "house",
    "raceDesc": "Republican Mike Ezell, a former Jackson County sheriff, seeks a third term on the Mississippi Gulf Coast, including Gulfport, Biloxi and Hattiesburg. He faces Democratic state representative Jeffrey Hulum. Trump won the district by 43 points.",
    "polyDem": 0.01,
    "polyRep": 0.99,
    "candidates": {
      "dem": { "name": "Jeffrey Hulum", "party": "D", "incumbent": false },
      "rep": { "name": "Mike Ezell", "party": "R", "incumbent": true }
    },
    "seatHolder": "Mike Ezell",
    "seatParty": "R"
  },
  {
    "id": "2901",
    "name": "MO-01",
    "state": "Missouri",
    "raceType": "house",
    "raceDesc": "Democrat Wesley Bell, the former St. Louis County prosecutor who ousted Cori Bush in the 2024 primary, beat her again in their August rematch. He faces Republican Paul Berry in the St. Louis-based district, the most Democratic in Missouri. Bell is a prohibitive favorite.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Wesley Bell", "party": "D", "incumbent": true },
      "rep": { "name": "Paul Berry", "party": "R", "incumbent": false }
    },
    "seatHolder": "Wesley Bell",
    "seatParty": "D"
  },
  {
    "id": "2902",
    "name": "MO-02",
    "state": "Missouri",
    "raceType": "house",
    "raceDesc": "Republican Ann Wagner, a former ambassador to Luxembourg, seeks reelection in St. Louis's southern and western suburbs. She faces Democratic podcast host Fred Wellman. Missouri's Supreme Court restored the pre-2025 map for November, and Wagner has won each race here since 2018 by between four and 12 points.",
    "polyDem": 0.41,
    "polyRep": 0.59,
    "candidates": {
      "dem": { "name": "Frederick Wellman", "party": "D", "incumbent": false },
      "rep": { "name": "Ann Wagner", "party": "R", "incumbent": true }
    },
    "seatHolder": "Ann Wagner",
    "seatParty": "R"
  },
  {
    "id": "2903",
    "name": "MO-03",
    "state": "Missouri",
    "raceType": "house",
    "raceDesc": "Freshman Republican Bob Onder, a physician and former state senator, seeks a second term in the district anchored by St. Charles County. He faces Democrat Bethany Mann for the third straight cycle. Trump won the district by 27 points.",
    "polyDem": 0.01,
    "polyRep": 0.99,
    "candidates": {
      "dem": { "name": "Bethany Mann", "party": "D", "incumbent": false },
      "rep": { "name": "Bob Onder", "party": "R", "incumbent": true }
    },
    "seatHolder": "Bob Onder",
    "seatParty": "R"
  },
  {
    "id": "2904",
    "name": "MO-04",
    "state": "Missouri",
    "raceType": "house",
    "raceDesc": "Republican Mark Alford, a former Kansas City TV news anchor, seeks a third term. Missouri held its primaries under the legislature's new map, which pulled the 4th into Kansas City, but the state Supreme Court restored the old lines for November, so the general election is in rural west-central Missouri. He faces Democratic attorney Jordan Herrera.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Jordan Herrera", "party": "D", "incumbent": false },
      "rep": { "name": "Mark Alford", "party": "R", "incumbent": true }
    },
    "seatHolder": "Mark Alford",
    "seatParty": "R"
  },
  {
    "id": "2905",
    "name": "MO-05",
    "state": "Missouri",
    "raceType": "house",
    "raceDesc": "Democrat Emanuel Cleaver, a former Kansas City mayor and United Methodist pastor, was the target of Missouri's mid-decade redraw, which carved up his Kansas City seat. The state Supreme Court restored the old map for November after the August primaries were held on the new one. That puts Cleaver back in a solidly Democratic district against Republican state senator Rick Brattin.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Emanuel Cleaver", "party": "D", "incumbent": true },
      "rep": { "name": "Rick Brattin", "party": "R", "incumbent": false }
    },
    "seatHolder": "Emanuel Cleaver",
    "seatParty": "D"
  },
  {
    "id": "2906",
    "name": "MO-06",
    "state": "Missouri",
    "raceType": "house",
    "raceDesc": "Sam Graves, chairman of the House Transportation Committee, is retiring after 25 years. Conservative radio host Chris Stigall won the Republican primary and faces Democratic architect Josh Smead in the district spanning northern Missouri. Trump won it by 39 points.",
    "polyDem": 0.01,
    "polyRep": 0.99,
    "candidates": {
      "dem": { "name": "Josh Smead", "party": "D", "incumbent": false },
      "rep": { "name": "Chris Stigall", "party": "R", "incumbent": false }
    },
    "seatHolder": "Sam Graves",
    "seatParty": "R"
  },
  {
    "id": "2907",
    "name": "MO-07",
    "state": "Missouri",
    "raceType": "house",
    "raceDesc": "Republican Eric Burlison, a Freedom Caucus member, seeks a third term in southwest Missouri, which includes Springfield, Joplin and Branson. He faces a rematch with Democrat Missi Hesketh, the former mayor of Forsyth. Trump won the district by 43 points.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Missi Hesketh", "party": "D", "incumbent": false },
      "rep": { "name": "Eric Burlison", "party": "R", "incumbent": true }
    },
    "seatHolder": "Eric Burlison",
    "seatParty": "R"
  },
  {
    "id": "2908",
    "name": "MO-08",
    "state": "Missouri",
    "raceType": "house",
    "raceDesc": "Republican Jason Smith, chairman of the House Ways and Means Committee, seeks reelection in southeast Missouri's Bootheel and Ozarks. He faces Democrat Christopher Reichard. The district is the most rural in Missouri, and Trump won it by 54 points.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Christopher Reichard", "party": "D", "incumbent": false },
      "rep": { "name": "Jason Smith", "party": "R", "incumbent": true }
    },
    "seatHolder": "Jason Smith",
    "seatParty": "R"
  },
  {
    "id": "3001",
    "name": "MT-01",
    "state": "Montana",
    "raceType": "house",
    "raceDesc": "Ryan Zinke, the former interior secretary, is retiring, opening Montana's western district, which includes Missoula, Bozeman and Kalispell. Radio host Aaron Flint beat Secretary of State Christi Jacobsen for the Republican nomination and faces Democratic smokejumper and union leader Sam Forstag. Trump won the district by 12, but Zinke won by only three in 2022, making it one of the most competitive open seats in the country.",
    "polyDem": 0.58,
    "polyRep": 0.42,
    "candidates": {
      "dem": { "name": "Sam Forstag", "party": "D", "incumbent": false },
      "rep": { "name": "Aaron Flint", "party": "R", "incumbent": false }
    },
    "seatHolder": "Ryan Zinke",
    "seatParty": "R"
  },
  {
    "id": "3002",
    "name": "MT-02",
    "state": "Montana",
    "raceType": "house",
    "raceDesc": "Freshman Republican Troy Downing, the former state auditor, seeks a second term in eastern Montana, the largest district by area in the lower 48 states. He faces Democratic attorney Brian Miller. Downing won by 32 points in 2024.",
    "polyDem": 0.01,
    "polyRep": 0.99,
    "candidates": {
      "dem": { "name": "Brian Miller", "party": "D", "incumbent": false },
      "rep": { "name": "Troy Downing", "party": "R", "incumbent": true }
    },
    "seatHolder": "Troy Downing",
    "seatParty": "R"
  },
  {
    "id": "3101",
    "name": "NE-01",
    "state": "Nebraska",
    "raceType": "house",
    "raceDesc": "Republican Mike Flood, a former speaker of the Nebraska Legislature, seeks reelection in the eastern Nebraska 1st, which includes Lincoln. He faces Democrat Chris Backemeyer, a former deputy assistant secretary of state. Trump won the district by 13 points.",
    "polyDem": 0.24,
    "polyRep": 0.76,
    "candidates": {
      "dem": { "name": "Christopher Backemeyer", "party": "D", "incumbent": false },
      "rep": { "name": "Mike Flood", "party": "R", "incumbent": true }
    },
    "seatHolder": "Mike Flood",
    "seatParty": "R"
  },
  {
    "id": "3102",
    "name": "NE-02",
    "state": "Nebraska",
    "raceType": "house",
    "raceDesc": "Don Bacon, one of three House Republicans holding a Harris-won district, is retiring, making the Omaha-based seat a top Democratic target. Republican Omaha city councilor Brinker Harding faces Democrat Denise Powell, who beat state senator John Cavanaugh in the primary. The district's electoral vote went to Harris by about five points and to Biden by six.",
    "polyDem": 0.93,
    "polyRep": 0.07,
    "candidates": {
      "dem": { "name": "Denise Powell", "party": "D", "incumbent": false },
      "rep": { "name": "Brinker Harding", "party": "R", "incumbent": false }
    },
    "seatHolder": "Don Bacon",
    "seatParty": "R"
  },
  {
    "id": "3103",
    "name": "NE-03",
    "state": "Nebraska",
    "raceType": "house",
    "raceDesc": "Republican Adrian Smith seeks reelection in the vast western Nebraska 3rd, which spans 80 counties and two time zones. He faces Democrat Becky Stille. It is one of the most Republican districts in the country; Trump won it by 54 points.",
    "polyDem": 0.01,
    "polyRep": 0.99,
    "candidates": {
      "dem": { "name": "Becky Stille", "party": "D", "incumbent": false },
      "rep": { "name": "Adrian Smith", "party": "R", "incumbent": true }
    },
    "seatHolder": "Adrian Smith",
    "seatParty": "R"
  },
  {
    "id": "3201",
    "name": "NV-01",
    "state": "Nevada",
    "raceType": "house",
    "raceDesc": "Democrat Dina Titus, a former political science professor first elected in 2008, seeks reelection in the district covering central Las Vegas, Henderson and Boulder City. She faces Republican state senator Carrie Buck. Harris won by just two points, but Titus won by seven in 2024.",
    "polyDem": 0.96,
    "polyRep": 0.04,
    "candidates": {
      "dem": { "name": "Dina Titus", "party": "D", "incumbent": true },
      "rep": { "name": "Carrie Buck", "party": "R", "incumbent": false }
    },
    "seatHolder": "Dina Titus",
    "seatParty": "D"
  },
  {
    "id": "3202",
    "name": "NV-02",
    "state": "Nevada",
    "raceType": "house",
    "raceDesc": "Mark Amodei is retiring, opening the northern Nevada seat, which includes Reno, Carson City and Elko. Republican Dave Flippo, a retired Air Force lieutenant colonel, faces Democrat Teresa Benitez-Thompson, a former Nevada Assembly majority leader. Republicans have held the district since its creation in 1983, and Trump won it by 14 points.",
    "polyDem": 0.35,
    "polyRep": 0.65,
    "candidates": {
      "dem": { "name": "Teresa Benitez-Thompson", "party": "D", "incumbent": false },
      "rep": { "name": "Dave Flippo", "party": "R", "incumbent": false }
    },
    "seatHolder": "Mark Amodei",
    "seatParty": "R"
  },
  {
    "id": "3203",
    "name": "NV-03",
    "state": "Nevada",
    "raceType": "house",
    "raceDesc": "Democrat Susie Lee seeks a fifth term in the western and southern Las Vegas suburbs. She faces Republican Marty O'Donnell, the composer behind the Halo video game soundtracks, who lost the 2024 primary. Trump narrowly carried the district in 2024, and Lee has never won here by more than about nine points.",
    "polyDem": 0.94,
    "polyRep": 0.06,
    "candidates": {
      "dem": { "name": "Susie Lee", "party": "D", "incumbent": true },
      "rep": { "name": "Marty O'Donnell", "party": "R", "incumbent": false }
    },
    "seatHolder": "Susie Lee",
    "seatParty": "D"
  },
  {
    "id": "3204",
    "name": "NV-04",
    "state": "Nevada",
    "raceType": "house",
    "raceDesc": "Democrat Steven Horsford, a former state Senate majority leader, seeks reelection in the district covering northern Las Vegas, the Strip and rural central Nevada. He faces Republican business owner Cody Whipple. Harris won by just over two points, but Horsford won by eight in 2024.",
    "polyDem": 0.95,
    "polyRep": 0.05,
    "candidates": {
      "dem": { "name": "Steven Horsford", "party": "D", "incumbent": true },
      "rep": { "name": "Cody Whipple", "party": "R", "incumbent": false }
    },
    "seatHolder": "Steven Horsford",
    "seatParty": "D"
  },
  {
    "id": "3301",
    "name": "NH-01",
    "state": "New Hampshire",
    "raceType": "house",
    "raceDesc": "Chris Pappas is running for Senate, opening the southeastern New Hampshire seat, which includes Manchester and the Seacoast. Democrat Stefany Shaheen, daughter of retiring Senator Jeanne Shaheen, faces Republican auto dealer Anthony DiLorenzo. The district swung from Trump in 2016 to Harris by two points in 2024.",
    "polyDem": 0.95,
    "polyRep": 0.05,
    "candidates": {
      "dem": { "name": "Stefany Shaheen", "party": "D", "incumbent": false },
      "rep": { "name": "Anthony Dilorenzo", "party": "R", "incumbent": false }
    },
    "seatHolder": "Chris Pappas",
    "seatParty": "D"
  },
  {
    "id": "3302",
    "name": "NH-02",
    "state": "New Hampshire",
    "raceType": "house",
    "raceDesc": "Freshman Democrat Maggie Goodlander, a former Justice Department official and Navy reservist, faces a rematch with Republican Lily Tang Williams, whom she beat by six points in 2024. The district covers western and northern New Hampshire, including Nashua and Concord. Harris won it by less than four points.",
    "polyDem": 0.96,
    "polyRep": 0.04,
    "candidates": {
      "dem": { "name": "Maggie Goodlander", "party": "D", "incumbent": true },
      "rep": { "name": "Lily Tang Williams", "party": "R", "incumbent": false }
    },
    "seatHolder": "Maggie Goodlander",
    "seatParty": "D"
  },
  {
    "id": "3401",
    "name": "NJ-01",
    "state": "New Jersey",
    "raceType": "house",
    "raceDesc": "Democrat Donald Norcross, a former electrician and union leader, seeks reelection in the Camden County-based 1st. He faces Republican construction worker Damon Galdo. Norcross won by 18 points in 2024.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Donald Norcross", "party": "D", "incumbent": true },
      "rep": { "name": "Damon Galdo", "party": "R", "incumbent": false }
    },
    "seatHolder": "Donald Norcross",
    "seatParty": "D"
  },
  {
    "id": "3402",
    "name": "NJ-02",
    "state": "New Jersey",
    "raceType": "house",
    "raceDesc": "Republican Jeff Van Drew, who switched parties in 2019 during Trump's first impeachment, seeks reelection in South Jersey, including Atlantic City. He faces Democrat Zack Mullock, the mayor of Cape May. Trump won the district by 13 points.",
    "polyDem": 0.31,
    "polyRep": 0.69,
    "candidates": {
      "dem": { "name": "Zack Mullock", "party": "D", "incumbent": false },
      "rep": { "name": "Jeff Van Drew", "party": "R", "incumbent": true }
    },
    "seatHolder": "Jeff Van Drew",
    "seatParty": "R"
  },
  {
    "id": "3403",
    "name": "NJ-03",
    "state": "New Jersey",
    "raceType": "house",
    "raceDesc": "Freshman Democrat Herb Conaway, a physician and longtime state assemblyman, seeks a second term in the Burlington County-based seat Andy Kim held before his Senate win. He faces Republican Marine veteran Michael McGuire. Conaway won by nine points in 2024.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Herb Conaway", "party": "D", "incumbent": true },
      "rep": { "name": "Michael McGuire", "party": "R", "incumbent": false }
    },
    "seatHolder": "Herbert Conaway",
    "seatParty": "D"
  },
  {
    "id": "3404",
    "name": "NJ-04",
    "state": "New Jersey",
    "raceType": "house",
    "raceDesc": "Republican Chris Smith, in Congress since 1981 and the longest-serving member in New Jersey history, seeks reelection on the upper Jersey Shore. He faces Democrat Rachel Peace. Trump won the district by 31 points.",
    "polyDem": 0.04,
    "polyRep": 0.96,
    "candidates": {
      "dem": { "name": "Rachel Peace", "party": "D", "incumbent": false },
      "rep": { "name": "Christopher Smith", "party": "R", "incumbent": true }
    },
    "seatHolder": "Christopher Smith",
    "seatParty": "R"
  },
  {
    "id": "3405",
    "name": "NJ-05",
    "state": "New Jersey",
    "raceType": "house",
    "raceDesc": "Democrat Josh Gottheimer, co-chair of the bipartisan Problem Solvers Caucus, seeks reelection in the district along New Jersey's northern border. He ran for governor in 2025 but lost the primary to Mikie Sherrill. He faces Republican Sean Kirrane; Trump nearly carried the district, losing by just over a point.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Josh Gottheimer", "party": "D", "incumbent": true },
      "rep": { "name": "Sean Kirrane", "party": "R", "incumbent": false }
    },
    "seatHolder": "Josh Gottheimer",
    "seatParty": "D"
  },
  {
    "id": "3406",
    "name": "NJ-06",
    "state": "New Jersey",
    "raceType": "house",
    "raceDesc": "Democrat Frank Pallone, the top Democrat on the House Energy and Commerce Committee and in Congress since 1988, seeks reelection in the Middlesex and coastal Monmouth district. He faces Republican Hillary Herzig. Harris won by only six points after Biden carried it by 20.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Frank Pallone", "party": "D", "incumbent": true },
      "rep": { "name": "Hillary Herzig", "party": "R", "incumbent": false }
    },
    "seatHolder": "Frank Pallone",
    "seatParty": "D"
  },
  {
    "id": "3407",
    "name": "NJ-07",
    "state": "New Jersey",
    "raceType": "house",
    "raceDesc": "Republican Tom Kean Jr. returned from a 117-day absence from Congress, which he later disclosed was for depression, and is seeking a third term in one of the wealthiest districts in the country. He faces Democrat Rebecca Bennett, a former Navy pilot and healthcare executive. Trump won the district by two points, making it one of the top Democratic targets.",
    "polyDem": 0.95,
    "polyRep": 0.05,
    "candidates": {
      "dem": { "name": "Rebecca Bennett", "party": "D", "incumbent": false },
      "rep": { "name": "Thomas Kean", "party": "R", "incumbent": true }
    },
    "seatHolder": "Thomas Kean",
    "seatParty": "R"
  },
  {
    "id": "3408",
    "name": "NJ-08",
    "state": "New Jersey",
    "raceType": "house",
    "raceDesc": "Democrat Rob Menendez, son of the former senator, seeks a third term in the majority-Hispanic 8th, which includes Hoboken, Union City and parts of Jersey City and Newark. His only opponent is independent Aristotle Eliopoulos. Menendez beat Jersey City school board member Mussab Ali in the primary.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Rob Menendez", "party": "D", "incumbent": true },
      "rep": { "name": "Aristotle Eliopoulos", "party": "I", "incumbent": false }
    },
    "seatHolder": "Rob Menendez",
    "seatParty": "D"
  },
  {
    "id": "3409",
    "name": "NJ-09",
    "state": "New Jersey",
    "raceType": "house",
    "raceDesc": "Freshman Democrat Nellie Pou, the first Latina to represent New Jersey in Congress, seeks a second term in the Paterson-based 9th. She faces Republican Clifton city councilor Rosie Pino. Trump narrowly won the district in 2024 after Biden carried it by 19.",
    "polyDem": 0.97,
    "polyRep": 0.03,
    "candidates": {
      "dem": { "name": "Nellie Pou", "party": "D", "incumbent": true },
      "rep": { "name": "Rosemary Pino", "party": "R", "incumbent": false }
    },
    "seatHolder": "Nellie Pou",
    "seatParty": "D"
  },
  {
    "id": "3410",
    "name": "NJ-10",
    "state": "New Jersey",
    "raceType": "house",
    "raceDesc": "Democrat LaMonica McIver, a former Newark city council president, seeks reelection in the Newark-based 10th. She has been charged by federal prosecutors over a May 2025 confrontation at an ICE detention facility, charges she has called politically motivated. She faces Republican Carmen Bucco in one of the most Democratic districts in the state.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "LaMonica McIver", "party": "D", "incumbent": true },
      "rep": { "name": "Carmen Bucco", "party": "R", "incumbent": false }
    },
    "seatHolder": "LaMonica McIver",
    "seatParty": "D"
  },
  {
    "id": "3411",
    "name": "NJ-11",
    "state": "New Jersey",
    "raceType": "house",
    "raceDesc": "Democrat Analilia Mejia, a progressive organizer, won an April special election to succeed Mikie Sherrill after Sherrill became governor. She faces Republican Joe Hathaway, the Randolph Township councilman she beat in the special, in the Morris County-based district. Harris won it by eight points.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Analilia Mejia", "party": "D", "incumbent": true },
      "rep": { "name": "Joe Hathaway", "party": "R", "incumbent": false }
    },
    "seatHolder": "Analilia Mejia",
    "seatParty": "D"
  },
  {
    "id": "3412",
    "name": "NJ-12",
    "state": "New Jersey",
    "raceType": "house",
    "raceDesc": "Bonnie Watson Coleman is retiring after 12 years. Surgeon Adam Hamawy won a crowded Democratic primary over former 7th District nominee Sue Altman and East Brunswick mayor Brad Cohen. He faces Republican Gregg Mele in the district that includes Trenton and Princeton.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Adam Hamawy", "party": "D", "incumbent": false },
      "rep": { "name": "Gregg Mele", "party": "R", "incumbent": false }
    },
    "seatHolder": "Bonnie Watson Coleman",
    "seatParty": "D"
  },
  {
    "id": "3501",
    "name": "NM-01",
    "state": "New Mexico",
    "raceType": "house",
    "raceDesc": "Democrat Melanie Stansbury, who won a 2021 special election to succeed Deb Haaland, seeks reelection in the Albuquerque-based 1st. She faces Republican pharmacist Didi Okpareke. Stansbury won by 13 points in 2024.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Melanie Stansbury", "party": "D", "incumbent": true },
      "rep": { "name": "Didi Okpareke", "party": "R", "incumbent": false }
    },
    "seatHolder": "Melanie Stansbury",
    "seatParty": "D"
  },
  {
    "id": "3502",
    "name": "NM-02",
    "state": "New Mexico",
    "raceType": "house",
    "raceDesc": "Democrat Gabe Vasquez seeks a third term in southern New Mexico's 2nd, which includes Las Cruces, Carlsbad and Alamogordo. After two straight races against Yvette Herrell, he faces Republican retired police officer Greg Cunningham. Trump narrowly won the district in 2024, but Vasquez won by four points.",
    "polyDem": 0.92,
    "polyRep": 0.08,
    "candidates": {
      "dem": { "name": "Gabe Vasquez", "party": "D", "incumbent": true },
      "rep": { "name": "Greg Cunningham", "party": "R", "incumbent": false }
    },
    "seatHolder": "Gabe Vasquez",
    "seatParty": "D"
  },
  {
    "id": "3503",
    "name": "NM-03",
    "state": "New Mexico",
    "raceType": "house",
    "raceDesc": "Democrat Teresa Leger Fernández seeks a fourth term in northern New Mexico's 3rd, which includes Santa Fe, Farmington and much of the Navajo Nation. She faces Republican state representative Martin Zamora. Harris won the district by five points.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Teresa Leger Fernandez", "party": "D", "incumbent": true },
      "rep": { "name": "Martin Zamora", "party": "R", "incumbent": false }
    },
    "seatHolder": "Teresa Leger Fernandez",
    "seatParty": "D"
  },
  {
    "id": "3601",
    "name": "NY-01",
    "state": "New York",
    "raceType": "house",
    "raceDesc": "Republican Nick LaLota, a Navy veteran, seeks a third term on eastern Long Island, which includes the Hamptons and the North Fork. He faces Democrat Chris Gallant, an air traffic controller. LaLota won by 10 points in 2024 in a district Trump carried by the same margin.",
    "polyDem": 0.2,
    "polyRep": 0.8,
    "candidates": {
      "dem": { "name": "Christopher Gallant", "party": "D", "incumbent": false },
      "rep": { "name": "Nick LaLota", "party": "R", "incumbent": true }
    },
    "seatHolder": "Nick LaLota",
    "seatParty": "R"
  },
  {
    "id": "3602",
    "name": "NY-02",
    "state": "New York",
    "raceType": "house",
    "raceDesc": "Republican Andrew Garbarino seeks reelection on Long Island's South Shore in Suffolk County. He faces Democrat Patrick Halpin, the former Suffolk County executive. Trump won the district by 14 points in 2024, far more than his 2.5-point margin in 2020.",
    "polyDem": 0.12,
    "polyRep": 0.88,
    "candidates": {
      "dem": { "name": "Patrick Halpin", "party": "D", "incumbent": false },
      "rep": { "name": "Andrew Garbarino", "party": "R", "incumbent": true }
    },
    "seatHolder": "Andrew Garbarino",
    "seatParty": "R"
  },
  {
    "id": "3603",
    "name": "NY-03",
    "state": "New York",
    "raceType": "house",
    "raceDesc": "Democrat Tom Suozzi, who reclaimed this North Shore of Nassau County and northeast Queens seat in a 2024 special election after George Santos's expulsion, faces a rematch with former Republican assemblyman Mike LiPetri. Trump carried the district by four points in 2024, but Suozzi won by 3.5 points as one of the House's most centrist Democrats.",
    "polyDem": 0.91,
    "polyRep": 0.09,
    "candidates": {
      "dem": { "name": "Thomas Suozzi", "party": "D", "incumbent": true },
      "rep": { "name": "Mike LiPetri", "party": "R", "incumbent": false }
    },
    "seatHolder": "Thomas Suozzi",
    "seatParty": "D"
  },
  {
    "id": "3604",
    "name": "NY-04",
    "state": "New York",
    "raceType": "house",
    "raceDesc": "Freshman Democrat Laura Gillen flipped the South Shore of Nassau County seat in 2024 in a rematch with Anthony D'Esposito. She now faces Republican Jeanine Driscoll, Hempstead's receiver of taxes. Harris won the district by just over a point, down from Biden's 15.",
    "polyDem": 0.92,
    "polyRep": 0.08,
    "candidates": {
      "dem": { "name": "Laura Gillen", "party": "D", "incumbent": true },
      "rep": { "name": "Jeanine Driscoll", "party": "R", "incumbent": false }
    },
    "seatHolder": "Laura Gillen",
    "seatParty": "D"
  },
  {
    "id": "3605",
    "name": "NY-05",
    "state": "New York",
    "raceType": "house",
    "raceDesc": "Democrat Gregory Meeks, the top Democrat on the House Foreign Affairs Committee and in Congress since 1998, seeks reelection in southeast Queens, which includes Jamaica and the Rockaways. He faces Republican George Marsh. Meeks won with 73% in 2024.",
    "polyDem": 1,
    "polyRep": 0,
    "candidates": {
      "dem": { "name": "Gregory Meeks", "party": "D", "incumbent": true },
      "rep": { "name": "George Marsh", "party": "R", "incumbent": false }
    },
    "seatHolder": "Gregory Meeks",
    "seatParty": "D"
  },
  {
    "id": "3606",
    "name": "NY-06",
    "state": "New York",
    "raceType": "house",
    "raceDesc": "Democrat Grace Meng, the first Asian American elected to Congress from New York, seeks reelection in central and eastern Queens, which includes Flushing and Jackson Heights. She faces Republican Joseph Chou. Harris won the plurality-Asian district by just 6.5 points after Biden carried it by 30.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Grace Meng", "party": "D", "incumbent": true },
      "rep": { "name": "Joseph Chou", "party": "R", "incumbent": false }
    },
    "seatHolder": "Grace Meng",
    "seatParty": "D"
  },
  {
    "id": "3607",
    "name": "NY-07",
    "state": "New York",
    "raceType": "house",
    "raceDesc": "Nydia Velázquez, the first Puerto Rican woman elected to Congress, is retiring after 33 years. Democratic socialist Assemblymember Claire Valdez won the primary over Brooklyn Borough President Antonio Reynoso and City Councilmember Julie Won. She faces Republican Melvin Rivera in the district spanning Williamsburg, Bushwick and Long Island City.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Claire Valdez", "party": "D", "incumbent": false },
      "rep": { "name": "Melvin Rivera", "party": "R", "incumbent": false }
    },
    "seatHolder": "Nydia Velázquez",
    "seatParty": "D"
  },
  {
    "id": "3608",
    "name": "NY-08",
    "state": "New York",
    "raceType": "house",
    "raceDesc": "House Minority Leader Hakeem Jeffries, who would become Speaker if Democrats win the majority, seeks reelection in southern and eastern Brooklyn. He faces Republican data analyst Lewis Mizrahi. Jeffries won with 75% in 2024.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Hakeem Jeffries", "party": "D", "incumbent": true },
      "rep": { "name": "Lewis Mizrahi", "party": "R", "incumbent": false }
    },
    "seatHolder": "Hakeem Jeffries",
    "seatParty": "D"
  },
  {
    "id": "3609",
    "name": "NY-09",
    "state": "New York",
    "raceType": "house",
    "raceDesc": "Democrat Yvette Clarke, first elected in 2006, seeks reelection in the central Brooklyn 9th, which includes Crown Heights, Flatbush and Borough Park. She faces Republican Joel Anabilah-Azumah. Clarke won with 74% in 2024.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Yvette Clarke", "party": "D", "incumbent": true },
      "rep": { "name": "Joel Anabilah-Azumah", "party": "R", "incumbent": false }
    },
    "seatHolder": "Yvette Clarke",
    "seatParty": "D"
  },
  {
    "id": "3610",
    "name": "NY-10",
    "state": "New York",
    "raceType": "house",
    "raceDesc": "Former New York City Comptroller Brad Lander, who ran for mayor in 2025, defeated incumbent Dan Goldman in the June Democratic primary. He faces Republican activist Jennifer Moore in the Lower Manhattan and brownstone Brooklyn district. It is one of the most Democratic districts in the country.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Brad Lander", "party": "D", "incumbent": false },
      "rep": { "name": "Jennifer Moore", "party": "R", "incumbent": false }
    },
    "seatHolder": "Daniel Goldman",
    "seatParty": "D"
  },
  {
    "id": "3611",
    "name": "NY-11",
    "state": "New York",
    "raceType": "house",
    "raceDesc": "Republican Nicole Malliotakis seeks reelection in the Staten Island and southern Brooklyn 11th, New York City's only Republican-held district. State courts struck down the district's lines, but the U.S. Supreme Court stayed that ruling in March, so the current map remains in place. She faces Democrat Michael DeCillis, and Trump won the district by 25 points.",
    "polyDem": 0.07,
    "polyRep": 0.93,
    "candidates": {
      "dem": { "name": "Michael DeCillis", "party": "D", "incumbent": false },
      "rep": { "name": "Nicole Malliotakis", "party": "R", "incumbent": true }
    },
    "seatHolder": "Nicole Malliotakis",
    "seatParty": "R"
  },
  {
    "id": "3612",
    "name": "NY-12",
    "state": "New York",
    "raceType": "house",
    "raceDesc": "Jerry Nadler is retiring after more than three decades in Congress. Assemblymember Micah Lasher, whom Nadler endorsed, won a crowded Democratic primary that included Assemblymember Alex Bores and anti-Trump lawyer George Conway. He faces Republican Caroline Shinkle in the Manhattan district, which covers the Upper East and West Sides and Midtown.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Micah Lasher", "party": "D", "incumbent": false },
      "rep": { "name": "Caroline Shinkle", "party": "R", "incumbent": false }
    },
    "seatHolder": "Jerry Nadler",
    "seatParty": "D"
  },
  {
    "id": "3613",
    "name": "NY-13",
    "state": "New York",
    "raceType": "house",
    "raceDesc": "Darializa Avila Chevalier, a democratic socialist organizer and graduate student, defeated incumbent Adriano Espaillat in a nationally watched Democratic primary. She faces Republican Jomo Williams in the Upper Manhattan and northwest Bronx district, which includes Harlem and Washington Heights. It is one of the most Democratic districts in the country.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Darializa Avila Chevalier", "party": "D", "incumbent": false },
      "rep": { "name": "Jomo Williams", "party": "R", "incumbent": false }
    },
    "seatHolder": "Adriano Espaillat",
    "seatParty": "D"
  },
  {
    "id": "3614",
    "name": "NY-14",
    "state": "New York",
    "raceType": "house",
    "raceDesc": "Democrat Alexandria Ocasio-Cortez, who became a national figure after upsetting Joe Crowley in the 2018 primary, seeks a fifth term in the Bronx and Queens 14th. She faces Republican real estate developer Diamant Hysenaj. Harris's margin here fell to 32 points in 2024, down from Biden's 56.",
    "polyDem": 1,
    "polyRep": 0,
    "candidates": {
      "dem": { "name": "Alexandria Ocasio-Cortez", "party": "D", "incumbent": true },
      "rep": { "name": "Diamant Hysenaj", "party": "R", "incumbent": false }
    },
    "seatHolder": "Alexandria Ocasio-Cortez",
    "seatParty": "D"
  },
  {
    "id": "3615",
    "name": "NY-15",
    "state": "New York",
    "raceType": "house",
    "raceDesc": "Democrat Ritchie Torres, one of the first openly gay Afro-Latino members of Congress, seeks reelection in the West Bronx 15th, the poorest congressional district in the country. He beat former DNC vice chair Michael Blake in the primary and faces Republican Stylo Sapaskis, whom he beat in 2022. Torres has been a prominent pro-Israel voice in his party.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Ritchie Torres", "party": "D", "incumbent": true },
      "rep": { "name": "Stylo Sapaskis", "party": "R", "incumbent": false }
    },
    "seatHolder": "Ritchie Torres",
    "seatParty": "D"
  },
  {
    "id": "3616",
    "name": "NY-16",
    "state": "New York",
    "raceType": "house",
    "raceDesc": "Freshman Democrat George Latimer, the former Westchester County executive who ousted Jamaal Bowman in an expensive 2024 primary, seeks a second term. He faces Republican attorney Joseph Cinquemani in the southern Westchester district, which includes Yonkers, White Plains and New Rochelle. Latimer won with 72% in 2024.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "George Latimer", "party": "D", "incumbent": true },
      "rep": { "name": "Joseph Cinquemani", "party": "R", "incumbent": false }
    },
    "seatHolder": "George Latimer",
    "seatParty": "D"
  },
  {
    "id": "3617",
    "name": "NY-17",
    "state": "New York",
    "raceType": "house",
    "raceDesc": "Republican Mike Lawler, one of three House Republicans in a Harris-won district, passed on a run for governor to seek a third term in the Lower Hudson Valley. He faces Democrat Cait Conley, a former Army officer and CISA senior advisor. Harris won the district by less than a point, and Lawler won by six in 2024.",
    "polyDem": 0.59,
    "polyRep": 0.41,
    "candidates": {
      "dem": { "name": "Cait Conley", "party": "D", "incumbent": false },
      "rep": { "name": "Mike Lawler", "party": "R", "incumbent": true }
    },
    "seatHolder": "Mike Lawler",
    "seatParty": "R"
  },
  {
    "id": "3618",
    "name": "NY-18",
    "state": "New York",
    "raceType": "house",
    "raceDesc": "Democrat Pat Ryan, an Army veteran who won a closely watched 2022 special election, seeks reelection in the mid-Hudson Valley 18th, which includes Newburgh, Kingston and Poughkeepsie. He faces Republican businesswoman Jackie Auringer. Ryan won by 14 points in 2024, a big overperformance in a district Harris won by three.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Patrick Ryan", "party": "D", "incumbent": true },
      "rep": { "name": "Jacqueline Auringer", "party": "R", "incumbent": false }
    },
    "seatHolder": "Patrick Ryan",
    "seatParty": "D"
  },
  {
    "id": "3619",
    "name": "NY-19",
    "state": "New York",
    "raceType": "house",
    "raceDesc": "Freshman Democrat Josh Riley flipped this sprawling upstate seat in 2024 in a rematch with Marc Molinaro. He faces Republican state senator Peter Oberacker in a district that runs from the Hudson Valley across the Catskills to Binghamton and Ithaca. Riley won by two points, and Harris carried the district by about two.",
    "polyDem": 0.97,
    "polyRep": 0.03,
    "candidates": {
      "dem": { "name": "Josh Riley", "party": "D", "incumbent": true },
      "rep": { "name": "Peter Oberacker", "party": "R", "incumbent": false }
    },
    "seatHolder": "Josh Riley",
    "seatParty": "D"
  },
  {
    "id": "3620",
    "name": "NY-20",
    "state": "New York",
    "raceType": "house",
    "raceDesc": "Democrat Paul Tonko, a former state energy authority president, seeks reelection in the Capital Region district, which includes Albany, Schenectady and Saratoga Springs. He faces Republican attorney Ralph Ambrosio. Tonko won by 22 points in 2024.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Paul Tonko", "party": "D", "incumbent": true },
      "rep": { "name": "Ralph Ambrosio", "party": "R", "incumbent": false }
    },
    "seatHolder": "Paul Tonko",
    "seatParty": "D"
  },
  {
    "id": "3621",
    "name": "NY-21",
    "state": "New York",
    "raceType": "house",
    "raceDesc": "Elise Stefanik, whose nomination as UN ambassador was withdrawn in 2025 and who later ended her run for governor, is retiring. Businessman Anthony Constantino, founder of Sticker Mule, is the Republican nominee against Democratic dairy farmer Blake Gendebien in the North Country district. Trump won it by 21 points.",
    "polyDem": 0.3,
    "polyRep": 0.7,
    "candidates": {
      "dem": { "name": "Blake Gendebien", "party": "D", "incumbent": false },
      "rep": { "name": "Anthony Constantino", "party": "R", "incumbent": false }
    },
    "seatHolder": "Elise Stefanik",
    "seatParty": "R"
  },
  {
    "id": "3622",
    "name": "NY-22",
    "state": "New York",
    "raceType": "house",
    "raceDesc": "Freshman Democrat John Mannion, a former teacher and state senator, flipped the Syracuse and Utica-based seat in 2024 after a 2024 redraw made it bluer. He faces Republican Kailee Buller, a former USDA chief of staff. Mannion won by nine points in 2024.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "John Mannion", "party": "D", "incumbent": true },
      "rep": { "name": "Kailee Buller", "party": "R", "incumbent": false }
    },
    "seatHolder": "John Mannion",
    "seatParty": "D"
  },
  {
    "id": "3623",
    "name": "NY-23",
    "state": "New York",
    "raceType": "house",
    "raceDesc": "Republican Nick Langworthy, the former New York Republican Party chairman, seeks a third term in the Southern Tier and Buffalo suburbs. He faces Democratic college professor Aaron Gies. Trump won the district by 21 points.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Aaron Gies", "party": "D", "incumbent": false },
      "rep": { "name": "Nick Langworthy", "party": "R", "incumbent": true }
    },
    "seatHolder": "Nick Langworthy",
    "seatParty": "R"
  },
  {
    "id": "3624",
    "name": "NY-24",
    "state": "New York",
    "raceType": "house",
    "raceDesc": "Republican Claudia Tenney seeks reelection in the district along the Lake Ontario shore and upper Finger Lakes, from Watertown to near Buffalo. She faces Democrat Alissa Ellman. Tenney won with 66% in 2024.",
    "polyDem": 0.04,
    "polyRep": 0.96,
    "candidates": {
      "dem": { "name": "Alissa Ellman", "party": "D", "incumbent": false },
      "rep": { "name": "Claudia Tenney", "party": "R", "incumbent": true }
    },
    "seatHolder": "Claudia Tenney",
    "seatParty": "R"
  },
  {
    "id": "3625",
    "name": "NY-25",
    "state": "New York",
    "raceType": "house",
    "raceDesc": "Democrat Joe Morelle, a former state Assembly majority leader, seeks reelection in the Rochester-based 25th. He faces Republican Monroe County legislator Virginia McIntyre. Morelle won by 22 points in 2024.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Joseph Morelle", "party": "D", "incumbent": true },
      "rep": { "name": "Virginia McIntyre", "party": "R", "incumbent": false }
    },
    "seatHolder": "Joseph Morelle",
    "seatParty": "D"
  },
  {
    "id": "3626",
    "name": "NY-26",
    "state": "New York",
    "raceType": "house",
    "raceDesc": "Democrat Tim Kennedy, who won a 2024 special election after Brian Higgins resigned, seeks a second full term in the Buffalo and Niagara Falls district. He faces Republican Dennis Hannon, a former construction worker. Kennedy won with 65% in 2024.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Timothy Kennedy", "party": "D", "incumbent": true },
      "rep": { "name": "Dennis Hannon", "party": "R", "incumbent": false }
    },
    "seatHolder": "Timothy Kennedy",
    "seatParty": "D"
  },
  {
    "id": "3701",
    "name": "NC-01",
    "state": "North Carolina",
    "raceType": "house",
    "raceDesc": "North Carolina's October 2025 redraw targeted Democrat Don Davis by swapping inland counties for Republican coastal ones like Carteret, Craven and Dare. Trump would have won the new district by 12 points. Davis, an Air Force veteran who beat Laurie Buckhout by less than two points in 2024, faces her again in one of the closest races in the country.",
    "polyDem": 0.88,
    "polyRep": 0.12,
    "candidates": {
      "dem": { "name": "Don Davis", "party": "D", "incumbent": true },
      "rep": { "name": "Laurie Buckhout", "party": "R", "incumbent": false }
    },
    "seatHolder": "Don Davis",
    "seatParty": "D"
  },
  {
    "id": "3702",
    "name": "NC-02",
    "state": "North Carolina",
    "raceType": "house",
    "raceDesc": "Democrat Deborah Ross, a former state representative and ACLU state director, seeks a fourth term in the central Wake County district around Raleigh. She faces Republican professor Gene Douglass. Harris won the district by 34 points.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Deborah Ross", "party": "D", "incumbent": true },
      "rep": { "name": "Eugene Douglass", "party": "R", "incumbent": false }
    },
    "seatHolder": "Deborah Ross",
    "seatParty": "D"
  },
  {
    "id": "3703",
    "name": "NC-03",
    "state": "North Carolina",
    "raceType": "house",
    "raceDesc": "Republican Greg Murphy, a urologist first elected in a 2019 special election, seeks reelection in a district the 2025 redraw shifted inland, taking in Greenville, Goldsboro and Wilson while dropping the Outer Banks. He faces former Democratic state representative Raymond Smith. The trade made the district bluer, but Trump still won it by 14 points.",
    "polyDem": 0.4,
    "polyRep": 0.6,
    "candidates": {
      "dem": { "name": "Raymond Smith", "party": "D", "incumbent": false },
      "rep": { "name": "Greg Murphy", "party": "R", "incumbent": true }
    },
    "seatHolder": "Greg Murphy",
    "seatParty": "R"
  },
  {
    "id": "3704",
    "name": "NC-04",
    "state": "North Carolina",
    "raceType": "house",
    "raceDesc": "Democrat Valerie Foushee, a former state senator, beat Durham County commissioner Nida Allam in a primary rematch. She faces Republican Max Ganorkar. Harris won the district by 46 points.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Valerie Foushee", "party": "D", "incumbent": true },
      "rep": { "name": "Max Ganorkar", "party": "R", "incumbent": false }
    },
    "seatHolder": "Valerie Foushee",
    "seatParty": "D"
  },
  {
    "id": "3705",
    "name": "NC-05",
    "state": "North Carolina",
    "raceType": "house",
    "raceDesc": "Republican Virginia Foxx, a former college president and one of the oldest members of the House, seeks reelection in the northwestern mountains and part of Greensboro. She faces a rematch with retired newspaper reporter Chuck Hubbard. Trump won the district by 18 points.",
    "polyDem": 0.17,
    "polyRep": 0.83,
    "candidates": {
      "dem": { "name": "Chuck Hubbard", "party": "D", "incumbent": false },
      "rep": { "name": "Virginia Foxx", "party": "R", "incumbent": true }
    },
    "seatHolder": "Virginia Foxx",
    "seatParty": "R"
  },
  {
    "id": "3706",
    "name": "NC-06",
    "state": "North Carolina",
    "raceType": "house",
    "raceDesc": "Freshman Republican Addison McDowell seeks a second term in the Piedmont district covering Davidson, Davie and Rowan counties. He faces Democrat Cyril Jefferson, the mayor of High Point. The seat flipped to Republicans in 2024 after a 2023 redraw eliminated Kathy Manning's Democratic-leaning district.",
    "polyDem": 0.14,
    "polyRep": 0.86,
    "candidates": {
      "dem": { "name": "Cyril Jefferson", "party": "D", "incumbent": false },
      "rep": { "name": "Addison McDowell", "party": "R", "incumbent": true }
    },
    "seatHolder": "Addison McDowell",
    "seatParty": "R"
  },
  {
    "id": "3707",
    "name": "NC-07",
    "state": "North Carolina",
    "raceType": "house",
    "raceDesc": "Republican David Rouzer, in office since 2015, seeks reelection in the southeastern district running from Wilmington to Fayetteville. He faces Democratic assistant professor Kim Hardy. Trump won the district by 14 points.",
    "polyDem": 0.25,
    "polyRep": 0.75,
    "candidates": {
      "dem": { "name": "Kimberly Hardy", "party": "D", "incumbent": false },
      "rep": { "name": "David Rouzer", "party": "R", "incumbent": true }
    },
    "seatHolder": "David Rouzer",
    "seatParty": "R"
  },
  {
    "id": "3708",
    "name": "NC-08",
    "state": "North Carolina",
    "raceType": "house",
    "raceDesc": "Republican Mark Harris, whose 2018 win in the old 9th was thrown out over absentee-ballot fraud by a GOP operative, seeks a second term in the southern Piedmont 8th. He faces Democratic federal contractor Colby Watson. Trump won the district by 20 points.",
    "polyDem": 0.06,
    "polyRep": 0.94,
    "candidates": {
      "dem": { "name": "Colby Watson", "party": "D", "incumbent": false },
      "rep": { "name": "Mark Harris", "party": "R", "incumbent": true }
    },
    "seatHolder": "Mark Harris",
    "seatParty": "R"
  },
  {
    "id": "3709",
    "name": "NC-09",
    "state": "North Carolina",
    "raceType": "house",
    "raceDesc": "Republican Richard Hudson, chairman of the National Republican Congressional Committee, seeks reelection in the district covering Alamance, Moore and Randolph counties and much of Fayetteville. He faces Democrat Richard Ojeda, a former West Virginia state senator and 2020 presidential candidate. Republicans have held the district since 1963.",
    "polyDem": 0.33,
    "polyRep": 0.67,
    "candidates": {
      "dem": { "name": "Richard Ojeda", "party": "D", "incumbent": false },
      "rep": { "name": "Richard Hudson", "party": "R", "incumbent": true }
    },
    "seatHolder": "Richard Hudson",
    "seatParty": "R"
  },
  {
    "id": "3710",
    "name": "NC-10",
    "state": "North Carolina",
    "raceType": "house",
    "raceDesc": "Freshman Republican Pat Harrigan, a former Army Green Beret and firearms manufacturer, seeks a second term in the Catawba, Iredell and Winston-Salem area district. He faces Democrat Ashley Bell, a physician associate. Republicans have won the district continuously since 1969.",
    "polyDem": 0.06,
    "polyRep": 0.94,
    "candidates": {
      "dem": { "name": "Ashley Bell", "party": "D", "incumbent": false },
      "rep": { "name": "Pat Harrigan", "party": "R", "incumbent": true }
    },
    "seatHolder": "Pat Harrigan",
    "seatParty": "R"
  },
  {
    "id": "3711",
    "name": "NC-11",
    "state": "North Carolina",
    "raceType": "house",
    "raceDesc": "Republican Chuck Edwards ended his reelection bid in August after the House Ethics Committee recommended his censure, and state representative Jennifer Balkcom was picked as the replacement nominee. She faces Democratic farmer Jamie Ager, grandson of former congressman Jamie Clarke. The western North Carolina district, including Asheville, has moved left since 2016, and Trump won it by less than 10 points in 2024.",
    "polyDem": 0.87,
    "polyRep": 0.13,
    "candidates": {
      "dem": { "name": "Jamie Ager", "party": "D", "incumbent": false },
      "rep": { "name": "Jennifer Balkcom", "party": "R", "incumbent": false }
    },
    "seatHolder": "Chuck Edwards",
    "seatParty": "R"
  },
  {
    "id": "3712",
    "name": "NC-12",
    "state": "North Carolina",
    "raceType": "house",
    "raceDesc": "Democrat Alma Adams, a former art professor known for her signature hats, seeks reelection in the Charlotte-based 12th. She faces Republican financial executive Jack Codiga. Adams won with 74% in 2024.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Alma Adams", "party": "D", "incumbent": true },
      "rep": { "name": "Jack Codiga", "party": "R", "incumbent": false }
    },
    "seatHolder": "Alma Adams",
    "seatParty": "D"
  },
  {
    "id": "3713",
    "name": "NC-13",
    "state": "North Carolina",
    "raceType": "house",
    "raceDesc": "Freshman Republican Brad Knott, a former federal prosecutor, flipped this seat in 2024 after a 2023 redraw made it more Republican. He faces Democrat Paul Barringer in the district that includes Johnston County and parts of Wake. Trump won it by 17 points.",
    "polyDem": 0.33,
    "polyRep": 0.67,
    "candidates": {
      "dem": { "name": "Paul Barringer", "party": "D", "incumbent": false },
      "rep": { "name": "Brad Knott", "party": "R", "incumbent": true }
    },
    "seatHolder": "Brad Knott",
    "seatParty": "R"
  },
  {
    "id": "3714",
    "name": "NC-14",
    "state": "North Carolina",
    "raceType": "house",
    "raceDesc": "Freshman Republican Tim Moore, the former North Carolina House speaker, seeks a second term in the district west of Charlotte, which includes Gastonia and parts of Mecklenburg. He faces Democratic business consultant LaKesha Womack. Moore won by 16 points in 2024 after the 2023 redraw flipped the seat.",
    "polyDem": 0.2,
    "polyRep": 0.8,
    "candidates": {
      "dem": { "name": "Lakesha Womack", "party": "D", "incumbent": false },
      "rep": { "name": "Tim Moore", "party": "R", "incumbent": true }
    },
    "seatHolder": "Tim Moore",
    "seatParty": "R"
  },
  {
    "id": "3801",
    "name": "ND-01",
    "state": "North Dakota",
    "raceType": "house",
    "raceDesc": "Freshman Republican Julie Fedorchak, a former state public service commissioner, faces a rematch with Democratic-NPL teacher Trygve Hammer, whom she beat by 39 points in 2024. North Dakota's at-large seat is the eighth-largest district by area. Democrats last won it with Earl Pomeroy in 2008.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Trygve Hammer", "party": "D", "incumbent": false },
      "rep": { "name": "Julie Fedorchak", "party": "R", "incumbent": true }
    },
    "seatHolder": "Julie Fedorchak",
    "seatParty": "R"
  },
  {
    "id": "3901",
    "name": "OH-01",
    "state": "Ohio",
    "raceType": "house",
    "raceDesc": "Ohio's 2025 redraw added rural Clinton County and more Republican territory to Democrat Greg Landsman's Cincinnati seat, turning it from Democratic-leaning to a narrow Trump district. Landsman, who unseated Steve Chabot in 2022, faces Republican Eric Conroy, an Air Force veteran and former CIA officer. Trump would have won the new district by about three points, making this one of Ohio's marquee races.",
    "polyDem": 0.95,
    "polyRep": 0.05,
    "candidates": {
      "dem": { "name": "Greg Landsman", "party": "D", "incumbent": true },
      "rep": { "name": "Eric Conroy", "party": "R", "incumbent": false }
    },
    "seatHolder": "Greg Landsman",
    "seatParty": "D"
  },
  {
    "id": "3902",
    "name": "OH-02",
    "state": "Ohio",
    "raceType": "house",
    "raceDesc": "Freshman Republican David Taylor seeks a second term in the southern Ohio district, which the redraw shifted east along the Ohio River to take in Athens and Marietta. He faces Democrat Jennifer Mazzuckelli. It is the most Republican district in Ohio, and Trump won it by 43 points.",
    "polyDem": 0.01,
    "polyRep": 0.99,
    "candidates": {
      "dem": { "name": "Jennifer Mazzuckelli", "party": "D", "incumbent": false },
      "rep": { "name": "David Taylor", "party": "R", "incumbent": true }
    },
    "seatHolder": "David Taylor",
    "seatParty": "R"
  },
  {
    "id": "3903",
    "name": "OH-03",
    "state": "Ohio",
    "raceType": "house",
    "raceDesc": "Democrat Joyce Beatty, a former Congressional Black Caucus chair, seeks reelection in the Columbus-based 3rd, the most Democratic district in Ohio. She faces Republican Cleophus Dulaney. Beatty has won every race since 2016 with about 70% of the vote.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Joyce Beatty", "party": "D", "incumbent": true },
      "rep": { "name": "Cleophus Dulaney", "party": "R", "incumbent": false }
    },
    "seatHolder": "Joyce Beatty",
    "seatParty": "D"
  },
  {
    "id": "3904",
    "name": "OH-04",
    "state": "Ohio",
    "raceType": "house",
    "raceDesc": "Republican Jim Jordan, chairman of the House Judiciary Committee and a founding member of the Freedom Caucus, seeks reelection in the west-central Ohio 4th, which the redraw moved toward the Indiana border. He faces Democratic small business owner Joshua Kolasinski. Trump won the new district by 43 points.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Joshua Kolasinski", "party": "D", "incumbent": false },
      "rep": { "name": "Jim Jordan", "party": "R", "incumbent": true }
    },
    "seatHolder": "Jim Jordan",
    "seatParty": "R"
  },
  {
    "id": "3905",
    "name": "OH-05",
    "state": "Ohio",
    "raceType": "house",
    "raceDesc": "Republican Bob Latta, in Congress since 2007, seeks reelection in northwest and north-central Ohio, which the redraw shifted east to include Sandusky County and part of Richland. He faces Democrat Brian Shaver, president of the Fostoria City Council. Trump won the district by 24 points.",
    "polyDem": 0.03,
    "polyRep": 0.97,
    "candidates": {
      "dem": { "name": "Brian Shaver", "party": "D", "incumbent": false },
      "rep": { "name": "Robert Latta", "party": "R", "incumbent": true }
    },
    "seatHolder": "Robert Latta",
    "seatParty": "R"
  },
  {
    "id": "3906",
    "name": "OH-06",
    "state": "Ohio",
    "raceType": "house",
    "raceDesc": "Republican Michael Rulli, who won a 2024 special election to succeed Bill Johnson, seeks reelection in eastern Ohio, which the redraw pulled back from the Ohio River toward Canton and Wooster. He faces Democratic freelance writer Elizabeth Kirtley. Trump won the new district by 35 points.",
    "polyDem": 0.01,
    "polyRep": 0.99,
    "candidates": {
      "dem": { "name": "Elizabeth Kirtley", "party": "D", "incumbent": false },
      "rep": { "name": "Michael Rulli", "party": "R", "incumbent": true }
    },
    "seatHolder": "Michael Rulli",
    "seatParty": "R"
  },
  {
    "id": "3907",
    "name": "OH-07",
    "state": "Ohio",
    "raceType": "house",
    "raceDesc": "Republican Max Miller, a former Trump White House aide, seeks a third term in the district stretching from Cleveland's southwestern suburbs to Medina and Ashland. He faces Democrat Brian Poindexter, an ironworker and Brook Park city councilman. Miller won with just 51% in 2024 in a three-way race, and Democrats see a chance here.",
    "polyDem": 0.88,
    "polyRep": 0.12,
    "candidates": {
      "dem": { "name": "Brian Poindexter", "party": "D", "incumbent": false },
      "rep": { "name": "Max Miller", "party": "R", "incumbent": true }
    },
    "seatHolder": "Max Miller",
    "seatParty": "R"
  },
  {
    "id": "3908",
    "name": "OH-08",
    "state": "Ohio",
    "raceType": "house",
    "raceDesc": "Republican Warren Davidson, an Army Ranger veteran, seeks reelection in the Butler County-based district once held by Speaker John Boehner. He faces Democrat Vanessa Enoch for the fifth straight time. Trump won the redrawn district by 16 points.",
    "polyDem": 0.07,
    "polyRep": 0.93,
    "candidates": {
      "dem": { "name": "Vanessa Enoch", "party": "D", "incumbent": false },
      "rep": { "name": "Warren Davidson", "party": "R", "incumbent": true }
    },
    "seatHolder": "Warren Davidson",
    "seatParty": "R"
  },
  {
    "id": "3909",
    "name": "OH-09",
    "state": "Ohio",
    "raceType": "house",
    "raceDesc": "Democrat Marcy Kaptur, the longest-serving woman in congressional history, has represented Toledo since 1983. Ohio's redraw added rural Putnam, Henry and Paulding counties to her district, making it Trump +11, but she is running again in a rematch with former state representative Derek Merrin, whom she beat by less than a point in 2024. It is one of the most closely watched races in the country.",
    "polyDem": 0.81,
    "polyRep": 0.19,
    "candidates": {
      "dem": { "name": "Marcy Kaptur", "party": "D", "incumbent": true },
      "rep": { "name": "Derek Merrin", "party": "R", "incumbent": false }
    },
    "seatHolder": "Marcy Kaptur",
    "seatParty": "D"
  },
  {
    "id": "3910",
    "name": "OH-10",
    "state": "Ohio",
    "raceType": "house",
    "raceDesc": "Republican Mike Turner, a former Dayton mayor who was removed as chairman of the House Intelligence Committee in 2025, seeks reelection in the Dayton-based 10th. He faces Democratic Air Force veteran Kristina Knickerbocker. Trump won the district by eight points, making it Ohio's least Republican GOP-held seat.",
    "polyDem": 0.3,
    "polyRep": 0.7,
    "candidates": {
      "dem": { "name": "Kristina Knickerbocker", "party": "D", "incumbent": false },
      "rep": { "name": "Mike Turner", "party": "R", "incumbent": true }
    },
    "seatHolder": "Mike Turner",
    "seatParty": "R"
  },
  {
    "id": "3911",
    "name": "OH-11",
    "state": "Ohio",
    "raceType": "house",
    "raceDesc": "Democrat Shontel Brown seeks reelection in the Cleveland-based 11th, which she won in a 2021 special election after Marcia Fudge became HUD secretary. She faces Republican retired actuary Mike Kirchner. Brown won with 78% in 2024.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Shontel Brown", "party": "D", "incumbent": true },
      "rep": { "name": "Mike Kirchner", "party": "R", "incumbent": false }
    },
    "seatHolder": "Shontel Brown",
    "seatParty": "D"
  },
  {
    "id": "3912",
    "name": "OH-12",
    "state": "Ohio",
    "raceType": "house",
    "raceDesc": "Republican Troy Balderson, who won a nail-biter special election in 2018, seeks reelection in central Ohio east of Columbus, including Newark and Zanesville. He faces a rematch with Democrat Jerrad Christian. Trump won the redrawn district by 30 points.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Jerrad Christian", "party": "D", "incumbent": false },
      "rep": { "name": "Troy Balderson", "party": "R", "incumbent": true }
    },
    "seatHolder": "Troy Balderson",
    "seatParty": "R"
  },
  {
    "id": "3913",
    "name": "OH-13",
    "state": "Ohio",
    "raceType": "house",
    "raceDesc": "Democrat Emilia Sykes, a former state House minority leader, seeks a third term in the Akron-Canton district after winning by just over two points in 2024. The redraw made the seat slightly bluer by adding Kent and part of Portage County. She faces Republican radio host Carey Coleman.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Emilia Sykes", "party": "D", "incumbent": true },
      "rep": { "name": "Carey Coleman", "party": "R", "incumbent": false }
    },
    "seatHolder": "Emilia Sykes",
    "seatParty": "D"
  },
  {
    "id": "3914",
    "name": "OH-14",
    "state": "Ohio",
    "raceType": "house",
    "raceDesc": "Republican David Joyce, a former Geauga County prosecutor and senior appropriator, seeks reelection in northeast Ohio, which the redraw extended south into Youngstown. He faces Democrat Maria Jukic, a former Euclid city councilmember. Trump won the district by 20 points.",
    "polyDem": 0.03,
    "polyRep": 0.97,
    "candidates": {
      "dem": { "name": "Maria Jukic", "party": "D", "incumbent": false },
      "rep": { "name": "David Joyce", "party": "R", "incumbent": true }
    },
    "seatHolder": "David Joyce",
    "seatParty": "R"
  },
  {
    "id": "3915",
    "name": "OH-15",
    "state": "Ohio",
    "raceType": "house",
    "raceDesc": "Republican Mike Carey, a former coal lobbyist who won a 2021 special election, seeks reelection in the southwestern Columbus suburbs and surrounding rural counties. He faces Democratic educator Don Leonard. Trump won the redrawn district by 10 points.",
    "polyDem": 0.38,
    "polyRep": 0.62,
    "candidates": {
      "dem": { "name": "Don Leonard", "party": "D", "incumbent": false },
      "rep": { "name": "Mike Carey", "party": "R", "incumbent": true }
    },
    "seatHolder": "Mike Carey",
    "seatParty": "R"
  },
  {
    "id": "4001",
    "name": "OK-01",
    "state": "Oklahoma",
    "raceType": "house",
    "raceDesc": "Kevin Hern is running for Senate, opening the Tulsa-based 1st. Republican state representative Mark Tedford faces Democrat John Croisant, a Tulsa school board member. Trump won the district by 22 points.",
    "polyDem": 0.06,
    "polyRep": 0.94,
    "candidates": {
      "dem": { "name": "John Croisant", "party": "D", "incumbent": false },
      "rep": { "name": "Mark Tedford", "party": "R", "incumbent": false }
    },
    "seatHolder": "Kevin Hern",
    "seatParty": "R"
  },
  {
    "id": "4002",
    "name": "OK-02",
    "state": "Oklahoma",
    "raceType": "house",
    "raceDesc": "Republican Josh Brecheen, a Freedom Caucus member, seeks a third term in eastern Oklahoma, which includes Green Country and Little Dixie. He faces a rematch with Democrat Brandon Wade, whom he beat by 53 points in 2024. It is the most Republican district in Oklahoma, but it was held by Democrats as recently as 2012.",
    "polyDem": 0.01,
    "polyRep": 0.99,
    "candidates": {
      "dem": { "name": "Brandon Wade", "party": "D", "incumbent": false },
      "rep": { "name": "Josh Brecheen", "party": "R", "incumbent": true }
    },
    "seatHolder": "Josh Brecheen",
    "seatParty": "R"
  },
  {
    "id": "4003",
    "name": "OK-03",
    "state": "Oklahoma",
    "raceType": "house",
    "raceDesc": "Republican Frank Lucas, the longest-serving member of Oklahoma's delegation and a former Agriculture Committee chairman, seeks reelection in western Oklahoma and the Panhandle. He faces Democrat Suzie Byrd, a reporter for the Enid News & Eagle. Lucas ran unopposed in 2024.",
    "polyDem": 0.01,
    "polyRep": 0.99,
    "candidates": {
      "dem": { "name": "Suzie Byrd", "party": "D", "incumbent": false },
      "rep": { "name": "Frank Lucas", "party": "R", "incumbent": true }
    },
    "seatHolder": "Frank Lucas",
    "seatParty": "R"
  },
  {
    "id": "4004",
    "name": "OK-04",
    "state": "Oklahoma",
    "raceType": "house",
    "raceDesc": "Republican Tom Cole, chairman of the House Appropriations Committee and a citizen of the Chickasaw Nation, seeks reelection in southern Oklahoma, including Norman and Lawton. He faces Democrat Mitchell Jacob. Cole has held the seat since 2003.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Mitchell Jacob", "party": "D", "incumbent": false },
      "rep": { "name": "Tom Cole", "party": "R", "incumbent": true }
    },
    "seatHolder": "Tom Cole",
    "seatParty": "R"
  },
  {
    "id": "4005",
    "name": "OK-05",
    "state": "Oklahoma",
    "raceType": "house",
    "raceDesc": "Republican Stephanie Bice, who considered a Senate run before choosing reelection, seeks a fourth term in the Oklahoma City-based 5th. She faces Democrat Jena Nelson, the 2020 Oklahoma Teacher of the Year. Democrat Kendra Horn flipped the seat in 2018, but Bice won by 21 points in 2024.",
    "polyDem": 0.17,
    "polyRep": 0.83,
    "candidates": {
      "dem": { "name": "Jena Nelson", "party": "D", "incumbent": false },
      "rep": { "name": "Stephanie Bice", "party": "R", "incumbent": true }
    },
    "seatHolder": "Stephanie Bice",
    "seatParty": "R"
  },
  {
    "id": "4101",
    "name": "OR-01",
    "state": "Oregon",
    "raceType": "house",
    "raceDesc": "Democrat Suzanne Bonamici, a former consumer protection attorney first elected in 2012, seeks reelection in Portland's western suburbs, including Beaverton and Hillsboro. She faces Republican veterinarian Barbara Kahl. Bonamici won with 69% in 2024.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Suzanne Bonamici", "party": "D", "incumbent": true },
      "rep": { "name": "Barbara Kahl", "party": "R", "incumbent": false }
    },
    "seatHolder": "Suzanne Bonamici",
    "seatParty": "D"
  },
  {
    "id": "4102",
    "name": "OR-02",
    "state": "Oregon",
    "raceType": "house",
    "raceDesc": "Republican Cliff Bentz, a former state senator, seeks reelection in the vast eastern and southern Oregon 2nd, the fifth-largest district in the country. He faces former Democratic state representative Chris Beck. It is Oregon's only safely Republican seat; Trump won it by 28 points.",
    "polyDem": 0.03,
    "polyRep": 0.97,
    "candidates": {
      "dem": { "name": "Chris Beck", "party": "D", "incumbent": false },
      "rep": { "name": "Cliff Bentz", "party": "R", "incumbent": true }
    },
    "seatHolder": "Cliff Bentz",
    "seatParty": "R"
  },
  {
    "id": "4103",
    "name": "OR-03",
    "state": "Oregon",
    "raceType": "house",
    "raceDesc": "Freshman Democrat Maxine Dexter, a pulmonologist and former state representative, seeks a second term in the eastern Portland and Gresham district that Earl Blumenauer held for nearly three decades. She faces Republican heavy equipment operator Loran Ayles. It is the most Democratic district in Oregon.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Maxine Dexter", "party": "D", "incumbent": true },
      "rep": { "name": "Loran Ayles", "party": "R", "incumbent": false }
    },
    "seatHolder": "Maxine Dexter",
    "seatParty": "D"
  },
  {
    "id": "4104",
    "name": "OR-04",
    "state": "Oregon",
    "raceType": "house",
    "raceDesc": "Democrat Val Hoyle, a former state labor commissioner, seeks a third term in the southern Willamette Valley and coast district, which includes Eugene and Corvallis. She faces a rematch with Republican attorney Monique DeSpain, whom she beat by eight points in 2024. Harris won the district by 12 points.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Val Hoyle", "party": "D", "incumbent": true },
      "rep": { "name": "Monique Despain", "party": "R", "incumbent": false }
    },
    "seatHolder": "Val Hoyle",
    "seatParty": "D"
  },
  {
    "id": "4105",
    "name": "OR-05",
    "state": "Oregon",
    "raceType": "house",
    "raceDesc": "Freshman Democrat Janelle Bynum flipped this seat in 2024, defeating Lori Chavez-DeRemer, who is now Trump's labor secretary. She faces Republican Deschutes County commissioner Patti Adair in the district stretching from Portland's southeastern suburbs to Bend. Harris won by nine points, and Bynum won by less than three.",
    "polyDem": 0.97,
    "polyRep": 0.03,
    "candidates": {
      "dem": { "name": "Janelle Bynum", "party": "D", "incumbent": true },
      "rep": { "name": "Patti Adair", "party": "R", "incumbent": false }
    },
    "seatHolder": "Janelle Bynum",
    "seatParty": "D"
  },
  {
    "id": "4106",
    "name": "OR-06",
    "state": "Oregon",
    "raceType": "house",
    "raceDesc": "Democrat Andrea Salinas seeks a third term in the district covering Salem and the southwest Portland suburbs, created after the 2020 census. She faces Republican David Russ, the former mayor of Dundee. Salinas won by seven points in 2024.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Andrea Salinas", "party": "D", "incumbent": true },
      "rep": { "name": "David Russ", "party": "R", "incumbent": false }
    },
    "seatHolder": "Andrea Salinas",
    "seatParty": "D"
  },
  {
    "id": "4201",
    "name": "PA-01",
    "state": "Pennsylvania",
    "raceType": "house",
    "raceDesc": "Republican Brian Fitzpatrick, a former FBI agent and one of the most bipartisan members of the House, seeks a sixth term in Bucks County. He voted against the One Big Beautiful Bill Act but drew no primary challenger. He faces Bob Harvie, chair of the Bucks County Commission, in a district Harris won by 0.3 points and Fitzpatrick won by 13.",
    "polyDem": 0.65,
    "polyRep": 0.35,
    "candidates": {
      "dem": { "name": "Robert Harvie", "party": "D", "incumbent": false },
      "rep": { "name": "Brian Fitzpatrick", "party": "R", "incumbent": true }
    },
    "seatHolder": "Brian Fitzpatrick",
    "seatParty": "R"
  },
  {
    "id": "4202",
    "name": "PA-02",
    "state": "Pennsylvania",
    "raceType": "house",
    "raceDesc": "Democrat Brendan Boyle, the top Democrat on the House Budget Committee, seeks reelection in the Northeast Philadelphia and Center City district. He faces Republican entrepreneur Jessica Arriaga. Boyle won with 71% in 2024.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Brendan Boyle", "party": "D", "incumbent": true },
      "rep": { "name": "Jessica Arriaga", "party": "R", "incumbent": false }
    },
    "seatHolder": "Brendan Boyle",
    "seatParty": "D"
  },
  {
    "id": "4203",
    "name": "PA-03",
    "state": "Pennsylvania",
    "raceType": "house",
    "raceDesc": "Dwight Evans is retiring, and state representative Chris Rabb won a crowded Democratic primary over state senator Sharif Street and physician Ala Stanford. His only opponent is independent Dennis Mahoney. The West and North Philadelphia district is the most Democratic in Pennsylvania.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Chris Rabb", "party": "D", "incumbent": false },
      "rep": { "name": "Dennis Mahoney", "party": "I", "incumbent": false }
    },
    "seatHolder": "Dwight Evans",
    "seatParty": "D"
  },
  {
    "id": "4204",
    "name": "PA-04",
    "state": "Pennsylvania",
    "raceType": "house",
    "raceDesc": "Democrat Madeleine Dean, a former English professor who served as an impeachment manager in 2021, seeks reelection in the Montgomery County-based 4th. She faces Republican gemologist Aurora Stuski. Harris won the district by 16 points.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Madeleine Dean", "party": "D", "incumbent": true },
      "rep": { "name": "Aurora Stuski", "party": "R", "incumbent": false }
    },
    "seatHolder": "Madeleine Dean",
    "seatParty": "D"
  },
  {
    "id": "4205",
    "name": "PA-05",
    "state": "Pennsylvania",
    "raceType": "house",
    "raceDesc": "Democrat Mary Gay Scanlon, a former pro bono attorney, seeks reelection in the Delaware County-based 5th. She faces Republican Nicholas Manganaro, a retired financial professional. Scanlon has won each race with about 65% of the vote.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Mary Gay Scanlon", "party": "D", "incumbent": true },
      "rep": { "name": "Nicholas Manganaro", "party": "R", "incumbent": false }
    },
    "seatHolder": "Mary Gay Scanlon",
    "seatParty": "D"
  },
  {
    "id": "4206",
    "name": "PA-06",
    "state": "Pennsylvania",
    "raceType": "house",
    "raceDesc": "Democrat Chrissy Houlahan, an Air Force veteran and Stanford-trained engineer, seeks reelection in the Chester County and Reading district. She faces Republican business consultant Marty Young. Houlahan won by 12 points in 2024.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Chrissy Houlahan", "party": "D", "incumbent": true },
      "rep": { "name": "Martin Young", "party": "R", "incumbent": false }
    },
    "seatHolder": "Chrissy Houlahan",
    "seatParty": "D"
  },
  {
    "id": "4207",
    "name": "PA-07",
    "state": "Pennsylvania",
    "raceType": "house",
    "raceDesc": "Freshman Republican Ryan Mackenzie flipped the Lehigh Valley seat by one point in 2024, unseating Susan Wild. He faces Democrat Bob Brooks, president of the Pennsylvania Professional Firefighters Association, who won a crowded primary. Trump won the district by three points, making it a top-tier toss-up.",
    "polyDem": 0.88,
    "polyRep": 0.12,
    "candidates": {
      "dem": { "name": "Bob Brooks", "party": "D", "incumbent": false },
      "rep": { "name": "Ryan Mackenzie", "party": "R", "incumbent": true }
    },
    "seatHolder": "Ryan Mackenzie",
    "seatParty": "R"
  },
  {
    "id": "4208",
    "name": "PA-08",
    "state": "Pennsylvania",
    "raceType": "house",
    "raceDesc": "Freshman Republican Rob Bresnahan flipped this Scranton and Wilkes-Barre seat in 2024 by beating Matt Cartwright, then faced criticism over stock trading while in office. He faces Scranton mayor Paige Cognetti, a strong Democratic recruit. Trump won the district by nine points.",
    "polyDem": 0.88,
    "polyRep": 0.12,
    "candidates": {
      "dem": { "name": "Paige Cognetti", "party": "D", "incumbent": false },
      "rep": { "name": "Rob Bresnahan", "party": "R", "incumbent": true }
    },
    "seatHolder": "Rob Bresnahan",
    "seatParty": "R"
  },
  {
    "id": "4209",
    "name": "PA-09",
    "state": "Pennsylvania",
    "raceType": "house",
    "raceDesc": "Republican Dan Meuser, a former state revenue secretary, seeks reelection in the coal-region district in east-central Pennsylvania. He faces Democrat Rachel Wallace, a former OMB chief of staff. Trump won the district by 38 points.",
    "polyDem": 0.06,
    "polyRep": 0.94,
    "candidates": {
      "dem": { "name": "Rachel Wallace", "party": "D", "incumbent": false },
      "rep": { "name": "Dan Meuser", "party": "R", "incumbent": true }
    },
    "seatHolder": "Dan Meuser",
    "seatParty": "R"
  },
  {
    "id": "4210",
    "name": "PA-10",
    "state": "Pennsylvania",
    "raceType": "house",
    "raceDesc": "Republican Scott Perry, a former Freedom Caucus chairman, faces a rematch with Democrat Janelle Stelson, the former WGAL news anchor who came within 1.3 points in 2024. The Harrisburg and York district voted for Trump by five points. It's one of Democrats' best pickup opportunities.",
    "polyDem": 0.82,
    "polyRep": 0.18,
    "candidates": {
      "dem": { "name": "Janelle Stelson", "party": "D", "incumbent": false },
      "rep": { "name": "Scott Perry", "party": "R", "incumbent": true }
    },
    "seatHolder": "Scott Perry",
    "seatParty": "R"
  },
  {
    "id": "4211",
    "name": "PA-11",
    "state": "Pennsylvania",
    "raceType": "house",
    "raceDesc": "Republican Lloyd Smucker seeks reelection in Pennsylvania Dutch Country, including all of Lancaster County and southern York County. He faces Democratic nurse Nancy Mannion. Smucker won by 26 points in 2024.",
    "polyDem": 0.03,
    "polyRep": 0.97,
    "candidates": {
      "dem": { "name": "Nancy Mannion", "party": "D", "incumbent": false },
      "rep": { "name": "Lloyd Smucker", "party": "R", "incumbent": true }
    },
    "seatHolder": "Lloyd Smucker",
    "seatParty": "R"
  },
  {
    "id": "4212",
    "name": "PA-12",
    "state": "Pennsylvania",
    "raceType": "house",
    "raceDesc": "Democrat Summer Lee, a progressive and the first Black woman elected to Congress from Pennsylvania, seeks a third term in the Pittsburgh-based 12th. She faces a rematch with Republican manufacturing executive James Hayes. Lee won by 13 points in 2024.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Summer Lee", "party": "D", "incumbent": true },
      "rep": { "name": "James Hayes", "party": "R", "incumbent": false }
    },
    "seatHolder": "Summer Lee",
    "seatParty": "D"
  },
  {
    "id": "4213",
    "name": "PA-13",
    "state": "Pennsylvania",
    "raceType": "house",
    "raceDesc": "Republican John Joyce, a dermatologist, seeks reelection in rural south-central Pennsylvania, including Altoona, Johnstown and Gettysburg. He faces a rematch with Democrat Beth Farnham. Trump won the district by 46 points, the widest margin in the state.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Beth Farnham", "party": "D", "incumbent": false },
      "rep": { "name": "John Joyce", "party": "R", "incumbent": true }
    },
    "seatHolder": "John Joyce",
    "seatParty": "R"
  },
  {
    "id": "4214",
    "name": "PA-14",
    "state": "Pennsylvania",
    "raceType": "house",
    "raceDesc": "Republican Guy Reschenthaler, a Navy veteran and former district judge, seeks reelection in southwestern Pennsylvania, including Washington, Greene and Fayette counties. He faces Democrat Alan Bradstock, a retired FBI agent. Trump won the district by 34 points.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Alan Bradstock", "party": "D", "incumbent": false },
      "rep": { "name": "Guy Reschenthaler", "party": "R", "incumbent": true }
    },
    "seatHolder": "Guy Reschenthaler",
    "seatParty": "R"
  },
  {
    "id": "4215",
    "name": "PA-15",
    "state": "Pennsylvania",
    "raceType": "house",
    "raceDesc": "Republican Glenn \"GT\" Thompson, chairman of the House Agriculture Committee, seeks reelection in the vast north-central district that includes State College. He faces Democrat Ray Bilger, a former intelligence officer. Trump won the district by 38 points.",
    "polyDem": 0.01,
    "polyRep": 0.99,
    "candidates": {
      "dem": { "name": "Raymond Bilger", "party": "D", "incumbent": false },
      "rep": { "name": "Glenn Thompson", "party": "R", "incumbent": true }
    },
    "seatHolder": "Glenn Thompson",
    "seatParty": "R"
  },
  {
    "id": "4216",
    "name": "PA-16",
    "state": "Pennsylvania",
    "raceType": "house",
    "raceDesc": "Republican Mike Kelly, a former car dealer, seeks reelection in northwestern Pennsylvania, including Erie and Butler, where Trump survived an assassination attempt in 2024. He faces Democratic engineer Justin Wagner. Trump won the district by 23 points.",
    "polyDem": 0.06,
    "polyRep": 0.94,
    "candidates": {
      "dem": { "name": "Justin Wagner", "party": "D", "incumbent": false },
      "rep": { "name": "Mike Kelly", "party": "R", "incumbent": true }
    },
    "seatHolder": "Mike Kelly",
    "seatParty": "R"
  },
  {
    "id": "4217",
    "name": "PA-17",
    "state": "Pennsylvania",
    "raceType": "house",
    "raceDesc": "Democrat Chris Deluzio, a Navy veteran, seeks a third term in Pittsburgh's northern and western suburbs and Beaver County. He faces Republican Beaver County Sheriff Tony Guy. Harris won the district by six points, and Deluzio won by eight in 2024.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Chris Deluzio", "party": "D", "incumbent": true },
      "rep": { "name": "Tony Guy", "party": "R", "incumbent": false }
    },
    "seatHolder": "Chris Deluzio",
    "seatParty": "D"
  },
  {
    "id": "4401",
    "name": "RI-01",
    "state": "Rhode Island",
    "raceType": "house",
    "raceDesc": "Democrat Gabe Amo, the son of Ghanaian and Liberian immigrants and Rhode Island's first Black member of Congress, seeks reelection in the eastern Rhode Island 1st. He faces Republican entrepreneur Kellie Keenan. It is the least populous district in the country.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Gabe Amo", "party": "D", "incumbent": true },
      "rep": { "name": "Kellie Keenan", "party": "R", "incumbent": false }
    },
    "seatHolder": "Gabe Amo",
    "seatParty": "D"
  },
  {
    "id": "4402",
    "name": "RI-02",
    "state": "Rhode Island",
    "raceType": "house",
    "raceDesc": "Democrat Seth Magaziner, a former state treasurer, seeks a third term in western Rhode Island, including Cranston and Warwick. He faces Republican businessman Victor Mellor. Magaziner won by four points in 2022 but by 17 in 2024.",
    "polyDem": 0.97,
    "polyRep": 0.03,
    "candidates": {
      "dem": { "name": "Seth Magaziner", "party": "D", "incumbent": true },
      "rep": { "name": "Victor Mellor", "party": "R", "incumbent": false }
    },
    "seatHolder": "Seth Magaziner",
    "seatParty": "D"
  },
  {
    "id": "4501",
    "name": "SC-01",
    "state": "South Carolina",
    "raceType": "house",
    "raceDesc": "Nancy Mace left this seat for an unsuccessful run for governor. Charleston County councilor Jenny Costa Honeycutt won the Republican nomination and faces Democrat Nancy Lacore, a retired vice admiral who led the Navy Reserve. Democrat Joe Cunningham flipped the coastal district in 2018, and Democrats hope Lacore's military profile can make it competitive again.",
    "polyDem": 0.47,
    "polyRep": 0.53,
    "candidates": {
      "dem": { "name": "Nancy Lacore", "party": "D", "incumbent": false },
      "rep": { "name": "Jenny Costa Honeycutt", "party": "R", "incumbent": false }
    },
    "seatHolder": "Nancy Mace",
    "seatParty": "R"
  },
  {
    "id": "4502",
    "name": "SC-02",
    "state": "South Carolina",
    "raceType": "house",
    "raceDesc": "Republican Joe Wilson, first elected in 2001 and famous for shouting \"You lie!\" at President Obama in 2009, seeks reelection in the district from Columbia to North Augusta. He faces Democrat Zyon Khalifa, an attorney and Air Force veteran. Trump won the district by 14 points.",
    "polyDem": 0.1,
    "polyRep": 0.9,
    "candidates": {
      "dem": { "name": "Zyon Khalifa", "party": "D", "incumbent": false },
      "rep": { "name": "Joe Wilson", "party": "R", "incumbent": true }
    },
    "seatHolder": "Joe Wilson",
    "seatParty": "R"
  },
  {
    "id": "4503",
    "name": "SC-03",
    "state": "South Carolina",
    "raceType": "house",
    "raceDesc": "Freshman Republican Sheri Biggs, a nurse and Air National Guard veteran, seeks a second term in the northwestern Piedmont, including Anderson and Greenwood. She faces Democratic social worker Eunice Lehmacher. Trump won the district by 44 points.",
    "polyDem": 0.01,
    "polyRep": 0.99,
    "candidates": {
      "dem": { "name": "Eunice Lehmacher", "party": "D", "incumbent": false },
      "rep": { "name": "Sheri Biggs", "party": "R", "incumbent": true }
    },
    "seatHolder": "Sheri Biggs",
    "seatParty": "R"
  },
  {
    "id": "4504",
    "name": "SC-04",
    "state": "South Carolina",
    "raceType": "house",
    "raceDesc": "Republican William Timmons, who narrowly survived a Freedom Caucus-backed primary challenge in 2024, seeks reelection in the Greenville and Spartanburg district. He faces Democratic organizer Courtney McClain. Trump won the district by 24 points.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Courtney McClain", "party": "D", "incumbent": false },
      "rep": { "name": "William Timmons", "party": "R", "incumbent": true }
    },
    "seatHolder": "William Timmons",
    "seatParty": "R"
  },
  {
    "id": "4505",
    "name": "SC-05",
    "state": "South Carolina",
    "raceType": "house",
    "raceDesc": "Ralph Norman left this seat for an unsuccessful run for governor and then lost the Senate special primary runoff to Darline Graham. State senator Wes Climer won the Republican nomination and faces Democratic branding consultant Mallory Dittmer. Trump won the Rock Hill-based district by 23 points.",
    "polyDem": 0.06,
    "polyRep": 0.94,
    "candidates": {
      "dem": { "name": "Mallory Dittmer", "party": "D", "incumbent": false },
      "rep": { "name": "Wes Climer", "party": "R", "incumbent": false }
    },
    "seatHolder": "Ralph Norman",
    "seatParty": "R"
  },
  {
    "id": "4506",
    "name": "SC-06",
    "state": "South Carolina",
    "raceType": "house",
    "raceDesc": "Democrat Jim Clyburn, the former House majority whip whose 2020 endorsement is credited with reviving Joe Biden's presidential campaign, seeks an 18th term. He faces Republican John Peterson in the district running from Columbia to North Charleston. It is South Carolina's only Democratic seat.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "James Clyburn", "party": "D", "incumbent": true },
      "rep": { "name": "John Peterson", "party": "R", "incumbent": false }
    },
    "seatHolder": "James Clyburn",
    "seatParty": "D"
  },
  {
    "id": "4507",
    "name": "SC-07",
    "state": "South Carolina",
    "raceType": "house",
    "raceDesc": "Republican Russell Fry, who ousted Tom Rice in a 2022 primary after Rice voted to impeach Trump, seeks a third term in the Myrtle Beach and Florence district. He faces Democratic retiree John Vincent. Trump won the district by 27 points.",
    "polyDem": 0.03,
    "polyRep": 0.97,
    "candidates": {
      "dem": { "name": "John Vincent", "party": "D", "incumbent": false },
      "rep": { "name": "Russell Fry", "party": "R", "incumbent": true }
    },
    "seatHolder": "Russell Fry",
    "seatParty": "R"
  },
  {
    "id": "4601",
    "name": "SD-01",
    "state": "South Dakota",
    "raceType": "house",
    "raceDesc": "Dusty Johnson ran for governor and lost the primary, opening South Dakota's at-large seat. Attorney General Marty Jackley is the Republican nominee against Democrat Nikki Gronli, a former USDA Rural Development state director. Republicans have not lost a House race in South Dakota since 2008, when Stephanie Herseth Sandlin won her last term.",
    "polyDem": 0.01,
    "polyRep": 0.99,
    "candidates": {
      "dem": { "name": "Nicole Gronli", "party": "D", "incumbent": false },
      "rep": { "name": "Marty Jackley", "party": "R", "incumbent": false }
    },
    "seatHolder": "Dusty Johnson",
    "seatParty": "R"
  },
  {
    "id": "4701",
    "name": "TN-01",
    "state": "Tennessee",
    "raceType": "house",
    "raceDesc": "Republican Diana Harshbarger, a pharmacist, seeks reelection in northeast Tennessee's Tri-Cities district, one of the most Republican in the country. She faces Democrat Kristi Burke, an artist and YouTuber. Trump won the district by 58 points.",
    "polyDem": 0.01,
    "polyRep": 0.99,
    "candidates": {
      "dem": { "name": "Kristi Burke", "party": "D", "incumbent": false },
      "rep": { "name": "Diana Harshbarger", "party": "R", "incumbent": true }
    },
    "seatHolder": "Diana Harshbarger",
    "seatParty": "R"
  },
  {
    "id": "4702",
    "name": "TN-02",
    "state": "Tennessee",
    "raceType": "house",
    "raceDesc": "Republican Tim Burchett, a former Knox County mayor known for his outspoken libertarian streak, seeks reelection in the Knoxville-based 2nd. He faces Democratic organizer Michaela Barnett. Republicans have held the Knoxville seat continuously since 1867.",
    "polyDem": 0.01,
    "polyRep": 0.99,
    "candidates": {
      "dem": { "name": "Michaela Barnett", "party": "D", "incumbent": false },
      "rep": { "name": "Tim Burchett", "party": "R", "incumbent": true }
    },
    "seatHolder": "Tim Burchett",
    "seatParty": "R"
  },
  {
    "id": "4703",
    "name": "TN-03",
    "state": "Tennessee",
    "raceType": "house",
    "raceDesc": "Republican Chuck Fleischmann, a senior appropriator in office since 2011, seeks reelection in the Chattanooga-based 3rd. The redraw swapped his northern counties for Meigs and Rhea to the southwest. He faces Democratic small business owner Anna Golladay.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Anna Golladay", "party": "D", "incumbent": false },
      "rep": { "name": "Chuck Fleischmann", "party": "R", "incumbent": true }
    },
    "seatHolder": "Chuck Fleischmann",
    "seatParty": "R"
  },
  {
    "id": "4704",
    "name": "TN-04",
    "state": "Tennessee",
    "raceType": "house",
    "raceDesc": "Republican Scott DesJarlais seeks reelection in Middle Tennessee's 4th, which the 2026 redraw moved north into Nashville, taking in 22% of Davidson County. He faces Democrat Victoria Broderick. Trump won the redrawn district by 24 points.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Victoria Broderick", "party": "D", "incumbent": false },
      "rep": { "name": "Scott DesJarlais", "party": "R", "incumbent": true }
    },
    "seatHolder": "Scott DesJarlais",
    "seatParty": "R"
  },
  {
    "id": "4705",
    "name": "TN-05",
    "state": "Tennessee",
    "raceType": "house",
    "raceDesc": "Former state agriculture commissioner Charlie Hatcher defeated Andy Ogles in the Republican primary with 53%. The redraw tripled the district's size, sweeping it west across rural northwest Tennessee and out of Nashville entirely. Hatcher faces Columbia mayor Chaz Molder, and Trump would have won the new district by 23 points.",
    "polyDem": 0.1,
    "polyRep": 0.9,
    "candidates": {
      "dem": { "name": "Chaz Molder", "party": "D", "incumbent": false },
      "rep": { "name": "Charlie Hatcher", "party": "R", "incumbent": false }
    },
    "seatHolder": "Andy Ogles",
    "seatParty": "R"
  },
  {
    "id": "4706",
    "name": "TN-06",
    "state": "Tennessee",
    "raceType": "house",
    "raceDesc": "John Rose is running for governor, opening the district east of Nashville that stretches across the Cumberland Plateau to Cookeville and Crossville. State representative Johnny Garrett beat Rose's chief of staff, former congressman Van Hilleary, in the Republican primary. He faces Democrat Mike Croley, a former park ranger.",
    "polyDem": 0.04,
    "polyRep": 0.96,
    "candidates": {
      "dem": { "name": "Mike Croley", "party": "D", "incumbent": false },
      "rep": { "name": "Johnny Garrett", "party": "R", "incumbent": false }
    },
    "seatHolder": "John Rose",
    "seatParty": "R"
  },
  {
    "id": "4707",
    "name": "TN-07",
    "state": "Tennessee",
    "raceType": "house",
    "raceDesc": "Republican Matt Van Epps, an Army helicopter pilot who won a December 2025 special election to replace Mark Green by a closer-than-expected nine points, seeks a full term. The redraw pulled the district toward Nashville and Clarksville, raising its share of Davidson County to 56%. He faces Democratic consultant Darden Copeland.",
    "polyDem": 0.04,
    "polyRep": 0.96,
    "candidates": {
      "dem": { "name": "Darden Copeland", "party": "D", "incumbent": false },
      "rep": { "name": "Matt Van Epps", "party": "R", "incumbent": true }
    },
    "seatHolder": "Matt Van Epps",
    "seatParty": "R"
  },
  {
    "id": "4708",
    "name": "TN-08",
    "state": "Tennessee",
    "raceType": "house",
    "raceDesc": "Republican David Kustoff seeks reelection in West Tennessee, which the redraw reshaped to take in more of Shelby County, including Memphis's eastern suburbs. He faces Democrat Heidi Kuhn, the Shelby County Criminal Court clerk. Trump won the redrawn district by 20 points.",
    "polyDem": 0.03,
    "polyRep": 0.97,
    "candidates": {
      "dem": { "name": "Heidi Kuhn", "party": "D", "incumbent": false },
      "rep": { "name": "David Kustoff", "party": "R", "incumbent": true }
    },
    "seatHolder": "David Kustoff",
    "seatParty": "R"
  },
  {
    "id": "4709",
    "name": "TN-09",
    "state": "Tennessee",
    "raceType": "house",
    "raceDesc": "Tennessee's redraw dismantled the Memphis-based, majority-Black 9th, keeping just a fifth of Shelby County and stretching the district east along the Alabama border. Steve Cohen dropped his reelection bid. State representative Justin Pearson, one of the \"Tennessee Three\" expelled from the legislature in 2023, faces Republican state senator Brent Taylor in a district Trump would have won by 21 points.",
    "polyDem": 0.17,
    "polyRep": 0.83,
    "candidates": {
      "dem": { "name": "Justin Pearson", "party": "D", "incumbent": false },
      "rep": { "name": "Brent Taylor", "party": "R", "incumbent": false }
    },
    "seatHolder": "Steve Cohen",
    "seatParty": "D"
  },
  {
    "id": "4801",
    "name": "TX-01",
    "state": "Texas",
    "raceType": "house",
    "raceDesc": "Republican Nathaniel Moran, a former Smith County judge, seeks a third term in East Texas, including Tyler, Longview and Texarkana. The 2025 redraw shifted the district south to add Nacogdoches. He faces Democrat Yolanda Prince in one of the most Republican districts in the country, which Trump won by 50 points.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Yolanda Prince", "party": "D", "incumbent": false },
      "rep": { "name": "Nathaniel Moran", "party": "R", "incumbent": true }
    },
    "seatHolder": "Nathaniel Moran",
    "seatParty": "R"
  },
  {
    "id": "4802",
    "name": "TX-02",
    "state": "Texas",
    "raceType": "house",
    "raceDesc": "State representative Steve Toth defeated Dan Crenshaw, the former Navy SEAL, in the Republican primary for this northern Houston suburbs seat. Toth faces Democratic investment banker Shaun Finnie in the district covering The Woodlands, Spring, Kingwood and Humble. Trump won it by 23 points.",
    "polyDem": 0.06,
    "polyRep": 0.94,
    "candidates": {
      "dem": { "name": "Shaun Finnie", "party": "D", "incumbent": false },
      "rep": { "name": "Steve Toth", "party": "R", "incumbent": false }
    },
    "seatHolder": "Dan Crenshaw",
    "seatParty": "R"
  },
  {
    "id": "4803",
    "name": "TX-03",
    "state": "Texas",
    "raceType": "house",
    "raceDesc": "Republican Keith Self, a former Collin County judge and West Point graduate, seeks a third term in a district the redraw more than doubled in size, extending it from McKinney and Allen northeast to Sulphur Springs and Mount Pleasant. He faces Democrat Evan Hunt, a retired Air Force lieutenant colonel. Trump won the redrawn district by 24 points.",
    "polyDem": 0.06,
    "polyRep": 0.94,
    "candidates": {
      "dem": { "name": "Evan Hunt", "party": "D", "incumbent": false },
      "rep": { "name": "Keith Self", "party": "R", "incumbent": true }
    },
    "seatHolder": "Keith Self",
    "seatParty": "R"
  },
  {
    "id": "4804",
    "name": "TX-04",
    "state": "Texas",
    "raceType": "house",
    "raceDesc": "Republican Pat Fallon, a former Air Force officer and state senator, seeks reelection in the district that combines the Red River counties around Sherman and Paris with Frisco and most of Plano. He faces Democratic construction project manager Jason Pearce. Trump won the district by 25 points.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Jason Pearce", "party": "D", "incumbent": false },
      "rep": { "name": "Pat Fallon", "party": "R", "incumbent": true }
    },
    "seatHolder": "Pat Fallon",
    "seatParty": "R"
  },
  {
    "id": "4805",
    "name": "TX-05",
    "state": "Texas",
    "raceType": "house",
    "raceDesc": "Republican Lance Gooden seeks reelection in the district stretching from Mesquite and southern Garland to Palestine and Athens in East Texas. He faces Democrat Chelsey Hockett. Trump won the district by 22 points.",
    "polyDem": 0.03,
    "polyRep": 0.97,
    "candidates": {
      "dem": { "name": "Chelsey Hockett", "party": "D", "incumbent": false },
      "rep": { "name": "Lance Gooden", "party": "R", "incumbent": true }
    },
    "seatHolder": "Lance Gooden",
    "seatParty": "R"
  },
  {
    "id": "4806",
    "name": "TX-06",
    "state": "Texas",
    "raceType": "house",
    "raceDesc": "Republican Jake Ellzey, a former Navy fighter pilot, seeks reelection in the southern Dallas-Fort Worth suburbs, including Mansfield, Waxahachie and west Arlington. The redraw cut the district's area by nearly 60%, pulling it closer to Fort Worth. He faces Democrat Danny Minton, and Trump won it by 23 points.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Danny Minton", "party": "D", "incumbent": false },
      "rep": { "name": "Jake Ellzey", "party": "R", "incumbent": true }
    },
    "seatHolder": "Jake Ellzey",
    "seatParty": "R"
  },
  {
    "id": "4807",
    "name": "TX-07",
    "state": "Texas",
    "raceType": "house",
    "raceDesc": "Democrat Lizzie Fletcher, who flipped this west Houston seat in 2018, seeks reelection in a redrawn district covering the Galleria, Montrose, the Heights, Alief and parts of Fort Bend County. She faces Republican consultant Alexander Hale. Harris won the new district by 24 points.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Lizzie Fletcher", "party": "D", "incumbent": true },
      "rep": { "name": "Alexander Hale", "party": "R", "incumbent": false }
    },
    "seatHolder": "Lizzie Fletcher",
    "seatParty": "D"
  },
  {
    "id": "4808",
    "name": "TX-08",
    "state": "Texas",
    "raceType": "house",
    "raceDesc": "Morgan Luttrell, a former Navy SEAL, is retiring after two terms. Attorney Jessica Steinmann is the Republican nominee against Democrat Laura Jones, who is making her third run, in the district covering Conroe, Magnolia and parts of west Houston. Trump won the redrawn district by 28 points.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Laura Jones", "party": "D", "incumbent": false },
      "rep": { "name": "Jessica Steinmann", "party": "R", "incumbent": false }
    },
    "seatHolder": "Morgan Luttrell",
    "seatParty": "R"
  },
  {
    "id": "4809",
    "name": "TX-09",
    "state": "Texas",
    "raceType": "house",
    "raceDesc": "Texas's redraw moved the 9th from Al Green's southwest Houston base to a heavily Hispanic district east of Houston, including Pasadena, Baytown and Liberty County, and it shares none of its old territory. Republican Alex Mealer, a METRO board member and the 2022 GOP nominee for Harris County judge, faces environmental justice advocate Leticia Gutierrez. Trump would have won the new district by 20 points, so this is effectively a Republican pickup.",
    "polyDem": 0.27,
    "polyRep": 0.73,
    "candidates": {
      "dem": { "name": "Leticia Gutierrez", "party": "D", "incumbent": false },
      "rep": { "name": "Alexandra Mealer", "party": "R", "incumbent": false }
    },
    "seatHolder": "Al Green",
    "seatParty": "D"
  },
  {
    "id": "4810",
    "name": "TX-10",
    "state": "Texas",
    "raceType": "house",
    "raceDesc": "Michael McCaul, the former Homeland Security and Foreign Affairs chairman, is retiring. Chris Gober, a political-law attorney who helped design Texas's Republican congressional maps and led Elon Musk's America PAC, is the Republican nominee. He faces Democrat Caitlin Rourk in a redrawn district stretching from western Austin through College Station to rural East Texas.",
    "polyDem": 0.07,
    "polyRep": 0.93,
    "candidates": {
      "dem": { "name": "Caitlin Rourk", "party": "D", "incumbent": false },
      "rep": { "name": "Chris Gober", "party": "R", "incumbent": false }
    },
    "seatHolder": "Michael McCaul",
    "seatParty": "R"
  },
  {
    "id": "4811",
    "name": "TX-11",
    "state": "Texas",
    "raceType": "house",
    "raceDesc": "Republican August Pfluger, chairman of the Republican Study Committee and an Air Force fighter pilot, seeks reelection in the Midland-Odessa and San Angelo district. The redraw unusually added a thin slice of the Austin suburbs, including Pflugerville. He faces Democratic attorney Claire Reynolds after running unopposed in 2022 and 2024.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Claire Reynolds", "party": "D", "incumbent": false },
      "rep": { "name": "August Pfluger", "party": "R", "incumbent": true }
    },
    "seatHolder": "August Pfluger",
    "seatParty": "R"
  },
  {
    "id": "4812",
    "name": "TX-12",
    "state": "Texas",
    "raceType": "house",
    "raceDesc": "Freshman Republican Craig Goldman, a former state representative, seeks a second term in the western Fort Worth and Parker County district long held by Kay Granger. He faces Democrat Angela Rodriguez Prilliman. Trump won the district by 24 points.",
    "polyDem": 0.03,
    "polyRep": 0.97,
    "candidates": {
      "dem": { "name": "Angela Rodriguez Prilliman", "party": "D", "incumbent": false },
      "rep": { "name": "Craig Goldman", "party": "R", "incumbent": true }
    },
    "seatHolder": "Craig Goldman",
    "seatParty": "R"
  },
  {
    "id": "4813",
    "name": "TX-13",
    "state": "Texas",
    "raceType": "house",
    "raceDesc": "Republican Ronny Jackson, the former White House physician to Presidents Obama and Trump, seeks reelection in the Texas Panhandle district, which includes Amarillo, Wichita Falls and Denton. He faces Democrat Mark Nair, a former Amarillo city councilor. It is one of the most Republican districts in the country.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Mark Nair", "party": "D", "incumbent": false },
      "rep": { "name": "Ronny Jackson", "party": "R", "incumbent": true }
    },
    "seatHolder": "Ronny Jackson",
    "seatParty": "R"
  },
  {
    "id": "4814",
    "name": "TX-14",
    "state": "Texas",
    "raceType": "house",
    "raceDesc": "Republican Randy Weber seeks reelection in the Galveston County-based district, which the redraw extended east to Port Arthur and Orange and west to Alvin and Missouri City. He faces Democrat Thurman Bartie, the former mayor of Port Arthur. Trump won the district by 25 points.",
    "polyDem": 0.04,
    "polyRep": 0.96,
    "candidates": {
      "dem": { "name": "Thurman Bartie", "party": "D", "incumbent": false },
      "rep": { "name": "Randy Weber", "party": "R", "incumbent": true }
    },
    "seatHolder": "Randy Weber",
    "seatParty": "R"
  },
  {
    "id": "4815",
    "name": "TX-15",
    "state": "Texas",
    "raceType": "house",
    "raceDesc": "Republican Monica De La Cruz, the first Republican and first woman to represent the Rio Grande Valley-based 15th, faces Democrat Bobby Pulido, a well-known Tejano music star. The redraw extended the district northeast into rural counties, making it Trump +18. The same territory voted for Clinton by 14 points in 2016, and Pulido's celebrity makes it one to watch.",
    "polyDem": 0.89,
    "polyRep": 0.11,
    "candidates": {
      "dem": { "name": "Bobby Pulido", "party": "D", "incumbent": false },
      "rep": { "name": "Monica De La Cruz", "party": "R", "incumbent": true }
    },
    "seatHolder": "Monica De La Cruz",
    "seatParty": "R"
  },
  {
    "id": "4816",
    "name": "TX-16",
    "state": "Texas",
    "raceType": "house",
    "raceDesc": "Democrat Veronica Escobar, a former El Paso County judge, seeks reelection in the El Paso-based 16th. She faces Republican business owner Adam Bauman. Harris won the heavily Hispanic district by 17 points, a sharp drop from Clinton's 45-point margin in 2016.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Veronica Escobar", "party": "D", "incumbent": true },
      "rep": { "name": "Adam Bauman", "party": "R", "incumbent": false }
    },
    "seatHolder": "Veronica Escobar",
    "seatParty": "D"
  },
  {
    "id": "4817",
    "name": "TX-17",
    "state": "Texas",
    "raceType": "house",
    "raceDesc": "Republican Pete Sessions, a former NRCC and House Rules chairman, seeks reelection in the redrawn 17th, which pulled out of East Texas and now centers on Waco, reaching toward Temple and Cedar Park. He faces Democratic attorney Casey Shepard. Trump won the district by 22 points.",
    "polyDem": 0.03,
    "polyRep": 0.97,
    "candidates": {
      "dem": { "name": "Casey Shepard", "party": "D", "incumbent": false },
      "rep": { "name": "Pete Sessions", "party": "R", "incumbent": true }
    },
    "seatHolder": "Pete Sessions",
    "seatParty": "R"
  },
  {
    "id": "4818",
    "name": "TX-18",
    "state": "Texas",
    "raceType": "house",
    "raceDesc": "Freshman Democrat Christian Menefee, the former Harris County attorney who won a January 2026 special election after Sylvester Turner's death, beat fellow incumbent Al Green in a member-versus-member primary after the redraw combined their districts. He faces Republican Ronald Whitfield in the downtown Houston district, which includes the Third Ward, Fifth Ward and Texas Medical Center. Harris won it by 56 points.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Christian Menefee", "party": "D", "incumbent": true },
      "rep": { "name": "Ronald Whitfield", "party": "R", "incumbent": false }
    },
    "seatHolder": "Christian Menefee",
    "seatParty": "D"
  },
  {
    "id": "4819",
    "name": "TX-19",
    "state": "Texas",
    "raceType": "house",
    "raceDesc": "Jodey Arrington, chairman of the House Budget Committee, is retiring after five terms. Businessman Tom Sell won the Republican nomination and faces Democrat Kyle Rable in the West Texas district, which includes Lubbock and Abilene. Trump won it by 52 points.",
    "polyDem": 0.01,
    "polyRep": 0.99,
    "candidates": {
      "dem": { "name": "Kyle Rable", "party": "D", "incumbent": false },
      "rep": { "name": "Tom Sell", "party": "R", "incumbent": false }
    },
    "seatHolder": "Jodey Arrington",
    "seatParty": "R"
  },
  {
    "id": "4820",
    "name": "TX-20",
    "state": "Texas",
    "raceType": "house",
    "raceDesc": "Democrat Joaquin Castro, twin brother of former HUD Secretary Julián Castro, seeks reelection in the San Antonio-based 20th. The redraw substantially reshuffled the district within Bexar County. He faces Republican attorney Edgardo Baez, and Harris won the new district by 29 points.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Joaquin Castro", "party": "D", "incumbent": true },
      "rep": { "name": "Edgardo Baez", "party": "R", "incumbent": false }
    },
    "seatHolder": "Joaquin Castro",
    "seatParty": "D"
  },
  {
    "id": "4821",
    "name": "TX-21",
    "state": "Texas",
    "raceType": "house",
    "raceDesc": "Chip Roy gave up this Hill Country seat for an unsuccessful run for Texas attorney general. Former Yankees first baseman Mark Teixeira won the Republican nomination and faces Democratic scientist Kristin Hook in the district that runs from northwest San Antonio through New Braunfels and San Marcos. Republicans have held the seat since 1978.",
    "polyDem": 0.04,
    "polyRep": 0.96,
    "candidates": {
      "dem": { "name": "Kristin Hook", "party": "D", "incumbent": false },
      "rep": { "name": "Mark Teixeira", "party": "R", "incumbent": false }
    },
    "seatHolder": "Chip Roy",
    "seatParty": "R"
  },
  {
    "id": "4822",
    "name": "TX-22",
    "state": "Texas",
    "raceType": "house",
    "raceDesc": "Troy Nehls is retiring, and his twin brother Trever Nehls, a former Fort Bend County constable, won the Republican nomination. He faces Democrat Marquette Greene-Scott, who ran against Troy in 2024, in a redrawn district covering Sugar Land, Katy and much of Brazoria County. Trump won the new district by 23 points.",
    "polyDem": 0.04,
    "polyRep": 0.96,
    "candidates": {
      "dem": { "name": "Marquette Greene-Scott", "party": "D", "incumbent": false },
      "rep": { "name": "Trever Nehls", "party": "R", "incumbent": false }
    },
    "seatHolder": "Troy Nehls",
    "seatParty": "R"
  },
  {
    "id": "4823",
    "name": "TX-23",
    "state": "Texas",
    "raceType": "house",
    "raceDesc": "Tony Gonzales ended his campaign and resigned in April after admitting to a relationship with a former staffer, leaving firearms manufacturer and YouTuber Brandon Herrera, who nearly beat Gonzales in the 2024 primary runoff, as the Republican nominee. He faces Democratic attorney Katy Padilla Stout. The sprawling border district, which runs from San Antonio to the edge of El Paso, voted for Trump by 15 points.",
    "polyDem": 0.45,
    "polyRep": 0.55,
    "candidates": {
      "dem": { "name": "Katy Padilla Stout", "party": "D", "incumbent": false },
      "rep": { "name": "Brandon Herrera", "party": "R", "incumbent": false }
    },
    "seatHolder": "Tony Gonzales",
    "seatParty": "R"
  },
  {
    "id": "4824",
    "name": "TX-24",
    "state": "Texas",
    "raceType": "house",
    "raceDesc": "Republican Beth Van Duyne, a former Irving mayor, seeks reelection in the district centered on DFW Airport, which now includes the Park Cities and much of north Dallas. The redraw also put Democrat Julie Johnson's home here, but she ran in the 33rd instead. Van Duyne faces Democratic IT specialist Kevin Burge, and Trump won the district by 16 points.",
    "polyDem": 0.05,
    "polyRep": 0.95,
    "candidates": {
      "dem": { "name": "Kevin Burge", "party": "D", "incumbent": false },
      "rep": { "name": "Beth Van Duyne", "party": "R", "incumbent": true }
    },
    "seatHolder": "Beth Van Duyne",
    "seatParty": "R"
  },
  {
    "id": "4825",
    "name": "TX-25",
    "state": "Texas",
    "raceType": "house",
    "raceDesc": "Republican Roger Williams, chairman of the House Small Business Committee and a former Texas secretary of state, seeks reelection in the district running from Arlington and Fort Worth to rural counties east of Abilene. Democrat Marc Veasey was drawn into the district but chose not to run. Williams faces Democrat Dione Sims.",
    "polyDem": 0.04,
    "polyRep": 0.96,
    "candidates": {
      "dem": { "name": "Dione Sims", "party": "D", "incumbent": false },
      "rep": { "name": "Roger Williams", "party": "R", "incumbent": true }
    },
    "seatHolder": "Roger Williams",
    "seatParty": "R"
  },
  {
    "id": "4826",
    "name": "TX-26",
    "state": "Texas",
    "raceType": "house",
    "raceDesc": "Freshman Republican Brandon Gill, son-in-law of conservative commentator Dinesh D'Souza, seeks a second term in the district anchored in southern Denton County, including Lewisville and Flower Mound. He faces Democratic nurse practitioner Steven Shook. Trump won the district by 24 points.",
    "polyDem": 0.03,
    "polyRep": 0.97,
    "candidates": {
      "dem": { "name": "Steven Shook", "party": "D", "incumbent": false },
      "rep": { "name": "Brandon Gill", "party": "R", "incumbent": true }
    },
    "seatHolder": "Brandon Gill",
    "seatParty": "R"
  },
  {
    "id": "4827",
    "name": "TX-27",
    "state": "Texas",
    "raceType": "house",
    "raceDesc": "Republican Michael Cloud, a Freedom Caucus member, seeks reelection in a district the redraw rebuilt to stretch from Corpus Christi and Victoria through Brenham and Bay City to Austin's eastern suburbs. He faces a rematch with Democratic teacher Tanya Lloyd. Trump won the new district by 21 points.",
    "polyDem": 0.03,
    "polyRep": 0.97,
    "candidates": {
      "dem": { "name": "Tanya Lloyd", "party": "D", "incumbent": false },
      "rep": { "name": "Michael Cloud", "party": "R", "incumbent": true }
    },
    "seatHolder": "Michael Cloud",
    "seatParty": "R"
  },
  {
    "id": "4828",
    "name": "TX-28",
    "state": "Texas",
    "raceType": "house",
    "raceDesc": "Democrat Henry Cuellar, who was indicted on federal bribery charges in 2024 and then pardoned by Trump in 2025, seeks a 12th term in the Laredo-based 28th. The redraw made the district Trump +10, and he faces Republican Webb County Judge Tano Tijerina. Cuellar's crossover appeal has kept the seat blue as the Rio Grande Valley swung right, and it's one of the most closely watched races in Texas.",
    "polyDem": 0.92,
    "polyRep": 0.08,
    "candidates": {
      "dem": { "name": "Henry Cuellar", "party": "D", "incumbent": true },
      "rep": { "name": "Tano Tijerina", "party": "R", "incumbent": false }
    },
    "seatHolder": "Henry Cuellar",
    "seatParty": "D"
  },
  {
    "id": "4829",
    "name": "TX-29",
    "state": "Texas",
    "raceType": "house",
    "raceDesc": "Democrat Sylvia Garcia, one of the first two Latinas elected to Congress from Texas, seeks reelection in a redrawn north Houston district that includes Aldine, Greenspoint and Bush Intercontinental Airport. She beat former state representative Jarvis Johnson in the primary and faces Republican Martha Fierro. Harris won the new district by 31 points.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Sylvia Garcia", "party": "D", "incumbent": true },
      "rep": { "name": "Martha Fierro", "party": "R", "incumbent": false }
    },
    "seatHolder": "Sylvia Garcia",
    "seatParty": "D"
  },
  {
    "id": "4830",
    "name": "TX-30",
    "state": "Texas",
    "raceType": "house",
    "raceDesc": "Jasmine Crockett ran for Senate after being drawn out of this South Dallas district, and lost the primary to James Talarico. Pastor Frederick Haynes III, former president of Rainbow/PUSH, won the Democratic nomination and faces Republican business owner Everett Jackson. Harris won the district by 48 points.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Frederick Haynes", "party": "D", "incumbent": false },
      "rep": { "name": "Everett Jackson", "party": "R", "incumbent": false }
    },
    "seatHolder": "Jasmine Crockett",
    "seatParty": "D"
  },
  {
    "id": "4831",
    "name": "TX-31",
    "state": "Texas",
    "raceType": "house",
    "raceDesc": "Republican John Carter, a former district judge first elected in 2002, seeks reelection in the district anchored by Georgetown, Killeen, Temple and Fort Hood. He faces Democratic cybersecurity architect Justin Early. Carter nearly lost to MJ Hegar in 2018, but Trump won the district by 22 points in 2024.",
    "polyDem": 0.06,
    "polyRep": 0.94,
    "candidates": {
      "dem": { "name": "Justin Early", "party": "D", "incumbent": false },
      "rep": { "name": "John Carter", "party": "R", "incumbent": true }
    },
    "seatHolder": "John Carter",
    "seatParty": "R"
  },
  {
    "id": "4832",
    "name": "TX-32",
    "state": "Texas",
    "raceType": "house",
    "raceDesc": "Texas's redraw stretched the 32nd from Richardson and north Dallas across Lake Ray Hubbard to Rockwall and rural East Texas, turning a safely Democratic seat into a Trump +18 district. Republican attorney Jace Yarbrough faces Democratic Richardson city councilor Dan Barrios. This is effectively a Republican pickup.",
    "polyDem": 0.14,
    "polyRep": 0.86,
    "candidates": {
      "dem": { "name": "Dan Barrios", "party": "D", "incumbent": false },
      "rep": { "name": "Jace Yarbrough", "party": "R", "incumbent": false }
    },
    "seatHolder": "Julie Johnson",
    "seatParty": "D"
  },
  {
    "id": "4833",
    "name": "TX-33",
    "state": "Texas",
    "raceType": "house",
    "raceDesc": "Former congressman Colin Allred, the 2024 Senate nominee and former NFL linebacker, beat incumbent Julie Johnson in the Democratic runoff for this redrawn Dallas County seat. He faces Republican Patrick Gillespie in the heavily Hispanic district, which Harris won by 33 points.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Colin Allred", "party": "D", "incumbent": false },
      "rep": { "name": "Patrick Gillespie", "party": "R", "incumbent": false }
    },
    "seatHolder": "Marc Veasey",
    "seatParty": "D"
  },
  {
    "id": "4834",
    "name": "TX-34",
    "state": "Texas",
    "raceType": "house",
    "raceDesc": "Democrat Vicente Gonzalez, who has beaten Republican Mayra Flores twice, faces a new challenger in former federal prosecutor Eric Flores. The redraw swapped Hidalgo County for most of Corpus Christi, essentially recreating the old 27th district, and the new lines voted for Trump by 10 points. It's a genuine toss-up and one of the Rio Grande Valley's marquee races.",
    "polyDem": 0.9,
    "polyRep": 0.1,
    "candidates": {
      "dem": { "name": "Vicente Gonzalez", "party": "D", "incumbent": true },
      "rep": { "name": "Eric Flores", "party": "R", "incumbent": false }
    },
    "seatHolder": "Vicente Gonzalez",
    "seatParty": "D"
  },
  {
    "id": "4835",
    "name": "TX-35",
    "state": "Texas",
    "raceType": "house",
    "raceDesc": "The redraw moved the 35th from the Austin-San Antonio corridor to south and northeast San Antonio and the rural counties to its east, turning a safely Democratic seat into a Trump +11 district; Greg Casar moved to the 37th. Republican Carlos De La Cruz, brother of Representative Monica De La Cruz, faces Democrat Johnny Garcia, a Bexar County sheriff's deputy. It's one of Republicans' top pickup targets.",
    "polyDem": 0.73,
    "polyRep": 0.27,
    "candidates": {
      "dem": { "name": "Johnny Garcia", "party": "D", "incumbent": false },
      "rep": { "name": "Carlos De La Cruz", "party": "R", "incumbent": false }
    },
    "seatHolder": "Greg Casar",
    "seatParty": "D"
  },
  {
    "id": "4836",
    "name": "TX-36",
    "state": "Texas",
    "raceType": "house",
    "raceDesc": "Republican Brian Babin, a dentist and former Woodville mayor, seeks reelection in the Southeast Texas district, which includes Beaumont, Lufkin and the Clear Lake area. He faces Democrat Rhonda Hart. Trump won the redrawn district by 25 points.",
    "polyDem": 0.01,
    "polyRep": 0.99,
    "candidates": {
      "dem": { "name": "Rhonda Hart", "party": "D", "incumbent": false },
      "rep": { "name": "Brian Babin", "party": "R", "incumbent": true }
    },
    "seatHolder": "Brian Babin",
    "seatParty": "R"
  },
  {
    "id": "4837",
    "name": "TX-37",
    "state": "Texas",
    "raceType": "house",
    "raceDesc": "Lloyd Doggett, a 30-year House veteran, retired after the redraw put Greg Casar in the same Austin district, and Casar, chair of the Congressional Progressive Caucus, is now running here. He faces Republican paralegal Lauren Peña. It is the most Democratic district in Texas; Harris won it by 58 points.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Greg Casar", "party": "D", "incumbent": false },
      "rep": { "name": "Lauren Pena", "party": "R", "incumbent": false }
    },
    "seatHolder": "Lloyd Doggett",
    "seatParty": "D"
  },
  {
    "id": "4838",
    "name": "TX-38",
    "state": "Texas",
    "raceType": "house",
    "raceDesc": "Wesley Hunt gave up this seat to run for Senate and finished third in the primary. Mortgage broker Jon Bonck is the Republican nominee against Democratic realtor Melissa McDonough in the west Houston and northwest Harris County district, which includes Ted Cruz's home. Trump won it by 21 points.",
    "polyDem": 0.04,
    "polyRep": 0.96,
    "candidates": {
      "dem": { "name": "Melissa McDonough", "party": "D", "incumbent": false },
      "rep": { "name": "Jon Bonck", "party": "R", "incumbent": false }
    },
    "seatHolder": "Wesley Hunt",
    "seatParty": "R"
  },
  {
    "id": "4901",
    "name": "UT-01",
    "state": "Utah",
    "raceType": "house",
    "raceDesc": "A court-ordered map created a compact Salt Lake County district with no incumbent, which Harris won by 24 points. Former Democratic congressman Ben McAdams, who represented Utah from 2019 to 2021, beat progressive state senator Nate Blouin in the primary and faces Republican Riley Owen, a former White House policy analyst. McAdams is a heavy favorite to become Utah's first Democratic member of Congress since he lost in 2020.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Ben McAdams", "party": "D", "incumbent": false },
      "rep": { "name": "Riley Owen", "party": "R", "incumbent": false }
    },
    "seatHolder": "Blake Moore",
    "seatParty": "R"
  },
  {
    "id": "4902",
    "name": "UT-02",
    "state": "Utah",
    "raceType": "house",
    "raceDesc": "Republican Blake Moore, vice chair of the House Republican Conference, moved to the new 2nd after the court-ordered map reshuffled Utah's districts. It now covers northern Utah, including Ogden, Logan and Hill Air Force Base. He faces Democratic project manager Peter Crosby, and Trump won the district by 30 points.",
    "polyDem": 0.06,
    "polyRep": 0.94,
    "candidates": {
      "dem": { "name": "Peter Crosby", "party": "D", "incumbent": false },
      "rep": { "name": "Blake Moore", "party": "R", "incumbent": true }
    },
    "seatHolder": "Celeste Maloy",
    "seatParty": "R"
  },
  {
    "id": "4903",
    "name": "UT-03",
    "state": "Utah",
    "raceType": "house",
    "raceDesc": "Republican Celeste Maloy, who survived a razor-thin 2024 primary against Colby Jenkins, beat former state representative Phil Lyman in the primary for the new 3rd. The district covers southern and eastern Utah, including St. George, Provo and Brigham Young University. She faces Democratic engineer Kent Udell in the most Republican of Utah's four seats.",
    "polyDem": 0.01,
    "polyRep": 0.99,
    "candidates": {
      "dem": { "name": "Kent Udell", "party": "D", "incumbent": false },
      "rep": { "name": "Celeste Maloy", "party": "R", "incumbent": true }
    },
    "seatHolder": "Mike Kennedy",
    "seatParty": "R"
  },
  {
    "id": "4904",
    "name": "UT-04",
    "state": "Utah",
    "raceType": "house",
    "raceDesc": "The court-ordered map put Republicans Burgess Owens and Mike Kennedy in the same district, and Owens chose to retire. Kennedy, a physician and attorney, faces Democratic Marine veteran Jonny Larsen in the district covering Sandy, Draper and rural western Utah. Trump won it by 33 points.",
    "polyDem": 0.03,
    "polyRep": 0.97,
    "candidates": {
      "dem": { "name": "Jonathan Larsen", "party": "D", "incumbent": false },
      "rep": { "name": "Mike Kennedy", "party": "R", "incumbent": true }
    },
    "seatHolder": "Burgess Owens",
    "seatParty": "R"
  },
  {
    "id": "5001",
    "name": "VT-01",
    "state": "Vermont",
    "raceType": "house",
    "raceDesc": "Democrat Becca Balint, the first woman and first openly gay person to represent Vermont in Congress, seeks a third term. She faces Republican Gerald Malloy, a retired Army officer who lost Senate races in 2022 and 2024. Vermont's at-large seat was held by Bernie Sanders from 1991 to 2007.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Becca Balint", "party": "D", "incumbent": true },
      "rep": { "name": "Gerald Malloy", "party": "R", "incumbent": false }
    },
    "seatHolder": "Becca Balint",
    "seatParty": "D"
  },
  {
    "id": "5101",
    "name": "VA-01",
    "state": "Virginia",
    "raceType": "house",
    "raceDesc": "Republican Rob Wittman, vice chair of the House Armed Services Committee, has represented this district, which runs from the Richmond suburbs to the Northern Neck and Williamsburg, since 2007. He faces Democrat Shannon Taylor, Henrico County's commonwealth's attorney. Trump won the district by just five points, down from 14 in 2016, so Democrats see a chance.",
    "polyDem": 0.68,
    "polyRep": 0.32,
    "candidates": {
      "dem": { "name": "Shannon Taylor", "party": "D", "incumbent": false },
      "rep": { "name": "Robert Wittman", "party": "R", "incumbent": true }
    },
    "seatHolder": "Robert Wittman",
    "seatParty": "R"
  },
  {
    "id": "5102",
    "name": "VA-02",
    "state": "Virginia",
    "raceType": "house",
    "raceDesc": "Former Democratic congresswoman Elaine Luria, a retired Navy commander, is seeking a rematch with Republican Jen Kiggans, who unseated her in 2022. The Virginia Beach-based district, home to a large military population, voted for Trump by 0.3 points in 2024 and Biden by two in 2020. It's one of the most competitive races in the country.",
    "polyDem": 0.92,
    "polyRep": 0.08,
    "candidates": {
      "dem": { "name": "Elaine Luria", "party": "D", "incumbent": false },
      "rep": { "name": "Jen Kiggans", "party": "R", "incumbent": true }
    },
    "seatHolder": "Jen Kiggans",
    "seatParty": "R"
  },
  {
    "id": "5103",
    "name": "VA-03",
    "state": "Virginia",
    "raceType": "house",
    "raceDesc": "Democrat Bobby Scott, the top Democrat on the House Education and Workforce Committee and in Congress since 1993, seeks reelection in the Norfolk and Newport News-based 3rd. He faces Republican Army veteran Edwin Rivera. Scott won with 70% in 2024.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Bobby Scott", "party": "D", "incumbent": true },
      "rep": { "name": "Edwin Rivera", "party": "R", "incumbent": false }
    },
    "seatHolder": "Bobby Scott",
    "seatParty": "D"
  },
  {
    "id": "5104",
    "name": "VA-04",
    "state": "Virginia",
    "raceType": "house",
    "raceDesc": "Democrat Jennifer McClellan, the first Black woman to represent Virginia in Congress, seeks reelection in the Richmond-based 4th. She faces Republican Robert Murray, a former IBM advisor. McClellan won with 67% in 2024.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Jennifer McClellan", "party": "D", "incumbent": true },
      "rep": { "name": "Robert Murray", "party": "R", "incumbent": false }
    },
    "seatHolder": "Jennifer McClellan",
    "seatParty": "D"
  },
  {
    "id": "5105",
    "name": "VA-05",
    "state": "Virginia",
    "raceType": "house",
    "raceDesc": "Former congressman Tom Perriello, who represented this area from 2009 to 2011 and later served as special envoy for Sudan, is challenging Republican John McGuire. McGuire, a former Navy SEAL, won the seat in 2024 after ousting then-Freedom Caucus chair Bob Good in a primary. The district includes Charlottesville, Lynchburg and Danville, and Trump won it by 12 points.",
    "polyDem": 0.37,
    "polyRep": 0.63,
    "candidates": {
      "dem": { "name": "Thomas Perriello", "party": "D", "incumbent": false },
      "rep": { "name": "John McGuire", "party": "R", "incumbent": true }
    },
    "seatHolder": "John McGuire",
    "seatParty": "R"
  },
  {
    "id": "5106",
    "name": "VA-06",
    "state": "Virginia",
    "raceType": "house",
    "raceDesc": "Republican Ben Cline seeks reelection in the Shenandoah Valley district, which includes Roanoke, Harrisonburg and Winchester. He faces Democrat Beth Macy, the author of the bestselling opioid-crisis book Dopesick. Trump won the district by 25 points.",
    "polyDem": 0.06,
    "polyRep": 0.94,
    "candidates": {
      "dem": { "name": "Beth Macy", "party": "D", "incumbent": false },
      "rep": { "name": "Ben Cline", "party": "R", "incumbent": true }
    },
    "seatHolder": "Ben Cline",
    "seatParty": "R"
  },
  {
    "id": "5107",
    "name": "VA-07",
    "state": "Virginia",
    "raceType": "house",
    "raceDesc": "Freshman Democrat Eugene Vindman, a retired Army officer and twin brother of Alexander Vindman, seeks a second term in the district covering Fredericksburg, Stafford and Culpeper. He faces Republican Doug Ollivant, a former National Security Council director for Iraq. Vindman won by under three points in 2024, and Harris carried the district by about the same margin.",
    "polyDem": 0.97,
    "polyRep": 0.03,
    "candidates": {
      "dem": { "name": "Eugene Vindman", "party": "D", "incumbent": true },
      "rep": { "name": "Doug Ollivant", "party": "R", "incumbent": false }
    },
    "seatHolder": "Eugene Vindman",
    "seatParty": "D"
  },
  {
    "id": "5108",
    "name": "VA-08",
    "state": "Virginia",
    "raceType": "house",
    "raceDesc": "Democrat Don Beyer, a former lieutenant governor and car dealer, seeks reelection in the Alexandria, Arlington and Falls Church district across the Potomac from Washington. He faces Republican Tony Sabio, a former CIA and Secret Service officer. Harris won the district by 51 points.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Donald Beyer", "party": "D", "incumbent": true },
      "rep": { "name": "Tony Sabio", "party": "R", "incumbent": false }
    },
    "seatHolder": "Donald Beyer",
    "seatParty": "D"
  },
  {
    "id": "5109",
    "name": "VA-09",
    "state": "Virginia",
    "raceType": "house",
    "raceDesc": "Republican Morgan Griffith, who unseated longtime Democrat Rick Boucher in 2010, seeks reelection in southwest Virginia, including Blacksburg, Abingdon and Bristol. He faces Democratic farmer Joy Powers. Trump won the district by 44 points.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Joy Powers", "party": "D", "incumbent": false },
      "rep": { "name": "Morgan Griffith", "party": "R", "incumbent": true }
    },
    "seatHolder": "Morgan Griffith",
    "seatParty": "R"
  },
  {
    "id": "5110",
    "name": "VA-10",
    "state": "Virginia",
    "raceType": "house",
    "raceDesc": "Freshman Democrat Suhas Subramanyam, a former Obama White House tech adviser, seeks a second term in the Loudoun County-based 10th. He faces Republican Air Force veteran Dave Beckwith. Harris won the district by nine points, down from Biden's 18.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Suhas Subramanyam", "party": "D", "incumbent": true },
      "rep": { "name": "Dave Beckwith", "party": "R", "incumbent": false }
    },
    "seatHolder": "Suhas Subramanyam",
    "seatParty": "D"
  },
  {
    "id": "5111",
    "name": "VA-11",
    "state": "Virginia",
    "raceType": "house",
    "raceDesc": "Democrat James Walkinshaw, Gerry Connolly's longtime chief of staff and a former Fairfax County supervisor, won a September 2025 special election after Connolly died in office. He faces Republican Arthur Purves in the Fairfax County-based district, one of the wealthiest in the country. Harris won it by 35 points.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "James Walkinshaw", "party": "D", "incumbent": true },
      "rep": { "name": "Arthur Purves", "party": "R", "incumbent": false }
    },
    "seatHolder": "James Walkinshaw",
    "seatParty": "D"
  },
  {
    "id": "5301",
    "name": "WA-01",
    "state": "Washington",
    "raceType": "house",
    "raceDesc": "Democrat Suzan DelBene, a former Microsoft executive and chair of the Democratic Congressional Campaign Committee, seeks reelection in the northern Seattle suburbs, including Kirkland and Redmond. She faces Republican Mary Silva. DelBene won with 63% in 2024.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Suzan DelBene", "party": "D", "incumbent": true },
      "rep": { "name": "Mary Silva", "party": "R", "incumbent": false }
    },
    "seatHolder": "Suzan DelBene",
    "seatParty": "D"
  },
  {
    "id": "5302",
    "name": "WA-02",
    "state": "Washington",
    "raceType": "house",
    "raceDesc": "Democrat Rick Larsen, the top Democrat on the House Transportation Committee, seeks reelection in the district running from Everett to Bellingham and the Canadian border. He faces Republican Edwin Feller after Washington's top-two primary. Larsen won with 64% in 2024.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Rick Larsen", "party": "D", "incumbent": true },
      "rep": { "name": "Edwin Feller", "party": "R", "incumbent": false }
    },
    "seatHolder": "Rick Larsen",
    "seatParty": "D"
  },
  {
    "id": "5303",
    "name": "WA-03",
    "state": "Washington",
    "raceType": "house",
    "raceDesc": "Democrat Marie Gluesenkamp Perez, an auto-repair shop owner who has beaten Joe Kent twice by less than four points, faces a much stronger challenger in state Senate Republican leader John Braun. The southwest Washington district voted for Trump by three points in 2024, and Gluesenkamp Perez's independent streak has drawn criticism from both sides. It's one of the top races in the country.",
    "polyDem": 0.89,
    "polyRep": 0.11,
    "candidates": {
      "dem": { "name": "Marie Gluesenkamp Perez", "party": "D", "incumbent": true },
      "rep": { "name": "John Braun", "party": "R", "incumbent": false }
    },
    "seatHolder": "Marie Gluesenkamp Perez",
    "seatParty": "D"
  },
  {
    "id": "5304",
    "name": "WA-04",
    "state": "Washington",
    "raceType": "house",
    "raceDesc": "Dan Newhouse, one of the last two House Republicans who voted to impeach Trump in 2021, is retiring. Yakima County commissioner Amanda McKinney finished ahead of state senator Matt Boehnke in the top-two primary and faces Democrat John Duresky, a retired Air Force major. Trump won the central Washington district by 21 points.",
    "polyDem": 0.08,
    "polyRep": 0.92,
    "candidates": {
      "dem": { "name": "John Duresky", "party": "D", "incumbent": false },
      "rep": { "name": "Amanda McKinney", "party": "R", "incumbent": false }
    },
    "seatHolder": "Dan Newhouse",
    "seatParty": "R"
  },
  {
    "id": "5305",
    "name": "WA-05",
    "state": "Washington",
    "raceType": "house",
    "raceDesc": "Freshman Republican Michael Baumgartner, a former state senator, seeks a second term in the Spokane-based eastern Washington district long held by Cathy McMorris Rodgers. He faces a rematch with Democrat Carmela Conroy, whom he beat by 21 points in 2024. The district was once represented by House Speaker Tom Foley.",
    "polyDem": 0.21,
    "polyRep": 0.79,
    "candidates": {
      "dem": { "name": "Carmela Conroy", "party": "D", "incumbent": false },
      "rep": { "name": "Michael Baumgartner", "party": "R", "incumbent": true }
    },
    "seatHolder": "Michael Baumgartner",
    "seatParty": "R"
  },
  {
    "id": "5306",
    "name": "WA-06",
    "state": "Washington",
    "raceType": "house",
    "raceDesc": "Freshman Democrat Emily Randall, a former state senator and one of the first openly LGBTQ Latinas in Congress, seeks a second term in the Olympic Peninsula, Kitsap and Tacoma district. She faces Republican Teresa Fox. Harris won the district by 20 points.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Emily Randall", "party": "D", "incumbent": true },
      "rep": { "name": "Teresa Fox", "party": "R", "incumbent": false }
    },
    "seatHolder": "Emily Randall",
    "seatParty": "D"
  },
  {
    "id": "5307",
    "name": "WA-07",
    "state": "Washington",
    "raceType": "house",
    "raceDesc": "Democrat Pramila Jayapal, the former Congressional Progressive Caucus chair, seeks reelection in the Seattle-based 7th, the most Democratic district in Washington. She faces Republican restaurant owner Nirav Sheth. Jayapal won with 84% in 2024.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Pramila Jayapal", "party": "D", "incumbent": true },
      "rep": { "name": "Nirav Sheth", "party": "R", "incumbent": false }
    },
    "seatHolder": "Pramila Jayapal",
    "seatParty": "D"
  },
  {
    "id": "5308",
    "name": "WA-08",
    "state": "Washington",
    "raceType": "house",
    "raceDesc": "Democrat Kim Schrier, a pediatrician who flipped the seat in 2018, seeks reelection in the district stretching from Seattle's eastern suburbs across the Cascades to Wenatchee and Ellensburg. She faces Republican small business owner Spencer Meline. Once a swing district, it has become more Democratic, and Schrier won by eight points in 2024.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Kim Schrier", "party": "D", "incumbent": true },
      "rep": { "name": "Spencer Meline", "party": "R", "incumbent": false }
    },
    "seatHolder": "Kim Schrier",
    "seatParty": "D"
  },
  {
    "id": "5309",
    "name": "WA-09",
    "state": "Washington",
    "raceType": "house",
    "raceDesc": "Democrat Adam Smith, the top Democrat on the House Armed Services Committee and in Congress since 1997, faces Republican Doug Basler for the fourth time. Smith advanced past former Seattle city councilmember Kshama Sawant in the top-two primary. The district covers south Seattle, Bellevue, Renton and Kent.",
    "polyDem": 0.98,
    "polyRep": 0.02,
    "candidates": {
      "dem": { "name": "Adam Smith", "party": "D", "incumbent": true },
      "rep": { "name": "Doug Basler", "party": "R", "incumbent": false }
    },
    "seatHolder": "Adam Smith",
    "seatParty": "D"
  },
  {
    "id": "5310",
    "name": "WA-10",
    "state": "Washington",
    "raceType": "house",
    "raceDesc": "Democrat Marilyn Strickland, a former Tacoma mayor and one of the first Korean American women elected to Congress, seeks reelection in the Olympia-based 10th. She faces Republican Chris Chung, who ran for insurance commissioner as a Democrat in 2024. Strickland won by 17 points in 2024.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Marilyn Strickland", "party": "D", "incumbent": true },
      "rep": { "name": "Chris Chung", "party": "R", "incumbent": false }
    },
    "seatHolder": "Marilyn Strickland",
    "seatParty": "D"
  },
  {
    "id": "5401",
    "name": "WV-01",
    "state": "West Virginia",
    "raceType": "house",
    "raceDesc": "Republican Carol Miller, a bison farmer and senior Ways and Means member, seeks reelection in southern West Virginia, including Charleston, Huntington and Beckley. She faces Democrat Vince George, a retired public policy analyst. Trump won the district by 45 points.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Vince George", "party": "D", "incumbent": false },
      "rep": { "name": "Carol Miller", "party": "R", "incumbent": true }
    },
    "seatHolder": "Carol Miller",
    "seatParty": "R"
  },
  {
    "id": "5402",
    "name": "WV-02",
    "state": "West Virginia",
    "raceType": "house",
    "raceDesc": "Freshman Republican Riley Moore, the former state treasurer and nephew of Senator Shelley Moore Capito, seeks a second term in northern West Virginia and both panhandles. He faces Democratic organizer Ace Parsi. Trump won the district by 40 points.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Ace Parsi", "party": "D", "incumbent": false },
      "rep": { "name": "Riley Moore", "party": "R", "incumbent": true }
    },
    "seatHolder": "Riley Moore",
    "seatParty": "R"
  },
  {
    "id": "5501",
    "name": "WI-01",
    "state": "Wisconsin",
    "raceType": "house",
    "raceDesc": "Republican Bryan Steil, chairman of the House Administration Committee, seeks reelection in southeastern Wisconsin, including Kenosha, Racine and Janesville, the seat once held by Speaker Paul Ryan. He faces Democratic nurse Mitchell Berman. Steil won by 10 points in 2024, and Trump carried the district by five.",
    "polyDem": 0.51,
    "polyRep": 0.49,
    "candidates": {
      "dem": { "name": "Mitchell Berman", "party": "D", "incumbent": false },
      "rep": { "name": "Bryan Steil", "party": "R", "incumbent": true }
    },
    "seatHolder": "Bryan Steil",
    "seatParty": "R"
  },
  {
    "id": "5502",
    "name": "WI-02",
    "state": "Wisconsin",
    "raceType": "house",
    "raceDesc": "Democrat Mark Pocan, a former Congressional Progressive Caucus co-chair, is unopposed in the Madison-based 2nd. The district, which includes the University of Wisconsin, is the most Democratic in the state outside Milwaukee. Harris won it by 41 points.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Mark Pocan", "party": "D", "incumbent": true },
      "rep": { "name": "Republican Candidate", "party": "R", "incumbent": false }
    },
    "seatHolder": "Mark Pocan",
    "seatParty": "D"
  },
  {
    "id": "5503",
    "name": "WI-03",
    "state": "Wisconsin",
    "raceType": "house",
    "raceDesc": "Republican Derrick Van Orden, a former Navy SEAL, faces a rematch with Democrat Rebecca Cooke, whom he beat by less than three points in 2024. The western Wisconsin district includes Eau Claire, La Crosse and Stevens Point. Trump won it by seven points, but it's a genuine toss-up and one of the top Democratic targets.",
    "polyDem": 0.89,
    "polyRep": 0.11,
    "candidates": {
      "dem": { "name": "Rebecca Cooke", "party": "D", "incumbent": false },
      "rep": { "name": "Derrick Van Orden", "party": "R", "incumbent": true }
    },
    "seatHolder": "Derrick Van Orden",
    "seatParty": "R"
  },
  {
    "id": "5504",
    "name": "WI-04",
    "state": "Wisconsin",
    "raceType": "house",
    "raceDesc": "Democrat Gwen Moore, the first Black person elected to Congress from Wisconsin, seeks reelection in the Milwaukee-based 4th. She faces Republican Tim Rogers for the fifth straight time. Moore won with 75% in 2024.",
    "polyDem": 0.99,
    "polyRep": 0.01,
    "candidates": {
      "dem": { "name": "Gwen Moore", "party": "D", "incumbent": true },
      "rep": { "name": "Tim Rogers", "party": "R", "incumbent": false }
    },
    "seatHolder": "Gwen Moore",
    "seatParty": "D"
  },
  {
    "id": "5505",
    "name": "WI-05",
    "state": "Wisconsin",
    "raceType": "house",
    "raceDesc": "Republican Scott Fitzgerald, a former state Senate majority leader, seeks reelection in Milwaukee's western and northern suburbs, including most of Waukesha County. He faces Democratic product developer Andrew Beck. Trump won the district by 23 points.",
    "polyDem": 0.02,
    "polyRep": 0.98,
    "candidates": {
      "dem": { "name": "Andrew Beck", "party": "D", "incumbent": false },
      "rep": { "name": "Scott Fitzgerald", "party": "R", "incumbent": true }
    },
    "seatHolder": "Scott Fitzgerald",
    "seatParty": "R"
  },
  {
    "id": "5506",
    "name": "WI-06",
    "state": "Wisconsin",
    "raceType": "house",
    "raceDesc": "Republican Glenn Grothman seeks reelection in east-central Wisconsin, including Fond du Lac, Oshkosh and Sheboygan. He faces Democratic businessman Brad Smith. Trump won the district by 17 points.",
    "polyDem": 0.08,
    "polyRep": 0.92,
    "candidates": {
      "dem": { "name": "Brad Smith", "party": "D", "incumbent": false },
      "rep": { "name": "Glenn Grothman", "party": "R", "incumbent": true }
    },
    "seatHolder": "Glenn Grothman",
    "seatParty": "R"
  },
  {
    "id": "5507",
    "name": "WI-07",
    "state": "Wisconsin",
    "raceType": "house",
    "raceDesc": "Tom Tiffany is running for governor, opening the sprawling northwestern Wisconsin 7th, the state's largest district. Republican Michael Alfonso, a media producer and son-in-law of Transportation Secretary Sean Duffy, who once held the seat, faces former Democratic state representative Fred Clark. Trump won it by 23 points.",
    "polyDem": 0.06,
    "polyRep": 0.94,
    "candidates": {
      "dem": { "name": "Frederic Clark", "party": "D", "incumbent": false },
      "rep": { "name": "Michael Alfonso", "party": "R", "incumbent": false }
    },
    "seatHolder": "Tom Tiffany",
    "seatParty": "R"
  },
  {
    "id": "5508",
    "name": "WI-08",
    "state": "Wisconsin",
    "raceType": "house",
    "raceDesc": "Freshman Republican Tony Wied, a former gas station chain owner, seeks a second term in northeastern Wisconsin, including Green Bay and Appleton. He faces Democrat Rick Crosson, a former Green Bay school board member. Trump won the district by 17 points.",
    "polyDem": 0.11,
    "polyRep": 0.89,
    "candidates": {
      "dem": { "name": "Rick Crosson", "party": "D", "incumbent": false },
      "rep": { "name": "Tony Wied", "party": "R", "incumbent": true }
    },
    "seatHolder": "Tony Wied",
    "seatParty": "R"
  },
  {
    "id": "5601",
    "name": "WY-01",
    "state": "Wyoming",
    "raceType": "house",
    "raceDesc": "Harriet Hageman is running for Senate, opening Wyoming's at-large seat. Secretary of State Chuck Gray beat state Senate President Bo Biteman in the Republican primary and faces former Democratic state Senate minority leader Lisa Kinney. Wyoming was Trump's best state in 2024, and Gray is a prohibitive favorite.",
    "polyDem": 0.03,
    "polyRep": 0.97,
    "candidates": {
      "dem": { "name": "Lisa Kinney", "party": "D", "incumbent": false },
      "rep": { "name": "Chuck Gray", "party": "R", "incumbent": false }
    },
    "seatHolder": "Harriet Hageman",
    "seatParty": "R"
  }
];

/** House districts that no longer exist, by their old id. Their results are read from data/standard/ (lib/raceData.ts). */
export const formerHouseDistricts: string[] = ["1718", "2614", "3627", "3916", "4218", "5403", "0653"];

export type BoundaryHistoryEntry = {
  year: number;
  description: string;
  pviOld?: number;
  pviNew?: number;
};

export const houseDistrictInfo: Record<string, BoundaryHistoryEntry[]> = {
  "1201": [
    { "year": 2026, "description": "FL-1's western Panhandle lines were left unchanged. It remains safely Republican.", "pviNew": 18, "pviOld": 19 },
    { "year": 2022, "description": "FL-1 was reshaped, dropping out of Holmes County and cutting its share of Walton County from 100% to 59%. It was solidly Republican.", "pviNew": 10, "pviOld": 20 },
    { "year": 2016, "description": "FL-1's western Panhandle lines were left unchanged by the remedial map. It remained safely Republican.", "pviNew": 22, "pviOld": 21 }
  ],
  "1202": [
    { "year": 2026, "description": "FL-2's Big Bend lines were left unchanged. It remains solidly Republican.", "pviNew": 8, "pviOld": 8 },
    { "year": 2022, "description": "FL-2 was reshaped, adding Madison and Gadsden counties, taking in the rest of Holmes County and taking in the rest of Jefferson County. Florida gained a seat in the 2020 reapportionment, which shifted lines across the state. It was solidly Republican.", "pviNew": 8, "pviOld": 29 },
    { "year": 2016, "description": "FL-2 was pulled out of Tallahassee, giving up Gadsden County and most of Leon and Jefferson, and extended east instead across Dixie, Lafayette, Suwannee, Levy and Gilchrist counties. It stayed safely Republican.", "pviNew": 18, "pviOld": 6 }
  ],
  "1203": [
    { "year": 2026, "description": "FL-3's north-central lines were left unchanged. It remains solidly Republican.", "pviNew": 10, "pviOld": 9 },
    { "year": 2022, "description": "FL-3 was substantially redrawn, adding Dixie, Suwannee, Levy, Gilchrist, Hamilton and Baker counties and one more, taking 92% of Lafayette County and giving up Clay and Putnam counties. Florida gained a seat in the 2020 reapportionment, which shifted lines across the state. It was solidly Republican.", "pviNew": 9, "pviOld": 8 },
    { "year": 2016, "description": "FL-3 consolidated around Gainesville and Ocala, taking in all of Alachua and Putnam counties and half of Marion, while shedding the rural belt of Dixie, Lafayette, Suwannee, Levy, Gilchrist, Hamilton and Columbia. It remained solidly Republican.", "pviNew": 9, "pviOld": 14 }
  ],
  "1204": [
    { "year": 2026, "description": "FL-4's Jacksonville-area lines were essentially unchanged. It stays Republican-leaning.", "pviNew": 5, "pviOld": 6 },
    { "year": 2022, "description": "FL-4 was reshaped, adding Clay County and dropping out of St. Johns County. Florida gained a seat in the 2020 reapportionment, which shifted lines across the state. It leaned Republican.", "pviNew": 6, "pviOld": 14 },
    { "year": 2016, "description": "FL-4 shifted south out of Jacksonville, taking 71% of St. Johns County and giving up Baker County and part of Duval. It stayed safely Republican.", "pviNew": 17, "pviOld": 17 }
  ],
  "1205": [
    { "year": 2026, "description": "FL-5's northeast Florida lines were essentially unchanged. It remains solidly Republican.", "pviNew": 10, "pviOld": 11 },
    { "year": 2022, "description": "FL-5 was rebuilt almost from scratch, taking 62% of St. Johns County, giving up Madison, Baker, Gadsden and Hamilton counties and dropping out of Jefferson County. Florida gained a seat in the 2020 reapportionment, which shifted lines across the state. It was solidly Republican.", "pviNew": 11, "pviOld": -12 },
    { "year": 2016, "description": "FL-5 was reoriented from a north-south district running from Jacksonville toward Orlando into an east-west one spanning the top of the state, adding Madison, Baker, Gadsden and Hamilton counties plus most of Leon and Jefferson while giving up Putnam, Lake, Alachua, Orange, Marion, Clay and Seminole. It remained solidly Democratic.", "pviNew": -12, "pviOld": -19 }
  ],
  "1206": [
    { "year": 2026, "description": "FL-6's Atlantic coast lines were essentially unchanged. It stays solidly Republican.", "pviNew": 14, "pviOld": 14 },
    { "year": 2022, "description": "FL-6 was reshaped, adding Putnam County, taking 60% of Marion County and raising its share of St. Johns County from 28% to 38%. It was solidly Republican.", "pviNew": 14, "pviOld": 10 },
    { "year": 2016, "description": "FL-6 took in all of Volusia County and 39% of Lake, giving up Putnam County and most of St. Johns. It stayed Republican-leaning.", "pviNew": 7, "pviOld": 9 }
  ],
  "1207": [
    { "year": 2026, "description": "FL-7's Seminole and Volusia county lines were essentially unchanged. It remains Republican-leaning.", "pviNew": 5, "pviOld": 5 },
    { "year": 2022, "description": "FL-7 was reshaped, taking 47% of Volusia County. It leaned Republican.", "pviNew": 5, "pviOld": -3 },
    { "year": 2016, "description": "FL-07 tightened around Seminole County, taking in nearly all of it and dropping its share of Volusia. It became one of the state's most closely divided seats.", "pviNew": 0, "pviOld": 4 }
  ],
  "1208": [
    { "year": 2026, "description": "FL-8 gave up Indian River County and moved inland toward Orlando, raising its share of Orange County from 13% to 30%. It stays Republican-leaning.", "pviNew": 8, "pviOld": 11 },
    { "year": 2022, "description": "FL-8 kept most of its previous shape, cutting its share of Orange County from 24% to 13%. It was solidly Republican.", "pviNew": 11, "pviOld": 12 },
    { "year": 2016, "description": "FL-8's Space Coast lines were left unchanged by the remedial map. It remained solidly Republican.", "pviNew": 11, "pviOld": 9 }
  ],
  "1209": [
    { "year": 2026, "description": "FL-9 nearly tripled in area, reaching from Osceola County south and east to take in Okeechobee, Highlands, Glades and Indian River counties while halving its share of Orange County. The rural territory turned a Democratic seat into a Republican-leaning one.", "pviNew": 8, "pviOld": -8 },
    { "year": 2022, "description": "FL-9 was reshaped, raising its share of Orange County from 16% to 27% and dropping out of Polk County. Florida gained a seat in the 2020 reapportionment, which shifted lines across the state. It was solidly Democratic.", "pviNew": -8, "pviOld": -3 },
    { "year": 2016, "description": "FL-9 moved west, raising its share of Polk County from 8% to 47% while cutting its share of Orange. It stayed Democratic-leaning.", "pviNew": -5, "pviOld": -9 }
  ],
  "1210": [
    { "year": 2026, "description": "FL-10 shrank by a fifth around Orlando, drawing new territory from the old FL-11 and FL-9 while its share of Orange County fell from 27% to 21%. It remains solidly Democratic.", "pviNew": -13, "pviOld": -14 },
    { "year": 2022, "description": "FL-10 was rebuilt almost from scratch, cutting its share of Orange County from 51% to 27%. Florida gained a seat in the 2020 reapportionment, which shifted lines across the state. It was solidly Democratic.", "pviNew": -14, "pviOld": -12 },
    { "year": 2016, "description": "FL-10 was concentrated in Orange County, doubling its share there to 51% while giving up Lake and Polk counties entirely. It became solidly Democratic.", "pviNew": -11, "pviOld": 6 }
  ],
  "1211": [
    { "year": 2026, "description": "FL-11 gave up its share of Polk County and passed territory to FL-18, keeping its Villages-and-Marion-County core. It stays Republican-leaning.", "pviNew": 8, "pviOld": 8 },
    { "year": 2022, "description": "FL-11 was substantially redrawn, taking 33% of Orange County, raising its share of Lake County from 37% to 56% and giving up Hernando and Citrus counties. Florida gained a seat in the 2020 reapportionment, which shifted lines across the state. It was solidly Republican.", "pviNew": 8, "pviOld": 18 },
    { "year": 2016, "description": "FL-11 took in 36% of Lake County and cut its share of Marion from 56% to 32%. It remained safely Republican.", "pviNew": 15, "pviOld": 11 }
  ],
  "1212": [
    { "year": 2026, "description": "FL-12 kept barely a fifth of its area, giving up Hernando and Citrus counties and cutting its share of Pasco from 80% to 55%, while reaching south into Hillsborough. It remains Republican-leaning.", "pviNew": 7, "pviOld": 17 },
    { "year": 2022, "description": "FL-12 was reshaped, adding Hernando and Citrus counties, dropping out of Pinellas County and cutting its share of Pasco County from 99% to 80%. Florida gained a seat in the 2020 reapportionment, which shifted lines across the state. It was safely Republican.", "pviNew": 17, "pviOld": 11 },
    { "year": 2016, "description": "FL-12 raised its share of Pinellas County from 23% to 33%, otherwise keeping its Gulf Coast footprint. It stayed solidly Republican.", "pviNew": 8, "pviOld": 7 }
  ],
  "1213": [
    { "year": 2026, "description": "FL-13 cut its share of Pinellas County from 84% to 77% and handed the remainder of its territory to FL-16, taking replacement ground from the old FL-12 and FL-14. It stays Republican-leaning.", "pviNew": 5, "pviOld": 6 },
    { "year": 2022, "description": "FL-13 was reshaped, raising its share of Pinellas County from 63% to 84%. It leaned Republican.", "pviNew": 6, "pviOld": 0 },
    { "year": 2016, "description": "FL-13 remained a Pinellas County seat, but the remedial map removed the arm that had reached across Tampa Bay and made it a compact, wholly Pinellas district. It became a narrowly Democratic toss-up.", "pviNew": -2, "pviOld": 1 }
  ],
  "1214": [
    { "year": 2026, "description": "FL-14 grew 60% in area and became a Hillsborough County seat, its share there rising from 23% to 64% as it dropped out of Pinellas entirely. The change turned a Democratic seat Republican-leaning.", "pviNew": 4, "pviOld": -8 },
    { "year": 2022, "description": "FL-14 was reshaped, taking 15% of Pinellas County. Florida gained a seat in the 2020 reapportionment, which shifted lines across the state. It was solidly Democratic.", "pviNew": -8, "pviOld": -7 },
    { "year": 2016, "description": "FL-14 dropped its share of Pinellas County, concentrating the district in Hillsborough and Tampa. It remained Democratic-leaning.", "pviNew": -7, "pviOld": -13 }
  ],
  "1215": [
    { "year": 2026, "description": "FL-15 more than tripled in area, moving north to take in Hernando and Citrus counties and 41% of Pasco while cutting its Hillsborough share from 37% to 20%. It remains solidly Republican.", "pviNew": 9, "pviOld": 4 },
    { "year": 2022, "description": "FL-15 was substantially redrawn, taking 20% of Pasco County, dropping out of Lake County and cutting its share of Polk County from 25% to 6%. Florida gained a seat in the 2020 reapportionment, which shifted lines across the state. It leaned Republican.", "pviNew": 4, "pviOld": 6 },
    { "year": 2016, "description": "FL-15 reached north to take 25% of Lake County, otherwise holding its inland Tampa-area shape. It stayed Republican-leaning.", "pviNew": 6, "pviOld": 7 }
  ],
  "1216": [
    { "year": 2026, "description": "FL-16 more than doubled in area, adding DeSoto and Hardee counties, 54% of Sarasota, 23% of Pinellas and part of Polk, while giving up its 40% share of Hillsborough. It stays Republican-leaning.", "pviNew": 7, "pviOld": 7 },
    { "year": 2022, "description": "FL-16 was reshaped, dropping out of Sarasota County. It leaned Republican.", "pviNew": 7, "pviOld": 7 },
    { "year": 2016, "description": "FL-16 took in all of Manatee County and 36% of Hillsborough while cutting its share of Sarasota from 100% to 36%. It remained Republican-leaning.", "pviNew": 7, "pviOld": 6 }
  ],
  "1217": [
    { "year": 2026, "description": "FL-17 cut its share of Sarasota County from 100% to 46%, passing the rest to FL-16, and shrank by about a sixth. It remains solidly Republican.", "pviNew": 11, "pviOld": 10 },
    { "year": 2022, "description": "FL-17 was substantially redrawn, taking in the rest of Sarasota County, giving up Glades, DeSoto, Hardee, Okeechobee and Highlands counties and dropping out of Polk County. Florida gained a seat in the 2020 reapportionment, which shifted lines across the state. It was solidly Republican.", "pviNew": 10, "pviOld": 16 },
    { "year": 2016, "description": "FL-17 swapped its Manatee and Hillsborough county territory for 64% of Sarasota, and cut its share of Polk from 52% to 28%. It stayed solidly Republican.", "pviNew": 13, "pviOld": 10 }
  ],
  "1218": [
    { "year": 2026, "description": "FL-18 kept only about a tenth of its territory, shedding Glades, Highlands, Okeechobee, Hardee, Hendry and DeSoto counties and shrinking by 80% into a compact Polk County seat. It stays Republican-leaning.", "pviNew": 8, "pviOld": 13 },
    { "year": 2022, "description": "FL-18 was rebuilt almost from scratch, adding Glades, DeSoto, Hardee, Okeechobee, Hendry and Highlands counties, taking 77% of Polk County and giving up Martin and St. Lucie counties. Florida gained a seat in the 2020 reapportionment, which shifted lines across the state. It was solidly Republican.", "pviNew": 13, "pviOld": 6 },
    { "year": 2016, "description": "FL-18's Treasure Coast lines were left unchanged by the remedial map. It remained Republican-leaning.", "pviNew": 5, "pviOld": 3 }
  ],
  "1219": [
    { "year": 2026, "description": "FL-19 gave up about a fifth of its area to FL-22 along the southwest Gulf Coast. It remains solidly Republican.", "pviNew": 14, "pviOld": 13 },
    { "year": 2022, "description": "FL-19 kept most of its previous shape, trading territory with FL-25 and FL-17 within the same counties. It was solidly Republican.", "pviNew": 13, "pviOld": 12 },
    { "year": 2016, "description": "FL-19's southwest Gulf Coast lines were left unchanged. It stayed solidly Republican.", "pviNew": 13, "pviOld": 12 }
  ],
  "1220": [
    { "year": 2026, "description": "FL-20 kept almost none of its former territory, giving up its Palm Beach County half entirely and all but 10% of its Broward share, and was rebuilt from the old FL-23. It remains safely Democratic.", "pviNew": -22, "pviOld": -25 },
    { "year": 2022, "description": "FL-20 kept most of its previous shape, trading territory with FL-23, FL-22 and FL-18 within the same counties. It was safely Democratic.", "pviNew": -25, "pviOld": -28 },
    { "year": 2016, "description": "FL-20 gave up Hendry County and concentrated in Broward, raising its share there from 44% to 72%. It remained safely Democratic.", "pviNew": -31, "pviOld": -29 }
  ],
  "1221": [
    { "year": 2026, "description": "FL-21's Palm Beach County lines were largely unchanged, with small exchanges toward FL-22 and FL-23. It stays Republican-leaning.", "pviNew": 7, "pviOld": 7 },
    { "year": 2022, "description": "FL-21 was rebuilt almost from scratch, adding Martin and St. Lucie counties. Florida gained a seat in the 2020 reapportionment, which shifted lines across the state. It leaned Republican.", "pviNew": 7, "pviOld": -8 },
    { "year": 2016, "description": "FL-21's Palm Beach County lines were left unchanged by the remedial map. It stayed solidly Democratic.", "pviNew": -9, "pviOld": -10 }
  ],
  "1222": [
    { "year": 2026, "description": "FL-22 grew more than fifteenfold in area, taking in all of Hendry County, 95% of Collier, 72% of Palm Beach and 46% of Broward — a seat now running from the Atlantic coast across the Everglades. It became a toss-up.", "pviNew": 4, "pviOld": -7 },
    { "year": 2022, "description": "FL-22 was rebuilt almost from scratch, taking 12% of Palm Beach County and dropping out of Broward County. Florida gained a seat in the 2020 reapportionment, which shifted lines across the state. It leaned Democratic.", "pviNew": -7, "pviOld": -6 },
    { "year": 2016, "description": "FL-22's Broward and Palm Beach coastal lines were left unchanged. It remained Democratic-leaning.", "pviNew": -6, "pviOld": -3 }
  ],
  "1223": [
    { "year": 2026, "description": "FL-23 shares no territory at all with its predecessor, having been rebuilt entirely from the old FL-22 across Broward and Palm Beach counties. It remains solidly Democratic.", "pviNew": -9, "pviOld": -5 },
    { "year": 2022, "description": "FL-23 was rebuilt almost from scratch, trading territory with FL-22 and FL-21 within the same counties. Florida gained a seat in the 2020 reapportionment, which shifted lines across the state. It leaned Democratic.", "pviNew": -5, "pviOld": -9 },
    { "year": 2016, "description": "FL-23's Broward and Miami-Dade coastal lines were left unchanged. It stayed solidly Democratic.", "pviNew": -11, "pviOld": -9 }
  ],
  "1224": [
    { "year": 2026, "description": "FL-24 gave up more than half its area to FL-25, drawing replacement territory from the old FL-25 and FL-26 in Miami-Dade and Broward. It stays safely Democratic.", "pviNew": -22, "pviOld": -25 },
    { "year": 2022, "description": "FL-24 kept most of its previous shape, trading territory with FL-27 and FL-23 within the same counties. It was safely Democratic.", "pviNew": -25, "pviOld": -28 },
    { "year": 2016, "description": "FL-24's Miami-Dade and Broward lines were left unchanged by the remedial map. It remained safely Democratic.", "pviNew": -34, "pviOld": -34 }
  ],
  "1225": [
    { "year": 2026, "description": "FL-25 was largely rebuilt from the old FL-23 and FL-24, cutting its share of Broward County from 17% to 6%. The reconfiguration turned a Democratic seat into a toss-up.", "pviNew": 3, "pviOld": -9 },
    { "year": 2022, "description": "FL-25 was rebuilt almost from scratch, taking 17% of Broward County, giving up Hendry County and dropping out of Collier County. Florida gained a seat in the 2020 reapportionment, which shifted lines across the state. It was solidly Democratic.", "pviNew": -9, "pviOld": 8 },
    { "year": 2016, "description": "FL-25 took in all of Hendry County and gave up its share of Broward, shifting the district inland across the Everglades. It stayed Republican-leaning.", "pviNew": 4, "pviOld": 5 }
  ],
  "1226": [
    { "year": 2026, "description": "FL-26 gave up Collier County entirely and moved north into Broward, taking 35% of it, while keeping only a fifth of its former area. It remains Republican-leaning.", "pviNew": 7, "pviOld": 8 },
    { "year": 2022, "description": "FL-26 was rebuilt almost from scratch, taking 89% of Collier County, giving up Monroe County and cutting its share of Miami-Dade County from 62% to 25%. Florida gained a seat in the 2020 reapportionment, which shifted lines across the state. It was solidly Republican.", "pviNew": 8, "pviOld": -1 },
    { "year": 2016, "description": "FL-26's Miami-Dade and Monroe county lines were left unchanged. It remained Democratic-leaning.", "pviNew": -6, "pviOld": 1 }
  ],
  "1227": [
    { "year": 2026, "description": "FL-27's Miami-Dade lines were essentially unchanged, with small exchanges toward FL-28. It stays Republican-leaning.", "pviNew": 6, "pviOld": 0 },
    { "year": 2022, "description": "FL-27 was reshaped, trading territory with FL-26 and FL-25 within the same counties. It was evenly split.", "pviNew": 0, "pviOld": -4 },
    { "year": 2016, "description": "FL-27's Miami-Dade lines were left unchanged by the remedial map. It stayed Democratic-leaning.", "pviNew": -5, "pviOld": 2 }
  ],
  "1228": [
    { "year": 2026, "description": "FL-28's southern Miami-Dade and Monroe county lines were left unchanged. It remains solidly Republican.", "pviNew": 10, "pviOld": 2 },
    { "year": 2022, "description": "FL-28 was a new seat, created when Florida gained a district in the 2020 reapportionment, built on Monroe County. It was a Republican-leaning toss-up.", "pviNew": 2 }
  ],
  "1301": [
    { "year": 2024, "description": "GA-1's south-coastal lines were essentially unchanged apart from a sliver of Evans County. It stayed solidly Republican.", "pviNew": 9, "pviOld": 9 },
    { "year": 2022, "description": "GA-1 was reshaped, adding Appling County, giving up Clinch and Echols counties and dropping out of Lowndes County. It was solidly Republican.", "pviNew": 9, "pviOld": 9 }
  ],
  "1302": [
    { "year": 2024, "description": "GA-2's southwest Georgia lines were left unchanged by the court-ordered redraw. It remained a narrowly Democratic seat.", "pviNew": -3, "pviOld": -3 },
    { "year": 2022, "description": "GA-2 kept most of its previous shape, adding Thomas County, taking 13% of Houston County and raising its share of Muscogee County from 78% to 89%. It was a Democratic-leaning toss-up.", "pviNew": -3, "pviOld": -4 }
  ],
  "1303": [
    { "year": 2024, "description": "GA-3's west-central Georgia lines were essentially unchanged. It stayed safely Republican.", "pviNew": 18, "pviOld": 18 },
    { "year": 2022, "description": "GA-3 kept most of its previous shape, adding Haralson County, taking 56% of Douglas County and cutting its share of Henry County from 32% to 15%. It was safely Republican.", "pviNew": 18, "pviOld": 16 }
  ],
  "1304": [
    { "year": 2024, "description": "GA-4 gave up Rockdale and Newton counties and part of DeKalb, taking 18% of Gwinnett County in exchange and losing more than half its old area. It remained safely Democratic.", "pviNew": -27, "pviOld": -27 },
    { "year": 2022, "description": "GA-4 was reshaped, raising its share of DeKalb County from 59% to 78%, cutting its share of Newton County from 45% to 24% and dropping out of Gwinnett County. It was safely Democratic.", "pviNew": -27, "pviOld": -27 }
  ],
  "1305": [
    { "year": 2024, "description": "GA-5 moved south into Clayton County, raising its share there from 15% to 47%, while its share of Fulton County fell from 32% to 18%. It stayed safely Democratic.", "pviNew": -35, "pviOld": -32 },
    { "year": 2022, "description": "GA-5 was reshaped, cutting its share of Clayton County from 36% to 15%. It was safely Democratic.", "pviNew": -32, "pviOld": -36 }
  ],
  "1306": [
    { "year": 2024, "description": "GA-6 shares no territory at all with its predecessor. The old north-suburban seat built on Forsyth, Dawson and Cherokee counties was replaced by a west metro Atlanta district spanning Douglas County, half of Fulton, a third of Cobb and part of Fayette — the additional majority-Black district the court ordered. It flipped from solidly Republican to safely Democratic.", "pviNew": -22, "pviOld": 11 },
    { "year": 2022, "description": "GA-6 was reshaped, adding Dawson and Forsyth counties, taking 31% of Cherokee County and dropping out of DeKalb County. It was solidly Republican.", "pviNew": 11, "pviOld": -1 }
  ],
  "1307": [
    { "year": 2024, "description": "GA-7 moved north, giving up Gwinnett County — 65% of it — for Forsyth, Dawson and Lumpkin counties plus shares of Cherokee, Hall and Fulton. Only a tenth of its old area carried over, and it flipped from solidly Democratic to solidly Republican.", "pviNew": 13, "pviOld": -10 },
    { "year": 2022, "description": "GA-7 was substantially redrawn, dropping out of Forsyth County. It was solidly Democratic.", "pviNew": -10, "pviOld": 2 }
  ],
  "1308": [
    { "year": 2024, "description": "GA-8's south-central Georgia lines were left unchanged. It stayed safely Republican.", "pviNew": 16, "pviOld": 16 },
    { "year": 2022, "description": "GA-8 kept most of its previous shape, adding Crisp, Jeff Davis, Clinch, Echols, Coffee and Baldwin counties, taking in the rest of Lowndes County and giving up Thomas County. It was safely Republican.", "pviNew": 16, "pviOld": 15 }
  ],
  "1309": [
    { "year": 2024, "description": "GA-9 took Jackson County and a larger share of Gwinnett while giving up Hart, Franklin and Lumpkin counties and part of Hall. It remained safely Republican.", "pviNew": 20, "pviOld": 22 },
    { "year": 2022, "description": "GA-9 was reshaped, taking 29% of Gwinnett County, giving up Elbert, Madison, Dawson and Jackson counties and dropping out of Forsyth County. It was safely Republican.", "pviNew": 22, "pviOld": 30 }
  ],
  "1310": [
    { "year": 2024, "description": "GA-10 added Hart and Franklin counties and a slice of Gwinnett, giving up Jackson County. It stayed solidly Republican.", "pviNew": 14, "pviOld": 15 },
    { "year": 2022, "description": "GA-10 was substantially redrawn, adding Elbert, Madison and Jackson counties, taking in the rest of Clarke County and raising its share of Henry County from 34% to 57%. It was safely Republican.", "pviNew": 15, "pviOld": 13 }
  ],
  "1311": [
    { "year": 2024, "description": "GA-11 took Gordon County and trimmed its share of Cobb, growing in northwest Georgia. It remained solidly Republican.", "pviNew": 14, "pviOld": 11 },
    { "year": 2022, "description": "GA-11 was reshaped, adding Pickens County and cutting its share of Cherokee County from 99% to 69%. It was solidly Republican.", "pviNew": 11, "pviOld": 12 }
  ],
  "1312": [
    { "year": 2024, "description": "GA-12's east Georgia lines were essentially unchanged. It stayed solidly Republican.", "pviNew": 8, "pviOld": 8 },
    { "year": 2022, "description": "GA-12 was reshaped, adding McDuffie, Glascock, Washington, Jefferson, Lincoln and Warren counties and one more, taking 70% of Wilkes County and taking in the rest of Columbia County. It was solidly Republican.", "pviNew": 8, "pviOld": 9 }
  ],
  "1313": [
    { "year": 2024, "description": "GA-13 kept only about a quarter of its old area: in came Rockdale County, 36% of Gwinnett and part of Newton, while its Douglas, Fulton and Cobb county territory went to the rebuilt GA-6. It remained safely Democratic.", "pviNew": -17, "pviOld": -28 },
    { "year": 2022, "description": "GA-13 was reshaped, raising its share of Clayton County from 59% to 83% and cutting its share of Douglas County from 100% to 44%. It was safely Democratic.", "pviNew": -28, "pviOld": -23 }
  ],
  "1314": [
    { "year": 2024, "description": "GA-14 gave up Gordon County and took a slightly larger share of Cobb. It stayed safely Republican.", "pviNew": 22, "pviOld": 22 },
    { "year": 2022, "description": "GA-14 kept most of its previous shape, taking 15% of Cobb County, giving up Haralson County and dropping out of Pickens County. It was safely Republican.", "pviNew": 22, "pviOld": 28 }
  ],
  "1501": [
    { "year": 2022, "description": "HI-1 kept most of its previous shape, trading territory with HI-2 within the same counties. It was solidly Democratic.", "pviNew": -14, "pviOld": -14 }
  ],
  "1502": [
    { "year": 2022, "description": "HI-2 kept most of its previous shape, trading territory with HI-1 within the same counties. It was solidly Democratic.", "pviNew": -14, "pviOld": -15 }
  ],
  "1601": [
    { "year": 2022, "description": "ID-1 kept most of its previous shape, trading territory with ID-2 within the same counties. It was safely Republican.", "pviNew": 22, "pviOld": 22 }
  ],
  "1602": [
    { "year": 2022, "description": "ID-2 kept most of its previous shape, trading territory with ID-1 within the same counties. It was solidly Republican.", "pviNew": 14, "pviOld": 15 }
  ],
  "1701": [
    { "year": 2022, "description": "IL-1 was reshaped, raising its share of Will County from 17% to 52% and taking 14% of Kankakee County. It was safely Democratic.", "pviNew": -20, "pviOld": -25 }
  ],
  "1702": [
    { "year": 2022, "description": "IL-2 was reshaped, adding Iroquois County, taking 90% of Ford County and taking 71% of Vermilion County. It was safely Democratic.", "pviNew": -19, "pviOld": -28 }
  ],
  "1703": [
    { "year": 2022, "description": "IL-3 was rebuilt almost from scratch, taking 30% of DuPage County and dropping out of Cook County. Illinois lost a seat in the 2020 reapportionment, which shifted lines across the state. It was safely Democratic.", "pviNew": -20, "pviOld": -6 }
  ],
  "1704": [
    { "year": 2022, "description": "IL-4 was reshaped, trading territory with IL-3, IL-5 and IL-6 within the same counties. Illinois lost a seat in the 2020 reapportionment, which shifted lines across the state. It was safely Democratic.", "pviNew": -22, "pviOld": -33 }
  ],
  "1705": [
    { "year": 2022, "description": "IL-5 was substantially redrawn, trading territory with IL-6, IL-9 and IL-8 within the same counties. Illinois lost a seat in the 2020 reapportionment, which shifted lines across the state. It was safely Democratic.", "pviNew": -18, "pviOld": -22 }
  ],
  "1706": [
    { "year": 2022, "description": "IL-6 was rebuilt almost from scratch, dropping out of Kane County and cutting its share of DuPage County from 42% to 25%. Illinois lost a seat in the 2020 reapportionment, which shifted lines across the state. It was a Democratic-leaning toss-up.", "pviNew": -3, "pviOld": -3 }
  ],
  "1707": [
    { "year": 2022, "description": "IL-7 kept most of its previous shape, trading territory with IL-4 and IL-5 within the same counties. It was safely Democratic.", "pviNew": -36, "pviOld": -37 }
  ],
  "1708": [
    { "year": 2022, "description": "IL-8 was reshaped, taking 26% of Kane County. Illinois lost a seat in the 2020 reapportionment, which shifted lines across the state. It leaned Democratic.", "pviNew": -6, "pviOld": -9 }
  ],
  "1709": [
    { "year": 2022, "description": "IL-9 was reshaped, trading territory with IL-6, IL-10 and IL-14 within the same counties. Illinois lost a seat in the 2020 reapportionment, which shifted lines across the state. It was safely Democratic.", "pviNew": -19, "pviOld": -21 }
  ],
  "1710": [
    { "year": 2022, "description": "IL-10 kept most of its previous shape, raising its share of Lake County from 55% to 79% and taking 22% of McHenry County. It was solidly Democratic.", "pviNew": -11, "pviOld": -14 }
  ],
  "1711": [
    { "year": 2022, "description": "IL-11 was substantially redrawn, raising its share of Kane County from 7% to 59%, taking 48% of McHenry County and dropping out of Will County. Illinois lost a seat in the 2020 reapportionment, which shifted lines across the state. It leaned Democratic.", "pviNew": -5, "pviOld": -11 }
  ],
  "1712": [
    { "year": 2022, "description": "IL-12 kept most of its previous shape, adding 22 whole counties, among them Saline, Hamilton and Richland counties, taking 52% of Coles County and cutting its share of St. Clair County from 100% to 81%. It was safely Republican.", "pviNew": 24, "pviOld": 9 }
  ],
  "1713": [
    { "year": 2022, "description": "IL-13 was substantially redrawn, raising its share of Sangamon County from 11% to 48%, taking 19% of St. Clair County and giving up De Witt, Jersey, Montgomery, Calhoun, Greene and Christian counties. Illinois lost a seat in the 2020 reapportionment, which shifted lines across the state. It was a Democratic-leaning toss-up.", "pviNew": -3, "pviOld": 4 }
  ],
  "1714": [
    { "year": 2022, "description": "IL-14 was substantially redrawn, taking 61% of LaSalle County, raising its share of DeKalb County from 25% to 70% and dropping out of McHenry County. Illinois lost a seat in the 2020 reapportionment, which shifted lines across the state. It leaned Democratic.", "pviNew": -4, "pviOld": 2 }
  ],
  "1715": [
    { "year": 2022, "description": "IL-15 was substantially redrawn, adding 18 whole counties, among them Logan, Scott and De Witt counties, taking 88% of McDonough County and taking 73% of Warren County. Illinois lost a seat in the 2020 reapportionment, which shifted lines across the state. It was safely Republican.", "pviNew": 22, "pviOld": 26 }
  ],
  "1716": [
    { "year": 2022, "description": "IL-16 was substantially redrawn, adding Marshall, Jo Daviess and Woodford counties, taking 86% of McLean County and taking 85% of Henry County. Illinois lost a seat in the 2020 reapportionment, which shifted lines across the state. It was solidly Republican.", "pviNew": 13, "pviOld": 10 }
  ],
  "1717": [
    { "year": 2022, "description": "IL-17 was substantially redrawn, raising its share of Tazewell County from 11% to 46%, raising its share of Peoria County from 12% to 40% and giving up Jo Daviess and Henderson counties. Illinois lost a seat in the 2020 reapportionment, which shifted lines across the state. It was a Democratic-leaning toss-up.", "pviNew": -2, "pviOld": 2 }
  ],
  "1801": [
    { "year": 2022, "description": "IN-1 kept most of its previous shape, trading territory with IN-2 within the same counties. It was a Democratic-leaning toss-up.", "pviNew": -3, "pviOld": -4 }
  ],
  "1802": [
    { "year": 2022, "description": "IN-2 kept most of its previous shape, taking 58% of Cass County and raising its share of Kosciusko County from 63% to 81%. It was solidly Republican.", "pviNew": 14, "pviOld": 13 }
  ],
  "1803": [
    { "year": 2022, "description": "IN-3 kept most of its previous shape, taking in the rest of Blackford County, taking 44% of Randolph County and cutting its share of Kosciusko County from 37% to 19%. It was safely Republican.", "pviNew": 18, "pviOld": 19 }
  ],
  "1804": [
    { "year": 2022, "description": "IN-4 kept most of its previous shape, taking in the rest of Morgan County, taking in the rest of Boone County and dropping out of Howard County. It was safely Republican.", "pviNew": 18, "pviOld": 18 }
  ],
  "1805": [
    { "year": 2022, "description": "IN-5 kept most of its previous shape, adding Delaware County, taking in the rest of Howard County and dropping out of Blackford County. It was solidly Republican.", "pviNew": 11, "pviOld": 5 }
  ],
  "1806": [
    { "year": 2022, "description": "IN-6 was substantially redrawn, adding Johnson County, taking 31% of Marion County and giving up 9 whole counties, among them Jennings, Decatur and Ohio counties. It was safely Republican.", "pviNew": 19, "pviOld": 22 }
  ],
  "1807": [
    { "year": 2022, "description": "IN-7 was reshaped, trading territory with IN-5 within the same counties. It was safely Democratic.", "pviNew": -19, "pviOld": -11 }
  ],
  "1808": [
    { "year": 2022, "description": "IN-8 kept most of its previous shape, adding Orange County, taking in the rest of Crawford County and taking 53% of Fountain County. It was safely Republican.", "pviNew": 19, "pviOld": 19 }
  ],
  "1809": [
    { "year": 2022, "description": "IN-9 was reshaped, adding 8 whole counties, among them Jennings, Decatur and Ohio counties, taking in the rest of Scott County and taking 28% of Bartholomew County. It was safely Republican.", "pviNew": 16, "pviOld": 15 }
  ],
  "1901": [
    { "year": 2022, "description": "IA-1 was rebuilt almost from scratch, adding 17 whole counties, among them Cedar, Mahaska and Marion counties and giving up 17 whole counties, among them Black Hawk, Howard and Marshall counties. It was a Republican-leaning toss-up.", "pviNew": 3, "pviOld": 4 }
  ],
  "1902": [
    { "year": 2022, "description": "IA-2 was rebuilt almost from scratch, adding 22 whole counties, among them Black Hawk, Howard and Delaware counties and giving up 24 whole counties, among them Wapello, Cedar and Wayne counties. It leaned Republican.", "pviNew": 4, "pviOld": 4 }
  ],
  "1903": [
    { "year": 2022, "description": "IA-3 was reshaped, adding 9 whole counties, among them Wapello, Wayne and Greene counties and giving up Pottawattamie, Mills, Warren and Fremont counties. It was a Republican-leaning toss-up.", "pviNew": 3, "pviOld": 3 }
  ],
  "1904": [
    { "year": 2022, "description": "IA-4 was reshaped, adding Marshall, Pottawattamie, Mills and Fremont counties and giving up Hardin, Cerro Gordo, Greene, Grundy, Chickasaw and Butler counties and one more. It was safely Republican.", "pviNew": 16, "pviOld": 16 }
  ],
  "2001": [
    { "year": 2022, "description": "KS-1 kept most of its previous shape, adding Jefferson County, taking 87% of Jackson County and taking in the rest of Marshall County. It was safely Republican.", "pviNew": 18, "pviOld": 24 }
  ],
  "2002": [
    { "year": 2022, "description": "KS-2 was reshaped, adding Marion, Chase, Lyon, Morris, Wabaunsee and Geary counties, taking 60% of Wyandotte County and giving up Franklin, Anderson and Jefferson counties. It was solidly Republican.", "pviNew": 11, "pviOld": 10 }
  ],
  "2003": [
    { "year": 2022, "description": "KS-3 kept most of its previous shape, adding Franklin and Anderson counties, taking in the rest of Miami County and cutting its share of Wyandotte County from 100% to 40%. It was a Republican-leaning toss-up.", "pviNew": 1, "pviOld": -1 }
  ],
  "2004": [
    { "year": 2022, "description": "KS-4 kept most of its previous shape, raising its share of Pawnee County from 21% to 54%. It was solidly Republican.", "pviNew": 14, "pviOld": 15 }
  ],
  "2101": [
    { "year": 2022, "description": "KY-1 kept most of its previous shape, adding Boyle and Franklin counties, taking in the rest of Washington County and taking 47% of Anderson County. It was safely Republican.", "pviNew": 24, "pviOld": 26 }
  ],
  "2102": [
    { "year": 2022, "description": "KY-2 was reshaped, adding Muhlenberg, Ohio and McLean counties, taking 20% of Jefferson County and giving up Boyle, Garrard and Mercer counties. It was safely Republican.", "pviNew": 21, "pviOld": 22 }
  ],
  "2103": [
    { "year": 2022, "description": "KY-3 kept most of its previous shape, trading territory with KY-4 within the same counties. It was solidly Democratic.", "pviNew": -9, "pviOld": -8 }
  ],
  "2104": [
    { "year": 2022, "description": "KY-4 kept most of its previous shape, adding Robertson County, taking in the rest of Spencer County and taking 47% of Nelson County. It was safely Republican.", "pviNew": 19, "pviOld": 19 }
  ],
  "2105": [
    { "year": 2022, "description": "KY-5 kept most of its previous shape, adding Wolfe and Menifee counties, taking 49% of Bath County and taking in the rest of Boyd County. It was safely Republican.", "pviNew": 32, "pviOld": 33 }
  ],
  "2106": [
    { "year": 2022, "description": "KY-6 was reshaped, adding Garrard and Mercer counties, taking in the rest of Jessamine County and giving up Wolfe, Franklin, Menifee and Robertson counties. It was solidly Republican.", "pviNew": 9, "pviOld": 8 }
  ],
  "2201": [
    { "year": 2026, "description": "LA-1 moved onto the bayou coast, taking 45% of Terrebonne Parish while giving up its shares of Livingston, Ascension and St. Charles and cutting its share of Orleans from 78% to 60%. It remains safely Republican.", "pviNew": 20, "pviOld": 22 },
    { "year": 2024, "description": "LA-1 extended west along the river, taking 36% of Livingston and 34% of Ascension parishes and raising its share of Orleans from 47% to 78%, while giving up Terrebonne Parish. It remained safely Republican.", "pviNew": 22, "pviOld": 23 },
    { "year": 2022, "description": "LA-1 was redrawn, cutting its share of Terrebonne Parish from 71% to 41%. It was safely Republican.", "pviNew": 23, "pviOld": 22 }
  ],
  "2202": [
    { "year": 2026, "description": "LA-2 halved in area and concentrated on New Orleans and Baton Rouge: its share of Orleans Parish rose from 22% to 40% and it picked up slices of East and West Baton Rouge, while giving up Assumption Parish and most of Iberville, St. John the Baptist and Ascension. It stays the state's one safely Democratic seat.", "pviNew": -25, "pviOld": -16 },
    { "year": 2024, "description": "LA-2 moved up the Mississippi corridor, absorbing Iberville, Assumption and St. John the Baptist parishes and more of Ascension, while its share of Orleans Parish fell from 53% to 22%. It stayed safely Democratic.", "pviNew": -16, "pviOld": -25 },
    { "year": 2022, "description": "LA-2 was redrawn, trading territory with LA-6 and LA-1 within the same parishes. It was safely Democratic.", "pviNew": -25, "pviOld": -25 }
  ],
  "2203": [
    { "year": 2026, "description": "LA-3 took in all of Lafayette Parish and half of St. Landry while giving up Lafourche and reducing its shares of Terrebonne and St. Martin. It remains safely Republican.", "pviNew": 18, "pviOld": 24 },
    { "year": 2024, "description": "LA-3 shifted east onto the bayou coast, taking all of Terrebonne and St. Mary parishes and nearly all of St. Martin, while giving up most of Calcasieu — down from 100% to 27% — and part of Lafayette. It remained safely Republican.", "pviNew": 24, "pviOld": 21 },
    { "year": 2022, "description": "LA-3 was redrawn, cutting its share of St. Martin Parish from 98% to 73% and cutting its share of St. Mary Parish from 99% to 80%. It was safely Republican.", "pviNew": 21, "pviOld": 21 }
  ],
  "2204": [
    { "year": 2026, "description": "LA-4 consolidated in the northwest corner, taking in all of Caddo, De Soto, Natchitoches and Red River parishes while giving up Lincoln, Jackson, Winn and Grant and its shares of Ouachita and Rapides. It stays safely Republican.", "pviNew": 17, "pviOld": 27 },
    { "year": 2024, "description": "LA-4 swung east and south, adding Jackson, Lincoln and Winn parishes, 73% of Calcasieu and shares of Ouachita and Rapides, while giving up Natchitoches and St. Landry parishes and part of De Soto. It stayed safely Republican.", "pviNew": 27, "pviOld": 14 },
    { "year": 2022, "description": "LA-4 was redrawn, taking in the rest of St. Landry Parish and taking 37% of Grant Parish. It was solidly Republican.", "pviNew": 14, "pviOld": 14 }
  ],
  "2205": [
    { "year": 2026, "description": "LA-5 expanded across north and central Louisiana, adding Lincoln, Jackson, Winn, Grant and Ouachita parishes, nearly all of Rapides and Avoyelles and half of St. Landry, while giving up Livingston and its share of East Baton Rouge. It remains safely Republican.", "pviNew": 17, "pviOld": 19 },
    { "year": 2024, "description": "LA-5 moved south toward Baton Rouge, taking 64% of Livingston and 46% of East Baton Rouge parishes while giving up Jackson, Lincoln, Winn and Rapides parishes and most of Ouachita and Avoyelles. It remained safely Republican.", "pviNew": 19, "pviOld": 17 },
    { "year": 2022, "description": "LA-5 was redrawn, adding Pointe Coupee Parish, taking in the rest of St. Helena Parish and taking in the rest of East Feliciana Parish. It was safely Republican.", "pviNew": 17, "pviOld": 17 }
  ],
  "2206": [
    { "year": 2026, "description": "LA-6 kept less than a fifth of its territory: the diagonal district that had run from Shreveport to Baton Rouge was replaced by a compact southeastern seat built on Livingston, Assumption, Ascension and Iberville parishes with 87% of East Baton Rouge. The state's second majority-Black district was dismantled, and the seat went from solidly Democratic to safely Republican.", "pviNew": 16, "pviOld": -8 },
    { "year": 2024, "description": "LA-6 was rebuilt almost entirely — barely a tenth of its old area survived — into a diagonal district running from Shreveport to Baton Rouge, taking Natchitoches, St. Landry and Pointe Coupee parishes plus shares of De Soto, Rapides, Avoyelles, Lafayette and Caddo. It gave up the Baton Rouge suburbs and the bayou parishes, and flipped from safely Republican to solidly Democratic as the state's second majority-Black district.", "pviNew": -8, "pviOld": 19 },
    { "year": 2022, "description": "LA-6 was redrawn, raising its share of Terrebonne Parish from 29% to 59%, taking 26% of St. Martin Parish and giving up Pointe Coupee Parish. It was safely Republican.", "pviNew": 19, "pviOld": 18 }
  ],
  "2301": [
    { "year": 2022, "description": "ME-1 kept most of its previous shape, trading territory with ME-2 within the same counties. It was solidly Democratic.", "pviNew": -9, "pviOld": -8 }
  ],
  "2302": [
    { "year": 2022, "description": "ME-2 kept most of its previous shape, trading territory with ME-1 within the same counties. It leaned Republican.", "pviNew": 6, "pviOld": 6 }
  ],
  "2401": [
    { "year": 2022, "description": "MD-1 kept most of its previous shape, taking in the rest of Harford County and dropping out of Carroll County. It was solidly Republican.", "pviNew": 11, "pviOld": 14 }
  ],
  "2402": [
    { "year": 2022, "description": "MD-2 was substantially redrawn, taking 90% of Carroll County, raising its share of Baltimore County from 30% to 66% and dropping out of the city of Baltimore. It leaned Democratic.", "pviNew": -7, "pviOld": -13 }
  ],
  "2403": [
    { "year": 2022, "description": "MD-3 was reshaped, taking in the rest of Howard County, raising its share of Anne Arundel County from 27% to 52% and dropping out of the city of Baltimore. It was solidly Democratic.", "pviNew": -10, "pviOld": -16 }
  ],
  "2404": [
    { "year": 2022, "description": "MD-4 was substantially redrawn, dropping out of Anne Arundel County. It was safely Democratic.", "pviNew": -40, "pviOld": -29 }
  ],
  "2405": [
    { "year": 2022, "description": "MD-5 kept most of its previous shape, raising its share of Anne Arundel County from 31% to 48%. It was safely Democratic.", "pviNew": -15, "pviOld": -16 }
  ],
  "2406": [
    { "year": 2022, "description": "MD-6 kept most of its previous shape, taking in the rest of Frederick County. It was a Democratic-leaning toss-up.", "pviNew": -2, "pviOld": -8 }
  ],
  "2407": [
    { "year": 2022, "description": "MD-7 was rebuilt almost from scratch, taking in the rest of the city of Baltimore, dropping out of Howard County and cutting its share of Baltimore County from 41% to 8%. It was safely Democratic.", "pviNew": -30, "pviOld": -27 }
  ],
  "2408": [
    { "year": 2022, "description": "MD-8 was rebuilt almost from scratch, raising its share of Montgomery County from 35% to 55%, dropping out of Frederick County and dropping out of Carroll County. It was safely Democratic.", "pviNew": -29, "pviOld": -17 }
  ],
  "2501": [
    { "year": 2022, "description": "MA-1 kept most of its previous shape, cutting its share of Franklin County from 45% to 13%. It was solidly Democratic.", "pviNew": -9, "pviOld": -10 }
  ],
  "2502": [
    { "year": 2022, "description": "MA-2 kept most of its previous shape, raising its share of Franklin County from 55% to 87%. It was solidly Democratic.", "pviNew": -13, "pviOld": -10 }
  ],
  "2503": [
    { "year": 2022, "description": "MA-3 kept most of its previous shape, trading territory with MA-6 and MA-2 within the same counties. It was solidly Democratic.", "pviNew": -11, "pviOld": -12 }
  ],
  "2504": [
    { "year": 2022, "description": "MA-4 kept most of its previous shape, trading territory with MA-2, MA-9 and MA-5 within the same counties. It was solidly Democratic.", "pviNew": -12, "pviOld": -13 }
  ],
  "2505": [
    { "year": 2022, "description": "MA-5 was reshaped, trading territory with MA-4, MA-3 and MA-7 within the same counties. It was safely Democratic.", "pviNew": -23, "pviOld": -23 }
  ],
  "2506": [
    { "year": 2022, "description": "MA-6 kept most of its previous shape, trading territory with MA-3 within the same counties. It was solidly Democratic.", "pviNew": -11, "pviOld": -10 }
  ],
  "2507": [
    { "year": 2022, "description": "MA-7 was reshaped, cutting its share of Suffolk County from 77% to 55%. It was safely Democratic.", "pviNew": -35, "pviOld": -35 }
  ],
  "2508": [
    { "year": 2022, "description": "MA-8 was reshaped, raising its share of Suffolk County from 9% to 25%. It was safely Democratic.", "pviNew": -15, "pviOld": -14 }
  ],
  "2509": [
    { "year": 2022, "description": "MA-9 kept most of its previous shape, trading territory with MA-8 within the same counties. It leaned Democratic.", "pviNew": -6, "pviOld": -6 }
  ],
  "2601": [
    { "year": 2022, "description": "MI-1 kept most of its previous shape, adding Ogemaw, Roscommon, Arenac, Missaukee and Iosco counties, taking 22% of Wexford County and giving up Manistee County. It was solidly Republican.", "pviNew": 13, "pviOld": 12 }
  ],
  "2602": [
    { "year": 2022, "description": "MI-2 was reshaped, adding 10 whole counties, among them Isabella, Manistee and Clare counties, taking 78% of Wexford County and taking in the rest of Mason County. It was safely Republican.", "pviNew": 16, "pviOld": 9 }
  ],
  "2603": [
    { "year": 2022, "description": "MI-3 was rebuilt almost from scratch, taking 49% of Ottawa County, taking 28% of Muskegon County and giving up Ionia, Barry and Calhoun counties. Michigan lost a seat in the 2020 reapportionment, which shifted lines across the state. It was a Democratic-leaning toss-up.", "pviNew": -1, "pviOld": 5 }
  ],
  "2604": [
    { "year": 2022, "description": "MI-4 was rebuilt almost from scratch, adding Van Buren and Allegan counties, taking 75% of Kalamazoo County and taking 44% of Ottawa County. Michigan lost a seat in the 2020 reapportionment, which shifted lines across the state. It leaned Republican.", "pviNew": 5, "pviOld": 14 }
  ],
  "2605": [
    { "year": 2022, "description": "MI-5 was rebuilt almost from scratch, adding Branch, Jackson, St. Joseph, Hillsdale, Cass and Lenawee counties and one more, taking 80% of Calhoun County and taking 78% of Berrien County. Michigan lost a seat in the 2020 reapportionment, which shifted lines across the state. It was safely Republican.", "pviNew": 15, "pviOld": -1 }
  ],
  "2606": [
    { "year": 2022, "description": "MI-6 was rebuilt almost from scratch, adding Washtenaw County, taking 40% of Wayne County and giving up Kalamazoo, St. Joseph, Cass, Van Buren, Berrien and Allegan counties. Michigan lost a seat in the 2020 reapportionment, which shifted lines across the state. It was solidly Democratic.", "pviNew": -11, "pviOld": 5 }
  ],
  "2607": [
    { "year": 2022, "description": "MI-7 was rebuilt almost from scratch, adding Clinton, Ingham, Livingston and Shiawassee counties, giving up Branch, Hillsdale, Lenawee, Monroe and Jackson counties and dropping out of Washtenaw County. Michigan lost a seat in the 2020 reapportionment, which shifted lines across the state. It was a Republican-leaning toss-up.", "pviNew": 2, "pviOld": 10 }
  ],
  "2608": [
    { "year": 2022, "description": "MI-8 was rebuilt almost from scratch, adding Saginaw, Bay and Genesee counties, taking 66% of Midland County and giving up Livingston and Ingham counties. Michigan lost a seat in the 2020 reapportionment, which shifted lines across the state. It was a Republican-leaning toss-up.", "pviNew": 1, "pviOld": 4 }
  ],
  "2609": [
    { "year": 2022, "description": "MI-9 was rebuilt almost from scratch, adding Lapeer, Sanilac, St. Clair, Huron and Tuscola counties, raising its share of Oakland County from 6% to 45% and raising its share of Macomb County from 27% to 60%. Michigan lost a seat in the 2020 reapportionment, which shifted lines across the state. It was safely Republican.", "pviNew": 19, "pviOld": -4 }
  ],
  "2610": [
    { "year": 2022, "description": "MI-10 was rebuilt almost from scratch, giving up Lapeer, Sanilac, St. Clair and Huron counties, dropping out of Tuscola County and cutting its share of Macomb County from 73% to 39%. Michigan lost a seat in the 2020 reapportionment, which shifted lines across the state. It was a Republican-leaning toss-up.", "pviNew": 3, "pviOld": 18 }
  ],
  "2611": [
    { "year": 2022, "description": "MI-11 was substantially redrawn, dropping out of Wayne County. Michigan lost a seat in the 2020 reapportionment, which shifted lines across the state. It leaned Democratic.", "pviNew": -7, "pviOld": 2 }
  ],
  "2612": [
    { "year": 2022, "description": "MI-12 was rebuilt almost from scratch, dropping out of Washtenaw County and cutting its share of Wayne County from 42% to 24%. Michigan lost a seat in the 2020 reapportionment, which shifted lines across the state. It was safely Democratic.", "pviNew": -23, "pviOld": -13 }
  ],
  "2613": [
    { "year": 2022, "description": "MI-13 was substantially redrawn, trading territory with MI-14 and MI-12 within the same counties. Michigan lost a seat in the 2020 reapportionment, which shifted lines across the state. It was safely Democratic.", "pviNew": -23, "pviOld": -29 }
  ],
  "2701": [
    { "year": 2022, "description": "MN-1 kept most of its previous shape, adding Wabasha and Goodhue counties, giving up Le Sueur County and cutting its share of Brown County from 99% to 62%. It leaned Republican.", "pviNew": 7, "pviOld": 8 }
  ],
  "2702": [
    { "year": 2022, "description": "MN-2 was substantially redrawn, adding Le Sueur County, raising its share of Rice County from 34% to 57% and giving up Wabasha and Goodhue counties. It was a Democratic-leaning toss-up.", "pviNew": -1, "pviOld": 0 }
  ],
  "2703": [
    { "year": 2022, "description": "MN-3 kept most of its previous shape, dropping out of Carver County. It was solidly Democratic.", "pviNew": -8, "pviOld": -6 }
  ],
  "2704": [
    { "year": 2022, "description": "MN-4 kept most of its previous shape, trading territory with MN-5 and MN-2 within the same counties. It was safely Democratic.", "pviNew": -17, "pviOld": -16 }
  ],
  "2705": [
    { "year": 2022, "description": "MN-5 kept most of its previous shape, trading territory with MN-3 and MN-4 within the same counties. It was safely Democratic.", "pviNew": -30, "pviOld": -29 }
  ],
  "2706": [
    { "year": 2022, "description": "MN-6 was reshaped, taking in the rest of Carver County, dropping out of Washington County and cutting its share of Stearns County from 43% to 19%. It was solidly Republican.", "pviNew": 12, "pviOld": 14 }
  ],
  "2707": [
    { "year": 2022, "description": "MN-7 was reshaped, adding Wadena and Morrison counties, taking 38% of Brown County and taking in the rest of Cottonwood County. It was safely Republican.", "pviNew": 19, "pviOld": 17 }
  ],
  "2708": [
    { "year": 2022, "description": "MN-8 kept most of its previous shape, adding Mahnomen, Clearwater and Lake of the Woods counties, taking in the rest of Beltrami County and taking 40% of Washington County. It was solidly Republican.", "pviNew": 8, "pviOld": 10 }
  ],
  "2801": [
    { "year": 2022, "description": "MS-1 kept most of its previous shape, giving up Winston County. It was safely Republican.", "pviNew": 18, "pviOld": 18 }
  ],
  "2802": [
    { "year": 2022, "description": "MS-2 kept most of its previous shape, adding Amite, Wilkinson, Franklin and Adams counties. It was solidly Democratic.", "pviNew": -11, "pviOld": -13 }
  ],
  "2803": [
    { "year": 2022, "description": "MS-3 was reshaped, adding Marion and Winston counties, taking in the rest of Clarke County and taking 10% of Jones County. It was safely Republican.", "pviNew": 15, "pviOld": 13 }
  ],
  "2804": [
    { "year": 2022, "description": "MS-4 kept most of its previous shape, giving up Marion County, dropping out of Clarke County and cutting its share of Jones County from 100% to 90%. It was safely Republican.", "pviNew": 22, "pviOld": 22 }
  ],
  "2901": [
    { "year": 2022, "description": "MO-1 kept most of its previous shape, trading territory with MO-2 within the same counties. It was safely Democratic.", "pviNew": -27, "pviOld": -29 }
  ],
  "2902": [
    { "year": 2022, "description": "MO-2 was reshaped, adding Franklin County, taking 77% of Warren County and raising its share of St. Charles County from 16% to 39%. It leaned Republican.", "pviNew": 7, "pviOld": 4 }
  ],
  "2903": [
    { "year": 2022, "description": "MO-3 was reshaped, adding Cooper, Washington, Moniteau and Crawford counties, taking 42% of Boone County and raising its share of Jefferson County from 34% to 49%. It was safely Republican.", "pviNew": 16, "pviOld": 21 }
  ],
  "2904": [
    { "year": 2022, "description": "MO-4 was reshaped, adding Lafayette, Polk and Saline counties, taking 25% of Jackson County and raising its share of Camden County from 70% to 93%. It was safely Republican.", "pviNew": 23, "pviOld": 20 }
  ],
  "2905": [
    { "year": 2022, "description": "MO-5 was rebuilt almost from scratch, raising its share of Clay County from 10% to 20%, giving up Ray, Lafayette and Saline counties and cutting its share of Jackson County from 70% to 57%. It was solidly Democratic.", "pviNew": -11, "pviOld": -7 }
  ],
  "2906": [
    { "year": 2022, "description": "MO-6 kept most of its previous shape, adding Lincoln, Randolph and Ray counties, taking in the rest of Audrain County and cutting its share of Jackson County from 30% to 19%. It was safely Republican.", "pviNew": 21, "pviOld": 18 }
  ],
  "2907": [
    { "year": 2022, "description": "MO-7 kept most of its previous shape, raising its share of Webster County from 18% to 42% and giving up Polk County. It was safely Republican.", "pviNew": 24, "pviOld": 24 }
  ],
  "2908": [
    { "year": 2022, "description": "MO-8 kept most of its previous shape, giving up Washington and Crawford counties and cutting its share of Jefferson County from 61% to 49%. It was safely Republican.", "pviNew": 28, "pviOld": 30 }
  ],
  "3001": [
    { "year": 2022, "description": "MT-1 was a new seat, created when Montana gained a district in the 2020 reapportionment, built on Beaverhead, Ravalli, Flathead, Sanders, Lincoln and Gallatin counties. It leaned Republican.", "pviNew": 6, "pviOld": 11 }
  ],
  "3002": [
    { "year": 2022, "description": "MT-2 was a new seat, created when Montana gained a district in the 2020 reapportionment, built on Garfield, Liberty, Golden Valley, Wheatland, Lewis and Clark and Petroleum counties. It was safely Republican.", "pviNew": 16 }
  ],
  "3101": [
    { "year": 2022, "description": "NE-1 was reshaped, raising its share of Sarpy County from 22% to 39%, giving up Saunders, Otoe, Washington, Thurston and Burt counties and cutting its share of Polk County from 99% to 35%. It was solidly Republican.", "pviNew": 9, "pviOld": 11 }
  ],
  "3102": [
    { "year": 2022, "description": "NE-2 kept most of its previous shape, adding Saunders County and cutting its share of Sarpy County from 78% to 61%. It was evenly split.", "pviNew": 0, "pviOld": 1 }
  ],
  "3103": [
    { "year": 2022, "description": "NE-3 kept most of its previous shape, adding Otoe, Washington, Thurston and Burt counties and taking 65% of Polk County. It was safely Republican.", "pviNew": 29, "pviOld": 30 }
  ],
  "3201": [
    { "year": 2022, "description": "NV-1 was substantially redrawn, taking 13% of Clark County. It was a Democratic-leaning toss-up.", "pviNew": -3, "pviOld": -12 }
  ],
  "3202": [
    { "year": 2022, "description": "NV-2 kept most of its previous shape, adding White Pine County and raising its share of Lyon County from 49% to 65%. It was solidly Republican.", "pviNew": 8, "pviOld": 8 }
  ],
  "3203": [
    { "year": 2022, "description": "NV-3 was reshaped, cutting its share of Clark County from 36% to 25%. It was a Democratic-leaning toss-up.", "pviNew": -1, "pviOld": 2 }
  ],
  "3204": [
    { "year": 2022, "description": "NV-4 was reshaped, giving up White Pine County and cutting its share of Lyon County from 51% to 35%. It was a Democratic-leaning toss-up.", "pviNew": -3, "pviOld": -1 }
  ],
  "3301": [
    { "year": 2022, "description": "NH-1 kept most of its previous shape, cutting its share of Carroll County from 99% to 74%. It was evenly split.", "pviNew": 0, "pviOld": 1 }
  ],
  "3302": [
    { "year": 2022, "description": "NH-2 kept most of its previous shape, taking 26% of Carroll County. It was a Democratic-leaning toss-up.", "pviNew": -2, "pviOld": -1 }
  ],
  "3401": [
    { "year": 2022, "description": "NJ-1 kept most of its previous shape, taking in the rest of Camden County. It was solidly Democratic.", "pviNew": -10, "pviOld": -11 }
  ],
  "3402": [
    { "year": 2022, "description": "NJ-2 kept most of its previous shape, raising its share of Ocean County from 19% to 37%, dropping out of Burlington County and dropping out of Camden County. It leaned Republican.", "pviNew": 5, "pviOld": 4 }
  ],
  "3403": [
    { "year": 2022, "description": "NJ-3 was reshaped, taking 40% of Monmouth County, taking 40% of Mercer County and dropping out of Ocean County. It leaned Democratic.", "pviNew": -5, "pviOld": 3 }
  ],
  "3404": [
    { "year": 2022, "description": "NJ-4 was reshaped, raising its share of Ocean County from 34% to 63%, cutting its share of Monmouth County from 82% to 46% and dropping out of Mercer County. It was solidly Republican.", "pviNew": 14, "pviOld": 8 }
  ],
  "3405": [
    { "year": 2022, "description": "NJ-5 was reshaped, raising its share of Passaic County from 56% to 66%, dropping out of Warren County and cutting its share of Sussex County from 85% to 70%. It leaned Democratic.", "pviNew": -4, "pviOld": 1 }
  ],
  "3406": [
    { "year": 2022, "description": "NJ-6 kept most of its previous shape, trading territory with NJ-4 and NJ-12 within the same counties. It was solidly Democratic.", "pviNew": -8, "pviOld": -6 }
  ],
  "3407": [
    { "year": 2022, "description": "NJ-7 kept most of its previous shape, taking in the rest of Warren County, taking 30% of Sussex County and cutting its share of Somerset County from 82% to 60%. It was a Republican-leaning toss-up.", "pviNew": 1, "pviOld": -1 }
  ],
  "3408": [
    { "year": 2022, "description": "NJ-8 was reshaped, cutting its share of Hudson County from 82% to 72%. It was safely Democratic.", "pviNew": -22, "pviOld": -24 }
  ],
  "3409": [
    { "year": 2022, "description": "NJ-9 was reshaped, raising its share of Hudson County from 17% to 27%. It was solidly Democratic.", "pviNew": -8, "pviOld": -13 }
  ],
  "3410": [
    { "year": 2022, "description": "NJ-10 was reshaped, trading territory with NJ-7 and NJ-8 within the same counties. It was safely Democratic.", "pviNew": -30, "pviOld": -34 }
  ],
  "3411": [
    { "year": 2022, "description": "NJ-11 was reshaped, raising its share of Essex County from 49% to 62%, dropping out of Sussex County and cutting its share of Passaic County from 29% to 16%. It leaned Democratic.", "pviNew": -6, "pviOld": 0 }
  ],
  "3412": [
    { "year": 2022, "description": "NJ-12 kept most of its previous shape, raising its share of Somerset County from 17% to 39% and cutting its share of Mercer County from 72% to 56%. It was solidly Democratic.", "pviNew": -12, "pviOld": -16 }
  ],
  "3501": [
    { "year": 2022, "description": "NM-1 kept most of its previous shape, adding De Baca, Lincoln and Guadalupe counties, taking 35% of Chaves County and taking 29% of Valencia County. It leaned Democratic.", "pviNew": -5, "pviOld": -9 }
  ],
  "3502": [
    { "year": 2022, "description": "NM-2 was reshaped, raising its share of Bernalillo County from 19% to 55%, giving up De Baca, Lincoln and Guadalupe counties and dropping out of Roosevelt County. It was a Democratic-leaning toss-up.", "pviNew": -1, "pviOld": 8 }
  ],
  "3503": [
    { "year": 2022, "description": "NM-3 kept most of its previous shape, taking in the rest of Roosevelt County and taking 53% of Lea County. It leaned Democratic.", "pviNew": -4, "pviOld": -7 }
  ],
  "3601": [
    { "year": 2024, "description": "NY-1 took a larger share of Suffolk County, up from 65% to 70%, keeping its eastern Long Island shape. It remained a competitive Republican-leaning seat.", "pviNew": 4, "pviOld": 3 },
    { "year": 2022, "description": "NY-1 was redrawn, trading territory with NY-3 within the same counties. It was a Republican-leaning toss-up.", "pviNew": 3, "pviOld": 6 }
  ],
  "3602": [
    { "year": 2024, "description": "NY-2's share of Suffolk County fell from 35% to 28% as NY-1 expanded east. It stayed Republican-leaning.", "pviNew": 4, "pviOld": 3 },
    { "year": 2022, "description": "NY-2 was redrawn, raising its share of Suffolk County from 17% to 35%. It was a Republican-leaning toss-up.", "pviNew": 3, "pviOld": 5 }
  ],
  "3603": [
    { "year": 2024, "description": "NY-3's Nassau and Queens lines were only modestly adjusted. It remained one of the state's closest seats.", "pviNew": -3, "pviOld": -2 },
    { "year": 2022, "description": "NY-3 was redrawn, dropping out of Suffolk County. It was a Democratic-leaning toss-up.", "pviNew": -2, "pviOld": -3 }
  ],
  "3604": [
    { "year": 2024, "description": "NY-4's Nassau County lines were only modestly adjusted. It stayed Democratic-leaning.", "pviNew": -5, "pviOld": -5 },
    { "year": 2022, "description": "NY-4 was redrawn, trading territory with NY-5 and NY-2 within the same counties. It leaned Democratic.", "pviNew": -5, "pviOld": -4 }
  ],
  "3605": [
    { "year": 2024, "description": "NY-5's Queens lines were only modestly adjusted. It remained safely Democratic.", "pviNew": -30, "pviOld": -30 },
    { "year": 2022, "description": "NY-5 was redrawn, trading territory with NY-8, NY-6 and NY-7 within the same counties. It was safely Democratic.", "pviNew": -30, "pviOld": -34 }
  ],
  "3606": [
    { "year": 2024, "description": "NY-6's Queens lines were only modestly adjusted. It stayed solidly Democratic.", "pviNew": -14, "pviOld": -15 },
    { "year": 2022, "description": "NY-6 was redrawn, trading territory with NY-14, NY-3 and NY-7 within the same counties. It was safely Democratic.", "pviNew": -15, "pviOld": -13 }
  ],
  "3607": [
    { "year": 2024, "description": "NY-7's Brooklyn and Queens lines were only modestly adjusted. It remained safely Democratic.", "pviNew": -30, "pviOld": -31 },
    { "year": 2022, "description": "NY-7 was redrawn, trading territory with NY-12, NY-8 and NY-14 within the same counties. It was safely Democratic.", "pviNew": -31, "pviOld": -24 }
  ],
  "3608": [
    { "year": 2024, "description": "NY-8's Brooklyn lines were only modestly adjusted. It stayed safely Democratic.", "pviNew": -27, "pviOld": -26 },
    { "year": 2022, "description": "NY-8 was redrawn, trading territory with NY-7, NY-9 and NY-11 within the same counties. It was safely Democratic.", "pviNew": -26, "pviOld": -33 }
  ],
  "3609": [
    { "year": 2024, "description": "NY-9's Brooklyn lines were only modestly adjusted. It remained safely Democratic.", "pviNew": -25, "pviOld": -25 },
    { "year": 2022, "description": "NY-9 was redrawn, trading territory with NY-10, NY-11 and NY-8 within the same counties. It was safely Democratic.", "pviNew": -25, "pviOld": -32 }
  ],
  "3610": [
    { "year": 2024, "description": "NY-10 took a larger share of Manhattan, up from 18% to 25%, reaching north from its lower Manhattan and Brooklyn base. It stayed safely Democratic.", "pviNew": -34, "pviOld": -35 },
    { "year": 2022, "description": "NY-10 was redrawn, cutting its share of New York County from 39% to 18%. It was safely Democratic.", "pviNew": -35, "pviOld": -27 }
  ],
  "3611": [
    { "year": 2024, "description": "NY-11's Staten Island and south Brooklyn lines were essentially unchanged. It remained Republican-leaning.", "pviNew": 6, "pviOld": 6 },
    { "year": 2022, "description": "NY-11 was redrawn, with only minor boundary adjustments. It leaned Republican.", "pviNew": 6, "pviOld": 7 }
  ],
  "3612": [
    { "year": 2024, "description": "NY-12's Manhattan lines were only modestly adjusted. It stayed safely Democratic.", "pviNew": -34, "pviOld": -34 },
    { "year": 2022, "description": "NY-12 was redrawn, raising its share of New York County from 25% to 45%. It was safely Democratic.", "pviNew": -34, "pviOld": -34 }
  ],
  "3613": [
    { "year": 2024, "description": "NY-13's share of Manhattan fell from 31% to 22% as NY-10 reached north. It remained safely Democratic.", "pviNew": -38, "pviOld": -38 },
    { "year": 2022, "description": "NY-13 was redrawn, trading territory with NY-12 and NY-15 within the same counties. It was safely Democratic.", "pviNew": -38, "pviOld": -40 }
  ],
  "3614": [
    { "year": 2024, "description": "NY-14's share of Queens fell from 14% to 9%, concentrating the district in the Bronx. It stayed safely Democratic.", "pviNew": -27, "pviOld": -28 },
    { "year": 2022, "description": "NY-14 was redrawn, trading territory with NY-15, NY-12 and NY-16 within the same counties. It was safely Democratic.", "pviNew": -28, "pviOld": -25 }
  ],
  "3615": [
    { "year": 2024, "description": "NY-15's share of the Bronx fell from 43% to 36%, with the territory going to NY-16. It remained safely Democratic.", "pviNew": -35, "pviOld": -35 },
    { "year": 2022, "description": "NY-15 was redrawn, raising its share of Bronx County from 21% to 43%. It was safely Democratic.", "pviNew": -35, "pviOld": -39 }
  ],
  "3616": [
    { "year": 2024, "description": "NY-16 reached deeper into the Bronx, raising its share there from 7% to 18% alongside its Westchester base. It stayed safely Democratic.", "pviNew": -21, "pviOld": -20 },
    { "year": 2022, "description": "NY-16 was redrawn, raising its share of Westchester County from 15% to 28% and cutting its share of Bronx County from 24% to 7%. It was safely Democratic.", "pviNew": -20, "pviOld": -25 }
  ],
  "3617": [
    { "year": 2024, "description": "NY-17's Hudson Valley lines were only modestly adjusted. It remained one of the state's closest seats.", "pviNew": -3, "pviOld": -3 },
    { "year": 2022, "description": "NY-17 was redrawn, adding Putnam County, raising its share of Westchester County from 51% to 72% and taking 15% of Dutchess County. It was a Democratic-leaning toss-up.", "pviNew": -3, "pviOld": -9 }
  ],
  "3618": [
    { "year": 2024, "description": "NY-18's share of Ulster County fell from 44% to 33%. It stayed a competitive Hudson Valley seat.", "pviNew": -2, "pviOld": -1 },
    { "year": 2022, "description": "NY-18 was redrawn, raising its share of Dutchess County from 20% to 85%, taking 44% of Ulster County and giving up Putnam County. It was a Democratic-leaning toss-up.", "pviNew": -1, "pviOld": 1 }
  ],
  "3619": [
    { "year": 2024, "description": "NY-19 shifted north and east, taking 68% of Rensselaer County, all of Otsego and more of Ulster, while giving up Tioga County and half of Cortland. It remained a closely divided seat.", "pviNew": 1, "pviOld": 0 },
    { "year": 2022, "description": "NY-19 was redrawn, adding Tompkins, Tioga, Chenango and Cortland counties, taking in the rest of Broome County and giving up Schoharie County. It was evenly split.", "pviNew": 0, "pviOld": 3 }
  ],
  "3620": [
    { "year": 2024, "description": "NY-20 took 32% of Rensselaer and 22% of Montgomery counties while its share of Saratoga County fell from 100% to 43%. It stayed Democratic-leaning around Albany.", "pviNew": -7, "pviOld": -7 },
    { "year": 2022, "description": "NY-20 was redrawn, taking in the rest of Saratoga County, dropping out of Montgomery County and dropping out of Rensselaer County. It leaned Democratic.", "pviNew": -7, "pviOld": -7 }
  ],
  "3621": [
    { "year": 2024, "description": "NY-21 moved west and south, adding 73% of Oneida and 57% of Saratoga counties while giving up Rensselaer and Otsego counties and part of Montgomery. It remained solidly Republican.", "pviNew": 10, "pviOld": 9 },
    { "year": 2022, "description": "NY-21 was redrawn, adding Montgomery, Schoharie and Rensselaer counties, taking 58% of Otsego County and taking in the rest of Herkimer County. It was solidly Republican.", "pviNew": 9, "pviOld": 8 }
  ],
  "3622": [
    { "year": 2024, "description": "NY-22 shifted west, taking 59% of Cayuga and 48% of Cortland counties while its share of Oneida County fell from 100% to 27%. It stayed a competitive Syracuse-area seat.", "pviNew": -3, "pviOld": -1 },
    { "year": 2022, "description": "NY-22 was redrawn, adding Onondaga County, giving up Chenango and Cortland counties and dropping out of Broome County. It was a Democratic-leaning toss-up.", "pviNew": -1, "pviOld": 9 }
  ],
  "3623": [
    { "year": 2024, "description": "NY-23 took nearly all of Tioga County and a slice of Niagara, giving up half of Schuyler and part of Steuben. It remained solidly Republican.", "pviNew": 12, "pviOld": 12 },
    { "year": 2022, "description": "NY-23 was redrawn, taking 82% of Erie County, giving up Tompkins, Yates and Seneca counties and dropping out of Tioga County. It was solidly Republican.", "pviNew": 12, "pviOld": 9 }
  ],
  "3624": [
    { "year": 2024, "description": "NY-24 expanded across the northern tier, adding 53% of Schuyler, the rest of Orleans, more of Niagara and Jefferson and 23% of Steuben, while giving up most of Cayuga County. It stayed solidly Republican.", "pviNew": 13, "pviOld": 11 },
    { "year": 2022, "description": "NY-24 was redrawn, adding Livingston, Genesee, Yates, Ontario, Wyoming and Seneca counties, taking 66% of Jefferson County and taking in the rest of Oswego County. It was solidly Republican.", "pviNew": 11, "pviOld": -2 }
  ],
  "3625": [
    { "year": 2024, "description": "NY-25 gave up its share of Orleans County and took a sliver of Ontario, tightening around Rochester. It remained solidly Democratic.", "pviNew": -8, "pviOld": -7 },
    { "year": 2022, "description": "NY-25 was redrawn, taking 48% of Orleans County and taking in the rest of Monroe County. It leaned Democratic.", "pviNew": -7, "pviOld": -8 }
  ],
  "3626": [
    { "year": 2024, "description": "NY-26's share of Niagara County fell from 51% to 13%, concentrating the district in Buffalo and Erie County. It stayed solidly Democratic.", "pviNew": -10, "pviOld": -9 },
    { "year": 2022, "description": "NY-26 was redrawn, taking 51% of Niagara County. It was solidly Democratic.", "pviNew": -9, "pviOld": -10 }
  ],
  "3701": [
    { "year": 2026, "description": "NC-1 swapped four inland counties — Greene, Lenoir, Wilson and Wayne — to NC-3 and took in six coastal ones: Beaufort, Carteret, Craven, Dare, Hyde and Pamlico. The exchange grew its area by about half, remade it as a coastal district and moved it from the state's one competitive seat to a Republican-leaning one.", "pviNew": 5, "pviOld": 1 },
    { "year": 2024, "description": "NC-1 traded Franklin and Pitt counties for Currituck, Camden, Lenoir and Wayne, keeping its northeastern footprint but taking in more Republican territory. It moved from a narrowly Democratic seat to a narrowly Republican one.", "pviNew": 1, "pviOld": -2 },
    { "year": 2022, "description": "NC-1 was redrawn, adding Franklin County and the Albemarle counties of Chowan, Pasquotank, Perquimans and Tyrrell, taking in the rest of Vance County and giving up Wayne County. It was a Democratic-leaning toss-up.", "pviNew": -2, "pviOld": -3 },
    { "year": 2020, "description": "NC-1 traded its Durham and Granville county territory for Greene, Nash and Wayne counties, keeping a dozen northeastern counties in place. The swap left the district markedly less Democratic than before.", "pviNew": -3, "pviOld": -17 },
    { "year": 2016, "description": "NC-1 was made far more compact after being struck down as a racial gerrymander, taking in whole counties — Gates, Washington, Granville, Martin, Vance and Edgecombe — and most of Durham, while giving up its reaches into Greene, Pasquotank, Nash, Franklin, Perquimans, Lenoir and Craven. It remained safely Democratic.", "pviNew": -17, "pviOld": -19 }
  ],
  "3702": [
    { "year": 2026, "description": "North Carolina's 2025 redraw changed only NC-1 and NC-3, swapping counties between them. NC-02's boundaries were left as they were, and it runs on the same lines it used in 2024.", "pviNew": -17, "pviOld": -15 },
    { "year": 2024, "description": "NC-2's share of Wake County fell from 58% to 48% as Raleigh was divided differently. It remained safely Democratic.", "pviNew": -15, "pviOld": -12 },
    { "year": 2022, "description": "NC-2 stayed inside Wake County but shrank from 67% of it to 58%, with the new NC-13 taking the county's southern end. It was solidly Democratic.", "pviNew": -12, "pviOld": -12 },
    { "year": 2020, "description": "NC-2 was reduced to Wake County alone, shedding Franklin, Harnett and Nash counties and its shares of Johnston and Wilson. Concentrating the seat on Raleigh flipped it from Republican-leaning to solidly Democratic.", "pviNew": -12, "pviOld": 7 },
    { "year": 2016, "description": "NC-2 was rebuilt around Raleigh's outskirts, taking Franklin and Nash counties, two-thirds of Wake and shares of Wilson and Johnston, while giving up Moore, Lee, Randolph, Hoke, Chatham and Cumberland. It became a Republican-leaning seat.", "pviNew": 7, "pviOld": 10 }
  ],
  "3703": [
    { "year": 2026, "description": "NC-3 was the other side of that swap, giving up the coastal counties of Beaufort, Carteret, Craven, Dare, Hyde and Pamlico and absorbing Greene, Lenoir, Wilson and Wayne. It lost about half its area and took on the more Democratic territory in the trade, though it stays Republican-leaning.", "pviNew": 6, "pviOld": 11 },
    { "year": 2024, "description": "NC-3 took nearly all of Pitt County, up from 23%, and gave up Currituck, Camden, Lenoir and Wayne counties to NC-1. It stayed solidly Republican.", "pviNew": 11, "pviOld": 15 },
    { "year": 2022, "description": "NC-3 was redrawn, adding Sampson County and 47% of Wayne County, giving up the Albemarle counties of Chowan, Pasquotank, Perquimans and Tyrrell, and trimming its shares of Carteret and Dare. It was safely Republican.", "pviNew": 15, "pviOld": 14 },
    { "year": 2020, "description": "NC-3 swapped Greene County for Duplin, otherwise keeping its 16-county coastal footprint intact. It remained safely Republican.", "pviNew": 14, "pviOld": 12 },
    { "year": 2016, "description": "NC-3 consolidated on the coast and inner coastal plain, taking in all of Lenoir, Greene, Pasquotank, Perquimans and Craven counties and nearly all of Chowan, while giving up Pender, Gates, Washington, Martin and New Hanover. It stayed solidly Republican.", "pviNew": 12, "pviOld": 10 }
  ],
  "3704": [
    { "year": 2026, "description": "North Carolina's 2025 redraw changed only NC-1 and NC-3, swapping counties between them. NC-04's boundaries were left as they were, and it runs on the same lines it used in 2024.", "pviNew": -23, "pviOld": -21 },
    { "year": 2024, "description": "NC-4 gave up Person, Alamance and Granville counties and picked up 30% of Chatham and 20% of Wake instead. It remained safely Democratic.", "pviNew": -21, "pviOld": -16 },
    { "year": 2022, "description": "NC-4 was redrawn, adding Alamance and Person counties and giving up Franklin County, its 63% of Chatham and its third of Wake, while keeping Durham, Orange and Granville. It was safely Democratic.", "pviNew": -16, "pviOld": -16 },
    { "year": 2020, "description": "NC-4 expanded north and west out of Durham and Orange counties, adding Franklin and Granville counties and shares of Chatham and Vance. It stayed safely Democratic.", "pviNew": -16, "pviOld": -17 },
    { "year": 2016, "description": "NC-4 took in all of Orange County and a third of Wake, giving up Chatham, Harnett, Cumberland and Alamance and most of its Durham County share. It remained safely Democratic.", "pviNew": -17, "pviOld": -20 }
  ],
  "3705": [
    { "year": 2026, "description": "North Carolina's 2025 redraw changed only NC-1 and NC-3, swapping counties between them. NC-05's boundaries were left as they were, and it runs on the same lines it used in 2024.", "pviNew": 9, "pviOld": 10 },
    { "year": 2024, "description": "NC-5 moved east, adding Rockingham and Alexander counties and 30% of Guilford while giving up Yadkin, Avery, Davie and Mitchell counties and its share of Forsyth. It stayed solidly Republican.", "pviNew": 10, "pviOld": 13 },
    { "year": 2022, "description": "NC-5 moved back to the northwest, adding Surry, Stokes, Yadkin, Davie, Avery and Mitchell counties and 76% of Forsyth County while giving up Burke, Cleveland, Gaston and Alexander counties and its half of Rutherford. It was solidly Republican.", "pviNew": 13, "pviOld": 20 },
    { "year": 2020, "description": "NC-5 shifted southwest, taking Burke, Caldwell, Cleveland and Gaston counties and part of Rutherford while giving up Forsyth, Surry, Stokes, Yadkin and Avery. It became substantially more Republican.", "pviNew": 20, "pviOld": 10 },
    { "year": 2016, "description": "NC-5 moved north and west, adding Stokes, Surry and Avery counties and the rest of Forsyth while giving up Davie, Iredell, Rowan and Davidson. It stayed solidly Republican.", "pviNew": 10, "pviOld": 11 }
  ],
  "3706": [
    { "year": 2026, "description": "North Carolina's 2025 redraw changed only NC-1 and NC-3, swapping counties between them. NC-06's boundaries were left as they were, and it runs on the same lines it used in 2024.", "pviNew": 9, "pviOld": 11 },
    { "year": 2024, "description": "NC-6 was rebuilt around Davidson, Rowan and Davie counties and part of Cabarrus, giving up Rockingham and Caswell counties and all but 14% of Guilford. The redraw turned a Democratic-leaning Greensboro seat into a solidly Republican one.", "pviNew": 11, "pviOld": -4 },
    { "year": 2022, "description": "NC-6 was redrawn, adding Rockingham and Caswell counties and cutting its share of Forsyth County from 44% to 24% while keeping all of Guilford. It leaned Democratic.", "pviNew": -4, "pviOld": -10 },
    { "year": 2020, "description": "NC-6 was reduced to the Piedmont Triad, pairing Guilford County with part of Forsyth after shedding Alamance, Caswell, Chatham, Lee, Person, Randolph and Rockingham. The change flipped it from a Republican seat to a solidly Democratic one.", "pviNew": -10, "pviOld": 9 },
    { "year": 2016, "description": "NC-6 shifted south, taking in all of Randolph and Chatham counties, nearly all of Lee and the rest of Alamance, while giving up Stokes, Surry, Orange, Durham and Granville and part of Guilford. It remained solidly Republican.", "pviNew": 9, "pviOld": 10 }
  ],
  "3707": [
    { "year": 2026, "description": "North Carolina's 2025 redraw changed only NC-1 and NC-3, swapping counties between them. NC-07's boundaries were left as they were, and it runs on the same lines it used in 2024.", "pviNew": 7, "pviOld": 8 },
    { "year": 2024, "description": "NC-7 took 19% of Sampson County and more of Cumberland, giving up more than half of Robeson County. It remained solidly Republican.", "pviNew": 8, "pviOld": 8 },
    { "year": 2022, "description": "NC-7 was redrawn, adding Robeson County and 71% of Cumberland County while giving up Johnston and Sampson counties and its share of Harnett. It was solidly Republican.", "pviNew": 8, "pviOld": 11 },
    { "year": 2020, "description": "NC-7 gave up Duplin and Wayne counties and took in part of Harnett, keeping its southeastern coastal base. It remained solidly Republican.", "pviNew": 11, "pviOld": 9 },
    { "year": 2016, "description": "NC-7 took in all of Wayne, Pender and New Hanover counties while giving up Lenoir, Hoke and Cumberland and much of Bladen and Johnston. It stayed solidly Republican.", "pviNew": 9, "pviOld": 12 }
  ],
  "3708": [
    { "year": 2026, "description": "North Carolina's 2025 redraw changed only NC-1 and NC-3, swapping counties between them. NC-08's boundaries were left as they were, and it runs on the same lines it used in 2024.", "pviNew": 10, "pviOld": 11 },
    { "year": 2024, "description": "NC-8 moved west and south, adding Scotland County, 57% of Robeson, nearly all of Richmond, more of Cabarrus and 14% of Mecklenburg, while giving up Rowan and Davidson counties. It stayed solidly Republican.", "pviNew": 11, "pviOld": 20 },
    { "year": 2022, "description": "NC-8 was redrawn, adding Rowan, Union, Davidson and Anson counties and 73% of Richmond County while giving up Cumberland County, its shares of Harnett, Lee and Moore, and part of Cabarrus. It was safely Republican.", "pviNew": 20, "pviOld": 6 },
    { "year": 2020, "description": "NC-8 traded Hoke County and its share of Rowan for shares of Harnett and Lee. It stayed Republican-leaning.", "pviNew": 6, "pviOld": 8 },
    { "year": 2016, "description": "NC-8 moved east, adding Hoke and Moore counties and 47% of Cumberland while giving up Scotland, Richmond, Anson, Robeson, Union and Davidson. It remained solidly Republican.", "pviNew": 8, "pviOld": 11 }
  ],
  "3709": [
    { "year": 2026, "description": "North Carolina's 2025 redraw changed only NC-1 and NC-3, swapping counties between them. NC-09's boundaries were left as they were, and it runs on the same lines it used in 2024.", "pviNew": 8, "pviOld": 9 },
    { "year": 2024, "description": "NC-9 shifted north to take all of Alamance and 55% of Guilford County, giving up Scotland and Lee counties and parts of Chatham and Cumberland. The redraw made it solidly Republican.", "pviNew": 9, "pviOld": 6 },
    { "year": 2022, "description": "NC-9 was redrawn, adding Chatham, Randolph and Lee counties, taking in the rest of Moore County and shares of Harnett and Cumberland, while giving up Union, Robeson and Anson counties and most of Richmond. It leaned Republican.", "pviNew": 6, "pviOld": 6 },
    { "year": 2020, "description": "NC-9 took in Hoke County and part of Moore while giving up its shares of Bladen and Cumberland. It remained Republican-leaning.", "pviNew": 6, "pviOld": 8 },
    { "year": 2016, "description": "NC-9 was rebuilt along the southern border, taking Scotland, Robeson, Richmond and Anson counties, all of Union and shares of Bladen and Cumberland, while giving up Iredell and most of Mecklenburg. It stayed solidly Republican.", "pviNew": 8, "pviOld": 8 }
  ],
  "3710": [
    { "year": 2026, "description": "North Carolina's 2025 redraw changed only NC-1 and NC-3, swapping counties between them. NC-10's boundaries were left as they were, and it runs on the same lines it used in 2024.", "pviNew": 9, "pviOld": 10 },
    { "year": 2024, "description": "NC-10 moved east into the Piedmont Triad, taking Yadkin County and 66% of Forsyth while giving up Burke, Cleveland, Alexander and Rutherford counties. It remained solidly Republican.", "pviNew": 10, "pviOld": 22 },
    { "year": 2022, "description": "NC-10 moved back west, adding Burke, Cleveland and Alexander counties and shares of Rutherford and Gaston while giving up Surry, Stokes, Yadkin and Rockingham counties and its share of Forsyth. It was safely Republican.", "pviNew": 22, "pviOld": 21 },
    { "year": 2020, "description": "NC-10 moved east across the Piedmont, adding Rockingham, Surry, Stokes and Yadkin counties and part of Forsyth while giving up Gaston, Cleveland, Polk, Rutherford and its share of Buncombe. It became safely Republican.", "pviNew": 21, "pviOld": 12 },
    { "year": 2016, "description": "NC-10's western Piedmont lines were left unchanged by the 2016 map. It remained solidly Republican.", "pviNew": 12, "pviOld": 11 }
  ],
  "3711": [
    { "year": 2026, "description": "North Carolina's 2025 redraw changed only NC-1 and NC-3, swapping counties between them. NC-11's boundaries were left as they were, and it runs on the same lines it used in 2024.", "pviNew": 5, "pviOld": 8 },
    { "year": 2024, "description": "NC-11 added Avery and Mitchell counties in the mountains and gave up half of Polk County and its share of Rutherford. It stayed solidly Republican.", "pviNew": 8, "pviOld": 8 },
    { "year": 2022, "description": "NC-11 changed only at its northeastern edge, giving up Avery County and nearly all of Mitchell. It was solidly Republican.", "pviNew": 8, "pviOld": 9 },
    { "year": 2020, "description": "NC-11 added Avery and Polk counties and part of Rutherford while giving up Burke and Caldwell, keeping its 14-county mountain core. It remained solidly Republican.", "pviNew": 9, "pviOld": 14 },
    { "year": 2016, "description": "NC-11 gave up Avery County, otherwise keeping its far-western mountain footprint. It stayed solidly Republican.", "pviNew": 14, "pviOld": 13 }
  ],
  "3712": [
    { "year": 2026, "description": "North Carolina's 2025 redraw changed only NC-1 and NC-3, swapping counties between them. NC-12's boundaries were left as they were, and it runs on the same lines it used in 2024.", "pviNew": -24, "pviOld": -23 },
    { "year": 2024, "description": "NC-12 gave up its share of Cabarrus County and saw its share of Mecklenburg fall from 58% to 48%, tightening around Charlotte. It remained safely Democratic.", "pviNew": -23, "pviOld": -13 },
    { "year": 2022, "description": "NC-12 was redrawn, taking 39% of Cabarrus County and cutting its share of Mecklenburg County from 84% to 58%. It was solidly Democratic.", "pviNew": -13, "pviOld": -19 },
    { "year": 2020, "description": "NC-12 stayed wholly inside Mecklenburg County, covering the same county as before, though its lines within Charlotte were adjusted. It remained safely Democratic.", "pviNew": -19, "pviOld": -18 },
    { "year": 2016, "description": "NC-12 was the other district struck down as a racial gerrymander: the narrow band that had run up Interstate 85 from Charlotte through Davidson, Rowan, Guilford, Cabarrus and Forsyth was replaced by a compact seat with 81% of Mecklenburg County. It remained safely Democratic.", "pviNew": -18, "pviOld": -26 }
  ],
  "3713": [
    { "year": 2026, "description": "North Carolina's 2025 redraw changed only NC-1 and NC-3, swapping counties between them. NC-13's boundaries were left as they were, and it runs on the same lines it used in 2024.", "pviNew": 8, "pviOld": 11 },
    { "year": 2024, "description": "NC-13 was rebuilt north and east of the Triangle, taking Person, Caswell, Franklin, Lee and Granville counties and the rest of Harnett while giving up Wayne County and part of Wake. The change turned a competitive seat into a solidly Republican one.", "pviNew": 11, "pviOld": 2 },
    { "year": 2022, "description": "NC-13 was moved wholesale from the central Piedmont, where it held Alamance, Caswell, Davidson, Davie, Person, Randolph and Rowan counties, to the southern Triangle, taking all of Johnston County, 67% of Harnett, 53% of Wayne and 41% of Wake. It was a Republican-leaning toss-up.", "pviNew": 2, "pviOld": 20 },
    { "year": 2020, "description": "NC-13 was rebuilt across the central Piedmont, taking Alamance, Caswell, Person and Randolph counties plus shares of Chatham and Lee while giving up its share of Guilford. It went from a competitive seat to a safely Republican one.", "pviNew": 20, "pviOld": 6 },
    { "year": 2016, "description": "NC-13 was relocated from the northeast of the state to the central Piedmont, built on Davidson, Davie and Iredell counties with shares of Guilford and Rowan, after giving up Wayne, Wilson, Wake, Franklin, Nash, Vance, Edgecombe and Granville. It became a Republican-leaning seat.", "pviNew": 6, "pviOld": 8 }
  ],
  "3714": [
    { "year": 2026, "description": "North Carolina's 2025 redraw changed only NC-1 and NC-3, swapping counties between them. NC-14's boundaries were left as they were, and it runs on the same lines it used in 2024.", "pviNew": 8, "pviOld": 11 },
    { "year": 2024, "description": "NC-14 was remade as a western district, taking Cleveland, Burke and Rutherford counties, half of Polk and the rest of Gaston. It flipped from Democratic-leaning to solidly Republican.", "pviNew": 11, "pviOld": -6 },
    { "year": 2022, "description": "NC-14 was a new seat, created when North Carolina gained a district in the 2020 reapportionment, drawn from parts of Gaston and Mecklenburg counties. It leaned Democratic.", "pviNew": -6 }
  ],
  "3901": [
    { "year": 2026, "description": "OH-1 grew by nearly 80% in area, adding Clinton County and rural territory from OH-2 while its share of Hamilton County rose from 49% to 62%. The trade of Cincinnati suburbs for rural ground left the seat a narrow toss-up rather than the Democratic-leaning district it had been.", "pviNew": 1, "pviOld": -2 },
    { "year": 2022, "description": "OH-1 was reshaped, cutting its share of Hamilton County from 70% to 49%. It was a Democratic-leaning toss-up.", "pviNew": -2, "pviOld": 4 }
  ],
  "3902": [
    { "year": 2026, "description": "OH-2 shifted east along the Ohio River, adding Athens, Morgan and Washington counties and part of Perry, while giving up Clinton, Pickaway and Highland counties to OH-1 and OH-15. It remains safely Republican.", "pviNew": 21, "pviOld": 25 },
    { "year": 2022, "description": "OH-2 kept most of its previous shape, adding 8 whole counties, among them Pickaway, Meigs and Gallia counties, taking in the rest of Ross County and taking in the rest of Scioto County. It was safely Republican.", "pviNew": 25, "pviOld": 9 }
  ],
  "3903": [
    { "year": 2026, "description": "OH-3's Columbus lines inside Franklin County were essentially unchanged. It stays the most Democratic district in the state.", "pviNew": -21, "pviOld": -20 },
    { "year": 2022, "description": "OH-3 was reshaped, trading territory with OH-12 and OH-15 within the same counties. Ohio lost a seat in the 2020 reapportionment, which shifted lines across the state. It was safely Democratic.", "pviNew": -20, "pviOld": -19 }
  ],
  "3904": [
    { "year": 2026, "description": "OH-4 moved west and south, taking Mercer and Van Wert counties, the rest of Shelby and 60% of Clark County. It gave up Ashland County entirely, most of Richland and part of Delaware, and remains safely Republican.", "pviNew": 21, "pviOld": 20 },
    { "year": 2022, "description": "OH-4 was reshaped, adding Richland, Morrow, Ashland and Hardin counties, taking 67% of Delaware County and taking in the rest of Marion County. Ohio lost a seat in the 2020 reapportionment, which shifted lines across the state. It was safely Republican.", "pviNew": 20, "pviOld": 20 }
  ],
  "3905": [
    { "year": 2026, "description": "OH-5 gave up Ohio's northwestern corner — Paulding, Henry, Putnam, Mercer and Van Wert counties — and moved east instead, adding Sandusky County, 61% of Richland and the remainder of Wyandot and Wood. It stays solidly Republican.", "pviNew": 12, "pviOld": 15 },
    { "year": 2022, "description": "OH-5 was reshaped, adding Crawford, Huron, Seneca and Lorain counties, taking in the rest of Mercer County and giving up Defiance, Williams, Fulton and Hardin counties. Ohio lost a seat in the 2020 reapportionment, which shifted lines across the state. It was safely Republican.", "pviNew": 15, "pviOld": 15 }
  ],
  "3906": [
    { "year": 2026, "description": "OH-6 pulled back from the Ohio River, losing Monroe, Washington and Noble counties and a third of Mahoning, and moved inland to take the rest of Tuscarawas, half of Wayne, part of Holmes and more of Stark. It remains safely Republican.", "pviNew": 17, "pviOld": 16 },
    { "year": 2022, "description": "OH-6 was reshaped, taking 64% of Stark County, taking in the rest of Mahoning County and giving up Guernsey, Meigs, Gallia, Lawrence and Jackson counties. Ohio lost a seat in the 2020 reapportionment, which shifted lines across the state. It was safely Republican.", "pviNew": 16, "pviOld": 24 }
  ],
  "3907": [
    { "year": 2026, "description": "OH-7 added Ashland County from OH-4 and gave up half of Wayne County and its share of Holmes. It stays Republican-leaning.", "pviNew": 5, "pviOld": 7 },
    { "year": 2022, "description": "OH-7 was rebuilt almost from scratch, adding Wayne County, taking 52% of Cuyahoga County and taking in the rest of Medina County. Ohio lost a seat in the 2020 reapportionment, which shifted lines across the state. It leaned Republican.", "pviNew": 7, "pviOld": 18 }
  ],
  "3908": [
    { "year": 2026, "description": "OH-8's share of Hamilton County fell from 50% to 37% and its share of Butler from 99% to 84%, with the Cincinnati suburbs going to OH-1. Trading them for territory from OH-15 left the seat somewhat less Republican but still solidly so.", "pviNew": 8, "pviOld": 14 },
    { "year": 2022, "description": "OH-8 was reshaped, taking 50% of Hamilton County, giving up Clark County and cutting its share of Miami County from 100% to 23%. Ohio lost a seat in the 2020 reapportionment, which shifted lines across the state. It was solidly Republican.", "pviNew": 14, "pviOld": 19 }
  ],
  "3909": [
    { "year": 2026, "description": "OH-9 stretched inland from the Lake Erie shore, adding the rural counties of Putnam, Henry and Paulding from OH-5 while giving up Sandusky County and most of its share of Wood. The added territory made this the state's hardest Democratic hold, now Republican-leaning.", "pviNew": 5, "pviOld": 3 },
    { "year": 2022, "description": "OH-9 was reshaped, adding Defiance, Sandusky, Williams and Fulton counties, taking in the rest of Lucas County and taking in the rest of Ottawa County. Ohio lost a seat in the 2020 reapportionment, which shifted lines across the state. It was a Republican-leaning toss-up.", "pviNew": 3, "pviOld": -9 }
  ],
  "3910": [
    { "year": 2026, "description": "OH-10 picked up 16% of Butler County from OH-8 and gave up its share of Clark County, tightening around Dayton and Montgomery County. It remains narrowly Republican-leaning.", "pviNew": 4, "pviOld": 4 },
    { "year": 2022, "description": "OH-10 was reshaped, taking 29% of Clark County and dropping out of Fayette County. It leaned Republican.", "pviNew": 4, "pviOld": 5 }
  ],
  "3911": [
    { "year": 2026, "description": "OH-11's Cleveland-to-Akron corridor was essentially unchanged. It stays safely Democratic.", "pviNew": -28, "pviOld": -28 },
    { "year": 2022, "description": "OH-11 kept most of its previous shape, raising its share of Cuyahoga County from 35% to 48% and dropping out of Summit County. It was safely Democratic.", "pviNew": -28, "pviOld": -30 }
  ],
  "3912": [
    { "year": 2026, "description": "OH-12 traded its southern end for territory to the east: out went Athens, Morgan and Tuscarawas counties and part of Perry, in came Monroe and Noble counties and a larger share of Delaware County, up from 33% to 53%. It remains safely Republican.", "pviNew": 15, "pviOld": 18 },
    { "year": 2022, "description": "OH-12 was substantially redrawn, adding Guernsey, Fairfield, Coshocton, Athens, Morgan and Perry counties and one more, taking 76% of Holmes County and taking 55% of Tuscarawas County. Ohio lost a seat in the 2020 reapportionment, which shifted lines across the state. It was safely Republican.", "pviNew": 18, "pviOld": 6 }
  ],
  "3913": [
    { "year": 2026, "description": "OH-13 held its Akron-to-Canton shape but shifted north, adding a slice of Portage County including Kent and cutting its share of Stark County from 35% to 23%. The change made it a modestly Democratic-leaning seat.", "pviNew": -2, "pviOld": 1 },
    { "year": 2022, "description": "OH-13 was rebuilt almost from scratch, taking in the rest of Summit County, raising its share of Stark County from 6% to 36% and dropping out of Trumbull County. Ohio lost a seat in the 2020 reapportionment, which shifted lines across the state. It was a Republican-leaning toss-up.", "pviNew": 1, "pviOld": -1 }
  ],
  "3914": [
    { "year": 2026, "description": "OH-14 extended south to take a third of Mahoning County and the Youngstown area from OH-6, giving up a small part of Portage. It stays solidly Republican.", "pviNew": 10, "pviOld": 9 },
    { "year": 2022, "description": "OH-14 kept most of its previous shape, taking in the rest of Portage County, taking in the rest of Trumbull County and dropping out of Summit County. It was solidly Republican.", "pviNew": 9, "pviOld": 7 }
  ],
  "3915": [
    { "year": 2026, "description": "OH-15 grew 40% in area, adding Pickaway and Highland counties and the rest of Fayette from OH-2, while giving up its half of Shelby County and cutting its share of Clark from 71% to 39%. It remains Republican-leaning.", "pviNew": 5, "pviOld": 6 },
    { "year": 2022, "description": "OH-15 was rebuilt almost from scratch, taking 77% of Miami County, taking 71% of Clark County and giving up Pickaway, Hocking, Fairfield, Clinton, Morgan and Vinton counties and one more. Ohio lost a seat in the 2020 reapportionment, which shifted lines across the state. It leaned Republican.", "pviNew": 6, "pviOld": 9 }
  ],
  "4001": [
    { "year": 2022, "description": "OK-1 was reshaped, giving up Washington County and cutting its share of Wagoner County from 98% to 59%. It was solidly Republican.", "pviNew": 14, "pviOld": 15 }
  ],
  "4002": [
    { "year": 2022, "description": "OK-2 kept most of its previous shape, adding Washington County and taking 41% of Wagoner County. It was safely Republican.", "pviNew": 29, "pviOld": 29 }
  ],
  "4003": [
    { "year": 2022, "description": "OK-3 kept most of its previous shape, taking 12% of Oklahoma County, giving up Lincoln County and cutting its share of Logan County from 100% to 42%. It was safely Republican.", "pviNew": 24, "pviOld": 29 }
  ],
  "4004": [
    { "year": 2022, "description": "OK-4 kept most of its previous shape, trading territory with OK-5, OK-3 and OK-2 within the same counties. It was safely Republican.", "pviNew": 19, "pviOld": 20 }
  ],
  "4005": [
    { "year": 2022, "description": "OK-5 kept most of its previous shape, adding Lincoln County, taking 58% of Logan County and taking 18% of Canadian County. It was solidly Republican.", "pviNew": 12, "pviOld": 7 }
  ],
  "4101": [
    { "year": 2022, "description": "OR-1 was reshaped, adding Tillamook County and giving up Yamhill County. It was safely Democratic.", "pviNew": -18, "pviOld": -12 }
  ],
  "4102": [
    { "year": 2022, "description": "OR-2 kept most of its previous shape, taking in the rest of Josephine County, taking 56% of Douglas County and giving up Hood River County. It was safely Republican.", "pviNew": 15, "pviOld": 11 }
  ],
  "4103": [
    { "year": 2022, "description": "OR-3 was reshaped, adding Hood River County and cutting its share of Clackamas County from 39% to 29%. It was safely Democratic.", "pviNew": -22, "pviOld": -24 }
  ],
  "4104": [
    { "year": 2022, "description": "OR-4 was reshaped, adding Lincoln County, giving up Linn County and dropping out of Josephine County. Oregon gained a seat in the 2020 reapportionment, which shifted lines across the state. It leaned Democratic.", "pviNew": -4, "pviOld": 1 }
  ],
  "4105": [
    { "year": 2022, "description": "OR-5 was substantially redrawn, adding Linn County, taking 39% of Deschutes County and giving up Polk, Lincoln and Tillamook counties. Oregon gained a seat in the 2020 reapportionment, which shifted lines across the state. It was a Democratic-leaning toss-up.", "pviNew": -2, "pviOld": -2 }
  ],
  "4106": [
    { "year": 2022, "description": "OR-6 was a new seat, created when Oregon gained a district in the 2020 reapportionment, built on Yamhill and Polk counties. It leaned Democratic.", "pviNew": -4 }
  ],
  "4201": [
    { "year": 2022, "description": "PA-1 kept most of its previous shape, raising its share of Montgomery County from 7% to 20%. It was solidly Republican.", "pviNew": 9, "pviOld": 0 },
    { "year": 2018, "description": "PA-1 was moved out of Philadelphia entirely and reassigned to Bucks County, taking in almost all of it plus a sliver of Montgomery — territory that had been PA-8. It went from a safely Democratic city seat to one of the state's most closely divided districts.", "pviNew": -1, "pviOld": -31 }
  ],
  "4202": [
    { "year": 2022, "description": "PA-2 kept most of its previous shape, trading territory with PA-3 and PA-4 within the same counties. It was safely Democratic.", "pviNew": -20, "pviOld": -21 },
    { "year": 2018, "description": "PA-2 stayed a Philadelphia district but was almost entirely reconfigured, ending up with 44% of the city as the court's map redrew all of Philadelphia's seats. It remained safely Democratic.", "pviNew": -24, "pviOld": -40 }
  ],
  "4203": [
    { "year": 2022, "description": "PA-3 kept most of its previous shape, trading territory with PA-5 and PA-4 within the same counties. It was safely Democratic.", "pviNew": -39, "pviOld": -41 },
    { "year": 2018, "description": "PA-3 was relocated clear across the state, from the far northwest — Crawford, Mercer, Butler, Lawrence and Armstrong counties — into Philadelphia, where it took 36% of the city. It flipped from safely Republican to the most Democratic district in Pennsylvania.", "pviNew": -41, "pviOld": 11 }
  ],
  "4204": [
    { "year": 2022, "description": "PA-4 was reshaped, taking 44% of Berks County and cutting its share of Montgomery County from 88% to 73%. It leaned Democratic.", "pviNew": -7, "pviOld": -9 },
    { "year": 2018, "description": "PA-4 was moved from south-central Pennsylvania, where it had covered York, Adams and Cumberland counties, to Montgomery County, taking in 88% of it. It flipped from a Republican seat to a solidly Democratic one.", "pviNew": -9, "pviOld": 11 }
  ],
  "4205": [
    { "year": 2022, "description": "PA-5 kept most of its previous shape, trading territory with PA-4, PA-6 and PA-3 within the same counties. It was solidly Democratic.", "pviNew": -14, "pviOld": -13 },
    { "year": 2018, "description": "PA-5 was moved from the northern tier — Clearfield, Centre, Potter, McKean and Elk counties — to the Philadelphia suburbs, taking nearly all of Delaware County plus 17% of the city. It went from safely Republican to solidly Democratic.", "pviNew": -13, "pviOld": 14 }
  ],
  "4206": [
    { "year": 2022, "description": "PA-6 kept most of its previous shape, trading territory with PA-9, PA-4 and PA-11 within the same counties. It leaned Democratic.", "pviNew": -5, "pviOld": -5 },
    { "year": 2018, "description": "PA-6 was consolidated around Chester County, taking in nearly all of it and 19% of Berks while giving up its Montgomery and Lebanon county arms. It shifted from a Republican-leaning seat to a narrowly Democratic one.", "pviNew": -2, "pviOld": 2 }
  ],
  "4207": [
    { "year": 2022, "description": "PA-7 kept most of its previous shape, adding Carbon County and cutting its share of Monroe County from 24% to 11%. It was a Republican-leaning toss-up.", "pviNew": 2, "pviOld": 0 },
    { "year": 2018, "description": "PA-7 was relocated to the Lehigh Valley, taking all of Northampton and Lehigh counties and a quarter of Monroe. It replaced the sprawling five-county district around Philadelphia that had been nicknamed “Goofy Kicking Donald Duck,” and remained closely divided.", "pviNew": 2, "pviOld": 1 }
  ],
  "4208": [
    { "year": 2022, "description": "PA-8 kept most of its previous shape, raising its share of Monroe County from 76% to 89%. It leaned Republican.", "pviNew": 4, "pviOld": 5 },
    { "year": 2018, "description": "PA-8 was moved from Bucks County to northeastern Pennsylvania, built on Lackawanna, Wayne and Pike counties with most of Monroe and about half of Luzerne. On recent presidential results it was solidly Republican.", "pviNew": 8, "pviOld": 2 }
  ],
  "4209": [
    { "year": 2022, "description": "PA-9 was reshaped, adding Wyoming, Susquehanna, Sullivan and Bradford counties, taking in the rest of Northumberland County and taking 28% of Lycoming County. It was safely Republican.", "pviNew": 21, "pviOld": 18 },
    { "year": 2018, "description": "PA-9 moved east across the state, built on Schuylkill, Columbia and Carbon counties with most of Berks and half of Luzerne, replacing a southwestern district anchored on Bedford, Blair and Fayette. It stayed safely Republican.", "pviNew": 17, "pviOld": 19 }
  ],
  "4210": [
    { "year": 2022, "description": "PA-10 kept most of its previous shape, raising its share of Cumberland County from 39% to 70%. It leaned Republican.", "pviNew": 5, "pviOld": 5 },
    { "year": 2018, "description": "PA-10 was moved from the northern tier to the Harrisburg area, taking nearly all of Dauphin County and roughly 38% each of York and Cumberland. It became far more competitive, leaning only modestly Republican.", "pviNew": 6, "pviOld": 16 }
  ],
  "4211": [
    { "year": 2022, "description": "PA-11 kept most of its previous shape, trading territory with PA-10 within the same counties. It was solidly Republican.", "pviNew": 13, "pviOld": 14 },
    { "year": 2018, "description": "PA-11 was reassigned to Lancaster and York counties, taking all of Lancaster and 61% of York in place of a district that had stretched from Luzerne County down to Cumberland. It remained safely Republican.", "pviNew": 14, "pviOld": 10 }
  ],
  "4212": [
    { "year": 2022, "description": "PA-12 was rebuilt almost from scratch, taking 34% of Allegheny County, taking 15% of Westmoreland County and giving up 13 whole counties, among them Juniata, Wyoming and Tioga counties. Pennsylvania lost a seat in the 2020 reapportionment, which shifted lines across the state. It was solidly Democratic.", "pviNew": -8, "pviOld": 20 },
    { "year": 2018, "description": "PA-12 was moved from southwestern Pennsylvania to the northern tier, built on a long run of whole counties including Lycoming, Bradford, Tioga, Potter and Clinton. It stayed safely Republican.", "pviNew": 17, "pviOld": 11 }
  ],
  "4213": [
    { "year": 2022, "description": "PA-13 was reshaped, adding Juniata, Mifflin and Perry counties, taking in the rest of Cambria County and giving up Somerset County. It was safely Republican.", "pviNew": 25, "pviOld": 25 },
    { "year": 2018, "description": "PA-13 was moved from the Philadelphia suburbs to south-central Pennsylvania, built on Somerset, Bedford, Huntingdon, Franklin and Blair counties. It flipped from a safely Democratic seat to one of the most Republican in the state.", "pviNew": 22, "pviOld": -15 }
  ],
  "4214": [
    { "year": 2022, "description": "PA-14 kept most of its previous shape, adding Somerset County, taking 74% of Indiana County and raising its share of Westmoreland County from 60% to 84%. It was safely Republican.", "pviNew": 18, "pviOld": 16 },
    { "year": 2018, "description": "PA-14 was moved out of Pittsburgh to the state's southwestern corner, taking Washington, Greene and Fayette counties and 60% of Westmoreland. It flipped from safely Democratic to safely Republican.", "pviNew": 22, "pviOld": -17 }
  ],
  "4215": [
    { "year": 2022, "description": "PA-15 was reshaped, adding Tioga, Union, Potter, Clinton and Snyder counties, taking 72% of Lycoming County and taking in the rest of Centre County. It was safely Republican.", "pviNew": 21, "pviOld": 24 },
    { "year": 2018, "description": "PA-15 was moved from the Lehigh Valley to west-central Pennsylvania, built on whole counties including Clearfield, McKean, Elk, Warren and Indiana. It went from a competitive seat to a safely Republican one.", "pviNew": 21, "pviOld": 4 }
  ],
  "4216": [
    { "year": 2022, "description": "PA-16 kept most of its previous shape, taking in the rest of Butler County and taking 31% of Venango County. It was solidly Republican.", "pviNew": 13, "pviOld": 12 },
    { "year": 2018, "description": "PA-16 was moved from Lancaster and Chester counties to the northwest corner, taking Erie, Crawford, Mercer and Lawrence counties and 61% of Butler. It became solidly Republican.", "pviNew": 9, "pviOld": 5 }
  ],
  "4217": [
    { "year": 2022, "description": "PA-17 kept most of its previous shape, trading territory with PA-18 within the same counties. It was evenly split.", "pviNew": 0, "pviOld": 2 },
    { "year": 2018, "description": "PA-17 was moved from northeastern Pennsylvania to the Pittsburgh suburbs, pairing 62% of Allegheny County with nearly all of Beaver. It remained a narrowly Republican-leaning seat.", "pviNew": 3, "pviOld": 1 }
  ],
  "4218": [
    { "year": 2018, "description": "PA-18 was pulled back into Pittsburgh, ending up almost entirely inside Allegheny County after giving up Washington and Greene counties and nearly all of Westmoreland — just 6% of its old territory carried over. It flipped from a Republican seat to a solidly Democratic one.", "pviNew": -17, "pviOld": 11 }
  ],
  "4401": [
    { "year": 2022, "description": "RI-1 kept most of its previous shape, trading territory with RI-2 within the same counties. It was solidly Democratic.", "pviNew": -12, "pviOld": -12 }
  ],
  "4402": [
    { "year": 2022, "description": "RI-2 kept most of its previous shape, trading territory with RI-1 within the same counties. It leaned Democratic.", "pviNew": -4, "pviOld": -4 }
  ],
  "4501": [
    { "year": 2022, "description": "SC-1 kept most of its previous shape, taking in the rest of Berkeley County and taking in the rest of Beaufort County. It leaned Republican.", "pviNew": 7, "pviOld": 7 }
  ],
  "4502": [
    { "year": 2022, "description": "SC-2 kept most of its previous shape, trading territory with SC-6 within the same counties. It was solidly Republican.", "pviNew": 8, "pviOld": 9 }
  ],
  "4503": [
    { "year": 2022, "description": "SC-3 kept most of its previous shape, taking in the rest of Newberry County. It was safely Republican.", "pviNew": 21, "pviOld": 21 }
  ],
  "4504": [
    { "year": 2022, "description": "SC-4 kept most of its previous shape, cutting its share of Spartanburg County from 88% to 78%. It was solidly Republican.", "pviNew": 12, "pviOld": 14 }
  ],
  "4505": [
    { "year": 2022, "description": "SC-5 kept most of its previous shape, raising its share of Spartanburg County from 11% to 21% and dropping out of Newberry County. It was solidly Republican.", "pviNew": 12, "pviOld": 11 }
  ],
  "4506": [
    { "year": 2022, "description": "SC-6 was reshaped, dropping out of Berkeley County and dropping out of Beaufort County. It was solidly Democratic.", "pviNew": -14, "pviOld": -17 }
  ],
  "4507": [
    { "year": 2022, "description": "SC-7 kept most of its previous shape, trading territory with SC-6 within the same counties. It was solidly Republican.", "pviNew": 11, "pviOld": 11 }
  ],
  "4701": [
    { "year": 2026, "description": "TN-1's northeastern corner lines were essentially unchanged. It remains safely Republican.", "pviNew": 29, "pviOld": 30 },
    { "year": 2022, "description": "TN-1 kept most of its previous shape, raising its share of Jefferson County from 21% to 93%. It was safely Republican.", "pviNew": 30, "pviOld": 30 }
  ],
  "4702": [
    { "year": 2026, "description": "TN-2 took in the rest of Loudon County and was otherwise little changed around Knoxville. It stays safely Republican.", "pviNew": 17, "pviOld": 18 },
    { "year": 2022, "description": "TN-2 kept most of its previous shape, adding Union County, raising its share of Campbell County from 18% to 70% and cutting its share of Jefferson County from 79% to 7%. It was safely Republican.", "pviNew": 18, "pviOld": 18 }
  ],
  "4703": [
    { "year": 2026, "description": "TN-3 traded its northern counties — Morgan, Scott and part of Campbell — for Meigs and Rhea to the southwest. It remains safely Republican.", "pviNew": 18, "pviOld": 19 },
    { "year": 2022, "description": "TN-3 was reshaped, taking in the rest of Bradley County, giving up Union County and cutting its share of Scott County from 100% to 41%. It was safely Republican.", "pviNew": 19, "pviOld": 19 }
  ],
  "4704": [
    { "year": 2026, "description": "TN-4 lost its southern tier — Lincoln, Lawrence, Giles, Bedford and Moore counties — and reached into Nashville instead, taking 22% of Davidson County along with Cannon and Van Buren. It stays solidly Republican.", "pviNew": 11, "pviOld": 22 },
    { "year": 2022, "description": "TN-4 was reshaped, adding Lawrence, Giles and Coffee counties, giving up Marshall County and dropping out of Van Buren County. It was safely Republican.", "pviNew": 22, "pviOld": 22 }
  ],
  "4705": [
    { "year": 2026, "description": "TN-5 more than tripled in area, sweeping west to take in Henry, Weakley, Obion, Benton, Houston, Humphreys and Stewart counties and nearly all of Dyer, Lake, Lauderdale and Hickman, while dropping out of Davidson and Wilson counties entirely. It remains solidly Republican.", "pviNew": 10, "pviOld": 9 },
    { "year": 2022, "description": "TN-5 was rebuilt almost from scratch, adding Maury and Marshall counties, taking 94% of Lewis County and taking 53% of Williamson County. It was solidly Republican.", "pviNew": 9, "pviOld": -9 }
  ],
  "4706": [
    { "year": 2026, "description": "TN-6 shifted east, taking Morgan and Scott counties, the rest of Wilson and part of Campbell, while giving up Macon, Cannon, Trousdale, Van Buren and nearly all of Sumner. It stays solidly Republican.", "pviNew": 13, "pviOld": 17 },
    { "year": 2022, "description": "TN-6 was reshaped, taking in the rest of Van Buren County, taking 59% of Scott County and giving up Robertson and Coffee counties. It was safely Republican.", "pviNew": 17, "pviOld": 26 }
  ],
  "4707": [
    { "year": 2026, "description": "TN-7 gave up its entire western half — Perry, Houston, Humphreys, Stewart, Decatur, Wayne, Hickman and Benton counties — and moved northeast for Sumner, Macon and Trousdale, raising its share of Davidson County from 39% to 56%. It remains solidly Republican.", "pviNew": 11, "pviOld": 10 },
    { "year": 2022, "description": "TN-7 was substantially redrawn, adding Dickson, Robertson and Cheatham counties, taking 39% of Davidson County and giving up 8 whole counties, among them Chester, Henderson and McNairy counties. It was solidly Republican.", "pviNew": 10, "pviOld": 21 }
  ],
  "4708": [
    { "year": 2026, "description": "TN-8 gave up its northwestern and southern counties — Obion, Henry, Weakley, Dyer, Lake, Lauderdale, Hardeman, McNairy and Hardin — and took Perry and Decatur plus a larger share of Shelby, up from 28% to 47%. It stays solidly Republican.", "pviNew": 10, "pviOld": 21 },
    { "year": 2022, "description": "TN-8 kept most of its previous shape, adding Chester, Henderson, McNairy, Hardeman and Hardin counties and cutting its share of Tipton County from 100% to 44%. It was safely Republican.", "pviNew": 21, "pviOld": 19 }
  ],
  "4709": [
    { "year": 2026, "description": "TN-9 changed more than any other district: the Memphis seat kept just 19% of Shelby County, down from 70%, and was stretched east along the state's southern border to take in Hardeman, McNairy, Hardin, Wayne, Lawrence, Giles, Lincoln, Marshall and Bedford counties plus 42% of Williamson. Only 13% of its old territory carried over, and the majority-Black seat went from safely Democratic to solidly Republican.", "pviNew": 9, "pviOld": -22 },
    { "year": 2022, "description": "TN-9 kept most of its previous shape, taking 56% of Tipton County. It was safely Democratic.", "pviNew": -22, "pviOld": -28 }
  ],
  "4801": [
    { "year": 2026, "description": "TX-1 moved south in east Texas, adding Cherokee and Nacogdoches counties while giving up Titus, Camp, Morris and Franklin counties and most of its shares of Upshur, Red River and Bowie. It remains safely Republican.", "pviNew": 24, "pviOld": 26 },
    { "year": 2022, "description": "TX-1 was reshaped, adding Cass, Morris, Titus, Camp, Franklin and Marion counties, taking 65% of Bowie County and taking 49% of Red River County. It was safely Republican.", "pviNew": 26, "pviOld": 25 }
  ],
  "4802": [
    { "year": 2026, "description": "TX-2 shrank by a fifth inside Harris County, its share falling from 16% to 11%, with most of the lost territory going to the rebuilt TX-9. It stays solidly Republican.", "pviNew": 11, "pviOld": 15 },
    { "year": 2022, "description": "TX-2 was substantially redrawn, taking 33% of Montgomery County. Texas gained a seat in the 2020 reapportionment, which shifted lines across the state. It was safely Republican.", "pviNew": 15, "pviOld": 4 }
  ],
  "4803": [
    { "year": 2026, "description": "TX-3 more than doubled in area, reaching northeast out of Collin County to add Hopkins, Franklin, Titus, Delta and Morris counties. It remains solidly Republican.", "pviNew": 11, "pviOld": 11 },
    { "year": 2022, "description": "TX-3 was reshaped, taking 88% of Hunt County and raising its share of Collin County from 59% to 79%. It was solidly Republican.", "pviNew": 11, "pviOld": 6 }
  ],
  "4804": [
    { "year": 2026, "description": "TX-4 consolidated in the northeast corner, taking most of Red River and Bowie counties while giving up Hopkins, Rockwall, Rains and Delta. It stays solidly Republican.", "pviNew": 12, "pviOld": 16 },
    { "year": 2022, "description": "TX-4 was substantially redrawn, giving up Cass, Morris, Titus, Camp, Franklin and Marion counties, cutting its share of Hunt County from 100% to 12% and dropping out of Upshur County. Texas gained a seat in the 2020 reapportionment, which shifted lines across the state. It was safely Republican.", "pviNew": 16, "pviOld": 28 }
  ],
  "4805": [
    { "year": 2026, "description": "TX-5 swapped Wood County and its share of Upshur for Anderson County, taking the new territory from TX-6. It remains solidly Republican.", "pviNew": 10, "pviOld": 14 },
    { "year": 2022, "description": "TX-5 was reshaped, taking in the rest of Wood County, taking 49% of Upshur County and giving up Anderson and Cherokee counties. Texas gained a seat in the 2020 reapportionment, which shifted lines across the state. It was solidly Republican.", "pviNew": 14, "pviOld": 15 }
  ],
  "4806": [
    { "year": 2026, "description": "TX-6 lost nearly 60% of its area, giving up Anderson, Hill, Cherokee and Freestone counties. What remains sits closer to Fort Worth, with larger shares of Tarrant and Johnson counties, and stays solidly Republican.", "pviNew": 11, "pviOld": 15 },
    { "year": 2022, "description": "TX-6 kept most of its previous shape, adding Hill, Anderson and Cherokee counties, taking 58% of Freestone County and taking 32% of Johnson County. It was safely Republican.", "pviNew": 15, "pviOld": 6 }
  ],
  "4807": [
    { "year": 2026, "description": "TX-7 was reshuffled inside the Houston area, drawing about 30% of its area from the old TX-9 and TX-18 while handing territory to TX-8, TX-22 and TX-38. It remains solidly Democratic.", "pviNew": -13, "pviOld": -13 },
    { "year": 2022, "description": "TX-7 was rebuilt almost from scratch, trading territory with TX-22, TX-9 and TX-2 within the same counties. Texas gained a seat in the 2020 reapportionment, which shifted lines across the state. It was solidly Democratic.", "pviNew": -13, "pviOld": -1 }
  ],
  "4808": [
    { "year": 2026, "description": "TX-8 gave up Polk and San Jacinto counties and part of Walker, taking Waller County and territory from TX-10 instead. Only about a third of the old district's area carried over, and it stays solidly Republican.", "pviNew": 13, "pviOld": 16 },
    { "year": 2022, "description": "TX-8 was substantially redrawn, adding Polk County, taking 13% of Harris County and giving up Madison, Houston, Trinity and Grimes counties. Texas gained a seat in the 2020 reapportionment, which shifted lines across the state. It was safely Republican.", "pviNew": 16, "pviOld": 25 }
  ],
  "4809": [
    { "year": 2026, "description": "TX-9 shares none of its old area: it was rebuilt from TX-36's territory east of Houston, taking in all of Liberty County and raising its share of Harris County from 7% to 22%. Its old inner-Houston footprint went mostly to TX-18, and the seat flipped from safely Democratic to solidly Republican.", "pviNew": 9, "pviOld": -26 },
    { "year": 2022, "description": "TX-9 was reshaped, trading territory with TX-22, TX-7 and TX-29 within the same counties. It was safely Democratic.", "pviNew": -26, "pviOld": -27 }
  ],
  "4810": [
    { "year": 2026, "description": "TX-10 swung northeast, adding Houston, Polk, Trinity, San Jacinto and Leon counties and most of Walker, while giving up the Austin, Colorado, Fayette, Washington and Waller corridor. It remains solidly Republican.", "pviNew": 10, "pviOld": 13 },
    { "year": 2022, "description": "TX-10 kept most of its previous shape, adding Brazos, Burleson, Grimes and Madison counties, taking in the rest of Lee County and raising its share of Travis County from 22% to 42%. It was solidly Republican.", "pviNew": 13, "pviOld": 5 }
  ],
  "4811": [
    { "year": 2026, "description": "TX-11 gave up Lampasas and Mills counties to TX-31 and, unusually for a west Texas district, picked up 13% of Travis County along with a slice of Burnet. It stays safely Republican.", "pviNew": 17, "pviOld": 23 },
    { "year": 2022, "description": "TX-11 was reshaped, adding Lampasas County, taking 16% of Bell County and giving up 9 whole counties, among them Mitchell, Martin and Callahan counties. Texas gained a seat in the 2020 reapportionment, which shifted lines across the state. It was safely Republican.", "pviNew": 23, "pviOld": 32 }
  ],
  "4812": [
    { "year": 2026, "description": "TX-12 took territory from TX-33 in Tarrant County and gave similar amounts to TX-25 and TX-24, keeping its overall shape and its solidly Republican lean.", "pviNew": 11, "pviOld": 12 },
    { "year": 2022, "description": "TX-12 was reshaped, cutting its share of Parker County from 100% to 66% and dropping out of Wise County. Texas gained a seat in the 2020 reapportionment, which shifted lines across the state. It was solidly Republican.", "pviNew": 12, "pviOld": 15 }
  ],
  "4813": [
    { "year": 2026, "description": "TX-13's Panhandle lines were essentially unchanged apart from a reduced share of Wise County. It remains one of the most Republican districts in the country.", "pviNew": 23, "pviOld": 26 },
    { "year": 2022, "description": "TX-13 kept most of its previous shape, taking 23% of Denton County, giving up Jack, Swisher and Cooke counties and dropping out of Floyd County. It was safely Republican.", "pviNew": 26, "pviOld": 33 }
  ],
  "4814": [
    { "year": 2026, "description": "TX-14's share of Brazoria County dropped from 83% to 14%, cutting its area by a third, and it took a small piece of Fort Bend County in exchange. It stays solidly Republican.", "pviNew": 12, "pviOld": 17 },
    { "year": 2022, "description": "TX-14 kept most of its previous shape, adding Orange County and cutting its share of Jefferson County from 100% to 74%. It was safely Republican.", "pviNew": 17, "pviOld": 12 }
  ],
  "4815": [
    { "year": 2026, "description": "TX-15 swung east out of the Rio Grande Valley, adding Gonzales, Lavaca, DeWitt, Bee, Goliad, San Patricio and Refugio counties from TX-27 while giving up Live Oak, Wilson and Karnes and its share of Guadalupe. The rural territory moved it from a genuine toss-up to a Republican-leaning seat.", "pviNew": 7, "pviOld": 1 },
    { "year": 2022, "description": "TX-15 was reshaped, adding Jim Wells County, taking in the rest of Wilson County and giving up Duval and Jim Hogg counties. Texas gained a seat in the 2020 reapportionment, which shifted lines across the state. It was a Republican-leaning toss-up.", "pviNew": 1, "pviOld": -3 }
  ],
  "4816": [
    { "year": 2026, "description": "TX-16 expanded within El Paso County, its share rising from 29% to 35% as it took territory from TX-23. It remains solidly Democratic.", "pviNew": -11, "pviOld": -17 },
    { "year": 2022, "description": "TX-16 was substantially redrawn, cutting its share of El Paso County from 69% to 30%. Texas gained a seat in the 2020 reapportionment, which shifted lines across the state. It was safely Democratic.", "pviNew": -17, "pviOld": -18 }
  ],
  "4817": [
    { "year": 2026, "description": "TX-17 pulled out of east Texas entirely — giving up Angelina, Trinity, Houston, Nacogdoches, Leon and Walker counties — and moved west to add Hill and Bosque counties, the rest of Freestone and shares of Bell, Johnson and Williamson. It stays solidly Republican.", "pviNew": 10, "pviOld": 14 },
    { "year": 2022, "description": "TX-17 was reshaped, adding Angelina, Trinity, Houston and Nacogdoches counties, taking 61% of Walker County and taking in the rest of Leon County. It was solidly Republican.", "pviNew": 14, "pviOld": 9 }
  ],
  "4818": [
    { "year": 2026, "description": "TX-18 was largely rebuilt inside Houston, three-quarters of its area coming from the old TX-9 and TX-29 while most of its own former territory went to TX-29. It remains safely Democratic and became more so.", "pviNew": -29, "pviOld": -23 },
    { "year": 2022, "description": "TX-18 was reshaped, trading territory with TX-2 and TX-29 within the same counties. It was safely Democratic.", "pviNew": -23, "pviOld": -26 }
  ],
  "4819": [
    { "year": 2026, "description": "TX-19's west Texas lines around Lubbock were left unchanged. It remains safely Republican.", "pviNew": 25, "pviOld": 26 },
    { "year": 2022, "description": "TX-19 kept most of its previous shape, adding Mitchell, Martin, Swisher, Andrews and Dawson counties, taking in the rest of Floyd County and giving up Young County. It was safely Republican.", "pviNew": 26, "pviOld": 26 }
  ],
  "4820": [
    { "year": 2026, "description": "TX-20 was substantially reshuffled within Bexar County and San Antonio, taking about 40% of its area from the old TX-35 and TX-28 and giving more than half its former territory to TX-23, TX-21 and TX-35. It stays safely Democratic.", "pviNew": -16, "pviOld": -15 },
    { "year": 2022, "description": "TX-20 kept most of its previous shape, trading territory with TX-23, TX-35 and TX-21 within the same counties. It was safely Democratic.", "pviNew": -15, "pviOld": -13 }
  ],
  "4821": [
    { "year": 2026, "description": "TX-21 took in the rest of Comal County, cut its share of Hays County from 82% to 65% and dropped out of Travis County altogether. It remains solidly Republican.", "pviNew": 10, "pviOld": 13 },
    { "year": 2022, "description": "TX-21 kept most of its previous shape, raising its share of Hays County from 26% to 82%. It was solidly Republican.", "pviNew": 13, "pviOld": 8 }
  ],
  "4822": [
    { "year": 2026, "description": "TX-22 shifted onto the coast, its share of Brazoria County jumping from 16% to 83% while it gave up Wharton and Matagorda counties. Only a fifth of the old district's area carried over, and it stays solidly Republican.", "pviNew": 11, "pviOld": 11 },
    { "year": 2022, "description": "TX-22 kept most of its previous shape, adding Matagorda and Wharton counties and cutting its share of Fort Bend County from 97% to 87%. It was solidly Republican.", "pviNew": 11, "pviOld": 4 }
  ],
  "4823": [
    { "year": 2026, "description": "TX-23 gave up La Salle and Dimmit counties and trimmed its shares of Maverick, Bexar and El Paso, otherwise keeping its sprawling border footprint. It remains Republican-leaning.", "pviNew": 7, "pviOld": 5 },
    { "year": 2022, "description": "TX-23 kept most of its previous shape, raising its share of El Paso County from 31% to 70% and taking in the rest of La Salle County. It leaned Republican.", "pviNew": 5, "pviOld": 1 }
  ],
  "4824": [
    { "year": 2026, "description": "TX-24 exchanged modest amounts of territory with TX-12, TX-33 and TX-32 across the Dallas-Fort Worth mid-cities, keeping most of its shape and its solidly Republican lean.", "pviNew": 8, "pviOld": 10 },
    { "year": 2022, "description": "TX-24 was reshaped, trading territory with TX-26, TX-32 and TX-12 within the same counties. Texas gained a seat in the 2020 reapportionment, which shifted lines across the state. It was solidly Republican.", "pviNew": 10, "pviOld": 2 }
  ],
  "4825": [
    { "year": 2026, "description": "TX-25's share of Johnson County fell from 67% to 42% while its share of Tarrant County rose from 16% to 20%, trading rural ground for Fort Worth territory. It remains solidly Republican, if less so than before.", "pviNew": 11, "pviOld": 19 },
    { "year": 2022, "description": "TX-25 was rebuilt almost from scratch, adding Jack, Hood, Palo Pinto, Eastland, Comanche and Stephens counties and one more, taking 92% of Callahan County and taking in the rest of Erath County. Texas gained a seat in the 2020 reapportionment, which shifted lines across the state. It was safely Republican.", "pviNew": 19, "pviOld": 8 }
  ],
  "4826": [
    { "year": 2026, "description": "TX-26 took a larger share of Wise County, up from 49% to 63%, from TX-13 and gave up a little of Denton County. It stays solidly Republican.", "pviNew": 11, "pviOld": 13 },
    { "year": 2022, "description": "TX-26 was reshaped, adding Cooke County, taking 49% of Wise County and cutting its share of Denton County from 96% to 76%. It was solidly Republican.", "pviNew": 13, "pviOld": 12 }
  ],
  "4827": [
    { "year": 2026, "description": "TX-27 was rebuilt as an inland district reaching toward Austin: in came Colorado, Matagorda, Wharton, Austin, Washington and Fayette counties, most of Bastrop and shares of Hays and Travis. Out went Nueces, San Patricio, Gonzales, DeWitt, Lavaca and Bee — about 60% of its old area — and it remains solidly Republican.", "pviNew": 10, "pviOld": 13 },
    { "year": 2022, "description": "TX-27 was reshaped, adding Goliad, DeWitt and Bee counties, taking in the rest of Gonzales County and taking in the rest of San Patricio County. It was solidly Republican.", "pviNew": 13, "pviOld": 14 }
  ],
  "4828": [
    { "year": 2026, "description": "TX-28 grew by a third, adding La Salle, Dimmit and Live Oak counties plus shares of Maverick and Hidalgo, and dropped out of Bexar and Guadalupe counties entirely. The Laredo-based seat went from Democratic-held to a narrow Republican toss-up.", "pviNew": 3, "pviOld": -3 },
    { "year": 2022, "description": "TX-28 kept most of its previous shape, adding Duval and Jim Hogg counties, taking 21% of Guadalupe County and dropping out of Wilson County. It was a Democratic-leaning toss-up.", "pviNew": -3, "pviOld": -5 }
  ],
  "4829": [
    { "year": 2026, "description": "TX-29 was largely rebuilt inside Harris County, 70% of its area coming from the old TX-18 while most of its former territory went to the new TX-9 and TX-18. It remains safely Democratic.", "pviNew": -17, "pviOld": -18 },
    { "year": 2022, "description": "TX-29 kept most of its previous shape, trading territory with TX-18 and TX-36 within the same counties. It was safely Democratic.", "pviNew": -18, "pviOld": -19 }
  ],
  "4830": [
    { "year": 2026, "description": "TX-30's share of Dallas County fell from 42% to 32%, with the territory going to TX-33, and it picked up a small amount of Tarrant County in return. It stays safely Democratic.", "pviNew": -25, "pviOld": -27 },
    { "year": 2022, "description": "TX-30 kept most of its previous shape, trading territory with TX-33, TX-6 and TX-5 within the same counties. It was safely Democratic.", "pviNew": -27, "pviOld": -29 }
  ],
  "4831": [
    { "year": 2026, "description": "TX-31 added Lampasas and Mills counties from TX-11 and gave up Bosque County, with slightly reduced shares of Bell, Williamson and Burnet. It remains solidly Republican.", "pviNew": 11, "pviOld": 14 },
    { "year": 2022, "description": "TX-31 was reshaped, adding Hamilton, Coryell, Burnet and Bosque counties, cutting its share of Williamson County from 99% to 78% and cutting its share of Bell County from 100% to 84%. It was solidly Republican.", "pviNew": 14, "pviOld": 6 }
  ],
  "4832": [
    { "year": 2026, "description": "TX-32 grew more than thirteenfold in area, reaching from Dallas County deep into northeast Texas to take in Rockwall, Wood, Upshur, Camp and Rains counties and part of Hunt, nearly all of it from TX-1, TX-4 and TX-5. The seat flipped from safely Democratic to solidly Republican.", "pviNew": 8, "pviOld": -14 },
    { "year": 2022, "description": "TX-32 was substantially redrawn, trading territory with TX-5, TX-3 and TX-24 within the same counties. Texas gained a seat in the 2020 reapportionment, which shifted lines across the state. It was solidly Democratic.", "pviNew": -14, "pviOld": -1 }
  ],
  "4833": [
    { "year": 2026, "description": "TX-33 dropped out of Tarrant County entirely and more than doubled its share of Dallas County, from 9% to 22%, rebuilt largely from old TX-30 and TX-32 territory. It remains safely Democratic.", "pviNew": -18, "pviOld": -25 },
    { "year": 2022, "description": "TX-33 was reshaped, trading territory with TX-24, TX-6 and TX-12 within the same counties. Texas gained a seat in the 2020 reapportionment, which shifted lines across the state. It was safely Democratic.", "pviNew": -24, "pviOld": -23 }
  ],
  "4834": [
    { "year": 2026, "description": "TX-34 added 92% of Nueces County and Corpus Christi from TX-27 and gave up its share of Hidalgo County. The change turned the Rio Grande Valley seat from Democratic-held into a narrow Republican toss-up.", "pviNew": 3, "pviOld": -9 },
    { "year": 2022, "description": "TX-34 was substantially redrawn, giving up Goliad, DeWitt, Bee and Jim Wells counties, dropping out of Gonzales County and dropping out of San Patricio County. Texas gained a seat in the 2020 reapportionment, which shifted lines across the state. It was solidly Democratic.", "pviNew": -9, "pviOld": -5 }
  ],
  "4835": [
    { "year": 2026, "description": "TX-35 left the Austin end of its corridor entirely — dropping out of Travis, Hays and Comal counties — and was rebuilt around San Antonio, raising its share of Bexar County from 7% to 47% and adding Wilson, Karnes and Guadalupe. Only 7% of its old area carried over, and it flipped from safely Democratic to Republican-leaning.", "pviNew": 4, "pviOld": -21 },
    { "year": 2022, "description": "TX-35 was reshaped, dropping out of Caldwell County. Texas gained a seat in the 2020 reapportionment, which shifted lines across the state. It was safely Democratic.", "pviNew": -21, "pviOld": -17 }
  ],
  "4836": [
    { "year": 2026, "description": "TX-36 gave up Liberty County and half its share of Harris County to the rebuilt TX-9, taking Angelina County from TX-17 in exchange. It remains solidly Republican.", "pviNew": 12, "pviOld": 18 },
    { "year": 2022, "description": "TX-36 was reshaped, taking 26% of Jefferson County and giving up Polk and Orange counties. It was safely Republican.", "pviNew": 18, "pviOld": 25 }
  ],
  "4837": [
    { "year": 2026, "description": "TX-37 absorbed the Travis County territory TX-35 gave up, raising its share of the county from 20% to 26%, while handing its outer areas to TX-10, TX-27 and TX-11. It remains the most Democratic district in Texas.", "pviNew": -30, "pviOld": -24 },
    { "year": 2022, "description": "TX-37 was a new seat, created when Texas gained a district in the 2020 reapportionment, drawn from parts of Travis County. It was safely Democratic.", "pviNew": -24 }
  ],
  "4838": [
    { "year": 2026, "description": "TX-38 traded territory around western Harris County, taking about a quarter of its area from TX-8 and giving similar amounts to TX-2 and TX-22. It stays solidly Republican.", "pviNew": 10, "pviOld": 12 },
    { "year": 2022, "description": "TX-38 was a new seat, created when Texas gained a district in the 2020 reapportionment, drawn from parts of Harris County. It was solidly Republican.", "pviNew": 12 }
  ],
  "4901": [
    { "year": 2026, "description": "UT-1 was rebuilt as a Salt Lake County seat, its share of the county going from 15% to 77% while it shed all of northern Utah — Weber, Cache, Box Elder, Morgan and Rich counties — plus its slices of Davis and Summit. Barely 1% of the old district's area carried over, and the compact new seat is the state's only solidly Democratic one.", "pviNew": -12, "pviOld": 12 },
    { "year": 2022, "description": "UT-1 was substantially redrawn, taking 15% of Salt Lake County, giving up Daggett, Uintah and Duchesne counties and cutting its share of Summit County from 100% to 39%. It was solidly Republican.", "pviNew": 12, "pviOld": 20 }
  ],
  "4902": [
    { "year": 2026, "description": "UT-2 became the northern Utah district, taking all of Cache, Box Elder, Rich and Weber counties and the rest of Davis from the old UT-1. It gave up the entire southwestern half of the state it used to run through — Washington, Iron, Beaver, Millard, Tooele, Sevier, Garfield, Kane, Wayne and Piute — and remains safely Republican.", "pviNew": 15, "pviOld": 11 },
    { "year": 2022, "description": "UT-2 kept most of its previous shape, dropping out of Sanpete County and cutting its share of Salt Lake County from 45% to 33%. It was solidly Republican.", "pviNew": 11, "pviOld": 10 }
  ],
  "4903": [
    { "year": 2026, "description": "UT-3 kept its eastern Utah core and expanded south and west, adding the St. George corner (Washington, Iron, Beaver, Garfield, Kane, Wayne and Piute counties), all of Summit and Morgan, and most of Utah County, whose share rose from 17% to 60%. It gave up its quarter of Salt Lake County and is the most Republican of the four seats.", "pviNew": 21, "pviOld": 13 },
    { "year": 2022, "description": "UT-3 kept most of its previous shape, adding Daggett, Uintah and Duchesne counties, taking 61% of Summit County and cutting its share of Utah County from 60% to 17%. It was solidly Republican.", "pviNew": 13, "pviOld": 17 }
  ],
  "4904": [
    { "year": 2026, "description": "UT-4 grew nearly fivefold in area, taking Tooele, Millard and Sevier counties and the rest of Juab from UT-2, while its share of Utah County fell from 82% to 40%. It held roughly its previous slice of Salt Lake County and stays safely Republican.", "pviNew": 17, "pviOld": 16 },
    { "year": 2022, "description": "UT-4 kept most of its previous shape, taking in the rest of Sanpete County and raising its share of Utah County from 40% to 82%. It was safely Republican.", "pviNew": 16, "pviOld": 6 }
  ],
  "5101": [
    { "year": 2022, "description": "VA-1 was reshaped, adding York County and the cities of Williamsburg and Poquoson, taking 51% of Chesterfield County and taking 27% of Henrico County. It leaned Republican.", "pviNew": 6, "pviOld": 6 }
  ],
  "5102": [
    { "year": 2022, "description": "VA-2 was reshaped, adding Isle of Wight County and the cities of Franklin and Suffolk, taking 87% of the city of Chesapeake and taking 41% of Southampton County. It was a Republican-leaning toss-up.", "pviNew": 2, "pviOld": 1 }
  ],
  "5103": [
    { "year": 2022, "description": "VA-3 was substantially redrawn, taking in the rest of the city of Hampton, taking in the rest of the city of Norfolk and giving up Isle of Wight County. It was safely Democratic.", "pviNew": -17, "pviOld": -16 }
  ],
  "5104": [
    { "year": 2022, "description": "VA-4 was reshaped, adding Brunswick County, raising its share of Henrico County from 63% to 73% and dropping out of the city of Chesapeake. It was safely Democratic.", "pviNew": -16, "pviOld": -10 }
  ],
  "5105": [
    { "year": 2022, "description": "VA-5 was reshaped, adding Louisa, Nottoway, Amherst, Goochland, Amelia and Powhatan counties and one more, taking 47% of Hanover County and giving up Rappahannock, Greene, Franklin, Brunswick and Madison counties. It leaned Republican.", "pviNew": 7, "pviOld": 7 }
  ],
  "5106": [
    { "year": 2022, "description": "VA-6 kept most of its previous shape, adding Clarke, Alleghany and Frederick counties and the cities of Winchester and Covington, raising its share of the city of Salem from 28% to 82% and raising its share of Roanoke County from 40% to 66%. It was solidly Republican.", "pviNew": 14, "pviOld": 14 }
  ],
  "5107": [
    { "year": 2022, "description": "VA-7 was substantially redrawn, adding Stafford, King George, Greene, Madison and Caroline counties, taking in the rest of the city of Fredericksburg and taking 39% of Prince William County. It was a Democratic-leaning toss-up.", "pviNew": -1, "pviOld": 3 }
  ],
  "5108": [
    { "year": 2022, "description": "VA-8 kept most of its previous shape, trading territory with VA-10 and VA-11 within the same counties. It was safely Democratic.", "pviNew": -26, "pviOld": -27 }
  ],
  "5109": [
    { "year": 2022, "description": "VA-9 kept most of its previous shape, adding Franklin County, taking 83% of Bedford County and taking in the rest of Henry County. It was safely Republican.", "pviNew": 23, "pviOld": 23 }
  ],
  "5110": [
    { "year": 2022, "description": "VA-10 was substantially redrawn, adding Fauquier and Rappahannock counties, raising its share of Prince William County from 28% to 61% and taking in the rest of the city of Manassas. It leaned Democratic.", "pviNew": -6, "pviOld": -6 }
  ],
  "5111": [
    { "year": 2022, "description": "VA-11 was reshaped, raising its share of Fairfax County from 27% to 63% and dropping out of Prince William County. It was safely Democratic.", "pviNew": -18, "pviOld": -19 }
  ],
  "5301": [
    { "year": 2022, "description": "WA-1 was rebuilt almost from scratch, giving up Whatcom County, dropping out of Skagit County and cutting its share of Snohomish County from 86% to 12%. It was solidly Democratic.", "pviNew": -13, "pviOld": -8 }
  ],
  "5302": [
    { "year": 2022, "description": "WA-2 kept most of its previous shape, adding Whatcom County and taking in the rest of Skagit County. It was solidly Democratic.", "pviNew": -9, "pviOld": -11 }
  ],
  "5303": [
    { "year": 2022, "description": "WA-3 was reshaped, giving up Klickitat County. It leaned Republican.", "pviNew": 5, "pviOld": 5 }
  ],
  "5304": [
    { "year": 2022, "description": "WA-4 was reshaped, adding Klickitat County, cutting its share of Adams County from 100% to 7% and cutting its share of Franklin County from 100% to 11%. It was solidly Republican.", "pviNew": 11, "pviOld": 13 }
  ],
  "5305": [
    { "year": 2022, "description": "WA-5 kept most of its previous shape, taking 93% of Adams County and taking 89% of Franklin County. It was solidly Republican.", "pviNew": 8, "pviOld": 8 }
  ],
  "5306": [
    { "year": 2022, "description": "WA-6 kept most of its previous shape, trading territory with WA-10 and WA-9 within the same counties. It leaned Democratic.", "pviNew": -6, "pviOld": -6 }
  ],
  "5307": [
    { "year": 2022, "description": "WA-7 kept most of its previous shape, trading territory with WA-6 and WA-9 within the same counties. It was safely Democratic.", "pviNew": -26, "pviOld": -36 }
  ],
  "5308": [
    { "year": 2022, "description": "WA-8 kept most of its previous shape, taking 78% of Snohomish County and raising its share of King County from 42% to 79%. It was a Democratic-leaning toss-up.", "pviNew": -1, "pviOld": -1 }
  ],
  "5309": [
    { "year": 2022, "description": "WA-9 was reshaped, trading territory with WA-8 and WA-7 within the same counties. It was safely Democratic.", "pviNew": -21, "pviOld": -23 }
  ],
  "5310": [
    { "year": 2022, "description": "WA-10 was reshaped, cutting its share of Thurston County from 71% to 61%. It leaned Democratic.", "pviNew": -7, "pviOld": -5 }
  ],
  "5401": [
    { "year": 2022, "description": "WV-1 was rebuilt almost from scratch, adding 27 whole counties, among them McDowell, Webster and Greenbrier counties and giving up 19 whole counties, among them Tucker, Wetzel and Marshall counties. West Virginia lost a seat in the 2020 reapportionment, which shifted lines across the state. It was safely Republican.", "pviNew": 23, "pviOld": 22 }
  ],
  "5402": [
    { "year": 2022, "description": "WV-2 was substantially redrawn, adding 19 whole counties, among them Tucker, Wetzel and Marshall counties and giving up 9 whole counties, among them Clay, Pendleton and Roane counties. West Virginia lost a seat in the 2020 reapportionment, which shifted lines across the state. It was safely Republican.", "pviNew": 22, "pviOld": 20 }
  ],
  "5501": [
    { "year": 2022, "description": "WI-1 kept most of its previous shape, dropping out of Waukesha County. It was a Republican-leaning toss-up.", "pviNew": 3, "pviOld": 7 }
  ],
  "5502": [
    { "year": 2022, "description": "WI-2 kept most of its previous shape, dropping out of Richland County and cutting its share of Sauk County from 100% to 88%. It was safely Democratic.", "pviNew": -19, "pviOld": -18 }
  ],
  "5503": [
    { "year": 2022, "description": "WI-3 kept most of its previous shape, taking in the rest of Richland County and taking 12% of Sauk County. It leaned Republican.", "pviNew": 4, "pviOld": 4 }
  ],
  "5504": [
    { "year": 2022, "description": "WI-4 was substantially redrawn, trading territory with WI-5 within the same counties. It was safely Democratic.", "pviNew": -25, "pviOld": -25 }
  ],
  "5505": [
    { "year": 2022, "description": "WI-5 kept most of its previous shape, taking in the rest of Waukesha County and cutting its share of Milwaukee County from 17% to 7%. It was solidly Republican.", "pviNew": 14, "pviOld": 11 }
  ],
  "5506": [
    { "year": 2022, "description": "WI-6 kept most of its previous shape, taking 24% of Calumet County and raising its share of Winnebago County from 80% to 92%. It was solidly Republican.", "pviNew": 10, "pviOld": 10 }
  ],
  "5507": [
    { "year": 2022, "description": "WI-7 kept most of its previous shape, trading territory with WI-3 within the same counties. It was solidly Republican.", "pviNew": 12, "pviOld": 12 }
  ],
  "5508": [
    { "year": 2022, "description": "WI-8 kept most of its previous shape, cutting its share of Calumet County from 100% to 76% and cutting its share of Winnebago County from 20% to 8%. It was solidly Republican.", "pviNew": 10, "pviOld": 10 }
  ],
  "0101": [
    { "year": 2026, "description": "AL-1 gave up the Wiregrass — Dale, Coffee, Geneva, Houston and Henry counties — and took in all of Mobile County, whose share rose from 60% to 100%. The district shrank by nearly 40% in area and stays safely Republican.", "pviNew": 17, "pviOld": 28 },
    { "year": 2024, "description": "AL-1 traded its northern and western reaches for the Wiregrass: out went Washington and Monroe counties and 40% of Mobile County, in came Dale, Coffee, Covington, Geneva, Houston and Henry counties plus the rest of Escambia. It stayed safely Republican.", "pviNew": 28, "pviOld": 16 },
    { "year": 2022, "description": "AL-1 kept most of its previous shape, dropping out of Clarke County and cutting its share of Escambia County from 100% to 85%. It was safely Republican.", "pviNew": 16, "pviOld": 16 }
  ],
  "0102": [
    { "year": 2026, "description": "AL-2 traded its Mobile-to-Montgomery shape for the Wiregrass, adding Dale, Houston, Geneva, Coffee, Henry and Lowndes counties and 47% of Elmore while giving up Monroe, Washington and Conecuh and its shares of Mobile and Clarke. The Black-opportunity seat Democrats won in 2024 reverted to a Republican-leaning district.", "pviNew": 7, "pviOld": -4 },
    { "year": 2024, "description": "AL-2 was the seat the court-ordered map created. It gave up the entire Wiregrass — Dale, Coffee, Covington, Geneva, Houston and Henry counties — and reached west instead for Washington, Monroe, Russell and Macon counties, 40% of Mobile and nearly all of Montgomery. About half its area was replaced, turning a safely Republican seat into a Democratic-leaning one.", "pviNew": -4, "pviOld": 17 },
    { "year": 2022, "description": "AL-2 kept most of its previous shape, taking 15% of Escambia County and raising its share of Montgomery County from 69% to 83%. It was safely Republican.", "pviNew": 17, "pviOld": 17 }
  ],
  "0103": [
    { "year": 2026, "description": "AL-3's east Alabama lines were left unchanged. It remains safely Republican.", "pviNew": 23, "pviOld": 23 },
    { "year": 2024, "description": "AL-3 picked up Etowah County and gave up Coosa, Russell and Macon counties as the districts to its south and west were rebuilt. It remained safely Republican.", "pviNew": 23, "pviOld": 19 },
    { "year": 2022, "description": "AL-3 kept most of its previous shape, adding Coosa County, taking 24% of Chilton County and taking in the rest of Cherokee County. It was safely Republican.", "pviNew": 19, "pviOld": 18 }
  ],
  "0104": [
    { "year": 2026, "description": "AL-4's north Alabama lines were left unchanged, including its share of Tuscaloosa County. It stays safely Republican.", "pviNew": 33, "pviOld": 33 },
    { "year": 2024, "description": "AL-4 added Blount County and larger shares of Lauderdale and Tuscaloosa, giving up Lawrence County and its share of Etowah. It stayed safely Republican.", "pviNew": 33, "pviOld": 33 },
    { "year": 2022, "description": "AL-4 kept most of its previous shape, taking 51% of Lauderdale County, cutting its share of Tuscaloosa County from 62% to 43% and dropping out of Cherokee County. It was safely Republican.", "pviNew": 33, "pviOld": 34 }
  ],
  "0105": [
    { "year": 2026, "description": "AL-5's Huntsville-area lines were essentially unchanged. It remains safely Republican.", "pviNew": 15, "pviOld": 17 },
    { "year": 2024, "description": "AL-5 took all of Lawrence County and cut its share of Lauderdale from 49% to 28%, otherwise keeping its north Alabama shape. It remained safely Republican.", "pviNew": 17, "pviOld": 17 },
    { "year": 2022, "description": "AL-5 kept most of its previous shape, cutting its share of Lauderdale County from 99% to 49%. It was safely Republican.", "pviNew": 17, "pviOld": 17 }
  ],
  "0106": [
    { "year": 2026, "description": "AL-6 cut its share of Elmore County from 99% to 53%, passing the rest to AL-2, and was otherwise little changed around Birmingham's suburbs. It stays safely Republican.", "pviNew": 17, "pviOld": 22 },
    { "year": 2024, "description": "AL-6 shifted south to take Coosa, Elmore and Autauga counties and the rest of Chilton, dropping Blount County and cutting its share of Jefferson from 57% to 40%. It stayed safely Republican.", "pviNew": 22, "pviOld": 18 },
    { "year": 2022, "description": "AL-6 was reshaped, taking in the rest of Blount County, giving up Coosa County and cutting its share of Chilton County from 100% to 76%. It was safely Republican.", "pviNew": 18, "pviOld": 22 }
  ],
  "0107": [
    { "year": 2026, "description": "AL-7 expanded south and west, taking in Conecuh, Monroe and Washington counties and the rest of Clarke, while giving up Lowndes County. It remains the state's one solidly Democratic seat.", "pviNew": -10, "pviOld": -12 },
    { "year": 2024, "description": "AL-7 raised its share of Jefferson County and Birmingham from 43% to 59% while giving up Montgomery County and parts of Clarke and Tuscaloosa. It remained the state's solidly Democratic seat.", "pviNew": -12, "pviOld": -14 },
    { "year": 2022, "description": "AL-7 kept most of its previous shape, raising its share of Jefferson County from 21% to 43% and raising its share of Tuscaloosa County from 37% to 57%. It was solidly Democratic.", "pviNew": -14, "pviOld": -19 }
  ],
  "0401": [
    { "year": 2022, "description": "AZ-1 was rebuilt almost from scratch, taking 17% of Maricopa County, giving up Coconino, Greenlee, Navajo, Graham and Apache counties and dropping out of Pinal County. It was a Republican-leaning toss-up.", "pviNew": 2, "pviOld": 2 }
  ],
  "0402": [
    { "year": 2022, "description": "AZ-2 was rebuilt almost from scratch, adding Coconino, Gila, Navajo, Apache and Yavapai counties, taking 55% of Pinal County and taking 37% of Graham County. It leaned Republican.", "pviNew": 6, "pviOld": -2 }
  ],
  "0403": [
    { "year": 2022, "description": "AZ-3 was rebuilt almost from scratch, giving up Santa Cruz County, dropping out of Pima County and dropping out of Maricopa County. It was safely Democratic.", "pviNew": -24, "pviOld": -13 }
  ],
  "0404": [
    { "year": 2022, "description": "AZ-4 was rebuilt almost from scratch, giving up La Paz County, dropping out of Mohave County and dropping out of Yavapai County. It was a Democratic-leaning toss-up.", "pviNew": -2, "pviOld": 22 }
  ],
  "0405": [
    { "year": 2022, "description": "AZ-5 was reshaped, trading territory with AZ-4 within the same counties. It was solidly Republican.", "pviNew": 11, "pviOld": 11 }
  ],
  "0406": [
    { "year": 2022, "description": "AZ-6 was rebuilt almost from scratch, adding Greenlee County, taking 93% of Cochise County and taking 63% of Graham County. It was a Republican-leaning toss-up.", "pviNew": 3, "pviOld": 5 }
  ],
  "0407": [
    { "year": 2022, "description": "AZ-7 was rebuilt almost from scratch, adding Santa Cruz County, taking 81% of Pima County and taking 44% of Yuma County. It was safely Democratic.", "pviNew": -15, "pviOld": -24 }
  ],
  "0408": [
    { "year": 2022, "description": "AZ-8 was reshaped, trading territory with AZ-4 and AZ-6 within the same counties. It was solidly Republican.", "pviNew": 10, "pviOld": 11 }
  ],
  "0409": [
    { "year": 2022, "description": "AZ-9 was rebuilt almost from scratch, adding La Paz County, taking 93% of Mohave County and taking 56% of Yuma County. It was safely Republican.", "pviNew": 16, "pviOld": -9 }
  ],
  "0501": [
    { "year": 2022, "description": "AR-1 kept most of its previous shape, adding Boone and Marion counties, taking 16% of Pulaski County and giving up Cleburne County. It was safely Republican.", "pviNew": 22, "pviOld": 21 }
  ],
  "0502": [
    { "year": 2022, "description": "AR-2 kept most of its previous shape, adding Cleburne County and cutting its share of Pulaski County from 100% to 70%. It was solidly Republican.", "pviNew": 9, "pviOld": 7 }
  ],
  "0503": [
    { "year": 2022, "description": "AR-3 was substantially redrawn, adding Madison County, taking in the rest of Crawford County and raising its share of Sebastian County from 50% to 61%. It was safely Republican.", "pviNew": 15, "pviOld": 17 }
  ],
  "0504": [
    { "year": 2022, "description": "AR-4 kept most of its previous shape, adding Pope County, taking in the rest of Newton County and taking in the rest of Jefferson County. It was safely Republican.", "pviNew": 20, "pviOld": 20 }
  ],
  "0601": [
    { "year": 2026, "description": "CA-1 swung west off the Oregon border, giving up Modoc, Siskiyou and Shasta counties along with Sutter, Colusa and its share of Yuba. In their place it took Sierra and Plumas counties, most of Lake, 61% of Mendocino and 39% of Sonoma — a trade that turned a safely Republican seat into a Democratic-leaning one.", "pviNew": -7, "pviOld": 12 },
    { "year": 2022, "description": "CA-1 was reshaped, adding Colusa and Sutter counties, taking in the rest of Glenn County and taking 33% of Yuba County. It was solidly Republican.", "pviNew": 12, "pviOld": 11 }
  ],
  "0602": [
    { "year": 2026, "description": "CA-2 nearly doubled in area, taking Modoc, Siskiyou and Shasta counties from CA-1 while giving up most of Mendocino, down from 100% to 39%, and half its share of Sonoma. It absorbed the conservative far north and remains solidly Democratic, though less lopsidedly so.", "pviNew": -13, "pviOld": -23 },
    { "year": 2022, "description": "CA-2 kept most of its previous shape, trading territory with CA-5 within the same counties. It was safely Democratic.", "pviNew": -24, "pviOld": -23 }
  ],
  "0603": [
    { "year": 2026, "description": "CA-3 shed the long spine it had run down the eastern Sierra — Inyo, Mono, Alpine, Plumas, Sierra and Yuba counties — cutting its area by 84%. The compact new seat sits on Placer, El Dorado and Nevada counties with a larger slice of Sacramento County, up from 9% to 17%, and now leans Democratic.", "pviNew": -6, "pviOld": 4 },
    { "year": 2022, "description": "CA-3 was rebuilt almost from scratch, adding Sierra, Nevada, Inyo, Placer, Alpine and Plumas counties and one more, taking 75% of El Dorado County and giving up Colusa, Sutter and Yolo counties. California lost a seat in the 2020 reapportionment, which shifted lines across the state. It leaned Republican.", "pviNew": 4, "pviOld": -5 }
  ],
  "0604": [
    { "year": 2026, "description": "CA-4 moved into the Sacramento Valley, adding Yuba, Sutter and Colusa counties and a slice of Placer while giving up Solano County entirely and most of Lake. Trading wine-country ground for farmland left it solidly Democratic rather than safely so.", "pviNew": -8, "pviOld": -17 },
    { "year": 2022, "description": "CA-4 was rebuilt almost from scratch, adding Napa, Lake and Yolo counties, taking 56% of Solano County and taking 20% of Sonoma County. California lost a seat in the 2020 reapportionment, which shifted lines across the state. It was safely Democratic.", "pviNew": -17, "pviOld": 8 }
  ],
  "0605": [
    { "year": 2026, "description": "CA-5 more than doubled in area, absorbing the eastern Sierra counties CA-3 gave up — Inyo, Mono and Alpine — plus larger shares of Madera and Stanislaus. It remains solidly Republican.", "pviNew": 10, "pviOld": 9 },
    { "year": 2022, "description": "CA-5 was rebuilt almost from scratch, adding Tuolumne, Calaveras, Mariposa and Amador counties, taking 69% of Madera County and taking 36% of Fresno County. California lost a seat in the 2020 reapportionment, which shifted lines across the state. It was solidly Republican.", "pviNew": 9, "pviOld": -22 }
  ],
  "0606": [
    { "year": 2026, "description": "CA-6 was substantially reshuffled around Sacramento, with about half its area coming from the old CA-3 and CA-7 while its own share of Sacramento County fell from 25% to 12%. It stays Democratic-leaning.", "pviNew": -5, "pviOld": -7 },
    { "year": 2022, "description": "CA-6 was substantially redrawn, raising its share of Sacramento County from 14% to 25%. California lost a seat in the 2020 reapportionment, which shifted lines across the state. It leaned Democratic.", "pviNew": -7, "pviOld": -21 }
  ],
  "0607": [
    { "year": 2026, "description": "CA-7 doubled in area, reaching east and south to add 29% of El Dorado County and 26% of San Joaquin, while its share of Sacramento County slipped from 65% to 56%. It remains Democratic but by a narrower margin.", "pviNew": -7, "pviOld": -17 },
    { "year": 2022, "description": "CA-7 was reshaped, trading territory with CA-3, CA-6 and CA-9 within the same counties. California lost a seat in the 2020 reapportionment, which shifted lines across the state. It was safely Democratic.", "pviNew": -17, "pviOld": -5 }
  ],
  "0608": [
    { "year": 2026, "description": "CA-8 took all of Solano County, up from 42%, along with new shares of Yolo, Sacramento and San Joaquin, more than doubling its area. Its share of Contra Costa County fell from 23% to 11%, and it stays safely Democratic.", "pviNew": -19, "pviOld": -26 },
    { "year": 2022, "description": "CA-8 was rebuilt almost from scratch, taking 42% of Solano County, taking 23% of Contra Costa County and giving up Inyo, Mono and San Bernardino counties. California lost a seat in the 2020 reapportionment, which shifted lines across the state. It was safely Democratic.", "pviNew": -26, "pviOld": 8 }
  ],
  "0609": [
    { "year": 2026, "description": "CA-9's share of San Joaquin County dropped from 84% to 36% and it left Stanislaus County altogether, more than halving its area, while gaining ground in Contra Costa. It remains solidly Democratic.", "pviNew": -8, "pviOld": -5 },
    { "year": 2022, "description": "CA-9 kept most of its previous shape, cutting its share of Contra Costa County from 22% to 6%. It leaned Democratic.", "pviNew": -5, "pviOld": -8 }
  ],
  "0610": [
    { "year": 2026, "description": "CA-10 picked up territory from CA-8, CA-9 and CA-14 across the East Bay, raising its share of Alameda County from 1% to 7%. It stays safely Democratic.", "pviNew": -18, "pviOld": -18 },
    { "year": 2022, "description": "CA-10 was rebuilt almost from scratch, taking 71% of Contra Costa County, giving up Stanislaus County and dropping out of San Joaquin County. California lost a seat in the 2020 reapportionment, which shifted lines across the state. It was safely Democratic.", "pviNew": -18, "pviOld": 0 }
  ],
  "0611": [
    { "year": 2026, "description": "CA-11's San Francisco lines were essentially unchanged. It remains one of the most Democratic districts in the country.", "pviNew": -36, "pviOld": -37 },
    { "year": 2022, "description": "CA-11 was rebuilt almost from scratch, adding San Francisco County and dropping out of Contra Costa County. California lost a seat in the 2020 reapportionment, which shifted lines across the state. It was safely Democratic.", "pviNew": -37, "pviOld": -24 }
  ],
  "0612": [
    { "year": 2026, "description": "CA-12's Oakland-area lines were essentially unchanged. It stays safely Democratic.", "pviNew": -39, "pviOld": -40 },
    { "year": 2022, "description": "CA-12 was rebuilt almost from scratch, taking 12% of Alameda County and dropping out of San Francisco County. California lost a seat in the 2020 reapportionment, which shifted lines across the state. It was safely Democratic.", "pviNew": -40, "pviOld": -38 }
  ],
  "0613": [
    { "year": 2026, "description": "CA-13's share of Fresno County collapsed from 43% to 6% and its share of Madera fell from 31% to 20%, cutting its area by nearly 40%, with most of that territory going to CA-22 and CA-18. It remains a Central Valley toss-up.", "pviNew": -2, "pviOld": -4 },
    { "year": 2022, "description": "CA-13 was rebuilt almost from scratch, adding Merced County, taking 56% of Stanislaus County and taking 43% of Fresno County. California lost a seat in the 2020 reapportionment, which shifted lines across the state. It leaned Democratic.", "pviNew": -4, "pviOld": -40 }
  ],
  "0614": [
    { "year": 2026, "description": "CA-14 gave up a small share of Alameda County to CA-10 and exchanged minor territory with its Peninsula neighbors. It stays safely Democratic.", "pviNew": -19, "pviOld": -22 },
    { "year": 2022, "description": "CA-14 was rebuilt almost from scratch, taking 78% of Alameda County, dropping out of San Mateo County and dropping out of San Francisco County. California lost a seat in the 2020 reapportionment, which shifted lines across the state. It was safely Democratic.", "pviNew": -22, "pviOld": -28 }
  ],
  "0615": [
    { "year": 2026, "description": "CA-15's San Mateo County and southern San Francisco lines were essentially unchanged. It remains safely Democratic.", "pviNew": -26, "pviOld": -28 },
    { "year": 2022, "description": "CA-15 was rebuilt almost from scratch, taking 25% of San Mateo County and dropping out of Alameda County. California lost a seat in the 2020 reapportionment, which shifted lines across the state. It was safely Democratic.", "pviNew": -28, "pviOld": -22 }
  ],
  "0616": [
    { "year": 2026, "description": "CA-16's Silicon Valley lines were essentially unchanged, with only small changes along its edges. It stays safely Democratic.", "pviNew": -25, "pviOld": -26 },
    { "year": 2022, "description": "CA-16 was rebuilt almost from scratch, taking 74% of San Mateo County, taking 14% of Santa Clara County and giving up Merced County. California lost a seat in the 2020 reapportionment, which shifted lines across the state. It was safely Democratic.", "pviNew": -26, "pviOld": -9 }
  ],
  "0617": [
    { "year": 2026, "description": "CA-17 kept its San Jose-area shape, trading small amounts of territory with CA-14, CA-16 and CA-18. It remains safely Democratic.", "pviNew": -21, "pviOld": -23 },
    { "year": 2022, "description": "CA-17 kept most of its previous shape, trading territory with CA-19 and CA-18 within the same counties. It was safely Democratic.", "pviNew": -23, "pviOld": -24 }
  ],
  "0618": [
    { "year": 2026, "description": "CA-18 expanded inland from the coast, adding 24% of Kings County and 16% of Fresno County from CA-13 and CA-22. It stays safely Democratic.", "pviNew": -16, "pviOld": -21 },
    { "year": 2022, "description": "CA-18 was rebuilt almost from scratch, adding San Benito County, taking 73% of Monterey County and raising its share of Santa Clara County from 18% to 57%. California lost a seat in the 2020 reapportionment, which shifted lines across the state. It was safely Democratic.", "pviNew": -21, "pviOld": -27 }
  ],
  "0619": [
    { "year": 2026, "description": "CA-19's central coast lines were essentially unchanged. It remains safely Democratic.", "pviNew": -18, "pviOld": -18 },
    { "year": 2022, "description": "CA-19 was rebuilt almost from scratch, taking 89% of Santa Cruz County, taking 40% of San Luis Obispo County and cutting its share of Santa Clara County from 70% to 18%. California lost a seat in the 2020 reapportionment, which shifted lines across the state. It was safely Democratic.", "pviNew": -18, "pviOld": -23 }
  ],
  "0620": [
    { "year": 2026, "description": "CA-20 took slightly larger shares of Tulare, Kings and Kern counties from CA-22 and CA-21. It remains the most Republican district in California.", "pviNew": 16, "pviOld": 16 },
    { "year": 2022, "description": "CA-20 was rebuilt almost from scratch, taking 70% of Tulare County, taking 65% of Kern County and giving up Monterey and San Benito counties. California lost a seat in the 2020 reapportionment, which shifted lines across the state. It was safely Republican.", "pviNew": 16, "pviOld": -23 }
  ],
  "0621": [
    { "year": 2026, "description": "CA-21 lost about 30% of its area around Fresno to CA-20 and CA-22, taking only small amounts back. It stays Democratic-leaning but is more competitive than before.", "pviNew": -5, "pviOld": -9 },
    { "year": 2022, "description": "CA-21 was rebuilt almost from scratch, giving up Kings County, cutting its share of Fresno County from 47% to 8% and dropping out of Kern County. California lost a seat in the 2020 reapportionment, which shifted lines across the state. It was solidly Democratic.", "pviNew": -9, "pviOld": -5 }
  ],
  "0622": [
    { "year": 2026, "description": "CA-22 moved north in the Central Valley, taking 23% of Fresno County from CA-13 while its shares of Kings, down from 82% to 53%, and Kern, down from 27% to 20%, fell. The shift made this Republican-held seat a genuine toss-up.", "pviNew": -1, "pviOld": -5 },
    { "year": 2022, "description": "CA-22 was rebuilt almost from scratch, taking 82% of Kings County and taking 27% of Kern County. California lost a seat in the 2020 reapportionment, which shifted lines across the state. It leaned Democratic.", "pviNew": -5, "pviOld": 6 }
  ],
  "0623": [
    { "year": 2026, "description": "CA-23 expanded across the desert, adding a quarter of Riverside County from CA-25 and raising its share of San Bernardino County from 84% to 96%. It remains solidly Republican.", "pviNew": 9, "pviOld": 8 },
    { "year": 2022, "description": "CA-23 was rebuilt almost from scratch, taking 84% of San Bernardino County, dropping out of Tulare County and cutting its share of Kern County from 77% to 8%. California lost a seat in the 2020 reapportionment, which shifted lines across the state. It was solidly Republican.", "pviNew": 8, "pviOld": 12 }
  ],
  "0624": [
    { "year": 2026, "description": "CA-24's central coast lines were essentially unchanged apart from a small exchange with CA-26. It stays solidly Democratic.", "pviNew": -13, "pviOld": -13 },
    { "year": 2022, "description": "CA-24 was reshaped, cutting its share of San Luis Obispo County from 100% to 60% and cutting its share of Ventura County from 45% to 9%. It was solidly Democratic.", "pviNew": -13, "pviOld": -10 }
  ],
  "0625": [
    { "year": 2026, "description": "CA-25 gave up a third of its area to CA-23, its share of Riverside County falling from 71% to 50% and San Bernardino from 13% to 1%. It remains Democratic-leaning.", "pviNew": -4, "pviOld": -6 },
    { "year": 2022, "description": "CA-25 was rebuilt almost from scratch, adding Imperial County, taking 71% of Riverside County and taking 13% of San Bernardino County. California lost a seat in the 2020 reapportionment, which shifted lines across the state. It leaned Democratic.", "pviNew": -6, "pviOld": -3 }
  ],
  "0626": [
    { "year": 2026, "description": "CA-26 reached east out of Ventura County into Los Angeles County, raising its share there from 1% to 14% with territory from CA-27. It stays solidly Democratic.", "pviNew": -9, "pviOld": -8 },
    { "year": 2022, "description": "CA-26 was reshaped, raising its share of Ventura County from 51% to 90%. It was solidly Democratic.", "pviNew": -8, "pviOld": -10 }
  ],
  "0627": [
    { "year": 2026, "description": "CA-27's share of Los Angeles County fell from 37% to 20%, nearly halving its area, with most of the lost ground going to CA-26 and CA-30. It remains Democratic-leaning.", "pviNew": -6, "pviOld": -4 },
    { "year": 2022, "description": "CA-27 was rebuilt almost from scratch, raising its share of Los Angeles County from 17% to 38%. California lost a seat in the 2020 reapportionment, which shifted lines across the state. It leaned Democratic.", "pviNew": -4, "pviOld": -18 }
  ],
  "0628": [
    { "year": 2026, "description": "CA-28 took territory from CA-31 in the San Gabriel Valley and gave smaller pieces to CA-31, CA-30 and CA-35. It stays solidly Democratic.", "pviNew": -14, "pviOld": -16 },
    { "year": 2022, "description": "CA-28 was rebuilt almost from scratch, trading territory with CA-27 and CA-8 within the same counties. California lost a seat in the 2020 reapportionment, which shifted lines across the state. It was safely Democratic.", "pviNew": -16, "pviOld": -23 }
  ],
  "0629": [
    { "year": 2026, "description": "CA-29 was substantially rebuilt in the San Fernando Valley: about half its old area went to CA-30, and a third of its new area came from CA-30 and CA-32. It remains safely Democratic.", "pviNew": -19, "pviOld": -26 },
    { "year": 2022, "description": "CA-29 was reshaped, trading territory with CA-28, CA-30 and CA-25 within the same counties. California lost a seat in the 2020 reapportionment, which shifted lines across the state. It was safely Democratic.", "pviNew": -26, "pviOld": -27 }
  ],
  "0630": [
    { "year": 2026, "description": "CA-30 more than doubled in area, absorbing territory from CA-27 and CA-29 and raising its share of Los Angeles County from 4% to 10%. It stays safely Democratic.", "pviNew": -21, "pviOld": -23 },
    { "year": 2022, "description": "CA-30 was rebuilt almost from scratch, trading territory with CA-28, CA-33 and CA-25 within the same counties. California lost a seat in the 2020 reapportionment, which shifted lines across the state. It was safely Democratic.", "pviNew": -23, "pviOld": -20 }
  ],
  "0631": [
    { "year": 2026, "description": "CA-31 was heavily reworked in the San Gabriel Valley, giving about half its old area to CA-28 and CA-38 and drawing a similar share of its new area from CA-35, CA-28 and CA-38. It remains solidly Democratic.", "pviNew": -8, "pviOld": -15 },
    { "year": 2022, "description": "CA-31 was rebuilt almost from scratch, trading territory with CA-27 and CA-32 within the same counties. California lost a seat in the 2020 reapportionment, which shifted lines across the state. It was safely Democratic.", "pviNew": -15, "pviOld": -9 }
  ],
  "0632": [
    { "year": 2026, "description": "CA-32 took territory from CA-26 and CA-27 in the western San Fernando Valley and gave similar amounts back to CA-26, CA-29 and CA-27. It stays solidly Democratic.", "pviNew": -14, "pviOld": -20 },
    { "year": 2022, "description": "CA-32 was rebuilt almost from scratch, trading territory with CA-33 and CA-30 within the same counties. California lost a seat in the 2020 reapportionment, which shifted lines across the state. It was safely Democratic.", "pviNew": -20, "pviOld": -17 }
  ],
  "0633": [
    { "year": 2026, "description": "CA-33 gained territory from CA-39, CA-23 and CA-35 and gave up smaller pieces to CA-28 and CA-23. It is now Democratic-leaning rather than solidly Democratic.", "pviNew": -7, "pviOld": -12 },
    { "year": 2022, "description": "CA-33 was rebuilt almost from scratch, trading territory with CA-31, CA-35 and CA-8 within the same counties. California lost a seat in the 2020 reapportionment, which shifted lines across the state. It was solidly Democratic.", "pviNew": -12, "pviOld": -19 }
  ],
  "0634": [
    { "year": 2026, "description": "CA-34's central Los Angeles lines were essentially unchanged. It remains safely Democratic.", "pviNew": -28, "pviOld": -32 },
    { "year": 2022, "description": "CA-34 kept most of its previous shape, trading territory with CA-40, CA-27 and CA-37 within the same counties. It was safely Democratic.", "pviNew": -32, "pviOld": -34 }
  ],
  "0635": [
    { "year": 2026, "description": "CA-35 drew more than a third of its area from the old CA-40 and CA-41 and gave about a quarter of its former territory to CA-31 and CA-33. It is now Democratic-leaning rather than solidly Democratic.", "pviNew": -6, "pviOld": -13 },
    { "year": 2022, "description": "CA-35 kept most of its previous shape, trading territory with CA-42, CA-31 and CA-39 within the same counties. It was solidly Democratic.", "pviNew": -13, "pviOld": -17 }
  ],
  "0636": [
    { "year": 2026, "description": "CA-36's western Los Angeles County lines were essentially unchanged. It stays safely Democratic.", "pviNew": -21, "pviOld": -21 },
    { "year": 2022, "description": "CA-36 was rebuilt almost from scratch, dropping out of Riverside County. California lost a seat in the 2020 reapportionment, which shifted lines across the state. It was safely Democratic.", "pviNew": -21, "pviOld": -4 }
  ],
  "0637": [
    { "year": 2026, "description": "CA-37's central Los Angeles lines were essentially unchanged. It remains safely Democratic.", "pviNew": -33, "pviOld": -37 },
    { "year": 2022, "description": "CA-37 was reshaped, trading territory with CA-40 and CA-43 within the same counties. California lost a seat in the 2020 reapportionment, which shifted lines across the state. It was safely Democratic.", "pviNew": -37, "pviOld": -36 }
  ],
  "0638": [
    { "year": 2026, "description": "CA-38 was substantially rebuilt: about 70% of the area it gave up went to the new CA-41, while half its new area came from the old CA-40, CA-31 and CA-42. Its share of Orange County rose from 1% to 6% and it stays solidly Democratic.", "pviNew": -8, "pviOld": -14 },
    { "year": 2022, "description": "CA-38 was reshaped, trading territory with CA-39 and CA-32 within the same counties. It was solidly Democratic.", "pviNew": -14, "pviOld": -17 }
  ],
  "0639": [
    { "year": 2026, "description": "CA-39 took a small amount of territory from the old CA-41 and gave up about a tenth of its area, mostly to CA-33. It is now Democratic-leaning rather than solidly Democratic.", "pviNew": -7, "pviOld": -12 },
    { "year": 2022, "description": "CA-39 was rebuilt almost from scratch, dropping out of Orange County. California lost a seat in the 2020 reapportionment, which shifted lines across the state. It was solidly Democratic.", "pviNew": -12, "pviOld": -3 }
  ],
  "0640": [
    { "year": 2026, "description": "CA-40 nearly doubled in area, taking 70% of its territory from the old CA-41 and CA-48 and picking up 7% of Riverside County, while its share of Orange County fell from 43% to 31%. It is the one California seat the new map made more Republican.", "pviNew": 6, "pviOld": 2 },
    { "year": 2022, "description": "CA-40 was rebuilt almost from scratch, taking 43% of Orange County. California lost a seat in the 2020 reapportionment, which shifted lines across the state. It was a Republican-leaning toss-up.", "pviNew": 2, "pviOld": -31 }
  ],
  "0641": [
    { "year": 2026, "description": "CA-41 shares no territory at all with its predecessor. The old district sat entirely inside Riverside County; the new one is 93% smaller and straddles the Los Angeles-Orange county line, built from the old CA-38, CA-42, CA-45 and CA-44. The renumbering turned a Republican-held seat into a solidly Democratic one.", "pviNew": -9, "pviOld": 3 },
    { "year": 2022, "description": "CA-41 was rebuilt almost from scratch, taking 19% of Riverside County. California lost a seat in the 2020 reapportionment, which shifted lines across the state. It was a Republican-leaning toss-up.", "pviNew": 3, "pviOld": -12 }
  ],
  "0642": [
    { "year": 2026, "description": "CA-42 reached south into Orange County for the first time, from 0% to 9% of the county, taking most of that territory from CA-47, and gave pieces of its old area to the new CA-41, CA-44 and CA-38. It remains solidly Democratic but much less lopsided than before.", "pviNew": -8, "pviOld": -22 },
    { "year": 2022, "description": "CA-42 was rebuilt almost from scratch, dropping out of Riverside County. California lost a seat in the 2020 reapportionment, which shifted lines across the state. It was safely Democratic.", "pviNew": -22, "pviOld": 7 }
  ],
  "0643": [
    { "year": 2026, "description": "CA-43's south Los Angeles County lines were essentially unchanged. It remains safely Democratic.", "pviNew": -27, "pviOld": -32 },
    { "year": 2022, "description": "CA-43 was reshaped, trading territory with CA-44, CA-33 and CA-37 within the same counties. It was safely Democratic.", "pviNew": -32, "pviOld": -20 }
  ],
  "0644": [
    { "year": 2026, "description": "CA-44 took territory from CA-42 and gave about a fifth of its old area to the new CA-41 and to CA-42. It stays safely Democratic.", "pviNew": -20, "pviOld": -24 },
    { "year": 2022, "description": "CA-44 was reshaped, trading territory with CA-47, CA-43 and CA-38 within the same counties. It was safely Democratic.", "pviNew": -24, "pviOld": -32 }
  ],
  "0645": [
    { "year": 2026, "description": "CA-45 was reworked in Orange County, drawing about a quarter of its area from CA-47, CA-38 and CA-46 while giving up a similar share to CA-46 and the new CA-41. It remains a toss-up.", "pviNew": -3, "pviOld": -2 },
    { "year": 2022, "description": "CA-45 was rebuilt almost from scratch, cutting its share of Orange County from 41% to 11%. California lost a seat in the 2020 reapportionment, which shifted lines across the state. It was a Democratic-leaning toss-up.", "pviNew": -2, "pviOld": -3 }
  ],
  "0646": [
    { "year": 2026, "description": "CA-46 grew by a third in northern Orange County, taking territory from CA-45 and CA-40. It stays solidly Democratic.", "pviNew": -10, "pviOld": -15 },
    { "year": 2022, "description": "CA-46 was reshaped, trading territory with CA-39 and CA-47 within the same counties. It was safely Democratic.", "pviNew": -15, "pviOld": -16 }
  ],
  "0647": [
    { "year": 2026, "description": "CA-47 gave more than half its old area to CA-42 and rebuilt itself from the old CA-40 and CA-49 along the Orange County coast. It remains Democratic-leaning.", "pviNew": -6, "pviOld": -3 },
    { "year": 2022, "description": "CA-47 was rebuilt almost from scratch, taking 25% of Orange County. California lost a seat in the 2020 reapportionment, which shifted lines across the state. It was a Democratic-leaning toss-up.", "pviNew": -3, "pviOld": -14 }
  ],
  "0648": [
    { "year": 2026, "description": "CA-48 moved north into Riverside County, its share rising from 5% to 13% with territory from the old CA-41, while its share of San Diego County fell from 77% to 47%. The Republican-held seat became a narrow toss-up.", "pviNew": -2, "pviOld": 9 },
    { "year": 2022, "description": "CA-48 was rebuilt almost from scratch, taking 77% of San Diego County and dropping out of Orange County. California lost a seat in the 2020 reapportionment, which shifted lines across the state. It was solidly Republican.", "pviNew": 9, "pviOld": 1 }
  ],
  "0649": [
    { "year": 2026, "description": "CA-49 expanded along the northern San Diego County coast with territory from CA-50 and CA-48. It remains Democratic-leaning.", "pviNew": -7, "pviOld": -3 },
    { "year": 2022, "description": "CA-49 was reshaped, trading territory with CA-48, CA-50 and CA-45 within the same counties. It was a Democratic-leaning toss-up.", "pviNew": -3, "pviOld": -4 }
  ],
  "0650": [
    { "year": 2026, "description": "CA-50 took more than half its new area from CA-48 and CA-51, raising its share of San Diego County from 6% to 10%, and gave up a comparable amount to CA-49 and CA-48. It stays solidly Democratic.", "pviNew": -10, "pviOld": -14 },
    { "year": 2022, "description": "CA-50 was rebuilt almost from scratch, cutting its share of San Diego County from 65% to 6%. California lost a seat in the 2020 reapportionment, which shifted lines across the state. It was solidly Democratic.", "pviNew": -14, "pviOld": 8 }
  ],
  "0651": [
    { "year": 2026, "description": "CA-51 nearly tripled in area, taking 86% of its territory from CA-48 and raising its share of San Diego County from 5% to 14%, while most of its old area went to CA-50. It remains solidly Democratic.", "pviNew": -10, "pviOld": -12 },
    { "year": 2022, "description": "CA-51 was rebuilt almost from scratch, giving up Imperial County and dropping out of San Diego County. California lost a seat in the 2020 reapportionment, which shifted lines across the state. It was solidly Democratic.", "pviNew": -12, "pviOld": -20 }
  ],
  "0652": [
    { "year": 2026, "description": "CA-52 grew fivefold in area, taking 81% of its new territory from CA-48 and raising its share of San Diego County from 3% to 16%. It remains solidly Democratic.", "pviNew": -11, "pviOld": -18 },
    { "year": 2022, "description": "CA-52 was rebuilt almost from scratch, trading territory with CA-51 and CA-53 within the same counties. California lost a seat in the 2020 reapportionment, which shifted lines across the state. It was safely Democratic.", "pviNew": -18, "pviOld": -12 }
  ],
  "0801": [
    { "year": 2022, "description": "CO-1 was reshaped, trading territory with CO-6 and CO-7 within the same counties. It was safely Democratic.", "pviNew": -29, "pviOld": -24 }
  ],
  "0802": [
    { "year": 2022, "description": "CO-2 kept most of its previous shape, adding Routt and Jackson counties, raising its share of Eagle County from 31% to 74% and dropping out of Jefferson County. It was safely Democratic.", "pviNew": -17, "pviOld": -12 }
  ],
  "0803": [
    { "year": 2022, "description": "CO-3 kept most of its previous shape, adding Las Animas and Otero counties, giving up Routt, Jackson, Custer and Lake counties and cutting its share of Eagle County from 69% to 26%. It leaned Republican.", "pviNew": 7, "pviOld": 6 }
  ],
  "0804": [
    { "year": 2022, "description": "CO-4 was reshaped, taking 31% of El Paso County, giving up Las Animas and Otero counties and cutting its share of Weld County from 100% to 80%. It was solidly Republican.", "pviNew": 13, "pviOld": 12 }
  ],
  "0805": [
    { "year": 2022, "description": "CO-5 was rebuilt almost from scratch, giving up Teller, Fremont and Chaffee counties, dropping out of Park County and cutting its share of El Paso County from 100% to 69%. Colorado gained a seat in the 2020 reapportionment, which shifted lines across the state. It was solidly Republican.", "pviNew": 9, "pviOld": 12 }
  ],
  "0806": [
    { "year": 2022, "description": "CO-6 was substantially redrawn, cutting its share of Adams County from 23% to 8%. Colorado gained a seat in the 2020 reapportionment, which shifted lines across the state. It was solidly Democratic.", "pviNew": -9, "pviOld": -6 }
  ],
  "0807": [
    { "year": 2022, "description": "CO-7 was substantially redrawn, adding Teller, Custer, Park, Fremont, Chaffee and Lake counties, raising its share of Jefferson County from 24% to 92% and raising its share of Broomfield County from 12% to 52%. Colorado gained a seat in the 2020 reapportionment, which shifted lines across the state. It leaned Democratic.", "pviNew": -4, "pviOld": -7 }
  ],
  "0808": [
    { "year": 2022, "description": "CO-8 was a new seat, created when Colorado gained a district in the 2020 reapportionment, drawn from parts of Adams, Broomfield and Weld counties. It was evenly split.", "pviNew": 0 }
  ],
  "0901": [
    { "year": 2022, "description": "CT-1 kept most of its previous shape, trading territory with CT-3, CT-5 and CT-2 within the same counties. It was solidly Democratic.", "pviNew": -12, "pviOld": -11 }
  ],
  "0902": [
    { "year": 2022, "description": "CT-2 kept most of its previous shape, trading territory with CT-1 within the same counties. It was a Democratic-leaning toss-up.", "pviNew": -3, "pviOld": -2 }
  ],
  "0903": [
    { "year": 2022, "description": "CT-3 kept most of its previous shape, trading territory with CT-4 within the same counties. It leaned Democratic.", "pviNew": -7, "pviOld": -8 }
  ],
  "0904": [
    { "year": 2022, "description": "CT-4 kept most of its previous shape, trading territory with CT-3 and CT-5 within the same counties. It was solidly Democratic.", "pviNew": -13, "pviOld": -12 }
  ],
  "0905": [
    { "year": 2022, "description": "CT-5 kept most of its previous shape, trading territory with CT-1, CT-3 and CT-4 within the same counties. It was a Democratic-leaning toss-up.", "pviNew": -3, "pviOld": -2 }
  ]
};

export const houseDistrictPvi: Record<string, number> = { "1001": -8, "1201": 18, "1202": 8, "1203": 10, "1204": 5, "1205": 10, "1206": 14, "1207": 5, "1208": 8, "1209": 8, "1210": -13, "1211": 8, "1212": 7, "1213": 5, "1214": 4, "1215": 9, "1216": 7, "1217": 11, "1218": 8, "1219": 14, "1220": -22, "1221": 7, "1222": 4, "1223": -9, "1224": -22, "1225": 3, "1226": 7, "1227": 6, "1228": 10, "1301": 8, "1302": -4, "1303": 15, "1304": -27, "1305": -36, "1306": -25, "1307": 11, "1308": 15, "1309": 17, "1310": 11, "1311": 12, "1312": 7, "1313": -21, "1314": 19, "1501": -13, "1502": -12, "1601": 22, "1602": 13, "1701": -18, "1702": -18, "1703": -17, "1704": -17, "1705": -19, "1706": -3, "1707": -34, "1708": -5, "1709": -19, "1710": -12, "1711": -6, "1712": 22, "1713": -5, "1714": -3, "1715": 20, "1716": 11, "1717": -3, "1801": -1, "1802": 13, "1803": 16, "1804": 15, "1805": 8, "1806": 16, "1807": -21, "1808": 18, "1809": 15, "1901": 4, "1902": 4, "1903": 2, "1904": 15, "2001": 16, "2002": 10, "2003": -2, "2004": 12, "2101": 23, "2102": 20, "2103": -10, "2104": 18, "2105": 32, "2106": 7, "2201": 20, "2202": -25, "2203": 18, "2204": 17, "2205": 17, "2206": 16, "2301": -11, "2302": 4, "2401": 8, "2402": -10, "2403": -12, "2404": -39, "2405": -17, "2406": -3, "2407": -31, "2408": -30, "2501": -8, "2502": -13, "2503": -11, "2504": -11, "2505": -24, "2506": -11, "2507": -34, "2508": -15, "2509": -6, "2601": 11, "2602": 15, "2603": -4, "2604": 3, "2605": 13, "2606": -12, "2607": 0, "2608": 1, "2609": 16, "2610": 3, "2611": -9, "2612": -21, "2613": -22, "2701": 6, "2702": -3, "2703": -11, "2704": -18, "2705": -32, "2706": 10, "2707": 18, "2708": 7, "2801": 18, "2802": -11, "2803": 14, "2804": 21, "2901": -29, "2902": 4, "2903": 14, "2904": 21, "2905": -12, "2906": 20, "2907": 21, "2908": 27, "3001": 5, "3002": 15, "3101": 6, "3102": -3, "3103": 27, "3201": -2, "3202": 7, "3203": -1, "3204": -2, "3301": -2, "3302": -2, "3401": -10, "3402": 5, "3403": -5, "3404": 14, "3405": -2, "3406": -5, "3407": 0, "3408": -15, "3409": -2, "3410": -27, "3411": -5, "3412": -13, "3501": -7, "3502": 0, "3503": -3, "3601": 4, "3602": 6, "3603": 0, "3604": -2, "3605": -24, "3606": -6, "3607": -25, "3608": -24, "3609": -22, "3610": -32, "3611": 10, "3612": -33, "3613": -32, "3614": -19, "3615": -27, "3616": -18, "3617": -1, "3618": -2, "3619": -1, "3620": -8, "3621": 10, "3622": -4, "3623": 10, "3624": 11, "3625": -10, "3626": -11, "3701": 5, "3702": -17, "3703": 6, "3704": -23, "3705": 9, "3706": 9, "3707": 7, "3708": 10, "3709": 8, "3710": 9, "3711": 5, "3712": -24, "3713": 8, "3714": 8, "3801": 18, "3901": 1, "3902": 21, "3903": -21, "3904": 21, "3905": 12, "3906": 17, "3907": 5, "3908": 8, "3909": 5, "3910": 4, "3911": -28, "3912": 15, "3913": -2, "3914": 10, "3915": 5, "4001": 11, "4002": 28, "4003": 23, "4004": 17, "4005": 9, "4101": -20, "4102": 14, "4103": -24, "4104": -6, "4105": -4, "4106": -6, "4201": -1, "4202": -19, "4203": -40, "4204": -8, "4205": -15, "4206": -6, "4207": 1, "4208": 4, "4209": 19, "4210": 3, "4211": 11, "4212": -10, "4213": 23, "4214": 17, "4215": 19, "4216": 11, "4217": -3, "4401": -12, "4402": -4, "4501": 6, "4502": 7, "4503": 21, "4504": 11, "4505": 11, "4506": -13, "4507": 12, "4601": 15, "4701": 29, "4702": 17, "4703": 18, "4704": 11, "4705": 10, "4706": 13, "4707": 11, "4708": 10, "4709": 9, "4801": 24, "4802": 11, "4803": 11, "4804": 12, "4805": 10, "4806": 11, "4807": -13, "4808": 13, "4809": 9, "4810": 10, "4811": 17, "4812": 11, "4813": 23, "4814": 12, "4815": 7, "4816": -11, "4817": 10, "4818": -29, "4819": 25, "4820": -16, "4821": 10, "4822": 11, "4823": 7, "4824": 8, "4825": 11, "4826": 11, "4827": 10, "4828": 3, "4829": -17, "4830": -25, "4831": 11, "4832": 8, "4833": -18, "4834": 3, "4835": 4, "4836": 12, "4837": -30, "4838": 10, "4901": -12, "4902": 15, "4903": 21, "4904": 17, "5001": -17, "5101": 3, "5102": 0, "5103": -18, "5104": -17, "5105": 6, "5106": 12, "5107": -2, "5108": -26, "5109": 22, "5110": -6, "5111": -18, "5301": -15, "5302": -12, "5303": 2, "5304": 10, "5305": 5, "5306": -10, "5307": -39, "5308": -3, "5309": -22, "5310": -9, "5401": 22, "5402": 20, "5501": 2, "5502": -21, "5503": 3, "5504": -26, "5505": 11, "5506": 8, "5507": 11, "5508": 8, "5601": 23, "0101": 17, "0102": 7, "0103": 23, "0104": 33, "0105": 15, "0106": 17, "0107": -10, "0201": 6, "0401": 1, "0402": 7, "0403": -22, "0404": -4, "0405": 10, "0406": 0, "0407": -13, "0408": 8, "0409": 15, "0501": 23, "0502": 8, "0503": 13, "0504": 20, "0601": -7, "0602": -13, "0603": -6, "0604": -8, "0605": 10, "0606": -5, "0607": -7, "0608": -19, "0609": -8, "0610": -18, "0611": -36, "0612": -39, "0613": -2, "0614": -19, "0615": -26, "0616": -25, "0617": -21, "0618": -16, "0619": -18, "0620": 16, "0621": -5, "0622": -1, "0623": 9, "0624": -13, "0625": -4, "0626": -9, "0627": -6, "0628": -14, "0629": -19, "0630": -21, "0631": -8, "0632": -14, "0633": -7, "0634": -28, "0635": -6, "0636": -21, "0637": -33, "0638": -8, "0639": -7, "0640": 6, "0641": -9, "0642": -8, "0643": -27, "0644": -20, "0645": -3, "0646": -10, "0647": -6, "0648": -2, "0649": -7, "0650": -10, "0651": -10, "0652": -11, "0801": -29, "0802": -20, "0803": 5, "0804": 9, "0805": 5, "0806": -11, "0807": -8, "0808": 0, "0901": -12, "0902": -4, "0903": -8, "0904": -13, "0905": -3 };

export const statePvi: Record<string, number> = { "AL": 15, "AK": 6, "AZ": 2, "AR": 15, "CA": -12, "CO": -6, "CT": -8, "DE": -8, "FL": 5, "GA": 1, "HI": -13, "ID": 18, "IL": -6, "IN": 9, "IA": 6, "KS": 8, "KY": 15, "LA": 11, "ME": -4, "MD": -15, "MA": -14, "MI": 0, "MN": -3, "MS": 11, "MO": 9, "MT": 10, "NE": 10, "NV": 1, "NH": -2, "NJ": -4, "NM": -4, "NY": -8, "NC": 1, "ND": 18, "OH": 5, "OK": 17, "OR": -8, "PA": 1, "RI": -8, "SC": 8, "SD": 15, "TN": 14, "TX": 6, "UT": 11, "VT": -17, "VA": -3, "WA": -10, "WV": 21, "WI": 0, "WY": 23 };

export type PresResult = {
  stateAbbr: string;
  electoralVotes: number;
  year: number;
  demPct: number;
  repPct: number;
  margin: number;
  demVotes?: number;
  repVotes?: number;
  voteMargin?: number;
  totalVotes?: number;
  demCandidate?: string;
  repCandidate?: string;
  demIncumbent?: boolean;
  repIncumbent?: boolean;
  demAppointed?: boolean;
  repAppointed?: boolean;
};

export const pres2024: Record<string, number> = { "AK": -13.13, "AL": -30.47, "AR": -30.64, "AZ": -5.53, "CA": 20.14, "CO": 10.99, "CT": 14.51, "DE": 14.7, "FL": -13.1, "GA": -2.19, "HI": 23.11, "IA": -13.21, "ID": -36.49, "IL": 10.9, "IN": -18.96, "KS": -16.12, "KY": -30.53, "LA": -22.01, "MA": 25.2, "MD": 28.54, "ME": 6.94, "MI": -1.42, "MN": 4.24, "MO": -18.41, "MS": -22.89, "MT": -19.93, "NC": -3.21, "ND": -36.45, "NE": -20.46, "NH": 2.78, "NJ": 5.91, "NM": 6, "NV": -3.1, "NY": 12.6, "OH": -11.21, "OK": -34.26, "OR": 14.3, "PA": -1.71, "RI": 13.78, "SC": -17.87, "SD": -29.19, "TN": -29.72, "TX": -13.68, "UT": -21.59, "VA": 5.78, "VT": 31.51, "WA": 18.22, "WI": -0.86, "WV": -41.87, "WY": -45.76 };

export type HouseDelegationEntry = {
  year: number;
  demSeats: number;
  repSeats: number;
  demPct: number;
  repPct: number;
  margin: number;
  demVotes?: number;
  repVotes?: number;
  voteMargin?: number;
  totalVotes?: number;
};

export const houseDelegationHistory: Record<string, HouseDelegationEntry[]> = {
  "Alabama": [
    { "year": 2024, "demSeats": 2, "repSeats": 5, "demPct": 25.29, "repPct": 73.66, "margin": 48.37, "demVotes": 517881, "repVotes": 1508610, "voteMargin": 990729, "totalVotes": 2048663 },
    { "year": 2022, "demSeats": 1, "repSeats": 6, "demPct": 23.71, "repPct": 70.13, "margin": 46.42, "demVotes": 318540, "repVotes": 942393, "voteMargin": 623853, "totalVotes": 1343710 },
    { "year": 2020, "demSeats": 1, "repSeats": 6, "demPct": 29.67, "repPct": 69.02, "margin": 39.35, "demVotes": 608809, "repVotes": 1416012, "voteMargin": 807203, "totalVotes": 2051659 },
    { "year": 2018, "demSeats": 1, "repSeats": 6, "demPct": 40.89, "repPct": 58.78, "margin": 17.89, "demVotes": 678687, "repVotes": 975737, "voteMargin": 297050, "totalVotes": 1659895 },
    { "year": 2016, "demSeats": 1, "repSeats": 6, "demPct": 32.91, "repPct": 64.67, "margin": 31.76, "demVotes": 621911, "repVotes": 1222018, "voteMargin": 600107, "totalVotes": 1889685 }
  ],
  "Alaska": [
    { "year": 2024, "demSeats": 0, "repSeats": 1, "demPct": 48.78, "repPct": 51.22, "margin": 2.44, "demVotes": 156985, "repVotes": 164861, "voteMargin": 7876, "totalVotes": 329555 },
    { "year": 2022, "demSeats": 1, "repSeats": 0, "demPct": 54.96, "repPct": 45.04, "margin": -9.92, "demVotes": 137263, "repVotes": 112471, "voteMargin": -24792, "totalVotes": 249734 },
    { "year": 2020, "demSeats": 0, "repSeats": 1, "demPct": 45.26, "repPct": 54.4, "margin": 9.14, "demVotes": 159856, "repVotes": 192126, "voteMargin": 32270, "totalVotes": 353165 },
    { "year": 2018, "demSeats": 0, "repSeats": 1, "demPct": 46.5, "repPct": 53.08, "margin": 6.58, "demVotes": 131199, "repVotes": 149779, "voteMargin": 18580, "totalVotes": 282166 },
    { "year": 2016, "demSeats": 0, "repSeats": 1, "demPct": 36.02, "repPct": 50.32, "margin": 14.3, "demVotes": 111019, "repVotes": 155088, "voteMargin": 44069, "totalVotes": 308198 }
  ],
  "Arizona": [
    { "year": 2024, "demSeats": 3, "repSeats": 6, "demPct": 47.67, "repPct": 51.66, "margin": 3.99, "demVotes": 1551107, "repVotes": 1680841, "voteMargin": 129734, "totalVotes": 3253920 },
    { "year": 2022, "demSeats": 3, "repSeats": 6, "demPct": 42.56, "repPct": 56.14, "margin": 13.58, "demVotes": 1004462, "repVotes": 1324961, "voteMargin": 320499, "totalVotes": 2360078 },
    { "year": 2020, "demSeats": 5, "repSeats": 4, "demPct": 49.85, "repPct": 50.13, "margin": 0.28, "demVotes": 1629318, "repVotes": 1638516, "voteMargin": 9198, "totalVotes": 3268249 },
    { "year": 2018, "demSeats": 5, "repSeats": 4, "demPct": 50.37, "repPct": 48.66, "margin": -1.71, "demVotes": 1179193, "repVotes": 1139251, "voteMargin": -39942, "totalVotes": 2341270 },
    { "year": 2016, "demSeats": 4, "repSeats": 5, "demPct": 42.9, "repPct": 52.42, "margin": 9.52, "demVotes": 1034687, "repVotes": 1264378, "voteMargin": 229691, "totalVotes": 2412064 }
  ],
  "Arkansas": [
    { "year": 2024, "demSeats": 0, "repSeats": 4, "demPct": 31.34, "repPct": 66.77, "margin": 35.43, "demVotes": 358749, "repVotes": 764367, "voteMargin": 405618, "totalVotes": 1144800 },
    { "year": 2022, "demSeats": 0, "repSeats": 4, "demPct": 30.36, "repPct": 66.81, "margin": 36.45, "demVotes": 271771, "repVotes": 598000, "voteMargin": 326229, "totalVotes": 895102 },
    { "year": 2020, "demSeats": 0, "repSeats": 4, "demPct": 28.02, "repPct": 70.23, "margin": 42.21, "demVotes": 330485, "repVotes": 828266, "voteMargin": 497781, "totalVotes": 1179396 },
    { "year": 2018, "demSeats": 0, "repSeats": 4, "demPct": 35.2, "repPct": 62.57, "margin": 27.37, "demVotes": 312978, "repVotes": 556339, "voteMargin": 243361, "totalVotes": 889158 },
    { "year": 2016, "demSeats": 0, "repSeats": 4, "demPct": 10.42, "repPct": 71.16, "margin": 60.74, "demVotes": 111347, "repVotes": 760415, "voteMargin": 649068, "totalVotes": 1068577 }
  ],
  "California": [
    { "year": 2024, "demSeats": 43, "repSeats": 9, "demPct": 60.48, "repPct": 39.23, "margin": -21.25, "demVotes": 9138709, "repVotes": 5928084, "voteMargin": -3210625, "totalVotes": 15111243 },
    { "year": 2022, "demSeats": 40, "repSeats": 12, "demPct": 63.28, "repPct": 36.22, "margin": -27.06, "demVotes": 6743737, "repVotes": 3859666, "voteMargin": -2884071, "totalVotes": 10656368 },
    { "year": 2020, "demSeats": 42, "repSeats": 11, "demPct": 66.27, "repPct": 33.73, "margin": -32.54, "demVotes": 11084234, "repVotes": 5640667, "voteMargin": -5443567, "totalVotes": 16724901 },
    { "year": 2018, "demSeats": 46, "repSeats": 7, "demPct": 65.74, "repPct": 32.61, "margin": -33.13, "demVotes": 8010445, "repVotes": 3973396, "voteMargin": -4037049, "totalVotes": 12184522 },
    { "year": 2016, "demSeats": 39, "repSeats": 14, "demPct": 64.29, "repPct": 34.9, "margin": -29.39, "demVotes": 8624432, "repVotes": 4682033, "voteMargin": -3942399, "totalVotes": 13414018 }
  ],
  "Colorado": [
    { "year": 2024, "demSeats": 4, "repSeats": 4, "demPct": 54.28, "repPct": 42.52, "margin": -11.76, "demVotes": 1667163, "repVotes": 1306086, "voteMargin": -361077, "totalVotes": 3073391 },
    { "year": 2022, "demSeats": 5, "repSeats": 3, "demPct": 55.23, "repPct": 42.51, "margin": -12.72, "demVotes": 1365427, "repVotes": 1050960, "voteMargin": -314467, "totalVotes": 2472074 },
    { "year": 2020, "demSeats": 4, "repSeats": 3, "demPct": 53.05, "repPct": 43.55, "margin": -9.5, "demVotes": 1679052, "repVotes": 1378248, "voteMargin": -300804, "totalVotes": 3164950 },
    { "year": 2018, "demSeats": 4, "repSeats": 3, "demPct": 53.43, "repPct": 42.95, "margin": -10.48, "demVotes": 1343211, "repVotes": 1079772, "voteMargin": -263439, "totalVotes": 2513907 },
    { "year": 2016, "demSeats": 3, "repSeats": 4, "demPct": 46.78, "repPct": 47.7, "margin": 0.92, "demVotes": 1263791, "repVotes": 1288618, "voteMargin": 24827, "totalVotes": 2701438 }
  ],
  "Connecticut": [
    { "year": 2024, "demSeats": 5, "repSeats": 0, "demPct": 58.85, "repPct": 40.43, "margin": -18.42, "demVotes": 1000415, "repVotes": 687319, "voteMargin": -313096, "totalVotes": 1701914 },
    { "year": 2022, "demSeats": 5, "repSeats": 0, "demPct": 56.51, "repPct": 41.34, "margin": -15.17, "demVotes": 712823, "repVotes": 521387, "voteMargin": -191436, "totalVotes": 1261351 },
    { "year": 2020, "demSeats": 5, "repSeats": 0, "demPct": 57.69, "repPct": 38.17, "margin": -19.52, "demVotes": 1022792, "repVotes": 676650, "voteMargin": -346142, "totalVotes": 1772927 },
    { "year": 2018, "demSeats": 5, "repSeats": 0, "demPct": 58.61, "repPct": 37.14, "margin": -21.47, "demVotes": 808652, "repVotes": 512495, "voteMargin": -296157, "totalVotes": 1379808 },
    { "year": 2016, "demSeats": 5, "repSeats": 0, "demPct": 58.2, "repPct": 35.43, "margin": -22.77, "demVotes": 916815, "repVotes": 558162, "voteMargin": -358653, "totalVotes": 1575183 }
  ],
  "Delaware": [
    { "year": 2024, "demSeats": 1, "repSeats": 0, "demPct": 57.86, "repPct": 42.14, "margin": -15.72, "demVotes": 287830, "repVotes": 209606, "voteMargin": -78224, "totalVotes": 497436 },
    { "year": 2022, "demSeats": 1, "repSeats": 0, "demPct": 55.47, "repPct": 42.97, "margin": -12.5, "demVotes": 178416, "repVotes": 138201, "voteMargin": -40215, "totalVotes": 321649 },
    { "year": 2020, "demSeats": 1, "repSeats": 0, "demPct": 57.63, "repPct": 40.22, "margin": -17.41, "demVotes": 281382, "repVotes": 196392, "voteMargin": -84990, "totalVotes": 488270 },
    { "year": 2018, "demSeats": 1, "repSeats": 0, "demPct": 64.26, "repPct": 35.44, "margin": -28.82, "demVotes": 227353, "repVotes": 125384, "voteMargin": -101969, "totalVotes": 353814 },
    { "year": 2016, "demSeats": 1, "repSeats": 0, "demPct": 55.53, "repPct": 40.96, "margin": -14.57, "demVotes": 233554, "repVotes": 172301, "voteMargin": -61253, "totalVotes": 420617 }
  ],
  "Florida": [
    { "year": 2024, "demSeats": 8, "repSeats": 20, "demPct": 42.02, "repPct": 57.86, "margin": 15.84, "demVotes": 4339733, "repVotes": 5975435, "voteMargin": 1635702, "totalVotes": 10327922 },
    { "year": 2022, "demSeats": 8, "repSeats": 20, "demPct": 39.63, "repPct": 58.25, "margin": 18.62, "demVotes": 2905702, "repVotes": 4271196, "voteMargin": 1365494, "totalVotes": 7332304 },
    { "year": 2020, "demSeats": 11, "repSeats": 16, "demPct": 47.23, "repPct": 52.26, "margin": 5.03, "demVotes": 4942287, "repVotes": 5469164, "voteMargin": 526877, "totalVotes": 10464791 },
    { "year": 2018, "demSeats": 13, "repSeats": 14, "demPct": 47.1, "repPct": 52.35, "margin": 5.25, "demVotes": 3307228, "repVotes": 3675417, "voteMargin": 368189, "totalVotes": 7021476 },
    { "year": 2016, "demSeats": 11, "repSeats": 16, "demPct": 45.09, "repPct": 53.56, "margin": 8.47, "demVotes": 3985050, "repVotes": 4733630, "voteMargin": 748580, "totalVotes": 8837426 }
  ],
  "Georgia": [
    { "year": 2024, "demSeats": 5, "repSeats": 9, "demPct": 47.5, "repPct": 52.5, "margin": 5, "demVotes": 2434984, "repVotes": 2702118, "voteMargin": 267134, "totalVotes": 5137102 },
    { "year": 2022, "demSeats": 5, "repSeats": 9, "demPct": 47.69, "repPct": 52.31, "margin": 4.62, "demVotes": 1863870, "repVotes": 2044802, "voteMargin": 180932, "totalVotes": 3908686 },
    { "year": 2020, "demSeats": 6, "repSeats": 8, "demPct": 49, "repPct": 50.99, "margin": 1.99, "demVotes": 2393089, "repVotes": 2490396, "voteMargin": 97307, "totalVotes": 4883611 },
    { "year": 2018, "demSeats": 5, "repSeats": 9, "demPct": 47.72, "repPct": 52.26, "margin": 4.54, "demVotes": 1814469, "repVotes": 1987191, "voteMargin": 172722, "totalVotes": 3802343 },
    { "year": 2016, "demSeats": 4, "repSeats": 10, "demPct": 39.72, "repPct": 60.23, "margin": 20.51, "demVotes": 1498437, "repVotes": 2272460, "voteMargin": 774023, "totalVotes": 3772862 }
  ],
  "Hawaii": [
    { "year": 2024, "demSeats": 2, "repSeats": 0, "demPct": 69.03, "repPct": 29.21, "margin": -39.82, "demVotes": 330488, "repVotes": 139844, "voteMargin": -190644, "totalVotes": 522236 },
    { "year": 2022, "demSeats": 2, "repSeats": 0, "demPct": 64.85, "repPct": 29.59, "margin": -35.26, "demVotes": 271953, "repVotes": 124091, "voteMargin": -147862, "totalVotes": 419363 },
    { "year": 2020, "demSeats": 2, "repSeats": 0, "demPct": 61.19, "repPct": 26.77, "margin": -34.42, "demVotes": 354762, "repVotes": 155215, "voteMargin": -199547, "totalVotes": 579784 },
    { "year": 2018, "demSeats": 2, "repSeats": 0, "demPct": 72.22, "repPct": 21.91, "margin": -50.31, "demVotes": 287921, "repVotes": 87348, "voteMargin": -200573, "totalVotes": 398657 },
    { "year": 2016, "demSeats": 2, "repSeats": 0, "demPct": 72.26, "repPct": 19.56, "margin": -52.7, "demVotes": 316265, "repVotes": 85626, "voteMargin": -230639, "totalVotes": 437664 }
  ],
  "Idaho": [
    { "year": 2024, "demSeats": 0, "repSeats": 2, "demPct": 28.03, "repPct": 66.52, "margin": 38.49, "demVotes": 244885, "repVotes": 581168, "voteMargin": 336283, "totalVotes": 917600 },
    { "year": 2022, "demSeats": 0, "repSeats": 2, "demPct": 31.01, "repPct": 67.74, "margin": 36.73, "demVotes": 180997, "repVotes": 395351, "voteMargin": 214354, "totalVotes": 583628 },
    { "year": 2020, "demSeats": 0, "repSeats": 2, "demPct": 30.07, "repPct": 66.05, "margin": 35.98, "demVotes": 255531, "repVotes": 561405, "voteMargin": 305874, "totalVotes": 849909 },
    { "year": 2018, "demSeats": 0, "repSeats": 2, "demPct": 34.8, "repPct": 61.77, "margin": 26.97, "demVotes": 207303, "repVotes": 367993, "voteMargin": 160690, "totalVotes": 595724 },
    { "year": 2016, "demSeats": 0, "repSeats": 2, "demPct": 30.66, "repPct": 65.66, "margin": 35, "demVotes": 208992, "repVotes": 447544, "voteMargin": 238552, "totalVotes": 681594 }
  ],
  "Illinois": [
    { "year": 2024, "demSeats": 14, "repSeats": 3, "demPct": 52.78, "repPct": 46.97, "margin": -5.81, "demVotes": 2829169, "repVotes": 2517389, "voteMargin": -311780, "totalVotes": 5360054 },
    { "year": 2022, "demSeats": 14, "repSeats": 3, "demPct": 56.09, "repPct": 43.68, "margin": -12.41, "demVotes": 2271361, "repVotes": 1768782, "voteMargin": -502579, "totalVotes": 4049405 },
    { "year": 2020, "demSeats": 13, "repSeats": 5, "demPct": 57.1, "repPct": 41.13, "margin": -15.97, "demVotes": 3355487, "repVotes": 2416929, "voteMargin": -938558, "totalVotes": 5876819 },
    { "year": 2018, "demSeats": 13, "repSeats": 5, "demPct": 60.74, "repPct": 38.65, "margin": -22.09, "demVotes": 2757540, "repVotes": 1754449, "voteMargin": -1003091, "totalVotes": 4539704 },
    { "year": 2016, "demSeats": 11, "repSeats": 7, "demPct": 53.62, "repPct": 45.74, "margin": -7.88, "demVotes": 2810536, "repVotes": 2397436, "voteMargin": -413100, "totalVotes": 5241767 }
  ],
  "Indiana": [
    { "year": 2024, "demSeats": 2, "repSeats": 7, "demPct": 38.47, "repPct": 58.18, "margin": 19.71, "demVotes": 1103484, "repVotes": 1668618, "voteMargin": 565134, "totalVotes": 2868107 },
    { "year": 2022, "demSeats": 2, "repSeats": 7, "demPct": 38.58, "repPct": 59.7, "margin": 21.12, "demVotes": 716348, "repVotes": 1108351, "voteMargin": 392003, "totalVotes": 1856549 },
    { "year": 2020, "demSeats": 2, "repSeats": 7, "demPct": 39.88, "repPct": 58.03, "margin": 18.15, "demVotes": 1194901, "repVotes": 1738745, "voteMargin": 543844, "totalVotes": 2996444 },
    { "year": 2018, "demSeats": 2, "repSeats": 7, "demPct": 44.33, "repPct": 55.31, "margin": 10.98, "demVotes": 1000104, "repVotes": 1247978, "voteMargin": 247874, "totalVotes": 2256149 },
    { "year": 2016, "demSeats": 2, "repSeats": 7, "demPct": 39.61, "repPct": 54.28, "margin": 14.67, "demVotes": 1052901, "repVotes": 1442989, "voteMargin": 390088, "totalVotes": 2658367 }
  ],
  "Iowa": [
    { "year": 2024, "demSeats": 0, "repSeats": 4, "demPct": 43.24, "repPct": 56.2, "margin": 12.96, "demVotes": 696033, "repVotes": 904563, "voteMargin": 208530, "totalVotes": 1609609 },
    { "year": 2022, "demSeats": 0, "repSeats": 4, "demPct": 42.79, "repPct": 55.09, "margin": 12.3, "demVotes": 526460, "repVotes": 677857, "voteMargin": 151397, "totalVotes": 1230416 },
    { "year": 2020, "demSeats": 1, "repSeats": 3, "demPct": 44.83, "repPct": 50.55, "margin": 5.72, "demVotes": 762271, "repVotes": 859418, "voteMargin": 97147, "totalVotes": 1700268 },
    { "year": 2018, "demSeats": 3, "repSeats": 1, "demPct": 50.49, "repPct": 46.51, "margin": -3.98, "demVotes": 664676, "repVotes": 612338, "voteMargin": -52338, "totalVotes": 1316442 },
    { "year": 2016, "demSeats": 1, "repSeats": 3, "demPct": 44.47, "repPct": 53.65, "margin": 9.18, "demVotes": 673969, "repVotes": 813153, "voteMargin": 139184, "totalVotes": 1515555 }
  ],
  "Kansas": [
    { "year": 2024, "demSeats": 1, "repSeats": 3, "demPct": 40.3, "repPct": 57.39, "margin": 17.09, "demVotes": 526153, "repVotes": 749375, "voteMargin": 223222, "totalVotes": 1305649 },
    { "year": 2022, "demSeats": 1, "repSeats": 3, "demPct": 42.46, "repPct": 56.85, "margin": 14.39, "demVotes": 425322, "repVotes": 569567, "voteMargin": 144245, "totalVotes": 1001817 },
    { "year": 2020, "demSeats": 1, "repSeats": 3, "demPct": 41.01, "repPct": 57.1, "margin": 16.09, "demVotes": 557258, "repVotes": 775898, "voteMargin": 218640, "totalVotes": 1358953 },
    { "year": 2018, "demSeats": 1, "repSeats": 3, "demPct": 44.21, "repPct": 53.62, "margin": 9.41, "demVotes": 464380, "repVotes": 563190, "voteMargin": 98810, "totalVotes": 1050322 },
    { "year": 2016, "demSeats": 0, "repSeats": 4, "demPct": 27.06, "repPct": 59.15, "margin": 32.09, "demVotes": 317635, "repVotes": 694240, "voteMargin": 376605, "totalVotes": 1173736 }
  ],
  "Kentucky": [
    { "year": 2024, "demSeats": 1, "repSeats": 5, "demPct": 26.87, "repPct": 73.07, "margin": 46.2, "demVotes": 511998, "repVotes": 1392354, "voteMargin": 880356, "totalVotes": 1905534 },
    { "year": 2022, "demSeats": 1, "repSeats": 5, "demPct": 33.55, "repPct": 65.14, "margin": 31.59, "demVotes": 490921, "repVotes": 953296, "voteMargin": 462375, "totalVotes": 1463418 },
    { "year": 2020, "demSeats": 1, "repSeats": 5, "demPct": 34.76, "repPct": 64.46, "margin": 29.7, "demVotes": 735419, "repVotes": 1363964, "voteMargin": 628545, "totalVotes": 2115895 },
    { "year": 2018, "demSeats": 1, "repSeats": 5, "demPct": 39.05, "repPct": 59.58, "margin": 20.53, "demVotes": 612977, "repVotes": 935304, "voteMargin": 322327, "totalVotes": 1569798 },
    { "year": 2016, "demSeats": 1, "repSeats": 5, "demPct": 29.28, "repPct": 70.7, "margin": 41.42, "demVotes": 516904, "repVotes": 1248140, "voteMargin": 731236, "totalVotes": 1765376 }
  ],
  "Louisiana": [
    { "year": 2024, "demSeats": 2, "repSeats": 4, "demPct": 34.15, "repPct": 65.49, "margin": 31.34, "demVotes": 650836, "repVotes": 1248101, "voteMargin": 597265, "totalVotes": 1905718 },
    { "year": 2022, "demSeats": 1, "repSeats": 5, "demPct": 28.15, "repPct": 68.28, "margin": 40.13, "demVotes": 318932, "repVotes": 773701, "voteMargin": 454769, "totalVotes": 1133124 },
    { "year": 2020, "demSeats": 1, "repSeats": 5, "demPct": 37.36, "repPct": 60.08, "margin": 22.72, "demVotes": 727402, "repVotes": 1169788, "voteMargin": 442386, "totalVotes": 1947135 },
    { "year": 2018, "demSeats": 1, "repSeats": 5, "demPct": 37.87, "repPct": 57.22, "margin": 19.35, "demVotes": 553184, "repVotes": 835715, "voteMargin": 282531, "totalVotes": 1460593 },
    { "year": 2016, "demSeats": 1, "repSeats": 5, "demPct": 30.31, "repPct": 67.33, "margin": 37.02, "demVotes": 530050, "repVotes": 1177543, "voteMargin": 647493, "totalVotes": 1749021 }
  ],
  "Maine": [
    { "year": 2024, "demSeats": 2, "repSeats": 0, "demPct": 54.7, "repPct": 42.75, "margin": -11.95, "demVotes": 446949, "repVotes": 349294, "voteMargin": -97655, "totalVotes": 817126 },
    { "year": 2022, "demSeats": 2, "repSeats": 0, "demPct": 37.95, "repPct": 27.15, "margin": -10.8, "demVotes": 384889, "repVotes": 275405, "voteMargin": -109484, "totalVotes": 1014242 },
    { "year": 2020, "demSeats": 2, "repSeats": 0, "demPct": 56.62, "repPct": 41.08, "margin": -15.54, "demVotes": 468978, "repVotes": 340236, "voteMargin": -128742, "totalVotes": 828305 },
    { "year": 2018, "demSeats": 2, "repSeats": 0, "demPct": 54.43, "repPct": 39.62, "margin": -14.81, "demVotes": 343635, "repVotes": 250119, "voteMargin": -93516, "totalVotes": 631334 },
    { "year": 2016, "demSeats": 1, "repSeats": 1, "demPct": 50.09, "repPct": 46.31, "margin": -3.78, "demVotes": 386627, "repVotes": 357447, "voteMargin": -29180, "totalVotes": 771828 }
  ],
  "Maryland": [
    { "year": 2024, "demSeats": 7, "repSeats": 1, "demPct": 63.48, "repPct": 34.67, "margin": -28.81, "demVotes": 1863416, "repVotes": 1017654, "voteMargin": -845762, "totalVotes": 2935328 },
    { "year": 2022, "demSeats": 7, "repSeats": 1, "demPct": 64.71, "repPct": 34.6, "margin": -30.11, "demVotes": 1291446, "repVotes": 690463, "voteMargin": -600983, "totalVotes": 1995728 },
    { "year": 2020, "demSeats": 7, "repSeats": 1, "demPct": 64.75, "repPct": 34.8, "margin": -29.95, "demVotes": 1912740, "repVotes": 1028150, "voteMargin": -884590, "totalVotes": 2954170 },
    { "year": 2018, "demSeats": 7, "repSeats": 1, "demPct": 65.3, "repPct": 32.28, "margin": -33.02, "demVotes": 1493047, "repVotes": 737906, "voteMargin": -755141, "totalVotes": 2286284 },
    { "year": 2016, "demSeats": 7, "repSeats": 1, "demPct": 60.43, "repPct": 35.53, "margin": -24.9, "demVotes": 1636200, "repVotes": 962088, "voteMargin": -674112, "totalVotes": 2707745 }
  ],
  "Massachusetts": [
    { "year": 2024, "demSeats": 9, "repSeats": 0, "demPct": 80.19, "repPct": 10.23, "margin": -69.96, "demVotes": 2386170, "repVotes": 304460, "voteMargin": -2081710, "totalVotes": 3512930 },
    { "year": 2022, "demSeats": 9, "repSeats": 0, "demPct": 65.16, "repPct": 28.14, "margin": -37.02, "demVotes": 1636400, "repVotes": 706790, "voteMargin": -929610, "totalVotes": 2511461 },
    { "year": 2020, "demSeats": 9, "repSeats": 0, "demPct": 67.87, "repPct": 19.11, "margin": -48.76, "demVotes": 2482596, "repVotes": 699001, "voteMargin": -1783595, "totalVotes": 3658005 },
    { "year": 2018, "demSeats": 9, "repSeats": 0, "demPct": 70.61, "repPct": 18.09, "margin": -52.52, "demVotes": 1943595, "repVotes": 497953, "voteMargin": -1445642, "totalVotes": 2752665 },
    { "year": 2016, "demSeats": 9, "repSeats": 0, "demPct": 69.39, "repPct": 13.35, "margin": -56.04, "demVotes": 2344518, "repVotes": 451121, "voteMargin": -1893397, "totalVotes": 3378801 }
  ],
  "Michigan": [
    { "year": 2024, "demSeats": 6, "repSeats": 7, "demPct": 47.97, "repPct": 48.75, "margin": 0.78, "demVotes": 2634228, "repVotes": 2676970, "voteMargin": 42742, "totalVotes": 5516896 },
    { "year": 2022, "demSeats": 7, "repSeats": 6, "demPct": 49.93, "repPct": 47.61, "margin": -2.32, "demVotes": 2184504, "repVotes": 2083361, "voteMargin": -101143, "totalVotes": 4375537 },
    { "year": 2020, "demSeats": 7, "repSeats": 7, "demPct": 49.58, "repPct": 48.27, "margin": -1.31, "demVotes": 2688527, "repVotes": 2617881, "voteMargin": -70646, "totalVotes": 5423140 },
    { "year": 2018, "demSeats": 7, "repSeats": 7, "demPct": 52.35, "repPct": 44.61, "margin": -7.74, "demVotes": 2175003, "repVotes": 1853459, "voteMargin": -321544, "totalVotes": 4154703 },
    { "year": 2016, "demSeats": 5, "repSeats": 9, "demPct": 46.97, "repPct": 48.03, "margin": 1.06, "demVotes": 2193980, "repVotes": 2243402, "voteMargin": 49422, "totalVotes": 4670905 }
  ],
  "Minnesota": [
    { "year": 2024, "demSeats": 4, "repSeats": 4, "demPct": 50.2, "repPct": 49.27, "margin": -0.93, "demVotes": 1579742, "repVotes": 1550499, "voteMargin": -29243, "totalVotes": 3146762 },
    { "year": 2022, "demSeats": 4, "repSeats": 4, "demPct": 50.1, "repPct": 48.11, "margin": -1.99, "demVotes": 1250518, "repVotes": 1200855, "voteMargin": -49663, "totalVotes": 2495832 },
    { "year": 2020, "demSeats": 4, "repSeats": 4, "demPct": 48.67, "repPct": 46.18, "margin": -2.49, "demVotes": 1554373, "repVotes": 1474820, "voteMargin": -79553, "totalVotes": 3193809 },
    { "year": 2018, "demSeats": 5, "repSeats": 3, "demPct": 55.13, "repPct": 43.68, "margin": -11.45, "demVotes": 1420769, "repVotes": 1125533, "voteMargin": -295236, "totalVotes": 2576996 },
    { "year": 2016, "demSeats": 5, "repSeats": 3, "demPct": 50.15, "repPct": 46.66, "margin": -3.49, "demVotes": 1434559, "repVotes": 1334679, "voteMargin": -99880, "totalVotes": 2860389 }
  ],
  "Mississippi": [
    { "year": 2024, "demSeats": 1, "repSeats": 3, "demPct": 30.12, "repPct": 69.88, "margin": 39.76, "demVotes": 350353, "repVotes": 812799, "voteMargin": 462446, "totalVotes": 1163152 },
    { "year": 2022, "demSeats": 1, "repSeats": 3, "demPct": 35.43, "repPct": 64.07, "margin": 28.64, "demVotes": 251202, "repVotes": 454329, "voteMargin": 203127, "totalVotes": 709100 },
    { "year": 2020, "demSeats": 1, "repSeats": 3, "demPct": 34.29, "repPct": 65.71, "margin": 31.42, "demVotes": 421014, "repVotes": 806832, "voteMargin": 385818, "totalVotes": 1227846 },
    { "year": 2018, "demSeats": 1, "repSeats": 3, "demPct": 42.47, "repPct": 50.18, "margin": 7.71, "demVotes": 398770, "repVotes": 471162, "voteMargin": 72392, "totalVotes": 938903 },
    { "year": 2016, "demSeats": 1, "repSeats": 3, "demPct": 38.05, "repPct": 57.58, "margin": 19.53, "demVotes": 449896, "repVotes": 680810, "voteMargin": 230914, "totalVotes": 1182273 }
  ],
  "Missouri": [
    { "year": 2024, "demSeats": 2, "repSeats": 6, "demPct": 38.47, "repPct": 58.51, "margin": 20.04, "demVotes": 1116732, "repVotes": 1698595, "voteMargin": 581863, "totalVotes": 2924863 },
    { "year": 2022, "demSeats": 2, "repSeats": 6, "demPct": 38.59, "repPct": 59.4, "margin": 20.81, "demVotes": 794978, "repVotes": 1223617, "voteMargin": 428639, "totalVotes": 2060089 },
    { "year": 2020, "demSeats": 2, "repSeats": 6, "demPct": 39.42, "repPct": 57.98, "margin": 18.56, "demVotes": 1172135, "repVotes": 1723982, "voteMargin": 551847, "totalVotes": 2973421 },
    { "year": 2018, "demSeats": 2, "repSeats": 6, "demPct": 42.51, "repPct": 55.04, "margin": 12.53, "demVotes": 1027969, "repVotes": 1330975, "voteMargin": 303006, "totalVotes": 2418413 },
    { "year": 2016, "demSeats": 2, "repSeats": 6, "demPct": 37.86, "repPct": 58.2, "margin": 20.34, "demVotes": 1041306, "repVotes": 1600524, "voteMargin": 559218, "totalVotes": 2750079 }
  ],
  "Montana": [
    { "year": 2024, "demSeats": 0, "repSeats": 2, "demPct": 39.73, "repPct": 58.61, "margin": 18.88, "demVotes": 237496, "repVotes": 350361, "voteMargin": 112865, "totalVotes": 597811 },
    { "year": 2022, "demSeats": 0, "repSeats": 2, "demPct": 34.24, "repPct": 52.86, "margin": 18.62, "demVotes": 158745, "repVotes": 245081, "voteMargin": 86336, "totalVotes": 463632 },
    { "year": 2020, "demSeats": 0, "repSeats": 1, "demPct": 43.61, "repPct": 56.39, "margin": 12.78, "demVotes": 262340, "repVotes": 339169, "voteMargin": 76829, "totalVotes": 601509 },
    { "year": 2018, "demSeats": 0, "repSeats": 1, "demPct": 46.25, "repPct": 50.88, "margin": 4.63, "demVotes": 233284, "repVotes": 256661, "voteMargin": 23377, "totalVotes": 504421 },
    { "year": 2016, "demSeats": 0, "repSeats": 1, "demPct": 40.55, "repPct": 56.19, "margin": 15.64, "demVotes": 205919, "repVotes": 285358, "voteMargin": 79439, "totalVotes": 507831 }
  ],
  "Nebraska": [
    { "year": 2024, "demSeats": 0, "repSeats": 3, "demPct": 36.38, "repPct": 63.62, "margin": 27.24, "demVotes": 338154, "repVotes": 591238, "voteMargin": 253084, "totalVotes": 929392 },
    { "year": 2022, "demSeats": 0, "repSeats": 3, "demPct": 35.52, "repPct": 62.52, "margin": 27, "demVotes": 235572, "repVotes": 414599, "voteMargin": 179027, "totalVotes": 663187 },
    { "year": 2020, "demSeats": 0, "repSeats": 3, "demPct": 34.63, "repPct": 62.17, "margin": 27.54, "demVotes": 326018, "repVotes": 585234, "voteMargin": 259216, "totalVotes": 941298 },
    { "year": 2018, "demSeats": 0, "repSeats": 3, "demPct": 37.97, "repPct": 62.03, "margin": 24.06, "demVotes": 264493, "repVotes": 432077, "voteMargin": 167584, "totalVotes": 696570 },
    { "year": 2016, "demSeats": 0, "repSeats": 3, "demPct": 28.04, "repPct": 70.73, "margin": 42.69, "demVotes": 221069, "repVotes": 557557, "voteMargin": 336488, "totalVotes": 788266 }
  ],
  "Nevada": [
    { "year": 2024, "demSeats": 3, "repSeats": 1, "demPct": 37.43, "repPct": 48.54, "margin": 11.11, "demVotes": 534115, "repVotes": 692714, "voteMargin": 158599, "totalVotes": 1427077 },
    { "year": 2022, "demSeats": 3, "repSeats": 1, "demPct": 47.62, "repPct": 51.07, "margin": 3.45, "demVotes": 480774, "repVotes": 515535, "voteMargin": 34761, "totalVotes": 1009503 },
    { "year": 2020, "demSeats": 3, "repSeats": 1, "demPct": 49.09, "repPct": 46.76, "margin": -2.33, "demVotes": 665526, "repVotes": 633827, "voteMargin": -31699, "totalVotes": 1355607 },
    { "year": 2018, "demSeats": 3, "repSeats": 1, "demPct": 51.13, "repPct": 45.77, "margin": -5.36, "demVotes": 491272, "repVotes": 439727, "voteMargin": -51545, "totalVotes": 960774 },
    { "year": 2016, "demSeats": 3, "repSeats": 1, "demPct": 47.11, "repPct": 46.19, "margin": -0.92, "demVotes": 508113, "repVotes": 498104, "voteMargin": -10009, "totalVotes": 1078497 }
  ],
  "New Hampshire": [
    { "year": 2024, "demSeats": 2, "repSeats": 0, "demPct": 53.47, "repPct": 46.45, "margin": -7.02, "demVotes": 430218, "repVotes": 373746, "voteMargin": -56472, "totalVotes": 830986 },
    { "year": 2022, "demSeats": 2, "repSeats": 0, "demPct": 54.9, "repPct": 44.99, "margin": -9.91, "demVotes": 339027, "repVotes": 277808, "voteMargin": -61219, "totalVotes": 617546 },
    { "year": 2020, "demSeats": 2, "repSeats": 0, "demPct": 52.58, "repPct": 44.98, "margin": -7.6, "demVotes": 413895, "repVotes": 354045, "voteMargin": -59850, "totalVotes": 787102 },
    { "year": 2018, "demSeats": 2, "repSeats": 0, "demPct": 54.53, "repPct": 43.62, "margin": -10.91, "demVotes": 311242, "repVotes": 248986, "voteMargin": -62256, "totalVotes": 570744 },
    { "year": 2016, "demSeats": 2, "repSeats": 0, "demPct": 46.96, "repPct": 44.1, "margin": -2.86, "demVotes": 336451, "repVotes": 316001, "voteMargin": -20450, "totalVotes": 716493 }
  ],
  "New Jersey": [
    { "year": 2024, "demSeats": 9, "repSeats": 3, "demPct": 52.41, "repPct": 45.3, "margin": -7.11, "demVotes": 2115843, "repVotes": 1828853, "voteMargin": -286990, "totalVotes": 4037126 },
    { "year": 2022, "demSeats": 9, "repSeats": 3, "demPct": 54.27, "repPct": 44.46, "margin": -9.81, "demVotes": 1416422, "repVotes": 1160260, "voteMargin": -256162, "totalVotes": 2609716 },
    { "year": 2020, "demSeats": 10, "repSeats": 2, "demPct": 57.28, "repPct": 41.58, "margin": -15.7, "demVotes": 2539128, "repVotes": 1843047, "voteMargin": -696081, "totalVotes": 4432923 },
    { "year": 2018, "demSeats": 11, "repSeats": 1, "demPct": 59.92, "repPct": 38.68, "margin": -21.24, "demVotes": 1856819, "repVotes": 1198664, "voteMargin": -658155, "totalVotes": 3098743 },
    { "year": 2016, "demSeats": 7, "repSeats": 5, "demPct": 52.6, "repPct": 44.51, "margin": -8.09, "demVotes": 1821620, "repVotes": 1541631, "voteMargin": -279989, "totalVotes": 3463311 }
  ],
  "New Mexico": [
    { "year": 2024, "demSeats": 3, "repSeats": 0, "demPct": 55.07, "repPct": 44.93, "margin": -10.14, "demVotes": 493722, "repVotes": 402776, "voteMargin": -90946, "totalVotes": 896498 },
    { "year": 2022, "demSeats": 3, "repSeats": 0, "demPct": 55.06, "repPct": 44.93, "margin": -10.13, "demVotes": 387665, "repVotes": 316352, "voteMargin": -71313, "totalVotes": 704126 },
    { "year": 2020, "demSeats": 2, "repSeats": 1, "demPct": 54.86, "repPct": 45.12, "margin": -9.74, "demVotes": 495781, "repVotes": 407786, "voteMargin": -87995, "totalVotes": 903684 },
    { "year": 2018, "demSeats": 3, "repSeats": 0, "demPct": 58.27, "repPct": 38.18, "margin": -20.09, "demVotes": 404026, "repVotes": 264701, "voteMargin": -139325, "totalVotes": 693311 },
    { "year": 2016, "demSeats": 2, "repSeats": 1, "demPct": 56.01, "repPct": 43.98, "margin": -12.03, "demVotes": 436932, "repVotes": 343124, "voteMargin": -93808, "totalVotes": 780126 }
  ],
  "New York": [
    { "year": 2024, "demSeats": 19, "repSeats": 7, "demPct": 57.21, "repPct": 42.52, "margin": -14.69, "demVotes": 4527087, "repVotes": 3364296, "voteMargin": -1162791, "totalVotes": 8380426 },
    { "year": 2022, "demSeats": 15, "repSeats": 11, "demPct": 50.76, "repPct": 37.43, "margin": -13.33, "demVotes": 3028115, "repVotes": 2233120, "voteMargin": -794995, "totalVotes": 5965824 },
    { "year": 2020, "demSeats": 19, "repSeats": 8, "demPct": 54.82, "repPct": 31.28, "margin": -23.54, "demVotes": 4716619, "repVotes": 2691583, "voteMargin": -2025036, "totalVotes": 8604429 },
    { "year": 2018, "demSeats": 21, "repSeats": 6, "demPct": 60.16, "repPct": 26.23, "margin": -33.93, "demVotes": 3760566, "repVotes": 1639593, "voteMargin": -2120973, "totalVotes": 6250885 },
    { "year": 2016, "demSeats": 18, "repSeats": 9, "demPct": 53.87, "repPct": 27.45, "margin": -26.42, "demVotes": 4202200, "repVotes": 2140917, "voteMargin": -2061283, "totalVotes": 7800361 }
  ],
  "North Carolina": [
    { "year": 2024, "demSeats": 4, "repSeats": 10, "demPct": 42.8, "repPct": 52.78, "margin": 9.98, "demVotes": 2328248, "repVotes": 2889657, "voteMargin": 561409, "totalVotes": 5483155 },
    { "year": 2022, "demSeats": 7, "repSeats": 7, "demPct": 47.73, "repPct": 52.03, "margin": 4.3, "demVotes": 1795170, "repVotes": 1956906, "voteMargin": 161736, "totalVotes": 3760753 },
    { "year": 2020, "demSeats": 5, "repSeats": 8, "demPct": 49.96, "repPct": 49.41, "margin": -0.55, "demVotes": 2660535, "repVotes": 2631336, "voteMargin": -29199, "totalVotes": 5325245 },
    { "year": 2018, "demSeats": 3, "repSeats": 9, "demPct": 48.3, "repPct": 50.49, "margin": 2.19, "demVotes": 1632720, "repVotes": 1706795, "voteMargin": 74075, "totalVotes": 3380609 },
    { "year": 2016, "demSeats": 3, "repSeats": 10, "demPct": 46.6, "repPct": 53.22, "margin": 6.62, "demVotes": 2142661, "repVotes": 2447326, "voteMargin": 304665, "totalVotes": 4598458 }
  ],
  "North Dakota": [
    { "year": 2024, "demSeats": 0, "repSeats": 1, "demPct": 30.36, "repPct": 69.24, "margin": 38.88, "demVotes": 109231, "repVotes": 249101, "voteMargin": 139870, "totalVotes": 359787 },
    { "year": 2022, "demSeats": 0, "repSeats": 1, "demPct": 0, "repPct": 62.2, "margin": 62.2, "demVotes": 0, "repVotes": 148399, "voteMargin": 148399, "totalVotes": 238586 },
    { "year": 2020, "demSeats": 0, "repSeats": 1, "demPct": 27.55, "repPct": 68.96, "margin": 41.41, "demVotes": 97970, "repVotes": 245229, "voteMargin": 147259, "totalVotes": 355598 },
    { "year": 2018, "demSeats": 0, "repSeats": 1, "demPct": 35.57, "repPct": 60.2, "margin": 24.63, "demVotes": 114377, "repVotes": 193568, "voteMargin": 79191, "totalVotes": 321532 },
    { "year": 2016, "demSeats": 0, "repSeats": 1, "demPct": 23.75, "repPct": 69.13, "margin": 45.38, "demVotes": 80377, "repVotes": 233980, "voteMargin": 153603, "totalVotes": 338459 }
  ],
  "Ohio": [
    { "year": 2024, "demSeats": 5, "repSeats": 10, "demPct": 43.43, "repPct": 56.57, "margin": 13.14, "demVotes": 2382078, "repVotes": 3104290, "voteMargin": 722212, "totalVotes": 5570784 },
    { "year": 2022, "demSeats": 5, "repSeats": 10, "demPct": 43.57, "repPct": 56.43, "margin": 12.86, "demVotes": 1790614, "repVotes": 2318993, "voteMargin": 528379, "totalVotes": 4109711 },
    { "year": 2020, "demSeats": 4, "repSeats": 12, "demPct": 42.55, "repPct": 56.46, "margin": 13.91, "demVotes": 2451500, "repVotes": 3252887, "voteMargin": 801387, "totalVotes": 5761540 },
    { "year": 2018, "demSeats": 4, "repSeats": 12, "demPct": 47.27, "repPct": 52, "margin": 4.73, "demVotes": 2082684, "repVotes": 2291333, "voteMargin": 208649, "totalVotes": 4406358 },
    { "year": 2016, "demSeats": 4, "repSeats": 12, "demPct": 41.29, "repPct": 57.41, "margin": 16.12, "demVotes": 2154523, "repVotes": 2996017, "voteMargin": 841494, "totalVotes": 5218355 }
  ],
  "Oklahoma": [
    { "year": 2024, "demSeats": 0, "repSeats": 5, "demPct": 31.02, "repPct": 65.09, "margin": 34.07, "demVotes": 397829, "repVotes": 834553, "voteMargin": 436724, "totalVotes": 1282106 },
    { "year": 2022, "demSeats": 0, "repSeats": 5, "demPct": 31.14, "repPct": 66.36, "margin": 35.22, "demVotes": 356988, "repVotes": 760639, "voteMargin": 403651, "totalVotes": 1146311 },
    { "year": 2020, "demSeats": 0, "repSeats": 5, "demPct": 30.66, "repPct": 67.31, "margin": 36.65, "demVotes": 475731, "repVotes": 1044175, "voteMargin": 568444, "totalVotes": 1551383 },
    { "year": 2018, "demSeats": 1, "repSeats": 4, "demPct": 36.35, "repPct": 61.97, "margin": 25.62, "demVotes": 428452, "repVotes": 730531, "voteMargin": 302079, "totalVotes": 1178836 },
    { "year": 2016, "demSeats": 0, "repSeats": 5, "demPct": 26.93, "repPct": 68.98, "margin": 42.05, "demVotes": 305222, "repVotes": 781691, "voteMargin": 476469, "totalVotes": 1133244 }
  ],
  "Oregon": [
    { "year": 2024, "demSeats": 5, "repSeats": 1, "demPct": 53.38, "repPct": 42.3, "margin": -11.08, "demVotes": 1151394, "repVotes": 912337, "voteMargin": -239057, "totalVotes": 2156972 },
    { "year": 2022, "demSeats": 4, "repSeats": 2, "demPct": 53.11, "repPct": 44.68, "margin": -8.43, "demVotes": 1012725, "repVotes": 851991, "voteMargin": -160734, "totalVotes": 1906940 },
    { "year": 2020, "demSeats": 4, "repSeats": 1, "demPct": 55.69, "repPct": 41.89, "margin": -13.8, "demVotes": 1285339, "repVotes": 966786, "voteMargin": -318553, "totalVotes": 2308189 },
    { "year": 2018, "demSeats": 4, "repSeats": 1, "demPct": 57.45, "repPct": 38.02, "margin": -19.43, "demVotes": 1061412, "repVotes": 702531, "voteMargin": -358881, "totalVotes": 1847646 },
    { "year": 2016, "demSeats": 4, "repSeats": 1, "demPct": 53.71, "repPct": 38.23, "margin": -15.48, "demVotes": 1026851, "repVotes": 730894, "voteMargin": -295957, "totalVotes": 1911865 }
  ],
  "Pennsylvania": [
    { "year": 2024, "demSeats": 7, "repSeats": 10, "demPct": 48.95, "repPct": 51.05, "margin": 2.1, "demVotes": 3338371, "repVotes": 3481113, "voteMargin": 142742, "totalVotes": 6819484 },
    { "year": 2022, "demSeats": 9, "repSeats": 8, "demPct": 47.3, "repPct": 52.45, "margin": 5.15, "demVotes": 2436919, "repVotes": 2702262, "voteMargin": 265343, "totalVotes": 5152001 },
    { "year": 2020, "demSeats": 9, "repSeats": 9, "demPct": 49.37, "repPct": 50.63, "margin": 1.26, "demVotes": 3346712, "repVotes": 3432595, "voteMargin": 85883, "totalVotes": 6779307 },
    { "year": 2018, "demSeats": 9, "repSeats": 9, "demPct": 55.03, "repPct": 44.75, "margin": -10.28, "demVotes": 2712665, "repVotes": 2206260, "voteMargin": -506405, "totalVotes": 4929875 },
    { "year": 2016, "demSeats": 5, "repSeats": 13, "demPct": 45.7, "repPct": 53.91, "margin": 8.21, "demVotes": 2625157, "repVotes": 3096576, "voteMargin": 471419, "totalVotes": 5743978 }
  ],
  "Rhode Island": [
    { "year": 2024, "demSeats": 2, "repSeats": 0, "demPct": 60.42, "repPct": 37.17, "margin": -23.25, "demVotes": 292791, "repVotes": 180123, "voteMargin": -112668, "totalVotes": 484598 },
    { "year": 2022, "demSeats": 2, "repSeats": 0, "demPct": 56.38, "repPct": 41.93, "margin": -14.45, "demVotes": 201750, "repVotes": 150024, "voteMargin": -51726, "totalVotes": 357823 },
    { "year": 2020, "demSeats": 2, "repSeats": 0, "demPct": 64.01, "repPct": 22.5, "margin": -41.51, "demVotes": 312636, "repVotes": 109894, "voteMargin": -202742, "totalVotes": 488417 },
    { "year": 2018, "demSeats": 2, "repSeats": 0, "demPct": 64.98, "repPct": 34.78, "margin": -30.2, "demVotes": 242575, "repVotes": 129838, "voteMargin": -112737, "totalVotes": 373280 },
    { "year": 2016, "demSeats": 2, "repSeats": 0, "demPct": 61.1, "repPct": 32.75, "margin": -28.35, "demVotes": 263642, "repVotes": 141324, "voteMargin": -122318, "totalVotes": 431519 }
  ],
  "South Carolina": [
    { "year": 2024, "demSeats": 1, "repSeats": 6, "demPct": 39.51, "repPct": 60.48, "margin": 20.97, "demVotes": 960885, "repVotes": 1470674, "voteMargin": 509789, "totalVotes": 2474904 },
    { "year": 2022, "demSeats": 1, "repSeats": 6, "demPct": 32.27, "repPct": 65.91, "margin": 33.64, "demVotes": 517129, "repVotes": 1056078, "voteMargin": 538949, "totalVotes": 1602341 },
    { "year": 2020, "demSeats": 1, "repSeats": 6, "demPct": 42.98, "repPct": 56.38, "margin": 13.4, "demVotes": 1076799, "repVotes": 1412684, "voteMargin": 335885, "totalVotes": 2505442 },
    { "year": 2018, "demSeats": 2, "repSeats": 5, "demPct": 44.37, "repPct": 54.26, "margin": 9.89, "demVotes": 758340, "repVotes": 927494, "voteMargin": 169154, "totalVotes": 1709292 },
    { "year": 2016, "demSeats": 1, "repSeats": 6, "demPct": 38.16, "repPct": 58.52, "margin": 20.36, "demVotes": 767627, "repVotes": 1177365, "voteMargin": 409738, "totalVotes": 2011746 }
  ],
  "South Dakota": [
    { "year": 2024, "demSeats": 0, "repSeats": 1, "demPct": 27.96, "repPct": 72.04, "margin": 44.08, "demVotes": 117818, "repVotes": 303630, "voteMargin": 185812, "totalVotes": 421448 },
    { "year": 2022, "demSeats": 0, "repSeats": 1, "demPct": 0, "repPct": 77.42, "margin": 77.42, "demVotes": 0, "repVotes": 253821, "voteMargin": 253821, "totalVotes": 327841 },
    { "year": 2020, "demSeats": 0, "repSeats": 1, "demPct": 0, "repPct": 80.96, "margin": 80.96, "demVotes": 0, "repVotes": 321984, "voteMargin": 321984, "totalVotes": 397732 },
    { "year": 2018, "demSeats": 0, "repSeats": 1, "demPct": 36.03, "repPct": 60.33, "margin": 24.3, "demVotes": 121033, "repVotes": 202695, "voteMargin": 81662, "totalVotes": 335965 },
    { "year": 2016, "demSeats": 0, "repSeats": 1, "demPct": 35.9, "repPct": 64.1, "margin": 28.2, "demVotes": 132810, "repVotes": 237163, "voteMargin": 104353, "totalVotes": 369973 }
  ],
  "Tennessee": [
    { "year": 2024, "demSeats": 1, "repSeats": 8, "demPct": 33.41, "repPct": 64.39, "margin": 30.98, "demVotes": 977870, "repVotes": 1884691, "voteMargin": 906821, "totalVotes": 2926955 },
    { "year": 2022, "demSeats": 1, "repSeats": 8, "demPct": 34.02, "repPct": 64.28, "margin": 30.26, "demVotes": 581902, "repVotes": 1099462, "voteMargin": 517560, "totalVotes": 1710425 },
    { "year": 2020, "demSeats": 2, "repSeats": 7, "demPct": 38.9, "repPct": 59.3, "margin": 20.4, "demVotes": 1105537, "repVotes": 1685255, "voteMargin": 579718, "totalVotes": 2841744 },
    { "year": 2018, "demSeats": 2, "repSeats": 7, "demPct": 39.19, "repPct": 59.25, "margin": 20.06, "demVotes": 846450, "repVotes": 1279655, "voteMargin": 433205, "totalVotes": 2159825 },
    { "year": 2016, "demSeats": 2, "repSeats": 7, "demPct": 34.05, "repPct": 62.47, "margin": 28.42, "demVotes": 814181, "repVotes": 1493740, "voteMargin": 679559, "totalVotes": 2391061 }
  ],
  "Texas": [
    { "year": 2024, "demSeats": 13, "repSeats": 25, "demPct": 40.39, "repPct": 58.41, "margin": 18.02, "demVotes": 4311123, "repVotes": 6235017, "voteMargin": 1923894, "totalVotes": 10673912 },
    { "year": 2022, "demSeats": 13, "repSeats": 25, "demPct": 38.69, "repPct": 58.82, "margin": 20.13, "demVotes": 2999053, "repVotes": 4559280, "voteMargin": 1560227, "totalVotes": 7751761 },
    { "year": 2020, "demSeats": 13, "repSeats": 23, "demPct": 44.14, "repPct": 53.42, "margin": 9.28, "demVotes": 4896673, "repVotes": 5926712, "voteMargin": 1030039, "totalVotes": 11093626 },
    { "year": 2018, "demSeats": 13, "repSeats": 23, "demPct": 46.97, "repPct": 50.42, "margin": 3.45, "demVotes": 3852752, "repVotes": 4135359, "voteMargin": 282607, "totalVotes": 8202555 },
    { "year": 2016, "demSeats": 11, "repSeats": 25, "demPct": 37.06, "repPct": 57.19, "margin": 20.13, "demVotes": 3160535, "repVotes": 4877605, "voteMargin": 1717070, "totalVotes": 8528526 }
  ],
  "Utah": [
    { "year": 2024, "demSeats": 0, "repSeats": 4, "demPct": 32.52, "repPct": 62.77, "margin": 30.25, "demVotes": 471051, "repVotes": 909332, "voteMargin": 438281, "totalVotes": 1448677 },
    { "year": 2022, "demSeats": 0, "repSeats": 4, "demPct": 32.17, "repPct": 63.1, "margin": 30.93, "demVotes": 342078, "repVotes": 670924, "voteMargin": 328846, "totalVotes": 1063258 },
    { "year": 2020, "demSeats": 0, "repSeats": 4, "demPct": 35.33, "repPct": 60.98, "margin": 25.65, "demVotes": 505946, "repVotes": 873347, "voteMargin": 367401, "totalVotes": 1432232 },
    { "year": 2018, "demSeats": 1, "repSeats": 3, "demPct": 35.54, "repPct": 58.65, "margin": 23.11, "demVotes": 374009, "repVotes": 617307, "voteMargin": 243298, "totalVotes": 1052506 },
    { "year": 2016, "demSeats": 0, "repSeats": 4, "demPct": 31.98, "repPct": 63.78, "margin": 31.8, "demVotes": 356287, "repVotes": 710635, "voteMargin": 354348, "totalVotes": 1114144 }
  ],
  "Vermont": [
    { "year": 2024, "demSeats": 1, "repSeats": 0, "demPct": 62.29, "repPct": 29.79, "margin": -32.5, "demVotes": 218398, "repVotes": 104451, "voteMargin": -113947, "totalVotes": 372885 },
    { "year": 2022, "demSeats": 1, "repSeats": 0, "demPct": 60.45, "repPct": 26.85, "margin": -33.6, "demVotes": 176494, "repVotes": 78397, "voteMargin": -98097, "totalVotes": 291955 },
    { "year": 2020, "demSeats": 1, "repSeats": 0, "demPct": 64.38, "repPct": 25.83, "margin": -38.55, "demVotes": 238827, "repVotes": 95830, "voteMargin": -142997, "totalVotes": 370968 },
    { "year": 2018, "demSeats": 1, "repSeats": 0, "demPct": 67.77, "repPct": 25.41, "margin": -42.36, "demVotes": 188547, "repVotes": 70705, "voteMargin": -117842, "totalVotes": 278230 },
    { "year": 2016, "demSeats": 1, "repSeats": 0, "demPct": 82.51, "repPct": 0, "margin": -82.51, "demVotes": 264414, "repVotes": 0, "voteMargin": -264414, "totalVotes": 320467 }
  ],
  "Virginia": [
    { "year": 2024, "demSeats": 6, "repSeats": 5, "demPct": 51.4, "repPct": 47.64, "margin": -3.76, "demVotes": 2274922, "repVotes": 2108450, "voteMargin": -166472, "totalVotes": 4425762 },
    { "year": 2022, "demSeats": 6, "repSeats": 5, "demPct": 51.59, "repPct": 47.97, "margin": -3.62, "demVotes": 1572296, "repVotes": 1462049, "voteMargin": -110247, "totalVotes": 3047729 },
    { "year": 2020, "demSeats": 7, "repSeats": 4, "demPct": 51.99, "repPct": 47.23, "margin": -4.76, "demVotes": 2253974, "repVotes": 2047635, "voteMargin": -206339, "totalVotes": 4335436 },
    { "year": 2018, "demSeats": 7, "repSeats": 4, "demPct": 56.36, "repPct": 42.52, "margin": -13.84, "demVotes": 1867061, "repVotes": 1408701, "voteMargin": -458360, "totalVotes": 3312956 },
    { "year": 2016, "demSeats": 4, "repSeats": 7, "demPct": 49.17, "repPct": 48.74, "margin": -0.43, "demVotes": 1859426, "repVotes": 1843010, "voteMargin": -16416, "totalVotes": 3781568 }
  ],
  "Washington": [
    { "year": 2024, "demSeats": 8, "repSeats": 2, "demPct": 57.21, "repPct": 42.26, "margin": -14.95, "demVotes": 2155907, "repVotes": 1592599, "voteMargin": -563308, "totalVotes": 3768180 },
    { "year": 2022, "demSeats": 8, "repSeats": 2, "demPct": 57.88, "repPct": 41.7, "margin": -16.18, "demVotes": 1751582, "repVotes": 1261961, "voteMargin": -489621, "totalVotes": 3026173 },
    { "year": 2020, "demSeats": 7, "repSeats": 3, "demPct": 59.34, "repPct": 39.18, "margin": -20.16, "demVotes": 2340356, "repVotes": 1545436, "voteMargin": -794920, "totalVotes": 3944233 },
    { "year": 2018, "demSeats": 7, "repSeats": 3, "demPct": 62.5, "repPct": 34.7, "margin": -27.8, "demVotes": 1888593, "repVotes": 1048712, "voteMargin": -839881, "totalVotes": 3021951 },
    { "year": 2016, "demSeats": 6, "repSeats": 4, "demPct": 55.27, "repPct": 44.73, "margin": -10.54, "demVotes": 1736145, "repVotes": 1404890, "voteMargin": -331255, "totalVotes": 3141035 }
  ],
  "West Virginia": [
    { "year": 2024, "demSeats": 0, "repSeats": 2, "demPct": 27.76, "repPct": 68.67, "margin": 40.91, "demVotes": 200813, "repVotes": 496681, "voteMargin": 295868, "totalVotes": 723284 },
    { "year": 2022, "demSeats": 0, "repSeats": 2, "demPct": 31.71, "repPct": 66.09, "margin": 34.38, "demVotes": 149706, "repVotes": 312004, "voteMargin": 162298, "totalVotes": 472082 },
    { "year": 2020, "demSeats": 0, "repSeats": 3, "demPct": 32.43, "repPct": 67.54, "margin": 35.11, "demVotes": 246903, "repVotes": 514268, "voteMargin": 267365, "totalVotes": 761385 },
    { "year": 2018, "demSeats": 0, "repSeats": 3, "demPct": 40.58, "repPct": 58.33, "margin": 17.75, "demVotes": 234568, "repVotes": 337146, "voteMargin": 102578, "totalVotes": 577991 },
    { "year": 2016, "demSeats": 0, "repSeats": 3, "demPct": 32.7, "repPct": 64.84, "margin": 32.14, "demVotes": 224449, "repVotes": 445017, "voteMargin": 220568, "totalVotes": 686349 }
  ],
  "Wisconsin": [
    { "year": 2024, "demSeats": 2, "repSeats": 6, "demPct": 48.21, "repPct": 51.17, "margin": 2.96, "demVotes": 1603350, "repVotes": 1701860, "voteMargin": 98510, "totalVotes": 3325606 },
    { "year": 2022, "demSeats": 2, "repSeats": 6, "demPct": 40.02, "repPct": 55.43, "margin": 15.41, "demVotes": 1012955, "repVotes": 1403080, "voteMargin": 390125, "totalVotes": 2531324 },
    { "year": 2020, "demSeats": 3, "repSeats": 5, "demPct": 48.38, "repPct": 51.31, "margin": 2.93, "demVotes": 1566671, "repVotes": 1661399, "voteMargin": 94728, "totalVotes": 3238051 },
    { "year": 2018, "demSeats": 3, "repSeats": 5, "demPct": 53.18, "repPct": 45.61, "margin": -7.57, "demVotes": 1367492, "repVotes": 1172964, "voteMargin": -194528, "totalVotes": 2571655 },
    { "year": 2016, "demSeats": 3, "repSeats": 5, "demPct": 49.75, "repPct": 45.8, "margin": -3.95, "demVotes": 1379996, "repVotes": 1270279, "voteMargin": -109717, "totalVotes": 2773662 }
  ],
  "Wyoming": [
    { "year": 2024, "demSeats": 0, "repSeats": 1, "demPct": 23.24, "repPct": 70.61, "margin": 47.37, "demVotes": 60778, "repVotes": 184680, "voteMargin": 123902, "totalVotes": 271123 },
    { "year": 2022, "demSeats": 0, "repSeats": 1, "demPct": 23.84, "repPct": 66.7, "margin": 42.86, "demVotes": 47250, "repVotes": 132206, "voteMargin": 84956, "totalVotes": 198198 },
    { "year": 2020, "demSeats": 0, "repSeats": 1, "demPct": 23.9, "repPct": 66.69, "margin": 42.79, "demVotes": 66576, "repVotes": 185732, "voteMargin": 119156, "totalVotes": 278503 },
    { "year": 2018, "demSeats": 0, "repSeats": 1, "demPct": 29.18, "repPct": 62.34, "margin": 33.16, "demVotes": 59903, "repVotes": 127963, "voteMargin": 68060, "totalVotes": 205275 },
    { "year": 2016, "demSeats": 0, "repSeats": 1, "demPct": 29.16, "repPct": 60.35, "margin": 31.19, "demVotes": 75466, "repVotes": 156176, "voteMargin": 80710, "totalVotes": 258788 }
  ]
};

export type HouseStatewideResult = {
  year: number;
  race: string;
  demPct: number; // share of totalVotes (D+R+Other all sum to 100), not two-party
  repPct: number;
  demVotes?: number;
  repVotes?: number;
  totalVotes?: number;
};

export const electionYear: number = 2026;

export type StateLegEntry = {
  year: number;
  type: "House" | "Senate";
  freq?: number;
  demSeats?: number;
  repSeats?: number;
  /** Seats held by neither major party in the chamber's composition AFTER this election. */
  othSeats?: number;
  /** Full chamber size. demSeats + repSeats + othSeats. */
  totalSeats?: number;
  /**
   * Seats WON in this cycle. Distinct from demSeats/repSeats/othSeats, which are the
   * chamber's composition afterwards and include holdovers in a staggered chamber.
   */
  demSeatsWon?: number;
  repSeatsWon?: number;
  othSeatsWon?: number;
  /** Seats contested in this cycle. demSeatsWon + repSeatsWon + othSeatsWon. */
  seatsUp?: number;
  demPct?: number;
  repPct?: number;
  othPct?: number;
  demVotes?: number;
  repVotes?: number;
  othVotes?: number;
  totalVotes?: number;
  note?: string;
  /** Where the vote figures came from, e.g. "Klarner SLERS 1967-2022". */
  source?: string;
};

export const stateLegData: Record<string, StateLegEntry[]> = {
  "Alabama": [
    { "year": 2022, "type": "House", "freq": 4, "demSeats": 28, "repSeats": 77, "othSeats": 0, "totalSeats": 105, "demSeatsWon": 28, "repSeatsWon": 77, "othSeatsWon": 0, "seatsUp": 105, "demPct": 24.7, "repPct": 72.9, "othPct": 2.4, "demVotes": 297798, "repVotes": 878801, "othVotes": 29469, "totalVotes": 1206068, "source": "Klarner SLERS 1967-2022" },
    { "year": 2022, "type": "Senate", "freq": 4, "demSeats": 8, "repSeats": 27, "othSeats": 0, "totalSeats": 35, "demSeatsWon": 8, "repSeatsWon": 27, "othSeatsWon": 0, "seatsUp": 35, "demPct": 23.1, "repPct": 73.4, "othPct": 3.5, "demVotes": 281312, "repVotes": 891805, "othVotes": 42544, "totalVotes": 1215661, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "House", "freq": 4, "demSeats": 28, "repSeats": 77, "othSeats": 0, "totalSeats": 105, "demSeatsWon": 28, "repSeatsWon": 77, "othSeatsWon": 0, "seatsUp": 105, "demPct": 36.5, "repPct": 62.8, "othPct": 0.8, "demVotes": 552461, "repVotes": 950420, "othVotes": 11413, "totalVotes": 1514294, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "Senate", "freq": 4, "demSeats": 8, "repSeats": 27, "othSeats": 0, "totalSeats": 35, "demSeatsWon": 8, "repSeatsWon": 27, "othSeatsWon": 0, "seatsUp": 35, "demPct": 35, "repPct": 62.8, "othPct": 2.2, "demVotes": 525581, "repVotes": 943024, "othVotes": 32467, "totalVotes": 1501072, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "Senate", "freq": 4, "demSeats": 8, "repSeats": 26, "othSeats": 1, "totalSeats": 35, "demSeatsWon": 8, "repSeatsWon": 26, "othSeatsWon": 1, "seatsUp": 35, "demPct": 34.6, "repPct": 60.6, "othPct": 4.8, "demVotes": 366756, "repVotes": 642053, "othVotes": 51316, "totalVotes": 1060125, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "House", "freq": 4, "demSeats": 33, "repSeats": 72, "othSeats": 0, "totalSeats": 105, "demSeatsWon": 33, "repSeatsWon": 72, "othSeatsWon": 0, "seatsUp": 105, "demPct": 34.5, "repPct": 65.1, "othPct": 0.4, "demVotes": 350465, "repVotes": 661904, "othVotes": 4390, "totalVotes": 1016759, "source": "Klarner SLERS 1967-2022" }
  ],
  "Alaska": [
    { "year": 2024, "type": "House", "freq": 2, "demSeats": 14, "repSeats": 21, "othSeats": 5, "totalSeats": 40, "demSeatsWon": 14, "repSeatsWon": 21, "othSeatsWon": 5, "seatsUp": 40, "demPct": 26.4, "repPct": 56.2, "othPct": 17.3, "demVotes": 74977, "repVotes": 159679, "othVotes": 49229, "totalVotes": 283885, "note": "Ranked-choice races count their final round (user rule 2026-11-14).", "source": "MEDSL State Precinct-Level Returns 2024; ranked-choice final rounds from the Division of Elections cast vote record" },
    { "year": 2024, "type": "Senate", "freq": 2, "demSeats": 9, "repSeats": 11, "othSeats": 0, "totalSeats": 20, "demSeatsWon": 5, "repSeatsWon": 5, "othSeatsWon": 0, "seatsUp": 10, "demPct": 35.9, "repPct": 56.2, "othPct": 8, "demVotes": 52618, "repVotes": 82438, "othVotes": 11688, "totalVotes": 146744, "note": "Ranked-choice races count their final round (user rule 2026-11-14).", "source": "MEDSL State Precinct-Level Returns 2024; ranked-choice final rounds from the Division of Elections cast vote record" },
    { "year": 2022, "type": "House", "freq": 2, "demSeats": 13, "repSeats": 21, "othSeats": 6, "totalSeats": 40, "demSeatsWon": 13, "repSeatsWon": 20, "othSeatsWon": 7, "seatsUp": 40, "demPct": 28.2, "repPct": 57, "othPct": 14.8, "demVotes": 66614, "repVotes": 134546, "othVotes": 34854, "totalVotes": 236014, "note": "Ranked-choice races count their final round (user rule 2026-11-14).", "source": "Klarner SLERS 1967-2022; ranked-choice final rounds from the Division of Elections cast vote record" },
    { "year": 2022, "type": "Senate", "freq": 2, "demSeats": 9, "repSeats": 11, "othSeats": 0, "totalSeats": 20, "demSeatsWon": 8, "repSeatsWon": 11, "othSeatsWon": 0, "seatsUp": 19, "demPct": 27.1, "repPct": 67.7, "othPct": 5.1, "demVotes": 62739, "repVotes": 156691, "othVotes": 11864, "totalVotes": 231294, "note": "Ranked-choice races count their final round (user rule 2026-11-14).", "source": "Klarner SLERS 1967-2022; ranked-choice final rounds from the Division of Elections cast vote record" },
    { "year": 2020, "type": "House", "freq": 2, "demSeats": 15, "repSeats": 21, "othSeats": 4, "totalSeats": 40, "demSeatsWon": 17, "repSeatsWon": 21, "othSeatsWon": 2, "seatsUp": 40, "demPct": 36.5, "repPct": 51.7, "othPct": 11.7, "demVotes": 116228, "repVotes": 164591, "othVotes": 37270, "totalVotes": 318089, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "Senate", "freq": 2, "demSeats": 7, "repSeats": 13, "othSeats": 0, "totalSeats": 20, "demSeatsWon": 3, "repSeatsWon": 8, "othSeatsWon": 0, "seatsUp": 11, "demPct": 26.7, "repPct": 59.5, "othPct": 13.7, "demVotes": 47112, "repVotes": 104991, "othVotes": 24232, "totalVotes": 176335, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "House", "freq": 2, "demSeats": 16, "repSeats": 23, "othSeats": 1, "totalSeats": 40, "demSeatsWon": 16, "repSeatsWon": 23, "othSeatsWon": 1, "seatsUp": 40, "demPct": 40.7, "repPct": 52.6, "othPct": 6.7, "demVotes": 107045, "repVotes": 138238, "othVotes": 17607, "totalVotes": 262890, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "Senate", "freq": 2, "demSeats": 7, "repSeats": 13, "othSeats": 0, "totalSeats": 20, "demSeatsWon": 4, "repSeatsWon": 6, "othSeatsWon": 0, "seatsUp": 10, "demPct": 41.8, "repPct": 52.7, "othPct": 5.5, "demVotes": 51891, "repVotes": 65376, "othVotes": 6803, "totalVotes": 124070, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "House", "freq": 2, "demSeats": 17, "repSeats": 21, "othSeats": 2, "totalSeats": 40, "demSeatsWon": 17, "repSeatsWon": 21, "othSeatsWon": 2, "seatsUp": 40, "demPct": 39.6, "repPct": 50.9, "othPct": 9.5, "demVotes": 106352, "repVotes": 136723, "othVotes": 25527, "totalVotes": 268602, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "Senate", "freq": 2, "demSeats": 6, "repSeats": 14, "othSeats": 0, "totalSeats": 20, "demSeatsWon": 3, "repSeatsWon": 7, "othSeatsWon": 0, "seatsUp": 10, "demPct": 27.6, "repPct": 61.2, "othPct": 11.2, "demVotes": 36138, "repVotes": 80123, "othVotes": 14610, "totalVotes": 130871, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "House", "freq": 2, "demSeats": 16, "repSeats": 23, "othSeats": 1, "totalSeats": 40, "demSeatsWon": 16, "repSeatsWon": 23, "othSeatsWon": 1, "seatsUp": 40, "demPct": 44.1, "repPct": 51.3, "othPct": 4.7, "demVotes": 111213, "repVotes": 129395, "othVotes": 11843, "totalVotes": 252451, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "Senate", "freq": 2, "demSeats": 6, "repSeats": 14, "othSeats": 0, "totalSeats": 20, "demSeatsWon": 4, "repSeatsWon": 10, "othSeatsWon": 0, "seatsUp": 14, "demPct": 42, "repPct": 53.5, "othPct": 4.5, "demVotes": 77108, "repVotes": 98153, "othVotes": 8329, "totalVotes": 183590, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "House", "freq": 2, "demSeats": 15, "repSeats": 25, "othSeats": 0, "totalSeats": 40, "demSeatsWon": 15, "repSeatsWon": 25, "othSeatsWon": 0, "seatsUp": 40, "demPct": 36.4, "repPct": 62.9, "othPct": 0.7, "demVotes": 92803, "repVotes": 160359, "othVotes": 1841, "totalVotes": 255003, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "Senate", "freq": 2, "demSeats": 7, "repSeats": 13, "othSeats": 0, "totalSeats": 20, "demSeatsWon": 6, "repSeatsWon": 13, "othSeatsWon": 0, "seatsUp": 19, "demPct": 35.9, "repPct": 61.2, "othPct": 2.9, "demVotes": 88868, "repVotes": 151568, "othVotes": 7202, "totalVotes": 247638, "source": "Klarner SLERS 1967-2022" }
  ],
  "Arizona": [
    { "year": 2024, "type": "House", "freq": 2, "demSeats": 27, "repSeats": 33, "othSeats": 0, "totalSeats": 60, "demSeatsWon": 27, "repSeatsWon": 33, "othSeatsWon": 0, "seatsUp": 60, "demPct": 44.2, "repPct": 54.5, "othPct": 1.3, "demVotes": 2274019, "repVotes": 2802023, "othVotes": 64869, "totalVotes": 5140911, "source": "Redistricting Data Hub 2024 precinct results" },
    { "year": 2024, "type": "Senate", "freq": 2, "demSeats": 13, "repSeats": 17, "othSeats": 0, "totalSeats": 30, "demSeatsWon": 13, "repSeatsWon": 17, "othSeatsWon": 0, "seatsUp": 30, "demPct": 46.3, "repPct": 53.4, "othPct": 0.3, "demVotes": 1377346, "repVotes": 1587610, "othVotes": 8137, "totalVotes": 2973093, "source": "Wikipedia district tables" },
    { "year": 2022, "type": "House", "freq": 2, "demSeats": 29, "repSeats": 31, "othSeats": 0, "totalSeats": 60, "demSeatsWon": 29, "repSeatsWon": 31, "othSeatsWon": 0, "seatsUp": 60, "demPct": 41.8, "repPct": 58.1, "othPct": 0, "demVotes": 1544410, "repVotes": 2146368, "othVotes": 1347, "totalVotes": 3692125, "source": "Klarner SLERS 1967-2022" },
    { "year": 2022, "type": "Senate", "freq": 2, "demSeats": 14, "repSeats": 16, "othSeats": 0, "totalSeats": 30, "demSeatsWon": 14, "repSeatsWon": 16, "othSeatsWon": 0, "seatsUp": 30, "demPct": 44.7, "repPct": 53.7, "othPct": 1.7, "demVotes": 1045126, "repVotes": 1254632, "othVotes": 38649, "totalVotes": 2338407, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "House", "freq": 2, "demSeats": 29, "repSeats": 31, "othSeats": 0, "totalSeats": 60, "demSeatsWon": 29, "repSeatsWon": 31, "othSeatsWon": 0, "seatsUp": 60, "demPct": 43.2, "repPct": 55.9, "othPct": 0.9, "demVotes": 2175352, "repVotes": 2813130, "othVotes": 47477, "totalVotes": 5035959, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "Senate", "freq": 2, "demSeats": 14, "repSeats": 16, "othSeats": 0, "totalSeats": 30, "demSeatsWon": 14, "repSeatsWon": 16, "othSeatsWon": 0, "seatsUp": 30, "demPct": 46.5, "repPct": 53.5, "othPct": 0, "demVotes": 1385094, "repVotes": 1593364, "othVotes": 0, "totalVotes": 2978458, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "House", "freq": 2, "demSeats": 29, "repSeats": 31, "othSeats": 0, "totalSeats": 60, "demSeatsWon": 29, "repSeatsWon": 31, "othSeatsWon": 0, "seatsUp": 60, "demPct": 48.5, "repPct": 50.6, "othPct": 1, "demVotes": 1826038, "repVotes": 1906225, "othVotes": 36442, "totalVotes": 3768705, "source": "Klarner SLERS 1967-2022; LD18 from the signed official canvass" },
    { "year": 2018, "type": "Senate", "freq": 2, "demSeats": 13, "repSeats": 17, "othSeats": 0, "totalSeats": 30, "demSeatsWon": 13, "repSeatsWon": 17, "othSeatsWon": 0, "seatsUp": 30, "demPct": 49.8, "repPct": 48.4, "othPct": 1.9, "demVotes": 1125010, "repVotes": 1093513, "othVotes": 42609, "totalVotes": 2261132, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "House", "freq": 2, "demSeats": 25, "repSeats": 35, "othSeats": 0, "totalSeats": 60, "demSeatsWon": 25, "repSeatsWon": 35, "othSeatsWon": 0, "seatsUp": 60, "demPct": 41.5, "repPct": 56.8, "othPct": 1.7, "demVotes": 1485854, "repVotes": 2032005, "othVotes": 62102, "totalVotes": 3579961, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "Senate", "freq": 2, "demSeats": 13, "repSeats": 17, "othSeats": 0, "totalSeats": 30, "demSeatsWon": 13, "repSeatsWon": 17, "othSeatsWon": 0, "seatsUp": 30, "demPct": 45.3, "repPct": 53.8, "othPct": 0.9, "demVotes": 995357, "repVotes": 1183722, "othVotes": 20309, "totalVotes": 2199388, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "House", "freq": 2, "demSeats": 24, "repSeats": 36, "othSeats": 0, "totalSeats": 60, "demSeatsWon": 24, "repSeatsWon": 36, "othSeatsWon": 0, "seatsUp": 60, "demPct": 37.2, "repPct": 61.9, "othPct": 0.9, "demVotes": 831484, "repVotes": 1383827, "othVotes": 20942, "totalVotes": 2236253, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "Senate", "freq": 2, "demSeats": 13, "repSeats": 17, "othSeats": 0, "totalSeats": 30, "demSeatsWon": 13, "repSeatsWon": 17, "othSeatsWon": 0, "seatsUp": 30, "demPct": 40.3, "repPct": 55.8, "othPct": 3.9, "demVotes": 556002, "repVotes": 768754, "othVotes": 53702, "totalVotes": 1378458, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "House", "freq": 2, "demSeats": 24, "repSeats": 36, "othSeats": 0, "totalSeats": 60, "demSeatsWon": 24, "repSeatsWon": 36, "othSeatsWon": 0, "seatsUp": 60, "demPct": 40.6, "repPct": 58, "othPct": 1.4, "demVotes": 1284951, "repVotes": 1835314, "othVotes": 42904, "totalVotes": 3163169, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "Senate", "freq": 2, "demSeats": 13, "repSeats": 17, "othSeats": 0, "totalSeats": 30, "demSeatsWon": 13, "repSeatsWon": 17, "othSeatsWon": 0, "seatsUp": 30, "demPct": 42.4, "repPct": 54.6, "othPct": 3, "demVotes": 828971, "repVotes": 1067205, "othVotes": 59616, "totalVotes": 1955792, "source": "Klarner SLERS 1967-2022" }
  ],
  "Arkansas": [
    { "year": 2024, "type": "House", "freq": 2, "demSeats": 19, "repSeats": 81, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 19, "repSeatsWon": 81, "othSeatsWon": 0, "seatsUp": 100, "demPct": 27.7, "repPct": 70.9, "othPct": 1.4, "demVotes": 299396, "repVotes": 767520, "othVotes": 15403, "totalVotes": 1082319, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2024, "type": "Senate", "freq": 2, "demSeats": 6, "repSeats": 29, "othSeats": 0, "totalSeats": 35, "demSeatsWon": 2, "repSeatsWon": 16, "othSeatsWon": 0, "seatsUp": 18, "demPct": 18, "repPct": 79.7, "othPct": 2.3, "demVotes": 97493, "repVotes": 430803, "othVotes": 12371, "totalVotes": 540667, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2022, "type": "House", "freq": 2, "demSeats": 18, "repSeats": 82, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 18, "repSeatsWon": 82, "othSeatsWon": 0, "seatsUp": 100, "demPct": 23.6, "repPct": 71.8, "othPct": 4.6, "demVotes": 193673, "repVotes": 590016, "othVotes": 37804, "totalVotes": 821493, "source": "Klarner SLERS 1967-2022" },
    { "year": 2022, "type": "Senate", "freq": 2, "demSeats": 6, "repSeats": 29, "othSeats": 0, "totalSeats": 35, "demSeatsWon": 6, "repSeatsWon": 29, "othSeatsWon": 0, "seatsUp": 35, "demPct": 22.9, "repPct": 71.9, "othPct": 5.2, "demVotes": 187923, "repVotes": 591186, "othVotes": 42763, "totalVotes": 821872, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "House", "freq": 2, "demSeats": 23, "repSeats": 77, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 22, "repSeatsWon": 78, "othSeatsWon": 0, "seatsUp": 100, "demPct": 28.3, "repPct": 70.2, "othPct": 1.5, "demVotes": 309650, "repVotes": 769476, "othVotes": 16240, "totalVotes": 1095366, "note": "3 contest(s) missing votes in source", "source": "Klarner SLERS 1967-2022; HD96 from the Secretary of State results" },
    { "year": 2020, "type": "Senate", "freq": 2, "demSeats": 7, "repSeats": 28, "othSeats": 0, "totalSeats": 35, "demSeatsWon": 2, "repSeatsWon": 15, "othSeatsWon": 0, "seatsUp": 17, "demPct": 28, "repPct": 72, "othPct": 0, "demVotes": 144986, "repVotes": 372240, "othVotes": 0, "totalVotes": 517226, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "House", "freq": 2, "demSeats": 24, "repSeats": 76, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 24, "repSeatsWon": 76, "othSeatsWon": 0, "seatsUp": 100, "demPct": 38.9, "repPct": 58.6, "othPct": 2.5, "demVotes": 163317, "repVotes": 246403, "othVotes": 10614, "totalVotes": 420334, "note": "55 contest(s) missing votes in source", "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "Senate", "freq": 2, "demSeats": 9, "repSeats": 26, "othSeats": 0, "totalSeats": 35, "demSeatsWon": 5, "repSeatsWon": 13, "othSeatsWon": 0, "seatsUp": 18, "demPct": 32.6, "repPct": 60.3, "othPct": 7.1, "demVotes": 87968, "repVotes": 162598, "othVotes": 19008, "totalVotes": 269574, "note": "8 contest(s) missing votes in source", "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "House", "freq": 2, "demSeats": 27, "repSeats": 73, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 27, "repSeatsWon": 73, "othSeatsWon": 0, "seatsUp": 100, "demPct": 37.6, "repPct": 57, "othPct": 5.4, "demVotes": 135246, "repVotes": 205224, "othVotes": 19475, "totalVotes": 359945, "note": "66 contest(s) missing votes in source", "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "Senate", "freq": 2, "demSeats": 9, "repSeats": 26, "othSeats": 0, "totalSeats": 35, "demSeatsWon": 4, "repSeatsWon": 13, "othSeatsWon": 0, "seatsUp": 17, "demPct": 56.5, "repPct": 33.8, "othPct": 9.7, "demVotes": 88126, "repVotes": 52753, "othVotes": 15054, "totalVotes": 155933, "note": "12 contest(s) missing votes in source", "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "House", "freq": 2, "demSeats": 36, "repSeats": 64, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 36, "repSeatsWon": 64, "othSeatsWon": 0, "seatsUp": 100, "demPct": 40.7, "repPct": 57.2, "othPct": 2.1, "demVotes": 134975, "repVotes": 189839, "othVotes": 7020, "totalVotes": 331834, "note": "62 contest(s) missing votes in source", "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "Senate", "freq": 2, "demSeats": 11, "repSeats": 24, "othSeats": 0, "totalSeats": 35, "demSeatsWon": 5, "repSeatsWon": 13, "othSeatsWon": 0, "seatsUp": 18, "demPct": 30.9, "repPct": 60.7, "othPct": 8.4, "demVotes": 31162, "repVotes": 61130, "othVotes": 8460, "totalVotes": 100752, "note": "14 contest(s) missing votes in source", "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "House", "freq": 2, "demSeats": 48, "repSeats": 51, "othSeats": 1, "totalSeats": 100, "demSeatsWon": 48, "repSeatsWon": 51, "othSeatsWon": 1, "seatsUp": 100, "demPct": 42.6, "repPct": 54.2, "othPct": 3.2, "demVotes": 243769, "repVotes": 310308, "othVotes": 18133, "totalVotes": 572210, "note": "46 contest(s) missing votes in source", "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "Senate", "freq": 2, "demSeats": 14, "repSeats": 21, "othSeats": 0, "totalSeats": 35, "demSeatsWon": 14, "repSeatsWon": 21, "othSeatsWon": 0, "seatsUp": 35, "demPct": 50, "repPct": 47.8, "othPct": 2.2, "demVotes": 262252, "repVotes": 251124, "othVotes": 11595, "totalVotes": 524971, "note": "17 contest(s) missing votes in source", "source": "Klarner SLERS 1967-2022" }
  ],
  "California": [
    { "year": 2024, "type": "House", "freq": 2, "demSeats": 60, "repSeats": 20, "othSeats": 0, "totalSeats": 80, "demSeatsWon": 60, "repSeatsWon": 20, "othSeatsWon": 0, "seatsUp": 80, "demPct": 58.8, "repPct": 40.6, "othPct": 0.6, "demVotes": 8596493, "repVotes": 5940768, "othVotes": 88105, "totalVotes": 14625366, "note": "9345 precinct rows redacted in source 9345 precinct rows redacted in source", "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2024, "type": "Senate", "freq": 2, "demSeats": 30, "repSeats": 10, "othSeats": 0, "totalSeats": 40, "demSeatsWon": 16, "repSeatsWon": 4, "othSeatsWon": 0, "seatsUp": 20, "demPct": 62.9, "repPct": 37.1, "othPct": 0, "demVotes": 4743397, "repVotes": 2803204, "othVotes": 0, "totalVotes": 7546601, "note": "5194 precinct rows redacted in source 5194 precinct rows redacted in source", "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2022, "type": "House", "freq": 2, "demSeats": 62, "repSeats": 18, "othSeats": 0, "totalSeats": 80, "demSeatsWon": 62, "repSeatsWon": 18, "othSeatsWon": 0, "seatsUp": 80, "demPct": 60.3, "repPct": 38.2, "othPct": 1.5, "demVotes": 6252370, "repVotes": 3958751, "othVotes": 151942, "totalVotes": 10363063, "source": "Klarner SLERS 1967-2022" },
    { "year": 2022, "type": "Senate", "freq": 2, "demSeats": 32, "repSeats": 8, "othSeats": 0, "totalSeats": 40, "demSeatsWon": 15, "repSeatsWon": 5, "othSeatsWon": 0, "seatsUp": 20, "demPct": 63.7, "repPct": 36.3, "othPct": 0, "demVotes": 3201860, "repVotes": 1825644, "othVotes": 0, "totalVotes": 5027504, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "House", "freq": 2, "demSeats": 60, "repSeats": 19, "othSeats": 1, "totalSeats": 80, "demSeatsWon": 60, "repSeatsWon": 19, "othSeatsWon": 1, "seatsUp": 80, "demPct": 62.7, "repPct": 35.6, "othPct": 1.7, "demVotes": 10079308, "repVotes": 5722015, "othVotes": 274610, "totalVotes": 16075933, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "Senate", "freq": 2, "demSeats": 31, "repSeats": 9, "othSeats": 0, "totalSeats": 40, "demSeatsWon": 17, "repSeatsWon": 3, "othSeatsWon": 0, "seatsUp": 20, "demPct": 66.1, "repPct": 32.3, "othPct": 1.6, "demVotes": 5796211, "repVotes": 2832038, "othVotes": 142336, "totalVotes": 8770585, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "House", "freq": 2, "demSeats": 60, "repSeats": 20, "othSeats": 0, "totalSeats": 80, "demSeatsWon": 60, "repSeatsWon": 20, "othSeatsWon": 0, "seatsUp": 80, "demPct": 66.8, "repPct": 31.5, "othPct": 1.8, "demVotes": 7872305, "repVotes": 3710882, "othVotes": 208786, "totalVotes": 11791973, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "Senate", "freq": 2, "demSeats": 29, "repSeats": 11, "othSeats": 0, "totalSeats": 40, "demSeatsWon": 14, "repSeatsWon": 6, "othSeatsWon": 0, "seatsUp": 20, "demPct": 64.9, "repPct": 31.8, "othPct": 3.3, "demVotes": 3562527, "repVotes": 1742012, "othVotes": 181191, "totalVotes": 5485730, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "House", "freq": 2, "demSeats": 55, "repSeats": 25, "othSeats": 0, "totalSeats": 80, "demSeatsWon": 55, "repSeatsWon": 25, "othSeatsWon": 0, "seatsUp": 80, "demPct": 61.1, "repPct": 37.4, "othPct": 1.6, "demVotes": 7929866, "repVotes": 4849783, "othVotes": 202742, "totalVotes": 12982391, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "Senate", "freq": 2, "demSeats": 27, "repSeats": 13, "othSeats": 0, "totalSeats": 40, "demSeatsWon": 16, "repSeatsWon": 4, "othSeatsWon": 0, "seatsUp": 20, "demPct": 67.5, "repPct": 31.8, "othPct": 0.7, "demVotes": 4769557, "repVotes": 2250103, "othVotes": 48316, "totalVotes": 7067976, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "House", "freq": 2, "demSeats": 52, "repSeats": 28, "othSeats": 0, "totalSeats": 80, "demSeatsWon": 52, "repSeatsWon": 28, "othSeatsWon": 0, "seatsUp": 80, "demPct": 54.5, "repPct": 44.3, "othPct": 1.1, "demVotes": 3774453, "repVotes": 3067021, "othVotes": 79018, "totalVotes": 6920492, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "Senate", "freq": 2, "demSeats": 26, "repSeats": 14, "othSeats": 0, "totalSeats": 40, "demSeatsWon": 11, "repSeatsWon": 9, "othSeatsWon": 0, "seatsUp": 20, "demPct": 56.2, "repPct": 43.8, "othPct": 0, "demVotes": 1760892, "repVotes": 1371004, "othVotes": 0, "totalVotes": 3131896, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "House", "freq": 2, "demSeats": 55, "repSeats": 25, "othSeats": 0, "totalSeats": 80, "demSeatsWon": 55, "repSeatsWon": 25, "othSeatsWon": 0, "seatsUp": 80, "demPct": 58.5, "repPct": 40.8, "othPct": 0.8, "demVotes": 6835701, "repVotes": 4765952, "othVotes": 91406, "totalVotes": 11693059, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "Senate", "freq": 2, "demSeats": 29, "repSeats": 11, "othSeats": 0, "totalSeats": 40, "demSeatsWon": 15, "repSeatsWon": 5, "othSeatsWon": 0, "seatsUp": 20, "demPct": 62.6, "repPct": 36, "othPct": 1.4, "demVotes": 4035256, "repVotes": 2321286, "othVotes": 88658, "totalVotes": 6445200, "source": "Klarner SLERS 1967-2022" }
  ],
  "Colorado": [
    { "year": 2024, "type": "House", "freq": 2, "demSeats": 43, "repSeats": 22, "othSeats": 0, "totalSeats": 65, "demSeatsWon": 43, "repSeatsWon": 22, "othSeatsWon": 0, "seatsUp": 65, "demPct": 53.7, "repPct": 45.1, "othPct": 1.2, "demVotes": 1563201, "repVotes": 1313120, "othVotes": 36150, "totalVotes": 2912471, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2024, "type": "Senate", "freq": 2, "demSeats": 23, "repSeats": 12, "othSeats": 0, "totalSeats": 35, "demSeatsWon": 12, "repSeatsWon": 6, "othSeatsWon": 0, "seatsUp": 18, "demPct": 56.4, "repPct": 41, "othPct": 2.6, "demVotes": 819034, "repVotes": 594858, "othVotes": 38226, "totalVotes": 1452118, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2022, "type": "House", "freq": 2, "demSeats": 46, "repSeats": 19, "othSeats": 0, "totalSeats": 65, "demSeatsWon": 46, "repSeatsWon": 19, "othSeatsWon": 0, "seatsUp": 65, "demPct": 53.8, "repPct": 46.2, "othPct": 0, "demVotes": 1271525, "repVotes": 1093148, "othVotes": 0, "totalVotes": 2364673, "source": "Klarner SLERS 1967-2022" },
    { "year": 2022, "type": "Senate", "freq": 2, "demSeats": 23, "repSeats": 12, "othSeats": 0, "totalSeats": 35, "demSeatsWon": 11, "repSeatsWon": 6, "othSeatsWon": 0, "seatsUp": 17, "demPct": 49.3, "repPct": 50.5, "othPct": 0.2, "demVotes": 587511, "repVotes": 602095, "othVotes": 2264, "totalVotes": 1191870, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "House", "freq": 2, "demSeats": 41, "repSeats": 24, "othSeats": 0, "totalSeats": 65, "demSeatsWon": 41, "repSeatsWon": 24, "othSeatsWon": 0, "seatsUp": 65, "demPct": 54.6, "repPct": 44.3, "othPct": 1.1, "demVotes": 1642008, "repVotes": 1331774, "othVotes": 34286, "totalVotes": 3008068, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "Senate", "freq": 2, "demSeats": 20, "repSeats": 15, "othSeats": 0, "totalSeats": 35, "demSeatsWon": 11, "repSeatsWon": 7, "othSeatsWon": 0, "seatsUp": 18, "demPct": 58.1, "repPct": 39.8, "othPct": 2.1, "demVotes": 920525, "repVotes": 630299, "othVotes": 33016, "totalVotes": 1583840, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "House", "freq": 2, "demSeats": 41, "repSeats": 24, "othSeats": 0, "totalSeats": 65, "demSeatsWon": 41, "repSeatsWon": 24, "othSeatsWon": 0, "seatsUp": 65, "demPct": 55.2, "repPct": 42.8, "othPct": 2, "demVotes": 1321710, "repVotes": 1025765, "othVotes": 48618, "totalVotes": 2396093, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "Senate", "freq": 2, "demSeats": 19, "repSeats": 16, "othSeats": 0, "totalSeats": 35, "demSeatsWon": 9, "repSeatsWon": 8, "othSeatsWon": 0, "seatsUp": 17, "demPct": 50.8, "repPct": 47.2, "othPct": 2, "demVotes": 608037, "repVotes": 564971, "othVotes": 24324, "totalVotes": 1197332, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "House", "freq": 2, "demSeats": 37, "repSeats": 28, "othSeats": 0, "totalSeats": 65, "demSeatsWon": 37, "repSeatsWon": 28, "othSeatsWon": 0, "seatsUp": 65, "demPct": 47.9, "repPct": 49.3, "othPct": 2.9, "demVotes": 1201939, "repVotes": 1238154, "othVotes": 71677, "totalVotes": 2511770, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "Senate", "freq": 2, "demSeats": 17, "repSeats": 18, "othSeats": 0, "totalSeats": 35, "demSeatsWon": 10, "repSeatsWon": 8, "othSeatsWon": 0, "seatsUp": 18, "demPct": 53.6, "repPct": 44.6, "othPct": 1.8, "demVotes": 697521, "repVotes": 580873, "othVotes": 23881, "totalVotes": 1302275, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "House", "freq": 2, "demSeats": 34, "repSeats": 31, "othSeats": 0, "totalSeats": 65, "demSeatsWon": 34, "repSeatsWon": 31, "othSeatsWon": 0, "seatsUp": 65, "demPct": 44.2, "repPct": 54.4, "othPct": 1.4, "demVotes": 797574, "repVotes": 982963, "othVotes": 25585, "totalVotes": 1806122, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "Senate", "freq": 2, "demSeats": 17, "repSeats": 18, "othSeats": 0, "totalSeats": 35, "demSeatsWon": 7, "repSeatsWon": 11, "othSeatsWon": 0, "seatsUp": 18, "demPct": 36.1, "repPct": 60.3, "othPct": 3.6, "demVotes": 347145, "repVotes": 578797, "othVotes": 34451, "totalVotes": 960393, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "House", "freq": 2, "demSeats": 37, "repSeats": 28, "othSeats": 0, "totalSeats": 65, "demSeatsWon": 37, "repSeatsWon": 28, "othSeatsWon": 0, "seatsUp": 65, "demPct": 46.6, "repPct": 48.7, "othPct": 4.6, "demVotes": 1081873, "repVotes": 1130740, "othVotes": 107371, "totalVotes": 2319984, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "Senate", "freq": 2, "demSeats": 20, "repSeats": 15, "othSeats": 0, "totalSeats": 35, "demSeatsWon": 13, "repSeatsWon": 7, "othSeatsWon": 0, "seatsUp": 20, "demPct": 52.8, "repPct": 44, "othPct": 3.2, "demVotes": 704794, "repVotes": 587261, "othVotes": 42439, "totalVotes": 1334494, "source": "Klarner SLERS 1967-2022" }
  ],
  "Connecticut": [
    { "year": 2024, "type": "House", "freq": 2, "demSeats": 102, "repSeats": 49, "othSeats": 0, "totalSeats": 151, "demSeatsWon": 102, "repSeatsWon": 49, "othSeatsWon": 0, "seatsUp": 151, "demPct": 56.1, "repPct": 43.4, "othPct": 0.4, "demVotes": 887403, "repVotes": 686796, "othVotes": 6831, "totalVotes": 1581030, "source": "Redistricting Data Hub 2024 precinct results" },
    { "year": 2024, "type": "Senate", "freq": 2, "demSeats": 25, "repSeats": 11, "othSeats": 0, "totalSeats": 36, "demSeatsWon": 25, "repSeatsWon": 11, "othSeatsWon": 0, "seatsUp": 36, "demPct": 55.8, "repPct": 43.8, "othPct": 0.4, "demVotes": 900060, "repVotes": 705691, "othVotes": 6579, "totalVotes": 1612330, "source": "Redistricting Data Hub 2024 precinct results" },
    { "year": 2022, "type": "House", "freq": 2, "demSeats": 98, "repSeats": 53, "othSeats": 0, "totalSeats": 151, "demSeatsWon": 98, "repSeatsWon": 53, "othSeatsWon": 0, "seatsUp": 151, "demPct": 52.5, "repPct": 47.3, "othPct": 0.3, "demVotes": 619296, "repVotes": 557662, "othVotes": 3067, "totalVotes": 1180025, "source": "Klarner SLERS 1967-2022" },
    { "year": 2022, "type": "Senate", "freq": 2, "demSeats": 24, "repSeats": 12, "othSeats": 0, "totalSeats": 36, "demSeatsWon": 24, "repSeatsWon": 12, "othSeatsWon": 0, "seatsUp": 36, "demPct": 54.6, "repPct": 44.8, "othPct": 0.7, "demVotes": 661415, "repVotes": 542650, "othVotes": 8371, "totalVotes": 1212436, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "House", "freq": 2, "demSeats": 97, "repSeats": 54, "othSeats": 0, "totalSeats": 151, "demSeatsWon": 97, "repSeatsWon": 54, "othSeatsWon": 0, "seatsUp": 151, "demPct": 55.5, "repPct": 44.2, "othPct": 0.3, "demVotes": 938314, "repVotes": 747431, "othVotes": 5805, "totalVotes": 1691550, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "Senate", "freq": 2, "demSeats": 24, "repSeats": 12, "othSeats": 0, "totalSeats": 36, "demSeatsWon": 24, "repSeatsWon": 12, "othSeatsWon": 0, "seatsUp": 36, "demPct": 56, "repPct": 44, "othPct": 0, "demVotes": 956559, "repVotes": 752112, "othVotes": 0, "totalVotes": 1708671, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "House", "freq": 2, "demSeats": 92, "repSeats": 59, "othSeats": 0, "totalSeats": 151, "demSeatsWon": 92, "repSeatsWon": 59, "othSeatsWon": 0, "seatsUp": 151, "demPct": 54.5, "repPct": 45.3, "othPct": 0.2, "demVotes": 726316, "repVotes": 603085, "othVotes": 2312, "totalVotes": 1331713, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "Senate", "freq": 2, "demSeats": 23, "repSeats": 13, "othSeats": 0, "totalSeats": 36, "demSeatsWon": 23, "repSeatsWon": 13, "othSeatsWon": 0, "seatsUp": 36, "demPct": 54.7, "repPct": 45.1, "othPct": 0.2, "demVotes": 747054, "repVotes": 615452, "othVotes": 2963, "totalVotes": 1365469, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "House", "freq": 2, "demSeats": 80, "repSeats": 71, "othSeats": 0, "totalSeats": 151, "demSeatsWon": 79, "repSeatsWon": 72, "othSeatsWon": 0, "seatsUp": 151, "demPct": 47.2, "repPct": 51.9, "othPct": 0.9, "demVotes": 694700, "repVotes": 763802, "othVotes": 13708, "totalVotes": 1472210, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "Senate", "freq": 2, "demSeats": 18, "repSeats": 18, "othSeats": 0, "totalSeats": 36, "demSeatsWon": 18, "repSeatsWon": 18, "othSeatsWon": 0, "seatsUp": 36, "demPct": 50.9, "repPct": 48.7, "othPct": 0.4, "demVotes": 782220, "repVotes": 748899, "othVotes": 6641, "totalVotes": 1537760, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "House", "freq": 2, "demSeats": 87, "repSeats": 64, "othSeats": 0, "totalSeats": 151, "demSeatsWon": 87, "repSeatsWon": 64, "othSeatsWon": 0, "seatsUp": 151, "demPct": 49.8, "repPct": 49.4, "othPct": 0.9, "demVotes": 498310, "repVotes": 494554, "othVotes": 8640, "totalVotes": 1001504, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "Senate", "freq": 2, "demSeats": 21, "repSeats": 15, "othSeats": 0, "totalSeats": 36, "demSeatsWon": 21, "repSeatsWon": 15, "othSeatsWon": 0, "seatsUp": 36, "demPct": 47.4, "repPct": 50.9, "othPct": 1.7, "demVotes": 479234, "repVotes": 514767, "othVotes": 16805, "totalVotes": 1010806, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "House", "freq": 2, "demSeats": 99, "repSeats": 52, "othSeats": 0, "totalSeats": 151, "demSeatsWon": 99, "repSeatsWon": 52, "othSeatsWon": 0, "seatsUp": 151, "demPct": 56.3, "repPct": 43.6, "othPct": 0.2, "demVotes": 771753, "repVotes": 597262, "othVotes": 2358, "totalVotes": 1371373, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "Senate", "freq": 2, "demSeats": 22, "repSeats": 14, "othSeats": 0, "totalSeats": 36, "demSeatsWon": 22, "repSeatsWon": 14, "othSeatsWon": 0, "seatsUp": 36, "demPct": 56.3, "repPct": 43.1, "othPct": 0.6, "demVotes": 776984, "repVotes": 594507, "othVotes": 7791, "totalVotes": 1379282, "source": "Klarner SLERS 1967-2022" }
  ],
  "Delaware": [
    { "year": 2024, "type": "House", "freq": 2, "demSeats": 27, "repSeats": 14, "othSeats": 0, "totalSeats": 41, "demSeatsWon": 27, "repSeatsWon": 14, "othSeatsWon": 0, "seatsUp": 41, "demPct": 54.4, "repPct": 45.6, "othPct": 0, "demVotes": 246413, "repVotes": 206761, "othVotes": 0, "totalVotes": 453174, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2024, "type": "Senate", "freq": 2, "demSeats": 15, "repSeats": 6, "othSeats": 0, "totalSeats": 21, "demSeatsWon": 7, "repSeatsWon": 3, "othSeatsWon": 0, "seatsUp": 10, "demPct": 62.3, "repPct": 37.1, "othPct": 0.6, "demVotes": 115338, "repVotes": 68738, "othVotes": 1080, "totalVotes": 185156, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2022, "type": "House", "freq": 2, "demSeats": 26, "repSeats": 15, "othSeats": 0, "totalSeats": 41, "demSeatsWon": 26, "repSeatsWon": 15, "othSeatsWon": 0, "seatsUp": 41, "demPct": 49, "repPct": 50.4, "othPct": 0.6, "demVotes": 141731, "repVotes": 145808, "othVotes": 1723, "totalVotes": 289262, "source": "Klarner SLERS 1967-2022" },
    { "year": 2022, "type": "Senate", "freq": 2, "demSeats": 15, "repSeats": 6, "othSeats": 0, "totalSeats": 21, "demSeatsWon": 15, "repSeatsWon": 6, "othSeatsWon": 0, "seatsUp": 21, "demPct": 51.9, "repPct": 47.6, "othPct": 0.5, "demVotes": 144368, "repVotes": 132293, "othVotes": 1527, "totalVotes": 278188, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "House", "freq": 2, "demSeats": 26, "repSeats": 15, "othSeats": 0, "totalSeats": 41, "demSeatsWon": 26, "repSeatsWon": 15, "othSeatsWon": 0, "seatsUp": 41, "demPct": 57.9, "repPct": 42.1, "othPct": 0, "demVotes": 247294, "repVotes": 179698, "othVotes": 0, "totalVotes": 426992, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "Senate", "freq": 2, "demSeats": 14, "repSeats": 7, "othSeats": 0, "totalSeats": 21, "demSeatsWon": 8, "repSeatsWon": 3, "othSeatsWon": 0, "seatsUp": 11, "demPct": 55.4, "repPct": 44.6, "othPct": 0, "demVotes": 130663, "repVotes": 105142, "othVotes": 0, "totalVotes": 235805, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "House", "freq": 2, "demSeats": 26, "repSeats": 15, "othSeats": 0, "totalSeats": 41, "demSeatsWon": 26, "repSeatsWon": 15, "othSeatsWon": 0, "seatsUp": 41, "demPct": 59.1, "repPct": 40.2, "othPct": 0.7, "demVotes": 199716, "repVotes": 135694, "othVotes": 2235, "totalVotes": 337645, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "Senate", "freq": 2, "demSeats": 12, "repSeats": 9, "othSeats": 0, "totalSeats": 21, "demSeatsWon": 6, "repSeatsWon": 4, "othSeatsWon": 0, "seatsUp": 10, "demPct": 57.9, "repPct": 42.1, "othPct": 0, "demVotes": 94396, "repVotes": 68613, "othVotes": 0, "totalVotes": 163009, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "House", "freq": 2, "demSeats": 25, "repSeats": 16, "othSeats": 0, "totalSeats": 41, "demSeatsWon": 25, "repSeatsWon": 16, "othSeatsWon": 0, "seatsUp": 41, "demPct": 59.6, "repPct": 39.5, "othPct": 0.8, "demVotes": 226083, "repVotes": 149871, "othVotes": 3184, "totalVotes": 379138, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "Senate", "freq": 2, "demSeats": 11, "repSeats": 10, "othSeats": 0, "totalSeats": 21, "demSeatsWon": 6, "repSeatsWon": 5, "othSeatsWon": 0, "seatsUp": 11, "demPct": 52.4, "repPct": 47.6, "othPct": 0, "demVotes": 106963, "repVotes": 97082, "othVotes": 0, "totalVotes": 204045, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "House", "freq": 2, "demSeats": 25, "repSeats": 16, "othSeats": 0, "totalSeats": 41, "demSeatsWon": 25, "repSeatsWon": 16, "othSeatsWon": 0, "seatsUp": 41, "demPct": 55.4, "repPct": 43.6, "othPct": 0.9, "demVotes": 116349, "repVotes": 91575, "othVotes": 1977, "totalVotes": 209901, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "Senate", "freq": 2, "demSeats": 12, "repSeats": 9, "othSeats": 0, "totalSeats": 21, "demSeatsWon": 5, "repSeatsWon": 5, "othSeatsWon": 0, "seatsUp": 10, "demPct": 49.4, "repPct": 48.5, "othPct": 2, "demVotes": 51675, "repVotes": 50711, "othVotes": 2135, "totalVotes": 104521, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "House", "freq": 2, "demSeats": 27, "repSeats": 14, "othSeats": 0, "totalSeats": 41, "demSeatsWon": 27, "repSeatsWon": 14, "othSeatsWon": 0, "seatsUp": 41, "demPct": 62.4, "repPct": 36.9, "othPct": 0.7, "demVotes": 220822, "repVotes": 130711, "othVotes": 2497, "totalVotes": 354030, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "Senate", "freq": 2, "demSeats": 13, "repSeats": 8, "othSeats": 0, "totalSeats": 21, "demSeatsWon": 13, "repSeatsWon": 8, "othSeatsWon": 0, "seatsUp": 21, "demPct": 62.8, "repPct": 35.5, "othPct": 1.7, "demVotes": 225241, "repVotes": 127505, "othVotes": 6104, "totalVotes": 358850, "source": "Klarner SLERS 1967-2022" }
  ],
  "Florida": [
    { "year": 2024, "type": "House", "freq": 2, "demSeats": 35, "repSeats": 85, "othSeats": 0, "totalSeats": 120, "demSeatsWon": 35, "repSeatsWon": 85, "othSeatsWon": 0, "seatsUp": 120, "demPct": 40.5, "repPct": 59, "othPct": 0.5, "demVotes": 3817390, "repVotes": 5554905, "othVotes": 42650, "totalVotes": 9414945, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2024, "type": "Senate", "freq": 2, "demSeats": 12, "repSeats": 28, "othSeats": 0, "totalSeats": 40, "demSeatsWon": 6, "repSeatsWon": 14, "othSeatsWon": 0, "seatsUp": 20, "demPct": 40.8, "repPct": 58.8, "othPct": 0.4, "demVotes": 1998162, "repVotes": 2877697, "othVotes": 20590, "totalVotes": 4896449, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2022, "type": "House", "freq": 2, "demSeats": 35, "repSeats": 85, "othSeats": 0, "totalSeats": 120, "demSeatsWon": 35, "repSeatsWon": 85, "othSeatsWon": 0, "seatsUp": 120, "demPct": 40.5, "repPct": 58.3, "othPct": 1.3, "demVotes": 1924913, "repVotes": 2770420, "othVotes": 59462, "totalVotes": 4754795, "note": "45 contest(s) missing votes in source", "source": "Klarner SLERS 1967-2022" },
    { "year": 2022, "type": "Senate", "freq": 2, "demSeats": 12, "repSeats": 28, "othSeats": 0, "totalSeats": 40, "demSeatsWon": 12, "repSeatsWon": 28, "othSeatsWon": 0, "seatsUp": 40, "demPct": 38.5, "repPct": 60.1, "othPct": 1.4, "demVotes": 1813976, "repVotes": 2827455, "othVotes": 64119, "totalVotes": 4705550, "note": "15 contest(s) missing votes in source", "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "House", "freq": 2, "demSeats": 42, "repSeats": 78, "othSeats": 0, "totalSeats": 120, "demSeatsWon": 42, "repSeatsWon": 78, "othSeatsWon": 0, "seatsUp": 120, "demPct": 42.7, "repPct": 57.1, "othPct": 0.2, "demVotes": 3796251, "repVotes": 5075575, "othVotes": 18959, "totalVotes": 8890785, "note": "24 contest(s) missing votes in source", "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "Senate", "freq": 2, "demSeats": 16, "repSeats": 24, "othSeats": 0, "totalSeats": 40, "demSeatsWon": 9, "repSeatsWon": 12, "othSeatsWon": 0, "seatsUp": 21, "demPct": 49.1, "repPct": 49.5, "othPct": 1.5, "demVotes": 2642318, "repVotes": 2663076, "othVotes": 79463, "totalVotes": 5384857, "note": "1 contest(s) missing votes in source", "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "House", "freq": 2, "demSeats": 47, "repSeats": 73, "othSeats": 0, "totalSeats": 120, "demSeatsWon": 47, "repSeatsWon": 73, "othSeatsWon": 0, "seatsUp": 120, "demPct": 42.3, "repPct": 56.3, "othPct": 1.3, "demVotes": 2494934, "repVotes": 3317691, "othVotes": 78665, "totalVotes": 5891290, "note": "35 contest(s) missing votes in source", "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "Senate", "freq": 2, "demSeats": 17, "repSeats": 23, "othSeats": 0, "totalSeats": 40, "demSeatsWon": 7, "repSeatsWon": 15, "othSeatsWon": 0, "seatsUp": 22, "demPct": 45.9, "repPct": 54.1, "othPct": 0, "demVotes": 1731686, "repVotes": 2044404, "othVotes": 0, "totalVotes": 3776090, "note": "3 contest(s) missing votes in source", "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "House", "freq": 2, "demSeats": 41, "repSeats": 79, "othSeats": 0, "totalSeats": 120, "demSeatsWon": 41, "repSeatsWon": 79, "othSeatsWon": 0, "seatsUp": 120, "demPct": 39.8, "repPct": 57.1, "othPct": 3.1, "demVotes": 2226861, "repVotes": 3195961, "othVotes": 175595, "totalVotes": 5598417, "note": "42 contest(s) missing votes in source", "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "Senate", "freq": 2, "demSeats": 15, "repSeats": 25, "othSeats": 0, "totalSeats": 40, "demSeatsWon": 15, "repSeatsWon": 25, "othSeatsWon": 0, "seatsUp": 40, "demPct": 40, "repPct": 56.9, "othPct": 3.1, "demVotes": 2106459, "repVotes": 3001015, "othVotes": 163573, "totalVotes": 5271047, "note": "15 contest(s) missing votes in source", "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "House", "freq": 2, "demSeats": 39, "repSeats": 81, "othSeats": 0, "totalSeats": 120, "demSeatsWon": 39, "repSeatsWon": 81, "othSeatsWon": 0, "seatsUp": 120, "demPct": 38.3, "repPct": 58.2, "othPct": 3.5, "demVotes": 1280969, "repVotes": 1947485, "othVotes": 117544, "totalVotes": 3345998, "note": "46 contest(s) missing votes in source", "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "Senate", "freq": 2, "demSeats": 14, "repSeats": 26, "othSeats": 0, "totalSeats": 40, "demSeatsWon": 4, "repSeatsWon": 16, "othSeatsWon": 0, "seatsUp": 20, "demPct": 37, "repPct": 54.7, "othPct": 8.2, "demVotes": 521876, "repVotes": 771456, "othVotes": 116236, "totalVotes": 1409568, "note": "10 contest(s) missing votes in source", "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "House", "freq": 2, "demSeats": 44, "repSeats": 76, "othSeats": 0, "totalSeats": 120, "demSeatsWon": 44, "repSeatsWon": 76, "othSeatsWon": 0, "seatsUp": 120, "demPct": 39.9, "repPct": 54.2, "othPct": 5.9, "demVotes": 1886911, "repVotes": 2560166, "othVotes": 279241, "totalVotes": 4726318, "note": "45 contest(s) missing votes in source", "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "Senate", "freq": 2, "demSeats": 14, "repSeats": 26, "othSeats": 0, "totalSeats": 40, "demSeatsWon": 14, "repSeatsWon": 26, "othSeatsWon": 0, "seatsUp": 40, "demPct": 45.8, "repPct": 52.1, "othPct": 2, "demVotes": 2729838, "repVotes": 3104450, "othVotes": 119881, "totalVotes": 5954169, "note": "10 contest(s) missing votes in source", "source": "Klarner SLERS 1967-2022" }
  ],
  "Georgia": [
    { "year": 2024, "type": "House", "freq": 2, "demSeats": 80, "repSeats": 100, "othSeats": 0, "totalSeats": 180, "demSeatsWon": 80, "repSeatsWon": 100, "othSeatsWon": 0, "seatsUp": 180, "demPct": 45, "repPct": 55, "othPct": 0, "demVotes": 2154876, "repVotes": 2633691, "othVotes": 40, "totalVotes": 4788607, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2024, "type": "Senate", "freq": 2, "demSeats": 23, "repSeats": 33, "othSeats": 0, "totalSeats": 56, "demSeatsWon": 23, "repSeatsWon": 33, "othSeatsWon": 0, "seatsUp": 56, "demPct": 44.3, "repPct": 55.7, "othPct": 0, "demVotes": 2076921, "repVotes": 2608023, "othVotes": 0, "totalVotes": 4684944, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2022, "type": "House", "freq": 2, "demSeats": 79, "repSeats": 101, "othSeats": 0, "totalSeats": 180, "demSeatsWon": 79, "repSeatsWon": 101, "othSeatsWon": 0, "seatsUp": 180, "demPct": 44.8, "repPct": 55.2, "othPct": 0, "demVotes": 1619542, "repVotes": 1999536, "othVotes": 0, "totalVotes": 3619078, "source": "Klarner SLERS 1967-2022" },
    { "year": 2022, "type": "Senate", "freq": 2, "demSeats": 23, "repSeats": 33, "othSeats": 0, "totalSeats": 56, "demSeatsWon": 23, "repSeatsWon": 33, "othSeatsWon": 0, "seatsUp": 56, "demPct": 44.7, "repPct": 55.3, "othPct": 0, "demVotes": 1606415, "repVotes": 1985311, "othVotes": 0, "totalVotes": 3591726, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "House", "freq": 2, "demSeats": 77, "repSeats": 103, "othSeats": 0, "totalSeats": 180, "demSeatsWon": 77, "repSeatsWon": 103, "othSeatsWon": 0, "seatsUp": 180, "demPct": 48.3, "repPct": 51.7, "othPct": 0, "demVotes": 2202542, "repVotes": 2354424, "othVotes": 0, "totalVotes": 4556966, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "Senate", "freq": 2, "demSeats": 22, "repSeats": 34, "othSeats": 0, "totalSeats": 56, "demSeatsWon": 22, "repSeatsWon": 34, "othSeatsWon": 0, "seatsUp": 56, "demPct": 45.5, "repPct": 54.5, "othPct": 0, "demVotes": 2018895, "repVotes": 2419281, "othVotes": 0, "totalVotes": 4438176, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "House", "freq": 2, "demSeats": 75, "repSeats": 105, "othSeats": 0, "totalSeats": 180, "demSeatsWon": 75, "repSeatsWon": 105, "othSeatsWon": 0, "seatsUp": 180, "demPct": 45.5, "repPct": 54.4, "othPct": 0.1, "demVotes": 1582161, "repVotes": 1893492, "othVotes": 4595, "totalVotes": 3480248, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "Senate", "freq": 2, "demSeats": 21, "repSeats": 35, "othSeats": 0, "totalSeats": 56, "demSeatsWon": 21, "repSeatsWon": 35, "othSeatsWon": 0, "seatsUp": 56, "demPct": 45.6, "repPct": 54.4, "othPct": 0, "demVotes": 1603472, "repVotes": 1914110, "othVotes": 0, "totalVotes": 3517582, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "House", "freq": 2, "demSeats": 62, "repSeats": 118, "othSeats": 0, "totalSeats": 180, "demSeatsWon": 62, "repSeatsWon": 118, "othSeatsWon": 0, "seatsUp": 180, "demPct": 35.6, "repPct": 64.2, "othPct": 0.2, "demVotes": 1239831, "repVotes": 2239064, "othVotes": 7726, "totalVotes": 3486621, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "Senate", "freq": 2, "demSeats": 18, "repSeats": 38, "othSeats": 0, "totalSeats": 56, "demSeatsWon": 18, "repSeatsWon": 38, "othSeatsWon": 0, "seatsUp": 56, "demPct": 35.9, "repPct": 64.1, "othPct": 0, "demVotes": 1260395, "repVotes": 2247579, "othVotes": 0, "totalVotes": 3507974, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "House", "freq": 2, "demSeats": 60, "repSeats": 119, "othSeats": 1, "totalSeats": 180, "demSeatsWon": 60, "repSeatsWon": 119, "othSeatsWon": 1, "seatsUp": 180, "demPct": 35.6, "repPct": 63.8, "othPct": 0.5, "demVotes": 773123, "repVotes": 1384033, "othVotes": 11875, "totalVotes": 2169031, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "Senate", "freq": 2, "demSeats": 18, "repSeats": 38, "othSeats": 0, "totalSeats": 56, "demSeatsWon": 18, "repSeatsWon": 38, "othSeatsWon": 0, "seatsUp": 56, "demPct": 37.8, "repPct": 62.2, "othPct": 0, "demVotes": 833090, "repVotes": 1371263, "othVotes": 0, "totalVotes": 2204353, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "House", "freq": 2, "demSeats": 60, "repSeats": 119, "othSeats": 1, "totalSeats": 180, "demSeatsWon": 60, "repSeatsWon": 119, "othSeatsWon": 1, "seatsUp": 180, "demPct": 37, "repPct": 62.7, "othPct": 0.3, "demVotes": 1190700, "repVotes": 2021359, "othVotes": 9973, "totalVotes": 3222032, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "Senate", "freq": 2, "demSeats": 18, "repSeats": 38, "othSeats": 0, "totalSeats": 56, "demSeatsWon": 18, "repSeatsWon": 38, "othSeatsWon": 0, "seatsUp": 56, "demPct": 38, "repPct": 62, "othPct": 0, "demVotes": 1202638, "repVotes": 1965535, "othVotes": 0, "totalVotes": 3168173, "source": "Klarner SLERS 1967-2022" }
  ],
  "Hawaii": [
    { "year": 2024, "type": "House", "freq": 2, "demSeats": 42, "repSeats": 9, "othSeats": 0, "totalSeats": 51, "demSeatsWon": 42, "repSeatsWon": 9, "othSeatsWon": 0, "seatsUp": 51, "demPct": 63.1, "repPct": 35.8, "othPct": 1, "demVotes": 210784, "repVotes": 119556, "othVotes": 3461, "totalVotes": 333801, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2024, "type": "Senate", "freq": 2, "demSeats": 22, "repSeats": 3, "othSeats": 0, "totalSeats": 25, "demSeatsWon": 10, "repSeatsWon": 2, "othSeatsWon": 0, "seatsUp": 12, "demPct": 64.3, "repPct": 35.7, "othPct": 0, "demVotes": 98701, "repVotes": 54832, "othVotes": 0, "totalVotes": 153533, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2022, "type": "House", "freq": 2, "demSeats": 45, "repSeats": 6, "othSeats": 0, "totalSeats": 51, "demSeatsWon": 45, "repSeatsWon": 6, "othSeatsWon": 0, "seatsUp": 51, "demPct": 65.2, "repPct": 33.1, "othPct": 1.7, "demVotes": 208416, "repVotes": 105732, "othVotes": 5582, "totalVotes": 319730, "note": "9 contest(s) missing votes in source", "source": "Klarner SLERS 1967-2022" },
    { "year": 2022, "type": "Senate", "freq": 2, "demSeats": 23, "repSeats": 2, "othSeats": 0, "totalSeats": 25, "demSeatsWon": 23, "repSeatsWon": 2, "othSeatsWon": 0, "seatsUp": 25, "demPct": 68.1, "repPct": 30.7, "othPct": 1.2, "demVotes": 232112, "repVotes": 104598, "othVotes": 4157, "totalVotes": 340867, "note": "4 contest(s) missing votes in source", "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "House", "freq": 2, "demSeats": 47, "repSeats": 4, "othSeats": 0, "totalSeats": 51, "demSeatsWon": 47, "repSeatsWon": 4, "othSeatsWon": 0, "seatsUp": 51, "demPct": 65.9, "repPct": 29, "othPct": 5.1, "demVotes": 240042, "repVotes": 105475, "othVotes": 18712, "totalVotes": 364229, "note": "17 contest(s) missing votes in source", "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "Senate", "freq": 2, "demSeats": 24, "repSeats": 1, "othSeats": 0, "totalSeats": 25, "demSeatsWon": 13, "repSeatsWon": 1, "othSeatsWon": 0, "seatsUp": 14, "demPct": 62.6, "repPct": 31.3, "othPct": 6, "demVotes": 112858, "repVotes": 56447, "othVotes": 10866, "totalVotes": 180171, "note": "6 contest(s) missing votes in source", "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "House", "freq": 2, "demSeats": 46, "repSeats": 5, "othSeats": 0, "totalSeats": 51, "demSeatsWon": 46, "repSeatsWon": 5, "othSeatsWon": 0, "seatsUp": 51, "demPct": 60.3, "repPct": 34.9, "othPct": 4.8, "demVotes": 85915, "repVotes": 49776, "othVotes": 6802, "totalVotes": 142493, "note": "32 contest(s) missing votes in source", "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "Senate", "freq": 2, "demSeats": 24, "repSeats": 1, "othSeats": 0, "totalSeats": 25, "demSeatsWon": 12, "repSeatsWon": 1, "othSeatsWon": 0, "seatsUp": 13, "demPct": 69.2, "repPct": 22.4, "othPct": 8.4, "demVotes": 73125, "repVotes": 23618, "othVotes": 8902, "totalVotes": 105645, "note": "5 contest(s) missing votes in source", "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "House", "freq": 2, "demSeats": 45, "repSeats": 6, "othSeats": 0, "totalSeats": 51, "demSeatsWon": 45, "repSeatsWon": 6, "othSeatsWon": 0, "seatsUp": 51, "demPct": 64.4, "repPct": 31.2, "othPct": 4.5, "demVotes": 150146, "repVotes": 72649, "othVotes": 10412, "totalVotes": 233207, "note": "21 contest(s) missing votes in source", "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "Senate", "freq": 2, "demSeats": 25, "repSeats": 0, "othSeats": 0, "totalSeats": 25, "demSeatsWon": 14, "repSeatsWon": 0, "othSeatsWon": 0, "seatsUp": 14, "demPct": 73.5, "repPct": 20.6, "othPct": 5.8, "demVotes": 110506, "repVotes": 31025, "othVotes": 8727, "totalVotes": 150258, "note": "5 contest(s) missing votes in source", "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "House", "freq": 2, "demSeats": 43, "repSeats": 8, "othSeats": 0, "totalSeats": 51, "demSeatsWon": 43, "repSeatsWon": 8, "othSeatsWon": 0, "seatsUp": 51, "demPct": 61.4, "repPct": 35.3, "othPct": 3.3, "demVotes": 171706, "repVotes": 98682, "othVotes": 9138, "totalVotes": 279526, "note": "11 contest(s) missing votes in source", "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "Senate", "freq": 2, "demSeats": 24, "repSeats": 1, "othSeats": 0, "totalSeats": 25, "demSeatsWon": 13, "repSeatsWon": 0, "othSeatsWon": 0, "seatsUp": 13, "demPct": 69.5, "repPct": 22.5, "othPct": 7.9, "demVotes": 96613, "repVotes": 31311, "othVotes": 11004, "totalVotes": 138928, "note": "2 contest(s) missing votes in source", "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "House", "freq": 2, "demSeats": 44, "repSeats": 7, "othSeats": 0, "totalSeats": 51, "demSeatsWon": 44, "repSeatsWon": 7, "othSeatsWon": 0, "seatsUp": 51, "demPct": 66.4, "repPct": 32, "othPct": 1.6, "demVotes": 168859, "repVotes": 81468, "othVotes": 4003, "totalVotes": 254330, "note": "19 contest(s) missing votes in source", "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "Senate", "freq": 2, "demSeats": 24, "repSeats": 1, "othSeats": 0, "totalSeats": 25, "demSeatsWon": 24, "repSeatsWon": 1, "othSeatsWon": 0, "seatsUp": 25, "demPct": 69.2, "repPct": 29, "othPct": 1.8, "demVotes": 184776, "repVotes": 77329, "othVotes": 4934, "totalVotes": 267039, "note": "9 contest(s) missing votes in source", "source": "Klarner SLERS 1967-2022" }
  ],
  "Idaho": [
    { "year": 2024, "type": "House", "freq": 2, "demSeats": 9, "repSeats": 61, "othSeats": 0, "totalSeats": 70, "demSeatsWon": 9, "repSeatsWon": 61, "othSeatsWon": 0, "seatsUp": 70, "demPct": 27.9, "repPct": 71.4, "othPct": 0.7, "demVotes": 456398, "repVotes": 1170543, "othVotes": 11383, "totalVotes": 1638324, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2024, "type": "Senate", "freq": 2, "demSeats": 6, "repSeats": 29, "othSeats": 0, "totalSeats": 35, "demSeatsWon": 6, "repSeatsWon": 29, "othSeatsWon": 0, "seatsUp": 35, "demPct": 27.3, "repPct": 70.1, "othPct": 2.6, "demVotes": 226229, "repVotes": 581630, "othVotes": 21789, "totalVotes": 829648, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2022, "type": "House", "freq": 2, "demSeats": 11, "repSeats": 59, "othSeats": 0, "totalSeats": 70, "demSeatsWon": 11, "repSeatsWon": 59, "othSeatsWon": 0, "seatsUp": 70, "demPct": 22.5, "repPct": 76.3, "othPct": 1.2, "demVotes": 239011, "repVotes": 810444, "othVotes": 12670, "totalVotes": 1062125, "source": "Klarner SLERS 1967-2022" },
    { "year": 2022, "type": "Senate", "freq": 2, "demSeats": 7, "repSeats": 28, "othSeats": 0, "totalSeats": 35, "demSeatsWon": 7, "repSeatsWon": 28, "othSeatsWon": 0, "seatsUp": 35, "demPct": 20, "repPct": 77.2, "othPct": 2.8, "demVotes": 103634, "repVotes": 400702, "othVotes": 14542, "totalVotes": 518878, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "House", "freq": 2, "demSeats": 12, "repSeats": 58, "othSeats": 0, "totalSeats": 70, "demSeatsWon": 12, "repSeatsWon": 58, "othSeatsWon": 0, "seatsUp": 70, "demPct": 24.9, "repPct": 72.3, "othPct": 2.8, "demVotes": 387433, "repVotes": 1125524, "othVotes": 44378, "totalVotes": 1557335, "source": "Klarner SLERS 1967-2022; HD2 from Wikipedia district tables and OpenElections precinct returns" },
    { "year": 2020, "type": "Senate", "freq": 2, "demSeats": 7, "repSeats": 28, "othSeats": 0, "totalSeats": 35, "demSeatsWon": 7, "repSeatsWon": 28, "othSeatsWon": 0, "seatsUp": 35, "demPct": 22.3, "repPct": 74, "othPct": 3.7, "demVotes": 174254, "repVotes": 578044, "othVotes": 28533, "totalVotes": 780831, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "House", "freq": 2, "demSeats": 14, "repSeats": 56, "othSeats": 0, "totalSeats": 70, "demSeatsWon": 14, "repSeatsWon": 56, "othSeatsWon": 0, "seatsUp": 70, "demPct": 29.7, "repPct": 69.2, "othPct": 1.1, "demVotes": 323757, "repVotes": 754968, "othVotes": 11583, "totalVotes": 1090308, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "Senate", "freq": 2, "demSeats": 7, "repSeats": 28, "othSeats": 0, "totalSeats": 35, "demSeatsWon": 7, "repSeatsWon": 28, "othSeatsWon": 0, "seatsUp": 35, "demPct": 30.6, "repPct": 68.2, "othPct": 1.3, "demVotes": 169426, "repVotes": 377542, "othVotes": 6962, "totalVotes": 553930, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "House", "freq": 2, "demSeats": 11, "repSeats": 59, "othSeats": 0, "totalSeats": 70, "demSeatsWon": 11, "repSeatsWon": 59, "othSeatsWon": 0, "seatsUp": 70, "demPct": 29, "repPct": 69.8, "othPct": 1.1, "demVotes": 365543, "repVotes": 879549, "othVotes": 14129, "totalVotes": 1259221, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "Senate", "freq": 2, "demSeats": 6, "repSeats": 29, "othSeats": 0, "totalSeats": 35, "demSeatsWon": 6, "repSeatsWon": 29, "othSeatsWon": 0, "seatsUp": 35, "demPct": 27.4, "repPct": 71.1, "othPct": 1.5, "demVotes": 171847, "repVotes": 446570, "othVotes": 9608, "totalVotes": 628025, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "House", "freq": 2, "demSeats": 14, "repSeats": 56, "othSeats": 0, "totalSeats": 70, "demSeatsWon": 14, "repSeatsWon": 56, "othSeatsWon": 0, "seatsUp": 70, "demPct": 29.7, "repPct": 68.5, "othPct": 1.7, "demVotes": 238887, "repVotes": 550406, "othVotes": 13880, "totalVotes": 803173, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "Senate", "freq": 2, "demSeats": 7, "repSeats": 28, "othSeats": 0, "totalSeats": 35, "demSeatsWon": 7, "repSeatsWon": 28, "othSeatsWon": 0, "seatsUp": 35, "demPct": 25.2, "repPct": 71.9, "othPct": 2.9, "demVotes": 100299, "repVotes": 285830, "othVotes": 11620, "totalVotes": 397749, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "House", "freq": 2, "demSeats": 13, "repSeats": 57, "othSeats": 0, "totalSeats": 70, "demSeatsWon": 13, "repSeatsWon": 57, "othSeatsWon": 0, "seatsUp": 70, "demPct": 32.3, "repPct": 66.1, "othPct": 1.6, "demVotes": 390439, "repVotes": 800539, "othVotes": 19365, "totalVotes": 1210343, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "Senate", "freq": 2, "demSeats": 7, "repSeats": 28, "othSeats": 0, "totalSeats": 35, "demSeatsWon": 7, "repSeatsWon": 28, "othSeatsWon": 0, "seatsUp": 35, "demPct": 30.4, "repPct": 66.2, "othPct": 3.5, "demVotes": 184095, "repVotes": 401065, "othVotes": 21029, "totalVotes": 606189, "source": "Klarner SLERS 1967-2022" }
  ],
  "Illinois": [
    { "year": 2024, "type": "House", "freq": 2, "demSeats": 78, "repSeats": 40, "othSeats": 0, "totalSeats": 118, "demSeatsWon": 78, "repSeatsWon": 40, "othSeatsWon": 0, "seatsUp": 118, "demPct": 54.7, "repPct": 44.7, "othPct": 0.6, "demVotes": 2731940, "repVotes": 2234844, "othVotes": 29425, "totalVotes": 4996209, "source": "MEDSL State Precinct-Level Returns 2024; HD86 and HD98 parties from RDH 2024 precinct results" },
    { "year": 2024, "type": "Senate", "freq": 2, "demSeats": 40, "repSeats": 19, "othSeats": 0, "totalSeats": 59, "demSeatsWon": 20, "repSeatsWon": 4, "othSeatsWon": 0, "seatsUp": 24, "demPct": 58, "repPct": 41.9, "othPct": 0, "demVotes": 1124829, "repVotes": 813476, "othVotes": 890, "totalVotes": 1939195, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2022, "type": "House", "freq": 2, "demSeats": 78, "repSeats": 40, "othSeats": 0, "totalSeats": 118, "demSeatsWon": 78, "repSeatsWon": 40, "othSeatsWon": 0, "seatsUp": 118, "demPct": 49.1, "repPct": 50.9, "othPct": 0, "demVotes": 1872947, "repVotes": 1943438, "othVotes": 0, "totalVotes": 3816385, "source": "Klarner SLERS 1967-2022" },
    { "year": 2022, "type": "Senate", "freq": 2, "demSeats": 40, "repSeats": 19, "othSeats": 0, "totalSeats": 59, "demSeatsWon": 40, "repSeatsWon": 19, "othSeatsWon": 0, "seatsUp": 59, "demPct": 52.5, "repPct": 47.5, "othPct": 0, "demVotes": 1910421, "repVotes": 1729938, "othVotes": 0, "totalVotes": 3640359, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "House", "freq": 2, "demSeats": 73, "repSeats": 45, "othSeats": 0, "totalSeats": 118, "demSeatsWon": 73, "repSeatsWon": 45, "othSeatsWon": 0, "seatsUp": 118, "demPct": 58.6, "repPct": 39.2, "othPct": 2.2, "demVotes": 3157943, "repVotes": 2113389, "othVotes": 119000, "totalVotes": 5390332, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "Senate", "freq": 2, "demSeats": 41, "repSeats": 18, "othSeats": 0, "totalSeats": 59, "demSeatsWon": 19, "repSeatsWon": 3, "othSeatsWon": 0, "seatsUp": 22, "demPct": 66.4, "repPct": 33, "othPct": 0.6, "demVotes": 1261848, "repVotes": 627734, "othVotes": 11916, "totalVotes": 1901498, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "House", "freq": 2, "demSeats": 74, "repSeats": 44, "othSeats": 0, "totalSeats": 118, "demSeatsWon": 74, "repSeatsWon": 44, "othSeatsWon": 0, "seatsUp": 118, "demPct": 59.6, "repPct": 40.4, "othPct": 0, "demVotes": 2503372, "repVotes": 1693846, "othVotes": 0, "totalVotes": 4197218, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "Senate", "freq": 2, "demSeats": 40, "repSeats": 19, "othSeats": 0, "totalSeats": 59, "demSeatsWon": 24, "repSeatsWon": 15, "othSeatsWon": 0, "seatsUp": 39, "demPct": 57.5, "repPct": 41.4, "othPct": 1.2, "demVotes": 1613380, "repVotes": 1162385, "othVotes": 32549, "totalVotes": 2808314, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "House", "freq": 2, "demSeats": 67, "repSeats": 51, "othSeats": 0, "totalSeats": 118, "demSeatsWon": 67, "repSeatsWon": 51, "othSeatsWon": 0, "seatsUp": 118, "demPct": 53.9, "repPct": 46, "othPct": 0.2, "demVotes": 2604236, "repVotes": 2222482, "othVotes": 7259, "totalVotes": 4833977, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "Senate", "freq": 2, "demSeats": 37, "repSeats": 22, "othSeats": 0, "totalSeats": 59, "demSeatsWon": 26, "repSeatsWon": 14, "othSeatsWon": 0, "seatsUp": 40, "demPct": 59.5, "repPct": 40.5, "othPct": 0, "demVotes": 1906007, "repVotes": 1299861, "othVotes": 0, "totalVotes": 3205868, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "House", "freq": 2, "demSeats": 71, "repSeats": 47, "othSeats": 0, "totalSeats": 118, "demSeatsWon": 71, "repSeatsWon": 47, "othSeatsWon": 0, "seatsUp": 118, "demPct": 50.4, "repPct": 49.3, "othPct": 0.2, "demVotes": 1603122, "repVotes": 1566984, "othVotes": 7565, "totalVotes": 3177671, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "Senate", "freq": 2, "demSeats": 39, "repSeats": 20, "othSeats": 0, "totalSeats": 59, "demSeatsWon": 11, "repSeatsWon": 8, "othSeatsWon": 0, "seatsUp": 19, "demPct": 45.6, "repPct": 54.4, "othPct": 0, "demVotes": 476373, "repVotes": 569414, "othVotes": 0, "totalVotes": 1045787, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "House", "freq": 2, "demSeats": 71, "repSeats": 47, "othSeats": 0, "totalSeats": 118, "demSeatsWon": 71, "repSeatsWon": 47, "othSeatsWon": 0, "seatsUp": 118, "demPct": 51.9, "repPct": 47.3, "othPct": 0.7, "demVotes": 2318649, "repVotes": 2112952, "othVotes": 33399, "totalVotes": 4465000, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "Senate", "freq": 2, "demSeats": 40, "repSeats": 19, "othSeats": 0, "totalSeats": 59, "demSeatsWon": 40, "repSeatsWon": 19, "othSeatsWon": 0, "seatsUp": 59, "demPct": 54.2, "repPct": 45.8, "othPct": 0, "demVotes": 2476279, "repVotes": 2096219, "othVotes": 0, "totalVotes": 4572498, "source": "Klarner SLERS 1967-2022" }
  ],
  "Indiana": [
    { "year": 2024, "type": "House", "freq": 2, "demSeats": 30, "repSeats": 70, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 30, "repSeatsWon": 70, "othSeatsWon": 0, "seatsUp": 100, "demPct": 35.9, "repPct": 63.4, "othPct": 0.7, "demVotes": 988701, "repVotes": 1744124, "othVotes": 18022, "totalVotes": 2750847, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2024, "type": "Senate", "freq": 2, "demSeats": 10, "repSeats": 40, "othSeats": 0, "totalSeats": 50, "demSeatsWon": 7, "repSeatsWon": 18, "othSeatsWon": 0, "seatsUp": 25, "demPct": 34.1, "repPct": 63.4, "othPct": 2.6, "demVotes": 421033, "repVotes": 783609, "othVotes": 31691, "totalVotes": 1236333, "source": "Redistricting Data Hub 2024 precinct results" },
    { "year": 2022, "type": "House", "freq": 2, "demSeats": 30, "repSeats": 70, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 30, "repSeatsWon": 70, "othSeatsWon": 0, "seatsUp": 100, "demPct": 33, "repPct": 66.1, "othPct": 0.8, "demVotes": 554243, "repVotes": 1108854, "othVotes": 14048, "totalVotes": 1677145, "source": "Klarner SLERS 1967-2022" },
    { "year": 2022, "type": "Senate", "freq": 2, "demSeats": 10, "repSeats": 40, "othSeats": 0, "totalSeats": 50, "demSeatsWon": 3, "repSeatsWon": 22, "othSeatsWon": 0, "seatsUp": 25, "demPct": 29.2, "repPct": 70.8, "othPct": 0, "demVotes": 260751, "repVotes": 631551, "othVotes": 0, "totalVotes": 892302, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "House", "freq": 2, "demSeats": 29, "repSeats": 71, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 29, "repSeatsWon": 71, "othSeatsWon": 0, "seatsUp": 100, "demPct": 39.8, "repPct": 59.8, "othPct": 0.4, "demVotes": 1121303, "repVotes": 1682843, "othVotes": 11396, "totalVotes": 2815542, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "Senate", "freq": 2, "demSeats": 11, "repSeats": 39, "othSeats": 0, "totalSeats": 50, "demSeatsWon": 7, "repSeatsWon": 18, "othSeatsWon": 0, "seatsUp": 25, "demPct": 43.4, "repPct": 56.6, "othPct": 0, "demVotes": 596836, "repVotes": 778292, "othVotes": 0, "totalVotes": 1375128, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "House", "freq": 2, "demSeats": 33, "repSeats": 67, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 33, "repSeatsWon": 67, "othSeatsWon": 0, "seatsUp": 100, "demPct": 44.9, "repPct": 54.8, "othPct": 0.3, "demVotes": 944637, "repVotes": 1153439, "othVotes": 5680, "totalVotes": 2103756, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "Senate", "freq": 2, "demSeats": 10, "repSeats": 40, "othSeats": 0, "totalSeats": 50, "demSeatsWon": 4, "repSeatsWon": 21, "othSeatsWon": 0, "seatsUp": 25, "demPct": 34.4, "repPct": 65.6, "othPct": 0, "demVotes": 369003, "repVotes": 703472, "othVotes": 0, "totalVotes": 1072475, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "House", "freq": 2, "demSeats": 30, "repSeats": 70, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 30, "repSeatsWon": 70, "othSeatsWon": 0, "seatsUp": 100, "demPct": 39.2, "repPct": 59.2, "othPct": 1.6, "demVotes": 985358, "repVotes": 1487258, "othVotes": 41250, "totalVotes": 2513866, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "Senate", "freq": 2, "demSeats": 9, "repSeats": 41, "othSeats": 0, "totalSeats": 50, "demSeatsWon": 6, "repSeatsWon": 19, "othSeatsWon": 0, "seatsUp": 25, "demPct": 40.5, "repPct": 57.6, "othPct": 1.8, "demVotes": 495750, "repVotes": 704883, "othVotes": 22234, "totalVotes": 1222867, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "House", "freq": 2, "demSeats": 29, "repSeats": 71, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 29, "repSeatsWon": 71, "othSeatsWon": 0, "seatsUp": 100, "demPct": 35.8, "repPct": 63, "othPct": 1.1, "demVotes": 432568, "repVotes": 760554, "othVotes": 13578, "totalVotes": 1206700, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "Senate", "freq": 2, "demSeats": 10, "repSeats": 40, "othSeats": 0, "totalSeats": 50, "demSeatsWon": 3, "repSeatsWon": 22, "othSeatsWon": 0, "seatsUp": 25, "demPct": 30.5, "repPct": 68.3, "othPct": 1.2, "demVotes": 196272, "repVotes": 439325, "othVotes": 8010, "totalVotes": 643607, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "House", "freq": 2, "demSeats": 31, "repSeats": 69, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 31, "repSeatsWon": 69, "othSeatsWon": 0, "seatsUp": 100, "demPct": 42.2, "repPct": 56.7, "othPct": 1.1, "demVotes": 999219, "repVotes": 1342237, "othVotes": 25400, "totalVotes": 2366856, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "Senate", "freq": 2, "demSeats": 13, "repSeats": 37, "othSeats": 0, "totalSeats": 50, "demSeatsWon": 7, "repSeatsWon": 18, "othSeatsWon": 0, "seatsUp": 25, "demPct": 42.5, "repPct": 57.1, "othPct": 0.4, "demVotes": 490753, "repVotes": 660631, "othVotes": 4632, "totalVotes": 1156016, "source": "Klarner SLERS 1967-2022" }
  ],
  "Iowa": [
    { "year": 2024, "type": "House", "freq": 2, "demSeats": 33, "repSeats": 67, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 33, "repSeatsWon": 67, "othSeatsWon": 0, "seatsUp": 100, "demPct": 42.3, "repPct": 54.5, "othPct": 3.2, "demVotes": 626834, "repVotes": 808492, "othVotes": 47376, "totalVotes": 1482702, "source": "Wikipedia district tables" },
    { "year": 2024, "type": "Senate", "freq": 2, "demSeats": 15, "repSeats": 35, "othSeats": 0, "totalSeats": 50, "demSeatsWon": 6, "repSeatsWon": 19, "othSeatsWon": 0, "seatsUp": 25, "demPct": 37.2, "repPct": 59.8, "othPct": 3, "demVotes": 289250, "repVotes": 465837, "othVotes": 23347, "totalVotes": 778434, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2022, "type": "House", "freq": 2, "demSeats": 36, "repSeats": 64, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 36, "repSeatsWon": 64, "othSeatsWon": 0, "seatsUp": 100, "demPct": 40.3, "repPct": 57.2, "othPct": 2.5, "demVotes": 443603, "repVotes": 629413, "othVotes": 27059, "totalVotes": 1100075, "source": "Klarner SLERS 1967-2022" },
    { "year": 2022, "type": "Senate", "freq": 2, "demSeats": 16, "repSeats": 34, "othSeats": 0, "totalSeats": 50, "demSeatsWon": 12, "repSeatsWon": 22, "othSeatsWon": 0, "seatsUp": 34, "demPct": 44.1, "repPct": 54.4, "othPct": 1.4, "demVotes": 340605, "repVotes": 419989, "othVotes": 10987, "totalVotes": 771581, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "House", "freq": 2, "demSeats": 41, "repSeats": 59, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 41, "repSeatsWon": 59, "othSeatsWon": 0, "seatsUp": 100, "demPct": 47.7, "repPct": 51.6, "othPct": 0.6, "demVotes": 726718, "repVotes": 786409, "othVotes": 9708, "totalVotes": 1522835, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "Senate", "freq": 2, "demSeats": 18, "repSeats": 32, "othSeats": 0, "totalSeats": 50, "demSeatsWon": 6, "repSeatsWon": 19, "othSeatsWon": 0, "seatsUp": 25, "demPct": 41.4, "repPct": 57.9, "othPct": 0.7, "demVotes": 316795, "repVotes": 442907, "othVotes": 5097, "totalVotes": 764799, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "House", "freq": 2, "demSeats": 46, "repSeats": 54, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 46, "repSeatsWon": 54, "othSeatsWon": 0, "seatsUp": 100, "demPct": 53, "repPct": 46, "othPct": 1, "demVotes": 652355, "repVotes": 565787, "othVotes": 11739, "totalVotes": 1229881, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "Senate", "freq": 2, "demSeats": 18, "repSeats": 32, "othSeats": 0, "totalSeats": 50, "demSeatsWon": 12, "repSeatsWon": 13, "othSeatsWon": 0, "seatsUp": 25, "demPct": 54, "repPct": 44.1, "othPct": 1.9, "demVotes": 336486, "repVotes": 274664, "othVotes": 11839, "totalVotes": 622989, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "House", "freq": 2, "demSeats": 41, "repSeats": 59, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 41, "repSeatsWon": 59, "othSeatsWon": 0, "seatsUp": 100, "demPct": 46, "repPct": 52.1, "othPct": 1.9, "demVotes": 641085, "repVotes": 727023, "othVotes": 26650, "totalVotes": 1394758, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "Senate", "freq": 2, "demSeats": 20, "repSeats": 29, "othSeats": 1, "totalSeats": 50, "demSeatsWon": 6, "repSeatsWon": 19, "othSeatsWon": 0, "seatsUp": 25, "demPct": 38.1, "repPct": 58.9, "othPct": 2.9, "demVotes": 274448, "repVotes": 424175, "othVotes": 21035, "totalVotes": 719658, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "House", "freq": 2, "demSeats": 43, "repSeats": 57, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 43, "repSeatsWon": 57, "othSeatsWon": 0, "seatsUp": 100, "demPct": 45.7, "repPct": 52.9, "othPct": 1.4, "demVotes": 447712, "repVotes": 519198, "othVotes": 13833, "totalVotes": 980743, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "Senate", "freq": 2, "demSeats": 26, "repSeats": 24, "othSeats": 0, "totalSeats": 50, "demSeatsWon": 14, "repSeatsWon": 11, "othSeatsWon": 0, "seatsUp": 25, "demPct": 49.1, "repPct": 49.8, "othPct": 1.1, "demVotes": 240738, "repVotes": 244288, "othVotes": 5612, "totalVotes": 490638, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "House", "freq": 2, "demSeats": 47, "repSeats": 53, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 47, "repSeatsWon": 53, "othSeatsWon": 0, "seatsUp": 100, "demPct": 48.2, "repPct": 50.2, "othPct": 1.6, "demVotes": 682390, "repVotes": 710279, "othVotes": 22281, "totalVotes": 1414950, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "Senate", "freq": 2, "demSeats": 26, "repSeats": 24, "othSeats": 0, "totalSeats": 50, "demSeatsWon": 13, "repSeatsWon": 13, "othSeatsWon": 0, "seatsUp": 26, "demPct": 45.4, "repPct": 54.6, "othPct": 0, "demVotes": 341191, "repVotes": 409884, "othVotes": 0, "totalVotes": 751075, "source": "Klarner SLERS 1967-2022" }
  ],
  "Kansas": [
    { "year": 2024, "type": "House", "freq": 2, "demSeats": 37, "repSeats": 88, "othSeats": 0, "totalSeats": 125, "demSeatsWon": 37, "repSeatsWon": 88, "othSeatsWon": 0, "seatsUp": 125, "demPct": 38, "repPct": 61.1, "othPct": 0.9, "demVotes": 455470, "repVotes": 732062, "othVotes": 10502, "totalVotes": 1198034, "note": "40 precinct rows redacted in source 40 precinct rows redacted in source", "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2024, "type": "Senate", "freq": 4, "demSeats": 9, "repSeats": 31, "othSeats": 0, "totalSeats": 40, "demSeatsWon": 9, "repSeatsWon": 31, "othSeatsWon": 0, "seatsUp": 40, "demPct": 38.7, "repPct": 60.4, "othPct": 0.9, "demVotes": 484262, "repVotes": 756324, "othVotes": 10808, "totalVotes": 1251394, "note": "16 precinct rows redacted in source 16 precinct rows redacted in source", "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2022, "type": "House", "freq": 2, "demSeats": 40, "repSeats": 85, "othSeats": 0, "totalSeats": 125, "demSeatsWon": 40, "repSeatsWon": 85, "othSeatsWon": 0, "seatsUp": 125, "demPct": 36.9, "repPct": 62.6, "othPct": 0.4, "demVotes": 334211, "repVotes": 566412, "othVotes": 3878, "totalVotes": 904501, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "House", "freq": 2, "demSeats": 39, "repSeats": 86, "othSeats": 0, "totalSeats": 125, "demSeatsWon": 39, "repSeatsWon": 86, "othSeatsWon": 0, "seatsUp": 125, "demPct": 37.7, "repPct": 61.9, "othPct": 0.4, "demVotes": 479361, "repVotes": 786389, "othVotes": 4685, "totalVotes": 1270435, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "Senate", "freq": 4, "demSeats": 11, "repSeats": 29, "othSeats": 0, "totalSeats": 40, "demSeatsWon": 11, "repSeatsWon": 29, "othSeatsWon": 0, "seatsUp": 40, "demPct": 36.9, "repPct": 63.1, "othPct": 0, "demVotes": 477582, "repVotes": 817169, "othVotes": 0, "totalVotes": 1294751, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "House", "freq": 2, "demSeats": 41, "repSeats": 84, "othSeats": 0, "totalSeats": 125, "demSeatsWon": 40, "repSeatsWon": 85, "othSeatsWon": 0, "seatsUp": 125, "demPct": 40.1, "repPct": 59.1, "othPct": 0.8, "demVotes": 385389, "repVotes": 568678, "othVotes": 7835, "totalVotes": 961902, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "House", "freq": 2, "demSeats": 40, "repSeats": 85, "othSeats": 0, "totalSeats": 125, "demSeatsWon": 40, "repSeatsWon": 85, "othSeatsWon": 0, "seatsUp": 125, "demPct": 38, "repPct": 61.3, "othPct": 0.6, "demVotes": 418126, "repVotes": 674098, "othVotes": 6950, "totalVotes": 1099174, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "Senate", "freq": 4, "demSeats": 9, "repSeats": 31, "othSeats": 0, "totalSeats": 40, "demSeatsWon": 9, "repSeatsWon": 31, "othSeatsWon": 0, "seatsUp": 40, "demPct": 41.6, "repPct": 57.7, "othPct": 0.7, "demVotes": 476683, "repVotes": 661404, "othVotes": 7830, "totalVotes": 1145917, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "House", "freq": 2, "demSeats": 28, "repSeats": 97, "othSeats": 0, "totalSeats": 125, "demSeatsWon": 28, "repSeatsWon": 97, "othSeatsWon": 0, "seatsUp": 125, "demPct": 32.7, "repPct": 66.8, "othPct": 0.6, "demVotes": 261536, "repVotes": 534707, "othVotes": 4767, "totalVotes": 801010, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "House", "freq": 2, "demSeats": 33, "repSeats": 92, "othSeats": 0, "totalSeats": 125, "demSeatsWon": 33, "repSeatsWon": 92, "othSeatsWon": 0, "seatsUp": 125, "demPct": 34.2, "repPct": 64.7, "othPct": 1, "demVotes": 359917, "repVotes": 680820, "othVotes": 10840, "totalVotes": 1051577, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "Senate", "freq": 4, "demSeats": 8, "repSeats": 32, "othSeats": 0, "totalSeats": 40, "demSeatsWon": 8, "repSeatsWon": 32, "othSeatsWon": 0, "seatsUp": 40, "demPct": 35.2, "repPct": 63.8, "othPct": 1, "demVotes": 379820, "repVotes": 688183, "othVotes": 11141, "totalVotes": 1079144, "source": "Klarner SLERS 1967-2022" }
  ],
  "Kentucky": [
    { "year": 2024, "type": "House", "freq": 2, "demSeats": 20, "repSeats": 80, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 20, "repSeatsWon": 80, "othSeatsWon": 0, "seatsUp": 100, "demPct": 28.4, "repPct": 71.3, "othPct": 0.2, "demVotes": 514267, "repVotes": 1291761, "othVotes": 4514, "totalVotes": 1810542, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2024, "type": "Senate", "freq": 2, "demSeats": 7, "repSeats": 31, "othSeats": 0, "totalSeats": 38, "demSeatsWon": 5, "repSeatsWon": 14, "othSeatsWon": 0, "seatsUp": 19, "demPct": 31.9, "repPct": 66.5, "othPct": 1.5, "demVotes": 260754, "repVotes": 543083, "othVotes": 12577, "totalVotes": 816414, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2022, "type": "House", "freq": 2, "demSeats": 20, "repSeats": 80, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 20, "repSeatsWon": 80, "othSeatsWon": 0, "seatsUp": 100, "demPct": 29.4, "repPct": 70.4, "othPct": 0.2, "demVotes": 377805, "repVotes": 904806, "othVotes": 2300, "totalVotes": 1284911, "source": "Klarner SLERS 1967-2022" },
    { "year": 2022, "type": "Senate", "freq": 2, "demSeats": 7, "repSeats": 31, "othSeats": 0, "totalSeats": 38, "demSeatsWon": 2, "repSeatsWon": 17, "othSeatsWon": 0, "seatsUp": 19, "demPct": 24.2, "repPct": 75.5, "othPct": 0.3, "demVotes": 160236, "repVotes": 500535, "othVotes": 1797, "totalVotes": 662568, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "House", "freq": 2, "demSeats": 25, "repSeats": 75, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 25, "repSeatsWon": 75, "othSeatsWon": 0, "seatsUp": 100, "demPct": 36.2, "repPct": 62.8, "othPct": 1, "demVotes": 706246, "repVotes": 1225446, "othVotes": 19910, "totalVotes": 1951602, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "Senate", "freq": 2, "demSeats": 8, "repSeats": 30, "othSeats": 0, "totalSeats": 38, "demSeatsWon": 5, "repSeatsWon": 14, "othSeatsWon": 0, "seatsUp": 19, "demPct": 37.8, "repPct": 59.2, "othPct": 3, "demVotes": 340042, "repVotes": 532205, "othVotes": 26651, "totalVotes": 898898, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "House", "freq": 2, "demSeats": 39, "repSeats": 61, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 39, "repSeatsWon": 61, "othSeatsWon": 0, "seatsUp": 100, "demPct": 45.9, "repPct": 53.4, "othPct": 0.7, "demVotes": 699377, "repVotes": 814787, "othVotes": 11028, "totalVotes": 1525192, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "Senate", "freq": 2, "demSeats": 10, "repSeats": 28, "othSeats": 0, "totalSeats": 38, "demSeatsWon": 2, "repSeatsWon": 17, "othSeatsWon": 0, "seatsUp": 19, "demPct": 40.4, "repPct": 58.1, "othPct": 1.5, "demVotes": 325800, "repVotes": 468530, "othVotes": 12197, "totalVotes": 806527, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "House", "freq": 2, "demSeats": 36, "repSeats": 64, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 36, "repSeatsWon": 64, "othSeatsWon": 0, "seatsUp": 100, "demPct": 40, "repPct": 60, "othPct": 0, "demVotes": 695710, "repVotes": 1045502, "othVotes": 0, "totalVotes": 1741212, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "Senate", "freq": 2, "demSeats": 11, "repSeats": 27, "othSeats": 0, "totalSeats": 38, "demSeatsWon": 8, "repSeatsWon": 11, "othSeatsWon": 0, "seatsUp": 19, "demPct": 43.9, "repPct": 56.1, "othPct": 0, "demVotes": 328915, "repVotes": 420578, "othVotes": 0, "totalVotes": 749493, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "House", "freq": 2, "demSeats": 54, "repSeats": 46, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 54, "repSeatsWon": 46, "othSeatsWon": 0, "seatsUp": 100, "demPct": 48.9, "repPct": 50.5, "othPct": 0.5, "demVotes": 615266, "repVotes": 635192, "othVotes": 6656, "totalVotes": 1257114, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "Senate", "freq": 2, "demSeats": 12, "repSeats": 26, "othSeats": 0, "totalSeats": 38, "demSeatsWon": 3, "repSeatsWon": 16, "othSeatsWon": 0, "seatsUp": 19, "demPct": 29.9, "repPct": 70.1, "othPct": 0, "demVotes": 190052, "repVotes": 444656, "othVotes": 0, "totalVotes": 634708, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "House", "freq": 2, "demSeats": 55, "repSeats": 45, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 55, "repSeatsWon": 45, "othSeatsWon": 0, "seatsUp": 100, "demPct": 47.7, "repPct": 51.2, "othPct": 1.1, "demVotes": 736059, "repVotes": 789453, "othVotes": 16811, "totalVotes": 1542323, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "Senate", "freq": 2, "demSeats": 14, "repSeats": 23, "othSeats": 1, "totalSeats": 38, "demSeatsWon": 9, "repSeatsWon": 10, "othSeatsWon": 0, "seatsUp": 19, "demPct": 51, "repPct": 48.7, "othPct": 0.3, "demVotes": 370011, "repVotes": 352728, "othVotes": 2291, "totalVotes": 725030, "source": "Klarner SLERS 1967-2022" }
  ],
  "Louisiana": [
    { "year": 2023, "type": "House", "freq": 4, "demSeats": 32, "repSeats": 73, "othSeats": 0, "totalSeats": 105, "demSeatsWon": 32, "repSeatsWon": 73, "othSeatsWon": 0, "seatsUp": 105, "demPct": 27.4, "repPct": 71.2, "othPct": 1.4, "demVotes": 140832, "repVotes": 365338, "othVotes": 7108, "totalVotes": 513278, "note": "each seat's deciding round: the October jungle primary, or the November runoff where the seat went to one (user decision 2026-12-13); unopposed seats are declared elected with no vote printed, so the total sits below statewide turnout", "source": "Louisiana SoS 2023 official results (per-district)" },
    { "year": 2023, "type": "Senate", "freq": 4, "demSeats": 11, "repSeats": 28, "othSeats": 0, "totalSeats": 39, "demSeatsWon": 11, "repSeatsWon": 28, "othSeatsWon": 0, "seatsUp": 39, "demPct": 18, "repPct": 81.3, "othPct": 0.7, "demVotes": 89392, "repVotes": 403487, "othVotes": 3496, "totalVotes": 496375, "note": "each seat's deciding round: the October jungle primary, or the November runoff where the seat went to one (user decision 2026-12-13); unopposed seats are declared elected with no vote printed, so the total sits below statewide turnout", "source": "Louisiana SoS 2023 official results (per-district)" },
    { "year": 2019, "type": "House", "freq": 4, "demSeats": 35, "repSeats": 68, "othSeats": 2, "totalSeats": 105, "demSeatsWon": 35, "repSeatsWon": 68, "othSeatsWon": 2, "seatsUp": 105, "demPct": 35, "repPct": 61.3, "othPct": 3.7, "demVotes": 297877, "repVotes": 521422, "othVotes": 31824, "totalVotes": 851123, "note": "each seat's deciding round: the October jungle primary, or the November runoff where the seat went to one (user decision 2026-12-13); unopposed seats are declared elected with no vote printed, so the total sits below statewide turnout", "source": "Louisiana SoS 2019 official results (per-district)" },
    { "year": 2019, "type": "Senate", "freq": 4, "demSeats": 12, "repSeats": 27, "othSeats": 0, "totalSeats": 39, "demSeatsWon": 12, "repSeatsWon": 27, "othSeatsWon": 0, "seatsUp": 39, "demPct": 33.2, "repPct": 64.3, "othPct": 2.5, "demVotes": 297640, "repVotes": 576583, "othVotes": 22111, "totalVotes": 896334, "note": "each seat's deciding round: the October jungle primary, or the November runoff where the seat went to one (user decision 2026-12-13); unopposed seats are declared elected with no vote printed, so the total sits below statewide turnout", "source": "Louisiana SoS 2019 official results (per-district)" },
    { "year": 2015, "type": "House", "freq": 4, "demSeats": 42, "repSeats": 61, "othSeats": 2, "totalSeats": 105, "demSeatsWon": 42, "repSeatsWon": 61, "othSeatsWon": 2, "seatsUp": 105, "demPct": 44.6, "repPct": 53.2, "othPct": 2.2, "demVotes": 246427, "repVotes": 293818, "othVotes": 12186, "totalVotes": 552431, "note": "each seat's deciding round: the October jungle primary, or the November runoff where the seat went to one (user decision 2026-12-13); unopposed seats are declared elected with no vote printed, so the total sits below statewide turnout", "source": "Louisiana SoS 2015 official results (per-district)" },
    { "year": 2015, "type": "Senate", "freq": 4, "demSeats": 14, "repSeats": 25, "othSeats": 0, "totalSeats": 39, "demSeatsWon": 14, "repSeatsWon": 25, "othSeatsWon": 0, "seatsUp": 39, "demPct": 36.5, "repPct": 60.2, "othPct": 3.3, "demVotes": 179216, "repVotes": 295783, "othVotes": 16463, "totalVotes": 491462, "note": "each seat's deciding round: the October jungle primary, or the November runoff where the seat went to one (user decision 2026-12-13); unopposed seats are declared elected with no vote printed, so the total sits below statewide turnout", "source": "Louisiana SoS 2015 official results (per-district)" }
  ],
  "Maine": [
    { "year": 2024, "type": "House", "freq": 2, "demSeats": 76, "repSeats": 73, "othSeats": 2, "totalSeats": 151, "demSeatsWon": 76, "repSeatsWon": 73, "othSeatsWon": 2, "seatsUp": 151, "demPct": 49, "repPct": 47.8, "othPct": 3.2, "demVotes": 377038, "repVotes": 367287, "othVotes": 24589, "totalVotes": 768914, "source": "Redistricting Data Hub 2024 precinct results" },
    { "year": 2024, "type": "Senate", "freq": 2, "demSeats": 20, "repSeats": 15, "othSeats": 0, "totalSeats": 35, "demSeatsWon": 20, "repSeatsWon": 15, "othSeatsWon": 0, "seatsUp": 35, "demPct": 52.4, "repPct": 46, "othPct": 1.5, "demVotes": 417346, "repVotes": 366502, "othVotes": 12079, "totalVotes": 795927, "source": "Redistricting Data Hub 2024 precinct results" },
    { "year": 2022, "type": "House", "freq": 2, "demSeats": 82, "repSeats": 67, "othSeats": 2, "totalSeats": 151, "demSeatsWon": 82, "repSeatsWon": 67, "othSeatsWon": 2, "seatsUp": 151, "demPct": 50.2, "repPct": 45.9, "othPct": 3.9, "demVotes": 323064, "repVotes": 295258, "othVotes": 25218, "totalVotes": 643540, "source": "Klarner SLERS 1967-2022" },
    { "year": 2022, "type": "Senate", "freq": 2, "demSeats": 22, "repSeats": 13, "othSeats": 0, "totalSeats": 35, "demSeatsWon": 22, "repSeatsWon": 13, "othSeatsWon": 0, "seatsUp": 35, "demPct": 52.7, "repPct": 47, "othPct": 0.4, "demVotes": 351606, "repVotes": 313379, "othVotes": 2373, "totalVotes": 667358, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "House", "freq": 2, "demSeats": 80, "repSeats": 67, "othSeats": 4, "totalSeats": 151, "demSeatsWon": 80, "repSeatsWon": 67, "othSeatsWon": 4, "seatsUp": 151, "demPct": 51.6, "repPct": 44.4, "othPct": 3.9, "demVotes": 392763, "repVotes": 337856, "othVotes": 29826, "totalVotes": 760445, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "Senate", "freq": 2, "demSeats": 22, "repSeats": 13, "othSeats": 0, "totalSeats": 35, "demSeatsWon": 22, "repSeatsWon": 13, "othSeatsWon": 0, "seatsUp": 35, "demPct": 52.9, "repPct": 46.7, "othPct": 0.4, "demVotes": 418361, "repVotes": 369537, "othVotes": 3479, "totalVotes": 791377, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "House", "freq": 2, "demSeats": 89, "repSeats": 57, "othSeats": 5, "totalSeats": 151, "demSeatsWon": 89, "repSeatsWon": 57, "othSeatsWon": 5, "seatsUp": 151, "demPct": 52.7, "repPct": 43, "othPct": 4.3, "demVotes": 324088, "repVotes": 264282, "othVotes": 26351, "totalVotes": 614721, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "Senate", "freq": 2, "demSeats": 21, "repSeats": 14, "othSeats": 0, "totalSeats": 35, "demSeatsWon": 21, "repSeatsWon": 14, "othSeatsWon": 0, "seatsUp": 35, "demPct": 55.9, "repPct": 43.2, "othPct": 1, "demVotes": 347752, "repVotes": 268735, "othVotes": 6099, "totalVotes": 622586, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "House", "freq": 2, "demSeats": 77, "repSeats": 72, "othSeats": 2, "totalSeats": 151, "demSeatsWon": 77, "repSeatsWon": 72, "othSeatsWon": 2, "seatsUp": 151, "demPct": 51.1, "repPct": 46.7, "othPct": 2.2, "demVotes": 370708, "repVotes": 338770, "othVotes": 15796, "totalVotes": 725274, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "Senate", "freq": 2, "demSeats": 17, "repSeats": 18, "othSeats": 0, "totalSeats": 35, "demSeatsWon": 17, "repSeatsWon": 18, "othSeatsWon": 0, "seatsUp": 35, "demPct": 47.5, "repPct": 49.2, "othPct": 3.3, "demVotes": 349518, "repVotes": 361796, "othVotes": 24365, "totalVotes": 735679, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "House", "freq": 2, "demSeats": 79, "repSeats": 68, "othSeats": 4, "totalSeats": 151, "demSeatsWon": 79, "repSeatsWon": 68, "othSeatsWon": 4, "seatsUp": 151, "demPct": 48.3, "repPct": 48, "othPct": 3.8, "demVotes": 279494, "repVotes": 277515, "othVotes": 21705, "totalVotes": 578714, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "Senate", "freq": 2, "demSeats": 15, "repSeats": 20, "othSeats": 0, "totalSeats": 35, "demSeatsWon": 15, "repSeatsWon": 20, "othSeatsWon": 0, "seatsUp": 35, "demPct": 47.1, "repPct": 49.7, "othPct": 3.2, "demVotes": 277793, "repVotes": 293165, "othVotes": 18680, "totalVotes": 589638, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "House", "freq": 2, "demSeats": 89, "repSeats": 58, "othSeats": 4, "totalSeats": 151, "demSeatsWon": 89, "repSeatsWon": 58, "othSeatsWon": 4, "seatsUp": 151, "demPct": 50.3, "repPct": 46.2, "othPct": 3.5, "demVotes": 342672, "repVotes": 314626, "othVotes": 23732, "totalVotes": 681030, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "Senate", "freq": 2, "demSeats": 19, "repSeats": 15, "othSeats": 1, "totalSeats": 35, "demSeatsWon": 19, "repSeatsWon": 15, "othSeatsWon": 1, "seatsUp": 35, "demPct": 49, "repPct": 44.3, "othPct": 6.7, "demVotes": 329870, "repVotes": 298742, "othVotes": 45269, "totalVotes": 673881, "source": "Klarner SLERS 1967-2022" }
  ],
  "Maryland": [
    { "year": 2022, "type": "House", "freq": 4, "demSeats": 102, "repSeats": 39, "othSeats": 0, "totalSeats": 141, "demSeatsWon": 102, "repSeatsWon": 39, "othSeatsWon": 0, "seatsUp": 141, "demPct": 67.9, "repPct": 31.8, "othPct": 0.4, "demVotes": 2579509, "repVotes": 1208567, "othVotes": 13622, "totalVotes": 3801698, "source": "Klarner SLERS 1967-2022" },
    { "year": 2022, "type": "Senate", "freq": 4, "demSeats": 34, "repSeats": 13, "othSeats": 0, "totalSeats": 47, "demSeatsWon": 34, "repSeatsWon": 13, "othSeatsWon": 0, "seatsUp": 47, "demPct": 61.2, "repPct": 37.8, "othPct": 1.1, "demVotes": 1120350, "repVotes": 692101, "othVotes": 19239, "totalVotes": 1831690, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "House", "freq": 4, "demSeats": 99, "repSeats": 42, "othSeats": 0, "totalSeats": 141, "demSeatsWon": 99, "repSeatsWon": 42, "othSeatsWon": 0, "seatsUp": 141, "demPct": 66.4, "repPct": 32.1, "othPct": 1.5, "demVotes": 3099992, "repVotes": 1500207, "othVotes": 70704, "totalVotes": 4670903, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "Senate", "freq": 4, "demSeats": 32, "repSeats": 15, "othSeats": 0, "totalSeats": 47, "demSeatsWon": 32, "repSeatsWon": 15, "othSeatsWon": 0, "seatsUp": 47, "demPct": 64.6, "repPct": 33.8, "othPct": 1.6, "demVotes": 1420123, "repVotes": 742827, "othVotes": 35291, "totalVotes": 2198241, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "Senate", "freq": 4, "demSeats": 33, "repSeats": 14, "othSeats": 0, "totalSeats": 47, "demSeatsWon": 33, "repSeatsWon": 14, "othSeatsWon": 0, "seatsUp": 47, "demPct": 59, "repPct": 40.8, "othPct": 0.1, "demVotes": 947240, "repVotes": 655037, "othVotes": 2285, "totalVotes": 1604562, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "House", "freq": 4, "demSeats": 91, "repSeats": 50, "othSeats": 0, "totalSeats": 141, "demSeatsWon": 91, "repSeatsWon": 50, "othSeatsWon": 0, "seatsUp": 141, "demPct": 59.2, "repPct": 40.3, "othPct": 0.4, "demVotes": 2084596, "repVotes": 1420194, "othVotes": 15218, "totalVotes": 3520008, "source": "Klarner SLERS 1967-2022" }
  ],
  "Massachusetts": [
    { "year": 2024, "type": "House", "freq": 2, "demSeats": 134, "repSeats": 25, "othSeats": 1, "totalSeats": 160, "demSeatsWon": 134, "repSeatsWon": 25, "othSeatsWon": 1, "seatsUp": 160, "demPct": 73, "repPct": 21.8, "othPct": 5.2, "demVotes": 2085159, "repVotes": 623159, "othVotes": 147058, "totalVotes": 2855376, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2024, "type": "Senate", "freq": 2, "demSeats": 35, "repSeats": 5, "othSeats": 0, "totalSeats": 40, "demSeatsWon": 35, "repSeatsWon": 5, "othSeatsWon": 0, "seatsUp": 40, "demPct": 76.8, "repPct": 21, "othPct": 2.2, "demVotes": 2194884, "repVotes": 600698, "othVotes": 62494, "totalVotes": 2858076, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2022, "type": "House", "freq": 2, "demSeats": 134, "repSeats": 25, "othSeats": 1, "totalSeats": 160, "demSeatsWon": 133, "repSeatsWon": 26, "othSeatsWon": 1, "seatsUp": 160, "demPct": 72.1, "repPct": 25.9, "othPct": 2, "demVotes": 1507257, "repVotes": 541179, "othVotes": 41600, "totalVotes": 2090036, "source": "Klarner SLERS 1967-2022" },
    { "year": 2022, "type": "Senate", "freq": 2, "demSeats": 37, "repSeats": 3, "othSeats": 0, "totalSeats": 40, "demSeatsWon": 37, "repSeatsWon": 3, "othSeatsWon": 0, "seatsUp": 40, "demPct": 69.8, "repPct": 27.3, "othPct": 2.9, "demVotes": 1539792, "repVotes": 602112, "othVotes": 62929, "totalVotes": 2204833, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "House", "freq": 2, "demSeats": 129, "repSeats": 30, "othSeats": 1, "totalSeats": 160, "demSeatsWon": 129, "repSeatsWon": 30, "othSeatsWon": 1, "seatsUp": 160, "demPct": 75.2, "repPct": 23, "othPct": 1.8, "demVotes": 2239316, "repVotes": 686101, "othVotes": 54108, "totalVotes": 2979525, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "Senate", "freq": 2, "demSeats": 37, "repSeats": 3, "othSeats": 0, "totalSeats": 40, "demSeatsWon": 37, "repSeatsWon": 3, "othSeatsWon": 0, "seatsUp": 40, "demPct": 85.5, "repPct": 13.7, "othPct": 0.8, "demVotes": 2469745, "repVotes": 395343, "othVotes": 23469, "totalVotes": 2888557, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "House", "freq": 2, "demSeats": 127, "repSeats": 32, "othSeats": 1, "totalSeats": 160, "demSeatsWon": 127, "repSeatsWon": 32, "othSeatsWon": 1, "seatsUp": 160, "demPct": 73.9, "repPct": 24.1, "othPct": 2, "demVotes": 1732694, "repVotes": 564591, "othVotes": 46132, "totalVotes": 2343417, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "Senate", "freq": 2, "demSeats": 34, "repSeats": 6, "othSeats": 0, "totalSeats": 40, "demSeatsWon": 34, "repSeatsWon": 6, "othSeatsWon": 0, "seatsUp": 40, "demPct": 76.3, "repPct": 22.9, "othPct": 0.8, "demVotes": 1783686, "repVotes": 534715, "othVotes": 18412, "totalVotes": 2336813, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "House", "freq": 2, "demSeats": 125, "repSeats": 35, "othSeats": 0, "totalSeats": 160, "demSeatsWon": 125, "repSeatsWon": 35, "othSeatsWon": 0, "seatsUp": 160, "demPct": 74.3, "repPct": 23.5, "othPct": 2.2, "demVotes": 2053768, "repVotes": 649117, "othVotes": 60941, "totalVotes": 2763826, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "Senate", "freq": 2, "demSeats": 34, "repSeats": 6, "othSeats": 0, "totalSeats": 40, "demSeatsWon": 34, "repSeatsWon": 6, "othSeatsWon": 0, "seatsUp": 40, "demPct": 75.3, "repPct": 23.2, "othPct": 1.5, "demVotes": 2056319, "repVotes": 635030, "othVotes": 40393, "totalVotes": 2731742, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "House", "freq": 2, "demSeats": 125, "repSeats": 35, "othSeats": 0, "totalSeats": 160, "demSeatsWon": 125, "repSeatsWon": 35, "othSeatsWon": 0, "seatsUp": 160, "demPct": 67.2, "repPct": 30.7, "othPct": 2.1, "demVotes": 1232470, "repVotes": 563231, "othVotes": 38384, "totalVotes": 1834085, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "Senate", "freq": 2, "demSeats": 34, "repSeats": 6, "othSeats": 0, "totalSeats": 40, "demSeatsWon": 34, "repSeatsWon": 6, "othSeatsWon": 0, "seatsUp": 40, "demPct": 70.1, "repPct": 29.6, "othPct": 0.3, "demVotes": 1280527, "repVotes": 539741, "othVotes": 6119, "totalVotes": 1826387, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "House", "freq": 2, "demSeats": 131, "repSeats": 29, "othSeats": 0, "totalSeats": 160, "demSeatsWon": 131, "repSeatsWon": 29, "othSeatsWon": 0, "seatsUp": 160, "demPct": 72.4, "repPct": 25.7, "othPct": 1.9, "demVotes": 1910844, "repVotes": 678139, "othVotes": 49577, "totalVotes": 2638560, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "Senate", "freq": 2, "demSeats": 36, "repSeats": 4, "othSeats": 0, "totalSeats": 40, "demSeatsWon": 36, "repSeatsWon": 4, "othSeatsWon": 0, "seatsUp": 40, "demPct": 78.2, "repPct": 21.2, "othPct": 0.6, "demVotes": 2012117, "repVotes": 545523, "othVotes": 16228, "totalVotes": 2573868, "source": "Klarner SLERS 1967-2022" }
  ],
  "Michigan": [
    { "year": 2024, "type": "House", "freq": 2, "demSeats": 52, "repSeats": 58, "othSeats": 0, "totalSeats": 110, "demSeatsWon": 52, "repSeatsWon": 58, "othSeatsWon": 0, "seatsUp": 110, "demPct": 48.6, "repPct": 51, "othPct": 0.4, "demVotes": 2644924, "repVotes": 2777492, "othVotes": 23974, "totalVotes": 5446390, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2022, "type": "House", "freq": 2, "demSeats": 56, "repSeats": 54, "othSeats": 0, "totalSeats": 110, "demSeatsWon": 56, "repSeatsWon": 54, "othSeatsWon": 0, "seatsUp": 110, "demPct": 50.7, "repPct": 49.3, "othPct": 0, "demVotes": 2179190, "repVotes": 2121890, "othVotes": 0, "totalVotes": 4301080, "source": "Klarner SLERS 1967-2022" },
    { "year": 2022, "type": "Senate", "freq": 4, "demSeats": 20, "repSeats": 18, "othSeats": 0, "totalSeats": 38, "demSeatsWon": 20, "repSeatsWon": 18, "othSeatsWon": 0, "seatsUp": 38, "demPct": 50.7, "repPct": 49, "othPct": 0.2, "demVotes": 2183727, "repVotes": 2111775, "othVotes": 10243, "totalVotes": 4305745, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "House", "freq": 2, "demSeats": 52, "repSeats": 58, "othSeats": 0, "totalSeats": 110, "demSeatsWon": 52, "repSeatsWon": 58, "othSeatsWon": 0, "seatsUp": 110, "demPct": 50.1, "repPct": 49.9, "othPct": 0, "demVotes": 2667279, "repVotes": 2653603, "othVotes": 0, "totalVotes": 5320882, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "House", "freq": 2, "demSeats": 52, "repSeats": 58, "othSeats": 0, "totalSeats": 110, "demSeatsWon": 52, "repSeatsWon": 58, "othSeatsWon": 0, "seatsUp": 110, "demPct": 52.4, "repPct": 47.6, "othPct": 0, "demVotes": 2128281, "repVotes": 1935174, "othVotes": 0, "totalVotes": 4063455, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "Senate", "freq": 4, "demSeats": 16, "repSeats": 22, "othSeats": 0, "totalSeats": 38, "demSeatsWon": 16, "repSeatsWon": 22, "othSeatsWon": 0, "seatsUp": 38, "demPct": 51.3, "repPct": 48.7, "othPct": 0, "demVotes": 2081391, "repVotes": 1973098, "othVotes": 0, "totalVotes": 4054489, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "House", "freq": 2, "demSeats": 47, "repSeats": 63, "othSeats": 0, "totalSeats": 110, "demSeatsWon": 47, "repSeatsWon": 63, "othSeatsWon": 0, "seatsUp": 110, "demPct": 49.7, "repPct": 49.7, "othPct": 0.6, "demVotes": 2260633, "repVotes": 2263633, "othVotes": 28667, "totalVotes": 4552933, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "Senate", "freq": 4, "demSeats": 11, "repSeats": 27, "othSeats": 0, "totalSeats": 38, "demSeatsWon": 11, "repSeatsWon": 27, "othSeatsWon": 0, "seatsUp": 38, "demPct": 49.1, "repPct": 50.6, "othPct": 0.2, "demVotes": 1486209, "repVotes": 1530712, "othVotes": 7171, "totalVotes": 3024092, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "House", "freq": 2, "demSeats": 47, "repSeats": 63, "othSeats": 0, "totalSeats": 110, "demSeatsWon": 47, "repSeatsWon": 63, "othSeatsWon": 0, "seatsUp": 110, "demPct": 51.1, "repPct": 48.6, "othPct": 0.3, "demVotes": 1541018, "repVotes": 1467591, "othVotes": 9533, "totalVotes": 3018142, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "House", "freq": 2, "demSeats": 51, "repSeats": 59, "othSeats": 0, "totalSeats": 110, "demSeatsWon": 51, "repSeatsWon": 59, "othSeatsWon": 0, "seatsUp": 110, "demPct": 53.7, "repPct": 45.9, "othPct": 0.5, "demVotes": 2387756, "repVotes": 2040126, "othVotes": 20723, "totalVotes": 4448605, "source": "Klarner SLERS 1967-2022" }
  ],
  "Minnesota": [
    { "year": 2024, "type": "House", "freq": 2, "demSeats": 67, "repSeats": 67, "othSeats": 0, "totalSeats": 134, "demSeatsWon": 67, "repSeatsWon": 67, "othSeatsWon": 0, "seatsUp": 134, "demPct": 50, "repPct": 49.5, "othPct": 0.6, "demVotes": 1545212, "repVotes": 1530797, "othVotes": 17473, "totalVotes": 3093482, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2022, "type": "House", "freq": 2, "demSeats": 70, "repSeats": 64, "othSeats": 0, "totalSeats": 134, "demSeatsWon": 70, "repSeatsWon": 64, "othSeatsWon": 0, "seatsUp": 134, "demPct": 51.1, "repPct": 48.5, "othPct": 0.4, "demVotes": 1237520, "repVotes": 1173659, "othVotes": 8956, "totalVotes": 2420135, "source": "Klarner SLERS 1967-2022" },
    { "year": 2022, "type": "Senate", "freq": 2, "demSeats": 34, "repSeats": 33, "othSeats": 0, "totalSeats": 67, "demSeatsWon": 34, "repSeatsWon": 33, "othSeatsWon": 0, "seatsUp": 67, "demPct": 51, "repPct": 48.6, "othPct": 0.4, "demVotes": 1239682, "repVotes": 1180254, "othVotes": 9288, "totalVotes": 2429224, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "House", "freq": 2, "demSeats": 70, "repSeats": 64, "othSeats": 0, "totalSeats": 134, "demSeatsWon": 70, "repSeatsWon": 64, "othSeatsWon": 0, "seatsUp": 134, "demPct": 51.2, "repPct": 48.3, "othPct": 0.5, "demVotes": 1602023, "repVotes": 1511548, "othVotes": 16365, "totalVotes": 3129936, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "Senate", "freq": 4, "demSeats": 33, "repSeats": 34, "othSeats": 0, "totalSeats": 67, "demSeatsWon": 33, "repSeatsWon": 34, "othSeatsWon": 0, "seatsUp": 67, "demPct": 49.9, "repPct": 48.5, "othPct": 1.6, "demVotes": 1578278, "repVotes": 1533021, "othVotes": 50844, "totalVotes": 3162143, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "House", "freq": 2, "demSeats": 75, "repSeats": 59, "othSeats": 0, "totalSeats": 134, "demSeatsWon": 75, "repSeatsWon": 59, "othSeatsWon": 0, "seatsUp": 134, "demPct": 54.5, "repPct": 45.2, "othPct": 0.3, "demVotes": 1388938, "repVotes": 1151135, "othVotes": 8547, "totalVotes": 2548620, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "House", "freq": 2, "demSeats": 57, "repSeats": 77, "othSeats": 0, "totalSeats": 134, "demSeatsWon": 57, "repSeatsWon": 77, "othSeatsWon": 0, "seatsUp": 134, "demPct": 49.2, "repPct": 50.5, "othPct": 0.3, "demVotes": 1369702, "repVotes": 1404376, "othVotes": 7890, "totalVotes": 2781968, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "Senate", "freq": 4, "demSeats": 33, "repSeats": 34, "othSeats": 0, "totalSeats": 67, "demSeatsWon": 33, "repSeatsWon": 34, "othSeatsWon": 0, "seatsUp": 67, "demPct": 50.2, "repPct": 49.1, "othPct": 0.7, "demVotes": 1409775, "repVotes": 1377128, "othVotes": 19957, "totalVotes": 2806860, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "House", "freq": 2, "demSeats": 62, "repSeats": 72, "othSeats": 0, "totalSeats": 134, "demSeatsWon": 62, "repSeatsWon": 72, "othSeatsWon": 0, "seatsUp": 134, "demPct": 49.5, "repPct": 50.2, "othPct": 0.3, "demVotes": 944961, "repVotes": 958667, "othVotes": 5071, "totalVotes": 1908699, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "House", "freq": 2, "demSeats": 73, "repSeats": 61, "othSeats": 0, "totalSeats": 134, "demSeatsWon": 73, "repSeatsWon": 61, "othSeatsWon": 0, "seatsUp": 134, "demPct": 54, "repPct": 45.3, "othPct": 0.7, "demVotes": 1468364, "repVotes": 1233214, "othVotes": 19195, "totalVotes": 2720773, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "Senate", "freq": 4, "demSeats": 39, "repSeats": 28, "othSeats": 0, "totalSeats": 67, "demSeatsWon": 39, "repSeatsWon": 28, "othSeatsWon": 0, "seatsUp": 67, "demPct": 56, "repPct": 43.6, "othPct": 0.4, "demVotes": 1532065, "repVotes": 1193356, "othVotes": 11298, "totalVotes": 2736719, "source": "Klarner SLERS 1967-2022" }
  ],
  "Mississippi": [
    { "year": 2023, "type": "House", "freq": 4, "demSeats": 41, "repSeats": 79, "othSeats": 2, "totalSeats": 122, "demSeatsWon": 41, "repSeatsWon": 79, "othSeatsWon": 2, "seatsUp": 122, "demPct": 34.2, "repPct": 62.5, "othPct": 3.3, "demVotes": 244532, "repVotes": 447034, "othVotes": 23782, "totalVotes": 715348, "source": "Mississippi SoS 2023 Statewide Recapitulation Sheet (per-district)" },
    { "year": 2023, "type": "Senate", "freq": 4, "demSeats": 16, "repSeats": 36, "othSeats": 0, "totalSeats": 52, "demSeatsWon": 16, "repSeatsWon": 36, "othSeatsWon": 0, "seatsUp": 52, "demPct": 31.1, "repPct": 66.5, "othPct": 2.3, "demVotes": 215752, "repVotes": 461514, "othVotes": 16254, "totalVotes": 693520, "note": "infobox lists major parties only; third-party vote not included", "source": "Mississippi SoS 2023 Statewide Recapitulation Sheet (per-district)" },
    { "year": 2019, "type": "House", "freq": 4, "demSeats": 46, "repSeats": 75, "othSeats": 1, "totalSeats": 122, "demSeatsWon": 46, "repSeatsWon": 75, "othSeatsWon": 1, "seatsUp": 122, "demPct": 37.9, "repPct": 59.5, "othPct": 2.6, "demVotes": 294885, "repVotes": 462511, "othVotes": 19938, "totalVotes": 777334, "source": "Klarner SLERS 1967-2022" },
    { "year": 2019, "type": "Senate", "freq": 4, "demSeats": 16, "repSeats": 36, "othSeats": 0, "totalSeats": 52, "demSeatsWon": 16, "repSeatsWon": 36, "othSeatsWon": 0, "seatsUp": 52, "demPct": 36.6, "repPct": 62.7, "othPct": 0.7, "demVotes": 281733, "repVotes": 483189, "othVotes": 5717, "totalVotes": 770639, "source": "Klarner SLERS 1967-2022; SD50 from the certified special election" },
    { "year": 2015, "type": "House", "freq": 4, "demSeats": 50, "repSeats": 72, "othSeats": 0, "totalSeats": 122, "demSeatsWon": 50, "repSeatsWon": 72, "othSeatsWon": 0, "seatsUp": 122, "demPct": 44.7, "repPct": 54.5, "othPct": 0.8, "demVotes": 298355, "repVotes": 363488, "othVotes": 5356, "totalVotes": 667199, "source": "Klarner SLERS 1967-2022" },
    { "year": 2015, "type": "Senate", "freq": 4, "demSeats": 20, "repSeats": 32, "othSeats": 0, "totalSeats": 52, "demSeatsWon": 20, "repSeatsWon": 32, "othSeatsWon": 0, "seatsUp": 52, "demPct": 42.3, "repPct": 56.1, "othPct": 1.6, "demVotes": 279886, "repVotes": 371124, "othVotes": 10716, "totalVotes": 661726, "source": "Klarner SLERS 1967-2022" }
  ],
  "Missouri": [
    { "year": 2024, "type": "House", "freq": 2, "demSeats": 52, "repSeats": 111, "othSeats": 0, "totalSeats": 163, "demSeatsWon": 52, "repSeatsWon": 111, "othSeatsWon": 0, "seatsUp": 163, "demPct": 37.4, "repPct": 61.9, "othPct": 0.7, "demVotes": 1038438, "repVotes": 1716107, "othVotes": 19467, "totalVotes": 2774012, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2024, "type": "Senate", "freq": 2, "demSeats": 10, "repSeats": 24, "othSeats": 0, "totalSeats": 34, "demSeatsWon": 7, "repSeatsWon": 10, "othSeatsWon": 0, "seatsUp": 17, "demPct": 43.5, "repPct": 56.4, "othPct": 0.1, "demVotes": 598588, "repVotes": 776116, "othVotes": 1733, "totalVotes": 1376437, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2022, "type": "House", "freq": 2, "demSeats": 52, "repSeats": 111, "othSeats": 0, "totalSeats": 163, "demSeatsWon": 52, "repSeatsWon": 111, "othSeatsWon": 0, "seatsUp": 163, "demPct": 33.8, "repPct": 65.6, "othPct": 0.7, "demVotes": 632717, "repVotes": 1228410, "othVotes": 12370, "totalVotes": 1873497, "source": "Klarner SLERS 1967-2022" },
    { "year": 2022, "type": "Senate", "freq": 2, "demSeats": 10, "repSeats": 24, "othSeats": 0, "totalSeats": 34, "demSeatsWon": 3, "repSeatsWon": 14, "othSeatsWon": 0, "seatsUp": 17, "demPct": 31.1, "repPct": 67.6, "othPct": 1.3, "demVotes": 313588, "repVotes": 682007, "othVotes": 12728, "totalVotes": 1008323, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "House", "freq": 2, "demSeats": 49, "repSeats": 114, "othSeats": 0, "totalSeats": 163, "demSeatsWon": 49, "repSeatsWon": 114, "othSeatsWon": 0, "seatsUp": 163, "demPct": 36.8, "repPct": 62.7, "othPct": 0.5, "demVotes": 1016563, "repVotes": 1732425, "othVotes": 13998, "totalVotes": 2762986, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "Senate", "freq": 2, "demSeats": 10, "repSeats": 24, "othSeats": 0, "totalSeats": 34, "demSeatsWon": 7, "repSeatsWon": 10, "othSeatsWon": 0, "seatsUp": 17, "demPct": 43.7, "repPct": 53.4, "othPct": 2.9, "demVotes": 598526, "repVotes": 731386, "othVotes": 40100, "totalVotes": 1370012, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "House", "freq": 2, "demSeats": 47, "repSeats": 116, "othSeats": 0, "totalSeats": 163, "demSeatsWon": 47, "repSeatsWon": 116, "othSeatsWon": 0, "seatsUp": 163, "demPct": 43.8, "repPct": 55.6, "othPct": 0.6, "demVotes": 1009522, "repVotes": 1281248, "othVotes": 14741, "totalVotes": 2305511, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "Senate", "freq": 2, "demSeats": 10, "repSeats": 24, "othSeats": 0, "totalSeats": 34, "demSeatsWon": 3, "repSeatsWon": 14, "othSeatsWon": 0, "seatsUp": 17, "demPct": 41.2, "repPct": 58.8, "othPct": 0, "demVotes": 499592, "repVotes": 713450, "othVotes": 0, "totalVotes": 1213042, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "House", "freq": 2, "demSeats": 46, "repSeats": 117, "othSeats": 0, "totalSeats": 163, "demSeatsWon": 46, "repSeatsWon": 117, "othSeatsWon": 0, "seatsUp": 163, "demPct": 33.7, "repPct": 63.8, "othPct": 2.5, "demVotes": 852546, "repVotes": 1613146, "othVotes": 64056, "totalVotes": 2529748, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "Senate", "freq": 2, "demSeats": 9, "repSeats": 25, "othSeats": 0, "totalSeats": 34, "demSeatsWon": 6, "repSeatsWon": 11, "othSeatsWon": 0, "seatsUp": 17, "demPct": 41.3, "repPct": 53.7, "othPct": 5, "demVotes": 527527, "repVotes": 686183, "othVotes": 63563, "totalVotes": 1277273, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "House", "freq": 2, "demSeats": 46, "repSeats": 117, "othSeats": 0, "totalSeats": 163, "demSeatsWon": 46, "repSeatsWon": 117, "othSeatsWon": 0, "seatsUp": 163, "demPct": 34.4, "repPct": 64.7, "othPct": 0.9, "demVotes": 451440, "repVotes": 848333, "othVotes": 12399, "totalVotes": 1312172, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "Senate", "freq": 2, "demSeats": 9, "repSeats": 25, "othSeats": 0, "totalSeats": 34, "demSeatsWon": 3, "repSeatsWon": 14, "othSeatsWon": 0, "seatsUp": 17, "demPct": 24.4, "repPct": 75.3, "othPct": 0.3, "demVotes": 162564, "repVotes": 501263, "othVotes": 1869, "totalVotes": 665696, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "House", "freq": 2, "demSeats": 53, "repSeats": 110, "othSeats": 0, "totalSeats": 163, "demSeatsWon": 53, "repSeatsWon": 110, "othSeatsWon": 0, "seatsUp": 163, "demPct": 40.6, "repPct": 58.6, "othPct": 0.8, "demVotes": 1003740, "repVotes": 1447203, "othVotes": 19817, "totalVotes": 2470760, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "Senate", "freq": 2, "demSeats": 10, "repSeats": 24, "othSeats": 0, "totalSeats": 34, "demSeatsWon": 6, "repSeatsWon": 11, "othSeatsWon": 0, "seatsUp": 17, "demPct": 45.1, "repPct": 54.9, "othPct": 0, "demVotes": 536801, "repVotes": 653296, "othVotes": 0, "totalVotes": 1190097, "source": "Klarner SLERS 1967-2022" }
  ],
  "Montana": [
    { "year": 2024, "type": "House", "freq": 2, "demSeats": 42, "repSeats": 58, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 42, "repSeatsWon": 58, "othSeatsWon": 0, "seatsUp": 100, "demPct": 37, "repPct": 62.3, "othPct": 0.7, "demVotes": 211297, "repVotes": 355262, "othVotes": 4065, "totalVotes": 570624, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2024, "type": "Senate", "freq": 2, "demSeats": 18, "repSeats": 32, "othSeats": 0, "totalSeats": 50, "demSeatsWon": 9, "repSeatsWon": 16, "othSeatsWon": 0, "seatsUp": 25, "demPct": 36.1, "repPct": 63.5, "othPct": 0.4, "demVotes": 104342, "repVotes": 183588, "othVotes": 1029, "totalVotes": 288959, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2022, "type": "House", "freq": 2, "demSeats": 32, "repSeats": 68, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 32, "repSeatsWon": 68, "othSeatsWon": 0, "seatsUp": 100, "demPct": 35.3, "repPct": 64, "othPct": 0.7, "demVotes": 151477, "repVotes": 274897, "othVotes": 2952, "totalVotes": 429326, "source": "Klarner SLERS 1967-2022" },
    { "year": 2022, "type": "Senate", "freq": 2, "demSeats": 16, "repSeats": 34, "othSeats": 0, "totalSeats": 50, "demSeatsWon": 9, "repSeatsWon": 18, "othSeatsWon": 0, "seatsUp": 27, "demPct": 36.4, "repPct": 63.6, "othPct": 0, "demVotes": 84414, "repVotes": 147211, "othVotes": 0, "totalVotes": 231625, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "House", "freq": 2, "demSeats": 33, "repSeats": 67, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 33, "repSeatsWon": 67, "othSeatsWon": 0, "seatsUp": 100, "demPct": 36.4, "repPct": 62.4, "othPct": 1.2, "demVotes": 202171, "repVotes": 346429, "othVotes": 6878, "totalVotes": 555478, "source": "Klarner SLERS 1967-2022; HD3, HD19, HD84 from the 2020 legislative canvass" },
    { "year": 2020, "type": "Senate", "freq": 2, "demSeats": 19, "repSeats": 31, "othSeats": 0, "totalSeats": 50, "demSeatsWon": 8, "repSeatsWon": 17, "othSeatsWon": 0, "seatsUp": 25, "demPct": 33.4, "repPct": 65.6, "othPct": 1, "demVotes": 92138, "repVotes": 180656, "othVotes": 2706, "totalVotes": 275500, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "House", "freq": 2, "demSeats": 42, "repSeats": 58, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 42, "repSeatsWon": 58, "othSeatsWon": 0, "seatsUp": 100, "demPct": 44.9, "repPct": 52.6, "othPct": 2.5, "demVotes": 207406, "repVotes": 243145, "othVotes": 11507, "totalVotes": 462058, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "Senate", "freq": 2, "demSeats": 20, "repSeats": 30, "othSeats": 0, "totalSeats": 50, "demSeatsWon": 11, "repSeatsWon": 14, "othSeatsWon": 0, "seatsUp": 25, "demPct": 42.6, "repPct": 54.9, "othPct": 2.5, "demVotes": 99828, "repVotes": 128760, "othVotes": 5758, "totalVotes": 234346, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "House", "freq": 2, "demSeats": 41, "repSeats": 59, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 41, "repSeatsWon": 59, "othSeatsWon": 0, "seatsUp": 100, "demPct": 44, "repPct": 55.2, "othPct": 0.7, "demVotes": 205981, "repVotes": 258412, "othVotes": 3414, "totalVotes": 467807, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "Senate", "freq": 2, "demSeats": 18, "repSeats": 32, "othSeats": 0, "totalSeats": 50, "demSeatsWon": 9, "repSeatsWon": 16, "othSeatsWon": 0, "seatsUp": 25, "demPct": 39.9, "repPct": 59.8, "othPct": 0.3, "demVotes": 93451, "repVotes": 140131, "othVotes": 623, "totalVotes": 234205, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "House", "freq": 2, "demSeats": 41, "repSeats": 59, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 41, "repSeatsWon": 59, "othSeatsWon": 0, "seatsUp": 100, "demPct": 45.2, "repPct": 53.7, "othPct": 1.1, "demVotes": 156894, "repVotes": 186488, "othVotes": 3749, "totalVotes": 347131, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "Senate", "freq": 2, "demSeats": 21, "repSeats": 29, "othSeats": 0, "totalSeats": 50, "demSeatsWon": 9, "repSeatsWon": 16, "othSeatsWon": 0, "seatsUp": 25, "demPct": 43.1, "repPct": 56.7, "othPct": 0.3, "demVotes": 73963, "repVotes": 97341, "othVotes": 451, "totalVotes": 171755, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "House", "freq": 2, "demSeats": 39, "repSeats": 61, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 39, "repSeatsWon": 61, "othSeatsWon": 0, "seatsUp": 100, "demPct": 40.6, "repPct": 57.6, "othPct": 1.8, "demVotes": 180446, "repVotes": 256264, "othVotes": 7931, "totalVotes": 444641, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "Senate", "freq": 2, "demSeats": 23, "repSeats": 27, "othSeats": 0, "totalSeats": 50, "demSeatsWon": 13, "repSeatsWon": 13, "othSeatsWon": 0, "seatsUp": 26, "demPct": 49.6, "repPct": 49.7, "othPct": 0.7, "demVotes": 113235, "repVotes": 113364, "othVotes": 1662, "totalVotes": 228261, "source": "Klarner SLERS 1967-2022" }
  ],
  "Nebraska": [
    { "year": 2024, "type": "House", "freq": 2, "demSeats": 15, "repSeats": 33, "othSeats": 1, "totalSeats": 49, "demSeatsWon": 9, "repSeatsWon": 16, "othSeatsWon": 0, "seatsUp": 25, "demPct": 35.3, "repPct": 62.9, "othPct": 1.8, "demVotes": 139954, "repVotes": 249217, "othVotes": 7156, "totalVotes": 396327, "source": "Wikipedia district tables (party = endorsement; NE ballot is nonpartisan)" },
    { "year": 2024, "type": "Senate", "note": "Unicameral", "source": "Wikipedia (unverified)" },
    { "year": 2022, "type": "House", "freq": 2, "demSeats": 17, "repSeats": 32, "othSeats": 0, "totalSeats": 49, "demSeatsWon": 7, "repSeatsWon": 18, "othSeatsWon": 0, "seatsUp": 25, "demPct": 28.2, "repPct": 67.4, "othPct": 4.5, "demVotes": 96399, "repVotes": 230731, "othVotes": 15294, "totalVotes": 342424, "source": "Wikipedia district tables (party = endorsement; NE ballot is nonpartisan); LD31 special from Ballotpedia" },
    { "year": 2022, "type": "Senate", "note": "Unicameral", "source": "Wikipedia (unverified)" },
    { "year": 2020, "type": "House", "freq": 2, "demSeats": 17, "repSeats": 32, "othSeats": 0, "totalSeats": 49, "demSeatsWon": 10, "repSeatsWon": 15, "othSeatsWon": 0, "seatsUp": 25, "demPct": 40, "repPct": 59, "othPct": 1, "demVotes": 166676, "repVotes": 245639, "othVotes": 4134, "totalVotes": 416449, "source": "Wikipedia district tables (party = endorsement; NE ballot is nonpartisan)" },
    { "year": 2020, "type": "Senate", "note": "Unicameral", "source": "Wikipedia (unverified)" },
    { "year": 2018, "type": "House", "freq": 2, "demSeats": 18, "repSeats": 30, "othSeats": 1, "totalSeats": 49, "demSeatsWon": 7, "repSeatsWon": 17, "othSeatsWon": 0, "seatsUp": 24, "demPct": 36.5, "repPct": 60.5, "othPct": 3, "demVotes": 112564, "repVotes": 186420, "othVotes": 9197, "totalVotes": 308181, "source": "Wikipedia district tables (party = endorsement; NE ballot is nonpartisan)" },
    { "year": 2018, "type": "Senate", "note": "Unicameral", "source": "Wikipedia (unverified)" },
    { "year": 2016, "type": "House", "freq": 2, "demSeats": 16, "repSeats": 31, "othSeats": 2, "totalSeats": 49, "demSeatsWon": 11, "repSeatsWon": 13, "othSeatsWon": 1, "seatsUp": 25, "demPct": 29.1, "repPct": 49.2, "othPct": 21.7, "demVotes": 107392, "repVotes": 181519, "othVotes": 80288, "totalVotes": 369199, "source": "Wikipedia district tables (party = endorsement; NE ballot is nonpartisan)" },
    { "year": 2016, "type": "Senate", "note": "Unicameral", "source": "Wikipedia (unverified)" },
    { "year": 2014, "type": "House", "freq": 2, "demSeats": 13, "repSeats": 35, "othSeats": 1, "totalSeats": 49, "demSeatsWon": 4, "repSeatsWon": 20, "othSeatsWon": 0, "seatsUp": 24, "demPct": 20.2, "repPct": 73.9, "othPct": 5.8, "demVotes": 49440, "repVotes": 180740, "othVotes": 14237, "totalVotes": 244417, "note": "Party is each candidate's known affiliation at the election; the ballot is nonpartisan, and two candidates of one party can meet in November. Candidates whose affiliation could not be established count as other", "source": "Nebraska SoS canvass (party = known affiliation; NE ballot is nonpartisan)" },
    { "year": 2014, "type": "Senate", "note": "Unicameral", "source": "Nebraska SoS canvass (party = known affiliation; NE ballot is nonpartisan)" },
    { "year": 2012, "type": "House", "freq": 2, "demSeats": 17, "repSeats": 30, "othSeats": 2, "totalSeats": 49, "demSeatsWon": 9, "repSeatsWon": 15, "othSeatsWon": 1, "seatsUp": 25, "demPct": 35, "repPct": 56, "othPct": 9, "demVotes": 116501, "repVotes": 186669, "othVotes": 29906, "totalVotes": 333076, "note": "Party is each candidate's known affiliation at the election; the ballot is nonpartisan, and two candidates of one party can meet in November. Candidates whose affiliation could not be established count as other", "source": "Nebraska SoS canvass (party = known affiliation; NE ballot is nonpartisan)" },
    { "year": 2012, "type": "Senate", "note": "Unicameral", "source": "Nebraska SoS canvass (party = known affiliation; NE ballot is nonpartisan)" }
  ],
  "Nevada": [
    { "year": 2024, "type": "House", "freq": 2, "demSeats": 27, "repSeats": 15, "othSeats": 0, "totalSeats": 42, "demSeatsWon": 27, "repSeatsWon": 15, "othSeatsWon": 0, "seatsUp": 42, "demPct": 45.6, "repPct": 53.1, "othPct": 1.3, "demVotes": 614258, "repVotes": 714498, "othVotes": 16951, "totalVotes": 1345707, "note": "218 precinct rows redacted in source 218 precinct rows redacted in source", "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2024, "type": "Senate", "freq": 2, "demSeats": 13, "repSeats": 8, "othSeats": 0, "totalSeats": 21, "demSeatsWon": 6, "repSeatsWon": 4, "othSeatsWon": 0, "seatsUp": 10, "demPct": 49.2, "repPct": 50.1, "othPct": 0.6, "demVotes": 320431, "repVotes": 326441, "othVotes": 4093, "totalVotes": 650965, "note": "113 precinct rows redacted in source 113 precinct rows redacted in source", "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2022, "type": "House", "freq": 2, "demSeats": 28, "repSeats": 14, "othSeats": 0, "totalSeats": 42, "demSeatsWon": 28, "repSeatsWon": 14, "othSeatsWon": 0, "seatsUp": 42, "demPct": 41.7, "repPct": 56.3, "othPct": 2, "demVotes": 397353, "repVotes": 536798, "othVotes": 18907, "totalVotes": 953058, "source": "Klarner SLERS 1967-2022" },
    { "year": 2022, "type": "Senate", "freq": 2, "demSeats": 13, "repSeats": 8, "othSeats": 0, "totalSeats": 21, "demSeatsWon": 7, "repSeatsWon": 4, "othSeatsWon": 0, "seatsUp": 11, "demPct": 39.7, "repPct": 60.3, "othPct": 0, "demVotes": 201014, "repVotes": 305930, "othVotes": 0, "totalVotes": 506944, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "House", "freq": 2, "demSeats": 26, "repSeats": 16, "othSeats": 0, "totalSeats": 42, "demSeatsWon": 26, "repSeatsWon": 16, "othSeatsWon": 0, "seatsUp": 42, "demPct": 46.7, "repPct": 52.1, "othPct": 1.1, "demVotes": 581197, "repVotes": 648120, "othVotes": 14069, "totalVotes": 1243386, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "Senate", "freq": 2, "demSeats": 12, "repSeats": 9, "othSeats": 0, "totalSeats": 21, "demSeatsWon": 6, "repSeatsWon": 4, "othSeatsWon": 0, "seatsUp": 10, "demPct": 56.4, "repPct": 41.1, "othPct": 2.5, "demVotes": 321290, "repVotes": 234367, "othVotes": 14387, "totalVotes": 570044, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "House", "freq": 2, "demSeats": 29, "repSeats": 13, "othSeats": 0, "totalSeats": 42, "demSeatsWon": 29, "repSeatsWon": 13, "othSeatsWon": 0, "seatsUp": 42, "demPct": 51.5, "repPct": 46.1, "othPct": 2.4, "demVotes": 466416, "repVotes": 417116, "othVotes": 21776, "totalVotes": 905308, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "Senate", "freq": 2, "demSeats": 13, "repSeats": 8, "othSeats": 0, "totalSeats": 21, "demSeatsWon": 6, "repSeatsWon": 5, "othSeatsWon": 0, "seatsUp": 11, "demPct": 50.2, "repPct": 47.5, "othPct": 2.2, "demVotes": 255036, "repVotes": 241431, "othVotes": 11415, "totalVotes": 507882, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "House", "freq": 2, "demSeats": 27, "repSeats": 15, "othSeats": 0, "totalSeats": 42, "demSeatsWon": 27, "repSeatsWon": 15, "othSeatsWon": 0, "seatsUp": 42, "demPct": 45.5, "repPct": 52.6, "othPct": 1.9, "demVotes": 461910, "repVotes": 533887, "othVotes": 19781, "totalVotes": 1015578, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "Senate", "freq": 2, "demSeats": 11, "repSeats": 10, "othSeats": 0, "totalSeats": 21, "demSeatsWon": 8, "repSeatsWon": 3, "othSeatsWon": 0, "seatsUp": 11, "demPct": 51.9, "repPct": 41.7, "othPct": 6.4, "demVotes": 271523, "repVotes": 217829, "othVotes": 33642, "totalVotes": 522994, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "House", "freq": 2, "demSeats": 17, "repSeats": 25, "othSeats": 0, "totalSeats": 42, "demSeatsWon": 17, "repSeatsWon": 25, "othSeatsWon": 0, "seatsUp": 42, "demPct": 35.1, "repPct": 58.8, "othPct": 6.1, "demVotes": 178040, "repVotes": 298613, "othVotes": 30987, "totalVotes": 507640, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "Senate", "freq": 2, "demSeats": 10, "repSeats": 11, "othSeats": 0, "totalSeats": 21, "demSeatsWon": 4, "repSeatsWon": 7, "othSeatsWon": 0, "seatsUp": 11, "demPct": 32.7, "repPct": 64.1, "othPct": 3.2, "demVotes": 91244, "repVotes": 179010, "othVotes": 8858, "totalVotes": 279112, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "House", "freq": 2, "demSeats": 27, "repSeats": 15, "othSeats": 0, "totalSeats": 42, "demSeatsWon": 27, "repSeatsWon": 15, "othSeatsWon": 0, "seatsUp": 42, "demPct": 48.8, "repPct": 50.3, "othPct": 0.9, "demVotes": 441929, "repVotes": 455576, "othVotes": 7842, "totalVotes": 905347, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "Senate", "freq": 2, "demSeats": 11, "repSeats": 10, "othSeats": 0, "totalSeats": 21, "demSeatsWon": 8, "repSeatsWon": 4, "othSeatsWon": 0, "seatsUp": 12, "demPct": 55.1, "repPct": 40.8, "othPct": 4.1, "demVotes": 292296, "repVotes": 216441, "othVotes": 21896, "totalVotes": 530633, "source": "Klarner SLERS 1967-2022" }
  ],
  "New Hampshire": [
    { "year": 2024, "type": "House", "freq": 2, "demSeats": 178, "repSeats": 222, "othSeats": 0, "totalSeats": 400, "demSeatsWon": 178, "repSeatsWon": 222, "othSeatsWon": 0, "seatsUp": 400, "demPct": 48.7, "repPct": 51.1, "othPct": 0.2, "demVotes": 1305474, "repVotes": 1367667, "othVotes": 5062, "totalVotes": 2678203, "source": "MEDSL State Precinct-Level Returns 2024; recounts and Hillsborough 15 from the Secretary of State returns" },
    { "year": 2024, "type": "Senate", "freq": 2, "demSeats": 8, "repSeats": 16, "othSeats": 0, "totalSeats": 24, "demSeatsWon": 8, "repSeatsWon": 16, "othSeatsWon": 0, "seatsUp": 24, "demPct": 48.6, "repPct": 51.3, "othPct": 0.1, "demVotes": 381716, "repVotes": 403116, "othVotes": 570, "totalVotes": 785402, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2022, "type": "House", "freq": 2, "demSeats": 199, "repSeats": 201, "othSeats": 0, "totalSeats": 400, "demSeatsWon": 199, "repSeatsWon": 201, "othSeatsWon": 0, "seatsUp": 400, "demPct": 50.8, "repPct": 48.7, "othPct": 0.5, "demVotes": 1096536, "repVotes": 1050679, "othVotes": 11294, "totalVotes": 2158509, "source": "New Hampshire SoS 2022 results (election database export, per-district); Rockingham 13 and 16 from the Secretary of State return" },
    { "year": 2022, "type": "Senate", "freq": 2, "demSeats": 10, "repSeats": 14, "othSeats": 0, "totalSeats": 24, "demSeatsWon": 10, "repSeatsWon": 14, "othSeatsWon": 0, "seatsUp": 24, "demPct": 50.5, "repPct": 49.5, "othPct": 0, "demVotes": 299382, "repVotes": 293299, "othVotes": 0, "totalVotes": 592681, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "House", "freq": 2, "demSeats": 187, "repSeats": 213, "othSeats": 0, "totalSeats": 400, "demSeatsWon": 187, "repSeatsWon": 213, "othSeatsWon": 0, "seatsUp": 400, "demPct": 48.7, "repPct": 51.2, "othPct": 0.1, "demVotes": 1308278, "repVotes": 1375161, "othVotes": 3192, "totalVotes": 2686631, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "Senate", "freq": 2, "demSeats": 10, "repSeats": 14, "othSeats": 0, "totalSeats": 24, "demSeatsWon": 10, "repSeatsWon": 14, "othSeatsWon": 0, "seatsUp": 24, "demPct": 49.8, "repPct": 50.2, "othPct": 0, "demVotes": 381223, "repVotes": 384138, "othVotes": 0, "totalVotes": 765361, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "House", "freq": 2, "demSeats": 234, "repSeats": 166, "othSeats": 0, "totalSeats": 400, "demSeatsWon": 233, "repSeatsWon": 167, "othSeatsWon": 0, "seatsUp": 400, "demPct": 53, "repPct": 46.4, "othPct": 0.6, "demVotes": 1015529, "repVotes": 889214, "othVotes": 10784, "totalVotes": 1915527, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "Senate", "freq": 2, "demSeats": 14, "repSeats": 10, "othSeats": 0, "totalSeats": 24, "demSeatsWon": 14, "repSeatsWon": 10, "othSeatsWon": 0, "seatsUp": 24, "demPct": 53.9, "repPct": 46.1, "othPct": 0, "demVotes": 296608, "repVotes": 253434, "othVotes": 0, "totalVotes": 550042, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "House", "freq": 2, "demSeats": 173, "repSeats": 227, "othSeats": 0, "totalSeats": 400, "demSeatsWon": 176, "repSeatsWon": 224, "othSeatsWon": 0, "seatsUp": 400, "demPct": 47, "repPct": 52.7, "othPct": 0.2, "demVotes": 1029599, "repVotes": 1154827, "othVotes": 5213, "totalVotes": 2189639, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "Senate", "freq": 2, "demSeats": 10, "repSeats": 14, "othSeats": 0, "totalSeats": 24, "demSeatsWon": 10, "repSeatsWon": 14, "othSeatsWon": 0, "seatsUp": 24, "demPct": 49.7, "repPct": 50.3, "othPct": 0, "demVotes": 342052, "repVotes": 346474, "othVotes": 0, "totalVotes": 688526, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "House", "freq": 2, "demSeats": 160, "repSeats": 239, "othSeats": 1, "totalSeats": 400, "demSeatsWon": 160, "repSeatsWon": 239, "othSeatsWon": 1, "seatsUp": 400, "demPct": 43.3, "repPct": 56, "othPct": 0.8, "demVotes": 675406, "repVotes": 873468, "othVotes": 11850, "totalVotes": 1560724, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "Senate", "freq": 2, "demSeats": 10, "repSeats": 14, "othSeats": 0, "totalSeats": 24, "demSeatsWon": 10, "repSeatsWon": 14, "othSeatsWon": 0, "seatsUp": 24, "demPct": 50.3, "repPct": 49.7, "othPct": 0, "demVotes": 233544, "repVotes": 230950, "othVotes": 0, "totalVotes": 464494, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "House", "freq": 2, "demSeats": 221, "repSeats": 179, "othSeats": 0, "totalSeats": 400, "demSeatsWon": 221, "repSeatsWon": 179, "othSeatsWon": 0, "seatsUp": 400, "demPct": 48.9, "repPct": 50.6, "othPct": 0.5, "demVotes": 1038985, "repVotes": 1076497, "othVotes": 9994, "totalVotes": 2125476, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "Senate", "freq": 2, "demSeats": 11, "repSeats": 13, "othSeats": 0, "totalSeats": 24, "demSeatsWon": 11, "repSeatsWon": 13, "othSeatsWon": 0, "seatsUp": 24, "demPct": 50.6, "repPct": 48.6, "othPct": 0.8, "demVotes": 325063, "repVotes": 312407, "othVotes": 4844, "totalVotes": 642314, "source": "Klarner SLERS 1967-2022" }
  ],
  "New Jersey": [
    { "year": 2025, "type": "House", "freq": 2, "demSeats": 57, "repSeats": 23, "othSeats": 0, "totalSeats": 80, "demSeatsWon": 57, "repSeatsWon": 23, "othSeatsWon": 0, "seatsUp": 80, "demPct": 57.8, "repPct": 42.1, "othPct": 0.1, "demVotes": 3570461, "repVotes": 2602318, "othVotes": 6362, "totalVotes": 6179141, "source": "Wikipedia district tables" },
    { "year": 2023, "type": "House", "freq": 2, "demSeats": 52, "repSeats": 28, "othSeats": 0, "totalSeats": 80, "demSeatsWon": 52, "repSeatsWon": 28, "othSeatsWon": 0, "seatsUp": 80, "demPct": 54.6, "repPct": 44.9, "othPct": 0.5, "demVotes": 1804047, "repVotes": 1485075, "othVotes": 15456, "totalVotes": 3304578, "note": "infobox lists major parties only; third-party vote not included", "source": "New Jersey Division of Elections 2023 official results (per-district)" },
    { "year": 2023, "type": "Senate", "freq": 2, "demSeats": 25, "repSeats": 15, "othSeats": 0, "totalSeats": 40, "demSeatsWon": 25, "repSeatsWon": 15, "othSeatsWon": 0, "seatsUp": 40, "demPct": 54.2, "repPct": 45.4, "othPct": 0.4, "demVotes": 922947, "repVotes": 772680, "othVotes": 6826, "totalVotes": 1702453, "source": "Wikipedia district tables; SD1 from the Department of State official list" },
    { "year": 2021, "type": "House", "freq": 2, "demSeats": 46, "repSeats": 34, "othSeats": 0, "totalSeats": 80, "demSeatsWon": 46, "repSeatsWon": 34, "othSeatsWon": 0, "seatsUp": 80, "demPct": 51.7, "repPct": 48.3, "othPct": 0, "demVotes": 2521259, "repVotes": 2351564, "othVotes": 0, "totalVotes": 4872823, "source": "Klarner SLERS 1967-2022" },
    { "year": 2021, "type": "Senate", "freq": 4, "demSeats": 24, "repSeats": 16, "othSeats": 0, "totalSeats": 40, "demSeatsWon": 24, "repSeatsWon": 16, "othSeatsWon": 0, "seatsUp": 40, "demPct": 52, "repPct": 48, "othPct": 0, "demVotes": 1296465, "repVotes": 1199006, "othVotes": 0, "totalVotes": 2495471, "source": "Klarner SLERS 1967-2022" },
    { "year": 2019, "type": "House", "freq": 2, "demSeats": 52, "repSeats": 28, "othSeats": 0, "totalSeats": 80, "demSeatsWon": 52, "repSeatsWon": 28, "othSeatsWon": 0, "seatsUp": 80, "demPct": 55.5, "repPct": 44.3, "othPct": 0.2, "demVotes": 1644511, "repVotes": 1312732, "othVotes": 5263, "totalVotes": 2962506, "source": "Klarner SLERS 1967-2022" },
    { "year": 2017, "type": "House", "freq": 2, "demSeats": 54, "repSeats": 26, "othSeats": 0, "totalSeats": 80, "demSeatsWon": 54, "repSeatsWon": 26, "othSeatsWon": 0, "seatsUp": 80, "demPct": 58.3, "repPct": 41.5, "othPct": 0.2, "demVotes": 2266879, "repVotes": 1613865, "othVotes": 6263, "totalVotes": 3887007, "source": "Klarner SLERS 1967-2022" },
    { "year": 2017, "type": "Senate", "freq": 4, "demSeats": 25, "repSeats": 15, "othSeats": 0, "totalSeats": 40, "demSeatsWon": 25, "repSeatsWon": 15, "othSeatsWon": 0, "seatsUp": 40, "demPct": 59.2, "repPct": 40.8, "othPct": 0, "demVotes": 1177295, "repVotes": 810543, "othVotes": 0, "totalVotes": 1987838, "source": "Klarner SLERS 1967-2022" },
    { "year": 2015, "type": "House", "freq": 2, "demSeats": 52, "repSeats": 28, "othSeats": 0, "totalSeats": 80, "demSeatsWon": 52, "repSeatsWon": 28, "othSeatsWon": 0, "seatsUp": 80, "demPct": 53.5, "repPct": 46.1, "othPct": 0.5, "demVotes": 1111320, "repVotes": 958085, "othVotes": 9414, "totalVotes": 2078819, "source": "Klarner SLERS 1967-2022" },
    { "year": 2013, "type": "House", "freq": 2, "demSeats": 48, "repSeats": 32, "othSeats": 0, "totalSeats": 80, "demSeatsWon": 48, "repSeatsWon": 32, "othSeatsWon": 0, "seatsUp": 80, "demPct": 48.3, "repPct": 51.3, "othPct": 0.4, "demVotes": 1793523, "repVotes": 1907330, "othVotes": 13635, "totalVotes": 3714488, "source": "Klarner SLERS 1967-2022" },
    { "year": 2013, "type": "Senate", "freq": 4, "demSeats": 24, "repSeats": 16, "othSeats": 0, "totalSeats": 40, "demSeatsWon": 24, "repSeatsWon": 16, "othSeatsWon": 0, "seatsUp": 40, "demPct": 48.3, "repPct": 51.4, "othPct": 0.3, "demVotes": 927451, "repVotes": 988214, "othVotes": 5577, "totalVotes": 1921242, "source": "Klarner SLERS 1967-2022" }
  ],
  "New Mexico": [
    { "year": 2024, "type": "House", "freq": 2, "demSeats": 44, "repSeats": 26, "othSeats": 0, "totalSeats": 70, "demSeatsWon": 44, "repSeatsWon": 26, "othSeatsWon": 0, "seatsUp": 70, "demPct": 55, "repPct": 44.6, "othPct": 0.4, "demVotes": 431265, "repVotes": 349661, "othVotes": 3298, "totalVotes": 784224, "note": "infobox lists major parties only; third-party vote not included", "source": "New Mexico SoS 2024 General State Canvass (per-district)" },
    { "year": 2024, "type": "Senate", "freq": 4, "demSeats": 26, "repSeats": 16, "othSeats": 0, "totalSeats": 42, "demSeatsWon": 26, "repSeatsWon": 16, "othSeatsWon": 0, "seatsUp": 42, "demPct": 58.6, "repPct": 41.4, "othPct": 0, "demVotes": 448818, "repVotes": 317141, "othVotes": 0, "totalVotes": 765959, "note": "infobox lists major parties only; third-party vote not included", "source": "New Mexico SoS 2024 General State Canvass (per-district)" },
    { "year": 2022, "type": "House", "freq": 2, "demSeats": 45, "repSeats": 25, "othSeats": 0, "totalSeats": 70, "demSeatsWon": 45, "repSeatsWon": 25, "othSeatsWon": 0, "seatsUp": 70, "demPct": 54.9, "repPct": 43.4, "othPct": 1.8, "demVotes": 349965, "repVotes": 276510, "othVotes": 11161, "totalVotes": 637636, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "House", "freq": 2, "demSeats": 44, "repSeats": 25, "othSeats": 1, "totalSeats": 70, "demSeatsWon": 44, "repSeatsWon": 25, "othSeatsWon": 1, "seatsUp": 70, "demPct": 51.9, "repPct": 46.7, "othPct": 1.4, "demVotes": 437291, "repVotes": 393801, "othVotes": 12114, "totalVotes": 843206, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "Senate", "freq": 4, "demSeats": 27, "repSeats": 15, "othSeats": 0, "totalSeats": 42, "demSeatsWon": 27, "repSeatsWon": 15, "othSeatsWon": 0, "seatsUp": 42, "demPct": 51.9, "repPct": 48.1, "othPct": 0, "demVotes": 446213, "repVotes": 413289, "othVotes": 0, "totalVotes": 859502, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "House", "freq": 2, "demSeats": 46, "repSeats": 24, "othSeats": 0, "totalSeats": 70, "demSeatsWon": 46, "repSeatsWon": 24, "othSeatsWon": 0, "seatsUp": 70, "demPct": 57.9, "repPct": 39.2, "othPct": 2.8, "demVotes": 363160, "repVotes": 245820, "othVotes": 17813, "totalVotes": 626793, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "House", "freq": 2, "demSeats": 38, "repSeats": 32, "othSeats": 0, "totalSeats": 70, "demSeatsWon": 38, "repSeatsWon": 32, "othSeatsWon": 0, "seatsUp": 70, "demPct": 54.2, "repPct": 45.2, "othPct": 0.7, "demVotes": 365713, "repVotes": 304989, "othVotes": 4629, "totalVotes": 675331, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "Senate", "freq": 4, "demSeats": 26, "repSeats": 16, "othSeats": 0, "totalSeats": 42, "demSeatsWon": 26, "repSeatsWon": 16, "othSeatsWon": 0, "seatsUp": 42, "demPct": 59.6, "repPct": 40.4, "othPct": 0, "demVotes": 399912, "repVotes": 271028, "othVotes": 0, "totalVotes": 670940, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "House", "freq": 2, "demSeats": 33, "repSeats": 37, "othSeats": 0, "totalSeats": 70, "demSeatsWon": 33, "repSeatsWon": 37, "othSeatsWon": 0, "seatsUp": 70, "demPct": 50.5, "repPct": 48, "othPct": 1.5, "demVotes": 226538, "repVotes": 215079, "othVotes": 6630, "totalVotes": 448247, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "House", "freq": 2, "demSeats": 38, "repSeats": 32, "othSeats": 0, "totalSeats": 70, "demSeatsWon": 38, "repSeatsWon": 32, "othSeatsWon": 0, "seatsUp": 70, "demPct": 50.4, "repPct": 48.6, "othPct": 0.9, "demVotes": 337158, "repVotes": 325277, "othVotes": 6192, "totalVotes": 668627, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "Senate", "freq": 4, "demSeats": 25, "repSeats": 17, "othSeats": 0, "totalSeats": 42, "demSeatsWon": 25, "repSeatsWon": 17, "othSeatsWon": 0, "seatsUp": 42, "demPct": 57.1, "repPct": 41.1, "othPct": 1.8, "demVotes": 380509, "repVotes": 273677, "othVotes": 11899, "totalVotes": 666085, "source": "Klarner SLERS 1967-2022" }
  ],
  "New York": [
    { "year": 2024, "type": "House", "freq": 2, "demSeats": 103, "repSeats": 47, "othSeats": 0, "totalSeats": 150, "demSeatsWon": 103, "repSeatsWon": 47, "othSeatsWon": 0, "seatsUp": 150, "demPct": 57.5, "repPct": 41.8, "othPct": 0.8, "demVotes": 4173146, "repVotes": 3032047, "othVotes": 55314, "totalVotes": 7260507, "note": "Fusion rule: a candidate's votes on every party line count for that candidate's party.", "source": "New York State Board of Elections 2024 canvass" },
    { "year": 2024, "type": "Senate", "freq": 2, "demSeats": 41, "repSeats": 22, "othSeats": 0, "totalSeats": 63, "demSeatsWon": 41, "repSeatsWon": 22, "othSeatsWon": 0, "seatsUp": 63, "demPct": 54.2, "repPct": 44.9, "othPct": 0.9, "demVotes": 4032283, "repVotes": 3337262, "othVotes": 68676, "totalVotes": 7438221, "note": "Fusion rule: a candidate's votes on every party line count for that candidate's party.", "source": "New York State Board of Elections 2024 canvass" },
    { "year": 2022, "type": "House", "freq": 2, "demSeats": 102, "repSeats": 48, "othSeats": 0, "totalSeats": 150, "demSeatsWon": 102, "repSeatsWon": 48, "othSeatsWon": 0, "seatsUp": 150, "demPct": 54.2, "repPct": 45.3, "othPct": 0.5, "demVotes": 2905746, "repVotes": 2425819, "othVotes": 26193, "totalVotes": 5357758, "source": "Klarner SLERS 1967-2022" },
    { "year": 2022, "type": "Senate", "freq": 2, "demSeats": 42, "repSeats": 21, "othSeats": 0, "totalSeats": 63, "demSeatsWon": 42, "repSeatsWon": 21, "othSeatsWon": 0, "seatsUp": 63, "demPct": 53.6, "repPct": 45.7, "othPct": 0.7, "demVotes": 2920112, "repVotes": 2487386, "othVotes": 37156, "totalVotes": 5444654, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "House", "freq": 2, "demSeats": 105, "repSeats": 43, "othSeats": 2, "totalSeats": 150, "demSeatsWon": 106, "repSeatsWon": 43, "othSeatsWon": 1, "seatsUp": 150, "demPct": 62.5, "repPct": 36.5, "othPct": 1, "demVotes": 4787610, "repVotes": 2793454, "othVotes": 74698, "totalVotes": 7655762, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "Senate", "freq": 2, "demSeats": 43, "repSeats": 20, "othSeats": 0, "totalSeats": 63, "demSeatsWon": 43, "repSeatsWon": 20, "othSeatsWon": 0, "seatsUp": 63, "demPct": 61, "repPct": 38.6, "othPct": 0.4, "demVotes": 4751768, "repVotes": 3007411, "othVotes": 32170, "totalVotes": 7791349, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "House", "freq": 2, "demSeats": 106, "repSeats": 43, "othSeats": 1, "totalSeats": 150, "demSeatsWon": 107, "repSeatsWon": 43, "othSeatsWon": 0, "seatsUp": 150, "demPct": 66, "repPct": 33.3, "othPct": 0.8, "demVotes": 3705353, "repVotes": 1867251, "othVotes": 42373, "totalVotes": 5614977, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "Senate", "freq": 2, "demSeats": 40, "repSeats": 23, "othSeats": 0, "totalSeats": 63, "demSeatsWon": 39, "repSeatsWon": 23, "othSeatsWon": 1, "seatsUp": 63, "demPct": 58.9, "repPct": 39.3, "othPct": 1.8, "demVotes": 3399074, "repVotes": 2270510, "othVotes": 105642, "totalVotes": 5775226, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "House", "freq": 2, "demSeats": 106, "repSeats": 43, "othSeats": 1, "totalSeats": 150, "demSeatsWon": 107, "repSeatsWon": 43, "othSeatsWon": 0, "seatsUp": 150, "demPct": 63.3, "repPct": 35.8, "othPct": 0.9, "demVotes": 4184767, "repVotes": 2366157, "othVotes": 60228, "totalVotes": 6611152, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "Senate", "freq": 2, "demSeats": 32, "repSeats": 31, "othSeats": 0, "totalSeats": 63, "demSeatsWon": 32, "repSeatsWon": 31, "othSeatsWon": 0, "seatsUp": 63, "demPct": 55.3, "repPct": 44.2, "othPct": 0.6, "demVotes": 3759304, "repVotes": 3002778, "othVotes": 37437, "totalVotes": 6799519, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "House", "freq": 2, "demSeats": 106, "repSeats": 44, "othSeats": 0, "totalSeats": 150, "demSeatsWon": 106, "repSeatsWon": 44, "othSeatsWon": 0, "seatsUp": 150, "demPct": 54.4, "repPct": 44.3, "othPct": 1.4, "demVotes": 1864583, "repVotes": 1518866, "othVotes": 46931, "totalVotes": 3430380, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "Senate", "freq": 2, "demSeats": 31, "repSeats": 32, "othSeats": 0, "totalSeats": 63, "demSeatsWon": 31, "repSeatsWon": 32, "othSeatsWon": 0, "seatsUp": 63, "demPct": 46.9, "repPct": 51.8, "othPct": 1.3, "demVotes": 1636799, "repVotes": 1810875, "othVotes": 45636, "totalVotes": 3493310, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "House", "freq": 2, "demSeats": 107, "repSeats": 43, "othSeats": 0, "totalSeats": 150, "demSeatsWon": 107, "repSeatsWon": 43, "othSeatsWon": 0, "seatsUp": 150, "demPct": 64.9, "repPct": 34, "othPct": 1.1, "demVotes": 3843176, "repVotes": 2015989, "othVotes": 62895, "totalVotes": 5922060, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "Senate", "freq": 2, "demSeats": 33, "repSeats": 30, "othSeats": 0, "totalSeats": 63, "demSeatsWon": 33, "repSeatsWon": 30, "othSeatsWon": 0, "seatsUp": 63, "demPct": 55.3, "repPct": 43.2, "othPct": 1.5, "demVotes": 3327575, "repVotes": 2602277, "othVotes": 90635, "totalVotes": 6020487, "source": "Klarner SLERS 1967-2022" }
  ],
  "North Carolina": [
    { "year": 2024, "type": "House", "freq": 2, "demSeats": 49, "repSeats": 71, "othSeats": 0, "totalSeats": 120, "demSeatsWon": 49, "repSeatsWon": 71, "othSeatsWon": 0, "seatsUp": 120, "demPct": 51.2, "repPct": 47.5, "othPct": 1.3, "demVotes": 2721993, "repVotes": 2527128, "othVotes": 68600, "totalVotes": 5317721, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2024, "type": "Senate", "freq": 2, "demSeats": 20, "repSeats": 30, "othSeats": 0, "totalSeats": 50, "demSeatsWon": 20, "repSeatsWon": 30, "othSeatsWon": 0, "seatsUp": 50, "demPct": 50.2, "repPct": 48, "othPct": 1.8, "demVotes": 2718657, "repVotes": 2601098, "othVotes": 100159, "totalVotes": 5419914, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2022, "type": "House", "freq": 2, "demSeats": 49, "repSeats": 71, "othSeats": 0, "totalSeats": 120, "demSeatsWon": 49, "repSeatsWon": 71, "othSeatsWon": 0, "seatsUp": 120, "demPct": 42.3, "repPct": 57.4, "othPct": 0.2, "demVotes": 1463299, "repVotes": 1985327, "othVotes": 8108, "totalVotes": 3456734, "source": "Klarner SLERS 1967-2022" },
    { "year": 2022, "type": "Senate", "freq": 2, "demSeats": 20, "repSeats": 30, "othSeats": 0, "totalSeats": 50, "demSeatsWon": 20, "repSeatsWon": 30, "othSeatsWon": 0, "seatsUp": 50, "demPct": 40.8, "repPct": 59.2, "othPct": 0, "demVotes": 1401741, "repVotes": 2030600, "othVotes": 0, "totalVotes": 3432341, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "House", "freq": 2, "demSeats": 51, "repSeats": 69, "othSeats": 0, "totalSeats": 120, "demSeatsWon": 51, "repSeatsWon": 69, "othSeatsWon": 0, "seatsUp": 120, "demPct": 49.3, "repPct": 50.2, "othPct": 0.5, "demVotes": 2583773, "repVotes": 2632672, "othVotes": 26579, "totalVotes": 5243024, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "Senate", "freq": 2, "demSeats": 22, "repSeats": 28, "othSeats": 0, "totalSeats": 50, "demSeatsWon": 22, "repSeatsWon": 28, "othSeatsWon": 0, "seatsUp": 50, "demPct": 48.8, "repPct": 50.6, "othPct": 0.6, "demVotes": 2590590, "repVotes": 2682641, "othVotes": 32295, "totalVotes": 5305526, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "House", "freq": 2, "demSeats": 55, "repSeats": 65, "othSeats": 0, "totalSeats": 120, "demSeatsWon": 55, "repSeatsWon": 65, "othSeatsWon": 0, "seatsUp": 120, "demPct": 50.8, "repPct": 48.5, "othPct": 0.7, "demVotes": 1866432, "repVotes": 1779584, "othVotes": 24508, "totalVotes": 3670524, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "Senate", "freq": 2, "demSeats": 21, "repSeats": 29, "othSeats": 0, "totalSeats": 50, "demSeatsWon": 21, "repSeatsWon": 29, "othSeatsWon": 0, "seatsUp": 50, "demPct": 50.5, "repPct": 49.5, "othPct": 0, "demVotes": 1856678, "repVotes": 1816699, "othVotes": 0, "totalVotes": 3673377, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "House", "freq": 2, "demSeats": 46, "repSeats": 74, "othSeats": 0, "totalSeats": 120, "demSeatsWon": 46, "repSeatsWon": 74, "othSeatsWon": 0, "seatsUp": 120, "demPct": 46.8, "repPct": 52.1, "othPct": 1.1, "demVotes": 1929779, "repVotes": 2150228, "othVotes": 44366, "totalVotes": 4124373, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "Senate", "freq": 2, "demSeats": 15, "repSeats": 35, "othSeats": 0, "totalSeats": 50, "demSeatsWon": 15, "repSeatsWon": 35, "othSeatsWon": 0, "seatsUp": 50, "demPct": 43.5, "repPct": 55.1, "othPct": 1.5, "demVotes": 1823540, "repVotes": 2310287, "othVotes": 61731, "totalVotes": 4195558, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "House", "freq": 2, "demSeats": 46, "repSeats": 74, "othSeats": 0, "totalSeats": 120, "demSeatsWon": 46, "repSeatsWon": 74, "othSeatsWon": 0, "seatsUp": 120, "demPct": 45.4, "repPct": 54.1, "othPct": 0.5, "demVotes": 1145012, "repVotes": 1366479, "othVotes": 12104, "totalVotes": 2523595, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "Senate", "freq": 2, "demSeats": 16, "repSeats": 34, "othSeats": 0, "totalSeats": 50, "demSeatsWon": 16, "repSeatsWon": 34, "othSeatsWon": 0, "seatsUp": 50, "demPct": 45.3, "repPct": 53.8, "othPct": 0.8, "demVotes": 1171085, "repVotes": 1391343, "othVotes": 21703, "totalVotes": 2584131, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "House", "freq": 2, "demSeats": 43, "repSeats": 77, "othSeats": 0, "totalSeats": 120, "demSeatsWon": 43, "repSeatsWon": 77, "othSeatsWon": 0, "seatsUp": 120, "demPct": 48.2, "repPct": 51.3, "othPct": 0.5, "demVotes": 1875038, "repVotes": 1998155, "othVotes": 19455, "totalVotes": 3892648, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "Senate", "freq": 2, "demSeats": 17, "repSeats": 33, "othSeats": 0, "totalSeats": 50, "demSeatsWon": 17, "repSeatsWon": 33, "othSeatsWon": 0, "seatsUp": 50, "demPct": 47.1, "repPct": 52.6, "othPct": 0.3, "demVotes": 1854358, "repVotes": 2072984, "othVotes": 13605, "totalVotes": 3940947, "source": "Klarner SLERS 1967-2022" }
  ],
  "North Dakota": [
    { "year": 2024, "type": "House", "freq": 2, "demSeats": 11, "repSeats": 83, "othSeats": 0, "totalSeats": 94, "demSeatsWon": 3, "repSeatsWon": 43, "othSeatsWon": 0, "seatsUp": 46, "demPct": 22.1, "repPct": 77.1, "othPct": 0.8, "demVotes": 65674, "repVotes": 229328, "othVotes": 2394, "totalVotes": 297396, "source": "MEDSL State Precinct-Level Returns 2024; SD9, 15 and 23 specials from RDH 2024 precinct results" },
    { "year": 2024, "type": "Senate", "freq": 2, "demSeats": 5, "repSeats": 42, "othSeats": 0, "totalSeats": 47, "demSeatsWon": 2, "repSeatsWon": 21, "othSeatsWon": 0, "seatsUp": 23, "demPct": 22.7, "repPct": 75.3, "othPct": 2, "demVotes": 40532, "repVotes": 134438, "othVotes": 3507, "totalVotes": 178477, "source": "MEDSL State Precinct-Level Returns 2024; SD2 from RDH 2024 precinct results (SD9 and 15 specials too)" },
    { "year": 2022, "type": "House", "freq": 2, "demSeats": 12, "repSeats": 82, "othSeats": 0, "totalSeats": 94, "demSeatsWon": 11, "repSeatsWon": 55, "othSeatsWon": 0, "seatsUp": 66, "demPct": 20.6, "repPct": 77.9, "othPct": 1.5, "demVotes": 51959, "repVotes": 196765, "othVotes": 3722, "totalVotes": 252446, "source": "Klarner SLERS 1967-2022" },
    { "year": 2022, "type": "Senate", "freq": 2, "demSeats": 4, "repSeats": 43, "othSeats": 0, "totalSeats": 47, "demSeatsWon": 4, "repSeatsWon": 28, "othSeatsWon": 0, "seatsUp": 32, "demPct": 18.3, "repPct": 79.4, "othPct": 2.2, "demVotes": 27285, "repVotes": 118180, "othVotes": 3312, "totalVotes": 148777, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "House", "freq": 2, "demSeats": 14, "repSeats": 80, "othSeats": 0, "totalSeats": 94, "demSeatsWon": 3, "repSeatsWon": 43, "othSeatsWon": 0, "seatsUp": 46, "demPct": 29.2, "repPct": 70.5, "othPct": 0.3, "demVotes": 86707, "repVotes": 209352, "othVotes": 971, "totalVotes": 297030, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "Senate", "freq": 2, "demSeats": 7, "repSeats": 40, "othSeats": 0, "totalSeats": 47, "demSeatsWon": 1, "repSeatsWon": 22, "othSeatsWon": 0, "seatsUp": 23, "demPct": 26.4, "repPct": 73.6, "othPct": 0, "demVotes": 43774, "repVotes": 122100, "othVotes": 0, "totalVotes": 165874, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "House", "freq": 2, "demSeats": 15, "repSeats": 79, "othSeats": 0, "totalSeats": 94, "demSeatsWon": 11, "repSeatsWon": 37, "othSeatsWon": 0, "seatsUp": 48, "demPct": 34.2, "repPct": 65.8, "othPct": 0, "demVotes": 92187, "repVotes": 177390, "othVotes": 0, "totalVotes": 269577, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "Senate", "freq": 2, "demSeats": 10, "repSeats": 37, "othSeats": 0, "totalSeats": 47, "demSeatsWon": 6, "repSeatsWon": 18, "othSeatsWon": 0, "seatsUp": 24, "demPct": 36.3, "repPct": 62.8, "othPct": 0.9, "demVotes": 57924, "repVotes": 100136, "othVotes": 1392, "totalVotes": 159452, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "House", "freq": 2, "demSeats": 13, "repSeats": 81, "othSeats": 0, "totalSeats": 94, "demSeatsWon": 5, "repSeatsWon": 43, "othSeatsWon": 0, "seatsUp": 48, "demPct": 35.7, "repPct": 64.3, "othPct": 0, "demVotes": 100968, "repVotes": 181768, "othVotes": 0, "totalVotes": 282736, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "Senate", "freq": 2, "demSeats": 9, "repSeats": 38, "othSeats": 0, "totalSeats": 47, "demSeatsWon": 4, "repSeatsWon": 19, "othSeatsWon": 0, "seatsUp": 23, "demPct": 31.7, "repPct": 67.1, "othPct": 1.3, "demVotes": 50867, "repVotes": 107769, "othVotes": 2072, "totalVotes": 160708, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "House", "freq": 2, "demSeats": 23, "repSeats": 71, "othSeats": 0, "totalSeats": 94, "demSeatsWon": 9, "repSeatsWon": 39, "othSeatsWon": 0, "seatsUp": 48, "demPct": 32.7, "repPct": 67.3, "othPct": 0, "demVotes": 67883, "repVotes": 139496, "othVotes": 0, "totalVotes": 207379, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "Senate", "freq": 2, "demSeats": 15, "repSeats": 32, "othSeats": 0, "totalSeats": 47, "demSeatsWon": 5, "repSeatsWon": 19, "othSeatsWon": 0, "seatsUp": 24, "demPct": 34.2, "repPct": 65.8, "othPct": 0, "demVotes": 40580, "repVotes": 77933, "othVotes": 0, "totalVotes": 118513, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "House", "freq": 2, "demSeats": 23, "repSeats": 71, "othSeats": 0, "totalSeats": 94, "demSeatsWon": 14, "repSeatsWon": 36, "othSeatsWon": 0, "seatsUp": 50, "demPct": 41.9, "repPct": 58.1, "othPct": 0, "demVotes": 117588, "repVotes": 162972, "othVotes": 0, "totalVotes": 280560, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "Senate", "freq": 2, "demSeats": 14, "repSeats": 33, "othSeats": 0, "totalSeats": 47, "demSeatsWon": 10, "repSeatsWon": 15, "othSeatsWon": 0, "seatsUp": 25, "demPct": 41.8, "repPct": 58.2, "othPct": 0, "demVotes": 67504, "repVotes": 94142, "othVotes": 0, "totalVotes": 161646, "source": "Klarner SLERS 1967-2022" }
  ],
  "Ohio": [
    { "year": 2024, "type": "House", "freq": 2, "demSeats": 34, "repSeats": 65, "othSeats": 0, "totalSeats": 99, "demSeatsWon": 34, "repSeatsWon": 65, "othSeatsWon": 0, "seatsUp": 99, "demPct": 43, "repPct": 56.5, "othPct": 0.5, "demVotes": 2290035, "repVotes": 3010168, "othVotes": 28376, "totalVotes": 5328579, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2024, "type": "Senate", "freq": 2, "demSeats": 9, "repSeats": 24, "othSeats": 0, "totalSeats": 33, "demSeatsWon": 3, "repSeatsWon": 14, "othSeatsWon": 0, "seatsUp": 17, "demPct": 38, "repPct": 62, "othPct": 0, "demVotes": 1106983, "repVotes": 1807119, "othVotes": 0, "totalVotes": 2914102, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2022, "type": "House", "freq": 2, "demSeats": 32, "repSeats": 67, "othSeats": 0, "totalSeats": 99, "demSeatsWon": 32, "repSeatsWon": 67, "othSeatsWon": 0, "seatsUp": 99, "demPct": 39.9, "repPct": 58.9, "othPct": 1.2, "demVotes": 1540800, "repVotes": 2270293, "othVotes": 46320, "totalVotes": 3857413, "source": "Klarner SLERS 1967-2022" },
    { "year": 2022, "type": "Senate", "freq": 2, "demSeats": 7, "repSeats": 26, "othSeats": 0, "totalSeats": 33, "demSeatsWon": 6, "repSeatsWon": 11, "othSeatsWon": 0, "seatsUp": 17, "demPct": 42.4, "repPct": 57.6, "othPct": 0, "demVotes": 812696, "repVotes": 1105112, "othVotes": 0, "totalVotes": 1917808, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "House", "freq": 2, "demSeats": 35, "repSeats": 64, "othSeats": 0, "totalSeats": 99, "demSeatsWon": 35, "repSeatsWon": 64, "othSeatsWon": 0, "seatsUp": 99, "demPct": 41.9, "repPct": 57.5, "othPct": 0.6, "demVotes": 2286656, "repVotes": 3140083, "othVotes": 35053, "totalVotes": 5461792, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "Senate", "freq": 2, "demSeats": 8, "repSeats": 25, "othSeats": 0, "totalSeats": 33, "demSeatsWon": 1, "repSeatsWon": 15, "othSeatsWon": 0, "seatsUp": 16, "demPct": 38.5, "repPct": 61.5, "othPct": 0, "demVotes": 1097400, "repVotes": 1754433, "othVotes": 0, "totalVotes": 2851833, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "House", "freq": 2, "demSeats": 38, "repSeats": 61, "othSeats": 0, "totalSeats": 99, "demSeatsWon": 38, "repSeatsWon": 61, "othSeatsWon": 0, "seatsUp": 99, "demPct": 48.2, "repPct": 51.6, "othPct": 0.3, "demVotes": 2055572, "repVotes": 2201669, "othVotes": 10768, "totalVotes": 4268009, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "Senate", "freq": 2, "demSeats": 9, "repSeats": 24, "othSeats": 0, "totalSeats": 33, "demSeatsWon": 7, "repSeatsWon": 10, "othSeatsWon": 0, "seatsUp": 17, "demPct": 52.6, "repPct": 47.4, "othPct": 0, "demVotes": 1143327, "repVotes": 1028779, "othVotes": 0, "totalVotes": 2172106, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "House", "freq": 2, "demSeats": 33, "repSeats": 66, "othSeats": 0, "totalSeats": 99, "demSeatsWon": 33, "repSeatsWon": 66, "othSeatsWon": 0, "seatsUp": 99, "demPct": 40.5, "repPct": 58.5, "othPct": 1, "demVotes": 1961329, "repVotes": 2836624, "othVotes": 47947, "totalVotes": 4845900, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "Senate", "freq": 2, "demSeats": 9, "repSeats": 24, "othSeats": 0, "totalSeats": 33, "demSeatsWon": 2, "repSeatsWon": 14, "othSeatsWon": 0, "seatsUp": 16, "demPct": 33.4, "repPct": 66.6, "othPct": 0, "demVotes": 821822, "repVotes": 1640498, "othVotes": 0, "totalVotes": 2462320, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "House", "freq": 2, "demSeats": 34, "repSeats": 65, "othSeats": 0, "totalSeats": 99, "demSeatsWon": 34, "repSeatsWon": 65, "othSeatsWon": 0, "seatsUp": 99, "demPct": 40.8, "repPct": 58, "othPct": 1.2, "demVotes": 1179104, "repVotes": 1677158, "othVotes": 34000, "totalVotes": 2890262, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "Senate", "freq": 2, "demSeats": 10, "repSeats": 23, "othSeats": 0, "totalSeats": 33, "demSeatsWon": 7, "repSeatsWon": 10, "othSeatsWon": 0, "seatsUp": 17, "demPct": 45.6, "repPct": 54.4, "othPct": 0, "demVotes": 630473, "repVotes": 753009, "othVotes": 0, "totalVotes": 1383482, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "House", "freq": 2, "demSeats": 39, "repSeats": 60, "othSeats": 0, "totalSeats": 99, "demSeatsWon": 39, "repSeatsWon": 60, "othSeatsWon": 0, "seatsUp": 99, "demPct": 50.7, "repPct": 48.7, "othPct": 0.5, "demVotes": 2530129, "repVotes": 2430155, "othVotes": 26367, "totalVotes": 4986651, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "Senate", "freq": 2, "demSeats": 10, "repSeats": 23, "othSeats": 0, "totalSeats": 33, "demSeatsWon": 3, "repSeatsWon": 15, "othSeatsWon": 0, "seatsUp": 18, "demPct": 33.8, "repPct": 65.1, "othPct": 1.2, "demVotes": 879985, "repVotes": 1695502, "othVotes": 29974, "totalVotes": 2605461, "source": "Klarner SLERS 1967-2022" }
  ],
  "Oklahoma": [
    { "year": 2024, "type": "House", "freq": 2, "demSeats": 20, "repSeats": 81, "othSeats": 0, "totalSeats": 101, "demSeatsWon": 20, "repSeatsWon": 81, "othSeatsWon": 0, "seatsUp": 101, "demPct": 33.3, "repPct": 61.3, "othPct": 5.3, "demVotes": 163055, "repVotes": 299975, "othVotes": 25929, "totalVotes": 488959, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2024, "type": "Senate", "freq": 2, "demSeats": 8, "repSeats": 40, "othSeats": 0, "totalSeats": 48, "demSeatsWon": 2, "repSeatsWon": 22, "othSeatsWon": 0, "seatsUp": 24, "demPct": 32.6, "repPct": 63.2, "othPct": 4.2, "demVotes": 134291, "repVotes": 259871, "othVotes": 17224, "totalVotes": 411386, "source": "MEDSL State Precinct-Level Returns 2024; SD46 from RDH 2024 precinct results" },
    { "year": 2022, "type": "House", "freq": 2, "demSeats": 20, "repSeats": 81, "othSeats": 0, "totalSeats": 101, "demSeatsWon": 20, "repSeatsWon": 81, "othSeatsWon": 0, "seatsUp": 101, "demPct": 42.4, "repPct": 56, "othPct": 1.6, "demVotes": 148904, "repVotes": 196652, "othVotes": 5477, "totalVotes": 351033, "note": "70 contest(s) missing votes in source", "source": "Klarner SLERS 1967-2022" },
    { "year": 2022, "type": "Senate", "freq": 2, "demSeats": 8, "repSeats": 40, "othSeats": 0, "totalSeats": 48, "demSeatsWon": 6, "repSeatsWon": 18, "othSeatsWon": 0, "seatsUp": 24, "demPct": 39.2, "repPct": 60.8, "othPct": 0, "demVotes": 64821, "repVotes": 100700, "othVotes": 0, "totalVotes": 165521, "note": "17 contest(s) missing votes in source", "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "House", "freq": 2, "demSeats": 19, "repSeats": 82, "othSeats": 0, "totalSeats": 101, "demSeatsWon": 19, "repSeatsWon": 82, "othSeatsWon": 0, "seatsUp": 101, "demPct": 41.2, "repPct": 57.9, "othPct": 0.9, "demVotes": 220180, "repVotes": 309808, "othVotes": 5043, "totalVotes": 535031, "note": "64 contest(s) missing votes in source", "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "Senate", "freq": 2, "demSeats": 9, "repSeats": 39, "othSeats": 0, "totalSeats": 48, "demSeatsWon": 2, "repSeatsWon": 23, "othSeatsWon": 0, "seatsUp": 25, "demPct": 32.1, "repPct": 66.1, "othPct": 1.8, "demVotes": 141809, "repVotes": 292065, "othVotes": 7819, "totalVotes": 441693, "note": "12 contest(s) missing votes in source", "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "House", "freq": 2, "demSeats": 24, "repSeats": 77, "othSeats": 0, "totalSeats": 101, "demSeatsWon": 25, "repSeatsWon": 76, "othSeatsWon": 0, "seatsUp": 101, "demPct": 40.4, "repPct": 59.2, "othPct": 0.4, "demVotes": 353969, "repVotes": 519125, "othVotes": 3119, "totalVotes": 876213, "note": "28 contest(s) missing votes in source", "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "Senate", "freq": 2, "demSeats": 9, "repSeats": 39, "othSeats": 0, "totalSeats": 48, "demSeatsWon": 7, "repSeatsWon": 17, "othSeatsWon": 0, "seatsUp": 24, "demPct": 39.4, "repPct": 58.9, "othPct": 1.7, "demVotes": 181616, "repVotes": 271433, "othVotes": 7783, "totalVotes": 460832, "note": "5 contest(s) missing votes in source", "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "House", "freq": 2, "demSeats": 26, "repSeats": 75, "othSeats": 0, "totalSeats": 101, "demSeatsWon": 26, "repSeatsWon": 75, "othSeatsWon": 0, "seatsUp": 101, "demPct": 37.5, "repPct": 60.2, "othPct": 2.3, "demVotes": 391195, "repVotes": 628950, "othVotes": 24414, "totalVotes": 1044559, "note": "28 contest(s) missing votes in source", "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "Senate", "freq": 2, "demSeats": 6, "repSeats": 42, "othSeats": 0, "totalSeats": 48, "demSeatsWon": 1, "repSeatsWon": 24, "othSeatsWon": 0, "seatsUp": 25, "demPct": 31.5, "repPct": 63.7, "othPct": 4.8, "demVotes": 189353, "repVotes": 382653, "othVotes": 29042, "totalVotes": 601048, "note": "6 contest(s) missing votes in source", "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "House", "freq": 2, "demSeats": 29, "repSeats": 72, "othSeats": 0, "totalSeats": 101, "demSeatsWon": 29, "repSeatsWon": 72, "othSeatsWon": 0, "seatsUp": 101, "demPct": 41, "repPct": 57.8, "othPct": 1.2, "demVotes": 122085, "repVotes": 172285, "othVotes": 3575, "totalVotes": 297945, "note": "65 contest(s) missing votes in source", "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "Senate", "freq": 2, "demSeats": 8, "repSeats": 40, "othSeats": 0, "totalSeats": 48, "demSeatsWon": 4, "repSeatsWon": 21, "othSeatsWon": 0, "seatsUp": 25, "demPct": 42.2, "repPct": 56.8, "othPct": 1, "demVotes": 83675, "repVotes": 112550, "othVotes": 1925, "totalVotes": 198150, "note": "13 contest(s) missing votes in source", "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "House", "freq": 2, "demSeats": 29, "repSeats": 72, "othSeats": 0, "totalSeats": 101, "demSeatsWon": 29, "repSeatsWon": 72, "othSeatsWon": 0, "seatsUp": 101, "demPct": 43.3, "repPct": 56.7, "othPct": 0, "demVotes": 190789, "repVotes": 249708, "othVotes": 0, "totalVotes": 440497, "note": "67 contest(s) missing votes in source", "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "Senate", "freq": 2, "demSeats": 12, "repSeats": 36, "othSeats": 0, "totalSeats": 48, "demSeatsWon": 5, "repSeatsWon": 19, "othSeatsWon": 0, "seatsUp": 24, "demPct": 41.2, "repPct": 54.8, "othPct": 3.9, "demVotes": 134010, "repVotes": 178109, "othVotes": 12789, "totalVotes": 324908, "note": "12 contest(s) missing votes in source", "source": "Klarner SLERS 1967-2022" }
  ],
  "Oregon": [
    { "year": 2024, "type": "House", "freq": 2, "demSeats": 36, "repSeats": 24, "othSeats": 0, "totalSeats": 60, "demSeatsWon": 36, "repSeatsWon": 24, "othSeatsWon": 0, "seatsUp": 60, "demPct": 55.2, "repPct": 43, "othPct": 1.8, "demVotes": 1091491, "repVotes": 850882, "othVotes": 35380, "totalVotes": 1977753, "source": "Wikipedia district tables; HD9 from RDH 2024 precinct results" },
    { "year": 2024, "type": "Senate", "freq": 2, "demSeats": 18, "repSeats": 12, "othSeats": 0, "totalSeats": 30, "demSeatsWon": 7, "repSeatsWon": 8, "othSeatsWon": 0, "seatsUp": 15, "demPct": 49.9, "repPct": 46.8, "othPct": 3.3, "demVotes": 511377, "repVotes": 479821, "othVotes": 33571, "totalVotes": 1024769, "source": "Wikipedia district tables" },
    { "year": 2022, "type": "House", "freq": 2, "demSeats": 35, "repSeats": 25, "othSeats": 0, "totalSeats": 60, "demSeatsWon": 35, "repSeatsWon": 25, "othSeatsWon": 0, "seatsUp": 60, "demPct": 52.1, "repPct": 47.5, "othPct": 0.4, "demVotes": 965134, "repVotes": 878922, "othVotes": 7063, "totalVotes": 1851119, "source": "Klarner SLERS 1967-2022" },
    { "year": 2022, "type": "Senate", "freq": 2, "demSeats": 17, "repSeats": 12, "othSeats": 1, "totalSeats": 30, "demSeatsWon": 12, "repSeatsWon": 4, "othSeatsWon": 0, "seatsUp": 16, "demPct": 56, "repPct": 42.5, "othPct": 1.5, "demVotes": 541552, "repVotes": 410487, "othVotes": 14894, "totalVotes": 966933, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "House", "freq": 2, "demSeats": 37, "repSeats": 23, "othSeats": 0, "totalSeats": 60, "demSeatsWon": 37, "repSeatsWon": 23, "othSeatsWon": 0, "seatsUp": 60, "demPct": 55.4, "repPct": 43.9, "othPct": 0.7, "demVotes": 1209550, "repVotes": 958075, "othVotes": 14288, "totalVotes": 2181913, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "Senate", "freq": 2, "demSeats": 18, "repSeats": 12, "othSeats": 0, "totalSeats": 30, "demSeatsWon": 7, "repSeatsWon": 9, "othSeatsWon": 0, "seatsUp": 16, "demPct": 54.9, "repPct": 45.1, "othPct": 0, "demVotes": 628347, "repVotes": 516030, "othVotes": 0, "totalVotes": 1144377, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "House", "freq": 2, "demSeats": 38, "repSeats": 22, "othSeats": 0, "totalSeats": 60, "demSeatsWon": 38, "repSeatsWon": 22, "othSeatsWon": 0, "seatsUp": 60, "demPct": 57.4, "repPct": 40, "othPct": 2.6, "demVotes": 960817, "repVotes": 669919, "othVotes": 43930, "totalVotes": 1674666, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "Senate", "freq": 2, "demSeats": 18, "repSeats": 12, "othSeats": 0, "totalSeats": 30, "demSeatsWon": 11, "repSeatsWon": 6, "othSeatsWon": 0, "seatsUp": 17, "demPct": 59.9, "repPct": 39, "othPct": 1.1, "demVotes": 564247, "repVotes": 367063, "othVotes": 10637, "totalVotes": 941947, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "House", "freq": 2, "demSeats": 35, "repSeats": 25, "othSeats": 0, "totalSeats": 60, "demSeatsWon": 35, "repSeatsWon": 25, "othSeatsWon": 0, "seatsUp": 60, "demPct": 50.7, "repPct": 43.4, "othPct": 5.9, "demVotes": 885226, "repVotes": 758732, "othVotes": 102939, "totalVotes": 1746897, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "Senate", "freq": 2, "demSeats": 17, "repSeats": 13, "othSeats": 0, "totalSeats": 30, "demSeatsWon": 7, "repSeatsWon": 9, "othSeatsWon": 0, "seatsUp": 16, "demPct": 51.7, "repPct": 45, "othPct": 3.4, "demVotes": 472871, "repVotes": 411466, "othVotes": 30677, "totalVotes": 915014, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "House", "freq": 2, "demSeats": 35, "repSeats": 25, "othSeats": 0, "totalSeats": 60, "demSeatsWon": 35, "repSeatsWon": 25, "othSeatsWon": 0, "seatsUp": 60, "demPct": 51.7, "repPct": 44.9, "othPct": 3.5, "demVotes": 659903, "repVotes": 572673, "othVotes": 44211, "totalVotes": 1276787, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "Senate", "freq": 2, "demSeats": 18, "repSeats": 12, "othSeats": 0, "totalSeats": 30, "demSeatsWon": 11, "repSeatsWon": 5, "othSeatsWon": 0, "seatsUp": 16, "demPct": 53.7, "repPct": 42, "othPct": 4.3, "demVotes": 367515, "repVotes": 287171, "othVotes": 29494, "totalVotes": 684180, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "House", "freq": 2, "demSeats": 34, "repSeats": 26, "othSeats": 0, "totalSeats": 60, "demSeatsWon": 34, "repSeatsWon": 26, "othSeatsWon": 0, "seatsUp": 60, "demPct": 50, "repPct": 48.3, "othPct": 1.7, "demVotes": 768193, "repVotes": 741110, "othVotes": 26375, "totalVotes": 1535678, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "Senate", "freq": 2, "demSeats": 16, "repSeats": 14, "othSeats": 0, "totalSeats": 30, "demSeatsWon": 8, "repSeatsWon": 8, "othSeatsWon": 0, "seatsUp": 16, "demPct": 51.2, "repPct": 47, "othPct": 1.8, "demVotes": 434590, "repVotes": 399077, "othVotes": 15152, "totalVotes": 848819, "source": "Klarner SLERS 1967-2022" }
  ],
  "Pennsylvania": [
    { "year": 2024, "type": "House", "freq": 2, "demSeats": 102, "repSeats": 101, "othSeats": 0, "totalSeats": 203, "demSeatsWon": 102, "repSeatsWon": 101, "othSeatsWon": 0, "seatsUp": 203, "demPct": 46.6, "repPct": 52.7, "othPct": 0.7, "demVotes": 2940522, "repVotes": 3322232, "othVotes": 47038, "totalVotes": 6309792, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2024, "type": "Senate", "freq": 2, "demSeats": 22, "repSeats": 28, "othSeats": 0, "totalSeats": 50, "demSeatsWon": 10, "repSeatsWon": 15, "othSeatsWon": 0, "seatsUp": 25, "demPct": 45.5, "repPct": 54.4, "othPct": 0.1, "demVotes": 1434275, "repVotes": 1716706, "othVotes": 3601, "totalVotes": 3154582, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2022, "type": "House", "freq": 2, "demSeats": 102, "repSeats": 101, "othSeats": 0, "totalSeats": 203, "demSeatsWon": 102, "repSeatsWon": 101, "othSeatsWon": 0, "seatsUp": 203, "demPct": 45.8, "repPct": 53.6, "othPct": 0.6, "demVotes": 2259383, "repVotes": 2639395, "othVotes": 29859, "totalVotes": 4928637, "source": "Klarner SLERS 1967-2022" },
    { "year": 2022, "type": "Senate", "freq": 2, "demSeats": 22, "repSeats": 28, "othSeats": 0, "totalSeats": 50, "demSeatsWon": 12, "repSeatsWon": 13, "othSeatsWon": 0, "seatsUp": 25, "demPct": 48.2, "repPct": 51.8, "othPct": 0, "demVotes": 1267472, "repVotes": 1363623, "othVotes": 0, "totalVotes": 2631095, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "House", "freq": 2, "demSeats": 90, "repSeats": 113, "othSeats": 0, "totalSeats": 203, "demSeatsWon": 90, "repSeatsWon": 113, "othSeatsWon": 0, "seatsUp": 203, "demPct": 46.9, "repPct": 52.4, "othPct": 0.7, "demVotes": 3039589, "repVotes": 3394425, "othVotes": 43125, "totalVotes": 6477139, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "Senate", "freq": 2, "demSeats": 21, "repSeats": 28, "othSeats": 1, "totalSeats": 50, "demSeatsWon": 10, "repSeatsWon": 15, "othSeatsWon": 0, "seatsUp": 25, "demPct": 49.1, "repPct": 50.9, "othPct": 0, "demVotes": 1580888, "repVotes": 1636550, "othVotes": 0, "totalVotes": 3217438, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "House", "freq": 2, "demSeats": 93, "repSeats": 110, "othSeats": 0, "totalSeats": 203, "demSeatsWon": 93, "repSeatsWon": 110, "othSeatsWon": 0, "seatsUp": 203, "demPct": 53.8, "repPct": 45.7, "othPct": 0.5, "demVotes": 2519192, "repVotes": 2137802, "othVotes": 21987, "totalVotes": 4678981, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "Senate", "freq": 2, "demSeats": 21, "repSeats": 29, "othSeats": 0, "totalSeats": 50, "demSeatsWon": 12, "repSeatsWon": 13, "othSeatsWon": 0, "seatsUp": 25, "demPct": 53.9, "repPct": 45.5, "othPct": 0.6, "demVotes": 1297494, "repVotes": 1096954, "othVotes": 14467, "totalVotes": 2408915, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "House", "freq": 2, "demSeats": 82, "repSeats": 121, "othSeats": 0, "totalSeats": 203, "demSeatsWon": 82, "repSeatsWon": 121, "othSeatsWon": 0, "seatsUp": 203, "demPct": 45.9, "repPct": 53.4, "othPct": 0.7, "demVotes": 2566263, "repVotes": 2982901, "othVotes": 39969, "totalVotes": 5589133, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "Senate", "freq": 2, "demSeats": 16, "repSeats": 34, "othSeats": 0, "totalSeats": 50, "demSeatsWon": 9, "repSeatsWon": 16, "othSeatsWon": 0, "seatsUp": 25, "demPct": 46.3, "repPct": 53.4, "othPct": 0.3, "demVotes": 1272575, "repVotes": 1467674, "othVotes": 9331, "totalVotes": 2749580, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "House", "freq": 2, "demSeats": 84, "repSeats": 119, "othSeats": 0, "totalSeats": 203, "demSeatsWon": 84, "repSeatsWon": 119, "othSeatsWon": 0, "seatsUp": 203, "demPct": 44.8, "repPct": 54.5, "othPct": 0.7, "demVotes": 1400273, "repVotes": 1701072, "othVotes": 22602, "totalVotes": 3123947, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "Senate", "freq": 2, "demSeats": 20, "repSeats": 30, "othSeats": 0, "totalSeats": 50, "demSeatsWon": 7, "repSeatsWon": 18, "othSeatsWon": 0, "seatsUp": 25, "demPct": 45.5, "repPct": 54.5, "othPct": 0, "demVotes": 730951, "repVotes": 877220, "othVotes": 0, "totalVotes": 1608171, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "House", "freq": 2, "demSeats": 92, "repSeats": 111, "othSeats": 0, "totalSeats": 203, "demSeatsWon": 92, "repSeatsWon": 111, "othSeatsWon": 0, "seatsUp": 203, "demPct": 48.9, "repPct": 50.7, "othPct": 0.4, "demVotes": 2531190, "repVotes": 2627449, "othVotes": 18763, "totalVotes": 5177402, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "Senate", "freq": 2, "demSeats": 23, "repSeats": 27, "othSeats": 0, "totalSeats": 50, "demSeatsWon": 13, "repSeatsWon": 12, "othSeatsWon": 0, "seatsUp": 25, "demPct": 48.6, "repPct": 50.9, "othPct": 0.5, "demVotes": 1259887, "repVotes": 1321003, "othVotes": 13946, "totalVotes": 2594836, "source": "Klarner SLERS 1967-2022" }
  ],
  "Rhode Island": [
    { "year": 2024, "type": "House", "freq": 2, "demSeats": 64, "repSeats": 10, "othSeats": 1, "totalSeats": 75, "demSeatsWon": 64, "repSeatsWon": 10, "othSeatsWon": 1, "seatsUp": 75, "demPct": 72.7, "repPct": 22.1, "othPct": 5.1, "demVotes": 312685, "repVotes": 95104, "othVotes": 22120, "totalVotes": 429909, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2024, "type": "Senate", "freq": 2, "demSeats": 34, "repSeats": 4, "othSeats": 0, "totalSeats": 38, "demSeatsWon": 34, "repSeatsWon": 4, "othSeatsWon": 0, "seatsUp": 38, "demPct": 72.8, "repPct": 22.6, "othPct": 4.6, "demVotes": 315596, "repVotes": 98031, "othVotes": 19771, "totalVotes": 433398, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2022, "type": "House", "freq": 2, "demSeats": 65, "repSeats": 9, "othSeats": 1, "totalSeats": 75, "demSeatsWon": 65, "repSeatsWon": 9, "othSeatsWon": 1, "seatsUp": 75, "demPct": 64.8, "repPct": 30.2, "othPct": 5, "demVotes": 212251, "repVotes": 99003, "othVotes": 16502, "totalVotes": 327756, "source": "Klarner SLERS 1967-2022" },
    { "year": 2022, "type": "Senate", "freq": 2, "demSeats": 33, "repSeats": 5, "othSeats": 0, "totalSeats": 38, "demSeatsWon": 33, "repSeatsWon": 5, "othSeatsWon": 0, "seatsUp": 38, "demPct": 62.4, "repPct": 34.4, "othPct": 3.1, "demVotes": 208664, "repVotes": 115080, "othVotes": 10452, "totalVotes": 334196, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "House", "freq": 2, "demSeats": 65, "repSeats": 10, "othSeats": 0, "totalSeats": 75, "demSeatsWon": 65, "repSeatsWon": 10, "othSeatsWon": 0, "seatsUp": 75, "demPct": 72.1, "repPct": 23.3, "othPct": 4.6, "demVotes": 310285, "repVotes": 100155, "othVotes": 19688, "totalVotes": 430128, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "Senate", "freq": 2, "demSeats": 33, "repSeats": 5, "othSeats": 0, "totalSeats": 38, "demSeatsWon": 33, "repSeatsWon": 5, "othSeatsWon": 0, "seatsUp": 38, "demPct": 71.4, "repPct": 26.1, "othPct": 2.5, "demVotes": 312457, "repVotes": 114023, "othVotes": 10866, "totalVotes": 437346, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "House", "freq": 2, "demSeats": 66, "repSeats": 8, "othSeats": 1, "totalSeats": 75, "demSeatsWon": 66, "repSeatsWon": 9, "othSeatsWon": 0, "seatsUp": 75, "demPct": 71.6, "repPct": 22.5, "othPct": 5.8, "demVotes": 240258, "repVotes": 75569, "othVotes": 19555, "totalVotes": 335382, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "Senate", "freq": 2, "demSeats": 33, "repSeats": 5, "othSeats": 0, "totalSeats": 38, "demSeatsWon": 33, "repSeatsWon": 5, "othSeatsWon": 0, "seatsUp": 38, "demPct": 70.4, "repPct": 27, "othPct": 2.6, "demVotes": 242177, "repVotes": 93049, "othVotes": 8898, "totalVotes": 344124, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "House", "freq": 2, "demSeats": 64, "repSeats": 10, "othSeats": 1, "totalSeats": 75, "demSeatsWon": 64, "repSeatsWon": 10, "othSeatsWon": 1, "seatsUp": 75, "demPct": 66.6, "repPct": 21, "othPct": 12.5, "demVotes": 260025, "repVotes": 81907, "othVotes": 48718, "totalVotes": 390650, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "Senate", "freq": 2, "demSeats": 33, "repSeats": 5, "othSeats": 0, "totalSeats": 38, "demSeatsWon": 33, "repSeatsWon": 5, "othSeatsWon": 0, "seatsUp": 38, "demPct": 70.3, "repPct": 22.3, "othPct": 7.4, "demVotes": 273721, "repVotes": 86971, "othVotes": 28776, "totalVotes": 389468, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "House", "freq": 2, "demSeats": 63, "repSeats": 11, "othSeats": 1, "totalSeats": 75, "demSeatsWon": 63, "repSeatsWon": 11, "othSeatsWon": 1, "seatsUp": 75, "demPct": 74.4, "repPct": 20.8, "othPct": 4.8, "demVotes": 205465, "repVotes": 57590, "othVotes": 13189, "totalVotes": 276244, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "Senate", "freq": 2, "demSeats": 32, "repSeats": 5, "othSeats": 1, "totalSeats": 38, "demSeatsWon": 32, "repSeatsWon": 5, "othSeatsWon": 1, "seatsUp": 38, "demPct": 71.6, "repPct": 19.1, "othPct": 9.3, "demVotes": 199612, "repVotes": 53297, "othVotes": 26030, "totalVotes": 278939, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "House", "freq": 2, "demSeats": 69, "repSeats": 6, "othSeats": 0, "totalSeats": 75, "demSeatsWon": 69, "repSeatsWon": 6, "othSeatsWon": 0, "seatsUp": 75, "demPct": 72.2, "repPct": 21.6, "othPct": 6.2, "demVotes": 275759, "repVotes": 82596, "othVotes": 23842, "totalVotes": 382197, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "Senate", "freq": 2, "demSeats": 32, "repSeats": 5, "othSeats": 1, "totalSeats": 38, "demSeatsWon": 32, "repSeatsWon": 5, "othSeatsWon": 1, "seatsUp": 38, "demPct": 67.1, "repPct": 25.8, "othPct": 7.2, "demVotes": 254427, "repVotes": 97833, "othVotes": 27131, "totalVotes": 379391, "source": "Klarner SLERS 1967-2022" }
  ],
  "South Carolina": [
    { "year": 2024, "type": "House", "freq": 2, "demSeats": 36, "repSeats": 88, "othSeats": 0, "totalSeats": 124, "demSeatsWon": 36, "repSeatsWon": 88, "othSeatsWon": 0, "seatsUp": 124, "demPct": 31.3, "repPct": 67, "othPct": 1.6, "demVotes": 681595, "repVotes": 1458624, "othVotes": 35710, "totalVotes": 2175929, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2024, "type": "Senate", "freq": 4, "demSeats": 12, "repSeats": 34, "othSeats": 0, "totalSeats": 46, "demSeatsWon": 12, "repSeatsWon": 34, "othSeatsWon": 0, "seatsUp": 46, "demPct": 33, "repPct": 64.5, "othPct": 2.5, "demVotes": 734287, "repVotes": 1436997, "othVotes": 55250, "totalVotes": 2226534, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2022, "type": "House", "freq": 2, "demSeats": 36, "repSeats": 88, "othSeats": 0, "totalSeats": 124, "demSeatsWon": 36, "repSeatsWon": 88, "othSeatsWon": 0, "seatsUp": 124, "demPct": 29.7, "repPct": 69.9, "othPct": 0.4, "demVotes": 436870, "repVotes": 1027276, "othVotes": 5375, "totalVotes": 1469521, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "House", "freq": 2, "demSeats": 43, "repSeats": 81, "othSeats": 0, "totalSeats": 124, "demSeatsWon": 43, "repSeatsWon": 81, "othSeatsWon": 0, "seatsUp": 124, "demPct": 35.3, "repPct": 63.5, "othPct": 1.2, "demVotes": 779644, "repVotes": 1403180, "othVotes": 25989, "totalVotes": 2208813, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "Senate", "freq": 4, "demSeats": 16, "repSeats": 30, "othSeats": 0, "totalSeats": 46, "demSeatsWon": 16, "repSeatsWon": 30, "othSeatsWon": 0, "seatsUp": 46, "demPct": 39.6, "repPct": 60, "othPct": 0.3, "demVotes": 924535, "repVotes": 1399659, "othVotes": 7928, "totalVotes": 2332122, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "House", "freq": 2, "demSeats": 44, "repSeats": 80, "othSeats": 0, "totalSeats": 124, "demSeatsWon": 44, "repSeatsWon": 80, "othSeatsWon": 0, "seatsUp": 124, "demPct": 39.3, "repPct": 59.2, "othPct": 1.4, "demVotes": 577664, "repVotes": 869238, "othVotes": 21246, "totalVotes": 1468148, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "House", "freq": 2, "demSeats": 44, "repSeats": 80, "othSeats": 0, "totalSeats": 124, "demSeatsWon": 44, "repSeatsWon": 80, "othSeatsWon": 0, "seatsUp": 124, "demPct": 35.6, "repPct": 63.8, "othPct": 0.6, "demVotes": 614749, "repVotes": 1103031, "othVotes": 10074, "totalVotes": 1727854, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "Senate", "freq": 4, "demSeats": 18, "repSeats": 28, "othSeats": 0, "totalSeats": 46, "demSeatsWon": 18, "repSeatsWon": 28, "othSeatsWon": 0, "seatsUp": 46, "demPct": 29.8, "repPct": 69.3, "othPct": 0.9, "demVotes": 498131, "repVotes": 1158390, "othVotes": 15722, "totalVotes": 1672243, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "House", "freq": 2, "demSeats": 46, "repSeats": 78, "othSeats": 0, "totalSeats": 124, "demSeatsWon": 46, "repSeatsWon": 78, "othSeatsWon": 0, "seatsUp": 124, "demPct": 36.9, "repPct": 62.3, "othPct": 0.7, "demVotes": 389054, "repVotes": 656749, "othVotes": 7815, "totalVotes": 1053618, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "House", "freq": 2, "demSeats": 46, "repSeats": 78, "othSeats": 0, "totalSeats": 124, "demSeatsWon": 46, "repSeatsWon": 78, "othSeatsWon": 0, "seatsUp": 124, "demPct": 36.4, "repPct": 59.5, "othPct": 4.1, "demVotes": 578249, "repVotes": 946070, "othVotes": 65727, "totalVotes": 1590046, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "Senate", "freq": 4, "demSeats": 18, "repSeats": 28, "othSeats": 0, "totalSeats": 46, "demSeatsWon": 18, "repSeatsWon": 28, "othSeatsWon": 0, "seatsUp": 46, "demPct": 36.5, "repPct": 59.4, "othPct": 4.1, "demVotes": 588481, "repVotes": 959420, "othVotes": 66242, "totalVotes": 1614143, "source": "Klarner SLERS 1967-2022" }
  ],
  "South Dakota": [
    { "year": 2024, "type": "House", "freq": 2, "demSeats": 6, "repSeats": 64, "othSeats": 0, "totalSeats": 70, "demSeatsWon": 6, "repSeatsWon": 64, "othSeatsWon": 0, "seatsUp": 70, "demPct": 19.8, "repPct": 78, "othPct": 2.2, "demVotes": 114666, "repVotes": 452996, "othVotes": 12911, "totalVotes": 580573, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2024, "type": "Senate", "freq": 2, "demSeats": 3, "repSeats": 32, "othSeats": 0, "totalSeats": 35, "demSeatsWon": 3, "repSeatsWon": 32, "othSeatsWon": 0, "seatsUp": 35, "demPct": 19.3, "repPct": 78.5, "othPct": 2.2, "demVotes": 67234, "repVotes": 272969, "othVotes": 7482, "totalVotes": 347685, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2022, "type": "House", "freq": 2, "demSeats": 7, "repSeats": 63, "othSeats": 0, "totalSeats": 70, "demSeatsWon": 7, "repSeatsWon": 63, "othSeatsWon": 0, "seatsUp": 70, "demPct": 23.7, "repPct": 75.6, "othPct": 0.7, "demVotes": 114138, "repVotes": 364638, "othVotes": 3237, "totalVotes": 482013, "source": "Klarner SLERS 1967-2022" },
    { "year": 2022, "type": "Senate", "freq": 2, "demSeats": 4, "repSeats": 31, "othSeats": 0, "totalSeats": 35, "demSeatsWon": 4, "repSeatsWon": 31, "othSeatsWon": 0, "seatsUp": 35, "demPct": 14.6, "repPct": 81.6, "othPct": 3.8, "demVotes": 40958, "repVotes": 229609, "othVotes": 10756, "totalVotes": 281323, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "House", "freq": 2, "demSeats": 8, "repSeats": 62, "othSeats": 0, "totalSeats": 70, "demSeatsWon": 8, "repSeatsWon": 62, "othSeatsWon": 0, "seatsUp": 70, "demPct": 27.7, "repPct": 71.7, "othPct": 0.5, "demVotes": 166482, "repVotes": 430868, "othVotes": 3174, "totalVotes": 600524, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "Senate", "freq": 2, "demSeats": 3, "repSeats": 32, "othSeats": 0, "totalSeats": 35, "demSeatsWon": 3, "repSeatsWon": 32, "othSeatsWon": 0, "seatsUp": 35, "demPct": 21, "repPct": 72.9, "othPct": 6.1, "demVotes": 78110, "repVotes": 271017, "othVotes": 22549, "totalVotes": 371676, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "House", "freq": 2, "demSeats": 11, "repSeats": 59, "othSeats": 0, "totalSeats": 70, "demSeatsWon": 11, "repSeatsWon": 59, "othSeatsWon": 0, "seatsUp": 70, "demPct": 37.4, "repPct": 60.9, "othPct": 1.7, "demVotes": 205813, "repVotes": 335602, "othVotes": 9551, "totalVotes": 550966, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "Senate", "freq": 2, "demSeats": 5, "repSeats": 30, "othSeats": 0, "totalSeats": 35, "demSeatsWon": 5, "repSeatsWon": 30, "othSeatsWon": 0, "seatsUp": 35, "demPct": 36.2, "repPct": 61.2, "othPct": 2.6, "demVotes": 114067, "repVotes": 192489, "othVotes": 8130, "totalVotes": 314686, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "House", "freq": 2, "demSeats": 10, "repSeats": 60, "othSeats": 0, "totalSeats": 70, "demSeatsWon": 10, "repSeatsWon": 60, "othSeatsWon": 0, "seatsUp": 70, "demPct": 32.6, "repPct": 66.3, "othPct": 1, "demVotes": 182349, "repVotes": 370536, "othVotes": 5736, "totalVotes": 558621, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "Senate", "freq": 2, "demSeats": 6, "repSeats": 29, "othSeats": 0, "totalSeats": 35, "demSeatsWon": 6, "repSeatsWon": 29, "othSeatsWon": 0, "seatsUp": 35, "demPct": 33.8, "repPct": 64, "othPct": 2.2, "demVotes": 108584, "repVotes": 205879, "othVotes": 7058, "totalVotes": 321521, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "House", "freq": 2, "demSeats": 12, "repSeats": 58, "othSeats": 0, "totalSeats": 70, "demSeatsWon": 12, "repSeatsWon": 58, "othSeatsWon": 0, "seatsUp": 70, "demPct": 31, "repPct": 66.8, "othPct": 2.1, "demVotes": 117321, "repVotes": 252795, "othVotes": 8070, "totalVotes": 378186, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "Senate", "freq": 2, "demSeats": 8, "repSeats": 27, "othSeats": 0, "totalSeats": 35, "demSeatsWon": 8, "repSeatsWon": 27, "othSeatsWon": 0, "seatsUp": 35, "demPct": 33.8, "repPct": 66.2, "othPct": 0, "demVotes": 77014, "repVotes": 150648, "othVotes": 0, "totalVotes": 227662, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "House", "freq": 2, "demSeats": 17, "repSeats": 53, "othSeats": 0, "totalSeats": 70, "demSeatsWon": 17, "repSeatsWon": 53, "othSeatsWon": 0, "seatsUp": 70, "demPct": 36.8, "repPct": 62.5, "othPct": 0.8, "demVotes": 191936, "repVotes": 326103, "othVotes": 4037, "totalVotes": 522076, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "Senate", "freq": 2, "demSeats": 7, "repSeats": 28, "othSeats": 0, "totalSeats": 35, "demSeatsWon": 7, "repSeatsWon": 28, "othSeatsWon": 0, "seatsUp": 35, "demPct": 34.6, "repPct": 63.3, "othPct": 2.1, "demVotes": 107870, "repVotes": 197268, "othVotes": 6700, "totalVotes": 311838, "source": "Klarner SLERS 1967-2022" }
  ],
  "Tennessee": [
    { "year": 2024, "type": "House", "freq": 2, "demSeats": 24, "repSeats": 75, "othSeats": 0, "totalSeats": 99, "demSeatsWon": 24, "repSeatsWon": 75, "othSeatsWon": 0, "seatsUp": 99, "demPct": 31.4, "repPct": 66.7, "othPct": 1.9, "demVotes": 873533, "repVotes": 1853837, "othVotes": 51986, "totalVotes": 2779356, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2024, "type": "Senate", "freq": 2, "demSeats": 6, "repSeats": 27, "othSeats": 0, "totalSeats": 33, "demSeatsWon": 2, "repSeatsWon": 14, "othSeatsWon": 0, "seatsUp": 16, "demPct": 24.1, "repPct": 71.7, "othPct": 4.3, "demVotes": 325890, "repVotes": 969827, "othVotes": 57828, "totalVotes": 1353545, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2022, "type": "House", "freq": 2, "demSeats": 24, "repSeats": 75, "othSeats": 0, "totalSeats": 99, "demSeatsWon": 24, "repSeatsWon": 75, "othSeatsWon": 0, "seatsUp": 99, "demPct": 26.9, "repPct": 70.6, "othPct": 2.5, "demVotes": 410589, "repVotes": 1077324, "othVotes": 38889, "totalVotes": 1526802, "source": "Klarner SLERS 1967-2022" },
    { "year": 2022, "type": "Senate", "freq": 2, "demSeats": 6, "repSeats": 27, "othSeats": 0, "totalSeats": 33, "demSeatsWon": 4, "repSeatsWon": 13, "othSeatsWon": 0, "seatsUp": 17, "demPct": 26.8, "repPct": 70.7, "othPct": 2.5, "demVotes": 207704, "repVotes": 547146, "othVotes": 19316, "totalVotes": 774166, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "House", "freq": 2, "demSeats": 26, "repSeats": 73, "othSeats": 0, "totalSeats": 99, "demSeatsWon": 26, "repSeatsWon": 73, "othSeatsWon": 0, "seatsUp": 99, "demPct": 30.7, "repPct": 66.8, "othPct": 2.4, "demVotes": 800069, "repVotes": 1740193, "othVotes": 63028, "totalVotes": 2603290, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "Senate", "freq": 2, "demSeats": 6, "repSeats": 27, "othSeats": 0, "totalSeats": 33, "demSeatsWon": 2, "repSeatsWon": 14, "othSeatsWon": 0, "seatsUp": 16, "demPct": 24.5, "repPct": 71.5, "othPct": 4, "demVotes": 321494, "repVotes": 939727, "othVotes": 52928, "totalVotes": 1314149, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "House", "freq": 2, "demSeats": 25, "repSeats": 73, "othSeats": 1, "totalSeats": 99, "demSeatsWon": 26, "repSeatsWon": 73, "othSeatsWon": 0, "seatsUp": 99, "demPct": 39.4, "repPct": 59.9, "othPct": 0.8, "demVotes": 825295, "repVotes": 1255205, "othVotes": 16299, "totalVotes": 2096799, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "Senate", "freq": 2, "demSeats": 5, "repSeats": 28, "othSeats": 0, "totalSeats": 33, "demSeatsWon": 4, "repSeatsWon": 14, "othSeatsWon": 0, "seatsUp": 18, "demPct": 40.3, "repPct": 59, "othPct": 0.7, "demVotes": 459033, "repVotes": 671278, "othVotes": 8197, "totalVotes": 1138508, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "House", "freq": 2, "demSeats": 25, "repSeats": 74, "othSeats": 0, "totalSeats": 99, "demSeatsWon": 25, "repSeatsWon": 74, "othSeatsWon": 0, "seatsUp": 99, "demPct": 31.4, "repPct": 65.9, "othPct": 2.7, "demVotes": 695269, "repVotes": 1459065, "othVotes": 60225, "totalVotes": 2214559, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "Senate", "freq": 2, "demSeats": 5, "repSeats": 28, "othSeats": 0, "totalSeats": 33, "demSeatsWon": 1, "repSeatsWon": 15, "othSeatsWon": 0, "seatsUp": 16, "demPct": 17.4, "repPct": 80.8, "othPct": 1.8, "demVotes": 172753, "repVotes": 802362, "othVotes": 17460, "totalVotes": 992575, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "House", "freq": 2, "demSeats": 26, "repSeats": 73, "othSeats": 0, "totalSeats": 99, "demSeatsWon": 26, "repSeatsWon": 73, "othSeatsWon": 0, "seatsUp": 99, "demPct": 26.9, "repPct": 71.8, "othPct": 1.3, "demVotes": 328603, "repVotes": 875260, "othVotes": 15979, "totalVotes": 1219842, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "Senate", "freq": 2, "demSeats": 5, "repSeats": 28, "othSeats": 0, "totalSeats": 33, "demSeatsWon": 5, "repSeatsWon": 13, "othSeatsWon": 0, "seatsUp": 18, "demPct": 26.4, "repPct": 71.7, "othPct": 1.9, "demVotes": 170534, "repVotes": 463829, "othVotes": 12265, "totalVotes": 646628, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "House", "freq": 2, "demSeats": 28, "repSeats": 70, "othSeats": 1, "totalSeats": 99, "demSeatsWon": 28, "repSeatsWon": 70, "othSeatsWon": 1, "seatsUp": 99, "demPct": 33.5, "repPct": 64.2, "othPct": 2.3, "demVotes": 687960, "repVotes": 1319458, "othVotes": 47234, "totalVotes": 2054652, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "Senate", "freq": 2, "demSeats": 7, "repSeats": 26, "othSeats": 0, "totalSeats": 33, "demSeatsWon": 1, "repSeatsWon": 15, "othSeatsWon": 0, "seatsUp": 16, "demPct": 30.1, "repPct": 69.9, "othPct": 0, "demVotes": 302419, "repVotes": 702503, "othVotes": 0, "totalVotes": 1004922, "source": "Klarner SLERS 1967-2022" }
  ],
  "Texas": [
    { "year": 2024, "type": "House", "freq": 2, "demSeats": 62, "repSeats": 88, "othSeats": 0, "totalSeats": 150, "demSeatsWon": 62, "repSeatsWon": 88, "othSeatsWon": 0, "seatsUp": 150, "demPct": 43.1, "repPct": 56.3, "othPct": 0.6, "demVotes": 4362818, "repVotes": 5707831, "othVotes": 59545, "totalVotes": 10130194, "source": "MEDSL State Precinct-Level Returns 2024; HD56 from RDH 2024 precinct results" },
    { "year": 2024, "type": "Senate", "freq": 2, "demSeats": 11, "repSeats": 20, "othSeats": 0, "totalSeats": 31, "demSeatsWon": 7, "repSeatsWon": 8, "othSeatsWon": 0, "seatsUp": 15, "demPct": 54.9, "repPct": 45, "othPct": 0.1, "demVotes": 2678136, "repVotes": 2196005, "othVotes": 5957, "totalVotes": 4880098, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2022, "type": "House", "freq": 2, "demSeats": 64, "repSeats": 86, "othSeats": 0, "totalSeats": 150, "demSeatsWon": 64, "repSeatsWon": 86, "othSeatsWon": 0, "seatsUp": 150, "demPct": 45.9, "repPct": 51.9, "othPct": 2.3, "demVotes": 2308570, "repVotes": 2612097, "othVotes": 113994, "totalVotes": 5034661, "note": "58 contest(s) missing votes in source", "source": "Klarner SLERS 1967-2022" },
    { "year": 2022, "type": "Senate", "freq": 2, "demSeats": 12, "repSeats": 19, "othSeats": 0, "totalSeats": 31, "demSeatsWon": 12, "repSeatsWon": 19, "othSeatsWon": 0, "seatsUp": 31, "demPct": 42.1, "repPct": 54.2, "othPct": 3.7, "demVotes": 2296616, "repVotes": 2955661, "othVotes": 199826, "totalVotes": 5452103, "note": "10 contest(s) missing votes in source", "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "House", "freq": 2, "demSeats": 67, "repSeats": 83, "othSeats": 0, "totalSeats": 150, "demSeatsWon": 67, "repSeatsWon": 83, "othSeatsWon": 0, "seatsUp": 150, "demPct": 43.8, "repPct": 55.2, "othPct": 1, "demVotes": 4520636, "repVotes": 5706165, "othVotes": 103703, "totalVotes": 10330504, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "Senate", "freq": 2, "demSeats": 13, "repSeats": 18, "othSeats": 0, "totalSeats": 31, "demSeatsWon": 8, "repSeatsWon": 8, "othSeatsWon": 0, "seatsUp": 16, "demPct": 44.8, "repPct": 53.7, "othPct": 1.5, "demVotes": 2247642, "repVotes": 2696684, "othVotes": 76170, "totalVotes": 5020496, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "House", "freq": 2, "demSeats": 67, "repSeats": 83, "othSeats": 0, "totalSeats": 150, "demSeatsWon": 67, "repSeatsWon": 83, "othSeatsWon": 0, "seatsUp": 150, "demPct": 46.7, "repPct": 52.6, "othPct": 0.6, "demVotes": 3606965, "repVotes": 4059519, "othVotes": 49134, "totalVotes": 7715618, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "Senate", "freq": 2, "demSeats": 12, "repSeats": 19, "othSeats": 0, "totalSeats": 31, "demSeatsWon": 5, "repSeatsWon": 10, "othSeatsWon": 0, "seatsUp": 15, "demPct": 46.8, "repPct": 52.6, "othPct": 0.6, "demVotes": 2026761, "repVotes": 2280884, "othVotes": 24869, "totalVotes": 4332514, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "House", "freq": 2, "demSeats": 55, "repSeats": 95, "othSeats": 0, "totalSeats": 150, "demSeatsWon": 55, "repSeatsWon": 95, "othSeatsWon": 0, "seatsUp": 150, "demPct": 36, "repPct": 61.7, "othPct": 2.3, "demVotes": 2746667, "repVotes": 4711481, "othVotes": 173294, "totalVotes": 7631442, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "Senate", "freq": 2, "demSeats": 11, "repSeats": 20, "othSeats": 0, "totalSeats": 31, "demSeatsWon": 8, "repSeatsWon": 8, "othSeatsWon": 0, "seatsUp": 16, "demPct": 38.5, "repPct": 56.5, "othPct": 5, "demVotes": 1355412, "repVotes": 1985241, "othVotes": 175842, "totalVotes": 3516495, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "House", "freq": 2, "demSeats": 52, "repSeats": 98, "othSeats": 0, "totalSeats": 150, "demSeatsWon": 52, "repSeatsWon": 98, "othSeatsWon": 0, "seatsUp": 150, "demPct": 32.2, "repPct": 63.9, "othPct": 3.9, "demVotes": 1305080, "repVotes": 2590165, "othVotes": 156716, "totalVotes": 4051961, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "Senate", "freq": 2, "demSeats": 11, "repSeats": 20, "othSeats": 0, "totalSeats": 31, "demSeatsWon": 3, "repSeatsWon": 12, "othSeatsWon": 0, "seatsUp": 15, "demPct": 30.1, "repPct": 64, "othPct": 5.9, "demVotes": 691984, "repVotes": 1469629, "othVotes": 136206, "totalVotes": 2297819, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "House", "freq": 2, "demSeats": 55, "repSeats": 95, "othSeats": 0, "totalSeats": 150, "demSeatsWon": 55, "repSeatsWon": 95, "othSeatsWon": 0, "seatsUp": 150, "demPct": 33.6, "repPct": 62.7, "othPct": 3.8, "demVotes": 2269326, "repVotes": 4237987, "othVotes": 255487, "totalVotes": 6762800, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "Senate", "freq": 2, "demSeats": 12, "repSeats": 19, "othSeats": 0, "totalSeats": 31, "demSeatsWon": 12, "repSeatsWon": 19, "othSeatsWon": 0, "seatsUp": 31, "demPct": 32.9, "repPct": 61.9, "othPct": 5.3, "demVotes": 2271994, "repVotes": 4275676, "othVotes": 364009, "totalVotes": 6911679, "source": "Klarner SLERS 1967-2022" }
  ],
  "Utah": [
    { "year": 2024, "type": "House", "freq": 2, "demSeats": 14, "repSeats": 61, "othSeats": 0, "totalSeats": 75, "demSeatsWon": 14, "repSeatsWon": 61, "othSeatsWon": 0, "seatsUp": 75, "demPct": 27.5, "repPct": 69.8, "othPct": 2.7, "demVotes": 371933, "repVotes": 944257, "othVotes": 37005, "totalVotes": 1353195, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2024, "type": "Senate", "freq": 2, "demSeats": 6, "repSeats": 23, "othSeats": 0, "totalSeats": 29, "demSeatsWon": 3, "repSeatsWon": 12, "othSeatsWon": 0, "seatsUp": 15, "demPct": 22, "repPct": 68.7, "othPct": 9.3, "demVotes": 149950, "repVotes": 467533, "othVotes": 63537, "totalVotes": 681020, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2022, "type": "House", "freq": 2, "demSeats": 14, "repSeats": 61, "othSeats": 0, "totalSeats": 75, "demSeatsWon": 14, "repSeatsWon": 61, "othSeatsWon": 0, "seatsUp": 75, "demPct": 25.7, "repPct": 69.8, "othPct": 4.5, "demVotes": 250516, "repVotes": 680430, "othVotes": 43525, "totalVotes": 974471, "source": "Klarner SLERS 1967-2022" },
    { "year": 2022, "type": "Senate", "freq": 2, "demSeats": 6, "repSeats": 23, "othSeats": 0, "totalSeats": 29, "demSeatsWon": 4, "repSeatsWon": 11, "othSeatsWon": 0, "seatsUp": 15, "demPct": 29.6, "repPct": 66.3, "othPct": 4.1, "demVotes": 151178, "repVotes": 338584, "othVotes": 21072, "totalVotes": 510834, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "House", "freq": 2, "demSeats": 17, "repSeats": 58, "othSeats": 0, "totalSeats": 75, "demSeatsWon": 17, "repSeatsWon": 58, "othSeatsWon": 0, "seatsUp": 75, "demPct": 30.3, "repPct": 66.4, "othPct": 3.4, "demVotes": 418842, "repVotes": 918220, "othVotes": 46529, "totalVotes": 1383591, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "Senate", "freq": 2, "demSeats": 6, "repSeats": 23, "othSeats": 0, "totalSeats": 29, "demSeatsWon": 2, "repSeatsWon": 13, "othSeatsWon": 0, "seatsUp": 15, "demPct": 19.5, "repPct": 78.2, "othPct": 2.3, "demVotes": 136448, "repVotes": 546124, "othVotes": 15792, "totalVotes": 698364, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "House", "freq": 2, "demSeats": 16, "repSeats": 59, "othSeats": 0, "totalSeats": 75, "demSeatsWon": 16, "repSeatsWon": 59, "othSeatsWon": 0, "seatsUp": 75, "demPct": 33.6, "repPct": 61.7, "othPct": 4.7, "demVotes": 339812, "repVotes": 622992, "othVotes": 47303, "totalVotes": 1010107, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "Senate", "freq": 2, "demSeats": 6, "repSeats": 23, "othSeats": 0, "totalSeats": 29, "demSeatsWon": 5, "repSeatsWon": 10, "othSeatsWon": 0, "seatsUp": 15, "demPct": 38.4, "repPct": 57.6, "othPct": 3.9, "demVotes": 204254, "repVotes": 306354, "othVotes": 20897, "totalVotes": 531505, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "House", "freq": 2, "demSeats": 13, "repSeats": 62, "othSeats": 0, "totalSeats": 75, "demSeatsWon": 12, "repSeatsWon": 63, "othSeatsWon": 0, "seatsUp": 75, "demPct": 28.9, "repPct": 69.9, "othPct": 1.1, "demVotes": 299044, "repVotes": 722454, "othVotes": 11693, "totalVotes": 1033191, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "Senate", "freq": 2, "demSeats": 5, "repSeats": 24, "othSeats": 0, "totalSeats": 29, "demSeatsWon": 1, "repSeatsWon": 14, "othSeatsWon": 0, "seatsUp": 15, "demPct": 22.8, "repPct": 74.8, "othPct": 2.4, "demVotes": 123078, "repVotes": 404023, "othVotes": 12866, "totalVotes": 539967, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "House", "freq": 2, "demSeats": 12, "repSeats": 63, "othSeats": 0, "totalSeats": 75, "demSeatsWon": 12, "repSeatsWon": 63, "othSeatsWon": 0, "seatsUp": 75, "demPct": 31.8, "repPct": 66.8, "othPct": 1.4, "demVotes": 171577, "repVotes": 360836, "othVotes": 7812, "totalVotes": 540225, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "Senate", "freq": 2, "demSeats": 5, "repSeats": 24, "othSeats": 0, "totalSeats": 29, "demSeatsWon": 4, "repSeatsWon": 10, "othSeatsWon": 0, "seatsUp": 14, "demPct": 40.4, "repPct": 58.2, "othPct": 1.4, "demVotes": 106888, "repVotes": 154114, "othVotes": 3582, "totalVotes": 264584, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "House", "freq": 2, "demSeats": 14, "repSeats": 61, "othSeats": 0, "totalSeats": 75, "demSeatsWon": 14, "repSeatsWon": 61, "othSeatsWon": 0, "seatsUp": 75, "demPct": 29.6, "repPct": 68.4, "othPct": 2, "demVotes": 286130, "repVotes": 660073, "othVotes": 19234, "totalVotes": 965437, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "Senate", "freq": 2, "demSeats": 5, "repSeats": 24, "othSeats": 0, "totalSeats": 29, "demSeatsWon": 1, "repSeatsWon": 15, "othSeatsWon": 0, "seatsUp": 16, "demPct": 18.6, "repPct": 80.1, "othPct": 1.3, "demVotes": 94675, "repVotes": 406835, "othVotes": 6445, "totalVotes": 507955, "source": "Klarner SLERS 1967-2022" }
  ],
  "Vermont": [
    { "year": 2024, "type": "House", "freq": 2, "demSeats": 87, "repSeats": 56, "othSeats": 7, "totalSeats": 150, "demSeatsWon": 87, "repSeatsWon": 56, "othSeatsWon": 7, "seatsUp": 150, "demPct": 57.1, "repPct": 38.4, "othPct": 4.5, "demVotes": 259479, "repVotes": 174570, "othVotes": 20481, "totalVotes": 454530, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2024, "type": "Senate", "freq": 2, "demSeats": 16, "repSeats": 13, "othSeats": 1, "totalSeats": 30, "demSeatsWon": 16, "repSeatsWon": 13, "othSeatsWon": 1, "seatsUp": 30, "demPct": 54.8, "repPct": 41.1, "othPct": 4.1, "demVotes": 362699, "repVotes": 271959, "othVotes": 27389, "totalVotes": 662047, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2022, "type": "House", "freq": 2, "demSeats": 104, "repSeats": 38, "othSeats": 8, "totalSeats": 150, "demSeatsWon": 109, "repSeatsWon": 38, "othSeatsWon": 3, "seatsUp": 150, "demPct": 64.9, "repPct": 31.4, "othPct": 3.7, "demVotes": 238536, "repVotes": 115456, "othVotes": 13726, "totalVotes": 367718, "source": "Klarner SLERS 1967-2022" },
    { "year": 2022, "type": "Senate", "freq": 2, "demSeats": 22, "repSeats": 7, "othSeats": 1, "totalSeats": 30, "demSeatsWon": 23, "repSeatsWon": 7, "othSeatsWon": 0, "seatsUp": 30, "demPct": 67.1, "repPct": 31.1, "othPct": 1.9, "demVotes": 359178, "repVotes": 166419, "othVotes": 10040, "totalVotes": 535637, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "House", "freq": 2, "demSeats": 92, "repSeats": 46, "othSeats": 12, "totalSeats": 150, "demSeatsWon": 99, "repSeatsWon": 46, "othSeatsWon": 5, "seatsUp": 150, "demPct": 59, "repPct": 34.9, "othPct": 6.1, "demVotes": 282616, "repVotes": 167095, "othVotes": 29207, "totalVotes": 478918, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "Senate", "freq": 2, "demSeats": 21, "repSeats": 7, "othSeats": 2, "totalSeats": 30, "demSeatsWon": 23, "repSeatsWon": 7, "othSeatsWon": 0, "seatsUp": 30, "demPct": 59.6, "repPct": 34.9, "othPct": 5.6, "demVotes": 532151, "repVotes": 311445, "othVotes": 49813, "totalVotes": 893409, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "House", "freq": 2, "demSeats": 95, "repSeats": 43, "othSeats": 12, "totalSeats": 150, "demSeatsWon": 102, "repSeatsWon": 43, "othSeatsWon": 5, "seatsUp": 150, "demPct": 63.5, "repPct": 29.8, "othPct": 6.7, "demVotes": 227466, "repVotes": 106709, "othVotes": 24022, "totalVotes": 358197, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "Senate", "freq": 2, "demSeats": 22, "repSeats": 6, "othSeats": 2, "totalSeats": 30, "demSeatsWon": 22, "repSeatsWon": 6, "othSeatsWon": 2, "seatsUp": 30, "demPct": 67.2, "repPct": 26, "othPct": 6.8, "demVotes": 462785, "repVotes": 178737, "othVotes": 46696, "totalVotes": 688218, "source": "Vermont Secretary of State election archive" },
    { "year": 2016, "type": "House", "freq": 2, "demSeats": 83, "repSeats": 53, "othSeats": 14, "totalSeats": 150, "demSeatsWon": 90, "repSeatsWon": 53, "othSeatsWon": 7, "seatsUp": 150, "demPct": 54.7, "repPct": 38.2, "othPct": 7.1, "demVotes": 223009, "repVotes": 155502, "othVotes": 29018, "totalVotes": 407529, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "Senate", "freq": 2, "demSeats": 21, "repSeats": 7, "othSeats": 2, "totalSeats": 30, "demSeatsWon": 23, "repSeatsWon": 7, "othSeatsWon": 0, "seatsUp": 30, "demPct": 68.4, "repPct": 26.6, "othPct": 5, "demVotes": 483282, "repVotes": 188047, "othVotes": 35305, "totalVotes": 706634, "source": "Klarner SLERS 1967-2022; Chittenden from the Vermont election archive" },
    { "year": 2014, "type": "House", "freq": 2, "demSeats": 85, "repSeats": 53, "othSeats": 12, "totalSeats": 150, "demSeatsWon": 85, "repSeatsWon": 53, "othSeatsWon": 12, "seatsUp": 150, "demPct": 55.7, "repPct": 37.4, "othPct": 6.9, "demVotes": 142102, "repVotes": 95572, "othVotes": 17527, "totalVotes": 255201, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "Senate", "freq": 2, "demSeats": 19, "repSeats": 9, "othSeats": 2, "totalSeats": 30, "demSeatsWon": 19, "repSeatsWon": 9, "othSeatsWon": 2, "seatsUp": 30, "demPct": 65.2, "repPct": 28.6, "othPct": 6.2, "demVotes": 296294, "repVotes": 129840, "othVotes": 28088, "totalVotes": 454222, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "House", "freq": 2, "demSeats": 96, "repSeats": 45, "othSeats": 9, "totalSeats": 150, "demSeatsWon": 96, "repSeatsWon": 45, "othSeatsWon": 9, "seatsUp": 150, "demPct": 61, "repPct": 32.3, "othPct": 6.6, "demVotes": 229415, "repVotes": 121513, "othVotes": 24941, "totalVotes": 375869, "note": "Franklin-5: Albert Pearce (R) corrected from D (2026-12-19)", "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "Senate", "freq": 2, "demSeats": 21, "repSeats": 7, "othSeats": 2, "totalSeats": 30, "demSeatsWon": 21, "repSeatsWon": 7, "othSeatsWon": 2, "seatsUp": 30, "demPct": 69.4, "repPct": 19.9, "othPct": 10.7, "demVotes": 461571, "repVotes": 132702, "othVotes": 70981, "totalVotes": 665254, "source": "Klarner SLERS 1967-2022" }
  ],
  "Virginia": [
    { "year": 2025, "type": "House", "freq": 2, "demSeats": 64, "repSeats": 36, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 64, "repSeatsWon": 36, "othSeatsWon": 0, "seatsUp": 100, "demPct": 57.5, "repPct": 41.1, "othPct": 1.4, "demVotes": 1928900, "repVotes": 1377422, "othVotes": 46307, "totalVotes": 3352629, "source": "Wikipedia district tables; HD26 general election only" },
    { "year": 2023, "type": "House", "freq": 2, "demSeats": 51, "repSeats": 49, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 51, "repSeatsWon": 49, "othSeatsWon": 0, "seatsUp": 100, "demPct": 49.5, "repPct": 47.7, "othPct": 2.8, "demVotes": 1186887, "repVotes": 1144445, "othVotes": 66101, "totalVotes": 2397433, "source": "Wikipedia district tables; HD6, 24, 35, 41, 89 from the Department of Elections results" },
    { "year": 2023, "type": "Senate", "freq": 4, "demSeats": 21, "repSeats": 19, "othSeats": 0, "totalSeats": 40, "demSeatsWon": 21, "repSeatsWon": 19, "othSeatsWon": 0, "seatsUp": 40, "demPct": 49.8, "repPct": 48.4, "othPct": 1.8, "demVotes": 1229329, "repVotes": 1193581, "othVotes": 43471, "totalVotes": 2466381, "source": "Wikipedia district tables; SD7, SD9, SD38 from the Department of Elections results" },
    { "year": 2021, "type": "House", "freq": 2, "demSeats": 48, "repSeats": 52, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 48, "repSeatsWon": 52, "othSeatsWon": 0, "seatsUp": 100, "demPct": 47.8, "repPct": 51.9, "othPct": 0.3, "demVotes": 1535866, "repVotes": 1666118, "othVotes": 8435, "totalVotes": 3210419, "source": "Klarner SLERS 1967-2022" },
    { "year": 2019, "type": "House", "freq": 2, "demSeats": 55, "repSeats": 45, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 55, "repSeatsWon": 45, "othSeatsWon": 0, "seatsUp": 100, "demPct": 53.7, "repPct": 44.8, "othPct": 1.4, "demVotes": 1204406, "repVotes": 1004267, "othVotes": 32482, "totalVotes": 2241155, "source": "Klarner SLERS 1967-2022" },
    { "year": 2019, "type": "Senate", "freq": 4, "demSeats": 21, "repSeats": 19, "othSeats": 0, "totalSeats": 40, "demSeatsWon": 21, "repSeatsWon": 19, "othSeatsWon": 0, "seatsUp": 40, "demPct": 54.6, "repPct": 40.3, "othPct": 5.1, "demVotes": 1212836, "repVotes": 893877, "othVotes": 112984, "totalVotes": 2219697, "source": "Klarner SLERS 1967-2022; SD33 from the VEST 2019 general-election precinct file" },
    { "year": 2017, "type": "House", "freq": 2, "demSeats": 49, "repSeats": 51, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 49, "repSeatsWon": 51, "othSeatsWon": 0, "seatsUp": 100, "demPct": 54, "repPct": 44.6, "othPct": 1.4, "demVotes": 1304241, "repVotes": 1076081, "othVotes": 34813, "totalVotes": 2415135, "source": "Klarner SLERS 1967-2022" },
    { "year": 2015, "type": "House", "freq": 2, "demSeats": 34, "repSeats": 66, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 34, "repSeatsWon": 66, "othSeatsWon": 0, "seatsUp": 100, "demPct": 35.3, "repPct": 62.4, "othPct": 2.3, "demVotes": 451865, "repVotes": 798868, "othVotes": 29592, "totalVotes": 1280325, "source": "Klarner SLERS 1967-2022" },
    { "year": 2015, "type": "Senate", "freq": 4, "demSeats": 19, "repSeats": 21, "othSeats": 0, "totalSeats": 40, "demSeatsWon": 19, "repSeatsWon": 21, "othSeatsWon": 0, "seatsUp": 40, "demPct": 44.7, "repPct": 53.7, "othPct": 1.7, "demVotes": 596198, "repVotes": 716331, "othVotes": 22202, "totalVotes": 1334731, "source": "Klarner SLERS 1967-2022" },
    { "year": 2013, "type": "House", "freq": 2, "demSeats": 33, "repSeats": 67, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 33, "repSeatsWon": 67, "othSeatsWon": 0, "seatsUp": 100, "demPct": 41.3, "repPct": 55, "othPct": 3.6, "demVotes": 817066, "repVotes": 1088032, "othVotes": 71509, "totalVotes": 1976607, "source": "Klarner SLERS 1967-2022" }
  ],
  "Washington": [
    { "year": 2024, "type": "House", "freq": 2, "demSeats": 59, "repSeats": 39, "othSeats": 0, "totalSeats": 98, "demSeatsWon": 59, "repSeatsWon": 39, "othSeatsWon": 0, "seatsUp": 98, "demPct": 54.1, "repPct": 43.1, "othPct": 2.8, "demVotes": 3782223, "repVotes": 3008595, "othVotes": 197618, "totalVotes": 6988436, "source": "MEDSL Precinct-Level Returns 2024 by Individual State" },
    { "year": 2024, "type": "Senate", "freq": 2, "demSeats": 30, "repSeats": 19, "othSeats": 0, "totalSeats": 49, "demSeatsWon": 13, "repSeatsWon": 12, "othSeatsWon": 0, "seatsUp": 25, "demPct": 52.4, "repPct": 46.9, "othPct": 0.7, "demVotes": 979681, "repVotes": 876692, "othVotes": 13750, "totalVotes": 1870123, "source": "MEDSL Precinct-Level Returns 2024 by Individual State" },
    { "year": 2022, "type": "House", "freq": 2, "demSeats": 58, "repSeats": 40, "othSeats": 0, "totalSeats": 98, "demSeatsWon": 58, "repSeatsWon": 40, "othSeatsWon": 0, "seatsUp": 98, "demPct": 52.6, "repPct": 46.2, "othPct": 1.3, "demVotes": 2937173, "repVotes": 2581809, "othVotes": 70175, "totalVotes": 5589157, "source": "Klarner SLERS 1967-2022" },
    { "year": 2022, "type": "Senate", "freq": 2, "demSeats": 29, "repSeats": 20, "othSeats": 0, "totalSeats": 49, "demSeatsWon": 18, "repSeatsWon": 7, "othSeatsWon": 0, "seatsUp": 25, "demPct": 57.2, "repPct": 39.6, "othPct": 3.2, "demVotes": 793534, "repVotes": 548951, "othVotes": 44013, "totalVotes": 1386498, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "House", "freq": 2, "demSeats": 57, "repSeats": 41, "othSeats": 0, "totalSeats": 98, "demSeatsWon": 57, "repSeatsWon": 41, "othSeatsWon": 0, "seatsUp": 98, "demPct": 55.2, "repPct": 42.4, "othPct": 2.4, "demVotes": 4142482, "repVotes": 3179128, "othVotes": 182721, "totalVotes": 7504331, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "Senate", "freq": 2, "demSeats": 28, "repSeats": 21, "othSeats": 0, "totalSeats": 49, "demSeatsWon": 13, "repSeatsWon": 13, "othSeatsWon": 0, "seatsUp": 26, "demPct": 49.6, "repPct": 49, "othPct": 1.4, "demVotes": 987057, "repVotes": 975687, "othVotes": 27578, "totalVotes": 1990322, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "House", "freq": 2, "demSeats": 57, "repSeats": 41, "othSeats": 0, "totalSeats": 98, "demSeatsWon": 57, "repSeatsWon": 41, "othSeatsWon": 0, "seatsUp": 98, "demPct": 59.3, "repPct": 38.1, "othPct": 2.7, "demVotes": 3447724, "repVotes": 2214282, "othVotes": 155351, "totalVotes": 5817357, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "Senate", "freq": 2, "demSeats": 28, "repSeats": 21, "othSeats": 0, "totalSeats": 49, "demSeatsWon": 17, "repSeatsWon": 8, "othSeatsWon": 0, "seatsUp": 25, "demPct": 64.5, "repPct": 33.9, "othPct": 1.5, "demVotes": 982741, "repVotes": 516476, "othVotes": 23245, "totalVotes": 1522462, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "House", "freq": 2, "demSeats": 50, "repSeats": 48, "othSeats": 0, "totalSeats": 98, "demSeatsWon": 50, "repSeatsWon": 48, "othSeatsWon": 0, "seatsUp": 98, "demPct": 50.7, "repPct": 42.8, "othPct": 6.5, "demVotes": 2932484, "repVotes": 2474126, "othVotes": 375077, "totalVotes": 5781687, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "Senate", "freq": 2, "demSeats": 25, "repSeats": 24, "othSeats": 0, "totalSeats": 49, "demSeatsWon": 13, "repSeatsWon": 13, "othSeatsWon": 0, "seatsUp": 26, "demPct": 44.1, "repPct": 45.9, "othPct": 10, "demVotes": 683212, "repVotes": 711606, "othVotes": 154383, "totalVotes": 1549201, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "House", "freq": 2, "demSeats": 51, "repSeats": 47, "othSeats": 0, "totalSeats": 98, "demSeatsWon": 51, "repSeatsWon": 47, "othSeatsWon": 0, "seatsUp": 98, "demPct": 48.6, "repPct": 47.3, "othPct": 4.1, "demVotes": 1839583, "repVotes": 1791268, "othVotes": 155274, "totalVotes": 3786125, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "Senate", "freq": 2, "demSeats": 24, "repSeats": 25, "othSeats": 0, "totalSeats": 49, "demSeatsWon": 13, "repSeatsWon": 12, "othSeatsWon": 0, "seatsUp": 25, "demPct": 54.7, "repPct": 45.3, "othPct": 0, "demVotes": 544306, "repVotes": 450064, "othVotes": 0, "totalVotes": 994370, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "House", "freq": 2, "demSeats": 55, "repSeats": 43, "othSeats": 0, "totalSeats": 98, "demSeatsWon": 55, "repSeatsWon": 43, "othSeatsWon": 0, "seatsUp": 98, "demPct": 53.3, "repPct": 44.3, "othPct": 2.4, "demVotes": 2892897, "repVotes": 2403343, "othVotes": 128632, "totalVotes": 5424872, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "Senate", "freq": 2, "demSeats": 26, "repSeats": 23, "othSeats": 0, "totalSeats": 49, "demSeatsWon": 12, "repSeatsWon": 14, "othSeatsWon": 0, "seatsUp": 26, "demPct": 48.8, "repPct": 49.6, "othPct": 1.6, "demVotes": 712691, "repVotes": 725617, "othVotes": 23455, "totalVotes": 1461763, "source": "Klarner SLERS 1967-2022" }
  ],
  "West Virginia": [
    { "year": 2024, "type": "House", "freq": 2, "demSeats": 9, "repSeats": 91, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 9, "repSeatsWon": 91, "othSeatsWon": 0, "seatsUp": 100, "demPct": 22.2, "repPct": 77.5, "othPct": 0.4, "demVotes": 152468, "repVotes": 533240, "othVotes": 2547, "totalVotes": 688255, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2024, "type": "Senate", "freq": 2, "demSeats": 2, "repSeats": 32, "othSeats": 0, "totalSeats": 34, "demSeatsWon": 1, "repSeatsWon": 16, "othSeatsWon": 0, "seatsUp": 17, "demPct": 19.9, "repPct": 79, "othPct": 1.1, "demVotes": 134343, "repVotes": 534558, "othVotes": 7359, "totalVotes": 676260, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2022, "type": "House", "freq": 2, "demSeats": 12, "repSeats": 88, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 12, "repSeatsWon": 88, "othSeatsWon": 0, "seatsUp": 100, "demPct": 30.1, "repPct": 68.8, "othPct": 1.1, "demVotes": 138761, "repVotes": 316621, "othVotes": 5131, "totalVotes": 460513, "source": "Klarner SLERS 1967-2022" },
    { "year": 2022, "type": "Senate", "freq": 2, "demSeats": 4, "repSeats": 30, "othSeats": 0, "totalSeats": 34, "demSeatsWon": 1, "repSeatsWon": 16, "othSeatsWon": 0, "seatsUp": 17, "demPct": 28.7, "repPct": 67.2, "othPct": 4.1, "demVotes": 131325, "repVotes": 307231, "othVotes": 18871, "totalVotes": 457427, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "House", "freq": 2, "demSeats": 24, "repSeats": 76, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 24, "repSeatsWon": 76, "othSeatsWon": 0, "seatsUp": 100, "demPct": 40.5, "repPct": 58.8, "othPct": 0.7, "demVotes": 521121, "repVotes": 757431, "othVotes": 8781, "totalVotes": 1287333, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "Senate", "freq": 2, "demSeats": 11, "repSeats": 23, "othSeats": 0, "totalSeats": 34, "demSeatsWon": 3, "repSeatsWon": 14, "othSeatsWon": 0, "seatsUp": 17, "demPct": 36.2, "repPct": 61.9, "othPct": 1.8, "demVotes": 270253, "repVotes": 461931, "othVotes": 13727, "totalVotes": 745911, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "House", "freq": 2, "demSeats": 41, "repSeats": 59, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 41, "repSeatsWon": 59, "othSeatsWon": 0, "seatsUp": 100, "demPct": 47.8, "repPct": 49.8, "othPct": 2.4, "demVotes": 499867, "repVotes": 520509, "othVotes": 25543, "totalVotes": 1045919, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "Senate", "freq": 2, "demSeats": 14, "repSeats": 20, "othSeats": 0, "totalSeats": 34, "demSeatsWon": 8, "repSeatsWon": 9, "othSeatsWon": 0, "seatsUp": 17, "demPct": 44.1, "repPct": 53.4, "othPct": 2.5, "demVotes": 252564, "repVotes": 306182, "othVotes": 14567, "totalVotes": 573313, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "House", "freq": 2, "demSeats": 37, "repSeats": 63, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 37, "repSeatsWon": 63, "othSeatsWon": 0, "seatsUp": 100, "demPct": 45.6, "repPct": 53, "othPct": 1.4, "demVotes": 542921, "repVotes": 630498, "othVotes": 16169, "totalVotes": 1189588, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "Senate", "freq": 2, "demSeats": 12, "repSeats": 22, "othSeats": 0, "totalSeats": 34, "demSeatsWon": 6, "repSeatsWon": 12, "othSeatsWon": 0, "seatsUp": 18, "demPct": 47.4, "repPct": 52.1, "othPct": 0.5, "demVotes": 345607, "repVotes": 379433, "othVotes": 3521, "totalVotes": 728561, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "Senate", "freq": 2, "demSeats": 16, "repSeats": 18, "othSeats": 0, "totalSeats": 34, "demSeatsWon": 6, "repSeatsWon": 11, "othSeatsWon": 0, "seatsUp": 17, "demPct": 43.6, "repPct": 55.9, "othPct": 0.5, "demVotes": 186661, "repVotes": 239003, "othVotes": 2192, "totalVotes": 427856, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "House", "freq": 2, "demSeats": 36, "repSeats": 64, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 36, "repSeatsWon": 64, "othSeatsWon": 0, "seatsUp": 100, "demPct": 43.2, "repPct": 54.9, "othPct": 1.8, "demVotes": 342503, "repVotes": 435190, "othVotes": 14303, "totalVotes": 791996, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "Senate", "freq": 2, "demSeats": 25, "repSeats": 9, "othSeats": 0, "totalSeats": 34, "demSeatsWon": 11, "repSeatsWon": 6, "othSeatsWon": 0, "seatsUp": 17, "demPct": 61.5, "repPct": 37.3, "othPct": 1.2, "demVotes": 345970, "repVotes": 209718, "othVotes": 6847, "totalVotes": 562535, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "House", "freq": 2, "demSeats": 54, "repSeats": 46, "othSeats": 0, "totalSeats": 100, "demSeatsWon": 54, "repSeatsWon": 46, "othSeatsWon": 0, "seatsUp": 100, "demPct": 52.5, "repPct": 46.8, "othPct": 0.7, "demVotes": 582668, "repVotes": 519591, "othVotes": 8144, "totalVotes": 1110403, "source": "Klarner SLERS 1967-2022" },
    { "year": 2010, "type": "Senate", "freq": 2, "demSeats": 28, "repSeats": 6, "othSeats": 0, "totalSeats": 34, "demPct": 57, "repPct": 41.8, "demVotes": 315959, "repVotes": 231902, "totalVotes": 554332, "source": "Wikipedia (unverified)" }
  ],
  "Wisconsin": [
    { "year": 2024, "type": "House", "freq": 2, "demSeats": 45, "repSeats": 54, "othSeats": 0, "totalSeats": 99, "demSeatsWon": 45, "repSeatsWon": 54, "othSeatsWon": 0, "seatsUp": 99, "demPct": 48.7, "repPct": 50.4, "othPct": 0.8, "demVotes": 1575590, "repVotes": 1630817, "othVotes": 26508, "totalVotes": 3232915, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2024, "type": "Senate", "freq": 2, "demSeats": 15, "repSeats": 18, "othSeats": 0, "totalSeats": 33, "demSeatsWon": 10, "repSeatsWon": 6, "othSeatsWon": 0, "seatsUp": 16, "demPct": 56.6, "repPct": 42.7, "othPct": 0.7, "demVotes": 861272, "repVotes": 650328, "othVotes": 10049, "totalVotes": 1521649, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2022, "type": "House", "freq": 2, "demSeats": 35, "repSeats": 64, "othSeats": 0, "totalSeats": 99, "demSeatsWon": 35, "repSeatsWon": 64, "othSeatsWon": 0, "seatsUp": 99, "demPct": 44.7, "repPct": 53.6, "othPct": 1.7, "demVotes": 1121467, "repVotes": 1343509, "othVotes": 43477, "totalVotes": 2508453, "source": "Klarner SLERS 1967-2022" },
    { "year": 2022, "type": "Senate", "freq": 2, "demSeats": 11, "repSeats": 22, "othSeats": 0, "totalSeats": 33, "demSeatsWon": 5, "repSeatsWon": 12, "othSeatsWon": 0, "seatsUp": 17, "demPct": 38.1, "repPct": 61.9, "othPct": 0, "demVotes": 474663, "repVotes": 772131, "othVotes": 0, "totalVotes": 1246794, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "House", "freq": 2, "demSeats": 38, "repSeats": 61, "othSeats": 0, "totalSeats": 99, "demSeatsWon": 38, "repSeatsWon": 61, "othSeatsWon": 0, "seatsUp": 99, "demPct": 45.5, "repPct": 54.1, "othPct": 0.4, "demVotes": 1402100, "repVotes": 1665487, "othVotes": 12887, "totalVotes": 3080474, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "Senate", "freq": 2, "demSeats": 12, "repSeats": 21, "othSeats": 0, "totalSeats": 33, "demSeatsWon": 6, "repSeatsWon": 10, "othSeatsWon": 0, "seatsUp": 16, "demPct": 50.3, "repPct": 49.7, "othPct": 0, "demVotes": 738391, "repVotes": 729128, "othVotes": 0, "totalVotes": 1467519, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "House", "freq": 2, "demSeats": 36, "repSeats": 63, "othSeats": 0, "totalSeats": 99, "demSeatsWon": 36, "repSeatsWon": 63, "othSeatsWon": 0, "seatsUp": 99, "demPct": 53.4, "repPct": 45.1, "othPct": 1.4, "demVotes": 1306878, "repVotes": 1103505, "othVotes": 35199, "totalVotes": 2445582, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "Senate", "freq": 2, "demSeats": 14, "repSeats": 19, "othSeats": 0, "totalSeats": 33, "demSeatsWon": 6, "repSeatsWon": 11, "othSeatsWon": 0, "seatsUp": 17, "demPct": 47.2, "repPct": 52.8, "othPct": 0, "demVotes": 604218, "repVotes": 675015, "othVotes": 0, "totalVotes": 1279233, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "House", "freq": 2, "demSeats": 35, "repSeats": 64, "othSeats": 0, "totalSeats": 99, "demSeatsWon": 35, "repSeatsWon": 64, "othSeatsWon": 0, "seatsUp": 99, "demPct": 45.8, "repPct": 52.1, "othPct": 2.1, "demVotes": 1175779, "repVotes": 1337291, "othVotes": 55090, "totalVotes": 2568160, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "Senate", "freq": 2, "demSeats": 13, "repSeats": 20, "othSeats": 0, "totalSeats": 33, "demSeatsWon": 7, "repSeatsWon": 9, "othSeatsWon": 0, "seatsUp": 16, "demPct": 50.8, "repPct": 49.2, "othPct": 0, "demVotes": 639545, "repVotes": 618589, "othVotes": 0, "totalVotes": 1258134, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "House", "freq": 2, "demSeats": 36, "repSeats": 63, "othSeats": 0, "totalSeats": 99, "demSeatsWon": 36, "repSeatsWon": 63, "othSeatsWon": 0, "seatsUp": 99, "demPct": 42.6, "repPct": 56.4, "othPct": 1, "demVotes": 883470, "repVotes": 1170284, "othVotes": 21263, "totalVotes": 2075017, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "Senate", "freq": 2, "demSeats": 14, "repSeats": 19, "othSeats": 0, "totalSeats": 33, "demSeatsWon": 6, "repSeatsWon": 11, "othSeatsWon": 0, "seatsUp": 17, "demPct": 44.2, "repPct": 54.1, "othPct": 1.7, "demVotes": 509886, "repVotes": 623358, "othVotes": 20020, "totalVotes": 1153264, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "House", "freq": 2, "demSeats": 39, "repSeats": 60, "othSeats": 0, "totalSeats": 99, "demSeatsWon": 39, "repSeatsWon": 60, "othSeatsWon": 0, "seatsUp": 99, "demPct": 52.7, "repPct": 46.4, "othPct": 0.8, "demVotes": 1417359, "repVotes": 1248831, "othVotes": 22644, "totalVotes": 2688834, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "Senate", "freq": 2, "demSeats": 15, "repSeats": 18, "othSeats": 0, "totalSeats": 33, "demSeatsWon": 8, "repSeatsWon": 8, "othSeatsWon": 0, "seatsUp": 16, "demPct": 53.5, "repPct": 45.7, "othPct": 0.8, "demVotes": 696320, "repVotes": 593893, "othVotes": 10154, "totalVotes": 1300367, "source": "Klarner SLERS 1967-2022" }
  ],
  "Wyoming": [
    { "year": 2024, "type": "House", "freq": 2, "demSeats": 6, "repSeats": 56, "othSeats": 0, "totalSeats": 62, "demSeatsWon": 6, "repSeatsWon": 56, "othSeatsWon": 0, "seatsUp": 62, "demPct": 12, "repPct": 83.4, "othPct": 4.6, "demVotes": 28497, "repVotes": 197212, "othVotes": 10794, "totalVotes": 236503, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2024, "type": "Senate", "freq": 2, "demSeats": 2, "repSeats": 29, "othSeats": 0, "totalSeats": 31, "demSeatsWon": 0, "repSeatsWon": 15, "othSeatsWon": 0, "seatsUp": 15, "demPct": 6.6, "repPct": 89.8, "othPct": 3.6, "demVotes": 7742, "repVotes": 105174, "othVotes": 4227, "totalVotes": 117143, "source": "MEDSL State Precinct-Level Returns 2024" },
    { "year": 2022, "type": "House", "freq": 2, "demSeats": 5, "repSeats": 57, "othSeats": 0, "totalSeats": 62, "demSeatsWon": 5, "repSeatsWon": 57, "othSeatsWon": 0, "seatsUp": 62, "demPct": 13.1, "repPct": 79.2, "othPct": 7.7, "demVotes": 22939, "repVotes": 138719, "othVotes": 13502, "totalVotes": 175160, "source": "Klarner SLERS 1967-2022" },
    { "year": 2022, "type": "Senate", "freq": 2, "demSeats": 2, "repSeats": 29, "othSeats": 0, "totalSeats": 31, "demSeatsWon": 2, "repSeatsWon": 14, "othSeatsWon": 0, "seatsUp": 16, "demPct": 18.1, "repPct": 79, "othPct": 2.9, "demVotes": 15477, "repVotes": 67444, "othVotes": 2473, "totalVotes": 85394, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "House", "freq": 2, "demSeats": 7, "repSeats": 51, "othSeats": 2, "totalSeats": 60, "demSeatsWon": 7, "repSeatsWon": 51, "othSeatsWon": 2, "seatsUp": 60, "demPct": 16.5, "repPct": 78.9, "othPct": 4.6, "demVotes": 39962, "repVotes": 191247, "othVotes": 11129, "totalVotes": 242338, "source": "Klarner SLERS 1967-2022" },
    { "year": 2020, "type": "Senate", "freq": 2, "demSeats": 2, "repSeats": 28, "othSeats": 0, "totalSeats": 30, "demSeatsWon": 0, "repSeatsWon": 15, "othSeatsWon": 0, "seatsUp": 15, "demPct": 11.7, "repPct": 86.8, "othPct": 1.4, "demVotes": 14559, "repVotes": 107618, "othVotes": 1762, "totalVotes": 123939, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "House", "freq": 2, "demSeats": 9, "repSeats": 50, "othSeats": 1, "totalSeats": 60, "demSeatsWon": 9, "repSeatsWon": 50, "othSeatsWon": 1, "seatsUp": 60, "demPct": 20.5, "repPct": 75.3, "othPct": 4.2, "demVotes": 37172, "repVotes": 136565, "othVotes": 7523, "totalVotes": 181260, "source": "Klarner SLERS 1967-2022" },
    { "year": 2018, "type": "Senate", "freq": 2, "demSeats": 3, "repSeats": 27, "othSeats": 0, "totalSeats": 30, "demSeatsWon": 2, "repSeatsWon": 13, "othSeatsWon": 0, "seatsUp": 15, "demPct": 24.7, "repPct": 74.3, "othPct": 1, "demVotes": 21855, "repVotes": 65854, "othVotes": 889, "totalVotes": 88598, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "House", "freq": 2, "demSeats": 9, "repSeats": 51, "othSeats": 0, "totalSeats": 60, "demSeatsWon": 9, "repSeatsWon": 51, "othSeatsWon": 0, "seatsUp": 60, "demPct": 29, "repPct": 69.3, "othPct": 1.6, "demVotes": 68510, "repVotes": 163470, "othVotes": 3857, "totalVotes": 235837, "source": "Klarner SLERS 1967-2022" },
    { "year": 2016, "type": "Senate", "freq": 2, "demSeats": 3, "repSeats": 27, "othSeats": 0, "totalSeats": 30, "demSeatsWon": 1, "repSeatsWon": 14, "othSeatsWon": 0, "seatsUp": 15, "demPct": 21.9, "repPct": 71, "othPct": 7.1, "demVotes": 26440, "repVotes": 85881, "othVotes": 8570, "totalVotes": 120891, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "House", "freq": 2, "demSeats": 9, "repSeats": 51, "othSeats": 0, "totalSeats": 60, "demSeatsWon": 9, "repSeatsWon": 51, "othSeatsWon": 0, "seatsUp": 60, "demPct": 17.9, "repPct": 80.2, "othPct": 1.9, "demVotes": 26115, "repVotes": 117072, "othVotes": 2810, "totalVotes": 145997, "source": "Klarner SLERS 1967-2022" },
    { "year": 2014, "type": "Senate", "freq": 2, "demSeats": 4, "repSeats": 26, "othSeats": 0, "totalSeats": 30, "demSeatsWon": 2, "repSeatsWon": 13, "othSeatsWon": 0, "seatsUp": 15, "demPct": 20.3, "repPct": 79.7, "othPct": 0, "demVotes": 14276, "repVotes": 56142, "othVotes": 0, "totalVotes": 70418, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "House", "freq": 2, "demSeats": 8, "repSeats": 52, "othSeats": 0, "totalSeats": 60, "demSeatsWon": 8, "repSeatsWon": 52, "othSeatsWon": 0, "seatsUp": 60, "demPct": 17.7, "repPct": 79.9, "othPct": 2.4, "demVotes": 38125, "repVotes": 172010, "othVotes": 5133, "totalVotes": 215268, "source": "Klarner SLERS 1967-2022" },
    { "year": 2012, "type": "Senate", "freq": 2, "demSeats": 4, "repSeats": 26, "othSeats": 0, "totalSeats": 30, "demSeatsWon": 2, "repSeatsWon": 13, "othSeatsWon": 0, "seatsUp": 15, "demPct": 10.2, "repPct": 86.2, "othPct": 3.6, "demVotes": 10686, "repVotes": 89919, "othVotes": 3753, "totalVotes": 104358, "source": "Klarner SLERS 1967-2022" }
  ]
};
