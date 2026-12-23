import "server-only";
import { thirdCandidateFileRows } from "@/lib/standard/countyFiles";
import { firstRoundFor, type FirstRound, type FirstRoundParty } from "@/lib/firstRound";
import { allSpecials, specialField, specialResultRows, heldOnElectionDay, type SpecialElection } from "@/lib/specialElections";
import {
  senateData, senateNoElection, senateHoldovers, governorData, governorNoElection, presPastResults, electionYear,
  houseData, housePastResults, houseDistrictInfo,
  type PastResult,
} from "@/lib/raceData";
import { FIPS_TO_STATE } from "@/lib/fips";
import { seatFlipped } from "@/lib/seatFlips";
import { houseDistrictCountyRows, houseDistrictCountyGaps, type HouseDistrictCountySource, type HouseDistrictCountyStatus } from "@/lib/houseDistrictCounty";
import { countySenateData, type CountyYearResult } from "@/lib/countySenateData";
import { countyGovernorData } from "@/lib/countyGovernorData";
import { countyPresidentialData } from "@/lib/countyPresidentialData";
import { raceCalendar } from "@/data/raceCalendar";
import { computeWarTable, rcvPartyVoteFor } from "@/lib/tplCompute";
import { historicalRacePolls, historicalPresidentPolls, earlyPollsMatch, type HistoricalRacePoll } from "@/lib/racePollsHistory";
import { candidatePhoto } from "@/lib/candidatePhotos";
import { candidatePageHref } from "@/lib/candidatePages";
import type { PastRaceRow } from "@/lib/pastRaceTableTypes";
import { countyPresidentialData as countyNames } from "@/lib/countyPresidentialData";
import { outsideRunnerUp } from "@/data/outsideRunnerUps";
import { raceResult2026, secondOutside, type RaceResult2026 } from "@/lib/raceResults2026";
import { rowLead, rowMargin, signedLead, type RowRunnerUp } from "@/lib/rowMargin";
import { racePolls } from "@/data/racePolls";
import type { RaceTurnoutYear } from "@/lib/raceTurnoutTypes";
import { statewideSeats, statewideCounties, statewideDistricts, topTicketDistricts, statewideRacesIn, type StatewideSeat, type StatewideRace } from "@/lib/statewideRaces";

// One page per past election, nested under its seat: /senate/pa2/2022, /governor/pa/2022,
// /president/pa/2020 (a state's presidential result; its "seat page" is the state page),
// /statewide/tx-attorney-general/2022 (a tracked down-ballot statewide office, lib/statewideRaces.ts;
// no seat page either, and unlike the others its pages run through the current election year).
// The 2026 Senate, governor and House races have pages too, once called: their results come from
// the saved count (lib/raceResults2026.ts), not forecastData's pastResults (see result2026()).
// This module resolves a seat URL id + year to everything that page shows. It is the only
// place that knows how seat ids map onto the forecast data's pastResults, so the seat pages,
// candidate pages, state pages and county pages all build their links through
// pastElectionHref() and never guess whether a page exists.

export type PastElectionOffice = "senate" | "governor" | "president" | "house" | "statewide";

export const FIRST_PAST_ELECTION_YEAR = 2012;

type Party = "D" | "R" | "I";

export type PastElectionCandidate = {
  name: string;
  party: Party;
  pct: number;
  votes: number | null;
  incumbent: boolean;
  appointed: boolean;
  /** The party as published when it is neither D nor R ("Libertarian"); statewide races only. */
  partyLabel?: string;
  photo: string | null;
  /** Signed toward this candidate; null when the WAR table has no row for them. */
  war: number | null;
  /** The candidate page, where the name links somewhere other than its bare slug (statewide races:
   *  most of these people have a page under "{name}-{st}"); null = no page, plain text. */
  href?: string | null;
};

export type PastElectionCounty = {
  fips: string;
  name: string;
  result: CountyYearResult;
  /** Same seat's previous election in this county, when the county data has it. */
  previous: CountyYearResult | null;
  /** The best-placed candidate outside the two slots, where they finished first or second in the
   *  county (data-entry/county_third_candidates.csv): the county map shades first place less second. */
  third?: { name: string; tag: string; votes: number; pct: number };
  /** House only: the county is shared with another district on this year's map. */
  houseSplit?: boolean;
  /** House only: false when the Census county × district intersection has no piece to paint. */
  hasGeometry?: boolean;
};

export type HouseMapInfo = {
  /** TopoJSON of county × district pieces for this state on this year's map. */
  piecesUrl: string;
  district: number;
  /** Year of the congressional map the pieces were cut from. */
  mapYear: number;
  /** The district was redrawn for this election, so county comparisons cross a boundary change. */
  linesChanged: boolean;
  /** Split counties the precinct file could not split (drawn as "no data"). */
  gaps: { fips: string; name: string }[];
  /** Counties the district shares with another district. */
  splitCounties: number;
  /** Where every county row of this district came from, and whether they reproduce the certified total. */
  source: HouseDistrictCountySource | null;
  status: HouseDistrictCountyStatus | null;
};

/** The WAR table's expectation for the race, R-positive, and its parts (baseline + incumbency +
 *  structural money + other House races = expected, exactly). */
export type PastElectionModel = {
  expected: number;
  residual: number;
  /** The baseline before incumbency and money: the rest of the ballot that year, the modelled lean, or a blend. */
  baseline: number;
  /** 0–1: the rest of the ballot's share of `baseline` (the rest is the modelled lean); 0 when nothing else was on the ballot. */
  ballotWeight: number;
  ballotMargin: number | null;
  leanMargin: number;
  incumbency: number;
  money: number;
  houseOthers: number;
  /** (R$ − D$)/(R$ + D$) × 100: what was raised, and what a generic pair here would be expected to raise. */
  moneyGapPct: number | null;
  structuralGapPct: number;
};

export type PastElectionPolling = {
  /** Polls whose field period ended within the window before election day. */
  polls: HistoricalRacePoll[];
  windowDays: number;
  /** The day the window counts back from (ISO): the November general, or the decisive round. */
  electionDay: string;
  /** Mean of (dem − rep) across the window, D-positive. */
  avgDemMargin: number;
  /** Actual D-margin minus polled D-margin; positive = polls understated Democrats. Null for runoffs. */
  errorTowardDem: number | null;
  totalPolls: number;
};

export type PastElection = {
  office: PastElectionOffice;
  /** "U.S. Senate" | "Governor" | "President" | "U.S. House", or a statewide office's own name. */
  officeLabel: string;
  seatId: string;
  /** The seat's page; null for a House district that no longer exists (no page to link to). */
  seatHref: string | null;
  seatLabel: string;
  /** House districts eliminated at a redraw (CA-53, IL-18…): the last year it was elected and the
   *  first election held without it. lostSeat: the state's seat count fell, so the number is gone. */
  retired: { lastYear: number; goneFrom: number; lostSeat: boolean } | null;
  stateAbbr: string;
  stateName: string;
  year: number;
  href: string;
  isSpecial: boolean;
  seatClass: number | null;
  /** President only: the state's electoral votes (statewide, excluding ME/NE district votes). */
  electoralVotes: number | null;
  /** President only, ME/NE: the congressional-district electoral votes awarded separately. */
  districtResults: { label: string; margin: number; electoralVotes: number }[];
  /** House only. */
  house: HouseMapInfo | null;
  /** Statewide races only: the race by congressional district on that year's House lines (empty for
   *  the other offices and where it could not be built). `previous` is the seat's previous election
   *  in the same district, null when the district's lines changed in between. */
  congressionalDistricts: { geoid: string; name: string; href: string | null; result: CountyYearResult; previous: CountyYearResult | null; estPct: number; missingPct: number }[];
  /** How the divided counties of `congressionalDistricts` were split. */
  congressionalDistrictMethod: "official" | "statewide" | "published" | "counties + precinct votes" | "counties + top of ticket" | null;
  /** Statewide races only: where the result came from and whether the county rows reproduce it. */
  statewide: { source: string; status: "ok" | "check" | "no_county"; note: string; short: string } | null;
  /** True when the stored figures are the runoff (GA 2020/2022, LA 2016, MS 2018 special…). */
  runoff: boolean;
  /** The round before the runoff (every candidate, by county and by district), when the race had one. */
  firstRound: FirstRound | null;
  /** Ranked-choice races where TPL reads the first-choice party vote instead of `margin`: every Republican
   *  less every Democrat, R-positive points of all votes. The model block's residual is measured from it. */
  partyMargin: number | null;
  /** The polls block scores the polls against partyMargin (Alaska, won on first choices: no final round was counted). */
  pollsReadPartyVote: boolean;
  /** Date of the decisive round, ISO. */
  decidedOn: string;
  /** "General election, November 8, 2022" / "Runoff, December 6, 2022" */
  dateLabel: string;
  dem: PastElectionCandidate;
  rep: PastElectionCandidate;
  /** Who finished second, where that is neither `dem` nor `rep` (data/outsideRunnerUps.ts, and the 2026
   *  count). `lead` and `voteLead` are the winner's over them, what the page prints as the margin; `margin` stays
   *  Republican less Democrat, which swing, TPL and the polls read. Their votes are not in `otherVotes`. */
  runnerUp: (PastElectionCandidate & { lead: number; voteLead: number }) | null;
  otherVotes: number | null;
  otherPct: number | null;
  totalVotes: number | null;
  /** R-positive, points. */
  margin: number;
  voteMargin: number | null;
  winner: "dem" | "rep";
  /** No opponent on the ballot (no D or no R candidate): no swing, no head-to-head. */
  uncontested: boolean;
  /** Shown as "Unopposed": no opponent AND no write-in or other vote counted (the winner holds every vote).
   *  An uncontested race with counted write-ins shows its margin instead (user rule 2026-12-18). */
  unopposed: boolean;
  previous: { year: number; margin: number; totalVotes: number | null; winnerName: string; winnerParty: Party; isSpecial: boolean } | null;
  /** Swing from the previous same-seat election, R-positive (positive = moved toward R). */
  swing: number | null;
  turnoutChangePct: number | null;
  counties: PastElectionCounty[];
  countiesInState: number;
  /** Retrospective TPL/WAR post-analysis. expected/residual are R-positive. */
  model: PastElectionModel | null;
  /** This race on the WAR page (/war?race=…), both candidates' rows. */
  warHref: string;
  polling: PastElectionPolling | null;
  /** Every election of this seat that has a page, oldest first. */
  seatElections: { year: number; href: string; isSpecial: boolean }[];
  /** Every race with a page on this state's ballot the same year: see stateBallot(). */
  ballot: StateBallot;
  sources: string[];
};

