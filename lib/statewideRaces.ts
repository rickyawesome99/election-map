import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { PastResult } from "@/data/forecastData";
import type { CountyYearResult } from "@/data/countySenateData";
import { statesData } from "@/data/statesData";
import { splitCsvLine } from "@/lib/racePollsHistory";

// "Statewide races": the tracked down-ballot statewide offices (attorney general, secretary of
// state, separately elected lieutenant governors, single-seat commission contests…), 2016–2026.
// Which offices are tracked is decided in data/statewideOffices.json (see lib/statewideOffices.ts);
// their results are built by scripts/statewide/build_results.py into data-entry/statewide/ and read
// here with fs, on the server only. lib/pastElections.ts turns each into a past-election page
// (/statewide/tx-attorney-general/2022); the state pages and the "on the ballot" tiles list them.

type Party = "D" | "R" | "I";

export type StatewideRace = {
  raceId: string;
  /** URL id of the seat: "tx-attorney-general", "tx-railroad-commission-seat-1". */
  seatId: string;
  stateAbbr: string;
  /** The office as the state names it: "Commissioner of the General Land Office". */
  office: string;
  officeSlug: string;
  /** Seat on a multi-member body ("Place 1", "Seat 2 (up 2018, 2024, 2030)"), else "". */
  seat: string;
  year: number;
  /** Date of the deciding round, ISO. */
  date: string;
  special: boolean;
  /** The site's dem/rep slots; *Party says who really sits there (an independent, a second Republican…). */
  result: PastResult;
  /** The party as published when it is not D or R: "L", "G", "Legal Marijuana Now". */
  demPartyLabel: string;
  repPartyLabel: string;
  source: string;
  /** ok: county rows reproduce the researched share within a point; check: 1–3 points off; no_county: shares only. */
  status: "ok" | "check" | "no_county";
  sourceDetail: string;
  note: string;
};

export type StatewideSeat = {
  seatId: string;
  stateAbbr: string;
  stateName: string;
  office: string;
  officeSlug: string;
  seat: string;
  /** Short name for cards and tiles, cut to fit a narrow card: "Atty. General", "Lt. Governor", "PSC Place 1". */
  label: string;
  /** Sort position among a state's statewide races (lieutenant governor first, commissions last). */
  order: number;
  races: StatewideRace[];
};

function readCsv(name: string): Record<string, string>[] {
  const text = readFileSync(join(process.cwd(), "data-entry", "statewide", name), "utf8");
  const lines = text.split(/\r?\n/).filter((l) => l.length > 0);
  const header = splitCsvLine(lines[0]);
  return lines.slice(1).map((l) => { const c = splitCsvLine(l); return Object.fromEntries(header.map((h, i) => [h, c[i] ?? ""])); });
}

// Card order: the offices most states share first, in the order a ballot usually lists them.
const ORDER: [RegExp, number, string | null][] = [
  [/lieutenant governor/i, 1, "Lt. Governor"],
  [/attorney general/i, 2, "Atty. General"],
  [/secretary of (the )?(state|commonwealth)/i, 3, "Sec. of State"],
  [/treasurer|chief financial officer/i, 4, null],
  [/auditor/i, 5, null],
  [/comptroller|controller/i, 6, null],
  [/superintendent/i, 7, "Schools Supt."],
  [/agricultur/i, 8, "Agriculture"],
  [/insurance/i, 9, "Insurance"],
  [/labor/i, 10, "Labor"],
  [/land/i, 11, "Lands"],
];
const SHORT: [RegExp, string][] = [
  [/treasurer/i, "Treasurer"],
  [/Chief Financial Officer/i, "CFO"],
  [/Auditor General/i, "Auditor General"],
  [/Auditor/i, "Auditor"],
  [/Comptroller/i, "Comptroller"],
  [/Controller/i, "Controller"],
  [/Public Service Commission/i, "PSC"],
  [/Public Utilities Commission/i, "Utilities Comm."],
  [/Corporation Commission/i, "Corp. Comm."],
  [/Railroad Commission/i, "Railroad Comm."],
  [/State Board of Education/i, "Board of Ed."],
  [/Regent/i, "CU Regent"],
  [/Mine Inspector/i, "Mine Inspector"],
  [/Tax Commissioner/i, "Tax Commissioner"],
  [/Clerk of the Supreme Court/i, "Court Clerk"],
];

function labelOf(office: string, seat: string): { label: string; order: number } {
  const hit = ORDER.find(([re]) => re.test(office));
  const short = hit?.[2] ?? SHORT.find(([re]) => re.test(office))?.[1] ?? office.replace(/\s*\(.*?\)/, "");
  // A rotating commission's seat number means little on a card (one seat is up at a time); a named
  // place or district does, since two can share a ballot.
  const seatShort = /^Seat \d/.test(seat) ? "" : seat.replace(/\s*\(.*\)$/, "").replace(/^District /, "D");
  return { label: seatShort ? `${short} ${seatShort}` : short, order: hit?.[1] ?? 20 };
}

const num = (v: string) => (v === "" ? undefined : Number(v));
const party = (v: string): Party | undefined => (v === "D" || v === "R" || v === "I" ? v : undefined);

