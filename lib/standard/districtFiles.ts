import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { FIPS_TO_STATE } from "@/lib/fips";
import { districtCarriedRows, districtChoiceRows, districtColumns, districtFamily, districtFileRows, districtFormatRows } from "./districtTables";
import { raceAliasRows, type Row } from "./tables";
import { fromSnapshot } from "./snapshot";

// By-district results as rows of the by-district files the site read before the standard, built from
// data/standard/district/: each function hands a loader the rows it read from data-entry/, in the same
// columns. `npm run standard:verify-ts` compares them with those files.
//
// One store is one file family (scripts/standard/district.py). A cell is one race in one district on
// one map from one store: its D, R and other votes are rows of district/{year}.parquet. A file's other
// columns are printed from the votes by the family's rule (district/formats.csv); where the file's text
// is not that, it is in district/carried/{family}.csv and is handed back as filed.

export type DistrictCell = { race: string; round: string; place: string; map: string; d: number | null; r: number | null; o: number | null; estimated: boolean };

const byYear = new Map<number, Map<string, DistrictCell[]>>();
function yearCells(year: number): Map<string, DistrictCell[]> {
  let out = byYear.get(year);
  if (out) return out;
  out = new Map();
  const c = districtColumns(year);
  if (c) {
    let last = "", cell: DistrictCell | null = null;
    for (let i = 0; i < c.rows; i++) {
      const key = `${c.source[i]}|${c.race_id[i]}|${c.round[i]}|${c.map[i]}|${c.place_id[i]}`;
      if (key !== last) {
        last = key;
        cell = { race: c.race_id[i], round: c.round[i], place: c.place_id[i], map: c.map[i], d: null, r: null, o: null, estimated: Boolean(c.estimated[i]) };
        (out.get(c.source[i]) ?? out.set(c.source[i], []).get(c.source[i])!).push(cell);
      }
      if (c.slot[i] === "D") cell!.d = c.votes[i];
      else if (c.slot[i] === "R") cell!.r = c.votes[i];
      else cell!.o = (cell!.o ?? 0) + c.votes[i];
    }
  }
  byYear.set(year, out);
  return out;
}

let storeYears: Map<string, number[]> | null = null;
/** Every cell of one store, by election year, then race, round, map and district. */
export function districtCells(store: string): DistrictCell[] {
  if (!storeYears) {
    storeYears = new Map();
    for (const f of districtFileRows()) {
      const ys = storeYears.get(f.store) ?? storeYears.set(f.store, []).get(f.store)!;
      if (!ys.includes(Number(f.year))) ys.push(Number(f.year));
    }
    for (const ys of storeYears.values()) ys.sort((a, b) => a - b);
  }
  let out = storeCells.get(store);
  if (!out) {
    out = (storeYears.get(store) ?? []).flatMap((y) => yearCells(y).get(store) ?? []);
    // a file row with no votes (shares only) has no rows: it exists as carried figures alone
    const seen = new Set(out.map((c) => `${c.race}|${c.round}|${c.place}|${c.map}`));
    for (const k of carried(store)?.keys() ?? []) {
      const [race, round, place, map] = k.split("|");
      if (!place || seen.has(`${race}|${round}|${place}|${map}`)) continue;
      seen.add(`${race}|${round}|${place}|${map}`);
      out.push({ race, round, place, map, d: null, r: null, o: null, estimated: false });
    }
    storeCells.set(store, out);
  }
  return out;
}
const storeCells = new Map<string, DistrictCell[]>();
/** The stores on file, each once. */
export function districtStores(): string[] {
  districtCells("");
  return [...storeYears!.keys()];
}

