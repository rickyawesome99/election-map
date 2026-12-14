import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { houseData } from "@/data/forecastData";
import { laHouseNovemberPartyVote } from "@/data/laHouseNovemberPartyVote";
import { genericBallotPolls } from "@/data/genericBallotPolls";
import { nationalEnvironmentHistory } from "@/data/nationalEnvironmentHistory";
import { presByBoundaryVintage, boundaryVintageForHouseYear, PRES_YEARS_FOR_VINTAGE } from "@/data/presByBoundaryVintage";
import { statesData } from "@/data/statesData";
import { FORECAST_CONSTANTS as F } from "@/data/tplModelData";
import { impliedGenericBallot, projectRaceResults } from "@/lib/countyProjection";
import { splitCsvLine } from "@/lib/racePollsHistory";
import { calculateStateTpl, effectiveEnvironment, envScaleFor, getEnvironmentModel, getNationalEnvironment, getTplFit } from "@/lib/tplCompute";

// /analysis/generic-ballot: how the generic-ballot poll average relates to the House popular
// vote, on three bases, nationally and by state, 2016–2024 — and the same chain run forward
// for 2026 from the live forecast.
//
// The generic ballot asks every voter which party's House candidate they prefer, so it
// measures an "every seat contested" House vote. The actual count is not that:
//   raw        every vote in every seat, as the official total is reported. An unopposed
//              seat contributes its whole vote to one party.
//   contested  only seats where a Democrat faced a Republican. Drops unopposed seats and
//              same-party finals (California / Washington top-two), and seats where the missing
//              party's column holds an independent or minor-party stand-in or a write-in.
//              Louisiana 2016–2024 is counted on its November all-party primary: every
//              Democratic candidate's votes against every Republican candidate's, per district
//              (data/laHouseNovemberPartyVote.ts), on all three bases. A seat that went to a
//              December runoff has no row there and is counted on the runoff (2026-12-13).
//   imputed    the contested seats plus each dropped seat filled with the vote a D-vs-R
//              contest there would have produced: the district's presidential margin (on the
//              lines the race was run on) plus that year's average gap between the contested
//              seats' House margins and their presidential margins, at the median total vote
//              of the state's contested seats.
// All margins here are SHARE OF THE TOTAL VOTE, (R − D) ÷ total, R-positive — the basis the
// presidential margins in data/presByBoundaryVintage.ts and the official House popular vote are
// on, so the seat gap compares like with like (until 2026-11-20 the House side was two-party and
// the national result was rescaled to total afterwards).

export type HouseVoteBasis = "raw" | "contested" | "imputed";
export type SeatKind = "contested" | "unopposed-D" | "unopposed-R" | "same-party-D" | "same-party-R";

export type DroppedSeat = { code: string; kind: Exclude<SeatKind, "contested">; votes: number };

export type StateHouseVote = {
  abbr: string;
  state: string;
  seats: number;
  contestedSeats: number;
  raw: number;
  /** null when no seat in the state had a D-vs-R contest. */
  contested: number | null;
  imputed: number;
  dropped: DroppedSeat[];
};

export type YearHouseVote = {
  year: number;
  gbMidSept: number | null;
  gbFinal: number | null;
  raw: number;
  contested: number;
  imputed: number;
  seats: number;
  kinds: Record<Exclude<SeatKind, "contested">, number>;
  /** vote-weighted mean of (House margin − presidential margin) on contested seats: the imputation offset */
  offset: number;
  imputedSeats: number;
  states: StateHouseVote[];
};

export type StateProjected2026 = {
  abbr: string;
  state: string;
  seats: number;
  contestedSeats: number;
  /** Projected two-party House vote, all seats (an unopposed seat counts for its party in full). */
  raw: number;
  contested: number | null;
  beta: number;
  /** State TPL lean plus the House environment term: the structural baseline before incumbency, money, candidates and polls. */
  leanPlusEnv: number;
  dropped: DroppedSeat[];
};

export type GenericBallotPopularVote = {
  years: YearHouseVote[];
  /** Mean and sd of (House vote − final generic ballot) on each basis, over the years on file. */
  miss: Record<HouseVoteBasis, { mean: number; sd: number; values: { year: number; miss: number }[] }>;
  now: {
    gb: number;
    gbThrough: string | null;
    meanMissRaw: number;
    shrink: number;
    pvHat: number;
    c: number;
    s: number;
    pv0: number;
    eHat: number;
    houseScale: number;
    /** The environment points a β* = 1 House race receives. */
    housePts: number;
    sigmaEHouse: number;
    /** What the race projections sum to. */
    sumAll: number;
    sumContested: number;
    contestedSeats: number;
    unopposedD: number;
    unopposedR: number;
    /** The historical translation of today's generic ballot: GB − mean miss, ± 1.28 sd (an 80% band), per basis. */
    translation: Record<HouseVoteBasis, { mid: number; lo: number; hi: number }>;
    states: StateProjected2026[];
  };
};

