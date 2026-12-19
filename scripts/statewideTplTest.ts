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
import { FORECAST_CONSTANTS as F } from "@/data/tplModelData";

const argv = process.argv.slice(2);
const argOf = (flag: string) => { const i = argv.indexOf(flag); return i >= 0 ? argv[i + 1] : undefined; };
const OUT = argOf("--out");
const SPECIALS = argv.includes("--specials");
const FLAT_INC = argv.includes("--flat-incumbency"); // one down-ballot incumbency figure for every year (the first version of this test)
const YEARS = (argOf("--years") ?? "2016,2018,2020,2022,2024,2026").split(",").map(Number);
const ROW_DISCOUNT = process.env.TPL_ROW_DISCOUNT !== "off";
const T: Theta = LIVE;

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
  void maxYear;
  const inc = xInc(year);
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
}

console.log(`\n── Today's model: mean leftover by office and year (n) ──`);
for (const o of OFFICES) console.log(`${LABEL[o].padEnd(12)} ${YEARS.map((y) => { const v = base.filter((l) => l.office === o && l.year === y); return v.length ? `${y} ${mean(v.map((l) => Math.abs(l.lo))).toFixed(2)} (${v.length})` : `${y}   —      `; }).join("  ")}  all ${maeOf(base, o).toFixed(2)}`);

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