const carriedIndex = new Map<string, Map<string, Map<string, string>>>();
function carried(store: string): Map<string, string> | undefined {
  const family = districtFamily(store);
  if (!family) return undefined;
  let stores = carriedIndex.get(family);
  if (!stores) {
    stores = new Map();
    for (const r of districtCarriedRows(family)) (stores.get(r.store) ?? stores.set(r.store, new Map()).get(r.store)!).set(`${r.race_id}|${r.round}|${r.place_id}|${r.map}|${r.field}`, r.on_file);
    carriedIndex.set(family, stores);
  }
  return stores.get(store);
}
/** A figure the file holds as text that the rows do not give; undefined when the rows give it. */
export const districtCarried = (store: string, c: DistrictCell, field: string): string | undefined => carried(store)?.get(`${c.race}|${c.round}|${c.place}|${c.map}|${field}`);

let formats: Map<string, Map<string, [string, number]>> | null = null;
function rules(store: string): Map<string, [string, number]> | undefined {
  if (!formats) {
    formats = new Map();
    for (const f of districtFormatRows()) (formats.get(f.family) ?? formats.set(f.family, new Map()).get(f.family)!).set(f.column, [f.rule, Number(f.decimals)]);
  }
  const family = districtFamily(store);
  return family && formats.get(family);
}

/** A number as the files print it: rounded half away from zero at `dec` places, trailing zeros dropped (44.90 is 44.9). */
function fixed(v: number, dec: number): string {
  let t = v.toFixed(dec);
  if (t.includes(".")) t = t.replace(/0+$/, "").replace(/\.$/, "");
  return t === "-0" || t === "" ? "0" : t;
}

/** The total a file holds for a cell: its own figure where the sides do not add up to it, otherwise D + R + other. Null when the file has none. */
export function districtTotal(store: string, c: DistrictCell): number | null {
  const on = districtCarried(store, c, "total_votes");
  if (on !== undefined) return on === "" ? null : Number(on);
  return c.d === null || c.r === null || c.o === null ? null : c.d + c.r + c.o;
}

/**
 * The text of one column of a file row: as filed where carried, otherwise printed from the votes by the
 * family's rule. `shares` are the row's own printed D and R shares, for a margin the file takes from them.
 */
export function districtFigure(store: string, c: DistrictCell, col: string, shares?: { dem: string; rep: string }): string {
  const on = districtCarried(store, c, col);
  if (on !== undefined) return on;
  const rule = rules(store)?.get(col);
  if (!rule || c.d === null || c.r === null) return "";
  const [kind, dec] = rule, d = c.d, r = c.r, t = districtTotal(store, c);
  switch (kind) {
    case "dem_share": return t ? fixed(100 * d / t, dec) : "";
    case "rep_share": return t ? fixed(100 * r / t, dec) : "";
    case "rep_minus_dem_share": return t ? fixed(100 * r / t - 100 * d / t, dec) : "";
    case "dem_minus_rep_share": return t ? fixed(100 * d / t - 100 * r / t, dec) : "";
    case "rep_minus_dem_printed": return shares && shares.dem !== "" && shares.rep !== "" ? fixed(Number(shares.rep) - Number(shares.dem), dec) : "";
    case "rep_minus_dem_votes": return fixed(r - d, dec);
    case "other_votes": return t === null ? "" : fixed(t - d - r, dec);
    default: return "";
  }
}

const STATE_FIPS = new Map(Object.entries(FIPS_TO_STATE).map(([fips, s]) => [s.abbr, fips]));
const STATE_NAME = new Map(Object.values(FIPS_TO_STATE).map((s) => [s.abbr, s.name]));
/** "OH-house-15" -> state OH, number 15, the files' numeric id "3915" and name "OH-15". */
function house(place: string): { state: string; num: number; id: string; name: string } {
  const [state, , n] = place.split("-");
  const num = Number(n), two = String(num).padStart(2, "0");
  return { state, num, id: `${Number(STATE_FIPS.get(state))}${two}`, name: `${state}-${two}` };
}
const str = (v: number | null) => (v === null ? "" : String(v));
const cache = new Map<string, Row[]>();
/** Built once per process; a production build reads it from data/generated/standard-cache/district-file-{name}.json (./snapshot.ts). */
const once = (name: string, read: () => string, build: () => Row[]): Row[] => cache.get(name) ?? cache.set(name, fromSnapshot(`district-file-${name}`, read, build)).get(name)!;

