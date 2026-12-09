// Project 2012, Phase 8: every legislative WAR row to one JSON file, for a before/after comparison.
//   npx tsx --conditions=react-server scripts/project2012/leg-war-snapshot.ts /path/out.json
import { writeFileSync } from "fs";
import { computeLegWarTable } from "@/lib/stateLegWar";
const rows = computeLegWarTable();
writeFileSync(process.argv[2], JSON.stringify(rows));
console.log(rows.length, "rows");
