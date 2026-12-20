// TPL backtest harness — Phase 1 of the TPL rebuild.
//
// Run:  npx tsx scripts/tplBacktest.ts            (holdout + ablation vs baselines)
//       npx tsx scripts/tplBacktest.ts --matrix   (cross-office predictiveness matrix)
//       (--emit is retired: the published Validation table is scripts/forwardBacktest.ts --conditional --emit)
//
// Protocol: hold out the most recent cycle (2024), build each predictor from
// information through 2022, predict the held-out results after removing a uniform
// national shift (the median residual), and report MAE + Pearson r per target.
//
// Acceptance test: the default mode must reproduce the reference numbers below,
// re-baselined after each intentional model change. History:
//   2026-09 review (pre-rebuild, scraped):  P 3.01/3.14/3.31/1.93 · S 5.04/4.90/4.74/4.95 · H 3.96/2.91/2.60/2.85
//   Phase 2 (eligibility gate + imputation): P 2.93/3.13/3.34/1.93 · S 4.97/4.83/4.75/4.95 · H 3.45/2.56/2.62/2.83
//     — improved every full-pipeline cell; House target definition changed
//       (imputed districts now enter at presidential lean, not the old blend).
//   Phase 3 (fitted E/β*, additive IF, 2016+odd years, coverage-scaled weights,
//   Huber race weights in aggregation): P 3.21/3.54/3.69/1.93 · S 4.96/5.09/5.11/4.95 ·
//   H 3.07/2.85/2.91/2.83 — NM beats its own ablations on P and S; Senate NM now ties
//   pres-only. Two Phase 4 knobs identified: decay λ (the 2016–17 window extension cost
//   ~0.3 on Senate before Huber) and HUBER_C (static-lean anchoring also dampens genuine
//   realignment — raising C trades robustness for responsiveness on the P target).
//   Phase 4 (calibration via scripts/tplCalibrate.ts: λ 0.87 → 0.75, type weights →
//   P.60/S.10/H.20/L.07/G.03; all other knobs kept — see tplModelData comments):
//       P 3.02/3.31/3.42/1.93 · S 4.81/4.98/5.00/4.95 · H 3.04/2.76/2.83/2.83
//     — Senate NM now beats presidential-only outright (4.81 vs 4.95).
//   Phase 5 (FEC fundraising strip, k=0.02 cap=2 calibrated on the clean P target):
//       P 2.90/3.30/3.42/1.93 · S 4.82/5.01/5.03/4.95 · H 3.21/2.75/2.82/2.83
//     — P improves 3.02 → 2.90; H's rise is the target-bias cost (raw H targets
//       contain the fundraising effect being stripped), halved from k=0.06's 3.50.
//   Post-Phase-6 fit fixes (LA jungle-fragmentation eligibility + type-weighted fit
//   rows, so a state-year's House rows share the H weight instead of outvoting its
//   presidential row): P 2.49/2.96/3.18/1.93 · S 4.88/4.99/5.01/4.95 · H 2.93/2.50/2.69/2.81
//     — the largest single improvement of the rebuild; fit leans now agree with TPLs.
//   Fitted S/G incumbency (2026-09-08; S 2.6 / G 4.0 estimated inside getTplFit, H fixed 3,
//   replacing the hand-set S2/G7): P 2.49/2.96/3.18/1.93 · S 4.88/4.99/5.01/4.95 ·
//   H 2.94/2.50/2.69/2.81 — no measurable change (S/G carry little TPL weight); the
//   effect lives in WAR expected margins (DeSantis 2022 R+19.1 → R+16.3).
//   House-year Huber (2026-09-21; House rows turnout-weighted with no row-level Huber, one
//   Huber factor on each House year's type weight — see methodologyChangelog):
//       P 2.40/2.58/2.71/1.93 · S 4.94/4.88/4.86/4.95 · H 3.08/2.40/2.55/2.79
//     — the ablation columns moved most: they inherited the old NM-based row weights on
//       House rows and now carry turnout weights; H is scored against an equal-weighted target.
//   Imputed House rows at full turnout share (2026-09-22; IMPUTED_HOUSE_ROW_WEIGHT 1, statewide
//   imputed rows stay 0.5): P 2.46/2.60/2.78/1.93 · S 5.02/4.97/5.01/4.95 · H 3.06/2.36/2.54/2.79
//   Corrected State Legislature rows (2026-10-10; the chamber aggregate replaced by a contested
//   pool and an unopposed pool imputed district by district from the presidential vote on the
//   lines of the time, both turnout-weighted; IMPUTED_LEG_ROW_WEIGHT 1 — 0.5 scored P 2.25 /
//   S 4.89 / H 3.52, no better): P 2.24/2.22/2.53/1.93 · S 4.90/4.73/4.71/4.95 · H 3.41/2.58/2.73/2.79
//     — President and Senate improve, the House average worsens; TPL_RAW_LEG=1 reproduces the old rows.
//   Whole-chamber State Legislature rows (2026-10-19; a staggered chamber's not-up seats estimated
//   as presidential margin + the contested seats' lean-dependent gap, LEG_NOT_UP_MODE "slope" k 10,
//   and districts absent from MEDSL/Louisiana results imputed as unopposed): P 2.24/2.21/2.53/1.93
//   · S 4.91/4.75/4.74/4.95 · H 3.42/2.60/2.73/2.79 — flat within noise (L is 0.07 of a year);
//   the estimator itself is tested in scripts/stateLegNotUpBacktest.ts.
//   HUBER_C 7 → 15 (2026-11-20, user decision; see methodologyChangelog): P 2.19/2.18/2.48/1.93
//   · S 4.99/4.84/4.84/4.95 · H 3.38/2.52/2.62/2.79 — President and House slightly better, Senate
//   slightly worse, all inside 0.11.
// The 0.10 tolerance catches any real formula change, which moves these by far more.