/** The pair of printed shares and the margin of one cell, in the file's own text. */
function shareColumns(store: string, c: DistrictCell): { dem_pct: string; rep_pct: string; margin: string } {
  const dem_pct = districtFigure(store, c, "dem_pct"), rep_pct = districtFigure(store, c, "rep_pct");
  return { dem_pct, rep_pct, margin: districtFigure(store, c, "margin", { dem: dem_pct, rep: rep_pct }) };
}

/** house_statewide_results.csv's name for a race: "Senate", "Governor Special", "Senate Special (Runoff)". */
function raceLabel(race: string, round: string): string {
  const [, , office, ...kind] = race.split("-");
  const last = kind[kind.length - 1];
  return office[0].toUpperCase() + office.slice(1) + (last === "special" || last === "recall" ? " Special" : "") + (round === "runoff" ? " (Runoff)" : "");
}

/**
 * President, Senate and governor by congressional district on each year's own lines, as rows of
 * house_statewide_results.csv (votes without thousands separators). A 2012-2015 row built here rather
 * than published also has method, est_pct and method_source (statewide_by_cd_2012_2015/methods.csv).
 */
export function houseStatewideFileRows(): Row[] {
  return once("house_statewide", () => readFileSync(join(process.cwd(), "data", "generated", "standard-cache", "district-file-house_statewide.json"), "utf8"), () => districtCells("house_statewide").map((c) => {
    const S = "house_statewide", h = house(c.place);
    const row: Row = {
      district_id: h.id, district_name: districtCarried(S, c, "district_name") ?? h.name, state_abbr: h.state, state_name: STATE_NAME.get(h.state) ?? "",
      year: c.race.slice(0, 4), race: districtCarried(S, c, "race") ?? raceLabel(c.race, c.round), ...shareColumns(S, c),
      dem_votes: str(c.d), rep_votes: str(c.r), vote_margin: districtFigure(S, c, "vote_margin"), total_votes: str(districtTotal(S, c)),
    };
    const method = districtCarried(S, c, "method");
    if (method !== undefined) Object.assign(row, { method, est_pct: districtCarried(S, c, "est_pct") ?? "", method_source: districtCarried(S, c, "method_source") ?? "" });
    return row;
  }));
}

/** President 2016, 2020 and 2024 on the 2026 lines, as rows of house_pres_2026_dist.csv (one per district). */
export function pres2026LinesFileRows(): Row[] {
  return once("pres_2026_lines", () => readFileSync(join(process.cwd(), "data", "generated", "standard-cache", "district-file-pres_2026_lines.json"), "utf8"), () => {
    const S = "pres_2026_lines", rows = new Map<string, Row>();
    for (const c of districtCells(S)) {
      const h = house(c.place), yy = c.race.slice(2, 4);
      const row = rows.get(c.place) ?? rows.set(c.place, { district_id: h.id, code: districtCarried(S, c, "code") ?? h.name, state: h.state, state_name: STATE_NAME.get(h.state) ?? "" }).get(c.place)!;
      row[`pres${yy}_total`] = str(districtTotal(S, c));
      row[`pres${yy}_dem`] = str(c.d);
      row[`pres${yy}_rep`] = str(c.r);
      row[`margin_20${yy}`] = districtFigure(S, c, "margin");
    }
    return [...rows.values()];
  });
}

