import { notFound } from "next/navigation";
import { UNICAMERAL_STATES, type Chamber } from "@/data/stateLegDistricts";
import { chamberName } from "@/lib/stateLegChamberSummary";
import { districtPath, districtTitle } from "@/lib/stateLegAtlas";
import { readAtlasDistrict } from "@/lib/stateLegAtlasServer";
import ChamberView, { resolveChamber } from "@/components/atlas/ChamberView";

// A legislative district's own address (user, 2026-11-30): /states/oh/legislature/house/31. Until
// then a district was a hash on the chamber page, which no server or search engine ever saw. The
// page is the chamber page's view with this district open and sent in the HTML; moving on to other
// districts happens in the browser (LegislativeAtlas), with no further request to this route.
//
// 6,814 districts: none are built ahead of time. Each is rendered on its first request and kept,
// as the candidate pages are.
export const dynamicParams = true;

export async function generateStaticParams() {
  return [];
}

type Params = { id: string; chamber: string; district: string };

function find({ id, chamber, district }: Params) {
  const state = resolveChamber(id, chamber);
  if (!state) return null;
  const found = readAtlasDistrict(state.abbr, chamber as Chamber, district);
  return found ? { state, chamber: chamber as Chamber, ...found } : null;
}

export async function generateMetadata({ params }: { params: Promise<Params> }) {
  const hit = find(await params);
  if (!hit) return { title: "District Not Found" };
  const { state, chamber, district } = hit;
  const title = districtTitle(chamberName(state.name, chamber, UNICAMERAL_STATES.has(state.abbr)), district.key, district.label);
  const held = district.incumbents.map((i) => `${i.name} (${i.party})`).join(", ");
  return {
    title,
    description: `${title}${held ? `, held by ${held}` : ""}: election results since 2012, presidential results on each map, partisan lean, candidates and redistricting history.`,
    alternates: { canonical: districtPath(state.id, chamber, district.key) },
  };
}

export default async function DistrictPage({ params }: { params: Promise<Params> }) {
  const p = await params;
  const hit = find(p);
  if (!hit) notFound();
  // An address in another spelling of the slug (…/house/BE1) still names the district; the canonical link above says which is the real one.
  return <ChamberView id={p.id} chamber={p.chamber} initial={{ district: hit.district, eras: hit.eras }} />;
}
