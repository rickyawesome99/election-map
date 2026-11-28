import { NextRequest, NextResponse } from "next/server";
import { unstable_cache } from "next/cache";
import { censusJson, tidyCensusAddress } from "@/lib/censusGeocoder";

/**
 * Street-address suggestions for the search boxes (lib/geocode fetchSuggestions). The Census
 * geocoder knows every address range in the country, where OpenStreetMap knows only the house
 * numbers someone has mapped, so a typed "350 fifth ave new york" is answered here. It needs a
 * house number, a street and a city or ZIP; anything less returns an empty list, not an error.
 */
export type AddressSuggestion = { address: string; lat: number; lng: number; state: string; zip: string | null };
export type AddressSuggestResponse = { suggestions: AddressSuggestion[] };

type Match = { matchedAddress: string; coordinates: { x: number; y: number }; addressComponents?: { state?: string; zip?: string } };

const MAX = 5;
/** An address range changes only when the Census updates its files, so an answer is kept for a week. */
const CACHE_SECONDS = 7 * 24 * 60 * 60;

const matchesFor = unstable_cache(
  async (query: string): Promise<AddressSuggestion[]> => {
    // Short timeout: a suggestion that takes seconds has been overtaken by more typing anyway.
    const result = await censusJson("locations/onelineaddress", { address: query }, 3500);
    const seen = new Set<string>();
    const out: AddressSuggestion[] = [];
    for (const m of (result.addressMatches as Match[] | undefined) ?? []) {
      const state = m.addressComponents?.state ?? "";
      if (!state || seen.has(m.matchedAddress)) continue;
      seen.add(m.matchedAddress);
      out.push({ address: tidyCensusAddress(m.matchedAddress), lat: m.coordinates.y, lng: m.coordinates.x, state, zip: m.addressComponents?.zip ?? null });
      if (out.length === MAX) break;
    }
    return out;
  },
  ["census-address-suggest-v1"],
  { revalidate: CACHE_SECONDS },
);

const CACHE_HEADERS = { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" };

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get("q")?.trim().replace(/\s+/g, " ").toLowerCase() ?? "";
  // A house number, then at least a street and one more word (a city, a state or a ZIP).
  if (q.length > 120 || !/^\d+[a-z]?\s+\S+\s+\S+/.test(q)) return NextResponse.json({ suggestions: [] } satisfies AddressSuggestResponse, { headers: CACHE_HEADERS });
  try {
    return NextResponse.json({ suggestions: await matchesFor(q) } satisfies AddressSuggestResponse, { headers: CACHE_HEADERS });
  } catch {
    // The list falls back to OpenStreetMap suggestions; nothing here is worth an error to the reader.
    return NextResponse.json({ suggestions: [] } satisfies AddressSuggestResponse);
  }
}
