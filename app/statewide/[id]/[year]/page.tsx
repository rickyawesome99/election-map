import { notFound } from "next/navigation";
import PastElectionPage from "@/components/PastElectionPage";
import { getPastElection, listPastElections } from "@/lib/pastElections";

// One page per election of a tracked statewide office (attorney general, secretary of state,
// a separately elected lieutenant governor, a single-seat commission contest…), 2016 through the
// current year: /statewide/tx-attorney-general/2022. The offices are chosen in
// data/statewideOffices.json and their results built by scripts/statewide/build_results.py.

export const dynamicParams = false;

export async function generateStaticParams() {
  return listPastElections("statewide");
}

export async function generateMetadata({ params }: { params: Promise<{ id: string; year: string }> }) {
  const { id, year } = await params;
  const e = getPastElection("statewide", id, parseInt(year, 10));
  if (!e) return { title: "Election Not Found" };
  const winner = e.winner === "dem" ? e.dem : e.rep;
  const loser = e.winner === "dem" ? e.rep : e.dem;
  const title = `${e.stateName} ${e.officeLabel} ${e.year}${e.isSpecial ? " Special" : ""}`;
  return {
    title: e.uncontested ? `${title}: ${winner.name} wins unopposed` : `${title}: ${winner.name} defeats ${loser.name}`,
    description: `${e.year} ${e.stateName} ${e.officeLabel} election results: ${winner.name} ${winner.pct.toFixed(1)}%${e.uncontested ? "" : `, ${loser.name} ${loser.pct.toFixed(1)}%`}. County map and county table.`,
  };
}

export default async function Page({ params }: { params: Promise<{ id: string; year: string }> }) {
  const { id, year } = await params;
  const e = getPastElection("statewide", id, parseInt(year, 10));
  if (!e) notFound();
  return <PastElectionPage election={e} />;
}
