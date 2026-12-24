// Compares every record the site builds from data/standard/ with the race files as the site held
// them in December 2026 (data-entry/site_files_2026-12/, frozen copies of the files the standard
// replaced) and with the result files still in data-entry/. Run: npm run standard:verify-ts
// Every section must print 0 differences.
//
// A figure the build corrected (data/standard/corrections_applied.csv) is expected to differ from its file:
// such a difference is printed under "of corrected races" and does not fail the run. A difference counts as
// one when the record names the correction's state, holds the correction's old value on the file's side and
// its new value on the standard's (shares, margins and totals of the same record move with it). Where only
// fingerprints are compared (county modules, district tables), the state and the correction's level decide.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { PastResult, PresResult } from "@/data/forecastData";
import { stateLegResults } from "@/lib/stateLegResults";
import * as R from "@/lib/raceData";
import { standardSpecials } from "@/lib/standard/specials";
import { statewideRaceRows } from "@/lib/standard/statewide";
import { results2026CandidateRows, results2026RaceRows } from "@/lib/standard/results2026";
import { parseCsv } from "@/lib/standard/tables";
import { FIPS_TO_STATE } from "@/lib/fips";

/** The standard name a record carries beside the source's spelling (the name printed): not in the older files. */
const SHOWN_KEYS = new Set(["demShown", "repShown", "shown"]);

/** Canonical text of a value: keys sorted, undefined and false dropped (an absent flag and a false one read the same). */
function canon(v: unknown): string {
  return JSON.stringify(v, (_k, x) => {
    if (x && typeof x === "object" && !Array.isArray(x)) {
      const o: Record<string, unknown> = {};
      for (const k of Object.keys(x).sort()) if (x[k] !== undefined && x[k] !== false && !SHOWN_KEYS.has(k)) o[k] = x[k];
      return o;
    }
    return x;
  });
}