function officeRows(store: "statewide_offices" | "gov_senate_2026", oldId: (race: string) => string): Row[] {
  return districtCells(store).map((c) => {
    const h = house(c.place);
    return {
      race_id: oldId(c.race), state: h.state, year: c.race.slice(0, 4), district_id: h.id, district_name: districtCarried(store, c, "district_name") ?? h.name,
      dem_votes: str(c.d), rep_votes: str(c.r), total_votes: str(districtTotal(store, c)), ...shareColumns(store, c),
      est_pct: districtCarried(store, c, "est_pct") ?? "", missing_pct: districtCarried(store, c, "missing_pct") ?? "", method: districtCarried(store, c, "method") ?? "",
    };
  });
}
/** The down-ballot statewide offices by congressional district, as rows of statewide/statewide_district_results.csv. */
export function statewideDistrictFileRows(): Row[] {
  return once("statewide_offices", () => readFileSync(join(process.cwd(), "data", "generated", "standard-cache", "district-file-statewide_offices.json"), "utf8"), () => {
    const old = new Map<string, string>();
    for (const a of raceAliasRows()) if (a.kind === "statewide race id") old.set(a.race_id, a.old_id);
    return officeRows("statewide_offices", (race) => old.get(race) ?? "");
  });
}
/** Governor and Senate 2026 by congressional district, as rows of statewide/gov_senate_district_results_2026.csv. */
export function govSenate2026DistrictFileRows(): Row[] {
  return once("gov_senate_2026", () => readFileSync(join(process.cwd(), "data", "generated", "standard-cache", "district-file-gov_senate_2026.json"), "utf8"), () => officeRows("gov_senate_2026", (race) => {
    const [year, state, office, kind] = race.split("-");
    return `${office}${kind === "special" ? "-special" : ""}-${state}-${year}`;
  }));
}

/** President on each House map, as rows of pres_by_boundary_vintage.csv. */
export function presByVintageFileRows(): Row[] {
  return once("pres_by_vintage", () => readFileSync(join(process.cwd(), "data", "generated", "standard-cache", "district-file-pres_by_vintage.json"), "utf8"), () => districtStores().filter((s) => s.startsWith("pres_by_vintage_")).sort().flatMap((store) => districtCells(store).map((c) => {
    const h = house(c.place);
    return {
      boundary_year: store.slice(-4), district_id: h.id, district_name: districtCarried(store, c, "district_name") ?? h.name, pres_year: c.race.slice(0, 4), ...shareColumns(store, c),
      dem_votes: str(c.d), rep_votes: str(c.r), total_votes: str(districtTotal(store, c)), source: districtCarried(store, c, "source") ?? "",
    };
  })));
}

/**
 * President on each House map with one figure per district: where the vintage file shares a district (same
 * election, same map) with a store ranked above it (data/standard/district/choices.csv), the row takes that
 * store's votes, so a map that did not change between two files gives no difference between them. Same columns as
 * presByVintageFileRows; shares and margin are printed from the votes by the vintage file's own rule.
 */
export function presByVintageChosenRows(): Row[] {
  return once("pres_by_vintage_chosen", () => readFileSync(join(process.cwd(), "data", "generated", "standard-cache", "district-file-pres_by_vintage_chosen.json"), "utf8"), () => {
    const keyOf = (c: DistrictCell) => `${c.race}|${c.round}|${c.place}|${c.map}`;
    const chosen = new Map<string, string>();
    for (const r of districtChoiceRows()) if (!r.chosen.startsWith("pres_by_vintage_")) chosen.set(`${r.race_id}|${r.round}|${r.place_id}|${r.map}`, r.chosen);
    const cellsOf = new Map<string, Map<string, DistrictCell>>();
    const find = (store: string, key: string) => (cellsOf.get(store) ?? cellsOf.set(store, new Map(districtCells(store).map((c) => [keyOf(c), c]))).get(store)!).get(key);
    return districtStores().filter((s) => s.startsWith("pres_by_vintage_")).sort().flatMap((store) => districtCells(store).map((c) => {
      const h = house(c.place), from = chosen.get(keyOf(c)), other = from ? find(from, keyOf(c)) : undefined;
      const t = other && from ? districtTotal(from, other) : null;
      const taken = other && other.d !== null && other.r !== null && t ? { d: other.d, r: other.r, t } : null;
      return {
        boundary_year: store.slice(-4), district_id: h.id, district_name: districtCarried(store, c, "district_name") ?? h.name, pres_year: c.race.slice(0, 4),
        ...(taken ? { dem_pct: fixed(100 * taken.d / taken.t, 2), rep_pct: fixed(100 * taken.r / taken.t, 2), margin: fixed(100 * taken.r / taken.t - 100 * taken.d / taken.t, 2) } : shareColumns(store, c)),
        dem_votes: str(taken ? taken.d : c.d), rep_votes: str(taken ? taken.r : c.r), total_votes: str(taken ? taken.t : districtTotal(store, c)), source: taken ? from! : districtCarried(store, c, "source") ?? "",
      };
    }));
  });
}

