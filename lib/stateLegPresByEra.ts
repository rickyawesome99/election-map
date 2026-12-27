import "server-only";
// Presidential votes (2016, 2020, 2024) inside every state legislative district, on the lines of
// EVERY map era - the current map ("current") and each superseded era, keyed by the vintage used
// in data/stateLegHistoricalMaps.ts. Read from data/standard/district/ (stores leg_pres_era_{era};
// lib/standard/districtFiles.ts); the figures come from scripts/build-state-leg-pres-by-era.py
// (Dave's Redistricting 2020-VTD election data, area-apportioned onto each era's district polygons).
//
// SERVER-ONLY: this table is several megabytes. Pages read per-chamber slices instead.
//
// The 2024 figure on the CURRENT map is also in lib/stateLegPres2024.ts, precinct-exact; keep
// using that one for display. This table's 2024-on-current cell exists so the overlay's error can
// be measured against it (/audit/state-leg-results) and so every era is computed the same way.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { stateLegDistricts, type Chamber } from "@/data/stateLegDistricts";
import { legPresByEraDocs, legPresOwnDocs } from "@/lib/standard/districtFiles";

export type PresByEraVote = {
  demVotes: number;
  repVotes: number;
  othVotes: number;
  totalVotes: number;
  demPct: number;
  repPct: number;
  /** + = R advantage, share of the full total (matches lib/colorScale.ts). */
  margin: number;
};

export type StateLegPresByEraDistrict = {
  /** 2020 Census population inside the district polygon (DRA T_20_CENS, area-apportioned). */
  pop2020: number;
  /** Share of the district's presidential votes that came through VTDs split by its lines. */
  splitPct: number;
  "2016"?: PresByEraVote;
  "2020"?: PresByEraVote;
  "2024"?: PresByEraVote;
  /** Years whose figure is a sum of that year's own precincts, not the overlay (store leg_pres_own). */
  fromPrecincts?: string[];
  /** An overlay district (a New Hampshire floterial): the sum of these base districts, current map only. */
  overlayOf?: string[];
};

/** Era key: "current", or the boundary-file vintage as a string ("2020", "2022"). */
export type StateLegPresByEra = Record<string, Record<string, StateLegPresByEraDistrict>>;

type Overlay = { number: string; overlay?: boolean; components?: string[] };

// An overlay district has no polygon, so the overlay of votes onto district shapes never reaches it:
// its figures are the sum of the base districts it covers. Added after an era's own districts.
function recombineOverlays(era: Record<string, StateLegPresByEraDistrict>, districts: Overlay[]): void {
  for (const d of districts) {
    if (!d.overlay || !d.components?.length || era[d.number]) continue;
    const parts = d.components.map((k) => era[k]).filter(Boolean);
    if (parts.length !== d.components.length) continue;
    const rec: StateLegPresByEraDistrict = { pop2020: 0, splitPct: 0, overlayOf: d.components };
    for (const p of parts) { rec.pop2020 += p.pop2020 ?? 0; rec.splitPct = Math.max(rec.splitPct, p.splitPct ?? 0); }
    for (const y of ["2016", "2020", "2024"] as const) {
      if (!parts.every((p) => p[y])) continue;
      const v = { demVotes: 0, repVotes: 0, othVotes: 0, totalVotes: 0 };
      for (const p of parts) { v.demVotes += p[y]!.demVotes; v.repVotes += p[y]!.repVotes; v.othVotes += p[y]!.othVotes; v.totalVotes += p[y]!.totalVotes; }
      if (v.totalVotes === 0) continue;
      rec[y] = { ...v, demPct: +((100 * v.demVotes) / v.totalVotes).toFixed(1), repPct: +((100 * v.repVotes) / v.totalVotes).toFixed(1), margin: +((100 * (v.repVotes - v.demVotes)) / v.totalVotes).toFixed(1) };
    }
    era[d.number] = rec;
  }
}

function build(): Record<string, Partial<Record<Chamber, StateLegPresByEra>>> {
  // New Hampshire's House floterials on its 2012 to 2020 map (the roster only lists today's)
  const nh2012 = JSON.parse(readFileSync(join(process.cwd(), "data-entry", "state-leg-district-structure", "nh_house_2012.json"), "utf8")) as { floterials: Record<string, { components: string[] }> };
  const eraOverlays: Record<string, Overlay[]> = { "NH|house|2020": Object.entries(nh2012.floterials).map(([number, f]) => ({ number, overlay: true, components: f.components })) };
  // the documents are shared with other readers: an era that gains overlays is copied first
  const out: Record<string, Partial<Record<Chamber, StateLegPresByEra>>> = {};
  const own = legPresOwnDocs();
  for (const [abbr, doc] of Object.entries(legPresByEraDocs() as Record<string, Partial<Record<Chamber, StateLegPresByEra>>>)) {
    out[abbr] = {};
    for (const chamber of ["house", "senate"] as const) {
      if (!doc[chamber]) continue;
      const eras: StateLegPresByEra = { ...doc[chamber] };
      // 2016 and 2020 from that year's own precincts where the store holds the chamber: it ranks above the overlay (data/edits/district_stores.csv)
      for (const [era, rows] of Object.entries(own[abbr]?.[chamber] ?? {})) {
        if (!eras[era]) continue;
        const next = { ...eras[era] };
        for (const [key, d] of Object.entries(rows)) {
          if (!next[key]) continue;
          for (const y of ["2016", "2020"] as const) { // 2020 added 2026-12-26 (North Carolina's Senate, from the State Board's precinct-sorted files)
            const v = d[y];
            if (!v) continue;
            next[key] = { ...next[key], [y]: { demVotes: v.demVotes, repVotes: v.repVotes, othVotes: v.othVotes ?? 0, totalVotes: v.totalVotes, demPct: v.demPct, repPct: v.repPct, margin: v.margin }, fromPrecincts: [...(next[key].fromPrecincts ?? []), y] };
          }
        }
        eras[era] = next;
      }
      const roster = ((stateLegDistricts[abbr]?.[chamber] ?? []) as Overlay[]).filter((d) => d.overlay);
      if (eras.current && roster.length) recombineOverlays((eras.current = { ...eras.current }), roster);
      for (const key of Object.keys(eras)) { const list = eraOverlays[`${abbr}|${chamber}|${key}`]; if (list) recombineOverlays((eras[key] = { ...eras[key] }), list); }
      out[abbr][chamber] = eras;
    }
  }
  return out;
}

// state abbreviation -> chamber -> era -> district key
export const stateLegPresByEra: Record<string, Partial<Record<Chamber, StateLegPresByEra>>> = build();
