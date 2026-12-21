import { swingMargin } from "@/lib/rowMargin";
import Link from "next/link";
import { governorData, governorNoElection, NoElectionEntry, electionYear, type PastResult } from "@/data/forecastData";
import { projectedMarginColor } from "@/lib/colorScale";
import ForecastLine from "@/components/ForecastLine";
import SeatHeader, { lastElection } from "@/components/SeatHeader";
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


// abbr is the state's two letters; each row links to its /governor/[id]/[year] page when one exists.
function enrichGovResults(pastResults: PastResult[] | undefined, abbr: string): DetailPastResult[] {
  if (!pastResults?.length) return [];
  const sorted = [...pastResults].sort((a, b) => a.year - b.year);
  return sorted.map((res, i) => {
    const nationalMargin = getNationalMargin("Governor", res.year);
    const swing = i > 0
      ? parseFloat((swingMargin(res) - swingMargin(sorted[i - 1])).toFixed(1))
      : null;
    return {
      ...res,
      nationalDiff: nationalMargin != null ? (res.repPct - res.demPct) - nationalMargin : null,
      swing,
      electionHref: pastElectionHref("governor", abbr.toLowerCase(), res.year),
    };
  }).reverse();
}

export async function generateStaticParams() {
  return [
    ...governorData.map((race) => ({ id: race.id.toLowerCase() })),
    ...governorNoElection.map((e) => ({ id: e.abbr.toLowerCase() })),
  ];
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const race = governorData.find((r) => r.id.toLowerCase() === id.toLowerCase());
  if (race) return {
    title: `${race.name} Governor`,
    description: `Who holds the ${race.name} governorship, the ${electionYear} result, its partisan lean and every result since 2012, with the final ${electionYear} forecast.`,
  };
  const noEl = governorNoElection.find((e) => e.abbr.toLowerCase() === id.toLowerCase());
  if (noEl) return { title: `${noEl.state} Governor — No Election in ${electionYear}` };
  return { title: "Race Not Found" };
}

function partyAccent(party: "D" | "R" | "I") {
  if (party === "R") return "var(--party-rep)";
  if (party === "I") return "var(--party-ind)";
  return "var(--party-dem)";
}

function NoElectionPage({ entry }: { entry: NoElectionEntry }) {
  const enrichedPastResults = enrichGovResults(entry.pastResults, entry.abbr);

  return (
    <div className="min-h-screen" style={{ background: "var(--app-bg)", color: "var(--app-text-primary)" }}>

      <SeatHeader
        office="governor"
        state={entry.state}
        abbr={entry.abbr}
        tint={partyAccent(entry.party)}
        rail={<StateRail abbr={entry.abbr} />}
        demographics={<StateDemographicsSubsection abbr={entry.abbr} />}
        info={{
          incumbent: entry.incumbent,
          party: entry.party,
          photo: candidatePhoto(entry.incumbent, entry.state),
          last: lastElection(entry.pastResults),
          nextElection: entry.nextElection,
          extra: termFact(entry.termLength),
        }}
      />

      <main className={`${PAGE_CONTAINER} pb-10`}>
        <div className="flex flex-col gap-8">
          <section>
            <AboutRaceCard
              bare
              title="About this Seat"
              description={entry.raceDesc ?? `[Placeholder — overview of the ${entry.state} governorship, its powers, the incumbent's background, key issues, and political context to be filled in.]`}
              items={[]}
            />
          </section>

          <section className="empty:hidden">
            <RaceTurnoutGraph data={raceTurnout("governor", entry.abbr, enrichedPastResults)} name={`${entry.state} governor`} />
          </section>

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
                      state={entry.state}
                      fallbackYears={[entry.nextElection - 4, entry.nextElection - 8]}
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
                  content: <SeatVoteHistoryChart results={enrichedPastResults} electionType="Governor" />,
                }] : []),
              ]}
            />
          </section>
        </div>
      </main>
    </div>
  );
}

/** Every state, alphabetical, for the header's state switcher. */
const GOVERNOR_RAIL: RailItem[] = [
  ...governorData.map((r) => ({ abbr: r.id, label: r.name })),
  ...governorNoElection.map((e) => ({ abbr: e.abbr, label: e.state })),
]
  .map(({ abbr, label }) => ({ value: abbr.toUpperCase(), label, href: `/governor/${abbr.toLowerCase()}` }))
  .sort((a, b) => a.label.localeCompare(b.label));

function StateRail({ abbr }: { abbr: string }) {
  return <RaceRail items={GOVERNOR_RAIL} current={abbr.toUpperCase()} label="Choose a state's governor" />;
}

const termFact = (years: number | undefined) => (years == null ? null : { label: "Term length", value: `${years} years` });

