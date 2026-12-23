import "server-only";
import { standardSpecials } from "@/lib/standard/specials";
import specialDistricts from "@/data/generated/special-districts.json";
import { districtPath } from "@/lib/stateLegAtlas";
import type { Chamber } from "@/data/stateLegDistricts";
import { shownCandidate } from "@/lib/standard/names";

// Every special election the site tracks, November 2012 to the present, all offices. Built by
// scripts/specials/build_master.py (data-entry/specials/special_elections.csv is the readable copy).
// A special lives here and not in the regular-result files, so chamber sums, year-keyed lookups and
// the audits of those files are untouched. `tpl` is the user rule of 2026-12-14 (scripts/specials/rule.py).

export type SpecialOffice = "house" | "senate" | "governor" | "statewide" | "state-house" | "state-senate";

export type SpecialCandidate = { name: string; party: "D" | "R" | "O"; label?: string; votes?: number; winner?: boolean; incumbent?: boolean };

export type SpecialElection = {
  id: string;
  office: SpecialOffice;
  state: string;
  seat: string;
  seat_label: string;
  date: string;
  first_round_date?: string;
  round: string;
  dem_candidate?: string;
  dem_votes?: number;
  rep_candidate?: string;
  rep_votes?: number;
  total_votes?: number;
  margin?: number;
  winner?: string;
  winner_party?: string;
  vacated_by?: string;
  reason?: string;
  concurrent_regular?: number;
  tracked_before?: number;
  /** 1 when the special meets the user's rule; `tpl_used` 1 when the model actually reads it. */
  tpl?: number;
  tpl_used?: number;
  tpl_reason?: string;
  source?: string;
  source_url?: string;
  note?: string;
  first_round?: string;
  candidates?: SpecialCandidate[];
  /** County results where the source has them: [county, Democratic slot votes, Republican slot votes, total]. */
  counties?: [string, number, number, number][];
};

// The list is built from data/standard/ (lib/standard/specials.ts).
const ALL = standardSpecials();

export const OFFICE_LABEL: Record<SpecialOffice, string> = {
  house: "U.S. House",
  senate: "U.S. Senate",
  governor: "Governor",
  statewide: "Statewide office",
  "state-house": "State House",
  "state-senate": "State Senate",
};

export function allSpecials(): SpecialElection[] {
  return ALL;
}

let byId: Map<string, SpecialElection> | null = null;
export function specialById(id: string): SpecialElection | undefined {
  byId ??= new Map(ALL.map((s) => [s.id, s]));
  return byId.get(id);
}

let bySeat: Map<string, SpecialElection[]> | null = null;
/** A seat's specials, oldest first. `seat` as the master file keys it: "GA-06", "al2", a statewide seat id, a district code. */
export function specialsForSeat(office: SpecialOffice, state: string, seat: string): SpecialElection[] {
  if (!bySeat) {
    bySeat = new Map();
    for (const s of ALL) {
      const k = `${s.office}|${s.state}|${s.seat.toLowerCase()}`;
      (bySeat.get(k) ?? bySeat.set(k, []).get(k)!).push(s);
    }
  }
  return bySeat.get(`${office}|${state}|${seat.toLowerCase()}`) ?? [];
}

/** Whether a Senate or governor special of a state and year counts toward TPL. Unknown races count (regular rule). */
export function specialCountsTowardTpl(office: "senate" | "governor", state: string, year: number): boolean {
  if (process.env.TPL_SPECIAL_RULE === "off") return true; // the old behaviour, for before/after comparisons
  const hits = ALL.filter((s) => s.office === office && s.state === state && Number((s.first_round_date ?? s.date).slice(0, 4)) === year);
  return hits.length === 0 || hits.some((s) => s.tpl === 1);
}

/** The full field, winner first: the candidate list where the source gave one, else the two major-party slots. */
export function specialField(s: SpecialElection): SpecialCandidate[] {
  if (s.candidates?.length) return s.candidates;
  const out: SpecialCandidate[] = [];
  if (s.dem_candidate) out.push({ name: s.dem_candidate, party: "D", votes: s.dem_votes, winner: s.winner === s.dem_candidate });
  if (s.rep_candidate) out.push({ name: s.rep_candidate, party: "R", votes: s.rep_votes, winner: s.winner === s.rep_candidate });
  return out.sort((a, b) => (b.votes ?? 0) - (a.votes ?? 0));
}

/** The winner's lead over the runner-up, in points of the total vote; null when there was no count or no opponent. */
export function specialLead(s: SpecialElection): { party: "D" | "R" | "O"; pts: number | null; sameParty: boolean; unopposed: boolean } {
  const f = [...specialField(s)].sort((a, b) => (b.votes ?? 0) - (a.votes ?? 0));
  const w = f.find((c) => c.winner) ?? f[0];
  const party = (w?.party ?? (s.winner_party as "D" | "R" | "O") ?? "O") as "D" | "R" | "O";
  const second = f.find((c) => c !== w);
  const total = s.total_votes || f.reduce((t, c) => t + (c.votes ?? 0), 0);
  if (!w || !second || !total || w.votes == null) return { party, pts: null, sameParty: false, unopposed: !second };
  return { party, pts: (100 * (w.votes - (second.votes ?? 0))) / total, sameParty: second.party === w.party && w.party !== "O", unopposed: false };
}

