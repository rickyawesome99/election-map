// Place search shared by the District Finder and /precincts. A typed search goes to OpenStreetMap
// through Nominatim; suggestions as the reader types come from two places (Nominatim's usage policy
// forbids autocomplete on its public server): the Census geocoder through /api/address-suggest for a
// street address, and Photon for everything else (streets, towns, counties, landmarks).
// Client-side only. Both caches exist because Nominatim's policy requires caching.
import type { AddressSuggestResponse } from "@/app/api/address-suggest/route";

export const NOMINATIM = "https://nominatim.openstreetmap.org";
/** Long enough for a slow answer, short enough that a dead service hands over to the fallback. */
export const GEOCODER_TIMEOUT_MS = 6000;

export interface NominatimAddress {
  house_number?: string;
  road?: string;
  city?: string;
  town?: string;
  village?: string;
  hamlet?: string;
  municipality?: string;
  suburb?: string;
  county?: string;
  state?: string;
  "ISO3166-2-lvl4"?: string; // e.g. "US-IL"
}

export function formatUSAddress(addr: NominatimAddress): string {
  const street = [addr.house_number, addr.road].filter(Boolean).join(" ");
  const city = addr.city ?? addr.town ?? addr.village ?? addr.hamlet ?? addr.municipality ?? addr.suburb ?? addr.county ?? "";
  // ISO3166-2-lvl4 is "US-IL" → "IL"; DC comes back as "US-DC" → "DC"
  const stateCode = addr["ISO3166-2-lvl4"]?.split("-").pop() ?? addr.state ?? "";
  const cityState = [city, stateCode].filter(Boolean).join(" ");
  return [street, cityState].filter(Boolean).join(", ");
}

/** Nominatim's best match for a typed address — null when it is unreachable or finds nothing.
 *  `state` is the two-letter code where Nominatim gives one. */
