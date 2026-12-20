// Test harness: do the tracked statewide offices (AG, Secretary of State, …) improve the STATE TPL?
//
//   npx tsx --conditions=react-server scripts/statewideTplTest.ts [--out results.json] [--specials]
//
// Nothing here touches the live model. It rebuilds each state's lean "as of year Y−1" with the same
// leak-free window fit the Validation table uses (scripts/tplWindowFit.ts), with the down-ballot
// races added in one of three roles, and scores the lean against the elections of year Y.
//
// The down-ballot datapoint is ONE "Statewide offices" row per state-year, like the State Legislature
// row: every D-versus-R race of the state that year, incumbency removed, races averaged, the row's
// weight growing with the number of races (n / (n + k)). It exists only where a state has such races.
//
// Roles
//   A  sixth office    the row enters the year's blend at its own base weight (wPres / wMid)
//   B  within-year check  the row is the yardstick that decides how much that year's Senate,
//                      governor, House and legislature rows are trusted (in place of the multi-year lean)
//   C  environment only   the races enter the fit of E(year) (and of the lean the outlier checks
//                      use), but not the blend
//
// Score: the conditional test. For each office and year, leftover = result (incumbency and money
// removed) − lean as of Y−1 − the year's environment, the environment being the median so that it
// is supplied exactly. Figure = mean size of the leftover. Targets: President, Senate, Governor,
// the state's House vote (eligible seats, turnout-weighted), the State Legislature row, and the
// down-ballot row itself. Candidate records are left out (they are in forwardBacktest's version),
// so the levels here run slightly above the Validation table's; differences between variants are
// what to read.

import fs from "node:fs";
import path from "node:path";
import { panel, fitWindow, stateTpl, LIVE, TYPES, ANCHOR, incPts, ffPts, typeWFor, mean, median, type Theta, type Fit, type PanelRow } from "./tplWindowFit";
import { IMPUTED_LEG_ROW_WEIGHT } from "@/lib/tplCompute";
import { statesData } from "@/data/statesData";
import { FORECAST_CONSTANTS as F, TPL_GLOBAL_CONSTANTS as GC } from "@/data/tplModelData";
const F_ROW_K = GC.STATEWIDE_ROW_K;

const argv = process.argv.slice(2);
const argOf = (flag: string) => { const i = argv.indexOf(flag); return i >= 0 ? argv[i + 1] : undefined; };
const OUT = argOf("--out");
const SPECIALS = argv.includes("--specials");
const FLAT_INC = argv.includes("--flat-incumbency"); // one down-ballot incumbency figure for every year (the first version of this test)
const YEARS = (argOf("--years") ?? "2016,2018,2020,2022,2024,2026").split(",").map(Number);
const ROW_DISCOUNT = process.env.TPL_ROW_DISCOUNT !== "off";
// The row has been in the live model since 2026-12-19, so the panel now carries it and LIVE its
// weights. This harness builds the row itself, so both are taken out here: "today" below means the
// model WITHOUT the row, and `adopted` is the live model's leans as tplWindowFit computes them,
// kept to check the harness's version of the adopted row against.
const adopted: Record<string, number | null> = (() => { const fit = fitWindow(LIVE, 2026); return Object.fromEntries(statesData.map((s) => [s.abbr, stateTpl(LIVE, fit, s.abbr, 2026)])); })();
const ADOPTED_W = { wPres: LIVE.typeW.X ?? 0, wMid: LIVE.typeWMid?.X ?? 0 };
for (let i = panel.length - 1; i >= 0; i -= 1) if (panel[i].type === "X") panel.splice(i, 1);
const withoutX = (w: Record<string, number>) => Object.fromEntries(Object.entries(w).filter(([k]) => k !== "X"));
const T: Theta = { ...LIVE, typeW: withoutX(LIVE.typeW), typeWMid: LIVE.typeWMid ? withoutX(LIVE.typeWMid) : undefined };

// ── down-ballot races ────────────────────────────────────────────────────────
function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = []; let cur: string[] = [], f = "", q = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i += 1; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ",") { cur.push(f); f = ""; }
    else if (c === "\n") { cur.push(f); rows.push(cur); cur = []; f = ""; }
    else if (c !== "\r") f += c;
  }
  if (f || cur.length) { cur.push(f); rows.push(cur); }
  const h = rows[0];
  return rows.slice(1).filter((r) => r.length > 1).map((r) => Object.fromEntries(h.map((k, i) => [k, r[i]])));
}

interface XRace { abbr: string; year: number; office: string; margin: number; incSign: number; appointed: boolean; special: boolean }
const DATA = path.join(process.cwd(), "data-entry", "statewide");
const csv = parseCsv(fs.readFileSync(path.join(DATA, "statewide_races.csv"), "utf8"));
// The officeholder going into each race, researched (scripts/statewide/build_incumbents.py).
const marks = new Map(parseCsv(fs.readFileSync(path.join(DATA, "statewide_incumbents.csv"), "utf8")).map((r) => [r.race_id, r]));
// --appointed-share x: how much of the incumbency an appointed incumbent carries (the model's Senate/governor rule is 0).
const APPOINTED_SHARE = Number(argOf("--appointed-share") ?? F.APPOINTED_INCUMBENCY_SHARE);
const xRaces: XRace[] = [];
let droppedNotDR = 0, droppedSpecial = 0, unmarked = 0;
for (const r of csv) {
  const d = Number(r.dem_pct), p = Number(r.rep_pct), year = Number(r.year);
  // A D-versus-R contest only: a third party or a second candidate of the same party in a slot is no party margin.
  if (r.dem_party !== "D" || r.rep_party !== "R" || !(d > 0) || !(p > 0)) { droppedNotDR += 1; continue; }
  if (r.special === "1" && !SPECIALS) { droppedSpecial += 1; continue; }
  const m = marks.get(r.race_id);
  if (!m) unmarked += 1;
  const sign = m?.incumbent_slot === "rep" ? 1 : m?.incumbent_slot === "dem" ? -1 : 0;
  xRaces.push({ abbr: r.state, year, office: r.office_slug, margin: p - d, incSign: sign, appointed: m?.how === "appointed", special: r.special === "1" });
}
const xByStateYear = new Map<string, XRace[]>();
for (const r of xRaces) { const k = `${r.abbr}:${r.year}`; if (!xByStateYear.has(k)) xByStateYear.set(k, []); xByStateYear.get(k)!.push(r); }
const xYearsOf: Record<string, number[]> = {};
for (const k of xByStateYear.keys()) { const [a, y] = k.split(":"); (xYearsOf[a] ??= []).push(Number(y)); }

/** The incumbency a race carries, in units of the down-ballot incumbency: ±1 elected, ±APPOINTED_SHARE appointed. */
const incUnits = (r: XRace) => r.incSign * (r.appointed ? APPOINTED_SHARE : 1);
/**
 * Down-ballot incumbency, by election cycle (an even year and the odd year after it): among races of
 * the same state and year, how much better an incumbent's party did (R-positive pts per sign). It
 * has fallen from about 10 points in 2012–14 to about 2 in 2026, so one figure for every year
 * over-strips the recent rows. A cycle's own figure is shrunk toward the figure of all cycles up to
 * it, n / (n + INC_SHRINK_N) on its incumbent races, and uses nothing later than the cycle itself.
 * `which` picks whose: elected incumbents (the figure the row is stripped with) or appointed ones (reported only).
 */
