"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import type { CountyPagePayload } from "@/lib/countyPagePayload";
import { CountyProfile } from "@/components/county/CountyProfile";
import { CountySkeleton } from "@/components/PendingPage";
import { countyHref } from "@/lib/countyHref";
import { PAGE_CONTAINER } from "@/lib/pageLayout";

// What people get at /states/:id/counties/:fips (next.config.ts rewrites the address here; preview
// bots and search engines get the server route instead). The page itself is built once at deploy
// and served from the CDN; it reads the FIPS code from the address, fetches that county's small
// static file (public/county-data/{fips}.json.gz, scripts/buildCountyPages.ts) and draws the same
// CountyProfile the server route draws. No server function runs, so a first visit is instant.

const cache = new Map<string, Promise<CountyPagePayload | null>>();

/** One county's file, fetched once per page load; null when there is no such county. The file is
 *  gzip; a CDN may already have decoded it. */
function loadCounty(fips: string): Promise<CountyPagePayload | null> {
  let p = cache.get(fips);
  if (!p) {
    p = fetch(`/county-data/${fips}.json.gz`).then(async (r) => {
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(`county data ${fips}: ${r.status}`);
      const buf = new Uint8Array(await r.arrayBuffer());
      const text = buf[0] === 0x1f && buf[1] === 0x8b
        ? await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream("gzip"))).text()
        : new TextDecoder().decode(buf);
      return JSON.parse(text) as CountyPagePayload;
    });
    p.catch(() => cache.delete(fips)); // a failed fetch may be retried on the next visit
    cache.set(fips, p);
  }
  return p;
}

// From the router's pathname, not window.location: Next renders the new page before it updates
// the address bar, and the old address would redraw the previous county.
function parse(pathname: string): { state: string; fips: string } {
  const m = pathname.match(/^\/states\/([^/]+)\/counties\/(\d{5})\/?$/);
  return m ? { state: m[1].toLowerCase(), fips: m[2] } : { state: "", fips: "" };
}

type Loaded = { fips: string; page: CountyPagePayload | null; error?: boolean };

export default function CountyShell() {
  const pathname = usePathname();
  const router = useRouter();
  const { state, fips } = parse(pathname ?? "");
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    if (!fips) return;
    let live = true;
    loadCounty(fips).then(
      (page) => {
        if (!live) return;
        // One URL per county: a county reached under another state's path goes to its own.
        if (page && page.stateAbbr.toLowerCase() !== state) { router.replace(countyHref(fips)); return; }
        setLoaded({ fips, page });
      },
      () => live && setLoaded({ fips, page: null, error: true }),
    );
    return () => { live = false; };
  }, [fips, state, router]);

  // Until this address's county is in, the skeleton (never the previous county). The static build
  // renders with the shell's own path, which matches no county, so it ships the skeleton too.
  const current = loaded && loaded.fips === fips ? loaded : null;
  const page = current?.page ?? null;
  const missing = current != null && !current.error && !page;

  useEffect(() => {
    if (page) document.title = `${page.countyName} ${page.areaLabel}, ${page.stateName} — Past Election Results — CT Strategies`;
    else if (missing) document.title = "County Not Found — CT Strategies";
  }, [page, missing]);

  if (current?.error) return <Message title="This page didn't load" body={<>The county data couldn&rsquo;t be fetched. <button type="button" className="underline" onClick={() => window.location.reload()}>Try again</button>.</>} />;
  if (missing) return <Message title="County not found" body={<>No county page at this address. <Link prefetch={false} href="/states" className="underline">Back to the states</Link>.</>} />;
  if (!page) return <CountySkeleton />;
  return <CountyProfile key={page.fips} page={page} />;
}

function Message({ title, body }: { title: string; body: React.ReactNode }) {
  return (
    <main className={`${PAGE_CONTAINER} py-16`}>
      <h1 className="text-2xl font-bold" style={{ fontFamily: "var(--font-serif)" }}>{title}</h1>
      <p className="mt-3 text-sm" style={{ color: "var(--app-text-muted)" }}>{body}</p>
    </main>
  );
}
