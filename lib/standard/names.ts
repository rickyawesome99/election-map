import "server-only";
import { statesData } from "@/data/statesData";
import { candidateAliasRows, candidateRows, candidateSpellingRows } from "./tables";

// The name the site prints for a person: their standard name (data/standard/candidates.csv, one per person).
//
// Records, generated files and hand-kept lists carry the spelling their source used, and every join and calculation
// reads that spelling, so no figure depends on this module. It is applied where data is made ready for the screen:
// a spelling in a state leads to one person (data/standard/candidate_spellings.csv, written by the standard build from
// data/edits/candidate_names.csv), and the person's standard name is shown in its place.

let bySpelling: Map<string, string> | null = null; // `${state}|${spelling}` -> standard name
let nameOfId: Map<string, string> | null = null;
let aliasOf: Map<string, string> | null = null;
const ABBR = new Map(statesData.map((s) => [s.name, s.abbr]));

function load(): Map<string, string> {
  if (bySpelling) return bySpelling;
  nameOfId = new Map(candidateRows().map((c) => [c.candidate_id, c.name]));
  bySpelling = new Map();
  for (const r of candidateSpellingRows()) {
    const name = nameOfId.get(r.candidate_id);
    if (name) bySpelling.set(`${r.state}|${r.spelling}`, name);
  }
  return bySpelling;
}

/** The standard name for a spelling used in a state (abbreviation or full name); the spelling itself when it is
 *  already the standard name, is not on the list, or is shared by two people in that state. */
export function shownCandidate<T extends string | null | undefined>(name: T, state: string | null | undefined): T {
  if (!name || !state) return name;
  const abbr = state.length === 2 ? state.toUpperCase() : ABBR.get(state);
  return ((abbr && load().get(`${abbr}|${name}`)) || name) as T;
}

let spellingsById: Map<string, string[]> | null = null; // `${state}|${id}` -> the other spellings on file
let idByName: Map<string, string | null> | null = null; // `${state}|${standard name}` -> id (null where two people share it)
/** Every spelling the standard holds for the person a name means in a state, the name itself first. For matching a
 *  list that spells people its own way (campaign-finance filings) to a candidate. */
export function candidateSpellings(name: string, state: string): string[] {
  load();
  if (!spellingsById) {
    spellingsById = new Map(); idByName = new Map();
    const idOf = new Map<string, string>();
    for (const r of candidateSpellingRows()) {
      idOf.set(`${r.state}|${r.spelling}`, r.candidate_id);
      const k = `${r.state}|${r.candidate_id}`;
      (spellingsById.get(k) ?? spellingsById.set(k, []).get(k)!).push(r.spelling);
    }
    for (const c of candidateRows()) for (const st of c.states ? c.states.split(" ") : []) {
      const k = `${st}|${c.name}`;
      idByName.set(k, idByName.has(k) ? null : c.candidate_id);
    }
    for (const [k, id] of idOf) if (!idByName.has(k)) idByName.set(k, id);
  }
  const abbr = state.length === 2 ? state.toUpperCase() : ABBR.get(state) ?? state;
  const id = idByName!.get(`${abbr}|${name}`);
  if (!id) return [name];
  const std = nameOfId!.get(id);
  return [...new Set([name, ...(std ? [std] : []), ...(spellingsById.get(`${abbr}|${id}`) ?? [])])];
}

/** The standard's id for the person a name means in a state; null when the name is not on the list or two people
 *  in the state share it. */
export function candidateIdFor(name: string, state: string): string | null {
  candidateSpellings(name, state);
  const abbr = state.length === 2 ? state.toUpperCase() : ABBR.get(state) ?? state;
  return idByName!.get(`${abbr}|${name}`) ?? null;
}
/** True when two people on the standard's list share this name in the state. */
export function sharedCandidateName(name: string, state: string): boolean {
  candidateSpellings(name, state);
  const abbr = state.length === 2 ? state.toUpperCase() : ABBR.get(state) ?? state;
  return idByName!.get(`${abbr}|${name}`) === null;
}
/** A person's standard name by id. */
export function standardNameOfId(id: string): string | null { load(); return nameOfId!.get(id) ?? null; }

/** The standard name of the person a candidate page address belongs to (a current id or an earlier address), or null. */
export function shownNameForAddress(slug: string): string | null {
  load();
  aliasOf ??= new Map(candidateAliasRows().map((r) => [r.old_id, r.candidate_id]));
  return nameOfId!.get(slug) ?? nameOfId!.get(aliasOf.get(slug) ?? "") ?? null;
}
