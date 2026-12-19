import CountyShell from "@/components/county/CountyShell";

// The county page people get: next.config.ts rewrites /states/:id/counties/:fips here for every
// visitor that isn't a preview bot or search engine. Built once at deploy and served from the CDN;
// the county is drawn in the browser (components/county/CountyShell.tsx). Not a page of its own:
// kept out of search results and the sitemap.
export const metadata = { title: "County", robots: { index: false, follow: true } };

export default function CountyShellPage() {
  return <CountyShell />;
}