/** The Downballot's president by district on one House map ("2012", "2016", "2018", "2020", "2024"), as rows of pres_by_cd_downballot/pres_by_cd_{map}_lines.csv; "fl_2016" = pres_2012_fl_2016_lines.csv. */
export function downballotFileRows(lines: "2012" | "2016" | "2018" | "2020" | "2024" | "fl_2016"): Row[] {
  const store = lines === "fl_2016" ? "pres_2012_fl_2016" : `downballot_${lines}`;
  return once(store, () => (store === "downballot_2012" ? readFileSync(join(process.cwd(), "data", "generated", "standard-cache", "district-file-downballot_2012.json"), "utf8") : store === "downballot_2016" ? readFileSync(join(process.cwd(), "data", "generated", "standard-cache", "district-file-downballot_2016.json"), "utf8") : store === "downballot_2018" ? readFileSync(join(process.cwd(), "data", "generated", "standard-cache", "district-file-downballot_2018.json"), "utf8") : store === "downballot_2020" ? readFileSync(join(process.cwd(), "data", "generated", "standard-cache", "district-file-downballot_2020.json"), "utf8") : store === "downballot_2024" ? readFileSync(join(process.cwd(), "data", "generated", "standard-cache", "district-file-downballot_2024.json"), "utf8") : readFileSync(join(process.cwd(), "data", "generated", "standard-cache", "district-file-pres_2012_fl_2016.json"), "utf8")), () => districtCells(store).map((c) => ({
    map: districtCarried(store, c, "map") ?? store.slice(-4), district: house(c.place).name, pres_year: c.race.slice(0, 4), ...shareColumns(store, c), dem_votes: str(c.d), rep_votes: str(c.r),
  })));
}

/** President on older lines from precinct joins, as rows of pres_on_old_lines_precinct.csv. */
export function presOldLinesFileRows(): Row[] {
  return once("pres_old_lines", () => readFileSync(join(process.cwd(), "data", "generated", "standard-cache", "district-file-pres_old_lines.json"), "utf8"), () => districtCells("pres_old_lines").map((c) => {
    const S = "pres_old_lines", h = house(c.place);
    return {
      state: h.state, boundary_year: districtCarried(S, c, "boundary_year") ?? c.map, pres_year: c.race.slice(0, 4), district_name: h.name,
      dem_votes: str(c.d), rep_votes: str(c.r), total_votes: str(districtTotal(S, c)), margin: districtFigure(S, c, "margin"),
      joined_share: districtCarried(S, c, "joined_share") ?? "", source: districtCarried(S, c, "source") ?? "",
    };
  }));
}

// ── President by state-legislative district ────────────────────────────────────────────────────
// The four file families of data-entry/state-leg-pres*/: one JSON document per state, chamber ->
// (map era ->) district -> figures. The documents come back as the files hold them, without "meta".

