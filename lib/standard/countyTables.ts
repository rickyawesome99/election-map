import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { readParquetSync } from "./parquetSync";
import { parseCsv, type Row } from "./tables";

// The county results of data/standard/: county/{year}.parquet and the side tables beside them.
// Every path is a string literal, one readFileSync per file (see ./tables.ts for why).

// A year after 2026 has a file once rows of that year are accepted; until then its read gives null and it is not listed.
function maybe<T>(read: () => T): T | null {
  try { return read(); } catch { return null; }
}

function bytes(year: number): Uint8Array | null {
  switch (year) {
    case 2008: return readFileSync(join(process.cwd(), "data", "standard", "county", "2008.parquet"));
    case 2012: return readFileSync(join(process.cwd(), "data", "standard", "county", "2012.parquet"));
    case 2013: return readFileSync(join(process.cwd(), "data", "standard", "county", "2013.parquet"));
    case 2014: return readFileSync(join(process.cwd(), "data", "standard", "county", "2014.parquet"));
    case 2015: return readFileSync(join(process.cwd(), "data", "standard", "county", "2015.parquet"));
    case 2016: return readFileSync(join(process.cwd(), "data", "standard", "county", "2016.parquet"));
    case 2017: return readFileSync(join(process.cwd(), "data", "standard", "county", "2017.parquet"));
    case 2018: return readFileSync(join(process.cwd(), "data", "standard", "county", "2018.parquet"));
    case 2019: return readFileSync(join(process.cwd(), "data", "standard", "county", "2019.parquet"));
    case 2020: return readFileSync(join(process.cwd(), "data", "standard", "county", "2020.parquet"));
    case 2021: return readFileSync(join(process.cwd(), "data", "standard", "county", "2021.parquet"));
    case 2022: return readFileSync(join(process.cwd(), "data", "standard", "county", "2022.parquet"));
    case 2023: return readFileSync(join(process.cwd(), "data", "standard", "county", "2023.parquet"));
    case 2024: return readFileSync(join(process.cwd(), "data", "standard", "county", "2024.parquet"));
    case 2025: return readFileSync(join(process.cwd(), "data", "standard", "county", "2025.parquet"));
    case 2026: return readFileSync(join(process.cwd(), "data", "standard", "county", "2026.parquet"));
    case 2027: return maybe(() => readFileSync(join(process.cwd(), "data", "standard", "county", "2027.parquet")));
    case 2028: return maybe(() => readFileSync(join(process.cwd(), "data", "standard", "county", "2028.parquet")));
    case 2029: return maybe(() => readFileSync(join(process.cwd(), "data", "standard", "county", "2029.parquet")));
    case 2030: return maybe(() => readFileSync(join(process.cwd(), "data", "standard", "county", "2030.parquet")));
    case 2031: return maybe(() => readFileSync(join(process.cwd(), "data", "standard", "county", "2031.parquet")));
    case 2032: return maybe(() => readFileSync(join(process.cwd(), "data", "standard", "county", "2032.parquet")));
    default: return null;
  }
}

export const COUNTY_YEARS: readonly number[] = [2008, 2012, 2013, 2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026, ...[2027, 2028, 2029, 2030, 2031, 2032].filter((y) => bytes(y) !== null)];

/** One year's county rows, column by column (row i of every column is one candidate's votes in one county). */
export type CountyColumns = {
  rows: number;
  race_id: string[]; round: string[]; place_id: string[]; candidate_id: string[]; candidate: string[];
  party: string[]; slot: string[]; votes: ArrayLike<number>; estimated: ArrayLike<boolean>; source: string[];
};
const cache = new Map<number, CountyColumns | null>();
export function countyColumns(year: number): CountyColumns | null {
  if (cache.has(year)) return cache.get(year)!;
  const b = bytes(year);
  let out: CountyColumns | null = null;
  if (b) {
    const { rows, columns } = readParquetSync(b);
    out = { rows, ...(columns as unknown as Omit<CountyColumns, "rows">) };
  }
  cache.set(year, out);
  return out;
}

const tables = new Map<string, Row[]>();
function table(name: string, read: () => string): Row[] {
  let t = tables.get(name);
  if (!t) {
    const [head, ...body] = parseCsv(read());
    t = body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""])));
    tables.set(name, t);
  }
  return t;
}
/** A figure a county file holds that the rows do not give: store, race_id (or the year), round, place_id, field, on_file, from_rows. */
export const countyCarriedRows = (): Row[] => table("carried", () => readFileSync(join(process.cwd(), "data", "standard", "county", "carried_figures.csv"), "utf8"));
/** What each county file held: store, year, state, race_id, round, counties. */
export const countyFileRows = (): Row[] => table("files", () => readFileSync(join(process.cwd(), "data", "standard", "county", "files.csv"), "utf8"));
export const housePieceRows = (): Row[] => table("pieces", () => readFileSync(join(process.cwd(), "data", "standard", "county", "house_pieces.csv"), "utf8"));
export const houseCountyNoteRows = (): Row[] => table("notes", () => readFileSync(join(process.cwd(), "data", "standard", "county", "house_county_notes.csv"), "utf8"));
export const countyFirstRoundRows = (): Row[] => table("first_rounds", () => readFileSync(join(process.cwd(), "data", "standard", "county", "first_rounds.csv"), "utf8"));
/** The candidates of each first count as its file lists them: old_key, position, name, party, votes, candidate (the name on the rows). */
export const countyFirstRoundCandidateRows = (): Row[] => table("first_round_candidates", () => readFileSync(join(process.cwd(), "data", "standard", "county", "first_round_candidates.csv"), "utf8"));
