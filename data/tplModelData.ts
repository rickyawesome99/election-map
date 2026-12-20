// TPL (True Partisan Lean) model — data layer
// Raw election margins are NOT stored here; they are pulled at render time from forecastData.ts.
// This file stores only: model constants, and the per-race adjustment inputs (IF, CQF) that
// are new data added by this feature and do not exist anywhere else in the codebase.


export type CQTier = "Elite" | "Strong" | "Generic" | "Weak" | "Sacrificial";

// Winning candidate quality: elite winner suppresses margin, sacrificial inflates it
export const WQ_VALUES: Record<CQTier, number> = {
  Elite: 0.75,
  Strong: 0.88,
  Generic: 1.00,
  Weak: 1.12,
  Sacrificial: 1.25,
};

// Losing candidate quality: inverse — elite opponent inflates the signal, sacrificial suppresses it
export const LQ_VALUES: Record<CQTier, number> = {
  Elite: 1.25,
  Strong: 1.12,
  Generic: 1.00,
  Weak: 0.88,
  Sacrificial: 0.75,
};

export interface RaceModelInputs {
  race: string;        // display label + lookup key (e.g. "President", "Senate", "House IA-01")
  district?: string;   // district name for House races (e.g. "IA-01"), used for data lookup
  raceType: "P" | "S" | "G" | "H" | "L";
  year: number;
  wqTier?: CQTier;   // winning candidate quality tier (default: "Generic")
  lqTier?: CQTier;   // losing candidate quality tier  (default: "Generic")
  FF?: number;         // Fundraising Factor (default: 1.00 → 0 pts)
}

// ── Global TPL model constants (shared across all states) ───────────────────
// Documented on /analysis/internal-methodology/state-tpl (and district-tpl for BS_WEIGHT_K), which reads these values
// live. A NEW key must be added to DOCUMENTED_IN in components/methodology/TplMethodology.tsx (the
// type-check fails otherwise), and any change gets an entry in data/methodologyChangelog.ts.

// Years covered by the state/county TPL aggregation (odd years included since the
// Phase 3 rebuild — VA/NJ/KY/LA/MS odd-year governor races are first-class).
// 2026 was added on 2026-11-19 on the counts as they stood (lib/tpl2026Inputs.ts); the numbers
// move again when the results are certified.
// 2012–2015 were added on 2026-12-08 (Project 2012). At the 0.75 decay a 2012 row weighs 1.8% of
// a 2026 row, so the old years barely touch today's lean; they are there so the fit sees two more
// national environments (one a Republican wave) and TPL over time reaches back to 2012.
// TPL_FIRST_YEAR=2016 in the environment restores the earlier window for the harnesses.
export const TPL_FIRST_YEAR = (typeof process !== "undefined" && process.env?.TPL_FIRST_YEAR) ? Number(process.env.TPL_FIRST_YEAR) : 2012;
// THE FIT WINDOW. The fit behind the model (one lean per state, the environment of each year, incumbency, the
// neutral point) is estimated on the last ten years before the anchor year and the anchor year itself: 2016–2026.
// A state's lean is one number in that fit, and over fourteen years states move too far for one number
// (North Dakota 4 points, Utah and South Dakota 3): fitted on 2012–2026 the model predicted 2024 worse
// from 2022 (president 2.22 → 2.32, House 3.33 → 3.56 on scripts/tplBacktest.ts). So a year before the
// window takes no part in those estimates. It gets an environment of its own, measured against the leans
// the window fitted, and its rows enter the lean at their recency weight like any other year's.
// TPL_FIT_FIRST_YEAR=2012 in the environment fits on every year, for the harnesses.
export const TPL_FIT_WINDOW_YEARS = 10;
export const TPL_FIT_FIRST_YEAR = (typeof process !== "undefined" && process.env?.TPL_FIT_FIRST_YEAR) ? Number(process.env.TPL_FIT_FIRST_YEAR) : 2026 - TPL_FIT_WINDOW_YEARS;
const TPL_YEARS = [2012, 2013, 2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026].filter((y) => y >= TPL_FIRST_YEAR);

// Recency decay: weight(y) ∝ YEAR_DECAY^(ANCHOR_YEAR − y), anchored to the cycle
// being forecast. In aggregation the year weight is additionally scaled by the
// base type-weight coverage of races actually present that year, so a sparse
// year (e.g. an odd-year governor race alone) cannot dominate via redistribution.
// 0.75 chosen by the Phase 4 calibration (scripts/tplCalibrate.ts, 2026-09-07):
// monotone improvement from 1.0 down to 0.75 on both holdout rounds; 0.65–0.70
// no better, 0.80+ worse.
const YEAR_DECAY = 0.75;
const ANCHOR_YEAR = 2026;

