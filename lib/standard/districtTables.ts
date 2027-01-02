import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { readParquetSync } from "./parquetSync";
import { parseCsv, type Row } from "./tables";

// The by-district results of data/standard/: district/{year}.parquet and the side tables beside them.
// Every path is a string literal, one readFileSync per file (see ./tables.ts for why).

// A year after 2026 has a file once rows of that year are accepted; until then its read gives null and it is not listed.
function maybe<T>(read: () => T): T | null {
  try { return read(); } catch { return null; }
}

function bytes(year: number): Uint8Array | null {
  switch (year) {
    case 2008: return readFileSync(join(process.cwd(), "data", "standard", "district", "2008.parquet"));
    case 2012: return readFileSync(join(process.cwd(), "data", "standard", "district", "2012.parquet"));
    case 2013: return readFileSync(join(process.cwd(), "data", "standard", "district", "2013.parquet"));
    case 2014: return readFileSync(join(process.cwd(), "data", "standard", "district", "2014.parquet"));
    case 2015: return readFileSync(join(process.cwd(), "data", "standard", "district", "2015.parquet"));
    case 2016: return readFileSync(join(process.cwd(), "data", "standard", "district", "2016.parquet"));
    case 2017: return readFileSync(join(process.cwd(), "data", "standard", "district", "2017.parquet"));
    case 2018: return readFileSync(join(process.cwd(), "data", "standard", "district", "2018.parquet"));
    case 2019: return readFileSync(join(process.cwd(), "data", "standard", "district", "2019.parquet"));
    case 2020: return readFileSync(join(process.cwd(), "data", "standard", "district", "2020.parquet"));
    case 2021: return readFileSync(join(process.cwd(), "data", "standard", "district", "2021.parquet"));
    case 2022: return readFileSync(join(process.cwd(), "data", "standard", "district", "2022.parquet"));
    case 2023: return readFileSync(join(process.cwd(), "data", "standard", "district", "2023.parquet"));
    case 2024: return readFileSync(join(process.cwd(), "data", "standard", "district", "2024.parquet"));
    case 2025: return readFileSync(join(process.cwd(), "data", "standard", "district", "2025.parquet"));
    case 2026: return readFileSync(join(process.cwd(), "data", "standard", "district", "2026.parquet"));
    case 2027: return maybe(() => readFileSync(join(process.cwd(), "data", "standard", "district", "2027.parquet")));
    case 2028: return maybe(() => readFileSync(join(process.cwd(), "data", "standard", "district", "2028.parquet")));
    case 2029: return maybe(() => readFileSync(join(process.cwd(), "data", "standard", "district", "2029.parquet")));
    case 2030: return maybe(() => readFileSync(join(process.cwd(), "data", "standard", "district", "2030.parquet")));
    case 2031: return maybe(() => readFileSync(join(process.cwd(), "data", "standard", "district", "2031.parquet")));
    case 2032: return maybe(() => readFileSync(join(process.cwd(), "data", "standard", "district", "2032.parquet")));
    default: return null;
  }
}

export const DISTRICT_YEARS: readonly number[] = [2008, 2012, 2013, 2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026, ...[2027, 2028, 2029, 2030, 2031, 2032].filter((y) => bytes(y) !== null)];

