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
import { allCandidateSlugs, buildCandidatePayload, statewideSlugAliases, warForStandardOnly } from "@/lib/candidatePageBuild";
import type { CandidatePageShard } from "@/lib/candidatePagePayload";
import { getStateLegCandidateSlugAliases } from "@/lib/stateLegCandidateIndex";
import { SAME_PERSON, SAME_PERSON_IN_STATE, candidateSlug } from "@/lib/candidateSlug";
import { CANDIDATE_BUCKETS, CANDIDATE_DATA_DIR, candidateBucket, type CandidateBucketFile } from "@/lib/candidateBucket";
import type { CandidatePagePayload } from "@/lib/candidatePagePayload";
import { candidateIdFor, shownCandidate, standardNameOfId } from "@/lib/standard/names";
import { statesData } from "@/data/statesData";
import { idInRace, racesNotShown, standardRecord, standardRecordIds } from "@/lib/standardCandidateRecord";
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

// The standard's own record of each person (lib/standardCandidateRecord.ts). On a page the indexes built, the
// races they do not show (special elections, districts no longer on the map, a first round lost) are added;
// a person none of them knows gets a page from the standard alone, at the person's id. So everyone on the
// standard's list with a race on file has a page.
/** People whose page comes from the standard alone, for the search index and the sitemap (lib/candidatePages.ts standardOnlyPeople). */
const standardOnly: [name: string, id: string, abbr: string, party: string, where: string, year: number][] = [];
const ABBR_OF = new Map(statesData.map((s) => [s.name, s.abbr]));
/** A federal page's person. The name in the page's state settles it; where two people in the state share the name
 *  (U.S. Rep. Mike Johnson and the Louisiana state representative) the person is the one in the page's own races;
 *  a presidential nominee with no state is the person whose id is the bare name. */
