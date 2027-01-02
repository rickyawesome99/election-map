import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { countyCarried, countySums } from "./countyRecords";
import { countyCarriedRows, countyColumns, countyFileRows, housePieceRows } from "./countyTables";
import { shownName, countyRows, raceAliasRows, results2026CountyRounds, results2026FileRows, results2026OwnRounds, sourceDetailRows, specialDetailRows, standardRaces, standardTotals, statewideFileRows, type Row } from "./tables";
import { fromSnapshot } from "./snapshot";

// County results as rows of the county files the site reads while it runs, built from
// data/standard/county/: each function hands a loader the rows it read from data-entry/, in the
// same columns. `npm run standard:verify-ts` compares them with those files.

const cache = new Map<string, Row[]>();
/** Built once per process; a production build reads it from data/generated/standard-cache/county-file-{name}.json (./snapshot.ts). */
const once = (name: string, read: () => string, build: () => Row[]): Row[] => cache.get(name) ?? cache.set(name, fromSnapshot(`county-file-${name}`, read, build)).get(name)!;

/** One county piece's figures: the sums of the standard's county rows (user, 2026-12-31: no old file's figure). */
function filedSides(_store: string, race: string, round: string, place: string): { dem: number; rep: number; oth: number; total: number } {
  const s = countySums(Number(race.slice(0, 4))).get(`${race}|${round}`)?.get(place);
  const dem = s ? s[0] : 0, rep = s ? s[1] : 0, oth = s ? s[2] : 0;
  return { dem, rep, oth, total: dem + rep + oth };
}

/**
 * U.S. House results by district piece of a county, as rows of house_district_county_results.csv
 * ("house_pieces"), ..._2012_2014.csv ("house_pieces_2012_2014") or results-2026/house_district_county_results_2026.csv
 * ("house_pieces_2026"). In 2026 the two census areas Valdez-Cordova was divided into are one row, under Valdez-Cordova.
 */
