import { specialById, specialResultRows } from "@/lib/specialElections";
import Link from "next/link";
import { houseData, houseDistrictInfo, houseStatewideResults, presPastResults, senateData, senateNoElection, senateHoldovers, electionYear } from "@/lib/raceData";
import { getStatewideMargin, getNationalMargin } from "@/lib/statewideMargins";
import { statewideRacesInDistrict, statewideHref } from "@/lib/statewideRaces";
import { pviHistory } from "@/lib/pviHistory";
import redrawPresMargins from "@/data/redrawPresMargins.json";
import { getRatingColors, projectedMarginColor } from "@/lib/colorScale";
import ForecastLine from "@/components/ForecastLine";
import SeatHeader, { lastElection } from "@/components/SeatHeader";
import { notFound } from "next/navigation";
import { candidatePhoto } from "@/lib/candidatePhotos";
import HouseDistrictCountyMap from "@/components/HouseDistrictCountyMap";
import HouseRedistrictingSection from "@/components/HouseRedistrictingSection";
import ProjectedVoteSection, { withProjectedVotes } from "@/components/ProjectedVoteSection";
import ElectionResultSection, { ElectionResultFootnote, ElectionResultSplit, electionResultMeta, raceMapProps } from "@/components/ElectionResultSection";
import PastElectionMapPanel from "@/components/PastElectionMapPanel";
import { raceResult2026 } from "@/lib/raceResults2026";
import DemographicsStrip from "@/components/DemographicsStrip";
import { districtDemographics, REDRAWN_SINCE_ACS_VINTAGE, TRACT_ESTIMATED_DISTRICTS } from "@/data/demographics";
import { AboutRaceCard, LedgerSubhead, CandidatesLedgerSection, HouseOnlyRecentStatewideResultsSection, LedgerSectionHead, PastElectionResultsSection } from "@/components/RaceDetailSections";
import DistrictVoteHistoryChart from "@/components/DistrictVoteHistoryChart";
import VoteHistoryTabbedSection from "@/components/VoteHistoryTabbedSection";
import RaceTurnoutGraph from "@/components/RaceTurnoutGraph";
import { forecastRace, forecastsFor, raceCard, projectRaceResults, projectedCountyMapEntries } from "@/lib/final2026";
import { senateCandidatesByYear, specialSenateCandidatesByYear } from "@/data/senateCandidatesByYear";
import { governorCandidatesByYear } from "@/data/governorCandidatesByYear";
import { pastElectionHref, raceTurnout, seatResults, seatSwingBaseline, specialPastElectionHref } from "@/lib/pastElections";
import { PAGE_CONTAINER } from "@/lib/pageLayout";
import FinalForecastSections from "@/components/FinalForecastSections";
import { RaceRail, DistrictLocatorMap, StateLocatorMap, type SwitcherDistrict, type RailItem } from "@/components/RaceLocator";
import { ABBR_TO_FIPS } from "@/lib/fips";
import StateTplTrendSection from "@/components/state/StateTplTrendSection";
import { calculateDistrictModel, getTplFit } from "@/lib/tplCompute";
import { tplOverTime } from "@/lib/modelSlices";
import { districtLeanTrend } from "@/lib/leanTrend";
import { shownCandidate } from "@/lib/standard/names";


function statewideRaceHref(stateAbbr: string, raceName: string, year: number): string | undefined {
  if (raceName === "President") return `/states/${stateAbbr.toLowerCase()}`;
  if (raceName.startsWith("Governor")) return `/governor/${stateAbbr.toLowerCase()}`;
  if (!raceName.startsWith("Senate")) return undefined;

  const seats = [
    ...senateData
      .filter((seat) => seat.id.replace(/-2$/, "") === stateAbbr)
      .map((seat) => ({ href: `/senate/${seat.id.toLowerCase().replace(/-2$/, "2")}`, pastResults: seat.pastResults ?? [] })),
    ...senateNoElection
      .filter((seat) => seat.abbr === stateAbbr)
      .map((seat) => ({ href: `/senate/${seat.abbr.toLowerCase()}`, pastResults: seat.pastResults ?? [] })),
    ...senateHoldovers
      .filter((seat) => seat.abbr === stateAbbr)
      .map((seat) => ({ href: `/senate/${seat.abbr.toLowerCase()}2`, pastResults: seat.pastResults ?? [] })),
  ];
  const isSpecial = raceName.toLowerCase().includes("special");
  const matchingSeat = seats.find((seat) => seat.pastResults.some((result) =>
    result.year === year &&
    (result.electionType?.toLowerCase().includes("special") ?? false) === isSpecial
  ));

  if (matchingSeat) return matchingSeat.href;
  const seatClass = year % 6 === 2 ? 1 : year % 6 === 4 ? 2 : 3;
  return seats.find((seat) => seat.pastResults.some((result) => result.seatClass === seatClass))?.href;
}

