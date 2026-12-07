import Link from "next/link";
import { senateData, houseData, governorData, electionYear } from "@/data/forecastData";
import { alignedParty } from "@/data/raceEligibility";
import { forecastRace, raceCard, getRaceForecastHistory } from "@/lib/final2026";
import { ForecastCalculationCard, FundraisingLedgerSection, LedgerSectionHead, LedgerSubhead, RacePollsSection } from "@/components/RaceDetailSections";
import { RaceForecastTrend } from "@/components/ForecastTrend";
import FinalForecastPill from "@/components/FinalForecastPill";

// The final 2026 forecast for one race, archived (user, 2026-12-06): Forecast Calculation +
// Forecast Over Time, the polls it read, and fundraising, all from the frozen archive
// (lib/final2026.ts). It sits on the race's 2026 past-election page, between the Polls and
// Counties sections; the seat page shows it only while the race has no 2026 page.

export type ForecastOffice = "senate" | "house" | "governor";

/** The 2026 race behind a seat URL id ("ga", "ga2", "pa-07"), or null when the seat had no 2026 race. */
function raceFor(office: ForecastOffice, seatId: string) {
  const id = seatId.toLowerCase();
  if (office === "senate") return senateData.find((r) => r.id.toLowerCase().replace(/-2$/, "2") === id) ?? null;
  if (office === "house") return houseData.find((r) => r.name.toLowerCase() === id) ?? null;
  return governorData.find((r) => r.id.toLowerCase() === id) ?? null;
}

export function hasFinalForecast(office: ForecastOffice, seatId: string, year: number): boolean {
  return year === electionYear && raceFor(office, seatId) != null;
}

export default function FinalForecastSections({ office, seatId, sectionClassName, pollsLabel = "Polls" }: {
  office: ForecastOffice;
  seatId: string;
  /** Spacing for each <section>: the past-election page spaces by margin, the seat page by its flex gap. */
  sectionClassName?: string;
  /** The past-election page has its own Polls section above, so it names this one apart. */
  pollsLabel?: string;
}) {
  const race = raceFor(office, seatId);
  if (!race) return null;
  const abbr = (office === "house" ? race.name.split("-")[0] : race.id.split("-")[0]).toLowerCase();
  const card = raceCard(office, race.id);
  const forecast = forecastRace(race);
  const raceHistory = getRaceForecastHistory(office, race);
  const { polling, moneyTerm, fundraising } = card;
  const incumbent = race.candidates ? [race.candidates.dem, race.candidates.rep].find((c) => c.incumbent) ?? null : null;
  const dem = race.candidates?.dem, rep = race.candidates?.rep;

  return (<>
    <section className={sectionClassName}>
      <LedgerSectionHead label="Forecast Calculation" right={<FinalForecastPill />} rightClassName="self-center -my-1.5" />
      <ForecastCalculationCard
        bare
        tpl={card.tpl}
        genericBallot={card.gb}
        tplLabel={office === "house" ? "District TPL" : "State TPL"}
        tplHref={office === "house" ? `/model/${abbr}#${race.name.toLowerCase()}` : `/model/${abbr}`}
        incumbentPts={card.incumbentPts}
        appointedIncumbent={office !== "house" && incumbent?.appointed ? alignedParty(incumbent) : null}
        fundraisingPts={fundraising ? moneyTerm.pts : null}
        moneyTerm={moneyTerm}
        candidatePts={card.quality.pts}
        candidateDetail={card.quality}
        polling={polling}
        projectedMargin={card.projectedMargin}
        probabilityD={forecast.probability}
        interval80={forecast.interval80}
      />
      {raceHistory && (<>
        <LedgerSubhead rule={false} top="mt-3" label="Forecast Over Time" meta={<Link href="/analysis/internal-methodology#over-time" className="underline underline-offset-2" prefetch={false}>How this is built</Link>} />
        <RaceForecastTrend inline dates={raceHistory.dates} probD={raceHistory.probD} margins={raceHistory.margins}
          dem={{ name: dem?.name ?? "Democrat", party: dem?.party ?? "D" }}
          rep={{ name: rep?.name ?? "Republican", party: rep?.party ?? "R" }} />
      </>)}
    </section>

    {polling.avg && dem && rep && (
      <section className={sectionClassName}>
        <LedgerSectionHead label={pollsLabel} meta={`${polling.avg.n} pollster${polling.avg.n === 1 ? "" : "s"} (${polling.avg.nEff.toFixed(1)} effective) · ${Math.round(polling.weight * 100)}% of the projection`} />
        <RacePollsSection polling={polling} demName={dem.name} repName={rep.name} demParty={dem.party ?? "D"} repParty={rep.party ?? "R"} />
      </section>
    )}

    <section className={sectionClassName}>
      <LedgerSectionHead label="Fundraising" />
      <FundraisingLedgerSection
        dem={fundraising?.dem ?? null}
        rep={fundraising?.rep ?? null}
        demName={dem?.name}
        repName={rep?.name}
        source={card.fundraisingSource}
        pendingNote={office === "governor" ? "gubernatorial campaigns file with the state rather than the FEC, and those filings are still being collected" : `no ${electionYear} FEC filings on record for this race yet`}
        fundraisingPts={moneyTerm.pts}
        typicalGapPct={moneyTerm.structuralGapPct}
        detail={office === "governor" ? undefined : card.financeDetail}
      />
    </section>
  </>);
}