type Applied = { id: string; level: string; race_id: string; round: string; place_id: string; candidate: string; source: string; old: string; new: string };
const appliedPath = join(process.env.STANDARD_DIR ?? join(process.cwd(), "data", "standard"), "corrections_applied.csv");
const applied: Applied[] = (() => {
  let text = "";
  try { text = readFileSync(appliedPath, "utf8"); } catch { return []; }
  const [head, ...body] = parseCsv(text);
  return body.filter((r) => r.length > 1).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""])) as Applied);
})();
const holds = (text: string, figure: string) => new RegExp(`(^|[^0-9.])${figure}([^0-9]|$)`).test(text);
const FINGERPRINTS = /^[\[\]{}",:\w]*$/;
/** The applied correction that accounts for a difference, if one does (see the note at the top). */
function correctionFor(sectionName: string, label: string, a: string, b: string): Applied | undefined {
  const printsOnly = /[0-9a-f]{16}/.test(a) && FINGERPRINTS.test(a) && FINGERPRINTS.test(b);
  return applied.find((c) => {
    const st = c.race_id.split("-")[1] ?? "";
    // the state by its letters, or by its number at the head of a district code ("house 4807")
    const fips = Object.keys(FIPS_TO_STATE).find((f) => FIPS_TO_STATE[f].abbr === st) ?? "--";
    const named = label.includes(c.race_id) || new RegExp(`(^|[^A-Za-z])${st}([^A-Za-z]|$)`, "i").test(label) || new RegExp(`(^|\\D)${fips}\\d\\d(\\D|$)`).test(label) || a.includes(`"${st}"`);
    if (printsOnly) {
      if (sectionName.startsWith("County results")) return c.level === "county" && named;
      if (sectionName.startsWith("District table")) return c.level === "district" && (named || /^(fingerprint )?[\d ]+$/.test(label));
      return false;
    }
    if (!named || !holds(a, c.old)) return false;
    return c.new === "absent" ? !holds(b, c.old) : holds(b, c.new);
  });
}

const sections: [string, number, string[], string[]][] = [];
function section(name: string, run: (differ: (label: string, want: unknown, have: unknown) => void) => number) {
  const out: string[] = [], corrected: string[] = [];
  const absent = applied.filter((c) => c.new === "absent").length;
  const n = run((label, want, have) => {
    const a = canon(want) ?? "(none)", b = canon(have) ?? "(none)";
    if (a === b) return;
    const c = correctionFor(name, label, a, b);
    // a line a correction took out: the file has that many rows more
    if (!c && label === "row count" && absent && typeof want === "number" && typeof have === "number" && want > have && want - have <= absent) return void corrected.push(`${label}: ${want} in the file, ${have} in the standard (${absent} line${absent > 1 ? "s" : ""} taken out by correction)`);
    if (c) corrected.push(`${label} (correction ${c.id}: ${c.race_id} ${c.candidate} ${c.old} -> ${c.new})`);
    else out.push(`${label}\n      today    ${a.slice(0, 300)}\n      standard ${b.slice(0, 300)}`);
  });
  sections.push([name, n, out, corrected]);
}

// The race files as the site held them in December 2026 (data-entry/site_files_2026-12/, frozen).
type Filed = PastResult & { office: string; key: string; list: string; name?: string; state?: string };
const site = JSON.parse(readFileSync(join(process.cwd(), "data-entry", "site_files_2026-12", "races.json"), "utf8")) as { fedRaces: Filed[]; pres: PresResult[] };
const siteLeg = (JSON.parse(readFileSync(join(process.cwd(), "data-entry", "site_files_2026-12", "stateleg.json"), "utf8")) as { legResults: { abbr: string; year: number; chamber: "house" | "senate"; source: string; note: string | null; districts: Record<string, unknown> }[] }).legResults;
const specialsRaw = JSON.parse(readFileSync(join(process.cwd(), "data-entry", "site_files_2026-12", "special_elections.json"), "utf8")) as { id: string }[];

/** office | list | key -> that entry's past results, in the order filed. */
const filed = new Map<string, PastResult[]>();
for (const { office, key, list, name: _n, state: _s, ...p } of site.fedRaces) {
  const k = `${office}|${list}|${key}`;
  if (!filed.has(k)) filed.set(k, []);
  filed.get(k)!.push(p);
}
const seen = new Set<string>();
function lists(differ: (label: string, want: unknown, have: unknown) => void, office: string, list: string, entries: { key: string; pastResults?: PastResult[] }[]): number {
  let n = 0;
  for (const e of entries) {
    const k = `${office}|${list}|${e.key}`;
    seen.add(k);
    const want = filed.get(k) ?? [];
    n += want.length;
    differ(`${office} ${e.key} (${list})`, want, e.pastResults ?? []);
  }
  return n;
}

section("Senate past results", (differ) =>
  lists(differ, "senate", "up2026", R.senateData.map((r) => ({ key: r.id, pastResults: r.pastResults })))
  + lists(differ, "senate", "noElection", R.senateNoElection.map((r) => ({ key: r.abbr, pastResults: r.pastResults })))
  + lists(differ, "senate", "holdover", R.senateHoldovers.map((r) => ({ key: r.abbr + "-2", pastResults: r.pastResults }))));

section("Governor past results", (differ) =>
  lists(differ, "governor", "up2026", R.governorData.map((r) => ({ key: r.id, pastResults: r.pastResults })))
  + lists(differ, "governor", "noElection", R.governorNoElection.map((r) => ({ key: r.abbr, pastResults: r.pastResults }))));

section("House past results", (differ) =>
  lists(differ, "house", "up2026", R.houseData.map((r) => ({ key: r.id, pastResults: r.pastResults })))
  + lists(differ, "house", "formerDistrict", Object.entries(R.housePastResults).map(([key, pastResults]) => ({ key, pastResults }))));

section("Every filed race list has a reader", (differ) => {
  differ("lists nothing reads", [...filed.keys()].filter((k) => !seen.has(k)), []);
  differ("former districts, in order", [...filed.keys()].filter((k) => k.startsWith("house|formerDistrict|")).map((k) => k.split("|")[2]), Object.keys(R.housePastResults));
  return filed.size;
});

section("Presidential results by state", (differ) => {
  const want: Record<string, PresResult[]> = {};
  for (const p of site.pres) (want[p.stateAbbr] ??= []).push(p);
  differ("states, in order", Object.keys(want), Object.keys(R.presPastResults));
  for (const [st, list] of Object.entries(want)) differ(`president ${st}`, list, R.presPastResults[st] ?? []);
  return site.pres.length;
});

section("Legislative district results", (differ) => {
  let n = 0;
  const have = stateLegResults;
  const order: Record<string, Record<string, string[]>> = {};
  for (const e of siteLeg) ((order[e.abbr] ??= {})[String(e.year)] ??= []).push(e.chamber);
  differ("states, in order", Object.keys(order), Object.keys(have));
  for (const [abbr, years] of Object.entries(order)) differ(`${abbr}: years and chambers, in order`, Object.entries(years), Object.entries(have[abbr] ?? {}).map(([y, c]) => [y, Object.keys(c)]));
  for (const e of siteLeg) {
    const mine = have[e.abbr]?.[String(e.year)]?.[e.chamber];
    differ(`${e.abbr} ${e.year} ${e.chamber}: source and note`, { source: e.source, note: e.note ?? undefined }, { source: mine?.source, note: mine?.note });
    differ(`${e.abbr} ${e.year} ${e.chamber}: districts, in order`, Object.keys(e.districts), Object.keys(mine?.districts ?? {}));
    for (const [key, d] of Object.entries(e.districts)) { n++; differ(`${e.abbr} ${e.year} ${e.chamber} ${key}`, d, mine?.districts[key]); }
  }
  return n;
});

const SPECIALS_CHANGED: Record<string, string> = {
  "S-FL2-2026-11-03": "2026-12-23: read from the official 2026 results file, not the saved feed (source text only)",
  "S-OH2-2026-11-03": "2026-12-23: read from the official 2026 results file, not the saved feed (total 4,686,101 -> 4,686,455)",
  "SW-SD-sd-public-utilities-commission-seat-1-2012-11-06": "2026-12-23: the list is rebuilt from statewide_races.csv, whose figures the standard already held (D 111,448, R 226,588, total 338,036)",
};
section("Special elections", (differ) => {
  const have = standardSpecials();
  differ("ids, in order", specialsRaw.map((e) => e.id), have.map((e) => e.id));
  const byId = new Map(have.map((e) => [e.id, e]));
  // null in the older file reads as absent
  const drop = (v: unknown) => JSON.parse(JSON.stringify(v, (_k, x) => (x === null ? undefined : x)));
  // Specials changed through data-entry/specials/special_elections.csv since the copy was frozen: no longer the copy's.
  for (const e of specialsRaw as { id: string }[]) if (!SPECIALS_CHANGED[e.id]) differ(e.id, drop(e), byId.get(e.id));
  return specialsRaw.length - Object.keys(SPECIALS_CHANGED).length;
});

section("Statewide offices (rows of statewide_races.csv)", (differ) => {
  const text = readFileSync(join(process.cwd(), "data-entry", "statewide", "statewide_races.csv"), "utf8");
  const [head, ...body] = parseCsv(text);
  const today = body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""])));
  const have = statewideRaceRows();
  differ("ids, in order", today.map((r) => r.race_id), have.map((r) => r.race_id));
  const byId = new Map(have.map((r) => [r.race_id, r]));
  // figures compare as numbers ("41.40" and "41.4" are one share); a blank stays a blank
  const norm = (r: Record<string, string> | undefined) => r && Object.fromEntries(Object.entries(r).map(([k, v]) => [k, /_(pct|votes)$/.test(k) && v !== "" ? Number(v) : v]));
  for (const r of today) differ(r.race_id, norm(r), norm(byId.get(r.race_id)));
  return today.length;
});

