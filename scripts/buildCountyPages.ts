// Every county page's data → public/county-data/{fips}.json.gz (gitignored), the files the static
// county shell fetches (components/county/CountyShell.tsx). Runs before every `next build` and
// `next dev` (npm's prebuild / predev hooks), or by hand:
//   npx tsx --conditions=react-server scripts/buildCountyPages.ts
// The figures come from lib/countyPageBuild.ts, the same function the server version of the page
// (served to link-preview bots and search engines) calls per request.

import fs from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { allCountyFips, buildCountyPayload } from "@/lib/countyPageBuild";

const DIR = path.join(process.cwd(), "public", "county-data");
const t0 = performance.now();
fs.rmSync(DIR, { recursive: true, force: true });
fs.mkdirSync(DIR, { recursive: true });
let n = 0, bytes = 0, raw = 0, max = 0, maxFips = "";
for (const fips of allCountyFips()) {
  const payload = buildCountyPayload(fips);
  if (!payload) continue;
  const json = JSON.stringify(payload);
  const gz = gzipSync(json, { level: 9 });
  fs.writeFileSync(path.join(DIR, `${fips}.json.gz`), gz);
  n++; bytes += gz.length; raw += json.length;
  if (gz.length > max) { max = gz.length; maxFips = fips; }
}
console.log(`County pages: ${n} files, ${(bytes / 1048576).toFixed(1)} MB gzipped (${(raw / 1048576).toFixed(0)} MB raw; largest ${maxFips} ${(max / 1024).toFixed(0)} KB) in ${((performance.now() - t0) / 1000).toFixed(0)}s → public/county-data/`);
