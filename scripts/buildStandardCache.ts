// npm run standard-cache (first in the prebuild chain after standard:check): writes
// data/generated/standard-cache/, the finished records lib/standard/ builds from data/standard/, as JSON a
// production build reads instead of rebuilding them on every module load (lib/standard/snapshot.ts).
//
// Build output only. Nothing here is a source: a change to results goes through data/standard/'s own
// route (docs/data-standard.md), and this cache is rewritten from it. next.config.ts deletes the folder
// when it no longer matches the seal or the code, so an old copy is never read.
process.env.STANDARD_CACHE = "write";

import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { STANDARD_CACHE_DIR, standardCacheFingerprint, writeFingerprint } from "./standard/cacheFingerprint";

async function main() {
  const t0 = performance.now();
  const root = process.cwd();
  const dir = join(root, ...STANDARD_CACHE_DIR);
  rmSync(dir, { recursive: true, force: true });

  const R = await import("@/lib/standard/records");
  const C = await import("@/lib/standard/countyRecords");
  const D = await import("@/lib/standard/districtFiles");
  const F = await import("@/lib/standard/countyFiles");
  const S = await import("@/lib/standard/specials");
  const W = await import("@/lib/standard/statewide");
  const X = await import("@/lib/standard/results2026");
  const { collectedSnapshots } = await import("@/lib/standard/snapshot");

  // Every cached record. A builder added to lib/standard/ with fromSnapshot must be called here too:
  // the check below fails the build when a production read would find no file.
  R.senatePastResults("AK", 2);
  R.presidentialPastResults();
  R.legislativeResults();
  R.pastFileRows("house");
  C.countyPresidentialResults();
  C.countyHouseResults();
  D.houseStatewideFileRows();
  D.pres2026LinesFileRows();
  D.statewideDistrictFileRows();
  D.govSenate2026DistrictFileRows();
  D.presByVintageFileRows();
  D.presByVintageChosenRows();
  for (const l of ["2012", "2016", "2018", "2020", "2024", "fl_2016"] as const) D.downballotFileRows(l);
  D.presOldLinesFileRows();
  D.legPres2024Docs();
  D.legPresByEraDocs();
  D.legPresRedrawExtraDocs();
  D.legPresOwnDocs();
  D.legPres2012ByEraDocs();
  D.legPres2012PublishedDocs();
  for (const s of ["house_pieces", "house_pieces_2012_2014", "house_pieces_2026"] as const) F.housePieceFileRows(s);
  F.statewideCountyFileRows();
  F.thirdCandidateFileRows();
  F.results2026CountyFileRows();
  F.specialCountyFileRows();
  S.standardSpecials();
  W.statewideRaceRows();
  X.results2026RaceRows();

  const records = collectedSnapshots();
  mkdirSync(dir, { recursive: true });
  let bytes = 0;
  const problems: string[] = [];
  for (const [name, value] of records) {
    const text = JSON.stringify(value);
    // A record that does not come back from JSON as it was built (a Map, undefined, NaN) would read differently from the cache.
    if (!isDeepStrictEqual(JSON.parse(text), value)) problems.push(`${name}: does not survive JSON unchanged`);
    writeFileSync(join(dir, `${name}.json`), text);
    bytes += text.length;
  }
  if (problems.length) {
    rmSync(dir, { recursive: true, force: true });
    throw new Error(`standard-cache: not written\n  ${problems.join("\n  ")}`);
  }
  writeFingerprint(root, standardCacheFingerprint(root), records.size);

  // Every literal read in lib/standard/ must name a file written here (a typo would quietly rebuild instead).
  const written = new Set([...records.keys()].map((n) => `${n}.json`));
  const named = new Set<string>();
  for (const f of ["records", "countyRecords", "districtFiles", "countyFiles", "specials", "statewide", "results2026"]) {
    const src = readFileSync(join(root, "lib", "standard", `${f}.ts`), "utf8");
    for (const m of src.matchAll(/"standard-cache", "([^"]+\.json)"/g)) named.add(m[1]);
  }
  const unread = [...named].filter((n) => !written.has(n));
  const unnamed = [...written].filter((n) => !named.has(n));
  if (unread.length || unnamed.length) {
    rmSync(dir, { recursive: true, force: true });
    throw new Error(`standard-cache: reads and files do not match\n  read but not written: ${unread.join(", ") || "none"}\n  written but never read: ${unnamed.join(", ") || "none"}`);
  }

  console.log(`Standard cache: ${records.size} records, ${(bytes / 1e6).toFixed(1)} MB in ${((performance.now() - t0) / 1000).toFixed(1)}s → data/generated/standard-cache/`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
