import "server-only";

import keyAreaDefs from "@/data/stateKeyAreas.json";
import countyAreaType from "@/data/countyAreaType.json";
import { countyPresidentialData } from "@/data/countyPresidentialData";
import { countyDisplayName } from "@/lib/countyName";
import { countyTplShiftForState } from "@/lib/countyTpl";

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
  /** How far the area's TPL moved from 2024 to 2026: today's TPL minus the TPL as it stood after
   * 2024, weighted like `tpl`. R-positive = toward Republicans. The national environment is out of
   * TPL, so this is movement relative to the country. */
  swing: number | null;
};

/** Urban, suburban, exurban, rural: a county's type (scripts/build-county-area-type.py). */
export const COUNTY_TYPE_LABELS = ["Urban", "Suburban", "Exurban", "Rural"] as const;

/** Every county of one type in the state, summed the way an area is. */
export type CountyTypeGroup = {
  label: (typeof COUNTY_TYPE_LABELS)[number];
  /** Largest first. */
  counties: KeyAreaCounty[];
  votes: number;
  share: number;
  tpl: number | null;
  netVotes: number | null;
  swing: number | null;
};

export type KeyAreasData = {
  /** Largest first. */
  areas: KeyArea[];
  totalVotes: number;
  /** Sum of the areas' net votes, and the statewide margin it works out to. */
  netVotes: number;
  impliedTpl: number | null;
  /** The same 2024–26 TPL shift over every county. */
  swing: number | null;
  /** The same counties by type, urban first; a type the state has no county of is left out. */
  types: CountyTypeGroup[];
};

/** The swing column: TPL today against TPL as it stood after this year's elections. */
const SHIFT_SINCE = 2024;

const DEFS = keyAreaDefs as Record<string, KeyAreaDef[]>;
const TYPE_OF = countyAreaType as Record<string, number>;

export function buildKeyAreas(
  abbr: string,
  countyTpl: Record<string, number | null>,
  countyVotes: Record<string, number | null>,
): KeyAreasData | null {
  const defs = DEFS[abbr];
  if (!defs || defs.length === 0) return null;

  const totalVotes = Object.values(countyVotes).reduce<number>((s, v) => s + (v ?? 0), 0);
  if (totalVotes <= 0) return null;

  const shift = countyTplShiftForState(abbr, SHIFT_SINCE);
  /** Vote-weighted TPL shift over the counties that have one. */
  const swingOf = (counties: KeyAreaCounty[]): number | null => {
    const moved = counties.filter((c) => c.votes > 0 && shift[c.fips] != null);
    const votes = moved.reduce((t, c) => t + c.votes, 0);
    return votes > 0 ? moved.reduce((t, c) => t + c.votes * (shift[c.fips] as number), 0) / votes : null;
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
  const allCounties = areas.flatMap((a) => a.counties);

  const types: CountyTypeGroup[] = COUNTY_TYPE_LABELS.map((label, k) => {
    const counties = allCounties.filter((c) => TYPE_OF[c.fips] === k).sort((a, b) => b.votes - a.votes || a.name.localeCompare(b.name));
    const votes = counties.reduce((s, c) => s + c.votes, 0);
    const graded = counties.filter((c) => c.tpl != null && c.votes > 0);
    const gradedVotes = graded.reduce((s, c) => s + c.votes, 0);
    const tpl = gradedVotes > 0 ? graded.reduce((s, c) => s + c.votes * (c.tpl as number), 0) / gradedVotes : null;
    return { label, counties, votes, share: votes / totalVotes, tpl, netVotes: tpl == null ? null : (votes * tpl) / 100, swing: swingOf(counties) };
  }).filter((t) => t.counties.length > 0);

  return { areas, totalVotes, netVotes, impliedTpl: gradedTotal > 0 ? (netVotes / gradedTotal) * 100 : null, swing: swingOf(allCounties), types };
}