const INC_SHRINK_N = 20;
const cycleOf = (year: number) => year - (year % 2);
function incEstimate(inCycle: (cycle: number) => boolean, which: "elected" | "appointed"): { v: number; n: number } {
  const sign = (r: XRace) => (r.appointed === (which === "appointed") ? r.incSign : 0);
  let num = 0, den = 0, n = 0;
  for (const [k, rs] of xByStateYear) {
    if (!inCycle(cycleOf(Number(k.split(":")[1])))) continue;
    // The other kind of incumbent is left out of the comparison group, not counted as an open seat.
    const use = rs.filter((r) => r.incSign === 0 || sign(r) !== 0);
    if (use.length < 2) continue;
    const mi = mean(use.map(sign)), mm = mean(use.map((r) => r.margin));
    for (const r of use) { num += (sign(r) - mi) * (r.margin - mm); den += (sign(r) - mi) ** 2; if (sign(r)) n += 1; }
  }
  return { v: den > 0 ? num / den : 0, n };
}
const xIncCache = new Map<string, number>();
function xInc(year: number, which: "elected" | "appointed" = "elected"): number {
  const c = cycleOf(year), key = `${c}:${which}`;
  if (xIncCache.has(key)) return xIncCache.get(key)!;
  const own = incEstimate((x) => x === c, which), upTo = incEstimate((x) => x <= c, which);
  const v = FLAT_INC ? incEstimate(() => true, which).v : (own.n * own.v + INC_SHRINK_N * upTo.v) / (own.n + INC_SHRINK_N);
  xIncCache.set(key, v);
  return v;
}
// --inc-mode: how the down-ballot incumbency figure is estimated (test, 2026-12-19). "median" is the adopted one
// (lib/statewideTplRow.ts); "ols" was the first version.
const ADOPTED_INC_MODE = "median";
//   ols       least squares within state-year (a state with incumbents of both parties counts double)
//   median    median over incumbent races of (incumbent's margin − mean of the open seats beside it), per cycle
//   oneparty  ols, on state-years whose incumbents are all of one party
//   state:K   median figure, blended with the state-year's own incumbent-versus-open gap at h / (h + K),
//             h = incumbents × open seats ÷ (incumbents + open seats)
const INC_MODE = argOf("--inc-mode") ?? ADOPTED_INC_MODE;
const pairGaps = (rs: XRace[]): number[] => {
  const open = rs.filter((r) => r.incSign === 0).map((r) => r.margin);
  if (!open.length) return [];
  return rs.filter((r) => r.incSign !== 0 && !r.appointed).map((r) => r.incSign * (r.margin - mean(open)));
};
const medianIncCache = new Map<number, number>();
function medianInc(year: number): number {
  const c = cycleOf(year);
  if (medianIncCache.has(c)) return medianIncCache.get(c)!;
  const own: number[] = [], upTo: number[] = [];
  for (const [k, rs] of xByStateYear) { const cy = cycleOf(Number(k.split(":")[1])); if (cy > c) continue; const g = pairGaps(rs); upTo.push(...g); if (cy === c) own.push(...g); }
  const v = upTo.length ? ((own.length ? own.length * median(own) : 0) + INC_SHRINK_N * median(upTo)) / (own.length + INC_SHRINK_N) : 0;
  medianIncCache.set(c, v);
  return v;
}
const onePartyCache = new Map<number, number>();
function onePartyInc(year: number): number {
  const c = cycleOf(year);
  if (onePartyCache.has(c)) return onePartyCache.get(c)!;
  const est = (inCycle: (x: number) => boolean) => {
    let num = 0, den = 0, n = 0;
    for (const [k, rs] of xByStateYear) {
      if (!inCycle(cycleOf(Number(k.split(":")[1])))) continue;
      const use = rs.filter((r) => !(r.incSign && r.appointed));
      if (use.length < 2 || new Set(use.filter((r) => r.incSign).map((r) => r.incSign)).size > 1) continue;
      const mi = mean(use.map((r) => r.incSign)), mm = mean(use.map((r) => r.margin));
      for (const r of use) { num += (r.incSign - mi) * (r.margin - mm); den += (r.incSign - mi) ** 2; if (r.incSign) n += 1; }
    }
    return { v: den > 0 ? num / den : 0, n };
  };
  const own = est((x) => x === c), upTo = est((x) => x <= c);
  const v = (own.n * own.v + INC_SHRINK_N * upTo.v) / (own.n + INC_SHRINK_N);
  onePartyCache.set(c, v);
  return v;
}
/** The incumbency figure a state-year's races are stripped with. */
//   pooled:K  median figure plus the state's own average distance from it over ALL its years up to maxYear
//             (incumbent's gap − that cycle's figure), shrunk n / (n + K) on the state's n incumbent races
//   ratio:K   median figure × the state's own ratio to it (Σ gaps ÷ Σ cycle figures), shrunk toward 1 the same way
const statePoolCache = new Map<string, { n: number; diff: number; ratio: number }>();
function statePool(abbr: string, maxYear: number): { n: number; diff: number; ratio: number } {
  const key = `${abbr}:${maxYear}`;
  if (statePoolCache.has(key)) return statePoolCache.get(key)!;
  let n = 0, sumGap = 0, sumNat = 0;
  for (const y of xYearsOf[abbr] ?? []) {
    if (y > maxYear) continue;
    for (const g of pairGaps(xByStateYear.get(`${abbr}:${y}`) ?? [])) { n += 1; sumGap += g; sumNat += medianInc(y); }
  }
  const v = { n, diff: n ? (sumGap - sumNat) / n : 0, ratio: sumNat > 0 ? sumGap / sumNat : 1 };
  statePoolCache.set(key, v);
  return v;
}
function incFor(abbr: string, year: number, maxYear = 2026): number {
  if (INC_MODE === "ols") return xInc(year);
  if (INC_MODE === "oneparty") return onePartyInc(year);
  const nat = medianInc(year);
  if (INC_MODE === "median") return nat;
  if (INC_MODE.startsWith("pooled") || INC_MODE.startsWith("ratio")) {
    const K = Number(INC_MODE.split(":")[1] ?? 5), sp = statePool(abbr, maxYear), w = sp.n / (sp.n + K);
    return INC_MODE.startsWith("pooled") ? nat + w * sp.diff : nat * (1 + w * (Math.max(0, sp.ratio) - 1));
  }
  const K = Number(INC_MODE.split(":")[1] ?? 2);
  const rs = xByStateYear.get(`${abbr}:${year}`) ?? [];
  const g = pairGaps(rs);
  if (!g.length) return nat;
  const nOpen = rs.filter((r) => r.incSign === 0).length, h = (g.length * nOpen) / (g.length + nOpen);
  const w = h / (h + K);
  return w * mean(g) + (1 - w) * nat;
}
const flaggedByYear = (y: number) => xRaces.filter((r) => r.year === y && r.incSign).length;