import fs from "node:fs";
import path from "node:path";
import { calculateStateModel, getTplFit, houseYearFactor, raceTypeWeightsFor, leanAsOf, type ComputedRace } from "@/lib/tplCompute";
import { TPL_GLOBAL_CONSTANTS as G } from "@/data/tplModelData";
import { statesData } from "@/data/statesData";

type Maybe = number | null;

const TYPES = ["P", "G", "S", "H", "L"] as const;
// The offices aggregateYears blends: the five above plus the state model's Statewide offices row (2026-12-19).
const AGG_TYPES = [...TYPES, "X"] as const;

// ── small stats helpers ──────────────────────────────────────────────────────

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
const clip = (v: number, c: number) => Math.max(-c, Math.min(c, v));

interface EvalResult { n: number; shift: number; mae: number; r: number; }

// Score predictor vs target across states: remove the median residual (a uniform
// national shift the lean is not expected to know), then MAE around it.
function evaluate(pred: Maybe[], tgt: Maybe[]): EvalResult | null {
  const pairs: [number, number][] = [];
  pred.forEach((p, i) => { const t = tgt[i]; if (p != null && t != null) pairs.push([p, t]); });
  if (pairs.length < 8) return null;
  const res = pairs.map(([p, t]) => t - p);
  const shift = median(res);
  const mae = mean(res.map((x) => Math.abs(x - shift)));
  const xs = pairs.map(([p]) => p), ys = pairs.map(([, t]) => t);
  const mx = mean(xs), my = mean(ys);
  const cov = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0);
  const vx = xs.reduce((s, x) => s + (x - mx) ** 2, 0);
  const vy = ys.reduce((s, y) => s + (y - my) ** 2, 0);
  return { n: pairs.length, shift, mae, r: vx && vy ? cov / Math.sqrt(vx * vy) : 0 };
}

// ── aggregation mirroring aggregateYears(), but on a chosen per-race value ───
// (lets us ablate the pipeline: NM = full model, adjusted = no strips, raw = nothing)
// Year weight = recency decay × base type-weight coverage, matching the model.
// Caveat: NM values embed E/β fitted on ALL years incl. the held-out one — mild
// leakage; a strict refit-per-holdout is a Phase 4 harness upgrade.

