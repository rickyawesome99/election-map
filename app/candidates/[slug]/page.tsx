import { notFound, permanentRedirect } from "next/navigation";
import { candidateSlugAlias, getCandidatePagePayload } from "@/lib/candidatePages";
import { CandidateProfile } from "@/components/candidates/CandidateProfile";

// The server-built candidate page. People don't get this: next.config.ts rewrites /candidates/:slug
// to the static shell (app/candidate-shell, components/candidates/CandidateShell.tsx), which draws
// the same profile in the browser from public/candidate-data/. This route answers link-preview bots
// and search engines, so a shared link still previews with the candidate's name.
//
// ~51,000 pages (federal, state legislative and down-ballot statewide candidates): rendered on first
// request and cached until the next deploy rather than prebuilt. A person with more than one record
// gets one page: the indexes are joined on name and state, and each index's slug resolves to it. The
// join and every figure on the page are precomputed into data/generated/candidate-pages/ by
// scripts/buildCandidatePages.ts (lib/candidatePageBuild.ts holds the computation), so this route
// imports no model and parses one state's shard on its first request.
export const dynamicParams = true;

export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const page = getCandidatePagePayload(slug);
  if (!page) return { title: "Candidate Not Found" };
  const { federal, leg } = page;
  const name = federal?.name ?? leg?.name ?? page.statewide?.name ?? page.other!.name;
  const canonical = `/candidates/${page.address ?? federal?.slug ?? leg?.slug ?? page.statewide?.slug ?? page.other!.id}`;
  return { title: `${name} — Candidate Profile`, alternates: { canonical } };
}

export default async function CandidatePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const page = getCandidatePagePayload(slug);
  if (!page) {
    // An alternate spelling of a merged person ("timi-brownpowers-ia"): send it to the page.
    const alias = candidateSlugAlias(slug);
    if (alias) permanentRedirect(`/candidates/${alias}`);
    notFound();
  }
  // The page's address is the person's id; the name's own slug still arrives here and moves on to it.
  if (page.address && page.address !== slug) permanentRedirect(`/candidates/${page.address}`);
  return <CandidateProfile page={page} />;
}
