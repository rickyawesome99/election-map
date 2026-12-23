import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// The fingerprint of data/generated/standard-cache/ (lib/standard/snapshot.ts): what the cached records
// were built from. Shared by the writer (scripts/buildStandardCache.ts) and next.config.ts, which
// deletes a cache whose fingerprint no longer matches, so a build never reads records made from
// another seal or by other code. Not for pages: it reads folders by computed path (file tracing).

export const STANDARD_CACHE_DIR = ["data", "generated", "standard-cache"];

/** Hash of the seal (every file of data/standard/ by its SHA-256), the builders' code, and this cache's own code. */
export function standardCacheFingerprint(root: string): string {
  const h = createHash("sha256");
  const add = (rel: string) => {
    const p = join(root, rel);
    h.update(rel + "\0");
    h.update(existsSync(p) ? readFileSync(p) : "(missing)");
    h.update("\0");
  };
  add("data/standard/sealed.csv");
  for (const f of readdirSync(join(root, "lib", "standard")).filter((f) => f.endsWith(".ts")).sort()) add(`lib/standard/${f}`);
  // the two modules the builders import from outside lib/standard/
  add("lib/fips.ts");
  add("data/statesData.ts");
  add("scripts/buildStandardCache.ts");
  add("scripts/standard/cacheFingerprint.ts");
  return h.digest("hex");
}

/** The fingerprint the cache was written under, or null when there is no cache. */
export function writtenFingerprint(root: string): string | null {
  const p = join(root, ...STANDARD_CACHE_DIR, "fingerprint.json");
  if (!existsSync(p)) return null;
  try {
    return (JSON.parse(readFileSync(p, "utf8")) as { fingerprint?: string }).fingerprint ?? null;
  } catch {
    return null;
  }
}

export function writeFingerprint(root: string, fingerprint: string, files: number): void {
  writeFileSync(
    join(root, ...STANDARD_CACHE_DIR, "fingerprint.json"),
    JSON.stringify({ note: "Build output of scripts/buildStandardCache.ts (npm run standard-cache). Never edit: change data/standard/ by its own route.", fingerprint, files, written: new Date().toISOString() }, null, 2) + "\n",
  );
}

/**
 * Removes a cache that does not match the code and seal in the working tree (next.config.ts, on every
 * `next build` and `next start`). Returns what it did, for the build log.
 */
export function dropStaleStandardCache(root: string): "none" | "current" | "removed" {
  const dir = join(root, ...STANDARD_CACHE_DIR);
  if (!existsSync(dir)) return "none";
  if (writtenFingerprint(root) === standardCacheFingerprint(root)) return "current";
  rmSync(dir, { recursive: true, force: true });
  return "removed";
}
