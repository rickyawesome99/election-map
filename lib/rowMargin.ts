import type { ResultParty } from "@/lib/raceResults2026";

// The margin a past-result row prints. Client-safe: types only, no data.

/** The candidate who finished second, where that is not the row's listed Democrat or Republican. */
export type RowRunnerUp = { name: string; party: ResultParty; partyLabel?: string; votes: number; pct: number };

type Row = { year: number; demPct: number; repPct: number; demVotes?: number; repVotes?: number; totalVotes?: number; margin?: number; electionType?: string; runnerUp?: RowRunnerUp };

/**
 * Points between the row's two sides, R-positive. Taken from the votes, since subtracting shares
 * already rounded can print a tenth off; a row whose total counts votes its shares leave out (blank
 * ballots, some Massachusetts, Maine, Hawaii and Vermont years) keeps its shares.
 */
export function rowMargin(r: Row): number {
  const byShare = r.repPct - r.demPct;
  if (r.demVotes == null || r.repVotes == null || !r.totalVotes) return byShare;
  const byVotes = ((r.repVotes - r.demVotes) / r.totalVotes) * 100;
  return Math.abs(byVotes - byShare) < 0.05 ? byVotes : byShare;
}

/** The Democrat–Republican margin a row's Swing compares. Where another candidate finished second the row's
 *  stored margin is used: it counts each party's candidates together (Louisiana's several Democrats). */
export const swingMargin = (r: Row): number => (r.runnerUp && r.margin != null ? r.margin : rowMargin(r));

/** The winner's lead over whoever finished second. */
export function rowLead(r: Row): number {
  if (!r.runnerUp) return Math.abs(rowMargin(r));
  if (r.totalVotes && r.demVotes != null && r.repVotes != null) return ((Math.max(r.demVotes, r.repVotes) - r.runnerUp.votes) / r.totalVotes) * 100;
  return Math.max(r.demPct, r.repPct) - r.runnerUp.pct;
}

/** The winner's lead over whoever finished second, R-positive as the site's margins are. */
export const signedLead = (r: Row): number => (r.repPct > r.demPct ? 1 : -1) * rowLead(r);