function aggregate(
  races: ComputedRace[],
  value: (r: ComputedRace) => Maybe,
  years: number[],
  houseAnchor: Maybe = null // the state's fitted lean: one Huber factor on each House year's type weight
): Maybe {
  const yearSignals: { year: number; wrs: number; coverage: number }[] = [];
  for (const year of years) {
    const typeNMs: Partial<Record<string, number>> = {};
    const discount: Record<string, number> = {};
    for (const t of AGG_TYPES) {
      const pairs = races
        .filter((r) => r.year === year && r.raceType === t)
        .map((r) => [value(r), r.aggWeight, r.turnoutWeight ?? 1] as const)
        .filter((pair): pair is readonly [number, number, number] => pair[0] != null);
      const wsum = pairs.reduce((a, [, w]) => a + w, 0);
      if (wsum > 0) typeNMs[t] = pairs.reduce((a, [v, w]) => a + v * w, 0) / wsum;
      // The rows' own discounts as a factor on the office's weight (aggregateYears, 2026-11-19).
      const full = pairs.reduce((a, [, , s]) => a + s, 0);
      discount[t] = full > 0 && process.env.TPL_ROW_DISCOUNT !== "off" ? Math.min(1, wsum / full) : 1;
    }
    const present = AGG_TYPES.filter((t) => typeNMs[t] != null);
    if (present.length === 0) continue;
    const factor = (t: string) => (t === "H" ? houseYearFactor(typeNMs.H ?? null, houseAnchor) : discount[t] ?? 1);
    // The year's own weight set, as aggregateYears uses (presidential years one set, every other year another).
    const W = raceTypeWeightsFor(year);
    const totalW = present.reduce((s, t) => s + (W[t] ?? 0) * factor(t), 0);
    if (!(totalW > 0)) continue;
    yearSignals.push({
      year,
      wrs: present.reduce((s, t) => s + (((W[t] ?? 0) * factor(t)) / totalW) * typeNMs[t]!, 0),
      coverage: totalW,
    });
  }
  if (yearSignals.length === 0) return null;
  const totalYw = yearSignals.reduce((s, y) => s + (G.YEAR_WEIGHTS[y.year] ?? 0) * y.coverage, 0);
  if (totalYw === 0) return null;
  return yearSignals.reduce((s, y) => s + (((G.YEAR_WEIGHTS[y.year] ?? 0) * y.coverage) / totalYw) * y.wrs, 0);
}

// ── per-state data ───────────────────────────────────────────────────────────

interface StateRow {
  abbr: string;
  races: ComputedRace[];
  // predictors (info through 2022)
  nmHold: Maybe; adjHold: Maybe; rawHold: Maybe; pres2020: Maybe;
  // held-out 2024 targets
  p24: Maybe; s24: Maybe; h24: Maybe;
}

function buildRows(): StateRow[] {
  const HOLD_YEARS = G.YEARS.filter((y) => y <= 2022); // 2016–2022 incl. odd years
  return statesData.map(({ abbr, name }) => {
    const { races } = calculateStateModel(abbr, name);
    const lean = getTplFit().lean[abbr] ?? null;
    const firstRaw = (t: string, year: number): Maybe =>
      races.find((r) => r.raceType === t && r.year === year)?.rawMargin ?? null;
    const h24s = races
      .filter((r) => r.raceType === "H" && r.year === 2024 && r.adjustedMargin != null)
      .map((r) => r.adjustedMargin!) ;
    return {
      abbr,
      races,
      nmHold: aggregate(races, (r) => r.NM, HOLD_YEARS, lean),
      adjHold: aggregate(races, (r) => r.adjustedMargin, HOLD_YEARS),
      rawHold: aggregate(races, (r) => (r.rawMargin == null ? null : clip(r.rawMargin, 50)), HOLD_YEARS),
      pres2020: firstRaw("P", 2020),
      p24: firstRaw("P", 2024),
      s24: firstRaw("S", 2024),
      h24: h24s.length ? mean(h24s) : null,
    };
  });
}