/** One race on the state's ballot: its page, the winner and margin, and whether the seat changed party. */
export type BallotRace = {
  href: string;
  /** "President", "Senate", "Senate (special)", "Governor", or the House seat ("TX-07"). */
  label: string;
  district: number | null;
  winner: string;
  winnerParty: Party;
  /** The winner's margin, points, always positive. */
  margin: number;
  /** The seat's previous winner was the other party (House: same-numbered district, across a redraw). */
  flip: boolean;
  /** This page's own race. */
  self: boolean;
};
export type StateBallot = { statewide: BallotRace[]; house: BallotRace[] };

// ── Seats ─────────────────────────────────────────────────────────────────────

type Seat = { seatId: string; stateAbbr: string; stateName: string; seat: 1 | 2 | null; results: PastResult[]; district?: number; geoid?: string; hasSeatPage?: boolean; statewide?: StatewideSeat };

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"], v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
}

function houseSeats(): Seat[] {
  const out: Seat[] = [];
  for (const race of houseData) {
    const [abbr, num] = race.name.split("-");
    out.push({
      seatId: race.name.toLowerCase(), stateAbbr: abbr, stateName: race.state, seat: null,
      results: dedupeResults([race.pastResults, result2026("house", race)]), district: num === "AL" ? 1 : parseInt(num, 10), geoid: race.id, hasSeatPage: true,
    });
  }
  // Districts that no longer exist (IL-18, MI-14…): results only, no seat page.
  const live = new Set(out.map((s) => s.geoid));
  for (const [geoid, results] of Object.entries(housePastResults)) {
    if (live.has(geoid)) continue;
    const st = FIPS_TO_STATE[geoid.slice(0, 2)];
    if (!st) continue;
    const num = parseInt(geoid.slice(2), 10);
    out.push({
      seatId: `${st.abbr.toLowerCase()}-${String(num).padStart(2, "0")}`, stateAbbr: st.abbr, stateName: st.name, seat: null,
      results: dedupeResults([results]), district: num, geoid, hasSeatPage: false,
    });
  }
  return out;
}

/** A House district with no seat page no longer exists: it was last elected in its final result's
 *  year and gone from the next general. lostSeat when the state now has fewer districts than its number. */
function retiredHouseSeat(seat: Seat): { lastYear: number; goneFrom: number; lostSeat: boolean } {
  const lastYear = Math.max(...seat.results.map((r) => r.year));
  const liveCount = houseData.filter((h) => h.state === seat.stateName).length;
  return { lastYear, goneFrom: lastYear + (lastYear % 2 === 0 ? 2 : 1), lostSeat: (seat.district ?? 0) > liveCount };
}

export type RetiredHouseDistrict = {
  geoid: string; name: string; lastYear: number; goneFrom: number; lostSeat: boolean;
  /** Its last election's page, and who won it. */
  lastHref: string | null; lastWinner: string | null; lastWinnerParty: "D" | "R" | "I" | null; lastMargin: number | null;
};

/** A state's House districts that no longer exist, for the redistricting history on its state page. */
export function retiredHouseDistricts(abbr: string): RetiredHouseDistrict[] {
  return [...seatsFor("house").values()]
    .filter((s) => s.hasSeatPage === false && s.stateAbbr === abbr)
    .map((s) => {
      const r = retiredHouseSeat(s);
      const last = s.results.filter((x) => x.year === r.lastYear).at(-1);
      const demWon = last ? last.demPct > last.repPct : null;
      return {
        geoid: s.geoid!, name: s.seatId.toUpperCase(), ...r,
        lastHref: pastElectionHref("house", s.seatId, r.lastYear) ?? null,
        lastWinner: last ? (demWon ? last.demShown ?? last.demCandidate : last.repShown ?? last.repCandidate) ?? null : null,
        lastWinnerParty: last ? (demWon ? last.demParty ?? "D" : last.repParty ?? "R") : null,
        lastMargin: last ? Math.abs(last.demPct - last.repPct) : null,
      };
    });
}

// The state pages' stateName is what the seat label uses; forecastData's presidential rows only
// carry the abbreviation, so the name comes from the Senate/Governor entries for that state.
function stateNameOf(abbr: string): string {
  return senateData.find((r) => r.id.replace(/-2$/, "") === abbr)?.name
    ?? senateNoElection.find((e) => e.abbr === abbr)?.state
    ?? senateHoldovers.find((e) => e.abbr === abbr)?.state
    ?? governorData.find((r) => r.id === abbr)?.name
    ?? governorNoElection.find((e) => e.abbr === abbr)?.state
    ?? (abbr === "DC" ? "District of Columbia" : abbr);
}

function presidentSeats(): Seat[] {
  const out: Seat[] = [];
  for (const [abbr, rows] of Object.entries(presPastResults)) {
    if (!/^[A-Z]{2}$/.test(abbr)) continue; // ME-01 style district keys are folded into their state
    const results: PastResult[] = rows
      .filter((r) => r.stateAbbr === abbr)
      .map((r) => ({
        year: r.year, demPct: r.demPct, repPct: r.repPct, margin: r.margin,
        demCandidate: r.demCandidate, repCandidate: r.repCandidate,
        demVotes: r.demVotes, repVotes: r.repVotes, totalVotes: r.totalVotes,
        demIncumbent: r.demIncumbent, repIncumbent: r.repIncumbent,
      }))
      .sort((a, b) => a.year - b.year);
    out.push({ seatId: abbr.toLowerCase(), stateAbbr: abbr, stateName: stateNameOf(abbr), seat: null, results });
  }
  return out;
}

