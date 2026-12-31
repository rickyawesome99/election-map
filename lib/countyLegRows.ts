import "server-only";
/**
 * County TPL's State Legislature and Statewide offices rows, built from the precinct returns and the statewide
 * county results. ADOPTED 2026-12-20 (user: parity with State TPL). Run at build time only, by
 * scripts/buildCountyTplRows.ts → data/generated/county-tpl-rows.json, which lib/countyTplRows.ts serves to
 * calculateCountyModel; this module reads precinct files and must not be imported by a page or route.
 *
 * STATE LEGISLATURE (type L), ONE row per county-year, both chambers pooled as State TPL's row pools them
 * (lib/chamberMargins.ts legislatureRowPool). Since 2026-12-31 (user) the votes are the standard's county rows of each
 * regular legislative race in its deciding round (standardLegCounties); the precinct returns give only the unopposed
 * part's own presidential margin and the contested seats' terms:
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
 * Standard county rows (2026-12-31): forward 3.745 / 4.579 → 3.743 / 4.582, same-year 3.535 / 3.939 → 3.529 / 3.933.
 */
import type { Chamber } from "../data/stateLegDistricts";
import { TPL_GLOBAL_CONSTANTS as G, TPL_FIRST_YEAR } from "../data/tplModelData";
import { LEG_NOT_UP_SLOPE_K } from "./tplCompute";
import type { CountyTplRowData } from "./countyTplRows";
import { getChamberMargins } from "./chamberMargins";
import { legDistrictModel } from "./stateLegTpl";
import { districtRaceRows, voteMargin, type DistrictRaceRow } from "./stateLegDistrictRows";
import { bothSidesFilled } from "./houseRaceSides";
import { countyColumns } from "./standard/countyTables";
import { standardRaces, standardTotals, STANDARD_YEARS } from "./standard/tables";
import { countyPresidentialResults } from "./standard/countyRecords";
import { statewideTplRows } from "./statewideTplRow";
import { statewideCountyFileRows } from "./standard/countyFiles";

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

type V3 = { dem: number; rep: number; oth: number };
type StdCounty = { all: V3; contested: V3 };
let stdLeg: Map<string, Map<string, StdCounty>> | null = null;  // "ST|year|chamber" → fips → votes
/**
 * The standard's county rows of each regular legislative race (and a special held on the general's date), in the
 * race's deciding round, summed by county, chamber and year: all votes, and the votes of the races that were a
 * Democrat against a Republican. Contested as the precinct path counts it: both sides drew more than a
 * write-in-scale share of the race (bothSidesFilled), no nominee on both lines; a multi-member race whose parties ran
 * unequal slates counts each party's average nominee (D and R re-split by d/nD : r/nR, keeping their sum). Seats
 * elected by position are separate races in the standard, so each position is contested or not on its own.
 */
