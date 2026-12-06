import "server-only";

import keyAreaDefs from "@/data/stateKeyAreas.json";
import { countyPresidentialData } from "@/data/countyPresidentialData";
import { countyDisplayName } from "@/lib/countyName";

/**
 * A state's key areas: named groups of whole counties (a metro core, its suburbs, a rural
 * region) that carry the state's political geography. The groupings are editorial
 * (data/stateKeyAreas.json, built by scripts/build-key-areas.py from the researched files in
 * data-entry/key-areas/); the figures are computed here from County TPL.
 *
 * An area's TPL is its counties' TPL averaged by their 2024 presidential ballots. Its net votes
 * are what that lean is worth at that turnout: ballots × TPL. Both are R-positive, as TPL is
 * everywhere in the model.
 */

export type KeyAreaKind = "urban-core" | "suburbs" | "exurbs" | "metro" | "small-metros" | "rural" | "region" | "special";

type KeyAreaDef = { key: string; name: string; kind: string; fips: string[]; why: string };

export type KeyAreaCounty = { fips: string; name: string; tpl: number | null; votes: number };

export type KeyArea = {
  key: string;
  name: string;
  kind: KeyAreaKind;
  /** One or two sentences on what sets the area apart. */
  why: string;
  /** Largest first. */
  counties: KeyAreaCounty[];
  /** 2024 presidential ballots cast in the area. */
  votes: number;
  /** Share of the state's 2024 presidential ballots, 0–1. */
  share: number;
  /** Vote-weighted County TPL, R-positive; null when no county has both a TPL and a vote count. */
  tpl: number | null;
  /** Net votes at that TPL and turnout, R-positive. */
  netVotes: number | null;
  /** The area's presidential swing from 2020 to 2024: its 2024 margin minus its 2020 margin, each
   * from the counties' summed votes. R-positive = toward Republicans. A raw vote swing, national
   * shift included. */
  swing: number | null;
};

export type KeyAreasData = {
  /** Largest first. */
  areas: KeyArea[];
  totalVotes: number;
  /** Sum of the areas' net votes, and the statewide margin it works out to. */
  netVotes: number;
  impliedTpl: number | null;
  /** The same 2020–24 presidential swing over every county. */
  swing: number | null;
};

const SWING_FROM = 2020;
const SWING_TO = 2024;

const DEFS = keyAreaDefs as Record<string, KeyAreaDef[]>;

export function buildKeyAreas(
  abbr: string,
  countyTpl: Record<string, number | null>,
  countyVotes: Record<string, number | null>,
): KeyAreasData | null {
  const defs = DEFS[abbr];
  if (!defs || defs.length === 0) return null;

  const totalVotes = Object.values(countyVotes).reduce<number>((s, v) => s + (v ?? 0), 0);
  if (totalVotes <= 0) return null;

  /** Margin of the summed presidential vote in one year, over the counties with a count in both years. */
  const swingOf = (counties: KeyAreaCounty[]): number | null => {
    const both = counties.flatMap((c) => {
      const y = countyPresidentialData[c.fips]?.years;
      const a = y?.[SWING_FROM], b = y?.[SWING_TO];
      return a && b && a.totalVotes > 0 && b.totalVotes > 0 ? [{ a, b }] : [];
    });
    if (both.length === 0) return null;
    const margin = (rows: { demVotes: number; repVotes: number; totalVotes: number }[]) =>
      (rows.reduce((s, r) => s + r.repVotes - r.demVotes, 0) / rows.reduce((s, r) => s + r.totalVotes, 0)) * 100;
    return margin(both.map((r) => r.b)) - margin(both.map((r) => r.a));
  };

  const areas: KeyArea[] = defs.map((def) => {
    const counties: KeyAreaCounty[] = def.fips
      .filter((f) => countyPresidentialData[f]?.state === abbr)
      .map((f) => ({ fips: f, name: countyDisplayName(f, countyPresidentialData[f].countyName), tpl: countyTpl[f] ?? null, votes: countyVotes[f] ?? 0 }))
      .sort((a, b) => b.votes - a.votes || a.name.localeCompare(b.name));
    const votes = counties.reduce((s, c) => s + c.votes, 0);
    // Only counties with both figures enter the lean; the net votes then cover the whole area at
    // that lean, so a county without a TPL does not drop its ballots from the total.
    const graded = counties.filter((c) => c.tpl != null && c.votes > 0);
    const gradedVotes = graded.reduce((s, c) => s + c.votes, 0);
    const tpl = gradedVotes > 0 ? graded.reduce((s, c) => s + c.votes * (c.tpl as number), 0) / gradedVotes : null;
    return {
      key: def.key,
      name: def.name,
      kind: def.kind as KeyAreaKind,
      why: def.why,
      counties,
      votes,
      share: votes / totalVotes,
      tpl,
      netVotes: tpl == null ? null : (votes * tpl) / 100,
      swing: swingOf(counties),
    };
  }).sort((a, b) => b.votes - a.votes || a.name.localeCompare(b.name));

  const netVotes = areas.reduce((s, a) => s + (a.netVotes ?? 0), 0);
  const gradedTotal = areas.reduce((s, a) => s + (a.tpl == null ? 0 : a.votes), 0);
  return { areas, totalVotes, netVotes, impliedTpl: gradedTotal > 0 ? (netVotes / gradedTotal) * 100 : null, swing: swingOf(areas.flatMap((a) => a.counties)) };
}