function dedupeResults(lists: (PastResult[] | undefined)[]): PastResult[] {
  const seen = new Set<string>();
  const out: PastResult[] = [];
  for (const list of lists) for (const r of list ?? []) {
    const key = `${r.year}:${isSpecialType(r.electionType)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(r);
  }
  return out.sort((a, b) => a.year - b.year);
}

function isSpecialType(t?: string): boolean {
  return (t ?? "").toLowerCase().includes("special");
}

function senateSeats(): Seat[] {
  const byId = new Map<string, Seat>();
  const add = (seatId: string, stateAbbr: string, stateName: string, seat: 1 | 2, results?: PastResult[]) => {
    const cur = byId.get(seatId);
    if (cur) cur.results = dedupeResults([cur.results, results]);
    else byId.set(seatId, { seatId, stateAbbr, stateName, seat, results: dedupeResults([results]) });
  };
  for (const race of senateData) {
    const abbr = race.id.replace(/-2$/, "");
    const seat2 = /-2$/.test(race.id);
    add(seat2 ? `${abbr.toLowerCase()}2` : abbr.toLowerCase(), abbr, race.name, seat2 ? 2 : 1, [...(race.pastResults ?? []), ...result2026("senate", race)]);
  }
  for (const e of senateNoElection) add(e.abbr.toLowerCase(), e.abbr, e.state, 1, e.pastResults);
  for (const e of senateHoldovers) add(`${e.abbr.toLowerCase()}2`, e.abbr, e.state, 2, e.pastResults);
  return [...byId.values()];
}

function governorSeats(): Seat[] {
  const byId = new Map<string, Seat>();
  const add = (stateAbbr: string, stateName: string, results?: PastResult[]) => {
    const seatId = stateAbbr.toLowerCase();
    const cur = byId.get(seatId);
    if (cur) cur.results = dedupeResults([cur.results, results]);
    else byId.set(seatId, { seatId, stateAbbr, stateName, seat: null, results: dedupeResults([results]) });
  };
  for (const race of governorData) add(race.id, race.name, [...(race.pastResults ?? []), ...result2026("governor", race)]);
  for (const e of governorNoElection) add(e.abbr, e.state, e.pastResults);
  return [...byId.values()];
}

let seatCache: Partial<Record<PastElectionOffice, Map<string, Seat>>> = {};
function seatsFor(office: PastElectionOffice): Map<string, Seat> {
  const cached = seatCache[office];
  if (cached) return cached;
  const seats = office === "senate" ? senateSeats() : office === "governor" ? governorSeats() : office === "president" ? presidentSeats() : office === "statewide" ? statewideSeatList() : houseSeats();
  const map = new Map(seats.map((s) => [s.seatId, s]));
  seatCache = { ...seatCache, [office]: map };
  return map;
}

// Statewide races have no race page of their own, so their past pages include the current year.
const statewideResults = new WeakMap<PastResult, StatewideRace>();
function statewideSeatList(): Seat[] {
  return statewideSeats().map((s) => {
    for (const race of s.races) statewideResults.set(race.result, race);
    return { seatId: s.seatId, stateAbbr: s.stateAbbr, stateName: s.stateName, seat: null, results: s.races.map((r) => r.result), hasSeatPage: false, statewide: s };
  });
}

function hasPage(r: PastResult): boolean {
  return r.year >= FIRST_PAST_ELECTION_YEAR && (r.year < electionYear || (r.year === electionYear && (statewideResults.has(r) || results2026.has(r))));
}

// ── The 2026 election ─────────────────────────────────────────────────────────
// A 2026 race gets a page once it is called, built from the saved count the race page shows
// (data-entry/results_2026_seats.csv + results_2026_counties.csv, refreshed by hand). The result is
// shaped as a PastResult and appended to the seat's list, so every list and link above treats it
// like any other year. Left out until called: a race still to be decided (Louisiana's runoffs).
//
// Each candidate's share is their own count. Where a party ran several candidates (Alaska's top
// four), the margin is still the leader over the runner-up; the party-against-party figure TPL reads
// is the result's partyMargin.
const results2026 = new WeakMap<PastResult, RaceResult2026>();
const round2 = (v: number) => parseFloat(v.toFixed(2));

function result2026(office: "senate" | "governor" | "house", race: { id: string; seat?: number; seatClass?: number; electionType?: string; candidates?: { dem: { name: string; incumbent: boolean; appointed?: boolean }; rep: { name: string; incumbent: boolean; appointed?: boolean } } }): PastResult[] {
  const res = raceResult2026(office, race.id);
  if (!res || !res.called) return [];
  const dem = res.candidates.find((c) => c.slot === "dem"), rep = res.candidates.find((c) => c.slot === "rep");
  if (!dem && !rep) return [];
  // No count printed for an unopposed race (Florida): the one candidate takes the whole share.
  const noCount = res.total <= 0;
  const demPct = noCount ? (dem ? 100 : 0) : round2(dem?.pct ?? 0), repPct = noCount ? (rep ? 100 : 0) : round2(rep?.pct ?? 0);
  if (noCount && dem && rep) return [];
  const bloc = (res.bloc.dem || res.bloc.rep) && res.slotMargin != null;
  // The forecast's nominee flags carry "appointed"; they apply only when the same person ran.
  const appointed = (side: "dem" | "rep", name?: string) => {
    const c = race.candidates?.[side];
    return !!(c?.appointed && name && lastToken(c.name) === lastToken(name)) || undefined;
  };
  const out: PastResult = {
    year: electionYear, demPct, repPct,
    demCandidate: dem?.name, repCandidate: rep?.name,
    ...(res.demParty !== "D" ? { demParty: res.demParty } : {}), ...(res.repParty !== "R" ? { repParty: res.repParty } : {}),
    ...(noCount ? {} : { demVotes: dem?.votes ?? 0, repVotes: rep?.votes ?? 0, totalVotes: res.total }),
    margin: bloc ? round2(res.slotMargin!) : round2(repPct - demPct),
    seat: race.seat, seatClass: race.seatClass,
    electionType: res.special ? "Special" : race.electionType,
    demIncumbent: dem?.incumbent || undefined, repIncumbent: rep?.incumbent || undefined,
    demAppointed: dem?.incumbent ? appointed("dem", dem.name) : undefined, repAppointed: rep?.incumbent ? appointed("rep", rep.name) : undefined,
  };
  results2026.set(out, res);
  return [out];
}
const lastToken = (name: string) => name.trim().split(/\s+/).pop()!.toLowerCase();

/** Counties a state's 2026 House races share between districts (a county with rows in two races). */
let split2026: Map<string, Set<string>> | null = null;
function houseSplit2026(stateAbbr: string): Set<string> {
  if (!split2026) {
    split2026 = new Map();
    const seen = new Map<string, Set<string>>();
    for (const race of houseData) {
      const res = raceResult2026("house", race.id);
      if (!res) continue;
      const st = seen.get(res.stateAbbr) ?? new Set<string>(), dup = split2026.get(res.stateAbbr) ?? new Set<string>();
      for (const c of res.counties) (st.has(c.fips) ? dup : st).add(c.fips);
      seen.set(res.stateAbbr, st); split2026.set(res.stateAbbr, dup);
    }
  }
  return split2026.get(stateAbbr) ?? new Set();
}

/** Every (seat, year) that gets a page. */
export function listPastElections(office: PastElectionOffice): { id: string; year: string }[] {
  const out: { id: string; year: string }[] = [];
  for (const seat of seatsFor(office).values()) {
    for (const r of seat.results) if (hasPage(r)) out.push({ id: seat.seatId, year: String(r.year) });
  }
  // Specials outside the regular files: /house/ga-06/2017-special.
  for (const p of specialPagesFor(office)) out.push({ id: p.seat.seatId, year: p.segment });
  return out;
}

/** Lightweight search metadata, using the same seats and eligibility as race pages. */
export function pastElectionSearchEntries(office: PastElectionOffice) {
  return [...seatsFor(office).values()].flatMap((seat) =>
    seat.results.filter(hasPage).map((result) => ({
      id: seat.seatId,
      state: seat.stateName,
      abbr: seat.stateAbbr,
      seat: seat.seat,
      year: result.year,
      special: isSpecialType(result.electionType),
      candidates: [result.demCandidate, result.repCandidate].filter(Boolean).join(" "),
      href: `/${office}/${seat.seatId}/${result.year}`,
    })),
  );
}

/** A seat's results oldest first, the called 2026 result included (the seat pages' Vote History),
 * or undefined for a seat not on file. */
export function seatResults(office: PastElectionOffice, seatId: string): (PastResult & { runnerUp?: RowRunnerUp })[] | undefined {
  const seat = seatsFor(office).get(seatId.toLowerCase());
  // The 2026 row carries the forecast's "Regular" label, which older rows leave blank; the list prints any label.
  return seat?.results.map((r) => {
    const runnerUp = runnerUpOf(office, seat, r), regular = /^regular$/i.test(r.electionType ?? "");
    return regular || runnerUp ? { ...r, ...(regular ? { electionType: undefined } : {}), ...(runnerUp ? { runnerUp } : {}) } : r;
  });
}

/** The page's URL when it exists, else undefined — link sites call this instead of guessing. */
export function pastElectionHref(office: PastElectionOffice, seatId: string, year: number): string | undefined {
  const seat = seatsFor(office).get(seatId.toLowerCase());
  if (!seat) return undefined;
  const r = seat.results.find((x) => x.year === year);
  if (!r || !hasPage(r)) return undefined;
  return `/${office}/${seat.seatId}/${year}`;
}

let houseSeatByGeoid: Map<string, Seat> | null = null;
/** The House seat's page for an election year (its own election page when it has one, else the seat page). */
function houseSeatHrefFor(geoid: string, year: number): string | null {
  houseSeatByGeoid ??= new Map([...seatsFor("house").values()].flatMap((s) => (s.geoid ? [[s.geoid, s] as const] : [])));
  const seat = houseSeatByGeoid.get(geoid);
  if (!seat) return null;
  return pastElectionHref("house", seat.seatId, year) ?? (seat.hasSeatPage !== false ? `/house/${seat.seatId}` : null);
}

/** A state's past-election pages for one office and year, split by election type, for the
 * /historical map's state view: `regular` is the ordinary election (falling back to the special
 * when that was the only race, matching lib/mapSlices.ts computeStatewideResult), `special` the
 * same-year special where a state held one. House has no state-level race page. */
export function statePastElectionHrefs(office: PastElectionOffice, stateAbbr: string, year: number): { regular: string | null; special: string | null } {
  if (office === "house") return { regular: null, special: null };
  let regular: string | null = null;
  let special: string | null = null;
  for (const seat of seatsFor(office).values()) {
    if (seat.stateAbbr !== stateAbbr) continue;
    const r = seat.results.find((x) => x.year === year);
    if (!r || !hasPage(r)) continue;
    const href = `/${office}/${seat.seatId}/${year}`;
    if (isSpecialType(r.electionType)) special = href;
    else regular = href;
  }
  return { regular: regular ?? special, special };
}

/** One row per past-election page for an office and year — the /historical races table. The
 * result picked per seat is the one its page shows (getPastElection's first match for the year). */
/** No opponent on the ballot: one side has no candidate and no vote. */
const noOpponent = (r: PastResult) => (!r.demCandidate && r.demPct === 0) || (!r.repCandidate && r.repPct === 0);
/** "Unopposed" as the pages print it: no opponent and no write-in or other vote counted, i.e. the winner holds every
 *  vote (shares are of all votes; a race with no printed count is stored at 100). With write-ins counted the race
 *  shows a margin (user rule 2026-12-18). */
const shownUnopposed = (r: PastResult) => noOpponent(r) && Math.max(r.demPct, r.repPct) >= 99.95;

export function pastRaceTableRows(office: PastElectionOffice, year: number): PastRaceRow[] {
  const out: PastRaceRow[] = [];
  for (const seat of seatsFor(office).values()) {
    const r = seat.results.find((x) => x.year === year);
    if (!r || !hasPage(r)) continue;
    const margin = r.margin ?? parseFloat((r.repPct - r.demPct).toFixed(2));
    const prev = [...seat.results].filter((x) => x.year < year).sort((a, b) => b.year - a.year)[0] ?? null;
    const runnerUp = runnerUpOf(office, seat, r);
    const prevMargin = prev ? (prev.margin ?? parseFloat((prev.repPct - prev.demPct).toFixed(2))) : null;
    out.push({
      href: `/${office}/${seat.seatId}/${year}`,
      label: office === "house" ? seat.seatId.toUpperCase() : seat.stateName,
      stateAbbr: seat.stateAbbr,
      stateName: seat.stateName,
      district: seat.district ?? null,
      special: isSpecialType(r.electionType),
      redrawn: (seat.geoid ? houseDistrictInfo[seat.geoid] ?? [] : []).some((b) => b.year === year),
      dem: { name: r.demShown ?? r.demCandidate ?? null, party: r.demParty ?? "D", pct: r.demPct, incumbent: !!r.demIncumbent },
      rep: { name: r.repShown ?? r.repCandidate ?? null, party: r.repParty ?? "R", pct: r.repPct, incumbent: !!r.repIncumbent },
      margin,
      ...(runnerUp ? { runnerUp: { name: runnerUp.name, party: runnerUp.party, pct: runnerUp.pct, incumbent: false }, lead: signedLead({ ...r, runnerUp }) } : {}),
      prevMargin,
      prevYear: prev?.year ?? null,
      prevWinnerParty: prev && prevMargin != null ? (prevMargin < 0 ? prev.demParty ?? "D" : prev.repParty ?? "R") : null,
      flipped: office === "statewide" ? false : seatFlipped(office, office === "house" ? seat.geoid ?? seat.seatId : seat.stateAbbr, r, seat.results),
      totalVotes: r.totalVotes ?? null,
      uncontested: noOpponent(r) && !runnerUp,
      unopposed: shownUnopposed(r),
    });
  }
  return out;
}

/** Every House past-election page in one state, keyed `${geoid}:${year}` for client maps that can't call pastElectionHref. */
export function housePastElectionHrefs(stateFips: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const seat of seatsFor("house").values()) {
    if (!seat.geoid?.startsWith(stateFips)) continue;
    for (const r of seat.results) if (hasPage(r)) out[`${seat.geoid}:${r.year}`] = `/house/${seat.seatId}/${r.year}`;
  }
  return out;
}

// ── Dates ─────────────────────────────────────────────────────────────────────

/** First Tuesday after the first Monday in November. */
function generalElectionDate(year: number): string {
  const nov1 = new Date(Date.UTC(year, 10, 1)).getUTCDay(); // 0 = Sunday
  const firstMonday = 1 + ((8 - nov1) % 7);
  const tuesday = firstMonday + 1;
  return `${year}-11-${String(tuesday).padStart(2, "0")}`;
}

// Decisive rounds that were not the November general. Keyed office-STATE-year[-special].
const DECIDED_ON: Record<string, { date: string; label: string }> = {
  "senate-GA-2022": { date: "2022-12-06", label: "Runoff" },
  "senate-GA-2020": { date: "2021-01-05", label: "Runoff" },
  "senate-GA-2020-special": { date: "2021-01-05", label: "Runoff" },
  "senate-LA-2016": { date: "2016-12-10", label: "Runoff" },
  "senate-MS-2018-special": { date: "2018-11-27", label: "Runoff" },
  "governor-LA-2019": { date: "2019-11-16", label: "Runoff" },
  "governor-LA-2023": { date: "2023-10-14", label: "Jungle primary, decided outright" },
  "house-LA-03-2016": { date: "2016-12-10", label: "Runoff" },
  "house-LA-04-2016": { date: "2016-12-10", label: "Runoff" },
  "house-LA-05-2020": { date: "2020-12-05", label: "Runoff" },
  "senate-AL-2017-special": { date: "2017-12-12", label: "Special election" },
  "governor-LA-2015": { date: "2015-11-21", label: "Runoff" },
  "senate-LA-2014": { date: "2014-12-06", label: "Runoff" },
  "house-LA-05-2014": { date: "2014-12-06", label: "Runoff" },
  "house-LA-06-2014": { date: "2014-12-06", label: "Runoff" },
  "senate-NJ-2013-special": { date: "2013-10-16", label: "Special election" },
  "senate-MA-2013-special": { date: "2013-06-25", label: "Special election" },
  "house-LA-03-2012": { date: "2012-12-08", label: "Runoff" },
  "house-LA-05-2026": { date: "2026-12-12", label: "Runoff" },
  "house-LA-06-2026": { date: "2026-12-12", label: "Runoff" },
  "governor-WI-2012": { date: "2012-06-05", label: "Recall election" },
};

/** Year of the congressional map in force for a House election year (lib/congressionalDistricts.ts). */
function houseMapYear(year: number): number {
  if (year <= 2015) return 2012; // 2012 and 2014 used the same lines
  if (year <= 2017) return 2016;
  if (year <= 2019) return 2018;
  if (year <= 2021) return 2020;
  if (year <= 2023) return 2022;
  if (year <= 2025) return 2024;
  return 2026;
}

function formatLongDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
}

function calendarRunoff(office: PastElectionOffice, stateAbbr: string, year: number, isSpecial: boolean, seatName?: string): boolean {
  if (office === "statewide") return false;
  const kind = office === "senate" ? "S" : office === "governor" ? "G" : office === "president" ? "P" : "H";
  return raceCalendar.some((r) => r.kind === kind && r.state === stateAbbr && r.year === year
    && (kind !== "H" || r.seat === seatName)
    && (r.raceClass === "Special") === isSpecial && r.runoff);
}

/** The Turnout section of the Senate, governor and House seat pages: the votes in each election of the
 *  seat's Vote History, oldest first. A race decided in a runoff counts the runoff, as everywhere. */
export function raceTurnout(office: "senate" | "governor" | "house", seatId: string, results: PastResult[]): RaceTurnoutYear[] {
  const place = seatId.toUpperCase().replace(office === "senate" ? /-?2$/ : /$^/, "");
  const word = office === "senate" ? "U.S. Senate" : office === "governor" ? "Governor" : "U.S. House";
  return [...results].sort((a, b) => a.year - b.year).map((r) => {
    const special = isSpecialType(r.electionType);
    const key = `${office}-${place}-${r.year}${special ? "-special" : ""}`;
    const votes = r.totalVotes || (r.demVotes ?? 0) + (r.repVotes ?? 0);
    return {
      year: r.year,
      votes: votes > 0 ? votes : null,
      race: `${word}${special ? " special" : ""}`,
      unopposed: noOpponent(r) || undefined,
      runoff: DECIDED_ON[key]?.label === "Runoff" || calendarRunoff(office, place.slice(0, 2), r.year, special, office === "house" ? place : undefined) || undefined,
    };
  });
}

// ── Assembly ──────────────────────────────────────────────────────────────────

function countySource(office: PastElectionOffice): Record<string, { state: string; countyName: string }> {
  return office === "senate" ? countySenateData : office === "governor" ? countyGovernorData : office === "president" ? countyPresidentialData : {};
}

// Third candidates by county (scripts/build-county-third-candidates.py and its Wikipedia pass):
// office|year|special|state|district|fips -> the candidate.
let thirdByCounty: Map<string, { name: string; tag: string; votes: number }> | null = null;
function countyThird(office: PastElectionOffice, year: number, isSpecial: boolean, stateAbbr: string, district: number | null, fips: string, result: CountyYearResult): PastElectionCounty["third"] {
  if (!thirdByCounty) {
    thirdByCounty = new Map();
    for (const r of thirdCandidateFileRows())
      thirdByCounty.set(`${r.office}|${r.year}|${r.special}|${r.state}|${r.district}|${r.fips}`, { name: r.candidate, tag: r.party, votes: Number(r.votes) });
  }
  const t = thirdByCounty.get(`${office}|${year}|${isSpecial ? 1 : 0}|${stateAbbr}|${district ?? ""}|${fips}`);
  // Checked again against the figures the page shows: the county files can be corrected after the file is built.
  if (!t || result.totalVotes <= 0 || t.votes <= Math.min(result.demVotes, result.repVotes) || t.votes > result.totalVotes - result.demVotes - result.repVotes) return undefined;
  return { ...t, pct: (t.votes / result.totalVotes) * 100 };
}

function houseCountyResult(r: { dem: number; gop: number; oth: number; total: number }): CountyYearResult {
  const total = r.total || r.dem + r.gop + r.oth;
  const demPct = total ? parseFloat(((r.dem / total) * 100).toFixed(2)) : 0;
  const repPct = total ? parseFloat(((r.gop / total) * 100).toFixed(2)) : 0;
  return { demVotes: r.dem, repVotes: r.gop, othVotes: r.oth, totalVotes: total, demPct, repPct, margin: parseFloat((repPct - demPct).toFixed(2)) };
}

function countyResult(office: PastElectionOffice, fips: string, year: number, isSpecial: boolean): CountyYearResult | null {
  if (office === "senate") {
    const c = countySenateData[fips];
    if (!c) return null;
    return (isSpecial ? c.specialYears[year] : c.years[year]) ?? null;
  }
  if (office === "governor") return countyGovernorData[fips]?.years[year] ?? null;
  if (office === "president") return countyPresidentialData[fips]?.years[year as 2016 | 2020 | 2024] ?? null;
  return null;
}

function warOffice(office: PastElectionOffice): "S" | "G" | "P" | "H" {
  // Statewide races are not in the WAR table; callers skip them before the key is used.
  return office === "senate" ? "S" : office === "governor" ? "G" : office === "president" ? "P" : "H";
}

function warRaceLabel(office: PastElectionOffice, isSpecial: boolean, seatName?: string): string {
  if (office === "house") return `House ${seatName}`;
  return office === "senate" ? (isSpecial ? "Senate Special" : "Senate") : office === "governor" ? "Governor" : "President";
}

let warByKey: Map<string, ReturnType<typeof computeWarTable>> | null = null;
function warRows(office: PastElectionOffice, stateAbbr: string, year: number, isSpecial: boolean, seatName?: string) {
  if (!warByKey) {
    warByKey = new Map();
    for (const row of computeWarTable()) {
      if (row.office !== "S" && row.office !== "G" && row.office !== "P" && row.office !== "H") continue;
      const key = `${row.office}:${row.state}:${row.race}:${row.year}`;
      const list = warByKey.get(key);
      if (list) list.push(row); else warByKey.set(key, [row]);
    }
  }
  return warByKey.get(`${warOffice(office)}:${stateAbbr}:${warRaceLabel(office, isSpecial, seatName)}:${year}`) ?? [];
}

const POLL_WINDOW_DAYS = 21;
const POLL_FALLBACK_WINDOW_DAYS = 60;

function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((Date.parse(toIso) - Date.parse(fromIso)) / 86_400_000);
}

function buildPolling(office: PastElectionOffice, stateAbbr: string, year: number, isSpecial: boolean, electionDay: string, actualMargin: number, runoff: boolean, seatName?: string): PastElectionPolling | null {
  const all: HistoricalRacePoll[] = office === "president"
    ? historicalPresidentPolls(stateAbbr, year)
    : year === electionYear
    // The 2026 polls are the race pages' own file (data/racePolls.ts), not the archive.
    ? (racePolls[`${warOffice(office)}:${stateAbbr}:${warRaceLabel(office, isSpecial, seatName)}`] ?? []).map((p) => ({ ...p, year }))
    : historicalRacePolls(warOffice(office) as "S" | "G" | "H", stateAbbr, warRaceLabel(office, isSpecial, seatName), year);
  if (all.length === 0) return null;
  // Before 2018 the polls come from a file that pairs the leading Democrat with the leading Republican.
  // Where the page's two candidates are a different pair (an independent in a slot), they are not shown.
  if (office !== "president" && year < 2018 && !earlyPollsMatch(warOffice(office) as "S" | "G" | "H", stateAbbr, warRaceLabel(office, isSpecial, seatName), year, actualMargin)) return null;
  const within = (days: number) => all.filter((p) => {
    const d = daysBetween(p.endDate, electionDay);
    return d >= 0 && d <= days;
  });
  let windowDays = POLL_WINDOW_DAYS;
  let polls = within(windowDays);
  if (polls.length < 3) { windowDays = POLL_FALLBACK_WINDOW_DAYS; polls = within(windowDays); }
  if (polls.length === 0) return null;
  const avgDemMargin = polls.reduce((s, p) => s + (p.dem - p.rep), 0) / polls.length;
  return {
    polls,
    windowDays,
    electionDay,
    avgDemMargin,
    // The archive's polls are of the November round; when the stored result is a runoff the two
    // are not the same contest, so no error figure is reported.
    errorTowardDem: runoff ? null : (-actualMargin) - avgDemMargin,
    totalPolls: all.length,
  };
}

export function getPastElection(office: PastElectionOffice, seatIdRaw: string, year: number): PastElection | null {
  const seat = seatsFor(office).get(seatIdRaw.toLowerCase());
  if (!seat) return null;
  const r = seat.results.find((x) => x.year === year);
  if (!r || !hasPage(r)) return null;

  const isSpecial = isSpecialType(r.electionType);
  const seatName = office === "house" ? seat.seatId.toUpperCase() : undefined;
  const sw = office === "statewide" ? statewideResults.get(r) ?? null : null;
  const live = results2026.get(r) ?? null;
  const generalDay = generalElectionDate(year);
  // A statewide race carries its own deciding date: later than the November general is a runoff,
  // earlier is a primary that settled it (Louisiana's all-party primary, or a race with one party filing).
  const swOverride = sw && sw.date && sw.date !== generalDay
    ? { date: sw.date, label: sw.date > generalDay ? "Runoff" : seat.stateAbbr === "LA" ? "Jungle primary, decided outright" : "Decided in the primary" }
    : undefined;
  const roundKey = office === "house" ? `house-${seatName}-${year}` : `${office}-${seat.stateAbbr}-${year}${isSpecial ? "-special" : ""}`;
  const override = sw ? swOverride : DECIDED_ON[roundKey];
  // The decisive-date table also covers the House runoffs the race calendar does not flag (2012, 2014, 2026).
  const runoff = override?.label === "Runoff" || (!sw && calendarRunoff(office, seat.stateAbbr, year, isSpecial, seatName));
  // A runoff's earlier round, or a ranked-choice race's first choices (`mode` on the entry).
  const earlier = sw ? null : firstRoundFor(roundKey);
  const firstRound = earlier && (runoff || earlier.mode) ? earlier : null;
  const decidedOn = override?.date ?? generalDay;
  const dateLabel = `${override?.label ?? "General election"}, ${formatLongDate(decidedOn)}`;

  const demParty: Party = r.demParty ?? "D";
  const repParty: Party = r.repParty ?? "R";
  const margin = exactMargin(r);
  const winner: "dem" | "rep" = margin < 0 ? "dem" : "rep";
  const uncontested = noOpponent(r);
  const second = runnerUpOf(office, seat, r);

  // A ranked-choice race's first-choice party vote, where TPL reads it in place of the result shown
  // (data/rcvPartyVote.ts; 2026: tpl_margin in the results snapshot).
  const rcvVote = sw || office === "president" ? undefined : rcvPartyVoteFor(warOffice(office) as "S" | "G" | "H", office === "house" ? seatName : seat.stateAbbr, year);
  const partyMargin = sw ? null : year === electionYear ? results2026.get(r)?.partyMargin ?? null : rcvVote ? parseFloat((((rcvVote.rep - rcvVote.dem) / rcvVote.total) * 100).toFixed(2)) : null;
  // Alaska's polls ask the two-candidate final round. Won on first choices, there was none: the party vote is the nearest read.
  const pollsReadPartyVote = partyMargin != null && firstRound?.mode === "majority";
  const rows = sw ? [] : warRows(office, seat.stateAbbr, year, isSpecial, seatName);
  const warFor = (name: string | undefined) => {
    if (!name) return null;
    const row = rows.find((w) => w.candidate === name);
    return row ? row.war : null;
  };
  const anyRow = rows[0];
  const model: PastElectionModel | null = anyRow ? (() => {
    // Rebuilt from the row as tplCompute prices it: own-year base = w·ballot + (1−w)·lean, plus
    // incumbency, plus the structural money term, plus (House) the state's other races.
    const w = anyRow.generic != null ? anyRow.genericWeight : 0;
    const baseline = w > 0 ? w * anyRow.generic! + (1 - w) * anyRow.leanBaseline : anyRow.leanBaseline;
    return {
      expected: anyRow.expected, residual: (partyMargin ?? margin) - anyRow.expected,
      baseline, ballotWeight: w, ballotMargin: anyRow.generic, leanMargin: anyRow.leanBaseline,
      incumbency: anyRow.expected - anyRow.houseOthers - anyRow.ffStructuralPts - baseline,
      money: anyRow.ffStructuralPts, houseOthers: anyRow.houseOthers,
      moneyGapPct: anyRow.moneyGapPct, structuralGapPct: anyRow.structuralGapPct,
    };
  })() : null;

  const totalVotes = r.totalVotes ?? null;
  const demVotes = r.demVotes ?? null;
  const repVotes = r.repVotes ?? null;
  const otherVotes = totalVotes != null && demVotes != null && repVotes != null ? Math.max(0, totalVotes - demVotes - repVotes) : null;
  const otherPct = otherVotes != null && totalVotes ? parseFloat(((otherVotes / totalVotes) * 100).toFixed(2)) : null;

  const prevResult = [...seat.results].filter((x) => x.year < year).sort((a, b) => b.year - a.year)[0] ?? null;
  const previous = prevResult ? (() => {
    const pm = exactMargin(prevResult);
    const pWinnerDem = pm < 0;
    return {
      year: prevResult.year,
      margin: pm,
      totalVotes: prevResult.totalVotes ?? null,
      winnerName: (pWinnerDem ? prevResult.demShown ?? prevResult.demCandidate : prevResult.repShown ?? prevResult.repCandidate) ?? (pWinnerDem ? "Democrat" : "Republican"),
      winnerParty: (pWinnerDem ? prevResult.demParty ?? "D" : prevResult.repParty ?? "R") as Party,
      isSpecial: isSpecialType(prevResult.electionType),
    };
  })() : null;

  const source = sw ? countyNames : countySource(office);
  const stateCounties = Object.entries(source).filter(([, c]) => c.state === seat.stateAbbr);
  const counties: PastElectionCounty[] = [];
  let house: HouseMapInfo | null = null;
  const liveCounty = (c: RaceResult2026["counties"][number]): CountyYearResult => ({
    demVotes: c.result.demVotes, repVotes: c.result.repVotes, othVotes: Math.max(0, c.result.totalVotes - c.result.demVotes - c.result.repVotes), totalVotes: c.result.totalVotes,
    demPct: round2(c.result.demPct), repPct: round2(c.result.repPct), margin: round2(c.result.margin),
  });
  if (office === "house" && live) {
    const dnum = seat.district ?? 1;
    const prevRows = previous ? houseDistrictCountyRows(previous.year, seat.stateAbbr, dnum) : [];
    const shared = houseSplit2026(seat.stateAbbr);
    for (const c of live.counties) {
      const prevRow = prevRows.find((p) => p.fips === c.fips);
      counties.push({ fips: c.fips, name: c.name, result: liveCounty(c), previous: prevRow ? houseCountyResult(prevRow) : null, houseSplit: shared.has(c.fips) });
    }
    house = {
      piecesUrl: `/house-county-pieces/${houseMapYear(year)}/${seat.stateAbbr}.json`, district: dnum, mapYear: houseMapYear(year),
      linesChanged: (seat.geoid ? houseDistrictInfo[seat.geoid] ?? [] : []).some((b) => b.year === year),
      gaps: [], splitCounties: counties.filter((c) => c.houseSplit).length, source: null, status: null,
    };
  } else if (live) {
    for (const c of live.counties) {
      const prevCounty = previous ? countyResult(office, c.fips, previous.year, previous.isSpecial) : null;
      counties.push({ fips: c.fips, name: c.name, result: liveCounty(c), previous: prevCounty });
    }
  } else if (office === "house") {
    const dnum = seat.district ?? 1;
    const rowsNow = houseDistrictCountyRows(year, seat.stateAbbr, dnum);
    const prevRows = previous ? houseDistrictCountyRows(previous.year, seat.stateAbbr, dnum) : [];
    for (const row of rowsNow) {
      const prevRow = prevRows.find((p) => p.fips === row.fips);
      counties.push({
        fips: row.fips, name: row.name, result: houseCountyResult(row),
        previous: prevRow ? houseCountyResult(prevRow) : null,
        houseSplit: row.split, hasGeometry: row.hasGeometry,
      });
    }
    const mapYear = houseMapYear(year);
    house = {
      piecesUrl: `/house-county-pieces/${mapYear}/${seat.stateAbbr}.json`,
      district: dnum,
      mapYear,
      linesChanged: (seat.geoid ? houseDistrictInfo[seat.geoid] ?? [] : []).some((b) => b.year === year),
      gaps: houseDistrictCountyGaps(year, seat.stateAbbr),
      splitCounties: rowsNow.filter((row) => row.split).length,
      source: rowsNow[0]?.source ?? null,
      status: rowsNow[0]?.status ?? null,
    };
  } else if (sw) {
    const now = statewideCounties(sw.raceId);
    const prevRace = previous ? seat.statewide!.races.find((x) => x.year === previous.year) : undefined;
    const before = prevRace ? statewideCounties(prevRace.raceId) : null;
    for (const [fips, c] of stateCounties) {
      const result = now.get(fips);
      if (result) counties.push({ fips, name: c.countyName, result, previous: before?.get(fips) ?? null });
    }
  } else {
    for (const [fips, c] of stateCounties) {
      const result = countyResult(office, fips, year, isSpecial);
      if (!result) continue;
      const prevCounty = previous ? countyResult(office, fips, previous.year, previous.isSpecial) : null;
      counties.push({ fips, name: c.countyName, result, previous: prevCounty });
    }
  }
  if (live) {
    const liveThird = new Map(live.counties.flatMap((c) => (c.result.third ? [[c.fips, c.result.third] as const] : [])));
    for (const c of counties) { const t = liveThird.get(c.fips); if (t) c.third = t; }
  } else if (!sw) {
    for (const c of counties) { const t = countyThird(office, year, isSpecial, seat.stateAbbr, office === "house" ? seat.district ?? 1 : null, c.fips, c.result); if (t) c.third = t; }
  }
  counties.sort((a, b) => b.result.totalVotes - a.result.totalVotes);

  // A statewide contest by congressional district, on the House lines of its own year.
  const congressionalDistricts: PastElection["congressionalDistricts"] = [];
  let congressionalDistrictMethod: PastElection["congressionalDistrictMethod"] = null;
  if (office !== "house") {
    type DistrictRow = ReturnType<typeof statewideDistricts>[number];
    const toResult = (d: { demVotes: number; repVotes: number; totalVotes: number; demPct: number; repPct: number; margin: number }): CountyYearResult =>
      ({ demVotes: d.demVotes, repVotes: d.repVotes, othVotes: d.totalVotes - d.demVotes - d.repVotes, totalVotes: d.totalVotes, demPct: d.demPct, repPct: d.repPct, margin: d.margin });
    // President, governor and Senate: a state can have a general and a runoff, or a regular and a special,
    // on file for one year, so take the by-district set whose statewide two-party margin is this contest's
    // (and none at all when nothing on file is within 1.5 points of it).
    const topTicket = (y: number, statewideMargin: number): DistrictRow[] => {
      let best: DistrictRow[] = [], gap = 1.5;
      for (const set of topTicketDistricts(office as "president" | "governor" | "senate", seat.stateAbbr, y)) {
        const two = set.reduce((s, d) => s + d.repVotes + d.demVotes, 0);
        if (!(two > 0)) continue;
        const g = Math.abs(set.reduce((s, d) => s + d.repVotes - d.demVotes, 0) / two * 100 - statewideMargin);
        if (g < gap) { best = set; gap = g; }
      }
      return best;
    };
    const prevSwRace = sw && previous ? seat.statewide!.races.find((x) => x.year === previous.year) : undefined;
    const prevResult = !sw && previous ? seat.results.find((x) => x.year === previous.year && isSpecialType(x.electionType) === previous.isSpecial) : undefined;
    const twoParty = (x: { demPct: number; repPct: number }) => (x.demPct + x.repPct > 0 ? (x.repPct - x.demPct) / (x.demPct + x.repPct) * 100 : 0);
    const nowRows = sw ? statewideDistricts(sw.raceId) : topTicket(year, twoParty(r));
    const prevRows = sw ? (prevSwRace ? statewideDistricts(prevSwRace.raceId) : [])
      : prevResult ? topTicket(prevResult.year, twoParty(prevResult)) : [];
    const before = new Map(prevRows.map((d) => [d.geoid, d]));
    const houseYearOf = (y: number) => (y % 2 === 0 ? y : y - 1);
    for (const d of nowRows) {
      // Lines changed if any redraw of this seat falls after the previous election's House year, up to this one's.
      const redrawn = !previous || (houseDistrictInfo[d.geoid] ?? []).some((b) => b.year > houseYearOf(previous.year) && b.year <= houseYearOf(year));
      const prev = !redrawn ? before.get(d.geoid) : undefined;
      congressionalDistricts.push({
        geoid: d.geoid, name: d.name, href: houseSeatHrefFor(d.geoid, year), result: toResult(d), previous: prev ? toResult(prev) : null, estPct: d.estPct, missingPct: d.missingPct,
      });
      congressionalDistrictMethod = d.method;
    }
    congressionalDistricts.sort((a, b) => a.geoid.localeCompare(b.geoid));
  }

  const seatElections = seatElectionsOf(office, seat);

  const officeLabel = sw ? seat.statewide!.office : office === "senate" ? "U.S. Senate" : office === "governor" ? "Governor" : office === "president" ? "President" : "U.S. House";
  const atLarge = office === "house" && houseData.filter((h) => h.state === seat.stateName).length === 1 && (seat.district ?? 1) === 1;
  const seatLabel = sw ? `${seat.stateName} ${seat.statewide!.office}${seat.statewide!.seat ? ` · ${seat.statewide!.seat.replace(/\s*\(.*\)$/, "")}` : ""}`
    : office === "senate" ? `${seat.stateName} Senate · Seat ${seat.seat}`
    : office === "governor" ? `${seat.stateName} Governor`
    : office === "house" ? (atLarge ? `${seat.stateName} At-Large` : `${seat.stateName}'s ${ordinal(seat.district ?? 1)} District`)
    : seat.stateName;
  // A state's district electoral votes (ME-01, NE-02…) are stored under their own keys.
  const presRows = office === "president"
    ? Object.entries(presPastResults).filter(([k]) => k === seat.stateAbbr || k.startsWith(`${seat.stateAbbr}-`)).flatMap(([, rows]) => rows)
    : [];
  const electoralVotes = office === "president" ? presRows.find((x) => x.stateAbbr === seat.stateAbbr && x.year === year)?.electoralVotes ?? null : null;
  const districtResults = presRows
    .filter((x) => x.stateAbbr !== seat.stateAbbr && x.year === year)
    .sort((a, b) => a.stateAbbr.localeCompare(b.stateAbbr))
    .map((x) => ({ label: x.stateAbbr, margin: x.margin, electoralVotes: x.electoralVotes }));

  const candidate = (side: "dem" | "rep"): PastElectionCandidate => {
    // The spelling on file keys the photo, the WAR row and the page link; the standard name is what is printed.
    const name = side === "dem" ? r.demCandidate : r.repCandidate;
    const party = side === "dem" ? demParty : repParty;
    const fallback = party === "D" ? "Democratic candidate" : party === "R" ? "Republican candidate" : "Independent candidate";
    return {
      name: (side === "dem" ? r.demShown : r.repShown) ?? name ?? fallback,
      party,
      pct: side === "dem" ? r.demPct : r.repPct,
      votes: side === "dem" ? demVotes : repVotes,
      incumbent: side === "dem" ? !!r.demIncumbent : !!r.repIncumbent,
      appointed: side === "dem" ? !!r.demAppointed : !!r.repAppointed,
      partyLabel: sw ? partyLabelOf(side === "dem" ? sw.demPartyLabel : sw.repPartyLabel) : undefined,
      photo: candidatePhoto(name, seat.stateAbbr),
      war: warFor(name),
      ...(sw ? { href: candidatePageHref(name, seat.stateAbbr) } : {}),
    };
  };

  const blocNote = live && (live.bloc.dem || live.bloc.rep) ? " · Each candidate's share is their own; the margin and the county figures count each party's candidates together" : "";
  const sources = live
    ? [`Results: official counts via civicAPI as saved ${new Date(live.asOf).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/New_York" })}; they can still change until the state certifies${blocNote}`]
    : sw
    ? [sw.status === "no_county" ? "Statewide shares: state results via Wikipedia and Ballotpedia; no county returns on file" : `Statewide and county results: ${statewideSourceLabel(sw.source)}`]
    : office === "senate"
    ? ["Statewide results: state certified totals via Wikipedia", "Counties: OpenElections and state canvasses"]
    : office === "governor"
    ? ["Statewide results: state certified totals via Wikipedia", "Counties: state canvasses via Wikipedia"]
    : office === "president"
    ? ["Statewide results: state certified totals", "Counties: county presidential returns 2008–2024; Alaska boroughs reconstructed from precinct data"]
    : ["District results: state certified totals via Wikipedia", "Counties: county canvasses; split counties from MIT Election Lab precinct returns"];

  return {
    office,
    officeLabel,
    seatId: seat.seatId,
    seatHref: office === "house" && seat.hasSeatPage === false ? null
      : office === "president" || sw ? `/states/${seat.stateAbbr.toLowerCase()}` : `/${office}/${seat.seatId}`,
    seatLabel,
    retired: office === "house" && seat.hasSeatPage === false ? retiredHouseSeat(seat) : null,
    stateAbbr: seat.stateAbbr,
    stateName: seat.stateName,
    year,
    href: `/${office}/${seat.seatId}/${year}`,
    isSpecial,
    seatClass: r.seatClass ?? null,
    electoralVotes,
    districtResults,
    house,
    congressionalDistricts,
    congressionalDistrictMethod,
    statewide: sw ? { source: sw.source, status: sw.status, note: sw.note, short: seat.statewide!.label } : null,
    runoff,
    firstRound,
    decidedOn,
    dateLabel,
    dem: candidate("dem"),
    rep: candidate("rep"),
    runnerUp: !second ? null : {
      name: second.name, party: second.party, pct: second.pct, votes: second.votes, incumbent: false, appointed: false,
      partyLabel: second.partyLabel, photo: candidatePhoto(second.name, seat.stateAbbr), war: null,
      lead: rowLead({ ...r, runnerUp: second }), voteLead: Math.max(r.demVotes ?? 0, r.repVotes ?? 0) - second.votes,
    },
    otherVotes: second && otherVotes != null ? Math.max(0, otherVotes - second.votes) : otherVotes,
    otherPct: second && otherPct != null ? Math.max(0, round2(otherPct - second.pct)) : otherPct,
    totalVotes,
    margin,
    // A bloc margin (2026 Alaska) is the parties' votes, not the two named candidates'.
    voteMargin: live && (live.bloc.dem || live.bloc.rep) && live.slotMargin != null ? Math.round((live.slotMargin / 100) * live.total)
      : demVotes != null && repVotes != null ? repVotes - demVotes : null,
    winner,
    uncontested,
    unopposed: shownUnopposed(r),
    previous,
    swing: previous ? parseFloat((margin - previous.margin).toFixed(2)) : null,
    turnoutChangePct: previous?.totalVotes && totalVotes ? parseFloat((((totalVotes - previous.totalVotes) / previous.totalVotes) * 100).toFixed(1)) : null,
    counties,
    countiesInState: office === "house" ? counties.length : stateCounties.length,
    model,
    warHref: `/war?race=${year}-${seat.stateAbbr}-${warOffice(office)}-${encodeURIComponent(warRaceLabel(office, isSpecial, seatName))}`,
    polling: sw ? null : buildPolling(office, seat.stateAbbr, year, isSpecial, override && override.label !== "Runoff" ? decidedOn : generalDay, pollsReadPartyVote ? partyMargin! : margin, runoff, seatName),
    partyMargin,
    pollsReadPartyVote,
    seatElections,
    ballot: stateBallot(seat.stateAbbr, year, `/${office}/${seat.seatId}/${year}`),
    sources,
  };
}

// ── Specials outside the regular files ────────────────────────────────────────
// Every U.S. House special, and a Senate or governor special whose seat had its regular election in the
// same year (California 2022 and 2024), comes from the specials list (lib/specialElections.ts), not the
// regular result files. Each gets a page of its own at /{office}/{seat}/{year}-special, laid out like
// any other past election. The seat's results list is left alone, so the vote history, the
// /historical tables, the state ballots and TPL never see these rows. No TPL or polls block: the model
// does not price these races, and the polls archive holds the seat's November race, not the special.

const SPECIAL_SEGMENT = "-special";

type SpecialPage = { special: SpecialElection; seat: Seat; year: number; segment: string; href: string; date: string };

let specialPages: Map<PastElectionOffice, SpecialPage[]> | null = null;
function specialPagesFor(office: PastElectionOffice): SpecialPage[] {
  if (!specialPages) {
    specialPages = new Map();
    for (const s of allSpecials()) {
      if (s.office !== "house" && s.office !== "senate" && s.office !== "governor") continue;
      const seat = seatsFor(s.office).get(s.seat.toLowerCase());
      if (!seat) continue;
      const year = Number((s.first_round_date ?? s.date).slice(0, 4));
      // A Senate or governor special already in the regular files keeps its page there (/senate/ma2/2013).
      if (s.office !== "house" && seat.results.some((r) => r.year === year && isSpecialType(r.electionType))) continue;
      const list = specialPages.get(s.office) ?? [];
      const taken = list.filter((p) => p.seat === seat && p.year === year).length;
      const segment = `${year}${SPECIAL_SEGMENT}${taken ? `-${taken + 1}` : ""}`;
      list.push({ special: s, seat, year, segment, href: `/${s.office}/${seat.seatId}/${segment}`, date: s.date });
      specialPages.set(s.office, list);
    }
  }
  return specialPages.get(office) ?? [];
}

/** The full results page of a special: its own page for the ones built here, the regular files' page for the rest. */
export function specialPastElectionHref(s: SpecialElection): string | undefined {
  if (s.office !== "house" && s.office !== "senate" && s.office !== "governor") return undefined;
  const own = specialPagesFor(s.office).find((p) => p.special.id === s.id);
  if (own) return own.href;
  return pastElectionHref(s.office, s.seat, Number((s.first_round_date ?? s.date).slice(0, 4)));
}

/** A seat's elections with a page, regular and special, in date order: the strip at the top of every page. */
function seatElectionsOf(office: PastElectionOffice, seat: Seat): PastElection["seatElections"] {
  const regular = seat.results.filter(hasPage).map((x) => {
    const isSpecial = isSpecialType(x.electionType);
    const key = office === "house" ? `house-${seat.seatId.toUpperCase()}-${x.year}` : `${office}-${seat.stateAbbr}-${x.year}${isSpecial ? "-special" : ""}`;
    return { year: x.year, href: `/${office}/${seat.seatId}/${x.year}`, isSpecial, date: DECIDED_ON[key]?.date ?? generalElectionDate(x.year) };
  });
  const specials = specialPagesFor(office).filter((p) => p.seat === seat).map((p) => ({ year: p.year, href: p.href, isSpecial: true, date: p.date }));
  return [...regular, ...specials].sort((a, b) => a.date.localeCompare(b.date)).map(({ year, href, isSpecial }) => ({ year, href, isSpecial }));
}

/** The URL's year segment: "2017" (the regular files) or "2017-special" (a special built here). */
export function getPastElectionBySegment(office: PastElectionOffice, seatId: string, segment: string): PastElection | null {
  if (/^\d{4}$/.test(segment)) return getPastElection(office, seatId, Number(segment));
  const page = specialPagesFor(office).find((p) => p.seat.seatId === seatId.toLowerCase() && p.segment === segment);
  return page ? specialPastElection(office, page) : null;
}

function normCounty(name: string): string {
  return name.toLowerCase().replace(/\b(county|parish|borough|census area|city and borough|municipality)\b/g, "")
    .replace(/\bst\.?\s/g, "saint ").replace(/\bste\.?\s/g, "sainte ").replace(/[^a-z]/g, "");
}

/** The last even year whose November general came before `date`: the House map a special was held on. */
function lastGeneralBefore(date: string): number {
  let y = Number(date.slice(0, 4));
  if (y % 2 === 1) y -= 1;
  while (generalElectionDate(y) >= date) y -= 2;
  return y;
}

const FR_PARTY: Record<string, FirstRoundParty> = { D: "D", R: "R", L: "L", G: "G", I: "I" };

/** "Jon Ossoff (D) 92,673; Karen Handel (R) 38,071; …" → the first round, every candidate (no counties). */
function specialFirstRound(office: "senate" | "governor" | "house", s: SpecialElection): FirstRound | null {
  if (s.round !== "runoff" || !s.first_round || !s.first_round_date) return null;
  const candidates = s.first_round.split(";").flatMap((part) => {
    const m = part.trim().match(/^(.*?)\s*\(([^)]*)\)\s*([\d,]+)$/);
    return m ? [{ name: m[1].trim(), party: FR_PARTY[m[2].trim().charAt(0)] ?? "O", votes: Number(m[3].replace(/,/g, "")) }] : [];
  }).sort((a, b) => b.votes - a.votes);
  if (candidates.length < 2) return null;
  return {
    office, state: s.state, year: Number(s.first_round_date.slice(0, 4)), date: s.first_round_date, label: "Special election",
    runoffDate: s.date, source: s.source ?? "Wikipedia", candidates, total: candidates.reduce((t, c) => t + c.votes, 0), counties: [],
  };
}

