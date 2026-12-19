#!/usr/bin/env node
/**
 * Regenerates data/stateLegRedistricting.ts from data-entry/state-leg-redistricting/{ABBR}.json -
 * the per-district redistricting history (what each district is made of in terms of the previous
 * map's districts, counties gained and lost, and a generated description) built by
 * scripts/build-state-leg-redistricting.py.
 *
 * Each entry also gets its presidential margin pair, by the rule the House pages use: the last
 * presidential election before the new map was first used, counted on the old lines and on the
 * new ones (same votes, so the change is what the redraw did). A map's first election is the
 * calendar's (data/stateLegCalendar.ts), matched to boundary vintages the way
 * build-state-leg-redistricting.py's label_of does. Sources: data-entry/state-leg-pres-by-era/
 * (2016, 2020, 2024), data-entry/state-leg-pres-2012-by-era/ (2012), and
 * data-entry/state-leg-pres-redraw-extra/ (cells the by-era file lacks). The number is shown in
 * the page's bar, so the description's old "2020 presidential margin …" sentence is dropped.
 *
 * The `contributors` arrays are also the population-weighted old-to-new crosswalk the 2026
 * projection uses to relocate pre-redraw results onto today's lines.
 *
 * Usage: node scripts/build-state-leg-redistricting.mjs
 */
import { readFileSync, writeFileSync, readdirSync, existsSync } from "fs";

const SRC_DIR = "data-entry/state-leg-redistricting";
const OUT_FILE = "data/stateLegRedistricting.ts";

const PRES_YEARS = [2008, 2012, 2016, 2020, 2024];
const readJson = (path) => (existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : {});
const calSrc = readFileSync("data/stateLegCalendar.ts", "utf8");
const CALENDAR = JSON.parse(calSrc.slice(calSrc.indexOf("= {", calSrc.indexOf("export const stateLegCalendar")) + 2).trim().replace(/;$/, ""));
const PRES_SENTENCE = / ?\d{4} presidential margin (?:Even |\S+) on the .+? lines → (?:Even |\S+) on the .+? lines\.$/;

let missingPairs = [];
let relabelled = 0;
let unchangedCount = 0;
const files = existsSync(SRC_DIR) ? readdirSync(SRC_DIR).filter((f) => /^[A-Z]{2}\.json$/.test(f)).sort() : [];
const data = {};
let transitions = 0;
let districts = 0;
for (const file of files) {
  const abbr = file.replace(/\.json$/, "");
  const parsed = JSON.parse(readFileSync(`${SRC_DIR}/${file}`, "utf8"));
  const byEra = readJson(`data-entry/state-leg-pres-by-era/${abbr}.json`);
  const by2012 = readJson(`data-entry/state-leg-pres-2012-by-era/${abbr}.json`);
  const extra = readJson(`data-entry/state-leg-pres-redraw-extra/${abbr}.json`);
  /** The presidential margin of `year` for district `code` on `era`'s lines, or null. */
  const margin = (chamber, era, code, year) => {
    const fromExtra = extra[chamber]?.[era]?.[code]?.[year]?.margin;
    if (fromExtra != null) return fromExtra;
    if (year === 2012) return by2012[chamber]?.[era]?.[code]?.margin ?? null;
    return byEra[chamber]?.[era]?.[code]?.[year]?.margin ?? null;
  };
  const out = {};
  for (const chamber of ["house", "senate"]) {
    if (!parsed[chamber]) continue;
    const oldEras = Object.keys(byEra.meta?.eras?.[chamber] ?? {}).filter((e) => e !== "current").sort((a, b) => +a - +b);
    const cal = CALENDAR[abbr]?.[chamber]?.eras ?? [];
    const firstYear = (era) => {
      if (era === "current") return cal.at(-1)?.firstYear ?? null;
      const i = oldEras.indexOf(era);
      const j = cal.length - 1 - (oldEras.length - i);
      return i >= 0 && j >= 0 && j < cal.length ? cal[j].firstYear : null;
    };
    out[chamber] = {};
    for (const [toEra, block] of Object.entries(parsed[chamber])) {
      transitions += 1;
      districts += Object.keys(block).length;
      const fy = firstYear(toEra);
      const presYear = fy == null ? null : Math.max(...PRES_YEARS.filter((y) => y < fy));
      const round2 = (v) => (v == null ? null : Math.round(v * 100) / 100);
      // Each old district's population, from the new districts it went into, so a district can be
      // tested from both sides: nothing added AND nothing given up.
      const oldPop = {};
      for (const e of Object.values(block)) for (const c of e.contributors) oldPop[c.key] = (oldPop[c.key] ?? 0) + e.pop2020 * c.popPct / 100;
      out[chamber][toEra] = Object.fromEntries(Object.entries(block).map(([code, e]) => {
        const { pres2020Old: _o, pres2020New: _n, ...rest } = e;
        const presOld = presYear == null ? null : round2(margin(chamber, e.fromEra, code, presYear));
        const presNew = presYear == null ? null : round2(margin(chamber, toEra, code, presYear));
        if (presNew == null) missingPairs.push(`${abbr} ${chamber} ${e.fromEra}->${toEra} ${code} (${presYear})`);
        const addedNothing = e.retainedPopPct >= 99.5 && e.contributors.length === 1;
        const oldKeptPct = oldPop[code] ? (100 * e.pop2020 * e.retainedPopPct / 100) / oldPop[code] : 0;
        const unchanged = addedNothing && oldKeptPct >= 99.5;
        let text = e.text.replace(PRES_SENTENCE, "");
        // The generator's "Lines unchanged" looked only at what the new district is made of; one
        // whose old version also gave up territory did change.
        if (addedNothing && !unchanged) {
          text = text.replace(/^Lines unchanged from the (.+?) map\./, (_m, from) => {
            relabelled += 1;
            return `Gave up territory from the ${from} map: ${Math.round(oldKeptPct)}% of the old district's population is still in it, and nothing was added.`;
          });
        }
        if (unchanged) unchangedCount += 1;
        return [code, { ...rest, text, firstYear: fy, unchanged, presYear, presOld, presNew }];
      }));
    }
  }
  if (Object.keys(out).length) data[abbr] = out;
}

