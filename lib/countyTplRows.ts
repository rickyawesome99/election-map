import "server-only";
import fs from "node:fs";
import { join } from "node:path";

// County TPL's State Legislature and Statewide offices rows (adopted 2026-12-20, parity with State TPL), precomputed
// by scripts/buildCountyTplRows.ts (npm run county-tpl-rows; part of the prebuild / predev chain, after
// chamber-margins) into data/generated/county-tpl-rows.json from lib/countyLegRows.ts.
//
// Built ahead of time because the legislature row sums precinct returns (public/precincts/results), which no server
// bundle may carry. The rows hold no environment: calculateCountyModel (lib/tplCompute.ts) takes it off with the
// current fit, from each row's environment years and their shares.
//
// The path is spelled out (not passed through a helper) so Vercel's file tracing includes the file.

export type CountyTplRowData = {
  type: "L" | "X";
  year: number;
  /** R − D, points: the row's margin before strips (L: contested part as cast, unopposed part estimated). */
  raw: number;
  /** Incumbency and money strips (L: the contributing seats', on the contested part; X: the races' incumbency). */
  inc: number;
  ff: number;
  /** Environment years and their shares (an unopposed part with no gap to borrow keeps its presidential year's). */
  env: [number, number][];
  /** Aggregation weight (X: n / (n + STATEWIDE_ROW_K)). */
  weight: number;
  /** L: share of the row's votes cast in Democrat-v-Republican seats (0 = estimated whole). */
  contested?: number;
  /** X: the races as [race id, the county's own margin]; labels and incumbency come from lib/statewideTplRow.ts. */
  races?: [string, number][];
};

export type CountyTplRowsFile = { generatedAt: string; counties: Record<string, CountyTplRowData[]> };

const FILE = join(process.cwd(), "data", "generated", "county-tpl-rows.json");

let cache: { mtimeMs: number; data: CountyTplRowsFile } | null = null;

function load(): CountyTplRowsFile {
  let mtimeMs: number;
  try {
    mtimeMs = fs.statSync(FILE).mtimeMs;
  } catch {
    throw new Error(`${FILE} is missing: run \`npm run county-tpl-rows\` (the prebuild/predev step) first.`);
  }
  if (cache?.mtimeMs !== mtimeMs) cache = { mtimeMs, data: JSON.parse(fs.readFileSync(FILE, "utf8")) as CountyTplRowsFile };
  return cache.data;
}

/** A county's precomputed State Legislature and Statewide offices rows (empty when it has none). */
export function countyTplRowData(fips: string): CountyTplRowData[] {
  return load().counties[fips] ?? [];
}
