import Link from "next/link";
import type { ReactNode } from "react";
import { TPL_NEUTRAL_ANCHOR, TPL_FIT_FIRST_YEAR, TPL_FIT_WINDOW_YEARS, TPL_GLOBAL_CONSTANTS as G, FORECAST_CONSTANTS as F } from "@/data/tplModelData";
import { TPL_VALIDATION } from "@/data/tplValidation";
import { STATE_LEG_NOT_UP_VALIDATION } from "@/data/stateLegNotUpValidation";
import { statesData } from "@/data/statesData";
import { districtPresidentialData } from "@/lib/districtPresidentialData";
import { houseData } from "@/lib/raceData";
import { ALIGNED_INDEPENDENTS } from "@/data/raceEligibility";
import {
  getTplFit, calculateStateModel, calculateDistrictModel, calculateCountyModel, getMedianStateTpl, incumbentAdvantage,
  FF_K, FF_MAX, IMPUTED_RACE_WEIGHT, IMPUTED_HOUSE_ROW_WEIGHT, IMPUTED_LEG_ROW_WEIGHT, LEG_NOT_UP_MODE, LEG_NOT_UP_SLOPE_K, LEG_UNOPPOSED_MODE, type ComputedRace, type YearAggregation,
} from "@/lib/tplCompute";
import { statewideIncumbencyByCycle } from "@/lib/statewideTplRow";
import { Block, Code, Constants, DataTable, Defs, FilesAndCommands, Formula, Ledger, M, N, P, Section, pct, signed, type ConstantRow, type LedgerLine } from "./kit";
import { countyHref } from "@/lib/countyHref";

const TYPE_NAME: Record<string, string> = { P: "President", S: "Senate", H: "House", L: "State Legislature", G: "Governor", X: "Statewide offices" };
const link = (href: string, text: ReactNode) => <Link href={href} className="underline underline-offset-2">{text}</Link>;

// Every TPL_GLOBAL_CONSTANTS key and where it is documented (tab#section). `satisfies` makes the
// type-check fail when a constant is added without being documented here.
const DOCUMENTED_IN = {
  RACE_TYPE_WEIGHTS: "state-tpl#aggregation", RACE_TYPE_WEIGHTS_MIDTERM: "state-tpl#aggregation", YEAR_WEIGHTS: "state-tpl#aggregation", YEARS: "state-tpl#aggregation",
  HUBER_C: "state-tpl#fit", FIT_ITERATIONS: "state-tpl#fit", SPARSE_YEAR_K: "state-tpl#fit",
  STATEWIDE_ROW_K: "state-tpl#statewide-offices", STATEWIDE_INC_SHRINK_N: "state-tpl#statewide-offices",
  BS_WEIGHT_K: "district-tpl#boundary",
} satisfies Record<keyof typeof G, string>;

// ── Pieces shared by the three lean models ───────────────────────────────────

function raceLedger(r: ComputedRace, opts: { bs?: boolean } = {}): LedgerLine[] {
  return [
    { label: r.imputed ? "Adjusted (imputed)" : "Raw margin", note: r.imputed ? `${r.imputedSourceDesc}, ${r.imputedSourceYear}` : "R% − D% of the full total vote", value: <M v={r.adjustedMargin} /> },
    { op: "+", label: "Incumbency strip", note: r.incumbent === "R" || r.incumbent === "D" ? `${r.incumbent} incumbent` : "open seat", value: <M v={r.incumbencyPts} /> },
    { op: "+", label: "Fundraising strip", note: r.ffDetail ? `receipts D $${(r.ffDetail.dem / 1e6).toFixed(1)}M · R $${(r.ffDetail.rep / 1e6).toFixed(1)}M` : "no receipts on file → 0", value: <M v={r.FF_pts} /> },
    ...(opts.bs ? [{ op: "+" as const, label: "Boundary shift", note: r.boundaryShift == null ? "run on today's lines" : `old lines ${signed(r.boundaryShift)} vs 2026 lines`, value: <M v={r.BS_pts ?? 0} /> }] : []),
    { op: "+", label: "Environment strip", note: "−E(year)", value: <M v={r.envPts} /> },
    { op: "=", label: "Neutral margin (NM)", note: `aggregation weight ${r.aggWeight.toFixed(2)}`, value: <M v={r.NM} />, total: true },
  ];
}

function YearTable({ aggs }: { aggs: YearAggregation[] }) {
  const present = aggs.filter((a) => a.racesPresent.length > 0);
  return (
    <DataTable align="rlrrrr" head={["Year", "Offices present", "Coverage", "Recency", "Final weight", "Year margin (WRS)"]}
      rows={present.map((a) => [a.year, a.racesPresent.map((t) => `${t} ${pct(a.redistributedWeights[t])}${t === "H" && (a.typeFactors?.H ?? 1) < 0.999 ? ` (Huber ×${a.typeFactors.H.toFixed(2)})` : ""}`).join(" · "), a.coverage.toFixed(2), (G.YEAR_WEIGHTS[a.year] ?? 0).toFixed(3), pct(a.finalWeight, 1), <M key="w" v={a.WRS} />])}
      caption="Offices present shows each type's redistributed share within the year; a House year more than HUBER_C from its anchor (the state's fitted lean; for a county, its statewide-rows lean) shows its Huber factor. Final weight = recency × coverage, normalized over the years with data." />
  );
}

const stripConstants = (): ConstantRow[] => {
  const inc = incumbentAdvantage();
  return [
    { name: "incumbency", value: `H ${inc.H.toFixed(1)} · S ${inc.S.toFixed(1)} · G ${inc.G.toFixed(1)}`, basis: "fitted", meaning: "Points the incumbent's party is worth, stripped toward the other party. Senate and Governor are fitted inside the fit; House is a fixed 3. President and State Legislature carry none.", source: <>See {link("/analysis/internal-methodology/forecast#incumbency", "Forecast → Incumbency")}.</> },
    { name: "APPOINTED_INCUMBENCY_SHARE", value: F.APPOINTED_INCUMBENCY_SHARE, basis: "decision", meaning: "Share of the advantage stripped for an incumbent who had never won the seat. 0 = treated as an open seat." },
    { name: "FF_K · FF_MAX", value: `${FF_K} · ±${FF_MAX}`, basis: "calibrated", meaning: "Fundraising strip = −clamp(FF_K × gap%, ±FF_MAX), gap% = (R$ − D$)/(R$ + D$) × 100. Applied only where both receipts are known; never to President or imputed rows.", source: "tplCalibrate FF sweep on the clean presidential target. Larger k overcorrects: the receipts gap partly double-counts incumbency. (The forecast uses a different, residual-basis money rule.)" },
  ];
};

function Eligibility() {
  return (
    <Section id="eligibility" kicker="Step 0" title="Which races count"
      lede="A margin is a usable Republican-vs-Democrat measurement only if a genuine (or caucus-aligned) nominee of each major party was on the general ballot. There is no margin threshold: a legitimate blowout stays at face value.">
      <DataTable align="lll" head={["Class", "Meaning", "Treatment"]} rows={[
        ["eligible", "A real Republican against a real Democrat", "Used as is"],
        ["no-dem / no-rep", "A major party absent — nobody, or a minor-party or unaligned independent stand-in (Osborn NE 2024, McMullin UT 2022)", "Imputed"],
        ["same-party", "Top-two or runoff between two candidates of one party", "Imputed"],
        ["fragmented", "Louisiana Senate or Governor jungle general decided without a runoff: the top candidate of each party understates split fields. Detected as D% + R% < 90 in LA", "Imputed"],
        ["Louisiana House, 2012–2024", "A seat decided in November: the all-party primary, every Democratic candidate's votes against every Republican candidate's, as a share of the total vote. A seat where one party ran nobody is no-dem / no-rep", "Used as is"],
        ["Decided in a runoff", "Any office: the runoff is the result (Georgia Senate 2020 and 2022, Louisiana's December and November runoffs, Mississippi's 2018 special). A runoff between two candidates of one party is same-party", "Used as is, or imputed if same-party"],
        ["Ranked choice", "Alaska 2022 on, Maine's 2nd District: the first choices, every Republican candidate less every Democratic candidate, as a share of all votes (data/rcvPartyVote.ts; 2026 from tpl_margin in the results snapshot). The site shows the final round, or the leader over the runner-up where the race was won on first choices. A final round between two candidates of one party (Alaska Senate 2022) is same-party", "Party vote used, or imputed if same-party"],
      ]} />
      <Defs items={[
        { term: "Aligned independents", def: <>Count as their party&rsquo;s nominee: {Object.entries(ALIGNED_INDEPENDENTS).map(([n, p]) => `${n} (${p})`).join(", ")}. Every other independent does not.</> },
        { term: "Write-in-scale slots", def: "A slot under 5% while the opponent clears 90%, or under 2% outright, is treated as unfilled." },
        { term: "Margin basis", def: "Every margin is R% − D% as a percent of the FULL total vote, third parties included — never a two-party share." },
      ]} />
    </Section>
  );
}