// ── configuration ────────────────────────────────────────────────────────────
interface Cfg {
  // Role A
  wPres: number; wMid: number;      // base weight of the row in presidential / other years (0 = not in the blend)
  k: number;                         // row weight × n / (n + k)
  agg: "mean" | "median";
  gap: "none" | "huber" | "offset"; // a state whose down-ballot runs apart from its lean: leave it, discount it, or subtract the state's own average gap
  gapC: number;                      // huber: band in pts
  offK: number;                      // offset: shrink, years / (years + offK)
  xEnv: "blended" | "own";          // the environment the row is neutralised with: the fitted E, or the down-ballot rows' own year median against the fitted leans
  // Role B
  check: null | { c: number; minN: number; types: string; mode: "replace" | "min" };
  // Role C
  fitW: number;                      // base weight of the races in the fit (0 = not in the fit)
}
const BASE: Cfg = { wPres: 0, wMid: 0, k: 2, agg: "mean", gap: "none", gapC: 15, offK: 2, xEnv: "blended", check: null, fitW: 0 };

// ── fit (role C adds the races to it) ────────────────────────────────────────
const fitCache = new Map<string, Fit>();
function fitFor(cfg: Cfg, maxYear: number): Fit {
  const key = `${cfg.fitW}:${maxYear}`;
  if (fitCache.has(key)) return fitCache.get(key)!;
  let fit: Fit;
  if (cfg.fitW <= 0) fit = fitWindow(T, maxYear);
  else {
    // The races go into the shared panel as type "X" for the length of this call: fitWindow then
    // treats them like any office (weight fitW split among the state-year's races, Huber-checked),
    // with their incumbency fixed at the within-state-year estimate.
    const extra: PanelRow[] = xRaces.filter((r) => r.year <= maxYear).map((r) => ({
      abbr: r.abbr, type: "X", race: `Statewide ${r.office}`, year: r.year, value: r.margin - incUnits(r) * xInc(r.year), imputed: false, eligibility: "eligible", srcYear: null,
      incumbent: "Open", incumbentAppointed: false, ffGapPct: null, turnoutWeight: 1, // incumbency already removed, at its cycle's figure
    }));
    const t: Theta = { ...T, typeW: { ...T.typeW, X: cfg.fitW }, typeWMid: T.typeWMid ? { ...T.typeWMid, X: cfg.fitW } : undefined, inc: { ...T.inc, X: 0 } };
    const at = panel.length;
    panel.push(...extra);
    try { fit = fitWindow(t, maxYear); } finally { panel.splice(at, extra.length); }
  }
  fitCache.set(key, fit);
  return fit;
}

// ── the down-ballot row ──────────────────────────────────────────────────────
/** Incumbency-stripped, averaged margin of a state-year's races, before the environment is removed. */
function xAdj(cfg: Cfg, abbr: string, year: number, maxYear: number): { n: number; adj: number } | null {
  const rs = xByStateYear.get(`${abbr}:${year}`);
  if (!rs) return null;
  const inc = incFor(abbr, year, maxYear);
  const vals = rs.map((r) => r.margin - incUnits(r) * inc);
  return { n: rs.length, adj: cfg.agg === "median" ? median(vals) : mean(vals) };
}
const xEnvCache = new Map<string, number | null>();
function xEnv(cfg: Cfg, fit: Fit, year: number, maxYear: number): number | null {
  if (cfg.xEnv === "blended") return fit.E[year] ?? null;
  const key = `${cfg.agg}:${cfg.fitW}:${year}:${maxYear}`;
  if (xEnvCache.has(key)) return xEnvCache.get(key)!;
  const res: number[] = [];
  for (const s of statesData) { const x = xAdj(cfg, s.abbr, year, maxYear); if (x && fit.lean[s.abbr] != null) res.push(x.adj - fit.lean[s.abbr]); }
  const v = res.length >= 8 ? median(res) : fit.E[year] ?? null; // a thin (odd) year keeps the fitted E
  xEnvCache.set(key, v);
  return v;
}
/** The row as the blend sees it: environment removed, and the state's own average gap too when cfg.gap = "offset". */
function xNeutral(cfg: Cfg, fit: Fit, abbr: string, year: number, maxYear: number): { n: number; nm: number } | null {
  const x = xAdj(cfg, abbr, year, maxYear);
  const env = xEnv(cfg, fit, year, maxYear);
  if (!x || env == null) return null;
  let nm = x.adj - env;
  if (cfg.gap === "offset" && fit.lean[abbr] != null) {
    const gaps: number[] = [];
    for (const y of xYearsOf[abbr] ?? []) {
      if (y > maxYear) continue;
      const xx = xAdj(cfg, abbr, y, maxYear), e = xEnv(cfg, fit, y, maxYear);
      if (xx && e != null) gaps.push(xx.adj - e - fit.lean[abbr]);
    }
    if (gaps.length) nm -= mean(gaps) * (gaps.length / (gaps.length + cfg.offK));
  }
  return { n: x.n, nm };
}

// ── state lean as of maxYear (stateTpl of tplWindowFit.ts plus the three roles) ──
const rowsOf: Record<string, PanelRow[]> = {};
for (const r of panel) (rowsOf[r.abbr] ??= []).push(r);
const huberOf = (resid: number, c: number) => (Math.abs(resid) <= c ? 1 : c / Math.abs(resid));

