import "server-only";
import { statesData } from "@/data/statesData";
import { candidateAddressSlug } from "@/lib/candidateSlug";
import { isRealName } from "@/lib/personName";
import { FIRST_PAST_ELECTION_YEAR, getPastElectionBySegment, listPastElections, type PastElection, type PastElectionCandidate, type PastElectionOffice } from "@/lib/pastElections";

// /analysis/top-performance: each state's best statewide showing for either party since 2012.
// Eligible: every president, U.S. Senate, governor and tracked statewide-office election with a
// past-election page (specials included; a race decided in a runoff counts on its runoff), where a
// Democrat faced a Republican and the two finished first and second. A race with no Democrat or no
// Republican on the ballot, with an independent or a second candidate of the same party in the
// other slot, or where someone else ran second (user rule 2026-12-20) is left out: a margin over
// nobody, or over the third-place finisher, is not a performance. The best one is the widest
// margin of all votes, each way.
//
// The page gets the 50 summaries (topStatewideStates); a state's two county maps are fetched when
// the reader reaches it (topStatewideCounties, served by app/api/top-statewide/[state]).

const OFFICES: PastElectionOffice[] = ["president", "senate", "governor", "statewide"];

// Whether a third candidate ran second. The results hold only the combined "other" vote, so a race
// is in doubt only where that total reaches the weaker of the two; there the by-county third
// candidates (lib/pastElections countyThird) settle it where they exist (Rhode Island's 2026
// governor race: Kenneth Block). Races in doubt with no such table, checked by hand 2026-12-20:
// the 2016 Alaska Senate race is out (Joe Miller, Libertarian, 29.2% to the Democrat's 11.6%); the
// 2022 Alaska governor race and Louisiana's 2015 insurance, 2019 agriculture, 2020 and 2022 Senate
// races are in (the other vote is split among several candidates, none ahead of the Democrat).
// A new race in doubt is kept until it is listed here.
const THIRD_RAN_SECOND = new Set(["/senate/ak2/2016"]);

function thirdRanSecond(e: PastElection): boolean {
  if (THIRD_RAN_SECOND.has(e.href)) return true;
  const weaker = Math.min(e.dem.votes ?? Infinity, e.rep.votes ?? Infinity);
  if ((e.otherVotes ?? 0) < weaker) return false;
  const byName = new Map<string, number>();
  for (const c of e.counties) if (c.third) byName.set(c.third.name, (byName.get(c.third.name) ?? 0) + c.third.votes);
  return Math.max(0, ...byName.values()) > weaker;
}

export type TopSide = {
  name: string;
  /** The candidate's page; null = plain text. */
  href: string | null;
  pct: number;
  votes: number | null;
  photo: string | null;
  incumbent: boolean;
};

export type TopRace = {
  office: PastElectionOffice;
  /** "President", "U.S. Senate", "Governor", or the statewide office's own name. */
  title: string;
  year: number;
  /** "Special" / "Runoff" / "Special runoff", or null for a regular general election. */
  tag: string | null;
  dateLabel: string;
  href: string;
  /** R-positive, points of all votes. */
  margin: number;
  voteMargin: number | null;
  dem: TopSide;
  rep: TopSide;
  otherPct: number | null;
  otherVotes: number | null;
  totalVotes: number | null;
  /** Counties with a result on file, of the state's counties. */
  counties: number;
  countiesInState: number;
};

export type TopStatewideState = {
  abbr: string;
  id: string;
  name: string;
  /** Eligible races the two were picked from. */
  races: number;
  /** Races set aside: no Democrat-against-Republican contest, or the two did not finish first and second. */
  setAside: number;
  dem: TopRace;
  rep: TopRace;
};

/** One county of a race's map; shares are worked out in the browser. `t` = a third candidate who finished first or second there. */
export type TopCounty = { f: string; n: string; d: number; r: number; v: number; t?: { name: string; tag: string; votes: number } };
export type TopStatewideCounties = { dem: TopCounty[]; rep: TopCounty[] };

type Loaded = { states: TopStatewideState[]; counties: Map<string, TopStatewideCounties> };
let cache: Loaded | null = null;

function side(c: PastElectionCandidate, stateAbbr: string): TopSide {
  const href = c.href !== undefined ? c.href : isRealName(c.name) ? `/candidates/${candidateAddressSlug(c.name, stateAbbr)}` : null;
  return { name: c.name, href, pct: c.pct, votes: c.votes, photo: c.photo, incumbent: c.incumbent };
}

function race(e: PastElection): TopRace {
  // A statewide office is named with its state ("Georgia Public Service Commission · District 3"); the page already says which state.
  const own = e.seatLabel && e.seatLabel !== e.officeLabel ? e.seatLabel : e.officeLabel;
  const title = e.office === "statewide" ? (own.startsWith(`${e.stateName} `) ? own.slice(e.stateName.length + 1) : own) : e.officeLabel;
  const tag = e.isSpecial && e.runoff ? "Special runoff" : e.isSpecial ? "Special" : e.runoff ? "Runoff" : null;
  return {
    office: e.office, title, year: e.year, tag, dateLabel: e.dateLabel, href: e.href,
    margin: e.margin, voteMargin: e.voteMargin,
    dem: side(e.dem, e.stateAbbr), rep: side(e.rep, e.stateAbbr),
    otherPct: e.otherPct, otherVotes: e.otherVotes, totalVotes: e.totalVotes,
    counties: e.counties.length, countiesInState: e.countiesInState,
  };
}

const countiesOf = (e: PastElection): TopCounty[] =>
  e.counties.map((c) => ({
    f: c.fips, n: c.name, d: c.result.demVotes, r: c.result.repVotes, v: c.result.totalVotes,
    ...(c.third ? { t: { name: c.third.name, tag: c.third.tag, votes: c.third.votes } } : {}),
  }));

function load(): Loaded {
  if (cache) return cache;
  const byState = new Map<string, { all: PastElection[]; setAside: number }>(statesData.map((s) => [s.abbr, { all: [], setAside: 0 }]));
  for (const office of OFFICES) {
    for (const { id, year } of listPastElections(office)) {
      const e = getPastElectionBySegment(office, id, year);
      if (!e || e.year < FIRST_PAST_ELECTION_YEAR) continue;
      const st = byState.get(e.stateAbbr);
      if (!st) continue; // the District of Columbia votes for president but is not one of the 50
      if (e.uncontested || e.dem.party !== "D" || e.rep.party !== "R" || thirdRanSecond(e)) { st.setAside++; continue; }
      st.all.push(e);
    }
  }
  const states: TopStatewideState[] = [];
  const counties = new Map<string, TopStatewideCounties>();
  for (const s of statesData) {
    const st = byState.get(s.abbr)!;
    if (!st.all.length) continue;
    // Widest margin each way; between equals, the race with more votes cast.
    const pick = (sign: 1 | -1) => st.all.reduce((best, e) => {
      const a = sign * e.margin, b = sign * best.margin;
      return a > b || (a === b && (e.totalVotes ?? 0) > (best.totalVotes ?? 0)) ? e : best;
    });
    const dem = pick(-1), rep = pick(1);
    states.push({ abbr: s.abbr, id: s.id, name: s.name, races: st.all.length, setAside: st.setAside, dem: race(dem), rep: race(rep) });
    counties.set(s.abbr, { dem: countiesOf(dem), rep: countiesOf(rep) });
  }
  cache = { states, counties };
  return cache;
}

export const topStatewideStates = (): TopStatewideState[] => load().states;
export const topStatewideCounties = (abbr: string): TopStatewideCounties | null => load().counties.get(abbr.toUpperCase()) ?? null;
