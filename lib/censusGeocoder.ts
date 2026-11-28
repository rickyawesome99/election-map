import "server-only";

// The Census Bureau's geocoder, shared by the two routes that call it: /api/districts (the districts
// at a point or address) and /api/address-suggest (address suggestions as the reader types). It sends
// no CORS headers, so the browser can only reach it through those routes.

const CENSUS = "https://geocoding.geo.census.gov/geocoder";
const CENSUS_PARAMS = { benchmark: "Public_AR_Current", format: "json" };

/** One Census call with a timeout and a single retry — the service is slow at times and drops
 *  requests at times. Throws on failure, so a failure is never written to a cache. `path` is
 *  "geographies/coordinates", "geographies/onelineaddress" or "locations/onelineaddress". */
export async function censusJson(path: string, params: Record<string, string>, timeoutMs = 8000): Promise<Record<string, unknown>> {
  const url = `${CENSUS}/${path}?${new URLSearchParams({ ...CENSUS_PARAMS, ...params })}`;
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(timeoutMs) });
      const text = await res.text();
      if (!res.ok) throw new Error(`Census geocoder ${res.status}: ${text.slice(0, 300)}`);
      const result = (JSON.parse(text) as { result?: Record<string, unknown> }).result;
      if (!result) throw new Error(`Census returned no result: ${text.slice(0, 300)}`);
      return result;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError;
}

/** "1600 PENNSYLVANIA AVE NW, WASHINGTON, DC, 20500" → "1600 Pennsylvania Ave NW, Washington, DC 20500". */
export function tidyCensusAddress(matched: string): string {
  const parts = matched.split(", ");
  const zip = /^\d{5}/.test(parts[parts.length - 1] ?? "") ? parts.pop() : null;
  const tidy = parts.map((part) =>
    /^[A-Z]{2}$/.test(part) ? part : part.replace(/[A-Z0-9]+/g, (w) => (/^(N|S|E|W|NE|NW|SE|SW)$/.test(w) ? w : w[0] + w.slice(1).toLowerCase())),
  );
  return tidy.join(", ") + (zip ? ` ${zip}` : "");
}