interface YearDetail { year: number; typeNMs: Record<string, number>; weights: Record<string, number>; wrs: number; coverage: number; n?: number }
function stateTplX(cfg: Cfg, fit: Fit, abbr: string, maxYear: number, detail?: YearDetail[]): number | null {
  const rows = (rowsOf[abbr] ?? []).filter((r) => r.value != null && r.year <= maxYear);
  const beta = fit.beta[abbr] ?? 1;
  const lean = fit.lean[abbr];
  const years = new Set(rows.map((r) => r.year));
  if (cfg.wPres > 0 || cfg.wMid > 0) for (const y of xYearsOf[abbr] ?? []) if (y <= maxYear) years.add(y);
  const yearAggs: { year: number; wrs: number; coverage: number }[] = [];
  for (const year of years) {
    const x = xNeutral(cfg, fit, abbr, year, maxYear);
    const anchor = cfg.check && x && x.n >= cfg.check.minN ? x.nm : null;
    const checked = (type: string) => anchor != null && cfg.check!.types.includes(type);
    const typeNMs: Record<string, number> = {};
    const typeFactor: Record<string, number> = {};
    for (const type of TYPES) {
      let num = 0, den = 0, full = 0;
      for (const r of rows) {
        if (r.year !== year || r.type !== type) continue;
        const envYear = r.imputed ? r.srcYear ?? r.year : r.year;
        const nm = r.imputed
          ? r.value! - beta * (fit.E[envYear] ?? 0) - (fit.d[`P${envYear}`] ?? 0)
          : r.value! + incPts(fit.inc, r.type, r.incumbent, r.incumbentAppointed) + ffPts(T, r.ffGapPct) - beta * (fit.E[year] ?? 0) - (fit.d[`${r.type}${year}`] ?? 0);
        let huber = type === "H" ? 1 : huberOf(lean != null ? nm - lean : 0, T.huberC);
        if (type !== "H" && checked(type) && !r.imputed) {
          const hx = huberOf(nm - anchor!, cfg.check!.c);
          huber = cfg.check!.mode === "replace" ? hx : Math.min(huber, hx);
        }
        const share = type === "H" || type === "L" ? r.turnoutWeight : 1;
        const w = (r.imputed ? (type === "H" ? T.impWHouse : type === "L" ? IMPUTED_LEG_ROW_WEIGHT : T.impW) : 1) * huber * share;
        num += w * nm; den += w; full += share;
      }
      if (den > 0) {
        typeNMs[type] = num / den;
        if (type === "H") {
          let f = lean != null ? huberOf(typeNMs.H - lean, T.huberC) : 1;
          if (checked("H")) { const fx = huberOf(typeNMs.H - anchor!, cfg.check!.c); f = cfg.check!.mode === "replace" ? fx : Math.min(f, fx); }
          typeFactor.H = f;
        } else typeFactor[type] = T.rowDiscount && ROW_DISCOUNT ? Math.min(1, den / full) : 1;
      }
    }
    const tw: Record<string, number> = { ...typeWFor(T, year) };
    const wX = year % 4 === 0 ? cfg.wPres : cfg.wMid;
    if (x && wX > 0) {
      typeNMs.X = x.nm;
      tw.X = wX;
      typeFactor.X = (x.n / (x.n + cfg.k)) * (cfg.gap === "huber" && lean != null ? huberOf(x.nm - lean, cfg.gapC) : 1);
    }
    const present = Object.keys(typeNMs);
    if (present.length === 0) continue;
    const coverage = present.reduce((a, t) => a + (tw[t] ?? 0) * typeFactor[t], 0);
    if (!(coverage > 0)) continue;
    const wrs = present.reduce((a, t) => a + (((tw[t] ?? 0) * typeFactor[t]) / coverage) * typeNMs[t], 0);
    yearAggs.push({ year, wrs, coverage });
    detail?.push({ year, typeNMs, weights: Object.fromEntries(present.map((t) => [t, ((tw[t] ?? 0) * typeFactor[t]) / coverage])), wrs, coverage, n: x?.n });
  }
  if (yearAggs.length === 0) return null;
  const tot = yearAggs.reduce((a, y) => a + T.lambda ** (ANCHOR - y.year) * y.coverage, 0);
  return yearAggs.reduce((a, y) => a + ((T.lambda ** (ANCHOR - y.year) * y.coverage) / tot) * y.wrs, 0);
}

// ── the conditional test ─────────────────────────────────────────────────────
const OFFICES = ["P", "S", "G", "H", "L", "X"] as const;
const LABEL: Record<string, string> = { P: "President", S: "Senate", G: "Governor", H: "House", L: "Legislature", X: "Down-ballot" };
interface Lo { office: string; year: number; abbr: string; lo: number }

function evaluate(cfg: Cfg): Lo[] {
  const out: Lo[] = [];
  for (const Y of YEARS) {
    const fit = fitFor(cfg, Y - 1);
    const pre: { office: string; abbr: string; v: number }[] = [];
    for (const { abbr } of statesData) {
      const lean = stateTplX(cfg, fit, abbr, Y - 1);
      if (lean == null) continue;
      const rows = (rowsOf[abbr] ?? []).filter((r) => r.year === Y && r.value != null);
      const stripped = (r: PanelRow) => r.value! + incPts(fit.inc, r.type, r.incumbent, r.incumbentAppointed) + ffPts(T, r.ffGapPct);
      for (const r of rows) if (!r.imputed && r.eligibility === "eligible" && (r.type === "P" || r.type === "S" || r.type === "G")) pre.push({ office: r.type, abbr, v: stripped(r) - lean });
      for (const type of ["H", "L"]) {
        const tr = rows.filter((r) => r.type === type);
        const ok = tr.filter((r) => !r.imputed && r.eligibility === "eligible");
        const share = (xs: PanelRow[]) => xs.reduce((a, r) => a + r.turnoutWeight, 0);
        if (ok.length && share(ok) >= 0.5 * share(tr)) pre.push({ office: type, abbr, v: ok.reduce((a, r) => a + r.turnoutWeight * stripped(r), 0) / share(ok) - lean });
      }
      const x = xAdj(cfg, abbr, Y, Y - 1);
      if (x) pre.push({ office: "X", abbr, v: x.adj - lean });
    }
    for (const office of OFFICES) {
      const ps = pre.filter((p) => p.office === office);
      if (ps.length < 8) continue;
      const env = median(ps.map((p) => p.v));
      for (const p of ps) out.push({ office, year: Y, abbr: p.abbr, lo: p.v - env });
    }
  }
  return out;
}

const maeOf = (los: Lo[], office: string, years?: Set<number>) => {
  const v = los.filter((l) => l.office === office && (!years || years.has(l.year)));
  return v.length ? mean(v.map((l) => Math.abs(l.lo))) : NaN;
};
const SCORED = ["P", "S", "G", "H", "L"];
const base = evaluate(BASE);
/** 100 = today's model: the average over the scored offices of (mean leftover ÷ today's). Below 100 is better. */
function index(los: Lo[], offices: string[] = SCORED, years?: Set<number>): number {
  return 100 * mean(offices.map((o) => maeOf(los, o, years) / maeOf(base, o, years)));
}
const line = (label: string, los: Lo[]) =>
  `${label.padEnd(46)} ${OFFICES.map((o) => maeOf(los, o).toFixed(2).padStart(6)).join(" ")}   ${index(los).toFixed(2).padStart(7)} ${index(los, ["S", "G", "H", "L"]).toFixed(2).padStart(7)}`;
const HEAD = `${"".padEnd(46)} ${OFFICES.map((o) => LABEL[o].slice(0, 6).padStart(6)).join(" ")}     index  ex-pres`;

// ── run ──────────────────────────────────────────────────────────────────────
const results: Record<string, unknown> = {};
console.log(`down-ballot races used ${xRaces.length} (not D-v-R ${droppedNotDR}, specials left out ${droppedSpecial}) · state-years ${xByStateYear.size} · states ${Object.keys(xYearsOf).length}`);
console.log(`races with a known incumbent by year: ${[2012, 2014, 2016, 2018, 2020, 2022, 2024, 2026].map((y) => `${y} ${flaggedByYear(y)}/${xRaces.filter((r) => r.year === y).length}`).join("  ")}`);
console.log(`down-ballot incumbency used, elected incumbents, by cycle: ${[2012, 2014, 2016, 2018, 2020, 2022, 2024, 2026].map((y) => `${y} ${xInc(y).toFixed(1)}`).join("  ")}  (all years ${incEstimate(() => true, "elected").v.toFixed(2)})`);
console.log(`  appointed incumbents, all years: ${incEstimate(() => true, "appointed").v.toFixed(2)} (${xRaces.filter((r) => r.incSign && r.appointed).length} races; they carry ${APPOINTED_SHARE} of the elected figure in the row)${unmarked ? ` · ${unmarked} races without a mark` : ""}`);

