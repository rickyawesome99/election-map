import { swingMargin } from "@/lib/rowMargin";
import Link from "next/link";
import { senateData, senateNoElection, senateHoldovers, electionYear, type PastResult } from "@/data/forecastData";
import { projectedMarginColor } from "@/lib/colorScale";
import ForecastLine from "@/components/ForecastLine";
import SeatHeader, { lastElection, type SeatCard } from "@/components/SeatHeader";
import { RaceRail, type RailItem } from "@/components/RaceLocator";
import { getNationalMargin } from "@/lib/statewideMargins";
import { notFound } from "next/navigation";
import { candidatePhoto } from "@/lib/candidatePhotos";
import { AboutRaceCard, StateDemographicsSubsection, CandidatesLedgerSection, LedgerSectionHead, PastElectionResultsSection, type DetailPastResult } from "@/components/RaceDetailSections";
import PastElectionCountyMap from "@/components/PastElectionCountyMap";
import ProjectedVoteSection, { ProjectedVoteFootnote, withProjectedVotes } from "@/components/ProjectedVoteSection";
import ElectionResultSection, { ElectionResultFootnote, ElectionResultSplit, electionResultMeta, raceMapProps } from "@/components/ElectionResultSection";
import PastElectionMapPanel from "@/components/PastElectionMapPanel";
import { raceResult2026 } from "@/lib/raceResults2026";
import SeatVoteHistoryChart from "@/components/SeatVoteHistoryChart";
import VoteHistoryTabbedSection from "@/components/VoteHistoryTabbedSection";
import RaceTurnoutGraph from "@/components/RaceTurnoutGraph";
import { forecastRace, raceCard, projectRaceResults, projectedCountyMapEntries } from "@/lib/final2026";
import { pastElectionHref, raceTurnout, seatResults, seatSwingBaseline } from "@/lib/pastElections";
import { PAGE_CONTAINER } from "@/lib/pageLayout";
import FinalForecastSections from "@/components/FinalForecastSections";


// seatUrlId is the seat's URL id ("pa" / "pa2"); each row links to its /senate/[id]/[year] page when one exists.
// The party the incumbent ran under at their latest win. senateNoElection/senateHoldovers store
// the caucus party (King, Sanders → D) because the seat counts need it; the held pill shows
// the senator's own label.
function incumbentOwnParty(incumbent: string, caucusParty: "D" | "R" | "I", pastResults: PastResult[] | undefined): "D" | "R" | "I" {
  for (const r of [...(pastResults ?? [])].sort((a, b) => b.year - a.year)) {
    if (r.demCandidate === incumbent && r.demParty) return r.demParty;
    if (r.repCandidate === incumbent && r.repParty) return r.repParty;
  }
  return caucusParty;
}

function enrichSenateResults(pastResults: PastResult[] | undefined, seatUrlId: string): DetailPastResult[] {
  if (!pastResults?.length) return [];
  const sorted = [...pastResults].sort((a, b) => a.year - b.year);
  return sorted.map((res, i) => {
    const nationalMargin = getNationalMargin("Senate", res.year);
    const swing = i > 0
      ? parseFloat((swingMargin(res) - swingMargin(sorted[i - 1])).toFixed(1))
      : null;
    return {
      ...res,
      nationalDiff: nationalMargin != null ? (res.repPct - res.demPct) - nationalMargin : null,
      swing,
      electionHref: pastElectionHref("senate", seatUrlId, res.year),
    };
  }).reverse();
}

function isSpecialElection(electionType?: string) {
  return (electionType ?? "").toLowerCase().includes("special");
}

function senateUrlId(id: string): string {
  return id.toLowerCase().replace(/-2$/, "2");
}

/** Every state, alphabetical, for the header's state switcher: opens the seat up in the current
 *  cycle, or Seat 1 when neither is. Both of a state's seat pages show the same list. */