type Row = { id: string; code: string; abbr: string; year: number; demName: string; repName: string; dem: number; rep: number; total: number };

function readRows(): Row[] {
  const text = readFileSync(join(process.cwd(), "data-entry", "house_past_results.csv"), "utf8");
  const lines = text.split("\n").slice(1).filter((l) => l.trim());
  const laNovember = new Map(laHouseNovemberPartyVote.map((v) => [`${v.district}:${v.year}`, v]));
  return lines.map((l) => {
    const c = splitCsvLine(l);
    const row = { id: c[0], code: c[1], abbr: c[2], year: Number(c[4]), demName: c[5] ?? "", repName: c[6] ?? "", dem: Number(c[11]) || 0, rep: Number(c[12]) || 0, total: Number(c[14]) || 0 };
    // Louisiana's November election was an all-party primary through 2024, and the results file
    // keeps one candidate per party (or the December runoff). Count the party split of the
    // November electorate instead; a party with no candidate leaves its side empty (unopposed).
    const la = laNovember.get(`${row.code}:${row.year}`);
    if (la) return { ...row, demName: la.dem > 0 ? "November Democratic candidates" : "", repName: la.rep > 0 ? "November Republican candidates" : "", dem: la.dem, rep: la.rep, total: la.total };
    return row;
  });
}

// Same-party finals are recorded with the second finalist's party in parentheses in the
// other column ("David Kim (D)"); an unopposed seat has an empty name on the missing side.
// A few states (Florida) do not print an unopposed seat's votes at all, so names decide first.
// A stand-in for a missing major party is tagged with its own party ("Erica Clawson (I)"): the
// seat had no D-vs-R contest, so it is unopposed for the party that did run (until 2026-11-24
// these were counted as contested, with the stand-in's votes credited to the missing party).
// So is a seat whose opponent is write-in scale, by the rule data/raceEligibility.ts uses for TPL:
// under 5% of the vote while the other side clears 90%, or under 2% outright.
export function seatKind(r: { demName: string; repName: string; dem: number; rep: number; total?: number }): SeatKind {
  if (/\(D\)\s*$/.test(r.repName)) return "same-party-D";
  if (/\(R\)\s*$/.test(r.demName)) return "same-party-R";
  if (/\([A-Z]+\)\s*$/.test(r.repName)) return "unopposed-D";
  if (/\([A-Z]+\)\s*$/.test(r.demName)) return "unopposed-R";
  if (!r.repName.trim()) return "unopposed-D";
  if (!r.demName.trim()) return "unopposed-R";
  const t = Math.max(r.total ?? 0, r.dem + r.rep);
  if (t > 0) {
    const d = (r.dem / t) * 100, g = (r.rep / t) * 100;
    const writeInScale = (own: number, other: number) => own < 5 && (other >= 90 || own < 2);
    if (r.dem > 0 && r.rep > 0 && writeInScale(g, d)) return "unopposed-D";
    if (r.dem > 0 && r.rep > 0 && writeInScale(d, g)) return "unopposed-R";
  }
  if (r.dem === 0 && r.rep > 0) return "unopposed-R";
  if (r.rep === 0 && r.dem > 0) return "unopposed-D";
  return "contested";
}

const twoParty = (d: number, r: number) => (r + d > 0 ? ((r - d) / (r + d)) * 100 : 0);
/** (R − D) as a percent of the seat's total vote. */
const ofTotal = (d: number, r: number, t: number) => (t > 0 ? ((r - d) / t) * 100 : 0);
/** A seat's total vote, never below its two major candidates' (two 2016–24 rows record less). */
const seatTotal = (r: Row) => Math.max(r.total, r.dem + r.rep);
const r1 = (v: number) => Math.round(v * 10) / 10;
const median = (a: number[]) => { const s = [...a].sort((p, q) => p - q); return s.length ? s[Math.floor(s.length / 2)] : 0; };