// 0. The harness with every role off must reproduce tplWindowFit's stateTpl exactly.
{
  let worst = 0;
  for (const Y of [...YEARS.map((y) => y - 1), 2026]) { const fit = fitFor(BASE, Y); for (const { abbr } of statesData) { const a = stateTplX(BASE, fit, abbr, Y), b = stateTpl(T, fit, abbr, Y); if (a != null && b != null) worst = Math.max(worst, Math.abs(a - b)); } }
  console.log(`check: roles off vs tplWindowFit stateTpl, largest difference ${worst.toExponential(1)} ${worst < 1e-9 ? "OK" : "MISMATCH"}`);
  if (worst >= 1e-9) process.exit(1);
  // The adopted row (role A at the live weights, outlier-discounted like any statewide row) must be what the live model computes.
  const cfg: Cfg = { ...BASE, ...ADOPTED_W, k: F_ROW_K, gap: "huber", gapC: T.huberC };
  const fit = fitFor(cfg, 2026);
  let off = 0;
  for (const { abbr } of statesData) { const a = stateTplX(cfg, fit, abbr, 2026), b = adopted[abbr]; if (a != null && b != null) off = Math.max(off, Math.abs(a - b)); }
  console.log(`check: adopted row here vs the live model's, largest difference ${off.toExponential(1)} ${off < 1e-9 ? "OK" : "MISMATCH"}`);
  if (off >= 1e-9 && INC_MODE === ADOPTED_INC_MODE) process.exit(1);
  if (INC_MODE !== "ols") console.log(`incumbency mode ${INC_MODE}: by cycle ${[2012, 2014, 2016, 2018, 2020, 2022, 2024, 2026].map((y) => `${y} ${(INC_MODE === "oneparty" ? onePartyInc(y) : medianInc(y)).toFixed(1)}`).join("  ")} · Georgia 2014 stripped at ${incFor("GA", 2014).toFixed(1)}, 2012 at ${incFor("GA", 2012).toFixed(1)}, 2026 at ${incFor("GA", 2026).toFixed(1)}${INC_MODE.includes(":") && !INC_MODE.startsWith("state") ? ` · state pools (n, own − national, ratio): ${["GA", "IA", "IL", "ID", "TX", "OH", "VT", "ND", "AL"].map((a) => { const sp = statePool(a, 2026); return `${a} ${sp.n} ${sp.diff.toFixed(1)} ${sp.ratio.toFixed(2)}`; }).join(" · ")}` : ""}`);
}

