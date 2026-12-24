import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/siteUrl";
import { countyPresidentialData } from "@/lib/countyPresidentialData";
import { getAllCandidateSlugs } from "@/lib/candidateIndex";
import { candidateAddress, standardOnlyPeople } from "@/lib/candidatePages";
import { getAllStateLegCandidateSlugs } from "@/lib/stateLegCandidateIndex";
import { statewideOwnPeople } from "@/lib/statewideCandidatePages";
// Each dynamic route's own page list, so the sitemap cannot drift from what the site builds.
import { generateStaticParams as housePages } from "@/app/house/[id]/page";
import { generateStaticParams as senatePages } from "@/app/senate/[id]/page";
import { generateStaticParams as governorPages } from "@/app/governor/[id]/page";
import { generateStaticParams as pastHousePages } from "@/app/house/[id]/[year]/page";
import { generateStaticParams as pastSenatePages } from "@/app/senate/[id]/[year]/page";
import { generateStaticParams as pastGovernorPages } from "@/app/governor/[id]/[year]/page";
import { generateStaticParams as pastPresidentPages } from "@/app/president/[id]/[year]/page";
import { generateStaticParams as statePages } from "@/app/states/[id]/page";
import { generateStaticParams as modelStatePages } from "@/app/model/[abbr]/page";
import { generateStaticParams as precinctDistrictPages } from "@/app/analysis/districts/[slug]/page";
import { generateStaticParams as pollsterPages } from "@/app/analysis/pollsters/[slug]/page";
import { generateStaticParams as methodologyPages } from "@/app/methodology/[[...model]]/page";
import { countyHref } from "@/lib/countyHref";
import { stateLegDistricts, type Chamber } from "@/data/stateLegDistricts";
import { chamberPath, districtPath } from "@/lib/stateLegAtlas";
import { YEAR_PAGE_YEARS } from "@/lib/yearPageTypes";

// Every public page. Left out: /audit (internal data checks), /model/state and /model/district
// (views of a query string, reached from the pages listed here), and the redirects /states
// (→ /analysis/delegation) and /analysis/oh-31 (→ its /analysis/districts page, listed below).
const STATIC = [
  "/overview", "/years", "/results", "/enight", "/forecast", "/house", "/senate", "/governor", "/historical", "/model", "/war",
  "/analysis", "/analysis/calendar", "/analysis/delegation", "/analysis/forecasts", "/analysis/markets", "/analysis/model-review",
  "/analysis/generic-ballot", "/analysis/polling-misses", "/analysis/pollsters", "/analysis/popular-vote", "/analysis/top-performance", "/analysis/turnout",
  "/district-finder", "/about",
];

// Sitemaps hold at most 50,000 URLs and the state legislative candidate pages alone are ~38,000, so
// the site is split: /sitemap/0.xml is every page but those, /sitemap/1.xml onward the candidates
// (SITEMAP_CHUNK per file). robots.txt lists each file.
export const SITEMAP_CHUNK = 40000;

export function sitemapCount(): number {
  return 1 + Math.ceil(getAllStateLegCandidateSlugs().length / SITEMAP_CHUNK);
}

export async function generateSitemaps() {
  return Array.from({ length: sitemapCount() }, (_, id) => ({ id }));
}

// Next 16 hands `id` over as a promise of the "[id]" segment (a string).
export default async function sitemap({ id }: { id: number | string | Promise<number | string | undefined> }): Promise<MetadataRoute.Sitemap> {
  const n = Number((await id) ?? 0);
  if (n > 0) {
    const slugs = getAllStateLegCandidateSlugs().sort().slice((n - 1) * SITEMAP_CHUNK, n * SITEMAP_CHUNK);
    return [...new Set(slugs.map(candidateAddress))].map((slug) => ({ url: `${SITE_URL}/candidates/${slug}` }));
  }
  const paths: string[] = [...STATIC];
  for (const year of YEAR_PAGE_YEARS.slice(1)) paths.push(`/years/${year}`);
  const add = (prefix: string, params: { id?: string; year?: string; abbr?: string; slug?: string }[], key: "id" | "abbr" | "slug" = "id") => {
    for (const p of params) paths.push(`${prefix}/${p[key]}${p.year ? `/${p.year}` : ""}`);
  };
  add("/house", await housePages());
  add("/senate", await senatePages());
  add("/governor", await governorPages());
  add("/house", await pastHousePages());
  add("/senate", await pastSenatePages());
  add("/governor", await pastGovernorPages());
  add("/president", await pastPresidentPages());
  const states = await statePages();
  add("/states", states);
  paths.push("/legislatures");
  for (const s of states) {
    // The district atlas: one page per chamber (Nebraska's unicameral body is its "senate").
    for (const chamber of (s.id === "ne" ? ["senate"] : ["house", "senate"]) as Chamber[]) {
      paths.push(chamberPath(s.id, chamber));
      // And one per district (6,814), each at its own address since 2026-11-30; rendered on request.
      for (const d of stateLegDistricts[s.id.toUpperCase()]?.[chamber] ?? []) paths.push(districtPath(s.id, chamber, d.number));
    }
  }
  add("/model", modelStatePages(), "abbr");
  add("/analysis/districts", await precinctDistrictPages(), "slug");
  add("/analysis/pollsters", await pollsterPages(), "slug");
  for (const m of methodologyPages()) paths.push(m.model.length ? `/methodology/${m.model[0]}` : "/methodology");
  paths.push("/sources");
  // Built on request rather than ahead of time, but every one of them is a real page.
  for (const slug of getAllCandidateSlugs()) paths.push(`/candidates/${candidateAddress(slug)}`);
  // Down-ballot statewide candidates with no federal or legislative page (lib/statewideCandidatePages.ts).
  for (const p of statewideOwnPeople()) paths.push(`/candidates/${candidateAddress(p.ownSlug)}`);
  // People whose page is built from the standard alone (lib/standardCandidateRecord.ts).
  for (const [, id] of standardOnlyPeople()) paths.push(`/candidates/${id}`);
  for (const fips of Object.keys(countyPresidentialData)) paths.push(countyHref(fips));

  return [...new Set(paths)].map((path) => ({ url: `${SITE_URL}${path}` }));
}