function specialPastElection(office: PastElectionOffice, page: SpecialPage): PastElection {
  const { special: s, seat, year } = page;
  const fieldRow = specialResultRows(s.office, s.state, s.seat, { includeTracked: true }).find((r) => r.date === s.date)!;
  const total = s.total_votes ?? null;
  const demVotes = fieldRow.demVotes ?? null, repVotes = fieldRow.repVotes ?? null;
  const demPct = fieldRow.demPct, repPct = fieldRow.repPct;
  const margin = parseFloat((repPct - demPct).toFixed(2));
  const demParty = (fieldRow.demParty ?? "D") as Party, repParty = (fieldRow.repParty ?? "R") as Party;
  const winner: "dem" | "rep" = margin < 0 ? "dem" : "rep";
  const otherVotes = total != null && demVotes != null && repVotes != null ? Math.max(0, total - demVotes - repVotes) : null;
  const pseudo: PastResult = { year, demPct, repPct, demCandidate: fieldRow.demCandidate, repCandidate: fieldRow.repCandidate };

  // The seat's last regular election before the special.
  // Measured from the first round: a November first round with a December runoff follows the previous November, not that one.
  const startedOn = s.first_round_date ?? s.date;
  const prevResult = [...seat.results].filter((x) => generalElectionDate(x.year) < startedOn)
    .sort((a, b) => b.year - a.year)[0] ?? null;
  const previous = prevResult ? (() => {
    const pm = exactMargin(prevResult);
    const dem = pm < 0;
    return {
      year: prevResult.year, margin: pm, totalVotes: prevResult.totalVotes ?? null,
      winnerName: (dem ? prevResult.demShown ?? prevResult.demCandidate : prevResult.repShown ?? prevResult.repCandidate) ?? (dem ? "Democrat" : "Republican"),
      winnerParty: (dem ? prevResult.demParty ?? "D" : prevResult.repParty ?? "R") as Party,
      isSpecial: isSpecialType(prevResult.electionType),
    };
  })() : null;

  // Counties: the race's by-county table (data-entry/specials/special_county_results.csv), names matched to FIPS.
  // A city and a county can share a name (Baltimore, Richmond, Fairfax): an independent city's FIPS is 500 and up.
  const cityKey = (n: string) => normCounty(n.replace(/\s+city$/i, ""));
  const byName = new Map<string, { fips: string; name: string }[]>();
  for (const [fips, c] of Object.entries(countyNames)) {
    if (c.state !== seat.stateAbbr) continue;
    const k = cityKey(c.countyName);
    byName.set(k, [...(byName.get(k) ?? []), { fips, name: c.countyName }]);
  }
  const countyFor = (n: string) => {
    const hits = byName.get(cityKey(n)) ?? [];
    if (hits.length <= 1) return hits[0];
    const city = /\scity$/i.test(n) && !/^(charles|james) city$/i.test(n);
    return hits.find((h) => (Number(h.fips.slice(2)) >= 500) === city);
  };
  const counties: PastElectionCounty[] = [];
  let house: HouseMapInfo | null = null;
  const dnum = seat.district ?? 1;
  const mapElection = lastGeneralBefore(startedOn);
  const mapRows = office === "house" ? (houseDistrictCountyRows(mapElection, seat.stateAbbr, dnum).length ? houseDistrictCountyRows(mapElection, seat.stateAbbr, dnum) : houseDistrictCountyRows(year, seat.stateAbbr, dnum)) : [];
  const prevRows = office === "house" && previous ? houseDistrictCountyRows(previous.year, seat.stateAbbr, dnum) : [];
  for (const [name, dem, rep, tot] of s.counties ?? []) {
    const hit = countyFor(name);
    if (!hit) continue;
    const result = houseCountyResult({ dem, gop: rep, oth: Math.max(0, tot - dem - rep), total: tot });
    const geo = mapRows.find((r) => r.fips === hit.fips);
    const prevRow = prevRows.find((r) => r.fips === hit.fips);
    const prevCounty = office === "house" ? (prevRow ? houseCountyResult(prevRow) : null) : previous ? countyResult(office, hit.fips, previous.year, previous.isSpecial) : null;
    counties.push({ fips: hit.fips, name: hit.name, result, previous: prevCounty, ...(office === "house" ? { houseSplit: geo?.split ?? false, hasGeometry: geo?.hasGeometry ?? true } : {}) });
  }
  counties.sort((a, b) => b.result.totalVotes - a.result.totalVotes);
  if (office === "house") {
    const mapYear = houseMapYear(mapElection);
    house = {
      piecesUrl: `/house-county-pieces/${mapYear}/${seat.stateAbbr}.json`, district: dnum, mapYear,
      // Held on the lines of the seat's last regular election, so the swing column compares like with like.
      linesChanged: false, gaps: [], splitCounties: counties.filter((c) => c.houseSplit).length,
      source: counties.length ? "wikipedia" : null, status: counties.length ? (Math.abs(counties.reduce((t, c) => t + c.result.totalVotes, 0) - (total ?? 0)) <= 0.005 * (total ?? 0) ? "exact" : "close") : null,
    };
  }

  const firstRound = office === "senate" || office === "governor" || office === "house" ? specialFirstRound(office, s) : null;
  const runoff = s.round === "runoff";
  const candidate = (side: "dem" | "rep"): PastElectionCandidate => {
    const name = side === "dem" ? fieldRow.demCandidate : fieldRow.repCandidate;
    const party = side === "dem" ? demParty : repParty;
    const field = specialField(s).find((c) => c.name === name);
    return {
      name: name ?? (party === "D" ? "Democratic candidate" : party === "R" ? "Republican candidate" : "Independent candidate"),
      party, pct: side === "dem" ? demPct : repPct, votes: side === "dem" ? demVotes : repVotes,
      incumbent: !!field?.incumbent, appointed: false,
      partyLabel: party === "I" && field?.label ? field.label : undefined,
      photo: candidatePhoto(name, seat.stateAbbr), war: null,
    };
  };
  const officeLabel = office === "senate" ? "U.S. Senate" : office === "governor" ? "Governor" : "U.S. House";
  const atLarge = office === "house" && houseData.filter((h) => h.state === seat.stateName).length === 1 && dnum === 1;
  const seatLabel = office === "senate" ? `${seat.stateName} Senate · Seat ${seat.seat}`
    : office === "governor" ? `${seat.stateName} Governor`
    : atLarge ? `${seat.stateName} At-Large` : `${seat.stateName}'s ${ordinal(dnum)} District`;
  const vacancy = [s.vacated_by ? `Vacated by ${s.vacated_by}` : null, s.reason ?? null].filter(Boolean).join(": ");

  return {
    office, officeLabel, seatId: seat.seatId,
    seatHref: office === "house" && seat.hasSeatPage === false ? null : `/${office}/${seat.seatId}`,
    seatLabel,
    retired: office === "house" && seat.hasSeatPage === false ? retiredHouseSeat(seat) : null,
    stateAbbr: seat.stateAbbr, stateName: seat.stateName, year, href: page.href, isSpecial: true,
    seatClass: null, electoralVotes: null, districtResults: [], house,
    congressionalDistricts: [], congressionalDistrictMethod: null, statewide: null,
    runoff, firstRound, partyMargin: null, pollsReadPartyVote: false,
    decidedOn: s.date,
    dateLabel: `${runoff ? "Runoff" : "Special election"}, ${formatLongDate(s.date)}`,
    dem: candidate("dem"), rep: candidate("rep"), runnerUp: null,
    otherVotes, otherPct: otherVotes != null && total ? parseFloat(((otherVotes / total) * 100).toFixed(2)) : null,
    totalVotes: total, margin,
    voteMargin: demVotes != null && repVotes != null ? repVotes - demVotes : null,
    winner, uncontested: noOpponent(pseudo), unopposed: shownUnopposed(pseudo),
    previous,
    swing: previous && !noOpponent(pseudo) ? parseFloat((margin - previous.margin).toFixed(2)) : null,
    turnoutChangePct: previous?.totalVotes && total ? parseFloat((((total - previous.totalVotes) / previous.totalVotes) * 100).toFixed(1)) : null,
    counties, countiesInState: office === "house" ? counties.length : Object.values(countyNames).filter((c) => c.state === seat.stateAbbr).length,
    model: null, warHref: "/war", polling: null,
    seatElections: seatElectionsOf(office, seat),
    // The rest of the ballot only when the special was on the state's regular election day.
    ballot: heldOnElectionDay(s) ? stateBallot(seat.stateAbbr, year, page.href) : { statewide: [], house: [] },
    sources: [
      `Result: ${s.source ?? "Wikipedia"}${s.note ? ` (${s.note})` : ""}`,
      ...(counties.length ? ["Counties: the race's certified by-county table via Wikipedia"] : []),
      ...(vacancy ? [vacancy] : []),
    ],
  };
}

