import "server-only";
import { outsideRunnerUpOf } from "@/data/outsideRunnerUps";

import redrawPresMargins from "@/data/redrawPresMargins.json";
import type { State as StateInfo } from "@/data/statesData";
import {
  senateData, senateNoElection, senateHoldovers, governorData, governorNoElection, houseData, housePastResults,
  senateCurrent, presPastResults, houseDelegationHistory, stateLegData, houseDistrictInfo, electionYear,
  type PresResult, type PastResult, type HouseDelegationEntry, type StateLegEntry,
} from "@/lib/raceData";
import { UNICAMERAL_STATES, type Chamber, type StateLegDistrict } from "@/data/stateLegDistricts";
import { stateLegMapInfo, type ChamberMapInfo } from "@/data/stateLegMapInfo";
import { stateLegCalendar } from "@/data/stateLegCalendar";
import { stateLegHistoricalMaps } from "@/data/stateLegHistoricalMaps";
import { countyPresidentialData } from "@/lib/countyPresidentialData";
import { forecastRace, projectChamberPopularVote, type ForecastedRace } from "@/lib/final2026";
import { calculateDistrictTpl, calculateStateModel, getTplFit, type YearAggregation } from "@/lib/tplCompute";
import { redistrictingByState, type RedistrictEvent } from "@/lib/redistrictingCalendar";
import { countyTplForState } from "@/lib/countyTpl";
import { housePastElectionHrefs, pastElectionHref, retiredHouseDistricts } from "@/lib/pastElections";
import { currentChamberSeats, latestChamberSeats } from "@/lib/stateLegSeats";
import { chamberSummary } from "@/lib/stateLegChamberSummary";
import { fieldPersons, projectedNomineeShare, projectedSeats, type ProjectedSeat } from "@/lib/stateLegAtlas";
import { ABBR_TO_FIPS } from "@/lib/fips";
import { getRaceColor, getRatingColors, marginToRating } from "@/lib/colorScale";
import { candidatePhoto } from "@/lib/candidatePhotos";
import { raceResult2026, secondOutside, type RaceResult2026 } from "@/lib/raceResults2026";
import { districtResults2026 } from "@/lib/stateLegResults2026";
import { electionShading, tplShading, type ChamberShading } from "@/lib/stateLegShading";
import stateLegDistrictTpl from "@/data/generated/state-leg-district-tpl.json";
import type { CountyMapEntry } from "@/components/PastElectionCountyMap";
import type { StatewideHistoryEntry } from "@/components/StatewideVoteHistoryPanel";
import { stateLeanTrend } from "@/lib/leanTrend";
import { tplOverTime } from "@/lib/modelSlices";
import { stateResultsByYear, type ResultsYear } from "@/lib/stateResultsByYear";
import type { TplAsOf } from "@/components/tpl/types";
import { statewideSeats, statewideHref, type StatewideSeat } from "@/lib/statewideRaces";
import { stateOffices } from "@/lib/statewideOffices";
import type { UpcomingChamber } from "@/lib/stateLegUpcoming";

export const GENERAL_ELECTION = "November 3, 2026";

// ── Hero ─────────────────────────────────────────────────────────────────────

/** One body in the hero's seat-bar band. A governor is a one-seat body: the bar is all one party. */
export type HeroBody = {
  key: string;
  label: string;
  /** Seats in the body, or null where the split is a count rather than a share of a known size. */
  total: number | null;
  dem: number;
  rep: number;
  oth: number;
  /** Shown instead of the D/R counts: "Dem", "Rep", "Ind" for the governor. */
  word?: string;
  /** Second line under the word, e.g. the governor's name. */
  holder?: string;
  /** Draw the majority notch at the midpoint. Off where the body has no majority to speak of. */
  notch: boolean;
};

// ── On the ballot ────────────────────────────────────────────────────────────

export type BallotCandidate = { name: string; party: "D" | "R" | "I"; incumbent: boolean; photo: string | null };
/**
 * A 2026 race's count (lib/raceResults2026.ts): the winner (or, uncalled, the leader) and the
 * runner-up, the winning margin in points of all votes (Alaska: the RCV final round), and whether
 * the winner held the seat for its party or took it from the other.
 */
export type BallotOutcome = {
  winner: BallotCandidate;
  /** Null where the winner ran unopposed. */
  loser: BallotCandidate | null;
  /** Winner over runner-up, points of all votes, >= 0; null unopposed or with no count printed. */
  margin: number | null;
  party: "D" | "R" | "I";
  flip: boolean;
  called: boolean;
};
export type BallotRace = {
  kind: "race";
  label: string;
  href: string;
  dem: BallotCandidate | null;
  rep: BallotCandidate | null;
  margin: number;
  rating: string;
  result: BallotOutcome | null;
  /** Second line under the office name (a seat on a commission, "Special election"). */
  sub?: string | null;
  /** Incumbency is not known well enough to call the seat open (the other statewide offices). */
  noOpenTag?: boolean;
};
export type BallotHoldover = {
  kind: "holdover";
  label: string;
  href: string;
  name: string;
  party: "D" | "R" | "I";
  /** Null where the next election is not known. */
  nextElection: number | string | null;
  photo: string | null;
  sub?: string | null;
  /** The year the holder last won the seat, where the row is read from that election. */
  elected?: number;
  /** The party as the ballot printed it when it is not D or R ("Libertarian"). */
  partyName?: string;
};
export type HouseRow = {
  id: string;
  name: string;
  label: string;
  href: string;
  margin: number;
  rating: string;
  /** The departing seat holder where neither nominee is an incumbent, else null. */
  openHolder: string | null;
  /** The district's GEOID on the 2026 lines (state FIPS + 2-digit number), for its locator map. */
  geoid: string;
  dem: BallotCandidate | null;
  rep: BallotCandidate | null;
  result: BallotOutcome | null;
};

/** One side of a House district's 2026 count, as the map's hover card draws it. */
export type HouseMapSide = { name: string; party: "D" | "R" | "I"; pct: number; votes: number; incumbent: boolean };
/** A House district on the state page's U.S. House map: its 2026 count and its District TPL (R-positive). */
export type HouseMapEntry = {
  tpl: number | null;
  /** `margin`: the two sides' margin, R-positive by side (the leader over the runner-up, since an outside
   *  runner-up takes the side its slot left empty). `third`/`lead`: an outside runner-up beside both slots. */
  result:
    | { kind: "count"; dem: HouseMapSide; rep: HouseMapSide; margin: number; total: number; third?: { name: string; tag: string; votes: number; pct: number }; lead?: number }
    | { kind: "unopposed"; name: string; party: "D" | "R" | "I" }
    | null;
};

