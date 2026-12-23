// public/state-leg-results/{ABBR}.json: one state's legislative results, year -> chamber, for the
// browser to fetch when a reader picks a past year (lib/useStateLegResults.ts). Written from
// data/standard/ through lib/stateLegResults.ts. Run: npm run standard:state-leg-files
// `--check` writes nothing and reports files that would change.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { stateLegResults } from "@/lib/stateLegResults";

const OUT = join(process.cwd(), "public", "state-leg-results");
const check = process.argv.includes("--check");
const want = new Map(Object.entries(stateLegResults).map(([abbr, byYear]) => [`${abbr}.json`, JSON.stringify(byYear)]));
const have = existsSync(OUT) ? readdirSync(OUT).filter((f) => f.endsWith(".json")) : [];

/** Same content whatever the order of an object's keys. */
const canon = (text: string) => JSON.stringify(JSON.parse(text), (_k, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]])) : v));
let changed = 0, reordered = 0;
for (const [file, text] of want) {
  const old = have.includes(file) ? readFileSync(join(OUT, file), "utf8") : null;
  if (old === text) continue;
  if (old != null && canon(old) === canon(text)) reordered++;
  else { changed++; if (check) console.log("differs", file); }
}
const stale = have.filter((f) => !want.has(f));
if (check) {
  console.log(`${want.size} files; ${changed} differ in content, ${reordered} only in the order of keys, ${stale.length} no longer written`);
  process.exitCode = changed || stale.length ? 1 : 0;
} else {
  mkdirSync(OUT, { recursive: true });
  for (const f of stale) rmSync(join(OUT, f));
  let bytes = 0;
  for (const [file, text] of want) { writeFileSync(join(OUT, file), text); bytes += text.length; }
  console.log(`Wrote ${want.size} files to public/state-leg-results/ (${(bytes / 1e6).toFixed(2)} MB)`);
}