const header = `import type { Chamber } from "./stateLegDistricts";

// Per-district redistricting history for every state legislative chamber, one record per district
// per map transition: what the NEW district is made of in terms of the previous map's districts
// (population-weighted, from Dave's Redistricting 2020-VTD populations area-apportioned onto the
// intersection of the two maps), the counties it gained and lost, and the last presidential election
// before the new map counted on both sets of lines. Auto-generated by scripts/build-state-leg-redistricting.mjs from
// data-entry/state-leg-redistricting/{ABBR}.json (scripts/build-state-leg-redistricting.py).
// Do not edit by hand.
//
// SERVER-ONLY: several megabytes. Pages read per-chamber slices.
//
// Keyed state -> chamber -> the era the district was redrawn INTO ("current" or the superseded
// boundary vintage from data/stateLegHistoricalMaps.ts) -> district key. \`contributors\` is the
// crosswalk the 2026 projection uses to relocate pre-redraw results onto today's lines.

export type RedistrictingContributor = { key: string; popPct: number; areaPct: number };
export type RedistrictingCounty = { county: string; popPct: number };

export type StateLegRedistrictingEntry = {
  fromEra: string;
  toEra: string;
  /** Share of the new district's population that lived in the same-keyed district of the previous map. */
  retainedPopPct: number;
  retainedAreaPct: number;
  pop2020: number;
  /** Previous-map districts the new one draws from, population shares descending (>= 0.5%). */
  contributors: RedistrictingContributor[];
  /** County composition of the new district, population shares (>= 0.5%). */
  counties: RedistrictingCounty[];
  countiesGained: RedistrictingCounty[];
  countiesLost: RedistrictingCounty[];
  /** Generated description: geography only; the presidential shift is presOld → presNew. */
  text: string;
  /** The first general election held on the new map (data/stateLegCalendar.ts). */
  firstYear: number | null;
  /** Lines did not move: nothing added to the district and nothing taken from it. */
  unchanged: boolean;
  /** The last presidential election before the new map was first used. */
  presYear: number | null;
  /** That election's margin (R-positive) on the old lines (same-keyed district; null if the number
   *  did not exist on the old map) and on the new lines. */
  presOld: number | null;
  presNew: number | null;
};

export type StateLegRedistricting = Record<string, Record<string, StateLegRedistrictingEntry>>;

export const stateLegRedistricting: Record<string, Partial<Record<Chamber, StateLegRedistricting>>> = `;

writeFileSync(OUT_FILE, `${header}${JSON.stringify(data, null, 1)};\n`);
console.log(`wrote ${OUT_FILE}: ${Object.keys(data).length} states, ${transitions} chamber-transitions, ${districts} district-transitions`);
console.log(`unchanged (both ways): ${unchangedCount}; "Lines unchanged" rewritten as a loss of territory: ${relabelled}`);
console.log(`districts with no new-lines presidential figure: ${missingPairs.length}${missingPairs.length ? "\n  " + missingPairs.slice(0, 40).join("\n  ") : ""}`);