/** The 2026 projection's shading for a chamber's districts, computed here so the map never needs the model. */
export type CustomShading = {
  fill: Record<string, string>;
  tip: Record<string, { label: string; value: string; color?: string }[]>;
  legend: { label: string; bg: string }[];
  note?: string;
};

export type ChamberMapData = {
  chamber: Chamber;
  isUnicameral: boolean;
  roster: StateLegDistrict[];
  mapInfo: ChamberMapInfo | null;
  /** Past election years with district results to draw, newest first. */
  electionYears: number[];
  /** Election year → superseded boundary vintage; absent years ran on the current map. */
  historicalMaps: Record<string, number>;
  eras: { firstYear: number; lastYear: number | null; electionYears: number[]; source?: string }[];
  custom: CustomShading;
  /** The 2026 count's shading and District TPL's, as the chamber pages draw them (lib/stateLegShading.ts). */
  election: ChamberShading | null;
  tpl: ChamberShading | null;
  /** Per-district 2026 projection, for the selected-district card. */
  projByKey: Record<string, {
    margin: number | null; rating: string | null; pD: number | null; contest: string;
    /** The 2026 field with each nominee's projected share (and votes where the race splits them), as on the atlas page. */
    field: { name: string; party: "D" | "R" | "O"; partyLabel?: string; incumbent?: boolean; writeIn?: boolean; post?: string; share: number | null; votes: number | null }[] | null;
    /** Projected votes cast in the race; absent where the state prints no count. */
    votes: number | null;
  }>;
};

export type ChamberBlock = {
  chamber: Chamber;
  label: string;
  exploreHref: string;
  totalSeats: number | null;
  /** "All 203 seats up", "25 of 50 seats up · even-numbered districts", or null when nothing is on the ballot. */
  upText: string | null;
  upcoming: UpcomingChamber | null;
  projDem: number | null;
  projRep: number | null;
  projTotal: number | null;
  pDem: number | null;
  unprojected: number;
  contested: number | null;
  districts: number | null;
  open: number | null;
  within5: number;
  /**
   * Every seat after the election, most Democratic first: a rating ("Lean D") from its own projected
   * margin, "Safe D/R" where uncontested or decided by the field, "not-up D/R/I" for sitting members
   * off the ballot, "I" for an independent's seat, "none" unprojected. Sums to projDem / projRep.
   */
  seatTones: string[] | null;
  within10: number;
  /** The 2026 count (lib/stateLegResults2026.ts); null where the chamber held no regular election. */
  result: ChamberOutcome | null;
  map: ChamberMapData;
};

/** A chamber after the 2026 count, beside its majority going in. */
export type ChamberOutcome = {
  dem: number;
  rep: number;
  total: number;
  /** Seats that changed hands, all parties. */
  flips: number;
  /** Seats on the ballot decided by under 5 points. */
  within5: number;
  /** Majority party before (the October composition) and after; "tie" for an even split. */
  before: "D" | "R" | "I" | "tie" | null;
  after: "D" | "R" | "I" | "tie";
  /** Corrected chamber vote margin (R-positive), else the raw one. */
  margin: number | null;
  /** Every seat after the count, most Democratic first: "hold D", "flip D", "I", "none", "flip R", "hold R". */
  tones: string[];
};


// ── Results since 2012 ───────────────────────────────────────────────────────

export type MajorityInfo = { totalSeats?: number; supermajoritySeats?: number };
export type VintageItem = { label: string; value: string; sub?: string };
export type ChartResult = { year: number; race: string; demPct: number; repPct: number; label?: string };

// ── Counties ─────────────────────────────────────────────────────────────────

export type CountyLayer = {
  key: string;
  label: string;
  entries: CountyMapEntry[];
  demName: string;
  repName: string;
  demParty: "D" | "R" | "I";
  repParty: "D" | "R" | "I";
  caption?: string;
};

export type RedistrictingYear = {
  year: number;
  /** What was redrawn that year (congressional and legislative), from the redistricting calendar. */
  events: RedistrictEvent[];
  /** The presidential election the redraw is scored on: the last one before the new map. */
  presYear: number | null;
  /** Each House district in the redraw, with the editorial description and that election's margin
   *  on the old lines and on the new ones (R-positive; scripts/build-redraw-pres-margins.ts). */
  districts: { id: string; name: string; href: string; description: string; marginOld: number | null; marginNew: number | null; eliminated?: boolean }[];
};

export type StatePageData = {
  state: StateInfo;
  stateFips: string;
  tpl: number | null;
  ballotSentence: string;
  bodies: HeroBody[];
  governor: BallotRace | BallotHoldover | null;
  /** The tracked statewide offices below governor, in ballot order (lib/statewideRaces.ts). */
  otherOffices: (BallotRace | BallotHoldover)[];
  senate: (BallotRace | BallotHoldover)[];
  house: { rows: HouseRow[]; demProj: number; repProj: number; demWon: number; repWon: number; open: number };
  chambers: ChamberBlock[];
  houseRaces: ForecastedRace[];
  /** Race id -> the U.S. House map's 2026 count and District TPL. */
  houseMap: Record<string, HouseMapEntry>;
  housePastResults: Record<string, PastResult[]>;
  /** `${geoid}:${year}` -> that House race's past-election page. */
  housePastHrefs: Record<string, string>;
  results: {
    statewide: (StatewideHistoryEntry & { countyLayer: string | null })[];
    federal: HouseDelegationEntry[];
    stateHouse: StateLegEntry[];
    stateSenate: StateLegEntry[];
    isUnicameral: boolean;
    majority: Partial<Record<Chamber, MajorityInfo>>;
    seatsUpByYear: Partial<Record<Chamber, Record<number, number>>>;
    newMapYears: Partial<Record<"federal" | Chamber, number[]>>;
    upcoming: Partial<Record<Chamber, UpcomingChamber | null>>;
    chart: ChartResult[];
    vintage: VintageItem[];
    /** Every race by year, newest first, for the "By year" view (lib/stateResultsByYear.ts). */
    byYear: ResultsYear[];
  };
  counties: { tpl: Record<string, number | null>; layers: CountyLayer[]; votes: Record<string, number | null> };
  /** The TPL's per-year inputs (weighted lean by cycle), for the trend chart. */
  tplTrend: YearAggregation[];
  /** TPL as it stood after each election under today's model: the TPL page's "TPL over time" graph. */
  tplOverTime: TplAsOf[];
  /** Presidential shift 2020→2024 (and 2016→2020) beyond the national environment's: a companion to TPL (lib/leanTrend.ts). */
  leanTrend: { last: number; prior: number | null } | null;
  /** Every year a House map changed here, newest first. */
  redistricting: RedistrictingYear[];
};

function isSpecialElection(electionType?: string) {
  return (electionType ?? "").toLowerCase().includes("special");
}

