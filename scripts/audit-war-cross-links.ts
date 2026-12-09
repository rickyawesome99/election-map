// Every candidate whose legislative record is joined to a federal or statewide one by name (lib/stateLegWar.ts
// crossLinks), with both sets of races, as CSV on stdout. A wrong join (two people of one name, state and
// party) goes in CROSS_DIFFERENT_PEOPLE there.
//   npx tsx --conditions=react-server scripts/audit-war-cross-links.ts > links.csv
import { crossLinkList } from "@/lib/stateLegWar";
const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
console.log("slug,state,party,federal_races,legislative_races");
for (const l of crossLinkList().sort((a, b) => a.state.localeCompare(b.state) || a.slug.localeCompare(b.slug))) console.log([l.slug, l.state, l.party, l.federal.join("; "), l.legislative.join("; ")].map(esc).join(","));