/** One year's by-district rows, column by column: row i is one side's votes of one race in one district on one map, from one store. */
export type DistrictColumns = {
  rows: number;
  race_id: string[]; round: string[]; place_id: string[]; map: string[]; candidate_id: string[]; candidate: string[];
  party: string[]; slot: string[]; votes: ArrayLike<number>; estimated: ArrayLike<boolean>; source: string[];
};
const cache = new Map<number, DistrictColumns | null>();
export function districtColumns(year: number): DistrictColumns | null {
  if (cache.has(year)) return cache.get(year)!;
  const b = bytes(year);
  let out: DistrictColumns | null = null;
  if (b) {
    const { rows, columns } = readParquetSync(b);
    out = { rows, ...(columns as unknown as Omit<DistrictColumns, "rows">) };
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
/** The file families: a store is a family ("house_statewide") or a family and the lines it is on ("downballot_2018", "leg_pres_era_current"). */
export const DISTRICT_FAMILIES = ["downballot", "first_rounds", "gov_senate_2026", "house_statewide", "leg_pres2012_era", "leg_pres2012_published", "leg_pres2024", "leg_pres_era", "leg_pres_own", "leg_pres_redraw_extra", "pres_2012_fl_2016", "pres_2026_lines", "pres_by_vintage", "pres_old_lines", "statewide_offices"] as const;
export type DistrictFamily = (typeof DISTRICT_FAMILIES)[number];
const byLength = [...DISTRICT_FAMILIES].sort((x, y) => y.length - x.length);
export const districtFamily = (store: string): DistrictFamily | undefined => byLength.find((f) => store === f || store.startsWith(f + "_"));

function carriedText(family: DistrictFamily): string {
  switch (family) {
    case "downballot": return readFileSync(join(process.cwd(), "data", "standard", "district", "carried", "downballot.csv"), "utf8");
    case "first_rounds": return readFileSync(join(process.cwd(), "data", "standard", "district", "carried", "first_rounds.csv"), "utf8");
    case "gov_senate_2026": return readFileSync(join(process.cwd(), "data", "standard", "district", "carried", "gov_senate_2026.csv"), "utf8");
    case "house_statewide": return readFileSync(join(process.cwd(), "data", "standard", "district", "carried", "house_statewide.csv"), "utf8");
    case "leg_pres2012_era": return readFileSync(join(process.cwd(), "data", "standard", "district", "carried", "leg_pres2012_era.csv"), "utf8");
    case "leg_pres2012_published": return readFileSync(join(process.cwd(), "data", "standard", "district", "carried", "leg_pres2012_published.csv"), "utf8");
    case "leg_pres2024": return readFileSync(join(process.cwd(), "data", "standard", "district", "carried", "leg_pres2024.csv"), "utf8");
    case "leg_pres_era": return readFileSync(join(process.cwd(), "data", "standard", "district", "carried", "leg_pres_era.csv"), "utf8");
    case "leg_pres_own": return readFileSync(join(process.cwd(), "data", "standard", "district", "carried", "leg_pres_own.csv"), "utf8");
    case "leg_pres_redraw_extra": return readFileSync(join(process.cwd(), "data", "standard", "district", "carried", "leg_pres_redraw_extra.csv"), "utf8");
    case "pres_2012_fl_2016": return readFileSync(join(process.cwd(), "data", "standard", "district", "carried", "pres_2012_fl_2016.csv"), "utf8");
    case "pres_2026_lines": return readFileSync(join(process.cwd(), "data", "standard", "district", "carried", "pres_2026_lines.csv"), "utf8");
    case "pres_by_vintage": return readFileSync(join(process.cwd(), "data", "standard", "district", "carried", "pres_by_vintage.csv"), "utf8");
    case "pres_old_lines": return readFileSync(join(process.cwd(), "data", "standard", "district", "carried", "pres_old_lines.csv"), "utf8");
    case "statewide_offices": return readFileSync(join(process.cwd(), "data", "standard", "district", "carried", "statewide_offices.csv"), "utf8");
  }
}
/** A figure a by-district file holds that the rows do not give, one table per family: store, race_id, round, place_id, map, field, on_file, from_rows. */
export const districtCarriedRows = (family: DistrictFamily): Row[] => table(`carried/${family}`, () => carriedText(family));
/** Districts held by several stores and the one that holds the figure (data/edits/district_stores.csv): race_id, round, place_id, map, chosen, others, votes_differ, margin_gap. */
export const districtChoiceRows = (): Row[] => table("choices", () => readFileSync(join(process.cwd(), "data", "standard", "district", "choices.csv"), "utf8"));
/** What each by-district file held: store, file, year, rows. */
export const districtFileRows = (): Row[] => table("files", () => readFileSync(join(process.cwd(), "data", "standard", "district", "files.csv"), "utf8"));
/** How each file family prints a figure of the votes: family, column, rule, decimals. */
export const districtFormatRows = (): Row[] => table("formats", () => readFileSync(join(process.cwd(), "data", "standard", "district", "formats.csv"), "utf8"));