const fileRows = (text: string) => { const [head, ...body] = parseCsv(text); return body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""]))) as Record<string, string>[]; };
// Only the columns the standard rebuilds are compared; figures compare as numbers, and a blank figure as 0
// (the loaders read both alike).
const FIGURE = /^(vote_for|.*_votes|pct|votes)$/;
function sameColumns(differ: (label: string, want: unknown, have: unknown) => void, label: string, today: Record<string, string>, have: Record<string, string> | undefined) {
  if (!have) return differ(label, today, undefined);
  const pick = (r: Record<string, string>) => Object.fromEntries(Object.keys(have).filter((k) => k !== "standard_winner").map((k) => [k, FIGURE.test(k) ? (k === "vote_for" ? Math.max(1, Number(r[k] || 0)) : Number(r[k] || 0)) : k === "incumbent" || k === "called_winner" && !("leader" in have) ? (r[k] === "1" ? "1" : "") : r[k]]));
  differ(label, pick(today), pick(have));
}
section("2026 results file: races", (differ) => {
  const today = fileRows(readFileSync(join(process.cwd(), "data-entry", "results-2026", "races.csv"), "utf8"));
  const have = results2026RaceRows();
  differ("ids, in order", today.map((r) => `${r.office} ${r.race_id}`), have.map((r) => `${r.office} ${r.race_id}`));
  const byId = new Map(have.map((r) => [`${r.office} ${r.race_id}`, r]));
  for (const r of today) sameColumns(differ, `${r.office} ${r.race_id}`, r, byId.get(`${r.office} ${r.race_id}`));
  return today.length;
});
section("2026 results file: candidates", (differ) => {
  const today = fileRows(readFileSync(join(process.cwd(), "data-entry", "results-2026", "candidates.csv"), "utf8"));
  const have = results2026CandidateRows();
  differ("row count", today.length, have.length);
  // candidate_id is the standard's own column (the person behind the line); the file has none.
  today.forEach((r, i) => { const { candidate_id: _id, ...row } = have[i] ?? {}; sameColumns(differ, `${r.office} ${r.race_id} ${r.candidate}`, r, have[i] ? row : have[i]); });
  return today.length;
});

