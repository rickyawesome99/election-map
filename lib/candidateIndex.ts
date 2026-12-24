import { senateNoElection, senateHoldovers, governorNoElection, electionYear, presPastResults, type NoElectionEntry } from "@/lib/raceData";
import { forecastsFor, type ForecastedRace } from "@/lib/final2026";
import { popVoteData } from "@/data/popVoteData";
import { outsideRunnerUpOf } from "@/data/outsideRunnerUps";
import type { RowRunnerUp } from "@/lib/rowMargin";
import { candidateSlug, canonicalCandidateName } from "./candidateSlug";
import { candidateIdFor, sharedCandidateName, shownCandidate, standardNameOfId } from "@/lib/standard/names";
import { standardTotals, STANDARD_YEARS } from "@/lib/standard/tables";
import { statesData } from "@/data/statesData";

// ── Types ─────────────────────────────────────────────────────────────────────

export type CandidateHistoryEntry = {
  year: number;
  raceType: "house" | "senate" | "governor" | "president";
  raceId: string;
  raceName: string;
  racePath: string;
  party: "D" | "R" | "I";
  oppParty: "D" | "R" | "I";
  /** The other major-party nominee, when there was one, and their candidate page. */
  oppName?: string;
  oppSlug?: string;
  side: "dem" | "rep";
  demPct: number;
  repPct: number;
  demVotes?: number;
  repVotes?: number;
  demEV?: number;
  repEV?: number;
  incumbent: boolean;
  isCurrent: boolean;
  /** Who finished second, where that is neither major-party nominee on file. */
  runnerUp?: RowRunnerUp;
};

export type CandidatePage = {
  name: string;
  slug: string;
  /** The name the photo registry files the person under, where the page prints another (their standard name). */
  photoName?: string;
  party: "D" | "R" | "I";
  tab: "house" | "senate" | "governor" | "president";
  state: string;
  currentPosition?: string; // e.g. "Governor · Nebraska" or "U.S. Senator · Alaska"
  currentRace?: {
    id: string;
    raceType: "house" | "senate" | "governor" | "president";
    raceName: string;
    racePath: string;
    incumbent: boolean;
    probability: number;
    rating: string;
    margin: number;
    /** Which slot of the race the candidate fills: probability is P(the "dem" slot wins). */
    side: "dem" | "rep";
    opponent?: { name: string; party: "D" | "R" | "I"; slug: string };
  };
  history: CandidateHistoryEntry[];
};

// ── Internal raw-entry accumulator ────────────────────────────────────────────

type RawEntry = {
  name: string;
  party: "D" | "R" | "I";
  raceType: "house" | "senate" | "governor" | "president";
  raceId: string;
  raceName: string;
  racePath: string;
  state: string;
  year: number;
  side: "dem" | "rep";
  demPct: number;
  repPct: number;
  demVotes?: number;
  repVotes?: number;
  demEV?: number;
  repEV?: number;
  incumbent: boolean;
  isCurrent: boolean;
  runnerUp?: RowRunnerUp;
  currentPosition?: string;
  probability?: number;
  rating?: string;
  margin?: number;
  opponentName?: string;
  opponentParty?: "D" | "R" | "I";
};

const SKIP_NAMES = new Set([
  "",
  "tbd",
  "democrat",
  "republican",
  "independent",
  "democratic candidate",
  "republican candidate",
  "write-in",
  "write in",
  "unopposed",
]);