// ── --same-year: is the down-ballot row a good reading of the state's vote in ITS OWN year? ──
// The forward test above asks whether next year's elections are predicted better. This one asks the
// measurement question: within one state and year, every office is a noisy reading of the same
// neutral value. (1) How noisy is each office, judged by how far it sits from the others? (2) Hold
// one office out, blend the rest with the model's weights, with and without the down-ballot row:
// which blend lands closer to the office held out?
if (argv.includes("--same-year")) {
  const fit = fitFor(BASE, 2026);
  const ALLY = [...new Set([...panel.map((r) => r.year), ...xRaces.map((r) => r.year)])].filter((y) => y >= 2012 && y <= 2026).sort();
  interface Read { abbr: string; year: number; v: Record<string, number>; n: number }
  const reads: Read[] = [];
  for (const Y of ALLY) {
    const raw: { office: string; abbr: string; v: number; n?: number }[] = [];
    for (const { abbr } of statesData) {
      const lean = fit.lean[abbr];
      if (lean == null) continue;
      const rows = (rowsOf[abbr] ?? []).filter((r) => r.year === Y && r.value != null);
      const stripped = (r: PanelRow) => r.value! + incPts(fit.inc, r.type, r.incumbent, r.incumbentAppointed) + ffPts(T, r.ffGapPct);
      for (const type of ["P", "S", "G"]) {
        const ok = rows.filter((r) => r.type === type && !r.imputed && r.eligibility === "eligible");
        if (ok.length) raw.push({ office: type, abbr, v: mean(ok.map(stripped)) - lean });
      }
      for (const type of ["H", "L"]) {
        const tr = rows.filter((r) => r.type === type);
        const ok = tr.filter((r) => !r.imputed && r.eligibility === "eligible");
        const share = (xs: PanelRow[]) => xs.reduce((a, r) => a + r.turnoutWeight, 0);
        if (ok.length && share(ok) >= 0.5 * share(tr)) raw.push({ office: type, abbr, v: ok.reduce((a, r) => a + r.turnoutWeight * stripped(r), 0) / share(ok) - lean });
      }
      const x = xAdj(BASE, abbr, Y, 2026);
      if (x) raw.push({ office: "X", abbr, v: x.adj - lean, n: x.n });
    }
    const byState = new Map<string, Read>();
    for (const office of OFFICES) {
      const ps = raw.filter((p) => p.office === office);
      if (!ps.length) continue;
      const env = ps.length >= 8 ? median(ps.map((p) => p.v)) : (fit.E[Y] ?? 0) + (fit.d[`${office}${Y}`] ?? 0);
      for (const p of ps) {
        if (!byState.has(p.abbr)) byState.set(p.abbr, { abbr: p.abbr, year: Y, v: {}, n: 0 });
        const rd = byState.get(p.abbr)!;
        rd.v[office] = p.v - env + 0; // the state's lean is left out of v: v = reading − lean, so offices compare directly
        if (office === "X") rd.n = p.n ?? 0;
      }
    }
    reads.push(...byState.values());
  }
  const withX = reads.filter((r) => r.v.X != null);
  console.log(`\n══ Same-year test ══  state-years ${reads.length}, with a down-ballot row ${withX.length}`);

  // 1. Noise of each office. If offices err independently, mean (a − b)² = noise²(a) + noise²(b); solve over all pairs.
  const bucket = (r: Read) => (r.n >= 4 ? "X4" : r.n >= 2 ? "X2" : "X1");
  const KS = ["P", "S", "G", "H", "L", "X1", "X2", "X4"];
  const KL: Record<string, string> = { P: "President", S: "Senate", G: "Governor", H: "House", L: "Legislature", X1: "Down-ballot, 1 race", X2: "Down-ballot, 2–3 races", X4: "Down-ballot, 4+ races" };
  const val = (r: Read, k: string) => (k[0] === "X" ? (r.v.X != null && bucket(r) === k ? r.v.X : undefined) : r.v[k]);
  const solve = (clip: number) => {
    const D: Record<string, { ms: number; n: number }> = {};
    for (let i = 0; i < KS.length; i += 1) for (let j = i + 1; j < KS.length; j += 1) {
      const ds: number[] = [];
      for (const r of reads) { const a = val(r, KS[i]), b = val(r, KS[j]); if (a != null && b != null) ds.push(Math.max(-clip, Math.min(clip, a - b))); }
      if (ds.length >= 12) D[`${KS[i]}|${KS[j]}`] = { ms: mean(ds.map((d) => d * d)), n: ds.length };
    }
    const s: Record<string, number> = Object.fromEntries(KS.map((k) => [k, 10]));
    for (let it = 0; it < 500; it += 1) for (const k of KS) {
      let num = 0, den = 0;
      for (const [key, d] of Object.entries(D)) { const [a, b] = key.split("|"); if (a !== k && b !== k) continue; const o = a === k ? b : a; num += d.n * (d.ms - s[o]); den += d.n; }
      if (den > 0) s[k] = Math.max(0, num / den);
    }
    return { s, D };
  };
  const plain = solve(Infinity), clipped = solve(20);
  console.log(`\n── 1. How noisy each office is as a reading of the state's vote that year (pts, one standard deviation) ──`);
  console.log(`${"".padEnd(26)} all gaps   gaps capped at 20   state-years`);
  for (const k of KS) console.log(`${KL[k].padEnd(26)} ${Math.sqrt(plain.s[k]).toFixed(1).padStart(8)} ${Math.sqrt(clipped.s[k]).toFixed(1).padStart(19)} ${String(reads.filter((r) => val(r, k) != null).length).padStart(13)}`);
  console.log(`\nmean size of the gap between two offices in the same state and year (n):`);
  const KP = ["P", "S", "G", "H", "L", "X"];
  console.log(`${"".padEnd(12)} ${KP.map((k) => LABEL[k].slice(0, 9).padStart(13)).join("")}`);
  for (const a of KP) console.log(`${LABEL[a].padEnd(12)} ${KP.map((b) => { if (a === b) return "—".padStart(13); const ds = reads.filter((r) => r.v[a] != null && r.v[b] != null).map((r) => Math.abs(r.v[a] - r.v[b])); return ds.length ? `${mean(ds).toFixed(1)} (${ds.length})`.padStart(13) : "".padStart(13); }).join("")}`);

  // 2. Hold one office out; blend the others with the model's weights, with and without the down-ballot row.
  const blend = (r: Read, out: string, w: number, k: number, hub: boolean): number | null => {
    const tw = typeWFor(T, r.year);
    let num = 0, den = 0;
    for (const o of ["P", "S", "G", "H", "L"]) {
      if (o === out || r.v[o] == null) continue;
      const wt = (tw[o] ?? 0) * (o === "H" ? 1 : huberOf(r.v[o], T.huberC));
      num += wt * r.v[o]; den += wt;
    }
    if (w > 0 && out !== "X" && r.v.X != null) { const wt = w * (r.n / (r.n + k)) * (hub ? huberOf(r.v.X, T.huberC) : 1); num += wt * r.v.X; den += wt; }
    return den > 0 ? num / den : null;
  };
  const heldOut = (w: number, k: number, hub: boolean, pick: (r: Read) => boolean) => {
    const per: Record<string, number[]> = {}, base0: Record<string, number[]> = {};
    for (const r of withX) {
      if (!pick(r)) continue;
      for (const o of ["P", "S", "G", "H", "L"]) {
        if (r.v[o] == null) continue;
        const a = blend(r, o, 0, k, hub), b = blend(r, o, w, k, hub);
        if (a == null || b == null) continue;
        (base0[o] ??= []).push(Math.abs(r.v[o] - a)); (per[o] ??= []).push(Math.abs(r.v[o] - b));
      }
    }
    return { per, base0 };
  };
  const WS2 = [0.05, 0.1, 0.15, 0.2, 0.3, 0.4, 0.6, 1];
  const sameYear: Record<string, unknown> = {};
  for (const [title, pick] of [["all years", () => true], ["presidential years", (r: Read) => r.year % 4 === 0], ["midterm and odd years", (r: Read) => r.year % 4 !== 0]] as [string, (r: Read) => boolean][]) {
    const b0 = heldOut(0, 2, false, pick).base0;
    const os = ["P", "S", "G", "H", "L"].filter((o) => (b0[o]?.length ?? 0) >= 8);
    console.log(`\n── 2. Office held out, the rest blended: mean gap to the held-out office · ${title} ──`);
    console.log(`${"".padEnd(34)} ${os.map((o) => `${LABEL[o].slice(0, 6)} (${b0[o].length})`.padStart(12)).join("")}       index`);
    console.log(`${"no down-ballot row".padEnd(34)} ${os.map((o) => mean(b0[o]).toFixed(2).padStart(12)).join("")}      100.00`);
    const rowsOut: Record<string, unknown>[] = [];
    for (const hub of [false, true]) for (const w of WS2) {
      const h = heldOut(w, 2, hub, pick);
      const idx = 100 * mean(os.map((o) => mean(h.per[o]) / mean(b0[o])));
      console.log(`${`row at ${w}${hub ? ", outlier-discounted" : ""}`.padEnd(34)} ${os.map((o) => mean(h.per[o]).toFixed(2).padStart(12)).join("")} ${idx.toFixed(2).padStart(11)}`);
      rowsOut.push({ w, hub, idx, ...Object.fromEntries(os.map((o) => [o, mean(h.per[o])])) });
    }
    sameYear[title] = { base: Object.fromEntries(os.map((o) => [o, mean(b0[o])])), rows: rowsOut };
  }
  // The same, by how many races the row has (row at 0.2, all years).
  console.log(`\n── by number of races in the row (row at 0.2): index, 100 = no row ──`);
  for (const [lab, pick] of [["1 race", (r: Read) => r.n === 1], ["2–3 races", (r: Read) => r.n >= 2 && r.n <= 3], ["4+ races", (r: Read) => r.n >= 4]] as [string, (r: Read) => boolean][]) {
    const h = heldOut(0.2, 2, false, pick);
    const os = ["P", "S", "G", "H", "L"].filter((o) => (h.base0[o]?.length ?? 0) >= 8);
    console.log(`${lab.padEnd(12)} ${os.map((o) => `${LABEL[o].slice(0, 4)} ${(100 * mean(h.per[o]) / mean(h.base0[o])).toFixed(1)} (${h.base0[o].length})`).join("  ")}`);
  }
  if (OUT) fs.writeFileSync(OUT, JSON.stringify({ noise: Object.fromEntries(KS.map((k) => [k, { all: Math.sqrt(plain.s[k]), capped: Math.sqrt(clipped.s[k]) }])), sameYear }, null, 2));
  process.exit(0);
}

console.log(`\n── Today's model: mean leftover by office and year (n) ──`);
for (const o of OFFICES) console.log(`${LABEL[o].padEnd(12)} ${YEARS.map((y) => { const v = base.filter((l) => l.office === o && l.year === y); return v.length ? `${y} ${mean(v.map((l) => Math.abs(l.lo))).toFixed(2)} (${v.length})` : `${y}   —      `; }).join("  ")}  all ${maeOf(base, o).toFixed(2)}`);