const PARTY_LABEL: Record<string, string> = { L: "Libertarian", G: "Green", I: "Independent", NP: "No party", P: "Progressive", "P/D": "Progressive / Democratic", "D/P": "Democratic / Progressive", "D/R": "Democratic / Republican", "R/D": "Republican / Democratic" };
function partyLabelOf(label: string): string | undefined {
  if (!label || label === "D" || label === "R") return undefined;
  return PARTY_LABEL[label] ?? label;
}
function statewideSourceLabel(source: string): string {
  return source === "medsl" ? "MIT Election Lab precinct returns, summed by county" : source === "civicapi" ? "official counts via civicAPI" : source === "wikipedia" ? "state canvass via Wikipedia" : source === "openelections" ? "county returns via OpenElections" : source === "la_sos" ? "Louisiana Secretary of State" : source === "in_sos" ? "Indiana Election Division" : source === "vest" ? "Voting and Election Science Team precinct returns, summed by county" : source === "state_file" ? "state election office returns" : source === "state" ? "state election board returns, summed by county" : source === "heda" ? "precinct returns from the Harvard Election Data Archive, summed by county" : source;
}

/** The row's stored margin, from its votes where they say the same: a stored 7.45 prints 7.5 when the votes give 7.445. */
function exactMargin(r: PastResult): number {
  const stored = r.margin ?? r.repPct - r.demPct, votes = rowMargin(r);
  return Math.abs(votes - stored) < 0.05 ? votes : stored;
}