// County modules: the four tables the pages import (lib/county*Data.ts), against the fingerprints taken of
// the data/ modules they replaced before those were removed (scripts/standard/county-prints.ts): the
// counties in order, and per state every county's name, years and figures.
import { countyGovernorResults, countyHouseResults, countyPresidentialResults, countySenateResults } from "@/lib/standard/countyRecords";
import { countyModulePrints, type CountyModulePrints } from "./county-prints";
const countyPrints = JSON.parse(readFileSync(join(process.cwd(), "data-entry", "site_files_2026-12", "county_module_prints.json"), "utf8")) as Record<string, CountyModulePrints>;
function countyModule(name: string, file: string, have: Record<string, { state: string }>) {
  section(`County results: ${name}`, (differ) => {
    const was = countyPrints[file], now = countyModulePrints(have);
    differ("counties", was.counties, now.counties);
    differ("county-years", was.countyYears, now.countyYears);
    differ("counties, in order", was.order, now.order);
    for (const st of new Set([...Object.keys(was.states), ...Object.keys(now.states)])) differ(`${st}: names, years and figures`, was.states[st], now.states[st]);
    return was.countyYears;
  });
}
countyModule("president", "president", countyPresidentialResults());
countyModule("Senate", "senate", countySenateResults());
countyModule("governor", "governor", countyGovernorResults());
countyModule("U.S. House", "house", countyHouseResults());

// County files read while the site runs: rebuilt rows against the files, keyed, every rebuilt column.
import { housePieceFileRows, results2026CountyFileRows, specialCountyFileRows, statewideCountyFileRows, thirdCandidateFileRows } from "@/lib/standard/countyFiles";
function countyFile(name: string, path: string, have: Record<string, string>[], key: (r: Record<string, string>) => string, opts: { merge?: Record<string, string>; skip?: (r: Record<string, string>) => boolean; sort?: (x: Record<string, string>, y: Record<string, string>) => number } = {}) {
  section(`County file: ${name}`, (differ) => {
    const numeric = /^(dem|gop|oth|total|votes|county_total|.*_votes)$/;
    const cols = Object.keys(have[0] ?? {});
    let today = fileRows(readFileSync(join(process.cwd(), ...path.split("/")), "utf8")).filter((r) => !opts.skip?.(r));
    if (opts.sort) today = today.sort(opts.sort);
    if (opts.merge) {
      // The listed difference: the file's two 2020 Alaska census areas are one place in the standard.
      // The file's rows are added together under the standard's code; the name is the standard's.
      const names = new Map(have.map((r) => [r.county_fips, r.county_name]));
      const folded = new Map<string, Record<string, string>>();
      for (const row of today) {
        const to = opts.merge[row.county_fips];
        const r = to ? { ...row, county_fips: to, county_name: names.get(to) ?? "" } : row;
        const at = folded.get(key(r));
        if (!at) folded.set(key(r), r);
        else for (const k of cols) if (numeric.test(k)) at[k] = String(Number(at[k] || 0) + Number(r[k] || 0));
      }
      today = [...folded.values()];
    }
    const norm = (r: Record<string, string>) => Object.fromEntries(cols.map((k) => [k, numeric.test(k) ? Number(r[k] || 0) : r[k] ?? ""]));
    const mine = new Map(have.map((r) => [key(r), r]));
    differ("row count", today.length, have.length);
    // the merged place sits where its own code sorts, so it is left out of the order comparison only
    const moved = new Set(Object.values(opts.merge ?? {}));
    const order = (rows: Record<string, string>[]) => rows.filter((r) => !moved.has(r.county_fips)).map(key).slice(0, 5000);
    differ("keys, in order", order(today), order(have));
    for (const r of today) { const m = mine.get(key(r)); differ(key(r), norm(r), m && norm(m)); }
    return today.length;
  });
}
const ALASKA_2026 = { "02063": "02261", "02066": "02261" };
const pieceKey = (r: Record<string, string>) => `${r.year} ${r.state}-${r.district} ${r.county_fips}`;
countyFile("House pieces 2016-2024", "data-entry/house_district_county_results.csv", housePieceFileRows("house_pieces"), pieceKey);
countyFile("House pieces 2012-2014", "data-entry/house_district_county_results_2012_2014.csv", housePieceFileRows("house_pieces_2012_2014"), pieceKey);
countyFile("House pieces 2026", "data-entry/results-2026/house_district_county_results_2026.csv", housePieceFileRows("house_pieces_2026"), pieceKey, { merge: ALASKA_2026 });
countyFile("statewide offices", "data-entry/statewide/statewide_county_results.csv", statewideCountyFileRows(), (r) => `${r.race_id} ${r.county_fips}`);
countyFile("third candidates", "data-entry/county_third_candidates.csv", thirdCandidateFileRows(), (r) => `${r.office}|${r.year}|${r.special}|${r.state}|${r.district}|${r.fips}`);
// each special's counties in the file's order; the specials themselves are compared in id order
countyFile("special list", "data-entry/specials/special_county_results.csv", [...specialCountyFileRows()].sort((x, y) => x.special_id.localeCompare(y.special_id)), (r) => `${r.special_id} ${r.county}`, { sort: (x, y) => x.special_id.localeCompare(y.special_id) });
countyFile("2026 candidates", "data-entry/results-2026/counties.csv", results2026CountyFileRows(), (r) => `${r.office} ${r.race_id} ${r.county_fips} ${r.candidate}`, { merge: ALASKA_2026 });