// 2012 and 2014 ran on one map, which the vintage table does not carry yet: the 2012 presidential
// vote on those lines (The Downballot, data-entry/pres_by_cd_downballot/) stands in for both years.
let early2012: Map<string, number> | null = null;
function presMargin2012Lines(code: string): number | null {
  if (!early2012) {
    early2012 = new Map();
    const text = readFileSync(join(process.cwd(), "data-entry", "pres_by_cd_downballot", "pres_by_cd_2012_lines.csv"), "utf8");
    for (const l of text.split("\n").slice(1)) {
      const c = l.trim().split(",");
      if (c.length >= 6 && c[2] === "2012") early2012.set(c[1], Number(c[4]) - Number(c[3]));
    }
  }
  return early2012.get(code.replace(/-AL$/, "-01")) ?? null;
}

function presMarginOnLines(r: Row): number | null {
  if (r.year === 2012 || r.year === 2014) return presMargin2012Lines(r.code);
  const v = boundaryVintageForHouseYear(r.year);
  if (!v) return null;
  const ms = PRES_YEARS_FOR_VINTAGE[v].map((py) => presByBoundaryVintage[v][py]?.[r.id]?.margin).filter((m): m is number => m != null);
  return ms.length ? ms.reduce((a, b) => a + b, 0) / ms.length : null;
}

function yearVote(rows: Row[], year: number): YearHouseVote {
  const yr = rows.filter((r) => r.year === year);
  const kinds = new Map(yr.map((r) => [r, seatKind(r)] as const));
  // imputation offset: contested seats' House margin minus presidential margin, both as share of
  // the total vote, weighted by the seat's total vote
  let num = 0, den = 0;
  for (const r of yr) {
    if (kinds.get(r) !== "contested") continue;
    const pm = presMarginOnLines(r);
    if (pm == null) continue;
    const t = seatTotal(r);
    num += (ofTotal(r.dem, r.rep, t) - pm) * t; den += t;
  }
  const offset = den > 0 ? num / den : 0;
  const medianTurnout = new Map<string, number>();
  for (const s of statesData) medianTurnout.set(s.abbr, median(yr.filter((r) => r.abbr === s.abbr && kinds.get(r) === "contested").map(seatTotal)));
  const stateName = new Map(statesData.map((s) => [s.abbr, s.name]));
  const kindCount: YearHouseVote["kinds"] = { "unopposed-D": 0, "unopposed-R": 0, "same-party-D": 0, "same-party-R": 0 };
  let ND = 0, NR = 0, NT = 0, CD = 0, CR = 0, CT = 0, ID = 0, IR = 0, IT = 0, imputedSeats = 0;
  const states: StateHouseVote[] = [];
  for (const s of statesData) {
    const sr = yr.filter((r) => r.abbr === s.abbr);
    if (!sr.length) continue;
    let d = 0, rr = 0, t = 0, cd = 0, cr = 0, ct = 0, id = 0, ir = 0, it = 0, nc = 0;
    const dropped: DroppedSeat[] = [];
    for (const r of sr) {
      const k = kinds.get(r)!;
      // "Every vote": credit each column's votes to the party actually on it. A same-party final's
      // second finalist sits in the other column tagged "(D)"/"(R)"; a stand-in for a missing major
      // party is tagged "(I)" (or by party initial) and counts for neither.
      const repTag = /\(([A-Z])\)\s*$/.exec(r.repName)?.[1], demTag = /\(([A-Z])\)\s*$/.exec(r.demName)?.[1];
      if (demTag == null) d += r.dem; else if (demTag === "R") rr += r.dem;
      if (repTag == null) rr += r.rep; else if (repTag === "D") d += r.rep;
      const st = seatTotal(r);
      t += st;
      if (k === "contested") { nc++; cd += r.dem; cr += r.rep; ct += st; id += r.dem; ir += r.rep; it += st; continue; }
      kindCount[k] += 1;
      dropped.push({ code: r.code, kind: k, votes: r.dem + r.rep });
      const pm = presMarginOnLines(r);
      if (pm == null) { id += r.dem; ir += r.rep; it += st; continue; } // no presidential result on these lines: keep the recorded vote
      imputedSeats++;
      // A filled seat casts its state's median contested total; its D−R gap is m% of that. The
      // third-party share rides inside the total, so R and D are split around it, not around v.
      const m = Math.max(-95, Math.min(95, pm + offset));
      const v = medianTurnout.get(s.abbr) || st || 250000;
      id -= (v * m) / 200; ir += (v * m) / 200; it += v;
    }
    ND += d; NR += rr; NT += t; CD += cd; CR += cr; CT += ct; ID += id; IR += ir; IT += it;
    states.push({ abbr: s.abbr, state: stateName.get(s.abbr) ?? s.abbr, seats: sr.length, contestedSeats: nc, raw: r1(ofTotal(d, rr, t)), contested: nc ? r1(ofTotal(cd, cr, ct)) : null, imputed: r1(ofTotal(id, ir, it)), dropped });
  }
  const h = nationalEnvironmentHistory.find((e) => e.year === year);
  return { year, gbMidSept: h?.gbMidSept ?? null, gbFinal: h?.gbFinal ?? null, raw: r1(ofTotal(ND, NR, NT)), contested: r1(ofTotal(CD, CR, CT)), imputed: r1(ofTotal(ID, IR, IT)), seats: yr.length, kinds: kindCount, offset: r1(offset), imputedSeats, states };
}