/** Who finished second in a race, where that is neither the row's listed Democrat nor its Republican. */
function runnerUpOf(office: PastElectionOffice, seat: Seat, r: PastResult): RowRunnerUp | undefined {
  const live = results2026.get(r);
  if (live) {
    const s = secondOutside(live);
    return s ? { name: s.name, party: s.party, partyLabel: s.partyLabel, votes: s.votes, pct: s.pct } : undefined;
  }
  if (!r.totalVotes || isSpecialType(r.electionType)) return undefined;
  const past = outsideRunnerUp(office, office === "house" ? seat.seatId.toUpperCase() : seat.stateAbbr, r.year);
  return past ? { ...past, pct: (past.votes / r.totalVotes) * 100 } : undefined;
}

// ── The state's ballot ────────────────────────────────────────────────────────

/** Every race with a page on the state's ballot in `year`: President, Senate (regular and
 *  special), Governor, then the House seats in district order. */
function stateBallot(stateAbbr: string, year: number, selfHref: string): StateBallot {
  const races = (office: PastElectionOffice): BallotRace[] => {
    const out: BallotRace[] = [];
    for (const seat of seatsFor(office).values()) {
      if (seat.stateAbbr !== stateAbbr) continue;
      const r = seat.results.find((x) => x.year === year);
      if (!r || !hasPage(r)) continue;
      const ballotSecond = runnerUpOf(office, seat, r);
      const m = exactMargin(r);
      const demWon = m < 0;
      const party = (demWon ? r.demParty ?? "D" : r.repParty ?? "R") as Party;
      const prev = [...seat.results].filter((x) => x.year < year).sort((a, b) => b.year - a.year)[0];
      const prevM = prev ? prev.margin ?? prev.repPct - prev.demPct : null;
      const prevParty = prev && prevM != null ? (prevM < 0 ? prev.demParty ?? "D" : prev.repParty ?? "R") : null;
      // Flip = the seat's previous winner (same-numbered district for the House, redrawn or not) was
      // the other party; hold otherwise. No previous result: the PRIOR_HOLDER rule in seatFlipped.
      const flip = prevParty ? prevParty !== party
        : office !== "statewide" && seatFlipped(office, office === "house" ? seat.geoid ?? seat.seatId : seat.stateAbbr, r, seat.results);
      const href = `/${office}/${seat.seatId}/${year}`;
      out.push({
        href,
        label: seat.statewide ? `${seat.statewide.label}${isSpecialType(r.electionType) ? " (special)" : ""}`
          : office === "house" ? seat.seatId.toUpperCase() : office === "senate" ? (isSpecialType(r.electionType) ? "Senate (special)" : "Senate") : office === "governor" ? "Governor" : "President",
        district: office === "house" ? seat.district ?? 1 : null,
        winner: (demWon ? r.demShown ?? r.demCandidate : r.repShown ?? r.repCandidate) ?? "",
        winnerParty: party,
        margin: ballotSecond ? rowLead({ ...r, runnerUp: ballotSecond }) : Math.abs(m),
        flip,
        self: href === selfHref,
      });
    }
    return out;
  };
  const senate = races("senate").sort((a, b) => a.label.length - b.label.length);
  // The tracked down-ballot offices follow the top of the ticket, in ballot order.
  const order = new Map(statewideRacesIn(stateAbbr, year).map((x, i) => [`/statewide/${x.seat.seatId}/${year}`, i]));
  const downBallot = races("statewide").sort((a, b) => (order.get(a.href) ?? 0) - (order.get(b.href) ?? 0));
  return {
    statewide: [...races("president"), ...senate, ...races("governor"), ...downBallot],
    house: races("house").sort((a, b) => (a.district ?? 0) - (b.district ?? 0)),
  };
}