// --adopted-only: score the adopted weights under the chosen --inc-mode and stop.
if (argv.includes("--adopted-only")) {
  const cfg: Cfg = { ...BASE, ...ADOPTED_W, k: F_ROW_K, gap: "huber", gapC: T.huberC };
  console.log(`${HEAD}\n${line("today (no down-ballot)", base)}\n${line(`adopted weights, incumbency ${INC_MODE}`, evaluate(cfg))}`);
  process.exit(0);
}
interface Run { label: string; cfg: Cfg; los: Lo[]; idx: number }
const run = (label: string, patch: Partial<Cfg>): Run => { const cfg = { ...BASE, ...patch }; const los = evaluate(cfg); return { label, cfg, los, idx: index(los) }; };
const best = (rs: Run[]) => rs.reduce((a, b) => (b.idx < a.idx ? b : a));
const show = (title: string, rs: Run[]) => { console.log(`\n── ${title} ──\n${HEAD}\n${line("today (no down-ballot)", base)}`); for (const r of rs) console.log(line(r.label, r.los)); };

// A1. One weight for every year, default structure.
const WS = [0.01, 0.02, 0.03, 0.05, 0.075, 0.1, 0.15, 0.2, 0.3, 0.4];
const a1 = WS.map((w) => run(`A  w ${w}`, { wPres: w, wMid: w }));
show("Role A · sixth office · same base weight every year (k 2, mean, no gap treatment)", a1);

// A2. Presidential-year and midterm weights apart (the base weights sum to 1.00 in a presidential year, 0.40 otherwise).
const WP = [0, 0.02, 0.05, 0.1, 0.2, 0.4], WM = [0, 0.02, 0.04, 0.06, 0.1, 0.15, 0.2, 0.3, 0.4, 0.6];
const a2: Run[] = [];
for (const wp of WP) for (const wm of WM) if (wp || wm) a2.push(run(`A  pres ${wp} · mid ${wm}`, { wPres: wp, wMid: wm }));
const grid = (title: string, rs: Run[], offices: string[]) => {
  console.log(`\n── ${title} ──`);
  console.log(`pres\\mid ${WM.map((w) => String(w).padStart(7)).join("")}`);
  for (const wp of WP) console.log(`${String(wp).padEnd(8)} ${WM.map((wm) => (wp || wm ? index(rs.find((r) => r.cfg.wPres === wp && r.cfg.wMid === wm)!.los, offices).toFixed(2) : "100.00").padStart(7)).join("")}`);
};
grid("Role A · index by presidential-year weight (rows) and midterm weight (columns)", a2, SCORED);
grid("Role A · the same without President in the index", a2, ["S", "G", "H", "L"]);
grid("Role A · President alone", a2, ["P"]);
const bestA2 = best(a2);
console.log(`best: ${bestA2.label}  index ${bestA2.idx.toFixed(2)}`);
const wBest = { wPres: bestA2.cfg.wPres, wMid: bestA2.cfg.wMid };

// A3. Structure at the best weights: count rule, mean or median, the row's environment, the gap states.
const a3: Run[] = [];
for (const k of [0, 1, 2, 4, 8]) a3.push(run(`A  k ${k}`, { ...wBest, k }));
a3.push(run("A  median", { ...wBest, agg: "median" }));
a3.push(run("A  own environment", { ...wBest, xEnv: "own" }));
for (const c of [15, 10, 7, 5]) a3.push(run(`A  gap: discount beyond ${c} pts`, { ...wBest, gap: "huber", gapC: c }));
for (const offK of [0, 1, 2, 4]) a3.push(run(`A  gap: state offset (shrink ${offK})`, { ...wBest, gap: "offset", offK }));
for (const offK of [1, 2]) a3.push(run(`A  own environment + state offset (${offK})`, { ...wBest, xEnv: "own", gap: "offset", offK }));
show(`Role A · structure at ${bestA2.label.slice(3)}`, a3);
const bestA3 = best([bestA2, ...a3]);
// Re-sweep the weights under the best structure, in case the optimum moved.
const structure: Partial<Cfg> = { k: bestA3.cfg.k, agg: bestA3.cfg.agg, xEnv: bestA3.cfg.xEnv, gap: bestA3.cfg.gap, gapC: bestA3.cfg.gapC, offK: bestA3.cfg.offK };
const a4: Run[] = [];
for (const wp of WP) for (const wm of WM) if (wp || wm) a4.push(run(`A* pres ${wp} · mid ${wm}`, { ...structure, wPres: wp, wMid: wm }));
grid(`Role A · weights again under the best structure (${bestA3.label.trim()})`, a4, SCORED);
const bestA = best([bestA3, ...a4]);
console.log(`best role A: ${bestA.label}  index ${bestA.idx.toFixed(2)}`);

// B. Within-year check.
const b: Run[] = [];
for (const types of ["SGHL", "SG", "H", "PSGHL"]) for (const c of [4, 6, 8, 10, 15]) b.push(run(`B  check ${types.padEnd(5)} band ${String(c).padStart(2)} · n≥3 · replace`, { check: { c, minN: 3, types, mode: "replace" } }));
const bestB0 = best(b);
for (const minN of [1, 2, 5]) b.push(run(`B  check ${bestB0.cfg.check!.types} band ${bestB0.cfg.check!.c} · n≥${minN} · replace`, { check: { ...bestB0.cfg.check!, minN } }));
b.push(run(`B  check ${bestB0.cfg.check!.types} band ${bestB0.cfg.check!.c} · n≥3 · stricter of the two`, { check: { ...bestB0.cfg.check!, mode: "min" } }));
show("Role B · within-year check (the row is the yardstick for that year's other rows; it is not in the blend)", b);
const bestB = best(b);

// C. Environment only.
const c: Run[] = [0.02, 0.05, 0.1, 0.2, 0.4].map((w) => run(`C  in the fit at ${w}`, { fitW: w }));
show("Role C · races enter the fit of the yearly environment only", c);
const bestC = best(c);

// Combinations.
const combos: Run[] = [
  run("A + B", { ...bestA.cfg, check: bestB.cfg.check }),
  run("A + C", { ...bestA.cfg, fitW: bestC.cfg.fitW }),
  run("B + C", { check: bestB.cfg.check, fitW: bestC.cfg.fitW }),
  run("A + B + C", { ...bestA.cfg, check: bestB.cfg.check, fitW: bestC.cfg.fitW }),
];
show(`Combinations of each role's best (A: ${bestA.label.trim()} · B: ${bestB.label.trim()} · C: ${bestC.label.trim()})`, [bestA, bestB, bestC, ...combos]);
const overall = best([bestA, bestB, bestC, ...combos]);

