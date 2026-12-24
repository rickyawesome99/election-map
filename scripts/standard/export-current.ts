// Dumps the district source modules to .standard-work/current/districts.json for the standard
// build (scripts/standard/build.py), which runs this itself at the start of every build.
//
//   npx tsx --conditions=react-server scripts/standard/export-current.ts
//
// It reads hand-kept data modules only: today's congressional districts and the years their lines
// changed, today's legislative districts, each chamber's map eras, and the map each past
// legislative election was held on. It reads no results loader and no site index, so nothing
// the standard produces comes back in as an input. People are not exported: the candidate list
// is data/edits/candidate_names.csv, and a person's years come from the build's own totals.

import fs from "node:fs";
import path from "node:path";
import * as F from "@/data/forecastData";
import { stateLegDistricts } from "@/data/stateLegDistricts";
import { stateLegHistoricalMaps } from "@/data/stateLegHistoricalMaps";
import { stateLegCalendar } from "@/data/stateLegCalendar";
import { stateLegOldMapYear } from "@/lib/stateLegMapLabel";
import { statesData } from "@/data/statesData";

const OUT = path.join(process.cwd(), ".standard-work", "current");
fs.mkdirSync(OUT, { recursive: true });

// Congressional: the years each district's lines changed (2026 numbering), and today's districts.
const house = {
  boundaryYears: Object.fromEntries(Object.entries(F.houseDistrictInfo).map(([id, h]) => [id, h.map((e) => e.year).sort()])),
  current: F.houseData.map((r) => ({ id: r.id, name: r.name })),
};
// State legislative: today's districts, each chamber's map eras, and for each past election the
// map (first year used) it was held on. The districts each election reported are read by the
// build from data-entry/state-leg-results/.
const legCurrent: unknown[] = [];
for (const [abbr, chambers] of Object.entries(stateLegDistricts)) for (const [chamber, list] of Object.entries(chambers)) for (const d of list ?? [])
  legCurrent.push({ abbr, chamber, number: d.number, id: d.id, seats: d.seats ?? null, incumbents: d.incumbents?.length ?? null });
const legEras: unknown[] = [];
for (const [abbr, chambers] of Object.entries(stateLegCalendar)) for (const [chamber, cal] of Object.entries(chambers))
  for (const e of cal?.eras ?? []) legEras.push({ abbr, chamber, firstYear: e.firstYear, lastYear: e.lastYear, totalSeats: e.totalSeats });
const legMapYears: unknown[] = [];
for (const [abbr, chambers] of Object.entries(stateLegHistoricalMaps)) for (const [chamber, years] of Object.entries(chambers ?? {}))
  for (const [year, vintage] of Object.entries(years ?? {}))
    legMapYears.push({ abbr, chamber, year: Number(year), mapYear: vintage == null ? null : stateLegOldMapYear(abbr, chamber as "house" | "senate", vintage as never) });

fs.writeFileSync(path.join(OUT, "districts.json"), JSON.stringify({ house, legCurrent, legEras, legMapYears, states: statesData.map((s) => ({ abbr: s.abbr, name: s.name, id: s.id })) }));
console.log("districts.json", (fs.statSync(path.join(OUT, "districts.json")).size / 1024).toFixed(0), "KB");
