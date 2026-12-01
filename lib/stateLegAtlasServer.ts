import "server-only";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { districtSlug, type AtlasChamber, type AtlasDistrict, type AtlasEra } from "./stateLegAtlas";
import type { Chamber } from "@/data/stateLegDistricts";

// One district out of a chamber's atlas slice (public/state-leg-atlas/{chamber}/{ST}.json, the file
// the chamber page's browser code fetches), for the district's own page: the server sends that one
// district in the HTML, so the page has content before the slice arrives. The district route lists
// the folder in next.config.ts's outputFileTracingIncludes, as the read is by computed path.

/** The district a URL segment names, with the chamber's map eras its sections refer to. */
export function readAtlasDistrict(abbr: string, chamber: Chamber, slug: string): { district: AtlasDistrict; eras: AtlasEra[] } | null {
  const slice = readSlice(abbr, chamber);
  const district = slice?.districts.find((d) => districtSlug(d.key) === slug);
  return slice && district ? { district, eras: slice.eras } : null;
}

function readSlice(abbr: string, chamber: Chamber): AtlasChamber | null {
  const file = join(process.cwd(), "public", "state-leg-atlas", chamber, `${abbr.toUpperCase()}.json`);
  if (!existsSync(file)) return null;
  return JSON.parse(readFileSync(file, "utf8")) as AtlasChamber;
}