function federalId(f: NonNullable<CandidatePagePayload["federal"]>): string | null {
  const name = f.name;
  const direct = f.state ? candidateIdFor(name, f.state) ?? (f.photoName ? candidateIdFor(f.photoName, f.state) : null) : null;
  if (direct) return direct;
  const shown = shownCandidate(name, f.state) ?? name;
  for (const h of f.history) {
    if (h.raceType === "president") continue;
    const st = h.raceType === "house" ? h.raceName.slice(0, 2) : ABBR_OF.get(h.raceName) ?? "";
    const id = idInRace(h.raceType === "house" ? `${h.year}-${st}-house-${Number(h.raceName.slice(3)) || 1}` : `${h.year}-${st}-${h.raceType}`, shown) ?? idInRace(h.raceType === "house" ? `${h.year}-${st}-house-${Number(h.raceName.slice(3)) || 1}` : `${h.year}-${st}-${h.raceType}`, name);
    if (id) return id;
  }
  const bare = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return !f.state && standardNameOfId(bare) === name ? bare : null;
}
const idCache = new WeakMap<CandidatePagePayload, string | null>();
const idOfPage = (p: CandidatePagePayload): string | null => {
  if (p.leg?.id) return p.leg.id;
  if (!idCache.has(p)) idCache.set(p, p.federal ? federalId(p.federal) : p.statewide ? candidateIdFor(p.statewide.name, p.statewide.abbr) : p.other?.id ?? null);
  return idCache.get(p)!;
};
{
  const pageExists = (slug: string) => !!(shards.get(slug.slice(-2).toUpperCase())?.[slug] ?? shards.get("federal")?.[slug]);
  const withPage = new Set<string>();
  for (const s of shards.values()) for (const p of Object.values(s)) { const id = idOfPage(p); if (id) withPage.add(id); }
  // A page the index filed as "<name>-unlisted-<state>" (a name two people share, met on a list without an id)
  // is the page of the one of them with no other page: the rule further down, applied here first.
  const unlisted = new Map<string, string>();
  for (const r of candidateRows()) {
    if (withPage.has(r.candidate_id) || !/-[a-z]{2}-\d+$/.test(r.candidate_id)) continue;
    for (const st of r.states.split(/[;| ]+/).filter(Boolean)) {
      const slug = `${r.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-unlisted-${st.toLowerCase()}`;
      const page = shards.get(st)?.[slug];
      if (page && !idOfPage(page) && !unlisted.has(slug)) { unlisted.set(slug, r.candidate_id); break; }
    }
  }
  let added = 0, rows = 0;
  for (const s of shards.values()) for (const [slug, p] of Object.entries(s)) {
    const id = idOfPage(p) ?? unlisted.get(slug);
    if (!id) continue;
    withPage.add(id);
    const record = standardRecord(id, standardNameOfId(id) ?? "");
    if (!record) continue;
    const shown = new Map<string, number>();
    const count = (year: number, kind: string) => shown.set(`${year}|${kind}`, (shown.get(`${year}|${kind}`) ?? 0) + 1);
    for (const h of p.federal?.history ?? []) count(h.year, h.raceType);
    for (const r of p.leg?.races ?? []) count(r.year, `state_${r.chamber}`);
    for (const r of p.statewide?.races ?? []) count(r.year, "statewide");
    const races = racesNotShown(record, shown);
    if (races.length) { p.other = { ...record, races }; added++; rows += races.length; }
  }
  let own = 0;
  const heldByAnother: string[] = [];
  const federal = shards.get("federal") ?? shards.set("federal", {}).get("federal")!;
  for (const id of standardRecordIds()) {
    if (withPage.has(id)) continue;
    if (pageExists(id)) { heldByAnother.push(id); continue; } // another person's page is built under this very slug
    const record = standardRecord(id, standardNameOfId(id) ?? "");
    if (!record) continue;
    federal[id] = { federal: null, leg: null, legRaces: [], historyHrefs: [], war: warForStandardOnly(record.name, record.abbr), other: record };
    standardOnly.push([record.name, id, record.abbr, record.party === "I" ? record.partyLabel ?? "I" : record.party, record.races[0].title, record.races[0].year]);
    pages++; own++;
  }
  console.log(`From the standard: ${rows} races added to ${added} pages; ${own} people have a page from the standard alone (${heldByAnother.length} could not, their id being the slug of another page${heldByAnother.length ? `: ${heldByAnother.join(", ")}` : ""})`);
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
  const id = idOfPage(p);
  if (id && !slugOfId.has(id)) slugOfId.set(id, slug);
}
// The page's address is the person's id. The slug a page is built under (the name's form, with the state for a
// legislative page) still reaches it and redirects to the id. An id stays out of use only where a different
// person's page is built under that very slug.
const idOfSlug = new Map<string, string>();
for (const s of shards.values()) for (const [slug, p] of Object.entries(s)) {
  const id = idOfPage(p);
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
  if (hasPage(id) && idOfSlug.get(id) !== id) { taken++; console.log(`  id ${id} is the slug of another page (${idOfSlug.get(id) ?? "no id"}); its own page is ${slug}`); continue; }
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
// Every address the standard's list records (old ids, and each person's id) must reach that person's page.
{
  const reaches = (x: string): string | undefined => (hasPage(x) ? addressOf(x) : byId[x] !== undefined ? x : aliases[x]);
  const nowhere: string[] = [], elsewhere: string[] = [];
  for (const r of candidateAliasRows()) {
    const at = reaches(r.old_id);
    if (at === undefined) { if (reaches(r.candidate_id) !== undefined) nowhere.push(r.old_id); }
    else if (at !== r.candidate_id) elsewhere.push(`${r.old_id} → ${at}, not ${r.candidate_id}`);
  }
  console.log(`Old addresses on the standard's list: ${candidateAliasRows().length}; reaching no page: ${nowhere.length}${nowhere.length ? ` (${nowhere.slice(0, 10).join(", ")})` : ""}; reaching another person's page: ${elsewhere.length}${elsewhere.length ? ` (${elsewhere.slice(0, 10).join("; ")})` : ""}`);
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
fs.writeFileSync(path.join(DIR, "standard-only.json.gz"), gzipSync(JSON.stringify(standardOnly), { level: 9 }));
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
// A race from the standard names its candidates by id: the id is the link, except the few whose address shows someone else.
{
  const leads = (id: string) => (hasPage(id) ? idOfSlug.get(id) === id : byId[id] !== undefined);
  for (const s of shards.values()) for (const p of Object.values(s)) for (const r of p.other?.races ?? []) for (const c of r.contestants) if (c.id && (c.self || !leads(c.id))) delete c.id;
}
// For links built in the browser from a name (lib/candidateSlug.ts candidateAddressSlug): a legislative link is
// name + state, and the address is the bare name except for the ids that keep their state (`keep`) and the few
// that follow neither form (`other`).
{
  const other: Record<string, string> = { ...aliasOther }, keep: string[] = [];
  for (const [slug, address] of Object.entries(bySlug)) if (slug.replace(/-[a-z]{2}$/, "") !== address) other[slug] = address;
  for (const s of shards.values()) for (const slug of Object.keys(s)) if (bySlug[slug] === undefined && /-[a-z]{2}$/.test(slug)) keep.push(slug);
  // Everyone on the standard's list with a race on file has a page. Where a link built from the person's name
  // and state would miss it (the id spells the name another way), the address goes in the rules.
  const noPage: string[] = [], keepSet = new Set(keep);
  for (const r of candidateRows()) for (const st of String(r.states ?? "").split(/[ ;|]/).filter(Boolean)) {
    const base = candidateSlug(r.name), full = `${base}-${st.toLowerCase()}`;
    const to = other[full] ?? (keepSet.has(full) ? full : base);
    if (hasPage(to) || byId[to] !== undefined || aliases[to] !== undefined || hasPage(full) || aliases[full] !== undefined) continue;
    if (hasPage(r.candidate_id) || byId[r.candidate_id] !== undefined) other[full] = r.candidate_id;
    else noPage.push(r.candidate_id);
  }
  console.log(`People on the standard's list with no page: ${noPage.length}${noPage.length ? ` (no race on file: ${noPage.slice(0, 12).join(", ")})` : ""}`);
  fs.writeFileSync("data/candidateAddressRules.json", JSON.stringify({ other, keep: keep.sort() }));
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