// ── State TPL ────────────────────────────────────────────────────────────────

export function StateTplMethodology() {
  const fit = getTplFit();
  const median = getMedianStateTpl();
  const models = statesData.map((s) => ({ ...s, calc: calculateStateModel(s.abbr, s.name) }));
  const allRaces = models.flatMap((m) => m.calc.races.filter((r) => r.inAggregation && r.NM != null));
  const imputedN = allRaces.filter((r) => r.imputed).length;
  const downweighted = allRaces.filter((r) => !r.imputed && r.raceType !== "H" && r.raceType !== "X" && r.aggWeight < 0.999).length;
  const swRows = allRaces.filter((r) => r.raceType === "X");
  const swRaces = swRows.reduce((a, r) => a + (r.statewideRaces?.length ?? 0), 0);
  const swStates = new Set(models.filter((m) => m.calc.races.some((r) => r.raceType === "X")).map((m) => m.abbr)).size;
  const ga = models.find((m) => m.abbr === "GA")!;
  const gaRow = ga.calc.races.find((r) => r.raceType === "X" && r.year === 2026);
  const houseYearsDown = models.flatMap((m) => m.calc.yearAggregations).filter((a) => (a.typeFactors?.H ?? 1) < 0.999).length;
  const oh = models.find((m) => m.abbr === "OH")!;
  const exRace = oh.calc.races.find((r) => r.race === "Senate" && r.year === 2022) ?? oh.calc.races.find((r) => r.raceType === "S")!;
  const ranked = [...models].sort((a, b) => a.calc.tpl - b.calc.tpl);

  return (
    <>
      <Section id="overview" kicker="State TPL · True Partisan Lean" title="A state's lean in a neutral year"
        lede={<>State TPL is the margin a generic Republican against a generic Democrat would produce in a neutral national year: the year in which the national U.S. House vote, with every seat contested, is tied. It is a baseline, not a forecast. It is built from every eligible race from {G.YEARS[0]} to {G.YEARS.at(-1)} (President, Senate, Governor, House, State Legislature and, since 2026-12-19, the state&rsquo;s other statewide offices; odd years included) by stripping three additive distortions from each and averaging across offices and years. 2026 is in on the counts as they stand, which are not certified. The {link("/analysis/internal-methodology/forecast", "2026 forecast")} started from the lean as it stood before the election. Live ledgers: {link("/model", "TPL tab")}.</>}>
        <Formula lines={[
          "margin(state, race, year) = lean + E(year) + incumbency + fundraising + residual",
          "NM   = Adjusted margin + incumbency strip + fundraising strip − E(year)      each strip additive, applied once",
          "TPL  = Σ year weight × WRS(year)        WRS = type-weighted mean of that year's NMs",
          "Centered TPL = TPL − median of the 50 state TPLs",
        ]} note={<>R-positive throughout. Candidate quality is deliberately not a term: outlier candidates are downweighted instead, and their residuals become {link("/analysis/internal-methodology/war", "WAR")}.</>} />
        <DataTable align="lr" maxWidth="max-w-md" head={["Now", ""]} rows={[
          ["Races in the fit", fit.rowsUsed.toLocaleString()],
          ["Races aggregated / imputed / statewide rows Huber-downweighted / House years Huber-downweighted", `${allRaces.length.toLocaleString()} / ${imputedN} / ${downweighted} / ${houseYearsDown}`],
          ["Median state TPL", <M key="m" v={median} />],
          ["Most Democratic · most Republican", <span key="x">{ranked[0].abbr} <M v={ranked[0].calc.tpl} /> · {ranked.at(-1)!.abbr} <M v={ranked.at(-1)!.calc.tpl} /></span>],
        ]} />
      </Section>

      <Eligibility />

      <Section id="adjusted" kicker="Step 1" title="Adjusted margin and imputation">
        <Defs items={[
          { term: "Eligible race", def: "Adjusted = Raw, untouched." },
          { term: "Ineligible race (⊘)", def: <>Adjusted is imputed from the seat&rsquo;s nearest presidential result: district-level for a House seat (restricted to the boundary vintage the race was run on), statewide otherwise. Imputed rows skip the incumbency and fundraising strips, strip the environment of the SOURCE presidential year, and enter aggregation at weight <N>{IMPUTED_RACE_WEIGHT}</N> (which also scales the office&rsquo;s weight that year: Steps 5–6). An imputed House row instead keeps weight <N>{IMPUTED_HOUSE_ROW_WEIGHT}</N> × the source presidential year&rsquo;s turnout share: it is that district&rsquo;s share of the state&rsquo;s House vote, and halving it would drop half the district out of the state&rsquo;s sum.</> },
          { term: "State Legislature", def: <>One row per year over every chamber on the ballot that year, built district by district (<Link href="/analysis/internal-methodology/state-leg" className="underline underline-offset-2">Legislative atlas</Link>) so that it measures the whole chamber with every seat filled. The <em>contested seats</em>, where both major parties drew votes, enter on their own votes as a share of their full total. Every other seat is an estimate: its presidential margin on the map it was run on (the presidential year nearest the race) plus the gap the contested seats ran from theirs that year (<a href="#not-up" className="underline underline-offset-2">below</a>), weighted by that presidential vote scaled to the chamber&apos;s legislative-to-presidential turnout ratio. That covers the <em>unopposed seats</em> (uncontested, one-party or uncounted districts, and a district on the year&apos;s map with no results row whose seat was up: MEDSL&apos;s 2024 files and Louisiana&apos;s omit unprinted unopposed races) and a staggered chamber&apos;s seats <em>not up</em>, whose class can differ from the one on the ballot by several points in lean. The row carries the year&apos;s own environment. Until 2026-11-19 the unopposed seats were a second row (⊘) at the presidential margin alone, stripping that presidential year&apos;s environment; that row survives only where a chamber has no gap to use (fewer than five contested seats in either chamber). Before 2026-10-10 the entry was the raw chamber aggregate, which counted a printed unopposed race as a 100–0 result and so overstated the dominant party in every state that prints them. A year counts once every chamber that WAS on the ballot is sourced (staggered senates sit out some years; Nebraska is unicameral).</> },
          { term: "Statewide offices", def: <>One row per state and year for the tracked down-ballot statewide races (attorney general, secretary of state, treasurer, commissions and the like): every race of that year with a Democrat and a Republican, incumbency removed, the races averaged. A state with no such race that year has no row. The row is in the blend but not in the fit, and only State TPL has it. Details: <a href="#statewide-offices" className="underline underline-offset-2">below</a>.</> },
          { term: "Senate specials", def: "A state with a regular and a special Senate race in one year carries both rows; both feed that year's Senate mean." },
          { term: "Special elections", def: <>A special election counts only when it was held on the state&rsquo;s regular November election day in a year the state elected its U.S. House members or its legislature (a runoff race is judged by its first round), and the same seat&rsquo;s regular election was not on the same ballot. So the Senate specials of 2014, 2018, 2020, 2022, 2024 and 2026 and Oregon&rsquo;s 2016 governor special are rows; Massachusetts and New Jersey 2013 and Alabama 2017 are not, and neither are the two California Senate specials held beside the seat&rsquo;s regular election. No U.S. House special qualifies: every one held in November shared the ballot with its seat&rsquo;s regular election. A legislative special for a seat not otherwise up joins its chamber&rsquo;s contested seats in that year&rsquo;s State Legislature row and leaves the seats-not-up estimate (<Code>LEG_SPECIALS_IN_TPL</Code>), unless the chamber held no regular election that year or the year is the first on a new map. The rule is <Code>scripts/specials/rule.py</Code>; every special and its status is listed on <Link href="/specials" className="underline underline-offset-2">Special Elections</Link>.</> },
        ]} />
      </Section>

      <Section id="strips" kicker="Steps 2–3" title="Incumbency and fundraising strips"
        lede="Each strip removes what the incumbent's party, or a money advantage, added to the margin — so what remains describes the seat, not the candidates' circumstances. The forecast adds incumbency back for 2026 from the same table.">
        <Constants rows={stripConstants()} />
      </Section>

      <Section id="fit" kicker="Step 4" title="The fit: environment, neutral point, incumbency"
        lede="One national environment number per year, the same in every state, and the Senate and Governor incumbency values are estimated together by Huber-weighted alternating least squares over the full eligible panel. The level of the whole scale is then pinned to a tied House vote.">
        <Formula lines={[
          "adj  = margin + fundraising strip + incumbency strip   ≈   lean(state) + E(year)",
          "row base weight = type weight for that kind of year / count(state, year, type)",
          `w    = base × min(1, HUBER_C / |residual|)                                 HUBER_C = ${G.HUBER_C}`,
          `E(y) = Σ w·(adj − lean) / Σ w  ×  n / (n + SPARSE_YEAR_K)                  SPARSE_YEAR_K = ${G.SPARSE_YEAR_K}`,
          "inc(office) = Σ w·sign·(margin + FF strip − lean − E) / Σ w               over incumbent-held Senate / Governor rows",
          "neutral: fit E(y) = c + s × House vote(y) over the even years, then  E ← E − c,  lean ← lean + c",
        ]} note={`${G.FIT_ITERATIONS} alternating rounds (converged by round 4). The base weight makes a state-year's House rows share the House weight instead of outvoting its single presidential row, so the fitted lean answers the same question TPL does. Only contested races enter the fit, so a seat with no opponent cannot move E. The fit runs on the fit window, ${TPL_FIT_FIRST_YEAR} to ${G.YEARS.at(-1)}; see the next block for the years before it.`} />
        <Block label="Fit window" meta={`TPL_FIT_WINDOW_YEARS = ${TPL_FIT_WINDOW_YEARS}`}>
          <P>The model holds results from {G.YEARS[0]}, but the lean of each state, the incumbency values and the neutral point are fitted on {TPL_FIT_FIRST_YEAR} to {G.YEARS.at(-1)} only. In the fit a state&rsquo;s lean is one number for the whole span, and over fourteen years states move too far for one number: fitted on every year from 2012, North Dakota&rsquo;s moved 4 points, Utah&rsquo;s and South Dakota&rsquo;s 3, and that number is what each race is checked against for the outlier weight. A year before the window ({G.YEARS.filter((y) => y < TPL_FIT_FIRST_YEAR).join(", ")}) takes no part in those estimates. It gets an environment of its own, the weighted mean of its races&rsquo; distance from the leans the window fitted (same Huber weight, same sparse-year shrink), and its rows then enter TPL at their recency weight like any other year&rsquo;s. Those early environments carry one known bias: they are measured against leans from a later period, so the average state&rsquo;s drift since then is inside them. It is common to every state and enters at about 2% of the weight.</P>
          <DataTable align="lrrr" maxWidth="max-w-2xl" head={["2024 predicted from years through 2022 (scripts/tplBacktest.ts)", "President", "Senate", "House"]} rows={[
            ["Years from 2016 (the model until 2026-12-08)", "2.22", "4.99", "3.33"],
            ["Years from 2012, fitted together", "2.32", "5.02", "3.56"],
            ["Years from 2012, fit window (adopted)", "2.29", "5.01", "3.46"],
          ]} caption="Mean error after one national shift is removed. On the conditional test below (same five target years, 2018 to 2026): Senate 4.39 / 4.42 / 4.30, Governor 7.54 / 7.14 / 7.10, House 4.64 / 4.64 / 4.64 in the same order." />
        </Block>
        <Block label="Fitted national environment E(year)" meta="identified from within-state changes, so which seats happen to be up cannot skew it">
          <DataTable align={"l" + "r".repeat(fit.years.length)} maxWidth="max-w-4xl" head={["", ...fit.years]} rows={[["E", ...fit.years.map((y) => <M key={y} v={fit.E[y]} />)]]}
            caption="After the neutral point is applied: E = 0 is a tied House vote, not the average of these years. Odd years get their own E from the VA / NJ / KY / LA / MS races, shrunk hard by the sparse-year factor." />
        </Block>
        {fit.neutral && (
          <Block label="Neutral point" meta={`TPL_NEUTRAL_ANCHOR = ${TPL_NEUTRAL_ANCHOR}`}>
            <P>The fit identifies lean + E only up to a constant: add any number to every E and take it from every lean and nothing changes. Left alone, E = 0 sits at the average of whatever years are in the model, so every lean moved when a wave year entered (adding 2026 moved the median state 1.7 points Democratic). The level is pinned instead to the national U.S. House vote with every seat contested: each uncontested or same-party seat is filled with its presidential margin on the lines it was run on plus that year&rsquo;s gap between House and presidential margins in the contested seats, at the state&rsquo;s median contested total vote. Every margin in this step is a share of the total vote (third parties in the denominator), the basis the presidential margins are on. That gap comes from contested seats only and no poll enters it, so nothing is circular.</P>
            <DataTable align={"l" + "r".repeat(fit.neutral.points.length)} maxWidth="max-w-3xl" head={["", ...fit.neutral.points.map((p) => p.year)]} rows={[
              ["House vote, every seat contested", ...fit.neutral.points.map((p) => <M key={p.year} v={p.housePv} />)],
              ["E(year)", ...fit.neutral.points.map((p) => <M key={p.year} v={p.E} />)],
            ]} caption={<>E = c + s × House vote, s = <N>{fit.neutral.slope.toFixed(2)}</N>: one point of House vote is {fit.neutral.slope.toFixed(2)} points of E. c, the E the fit gave a tied House vote, was <M v={fit.neutral.shift} digits={2} />; it is subtracted from every E and added to every lean, so every state, district and county moved by that amount together and no difference between two places changed.</>} />
          </Block>
        )}
        <Block label="No state elasticity" meta="removed 2026-11-19">
          <P>Until 2026-11-19 each state had an elasticity β*, a multiplier on E fitted with the lean and shrunk halfway to 1. It was removed after the 2026 review. A state&rsquo;s β fitted on the earlier years did not predict its β on the later years (correlation −0.17), the states with a higher β* did not swing more in 2026 (the swing&rsquo;s slope on β* ran between −5 and +5 against an implied −12), and a β*-scaled shift fitted the result worse than a uniform one in 19 of 27 office-years. Over six holdout rounds β = 1 scored 3.90 against 3.93.</P>
        </Block>
        <Constants rows={[
          { name: "HUBER_C", value: G.HUBER_C, basis: "decision", meaning: "Residual size (pts) beyond which a race is downweighted: every row in the fit, and in aggregation each statewide row and each whole House year (House rows carry no row-level factor: a packed district is not an outlier). This is what keeps Manchin, Scott and Hogan from dragging a state's lean.", source: "7 until 2026-11-20, then widened (user decision): with one national environment for every state, 7 also discounted states that swing more than the nation in a wave. Conditional test 7 → 15: Senate 4.43 → 4.45, Governor 7.60 → 7.55, House 4.65 → 4.65. The seat-level models (legislative and precinct districts) keep 7 as SEAT_HUBER_C." },
          { name: "SPARSE_YEAR_K", value: G.SPARSE_YEAR_K, basis: "designed", meaning: "E(y) shrink n/(n + K): reins in thin odd years.", source: "2–8 move the objective ≤ 0.01." },
          { name: "TPL_NEUTRAL_ANCHOR", value: TPL_NEUTRAL_ANCHOR, basis: "decision", meaning: "Where E = 0 sits: a tied every-seat-contested House vote (house-vote), or the average of the model's years (window, the behaviour until 2026-11-19).", source: "User decision 2026-11-19. Changes no difference between two places." },
          { name: "FIT_ITERATIONS", value: G.FIT_ITERATIONS, basis: "designed", meaning: "Alternating least-squares rounds." },
          { name: "TPL_FIT_WINDOW_YEARS", value: TPL_FIT_WINDOW_YEARS, basis: "decision", meaning: "Years before the anchor year that the fit (lean, E, incumbency, neutral point) is estimated on. Earlier years get an environment only.", source: "2026-12-08, with the 2012–2015 results: fitting on all fourteen years scored worse on both harnesses (table above). 10 reproduces the 2016–2026 fit exactly." },
        ]} />
      </Section>

      <Section id="aggregation" kicker="Steps 5–6" title="Robust weighting and aggregation">
        <Formula lines={[
          `aggWeight    = (imputed ? ${IMPUTED_RACE_WEIGHT} : 1) × min(1, HUBER_C / |NM − fitted lean|)         statewide rows (P, S, G, Leg)`,
          `aggWeight    = (imputed ? ${IMPUTED_HOUSE_ROW_WEIGHT} : 1) × total votes / mean House turnout that year     House rows — no row-level Huber; an imputed district keeps its share`,
          `aggWeight    = (imputed ? ${IMPUTED_LEG_ROW_WEIGHT} : 1) × Huber × row turnout / mean row turnout that year   State Legislature — one whole-chamber row; a second (unopposed, no gap available) shares the L weight on its electorate`,
          `aggWeight    = Huber × n / (n + ${G.STATEWIDE_ROW_K})         Statewide offices — one row averaging the year's n down-ballot statewide races`,
          "type NM      = aggWeight-weighted mean of the type's NMs that year",
          "House factor = min(1, HUBER_C / |House NM − fitted lean|)      one Huber check on the whole House year, applied to its type weight",
          "type factor  = Σ aggWeight / Σ turnout share (1 per row outside House and Legislature)      P, S, G, Leg: the rows' own discounts, applied to the type weight",
          "type weight  = RACE_TYPE_WEIGHTS in a presidential year, RACE_TYPE_WEIGHTS_MIDTERM in any other",
          "WRS(year)    = Σ type weight × type NM      base weights (each × its factor) redistributed among the types present",
          `year weight  ∝ ${(G.YEAR_WEIGHTS[2024] / G.YEAR_WEIGHTS[2025]).toFixed(2)}^(2026 − year) × coverage    coverage = Σ base type weights present that year (each × its factor)`,
          "TPL          = Σ normalized year weight × WRS",
        ]} note="A row's weight only acts against other rows of its office in the same year, and a state-year nearly always has one presidential, one Senate, one governor and one legislature row. So the Huber factor and the imputed discount are also applied to the office's weight in the year (the type factor): an outlier such as Scott in Vermont, or a Senate race imputed from the presidential vote, counts less against the other offices that year and, through coverage, against other years. Until 2026-11-19 they were not, and on a lone row both cancelled. Coverage is what stops a sparse odd year (one governor race) from dominating through redistribution. A year with no races drops out and the rest renormalize. House rows are turnout-weighted because the districts sum to the state: each district's result is a share of the state's House vote, and a packed D+60 seat is not an outlier. Row-level Huber on House rows handed every packed-map state's House aggregate to the party with more middling seats (Georgia 2024: R+10 against a turnout-weighted R+2 and a presidential NM of R+0.3), so the outlier check is applied once to the whole House year instead. An imputed House row is weighted by the turnout of the presidential result it borrows, not by its own depressed turnout." />
        <Block label="Race-type weights" meta="one set for presidential years, one for every other year">
          <DataTable align="lrr" maxWidth="max-w-lg" head={["Office", "Presidential year", "Midterm or odd year"]} rows={(["P", "H", "L", "S", "G", "X"] as const).map((t) => [TYPE_NAME[t], G.RACE_TYPE_WEIGHTS[t].toFixed(2), t === "P" ? "—" : G.RACE_TYPE_WEIGHTS_MIDTERM[t].toFixed(2)])}
            caption={<>Statewide offices (2026-12-19) is added to each set, not carved out of the others, and exists in State TPL only: see <a href="#statewide-offices" className="underline underline-offset-2">below</a>. The figures that follow describe the other five. Presidential set: calibrated (tplCalibrate), the knee of the presidential-weight curve; P .70 was proposed twice and declined, and the 2026 result took back the gain it promised. Midterm set (2026-11-19, a decision): a midterm is a down-ballot-only election, so its offices are weighed on their own terms. The set sums to the 0.40 the same offices carry in a presidential year, so a midterm year still counts 0.4 of a presidential one. Inside it the House and the State Legislature, each a whole-state vote with every seat filled, take more, and the two single-candidate statewide offices less. Over six holdout rounds the change is inside the noise (3.90 → 3.87), and no midterm set tested moved the score by more than 0.05.</>} />
        </Block>
        <Block label="Year weights" meta="recency only, before coverage">
          <DataTable align={"l" + "r".repeat(G.YEARS.length)} maxWidth="max-w-4xl" head={["", ...G.YEARS]} rows={[["weight", ...G.YEARS.map((y) => G.YEAR_WEIGHTS[y].toFixed(3))]]}
            caption="Geometric decay per year, anchored on 2026. Six-round holdout (2026-11-19): 0.50 3.93, 0.60 3.89, 0.75 3.93, 0.87 4.05, 1.00 4.24. Kept at 0.75." />
        </Block>
        <Constants rows={[
          { name: "IMPUTED_RACE_WEIGHT", value: IMPUTED_RACE_WEIGHT, basis: "designed", meaning: "An imputed statewide row is a lean borrowed from a presidential result, not an observation of its own.", source: "0.25–1.0 move the calibration objective ≤ 0.01." },
          { name: "IMPUTED_HOUSE_ROW_WEIGHT", value: IMPUTED_HOUSE_ROW_WEIGHT, basis: "decision", meaning: "An imputed House row is a turnout-weighted share of the state's House vote, so it keeps its full share; its value is the district's own presidential lean.", source: "0.5 → 1.0 costs 0.025 on the calibration objective; kept at 1 so the districts still sum to the state." },
          { name: "IMPUTED_LEG_ROW_WEIGHT", value: IMPUTED_LEG_ROW_WEIGHT, basis: "calibrated", meaning: "The State Legislature's unopposed pool keeps its full turnout share for the same reason a House seat does: it is that part of the chamber's electorate.", source: "2024 holdout, 2026-10-10: at 0.5 President 2.25 / Senate 4.89 / House 3.52 against 2.24 / 4.90 / 3.41 at 1 — no better on the two targets that improved, worse on the third." },
          { name: "LEG_NOT_UP_MODE", value: LEG_NOT_UP_MODE, basis: "calibrated", meaning: "How a staggered chamber's not-up seats are estimated: off (left out), flat (presidential margin + the contested seats' mean gap) or slope (the gap fitted on presidential lean).", source: <>Hidden-seat-class test, <a href="#not-up" className="underline underline-offset-2">below</a>.</> },
          { name: "LEG_UNOPPOSED_MODE", value: LEG_UNOPPOSED_MODE, basis: "decision", meaning: "How unopposed legislative seats enter: gap (presidential margin plus the contested seats' gap, in the chamber row, as the not-up seats do) or pres (presidential margin alone, as a separate row).", source: "User decision 2026-11-19, for consistency with the seats not up. Conditional test unchanged within 0.03; E(2026) D+9.5 → D+10.8 because the fit now sees whole chambers." },
          { name: "LEG_NOT_UP_SLOPE_K", value: LEG_NOT_UP_SLOPE_K, basis: "calibrated", meaning: "Shrinkage of the gap's slope: b × n / (n + k) on n contested seats, so a chamber with few contested races leans on the flat gap.", source: "Same test: k 5–10 best; k 0 and k ≥ 50 slightly worse." },
        ]} />
      </Section>

      <Section id="statewide-offices" kicker="Step 5b · since 2026-12-19" title="The Statewide offices row"
        lede={<>A state&rsquo;s down-ballot statewide races are low-profile contests decided mostly on party, and each is one more reading of how the whole state voted that year. They enter State TPL as one row per state and year, as the State Legislature does. {swRows.length} rows in {swStates} states, averaging {swRaces} races. Since 2026-12-20 County TPL has the same row at each county&rsquo;s own margins ({link("/analysis/internal-methodology/county-tpl", "County TPL")}); District TPL, the legislative-district model, the environment fit and WAR do not use it.</>}>
        <Formula lines={[
          "race margin   = R% − D% of the full total vote        a race without both a Democrat and a Republican, or a special election, is left out",
          "race NM       = margin + incumbency strip − E(year)     elected incumbent: the cycle's down-ballot figure · appointed incumbent: APPOINTED_INCUMBENCY_SHARE of it · no fundraising strip",
          "row NM        = mean of the year's race NMs",
          `row weight    = Huber vs the state's fitted lean × n / (n + ${G.STATEWIDE_ROW_K})      on n races`,
          `office weight = ${G.RACE_TYPE_WEIGHTS.X} in a presidential year, ${G.RACE_TYPE_WEIGHTS_MIDTERM.X} in any other, × row weight`,
        ]} note="The lean stays one number. A state whose down-ballot races run steadily more Democratic or more Republican than its presidential vote is not given a separate down-ballot lean (user decision 2026-12-19): that gap is part of what the single lean averages." />
        <Block label="Down-ballot incumbency" meta="estimated from the races, per election cycle">
          <DataTable align={"l" + "r".repeat(statewideIncumbencyByCycle().length)} maxWidth="max-w-3xl" head={["Cycle", ...statewideIncumbencyByCycle().map((c) => c.cycle)]} rows={[["points", ...statewideIncumbencyByCycle().map((c) => c.pts.toFixed(1))]]}
            caption="The median, over elected incumbents, of how much better the incumbent's party did than the average open seat of the same state and year. A median because the advantage varies a great deal: most incumbents run a few points ahead and a few run 25 or more, and a least-squares fit (the first version) let those few set the figure, 11.5 for 2014 against a median of 8.8. It is still one national figure per cycle, so it over-strips a state whose incumbents carry little personal vote (Georgia 2014: its incumbents ran 1 to 6 points ahead of its one open seat) and under-strips one where they carry a lot. Using each state-year's own gap was tested and did not score better, because that gap usually rests on one open seat. A cycle is an even year and the odd year after it. Each cycle's figure is shrunk toward the figure of every cycle up to it and uses nothing later, so an old row does not move when a new year is added. Who held each office going into each race was researched for all 900 races on file (data-entry/statewide/statewide_incumbents.csv). Appointed incumbents measured 0.4 points over 42 races, which is why they are stripped like an open seat." />
        </Block>
        {gaRow && (
          <Block label="Georgia 2026" meta={`${gaRow.statewideRaces?.length ?? 0} races`}>
            <DataTable align="llrrr" maxWidth="max-w-3xl" head={["Office", "Incumbent", "Result", "Strip", "Without incumbent"]}
              rows={[
                ...(gaRow.statewideRaces ?? []).map((x) => [x.label, x.incumbent === "Open" ? "open" : `${x.incumbent}${x.appointed ? " (appointed)" : ""}`, <M key="m" v={x.margin} />, x.incumbencyPts ? signed(x.incumbencyPts) : "—", <M key="n" v={x.margin + x.incumbencyPts} />]),
                ["Row (average)", "", <M key="m" v={gaRow.rawMargin} />, signed(gaRow.incumbencyPts ?? 0), <M key="n" v={(gaRow.rawMargin ?? 0) + (gaRow.incumbencyPts ?? 0)} />],
              ]}
              caption={`The row enters 2026 at weight ${gaRow.aggWeight.toFixed(2)}, with the year's environment still to be removed.`} />
          </Block>
        )}
        <Block label="Why it was added" meta="scripts/statewideTplTest.ts">
          <DataTable align="lrrr" maxWidth="max-w-2xl" head={["Test", "Without the row", "With it", "Index"]} rows={[
            ["Next year, environment given: Senate", "5.66", "5.58", ""],
            ["Next year, environment given: governor", "9.68", "9.58", ""],
            ["Next year, environment given: president", "3.69", "3.78", ""],
            ["Next year, all five offices", "", "", "99.8"],
            ["Same year, one office held out: midterm and odd years", "", "", "92.1"],
            ["Same year, one office held out: presidential years", "", "", "98.0"],
          ]}
            caption="Mean miss in points; index 100 = the model without the row. The lean as of the year before predicts the next year about as well either way (the row beats the old model in 73% of state resamples, which is not a clear win). The case for the row is the second test: within one state and year, blend every office but one at the model's weights and see how close the blend lands to the office held out. With the row in the blend it lands about 8% closer in midterm and odd years, where there is no presidential race to anchor the year, and 2% closer in presidential years. In presidential years the House, legislature and governor readings improve and the presidential one gets worse (4.46 to about 4.6), which is why the presidential-year weight is the smaller. The row sits closest to the State Legislature (average gap 4.0 points) and farthest from President (7.1)." />
        </Block>
        <Constants rows={[
          { name: "RACE_TYPE_WEIGHTS.X · _MIDTERM.X", value: `${G.RACE_TYPE_WEIGHTS.X} · ${G.RACE_TYPE_WEIGHTS_MIDTERM.X}`, basis: "calibrated", meaning: "The row's office weight in a presidential year and in any other year, before the row weight.", source: "Next-year test flat from 0.05 to 0.20 in either set; same-year test best near 0.15–0.20 outside presidential years." },
          { name: "STATEWIDE_ROW_K", value: G.STATEWIDE_ROW_K, basis: "calibrated", meaning: "Row weight n / (n + k): one race 0.33, three 0.60, nine 0.82.", source: "k 0–8 all within 0.15 on the index; 2 best. A single race is mixed in the same-year test, two or more help." },
          { name: "STATEWIDE_INC_SHRINK_N", value: G.STATEWIDE_INC_SHRINK_N, basis: "designed", meaning: "A cycle's incumbency figure is weighted n / (n + this) against the figure of every cycle up to it, on n incumbent races.", source: "Not tuned." },
        ]} />
        <Defs items={[
          { term: "Tested and not adopted", def: "Using the row as the yardstick for that year's outlier checks on the other offices (index 99.3, but it moved Vermont 3.9 points and Wyoming 2.4 on thin evidence); adding the races to the environment fit (100.1, no gain); the median of the races in place of the mean (99.9); removing each state's own average down-ballot gap before the row enters (100.0, and against the single-lean decision)." },
          { term: "Effect on adoption", def: "Median state moves 0.12 points; the largest are Vermont 0.99 and Wyoming 0.94 toward Republicans, Louisiana 0.67, and Alabama 0.39 and Indiana 0.37 toward Democrats. Six states have no such races and do not move. The environment fit and every district, county and legislative-district lean's own rows are unchanged." },
        ]} />
      </Section>

      <Section id="example" kicker="Worked example · live" title={`${oh.name}`}
        lede={<>One race taken through the strips, then the state&rsquo;s year aggregation. Full ledger: {link("/model/oh", "Ohio State TPL")}.</>}>
        <Block label={`${exRace.year} ${exRace.race}`} meta={`${exRace.repCandidate ?? ""} (R) vs ${exRace.demCandidate ?? ""} (D)`}>
          <Ledger lines={raceLedger(exRace)} />
        </Block>
        <Block label="Year aggregation"><YearTable aggs={oh.calc.yearAggregations} /></Block>
        <Ledger lines={[
          { label: "State TPL", value: <M v={oh.calc.tpl} />, total: true },
          { op: "", label: "Median state", value: <M v={median} /> },
          { op: "=", label: "Centered TPL", note: "TPL − median", value: <M v={oh.calc.tpl - median} />, total: true },
        ]} />
      </Section>

      <Section id="not-up" kicker={`Hidden seat classes · generated ${STATE_LEG_NOT_UP_VALIDATION.generatedAt}`} title="Seats not up for election"
        lede={<>A staggered chamber puts a different half (or third) of its seats on the ballot each cycle, and the seats up one year can lean several points either way of the chamber. The State Legislature row adds the seats that sat out as estimates, carried in that year&rsquo;s own environment.</>}>
        <Formula lines={[
          "gap_j        = legislative margin − presidential margin           each contested seat up, on the lines it was run on",
          "a, b         = vote-weighted fit of gap_j = a + b·(P_j − P̄)          P̄ = the contested seats' vote-weighted mean presidential margin",
          `seat estimate = P_i + a + b·n/(n + ${LEG_NOT_UP_SLOPE_K})·(clamp(P_i) − P̄)    each seat not up; clamp = the range of P_j the fit saw`,
          "weight       = the seat's presidential votes × the chamber's legislative/presidential turnout ratio",
          "row          = contested seats' votes + not-up estimates + unopposed estimates, combined on those weights",
        ]} note={`The unopposed seats are estimated by the same formula from the same fit (${LEG_UNOPPOSED_MODE === "gap" ? "since 2026-11-19" : "switched off"}); the test below covers the not-up case only, where the hidden seats are an arbitrary half. An unopposed seat is not arbitrary (nobody chose to challenge it), so the gap may understate how far it runs toward its holder. A chamber with fewer than 5 contested seats borrows the other chamber's gap that year. Which seats were not up: a staggered chamber's districts with no results row, except a seat whose last regular election was that year (an unprinted unopposed race, imputed as unopposed instead). Live setting: ${LEG_NOT_UP_MODE}.`} />
        <DataTable align="lrrrr" maxWidth="max-w-3xl" head={["Estimator", "Alternate: hidden half", "Alternate: full row", "Random: hidden half", "Random: full row"]}
          rows={STATE_LEG_NOT_UP_VALIDATION.rows.map((r) => [r.estimator === STATE_LEG_NOT_UP_VALIDATION.live ? <N key="e">{r.estimator}</N> : r.estimator, r.alternateHalf.toFixed(2), r.alternateRow.toFixed(2), r.randomHalf.toFixed(2), r.randomRow.toFixed(2)])}
          caption={`MAE in margin points over ${STATE_LEG_NOT_UP_VALIDATION.chamberYears} chamber-years that elected every seat at once: each is split into two classes (alternate districts, and 20 random halves), and one half's contested seats are estimated from the other's. "none" is the row before this term — the hidden half assumed to vote like the visible one.`} />
      </Section>

      <Section id="validation" kicker={`Conditional test · generated ${TPL_VALIDATION.generatedAt}`} title="Validation"
        lede="TPL is a measurement of a place, not a forecast, and it makes one predictive claim: given the year's environment and the race's own terms, the lean supplies the rest. So that is the test. Every eligible Senate, governor and House race of each year is taken apart as lean + environment + incumbency + money + candidate record + leftover, with the lean built from earlier years only and the environment supplied exactly (one number per office and year, so no forecast of the year is on trial). The figure is the mean leftover in points.">
        <DataTable align="llrrrrrr" maxWidth="max-w-5xl" head={["Year", "Office", "Races", "Environment supplied", "TPL alone", "TPL + race terms", "Last pres. alone", "Last pres. + race terms"]}
          rows={[
            ...TPL_VALIDATION.rows.map((r) => [r.year, r.office, r.n, <M key="e" v={r.environment} />, r.tplAlone.toFixed(2), r.tplFull <= r.presFull ? <N key="t">{r.tplFull.toFixed(2)}</N> : r.tplFull.toFixed(2), r.presAlone.toFixed(2), r.presFull < r.tplFull ? <N key="p">{r.presFull.toFixed(2)}</N> : r.presFull.toFixed(2)]),
            ...TPL_VALIDATION.pooled.map((p) => [`All ${p.years}`, p.office, p.n, "", p.tplAlone.toFixed(2), <N key="t">{p.tplFull.toFixed(2)}</N>, p.presAlone.toFixed(2), p.presFull.toFixed(2)]),
          ]}
          caption={<>The last two columns run the same equation with the most recent presidential margin, on the lines the race was run on, in place of TPL: the fair form of &ldquo;a presidential margin does the same job&rdquo;. Bold marks the lower of the two full equations. House races are scored district by district: 2016, 2018 and 2020 on the maps of the day, 2022 and 2024 only where the lines were not redrawn afterwards, 2026 everywhere. The 2016 lean rests on 2012 to 2015 alone (one presidential year), which is why its leftovers are the largest. Until 2026-12-08 the table started in 2018 and its 2018 lean rested on 2016 and 2017. 2026 uses the counts as they stand. Race terms are the forecast&rsquo;s own (incumbency, money, candidate record), each built without the year being scored. This table replaced the 2024 holdout on 2026-11-19: that table gave TPL no environment beyond one national shift and no race terms, which tested it as a forecast, and it set a lean with incumbency removed against margins that still contained it.</>} />
      </Section>

      <Section id="limits" kicker="Open items" title="Known limitations">
        <Defs items={[
          { term: "State Legislature pools", def: "A district with no presidential figure on its lines (New Hampshire's floterials, a key the boundary data lacks) is skipped rather than guessed; the environment fit still sees only the contested pool, since imputed rows never enter it." },
          { term: "House incumbency", def: "Fixed, not fitted, in this state-anchored fit." },
          { term: "2026 is provisional", def: "The 2026 rows are the counts as fetched, not certified results, and several states were short of their expected vote. Every number moves again when the results are final. County TPL has no 2026 rows yet: the county files stop at 2025." },
          { term: "No national TPL", def: "The model is built state-up; the median state is the stand-in for a typical state. The neutral point is defined on the House vote, so the vote-weighted mean of the state TPLs is close to zero but is not forced to be." },
        ]} />
      </Section>

      <Section id="files" kicker="Reference" title="Code and commands">
        <Block label="Constant index" meta="every key of TPL_GLOBAL_CONSTANTS, and where it is documented">
          <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs">
            {Object.entries(DOCUMENTED_IN).map(([name, where]) => <Link key={name} href={`/analysis/internal-methodology/${where}`} className="hover:underline"><Code>{name}</Code></Link>)}
          </div>
        </Block>
        <FilesAndCommands files={[
          { path: "lib/tplCompute.ts", role: "generateRaceList, getRawMargin, getTplFit, calculateStateModel, aggregateYears." },
          { path: "lib/tpl2026Inputs.ts ← scripts/buildTplInputs2026.ts", role: "The 2026 rows, from the results CSVs, until 2026 is certified and merged into the historical files." },
          { path: "data/tplModelData.ts", role: "TPL_GLOBAL_CONSTANTS with calibration provenance." },
          { path: "data/raceEligibility.ts", role: "classifyEligibility, ALIGNED_INDEPENDENTS, the Louisiana jungle rule." },
          { path: "data/laHouseNovemberPartyVote.ts", role: "Louisiana House November party totals by district, 2012–2024, for the seats decided in November; a seat that went to a runoff has no row and is read from its runoff (scripts/build-la-house-november-party-vote.py)." },
          { path: "data/fundraisingData.ts ← data-entry/fundraising_2016_2026.csv", role: "Receipts behind the fundraising strip." },
          { path: "components/TplModelPage.tsx", role: "The ledger UI on the TPL tab." },
          { path: "docs/TPL_MODEL_SPEC.md", role: "Long-form design history." },
        ]} commands={[
          { cmd: "npx tsx --conditions=react-server scripts/forwardBacktest.ts --conditional --emit", does: "The conditional test; regenerates the Validation table." },
          { cmd: "npm run tpl-inputs-2026", does: "Rebuilds the 2026 rows (data/generated/tpl-inputs-2026.json) from the results CSVs. Part of prebuild / predev; rerun after a results refresh." },
          { cmd: "npx tsx --conditions=react-server scripts/tplReview2026.ts --ext --design", does: "Six-round leakage-free holdout (2016–2026) for decay, type weights, Huber, strips and the midterm weight set." },
          { cmd: "npx tsx --conditions=react-server scripts/tplBacktest.ts", does: "Tracking holdout with acceptance test against recorded reference values. Re-baseline them after an intentional change." },
          { cmd: "npx tsx --conditions=react-server scripts/stateLegNotUpBacktest.ts --emit", does: "Hidden-seat-class test of the not-up seat estimate; regenerates the Seats-not-up table." },
          { cmd: "npx tsx scripts/tplCalibrate.ts --baseline", does: "Leakage-free objective for decay, type weights, Huber, shrinkage and imputed weight." },
          { cmd: "npx tsx --conditions=react-server scripts/tplBacktest.ts --matrix · --fit", does: "Cross-office predictiveness matrix; fitted E by year." },
        ]} />
      </Section>
    </>
  );
}

