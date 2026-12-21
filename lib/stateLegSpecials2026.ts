import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseCsv } from "@/lib/turnout";

/** The party of the member who left each seat a November 2026 special filled, from the specials
 *  file's vacancy note ("William Brown (D) died June 8, 2026"), keyed "MS-house-70". */
export function vacatedParties(): Map<string, "D" | "R" | "I"> {
  const rows = parseCsv(readFileSync(join(process.cwd(), "data-entry", "state-leg-specials-2026.csv"), "utf8"));
  const m = new Map<string, "D" | "R" | "I">();
  for (const r of rows) {
    const party = r.vacancy.match(/\(([DRI])\)/)?.[1];
    if (party) m.set(`${r.state}-${r.chamber}-${r.district}`, party as "D" | "R" | "I");
  }
  return m;
}
