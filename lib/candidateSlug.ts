import { statesData } from "@/data/statesData";
import addressRules from "@/data/candidateAddressRules.json";

/** People who share a full name with another candidate on file. The one the data met first
 *  (Alabama's Mike Rogers, the 12-term congressman) keeps the bare slug; everyone else gets their
 *  state appended, so each has their own page, photo and record. Keyed by the name exactly as it
 *  appears in the data; a lookup matches the state by abbreviation or full name. */
const SHARED_NAMES: Record<string, { abbr: string; state: string }[]> = {
  "Mike Rogers": [{ abbr: "MI", state: "Michigan" }],
};

/** One person on file under more than one spelling (a nickname in an old result, the full ballot
 *  name in the current race). Every spelling maps to the name the page uses, so the records share
 *  one page and every link lands there, even if a re-scraped source brings the old spelling back. */
export const SAME_PERSON: Record<string, string> = {
  "Nicholas Begich III": "Nick Begich", // AK-01: the standard's name (the 2026 ballot printed the full name)
  "Michael V. Lawler": "Mike Lawler", // NY-17: his 2020 Assembly (AD-97) race. Not plain "Michael Lawler": a Maine legislator goes by that
};

/** SAME_PERSON scoped to one state, keyed "AB|spelling on file" — for spellings too common to map
 *  nationwide. The canonical name is the 2026 ballot name, else the most recent spelling. Without
 *  it the WAR key (lib/tplCompute.ts warCandidateKey) splits the person's record, and a 2026
 *  nominee filed under a new spelling forecasts with no track record (final audit 2026-11-03). */
export const SAME_PERSON_IN_STATE: Record<string, string> = {
  // Rewritten 2026-12-23 from the standard's list (data/edits/candidate_names.csv): every spelling here leads to the
  // person's standard name. Results and the 2026 lists already arrive under that name; this covers client code and
  // the few lists not yet converted.
  "AZ|Raul Grijalva": "Raúl Grijalva",
  "AZ|W John Williamson": "John Williamson",
  "CA|Christine Bish": "Chris Bish",
  "CA|Daniel Bocic Martinez": "Daniel Jose Bocic Martinez",
  "CA|Gilbert Cisneros": "Gil Cisneros",
  "CA|Gilbert Ray Cisneros": "Gil Cisneros",
  "CA|Justin Donald Fareed": "Justin Fareed",
  "CA|Kenneth Weston Wright": "Kenneth Wright",
  "CA|Luis Correa": "Lou Correa",
  "CA|Luz Maria Rivas": "Luz Rivas",
  "CA|Nanette Barragan": "Nanette Barragán",
  "CA|Nanette Diaz Barragán": "Nanette Barragán",
  "CO|Charles Casper Stockham": "Casper Stockham",
  "CT|James Himes": "Jim Himes",
  "FL|Cindy Lyn Banyai": "Cindy Banyai",
  "FL|Dana Marie Cottrell": "Dana Cottrell",
  "FL|Gregory Steube": "Greg Steube",
  "FL|Jesus Gabriel Navarro": "Jesus Navarro",
  "FL|L. J. Holloway": "LJ Holloway",
  "FL|LaShonda Holloway": "LJ Holloway",
  "FL|Maria Elvira Salazar": "María Elvira Salazar",
  "FL|Maria Salazar": "María Elvira Salazar",
  "FL|Maxwell Alejandro Frost": "Maxwell Frost",
  "FL|Val Butler Demings": "Val Demings",
  "FL|William Bronson": "Will Bronson",
  "GA|Richard McCormick": "Rich McCormick",
  "GA|Sanford Bishop Jr.": "Sanford Bishop",
  "HI|Charles K Djou": "Charles Djou",
  "IA|Bruce L Braley": "Bruce Braley",
  "IA|Cynthia Axne": "Cindy Axne",
  "IL|Bradley Scott Schneider": "Brad Schneider",
  "IL|James Marter": "Jim Marter",
  "IL|Tommy Hanson": "Tom Hanson",
  "IN|Andre Carson": "André Carson",
  "IN|Cynthia Wirth": "Cinde Wirth",
  "IN|James Baird": "Jim Baird",
  "IN|Rudy Yakym III": "Rudy Yakym",
  "LA|Ralph Lee Abraham": "Ralph Abraham",
  "MA|Lori Loureiro Trahan": "Lori Trahan",
  "MA|Roseann L Ehrhard Wofford": "Ann Wofford",
  "MD|April Delaney": "April McClain Delaney",
  "MD|C A Dutch Ruppersberger": "Dutch Ruppersberger",
  "MD|Johnny O Olszewski, Jr.": "John Olszewski",
  "MD|Kimberly Klacik": "Kim Klacik",
  "MN|Timothy Walz": "Tim Walz",
  "MO|Henry Robert Martin": "Henry Martin",
  "MS|Dianne Dodson Black": "Dianne Black",
  "MT|Matthew Rosendale": "Matt Rosendale",
  "NC|Butterfield": "G. K. Butterfield",
  "NC|G K Butterfield": "G. K. Butterfield",
  "NH|Lily Williams": "Lily Tang Williams",
  "NJ|Jefferson Van Drew": "Jeff Van Drew",
  "NJ|Joshua Gottheimer": "Josh Gottheimer",
  "NM|Alexis Martinez Johnson": "Alexis Johnson",
  "NM|Debra Haaland": "Deb Haaland",
  "NM|Gabriel Vasquez": "Gabe Vasquez",
  "NM|Stevan Pearce": "Steve Pearce",
  "NY|Bruce A Blakeman": "Bruce Blakeman",
  "NY|Marcus Molinaro": "Marc Molinaro",
  "NY|Michael LiPetri": "Mike LiPetri",
  "NY|Miriam Levitt Flisser": "Miriam Flisser",
  "NY|Nan A S Hayworth": "Nan Hayworth",
  "NY|Nicholas LaLota": "Nick LaLota",
  "NY|Nicholas Langworthy": "Nick Langworthy",
  "OH|Emilia Strong Sykes": "Emilia Sykes",
  "OH|Matthew Diemer": "Matt Diemer",
  "OH|Michael Turner": "Mike Turner",
  "PA|Christopher Deluzio": "Chris Deluzio",
  "PA|Daniel Meuser": "Dan Meuser",
  "PA|Daniel Philip Meuser": "Dan Meuser",
  "PA|Elizabeth Farnham": "Beth Farnham",
  "PA|Manan M Trivedi": "Manan Trivedi",
  "PA|Mary Scanlon": "Mary Gay Scanlon",
  "PA|Susan Ellis Wild": "Susan Wild",
  "RI|Allen Rodney Waters": "Allen Waters",
  "TN|Andrew Ogles": "Andy Ogles",
  "TN|Victoria Isabel Broderick": "Victoria Broderick",
  "TX|K Michael Conaway": "Michael Conaway",
  "TX|Lizzie Pannill Fletcher": "Lizzie Fletcher",
  "TX|Patrick David Gillespie": "Patrick Gillespie",
  "UT|Blake David Moore": "Blake Moore",
  "UT|Donna M McAleer": "Donna McAleer",
  "VA|Abigail Davis Spanberger": "Abigail Spanberger",
  "VA|H Morgan Griffith": "Morgan Griffith",
  "VA|Jennifer Kiggans": "Jen Kiggans",
  "VT|Rebecca Balint": "Becca Balint",
  "WA|David Reichert": "Dave Reichert",
  "WI|F James Sensenbrenner Jr": "James Sensenbrenner",
};