// ── District TPL ─────────────────────────────────────────────────────────────

export function DistrictTplMethodology() {
  const ids = Object.keys(districtPresidentialData);
  const calcs = ids.map((id) => ({ id, calc: calculateDistrictModel(id) }));
  const houseRows = calcs.flatMap((c) => c.calc.races.filter((r) => r.raceType === "H"));
  const moved = houseRows.filter((r) => r.boundaryShift != null && Math.abs(r.boundaryShift) >= 0.5);
  const presOnly = calcs.filter((c) => !c.calc.races.some((r) => r.raceType === "H")).length;
  const tpls = calcs.map((c) => c.calc.tpl).sort((a, b) => a - b);
  const median = tpls.length % 2 ? tpls[(tpls.length - 1) / 2] : (tpls[tpls.length / 2 - 1] + tpls[tpls.length / 2]) / 2;
  const nc14 = calcs.find((c) => c.id === "3714") ?? calcs[0];
  const exRace = nc14.calc.races.find((r) => r.raceType === "H" && r.year === 2022) ?? nc14.calc.races.find((r) => r.raceType === "H");
  const exName = houseData.find((r) => parseInt(r.id, 10).toString() === nc14.id)?.name ?? nc14.id;
  const K = G.BS_WEIGHT_K;

  return (
    <>
      <Section id="overview" kicker="District TPL" title="A district's lean, on the 2026 lines"
        lede={<>District TPL runs the {link("/analysis/internal-methodology/state-tpl", "State TPL")} pipeline at district level: the same additive strips, the same national environment, the same decay and coverage, so district and state leans sit on one scale. Its inputs are the district&rsquo;s presidential results re-aggregated onto the 2026 map, plus every House race from {G.YEARS[0]} to 2026, the earlier ones relocated onto today&rsquo;s lines. 2026 is in on the counts as they stand. The {link("/analysis/internal-methodology/forecast", "2026 House forecast")} started from the lean as it stood before the election.</>}>
        <Formula lines={[
          "President rows (2012 est. · 2016 · 2020 · 2024, on 2026 lines):   NM = Raw − E(year)",
          "House rows (2012–2026):                               NM = Raw + incumbency strip + fundraising strip + BS − E(year)",
          `District TPL = the State TPL aggregation over those rows   (presidential year P ${G.RACE_TYPE_WEIGHTS.P} / H ${G.RACE_TYPE_WEIGHTS.H} redistributed, midterm H ${G.RACE_TYPE_WEIGHTS_MIDTERM.H}; year decay ${(G.YEAR_WEIGHTS[2024] / G.YEAR_WEIGHTS[2025]).toFixed(2)} × coverage)`,
          "Centered     = TPL − median of the 435 district TPLs",
        ]} />
        <DataTable align="lr" maxWidth="max-w-md" head={["Now", ""]} rows={[
          ["Districts", calcs.length],
          ["House rows used", houseRows.length.toLocaleString()],
          ["…relocated across a redraw (|shift| ≥ 0.5)", moved.length.toLocaleString()],
          ["Presidential-only districts", presOnly],
          ["Median district TPL", <M key="m" v={median} />],
        ]} />
      </Section>

      <Section id="differences" kicker="Against State TPL" title="What differs">
        <Defs items={[
          { term: "Inputs", def: "President and House only. Senate, Governor and State Legislature results are not available by congressional district." },
          { term: "Ineligible House races", def: "Skipped, not imputed: the presidential rows already carry the district's lean, so imputing from them would count it twice." },
          { term: "Environment", def: "The national E(year), the same in every district. There is no state or district elasticity (removed 2026-11-19)." },
          { term: "No row weights", def: "A district-year holds one presidential row and at most one House row, and the year's value is a mean within each office before the offices are blended, so a weight on a single row cancels. Until 2026-11-19 the code computed an outlier (Huber) factor and a boundary weight per row and this page described them as active; they never reached the number. Applied as described they scored worse on 2026 (4.56 against 4.50), so they were removed, not repaired." },
          { term: "Appointed incumbents", def: "Not distinguished at district level; a House incumbent always gets the full strip." },
          { term: "Presidential data", def: <>2016, 2020 and 2024 presidential votes re-aggregated to the 2026 boundaries (<Code>lib/districtPresidentialData.ts</Code>), full-total-vote basis. Verified on the new maps of all ten redrawn states.</> },
          { term: "2012 president", def: <>An estimate (<Code>data/districtPres2012.ts</Code>): no precinct file covers 2012, so the 2016 margin on today&rsquo;s lines is moved by the 2012 to 2016 swing of the district&rsquo;s counties, each county piece weighted by its share of the district and its 2016 vote. A one-district state takes its statewide result. Run where the answer is known, the same method gave 2016 from 2020 with a mean error of 1.3 points (median 0.7, worst 11.8 in CA-52) and 2020 from 2024 with 1.1 (median 0.5); the large misses are districts inside one big, divided county (Los Angeles, San Diego, Harris, Cook). The row carries about 2% of a 2026 row&rsquo;s weight.</> },
        ]} />
      </Section>

      <Section id="boundary" kicker="Step 3b" title="Boundary shift"
        lede="A House margin is a fact about the map that race was run on; District TPL is a property of the 2026 map. Rebuilding an old race on new lines is impossible even in principle — today's NC-14 is assembled from pieces of three 2022 districts, each of which held a different contest. So the race is relocated instead, by the presidential difference between the two maps.">
        <Formula lines={[
          "shift  = pres_P(lines used in year Y) − pres_P(2026 lines)        same election P, two maps",
          "BS pts = −shift",
          `weight = 1 / (1 + (|shift| / BS_WEIGHT_K)²)                        BS_WEIGHT_K = ${K}      candidate table only`,
        ]} note="P is the presidential election contemporaneous with the map; a midterm uses both neighbours weighted by distance (2018 = ½·2016 + ½·2020). Each term is a same-election, two-map difference, so no election-to-election trend leaks in. A 2012 or 2014 race was run on the 2012 map: its shift uses 2012 president on that map against the 2012 estimate on today's lines, and for 2014 also 2016 president on the 2016 map, which is the 2014 map everywhere but Florida, North Carolina and Virginia (there the 2016 neighbour drops out)." />
        <P>What transfers is performance relative to the presidential baseline, not the margin: &ldquo;ran a point behind the top of the ticket&rdquo; carries over, &ldquo;won by 15&rdquo; does not. The uniform shift assumes that relative performance is constant across the district&rsquo;s territory, which is weakest exactly where the shift is largest. The weight below expresses that, but it acts only in the {link("/analysis/internal-methodology/war", "candidate table")}, where each relocated race is a row of its own. It does not change District TPL: the House row is the only one of its office in its year, so its weight cancels.</P>
        <DataTable align="rr" maxWidth="max-w-xs" head={["|shift| (pts)", "Weight"]} rows={[0, 2, 5, 10, 20, 32].map((s) => [s, (1 / (1 + (s / K) ** 2)).toFixed(2)])} />
        <Constants rows={[{ name: "BS_WEIGHT_K", value: K, basis: "designed", meaning: "Shift (pts) at which a relocated race counts half in the candidate table. No effect on District TPL.", source: "Designed. Tested on the 2026 House results as a District TPL weight (K 3 to 40): every setting scored worse than no weight." }]} />
        <Defs items={[{ term: "Old-lines presidential data", def: <><Code>lib/presByBoundaryVintage.ts</Code>, per map and presidential year. Two cells had no published source and were built from precinct returns: 2020 president on North Carolina&rsquo;s 2018 map, and 2024 president on the 2022 maps of AL / GA / LA / NC / NY. A neighbour missing on the old map drops out and the rest renormalize.</> }]} />
      </Section>

      <Section id="strips" kicker="Shared with State TPL" title="Strips and constants">
        <Constants rows={stripConstants().filter((c) => c.name !== "APPOINTED_INCUMBENCY_SHARE")} />
        <P>Environment E(year), its neutral point, year decay and type weights are exactly those documented under {link("/analysis/internal-methodology/state-tpl#fit", "State TPL")}. With only President and House present, the base weights P {G.RACE_TYPE_WEIGHTS.P} / H {G.RACE_TYPE_WEIGHTS.H} redistribute to {pct(G.RACE_TYPE_WEIGHTS.P / (G.RACE_TYPE_WEIGHTS.P + G.RACE_TYPE_WEIGHTS.H))} / {pct(G.RACE_TYPE_WEIGHTS.H / (G.RACE_TYPE_WEIGHTS.P + G.RACE_TYPE_WEIGHTS.H))} in a presidential year, and a midterm year is House alone at coverage {G.RACE_TYPE_WEIGHTS_MIDTERM.H}.</P>
      </Section>

      {exRace && (
        <Section id="example" kicker="Worked example · live" title={exName}
          lede={<>The most heavily relocated seat on the map. Full ledger: {link("/model#districts", "District TPL")}.</>}>
          <Block label={`${exRace.year} House`} meta={`${exRace.repCandidate ?? ""} (R) vs ${exRace.demCandidate ?? ""} (D)`}><Ledger lines={raceLedger(exRace, { bs: true })} /></Block>
          <Block label="Year aggregation"><YearTable aggs={nc14.calc.yearAggregations} /></Block>
          <Ledger lines={[{ label: "District TPL", value: <M v={nc14.calc.tpl} />, total: true }, { op: "=", label: "Centered", note: "− median district", value: <M v={nc14.calc.tpl - median} />, total: true }]} />
        </Section>
      )}

      <Section id="limits" kicker="Open items" title="Known limitations">
        <Defs items={[
          { term: "District holdout", def: "2026 was the first district-level test: with the 2026 environment supplied, the lean as locked left 4.34 points in a typical contested seat against 4.97 for the 2024 presidential margin alone (415 seats). The conditional test on the State TPL tab now scores House races district by district every year." },
          { term: "Self-influence", def: <>A member&rsquo;s own House margins feed their district&rsquo;s TPL, which slightly shrinks House {link("/analysis/internal-methodology/war", "WAR")}.</> },
          { term: "Uniform-shift assumption", def: "Home-county overperformance does not transfer to voters a member never represented." },
        ]} />
      </Section>

      <Section id="files" kicker="Reference" title="Code and commands">
        <FilesAndCommands files={[
          { path: "lib/tplCompute.ts", role: "calculateDistrictModel, boundaryStripFor, presInterpWeights." },
          { path: "lib/districtPresidentialData.ts", role: "President by district on 2026 lines." },
          { path: "lib/presByBoundaryVintage.ts", role: "President by district on each earlier map." },
          { path: "lib/redistrictingCalendar.ts · houseDistrictInfo", role: "Which map each House year was run on." },
        ]} commands={[
          { cmd: "npx tsx scripts/forwardBacktest.ts --env struct --emit", does: "The House rows of the forward backtest are the working check on District TPL." },
          { cmd: "python3 scripts/build-pres-on-old-lines-from-precincts.py", does: "Rebuilds the precinct-derived old-lines cells." },
        ]} />
      </Section>
    </>
  );
}