export const TPL_GLOBAL_CONSTANTS = {
  // (The pre-rebuild district constants — k_pif, CQ_MARGIN_CAP, DISTRICT_YEAR_WEIGHTS —
  // were retired in Phase 6: districts now share the state pipeline and constants.)
  // Base race type weights before redistribution among present types.
  // Phase 4 calibration (2026-09-07, scripts/tplCalibrate.ts, leakage-free
  // two-round holdout): adopted the knee of the P-weight curve. The objective
  // marginally preferred P .65 (−0.056) and P .70 (−0.076), but those gains come
  // almost entirely from the 2024 presidential target and erode the multi-office
  // identity; floors (P .20 / H .10 / S .05 / L .03 / G .02) are the hard bounds.
  // RACE_TYPE_WEIGHTS is the PRESIDENTIAL-year set. Every other year uses RACE_TYPE_WEIGHTS_MIDTERM
  // (2026-11-19, user decision: a midterm is a down-ballot-only election with its own structure, so
  // its offices are weighed on their own terms, not as the presidential set with P deleted). The
  // midterm set sums to the same 0.40 the down-ballot offices carry in a presidential year, so a
  // midterm year still counts 0.4 of a presidential year; inside it the House and the State
  // Legislature (each a whole-state vote with every seat filled) take more and the two
  // single-candidate statewide offices less. Six-round holdout, β = 1: 3.90 → 3.87, i.e. within
  // noise; no midterm set tested moved the score by more than 0.05 either way.
  // X is the "Statewide offices" row (lib/statewideTplRow.ts, 2026-12-19): a state's down-ballot
  // statewide races of the year, averaged into one row. It is ADDED to each set, not carved out of
  // the other offices, so a year with the row covers more and counts for a little more, as a year
  // with a Senate race does. It exists only in the state model; the district and county models
  // have no X rows, so the weight is inert there. Chosen on scripts/statewideTplTest.ts: next-year
  // prediction is flat from 0.05 to 0.20 in either set; the same-year test (an office held out, the
  // rest blended) is best near 0.15–0.20 outside presidential years and, in presidential years,
  // trades a worse presidential reading for better House, legislature and governor ones, so the
  // presidential-year weight is kept the smaller of the two.
  RACE_TYPE_WEIGHTS: { P: 0.60, S: 0.10, H: 0.20, L: 0.07, G: 0.03, X: 0.10 } as Record<string, number>,
  RACE_TYPE_WEIGHTS_MIDTERM: { P: 0, S: 0.04, H: 0.25, L: 0.10, G: 0.01, X: 0.15 } as Record<string, number>,
  // The Statewide offices row carries n / (n + STATEWIDE_ROW_K) of its office weight on n races:
  // one race 0.33, three 0.60, six 0.75, nine 0.82. Tested 0–8: flat (index 99.75–99.90), 2 best.
  STATEWIDE_ROW_K: 2,
  // Down-ballot incumbency is estimated per election cycle and shrunk toward the figure of every
  // cycle up to it, n / (n + STATEWIDE_INC_SHRINK_N) on the cycle's incumbent races (designed, not tuned).
  STATEWIDE_INC_SHRINK_N: 20,
  YEAR_WEIGHTS: Object.fromEntries(
    TPL_YEARS.map((y) => [y, YEAR_DECAY ** (ANCHOR_YEAR - y)])
  ) as Record<number, number>,
  YEARS: TPL_YEARS as number[],
  // Environment fit (see getTplFit in lib/tplCompute.ts).
  // Phase 4 calibration: HUBER_C 4–10, SPARSE_YEAR_K 2–8 and
  // imputed weight 0.25–1.0 all moved the objective ≤ 0.01 — kept at their
  // designed values. (BETA_SHRINK / BETA_MIN / BETA_MAX, the per-state elasticity's
  // constants, were removed with it on 2026-11-19.) Disabling Huber entirely won ~0.02 on presidential targets
  // by sacrificing Senate accuracy and robustness — rejected by design.
  // 7 → 15 on 2026-11-20 (user decision): with one national E for every state, a 7-point band also
  // discounted states that swing more than the nation in a wave (the 2026 Senate races in AL, AR, KS,
  // MS, SC, TN, TX ran 9–14 pts more Democratic than lean + E), not only crossover candidates.
  HUBER_C: 15,         // residual scale (pts) beyond which a statewide race — or, in the state model, a whole House year — is downweighted (House rows carry no row-level factor; see aggregateYears)
  FIT_ITERATIONS: 4,   // alternating least-squares rounds
  SPARSE_YEAR_K: 4,    // E(y) shrink factor n/(n + K) — reins in thin odd years
  // Boundary-shift confidence (see boundaryStripFor in tplCompute). It weights a relocated House
  // race in the CANDIDATE TABLE only. It was documented as a District TPL weight until 2026-11-19
  // but never reached that number (one House row per district-year: the weight cancels).
  // A pre-2026 House race is relocated onto current lines by the presidential delta
  // between the two maps, then weighted 1 / (1 + (|shift| / K)²). At K = 10 a race moved
  // 5 pts (the median for the 2016–2020 eras) enters at 0.80, one moved 10 pts at 0.50,
  // and NC-14's 32-pt rebuild at 0.09; an unmoved race is unaffected at 1.0.
  // NOT CALIBRATED: tplBacktest/tplCalibrate only exercise calculateStateModel, which has
  // no district-level target, so there is nothing for K to be fitted against yet. This is
  // a designed value — fitting it needs a district holdout (predict each district's actual
  // House margin in year Y from its TPL built without that race).
  BS_WEIGHT_K: 10,
};

