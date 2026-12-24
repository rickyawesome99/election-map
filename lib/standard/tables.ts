import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// The CSV tables of data/standard/ (docs/data-standard.md): lists, races, certified totals.
//
// EVERY PATH HERE IS SPELLED OUT IN STRING LITERALS, one readFileSync per file. Next's file tracing
// cannot follow a path built from a variable or passed through a helper: it ships the whole
// repository with the route instead and the deploy fails Vercel's 250 MB limit. Do not add a
// function that takes a path or a folder. The Parquet results (computed paths) live in ./index.ts
// so that a page reading only these tables does not inherit them.

/** RFC 4180 rows: quoted fields may hold commas, quotes ("") and line breaks. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false; }
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n") { row.push(field); rows.push(row); row = []; field = ""; }
    else if (c !== "\r") field += c;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  return rows;
}

export type Row = Record<string, string>;
const cache = new Map<string, Row[]>();
/** Parses a table once per process. `text` is only called on the first use. */
function table(name: string, text: () => string): Row[] {
  let t = cache.get(name);
  if (!t) {
    const [head, ...body] = parseCsv(text().replace(/^\uFEFF/, ""));
    t = body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""])));
    cache.set(name, t);
  }
  return t;
}

// A year after 2026 has a file once a result of that year is accepted into the standard. Its path is spelled out
// below like the others (the tracing rule above); until the file exists the read gives null and the year is not listed.
function maybe<T>(read: () => T): T | null {
  try { return read(); } catch { return null; }
}
const LATER_YEARS = [2027, 2028, 2029, 2030, 2031, 2032];

function racesText(year: number): string | null {
  switch (year) {
    case 2012: return readFileSync(join(process.cwd(), "data", "standard", "races", "2012.csv"), "utf8");
    case 2013: return readFileSync(join(process.cwd(), "data", "standard", "races", "2013.csv"), "utf8");
    case 2014: return readFileSync(join(process.cwd(), "data", "standard", "races", "2014.csv"), "utf8");
    case 2015: return readFileSync(join(process.cwd(), "data", "standard", "races", "2015.csv"), "utf8");
    case 2016: return readFileSync(join(process.cwd(), "data", "standard", "races", "2016.csv"), "utf8");
    case 2017: return readFileSync(join(process.cwd(), "data", "standard", "races", "2017.csv"), "utf8");
    case 2018: return readFileSync(join(process.cwd(), "data", "standard", "races", "2018.csv"), "utf8");
    case 2019: return readFileSync(join(process.cwd(), "data", "standard", "races", "2019.csv"), "utf8");
    case 2020: return readFileSync(join(process.cwd(), "data", "standard", "races", "2020.csv"), "utf8");
    case 2021: return readFileSync(join(process.cwd(), "data", "standard", "races", "2021.csv"), "utf8");
    case 2022: return readFileSync(join(process.cwd(), "data", "standard", "races", "2022.csv"), "utf8");
    case 2023: return readFileSync(join(process.cwd(), "data", "standard", "races", "2023.csv"), "utf8");
    case 2024: return readFileSync(join(process.cwd(), "data", "standard", "races", "2024.csv"), "utf8");
    case 2025: return readFileSync(join(process.cwd(), "data", "standard", "races", "2025.csv"), "utf8");
    case 2026: return readFileSync(join(process.cwd(), "data", "standard", "races", "2026.csv"), "utf8");
    case 2027: return maybe(() => readFileSync(join(process.cwd(), "data", "standard", "races", "2027.csv"), "utf8"));
    case 2028: return maybe(() => readFileSync(join(process.cwd(), "data", "standard", "races", "2028.csv"), "utf8"));
    case 2029: return maybe(() => readFileSync(join(process.cwd(), "data", "standard", "races", "2029.csv"), "utf8"));
    case 2030: return maybe(() => readFileSync(join(process.cwd(), "data", "standard", "races", "2030.csv"), "utf8"));
    case 2031: return maybe(() => readFileSync(join(process.cwd(), "data", "standard", "races", "2031.csv"), "utf8"));
    case 2032: return maybe(() => readFileSync(join(process.cwd(), "data", "standard", "races", "2032.csv"), "utf8"));
    default: return null;
  }
}
function totalsText(year: number): string | null {
  switch (year) {
    case 2012: return readFileSync(join(process.cwd(), "data", "standard", "totals", "2012.csv"), "utf8");
    case 2013: return readFileSync(join(process.cwd(), "data", "standard", "totals", "2013.csv"), "utf8");
    case 2014: return readFileSync(join(process.cwd(), "data", "standard", "totals", "2014.csv"), "utf8");
    case 2015: return readFileSync(join(process.cwd(), "data", "standard", "totals", "2015.csv"), "utf8");
    case 2016: return readFileSync(join(process.cwd(), "data", "standard", "totals", "2016.csv"), "utf8");
    case 2017: return readFileSync(join(process.cwd(), "data", "standard", "totals", "2017.csv"), "utf8");
    case 2018: return readFileSync(join(process.cwd(), "data", "standard", "totals", "2018.csv"), "utf8");
    case 2019: return readFileSync(join(process.cwd(), "data", "standard", "totals", "2019.csv"), "utf8");
    case 2020: return readFileSync(join(process.cwd(), "data", "standard", "totals", "2020.csv"), "utf8");
    case 2021: return readFileSync(join(process.cwd(), "data", "standard", "totals", "2021.csv"), "utf8");
    case 2022: return readFileSync(join(process.cwd(), "data", "standard", "totals", "2022.csv"), "utf8");
    case 2023: return readFileSync(join(process.cwd(), "data", "standard", "totals", "2023.csv"), "utf8");
    case 2024: return readFileSync(join(process.cwd(), "data", "standard", "totals", "2024.csv"), "utf8");
    case 2025: return readFileSync(join(process.cwd(), "data", "standard", "totals", "2025.csv"), "utf8");
    case 2026: return readFileSync(join(process.cwd(), "data", "standard", "totals", "2026.csv"), "utf8");
    case 2027: return maybe(() => readFileSync(join(process.cwd(), "data", "standard", "totals", "2027.csv"), "utf8"));
    case 2028: return maybe(() => readFileSync(join(process.cwd(), "data", "standard", "totals", "2028.csv"), "utf8"));
    case 2029: return maybe(() => readFileSync(join(process.cwd(), "data", "standard", "totals", "2029.csv"), "utf8"));
    case 2030: return maybe(() => readFileSync(join(process.cwd(), "data", "standard", "totals", "2030.csv"), "utf8"));
    case 2031: return maybe(() => readFileSync(join(process.cwd(), "data", "standard", "totals", "2031.csv"), "utf8"));
    case 2032: return maybe(() => readFileSync(join(process.cwd(), "data", "standard", "totals", "2032.csv"), "utf8"));
    default: return null;
  }
}

