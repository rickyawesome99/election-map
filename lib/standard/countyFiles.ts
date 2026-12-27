import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { countyCarried, countySums } from "./countyRecords";
import { countyCarriedRows, countyColumns, countyFileRows, housePieceRows } from "./countyTables";
import { shownName, countyRows, raceAliasRows, results2026CountyRounds, results2026FileRows, results2026OwnRounds, sourceDetailRows, specialDetailRows, standardTotals, statewideFileRows, type Row } from "./tables";
import { fromSnapshot } from "./snapshot";

// County results as rows of the county files the site reads while it runs, built from
// data/standard/county/: each function hands a loader the rows it read from data-entry/, in the
// same columns. `npm run standard:verify-ts` compares them with those files.

const cache = new Map<string, Row[]>();
/** Built once per process; a production build reads it from data/generated/standard-cache/county-file-{name}.json (./snapshot.ts). */
const once = (name: string, read: () => string, build: () => Row[]): Row[] => cache.get(name) ?? cache.set(name, fromSnapshot(`county-file-${name}`, read, build)).get(name)!;

function filedSides(store: string, race: string, round: string, place: string): { dem: number; rep: number; oth: number; total: number } {
  const s = countySums(Number(race.slice(0, 4))).get(`${race}|${round}`)?.get(place);
  const c = countyCarried(), k = `${store}|${race}|${round}|${place}|`;
  const v = (field: string, i: number) => { const on = c.get(k + field); return on !== undefined ? Number(on) : s ? s[i] : 0; };
  const dem = v("dem", 0), rep = v("rep", 1), oth = v("oth", 2);
  const t = c.get(k + "total_votes");
  return { dem, rep, oth, total: t !== undefined ? Number(t) : dem + rep + oth };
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

/** The statewide offices by county, as rows of statewide/statewide_county_results.csv. */
export function statewideCountyFileRows(): Row[] {
  return once("statewide", () => readFileSync(join(process.cwd(), "data", "generated", "standard-cache", "county-file-statewide.json"), "utf8"), () => {
    const old = new Map<string, string>();
    for (const a of raceAliasRows()) if (a.kind === "statewide race id") old.set(a.race_id, a.old_id);
    const out: Row[] = [];
    const junk = new Map<string, Row>();
    for (const r of countyCarriedRows()) if (r.store === "statewide" && r.field !== "total_votes") junk.set(`${r.race_id}|${r.round}|${r.place_id}`, r);
    const list = new Set(countyRows().map((c) => c.county_id));
    // races in the order of the statewide races file, counties by code
    const position = new Map(statewideFileRows().map((w, i) => [w.standard_race_id, i]));
    const files = countyFileRows().filter((f) => f.store === "statewide").sort((x, y) => (position.get(x.race_id) ?? 0) - (position.get(y.race_id) ?? 0));
    for (const f of files) {
      const places = new Set([...(countySums(Number(f.race_id.slice(0, 4))).get(`${f.race_id}|${f.round}`)?.keys() ?? [])]);
      for (const k of junk.keys()) { const [race, round, place] = k.split("|"); if (race === f.race_id && round === f.round) places.add(place); }
      for (const place of [...places].sort()) {
        if (list.has(place) && !countySums(Number(f.race_id.slice(0, 4))).get(`${f.race_id}|${f.round}`)?.has(place)) continue;
        const v = filedSides("statewide", f.race_id, f.round, place);
        out.push({ race_id: old.get(f.race_id) ?? "", state: f.state, year: f.year, county_fips: place, dem_votes: String(v.dem), rep_votes: String(v.rep), oth_votes: String(v.oth), total_votes: String(v.total) });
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
      const district = office === "house" ? more[0] : "";
      out.push({ office, year, special: special ? "1" : "0", state, district, fips: r.place_id, candidate, party, votes: r.on_file, source, position: r.from_rows });
    }
    // in the order the file lists them
    return out.sort((x, y) => Number(x.position) - Number(y.position)).map((r) => { const row = { ...r }; delete row.position; return row; });
  });
}

/** Every candidate's 2026 count by county, as rows of results-2026/counties.csv (its share column is not rebuilt). */
const AK_BOROUGH_SOURCE = "civicAPI (borough rows: the Division of Elections counts by House district)";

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
          // Alaska's election office prints nothing by borough: its borough rows stay the feed's under a race the state counted.
          source: f.state === "AK" && c.source[i] === "civicapi" ? AK_BOROUGH_SOURCE : source.get(c.race_id[i]) ?? "",
        });
      }
    }
    return out;
  });
}

/**
 * The special-election list's county rows, as rows of specials/special_county_results.csv with the
 * list's id: special_id, county (the name), dem_votes, rep_votes, other_votes, total_votes.
 */
export function specialCountyFileRows(): Row[] {
  return once("special_list", () => readFileSync(join(process.cwd(), "data", "generated", "standard-cache", "county-file-special_list.json"), "utf8"), () => {
    const names = new Map(countyRows().map((c) => [c.county_id, c.name]));
    const special = new Map<string, string[]>();
    for (const d of specialDetailRows()) if (d.race_id) (special.get(d.race_id) ?? special.set(d.race_id, []).get(d.race_id)!).push(d.special_id);
    const unplaced = new Map<string, Set<string>>();
    for (const r of countyCarriedRows()) if (r.store === "special_list" && r.place_id && !names.has(r.place_id)) (unplaced.get(`${r.race_id}|${r.round}`) ?? unplaced.set(`${r.race_id}|${r.round}`, new Set()).get(`${r.race_id}|${r.round}`)!).add(r.place_id);
    const out: Row[] = [], carried = countyCarried();
    for (const f of countyFileRows()) {
      if (f.store !== "special_list") continue;
      const key = `${f.race_id}|${f.round}`;
      const places = [...(countySums(Number(f.race_id.slice(0, 4))).get(key)?.keys() ?? []), ...(unplaced.get(key) ?? [])];
      // as the list files them: by the name it uses, or in the order carried for a file kept another way
      const nameOf = (place: string) => carried.get(`special_list|${key}|${place}|name`) ?? names.get(place) ?? place;
      const order = carried.get(`special_list|${key}||order`)?.split(";");
      if (order) places.sort((x, y) => order.indexOf(x) - order.indexOf(y));
      else places.sort((x, y) => (nameOf(x) < nameOf(y) ? -1 : nameOf(x) > nameOf(y) ? 1 : 0));
      for (const special_id of special.get(f.race_id) ?? []) {
        for (const place of places) {
          const v = filedSides("special_list", f.race_id, f.round, place);
          out.push({ special_id, county: nameOf(place), dem_votes: String(v.dem), rep_votes: String(v.rep), other_votes: String(v.oth), total_votes: String(v.total) });
        }
      }
    }
    return out;
  });
}