function isValidName(name: string | undefined): name is string {
  if (!name || name.trim().length < 3) return false;
  return !SKIP_NAMES.has(name.trim().toLowerCase());
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function positionString(raceType: "house" | "senate" | "governor", state: string, raceName: string): string {
  if (raceType === "senate") return `U.S. Senator · ${state}`;
  if (raceType === "governor") return `Governor · ${state}`;
  return `U.S. Representative · ${raceName}`; // house: raceName is the district ID e.g. "NE-01"
}

// ── Collectors ────────────────────────────────────────────────────────────────

function collectFromRaces(races: ForecastedRace[], racePathPrefix: string): RawEntry[] {
  const entries: RawEntry[] = [];

  for (const race of races) {
    const raceSlug = racePathPrefix === "/house" ? race.name.toLowerCase() : race.id.toLowerCase().replace(/-2$/, "2");
    const racePath = `${racePathPrefix}/${raceSlug}`;
    const demPctProjected = (100 + race.margin) / 2;
    const repPctProjected = (100 - race.margin) / 2;

    // 2026 active candidates
    if (race.candidates) {
      const { dem, rep } = race.candidates;
      if (isValidName(dem.name)) {
        entries.push({
          name: dem.name,
          party: dem.party,
          raceType: race.raceType,
          raceId: race.id,
          raceName: race.name,
          racePath,
          state: race.state,
          year: electionYear,
          side: "dem",
          demPct: demPctProjected,
          repPct: repPctProjected,
          incumbent: dem.incumbent,
          isCurrent: true,
          currentPosition: dem.incumbent ? positionString(race.raceType, race.state, race.name) : undefined,
          probability: race.probability,
          rating: race.rating,
          margin: race.margin,
          opponentName: isValidName(rep.name) ? rep.name : undefined,
          opponentParty: rep.party,
        });
      }
      if (isValidName(rep.name)) {
        entries.push({
          name: rep.name,
          party: rep.party,
          raceType: race.raceType,
          raceId: race.id,
          raceName: race.name,
          racePath,
          state: race.state,
          year: electionYear,
          side: "rep",
          demPct: demPctProjected,
          repPct: repPctProjected,
          incumbent: rep.incumbent,
          isCurrent: true,
          currentPosition: rep.incumbent ? positionString(race.raceType, race.state, race.name) : undefined,
          probability: race.probability,
          rating: race.rating,
          margin: race.margin,
          opponentName: isValidName(dem.name) ? dem.name : undefined,
          opponentParty: dem.party,
        });
      }
    }

    // Past results
    for (const res of race.pastResults ?? []) {
      const runnerUp = outsideRunnerUpOf(race.raceType, race.raceType === "house" ? race.name : race.id.slice(0, 2), res);
      if (isValidName(res.demCandidate)) {
        entries.push({
          name: res.demCandidate,
          party: res.demParty ?? "D",
          raceType: race.raceType,
          raceId: race.id,
          raceName: race.name,
          racePath,
          state: race.state,
          year: res.year,
          side: "dem",
          demPct: res.demPct,
          repPct: res.repPct,
          demVotes: res.demVotes,
          repVotes: res.repVotes,
          incumbent: res.demIncumbent ?? false,
          isCurrent: false,
          runnerUp,
          opponentParty: res.repParty ?? "R",
          opponentName: isValidName(res.repCandidate) ? res.repCandidate : undefined,
        });
      }
      if (isValidName(res.repCandidate)) {
        entries.push({
          name: res.repCandidate,
          party: res.repParty ?? "R",
          raceType: race.raceType,
          raceId: race.id,
          raceName: race.name,
          racePath,
          state: race.state,
          year: res.year,
          side: "rep",
          demPct: res.demPct,
          repPct: res.repPct,
          demVotes: res.demVotes,
          repVotes: res.repVotes,
          incumbent: res.repIncumbent ?? false,
          isCurrent: false,
          runnerUp,
          opponentParty: res.demParty ?? "D",
          opponentName: isValidName(res.demCandidate) ? res.demCandidate : undefined,
        });
      }
    }
  }

  return entries;
}

function collectFromNoElection(
  noElectionEntries: NoElectionEntry[],
  raceType: "senate" | "governor",
  racePathPrefix: string,
  pathSuffix: (abbr: string) => string = () => "",
): RawEntry[] {
  const entries: RawEntry[] = [];

  for (const entry of noElectionEntries) {
    const idSuffix = pathSuffix(entry.abbr);
    const racePath = `${racePathPrefix}/${entry.abbr.toLowerCase()}${idSuffix}`;

    // Incumbent as a standalone entry (covers cases where pastResults may not go far enough back)
    if (isValidName(entry.incumbent)) {
      // We'll pick up their history from pastResults below.
      // Only add a stub if they don't appear there at all — handled in deduplication.
      // For now, mark them so we at least register the name.
    }

    // Past results
    for (const res of entry.pastResults ?? []) {
      const runnerUp = outsideRunnerUpOf(raceType, entry.abbr, res);
      if (isValidName(res.demCandidate)) {
        entries.push({
          name: res.demCandidate,
          party: res.demParty ?? "D",
          raceType,
          raceId: entry.abbr + idSuffix,
          raceName: entry.state,
          racePath,
          state: entry.state,
          year: res.year,
          side: "dem",
          demPct: res.demPct,
          repPct: res.repPct,
          demVotes: res.demVotes,
          repVotes: res.repVotes,
          incumbent: res.demIncumbent ?? false,
          isCurrent: false,
          runnerUp,
          opponentParty: res.repParty ?? "R",
          opponentName: isValidName(res.repCandidate) ? res.repCandidate : undefined,
        });
      }
      if (isValidName(res.repCandidate)) {
        entries.push({
          name: res.repCandidate,
          party: res.repParty ?? "R",
          raceType,
          raceId: entry.abbr + idSuffix,
          raceName: entry.state,
          racePath,
          state: entry.state,
          year: res.year,
          side: "rep",
          demPct: res.demPct,
          repPct: res.repPct,
          demVotes: res.demVotes,
          repVotes: res.repVotes,
          incumbent: res.repIncumbent ?? false,
          isCurrent: false,
          runnerUp,
          opponentParty: res.demParty ?? "D",
          opponentName: isValidName(res.demCandidate) ? res.demCandidate : undefined,
        });
      }
    }
  }

  return entries;
}

// 2008 and 2012 predate the state-by-state presidential dataset (presPastResults, which
// starts at 2016); figures here are the certified national popular-vote and electoral-vote
// totals for those two elections.
const PRE_2016_PRESIDENTIAL: {
  year: number;
  demCandidate: string;
  repCandidate: string;
  demIncumbent?: boolean;
  repIncumbent?: boolean;
  demPct: number;
  repPct: number;
  demVotes: number;
  repVotes: number;
  demEV: number;
  repEV: number;
}[] = [
  { year: 2008, demCandidate: "Barack Obama", repCandidate: "John McCain", demPct: 52.9, repPct: 45.7, demVotes: 69498516, repVotes: 59948323, demEV: 365, repEV: 173 },
  { year: 2012, demCandidate: "Barack Obama", repCandidate: "Mitt Romney", demIncumbent: true, demPct: 51.1, repPct: 47.2, demVotes: 65915795, repVotes: 60933504, demEV: 332, repEV: 206 },
];

function collectPresidential(): RawEntry[] {
  const entries: RawEntry[] = [];
  const racePath = "/analysis/popular-vote";
  const raceName = "United States";

  type PresYear = (typeof PRE_2016_PRESIDENTIAL)[number];
  const byYear: PresYear[] = [...PRE_2016_PRESIDENTIAL];

  for (const year of [2016, 2020, 2024] as const) {
    const pv = popVoteData.find(r => r.type === "President" && r.year === year);
    const stateRow = presPastResults["CA"]?.find(r => r.year === year);
    if (!pv || !stateRow?.demCandidate || !stateRow?.repCandidate) continue;
    byYear.push({
      year,
      demCandidate: stateRow.demCandidate,
      repCandidate: stateRow.repCandidate,
      demIncumbent: stateRow.demIncumbent,
      repIncumbent: stateRow.repIncumbent,
      demPct: pv.demPct,
      repPct: pv.repPct,
      demVotes: pv.demVotes,
      repVotes: pv.repVotes,
      demEV: pv.seatsD,
      repEV: pv.seatsR,
    });
  }

  for (const yr of byYear) {
    entries.push({
      name: yr.demCandidate,
      party: "D",
      raceType: "president",
      raceId: `president-${yr.year}`,
      raceName,
      racePath,
      state: "",
      year: yr.year,
      side: "dem",
      demPct: yr.demPct,
      repPct: yr.repPct,
      demVotes: yr.demVotes,
      repVotes: yr.repVotes,
      demEV: yr.demEV,
      repEV: yr.repEV,
      incumbent: yr.demIncumbent ?? false,
      isCurrent: false,
      opponentParty: "R",
      opponentName: yr.repCandidate,
    });
    entries.push({
      name: yr.repCandidate,
      party: "R",
      raceType: "president",
      raceId: `president-${yr.year}`,
      raceName,
      racePath,
      state: "",
      year: yr.year,
      side: "rep",
      demPct: yr.demPct,
      repPct: yr.repPct,
      demVotes: yr.demVotes,
      repVotes: yr.repVotes,
      demEV: yr.demEV,
      repEV: yr.repEV,
      incumbent: yr.repIncumbent ?? false,
      isCurrent: false,
      opponentParty: "D",
      opponentName: yr.demCandidate,
    });
  }

  return entries;
}

// ── Index build ───────────────────────────────────────────────────────────────

let federalRaceIds: Map<string, string | null> | null = null;
/** The id of the candidate of a House, Senate or governor race on the standard who goes by this name. */
function idInFederalRace(raceId: string, name: string): string | null {
  if (!federalRaceIds) {
    federalRaceIds = new Map();
    for (const y of STANDARD_YEARS) for (const t of standardTotals(y)) {
      if (!t.candidate_id || !/-(house|senate|governor)(-|$)/.test(t.race_id)) continue;
      const k = `${t.race_id}|${t.candidate}`;
      federalRaceIds.set(k, federalRaceIds.has(k) && federalRaceIds.get(k) !== t.candidate_id ? null : t.candidate_id);
    }
  }
  return federalRaceIds.get(`${raceId}|${name}`) ?? null;
}

function buildIndex(): Map<string, CandidatePage> {
  const allRaw: RawEntry[] = [
    ...collectFromRaces(forecastsFor("senate"), "/senate"),
    ...collectFromRaces(forecastsFor("house"), "/house"),
    ...collectFromRaces(forecastsFor("governor"), "/governor"),
    ...collectFromNoElection(senateNoElection, "senate", "/senate"),
    ...collectFromNoElection(senateHoldovers, "senate", "/senate", () => "2"),
    ...collectFromNoElection(governorNoElection, "governor", "/governor"),
    ...collectPresidential(),
  ];

  // Group by name (exact match — intentional; slightly different names get separate pages), or by
  // name and state for the few people who share a name with another candidate (lib/candidateSlug.ts).
  // People on file under two spellings (SAME_PERSON) share a page under the canonical one.
  // Two people of one name in different states whom the standard's list keeps apart (John Lewis of Georgia and of
  // Montana, Steve Cohen of Tennessee and of California) each get a page: the one whose id is the bare name keeps
  // the name's slug, the other's page is built under their id.
  // Where two people in one state share the name, the person is the one the race's own rows name.
  type InRace = Pick<RawEntry, "raceType" | "year" | "raceName" | "state">;
  const idOf = (name: string, e: InRace): string | null => {
    if (e.raceType === "president") return null;
    const id = candidateIdFor(name, e.state);
    if (id || !sharedCandidateName(name, e.state)) return id;
    const st = e.raceType === "house" ? e.raceName.slice(0, 2) : statesData.find((x) => x.name === e.state)?.abbr ?? e.state;
    const rid = e.raceType === "house" ? `${e.year}-${st}-house-${Number(e.raceName.slice(3)) || 1}` : `${e.year}-${st}-${e.raceType}`;
    return idInFederalRace(rid, shownCandidate(name, e.state)) ?? idInFederalRace(rid, name);
  };
  const idsOfSlug = new Map<string, Set<string>>();
  for (const entry of allRaw) {
    const id = idOf(entry.name, entry);
    if (id) { const k = candidateSlug(entry.name, entry.state); idsOfSlug.set(k, (idsOfSlug.get(k) ?? new Set()).add(id)); }
  }
  const keyFor = (name: string, e: InRace): string => {
    const state = e.state;
    const k = candidateSlug(name, state);
    const id = idOf(name, e);
    // The bare name is the id of someone else on the list (a legislator of that name in another state).
    if (id && id !== k && standardNameOfId(k)) return id;
    if ((idsOfSlug.get(k)?.size ?? 0) < 2) return k;
    return id ?? k;
  };
  const split = new Set<string>(); // page slugs of such people
  const byName = new Map<string, { name: string; entries: RawEntry[] }>(); // keyed by page slug
  for (const entry of allRaw) {
    const key = entry.raceType === "president" ? candidateSlug(entry.name, entry.state) : keyFor(entry.name, entry);
    if (key !== candidateSlug(entry.name, entry.state) || (idsOfSlug.get(key)?.size ?? 0) > 1) split.add(key);
    const existing = byName.get(key);
    if (existing) {
      existing.entries.push(entry);
    } else {
      byName.set(key, { name: canonicalCandidateName(entry.name, entry.state), entries: [entry] });
    }
  }

  // Build a map of name → currentPosition for holdover/no-election incumbents.
  // These people currently hold office but aren't running in 2026.
  const noElectionPositions = new Map<string, string>();
  for (const e of senateNoElection) {
    if (isValidName(e.incumbent)) noElectionPositions.set(e.incumbent, `U.S. Senator · ${e.state}`);
  }
  for (const e of senateHoldovers) {
    if (isValidName(e.incumbent)) noElectionPositions.set(e.incumbent, `U.S. Senator · ${e.state}`);
  }
  for (const e of governorNoElection) {
    if (isValidName(e.incumbent)) noElectionPositions.set(e.incumbent, `Governor · ${e.state}`);
  }

  // Also register no-election incumbents who may not appear in pastResults
  // so their name at least resolves to a (sparse) page.
  const allNoElectionIncumbents: { name: string; party: "D" | "R" | "I"; raceType: "senate" | "governor"; raceId: string; raceName: string; racePath: string }[] = [
    ...senateNoElection.map(e => ({ name: e.incumbent, party: e.party, raceType: "senate" as const, raceId: e.abbr, raceName: e.state, racePath: `/senate/${e.abbr.toLowerCase()}` })),
    ...senateHoldovers.map(e => ({ name: e.incumbent, party: e.party, raceType: "senate" as const, raceId: e.abbr + "-2", raceName: e.state, racePath: `/senate/${e.abbr.toLowerCase()}2` })),
    ...governorNoElection.map(e => ({ name: e.incumbent, party: e.party, raceType: "governor" as const, raceId: e.abbr, raceName: e.state, racePath: `/governor/${e.abbr.toLowerCase()}` })),
  ];
  for (const inc of allNoElectionIncumbents) {
    if (!isValidName(inc.name)) continue;
    const key = candidateSlug(inc.name, inc.raceName); // raceName is the state's full name
    if (!byName.has(key)) {
      // Stub entry so the name is registered — no history entries, page will show current position only
      byName.set(key, { name: inc.name, entries: [] });
    }
  }

  const index = new Map<string, CandidatePage>();

  for (const [slug, { name, entries: rawEntries }] of byName) {

    // Deduplicate: same name can appear in multiple data sources for the same race/year
    const seen = new Set<string>();
    const unique = rawEntries.filter(e => {
      const key = `${e.year}-${e.raceId}-${e.side}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    // Sort desc by year so most-recent is first
    unique.sort((a, b) => b.year - a.year || a.raceType.localeCompare(b.raceType));

    // Most-recent party and tab
    const mostRecent = unique[0];
    const party: "D" | "R" | "I" = mostRecent?.party ?? "D";
    const tab: "house" | "senate" | "governor" | "president" = mostRecent?.raceType ?? "house";

    // Current 2026 race
    const currentEntry = unique.find(e => e.isCurrent);
    const currentRace = currentEntry
      ? {
          id: currentEntry.raceId,
          raceType: currentEntry.raceType,
          raceName: currentEntry.raceName,
          racePath: currentEntry.racePath,
          incumbent: currentEntry.incumbent,
          probability: currentEntry.probability ?? 0.5,
          rating: currentEntry.rating ?? "TBD",
          margin: currentEntry.margin ?? 0,
          side: currentEntry.side,
          opponent: currentEntry.opponentName
            ? { name: currentEntry.opponentName, party: currentEntry.opponentParty ?? "I", slug: keyFor(currentEntry.opponentName, currentEntry) }
            : undefined,
        }
      : undefined;

    // Build history (all entries, current + past)
    const history: CandidateHistoryEntry[] = unique.map(e => ({
      year: e.year,
      raceType: e.raceType,
      raceId: e.raceId,
      raceName: e.raceName,
      racePath: e.racePath,
      party: e.party,
      oppParty: e.opponentParty ?? (e.side === "dem" ? "R" : "D"),
      oppName: e.isCurrent ? undefined : e.opponentName,
      oppSlug: !e.isCurrent && e.opponentName ? keyFor(e.opponentName, e) : undefined,
      side: e.side,
      demPct: e.demPct,
      repPct: e.repPct,
      demVotes: e.demVotes,
      repVotes: e.repVotes,
      demEV: e.demEV,
      repEV: e.repEV,
      incumbent: e.incumbent,
      isCurrent: e.isCurrent,
      ...(e.runnerUp ? { runnerUp: e.runnerUp } : {}),
    }));

    // currentPosition: prefer explicit incumbent flag from 2026 race, fall back to no-election lookup
    const currentPosition =
      unique.find(e => e.currentPosition)?.currentPosition ??
      (split.has(slug) && !unique.some((e) => noElectionPositions.get(name)?.endsWith(e.state)) ? undefined : noElectionPositions.get(name));

    // A presidential entry has no state: the person's state is that of their latest race that has one.
    const state = (unique.find((e) => e.state) ?? mostRecent)?.state ?? "";

    // If slug collides (different name same slug), merge into same page — first writer wins for metadata
    if (!index.has(slug)) {
      index.set(slug, { name, slug, party, tab, state, currentPosition, currentRace, history });
    } else {
      // Merge history into existing entry
      const existing = index.get(slug)!;
      existing.history.push(...history);
      existing.history.sort((a, b) => b.year - a.year);
    }
  }

  return index;
}

const candidateIndex = buildIndex();

// ── Public API ────────────────────────────────────────────────────────────────

export function getAllCandidateSlugs(): string[] {
  return Array.from(candidateIndex.keys());
}

export function getCandidatePage(slug: string): CandidatePage | null {
  return candidateIndex.get(slug) ?? null;
}
