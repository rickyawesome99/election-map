import "server-only";

// The built-record cache: data/generated/standard-cache/, written by scripts/buildStandardCache.ts
// (`npm run standard-cache`, in the prebuild chain). BUILD OUTPUT, NEVER A SOURCE: every file there is
// what a builder in this folder returns for data/standard/ as sealed, saved as JSON so a production
// build reads it instead of rebuilding it. `next build` loads each route's modules again in every
// worker, and rebuilding these records from the standard's tables on each load made the page
// generation 2.2x slower (Vercel build 2026-12-23: 44 minutes, over the 45-minute limit).
//
// Rules:
// - The cache is read only in a production server or build (next build, next start, Vercel). `next
//   dev`, tsx scripts and the standard's own checks always build from data/standard/, so they never
//   see a stale copy.
// - next.config.ts deletes the folder when its fingerprint (the seal, this folder's code, the script)
//   no longer matches, so a `next build` run without the prebuild builds from the standard rather than
//   read an old copy.
// - A file that is missing or unreadable is not an error: the record is built as before.
// - Each read is a string literal at its own readFileSync in the module that owns the record (the
//   file-tracing rule in ./tables.ts). Pass the read as a closure; never build a path from the name.

type Registry = Map<string, unknown>;
const KEY = "__standardSnapshotRegistry";

/** True while scripts/buildStandardCache.ts collects the records to write. */
const writing = (): boolean => process.env.STANDARD_CACHE === "write";

/** The cache is used only in production, with the standard's default names and folder. */
function readable(): boolean {
  return (
    process.env.NODE_ENV === "production" &&
    process.env.STANDARD_CACHE !== "off" &&
    process.env.STANDARD_NAMES !== "filed" &&
    !process.env.STANDARD_DIR
  );
}

/**
 * A record from the cache when there is a current one, else built. `name` is the file's name without
 * ".json" (data/generated/standard-cache/{name}.json); `read` reads exactly that file. The builder's
 * result must survive JSON: plain objects, arrays, strings, finite numbers, booleans, null.
 */
export function fromSnapshot<T>(name: string, read: () => string, build: () => T): T {
  if (writing()) {
    const value = build();
    const g = globalThis as unknown as Record<string, Registry | undefined>;
    (g[KEY] ??= new Map()).set(name, value);
    return value;
  }
  if (readable()) {
    try {
      return JSON.parse(read()) as T;
    } catch {
      // no cache file (or a damaged one): build it as before
    }
  }
  return build();
}

/** The records collected while writing, by file name (scripts/buildStandardCache.ts). */
export function collectedSnapshots(): Registry {
  return (globalThis as unknown as Record<string, Registry | undefined>)[KEY] ?? new Map();
}
