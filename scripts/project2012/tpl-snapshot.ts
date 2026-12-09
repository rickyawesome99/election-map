// Project 2012, Phase 7: every lean and the fit behind it, to one JSON file, so a model change can be
// reported as before / after.
//   npx tsx --conditions=react-server scripts/project2012/tpl-snapshot.ts /path/out.json [--leg]
import { writeFileSync } from "fs";
import { statesData } from "@/data/statesData";
import { houseData } from "@/data/forecastData";
import { countyPresidentialData } from "@/data/countyPresidentialData";
import { stateLegDistricts, type Chamber } from "@/data/stateLegDistricts";
import { districtRaceRows } from "@/lib/stateLegDistrictRows";
import { legDistrictModel } from "@/lib/stateLegTpl";
import { calculateStateModel, calculateDistrictModel, calculateCountyModel, getTplFit } from "@/lib/tplCompute";

const fit = getTplFit();
const out: Record<string, unknown> = { E: fit.E, incumbency: fit.incumbency, incumbencyN: fit.incumbencyN, neutral: fit.neutral && { shift: fit.neutral.shift, slope: fit.neutral.slope, points: fit.neutral.points }, lean: fit.lean, rowsUsed: fit.rowsUsed };
out.state = Object.fromEntries(statesData.map((s) => { const m = calculateStateModel(s.abbr, s.name); return [s.abbr, { tpl: m.tpl, rows: m.races.length, years: Object.fromEntries(m.yearAggregations.filter((y) => y.racesPresent.length > 0).map((y) => [y.year, +y.WRS.toFixed(3)])) }]; }));
out.district = Object.fromEntries(houseData.map((d) => { const m = calculateDistrictModel(parseInt(d.id, 10).toString()); return [d.name, { tpl: m.tpl, rows: m.races.length }]; }));
out.county = Object.fromEntries(Object.keys(countyPresidentialData).map((f) => { const m = calculateCountyModel(f); return [f, m ? { tpl: m.tpl, rows: m.races.length } : null]; }));
if (process.argv.includes("--leg")) {
  const leg: Record<string, number> = {};
  for (const abbr of Object.keys(stateLegDistricts).sort()) for (const chamber of ["house", "senate"] as Chamber[]) {
    const roster = stateLegDistricts[abbr]?.[chamber];
    if (!roster?.length) continue;
    for (const [key, rows] of districtRaceRows(abbr, chamber, roster)) leg[`${abbr} ${chamber} ${key}`] = legDistrictModel(abbr, chamber, rows).tpl;
  }
  out.leg = leg;
}
writeFileSync(process.argv[2], JSON.stringify(out));
console.log("E", JSON.stringify(Object.fromEntries(Object.entries(fit.E).map(([y, e]) => [y, +e.toFixed(2)]))), "inc", JSON.stringify(fit.incumbency), "neutral", fit.neutral?.shift.toFixed(2), fit.neutral?.slope.toFixed(2), "rows", fit.rowsUsed);
