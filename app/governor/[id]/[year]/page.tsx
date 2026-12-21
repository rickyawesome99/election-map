import { notFound } from "next/navigation";
import PastElectionPage from "@/components/PastElectionPage";
import FinalForecastSections, { hasFinalForecast } from "@/components/FinalForecastSections";
import { getPastElectionBySegment, listPastElections } from "@/lib/pastElections";

// One page per past Governor election, nested under its seat: the URL that seat pages,
// candidate pages, state pages and county pages link to for a specific past result.

export const dynamicParams = false;

export async function generateStaticParams() {
  return listPastElections("governor");
}

export async function generateMetadata({ params }: { params: Promise<{ id: string; year: string }> }) {
  const { id, year } = await params;
  const e = getPastElectionBySegment("governor", id, year);
  if (!e) return { title: "Election Not Found" };
  const winner = e.winner === "dem" ? e.dem : e.rep;
  const loser = e.runnerUp ?? (e.winner === "dem" ? e.rep : e.dem);
  return {
    title: `${e.stateName} ${e.officeLabel} ${e.year}${e.isSpecial ? " Special" : ""}: ${winner.name} defeats ${loser.name}`,
    description: `${e.year} ${e.stateName} ${e.officeLabel} election results: ${winner.name} ${winner.pct.toFixed(1)}%, ${loser.name} ${loser.pct.toFixed(1)}%. County map, TPL expected margin, WAR and polling error.`,
  };
}

export default async function Page({ params }: { params: Promise<{ id: string; year: string }> }) {
  const { id, year } = await params;
  const e = getPastElectionBySegment("governor", id, year);
  if (!e) notFound();
  // 2026: the race's final forecast, archived here from the seat page.
  const forecast = /^\d{4}$/.test(year) && hasFinalForecast("governor", e.seatId, e.year)
    ? <FinalForecastSections office="governor" seatId={e.seatId} sectionClassName="mt-6" pollsLabel="Polls in the forecast" />
    : undefined;
  return <PastElectionPage election={e} forecast={forecast} />;
}
