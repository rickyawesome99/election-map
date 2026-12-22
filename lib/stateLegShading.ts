import { fmtLean, getRaceColor, getRatingColors } from "@/lib/colorScale";
import { flipBackground, flipFill } from "@/components/FlipStripes";
import type { AtlasResult2026 } from "@/lib/stateLegAtlas";

// A legislative chamber map's shading for the 2026 count and for District TPL: the fill, the hover
// card's rows and its top-right figure per district. One builder for the chamber pages
// (components/atlas/LegislativeAtlas.tsx, from the atlas slice) and the state page's legislature
// layers (lib/statePage.ts, on the server), so both maps draw the same card. Client-safe.

export type ShadingTipLine = { label: string; value: string; color?: string; /** A candidate row's party: "(D)" after the name. */ party?: string };
export type ChamberShading = {
  fill: Record<string, string>;
  tip: Record<string, ShadingTipLine[]>;
  legend: { label: string; bg: string }[];
  note?: string;
  flipColors: string[];
  /** A district's margin, top right of its hover card. */
  headline: Record<string, { value: string; color?: string }>;
  hideLastElected?: boolean;
};

export const PARTY_FILL: Record<string, string> = { D: "var(--party-dem)", R: "var(--party-rep)", I: "var(--party-ind)", O: "var(--party-ind)" };
export const PARTY_TEXT: Record<string, string> = { D: "var(--party-dem)", R: "var(--party-rep)", I: "var(--party-ind)", O: "var(--app-text-secondary)" };
export const NO_DATA = "var(--app-tab-bg)";
export const SPLIT_FILL = "#4B0082";
export const fmtMargin = (m: number) => (m === 0 ? "Even" : `${m > 0 ? "R" : "D"}+${Math.abs(m).toFixed(1)}`);
export const marginColor = (m: number) => (m > 0 ? "var(--party-rep)" : "var(--party-dem)");
export const FLIPPED_LEGEND = { label: "Flipped", bg: flipBackground("#6e7781") };
const RATING_LEGEND = () => ["Safe D", "Likely D", "Lean D", "Tilt D", "Tilt R", "Lean R", "Likely R", "Safe R"].map((label) => ({ label, bg: getRatingColors(label).bg }));

/** The parties holding a district's seats after the count, one entry per seat (D, then I, then R). */
export function seatParties(res: AtlasResult2026): ("D" | "R" | "I")[] {
  return [...Array(res.winners.D).fill("D"), ...Array(res.winners.I).fill("I"), ...Array(res.winners.R).fill("R")];
}

/**
 * How a district reads in the 2026 results view. A Democrat against a Republican is shaded by the
 * margin; a seat with one major party, an independent winner or no printed count takes the winner's
 * solid colour; a multi-member district that split is purple. `score` orders the seat strip D to R.
 */
export function electionShade(res: AtlasResult2026 | undefined): { fill: string; darkText: boolean; score: number; kind: "margin" | "solid" | "split" | "none" } {
  if (!res) return { fill: NO_DATA, darkText: true, score: NaN, kind: "none" };
  const parties = [...new Set(seatParties(res))];
  if (parties.length === 0) return { fill: NO_DATA, darkText: true, score: NaN, kind: "none" };
  if (parties.length > 1) return { fill: SPLIT_FILL, darkText: false, score: 0, kind: "split" };
  const p = parties[0];
  const m = res.margin;
  // The margin colours the seat only when it names the party that won it.
  if (p !== "I" && m != null && res.dem > 0 && res.rep > 0 && (m > 0 ? "R" : "D") === p) return { fill: getRaceColor(m), darkText: Math.abs(m) < 10, score: m, kind: "margin" };
  return { fill: PARTY_FILL[p], darkText: false, score: p === "D" ? -200 : p === "R" ? 200 : 0, kind: "solid" };
}

/** The 2026 count: each district shaded by the winner's (or leader's) margin, flips striped. */
export function electionShading(districts: { key: string; result2026?: AtlasResult2026; nextElection?: number | null }[], electionYear: number): ChamberShading {
  const fill: ChamberShading["fill"] = {};
  const tip: ChamberShading["tip"] = {};
  const flipColors: string[] = [];
  // The margin sits top right of the hover card, as on the other result cards.
  const headline: ChamberShading["headline"] = {};
  for (const d of districts) {
    const res = d.result2026;
    if (!res) { tip[d.key] = [{ label: "Not on the ballot", value: d.nextElection ? `next ${d.nextElection}` : "" }]; continue; }
    const sh = electionShade(res);
    const lines: ShadingTipLine[] = [];
    // The leading candidates, up to four, then the margin or the seats.
    for (const r of res.races) for (const c of r.candidates.slice(0, Math.max(2, r.seats + 1))) {
      if (lines.length >= 4) break;
      lines.push({ label: `${c.name}${c.winner ? " ✓" : ""}`, value: c.pct != null ? `${c.pct.toFixed(1)}%` : c.party === "O" ? "I" : c.party, color: PARTY_TEXT[c.party], party: c.pct != null ? c.party : undefined });
    }
    if (sh.kind === "split") lines.push({ label: "Seats", value: `${res.winners.D} D · ${res.winners.R} R${res.winners.I ? ` · ${res.winners.I} I` : ""}` });
    else if (res.margin != null && res.dem > 0 && res.rep > 0) headline[d.key] = { value: fmtMargin(res.margin), color: res.margin === 0 ? undefined : marginColor(res.margin) };
    else if (res.total <= 0) lines.push({ label: "No count printed", value: "" });
    const counted = res.races.length === 1 ? res.races[0].counted : null;
    if (counted != null && counted > 0 && counted < 0.995) lines.push({ label: "Counted", value: `about ${Math.round(counted * 100)}%` });
    if (!res.called) lines.push({ label: "Not yet called", value: "" });
    if (sh.kind !== "none") fill[d.key] = sh.fill;
    if (res.flip && fill[d.key]) {
      flipColors.push(fill[d.key]);
      fill[d.key] = flipFill(fill[d.key]);
    }
    tip[d.key] = lines;
  }
  return { fill, tip, legend: [...RATING_LEGEND(), FLIPPED_LEGEND], flipColors, headline, hideLastElected: true, note: `${electionYear} results as counted: shaded by the winner's (or leader's) margin; solid party colour = one major party on the ballot or no count printed; stripes = the seat changed hands.` };
}

/** District TPL: each district shaded by its partisan baseline, with its 2024 presidential margin. */
export function tplShading(districts: { key: string; tpl?: number | null; pres2024?: number | null }[]): ChamberShading {
  const fill: ChamberShading["fill"] = {};
  const tip: ChamberShading["tip"] = {};
  const headline: ChamberShading["headline"] = {};
  for (const d of districts) {
    if (d.tpl == null) { tip[d.key] = [{ label: "No TPL for this district", value: "" }]; continue; }
    fill[d.key] = getRaceColor(d.tpl);
    headline[d.key] = { value: fmtLean(d.tpl), color: marginColor(d.tpl) };
    const p = d.pres2024;
    tip[d.key] = [{ label: "District TPL", value: fmtLean(d.tpl), color: marginColor(d.tpl) }, ...(p != null ? [{ label: "2024 President", value: fmtMargin(p), color: marginColor(p) }] : [])];
  }
  return { fill, tip, legend: RATING_LEGEND(), flipColors: [], headline, note: "District TPL: each district's partisan baseline from every race 2016–2026 on today's lines, with the national environment, incumbency and money taken out." };
}