/** The seat's own page, where the site has one. */
export function specialSeatHref(s: SpecialElection): string | null {
  if (s.office === "house") return `/house/${s.seat.toLowerCase()}`;
  if (s.office === "senate") return `/senate/${s.seat.toLowerCase()}`;
  if (s.office === "governor") return `/governor/${s.seat.toLowerCase()}`;
  // A legislative special: the district page it is listed on (scripts/buildStateLegAtlasSlices.ts resolves the seat).
  const d = (specialDistricts as Record<string, { chamber: string; key: string }>)[s.id];
  if (d) return districtPath(s.state.toLowerCase(), d.chamber as Chamber, d.key);
  return null;
}

export function specialHref(s: SpecialElection): string {
  return `/specials/${encodeURIComponent(s.id)}`;
}

export function formatSpecialDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
}

/** A seat's specials as rows for the seat pages' Race Results list (components/RaceDetailSections.tsx
 *  DetailPastResult). A same-party contest puts the loser in the other slot under its own party, the
 *  Senate files' convention. Specials already in the regular files (tracked before) are left out unless asked for. */
export function specialResultRows(office: SpecialOffice, state: string, seat: string, opts: { includeTracked?: boolean } = {}) {
  return specialsForSeat(office, state, seat)
    .filter((s) => opts.includeTracked || !s.tracked_before)
    .map((s) => {
      const f = [...specialField(s)].sort((a, b) => (b.votes ?? 0) - (a.votes ?? 0));
      const total = s.total_votes || f.reduce((t, c) => t + (c.votes ?? 0), 0) || 1;
      const slotParty = (p: string): "D" | "R" | "I" => (p === "D" || p === "R" ? p : "I");
      let dem = f.find((c) => c.party === "D");
      let rep = f.find((c) => c.party === "R");
      const [first, second] = f;
      // Same-party or third-party top two: the top two finishers take the two slots.
      if (first && second && !(first.party !== second.party && [first, second].every((c) => c.party === "D" || c.party === "R"))) {
        if (first.party === "R" || (first.party === "O" && second.party === "D")) { rep = first; dem = second; } else { dem = first; rep = second; }
      }
      const [, m, d] = s.date.split("-").map(Number);
      const day = new Date(Date.UTC(2000, m - 1, d)).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
      return {
        year: Number(s.date.slice(0, 4)),
        date: s.date,
        demPct: dem?.votes != null ? parseFloat(((100 * dem.votes) / total).toFixed(2)) : 0,
        repPct: rep?.votes != null ? parseFloat(((100 * rep.votes) / total).toFixed(2)) : 0,
        demCandidate: dem?.name,
        repCandidate: rep?.name,
        ...(dem && shownCandidate(dem.name, s.state) !== dem.name ? { demShown: shownCandidate(dem.name, s.state) } : {}),
        ...(rep && shownCandidate(rep.name, s.state) !== rep.name ? { repShown: shownCandidate(rep.name, s.state) } : {}),
        demParty: dem ? slotParty(dem.party) : undefined,
        repParty: rep ? slotParty(rep.party) : undefined,
        demVotes: dem?.votes,
        repVotes: rep?.votes,
        electionType: `Special, ${day}${s.round === "runoff" ? " runoff" : ""}`,
        electionHref: specialHref(s),
        swing: null as number | null,
        nationalDiff: null as number | null,
      };
    });
}

// Regular November election days (mirrors scripts/specials/rule.py). Louisiana's odd-year state
// elections also have an October primary day.
export const GENERAL_DAY: Record<number, string> = {
  2012: "2012-11-06", 2013: "2013-11-05", 2014: "2014-11-04", 2015: "2015-11-03", 2016: "2016-11-08", 2017: "2017-11-07", 2018: "2018-11-06",
  2019: "2019-11-05", 2020: "2020-11-03", 2021: "2021-11-02", 2022: "2022-11-08", 2023: "2023-11-07", 2024: "2024-11-05", 2025: "2025-11-04", 2026: "2026-11-03",
};
const LA_ODD_DAYS: Record<number, string[]> = { 2015: ["2015-10-24", "2015-11-21"], 2019: ["2019-10-12", "2019-11-16"], 2023: ["2023-10-14", "2023-11-18"] };

/** Whether a special was on the ballot of its year's regular election day (a runoff race by its first round). */
export function heldOnElectionDay(s: SpecialElection): boolean {
  const day = s.first_round_date ?? s.date;
  const year = Number(day.slice(0, 4));
  return day === GENERAL_DAY[year] || (s.state === "LA" && (LA_ODD_DAYS[year] ?? []).includes(day));
}

/** A state's specials of one office decided in (or begun in) a year. */
export function specialsIn(office: SpecialOffice, state: string, year: number): SpecialElection[] {
  return ALL.filter((s) => s.office === office && s.state === state && Number((s.first_round_date ?? s.date).slice(0, 4)) === year);
}
