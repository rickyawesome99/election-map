import "server-only";
/**
 * County TPL's State Legislature and Statewide offices rows, built from the precinct returns and the statewide
 * county results. ADOPTED 2026-12-20 (user: parity with State TPL). Run at build time only, by
 * scripts/buildCountyTplRows.ts → data/generated/county-tpl-rows.json, which lib/countyTplRows.ts serves to
 * calculateCountyModel; this module reads precinct files and must not be imported by a page or route.
 *
 * STATE LEGISLATURE (type L), ONE row per county-year, both chambers pooled as State TPL's row pools them
 * (lib/chamberMargins.ts legislatureRowPool):
 *   - the part of the county in Democrat-v-Republican seats at its own margin, on its votes, less the contributing
 *     seats' incumbency and money terms (Legislative TPL's, lib/stateLegTpl.ts; tested better than none: in a
 *     county one or two seats can make the whole row, where in a state they average out);
 *   - the part in unopposed seats estimated as State TPL estimates an unopposed seat: its own presidential margin
 *     plus the gap the chamber's contested seats ran from theirs that year (the state's fitted a + b̃·(clamp(P) −
 *     center), data/generated/chamber-margins.json), on its votes. A chamber with no gap to borrow (under five
 *     contested seats) keeps the presidential margin and that presidential year's environment, as the state's
 *     "unopposed seats" row does;
 *   - full weight (IMPUTED_LEG_ROW_WEIGHT 1); the county's L year is Huber-checked against its statewide lean in
 *     aggregateYears (COUNTY_CHECKED_TYPES), as its House years are.
 *   Seats not up (staggered senates) are left out: the House covers the county, and their estimate would be the
 *   presidential margin plus the same gap.
 *
 * STATEWIDE OFFICES (type X), one row per county-year as State TPL's (lib/statewideTplRow.ts): the year's
 * Democrat-v-Republican down-ballot statewide races, each at the county's own margin
 * (data-entry/statewide/statewide_county_results.csv) less the race's incumbency strip (the state row's figure),
 * averaged; row weight n/(n + STATEWIDE_ROW_K) on the races the county has; no Huber (a county's statewide rows
 * are not checked against the state's lean).
 *
 * Tests (scripts/countyTplValidation.ts, 2026-12-20; mean |leftover| by county / vote-weighted):
 *   forward  — before 3.773 / 4.547, Legislature 3.732 / 4.519, both 3.752 / 4.579 (the statewide row costs a little);
 *   same-year — before 4.259 / 5.009, Legislature 3.825 / 4.266, both 3.550 / 3.918.
 * The same split State TPL's row showed; adopted on the same-year gain, as there.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Chamber } from "../data/stateLegDistricts";
import { TPL_GLOBAL_CONSTANTS as G, TPL_FIRST_YEAR } from "../data/tplModelData";
import { LEG_NOT_UP_SLOPE_K } from "./tplCompute";
import type { CountyTplRowData } from "./countyTplRows";
import { getChamberMargins } from "./chamberMargins";
import { legDistrictModel } from "./stateLegTpl";
import { districtRaceRows, voteMargin } from "./stateLegDistrictRows";
import { statewideTplRows } from "./statewideTplRow";

export type CountyExtraOptions = {
  leg?: boolean;
  statewide?: boolean;
  /** Take the seats' incumbency and money terms off the contested part (adopted); off = State TPL's bare row. */
  strips?: boolean;
};

let opts: CountyExtraOptions = { leg: true, statewide: true, strips: true };
export function setCountyExtraOptions(o: CountyExtraOptions): void { opts = { ...opts, ...o }; byState.clear(); }

type Part = { w: number; raw: number; contested: boolean; inc: number; ff: number; envYear: number };

const byState = new Map<string, Map<string, CountyTplRowData[]>>();

