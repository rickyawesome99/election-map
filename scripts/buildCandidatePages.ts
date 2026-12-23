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
import { SAME_PERSON, SAME_PERSON_IN_STATE, candidateSlug } from "@/lib/candidateSlug";
import { CANDIDATE_BUCKETS, CANDIDATE_DATA_DIR, candidateBucket, type CandidateBucketFile } from "@/lib/candidateBucket";
import type { CandidatePagePayload } from "@/lib/candidatePagePayload";
import { candidateIdFor } from "@/lib/standard/names";
import { candidateAliasRows, candidateRows } from "@/lib/standard/tables";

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
// The standard's own list of addresses (data/standard/candidate_aliases.csv: every address a person's page has had)
// and each person's id: both lead to the person's page, so no address that ever worked goes dead.
const hasPage = (slug: string) => !!(shards.get(slug.slice(-2).toUpperCase())?.[slug] ?? shards.get("federal")?.[slug]);
const slugOfId = new Map<string, string>();
for (const s of shards.values()) for (const [slug, p] of Object.entries(s)) {
  const id = p.leg?.id ?? (p.federal ? candidateIdFor(p.federal.photoName ?? p.federal.name, p.federal.state) : p.statewide ? candidateIdFor(p.statewide.name, p.statewide.abbr) : null);
  if (id && !slugOfId.has(id)) slugOfId.set(id, slug);
}
// The page's address is the person's id. The slug a page is built under (the name's form, with the state for a
// legislative page) still reaches it and redirects to the id. An id stays out of use only where a different
// person's page is built under that very slug.
const idOfSlug = new Map<string, string>();
for (const s of shards.values()) for (const [slug, p] of Object.entries(s)) {
  const id = p.leg?.id ?? (p.federal ? candidateIdFor(p.federal.photoName ?? p.federal.name, p.federal.state) : p.statewide ? candidateIdFor(p.statewide.name, p.statewide.abbr) : null);
  if (id) idOfSlug.set(slug, id);
}
// A page built under the id itself is the id's page, whichever of the person's slugs came first.
for (const [slug, id] of idOfSlug) if (slug === id) slugOfId.set(id, slug);
// A person whose name another person in the state shares, met only on a list that carries no id (a 2026 field):
// the index files them as "<name>-unlisted-<state>". The standard knows who they are.
for (const r of candidateRows()) {
  if (slugOfId.has(r.candidate_id) || !/-[a-z]{2}-\d+$/.test(r.candidate_id)) continue;
  for (const st of r.states.split(/[;| ]+/).filter(Boolean)) {
    const slug = `${slugOf(r.name)}-unlisted-${st.toLowerCase()}`;
    if (hasPage(slug) && !idOfSlug.has(slug)) { slugOfId.set(r.candidate_id, slug); idOfSlug.set(slug, r.candidate_id); break; }
  }
}
const byId: Record<string, string> = {}; // id -> the slug its page is built under (where they differ)
let taken = 0;
for (const [id, slug] of slugOfId) {
  if (id === slug) continue;
  if (hasPage(id) && idOfSlug.get(id) !== id) { taken++; continue; }
  byId[id] = slug;
}
const addressOf = (slug: string): string => {
  const id = idOfSlug.get(slug);
  return id && (id === slug || byId[id] !== undefined || idOfSlug.get(id) === id) ? id : slug;
};
for (const s of shards.values()) for (const [slug, p] of Object.entries(s)) p.address = addressOf(slug);
let fromStandard = 0;
for (const r of candidateAliasRows()) {
  const slug = slugOfId.get(r.candidate_id);
  if (slug && r.old_id !== slug && !hasPage(r.old_id) && byId[r.old_id] === undefined && !aliases[r.old_id]) { aliases[r.old_id] = slug; fromStandard++; }
}
for (const [alias, slug] of Object.entries(aliases)) {
  if (byId[alias] !== undefined) delete aliases[alias]; // the alias is a person's id: it is a page now
  else aliases[alias] = addressOf(slug);
}
const bySlug: Record<string, string> = {};
for (const s of shards.values()) for (const slug of Object.keys(s)) if (addressOf(slug) !== slug) bySlug[slug] = addressOf(slug);
// A link built in the browser from an old spelling of a legislative name drops the state (candidateAddressSlug),
// so the bare form of each name + state alias leads to the same page, where no page, id or alias has that address.
// Where the bare form is someone else's, or two states share it, the full form goes in the browser's rules.
const aliasOther: Record<string, string> = {};
{
  const leadsTo = (s: string): string | undefined => (hasPage(s) ? addressOf(s) : byId[s] !== undefined ? s : aliases[s]);
  const bare = new Map<string, Set<string>>();
  for (const [alias, to] of Object.entries(aliases)) {
    if (!/-[a-z]{2}$/.test(alias)) continue;
    const b = alias.slice(0, -3), at = leadsTo(b);
    if (at === to) continue;
    if (at !== undefined) aliasOther[alias] = to;
    else { if (!bare.has(b)) bare.set(b, new Set()); bare.get(b)!.add(to); }
  }
  let added = 0;
  for (const [b, tos] of bare) {
    if (tos.size === 1) { aliases[b] = [...tos][0]; added++; }
    else for (const [alias, to] of Object.entries(aliases)) if (alias.slice(0, -3) === b && /-[a-z]{2}$/.test(alias)) aliasOther[alias] = to;
  }
  console.log(`Bare forms of name + state aliases: ${added} added, ${Object.keys(aliasOther).length} kept in the browser's rules`);
}
console.log(`Addresses: ${Object.keys(byId).length} pages answer at the person's id (${taken} ids are another page's slug and stay unused); old addresses from the standard's list: ${fromStandard}`);
fs.writeFileSync(path.join(DIR, "aliases.json.gz"), gzipSync(JSON.stringify(aliases), { level: 9 }));
fs.writeFileSync(path.join(DIR, "addresses.json.gz"), gzipSync(JSON.stringify({ byId, bySlug }), { level: 9 }));
// Links inside a page (opponents, other candidates of a race) point at the address too. The page's own slug
// (federal.slug, leg.slug, statewide.slug) is its key for photos and WAR and stays as built.
const linkAddresses = (o: unknown, depth: number): void => {
  if (Array.isArray(o)) { for (const x of o) linkAddresses(x, depth + 1); return; }
  if (!o || typeof o !== "object") return;
  const rec = o as Record<string, unknown>;
  for (const [k, v] of Object.entries(rec)) {
    if ((k === "oppSlug" || (k === "slug" && depth > 1)) && typeof v === "string") rec[k] = addressOf(v);
    else linkAddresses(v, depth + 1);
  }
};
for (const s of shards.values()) for (const p of Object.values(s)) linkAddresses(p, 0);
// For links built in the browser from a name (lib/candidateSlug.ts candidateAddressSlug): a legislative link is
// name + state, and the address is the bare name except for the ids that keep their state (`keep`) and the few
// that follow neither form (`other`).
{
  const other: Record<string, string> = { ...aliasOther }, keep: string[] = [];
  for (const [slug, address] of Object.entries(bySlug)) if (slug.replace(/-[a-z]{2}$/, "") !== address) other[slug] = address;
  for (const s of shards.values()) for (const slug of Object.keys(s)) if (bySlug[slug] === undefined && /-[a-z]{2}$/.test(slug)) keep.push(slug);
  // People on the standard's list with no page (candidates of special elections only, minor candidates): a list
  // that names them prints the name without a link.
  const none: string[] = [], keepSet = new Set(keep);
  for (const r of candidateRows()) for (const st of String(r.states ?? "").split(/[ ;|]/).filter(Boolean)) {
    const base = candidateSlug(r.name), full = `${base}-${st.toLowerCase()}`;
    const to = other[full] ?? (keepSet.has(full) ? full : base);
    if (!hasPage(to) && byId[to] === undefined && aliases[to] === undefined && !hasPage(full) && aliases[full] === undefined) none.push(full);
  }
  fs.writeFileSync("data/candidateAddressRules.json", JSON.stringify({ other, keep: keep.sort(), none: [...new Set(none)].sort() }));
}
// The shards were written above, before the addresses were known: write them again with `address` set.
for (const [name, s] of shards) fs.writeFileSync(path.join(DIR, `${name}.json.gz`), gzipSync(JSON.stringify(s), { level: 9 }));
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
// A person's id shows the page built under their slug, at the id's own address.
for (const [id, slug] of Object.entries(byId)) if (resolved.has(slug) && !resolved.has(id)) buckets[candidateBucket(id)].same[id] = firstSlugOf.get(JSON.stringify(resolved.get(slug))) ?? slug;
for (const [alias, slug] of Object.entries(aliases)) if (!resolved.has(alias) && byId[alias] === undefined) buckets[candidateBucket(alias)].redirect[alias] = slug;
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
