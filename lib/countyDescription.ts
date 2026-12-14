import "server-only";

import countyPlaces from "@/data/countyPlaces.json";
import countyAreaType from "@/data/countyAreaType.json";
import countyNotes from "@/data/countyNotes.json";
import { countyPresidentialData } from "@/data/countyPresidentialData";
import { countyDemographics } from "@/data/countyDemographics";
import { countyDisplayName } from "@/lib/countyName";
import { FIPS_TO_STATE } from "@/lib/fips";

/**
 * The short description at the top of a county page: what kind of place it is, where it is, the
 * cities in it, and how it votes.
 *
 *   "A suburban county west of Des Moines that includes Waukee and West Des Moines. Donald Trump
 *    won here by 5 points in 2024."
 *
 * The geography comes from data/countyPlaces.json (scripts/build-county-places.py) and the county
 * type from data/countyAreaType.json; the vote figures are read from the presidential county
 * results here, so the text follows the data and is never stored. Between the two sits an optional
 * hand-written note (data-entry/county-notes/, `npm run county-notes`) on what the county is known for.
 * LEAD_OVERRIDES replaces the first sentence where the rule reads wrong.
 */

type Places = { places?: string[]; metro?: string; dir?: string; core?: boolean; self?: boolean; region?: string };

const PLACES = countyPlaces as Record<string, Places>;
const TYPE_OF = countyAreaType as Record<string, number>;
/** The hand-written sentence on what the county is known for (scripts/build-county-notes.py). */
const NOTES = countyNotes as Record<string, string>;
const TYPE_WORDS = ["urban", "suburban", "exurban", "rural"] as const;

/** A county holding its metro's main city, but not dense enough to be "urban", is named by size. */
const SMALL_CITY_MAX_POP = 250_000;
/** A county this large that holds its metro's main city needs no "in eastern Texas". */
const BIG_CITY_POP = 500_000;
/** A racial or ethnic majority is named from this share of residents. */
const MAJORITY_PCT = 50;

/** A 2020 to 2024 shift toward Republicans is named from this size; the country moved about 6. */
const SHIFT_R_MIN = 8;
/** Any real 2020 to 2024 shift toward Democrats is named: 1 county in 20 had one. */
const SHIFT_D_MIN = 1;
/** The 2012 to 2024 change is named from these sizes when the county did not change hands. */
const LONG_R_MIN = 25;
const LONG_D_MIN = 10;

const LEAD_OVERRIDES: Record<string, string> = {
  "36005": "The New York City borough of the Bronx.",
  "36047": "The New York City borough of Brooklyn.",
  "36061": "The New York City borough of Manhattan.",
  "36081": "The New York City borough of Queens.",
  "36085": "The New York City borough of Staten Island, the most suburban of the five.",
  "11001": "The nation's capital, an urban federal district.",
};

const NOMINEES: Record<number, { dem: string; rep: string }> = {
  2012: { dem: "Barack Obama", rep: "Mitt Romney" },
  2020: { dem: "Joe Biden", rep: "Donald Trump" },
  2024: { dem: "Kamala Harris", rep: "Donald Trump" },
};

