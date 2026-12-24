import Link from "next/link";
import { TURNOUT_BACKTEST as B } from "@/data/turnoutCalibration";
import {
  BASE_PRES_YEAR, COMPETITIVENESS_CAP, COMPETITIVENESS_SLOPE, DISTRICT_DROPOFF_WEIGHT, ELECTION_YEAR, HOUSE_ONLY_TICKET_FACTOR, MIDTERM_WEIGHTS, SHRINK_VOTES,
} from "@/lib/turnoutModel";
// The 2026 estimate as published (frozen).
import { impliedGenericBallot, projectAll, projectionNational, projectRaceResults, turnoutLevel } from "@/lib/final2026";
import { firstRoundNotes } from "@/lib/turnout";
import { COUNTY_MARGIN_CLAMP, OTHER_SHARE_CAP } from "@/lib/countyProjection";
import { COUNTY_FEED_DONE_SHARE, FEED_DONE_MIN_SHARE, K_SWING_SHARE, K_TURNOUT_SHARE, LATE_COUNT_FROM, LATE_LEAN_K, LATE_LEAN_PRIOR, MAX_EXTRA_SHARE, MIN_PCT_FOR_TOTAL, MIN_SHARE, NEAR_DONE, NIGHT_SHARE, OWN_WEIGHT_EXP, PCT_HOLD_GROWTH, PCT_TRUSTED_TOTAL, SIGMA_COUNTY, SIGMA_FLOOR, SIGMA_FLOOR_DONE, SIGMA_LATE } from "@/lib/resultsNeedle";
import { MIN_COMPLETE, MIRAGE_ITERATIONS, MIRAGE_VOTES_SAT, SIGMA_COLLEGE, SIGMA_FIT_COUNTY, SIGMA_LEAN, SIGMA_MIRAGE, SIGMA_NATIONAL, SIGMA_NONWHITE, SIGMA_OFFICE, SIGMA_STATE, VOTES_SAT } from "@/lib/resultsNight";
import { NEEDLE_BACKTEST as NB } from "@/data/resultsNeedleCalibration";
import { NIGHT_BACKTEST as NT } from "@/data/resultsNightCalibration";
import { Block, Code, Constants, DataTable, Defs, FilesAndCommands, Formula, Ledger, M, N, P, Section, StatRow, type ConstantRow, type LedgerLine } from "./kit";

// Every exported constant of lib/turnoutModel.ts and where it is documented on this tab.
const DOCUMENTED_IN = {
  ELECTION_YEAR: "turnout#level", BASE_PRES_YEAR: "turnout#level", MIDTERM_WEIGHTS: "turnout#level",
  HOUSE_ONLY_TICKET_FACTOR: "turnout#level", COMPETITIVENESS_SLOPE: "turnout#level", COMPETITIVENESS_CAP: "turnout#level",
  SHRINK_VOTES: "turnout#split", DISTRICT_DROPOFF_WEIGHT: "turnout#house",
  OTHER_SHARE_CAP: "turnout#county-results", COUNTY_MARGIN_CLAMP: "turnout#county-results",
  // lib/resultsNeedle.ts (the election-night needle on /enight)
  K_SWING_SHARE: "turnout#results-needle", K_TURNOUT_SHARE: "turnout#results-needle", SIGMA_COUNTY: "turnout#results-needle",
  NEAR_DONE: "turnout#results-needle", COUNTY_FEED_DONE_SHARE: "turnout#results-needle", MIN_PCT_FOR_TOTAL: "turnout#results-needle", PCT_TRUSTED_TOTAL: "turnout#results-needle", FEED_DONE_MIN_SHARE: "turnout#results-needle", MIN_SHARE: "turnout#results-needle", SIGMA_FLOOR: "turnout#results-needle",
  OWN_WEIGHT_EXP: "turnout#results-needle", SIGMA_LATE: "turnout#results-needle", SIGMA_FLOOR_DONE: "turnout#results-needle", MAX_EXTRA_SHARE: "turnout#results-needle",
  LATE_COUNT_FROM: "turnout#results-needle", PCT_HOLD_GROWTH: "turnout#results-needle", LATE_LEAN_PRIOR: "turnout#results-needle", LATE_LEAN_K: "turnout#results-needle",
  NIGHT_SHARE: "turnout#results-night",
  // lib/resultsNight.ts (the night model behind the needle)
  SIGMA_NATIONAL: "turnout#results-night", SIGMA_STATE: "turnout#results-night", SIGMA_OFFICE: "turnout#results-night",
  SIGMA_NONWHITE: "turnout#results-night", SIGMA_COLLEGE: "turnout#results-night", SIGMA_LEAN: "turnout#results-night",
  SIGMA_FIT_COUNTY: "turnout#results-night", VOTES_SAT: "turnout#results-night", MIN_COMPLETE: "turnout#results-night", SIGMA_MIRAGE: "turnout#results-night", MIRAGE_VOTES_SAT: "turnout#results-night", MIRAGE_ITERATIONS: "turnout#results-night",
} as const;
void DOCUMENTED_IN;

const pct = (v: number, d = 1) => `${(v * 100).toFixed(d)}%`;
const int = (v: number) => Math.round(v).toLocaleString();

