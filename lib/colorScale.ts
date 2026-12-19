// margin: positive = R advantage, negative = D advantage (e.g. +5 = R+5, -5 = D+5)
export function getRaceColor(margin: number): string {
  if (margin >= 15)  return "#be1c29"; // Safe R   (R+15+)
  if (margin >= 5)   return "#ff5864"; // Likely R (R+5–R+15)
  if (margin >= 1)   return "#ff8b98"; // Lean R   (R+1–R+5)
  if (margin >= 0)   return "#cf8980"; // Tilt R   (R+0–R+1)
  if (margin > -1)   return "#959bb3"; // Tilt D   (D+0–D+1)
  if (margin > -5)   return "#8bafff"; // Lean D   (D+1–D+5)
  if (margin > -15)  return "#587ccc"; // Likely D (D+5–D+15)
  return "#1b408c";                    // Safe D   (D+15+)
}

// The independent / third-party scale: neutral grey on the same Tilt / Lean / Likely / Safe
// buckets, darkening one even step per rating. `lead` is the independent's margin over the
// runner-up, whoever that is (sign ignored).
export const IND_SCALE = { tilt: "#cacaca", lean: "#a4a4a4", likely: "#7a7a7a", safe: "#484848" } as const;
export function getIndColor(lead: number): string {
  const size = Math.abs(lead);
  if (size >= 15) return IND_SCALE.safe;
  if (size >= 5) return IND_SCALE.likely;
  if (size >= 1) return IND_SCALE.lean;
  return IND_SCALE.tilt;
}

/** A unit's fill in its leader's own scale: `size` is the leader's margin over the runner-up. */
export function getLeaderColor(party: string, size: number): string {
  const s = Math.abs(size);
  return party === "R" ? getRaceColor(s) : party === "D" ? getRaceColor(-s) : getIndColor(s);
}

/** The scale fills light enough to need dark text on top. */
export const LIGHT_RATING_FILLS: ReadonlySet<string> = new Set(["#8bafff", "#959bb3", "#cf8980", "#ff8b98", IND_SCALE.tilt, IND_SCALE.lean]);

const RATING_COLORS: Record<string, { bg: string; text: string }> = {
  "Safe I":   { bg: IND_SCALE.safe, text: "#ffffff" },
  "Likely I": { bg: IND_SCALE.likely, text: "#ffffff" },
  "Lean I":   { bg: IND_SCALE.lean, text: "#1f2328" },
  "Tilt I":   { bg: IND_SCALE.tilt, text: "#1f2328" },
  "Safe D":   { bg: "#1b408c", text: "#ffffff" },
  "Likely D": { bg: "#587ccc", text: "#ffffff" },
  "Lean D":   { bg: "#8bafff", text: "#0a1a3a" },
  "Tilt D":   { bg: "#959bb3", text: "#0a1a3a" },
  "Tilt R":   { bg: "#cf8980", text: "#2a0a0a" },
  "Lean R":   { bg: "#ff8b98", text: "#2a0a0a" },
  "Likely R": { bg: "#ff5864", text: "#ffffff" },
  "Safe R":   { bg: "#be1c29", text: "#ffffff" },
};

export function getRatingColors(rating: string): { bg: string; text: string } {
  return RATING_COLORS[rating] ?? { bg: "#555", text: "#fff" };
}

export function marginToRating(margin: number): string {
  if (margin >= 15)  return "Safe R";
  if (margin >= 5)   return "Likely R";
  if (margin >= 1)   return "Lean R";
  if (margin >= 0)   return "Tilt R";
  if (margin > -1)   return "Tilt D";
  if (margin >= -5)  return "Lean D";
  if (margin >= -15) return "Likely D";
  return "Safe D";
}

// Keep old export for any remaining references
export function getStateColor(margin: number): string {
  return getRaceColor(margin);
}

// A PROJECTED race margin always names a leader: the exact margin decides the side and the
// label keeps one decimal, so a race inside ±0.05 reads "D+0.0" / "R+0.0", never "EVEN".
// (lib/tplCompute.ts projectRace guarantees the margin itself is never exactly 0.) Leans,
// poll averages and model terms are quantities, not calls, and keep "EVEN" via fmtLean.
export function formatProjectedMargin(margin: number): string {
  if (margin === 0) return "EVEN";
  return `${margin < 0 ? "D" : "R"}+${Math.abs(margin).toFixed(1)}`;
}
export function projectedMarginColor(margin: number): string {
  if (margin === 0) return "var(--app-text-primary)";
  return margin < 0 ? "var(--party-dem)" : "var(--party-rep)";
}

// Formats a signed R-D vote or forecast margin (a result, a projection, a past race) as
// "R+n.n" / "D+n.n": the exact sign names the leader, so a 78-vote lead reads "R+0.0";
// "EVEN" only at exactly 0 (a genuine tie). Distinct from marginToRating's bucketing above.
export function fmtMargin(v: number | null): string {
  if (v == null) return "—";
  if (v === 0) return "EVEN";
  return `${v > 0 ? "R" : "D"}+${Math.abs(v).toFixed(1)}`;
}

/** fmtMargin in whole points, for a margin shown as a headline pair (a redraw's old → new lines).
 *  The exact sign still names the leader, so a 0.3-point lead reads "R+0". */
export function fmtMarginWhole(v: number | null): string {
  if (v == null) return "—";
  if (v === 0) return "EVEN";
  return `${v > 0 ? "R" : "D"}+${Math.round(Math.abs(v))}`;
}

export function marginColor(v: number | null): string {
  if (v == null) return "var(--app-text-very-muted)";
  if (v === 0) return "var(--app-text-primary)";
  return v > 0 ? "var(--party-rep)" : "var(--party-dem)";
}

// The same for a quantity that is not a vote or a call: a TPL lean, the environment / generic
// ballot, a poll average, an incumbency / fundraising / candidate term, a swing. These read
// "EVEN" inside ±0.05.
export function fmtLean(v: number | null): string {
  if (v == null) return "—";
  if (Math.abs(v) < 0.05) return "EVEN";
  return `${v > 0 ? "R" : "D"}+${Math.abs(v).toFixed(1)}`;
}

export function leanColor(v: number | null): string {
  if (v == null) return "var(--app-text-very-muted)";
  if (Math.abs(v) < 0.05) return "var(--app-text-primary)";
  return v > 0 ? "var(--party-rep)" : "var(--party-dem)";
}