function list(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** "31 points", "1 point", "0.4 points": whole numbers, one decimal under a point. */
function points(value: number): string {
  const abs = Math.abs(value);
  if (abs < 0.95) return `${Math.max(abs, 0.1).toFixed(1)} points`;
  const n = Math.round(abs);
  return `${n} point${n === 1 ? "" : "s"}`;
}

function noun(fips: string, name: string, self: boolean): string {
  const st = fips.slice(0, 2);
  if (self && ["51", "24", "29", "32"].includes(st) && Number(fips.slice(2)) >= 500) return "independent city";
  const full = countyDisplayName(fips, name);
  const m = full.match(/(County|Parish|City and Borough|Borough|Census Area|Municipality)$/);
  return m ? m[1].toLowerCase() : "county";
}

function lead(fips: string, name: string): string {
  if (LEAD_OVERRIDES[fips]) return LEAD_OVERRIDES[fips];
  const p = PLACES[fips] ?? {};
  const type = TYPE_OF[fips];
  const demo = countyDemographics[fips];
  const stateName = FIPS_TO_STATE[fips.slice(0, 2)]?.name;

  let kind: string = TYPE_WORDS[type] ?? "";
  if (p.core && type !== 0 && (p.places || p.self)) {
    kind = (demo?.population ?? 0) >= SMALL_CITY_MAX_POP ? "metropolitan" : "small-city";
  }
  const majority = (demo?.blackPct ?? 0) >= MAJORITY_PCT ? "majority-Black" : (demo?.hispanicPct ?? 0) >= MAJORITY_PCT ? "majority-Hispanic" : "";
  const adjectives = [kind, majority].filter(Boolean).join(", ");
  const kindNoun = noun(fips, name, !!p.self);
  const article = /^[aeiou]/i.test(adjectives || kindNoun) ? "An" : "A";

  const where = p.metro
    ? p.dir ? `${p.dir} of ${p.metro}` : `in the ${p.metro} area`
    : p.region && stateName && !(p.core && (demo?.population ?? 0) >= BIG_CITY_POP) ? `in ${p.region} ${stateName}` : "";

  const text = [article, adjectives, kindNoun, where].filter(Boolean).join(" ");
  // A piece of the metro's main city (or its namesake across the state line) is not named twice.
  const places = (p.places ?? []).filter((place) => place !== p.metro);
  if (places.length) return `${text} that includes ${list(places)}.`;
  if (p.self && p.core && kindNoun !== "independent city") return `${text}, one and the same as the city of ${name}.`;
  return `${text}.`;
}

function politics(fips: string): string {
  const years = countyPresidentialData[fips]?.years;
  const y24 = years?.[2024];
  if (!y24) return "";
  const m24 = y24.margin; // R-positive
  const side = (m: number) => (m > 0 ? "rep" : "dem");
  const text = `${NOMINEES[2024][side(m24)]} won here by ${points(m24)} in 2024`;

  const m20 = years[2020]?.margin;
  const m12 = years[2012]?.margin;
  const shift = m20 != null ? m24 - m20 : null;
  const long = m12 != null ? m24 - m12 : null;
  const toward = (d: number) => (d > 0 ? "Republicans" : "Democrats");

  if (m20 != null && side(m20) !== side(m24)) {
    return `${text}, after ${NOMINEES[2020][side(m20)]} carried it by ${points(m20)} in 2020.`;
  }
  if (m12 != null && side(m12) !== side(m24)) {
    return `${text}. ${NOMINEES[2012][side(m12)]} carried it by ${points(m12)} in 2012.`;
  }
  if (shift != null && (shift >= SHIFT_R_MIN || shift <= -SHIFT_D_MIN)) {
    // Same party both years (a flip returned above), so the margins compare directly.
    const grew = Math.abs(m24) > Math.abs(m20!);
    const before = m24 > 0 ? points(m20!) : `${NOMINEES[2020].dem}'s ${points(m20!)}`;
    return `${text}, ${grew ? "up" : "down"} from ${before} in 2020.`;
  }
  if (long != null && (long >= LONG_R_MIN || long <= -LONG_D_MIN)) {
    return `${text}. It has moved ${points(long)} toward ${toward(long)} since 2012.`;
  }
  return `${text}.`;
}

/** The hand-written note. Where it opens by naming a city the first sentence has just listed
 * ("Casper, an oil city."), the name is dropped: "An oil city." */
function note(fips: string): string {
  const text = NOTES[fips];
  if (!text) return "";
  for (const place of PLACES[fips]?.places ?? []) {
    for (const sep of [", ", "; "]) {
      if (text.startsWith(place + sep)) {
        const rest = text.slice(place.length + sep.length);
        return rest[0].toUpperCase() + rest.slice(1);
      }
    }
  }
  return text;
}

/** The description for one county, or null when the county is not on the site. */
export function countyDescription(fips: string): string | null {
  const county = countyPresidentialData[fips];
  if (!county) return null;
  return [lead(fips, county.countyName), note(fips), politics(fips)].filter(Boolean).join(" ");
}