function fmtM(m: number) {
  return m === 0 ? "Even" : `${m > 0 ? "R" : "D"}+${Math.abs(m).toFixed(1)}`;
}

const PARTY_FILL: Record<string, string> = { D: "var(--party-dem)", R: "var(--party-rep)", I: "var(--party-ind)" };

/** The chamber explorer's projection shading, rebuilt from the same projection. */
function chamberShading(summary: ReturnType<typeof chamberSummary>, chamberLabel: string): CustomShading {
  const fill: CustomShading["fill"] = {};
  const tip: CustomShading["tip"] = {};
  for (const pr of summary.projection?.districts ?? []) {
    if (pr.contest === "not-up") { tip[pr.key] = [{ label: "Not on the ballot", value: "" }]; continue; }
    if (pr.contest === "contested" && pr.margin != null && pr.pD != null) {
      fill[pr.key] = getRaceColor(pr.margin);
      tip[pr.key] = [
        { label: "Projected margin", value: fmtM(pr.margin), color: pr.margin === 0 ? "var(--app-text-primary)" : pr.margin < 0 ? "var(--party-dem)" : "var(--party-rep)" },
        { label: "Rating", value: pr.rating ?? "" },
        { label: "P(Democratic)", value: `${Math.round(pr.pD * 100)}%` },
      ];
    } else if (pr.contest === "uncontested-D" || pr.contest === "uncontested-R") {
      const dem = pr.contest === "uncontested-D";
      fill[pr.key] = dem ? PARTY_FILL.D : PARTY_FILL.R;
      tip[pr.key] = [{ label: dem ? "No Republican running" : "No Democrat running", value: dem ? "D hold/gain" : "R hold/gain", color: dem ? "var(--party-dem)" : "var(--party-rep)" }];
    } else if (pr.contest === "independent" && pr.pI != null && pr.margin != null) {
      fill[pr.key] = pr.pI >= 0.5 ? PARTY_FILL.I : getRaceColor(pr.margin);
      tip[pr.key] = [{ label: "Independent contest", value: `P(independent) ${Math.round(pr.pI * 100)}%` }];
    } else if (pr.contest === "other" && pr.pI === 1) {
      fill[pr.key] = PARTY_FILL.I;
      tip[pr.key] = [{ label: "No major party on the ballot", value: "Independent", color: "var(--party-ind)" }];
    } else {
      tip[pr.key] = [{ label: "No projection", value: pr.contest === "other" ? "no major-party field" : "no candidates listed" }];
    }
  }
  const legend = ["Safe D", "Likely D", "Lean D", "Tilt D", "Tilt R", "Lean R", "Likely R", "Safe R"].map((label) => ({ label, bg: getRatingColors(label).bg }));
  return { fill, tip, legend, note: `${electionYear} ${chamberLabel} projection: lean on today's lines + national environment + incumbency; solid party colour = only one major party on the ballot.` };
}

// Most Democratic first: sitting D members, safe D, contested seats by margin (0 is D), independents
// and unprojected between the two sides, then the mirror image for Republicans.
function seatTones(seats: ProjectedSeat[]): string[] {
  const score = (x: ProjectedSeat) => {
    if (x.party !== "D" && x.party !== "R") return 0.0001;
    const side = x.party === "D" ? -1 : 1;
    return x.status === "not-up" ? side * 2000 : x.status === "safe" || x.margin == null ? side * 1000 : x.margin;
  };
  return [...seats].sort((a, b) => score(a) - score(b)).map((x) =>
    x.status === "not-up" ? `not-up ${x.party === "D" || x.party === "R" ? x.party : "I"}`
      : x.party === "I" || x.party === "O" ? "I"
        : x.party === "none" ? "none"
          : x.status === "safe" || x.margin == null ? `Safe ${x.party}` : marginToRating(x.margin));
}

const majorityOf = (dem: number, rep: number, oth: number, total: number): ChamberOutcome["after"] =>
  dem * 2 > total ? "D" : rep * 2 > total ? "R" : oth * 2 > total ? "I" : dem === rep ? "tie" : dem > rep ? "D" : "R";

function chamberOutcome(abbr: string, chamber: Chamber, s: ReturnType<typeof chamberSummary>): ChamberOutcome | null {
  const r = s.results2026;
  if (!r || r.specialsOnly) return null;
  const { dem, rep, oth, none } = r.seats;
  const total = dem + rep + oth + none;
  const fD = Math.min(r.flips.D, dem), fR = Math.min(r.flips.R, rep);
  const tones = [
    ...Array<string>(dem - fD).fill("hold D"), ...Array<string>(fD).fill("flip D"),
    ...Array<string>(oth).fill("I"), ...Array<string>(none).fill("none"),
    ...Array<string>(fR).fill("flip R"), ...Array<string>(rep - fR).fill("hold R"),
  ];
  const within5 = [...districtResults2026(abbr, chamber).values()].filter((d) => d.dem > 0 && d.rep > 0 && d.margin != null && Math.abs(d.margin) < 5).length;
  const b = s.seats;
  return {
    dem, rep, total,
    flips: r.flips.D + r.flips.R + r.flips.I,
    within5,
    before: b ? majorityOf(b.dem, b.rep, b.oth, b.total) : null,
    after: majorityOf(dem, rep, oth, total),
    margin: r.adjusted ?? r.raw.margin,
    tones,
  };
}

