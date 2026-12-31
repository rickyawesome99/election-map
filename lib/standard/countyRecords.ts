import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { countyCarriedRows, countyColumns, countyFileRows, houseCountyNoteRows } from "./countyTables";
import { countyRows, standardRaces, STANDARD_YEARS } from "./tables";
import { fromSnapshot } from "./snapshot";

// County results in the shapes the pages were written against (the four county data modules),
// built from data/standard/county/. Votes are summed from the rows; shares and margins are worked
// out here, never stored. A figure a county file held that its rows do not give comes from
// county/carried_figures.csv. `npm run standard:verify-ts` compares every value with the older modules.

export type CountyYearResult = {
  demVotes: number; repVotes: number; othVotes: number; totalVotes: number;
  demPct: number; repPct: number;
  /** R-positive (repPct - demPct). */
  margin: number;
};
export type HouseCountyYearResult = CountyYearResult & { samePartyNote?: string; votesKnown?: boolean; districts: number[] };
export type CountyEntry = { state: string; countyName: string; years: Record<number, CountyYearResult> };
export type SenateCountyEntry = CountyEntry & { specialYears: Record<number, CountyYearResult> };
export type HouseCountyEntry = { state: string; countyName: string; years: Record<number, HouseCountyYearResult> };

/**
 * Two decimals, as Python's round() gives them: the files these replace were written by Python
 * scripts. The two differ only on an exact tie (a value ending in exactly .125, .375, .625 or
 * .875), where Python takes the even hundredth and toFixed the larger.
 */
export function round2(x: number): number {
  const eighths = x * 8;
  if (Number.isInteger(eighths) && eighths % 2 !== 0) {
    const down = Math.floor(x * 100);
    return (down % 2 === 0 ? down : down + 1) / 100;
  }
  return Number(x.toFixed(2));
}
const share = (votes: number, total: number): number => (total ? round2((votes / total) * 100) : 0);

export function countyResult(dem: number, rep: number, oth: number, total: number): CountyYearResult {
  const demPct = share(dem, total), repPct = share(rep, total);
  return { demVotes: dem, repVotes: rep, othVotes: oth, totalVotes: total, demPct, repPct, margin: round2(repPct - demPct) };
}

// ── Sums of the rows ─────────────────────────────────────────────────────────
type Sides = [number, number, number];
/** year -> "race|round" -> county -> [Democratic side, Republican side, other]. */
const sumsByYear = new Map<number, Map<string, Map<string, Sides>>>();
export function countySums(year: number): Map<string, Map<string, Sides>> {
  let out = sumsByYear.get(year);
  if (out) return out;
  out = new Map();
  const c = countyColumns(year);
  if (c) {
    let lastKey = "", places: Map<string, Sides> | undefined;
    for (let i = 0; i < c.rows; i++) {
      const key = `${c.race_id[i]}|${c.round[i]}`;
      if (key !== lastKey) {
        lastKey = key;
        places = out.get(key);
        if (!places) out.set(key, (places = new Map()));
      }
      let s = places!.get(c.place_id[i]);
      if (!s) places!.set(c.place_id[i], (s = [0, 0, 0]));
      s[c.slot[i] === "D" ? 0 : c.slot[i] === "R" ? 1 : 2] += c.votes[i];
    }
  }
  sumsByYear.set(year, out);
  return out;
}

let carried: Map<string, string> | null = null;
/** store | race (or year) | round | county | field -> the figure on file. */
export function countyCarried(): Map<string, string> {
  if (!carried) {
    carried = new Map();
    for (const r of countyCarriedRows()) carried.set(`${r.store}|${r.race_id}|${r.round}|${r.place_id}|${r.field}`, r.on_file);
  }
  return carried;
}

let names: Map<string, { state: string; name: string }> | null = null;
function countyList(): Map<string, { state: string; name: string }> {
  names ??= new Map(countyRows().map((r) => [r.county_id, { state: r.state, name: r.name }]));
  return names;
}