type Loaded = { seats: Map<string, StatewideSeat>; counties: Map<string, Map<string, CountyYearResult>> };
let cache: Loaded | null = null;

function load(): Loaded {
  if (cache) return cache;
  const stateName = new Map(statesData.map((s) => [s.abbr, s.name]));
  const seats = new Map<string, StatewideSeat>();
  for (const r of readCsv("statewide_races.csv")) {
    let demPct = Number(r.dem_pct || 0), repPct = Number(r.rep_pct || 0);
    // One candidate and no vote held (the office was filled without an election): the winner reads as unopposed, not 0%.
    if (demPct === 0 && repPct === 0) { if (r.winner_slot === "dem") demPct = 100; else repPct = 100; }
    const special = r.special === "1";
    const result: PastResult = {
      year: Number(r.year), demPct, repPct, margin: parseFloat((repPct - demPct).toFixed(2)),
      demCandidate: r.dem_candidate || undefined, repCandidate: r.rep_candidate || undefined,
      demParty: r.dem_candidate && r.dem_party !== "D" ? party(r.dem_party) : undefined,
      repParty: r.rep_candidate && r.rep_party !== "R" ? party(r.rep_party) : undefined,
      demVotes: num(r.dem_votes), repVotes: num(r.rep_votes), totalVotes: num(r.total_votes),
      electionType: special ? "Special" : undefined,
    };
    const race: StatewideRace = {
      raceId: r.race_id, seatId: r.seat_id, stateAbbr: r.state, office: r.office, officeSlug: r.office_slug, seat: r.seat,
      year: Number(r.year), date: r.date, special, result,
      demPartyLabel: r.dem_party_label, repPartyLabel: r.rep_party_label,
      source: r.source, status: r.status as StatewideRace["status"], sourceDetail: r.source_detail, note: r.note,
    };
    let seat = seats.get(r.seat_id);
    if (!seat) {
      seat = { seatId: r.seat_id, stateAbbr: r.state, stateName: stateName.get(r.state) ?? r.state, office: r.office.replace(/\s*\(abolished.*?\)/, ""), officeSlug: r.office_slug, seat: r.seat, ...labelOf(r.office, r.seat), races: [] };
      seats.set(r.seat_id, seat);
    }
    seat.races.push(race);
  }
  // Incumbency is not in the research file: a candidate who won this seat's previous election on
  // file is the incumbent. An appointee, or anyone elected before 2016, is not marked.
  for (const seat of seats.values()) {
    seat.races.sort((a, b) => a.year - b.year);
    seat.races.forEach((race, i) => {
      const prev = seat.races[i - 1];
      if (!prev) return;
      const prevWinner = (prev.result.margin ?? 0) < 0 ? prev.result.demCandidate : prev.result.repCandidate;
      if (prevWinner && prevWinner === race.result.demCandidate) race.result.demIncumbent = true;
      if (prevWinner && prevWinner === race.result.repCandidate) race.result.repIncumbent = true;
    });
  }
  const counties = new Map<string, Map<string, CountyYearResult>>();
  for (const r of readCsv("statewide_county_results.csv")) {
    const total = Number(r.total_votes), dem = Number(r.dem_votes), rep = Number(r.rep_votes);
    if (!(total > 0)) continue;
    const demPct = parseFloat(((dem / total) * 100).toFixed(2)), repPct = parseFloat(((rep / total) * 100).toFixed(2));
    let m = counties.get(r.race_id);
    if (!m) { m = new Map(); counties.set(r.race_id, m); }
    m.set(r.county_fips, { demVotes: dem, repVotes: rep, othVotes: Number(r.oth_votes), totalVotes: total, demPct, repPct, margin: parseFloat((repPct - demPct).toFixed(2)) });
  }
  cache = { seats, counties };
  return cache;
}

export const statewideSeats = (): StatewideSeat[] => [...load().seats.values()];
export const statewideSeat = (seatId: string): StatewideSeat | undefined => load().seats.get(seatId.toLowerCase());

/** A seat's race in `year`. A seat never holds a regular and a special election in one year. */
export const statewideRace = (seatId: string, year: number): StatewideRace | undefined => statewideSeat(seatId)?.races.find((r) => r.year === year);

/** County results of one race, by FIPS; empty when no county source was found. */
export const statewideCounties = (raceId: string): Map<string, CountyYearResult> => load().counties.get(raceId) ?? new Map();

/** A state's statewide races in one year, in ballot order. */
export function statewideRacesIn(stateAbbr: string, year: number): { seat: StatewideSeat; race: StatewideRace }[] {
  return statewideSeats()
    .filter((s) => s.stateAbbr === stateAbbr)
    .flatMap((seat) => seat.races.filter((r) => r.year === year).map((race) => ({ seat, race })))
    .sort((a, b) => a.seat.order - b.seat.order || a.seat.label.localeCompare(b.seat.label, "en", { numeric: true }));
}

/** Every year a state held a tracked statewide race. */
export const statewideYears = (stateAbbr: string): number[] =>
  [...new Set(statewideSeats().filter((s) => s.stateAbbr === stateAbbr).flatMap((s) => s.races.map((r) => r.year)))].sort((a, b) => a - b);

export const statewideHref = (seatId: string, year: number) => `/statewide/${seatId}/${year}`;