function projected2026(): StateProjected2026[] {
  const fit = getTplFit();
  const out: StateProjected2026[] = [];
  for (const s of statesData) {
    const races = houseData.filter((h) => h.state === s.name);
    let d = 0, r = 0, cd = 0, cr = 0, nc = 0, n = 0;
    const dropped: DroppedSeat[] = [];
    for (const h of races) {
      const p = projectRaceResults("house", h.id);
      if (!p) continue;
      n++; d += p.demVotes; r += p.repVotes;
      if (p.contest === "contested") { nc++; cd += p.demVotes; cr += p.repVotes; }
      else dropped.push({ code: h.name, kind: p.contest === "uncontested-D" ? "unopposed-D" : p.contest === "uncontested-R" ? "unopposed-R" : p.contest === "same-party-D" ? "same-party-D" : "same-party-R", votes: p.demVotes + p.repVotes });
    }
    if (!n) continue;
    out.push({ abbr: s.abbr, state: s.name, seats: n, contestedSeats: nc, raw: r1(twoParty(d, r)), contested: nc ? r1(twoParty(cd, cr)) : null, beta: fit.beta[s.abbr]?.shrunk ?? 1, leanPlusEnv: r1(calculateStateTpl(s.abbr, s.name) + effectiveEnvironment(s.abbr, "H")), dropped });
  }
  return out;
}

/** One past year's House vote on the three bases, nationally and by state (the 2026 Results page's
 *  2024 baseline), without the forecast's projections that genericBallotPopularVote() also builds. */
export function houseVoteForYear(year: number): YearHouseVote {
  return yearVote(readRows(), year);
}

let cache: GenericBallotPopularVote | null = null;
export function genericBallotPopularVote(): GenericBallotPopularVote {
  if (cache) return cache;
  const rows = readRows();
  const years = [2016, 2018, 2020, 2022, 2024].map((y) => yearVote(rows, y));
  const missOn = (basis: HouseVoteBasis) => {
    const values = years.filter((y) => y.gbFinal != null).map((y) => ({ year: y.year, miss: r1(y[basis] - y.gbFinal!) }));
    const mean = values.reduce((a, v) => a + v.miss, 0) / values.length;
    const sd = Math.sqrt(values.reduce((a, v) => a + (v.miss - mean) ** 2, 0) / Math.max(1, values.length - 1));
    return { mean: r1(mean), sd: r1(sd), values };
  };
  const miss = { raw: missOn("raw"), contested: missOn("contested"), imputed: missOn("imputed") };
  const env = getNationalEnvironment(), m = getEnvironmentModel(), ib = impliedGenericBallot();
  const houseScale = envScaleFor("H");
  const states = projected2026();
  const translation = (basis: HouseVoteBasis) => ({ mid: r1(env.gb + miss[basis].mean), lo: r1(env.gb + miss[basis].mean - 1.2816 * miss[basis].sd), hi: r1(env.gb + miss[basis].mean + 1.2816 * miss[basis].sd) });
  let unopposedD = 0, unopposedR = 0;
  for (const s of states) for (const d of s.dropped) { if (d.kind === "unopposed-D" || d.kind === "same-party-D") unopposedD++; else unopposedR++; }
  cache = {
    years,
    miss,
    now: {
      gb: env.gb,
      gbThrough: genericBallotPolls.reduce<string | null>((a, p) => (a == null || p.endDate > a ? p.endDate : a), null),
      meanMissRaw: r1(m.meanMiss), shrink: F.ENV_MISS_SHRINK, pvHat: r1(env.pvHat), c: m.c, s: m.s, pv0: r1(m.pv0), eHat: r1(env.eHat),
      houseScale, housePts: r1(env.eHat * houseScale), sigmaEHouse: r1(env.sigmaEHouse),
      sumAll: ib.offices.find((o) => o.office === "house")?.twoPartyMargin ?? ib.house.all, sumContested: ib.house.contestedOnly, contestedSeats: ib.house.contestedRaces, unopposedD, unopposedR,
      translation: { raw: translation("raw"), contested: translation("contested"), imputed: translation("imputed") },
      states,
    },
  };
  return cache;
}
