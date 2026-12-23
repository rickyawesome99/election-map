import "server-only";
// Per-district 2024 presidential results on each state's CURRENT (2026-effective) legislative
// lines, read from data/standard/district/ (store leg_pres2024; lib/standard/districtFiles.ts).
// Keyed by state abbreviation -> chamber -> district "number" field (the key
// StateLegDistrict.number uses, e.g. "12", "12A"). States/chambers not covered are absent; a
// partially covered chamber is missing those district keys. Client components take the types from
// lib/stateLegPres2024Types.ts and the figures as props.
import type { Chamber } from "@/data/stateLegDistricts";
import { legPres2024Docs } from "@/lib/standard/districtFiles";
import type { StateLegPres2024, StateLegPres2024ChamberSum } from "@/lib/stateLegPres2024Types";

export type { MapViewMode, StateLegPres2024 } from "@/lib/stateLegPres2024Types";

export const stateLegPres2024: Record<string, Partial<Record<Chamber, Record<string, StateLegPres2024>>>> = legPres2024Docs();

/** One chamber's districts added together (the 2024 president audit page). */
export function sumStateLegPres2024(districts: Record<string, StateLegPres2024> | undefined): StateLegPres2024ChamberSum {
  if (!districts) return null;
  const values = Object.values(districts);
  if (values.length === 0) return null;
  let demVotes = 0;
  let repVotes = 0;
  let totalVotes = 0;
  let counted = 0;
  for (const d of values) {
    if (d.demVotes == null || d.repVotes == null || d.totalVotes == null) continue;
    demVotes += d.demVotes;
    repVotes += d.repVotes;
    totalVotes += d.totalVotes;
    counted += 1;
  }
  if (counted === 0) return null;
  const demPct = (demVotes / totalVotes) * 100;
  const repPct = (repVotes / totalVotes) * 100;
  return { districtCount: values.length, demVotes, repVotes, totalVotes, margin: repPct - demPct };
}
