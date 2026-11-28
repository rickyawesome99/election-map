// Precinct arithmetic shared by /precincts (PrecinctExplorer) and the District Finder's precinct
// section: district links, the one-party test, the blended yearly result and the turnout figure.

import { chamberDistrictHref } from "@/lib/statePageLinks";
import type { TrendPoint } from "./PrecinctTrend";
import type { TurnoutPoint } from "./PrecinctTurnout";
import { OFFICES, marginOf, type Office, type StateResults, type StateShell } from "./types";

export const EST_FLAG = 10; // percent of a precinct-year's vote that was fitted from other boundaries before it is italicized

/** What the one-party test reads of a state: its code and each year's statewide sums by office. */
export type ShellSums = { abbr: string; years: Record<string, Partial<Record<Office, Pick<NonNullable<StateShell["years"][string][Office]>, "d" | "r">>>> };

// The district page behind a precinct's district code, or null where the code can't be matched to
// one. House: /house/st-nn. Legislature: the chamber explorer, keyed by the atlas's district key
// (legKey below). MA, NH House and VT codes are the source's own abbreviations, not atlas keys, so they stay unlinked.
export function districtHref(abbr: string, o: Office, code: string, year: number): string | null {
  if (o === "USH") {
    const n = code === "AL" ? 1 : parseInt(code, 10);
    return Number.isFinite(n) && n > 0 ? `/house/${abbr.toLowerCase()}-${String(n).padStart(2, "0")}` : null;
  }
  if (o !== "SLDU" && o !== "SLDL") return null;
  const chamber = o === "SLDU" ? "senate" : "house";
  if (abbr === "MA" || abbr === "VT" || (abbr === "NH" && chamber === "house")) return null;
  const key = legKey(abbr, o, code, year);
  if (!/^\d+[A-Z]?$|^[A-Z]$/.test(key)) return null;
  if (abbr === "MN" && chamber === "house" && /^\d+$/.test(key)) return null; // MN House keys are always 1A/1B
  return chamberDistrictHref(abbr.toLowerCase(), chamber, key);
}

// A precinct file's legislative district code as the site's district key ("1", "1A", "B"). Codes vary
// by source: WA writes "DISTRICT 1, POSITION 1", "001, POSITION 1", or in 2024 "011" (district 01,
// position 1); ID House seats carry a letter ("01A") the site's districts don't. Mirrors leg_key() in
// scripts/precincts/build_one_party.py.
export function legKey(abbr: string, o: Office, code: string, year: number): string {
  let k = code.trim().toUpperCase().replace(/^DISTRICT\s+/, "").replace(/(,\s*POSITION.*|-P\d+)$/, "");
  if (o === "SLDL" && abbr === "WA" && year === 2024 && /^\d{3}$/.test(k)) k = k.slice(0, -1);
  if (o === "SLDL" && abbr === "ID") k = k.replace(/[A-Z]$/, "");
  return k.replace(/^0+(?=\d)/, "");
}

