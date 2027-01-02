import "server-only";
// The 2012 presidential vote on the district lines each chamber's 2012-2015 elections were run on,
// read from data/standard/district/ (lib/standard/districtFiles.ts), in the stores' rank
// (data/edits/district_stores.csv): that year's own precincts (leg_pres_own), then the count by district
// Daily Kos Elections published (leg_pres2012_published), then the area overlay (leg_pres2012_era).
// state -> chamber -> map era (the keys of lib/stateLegPresByEra.ts; an era is the one lib/stateLegWar.ts
// reads for the election year) -> district code -> [margin (R - D, points of the total vote), two-party votes].
//
// The overlay's 2012 "Total" is the two-party vote, so a margin on it runs a little wide of the site's
// margins, which are shares of every vote cast. Each state's overlay margins are scaled by its certified
// two-party share of the total vote, the same for every district of the state
// (scripts/project2012/build-state-leg-pres-2012-by-era.py). The other two stores carry the other votes.
import { presPastResults } from "@/lib/raceData";
import { legPres2012ByEraDocs, legPres2012PublishedDocs, legPresOwnDocs } from "@/lib/standard/districtFiles";

type Doc = Record<string, Record<string, Record<string, Record<string, [number, number]>>>>;
const counted = (v: { demVotes: number; repVotes: number; totalVotes: number }): [number, number] =>
  [Number((100 * (v.repVotes - v.demVotes) / v.totalVotes).toFixed(1)), v.demVotes + v.repVotes];

function build(): Doc {
  const out: Doc = {};
  const overlay = legPres2012ByEraDocs(), published = legPres2012PublishedDocs(), own = legPresOwnDocs();
  for (const st of [...new Set([...Object.keys(overlay), ...Object.keys(published)])].sort()) {
    const cert = presPastResults[st]?.find((r) => r.year === 2012);
    const share = cert && cert.totalVotes ? ((cert.demVotes ?? 0) + (cert.repVotes ?? 0)) / cert.totalVotes : 1;
    out[st] = {};
    for (const chamber of ["house", "senate"] as const) {
      const eras = new Set([...Object.keys(overlay[st]?.[chamber] ?? {}), ...Object.keys(published[st]?.[chamber] ?? {})]);
      if (!eras.size) continue;
      out[st][chamber] = {};
      for (const era of [...eras].sort()) {
        const rows: Record<string, [number, number]> = (out[st][chamber][era] = {});
        for (const [code, e] of Object.entries(overlay[st]?.[chamber]?.[era] ?? {})) {
          const twoParty = (e.othVotes ?? 0) <= 0.002 * e.totalVotes;
          rows[code] = [Number((100 * (e.repVotes - e.demVotes) / e.totalVotes * (twoParty ? share : 1)).toFixed(1)), e.totalVotes];
        }
        for (const [code, d] of Object.entries(published[st]?.[chamber]?.[era] ?? {})) {
          const v = d["2012"];
          if (v && v.totalVotes) rows[code] = counted(v);
        }
        // that year's own precincts rank first where the store holds the chamber
        for (const [code, d] of Object.entries(own[st]?.[chamber]?.[era] ?? {})) {
          const v = d["2012"];
          if (v && rows[code] && v.totalVotes) rows[code] = counted(v);
        }
      }
    }
  }
  return out;
}

export const stateLegPres2012ByEra: Doc = build();
