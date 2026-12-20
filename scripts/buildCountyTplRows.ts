// County TPL's State Legislature and Statewide offices rows for every county → data/generated/county-tpl-rows.json
// (gitignored; read by lib/countyTplRows.ts for calculateCountyModel). Adopted 2026-12-20.
//
// Runs before every `next build` and `next dev` (npm's prebuild / predev hooks, after chamber-margins, whose file it
// reads), or by hand after the precinct returns, the statewide county results or the state-leg results change:
//   npx tsx --conditions=react-server scripts/buildCountyTplRows.ts [--check]
//
// The rows are lib/countyLegRows.ts countyTplRowsBuilt, unchanged; built ahead because they sum precinct files no
// server bundle may carry. --check compares the file on disk with a fresh build and exits 1 on any difference.

import fs from "node:fs";
import path from "node:path";
import { countyPresidentialData } from "@/data/countyPresidentialData";
import { countyTplRowsBuilt } from "@/lib/countyLegRows";
import type { CountyTplRowData, CountyTplRowsFile } from "@/lib/countyTplRows";

const OUT = path.join(process.cwd(), "data", "generated", "county-tpl-rows.json");

const counties: Record<string, CountyTplRowData[]> = {};
for (const [fips, c] of Object.entries(countyPresidentialData)) {
  const rows = countyTplRowsBuilt(fips, c.state);
  if (rows.length) counties[fips] = rows;
}

if (process.argv.includes("--check")) {
  const onDisk = JSON.parse(fs.readFileSync(OUT, "utf8")) as CountyTplRowsFile;
  const fresh = JSON.parse(JSON.stringify(counties)) as Record<string, CountyTplRowData[]>;
  const keys = new Set([...Object.keys(fresh), ...Object.keys(onDisk.counties)]);
  let bad = 0;
  for (const k of keys) if (JSON.stringify(fresh[k]) !== JSON.stringify(onDisk.counties[k])) { bad++; if (bad <= 10) console.log(`  differs: ${k}`); }
  console.log(bad ? `County TPL rows: ${bad} count${bad === 1 ? "y" : "ies"} differ from ${OUT}` : `County TPL rows: ${keys.size} counties match ${OUT}`);
  process.exit(bad ? 1 : 0);
}

const file: CountyTplRowsFile = { generatedAt: new Date().toISOString(), counties };
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(file));
const all = Object.values(counties).flat();
console.log(`County TPL rows: ${Object.keys(counties).length} counties, ${all.filter((r) => r.type === "L").length} legislature + ${all.filter((r) => r.type === "X").length} statewide rows → ${path.relative(process.cwd(), OUT)} (${(fs.statSync(OUT).size / 1024).toFixed(0)} KB)`);
