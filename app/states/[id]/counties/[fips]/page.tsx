import { notFound, permanentRedirect } from "next/navigation";
import { countyPresidentialData } from "@/data/countyPresidentialData";
import { FIPS_TO_STATE } from "@/lib/fips";
import { countyHref } from "@/lib/countyHref";
import { buildCountyPayload, getAreaLabel } from "@/lib/countyPageBuild";
import { CountyProfile } from "@/components/county/CountyProfile";

// The server-built county page. People don't get this: next.config.ts rewrites
// /states/:id/counties/:fips to the static shell (app/county-shell, components/county/CountyShell.tsx),
// which draws the same profile in the browser from public/county-data/. This route answers
// link-preview bots and search engines, so a shared link still previews with the county's name.
//
// 3,100 county pages: rendered on first request and cached until the next deploy rather than
// prebuilt. The figures come from lib/countyPageBuild.ts, the same function that writes the files
// people's pages read.
export const dynamicParams = true;
export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: { params: Promise<{ id: string; fips: string }> }) {
  const { fips } = await params;
  const county = countyPresidentialData[fips];
  if (!county) return { title: "County Not Found" };
  const stateName = FIPS_TO_STATE[fips.slice(0, 2)]?.name ?? county.state;
  const areaLabel = getAreaLabel(county.state);
  return {
    title: `${county.countyName} ${areaLabel}, ${stateName} — Past Election Results`,
    description: `Past presidential, Senate, and Governor election results for ${county.countyName} ${areaLabel}, ${stateName}.`,
  };
}

export default async function CountyPage({ params }: { params: Promise<{ id: string; fips: string }> }) {
  const { id, fips } = await params;
  const county = countyPresidentialData[fips];
  if (!county) notFound();
  // One URL per county: a county reached under another state's path goes to its own.
  if (id !== county.state.toLowerCase()) permanentRedirect(countyHref(fips));
  const page = buildCountyPayload(fips);
  if (!page) notFound();
  return <CountyProfile page={page} />;
}
