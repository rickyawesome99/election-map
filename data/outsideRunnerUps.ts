// Past races (2012–2024) where the runner-up was neither the Democrat nor the Republican the results
// files list: a third-party or independent candidate, or a second candidate of a listed party
// (Louisiana's all-party ballot). Every Senate, governor, House and tracked statewide race whose
// "other" vote beat the lower listed candidate was checked (2026-12-20); in the rest that vote is
// write-ins, blank ballots or several candidates who each finished lower.
// Votes: state canvass totals via each race's Wikipedia page. 2026 is read from the saved results
// instead (lib/raceResults2026.ts secondOutside). Client-safe.

export type OutsideRunnerUp = { name: string; party: "D" | "R" | "I"; /** The party as printed where it is neither. */ partyLabel?: string; votes: number };

// office | state, or district for the House | year
const RUNNERS_UP: Record<string, OutsideRunnerUp> = {
  "senate|AK|2016": { name: "Joe Miller", party: "I", partyLabel: "Libertarian", votes: 90825 },
  "house|AZ-07|2018": { name: "Gary Swing", party: "I", partyLabel: "Green", votes: 18706 },
  "house|LA-02|2012": { name: "Gary Landrieu", party: "D", votes: 71916 },
  "house|LA-02|2014": { name: "Gary Landrieu", party: "D", votes: 37805 },
  "house|LA-02|2016": { name: "Kip Holden", party: "D", votes: 57125 },
  "house|LA-03|2022": { name: "Holden Hoggatt", party: "R", votes: 24474 },
  "house|LA-04|2024": { name: "Joshua Morott", party: "R", votes: 43427 },
  "house|LA-05|2016": { name: "Billy Burkette", party: "R", votes: 47117 },
  "house|MT-02|2022": { name: "Gary Buchanan", party: "I", partyLabel: "Independent", votes: 47195 },
};

/** The same with the runner-up's share of all votes, for a result row with its total; undefined where there is none. */
export function outsideRunnerUpOf(office: string, place: string, r: { year: number; totalVotes?: number }): (OutsideRunnerUp & { pct: number }) | undefined {
  const u = r.totalVotes ? outsideRunnerUp(office, place, r.year) : null;
  return u ? { ...u, pct: (u.votes / r.totalVotes!) * 100 } : undefined;
}

export const outsideRunnerUp = (office: string, place: string, year: number): OutsideRunnerUp | null => RUNNERS_UP[`${office}|${place}|${year}`] ?? null;