// ── default mode: holdout + ablation vs baselines ────────────────────────────

const EXPECTED: Record<string, Record<string, number>> = {
  // reference values, measured in-harness: target → predictor → MAE.
  // Re-baselined 2026-12-19 with the Statewide offices row in the model. Until then this file blended
  // every year with the presidential weight set and had no such row, so it had stopped mirroring
  // aggregateYears (which has used a separate midterm set since 2026-11-19); the mirror check in
  // runHoldout now fails the run if that happens again. Before the row, on the corrected mirror:
  // p24 2.27 · s24 5.06 · h24 3.45 (2026-11-20 references: 2.19 · 4.99 · 3.38).
  p24: { nmHold: 2.34, adjHold: 2.32, rawHold: 2.63, pres2020: 1.93 },
  s24: { nmHold: 5.03, adjHold: 4.96, rawHold: 4.98, pres2020: 4.95 },
  h24: { nmHold: 3.48, adjHold: 2.69, rawHold: 2.80, pres2020: 2.82 },
};

function runHoldout(): void {
  const rows = buildRows();
  const predictors: [keyof StateRow, string][] = [
    ["nmHold", "TPL holdout (full NM pipeline)"],
    ["adjHold", "Adjusted only (no IF/CQ/WA)"],
    ["rawHold", "Raw, clipped ±50"],
    ["pres2020", "2020 presidential alone"],
  ];
  const targets: [keyof StateRow, string][] = [
    ["p24", "2024 President"],
    ["s24", "2024 Senate"],
    ["h24", "2024 House avg (adjusted)"],
  ];
  let pass = true;
  // Mirror check: this file's aggregation on the model's own NMs must be the model's lean as of 2022.
  {
    let worst = 0;
    for (const r of rows) {
      const live = leanAsOf(r.races, 2022, getTplFit().lean[r.abbr] ?? null);
      if (live != null && r.nmHold != null) worst = Math.max(worst, Math.abs(live - r.nmHold));
    }
    const ok = worst < 1e-9;
    if (!ok) pass = false;
    console.log(`mirror check: aggregate() vs the model's leanAsOf(2022), largest difference ${worst.toExponential(1)} ${ok ? "OK" : "MISMATCH — aggregate() no longer mirrors aggregateYears"}`);
  }
  const emitted: { target: string; predictor: string; n: number; mae: number; r: number; shift: number }[] = [];
  for (const [tKey, tLabel] of targets) {
    console.log(`\n${tLabel}`);
    for (const [pKey, pLabel] of predictors) {
      const e = evaluate(rows.map((r) => r[pKey] as Maybe), rows.map((r) => r[tKey] as Maybe));
      if (!e) { console.log(`  ${pLabel.padEnd(34)} insufficient data`); continue; }
      const expected = EXPECTED[tKey as string]?.[pKey as string];
      const drift = expected != null ? Math.abs(e.mae - expected) : null;
      const ok = drift == null || drift < 0.10;
      if (!ok) pass = false;
      emitted.push({ target: tLabel, predictor: pLabel, n: e.n, mae: +e.mae.toFixed(2), r: +e.r.toFixed(3), shift: +e.shift.toFixed(2) });
      console.log(
        `  ${pLabel.padEnd(34)} n=${String(e.n).padStart(2)}  MAE=${e.mae.toFixed(2)}  r=${e.r.toFixed(3)}  shift=${e.shift >= 0 ? "+" : ""}${e.shift.toFixed(2)}` +
        (expected != null ? `  [ref: ${expected.toFixed(2)} ${ok ? "OK" : "DRIFT"}]` : "")
      );
    }
  }
  console.log(`\nAcceptance vs reference numbers: ${pass ? "PASS" : "FAIL — harness no longer reproduces the review; investigate before trusting comparisons"}`);
  process.exitCode = pass ? 0 : 1;
  if (process.argv.includes("--emit")) {
    // Until 2026-11-19 this wrote data/tplValidation.ts. The published Validation table is now the
    // conditional test (scripts/forwardBacktest.ts --conditional --emit); this harness only tracks.
    console.log("--emit is retired here: the Validation table is written by `npx tsx --conditions=react-server scripts/forwardBacktest.ts --conditional --emit`.");
  }
}