/** The name a candidate's page goes by: the SAME_PERSON spelling, or the name itself. `state`
 *  (abbreviation or full name) also applies the state-scoped spellings. */
export function canonicalCandidateName(name: string, state?: string | null): string {
  const abbr = state ? (state.length === 2 ? state : statesData.find((s) => s.name === state)?.abbr) : undefined;
  return (abbr && SAME_PERSON_IN_STATE[`${abbr}|${name}`]) ?? SAME_PERSON[name] ?? name;
}

/** The candidate page slug for a name. With the race's state, a person who shares their name with
 *  another candidate (SHARED_NAMES) gets their own slug: "mike-rogers-mi". */
export function candidateSlug(name: string, state?: string | null): string {
  name = canonicalCandidateName(name, state);
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const shared = state ? SHARED_NAMES[name]?.find((s) => s.abbr === state || s.state === state) : undefined;
  return shared ? `${base}-${shared.abbr.toLowerCase()}` : base;
}

const ADDRESS_OTHER = addressRules.other as Record<string, string>;
const ADDRESS_KEEP = new Set(addressRules.keep as string[]);
/** The address of a person's page (the person's id), for a link built from a name. `legAbbr` is given for a
 *  state legislative candidate, whose page is built under name + state: the address is the bare name unless the
 *  id keeps its state. Use this for every href; `candidateSlug` stays the key for photos and WAR.
 *  The rules file is written by scripts/buildCandidatePages.ts. */
export function candidateAddressSlug(name: string, state?: string | null, legAbbr?: string): string {
  if (legAbbr) {
    const base = candidateSlug(name), full = `${base}-${legAbbr.toLowerCase()}`;
    return ADDRESS_OTHER[full] ?? (ADDRESS_KEEP.has(full) ? full : base);
  }
  const slug = candidateSlug(name, state);
  return ADDRESS_OTHER[slug] ?? slug;
}

/** A line on a ballot that is not a person ("Write-ins", "Blank Ballots", "Void"), by the standard's rule
 *  (scripts/standard/races.py NON_CANDIDATE): "Blanks" is such a line, Megan Blanksma and Rick Devoid are people. */
export const NOT_A_PERSON = /\bwrite.?ins?\b|\bscatter(?:ing|ed)?\b|^blanks?(?: (?:votes?|ballots?))?$|^void(?: (?:votes?|ballots?))?$|\bunder.?votes?\b|\bover.?votes?\b|\bnone of\b|^no candidate|^uncommitted|^total$/i;
