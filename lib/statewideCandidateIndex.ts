import "server-only";
import { statewideSeats, statewideHref, type StatewideSeat, type StatewideRace } from "@/lib/statewideRaces";
import { canonicalCandidateName, candidateSlug } from "@/lib/candidateSlug";

/**
 * Every person named in a tracked down-ballot statewide race (attorney general, secretary of state,
 * a separately elected lieutenant governor, a commission seat…: lib/statewideRaces.ts), 2012–2026.
 *
 * Identity, as for the state legislative pages: people are keyed within a state. Two spellings in
 * one state are one person when surname, first initial and party agree ("Tim Lamb" / "Timothy
 * Lamb"), and one name in one state is always one person; the most recent spelling names the page.
 * Five such spelling pairs are on file, and every other pair of names sharing a surname in a state
 * is two people.
 *
 * Most of these people have no page of their own: lib/candidatePageBuild.ts joins each to a
 * federal or state legislative page on name and state where one exists, and otherwise gives them a
 * page at /candidates/{name}-{st} (the state legislative slug form, served from the state's shard).
 */

export type StatewideParty = "D" | "R" | "I";

export type StatewideCandidateRace = {
  raceId: string;
  seatId: string;
  year: number;
  special: boolean;
  abbr: string;
  stateName: string;
  /** The office as the state names it: "Commissioner of the General Land Office". */
  office: string;
  /** "Place 1", "District 2", "" */
  seat: string;
  href: string;
  party: StatewideParty;
  /** The party as published when it is not D or R ("Libertarian"). */
  partyLabel?: string;
  votes: number | null;
  pct: number | null;
  incumbent: boolean;
  won: boolean;
  /** The race had one candidate on file. */
  unopposed: boolean;
  /** Filled without a vote (the state printed no count). */
  noCount: boolean;
  opponent: { name: string; party: StatewideParty; partyLabel?: string; votes: number | null; pct: number | null; incumbent: boolean; won: boolean; key: string } | null;
  /** Democratic share of the two-slot vote, 0–100. */
  demShare: number | null;
  /** R-positive, points of all votes. */
  margin: number | null;
};

export type StatewidePerson = {
  /** The identity the races are grouped under: `${abbr}|` + the first spelling met, normalised. */
  key: string;
  name: string;
  spellings: string[];
  abbr: string;
  stateName: string;
  /** The slug of a page of its own, used when no federal or legislative page takes the person in. */
  ownSlug: string;
  /** The most recent race's party. */
  party: StatewideParty;
  partyLabel?: string;
  /** "Attorney General · Ohio": the person won the seat's latest election on file. */
  position?: string;
  positionHref?: string;
  /** Newest first. */
  races: StatewideCandidateRace[];
};

const SUFFIX = /^(jr|sr|ii|iii|iv)$/;
const words = (name: string) =>
  name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z\s-]/g, "").split(/[\s-]+/).filter((w) => w && !SUFFIX.test(w));

const exactKey = (abbr: string, name: string) => `${abbr}|${words(canonicalCandidateName(name, abbr)).join(" ")}`;
const looseKey = (abbr: string, name: string, party: string) => {
  const w = words(canonicalCandidateName(name, abbr));
  return `${abbr}|${w[w.length - 1] ?? ""}|${(w[0] ?? "")[0] ?? ""}|${party}`;
};

const PARTY_NAME: Record<string, string> = { L: "Libertarian", G: "Green", C: "Constitution", I: "Independent" };
const labelOf = (label: string) => (label === "D" || label === "R" || !label ? undefined : PARTY_NAME[label] ?? label);

/** The title of whoever holds the office: "Public Service Commission" → "Public Service Commissioner". */
export function holderTitle(office: string): string {
  const o = office.replace(/\s*\(.*?\)/, "").trim();
  if (/Commission$/.test(o)) return `${o}er`;
  if (/^Regent of the University of Colorado/.test(office)) return "University of Colorado Regent";
  if (/^State Board of Education/.test(office)) return "State Board of Education member";
  return o;
}

let cache: { people: StatewidePerson[]; byKey: Map<string, StatewidePerson> } | null = null;