// ── is the gain real? ────────────────────────────────────────────────────────
// (1) Leave one year out: choose the role-A weights on the other years, score the year held out.
console.log(`\n── Leave-one-year-out · role A weights chosen without the year scored ──`);
{
  const pool = [...a4, bestA];
  let acc = 0;
  for (const Y of YEARS) {
    const others = new Set(YEARS.filter((y) => y !== Y)), only = new Set([Y]);
    const pick = pool.reduce((a, r) => (index(r.los, SCORED.filter((o) => !Number.isNaN(maeOf(base, o, others))), others) < index(a.los, SCORED.filter((o) => !Number.isNaN(maeOf(base, o, others))), others) ? r : a));
    const offs = SCORED.filter((o) => !Number.isNaN(maeOf(base, o, only)));
    const idx = index(pick.los, offs, only);
    acc += idx;
    console.log(`${Y}: picked pres ${pick.cfg.wPres} · mid ${pick.cfg.wMid}  → index in ${Y} ${idx.toFixed(2)}   (${offs.map((o) => `${o} ${maeOf(base, o, only).toFixed(2)}→${maeOf(pick.los, o, only).toFixed(2)}`).join("  ")})`);
  }
  console.log(`mean held-out index ${(acc / YEARS.length).toFixed(2)}  (100 = today)`);
}
// (2) Resample states: how often does the variant beat today's model?
function bootstrap(r: Run, B = 2000): { lo: number; hi: number; better: number } {
  const abbrs = statesData.map((s) => s.abbr);
  const byA = (los: Lo[]) => { const m: Record<string, Lo[]> = {}; for (const l of los) (m[l.abbr] ??= []).push(l); return m; };
  const A = byA(r.los), Bm = byA(base);
  let seed = 12345; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const out: number[] = [];
  for (let i = 0; i < B; i += 1) {
    const sA: Record<string, { s: number; n: number }> = {}, sB: Record<string, { s: number; n: number }> = {};
    for (let j = 0; j < abbrs.length; j += 1) {
      const a = abbrs[Math.floor(rnd() * abbrs.length)];
      for (const l of A[a] ?? []) { const x = (sA[l.office] ??= { s: 0, n: 0 }); x.s += Math.abs(l.lo); x.n += 1; }
      for (const l of Bm[a] ?? []) { const x = (sB[l.office] ??= { s: 0, n: 0 }); x.s += Math.abs(l.lo); x.n += 1; }
    }
    out.push(100 * mean(SCORED.filter((o) => sA[o] && sB[o]).map((o) => (sA[o].s / sA[o].n) / (sB[o].s / sB[o].n))));
  }
  out.sort((x, y) => x - y);
  return { lo: out[Math.floor(0.05 * B)], hi: out[Math.floor(0.95 * B)], better: out.filter((v) => v < 100).length / B };
}
console.log(`\n── Resampling states (2,000 draws): index, 5th to 95th percentile, and how often below 100 ──`);
for (const r of [bestA, bestB, bestC, ...combos]) { const bs = bootstrap(r); console.log(`${r.label.trim().padEnd(40)} ${r.idx.toFixed(2)}   ${bs.lo.toFixed(2)} to ${bs.hi.toFixed(2)}   better in ${(bs.better * 100).toFixed(0)}%`); }

// ── what it would do to the leans ────────────────────────────────────────────
const f = (x: number) => (x >= 0 ? "R+" : "D+") + Math.abs(x).toFixed(1);
function leans(cfg: Cfg): Record<string, number> { const fit = fitFor(cfg, 2026); return Object.fromEntries(statesData.map((s) => [s.abbr, stateTplX(cfg, fit, s.abbr, 2026)!])); }
const leanBase = leans(BASE);
for (const r of [bestA, overall].filter((x, i, a) => a.indexOf(x) === i)) {
  const L = leans(r.cfg);
  const moves = statesData.map((s) => ({ abbr: s.abbr, was: leanBase[s.abbr], now: L[s.abbr], d: L[s.abbr] - leanBase[s.abbr], has: !!xYearsOf[s.abbr] }));
  const withX = moves.filter((m) => m.has);
  console.log(`\n── State leans through 2026 under "${r.label.trim()}" (positive move = toward R) ──`);
  console.log(`states with down-ballot races ${withX.length}: median move ${median(withX.map((m) => m.d)).toFixed(2)}, median size ${median(withX.map((m) => Math.abs(m.d))).toFixed(2)}, over 1 pt ${withX.filter((m) => Math.abs(m.d) > 1).length}, over 2 pts ${withX.filter((m) => Math.abs(m.d) > 2).length}; other states' largest move ${Math.max(...moves.filter((m) => !m.has).map((m) => Math.abs(m.d))).toFixed(2)}`);
  console.log([...withX].sort((a, b2) => a.d - b2.d).map((m) => `${m.abbr} ${m.d >= 0 ? "+" : ""}${m.d.toFixed(2)}`).join("  "));
  results[`leans:${r.label.trim()}`] = moves;
}

// The year estimate in a few states with many races: each office's neutral margin, the down-ballot row, the year's blend before and after.
console.log(`\n── 2026 in detail: each office's margin (incumbency and money removed, environment left in), its share of the year, and the year's blend today → with role A ──`);
{
  const fit0 = fitFor(BASE, 2026), fitA = fitFor(bestA.cfg, 2026);
  for (const abbr of ["GA", "TX", "OH", "NC", "IA", "WV", "VT", "AZ", "MN", "WI"]) {
    const d0: YearDetail[] = [], dA: YearDetail[] = [];
    stateTplX(BASE, fit0, abbr, 2026, d0); stateTplX(bestA.cfg, fitA, abbr, 2026, dA);
    const y0 = d0.find((y) => y.year === 2026), yA = dA.find((y) => y.year === 2026);
    if (!y0 || !yA) continue;
    const e = fit0.E[2026]; // shown with the environment left in, as the state pages show a year
    const eX = xEnv(bestA.cfg, fitA, 2026, 2026) ?? e; // the down-ballot row's own environment when the variant gives it one
    console.log(`${abbr}  ${Object.entries(yA.typeNMs).map(([t, v]) => `${t} ${f(v + (t === "X" ? eX : e))} (${(yA.weights[t] * 100).toFixed(0)}%)`).join("  ")}${yA.n ? `  [${yA.n} races]` : ""}   year ${f(y0.wrs + e)} → ${f(yA.wrs + e)}`);
  }
}

if (OUT) {
  const pack = (r: Run) => ({ label: r.label.trim(), cfg: r.cfg, index: r.idx, mae: Object.fromEntries(OFFICES.map((o) => [o, maeOf(r.los, o)])) });
  fs.writeFileSync(OUT, JSON.stringify({ base: Object.fromEntries(OFFICES.map((o) => [o, maeOf(base, o)])), a1: a1.map(pack), a2: a2.map(pack), a3: a3.map(pack), a4: a4.map(pack), b: b.map(pack), c: c.map(pack), combos: combos.map(pack), bestA: pack(bestA), bestB: pack(bestB), bestC: pack(bestC), overall: pack(overall), ...results }, null, 1));
  console.log(`\nwrote ${OUT}`);
}
