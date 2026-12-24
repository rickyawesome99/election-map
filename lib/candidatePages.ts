import "server-only";
import fs from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { candidateSlug } from "@/lib/candidateSlug";
import { statesData } from "@/data/statesData";
import type { CandidatePagePayload, CandidatePageShard } from "@/lib/candidatePagePayload";

// Each payload's WAR rows carry the opponent's WAR in the same race (oppWar), and its current races
// their 2026 result where one is on file (historyResults2026, legRaces[].result2026): lib/candidatePageBuild.ts.
// A page without a federal record carries WAR rows from its own state's races only.
// Down-ballot statewide candidates (attorney general, secretary of state…) ride on the same shards:
// joined to a federal or legislative page, or on a page of their own in their state's shard.
// WAR rows also carry the terms of the race's calculation (base, moneyPts, record…) for the page's WAR breakdown.
// Reads the candidate pages precomputed by scripts/buildCandidatePages.ts (npm run candidate-pages,
// part of the prebuild / predev chain) from data/generated/candidate-pages/. One shard per state for
// the state legislative slugs (which end in the state's abbreviation, "-oh") and federal.json for the
// federal ones, gzipped (each state legislative race carries its WAR row, lib/stateLegWar.ts); a shard is inflated and parsed once per process (so after a rebuild the
// dev server needs a content change here, not a touch, to drop its cache.) A federal slug can also end
// in a state abbreviation when two candidates share a name ("mike-rogers-mi", lib/candidateSlug.ts):
// the state shard is tried first and federal.json catches it. The directory is listed in next.config.ts's
// outputFileTracingIncludes so Vercel ships it with the route.

const DIR = join(process.cwd(), "data", "generated", "candidate-pages");
const shards = new Map<string, CandidatePageShard | null>();

function shard(name: string): CandidatePageShard | null {
  let s = shards.get(name);
  if (s === undefined) {
    const file = join(DIR, `${name}.json.gz`);
    try {
      s = JSON.parse(gunzipSync(fs.readFileSync(file)).toString("utf8")) as CandidatePageShard;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT" && !fs.existsSync(DIR)) {
        throw new Error(`${DIR} is missing: run \`npm run candidate-pages\` (the prebuild/predev step) first.`);
      }
      s = null; // no such state shard: the slug just happens to end in two letters
    }
    shards.set(name, s);
  }
  return s;
}

let aliases: Record<string, string> | null = null;

/** The page slug an alternate spelling's slug resolves to (written by scripts/buildCandidatePages.ts), or null. */
export function candidateSlugAlias(slug: string): string | null {
  if (!aliases) {
    try {
      aliases = JSON.parse(gunzipSync(fs.readFileSync(join(DIR, "aliases.json.gz"))).toString("utf8")) as Record<string, string>;
    } catch {
      aliases = {};
    }
  }
  return aliases[slug] ?? null;
}

let addresses: { byId: Record<string, string>; bySlug: Record<string, string> } | null = null;
function addressTable() {
  if (!addresses) {
    try {
      addresses = JSON.parse(gunzipSync(fs.readFileSync(join(DIR, "addresses.json.gz"))).toString("utf8")) as { byId: Record<string, string>; bySlug: Record<string, string> };
    } catch {
      addresses = { byId: {}, bySlug: {} };
    }
  }
  return addresses;
}

/** The address of the page a slug reaches: the person's id on the standard's list, else the slug itself. */
export function candidateAddress(slug: string): string {
  return addressTable().bySlug[slug] ?? slug;
}

let standardOnly: [name: string, id: string, abbr: string, party: string, where: string, year: number][] | null = null;
/** People whose page is built from the standard alone (no federal, legislative or statewide index holds them):
 *  name, address, state, party, latest race, its year. Written by scripts/buildCandidatePages.ts. */
export function standardOnlyPeople(): [name: string, id: string, abbr: string, party: string, where: string, year: number][] {
  if (!standardOnly) {
    try {
      standardOnly = JSON.parse(gunzipSync(fs.readFileSync(join(DIR, "standard-only.json.gz"))).toString("utf8")) as NonNullable<typeof standardOnly>;
    } catch {
      standardOnly = [];
    }
  }
  return standardOnly;
}

function bySlug(slug: string): CandidatePagePayload | null {
  const m = /-([a-z]{2})$/.exec(slug);
  if (m) {
    const hit = shard(m[1].toUpperCase())?.[slug];
    if (hit) return hit;
  }
  return shard("federal")?.[slug] ?? null;
}

/** The page at an address: a person's id, or the slug the page is built under (which redirects to the id). */
export function getCandidatePagePayload(slug: string): CandidatePagePayload | null {
  const built = addressTable().byId[slug];
  return (built ? bySlug(built) : null) ?? bySlug(slug);
}

/** The candidate page for a person named on a race page, or null when there is none (no dead links). */
export function candidatePageHref(name: string | null | undefined, state?: string | null): string | null {
  if (!name) return null;
  const slug = candidateSlug(name, state);
  if (!slug) return null;
  if (getCandidatePagePayload(slug)) return `/candidates/${candidateAddress(slug)}`;
  const alias = candidateSlugAlias(slug);
  if (alias) return `/candidates/${alias}`;
  // A state legislative or down-ballot statewide candidate's page carries the state: "tim-lamb-nd".
  const abbr = state ? (state.length === 2 ? state.toUpperCase() : statesData.find((s) => s.name === state)?.abbr) : undefined;
  if (!abbr) return null;
  const stSlug = `${candidateSlug(name)}-${abbr.toLowerCase()}`;
  if (stSlug !== slug && getCandidatePagePayload(stSlug)) return `/candidates/${candidateAddress(stSlug)}`;
  const stAlias = candidateSlugAlias(stSlug);
  return stAlias ? `/candidates/${stAlias}` : null;
}

/** A party code's text color, for "Democrat" / "Republican" labels. */
export const partyTextColor = (party: string | null | undefined): string | undefined =>
  party === "D" ? "var(--party-dem)" : party === "R" ? "var(--party-rep)" : party ? "var(--party-ind)" : undefined;
