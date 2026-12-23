import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { countyCarriedRows, countyColumns, countyFileRows, houseCountyNoteRows, housePieceRows } from "./countyTables";
import { countyRows } from "./tables";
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

/** One county's figures in a round of a race as a file held them: the rows' sums, with the file's own figure where it differs. */
function filed(store: string, race: string, round: string, place: string, s: Sides | undefined): Sides & { total?: number } {
  const c = countyCarried(), k = `${store}|${race}|${round}|${place}|`;
  const v = [0, 1, 2].map((i) => { const on = c.get(k + ["dem", "rep", "oth"][i]); return on !== undefined ? Number(on) : s ? s[i] : 0; }) as Sides & { total?: number };
  const t = c.get(k + "total_votes");
  if (t !== undefined) v.total = Number(t);
  return v;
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
function buildPartySumModules(): Built {
  const list = countyList(), c = countyCarried();
  const acc: Record<"president" | "senate" | "governor", Map<string, { state: string; years: Record<number, CountyYearResult>; specialYears: Record<number, CountyYearResult>; nameFrom: [string, string, string, string] }>> = { president: new Map(), senate: new Map(), governor: new Map() };
  for (const f of countyFileRows()) {
    const mod = f.store === "senate_special" ? "senate" : f.store === "president" || f.store === "senate" || f.store === "governor" ? f.store : null;
    if (!mod) continue;
    const year = Number(f.year);
    const places = countySums(Number(f.race_id.slice(0, 4))).get(`${f.race_id}|${f.round}`);
    if (!places) continue;
    for (const [place, s] of places) {
      if ((list.get(place)?.state ?? f.state) !== f.state) continue;
      const v = filed(f.store, f.race_id, f.round, place, s);
      let e = acc[mod].get(place);
      if (!e) acc[mod].set(place, (e = { state: f.state, years: {}, specialYears: {}, nameFrom: [f.store, f.race_id, f.round, place] }));
      (f.store === "senate_special" ? e.specialYears : e.years)[year] = countyResult(v[0], v[1], v[2], v.total ?? v[0] + v[1] + v[2]);
    }
  }
  // A county the presidential file lists with no figures in any year (Kalawao).
  for (const r of countyCarriedRows()) if (r.store === "president" && r.field === "blank" && !acc.president.has(r.place_id)) acc.president.set(r.place_id, { state: r.race_id.split("-")[1], years: {}, specialYears: {}, nameFrom: ["president", r.race_id, "", r.place_id] });
  // The name as the first file listing the county spells it (the older generators kept the first they met).
  const nameOf = ([store, race, round, place]: [string, string, string, string]): string => c.get(`${store}|${race}|${round}|${place}|name`) ?? list.get(place)?.name ?? "";
  const finish = <T extends CountyEntry>(mod: "president" | "senate" | "governor", withSpecial: boolean): Record<string, T> => {
    const out: Record<string, T> = {};
    // The presidential file lists counties state by state (by postal code) and by name within a state; the others go by county code.
    const key = (p: string) => `${acc[mod].get(p)!.state}|${nameOf(acc[mod].get(p)!.nameFrom)}|${p}`;
    const order = mod === "president" ? [...acc[mod].keys()].sort((x, y) => (key(x) < key(y) ? -1 : 1)) : [...acc[mod].keys()].sort();
    for (const place of order) {
      const e = acc[mod].get(place)!;
      out[place] = { state: e.state, countyName: nameOf(e.nameFrom), years: e.years, ...(withSpecial ? { specialYears: e.specialYears } : {}) } as unknown as T;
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
  const list = countyList(), c = countyCarried();
  type Acc = { sides: Sides; districts: Set<number> };
  const byYear = new Map<string, Map<string, Acc>>();
  for (const p of housePieceRows()) {
    if (p.store === "house_pieces_2026") continue; // the 2026 county rows are read from the 2026 tables
    const year = p.race_id.slice(0, 4);
    const v = filed(p.store, p.race_id, p.round, p.place_id, countySums(Number(year)).get(`${p.race_id}|${p.round}`)?.get(p.place_id));
    let places = byYear.get(year);
    if (!places) byYear.set(year, (places = new Map()));
    let a = places.get(p.place_id);
    if (!a) places.set(p.place_id, (a = { sides: [0, 0, 0], districts: new Set() }));
    for (let i = 0; i < 3; i++) a.sides[i] += v[i];
    a.districts.add(Number(p.race_id.split("-")[3]));
  }
  // Rows the county file has under a code with no pieces, or under a code that is not a county; rows it lacks.
  const extra = new Map<string, Set<string>>(), absent = new Set<string>();
  for (const r of countyCarriedRows()) {
    if (r.store !== "house_county" || r.race_id === "2026") continue; // 2026 is not in this module (the 2026 tables hold it)
    if (r.field === "not_listed" || r.field === "blank") absent.add(`${r.race_id}|${r.place_id}`);
    else (extra.get(r.race_id) ?? extra.set(r.race_id, new Set()).get(r.race_id)!).add(r.place_id);
  }
  const notes = new Map(houseCountyNoteRows().map((n) => [`${n.year}|${n.place_id}`, n]));
  const out = new Map<string, HouseCountyEntry>();
  for (const year of [...new Set([...byYear.keys(), ...extra.keys()])].sort()) {
    const places = byYear.get(year) ?? new Map<string, Acc>();
    for (const place of new Set([...places.keys(), ...(extra.get(year) ?? [])])) {
      if (absent.has(`${year}|${place}`)) continue;
      const a = places.get(place) ?? { sides: [0, 0, 0] as Sides, districts: new Set<number>() };
      const k = `house_county|${year}||${place}|`;
      const num = (field: string, from: number) => { const on = c.get(k + field); return on !== undefined ? Number(on) : from; };
      const dem = num("dem", a.sides[0]), rep = num("rep", a.sides[1]), oth = num("oth", a.sides[2]);
      const total = num("total_votes", a.sides[0] + a.sides[1] + a.sides[2]);
      const d = c.get(k + "districts");
      const districts = d !== undefined ? (d === "" ? [] : d.split(";").map(Number)) : [...a.districts].sort((x, y) => x - y);
      const n = notes.get(`${year}|${place}`);
      const row: HouseCountyYearResult = { ...countyResult(dem, rep, oth, total), districts };
      if (n?.same_party_note) row.samePartyNote = n.same_party_note;
      if (n && n.votes_known !== "") row.votesKnown = n.votes_known === "1";
      if (n && n.dem_pct !== "") { row.demPct = Number(n.dem_pct); row.repPct = Number(n.rep_pct); row.margin = Number(n.margin); }
      let e = out.get(place);
      if (!e) out.set(place, (e = { state: c.get(k + "state") ?? list.get(place)?.state ?? "", countyName: c.get(k + "name") ?? list.get(place)?.name ?? "", years: {} }));
      e.years[Number(year)] = row;
    }
  }
  const sorted: Record<string, HouseCountyEntry> = {};
  for (const place of [...out.keys()].sort()) sorted[place] = out.get(place)!;
  return sorted;
}