// By-district files: rebuilt rows against the files, keyed, every column as text (figures without thousands separators).
// The rows come back in the standard's order (year, race, map, district), not the file's.
import { downballotFileRows, govSenate2026DistrictFileRows, houseStatewideFileRows, pres2026LinesFileRows, presByVintageFileRows, presOldLinesFileRows, statewideDistrictFileRows } from "@/lib/standard/districtFiles";
function districtFile(name: string, path: string, have: Record<string, string>[], key: (r: Record<string, string>) => string, join_?: (r: Record<string, string>) => Record<string, string>) {
  section(`District file: ${name}`, (differ) => {
    const figure = /votes|pct|margin|total|_dem$|_rep$/;
    let today = fileRows(readFileSync(join(process.cwd(), ...path.split("/")), "utf8"));
    if (join_) today = today.map(join_);
    const norm = (r: Record<string, string>) => Object.fromEntries(Object.keys(r).map((k) => [k, figure.test(k) ? (r[k] ?? "").replace(/,/g, "").trim() : r[k] ?? ""]));
    const mine = new Map(have.map((r) => [key(r), r]));
    differ("row count", today.length, have.length);
    differ("keys, each once", new Set(today.map(key)).size, mine.size);
    for (const r of today) { const m = mine.get(key(r)); differ(key(r), norm(r), m && norm(m)); }
    return today.length;
  });
}
// the 2012-2015 rows carry how they were built, from the file beside the main one
const builtHow = new Map(fileRows(readFileSync(join(process.cwd(), "data-entry", "statewide_by_cd_2012_2015", "methods.csv"), "utf8")).map((m) => [`${m.year}|${m.state}|${m.race}|${m.district_id}`, m]));
districtFile("president, Senate, governor on each year's lines", "data-entry/house_statewide_results.csv", houseStatewideFileRows(), (r) => `${r.year} ${r.race} ${r.district_id}`, (r) => {
  const m = builtHow.get(`${r.year}|${r.state_abbr}|${r.race}|${r.district_id}`);
  return m ? { ...r, method: m.method, est_pct: m.est_pct, method_source: m.source } : r;
});
districtFile("president on the 2026 lines", "data-entry/house_pres_2026_dist.csv", pres2026LinesFileRows(), (r) => r.district_id);
districtFile("statewide offices", "data-entry/statewide/statewide_district_results.csv", statewideDistrictFileRows(), (r) => `${r.race_id} ${r.district_id}`);
districtFile("governor and Senate 2026", "data-entry/statewide/gov_senate_district_results_2026.csv", govSenate2026DistrictFileRows(), (r) => `${r.race_id} ${r.district_id}`);
districtFile("president on each House map", "data-entry/pres_by_boundary_vintage.csv", presByVintageFileRows(), (r) => `${r.boundary_year} ${r.pres_year} ${r.district_id}`);
for (const m of ["2012", "2016", "2018", "2020", "2024"] as const) districtFile(`The Downballot, ${m} lines`, `data-entry/pres_by_cd_downballot/pres_by_cd_${m}_lines.csv`, downballotFileRows(m), (r) => `${r.pres_year} ${r.district}`);
districtFile("Florida 2012 on the 2016 lines", "data-entry/pres_2012_fl_2016_lines.csv", downballotFileRows("fl_2016"), (r) => `${r.pres_year} ${r.district}`);
districtFile("president on older lines from precincts", "data-entry/pres_on_old_lines_precinct.csv", presOldLinesFileRows(), (r) => `${r.boundary_year} ${r.pres_year} ${r.district_name}`);