const SENATE_RAIL: RailItem[] = [
  ...senateData.map((r) => ({ value: r.id.replace(/-2$/, ""), label: `${r.name}${isSpecialElection(r.electionType) ? " (special)" : ""}`, href: `/senate/${senateUrlId(r.id)}` })),
  ...senateNoElection
    .filter((e) => !senateData.some((r) => r.id.replace(/-2$/, "") === e.abbr))
    .map((e) => ({ value: e.abbr, label: e.state, href: `/senate/${e.abbr.toLowerCase()}` })),
].sort((a, b) => a.label.localeCompare(b.label));

function StateRail({ abbr }: { abbr: string }) {
  return <RaceRail items={SENATE_RAIL} current={abbr} label="Choose a state's Senate seats" />;
}

const classFact = (n: number | undefined): SeatCard["extra"] => (n == null ? null : { label: "Seat class", value: `Class ${n}` });

/** The state's two seats for the header's switch. */
function seatCards(abbr: string): SeatCard[] {
  const lc = abbr.toLowerCase();
  return ([1, 2] as const).flatMap((seat): SeatCard[] => {
    const id = seat === 2 ? `${lc}2` : lc;
    const href = `/senate/${id}`;
    const race = senateData.find((r) => senateUrlId(r.id) === id);
    if (race) {
      const listed = race.candidates ? [race.candidates.dem, race.candidates.rep].find((c) => c.incumbent) : undefined;
      const incumbent = race.seatHolder ?? listed?.name ?? null;
      const special = isSpecialElection(race.electionType);
      // A 2026 special filled the last two years of a term; a regular race started a six-year one.
      const nextElection = Number(electionYear) + (special ? 2 : 6);
      return [{
        seat, href, extra: classFact(race.seatClass), incumbent, party: listed?.party ?? race.seatParty ?? null,
        photo: incumbent ? candidatePhoto(incumbent, race.state) : null,
        last: lastElection(seatResults("senate", id) ?? race.pastResults, raceResult2026("senate", race.id)), nextElection,
      }];
    }
    const idle = (seat === 2 ? senateHoldovers : senateNoElection).find((e) => e.abbr === abbr);
    if (!idle) return [];
    const latest = [...(idle.pastResults ?? [])].sort((a, b) => b.year - a.year)[0];
    return [{
      seat, href, extra: classFact(latest?.seatClass), incumbent: idle.incumbent, party: incumbentOwnParty(idle.incumbent, idle.party, idle.pastResults),
      photo: candidatePhoto(idle.incumbent, idle.state), last: lastElection(idle.pastResults), nextElection: idle.nextElection,
    }];
  });
}

function SenateHeader({ state, abbr, tint, seat }: { state: string; abbr: string; tint: string; seat: 1 | 2 }) {
  const cards = seatCards(abbr);
  return <SeatHeader office="senate" state={state} abbr={abbr} tint={tint} rail={<StateRail abbr={abbr} />} demographics={<StateDemographicsSubsection abbr={abbr} />} info={cards.find((c) => c.seat === seat)} tabs={{ cards, current: seat }} />;
}

export async function generateStaticParams() {
  return [
    ...senateData.map((race) => ({ id: senateUrlId(race.id) })),
    ...senateNoElection.map((e) => ({ id: e.abbr.toLowerCase() })),
    ...senateHoldovers.map((e) => ({ id: `${e.abbr.toLowerCase()}2` })),
  ];
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const race = senateData.find((r) => senateUrlId(r.id) === id.toLowerCase());
  if (race) return {
    title: `${race.name} — U.S. Senate Seat`,
    description: `Who holds this ${race.name} Senate seat, the ${electionYear} result, its partisan lean and every result since 2012, with the final ${electionYear} forecast.`,
  };
  const noEl = senateNoElection.find((e) => e.abbr.toLowerCase() === id.toLowerCase());
  if (noEl) return { title: `${noEl.state} Senate — No Election in ${electionYear}` };
  const abbr = id.replace(/2$/i, "").toUpperCase();
  const holdover = senateHoldovers.find((e) => e.abbr === abbr);
  if (holdover) return { title: `${holdover.state} Senate (Seat 2) — Incumbent Info` };
  return { title: "Race Not Found" };
}

