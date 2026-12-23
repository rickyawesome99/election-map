import "server-only";
import fs from "node:fs";
import { join } from "node:path";
import { parquetReadObjects } from "hyparquet";
import { compressors } from "hyparquet-compressors";
import { codeRows, countyRows, districtRows, countyDistrictRows, candidateRows, candidateAliasRows } from "./tables";

export { parseCsv, standardRaces, standardTotals } from "./tables";

// The Parquet results of data/standard/ (county, district, precinct) and the typed lists.
//
// NOT YET FOR PAGES: the Parquet paths below are computed (year, state), and Next's file tracing
// ships the whole repository with any route that imports a module reading a computed path
// (Vercel's 250 MB limit). Until phases 3 to 5 settle how those files are reached, a page imports
// ./tables (CSV, literal paths) or ./records, never this file.

// STANDARD_DIR points the Parquet readers at a staged build (.standard-work/build).
const DIR = process.env.STANDARD_DIR ?? join(process.cwd(), "data", "standard");

// ── Lists ────────────────────────────────────────────────────────────────────

export type StandardCode = { kind: string; code: string; state: string; label: string; note: string };
export const standardCodes = (): StandardCode[] => codeRows() as StandardCode[];

let labels: Map<string, string> | null = null;
/** The label of a code; for an office, the state's own name for it where it has one. */
export function codeLabel(kind: string, code: string, state = ""): string {
  if (!labels) {
    labels = new Map();
    for (const c of standardCodes()) labels.set(`${c.kind}|${c.code}|${c.state}`, c.label);
  }
  return (kind === "office" && state ? labels.get(`office_name|${code}|${state}`) : undefined) ?? labels.get(`${kind}|${code}|`) ?? code;
}

export type StandardCounty = { county_id: string; state: string; name: string; kind: string };
export const standardCounties = (): StandardCounty[] => countyRows() as StandardCounty[];

export type StandardDistrict = { district_id: string; map: number; state: string; office: string; number: string; seats: number | null; first_year: number; last_year: number | null };
let districts: StandardDistrict[] | null = null;
/** Every district on every map it has had. `last_year` null = the map in use now. */
export function standardDistricts(): StandardDistrict[] {
  districts ??= districtRows().map((r) => ({
    district_id: r.district_id, map: Number(r.map), state: r.state, office: r.office, number: r.number,
    seats: r.seats === "" ? null : Number(r.seats), first_year: Number(r.first_year), last_year: r.last_year === "" ? null : Number(r.last_year),
  }));
  return districts;
}

/** The map a state's districts for an office were on in an election year. */
export function districtMapFor(state: string, office: string, year: number): number | null {
  let best: number | null = null;
  for (const d of standardDistricts()) if (d.state === state && d.office === office && d.first_year <= year && (d.last_year == null || d.last_year >= year) && (best == null || d.map > best)) best = d.map;
  return best;
}

export type StandardCountyDistrict = { county_id: string; district_id: string; map: number; share: number };
let countyDistricts: StandardCountyDistrict[] | null = null;
export function standardCountyDistricts(): StandardCountyDistrict[] {
  countyDistricts ??= countyDistrictRows().map((r) => ({ county_id: r.county_id, district_id: r.district_id, map: Number(r.map), share: Number(r.share) }));
  return countyDistricts;
}

// ── Candidates ───────────────────────────────────────────────────────────────

export type StandardCandidate = { candidate_id: string; name: string; states: string[]; first_year: number | null; last_year: number | null };
let candidates: Map<string, StandardCandidate> | null = null;
function candidateMap(): Map<string, StandardCandidate> {
  if (!candidates) {
    candidates = new Map();
    for (const r of candidateRows())
      candidates.set(r.candidate_id, { candidate_id: r.candidate_id, name: r.name, states: r.states ? r.states.split(" ") : [], first_year: r.first_year ? Number(r.first_year) : null, last_year: r.last_year ? Number(r.last_year) : null });
  }
  return candidates;
}
/** One person: the id is the page address, the name is the only one the site shows. */
export const standardCandidate = (id: string): StandardCandidate | null => candidateMap().get(id) ?? null;
export const standardCandidates = (): StandardCandidate[] => [...candidateMap().values()];

let aliases: Map<string, string> | null = null;
/** The current id an earlier page address leads to, or null. */
export function candidateAlias(oldId: string): string | null {
  if (!aliases) aliases = new Map(candidateAliasRows().map((r) => [r.old_id, r.candidate_id]));
  return aliases.get(oldId) ?? null;
}

// ── Results (Parquet) ────────────────────────────────────────────────────────

export type StandardLevel = "county" | "district" | "precinct" | "precinct_converted";
export type StandardResultRow = {
  race_id: string; round: string; place_id: string; map?: number; candidate_id: string; candidate: string;
  party: string; slot: string; votes: number | null; estimated: boolean; source: string; mode?: string;
};

const parquetCache = new Map<string, Promise<Record<string, unknown>[]>>();
async function parquet(file: string, columns?: string[]): Promise<Record<string, unknown>[]> {
  const key = columns ? `${file}|${columns.join(",")}` : file;
  let p = parquetCache.get(key);
  if (!p) {
    p = (async () => {
      const buf = fs.readFileSync(file);
      const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
      return (await parquetReadObjects({ file: ab, columns, compressors })) as Record<string, unknown>[];
    })();
    parquetCache.set(key, p);
  }
  return p;
}

/** The file a level's results for a year (and, for precincts, a state) are in. */
export function standardResultsPath(level: StandardLevel, year: number, state?: string): string {
  if (level === "county") return join(DIR, "county", `${year}.parquet`);
  if (level === "district") return join(DIR, "district", `${year}.parquet`);
  if (!state) throw new Error(`${level} results are stored per state: pass the state`);
  return level === "precinct" ? join(DIR, "precinct", String(year), `${state}.parquet`) : join(DIR, "precinct_converted", String(year), `${state}.parquet`);
}

/** One year of a level's results, or [] when the standard has no file for it yet. */
export async function standardResults(level: StandardLevel, year: number, state?: string, columns?: string[]): Promise<StandardResultRow[]> {
  const file = standardResultsPath(level, year, state);
  if (!fs.existsSync(file)) return [];
  return (await parquet(file, columns)) as unknown as StandardResultRow[];
}