// President by legislative district: each state's document rebuilt against the files (data-entry/state-leg-pres*/), without "meta".
import { readdirSync } from "node:fs";
import { legPres2012ByEraDocs, legPres2024Docs, legPresByEraDocs, legPresRedrawExtraDocs } from "@/lib/standard/districtFiles";
function legDocs(name: string, folder: string, have: Record<string, unknown>) {
  section(`Legislative district file: ${name}`, (differ) => {
    const files = readdirSync(join(process.cwd(), "data-entry", folder)).filter((f) => /^[A-Z]{2}\.json$/.test(f)).sort();
    differ("states", files.map((f) => f.slice(0, 2)), Object.keys(have).sort());
    let n = 0;
    for (const f of files) {
      const { meta: _meta, ...doc } = JSON.parse(readFileSync(join(process.cwd(), "data-entry", folder, f), "utf8")) as Record<string, Record<string, unknown>>;
      const mine = (have[f.slice(0, 2)] ?? {}) as Record<string, Record<string, unknown>>;
      for (const chamber of new Set([...Object.keys(doc), ...Object.keys(mine)])) {
        const a = doc[chamber] ?? {}, b = mine[chamber] ?? {};
        differ(`${f} ${chamber}: keys, in order`, Object.keys(a), Object.keys(b));
        for (const k of Object.keys(a)) { differ(`${f} ${chamber} ${k}`, a[k], b[k]); n++; }
      }
    }
    return n;
  });
}
legDocs("president 2024 on today's lines", "state-leg-pres2024", legPres2024Docs());
legDocs("president 2016-2024 on every map", "state-leg-pres-by-era", legPresByEraDocs());
legDocs("cells the by-era files lack", "state-leg-pres-redraw-extra", legPresRedrawExtraDocs());
legDocs("president 2012 on the 2012-2015 lines", "state-leg-pres-2012-by-era", legPres2012ByEraDocs());