/** One row per race held in a year. */
export const STANDARD_YEARS: readonly number[] = [2012, 2013, 2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026, ...LATER_YEARS.filter((y) => racesText(y) !== null)];


export function standardRaces(year: number): Row[] {
  return table(`races/${year}`, () => racesText(year) ?? "");
}
/** Certified votes per candidate per round, in the order the source lists them. */
export function standardTotals(year: number): Row[] {
  return table(`totals/${year}`, () => totalsText(year) ?? "");
}

/** The round the 2026 results file's own lines are filed under, by race: the general election, or the race's
 *  deciding round where it has no round of that name (a runoff, a ranked-choice count). */
export function results2026OwnRounds(): Map<string, string> {
  const out = new Map<string, string>();
  for (const r of standardRaces(2026)) out.set(r.race_id, r.deciding_round);
  for (const t of standardTotals(2026)) if (t.round === "general") out.set(t.race_id, "general");
  return out;
}
/** The round the 2026 county file's rows are filed under, by race: the file's own round where it has county rows,
 *  else the round that has them (Alaska's House counties are the first choices). */
export function results2026CountyRounds(c: { rows: number; race_id: string[]; round: string[] }): Map<string, string> {
  const own = results2026OwnRounds();
  const out = new Map<string, string>();
  for (let i = 0; i < c.rows; i++) {
    const id = c.race_id[i];
    const now = out.get(id);
    if (now === undefined || (now !== own.get(id) && c.round[i] === own.get(id))) out.set(id, c.round[i]);
  }
  return out;
}

export const raceAliasRows = (): Row[] => table("race_aliases", () => readFileSync(join(process.cwd(), "data", "standard", "race_aliases.csv"), "utf8"));
export const carriedFigureRows = (): Row[] => table("carried_figures", () => readFileSync(join(process.cwd(), "data", "standard", "races", "carried_figures.csv"), "utf8"));
export const chamberYearRows = (): Row[] => table("chamber_years", () => readFileSync(join(process.cwd(), "data", "standard", "races", "chamber_years.csv"), "utf8"));
export const specialDetailRows = (): Row[] => table("special_details", () => readFileSync(join(process.cwd(), "data", "standard", "races", "special_details.csv"), "utf8"));
export const sourceDetailRows = (): Row[] => table("source_details", () => readFileSync(join(process.cwd(), "data", "standard", "races", "source_details.csv"), "utf8"));
export const statewideFileRows = (): Row[] => table("statewide_file", () => readFileSync(join(process.cwd(), "data", "standard", "races", "statewide_file.csv"), "utf8"));
export const results2026FileRows = (): Row[] => table("results_2026_file", () => readFileSync(join(process.cwd(), "data", "standard", "races", "results_2026_file.csv"), "utf8"));

export const codeRows = (): Row[] => table("codes", () => readFileSync(join(process.cwd(), "data", "standard", "codes.csv"), "utf8"));
export const countyRows = (): Row[] => table("counties", () => readFileSync(join(process.cwd(), "data", "standard", "places", "counties.csv"), "utf8"));
export const districtRows = (): Row[] => table("districts", () => readFileSync(join(process.cwd(), "data", "standard", "places", "districts.csv"), "utf8"));
export const countyDistrictRows = (): Row[] => table("county_districts", () => readFileSync(join(process.cwd(), "data", "standard", "places", "county_districts.csv"), "utf8"));
export const candidateRows = (): Row[] => table("candidates", () => readFileSync(join(process.cwd(), "data", "standard", "candidates.csv"), "utf8"));
export const candidateSpellingRows = (): Row[] => table("candidate_spellings", () => readFileSync(join(process.cwd(), "data", "standard", "candidate_spellings.csv"), "utf8"));
/** The name a results row goes by on the site, in what is printed and in every join and calculation: the person's
 *  standard name (one per person, data/standard/candidates.csv). A line that is not a person on the list keeps the
 *  source's spelling. With STANDARD_NAMES=filed every row keeps the source's spelling: the comparison tools run that
 *  way, to check the tables against the source files. */
export const FILED_NAMES = process.env.STANDARD_NAMES === "filed";
export const shownName = (t: Row): string => (!FILED_NAMES && t.candidate_id && t.candidate ? t.candidate : t.name_as_filed);
export const candidateAliasRows = (): Row[] => table("candidate_aliases", () => readFileSync(join(process.cwd(), "data", "standard", "candidate_aliases.csv"), "utf8"));