export async function nominatimSearch(address: string): Promise<{ lat: number; lng: number; matchedAddress: string; state: string | null } | null> {
  const params = new URLSearchParams({
    format: "json", q: address, countrycodes: "us", limit: "1", addressdetails: "1",
  });
  try {
    const res = await fetch(`${NOMINATIM}/search?${params}`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(GEOCODER_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const data: { lat: string; lon: string; display_name: string; address?: NominatimAddress }[] = await res.json();
    if (!data[0]) return null;
    const code = data[0].address?.["ISO3166-2-lvl4"]?.split("-").pop() ?? null;
    return { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon), matchedAddress: data[0].display_name.replace(/, United States$/, ""), state: code };
  } catch {
    return null;
  }
}

export interface Suggestion {
  displayName: string;
  /** The line shown in the list and put in the search box when picked. */
  shortName: string;
  /** Where the suggestion is, its state's full name, and what kind of place it is (Photon's type:
   *  house, street, city, county, state...). */
  lat: number;
  lng: number;
  state: string | null;
  kind: string | null;
  /** A landmark's own name, where the first line is its street address ("White House"). */
  detail?: string;
  /** "census": an address the Census geocoder placed. "osm": OpenStreetMap, through Photon. */
  source: "census" | "osm";
  /** The house number is the reader's, set on a street OpenStreetMap knows: the point is the street,
   *  not the house. A caller that needs the house runs `shortName` through an address geocoder. */
  approximate?: boolean;
}

/** Where the reader is looking, so nearby streets and towns come first. `zoom` is the map's. */
export type SuggestionBias = { lat: number; lng: number; zoom: number };

const PHOTON = "https://photon.komoot.io/api/";
/** West, south, east, north — the fifty states, so suggestions stay in the country. */
const US_BBOX = "-179.2,17.8,-65.0,71.5";
const MAX_SUGGESTIONS = 6;
const suggestionCache = new Map<string, Suggestion[]>();

interface PhotonProperties {
  countrycode?: string;
  name?: string;
  housenumber?: string;
  street?: string;
  city?: string;
  district?: string;
  county?: string;
  state?: string;
  postcode?: string;
  type?: string;
}
type PhotonFeature = { properties: PhotonProperties; geometry?: { coordinates?: [number, number] } };

const STATE_ABBR: Record<string, string> = {
  Alabama: "AL", Alaska: "AK", Arizona: "AZ", Arkansas: "AR", California: "CA", Colorado: "CO", Connecticut: "CT", Delaware: "DE",
  "District of Columbia": "DC", Florida: "FL", Georgia: "GA", Hawaii: "HI", Idaho: "ID", Illinois: "IL", Indiana: "IN", Iowa: "IA",
  Kansas: "KS", Kentucky: "KY", Louisiana: "LA", Maine: "ME", Maryland: "MD", Massachusetts: "MA", Michigan: "MI", Minnesota: "MN",
  Mississippi: "MS", Missouri: "MO", Montana: "MT", Nebraska: "NE", Nevada: "NV", "New Hampshire": "NH", "New Jersey": "NJ",
  "New Mexico": "NM", "New York": "NY", "North Carolina": "NC", "North Dakota": "ND", Ohio: "OH", Oklahoma: "OK", Oregon: "OR",
  Pennsylvania: "PA", "Rhode Island": "RI", "South Carolina": "SC", "South Dakota": "SD", Tennessee: "TN", Texas: "TX", Utah: "UT",
  Vermont: "VT", Virginia: "VA", Washington: "WA", "West Virginia": "WV", Wisconsin: "WI", Wyoming: "WY",
};
const STATE_NAME: Record<string, string> = Object.fromEntries(Object.entries(STATE_ABBR).map(([name, abbr]) => [abbr, name]));

// One spelling per street, so "350 5TH AVE" (Census) and "350 Fifth Avenue" (OpenStreetMap) are
// recognised as the same suggestion.
const STREET_WORDS: Record<string, string> = {
  avenue: "ave", street: "st", road: "rd", drive: "dr", boulevard: "blvd", lane: "ln", court: "ct", place: "pl", terrace: "ter",
  highway: "hwy", parkway: "pkwy", circle: "cir", square: "sq", trail: "trl", way: "way", north: "n", south: "s", east: "e", west: "w",
  northeast: "ne", northwest: "nw", southeast: "se", southwest: "sw", first: "1st", second: "2nd", third: "3rd", fourth: "4th",
  fifth: "5th", sixth: "6th", seventh: "7th", eighth: "8th", ninth: "9th", tenth: "10th", mount: "mt", saint: "st",
};
const streetKey = (street: string) => street.toLowerCase().replace(/[.,]/g, "").split(/\s+/).map((w) => STREET_WORDS[w] ?? w).join(" ");

async function photon(query: string, signal: AbortSignal, bias?: SuggestionBias, layers?: string[]): Promise<PhotonFeature[]> {
  const params = new URLSearchParams({ q: query, limit: "8", lang: "en", bbox: US_BBOX });
  // Only once the reader has zoomed in on somewhere: a bias toward the middle of the country helps nobody.
  if (bias && bias.zoom >= 6) {
    params.set("lat", bias.lat.toFixed(3));
    params.set("lon", bias.lng.toFixed(3));
    params.set("zoom", String(Math.round(Math.min(bias.zoom, 14))));
  }
  for (const layer of layers ?? []) params.append("layer", layer);
  try {
    const res = await fetch(`${PHOTON}?${params}`, { signal });
    if (!res.ok) return [];
    const data: { features?: PhotonFeature[] } = await res.json();
    return (data.features ?? []).filter((f) => f.properties.countrycode === "US");
  } catch {
    return [];
  }
}

async function censusAddresses(query: string, signal: AbortSignal): Promise<Suggestion[]> {
  try {
    const res = await fetch(`/api/address-suggest?${new URLSearchParams({ q: query })}`, { signal });
    if (!res.ok) return [];
    const data = (await res.json()) as AddressSuggestResponse;
    return data.suggestions.map((s) => ({
      displayName: s.address, shortName: s.address, lat: s.lat, lng: s.lng, state: STATE_NAME[s.state] ?? null, kind: "house", source: "census" as const,
    }));
  } catch {
    return [];
  }
}

/** "5th Avenue", "New York, NY 10118": the two halves of a Photon result's address line. */
function photonParts(p: PhotonProperties): { street: string; place: string } {
  const street = p.street ?? (p.type === "street" ? p.name ?? "" : "");
  const state = p.state ? STATE_ABBR[p.state] ?? p.state : "";
  const city = p.city ?? p.district ?? p.county ?? "";
  // A state on its own is named in full; after a city it is the postal code.
  const place = city ? [city, [state, p.postcode].filter(Boolean).join(" ")].filter(Boolean).join(", ") : p.state ?? "";
  return { street, place };
}

/**
 * Suggestions for a half-typed search. With a house number typed, the list is addresses only: first
 * the ones the Census geocoder placed, then the same number on streets OpenStreetMap knows (the
 * number is the reader's own, so those are marked `approximate`). Without one, it is places.
 */
export async function fetchSuggestions(query: string, signal: AbortSignal, bias?: SuggestionBias): Promise<Suggestion[]> {
  const text = query.trim().replace(/\s+/g, " ");
  const key = `${text.toLowerCase()}|${bias && bias.zoom >= 6 ? `${bias.lat.toFixed(1)},${bias.lng.toFixed(1)}` : ""}`;
  const cached = suggestionCache.get(key);
  if (cached) return cached;

  const numbered = /^(\d+[a-z]?)\s+(\S.*)$/i.exec(text);
  const seen = new Set<string>();
  const out: Suggestion[] = [];
  const add = (dedupe: string, s: Suggestion) => {
    if (out.length >= MAX_SUGGESTIONS || seen.has(dedupe) || !Number.isFinite(s.lat) || !Number.isFinite(s.lng)) return;
    seen.add(dedupe);
    out.push(s);
  };

  if (numbered) {
    const [, number, rest] = numbered;
    const [census, houses, streets] = await Promise.all([
      censusAddresses(text, signal),
      photon(text, signal, bias),
      photon(rest, signal, bias, ["street"]),
    ]);
    if (signal.aborted) return [];
    // "350 5th Ave, New York, NY 10118" → number | street | ZIP.
    for (const s of census) {
      const m = /^(\S+)\s+([^,]+),.*?(\d{5})?$/.exec(s.shortName);
      add(m ? `${m[1].toLowerCase()}|${streetKey(m[2])}|${m[3] ?? ""}` : s.shortName, s);
    }
    const fromPhoton = (f: PhotonFeature, exact: boolean) => {
      const p = f.properties;
      const { street, place } = photonParts(p);
      if (!street || !place) return;
      const [lng, lat] = f.geometry?.coordinates ?? [NaN, NaN];
      const shortName = `${exact ? p.housenumber : number} ${street}, ${place}`;
      const named = exact && p.name && p.name !== street && !p.name.startsWith(`${p.housenumber} `) ? p.name : undefined;
      add(`${number.toLowerCase()}|${streetKey(street)}|${p.postcode ?? ""}`, {
        displayName: [named, shortName].filter(Boolean).join(", "), shortName, lat, lng, state: p.state ?? null, kind: "house", source: "osm",
        ...(named ? { detail: named } : {}), ...(exact ? {} : { approximate: true }),
      });
    };
    // The reader's number where OpenStreetMap has that very house, then on the streets that match.
    for (const f of houses) if (f.properties.housenumber?.toLowerCase() === number.toLowerCase()) fromPhoton(f, true);
    // With the address itself already found, a few same-named streets elsewhere are enough.
    const room = out.length > 0 ? Math.min(MAX_SUGGESTIONS, out.length + 3) : MAX_SUGGESTIONS;
    for (const f of [...streets, ...houses.filter((h) => h.properties.street)]) if (out.length < room) fromPhoton(f, false);
  } else {
    const features = await photon(text, signal, bias);
    if (signal.aborted) return [];
    for (const f of features) {
      const p = f.properties;
      const { street, place } = photonParts(p);
      const streetLine = street ? [p.housenumber, street].filter(Boolean).join(" ") : "";
      // A place with no street of its own (a city, a county) is its own first line.
      const first = streetLine || (p.name !== p.city && p.name !== p.state ? p.name : "") || "";
      // A city is named with its state alone ("Des Moines, IA"), not its county as well.
      const cityState = p.type === "city" && p.name && p.state ? `${p.name}, ${STATE_ABBR[p.state] ?? p.state}` : null;
      const shortName = cityState ?? [first, place].filter(Boolean).join(", ");
      if (!shortName) continue;
      const named = streetLine && p.name && p.name !== street && p.name !== streetLine ? p.name : undefined;
      const [lng, lat] = f.geometry?.coordinates ?? [NaN, NaN];
      add(shortName, { displayName: [named, shortName].filter(Boolean).join(", "), shortName, lat, lng, state: p.state ?? null, kind: p.type ?? null, source: "osm", ...(named ? { detail: named } : {}) });
    }
  }
  suggestionCache.set(key, out);
  return out;
}