function standardLegCounties(): Map<string, Map<string, StdCounty>> {
  if (stdLeg) return stdLeg;
  stdLeg = new Map();
  for (const year of STANDARD_YEARS) {
    if (year < TPL_FIRST_YEAR || !(year in G.YEAR_WEIGHTS)) continue;
    const c = countyColumns(year);
    if (!c) continue;
    const races = standardRaces(year).filter((r) => r.office === "state_house" || r.office === "state_senate");
    const generalDate = new Map<string, string>();
    for (const r of races) if (r.type === "regular") generalDate.set(r.state, r.date);
    const seatsUp = new Set(races.filter((r) => r.type === "regular").map((r) => `${r.state}|${r.office}|${r.district}|${r.post}`));
    const take = new Map<string, { st: string; chamber: Chamber; round: string; seats: number }>();
    for (const r of races) {
      const sameDay = r.type === "special" && r.date === generalDate.get(r.state) && !seatsUp.has(`${r.state}|${r.office}|${r.district}|${r.post}`);
      if (r.type !== "regular" && !sameDay) continue;
      take.set(r.race_id, { st: r.state, chamber: r.office === "state_house" ? "house" : "senate", round: r.deciding_round, seats: Number(r.seats) || 1 });
    }
    // the race's own lines: its sides' totals, nominees per side, fusion
    const info = new Map<string, { contested: boolean; slate?: [number, number] }>();
    const lines = new Map<string, { d: number; r: number; t: number; nD: number; nR: number; dIds: Set<string>; rIds: Set<string> }>();
    for (const t of standardTotals(year)) {
      const race = take.get(t.race_id);
      if (!race || t.round !== race.round) continue;
      const v = Number(t.votes) || 0;
      const l = lines.get(t.race_id) ?? { d: 0, r: 0, t: 0, nD: 0, nR: 0, dIds: new Set<string>(), rIds: new Set<string>() };
      l.t += v;
      if (t.slot === "D" && v > 0) { l.d += v; l.nD++; if (t.candidate_id) l.dIds.add(t.candidate_id); }
      if (t.slot === "R" && v > 0) { l.r += v; l.nR++; if (t.candidate_id) l.rIds.add(t.candidate_id); }
      lines.set(t.race_id, l);
    }
    for (const [id, l] of lines) {
      const fusion = [...l.dIds].some((x) => l.rIds.has(x));
      const contested = bothSidesFilled(l.d, l.r, l.t) && !fusion;
      const seats = take.get(id)!.seats;
      info.set(id, { contested, ...(contested && seats > 1 && l.nD !== l.nR ? { slate: [l.nD, l.nR] as [number, number] } : {}) });
    }
    // county rows → race × county sides
    const byRace = new Map<string, Map<string, V3>>();
    for (let i = 0; i < c.rows; i++) {
      const race = take.get(c.race_id[i]);
      if (!race || c.round[i] !== race.round) continue;
      const places = byRace.get(c.race_id[i]) ?? new Map<string, V3>();
      byRace.set(c.race_id[i], places);
      const v = places.get(c.place_id[i]) ?? { dem: 0, rep: 0, oth: 0 };
      places.set(c.place_id[i], v);
      v[c.slot[i] === "D" ? "dem" : c.slot[i] === "R" ? "rep" : "oth"] += c.votes[i];
    }
    for (const [id, places] of byRace) {
      const race = take.get(id)!;
      const inf = info.get(id) ?? { contested: false };
      const key = `${race.st}|${year}|${race.chamber}`;
      const counties = stdLeg.get(key) ?? new Map<string, StdCounty>();
      stdLeg.set(key, counties);
      for (const [fips, v0] of places) {
        const v = { ...v0 };
        if (inf.slate && v.dem + v.rep > 0) {
          const dBar = v.dem / inf.slate[0], rBar = v.rep / inf.slate[1];
          const d = ((v.dem + v.rep) * dBar) / (dBar + rBar);
          v.rep = v.dem + v.rep - d; v.dem = d;
        }
        const s = counties.get(fips) ?? { all: { dem: 0, rep: 0, oth: 0 }, contested: { dem: 0, rep: 0, oth: 0 } };
        counties.set(fips, s);
        s.all.dem += v.dem; s.all.rep += v.rep; s.all.oth += v.oth;
        if (inf.contested) { s.contested.dem += v.dem; s.contested.rep += v.rep; s.contested.oth += v.oth; }
      }
    }
  }
  return stdLeg;
}

/** The county's presidential margin (R − D, points of all votes) in the presidential year nearest `year`. */
function countyPresMargin(fips: string, year: number): { year: number; margin: number } | null {
  const ys = countyPresidentialResults()[fips]?.years ?? {};
  const pres = Object.keys(ys).map(Number).filter((y) => ys[y].totalVotes > 0)
    .sort((a, b) => Math.abs(a - year) - Math.abs(b - year) || b - a);
  return pres.length ? { year: pres[0], margin: ys[pres[0]].margin } : null;
}

/**
 * The county's legislative votes per year and chamber come from the standard's county rows (user, 2026-12-31: County
 * TPL's legislature row uses the standard's legislative results by county). The precinct returns still give what
 * county rows cannot: the unopposed part's own presidential margin (the precincts of the county in unopposed seats)
 * and the contested seats' incumbency and money terms. Where the precincts do not reach a county-year the unopposed
 * part takes the county's presidential margin and the contested part no seat terms. A chamber-year the standard has
 * no county rows for (none from 2012 to 2025) keeps the precinct sums.
 */