function statewideCandidates(stateAbbr: string, raceName: string, year: number): { dem?: string; rep?: string } {
  if (raceName === "President") {
    const result = presPastResults[stateAbbr]?.find((entry) => entry.year === year);
    return { dem: result?.demCandidate, rep: result?.repCandidate };
  }
  if (raceName.startsWith("Governor")) return governorCandidatesByYear[stateAbbr]?.[year] ?? {};
  if (raceName.startsWith("Senate")) {
    return raceName.toLowerCase().includes("special")
      ? specialSenateCandidatesByYear[stateAbbr]?.[year] ?? {}
      : senateCandidatesByYear[stateAbbr]?.[year] ?? {};
  }
  return {};
}

function inferCurrentHouseSeatFromPastResults(race: { pastResults?: { demIncumbent?: boolean; repIncumbent?: boolean; demCandidate?: string; repCandidate?: string }[] }) {
  for (const res of race.pastResults ?? []) {
    if (res.demIncumbent && res.demCandidate) return { name: res.demCandidate, party: "D" as const };
    if (res.repIncumbent && res.repCandidate) return { name: res.repCandidate, party: "R" as const };
  }
  return null;
}

export async function generateStaticParams() {
  return houseData.map((race) => ({ id: race.name.toLowerCase() }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const race = houseData.find((r) => r.name.toLowerCase() === id.toLowerCase());
  if (!race) return { title: "Race Not Found" };
  return {
    title: `${race.name} — U.S. House District`,
    description: `Who holds ${race.name}, the ${electionYear} result, its partisan lean and every result since 2012, with the final ${electionYear} forecast.`,
  };
}

export default async function HousePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const race = houseData.find((r) => r.name.toLowerCase() === id.toLowerCase());
  if (!race) notFound();

  const [stateAbbr, districtNum] = race.name.split("-");
  const incumbentCandidate = race.candidates
    ? [race.candidates.dem, race.candidates.rep].find((c) => c.incumbent) ?? null
    : null;
  const inferredSeat = inferCurrentHouseSeatFromPastResults(race);
  const currentRepName = incumbentCandidate?.name ?? race.seatHolder ?? inferredSeat?.name ?? null;
  const currentRepParty = incumbentCandidate?.party ?? race.seatParty ?? inferredSeat?.party ?? null;
  // ACS 2020-24 measures congressional districts on 119th Congress lines. A district redrawn
  // for 2026 shows census tracts re-aggregated onto its new lines instead, and says so; a
  // redrawn state with no such estimate would still describe the district as it was.
  const demographics = districtDemographics[race.id];
  const demographicsNote = TRACT_ESTIMATED_DISTRICTS.has(race.id)
    ? `ACS 2020–24, estimated for the ${electionYear} lines from census tracts.`
    : REDRAWN_SINCE_ACS_VINTAGE.has(stateAbbr)
    ? `ACS 2020–24. ${race.state} enacted a new congressional map for ${electionYear}; these figures are for the district's previous lines.`
    : "ACS 2020–24 5-year estimates.";
  // Every forecast number on this page is the final 2026 forecast, frozen (lib/final2026.ts).
  const card = raceCard("house", race.id);
  const districtTpl = card.tpl;
  // District TPL trend: today's live TPL (not the frozen 2026 forecast's), same as /states/[id].
  const tplDistrictId = parseInt(race.id, 10).toString();
  const districtModel = calculateDistrictModel(tplDistrictId);
  const tplE = getTplFit().E;
  const polling = card.polling;
  const pollMargin = polling.avg?.diff ?? null;
  const projectedMargin = card.projectedMargin;
  const forecast = forecastRace(race);
  const countyProjection = projectRaceResults("house", race.id);
  // The counted result, which the race page shows in place of the projection (archived in data/forecast-2026/).
  const result = raceResult2026("house", race.id);
  // The race's permanent results page (lib/pastElections.ts), once it is called.
  const resultsHref2026 = pastElectionHref("house", race.name, 2026);
  const forecastRating = forecast.rating; // Safe for a decided (same-party or uncontested) race, whatever the margin
  // Headline shares are the projected vote's (shares of all votes, others set aside), except in a
  // same-party contest, where the projection makes no split between the two nominees.
  const useProjectedShares = countyProjection != null && !countyProjection.contest.startsWith("same-party");
  const demVoteShare = useProjectedShares ? countyProjection.shares.dem : parseFloat(((100 - projectedMargin) / 2).toFixed(1));
  const repVoteShare = useProjectedShares ? countyProjection.shares.rep : parseFloat(((100 + projectedMargin) / 2).toFixed(1));
  const demPhoto = race.candidates ? candidatePhoto(race.candidates.dem.name, race.state) : null;
  const repPhoto = race.candidates ? candidatePhoto(race.candidates.rep.name, race.state) : null;

  // Prediction-market win probability (Dem share) — averages Polymarket/Kalshi when both exist.
  const marketDemProb = race.polyDem != null && race.kalshiDem != null
    ? (race.polyDem + race.kalshiDem) / 2
    : (race.polyDem ?? race.kalshiDem ?? null);

  // The map each election was held on: a new plan with every Census (2002, 2012, 2022) and with each
  // mid-decade redraw in houseDistrictInfo that moved this district's lines ("left unchanged" ones
  // don't). Rows on a map older than today's are labelled with it, as the legislature pages do.
  const planStarts = [...new Set([2002, 2012, 2022, ...(houseDistrictInfo[race.id] ?? []).filter((e) => !/\bunchanged\b/i.test(e.description)).map((e) => e.year)])].sort((a, b) => a - b);
  const planOf = (year: number) => planStarts.filter((y) => y <= year).pop() ?? planStarts[0];
  const currentPlan = planOf(electionYear);
  const mapLabelFor = (year: number) => (planOf(year) < currentPlan ? `${planOf(year)} map` : undefined);

  // Newest first, 2026 included once called.
  const regularResultsWithDiff = (seatResults("house", race.name)?.reverse() ?? race.pastResults ?? []).map((res) => {
    const nationalMargin = getNationalMargin("House", res.year);
    return {
      ...res,
      mapLabel: mapLabelFor(res.year),
      nationalDiff: nationalMargin != null ? (res.repPct - res.demPct) - nationalMargin : null,
      electionHref: pastElectionHref("house", race.name.toLowerCase(), res.year),
    };
  });
  // Special elections for the seat sit in the same list, after the regular election of their year
  // when both were on the same ballot (lib/specialElections.ts).
  const specialRows = specialResultRows("house", stateAbbr, race.name)
    .map((r) => ({ ...r, mapLabel: mapLabelFor(r.year), electionHref: specialPastElectionHref(specialById(r.electionHref.replace(/^\/specials\//, ""))!) ?? r.electionHref }));
  const pastResultsWithDiff = [
    ...regularResultsWithDiff.map((r) => ({ ...r, sortKey: `${r.year}-11-99` })),
    ...specialRows.map((r) => ({ ...r, sortKey: r.date })),
  ].sort((x, y) => y.sortKey.localeCompare(x.sortKey));

  const rawStatewideResults = houseStatewideResults[race.id] ?? [];
  const stateDistrictCount = houseData.filter(r => r.state === race.state && r.raceType === "house").length;
  // Year from which the state had multiple districts (for states that recently gained seats)
  const multiDistrictSince: Record<string, number> = { MT: 2022 };

  function prevElectionYear(race: string, year: number): number | null {
    if (race === "President") return year - 4;
    if (race.includes("Senate")) return year - 6;
    if (race.includes("Governor")) return (stateAbbr === "NH" || stateAbbr === "VT") ? year - 2 : year - 4;
    return null;
  }

  const statewideResultsWithDiff = rawStatewideResults.map((res) => {
    const candidates = statewideCandidates(stateAbbr, res.race, res.year);
    const districtMargin = res.demPct - res.repPct;
    const statewideMargin = getStatewideMargin(stateAbbr, res.year, res.race);
    const nationalMargin = getNationalMargin(res.race, res.year);
    const prevYear = prevElectionYear(res.race, res.year);
    const prevRes = prevYear != null
      ? rawStatewideResults.find((r) => r.race === res.race && r.year === prevYear)
      : null;
    const swing = prevRes != null
      ? parseFloat(((prevRes.demPct - prevRes.repPct) - districtMargin).toFixed(1))
      : null;
    return {
      ...res,
      raceHref: statewideRaceHref(stateAbbr, res.race, res.year),
      demCandidate: candidates.dem,
      repCandidate: candidates.rep,
      demShown: shownCandidate(candidates.dem, stateAbbr),
      repShown: shownCandidate(candidates.rep, stateAbbr),
      stateDiff: stateDistrictCount > 1 && statewideMargin != null && res.year >= (multiDistrictSince[stateAbbr] ?? 0) ? districtMargin + statewideMargin : null,
      nationalDiff: nationalMargin != null ? -districtMargin - nationalMargin : null,
      swing,
    };
  });

  // The state's other statewide offices (attorney general, secretary of state…) inside this district,
  // each on the lines of its own year. A race with one candidate is left out: its district figure says nothing.
  const stateOfficeResults = statewideRacesInDistrict(race.id)
    .filter(({ race: sw }) => sw.result.demCandidate && sw.result.repCandidate)
    .map(({ seat, race: sw, row }) => ({
      year: sw.year,
      race: `${seat.label}${sw.special ? " (special)" : ""}`,
      raceHref: statewideHref(seat.seatId, sw.year),
      demCandidate: sw.result.demCandidate,
      repCandidate: sw.result.repCandidate,
      demShown: shownCandidate(sw.result.demCandidate, stateAbbr),
      repShown: shownCandidate(sw.result.repCandidate, stateAbbr),
      demLabel: sw.result.demParty ?? "D",
      repLabel: sw.result.repParty ?? "R",
      demPct: row.demPct,
      repPct: row.repPct,
      demVotes: row.demVotes,
      repVotes: row.repVotes,
      stateDiff: stateDistrictCount > 1 && sw.year >= (multiDistrictSince[stateAbbr] ?? 0) ? parseFloat(((row.demPct - row.repPct) + (sw.result.margin ?? 0)).toFixed(1)) : null,
    }));

  const PVI_DISPLAY_YEARS = [2026, 2024, 2022, 2020, 2018, 2016] as const;
  const districtPviByYear = pviHistory[race.id] ?? {};
  const redrawMargins = redrawPresMargins as Record<string, Record<string, { pres: number; old: number | null; new: number }>>;
  const boundaryByYear = new Map((houseDistrictInfo[race.id] ?? []).map(e => [e.year, e]));
  const boundaryEntries = PVI_DISPLAY_YEARS
    .filter(year => districtPviByYear[year] != null || boundaryByYear.has(year))
    .map(year => {
      const boundary = boundaryByYear.get(year);
      const pvi = districtPviByYear[year];
      return {
        year,
        pvi,
        description: boundary?.description,
        // The previous presidential election on the old lines and on the new ones
        // (scripts/build-redraw-pres-margins.ts).
        redraw: boundary ? redrawMargins[race.id]?.[String(year)] : undefined,
        boundaryChanged: !!boundary,
      };
    });

  // The state's districts, by number, for the header's switcher: each labelled with who holds the
  // seat and colored on the locator map by its forecast rating (one district = none).
  const stateFips = ABBR_TO_FIPS[stateAbbr];
  const houseForecasts = new Map(forecastsFor("house").map((f) => [f.id, f]));
  const switcherDistricts: SwitcherDistrict[] = houseData
    .filter((r) => r.state === race.state)
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
    .map((r) => {
      const num = r.name.split("-")[1];
      const holder = [r.candidates?.dem, r.candidates?.rep].find((c) => c?.incumbent) ?? (r.seatHolder ? { name: r.seatHolder, party: r.seatParty } : inferCurrentHouseSeatFromPastResults(r));
      const rating = houseForecasts.get(r.id)?.rating;
      return {
        name: r.name,
        label: `${r.name} · ${holder ? `${holder.name}${holder.party ? ` (${holder.party})` : ""}` : "Open seat"}`,
        geoid: `${stateFips}${num === "AL" ? "00" : num.padStart(2, "0")}`,
        fill: rating ? getRatingColors(rating).bg : "var(--app-tab-bg)",
      };
    });

  const railItems: RailItem[] = switcherDistricts.map((d) => ({ value: d.name, label: d.label, href: `/house/${d.name.toLowerCase()}` }));

  return (
    <div className="min-h-screen" style={{ background: "var(--app-bg)", color: "var(--app-text-primary)" }}>

      <SeatHeader
        office="house"
        state={race.state}
        abbr={stateAbbr}
        district={race.name}
        tint={projectedMarginColor(projectedMargin)}
        rail={<RaceRail items={railItems} current={race.name} label="Choose a district" />}
        map={switcherDistricts.length > 1
          ? <DistrictLocatorMap stateAbbr={stateAbbr} districts={switcherDistricts} current={race.name} note={`colored by ${electionYear} forecast rating`} />
          : <StateLocatorMap stateAbbr={stateAbbr} fill={getRatingColors(forecastRating).bg} label={`${race.state}, an at-large district`} />}
        demographics={demographics && (
          <>
            <LedgerSubhead rule={false} label="Demographics" meta={demographicsNote} />
            <DemographicsStrip {...demographics} layout="grid" />
          </>
        )}
        info={{
          incumbent: currentRepName,
          party: currentRepParty,
          photo: currentRepName ? candidatePhoto(currentRepName, race.state) : null,
          last: lastElection(seatResults("house", race.name) ?? race.pastResults, result),
          nextElection: Number(electionYear) + 2,
          extra: { label: "Term length", value: "2 years" },
        }}
      />

      <main className={`${PAGE_CONTAINER} pb-10`}>
        <div className="flex flex-col gap-8">
          <section>
            <AboutRaceCard
              bare
              title="About this District"
              description={race.raceDesc}
              items={[]}
            />
            <ForecastLine year={Number(electionYear)} rating={forecastRating} projectedMargin={projectedMargin} pollMargin={pollMargin} marketDemProb={marketDemProb} tpl={districtTpl} />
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
                    {...raceMapProps(result, seatSwingBaseline("house", race.name, 2026), { piecesUrl: `/house-county-pieces/${electionYear}/${stateAbbr}.json`, district: districtNum === "AL" ? 1 : parseInt(districtNum, 10), label: race.name })}
                    stateAbbr={stateAbbr}
                    stateName={race.state}
                    areaSingular={stateAbbr === "LA" ? "parish" : stateAbbr === "AK" ? "borough" : "county"}
                    areaPlural={stateAbbr === "LA" ? "parishes" : stateAbbr === "AK" ? "boroughs" : "counties"}
                    race={{ height: 380, footnote: <ElectionResultFootnote r={result} house /> }}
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
                <ElectionResultFootnote r={result} house />
              </>)}
            </>) : (<>
            <LedgerSectionHead label={countyProjection ? "Projected Result" : "Candidates"} meta={countyProjection ? `${countyProjection.votes.toLocaleString()} estimated votes` : undefined} />
            {(() => {
              const rows = (
                <CandidatesLedgerSection
                  compact
                  candidates={withProjectedVotes(race.candidates
                    ? [
                        { name: race.candidates.dem.name, state: race.state, party: race.candidates.dem.party, incumbent: race.candidates.dem.incumbent, photo: demPhoto, pct: demVoteShare },
                        { name: race.candidates.rep.name, state: race.state, party: race.candidates.rep.party, incumbent: race.candidates.rep.incumbent, photo: repPhoto, pct: repVoteShare },
                      ]
                    : [
                        { name: "Democrat", party: "D", pct: demVoteShare, placeholder: true },
                        { name: "Republican", party: "R", pct: repVoteShare, placeholder: true },
                      ], countyProjection)}
                />
              );
              return countyProjection ? <ProjectedVoteSection p={countyProjection} candidates={rows} state={race.state} footnote={false} /> : rows;
            })()}
            {countyProjection && (
              <div className="mt-4">
                <HouseDistrictCountyMap
                  pinTaps="phone"
                  stateContext
                  panelSize="wide"
                  piecesUrl={`/house-county-pieces/${electionYear}/${stateAbbr}.json`}
                  district={districtNum === "AL" ? 1 : parseInt(districtNum, 10)}
                  districtLabel={race.name}
                  stateAbbr={stateAbbr}
                  counties={projectedCountyMapEntries(countyProjection)}
                  demName={countyProjection.demName}
                  repName={countyProjection.repName}
                  demParty={countyProjection.demParty}
                  repParty={countyProjection.repParty}
                  height={240}
                  caption={
                    <div className="px-1 pt-2 text-[11px]" style={{ color: "var(--app-text-very-muted)" }}>
                      Projected {electionYear} margin by county, from the district forecast and each county&apos;s lean. <Link href="/analysis/internal-methodology/turnout#county-results" className="underline underline-offset-2" prefetch={false}>How this is built</Link>.
                    </div>
                  }
                />
              </div>
            )}
            </>)}
          </section>

          {/* The final forecast lives on the race's 2026 results page once it has one; until then, here. */}
          {!resultsHref2026 && <FinalForecastSections office="house" seatId={race.name} />}

          {/* The seat's regular elections under this district number, whatever map each was held on. */}
          <section className="empty:hidden">
            <RaceTurnoutGraph data={raceTurnout("house", race.name, regularResultsWithDiff).map((t) => ({ ...t, mapLabel: mapLabelFor(t.year) }))} name={race.name} />
          </section>

          <section>
            <VoteHistoryTabbedSection
              variant="plain"
              defaultTabKey="race-results"
              height="440px"
              tabs={[
                {
                  key: "race-results",
                  label: "Race Results",
                  fullHeight: true,
                  content: (
                    <PastElectionResultsSection
                      results={pastResultsWithDiff}
                      state={race.state}
                      fallbackYears={[2024, 2022, 2020]}
                      showElectionType={specialRows.length > 0}
                      density="compact"
                      cardStyle="ledger"
                      bare
                    />
                  ),
                },
                {
                  key: "statewide-results",
                  label: "Statewide",
                  content: <HouseOnlyRecentStatewideResultsSection results={statewideResultsWithDiff} state={stateAbbr} density="compact" cardStyle="ledger" bare />,
                },
                ...(stateOfficeResults.length > 0 ? [{
                  key: "state-offices",
                  label: "State Offices",
                  content: (
                    <>
                      <HouseOnlyRecentStatewideResultsSection results={stateOfficeResults} state={stateAbbr} density="compact" cardStyle="ledger" bare />
                      <p className="mt-2 text-[11px]" style={{ color: "var(--app-text-very-muted)" }}>
                        Each race on the district&apos;s lines of that year. Whole counties are exact; a county divided between districts is split with the office&apos;s precinct returns where they are on file, otherwise the way its top-of-the-ticket vote split.
                      </p>
                    </>
                  ),
                }] : []),
                ...((pastResultsWithDiff.length > 0 || statewideResultsWithDiff.length > 0) ? [{
                  key: "chart",
                  label: "Graph",
                  content: <DistrictVoteHistoryChart houseResults={regularResultsWithDiff} statewideResults={statewideResultsWithDiff} forecast={result ? null : { year: electionYear, margin: projectedMargin }} />,
                }] : []),
              ]}
            />
          </section>

          <StateTplTrendSection
            abbr={stateAbbr}
            name={race.name}
            title="District TPL trend"
            href={`/model/${stateAbbr.toLowerCase()}#${race.name.toLowerCase()}`}
            className=""
            tpl={districtModel.races.length > 0 && Number.isFinite(districtModel.tpl) ? districtModel.tpl : null}
            yearAggregations={districtModel.yearAggregations.map((a) => ({ ...a, env: tplE[a.year] ?? 0 }))}
            overTime={tplOverTime(districtModel)}
            trend={districtLeanTrend(tplDistrictId)}
          />

          {boundaryEntries.length > 0 && (
            <section>
              <LedgerSectionHead label="Redistricting History" />
              <HouseRedistrictingSection raceId={race.id} stateAbbr={stateAbbr} label={`${stateAbbr}-${districtNum === "AL" ? "AL" : parseInt(districtNum, 10)}`} entries={boundaryEntries} />
            </section>
          )}

        </div>
      </main>
    </div>
  );
}
