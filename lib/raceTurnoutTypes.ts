// Client-safe types and the legislature's figures for the race pages' turnout graph
// (components/RaceTurnoutGraph.tsx). Senate, governor and House rows come from lib/pastElections.ts
// (raceTurnout), which is server-only.

import type { AtlasDistrict, AtlasEra, AtlasResult } from "@/lib/stateLegAtlas";

export type RaceTurnoutYear = {
  year: number;
  /** Votes in the race (per seat where one race fills several), or null where no count was printed. */
  votes: number | null;
  /** The race, for the hover card: "U.S. Senate special", "State House". */
  race: string;
  unopposed?: boolean;
  /** The votes are the runoff's. */
  runoff?: boolean;
  /** Seats the count is divided over, when more than one. */
  seats?: number;
  /** The superseded map the election was held on: "2012 map". */
  mapLabel?: string;
};

// Two seats, each its own race on the ballot, whether or not the file marks the posts.
const TWO_POST_CHAMBERS = new Set(["WA-house", "ID-house"]);
// Party totals only, for two races on one ballot: a regular and an unexpired term.
const TWO_RACES = new Set(["WV-senate-3-2016"]);

type Cand = { post?: string | null; votes?: number | null; winner?: boolean };

/** One past election's votes: the largest of the seats' separate races where the seats are posts, else the
 *  district's total over the seats it filled (each voter has a vote per seat, so the sum counts people twice). */
function pastVotes(r: AtlasResult, abbr: string, chamber: string, key: string, siblings: AtlasResult[]): { votes: number | null; seats: number } {
  if (r.noCount || !r.totalVotes) return { votes: null, seats: 1 };
  const cands: Cand[] = r.candidates ?? [];
  const byPost = new Map<string, number>();
  for (const c of cands) if (c.post) byPost.set(c.post, (byPost.get(c.post) ?? 0) + (c.votes ?? 0));
  if (byPost.size > 1) return { votes: Math.max(...byPost.values()), seats: 1 };
  const won = (x: AtlasResult) => (x.candidates ?? []).filter((c: Cand) => c.winner).length;
  const seats = TWO_POST_CHAMBERS.has(`${abbr}-${chamber}`) || TWO_RACES.has(`${abbr}-${chamber}-${key}-${r.year}`) ? 2
    : cands.length ? Math.max(1, won(r))
    // No names on file: as many seats as the district filled in its other elections on the same lines.
    : Math.max(1, ...siblings.filter((x) => x.era === r.era).map(won));
  return { votes: Math.round(r.totalVotes / seats), seats };
}

/** A legislative district's turnout by year: every regular election under its number, 2026 included. */
export function stateLegTurnout(district: AtlasDistrict, abbr: string, chamber: "house" | "senate", eras: AtlasEra[], electionYear: number): RaceTurnoutYear[] {
  const race = chamber === "house" ? "State House" : "State Senate";
  const rows: RaceTurnoutYear[] = district.results.map((r) => {
    const { votes, seats } = pastVotes(r, abbr.toUpperCase(), chamber, district.key, district.results);
    const era = r.era === "current" ? undefined : eras.find((e) => e.key === r.era)?.label ?? r.era;
    return { year: r.year, votes, race, unopposed: r.uncontested || undefined, seats: seats > 1 ? seats : undefined, mapLabel: era ? `${era} map` : undefined };
  });
  const now = (district.result2026?.races ?? []).filter((x) => !x.special);
  if (now.length > 0 && !rows.some((r) => r.year === electionYear)) {
    const top = now.reduce((a, b) => (b.total / b.seats > a.total / a.seats ? b : a));
    rows.push({
      year: electionYear, race, votes: top.total > 0 ? Math.round(top.total / top.seats) : null,
      unopposed: now.every((x) => x.candidates.length <= x.seats) || undefined, seats: top.seats > 1 ? top.seats : undefined,
    });
  }
  return rows.sort((a, b) => a.year - b.year);
}