function chamberBlock(state: StateInfo, chamber: Chamber, unicameral: boolean): ChamberBlock | null {
  const s = chamberSummary(state.abbr, state.name, chamber);
  if (s.roster.length === 0) return null;
  const label = unicameral ? "Legislature" : chamber === "house" ? "State House" : "State Senate";
  const p = s.projection;
  const up = (p?.districts ?? []).filter((d) => d.contest !== "not-up");
  const within = (pts: number) => up.filter((d) => d.contest === "contested" && d.margin != null && Math.abs(d.margin) < pts).length;
  const u = s.upcoming;
  const upText = !u || u.seatsUp === 0
    ? null
    : u.wholeChamber
      ? `All ${u.totalSeats ?? u.seatsUp} seats up`
      : `${u.seatsUp}${u.totalSeats ? ` of ${u.totalSeats}` : ""} seats up${u.parity ? ` · ${u.parity}-numbered districts` : u.districtsUp !== u.seatsUp || u.totalDistricts !== u.totalSeats ? ` · ${u.districtsUp} of ${u.totalDistricts} districts` : ""}`;
  const projTotal = p?.totalSeats ?? s.totalSeats ?? s.seats?.total ?? null;
  const calendar = s.calendar ?? null;
  const electionYears = [...(calendar?.electionYears ?? [])].sort((a, b) => b - a);
  const projByKey: ChamberMapData["projByKey"] = {};
  const popularVote = p ? projectChamberPopularVote(state.abbr, chamber) : null;
  const votesByKey = new Map((popularVote?.districts ?? []).filter((d) => d.counted).map((d) => [d.key, { total: Math.round(d.votes), dem: Math.round(d.dem), rep: Math.round(d.rep), oth: Math.round(d.oth) }]));
  const rosterByKey = new Map(s.roster.map((d) => [d.number, d]));
  for (const d of p?.districts ?? []) {
    const votes = votesByKey.get(d.key);
    let field: ChamberMapData["projByKey"][string]["field"] = null;
    if (d.candidates2026) {
      const persons = fieldPersons(d.candidates2026, rosterByKey.get(d.key)?.incumbents ?? []);
      const multiPost = new Set(persons.map((x) => x.post ?? "")).size > 1;
      field = persons.map((x) => {
        const cands = persons.filter((y) => (y.post ?? "") === (x.post ?? ""));
        const proj = projectedNomineeShare(x, cands, multiPost, d.contest === "contested" ? d.margin : null, votes);
        return { name: x.name, party: x.party, partyLabel: x.partyLabel, incumbent: x.incumbent, writeIn: x.writeIn, post: x.post, share: proj?.share ?? null, votes: proj?.votes ?? null };
      });
    }
    projByKey[d.key] = { margin: d.margin, rating: d.rating, pD: d.pD, contest: d.contest, field, votes: votes?.total ?? null };
  }
  return {
    chamber,
    label,
    exploreHref: `/states/${state.id}/legislature/${chamber}`,
    totalSeats: s.totalSeats,
    upText,
    upcoming: u,
    // The headline count: each seat's projected winner, summed (as on the chamber map).
    projDem: p ? p.favored.dem : null,
    projRep: p ? p.favored.rep : null,
    projTotal,
    pDem: p?.pDemControl ?? null,
    unprojected: p?.unprojected ?? 0,
    contested: s.fieldStats?.contested ?? null,
    districts: s.fieldStats?.districts ?? null,
    open: s.fieldStats?.open ?? null,
    within5: within(5),
    within10: within(10),
    result: chamberOutcome(state.abbr, chamber, s),
    seatTones: p ? seatTones(projectedSeats(s.roster.map((d) => ({ seats: d.seats, incumbents: d.incumbents ?? [], projection: p.districts.find((x) => x.key === d.number) ?? null })))) : null,
    map: {
      chamber,
      isUnicameral: unicameral,
      roster: s.roster,
      mapInfo: s.mapInfo,
      electionYears,
      historicalMaps: stateLegHistoricalMaps[state.abbr]?.[chamber] ?? {},
      eras: (calendar?.eras ?? []).map((e) => ({ firstYear: e.firstYear, lastYear: e.lastYear, electionYears: e.electionYears, source: e.source })),
      custom: chamberShading(s, label),
      election: (() => {
        const res = districtResults2026(state.abbr, chamber);
        return res.size ? electionShading(s.roster.map((d) => ({ key: d.number, result2026: res.get(d.number), nextElection: d.nextElection ?? null })), electionYear) : null;
      })(),
      tpl: (() => {
        const idx = (stateLegDistrictTpl as unknown as Record<string, Record<string, [number, number | null]>>)[`${state.abbr}_${chamber}`];
        return idx ? tplShading(s.roster.map((d) => ({ key: d.number, tpl: idx[d.number]?.[0] ?? null, pres2024: idx[d.number]?.[1] ?? null }))) : null;
      })(),
      projByKey,
    },
  };
}

function raceParty(race: ForecastedRace): "D" | "R" | "I" {
  if (race.seatParty) return race.seatParty;
  if (race.candidates?.dem.incumbent) return "D";
  if (race.candidates?.rep.incumbent) return "R";
  return race.margin <= 0 ? "D" : "R";
}

function ballotCandidates(race: ForecastedRace): Pick<BallotRace, "dem" | "rep"> {
  const c = race.candidates;
  const one = (n: NonNullable<ForecastedRace["candidates"]>["dem"]): BallotCandidate => ({ name: n.name, party: n.party, incumbent: n.incumbent, photo: candidatePhoto(n.name, race.state) });
  return { dem: c ? one(c.dem) : null, rep: c ? one(c.rep) : null };
}

/** The race's 2026 count as winner + runner-up, held or flipped (see BallotOutcome). */
/** A House district's 2026 count for the map card: the two slots, an outside runner-up filling an empty slot
 *  or, beside two filled slots, its own row with the leader's lead over it. */
function houseMapResult(raceId: string): HouseMapEntry["result"] {
  const r = raceResult2026("house", raceId);
  if (!r) return null;
  const side = (c: RaceResult2026["candidates"][number]): HouseMapSide => ({ name: c.name, party: c.party, pct: c.pct, votes: c.votes, incumbent: !!c.incumbent });
  const dem = r.candidates.find((c) => c.slot === "dem");
  const rep = r.candidates.find((c) => c.slot === "rep");
  const out = secondOutside(r);
  const outside = out ? r.candidates.find((c) => c.slot == null && c.name === out.name) : undefined;
  const d = dem ?? (rep ? outside : undefined), p = rep ?? (dem ? outside : undefined);
  if (r.total <= 0 || !d || !p) {
    const w = r.candidates[0];
    return w ? { kind: "unopposed", name: w.name, party: w.party } : null;
  }
  const margin = ((p.votes - d.votes) / r.total) * 100;
  const both = !!dem && !!rep;
  return {
    kind: "count", dem: side(d), rep: side(p), margin, total: r.total,
    ...(both && out && outside ? { third: { name: out.name, tag: out.party === "I" ? (out.partyLabel?.[0] ?? "I") : out.party, votes: out.votes, pct: out.pct }, lead: out.lead } : {}),
  };
}

function raceOutcome(office: RaceResult2026["office"], race: ForecastedRace): BallotOutcome | null {
  const r = raceResult2026(office, race.id);
  if (!r) return null;
  // The two slots (Alaska's RCV final round, Louisiana's finalists), else the top two by votes.
  const slots = r.candidates.filter((c) => c.slot);
  const pair = (slots.length >= 1 ? slots : r.candidates).slice().sort((a, b) => Number(b.winner) - Number(a.winner) || b.votes - a.votes);
  const w = pair[0], l = r.rcv ? pair[1] : r.candidates.find((c) => c.slot == null && c.name === secondOutside(r)?.name) ?? pair[1];
  if (!w) return null;
  const known = [race.candidates?.dem, race.candidates?.rep].filter(Boolean);
  const cand = (c: typeof w): BallotCandidate => ({
    name: c.name,
    party: c.party,
    incumbent: !!c.incumbent || known.some((k) => k!.incumbent && k!.name === c.name),
    photo: candidatePhoto(c.name, race.state) ?? candidatePhoto(known.find((k) => k!.party === c.party)?.name ?? "", race.state),
  });
  // Alaska: the slots' saved votes (the ranked-choice final round, or the leader over the runner-up).
  const margin = !l || r.total <= 0 ? null : r.rcv && r.slotMargin != null ? Math.abs(r.slotMargin) : ((w.votes - l.votes) / r.total) * 100;
  const party = (r.winnerParty ?? w.party) as BallotOutcome["party"];
  return {
    winner: cand(w),
    loser: l ? cand(l) : null,
    margin,
    party,
    flip: r.seatParty ? r.seatParty !== party : r.flip,
    called: r.called,
  };
}