// Races where one of the two parties had no candidate, from public/precincts/one-party.json
// (scripts/precincts/build_one_party.py, built from the site's district-level results). Where that
// file doesn't cover a state-year-office, the fallback is a district (statewide: state) with no votes
// on one side in the precinct rows.
export type OnePartyData = {
  covered: Record<string, Record<string, Office[]>>;
  races: Record<string, Record<string, Partial<Record<Office, Record<string, "D" | "R" | "same">>>>>;
};
type OneParty = { long: string };
const districtSums = new WeakMap<StateResults, Map<Office, Map<string, [number, number]>>>();
function sidesOf(res: StateResults, o: Office, district: string): [number, number] | undefined {
  let byOffice = districtSums.get(res);
  if (!byOffice) districtSums.set(res, (byOffice = new Map()));
  let sums = byOffice.get(o);
  if (!sums) {
    const m = new Map<string, [number, number]>();
    const ds = res.districts[o] ?? [];
    (res.offices[o] ?? []).forEach((row, n) => {
      const d = ds[n];
      if (!d || !row) return;
      const t = m.get(d) ?? [0, 0];
      t[0] += row[0]; t[1] += row[1];
      m.set(d, t);
    });
    byOffice.set(o, (sums = m));
  }
  return sums.get(district);
}
function describeOneParty(kind: "D" | "R" | "same"): OneParty {
  if (kind === "same") return { long: "Both candidates were of one party, so the margin is between two of its candidates, not a D-vs-R race." };
  return { long: `No ${kind === "D" ? "Republican" : "Democrat"} ran, so the margin is not a D-vs-R race.` };
}
export function onePartyRace(shell: ShellSums, res: StateResults | null | undefined, o: Office, i: number, year: number, data: OnePartyData | null): OneParty | null {
  if (!res || o === "PRES") return null;
  const statewide = o === "USS" || o === "USSS" || o === "GOV";
  const district = statewide ? "*" : res.districts[o]?.[i];
  if (!district) return null;
  if (data?.covered[shell.abbr]?.[year]?.includes(o)) {
    const kind = data.races[shell.abbr]?.[year]?.[o]?.[statewide ? "*" : legKey(shell.abbr, o, district, year)];
    return kind ? describeOneParty(kind) : null;
  }
  const sum = statewide ? shell.years[String(year)]?.[o] : undefined;
  const sides = statewide ? (sum ? [sum.d, sum.r] : undefined) : sidesOf(res, o, district);
  if (!sides || (sides[0] > 0 && sides[1] > 0) || sides[0] + sides[1] === 0) return null;
  return describeOneParty(sides[1] === 0 ? "D" : "R");
}
export const ONE_PARTY_OPACITY = 0.45;

// TPL's race types for the precinct offices. Both legislative chambers are "L", averaged equally.
const TPL_TYPE: Record<Office, string> = { PRES: "P", USS: "S", USSS: "S", GOV: "G", USH: "H", SLDU: "L", SLDL: "L" };
/** TPL's base race-type weights (data/tplModelData.ts), handed down by the server page. */
export type TplWeights = { presidential: Record<string, number>; midterm: Record<string, number> };

// One year's blended result for a precinct: contested races at face value (estimates kept), averaged
// within each race type, then weighed by TPL's type weights renormalized over the types present.
export function blendYear(shell: ShellSums, res: StateResults, i: number, year: number, oneParty: OnePartyData | null, weights: TplWeights): TrendPoint | null {
  const W = year % 4 === 0 ? weights.presidential : weights.midterm;
  const byType = new Map<string, { office: Office; margin: number }[]>();
  for (const o of OFFICES) {
    const m = marginOf(res.offices[o]?.[i]);
    if (m === null || onePartyRace(shell, res, o, i, year, oneParty)) continue;
    const t = TPL_TYPE[o];
    if (!W[t]) continue;
    byType.set(t, [...(byType.get(t) ?? []), { office: o, margin: m }]);
  }
  const total = [...byType.keys()].reduce((sum, t) => sum + W[t], 0);
  if (total <= 0) return null;
  const parts = [...byType].flatMap(([t, rows]) => rows.map((r) => ({ ...r, weight: W[t] / total / rows.length })));
  return { year, margin: parts.reduce((sum, p) => sum + p.weight * p.margin, 0), parts };
}

/** A year's turnout for a precinct: the votes cast in its biggest race (uncontested races count). */
export function turnoutPoint(res: StateResults, i: number, year: number): TurnoutPoint | null {
  let best: TurnoutPoint | null = null;
  for (const o of OFFICES) {
    const row = res.offices[o]?.[i];
    const votes = row ? row[0] + row[1] + row[2] : 0;
    if (votes > (best?.votes ?? 0)) best = { year, votes, office: o, est: (res.est?.[o]?.[i] ?? 0) > EST_FLAG };
  }
  return best;
}
