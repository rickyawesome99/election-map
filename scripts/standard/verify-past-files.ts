// Checks that the four past-results files (data-entry/{office}_past_results.csv), which the standard build
// reads, come back row for row from data/standard/ through pastFileRows (lib/standard/records.ts): same rows,
// same order, same value in every column the loader gives. Numbers are compared as numbers (the files write
// "63,851" and "46.30").
//
//   npm run standard:verify-past-files
//
// One difference is known and listed, not failed: the presidential file prints Pennsylvania 2024's margin as
// 1.70 where its votes give 1.71 (the standard computes margins from votes).
// A race the build has applied a correction to (data/standard/corrections_applied.csv) is expected to differ from
// its file in its votes, shares and margin: those are counted as corrected, not as differences.
import { readFileSync } from "node:fs";
import { pastFileRows, type PastFileOffice } from "@/lib/standard/records";
import { parseCsv } from "@/lib/turnout";

const NUM = new Set(["dem_pct", "rep_pct", "margin", "dem_votes", "rep_votes", "vote_margin", "total_votes", "year", "electoral_votes", "class", "seat", "district_id"]);
const KNOWN = new Set(["president|2024|PA|margin"]);
const VOTE_COLS = new Set(["dem_pct", "rep_pct", "margin", "dem_votes", "rep_votes", "vote_margin", "total_votes"]);
const corrected = new Set(
  (parseCsv(readFileSync("data/standard/corrections_applied.csv", "utf8")) as Record<string, string>[])
    .filter((c) => c.level === "total")
    .map((c) => { const [year, st, office, district] = c.race_id.split("-"); return `${office}|${year}|${st}|${office === "house" ? district : ""}`; }),
);
let bad = 0;
for (const office of ["house", "senate", "governor", "president"] as PastFileOffice[]) {
  const file = parseCsv(readFileSync(`data-entry/${office}_past_results.csv`, "utf8")) as Record<string, string>[];
  const mine = pastFileRows(office);
  const key = (r: Record<string, string>) => `${r.year}|${office === "house" ? r.district_name : r.state_abbr}|${r.class ?? ""}|${(r.type ?? "").toLowerCase()}`;
  let differ = 0, known = 0, fixed = 0;
  const first: string[] = [];
  if (file.length !== mine.length) { differ++; first.push(`the file has ${file.length} rows, the standard gives ${mine.length}`); }
  for (let i = 0; i < Math.min(file.length, mine.length); i++) {
    const f = file[i], m = mine[i];
    if (key(f) !== key(m)) { differ++; if (first.length < 5) first.push(`row ${i + 2}: file ${key(f)}, standard ${key(m)}`); continue; }
    for (const c of Object.keys(m)) {
      const a = NUM.has(c) ? (f[c] ?? "").replace(/,/g, "") : f[c] ?? "", b = m[c];
      const same = NUM.has(c) ? (a === "" && (b === "" || b === "0")) || Number(a) === Number(b) : a === b;
      if (same) continue;
      if (KNOWN.has(`${office}|${f.year}|${f.state_abbr}|${c}`)) { known++; continue; }
      if (VOTE_COLS.has(c) && corrected.has(`${office}|${f.year}|${f.state_abbr.slice(0, 2)}|${office === "house" ? String(Number(f.district_name.slice(3))) : ""}`)) { fixed++; continue; }
      differ++;
      if (first.length < 5) first.push(`row ${i + 2} ${key(f)} ${c}: file ${JSON.stringify(a)}, standard ${JSON.stringify(b)}`);
    }
  }
  console.log(`${office}: ${file.length} rows, ${differ} differ${known ? `, ${known} known` : ""}${fixed ? `, ${fixed} figures of corrected races` : ""}`);
  for (const l of first) console.log("   ", l);
  bad += differ;
}
process.exit(bad ? 1 : 0);
