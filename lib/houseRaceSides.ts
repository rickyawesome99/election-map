import { readFileSync } from "fs";
import { pastFileRows } from "@/lib/standard/records";
import { join } from "path";
import { results2026SeatRows } from "@/lib/results2026Seats";

// Who sat in each slot of a U.S. House race, from the site's own race rows (data-entry/house_past_results.csv,
// lib/results2026Seats.ts). The precinct files hold a House race by SLOT: its top two in the D and R columns whatever
// their party, so a race with no Democrat (WI-8 2022: Gallagher and a Libertarian) looks contested there. Anything
// that needs to know whether a House race really had a Democrat and a Republican reads it here.
//
// No "server-only" import: scripts/buildStateLegBallot.ts (plain tsx) reads it as well as lib/stateLegDistrictRows.ts.

export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows;
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""])));
}
export const dataEntryCsv = (name: string) => parseCsv(readFileSync(join(process.cwd(), "data-entry", name), "utf8"));
export const num = (s: string | undefined) => Number(String(s ?? "").replace(/,/g, "")) || 0;

/** A slot's party from a race row's candidate cell: blank = nobody, "Name (I)" = that tag, else the slot's own party. */
export function slotParty(name: string | undefined, own: "D" | "R"): string | null {
  const n = (name ?? "").trim();
  if (!n) return null;
  const tag = n.match(/\(([A-Z]{1,3})\)\s*$/);
  return tag ? tag[1] : own;
}

const writeInScale = (own: number, other: number) => own < 5 && (other >= 90 || own < 2);
/** Both sides drew more than a write-in-scale vote (WI-3 2016: Kind 257,401 v. a 169-vote Republican is no contest), as in classifyEligibility. */
export function bothSidesFilled(d: number, r: number, total: number): boolean {
  if (d <= 0 || r <= 0 || total <= 0) return false;
  const dp = (d / total) * 100, rp = (r / total) * 100;
  return !writeInScale(dp, rp) && !writeInScale(rp, dp);
}

export type SlotRow = { d: string | null; r: string | null; dVotes: number; rVotes: number };

let house: Map<string, SlotRow> | null = null;
/** "ST-YEAR-NN" (NN as the race row writes it, e.g. "08", "AL") → the race's slots. */
export function houseRaceRows(): Map<string, SlotRow> {
  if (house) return house;
  house = new Map();
  for (const r of pastFileRows("house")) {
    const cd = r.district_name.split("-")[1];
    house.set(`${r.state_abbr}-${r.year}-${cd}`, { d: slotParty(r.dem_candidate, "D"), r: slotParty(r.rep_candidate, "R"), dVotes: num(r.dem_votes), rVotes: num(r.rep_votes) });
  }
  for (const r of results2026SeatRows()) {
    if (r.office !== "house") continue;
    house.set(`${r.state}-2026-${r.label.split("-")[1]}`, { d: r.dem_name ? (r.dem_party || "D") : null, r: r.rep_name ? (r.rep_party || "R") : null, dVotes: num(r.dem_votes), rVotes: num(r.rep_votes) });
  }
  return house;
}

/** Did this House race have a Democrat and a Republican, each with more than a write-in-scale vote?
 *  null where the site holds no row for it. `cd` is the district number ("8", "08"; an at-large seat is "01"). */
export function houseRaceContested(abbr: string, year: number, cd: string): boolean | null {
  const n = Number(cd);
  const row = houseRaceRows().get(`${abbr}-${year}-${String(Number.isFinite(n) && n > 0 ? n : 1).padStart(2, "0")}`);
  return row ? row.d === "D" && row.r === "R" && bothSidesFilled(row.dVotes, row.rVotes, row.dVotes + row.rVotes) : null;
}
