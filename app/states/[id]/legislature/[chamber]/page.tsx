import { statesData } from "@/data/statesData";
import { electionYear } from "@/data/forecastData";
import { UNICAMERAL_STATES, type Chamber } from "@/data/stateLegDistricts";
import { chamberName } from "@/lib/stateLegChamberSummary";
import ChamberView, { CHAMBERS, resolveChamber } from "@/components/atlas/ChamberView";

export async function generateStaticParams() {
  const out: { id: string; chamber: Chamber }[] = [];
  for (const s of statesData) {
    if (UNICAMERAL_STATES.has(s.abbr)) out.push({ id: s.id, chamber: "senate" });
    else for (const chamber of CHAMBERS) out.push({ id: s.id, chamber });
  }
  return out;
}

export async function generateMetadata({ params }: { params: Promise<{ id: string; chamber: string }> }) {
  const { id, chamber } = await params;
  const state = resolveChamber(id, chamber);
  if (!state) return { title: "Not Found" };
  const name = chamberName(state.name, chamber as Chamber, UNICAMERAL_STATES.has(state.abbr));
  return {
    title: `${name} Districts`,
    description: `Every ${name} district: incumbents, election results since 2012, presidential results on each map, redistricting history and the ${electionYear} outlook.`,
  };
}

// The view is shared with the district pages under this one (components/atlas/ChamberView.tsx).
export default async function ChamberPage({ params }: { params: Promise<{ id: string; chamber: string }> }) {
  const { id, chamber } = await params;
  return <ChamberView id={id} chamber={chamber} />;
}
