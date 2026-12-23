import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseCsv } from "@/lib/turnout";
import { shownCandidate } from "@/lib/standard/names";
import { FILED_NAMES } from "@/lib/standard/tables";

// The saved 2026 results for Senate, governor and U.S. House seats (data-entry/results_2026_seats.csv,
// written by scripts/build-results-snapshot.ts in the spellings its sources use). Every reader takes
// the rows from here, so every name is the standard's (docs/data-standard.md, "Names").

const NAME_COLUMNS = ["dem_name", "rep_name", "seat_holder", "winner_name"];

let cache: Record<string, string>[] | null = null;
function load(): Record<string, string>[] {
  if (cache) return cache;
  const rows = parseCsv(readFileSync(join(process.cwd(), "data-entry", "results_2026_seats.csv"), "utf8"));
  if (!FILED_NAMES) {
    for (const r of rows) {
      for (const c of NAME_COLUMNS) if (r[c]) r[c] = shownCandidate(r[c], r.state);
      // "Mary Peltola (Democratic) 144583; Dan Sullivan (Republican) 132022; …"
      if (r.candidates) {
        r.candidates = r.candidates.split("; ").map((part) => {
          const m = /^(.*?)( \([^()]*\) \d+)$/.exec(part);
          return m ? shownCandidate(m[1], r.state) + m[2] : part;
        }).join("; ");
      }
    }
  }
  return (cache = rows);
}

/** One row per seat, names on the standard's spelling. A fresh copy of each row, safe to change. */
export function results2026SeatRows(): Record<string, string>[] {
  return load().map((r) => ({ ...r }));
}