export function housePieceFileRows(store: "house_pieces" | "house_pieces_2012_2014" | "house_pieces_2026"): Row[] {
  return once(store, () => (store === "house_pieces" ? readFileSync(join(process.cwd(), "data", "generated", "standard-cache", "county-file-house_pieces.json"), "utf8") : store === "house_pieces_2012_2014" ? readFileSync(join(process.cwd(), "data", "generated", "standard-cache", "county-file-house_pieces_2012_2014.json"), "utf8") : readFileSync(join(process.cwd(), "data", "generated", "standard-cache", "county-file-house_pieces_2026.json"), "utf8")), () => {
    const out: Row[] = [], seen = new Set<string>();
    for (const p of housePieceRows()) {
      if (p.store !== store) continue;
      const key = `${p.race_id}|${p.place_id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const [year, state, , district] = p.race_id.split("-");
      const v = filedSides(store, p.race_id, p.round, p.place_id);
      const row: Row = { year, state, district, county_fips: p.place_id, county_name: p.name_on_file, dem: String(v.dem), gop: String(v.rep), oth: String(v.oth), total: String(v.total), source: p.source_on_file };
      if (store !== "house_pieces_2026") Object.assign(row, { status: p.status, geometry: p.geometry, split: p.split });
      if (store === "house_pieces_2012_2014") row.file_set = p.file_set;
      out.push(row);
    }
    return out;
  });
}

/**
 * The statewide offices by county, as rows of statewide/statewide_county_results.csv: every tracked statewide race
 * (races/statewide_file.csv) in its deciding round, each county the sum of the standard's county rows (user,
 * 2026-12-31: pages read the standard, not the old county files).
 */
export function statewideCountyFileRows(): Row[] {
  return once("statewide", () => readFileSync(join(process.cwd(), "data", "generated", "standard-cache", "county-file-statewide.json"), "utf8"), () => {
    const old = new Map<string, string>();
    for (const a of raceAliasRows()) if (a.kind === "statewide race id") old.set(a.race_id, a.old_id);
    const deciding = new Map<string, string>();
    const out: Row[] = [];
    for (const w of statewideFileRows()) {
      const year = Number(w.standard_race_id.slice(0, 4));
      if (!deciding.size || !deciding.has(w.standard_race_id)) for (const r of standardRaces(year)) deciding.set(r.race_id, r.deciding_round);
      const sums = countySums(year);
      let places = sums.get(`${w.standard_race_id}|${deciding.get(w.standard_race_id) ?? "general"}`);
      if (!places) {
        const other = [...sums.keys()].filter((k) => k.startsWith(`${w.standard_race_id}|`));
        if (other.length === 1) places = sums.get(other[0]);
      }
      if (!places) continue;
      const state = w.standard_race_id.split("-")[1];
      for (const place of [...places.keys()].sort()) {
        const v = places.get(place)!;
        out.push({ race_id: old.get(w.standard_race_id) ?? w.race_id, state, year: String(year), county_fips: place, dem_votes: String(v[0]), rep_votes: String(v[1]), oth_votes: String(v[2]), total_votes: String(v[0] + v[1] + v[2]) });
      }
    }
    return out;
  });
}

/** Named third candidates by county, as rows of county_third_candidates.csv. */
export function thirdCandidateFileRows(): Row[] {
  return once("third", () => readFileSync(join(process.cwd(), "data", "generated", "standard-cache", "county-file-third.json"), "utf8"), () => {
    const out: Row[] = [];
    for (const r of countyCarriedRows()) {
      if (r.store !== "third_candidates") continue;
      const [kind, rest] = [r.field.slice(0, r.field.indexOf(":")), r.field.slice(r.field.indexOf(":") + 1)];
      if (kind !== "named" && kind !== "votes") continue;
      const [candidate, party, source] = rest.split("|");
      const [year, state, office, ...more] = r.race_id.split("-");
      const special = more.includes("special");
      const district = more.length && more[0] !== "special" ? more[0] : ""; // a House or legislative race (Nebraska Senate 41 special, 2026-12-31)
      out.push({ office, year, special: special ? "1" : "0", state, district, fips: r.place_id, candidate, party, votes: r.on_file, source, position: r.from_rows });
    }
    // in the order the file lists them
    return out.sort((x, y) => Number(x.position) - Number(y.position)).map((r) => { const row = { ...r }; delete row.position; return row; });
  });
}

/** Every candidate's 2026 count by county, as rows of results-2026/counties.csv (its share column is not rebuilt). */
const AK_BOROUGH_SOURCE = "civicAPI (borough rows: the Division of Elections counts by House district)";
// Build 192: the statewide races' borough rows are the state's precinct table placed in boroughs (scripts/results_2026/build.py).
const AK_PRECINCT_SOURCE = "Alaska Division of Elections precinct results, placed in boroughs (district-level ballots divided)";

export function results2026CountyFileRows(): Row[] {
  return once("2026", () => readFileSync(join(process.cwd(), "data", "generated", "standard-cache", "county-file-2026.json"), "utf8"), () => {
    const file = new Map(results2026FileRows().map((f) => [f.standard_race_id, f]));
    const source = new Map<string, string>();
    for (const s of sourceDetailRows()) if (s.race_id.startsWith("2026-")) source.set(s.race_id, s.source_as_written);
    const asFiled = new Map<string, Row>();
    const ownRound = results2026OwnRounds();
    // the file's own spelling of a candidate wins over another round's
    for (const own of [false, true]) for (const t of standardTotals(2026)) if ((t.round === ownRound.get(t.race_id)) === own) { asFiled.set(`${t.race_id}|${t.candidate_id}|${t.candidate}`, t); }
    const names = new Map(countyRows().map((c) => [c.county_id, c.name]));
    const carriedName = new Map<string, string>();
    for (const r of countyCarriedRows()) if (r.store === "results_2026" && r.field === "name") carriedName.set(r.place_id, r.on_file);
    const c = countyColumns(2026);
    const out: Row[] = [];
    if (!c) return out;
    const countyRound = results2026CountyRounds(c);
    // The round the 2026 results file's own county rows are filed under (county/files.csv, store results_2026): a race
    // whose other rounds gained county rows from another file (build 190: a special's first round, Alaska's boroughs)
    // keeps the file's round, and a race the file has no county rows for is not the file's.
    const fileRound = new Map<string, string>();
    for (const f of countyFileRows()) if (f.store === "results_2026") fileRound.set(f.race_id, f.round);
    for (const id of [...countyRound.keys()]) { const r = fileRound.get(id); if (r) countyRound.set(id, r); else countyRound.delete(id); }
    // county totals first
    const totals = new Map<string, number>();
    for (let i = 0; i < c.rows; i++) if (c.round[i] === countyRound.get(c.race_id[i]) && file.has(c.race_id[i])) { const k = `${c.race_id[i]}|${c.place_id[i]}`; totals.set(k, (totals.get(k) ?? 0) + c.votes[i]); }
    const carried = countyCarried();
    // races in the order of the 2026 races file; within a race the counties by code, each county's candidates as its source lists them
    const start = new Map<string, number[]>();
    for (let i = 0; i < c.rows; i++) if (c.round[i] === countyRound.get(c.race_id[i]) && file.has(c.race_id[i])) (start.get(c.race_id[i]) ?? start.set(c.race_id[i], []).get(c.race_id[i])!).push(i);
    for (const f of results2026FileRows()) {
      for (const i of start.get(f.standard_race_id) ?? []) {
        if (c.candidate[i] === "Other candidates") continue;
        const t = asFiled.get(`${c.race_id[i]}|${c.candidate_id[i]}|${c.candidate[i]}`);
        const party = t ? t.party : c.party[i];
        const total = carried.get(`results_2026|${c.race_id[i]}|general|${c.place_id[i]}|total_votes`) ?? String(totals.get(`${c.race_id[i]}|${c.place_id[i]}`) ?? 0);
        out.push({
          office: f.office, state: f.state, seat: f.seat, special: f.special, race_id: f.race_id, county_fips: c.place_id[i],
          county_name: carriedName.get(c.place_id[i]) ?? names.get(c.place_id[i]) ?? "", candidate: t ? shownName(t) : c.candidate[i],
          party_simple: "DRLGIW".includes(party) ? party : "O", votes: String(c.votes[i]), county_total: total,
          // Alaska's election office prints nothing by borough: feed rows keep the feed's label; rows placed from the state's precincts say so.
          source: f.state === "AK" && c.source[i] === "civicapi" ? AK_BOROUGH_SOURCE
            : f.state === "AK" && ["senate", "governor", "house"].includes(f.office) && c.source[i] === "state_election_office" ? AK_PRECINCT_SOURCE
            : source.get(c.race_id[i]) ?? "",
        });
      }
    }
    return out;
  });
}

/**
 * The special elections' county rows, as rows of specials/special_county_results.csv with the list's id: special_id,
 * county (the name), dem_votes, rep_votes, other_votes, total_votes. Every special of the list whose race holds
 * county rows, in the race's deciding round (or its one round with county rows), each county the sum of the
 * standard's rows (user, 2026-12-31: pages read the standard, not the old county files).
 */
export function specialCountyFileRows(): Row[] {
  return once("special_list", () => readFileSync(join(process.cwd(), "data", "generated", "standard-cache", "county-file-special_list.json"), "utf8"), () => {
    const names = new Map(countyRows().map((c) => [c.county_id, c.name]));
    const special = new Map<string, string[]>();
    for (const d of specialDetailRows()) if (d.race_id) (special.get(d.race_id) ?? special.set(d.race_id, []).get(d.race_id)!).push(d.special_id);
    const deciding = new Map<string, string>();
    for (const year of new Set([...special.keys()].map((r) => Number(r.slice(0, 4))))) for (const r of standardRaces(year)) deciding.set(r.race_id, r.deciding_round);
    const out: Row[] = [];
    for (const [race, ids] of [...special].sort((x, y) => (x[0] < y[0] ? -1 : 1))) {
      const sums = countySums(Number(race.slice(0, 4)));
      let places = sums.get(`${race}|${deciding.get(race) ?? "general"}`);
      if (!places) {
        const other = [...sums.keys()].filter((k) => k.startsWith(`${race}|`));
        if (other.length === 1) places = sums.get(other[0]);
      }
      if (!places) continue;
      const order = [...places.keys()].sort((x, y) => ((names.get(x) ?? x) < (names.get(y) ?? y) ? -1 : 1));
      for (const special_id of ids) {
        for (const place of order) {
          const v = places.get(place)!;
          out.push({ special_id, county: names.get(place) ?? place, dem_votes: String(v[0]), rep_votes: String(v[1]), other_votes: String(v[2]), total_votes: String(v[0] + v[1] + v[2]) });
        }
      }
    }
    return out;
  });
}