function build() {
  if (cache) return cache;
  type Slot = { seat: StatewideSeat; race: StatewideRace; side: "dem" | "rep"; name: string };
  const slots: Slot[] = [];
  for (const seat of statewideSeats()) for (const race of seat.races)
    for (const side of ["dem", "rep"] as const) {
      const name = side === "dem" ? race.result.demCandidate : race.result.repCandidate;
      if (name) slots.push({ seat, race, side, name });
    }

  const partyOf = (r: StatewideRace, side: "dem" | "rep"): StatewideParty => (side === "dem" ? r.result.demParty ?? "D" : r.result.repParty ?? "R");
  // One person per exact name in a state, whatever the party (Al Jaeger ran as a Republican, then as
  // an independent); a second spelling joins only with the same surname, first initial and party.
  const keys = new Map<string, string>();
  for (const { seat, race, side, name } of slots) {
    const ex = exactKey(seat.stateAbbr, name), lo = looseKey(seat.stateAbbr, name, partyOf(race, side));
    if (!keys.has(ex)) keys.set(ex, keys.get(lo) ?? ex);
    if (!keys.has(lo)) keys.set(lo, keys.get(ex)!);
  }
  const keyOf = (s: { seat: StatewideSeat; race: StatewideRace }, side: "dem" | "rep") =>
    keys.get(exactKey(s.seat.stateAbbr, side === "dem" ? s.race.result.demCandidate! : s.race.result.repCandidate!))!;

  const byKey = new Map<string, StatewidePerson>();
  for (const { seat, race, side, name } of slots.sort((a, b) => b.race.year - a.race.year || b.race.date.localeCompare(a.race.date))) {
    const key = keyOf({ seat, race }, side);
    const r = race.result;
    const other = side === "dem" ? "rep" : "dem";
    const oppName = other === "dem" ? r.demCandidate : r.repCandidate;
    const won = side === "dem" ? (r.margin ?? 0) < 0 : (r.margin ?? 0) > 0;
    const party = partyOf(race, side);
    const partyLabel = labelOf(side === "dem" ? race.demPartyLabel : race.repPartyLabel);
    const votesOf = (s: "dem" | "rep") => (s === "dem" ? r.demVotes : r.repVotes) ?? null;
    const noCount = !r.totalVotes;
    const two = (r.demVotes ?? 0) + (r.repVotes ?? 0);
    const entry: StatewideCandidateRace = {
      raceId: race.raceId, seatId: seat.seatId, year: race.year, special: race.special, abbr: seat.stateAbbr, stateName: seat.stateName,
      office: seat.office, seat: seat.seat, href: statewideHref(seat.seatId, race.year),
      party, ...(partyLabel ? { partyLabel } : {}),
      votes: votesOf(side), pct: noCount ? null : side === "dem" ? r.demPct : r.repPct,
      incumbent: !!(side === "dem" ? r.demIncumbent : r.repIncumbent), won, unopposed: !oppName, noCount,
      opponent: oppName ? {
        name: oppName, party: partyOf(race, other), ...(labelOf(other === "dem" ? race.demPartyLabel : race.repPartyLabel) ? { partyLabel: labelOf(other === "dem" ? race.demPartyLabel : race.repPartyLabel) } : {}),
        votes: votesOf(other), pct: noCount ? null : other === "dem" ? r.demPct : r.repPct,
        incumbent: !!(other === "dem" ? r.demIncumbent : r.repIncumbent), won: !won, key: keyOf({ seat, race }, other),
      } : null,
      demShare: !noCount && two > 0 ? ((r.demVotes ?? 0) / two) * 100 : null,
      margin: noCount ? null : r.margin ?? null,
    };
    let p = byKey.get(key);
    if (!p) {
      // Slots are walked newest first, so the first spelling met is the most recent.
      const canonical = canonicalCandidateName(name, seat.stateAbbr);
      p = { key, name: canonical, spellings: [], abbr: seat.stateAbbr, stateName: seat.stateName, ownSlug: `${candidateSlug(canonical)}-${seat.stateAbbr.toLowerCase()}`, party, ...(partyLabel ? { partyLabel } : {}), races: [] };
      byKey.set(key, p);
    }
    if (!p.spellings.includes(name)) p.spellings.push(name);
    p.races.push(entry);
  }

  // Holds the office today: won the seat's most recent election on file (and the office still exists).
  const latest = new Map<string, StatewideRace>();
  for (const seat of statewideSeats()) if (seat.races.length) latest.set(seat.seatId, seat.races[seat.races.length - 1]);
  for (const p of byKey.values()) {
    const held = p.races.find((r) => r.won && latest.get(r.seatId)?.raceId === r.raceId && !/abolished/i.test(r.office));
    if (held) {
      const title = held.seat === "President" ? `${held.office} President` : `${holderTitle(held.office)}${held.seat && !/^Seat \d/.test(held.seat) ? ` (${held.seat})` : ""}`;
      p.position = `${title} · ${p.stateName}`;
      p.positionHref = held.href;
    }
  }
  cache = { people: [...byKey.values()], byKey };
  return cache;
}

export const statewidePeople = (): StatewidePerson[] => build().people;
export const statewidePersonByKey = (key: string): StatewidePerson | undefined => build().byKey.get(key);