function legRows(abbr: string): Map<string, CountyTplRowData[]> {
  const cms = getChamberMargins(abbr);
  const parts = new Map<string, Map<number, Part[]>>();  // fips → year → parts
  for (const chamber of ["house", "senate"] as Chamber[]) {
    for (const [fips, list] of districtRaceRows(abbr, chamber, [], { byCounty: true, offices: ["PRES", "L"] })) {
      const legs = list.filter((r) => r.office === "L");
      if (!legs.length) continue;
      // Legislative TPL's row gives the contested part's seat terms (its incumbencyPts and FF_pts are × c).
      const model = opts.strips ? legDistrictModel(abbr, chamber, list) : null;
      for (const r of legs) {
        if (r.year < TPL_FIRST_YEAR || !(r.year in G.YEAR_WEIGHTS)) continue;
        const total = r.all.dem + r.all.rep + r.all.oth;
        if (total <= 0) continue;
        let c = r.coverage;
        const u = r.uncontestedPres;
        if (c >= 0.995) c = 1;
        if (c < 1 && !u) c = c > 0 ? 1 : 0;
        if (!parts.has(fips)) parts.set(fips, new Map());
        const ps = parts.get(fips)!.get(r.year) ?? [];
        parts.get(fips)!.set(r.year, ps);
        if (c > 0) {
          const mc = voteMargin(r.contested);
          let inc = 0, ff = 0;
          const m = model?.races.find((x) => x.raceType === "L" && x.year === r.year);
          if (m) { inc = (m.incumbencyPts ?? 0) / c; ff = (m.FF_pts ?? 0) / c; }
          ps.push({ w: c * total, raw: mc, contested: true, inc, ff, envYear: r.year });
        }
        if (c < 1 && u) {
          const gap = cms[r.year]?.chambers.find((d) => d.chamber === chamber)?.unopposed?.gap ?? null;
          if (gap) {
            const slope = (gap.b * gap.n) / (gap.n + LEG_NOT_UP_SLOPE_K);
            const P = u.margin, Pc = Math.min(gap.max, Math.max(gap.min, P));
            const est = P + gap.a + slope * (Pc - gap.center);
            ps.push({ w: (1 - c) * total, raw: est, contested: false, inc: 0, ff: 0, envYear: r.year });
          } else {
            ps.push({ w: (1 - c) * total, raw: u.margin, contested: false, inc: 0, ff: 0, envYear: u.year });
          }
        }
      }
    }
  }
  const out = new Map<string, CountyTplRowData[]>();
  const r4 = (x: number) => Math.round(x * 1e4) / 1e4;
  for (const [fips, years] of parts) {
    const rows: CountyTplRowData[] = [];
    for (const [year, ps] of [...years].sort((x, y) => x[0] - y[0])) {
      const W = ps.reduce((a, p) => a + p.w, 0);
      if (W <= 0) continue;
      const cw = ps.filter((p) => p.contested).reduce((a, p) => a + p.w, 0);
      const avg = (f: (p: Part) => number) => ps.reduce((a, p) => a + p.w * f(p), 0) / W;
      const env = new Map<number, number>();
      for (const p of ps) env.set(p.envYear, (env.get(p.envYear) ?? 0) + p.w / W);
      rows.push({ type: "L", year, raw: r4(avg((p) => p.raw)), inc: r4(avg((p) => p.inc)), ff: r4(avg((p) => p.ff)),
        env: [...env].map(([y, sh]) => [y, r4(sh)] as [number, number]), weight: 1, contested: r4(cw / W) });
    }
    if (rows.length) out.set(fips, rows);
  }
  return out;
}

// ── Statewide offices by county ──────────────────────────────────────────────
type CountyVotes = { d: number; r: number; t: number };
let countyStatewide: Map<string, Map<string, CountyVotes>> | null = null;  // raceId → fips → votes
function statewideCounty() {
  if (countyStatewide) return countyStatewide;
  // Literal path (Vercel's file tracing follows join(process.cwd(), ...) only when it is spelled out).
  const text = readFileSync(join(process.cwd(), "data-entry", "statewide", "statewide_county_results.csv"), "utf8");
  const lines = text.split(/\r?\n/).filter(Boolean);
  const h = lines[0].split(",");
  const ix = (k: string) => h.indexOf(k);
  const [iR, iF, iD, iRep, iT] = [ix("race_id"), ix("county_fips"), ix("dem_votes"), ix("rep_votes"), ix("total_votes")];
  const out = new Map<string, Map<string, CountyVotes>>();
  for (const line of lines.slice(1)) {
    const f = line.split(",");
    const m = out.get(f[iR]) ?? new Map<string, CountyVotes>();
    m.set(f[iF].padStart(5, "0"), { d: Number(f[iD]) || 0, r: Number(f[iRep]) || 0, t: Number(f[iT]) || 0 });
    out.set(f[iR], m);
  }
  countyStatewide = out;
  return out;
}

function statewideRowsFor(fips: string, abbr: string): CountyTplRowData[] {
  const byRace = statewideCounty();
  const out: CountyTplRowData[] = [];
  const r4 = (x: number) => Math.round(x * 1e4) / 1e4;
  for (const row of statewideTplRows(abbr)) {
    if (row.year < TPL_FIRST_YEAR || !(row.year in G.YEAR_WEIGHTS)) continue;
    const races = row.races.flatMap((race) => {
      const v = byRace.get(race.raceId)?.get(fips);
      return v && v.t > 0 && v.d > 0 && v.r > 0 ? [{ ...race, margin: r4(((v.r - v.d) / v.t) * 100) }] : [];
    });
    const n = races.length;
    if (!n) continue;
    out.push({
      type: "X", year: row.year,
      raw: r4(races.reduce((a, x) => a + x.margin, 0) / n), inc: r4(races.reduce((a, x) => a + x.incumbencyPts, 0) / n), ff: 0,
      env: [[row.year, 1]], weight: r4(n / (n + G.STATEWIDE_ROW_K)), races: races.map((x) => [x.raceId, x.margin] as [string, number]),
    });
  }
  return out;
}

/** The county's State Legislature and Statewide offices rows, per the options. */
export function countyTplRowsBuilt(fips: string, abbr: string): CountyTplRowData[] {
  const out: CountyTplRowData[] = [];
  if (opts.leg) {
    if (!byState.has(abbr)) byState.set(abbr, legRows(abbr));
    out.push(...(byState.get(abbr)!.get(fips) ?? []));
  }
  if (opts.statewide) out.push(...statewideRowsFor(fips, abbr));
  return out;
}