function legRows(abbr: string): Map<string, CountyTplRowData[]> {
  const cms = getChamberMargins(abbr);
  const std = standardLegCounties();
  const parts = new Map<string, Map<number, Part[]>>();  // fips → year → parts
  const push = (fips: string, year: number, p: Part) => {
    if (!parts.has(fips)) parts.set(fips, new Map());
    const ps = parts.get(fips)!.get(year) ?? [];
    parts.get(fips)!.set(year, ps);
    ps.push(p);
  };
  /** The unopposed part, estimated from its presidential margin P as State TPL estimates an unopposed seat. */
  const unopposed = (fips: string, year: number, chamber: Chamber, w: number, u: { year: number; margin: number }) => {
    const gap = cms[year]?.chambers.find((d) => d.chamber === chamber)?.unopposed?.gap ?? null;
    if (gap) {
      const slope = (gap.b * gap.n) / (gap.n + LEG_NOT_UP_SLOPE_K);
      const P = u.margin, Pc = Math.min(gap.max, Math.max(gap.min, P));
      push(fips, year, { w, raw: P + gap.a + slope * (Pc - gap.center), contested: false, inc: 0, ff: 0, envYear: year });
    } else push(fips, year, { w, raw: u.margin, contested: false, inc: 0, ff: 0, envYear: u.year });
  };
  for (const chamber of ["house", "senate"] as Chamber[]) {
    // fips → year → what the precincts give
    const fromPrecincts = new Map<string, Map<number, { all: V3; contested: V3; c: number; u: DistrictRaceRow["uncontestedPres"]; inc: number; ff: number }>>();
    for (const [fips, list] of districtRaceRows(abbr, chamber, [], { byCounty: true, offices: ["PRES", "L"] })) {
      const legs = list.filter((r) => r.office === "L");
      if (!legs.length) continue;
      // Legislative TPL's row gives the contested part's seat terms (its incumbencyPts and FF_pts are × c).
      const model = opts.strips ? legDistrictModel(abbr, chamber, list) : null;
      const m = new Map<number, { all: V3; contested: V3; c: number; u: DistrictRaceRow["uncontestedPres"]; inc: number; ff: number }>();
      for (const r of legs) {
        if (r.year < TPL_FIRST_YEAR || !(r.year in G.YEAR_WEIGHTS)) continue;
        const c = r.coverage;
        let inc = 0, ff = 0;
        const x = model?.races.find((y) => y.raceType === "L" && y.year === r.year);
        if (x && c > 0) { inc = (x.incumbencyPts ?? 0) / c; ff = (x.FF_pts ?? 0) / c; }
        m.set(r.year, { all: r.all, contested: r.contested, c, u: r.uncontestedPres, inc, ff });
      }
      fromPrecincts.set(fips, m);
    }
    const years = new Set<number>();
    for (const k of std.keys()) { const [st, y, ch] = k.split("|"); if (st === abbr && ch === chamber) years.add(Number(y)); }
    // Standard county rows
    for (const year of years) {
      for (const [fips, s] of std.get(`${abbr}|${year}|${chamber}`)!) {
        const total = s.all.dem + s.all.rep + s.all.oth;
        if (total <= 0) continue;
        const cTotal = s.contested.dem + s.contested.rep + s.contested.oth;
        let c = cTotal / total;
        if (c >= 0.995) c = 1;
        const pr = fromPrecincts.get(fips)?.get(year);
        const u = c < 1 ? (pr?.u ?? countyPresMargin(fips, year)) : null;
        if (c < 1 && !u) c = c > 0 ? 1 : 0;
        if (c > 0) push(fips, year, { w: c * total, raw: voteMargin(s.contested), contested: true, inc: pr?.inc ?? 0, ff: pr?.ff ?? 0, envYear: year });
        if (c < 1 && u) unopposed(fips, year, chamber, (1 - c) * total, u);
      }
    }
    // Precinct sums for a chamber-year the standard has no county rows for
    for (const [fips, m] of fromPrecincts) {
      for (const [year, r] of m) {
        if (years.has(year)) continue;
        const total = r.all.dem + r.all.rep + r.all.oth;
        if (total <= 0) continue;
        let c = r.c;
        if (c >= 0.995) c = 1;
        if (c < 1 && !r.u) c = c > 0 ? 1 : 0;
        if (c > 0) push(fips, year, { w: c * total, raw: voteMargin(r.contested), contested: true, inc: r.inc, ff: r.ff, envYear: year });
        if (c < 1 && r.u) unopposed(fips, year, chamber, (1 - c) * total, r.u);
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
  // Read from data/standard/county/ (lib/standard/countyFiles.ts).
  const out = new Map<string, Map<string, CountyVotes>>();
  for (const f of statewideCountyFileRows()) {
    const m = out.get(f.race_id) ?? new Map<string, CountyVotes>();
    m.set(f.county_fips.padStart(5, "0"), { d: Number(f.dem_votes) || 0, r: Number(f.rep_votes) || 0, t: Number(f.total_votes) || 0 });
    out.set(f.race_id, m);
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