// ── President, Senate, governor ──────────────────────────────────────────────
type Built = { president: Record<string, CountyEntry>; senate: Record<string, SenateCountyEntry>; governor: Record<string, CountyEntry> };
let built: Built | null = null;
function partySumModules(): Built {
  return (built ??= fromSnapshot(
    "county-party-results",
    () => readFileSync(join(process.cwd(), "data", "generated", "standard-cache", "county-party-results.json"), "utf8"),
    buildPartySumModules,
  ));
}
/**
 * The president, Senate and governor races of the standard's race list (2012 to 2025; 2026 is read from the 2026
 * tables), each in its deciding round: the runoff in Georgia and Louisiana, Alaska's ranked-choice result. Every
 * figure is the sum of the standard's county rows (user, 2026-12-31: pages read the standard, not the old county
 * files). A Senate special goes under specialYears; a governor's special stands in the year's row when the state
 * held no regular race (Oregon 2016). 2008's president, held only as county rows, keeps the county file's list.
 */
function partySumRaces(): { mod: "president" | "senate" | "governor"; special: boolean; year: number; state: string; race: string; round: string }[] {
  const out: { mod: "president" | "senate" | "governor"; special: boolean; year: number; state: string; race: string; round: string }[] = [];
  for (const f of countyFileRows()) if (f.store === "president" && f.year === "2008") out.push({ mod: "president", special: false, year: 2008, state: f.state, race: f.race_id, round: f.round });
  for (const year of STANDARD_YEARS) {
    if (year >= 2026) continue;
    const races = standardRaces(year);
    const regularGov = new Set(races.filter((r) => r.office === "governor" && r.type === "regular").map((r) => r.state));
    for (const r of races) {
      if ((r.office !== "president" && r.office !== "senate" && r.office !== "governor") || r.district) continue;
      const special = r.type === "special";
      if (special && r.office === "president") continue;
      if (special && r.office === "governor" && regularGov.has(r.state)) continue;
      out.push({ mod: r.office, special: special && r.office === "senate", year, state: r.state, race: r.race_id, round: r.deciding_round });
    }
  }
  return out;
}

function buildPartySumModules(): Built {
  const list = countyList();
  const acc: Record<"president" | "senate" | "governor", Map<string, { state: string; years: Record<number, CountyYearResult>; specialYears: Record<number, CountyYearResult> }>> = { president: new Map(), senate: new Map(), governor: new Map() };
  for (const f of partySumRaces()) {
    const sums = countySums(Number(f.race.slice(0, 4)));
    // the deciding round, or the one round that has county rows (a race whose county file is its first count)
    let places = sums.get(`${f.race}|${f.round}`);
    if (!places) {
      const other = [...sums.keys()].filter((k) => k.startsWith(`${f.race}|`));
      if (other.length === 1) places = sums.get(other[0]);
    }
    if (!places) continue;
    for (const [place, s] of places) {
      if ((list.get(place)?.state ?? f.state) !== f.state) continue;
      let e = acc[f.mod].get(place);
      if (!e) acc[f.mod].set(place, (e = { state: f.state, years: {}, specialYears: {} }));
      (f.special ? e.specialYears : e.years)[f.year] = countyResult(s[0], s[1], s[2], s[0] + s[1] + s[2]);
    }
  }
  // A county the presidential file lists with no figures in any year (Kalawao).
  for (const r of countyCarriedRows()) if (r.store === "president" && r.field === "blank" && !acc.president.has(r.place_id)) acc.president.set(r.place_id, { state: r.race_id.split("-")[1], years: {}, specialYears: {} });
  const nameOf = (place: string): string => list.get(place)?.name ?? "";
  const finish = <T extends CountyEntry>(mod: "president" | "senate" | "governor", withSpecial: boolean): Record<string, T> => {
    const out: Record<string, T> = {};
    // The presidential file lists counties state by state (by postal code) and by name within a state; the others go by county code.
    const key = (p: string) => `${acc[mod].get(p)!.state}|${nameOf(p)}|${p}`;
    const order = mod === "president" ? [...acc[mod].keys()].sort((x, y) => (key(x) < key(y) ? -1 : 1)) : [...acc[mod].keys()].sort();
    for (const place of order) {
      const e = acc[mod].get(place)!;
      out[place] = { state: e.state, countyName: nameOf(place), years: e.years, ...(withSpecial ? { specialYears: e.specialYears } : {}) } as unknown as T;
    }
    return out;
  };
  return { president: finish("president", false), senate: finish<SenateCountyEntry>("senate", true), governor: finish("governor", false) };
}

