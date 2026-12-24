"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { CANDIDATE_DATA_DIR, candidateBucket, type CandidateBucketFile } from "@/lib/candidateBucket";
import type { CandidatePagePayload } from "@/lib/candidatePagePayload";
import { CandidateProfile } from "@/components/candidates/CandidateProfile";
import { CandidateSkeleton } from "@/components/PendingPage";
import { PAGE_CONTAINER } from "@/lib/pageLayout";

// What people get at /candidates/:slug (next.config.ts rewrites the address here; preview bots and
// search engines get the server route instead). The page itself is built once at deploy and served
// from the CDN; it reads the slug from the address, fetches the one small static file holding that
// candidate (public/candidate-data/, lib/candidateBucket.ts) and draws the same CandidateProfile the
// server route draws. No server function runs, so a first visit is as quick as a repeat one.

type Bucket = CandidateBucketFile<CandidatePagePayload>;
const buckets = new Map<number, Promise<Bucket>>();

/** One bucket file, fetched once per page load. The file is gzip; a CDN may already have decoded it. */
function loadBucket(n: number): Promise<Bucket> {
  let p = buckets.get(n);
  if (!p) {
    p = fetch(`/${CANDIDATE_DATA_DIR}/${n}.json.gz`)
      .then(async (r) => {
        if (!r.ok) throw new Error(`candidate data ${n}: ${r.status}`);
        const buf = new Uint8Array(await r.arrayBuffer());
        const text = buf[0] === 0x1f && buf[1] === 0x8b
          ? await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream("gzip"))).text()
          : new TextDecoder().decode(buf);
        return JSON.parse(text) as Bucket;
      });
    p.catch(() => buckets.delete(n)); // a failed fetch may be retried on the next visit
    buckets.set(n, p);
  }
  return p;
}

type Found = { kind: "page"; payload: CandidatePagePayload } | { kind: "redirect"; to: string } | { kind: "missing" };

async function resolve(slug: string): Promise<Found> {
  const b = await loadBucket(candidateBucket(slug));
  if (b.pages[slug]) return { kind: "page", payload: b.pages[slug] };
  if (b.redirect[slug]) return { kind: "redirect", to: b.redirect[slug] };
  const same = b.same[slug];
  if (same) {
    const t = await loadBucket(candidateBucket(same));
    if (t.pages[same]) return { kind: "page", payload: t.pages[same] };
  }
  return { kind: "missing" };
}

// The slug comes from the router's pathname, not window.location: Next renders the new page before
// it updates the address bar, and reading the old address there would redraw the previous candidate.
const slugOf = (pathname: string) => decodeURIComponent(pathname.replace(/^\/candidates\//, "").replace(/\/$/, ""));

export default function CandidateShell() {
  const pathname = usePathname();
  const router = useRouter();
  const [state, setState] = useState<{ slug: string; found: Found | null; error?: boolean }>({ slug: "", found: null });

  const slug = slugOf(pathname ?? "");

  useEffect(() => {
    let live = true;
    resolve(slug).then(
      (found) => {
        if (!live) return;
        if (found.kind === "redirect") { router.replace(`/candidates/${found.to}`); return; }
        // The page's address is the person's id: a link built from the name lands here and moves on to it.
        if (found.kind === "page" && found.payload.address && found.payload.address !== slug) { router.replace(`/candidates/${found.payload.address}`); return; }
        setState({ slug, found });
      },
      () => live && setState({ slug, found: null, error: true }),
    );
    return () => { live = false; };
  }, [slug, router]);

  // Until this address's candidate is in, the skeleton (never the previous candidate). The static
  // build renders with the shell's own path, which matches no state, so it ships the skeleton too.
  const current = state.slug === slug ? state : null;
  const found = current?.found;

  useEffect(() => {
    if (!found) return;
    if (found.kind === "page") {
      const { federal, leg, statewide, other } = found.payload;
      document.title = `${federal?.name ?? leg?.name ?? statewide?.name ?? other?.name} — Candidate Profile — CT Strategies`;
    } else if (found.kind === "missing") document.title = "Candidate Not Found — CT Strategies";
  }, [found]);

  if (current?.error) return <Message title="This page didn't load" body={<>The candidate data couldn&rsquo;t be fetched. <button type="button" className="underline" onClick={() => window.location.reload()}>Try again</button>.</>} />;
  if (!found || found.kind === "redirect") return <CandidateSkeleton />;
  if (found.kind === "missing") return <Message title="Candidate not found" body={<>No candidate page at this address. <Link prefetch={false} href="/overview" className="underline">Back to the overview</Link>.</>} />;
  return <CandidateProfile key={current!.slug} page={found.payload} />;
}

function Message({ title, body }: { title: string; body: React.ReactNode }) {
  return (
    <main className={`${PAGE_CONTAINER} py-16`}>
      <h1 className="text-2xl font-bold" style={{ fontFamily: "var(--font-serif)" }}>{title}</h1>
      <p className="mt-3 text-sm" style={{ color: "var(--app-text-muted)" }}>{body}</p>
    </main>
  );
}