// ── Shared "no election this cycle" page ─────────────────────────────────────

function partyAccent(party: "D" | "R" | "I") {
  if (party === "R") return "var(--party-rep)";
  if (party === "I") return "var(--party-ind)";
  return "var(--party-dem)";
}

function NoElectionPage({
  state,
  abbr,
  party,
  nextElection,
  termLength,
  raceDesc,
  pastResults,
  pageId,
}: {
  pageId: string;
  state: string;
  abbr: string;
  party: "D" | "R" | "I";
  nextElection: number;
  termLength?: number;
  raceDesc?: string;
  pastResults?: DetailPastResult[];
}) {
  const termYears = termLength ?? 6;

  return (
    <div className="min-h-screen" style={{ background: "var(--app-bg)", color: "var(--app-text-primary)" }}>

      <SenateHeader state={state} abbr={abbr} tint={partyAccent(party)} seat={/2$/.test(pageId) ? 2 : 1} />

      <main className={`${PAGE_CONTAINER} pb-10`}>
        <div className="flex flex-col gap-8">
          <section>
            <AboutRaceCard
              bare
              title="About this Seat"
              description={raceDesc ?? "[Placeholder — overview of this seat, its history, the incumbent's background, key issues, and political context to be filled in.]"}
              items={[]}
            />
          </section>

          {pastResults && pastResults.length > 0 && (
            <section className="empty:hidden">
              <RaceTurnoutGraph data={raceTurnout("senate", pageId, pastResults)} name={`${state} Senate`} />
            </section>
          )}

          {pastResults && pastResults.length > 0 && (
            <section>
              <VoteHistoryTabbedSection
                variant="plain"
                defaultTabKey="race-results"
                tabs={[
                  {
                    key: "race-results",
                    label: "Race Results",
                    content: (
                      <PastElectionResultsSection
                        results={pastResults}
                        state={state}
                        fallbackYears={[nextElection - termYears, nextElection - termYears * 2]}
                        showElectionType
                        showSpecialBadgeForSpecialElections
                        density="compact"
                        cardStyle="ledger"
                        bare
                      />
                    ),
                  },
                  ...(pastResults.length > 0 ? [{
                    key: "graph",
                    label: "Graph",
                    content: <SeatVoteHistoryChart results={pastResults} electionType="Senate" />,
                  }] : []),
                ]}
              />
            </section>
          )}
        </div>
      </main>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default async function SenatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const abbr = id.replace(/2$/i, "").toUpperCase();
  const isSeat2Url = /2$/i.test(id);

  // Case 1: 2026 active race — checked FIRST to avoid collision with holdover entries
  const race = senateData.find((r) => senateUrlId(r.id) === id.toLowerCase());
  if (race) {
    // fall through to race rendering below
  } else if (isSeat2Url) {
    // Case 2: holdover second senator (e.g. /senate/ma2) — seat 2 not up in 2026
    const holdover = senateHoldovers.find((e) => e.abbr === abbr);
    if (holdover) {
      return (
        <NoElectionPage
          pageId={id}
          state={holdover.state}
          abbr={holdover.abbr}
          party={holdover.party}
          nextElection={holdover.nextElection}
          termLength={holdover.termLength}
          raceDesc={holdover.raceDesc}
          pastResults={enrichSenateResults(seatResults("senate", `${holdover.abbr.toLowerCase()}2`) ?? holdover.pastResults, `${holdover.abbr.toLowerCase()}2`)}
        />
      );
    }
  } else {
    // Case 3: seat 1 not up in 2026
    const noEl = senateNoElection.find((e) => e.abbr.toLowerCase() === id.toLowerCase());
    if (noEl) {
      return (
        <NoElectionPage
          pageId={id}
          state={noEl.state}
          abbr={noEl.abbr}
          party={noEl.party}
          nextElection={noEl.nextElection}
          termLength={noEl.termLength}
          raceDesc={noEl.raceDesc}
          pastResults={enrichSenateResults(seatResults("senate", noEl.abbr.toLowerCase()) ?? noEl.pastResults, noEl.abbr.toLowerCase())}
        />
      );
    }
  }

  if (!race) notFound();

  const demPhoto = race.candidates ? candidatePhoto(race.candidates.dem.name, race.state) : null;
  const repPhoto = race.candidates ? candidatePhoto(race.candidates.rep.name, race.state) : null;
  // Every forecast number on this page is the final 2026 forecast, frozen (lib/final2026.ts).
  const card = raceCard("senate", race.id);
  const stateTpl = card.tpl;
  const polling = card.polling;
  const pollMargin = polling.avg?.diff ?? null;
  const projectedMargin = card.projectedMargin;
  const forecast = forecastRace(race);
  const countyProjection = projectRaceResults("senate", race.id);
  // The counted result, which the race page shows in place of the projection (archived in data/forecast-final-2026/).
  const result = raceResult2026("senate", race.id);
  // The race's permanent results page (lib/pastElections.ts), once it is called.
  const resultsHref2026 = pastElectionHref("senate", id, 2026);
  const forecastRating = forecast.rating; // Safe for a decided (same-party or uncontested) race, whatever the margin
  // Headline shares are the projected vote's (shares of all votes, others set aside), except in a
  // same-party contest, where the projection makes no split between the two nominees.
  const useProjectedShares = countyProjection != null && !countyProjection.contest.startsWith("same-party");
  const demVoteShare = useProjectedShares ? countyProjection.shares.dem : parseFloat(((100 - projectedMargin) / 2).toFixed(1));
  const repVoteShare = useProjectedShares ? countyProjection.shares.rep : parseFloat(((100 + projectedMargin) / 2).toFixed(1));
  const enrichedPastResults = enrichSenateResults(seatResults("senate", senateUrlId(race.id)) ?? race.pastResults, senateUrlId(race.id)); // 2026 included once called

  // Prediction-market win probability (Dem share) — averages Polymarket/Kalshi when both exist.
  const marketDemProb = race.polyDem != null && race.kalshiDem != null
    ? (race.polyDem + race.kalshiDem) / 2
    : (race.polyDem ?? race.kalshiDem ?? null);

  return (
    <div className="min-h-screen" style={{ background: "var(--app-bg)", color: "var(--app-text-primary)" }}>

      <SenateHeader state={race.name} abbr={abbr} tint={projectedMarginColor(projectedMargin)} seat={isSeat2Url ? 2 : 1} />

      <main className={`${PAGE_CONTAINER} pb-10`}>
        <div className="flex flex-col gap-8">
          <section>
            <AboutRaceCard
              bare
              title="About this Race"
              description={race.raceDesc ?? "[Placeholder — overview of this Senate seat, its history, key issues, and political context to be filled in.]"}
              items={[]}
            />
            <ForecastLine year={Number(electionYear)} rating={forecastRating} projectedMargin={projectedMargin} pollMargin={pollMargin} marketDemProb={marketDemProb} tpl={stateTpl} />
          </section>

          <section>
            {result ? (<>
              <LedgerSectionHead label="2026 Election" meta={electionResultMeta(result)} right={resultsHref2026 ? <Link prefetch={false} href={resultsHref2026} className="text-[12px] font-semibold hover:underline" style={{ color: "var(--app-text-primary)" }}>Full results →</Link> : undefined} />
              {result.counties.length > 0 ? (
                <ElectionResultSplit
                  rows={(
                    <ElectionResultSection
                      r={result}
                      state={race.state}
                      dem={{ photo: demPhoto, incumbent: race.candidates?.dem.incumbent }}
                      rep={{ photo: repPhoto, incumbent: race.candidates?.rep.incumbent }}
                    />
                  )}
                  map={(
                  <PastElectionMapPanel
                    {...raceMapProps(result, seatSwingBaseline("senate", id, 2026))}
                    stateAbbr={abbr}
                    stateName={race.name}
                    areaSingular={abbr === "LA" ? "parish" : abbr === "AK" ? "borough" : "county"}
                    areaPlural={abbr === "LA" ? "parishes" : abbr === "AK" ? "boroughs" : "counties"}
                    race={{ height: 380, footnote: <ElectionResultFootnote r={result} /> }}
                  />
                  )}
                />
              ) : (<>
                <ElectionResultSection
                  r={result}
                  state={race.state}
                  dem={{ photo: demPhoto, incumbent: race.candidates?.dem.incumbent }}
                  rep={{ photo: repPhoto, incumbent: race.candidates?.rep.incumbent }}
                />
                <ElectionResultFootnote r={result} />
              </>)}
            </>) : (<>
            <LedgerSectionHead label={countyProjection ? "Projected Result" : "Candidates"} meta={countyProjection ? `${countyProjection.votes.toLocaleString()} estimated votes` : undefined} />
            {race.candidates ? (() => {
              const rows = (
                <CandidatesLedgerSection
                  compact
                  candidates={withProjectedVotes([
                    { name: race.candidates.dem.name, state: race.state, party: race.candidates.dem.party, incumbent: race.candidates.dem.incumbent, photo: demPhoto, pct: demVoteShare },
                    { name: race.candidates.rep.name, state: race.state, party: race.candidates.rep.party, incumbent: race.candidates.rep.incumbent, photo: repPhoto, pct: repVoteShare },
                  ], countyProjection)}
                />
              );
              return countyProjection ? <ProjectedVoteSection p={countyProjection} candidates={rows} state={race.state} footnote={false} /> : rows;
            })() : (
              <p className="text-sm italic" style={{ color: "var(--app-text-very-muted)" }}>Candidates TBD</p>
            )}
            {countyProjection && (
              <div className="mt-4">
                <PastElectionCountyMap
                  panelSize="wide"
                  pinTaps="phone"
                  stateAbbr={abbr}
                  stateName={race.name}
                  counties={projectedCountyMapEntries(countyProjection)}
                  demName={countyProjection.demName}
                  repName={countyProjection.repName}
                  demParty={countyProjection.demParty}
                  repParty={countyProjection.repParty}
                  height={240}
                  caption={<div key="caption" className="px-1"><ProjectedVoteFootnote p={countyProjection} /></div>}
                />
              </div>
            )}
            </>)}
          </section>

          {/* The final forecast lives on the race's 2026 results page once it has one; until then, here. */}
          {!resultsHref2026 && <FinalForecastSections office="senate" seatId={senateUrlId(race.id)} />}

          {enrichedPastResults.length > 0 && (
            <section className="empty:hidden">
              <RaceTurnoutGraph data={raceTurnout("senate", id, enrichedPastResults)} name={`${race.name} Senate`} />
            </section>
          )}

          {enrichedPastResults.length > 0 && (
            <section>
              <VoteHistoryTabbedSection
                variant="plain"
                defaultTabKey="race-results"
                tabs={[
                  {
                    key: "race-results",
                    label: "Race Results",
                    content: (
                      <PastElectionResultsSection
                        results={enrichedPastResults}
                        state={race.state}
                        fallbackYears={[]}
                        showElectionType
                        density="compact"
                        cardStyle="ledger"
                        bare
                      />
                    ),
                  },
                  ...(enrichedPastResults.length > 0 ? [{
                    key: "graph",
                    label: "Graph",
                    content: <SeatVoteHistoryChart results={enrichedPastResults} electionType="Senate" forecast={result ? null : { year: electionYear, margin: projectedMargin }} />,
                  }] : []),
                ]}
              />
            </section>
          )}

        </div>
      </main>
    </div>
  );
}
