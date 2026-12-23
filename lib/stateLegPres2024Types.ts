// Types of the 2024 presidential vote by legislative district (lib/stateLegPres2024.ts). Kept apart
// from the table so that client components can import them without the table.

// What the district map colors by: the current seat-holder's party, the 2024 presidential margin,
// or the margin of a past legislative election ("results", whose year is chosen separately and
// whose per-district figures come from the legislative results).
export type MapViewMode = "seats" | "upcoming" | "president" | "results";

export type StateLegPres2024 = {
  demPct: number;
  repPct: number;
  margin: number;              // + = R advantage, - = D advantage (matches lib/colorScale.ts)
  demVotes?: number | null;
  repVotes?: number | null;
  totalVotes?: number | null;
  // true for a district with no Nov 2024 election of its own to crosswalk against (the
  // off-cycle half of a staggered Senate) - estimated instead via area-weighted overlay of the
  // current House districts' (precinct-exact) results onto the current Senate boundary, per
  // scripts/fill-state-leg-pres2024-gaps.py. Absent/false = precinct-exact.
  estimated?: boolean;
};

/** One chamber's districts added together; null when no district has votes. */
export type StateLegPres2024ChamberSum = { districtCount: number; demVotes: number; repVotes: number; totalVotes: number; margin: number } | null;