export default function TurnoutMethodology() {
  const nat = projectionNational();
  const ga = turnoutLevel("GA");
  const gaRace = projectAll().find((r) => r.id === "S-GA")!;
  const fulton = gaRace.counties.find((c) => c.fips === "13121")!;
  const first = firstRoundNotes();
  const gaResult = projectRaceResults("senate", "GA")!;
  const fultonResult = gaResult.counties.find((c) => c.fips === "13121")!;
  const gb = impliedGenericBallot();
  const fmtGb = (m: number) => (Math.abs(m) < 0.05 ? "EVEN" : `${m > 0 ? "R" : "D"}+${Math.abs(m).toFixed(1)}`);
  const weights = Object.entries(MIDTERM_WEIGHTS).sort((a, b) => Number(b[0]) - Number(a[0]));

  const constants: ConstantRow[] = [
    { name: "ELECTION_YEAR / BASE_PRES_YEAR", value: `${ELECTION_YEAR} / ${BASE_PRES_YEAR}`, meaning: "The target year and the presidential election whose county shares and CVAP release anchor it.", basis: "fixed" },
    { name: "MIDTERM_WEIGHTS", value: weights.map(([y, w]) => `${y}: ${w}`).join(", "), meaning: "Weight of each basis midterm in the level and office terms. The more recent midterm carries more of the signal; the older one keeps a single odd year from dominating. Each alone gives the range shown with every estimate.", basis: "decision" },
    { name: "HOUSE_ONLY_TICKET_FACTOR", value: HOUSE_ONLY_TICKET_FACTOR, meaning: <>Top-race turnout with only House races on the ballot, relative to the same state with a Senate or governor race. From the {B.ticket.switchers.length} states whose ticket changed between 2018 and 2022: their excess log change against the other states implies <N>{B.ticket.estimate.toFixed(3)}</N>.</>, basis: "fitted" },
    { name: "COMPETITIVENESS_SLOPE", value: COMPETITIVENESS_SLOPE, meaning: <>Change in log turnout per point of the top race&apos;s absolute margin. Fitted on the 41 states with a statewide race in both 2018 and 2022 (2018→2022 change in log turnout on the change in |margin|, slope −0.28% per point, r −0.40). For {ELECTION_YEAR} the margin is the site&apos;s forecast for the state&apos;s closest Senate or governor race.</>, basis: "fitted" },
    { name: "COMPETITIVENESS_CAP", value: `±${COMPETITIVENESS_CAP} pts`, meaning: "The largest margin change the term is allowed to see.", basis: "fixed" },
    { name: "SHRINK_VOTES", value: SHRINK_VOTES.toLocaleString(), meaning: <>Pseudo-votes a county&apos;s own midterm propensity and office factors are weighed against the state prior (n / (n + K), n = its {BASE_PRES_YEAR} presidential votes). Grid below: the county-share error is lowest at 20,000.</>, basis: "fitted" },
    { name: "DISTRICT_DROPOFF_WEIGHT", value: DISTRICT_DROPOFF_WEIGHT, meaning: "How far a district's own most recent House drop-off is trusted against the state's contested-seat mean, when the lines have not moved and the seat was contested. One observation per district, so half.", basis: "decision" },
  ];

  const levelLedger: LedgerLine[] = [
    ...Object.entries(ga.rateBy).map(([y, r]) => ({ label: `${y} top-race turnout`, note: `${ga.competitiveness[Number(y)]?.basisMargin != null ? `|margin| ${ga.competitiveness[Number(y)].basisMargin!.toFixed(1)} → ${ga.competitiveness[Number(y)].targetMargin!.toFixed(1)}, × ${ga.competitiveness[Number(y)].factor.toFixed(3)}` : "no adjustment"} · weight ${MIDTERM_WEIGHTS[Number(y)]}`, value: `${r?.toFixed(2)}%` })),
    { op: "=", label: "Blended rate", note: `× CVAP ${int(ga.cvap ?? 0)} (2020–24)`, value: `${ga.rate?.toFixed(2)}%` },
    { op: "=", label: `${ELECTION_YEAR} top-race votes`, note: `range ${int(ga.low)} – ${int(ga.high)}`, value: int(ga.votes), total: true },
    { op: "×", label: "Senate factor", note: "Senate votes ÷ top-race votes, blended", value: (ga.officeFactor.senate ?? 1).toFixed(4) },
    { op: "=", label: "Georgia Senate estimate", note: `${gaRace.rate}% of CVAP · 2022 first round ${int(gaRace.prior?.votes ?? 0)}`, value: int(gaRace.votes), total: true },
  ];

  const splitLedger: LedgerLine[] = [
    { label: `Fulton County ${BASE_PRES_YEAR} presidential share`, note: `${int(fulton.pres2024)} of ${int(gaRace.pres2024)}`, value: pct(fulton.pres2024 / gaRace.pres2024, 2) },
    { op: "×", label: "Midterm propensity", note: "midterm share ÷ presidential share, blended, shrunk toward 1", value: fulton.midtermRatio.toFixed(3) },
    { op: "×", label: "Senate factor vs. state", note: "shrunk toward 1", value: fulton.officeFactor.toFixed(3) },
    { op: "=", label: "Share of the Georgia Senate estimate", note: "after renormalising the state's counties to 100%", value: pct(fulton.votes / gaRace.votes, 2) },
    { op: "=", label: "Fulton County estimate", note: `${fulton.rate}% of its CVAP · range ${int(fulton.low)} – ${int(fulton.high)}`, value: int(fulton.votes), total: true },
  ];

  return (
    <>
      <Section id="scope" kicker="Turnout" title="What the turnout page measures"
        lede={<>The <Link href="/analysis/turnout" className="underline underline-offset-2">Turnout</Link> page shows votes cast in every general election since 2016 — President, Senate, governor and House — by state, House district and county, as a share of citizen voting-age population, and estimates {ELECTION_YEAR} turnout for every Senate, governor and House race down to the county. Everything is computed on the server from the certified results already on the site plus one new input, CVAP.</>}>
        <Block label="Definitions">
          <Defs items={[
            { term: "Turnout", def: <>Votes cast in the race ÷ CVAP. Votes, not ballots: no state reports ballots cast consistently, and blank or spoiled ballots add nothing to a race. VEP and total ballots from the U.S. Elections Project are shown beside the state figures as a cross-check.</> },
            { term: "CVAP", def: <>Citizens 18 and over from ACS table B05003 (<Code>scripts/fetch-cvap.py</Code> → <Code>data-entry/cvap.csv</Code>), one five-year release per election year (2016 → 2012–16 … 2024 → 2020–24; 2025 reuses 2024). Districts come on the Congress each release reports — the lines the election was run on. Connecticut&apos;s counties after 2021 are the 2021 release scaled by the state&apos;s growth, since the Census now publishes planning regions there.</> },
            { term: "First round", def: <>A race decided in a runoff or by ranked-choice rounds is counted at its first round (the earlier round in <Code>data/standard/totals/</Code>, {first.length} races), the electorate that turned out; the race pages keep the decisive round. By-district figures for those races are the runoff round scaled to the first-round total.</> },
            { term: "Top race", def: <>The race with the most votes in a geography that year — the president in a presidential year; Senate, governor or the House total in a midterm. Drop-off is a race&apos;s votes as a share of it.</> },
            { term: "Unopposed seats", def: <>Shown as recorded (zero in FL, OK and LA, which tally no votes for an unopposed candidate) and flagged; the estimate imputes them as contested.</> },
          ]} />
        </Block>
      </Section>

      <Section id="level" kicker="Estimate · level" title="A state's top-of-the-ticket electorate"
        lede={<>The {ELECTION_YEAR} estimate is a level × distribution model (<Code>lib/turnoutModel.ts</Code>). The level is set per state from its own midterm history; the distribution splits it across counties and districts.</>}>
        <Formula lines={[
          <>votes<sub>S</sub> = CVAP<sub>S</sub>({BASE_PRES_YEAR}) × Σ<sub>y</sub> w<sub>y</sub> · rate<sub>S</sub>(y) · ticket<sub>S</sub>(y) · exp(slope × clamp(|m<sub>{ELECTION_YEAR}</sub>| − |m<sub>y</sub>|, ±{COMPETITIVENESS_CAP}))</>,
          <>rate<sub>S</sub>(y) = top-race votes ÷ CVAP in midterm y &nbsp;·&nbsp; w<sub>2022</sub> = {MIDTERM_WEIGHTS[2022]}, w<sub>2018</sub> = {MIDTERM_WEIGHTS[2018]}</>,
        ]} note={<>ticket<sub>S</sub>(y) puts the basis year on the target year&apos;s footing: ÷ {HOUSE_ONLY_TICKET_FACTOR} when the basis midterm had only House races and {ELECTION_YEAR} has a statewide race, × {HOUSE_ONLY_TICKET_FACTOR} the other way round. m<sub>y</sub> is the basis year&apos;s top-race margin; m<sub>{ELECTION_YEAR}</sub> the forecast margin of the state&apos;s closest Senate or governor race. Senate and governor votes are the level × the state&apos;s blended office-to-top ratio. The range is each basis midterm alone.</>} />
        <Block label="Worked example · Georgia Senate"><Ledger lines={levelLedger} /></Block>
        <Block label="Constants"><Constants rows={constants} /></Block>
      </Section>

      <Section id="split" kicker="Estimate · distribution" title="Counties"
        lede={<>A county&apos;s share of its state&apos;s midterm electorate is its {BASE_PRES_YEAR} presidential share times its midterm propensity — how much more or less of the state&apos;s midterm vote it casts than of its presidential vote — blended over the basis midterms and shrunk toward 1 with {SHRINK_VOTES.toLocaleString()} pseudo-votes. An office factor (the county&apos;s Senate-, governor- or House-to-top ratio relative to the state&apos;s, shrunk the same way) tilts it per office, and the state&apos;s counties are renormalised to the state total.</>}>
        <Block label="Worked example · Fulton County in the Georgia Senate race"><Ledger lines={splitLedger} /></Block>
        <P>The county&apos;s top race in a midterm is the state&apos;s top statewide race (the same race everywhere, so shares add up), or its House votes where the state had only House races and every district touching the county was contested. A county with no usable midterm history takes the state prior.</P>
      </Section>

      <Section id="house" kicker="Estimate · House" title="Districts"
        lede={<>A district&apos;s estimate is the sum over its counties of (county estimate × the share of the county inside the district × the district&apos;s House drop-off). Drop-off is House votes ÷ the top statewide race within the district, contested seats only, so an unopposed seat is imputed as if contested.</>}>
        <Defs items={[
          { term: "Own drop-off", def: <>The district&apos;s 2022 figure, weighted {DISTRICT_DROPOFF_WEIGHT} against the state&apos;s contested-seat mean, when the state has not redrawn since and the seat was contested. Redrawn districts and 2022&apos;s unopposed seats take the state mean; a state with no statewide race in a basis midterm takes the national mean.</> },
          { term: "County shares", def: <><Code>data-entry/county_district_shares_2026.csv</Code> (<Code>scripts/build-county-district-shares-2026.py</Code>): where the {ELECTION_YEAR} lines are the 2024 lines, each county piece&apos;s share of the county&apos;s 2024 House votes; in the ten states that redrew, every census tract placed in a {ELECTION_YEAR} district by its internal point and the shares are tract-summed CVAP. Slivers under 0.5% are dropped.</> },
        ]} />
        <StatRow stats={[
          { value: nat.houseVotes.toLocaleString(), label: `${ELECTION_YEAR} House votes, all districts` },
          { value: `${nat.low.toLocaleString()} – ${nat.high.toLocaleString()}`, label: "2022-like · 2018-like" },
          { value: `${nat.rate}%`, label: "of CVAP (2020–24)" },
          ...nat.basis.map((b) => ({ value: b.houseVotes.toLocaleString(), label: `${b.year} House votes (${((b.topVotes / b.cvap) * 100).toFixed(1)}% top-race turnout)` })),
        ]} />
      </Section>

      <Section id="county-results" kicker="Projected results" title="County results and the implied generic ballot"
        lede={<>The race pages&apos; county maps (<Code>lib/countyProjection.ts</Code>) spread each race&apos;s forecast margin over its counties on the turnout estimate. The race margin is the forecast&apos;s, unchanged; the county figures are how it is expected to be made up. Adding every race back up gives the national vote the forecast and the turnout estimate imply together.</>}>
        <Formula lines={[
          <>margin<sub>c</sub> = clamp(lean<sub>c</sub> + s, ±{COUNTY_MARGIN_CLAMP}) &nbsp;·&nbsp; s solved so that Σ<sub>c</sub> votes<sub>c</sub> · margin<sub>c</sub> / Σ<sub>c</sub> votes<sub>c</sub> = forecast margin</>,
          <>rep<sub>c</sub> = (100 − other<sub>c</sub> + margin<sub>c</sub>) / 2 &nbsp;·&nbsp; dem<sub>c</sub> = (100 − other<sub>c</sub> − margin<sub>c</sub>) / 2</>,
        ]} note={<>lean<sub>c</sub> is the county&apos;s TPL (its neutral-environment lean; the county&apos;s 2024 presidential margin where the county model has nothing to rest on); other<sub>c</sub> its 2024 third-party share, capped at {OTHER_SHARE_CAP}%. House counties are the district&apos;s pieces; a piece of a split county adds its 2024 deviation from the whole county (the piece&apos;s House margin minus the county&apos;s, same race, from the district-by-county results) where the lines are unchanged and every piece of the county was contested, so a county cut between a suburban and a rural district leans differently on each side. Redrawn states&apos; pieces keep the county&apos;s lean. A decided race — one major party absent, or two nominees of the same party — is painted 100% for the side that has it rather than solved.</>} />
        <Block label="Worked example · Fulton County in the Georgia Senate race">
          <Ledger lines={[
            { label: "Fulton County TPL", note: fultonResult.leanBasis === "county-tpl" ? "neutral-environment lean" : "2024 presidential margin", value: <M v={fultonResult.lean} /> },
            { op: "+", label: "Shift shared by every Georgia county", note: `solved for the forecast margin ${fmtGb(gaResult.margin)}`, value: <M v={gaResult.shift} /> },
            { op: "=", label: "Fulton County projected margin", note: `${fultonResult.demPct.toFixed(1)}% – ${fultonResult.repPct.toFixed(1)}% on ${fultonResult.votes.toLocaleString()} estimated votes`, value: <M v={fultonResult.margin} />, total: true },
          ]} />
        </Block>
        <Block label="Implied generic ballot" meta="every race's projected votes added up">
          <DataTable head={["Ballot", "Races", "Votes", "Dem", "Rep", "Margin", "Two-party"]} rows={gb.offices.map((o) => [o.office === "overall" ? "All three combined" : o.office[0].toUpperCase() + o.office.slice(1), o.races, o.votes.toLocaleString(), `${o.demPct}%`, `${o.repPct}%`, fmtGb(o.margin), fmtGb(o.twoPartyMargin)])}
            caption={<>Polling generic ballot {fmtGb(gb.polling.gb)}; the forecast&apos;s expected House vote {fmtGb(gb.polling.pvHat)}. House: contested races only {fmtGb(gb.house.contestedOnly)}, contested races weighted equally {fmtGb(gb.house.contestedEqualWeight)}; {gb.house.decidedRaces} decided seats add a net {gb.house.decidedNetVotes.toLocaleString()} votes.</>} />
        </Block>
      </Section>

      <Section id="results-needle" kicker="Election night" title="The results needle"
        lede={<>On <Link href="/enight" className="underline underline-offset-2" prefetch={false}>/enight</Link> the county projection above is the prior for a projected final margin that moves as counties report (<Code>lib/resultsNeedle.ts</Code>, run in the browser on every refresh of the civicAPI feed). Each county&apos;s counted votes keep their counted margin; its uncounted remainder starts from the prior plus a shared swing estimated from the counties that have reported, shrunk toward zero while little is in. The feed&apos;s race-level &ldquo;percent reporting&rdquo; is precinct-based and runs far ahead of the vote (in the real 2025 Virginia snapshots 70% reporting was 42% of the final vote), so completeness is measured against the turnout estimate instead. The needle never calls a race; calls are the feed&apos;s and lock the probability.</>}>
        <Formula lines={[
          <>τ = (Σ<sub>done</sub> v<sub>c</sub> + k<sub>T</sub>) / (Σ<sub>done</sub> E<sub>c</sub> + k<sub>T</sub>) &nbsp;·&nbsp; the turnout factor from finished counties, k<sub>T</sub> = {K_TURNOUT_SHARE} × E</>,
          <>e<sub>c</sub> = max(τE<sub>c</sub>, v<sub>c</sub> / p<sub>c</sub>) &nbsp;·&nbsp; f<sub>c</sub> = min(1, v<sub>c</sub> / e<sub>c</sub>) &nbsp;·&nbsp; T<sub>c</sub> = v<sub>c</sub> if done, else max(v<sub>c</sub>, e<sub>c</sub>)</>,
          <>s = Σ w<sub>c</sub>(o<sub>c</sub> − m<sub>c</sub>) / (Σ w<sub>c</sub> + k<sub>S</sub>) &nbsp;·&nbsp; w<sub>c</sub> = v<sub>c</sub> f<sub>c</sub>, k<sub>S</sub> = {K_SWING_SHARE} × E</>,
          <>r<sub>c</sub> = m<sub>c</sub> + s + f<sub>c</sub><sup>{OWN_WEIGHT_EXP}</sup>(o<sub>c</sub> − m<sub>c</sub> − s) &nbsp;·&nbsp; M<sub>c</sub> = (v<sub>c</sub> o<sub>c</sub> + (T<sub>c</sub> − v<sub>c</sub>) r<sub>c</sub>) / T<sub>c</sub></>,
          <>σ² = (σ<sub>forecast</sub> · √(k<sub>S</sub> / (k<sub>S</sub> + Σw)) · u)² + Σ<sub>c</sub> ((T<sub>c</sub> − v<sub>c</sub>) σ<sub>county</sub> / T)² + (σ<sub>late</sub> · u)² &nbsp;·&nbsp; u = uncounted share &nbsp;·&nbsp; P(D) = Φ(−M / σ)</>,
        ]} note={<>E<sub>c</sub> and m<sub>c</sub> are the county&apos;s expected votes and margin from the projection above; v<sub>c</sub> and o<sub>c</sub> its counted votes and margin. p<sub>c</sub> is the feed&apos;s reporting figure for the county, used from {MIN_PCT_FOR_TOTAL}% to under 100%. A county has caught up when its count is at least {Math.round(COUNTY_FEED_DONE_SHARE * 100)}% of min(τ, 1) E<sub>c</sub>: τ is statewide, so it may lower the bar but not raise it. A caught-up county is done at the feed&apos;s 100%, and from {PCT_TRUSTED_TOTAL}% its e<sub>c</sub> is v<sub>c</sub> / p<sub>c</sub> alone; only a county the feed sends no figure for can finish on the count alone, at {Math.round(NEAR_DONE * 100)}%. House races use the district&apos;s county pieces, which the feed reports directly. Feed regions are matched to the priors by FIPS, else by name (Virginia&apos;s cities city-side, so Richmond City is not Richmond County); Rhode Island&apos;s towns, Chicago (reported apart from suburban Cook), Shannon SD and Kalawao HI add into their prior county, and a county listed at two levels (New England&apos;s counties beside their towns) counts once. Rows that match no prior county count as they stand, at their own margin. Where county detail covers under 60% of a race&apos;s expected vote, where unmatched rows hold over a quarter of the county rows&apos; votes, or where the county rows&apos; two-party vote runs more than 2% past the race&apos;s (the same votes listed twice), the same arithmetic runs on the race total alone. Where one ballot carries several candidates of a party (Louisiana&apos;s jungle round, and Alaska&apos;s and Maine&apos;s ranked-choice first choices), each side is a party bloc: the forecast&apos;s named candidate plus every Democrat, against every Republican, so the needle projects the party margin (for ranked-choice races, the final round) and the county map shows each county&apos;s own top two. Decided races keep the forecast. From {new Date(LATE_COUNT_FROM).toISOString().slice(0, 16).replace("T", " ")} UTC the race is in its late count, with two changes. civicAPI&apos;s percent stopped measuring what is counted, so a county or race below its last old percent keeps that percent until its count has grown {Math.round(PCT_HOLD_GROWTH * 100)}% past its Nov 5 total. And the early-vote skew gives way to the late lean: the remainder runs o<sub>c</sub> + ℓ, with ℓ = (A (L − o₀) + k {LATE_LEAN_PRIOR}) / (A + k), A the votes the race has added since Nov 5 at margin L, o₀ its margin then, k = {LATE_LEAN_K.toLocaleString("en-US")}. Only a call then brings the sigma floor down to {SIGMA_FLOOR_DONE}.</>} />
        <Constants rows={[
          { name: "K_SWING_SHARE", value: K_SWING_SHARE, meaning: "Prior-equivalent votes on the shared swing, as a share of the race's expected vote", basis: "calibrated", source: "0.1 was the best log score on the 2025 VA/NJ replay among 0.02–0.4; raised to 0.2 with OWN_WEIGHT_EXP 2 (2026-11-02), which cut the error at 10–60% counted by a quarter against the early-vote mirage" },
          { name: "K_TURNOUT_SHARE", value: K_TURNOUT_SHARE, meaning: "Prior-equivalent votes on the turnout factor", basis: "calibrated", source: "0.05 and 0.1 score alike; 0.1 kept" },
          { name: "SIGMA_COUNTY", value: `${SIGMA_COUNTY} pts`, meaning: "Residual dispersion of one county's swing around the shared swing", basis: "calibrated", source: "3, 6 and 12 score alike once the late-vote term is in; 6 kept" },
          { name: "SIGMA_LATE", value: `${SIGMA_LATE} pts`, meaning: "Late-vote sigma per unit of uncounted share: the votes counted last are unlike the rest", basis: "calibrated", source: "Without it the 80% band covered the final margin 8% of the time; 10 with the 1.5 floor, from the 2026-10-26 grid on the corrected replay (7 left the 60–90% bucket at 56% coverage)" },
          { name: "OWN_WEIGHT_EXP", value: OWN_WEIGHT_EXP, meaning: "Exponent on completeness in the weight a county's remainder gives its own deviation", basis: "calibrated", source: "Trusting a county's own deviation sooner (0.5, 0.25) did not lower the error; later (2) did — the first votes a county posts lean more Democratic than its final, and at 1 the needle followed them" },
          { name: "NEAR_DONE", value: NEAR_DONE, meaning: "Share of the corrected expectation at which a county the feed sends no reporting figure for counts as finished", basis: "designed" },
          { name: "COUNTY_FEED_DONE_SHARE", value: COUNTY_FEED_DONE_SHARE, meaning: "Share of min(τ, 1) × the prior votes a county must have counted before the feed's percent is believed: its 100% finishes the county", basis: "measured", source: "Election night 2026: counties at the feed's 100% and 90%+ of their prior later added about 0.1% more votes; well under it (Utah County, 68%), 18%. Replay: 0.9 gave the best margin MAE and 80% coverage of 0.5–0.95; 0.7–0.9 score alike on min(τ, 1)" },
          { name: "MIN_PCT_FOR_TOTAL", value: `${MIN_PCT_FOR_TOTAL}%`, meaning: "Feed percent from which a county still reporting bounds its final total from below (count ÷ percent)", basis: "designed", source: "The percent is precinct-based and runs ahead of the vote, so count ÷ percent is a floor on the total, not an estimate of it; below this it says little" },
          { name: "PCT_TRUSTED_TOTAL", value: `${PCT_TRUSTED_TOTAL}%`, meaning: "Feed percent from which a caught-up county's total is count ÷ percent, not the larger of that and τ × prior", basis: "measured", source: "Election night 2026 replay: margin MAE 2.047 → 2.046 at any of 80, 90 or 95; applied without the caught-up test it was worse (2.06–2.08), because the percent runs ahead of the vote while a county is still far short" },
          { name: "FEED_DONE_MIN_SHARE", value: FEED_DONE_MIN_SHARE, meaning: "Share of the expected vote a race must have counted before the feed's 100% reporting is taken as finished", basis: "designed", source: "Election night 2026: civicAPI listed Vermont governor at 100% with 4 towns and ~3k of ~300k votes in; its percent runs over the regions it lists so far" },
          { name: "MIN_SHARE", value: MIN_SHARE, meaning: "Counted share below which a topline projection is the prior", basis: "designed" },
          { name: "SIGMA_FLOOR", value: `${SIGMA_FLOOR} pts`, meaning: "Floor on a race's projected sigma until the race is complete (late mail and provisionals land after the counties look done)", basis: "calibrated", source: "Below 1.25 the last tenth of the count covered the final margin about half the time; 1.5 covers 97%" },
          { name: "SIGMA_FLOOR_DONE", value: `${SIGMA_FLOOR_DONE} pts`, meaning: "Floor once the feed has the race complete", basis: "designed" },
          { name: "MAX_EXTRA_SHARE", value: MAX_EXTRA_SHARE, meaning: "Share of the county rows' votes in rows matching no prior county above which the race runs on its topline", basis: "designed" },
          { name: "PCT_HOLD_GROWTH", value: `${Math.round(PCT_HOLD_GROWTH * 100)}%`, meaning: "Late count: growth past the Nov 5 total at which a percent below its old figure stands", basis: "measured", source: "6,408 of 8,410 county rows fell from 100% between Nov 6 and 7 2026; 5,562 of them had grown under 0.05%, and the percents fell far more sharply where counts had grown 5%+. Not replayed: the feed's change is one snapshot" },
          { name: "LATE_LEAN_PRIOR", value: `${LATE_LEAN_PRIOR} pts`, meaning: "Late count: what the votes left run against the count before a race has late votes of its own", basis: "measured", source: "Votes added Nov 5–7 2026 against the count on Nov 5, 193 contested races: median −8.8, vote-weighted −6.3. Alaska's 2024 late count, about −7.5 (first choices R+4.1 the day after to R+2.0 final). Measured on the same days it is applied to" },
          { name: "LATE_LEAN_K", value: LATE_LEAN_K.toLocaleString("en-US"), meaning: "Late count: votes of the race's own late count that weigh as much as the prior lean", basis: "calibrated", source: "Predicting 131 races' votes Nov 6–7 from their votes Nov 5–6: error 17.3 pts with no term, 14.5 on the prior alone, 13.4 at 30,000 (vote-weighted, the best of 3,000–300,000). A race's own lean is noisy, correlation .44 between the two periods" },
        ]} />
        <Block label={`Replay · ${NB.races.map((r) => r.state).join(" and ")} 2025 governor`} meta={`${NB.races.reduce((a, r) => a + r.snapshots, 0)} civicAPI snapshots · scripts/resultsNeedleBacktest.ts --emit, ${NB.generated}`}>
          <DataTable head={["Counted", "Snapshots", "Needle MAE", "80% band covered", "RMS z", "Total-vote error"]} rows={NB.buckets.map((b) => [b.bucket === "all" ? "All" : b.bucket, b.n, `${b.mae.toFixed(1)} pts`, `${Math.round(b.cover * 100)}%`, b.rmsz.toFixed(2), `${Math.round(b.totalErr * 100)}%`])}
            caption={<>Run with the night model&apos;s early-vote term learned from the race&apos;s own counties (<Code>--mirage</Code>), as on the night. Priors as the 2026 ones would have been a year out: each county&apos;s 2021 governor votes and its 2024 presidential margin shifted to the election-eve polling average ({NB.races.map((r) => `${r.state} ${r.forecast > 0 ? "R" : "D"}+${Math.abs(r.forecast)}, final ${r.final > 0 ? "R" : "D"}+${Math.abs(r.final)}`).join("; ")}). Both races broke well past their polls, so the replay is a hard case for the shared swing. The snapshots carry no county percent-reporting, as on the night. The point estimate&apos;s error barely moves with any constant: the last tenth of the vote is what it is.</>} />
        </Block>
        <P>Data: civicAPI (civicapi.org; free, attribution required) — every 2026 Senate, governor and House race by county, race calls, poll-closing times; ids in <Code>data-entry/civicapi_race_ids.csv</Code> (<Code>npm run civic-ids</Code>). <Code>npm run archive-results</Code> keeps a gzipped snapshot of every race every few minutes on the night (<Code>data-entry/results-archive/</Code>, not committed); since the live count ended (6 PM ET Nov 16) the page is a static replay of the count: <Code>scripts/fetch-civic-history.mjs</Code> and <Code>scripts/merge-results-archive.mjs</Code> join civicAPI&apos;s own per-race history with those snapshots, and <Code>npm run publish-results-archive</Code> publishes 338 frames to <Code>public/results-archive-2026/</Code> (each frame&apos;s night fit precomputed); <Code>scripts/simulate-results-night.mjs</Code> builds a simulated night from a finished snapshot (counties on randomized ramps after their poll close, an early-vote skew that fades, calls on clear margins) for rehearsing the page and the needle. Poll-closing times: <Code>data-entry/poll_closing_2026.csv</Code> (The Green Papers).</P>
      </Section>

      <Section id="results-night" kicker="Election night" title="The night model: what finished counties say about the races still out"
        lede={<>The needle above reads each race from its own counties, so a race with nothing counted sat at its forecast however the rest of the country was running. Since 2026-11-01 the page first fits, once per feed refresh, every county that is at least half counted in any race (<Code>lib/resultsNight.ts</Code>): its swing against its prior is explained by terms the races share — a national swing carried into each state through the forecast&apos;s elasticity β, an offset per office, a term per state that the Senate, governor and House races in the state all see, and three slopes in the county&apos;s electorate. Each term is a Bayesian ridge with its own prior sigma, so a state with two counties in borrows the national swing and a slope stays near zero until counties of varied makeup are in. A race with nothing counted is projected at its prior plus the fit&apos;s shift for it, with the fit&apos;s standard error; a counting race starts its uncounted counties from that baseline and adds its own residual swing as before. Since 2026-11-02 the fit also learns each state&apos;s early-vote skew: the votes a county posts first are unlike its final count (the mail, counted first in most states, leans Democratic; where election-day votes come first the early count leans Republican), so a county&apos;s counted margin at completeness f runs about s (1 − f) from its final. Within each race, counties further along show less of it, so s is the within-race regression of a county&apos;s residual on (f − 1), over every county with votes: a national s pooled across states, and each state&apos;s own shrunk toward it. The needle reads a part-counted county&apos;s implied final as o + s (1 − f) and its remainder as o + s, instead of chasing the early count until the county finishes. The Results page shows the fit under the balance of power, and each race&apos;s footnote its share of it.</>}>
        <Formula lines={[
          <>y<sub>c</sub> = o<sub>c</sub> − m<sub>c</sub> = β<sub>state</sub> g + d<sub>office</sub> + s<sub>state</sub> + b<sub>nw</sub> x<sub>nw</sub> + b<sub>col</sub> x<sub>col</sub> + b<sub>lean</sub> x<sub>lean</sub> + ε &nbsp;·&nbsp; x = the county&apos;s share (or prior margin) less the national electorate&apos;s, per 10 pts</>,
          <>Σ = (XᵀWX / σ<sub>c</sub>² + K)⁻¹ &nbsp;·&nbsp; θ = Σ XᵀWy / σ<sub>c</sub>² &nbsp;·&nbsp; K = diag(1/σ<sub>g</sub>², 1/σ<sub>d</sub>², 1/σ<sub>s</sub>², 1/σ<sub>b</sub>²) &nbsp;·&nbsp; w<sub>c</sub> = min(1, v<sub>c</sub> / V<sub>sat</sub>) once f<sub>c</sub> ≥ {MIN_COMPLETE}</>,
          <>shift<sub>r</sub> = x<sub>r</sub>ᵀθ at the race&apos;s vote-weighted average county &nbsp;·&nbsp; se<sub>r</sub>² = x<sub>r</sub>ᵀ Σ x<sub>r</sub> (+ σ<sub>s</sub>² for a state with nothing in)</>,
          <>σ<sub>own</sub>² = max(¼ σ<sub>forecast</sub>², σ<sub>forecast</sub>² − λ · prior-se<sub>r</sub>²) &nbsp;·&nbsp; shared² = λ se<sub>r</sub>² &nbsp;·&nbsp; λ = {NIGHT_SHARE} &nbsp;·&nbsp; the needle&apos;s shared term becomes √((σ<sub>own</sub> · shrink)² + shared²) · u</>,
          <>early vote: e<sub>c</sub> = y<sub>c</sub> − x<sub>c</sub>ᵀθ, within each race ẽ, x̃ = (f − 1) demeaned by weight &nbsp;·&nbsp; s̄ = Σ w x̃ ẽ / (Σ w x̃² + σ<sub>c</sub>²/σ<sub>m</sub>²) over every state &nbsp;·&nbsp; s<sub>state</sub> = s̄ + (Σ w x̃ ẽ − s̄ Σ w x̃²) / (Σ w x̃² + σ<sub>c</sub>²/σ<sub>m</sub>²) over its own &nbsp;·&nbsp; the needle&apos;s o<sub>c</sub> becomes o<sub>c</sub> + s (1 − f<sub>c</sub>) in the swing and o<sub>c</sub> + s in the remainder</>,
        ]} note={<>The baseline a counting race&apos;s uncounted counties start from is m<sub>c</sub> + shift<sub>r</sub> plus the county&apos;s own demographic term beyond the race average; the race&apos;s swing s in the needle is then its residual against that. Decided races and races on their topline contribute no observations and take no shift. House pieces load their whole county&apos;s demographics. λ is below 1 because the fit also explains county-prior noise that is not the race&apos;s own miss: with all of the prior variance removed the 80% band covered 76% of races not yet counting on the replay; with half, 80%.</>} />
        <Constants rows={[
          { name: "SIGMA_NATIONAL", value: `${SIGMA_NATIONAL} pts`, meaning: "Prior sigma on the national swing per unit of β: the size of a poll miss", basis: "calibrated", source: "Started at the forecast's σ_E (3.0); tightened to 2 on 2026-11-02, which kept the replay's error and restored the 80% band's coverage (80% → 81%, after 11 PM 75% → 79%) by holding the term closer to zero while few states are in. The fitted swing is still within a point of the year's actual mean miss by 10 PM ET in 2020, 2022 and 2024" },
          { name: "SIGMA_STATE", value: `${SIGMA_STATE} pts`, meaning: "Prior sigma on a state's shared miss beyond the national swing", basis: "calibrated", source: "1.5, 2.5 and 4 score alike on the replay; 2.5 kept (the 2018–2024 forward backtest's same-state residual correlation of .22 implies about 3)" },
          { name: "SIGMA_OFFICE", value: `${SIGMA_OFFICE} pt`, meaning: "Prior sigma on an office's offset from the national swing", basis: "designed" },
          { name: "SIGMA_NONWHITE", value: `${SIGMA_NONWHITE} pts`, meaning: "Prior sigma on the slope per 10 pts of nonwhite share", basis: "calibrated", source: "Half the forecast's demographic shock. At the full shock the slopes cost calibration (80% band 75%) without lowering the error; at zero the error is 0.1 pt higher and the governor seat count worse; half scored best" },
          { name: "SIGMA_COLLEGE", value: `${SIGMA_COLLEGE} pts`, meaning: "Prior sigma on the slope per 10 pts of college share", basis: "calibrated", source: "Same grid" },
          { name: "SIGMA_LEAN", value: `${SIGMA_LEAN} pts`, meaning: "Prior sigma on the slope per 10 pts of the county's prior margin", basis: "calibrated", source: "Same grid" },
          { name: "SIGMA_FIT_COUNTY", value: `${SIGMA_FIT_COUNTY} pts`, meaning: "Noise sigma of one fully-weighted county's swing around the shared terms", basis: "designed", source: "The needle's SIGMA_COUNTY" },
          { name: "VOTES_SAT", value: VOTES_SAT.toLocaleString(), meaning: "Counted votes at which a county carries full weight (smaller counties pro rata)", basis: "calibrated", source: "With MIN_COMPLETE 0.35, the joint grid's best; weights close to the votes, so the national and office terms read the vote-weighted swing. Raised from 20,000 on 2026-11-03" },
          { name: "MIN_COMPLETE", value: MIN_COMPLETE, meaning: "Share of its corrected expectation a county must have counted to enter the fit", basis: "calibrated", source: "Joint grid with VOTES_SAT and the office offsets (2026-11-03): 0.35 with VOTES_SAT 200k scores best or tied on the 2018–24 replay with the early-vote skew off, usual and doubled (nothing-in MAE 6.0 / 6.0 / 6.1 vs 6.7 / 6.6 / 6.4 at 0.8 and 20k) and on both simulated nights. Raised to 0.8 on 2026-11-02, lowered to 0.35 on 2026-11-03" },
          { name: "NIGHT_SHARE", value: NIGHT_SHARE, meaning: "Share of the terms' prior variance the needle takes off a race's forecast sigma (λ)", basis: "calibrated", source: "1 over-tightened the band (76%); 0.25 and 0.5 both cover 80–81%, 0.5 has the better log score" },
          { name: "SIGMA_MIRAGE", value: `${SIGMA_MIRAGE} pts`, meaning: "Prior sigma on the early-vote skew s: the national one toward zero, each state's toward the national", basis: "calibrated", source: "On the real 2025 VA/NJ snapshots the term cut the needle's error from 1.9 to 1.6 pts (60–90% counted 1.9 → 1.4, band cover 78% → 100%); on the replay it is neutral under the usual skew and with none, and with the skew doubled lowers the error (3.5 → 3.3, cover 80% → 84%). 1.5, 3 and 6 score alike; 3 kept" },
          { name: "MIRAGE_VOTES_SAT", value: MIRAGE_VOTES_SAT.toLocaleString(), meaning: "Counted votes at which a county carries full weight in the early-vote regression", basis: "calibrated", source: "Kept at 20,000 when the shared terms moved to VOTES_SAT 200,000 (2026-11-03): at 200,000 the real 2025 VA/NJ replay lost (MAE 1.6 → 1.8, 60–90% counted cover 100% → 82%)" },
          { name: "MIRAGE_ITERATIONS", value: MIRAGE_ITERATIONS, meaning: "Rounds of refitting the shared terms on county swings net of the state's early-vote skew s (1 − f), and s on the new residuals", basis: "designed", source: "Election night 2026 (s ≈ 7): fitted on raw swings, the 35–90%-counted counties' mirage read as national swing (D+8.0 → D+6.4 with it). Replay: slightly worse overall (nothing-in MAE 6.0 → 6.1, House seats 1.81 → 2.17), faster in the R-miss years 2020/2024, slower in 2018; adopted live on the night's judgment (real D overperformance plus some mirage)" },
        ]} />
        <Block label={`Replay · ${NT.years.map((y) => y.year).join(", ")} Senate, governor and House`} meta={`${NT.years.reduce((a, y) => a + y.races, 0)} races in a simulated reporting order · scripts/resultsNightBacktest.ts --emit, ${NT.generated}`}>
          <DataTable head={["Race counted", "Rows", "Needle alone MAE", "80% band", "With the night model MAE", "80% band", "Log score"]} rows={NT.configs[0].buckets.map((b, i) => { const n = NT.configs[1].buckets[i]; return [b.bucket, b.n, `${b.mae.toFixed(1)} pts`, `${Math.round(b.cover * 100)}%`, `${n.mae.toFixed(1)} pts`, `${Math.round(n.cover * 100)}%`, `${b.logs.toFixed(2)} → ${n.logs.toFixed(2)}`]; })}
            caption={<>Priors: each race&apos;s margin is the forward backtest&apos;s mid-September structural prediction for it (sigma = that office&apos;s residual sd: Senate {NT.sigmaForecast.S.toFixed(1)}, governor {NT.sigmaForecast.G.toFixed(1)}, House {NT.sigmaForecast.H.toFixed(1)}), each county&apos;s margin its previous presidential margin shifted to it. Counties report after their state&apos;s 2026 poll-closing time on randomized ramps, the votes counted first leaning more Democratic by a state-level skew (mean +3, sd 4) plus county noise, fading as the count completes. &ldquo;0% (nothing in)&rdquo; rows are races with no votes while some county elsewhere has finished — where the night model does all the work. Races not yet counting, by office: {NT.configs[0].offices.map((o, i) => `${o.office} ${o.mae.toFixed(1)} → ${NT.configs[1].offices[i].mae.toFixed(1)}`).join(", ")}; by hour: {NT.configs[0].hours.map((h, i) => `${h.hour} ${h.mae.toFixed(1)} → ${NT.configs[1].hours[i].mae.toFixed(1)}`).join(", ")}.</>} />
          <DataTable head={["Configuration", "Not yet counting: MAE", "80% band", "Log score", "All rows: MAE", "Log score", "Projected-seat MAE S · G · H"]} rows={NT.configs.map((c) => [c.name, `${c.buckets[0].mae.toFixed(1)} pts`, `${Math.round(c.buckets[0].cover * 100)}%`, c.buckets[0].logs.toFixed(2), `${c.all.mae.toFixed(1)} pts`, c.all.logs.toFixed(2), c.seats.map((s) => s.mae.toFixed(2)).join(" · ")])}
            caption={<>Each term switched off in turn (its prior sigma set to 0.01). The national term is what moves the seat counts least and the Senate most; the state terms carry the calibration; the demographic slopes lower the error slightly at the cost of some band coverage, which is why their priors are half the forecast&apos;s shock. Reporting order is simulated, not observed: the replay bounds how far to trust the fit, it does not reproduce a real night.</>} />
        </Block>
      </Section>

      <Section id="backtest" kicker="Backtest" title={`${B.target} predicted from ${B.basis}`}
        lede={<>The same code run for {B.target} with {B.basis} as the only basis midterm and the {B.target - 2} presidential vote as the anchor (<Code>scripts/turnoutBacktest.ts</Code>). One basis midterm is the only honest test the data allow, so the state-level bias is largely the {B.basis}→{B.target} national swing; the county-share and district errors are what the machinery can be judged on. The competitiveness term uses {B.target}&apos;s actual margins here.</>}>
        <DataTable head={["", "n", "Mean abs. error", "Bias"]} rows={[
          ["State top-race votes", B.state.n, pct(B.state.mape), pct(B.state.bias)],
          ["  without the competitiveness term", B.state.n, pct(B.noCompetitiveness.state.mape), pct(B.noCompetitiveness.state.bias)],
          ["County top-race votes (vote-weighted)", B.county.n, pct(B.county.weightedMape), pct(B.county.bias)],
          ["County share of the state, level known", B.countyShare.n, pct(B.countyShare.weightedMape, 2), "—"],
          ["Contested House districts, 2022 lines", B.district.n, pct(B.district.mape), pct(B.district.bias)],
          ["  without the competitiveness term", B.noCompetitiveness.district.n, pct(B.noCompetitiveness.district.mape), pct(B.noCompetitiveness.district.bias)],
        ]} caption={<>Largest state misses: {B.state.worst.map((w) => `${w.state} ${w.office} ${w.error > 0 ? "+" : ""}${(w.error * 100).toFixed(0)}%`).join(", ")} — mostly a hot {B.basis} race followed by a quiet {B.target} one, which is what the competitiveness term now catches in part.</>} />
        <Block label="SHRINK_VOTES grid" meta="county-share error, level known">
          <DataTable head={["K", "County share", "County votes", "Districts"]} rows={B.grid.map((g) => [g.k >= 1e9 ? "∞ (state prior only)" : g.k.toLocaleString(), pct(g.countyShare, 2), pct(g.county), pct(g.district)])} />
        </Block>
        <Block label="Ticket effect" meta="states whose ticket changed 2018 → 2022">
          <DataTable head={["State", "2018", "2022", "Log change", "Excess vs. others"]} rows={B.ticket.switchers.map((s) => [s.state, s.from, s.to, s.change.toFixed(3), (s.change - B.ticket.others).toFixed(3)])} caption={<>Other states&apos; mean log change {B.ticket.others.toFixed(3)}; implied House-only factor {B.ticket.estimate.toFixed(3)}, used as {HOUSE_ONLY_TICKET_FACTOR}.</>} />
        </Block>
      </Section>

      <Section id="files" kicker="Reference" title="Files and commands">
        <FilesAndCommands
          files={[
            { path: "data-entry/cvap.csv", role: "CVAP and VAP by state, county and district, one ACS release per election year" },
            { path: "data-entry/vep_by_state.csv", role: "U.S. Elections Project VEP, VAP and total ballots by state, 2016–2024" },
            { path: "data/standard/totals/", role: "first-round totals for runoff and ranked-choice races (the round before the deciding one)" },
            { path: "data-entry/county_district_shares_2026.csv", role: `county → ${ELECTION_YEAR} district shares (2024 pieces or tract CVAP)` },
            { path: "lib/turnout.ts", role: "the data hub: statewide, by-district and county turnout entries and slices" },
            { path: "lib/turnoutModel.ts", role: `the ${ELECTION_YEAR} estimate, its constants and backtest` },
            { path: "lib/countyProjection.ts", role: "projected county results per race and the implied generic ballot" },
            { path: "public/house-county-pieces/2026/", role: `county × district pieces on the ${ELECTION_YEAR} lines (scripts/build-house-county-pieces.py 2026)` },
            { path: "data/turnoutCalibration.ts", role: "the backtest tables above (generated)" },
            { path: "app/api/turnout/…", role: "static JSON slices per (level, year), per state's county splits, and all counties' estimates" },
          ]}
          commands={[
            { cmd: "python3 scripts/fetch-cvap.py", does: "refetch CVAP (needs CENSUS_API_KEY)" },
            { cmd: "python3 scripts/build-county-district-shares-2026.py", does: `rebuild the county → district shares after a boundary change` },
            { cmd: "npx tsx --conditions=react-server scripts/turnoutBacktest.ts --emit", does: "rerun the backtest and rewrite data/turnoutCalibration.ts" },
          ]} />
      </Section>
    </>
  );
}