/** The Swing baseline for a seat's `year` race (the 2026 race pages' county map): the seat's
 *  previous election and each county's R-positive margin in it, as the past pages' Swing view
 *  reads it. House counties are the district's part of each county on the lines of that year. */
export function seatSwingBaseline(office: "senate" | "governor" | "house", seatIdRaw: string, year: number): {
  previous: { year: number; isSpecial: boolean };
  margins: Record<string, number>;
  linesChanged: boolean;
} | null {
  const seat = seatsFor(office).get(seatIdRaw.toLowerCase());
  if (!seat) return null;
  const prev = [...seat.results].filter((x) => x.year < year).sort((a, b) => b.year - a.year)[0];
  if (!prev) return null;
  const previous = { year: prev.year, isSpecial: isSpecialType(prev.electionType) };
  const margins: Record<string, number> = {};
  if (office === "house") {
    for (const row of houseDistrictCountyRows(prev.year, seat.stateAbbr, seat.district ?? 1)) margins[row.fips] = houseCountyResult(row).margin;
  } else {
    for (const [fips, c] of Object.entries(countySource(office))) {
      if (c.state !== seat.stateAbbr) continue;
      const r = countyResult(office, fips, prev.year, previous.isSpecial);
      if (r) margins[fips] = r.margin;
    }
  }
  const linesChanged = office === "house" && (seat.geoid ? houseDistrictInfo[seat.geoid] ?? [] : []).some((b) => b.year === year);
  return { previous, margins, linesChanged };
}