export const countyPresidentialResults = (): Record<string, CountyEntry> => partySumModules().president;
export const countySenateResults = (): Record<string, SenateCountyEntry> => partySumModules().senate;
export const countyGovernorResults = (): Record<string, CountyEntry> => partySumModules().governor;

// ── U.S. House: each county is the sum of the districts touching it ──────────
let house: Record<string, HouseCountyEntry> | null = null;
export function countyHouseResults(): Record<string, HouseCountyEntry> {
  return (house ??= fromSnapshot(
    "county-house-results",
    () => readFileSync(join(process.cwd(), "data", "generated", "standard-cache", "county-house-results.json"), "utf8"),
    buildCountyHouseResults,
  ));
}
function buildCountyHouseResults(): Record<string, HouseCountyEntry> {
  // Every regular U.S. House race of the standard's race list, 2012 to 2025, in its deciding round: a county is
  // the sum of the standard's county rows of the districts touching it (user, 2026-12-31: pages read the
  // standard). 2026 is read from the 2026 tables.
  const list = countyList();
  type Acc = { sides: Sides; districts: Set<number> };
  const byYear = new Map<string, Map<string, Acc>>();
  for (const year of STANDARD_YEARS) {
    if (year >= 2026) continue;
    const sums = countySums(year);
    for (const r of standardRaces(year)) {
      if (r.office !== "house" || r.type !== "regular") continue;
      const rows = sums.get(`${r.race_id}|${r.deciding_round}`);
      if (!rows) continue;
      let places = byYear.get(String(year));
      if (!places) byYear.set(String(year), (places = new Map()));
      for (const [place, s] of rows) {
        let a = places.get(place);
        if (!a) places.set(place, (a = { sides: [0, 0, 0], districts: new Set() }));
        for (let i = 0; i < 3; i++) a.sides[i] += s[i];
        a.districts.add(Number(r.district));
      }
    }
  }
  const notes = new Map(houseCountyNoteRows().map((n) => [`${n.year}|${n.place_id}`, n]));
  const out = new Map<string, HouseCountyEntry>();
  for (const year of [...byYear.keys()].sort()) {
    for (const [place, a] of byYear.get(year)!) {
      const [dem, rep, oth] = a.sides;
      const n = notes.get(`${year}|${place}`);
      const row: HouseCountyYearResult = { ...countyResult(dem, rep, oth, dem + rep + oth), districts: [...a.districts].sort((x, y) => x - y) };
      if (n?.same_party_note) row.samePartyNote = n.same_party_note;
      if (n && n.votes_known !== "") row.votesKnown = n.votes_known === "1";
      if (n && n.dem_pct !== "") { row.demPct = Number(n.dem_pct); row.repPct = Number(n.rep_pct); row.margin = Number(n.margin); }
      let e = out.get(place);
      if (!e) out.set(place, (e = { state: list.get(place)?.state ?? "", countyName: list.get(place)?.name ?? "", years: {} }));
      e.years[Number(year)] = row;
    }
  }
  const sorted: Record<string, HouseCountyEntry> = {};
  for (const place of [...out.keys()].sort()) sorted[place] = out.get(place)!;
  return sorted;
}