export default async function GovernorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const noEl = governorNoElection.find((e) => e.abbr.toLowerCase() === id.toLowerCase());
  if (noEl) return <NoElectionPage entry={noEl} />;

  const race = governorData.find((r) => r.id.toLowerCase() === id.toLowerCase());
  if (!race) notFound();

  const demPhoto = race.candidates ? candidatePhoto(race.candidates.dem.name, race.state) : null;
  const repPhoto = race.candidates ? candidatePhoto(race.candidates.rep.name, race.state) : null;
  const incumbent = race.candidates
    ? [race.candidates.dem, race.candidates.rep].find((c) => c.incumbent) ?? null
    : null;
  // Every forecast number on this page is the final 2026 forecast, frozen (lib/final2026.ts).
  const card = raceCard("governor", race.id);
  const stateTpl = card.tpl;
  const polling = card.polling;
  const pollMargin = polling.avg?.diff ?? null;
  const projectedMargin = card.projectedMargin;
  const forecast = forecastRace(race);
  const countyProjection = projectRaceResults("governor", race.id);
  // The counted result, which the race page shows in place of the projection (archived in data/forecast-final-2026/).
  const result = raceResult2026("governor", race.id);
  // The race's permanent results page (lib/pastElections.ts), once it is called.
  const resultsHref2026 = pastElectionHref("governor", id, 2026);
  const forecastRating = forecast.rating; // Safe for a decided (same-party or uncontested) race, whatever the margin
  // Headline shares are the projected vote's (shares of all votes, others set aside), except in a
  // same-party contest, where the projection makes no split between the two nominees.
  const useProjectedShares = countyProjection != null && !countyProjection.contest.startsWith("same-party");
  const demVoteShare = useProjectedShares ? countyProjection.shares.dem : parseFloat(((100 - projectedMargin) / 2).toFixed(1));
  const repVoteShare = useProjectedShares ? countyProjection.shares.rep : parseFloat(((100 + projectedMargin) / 2).toFixed(1));
  const currentGovernorName = race.seatHolder ?? incumbent?.name ?? null;
  const currentGovernorParty = incumbent?.party ?? race.seatParty ?? null;
  const enrichedPastResults = enrichGovResults(seatResults("governor", race.id) ?? race.pastResults, race.id); // 2026 included once called

  // Prediction-market win probability (Dem share) — averages Polymarket/Kalshi when both exist.
  const marketDemProb = race.polyDem != null && race.kalshiDem != null
    ? (race.polyDem + race.kalshiDem) / 2
    : (race.polyDem ?? race.kalshiDem ?? null);

  return (
    <div className="min-h-screen" style={{ background: "var(--app-bg)", color: "var(--app-text-primary)" }}>

      <SeatHeader
        office="governor"
        state={race.name}
        abbr={race.id}
        tint={projectedMarginColor(projectedMargin)}
        rail={<StateRail abbr={race.id} />}
        demographics={<StateDemographicsSubsection abbr={race.id} />}
        info={{
          incumbent: currentGovernorName,
          party: currentGovernorParty,
          photo: currentGovernorName ? candidatePhoto(currentGovernorName, race.state) : null,
          last: lastElection(seatResults("governor", race.id) ?? race.pastResults, result),
          nextElection: race.termLength ? Number(electionYear) + race.termLength : null,
          extra: termFact(race.termLength),
        }}
      />

      <main className={`${PAGE_CONTAINER} pb-10`}>
        <div className="flex flex-col gap-8">
          <section>
            <AboutRaceCard
              bare
              title="About this Race"
              description={race.raceDesc ?? "[Placeholder — overview of this gubernatorial race, the powers of the office, key issues, and political context to be filled in.]"}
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
                    {...raceMapProps(result, seatSwingBaseline("governor", id, 2026))}
                    stateAbbr={id.toUpperCase()}
                    stateName={race.name}
                    areaSingular={id.toUpperCase() === "LA" ? "parish" : id.toUpperCase() === "AK" ? "borough" : "county"}
                    areaPlural={id.toUpperCase() === "LA" ? "parishes" : id.toUpperCase() === "AK" ? "boroughs" : "counties"}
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
                  stateAbbr={id.toUpperCase()}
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
          {!resultsHref2026 && <FinalForecastSections office="governor" seatId={race.id} />}

          <section className="empty:hidden">
            <RaceTurnoutGraph data={raceTurnout("governor", race.id, enrichedPastResults)} name={`${race.name} governor`} />
          </section>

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
                      fallbackYears={[2022, 2018, 2014]}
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
                  content: <SeatVoteHistoryChart results={enrichedPastResults} electionType="Governor" forecast={result ? null : { year: electionYear, margin: projectedMargin }} />,
                }] : []),
              ]}
            />
          </section>

        </div>
      </main>
    </div>
  );
}
