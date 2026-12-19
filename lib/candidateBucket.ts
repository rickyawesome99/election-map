// Which static data file holds a candidate page's payload: public/candidate-data/{bucket}.json.gz,
// written by scripts/buildCandidatePages.ts and fetched by components/candidates/CandidateShell.tsx.
// Shared by both, so the build and the browser always agree. ~51,000 slugs over 1,024 files is about
// 50 pages and ~13 KB compressed per file: small enough to fetch per visit, few enough to deploy.

export const CANDIDATE_BUCKETS = 1024;
export const CANDIDATE_DATA_DIR = "candidate-data";

/** FNV-1a 32-bit hash of the slug, modulo the bucket count. */
export function candidateBucket(slug: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < slug.length; i++) {
    h ^= slug.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h % CANDIDATE_BUCKETS;
}

/** One bucket file: full payloads, plus slugs that show another slug's page. */
export type CandidateBucketFile<P> = {
  /** slug → payload */
  pages: Record<string, P>;
  /** slug → slug whose payload to show at this address (a person reachable by two slugs, e.g. a
   *  federal and a state legislative one); the address stays as it is. */
  same: Record<string, string>;
  /** slug → slug to redirect to (an alternate spelling of a merged person). */
  redirect: Record<string, string>;
};