/**
 * The tracked statewide offices below governor, one row a seat: its 2026 count where it was on the
 * ballot, else the winner of its most recent election as the holder. The holder is read from that
 * election, so someone appointed to the seat since then is not shown. Every row links to the seat's
 * most recent past-election page; these offices have no page of their own.
 */
function otherStatewideOffices(abbr: string): (BallotRace | BallotHoldover)[] {
  const offices = stateOffices(abbr)?.offices ?? [];
  const PARTY_NAMES: Record<string, string> = { L: "Libertarian", G: "Green", P: "Progressive", I: "Independent", NP: "Nonpartisan" };
  const row = (seat: StatewideSeat): BallotRace | BallotHoldover | null => {
    const office = offices.find((o) => o.office.replace(/\s*\(abolished.*?\)/, "") === seat.office);
    if (office?.abolished) return null;
    const last = seat.races[seat.races.length - 1];
    if (!last) return null;
    const res = last.result;
    const demWon = (res.margin ?? 0) < 0;
    const slot = (side: "dem" | "rep") => {
      const filed = side === "dem" ? res.demCandidate : res.repCandidate;
      if (!filed) return null;
      const name = (side === "dem" ? res.demShown : res.repShown) ?? filed;
      const label = side === "dem" ? last.demPartyLabel : last.repPartyLabel;
      const party: "D" | "R" | "I" = (side === "dem" ? res.demParty : res.repParty) ?? (side === "dem" ? "D" : "R");
      const cand: BallotCandidate = { name, party, incumbent: !!(side === "dem" ? res.demIncumbent : res.repIncumbent), photo: candidatePhoto(filed, abbr) };
      return { cand, partyName: party === "I" ? PARTY_NAMES[label] ?? label : undefined };
    };
    const winner = slot(demWon ? "dem" : "rep"), loser = slot(demWon ? "rep" : "dem");
    if (!winner) return null;
    const href = statewideHref(seat.seatId, last.year);
    const seatName = seat.seat.replace(/\s*\(.*\)$/, "");
    if (last.year === electionYear) {
      const prev = seat.races[seat.races.length - 2];
      const prevParty = prev ? ((prev.result.margin ?? 0) < 0 ? prev.result.demParty ?? "D" : prev.result.repParty ?? "R") : null;
      const party = winner.cand.party;
      return {
        kind: "race", label: seat.office, href, dem: null, rep: null, margin: res.margin ?? 0, rating: "",
        sub: [seatName, last.special ? "Special election" : null].filter(Boolean).join(" · ") || null,
        noOpenTag: true,
        result: { winner: winner.cand, loser: loser?.cand ?? null, margin: loser ? Math.abs(res.repPct - res.demPct) : null, party, flip: prevParty != null && prevParty !== party, called: true },
      };
    }
    // Next election: the office's own where it is one seat; a commission seat's from its last regular election.
    let next: number | null = null;
    if (!seat.seat) next = office?.next_regular ?? null;
    else {
      const regular = [...seat.races].reverse().find((r) => !r.special);
      if (regular && office?.term_years) next = regular.year + office.term_years;
    }
    if (next != null && next <= electionYear) next = null;
    return { kind: "holdover", label: seat.office, href, name: winner.cand.name, party: winner.cand.party, partyName: winner.partyName, nextElection: next, photo: winner.cand.photo, sub: seatName || null, elected: last.year };
  };
  return statewideSeats()
    .filter((s) => s.stateAbbr === abbr)
    .sort((a, b) => a.order - b.order || a.label.localeCompare(b.label, "en", { numeric: true }))
    .flatMap((s) => row(s) ?? []);
}

function toBallotRace(race: ForecastedRace, label: string, href: string, office: RaceResult2026["office"]): BallotRace {
  return {
    kind: "race",
    label,
    href,
    ...ballotCandidates(race),
    margin: race.margin,
    rating: race.rating,
    result: raceOutcome(office, race),
  };
}

/**
 * A sitting senator's own party. The holdover data files Angus King and Bernie Sanders under "D", the
 * party they caucus with, which is what the chamber's seat counts want; one person shown on their own
 * is an independent, as their own results list them ("I" in the slot they ran in).
 */
function ownParty(entry: { incumbent: string; party: "D" | "R" | "I" | string; pastResults?: PastResult[] }): "D" | "R" | "I" {
  const ranAsI = (entry.pastResults ?? []).some((r) => (r.demCandidate === entry.incumbent && r.demParty === "I") || (r.repCandidate === entry.incumbent && r.repParty === "I"));
  return ranAsI ? "I" : (entry.party as "D" | "R" | "I");
}

