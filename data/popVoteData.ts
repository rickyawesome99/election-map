// National popular vote aggregates by race type and year.
// The votes, shares, margin and number of races are read from the standard's national sums
// (data/standard/aggregates/national.json, written by the standard build since 2026-12-24): regular races plus
// same-day specials, no seat counted twice, each candidate's votes to their own party. The rest of a row
// (final poll average, approval, seats) is entered by hand below.
// margin: rep_pct - dem_pct (positive = Rep wins, negative = Dem wins)
// voteMargin: rep_votes - dem_votes (same sign convention)
// presMargin: net presidential approval (app - disapp) at time of election

import nationalSums from "@/data/standard/aggregates/national.json";

export type PopVoteRow = {
  year: number;
  type: "President" | "House" | "Senate" | "Governor";
  totalRaces: number;
  demPct: number;
  repPct: number;
  margin: number;
  demVotes: number;
  repVotes: number;
  voteMargin: number;
  totalVotes: number;
  rcpFinal: number | null;
  presInc: "Obama" | "Trump" | "Biden";
  presApp: number;
  presDisapp: number;
  presMargin: number;
  seatsD: number;
  seatsR: number;
};

// presInc party: Obama/Biden = Dem, Trump = Rep
export function presIncParty(presInc: PopVoteRow["presInc"]): "dem" | "rep" {
  return presInc === "Trump" ? "rep" : "dem";
}

type HandRow = Omit<PopVoteRow, "totalRaces" | "demPct" | "repPct" | "margin" | "demVotes" | "repVotes" | "voteMargin" | "totalVotes">;

const round = (x: number, places: number) => Math.round(x * 10 ** places) / 10 ** places;

/** The row's votes from the standard's sums. Shares and margin to one decimal; two where the margin would
 *  otherwise print as 0.0 (Governor 2019: 320 votes), so a margin always names a leader. */
function withVotes(row: HandRow): PopVoteRow {
  const s = (nationalSums as Record<string, { races: number; demVotes: number; repVotes: number; totalVotes: number }>)[`${row.year}|${row.type.toLowerCase()}`];
  if (!s) throw new Error(`popVoteData: no national sum for ${row.year} ${row.type}`);
  const dem = (100 * s.demVotes) / s.totalVotes, rep = (100 * s.repVotes) / s.totalVotes;
  const places = round(rep - dem, 1) === 0 && s.repVotes !== s.demVotes ? 2 : 1;
  return {
    ...row, totalRaces: s.races, demPct: round(dem, places), repPct: round(rep, places), margin: round(rep - dem, places),
    demVotes: s.demVotes, repVotes: s.repVotes, voteMargin: s.repVotes - s.demVotes, totalVotes: s.totalVotes,
  };
}