// ── County TPL ───────────────────────────────────────────────────────────────

export function CountyTplMethodology() {
  const fips = "39049";
  const calc = calculateCountyModel(fips);
  const exRace = calc?.races.find((r) => r.race === "Senate" && r.year === 2022) ?? calc?.races.find((r) => r.NM != null);
  const stateTpl = calculateStateModel("OH", "Ohio").tpl;

  return (
    <>
      <Section id="overview" kicker="County TPL" title="The state pipeline, measured in one county"
        lede={<>County TPL takes the same rows the {link("/analysis/internal-methodology/state-tpl", "State TPL")} uses (President, Senate, Governor, House, State Legislature and Statewide offices, the last two since 2026-12-20) and reads them at county granularity. Every formula, strip and weight is the shared code path, so a change to the state model changes every county with it. It appears on each county page (Historical → a county) and feeds no forecast.</>}>
        <Formula lines={[
          "NM         = county Adjusted margin + incumbency strip + fundraising strip − E(year)",
          "anchor     = the State TPL aggregation over the county's President, Senate and Governor rows",
          "County TPL = the State TPL aggregation over all the county's rows, each House and State Legislature year × min(1, HUBER_C / |NM − anchor|)",
        ]} />
      </Section>

      <Section id="differences" kicker="Against State TPL" title="What differs">
        <Defs items={[
          { term: "President, Senate, Governor", def: "Genuinely the same statewide race, so the incumbent, the appointed flag and the candidates' receipts are inherited from the state's race list. Only the margin is the county's own." },
          { term: "House", def: "A county's House figure is a same-year aggregate across every district touching it. Since 2026-11-27 each contested district's piece takes out that race's incumbency (the House district TPL's fixed value) and fundraising strip, weighted by the piece's share of the county's House vote (data-entry/house_district_county_results*.csv; COUNTY_HOUSE_STRIPS); before, a House row carried no terms. On the county test (scripts/countyTplValidation.ts) the mean leftover fell from 3.55 to 3.45. A year counts as ineligible — and is imputed like any other — when one party drew no votes in the county (an unopposed race); a county split between a contested and an unopposed district stays eligible, since the aggregate has no per-district breakdown." },
          { term: "State Legislature", def: "Since 2026-12-20 (user decision: parity with State TPL), one row per county and year, both chambers together as the state's row pools them. Since 2026-12-31 (user decision) the votes are the standard's county results of each regular legislative race (and a special on the general's ballot) in its deciding round: a race is contested when a Democrat and a Republican both drew more than a write-in-scale share and no nominee is on both lines; a multi-member race with unequal slates counts each party's average nominee; seats elected by position are separate races. The precinct returns (each precinct of the 2024 layer placed whole in its county) give only the unopposed part's own presidential margin and the contested seats' incumbency and money terms; where they do not reach a county-year, the unopposed part takes the county's presidential margin (nearest presidential year) and no seat terms are taken off. Before, the votes too were precinct sums. The part of the county in seats with a Democrat and a Republican counts at its own margin, less each contributing seat's incumbency (the legislative figure, 2.3 pts) and money term, in proportion to its share of the county's vote (State TPL's row takes none off; at county level one or two seats can make the whole row, and taking them off tested better). The part in unopposed seats is estimated as State TPL estimates an unopposed seat: that part's presidential margin plus the gap the state's contested seats in the chamber ran from theirs that year (chamber-margins.json; a chamber with fewer than five contested seats has no gap, and the part keeps its presidential margin and that year's environment). Seats not up in a staggered senate are left out: the House covers the county. Full weight; the year is Huber-checked against the county's statewide lean as a House year is. Built ahead of time by scripts/buildCountyTplRows.ts (prebuild) into data/generated/county-tpl-rows.json, since no server bundle may carry the precinct files or the county tables. Before, County TPL had no legislature row." },
          { term: "Statewide offices", def: "Since 2026-12-20, State TPL's Statewide offices row read at county level: each of the year's Democrat-v-Republican down-ballot races at the county's own margin (data-entry/statewide/statewide_county_results.csv), less the race's incumbency strip from the state row, averaged; weight n / (n + STATEWIDE_ROW_K) on the races the county has. Not Huber-checked, like the county's other statewide rows." },
          { term: "Test of the two rows", def: "scripts/countyTplValidation.ts, mean |leftover| by county / vote-weighted. Forward (lean from earlier years predicting each later President, Senate and Governor race, one environment per state race): before 3.773 / 4.547; with the legislature row 3.732 / 4.519; with both 3.752 / 4.579. Same-year (one office held out, predicted from the year's other rows): before 4.259 / 5.009; legislature 3.825 / 4.266; both 3.550 / 3.918. The statewide row costs a little forward and gains a lot within the year, the same split State TPL's row showed; adopted on the same grounds. County leans move a median 0.43 points (90th percentile 1.29)." },
          { term: "Imputation", def: `An ineligible race (statewide, or an unopposed House year) is imputed from the COUNTY'S nearest presidential result, at weight ${IMPUTED_RACE_WEIGHT}, stripping the source year's environment.` },
          { term: "Huber: House years only, against the county's own lean", def: `No statewide row is Huber-weighted: a county sitting far from its STATE's lean is not an outlier, it is a county. Each House year is checked as a whole instead, as in the state model, but against the county's own statewide lean (its President, Senate and Governor rows aggregated alone): the year's House weight × min(1, ${G.HUBER_C} / |House NM − that lean|). A county's House vote carries its local candidates — Cuellar won Zapata County, TX by D+34 in 2024 as Trump carried it by R+22 — and before House rows carried candidate terms that gap entered at full weight; the check stays as a guard for what the terms do not explain. A county with no statewide rows keeps its House years unchecked.` },
          { term: "Environment", def: "The national E(year), the same everywhere. No state or county elasticity." },
          { term: "2026", def: "In County TPL from 2026-11-25, through the same overlay as the state model (npm run tpl-inputs-2026 → data/generated/tpl-inputs-2026.json, `counties`). The county rows come from the official-results county files (data-entry/results-2026/), party sums on the counts as they stand; the county data files themselves still stop at 2025. A county the source has no row for gets no 2026 row (Le Flore OK and St. Joseph IN on 2026-11-25). Alaska's Chugach and Copper River census areas are summed into Valdez-Cordova, the unit the county data uses. A statewide race the state model imputes (an independent in the Democratic slot: Idaho, Montana, Nebraska, South Dakota Senate) is imputed here from the county's presidential vote." },
          { term: "House, 2026", def: "2026 has each county's vote by district, so its House row sums only the districts the state model counts as a Democrat-against-Republican race. Same-party finals, unopposed seats and AK-01 (a nonpartisan runner-up) are left out of the sum; a county with no other piece is imputed, with the class of its largest piece. CA-06 counts Kevin Kiley, on the ballot with no party, as its Republican, as the state model does. Earlier years keep the whole-county sum." },
          { term: "Senate specials", def: "Special-election results live in a separate bucket of the county Senate data, so a regular and a special in one year each read their own margin." },
          { term: "No data", def: "Alaska (no county equivalents report results) has no rows; the county page says so rather than showing a fabricated EVEN. Kalawao County, HI has no presidential or statewide results of its own; since 2026-12-20 its one legislative precinct (Kalaupapa) gives it a State Legislature row, which is most of its TPL." },
          { term: "Baseline for comparison", def: <>There is no national TPL; the county page compares against the median state TPL (<M v={getMedianStateTpl()} />).</> },
        ]} />
      </Section>

      {calc && exRace && (
        <Section id="example" kicker="Worked example · live" title="Franklin County, Ohio"
          lede={<>County page: {link(countyHref(fips), "Franklin County")}.</>}>
          <Block label={`${exRace.year} ${exRace.race}`} meta="county margin, statewide strips"><Ledger lines={raceLedger(exRace)} /></Block>
          <Block label="Year aggregation"><YearTable aggs={calc.yearAggregations} /></Block>
          <Ledger lines={[{ label: "County TPL", value: <M v={calc.tpl} />, total: true }, { op: "", label: "Ohio State TPL", value: <M v={stateTpl} /> }]} />
        </Section>
      )}

      <Section id="shared" kicker="Shared with State TPL" title="Strips and constants">
        <Constants rows={stripConstants()} />
        <P>Eligibility, E(year), race-type weights, year decay and coverage are exactly those documented under {link("/analysis/internal-methodology/state-tpl", "State TPL")}.</P>
      </Section>

      <Section id="files" kicker="Reference" title="Code and commands">
        <FilesAndCommands files={[
          { path: "lib/tplCompute.ts", role: "calculateCountyModel, generateCountyRaceList, getCountyHistoricalMargins, countyRowToComputed." },
          { path: "lib/countyLegRows.ts", role: "The State Legislature and Statewide offices rows from the standard's legislative and statewide county results, with the precinct returns for the unopposed part's presidential margin and the seats' terms (build time only)." },
          { path: "lib/countyTplRows.ts", role: "Serves data/generated/county-tpl-rows.json to the model." },
          { path: "data/county{Presidential,Senate,Governor,House}Data.ts", role: "County margins, keyed by 5-digit FIPS." },
          { path: "components/CountyTplCard.tsx", role: "The ledger on each county page." },
        ]} commands={[
          { cmd: "npm run county-tpl-rows", does: "Rebuild data/generated/county-tpl-rows.json (prebuild / predev; --check compares with a fresh build). Run after the precinct returns, the statewide county results or the state-leg results change." },
          { cmd: "npx tsx --conditions=react-server scripts/countyTplValidation.ts [--house-strips | --no-house-strips] [--none | --no-leg | --no-statewide | --no-strips] [--same-year]", does: "County TPL's tests: forward (every county's statewide race margins from TPL built on earlier years, one environment per state race) or same-year (one office held out); the flags drop the 2026-12-20 rows for a before/after." },
        ]} />
      </Section>
    </>
  );
}
