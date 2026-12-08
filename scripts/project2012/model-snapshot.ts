// Project 2012 guard: dumps every State/District TPL, a fifth of County TPLs and the whole WAR table to one
// JSON file. Run before and after a data merge and diff the two files: until the TPL phase, nothing may move.
//   npx tsx --conditions=react-server scripts/project2012/model-snapshot.ts /path/out.json
import { writeFileSync } from "fs";
import { statesData } from "@/data/statesData";
import { houseData } from "@/data/forecastData";
import { countyPresidentialData } from "@/data/countyPresidentialData";
import { calculateStateModel, calculateDistrictTpl, calculateCountyModel, computeWarTable } from "@/lib/tplCompute";
import { computeLegWarTable } from "@/lib/stateLegWar";
const out: Record<string, unknown> = {};
out.state = Object.fromEntries(statesData.map((s) => { const m = calculateStateModel(s.abbr, s.name); return [s.abbr, [m.tpl, m.races.length]]; }));
out.district = Object.fromEntries(houseData.map((d) => [d.id, calculateDistrictTpl(d.id)]));
out.county = Object.fromEntries(Object.keys(countyPresidentialData).filter((_, i) => i % 5 === 0).map((f) => { const m = calculateCountyModel(f); return [f, m ? [m.tpl, m.races.length] : null]; }));
const war = computeWarTable();
out.war = war.map((r) => JSON.stringify(r));
const leg = computeLegWarTable();
out.legCount = leg.length;
out.legSum = leg.reduce((a, r) => a + ((r as unknown as { war: number }).war || 0), 0);
writeFileSync(process.argv[2], JSON.stringify(out));
console.log("states", Object.keys(out.state as object).length, "war rows", war.length, "leg", leg.length);