const handRows: HandRow[] = [
  // President (seatsD/seatsR = electoral votes)
  { year: 2012, type: "President", rcpFinal: -0.7, presInc: "Obama", presApp: 50.1, presDisapp: 47.1, presMargin: 3.0, seatsD: 332, seatsR: 206 },
  { year: 2016, type: "President", rcpFinal: -3.2, presInc: "Obama", presApp: 52.4, presDisapp: 44.6, presMargin:   7.8, seatsD: 232, seatsR: 306 },
  { year: 2020, type: "President", rcpFinal: -7.2, presInc: "Trump", presApp: 45.9, presDisapp: 52.5, presMargin:  -6.6, seatsD: 306, seatsR: 232 },
  { year: 2024, type: "President", rcpFinal: -0.1, presInc: "Biden", presApp: 41.0, presDisapp: 56.2, presMargin: -15.2, seatsD: 226, seatsR: 312 },

  // House (seatsD/seatsR = total seats won)
  { year: 2012, type: "House", rcpFinal: 0.2, presInc: "Obama", presApp: 50.1, presDisapp: 47.1, presMargin: 3.0, seatsD: 201, seatsR: 234 },
  { year: 2014, type: "House", rcpFinal: 2.4, presInc: "Obama", presApp: 42.0, presDisapp: 53.3, presMargin: -11.3, seatsD: 188, seatsR: 247 },
  { year: 2016, type: "House", rcpFinal: -0.6, presInc: "Obama", presApp: 52.4, presDisapp: 44.6, presMargin:   7.8, seatsD: 194, seatsR: 241 },
  { year: 2018, type: "House", rcpFinal: -7.3, presInc: "Trump", presApp: 43.5, presDisapp: 53.2, presMargin:  -9.7, seatsD: 235, seatsR: 199 },
  { year: 2020, type: "House", rcpFinal: -6.8, presInc: "Trump", presApp: 45.9, presDisapp: 52.5, presMargin:  -6.6, seatsD: 222, seatsR: 213 },
  { year: 2022, type: "House", rcpFinal:  2.5, presInc: "Biden", presApp: 42.1, presDisapp: 54.6, presMargin: -12.5, seatsD: 213, seatsR: 222 },
  { year: 2024, type: "House", rcpFinal:  0.3, presInc: "Biden", presApp: 41.0, presDisapp: 56.2, presMargin: -15.2, seatsD: 215, seatsR: 220 },

  // Senate (seatsD/seatsR = total seats held after election)
  { year: 2012, type: "Senate", rcpFinal: null, presInc: "Obama", presApp: 50.1, presDisapp: 47.1, presMargin: 3.0, seatsD: 55, seatsR: 45 },
  { year: 2014, type: "Senate", rcpFinal: null, presInc: "Obama", presApp: 42.0, presDisapp: 53.3, presMargin: -11.3, seatsD: 46, seatsR: 54 },
  { year: 2016, type: "Senate", rcpFinal: null, presInc: "Obama", presApp: 52.4, presDisapp: 44.6, presMargin:   7.8, seatsD:  48, seatsR: 52 },
  { year: 2018, type: "Senate", rcpFinal: null, presInc: "Trump", presApp: 43.5, presDisapp: 53.2, presMargin:  -9.7, seatsD:  47, seatsR: 53 },
  { year: 2020, type: "Senate", rcpFinal: null, presInc: "Trump", presApp: 45.9, presDisapp: 52.5, presMargin:  -6.6, seatsD:  50, seatsR: 50 },
  { year: 2022, type: "Senate", rcpFinal: null, presInc: "Biden", presApp: 42.1, presDisapp: 54.6, presMargin: -12.5, seatsD:  51, seatsR: 49 },
  { year: 2024, type: "Senate", rcpFinal: null, presInc: "Biden", presApp: 41.0, presDisapp: 56.2, presMargin: -15.2, seatsD:  47, seatsR: 53 },

  // Governor (seatsD/seatsR = total governorships held after election)
  { year: 2012, type: "Governor", rcpFinal: null, presInc: "Obama", presApp: 50.1, presDisapp: 47.1, presMargin: 3.0, seatsD: 19, seatsR: 30 },
  { year: 2013, type: "Governor", rcpFinal: null, presInc: "Obama", presApp: 43.4, presDisapp: 51.9, presMargin: -8.5, seatsD: 21, seatsR: 29 },
  { year: 2014, type: "Governor", rcpFinal: null, presInc: "Obama", presApp: 42.0, presDisapp: 53.3, presMargin: -11.3, seatsD: 18, seatsR: 31 },
  { year: 2015, type: "Governor", rcpFinal: null, presInc: "Obama", presApp: 45.5, presDisapp: 51.0, presMargin: -5.5, seatsD: 18, seatsR: 31 },
  { year: 2016, type: "Governor", rcpFinal: null, presInc: "Obama", presApp: 52.4, presDisapp: 44.6, presMargin:   7.8,  seatsD: 15, seatsR: 34 },
  { year: 2017, type: "Governor", rcpFinal: null, presInc: "Trump", presApp: 38.7, presDisapp: 56.6, presMargin: -17.9,  seatsD: 16, seatsR: 33 },
  { year: 2018, type: "Governor", rcpFinal: null, presInc: "Trump", presApp: 43.5, presDisapp: 53.2, presMargin:  -9.7,  seatsD: 23, seatsR: 27 },
  { year: 2019, type: "Governor", rcpFinal: null, presInc: "Trump", presApp: 43.5, presDisapp: 54.3, presMargin: -10.8,  seatsD: 24, seatsR: 26 },
  { year: 2020, type: "Governor", rcpFinal: null, presInc: "Trump", presApp: 45.9, presDisapp: 52.5, presMargin:  -6.6,  seatsD: 23, seatsR: 27 },
  { year: 2021, type: "Governor", rcpFinal: null, presInc: "Biden", presApp: 43.0, presDisapp: 51.0, presMargin:  -8.0,  seatsD: 22, seatsR: 28 },
  { year: 2022, type: "Governor", rcpFinal: null, presInc: "Biden", presApp: 42.1, presDisapp: 54.6, presMargin: -12.5,  seatsD: 24, seatsR: 26 },
  { year: 2023, type: "Governor", rcpFinal: null, presInc: "Biden", presApp: 40.9, presDisapp: 55.6, presMargin: -14.7,  seatsD: 23, seatsR: 27 },
  { year: 2024, type: "Governor", rcpFinal: null, presInc: "Biden", presApp: 41.0, presDisapp: 56.2, presMargin: -15.2,  seatsD: 23, seatsR: 27 },
  { year: 2025, type: "Governor", rcpFinal: null, presInc: "Trump", presApp: 43.4, presDisapp: 54.4, presMargin: -11.0,  seatsD: 24, seatsR: 26 },
];

export const popVoteData: PopVoteRow[] = handRows.map(withVotes);