// Where the level of E(year), and so of every TPL, is pinned (getTplFit, "NEUTRAL POINT"):
//   "house-vote"  E = 0 is a tied national U.S. House vote with every seat contested
//   "window"      E averages about zero over the model's years (the behaviour until 2026-11-19)
// The choice moves every state, district and county by the same amount and changes no
// difference between two places.
// The seat-level models (a legislative district's own rows in lib/stateLegForecast.ts, a precinct
// district's in lib/precinctDistrict/project.ts) keep the 7-point band HUBER_C had until 2026-11-20:
// the reason for widening it was state-level wave swing, which is not what a seat row's distance
// from its own district's lean measures.
// TPL_SEAT_HUBER overrides it for the harnesses.
export const SEAT_HUBER_C = Number(process.env.TPL_SEAT_HUBER ?? 7);

export const TPL_NEUTRAL_ANCHOR: "house-vote" | "window" = "house-vote";

// ── State Wave Sensitivity Coefficients (SUPERSEDED) ────────────────────────
// Superseded by the fitted elasticity β* (getTplFit in lib/tplCompute.ts) as of
// the Phase 3 rebuild; kept for reference alongside docs/SWSC_CALCULATIONS.md.
// SWSC is the average of each stable cycle's:
//   state aggregate U.S. House margin swing ÷ national U.S. House margin swing
//
// Margins and swings use a D-positive sign convention. To match the published
// Iowa example, cycle swings are rounded to one decimal and each cycle ratio is
// rounded to two decimals before averaging. A national swing below 1 point is
// excluded because the denominator is too small to produce a reliable ratio.

// ── Iowa per-race adjustment inputs (2018–2024) ─────────────────────────────
// wqTier = winning candidate quality, lqTier = losing candidate quality.
// Omitted tiers default to "Generic" → CQ = 1.00, no CF adjustment.

export const IOWA_RACE_INPUTS: RaceModelInputs[] = [
  // President (Generic/Generic → both default)
  { race: "President", raceType: "P", year: 2020 },
  // Strong(Trump)/Weak(Harris)
  { race: "President", raceType: "P", year: 2024, wqTier: "Strong", lqTier: "Weak" },

  // Senate
  // Generic/Weak (Greenfield)
  { race: "Senate", raceType: "S", year: 2020, lqTier: "Weak" },
  // Generic/Strong (Franken)
  { race: "Senate", raceType: "S", year: 2022, lqTier: "Strong" },

  // Governor (Generic/Generic → both default)
  { race: "Governor", raceType: "G", year: 2018 },
  // Generic/Weak
  { race: "Governor", raceType: "G", year: 2022, lqTier: "Weak" },

  // House IA-01
  // Strong(Finkenauer)/Generic
  { race: "House IA-01", district: "IA-01", raceType: "H", year: 2018, wqTier: "Strong" },
  // Strong(Hinson)/Generic
  { race: "House IA-01", district: "IA-01", raceType: "H", year: 2020, wqTier: "Strong" },
  // Generic/Strong
  { race: "House IA-01", district: "IA-01", raceType: "H", year: 2022, lqTier: "Strong" },
  // Generic/Strong
  { race: "House IA-01", district: "IA-01", raceType: "H", year: 2024, lqTier: "Strong" },

  // House IA-02
  // Generic/Weak
  { race: "House IA-02", district: "IA-02", raceType: "H", year: 2018, lqTier: "Weak" },
  // Strong/Strong
  { race: "House IA-02", district: "IA-02", raceType: "H", year: 2020, wqTier: "Strong", lqTier: "Strong" },
  // Generic/Strong
  { race: "House IA-02", district: "IA-02", raceType: "H", year: 2022, lqTier: "Strong" },
  // Generic/Weak
  { race: "House IA-02", district: "IA-02", raceType: "H", year: 2024, lqTier: "Weak" },

  // House IA-03
  // Strong(Axne)/Generic
  { race: "House IA-03", district: "IA-03", raceType: "H", year: 2018, wqTier: "Strong" },
  // Generic/Weak
  { race: "House IA-03", district: "IA-03", raceType: "H", year: 2020, lqTier: "Weak" },
  // Strong(Nunn)/Generic
  { race: "House IA-03", district: "IA-03", raceType: "H", year: 2022, wqTier: "Strong" },
  // Generic/Strong
  { race: "House IA-03", district: "IA-03", raceType: "H", year: 2024, lqTier: "Strong" },

  // House IA-04
  // Weak(King)/Strong(Scholten)
  { race: "House IA-04", district: "IA-04", raceType: "H", year: 2018, wqTier: "Weak", lqTier: "Strong" },
  // Strong(Feenstra)/Generic
  { race: "House IA-04", district: "IA-04", raceType: "H", year: 2020, wqTier: "Strong" },
  // Generic/Weak
  { race: "House IA-04", district: "IA-04", raceType: "H", year: 2022, lqTier: "Weak" },
  // Generic/Weak
  { race: "House IA-04", district: "IA-04", raceType: "H", year: 2024, lqTier: "Weak" },

  // State Legislature (no candidate-level quality adjustment)
  { race: "State Legislature", raceType: "L", year: 2022 },
  { race: "State Legislature", raceType: "L", year: 2024 },
];

// ── Global presidential race inputs by year ─────────────────────────────────
// WQ/LQ tiers for presidential races that apply uniformly across all 50 states.
// State-specific entries in STATE_RACE_INPUTS override these if present.

export const PRESIDENTIAL_INPUTS_BY_YEAR: Record<number, Pick<RaceModelInputs, "wqTier" | "lqTier" | "FF">> = {
  2024: { wqTier: "Strong", lqTier: "Weak" }, // Trump (Strong) / Harris (Weak)
};