// The by-district tables the pages import (lib/*.ts), against the generated data/ modules they replace.
// While those modules exist they are compared value for value, and a fingerprint of each is kept
// (data-entry/site_files_2026-12/district_module_prints.json, `-- --write-district-prints`); once they
// are removed the fingerprint is what is compared.
import { createHash } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import { districtPresidentialData } from "@/lib/districtPresidentialData";
import { presByBoundaryVintage } from "@/lib/presByBoundaryVintage";
import { stateLegPres2024 } from "@/lib/stateLegPres2024";
import { stateLegPresByEra } from "@/lib/stateLegPresByEra";
import { stateLegPres2012ByEra } from "@/lib/stateLegPres2012ByEra";
const printsPath = join(process.cwd(), "data-entry", "site_files_2026-12", "district_module_prints.json");
const print = (v: unknown) => createHash("sha256").update(canon(v) ?? "").digest("hex").slice(0, 16);
/** A table's fingerprint: one hash per top-level key, and per second-level key under it. */
const printsOf = (table: Record<string, unknown>) => Object.fromEntries(Object.entries(table).map(([k, v]) => [k, v && typeof v === "object" ? Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k2, v2]) => [k2, print(v2)])) : print(v)]));
const districtModules: [string, string, string, Record<string, unknown>][] = [
  ["president on the 2026 lines", "districtPresidentialData", "districtPresidentialData", districtPresidentialData],
  ["president on each House map", "presByBoundaryVintage", "presByBoundaryVintage", presByBoundaryVintage as unknown as Record<string, unknown>],
  ["president 2024 by legislative district", "stateLegPres2024", "stateLegPres2024", stateLegPres2024],
  ["president by legislative district and era", "stateLegPresByEra", "stateLegPresByEra", stateLegPresByEra],
  ["president 2012 by legislative district and era", "stateLegPres2012ByEra", "stateLegPres2012ByEra", stateLegPres2012ByEra],
  ["president, Senate, governor by district (the copy in forecastData)", "forecastData", "houseStatewideResults", R.houseStatewideResults],
];
const oldModules: Record<string, Record<string, unknown>> = {};
for (const [, file, name] of districtModules) {
  if (!existsSync(join(process.cwd(), "data", `${file}.ts`))) continue;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const table = (require(`../../data/${file}`) as Record<string, Record<string, unknown>>)[name];
  if (table) oldModules[name] = table;
}
if (process.argv.includes("--write-district-prints")) {
  writeFileSync(printsPath, JSON.stringify(Object.fromEntries(Object.entries(oldModules).map(([file, table]) => [file, printsOf(table)])), null, 1) + "\n");
  console.log(`wrote ${printsPath} (${Object.keys(oldModules).length} modules)`);
}
const districtPrints = existsSync(printsPath) ? (JSON.parse(readFileSync(printsPath, "utf8")) as Record<string, Record<string, unknown>>) : {};
for (const [label, , name, have] of districtModules) {
  section(`District table: ${label}`, (differ) => {
    const old = oldModules[name];
    let n = 0;
    if (old) {
      for (const k of new Set([...Object.keys(old), ...Object.keys(have)])) {
        const a = old[k] as Record<string, unknown> | undefined, b = have[k] as Record<string, unknown> | undefined;
        if (!a || !b || typeof a !== "object") { differ(k, a, b); n++; continue; }
        for (const k2 of new Set([...Object.keys(a), ...Object.keys(b)])) {
          const x = a[k2], y = b[k2];
          if (x && y && typeof x === "object" && !Array.isArray(x) && Object.keys(x).length > 40) for (const k3 of new Set([...Object.keys(x), ...Object.keys(y as object)])) { differ(`${k} ${k2} ${k3}`, (x as Record<string, unknown>)[k3], (y as Record<string, unknown>)[k3]); n++; }
          else { differ(`${k} ${k2}`, x, y); n++; }
        }
      }
    }
    const was = districtPrints[name], now = printsOf(have);
    if (was) for (const k of new Set([...Object.keys(was), ...Object.keys(now)])) { differ(`fingerprint ${k}`, was[k], now[k]); n++; }
    else if (!old) differ("no module and no fingerprint to compare with", 1, 0);
    return n;
  });
}

// First counts (runoff and ranked-choice races): each rebuilt against data/firstRoundResults.json.
import { firstRounds } from "@/lib/firstRound";
section("First rounds", (differ) => {
  const file = JSON.parse(readFileSync(join(process.cwd(), "data", "firstRoundResults.json"), "utf8")) as Record<string, Record<string, unknown>>;
  const have = firstRounds() as unknown as Record<string, Record<string, unknown>>;
  differ("keys", Object.keys(file).sort(), Object.keys(have).sort());
  let n = 0;
  for (const [k, fr] of Object.entries(file)) for (const part of Object.keys({ ...fr, ...have[k] })) {
    const a = fr[part], b = have[k]?.[part];
    if (Array.isArray(a) && Array.isArray(b) && a.length === b.length) a.forEach((x, i) => { differ(`${k} ${part} ${i}`, x, b[i]); n++; });
    else { differ(`${k} ${part}`, a, b); n++; }
  }
  return n;
});

let bad = 0;
for (const [name, n, out, corrected] of sections) {
  console.log(`${name}: ${n.toLocaleString()} compared, ${out.length} differ${corrected.length ? `, ${corrected.length} of corrected races` : ""}`);
  for (const line of out.slice(0, 8)) console.log("    " + line);
  for (const line of corrected.slice(0, 8)) console.log("    corrected: " + line);
  bad += out.length;
}
if (applied.length) console.log(`${applied.length} correction(s) applied by the build were taken into account (data/standard/corrections_applied.csv).`);
process.exitCode = bad ? 1 : 0;