export type LegPresVote = { demVotes: number; repVotes: number; othVotes?: number; totalVotes: number; demPct: number; repPct: number; margin: number; estimated?: boolean; splitPct?: number };
type LegChamberKey = "house" | "senate";
/** "MN-state_house-12A" -> MN, house, "12A"; a named district's words are joined by "_" in the id. */
function legPlace(store: string, c: DistrictCell): { state: string; chamber: LegChamberKey; key: string } {
  const [state, office, ...rest] = c.place.split("-");
  // A district filed under the list's spelling of its name keeps the file's own key as a carried figure ("key").
  return { state, chamber: office === "state_senate" ? "senate" : "house", key: districtCarried(store, c, "key") ?? rest.join("-").replace(/_/g, " ") };
}
function legVote(store: string, c: DistrictCell, other: boolean): LegPresVote {
  const demPct = districtFigure(store, c, "demPct"), repPct = districtFigure(store, c, "repPct");
  const v: LegPresVote = { demVotes: c.d ?? 0, repVotes: c.r ?? 0, totalVotes: districtTotal(store, c) ?? 0, demPct: Number(demPct), repPct: Number(repPct), margin: Number(districtFigure(store, c, "margin", { dem: demPct, rep: repPct })) };
  if (other) v.othVotes = Number(districtFigure(store, c, "othVotes"));
  return v;
}
/** Builds chamber -> (era ->) district objects with the districts in the files' order: by key, as text. */
function inOrder<T>(entries: Map<string, T>): Record<string, T> {
  return Object.fromEntries([...entries].sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0)));
}
const docs = new Map<string, unknown>();
/** Built once per process; a production build reads it from data/generated/standard-cache/district-doc-{name}.json (./snapshot.ts). */
const docOnce = <T>(name: string, read: () => string, build: () => T): T => (docs.has(name) ? (docs.get(name) as T) : (docs.set(name, fromSnapshot(`district-doc-${name}`, read, build)), docs.get(name) as T));

/** President 2024 on today's legislative lines: state -> chamber -> district, as data-entry/state-leg-pres2024/{ST}.json. */
export function legPres2024Docs(): Record<string, Partial<Record<LegChamberKey, Record<string, LegPresVote>>>> {
  return docOnce("leg_pres2024", () => readFileSync(join(process.cwd(), "data", "generated", "standard-cache", "district-doc-leg_pres2024.json"), "utf8"), () => {
    const S = "leg_pres2024", found = new Map<string, Map<string, LegPresVote>>();
    for (const c of districtCells(S)) {
      const p = legPlace(S, c), v = legVote(S, c, false);
      if (c.estimated) v.estimated = true;
      (found.get(`${p.state}|${p.chamber}`) ?? found.set(`${p.state}|${p.chamber}`, new Map()).get(`${p.state}|${p.chamber}`)!).set(p.key, v);
    }
    const out: Record<string, Partial<Record<LegChamberKey, Record<string, LegPresVote>>>> = {};
    for (const k of [...found.keys()].sort()) { const [state, chamber] = k.split("|"); (out[state] ??= {})[chamber as LegChamberKey] = inOrder(found.get(k)!); }
    return out;
  });
}