// ── Per-state race inputs lookup ────────────────────────────────────────────
// Maps stateAbbr → array of per-race model inputs with real IF/CQF values.
// States not listed here use all-defaults (IF=1, CQF=1) for every race.

export const STATE_RACE_INPUTS: Record<string, RaceModelInputs[]> = {
  IA: IOWA_RACE_INPUTS,
  GA: [
    { race: "Senate Special", raceType: "S", year: 2020, wqTier: "Generic", lqTier: "Weak" },
  ],
};

// ── Forward forecast constants (Phases 2–3 of the 2026 forecast revamp) ──────
// ENV_MISS_SHRINK: share of the historical mean generic-ballot miss (House vote −
//   final generic ballot, R-positive) applied to the point estimate. The rest of the
//   miss, and its variance, live in the shared national error σ_E — polling error is
//   uncertainty, not a prediction (decision 2026-09-16).
// ENV_DAYS_MID_SEPT_TO_ELECTION: the September→November drift variance observed in
//   the history table is for this horizon; it scales linearly with days remaining.
// RACE_SIGMA: per-office race-level error (pts) beyond the shared national shock —
//   robust within-year spread from scripts/forwardBacktest.ts (see its "recommended
//   constants" block; re-run after any model change).
// Documented on /analysis/internal-methodology, which reads these values live. A NEW key must be added to
// DOCUMENTED_IN in components/methodology/ForecastMethodology.tsx (the type-check fails otherwise);
// any change gets an entry in data/methodologyChangelog.ts, and `npx tsx scripts/forwardBacktest.ts
// --env struct --emit` regenerates the page's Calibration tables.
export const FORECAST_CONSTANTS = {
  ENV_MISS_SHRINK: 0.5,
  ENV_DAYS_MID_SEPT_TO_ELECTION: 49,
  // ENV_PV_BASIS (2026-11-03): which House vote the conversion E = c + s × PV and the miss (PV − final
  // generic ballot) are fitted against. "raw" = the official total, in which an unopposed seat gives
  // its whole vote to one party; "imputed" = every uncontested / same-party seat filled with the
  // two-party vote a D-vs-R race there would have produced (/analysis/generic-ballot). The generic
  // ballot asks everyone, including voters in seats with no contest, so it measures the imputed
  // quantity; the raw total was an inconsistency of basis. Imputed: s 0.57 → 0.65, pv0 −0.9 → −0.9,
  // mean miss 1.8 → 1.9 — every race's environment term moves about 0.6 pts Democratic today.
  ENV_PV_BASIS: "imputed" as "raw" | "imputed",
  // ── House races on the House-vote scale (2026-11-02) ────────────────────────────────────
  // E is one environment fitted across every office, so it moves about s (≈ 0.57) points per
  // point of House popular vote: Senate, Governor and presidential margins swing less than the
  // House vote does, and in 2022 the other way. Applying that damped E to House races is a
  // contradiction in the aggregate — the House vote IS the sum of House margins — and it left
  // the 2026 House projections summing to D+4.9 against a PV_hat of D+7.4. With this on, a
  // House race's environment term is β* × E_hat / s = β* × (PV_hat − pv0): the full House-vote
  // swing from the level at which E is zero. The House national error is likewise the structural
  // term ⊕ the generic ballot's own error on the vote scale (not × s). Senate and Governor keep E.
  // Backtest (forwardBacktest --lambda, oracle E): the House response to E is year-dependent —
  // ≈1 in 2024, ≈2+ in 2018 and 2022 — and the struct-mode pooled MAE is flat (4.56 → 4.60)
  // because the test years' E_hat sat near zero; 2018 (n 6) improves 7.7 → 5.9, 2020 (n 5)
  // worsens 5.1 → 6.8. Adopted on the aggregate argument (user decision 2026-11-02).
  // 2026-11-03: generalized to a numeric multiplier HOUSE_ENV_MULTIPLIER on the House environment
  // term (1 = the shared E scale; 1/s = the House-vote scale). The House national error scales with
  // it: σ_E,House = √(NATIONAL_SIGMA_STRUCTURAL² + (λ_H × |s| × GB error)²). First 411-race 2018 test
  // (this morning) was misread — its λ column sat on top of the 1.77 switch — and the switch was
  // turned off on that misreading; the clean sweep (--lambda with the switch off, imputed basis):
  //   oracle E, 2018: bias −4.2 at ×1, −1.6 at ×1.75, +0.2 at ×2.25 (MAE 7.31 / 6.79 / 6.85);
  //   oracle E, pooled 1,284 races: MAE 6.20 at ×1, 6.14 at ×1.4, 6.16 at ×1.75, bias −0.9 / −0.6 / −0.4;
  //   live rule (struct E_hat), pooled: MAE 6.26 at ×1, 6.25 at ×1.2, 6.27 at ×1.4, 6.38 at ×1.75,
  //   bias +0.5 / +0.9 / +1.35 / +2.1 (2020 and 2024 were Republican polling-miss years; 2018 and
  //   2022 want ×2+, 2024 ×1.2, 2020 <×0.8). The House response to E is year-dependent; the pooled
  //   optimum is between 1.2 and 1.4 and the trade is 2018/2022 against 2020/2024.
  HOUSE_ENV_MULTIPLIER: 1.4,
  // ── Shared national error (2026-10-23 review) ───────────────────────────────────────
  // σ_E² = NATIONAL_SIGMA_STRUCTURAL² + (|s| × √(sd(miss)² + (horizon × rms(drift))²))²
  // The second term is the generic ballot's own error (poll miss + September→November drift)
  // carried onto the E scale; before 2026-10-23 it was the whole of σ_E (1.47 mid-September,
  // 1.13 twelve days out). The first term is the shared error that remains with the House
  // vote known exactly: the lean window, the E↔vote conversion and whatever moves a whole
  // office in one year. scripts/forwardBacktest.ts measures the realized spread of the yearly
  // biases of the mid-September forecast (its "national-sd"): Senate 2.97 (four years of 33
  // races each), Governor 3.91, House 4.74 (measured when the House value rested on 6 and 5 races in 2018
  // and 2020). 2.6 makes the mid-September σ_E reproduce the Senate figure, √(2.6² + 1.47²) =
  // 2.99; the other two offices would ask for more, not less. Independent race noise averages
  // out over a chamber and shared noise does not, so this is the constant that sets the width
  // of the seat ranges and the control odds; RACE_SIGMA below was lowered in the same change so
  // that race-level 80% coverage stays at 80%.
  NATIONAL_SIGMA_STRUCTURAL: 2.6,
  // Race-level error of the Model alone (pts), beyond the national shock. Set from the
  // forward backtest's 80%-coverage table under the live σ_E (2026-10-23: House 5.0 → 80%,
  // Senate 5.5 → 80%, Governor 8.1 → 78% / 9.0 → 82%; the robust within-year spread reads
  // H 4.9 / S 4.9 / G 8.1). Before the shared error was widened the values were H 5.3 / S 6.0 /
  // G 9.4, which had been absorbing the national part.
  // House 5.0 → 5.5 (2026-11-03): with 2018 and 2020 scored on the lines of the day (1,284 House
  // races) the robust within-year House spread reads 6.5 and 5.0 covers only 71% of outcomes at the
  // nominal 80%. The 2018/2020 leans rest on thinner history than the live 2026 leans (one
  // presidential cycle and at most one House cycle on those lines), which inflates their spread, so
  // the live value is set between the two-cycle (5.0) and four-cycle (6.5) readings.
  RACE_SIGMA: { H: 5.5, S: 5.5, G: 8.5 } as Record<"H" | "S" | "G", number>,
  // Multiplier on the nominees' ridge track-record effects (effect_R − effect_D) in the
  // forward model, per office. forwardBacktest --quality (2026-09-16, leakage-free
  // sweep): House error bottoms near 0.75, Senate at 1.0, Governor keeps improving past
  // 1.5 (persistent personal brands — Scott, Sununu, Hogan); 1.5 kept off the sweep edge.
  QUALITY_WEIGHT: { H: 0.75, S: 1.0, G: 1.5 } as Record<"H" | "S" | "G", number>,
  // Share of the office's incumbency advantage an appointed/successor incumbent (has
  // never won the seat; "R*"/"D*" in the CSVs) receives — both when the backward model
  // strips incumbency and when the forward model adds it. forwardBacktest --appointed
  // (2026-09-16): of the 9 historical cases (Smith, Hyde-Smith, McSally, Loeffler,
  // Padilla; Ivey, Reynolds, McMaster, Hochul) 8 ran BEHIND an open-seat generic
  // nominee even at share 0 (mean −5.6, −4.0 without Hochul), so no advantage is
  // credited; a negative value would be an extrapolation from n=9.
  APPOINTED_INCUMBENCY_SHARE: 0,
  // Competitive-seat incumbency (2026-10-23). House incumbents in close seats have beaten the
  // model on both sides (forward backtest, model only: competitive Republican incumbents +1.7,
  // Democratic −1.1, both years), while safe-seat misses do not move seats. Extra points toward
  // the incumbent, full at an even pre-incumbency margin (TPL + environment) and fading linearly
  // to 0 at ±COMPETITIVE_INCUMBENCY_WIDTH:  pts = sign × K × max(0, 1 − |TPL + env| / width).
  // scripts/forwardBacktest.ts --horizon-compinc, fixed set of close House races (|model| ≤ 6),
  // K 2 width 10: MAE 2.74 → 2.65 (49 days out), 2.77 → 2.70 (28), 2.68 → 2.67 (11); Brier
  // 0.141 → 0.140 / 0.138 → 0.136 / 0.146 → 0.144; leave-one-year-out beats live in both years at
  // 28 and 49 days, one of two at 11. K 3+ and fades of 15 are worse. Senate / Governor untested: 0.
  COMPETITIVE_INCUMBENCY: { H: 2, S: 0, G: 0 } as Record<"H" | "S" | "G", number>,
  COMPETITIVE_INCUMBENCY_WIDTH: 10,
  // Layer B observable prior on candidate effects: the ridge shrinkage target (and the
  // forward term for a nominee with no track record) is an OLS of race residuals on
  // these features — see buildObservablePrior in lib/tplCompute.ts. Empty = off.
  // Candidates: legislator · federalStatewide · local · priorWin.
  OBSERVABLE_PRIOR_FEATURES: [] as string[],
  // ── Money (Phase 6 of the forecast revamp, 2026-09-20) ──────────────────────────────
  // The forward money term — and the expected margins behind the candidate effects — read
  // the RESIDUAL gap: receipts gap% minus the gap a generic pair in this situation would
  // have (getWarMoneyModel: gap% ~ 1 + incSign + pre-money margin, per office).
  //   pts = clamp(MONEY_K × (PARTIAL_CYCLE_GAP_SCALE × gap% − structural gap%), ±MONEY_CAP)
  // The structural part is a function of lean and incumbency, which the model already
  // carries; only the part beyond it is information. forwardBacktest --money (env=struct,
  // pooled 2018–24, Senate / Governor / House MAE):
  //   raw gap, k .02 cap 2 (old rule)            5.61 / 9.20 / 4.81
  //   no money at all                            5.71 / 9.37 / 4.76   (raw House money HURT)
  //   structural gap imputed for every race      5.93 / 9.50 / 4.94   ("impute, never zero" fails)
  //   residual gap, k .02 cap 2                  5.41 / 9.08 / 4.65   (better in every year × office)
  //   residual gap, the constants below          5.04 / 8.91 / 4.59
  // A race with a side's receipts unknown therefore scores 0 — which now MEANS "the typical
  // gap for this situation", not "no money": the 15 Governor races without state filings
  // need no separate imputation. The backward TPL strip is unchanged (FF_K / FF_MAX, raw gap).
  // k / cap: Senate keeps improving to the sweep edge (k .08 cap 6 → 4.94) and the September
  // snapshot agrees (below); kept one step inside. House is flat across k .04–.06 (4.57–4.59).
  // Governor has no September snapshot to confirm on, so it takes the conservative pair.
  MONEY_BASIS: "residual" as "raw" | "residual",
  MONEY_K: { H: 0.04, S: 0.06, G: 0.04 } as Record<"H" | "S" | "G", number>,
  MONEY_CAP: { H: 3, S: 4, G: 3 } as Record<"H" | "S" | "G", number>,
  // Partial-cycle scaling. The live cycle's receipts are a mid-September snapshot; every
  // past cycle on file is full-cycle. scripts/fetch-fec-september-snapshot.py rebuilt the
  // snapshot for 2022 and 2024 from FEC report summaries (1,744 nominees; the full-cycle sum
  // of the same reports matches weball within 2% for 1,645 of 1,675): the trailing side
  // closes part of the gap late, gap_final = 0.91 × gap_sept (Senate, n 63, R² .96) and
  // 0.90 × (House, n 380, R² .94). forwardBacktest --sept-money, residual basis, 2022+24:
  // House 4.49 (September × 1) vs 4.45 (× 0.9) vs 4.39 (full-cycle receipts) vs 4.59 (none);
  // Senate 4.27 vs 4.25 vs 4.28 vs 4.98. Governor receipts (state filings) have no
  // per-report history on file; the House/Senate value is borrowed.
  PARTIAL_CYCLE_GAP_SCALE: { H: 0.9, S: 0.9, G: 0.9 } as Record<"H" | "S" | "G", number>,
  // Race polling (Phase 5): the poll average's share of the final margin is
  //   w = nEff / (nEff + POLL_K[office]),  nEff = effective poll count (lib/racePollAverage.ts)
  // scripts/forwardBacktest.ts --polls (2026-09-16, 677 polled race-years 2018–24, k by
  // leave-one-year-out MAE, mid-September horizon) puts the optimum at Senate 3 (5.40 → 4.65),
  // Governor ≤ 0.1 (9.76 → 6.1 — polls carry the race) and House 1 (4.28 → 3.57); k is flat
  // across horizons. User decision 2026-09-16: a single fresh poll may carry at most a third
  // of the projection (a one-poll Governor race was swinging 15 pts), so Governor and House
  // use k = 2 (one poll 33%, four polls 67%) at a backtest cost of Gov 6.1 → 7.4 and House
  // 3.57 → 3.65; Senate keeps its fitted 3 (one poll 25%). Partisan polls kept: dropping
  // or shifting them costs House coverage and error.
  POLL_K: { H: 2, S: 3, G: 2 } as Record<"H" | "S" | "G", number>,
  // Recency half-life of a race poll's weight (days, after 14 days at full weight). The
  // generic-ballot recipe's 14 was inherited unfitted; the 2026-10-23 review swept it on the
  // 2018–24 archive (blend MAE at the live k and cap, mid-October / November 1): House 14 →
  // 3.56 / 3.54, 45 → 3.43 / 3.43, 60 → 3.41 / 3.43; Governor 5.96 / 5.48 → 5.71 / 5.27 at 45;
  // Senate flat-to-worse (4.27 → 4.30). In sparsely polled House and Governor races an August
  // poll is still the best evidence in October, and the aging shift already moves it with the
  // national trend; in the densely polled Senate the fresh polls carry the signal. nEff (the
  // sum of recency weights, hence w) rises with the half-life, so this also raises the poll
  // share of old-poll races.
  POLL_HALF_LIFE_DAYS: { H: 45, S: 14, G: 45 } as Record<"H" | "S" | "G", number>,
  // Undecided voters in race polls (2026-10-23). A raw margin understates the leader when many
  // respondents choose neither candidate (Utah Debate Commission House polls: 25–30% not choosing).
  // Up to POLL_UNDECIDED_CAP points of the share outside the two candidates count as undecided,
  // and POLL_UNDECIDED_ALLOCATION of those are split between the two in proportion to their
  // shares:  margin × (1 + ALLOCATION × min(100 − D − R, CAP) / (D + R)).  Beyond the cap the
  // remainder is a third candidate's vote or non-voters (Montana Senate's Democrat polls ~17%)
  // and is left out, since results are margins of the total vote. Proportional: no direction
  // (incumbent, challenger, party) is assumed for the undecided.
  // scripts/forwardBacktest.ts --horizon-undecided, blend MAE Senate / Governor / House:
  //   11 days out: raw 4.352 / 5.504 / 4.264 · half uncapped 4.240 / 5.331 / 4.244 · full uncapped
  //   4.151 / 5.220 / 4.244 · full cap 15 4.225 / 5.196 / 4.245 · full cap 10 4.264 / 5.246 / 4.244
  //   28 days out: raw 4.442 / 5.889 / 4.331 · half uncapped 4.368 / 5.743 / 4.338 · full uncapped
  //   4.398 / 5.681 / 4.362 · full cap 15 4.387 / 5.611 / 4.343 · full cap 10 4.397 / 5.659 / 4.332
  // Full allocation capped at 10 beats raw for Senate and Governor at both horizons, is neutral
  // for the House, and limits the damage in three-way races (Montana Senate R+25 → R+29 instead of
  // R+31 uncapped at full allocation); cap 15 scores marginally better and hands out more.
  POLL_UNDECIDED_ALLOCATION: 1,
  POLL_UNDECIDED_CAP: 10,
  // Ceiling on w: however many polls a race has, the structural model keeps at least
  // 1 − POLL_W_MAX of the projection. User decision 2026-10-09: the polls of 2016/18/20/24
  // missed in the same direction across the whole field, which house effects (relative to
  // the field) cannot catch, so the most heavily polled races should not run on polls alone.
  // Binding today in 10 races (w 0.79–0.86 before the cap: MI/TX/ME/OH/IA Senate and Governor, FL Gov).
  POLL_W_MAX: 0.75,
  // ── Race-poll miss shade (2026-11-03) ───────────────────────────────────────────────────
  // House effects are measured against the field, so they cannot see a miss the whole field
  // shares — and the field has shared one: the final polls (each pollster's last poll, October
  // 1 or later, /analysis/polling-misses) have landed Republican of the result on average in
  // every even year since 2016 for the Senate (R+3.3 over 152 races: 4.6 / −0.1 / 7.2 / 1.7 /
  // 3.4 in 2016–2024) and Governor (R+1.8 over 101 races), and the contested House vote has
  // landed Republican of the final generic ballot in all five cycles (R+2.5, /analysis/generic-
  // ballot — there is no House race-poll history on file, so the House takes that figure).
  // The blend reads each office's poll average POLL_MISS_SHRINK × POLL_MISS_HISTORICAL[office]
  // points toward the Republican — the same half-shade the generic ballot gets (ENV_MISS_SHRINK),
  // for the same reason: polling error is mostly uncertainty, but its average direction has
  // repeated. Applied after house effects, once per race, whatever the pollsters. Caveat the
  // user accepted: the midterm misses (2018 ≈ 0, 2022 ≈ 1.7) were smaller than the presidential
  // ones. The October 22 review's verdict on the same evidence was widen, not shift; this is
  // the user's decision of 2026-11-03 (see the changelog for the backtest).
  POLL_MISS_SHRINK: 0.5,
  POLL_MISS_HISTORICAL: { H: 2.5, S: 3.3, G: 1.8 } as Record<"H" | "S" | "G", number>,
  // Robust spread of actual − poll average over the polled races (same run); the blend's
  // spread is (1 − w)² × RACE_SIGMA² + w² × POLL_SIGMA² on top of the national shock, which
  // reproduces the measured blend rsd (S 4.3 · G 5.8 · H 4.0) to within 0.2.
  POLL_SIGMA: { H: 6.4, S: 5.5, G: 6.8 } as Record<"H" | "S" | "G", number>,
  // Three-way races (data/raceEligibility.ts THREE_WAY_RACES: a third candidate in double digits
  // beside the two slots) multiply the race's own error, RACE_SIGMA and POLL_SIGMA, by this; the
  // national shock is unchanged. scripts/threeWayBacktest.py (2026-10-30), final-21-day poll
  // averages of 2008–2024 Senate/Governor/House races graded against the result, each race's miss
  // scaled by the RMSE of ordinary races with as many pollsters: ordinary races 1.00 (933, the
  // check), third candidate ≥ 15% of the vote 1.34 (15 races, 90% bootstrap 0.91–1.76; log score
  // best between 1.25 and 1.5). An independent in a two-way race (KS-Sen 2014, UT-Sen 2022, NE-Sen
  // 2024) missed no more than an ordinary race once one-poll races are set aside, so Osborn-type
  // races are not widened — the split is the hard part, not the label.
  THREE_WAY_SIGMA_MULT: 1.35,
  // Poll aging: each race poll is moved by POLL_AGING_SHARE × β*(state) × (generic ballot
  // now − generic ballot on the poll's end date) before it is averaged. 1 = a race moves
  // point-for-point (through β*) with the national ballot; 0 = polls are never aged.
  // scripts/forwardBacktest.ts --polls (2026-09-21, generic ballot as of each poll date from
  // the 538 archive): the mean shift is small (0.4–1.2 pts) because old polls carry little
  // weight; the poll average alone improves up to share ≈ 1 for Senate (6.64 → 6.60) and
  // House (5.11 → 5.03) and is flat for Governor; the blend moves by < 0.05 at any share.
  // So the data do not reject point-for-point and 1 is kept as the principled value.
  POLL_AGING_SHARE: 1,
  // House effects (lib/pollsterHouseEffects.ts): each race poll is read net of its pollster's
  // current-cycle lean relative to the other pollsters in the races they share, shrunk with
  // HOUSE_EFFECT_K pseudo-polls toward 0 (toward ±HOUSE_EFFECT_PARTISAN_PRIOR for a party or
  // campaign poll), from polls of the last HOUSE_EFFECT_WINDOW_DAYS days.
  // scripts/forwardBacktest.ts --pollsters (2026-09-21, 677 polled race-years 2018–24, house
  // effects from each cycle's own polls up to the as-of date): the poll average alone improves
  // at every horizon — Senate 6.64 → 6.27 (mid-Sept) / 6.02 → 5.82 (Nov 1), House 5.11 → 4.75 /
  // 5.13 → 4.59, Governor 5.37 → 5.19 (Nov 1) — and the blend gains in the Senate (4.57 → 4.52,
  // 4.46 → 4.34, 4.50 → 4.41) and is within ±0.07 for Governor and House (the House model's own
  // R-ward bias was being offset by un-adjusted Democratic internals). k 1–5 and windows of
  // 120–300 days are within 0.03 of each other. Rejected by the same run: weighting polls by
  // the pollster's historical accuracy rating (no gain at any strength — past accuracy does not
  // persist, see /analysis/pollsters), the historical house effect carried over from earlier
  // cycles (no gain; the within-cycle lean supersedes it), and a fixed partisan-poll prior
  // (helps the House poll average, hurts its blend). HOUSE_EFFECT_CAP bounds any one lean:
  // two pollsters 30 pts apart in a single race (a three-way question against a head-to-head,
  // ID-Sen 2026) is not a house effect; capping at 5 is neutral in the backtest (±0.02).
  HOUSE_EFFECTS: true,
  HOUSE_EFFECT_K: 2,
  HOUSE_EFFECT_WINDOW_DAYS: 200,
  HOUSE_EFFECT_PARTISAN_PRIOR: 0,
  HOUSE_EFFECT_CAP: 5,
  // Demographic swing (Phase 7): a zero-mean shock shared by demographically similar races in
  // the chamber simulation — sd of the per-cycle slope, in pts of margin per 10 pts of the
  // share (nonwhite = 100 − White alone, not Hispanic; college = adults 25+ with a BA).
  // Evidence (2026-09-21, forwardBacktest --dump residuals joined to the ACS shares): House
  // forward residuals tilt with nonwhite share by +1.3 (2022) and +1.6 (2024) per 10 pts, net
  // of lean and in competitive seats too; college ≈ 0 (−0.7, 0.0). It is a SHOCK, not a trend:
  // the county presidential swing slope on nonwhite share ran −1.2, −2.6, +0.8, +1.2 over
  // 2008→2024, and the 2025 NJ/VA Governor results reversed 2024's (−2.6, −1.4). So the mean
  // projection carries no demographic term (carrying 2022's slope into 2024 would have cut
  // House MAE 4.72 → 4.55, but 2025 contradicts the extrapolation). nonwhite 1.5 = rms of the
  // two House residual slopes; college 1.0 sits between the 0.5 those residuals show and the
  // 3.0 rms of county presidential swings (2012→16 alone was −5.5). Each race's TOTAL spread is
  // unchanged — the shock is carved out of its race-level noise — so win probabilities do not
  // move; only how seats move together does (House 80% seat range 215–233 → 214–234, P(D control)
  // 79% → 77%; Senate unchanged). Loadings are centered on the 435 districts / 50 states, not the
  // nation: σ_E is the mean miss across those races, so it already holds the average effect.
  DEMOGRAPHIC_SHOCK: { nonwhite: 1.5, college: 1.0 },
  // ── State shock (2026-11-03) ──────────────────────────────────────────────────────────────
  // Seats in the same state miss together beyond what the national and demographic shocks carry.
  // Forward-backtest residuals (2018–2024 House on the lines of the day, 1,284 races, each year's
  // national miss removed): the component shared within a state-year is 3.7 / 4.2 / 2.4 pts sd in
  // 2018 / 2020 / 2022+24, 3.5 pooled (17% of the residual variance); it is 3.5–3.9 in states with
  // six or more scored seats and under 1 in states with three to five. Statewide races show NO
  // shared regional error in the Senate in any year and only 2018's governors (Baker, Hogan, Scott,
  // Sununu) regionally — so no region term, and the Senate/Governor entries are 0 (one race per
  // state per chamber). The Midwest-vs-Sun-Belt pattern across states is the demographic shock's
  // job. Drawn once per state per run; carved out of each race's own noise like the demographic
  // shock, so race probabilities are unchanged and only co-movement widens the chamber range.
  STATE_SHOCK: { H: 3.5, S: 0, G: 0 } as Record<"H" | "S" | "G", number>,
};
