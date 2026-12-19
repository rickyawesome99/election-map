import CandidateShell from "@/components/candidates/CandidateShell";

// The candidate page people get: next.config.ts rewrites /candidates/:slug here for every visitor
// that isn't a preview bot or search engine. Built once at deploy and served from the CDN; the
// candidate is drawn in the browser (components/candidates/CandidateShell.tsx). Not a page of its own:
// kept out of search results and the sitemap.
export const metadata = { title: "Candidate Profile", robots: { index: false, follow: true } };

export default function CandidateShellPage() {
  return <CandidateShell />;
}