// ── matrix mode: how well does each office predict each future office? ───────
// Conventions match the 2026-09-07 predictiveness matrix: predictor = mean of
// (adjusted ?? raw) clipped ±60 over the info window; targets = per-office mean
// of raw margins in the target year (House: mean of adjusted, clipped ±60).

function officeSignal(races: ComputedRace[], t: string, ylo: number, yhi: number): Maybe {
  const vals = races
    .filter((r) => r.raceType === t && r.year >= ylo && r.year <= yhi)
    .map((r) => r.adjustedMargin ?? r.rawMargin)
    .filter((v): v is number => v != null)
    .map((v) => clip(v, 60));
  return vals.length ? mean(vals) : null;
}

function officeTarget(races: ComputedRace[], t: string, year: number): Maybe {
  const vals = races
    .filter((r) => r.raceType === t && r.year === year)
    .map((r) => (t === "H" ? r.adjustedMargin : r.rawMargin))
    .filter((v): v is number => v != null)
    .map((v) => (t === "H" ? clip(v, 60) : v));
  return vals.length ? mean(vals) : null;
}

function runMatrix(): void {
  const all = statesData.map(({ abbr, name }) => ({ abbr, races: calculateStateModel(abbr, name).races }));
  const scenarios: { label: string; window: [number, number]; presYear: number; targetYear: number }[] = [
    { label: "2024 targets (info thru 2022)", window: [2017, 2022], presYear: 2020, targetYear: 2024 },
    { label: "2022 targets (info thru 2020)", window: [2017, 2020], presYear: 2020, targetYear: 2022 },
  ];
  for (const sc of scenarios) {
    console.log(`\n== ${sc.label} ==`);
    console.log("pred  " + TYPES.map((t) => `→${t}`.padStart(24)).join(""));
    for (const p of TYPES) {
      let line = `${p}     `;
      for (const t of TYPES) {
        const pred = all.map(({ races }) =>
          p === "P" ? officeSignal(races, "P", sc.presYear, sc.presYear) : officeSignal(races, p, sc.window[0], sc.window[1])
        );
        const tgt = all.map(({ races }) => officeTarget(races, t, sc.targetYear));
        const e = evaluate(pred, tgt);
        line += e ? `  n=${String(e.n).padStart(2)} mae=${e.mae.toFixed(1).padStart(4)} r=${(e.r >= 0 ? "+" : "") + e.r.toFixed(2)}` : "                       —";
      }
      console.log(line);
    }
  }
}

// ── fit mode: print fitted E(y) and β* for sanity checks ─────────────────────

function runFit(): void {
  const fit = getTplFit();
  console.log(`rows used: ${fit.rowsUsed}`);
  console.log("\nE(y) — fitted national environment (R-positive):");
  for (const y of fit.years) {
    const n = Object.keys(fit.beta).length;
    console.log(`  ${y}  E=${fit.E[y] >= 0 ? "+" : ""}${fit.E[y].toFixed(2)}`);
    void n;
  }
  const betas = Object.entries(fit.beta).sort((a, b) => b[1].shrunk - a[1].shrunk);
  console.log("\nβ* extremes (shrunk · raw · races):");
  for (const [abbr, b] of [...betas.slice(0, 6), ...betas.slice(-6)]) {
    console.log(`  ${abbr}  β*=${b.shrunk.toFixed(2)}  β̂=${b.raw.toFixed(2)}  n=${b.n}`);
  }
}

if (process.argv.includes("--matrix")) runMatrix();
else if (process.argv.includes("--fit")) runFit();
else runHoldout();
