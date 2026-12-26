import "server-only";
// The 2012 presidential vote on the district lines each chamber's 2012-2015 elections were run on,
// read from data/standard/district/ (stores leg_pres2012_era_{era}; lib/standard/districtFiles.ts):
// state -> chamber -> map era (the keys of lib/stateLegPresByEra.ts) -> district code ->
// [margin (R - D, points of the total vote), two-party votes].
//
// The source's 2012 "Total" is the two-party vote (its later years carry the other votes too), so a
// margin on it runs a little wide of the site's margins, which are shares of every vote cast. Each
// state's margins are scaled by its certified two-party share of the total vote, the same for every
// district of the state (scripts/project2012/build-state-leg-pres-2012-by-era.py).
import { presPastResults } from "@/lib/raceData";
import { legPres2012ByEraDocs, legPresOwnDocs } from "@/lib/standard/districtFiles";

function build(): Record<string, Record<string, Record<string, Record<string, [number, number]>>>> {
  const out: Record<string, Record<string, Record<string, Record<string, [number, number]>>>> = {};
  const own = legPresOwnDocs();
  for (const [st, doc] of Object.entries(legPres2012ByEraDocs())) {
    const cert = presPastResults[st]?.find((r) => r.year === 2012);
    const share = cert && cert.totalVotes ? ((cert.demVotes ?? 0) + (cert.repVotes ?? 0)) / cert.totalVotes : 1;
    out[st] = {};
    for (const [chamber, eras] of Object.entries(doc)) {
      out[st][chamber] = {};
      for (const [era, rows] of Object.entries(eras ?? {})) {
        out[st][chamber][era] = {};
        for (const [code, e] of Object.entries(rows)) {
          const twoParty = (e.othVotes ?? 0) <= 0.002 * e.totalVotes;
          out[st][chamber][era][code] = [Number((100 * (e.repVotes - e.demVotes) / e.totalVotes * (twoParty ? share : 1)).toFixed(1)), e.totalVotes];
        }
        // 2012 from that year's own precincts where the store holds the chamber: it ranks above the overlay
        // (data/edits/district_stores.csv). Those figures carry the other votes, so the margin needs no scaling.
        for (const [code, d] of Object.entries(own[st]?.[chamber as "house" | "senate"]?.[era] ?? {})) {
          const v = d["2012"];
          if (v && out[st][chamber][era][code] && v.totalVotes) out[st][chamber][era][code] = [Number((100 * (v.repVotes - v.demVotes) / v.totalVotes).toFixed(1)), v.demVotes + v.repVotes];
        }
      }
    }
  }
  return out;
}

export const stateLegPres2012ByEra: Record<string, Record<string, Record<string, Record<string, [number, number]>>>> = build();
