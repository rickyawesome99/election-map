import "server-only";
import { getCandidatePage, type CandidatePage } from "@/lib/candidateIndex";
import { findStateLegCandidate, type StateLegCandidatePage } from "@/lib/stateLegCandidateIndex";
import { candidateSlug } from "@/lib/candidateSlug";
import { statewidePeople, type StatewidePerson } from "@/lib/statewideCandidateIndex";

// Which down-ballot statewide candidates (lib/statewideCandidateIndex.ts) already have a federal or
// state legislative page, matched on any spelling on file and the state. The rest get a page of their
// own at /candidates/{name}-{st}: lib/candidatePageBuild.ts builds it, and the sitemap and the site
// search list it from here.

export type StatewideMatch = { person: StatewidePerson; federal: CandidatePage | null; leg: StateLegCandidatePage | null };

let cache: StatewideMatch[] | null = null;
export function statewideMatches(): StatewideMatch[] {
  if (cache) return cache;
  cache = statewidePeople().map((person) => {
    let federal: CandidatePage | null = null, leg: StateLegCandidatePage | null = null;
    for (const n of [person.name, ...person.spellings]) {
      const f = getCandidatePage(candidateSlug(n, person.abbr));
      if (!federal && f && f.state === person.stateName) federal = f;
      leg ??= findStateLegCandidate(n, person.stateName);
    }
    return { person, federal, leg };
  });
  return cache;
}

/** Statewide candidates with no other page: each has one of its own, at person.ownSlug. */
export const statewideOwnPeople = (): StatewidePerson[] => statewideMatches().filter((m) => !m.federal && !m.leg).map((m) => m.person);
