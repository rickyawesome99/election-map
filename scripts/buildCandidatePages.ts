// Every candidate page's data → data/generated/candidate-pages/{ST}.json.gz + federal.json.gz (gitignored;
// read by lib/candidatePages.ts). Runs before every `next build` and `next dev` (npm's prebuild /
// predev hooks, after the chamber margins the model needs), or by hand:
//   npx tsx --conditions=react-server scripts/buildCandidatePages.ts
//
// The page used to compute all of this per request, which meant carrying the whole state
// legislative model in its server function and building both candidate indexes (~40,000 people)
// on the first request after each deploy. The numbers are unchanged; only where they are computed.

import fs from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { allCandidateSlugs, buildCandidatePayload, statewideSlugAliases } from "@/lib/candidatePageBuild";
import type { CandidatePageShard } from "@/lib/candidatePagePayload";
import { getStateLegCandidateSlugAliases } from "@/lib/stateLegCandidateIndex";
import { SAME_PERSON, SAME_PERSON_IN_STATE } from "@/lib/candidateSlug";
import { CANDIDATE_BUCKETS, CANDIDATE_DATA_DIR, candidateBucket, type CandidateBucketFile } from "@/lib/candidateBucket";
import type { CandidatePagePayload } from "@/lib/candidatePagePayload";

const DIR = path.join(process.cwd(), "data", "generated", "candidate-pages");
const t0 = performance.now();

const shards = new Map<string, CandidatePageShard>();
let pages = 0;
for (const { slug, shard } of allCandidateSlugs()) {
  const payload = buildCandidatePayload(slug);
  if (!payload) continue;
  let s = shards.get(shard);
  if (!s) { s = {}; shards.set(shard, s); }
  s[slug] = payload;
  pages++;
}

fs.rmSync(DIR, { recursive: true, force: true });
fs.mkdirSync(DIR, { recursive: true });
let bytes = 0;
for (const [name, s] of shards) {
  // Gzipped (~5×): the shards ship inside the route's serverless function, whose size sets its
  // cold-start download; one shard inflates in a few ms on first use.
  const file = path.join(DIR, `${name}.json.gz`);
  fs.writeFileSync(file, gzipSync(JSON.stringify(s), { level: 9 }));
  bytes += fs.statSync(file).size;
}
// Alternate spellings merged into one person (lib/stateLegCandidateIndex.ts): the route redirects
// these to the page's own slug, so a link built from any spelling on file still lands on the page.
const aliases = Object.fromEntries(Object.entries(getStateLegCandidateSlugAliases()).filter(([alias, slug]) => alias !== slug && shards.get(slug.slice(-2).toUpperCase())?.[slug] && !shards.get(alias.slice(-2).toUpperCase())?.[alias]));
// Federal people on file under two spellings (lib/candidateSlug.ts SAME_PERSON): the old
// spelling's slug redirects to the page too.
const slugOf = (n: string) => n.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
for (const [alias, name] of [...Object.entries(SAME_PERSON), ...Object.entries(SAME_PERSON_IN_STATE).map(([k, v]) => [k.slice(3), v])])
  if (shards.get("federal")?.[slugOf(name)] && !shards.get("federal")?.[slugOf(alias)]) aliases[slugOf(alias)] = slugOf(name);
// Other spellings of a down-ballot statewide candidate ("timothy-lamb-nd", "daniel-mckee-ri").
for (const [alias, slug] of Object.entries(statewideSlugAliases()))
  if (!aliases[alias] && (shards.get(slug.slice(-2).toUpperCase())?.[slug] || shards.get("federal")?.[slug]) && !shards.get(alias.slice(-2).toUpperCase())?.[alias] && !shards.get("federal")?.[alias]) aliases[alias] = slug;
fs.writeFileSync(path.join(DIR, "aliases.json.gz"), gzipSync(JSON.stringify(aliases), { level: 9 }));
console.log(`Candidate slug aliases: ${Object.keys(aliases).length}`);

// The same pages again as static files for the browser (components/candidates/CandidateShell.tsx):
// public/candidate-data/{bucket}.json.gz, bucketed by lib/candidateBucket.ts. A slug resolves the way
// lib/candidatePages.ts resolves it (its state's shard first, then federal.json). A person reachable
// by two slugs is stored once and the other slug points at it ("same"); alternate spellings redirect.
// Gzipped files, inflated in the browser: the deploy carries ~14 MB here rather than ~120 MB of JSON.
const resolved = new Map<string, CandidatePagePayload>();
for (const s of shards.values()) for (const slug of Object.keys(s)) {
  if (resolved.has(slug)) continue;
  const m = /-([a-z]{2})$/.exec(slug);
  const hit = (m ? shards.get(m[1].toUpperCase())?.[slug] : undefined) ?? shards.get("federal")?.[slug];
  if (hit) resolved.set(slug, hit);
}
const buckets = Array.from({ length: CANDIDATE_BUCKETS }, (): CandidateBucketFile<CandidatePagePayload> => ({ pages: {}, same: {}, redirect: {} }));
const firstSlugOf = new Map<string, string>();
for (const [slug, payload] of resolved) {
  const key = JSON.stringify(payload);
  const first = firstSlugOf.get(key);
  if (first) buckets[candidateBucket(slug)].same[slug] = first;
  else { firstSlugOf.set(key, slug); buckets[candidateBucket(slug)].pages[slug] = payload; }
}
for (const [alias, slug] of Object.entries(aliases)) if (!resolved.has(alias)) buckets[candidateBucket(alias)].redirect[alias] = slug;
const DATA_DIR = path.join(process.cwd(), "public", CANDIDATE_DATA_DIR);
fs.rmSync(DATA_DIR, { recursive: true, force: true });
fs.mkdirSync(DATA_DIR, { recursive: true });
let dataBytes = 0, dataMax = 0;
buckets.forEach((b, i) => {
  const file = path.join(DATA_DIR, `${i}.json.gz`);
  fs.writeFileSync(file, gzipSync(JSON.stringify(b), { level: 9 }));
  const n = fs.statSync(file).size;
  dataBytes += n; dataMax = Math.max(dataMax, n);
});
console.log(`Candidate data for the browser: ${firstSlugOf.size} payloads, ${resolved.size - firstSlugOf.size} shared slugs, ${CANDIDATE_BUCKETS} files, ${(dataBytes / 1048576).toFixed(1)} MB (largest ${(dataMax / 1024).toFixed(0)} KB) → public/${CANDIDATE_DATA_DIR}/`);

const biggest = [...shards].map(([n, s]) => [n, JSON.stringify(s).length] as const).sort((a, b) => b[1] - a[1])[0];
console.log(`Candidate pages: ${pages} pages in ${shards.size} shards, ${(bytes / 1048576).toFixed(1)} MB gzipped (largest ${biggest[0]} ${(biggest[1] / 1048576).toFixed(1)} MB raw) in ${((performance.now() - t0) / 1000).toFixed(0)}s → ${path.relative(process.cwd(), DIR)}/`);