export function buildStatePage(state: StateInfo): StatePageData {
  const abbr = state.abbr;
  const stateFips = ABBR_TO_FIPS[abbr] ?? "";
  const unicameral = UNICAMERAL_STATES.has(abbr);

  // ── Federal and statewide races ──
  const senateSeat1Race = senateData.find((r) => r.id === abbr);
  const senateSeat1NoEl = !senateSeat1Race ? senateNoElection.find((e) => e.abbr === abbr) : null;
  const senateSeat2Race = senateData.find((r) => r.id === `${abbr}-2`);
  const senateSeat2Holdover = !senateSeat2Race ? senateHoldovers.find((e) => e.abbr === abbr) : null;
  const governorRace = governorData.find((r) => r.id === abbr);
  const governorNoEl = !governorRace ? governorNoElection.find((e) => e.abbr === abbr) : null;

  const houseRaces = houseData.filter((r) => r.state === state.name).map(forecastRace);
  const projectedGovernor = governorRace ? forecastRace(governorRace) : null;
  const projectedSenate1 = senateSeat1Race ? forecastRace(senateSeat1Race) : null;
  const projectedSenate2 = senateSeat2Race ? forecastRace(senateSeat2Race) : null;

  const governor: StatePageData["governor"] = projectedGovernor
    ? toBallotRace(projectedGovernor, "Governor", `/governor/${projectedGovernor.id.toLowerCase()}`, "governor")
    : governorNoEl
      ? { kind: "holdover", label: "Governor", href: `/governor/${governorNoEl.abbr.toLowerCase()}`, name: governorNoEl.incumbent, party: governorNoEl.party as "D" | "R" | "I", nextElection: governorNoEl.nextElection, photo: candidatePhoto(governorNoEl.incumbent, abbr) }
      : null;
  const senate: StatePageData["senate"] = [];
  if (projectedSenate1) senate.push(toBallotRace(projectedSenate1, "Senate (Seat 1)", `/senate/${projectedSenate1.id.toLowerCase()}`, "senate"));
  else if (senateSeat1NoEl) senate.push({ kind: "holdover", label: "Senate (Seat 1)", href: `/senate/${senateSeat1NoEl.abbr.toLowerCase()}`, name: senateSeat1NoEl.incumbent, party: ownParty(senateSeat1NoEl), nextElection: senateSeat1NoEl.nextElection, photo: candidatePhoto(senateSeat1NoEl.incumbent, abbr) });
  if (projectedSenate2) senate.push(toBallotRace(projectedSenate2, "Senate (Seat 2)", `/senate/${projectedSenate2.id.toLowerCase().replace(/-2$/, "2")}`, "senate"));
  else if (senateSeat2Holdover) senate.push({ kind: "holdover", label: "Senate (Seat 2)", href: `/senate/${senateSeat2Holdover.abbr.toLowerCase()}2`, name: senateSeat2Holdover.incumbent, party: ownParty(senateSeat2Holdover), nextElection: senateSeat2Holdover.nextElection, photo: candidatePhoto(senateSeat2Holdover.incumbent, abbr) });

  const houseRows: HouseRow[] = houseRaces.map((race) => {
    const distNum = race.name.split("-")[1];
    const open = !!race.candidates && !race.candidates.dem.incumbent && !race.candidates.rep.incumbent;
    return {
      id: race.id,
      name: race.name,
      label: distNum === "AL" ? "At-Large" : `District ${distNum}`,
      href: `/house/${race.name.toLowerCase()}`,
      margin: race.margin,
      rating: race.rating,
      openHolder: open ? (race.seatHolder ?? "open seat") : null,
      geoid: `${stateFips}${distNum === "AL" ? "00" : distNum.padStart(2, "0")}`,
      ...ballotCandidates(race),
      result: raceOutcome("house", race),
    };
  });

  // ── Composition history ──
  const delegation = houseDelegationHistory[state.name] ?? [];
  const legEntries = stateLegData[state.name] ?? [];
  const hasData = (e: StateLegEntry) => e.demSeats != null || e.repSeats != null || e.demPct != null || e.repPct != null;
  const stateHouseEntries = legEntries.filter((e) => e.type === "House" && hasData(e));
  const stateSenateEntries = legEntries.filter((e) => e.type === "Senate" && hasData(e));

  // ── Hero ──
  const del2024 = delegation.find((e) => e.year === 2024);
  const houseDem = del2024 ? del2024.demSeats : houseRaces.filter((r) => raceParty(r) === "D").length;
  const houseRep = del2024 ? del2024.repSeats : houseRaces.filter((r) => raceParty(r) === "R").length;
  const [sen1, sen2] = senateCurrent[abbr] ?? ["R", "R"];
  const senParties = [sen1, sen2];
  const govParty: "D" | "R" | "I" | null = projectedGovernor ? raceParty(projectedGovernor) : (governorNoEl?.party as "D" | "R" | "I" | undefined) ?? null;
  const govName = projectedGovernor?.seatHolder ?? governorNoEl?.incumbent ?? null;
  // Seats today (third parties and vacancies as they stand), else the last election's count.
  const stateHouseSeats = currentChamberSeats(abbr, unicameral ? "senate" : "house") ?? latestChamberSeats(stateHouseEntries, "House");
  const stateSenateSeats = unicameral ? null : currentChamberSeats(abbr, "senate") ?? latestChamberSeats(stateSenateEntries, "Senate");
  const houseInfo = stateLegMapInfo[abbr]?.house;
  const senateInfo = stateLegMapInfo[abbr]?.senate;

  const bodies: HeroBody[] = [
    { key: "us-house", label: "U.S. House", total: houseDem + houseRep || null, dem: houseDem, rep: houseRep, oth: 0, notch: houseDem + houseRep > 1 },
    { key: "us-senate", label: "U.S. Senate", total: 2, dem: senParties.filter((p) => p === "D").length, rep: senParties.filter((p) => p === "R").length, oth: senParties.filter((p) => p === "I").length, notch: false },
    { key: "governor", label: "Governor", total: 1, dem: govParty === "D" ? 1 : 0, rep: govParty === "R" ? 1 : 0, oth: govParty === "I" ? 1 : 0, word: govParty ?? "—", holder: govName ?? undefined, notch: false },
  ];
  if (stateHouseSeats) {
    bodies.push({ key: "state-house", label: unicameral ? "Legislature" : "State House", total: houseInfo?.totalSeats ?? stateHouseSeats.total, dem: stateHouseSeats.dem, rep: stateHouseSeats.rep, oth: stateHouseSeats.oth, notch: true });
  }
  if (stateSenateSeats) {
    bodies.push({ key: "state-senate", label: "State Senate", total: senateInfo?.totalSeats ?? stateSenateSeats.total, dem: stateSenateSeats.dem, rep: stateSenateSeats.rep, oth: stateSenateSeats.oth, notch: true });
  }

  // ── Chambers ──
  const chambers = (unicameral ? (["senate"] as Chamber[]) : (["house", "senate"] as Chamber[]))
    .map((c) => chamberBlock(state, c, unicameral))
    .filter((b): b is ChamberBlock => b != null);

  // ── Ballot sentence: the federal and statewide races, as the page has always counted them ──
  const totalRaces = houseRaces.length + senate.filter((s) => s.kind === "race").length + (governor?.kind === "race" ? 1 : 0);
  const ballotSentence = `${totalRaces} race${totalRaces === 1 ? "" : "s"} on ballot in ${electionYear}`;

  // ── Statewide results ──
  const presKeys = abbr === "ME" ? ["ME", "ME-01", "ME-02"] : abbr === "NE" ? ["NE", "NE-01", "NE-02", "NE-03"] : [abbr];
  const presRows: (PresResult & { _ki: number })[] = presKeys
    .flatMap((k, ki) => (presPastResults[k] ?? []).map((r) => ({ ...r, _ki: ki })))
    .sort((a, b) => (b.year !== a.year ? b.year - a.year : a._ki - b._ki));
  const presRaceLabel = (a: string) => {
    if (a === abbr) return "Presidential";
    const m = a.match(/-(\d+)$/);
    return m ? `Pres. (CD-${m[1]})` : "Presidential";
  };
  const senatePast = [
    ...(senateSeat1Race?.pastResults ?? senateSeat1NoEl?.pastResults ?? []).map((r) => ({ ...r, seat: 1 as const })),
    ...(senateSeat2Race?.pastResults ?? senateSeat2Holdover?.pastResults ?? []).map((r) => ({ ...r, seat: 2 as const })),
  ].filter((r) => r.year >= 2012).sort((a, b) => b.year - a.year || a.seat - b.seat);
  const govPast = (governorRace?.pastResults ?? governorNoEl?.pastResults ?? []).filter((r) => r.year >= 2012);
  const govPageId = governorRace ? governorRace.id.toLowerCase() : governorNoEl?.abbr.toLowerCase();

  // ── Counties ──
  const countyTpl = countyTplForState(abbr);
  const countyFips = Object.keys(countyPresidentialData).filter((f) => countyPresidentialData[f].state === abbr);
  const layers: CountyLayer[] = [];
  const presYears = ([2024, 2020, 2016, 2012] as const).filter((y) => countyFips.some((f) => countyPresidentialData[f].years[y]));
  for (const y of presYears) {
    const row = presRows.find((r) => r.year === y && r.stateAbbr === abbr);
    layers.push({
      key: `president-${y}`, label: `${y} Pres.`,
      entries: countyFips.flatMap((f) => { const r = countyPresidentialData[f].years[y]; return r ? [{ fips: f, name: countyPresidentialData[f].countyName, result: { demVotes: r.demVotes, repVotes: r.repVotes, totalVotes: r.totalVotes, demPct: r.demPct, repPct: r.repPct, margin: r.margin } }] : []; }),
      demName: row?.demCandidate ?? "Democrat", repName: row?.repCandidate ?? "Republican", demParty: "D", repParty: "R",
    });
  }
  // Each county's 2024 presidential ballots, for the TPL map's panel.
  const countyVotes: Record<string, number | null> = Object.fromEntries(countyFips.map((f) => [f, countyPresidentialData[f].years[2024]?.totalVotes ?? null]));

  const layerKeyFor = (group: "president" | "senate" | "governor", year: number) => layers.some((l) => l.key === `${group}-${year}`) ? `${group}-${year}` : null;

  const statewide: StatePageData["results"]["statewide"] = [
    ...presRows.map((res, i) => ({
      key: `pres-${res.year}-${res.stateAbbr}-${i}`,
      group: "president" as const,
      year: res.year,
      label: presRaceLabel(res.stateAbbr),
      href: res.stateAbbr === abbr ? pastElectionHref("president", abbr.toLowerCase(), res.year) : undefined,
      demPct: res.demPct, repPct: res.repPct, demVotes: res.demVotes, repVotes: res.repVotes,
      demCandidate: res.demCandidate, repCandidate: res.repCandidate, demIncumbent: res.demIncumbent, repIncumbent: res.repIncumbent,
      countyLayer: res.stateAbbr === abbr ? layerKeyFor("president", res.year) : null,
    })),
    ...senatePast.map((res, idx) => ({
      key: `senate-${res.year}-${res.seat}-${res.electionType ?? "regular"}-${idx}`,
      group: "senate" as const,
      year: res.year,
      label: isSpecialElection(res.electionType) ? "Senate Special" : "Senate",
      href: pastElectionHref("senate", (res.seat === 2 ? `${abbr}2` : abbr).toLowerCase(), res.year) ?? `/senate/${(res.seat === 2 ? `${abbr}2` : abbr).toLowerCase()}`,
      demPct: res.demPct, repPct: res.repPct, demVotes: res.demVotes, repVotes: res.repVotes,
      demCandidate: res.demCandidate, repCandidate: res.repCandidate, demShown: res.demShown, repShown: res.repShown, demIncumbent: res.demIncumbent, repIncumbent: res.repIncumbent,
      runnerUp: isSpecialElection(res.electionType) ? undefined : outsideRunnerUpOf("senate", abbr, res),
      countyLayer: isSpecialElection(res.electionType) ? null : layerKeyFor("senate", res.year),
    })),
    ...(govPageId ? govPast.map((res) => ({
      key: `gov-${res.year}`,
      group: "governor" as const,
      year: res.year,
      label: "Governor",
      href: pastElectionHref("governor", govPageId, res.year) ?? `/governor/${govPageId}`,
      demPct: res.demPct, repPct: res.repPct, demVotes: res.demVotes, repVotes: res.repVotes,
      demCandidate: res.demCandidate, repCandidate: res.repCandidate, demShown: res.demShown, repShown: res.repShown, demIncumbent: res.demIncumbent, repIncumbent: res.repIncumbent,
      countyLayer: layerKeyFor("governor", res.year),
    })) : []),
  ];

  const chart: ChartResult[] = [
    ...delegation.filter((r) => r.year >= 2012).map((r) => ({ year: r.year, race: "House", demPct: r.demPct, repPct: r.repPct })),
    ...presRows.map((r) => ({ year: r.year, race: "President", demPct: r.demPct, repPct: r.repPct, label: r.stateAbbr === abbr ? String(r.year) : `${r.year} ${presRaceLabel(r.stateAbbr).replace("Pres. ", "")}` })),
    ...senatePast.map((r) => ({ year: r.year, race: isSpecialElection(r.electionType) ? "Senate Special" : "Senate", demPct: r.demPct, repPct: r.repPct, label: `${r.year}${r.seat === 2 ? " S2" : ""}` })),
    ...govPast.map((r) => ({ year: r.year, race: "Governor", demPct: r.demPct, repPct: r.repPct })),
    ...stateHouseEntries.filter((e) => e.demPct != null && e.repPct != null).map((e) => ({ year: e.year, race: "State House", demPct: e.demPct!, repPct: e.repPct! })),
    ...stateSenateEntries.filter((e) => e.demPct != null && e.repPct != null).map((e) => ({ year: e.year, race: "State Senate", demPct: e.demPct!, repPct: e.repPct! })),
  ];

  // ── Map vintage ──
  const cdRedraws = [...new Set(
    Object.entries(houseDistrictInfo)
      .filter(([geoid]) => stateFips && geoid.startsWith(stateFips))
      .flatMap(([, entries]) => entries.map((e) => e.year))
      .filter((y) => y >= 2016),
  )].sort((a, b) => b - a);
  const vintage: VintageItem[] = [];
  if (houseRaces.length > 0) {
    // The first election on today's lines; cdRedraws are election years, newest first.
    vintage.push({
      label: "Congressional map",
      value: houseRaces.length === 1 ? "at-large" : cdRedraws.length ? String(cdRedraws[0]) : "before 2016",
      sub: houseRaces.length === 1 ? undefined : "first used",
    });
  }
  for (const c of chambers) {
    const info = c.map.mapInfo;
    const era = c.map.eras.at(-1);
    const firstUsed = era?.electionYears[0] ?? info?.firstCycle ?? era?.firstYear;
    vintage.push({ label: `${c.label} map`, value: firstUsed != null ? String(firstUsed) : "—", sub: firstUsed != null ? "first used" : undefined });
  }
  vintage.push({ label: "Next redistricting", value: "after the 2030 census", sub: "unless a court orders otherwise" });

  const newMapYears: StatePageData["results"]["newMapYears"] = { federal: cdRedraws };
  const majority: StatePageData["results"]["majority"] = {};
  const seatsUpByYear: StatePageData["results"]["seatsUpByYear"] = {};
  const upcoming: StatePageData["results"]["upcoming"] = {};
  for (const c of chambers) {
    const info = c.map.mapInfo;
    majority[c.chamber] = { totalSeats: info?.totalSeats ?? c.totalSeats ?? undefined, supermajoritySeats: info?.supermajoritySeats };
    const cal = stateLegCalendar[abbr]?.[c.chamber];
    if (cal) seatsUpByYear[c.chamber] = Object.fromEntries(Object.entries(cal.seatsUp).map(([y, n]) => [Number(y), n]));
    newMapYears[c.chamber] = c.map.eras.filter((e) => e.firstYear >= 2016).map((e) => e.electionYears[0]).filter((y): y is number => y != null);
    upcoming[c.chamber] = c.upcoming;
  }

  const model = calculateStateModel(abbr, state.name);
  const tpl = model.tpl;

  // ── Redistricting history: every House redraw, by year, with each district's own account ──
  const nameOf = new Map(houseData.filter((r) => r.state === state.name).map((r) => [r.id, r.name]));
  const byYear = new Map<number, RedistrictingYear["districts"]>();
  const redrawMargins = redrawPresMargins as Record<string, Record<string, { pres: number; old: number | null; new: number }>>;
  const presYearOf = new Map<number, number>();
  for (const [geoid, entries] of Object.entries(houseDistrictInfo)) {
    if (!stateFips || !geoid.startsWith(stateFips)) continue;
    const num = geoid.slice(2);
    const name = nameOf.get(geoid) ?? `${abbr}-${num}`;
    for (const e of entries) {
      if (e.year < 2016) continue;
      const list = byYear.get(e.year) ?? [];
      const m = redrawMargins[geoid]?.[String(e.year)];
      if (m) presYearOf.set(e.year, m.pres);
      list.push({ id: geoid, name, href: nameOf.has(geoid) ? `/house/${name.toLowerCase()}` : "", description: e.description, marginOld: m?.old ?? null, marginNew: m?.new ?? null });
      byYear.set(e.year, list);
    }
  }
  // Districts the redraw did away with (CA-53, IL-18…): an entry in the year they disappeared,
  // linking to their last election.
  for (const d of retiredHouseDistricts(abbr)) {
    if (d.goneFrom < 2016) continue;
    const winner = d.lastWinner && d.lastWinnerParty && d.lastMargin != null
      ? ` ${d.lastWinner} (${d.lastWinnerParty}) won its last race, in ${d.lastYear}, by ${d.lastMargin.toFixed(1)} points.`
      : ` It was last on the ballot in ${d.lastYear}.`;
    const why = d.lostSeat
      ? `Eliminated: ${state.name} lost a House seat after the ${d.goneFrom - 2} census, so the ${d.goneFrom} map has no ${d.name}.`
      : `Eliminated in the ${d.goneFrom} redraw.`;
    const list = byYear.get(d.goneFrom) ?? [];
    list.push({ id: d.geoid, name: d.name, href: d.lastHref ?? "", description: why + winner, marginOld: null, marginNew: null, eliminated: true });
    byYear.set(d.goneFrom, list);
  }
  const calendarYears = Object.keys(redistrictingByState[abbr] ?? {}).map(Number).filter((y) => y >= 2016);
  const redistricting: RedistrictingYear[] = [...new Set([...byYear.keys(), ...calendarYears])]
    .sort((a, b) => b - a)
    .map((year) => ({
      year,
      events: redistrictingByState[abbr]?.[year] ?? [],
      presYear: presYearOf.get(year) ?? null,
      districts: (byYear.get(year) ?? []).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })),
    }));
  const housePast = Object.fromEntries(Object.entries(housePastResults).filter(([geoid]) => stateFips && geoid.startsWith(stateFips)));

  return {
    state,
    stateFips,
    tpl: Number.isFinite(tpl) ? tpl : null,
    ballotSentence,
    bodies,
    governor,
    otherOffices: otherStatewideOffices(abbr),
    senate,
    house: {
      rows: houseRows,
      demProj: houseRaces.filter((r) => r.margin <= 0).length,
      repProj: houseRaces.filter((r) => r.margin > 0).length,
      demWon: houseRows.filter((r) => r.result?.party === "D").length,
      repWon: houseRows.filter((r) => r.result?.party === "R").length,
      open: houseRows.filter((r) => r.openHolder).length,
    },
    chambers,
    houseRaces,
    houseMap: Object.fromEntries(houseRaces.map((race) => {
      const tpl = calculateDistrictTpl(race.id);
      return [race.id, { tpl: Number.isFinite(tpl) ? tpl : null, result: houseMapResult(race.id) }];
    })),
    housePastResults: housePast,
    housePastHrefs: stateFips ? housePastElectionHrefs(stateFips) : {},
    results: {
      statewide,
      federal: delegation,
      stateHouse: stateHouseEntries,
      stateSenate: stateSenateEntries,
      isUnicameral: unicameral,
      majority,
      seatsUpByYear,
      newMapYears,
      upcoming,
      chart,
      vintage,
      byYear: stateResultsByYear({
        abbr,
        statewide,
        stateHouse: stateHouseEntries,
        stateSenate: stateSenateEntries,
        blended: Object.fromEntries(model.yearAggregations.filter((a) => a.racesPresent.length > 0).map((a) => [a.year, a.WRS + (getTplFit().E[a.year] ?? 0)])),
      }),
    },
    counties: { tpl: countyTpl, layers, votes: countyVotes },
    // E(year) attached, as lib/modelSlices.ts does for the TPL pages: the trend plots WRS + env.
    tplTrend: model.yearAggregations.map((a) => ({ ...a, env: getTplFit().E[a.year] ?? 0 })),
    tplOverTime: tplOverTime(model, getTplFit().lean[state.abbr]),
    leanTrend: stateLeanTrend(state.abbr),
    redistricting,
  };
}