export type LegPresEraDistrict = { pop2020?: number; splitPct?: number; "2012"?: LegPresVote; "2016"?: LegPresVote; "2020"?: LegPresVote; "2024"?: LegPresVote; overlayOf?: string[] };
type EraDocs<T> = Record<string, Partial<Record<LegChamberKey, Record<string, Record<string, T>>>>>;
function eraDocs<T>(family: string, add: (store: string, c: DistrictCell, at: T | undefined) => T): EraDocs<T> {
  const found = new Map<string, Map<string, T>>();
  for (const store of districtStores().filter((s) => s.startsWith(family + "_")).sort()) {
    const era = store.slice(family.length + 1);
    for (const c of districtCells(store)) {
      const p = legPlace(store, c), k = `${p.state}|${p.chamber}|${era}`;
      const m = found.get(k) ?? found.set(k, new Map()).get(k)!;
      m.set(p.key, add(store, c, m.get(p.key)));
    }
  }
  const out: EraDocs<T> = {};
  for (const k of [...found.keys()].sort()) { const [state, chamber, era] = k.split("|"); ((out[state] ??= {})[chamber as LegChamberKey] ??= {})[era] = inOrder(found.get(k)!); }
  return out;
}
function eraDistrict(store: string, c: DistrictCell, at: LegPresEraDistrict | undefined): LegPresEraDistrict {
  const d = at ?? {};
  const pop = districtCarried(store, c, "pop2020"), split = districtCarried(store, c, "splitPct");
  if (pop !== undefined) d.pop2020 = Number(pop);
  if (split !== undefined) d.splitPct = Number(split);
  d[c.race.slice(0, 4) as "2016"] = legVote(store, c, true);
  return d;
}
/** President 2016, 2020 and 2024 on every legislative map: state -> chamber -> era -> district, as data-entry/state-leg-pres-by-era/{ST}.json. */
export const legPresByEraDocs = (): EraDocs<LegPresEraDistrict> => docOnce("leg_pres_era", () => readFileSync(join(process.cwd(), "data", "generated", "standard-cache", "district-doc-leg_pres_era.json"), "utf8"), () => eraDocs<LegPresEraDistrict>("leg_pres_era", eraDistrict));
/** President 2012 and 2016 on that year's legislative lines, summed from that year's own precincts: state -> chamber -> era -> district -> year,
 *  as data-entry/state-leg-pres-own-precincts/{ST}.json. Ranked above the overlay (data/edits/district_stores.csv): lib/stateLegPresByEra.ts and
 *  lib/stateLegPres2012ByEra.ts take these figures where they exist. */
export const legPresOwnDocs = (): EraDocs<LegPresEraDistrict> => docOnce("leg_pres_own", () => readFileSync(join(process.cwd(), "data", "generated", "standard-cache", "district-doc-leg_pres_own.json"), "utf8"), () => eraDocs<LegPresEraDistrict>("leg_pres_own", (store, c, at) => {
  // a year's vote carries its own splitPct: the share that came from precincts filed under two districts (an estimate)
  const d = at ?? {}, v = legVote(store, c, true), split = districtCarried(store, c, "splitPct");
  if (split !== undefined) v.splitPct = Number(split);
  d[c.race.slice(0, 4) as "2016"] = v;
  return d;
}));
/** Cells the by-era files lack, as data-entry/state-leg-pres-redraw-extra/{ST}.json. */
export const legPresRedrawExtraDocs = (): EraDocs<LegPresEraDistrict> => docOnce("leg_pres_redraw_extra", () => readFileSync(join(process.cwd(), "data", "generated", "standard-cache", "district-doc-leg_pres_redraw_extra.json"), "utf8"), () => eraDocs<LegPresEraDistrict>("leg_pres_redraw_extra", eraDistrict));
/** President 2012 by legislative district as Daily Kos Elections published it, on the era of each 2012-2015 election,
 *  as data-entry/state-leg-pres-2012-published/{ST}.json. Ranked below leg_pres_own, above the overlay. */
export const legPres2012PublishedDocs = (): EraDocs<LegPresEraDistrict> => docOnce("leg_pres2012_published", () => readFileSync(join(process.cwd(), "data", "generated", "standard-cache", "district-doc-leg_pres2012_published.json"), "utf8"), () => eraDocs<LegPresEraDistrict>("leg_pres2012_published", (store, c, at) => {
  const d = at ?? {};
  d[c.race.slice(0, 4) as "2016"] = legVote(store, c, true);
  return d;
}));
/** President 2012 on the legislative lines of 2012 to 2015, as data-entry/state-leg-pres-2012-by-era/{ST}.json. */
export const legPres2012ByEraDocs = (): EraDocs<LegPresVote> => docOnce("leg_pres2012_era", () => readFileSync(join(process.cwd(), "data", "generated", "standard-cache", "district-doc-leg_pres2012_era.json"), "utf8"), () => eraDocs<LegPresVote>("leg_pres2012_era", (store, c) => {
  const v = legVote(store, c, true), split = districtCarried(store, c, "splitPct");
  if (split !== undefined) v.splitPct = Number(split);
  return v;
}));
